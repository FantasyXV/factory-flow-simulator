import { defaults, type Kind, type Line, type Station } from './model.js'
import { batches, intervals, settings, stationLimit } from './setup.js'

function fields(value: unknown, allowed: string[], where: string) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(where + ' must be an object')
  }
  if (Object.keys(value).some((k) => !allowed.includes(k))) throw new TypeError('Unknown field in ' + where)
  return value as Record<string, unknown>
}

function choice(value: unknown, allowed: number[], field: string) {
  if (typeof value !== 'number' || !allowed.includes(value)) {
    throw new RangeError(field + ' must be one of ' + allowed.join(', '))
  }
  return value
}

function station(value: unknown, index: number): Station {
  const at = 'station ' + (index + 1)
  const row = fields(value, ['kind', 'value', 'sections'], at)
  if (typeof row.kind !== 'string' || !Object.hasOwn(defaults, row.kind)) {
    throw new TypeError(at + ' needs a supported kind')
  }
  const kind = row.kind as Kind
  const duration = choice(row.value, settings(kind), at + ' value')
  if (kind === 'conveyor') {
    return { kind, value: duration, sections: choice(row.sections, [1, 3, 4], at + ' sections') }
  }
  if ('sections' in row) throw new TypeError('Only a conveyor has sections (' + at + ')')
  return { kind, value: duration }
}

// Validate once when a JSON document enters the scheduler. These bounds and
// quarter-second cycles match the interactive editor that opens replay links.
export function readLine(value: unknown): Line {
  const row = fields(value, ['feed', 'batch', 'stations'], 'line')
  const batch = choice(row.batch, batches, 'batch')
  const feed = choice(row.feed, intervals, 'feed')
  if (!Array.isArray(row.stations) || !row.stations.length || row.stations.length > stationLimit) {
    throw new RangeError('Provide 1 to ' + stationLimit + ' stations')
  }
  const stations = Array.from(row.stations, station)
  if (stations.every((s) => s.kind === 'buffer')) throw new RangeError('Include at least one timed station')
  return { batch, feed, stations }
}
