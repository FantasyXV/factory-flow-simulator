import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const cwd = fileURLToPath(new URL('..', import.meta.url))
function call(args, expected = 0) {
  const r = spawnSync(process.execPath, ['tools/flow.mjs', ...args], {
    encoding: 'utf8',
    cwd,
    timeout: 10000,
  })
  assert.equal(r.status, expected, args.join(' ') + ' ' + r.stderr)
  if (expected !== 0) {
    assert.ok(r.stderr.length > 0)
    assert.equal(r.stdout, '')
    return r.stderr
  }
  return r.stdout
}

test('demo, CSV, SVG and JSON use the same workshop', () => {
  assert.match(call([]), /8 parts in 29 s/)
  assert.match(call(['--format', 'csv']), /U5,1,conveyor,4,7,8,10/)
  const svg = call(['--format', 'svg'])
  assert.equal(svg, readFileSync(join(cwd, 'docs', 'workshop.svg'), 'utf8'))
  const data = JSON.parse(call(['--at', '16', '--part', '5', '--format', 'json']))
  assert.equal(data.metrics.traces[4].held, 2)
  assert.equal(data.snapshot.stations[2][0].id, 5)
})

test('an edited public link can be opened offline and exported again', () => {
  for (const name of ['workshop', 'production', 'more-space', 'faster-machine']) {
    const file = 'examples/' + name + '.json'
    const link = call([file, '--at', '3.25', '--part', '4', '--format', 'link']).trim()
    const data = JSON.parse(call(['--from', link, '--format', 'json']))
    assert.deepEqual(data.line, JSON.parse(readFileSync(join(cwd, file), 'utf8')))
    assert.deepEqual(data.view, { time: 3.25, part: 4, origin: name === 'production' ? 'floor' : 'mill' })
    assert.equal(data.replay, link)
  }
})

test('a comparison link can point past the edited batch while the reference still runs', () => {
  const base = 'https://fantasyxv.github.io/projects/digital-twin-factory/?line='
  const code = 'mill-8-1-4-5-18-timing-conveyor1x4-buffer2-machine1-inspect1'
  const link = base + code + '#demo'
  const data = JSON.parse(call(['--from', link, '--format', 'json']))
  assert.equal(data.view.time, 18)
  assert.equal(data.snapshot.done, 8)
  assert.equal(data.metrics.duration, 13)
  assert.equal(data.replay, link)
  const svg = call(['--from', link, '--format', 'svg'])
  assert.ok(svg.includes('Snapshot at 18 s'))
  call(['--from', link, '--at', '30'], 1)
})

test('station sweeps have consistent totals in text, CSV and JSON', () => {
  const csv = call(['--sweep', '2', '--format', 'csv'])
  assert.match(csv, /4,29,0,11,15,8/)
  const data = JSON.parse(call(['--sweep', '3', '--format', 'json']))
  assert.equal(data.find((r) => r.value === 1).secondsSaved, 16)
  assert.match(call(['--sweep', '2']), /Station 2/)
})

test('existing files are left untouched', () => {
  const dir = mkdtempSync(join(tmpdir(), 'factory-flow-'))
  const dest = join(dir, 'example.csv')
  try {
    call(['--format', 'csv', '--out', dest])
    const first = readFileSync(dest, 'utf8')
    assert.match(call(['--format', 'svg', '--out', dest], 1), /already exists/)
    assert.equal(readFileSync(dest, 'utf8'), first)
  } finally {
    try {
      unlinkSync(dest)
    } catch (err) {
      if (err.code !== 'ENOENT') throw err
    }
    rmdirSync(dir)
  }
})

test('bad arguments, invalid links and out-of-range inputs return an error', () => {
  for (const args of [
    ['--at', ''],
    ['--part', '1.5'],
    ['--sweep', '6'],
    ['--format', 'html'],
    ['--at', '2', '--sweep', '1'],
    ['--format', 'link', '--sweep', '2'],
    ['--part', '1e9'],
    ['--from', 'https://example.org/'],
    ['--from', 'https://fantasyxv.github.io/projects/digital-twin-factory/?line=bad'],
    ['a', 'b'],
    ['--from', 'bad', 'a'],
    ['--unknown'],
    ['missing-line.json'],
  ]) {
    call(args, 1)
  }
})
