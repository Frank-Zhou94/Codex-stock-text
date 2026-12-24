import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { keys, read, json, root } from './lab.mjs'
import { decide } from '../src/allocate.mjs'

export const batches = json(join(root, 'examples', 'batches.json'))
export const disk = () => Object.fromEntries(keys.map(k => [k, read(join(root,'catalog',k + '.md'))]))
export const docs = hits => Object.fromEntries(keys.map(k => [k, hits[k].content]))

export function requested(arg) {
  const item = batches.find(e => e.id === arg)
  if (item) return item.batch
  const bytes = readFileSync(arg === '-' ? 0 : arg)
  if (bytes.length > 16384) throw new TypeError('The input must be at most 16 KiB')
  return JSON.parse(bytes.toString('utf8'))
}
export function summarize(batch, records) {
  const result = decide(records, batch)
  switch (result.action) {
    case 'PICK': return 'PICK   ' + result.picks.map(r => r.id + ' → ' + r.kit.join('+')).join(', ')
    case 'ASK': return 'ASK    ' + result.ask.id + ' ' + result.ask.field + ' · ' +
      result.feasible + '/' + result.total + ' feasible · ' + result.depth + ' questions at most'
    case 'HOLD': return 'HOLD   blocked ' + result.blocker.tickets.join(', ') +
      ' · minimum extra pieces for batch ' + result.restock.units
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const arg = process.argv[2]
  if (arg) console.log(JSON.stringify(decide(disk(), requested(arg)), null, 2))
  else for (const item of batches) console.log(item.id.padEnd(16), summarize(item.batch, disk()))
}
