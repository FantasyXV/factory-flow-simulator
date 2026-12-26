// Deliberately slower than schedule(). Advance an independent FIFO machine
// in quarter-second ticks. Empty slots move upstream after every departure.
export function reference(line) {
  const route = []
  const paths = Array.from({ length: line.batch }, () => [])
  for (const [i, station] of line.stations.entries()) {
    if (station.kind === 'buffer' && station.value === 0) continue
    for (let n = 0; n < (station.sections ?? 1); n++) {
      const buffer = station.kind === 'buffer'
      route.push({
        number: i,
        section: n,
        ticks: buffer ? 0 : station.value * 4,
        capacity: buffer ? station.value : 1,
        queue: [],
      })
    }
  }
  function enter(index, part, tick) {
    const station = route[index]
    const end = tick + station.ticks
    station.queue.push({ part, end })
    paths[part].push({
      station: station.number,
      slot: station.section + (part % station.capacity),
      start: tick / 4,
      end: end / 4,
      leave: null,
    })
  }

  let done = 0,
    admitted = 0,
    due = 0
  const limit = line.batch * (route.reduce((sum, s) => sum + s.ticks, 0) + line.feed * 4) + 1
  for (let now = 0; now <= limit; now++) {
    let changed
    // Move everything possible at this instant, including zero-time buffer visits.
    do {
      changed = false
      for (let i = route.length - 1; i >= 0; i--) {
        const current = route[i].queue[0]
        if (!current || current.end > now) continue
        const next = route[i + 1]
        if (next && next.queue.length >= next.capacity) continue
        route[i].queue.shift()
        paths[current.part].at(-1).leave = now / 4
        if (next) enter(i + 1, current.part, now)
        else done++
        changed = true
      }
      const first = route[0]
      if (admitted < line.batch && now >= due && first.queue.length < first.capacity) {
        enter(0, admitted++, now)
        due = now + line.feed * 4
        changed = true
      }
    } while (changed)
    if (done === line.batch) return paths
  }
  throw new Error('Reference did not finish even within the fully serial bound')
}
