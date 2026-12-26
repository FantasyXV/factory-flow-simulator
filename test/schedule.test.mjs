import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  readLine,
  schedule,
  sweep,
  workshop,
  production,
  visitLog,
  moment,
  measure,
  journey,
  cursor,
  replay,
  timeline,
} from '../build/index.js'
import { readSetup, intervals, settings } from '../build/setup.js'
import { reference } from '../verification/reference.mjs'

const example = (name) =>
  readLine(JSON.parse(readFileSync(new URL('../examples/' + name + '.json', import.meta.url), 'utf8')))

test('workshop preserves the original eight completions and exact hand-off at 8 seconds', () => {
  const line = example('workshop')
  assert.deepEqual(line, workshop)
  const run = schedule(line)
  assert.equal(run.duration, 29)
  assert.deepEqual(
    run.parts.map((p) => p.done),
    [8, 11, 14, 17, 20, 23, 26, 29],
  )
  assert.deepEqual(run.block, { at: 8, id: 5, station: 0 })
  assert.equal(moment(run, 7.95).done, 0)
  const frame = moment(run, 8)
  assert.equal(frame.done, 1)
  assert.equal(frame.pending, 0)
  assert.deepEqual(
    frame.stations.map((row) => row.map((p) => p.id)),
    [[5, 6, 7, 8], [3, 4], [2], []],
  )
  assert.equal(frame.stations[0][0].state, 'held')
  assert.equal(frame.stations[1][1].state, 'queued')
  assert.equal(moment(run, 29).done, 8)
  const metrics = measure(run)
  assert.deepEqual(metrics.traces[4], {
    id: 5,
    enter: 4,
    done: 20,
    active: 8,
    held: 2,
    queued: 6,
    residence: 16,
    admissionSlip: 0,
  })
  assert.equal(metrics.peakInLine, 8)
  assert.equal(metrics.meanResidence, 15)
  assert.equal(metrics.meanSpacing, 3)
  assert.equal(metrics.meanInLine, 120 / 29)
})

test('buffer capacity moves the first hold, machine speed changes completion time', () => {
  const bench = structuredClone(workshop)
  const buffers = sweep(bench, 2)
  assert.deepEqual(
    buffers.map((r) => r.firstHold),
    [5, 6, 8, 9, 11],
  )
  assert.deepEqual(
    buffers.map((r) => r.duration),
    [29, 29, 29, 29, 29],
  )
  const speed = sweep(bench, 3).find((r) => r.value === 1)
  assert.equal(speed.secondsSaved, 16)
  assert.equal(speed.firstHold, null)
  assert.deepEqual(bench, workshop)
  const larger = schedule(example('more-space'))
  assert.equal(larger.duration, 29)
  assert.deepEqual(larger.block, { at: 11, id: 8, station: 0 })
  const quicker = schedule(example('faster-machine'))
  assert.equal(quicker.duration, 13)
  assert.equal(quicker.block, null)
  assert.equal(measure(quicker).traces[4].residence, 6)
})

test('24 parts on the twelve-station line', () => {
  const line = example('production')
  assert.deepEqual(line, production)
  const run = schedule(line)
  assert.equal(run.duration, 88.5)
  assert.deepEqual(run.block, { at: 5, id: 2, station: 0 })
  assert.equal(measure(run).peakInLine, 12)
  assert.equal(sweep(line, 5).find((r) => r.value === 1).duration, 63.5)
})

test('one part and simultaneous hand-offs do not add an imaginary queue', () => {
  const single = { kind: 'machine', value: 1 }
  const run = schedule(readLine({ batch: 1, feed: 1, stations: [single] }))
  assert.equal(measure(run).meanSpacing, null)
  const flow = schedule(readLine({ batch: 12, feed: 1, stations: [single] }))
  assert.equal(measure(flow).peakInLine, 1)
  assert.equal(moment(flow, 1).stations[0][0].id, 2)
  assert.equal(flow.duration, 12)
})

test('zero buffers, consecutive buffers and buffers at the ends', () => {
  const buffer = (value) => ({ kind: 'buffer', value })
  const machine = { kind: 'machine', value: 3 }
  for (const stations of [
    [buffer(0), machine, buffer(0)],
    [buffer(2), buffer(1), machine, buffer(2)],
    [machine, buffer(2), buffer(2), { kind: 'inspect', value: 5 }],
  ]) {
    const line = readLine({ batch: 14, feed: 0.5, stations })
    const run = schedule(line)
    assert.deepEqual(
      run.parts.map((p) => p.visits),
      reference(line),
    )
    assert.equal(moment(run, run.duration).done, 14)
  }
})

test('the published figure and event log use the same visits', () => {
  const run = schedule(workshop)
  const svg = timeline(run, cursor(run))
  assert.equal(svg, readFileSync(new URL('../docs/workshop.svg', import.meta.url), 'utf8'))
  assert.ok(svg.includes('2 s held') && svg.includes('6 s queued'))
  const rows = visitLog(run).trim().split('\r\n')
  assert.equal(rows.length, 1 + 8 * 7)
  assert.ok(rows.includes('U5,1,conveyor,4,7,8,10'))
  assert.ok(rows.includes('U5,2,buffer,1,10,10,16'))
})

test('the tick simulation agrees on every visit in 1,000 seeded lines', () => {
  let seed = 12262026
  function pick(list) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return list[Math.floor((seed / 2 ** 32) * list.length)]
  }
  const range = (n) => Array.from({ length: n }, (_, i) => i + 1)
  const kinds = [
    'buffer',
    'conveyor',
    'machine',
    'press',
    'wash',
    'buffer',
    'pack',
    'label',
    'inspect',
    'conveyor',
  ]
  for (let trial = 0; trial < 1000; trial++) {
    const stations = range(pick(range(12))).map(() => {
      const kind = pick(kinds)
      const value = pick(settings(kind))
      return kind === 'conveyor' ? { kind, value, sections: pick([1, 3, 4]) } : { kind, value }
    })
    if (stations.every((s) => s.kind === 'buffer')) stations[0] = { kind: 'machine', value: 1 }
    const line = readLine({ batch: pick(range(24)), feed: pick(intervals), stations })
    const run = schedule(line)
    assert.deepEqual(
      run.parts.map((p) => p.visits),
      reference(line),
      'line ' + trial + ' ' + JSON.stringify(line),
    )
    const summary = measure(run)
    for (const [i, part] of run.parts.entries()) {
      const trace = summary.traces[i]
      assert.equal(trace.active + trace.held + trace.queued, trace.residence)
      assert.equal(trace.queued + trace.held, journey(part).waiting)
      assert.ok(trace.admissionSlip >= 0)
    }
    const c = cursor(run)
    const url = new URL(replay(run, c))
    const restored = readSetup(url.searchParams.get('line'))
    assert.deepEqual(restored.line, line)
    assert.equal(restored.time, c.time)
    assert.equal(restored.part, c.part)
    assert.equal(restored.view, 'timing')
  }
})
