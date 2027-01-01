import { ChevronRight, Network, UserRoundSearch } from 'lucide-react'
import { useState } from 'react'
import { dayMonth } from '@/lib/dates'
import { count } from '@/lib/format'
import { go, swap, useRoute } from '@/router'
import { chart, joinsLater, managerOf, placed, setLine, teamOf, useStore, type Branching } from '@/store'
import type { Person } from '@/types'
import { Avatar, Button, Card, CardHead, Drawer, Form, Icon, PageHead, say, Select, Tabs, Tag, useMistake } from '@/ui/kit'
import { PeopleTabs } from './People'
import { ReportingFocus } from './ReportingFocus'
import { ReportingTree } from './ReportingTree'

const size = (b: Branching): number => b.team.reduce((n, t) => n + 1 + size(t), 0)

/** Who reports to whom, from the top down. Choosing someone here is the one place to change it. */
export function Reporting() {
  const s = useStore()
  const asked = useRoute((r) => (r.route.part === 'reporting' ? r.route.extra : ''))
  const [open, setOpen] = useState(asked)
  const [look, setLook] = useState('1')
  const { tops, loose } = chart(s)
  tops.sort((a, b) => size(b) - size(a))
  const person = s.people.find((p) => p.id === open)
  const close = () => { setOpen(''); if (asked) swap('people', 'reporting') }
  return (
    <div className="stack">
      <PageHead title="People" text="" />
      <PeopleTabs at="reporting" />
      <div className="lookpick"><b>Compare layouts</b><Tabs label="Layout" value={look} onChange={setLook} items={[{ key: '1', name: '1. Full tree' }, { key: '2', name: '2. By person' }, { key: '0', name: 'Backup' }]} /></div>
      {!placed(s).length && <p className="empty">Nobody here yet. Add people first, then choose who they report to.</p>}
      {loose.length > 0 && (
        <Card className={look === '0' ? '' : 'slimloose'}>
          <CardHead icon={UserRoundSearch} title="Not in the chart yet"><span className="right soft small">{count(loose.length, 'person', 'people')}</span></CardHead>
          <p className="soft loosenote">{tops.length ? 'Choose someone to set who they report to.' : 'Start with whoever leads a team. Choose them, then tick the people who report to them.'}</p>
          <div className="loose">{loose.map((p) => <Who key={p.id} person={p} onOpen={setOpen} />)}</div>
        </Card>
      )}
      {look === '1' && tops.length > 0 && <ReportingTree onOpen={setOpen} />}
      {look === '2' && <ReportingFocus onOpen={setOpen} />}
      {look === '0' && tops.length > 0 && (
        <div className="charts">
          {tops.map((b) => (
            <Card key={b.person.id} className="branching">
              <Who person={b.person} under={size(b)} onOpen={setOpen} />
              <Team list={b.team} onOpen={setOpen} />
            </Card>
          ))}
        </div>
      )}
      <Drawer open={!!person} onOpen={(o) => { if (!o) close() }} title={person?.name ?? ''} text={person && `${person.role}, ${person.department}`} face={person?.name}>
        {person && <LineForm key={person.id} person={person} done={close} />}
      </Drawer>
    </div>
  )
}

const Team = ({ list, onOpen }: { list: Branching[]; onOpen: (id: string) => void }) => (
  <ul className="under">{list.map((b) => <li key={b.person.id}><Who person={b.person} under={size(b)} onOpen={onOpen} />{b.team.length > 0 && <Team list={b.team} onOpen={onOpen} />}</li>)}</ul>
)

function Who({ person: p, under = 0, onOpen }: { person: Person; under?: number; onOpen: (id: string) => void }) {
  const s = useStore()
  const gone = p.reportsTo && !managerOf(s, p) ? s.people.find((x) => x.id === p.reportsTo) : undefined
  return (
    <button className="prow" onClick={() => onOpen(p.id)}>
      <Avatar name={p.name} />
      <span className="grow"><b>{p.name}</b><p>{gone ? `${gone.name} left. Needs a new manager` : p.role + (p.lastDay ? `, leaving ${dayMonth(p.lastDay)}` : joinsLater(p) ? `, joins ${dayMonth(p.since)}` : '')}</p></span>
      {under > 0 && <Tag icon={Network}><span className="sr">People below them: </span>{under}</Tag>}
    </button>
  )
}

const NOBODY = 'nobody'
function LineForm({ person: p, done }: { person: Person; done: () => void }) {
  const s = useStore()
  const [to, setTo] = useState(managerOf(s, p)?.id ?? NOBODY)
  const [team, setTeam] = useState(() => teamOf(s, p.id).map((x) => x.id))
  const m = useMistake()
  const others = placed(s).filter((x) => x.id !== p.id)
  const tick = (id: string) => setTeam(team.includes(id) ? team.filter((x) => x !== id) : [...team, id])
  const send = () => {
    const wrong = setLine(p.id, to === NOBODY ? '' : to, team)
    if (wrong) return m.fail('to', wrong)
    done()
    say('Saved')
  }
  return (
    <Form onSend={send}>
      <Select label="Reports to" name="to" value={to} onChange={(v) => { setTo(v); setTeam(team.filter((x) => x !== v)); m.clear() }} options={[{ value: NOBODY, name: 'Nobody' }, ...others.map((x) => ({ value: x.id, name: x.name, face: true }))]} mistake={m.mistake} />
      <h3>Who reports to them</h3>
      <div className="ticks">
        {others.filter((x) => x.id !== to).map((x) => {
          const boss = managerOf(s, x)
          return (
            <label key={x.id} className="option">
              <input type="checkbox" checked={team.includes(x.id)} onChange={() => tick(x.id)} />
              <Avatar name={x.name} size="s" />
              <span className="grow">{x.name}<small>{boss && boss.id !== p.id ? `Now reports to ${boss.name}` : x.role}</small></span>
            </label>
          )
        })}
      </div>
      <div className="formend stay">
        <span style={{ marginRight: 'auto' }}><Button onClick={() => go('people', p.id)}>Open record<Icon of={ChevronRight} /></Button></span>
        <Button kind="dark" type="submit">Save</Button>
      </div>
    </Form>
  )
}
