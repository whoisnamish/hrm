import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { PERIOD } from '@/data/seed'
import { payLines } from '@/lib/files'
import { rupees } from '@/lib/format'
import type { PayResult, Person } from '@/types'
import { Drawer, Icon, Pair } from './kit'

/** How one salary was worked out, from days to net pay. */
export function Working({ trigger, person, pay, month = PERIOD.name }: { month?: string; trigger: ReactNode; person: Person; pay: PayResult }) {
  const lines = payLines(pay)
  const { raise, daysInMonth: n } = pay
  return (
    <Drawer trigger={trigger} title={person.name} text={`${person.id}, ${person.role}`} face={person.name}>
      <div className="card deep pad" style={{ marginTop: 20 }}>
        <p className="soft small">Net pay for {month}</p>
        <p className="key" style={{ marginTop: 6 }}>{rupees(pay.net)}</p>
        <p className="soft small" style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
          {rupees(pay.wages + pay.reimbursement)} earned <Icon of={ArrowRight} /> {rupees(pay.deductions)} taken off
        </p>
      </div>
      <h3>Days</h3>
      <Pair name="Paid days">{pay.paidDays} of {n}</Pair>
      {pay.halfDays > 0 && <Pair name="Half-days">{pay.halfDays}, {pay.chargedHalfDays} charged</Pair>}
      {pay.absent > 0 && <Pair name="Absent">{pay.absent}</Pair>}
      {pay.unpaidLeave > 0 && <Pair name="Unpaid leave">{pay.unpaidLeave}</Pair>}
      {pay.notEmployed > 0 && <Pair name="Before joining or after leaving">{pay.notEmployed}</Pair>}
      {raise ? (
        <>
          <Pair name={`1 to ${raise.fromDay - 1}, at ${rupees(pay.monthly)}`}>{rupees((pay.monthly * (raise.fromDay - 1)) / n)}</Pair>
          <Pair name={`${raise.fromDay} to ${n}, at ${rupees(raise.to)}`}>{rupees((raise.to * (n - raise.fromDay + 1)) / n)}</Pair>
        </>
      ) : <Pair name="Monthly pay">{rupees(pay.monthly)}</Pair>}
      <h3>Earnings</h3>
      {lines.earnings.map(([name, v]) => <Pair key={name} name={name}>{rupees(v)}</Pair>)}
      <Pair name="Total earned"><b>{rupees(pay.wages + pay.reimbursement)}</b></Pair>
      <h3>Deductions</h3>
      {lines.deductions.map(([name, v]) => <Pair key={name} name={name}>−{rupees(v)}</Pair>)}
      <Pair name="Total taken off"><b>−{rupees(pay.deductions)}</b></Pair>
      <Pair total name="Net pay">{rupees(pay.net)}</Pair>
    </Drawer>
  )
}
