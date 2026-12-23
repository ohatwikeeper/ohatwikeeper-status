import { Link, useNavigate } from 'react-router-dom'
import { CircleCheck, CircleDashed, CircleX, TriangleAlert, ChevronRight } from 'lucide-react'
import { META, reason, ago, pct, useApi, type St, type Svc } from '../lib'
import { Badge, Failed, Loading, Panel, Stale, UptimeBars } from '../ui'

// '|' は狭い幅で折り返してよい位置
const BANNER: Record<St, string> = { operational: 'すべてのシステムが|正常に稼働しています', degraded: '一部のサービスで|問題が発生しています', outage: '障害が発生している|サービスがあります', unknown: '状態を取得しています' }
const ICON = { operational: CircleCheck, degraded: TriangleAlert, outage: CircleX, unknown: CircleDashed }
const isBad = (s: Svc) => s.status === 'outage' || s.status === 'degraded'

function Row({ s, kids }: { s: Svc; kids: Svc[] }) {
  const nav = useNavigate()
  const why = reason(s.status, s.code, s.ms)
  return (
    <li>
      <div className="relative px-4 py-3.5 transition-colors has-[>div>a:hover]:bg-subtle/60">
        <div className="mb-2 flex items-start justify-between gap-3">
          {/* after: で行全体を押せるようにする。帯は z-10 で上に出る */}
          <Link to={`/s/${s.id}`} className="min-w-0 text-sm leading-5 font-semibold after:absolute after:inset-0">{s.nameJa}</Link>
          <Badge status={s.status} />
        </div>
        {why && <p className={`-mt-1 mb-2 text-xs ${META[s.status].text}`}>{why}</p>}
        <UptimeBars days={s.days} count={60} rest={`稼働率 ${pct(s.uptime)}`} onActivate={() => nav(`/s/${s.id}`)} />
      </div>
      {kids.length > 0 && (
        <div className="border-t border-line bg-subtle/50 px-4 py-2.5 text-xs">
          <p className={`font-medium ${META[kids.some((k) => k.status === 'outage') ? 'outage' : 'degraded'].text}`}>{kids.map((k) => k.nameJa).join('・')} のページで問題が発生しています</p>
          <ul className="mt-1">{kids.map((k) => <li key={k.id}><Link to={`/s/${k.id}`} className="link flex min-h-6 items-center justify-between gap-2 py-0.5"><span>{k.nameJa}: {reason(k.status, k.code, k.ms)}</span><ChevronRight aria-hidden className="size-3.5 flex-none" /></Link></li>)}</ul>
        </div>
      )}
    </li>
  )
}

type CronStat = { ok: number; ng: number; skip: number; runs: number; last: string; total: number }
const CRONS: [string, string, string][] = [['records', '直近一週間おはツイデータ更新総実行結果(毎時一回24分割)', '件'], ['records-today', '今日のおはツイデータ更新最新実行結果(10分起き)', '件'], ['users', 'ユーザー情報更新最新実行結果(毎時一回)', '人分']]

function Cron() {
  const { data } = useApi<Record<string, CronStat>>('/api/cron')
  if (!data) return null
  return (
    <Panel className="mt-4 overflow-hidden">
      <h2 className="border-b border-line px-4 py-3 text-sm leading-5 font-semibold">定期更新</h2>
      <dl className="divide-y divide-line">
        {CRONS.map(([k, label, unit]) => {
          const d = data[k], total = d ? d.ok + d.ng : 0
          return (
            <div key={k} className="px-4 py-3">
              <dt className="text-xs leading-5 text-text2">{label}</dt>
              {d && total ? (
                <dd className="tnum mt-0.5 text-sm leading-6">{d.ok.toLocaleString()} / {(d.total ?? total).toLocaleString()}{unit}更新完了 <span className={d.ng ? 'font-semibold text-bad' : 'text-text2'}>{d.ng.toLocaleString()}件失敗</span>しました</dd>
              ) : <dd className="mt-0.5 text-sm leading-6 text-muted">データなし</dd>}
            </div>
          )
        })}
      </dl>
    </Panel>
  )
}

export default function Overview() {
  const { data, err, at } = useApi<{ overall: St; services: Svc[]; generatedAt: string }>('/api/status?days=60')
  if (err && !data) return <Failed />
  if (!data) return <Loading />
  const ups = data.services.filter((x) => x.uptime != null).map((x) => x.uptime as number)
  const avg = ups.length ? ups.reduce((a, b) => a + b, 0) / ups.length : null
  const parents = data.services.filter((s) => !s.parentId)
  const last = data.services.map((s) => s.checkedAt).filter(Boolean).sort().pop()
  // 1件も取得できていないときは、APIの overall が operational でも「正常」と出さない
  const overall: St = data.services.every((s) => s.status === 'unknown') ? 'unknown' : data.overall
  const Icon = ICON[overall]
  const affected = data.services.filter(isBad)
  return (
    <>
      {err && <Stale at={at} />}
      <div className="mb-5 border-b border-line pb-5">
        <div className="flex items-start gap-3">
          <Icon aria-hidden className={`mt-0.5 size-6 flex-none sm:mt-1 ${META[overall].text}`} />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl leading-7 font-bold tracking-tight sm:text-2xl sm:leading-8">{BANNER[overall].split('|').map((t) => <span key={t} className="inline-block">{t}</span>)}</h1>
            <p className="tnum mt-1 flex flex-wrap gap-x-4 text-xs leading-5 text-muted">
              {last && <span>最終チェック {ago(last)}</span>}
              {avg != null && <span>60日平均稼働率 <b className="font-semibold text-fg">{pct(avg)}</b></span>}
            </p>
            {affected.length > 0 && (
              <ul aria-label="影響のあるサービス" className="mt-3 flex flex-wrap gap-2">
                {affected.map((s) => <li key={s.id}><Link to={`/s/${s.id}`} className="panel inline-flex h-8 items-center gap-2 rounded-lg px-2.5 text-xs leading-4 font-medium hover:bg-subtle active:scale-[.97]"><span aria-hidden className="size-2 flex-none rounded-full" style={{ background: META[s.status].fill }} />{s.nameJa}</Link></li>)}
              </ul>
            )}
          </div>
        </div>
      </div>
      <Panel className="overflow-hidden">
        <ul className="divide-y divide-line">
          {parents.map((p) => <Row key={p.id} s={p} kids={data.services.filter((c) => c.parentId === p.id && isBad(c))} />)}
        </ul>
      </Panel>
      <Cron />
    </>
  )
}
