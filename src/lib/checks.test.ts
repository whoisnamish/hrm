import { expect, it } from 'vitest'
import { seedPeople, UPLOAD_ROWS } from '@/data/seed'
import { checkDetails, checkDob, checkUnique, checkWork, checkYear, clean, overlaps } from './checks'
import { lengthText, monthsBetween } from './dates'

const people = seedPeople()

it('refuses made-up Aadhaar numbers and accepts UIDAI’s test ones', () => {
  for (const n of ['999999999999', '000000000000', '123456789012', '432187652001', '99994105705']) expect(checkUnique('aadhaar', n, [])).not.toBe('')
  for (const r of UPLOAD_ROWS) expect(checkUnique('aadhaar', r.aadhaar, [])).toBe('')
  expect(checkUnique('aadhaar', '999941057085', [])).not.toBe('')
})

it('wants ten digits for a mobile number', () => {
  expect(checkUnique('mobile', '982001001', [])).toMatch(/10 digits/)
  expect(checkUnique('mobile', '5820010010', [])).toMatch(/starts with/)
  expect(checkUnique('mobile', '9820010099', [])).toBe('')
})

it('cleans a mobile number while it is typed or pasted', () => {
  const type = (text: string) => [...text].reduce((v, c) => clean.mobile(v + c), '')
  expect(type('+91 98200 10001')).toBe('9820010001')
  expect(type('98200100019')).toBe('9820010001')
  expect(type('91234567890')).toBe('9123456789')
  expect(clean.mobile('919820010001')).toBe('9820010001')
  expect(clean.mobile('09820010001')).toBe('9820010001')
})

it('names who already has a number', () => {
  const p = people[0]!
  expect(checkUnique('pan', p.details.pan.toLowerCase(), people)).toMatch(/Aarti Joshi, EMP001/)
  expect(checkUnique('mobile', '+91 98200 10001', people)).toMatch(/Aarti Joshi/)
  expect(checkUnique('pan', p.details.pan, people, p.id)).toBe('')
  const twin = people.map((x, i) => (i ? x : { ...x, details: { ...x.details, aadhaar: '999941057058' } }))
  expect(checkUnique('aadhaar', '9999 4105 7058', twin)).toMatch(/Aarti Joshi/)
})

it('knows a company PAN from a person’s', () => {
  expect(checkUnique('pan', 'ABCCE1234F', [])).toMatch(/fourth letter/)
  expect(checkUnique('pan', 'ABCPE1234F', [])).toBe('')
})

it('checks only what changed when details are edited', () => {
  const p = people[0]!
  expect(checkDetails({ ...p.details, email: 'new@example.com' }, people, '2027-01-01', p.since, p.details, p.id)).toBeNull()
  expect(checkDetails({ ...p.details, ifsc: '' }, people, '2027-01-01', p.since, p.details, p.id)?.field).toBe('ifsc')
  expect(checkDetails({ ...p.details, mobile: people[1]!.details.mobile }, people, '2027-01-01', p.since, p.details, p.id)?.field).toBe('mobile')
})

it('checks dates against each other', () => {
  expect(checkDob('2028-01-01', '2027-01-04', '2027-01-01')).toMatch(/future/)
  expect(checkDob('2013-01-05', '2027-01-04', '2027-01-01')).toMatch(/under 14/)
  expect(checkDob('2013-01-04', '2027-01-04', '2027-01-01')).toBe('')
  expect(checkWork({ company: 'A', role: 'B', from: '2020-01-01', to: '2019-01-01' }, '2021-01-01')?.field).toBe('to')
  expect(checkWork({ company: 'A', role: 'B', from: '2020-01-01', to: '2022-01-01' }, '2021-01-01')?.text).toMatch(/after they joined/)
  expect(overlaps([{ from: '2020-01-01', to: '2020-06-30' }, { from: '2020-06-30', to: '2021-01-01' }])).toBe(true)
  expect(checkYear('1990', '1989-01-01', '2027-01-01')).not.toBe('')
})

it('works out tenure in years and months', () => {
  expect(lengthText(monthsBetween('2024-08-31', '2027-01-01'))).toBe('2 years 4 months')
  expect(lengthText(monthsBetween('2026-12-05', '2027-01-01'))).toBe('Under a month')
})
