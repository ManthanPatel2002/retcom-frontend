// Ask Nakshatra client: POST + Server-Sent Events read from the fetch body. Every event is zod-checked.
import { ApiError, BASE, csrf } from './http'
import { AskEvent } from './schemas'

export interface AskRequest {
  question: string
  rec_id?: string
  symbol?: string
}

/** Parse complete `data: {...}` frames out of a buffer; returns events and the unparsed rest. */
export function parseFrames(buf: string): { events: AskEvent[]; rest: string } {
  const parts = buf.split('\n\n')
  const rest = parts.pop() ?? ''
  const events: AskEvent[] = []
  for (const p of parts) {
    const line = p.split('\n').find((l) => l.startsWith('data: '))
    if (!line) continue
    let raw: unknown
    try {
      raw = JSON.parse(line.slice(6))
    } catch {
      continue
    }
    const ok = AskEvent.safeParse(raw)
    if (ok.success) events.push(ok.data)
  }
  return { events, rest }
}

export async function ask(req: AskRequest, onEvent: (e: AskEvent) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetch(`${BASE}/api/v1/advisor/ask`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf(), Accept: 'text/event-stream' },
    body: JSON.stringify(req),
    signal,
  })
  if (!res.ok || !res.body) {
    const body: unknown = await res.json().catch(() => null)
    const detail = (body as { detail?: unknown } | null)?.detail
    throw new ApiError(res.status, typeof detail === 'string' ? detail : 'Ask failed. Try again.')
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
