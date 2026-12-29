// Advisor chat client: POST + Server-Sent Events read from the fetch body (cookies, CSRF header),
// every event zod-checked; plus the REST calls. Nothing is kept in localStorage.
import { z } from 'zod'
import { ApiError, BASE, call, csrf, json } from '../../lib/http'
import {
  AdvisorEvent,
  Analysis,
  ChatQuota,
  ConversationDetail,
  ConversationList,
  Preferences,
} from './schemas'

export interface ChatRequest {
  message: string
  conversation_id?: string
  rec_id?: string // the idea open on the page
}

export const MAX_MESSAGE = 2000

/** Complete SSE frames out of a buffer (``event:`` + ``data:`` lines); returns events and the rest.
 * Frames that are not JSON or fail the schema are dropped (counted in ``dropped``). */
export function parseFrames(buf: string): { events: AdvisorEvent[]; rest: string; dropped: number } {
  const parts = buf.split('\n\n')
  const rest = parts.pop() ?? ''
  const events: AdvisorEvent[] = []
  let dropped = 0
  for (const p of parts) {
    const data = p
      .split('\n')
      .filter((l) => l.startsWith('data: '))
      .map((l) => l.slice(6))
      .join('\n')
    if (!data) continue
    let raw: unknown
    try {
      raw = JSON.parse(data)
    } catch {
      dropped += 1
      continue
    }
    const ok = AdvisorEvent.safeParse(raw)
    if (ok.success) events.push(ok.data)
    else dropped += 1
  }
  return { events, rest, dropped }
}

export async function streamChat(
  req: ChatRequest,
  onEvent: (e: AdvisorEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(`${BASE}/api/v1/advisor/chat`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf(), Accept: 'text/event-stream' },
    body: JSON.stringify(req),
    signal,
  })
  if (!res.ok || !res.body) {
    const body: unknown = await res.json().catch(() => null)
    const detail = (body as { detail?: unknown } | null)?.detail
    throw new ApiError(res.status, typeof detail === 'string' ? detail : 'The advisor could not answer. Try again.')
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const r = parseFrames(buf + value)
    buf = r.rest
    r.events.forEach(onEvent)
  }
  parseFrames(buf + '\n\n').events.forEach(onEvent)
}

const None = z.undefined()
const Deleted = z.object({ deleted: z.number().int() })
const Agents = z.object({
  specialists: z.array(z.object({ id: z.string(), label: z.string(), covers: z.string() })),
  tools: z.array(z.object({ name: z.string(), description: z.string() })),
  model: z.string(),
})

export const chatApi = {
  quota: () => call(ChatQuota, '/advisor/chat/quota'),
  agents: () => call(Agents, '/advisor/agents'),
  conversations: (before?: string) =>
    call(ConversationList, `/advisor/conversations?limit=20${before ? `&before=${encodeURIComponent(before)}` : ''}`),
  conversation: (id: string) => call(ConversationDetail, `/advisor/conversations/${encodeURIComponent(id)}`),
  deleteConversation: (id: string) =>
    call(None, `/advisor/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  deleteAll: () => call(Deleted, '/advisor/conversations', { method: 'DELETE' }),
  analysis: (id: string) => call(Analysis, `/advisor/analysis/${encodeURIComponent(id)}`),
  feedback: (message_id: number, rating: 1 | -1, reason?: string) =>
    call(None, '/advisor/feedback', { method: 'POST', ...json({ message_id, rating, ...(reason ? { reason } : {}) }) }),
  preferences: () => call(Preferences, '/advisor/preferences'),
  deletePreferences: () => call(None, '/advisor/preferences', { method: 'DELETE' }),
}
