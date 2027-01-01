/**
 * One person's status on one day. Q is not marked yet; X is before joining or after leaving.
 * UL is a day of unpaid leave, UH a day with half of it unpaid.
 */
export type DayStatus = 'P' | 'HD' | 'A' | 'WH' | 'OD' | 'L' | 'UL' | 'UH' | 'WO' | 'H' | 'Q' | 'X'

/** What HR wrote in the register. Offs, holidays and leave are worked out, never stored here. */
export interface Mark {
  status: DayStatus
  /** The day it was written. Changing it on a later day needs a reason. */
  on: string
  /** Arrival time, as 09:04. */
  time?: string
  /** Earlier values, oldest first, with why each was changed. */
  changes?: { from: DayStatus; why: string; when: string; by: string }[]
}

export type ExtraType = 'Incentive' | 'Arrears' | 'Reimbursement' | 'TDS' | 'Advance recovery' | 'Overpaid earlier'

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
  /** Some states take a different amount in February. Empty when it is the same. */
  februaryTax?: number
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
  dob: string
  mobile: string
  email: string
  pan: string
  aadhaar: string
  /** Empty until known. NO_UAN when they don't have one yet. */
  uan: string
  account: string
  ifsc: string
}

export interface Education { id: number; level: string; course: string; place: string; year: string }
export interface Work { id: number; company: string; role: string; from: string; to: string }

export interface Person {
  id: string
  name: string
  /** Designation. */
  role: string
  department: string
  /** Monthly pay at the start of the month being paid. */
  pay: number
  /** A raise inside the month being paid. */
  raise?: { to: number; fromDay: number }
  /** Pay after the month being paid, when it differs. */
  payNow?: number
  /** The day payNow counts from. A day already paid for means arrears next month. */
  payFrom?: string
  payLater?: { pay: number; from: string }
  since: string
  /** Was on last month's payroll. Only the sample has an earlier month. */
  paidBefore?: boolean
  lastDay?: string
  branch: string
  /** Employee ID of the person they report to. Empty until HR chooses, and for whoever runs the company. */
  reportsTo?: string
  /** The day their job was confirmed. It can be a day still to come. */
  confirmed?: string
  /** Set when HR made the probation longer than the company's usual one. */
  probationTo?: string
  appraisalDue?: boolean
  details: Details
  education: Education[]
  work: Work[]
  advance?: { owed: number; monthly: number }
  /** Exempt from professional tax. */
  noTax?: boolean
}

/** Someone who used the company code and is waiting for HR. They have no employee ID or pay yet. */
export interface Joiner {
  id: string
  name: string
  role: string
  department: string
  since: string
  details: Details
  sent: string
  /** What HR asked them to fix. Empty while it is with HR. */
  note?: string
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

/** Something a person in Sales sold. */
export interface Sale {
  id: number
  person: string
  day: string
  amount: number
  customer: string
  note: string
}

/** A file HR keeps. Without a person it belongs to the whole company. */
export interface Doc {
  id: number
  person: string
  title: string
  /** The name of the file that was added. */
  file: string
  size: number
  path: string
  /** The person is asked to agree to it. */
  ask: boolean
  added: string
  agreed?: string
}

export interface HistoryEntry {
  id: number
  person: string
  title: string
  remark: string
  when: string
  by: string
}

/** The person as they were when payroll was locked. Later changes don't rewrite an old payslip. */
export interface SlipPerson { name: string; role: string; department: string; since: string; /** Last four characters only. */ pan: string; uan: string; /** Last four digits only. */ account: string }

export interface PayResult {
  who?: SlipPerson
  /** Each part for a full month, before days are cut. */
  full?: { basic: number; hra: number; special: number; total: number }
  /** Paid by the company on top of the salary. */
  employer?: { pf: number; esi: number }
  monthly: number
  raise?: { to: number; fromDay: number }
  daysInMonth: number
  paidDays: number
  halfDays: number
  chargedHalfDays: number
  leaveUsed: number
  absent: number
  unpaidLeave: number
  notEmployed: number
  earned: number
  /** The parts of earned. They always add up to it. */
  basic: number
  hra: number
  special: number
  incentive: number
  arrears: number
  reimbursement: number
  pf: number
  esi: number
  professionalTax: number
  tds: number
  recovery: number
  /** Paid too much in an earlier month. */
  overpaid?: number
  wages: number
  deductions: number
  net: number
  /** Deductions as a part of wages. Above 0.5 needs a look. */
  deductionShare: number
}
