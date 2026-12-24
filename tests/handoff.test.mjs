import assert from 'node:assert/strict'
import test from 'node:test'
import { join } from 'node:path'
import { keys, sha, json, image, queries, scope } from '../tools/lab.mjs'
import { bind, evidence } from '../tools/receipts.mjs'
import { checkDecision } from '../tools/check-answer.mjs'
import { disk, batches } from '../tools/demo.mjs'
import { decide } from '../src/allocate.mjs'

const pin = json(join(evidence, 'pin.json'))
const proof = json(join(evidence, 'results.json'))
const records = disk()
const hits = Object.fromEntries(keys.map(k => [k, {
  objectId: proof[k].objectId, query: queries[k], content: records[k]
}]))

test('The saved image, seven bundles and citations are internally consistent', () => {
  assert.equal(sha(join(evidence, image)), pin.sha256)
  for (const key of keys) {
    const path = join(evidence, key + '.receipt.json')
    const item = json(path)
    const p = proof[key]
    bind(key, item, p.objectId, pin)
    assert.equal(p.verify.receiptId, item.receipt.receiptId)
    assert.equal(p.cite.bundleSha256, 'sha256-' + sha(path))
    assert.equal(p.verify.integrity, 'record-and-replay')
    for (const other of keys) if (other !== key) {
      assert.throws(() => bind(other, item, hits[other].objectId, pin), /query differs/)
    }
  }
})

function sample(batch) {
  const result = decide(records, batch)
  const links = Object.fromEntries(result.cites.map(key => [key, {
    query: queries[key], objectId: proof[key].objectId,
    receipt: key + '.receipt.json', id: proof[key].verify.receiptId,
    bundleSha256: proof[key].cite.bundleSha256
  }]))
  return structuredClone({ scope, batch, pin, result, links })
}
test('A valid source bundle cannot justify the wrong conclusion or a different input', () => {
  const input = batches.find(c => c.id === 'two-kits').batch
  const read = a => checkDecision(input, a, pin, hits, proof)
  assert.equal(read(sample(input)).action, 'ASK')
  const checks = [
    [a => { a.scope = 'certified' }, /different scope/],
    [a => { a.alternative = [] }, /unexpected answer/],
    [a => { a.links.stock.price = 400 }, /unexpected link/],
    [a => { a.batch.stock.CLIP++ }, /different input/],
    [a => { a.result.action = 'PICK' }, /decision differs/],
    [a => { a.result.ask.field = 'tray' }, /decision differs/],
    [a => { delete a.links.stock }, /missing or extra/],
    [a => { a.links.serial = a.links.direct }, /unrelated query/],
    [a => { a.links.serial.objectId = proof.tray.objectId }, /unrelated object/],
    [a => { a.links.serial.id = proof.tray.verify.receiptId }, /unrelated receipt/],
    [a => { a.links.serial.receipt = 'tray.receipt.json' }, /unexpected attachment/],
    [a => { a.links.serial.bundleSha256 = proof.tray.cite.bundleSha256 }, /unrelated citation/]
  ]
  for (const [change, err] of checks) {
    const a = sample(input)
    change(a)
    assert.throws(() => read(a), err)
  }
})
test('A receiver recomputes every example, including quantities and conflict witnesses', () => {
  for (const { batch, expect } of batches) {
    const answer = sample(batch)
    assert.equal(checkDecision(batch, answer, pin, hits, proof).action, expect)
  }
})
