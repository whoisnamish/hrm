import { CalendarClock, Check, Download, FileSpreadsheet, Hourglass, IdCard, Mail, Phone, Search, TriangleAlert, Upload, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { create } from 'zustand'
import { TODAY, UPLOAD_ROWS } from '@/data/seed'
import { checkDetails, checkDob, checkName, checkPay, checkUnique, clean, NO_UAN, youngNote } from '@/lib/checks'
import { dayMonth, fullDate, lengthText, monthsBetween } from '@/lib/dates'
import { fileName, peopleRows, saveCsv, savedText } from '@/lib/files'
import { count, groups, mask, mobileText, normalise, parseMoney } from '@/lib/format'
import { go, swap, useRoute } from '@/router'
import { addPeople, firstPassword, hasLeft, joinsLater, missingBank, missingDetails, useStore, type NewPerson } from '@/store'
import type { Joiner, Person as TPerson } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Chip, Drawer, Field, Form, Icon, PageHead, Pair, say, Select, Tag, useMistake } from '@/ui/kit'
import { JoinCode, JoinerActions, JoinersCard, joinersFirst } from './Joiners'
import { Choice } from './Leave'
import { Person } from './Person'

const FILTERS: { name: string; test: (p: TPerson) => boolean }[] = [
  { name: 'Leaving', test: (p) => !!p.lastDay },
  { name: 'Appraisal due', test: (p) => !!p.appraisalDue },
  { name: 'Missing details', test: (p) => missingDetails(p).length > 0 },
]

export const personTag = (p: TPerson) =>
  hasLeft(p) ? <Tag>Left {dayMonth(p.lastDay!)}</Tag>
    : p.lastDay ? <Tag tone="amber">Leaving {dayMonth(p.lastDay)}</Tag>
    : missingBank(p) ? <Tag tone="red">No bank account</Tag>
    : joinsLater(p) ? <Tag tone="blue">Joins {dayMonth(p.since)}</Tag>
    : null

export const tenure = (p: TPerson) => lengthText(monthsBetween(p.since, p.lastDay && p.lastDay < TODAY ? p.lastDay : TODAY))

/** What the list shows, kept while you are elsewhere so you come back to the same place. */
const useList = create<{ find: string; filter: string; dept: string; picked: string }>()(() => ({ find: '', filter: '', dept: '', picked: '' }))

/** Opens the list with one of its filters on. */
export const showPeople = (filter: 'Missing details' | 'Appraisal due') => { useList.setState({ find: '', dept: '', picked: '', filter }); go('people') }

/** Below this there is no room for two columns, so a name opens the person's page straight away. */
const WIDE = '(min-width: 960px)'
export const useWide = () => useSyncExternalStore((tell) => { const m = matchMedia(WIDE); m.addEventListener('change', tell); return () => m.removeEventListener('change', tell) }, () => matchMedia(WIDE).matches)

/** Shows someone beside the list. Only employees have an address of their own. */
const pick = (id: string) => { useList.setState({ picked: id }); swap('people', useStore.getState().people.some((p) => p.id === id) ? id : '') }

const listTag = (p: TPerson) =>
  personTag(p) ?? (missingDetails(p).length ? <Tag tone="amber">Missing details</Tag> : p.appraisalDue ? <Tag tone="blue">Appraisal due</Tag> : null)

export function People() {
  const people = useStore((s) => s.people)
  const everyJoiner = useStore((s) => s.joiners)
  const departments = useStore((s) => s.company.departments)
  const company = useStore((s) => s.company.name)
  const { find, filter, dept, picked: last } = useList()
  const picked = useRoute((r) => r.route.part) || last
  const wide = useWide()
  const box = useRef<HTMLDivElement>(null)
  const q = find.trim().toLowerCase()
  const fits = (x: { name: string; role: string; department: string }, id = '') => (!dept || x.department === dept) && `${x.name} ${id} ${x.role} ${x.department}`.toLowerCase().includes(q)
  const test = FILTERS.find((f) => f.name === filter)?.test
  const shown = [...people].sort((a, b) => a.name.localeCompare(b.name)).filter((p) => (!test || test(p)) && fits(p, p.id))
  const joiners = wide && !test ? joinersFirst(everyJoiner).filter((j) => fits(j)) : []
  // Whoever was picked, unless the search has hidden them.
  const joiner = joiners.find((j) => j.id === picked)
  const person = joiner ? undefined : (shown.find((p) => p.id === picked) ?? shown[0])
  const open = joiner ?? person ?? joiners[0]
  const choose = (id: string) => (wide ? pick(id) : go('people', id))

  // Whoever is open, their row starts in view.
  useEffect(() => {
    const row = box.current?.querySelector<HTMLElement>('[aria-current]')
    if (row && box.current) box.current.scrollTop = row.offsetTop - box.current.clientHeight / 2 + row.offsetHeight / 2
  }, [wide])

  const arrows = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    const rows = [...(box.current?.querySelectorAll<HTMLElement>('button.prow') ?? [])]
    const next = rows[rows.indexOf(document.activeElement as HTMLElement) + step]
    if (!step || !next) return
    e.preventDefault()
    next.focus()
    if (wide) next.click()
  }

  return (
    <div className="stack">
      <PageHead title="People" text={shown.length === people.length ? count(people.length, 'person', 'people') : `${shown.length} of ${count(people.length, 'person', 'people')}`}>
        {shown.length > 0 && <Button kind="white" icon={Download} onClick={() => { saveCsv(fileName(company, 'people'), peopleRows(shown)); say(savedText('People')) }}>Export CSV</Button>}
        <AddPeople />
      </PageHead>
      {!wide && <JoinersCard />}
      {!people.length && !joiners.length ? <p className="empty">Nobody here yet. Add your first person.</p> : (
        <div className="duo">
          <Card className="plist">
            <div className="tools">
              <div className="search"><Icon of={Search} /><input className="input" aria-label="Search people" placeholder="Name, designation or ID" value={find} onChange={(e) => useList.setState({ find: e.target.value })} /></div>
              <Choice label="Department" value={dept} all="All departments" options={departments.map((d) => ({ value: d, name: d }))} onChange={(v) => useList.setState({ dept: v })} />
              <Choice label="Show" value={filter} all="Everyone" options={FILTERS.map((f) => ({ value: f.name, name: `${f.name} (${people.filter(f.test).length})` }))} onChange={(v) => useList.setState({ filter: v })} />
            </div>
            <div className="pscroll" ref={box} onKeyDown={arrows}>
              {joiners.map((j) => <Row key={j.id} who={j} on={open === j} tag={j.note ? <Tag tone="amber">Sent back</Tag> : <Tag tone="blue">Waiting to join</Tag>} onClick={() => choose(j.id)} />)}
              {shown.map((p) => <Row key={p.id} who={p} on={wide && open === p} tag={listTag(p)} onClick={() => choose(p.id)} />)}
              {!shown.length && !joiners.length && <p className="empty">Nobody matches.</p>}
            </div>
          </Card>
          {wide && open && <section className="pview" tabIndex={0} aria-label={open.name} key={open.id}>{person ? <Person id={person.id} beside={<Glance person={person} />} /> : <JoinerProfile joiner={open as Joiner} />}</section>}
        </div>
      )}
    </div>
  )
}

const Row = ({ who, on, tag, onClick }: { who: { name: string; role: string }; on: boolean; tag: ReactNode; onClick: () => void }) => (
  <button className="prow" aria-current={on || undefined} onClick={onClick}><Avatar name={who.name} /><span className="grow"><b>{who.name}</b><p>{who.role}</p></span>{tag}</button>
)

/** What needs attention and the first things people look for, above the full record. */
function Glance({ person: p }: { person: TPerson }) {
  const missing = missingDetails(p)
  const notes: { tone: 'amber' | 'red' | 'blue'; text: string }[] = []
  if (p.lastDay) notes.push({ tone: 'amber', text: hasLeft(p) ? `Left on ${fullDate(p.lastDay)}` : `Last day is ${fullDate(p.lastDay)}` })
  if (missing.length) notes.push({ tone: missingBank(p) ? 'red' : 'amber', text: `Missing: ${missing.join(', ')}` })
  if (p.appraisalDue) notes.push({ tone: 'blue', text: 'Yearly appraisal is due' })
  return (
    <>
      {notes.map((n) => <p className={`pnote ${n.tone}`} key={n.text}><Icon of={n.tone === 'blue' ? CalendarClock : TriangleAlert} />{n.text}</p>)}
      <Card className="pad"><dl className="pfacts">
        <Fact name={joinsLater(p) ? 'Joins' : 'Joining date'}>{fullDate(p.since)}</Fact>
        <Fact name="Tenure">{joinsLater(p) ? 'Not started yet' : tenure(p)}</Fact>
        <Fact name="Department">{p.department}</Fact>
        <Fact name="Employee ID">{p.id}</Fact>
      </dl></Card>
    </>
  )
}

function JoinerProfile({ joiner: j }: { joiner: Joiner }) {
  const d = j.details
  return (
    <div className="stack">
      <Card className="iris profile">
        <Avatar name={j.name} size="l" />
        <div className="grow">
          <h2>{j.name}</h2>
          <p className="soft">{j.role}, {j.department}</p>
          <div className="contact"><span><Icon of={Phone} />{mobileText(d.mobile)}</span>{d.email && <span><Icon of={Mail} />{d.email}</span>}</div>
        </div>
        <JoinerActions joiner={j} onIn={pick} />
      </Card>
      <p className={`pnote ${j.note ? 'amber' : 'blue'}`}><Icon of={Hourglass} />{j.note ? `Sent back. You said: “${j.note}”` : `Waiting to join. Sent on ${fullDate(j.sent)}`}</p>
      <Card className="pad">
        <CardHead icon={IdCard} title="Details" />
        <Pair name="Joining date">{fullDate(j.since)}</Pair>
        <Pair name="Date of birth">{fullDate(d.dob)}</Pair>
        <Pair name="PAN">{mask(d.pan)}</Pair>
        <Pair name="Aadhaar">{mask(d.aadhaar)}</Pair>
        <Pair name="UAN for PF">{d.uan === NO_UAN ? 'Doesn’t have one yet' : groups(d.uan)}</Pair>
        <Pair name="Bank account">{mask(d.account) || 'Adding it later'}</Pair>
        {d.ifsc && <Pair name="IFSC code">{d.ifsc}</Pair>}
      </Card>
    </div>
  )
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children}</dd></div>

const BLANK = { name: '', dob: '', mobile: '', role: '', department: '', branch: '', pan: '', aadhaar: '', pay: '', since: '2027-01-04' }

function AddPeople() {
  const [view, setView] = useState<'form' | 'reading' | 'review' | 'done'>('form')
  return (
    <Drawer title={view === 'done' ? 'Added' : 'Add people'} text={view === 'review' ? 'new-joiners-january.xlsx' : undefined} onOpen={(o) => { if (o) setView('form') }} trigger={<Button kind="main" icon={UserPlus}>Add people</Button>}>
      {(close) => view === 'form' ? <OneOrMany onUpload={() => setView('reading')} onDone={() => setView('done')} />
        : view === 'done' ? <Added close={close} />
        : <Upload3 reading={view === 'reading'} onRead={() => setView('review')} onDone={close} />}
    </Drawer>
  )
}

function OneOrMany({ onUpload, onDone }: { onUpload: () => void; onDone: () => void }) {
  const people = useStore((s) => s.people)
  const company = useStore((s) => s.company)
  const branches = useStore((s) => s.branches)
  const [f, set] = useState({ ...BLANK, branch: branches[0]!.name })
  const m = useMistake()
  const put = (k: keyof typeof BLANK) => (v: string) => set({ ...f, [k]: v })
  const unique = (k: 'mobile' | 'pan' | 'aadhaar') => ({ clean: clean[k], check: (v: string) => checkUnique(k, v, people), value: f[k], onChange: put(k), name: k, mistake: m.mistake })
  const options = (l: string[]) => l.map((v) => ({ value: v, name: v }))
  const send = () => {
    const pay = parseMoney(f.pay)
    const bad: [string, string][] = [
      ['name', checkName(f.name)], ['dob', checkDob(f.dob, f.since, TODAY)], ['mobile', checkUnique('mobile', f.mobile, people)],
      ['department', f.department ? '' : 'Choose the department.'], ['role', f.role ? '' : 'Choose the designation.'],
      ['pan', checkUnique('pan', f.pan, people)], ['aadhaar', checkUnique('aadhaar', f.aadhaar, people)], ['pay', checkPay(pay)],
    ]
    const first = bad.find(([, text]) => text)
    if (first) return m.fail(...first)
    addPeople([{ name: f.name.trim(), role: f.role, department: f.department, branch: f.branch, pay, since: f.since, dob: f.dob, mobile: f.mobile, pan: normalise(f.pan), aadhaar: f.aadhaar }], 'First record.')
    onDone()
  }
  return (
    <Form onSend={send}>
      <JoinCode />
      <h3>Or add them yourself</h3>
      <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, marginTop: 12, borderRadius: 20, background: 'var(--fill-soft)', boxShadow: 'none' }}>
        <Chip icon={FileSpreadsheet} />
        <div className="grow"><b>Adding many?</b><p className="soft small">For now, this loads a made-up Excel file.</p></div>
        <Button kind="white" icon={Upload} onClick={onUpload}>Choose file</Button>
      </div>
      <h3>One person</h3>
      <Field label="Full name, as on PAN and Aadhaar" name="name" value={f.name} onChange={put('name')} check={checkName} placeholder="Meera Kulkarni" mistake={m.mistake} />
      <div className="two">
        <DateField label="Date of birth" name="dob" value={f.dob} onChange={put('dob')} years={[1940, Number(TODAY.slice(0, 4)) - 14]} start="1998-01-01" mistake={m.mistake} hint={youngNote(f.dob, f.since)} />
        <Field label="Mobile" inputMode="tel" placeholder="98765 43210" {...unique('mobile')} />
      </div>
      <div className="two">
        <Select label="Department" name="department" value={f.department} onChange={put('department')} placeholder="Choose" options={options(company.departments)} mistake={m.mistake} />
        <Select label="Designation" name="role" value={f.role} onChange={put('role')} placeholder="Choose" options={options(company.designations)} mistake={m.mistake} />
      </div>
      {branches.length > 1 && <Select label="Branch" name="branch" value={f.branch} onChange={put('branch')} options={options(branches.map((b) => b.name))} />}
      <div className="two">
        <Field label="PAN" placeholder="ABCPE1234F" {...unique('pan')} />
        <Field label="Aadhaar" inputMode="numeric" placeholder="12 digits" {...unique('aadhaar')} />
      </div>
      <div className="two">
        <Field label="Monthly pay" name="pay" value={f.pay} onChange={put('pay')} check={(v) => checkPay(parseMoney(v))} inputMode="decimal" placeholder="24,000" mistake={m.mistake} />
        <DateField label="Joining date" name="since" value={f.since} onChange={put('since')} years={[1980, Number(TODAY.slice(0, 4)) + 1]} />
      </div>
      <p className="soft small" style={{ marginTop: 16 }}>UAN, bank account, education and previous work can be added on their page.</p>
      <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
    </Form>
  )
}

function Added({ close }: { close: () => void }) {
  const p = useStore((s) => s.people.at(-1)!)
  const [password] = useState(firstPassword)
  return (
    <div className="finish enter">
      <Avatar name={p.name} size="l" />
      <h2 style={{ marginTop: 12 }}>{p.name}</h2>
      <p className="soft">Employee ID {p.id}. First password:</p>
      <p className="password" style={{ alignSelf: 'stretch', justifySelf: 'stretch' }}>{password}</p>
      <p className="soft">Pass it on. They’ll choose their own when they sign in.</p>
      <Button kind="dark" icon={Check} style={{ marginTop: 16 }} onClick={close}>Done</Button>
    </div>
  )
}

function Upload3({ reading, onRead, onDone }: { reading: boolean; onRead: () => void; onDone: () => void }) {
  const people = useStore((s) => s.people)
  const [pan, setPan] = useState('')
  const m = useMistake()
  useEffect(() => {
    if (!reading) return
    const t = setTimeout(onRead, 750)
    return () => clearTimeout(t)
  }, [reading, onRead])
  if (reading) return <div className="finish" aria-busy><Chip icon={FileSpreadsheet} tone="blue" /><h2>Reading 3 rows</h2><div className="loading"><i /></div></div>
  // Every row goes through the same checks as the form, against your people and the rows above it.
  const rows = UPLOAD_ROWS.map((r) => ({ ...r, pan: r.pan || normalise(pan), typed: !r.pan }))
  const looked = rows.map((r, i) => {
    const others = [...people, ...rows.slice(0, i).map((x) => ({ id: 'the row above', name: x.name, details: { mobile: x.mobile, pan: x.pan, aadhaar: x.aadhaar, uan: '', account: '' } }) as TPerson)]
    const bad = checkDetails({ ...r, email: '', uan: '', account: '', ifsc: '' }, others, TODAY, BLANK.since)
    return { r, known: people.some((p) => normalise(p.details.aadhaar) === r.aadhaar), problem: r.typed && !r.pan ? 'PAN is missing' : (bad?.text ?? '') }
  })
  const fresh = looked.filter((x) => !x.known)
  const send = () => {
    const bad = fresh.find((x) => x.problem)
    if (bad) return m.fail('pan', bad.r.typed ? (pan ? bad.problem : 'Enter the missing PAN.') : `${bad.r.name}: ${bad.problem}`)
    addPeople(fresh.map(({ r }): NewPerson => ({ name: r.name, role: r.role, department: r.department, pay: r.pay, dob: r.dob, mobile: r.mobile, pan: r.pan, aadhaar: r.aadhaar, since: BLANK.since })), 'From an Excel upload.')
    onDone()
    say(`${count(fresh.length, 'person', 'people')} added`)
  }
  if (!fresh.length) return <div className="finish enter"><Chip icon={Check} tone="green" /><h2>Everyone in this file is already here</h2><p className="soft">Nothing was added twice.</p><Button kind="dark" onClick={onDone}>Done</Button></div>
  return (
    <Form onSend={send}>
      <div className="enter" style={{ marginTop: 16 }}>
        {looked.map(({ r, known, problem }, i) => (
          <div className="row" key={r.name} style={{ padding: '12px 0', flexWrap: 'nowrap', '--i': i } as React.CSSProperties}>
            <Avatar name={r.name} /><div className="grow"><b>{r.name}</b><p>{r.role}</p>{!known && problem && !r.typed && <p className="bad">{problem}</p>}</div>
            {known ? <Tag>Already here</Tag> : problem ? <Tag tone="red">{r.typed && !r.pan ? problem : 'Needs a fix'}</Tag> : <Tag tone="green" icon={Check}>Ready</Tag>}
          </div>
        ))}
      </div>
      {fresh.some((x) => x.r.typed) && <Field label={`PAN for ${fresh.find((x) => x.r.typed)!.r.name}`} name="pan" value={pan} onChange={setPan} clean={clean.pan} check={(v) => checkUnique('pan', v, people)} placeholder="ABCPE1234F" mistake={m.mistake} />}
      <div className="formend"><Button kind="dark" type="submit">Add {count(fresh.length, 'person', 'people')}</Button></div>
    </Form>
  )
}
