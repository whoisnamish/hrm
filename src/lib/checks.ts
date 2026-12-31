import { ageOn } from './dates'
import { normalise } from './format'
import type { Details, Person, Work } from '@/types'

/**
 * Every rule for typed-in details, in one place. Each check gives the sentence to show, or nothing.
 * The database will repeat these rules, so nothing wrong gets in another way.
 */

// ---- While typing: only what can belong in the box, and never too much of it

const digits = (max: number) => (v: string) => v.replace(/\D/g, '').slice(0, max)
const letters = (max: number) => (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, max)
export const clean = {
  /** Drops +91 as it is typed, and +91, 91 or a leading 0 from a pasted number. */
  mobile: (v: string) => {
    const d = v.replace(/\D/g, '')
    if (v.trim().startsWith('+')) return d.startsWith('91') && d.length >= 12 ? d.slice(2, 12) : '+' + d.slice(0, 12)
    return (d.length === 12 ? d.replace(/^91/, '') : d.replace(/^0+/, '')).slice(0, 10)
  },
  aadhaar: digits(12),
  uan: digits(12),
  account: digits(18),
  year: digits(4),
  pan: letters(10),
  ifsc: letters(11),
}

// ---- Shapes

/** Aadhaar's last digit is a Verhoeff check on the other eleven. It catches typing mistakes, not made-up numbers. */
const D = ['0123456789', '1234067895', '2340178956', '3401289567', '4012395678', '5987604321', '6598710432', '7659821043', '8765932104', '9876543210']
const P = ['0123456789', '1576283094', '5803796142', '8916043527', '9453126870', '4286573901', '2793806415', '7046913258']
export const verhoeff = (n: string) => [...n].reverse().reduce((c, d, i) => Number(D[c]![Number(P[i % 8]![Number(d)])]), 0) === 0

export const NO_UAN = 'none'
type Unique = 'mobile' | 'pan' | 'aadhaar' | 'uan' | 'account'
const NAMES: Record<Unique, string> = { mobile: 'mobile number', pan: 'PAN', aadhaar: 'Aadhaar number', uan: 'UAN', account: 'bank account' }

function shape(kind: Unique, v: string): string {
  switch (kind) {
    case 'mobile':
      return v.length !== 10 ? `A mobile number has 10 digits. This has ${v.length}.` : !/^[6-9]\d{9}$/.test(v) ? 'A mobile number starts with 6, 7, 8 or 9.' : ''
    case 'pan':
      return !/^[A-Z]{5}\d{4}[A-Z]$/.test(v) ? 'A PAN looks like ABCPE1234F.' : v[3] !== 'P' ? 'The fourth letter of a person’s PAN is P. This one belongs to a company or trust.' : ''
    case 'aadhaar':
      return !/^\d{12}$/.test(v) ? `An Aadhaar number has 12 digits. This has ${v.length}.`
        : /^[01]/.test(v) ? 'An Aadhaar number can’t start with 0 or 1.'
        : !verhoeff(v) || v === [...v].reverse().join('') ? 'This isn’t a valid Aadhaar number. Check each digit.' : ''
    case 'uan':
      return /^\d{12}$/.test(v) ? '' : `A UAN has 12 digits. This has ${v.length}.`
    case 'account':
      return /^\d{9,18}$/.test(v) ? '' : 'An account number has 9 to 18 digits.'
  }
}

type Known = Pick<Person, 'id' | 'name' | 'details'>
/** Checks the shape, then that nobody else has it. Only HR is told who does: `quiet` leaves the name out. */
export function checkUnique(kind: Unique, value: string, people: Known[], self?: string, quiet = false): string {
  const v = normalise(value)
  const bad = shape(kind, v)
  if (bad) return bad
  const other = people.find((p) => p.id !== self && normalise(p.details[kind]) === v)
  return other && quiet ? `This ${NAMES[kind]} is already used here. Check it, or ask HR.` : other ? `This ${NAMES[kind]} belongs to ${other.name}, ${other.id}.` : ''
}

export const checkName = (v: string) =>
  v.trim().length < 2 ? 'Enter the full name.' : !/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(v.trim()) ? 'A name has only letters.' : ''
export const checkEmail = (v: string) => (!v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(v.trim()) ? '' : 'An email looks like name@example.com.')
export const checkIfsc = (v: string) => (/^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalise(v)) ? '' : 'An IFSC code looks like HDFC0001234.')
export const checkPay = (n: number) => (!n ? 'Enter monthly pay, such as 24,000.' : n > 1e7 ? 'That is over one crore a month. Check the zeros.' : '')

export function checkDob(dob: string, joining: string, today: string): string {
  if (!dob) return 'Choose the date of birth.'
  if (dob > today) return 'The date of birth is in the future.'
  if (ageOn(dob, today) > 100) return 'That is over 100 years ago. Check the year.'
  return ageOn(dob, joining) < 14 ? 'They would be under 14 on the joining date, which the law doesn’t allow.' : ''
}
export const youngNote = (dob: string, joining: string) =>
  dob && ageOn(dob, joining) >= 14 && ageOn(dob, joining) < 18 ? 'Under 18 on the joining date. Check which work the law allows first.' : ''

/**
 * Checks a whole set of details. Only what changed is checked, so an old mistake in one box
 * never stops a correction in another.
 */
export function checkDetails(d: Details, people: Known[], today: string, joining: string, before?: Details, self?: string, quiet = false): { field: keyof Details; text: string } | null {
  const changed = (k: keyof Details) => !before || normalise(before[k]) !== normalise(d[k])
  const unique = (k: Unique) => checkUnique(k, d[k], people, self, quiet)
  const tests: [keyof Details, () => string][] = [
    ['mobile', () => unique('mobile')],
    ['email', () => checkEmail(d.email)],
    ['dob', () => checkDob(d.dob, joining, today)],
    ['pan', () => unique('pan')],
    ['aadhaar', () => unique('aadhaar')],
    ['uan', () => (!d.uan || d.uan === NO_UAN ? '' : unique('uan'))],
    ['account', () => (!d.account && !d.ifsc ? '' : unique('account'))],
    ['ifsc', () => (!d.account && !d.ifsc ? '' : checkIfsc(d.ifsc))],
  ]
  for (const [field, test] of tests) {
    // Half a bank account is useless, so the two are checked together.
    const look = field === 'account' || field === 'ifsc' ? changed('account') || changed('ifsc') : changed(field)
    const text = look ? test() : ''
    if (text) return { field, text }
  }
  return null
}

export function checkWork(w: Pick<Work, 'company' | 'role' | 'from' | 'to'>, joining: string): { field: string; text: string } | null {
  if (!w.company.trim()) return { field: 'company', text: 'Enter the company.' }
  if (!w.role.trim()) return { field: 'role', text: 'Enter the designation.' }
  if (!w.from) return { field: 'from', text: 'Choose the first day.' }
  if (!w.to) return { field: 'to', text: 'Choose the last day.' }
  if (w.to < w.from) return { field: 'to', text: 'The last day is before the first.' }
  if (w.to > joining) return { field: 'to', text: 'This ends after they joined you.' }
  return null
}
export const overlaps = (work: Pick<Work, 'from' | 'to'>[]) => work.some((a, i) => work.some((b, j) => j > i && a.from <= b.to && b.from <= a.to))

export function checkYear(year: string, dob: string, today: string): string {
  if (!/^\d{4}$/.test(year)) return 'Enter the year, such as 2018.'
  if (Number(year) > Number(today.slice(0, 4)) + 6) return 'That year is too far ahead.'
  return Number(year) < (dob ? Number(dob.slice(0, 4)) + 10 : 1940) ? 'That is too early for their age.' : ''
}
