/** 画面が使う日数。集計が重いので、これ以外は受け付けない(先頭は省略時の値) */
export const STATUS_DAYS = [90, 1, 60] as const
export const SERVICE_DAYS = [365, 1, 30, 90, 3650] as const

/** 省略時は既定値、一覧に無い値は null */
export const parseDays = (v: string | undefined, allowed: readonly number[]) =>
  v === undefined ? allowed[0] : allowed.find((d) => String(d) === v) ?? null

/** 実在する日付(YYYY-MM-DD)か */
export function isDate(v: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const t = Date.parse(`${v}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v
}

/** 1以上の整数でなければ1ページ目 */
export function parsePage(v: string | undefined) {
  const n = Number(v)
  return Number.isSafeInteger(n) && n > 0 ? n : 1
}
