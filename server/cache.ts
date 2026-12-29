const MAX = 500
const cache = new Map<string, { until: number; v: Promise<unknown> }>()

/** 結果を ttl ミリ秒だけ使い回す。取得中の同じキーは1回にまとめ、失敗は残さない */
export function memo<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  const now = Date.now(), hit = cache.get(key)
  if (hit && now < hit.until) return hit.v as Promise<T>
  for (const [k, e] of cache) if (now >= e.until) cache.delete(k)
  while (cache.size >= MAX) cache.delete(cache.keys().next().value!)
  const v = fn(), entry = { until: Infinity, v }
  cache.set(key, entry)
  v.then(() => { entry.until = Date.now() + ttl }, () => { if (cache.get(key) === entry) cache.delete(key) })
  return v
}

export const cacheSize = () => cache.size
