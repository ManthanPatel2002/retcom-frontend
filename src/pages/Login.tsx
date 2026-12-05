import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { errText } from '../ctx/toast'
import { Logo } from '../components/icons'
import { api } from '../lib/http'

export function Login() {
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await api.login(email, password)
      setPassword('')
      await qc.invalidateQueries({ queryKey: ['me'] })
    } catch (e2) {
      setErr(errText(e2))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <form className="card" onSubmit={submit}>
        <div className="brand" style={{ padding: 0 }}>
          <Logo />
          <div>
            <div className="name">Nakshatra AI</div>
            <div className="sub">Advisor · NSE / BSE · <span className="paper-flag">PAPER</span></div>
          </div>
        </div>
        <p className="muted">Research, paper trade and review with live market data. Orders are paper only.</p>
        <input type="email" placeholder="Email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} />
        <input type="password" placeholder="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required maxLength={128} />
        {err && <div className="error">{err}</div>}
        <button className="primary" disabled={busy}>Sign in</button>
        <p className="muted" style={{ fontSize: '0.8rem' }}>Invite only. Ask the admin for an account.</p>
      </form>
    </div>
  )
}
