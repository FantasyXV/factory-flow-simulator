# Factory Flow Simulator

[Open the workshop at 8 seconds](https://fantasyxv.github.io/projects/digital-twin-factory/?line=mill-8-1-1-5-8-timing-conveyor1x4-buffer2-machine3-inspect1#demo) · [繁體中文](README.zh-Hant.md) · [How the scheduler works](docs/method.md)

**Would a bigger waiting area make this factory faster?** I built a small production line so I could pause at the first blocked part, follow it through the queue, and try a change without touching a real machine.

With eight parts, doubling the buffer delays the first stoppage by three seconds. The batch still takes **29 seconds**. Shortening the machining cycle from three seconds to one cuts the total to **13 seconds**.

[![Timeline for the eight-part example. U5 spends eight seconds processing or moving, two stuck on the belt and six in a queue.](docs/workshop.svg)](https://fantasyxv.github.io/projects/digital-twin-factory/#compare-line)

[Follow U5 through all three lines](https://fantasyxv.github.io/projects/digital-twin-factory/#compare-line). Try U8 to see where the first blockage moved. [Run the same examples in TypeScript](https://fantasyxv.github.io/code/#line).

## Try the three runs

Each replay opens the same scheduling model in the browser. Follow U5 or drag the time marker. The vertical steps count finished parts.

| Change | First hold | Last part out | Open the result |
| --- | ---: | ---: | --- |
| [Original line](examples/workshop.json) | 8 s, U5 | 29 s | [Follow U5](https://fantasyxv.github.io/projects/digital-twin-factory/?line=mill-8-1-1-5-8-timing-conveyor1x4-buffer2-machine3-inspect1#demo) |
| [Buffer from 2 to 4 places](examples/more-space.json) | 11 s, U8 | 29 s | [Find the later stop](https://fantasyxv.github.io/projects/digital-twin-factory/?line=mill-8-1-1-8-11-timing-conveyor1x4-buffer4-machine3-inspect1#demo) |
| [Machine from 3 s to 1 s](examples/faster-machine.json) | None | 13 s | [Compare both curves](https://fantasyxv.github.io/projects/digital-twin-factory/?line=mill-8-1-3-5-8-timing-conveyor1x4-buffer2-machine1-inspect1#demo) |

At 8 seconds in the original run, U5 has finished crossing the belt. U3 and U4 already fill the buffer, so U5 occupies the last belt section for two extra seconds. It enters the buffer at 10 seconds and reaches the machine at 16. More buffer space moves that wait downstream. Only one machine can start a part every three seconds until its cycle changes.

## Reproduce it locally

Use Node.js 20.18 or later. The only development dependency is TypeScript. The compiled tool runs locally with no network connection.

```sh
npm ci
npm test
node tools/flow.mjs --part 5 --at 8
```

The first lines should read `8 parts in 29 s` and `First completion at 8 s  |  peak on line 8`. The report ends with a replay link. To inspect how a station affects the rest of the line, change just that station across every allowed setting.

```sh
node tools/flow.mjs --sweep 2
node tools/flow.mjs --sweep 3
node tools/flow.mjs examples/production.json --sweep 5
```

The [larger example](examples/production.json) sends 24 parts through 12 stations. Changing its machining cycle from 3 s to 1 s moves completion from 88.5 s to 63.5 s. The first hold still happens at 5 s on the conveyor before the press.

## Take the result with you

```sh
node tools/flow.mjs examples/more-space.json --format link
node tools/flow.mjs --format csv --out visits.csv
node tools/flow.mjs --format svg --out timeline.svg
node tools/flow.mjs --at 8 --format json
```

CSV gives one row per visit with entry, work completion and departure. SVG separates processing, equipment holds and queue time. JSON includes the snapshot, per-station totals and each part’s trace. `--out` creates a new file and refuses to overwrite one.

An edited line goes the other way too. In the [web editor](https://fantasyxv.github.io/projects/digital-twin-factory/#demo), change a station and use **Copy link**. Paste that URL after `--from` in quotes. The tool reads its parameters offline.

```sh
node tools/flow.mjs --from "https://fantasyxv.github.io/projects/digital-twin-factory/?line=mill-8-1-3-5-8-timing-conveyor1x4-buffer2-machine1-inspect1#demo" --format json
```

## What this project covers

This repository makes the [scheduling core from my public editor](https://github.com/FantasyXV/fantasyxv.github.io/blob/33145599b8a96ba90fcb3f67512c51b39ba72602/src/line/model.ts) available with a command-line interface, reporting and an independent reference simulation. Each run has one route, a finite batch, fixed cycle times and first-in, first-out queues. All examples are synthetic. These timings describe the examples, without forecasting a physical line or controlling equipment.

The [reference implementation](verification/reference.mjs) advances in quarter-second steps. The tests compare all visit times against it on 1,000 seeded layouts. They also exercise empty buffers, simultaneous handoffs, input validation, chart regeneration and links that point beyond the end of a faster batch.

[Edit the sample JSON](examples/workshop.json) · [Read the model](src/model.ts) · [See assumptions and limits](docs/method.md) · [More work by Kuan-Ting Lu](https://fantasyxv.github.io/)
