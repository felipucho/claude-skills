import type { Register } from 'claude-code'

import { parseAgentFile } from './agents-file'

const PREFIX = 'agent-sync'
const POLL_MS = 2000

// Por ruta: el mtime con que se leyó el archivo y, si se registró, su nombre de tipo.
type Synced = { mtimeMs: number; name?: string }

export const register: Register = on => {
  const synced = new Map<string, Synced>()
  let started = 0

  const liveNames = () => [...synced.values()].flatMap(s => (s.name === undefined ? [] : [s.name]))

  // Un tipo sincronizado sale de la lista cuando su archivo desaparece, y su
  // versión nativa (mismo nombre) queda oculta mientras la sincronizada viva.
  on('agent.offer', (_, e, next) => {
    const live = liveNames()
    const isOffered = e.agent.startsWith(`${PREFIX}:`)
      ? live.some(name => `${PREFIX}:${name}` === e.agent)
      : !live.includes(e.agent)

    return isOffered ? next(e) : { isOffered: false }
  }).catch((_, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    const sync = async () => {
      const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))
      const dirs = [...(home ? [`${home}/.claude/agents`] : []), `${await $.session.root()}/.claude/agents`]

      // Lo que el engine cargó al arrancar ya está nativo: solo cuenta lo modificado después.
      const files = new Map<string, number>()
      for (const dir of dirs) {
        if (!(await $.fs.exists(dir))) continue
        for (const entry of await $.fs.list(dir)) {
          if (entry.kind === 'file' && entry.name.endsWith('.md') && entry.mtimeMs > started) {
            files.set(`${dir}/${entry.name}`, entry.mtimeMs)
          }
        }
      }

      for (const path of [...synced.keys()]) {
        if (!files.has(path)) synced.delete(path)
      }

      for (const [path, mtimeMs] of files) {
        if (synced.get(path)?.mtimeMs === mtimeMs) continue

        const stem = (path.split(/[\\/]/).pop() ?? path).replace(/\.md$/, '')
        const parsed = parseAgentFile(await $.fs.read(path), stem)
        if (!parsed.ok) {
          synced.set(path, { mtimeMs })
          $.ui.toast(`agent-sync: ${stem} no se cargó: ${parsed.reason}`)
          continue
        }

        try {
          const { agent } = await $.agent.register(parsed.spec)
          synced.set(path, { mtimeMs, name: parsed.spec.name })
          $.ui.toast(`agent-sync: ${agent} listo`)
        } catch (error) {
          synced.set(path, { mtimeMs })
          $.ui.toast(`agent-sync: ${stem} rechazado: ${String(error)}`)
        }
      }
    }

    started = (await $.session.usage()).startedAt
    await sync()
    $.clock.every(POLL_MS, () => sync().catch(error => $.ui.log(String(error))))

    return next(e)
  })
}
