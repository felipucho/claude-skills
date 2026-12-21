import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'agent-watch',
  component: 'Pane',
  requestId: 'agent-watch',
  props: {
    title: 'Agentes',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 60 },
    view: {},
  },
} as const

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

const AGENT = { id: 'ag1', type: 'Explore', description: 'buscar config', status: 'running' }

const USAGE = {
  startedAt: 0,
  context: { window: 200000, percent: 42, tokens: 84000 },
  rateLimits: [{ kind: 'five_hour', percentUsed: 23.5, resetsAt: '2026-10-20T18:00:00Z' }],
  cost: { usd: 0.84 },
}

// The world beneath the mod: the engine's answers, from memory.
const beneath = (on: On, model = 'claude-opus-5-5') => {
  const clock = mock.clock(on, { now: 1000000 })

  on('command.register', () => ({ value: { command: 'agentes' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }))
  on('ui.status', () => ({ value: undefined }))
  on('agent.list', () => ({ value: [AGENT] }))
  on('session.usage', () => ({ value: USAGE }))
  on('session.surfaces', () => ({ value: ['desktop'] }))
  on('session.version', () => ({ value: { version: '2.1.304' } }))
  on('session.model', () => ({ value: model }))
  on('session.turns', () => ({ value: 3 }))
  on('session.root', () => ({ value: '/work/app' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))

  return clock
}

test('the agents tab shows the main loop and each agent, on every surface', async ($, on) => {
  const clock = beneath(on)

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect(await ui.find({ type: 'Text', text: /Opus 5\.5/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /buscar config/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /trabajando/ })).toBeDefined()
    await ui.unmount()
  }
})

test('the activity tab lists the tool calls, on every surface', async ($, on) => {
  const clock = beneath(on)

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  await clock.advance(1000)

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    await ui.press({ key: 'tab-actividad' })

    expect(await ui.find({ type: 'Text', text: /^Bash$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^ls$/ })).toBeDefined()
    await ui.press({ key: 'tab-vivo' })
    await ui.unmount()
  }
})

test('the account tab shows limits and cost', async ($, on) => {
  const clock = beneath(on)

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'tab-cuenta' })
  expect(await ui.find({ type: 'Text', text: /\$0\.84/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /5 h/ })).toBeDefined()
  await ui.press({ key: 'tab-vivo' })
  await ui.unmount()
})

test('the desktop pane draws a picture of each agent', async ($, on) => {
  const clock = beneath(on)

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})

test('an agent with no sign of life for two minutes goes quiet', async ($, on) => {
  const clock = beneath(on)

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await clock.advance(125000)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /sin señal/ })).toBeDefined()
  await ui.unmount()
})

test('the main model reads as family and version, legacy ids included', async ($, on) => {
  const clock = beneath(on, 'claude-3-5-sonnet-20241022')

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Sonnet 3\.5/ })).toBeDefined()
  await ui.unmount()
})

test('a message typed to a running agent reaches it, and the stop button asks it to stop', async ($, on) => {
  const clock = beneath(on)
  const sent: string[] = []
  on('session.send', (_, e) => {
    sent.push(e.text)
    return { isDelivered: true }
  })

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'msg-ag1' })
  await ui.input({ key: 'input-ag1', text: 'revisá también src/' })
  await ui.press({ key: 'stop-ag1' })
  await ui.unmount()

  expect(sent).toEqual(['revisá también src/', 'Pará lo que estás haciendo y reportá lo que tengas hasta ahora.'])
})

test('the timeline is drawn on desktop and as text on the terminal', async ($, on) => {
  const clock = beneath(on)

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await clock.advance(1000)

  const desktop = await $.ui.mount({ ...PANE, surface: 'desktop' })
  // Tablero, cara de Claude, línea de tiempo y cara del agente.
  expect((await desktop.findAll({ type: 'Svg' })).length).toBeGreaterThanOrEqual(4)
  await desktop.unmount()

  const terminal = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect(await terminal.find({ type: 'Text', text: /━/ })).toBeDefined()
  await terminal.unmount()
})
