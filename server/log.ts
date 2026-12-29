/** DB のエラーは SQL 全文を属性に持つので、コードとスタックだけを出す */
export function logError(e: unknown) {
  const { code, stack } = (e ?? {}) as { code?: string; stack?: string }
  console.error([code, stack ?? String(e)].filter(Boolean).join(' '))
}
