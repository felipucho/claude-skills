// Formatos y dibujos SVG del panel. Sin $ ni JSX: se pueden probar sueltos.

export const MAIN = 'main'
const FONT = 'system-ui,Segoe UI,sans-serif'
const MUTED = '#8a8377'
const TRACK = '#8a837733'
const TONE_HEX: Record<string, string> = { success: '#22c55e', warning: '#f59e0b', error: '#ef4444' }

export const COLOR: Record<string, string> = {
  [MAIN]: '#d97757',
  'general-purpose': '#5b8def',
  Explore: '#10b981',
  Plan: '#a855f7',
  'cavecrew-builder': '#f59e0b',
  'cavecrew-investigator': '#06b6d4',
  'cavecrew-reviewer': '#ef4444',
  'claude-code-guide': '#ec4899',
  teammate: '#84cc16',
}

const FACE: Record<string, string> = {
  [MAIN]: '<path d="M12 12.6l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z" fill="#fff"/>',
  'general-purpose': '<path d="M9.5 15.5h5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  Explore: '<circle cx="12" cy="15.5" r="1.8" fill="none" stroke="#fff" stroke-width="1.5"/>',
  Plan: '<path d="M9.5 14.5h5M9.5 16.5h3" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>',
  'cavecrew-builder': '<path d="M12.6 13.2l-2 3h1.9l-.9 2.4 2.6-3.2h-1.9z" fill="#fff"/>',
  'cavecrew-investigator': '<path d="M8.8 15.5q3.2-3.4 6.4 0q-3.2 3.4-6.4 0z" fill="none" stroke="#fff" stroke-width="1.4"/>',
  'cavecrew-reviewer': '<path d="M9.5 15.5l1.8 1.7 3.2-3.4" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  'claude-code-guide': '<path d="M9.5 14.2h5M9.5 16.2h5M9.5 18.2h3" stroke="#fff" stroke-width="1.3" stroke-linecap="round"/>',
  teammate: '<path d="M9.5 14.8q2.5 2.6 5 0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  default: '<circle cx="12" cy="15.5" r="1" fill="#fff"/>',
}

const MODEL_COLOR: [string, string][] = [
  ['opus', '#a855f7'],
  ['sonnet', '#3b82f6'],
  ['haiku', '#10b981'],
  ['fable', '#f59e0b'],
]

export const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const clip = (text: string, size: number) => (text.length > size ? `${text.slice(0, size - 1)}…` : text)

export const colorOf = (type: string) =>
  COLOR[type] ??
  `hsl(${[...type].reduce((hue, c) => (hue * 31 + c.charCodeAt(0)) % 360, 0)}, 60%, 55%)`

export const avatar = (type: string) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
  `<rect x="3.5" y="4.5" width="17" height="15" rx="4.5" fill="${colorOf(type)}"/>` +
  '<circle cx="9" cy="10" r="1.7" fill="#fff"/><circle cx="15" cy="10" r="1.7" fill="#fff"/>' +
  (FACE[type] ?? FACE.default) +
  '</svg>'

export const modelColor = (model?: string) =>
  MODEL_COLOR.find(([name]) => model?.toLowerCase().includes(name))?.[1] ?? 'subtle'

export const modelLabel = (model?: string) => {
  const m =
    model &&
    /(?:(\d{1,2})(?:-(\d{1,2})(?!\d))?-)?(opus|sonnet|haiku|fable)(?:-(\d{1,2})(?!\d))?(?:-(\d{1,2})(?!\d))?/i.exec(model)
  if (!m) return model ?? '—'
  const [, preMajor, preMinor, family = '', postMajor, postMinor] = m
  const name = family.charAt(0).toUpperCase() + family.slice(1).toLowerCase()
  const major = postMajor ?? preMajor
  const minor = postMajor === undefined ? preMinor : postMinor
  return major ? `${name} ${major}${minor ? `.${minor}` : ''}` : name
}

export const toneOf = (percent: number) => (percent >= 90 ? 'error' : percent >= 70 ? 'warning' : 'success')

export const bar = (percent: number, cells = 12) => {
  const filled = Math.round((Math.min(100, Math.max(0, percent)) / 100) * cells)
  return '━'.repeat(filled) + '╌'.repeat(cells - filled)
}

export const hm = (ms: number) => new Date(ms).toTimeString().slice(0, 5)
export const hms = (ms: number) => new Date(ms).toTimeString().slice(0, 8)

export const elapsed = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(s / 60)
  return s < 60 ? `${s}s` : m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`
}

export const duration = (ms: number) => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`)

export const tokens = (n: number) =>
  n < 1000 ? `${n}` : n < 1000000 ? `${(n / 1000).toFixed(1)}k` : `${(n / 1000000).toFixed(1)}M`

// Lo último que dijo un agente, en una línea.
export const tail = (text: string, size = 180) => {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > size ? `…${flat.slice(-size)}` : flat
}

const ring = (x: number, label: string, percent: number | undefined) => {
  const r = 30
  const circumference = 2 * Math.PI * r
  const p = percent === undefined ? 0 : Math.min(100, Math.max(0, percent))
  const color = percent === undefined ? MUTED : (TONE_HEX[toneOf(p)] ?? MUTED)
  const value = percent === undefined ? '—' : `${Math.round(p)}%`
  return (
    `<circle cx="${x}" cy="42" r="${r}" fill="none" stroke="${TRACK}" stroke-width="7"/>` +
    `<circle cx="${x}" cy="42" r="${r}" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" ` +
    `stroke-dasharray="${((circumference * p) / 100).toFixed(1)} ${circumference.toFixed(1)}" transform="rotate(-90 ${x} 42)"/>` +
    `<text x="${x}" y="47" text-anchor="middle" font-family="${FONT}" font-size="15" font-weight="700" fill="${color}">${value}</text>` +
    `<text x="${x}" y="92" text-anchor="middle" font-family="${FONT}" font-size="11" fill="${MUTED}">${escapeXml(label)}</text>`
  )
}

// Tablero: anillos de uso a la izquierda, contadores grandes a la derecha.
export const hero = (rings: [string, number | undefined][], numbers: [string, string][]) => {
  const gauges = rings.map(([label, percent], at) => ring(42 + at * 88, label, percent)).join('')
  const counters = numbers
    .map(([value, label], at) => {
      const x = 300 + (at % 2) * 132
      const y = 32 + Math.floor(at / 2) * 46
      return (
        `<text x="${x}" y="${y}" font-family="${FONT}" font-size="22" font-weight="700" fill="${COLOR[MAIN]}">${escapeXml(value)}</text>` +
        `<text x="${x}" y="${y + 16}" font-family="${FONT}" font-size="11" fill="${MUTED}">${escapeXml(label)}</text>`
      )
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 100">${gauges}${counters}</svg>`
}

export type Lane = {
  label: string
  color: string
  start: number
  end: number
  isLive: boolean
  marks: { at: number; isBad: boolean }[]
}

// Línea de tiempo: una fila por agente, barra mientras vivió, un punto por herramienta.
export const timeline = (lanes: Lane[], from: number, to: number) => {
  const width = 560
  const left = 116
  const right = 14
  const top = 22
  const row = 26
  const span = Math.max(1, to - from)
  const x = (at: number) => left + ((Math.min(to, Math.max(from, at)) - from) / span) * (width - left - right)
  const height = top + lanes.length * row + 4

  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map(f => {
      const gx = left + f * (width - left - right)
      return `<line x1="${gx}" y1="${top - 6}" x2="${gx}" y2="${height}" stroke="${TRACK}" stroke-width="1"/>`
    })
    .join('')
  const axis =
    `<text x="${left}" y="12" font-family="${FONT}" font-size="10" fill="${MUTED}">${hm(from)}</text>` +
    `<text x="${width - right}" y="12" text-anchor="end" font-family="${FONT}" font-size="10" fill="${MUTED}">ahora</text>`

  const rows = lanes
    .map((lane, at) => {
      const y = top + at * row
      const x1 = x(lane.start)
      const x2 = Math.max(x1 + 4, x(lane.end))
      const marks = lane.marks
        .map(
          mark =>
            `<circle cx="${x(mark.at).toFixed(1)}" cy="${y + 9}" r="2.6" fill="${mark.isBad ? '#ef4444' : '#ffffff'}" stroke="${lane.color}" stroke-width="1"/>`,
        )
        .join('')
      return (
        `<text x="0" y="${y + 13}" font-family="${FONT}" font-size="11" fill="${MUTED}">${escapeXml(clip(lane.label, 17))}</text>` +
        `<rect x="${x1.toFixed(1)}" y="${y + 3}" width="${(x2 - x1).toFixed(1)}" height="12" rx="6" fill="${lane.color}" opacity="${lane.isLive ? 0.9 : 0.35}"/>` +
        marks
      )
    })
    .join('')
  const now = `<line x1="${x(to)}" y1="${top - 6}" x2="${x(to)}" y2="${height}" stroke="${COLOR[MAIN]}" stroke-width="1.5" stroke-dasharray="3 3"/>`

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${grid}${axis}${rows}${now}</svg>`
}

// Llamadas a herramientas por minuto en los últimos `minutes` minutos.
export const spark = (starts: number[], to: number, minutes = 30) => {
  const counts = Array.from({ length: minutes }, (_, at) => {
    const from = to - (minutes - at) * 60000
    return starts.filter(s => s >= from && s < from + 60000).length
  })
  const max = Math.max(1, ...counts)
  const step = 540 / minutes
  const bars = counts
    .map((n, at) => {
      const h = n === 0 ? 1 : Math.max(3, (n / max) * 44)
      return `<rect x="${(at * step).toFixed(1)}" y="${(50 - h).toFixed(1)}" width="${(step - 3).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${n === 0 ? TRACK : COLOR[MAIN]}"/>`
    })
    .join('')
  const label =
    `<text x="0" y="66" font-family="${FONT}" font-size="10" fill="${MUTED}">hace ${minutes} min</text>` +
    `<text x="540" y="66" text-anchor="end" font-family="${FONT}" font-size="10" fill="${MUTED}">ahora · pico ${max}/min</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 70">${bars}${label}</svg>`
}

// Barras horizontales de las herramientas más usadas.
export const chart = (rows: [string, number][]) => {
  const max = Math.max(1, ...rows.map(([, n]) => n))
  const height = rows.length * 22
  const bars = rows
    .map(([name, n], at) => {
      const y = at * 22
      const width = Math.max(3, Math.round((n / max) * 330))
      return (
        `<text x="0" y="${y + 15}" font-family="${FONT}" font-size="12" fill="${MUTED}">${escapeXml(clip(name, 16))}</text>` +
        `<rect x="120" y="${y + 5}" width="${width}" height="12" rx="6" fill="${COLOR[MAIN]}"/>` +
        `<text x="${126 + width}" y="${y + 15}" font-family="${FONT}" font-size="11" fill="${MUTED}">${n}</text>`
      )
    })
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 ${height}">${bars}</svg>`
}
