import { beforeEach, expect, it } from 'vitest'
import { DECEMBER_REQUEST, PERIOD, TODAY } from '@/data/seed'
import { attendanceRows, peopleRows, salaryRows, slipFacts } from '@/lib/files'
import { addMonths, monthDays } from '@/lib/dates'
import * as store from './store'

const now = () => store.useStore.getState()
const person = (name: string) => now().people.find((p) => p.name.startsWith(name))!
const DAYS = monthDays(PERIOD.key)
const sheet = (name: string) => store.row(now(), person(name), DAYS)
const fill = () => DAYS.forEach(store.markAllPresent)
const settle = () => { fill(); store.approve(DECEMBER_REQUEST) }
beforeEach(() => store.useStore.setState(store.useStore.getInitialState(), true))

it('can’t lock attendance while a box is empty or a leave request waits', () => {
  expect(store.blanks(now())).toBeGreaterThan(0)
  store.lockAttendance()
  expect(now().attendanceLocked).toBe(false)
  fill()
  expect(store.blanks(now())).toBe(0)
  store.lockAttendance()
  expect(now().attendanceLocked).toBe(false)
  store.approve(DECEMBER_REQUEST)
  store.lockAttendance()
  expect(now().attendanceLocked).toBe(true)
})

it('can’t lock payroll before attendance', () => {
  store.lockPayroll()
  expect(now().locked).toBeNull()
})

it('marks only empty boxes as present, and never an off day, leave or the future', () => {
  store.markAllPresent('2026-12-31')
  expect(sheet('Ravi')[30]).toBe('P')
  expect(sheet('Tanvi')[30]).toBe('L')
  store.markAllPresent('2026-12-27')
  expect(sheet('Ravi')[26]).toBe('WO')
  store.markAllPresent('2026-12-10')
  expect(sheet('Kavita')[9]).toBe('A')
  store.markAllPresent('2027-01-05')
  expect(store.markOf(now(), person('Ravi').id, '2027-01-05')).toBeUndefined()
})

it('changes today’s marks freely, but asks why for older ones and keeps the old value', () => {
  const id = person('Ravi').id
  store.markDay(id, '2026-12-31', 'P')
  store.markDay(id, '2026-12-31', 'HD')
  expect(sheet('Ravi')[30]).toBe('HD')
  expect(store.markOf(now(), id, '2026-12-31')!.changes).toBeUndefined()
  store.markDay(id, '2026-12-01', 'A')
  expect(sheet('Ravi')[0]).toBe('P')
  store.markDay(id, '2026-12-01', 'A', 'Never came')
  expect(sheet('Ravi')[0]).toBe('A')
  expect(store.markOf(now(), id, '2026-12-01')!.changes).toEqual([{ from: 'P', why: 'Never came', when: TODAY, by: 'Aarti Joshi' }])
})

it('turns an absence into leave when the request is approved, and back when cancelled', () => {
  const id = person('Harish').id
  const before = store.balance(now(), id, 'SL')
  store.approve(DECEMBER_REQUEST)
  expect(sheet('Harish')[29]).toBe('L')
  expect(store.balance(now(), id, 'SL')).toBe(before - 1)
  store.cancelLeave(DECEMBER_REQUEST)
  expect(sheet('Harish')[29]).toBe('A')
  expect(store.balance(now(), id, 'SL')).toBe(before)
})

it('cuts pay for unpaid leave, and for the days a balance didn’t cover', () => {
  const neha = person('Neha')
  store.requestLeave({ person: neha.id, type: 'UL', from: '2026-12-14', to: '2026-12-15', reason: 'Test' }, true)
  expect(store.salary(now(), neha).paidDays).toBe(29)
  store.setBalance(neha.id, 'CL', 0.5, 'Test')
  store.requestLeave({ person: neha.id, type: 'CL', from: '2026-12-17', to: '2026-12-18', reason: 'Test' }, true)
  expect(sheet('Neha').slice(16, 18)).toEqual(['UH', 'UL'])
  expect(store.salary(now(), neha).paidDays).toBe(27.5)
})

it('leaves locked attendance alone when leave is approved late, until it is unlocked', () => {
  settle()
  store.lockAttendance()
  const id = store.requestLeave({ person: person('Ravi').id, type: 'CL', from: '2026-12-31', to: '2026-12-31', reason: 'Late' }, true)
  expect(sheet('Ravi')[30]).toBe('P')
  expect(now().requests.find((r) => r.id === id)!.note).toMatch(/January/)
  store.unlockAttendance('Late leave')
  expect(sheet('Ravi')[30]).toBe('L')
})

it('keeps every figure as it was once payroll is locked', () => {
  settle()
  store.lockAttendance()
  store.lockPayroll()
  const net = store.total(now())
  store.update((s) => { s.rules.pfRate = 20; s.structure.basic = 80 })
  store.recordChange(person('Neha').id, { kind: 'raise', pay: 90000 }, '2026-12-16', 'Test')
  expect(store.total(now())).toBe(net)
})

it('asks for a new bank file after a hold or a new account', () => {
  settle()
  store.lockAttendance()
  store.lockPayroll()
  store.markDownloaded('bank')
  store.toggleHold(person('Neha').id)
  expect(now().files.bank).toBeUndefined()
  store.markDownloaded('bank')
  const sana = person('Sana')
  store.saveDetails(sana.id, { ...sana.details, account: '501000129999', ifsc: 'HDFC0001234' })
  expect(now().files.bank).toBeUndefined()
  expect(store.isHeld(now(), person('Sana'))).toBe(false)
})

it('takes back a resignation, and keeps both in the history', () => {
  const id = person('Farah').id
  store.recordChange(id, { kind: 'withdraw' }, TODAY, 'Staying after all')
  expect(person('Farah').lastDay).toBeUndefined()
  const titles = now().history.filter((h) => h.person === id).map((h) => h.title)
  expect(titles[0]).toMatch(/^Resignation withdrawn/)
  expect(titles).toContain('Resignation or exit')
})

it('refuses to take back a resignation after final pay or the last day', () => {
  const id = person('Farah').id
  store.addPayment({ person: id, amount: 1, why: 'Final pay', final: true })
  store.recordChange(id, { kind: 'withdraw' }, TODAY, 'Too late')
  expect(person('Farah').lastDay).toBe('2027-01-04')
  store.update((s) => { s.otherPayments = []; s.people.find((p) => p.id === id)!.lastDay = '2026-12-31' })
  expect(store.canWithdraw(now(), person('Farah'))).toBe(false)
})

it('pays someone who left in the month only up to their last day', () => {
  store.recordChange(person('Neha').id, { kind: 'withdraw' }, TODAY, 'Nothing to withdraw')
  store.update((s) => { s.people.find((p) => p.name.startsWith('Neha'))!.lastDay = '2026-12-10' })
  expect(store.salary(now(), person('Neha')).paidDays).toBe(10)
})

it('starts a new company empty, and pays a person added to it', () => {
  store.createCompany({ name: 'Test Co', hr: 'Meera Kulkarni', mobile: '9876543210', city: 'Delhi', state: 'Delhi', weeklyOff: ['Sun'], departments: ['Sales'], designations: ['Manager'] })
  expect(now().people).toEqual([])
  expect(store.canLock(now())).toBe(false)
  store.addPeople([{ name: 'Meera Kulkarni', role: 'Manager', department: 'Sales', pay: 31000, since: '2024-01-01', dob: '1995-01-01', mobile: '9876543210', pan: 'ABCPE1234F', aadhaar: '999941057058' }], 'Test')
  expect(now().hr.id).toBe('EMP001')
  fill()
  store.lockAttendance()
  const pay = store.salary(now(), now().people[0]!)
  expect([pay.paidDays, pay.earned, pay.professionalTax]).toEqual([31, 31000, 0])
  expect(store.lastSalary(now().people[0]!)).toBeNull()
})

it('exports full rows, with ID and bank numbers cut to the last four digits', () => {
  const s = now()
  const text = JSON.stringify(peopleRows(s, s.people))
  for (const p of s.people) for (const k of ['pan', 'aadhaar', 'account'] as const) if (p.details[k]) expect(text).not.toContain(p.details[k])
  for (const rows of [peopleRows(s, s.people), attendanceRows(s, s.people, DAYS), salaryRows(s.people.map((p) => [p, store.salary(s, p)]))]) expect(new Set(rows.map((r) => r.length)).size).toBe(1)
})

it('keeps a rule with a later start date for later', () => {
  store.saveRule('pf', 10, 30000, '2027-01-01')
  expect(now().rules.pfRate).toBe(12)
  store.saveRule('pf', 10, 30000, '2026-12-01')
  expect(now().rules.pfRate).toBe(10)
})

it('finds leave that is already on the same days', () => {
  expect(store.clashes(now(), { person: person('Karan').id, from: '2027-01-13', to: '2027-01-14' })).toBe(true)
  expect(store.clashes(now(), { person: person('Karan').id, from: '2027-01-14', to: '2027-01-15' })).toBe(false)
})

const terms = { role: 'Technician', department: 'Operations', branch: 'Main office', since: '2027-01-04', pay: 24000 }
it('brings a new person in only after HR approves, with the details they typed', () => {
  const before = now().people.length
  const isha = now().joiners[0]!
  store.sendJoin({ ...isha, name: 'Dev Patil', details: { ...isha.details, mobile: '9820030002', pan: 'DEVPP4414L', aadhaar: '999990501894', account: '501000124002' } })
  expect(store.joiner(now())!.name).toBe('Dev Patil')
  expect(now().people.length).toBe(before)
  const id = store.approveJoiner(now().me, terms)
  expect(store.employee(now())).toMatchObject({ id, name: 'Dev Patil', role: 'Technician', pay: 24000, details: { account: '501000124002' } })
  expect(store.joinersForHr(now()).map((j) => j.name)).toEqual(['Isha Kapoor'])
})

it('sends details back for a fix, and won’t approve them until they come again', () => {
  const j = now().joiners[0]!
  store.sendBack(j.id, 'Check your PAN')
  expect(store.approveJoiner(j.id, terms)).toBe('')
  store.sendJoin({ ...j }, j.id)
  expect(now().joiners).toHaveLength(1)
  expect(now().joiners[0]!.note).toBeUndefined()
  expect(store.approveJoiner(j.id, terms)).toMatch(/^EMP/)
})

it('won’t approve someone whose PAN was given to another person meanwhile', () => {
  const j = now().joiners[0]!
  store.update((s) => { s.people[3]!.details.pan = j.details.pan })
  expect(store.joinProblem(now(), j, j.since)).toMatch(/Arjun/)
  expect(store.approveJoiner(j.id, terms)).toBe('')
})

it('makes a different code each time', () => {
  const old = now().joinCode
  store.newCode()
  expect(now().joinCode).toMatch(/^KW\d{4}$/)
  expect(now().joinCode).not.toBe(old)
  expect(store.makeCode('अ')).toMatch(/^XX\d{4}$/)
})

it('lets an employee change contact details and fill gaps, but not their PAN or a saved account', () => {
  const p = store.employee(now())!
  store.saveMine(p.id, { ...p.details, mobile: '9820099999', pan: 'AAAPA1111A', account: '999999999' })
  expect(person('Priya').details).toEqual({ ...p.details, mobile: '9820099999' })
  const sana = person('Sana')
  store.saveMine(sana.id, { ...sana.details, account: '501000129999', ifsc: 'HDFC0001234' })
  expect(person('Sana').details.account).toBe('501000129999')
})

it('keeps what people tried out before joining existed', () => {
  const { joiners: _j, joinCode: _c, me: _m, ...old } = now()
  expect(store.migrate({ ...old, company: { ...old.company, name: 'Mine' } }, 2)).toMatchObject({ company: { name: 'Mine' }, joinCode: 'KW3321' })
  expect(store.migrate({ ...old, sample: false, company: { ...old.company, name: 'Mine' } }, 2)).toMatchObject({ joiners: [], joinCode: expect.stringMatching(/^MI\d{4}$/) })
})

it('writes a login reset into the history', () => {
  store.resetLogin('EMP001')
  expect(now().history.some((h) => h.person === 'EMP001' && h.title === 'Login reset')).toBe(true)
})

it('keeps saved work from the version before working hours and pay day', () => {
  const { hours: _h, payDay: _p, ...old } = now()
  const { address: _a, pan: _n, tan: _t, pfCode: _f, esiCode: _e, ...company } = old.company
  expect(store.migrate({ ...old, me: 'EMP002', company: { ...company, name: 'Mine' } }, 3)).toMatchObject({ me: 'EMP002', company: { name: 'Mine', pan: '' }, hours: { start: '09:30' }, payDay: 7 })
})

it('calls someone late only after the minutes allowed', () => {
  expect(store.isLate(now(), 'P', '09:40')).toBe(false)
  expect(store.isLate(now(), 'P', '09:41')).toBe(true)
  expect(store.isLate(now(), 'WH', '11:00')).toBe(false)
  expect(store.isLate(now(), 'P')).toBe(false)
})

it('carries raises, advances and planned rates into the next month', () => {
  store.recordChange('EMP001', { kind: 'raise', pay: 36000 }, '2027-01-11', 'Good work')
  store.saveRule('pt', 150, 0, '2027-01-01')
  const n = store.nextMonth(now()), of = (id: string) => n.people.find((p) => p.id === id)!
  expect(n.month).toBe('2027-01')
  expect(of('EMP001')).toMatchObject({ pay: 32000, raise: { to: 36000, fromDay: 11 } })
  const vikram = n.people.find((p) => p.name === 'Vikram Singh')!
  expect(vikram.pay).toBe(48000)
  expect(vikram.raise).toBeUndefined()
  expect(n.rules.professionalTax).toBe(150)
  expect(n.extras.every((e) => e.type !== 'Advance recovery' || e.amount <= e.owed!)).toBe(true)
  // Income tax repeats, as Extras says.
  expect(n.extras.filter((e) => e.type === 'TDS').map((e) => e.amount)).toEqual([4200, 2600])
  // Opening the month twice changes nothing more.
  expect(store.nextMonth({ ...now(), people: n.people }).people.find((p) => p.name === 'Vikram Singh')!.pay).toBe(48000)
})

it('keeps targets by month and adds up only that month’s sales', () => {
  store.setTargets('2027-01', { EMP011: 600000, EMP002: 0 })
  expect(now().targets['2027-01']).toMatchObject({ EMP011: 600000 })
  expect(now().targets['2027-01']).not.toHaveProperty('EMP002')
  expect(now().targets['2026-12']!.EMP002).toBe(450000)
  store.addSale({ person: 'EMP011', day: '2027-01-01', amount: 50000, customer: 'Asha Traders', note: '' })
  expect(store.soldBy(now(), '2027-01', 'EMP011')).toBe(50000)
  expect(store.soldBy(now(), '2026-12', 'EMP011')).toBe(96000 + 210000 + 228000)
  store.removeSale(now().sales[0]!.id)
  expect(store.soldBy(now(), '2027-01')).toBe(0)
})

it('finds the Sales team by department name', () => {
  expect(['Sales', 'Sales and Marketing', 'Field sales'].every(store.sells)).toBe(true)
  expect(['Wholesalers', 'Support', 'Salesforce'].some(store.sells)).toBe(false)
  expect(store.sellers(now())).toHaveLength(5)
})

it('asks for agreement once and writes documents into the history', () => {
  expect(store.toAgree(now(), 'EMP017').map((d) => d.title)).toEqual(['Laptop agreement'])
  store.agreeTo(4)
  expect(store.toAgree(now(), 'EMP017')).toEqual([])
  store.addDocument({ person: 'EMP017', title: 'New contract', file: 'c.pdf', size: 9, path: 'x', ask: true })
  expect(now().history[0]).toMatchObject({ person: 'EMP017', title: 'Document added', remark: 'New contract' })
  store.removeDocument(now().documents[0]!.id)
  expect(now().history[0]!.title).toBe('Document removed')
})

it('gives an older saved sample its sales, and an older test company none', () => {
  const { sales: _s, targets: _t, documents: _d, ...old } = now()
  expect(store.migrate(old, 4).sales.length).toBeGreaterThan(0)
  expect(store.migrate({ ...old, sample: false }, 4)).toMatchObject({ sales: [], targets: {}, documents: [] })
})

const lockAll = () => { settle(); store.lockAttendance(); store.lockPayroll() }
const extra = (name: string, type: string) => store.nextMonth(now()).extras.find((e) => e.person === person(name).id && e.type === type)?.amount

it('pays a raise dated back into a locked month as arrears', () => {
  lockAll()
  expect(extra('Neha', 'Arrears')).toBeUndefined()
  // 16 of 31 days at 3,100 more
  store.recordChange(person('Neha').id, { kind: 'raise', pay: 37100 }, '2026-12-16', 'Test')
  expect(extra('Neha', 'Arrears')).toBe(1600)
  // A rule that changed since then is not a difference in pay.
  store.update((s) => { s.rules.freeHalfDays = 0 })
  expect(extra('Ravi', 'Arrears')).toBeUndefined()
  expect(extra('Ravi', 'Overpaid earlier')).toBeUndefined()
})

it('starts a raise on its own day when it is written down before the next month opens', () => {
  lockAll()
  store.recordChange(person('Neha').id, { kind: 'raise', pay: 40000 }, '2027-01-01', 'Test')
  expect(store.nextMonth(now()).people.find((p) => p.name === 'Neha Gupta')!.pay).toBe(40000)
  store.update((s) => { s.people.find((p) => p.name === 'Neha Gupta')!.payFrom = '2027-01-05' })
  expect(store.nextMonth(now()).people.find((p) => p.name === 'Neha Gupta')).toMatchObject({ pay: 34000, raise: { to: 40000, fromDay: 5 } })
  expect(extra('Neha', 'Arrears')).toBeUndefined()
})

it('moves late leave into the next month’s pay, both ways', () => {
  lockAll()
  store.requestLeave({ person: person('Neha').id, type: 'UL', from: '2026-12-14', to: '2026-12-14', reason: 'Test' }, true)
  expect(extra('Neha', 'Overpaid earlier')).toBe(Math.round(34000 / 31))
  store.requestLeave({ person: person('Kavita').id, type: 'CL', from: '2026-12-10', to: '2026-12-10', reason: 'Test' }, true)
  expect(extra('Kavita', 'Arrears')).toBe(Math.round(27000 / 31))
})

it('gives a leaver normal deductions and never pays them twice', () => {
  lockAll()
  const farah = person('Farah')
  const { slip } = store.finalPay(now(), farah)
  expect(slip).toMatchObject({ daysInMonth: 31, paidDays: 4, earned: 3097, pf: 186, professionalTax: 200 })
  store.addPayment({ person: farah.id, amount: slip.net, why: 'Final pay', final: true, month: '2026-12', slip })
  store.update((s) => { s.locked = null })
  expect(store.salary(now(), farah)).toEqual(slip)
  expect(store.toPay(now())).not.toContain(farah)
  expect(store.isHeld(now(), farah)).toBe(false)
})

it('keeps a salary on hold payable after the month closes, and only once', () => {
  lockAll()
  const first = store.nextMonth(now()).otherPayments
  expect(first).toMatchObject([{ person: person('Sana').id, why: 'December 2026 salary, was on hold' }])
  expect(store.nextMonth({ ...now(), otherPayments: first }).otherPayments).toHaveLength(1)
})

it('doesn’t lock payroll while someone’s pay is below zero', () => {
  settle()
  store.lockAttendance()
  store.saveExtra({ person: person('Ravi').id, type: 'TDS', amount: 90000 })
  store.lockPayroll()
  expect(now().locked).toBeNull()
})

it('keeps a locked payslip as it was when the person changes job', () => {
  lockAll()
  const neha = person('Neha')
  store.recordChange(neha.id, { kind: 'promotion', role: 'Design lead' }, TODAY, 'Test')
  expect(Object.fromEntries(slipFacts(person('Neha'), now().locked![neha.id]!, 'December 2026'))).toMatchObject({ Designation: 'Designer', 'Pay period': '1 to 31 December 2026', PAN: expect.stringMatching(/^XXXX .{4}$/) })
})

it('puts everyone in the chart once, and won’t let two people be above each other', () => {
  const names = (b: store.Branching): string[] => [b.person.name, ...b.team.flatMap(names)]
  const { tops, loose } = store.chart(now())
  expect([...tops.flatMap(names), ...loose.map((p) => p.name)].sort()).toEqual(now().people.map((p) => p.name).sort())
  expect(loose.map((p) => p.name)).toEqual(['Suresh Pawar'])
  const [anita, ravi, harish, suresh] = ['Anita', 'Ravi', 'Harish', 'Suresh'].map((n) => person(n).id) as [string, string, string, string]
  expect(store.setLine(anita, harish, store.teamOf(now(), anita).map((p) => p.id))).toMatch(/above and below/)
  expect(person('Anita').reportsTo).toBeUndefined()
  expect(store.setLine(ravi, anita, [harish, suresh])).toBe('')
  expect(store.teamOf(now(), ravi).map((p) => p.id).sort()).toEqual([harish, suresh].sort())
  expect(person('Imran').reportsTo).toBeUndefined()
  expect(now().history.find((h) => h.person === suresh)!.title).toBe('Reports to Ravi Kumar')
  // Nothing changed for Harish, so nothing is written down.
  expect(now().history.find((h) => h.person === harish)!.title).not.toMatch(/Reports/)
})

it('shows a team again when its manager has left', () => {
  store.update((s) => { s.people.find((p) => p.name.startsWith('Vikram'))!.lastDay = '2026-12-31' })
  expect(store.managerOf(now(), person('Priya'))).toBeUndefined()
  expect(store.chart(now()).loose.map((p) => p.name)).toContain('Priya Nair')
})

it('knows who is confirmed, on probation or due', () => {
  const at = (name: string) => store.standing(now(), person(name))
  expect(at('Priya')).toEqual({ state: 'confirmed', date: '2021-09-15' })
  expect(at('Sana')).toEqual({ state: 'probation', date: '2027-05-02' })
  expect(at('Bhavna')).toEqual({ state: 'due', date: '2024-07-08' })
  store.recordChange(person('Bhavna').id, { kind: 'probation' }, '2027-02-01', 'Needs more time')
  expect(at('Bhavna')).toEqual({ state: 'probation', date: '2027-02-01' })
  store.recordChange(person('Bhavna').id, { kind: 'confirmation' }, TODAY, 'Doing well')
  expect(at('Bhavna')).toEqual({ state: 'confirmed', date: TODAY })
  store.update((s) => { s.probation = 0 })
  expect(at('Sana')).toEqual({ state: 'confirmed', date: '2026-11-02' })
})

it('counts probation in whole months, up to the end of a short month', () => {
  expect(addMonths('2026-08-31', 6)).toBe('2027-02-28')
  expect(addMonths('2026-11-02', 3)).toBe('2027-02-02')
})
