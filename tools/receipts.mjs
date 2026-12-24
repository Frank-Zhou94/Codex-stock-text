import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { image, json, keys, mount, queries, read, root, run, save, sha } from './lab.mjs'
import { withReader } from './stdio.mjs'

export const evidence = join(root, 'evidence')
const file = key => key + '.receipt.json'
const text = key => read(join(root, 'catalog', key + '.md'))
const objectText = key => {
  const body = text(key)
  return 'source: catalog/' + key + '.md\nlocator: lines 1-' + body.split('\n').length +
    '\n\n' + body.trim()
}

export async function retrieve(reader, pin) {
  const result = {}
  await withReader(reader, async rpc => {
    async function tool(name, args) {
      const r = await rpc('tools/call', { name, arguments: args })
      return r.structuredContent ?? JSON.parse(r.content[0].text)
    }
    const { mounts } = await tool('knolo_status', {})
    assert.equal(mounts.length, 1)
    assert.equal(mounts[0].status, 'ready')
    assert.equal(mounts[0].stateRoot, pin.stateRoot)
    const imageId = 'catalog'
    const { results } = await tool('knolo_verify', { imageId })
    assert.equal(results.length, 1)
    assert(results[0].valid && results[0].stateRoot === pin.stateRoot)
    assert.equal(results[0].byteSha256, pin.sha256)
    for (const [key, query] of Object.entries(queries)) {
      const search = await tool('knolo_search', { query, limit: 4, imageIds: [imageId] })
      assert.equal(search.hits.length, 1, key)
      const hit = search.hits[0]
      assert.equal(hit.kind, 'chunk')
      assert.equal(hit.match, 'all')
      assert.equal(hit.stateRoot, pin.stateRoot)
      assert.equal(hit.imageId, imageId)
      assert.equal(hit.receiptId, search.receipts[0].receiptId)
      const { objectId, stateRoot, receiptId } = hit
      const got = await tool('knolo_get', { imageId, objectId, stateRoot })
      assert.equal(got.objectId, objectId)
      assert.equal(got.stateRoot, stateRoot)
      assert.equal(got.content, objectText(key))
      assert.equal(hit.excerpt, got.content)
      assert.equal(hit.start, 0)
      assert.equal(hit.end, got.content.length)
      result[key] = { query, objectId, receiptId, content: got.content }
    }
    const q = await tool('knolo_search', { query: 'platinum wax ribbon', limit: 4 })
    assert.equal(q.hits.length, 0)
  })
  return result
}

// This extra check binds the *intended* rule to the returned range. Knolo checks
// receipt integrity. A genuine receipt for the tray cannot answer a serial question.
export function bind(key, bundle, objectId, pin) {
  const r = bundle.receipt
  assert.equal(bundle.type, 'openclaw-knolo-query-v1')
  assert.equal(bundle.pack.byteSha256, pin.sha256)
  assert.equal(bundle.pack.stateRoot, pin.stateRoot)
  assert.equal(r.query, queries[key], 'query differs from requested rule')
  assert.equal(r.imageId, 'catalog')
  assert.equal(r.hitCount, 1)
  assert.equal(r.match, 'all')
  assert.deepEqual(r.returned, [{ objectId, start: 0, end: objectText(key).length }])
}

function checkCli(reader, pack, path, pin, id) {
  const cli = cmd => JSON.parse(run(reader, 'cli', ['receipt', cmd, path, '--pack', pack]))
  const verify = cli('verify')
  const cite = cli('cite')
  assert(verify.ok && verify.decision === 'allow')
  assert.equal(verify.integrity, 'record-and-replay')
  assert.equal(verify.principal, 'box:reader')
  assert.equal(verify.byteSha256, pin.sha256)
  assert.equal(verify.stateRoot, pin.stateRoot)
  assert.equal(verify.receiptId, id)
  assert.equal(cite.version, 'knolo-verified-answer-v1')
  assert.equal(cite.bundleSha256, 'sha256-' + sha(path))
  assert.equal(cite.pack.byteSha256, pin.sha256)
  assert.equal(cite.pack.stateRoot, pin.stateRoot)
  return { verify, cite }
}

export async function prove(home, built, destination) {
  const { output, pin } = built
  const { receiver, config, pack, verify } = mount(home, output, pin)
  assert.equal(JSON.parse(verify).stateRoot, pin.stateRoot)
  const hits = await retrieve(receiver, pin)
  mkdirSync(destination)
  const statements = {}
  for (const name of [image, 'policy.json']) {
    copyFileSync(join(output, name), join(destination, name))
  }
  for (const key of keys) {
    const { receiptId, objectId, query } = hits[key]
    const path = join(receiver, file(key))
    run(receiver, 'cli', ['receipt', 'export', receiptId, '--config', config, '--out', path])
    const bundle = json(path)
    bind(key, bundle, objectId, pin)
    const cli = checkCli(receiver, pack, path, pin, receiptId)
    statements[key] = { query, objectId, ...cli }
    copyFileSync(path, join(destination, file(key)))
  }
  save(join(destination, 'pin.json'), pin)
  save(join(destination, 'results.json'), statements)
  return hits
}

export async function inspect(home, dir = evidence) {
  const list = [image, 'policy.json', 'pin.json', 'results.json', ...keys.map(file)]
  assert.deepEqual(readdirSync(dir).sort(), list.sort())
  const pin = json(join(dir, 'pin.json'))
  const stored = json(join(dir, 'results.json'))
  const { receiver, pack } = mount(home, dir, pin)
  const hits = await retrieve(receiver, pin)
  const bundles = {}
  assert.deepEqual(Object.keys(stored).sort(), [...keys].sort())
  for (const key of keys) {
    const path = join(receiver, file(key))
    copyFileSync(join(dir, file(key)), path)
    const bundle = json(path)
    bundles[key] = bundle
    assert.deepEqual(bundle.policy, json(join(dir, 'policy.json')))
    const cli = checkCli(receiver, pack, path, pin, bundle.receipt.receiptId)
    const { query, objectId } = hits[key]
    bind(key, bundle, objectId, pin)
    assert.deepEqual(stored[key], { query, objectId, ...cli })
  }
  // Exercise all 42 wrong rule-to-receipt pairings with intact proof files.
  let negatives = 0
  for (const a of keys) for (const b of keys) if (a !== b) {
    assert.throws(() => bind(a, bundles[b], hits[a].objectId, pin), /query differs/)
    negatives++
  }
  console.log('Verified', keys.length, 'queries, complete matching records, exported receipts and citations.')
  console.log('Rejected', negatives, 'unrelated but authentic receipts. An absent topic had zero hits.')
  return hits
}
