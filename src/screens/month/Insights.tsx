import { ArrowLeft, ArrowRight, ChartBar, ChevronRight, Eye, Lightbulb, MessageCircle, Sparkles, Table2, ThumbsUp, TrendingUp, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Trend } from '@/charts/charts'
import { PERIOD } from '@/data/seed'
import { detail, type Table } from '@/insight-detail'
import { insights, type Insight, type InsightKind } from '@/insights'
import { go } from '@/router'
import { useStore } from '@/store'
import { Button, Card, CardHead, Icon, PageHead } from '@/ui/kit'
import { ByDay } from './Attendance'

const GROUPS: { kind: InsightKind; name: string; icon: LucideIcon }[] = [
  { kind: 'act', name: 'Talk about these', icon: MessageCircle },
  { kind: 'watch', name: 'Good to know', icon: Eye },
  { kind: 'good', name: 'Going well', icon: ThumbsUp },
]
const open = (key: string) => go('month', 'insights', key, 1)

const Line = ({ i }: { i: Insight }) => (
  <button className="row insight" onClick={() => open(i.key)}>
    <span className="grow"><b>{i.title}</b><p>{i.why}</p></span><Icon of={ChevronRight} />
  </button>
)

export function Insights() {
  const found = insights(useStore())
  const groups = GROUPS.map((g) => ({ ...g, list: found.filter((i) => i.kind === g.kind) })).filter((g) => g.list.length)
  return (
    <div className="stack">
      <div><Button kind="white" icon={ArrowLeft} onClick={() => go('month', '', '', -1)}>Overview</Button></div>
      <PageHead title="Insights" text={`Worked out from your attendance, pay, leave and people in ${PERIOD.name}. Click one to see the numbers behind it.`} />
      <div className="insights">
        {groups.map((g) => (
          <Card key={g.kind} className={g.kind}>
            <CardHead icon={g.icon} title={g.name} />
            <div className="rows">{g.list.map((i) => <Line key={i.key} i={i} />)}</div>
          </Card>
        ))}
      </div>
      {!found.length && <Card className="pad"><p className="empty">Nothing yet. Insights appear once there are people and some marked days.</p></Card>}
    </div>
  )
}

/** One insight, with everything it was worked out from. */
export function InsightPage({ id }: { id: string }) {
  const s = useStore()
  const i = insights(s).find((x) => x.key === id)
  const d = i && detail(s, i)
  const back = <div><Button kind="white" icon={ArrowLeft} onClick={() => go('month', 'insights', '', -1)}>All insights</Button></div>
  if (!i || !d) return <div className="stack">{back}<PageHead title="This is no longer the case" text="The numbers have changed since, so this insight is gone." /></div>
  const most = Math.max(1, ...(d.bars?.list.map((b) => b.value) ?? []))
  return (
    <div className="stack finding">
      {back}
      <PageHead title={i.title} text={i.why}><Button kind="main" icon={ArrowRight} onClick={() => go(i.to[0], i.to[1])}>{d.open}</Button></PageHead>
      <Card>
        <div className="facts">{d.facts.map((f) => <div key={f.name}><p className="soft small">{f.name}</p><p className="key">{f.value}</p>{f.note && <p className="soft small">{f.note}</p>}</div>)}</div>
        {i.next && <p className="try"><Icon of={Lightbulb} />{i.next}</p>}
      </Card>
      {d.chart === 'days' ? <ByDay /> : d.chart && <Card><CardHead icon={TrendingUp} title={d.chart.title} /><div style={{ padding: '8px 24px 20px' }}><Trend points={d.chart.points} /></div></Card>}
      {d.bars && (
        <Card style={{ paddingBottom: 16 }}>
          <CardHead icon={ChartBar} title={d.bars.title} />
          {d.bars.list.map((b) => <div className="share" key={b.name}><span>{b.name}</span><span className="meter" aria-hidden><i style={{ width: `${(b.value / most) * 100}%` }} /></span><b className="num">{b.shown}</b></div>)}
        </Card>
      )}
      <div className={`tables ${d.tables.length > 1 ? 'pair' : ''}`}>{d.tables.map((t) => <Numbers key={t.title} table={t} />)}</div>
      <p className="soft small how">How this is worked out: {d.how}</p>
    </div>
  )
}

const FEW = 6
/** Long lists start short. Names with a page of their own open it. */
function Numbers({ table: { title, heads, lines, foot } }: { table: Table }) {
  const [all, setAll] = useState(false)
  // One or two hidden lines would not be worth a button.
  const long = lines.length > FEW + 2
  const look = (n: number) => (heads[n]!.words ? `text ${heads[n]!.name === 'Why' ? 'long' : ''}` : '')
  return (
    <Card>
      <CardHead icon={Table2} title={title} />
      <div className="sheetwrap" tabIndex={0} role="region" aria-label={title}>
        <table className="bal money">
          <thead><tr>{heads.map((h, n) => <th key={h.name} className={look(n)}>{h.name}</th>)}</tr></thead>
          <tbody>
            {(long && !all ? lines.slice(0, FEW) : lines).map((l) => (
              <tr key={l.person ?? l.name}>
                <th scope="row">{l.person ? <button className="link" onClick={() => go('people', l.person)}>{l.name}</button> : l.name}</th>
                {l.cells.map((c, n) => <td key={heads[n + 1]!.name} className={look(n + 1)}>{c}</td>)}
              </tr>
            ))}
          </tbody>
          {foot && <tfoot><tr><th scope="row">Together</th>{foot.map((c, n) => <td key={heads[n + 1]!.name}>{c}</td>)}</tr></tfoot>}
        </table>
      </div>
      {long && <div className="showall"><Button aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${lines.length}`}</Button></div>}
    </Card>
  )
}

/** Opens the insight behind a chart, when there is one. */
export function Why({ of }: { of: string[] }) {
  const found = insights(useStore())
  const key = of.find((k) => found.some((i) => i.key === k))
  return key ? <span className="right"><Button onClick={() => open(key)}>See more</Button></span> : null
}

/** The first few, on the overview. */
export function InsightsCard() {
  const found = insights(useStore())
  if (!found.length) return null
  return (
    <Card className="iris insightcard">
      <CardHead icon={Sparkles} title="Insights"><span className="right"><Button kind="white" onClick={() => go('month', 'insights', '', 1)}>See all {found.length}</Button></span></CardHead>
      <div className="three">
        {found.slice(0, 3).map((i) => <button key={i.key} className="press" onClick={() => open(i.key)}><span className="grow"><b>{i.title}</b><p className="soft small">{i.why}</p></span><Icon of={ChevronRight} /></button>)}
      </div>
    </Card>
  )
}
