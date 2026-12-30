import { ArrowDownRight, ArrowUpRight, ChevronDown, CircleAlert, Equal, Lock, PieChart, TrendingUp, Users } from 'lucide-react'
import { useState } from 'react'
import { Split, Trend } from '@/charts/charts'
import { EARLIER_MONTHS, PERIOD } from '@/data/seed'
import { MONTHS } from '@/lib/dates'
import { rupees } from '@/lib/format'
import { go } from '@/router'
import { explain, lastTotal, lockPayroll, missingBank, onPayroll, total, useStore, type Look } from '@/store'
import { Avatar, Button, Card, CardHead, Chip, Confirm, Icon, PageHead, Reveal, Rolling, say, Tag } from '@/ui/kit'
import { Working } from '@/ui/payslip'

export function Check() {
  const s = useStore()
  const [all, setAll] = useState(false)
  const people = onPayroll(s)
  const looks = people.map((p) => explain(s, p))
  const size = (l: Look) => (l.diff === null ? Infinity : Math.abs(l.diff))
  const fix = looks.filter((l) => l.problems.length)
  const changed = looks.filter((l) => !l.problems.length && size(l) >= 300).sort((a, b) => size(b) - size(a))
  const same = looks.filter((l) => !fix.includes(l) && !changed.includes(l))
  const net = total(s)
  const before = lastTotal(s)
  const diff = net - before
  const sum = (f: (l: Look) => number) => looks.reduce((n, l) => n + f(l), 0)
  const noBank = people.filter(missingBank)
  const months = [...EARLIER_MONTHS, { month: '2026-11', net: before, people: 23 }, { month: PERIOD.key, net, people: people.length }]
  return (
    <div className="stack">
      <PageHead title="Check" text={s.locked ? 'Payroll is locked. These figures are final.' : 'Only salaries that need a look are open below.'}>
        {!s.locked && (
          <Confirm trigger={<Button kind="main" icon={Lock}>Lock payroll</Button>} icon={Lock} title={`Lock ${PERIOD.name} payroll?`} yes="Lock payroll" no="Not yet" onYes={() => { lockPayroll(); say('Payroll locked'); go('month', 'pay') }}>
            <p className="soft">{people.length} people, {rupees(net)}. This can’t be undone. Later mistakes are fixed with a hold or a correction.</p>
            {noBank.length > 0 && <p style={{ marginTop: 12 }}>{noBank.map((p) => p.name).join(' and ')} will stay on hold until there is a bank account.</p>}
          </Confirm>
        )}
      </PageHead>
      <div className="cols">
        <Card>
          <CardHead icon={TrendingUp} title={`To pay for ${PERIOD.name}`}><span className="right"><Tag tone="" icon={diff >= 0 ? ArrowUpRight : ArrowDownRight}>{rupees(Math.abs(diff))} {diff >= 0 ? 'more' : 'less'} than {PERIOD.previous}</Tag></span></CardHead>
          <div style={{ padding: '0 24px 16px' }}>
            <p className="key" style={{ marginBottom: 16 }}><Rolling value={net} format={rupees} /></p>
            <Trend points={months.map((m) => { const name = MONTHS[Number(m.month.slice(5)) - 1]!; return { label: name.slice(0, 3), name, value: m.net, note: `${m.people} people` } })} />
          </div>
        </Card>
        <Card className="deep pad pairs" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
          <div className="cardhead"><span className="chip glass"><Icon of={PieChart} /></span><h3>Where it goes</h3></div>
          <p className="key"><Rolling value={sum((l) => l.pay.wages + l.pay.reimbursement)} format={rupees} /></p>
          <p className="soft small" style={{ margin: '8px 0 24px' }}>earned before deductions</p>
          <div style={{ marginTop: 'auto' }}>
            <Split light parts={[
              { name: 'To people', value: net, shown: rupees(net), colour: '#fff' },
              { name: 'PF and ESI', value: sum((l) => l.pay.pf + l.pay.esi), shown: rupees(sum((l) => l.pay.pf + l.pay.esi)), colour: '#ffffffa6' },
              { name: 'Taxes', value: sum((l) => l.pay.tds + l.pay.professionalTax), shown: rupees(sum((l) => l.pay.tds + l.pay.professionalTax)), colour: '#ffffff70' },
              { name: 'Advances', value: sum((l) => l.pay.recovery), shown: rupees(sum((l) => l.pay.recovery)), colour: '#ffffff45' },
            ]} />
          </div>
        </Card>
      </div>
      {fix.length > 0 && (
        <Card>
          <CardHead icon={CircleAlert} tone="red" title="Fix first"><Tag tone="red">{fix.length}</Tag></CardHead>
          <div className="rows enter">{fix.map((l, i) => <LookRow key={l.person.id} look={l} index={i} />)}</div>
        </Card>
      )}
      {changed.length > 0 && (
        <Card>
          <CardHead icon={Users} title={`Changed since ${PERIOD.previous}`}><Tag>{changed.length}</Tag></CardHead>
          <div className="rows enter">{changed.map((l, i) => <LookRow key={l.person.id} look={l} index={i} />)}</div>
        </Card>
      )}
      <Card>
        <button className="cardhead press" style={{ width: '100%', paddingBottom: 20 }} aria-expanded={all} onClick={() => setAll(!all)}>
          <Chip icon={Equal} /><h3>Almost the same</h3><Tag>{same.length}</Tag>
          <span className="right" style={{ display: 'grid', transition: 'transform .2s', transform: all ? 'rotate(180deg)' : 'none' }}><Icon of={ChevronDown} /></span>
        </button>
        <Reveal open={all}><div className="rows">{same.map((l, i) => <LookRow key={l.person.id} look={l} index={i} />)}</div></Reveal>
      </Card>
    </div>
  )
}

function LookRow({ look: { person: p, pay, diff, reasons, problems }, index }: { look: Look; index: number }) {
  const s = useStore()
  const openExtra = () => go('month', 'extras', String(s.extras.find((e) => e.person === p.id && e.type === 'Advance recovery')?.id ?? ''))
  return (
    <div className="row" style={{ '--i': index } as React.CSSProperties}>
      <Avatar name={p.name} />
      <div className="grow">
        <b>{p.name}</b>
        {problems.map((b) => <p className="bad" key={b.text}>{b.text}</p>)}
        {reasons.map((t) => <p key={t}>{t}</p>)}
      </div>
      <div className="actions">
      {!s.locked && problems.map((b) => <Button key={b.text} onClick={() => (b.to === 'person' ? go('people', p.id, 'bank') : openExtra())}>{b.action}</Button>)}
      <Working person={p} pay={pay} trigger={<Button aria-label={`How ${p.name}’s salary was worked out`}>Working</Button>} />
      </div>
      <div className="amount num"><b>{rupees(pay.net)}</b><span className="small soft">{diff === null ? 'New this month' : Math.abs(diff) < 1 ? 'No change' : `${diff > 0 ? '+' : ''}${rupees(diff)}`}</span></div>
    </div>
  )
}
