import type { Branch, LeaveRequest } from '@/types'

/** Dates are plain YYYY-MM-DD strings, worked out in UTC so no time zone can move a day. */
export const MONTHS = 'January February March April May June July August September October November December'.split(' ')
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d))
}
export const iso = (d: Date) => d.toISOString().slice(0, 10)
export const addDays = (s: string, n: number) => {
  const d = parse(s)
  d.setUTCDate(d.getUTCDate() + n)
  return iso(d)
}
export const dayOf = (s: string) => Number(s.slice(8))
export const weekday = (s: string) => WEEKDAYS[parse(s).getUTCDay()]!

/** 4 January */
export const dayMonth = (s: string) => `${dayOf(s)} ${MONTHS[parse(s).getUTCMonth()]}`
export const fullDate = (s: string) => `${dayMonth(s)} ${s.slice(0, 4)}`
/** 11 to 13 January */
export const spanText = (a: string, b: string) =>
  a === b ? dayMonth(a) : a.slice(0, 7) === b.slice(0, 7) ? `${dayOf(a)} to ${dayMonth(b)}` : `${dayMonth(a)} to ${dayMonth(b)}`

export function range(a: string, b: string): string[] {
  const out: string[] = []
  for (let d = a; d <= b && out.length < 400; d = addDays(d, 1)) out.push(d)
  return out
}

export const isOff = (day: string, branch: Branch) =>
  branch.weeklyOff.includes(weekday(day)) || branch.holidays.some((h) => h.date === day)

type Span = Pick<LeaveRequest, 'from' | 'to' | 'half'>
export const workingDays = (r: Span, branch: Branch) => range(r.from, r.to).filter((d) => !isOff(d, branch))
export const leaveSize = (r: Span, branch: Branch) => workingDays(r, branch).length * (r.half ? 0.5 : 1)

export const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`
export const monthDays = (key: string) => {
  const last = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 0)).getUTCDate()
  return range(key + '-01', `${key}-${last}`)
}
export const shiftMonth = (key: string, n: number) =>
  new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7)

/** The same day some months later, or the last day of a shorter month. */
export const addMonths = (s: string, n: number) => {
  const month = shiftMonth(s.slice(0, 7), n), last = monthDays(month).at(-1)!
  return s.slice(8) > last.slice(8) ? last : `${month}-${s.slice(8)}`
}

/** Whole months from one date to another. */
export const monthsBetween = (a: string, b: string) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)) - (dayOf(b) < dayOf(a) ? 1 : 0)
export const ageOn = (dob: string, on: string) => Math.floor(monthsBetween(dob, on) / 12)

/** 2 years 4 months */
export function lengthText(months: number): string {
  if (months < 1) return 'Under a month'
  const y = Math.floor(months / 12), m = months % 12
  return [y && `${y} ${y === 1 ? 'year' : 'years'}`, m && `${m} ${m === 1 ? 'month' : 'months'}`].filter(Boolean).join(' ')
}
