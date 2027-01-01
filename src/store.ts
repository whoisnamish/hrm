import { produce } from 'immer'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { REAL } from '@/clock'
import {
  DEFAULT_RULES, DEFAULT_STRUCTURE, DEPARTMENTS, DESIGNATIONS, EMPLOYEE_ID, HR_ID, HR_NAME, EARLIER_MONTHS, JOIN_CODE, OWNER_NAME, PERIOD, TODAY,
  seedAttendance, seedBalances, seedBranches, seedExtras, seedHistory, seedJoiners, seedDocuments, seedLeaveTypes, seedPeople, seedRequests, seedSales, seedTargets, seedConfirmed, seedManager,
} from '@/data/seed'
import { addMonths, dayMonth, dayOf, isOff, leaveSize, monthDays, shiftMonth, spanText, workingDays } from '@/lib/dates'
import { checkDetails, NO_UAN } from '@/lib/checks'
import { count, normalise, rupees } from '@/lib/format'
import { calculateFinalPay, calculatePay } from '@/payroll/engine'
import type { Branch, DayStatus, Details, Doc, Education, Extra, Joiner, LeaveRequest, Mark, PayResult, PayRules, Person, Sale, SalaryStructure, SlipPerson, Work } from '@/types'

export type FileKind = 'bank' | 'slips' | 'pf'
export type RuleKind = 'pf' | 'esi' | 'pt'

interface OtherPayment { id: number; person: string; amount: number; why: string; final?: boolean; /** The month it belongs to, and its payslip. */ month?: string; slip?: PayResult }
interface PlannedRule { rate: number; limit: number; from: string }

/** The company's own numbers. They can wait, so a new company starts without them. */
const NO_DETAILS = { address: '', pan: '', tan: '', pfCode: '', esiCode: '', /** A small square picture, as a data address. */ logo: '' }

export interface Seller { id: string; name: string; role: string }
/** Who someone reports to, and who reports to them. */
export interface Line { manager: Seller | null; team: Seller[] }

export const seed = () => ({
  signedIn: true,
  viewer: 'hr' as 'hr' | 'employee',
  /** Who the employee side belongs to: an employee ID, or a joiner's until HR approves them. */
  me: EMPLOYEE_ID,
  /** The made-up company. Only it has earlier months to look at. */
  sample: true,
  /** The HR manager using the app. The ID is empty until they add their own record. */
  hr: { id: HR_ID, name: HR_NAME, mobile: '' },
  // This month
  attendance: seedAttendance(),
  /** The month's sheet, copied when attendance is locked. Leave approved later can't change it. */
  sheet: null as Record<string, DayStatus[]> | null,
  attendanceLocked: false,
  unlockReason: '',
  extras: seedExtras(),
  extrasChecked: false,
  /** Every salary, copied at the moment payroll is locked. Nothing changes these. */
  locked: null as Record<string, PayResult> | null,
  files: {} as Partial<Record<FileKind, boolean>>,
  held: [] as string[],
  otherPayments: [] as OtherPayment[],
  // People and leave
  people: seedPeople(),
  /** Lets new people join. HR can change it at any time, and the old one stops working. */
  joinCode: JOIN_CODE,
  joiners: seedJoiners(),
  history: seedHistory(),
  requests: seedRequests(),
  balances: seedBalances(),
  // Setup
  company: { ...NO_DETAILS, name: 'Kaveri Works', address: '4 Sample Street, Pune 411001', departments: [...DEPARTMENTS], designations: [...DESIGNATIONS] },
  branches: seedBranches(),
  structure: { ...DEFAULT_STRUCTURE } as SalaryStructure,
  rules: { ...DEFAULT_RULES } as PayRules,
  plannedRules: {} as Partial<Record<RuleKind, PlannedRule>>,
  leaveTypes: seedLeaveTypes(),
  hours: { start: '09:30', end: '18:30', grace: 10 },
  /** Day of the next month by which salaries are paid. */
  payDay: 7,
  /** Months before a new person's job is confirmed. Zero when there is no probation. */
  probation: 6,
  access: [{ name: HR_NAME, role: 'HR manager' }, { name: OWNER_NAME, role: 'Owner' }] as { name: string; role: string; user?: string }[],
  // Only for a real company
  /** Payslips of months already locked, by month and employee ID. */
  past: {} as Record<string, Record<string, PayResult>>,
  /** Who can sign in. */
  logins: [] as { user: string; person: string; role: string; name: string }[],
  /** The team as an employee in Sales sees it: names only. HR sees the people themselves. */
  team: [] as Seller[],
  /** The employee's own manager and team, names only. Empty in the sample, which works it out. */
  line: null as Line | null,
  // Sales and documents
  /** Sales targets, by month and employee ID. */
  targets: seedTargets(),
  sales: seedSales(),
  documents: seedDocuments(),
  nextId: 100,
})
export type State = ReturnType<typeof seed>

/** Versions 3 and 4 only added to the one before, so what people tried out stays. */
const NONE_YET = { targets: {}, sales: [], documents: [] }
export const migrate = (old: unknown, version: number): State => {
  let was = old as State
  // The sample's people got a manager and a confirmation in version 6.
  if (version >= 2 && version < 6 && was.sample) was = { ...was, people: was.people.map((p) => ({ ...p, reportsTo: seedManager(p.name), confirmed: seedConfirmed(p.since) })) }
  if (version < 2) return seed()
  const company = { ...NO_DETAILS, ...was.company }
  if (version >= 3) return { ...seed(), ...(was.sample ? {} : NONE_YET), ...was, company }
  return was.sample ? { ...seed(), ...was, company } : { ...seed(), ...was, company, me: '', joiners: [], joinCode: makeCode(was.company.name) }
}
/** The company's initials and four random digits, such as KW3321. */
export function makeCode(company: string, old = ''): string {
  const words = company.toUpperCase().replace(/[^A-Z ]/g, '').split(' ').filter(Boolean)
  const letters = ((words[1] ? words[0]![0]! + words[1][0]! : words[0]) ?? '').slice(0, 2).padEnd(2, 'X')
  const code = letters + (1000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 9000))
  return code === old ? makeCode(company, old) : code
}

/** A real company before its data arrives. */
export const blank = (): State => ({
  ...seed(), signedIn: false, sample: false, me: '', hr: { id: '', name: '', mobile: '' }, attendance: {}, extras: [], people: [], joinCode: '', joiners: [],
  history: [], requests: [], balances: {}, access: [], ...NONE_YET, company: { ...NO_DETAILS, name: '', departments: [], designations: [] },
})
// Real people's details stay out of the browser's storage. They come from the database each time.
const nowhere = { storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }
export const useStore = create<State>()(persist(() => (REAL ? blank() : seed()), { name: 'hrm-sample', version: 6, migrate, ...(REAL ? nowhere : {}) }))

/** What a change was, when the difference alone doesn't say it. */
export type Hint = { joined: string; as: string }
let saver: ((before: State, after: State, hint?: Hint) => void) | undefined
/** Every change also goes to the database, once one is connected. */
export const saveWith = (f: typeof saver) => { saver = f }

const change = (fn: (s: State) => void, hint?: () => Hint) => {
  const before = useStore.getState()
  // Two people can add things at the same moment, so numbers come from the clock.
  const after = produce(before, (d) => { if (REAL) d.nextId = Math.max(d.nextId, Date.now()); fn(d) })
  useStore.setState(after)
  saver?.(before, after, hint?.())
}
const person = (s: State, id: string) => s.people.find((p) => p.id === id)!
const log = (s: State, id: string, title: string, remark: string) =>
  s.history.unshift({ id: s.nextId++, person: id, title, remark, when: TODAY, by: (s.viewer === 'employee' && employee(s)?.name) || s.hr.name })

// ---- Reading

const MONTH_DAYS = monthDays(PERIOD.key)
const [MONTH_START, MONTH_END] = [MONTH_DAYS[0]!, MONTH_DAYS.at(-1)!]

export const joinsLater = (p: Person) => p.since > TODAY
export const hasLeft = (p: Person) => !!p.lastDay && p.lastDay < TODAY
/** Joined part-way through the month being paid. */
export const joinedInMonth = (p: Person) => p.since > MONTH_START && p.since <= MONTH_END
const worksOn = (p: Person, date: string) => date >= p.since && !(p.lastDay && date > p.lastDay)

/** People on this month's payroll: anyone who worked for at least a day of it. */
export const onPayroll = (s: State) => s.people.filter((p) => p.since <= MONTH_END && !(p.lastDay && p.lastDay < MONTH_START))
export const peopleIn = (s: State, days: string[]) => s.people.filter((p) => p.since <= days.at(-1)! && !(p.lastDay && p.lastDay < days[0]!))
/** The person signed in on the employee side. */
export const employee = (s: State) => s.people.find((p) => p.id === s.me) ?? s.people.find((p) => s.sample && p.id === EMPLOYEE_ID) ?? s.people.find((p) => p.id !== s.hr.id)
export const ownerName = (s: State) => s.access.find((a) => a.name !== s.hr.name)?.name ?? 'another person with HR access'
export const findPerson = (s: State, id: string) => person(s, id)
export const branchOf = (s: State, p: Person): Branch => s.branches.find((b) => b.name === p.branch) ?? s.branches[0]!
export const currentPay = (p: Person) => p.payNow ?? p.raise?.to ?? p.pay
export const balance = (s: State, id: string, type: string) =>
  s.balances[id]?.[type] ?? s.leaveTypes.find((t) => t.key === type)?.days ?? 0
export const leaveName = (s: State, type: string) =>
  type === 'UL' ? 'Unpaid leave' : (s.leaveTypes.find((t) => t.key === type)?.name ?? 'Leave')

// ---- Leave and attendance, worked out from what was approved and marked

export interface LeaveDay { date: string; size: number; unpaid: number }
/** The working days of one request. When the balance ran out, the last days are the unpaid ones. */
export function leaveDays(s: State, r: LeaveRequest): LeaveDay[] {
  const days = workingDays(r, branchOf(s, person(s, r.person)))
  const each = r.half ? 0.5 : 1
  let paid = r.type === 'UL' ? 0 : (r.used ?? days.length * each)
  return days.map((date) => {
    const covered = Math.min(each, paid)
    paid -= covered
    return { date, size: each, unpaid: each - covered }
  })
}
const leaveStatus = (d: LeaveDay): DayStatus => (d.unpaid === 1 ? 'UL' : d.unpaid ? 'UH' : 'L')

/** One person's sheet for some days. Leave wins over a mark, and a mark wins over an off day. */
export function row(s: State, p: Person, days: string[]): DayStatus[] {
  if (s.sheet && days[0] === MONTH_START && s.sheet[p.id]) return s.sheet[p.id]!
  const branch = branchOf(s, p)
  const leave = new Map(s.requests.filter((r) => r.person === p.id && r.state === 'approved').flatMap((r) => leaveDays(s, r)).map((d) => [d.date, leaveStatus(d)]))
  const marks = s.attendance[p.id] ?? {}
  return days.map((d) => (!worksOn(p, d) ? 'X' : leave.get(d) ?? marks[d]?.status ?? (branch.holidays.some((h) => h.date === d) ? 'H' : isOff(d, branch) ? 'WO' : 'Q')))
}
const monthRow = (s: State, p: Person) => row(s, p, MONTH_DAYS)

/** ESI goes on until the half-year ends, in September or March, for anyone who paid it the month before. */
const esiStays = (p: Person, month: string) => !/-(04|10)$/.test(month) && !!lastSalary(p)?.esi
/** What one person's salary is worked out from, apart from the days and the extras. */
const terms = (s: State, p: Person, month = PERIOD.key) => ({
  rules: s.rules, structure: s.structure, earnedLeave: balance(s, p.id, 'EL'), esiStays: esiStays(p, month), february: month.endsWith('-02'), noTax: p.noTax,
})
/** Final pay already sent in this month. Payroll then only adds its payslip and its PF. */
export const paidOnLeaving = (s: State, p: Person) => s.otherPayments.find((o) => o.final && o.person === p.id && o.month === PERIOD.key && o.slip)
export const salary = (s: State, p: Person): PayResult =>
  s.locked?.[p.id] ?? paidOnLeaving(s, p)?.slip ??
  calculatePay({ ...terms(s, p), monthly: p.pay, raise: p.raise, days: monthRow(s, p), extras: s.extras.filter((e) => e.person === p.id) })

/** Who a payslip is for. ID numbers are cut to their last four characters, because payslips get forwarded. */
export const whoOf = (p: Person): SlipPerson => ({
  name: p.name, role: p.role, department: p.department, since: p.since, pan: normalise(p.details.pan).slice(-4), uan: p.details.uan === NO_UAN ? '' : normalise(p.details.uan), account: normalise(p.details.account).slice(-4),
})

/** Last month's payslip. In the sample: full attendance, old pay, the usual income tax. */
export const lastSalary = (p: Person, month = shiftMonth(PERIOD.key, -1)): PayResult | null =>
  REAL ? (useStore.getState().past[month]?.[p.id] ?? null)
  : !p.paidBefore
    ? null
    : calculatePay({
        monthly: p.pay, days: Array<DayStatus>(monthDays(month).length).fill('P'), rules: DEFAULT_RULES, structure: DEFAULT_STRUCTURE, earnedLeave: 0,
        extras: seedExtras().filter((e) => e.person === p.id && e.type === 'TDS'),
      })

export const missingBank = (p: Person) => !p.details.account
export const isHeld = (s: State, p: Person) => !paidOnLeaving(s, p) && (s.held.includes(p.id) || missingBank(p))
/** The salaries that go out with this month's bank file. */
export const toPay = (s: State) => onPayroll(s).filter((p) => !isHeld(s, p) && !paidOnLeaving(s, p) && salary(s, p).net > 0)
/** Pay below zero can't be sent, so it stops the month from being locked. */
export const belowZero = (s: State) => onPayroll(s).filter((p) => salary(s, p).net < 0)
export const total = (s: State, people = onPayroll(s)) => people.reduce((sum, p) => sum + salary(s, p).net, 0)
/** Net pay of the months before this one, oldest first. */
export const earlierMonths = (s: State) =>
  s.sample ? [...EARLIER_MONTHS, { month: '2026-11', net: lastTotal(s), people: 23 }]
  : Object.keys(s.past).sort().map((month) => { const l = Object.values(s.past[month]!); return { month, net: l.reduce((n, m) => n + m.net, 0), people: l.length } })
export const lastTotal = (s: State) => onPayroll(s).reduce((sum, p) => sum + (lastSalary(p)?.net ?? 0), 0)

/** Everyone due at work today, by what is written for them. */
export function today(s: State) {
  const working = peopleIn(s, [TODAY]).map((p) => ({ p, status: row(s, p, [TODAY])[0]!, mark: markOf(s, p.id, TODAY) })).filter((x) => x.status !== 'WO' && x.status !== 'H')
  const of = (...l: DayStatus[]) => working.filter((x) => l.includes(x.status))
  return { working, here: of('P', 'HD', 'WH', 'OD').sort((a, b) => (b.mark?.time ?? '').localeCompare(a.mark?.time ?? '')), waiting: of('Q'), away: of('L', 'UL', 'UH', 'A') }
}
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
/** Came to the office after the start time and the extra minutes. Half-days and work elsewhere don't count. */
export const isLate = (s: State, status: DayStatus, time?: string) => status === 'P' && !!time && minutes(time) > minutes(s.hours.start) + s.hours.grace
/** The part of the marked working days that people worked. */
export const attendanceRate = (s: State) => {
  const all = onPayroll(s).flatMap((p) => monthRow(s, p)).filter((d) => !['WO', 'H', 'X', 'Q'].includes(d))
  const worked = all.reduce((n, d) => n + (d === 'HD' ? 0.5 : ['P', 'WH', 'OD'].includes(d) ? 1 : 0), 0)
  return { all, rate: ((worked / (all.length || 1)) * 100).toFixed(1) }
}

/** What still stops the month from being locked: boxes nobody marked, and leave nobody answered. */
export const blanks = (s: State) => onPayroll(s).reduce((n, p) => n + monthRow(s, p).filter((d, i) => d === 'Q' && MONTH_DAYS[i]! <= TODAY).length, 0)
export const openRequests = (s: State) =>
  s.requests.filter((r) => r.state === 'waiting' && r.from <= MONTH_END && r.to >= MONTH_START)
/** The same, in words. */
export const attendanceTodo = (s: State) => {
  const left = blanks(s), waiting = openRequests(s).length
  return [left && `${count(left, 'box', 'boxes')} to mark`, waiting && `${count(waiting, 'leave request')} to answer`].filter(Boolean).join(' and ')
}
/** A month can be locked from its last day. */
export const canLock = (s: State) => TODAY >= MONTH_END && onPayroll(s).length > 0 && !blanks(s) && !openRequests(s).length

export const waitingForHr = (s: State) => s.requests.filter((r) => r.state === 'waiting' && r.person !== s.hr.id)
export const allFiles = (s: State) => !!(s.files.bank && s.files.slips && s.files.pf)
export const stepsDone = (s: State) => [
  s.extrasChecked, !!s.locked, !!s.locked && allFiles(s),
]

export interface Look { person: Person; pay: PayResult; last: PayResult | null; diff: number | null; reasons: string[]; problems: { text: string; action: string; to: 'person' | 'extras' }[] }

/** Why a salary is what it is, in sentences. */
export function explain(s: State, p: Person): Look {
  const m = salary(s, p)
  const last = lastSalary(p)
  const reasons: string[] = []
  const problems: Look['problems'] = []
  if (missingBank(p)) problems.push({ text: 'No bank account, so this salary can’t be sent.', action: 'Add bank details', to: 'person' })
  if (m.deductionShare > 0.5)
    problems.push({ text: `Deductions are ${Math.round(m.deductionShare * 100)}% of wages. The limit is 50%.`, action: 'Change the recovery', to: 'extras' })
  if (m.net < 0) problems.push({ text: 'Pay is below zero.', action: 'Change extras', to: 'extras' })
  if (joinedInMonth(p)) reasons.push(`Joined on ${dayMonth(p.since)}, so ${m.paidDays} of ${m.daysInMonth} days are paid.`)
  if (p.lastDay && p.lastDay < MONTH_END) reasons.push(`Last day was ${dayMonth(p.lastDay)}, so ${m.paidDays} of ${m.daysInMonth} days are paid.`)
  if (m.raise) reasons.push(`Raise from ${m.raise.fromDay} ${PERIOD.name}: ${rupees(p.pay)} to ${rupees(m.raise.to)}. The month is split.`)
  if (m.chargedHalfDays) {
    const free = m.halfDays - m.chargedHalfDays
    const c = m.chargedHalfDays
    const cost = s.rules.halfDayCost === 0.5 ? 'half' : 'a quarter of'
    reasons.push(`${m.halfDays} half-days. ${free} ${free === 1 ? 'is' : 'are'} free, ${m.leaveUsed ? `${c} used earned leave` : `${c} ${c === 1 ? `costs ${cost} a day` : `cost ${cost} a day each`}`}.`)
  }
  if (m.absent) reasons.push(`Absent ${m.absent} day${m.absent > 1 ? 's' : ''}.`)
  if (m.unpaidLeave) reasons.push(`Unpaid leave of ${m.unpaidLeave} day${m.unpaidLeave === 1 ? '' : 's'}.`)
  if (m.incentive) reasons.push(`Incentive of ${rupees(m.incentive)}.`)
  if (m.arrears) reasons.push(`Arrears of ${rupees(m.arrears)}.`)
  if (m.reimbursement) reasons.push(`Reimbursement of ${rupees(m.reimbursement)}.`)
  if (m.overpaid) reasons.push(`Paid too much earlier, so ${rupees(m.overpaid)} is taken back.`)
  if (m.recovery && m.deductionShare <= 0.5) reasons.push(`Advance recovery of ${rupees(m.recovery)}.`)
  return { person: p, pay: m, last, diff: last ? m.net - last.net : null, reasons, problems }
}

// ---- This month

export const markOf = (s: State, id: string, date: string): Mark | undefined => s.attendance[id]?.[date]
/** A new mark, or one written today, can change freely. Anything older needs a reason. */
export const needsReason = (m?: Mark) => !!m && m.on !== TODAY
const closed = (s: State, date: string) => date > TODAY || (s.attendanceLocked && date.startsWith(PERIOD.key))

export const markDay = (id: string, date: string, status: DayStatus, why = '', time?: string) =>
  change((s) => {
    const marks = (s.attendance[id] ??= {})
    const old = marks[date]
    if (closed(s, date) || (needsReason(old) && !why)) return
    const changes = old && needsReason(old) ? [...(old.changes ?? []), { from: old.status, why, when: TODAY, by: s.hr.name }] : old?.changes
    marks[date] = { status, on: needsReason(old) ? old!.on : TODAY, ...(time ? { time } : {}), ...(changes ? { changes } : {}) }
  })
/** Takes back a mark written today. */
export const clearDay = (id: string, date: string) =>
  change((s) => { if (!closed(s, date) && !needsReason(markOf(s, id, date))) delete s.attendance[id]?.[date] })
/** Marks everyone who has nothing written for that day. HR then changes only the exceptions. */
export const markAllPresent = (date: string) =>
  change((s) => {
    if (closed(s, date)) return
    for (const p of s.people) if (row(s, p, [date])[0] === 'Q') (s.attendance[p.id] ??= {})[date] = { status: 'P', on: TODAY }
  })

export const lockAttendance = () =>
  change((s) => {
    if (!canLock(s)) return
    s.sheet = Object.fromEntries(onPayroll(s).map((p) => [p.id, [...monthRow(s, p)]]))
    s.attendanceLocked = true
    s.unlockReason = ''
  })
export const unlockAttendance = (why: string) =>
  change((s) => {
    s.attendanceLocked = false
    s.sheet = null
    s.unlockReason = why
    // Leave approved while the month was locked counts in this month after all.
    s.requests.forEach((r) => { if (r.state === 'approved') delete r.note })
  })

export const saveExtra = (e: Omit<Extra, 'id' | 'owed'> & { id?: number }) =>
  change((s) => {
    const old = s.extras.find((x) => x.id === e.id)
    if (!old) return void s.extras.unshift({ ...e, id: s.nextId++ })
    if (old.person !== e.person || old.type !== e.type) delete old.owed
    Object.assign(old, { person: e.person, type: e.type, amount: e.amount })
  })
export const removeExtra = (id: number) => change((s) => void (s.extras = s.extras.filter((e) => e.id !== id)))
export const finishExtras = () => change((s) => void (s.extrasChecked = true))

export const lockPayroll = () =>
  change((s) => {
    if (!s.attendanceLocked || belowZero(s).length) return
    const results = Object.fromEntries(onPayroll(s).map((p) => [p.id, { ...salary(s, p), who: whoOf(p) }]))
    for (const p of onPayroll(s)) {
      const r = results[p.id]!
      if (r.leaveUsed) s.balances[p.id]!.EL = balance(s, p.id, 'EL') - r.leaveUsed
      if (p.advance) p.advance.owed = Math.max(0, p.advance.owed - r.recovery)
    }
    s.locked = results
    s.extrasChecked = true
  })
export const markDownloaded = (k: FileKind) => change((s) => void (s.files[k] = true))
export const toggleHold = (id: string) =>
  change((s) => {
    s.held = s.held.includes(id) ? s.held.filter((x) => x !== id) : [...s.held, id]
    delete s.files.bank // the list of payments changed, so the old file is wrong
  })
/** Final pay for a leaver: the days worked in their last month, with the same deductions as any salary. */
export function finalPay(s: State, p: Person): { slip: PayResult; /** Advance that final pay can't cover. */ left: number } {
  const month = p.lastDay!.slice(0, 7), now = month === PERIOD.key
  const mine = s.extras.filter((e) => e.person === p.id)
  const taken = now || s.locked ? 0 : mine.reduce((n, e) => n + (e.type === 'Advance recovery' ? e.amount : 0), 0)
  const owed = Math.max(0, (p.advance?.owed ?? 0) - taken)
  // Income tax repeats each month. Everything else was for this month only.
  const extras = mine.filter((e) => (now ? e.type !== 'Advance recovery' : e.type === 'TDS'))
  const slip = calculateFinalPay({ ...terms(s, p, month), monthly: now ? p.pay : currentPay(p), raise: now ? p.raise : undefined, days: row(s, p, monthDays(month)), extras }, owed)
  return { slip: { ...slip, who: whoOf(p) }, left: owed - slip.recovery }
}
export const setNoTax = (id: string, on: boolean) =>
  change((s) => {
    const p = person(s, id)
    if (on) p.noTax = true
    else delete p.noTax
    log(s, id, on ? 'No professional tax' : 'Pays professional tax', 'Changed in Pay rules.')
  })
export const addPayment = (p: Omit<OtherPayment, 'id'>) => change((s) => void s.otherPayments.push({ ...p, id: s.nextId++ }))

// ---- Leave

export const approve = (id: number) => change((s) => applyApproval(s, s.requests.find((r) => r.id === id)!))

function applyApproval(s: State, r: LeaveRequest) {
  const branch = branchOf(s, person(s, r.person))
  const left = balance(s, r.person, r.type)
  r.state = 'approved'
  r.used = r.type === 'UL' ? 0 : Math.min(leaveSize(r, branch), Math.max(0, left))
  if (r.used) (s.balances[r.person] ??= {})[r.type] = left - r.used
  if (s.attendanceLocked && workingDays(r, branch).some((d) => d.startsWith(PERIOD.key)))
    r.note = `${PERIOD.name} attendance is locked, so this moves to ${PERIOD.next}’s pay.`
}
export const reject = (id: number, remark: string) =>
  change((s) => void Object.assign(s.requests.find((r) => r.id === id)!, { state: 'rejected', remark }))
export const cancelLeave = (id: number) =>
  change((s) => {
    const r = s.requests.find((x) => x.id === id)!
    r.state = 'cancelled'
    if (r.used) s.balances[r.person]![r.type] = balance(s, r.person, r.type) + r.used
  })
export const withdraw = (id: number) => change((s) => void (s.requests = s.requests.filter((r) => r.id !== id)))

export type NewLeave = Pick<LeaveRequest, 'person' | 'type' | 'from' | 'to' | 'half' | 'reason'>
export const clashes = (s: State, l: Pick<NewLeave, 'person' | 'from' | 'to'>) => {
  const branch = branchOf(s, person(s, l.person))
  const wanted = new Set(workingDays(l, branch))
  return s.requests.some((r) => r.person === l.person && (r.state === 'approved' || r.state === 'waiting') && workingDays(r, branch).some((d) => wanted.has(d)))
}
/** Leave HR enters for others is approved at once. HR's own, and employees', wait for someone else. */
export const requestLeave = (l: NewLeave, approved: boolean) => {
  let id = 0
  change((s) => {
    id = s.nextId++
    s.requests.unshift({ ...l, id, state: 'waiting' })
    s.balances[l.person] ??= {}
    if (approved) applyApproval(s, s.requests[0]!)
  })
  return id
}
export const setBalance = (id: string, type: string, value: number, why: string) =>
  change((s) => {
    ;(s.balances[id] ??= {})[type] = value
    log(s, id, `${leaveName(s, type)} balance set to ${value}`, why)
  })

/** How a request changes the balance, and who else is away, in sentences. */
export const leaveEffect = (s: State, l: Pick<NewLeave, 'person' | 'type' | 'from' | 'to' | 'half'>) => {
  const branch = branchOf(s, person(s, l.person))
  const size = leaveSize(l, branch)
  return { size, left: l.type === 'UL' ? null : balance(s, l.person, l.type) - size, branch }
}
export const alsoAway = (s: State, r: LeaveRequest) => {
  const branch = branchOf(s, person(s, r.person))
  const wanted = new Set(workingDays(r, branch))
  return s.requests
    .filter((x) => x.person !== r.person && (x.state === 'waiting' || x.state === 'approved'))
    .map((x) => ({ person: person(s, x.person), state: x.state, days: workingDays(x, branch).filter((d) => wanted.has(d)) }))
    .filter((x) => x.days.length)
}

// ---- People

const DETAIL_NAMES: Record<keyof Details, string> = { mobile: 'mobile', email: 'email', pan: 'PAN', aadhaar: 'Aadhaar', dob: 'date of birth', uan: 'UAN', account: 'bank account', ifsc: 'IFSC code' }
export const saveDetails = (id: string, d: Details) =>
  change((s) => {
    const p = person(s, id)
    const same = (a: string, b: string) => normalise(a) === normalise(b)
    const changed = (Object.keys(DETAIL_NAMES) as (keyof Details)[]).filter((k) => !same(p.details[k], d[k]))
    if (changed.includes('account') || changed.includes('ifsc')) delete s.files.bank
    p.details = d
    if (changed.length) log(s, id, 'Corrected ' + changed.map((k) => DETAIL_NAMES[k]).join(', '), 'Details only. Pay not changed.')
  })

/** Employees keep their own contact details, and fill in what is missing. HR changes the rest, because pay depends on it. */
export const mayChange = (p: Person, k: keyof Details) =>
  k === 'mobile' || k === 'email' || !p.details[k] || p.details[k] === NO_UAN || (k === 'ifsc' && !p.details.account)
export const saveMine = (id: string, d: Details) => {
  const p = person(useStore.getState(), id)
  saveDetails(id, Object.fromEntries((Object.keys(p.details) as (keyof Details)[]).map((k) => [k, mayChange(p, k) ? d[k] : p.details[k]])) as unknown as Details)
}

export type Change =
  | { kind: 'raise'; pay: number }
  | { kind: 'promotion'; role: string; pay?: number }
  | { kind: 'confirmation' }
  | { kind: 'probation' }
  | { kind: 'transfer'; branch: string; department: string }
  | { kind: 'exit' }
  | { kind: 'withdraw' }

/** A resignation can be taken back until the last day has passed or the final pay is saved. */
export const finalPaid = (s: State, id: string) => s.otherPayments.some((o) => o.final && o.person === id)
export const canWithdraw = (s: State, p: Person) => !!p.lastDay && !hasLeft(p) && !finalPaid(s, p.id)

/** The only way to change pay, job, branch or status. Each one stays in the history. */
export const recordChange = (id: string, c: Change, date: string, remark: string) =>
  change((s) => {
    const p = person(s, id)
    let title = { raise: 'Raise', promotion: 'Promotion', confirmation: 'Confirmed', probation: 'Longer probation', transfer: 'Transfer', exit: 'Resignation or exit', withdraw: 'Resignation withdrawn' }[c.kind]
    const pay = 'pay' in c ? c.pay : undefined
    if (c.kind === 'confirmation') p.confirmed = date
    if (c.kind === 'probation') p.probationTo = date
    if (c.kind === 'promotion') { p.role = c.role; title += ' to ' + c.role }
    if (c.kind === 'transfer') {
      title += ' to ' + [c.department !== p.department && c.department, c.branch !== p.branch && c.branch].filter(Boolean).join(', ')
      Object.assign(p, { branch: c.branch, department: c.department })
    }
    if (c.kind === 'exit') p.lastDay = date
    if (c.kind === 'withdraw') {
      if (!canWithdraw(s, p)) return
      title += `, last day was to be ${dayMonth(p.lastDay!)}`
      delete p.lastDay
    }
    if (pay) {
      title += `${c.kind === 'promotion' ? ', pay' : ''} from ${rupees(currentPay(p))} to ${rupees(pay)}`
      const insidePeriod = date.startsWith(PERIOD.key) && dayOf(date) > 1
      if (insidePeriod && !s.locked && p.since <= MONTH_START && !p.raise) p.raise = { to: pay, fromDay: dayOf(date) }
      else if (date > TODAY) p.payLater = { pay, from: date }
      else if (REAL && date === MONTH_START && !s.locked && !p.raise) p.pay = pay
      else {
        p.payNow = pay
        p.payFrom = date
        if (date < TODAY) title += `, difference paid in ${PERIOD.next}`
      }
    }
    log(s, id, title, `${c.kind === 'exit' ? 'Last day' : c.kind === 'withdraw' ? 'On' : c.kind === 'probation' ? 'Until' : 'From'} ${dayMonth(date)}. ${remark}`)
  })
export const giveAdvance = (id: string, amount: number, monthly: number) =>
  change((s) => {
    const p = person(s, id)
    p.advance = { owed: (p.advance?.owed ?? 0) + amount, monthly }
    log(s, id, `Advance of ${rupees(amount)}`, `${rupees(monthly)} back each month from ${PERIOD.next}.`)
  })

const PASSWORDS = ['river-lamp-42', 'mango-kite-17', 'cedar-bell-63', 'lotus-drum-28']
let nextPassword = 0
export const firstPassword = () => {
  if (!REAL) return PASSWORDS[nextPassword++ % PASSWORDS.length]!
  // No letters that look alike. About 50 bits, and it is replaced at the first sign-in.
  const l = [...crypto.getRandomValues(new Uint32Array(10))].map((n) => 'abcdefghjkmnpqrstuvwxyz23456789'[n % 31])
  return `${l.slice(0, 5).join('')}-${l.slice(5).join('')}`
}
export const resetLogin = (id: string) => change((s) => log(s, id, 'Login reset', 'New first password given.'))

export type NewPerson = { name: string; role: string; department: string; branch?: string; pay: number; since: string; dob: string; mobile: string; pan: string; aadhaar: string; reportsTo?: string }
export const addPeople = (list: NewPerson[], from: string) => {
  let ids: string[] = []
  change((s) => {
    ids = list.map((n) => add(s, n, from))
    // The HR manager's own record, once they add it.
    list.forEach((n, i) => { if (!s.hr.id && normalise(n.name) === normalise(s.hr.name)) s.hr.id = ids[i]! })
  })
  return ids
}
function add(s: State, n: NewPerson, from: string, more: Partial<Details> = {}): string {
  const id = 'EMP' + String(s.people.length + 1).padStart(3, '0')
  s.people.push({
    id, name: n.name, role: n.role, department: n.department, pay: n.pay, since: n.since, branch: n.branch ?? s.branches[0]!.name,
    details: { dob: n.dob, mobile: n.mobile, email: '', pan: n.pan, aadhaar: n.aadhaar, uan: '', account: '', ifsc: '', ...more },
    education: [], work: [], ...(n.reportsTo ? { reportsTo: n.reportsTo } : {}),
  })
  s.balances[id] = {}
  s.attendance[id] = {}
  log(s, id, `Joined at ${rupees(n.pay)} a month`, from)
  return id
}

// ---- Who reports to whom

/** Everyone who has a place in the company now, or has one waiting. */
export const placed = (s: State) => s.people.filter((p) => !hasLeft(p)).sort((a, b) => a.name.localeCompare(b.name))
/** Nobody reports to someone who has left, so their team shows up as needing a new manager. */
export const managerOf = (s: State, p: Person) => { const m = s.people.find((x) => x.id === p.reportsTo); return m && !hasLeft(m) ? m : undefined }
export const teamOf = (s: State, id: string) => placed(s).filter((p) => p.reportsTo === id)
/** An employee can't read other records, so the database sends them just these names. */
export const lineOf = (s: State, p: Person): Line => s.line ?? { manager: managerOf(s, p) ?? null, team: teamOf(s, p.id) }

export interface Branching { person: Person; team: Branching[] }
/** The chart, from the top down, and everyone who isn't in it yet. */
export function chart(s: State): { tops: Branching[]; loose: Person[] } {
  const all = placed(s), seen = new Set<string>()
  const grow = (person: Person): Branching => { seen.add(person.id); return { person, team: teamOf(s, person.id).filter((p) => !seen.has(p.id)).map(grow) } }
  const tops = all.filter((p) => !managerOf(s, p) && teamOf(s, p.id).length).map(grow)
  return { tops, loose: all.filter((p) => !seen.has(p.id)) }
}

/** Saves who someone reports to and who reports to them. Gives back what is wrong, or nothing. */
export function setLine(id: string, to: string, team: string[]): string {
  const s = useStore.getState()
  const next = new Map(placed(s).map((p) => [p.id, p.id === id ? to : team.includes(p.id) ? id : p.reportsTo === id ? '' : (managerOf(s, p)?.id ?? '')]))
  for (const start of [id, ...team]) {
    const seen = new Set([start])
    for (let at = next.get(start); at; at = next.get(at)) {
      if (seen.has(at)) return `${person(s, id).name} would be above and below the same person. Choose someone else.`
      seen.add(at)
    }
  }
  change((d) => {
    for (const p of d.people) {
      const now = next.get(p.id)
      if (now === undefined || now === (p.reportsTo ?? '')) continue
      const was = d.people.find((x) => x.id === p.reportsTo)
      if (now) p.reportsTo = now
      else delete p.reportsTo
      log(d, p.id, now ? `Reports to ${person(d, now).name}` : 'Reports to nobody', was ? `Before, to ${was.name}.` : 'Nobody was chosen before.')
    }
  })
  return ''
}

/** Where someone stands: on probation, past it with nobody having confirmed them, or confirmed. */
export type Standing = { state: 'later' | 'probation' | 'due' | 'confirmed' | 'left'; date: string }
export function standing(s: State, p: Person): Standing {
  const end = p.confirmed ?? p.probationTo ?? (s.probation ? addMonths(p.since, s.probation) : p.since)
  const sure = !!p.confirmed || (!p.probationTo && !s.probation)
  if (joinsLater(p)) return { state: 'later', date: end }
  if (sure && end <= TODAY) return { state: 'confirmed', date: end }
  if (hasLeft(p)) return { state: 'left', date: end }
  return { state: end > TODAY ? 'probation' : 'due', date: end }
}

// ---- Joining with the company code

/** Everyone whose numbers a new person's must differ from. */
export const known = (s: State, self?: string) => [...s.people, ...s.joiners].filter((p) => p.id !== self)
export const joiner = (s: State) => s.joiners.find((j) => j.id === s.me)
export const joinersForHr = (s: State) => s.joiners.filter((j) => !j.note)
export const newCode = () => change((s) => void (s.joinCode = makeCode(s.company.name, s.joinCode)))

export type JoinForm = Pick<Joiner, 'name' | 'role' | 'department' | 'since' | 'details'>
/** Sends someone's details to HR, or sends them again after a fix. They then see the waiting screen. */
export const sendJoin = (f: JoinForm, id?: string) =>
  change((s) => {
    const j = { ...f, id: id ?? 'NEW' + s.nextId++, sent: TODAY }
    const at = s.joiners.findIndex((x) => x.id === id)
    if (at >= 0) s.joiners[at] = j
    else s.joiners.push(j)
    Object.assign(s, { me: j.id, viewer: 'employee', signedIn: true })
  })
export const sendBack = (id: string, note: string) => change((s) => { const j = s.joiners.find((x) => x.id === id); if (j) j.note = note })
export const removeJoiner = (id: string) => change((s) => void (s.joiners = s.joiners.filter((j) => j.id !== id)))

export type Terms = Pick<Person, 'role' | 'department' | 'branch' | 'since' | 'pay' | 'reportsTo'>
/** Someone may have been added since they sent it, so the numbers are checked again. */
export const joinProblem = (s: State, j: Joiner, since: string) => checkDetails(j.details, s.people, TODAY, since)?.text ?? ''
/** Gives them an employee ID and pay. Without this they have no access to anything. */
export const approveJoiner = (id: string, t: Terms) => {
  let given = ''
  change((s) => {
    const j = s.joiners.find((x) => x.id === id)
    if (!j || j.note || joinProblem(s, j, t.since)) return
    given = add(s, { ...t, name: j.name, dob: j.details.dob, mobile: j.details.mobile, pan: j.details.pan, aadhaar: j.details.aadhaar }, 'Joined with the company code.', j.details)
    s.joiners = s.joiners.filter((x) => x.id !== id)
    if (s.me === id) s.me = given
  }, () => ({ joined: given && id, as: given }))
  return given
}

type Lists = { education: Education; work: Work }
export const saveEntry = <K extends keyof Lists>(id: string, list: K, entry: Omit<Lists[K], 'id'> & { id?: number }) =>
  change((s) => {
    const rows = person(s, id)[list] as unknown as Lists[K][]
    const at = rows.findIndex((x) => x.id === entry.id)
    if (at >= 0) rows[at] = entry as Lists[K]
    else rows.push({ ...entry, id: s.nextId++ } as Lists[K])
  })
export const removeEntry = (id: string, list: keyof Lists, entry: number) =>
  change((s) => {
    const p = person(s, id)
    if (list === 'work') p.work = p.work.filter((x) => x.id !== entry)
    else p.education = p.education.filter((x) => x.id !== entry)
  })

/** What a record still lacks. Previous work isn't here, because a first job has none. */
export const missingDetails = (p: Person): string[] =>
  [!p.details.dob && 'Date of birth', !p.details.uan && 'UAN', missingBank(p) && 'Bank account', !p.education.length && 'Education'].filter((x): x is string => !!x)

// ---- Setup

export interface NewCompany { name: string; hr: string; mobile: string; city: string; state: string; weeklyOff: string[]; departments: string[]; designations: string[] }
/** An empty company. In the sample it takes the sample's place. */
export const newCompany = (c: NewCompany): State => ({
    ...seed(), sample: false, viewer: 'hr', me: '', joiners: [], joinCode: makeCode(c.name), hr: { id: '', name: c.hr, mobile: c.mobile },
    attendance: {}, extras: [], people: [], history: [], requests: [], balances: {}, ...NONE_YET,
    company: { ...NO_DETAILS, name: c.name, departments: c.departments, designations: c.designations },
    branches: [{ name: 'Main office', city: c.city, state: c.state, weeklyOff: c.weeklyOff, holidays: [
      ...[0, 1].flatMap((n) => { const y = Number(TODAY.slice(0, 4)) + n; return [{ date: `${y}-01-26`, name: 'Republic Day' }, { date: `${y}-08-15`, name: 'Independence Day' }, { date: `${y}-10-02`, name: 'Gandhi Jayanti' }] }).filter((h) => h.date >= TODAY).slice(0, 3),
    ] }],
    // Professional tax is different in every state, and some have none. Better off than wrong.
    rules: { ...DEFAULT_RULES, professionalTax: 0, februaryTax: undefined },
    access: [{ name: c.hr, role: 'HR manager' }],
  })
export const createCompany = (c: NewCompany) => useStore.setState(newCompany(c))
export const inUse = (s: State, list: 'departments' | 'designations', name: string) =>
  s.people.filter((p) => (list === 'departments' ? p.department : p.role) === name).length

export const update = change
export const saveRule = (k: RuleKind, rate: number, limit: number, from: string) =>
  change((s) => {
    if (from > PERIOD.key + '-01') return void (s.plannedRules[k] = { rate, limit, from })
    delete s.plannedRules[k]
    applyRule(s.rules, k, rate, limit)
  })
function applyRule(rules: PayRules, k: RuleKind, rate: number, limit: number) {
  if (k === 'pf') Object.assign(rules, { pfRate: rate, pfCap: limit })
  if (k === 'esi') Object.assign(rules, { esiRate: rate, esiLimit: limit })
  if (k === 'pt') Object.assign(rules, { professionalTax: rate, februaryTax: limit || undefined })
}
export const reset = () => useStore.setState((s) => ({ ...seed(), viewer: s.viewer }))

export const requestLine = (s: State, r: LeaveRequest) => `${leaveName(s, r.type)}, ${spanText(r.from, r.to)}`

// ---- Sales

/** Anyone whose department has Sales in its name, such as Sales or Sales and Marketing. The database uses the same rule. */
export const sells = (department: string) => /\bsales\b/i.test(department)
export const sellers = (s: State): Seller[] => (s.team.length ? s.team : s.people.filter((p) => sells(p.department) && !hasLeft(p)))
export const soldBy = (s: State, month: string, id?: string) => s.sales.reduce((n, x) => n + (x.day.startsWith(month) && (!id || x.person === id) ? x.amount : 0), 0)
/** Zero takes a target away. */
export const setTargets = (month: string, each: Record<string, number>) =>
  change((s) => {
    const now = (s.targets[month] ??= {})
    for (const [id, amount] of Object.entries(each)) if (!amount) delete now[id]; else if (now[id] !== amount) now[id] = amount
  })
/** The first day a sale can still be added for. */
export const SALES_FROM = shiftMonth(TODAY.slice(0, 7), -1) + '-01'
export const addSale = (x: Omit<Sale, 'id'>) => change((s) => void s.sales.unshift({ ...x, id: s.nextId++ }))
export const removeSale = (id: number) => change((s) => void (s.sales = s.sales.filter((x) => x.id !== id)))

// ---- Documents

export const addDocument = (d: Omit<Doc, 'id' | 'added'>) =>
  change((s) => {
    s.documents.unshift({ ...d, id: s.nextId++, added: TODAY })
    if (d.person) log(s, d.person, 'Document added', d.title)
  })
export const removeDocument = (id: number) =>
  change((s) => {
    const d = s.documents.find((x) => x.id === id)
    if (d?.person) log(s, d.person, 'Document removed', d.title)
    s.documents = s.documents.filter((x) => x.id !== id)
  })
export const agreeTo = (id: number) => change((s) => { const d = s.documents.find((x) => x.id === id); if (d) d.agreed = TODAY })
/** Documents someone still has to agree to. */
export const toAgree = (s: State, id: string) => s.documents.filter((d) => d.person === id && d.ask && !d.agreed)

// ---- The next month

/** What this month and earlier ones should have paid, less what they did: late leave, and raises that started on a day already paid for. */
function difference(s: State, p: Person): number {
  const paid = s.locked?.[p.id], sheet = s.sheet?.[p.id]
  if (!paid || !sheet || paidOnLeaving(s, p)) return 0
  // Both sides use the same rules, so a rule changed since then makes no difference.
  const same = { ...terms(s, p), earnedLeave: balance(s, p.id, 'EL') + paid.leaveUsed, monthly: paid.monthly, raise: paid.raise, extras: [] }
  const should = calculatePay({ ...same, days: row({ ...s, sheet: null }, p, MONTH_DAYS) })
  let sum = should.earned - calculatePay({ ...same, days: sheet }).earned
  if (p.payNow && p.payFrom && p.payFrom <= MONTH_END)
    for (const [month, was] of [...Object.keys(s.past).map((k) => [k, s.past[k]![p.id]] as const), [PERIOD.key, should] as const]) {
      if (!was || month < p.payFrom.slice(0, 7)) continue
      const from = p.payFrom.startsWith(month) ? dayOf(p.payFrom) : 1, n = was.daysInMonth
      const old = was.raise ? (was.monthly * Math.max(0, was.raise.fromDay - from) + was.raise.to * (n - Math.max(from, was.raise.fromDay) + 1)) / n : (was.monthly * (n - from + 1)) / n
      const due = (p.payNow * (n - from + 1)) / n
      // Days that weren't paid then don't earn a difference now.
      sum += ((due - old) * Math.min(was.paidDays, n - from + 1)) / (n - from + 1)
    }
  return Math.round(sum)
}

/** Everyone's pay on the first day of the next month, once this month's payroll is locked. Doing it twice changes nothing. */
export function nextMonth(s: State) {
  const month = shiftMonth(PERIOD.key, 1)
  let id = Math.max(s.nextId, Date.now())
  const people = s.people.map((p) => {
    const { raise, payNow, payFrom, payLater, ...rest } = p
    // A raise can be written down after this month ended but before the next one is opened.
    const after = !!payNow && !!payFrom && payFrom > MONTH_END
    const next: Person = { ...rest, pay: (after ? undefined : payNow) ?? raise?.to ?? p.pay }
    for (const r of [after && { pay: payNow, from: payFrom }, payLater]) {
      if (!r) continue
      if (r.from <= month + '-01') next.pay = r.pay
      else if (r.from.startsWith(month)) next.raise = { to: r.pay, fromDay: dayOf(r.from) }
      else next.payLater = r
    }
    return next
  })
  const staying = s.people.filter((p) => !(p.lastDay && p.lastDay < month + '-01') && !finalPaid(s, p.id))
  const extras: Extra[] = staying.flatMap((p) => {
    const diff = difference(s, p)
    const tax = s.extras.filter((e) => e.person === p.id && e.type === 'TDS').reduce((n, e) => n + e.amount, 0)
    return [
      p.advance?.owed ? { type: 'Advance recovery' as const, amount: Math.min(p.advance.monthly, p.advance.owed), owed: p.advance.owed } : null,
      tax ? { type: 'TDS' as const, amount: tax } : null,
      diff ? { type: diff > 0 ? 'Arrears' as const : 'Overpaid earlier' as const, amount: Math.abs(diff) } : null,
    ].filter((e) => !!e).map((e) => ({ id: id++, person: p.id, ...e }))
  })
  const rules = { ...s.rules }, plannedRules = { ...s.plannedRules }
  for (const k of ['pf', 'esi', 'pt'] as const) {
    const plan = plannedRules[k]
    if (!plan || plan.from > month + '-01') continue
    applyRule(rules, k, plan.rate, plan.limit)
    delete plannedRules[k]
  }
  // A salary still on hold is paid on its own later, so closing the month can't lose it.
  const why = `${PERIOD.label} salary, was on hold`
  const otherPayments = [...s.otherPayments, ...onPayroll(s).filter((p) => isHeld(s, p) && salary(s, p).net > 0 && !s.otherPayments.some((o) => o.person === p.id && o.why === why)).map((p) => ({ id: id++, person: p.id, amount: salary(s, p).net, why }))]
  return { month, people, extras, rules, plannedRules, otherPayments }
}
