export type AgentRow = {
  id: string
  type: string
  description: string
  status: string
  parentId?: string
  name?: string
  firstSeenAt: number
  lastSeenAt: number
  endedAt?: number
}

export type AgentStats = {
  busy: boolean
  activityAt?: number
  turnId?: string
  model?: string
  effort?: string
  thinking?: boolean
  saying?: string
  turns: number
  tools: number
  lastTool?: string
  inputTokens: number
  outputTokens: number
}

export type Task = {
  prompt: string
  requestedModel?: string
  background: boolean
}

export type FeedRow = {
  id: string
  agentId?: string
  agentType?: string
  tool: string
  summary: string
  startedAt: number
  endedAt?: number
  isError: boolean
  isDenied: boolean
}

export type Limit = {
  kind: string
  percent: number
  resetsAt?: string
}

export type Cloud = {
  version: string
  model: string
  surfaces: string[]
  turns: number
  startedAt: number
  repo: string
  cost?: number
  contextPercent?: number
  limits: Limit[]
}

export type Tab = 'vivo' | 'actividad' | 'cuenta'

// filter: id de un agente, 'main' para el principal, ausente para todo.
// open: el agente cuya caja de mensaje está abierta.
export type View = { tab: Tab; filter?: string; open?: string }

declare module 'claude-code' {
  interface PluginState {
    'agent-watch': {
      view: View
      roster: AgentRow[]
      stats: Record<string, AgentStats>
      tasks: Record<string, Task>
      feed: FeedRow[]
      cloud: Cloud | null
    }
  }
}
