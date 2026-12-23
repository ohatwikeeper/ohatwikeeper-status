import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Pagination } from '../arc/pagination'
import { cause, type CheckDetail, reason, pct, useApi, type Inc, type St } from '../lib'
import { BackLink, CheckTable, Failed, IncidentRows, Loading, Panel, Spark, Stale, Stats, Strip } from '../ui'

interface Chk { at: string; status: St; ms: number | null; code: number | null; detail: CheckDetail | null }
interface DayData { id: string; nameJa: string; date: string; checks: Chk[]; incidents: Inc[] }

const shift = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00`); d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const hm = (s: string) => new Date(s).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const WEEK = ['日', '月', '火', '水', '木', '金', '土']

/** /s/:id/d/:date その日のチェック結果・時間別稼働率・応答時間・障害 */
export default function DayPage() {
  const { id = '', date = '' } = useParams()
  const { data, err, at } = useApi<DayData>(`/api/services/${id}/day?date=${date}`)
  const [pg, setPg] = useState(1)
  useEffect(() => setPg(1), [date])
  if (err && !data) return <Failed />
  if (!data) return <Loading />

  const ck = data.checks, ok = ck.filter((c) => c.status === 'operational').length
  const ms = ck.map((c) => c.ms).filter((v): v is number => v != null)
  const avg = ms.length ? Math.round(ms.reduce((a, b) => a + b, 0) / ms.length) : null
  const hours = Array.from({ length: 24 }, (_, h) => {
    const g = ck.filter((c) => new Date(c.at).getHours() === h)
    return { h, total: g.length, uptime: g.length ? (g.filter((c) => c.status === 'operational').length / g.length) * 100 : null }
  })
  const dayStart = new Date(`${date}T00:00:00`).getTime()
  const points = ck.map((c) => ({ t: Date.parse(c.at), ms: c.ms, bad: c.status === 'operational' ? 0 : 1 }))
  // 記録は日本時間の日付で区切られる
  const today = date >= new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(new Date())
  const wd = WEEK[new Date(`${date}T00:00:00`).getDay()]
  const rows = [...ck].reverse(), PER = 50, pages = Math.max(1, Math.ceil(rows.length / PER)), shown = rows.slice((pg - 1) * PER, pg * PER)

  const arrow = 'panel grid size-9 place-items-center rounded-lg transition-colors hover:bg-subtle active:scale-[.96]'

  return (
    <>
      {err && <Stale at={at} />}
      <BackLink to={`/s/${id}`}>{data.nameJa}</BackLink>
      <div className="mt-1 mb-4 flex items-center justify-between gap-2">
        <h1 className="tnum text-2xl leading-8 font-bold tracking-tight">{date.replaceAll('-', '/')} <span className="text-base font-normal text-muted">({wd})</span></h1>
        <div className="flex flex-none gap-1">
          <Link to={`/s/${id}/d/${shift(date, -1)}`} aria-label="前日" className={arrow}><ChevronLeft aria-hidden className="size-4" /></Link>
          {today ? <span aria-hidden className="size-9" /> : <Link to={`/s/${id}/d/${shift(date, 1)}`} aria-label="翌日" className={arrow}><ChevronRight aria-hidden className="size-4" /></Link>}
        </div>
      </div>
      <Stats cols="grid-cols-2 sm:grid-cols-4" items={[['稼働率', ck.length ? pct((ok / ck.length) * 100) : '—'], ['チェック回数', `${ck.length}回`], ['平均応答', avg != null ? `${avg}ms` : '—'], ['最大応答', ms.length ? `${Math.max(...ms)}ms` : '—']]} />
      {ck.length === 0 ? <Panel className="p-10 text-center text-sm text-muted">この日の記録はありません</Panel> : (
        <>
          <Panel className="mb-4 p-4">
            <h2 className="mb-3 text-sm font-semibold">時間別の稼働率</h2>
            <Strip height={36} label="時間別の稼働率" start="0時" end="24時" rest="時間帯を選ぶと内訳" cells={hours.map((x) => ({ key: String(x.h), uptime: x.uptime, text: `${x.h}時台 ${x.total ? `${pct(x.uptime)}(${x.total}回)` : 'データなし'}` }))} />
          </Panel>
          <Panel className="mb-4 p-4"><h2 className="mb-1 text-sm font-semibold">応答時間</h2><Spark points={points} from={dayStart} to={dayStart + 86_400_000} step={180_000} /></Panel>
          {data.incidents.length > 0 && (
            <Panel className="mb-4 overflow-hidden"><h2 className="border-b border-line px-4 py-3 text-sm font-semibold">この日の障害</h2><IncidentRows items={data.incidents} /></Panel>)}
          <Panel className="overflow-hidden">
            <h2 className="px-4 py-3 text-sm font-semibold">チェック履歴(新しい順)</h2>
            <CheckTable rows={shown.map((c) => ({ key: c.at, time: hm(c.at), status: c.status, ms: c.ms != null ? `${c.ms}ms` : '—', code: c.code != null ? String(c.code) : '—',
              note: [reason(c.status, c.code, c.ms), c.detail && cause(c.detail, c.code)?.title].filter(Boolean).join(' · ') }))} />
            {pages > 1 && <div className="flex justify-center border-t border-line p-3"><Pagination page={pg} pageCount={pages} onPageChange={setPg} label="ページ送り" /></div>}
          </Panel>
        </>
      )}
    </>
  )
}
