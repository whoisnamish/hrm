import { produce } from 'immer'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  DECEMBER_REQUEST, DEFAULT_RULES, DEFAULT_STRUCTURE, HR_ID, HR_NAME, OWNER_NAME, PERIOD, PROBLEMS, TODAY,
  seedAttendance, seedBalances, seedBranches, seedExtras, seedHistory, seedLeaveTypes, seedPeople, seedRequests,
} from '@/data/seed'
import { dayMonth, dayOf, leaveSize, spanText, workingDays } from '@/lib/dates'
import { rupees } from '@/lib/format'
import { calculatePay } from '@/payroll/engine'
import type { Branch, DayStatus, Details, Extra, LeaveRequest, PayResult, PayRules, Person, SalaryStructure } from '@/types'

export type FileKind = 'bank' | 'slips' | 'pf'
export type RuleKind = 'pf' | 'esi' | 'pt'

interface OtherPayment { id: number; person: string; amount: number; why: string; final?: boolean }
interface PlannedRule { rate: number; limit: number; from: string }

const seed = () => ({
  signedIn: true,
  viewer: 'hr' as 'hr' | 'employee',
  // This month
  imported: false,
  answers: {} as Record<string, number>,
  attendance: seedAttendance(),
  corrections: {} as Record<string, string>,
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
  history: seedHistory(),
  requests: seedRequests(),
  balances: seedBalances(),
  // Setup
  company: { name: 'Kaveri Works', departmentsOn: false, departments: ['Operations', 'Sales'] },
  branches: seedBranches(),
  structure: { ...DEFAULT_STRUCTURE } as SalaryStructure,
  rules: { ...DEFAULT_RULES } as PayRules,
  plannedRules: {} as Partial<Record<RuleKind, PlannedRule>>,
  leaveTypes: seedLeaveTypes(),
  access: [{ name: HR_NAME, role: 'HR manager' }, { name: OWNER_NAME, role: 'Owner' }],
  nextId: 100,
})
export type State = ReturnType<typeof seed>

export const useStore = create<State>()(persist(() => seed(), { name: 'hrm-sample', version: 1 }))

const change = (fn: (s: State) => void) => useStore.setState((s) => produce(s, fn))
const person = (s: State, id: string) => s.people.find((p) => p.id === id)!
const log = (s: State, id: string, title: string, remark: string) =>
  s.history.unshift({ id: s.nextId++, person: id, title, remark, when: TODAY, by: HR_NAME })

// ---- Reading

/** People on this month's payroll. New joiners start next month. */
export const onPayroll = (s: State) => s.people.filter((p) => !p.isNew)
export const findPerson = (s: State, id: string) => person(s, id)
export const branchOf = (s: State, p: Person): Branch => s.branches.find((b) => b.name === p.branch) ?? s.branches[0]!
export const currentPay = (p: Person) => p.payNow ?? p.raise?.to ?? p.pay
export const balance = (s: State, id: string, type: string) =>
  s.balances[id]?.[type] ?? s.leaveTypes.find((t) => t.key === type)?.days ?? 0
export const leaveName = (s: State, type: string) =>
  type === 'UL' ? 'Unpaid leave' : (s.leaveTypes.find((t) => t.key === type)?.name ?? 'Leave')

export const salary = (s: State, p: Person): PayResult =>
  s.locked?.[p.id] ??
  calculatePay({
    monthly: p.pay, raise: p.raise, days: s.attendance[p.id]!, extras: s.extras.filter((e) => e.person === p.id),
    rules: s.rules, structure: s.structure, earnedLeave: balance(s, p.id, 'EL'),
  })

/** Last month in the sample: full attendance, old pay, the usual income tax. */
export const lastSalary = (p: Person): PayResult | null =>
  p.joinedOn
    ? null
    : calculatePay({
        monthly: p.pay, days: Array<DayStatus>(30).fill('P'), rules: DEFAULT_RULES, structure: DEFAULT_STRUCTURE, earnedLeave: 0,
        extras: seedExtras().filter((e) => e.person === p.id && e.type === 'TDS'),
      })

export const missingBank = (p: Person) => !p.details.account
export const isHeld = (s: State, p: Person) => s.held.includes(p.id) || missingBank(p)
export const total = (s: State, people = onPayroll(s)) => people.reduce((sum, p) => sum + salary(s, p).net, 0)
export const lastTotal = (s: State) => onPayroll(s).reduce((sum, p) => sum + (lastSalary(p)?.net ?? 0), 0)

export const decemberRequest = (s: State) => s.requests.find((r) => r.id === DECEMBER_REQUEST)
export const questionsLeft = (s: State) =>
  PROBLEMS.filter((p) => !(p.id in s.answers)).length + (decemberRequest(s)?.state === 'waiting' ? 1 : 0)

export const waitingForHr = (s: State) => s.requests.filter((r) => r.state === 'waiting' && r.person !== HR_ID)
export const allFiles = (s: State) => !!(s.files.bank && s.files.slips && s.files.pf)
export const stepsDone = (s: State) => [
  s.attendanceLocked, s.attendanceLocked && s.extrasChecked, !!s.locked, !!s.locked && allFiles(s),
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
  if (p.joinedOn) reasons.push(`Joined on ${p.joinedOn} ${PERIOD.name}, so ${m.paidDays} of ${m.daysInMonth} days are paid.`)
  if (m.raise) reasons.push(`Raise from ${m.raise.fromDay} ${PERIOD.name}: ${rupees(p.pay)} to ${rupees(m.raise.to)}. The month is split.`)
  if (m.chargedHalfDays) {
    const free = m.halfDays - m.chargedHalfDays
    const c = m.chargedHalfDays
    const cost = s.rules.halfDayCost === 0.5 ? 'half' : 'a quarter of'
    reasons.push(`${m.halfDays} half-days. ${free} ${free === 1 ? 'is' : 'are'} free, ${m.leaveUsed ? `${c} used earned leave` : `${c} ${c === 1 ? `costs ${cost} a day` : `cost ${cost} a day each`}`}.`)
  }
  if (m.absent) reasons.push(`Absent ${m.absent} day${m.absent > 1 ? 's' : ''}.`)
  if (m.incentive) reasons.push(`Incentive of ${rupees(m.incentive)}.`)
  if (m.arrears) reasons.push(`Arrears of ${rupees(m.arrears)}.`)
  if (m.reimbursement) reasons.push(`Reimbursement of ${rupees(m.reimbursement)}.`)
  if (m.recovery && m.deductionShare <= 0.5) reasons.push(`Advance recovery of ${rupees(m.recovery)}.`)
  return { person: p, pay: m, last, diff: last ? m.net - last.net : null, reasons, problems }
}

// ---- This month

export const importAttendance = () => change((s) => void (s.imported = true))

export const answer = (id: string, option: number) =>
  change((s) => {
    const p = PROBLEMS.find((x) => x.id === id)!
    const row = s.attendance[p.person]!
    s.answers[id] = option
    const status = p.options[option]!.status
    if (p.day) row[p.day - 1] = status
    else row.forEach((d, i) => d === 'Q' && (row[i] = status))
  })
export const undoAnswer = (id: string) =>
  change((s) => {
    const p = PROBLEMS.find((x) => x.id === id)!
    delete s.answers[id]
    if (p.day) s.attendance[p.person]![p.day - 1] = 'Q'
    else s.attendance[p.person] = seedAttendance()[p.person]!
  })
export const correctDay = (id: string, day: number, status: DayStatus, why: string) =>
  change((s) => {
    s.attendance[id]![day - 1] = status
    s.corrections[`${id}-${day}`] = why
  })
export const lockAttendance = () => change((s) => { s.attendanceLocked = true; s.unlockReason = '' })
export const unlockAttendance = (why: string) => change((s) => { s.attendanceLocked = false; s.unlockReason = why })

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
    const results = Object.fromEntries(onPayroll(s).map((p) => [p.id, salary(s, p)]))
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
export const addPayment = (p: Omit<OtherPayment, 'id'>) => change((s) => void s.otherPayments.push({ ...p, id: s.nextId++ }))

// ---- Leave

export const approve = (id: number) => change((s) => applyApproval(s, s.requests.find((r) => r.id === id)!))

function applyApproval(s: State, r: LeaveRequest) {
  const branch = branchOf(s, person(s, r.person))
  const left = balance(s, r.person, r.type)
  r.state = 'approved'
  r.used = r.type === 'UL' ? 0 : Math.min(leaveSize(r, branch), Math.max(0, left))
  if (r.used) s.balances[r.person]![r.type] = left - r.used
  const inPeriod = workingDays(r, branch).filter((d) => d.startsWith(PERIOD.key)).map(dayOf)
  if (inPeriod.length) {
    if (s.attendanceLocked) r.note = `${PERIOD.name} attendance is locked, so this moves to ${PERIOD.next}’s pay.`
    else {
      const row = s.attendance[r.person]!
      r.before = inPeriod.map((day) => ({ day, status: row[day - 1]! }))
      inPeriod.forEach((day) => (row[day - 1] = 'L'))
    }
  }
}
export const reject = (id: number, remark: string) =>
  change((s) => void Object.assign(s.requests.find((r) => r.id === id)!, { state: 'rejected', remark }))
export const cancelLeave = (id: number) =>
  change((s) => {
    const r = s.requests.find((x) => x.id === id)!
    r.state = 'cancelled'
    if (r.used) s.balances[r.person]![r.type] = balance(s, r.person, r.type) + r.used
    if (r.before && !s.attendanceLocked) r.before.forEach((b) => (s.attendance[r.person]![b.day - 1] = b.status))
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

const DETAIL_NAMES: Record<keyof Details, string> = { mobile: 'mobile', email: 'email', pan: 'PAN', aadhaar: 'Aadhaar', account: 'bank account', ifsc: 'IFSC code' }
export const saveDetails = (id: string, d: Details) =>
  change((s) => {
    const p = person(s, id)
    const same = (a: string, b: string) => a.replace(/\s/g, '') === b.replace(/\s/g, '')
    const changed = (Object.keys(DETAIL_NAMES) as (keyof Details)[]).filter((k) => !same(p.details[k], d[k]))
    if (changed.includes('account') || changed.includes('ifsc')) delete s.files.bank
    p.details = d
    if (changed.length) log(s, id, 'Corrected ' + changed.map((k) => DETAIL_NAMES[k]).join(', '), 'Details only. Pay not changed.')
  })

export type Change =
  | { kind: 'raise'; pay: number }
  | { kind: 'promotion'; role: string; pay?: number }
  | { kind: 'confirmation' }
  | { kind: 'transfer'; branch: string }
  | { kind: 'exit' }

/** The only way to change pay, job, branch or status. Each one stays in the history. */
export const recordChange = (id: string, c: Change, date: string, remark: string) =>
  change((s) => {
    const p = person(s, id)
    let title = { raise: 'Raise', promotion: 'Promotion', confirmation: 'Confirmed', transfer: 'Transfer', exit: 'Exit' }[c.kind]
    const pay = 'pay' in c ? c.pay : undefined
    if (c.kind === 'promotion') { p.role = c.role; title += ' to ' + c.role }
    if (c.kind === 'transfer') { p.branch = c.branch; title += ' to ' + c.branch }
    if (c.kind === 'exit') p.lastDay = date
    if (pay) {
      title += `${c.kind === 'promotion' ? ', pay' : ''} from ${rupees(currentPay(p))} to ${rupees(pay)}`
      const insidePeriod = date.startsWith(PERIOD.key) && dayOf(date) > 1
      if (date > TODAY) p.payLater = { pay, from: date }
      else if (insidePeriod && !s.locked && !p.isNew && !p.raise && !p.joinedOn) p.raise = { to: pay, fromDay: dayOf(date) }
      else {
        p.payNow = pay
        if (date < TODAY) title += `, difference paid in ${PERIOD.next}`
      }
    }
    log(s, id, title, `${c.kind === 'exit' ? 'Last day' : 'From'} ${dayMonth(date)}. ${remark}`)
  })
export const giveAdvance = (id: string, amount: number, monthly: number) =>
  change((s) => {
    const p = person(s, id)
    p.advance = { owed: (p.advance?.owed ?? 0) + amount, monthly }
    log(s, id, `Advance of ${rupees(amount)}`, `${rupees(monthly)} back each month from ${PERIOD.next}.`)
  })

const PASSWORDS = ['river-lamp-42', 'mango-kite-17', 'cedar-bell-63', 'lotus-drum-28']
let nextPassword = 0
export const firstPassword = () => PASSWORDS[nextPassword++ % PASSWORDS.length]!
export const resetLogin = (id: string) => change((s) => log(s, id, 'Login reset', 'New first password given.'))

export type NewPerson = { name: string; role: string; pay: number; since: string; mobile: string; pan: string; aadhaar: string }
export const addPeople = (list: NewPerson[], from: string) => {
  const ids: string[] = []
  change((s) => {
    for (const n of list) {
      const id = 'EMP' + String(s.people.length + 1).padStart(3, '0')
      ids.push(id)
      s.people.push({
        id, name: n.name, role: n.role, pay: n.pay, since: n.since, isNew: true, branch: s.branches[0]!.name,
        details: { mobile: n.mobile, email: '', pan: n.pan, aadhaar: n.aadhaar, account: '', ifsc: '' },
      })
      s.balances[id] = {}
      log(s, id, `Joined at ${rupees(n.pay)} a month`, from)
    }
  })
  return ids
}

// ---- Setup

export const update = change
export const saveRule = (k: RuleKind, rate: number, limit: number, from: string) =>
  change((s) => {
    if (from > PERIOD.key + '-01') return void (s.plannedRules[k] = { rate, limit, from })
    delete s.plannedRules[k]
    if (k === 'pf') Object.assign(s.rules, { pfRate: rate, pfCap: limit })
    if (k === 'esi') Object.assign(s.rules, { esiRate: rate, esiLimit: limit })
    if (k === 'pt') s.rules.professionalTax = rate
  })
export const reset = () => useStore.setState((s) => ({ ...seed(), viewer: s.viewer }))

export const requestLine = (s: State, r: LeaveRequest) => `${leaveName(s, r.type)}, ${spanText(r.from, r.to)}`
