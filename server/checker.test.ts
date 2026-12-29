import assert from 'node:assert/strict'
import { afterEach, test, type TestContext } from 'node:test'
import { runChecks } from './checker'
import { pool } from './db'

const ENV = ['CHECK_URL_TIMELINE', 'CHECK_URL_PROFILECARD', 'STATUS_BETA_TOKEN']
afterEach(() => { for (const k of ENV) delete process.env[k] })

/** 通信と DB を差し替えて1周分を動かす */
async function run(t: TestContext, reply: (url: string) => Response | Error) {
  const urls: string[] = [], inserts: [string, unknown[]][] = [], tokens: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    urls.push(url)
    if ((init.headers as Record<string, string>)['X-Status-Bot']) tokens.push(url)
    const r = reply(url)
    if (r instanceof Error) throw r
    return r
  })
  t.mock.method(pool, 'query', async (sql: string, params: unknown[]) => { inserts.push([sql, params]); return [{ insertId: inserts.length }] })
  await runChecks()
  const checks = inserts.filter(([q]) => q.includes('INTO service_checks')).map(([, p]) => p)
  const details = inserts.filter(([q]) => q.includes('service_check_details')).map(([, p]) => JSON.parse(p[1] as string))
  return { urls, tokens, checks, details }
}
const ok = () => Response.json({ status: 'ok' })

test('checks the public URL without settings', async (t) => {
  const { urls, checks, details } = await run(t, ok)
  assert.ok(urls.includes('https://timeline.ohatwikeeper.com') && urls.includes('https://profilecard.ohatwikeeper.com'))
  assert.ok(urls.every((u) => u.startsWith('https://')))
  assert.ok(checks.length > 0 && checks.every((c) => c[1] === 'operational'))
  assert.equal(details.length, 0)
})

test('checks the configured URL and never records it', async (t) => {
  process.env.CHECK_URL_TIMELINE = 'http://127.0.0.1:9/a?b=c'
  process.env.CHECK_URL_PROFILECARD = 'https://internal.example:9/'
  const { urls, checks, details } = await run(t, (u) => (u.includes(':9/') ? Object.assign(new Error('x'), { code: 'ECONNREFUSED' }) : ok()))
  assert.ok(urls.includes('http://127.0.0.1:9/a?b=c') && urls.includes('https://internal.example:9/'))
  assert.ok(!urls.includes('https://timeline.ohatwikeeper.com'))
  assert.deepEqual(checks.filter((c) => c[1] === 'outage').map((c) => c[0]).sort(), ['profilecard', 'timeline'])
  assert.deepEqual(details.map((d) => d.target).sort(), ['https://profilecard.ohatwikeeper.com', 'https://timeline.ohatwikeeper.com'])
})

test('ignores an invalid setting', async (t) => {
  process.env.CHECK_URL_TIMELINE = 'localhost:9'
  const { urls } = await run(t, ok)
  assert.ok(urls.includes('https://timeline.ohatwikeeper.com') && !urls.includes('localhost:9'))
})

test('sends the beta token to beta only', async (t) => {
  process.env.STATUS_BETA_TOKEN = 'x'
  const { tokens } = await run(t, ok)
  assert.ok(tokens.length > 0 && tokens.every((u) => u.startsWith('https://beta.')))
})
