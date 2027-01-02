import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildIncidents, forService, runId, type BadCheck } from './incidents'
import type { Status } from './types'

const T = Date.parse('2026-12-01T00:00:00Z'), MIN = 60_000
const bad = (serviceId: string, m: number, status: Status = 'outage'): BadCheck => ({ serviceId, status, at: T + m * MIN })
const iso = (m: number) => new Date(T + m * MIN).toISOString()
const LATER = T + 1e9, ORDER = ['main', 'api', 'main-a', 'main-b']
const build = (rows: BadCheck[], now = LATER) => buildIncidents(rows, ORDER, now)

test('pages failing at the same time become one incident', () => {
  const { list } = build([bad('main-a', 0), bad('main-a', 3), bad('main', 0.2), bad('main-b', 3, 'degraded')])
  assert.equal(list.length, 1)
  const [i] = list
  assert.equal(i.id, runId('main-a', T))
  assert.equal(i.serviceId, 'main')
  assert.deepEqual(i.services.map((s) => s.serviceId), ['main', 'main-a', 'main-b'])
  assert.deepEqual([i.startedAt, i.endedAt, i.minutes, i.checks, i.severity], [iso(0), iso(6), 6, 4, 'outage'])
  assert.deepEqual(i.services.map((s) => [s.minutes, s.checks, s.severity]), [[3, 1, 'outage'], [6, 2, 'outage'], [3, 1, 'degraded']])
})

test('a single failed check stays an incident', () => {
  const { list } = build([bad('api', 0, 'degraded')])
  assert.deepEqual(list.map((i) => [i.services.length, i.minutes, i.checks, i.severity, i.endedAt]), [[1, 3, 1, 'degraded', iso(3)]])
})

test('incidents that only touch or are apart stay separate, newest first', () => {
  const { list } = build([bad('main', 0), bad('main-a', 3), bad('main-b', 60)])
  assert.deepEqual(list.map((i) => i.startedAt), [iso(60), iso(3), iso(0)])
})

test('overlaps chain through a third page', () => {
  const { list } = build([bad('main', 0), bad('main', 3), bad('main-a', 5), bad('main-a', 8), bad('main-b', 10)])
  assert.equal(list.length, 1)
  assert.deepEqual([list[0].endedAt, list[0].minutes], [iso(13), 13])
})

test('a gap between checks splits the failures of one page', () => {
  assert.equal(build([bad('main', 0), bad('main', 5)]).list.length, 1)
  assert.equal(build([bad('main', 0), bad('main', 5.1)]).list.length, 2)
})

test('a page failing twice in one incident is listed once, without the time it was up', () => {
  const { list } = build([...[0, 3, 6, 9, 12, 15, 18].map((m) => bad('main', m)), bad('main-a', 0), bad('main-a', 15)])
  assert.equal(list.length, 1)
  assert.deepEqual(list[0].services.map((s) => [s.serviceId, s.minutes, s.checks]), [['main', 21, 7], ['main-a', 6, 2]])
  assert.deepEqual([list[0].minutes, list[0].checks], [21, 9])
})

test('an incident is ongoing until every page has recovered', () => {
  const rows = [bad('main', 0), bad('main', 3), bad('main', 6), bad('main-a', 0)]
  const { list } = build(rows, T + 8 * MIN)
  assert.equal(list[0].endedAt, null)
  assert.deepEqual(list[0].services.map((s) => s.endedAt), [null, iso(3)])
  assert.deepEqual(forService(list, 'main-a').map((i) => [i.id, i.serviceId, i.endedAt, i.minutes]), [[list[0].id, 'main-a', iso(3), 3]])
  assert.equal(build(rows, T + 12 * MIN).list[0].endedAt, iso(9))
})

test('every page of an incident leads to it, and no failed check is lost', () => {
  const rows = [bad('main', 0), bad('main-a', 1), bad('main', 30), bad('main-b', 90), bad('api', 91)]
  const { list, byRun } = build(rows)
  assert.equal(byRun.get(runId('main-a', T + MIN)), byRun.get(runId('main', T)))
  assert.equal(byRun.get('main.1'), undefined)
  assert.equal(list.reduce((a, i) => a + i.checks, 0), rows.length)
  assert.deepEqual(ORDER.map((id) => forService(list, id).length), [2, 1, 1, 1])
})

test('no failures, no incidents', () => assert.deepEqual(build([]).list, []))
