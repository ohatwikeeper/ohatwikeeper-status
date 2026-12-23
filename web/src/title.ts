declare const __SERVICE_NAMES__: Record<string, string>

const SUFFIX = 'ステータス - おはツイKeeper'
const known = (id: string) => (Object.hasOwn(__SERVICE_NAMES__, id) ? __SERVICE_NAMES__[id] : undefined)

/** URL だけから決まるページタイトル。データの読み込みでは変えない */
export function titleFor(path: string): string {
  const [a, b, c, d] = path.split('/').filter(Boolean)
  if (!a) return SUFFIX
  if (a === 'incidents' && !c) return `${b ? '障害の詳細' : '障害履歴'} - ${SUFFIX}`
  if (a === 's' && b) {
    if (c === 'd' && d) { const n = known(b); if (n) return `${d} ${n} - ${SUFFIX}` }
    else { const n = known(c ? `${b}-${c}` : b); if (n) return `${n} - ${SUFFIX}` }
  }
  return `ページが見つかりません - ${SUFFIX}`
}
