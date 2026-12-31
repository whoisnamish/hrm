import { ArrowLeft, ChevronRight, Eye, Lightbulb, MessageCircle, Sparkles, ThumbsUp, type LucideIcon } from 'lucide-react'
import { PERIOD } from '@/data/seed'
import { insights, type Insight, type InsightKind } from '@/insights'
import { go } from '@/router'
import { useStore } from '@/store'
import { Button, Card, CardHead, Icon, PageHead } from '@/ui/kit'

const GROUPS: { kind: InsightKind; name: string; icon: LucideIcon }[] = [
  { kind: 'act', name: 'Talk about these', icon: MessageCircle },
  { kind: 'good', name: 'Going well', icon: ThumbsUp },
  { kind: 'watch', name: 'Good to know', icon: Eye },
]

const Line = ({ i }: { i: Insight }) => (
  <button className="row insight" onClick={() => go(i.to[0], i.to[1])}>
    <span className="grow"><b>{i.title}</b><p>{i.why}</p>{i.next && <p className="try"><Icon of={Lightbulb} />{i.next}</p>}</span><Icon of={ChevronRight} />
  </button>
)

export function Insights() {
  const found = insights(useStore())
  const groups = GROUPS.map((g) => ({ ...g, list: found.filter((i) => i.kind === g.kind) })).filter((g) => g.list.length)
  return (
    <div className="stack">
      <div><Button kind="white" icon={ArrowLeft} onClick={() => go('month', '', '', -1)}>Overview</Button></div>
      <PageHead title="Insights" text={`Worked out from your attendance, pay, leave and people in ${PERIOD.name}. Click one to see where it comes from.`} />
      <div className="insights">
        {[groups.filter((g) => g.kind !== 'watch'), groups.filter((g) => g.kind === 'watch')].map((side, n) => side.length > 0 && (
          <div key={n}>{side.map((g) => (
            <Card key={g.kind}>
              <CardHead icon={g.icon} title={g.name} />
              <div className="rows">{g.list.map((i) => <Line key={i.key} i={i} />)}</div>
            </Card>
          ))}</div>
        ))}
      </div>
      {!found.length && <Card className="pad"><p className="empty">Nothing yet. Insights appear once there are people and some marked days.</p></Card>}
    </div>
  )
}

/** The first few, on the overview. */
export function InsightsCard() {
  const found = insights(useStore())
  if (!found.length) return null
  return (
    <Card className="iris insightcard">
      <CardHead icon={Sparkles} title="Insights"><span className="right"><Button kind="white" onClick={() => go('month', 'insights', '', 1)}>See all {found.length}</Button></span></CardHead>
      <div className="three">
        {found.slice(0, 3).map((i) => <div key={i.key}><b>{i.title}</b><p className="soft small">{i.why}</p></div>)}
      </div>
    </Card>
  )
}
