/** One person's status on one day. Q still needs an answer; X is before joining. */
export type DayStatus = 'P' | 'HD' | 'A' | 'WH' | 'OD' | 'L' | 'WO' | 'H' | 'Q' | 'X'

export type ExtraType = 'Incentive' | 'Arrears' | 'Reimbursement' | 'TDS' | 'Advance recovery'

export interface Extra {
  id: number
  person: string
  type: ExtraType
  amount: number
  /** For recoveries: what was still owed before this month. */
  owed?: number
}

export interface PayRules {
  pfRate: number
  pfCap: number
  esiRate: number
  esiLimit: number
  professionalTax: number
  /** Half-days each month that cost nothing. */
  freeHalfDays: number
  /** Part of a day's pay that each further half-day costs. */
  halfDayCost: number
  /** What a further half-day is taken from. */
  halfDayFrom: 'pay' | 'leave'
}

export interface SalaryStructure {
  basic: number
  hra: number
}

export interface Details {
  mobile: string
  email: string
  pan: string
  aadhaar: string
  account: string
  ifsc: string
}

export interface Person {
  id: string
  name: string
  role: string
  /** Monthly pay at the start of the month being paid. */
  pay: number
  /** A raise inside the month being paid. */
  raise?: { to: number; fromDay: number }
  /** Pay after the month being paid, when it differs. */
  payNow?: number
  payLater?: { pay: number; from: string }
  /** Day of the month they joined, when it was this month. */
  joinedOn?: number
  since: string
  isNew?: boolean
  lastDay?: string
  branch: string
  appraisalDue?: boolean
  details: Details
  advance?: { owed: number; monthly: number }
}

export type LeaveState = 'waiting' | 'approved' | 'rejected' | 'cancelled'

export interface LeaveRequest {
  id: number
  person: string
  type: string
  from: string
  to: string
  half?: boolean
  reason: string
  state: LeaveState
  /** Days taken from the balance when it was approved. */
  used?: number
  remark?: string
  note?: string
  /** What the attendance sheet held before approval, to put back on cancel. */
  before?: { day: number; status: DayStatus }[]
}

export interface LeaveType {
  key: string
  name: string
  days: number
}

export interface Holiday {
  date: string
  name: string
}

export interface Branch {
  name: string
  city: string
  state: string
  weeklyOff: string[]
  holidays: Holiday[]
}

export interface HistoryEntry {
  id: number
  person: string
  title: string
  remark: string
  when: string
  by: string
}

export interface PayResult {
  monthly: number
  raise?: { to: number; fromDay: number }
  daysInMonth: number
  paidDays: number
  halfDays: number
  chargedHalfDays: number
  leaveUsed: number
  absent: number
  beforeJoining: number
  earned: number
  incentive: number
  arrears: number
  reimbursement: number
  pf: number
  esi: number
  professionalTax: number
  tds: number
  recovery: number
  wages: number
  deductions: number
  net: number
  /** Deductions as a part of wages. Above 0.5 needs a look. */
  deductionShare: number
}
