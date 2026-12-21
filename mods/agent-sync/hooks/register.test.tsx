import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const STARTED = 1000000
const BEFORE = 900000 // el engine ya lo cargó al arrancar
const AFTER = 1100000 // lo creó o editó la persona después
const PROJECT = '/work/app/.claude/agents'

const AGENT = `---
name: code-reviewer
description: Revisa cambios de código.
tools: Read, Grep, Bash
model: sonnet
---

Sos un revisor. Reportá archivo:línea.
`

// El engine normaliza las rutas de $.fs (unidad de Windows, barras): se comparan igual.
const norm = (path: string) => path.replace(/\\/g, '/').replace(/^[A-Za-z]:/, '')

// El mundo debajo del mod: el sistema de archivos, el engine y el reloj.
const beneath = (on: On, files: Record<string, { mtimeMs: number; text: string }>) => {
  const clock = mock.clock(on, { now: STARTED })
  const byPath = new Map(Object.entries(files).map(([path, file]) => [norm(path), file]))
  const registered: { name: string; tools?: readonly string[] }[] = []
  const toasts: string[] = []

  on('env.get', () => ({ value: '/home/test' }))
  on('session.root', () => ({ value: '/work/app' }))
  on('session.usage', () => ({ value: { startedAt: STARTED, context: { window: 200000 }, rateLimits: [] } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', (_, e) => {
    toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('fs.exists', (_, e) => ({ value: norm(e.path) === norm(PROJECT) }))
  on('fs.list', (_, e) => ({
    value: [...byPath.entries()]
      .filter(([path]) => path.startsWith(`${norm(e.path)}/`))
      .map(([path, file]) => ({
        name: path.slice(norm(e.path).length + 1),
        kind: 'file' as const,
        size: file.text.length,
        mtimeMs: file.mtimeMs,
        isLink: false,
      })),
  }))
  on('fs.read', (_, e) => ({ value: byPath.get(norm(e.path))?.text ?? '' }))
  on('agent.register', (_, e) => {
    registered.push(e)
    return { value: { agent: `agent-sync:${e.name}` } }
  })

  return { clock, registered, toasts }
}

test('a file made after the engine started is registered as agent-sync:<name>', async ($, on) => {
  const { registered } = beneath(on, { [`${PROJECT}/code-reviewer.md`]: { mtimeMs: AFTER, text: AGENT } })

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })

  expect(registered.map(r => r.name)).toEqual(['code-reviewer'])
  expect(registered[0]?.tools).toEqual(['Read', 'Grep', 'Bash'])
})

test('a file the engine loaded at start is left to the engine', async ($, on) => {
  const { registered } = beneath(on, { [`${PROJECT}/code-reviewer.md`]: { mtimeMs: BEFORE, text: AGENT } })

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })

  expect(registered.length).toBe(0)
})

test('a broken file is reported and not registered', async ($, on) => {
  const { registered, toasts } = beneath(on, {
    [`${PROJECT}/code-reviewer.md`]: { mtimeMs: AFTER, text: 'sin frontmatter' },
  })

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })

  expect(registered.length).toBe(0)
  expect(toasts.some(t => t.includes('no se cargó'))).toBe(true)
})

test('an unchanged file is registered once, however many ticks pass', async ($, on) => {
  const { clock, registered } = beneath(on, { [`${PROJECT}/code-reviewer.md`]: { mtimeMs: AFTER, text: AGENT } })

  await $.session.start({ cwd: '/work/app', surface: 'desktop', isInteractive: true })
  await clock.advance(6000)

  expect(registered.length).toBe(1)
})
