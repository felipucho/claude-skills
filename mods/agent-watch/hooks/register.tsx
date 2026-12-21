import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { AgentRow, AgentStats, Cloud, FeedRow, Limit, Tab } from '../types'
import {
  MAIN,
  avatar,
  bar,
  chart,
  colorOf,
  duration,
  elapsed,
  hero,
  hm,
  hms,
  modelColor,
  modelLabel,
  spark,
  tail,
  timeline,
  toneOf,
  tokens,
} from './visuals'

const PANE = 'agent-watch'
const EMPTY: AgentStats = { busy: false, turns: 0, tools: 0, inputTokens: 0, outputTokens: 0 }
const FEED_SIZE = 300
const FEED_SHOWN = 20
const ENDED_TTL_MS = 120000
const STALE_MS = 120000
const LONG_MS = 60000
const WINDOW_MS = 3600000
const TERMINAL = ['completed', 'failed', 'killed']
const ORDER = ['running', 'waiting', 'idle', 'pending', 'stale', 'failed', 'killed', 'completed', 'ended']
const STOP_TEXT = 'Pará lo que estás haciendo y reportá lo que tengas hasta ahora.'
const TABS: [Tab, string, string][] = [
  ['vivo', 'En vivo', '1'],
  ['actividad', 'Actividad', '2'],
  ['cuenta', 'Cuenta', '3'],
]

const view = atom({ plugin: 'agent-watch', key: 'view' } as const, { tab: 'vivo' })
const roster = atom({ plugin: 'agent-watch', key: 'roster' } as const, [])
const stats = atom({ plugin: 'agent-watch', key: 'stats' } as const, {})
const tasks = atom({ plugin: 'agent-watch', key: 'tasks' } as const, {})
const feed = atom({ plugin: 'agent-watch', key: 'feed' } as const, [])
const cloud = atom({ plugin: 'agent-watch', key: 'cloud' } as const, null)

const STATUS: Record<string, [string, string]> = {
  running: ['trabajando', 'success'],
  waiting: ['esperando', 'warning'],
  idle: ['en espera', 'inactive'],
  stale: ['sin señal', 'inactive'],
  pending: ['en cola', 'inactive'],
  completed: ['listo', 'subtle'],
  failed: ['falló', 'error'],
  killed: ['detenido', 'error'],
  ended: ['terminó', 'subtle'],
}

const LIMIT_NAME: Record<string, string> = { five_hour: '5 h', seven_day: '7 días', spend_limit: 'Gasto' }

const bump = (all: Record<string, AgentStats>, id: string, change: (s: AgentStats) => AgentStats) => ({
  ...all,
  [id]: change(all[id] ?? EMPTY),
})

const rankOf = (status: string) => {
  const at = ORDER.indexOf(status)
  return at === -1 ? ORDER.length : at
}

const summarize = (e: Record<string, unknown>) => {
  const text = (key: string) => (typeof e[key] === 'string' ? (e[key] as string) : '')
  const raw =
    e.tool === 'Agent'
      ? `${text('subagent_type') || 'agente'}: ${text('description')}`
      : text('command') ||
        text('file_path') ||
        text('pattern') ||
        text('path') ||
        text('url') ||
        text('query') ||
        text('description')
  return raw.replace(/\s+/g, ' ').trim().slice(0, 160)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'agentes', description: 'Abre el panel de agentes en vivo' })
    if (e.isInteractive) void $.ui.open({ id: PANE, title: 'Agentes' })

    let ticks = 0
    let lastStatus: string | undefined

    $.clock.every(1000, async () => {
      ticks += 1
      const now = await $.clock.now()
      const listed = await $.agent.list()
      const before = await read($, roster)
      const seen = new Map(before.map(row => [row.id, row]))
      const all = await read($, stats)

      const live: AgentRow[] = listed.map(a => {
        const prev = seen.get(a.id)
        const quiet =
          a.status === 'running' &&
          !all[a.id]?.busy &&
          now - (all[a.id]?.activityAt ?? prev?.firstSeenAt ?? now) > STALE_MS
        const status = quiet ? 'stale' : a.status
        return {
          id: a.id,
          type: a.type,
          description: a.description,
          status,
          parentId: a.parentId,
          name: a.name,
          firstSeenAt: prev?.firstSeenAt ?? now,
          lastSeenAt: now,
          endedAt: prev?.endedAt ?? (TERMINAL.includes(status) ? now : undefined),
        }
      })
      const ended: AgentRow[] = before
        .filter(p => !listed.some(a => a.id === p.id) && now - p.lastSeenAt < ENDED_TTL_MS)
        .map(p => ({
          ...p,
          status: p.status === 'failed' || p.status === 'killed' ? p.status : 'ended',
          endedAt: p.endedAt ?? p.lastSeenAt,
        }))

      for (const a of [...live, ...ended]) {
        const prev = seen.get(a.id)
        if (prev === undefined || prev.status === a.status) continue
        const took = (a.endedAt ?? now) - a.firstSeenAt
        if (a.status === 'failed') {
          $.ui.toast(`✗ ${a.type} falló: ${a.description}`)
          void $.ui.notify(`${a.type} falló: ${a.description}`, { title: 'Agentes' })
        } else if (prev.status === 'running' && TERMINAL.concat('ended').includes(a.status)) {
          $.ui.toast(`✓ ${a.type} terminó en ${elapsed(took)}: ${a.description}`)
          if (took > LONG_MS) void $.ui.notify(`${a.type} terminó en ${elapsed(took)}`, { title: 'Agentes' })
        }
      }
      await update($, roster, () => [...live, ...ended])

      const info = await read($, cloud)
      const working = live.filter(a => a.status === 'running').length + (all[MAIN]?.busy ? 1 : 0)
      const text =
        working > 0 ? `◆ ${working} en curso · ${modelLabel(all[MAIN]?.model ?? info?.model)}` : undefined
      if (text !== lastStatus) {
        lastStatus = text
        $.ui.status(text)
      }

      if (ticks % 5 === 1) {
        const usage = await $.session.usage()
        const surfaces = await $.session.surfaces()
        const version = await $.session.version()
        const model = await $.session.model()
        const turns = await $.session.turns()
        const root = await $.session.root()
        const fresh: Cloud = {
          version: version.version,
          model,
          surfaces: [...surfaces],
          turns,
          startedAt: usage.startedAt,
          repo: root.split(/[\\/]/).pop() ?? root,
          cost: usage.cost?.usd,
          contextPercent: usage.context.percent,
          limits: usage.rateLimits.map((l): Limit => ({
            kind: l.kind,
            percent: l.percentUsed,
            resetsAt: l.resetsAt,
          })),
        }
        await update($, cloud, () => fresh)
      }
    })

    return next(e)
  })

  on('command.run', { command: 'agentes' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Agentes' })

    return { text: 'Panel de agentes abierto.' }
  })

  // La tarea y el modelo pedido de cada subagente, que la lista del engine no trae.
  on('agent.spawn', async ($, e, next) => {
    const spawned = await next(e)
    const id = spawned.agentId
    if (id !== undefined) {
      await update($, tasks, all => ({
        ...all,
        [id]: {
          prompt: e.prompt.replace(/\s+/g, ' ').trim().slice(0, 600),
          requestedModel: e.model ?? spawned.model,
          background: e.background,
        },
      }))
    }

    return spawned
  }).catch(($, e, next) => next(e))

  on('turn.start', async ($, e, next) => {
    const at = await $.clock.now()
    await update($, stats, all =>
      bump(all, e.agentId ?? MAIN, s => ({ ...s, busy: true, activityAt: at, turnId: e.turnId, thinking: false })),
    )

    return next(e)
  })

  // Además del modelo de cada request, guarda lo que el agente va escribiendo,
  // sin frenar el stream: una escritura cada tantos pedazos y una al final.
  on('turn.step', async function* ($, e, next) {
    const id = e.agentId ?? MAIN
    const at = await $.clock.now()
    await update($, stats, all =>
      bump(all, id, s => ({
        ...s,
        activityAt: at,
        model: e.model,
        effort: e.effort === undefined ? s.effort : String(e.effort),
      })),
    )

    const stream = next(e)
    let said = ''
    let pieces = 0
    let isThinking = false
    for await (const chunk of stream) {
      yield chunk
      if (chunk.kind === 'thinking' && !isThinking) {
        isThinking = true
        void update($, stats, all => bump(all, id, s => ({ ...s, thinking: true })))
      } else if (chunk.kind === 'text') {
        said = (said + chunk.text).slice(-800)
        pieces += 1
        if (pieces % 12 === 1) {
          const sofar = said
          void update($, stats, all => bump(all, id, s => ({ ...s, thinking: false, saying: sofar })))
        }
      }
    }
    if (said !== '') await update($, stats, all => bump(all, id, s => ({ ...s, thinking: false, saying: said })))

    return await stream.result
  })

  on('turn.complete', async ($, e, next) => {
    const at = await $.clock.now()
    await update($, stats, all =>
      bump(all, e.agentId ?? MAIN, s => ({
        ...s,
        busy: false,
        thinking: false,
        activityAt: at,
        turnId: undefined,
        turns: s.turns + 1,
        inputTokens: s.inputTokens + (e.usage?.input_tokens ?? 0),
        outputTokens: s.outputTokens + (e.usage?.output_tokens ?? 0),
        model: e.usage?.model ?? s.model,
      })),
    )

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const startedAt = await $.clock.now()
    const agentType =
      e.agentId === undefined ? undefined : (await read($, roster)).find(a => a.id === e.agentId)?.type
    const row: FeedRow = {
      id: e.tool_use_id ?? `${startedAt}:${e.tool}`,
      agentId: e.agentId,
      agentType,
      tool: e.tool,
      summary: summarize(e),
      startedAt,
      isError: false,
      isDenied: false,
    }
    await update($, stats, all =>
      bump(all, e.agentId ?? MAIN, s => ({ ...s, tools: s.tools + 1, lastTool: e.tool, activityAt: startedAt })),
    )
    await update($, feed, list => [...list, row].slice(-FEED_SIZE))

    const ran = await next(e)
    const endedAt = await $.clock.now()
    await update($, feed, list =>
      list.map(one =>
        one.id === row.id
          ? {
              ...one,
              endedAt,
              isError: ran.deny === undefined && ran.isError === true,
              isDenied: ran.deny !== undefined,
            }
          : one,
      ),
    )

    return ran
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Button, Text } = table
    // La terminal no dibuja Svg ni el móvil Input: se decide por superficie, no por la tabla.
    const Svg = e.surface !== 'terminal' && 'Svg' in table ? table.Svg : undefined
    const Input = e.surface !== 'mobile' && 'Input' in table ? table.Input : undefined

    const now = await $.clock.now()
    const current = await read($, view)
    const agents = await read($, roster)
    const all = await read($, stats)
    const jobs = await read($, tasks)
    const items = await read($, feed)
    const info = await read($, cloud)
    const main = all[MAIN] ?? EMPTY
    const mainModel = main.model ?? info?.model
    const typeOf = (id: string) => agents.find(a => a.id === id)?.type ?? 'agente'
    const running = agents.filter(a => a.status === 'running').length
    const totalTools = Object.values(all).reduce((sum, s) => sum + s.tools, 0)
    const totalOut = Object.values(all).reduce((sum, s) => sum + s.outputTokens, 0)
    const show = (tab: Tab, filter?: string) => update($, view, v => ({ ...v, tab, filter }))
    const toggle = (id: string) => update($, view, v => ({ ...v, open: v.open === id ? undefined : id }))
    const send = (agentId: string, text: string) =>
      text.trim() === '' ? undefined : $.session.send({ to: { agentId }, text: text.trim() })

    const badge = (type: string, size = 22) =>
      Svg ? (
        <Svg source={avatar(type)} alt={type} width={size} height={size} />
      ) : (
        <Text color={colorOf(type)}>● </Text>
      )
    const pill = (status: string) => {
      const [label, tone] = STATUS[status] ?? [status, 'inactive']
      return (
        <Text backgroundColor={tone} color="inverseText" bold>
          {` ${label} `}
        </Text>
      )
    }
    const meter = (label: string, percent: number, extra = '') => (
      <Text>
        <Text dimColor>{label.padEnd(9)}</Text>
        <Text color={toneOf(percent)}>{bar(percent)}</Text>
        <Text bold>{` ${Math.round(percent)}%`}</Text>
        {extra !== '' && <Text dimColor>{` · ${extra}`}</Text>}
      </Text>
    )
    const section = (title: string, hint = '') => (
      <Text>
        <Text bold color="claude">{title.toUpperCase()}</Text>
        {hint !== '' && <Text dimColor>{`  ${hint}`}</Text>}
      </Text>
    )
    const voice = (s: AgentStats) =>
      s.thinking && s.saying === undefined ? (
        <Text dimColor italic>
          💭 pensando…
        </Text>
      ) : s.saying !== undefined ? (
        <Text dimColor italic wrap="truncate-end">
          {`💭 ${s.thinking ? 'pensando… ' : ''}“${tail(s.saying)}”`}
        </Text>
      ) : undefined
    const nowDoing = (agentId: string | undefined) => {
      const last = items.filter(f => f.agentId === agentId).at(-1)
      if (last === undefined) return undefined
      const isRunning = last.endedAt === undefined
      return (
        <Text wrap="truncate-end">
          <Text color={isRunning ? 'warning' : 'subtle'}>{isRunning ? '▸ ahora  ' : '▸ último '}</Text>
          <Text bold>{last.tool}</Text>
          <Text dimColor>
            {` ${last.summary}` + (isRunning ? ` · ${duration(now - last.startedAt)}` : '')}
          </Text>
        </Text>
      )
    }

    // ── Cabecera: tablero gráfico en desktop, medidores de texto en terminal.
    const limit = (kind: string) => info?.limits.find(l => l.kind === kind)?.percent
    const dashboard = Svg ? (
      <Svg
        source={hero(
          [
            ['Contexto', info?.contextPercent],
            ['Límite 5 h', limit('five_hour')],
            ['Límite 7 días', limit('seven_day')],
          ],
          [
            [`${running}`, 'agentes activos'],
            [`${totalTools}`, 'herramientas'],
            [tokens(totalOut), 'tokens generados'],
            [info?.cost === undefined ? '—' : `$${info.cost.toFixed(2)}`, 'costo de la sesión'],
          ],
        )}
        alt={`${running} agentes activos, ${totalTools} herramientas, contexto ${info?.contextPercent ?? '—'}%`}
      />
    ) : (
      <Box flexDirection="column">
        <Text>
          <Text bold color={running > 0 ? 'success' : 'inactive'}>{`${running}`}</Text>
          <Text dimColor>{' agentes activos · '}</Text>
          <Text bold>{`${totalTools}`}</Text>
          <Text dimColor>{' herramientas · '}</Text>
          <Text bold>{tokens(totalOut)}</Text>
          <Text dimColor>{' tokens'}</Text>
        </Text>
        {info?.contextPercent !== undefined && meter('Contexto', info.contextPercent)}
        {limit('five_hour') !== undefined && meter('5 h', limit('five_hour') ?? 0)}
      </Box>
    )

    const tabs = (
      <Box flexDirection="row" gap="sm">
        {TABS.map(([tab, label, hotkey]) => (
          <Button
            key={`tab-${tab}`}
            label={tab === 'vivo' && running > 0 ? `${label} · ${running}` : label}
            hotkey={hotkey}
            variant={current.tab === tab ? 'primary' : 'secondary'}
            onPress={() => show(tab, tab === 'actividad' ? current.filter : undefined)}
          />
        ))}
      </Box>
    )

    // ── En vivo: Claude, la línea de tiempo y el árbol de agentes.
    const mainCard = (
      <Box flexDirection="column" borderStyle="round" borderColor={main.busy ? 'claude' : 'inactive'} paddingX={1}>
        <Box flexDirection="row" gap="sm" alignItems="center">
          {badge(MAIN, 30)}
          <Box flexDirection="column" flexGrow={1}>
            <Text>
              <Text bold>{'Claude '}</Text>
              {pill(main.busy ? 'running' : 'idle')}
              <Text color={modelColor(mainModel)} bold>{`  ◆ ${modelLabel(mainModel)}`}</Text>
              {main.effort !== undefined && <Text dimColor>{` · esfuerzo ${main.effort}`}</Text>}
            </Text>
            <Text dimColor>
              {info
                ? `${info.repo} · ${info.turns} prompts · ${elapsed(now - info.startedAt)} de sesión`
                : 'Juntando datos de la sesión…'}
            </Text>
          </Box>
        </Box>
        {main.busy && voice(main)}
        {main.busy && nowDoing(undefined)}
        {main.busy && main.turnId !== undefined && (
          <Box flexDirection="row" gap="sm">
            <Button
              key="stop-main"
              label="Detener turno"
              onPress={() => (main.turnId === undefined ? undefined : $.turn.abort({ turnId: main.turnId }))}
            />
          </Box>
        )}
      </Box>
    )

    const ids = new Set(agents.map(a => a.id))
    const sorted = [...agents].sort(
      (a, b) => rankOf(a.status) - rankOf(b.status) || a.firstSeenAt - b.firstSeenAt,
    )
    const tree: [AgentRow, number][] = []
    const walk = (parent: string | undefined, depth: number) => {
      if (depth > 5) return
      for (const a of sorted) {
        const owner = a.parentId !== undefined && ids.has(a.parentId) ? a.parentId : undefined
        if (owner !== parent) continue
        tree.push([a, depth])
        walk(a.id, depth + 1)
      }
    }
    walk(undefined, 0)

    const from = Math.max(
      now - WINDOW_MS,
      Math.min(now - 60000, ...agents.map(a => a.firstSeenAt), ...items.map(f => f.startedAt)),
    )
    const marksOf = (agentId: string | undefined) =>
      items.filter(f => f.agentId === agentId).map(f => ({ at: f.startedAt, isBad: f.isError || f.isDenied }))
    const lanes = [
      {
        label: 'Claude',
        color: colorOf(MAIN),
        start: info?.startedAt ?? from,
        end: now,
        isLive: main.busy,
        marks: marksOf(undefined),
      },
      ...tree.map(([a, depth]) => ({
        label: `${'  '.repeat(depth)}${a.name ?? a.type}`,
        color: colorOf(a.type),
        start: a.firstSeenAt,
        end: a.endedAt ?? now,
        isLive: a.status === 'running',
        marks: marksOf(a.id),
      })),
    ]
    const lineOfTime = Svg ? (
      <Svg source={timeline(lanes, from, now)} alt={`Línea de tiempo de ${lanes.length} agentes`} />
    ) : (
      <Box flexDirection="column">
        {lanes.map(lane => {
          const span = Math.max(1, now - from)
          const a = Math.round(((Math.max(from, lane.start) - from) / span) * 24)
          const b = Math.max(1, Math.round(((lane.end - Math.max(from, lane.start)) / span) * 24))
          return (
            <Text>
              <Text dimColor>{lane.label.slice(0, 14).padEnd(15)}</Text>
              <Text>{' '.repeat(a)}</Text>
              <Text color={lane.color} dimColor={!lane.isLive}>{'━'.repeat(b)}</Text>
            </Text>
          )
        })}
      </Box>
    )

    const card = ([a, depth]: [AgentRow, number]) => {
      const s = all[a.id] ?? EMPTY
      const job = jobs[a.id]
      const isRunning = a.status === 'running'
      const isOpen = current.open === a.id
      return (
        <Box key={a.id} flexDirection="row" marginLeft={depth * 3}>
          {depth > 0 && <Text dimColor>{'└ '}</Text>}
          <Box
            flexDirection="column"
            flexGrow={1}
            borderStyle="round"
            borderColor={isRunning ? colorOf(a.type) : 'inactive'}
            paddingX={1}
          >
            <Box flexDirection="row" gap="sm" alignItems="center">
              {badge(a.type, 28)}
              <Box flexDirection="column" flexGrow={1}>
                <Text>
                  <Text bold>{`${a.name ?? a.type} `}</Text>
                  {pill(a.status)}
                  <Text color={modelColor(s.model ?? job?.requestedModel)}>
                    {`  ◆ ${modelLabel(s.model ?? job?.requestedModel)}`}
                  </Text>
                </Text>
                <Text dimColor wrap="truncate-end">
                  {a.description}
                </Text>
              </Box>
            </Box>
            {job !== undefined && (
              <Text dimColor wrap="truncate-end">
                {`📋 ${job.prompt}`}
              </Text>
            )}
            {voice(s)}
            {nowDoing(a.id)}
            <Text dimColor>
              {`${s.tools} herramientas · ${tokens(s.inputTokens)} entrada · ${tokens(s.outputTokens)} salida · ` +
                elapsed((a.endedAt ?? now) - a.firstSeenAt) +
                (job?.background ? ' · en segundo plano' : '')}
            </Text>
            <Box flexDirection="row" gap="sm">
              <Button key={`ver-${a.id}`} label="Transcript" onPress={() => $.ui.view({ agentId: a.id })} />
              <Button key={`act-${a.id}`} label="Actividad" onPress={() => show('actividad', a.id)} />
              {isRunning && Input && (
                <Button key={`msg-${a.id}`} label={isOpen ? 'Cerrar' : 'Mensaje'} onPress={() => toggle(a.id)} />
              )}
              {isRunning && <Button key={`stop-${a.id}`} label="Pedile que pare" onPress={() => send(a.id, STOP_TEXT)} />}
            </Box>
            {isOpen && isRunning && Input && (
              <Input
                key={`input-${a.id}`}
                placeholder={`Escribile a ${a.name ?? a.type}…`}
                submitLabel="enviar"
                onSubmit={text => {
                  void send(a.id, text)
                  void toggle(a.id)
                }}
              />
            )}
          </Box>
        </Box>
      )
    }

    const liveTab = (
      <Box flexDirection="column" gap="sm">
        {mainCard}
        {section('Línea de tiempo', 'cada punto es una herramienta')}
        {lineOfTime}
        {section('Agentes', tree.length > 0 ? `${running} trabajando de ${tree.length}` : '')}
        {tree.length === 0 && (
          <Box flexDirection="column" borderStyle="round" borderColor="inactive" paddingX={1}>
            <Text dimColor>Sin subagentes por ahora.</Text>
            <Text dimColor>Cuando Claude delegue trabajo, cada agente aparece acá con su cara, su tarea y lo que dice.</Text>
          </Box>
        )}
        {tree.map(card)}
      </Box>
    )

    // ── Actividad: filtros, ritmo, más usadas y el detalle.
    const filtered = items.filter(f =>
      current.filter === undefined ? true : current.filter === MAIN ? f.agentId === undefined : f.agentId === current.filter,
    )
    const counts = new Map<string, number>()
    for (const f of filtered) counts.set(f.tool, (counts.get(f.tool) ?? 0) + 1)
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
    const errors = filtered.filter(f => f.isError || f.isDenied).length
    const done = filtered.filter(f => f.endedAt !== undefined)
    const average = done.length === 0 ? 0 : done.reduce((sum, f) => sum + ((f.endedAt ?? 0) - f.startedAt), 0) / done.length
    const owners = [...new Set(items.flatMap(f => (f.agentId === undefined ? [] : [f.agentId])))]

    const chip = (key: string, label: string, filter?: string) => (
      <Button
        key={key}
        label={label}
        variant={current.filter === filter ? 'primary' : 'secondary'}
        onPress={() => show('actividad', filter)}
      />
    )
    const feedRow = (f: FeedRow) => (
      <Box key={f.id} flexDirection="row" gap="sm" alignItems="center">
        {badge(f.agentId === undefined ? MAIN : (f.agentType ?? typeOf(f.agentId)), 16)}
        <Text color={f.endedAt === undefined ? 'warning' : f.isError || f.isDenied ? 'error' : 'success'}>
          {f.endedAt === undefined ? '…' : f.isError || f.isDenied ? '✗' : '✓'}
        </Text>
        <Text bold>{f.tool}</Text>
        <Text dimColor wrap="truncate-end">
          {f.summary}
        </Text>
        <Text dimColor>
          {f.endedAt === undefined ? hms(f.startedAt) : `${duration(f.endedAt - f.startedAt)} · ${hms(f.startedAt)}`}
        </Text>
      </Box>
    )

    const activityTab = (
      <Box flexDirection="column" gap="sm">
        <Box flexDirection="row" gap="sm">
          {chip('f-all', 'Todo')}
          {chip('f-main', 'Claude', MAIN)}
          {owners.map(id => chip(`f-${id}`, agents.find(a => a.id === id)?.name ?? typeOf(id), id))}
        </Box>
        <Text>
          <Text bold>{`${filtered.length}`}</Text>
          <Text dimColor>{' llamadas · '}</Text>
          <Text bold color={errors > 0 ? 'error' : 'success'}>{`${errors}`}</Text>
          <Text dimColor>{' con error · '}</Text>
          <Text bold>{duration(Math.round(average))}</Text>
          <Text dimColor>{' promedio'}</Text>
        </Text>
        {filtered.length > 0 && section('Ritmo', 'llamadas por minuto')}
        {filtered.length > 0 && Svg && (
          <Svg source={spark(filtered.map(f => f.startedAt), now)} alt={`${filtered.length} llamadas en los últimos 30 minutos`} />
        )}
        {top.length > 0 && section('Más usadas')}
        {top.length > 0 &&
          (Svg ? (
            <Svg source={chart(top)} alt={top.map(([name, n]) => `${name} ${n}`).join(', ')} />
          ) : (
            <Box flexDirection="column">
              {top.map(([name, n]) => (
                <Text>
                  <Text dimColor>{name.slice(0, 14).padEnd(15)}</Text>
                  <Text color="claude">{'█'.repeat(Math.max(1, Math.round((n / (top[0]?.[1] ?? 1)) * 16)))}</Text>
                  <Text dimColor>{` ${n}`}</Text>
                </Text>
              ))}
            </Box>
          ))}
        {section('Detalle', 'lo más nuevo arriba')}
        {filtered.length === 0 && <Text dimColor>Todavía no hubo herramientas acá.</Text>}
        {[...filtered].reverse().slice(0, FEED_SHOWN).map(feedRow)}
        {items.length > 0 && <Button key="limpiar" label="Limpiar actividad" onPress={() => update($, feed, () => [])} />}
      </Box>
    )

    // ── Cuenta: límites, modelos y sesión.
    const byModel = new Map<string, number>()
    for (const s of Object.values(all)) {
      if (s.model === undefined) continue
      const label = modelLabel(s.model)
      byModel.set(label, (byModel.get(label) ?? 0) + s.inputTokens + s.outputTokens)
    }

    const accountTab = (
      <Box flexDirection="column" gap="sm">
        <Box flexDirection="column" borderStyle="round" borderColor="inactive" paddingX={1}>
          {section('Límites de la cuenta')}
          {info?.contextPercent !== undefined && meter('Contexto', info.contextPercent)}
          {info?.limits.map(l =>
            meter(LIMIT_NAME[l.kind] ?? l.kind, l.percent, l.resetsAt ? `se renueva ${hm(Date.parse(l.resetsAt))}` : ''),
          )}
          {info !== null && info.limits.length === 0 && (
            <Text dimColor>Sin datos de límites todavía (llegan con la próxima respuesta).</Text>
          )}
          {info?.cost !== undefined && (
            <Text>
              <Text dimColor>{'Costo'.padEnd(9)}</Text>
              <Text bold>{`$${info.cost.toFixed(2)}`}</Text>
            </Text>
          )}
        </Box>
        <Box flexDirection="column" borderStyle="round" borderColor="inactive" paddingX={1}>
          {section('Modelos usados')}
          {byModel.size === 0 && <Text dimColor>Todavía sin respuestas registradas.</Text>}
          {[...byModel.entries()].map(([label, used]) => (
            <Text>
              <Text color={modelColor(label)}>{`◆ ${label}`.padEnd(14)}</Text>
              <Text dimColor>{`${tokens(used)} tokens`}</Text>
            </Text>
          ))}
        </Box>
        <Box flexDirection="column" borderStyle="round" borderColor="inactive" paddingX={1}>
          {section('Sesión y nube')}
          <Text dimColor>{`Versión       ${info?.version ?? '—'}`}</Text>
          <Text dimColor>{`Superficies   ${info?.surfaces.join(', ') ?? '—'}`}</Text>
          <Text dimColor>{`Proyecto      ${info?.repo ?? '—'}`}</Text>
          <Text dimColor>{`Prompts       ${info?.turns ?? 0}`}</Text>
        </Box>
      </Box>
    )

    return (
      <Box flexDirection="column" gap="sm">
        {dashboard}
        {tabs}
        {current.tab === 'actividad' ? activityTab : current.tab === 'cuenta' ? accountTab : liveTab}
      </Box>
    )
  })
}
