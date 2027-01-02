import { Fragment } from 'react'
import ServicePicker from '../ServicePicker'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Pagination } from '../arc/pagination'
import { cause, facts, type CheckDetail, reason, fmtDt, fmtDtFull, fmtMin, useApi, META, type Inc, type Part, type St } from '../lib'
import { BackLink, Badge, CheckTable, Dot, Failed, Loading, Panel, Stale, Stats } from '../ui'

interface Svc { id: string; nameJa: string; parentId: string | null; status?: St }

export function IncidentList() {
  const [q, setQ] = useSearchParams()
  const page = Number(q.get('page')) || 1, sid = q.get('service') ?? ''
  const { data, err, at, current } = useApi<{ total: number; page: number; per: number; items: Inc[]; ongoing: number }>(`/api/incidents?page=${page}${sid ? `&service=${sid}` : ''}`, true)
  const { data: st } = useApi<{ services: Svc[] }>('/api/status?days=1')
  if (err && !data) return <Failed />
  if (!data) return <Loading />
  const name = (id: string) => st?.services.find((s) => s.id === id)?.nameJa ?? id
  const pages = Math.max(1, Math.ceil(data.total / data.per))
  const go = (p: number) => setQ((o) => { const n = new URLSearchParams(o); n.set('page', String(p)); return n })
  return (
    <>
      {err && current && <Stale at={at} />}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div><h1 className="text-2xl leading-8 font-bold tracking-tight">障害履歴</h1><p className="tnum mt-1 min-h-5 text-sm text-text2">{current && <>{data.total}件{data.ongoing > 0 && <span className="font-medium text-bad">・{data.ongoing}件が継続中</span>}</>}</p></div>
        <ServicePicker items={st?.services ?? []} value={sid} onChange={(v) => setQ(v ? { service: v } : {})} />
      </div>
      {!current ? (err ? <Failed /> : <Loading />) : <Panel className="overflow-hidden">
        {data.items.length === 0 ? <p className="py-16 text-center text-sm text-muted">記録されている障害はありません</p> :
          <ul className="divide-y divide-line">{data.items.map((i) => (
            <li key={i.id}><Link to={`/incidents/${i.id}${sid ? `?service=${sid}` : ''}`} className="block px-4 py-3 transition-colors hover:bg-subtle">
              <span className="flex items-start justify-between gap-3"><span className="min-w-0 text-sm leading-5 font-medium">{name(i.serviceId)}<Others n={i.services.length - 1} /></span><Badge status={i.severity} past={!!i.endedAt} /></span>
              <span className="tnum mt-0.5 flex justify-between gap-3 text-xs leading-5 text-muted"><span>{fmtDt(i.startedAt)}</span><span>{i.endedAt ? fmtMin(i.minutes) : '継続中'}</span></span></Link></li>))}</ul>}
      </Panel>}
      {current && pages > 1 && <div className="mt-4 flex justify-center"><Pagination page={page} pageCount={pages} onPageChange={go} label="ページ送り" /></div>}
    </>
  )
}

/** 代表のページに続けて、ほかに影響したページの数を出す */
const Others = ({ n }: { n: number }) => (n > 0 ? <span className="tnum font-normal whitespace-nowrap text-text2"> ほか{n}ページ</span> : null)

interface Page extends Part { nameJa: string; parentId: string | null }
interface Detail extends Inc { service: { id: string; nameJa: string }; services: Page[]; shown: string; timeline: { at: string; status: St; ms: number | null; code: number | null; detail: CheckDetail | null }[] }

/** 影響したページ。サービスごとに分けて並べ、選んだページの記録を下に出す */
function Affected({ id, pages, shown }: { id: string; pages: Page[]; shown: string }) {
  const { data: st } = useApi<{ services: Svc[] }>('/api/status?days=1')
  const groups = new Map<string, Page[]>()
  for (const p of pages) { const k = p.parentId ?? (pages.some((x) => x.parentId === p.serviceId) ? p.serviceId : ''); groups.set(k, [...(groups.get(k) ?? []), p]) }
  const name = (k: string) => (k ? pages.find((p) => p.serviceId === k)?.nameJa ?? st?.services.find((s) => s.id === k)?.nameJa ?? '\u00a0' : 'そのほか')
  return (
    <nav aria-label="影響したページ" className="panel mb-4 space-y-3 p-4">
      <h2 className="text-sm font-semibold">影響したページ<span className="ml-2 text-[11px] font-normal text-muted">選ぶと記録を表示</span></h2>
      {[...groups].sort(([a], [b]) => Number(!a) - Number(!b)).map(([k, list]) => (
        <div key={k}>
          {(groups.size > 1 || k) && <h3 className="mb-1.5 text-xs leading-4 font-semibold text-muted">{name(k)}</h3>}
          <div className="flex flex-wrap gap-1.5">{list.map((p) => { const on = p.serviceId === shown
            return <Link key={p.serviceId} replace to={`/incidents/${id}?service=${p.serviceId}`} aria-current={on ? 'true' : undefined}
              className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs leading-4 transition-colors active:scale-[.97] ${on ? 'border-accent bg-accent/12 text-accent' : 'border-line hover:bg-subtle'}`}>
              <Dot status={p.severity} /><span className="sr-only">{p.endedAt && p.severity === 'outage' ? '障害' : META[p.severity].label}</span>{p.serviceId === k ? '全体' : p.nameJa}<span className={`tnum whitespace-nowrap ${on ? '' : 'text-muted'}`}>{p.endedAt ? fmtMin(p.minutes) : '継続中'}</span></Link> })}</div>
        </div>))}
    </nav>
  )
}

export function IncidentDetail() {
  const { id } = useParams()
  const [q] = useSearchParams()
  const want = q.get('service')
  const { data, err, at, current } = useApi<Detail>(`/api/incidents/${id}${want ? `?service=${encodeURIComponent(want)}` : ''}`, true)
  if (err && !current) return <Failed />
  if (!data) return <Loading />
  const many = data.services.length > 1, part = data.services.find((p) => p.serviceId === data.shown)!
  const bad = [...data.timeline].reverse().find((r) => r.status !== 'operational')
  const why = bad && reason(bad.status, bad.code, bad.ms)
  const c = bad ? cause(bad.detail ?? (bad.code ? { kind: 'http', target: '' } : null), bad.code) : null
  const f = bad ? facts(bad.detail) : []
  // 日付が変わるごとに表を分け、行には時刻だけを出す
  const days: [string, Detail['timeline']][] = []
  for (const r of data.timeline) {
    const d = new Date(r.at).toLocaleDateString('ja-JP')
    if (days.at(-1)?.[0] === d) days.at(-1)![1].push(r); else days.push([d, [r]])
  }
  return (
    <>
      {err && <Stale at={at} />}
      <BackLink to="/incidents">障害履歴へ</BackLink>
      <header className="mt-1 mb-4">
        <h1 className="text-2xl leading-8 font-bold tracking-tight">{data.service.nameJa}{many && <span className="text-base"><Others n={data.services.length - 1} /></span>}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Badge status={data.severity} past={!!data.endedAt} />
          <p className="tnum text-[13px] text-text2">{fmtDtFull(data.startedAt)} 〜 {data.endedAt ? fmtDtFull(data.endedAt) : '継続中'}</p>
        </div>
        {!many && why && <p className={`mt-1 text-sm ${META[bad.status].text}`}>{why}</p>}
      </header>
      <Stats cols="grid-cols-2" items={[['継続時間', data.endedAt ? fmtMin(data.minutes) : `${fmtMin(data.minutes)}〜`], many ? ['影響したページ', `${data.services.length}ページ`] : ['異常を検知した回数', `${data.checks}回`]]} />
      {many && <Affected id={data.id} pages={data.services} shown={want ?? data.shown} />}
      <div className={`transition-opacity ${current ? '' : 'opacity-50'}`}>
      {many && <section className="mb-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><h2 className="text-lg leading-7 font-bold tracking-tight">{part.nameJa}</h2><Badge status={part.severity} past={!!part.endedAt} /></div>
        <p className="tnum mt-1 text-[13px] text-text2">{fmtDtFull(part.startedAt)} 〜 {part.endedAt ? fmtDtFull(part.endedAt) : '継続中'}・異常{part.checks}回</p>
        {why && <p className={`mt-1 text-sm ${META[bad.status].text}`}>{why}</p>}
      </section>}
      {bad && (c || f.length > 0) && (
        <Panel className="mb-4 p-4"><h2 className="mb-2 text-sm font-semibold">原因の詳細<span className="ml-2 text-[11px] font-normal text-muted">最後に異常を検知したチェック</span></h2>
          {c && <p className="text-sm leading-6"><span className="font-semibold">{c.title}{bad.code ? `(HTTP ${bad.code})` : ''}</span>{c.hint && <span className="text-text2"> — {c.hint}</span>}</p>}
          {f.length > 0 && <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">{f.map(([k, v]) => <Fragment key={k}><dt className="text-muted">{k}</dt><dd className="tnum break-all">{v}</dd></Fragment>)}</dl>}
          {!bad.detail && <p className="mt-2 text-[11px] text-muted">この障害は詳細記録の開始前のため、HTTPステータスから推定した内容です。</p>}
        </Panel>
      )}
      {days.map(([d, list]) => (
        <Panel key={d} className="mb-4 overflow-hidden last:mb-0">
          <h2 className="tnum px-4 py-3 text-sm font-semibold">{d}</h2>
          <CheckTable rows={list.map((r) => ({ key: r.at, time: new Date(r.at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), status: r.status,
            ms: r.ms != null ? `${r.ms}ms` : '—', code: r.code != null ? String(r.code) : 'タイムアウト', note: [reason(r.status, r.code, r.ms), r.detail && cause(r.detail, r.code)?.title].filter(Boolean).join(' · ') }))} />
        </Panel>
      ))}
      </div>
    </>
  )
}
