import { partTimes } from './analysis.js'
import type { Run } from './model.js'
import type { Cursor } from './replay.js'

// The figure contains only fixed labels and numbers from a validated line.
export function timeline(run: Run, cursor: Cursor) {
  const { parts, line, duration } = run
  const selected = partTimes(line, parts[cursor.part - 1])
  const width = 1100,
    left = 87,
    right = 980,
    top = 168,
    pitch = 39
  const bottom = top + parts.length * pitch,
    height = bottom + 108
  const axisEnd = Math.max(cursor.time, duration)
  const x = (time: number) => left + ((right - left) * time) / axisEnd
  const ink = '#fffaf1',
    secondary = '#c2d0e0',
    rule = '#324457',
    paper = '#0b1524',
    active = '#65d8ce',
    held = '#ff9365',
    queue = '#f2d289'
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`,
    `<title id="title">Production timeline for ${line.batch} parts over ${duration} seconds</title>`,
    `<desc id="desc">Each part has one row. U${selected.id} spends ${selected.active} seconds working or moving, ${selected.held} held on equipment and ${selected.queued} in a buffer.</desc>`,
    `<rect width="${width}" height="${height}" rx="14" fill="${paper}"/>`,
    `<defs>
      <pattern id="held" width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="8" height="8" fill="${held}"/>
        <path d="M-2 2L2 -2M0 8L8 0M6 10L10 6" stroke="#913c21" stroke-width="1.5"/>
      </pattern>
      <pattern id="queue" width="7" height="7" patternUnits="userSpaceOnUse">
        <rect width="7" height="7" fill="${queue}"/><circle cx="3.5" cy="3.5" r="1" fill="#805b29"/>
      </pattern>
    </defs>`,
    '<g font-family="Segoe UI, Arial, sans-serif" font-variant-numeric="tabular-nums">',
  ]
  function label(x: number, y: number, word: string, size = 17, color = ink, bold = 400, align = 'start') {
    out.push(
      `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${bold}" text-anchor="${align}">${word}</text>`,
    )
  }
  label(36, 53, 'Where each part spends its time', 32, ink, 600)
  label(
    1062,
    52,
    `${parts.length} ${parts.length === 1 ? 'part' : 'parts'} in ${duration} s`,
    23,
    ink,
    600,
    'end',
  )
  const keys: [number, string, string][] = [
    [36, active, 'Processing or moving'],
    [300, 'url(#held)', 'Held on equipment'],
    [543, 'url(#queue)', 'Waiting in a buffer'],
  ]
  for (const [pos, fill, text] of keys) {
    out.push(`<rect x="${pos}" y="83" width="27" height="16" rx="2" fill="${fill}"/>`)
    label(pos + 38, 97, text, 17, secondary)
  }
  label(1062, 97, `Snapshot at ${cursor.time} s`, 17, secondary, 400, 'end')
  out.push(`<path d="M36 119H1064" stroke="${rule}"/>`)
  out.push(
    `<rect x="20" width="1060" y="${top + (selected.id - 1) * pitch}" height="${pitch}" rx="4" fill="#1c2b40"/>`,
  )
  const step =
    [0.25, 0.5, 1, 2, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240].find((n) => axisEnd / n <= 9) ?? axisEnd
  for (let t = 0; t < axisEnd - step * 0.56; t += step) {
    out.push(`<path d="M${x(t)} ${top - 5}V${bottom}" stroke="${rule}"/>`)
    label(x(t), 151, t + ' s', 15, secondary, 400, 'middle')
  }
  label(right, 151, axisEnd + ' s', 15, secondary, 400, 'middle')
  out.push(`<path d="M${right} ${top - 5}V${bottom}" stroke="${rule}"/>`)

  for (const part of parts) {
    const y = top + (part.id - 1) * pitch + pitch / 2
    const color = part.id === selected.id ? ink : secondary
    label(left - 20, y + 6, 'U' + part.id, 17, color, 600, 'end')
    label(1062, y + 6, part.done + ' s', 16, color, 600, 'end')
    const spans: { start: number; end: number; fill: string }[] = []
    function add(start: number, end: number, fill: string) {
      if (start === end) return
      const prev = spans.at(-1)
      if (prev?.fill === fill) prev.end = end
      else spans.push({ start, end, fill })
    }
    for (const v of part.visits) {
      add(v.start, v.end, active)
      add(v.end, v.leave, line.stations[v.station].kind === 'buffer' ? 'url(#queue)' : 'url(#held)')
    }
    const bar = part.id === selected.id ? 24 : 16
    for (const s of spans) {
      out.push(
        `<rect x="${x(s.start)}" y="${y - bar / 2}" width="${x(s.end) - x(s.start)}" height="${bar}" fill="${s.fill}"/>`,
      )
    }
  }
  const marker = x(cursor.time)
  out.push(`<path d="M${marker} ${top - 5}V${bottom + 5}" stroke="${paper}" stroke-width="4"/>`)
  out.push(
    `<path d="M${marker} ${top - 5}V${bottom + 5}" stroke="${ink}" stroke-width="2" stroke-dasharray="5 3"/>`,
  )
  out.push(`<path d="M36 ${bottom + 22}H1064" stroke="${rule}"/>`)
  label(36, bottom + 57, `U${selected.id} on the line for ${selected.residence} s`, 20, ink, 600)
  label(36, bottom + 84, `Entered at ${selected.enter} s and finished at ${selected.done} s`, 16, secondary)
  label(
    1062,
    bottom + 68,
    `${selected.active} s working or moving   /   ${selected.held} s held   /   ${selected.queued} s queued`,
    19,
    ink,
    600,
    'end',
  )
  out.push('</g>', '</svg>')
  return out.join('\n') + '\n'
}
