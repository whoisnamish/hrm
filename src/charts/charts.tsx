import { useState, type CSSProperties, type ReactNode } from 'react'
import { rupees } from '@/lib/format'

/** Charts only inform. Nothing in the app is done by clicking one. Each has the same facts in words for screen readers. */

export interface TrendPoint { label: string; name: string; value: number; note?: string }

/** Monthly totals as one line. Point at a month to read it. */
export function Trend({ points, height = 168 }: { points: TrendPoint[]; height?: number }) {
  const [at, setAt] = useState<number | null>(null)
  const W = 640, top = 16, bottom = 28
  const values = points.map((p) => p.value)
  const max = Math.max(...values), min = Math.min(...values)
  const low = min - (max - min) * 0.35
  const x = (i: number) => 12 + (i * (W - 24)) / (points.length - 1)
  const y = (v: number) => top + (1 - (v - low) / (max - low)) * (height - top - bottom)
  // Smooth line that never overshoots a value: control points stay level with each end.
  const line = points.map((p, i) => {
    if (!i) return `M${x(0)},${y(p.value)}`
    const mid = (x(i - 1) + x(i)) / 2
    return `C${mid},${y(points[i - 1]!.value)} ${mid},${y(p.value)} ${x(i)},${y(p.value)}`
  }).join('')
  const last = points.length - 1
  const shown = at === null ? null : points[at]!
  return (
    <div className="chart" onPointerLeave={() => setAt(null)}>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={points.map((p) => `${p.name} ${rupees(p.value)}`).join(', ')}>
        <defs>
          <linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2563eb" stopOpacity=".2" /><stop offset="1" stopColor="#2563eb" stopOpacity="0" /></linearGradient>
          <linearGradient id="stroke" x1="0" x2="1"><stop offset="0" stopColor="#93b6f8" /><stop offset="1" stopColor="#2563eb" /></linearGradient>
        </defs>
        <path d={`${line}L${x(last)},${height - bottom}L${x(0)},${height - bottom}Z`} fill="url(#area)" />
        <path className="draw" pathLength={1} d={line} fill="none" stroke="url(#stroke)" strokeWidth="2.5" strokeLinecap="round" />
        {at !== null && <line x1={x(at)} x2={x(at)} y1={top - 8} y2={height - bottom} stroke="#1c1c1e" strokeOpacity=".2" strokeDasharray="3 3" />}
        {points.map((p, i) => (
          <g key={p.name}>
            {(i === last || i === at) && <circle cx={x(i)} cy={y(p.value)} r="5.5" fill={i === last ? '#1c1c1e' : '#2563eb'} stroke="#fff" strokeWidth="2.5" />}
            <text x={x(i)} y={height - 6} textAnchor="middle" style={i === last ? { fill: '#1c1c1e', fontWeight: 600 } : undefined}>{p.label}</text>
            <rect className="hit" x={x(i) - 26} y="0" width="52" height={height} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} />
          </g>
        ))}
      </svg>
      {shown && (
        <div className="readout" style={{ left: `${(x(at!) / W) * 100}%`, transform: `translate(${at! > last - 2 ? '-92%' : at! < 2 ? '-8%' : '-50%'}, -40%)` }}>
          <b>{rupees(shown.value)}</b><br />{shown.name}{shown.note && `, ${shown.note}`}
        </div>
      )}
    </div>
  )
}

export interface DayCount { day: number; weekday: string; office: number; elsewhere: number; away: number; closed: string }

/** Who came in, day by day: up is working, down is away. */
export function DayBars({ days, people }: { days: DayCount[]; people: number }) {
  const [at, setAt] = useState<number | null>(null)
  const W = 640, base = 142, scale = 128 / people, H = Math.ceil(base + 34 + Math.max(...days.map((d) => d.away)) * scale), step = W / days.length, w = 10
  const d = at === null ? null : days[at]!
  return (
    <div className="chart" onPointerLeave={() => setAt(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={days.filter((x) => !x.closed).map((x) => `${x.day}: ${x.office + x.elsewhere} working, ${x.away} away`).join('. ')}>
        {days.map((x, i) => {
          const cx = i * step + step / 2 - w / 2
          const dim = at !== null && at !== i ? 0.35 : 1
          const delay = { animationDelay: `${i * 8}ms` }
          const far = x.elsewhere * scale, near = x.office * scale
          return (
            <g key={x.day} style={{ opacity: dim, transition: 'opacity .15s' }}>
              {x.closed ? <circle cx={cx + w / 2} cy={base - 5} r="2.5" fill="#cfcdc6" /> : (
                <>
                  <rect className="bar up" style={delay} x={cx} y={base - near} width={w} height={near} rx="4" fill="#2563eb" />
                  {x.elsewhere > 0 && <rect className="bar up" style={delay} x={cx} y={base - near - far - 2} width={w} height={far} rx="4" fill="#93b6f8" />}
                  {x.away > 0 && <rect className="bar down" style={delay} x={cx} y={base + 4} width={w} height={x.away * scale} rx="4" fill="#3a3a3f" />}
                </>
              )}
              {(x.day % 5 === 0 || x.day === 1) && <text x={cx + w / 2} y={H - 4} textAnchor="middle">{x.day}</text>}
              <rect className="hit" x={i * step} y="0" width={step} height={H} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} />
            </g>
          )
        })}
      </svg>
      {d && (
        <div className="readout" style={{ left: `${((at! + 0.5) / days.length) * 100}%`, transform: `translate(${at! > 24 ? '-90%' : at! < 6 ? '-10%' : '-50%'}, -30%)` }}>
          <b>{d.weekday} {d.day}</b><br />{d.closed || `${d.office} in office, ${d.elsewhere} elsewhere, ${d.away} away`}
        </div>
      )}
    </div>
  )
}

/** One bar cut into parts, with every part named underneath. */
export const Split = ({ parts, light }: { parts: { name: string; value: number; shown: ReactNode; colour: string }[]; light?: boolean }) => (
  <div>
    <div className="split" aria-hidden>{parts.filter((p) => p.value > 0).map((p) => <i key={p.name} style={{ flexGrow: p.value, background: p.colour }} />)}</div>
    <div className="splitkey">
      {parts.map((p) => (
        <div key={p.name}>
          <b>{p.shown}</b>
          <span className="legend" style={light ? { color: '#ffffffe0' } : undefined}><span><i style={{ background: p.colour }} />{p.name}</span></span>
        </div>
      ))}
    </div>
  </div>
)

export const Dots = ({ of, on, limit = Infinity }: { of: number; on: number; /** Dots past this are marked as over. */ limit?: number }) => (
  <span className="dots" aria-hidden>{Array.from({ length: of }, (_, i) => <i key={i} className={i >= on ? '' : i < limit ? 'on' : 'over'} />)}</span>
)

export function Ring({ part, size = 72, width = 7, colour = '#2563eb', children }: { part: number; size?: number; width?: number; colour?: string; children?: ReactNode }) {
  const r = (size - width) / 2
  const c = 2 * Math.PI * r
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1c1c1e14" strokeWidth={width} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colour} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${c * Math.min(1, Math.max(0.001, part))} ${c}`} style={{ transition: 'stroke-dasharray .4s cubic-bezier(.4,0,.2,1)' } as CSSProperties} />
      </svg>
      {children}
    </div>
  )
}
