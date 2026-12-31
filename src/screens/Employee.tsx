import { AnimatePresence, motion, useDragControls } from 'motion/react'
import { Check, Download, IndianRupee, Palmtree, Plus } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useRef, useState } from 'react'
import { Ring } from '@/charts/charts'
import { PERIOD } from '@/data/seed'
import { spanText } from '@/lib/dates'
import { fileName, payslips, save, savedText } from '@/lib/files'
import { days, rupees } from '@/lib/format'
import { balance, employee, lastSalary, onPayroll, leaveEffect, leaveName, requestLeave, salary, useStore, withdraw } from '@/store'
import { Button, Card, Icon, Knob, Pan, say, Tag } from '@/ui/kit'
import { AccountMenu } from './Account'
import { LeaveForm, LeaveTag } from './Leave'

/** Employees only need two things: their leave and their pay. */
const useMe = () => useStore((s) => employee(s)!)

export function Employee() {
  const me = useMe()
  const [tab, setTab] = useState(0)
  const [sheet, setSheet] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  return (
    <div className="desk">
      <div className="phone" ref={frame}>
        <div className="screen">
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 12 }}><AccountMenu name={me.name} note={me.id} /></div>
          <Pan id={String(tab)} direction={tab ? 1 : -1}>{tab ? <MyPay /> : <MyLeave onApply={() => setSheet(true)} />}</Pan>
        </div>
        <nav className="tabs phonetabs" style={{ '--n': 2 } as React.CSSProperties} aria-label="Main">
          <Knob index={tab} />
          <button aria-pressed={!tab} onClick={() => setTab(0)}><Icon of={Palmtree} />Leave</button>
          <button aria-pressed={!!tab} onClick={() => setTab(1)}><Icon of={IndianRupee} />Pay</button>
        </nav>
        <ApplySheet open={sheet} onOpen={setSheet} frame={frame} />
      </div>
    </div>
  )
}

function MyLeave({ onApply }: { onApply: () => void }) {
  const me = useMe()
  const s = useStore()
  const mine = s.requests.filter((r) => r.person === me.id)
  return (
    <div className="stack">
      <h1 tabIndex={-1}>Leave</h1>
      <Card className="balances">
        {s.leaveTypes.slice(0, 3).map((t) => { const n = balance(s, me.id, t.key); return <div key={t.key}><Ring part={n / t.days} size={76}><b>{n}</b></Ring>{t.name.replace(' leave', '')}</div> })}
      </Card>
      <Button kind="main" wide icon={Plus} onClick={onApply}>Apply for leave</Button>
      <h3 style={{ marginTop: 8 }}>My requests</h3>
      <Card>
        <div className="rows enter">
          {mine.map((r, i) => (
            <div className="row" key={r.id} style={{ '--i': i } as React.CSSProperties}>
              <div className="grow"><b>{spanText(r.from, r.to)}</b><p>{leaveName(s, r.type)}, {days(leaveEffect(s, r).size)}</p>{r.remark && <p>HR said: “{r.remark}”</p>}</div>
              {r.state === 'waiting' ? <div style={{ display: 'grid', justifyItems: 'end' }}><Tag tone="amber" pulse>Sent to HR</Tag><button className="link" onClick={() => { withdraw(r.id); say('Withdrawn') }}>Withdraw</button></div> : <LeaveTag state={r.state} />}
            </div>
          ))}
          {!mine.length && <p className="empty">No requests yet.</p>}
        </div>
      </Card>
    </div>
  )
}

function MyPay() {
  const s = useStore()
  const [got, setGot] = useState<string[]>([])
  const p = useMe()
  const last = lastSalary(p)
  const months = [...(s.locked && onPayroll(s).includes(p) ? [{ name: PERIOD.label, pay: salary(s, p) }] : []), ...(last ? [{ name: 'November 2026', pay: last }, { name: 'October 2026', pay: last }] : [])]
  const top = months[0]
  if (!top) return <div className="stack"><h1 tabIndex={-1}>Pay</h1><Card><p className="empty">Your first payslip appears once HR locks payroll.</p></Card></div>
  const slip = (m: NonNullable<typeof top>) => { save(fileName('payslip', p.name, m.name) + '.pdf', payslips(s.company.name, m.name, [[p, m.pay]]), 'application/pdf'); setGot([...got, m.name]); say(savedText('Payslip')) }
  return (
    <div className="stack">
      <h1 tabIndex={-1}>Pay</h1>
      <Card className="deep pad">
        <p className="soft small">{top.name}</p>
        <p className="key" style={{ margin: '6px 0 16px' }}>{rupees(top.pay.net)}</p>
        <p className="soft small num">{rupees(top.pay.wages)} earned, {rupees(top.pay.deductions)} taken off</p>
      </Card>
      {!s.locked && <p className="small soft">{PERIOD.name} appears once HR locks payroll.</p>}
      <h3 style={{ marginTop: 8 }}>Payslips</h3>
      <Card>
        <div className="rows enter">
          {months.map((m, i) => (
            <button className="row" key={m.name} style={{ '--i': i, flexWrap: 'nowrap' } as React.CSSProperties} onClick={() => slip(m)} aria-label={`Download the ${m.name} payslip`}>
              <span className="grow"><b>{m.name}</b><p className="num">{rupees(m.pay.net)}</p></span>
              <span className={`chip ${got.includes(m.name) ? 'green' : 'blue'}`}><Icon of={got.includes(m.name) ? Check : Download} /></span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  )
}

/** Follows the finger while held, resists being pulled up, and closes on a flick down. */
function ApplySheet({ open, onOpen, frame }: { open: boolean; onOpen: (o: boolean) => void; frame: React.RefObject<HTMLDivElement | null> }) {
  const drag = useDragControls()
  const me = useMe()
  return (
    <Dialog.Root open={open} onOpenChange={onOpen}>
      <AnimatePresence>
        {open && (
          <Dialog.Portal forceMount container={frame.current}>
            <Dialog.Overlay asChild forceMount><motion.div className="veil" style={{ animation: 'none' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} /></Dialog.Overlay>
            <Dialog.Content asChild forceMount aria-describedby={undefined}>
              <motion.div className="paper-sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%', transition: { duration: 0.2, ease: 'easeIn' } }} transition={{ duration: 0.25, ease: 'easeOut' }}
                drag="y" dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.08, bottom: 1 }} dragMomentum={false}
                onDragEnd={(_, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onOpen(false) }}>
                <div className="grab" onPointerDown={(e) => drag.start(e)}><i /></div>
                <div className="body">
                  <Dialog.Title>Apply for leave</Dialog.Title>
                  <LeaveForm person={me.id} send={(l) => { requestLeave(l, false); onOpen(false); say('Sent to HR') }} />
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  )
}
