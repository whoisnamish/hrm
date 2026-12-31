import { Briefcase, GraduationCap, Plus, Trash2, type LucideIcon } from 'lucide-react'
import { useState, type ReactElement } from 'react'
import { TODAY } from '@/data/seed'
import { checkWork, checkYear, clean, overlaps } from '@/lib/checks'
import { fullDate, lengthText, monthsBetween, addDays } from '@/lib/dates'
import { removeEntry, saveEntry } from '@/store'
import type { Education, Person, Work } from '@/types'
import { DateField } from '@/ui/calendar'
import { Button, Card, CardHead, Chip, Field, Form, Pop, say, Select, useMistake } from '@/ui/kit'

const LEVELS = ['School', 'College', 'Higher studies', 'Other']

const Row = ({ icon, title, text, note, ...rest }: { icon: LucideIcon; title: string; text: string; note?: string } & React.ButtonHTMLAttributes<HTMLButtonElement> & { ref?: React.Ref<HTMLButtonElement> }) => (
  <button className="row" {...rest}><Chip icon={icon} /><span className="grow"><b>{title}</b><p>{text}</p>{note && <p>{note}</p>}</span></button>
)

const Ends = ({ onRemove }: { onRemove?: () => void }) => (
  <div className="formend">{onRemove && <Button icon={Trash2} onClick={onRemove}>Remove</Button>}<Button kind="dark" type="submit">Save</Button></div>
)

export function EducationCard({ person: p }: { person: Person }) {
  const list = [...p.education].sort((a, b) => b.year.localeCompare(a.year))
  return (
    <Card>
      <CardHead icon={GraduationCap} title="Education"><span className="right"><EducationForm person={p} trigger={<Button icon={Plus}>Add</Button>} /></span></CardHead>
      <div className="rows">
        {list.map((e) => <EducationForm key={e.id} person={p} entry={e} trigger={<Row icon={GraduationCap} title={e.course} text={`${e.place}, ${e.year}`} note={e.level} />} />)}
        {!list.length && <p className="empty">School, college and higher studies go here.</p>}
      </div>
    </Card>
  )
}

function EducationForm({ person: p, entry, trigger }: { person: Person; entry?: Education; trigger: ReactElement }) {
  const blank = { level: 'College', course: '', place: '', year: '' }
  const [f, set] = useState<Omit<Education, 'id'>>(blank)
  const m = useMistake()
  return (
    <Pop title={entry ? 'Education' : 'Add education'} trigger={trigger} onOpen={(o) => { if (o) { set(entry ?? blank); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          if (!f.course.trim()) return m.fail('course', 'Enter the course or class.')
          if (!f.place.trim()) return m.fail('place', 'Enter the school or college.')
          const year = checkYear(f.year, p.details.dob, TODAY)
          if (year) return m.fail('year', year)
          close(); saveEntry(p.id, 'education', { ...f, id: entry?.id, course: f.course.trim(), place: f.place.trim() }); say('Saved')
        }}>
          <Select label="Level" name="level" value={f.level} onChange={(level) => set({ ...f, level })} options={LEVELS.map((v) => ({ value: v, name: v }))} />
          <Field label="Course or class" name="course" value={f.course} onChange={(course) => set({ ...f, course })} placeholder={f.level === 'School' ? 'Class 12' : f.level === 'Higher studies' ? 'MBA' : 'B.Com'} mistake={m.mistake} />
          <Field label="School, college or university" name="place" value={f.place} onChange={(place) => set({ ...f, place })} mistake={m.mistake} />
          <Field label="Year finished" name="year" value={f.year} onChange={(year) => set({ ...f, year })} clean={clean.year} check={(v) => checkYear(v, p.details.dob, TODAY)} inputMode="numeric" placeholder="2018" mistake={m.mistake} />
          <Ends onRemove={entry && (() => { close(); removeEntry(p.id, 'education', entry.id); say('Removed') })} />
        </Form>
      )}
    </Pop>
  )
}

/** Both days count, so 1 April to 31 March is a full year. */
const months = (w: Pick<Work, 'from' | 'to'>) => monthsBetween(w.from, addDays(w.to, 1))

export function WorkCard({ person: p }: { person: Person }) {
  const list = [...p.work].sort((a, b) => b.from.localeCompare(a.from))
  const total = list.reduce((n, w) => n + months(w), 0)
  return (
    <Card>
      <CardHead icon={Briefcase} title="Previous work"><span className="right"><WorkForm person={p} trigger={<Button icon={Plus}>Add</Button>} /></span></CardHead>
      <div className="rows">
        {list.map((w) => <WorkForm key={w.id} person={p} entry={w} trigger={<Row icon={Briefcase} title={w.company} text={`${w.role}, ${lengthText(months(w))}`} note={`${fullDate(w.from)} to ${fullDate(w.to)}`} />} />)}
        {!list.length && <p className="empty">None. Leave it empty for a first job.</p>}
      </div>
      {list.length > 0 && <p className={`small ${overlaps(list) ? 'warn' : 'soft'}`} style={{ padding: '4px 24px 20px' }}>{overlaps(list) ? 'Some of these dates overlap. Check them, because the overlap is counted twice.' : `${lengthText(total)} of experience before joining.`}</p>}
    </Card>
  )
}

function WorkForm({ person: p, entry, trigger }: { person: Person; entry?: Work; trigger: ReactElement }) {
  const blank = { company: '', role: '', from: '', to: '' }
  const [f, set] = useState<Omit<Work, 'id'>>(blank)
  const m = useMistake()
  const years: [number, number] = [Number((p.details.dob || '1950').slice(0, 4)) + 14, Number(p.since.slice(0, 4))]
  return (
    <Pop title={entry ? 'Previous work' : 'Add previous work'} trigger={trigger} onOpen={(o) => { if (o) { set(entry ?? blank); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          const bad = checkWork(f, p.since)
          if (bad) return m.fail(bad.field, bad.text)
          close(); saveEntry(p.id, 'work', { ...f, id: entry?.id, company: f.company.trim(), role: f.role.trim() }); say('Saved')
        }}>
          <Field label="Company" name="company" value={f.company} onChange={(company) => set({ ...f, company })} mistake={m.mistake} />
          <Field label="Designation there" name="role" value={f.role} onChange={(role) => set({ ...f, role })} mistake={m.mistake} />
          <DateField label="First day" name="from" value={f.from} onChange={(from) => set({ ...f, from })} years={years} start={p.since} mistake={m.mistake} />
          <DateField label="Last day" name="to" value={f.to} onChange={(to) => set({ ...f, to })} years={years} start={f.from || p.since} mistake={m.mistake} />
          <Ends onRemove={entry && (() => { close(); removeEntry(p.id, 'work', entry.id); say('Removed') })} />
        </Form>
      )}
    </Pop>
  )
}
