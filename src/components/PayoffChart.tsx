// Payoff-at-expiry SVG (D8: custom SVG). Geometry is display-only (floats OK); values shown as text
// come from the server as exact strings.
import type { Payoff } from '../lib/schemas'

export function PayoffChart({ p, spot, height = 220 }: { p: Payoff; spot: string | null; height?: number }) {
  const W = 640
  const H = height
  const pts = p.points.map(([x, y]) => [Number(x), Number(y)] as const)
  if (pts.length < 2) return null
  const xs = pts.map((q) => q[0])
  const ys = pts.map((q) => q[1])
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
  const [y0, y1] = [Math.min(...ys, 0), Math.max(...ys, 0)]
  const sx = (x: number) => 48 + ((x - x0) / (x1 - x0 || 1)) * (W - 60)
  const sy = (y: number) => 12 + (1 - (y - y0) / (y1 - y0 || 1)) * (H - 36)
  const path = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ')
  const area = `${path} L${sx(x1).toFixed(1)},${sy(0).toFixed(1)} L${sx(x0).toFixed(1)},${sy(0).toFixed(1)} Z`
  const zero = sy(0)
  const s = spot ? Number(spot) : null
  const label = (v: number) => Math.round(v).toLocaleString('en-IN')
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Payoff at expiry" style={{ fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}>
      <defs>
        <clipPath id="pf-above"><rect x="0" y="0" width={W} height={zero} /></clipPath>
        <clipPath id="pf-below"><rect x="0" y={zero} width={W} height={H - zero} /></clipPath>
      </defs>
      <path d={area} fill="rgba(61,220,151,.14)" clipPath="url(#pf-above)" />
      <path d={area} fill="rgba(255,61,110,.14)" clipPath="url(#pf-below)" />
      <line x1={48} x2={W - 12} y1={zero} y2={zero} stroke="#3A2D5C" />
      <path d={path} stroke="#3DDC97" strokeWidth={2} fill="none" clipPath="url(#pf-above)" />
      <path d={path} stroke="#FF5C7A" strokeWidth={2} fill="none" clipPath="url(#pf-below)" />
      {s !== null && s >= x0 && s <= x1 && (
        <>
          <line x1={sx(s)} x2={sx(s)} y1={12} y2={H - 24} stroke="#C4A6FF" strokeDasharray="4 4" />
          <text x={sx(s) + 4} y={22} fill="#C4A6FF">Spot {label(s)}</text>
        </>
      )}
      {p.breakevens.map((b) => (
        <text key={b} x={sx(Number(b)) - 22} y={H - 6} fill="#A89BC2">BE {label(Number(b))}</text>
      ))}
      <text x={4} y={sy(y1) + 4} fill="#6FE8B4">{label(y1)}</text>
      <text x={4} y={sy(y0)} fill="#FF8FA8">{label(y0)}</text>
    </svg>
  )
}
