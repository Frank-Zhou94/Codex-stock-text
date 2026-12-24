// Recompute from the given input, never from claims in the answer.
// The caller still needs a trusted copy of this repository and the input.
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { json, isolated, build, sha, image, scope } from './lab.mjs'
import { inspect, evidence } from './receipts.mjs'
import { docs, requested } from './demo.mjs'
import { decide } from '../src/allocate.mjs'

export function checkDecision(input, answer, pin, hits, checked) {
  assert.deepEqual(Object.keys(answer).sort(), ['batch', 'links', 'pin', 'result', 'scope'], 'unexpected answer fields')
  assert.equal(answer.scope, scope, 'different scope')
  assert.deepEqual(answer.batch, input, 'different input')
  assert.deepEqual(answer.pin, pin, 'different catalog')
  const result = decide(docs(hits), input)
  assert.deepEqual(answer.result, result, 'decision differs from recomputation')
  assert.deepEqual(Object.keys(answer.links).sort(), [...result.cites].sort(), 'missing or extra references')
  for (const key of result.cites) {
    const ref = answer.links[key], actual = checked[key]
    assert.deepEqual(Object.keys(ref).sort(), ['bundleSha256', 'id', 'objectId', 'query', 'receipt'],
      'unexpected link fields')
    assert.equal(ref.query, hits[key].query, 'unrelated query')
    assert.equal(ref.objectId, hits[key].objectId, 'unrelated object')
    assert.equal(ref.id, actual.verify.receiptId, 'unrelated receipt')
    assert.equal(ref.receipt, key + '.receipt.json', 'unexpected attachment')
    assert.equal(ref.bundleSha256, actual.cite.bundleSha256, 'unrelated citation')
  }
  return result
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [name, dir] = process.argv.slice(2)
  if (!name || !dir) throw new TypeError('Expected an input case or file and an answer directory')
  const input = requested(name)
  const answer = json(join(dir, 'answer.json'))
  const folder = join(dir, 'evidence')
  await isolated(async base => {
    const { output, pin } = build(base)
    assert.deepEqual(pin, json(join(evidence, 'pin.json')))
    assert.deepEqual(pin, json(join(folder, 'pin.json')))
    for (const f of [image, 'policy.json']) {
      assert.equal(sha(join(output, f)), sha(join(folder, f)), 'different image or policy')
    }
    const hits = await inspect(base, folder)
    const result = checkDecision(input, answer, pin, hits, json(join(folder, 'results.json')))
    console.log('Recomputed', result.action, 'for the supplied input with', result.cites.length, 'rule references.')
  })
}
