import { rank, type Status } from './types'

export const GAP_MS = 5 * 60 * 1000 // チェック間隔(3分)より空いたら別の障害とみなす
export const STEP_MS = 3 * 60 * 1000

export interface BadCheck { serviceId: string; status: Status; at: number }
/** 1つのページで異常が続いた区間。minutes は停止していた時間 */
export interface Part { serviceId: string; severity: Status; startedAt: string; endedAt: string | null; minutes: number; checks: number }
/** 時間の重なる障害をまとめた1件。serviceId は代表のページ */
export interface Incident extends Part { id: string; services: Part[] }
interface Run { serviceId: string; severity: Status; start: number; last: number; checks: number }
interface Group { runs: Run[]; end: number }

export const runId = (serviceId: string, start: number) => `${serviceId}.${Math.floor(start / 1000)}`
const mins = (ms: number) => Math.max(1, Math.round(ms / 60000))

/** 同じページで続いた異常を1つの区間にする。入力はページごとに時刻の順 */
function toRuns(rows: BadCheck[]): Run[] {
  const out: Run[] = [], open = new Map<string, Run>()
  for (const r of rows) {
    const cur = open.get(r.serviceId)
    if (cur && r.at - cur.last <= GAP_MS) {
      cur.last = r.at; cur.checks++
      if (rank[r.status] > rank[cur.severity]) cur.severity = r.status
    } else {
      const run = { serviceId: r.serviceId, severity: r.status, start: r.at, last: r.at, checks: 1 }
      open.set(r.serviceId, run); out.push(run)
    }
  }
  return out
}

/** 区間をまとめた値。minutes は重なりを除いた停止時間の合計 */
function summarize(serviceId: string, runs: Run[], now: number): Part {
  const last = Math.max(...runs.map((r) => r.last)), start = Math.min(...runs.map((r) => r.start))
  let down = 0, until = -Infinity
  for (const r of [...runs].sort((a, b) => a.start - b.start)) {
    const end = r.last + STEP_MS
    down += Math.max(0, end - Math.max(until, r.start)); until = Math.max(until, end)
  }
  return {
    serviceId, severity: runs.reduce<Status>((w, r) => (rank[r.severity] > rank[w] ? r.severity : w), 'degraded'),
    startedAt: new Date(start).toISOString(), endedAt: now - last <= GAP_MS ? null : new Date(last + STEP_MS).toISOString(),
    minutes: mins(down), checks: runs.reduce((a, r) => a + r.checks, 0),
  }
}

/**
 * 異常なチェックから障害を組み立てる(新しい順)。時間の重なる区間は、ページをまたいで1件にまとめる。
 * order は代表のページと、影響したページの並びに使う順番。
 * 返り値の byRun は、まとめる前の障害のID(古いURL)からも1件を引くための表。
 */
export function buildIncidents(rows: BadCheck[], order: string[], now = Date.now()) {
  const pos = new Map(order.map((id, i) => [id, i])), at = (id: string) => pos.get(id) ?? order.length
  const runs = toRuns(rows).sort((a, b) => a.start - b.start || at(a.serviceId) - at(b.serviceId))
  const groups: Group[] = []
  for (const r of runs) {
    const g = groups.at(-1), end = r.last + STEP_MS
    if (g && r.start < g.end) { g.runs.push(r); g.end = Math.max(g.end, end) } else groups.push({ runs: [r], end })
  }
  const byRun = new Map<string, Incident>()
  const list = groups.map((g) => {
    const by = new Map<string, Run[]>()
    for (const r of g.runs) by.set(r.serviceId, [...(by.get(r.serviceId) ?? []), r])
    const services = [...by].map(([id, rs]) => summarize(id, rs, now)).sort((a, b) => at(a.serviceId) - at(b.serviceId))
    const inc: Incident = { id: runId(g.runs[0].serviceId, g.runs[0].start), ...summarize(services[0].serviceId, g.runs, now), services }
    for (const r of g.runs) byRun.set(runId(r.serviceId, r.start), inc)
    return inc
  }).reverse()
  return { list, byRun }
}

/** 1つのページから見た障害。時刻・長さ・継続中かどうかは、そのページの値にする */
export const forService = (list: Incident[], serviceId: string): Incident[] =>
  list.flatMap((i) => { const p = i.services.find((s) => s.serviceId === serviceId); return p ? [{ ...i, ...p }] : [] })
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
