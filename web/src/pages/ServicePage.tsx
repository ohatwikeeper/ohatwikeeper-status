import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'
import { reason, ago, pct, uptimeColor, useApi, META, type Day, type Inc, type St } from '../lib'
import { BackLink, Badge, Failed, IncidentRows, Loading, Panel, Spark, Stale, Stats, UptimeBars } from '../ui'

interface Detail { id: string; parentId: string | null; nameJa: string; publicUrl: string; affectsJa: string[]; uptime: number | null; days: Day[]; incidents: Inc[]; latest: { status: St; ms: number | null; code: number | null; at: string } | null
  series: { t: number; ms: number | null; bad: number }[]; children: { id: string; nameJa: string; category?: 'system' | 'page' | 'api' }[] }

const CATS = [['system', 'システム'], ['page', '個別ページ'], ['api', 'API']] as const
const RANGES = [{ d: 30, l: '30日' }, { d: 90, l: '90日' }, { d: 365, l: '1年' }, { d: 3650, l: '全期間' }] as const

/** 全期間は棒が多すぎるので月単位にまとめる */
function monthly(days: Day[]): Day[] {
  const m = new Map<string, Day>()
  for (const d of days) { const k = d.date.slice(0, 7); const x = m.get(k) ?? { date: k, total: 0, ok: 0, uptime: null }; x.total += d.total; x.ok += d.ok; m.set(k, x) }
  return [...m.values()].map((x) => ({ ...x, uptime: x.total ? (x.ok / x.total) * 100 : null }))
}

export default function ServicePage() {
  const { id, sub } = useParams()
  const [range, setRange] = useState<number>(90)
  const sel = sub ? `${id}-${sub}` : null
  const root = useApi<Detail>(`/api/services/${id}?days=1`, true)
  const { data, err, at, current } = useApi<Detail>(`/api/services/${sel ?? id}?days=${range}`, true)
  if (root.data?.parentId) return <Navigate to={`/s/${root.data.parentId}/${root.data.id.slice(root.data.parentId.length + 1)}`} replace />
  if (err && !current) return <Failed />
  if (!data || !root.data) return <Loading />
  const kids = root.data.children
  const all = range > 365
  const cur = data.latest
  const why = cur && reason(cur.status, cur.code, cur.ms)
  return (
    <div className={`transition-opacity ${current ? '' : 'opacity-50'}`}>
      {err && <Stale at={at} />}
      <BackLink to="/">一覧へ</BackLink>
      <header className="mt-1 mb-4">
        <h1 className="text-2xl leading-8 font-bold tracking-tight">{data.nameJa}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          {cur && <Badge status={cur.status} />}
          <a href={data.publicUrl} target="_blank" rel="noopener noreferrer" className="link inline-flex min-h-6 items-center gap-1 text-[13px] break-all">{data.publicUrl.replace(/^https?:\/\//, '')}<ExternalLink aria-hidden className="size-3 flex-none" /></a>
        </div>
        {why && <p className={`mt-1 text-sm ${META[cur.status].text}`}>{why}</p>}
      </header>
      <Stats cols="grid-cols-3" items={[['稼働率', pct(data.uptime)], ['応答時間', cur?.ms != null ? `${cur.ms}ms` : '—'], ['最終チェック', cur ? ago(cur.at) : '—']]} />
      {kids.length > 0 && <nav aria-label="表示する範囲" className="panel mb-4 space-y-3 p-4">
        {[['', '', [{ id: '', nameJa: `${root.data.nameJa} 全体` }]], ...CATS.map(([k, l]) => [k, l, kids.filter((c) => (c.category ?? 'page') === k)] as const)].filter(([, , l]) => l.length).map(([k, l, list]) => (
          <div key={k as string}>
            {l && <h2 className="mb-1.5 text-xs font-semibold text-muted">{l as string}</h2>}
            <div className="flex flex-wrap gap-1.5">{(list as { id: string; nameJa: string }[]).map((c) => { const on = (sel ?? '') === c.id
              return <Link key={c.id} replace to={c.id ? `/s/${id}/${c.id.slice(id!.length + 1)}` : `/s/${id}`} aria-current={on ? 'true' : undefined}
                className={`inline-flex min-h-8 items-center rounded-lg border px-2.5 text-xs leading-4 transition-colors active:scale-[.97] ${on ? 'border-accent bg-accent/12 font-semibold text-accent' : 'border-line hover:bg-subtle'}`}>{c.nameJa}</Link> })}</div>
          </div>))}
      </nav>}
      <Panel className="mb-4 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">稼働率の推移</h2>
          <div role="group" aria-label="表示期間" className="grid w-full grid-cols-4 gap-0.5 rounded-lg bg-subtle p-0.5 sm:w-auto">
            {RANGES.map((r) => <button key={r.d} type="button" aria-pressed={range === r.d} onClick={() => setRange(r.d)}
              className={`h-7 cursor-pointer rounded-md px-3 text-xs leading-4 whitespace-nowrap transition-colors active:scale-[.97] ${range === r.d ? 'bg-card font-semibold text-fg shadow-sm' : 'text-text2 hover:text-fg'}`}>{r.l}</button>)}
          </div></div>
        {all ? <UptimeMonths days={monthly(data.days)} /> : <UptimeBars key={range} days={data.days} count={range} rest="日付を選ぶと詳細" tall serviceId={data.id} />}
      </Panel>
      <Panel className="mb-4 p-4"><h2 className="mb-1 text-sm font-semibold">応答時間(直近48時間)</h2><Spark points={data.series} from={Date.now() - 48 * 3600_000} to={Date.now()} step={900_000} /></Panel>
      {data.affectsJa.length > 0 && <Panel className="mb-4 p-4"><h2 className="mb-2 text-sm font-semibold">障害時に影響する範囲</h2><ul className="list-inside list-disc space-y-1 text-sm text-text2">{data.affectsJa.map((a) => <li key={a}>{a}</li>)}</ul></Panel>}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-2"><h2 className="text-sm font-semibold">障害履歴</h2><Link to={`/incidents?service=${data.id}`} className="link inline-flex h-8 items-center text-xs">すべて見る</Link></div>
        {data.incidents.length === 0 ? <p className="py-8 text-center text-sm text-muted">記録されている障害はありません</p> : <IncidentRows items={data.incidents.slice(0, 8)} serviceId={data.id} />}
      </Panel>
    </div>
  )
}

function UptimeMonths({ days }: { days: Day[] }) {
  return (
    <ul className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
      {days.map((d) => (
        <li key={d.date} className="rounded-md border-b-[3px] bg-subtle px-2 pt-1.5 pb-1 text-center text-[11px] leading-4" style={{ borderColor: uptimeColor(d.uptime) }}>
          <span className="tnum block text-muted">{d.date.slice(2).replace('-', '/')}</span><span className="tnum font-semibold">{pct(d.uptime)}</span></li>
      ))}
    </ul>
  )
}
