import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import {
  cursor,
  measure,
  moment,
  readLine,
  replay,
  schedule,
  sweep,
  timeline,
  visitLog,
  workshop,
} from '../build/index.js'
import { readSetup } from '../build/setup.js'

const help = `Factory Flow Simulator

  node tools/flow.mjs [line.json] [options]
  node tools/flow.mjs --from "<portfolio link>" [options]

Defaults to the eight-part workshop and the first hold, if one occurs.

  --at SEC      Snapshot time in 0.05 s steps
  --part N      Highlight one part, starting at 1
  --sweep N     Try every allowed value for station N, starting at 1
  --format F    text (default), json, csv, svg or link
  --from LINK   Read the encoded setup locally. No request is made.
  --out PATH    Save to a new file. Existing files are never overwritten.
  --help        Show these instructions

With --sweep, choose text, json or csv. Use --part and --at for a single run.
`

function numeric(value, field) {
  if (value === undefined) return undefined
  if (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value)))
    throw new Error(field + ' needs a number')
  return Number(value)
}

function openLink(text) {
  const u = new URL(text)
  if (
    u.origin !== 'https://fantasyxv.github.io' ||
    !/^\/(zh\/)?projects\/digital-twin-factory\/$/.test(u.pathname)
  ) {
    throw new Error('Expected a link from the Digital Twin Factory demo')
  }
  const setup = readSetup(u.searchParams.get('line') ?? '')
  if (!setup) throw new Error('Invalid or missing line parameters')
  return setup
}

function describe(run, view) {
  const stats = measure(run)
  const selected = stats.traces[view.part - 1]
  const snapshot = moment(run, view.time)
  const waiting = selected.held + selected.queued
  const first = run.block
  const lines = [
    run.parts.length + ' parts in ' + run.duration + ' s',
    'First completion at ' + stats.firstCompletion + ' s  |  peak on line ' + stats.peakInLine,
    first
      ? 'First hold at ' + first.at + ' s  |  U' + first.id + ' on station ' + (first.station + 1)
      : 'No equipment hold.',
    '',
    'At ' + view.time + ' s  |  ' + snapshot.done + ' complete, ' + snapshot.pending + ' waiting for entry',
  ]
  for (const [i, parts] of snapshot.stations.entries()) {
    const names = parts.map((p) => 'U' + p.id + ' ' + p.state).join(', ')
    lines.push(('  ' + (i + 1) + '  ' + run.line.stations[i].kind).padEnd(18) + (names || '-'))
  }
  lines.push(
    '',
    'U' + view.part + '  |  entered at ' + selected.enter + ' s, finished at ' + selected.done + ' s',
    '  ' +
      selected.active +
      ' s working or moving, ' +
      waiting +
      ' s waiting (' +
      selected.held +
      ' s held, ' +
      selected.queued +
      ' s queued).',
    '',
    'Open the timeline',
    replay(run, view),
  )
  return lines.join('\n') + '\n'
}

function sensitivity(line, station, format) {
  if (!['text', 'csv', 'json'].includes(format)) throw new Error('Use text, csv or json for a sweep')
  const rows = sweep(line, station)
  if (format === 'json') return JSON.stringify(rows, null, 2) + '\n'
  if (format === 'csv') {
    const keys = Object.keys(rows[0])
    return [keys.join(','), ...rows.map((r) => keys.map((k) => r[k]).join(','))].join('\r\n') + '\r\n'
  }
  const spec = line.stations[station - 1]
  const units =
    spec.kind === 'buffer' ? 'places' : spec.kind === 'conveyor' ? 'seconds per section' : 'seconds per cycle'
  const output = [
    'Station ' + station + '  |  ' + spec.kind + '  |  ' + units + '  (* current)',
    '  Setting   Finish s    Saved s   First hold s   Mean stay s   Peak parts',
  ]
  for (const r of rows)
    output.push(
      (r.value === spec.value ? '*' : ' ') +
        String(r.value).padStart(8) +
        String(r.duration).padStart(11) +
        String(r.secondsSaved).padStart(11) +
        String(r.firstHold ?? '-').padStart(15) +
        r.meanResidence.toFixed(2).padStart(14) +
        String(r.peakInLine).padStart(13),
    )
  return output.join('\n') + '\n'
}

function main() {
  const { values: v, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      at: { type: 'string' },
      part: { type: 'string' },
      sweep: { type: 'string' },
      from: { type: 'string' },
      format: { type: 'string', default: 'text' },
      out: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (v.help) {
    process.stdout.write(help)
    return
  }
  if (positionals.length > 1 || (v.from !== undefined && positionals.length))
    throw new Error('Choose one JSON file or one --from link')
  const setup = v.from === undefined ? undefined : openLink(v.from)
  const line = positionals.length
    ? readLine(JSON.parse(readFileSync(positionals[0], 'utf8').replace(/^\uFEFF/, '')))
    : (setup?.line ?? workshop)

  let data
  if (v.sweep !== undefined) {
    if (v.part !== undefined || v.at !== undefined)
      throw new Error('Use --part and --at only for a single run')
    data = sensitivity(line, numeric(v.sweep, '--sweep'), v.format)
  } else {
    const run = schedule(line)
    const view = cursor(run, numeric(v.part, '--part'), numeric(v.at, '--at'), setup)
    switch (v.format) {
      case 'text':
        data = describe(run, view)
        break
      case 'csv':
        data = visitLog(run)
        break
      case 'link':
        data = replay(run, view) + '\n'
        break
      case 'svg':
        data = timeline(run, view)
        break
      case 'json':
        data =
          JSON.stringify(
            {
              line,
              view,
              firstHold: run.block,
              snapshot: moment(run, view.time),
              metrics: measure(run),
              replay: replay(run, view),
            },
            null,
            2,
          ) + '\n'
        break
      default:
        throw new Error('Choose text, csv, link, svg or json for --format')
    }
  }
  if (v.out !== undefined) writeFileSync(v.out, data, { flag: 'wx' })
  else process.stdout.write(data)
}

try {
  main()
} catch (error) {
  console.error(
    'Factory flow —',
    error.code === 'EEXIST' ? 'Output already exists. Pick a new filename.' : error.message,
  )
  process.exitCode = 1
}
