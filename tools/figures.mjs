import { mkdirSync, writeFileSync } from 'node:fs'
import { schedule, workshop, timeline, cursor } from '../build/index.js'

const run = schedule(workshop)
mkdirSync('docs', { recursive: true })
writeFileSync('docs/workshop.svg', timeline(run, cursor(run)))
