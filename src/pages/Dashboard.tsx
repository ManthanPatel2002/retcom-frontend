import { type FormEvent, useState } from 'react'
import { Pnl, Stat } from '../components/ui'
import { errText, useToast } from '../ctx/toast'
import { dec, inr } from '../lib/decimal'
import { api } from '../lib/http'
import { useLiveFunds } from '../ctx/live'
import { useSession } from '../ctx/session'
import { HoldingsTable, PositionsTable } from './positions'
import { useHoldings, usePositions } from '../lib/queries'

export function CreateAccount() {
  const { refreshAccounts } = useSession()
  const toast = useToast()
  const [name, setName] = useState('Main')
  const [capital, setCapital] = useState('500000')
  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      await api.createAccount(name, capital)
      refreshAccounts()
      toast('Paper account created')
    } catch (e2) {
      toast(errText(e2), 'bad')
    }
  }
  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 420 }}>
      <h2>Create a paper account</h2>
      <p className="muted">Virtual money only. You can add funds later.</p>
      <div className="row">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
        <input value={capital} onChange={(e) => setCapital(e.target.value)} inputMode="decimal" pattern="\d+(\.\d{1,2})?" required />
        <button className="primary">Create</button>
      </div>
    </form>
  )
}

export function Dashboard() {
  const { account } = useSession()
  const funds = useLiveFunds(account?.id ?? null)
  const pos = usePositions()
  const hold = useHoldings()
  const f = (k: string) => dec(funds?.[k] ?? '0')
  return (
    <>
      <div className="grid cards">
        <Stat label="Equity">{funds ? inr(f('equity')) : '—'}</Stat>
        <Stat label="Available margin">{funds ? inr(f('available')) : '—'}</Stat>
        <Stat label="Margin used">{funds ? inr(f('margin_used')) : '—'}</Stat>
        <Stat label="Cash">{funds ? inr(f('cash')) : '—'}</Stat>
        <Stat label="Today's P&L">{funds ? <Pnl v={f('day_pnl')} /> : '—'}</Stat>
      </div>
      {funds?.kill_switch === '1' && <div className="card error">Kill switch is ON: new orders are blocked for today.</div>}
      <div className="card">
        <h2>Positions</h2>
        <PositionsTable rows={pos.data ?? []} />
      </div>
      <div className="card">
        <h2>Holdings</h2>
        <HoldingsTable rows={hold.data ?? []} />
      </div>
    </>
  )
}
