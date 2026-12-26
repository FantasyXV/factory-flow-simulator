import test from 'node:test'
import assert from 'node:assert/strict'
import { cursor, readLine, replay, schedule, sweep, workshop, production } from '../build/index.js'
import { readSetup } from '../build/setup.js'

test('JSON input is copied before the experiment', () => {
  const source = structuredClone(workshop)
  const parsed = readLine(source)
  source.stations[0].value = 4
  assert.equal(parsed.stations[0].value, 1)
  assert.deepEqual(parsed, workshop)
})

test('invalid lines fail before scheduling', () => {
  for (const input of [
    null,
    true,
    'mill',
    [],
    {},
    { ...workshop, preset: 'mill' },
    { ...workshop, batch: 0 },
    { ...workshop, batch: 25 },
    { ...workshop, batch: 1.25 },
    { ...workshop, batch: '8' },
    { ...workshop, feed: 0.1 },
    { ...workshop, feed: Infinity },
    { ...workshop, feed: null },
    { ...workshop, stations: [] },
    { ...workshop, stations: 'machine' },
    { ...workshop, stations: [...production.stations, ...production.stations] },
    { ...workshop, stations: [{ kind: 'buffer', value: 2 }] },
    JSON.parse('{"__proto__":{"batch":4}}'),
  ]) {
    assert.throws(() => readLine(input))
  }
  for (const station of [
    undefined,
    {},
    null,
    true,
    { kind: 'constructor', value: 1 },
    { kind: 'toString', value: 1 },
    { kind: 'machine', value: '3' },
    { kind: 'buffer', value: 5 },
    { kind: 'machine', value: 1.25 },
    { kind: 'machine', value: 2, sections: 1 },
    { kind: 'conveyor', value: 1 },
    { kind: 'conveyor', value: 1, sections: 2 },
    { kind: 'conveyor', value: 1, sections: 1000 },
    { kind: 'inspect', value: 1, comment: 'extra' },
    { kind: 'inspect', value: NaN },
  ]) {
    assert.throws(() => readLine({ ...workshop, stations: [...workshop.stations, station] }))
  }
})

test('part, station and timestamp bounds', () => {
  const run = schedule(workshop)
  for (const id of [0, -1, 9, 2.1, Infinity, NaN]) assert.throws(() => cursor(run, id))
  for (const t of [-0.05, 30, Infinity, NaN, 8.01]) assert.throws(() => cursor(run, 1, t))
  for (const index of [0, 0.5, 5, NaN]) assert.throws(() => sweep(workshop, index))
  assert.deepEqual(cursor(run, 5, 8.05), { part: 5, time: 8.05 })
  const before = readSetup(new URL(replay(run, cursor(run, 8, 0))).searchParams.get('line'))
  const after = readSetup(new URL(replay(run, cursor(run, 1, 8))).searchParams.get('line'))
  assert.equal(before.selected, 0)
  assert.equal(after.selected, 3)
})

test('production replay keeps its baseline across languages', () => {
  const run = schedule(production)
  const v = cursor(run, 5, 9.75)
  const link = new URL(replay(run, v, 'zh'))
  assert.equal(link.pathname, '/zh/projects/digital-twin-factory/')
  assert.equal(link.hash, '#demo')
  const restored = readSetup(link.searchParams.get('line'))
  assert.equal(restored.origin, 'floor')
  assert.equal(restored.part, v.part)
  assert.equal(restored.time, v.time)
  assert.deepEqual(restored.line, run.line)
})
