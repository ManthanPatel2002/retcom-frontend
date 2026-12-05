import { describe, expect, it } from 'vitest'
import { parseFrames } from '../ask'

describe('parseFrames (Ask SSE)', () => {
  it('parses complete frames and keeps the partial tail', () => {
    const buf = 'data: {"type":"meta","model":"m","context":["regime"]}\n\ndata: {"type":"text","text":"Hi"}\n\ndata: {"type":"te'
    const r = parseFrames(buf)
    expect(r.events).toEqual([
      { type: 'meta', model: 'm', context: ['regime'] },
      { type: 'text', text: 'Hi' },
    ])
    expect(r.rest).toBe('data: {"type":"te')
  })

  it('drops malformed JSON and unknown event types', () => {
    const r = parseFrames('data: {bad\n\ndata: {"type":"evil","x":1}\n\n: comment\n\ndata: {"type":"done","status":"ok","served_by":null}\n\n')
    expect(r.events).toEqual([{ type: 'done', status: 'ok', served_by: null }])
    expect(r.rest).toBe('')
  })

  it('handles an empty buffer', () => {
    expect(parseFrames('')).toEqual({ events: [], rest: '' })
  })
})
