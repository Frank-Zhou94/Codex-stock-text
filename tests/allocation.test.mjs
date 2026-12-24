import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { catalog, decide, parts } from '../src/allocate.mjs'
import { json, keys, read, root } from '../tools/lab.mjs'
import { conflict, reference } from './oracle.mjs'

const records = Object.fromEntries(keys.map(k => [k, read(join(root, 'catalog', k + '.md'))]))
const batches = json(join(root, 'examples/batches.json'))
const piece = row => row.kit.join('+')
const demo = id => batches.find(x => x.id === id).batch

function certify(batch) {
  const d = decide(records, batch)
  const model = reference(batch)
  assert.equal(d.action, model.action)
  assert.equal(d.depth, model.depth)
  assert.equal(d.total, model.worlds.length)
  assert.equal(d.feasible, model.feasible)
  assert(d.cites.length === new Set(d.cites).size && d.cites.every(k => k in records))
  if (d.action === 'ASK') {
    assert.equal(d.ask.id, model.id)
    assert.equal(d.ask.field, model.field)
    assert.equal(d.reason, d.total === d.feasible ? 'different-kits' : 'conditional-stock')
    const [a, b] = d.ask.branches
    assert.equal(a.total + b.total, d.total)
    assert.equal(a.feasible + b.feasible, d.feasible)
    assert.equal(1 + Math.max(a.depth, b.depth), d.depth)
    assert(!d.picks)
    return d
  }
  const picked = d.picks || d.restock.after
  assert.deepEqual(picked.map(p => p.id), model.ts.map(t => t.id))
  assert.deepEqual(picked.map(piece), model.best.basket)
  for (const p of picked) {
    assert(d.cites.includes(p.source))
    assert(records[p.source].includes('| ' + p.condition + ' | ' + p.kit.join(' + ') + ' |'))
  }
  if (d.action === 'PICK') {
    for (const p of parts) {
      assert.equal(d.remaining[p], batch.stock[p] - (model.best.use[p] || 0))
      assert(d.remaining[p] >= 0)
    }
    return d
  }
  assert(!d.picks)
  assert(d.cites.includes('shortage'))
  assert.equal(d.restock.units, model.best.units)
  assert.deepEqual(d.restock.add, model.best.extras)
  const g = conflict(batch)
  assert.deepEqual(d.blocker.tickets, g.map(t => t.id))
  assert.deepEqual(d.blocker.deletions.map(row => row.remove), d.blocker.tickets)
  for (const { remove, possible } of d.blocker.deletions) {
    const remaining = g.filter(t => t.id !== remove)
    assert.deepEqual(possible.map(x => x.id), remaining.map(t => t.id))
    if (!remaining.length) continue
    const scenario = reference({ ...batch, tickets: remaining })
    const pack = JSON.stringify(possible.map(piece))
    assert(scenario.worlds.some(w => w.free.has(pack)))
  }
  return d
}

test('All example outcomes match the independent model without altering the input', () => {
  for (const entry of batches) {
    const before = structuredClone(entry.batch)
    assert.equal(certify(entry.batch).action, entry.expect, entry.id)
    assert.deepEqual(entry.batch, before)
  }
})

test('Coverage of each completion does not imply a universal allocation', () => {
  const x = certify(demo('two-kits'))
  assert.deepEqual([x.feasible, x.total, x.action, x.depth], [2, 2, 'ASK', 1])
  const y = certify(demo('reserve'))
  assert.deepEqual(y.picks.map(piece), ['R20+CLIP', 'R10'])
  const z = certify(demo('one-question'))
  assert.deepEqual([z.ask.id, z.ask.field, z.depth], ['B', 'serial', 1])
})

test('Serial edges, tray transitions, no reverse or transitive conversion', () => {
  for (const serial of [1000, 2499, 2500, 4999]) {
    const x = structuredClone(demo('two-kits'))
    x.tickets[0].serial = serial
    assert.equal(certify(x).picks[0].kit.length, serial < 2500 ? 2 : 1)
  }
  const y = structuredClone(demo('missing-label'))
  y.tickets[0].tray = 'film'
  assert.equal(certify(y).action, 'HOLD')
  y.tickets[0].tray = 'paper'
  assert.equal(certify(y).action, 'PICK')
  for (const id of ['arrows', 'reverse']) assert.equal(certify(demo(id)).action, 'HOLD')
})

test('Allocations, question order and blockers are independent of input order', () => {
  for (const { batch } of batches) {
    assert.deepEqual(decide(records, { ...batch, tickets: [...batch.tickets].reverse() }),
      decide(records, batch))
  }
  const x = certify(demo('clash'))
  assert.equal(x.blocker.tickets.length, 3)
  assert.equal(x.restock.units, 1)
  assert.equal(certify(demo('split')).depth, 2)
})

test('Ill-formed batches fail before making a decision', () => {
  const base = demo('two-kits')
  for (const edit of [
    b => { b.tickets = [] },
    b => { b.tickets.push({ ...b.tickets[0] }) },
    b => { b.tickets = Array.from('ABCDEFG', id => ({ ...b.tickets[0], id })) },
    b => { b.tickets[0].id = '__proto__' },
    b => { b.tickets[0].request = 'R40' },
    b => { b.tickets[0].tray = 'missing' },
    b => { delete b.tickets[0].serial },
    b => { b.tickets[0].serial = 999 },
    b => { b.tickets[0].serial = 5000 },
    b => { b.tickets[0].serial = '2500' },
    b => { b.tickets[0].serial = 2499.5 },
    b => { b.stock.R20 = -1 },
    b => { b.stock.CLIP = 0.5 },
    b => { b.stock.CLIP = true },
    b => { b.stock.R10 = 10000 },
    b => { b.stock.tax = 0 },
    b => { delete b.stock.SHIM },
    b => { b.extra = true }
  ]) {
    const changed = structuredClone(base)
    edit(changed)
    assert.throws(() => decide(records, changed), TypeError)
  }
})
test('Incomplete or ambiguous eligibility tables are rejected', () => {
  const copy = { ...records }
  delete copy.tray
  assert.throws(() => catalog(copy))
  for (const [key, a, b] of [
    ['serial', '1000..2499', '1000..2489'],
    ['serial', '2500..4999', '2400..4999'],
    ['tray', 'tray film |', 'tray paper |'],
    ['tray', 'R30 + SHIM', 'R10'],
    ['direct', 'R20 | always | R20', 'R20 | always | R30']
  ]) assert.throws(() => catalog({ ...records, [key]: records[key].replace(a, b) }))
})

const types = [['R10',2499,null], ['R10',2500,null], ['R10',null,null],
  ['R20',null,'paper'], ['R20',null,'film'], ['R20',null,null], ['R30',null,null]]
const make = (n,i) => {
  const [request,serial,tray] = types[Math.floor(n / 7 ** i) % 7]
  return { id: 'ABCDEF'[i], request, serial, tray }
}

test('All 23,107 distinct bounded instances agree with a separate possible-worlds oracle', () => {
  let count = 0
  for (const [length, radix] of [[1,2],[2,3],[3,2]]) {
    for (let n = 0; n < 7 ** length; n++) {
      const tickets = Array.from({ length }, (_, i) => make(n,i))
      for (let code = 0; code < radix ** parts.length; code++) {
        const stock = Object.fromEntries(parts.map((p,i) => [p, Math.floor(code / radix ** i) % radix]))
        try { certify({ tickets, stock }) } catch (err) {
          err.message += ' ' + JSON.stringify({ tickets, stock })
          throw err
        }
        count++
      }
    }
  }
  assert.equal(count, 23107)
})

test('Six-ticket examples include all 64 independent completions and a six-way conflict', () => {
  const tickets = Array.from('ABCDEF', id => ({ id, request: 'R10', serial: null, tray: null }))
  const stock = { R10: 5, R20: 0, R30: 0, CLIP: 0, SHIM: 0 }
  const held = certify({ tickets, stock })
  assert.equal(held.total, 64)
  assert.equal(held.blocker.tickets.length, 6)
  const answer = certify({ tickets, stock: { ...stock, R10: 6 } })
  assert.equal(answer.action, 'PICK')
})
