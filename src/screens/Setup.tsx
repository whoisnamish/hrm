import { Briefcase, Building2, CalendarHeart, ChevronRight, Clock3, Landmark, MapPin, Minus, Network, Palmtree, PieChart, Plus, ShieldCheck, Stethoscope, Trash2, Umbrella, Users, X } from 'lucide-react'
import { useState } from 'react'
import { Split } from '@/charts/charts'
import { PERIOD, STATES } from '@/data/seed'
import { dayMonth, WEEKDAYS } from '@/lib/dates'
import { count, days, parseMoney, rupees } from '@/lib/format'
import { go, useRoute } from '@/router'
import { inUse, onPayroll, saveRule, update, useStore, type RuleKind } from '@/store'
import type { LeaveType } from '@/types'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Chip, Drawer, Field, Form, Icon, PageHead, Pan, Pop, Reveal, say, Select, Tabs, Tag, useMistake } from '@/ui/kit'

const TABS = [
  { key: 'company', name: 'Company', view: Company }, { key: 'branches', name: 'Branches', view: Branches }, { key: 'pay-rules', name: 'Pay rules', view: PayRules },
  { key: 'leave-types', name: 'Leave types', view: LeaveTypes }, { key: 'access', name: 'Access', view: Access },
]

export function Setup() {
  const { route, direction } = useRoute()
  const at = Math.max(0, TABS.findIndex((t) => t.key === route.part))
  const View = TABS[at]!.view
  const noTax = useStore((s) => !s.sample && !s.rules.professionalTax)
  return (
    <div className="stack">
      <PageHead title="Setup" text={noTax ? 'Check Pay rules before the first payroll. Professional tax is off until you set it for your state.' : 'Everything is filled in. Change it only when a rule changes.'} />
      <Tabs label="Setup" value={TABS[at]!.key} items={TABS} onChange={(k) => go('setup', k, '', TABS.findIndex((t) => t.key === k) > at ? 1 : -1)} />
      <div className="stage"><Pan id={TABS[at]!.key} direction={direction}><View /></Pan></div>
    </div>
  )
}

const Line = ({ icon, tone, title, text, note, ...rest }: { icon: typeof Plus; tone?: string; title: string; text: string; note?: string } & React.ButtonHTMLAttributes<HTMLButtonElement> & { ref?: React.Ref<HTMLButtonElement> }) => (
  <button className="row" style={{ flexWrap: 'nowrap' }} {...rest}><Chip icon={icon} tone={tone} /><span className="grow"><b>{title}</b><p>{text}</p>{note && <Tag tone="blue">{note}</Tag>}</span><Icon of={ChevronRight} /></button>
)

function Company() {
  const { company, branches } = useStore()
  const [name, setName] = useState(company.name)
  const m = useMistake()
  return (
    <div className="cols">
      <div className="stack">
        <Card className="pad">
          <CardHead icon={Building2} title="Company" />
          <Form onSend={() => { if (!name.trim()) return m.fail('name', 'Enter the company name.'); update((s) => void (s.company.name = name.trim())); say('Saved') }}>
            <div style={{ marginTop: -16 }}><Field label="Name" name="name" value={name} onChange={setName} mistake={m.mistake} /></div>
            <div className="formend"><Button kind="dark" type="submit" disabled={name.trim() === company.name}>Save</Button></div>
          </Form>
        </Card>
        <NameList list="departments" title="Departments" one="department" icon={Network} />
        <NameList list="designations" title="Designations" one="designation" icon={Briefcase} />
      </div>
      <Card className="iris pad" aria-label="How a payslip looks">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><span className="mark">{(name.trim() || 'K')[0]}</span><div><b>{name || 'Company name'}</b><p className="soft small">{branches[0]!.city}, {branches[0]!.state}</p></div></div>
        <div style={{ background: '#ffffffb3', borderRadius: 18, padding: '8px 16px', marginTop: 20 }}>
          <div className="kv"><span>Payslip</span><span>{PERIOD.label}</span></div><div className="kv"><span>Name</span><span>Ravi Kumar</span></div><div className="kv total"><span>Net pay</span><span>₹27,090</span></div>
        </div>
        <p className="small soft" style={{ marginTop: 16 }}>This is how it looks on every payslip.</p>
      </Card>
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
    <Card>
      <CardHead icon={MapPin} title="Branches">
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
      </CardHead>
      <div className="rows">
        {branches.map((b, i) => <BranchDrawer key={b.name} index={i} trigger={<Line icon={Building2} title={b.name} text={`${b.city}, ${b.state}. Off on ${b.weeklyOff.join(', ') || 'no fixed day'}. ${count(people.filter((p) => p.branch === b.name).length, 'person', 'people')}.`} />} />)}
      </div>
    </Card>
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

function PayRules() {
  const { rules: r, structure: t, plannedRules, branches } = useStore()
  const planned = (k: RuleKind) => { const n = plannedRules[k]; return n && `${k === 'pt' ? rupees(n.rate) : n.rate + '%'} from ${dayMonth(n.from)}` }
  return (
    <div className="cols">
      <div className="stack">
        <Card>
          <CardHead icon={Landmark} title="Government deductions" />
          <div className="rows">
            <RuleForm kind="pf" trigger={<Line icon={ShieldCheck} tone="blue" title="PF" text={r.pfRate ? `${r.pfRate}% of basic pay, counted up to ${rupees(r.pfCap)}.` : 'Off'} note={planned('pf')} />} />
            <RuleForm kind="esi" trigger={<Line icon={Stethoscope} tone="blue" title="ESI" text={r.esiRate ? `${r.esiRate}% for people earning up to ${rupees(r.esiLimit)}.` : 'Off'} note={planned('esi')} />} />
            <RuleForm kind="pt" trigger={<Line icon={Landmark} tone="blue" title="Professional tax" text={r.professionalTax ? `${rupees(r.professionalTax)} a month, ${branches[0]!.state}.` : 'Off'} note={planned('pt')} />} />
          </div>
        </Card>
        <Card>
          <CardHead icon={PieChart} title="How pay is split"><span className="right"><StructureForm /></span></CardHead>
          <div style={{ padding: '4px 24px 24px' }}>
            <Split parts={[{ name: 'Basic', value: t.basic, shown: `${t.basic}%`, colour: '#1d55cf' }, { name: 'HRA', value: t.hra, shown: `${t.hra}%`, colour: '#93b6f8' }, { name: 'Special allowance', value: 100 - t.basic - t.hra, shown: `${100 - t.basic - t.hra}%`, colour: '#3a3a3f' }]} />
          </div>
        </Card>
      </div>
      <HalfDayRule />
    </div>
  )
}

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
      <Select label="After that, take from" name="from" value={r.halfDayFrom} onChange={(v) => put({ halfDayFrom: v as 'pay' | 'leave' })} options={[{ value: 'pay', name: 'Pay' }, { value: 'leave', name: 'Earned leave' }]} />
      <Reveal open={r.halfDayFrom === 'pay'}><Select label="Each one costs" name="cost" value={String(r.halfDayCost)} onChange={(v) => put({ halfDayCost: Number(v) })} options={[{ value: '0.5', name: 'Half a day' }, { value: '0.25', name: 'A quarter of a day' }]} /></Reveal>
      <div style={{ background: 'var(--fill-soft)', borderRadius: 20, padding: 16, marginTop: 24 }}>
        <p className="small soft" style={{ marginBottom: 12 }}>Someone on ₹30,000 takes 5 half-days in a 30-day month</p>
        <div className="halfdots" aria-hidden>{[1, 2, 3, 4, 5].map((n) => <div key={n} className={n <= r.freeHalfDays ? 'free' : ''}><b>{n}</b>{n <= r.freeHalfDays ? 'Free' : r.halfDayFrom === 'leave' ? 'Leave' : r.halfDayCost === 0.5 ? '−½' : '−¼'}</div>)}</div>
        <p style={{ marginTop: 16 }}><b className="num" style={{ fontSize: 22 }}>{rupees((30000 * (30 - lost)) / 30)}</b> <span className="soft">{over === 0 ? 'nothing is cut' : r.halfDayFrom === 'leave' ? `${days(over / 2)} of leave used` : `${days(lost)} cut`}</span></p>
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
    <Pop title="Salary structure" text="The rest is special allowance. PF always counts at least half of pay." trigger={<Button>Change</Button>} onOpen={(o) => { if (o) { set({ basic: String(t.basic), hra: String(t.hra) }); m.clear() } }}>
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
  const [f, set] = useState({ rate: '', limit: '', from: '2027-01-01' })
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
    <Card>
      <CardHead icon={Palmtree} title="Leave types"><span className="right"><TypeForm trigger={<Button kind="dark" icon={Plus}>Add type</Button>} /></span></CardHead>
      <div className="rows">
        {types.map((t) => <TypeForm key={t.key} type={t} trigger={<Line icon={icon(t)} tone="green" title={t.name} text={`${count(t.days, 'day')} a year`} />} />)}
        <div className="row" style={{ flexWrap: 'nowrap' }}><Chip icon={Minus} /><div className="grow"><b>Unpaid leave</b><p>Always available. Used when a balance runs out.</p></div></div>
      </div>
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
  const others = onPayroll(s).filter((p) => !s.access.some((a) => a.name === p.name))
  return (
    <Card>
      <CardHead icon={Users} title="Full HR access">
        <span className="right">
          <Pop title="Give full HR access" text="They will see everyone’s pay and personal details." trigger={<Button kind="dark" icon={Plus}>Add person</Button>} onOpen={(o) => { if (o) { setWho(''); m.clear() } }}>
            {(close) => (
              <Form onSend={() => { const p = others.find((x) => x.id === who); if (!p) return m.fail('who', 'Choose a person.'); close(); update((d) => void d.access.push({ name: p.name, role: p.role })); say('Access given') }}>
                <Select label="Person" name="who" value={who} onChange={setWho} placeholder="Choose a person" options={others.map((p) => ({ value: p.id, name: p.name, face: true }))} mistake={m.mistake} />
                <div className="formend"><Button kind="dark" type="submit">Save</Button></div>
              </Form>
            )}
          </Pop>
        </span>
      </CardHead>
      <div className="rows">
        {s.access.map((a, i) => (
          <div className="row" key={a.name} style={{ flexWrap: 'nowrap' }}><Avatar name={a.name} /><div className="grow"><b>{a.name}</b><p>{a.role}</p></div>
            {i === 0 ? <Tag>You</Tag> : s.access.length < 3 ? <Pop title="One more is needed first" text="Add someone else before removing this person, so your own leave can still be approved." trigger={<Button icon={Trash2}>Remove</Button>} />
              : <Button icon={Trash2} onClick={() => { update((d) => void d.access.splice(i, 1)); say('Access removed') }}>Remove</Button>}
          </div>
        ))}
      </div>
      <p className="small soft" style={{ padding: '4px 24px 20px' }}>Two people need full access, because nobody can approve their own leave.</p>
    </Card>
  )
}
