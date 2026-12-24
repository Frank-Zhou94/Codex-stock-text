import assert from 'node:assert/strict'
import { join } from 'node:path'
import { isolated, build, json, keys, sha, image } from './lab.mjs'
import { inspect, evidence } from './receipts.mjs'
import { batches, disk, docs, summarize } from './demo.mjs'
import { decide } from '../src/allocate.mjs'

await isolated(async base => {
  const { output, pin } = build(base)
  assert.deepEqual(pin, json(join(evidence, 'pin.json')))
  for (const f of [image, 'policy.json']) assert.equal(sha(join(output, f)), sha(join(evidence, f)))
  console.log('Rebuilt exact files.v5', pin.sha256)
  console.log('State root', pin.stateRoot)
  const hits = await inspect(base)
  const records = docs(hits)
  for (const key of keys) assert(records[key].endsWith(disk()[key].trim()))
  for (const entry of batches) {
    const verdict = decide(records, entry.batch)
    assert.equal(verdict.action, entry.expect)
    assert.deepEqual(verdict, decide(disk(), entry.batch))
    console.log(entry.id.padEnd(16), summarize(entry.batch, records))
  }
})
