export type AgentSpecFields = {
  name: string
  description: string
  prompt: string
  tools?: string[]
  disallowedTools?: string[]
  skills?: string[]
  model?: string
  effort?: string
  permissionMode?: string
  maxTurns?: number
}

export type ParsedAgent = { ok: true; spec: AgentSpecFields } | { ok: false; reason: string }

type Raw = string | string[]

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/
const NAME = /^[A-Za-z0-9_-]{1,64}$/

const unquote = (value: string) => value.trim().replace(/^(["'])([\s\S]*)\1$/, '$2')

const readFields = (block: string) => {
  const lines = block.split(/\r?\n/)
  const fields: Record<string, Raw> = {}
  let key = ''

  for (let at = 0; at < lines.length; at++) {
    const line = lines[at] ?? ''
    const top = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)

    if (top) {
      key = top[1] ?? ''
      const value = (top[2] ?? '').trim()

      if (value === '|' || value === '>') {
        const body: string[] = []
        while (at + 1 < lines.length && /^\s+\S/.test(lines[at + 1] ?? '')) {
          at += 1
          body.push((lines[at] ?? '').trim())
        }
        fields[key] = value === '|' ? body.join('\n') : body.join(' ')
      } else {
        fields[key] = value === '' ? [] : unquote(value)
      }
      continue
    }

    const item = /^\s*-\s+(.*)$/.exec(line)
    const current = fields[key]
    if (item && Array.isArray(current)) current.push(unquote(item[1] ?? ''))
  }

  return fields
}

const asText = (raw: Raw | undefined) => (typeof raw === 'string' ? raw : '')

const asList = (raw: Raw | undefined) => {
  if (raw === undefined) return []
  const items = Array.isArray(raw) ? raw : raw.replace(/^\[|\]$/g, '').split(',')
  return items.map(unquote).filter(item => item !== '')
}

export const parseAgentFile = (source: string, stem: string): ParsedAgent => {
  const text = source.replace(/^﻿/, '')
  const head = FRONT.exec(text)
  if (!head) return { ok: false, reason: 'falta el bloque frontmatter entre ---' }

  const fields = readFields(head[1] ?? '')
  const name = asText(fields.name) || stem
  if (!NAME.test(name)) return { ok: false, reason: `nombre inválido "${name}"` }

  const description = asText(fields.description)
  if (description === '') return { ok: false, reason: 'falta description' }

  const prompt = text.slice((head[0] ?? '').length).trim()
  if (prompt === '') return { ok: false, reason: 'el cuerpo está vacío' }

  const spec: AgentSpecFields = { name, description, prompt }

  const tools = asList(fields.tools)
  if (tools.length > 0) spec.tools = tools
  const disallowedTools = asList(fields.disallowedTools)
  if (disallowedTools.length > 0) spec.disallowedTools = disallowedTools
  const skills = asList(fields.skills)
  if (skills.length > 0) spec.skills = skills

  const model = asText(fields.model)
  if (model !== '') spec.model = model
  const effort = asText(fields.effort)
  if (effort !== '') spec.effort = effort
  const permissionMode = asText(fields.permissionMode)
  if (permissionMode !== '') spec.permissionMode = permissionMode
  const maxTurns = Number(asText(fields.maxTurns))
  if (Number.isInteger(maxTurns) && maxTurns > 0) spec.maxTurns = maxTurns

  return { ok: true, spec }
}
