import { Fragment } from 'react'
import ServicePicker from '../ServicePicker'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Pagination } from '../arc/pagination'
import { cause, facts, type CheckDetail, reason, fmtDt, fmtDtFull, fmtMin, useApi, META, type Inc, type St } from '../lib'
import { BackLink, Badge, CheckTable, Failed, Loading, Panel, Stale, Stats } from '../ui'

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
            <li key={i.id}><Link to={`/incidents/${i.id}`} className="block px-4 py-3 transition-colors hover:bg-subtle">
              <span className="flex items-start justify-between gap-3"><span className="min-w-0 text-sm leading-5 font-medium">{name(i.serviceId)}</span><Badge status={i.severity} past={!!i.endedAt} /></span>
              <span className="tnum mt-0.5 flex justify-between gap-3 text-xs leading-5 text-muted"><span>{fmtDt(i.startedAt)}</span><span>{i.endedAt ? fmtMin(i.minutes) : '継続中'}</span></span></Link></li>))}</ul>}
      </Panel>}
      {current && pages > 1 && <div className="mt-4 flex justify-center"><Pagination page={page} pageCount={pages} onPageChange={go} label="ページ送り" /></div>}
    </>
  )
}

interface Detail extends Inc { service: { id: string; nameJa: string }; timeline: { at: string; status: St; ms: number | null; code: number | null; detail: CheckDetail | null }[] }

export function IncidentDetail() {
  const { id } = useParams()
  const { data, err, at } = useApi<Detail>(`/api/incidents/${id}`)
  if (err && !data) return <Failed />
  if (!data) return <Loading />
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
        <h1 className="text-2xl leading-8 font-bold tracking-tight">{data.service.nameJa}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
          <Badge status={data.severity} past={!!data.endedAt} />
          <p className="tnum text-[13px] text-text2">{fmtDtFull(data.startedAt)} 〜 {data.endedAt ? fmtDtFull(data.endedAt) : '継続中'}</p>
        </div>
        {why && <p className={`mt-1 text-sm ${META[bad.status].text}`}>{why}</p>}
      </header>
      <Stats cols="grid-cols-2" items={[['継続時間', data.endedAt ? fmtMin(data.minutes) : `${fmtMin(data.minutes)}〜`], ['異常を検知した回数', `${data.checks}回`]]} />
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
    </>
  )
}
