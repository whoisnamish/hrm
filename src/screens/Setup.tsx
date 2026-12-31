import { Files, ArrowLeft, Briefcase, Building2, CalendarCheck, CalendarHeart, Check, ChevronRight, Clock3, IndianRupee, Landmark, MapPin, Minus, Network, Palmtree, PieChart, Plus, ShieldCheck, Stethoscope, Trash2, Umbrella, X, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { PERIOD, STATES, TODAY } from '@/data/seed'
import { REAL } from '@/clock'
import { setHr } from '@/cloud'
import { dayMonth, shiftMonth, WEEKDAYS } from '@/lib/dates'
import { count, days, normalise, parseMoney, rupees } from '@/lib/format'
import { go, swap, useRoute } from '@/router'
import { inUse, onPayroll, saveRule, update, useStore, type RuleKind, type State } from '@/store'
import type { Branch, LeaveType } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Chip, Drawer, Field, Form, Icon, PageHead, Pair, Pop, Reveal, say, Select, Tag, useMistake } from '@/ui/kit'
import { DocumentsCard } from './Documents'
import { useWide } from './People'

const nth = (n: number) => n + ([11, 12, 13].includes(n) ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'))

const missing = ({ company: c }: State) => [c.address, c.pan, c.tan, c.pfCode, c.esiCode].filter((v) => !v).length
/** Each setting says what it is set to now, so the list alone answers most questions. */
const PARTS: { key: string; name: string; icon: LucideIcon; now: (s: State) => string; view: () => React.ReactNode }[] = [
  { key: 'company', name: 'Company', icon: Building2, now: (s) => missing(s) ? `${s.company.name}, ${count(missing(s), 'detail')} to add` : s.company.name, view: Company },
  { key: 'departments', name: 'Departments', icon: Network, now: (s) => `${count(s.company.departments.length, 'department')}, ${count(s.company.designations.length, 'designation')}`, view: Departments },
  { key: 'branches', name: 'Branches', icon: MapPin, now: (s) => s.branches.length > 1 ? s.branches.map((b) => b.name).join(', ') : `${s.branches[0]!.name}, ${s.branches[0]!.city}`, view: Branches },
  { key: 'hours', name: 'Hours and pay day', icon: Clock3, now: (s) => `${s.hours.start} to ${s.hours.end}, paid by the ${nth(s.payDay)}`, view: Hours },
  { key: 'pay-rules', name: 'Pay rules', icon: IndianRupee, now: ({ rules: r }) => `PF ${r.pfRate ? r.pfRate + '%' : 'off'}, ESI ${r.esiRate ? r.esiRate + '%' : 'off'}, tax ${r.professionalTax ? rupees(r.professionalTax) : 'off'}`, view: PayRules },
  { key: 'leave-types', name: 'Leave types', icon: Palmtree, now: (s) => s.leaveTypes.map((t) => `${t.name.replace(/ leave$/i, '')} ${t.days}`).join(', '), view: LeaveTypes },
  { key: 'documents', name: 'Company documents', icon: Files, now: (s) => { const n = s.documents.filter((d) => !d.person).length; return n ? `${count(n, 'document')} for everyone` : 'Nothing added yet' }, view: () => <DocumentsCard /> },
  { key: 'access', name: 'Access', icon: ShieldCheck, now: (s) => count(s.access.length, 'person', 'people'), view: Access },
]

export function Setup() {
  const part = useRoute((r) => r.route.part)
  const s = useStore()
  const wide = useWide()
  const picked = PARTS.find((p) => p.key === part)
  const open = picked ?? (wide ? PARTS[0]! : undefined)
  const noTax = !s.sample && !s.rules.professionalTax
  // With no room beside the list, a setting opens on its own with a way back.
  if (!wide && open) return (
    <div className="stack">
      <div><Button kind="white" icon={ArrowLeft} onClick={() => go('setup', '', '', -1)}>Setup</Button></div>
      <h1 tabIndex={-1}>{open.name}</h1>
      <open.view />
    </div>
  )
  return (
    <div className="stack">
      <PageHead title="Setup" text={noTax ? 'Check Pay rules before the first payroll. Professional tax is off until you set it for your state.' : missing(s) ? 'The pay and leave rules are ready. Add the company details your accountant needs.' : 'Everything is filled in. Change it only when a rule changes.'} />
      <div className="duo">
        <Card className="setlist" aria-label="Settings">
          {PARTS.map((p) => (
            <button key={p.key} className="prow" aria-current={(wide && p === open) || undefined} onClick={() => (wide ? swap('setup', p.key) : go('setup', p.key, '', 1))}>
              <Chip icon={p.icon} /><span className="grow"><b>{p.name}</b><p>{p.now(s)}</p></span>{!wide && <Icon of={ChevronRight} />}
            </button>
          ))}
        </Card>
        {open && <section className="pview" tabIndex={0} aria-label={open.name} key={open.key}><div className="stack"><open.view /></div></section>}
      </div>
    </div>
  )
}

/** The numbers a company gets when it registers. Each is checked for its shape only. */
const NUMBERS = [
  { key: 'pan', name: 'Company PAN', hint: 'AAACK1234F', bad: 'A PAN is 5 letters, 4 digits and a letter.', test: /^[A-Z]{5}\d{4}[A-Z]$/ },
  { key: 'tan', name: 'TAN, for income tax', hint: 'PNEK12345F', bad: 'A TAN is 4 letters, 5 digits and a letter.', test: /^[A-Z]{4}\d{5}[A-Z]$/ },
  { key: 'pfCode', name: 'PF code', hint: 'PUPUN1234567000', bad: 'A PF code is 5 letters and 10 digits.', test: /^[A-Z]{5}\d{10}$/ },
  { key: 'esiCode', name: 'ESI code', hint: '17 digits', bad: 'An ESI code has 17 digits.', test: /^\d{17}$/ },
] as const

function Company() {
  const { company, branches } = useStore()
  const { name, address, pan, tan, pfCode, esiCode } = company
  const saved = { name, address, pan, tan, pfCode, esiCode }
  const [f, set] = useState(saved)
  const m = useMistake()
  const put = (k: keyof typeof f) => (v: string) => set({ ...f, [k]: v })
  const send = () => {
    if (!f.name.trim()) return m.fail('name', 'Enter the company name.')
    const next = { ...f, name: f.name.trim(), address: f.address.trim(), pan: normalise(f.pan), tan: normalise(f.tan), pfCode: normalise(f.pfCode), esiCode: normalise(f.esiCode) }
    const bad = NUMBERS.find((n) => next[n.key] && !n.test.test(next[n.key]))
    if (bad) return m.fail(bad.key, bad.bad)
    m.clear(); update((s) => void Object.assign(s.company, next)); set(next); say('Saved')
  }
  return (
    <div className="setpair">
      <Card className="pad">
        <CardHead icon={Building2} title="Company" />
        <Form onSend={send}>
          <div style={{ marginTop: -16 }}><Field label="Name" name="name" value={f.name} onChange={put('name')} mistake={m.mistake} /></div>
          <Field label="Address" name="address" value={f.address} onChange={put('address')} placeholder="Street, city and PIN code" mistake={m.mistake} />
          {NUMBERS.map((n) => <Field key={n.key} label={n.name} name={n.key} value={f[n.key]} onChange={put(n.key)} placeholder={n.hint} mistake={m.mistake} />)}
          <div className="formend"><Button kind="dark" type="submit" disabled={Object.entries(saved).every(([k, v]) => f[k as keyof typeof f].trim() === v)}>Save</Button></div>
        </Form>
      </Card>
      <Card className="iris pad" aria-label="How a payslip looks">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span className="mark">{(f.name.trim() || 'K')[0]}</span><div className="grow"><b>{f.name || 'Company name'}</b><p className="soft small">{f.address.trim() || `${branches[0]!.city}, ${branches[0]!.state}`}</p></div></div>
        <div style={{ background: '#ffffffb3', borderRadius: 18, padding: '8px 16px', marginTop: 20 }}>
          <div className="kv"><span>Payslip</span><span>{PERIOD.label}</span></div><div className="kv"><span>Name</span><span>Ravi Kumar</span></div><div className="kv total"><span>Net pay</span><span>₹27,090</span></div>
        </div>
        <p className="small soft" style={{ marginTop: 16 }}>The name and address go on every payslip. Your accountant needs the numbers for tax, PF and ESI returns.</p>
      </Card>
    </div>
  )
}

function Hours() {
  const { hours: h, payDay } = useStore()
  const put = (c: Partial<typeof h>) => update((s) => void Object.assign(s.hours, c))
  const [start, end] = [h.start, h.end].map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)))
  const time = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
  const times = (from: number, to: number) => Array.from({ length: (to - from) / 30 + 1 }, (_, i) => time(from + i * 30)).map((v) => ({ value: v, name: v }))
  const long = (end! - start!) / 60
  return (
    <div className="setpair">
      <Card className="pad">
        <CardHead icon={Clock3} title="Working hours" />
        <div className="two" style={{ marginTop: -16 }}>
          <Select label="Start" name="start" value={h.start} onChange={(v) => put({ start: v })} options={times(360, 720)} />
          <Select label="End" name="end" value={h.end} onChange={(v) => put({ end: v })} options={times(840, 1320)} />
        </div>
        <Select label="Late after" name="grace" value={String(h.grace)} onChange={(v) => put({ grace: Number(v) })} options={[0, 5, 10, 15, 30].map((n) => ({ value: String(n), name: n ? `${n} minutes` : 'Straight away' }))} />
        <div className="settile" style={{ marginTop: 24 }}><span className="soft">A day at work</span><span className="key">{long} hours</span><span className="soft small">Anyone who arrives after {time(start! + h.grace)} shows as late under Check-in today. Being late doesn’t change pay.</span></div>
      </Card>
      <Card className="pad">
        <CardHead icon={CalendarCheck} title="Pay day" />
        <div style={{ marginTop: -16 }}><Select label="Salaries are paid by" name="payDay" value={String(payDay)} onChange={(v) => update((s) => void (s.payDay = Number(v)))} options={[4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: String(n), name: `${nth(n)} of the next month` }))} /></div>
        <div style={{ marginTop: 16 }}>
          <Pair name="Add extras by">{payDay - 3} {PERIOD.next}</Pair><Pair name="Check salaries by">{payDay - 2} {PERIOD.next}</Pair><Pair name={`Pay ${PERIOD.name} by`}>{payDay} {PERIOD.next}</Pair><Pair name="PF and ESI, by law">15 {PERIOD.next}</Pair>
        </div>
      </Card>
    </div>
  )
}

function Departments() {
  return (
    <div className="setpair">
      <NameList list="departments" title="Departments" one="department" icon={Network} />
      <NameList list="designations" title="Designations" one="designation" icon={Briefcase} />
    </div>
  )
}

/** Departments or designations. One that people have can't be removed. */
function NameList({ list, title, one, icon }: { list: 'departments' | 'designations'; title: string; one: string; icon: typeof Plus }) {
  const s = useStore()
  const [name, setName] = useState('')
  const m = useMistake()
  const names = s.company[list]
  return (
    <Card className="pad">
      <CardHead icon={icon} title={title}>
        <span className="right">
          <Pop title={`Add a ${one}`} trigger={<Button icon={Plus}>Add</Button>} onOpen={(o) => { if (o) { setName(''); m.clear() } }}>
            {(close) => (
              <Form onSend={() => {
                const v = name.trim().replace(/\s+/g, ' ')
                if (!v) return m.fail('name', 'Enter a name.')
                if (names.some((d) => d.toLowerCase() === v.toLowerCase())) return m.fail('name', 'That one is already there.')
                close(); update((d) => void d.company[list].push(v)); say('Added')
              }}>
                <Field label="Name" name="name" value={name} onChange={setName} mistake={m.mistake} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
      </CardHead>
      <div className="picks">
        {names.map((d) => {
          const n = inUse(s, list, d)
          return (
            <Pop key={d} title={d} align="start" text={n ? `${count(n, 'person has', 'people have')} this ${one}, so it can’t be removed.` : names.length < 2 ? `Keep at least one ${one}.` : 'Nobody has it.'} trigger={<button className="pick press">{d}<span className="soft num">{n}</span></button>}>
              {(close) => !n && names.length > 1 && <div className="formend"><Button icon={Trash2} onClick={() => { close(); update((x) => void (x.company[list] = x.company[list].filter((y) => y !== d))); say('Removed') }}>Remove</Button></div>}
            </Pop>
          )
        })}
      </div>
    </Card>
  )
}

function Branches() {
  const { branches, people } = useStore()
  const [f, set] = useState({ name: '', city: '', state: branches[0]!.state })
  const m = useMistake()
  return (
    <>
      <Card className="pad">
        <div className="cardhead" style={{ paddingBottom: 0 }}><Chip icon={MapPin} /><h3>{count(branches.length, 'branch', 'branches')}</h3>
        <span className="right">
          <Pop title="Add a branch" text="It starts with the same holidays as your first one." trigger={<Button kind="dark" icon={Plus}>Add branch</Button>} onOpen={(o) => { if (o) { set({ name: '', city: '', state: branches[0]!.state }); m.clear() } }}>
            {(close) => (
              <Form onSend={() => {
                if (!f.name.trim()) return m.fail('name', 'Enter a name.')
                if (branches.some((b) => b.name.toLowerCase() === f.name.trim().toLowerCase())) return m.fail('name', 'That one is already there.')
                if (!f.city.trim()) return m.fail('city', 'Enter the city.')
                close(); update((s) => void s.branches.push({ name: f.name.trim(), city: f.city.trim(), state: f.state, weeklyOff: ['Sun'], holidays: s.branches[0]!.holidays.map((h) => ({ ...h })) })); say('Branch added')
              }}>
                <Field label="Name" name="name" value={f.name} onChange={(name) => set({ ...f, name })} placeholder="Shop" mistake={m.mistake} />
                <Field label="City" name="city" value={f.city} onChange={(city) => set({ ...f, city })} mistake={m.mistake} />
                <Select label="State" name="state" value={f.state} onChange={(state) => set({ ...f, state })} options={STATES.map((v) => ({ value: v, name: v }))} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
        </div>
      </Card>
      <div className="setpair">
        {branches.map((b, i) => <BranchDrawer key={b.name} index={i} trigger={<BranchCard branch={b} people={people.filter((p) => p.branch === b.name).length} />} />)}
      </div>
    </>
  )
}

/** The week and the next holidays, readable without opening it. */
const BranchCard = ({ branch: b, people, ...rest }: { branch: Branch; people: number } & React.ButtonHTMLAttributes<HTMLButtonElement> & { ref?: React.Ref<HTMLButtonElement> }) => {
  const next = b.holidays.filter((h) => h.date >= TODAY)
  return (
    <button className="card pad branchcard press" {...rest}>
      <span className="cardhead"><Chip icon={Building2} /><span className="grow"><b>{b.name}</b><p className="soft small">{b.city}, {b.state}. {count(people, 'person', 'people')}.</p></span><Icon of={ChevronRight} /></span>
      <span className="soft small">Weekly offs</span>
      <span className="weekrow">{WEEKDAYS.map((d) => <span key={d} className={b.weeklyOff.includes(d) ? 'off' : ''}>{d}{b.weeklyOff.includes(d) && <span className="sr"> off</span>}</span>)}</span>
      <span className="soft small">Next holidays</span>
      {next.slice(0, 4).map((h) => <span className="kv" key={h.date}><b>{h.name}</b><span className="soft">{dayMonth(h.date)}</span></span>)}
      {next.length > 4 && <span className="soft small">and {next.length - 4} more</span>}
      {!next.length && <span>None added yet</span>}
    </button>
  )
}

function BranchDrawer({ index, trigger }: { index: number; trigger: React.ReactNode }) {
  const b = useStore((s) => s.branches[index]!)
  const [off, setOff] = useState(b.weeklyOff)
  const [holidays, setHolidays] = useState(b.holidays)
  const [f, set] = useState({ date: '', name: '' })
  const m = useMistake()
  const add = () => {
    if (!f.date) return m.fail('date', 'Choose the day.')
    if (holidays.some((h) => h.date === f.date)) return m.fail('date', 'That day is already a holiday.')
    if (!f.name.trim()) return m.fail('name', 'Name the holiday.')
    m.clear()
    setHolidays([...holidays, { date: f.date, name: f.name.trim() }].sort((x, y) => x.date.localeCompare(y.date)))
    set({ date: '', name: '' })
  }
  return (
    <Drawer trigger={trigger} title={b.name} text={`${b.city}, ${b.state}`} onOpen={(o) => { if (o) { setOff(b.weeklyOff); setHolidays(b.holidays); set({ date: '', name: '' }); m.clear() } }}>
      {(close) => (
        <>
          <h3>Weekly offs</h3>
          <div className="dayrow">{WEEKDAYS.map((d) => <button key={d} className="press" aria-pressed={off.includes(d)} onClick={() => setOff(WEEKDAYS.filter((x) => (x === d ? !off.includes(d) : off.includes(x))))}>{d}</button>)}</div>
          <h3>Holidays</h3>
          <div style={{ marginTop: 8 }}>
            {holidays.filter((h) => h.date >= PERIOD.key).map((h) => (
              <div className="kv" key={h.date}><span style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--ink)' }}><Chip icon={CalendarHeart} /><span><b>{h.name}</b><br /><span className="soft small">{dayMonth(h.date)}</span></span></span><Button icon={X} aria-label={`Remove ${h.name}`} onClick={() => setHolidays(holidays.filter((x) => x !== h))} /></div>
            ))}
          </div>
          <Form onSend={add}>
            <div className="two"><DateField label="Date" name="date" value={f.date} onChange={(date) => set({ ...f, date })} mistake={m.mistake} /><Field label="Holiday" name="name" value={f.name} onChange={(name) => set({ ...f, name })} placeholder="Diwali" mistake={m.mistake} /></div>
            <div className="formend"><Button type="submit" icon={Plus}>Add holiday</Button><Button kind="dark" onClick={() => { close(); update((s) => void Object.assign(s.branches[index]!, { weeklyOff: off, holidays })); say('Saved') }}>Save</Button></div>
          </Form>
        </>
      )}
    </Drawer>
  )
}

/** The pay the examples on this page use. */
const EXAMPLE = 30000

function PayRules() {
  const { rules: r, structure: t, plannedRules, branches } = useStore()
  const planned = (k: RuleKind) => { const n = plannedRules[k]; return n && `${k === 'pt' ? rupees(n.rate) : n.rate + '%'} from ${dayMonth(n.from)}` }
  const parts = [{ name: 'Basic', percent: t.basic, colour: '#fff' }, { name: 'HRA', percent: t.hra, colour: '#ffffffa6' }, { name: 'Special allowance', percent: 100 - t.basic - t.hra, colour: '#ffffff66' }]
  return (
    <>
      <Card className="pad">
        <CardHead icon={Landmark} title="Government deductions" />
        <div className="settiles">
          <RuleForm kind="pf" trigger={<Tile name="PF" big={r.pfRate ? `${r.pfRate}%` : 'Off'} text={r.pfRate ? `of basic pay, counted up to ${rupees(r.pfCap)}` : ''} note={planned('pf')} />} />
          <RuleForm kind="esi" trigger={<Tile name="ESI" big={r.esiRate ? `${r.esiRate}%` : 'Off'} text={r.esiRate ? `for people earning up to ${rupees(r.esiLimit)}` : ''} note={planned('esi')} />} />
          <RuleForm kind="pt" trigger={<Tile name="Professional tax" big={r.professionalTax ? rupees(r.professionalTax) : 'Off'} text={r.professionalTax ? `a month, ${branches[0]!.state}` : ''} note={planned('pt')} />} />
        </div>
      </Card>
      <div className="setpair">
        <Card className="deep pad paysplit">
          <div className="cardhead"><Chip icon={PieChart} tone="glass" /><h3>How pay is split</h3><span className="right"><StructureForm /></span></div>
          <div className="split" aria-hidden>{parts.map((p) => p.percent > 0 && <i key={p.name} style={{ flexGrow: p.percent, background: p.colour }} />)}</div>
          <div className="splitrows">{parts.map((p) => <div className="kv" key={p.name}><span><i style={{ background: p.colour }} />{p.name}, {p.percent}%</span><span>{rupees((EXAMPLE * p.percent) / 100)}</span></div>)}</div>
          <Pair name="Monthly pay in this example" total>{rupees(EXAMPLE)}</Pair>
        </Card>
        <HalfDayRule />
      </div>
    </>
  )
}

/** One setting as a big figure. Click it to change it. */
const Tile = ({ name, big, text, note, icon, ...rest }: { name: string; big: string; text: string; note?: string; icon?: LucideIcon } & React.ButtonHTMLAttributes<HTMLButtonElement> & { ref?: React.Ref<HTMLButtonElement> }) => (
  <button className="settile press" {...rest}>
    {icon && <Chip icon={icon} tone="blue" />}
    <span className="soft">{name}</span><span className="key">{big}</span>{text && <span className="soft small">{text}</span>}{note && <Tag tone="blue">{note}</Tag>}
  </button>
)

/** The rule changes in place, with a worked example that follows every tap. */
function HalfDayRule() {
  const { rules: r, locked } = useStore()
  const put = (c: Partial<typeof r>) => update((s) => void Object.assign(s.rules, c))
  const over = Math.max(0, 5 - r.freeHalfDays)
  const lost = r.halfDayFrom === 'leave' ? 0 : over * r.halfDayCost
  return (
    <Card className="pad">
      <CardHead icon={Clock3} title="Half-days" />
      <div className="line"><span>Free each month</span>
        <span className="stepper"><Button icon={Minus} aria-label="Fewer" disabled={!r.freeHalfDays} onClick={() => put({ freeHalfDays: r.freeHalfDays - 1 })} /><b aria-live="polite">{r.freeHalfDays}</b><Button icon={Plus} aria-label="More" disabled={r.freeHalfDays >= 10} onClick={() => put({ freeHalfDays: r.freeHalfDays + 1 })} /></span>
      </div>
      <div className="two">
        <Select label="After that, take from" name="from" value={r.halfDayFrom} onChange={(v) => put({ halfDayFrom: v as 'pay' | 'leave' })} options={[{ value: 'pay', name: 'Pay' }, { value: 'leave', name: 'Earned leave' }]} />
        <Reveal open={r.halfDayFrom === 'pay'}><Select label="Each one costs" name="cost" value={String(r.halfDayCost)} onChange={(v) => put({ halfDayCost: Number(v) })} options={[{ value: '0.5', name: 'Half a day' }, { value: '0.25', name: 'A quarter' }]} /></Reveal>
      </div>
      <div style={{ background: 'var(--fill-soft)', borderRadius: 20, padding: 16, marginTop: 24 }}>
        <p className="small soft" style={{ marginBottom: 12 }}>Someone on {rupees(EXAMPLE)} takes 5 half-days in a 30-day month</p>
        <div className="halfdots" aria-hidden>{[1, 2, 3, 4, 5].map((n) => <div key={n} className={n <= r.freeHalfDays ? 'free' : ''}><b>{n}</b>{n <= r.freeHalfDays ? 'Free' : r.halfDayFrom === 'leave' ? 'Leave' : r.halfDayCost === 0.5 ? '−½' : '−¼'}</div>)}</div>
        <p style={{ marginTop: 16 }}><b className="num" style={{ fontSize: 22 }}>{rupees((EXAMPLE * (30 - lost)) / 30)}</b> <span className="soft">{over === 0 ? 'nothing is cut' : r.halfDayFrom === 'leave' ? `${days(over / 2)} of leave used` : `${days(lost)} cut`}</span></p>
      </div>
      {locked && <p className="small soft" style={{ marginTop: 12 }}>{PERIOD.name} is locked, so this starts with {PERIOD.next}.</p>}
    </Card>
  )
}

function StructureForm() {
  const t = useStore((s) => s.structure)
  const [f, set] = useState({ basic: '', hra: '' })
  const m = useMistake()
  return (
    <Pop title="Salary structure" text="The rest is special allowance. PF always counts at least half of pay." trigger={<Button className="onblue">Change</Button>} onOpen={(o) => { if (o) { set({ basic: String(t.basic), hra: String(t.hra) }); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          const basic = Number(f.basic), hra = Number(f.hra)
          if (!(basic > 0 && basic <= 100)) return m.fail('basic', 'Enter a number from 1 to 100.')
          if (!(hra >= 0 && basic + hra <= 100)) return m.fail('hra', 'Basic and HRA together can’t pass 100%.')
          close(); update((s) => void (s.structure = { basic, hra })); say('Saved')
        }}>
          <div className="two"><Field label="Basic, %" name="basic" value={f.basic} onChange={(basic) => set({ ...f, basic })} inputMode="numeric" mistake={m.mistake} /><Field label="HRA, %" name="hra" value={f.hra} onChange={(hra) => set({ ...f, hra })} inputMode="numeric" mistake={m.mistake} /></div>
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function RuleForm({ kind, trigger }: { kind: RuleKind; trigger: React.ReactNode }) {
  const r = useStore((s) => s.rules)
  const [f, set] = useState({ rate: '', limit: '', from: shiftMonth(PERIOD.key, 1) + '-01' })
  const m = useMistake()
  const rate = { pf: r.pfRate, esi: r.esiRate, pt: r.professionalTax }[kind]
  const limit = { pf: r.pfCap, esi: r.esiLimit, pt: 0 }[kind]
  return (
    <Pop title={{ pf: 'PF', esi: 'ESI', pt: 'Professional tax' }[kind]} text="Earlier months keep the old rule. Enter 0 to turn it off." trigger={trigger} onOpen={(o) => { if (o) { set({ rate: String(rate), limit: limit.toLocaleString('en-IN'), from: '2027-01-01' }); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          const n = Number(f.rate.replace(/[₹,%\s]/g, '')), l = kind === 'pt' ? 0 : parseMoney(f.limit)
          if (!f.rate.trim() || !(n >= 0) || (kind !== 'pt' && n > 100)) return m.fail('rate', 'Enter a number, or 0 to turn it off.')
          if (kind !== 'pt' && !l) return m.fail('limit', 'Enter an amount, such as 25,000.')
          close(); saveRule(kind, n, l, f.from); say('Saved')
        }}>
          <Field label={kind === 'pt' ? 'Amount each month' : 'Employee’s share, %'} name="rate" value={f.rate} onChange={(v) => set({ ...f, rate: v })} inputMode="decimal" mistake={m.mistake} />
          {kind !== 'pt' && <Field label={kind === 'pf' ? 'Counted up to' : 'For pay up to'} name="limit" value={f.limit} onChange={(v) => set({ ...f, limit: v })} inputMode="decimal" mistake={m.mistake} />}
          <DateField label="Start date" name="from" value={f.from} onChange={(from) => set({ ...f, from })} />
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function LeaveTypes() {
  const types = useStore((s) => s.leaveTypes)
  const icon = (t: LeaveType) => (/sick/i.test(t.name) ? Stethoscope : /earned/i.test(t.name) ? Umbrella : Palmtree)
  return (
    <Card className="pad">
      <CardHead icon={Palmtree} title="Leave types"><span className="right"><TypeForm trigger={<Button kind="dark" icon={Plus}>Add type</Button>} /></span></CardHead>
      <div className="settiles">
        {types.map((t) => <TypeForm key={t.key} type={t} trigger={<Tile icon={icon(t)} name={t.name} big={String(t.days)} text="days a year" />} />)}
      </div>
      <p className="soft" style={{ marginTop: 20 }}>Unpaid leave is always there too. It is used when a balance runs out.</p>
    </Card>
  )
}

function TypeForm({ type, trigger }: { type?: LeaveType; trigger: React.ReactNode }) {
  const types = useStore((s) => s.leaveTypes)
  const [f, set] = useState({ name: '', days: '' })
  const m = useMistake()
  return (
    <Pop title={type ? 'Leave type' : 'Add a leave type'} trigger={trigger} onOpen={(o) => { if (o) { set({ name: type?.name ?? '', days: type ? String(type.days) : '' }); m.clear() } }}>
      {(close) => (
        <Form onSend={() => {
          const name = f.name.trim(), n = Number(f.days)
          if (!name) return m.fail('name', 'Enter a name.')
          if (types.some((t) => t.key !== type?.key && t.name.toLowerCase() === name.toLowerCase())) return m.fail('name', 'That one is already there.')
          if (!Number.isInteger(n) || n < 1 || n > 365) return m.fail('days', 'Enter days from 1 to 365.')
          close()
          update((s) => { const t = s.leaveTypes.find((x) => x.key === type?.key); if (t) Object.assign(t, { name, days: n }); else s.leaveTypes.push({ key: 'T' + s.nextId++, name, days: n }) })
          say('Saved')
        }}>
          <Field label="Name" name="name" value={f.name} onChange={(name) => set({ ...f, name })} placeholder="Maternity leave" mistake={m.mistake} />
          <Field label="Days a year" name="days" value={f.days} onChange={(d) => set({ ...f, days: d })} inputMode="numeric" mistake={m.mistake} />
          <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
        </Form>
      )}
    </Pop>
  )
}

function Access() {
  const s = useStore()
  const [who, setWho] = useState('')
  const m = useMistake()
  // Someone needs a login before they can get access.
  const others = REAL ? s.people.filter((p) => s.logins.some((l) => l.person === p.id && l.role !== 'hr')) : onPayroll(s).filter((p) => !s.access.some((a) => a.name === p.name))
  return (
    <>
    <Card>
      <CardHead icon={ShieldCheck} title="Full HR access">
        <span className="right">
          <Pop title="Give full HR access" text="They will see everyone’s pay and personal details." trigger={<Button kind="dark" icon={Plus}>Add person</Button>} onOpen={(o) => { if (o) { setWho(''); m.clear() } }}>
            {(close) => (
              <Form onSend={() => { const p = others.find((x) => x.id === who); if (!p) return m.fail('who', 'Choose a person.'); close(); if (REAL) return void setHr(s.logins.find((l) => l.person === p.id)!.user, true).then((wrong) => say(wrong || 'Access given')); update((d) => void d.access.push({ name: p.name, role: p.role })); say('Access given') }}>
                <Select label="Person" name="who" value={who} onChange={setWho} placeholder="Choose a person" options={others.map((p) => ({ value: p.id, name: p.name, face: true }))} mistake={m.mistake} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
      </CardHead>
      <div className="rows">
        {s.access.map((a, i) => (
          <div className="row" key={a.user ?? a.name} style={{ flexWrap: 'nowrap' }}><Avatar name={a.name} /><div className="grow"><b>{a.name}</b><p>{a.role}</p></div>
            {i === 0 ? <Tag>You</Tag> : s.access.length < 3 ? <Pop title="One more is needed first" text="Add someone else before removing this person, so your own leave can still be approved." trigger={<Button icon={Trash2}>Remove</Button>} />
              : <Button icon={Trash2} onClick={() => { if (REAL) return void setHr(a.user!, false).then((wrong) => say(wrong || 'Access removed')); update((d) => void d.access.splice(i, 1)); say('Access removed') }}>Remove</Button>}
          </div>
        ))}
      </div>
      <p className="small soft" style={{ padding: '4px 24px 20px' }}>Two people need full access, because nobody can approve their own leave.</p>
    </Card>
    <div className="setpair">
      <Can title="Full HR access can" list={['See everyone’s pay and personal details', 'Mark attendance and answer leave', 'Lock attendance and payroll', 'Change everything in Setup']} />
      <Can title="Everyone else can" list={['See only their own attendance and payslips', 'Ask for leave and see their balance', 'Change their own mobile and email', 'Take back a resignation before their last day']} />
    </div>
    </>
  )
}

const Can = ({ title, list }: { title: string; list: string[] }) => (
  <Card className="pad"><h3>{title}</h3><ul className="can">{list.map((x) => <li key={x}><Icon of={Check} />{x}</li>)}</ul></Card>
)
