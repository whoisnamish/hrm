import { ArrowDownRight, ArrowUpRight, ChevronDown, CircleAlert, Download, Equal, Table2, Lock, PieChart, TrendingUp, Users } from 'lucide-react'
import { useState } from 'react'
import { Split, Trend } from '@/charts/charts'
import { PERIOD } from '@/data/seed'
import { MONTHS } from '@/lib/dates'
import { fileName, PAY_COLUMNS, salaryRows, saveCsv, savedText } from '@/lib/files'
import { rupees } from '@/lib/format'
import { go } from '@/router'
import { belowZero, earlierMonths, explain, lastTotal, lockPayroll, missingBank, onPayroll, salary, total, useStore, type Look } from '@/store'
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
  const minus = belowZero(s)
  const earlier = earlierMonths(s)
  const months = [...earlier, { month: PERIOD.key, net, people: people.length }]
  return (
    <div className="stack">
      <PageHead title="Check" text={s.locked ? 'Payroll is locked. These figures are final.' : s.attendanceLocked ? minus.length ? `${minus.map((p) => p.name).join(' and ')} would get less than zero. Change the extras first.` : 'Only salaries that need a look are open below.' : 'An early look. Lock attendance first to make it final.'}>
        {!s.locked && (
          <Confirm trigger={<Button kind="main" icon={Lock} disabled={!s.attendanceLocked || minus.length > 0}>Lock payroll</Button>} icon={Lock} title={`Lock ${PERIOD.name} payroll?`} yes="Lock payroll" no="Not yet" onYes={() => { lockPayroll(); say('Payroll locked'); go('payroll', 'pay') }}>
            <p className="soft">{people.length} people, {rupees(net)}. This can’t be undone. Later mistakes are fixed with a hold or a correction.</p>
            {noBank.length > 0 && <p style={{ marginTop: 12 }}>{noBank.map((p) => p.name).join(' and ')} will stay on hold until there is a bank account.</p>}
          </Confirm>
        )}
      </PageHead>
      <div className="cols">
        <Card>
          <CardHead icon={TrendingUp} title={`To pay for ${PERIOD.name}`}><span className="right">{before > 0 && <Tag tone="" icon={diff >= 0 ? ArrowUpRight : ArrowDownRight}>{rupees(Math.abs(diff))} {diff >= 0 ? 'more' : 'less'} than {PERIOD.previous}</Tag>}</span></CardHead>
          <div style={{ padding: '0 24px 16px' }}>
            <p className="key" style={{ marginBottom: 16 }}><Rolling value={net} format={rupees} /></p>
            {months.length > 1 && <Trend points={months.map((m) => { const name = MONTHS[Number(m.month.slice(5)) - 1]!; return { label: name.slice(0, 3), name, value: m.net, note: `${m.people} people` } })} />}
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
          <CardHead icon={Users} title={before > 0 ? `Changed since ${PERIOD.previous}` : 'First month here'}><Tag>{changed.length}</Tag></CardHead>
          <div className="rows enter">{changed.map((l, i) => <LookRow key={l.person.id} look={l} index={i} />)}</div>
        </Card>
      )}
      {same.length > 0 && <Card>
        <button className="cardhead press" style={{ width: '100%', paddingBottom: 20 }} aria-expanded={all} onClick={() => setAll(!all)}>
          <Chip icon={Equal} /><h3>Almost the same</h3><Tag>{same.length}</Tag>
          <span className="right" style={{ display: 'grid', transition: 'transform .2s', transform: all ? 'rotate(180deg)' : 'none' }}><Icon of={ChevronDown} /></span>
        </button>
        <Reveal open={all}><div className="rows">{same.map((l, i) => <LookRow key={l.person.id} look={l} index={i} />)}</div></Reveal>
      </Card>}
      <Breakup />
    </div>
  )
}

/** Every salary, part by part. The parts always add up to the pay earned. */
function Breakup() {
  const s = useStore()
  const list = onPayroll(s).map((p) => ({ p, m: salary(s, p) }))
  // A column nobody uses this month is only noise.
  const columns = PAY_COLUMNS.filter((c) => list.some(({ m }) => c.of(m)))
  const show = (c: (typeof PAY_COLUMNS)[number], n: number) => (c.money === false ? n : n ? rupees(n) : '–')
  return (
    <Card>
      <CardHead icon={Table2} title="Salary breakup"><span className="right"><Button icon={Download} onClick={() => { saveCsv(fileName('salaries', PERIOD.label), salaryRows(list.map(({ p, m }) => [p, m]))); say(savedText('Salary breakup')) }}>Export CSV</Button></span></CardHead>
      <div className="sheetwrap" tabIndex={0} role="region" aria-label="Salary breakup">
        <table className="bal money">
          <thead><tr><th>Name</th>{columns.map((c) => <th key={c.name}>{c.name}</th>)}</tr></thead>
          <tbody>{list.map(({ p, m }) => <tr key={p.id}><th scope="row">{p.name}</th>{columns.map((c) => <td key={c.name}>{show(c, c.of(m))}</td>)}</tr>)}</tbody>
          <tfoot><tr><th scope="row">Everyone</th>{columns.map((c) => <td key={c.name}>{c.money === false ? '' : show(c, list.reduce((n, { m }) => n + c.of(m), 0))}</td>)}</tr></tfoot>
        </table>
      </div>
    </Card>
  )
}

function LookRow({ look: { person: p, pay, diff, reasons, problems }, index }: { look: Look; index: number }) {
  const s = useStore()
  const openExtra = () => go('payroll', 'extras', String(s.extras.find((e) => e.person === p.id && e.type === 'Advance recovery')?.id ?? ''))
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
      <Working person={p} pay={pay} draft={!s.locked} download={!s.locked} trigger={<Button aria-label={`${p.name}’s ${s.locked ? '' : 'draft '}payslip`}>{s.locked ? 'Payslip' : 'Draft payslip'}</Button>} />
      </div>
      <div className="amount num"><b>{rupees(pay.net)}</b><span className="small soft">{diff === null ? 'No earlier month' : Math.abs(diff) < 1 ? 'No change' : `${diff > 0 ? '+' : ''}${rupees(diff)}`}</span></div>
    </div>
  )
}
