import { production, workshop, schedule, type Run } from './model.js'
import { encodeSetup, type Setup } from './setup.js'

export type Cursor = { part: number; time: number; origin?: Setup['origin'] }

export function cursor(run: Run, part?: number, time?: number, source?: Setup): Cursor {
  const selected = part ?? source?.part ?? run.block?.id ?? 1
  const at = time ?? source?.time ?? run.block?.at ?? run.parts[selected - 1]?.enter
  if (!Number.isInteger(selected) || selected < 1 || selected > run.line.batch) {
    throw new RangeError('Choose a part from 1 to ' + run.line.batch)
  }
  // In the editor's comparison view the original batch can still be running
  // after this one has finished. Preserve that instant on import.
  let end = run.duration
  if (source?.view === 'timing') {
    const baseline = source.origin === 'floor' ? production : workshop
    end = Math.max(end, schedule({ ...baseline, batch: run.line.batch }).duration)
  }
  if (!Number.isInteger(at * 20) || at < 0 || at > end) {
    throw new RangeError('Time must be in 0.05 s steps between 0 and ' + end + ' s')
  }
  return source ? { part: selected, time: at, origin: source.origin } : { part: selected, time: at }
}

// Construct the link locally. The simulator contacts no service.
// The website compares the full production route to the matching reference.
export function replay(run: Run, view: Cursor, lang: 'en' | 'zh' = 'en') {
  const { line } = run
  const floor = production.stations
  const isFloor =
    line.stations.length === floor.length && line.stations.every((s, i) => s.kind === floor[i].kind)
  const part = run.parts[view.part - 1]
  const current = part.visits.find((v) => v.start <= view.time && view.time < v.leave)
  const state: Setup = {
    origin: view.origin ?? (isFloor ? 'floor' : 'mill'),
    line,
    selected:
      current?.station ?? (view.time < part.enter ? part.visits[0].station : part.visits.at(-1)!.station),
    part: view.part,
    time: view.time,
    view: 'timing',
  }
  return (
    'https://fantasyxv.github.io/' +
    (lang === 'zh' ? 'zh/' : '') +
    'projects/digital-twin-factory/?line=' +
    encodeSetup(state) +
    '#demo'
  )
}
