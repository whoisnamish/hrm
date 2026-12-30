/** A made-up company. No real person, number or bank account appears here. */
import { isOff, addDays } from '@/lib/dates'
import type { Branch, DayStatus, Extra, HistoryEntry, LeaveRequest, LeaveType, PayRules, Person, SalaryStructure } from '@/types'

/** The month being paid, and the day the sample is set on. */
export const PERIOD = { key: '2026-12', name: 'December', label: 'December 2026', previous: 'November', next: 'January', days: 31 }
export const TODAY = '2027-01-01'
export const HR_ID = 'EMP001'
export const HR_NAME = 'Aarti Joshi'
export const OWNER_NAME = 'Nikhil Rao'
export const EMPLOYEE_ID = 'EMP017'

/** Sample rates. An accountant has to confirm these before real use. */
export const DEFAULT_RULES: PayRules = {
  pfRate: 12, pfCap: 25000, esiRate: 0.75, esiLimit: 21000, professionalTax: 200,
  freeHalfDays: 3, halfDayCost: 0.5, halfDayFrom: 'pay',
}
export const DEFAULT_STRUCTURE: SalaryStructure = { basic: 50, hra: 20 }

const PEOPLE: [string, string, number, string][] = [
  ['Aarti Joshi', 'HR manager', 32000, '2021-06-14'], ['Aditya Rao', 'Sales', 28000, '2023-02-01'],
  ['Anita Desai', 'Operations head', 68000, '2019-04-01'], ['Arjun Mehta', 'Design', 36000, '2022-08-16'],
  ['Bhavna Patil', 'Front desk', 18500, '2024-01-08'], ['Deepak Verma', 'Sales head', 56000, '2020-01-06'],
  ['Farah Khan', 'Support', 24000, '2023-07-03'], ['Harish Iyer', 'Technician', 22000, '2022-11-01'],
  ['Imran Sheikh', 'Technician', 19000, '2024-05-06'], ['Jyoti Kulkarni', 'Support', 23500, '2023-09-11'],
  ['Karan Malhotra', 'Sales', 29000, '2022-03-01'], ['Kavita Reddy', 'Accounts', 27000, '2021-10-04'],
  ['Lakshmi Menon', 'Stores', 20500, '2020-09-01'], ['Manoj Yadav', 'Driver', 17500, '2021-12-01'],
  ['Neha Gupta', 'Design', 34000, '2023-01-16'], ['Pooja Sharma', 'Support', 24500, '2022-06-20'],
  ['Priya Nair', 'Quality', 31000, '2021-03-15'], ['Rahul Bose', 'Technician', 22500, '2024-02-19'],
  ['Ravi Kumar', 'Technician', 30000, '2019-11-04'], ['Rohan Deshmukh', 'Technician', 21500, '2026-12-05'],
  ['Sana Shaikh', 'Sales', 26000, '2026-11-02'], ['Suresh Pawar', 'Helper', 16500, '2020-07-01'],
  ['Tanvi Shah', 'Marketing', 33000, '2023-04-10'], ['Vikram Singh', 'Quality', 40000, '2021-01-18'],
]

export const seedBranches = (): Branch[] => [
  {
    name: 'Main office', city: 'Pune', state: 'Maharashtra', weeklyOff: ['Sun'],
    holidays: [
      { date: '2026-12-25', name: 'Christmas' }, { date: '2027-01-26', name: 'Republic Day' },
      { date: '2027-05-01', name: 'Maharashtra Day' }, { date: '2027-08-15', name: 'Independence Day' },
      { date: '2027-10-02', name: 'Gandhi Jayanti' }, { date: '2027-12-25', name: 'Christmas' },
    ],
  },
]

export const seedPeople = (): Person[] =>
  PEOPLE.map(([name, role, pay, since], i) => {
    const n = i + 1
    const p: Person = {
      id: 'EMP' + String(n).padStart(3, '0'), name, role, pay, since, branch: 'Main office', appraisalDue: n % 8 === 0,
      details: {
        mobile: '98200 10' + String(n).padStart(3, '0'),
        email: name.split(' ')[0]!.toLowerCase() + '@example.com',
        pan: 'ABCP' + name.split(' ')[1]![0] + (1000 + n) + 'K',
        aadhaar: '4321 8765 ' + (2000 + n),
        account: '5010 0012 ' + (3000 + n),
        ifsc: 'HDFC0001234',
      },
    }
    if (name === 'Rohan Deshmukh') p.joinedOn = 5
    if (name === 'Vikram Singh') p.raise = { to: 48000, fromDay: 16 }
    if (name === 'Farah Khan') p.lastDay = '2027-01-04'
    if (name === 'Sana Shaikh') Object.assign(p.details, { account: '', ifsc: '' })
    if (name === 'Imran Sheikh') p.advance = { owed: 20000, monthly: 8500 }
    if (name === 'Lakshmi Menon') p.advance = { owed: 6000, monthly: 2000 }
    return p
  })

const idOf = (firstName: string) =>
  'EMP' + String(PEOPLE.findIndex(([n]) => n.startsWith(firstName)) + 1).padStart(3, '0')

export const seedAttendance = (): Record<string, DayStatus[]> => {
  const branch = seedBranches()[0]!
  const sheet: Record<string, DayStatus[]> = {}
  for (const p of seedPeople())
    sheet[p.id] = Array.from({ length: PERIOD.days }, (_, i): DayStatus => {
      const date = addDays(PERIOD.key + '-01', i)
      if (p.joinedOn && i + 1 < p.joinedOn) return 'X'
      if (branch.holidays.some((h) => h.date === date)) return 'H'
      if (isOff(date, branch)) return 'WO'
      return p.joinedOn ? 'Q' : 'P'
    })
  const mark = (name: string, s: DayStatus, ...days: number[]) => days.forEach((d) => (sheet[idOf(name)]![d - 1] = s))
  mark('Ravi', 'HD', 2, 8, 15, 22, 29)
  mark('Bhavna', 'HD', 12)
  mark('Harish', 'HD', 19)
  mark('Pooja', 'HD', 5)
  mark('Kavita', 'A', 10)
  mark('Harish', 'A', 30)
  mark('Arjun', 'Q', 16)
  mark('Arjun', 'L', 17, 18)
  mark('Priya', 'Q', 9)
  mark('Sana', 'Q', 22)
  mark('Tanvi', 'L', 30, 31)
  mark('Deepak', 'L', 23, 24, 26)
  mark('Jyoti', 'L', 24, 26)
  mark('Manoj', 'L', 28, 29)
  mark('Neha', 'WH', 7, 8, 21, 23)
  mark('Aditya', 'WH', 11, 14)
  mark('Tanvi', 'WH', 3, 11, 18, 24)
  mark('Kavita', 'WH', 24, 31)
  mark('Karan', 'OD', 3, 4, 15, 16, 17)
  mark('Deepak', 'OD', 9, 10, 16)
  mark('Rahul', 'OD', 1, 2, 17, 28)
  mark('Suresh', 'OD', 28)
  return sheet
}

/** Things the reader file couldn't settle on its own. */
export interface Problem {
  id: string
  title: string
  detail: string
  person: string
  /** Missing when the answer covers every unanswered day. */
  day?: number
  options: { label: string; status: DayStatus }[]
}
export const PROBLEMS: Problem[] = [
  { id: 'unknown', person: idOf('Rohan'), title: 'The reader has an unknown ID, 0117', detail: '22 days of punches from 5 December. Rohan Deshmukh joined that day.', options: [{ label: 'It’s Rohan', status: 'P' }, { label: 'Ignore this ID', status: 'A' }] },
  { id: 'nopunch', person: idOf('Priya'), day: 9, title: 'Priya Nair didn’t punch out on 9 December', detail: 'Punched in at 9:04 am.', options: [{ label: 'Present', status: 'P' }, { label: 'Half-day', status: 'HD' }, { label: 'Absent', status: 'A' }] },
  { id: 'clash', person: idOf('Arjun'), day: 16, title: 'Arjun Mehta was on leave but punched in on 16 December', detail: 'Leave was approved for 16 to 18 December.', options: [{ label: 'Keep the leave', status: 'L' }, { label: 'Present', status: 'P' }] },
  { id: 'missing', person: idOf('Sana'), day: 22, title: 'Nothing recorded for Sana Shaikh on 22 December', detail: 'No punches and no leave request.', options: [{ label: 'Work from home', status: 'WH' }, { label: 'On duty', status: 'OD' }, { label: 'Absent', status: 'A' }] },
]

export const seedExtras = (): Extra[] => [
  { id: 1, person: idOf('Anita'), type: 'TDS', amount: 4200 },
  { id: 2, person: idOf('Deepak'), type: 'TDS', amount: 2600 },
  { id: 3, person: idOf('Imran'), type: 'Advance recovery', amount: 8500, owed: 20000 },
  { id: 4, person: idOf('Lakshmi'), type: 'Advance recovery', amount: 2000, owed: 6000 },
]

export const seedLeaveTypes = (): LeaveType[] => [
  { key: 'CL', name: 'Casual leave', days: 12 },
  { key: 'SL', name: 'Sick leave', days: 8 },
  { key: 'EL', name: 'Earned leave', days: 15 },
]

/** The one request that also holds up December attendance. */
export const DECEMBER_REQUEST = 2
export const seedRequests = (): LeaveRequest[] => [
  { id: 1, person: idOf('Karan'), type: 'CL', from: '2027-01-11', to: '2027-01-13', reason: 'Cousin’s wedding in Jaipur', state: 'waiting' },
  { id: 2, person: idOf('Harish'), type: 'SL', from: '2026-12-30', to: '2026-12-30', reason: 'Fever, saw a doctor', state: 'waiting' },
  { id: 3, person: idOf('Pooja'), type: 'CL', from: '2027-01-12', to: '2027-01-12', half: true, reason: 'Bank work', state: 'waiting' },
  { id: 8, person: idOf('Lakshmi'), type: 'EL', from: '2027-01-06', to: '2027-01-09', reason: 'Temple visit with family', state: 'approved', used: 4 },
  { id: 9, person: idOf('Rahul'), type: 'CL', from: '2027-01-15', to: '2027-01-16', reason: 'House shifting', state: 'approved', used: 2 },
  { id: 4, person: idOf('Tanvi'), type: 'EL', from: '2026-12-30', to: '2027-01-02', reason: 'Trip home', state: 'approved', used: 4 },
  { id: 5, person: idOf('Aditya'), type: 'CL', from: '2026-12-24', to: '2026-12-24', reason: 'Long weekend', state: 'rejected', remark: 'Stock count that day' },
  { id: 6, person: idOf('Priya'), type: 'SL', from: '2026-11-12', to: '2026-11-12', reason: 'Dentist', state: 'approved', used: 1 },
  { id: 7, person: idOf('Priya'), type: 'CL', from: '2026-10-19', to: '2026-10-20', reason: 'Family visit', state: 'rejected', remark: 'Audit week. Any day after the 23rd is fine.' },
]

export const seedBalances = (): Record<string, Record<string, number>> =>
  Object.fromEntries(
    seedPeople().map((p, i) => [p.id, { CL: 3 + ((i + 1) % 6), SL: 2 + ((i + 1) % 5), EL: 5 + (((i + 1) * 3) % 9) }]),
  )

export const seedHistory = (): HistoryEntry[] => {
  const out: Omit<HistoryEntry, 'id'>[] = []
  for (const p of seedPeople()) {
    if (p.raise) out.push({ person: p.id, title: `Raise from ₹${p.pay.toLocaleString('en-IN')} to ₹${p.raise.to.toLocaleString('en-IN')}`, remark: 'Now leads the quality team. From 16 December.', when: '2026-12-14', by: HR_NAME })
    if (p.lastDay) out.push({ person: p.id, title: 'Exit, last day 4 January', remark: 'Moving to Nagpur.', when: '2026-12-05', by: HR_NAME })
    if (p.since < '2026-04') out.push({ person: p.id, title: `Yearly raise to ₹${p.pay.toLocaleString('en-IN')}`, remark: 'Appraisal, April 2026.', when: '2026-04-01', by: HR_NAME })
    out.push({ person: p.id, title: 'Joined', remark: 'First record.', when: p.since, by: HR_NAME })
  }
  return out.map((h, i) => ({ ...h, id: i + 1 }))
}

/** Net pay of earlier months. November is worked out by the engine, so it isn't here. */
export const EARLIER_MONTHS: { month: string; net: number; people: number }[] = [
  { month: '2026-01', net: 561400, people: 22 }, { month: '2026-02', net: 563800, people: 22 },
  { month: '2026-03', net: 558900, people: 22 }, { month: '2026-04', net: 601700, people: 22 },
  { month: '2026-05', net: 603100, people: 22 }, { month: '2026-06', net: 598200, people: 22 },
  { month: '2026-07', net: 602400, people: 22 }, { month: '2026-08', net: 604600, people: 22 },
  { month: '2026-09', net: 599300, people: 22 }, { month: '2026-10', net: 602898, people: 22 },
]

/** What the sample Excel upload of new joiners holds. Row 3 has no PAN, on purpose. */
export const UPLOAD_ROWS = [
  { name: 'Gauri Naik', role: 'Technician', pay: 22000, mobile: '98200 20001', pan: 'GNAPN4410L', aadhaar: '5321 8765 3001' },
  { name: 'Omkar Jadhav', role: 'Helper', pay: 16500, mobile: '98200 20002', pan: 'OMJPJ4411L', aadhaar: '5321 8765 3002' },
  { name: 'Zoya Ansari', role: 'Support', pay: 23000, mobile: '98200 20003', pan: '', aadhaar: '5321 8765 3003' },
]
