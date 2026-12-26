# How a part moves through the line

[Project](../README.md) · [Scheduler](../src/model.ts) · [Independent checks](../verification/reference.mjs)

## The first hold

In the [workshop](../examples/workshop.json), the first part spends four seconds on a conveyor, three seconds in a machine and one second in inspection. The buffer adds no processing time. U1 therefore finishes at 8 s. Once the line is full, the machine can release another part every 3 s. For eight parts the last completion is `8 + 7 × 3 = 29` seconds.

For U5, the difference between ending a task and leaving its slot matters.

| Step | Entry | Work ends | Leaves | Why |
| --- | ---: | ---: | ---: | --- |
| Four belt sections combined | 4 | 8 | 10 | Both buffer slots are occupied at 8 s |
| Buffer | 10 | 10 | 16 | U3 and U4 are ahead in the machine queue |
| Machine | 16 | 19 | 19 | Three seconds of processing |
| Inspection | 19 | 20 | 20 | One final second |

At 8 s the first part is already complete, U2 occupies the machine, U3 and U4 fill the buffer, and U5–U8 occupy the belt. A part occupies its slot on the half-open interval `[entry, departure)`. This convention allows a departure and a new arrival at exactly the same instant.

## Scheduling rule

A belt with four sections becomes four serial single-capacity steps. A buffer of capacity `c` becomes one zero-cycle step with `c` places. A zero-capacity buffer disappears from the route. A part on an upstream machine continues occupying that machine until the next step can admit it.

For a particular part `i` and step `j`, consider the next arrival and the release of the oldest occupied slot. In first-in, first-out order that release belongs to part `i − capacity[j]`. If no earlier part held the slot, it is free at time zero.

```text
start(i, j) = max(arrival(i, j), release(i − capacity[j], j))
end(i, j) = start(i, j) + cycle(j)
release(i, j − 1) = start(i, j)
```

Arrival at the next step is attempted at the current work end. The last step releases immediately on completion. The first part is available at zero. Each subsequent feed is due one feed interval after the preceding part was **admitted**. Blocked entries therefore shift later offers. The scheduler stores one visit per part and expanded step. Both running time and trace storage scale with the product of those two counts.

## Measures

- **Held time** starts after a timed step finishes and ends when the part leaves. It ties up a machine or belt section.
- **Queue time** is time in a buffer. It still contributes to the part’s residence time.
- **Residence** equals active time plus held time plus queue time. `admissionSlip` is the difference between actual entry and an ideal uninterrupted feed, reported separately.
- **Mean parts on the line** equals the sum of all residence times divided by the batch duration. Peak occupancy uses net changes at each timestamp.
- **Mean completion spacing** is the interval between first and last completions divided by the number of gaps. A single part has no spacing and returns `null`.

## Build a compatible line

The [JSON reader](../src/input.ts) uses the same choices as the interactive editor. Copy one of the [examples](../examples) and change a single field to start.

| Field | Values |
| --- | --- |
| `batch` | 1 through 24 parts |
| `feed` | 0.5 to 4 seconds in 0.25 s increments |
| `stations` | 1 through 12 ordered stations, including at least one timed step |
| `conveyor` | `value` is 0.25, 0.5, 1, 2 or 4 seconds per section. `sections` is 1, 3 or 4. |
| `buffer` | `value` is an integer capacity from 0 through 4 |
| `machine`, `press`, `wash`, `inspect`, `label`, `pack` | `value` is 0.5 through 6 seconds in half-second increments |

The command line and CSV count stations, parts and slots from one. Internal visit objects use zero-based station and slot indices. A link carries only the bounded line settings, part, selected station, comparison baseline, time and view. Import uses the encoded parameters without accessing the network. Export opens the timing view and selects the station occupied by the followed part. If the baseline runs longer, a timing link can point beyond the edited batch’s completion.

```js
import { readLine, schedule, measure, moment } from './build/index.js'

const line = readLine({
  batch: 3,
  feed: 1,
  stations: [
    { kind: 'machine', value: 2 },
    { kind: 'inspect', value: 1 },
  ],
})
const run = schedule(line)
console.log(measure(run).duration) // 7
console.log(moment(run, 3).done)   // 1
```

## Limits

Every part follows the same route. Cycles are fixed, stations have no downtime, and a part can neither overtake another part nor take a rework path. A sensitivity sweep changes only one setting. Its best result applies to that comparison. For a real line, feed logs, measured service times, machine states and a validation period would all matter.

The [reference engine](../verification/reference.mjs) maintains queues rather than computing release times from prior paths. Within each quarter-second tick it moves parts downstream until all legal transfers at that instant have happened. This is exact for the supported input grid. The seeded comparison checks every entry, work end and departure in 1,000 lines. It checks consistency between two implementations of the same assumptions, without validating those assumptions against a plant.
