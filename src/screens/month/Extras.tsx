import { ArrowDownLeft, ArrowUpRight, Coins, Plus, Trash2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Ring } from '@/charts/charts'
import { PERIOD } from '@/data/seed'
import { parseMoney, rupees } from '@/lib/format'
import { go, useRoute } from '@/router'
import { findPerson, finishExtras, onPayroll, removeExtra, saveExtra, useStore } from '@/store'
import type { Extra, ExtraType } from '@/types'
import { Avatar, Button, Card, CardHead, Field, Form, Icon, PageHead, Pop, Rolling, say, Select, useMistake } from '@/ui/kit'

const TYPES: ExtraType[] = ['Incentive', 'Arrears', 'Reimbursement', 'TDS', 'Advance recovery', 'Overpaid earlier']
const takesAway = (t: ExtraType) => t === 'TDS' || t === 'Advance recovery' || t === 'Overpaid earlier'

export function Extras() {
  const s = useStore()
  const locked = !!s.locked
  const sum = (away: boolean) => s.extras.filter((e) => takesAway(e.type) === away).reduce((n, e) => n + e.amount, 0)
  const owed = s.extras.filter((e) => e.owed)
  return (
    <div className="stack">
      <PageHead title="Extras" text={`One-time amounts for ${PERIOD.name}. Skip this if there are none.`}>
        {!locked && <Button kind="main" onClick={() => { finishExtras(); go('payroll', 'check') }}>Check salaries</Button>}
      </PageHead>
      <div className="cols">
        <Card>
          <CardHead icon={Coins} title="Added so far">
            {!locked && <span className="right"><ExtraForm trigger={<Button kind="dark" icon={Plus}>Add extra</Button>} /></span>}
          </CardHead>
          <div className="rows enter">
            {s.extras.map((e, i) => <ExtraRow key={e.id} extra={e} index={i} locked={locked} />)}
            {!s.extras.length && <p className="empty">No extras this month.</p>}
          </div>
        </Card>
        <div className="stack">
          <Card className="deep pad">
            <div className="cardhead"><span className="chip glass"><Icon of={ArrowUpRight} /></span><h3>Added to pay</h3></div>
            <p className="key"><Rolling value={sum(false)} format={rupees} /></p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 24 }}>
              <span className="chip glass"><Icon of={ArrowDownLeft} /></span>
              <div><p className="soft small">Taken from pay</p><b><Rolling value={sum(true)} format={rupees} /></b></div>
            </div>
          </Card>
          {owed.length > 0 && (
            <Card>
              <CardHead icon={Wallet} title="Advances" />
              <div className="rows">
                {owed.map((e) => {
                  const rest = Math.max(0, e.owed! - e.amount)
                  return (
                    <div className="row" key={e.id} style={{ flexWrap: 'nowrap' }}>
                      <Ring part={1 - rest / e.owed!} size={48} width={5}><span className="small num">{Math.round((1 - rest / e.owed!) * 100)}%</span></Ring>
                      <div className="grow"><b>{findPerson(s, e.person).name}</b><p>{rupees(rest)} left after this month</p></div>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
          <p className="small soft" style={{ padding: '0 8px' }}>Recoveries come from each person’s advance. Income tax repeats from last month. Late leave and raises dated back are added by themselves.</p>
        </div>
      </div>
    </div>
  )
}

function ExtraRow({ extra: e, index, locked }: { extra: Extra; index: number; locked: boolean }) {
  const s = useStore()
  // Arriving from a warning on Check opens the amount that needs changing.
  const target = useRoute((r) => r.route.extra) === String(e.id)
  const row = (
    <button className="row" disabled={locked} style={{ '--i': index, flexWrap: 'nowrap' } as React.CSSProperties}>
      <Avatar name={findPerson(s, e.person).name} />
      <span className="grow"><b>{findPerson(s, e.person).name}</b><p>{e.type}</p></span>
      <b className="num">{takesAway(e.type) ? '−' : '+'}{rupees(e.amount)}</b>
    </button>
  )
  return locked ? row : <ExtraForm extra={e} trigger={row} startOpen={target} />
}

function ExtraForm({ trigger, extra, startOpen }: { trigger: React.ReactNode; extra?: Extra; startOpen?: boolean }) {
  const s = useStore()
  const [open, setOpen] = useState(!!startOpen)
  const [person, setPerson] = useState(extra?.person ?? '')
  const [type, setType] = useState<string>(extra?.type ?? 'Incentive')
  const [amount, setAmount] = useState(extra ? extra.amount.toLocaleString('en-IN') : '')
  const m = useMistake()
  const onOpen = (o: boolean) => {
    setOpen(o)
    if (!o) return
    setPerson(extra?.person ?? ''); setType(extra?.type ?? 'Incentive'); setAmount(extra ? extra.amount.toLocaleString('en-IN') : ''); m.clear()
  }
  const send = () => {
    const n = parseMoney(amount)
    if (!person) return m.fail('person', 'Choose a person.')
    if (!n) return m.fail('amount', 'Enter an amount, such as 5,000 or 5k.')
    saveExtra({ id: extra?.id, person, type: type as ExtraType, amount: n })
    setOpen(false)
    say('Saved')
  }
  return (
    <Pop trigger={trigger} title={extra ? 'Change extra' : 'Add extra'} open={open} onOpen={onOpen}>
      <Form onSend={send}>
        <Select label="Person" name="person" value={person} onChange={setPerson} placeholder="Choose a person" options={onPayroll(s).map((p) => ({ value: p.id, name: p.name, face: true }))} mistake={m.mistake} />
        <Select label="Type" name="type" value={type} onChange={setType} options={TYPES.map((t) => ({ value: t, name: t }))} />
        <Field label="Amount" name="amount" value={amount} onChange={setAmount} inputMode="decimal" placeholder="5,000" mistake={m.mistake} />
        <div className="formend">
          {extra && <Button icon={Trash2} onClick={() => { setOpen(false); removeExtra(extra.id); say('Removed') }}>Remove</Button>}
          <Button kind="dark" type="submit">Save</Button>
        </div>
      </Form>
    </Pop>
  )
}
