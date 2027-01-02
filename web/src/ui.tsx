import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowUpRight, TriangleAlert } from 'lucide-react'
import logo from '../favicon.png'
import { META, fmtDt, fmtMin, pct, uptimeColor, type Day, type Inc, type St } from './lib'

export const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <section className={`panel ${className}`}>{children}</section>
)

export const Dot = ({ status }: { status: St }) => <span aria-hidden className="size-2 flex-none rounded-full" style={{ background: META[status].fill }} />

/** 状態の表示(点+文字)。past=過去の障害表示(「発生中」ではなく「障害」と表示する) */
export function Badge({ status, past }: { status: St; past?: boolean }) {
  const label = past && status === 'outage' ? '障害' : META[status].label
  return <span className={`inline-flex h-5 flex-none items-center gap-1.5 whitespace-nowrap text-xs leading-4 font-medium ${META[status].text}`}><Dot status={status} />{label}</span>
}

export const BackLink = ({ to, children }: { to: string; children: ReactNode }) => (
  <Link to={to} className="link inline-flex h-8 min-w-0 items-center gap-1.5 text-sm leading-5"><ArrowLeft aria-hidden className="size-4 flex-none" /><span className="truncate">{children}</span></Link>
)

/** 見出しの下に並べる数値。1枚のパネルを区切り線で分ける */
export function Stats({ items, cols }: { items: [string, string][]; cols: 'grid-cols-3' | 'grid-cols-2' | 'grid-cols-2 sm:grid-cols-4' }) {
  return (
    <dl className={`panel mb-4 grid gap-px overflow-hidden bg-line ${cols}`}>
      {items.map(([k, v]) => (
        <div key={k} className="bg-card px-4 py-3"><dt className="text-xs leading-4 text-muted">{k}</dt><dd className="tnum mt-1 text-xl leading-7 font-semibold">{v}</dd></div>
      ))}
    </dl>
  )
}

export interface Cell { key: string; uptime: number | null; text: string; href?: string }

/**
 * 稼働率の帯。ホバー・タップ・矢印キーで選んだ区間を下の行に表示する。
 * キーボードでは帯全体で1つのタブ位置(矢印/Home/Endで移動、Enterで開く)。
 */
export function Strip({ cells, label, start, end, rest, height = 28, onActivate }: { cells: Cell[]; label: string; start: string; end: string; rest: string; height?: number; onActivate?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const nav = useNavigate()
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return
    setW(el.clientWidth)
    const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const n = cells.length, i = sel == null ? null : Math.min(sel, n - 1)
  // 幅から1本ずつの幅を小数のまま計算して描く(CSS flex だと端数の丸めで太さがばらつくため)
  const GAP = n > 120 ? 1 : 2, cw = W ? Math.max(1, (W - GAP * (n - 1)) / n) : 0
  const open = (c?: Cell) => { if (c?.href) nav(c.href); else onActivate?.() }
  const key = (e: React.KeyboardEvent) => {
    const at = i ?? n - 1
    const to = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (to != null) { e.preventDefault(); setSel(Math.max(0, Math.min(n - 1, to))) }
    else if (e.key === 'Enter') open(cells[at])
  }
  return (
    <div>
      <div ref={ref} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={i ?? n - 1} aria-valuetext={cells[i ?? n - 1]?.text}
        onKeyDown={key} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setSel((s) => s ?? n - 1) }} onBlur={() => setSel(null)}
        onPointerLeave={() => setSel(null)} className="relative z-10 w-full" style={{ height }}>
        <svg width={W} height={height} className="block" aria-hidden>
          {cw > 0 && cells.map((c, j) => {
            const rect = <rect x={j * (cw + GAP)} width={cw} height={height} rx={Math.min(2, cw / 2)} fill={uptimeColor(c.uptime)} opacity={i == null || i === j ? 1 : 0.45} />
            const over = { onPointerEnter: () => setSel(j), onPointerDown: () => setSel(j) }
            return c.href
              ? <a key={c.key} href={c.href} tabIndex={-1} className="cursor-pointer" {...over} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(c) }}>{rect}</a>
              : <g key={c.key} {...over} className={onActivate ? 'cursor-pointer' : ''} onClick={onActivate}>{rect}</g>
          })}
        </svg>
      </div>
      <div className="tnum mt-1.5 flex justify-between gap-2 text-[11px] leading-4 text-muted">
        <span>{start}</span><span className={`truncate ${i == null ? '' : 'font-medium text-fg'}`}>{i == null ? rest : cells[i].text}</span><span>{end}</span>
      </div>
    </div>
  )
}

/** 日別稼働率の帯。欠けている日は灰色 */
export function UptimeBars({ days, count, rest, tall, serviceId, onActivate }: { days: Day[]; count: number; rest: string; tall?: boolean; serviceId?: string; onActivate?: () => void }) {
  const map = new Map(days.map((d) => [d.date, d]))
  const cells: Cell[] = Array.from({ length: count }, (_, i) => {
    const dt = new Date(); dt.setDate(dt.getDate() - (count - 1 - i))
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
    const d = map.get(key), md = `${dt.getMonth() + 1}/${dt.getDate()}`
    return { key, uptime: d?.uptime ?? null, text: d ? `${md} ${pct(d.uptime)}(${d.ok}/${d.total}回)` : `${md} データなし`, href: serviceId && d ? `/s/${serviceId}/d/${key}` : undefined }
  })
  return <Strip cells={cells} label="日別の稼働率" start={`${count === 365 ? '1年' : `${count}日`}前`} end="今日" rest={rest} height={tall ? 36 : 28} onActivate={onActivate} />
}

/** 応答時間のSVG折れ線。障害のあった区間は赤で塗る */
export function Spark({ points, from, to, step }: { points: { t: number; ms: number | null; bad: number }[]; from: number; to: number; step: number }) {
  const W = 640, H = 120, P = 6
  const v = points.filter((p) => p.ms != null)
  if (!v.length) return <div className="grid h-[120px] place-items-center text-sm text-muted">データがまだありません</div>
  const max = Math.ceil(Math.max(...v.map((p) => p.ms!), 200) / 100) * 100
  const x = (t: number) => P + ((t - from) / (to - from)) * (W - P * 2), y = (ms: number) => H - P - (ms / max) * (H - P * 2)
  const bw = Math.max(2, (step / (to - from)) * (W - P * 2))
  // 記録のない区間(step の2倍超)は線をつながず途切れさせる
  const segs: typeof v[] = []
  v.forEach((p, i) => { if (i && p.t - v[i - 1].t <= step * 2) segs[segs.length - 1].push(p); else segs.push([p]) })
  const d = (g: typeof v) => g.length === 1 ? `M${x(g[0].t) - bw / 2},${y(g[0].ms!)}L${x(g[0].t) + bw / 2},${y(g[0].ms!)}` : g.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.ms!).toFixed(1)}`).join('')
  const tf = new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  const hm = new Intl.DateTimeFormat('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false })
  const span = to - from, fmt = span > 36 * 3600_000 ? tf : hm
  return (
    <div>
      <div className="tnum mb-1 text-[11px] leading-4 text-muted">最大目盛 {max}ms</div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-[120px] w-full" preserveAspectRatio="none" role="img" aria-label="応答時間の推移">
        {[0, 0.5, 1].map((r) => <line key={r} x1={0} x2={W} y1={y(max * r)} y2={y(max * r)} stroke="var(--border)" vectorEffect="non-scaling-stroke" />)}
        {points.filter((p) => p.bad).map((p) => <rect key={p.t} x={x(p.t) - bw / 2} y={0} width={bw} height={H} fill="var(--bad-fill)" opacity=".22" />)}
        {segs.map((g, i) => <path key={i} d={d(g)} fill="none" stroke="var(--accent)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />)}
      </svg>
      <div className="tnum mt-1 flex justify-between text-[11px] leading-4 text-muted"><span>{fmt.format(from)}</span><span>{fmt.format(from + span / 2)}</span><span>{fmt.format(to)}</span></div>
    </div>
  )
}

export function IncidentRows({ items, serviceId, className = '' }: { items: Inc[]; serviceId: string; className?: string }) {
  return (
    <ul className={`divide-y divide-line ${className}`}>{items.map((i) => (
      <li key={i.id}><Link to={`/incidents/${i.id}?service=${serviceId}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-subtle">
        <span className="flex items-center gap-3"><Badge status={i.severity} past={!!i.endedAt} /><span className="tnum">{fmtDt(i.startedAt)}</span></span>
        <span className="tnum text-text2">{i.endedAt ? fmtMin(i.minutes) : '継続中'}</span></Link></li>))}</ul>
  )
}

export interface CheckRow { key: string; time: string; status: St; ms: string; code: string; note: string }

/** チェック結果の表。理由は時刻の下の行に全幅で出す(狭い画面で潰れないように) */
export function CheckTable({ rows }: { rows: CheckRow[] }) {
  return (
    <table className="w-full text-sm">
      <thead><tr className="border-y border-line text-left text-xs text-muted">
        <th className="py-2 pl-4 font-medium">時刻</th><th className="px-2 py-2 font-medium">状態</th><th className="px-2 py-2 text-right font-medium">応答</th><th className="py-2 pr-4 text-right font-medium">HTTP</th></tr></thead>
      {rows.map((r) => (
        <tbody key={r.key} className="border-b border-line last:border-0">
          <tr><td className="tnum py-2 pl-4 whitespace-nowrap">{r.time}</td><td className="px-2 py-2"><Badge status={r.status} past /></td>
            <td className="tnum px-2 py-2 text-right text-text2">{r.ms}</td><td className="tnum py-2 pr-4 text-right whitespace-nowrap text-text2">{r.code}</td></tr>
          {r.note && <tr><td colSpan={4} className="px-4 pb-2 text-xs text-text2">{r.note}</td></tr>}
        </tbody>
      ))}
    </table>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const year = new Date().getFullYear()
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm">本文へ移動</a>
      <header className="sticky top-0 z-20 border-b border-line bg-bg">
        <div className="mx-auto flex h-12 max-w-3xl items-center justify-between gap-3 px-4">
          <Link to="/" aria-current={pathname === '/' ? 'page' : undefined} className="flex h-8 items-center gap-1.5 text-[13px] leading-5 sm:gap-2 sm:text-sm">
            <img src={logo} alt="" width={22} height={22} className="size-[22px] flex-none" />
            <span className="font-extrabold tracking-tight whitespace-nowrap">おはツイKeeper</span>
            <span className="border-l border-line pl-1.5 whitespace-nowrap sm:pl-2 text-text2">ステータス</span>
          </Link>
          <nav className="flex text-xs sm:gap-1 sm:text-[13px]">
            <NavLink to="/incidents" className="link inline-flex h-8 items-center rounded-md px-1.5 sm:px-2 leading-5 whitespace-nowrap aria-[current=page]:bg-subtle aria-[current=page]:text-fg">障害履歴</NavLink>
            <a href="https://ohatwikeeper.com" className="link inline-flex h-8 items-center gap-0.5 rounded-md px-1.5 sm:pr-1 sm:pl-2 leading-5 whitespace-nowrap">サイトへ<ArrowUpRight aria-hidden className="hidden size-3.5 flex-none -translate-y-[0.5px] sm:block" /></a>
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 pt-5 pb-12">{children}</main>
      <footer className="border-t border-line">
        <div className="mx-auto max-w-3xl px-4 py-6 text-xs leading-5 text-muted">
          <p className="text-sm font-extrabold tracking-tight text-fg">おはツイKeeper</p>
          <p className="mt-1">3分ごとに自動チェック・履歴はすべて保存されています</p>
          <p className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1">
            <span>© {year} おはツイKeeper by 狐ノ瀬つづり</span>
            <span className="font-mono">Build {BUILD_ID === 'dev' ? 'dev' : <a className="link underline" href={`https://github.com/ohatwikeeper/ohatwikeeper-status/commit/${BUILD_ID.split('-')[1]}`} target="_blank" rel="noopener noreferrer">{BUILD_ID}</a>}</span>
          </p>
        </div>
      </footer>
    </div>
  )
}

declare const __BUILD_ID__: string
const BUILD_ID = __BUILD_ID__

export const Loading = () => <div role="status" className="py-24 text-center text-sm text-muted">読み込み中…</div>
export const Failed = () => (
  <div role="alert" className="flex flex-col items-center gap-3 py-24 text-center text-sm">
    <TriangleAlert aria-hidden className="size-6 text-bad" />
    <p>データを取得できませんでした。しばらくしてからお試しください。</p>
    <button type="button" onClick={() => location.reload()} className="panel h-9 cursor-pointer px-4 leading-5 hover:bg-subtle active:scale-[.97]">再読み込み</button>
  </div>
)
/** 自動更新に失敗し、古い内容を表示しているときの注意書き */
export const Stale = ({ at }: { at: number | null }) => (
  <p role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
    <TriangleAlert aria-hidden className="mt-0.5 size-4 flex-none" />
    <span>最新の状態を取得できていません。{at ? `${new Date(at).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })} に取得した内容を表示しています。` : ''}</span>
  </p>
)
