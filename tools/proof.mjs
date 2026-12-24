// The private batch stays in this process. MCP sees fixed catalog questions only.
// Optional second argument exports a new directory of source receipts and the
// local answer. Sharing that answer would disclose the input ticket details.
import { join, resolve } from 'node:path'
import { cpSync, existsSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { isolated, build, json, save, keys, scope } from './lab.mjs'
import { prove, evidence } from './receipts.mjs'
import { requested, docs } from './demo.mjs'
import { decide } from '../src/allocate.mjs'

const [name = 'last-roll', dir] = process.argv.slice(2)
const batch = requested(name)
if (dir && existsSync(dir)) throw new Error('Choose a new output directory')
await isolated(async base => {
  const built = build(base)
  assert.deepEqual(built.pin, json(join(evidence, 'pin.json')))
  const dest = join(base, 'fresh')
  const hits = await prove(base, built, dest)
  const result = decide(docs(hits), batch)
  const saved = json(join(dest, 'results.json'))
  const links = Object.fromEntries(result.cites.map(k => [k, {
    query: hits[k].query, objectId: hits[k].objectId,
    receipt: k + '.receipt.json', id: hits[k].receiptId,
    bundleSha256: saved[k].cite.bundleSha256
  }]))
  assert.equal(Object.keys(hits).length, keys.length)
  const answer = {
    scope,
    pin: built.pin, batch, result, links
  }
  if (dir) {
    const out = resolve(dir)
    mkdirSync(out)
    cpSync(dest, join(out, 'evidence'), { recursive: true, errorOnExist: true, force: false })
    save(join(out, 'answer.json'), answer)
  }
  console.log(JSON.stringify(answer, null, 2))
})
