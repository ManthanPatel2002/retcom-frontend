// 03 · Option Chain — live chain (OI / greeks views), summary tiles (PCR, max pain, ATM IV, IV rank,
// walls), and the strategy builder (templates, legs, payoff at expiry, POP, net greeks, margin).
// Orders are paper only: "Paper trade" sends a basket to the paper engine; "Review & execute" is
// disabled (live trading comes later).
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { PayoffChart } from '../components/PayoffChart'
import { ComingLater, EmptyState, ErrorState, Loading } from '../components/states'
import { SectionHead } from '../components/widgets'
import { useQuotes } from '../ctx/live'
import { useSession } from '../ctx/session'
import { useStrategy } from '../ctx/strategy'
import { errText, useToast } from '../ctx/toast'
import { useRecSummary } from '../lib/advisor-hooks'
import { dec, fmt, inr } from '../lib/decimal'
import { api } from '../lib/http'
import type { Chain, ChainCell } from '../lib/schemas'
import { atmOf, TEMPLATES, type TemplateKey, templateLegs } from '../lib/strategies'
import { istShort } from '../lib/time'

const UNDERLYINGS = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'SENSEX', 'RELIANCE', 'HDFCBANK', 'INFY', 'TCS', 'SBIN']
const SAFE_UND = /^[A-Z0-9&-]{1,40}$/
type View = 'oi' | 'greeks'

function lakh(n: number | undefined): string {
  return n === undefined ? '—' : (n / 100_000).toFixed(1)
}

function Tile({ label, value, sub, title }: { label: string; value: string; sub?: string; title?: string }) {
  return (
    <div className="cell" title={title}>
      <div className="lbl">{label}</div>
      <div className="px">{value}</div>
      {sub && <div className="chg faint">{sub}</div>}
    </div>
  )
}

function Summary({ c }: { c: Chain }) {
  const s = c.summary
  if (!s) return null
  const iv = s.iv
  return (
    <section className="ticker" aria-label="Chain summary">
      <Tile label="PCR (OI)" value={s.pcr_oi ?? '—'} sub={`${s.strikes_used} strikes shown`} title="Put OI ÷ call OI over the strikes shown" />
      <Tile
        label="Max pain"
        value={s.max_pain ? fmt(dec(s.max_pain), 0) : '—'}
        sub={s.max_pain_distance_pct ? `${s.max_pain_distance_pct}% from spot${s.max_pain_near ? ' · near' : ''}` : undefined}
        title="Opinion / weak evidence: expiry-day context only"
      />
      <Tile label="ATM IV" value={s.atm_iv !== null ? `${s.atm_iv.toFixed(1)}%` : '—'} sub={s.atm_strike ? `strike ${fmt(dec(s.atm_strike), 0)}` : undefined} />
      <Tile
        label="IV rank"
        value={iv.status === 'ok' ? String(Math.round(iv.rank)) : '—'}
        sub={
          iv.status === 'ok'
            ? `percentile ${Math.round(iv.percentile)} · ${iv.days}d`
            : iv.status === 'insufficient_history'
              ? `insufficient history (${iv.days}/${iv.needed} days)`
              : 'no ATM IV'
        }
      />
      <Tile label="Call wall" value={s.call_wall ? fmt(dec(s.call_wall), 0) : '—'} sub="largest call OI" title="Opinion: resistance context" />
      <Tile label="Put wall" value={s.put_wall ? fmt(dec(s.put_wall), 0) : '—'} sub="largest put OI" title="Opinion: support context" />
    </section>
  )
}

function ChainTable({ c, view, onPick }: { c: Chain; view: View; onPick: (cell: ChainCell, kind: 'CE' | 'PE', strike: string, price: string) => void }) {
  const tokens = c.rows.flatMap((r) => [r.CE?.token, r.PE?.token].filter((t): t is string => !!t))
  const live = useQuotes(tokens)
  const spot = c.spot ? Number(c.spot) : null
  const atm = atmOf(c.rows, c.spot)
  const ltp = (cell: ChainCell | undefined) => (cell ? (live.get(cell.token)?.p ?? cell.ltp ?? null) : null)
  const chg = (cell: ChainCell | undefined) => {
    const p = ltp(cell)
    if (!p || !cell?.close) return null
    return dec(p) - dec(cell.close)
  }
  const cols = (cell: ChainCell | undefined): string[] =>
    view === 'oi'
      ? [lakh(cell?.oi), cell?.iv?.toFixed(1) ?? '—', cell?.delta?.toFixed(2) ?? '—']
      : [cell?.theta?.toFixed(1) ?? '—', cell?.vega?.toFixed(1) ?? '—', cell?.delta?.toFixed(2) ?? '—']
  const heads = view === 'oi' ? ['OI (L)', 'IV', 'Δ'] : ['Θ', 'Vega', 'Δ']
  const ltpCell = (cell: ChainCell | undefined, kind: 'CE' | 'PE', strike: string, itm: boolean) => {
    const p = ltp(cell)
    const ch = chg(cell)
    return (
      <>
        <td className={`num ${itm ? 'itm' : ''} ${ch === null ? '' : ch >= 0n ? 'pos' : 'neg'}`}>{ch === null ? '—' : fmt(ch)}</td>
        <td className={`num ${itm ? 'itm' : ''}`}>
          {cell && p ? (
            <button className="ltp" title={`Add ${strike} ${kind} to the builder`} onClick={() => onPick(cell, kind, strike, p)}>
              {fmt(dec(p))}
            </button>
          ) : (
            '—'
          )}
        </td>
      </>
    )
  }
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="chain">
        <thead>
          <tr>
            <th colSpan={5} style={{ textAlign: 'center' }}>Calls</th>
            <th />
            <th colSpan={5} style={{ textAlign: 'center' }}>Puts</th>
          </tr>
          <tr>
            {heads.map((h) => <th key={`c${h}`} className="num">{h}</th>)}
            <th className="num">Chg</th>
            <th className="num">LTP</th>
            <th className="num">Strike</th>
            <th className="num">LTP</th>
            <th className="num">Chg</th>
            {[...heads].reverse().map((h) => <th key={`p${h}`} className="num">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {c.rows.map((r) => {
            const k = Number(r.strike)
            const ceItm = spot !== null && k < spot
            const peItm = spot !== null && k > spot
            return (
              <tr key={r.strike} className={r.strike === atm ? 'atm' : ''}>
                {cols(r.CE).map((v, i) => <td key={`c${i}`} className={`num ${ceItm ? 'itm' : ''}`}>{v}</td>)}
                {ltpCell(r.CE, 'CE', r.strike, ceItm)}
                <td className="num strike"><strong>{fmt(dec(r.strike), 0)}</strong></td>
                {(() => {
                  const p = ltp(r.PE)
                  const ch = chg(r.PE)
                  return (
                    <>
                      <td className={`num ${peItm ? 'itm' : ''}`}>
                        {r.PE && p ? (
                          <button className="ltp" title={`Add ${r.strike} PE to the builder`} onClick={() => r.PE && onPick(r.PE, 'PE', r.strike, p)}>
                            {fmt(dec(p))}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className={`num ${peItm ? 'itm' : ''} ${ch === null ? '' : ch >= 0n ? 'pos' : 'neg'}`}>{ch === null ? '—' : fmt(ch)}</td>
                    </>
                  )
                })()}
                {[...cols(r.PE)].reverse().map((v, i) => <td key={`p${i}`} className={`num ${peItm ? 'itm' : ''}`}>{v}</td>)}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Builder({ c }: { c: Chain | undefined }) {
  const { legs, add, update, remove, clear } = useStrategy()
  const { account } = useSession()
  const toast = useToast()
  const recs = useRecSummary()
  const optionIdeas = recs.data?.by_style.find((s) => s.key === 'options')?.count ?? 0
  const [busy, setBusy] = useState(false)
  const spot = c?.spot ?? null
  const legKey = legs.map((l) => `${l.token}:${l.side}:${l.lots}:${l.price}`).join('|')
  const pay = useQuery({
    queryKey: ['payoff', legKey, spot],
    queryFn: () => api.payoff(spot ?? '0', legs.map((l) => ({ token: l.token, side: l.side, qty: l.lots * l.lot_size, price: l.price }))),
    enabled: legs.length > 0 && !!spot && legs.every((l) => /^\d+(\.\d{1,2})?$/.test(l.price)),
    placeholderData: (p) => p,
  })

  function applyTemplate(key: TemplateKey) {
    if (!c) return
    const picks = templateLegs(key, c.rows, atmOf(c.rows, c.spot))
    if (!picks) {
      toast('Not enough strikes with prices for this template.', 'bad')
      return
    }
    const priced = picks.filter((p) => p.cell.ltp)
    if (priced.length !== picks.length) {
      toast('Some legs have no price yet; wait for live quotes.', 'bad')
      return
    }
    clear()
    for (const p of picks) add(p.cell, p.kind, p.strike, p.cell.ltp ?? '0', p.side)
  }

  async function paperTrade() {
    if (!account) return
    setBusy(true)
    try {
      await api.basket(
        account.id,
        legs.map((l) => ({ token: l.token, side: l.side, qty: l.lots * l.lot_size, order_type: 'MARKET' as const, product: 'NRML' as const, validity: 'DAY' as const })),
        true,
      )
      toast('Strategy sent to the paper desk')
    } catch (e) {
      toast(errText(e), 'bad')
    } finally {
      setBusy(false)
    }
  }

  const p = pay.data
  const g = p?.net_greeks
  return (
    <div className="card">
      <SectionHead title="Strategy builder" right={legs.length > 0 ? <button className="small ghost" onClick={clear}>Clear</button> : undefined} />
      <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
        <span className="chip" title={optionIdeas ? 'Open AI Advisor → Options' : 'No live options idea from the agents'}>
          Agent suggested · {optionIdeas}
        </span>
        {TEMPLATES.map((t) => (
          <button key={t.key} className="small" disabled={!c} onClick={() => applyTemplate(t.key)}>{t.label}</button>
        ))}
      </div>
      {legs.length === 0 ? (
        <EmptyState title="No legs yet">Click an LTP in the chain or pick a template.</EmptyState>
      ) : (
        <div className="list">
          {legs.map((l, i) => (
            <div key={`${l.token}-${i}`} className="li">
              <button className={`small ${l.side === 'BUY' ? 'buy' : 'sell'}`} onClick={() => update(i, { side: l.side === 'BUY' ? 'SELL' : 'BUY' })} aria-label="Flip side">
                {l.side}
              </button>
              <input type="number" min={1} max={100} aria-label="Lots" style={{ width: 56 }} value={l.lots} onChange={(e) => update(i, { lots: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} />
              <span className="grow small-text">lot · {fmt(dec(l.strike), 0)} {l.kind}</span>
              <span className="faint small-text">@</span>
              <input aria-label="Entry price" style={{ width: 80 }} value={l.price} inputMode="decimal" onChange={(e) => update(i, { price: e.target.value.slice(0, 12) })} />
              <button className="small ghost" onClick={() => remove(i)} aria-label="Remove leg">×</button>
            </div>
          ))}
        </div>
      )}
      {legs.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="lbl" style={{ marginBottom: 6 }}>Payoff at expiry</div>
          {!spot ? (
            <EmptyState title="No spot price">Payoff needs the underlying's live price.</EmptyState>
          ) : pay.error ? (
            <ErrorState error={pay.error} />
          ) : !p ? (
            <Loading rows={4} />
          ) : (
            <>
              <PayoffChart p={p} spot={spot} />
              <div className="levels" style={{ marginTop: 8 }}>
                <div><div className="lbl">Max profit</div><div className="v pos">{p.max_profit ? inr(p.max_profit, 0) : 'Unlimited'}</div></div>
                <div><div className="lbl">Max loss</div><div className="v neg">{p.max_loss ? inr(p.max_loss, 0) : 'Unlimited'}</div></div>
                <div title="Lognormal model with the legs' implied vol; an estimate, not a promise"><div className="lbl">POP</div><div className="v">{p.pop_pct !== null && p.pop_pct !== undefined ? `${p.pop_pct.toFixed(0)}%` : '—'}</div></div>
                <div><div className="lbl">Net Δ</div><div className="v">{g ? g.delta.toFixed(2) : '—'}</div></div>
                <div><div className="lbl">Θ / day</div><div className={`v ${g && g.theta < 0 ? 'neg' : 'pos'}`}>{g ? `₹ ${g.theta.toFixed(0)}` : '—'}</div></div>
                <div title={p.margin_note}><div className="lbl">Margin (est.)</div><div className="v">{p.margin_est ? inr(p.margin_est, 0) : '—'}</div></div>
              </div>
              <div className="small-text faint" style={{ marginTop: 6 }}>
                Net premium {inr(p.net_premium)} · breakeven {p.breakevens.map((b) => fmt(dec(b), 0)).join(' / ') || '—'} · before charges.
              </div>
            </>
          )}
          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            <button className="primary" disabled={!account || busy} onClick={() => void paperTrade()}>
              {busy ? 'Sending…' : 'Paper trade'}
            </button>
            <button disabled title="Live trading is coming later.">Review &amp; execute</button>
            <ComingLater>Live orders: coming later</ComingLater>
          </div>
        </div>
      )}
    </div>
  )
}

export function OptionChainPage() {
  const [params, setParams] = useSearchParams()
  const raw = (params.get('symbol') ?? 'NIFTY').toUpperCase()
  const und = SAFE_UND.test(raw) ? raw : 'NIFTY'
  const expiry = params.get('expiry') ?? undefined
  const [view, setView] = useState<View>('oi')
  const strat = useStrategy()
  const chain = useQuery({
    queryKey: ['chain', und, expiry],
    queryFn: () => api.chain(und, expiry),
    refetchInterval: 15_000, // IV/greeks/summary recomputed server-side; LTPs stream live
    placeholderData: (p) => p,
  })
  const c = chain.data

  function setParam(k: string, v: string | null) {
    const p = new URLSearchParams(params)
    if (v === null) p.delete(k)
    else p.set(k, v)
    setParams(p, { replace: true })
  }

  return (
    <div className="page">
      <section className="card">
        <div className="row" style={{ flexWrap: 'wrap', gap: 16 }}>
          <div className="grow">
            <div className="lbl">Option chain · live greeks</div>
            <div className="row" style={{ marginTop: 6 }}>
              <select aria-label="Underlying" value={und} onChange={(e) => { strat.clear(); setParams({ symbol: e.target.value }, { replace: true }) }}>
                {(UNDERLYINGS.includes(und) ? UNDERLYINGS : [und, ...UNDERLYINGS]).map((u) => <option key={u}>{u}</option>)}
              </select>
              <h2 style={{ margin: 0 }} className="mono">{c?.spot ? fmt(dec(c.spot)) : '—'}</h2>
            </div>
          </div>
          <div className="tabs" role="tablist" aria-label="Expiry">
            {(c?.expiries ?? []).slice(0, 6).map((e) => (
              <button key={e} role="tab" aria-selected={c?.expiry === e} className={c?.expiry === e ? 'on' : ''} onClick={() => setParam('expiry', e)}>
                {istShort(`${e}T10:00:00Z`).split(',')[0]}
              </button>
            ))}
          </div>
        </div>
      </section>
      {chain.error ? (
        <div className="card"><ErrorState error={chain.error} onRetry={() => void chain.refetch()} /></div>
      ) : !c ? (
        <div className="card"><Loading rows={8} /></div>
      ) : (
        <>
          <Summary c={c} />
          <section className="g-main">
            <div className="card">
              <SectionHead
                title="Chain"
                right={
                  <div className="seg" role="group" aria-label="Columns">
                    <button className={view === 'oi' ? 'on' : ''} onClick={() => setView('oi')}>OI</button>
                    <button className={view === 'greeks' ? 'on' : ''} onClick={() => setView('greeks')}>Greeks</button>
                  </div>
                }
              />
              <div className="small-text faint" style={{ marginBottom: 8 }}>Click LTP to add a leg · shaded = in the money · {c.spot ? 'ATM outlined' : 'no spot price yet'}</div>
              {c.rows.length === 0 ? <EmptyState title="No strikes for this expiry" /> : <ChainTable c={c} view={view} onPick={(cell, kind, strike, price) => strat.add(cell, kind, strike, price)} />}
            </div>
            <Builder c={c} />
          </section>
        </>
      )}
    </div>
  )
}
