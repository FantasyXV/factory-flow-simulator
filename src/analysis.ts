import { type Line, type Run, type Unit, schedule } from './model.js'
import { settings } from './setup.js'

/** Per-part seconds from admission to completion. Waiting to be admitted is separate. */
export function partTimes(line: Line, part: Unit) {
  let active = 0,
    held = 0,
    queued = 0
  for (const v of part.visits) {
    active += v.end - v.start
    if (line.stations[v.station].kind === 'buffer') queued += v.leave - v.end
    else held += v.leave - v.end
  }
  return {
    id: part.id,
    enter: part.enter,
    done: part.done,
    active,
    held,
    queued,
    residence: part.done - part.enter,
    admissionSlip: part.enter - (part.id - 1) * line.feed,
  }
}

/** Half-open intervals make a simultaneous departure and entry one exchange. */
function peak(events: Map<number, number>) {
  let high = 0,
    current = 0
  for (const [, delta] of [...events.entries()].sort(([a], [b]) => a - b)) {
    current += delta
    high = Math.max(current, high)
  }
  return high
}

export function measure(run: Run) {
  const { parts, line, duration } = run
  const events = new Map<number, number>()
  const stations = line.stations.map((s, i) => ({
    number: i + 1,
    kind: s.kind,
    slots: s.kind === 'buffer' ? s.value : (s.sections ?? 1),
    active: 0,
    held: 0,
    queued: 0,
  }))
  const traces = parts.map((part) => {
    events.set(part.enter, (events.get(part.enter) ?? 0) + 1)
    events.set(part.done, (events.get(part.done) ?? 0) - 1)
    for (const v of part.visits) {
      const totals = stations[v.station]
      totals.active += v.end - v.start
      if (totals.kind === 'buffer') totals.queued += v.leave - v.end
      else totals.held += v.leave - v.end
    }
    return partTimes(line, part)
  })
  const area = traces.reduce((sum, p) => sum + p.residence, 0)
  return {
    firstCompletion: parts[0].done,
    duration,
    meanSpacing: parts.length === 1 ? null : (duration - parts[0].done) / (parts.length - 1),
    peakInLine: peak(events),
    meanInLine: area / duration,
    meanResidence: area / parts.length,
    stations,
    traces,
  }
}

// Change a single station without modifying the source line. A buffer holds
// parts, a conveyor value is seconds per section, all other values are cycles.
export function sweep(line: Line, station: number) {
  if (!Number.isInteger(station) || station < 1 || station > line.stations.length) {
    throw new RangeError('Choose a station from 1 to ' + line.stations.length)
  }
  const index = station - 1
  const original = schedule(line).duration
  return settings(line.stations[index].kind).map((value) => {
    const stations = line.stations.slice()
    stations[index] = { ...stations[index], value }
    const run = schedule({ ...line, stations })
    const report = measure(run)
    return {
      value,
      duration: run.duration,
      secondsSaved: original - run.duration,
      firstHold: run.block?.at ?? null,
      meanResidence: report.meanResidence,
      peakInLine: report.peakInLine,
    }
  })
}
