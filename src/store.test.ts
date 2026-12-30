import { beforeEach, expect, it } from 'vitest'
import { DECEMBER_REQUEST, PROBLEMS } from '@/data/seed'
import * as store from './store'

const now = () => store.useStore.getState()
const person = (name: string) => now().people.find((p) => p.name.startsWith(name))!
const settle = () => {
  store.importAttendance()
  PROBLEMS.forEach((p) => store.answer(p.id, 0))
  store.approve(DECEMBER_REQUEST)
}
beforeEach(() => store.useStore.setState(store.useStore.getInitialState(), true))

it('asks for every open question before attendance can be locked', () => {
  store.importAttendance()
  expect(store.questionsLeft(now())).toBe(5)
  settle()
  expect(store.questionsLeft(now())).toBe(0)
  store.undoAnswer('nopunch')
  expect(store.questionsLeft(now())).toBe(1)
})

it('turns an absence into leave when the request is approved, and back when cancelled', () => {
  const id = person('Harish').id
  const before = store.balance(now(), id, 'SL')
  store.approve(DECEMBER_REQUEST)
  expect(now().attendance[id]![29]).toBe('L')
  expect(store.balance(now(), id, 'SL')).toBe(before - 1)
  store.cancelLeave(DECEMBER_REQUEST)
  expect(now().attendance[id]![29]).toBe('A')
  expect(store.balance(now(), id, 'SL')).toBe(before)
})

it('leaves locked attendance alone when leave is approved late', () => {
  store.lockAttendance()
  store.approve(DECEMBER_REQUEST)
  expect(now().attendance[person('Harish').id]![29]).toBe('A')
  expect(store.decemberRequest(now())!.note).toMatch(/January/)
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
