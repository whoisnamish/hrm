import { ArrowUp, ChevronRight, Network, Pencil, Search, SquareUser, Users } from 'lucide-react'
import { useState } from 'react'
import { count, first } from '@/lib/format'
import { go } from '@/router'
import { chart, managerOf, placed, teamOf, useStore, type State } from '@/store'
import type { Person } from '@/types'
import { Avatar, Button, Card, CardHead, Icon, Mark } from '@/ui/kit'
import { StandingTag } from './Job'
import { tenure } from './People'

/** From the top of the company down to this person. */
function chain(s: State, p: Person): Person[] {
  const up: Person[] = []
  for (let at = managerOf(s, p); at && !up.includes(at) && at !== p; at = managerOf(s, at)) up.unshift(at)
  return up
}
const below = (s: State, id: string, seen = new Set<string>()): number => teamOf(s, id).filter((p) => !seen.has(p.id)).reduce((n, p) => { seen.add(p.id); return n + 1 + below(s, p.id, seen) }, 0)

/** One person at a time: who is above them, and their team below. Choosing anyone moves there. */
export function ReportingFocus({ onOpen }: { onOpen: (id: string) => void }) {
  const s = useStore()
  const [at, setAt] = useState('')
  const [find, setFind] = useState('')
  const p = placed(s).find((x) => x.id === at)
  const q = find.trim().toLowerCase()
  const found = q ? placed(s).filter((x) => `${x.name} ${x.role} ${x.department}`.toLowerCase().includes(q)).slice(0, 8) : []
  const up = p ? chain(s, p) : []
  const boss = up.at(-1)
  const tops = chart(s).tops.map((b) => b.person)
  const team = p ? teamOf(s, p.id) : tops
  const beside = p ? (boss ? teamOf(s, boss.id) : tops).filter((x) => x.id !== p.id) : []
  const move = (id: string) => { setAt(id); setFind('') }
  return (
    <div className="stack">
      <div className="focushead">
        <nav className="crumbs" aria-label="Reports up to">
          <button onClick={() => move('')} aria-current={p ? undefined : 'page'}>{s.company.name}</button>
          {[...up, ...(p ? [p] : [])].map((x) => <span key={x.id}><Icon of={ChevronRight} /><button aria-current={x === p ? 'page' : undefined} onClick={() => move(x.id)}>{x.name}</button></span>)}
        </nav>
        <div className="search"><Icon of={Search} /><input className="input" aria-label="Find a person" placeholder="Go to a person" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && found[0]) move(found[0].id) }} />
          {q && <div className="found">{found.map((x) => <button key={x.id} className="option" onClick={() => move(x.id)}><Avatar name={x.name} size="s" />{x.name}<span className="soft small">{x.role}</span></button>)}{!found.length && <p className="empty">Nobody matches.</p>}</div>}
        </div>
      </div>
      <div className="focus enter" key={at}>
        {p ? (
          <Card className="iris focusone">
            <button className="above" onClick={() => move(boss?.id ?? '')}><Icon of={ArrowUp} />{boss ? <><Avatar name={boss.name} size="s" /><span>Reports to <b>{boss.name}</b></span></> : <span>Top of <b>{s.company.name}</b></span>}</button>
            <Avatar name={p.name} size="l" />
            <h2>{p.name}</h2>
            <p className="soft">{p.role}, {p.department}</p>
            <div className="facts"><StandingTag person={p} /><span className="tag">{tenure(p)} here</span></div>
            <div className="actions"><Button kind="dark" icon={Pencil} onClick={() => onOpen(p.id)}>Change reporting</Button><Button kind="white" icon={SquareUser} onClick={() => go('people', p.id)}>Record</Button></div>
          </Card>
        ) : (
          <Card className="iris focusone"><Mark {...s.company} big /><h2>{s.company.name}</h2><p className="soft">{count(placed(s).length, 'person', 'people')}, {tops.length} at the top</p></Card>
        )}
        <Card className="focusteam">
          <CardHead icon={Network} title={p ? `${first(p.name)}’s team` : 'At the top'}><span className="right soft small">{p && below(s, p.id) > team.length ? `${team.length} directly, ${below(s, p.id)} in all` : team.length ? count(team.length, 'person', 'people') : ''}</span></CardHead>
          <div className="teamgrid">{team.map((x) => { const n = below(s, x.id); return (
            <button key={x.id} className="press mate" onClick={() => move(x.id)}><Avatar name={x.name} /><span className="grow"><b>{x.name}</b><small>{x.role}</small></span>{n > 0 && <span className="tag"><Icon of={Users} />{n}</span>}</button>
          ) })}</div>
          {!team.length && <p className="empty">Nobody reports to {p ? first(p.name) : 'anyone yet'}.</p>}
          {beside.length > 0 && <div className="beside"><p className="soft small">{boss ? `Also reporting to ${first(boss.name)}` : 'Also at the top'}</p><div>{beside.map((x) => <button key={x.id} onClick={() => move(x.id)}><Avatar name={x.name} size="s" />{x.name}</button>)}</div></div>}
        </Card>
      </div>
    </div>
  )
}
