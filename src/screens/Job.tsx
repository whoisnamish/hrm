import { Pencil } from 'lucide-react'
import { STANDING } from '@/lib/files'
import { fullDate } from '@/lib/dates'
import { joinsLater, placed, standing, useStore, type Line, type Standing } from '@/store'
import type { Person } from '@/types'
import { Button, Card, Select, Tag } from '@/ui/kit'
import { tenure } from './People'

const TONES: Record<Standing['state'], '' | 'green' | 'amber' | 'blue'> = { later: '', probation: 'blue', due: 'amber', confirmed: 'green', left: '' }

/** Where their job stands. An employee sees that it is being decided, not that HR is late. */
export function StandingTag({ person: p, mine }: { person: Person; mine?: boolean }) {
  const { state } = useStandingOf(p)
  return <Tag tone={mine && state === 'due' ? 'blue' : TONES[state]}>{mine && state === 'due' ? 'Waiting for confirmation' : STANDING[state]}</Tag>
}
const useStandingOf = (p: Person) => { const s = useStore(); return standing(s, p) }

/** Time here, confirmation, manager and team, side by side. HR can open the reporting chart from it. */
export function JobFacts({ person: p, line: { manager, team }, mine, onLine }: { person: Person; line: Line; mine?: boolean; onLine?: () => void }) {
  const { state, date } = useStandingOf(p)
  const names = team.slice(0, 3).map((t) => t.name.split(' ')[0]).join(', ') + (team.length > 3 ? ` and ${team.length - 3} more` : '')
  return (
    <Card className="jobfacts">
      <div><span>{mine ? 'Your time here' : 'Time here'}</span><b>{joinsLater(p) ? 'Not started' : tenure(p)}</b><small>{joinsLater(p) ? 'Joins' : 'Joined'} {fullDate(p.since)}</small></div>
      <div>
        <span>{state === 'confirmed' ? 'Confirmed on' : state === 'due' ? 'Probation ended' : state === 'left' ? 'Confirmation' : p.confirmed ? 'Confirmed from' : 'Probation until'}</span>
        <b>{state === 'left' ? 'Never recorded' : fullDate(date)}</b>
        <small>{state === 'confirmed' ? 'Permanent' : state === 'due' ? (mine ? 'HR will confirm your job' : 'Use Record a change to confirm') : state === 'left' ? 'They have left' : 'Not confirmed yet'}</small>
      </div>
      <div>
        <span>Reports to</span>
        <b>{manager?.name ?? (mine || team.length ? 'Nobody' : 'Not chosen')}</b>
        <small>{manager?.role ?? (team.length ? 'Top of the chart' : mine ? 'HR hasn’t chosen anyone' : 'Choose in the chart')}</small>
        {onLine && <Button icon={Pencil} aria-label="Change who they report to" onClick={onLine} />}
      </div>
      <div><span>{mine ? 'Your team' : 'Their team'}</span><b>{team.length ? `${team.length} ${team.length === 1 ? 'person' : 'people'}` : 'Nobody'}</b><small>{names || 'Nobody reports to ' + (mine ? 'you' : 'them')}</small></div>
    </Card>
  )
}

/** Who a new person reports to. It can wait. */
export function BossSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const s = useStore()
  const all = placed(s)
  if (!all.length) return null
  return <Select label="Reports to" name="reportsTo" value={value || 'later'} onChange={(v) => onChange(v === 'later' ? '' : v)} options={[{ value: 'later', name: 'Choose later' }, ...all.map((p) => ({ value: p.id, name: p.name, face: true }))]} />
}

