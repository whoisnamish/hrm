import { CalendarClock, Check, Copy, Download, Ellipsis, FileSpreadsheet, Mail, Phone, Search, TriangleAlert, Upload, UserPlus, X } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { TODAY, UPLOAD_ROWS } from '@/data/seed'
import { checkDetails, checkDob, checkName, checkPay, checkUnique, clean, youngNote } from '@/lib/checks'
import { dayMonth, fullDate, lengthText, monthsBetween } from '@/lib/dates'
import { STANDING, fileName, peopleRows, saveCsv, savedText } from '@/lib/files'
import { count, mobileText, normalise, parseMoney } from '@/lib/format'
import { go } from '@/router'
import { REAL } from '@/clock'
import { FirstLogin } from './FirstLogin'
import { addPeople, hasLeft, joinsLater, missingBank, missingDetails, standing, useStore, type State, type NewPerson } from '@/store'
import type { Person as TPerson } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, Chip, Drawer, Field, Form, Icon, Menu, MenuItem, PageHead, say, Select, Tabs, Tag, useMistake } from '@/ui/kit'
import { JoinCode, Joining } from './Joiners'
import { Choice } from './Leave'
import { BossSelect } from './Job'

const FILTERS: { name: string; test: (p: TPerson, s: State) => boolean }[] = [
  { name: 'Leaving', test: (p) => !!p.lastDay },
  { name: 'On probation', test: (p, s) => standing(s, p).state === 'probation' },
  { name: 'Confirmation due', test: (p, s) => standing(s, p).state === 'due' },
  { name: 'No bank account', test: missingBank },
  { name: 'Missing details', test: (p) => missingDetails(p).length > 0 },
  { name: 'Appraisal due', test: (p) => !!p.appraisalDue },
]

const statusOf = (p: TPerson) =>
  hasLeft(p) ? <Tag>Left {dayMonth(p.lastDay!)}</Tag>
    : p.lastDay ? <Tag tone="amber">Leaving {dayMonth(p.lastDay)}</Tag>
    : missingBank(p) ? <Tag tone="red">No bank account</Tag>
    : joinsLater(p) ? <Tag tone="blue">Joins {dayMonth(p.since)}</Tag>
    : missingDetails(p).length ? <Tag tone="amber">Missing details</Tag>
    : p.appraisalDue ? <Tag tone="blue">Appraisal due</Tag>
    : <Tag tone="green">Active</Tag>

export const tenure = (p: TPerson) => lengthText(monthsBetween(p.since, p.lastDay && p.lastDay < TODAY ? p.lastDay : TODAY))

/** What the table shows, kept while you are elsewhere so you come back to the same place. */
const NONE = { find: '', filter: '', dept: '', branch: '' }
const useList = create<typeof NONE>()(() => NONE)

/** Opens the table with one of its filters on. */
export const showPeople = (filter: 'Missing details' | 'Appraisal due') => { useList.setState({ ...NONE, filter }); go('people') }

const TABS = [{ key: '', name: 'Everyone' }, { key: 'reporting', name: 'Reporting' }]
export const PeopleTabs = ({ at }: { at: string }) => <Tabs label="People" value={at} items={TABS} onChange={(k) => go('people', k)} />

/** Below this there is no room for two columns. */
const WIDE = '(min-width: 960px)'
export const useWide = () => useSyncExternalStore((tell) => { const m = matchMedia(WIDE); m.addEventListener('change', tell); return () => m.removeEventListener('change', tell) }, () => matchMedia(WIDE).matches)

export function People() {
  const s = useStore()
  const { people, joiners, branches } = s
  const { find, filter, dept, branch } = useList()
  const [ticked, tick] = useState<string[]>([])
  const q = find.trim().toLowerCase()
  const test = FILTERS.find((f) => f.name === filter)?.test
  const shown = [...people].sort((a, b) => a.name.localeCompare(b.name))
    .filter((p) => (!test || test(p, s)) && (!dept || p.department === dept) && (!branch || p.branch === branch) && `${p.name} ${p.id} ${p.role} ${p.department}`.toLowerCase().includes(q))
  // Someone hidden by a filter is not exported by surprise.
  const chosen = shown.filter((p) => ticked.includes(p.id))
  const all = shown.length > 0 && chosen.length === shown.length
  const names = (l: string[]) => l.map((v) => ({ value: v, name: v }))
  const active = people.filter((p) => !hasLeft(p) && !joinsLater(p))
  const missing = people.filter((p) => !hasLeft(p) && missingDetails(p).length)
  const due = people.filter((p) => !hasLeft(p) && p.appraisalDue)
  const waiting = joiners.filter((j) => !j.note)
  const next = waiting.map((j) => j.since).sort()[0]
  const stats = [
    { name: 'Active employees', n: active.length, note: `In ${count(new Set(active.map((p) => p.department)).size, 'department')}` },
    { name: 'Waiting to join', n: waiting.length, note: next ? `${next > TODAY ? 'Joins' : 'Joined'} ${dayMonth(next)}` : 'Nobody right now' },
    { name: 'Missing details', n: missing.length, note: missing.some(missingBank) ? 'Bank accounts are needed for pay' : missing.length ? 'Add them on their page' : 'Everything is filled in' },
    { name: 'Appraisal due', n: due.length, note: due.length ? 'Yearly raise to decide' : 'Nobody right now' },
  ]
  return (
    <div className="stack">
      <PageHead title="People" text="">
        {shown.length > 0 && <Button kind="white" icon={Download} onClick={() => { saveCsv(fileName(s.company.name, 'people'), peopleRows(s, chosen.length ? chosen : shown)); say(savedText('People')) }}>{chosen.length ? `Export ${chosen.length} chosen` : 'Export CSV'}</Button>}
        <AddPeople />
      </PageHead>
      <PeopleTabs at="" />
      {people.length > 0 && <div className="counts">{stats.map((x) => <Card className="pad" key={x.name}><p>{x.name}</p><p className="key">{x.n}</p><p className="soft small">{x.note}</p></Card>)}</div>}
      <Joining />
      {!people.length ? !joiners.length && <p className="empty">Nobody here yet. Add your first person.</p> : (
        <Card className="ptable">
          <div className="tools">
            <div className="search"><Icon of={Search} /><input className="input" aria-label="Search people" placeholder="Name, ID or designation" value={find} onChange={(e) => useList.setState({ find: e.target.value })} /></div>
            {branches.length > 1 && <Choice label="Branch" value={branch} all="All branches" options={names(branches.map((b) => b.name))} onChange={(v) => useList.setState({ branch: v })} />}
            <Choice label="Department" value={dept} all="All departments" options={names(s.company.departments)} onChange={(v) => useList.setState({ dept: v })} />
            <Choice label="Status" value={filter} all="All statuses" options={FILTERS.map((f) => ({ value: f.name, name: `${f.name} (${people.filter((p) => f.test(p, s)).length})` }))} onChange={(v) => useList.setState({ filter: v })} />
            <span className="right soft num" aria-live="polite">{shown.length} of {people.length} shown</span>
            {(q || filter || dept || branch) && <Button icon={X} onClick={() => useList.setState(NONE)}>Clear</Button>}
          </div>
          <table>
            <thead><tr>
              <th className="tick"><label><input type="checkbox" aria-label="Choose everyone shown" checked={all} ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !all }} onChange={() => tick(all ? [] : shown.map((p) => p.id))} /></label></th>
              <th>Employee</th><th className="wideonly">Role and department</th>{branches.length > 1 && <th className="wideonly">Branch</th>}<th className="wideonly">Time here</th><th>Status</th><th className="wideonly"><span className="sr">Contact</span></th>
            </tr></thead>
            <tbody>{shown.map((p) => (
              <tr key={p.id} onClick={() => go('people', p.id)} className={ticked.includes(p.id) ? 'on' : ''}>
                <td className="tick" onClick={(e) => e.stopPropagation()}><label><input type="checkbox" aria-label={`Choose ${p.name}`} checked={ticked.includes(p.id)} onChange={() => tick(ticked.includes(p.id) ? ticked.filter((x) => x !== p.id) : [...ticked, p.id])} /></label></td>
                <th scope="row"><button className="pname" onClick={(e) => { e.stopPropagation(); go('people', p.id) }}><Avatar name={p.name} /><span><b>{p.name}</b><small><span className="wideonly">{p.id}</span><span className="slimonly">{p.role}</span></small></span></button></th>
                <td className="wideonly">{p.role}<span className="soft">, {p.department}</span></td>
                {branches.length > 1 && <td className="wideonly">{p.branch}</td>}
                <td className="wideonly here">{joinsLater(p) ? 'Not started' : tenure(p)}{!joinsLater(p) && <small className={standing(s, p).state}>{STANDING[standing(s, p).state]}</small>}</td>
                <td>{statusOf(p)}</td>
                <td className="wideonly acts" onClick={(e) => e.stopPropagation()}><Contact person={p} /></td>
              </tr>
            ))}</tbody>
          </table>
          {!shown.length && <p className="empty">Nobody matches.</p>}
        </Card>
      )}
    </div>
  )
}

function Contact({ person: { name, details: d } }: { person: TPerson }) {
  const copy = async () => { try { await navigator.clipboard.writeText(mobileText(d.mobile)); say('Number copied') } catch { say(`Copying is blocked here. The number is ${mobileText(d.mobile)}.`) } }
  if (!d.mobile && !d.email) return null
  return (
    <Menu trigger={<Button icon={Ellipsis} aria-label={`Contact ${name}`} />}>
      {d.mobile && <MenuItem onSelect={() => { location.href = `tel:+91${normalise(d.mobile)}` }}><Icon of={Phone} />Call</MenuItem>}
      {d.email && <MenuItem onSelect={() => { location.href = `mailto:${encodeURIComponent(d.email)}` }}><Icon of={Mail} />Email</MenuItem>}
      {d.mobile && <MenuItem onSelect={copy}><Icon of={Copy} />Copy mobile number</MenuItem>}
    </Menu>
  )
}

/** What needs attention, at the top of someone's page. */
export function Notes({ person: p }: { person: TPerson }) {
  const missing = missingDetails(p)
  const notes: { tone: 'amber' | 'red' | 'blue'; text: string }[] = []
  if (p.lastDay) notes.push({ tone: 'amber', text: hasLeft(p) ? `Left on ${fullDate(p.lastDay)}` : `Last day is ${fullDate(p.lastDay)}` })
  if (missing.length) notes.push({ tone: missingBank(p) ? 'red' : 'amber', text: `Missing: ${missing.join(', ')}` })
  if (p.appraisalDue) notes.push({ tone: 'blue', text: 'Yearly appraisal is due' })
  return notes.map((n) => <p className={`pnote ${n.tone}`} key={n.text}><Icon of={n.tone === 'blue' ? CalendarClock : TriangleAlert} />{n.text}</p>)
}

const BLANK = { name: '', dob: '', mobile: '', role: '', department: '', branch: '', pan: '', aadhaar: '', pay: '', reportsTo: '', since: REAL ? TODAY : '2027-01-04' }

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
    addPeople([{ name: f.name.trim(), role: f.role, department: f.department, branch: f.branch, pay, since: f.since, dob: f.dob, mobile: f.mobile, pan: normalise(f.pan), aadhaar: f.aadhaar, reportsTo: f.reportsTo }], 'First record.')
    onDone()
  }
  return (
    <Form onSend={send}>
      <JoinCode />
      <h3>Or add them yourself</h3>
      {!REAL && <div className="card" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, marginTop: 12, borderRadius: 20, background: 'var(--fill-soft)', boxShadow: 'none' }}>
        <Chip icon={FileSpreadsheet} />
        <div className="grow"><b>Adding many?</b><p className="soft small">For now, this loads a made-up Excel file.</p></div>
        <Button kind="white" icon={Upload} onClick={onUpload}>Choose file</Button>
      </div>}
      {!REAL && <h3>One person</h3>}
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
      <BossSelect value={f.reportsTo} onChange={put('reportsTo')} />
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
  return (
    <div className="finish enter">
      <Avatar name={p.name} size="l" />
      <h2 style={{ marginTop: 12 }}>{p.name}</h2>
      <p className="soft">Employee ID {p.id}</p>
      <div style={{ alignSelf: 'stretch', justifySelf: 'stretch' }}><FirstLogin person={p} /></div>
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
