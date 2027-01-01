/** A made-up company. No real person, number or bank account appears here. */
import { REAL, REAL_PERIOD, REAL_TODAY } from '@/clock'
import { isOff, addDays, addMonths, monthDays, monthName, MONTHS, shiftMonth } from '@/lib/dates'
import type { Branch, DayStatus, Extra, HistoryEntry, Joiner, LeaveRequest, LeaveType, Mark, PayRules, Person, SalaryStructure, Sale, Doc } from '@/types'

/** The month being paid, and today. The sample is set on one fixed day. */
const key = REAL ? REAL_PERIOD : '2026-12'
const nameOf = (k: string) => MONTHS[Number(k.slice(5)) - 1]!
export const PERIOD = { key, name: nameOf(key), label: monthName(key), previous: nameOf(shiftMonth(key, -1)), next: nameOf(shiftMonth(key, 1)), days: monthDays(key).length }
export const TODAY = REAL ? REAL_TODAY : '2027-01-01'
export const HR_ID = 'EMP001'
export const HR_NAME = 'Aarti Joshi'
export const OWNER_NAME = 'Nikhil Rao'
export const EMPLOYEE_ID = 'EMP017'

/** Sample rates. An accountant has to confirm these before real use. */
export const DEFAULT_RULES: PayRules = {
  pfRate: 12, pfCap: 25000, esiRate: 0.75, esiLimit: 21000, professionalTax: 200, februaryTax: 300,
  freeHalfDays: 3, halfDayCost: 0.5, halfDayFrom: 'pay',
}
export const DEFAULT_STRUCTURE: SalaryStructure = { basic: 50, hra: 20 }

export const DEPARTMENTS = ['Accounts', 'Administration', 'Design', 'Operations', 'Quality', 'Sales', 'Support']

/** Name, designation, department, monthly pay, joining date. */
const PEOPLE: [string, string, string, number, string][] = [
  ['Aarti Joshi', 'HR manager', 'Administration', 32000, '2021-06-14'],
  ['Aditya Rao', 'Sales executive', 'Sales', 28000, '2023-02-01'],
  ['Anita Desai', 'Operations head', 'Operations', 68000, '2019-04-01'],
  ['Arjun Mehta', 'Designer', 'Design', 36000, '2022-08-16'],
  ['Bhavna Patil', 'Front desk executive', 'Administration', 18500, '2024-01-08'],
  ['Deepak Verma', 'Sales head', 'Sales', 56000, '2020-01-06'],
  ['Farah Khan', 'Support executive', 'Support', 24000, '2023-07-03'],
  ['Harish Iyer', 'Technician', 'Operations', 22000, '2022-11-01'],
  ['Imran Sheikh', 'Technician', 'Operations', 19000, '2024-05-06'],
  ['Jyoti Kulkarni', 'Support executive', 'Support', 23500, '2023-09-11'],
  ['Karan Malhotra', 'Sales executive', 'Sales', 29000, '2022-03-01'],
  ['Kavita Reddy', 'Accountant', 'Accounts', 27000, '2021-10-04'],
  ['Lakshmi Menon', 'Store keeper', 'Operations', 20500, '2020-09-01'],
  ['Manoj Yadav', 'Driver', 'Operations', 17500, '2021-12-01'],
  ['Neha Gupta', 'Designer', 'Design', 34000, '2023-01-16'],
  ['Pooja Sharma', 'Support executive', 'Support', 24500, '2022-06-20'],
  ['Priya Nair', 'Quality analyst', 'Quality', 31000, '2021-03-15'],
  ['Rahul Bose', 'Technician', 'Operations', 22500, '2024-02-19'],
  ['Ravi Kumar', 'Technician', 'Operations', 30000, '2019-11-04'],
  ['Rohan Deshmukh', 'Technician', 'Operations', 21500, '2026-12-05'],
  ['Sana Shaikh', 'Sales executive', 'Sales', 26000, '2026-11-02'],
  ['Suresh Pawar', 'Helper', 'Operations', 16500, '2020-07-01'],
  ['Tanvi Shah', 'Marketing executive', 'Sales', 33000, '2023-04-10'],
  ['Vikram Singh', 'Quality lead', 'Quality', 40000, '2021-01-18'],
]
export const DESIGNATIONS = [...new Set(PEOPLE.map(([, d]) => d))].sort()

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

/**
 * Sample ID numbers are wrong on purpose (Aadhaar fails its own check, UAN starts with 0),
 * so none of them can belong to a real person.
 */
const COURSES: [string, string, string][] = [
  ['College', 'B.Com', 'City Commerce College'], ['College', 'B.Sc', 'Riverside College'], ['School', 'Class 12', 'Hill View School'],
  ['Higher studies', 'MBA', 'Lakeside Institute'], ['College', 'Diploma in Mechanical Engineering', 'Central Polytechnic'],
]
const EMPLOYERS = ['Bluebird Traders', 'Orchid Services', 'Maple Engineering', 'Sunrise Retail']

/** Who reports to whom, by first name. Suresh has nobody yet. */
const TEAMS: Record<string, string[]> = {
  Anita: ['Vikram', 'Ravi', 'Pooja', 'Arjun', 'Lakshmi', 'Manoj'], Vikram: ['Priya'], Ravi: ['Harish', 'Imran', 'Rahul', 'Rohan'], Pooja: ['Farah', 'Jyoti'], Arjun: ['Neha'],
  Deepak: ['Aditya', 'Karan', 'Sana', 'Tanvi'], Aarti: ['Bhavna', 'Kavita'],
}
export const seedManager = (name: string) => { const m = Object.keys(TEAMS).find((k) => TEAMS[k]!.includes(name.split(' ')[0]!)); return m && idOf(m) }
/** Six months after joining, for everyone whose six months are over. */
export const seedConfirmed = (since: string) => { const day = addMonths(since, 6); return day <= TODAY ? day : undefined }

export const seedPeople = (): Person[] =>
  PEOPLE.map(([name, role, department, pay, since], i) => {
    const n = i + 1
    const born = 1979 + ((n * 7) % 20)
    const joined = Number(since.slice(0, 4))
    const [level, course, place] = COURSES[n % COURSES.length]!
    const p: Person = {
      id: 'EMP' + String(n).padStart(3, '0'), name, role, department, pay, since, branch: 'Main office', appraisalDue: n % 8 === 0,
      paidBefore: since < '2026-12-01',
      details: {
        dob: `${born}-${String((n % 12) + 1).padStart(2, '0')}-${String(((n * 5) % 27) + 1).padStart(2, '0')}`,
        mobile: '9820010' + String(n).padStart(3, '0'),
        email: name.split(' ')[0]!.toLowerCase() + '@example.com',
        pan: 'ABCP' + name.split(' ')[1]![0] + (1000 + n) + 'K',
        aadhaar: '01230123' + (2000 + n),
        uan: '00000000' + (5000 + n),
        account: '50100012' + (3000 + n),
        ifsc: 'HDFC0001234',
      },
      education: [{ id: n, level, course, place, year: String(born + (level === 'School' ? 18 : level === 'College' ? 21 : 23)) }],
      work: n % 3 ? [{ id: n, company: EMPLOYERS[n % EMPLOYERS.length]!, role, from: `${joined - 2}-04-01`, to: `${joined - 1}-03-31` }] : [],
    }
    p.reportsTo = seedManager(name)
    p.confirmed = seedConfirmed(since)
    if (name === 'Bhavna Patil') delete p.confirmed
    if (name === 'Vikram Singh') p.raise = { to: 48000, fromDay: 16 }
    if (name === 'Farah Khan') p.lastDay = '2027-01-04'
    if (name === 'Sana Shaikh') Object.assign(p.details, { account: '', ifsc: '' })
    if (name === 'Rohan Deshmukh') { p.details.uan = ''; p.education = [] }
    if (name === 'Imran Sheikh') p.advance = { owed: 20000, monthly: 8500 }
    if (name === 'Lakshmi Menon') p.advance = { owed: 6000, monthly: 2000 }
    return p
  })

export const JOIN_CODE = 'KW3321'
/** One person who used the code. The Aadhaar number is one of UIDAI's published test numbers. */
export const seedJoiners = (): Joiner[] => [{
  id: 'NEW1', name: 'Isha Kapoor', role: 'Support executive', department: 'Support', since: '2027-01-04', sent: '2026-12-31',
  details: { dob: '2000-02-18', mobile: '9820030001', email: 'isha@example.com', pan: 'ISHPK4413L', aadhaar: '999955183433', uan: 'none', account: '501000124001', ifsc: 'HDFC0001234' },
}]

const idOf = (firstName: string) =>
  'EMP' + String(PEOPLE.findIndex(([n]) => n.startsWith(firstName)) + 1).padStart(3, '0')

/** The register up to 30 December. The 31st, two single days and today are left to mark. */
export const seedAttendance = (): Record<string, Record<string, Mark>> => {
  const branch = seedBranches()[0]!
  const sheet: Record<string, Record<string, Mark>> = {}
  for (const p of seedPeople()) {
    sheet[p.id] = {}
    for (let i = 0; i < 30; i++) {
      const date = addDays(PERIOD.key + '-01', i)
      if (date >= p.since && !isOff(date, branch)) sheet[p.id]![date] = { status: 'P', on: date }
    }
  }
  const mark = (name: string, status: DayStatus, ...days: number[]) => days.forEach((d) => {
    const date = `${PERIOD.key}-${String(d).padStart(2, '0')}`
    sheet[idOf(name)]![date] = { status, on: date }
  })
  mark('Ravi', 'HD', 2, 8, 15, 22, 29)
  mark('Bhavna', 'HD', 12)
  mark('Harish', 'HD', 19)
  mark('Pooja', 'HD', 5)
  mark('Kavita', 'A', 10)
  mark('Harish', 'A', 30)
  mark('Neha', 'WH', 7, 8, 21, 23)
  mark('Aditya', 'WH', 11, 14)
  mark('Tanvi', 'WH', 3, 11, 18, 24)
  mark('Kavita', 'WH', 24)
  mark('Karan', 'OD', 3, 4, 15, 16, 17)
  mark('Deepak', 'OD', 9, 10, 16)
  mark('Rahul', 'OD', 1, 2, 17, 28)
  mark('Suresh', 'OD', 28)
  delete sheet[idOf('Priya')]!['2026-12-09']
  ;['09:31', '09:22', '09:28', '09:18', '09:35', '09:24', '09:46', '09:21', '09:27', '09:25'].forEach((time, i) => {
    const date = `${PERIOD.key}-${[18, 19, 21, 22, 23, 24, 26, 28, 29, 30][i]}`
    sheet[idOf('Priya')]![date] = { status: 'P', on: date, time }
  })
  delete sheet[idOf('Sana')]!['2026-12-22']
  for (const [name, time] of [['Aarti', '09:02'], ['Kavita', '09:10'], ['Ravi', '09:26'], ['Bhavna', '08:55']] as const)
    sheet[idOf(name)]![TODAY] = { status: 'P', on: TODAY, time }
  return sheet
}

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

/** The request that holds up December attendance until it is answered. */
export const DECEMBER_REQUEST = 2
export const seedRequests = (): LeaveRequest[] => [
  { id: 1, person: idOf('Karan'), type: 'CL', from: '2027-01-11', to: '2027-01-13', reason: 'Cousin’s wedding in Jaipur', state: 'waiting' },
  { id: 2, person: idOf('Harish'), type: 'SL', from: '2026-12-30', to: '2026-12-30', reason: 'Fever, saw a doctor', state: 'waiting' },
  { id: 3, person: idOf('Pooja'), type: 'CL', from: '2027-01-12', to: '2027-01-12', half: true, reason: 'Bank work', state: 'waiting' },
  { id: 8, person: idOf('Lakshmi'), type: 'EL', from: '2027-01-06', to: '2027-01-09', reason: 'Temple visit with family', state: 'approved', used: 4 },
  { id: 9, person: idOf('Rahul'), type: 'CL', from: '2027-01-15', to: '2027-01-16', reason: 'House shifting', state: 'approved', used: 2 },
  { id: 4, person: idOf('Tanvi'), type: 'EL', from: '2026-12-30', to: '2027-01-02', reason: 'Trip home', state: 'approved', used: 4 },
  { id: 10, person: idOf('Arjun'), type: 'CL', from: '2026-12-16', to: '2026-12-18', reason: 'Moving house', state: 'approved', used: 3 },
  { id: 11, person: idOf('Deepak'), type: 'EL', from: '2026-12-23', to: '2026-12-26', reason: 'Family holiday', state: 'approved', used: 3 },
  { id: 12, person: idOf('Jyoti'), type: 'CL', from: '2026-12-24', to: '2026-12-26', reason: 'Visiting parents', state: 'approved', used: 2 },
  { id: 13, person: idOf('Manoj'), type: 'SL', from: '2026-12-28', to: '2026-12-29', reason: 'Back pain', state: 'approved', used: 2 },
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
    if (p.lastDay) out.push({ person: p.id, title: 'Resignation or exit', remark: 'Last day 4 January. Moving to Nagpur.', when: '2026-12-05', by: HR_NAME })
    if (p.since < '2026-04') out.push({ person: p.id, title: `Yearly raise to ₹${p.pay.toLocaleString('en-IN')}`, remark: 'Appraisal, April 2026.', when: '2026-04-01', by: HR_NAME })
    out.push({ person: p.id, title: 'Joined', remark: 'First record.', when: p.since, by: HR_NAME })
  }
  return out.map((h, i) => ({ ...h, id: i + 1 }))
}

/** Each month's sales target for each person in Sales. */
export const seedTargets = (): Record<string, Record<string, number>> => {
  const each = { [idOf('Deepak')]: 800000, [idOf('Karan')]: 500000, [idOf('Aditya')]: 450000, [idOf('Tanvi')]: 300000, [idOf('Sana')]: 200000 }
  return { '2026-11': { ...each, [idOf('Sana')]: 100000 }, '2026-12': each, '2027-01': { ...each } }
}
export const seedSales = (): Sale[] => ([
  ['Deepak', '2026-12-29', 185000, 'Sunrise Hotels', 'Yearly order'], ['Karan', '2026-12-28', 96000, 'Patel Stores', ''], ['Sana', '2026-12-24', 42000, 'City Clinic', 'First order'],
  ['Aditya', '2026-12-22', 118000, 'Green Mart', ''], ['Deepak', '2026-12-18', 240000, 'Metro Builders', ''], ['Karan', '2026-12-17', 210000, 'Asha Traders', 'Repeat order'],
  ['Tanvi', '2026-12-15', 86000, 'Bloom Cafe', ''], ['Aditya', '2026-12-11', 64000, 'Nova Schools', ''], ['Karan', '2026-12-08', 228000, 'Lotus Fabrics', ''],
  ['Deepak', '2026-12-04', 205000, 'Royal Caterers', ''], ['Sana', '2026-12-03', 55000, 'Pixel Prints', ''], ['Tanvi', '2026-12-02', 74000, 'Hill View Resort', ''],
  ['Karan', '2026-11-20', 310000, 'Asha Traders', ''], ['Deepak', '2026-11-12', 640000, 'Metro Builders', ''], ['Aditya', '2026-11-09', 290000, 'Green Mart', ''],
] as const).map(([name, day, amount, customer, note], i) => ({ id: i + 1, person: idOf(name), day, amount, customer, note }))

export const seedDocuments = (): Doc[] => [
  { id: 1, person: '', title: 'Leave and holiday rules', file: 'leave-rules.pdf', size: 1, path: 'sample/1', ask: false, added: '2026-04-01' },
  { id: 2, person: '', title: 'Office conduct', file: 'office-conduct.pdf', size: 1, path: 'sample/2', ask: false, added: '2026-04-01' },
  { id: 3, person: idOf('Priya'), title: 'Offer letter', file: 'offer-letter.pdf', size: 1, path: 'sample/3', ask: true, added: '2021-03-01', agreed: '2021-03-04' },
  { id: 4, person: idOf('Priya'), title: 'Laptop agreement', file: 'laptop-agreement.pdf', size: 1, path: 'sample/4', ask: true, added: '2026-12-29' },
  { id: 5, person: idOf('Karan'), title: 'Offer letter', file: 'offer-letter.pdf', size: 1, path: 'sample/5', ask: true, added: '2022-02-20', agreed: '2022-02-21' },
]

/** Net pay of earlier months. November is worked out by the engine, so it isn't here. */
export const EARLIER_MONTHS: { month: string; net: number; people: number }[] = [
  { month: '2026-01', net: 561400, people: 22 }, { month: '2026-02', net: 563800, people: 22 },
  { month: '2026-03', net: 558900, people: 22 }, { month: '2026-04', net: 601700, people: 22 },
  { month: '2026-05', net: 603100, people: 22 }, { month: '2026-06', net: 598200, people: 22 },
  { month: '2026-07', net: 602400, people: 22 }, { month: '2026-08', net: 604600, people: 22 },
  { month: '2026-09', net: 599300, people: 22 }, { month: '2026-10', net: 602898, people: 22 },
]

/** What the sample Excel upload holds. Row 3 has no PAN, on purpose. The Aadhaar numbers are UIDAI's published test numbers. */
export const UPLOAD_ROWS = [
  { name: 'Gauri Naik', role: 'Technician', department: 'Operations', dob: '1999-03-12', pay: 22000, mobile: '9820020001', pan: 'GNAPN4410L', aadhaar: '999941057058' },
  { name: 'Omkar Jadhav', role: 'Helper', department: 'Operations', dob: '2001-08-24', pay: 16500, mobile: '9820020002', pan: 'OMJPJ4411L', aadhaar: '999971658847' },
  { name: 'Zoya Ansari', role: 'Support executive', department: 'Support', dob: '1997-11-05', pay: 23000, mobile: '9820020003', pan: '', aadhaar: '999933119405' },
]

/** Offered while setting up a company. Tap to add, or type your own. */
export const COMMON_DEPARTMENTS = ['Administration', 'Accounts', 'Sales', 'Marketing', 'Operations', 'Support', 'IT', 'HR']
export const COMMON_DESIGNATIONS = ['Manager', 'Executive', 'Assistant', 'Accountant', 'Sales executive', 'Technician', 'Office assistant', 'HR manager', 'Driver', 'Helper']
export const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
]
