import { ChevronDown, Maximize, Minus, Plus, Search } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { chart, useStore, type Branching } from '@/store'
import type { Person } from '@/types'
import { Avatar, Button, Icon, Mark } from '@/ui/kit'

const all = (b: Branching): Branching[] => [b, ...b.team.flatMap(all)]
const STEPS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3]

/** The whole company as one tree. People with nobody below them are stacked, so it stays narrow. */
export function ReportingTree({ onOpen }: { onOpen: (id: string) => void }) {
  const s = useStore()
  const { tops } = chart(s)
  const [shut, setShut] = useState<string[]>([])
  const [zoom, setZoom] = useState(1)
  const [find, setFind] = useState('')
  const box = useRef<HTMLDivElement>(null), tree = useRef<HTMLDivElement>(null)
  const held = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const q = find.trim().toLowerCase()
  const everyone = tops.flatMap(all)
  const hits = q ? everyone.filter((b) => `${b.person.name} ${b.person.role} ${b.person.department}`.toLowerCase().includes(q)).map((b) => b.person.id) : []

  const fit = () => {
    const b = box.current, t = tree.current
    if (!b || !t) return
    const real = t.scrollWidth / (Number(t.style.zoom) || 1)
    setZoom(Math.max(0.85, Math.min(1, (b.clientWidth - 8) / real)))
  }
  useLayoutEffect(fit, [])
  // Keeps the middle of the tree in view when it is wider than the window.
  useLayoutEffect(() => { const b = box.current; if (b) b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2 }, [zoom])
  // Someone who was found may sit under a closed branch.
  useEffect(() => {
    if (!q) return
    setShut([])
    requestAnimationFrame(() => box.current?.querySelector('.hit')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }))
  }, [q])

  const step = (by: number) => setZoom((z) => (by > 0 ? STEPS.find((x) => x > z + 0.01) : [...STEPS].reverse().find((x) => x < z - 0.01)) ?? z)
  const down = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || (e.target as HTMLElement).closest('button')) return
    const b = box.current!
    held.current = { x: e.clientX, y: e.clientY, left: b.scrollLeft, top: b.scrollTop }
    b.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent) => { const h = held.current, b = box.current!; if (h) { b.scrollLeft = h.left - (e.clientX - h.x); b.scrollTop = h.top - (e.clientY - h.y) } }
  const toggle = (id: string) => setShut((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))

  const Box = ({ person: p, under }: { person: Person; under: number }) => (
    <div className="nodewrap">
      <button className={`node ${hits.includes(p.id) ? 'hit' : q ? 'dim' : ''}`} onClick={() => onOpen(p.id)}><Avatar name={p.name} /><span><b>{p.name}</b><small>{p.role}</small></span></button>
      {under > 0 && <button className="fold" aria-expanded={!shut.includes(p.id)} aria-label={`${shut.includes(p.id) ? 'Show' : 'Hide'} the ${under} below ${p.name}`} onClick={() => toggle(p.id)}>{under}<Icon of={ChevronDown} /></button>}
    </div>
  )
  const Node = ({ b }: { b: Branching }) => {
    const lead = b.team.filter((t) => t.team.length), alone = b.team.filter((t) => !t.team.length)
    return <>
      {Box({ person: b.person, under: all(b).length - 1 })}
      {b.team.length > 0 && !shut.includes(b.person.id) && (!lead.length ? Stack({ list: alone }) : (
        <ul className="across">
          {lead.map((t) => <li key={t.person.id}>{Node({ b: t })}</li>)}
          {alone.length > 0 && <li key="alone" className="rest">{Stack({ list: alone })}</li>}
        </ul>
      ))}
    </>
  }
  const Stack = ({ list }: { list: Branching[] }) => <ul className="stacked">{list.map((t) => <li key={t.person.id}>{Box({ person: t.person, under: 0 })}</li>)}</ul>

  return (
    <section className="card treecard">
      <div className="tools">
        <div className="search"><Icon of={Search} /><input className="input" aria-label="Find someone in the chart" placeholder="Name, role or department" value={find} onChange={(e) => setFind(e.target.value)} /></div>
        {q && <span className="soft num" aria-live="polite">{hits.length ? `${hits.length} found` : 'Nobody matches'}</span>}
        <span className="right zoomer">
          <Button icon={Minus} aria-label="Smaller" onClick={() => step(-1)} disabled={zoom <= STEPS[0]!} />
          <Button icon={Maximize} onClick={fit} aria-label="Fit to the window" />
          <Button icon={Plus} aria-label="Bigger" onClick={() => step(1)} disabled={zoom >= STEPS.at(-1)!} />
        </span>
      </div>
      <div className="treebox" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }}>
        <div className="tree" ref={tree} style={{ zoom }}>
          <div className="node firm"><Mark {...s.company} /><span><b>{s.company.name}</b><small>{everyone.length} people</small></span></div>
          <ul className="across">{tops.map((b) => <li key={b.person.id}>{Node({ b })}</li>)}</ul>
        </div>
      </div>
    </section>
  )
}
