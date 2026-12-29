// The one button that starts a full research session. It sends one key per click, so a double
// click or a repeated request can never start two sessions.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { Link } from 'react-router'
import { useResearchCurrent } from '../ctx/research'
import { useSession } from '../ctx/session'
import { errText, useToast } from '../ctx/toast'
import { ui } from '../lib/endpoints'
import { startState, STATUS_TEXT } from '../lib/research'
import { ago } from '../lib/time'

export function StartResearch({ onStarted }: { onStarted?: (id: string) => void }) {
  const { user } = useSession()
  const toast = useToast()
  const qc = useQueryClient()
  const cur = useResearchCurrent()
  const key = useRef<string | null>(null)
  const m = useMutation({
    mutationFn: () => ui.startResearch((key.current ??= crypto.randomUUID())),
    onSuccess: (r) => {
      key.current = null
      toast(r.created ? 'Research started. You can leave this page.' : 'Research is already running.', 'ok')
      onStarted?.(r.id)
    },
    onError: (e) => toast(errText(e), 'bad'), // the key is kept: trying again cannot start a second session
    onSettled: () => qc.invalidateQueries({ queryKey: ['researchSessions'] }),
  })
  const s = startState(cur.data, user?.role === 'admin', m.isPending)
  const last = cur.data?.session
  return (
    <div className="col" style={{ alignItems: 'flex-end', gap: 4 }}>
      <button className="primary" onClick={() => m.mutate()} disabled={s.disabled} aria-busy={m.isPending}>{s.text}</button>
      {cur.error !== null && <span className="small-text neg" role="alert">{errText(cur.error)}</span>}
      {s.note && <span className={`small-text ${s.tone === 'bad' ? 'neg' : 'muted'}`} style={{ maxWidth: 360, textAlign: 'right' }}>{s.note}</span>}
      {last && (
        <span className="faint small-text">
          Last research {ago(last.created_at)}: {STATUS_TEXT[last.status]} · <Link to={`/research?id=${last.id}`}>open</Link>
        </span>
      )}
    </div>
  )
}
