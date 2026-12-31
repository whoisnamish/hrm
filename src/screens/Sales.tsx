import { ChevronLeft, ChevronRight, Plus, ReceiptIndianRupee, Target, Trash2, Trophy } from 'lucide-react'
import { useState } from 'react'
import { PERIOD, TODAY } from '@/data/seed'
import { dayMonth, monthName, MONTHS, parse, shiftMonth } from '@/lib/dates'
import { count, first, parseMoney, rupees } from '@/lib/format'
import { addSale, employee, removeSale, SALES_FROM, sellers, setTargets, soldBy, useStore, type Seller } from '@/store'
import { DateField } from '@/ui/calendar'
import { Avatar, Button, Card, CardHead, Drawer, Field, Form, PageHead, Pop, Rolling, say, useMistake } from '@/ui/kit'

const THIS = TODAY.slice(0, 7)

/** HR sets the targets. The Sales team adds what it sold. Both see the same board. */
export function Sales() {
  const s = useStore()
  const hr = s.viewer === 'hr'
  const me = hr ? '' : employee(s)!.id
  const [month, setMonth] = useState(s.sample ? PERIOD.key : THIS)
  const target = s.targets[month] ?? {}
  const people = sellers(s)
  const board = [...people, ...(hr ? gone(s.people, people, (id) => soldBy(s, month, id) > 0) : [])]
    .map((p) => ({ p, sold: soldBy(s, month, p.id), target: target[p.id] ?? 0 })).sort((a, b) => b.sold - a.sold || b.target - a.target)
  const sold = soldBy(s, month)
  const goal = board.reduce((n, x) => n + x.target, 0)
  const mine = board.find((x) => x.p.id === me)
  const list = s.sales.filter((x) => x.day.startsWith(month)).sort((a, b) => b.day.localeCompare(a.day) || b.id - a.id)
  const nameOf = (id: string) => board.find((x) => x.p.id === id)?.p.name ?? 'Someone who left'
  const name = MONTHS[parse(month + '-01').getUTCMonth()]!
  return (
    <div className="stack">
      <PageHead title="Sales" text={hr ? 'You set the targets. The Sales team adds its own sales.' : 'The whole Sales team sees this page.'}>
        {hr ? people.length > 0 && <Targets key={month} month={month} people={people} /> : <AddSale me={me} added={setMonth} />}
      </PageHead>
      <div className="monthpick">
        <Button kind="white" icon={ChevronLeft} aria-label="Earlier month" disabled={month <= shiftMonth(THIS, -5)} onClick={() => setMonth(shiftMonth(month, -1))} />
        <h2 aria-live="polite">{monthName(month)}</h2>
        <Button kind="white" icon={ChevronRight} aria-label="Later month" disabled={month > THIS} onClick={() => setMonth(shiftMonth(month, 1))} />
      </div>
      <div className={mine ? 'halves' : ''}>
        {mine && <Total title="You sold" sold={mine.sold} goal={mine.target} deep none="HR hasn’t set your target yet." />}
        <Total title="The team sold" sold={sold} goal={goal} deep={hr} none="No targets are set for this month." />
      </div>
      <div className="cols">
        <Card>
          <CardHead icon={Trophy} title="The team" />
          <div className="rows">
            {board.map(({ p, sold, target }) => (
              <div key={p.id} className="row seller">
                <Avatar name={p.name} />
                <div className="grow">
                  <div className="sellerline"><b>{p.name}{p.id === me && ' (you)'}</b><b className="num">{rupees(sold)}</b></div>
                  <div className={`goal ${target && sold >= target ? 'met' : ''}`} aria-hidden><i style={{ width: `${target ? Math.min(100, (sold / target) * 100) : 0}%` }} /></div>
                  <p className="num">{target ? `${Math.floor((sold / target) * 100)}% of ${rupees(target)}${sold >= target ? ', target met' : ''}` : 'No target yet'}</p>
                </div>
              </div>
            ))}
            {!board.length && <p className="empty">Nobody is in Sales yet. Choose Sales as someone’s department under People, and they appear here.</p>}
          </div>
        </Card>
        <Card>
          <CardHead icon={ReceiptIndianRupee} title={`Sales in ${name}`}>{list.length > 0 && <span className="right soft small">{count(list.length, 'sale')}</span>}</CardHead>
          <div className="rows">
            {list.map((x) => (
              <div key={x.id} className="row" style={{ flexWrap: 'nowrap' }}>
                <span className="when"><b>{Number(x.day.slice(8))}</b>{name.slice(0, 3)}</span>
                <div className="grow"><b>{x.customer}</b><p>{nameOf(x.person)}{x.note && `. ${x.note}`}</p></div>
                <b className="num">{rupees(x.amount)}</b>
                {(hr || x.person === me) && (
                  <Pop title="Remove this sale?" text={`${x.customer}, ${rupees(x.amount)} on ${dayMonth(x.day)}. It no longer counts for ${x.person === me ? 'you' : first(nameOf(x.person))}.`} trigger={<Button icon={Trash2} aria-label={`Remove the sale to ${x.customer}`} />}>
                    {(close) => <div className="formend"><Button onClick={close}>Keep it</Button><Button kind="dark" onClick={() => { close(); removeSale(x.id); say('Removed') }}>Remove</Button></div>}
                  </Pop>
                )}
              </div>
            ))}
            {!list.length && <p className="empty">{month > THIS ? 'This month hasn’t started.' : 'No sales added yet.'}</p>}
          </div>
        </Card>
      </div>
    </div>
  )
}

/** People who left Sales or the company, but sold something that month. */
const gone = <T extends Seller>(all: T[], now: Seller[], sold: (id: string) => boolean) => all.filter((p) => !now.some((x) => x.id === p.id) && sold(p.id))

function Total({ title, sold, goal, deep, none }: { title: string; sold: number; goal: number; deep?: boolean; none: string }) {
  return (
    <Card className={`pad soldcard ${deep ? 'deep' : ''}`}>
      <span className="soft">{title}</span>
      <span className="key"><Rolling value={sold} format={rupees} /></span>
      <div className={`goal ${goal && sold >= goal ? 'met' : ''}`} aria-hidden><i style={{ width: `${goal ? Math.min(100, (sold / goal) * 100) : 0}%` }} /></div>
      <span className="soft num">{!goal ? none : sold >= goal ? `Target of ${rupees(goal)} met` : `${rupees(goal - sold)} left to reach ${rupees(goal)}`}</span>
    </Card>
  )
}

function Targets({ month, people }: { month: string; people: Seller[] }) {
  const all = useStore((s) => s.targets)
  const [open, setOpen] = useState(false)
  const [f, set] = useState<Record<string, string>>({})
  const m = useMistake()
  const now = all[month] ?? {}
  // A new month starts from the last month's targets.
  const before = all[shiftMonth(month, -1)] ?? {}
  const fresh = !Object.keys(now).length && Object.keys(before).length > 0
  const start = () => { const from = fresh ? before : now; set(Object.fromEntries(people.map((p) => [p.id, from[p.id] ? from[p.id]!.toLocaleString('en-IN') : '']))); m.clear() }
  const send = () => {
    const each: Record<string, number> = {}
    for (const p of people) {
      const text = f[p.id]?.trim() ?? ''
      each[p.id] = parseMoney(text)
      if (text && text !== '0' && !each[p.id]) return m.fail(p.id, 'Enter an amount, such as 5,00,000 or 500k.')
      if (each[p.id]! > 1e11) return m.fail(p.id, 'This amount is too large.')
    }
    setOpen(false)
    setTargets(month, each)
    say('Targets saved')
  }
  return (
    <Drawer open={open} onOpen={(o) => { if (o) start(); setOpen(o) }} title={`Targets for ${monthName(month)}`} text="Each person’s KRA: what they should sell this month." trigger={<Button kind="main" icon={Target}>Set targets</Button>}>
      <Form onSend={send}>
        {fresh && <p className="calc">Filled in from last month. Change what is different, then save.</p>}
        {people.map((p) => <Field key={p.id} label={p.name} name={p.id} value={f[p.id] ?? ''} onChange={(v) => set({ ...f, [p.id]: v })} inputMode="text" placeholder="No target" mistake={m.mistake} />)}
        <div className="formend"><Button kind="dark" type="submit" wide>Save targets</Button></div>
      </Form>
    </Drawer>
  )
}

function AddSale({ me, added }: { me: string; added: (month: string) => void }) {
  const blank = { customer: '', amount: '', day: TODAY, note: '' }
  const [f, set] = useState(blank)
  const m = useMistake()
  return (
    <Pop title="Add a sale" onOpen={(o) => { if (o) { set(blank); m.clear() } }} trigger={<Button kind="main" icon={Plus}>Add a sale</Button>}>
      {(close) => (
        <Form onSend={() => {
          const amount = parseMoney(f.amount)
          if (!f.customer.trim()) return m.fail('customer', 'Enter who bought it.')
          if (!amount) return m.fail('amount', 'Enter the amount, such as 45,000 or 45k.')
          if (amount > 1e11) return m.fail('amount', 'This amount is too large.')
          if (f.day > TODAY) return m.fail('day', 'This day hasn’t come yet.')
          if (f.day < SALES_FROM) return m.fail('day', `Choose ${dayMonth(SALES_FROM)} or later.`)
          close(); addSale({ person: me, day: f.day, amount, customer: f.customer.trim(), note: f.note.trim() }); added(f.day.slice(0, 7)); say('Sale added')
        }}>
          <Field label="Customer" name="customer" value={f.customer} onChange={(customer) => set({ ...f, customer })} maxLength={120} mistake={m.mistake} />
          <Field label="Amount" name="amount" value={f.amount} onChange={(amount) => set({ ...f, amount })} placeholder="45,000" mistake={m.mistake} />
          <DateField label="Day" name="day" value={f.day} onChange={(day) => set({ ...f, day })} mistake={m.mistake} />
          <Field label="Note, if any" name="note" value={f.note} onChange={(note) => set({ ...f, note })} maxLength={300} mistake={m.mistake} />
          <div className="formend"><Button kind="dark" type="submit">Add</Button></div>
        </Form>
      )}
    </Pop>
  )
}
