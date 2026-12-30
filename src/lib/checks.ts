import type { Details, Person } from '@/types'
import { normalise } from './format'

type Unique = 'mobile' | 'pan' | 'aadhaar'
const RULES: Record<Unique, { shape: RegExp; help: string; name: string }> = {
  mobile: { shape: /^[6-9]\d{9}$/, help: 'A mobile number has 10 digits.', name: 'mobile number' },
  pan: { shape: /^[A-Z]{5}\d{4}[A-Z]$/, help: 'A PAN looks like ABCDE1234F.', name: 'PAN' },
  aadhaar: { shape: /^\d{12}$/, help: 'An Aadhaar number has 12 digits.', name: 'Aadhaar number' },
}

/** Checks the shape, then that nobody else has it. Gives the sentence to show, or nothing. */
export function checkUnique(kind: Unique, value: string, people: Person[], self?: string): string {
  const v = normalise(value)
  if (!RULES[kind].shape.test(v)) return RULES[kind].help
  const other = people.find((p) => p.id !== self && normalise(p.details[kind]) === v)
  return other ? `This ${RULES[kind].name} belongs to ${other.name}, ${other.id}.` : ''
}

export const checkBank = (d: Pick<Details, 'account' | 'ifsc'>): { field: 'account' | 'ifsc'; text: string } | null =>
  !/^\d{9,18}$/.test(normalise(d.account)) ? { field: 'account', text: 'An account number has 9 to 18 digits.' }
    : !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalise(d.ifsc)) ? { field: 'ifsc', text: 'An IFSC code looks like HDFC0001234.' }
    : null
