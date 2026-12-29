import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cacheSize, memo } from './cache'
import { SERVICE_DAYS, STATUS_DAYS, isDate, parseDays, parsePage } from './input'
import { logError } from './log'

test('isDate accepts real dates only', () => {
  for (const v of ['2026-10-01', '2024-02-29', '1960-05-05', '9999-12-31']) assert.equal(isDate(v), true, v)
  for (const v of ['', 'abc', '2026-99-99', '2026-02-30', '2025-02-29', '2026-13-01', '2026-00-10', '2026-01-00', '2026-1-1', '2026-10-01 ', "2026-10-01'"]) assert.equal(isDate(v), false, v)
})

test('parseDays accepts listed values only', () => {
  assert.equal(parseDays(undefined, STATUS_DAYS), 90)
  assert.equal(parseDays(undefined, SERVICE_DAYS), 365)
  for (const d of SERVICE_DAYS) assert.equal(parseDays(String(d), SERVICE_DAYS), d)
  for (const v of ['', '0', '-1', '7', '1.5', '60.0', '060', '1e3', 'Infinity', 'abc', '3650']) assert.equal(parseDays(v, STATUS_DAYS), null, v)
})

test('parsePage falls back to the first page', () => {
  assert.equal(parsePage('2'), 2)
  assert.equal(parsePage(undefined), 1)
  for (const v of ['', '0', '-3', '1.5', 'abc', 'Infinity', '1e400', '1e300']) assert.equal(parsePage(v), 1, v)
})

test('memo shares running calls, expires values and drops failures', async () => {
  let n = 0
  const run = () => memo('a', 200, async () => { await new Promise((r) => setTimeout(r, 5)); return ++n })
  assert.deepEqual(await Promise.all([run(), run(), run()]), [1, 1, 1])
  assert.equal(await run(), 1)
  await new Promise((r) => setTimeout(r, 260))
  assert.equal(await run(), 2)

  const fail = () => memo('b', 1000, async () => { n++; throw new Error('x') })
  const before = n
  await assert.rejects(fail); await assert.rejects(fail)
  assert.equal(n, before + 2)
})

test('memo keeps a bounded number of entries and removes expired ones', async () => {
  for (let i = 0; i < 1200; i++) await memo(`k${i}`, 30, async () => i)
  assert.ok(cacheSize() <= 500)
  await new Promise((r) => setTimeout(r, 60))
  await memo('last', 1000, async () => 0)
  assert.equal(cacheSize(), 1)
})

test('logError leaves the SQL out', (t) => {
  const out = t.mock.method(console, 'error', () => {})
  logError(Object.assign(new Error('Bad value'), { code: 'ER_X', sql: 'SELECT secret_column' }))
  const line = out.mock.calls[0].arguments.join(' ')
  assert.match(line, /ER_X.*Bad value/)
  assert.doesNotMatch(line, /secret_column/)
})
