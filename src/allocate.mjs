// Bounded exact allocation for the fictional Parts Desk catalog.
// This file also runs in the standalone browser demo. No I/O or dependencies.
export const parts = ['R10', 'R20', 'R30', 'CLIP', 'SHIM']
const refills = parts.slice(0, 3)
const cards = ['direct', 'serial', 'tray', 'direction', 'stock', 'unknown', 'shortage']
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0
const sum = a => a.reduce((x, y) => x + y, 0)

function need(test, issue) {
  if (!test) throw new TypeError(issue)
}
function fields(obj, required) {
  need(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === required.length &&
    required.every(k => Object.hasOwn(obj, k)), 'Expected fields ' + required.join(', '))
}

function tickets(batch) {
  fields(batch, ['tickets', 'stock'])
  fields(batch.stock, parts)
  for (const p of parts) {
    const n = batch.stock[p]
    need(Number.isSafeInteger(n) && n >= 0 && n <= 9999, 'Invalid stock for ' + p)
  }
  const list = batch.tickets
  need(Array.isArray(list) && list.length > 0 && list.length <= 6, 'Use 1 to 6 tickets')
  const ids = new Set()
  for (const t of list) {
    fields(t, ['id', 'request', 'serial', 'tray'])
    need(typeof t.id === 'string' && /^[A-Z][A-Z0-9-]{0,11}$/.test(t.id) &&
      !ids.has(t.id), 'Use unique uppercase ticket IDs')
    ids.add(t.id)
    need(refills.includes(t.request), 'Unknown native refill')
    need(t.serial === null || (Number.isInteger(t.serial) && t.serial >= 1000 &&
      t.serial <= 4999), 'Invalid serial')
    need(t.tray === null || ['paper', 'film'].includes(t.tray), 'Invalid tray')
  }
  return [...list].sort((a, b) => compare(a.id, b.id))
}

// The seven positive eligibility rows come from the retrieved Markdown. The
// solver understands this small schema only. It never follows a second arrow.
export function catalog(records) {
  fields(records, cards)
  const rules = []
  for (const key of cards) {
    const content = records[key]
    need(typeof content === 'string' && content.trim(), 'Missing record ' + key)
    for (const line of content.split('\n').filter(l => l.startsWith('| ') && !l.startsWith('| Request |') && !l.startsWith('| ---'))) {
      const cells = line.split('|').map(x => x.trim())
      need(cells.length === 5 && cells[0] === '' && cells[4] === '', 'Bad rule row')
      const [, request, when, items] = cells
      const kit = items.split(' + ')
      need(refills.includes(request) && refills.includes(kit[0]), 'Unrecognized refill')
      const rule = { key, request, when, kit }
      if (key === 'direct') {
        need(when === 'always' && items === request, 'Invalid direct fit')
      } else if (key === 'serial') {
        const match = /^serial ([0-9]{4})\.\.([0-9]{4})$/.exec(when)
        need(match && request === 'R10' && ['R20', 'R20 + CLIP'].includes(items), 'Serial rule')
        rule.band = match.slice(1).map(Number)
      } else if (key === 'tray') {
        need(request === 'R20' && ['tray film', 'tray paper'].includes(when) &&
          ['R30', 'R30 + SHIM'].includes(items), 'Tray rule')
        rule.media = when.slice(5)
      } else throw new TypeError('Unexpected table in ' + key)
      rules.push(rule)
    }
  }
  const direct = rules.filter(r => r.key === 'direct')
  const serial = rules.filter(r => r.band).sort((a, b) => a.band[0] - b.band[0])
  const tray = rules.filter(r => r.media)
  need(rules.length === 7 && refills.every(p => direct.some(r => r.request === p)) &&
    serial.length === 2 && tray.length === 2, 'Incomplete catalog')
  need(serial[0].band[0] === 1000 && serial[0].band[1] + 1 === serial[1].band[0] &&
    serial[1].band[1] === 4999 && serial.every(r => r.band[0] <= r.band[1]),
    'Non-partitioning serial bands')
  need(new Set(tray.map(r => r.media)).size === 2, 'Incomplete tray conditions')
  for (const pair of [serial, tray]) {
    need(new Set(pair.map(r => r.kit.join('+'))).size === 2, 'Duplicate alternative')
  }
  return { direct, serial, tray }
}

// A bit is one possible value of the single relevant fact on this printer.
// A direct kit covers both values. A conditional kit covers just its own bit.
function line(t, rules) {
  const direct = rules.direct.find(r => r.request === t.request)
  const alt = [...rules.serial, ...rules.tray].filter(r => r.request === t.request)
  const field = alt[0]?.band ? 'serial' : 'tray'
  const options = alt.filter(r => t[field] === null || (r.band
    ? r.band[0] <= t.serial && t.serial <= r.band[1] : t.tray === r.media))
  const domain = options.length === 2 ? 3 : 1
  const choices = [{ ...direct, mask: domain }, ...options.map((r, i) => ({ ...r, mask: 1 << i }))]
  return { id: t.id, field, domain, choices, options }
}

function enumerate(lines) {
  let plans = [[]]
  for (const row of lines) {
    plans = plans.flatMap(p => row.choices.map(c => [...p, c]))
  }
  return plans.map(plan => ({
    plan,
    changes: plan.filter(r => r.key !== 'direct').length,
    fittings: plan.filter(r => r.kit.length > 1).length,
    name: plan.map(r => r.kit.join('+')).join('\0')
  })).sort((a, b) => a.changes - b.changes || a.fittings - b.fittings ||
    compare(a.name, b.name)).map(p => p.plan)
}

function balance(plan, stock) {
  const remaining = { ...stock }
  for (const pick of plan) for (const p of pick.kit) remaining[p]--
  const add = {}
  for (const p of parts) if (remaining[p] < 0) add[p] = -remaining[p]
  return { remaining, add, units: sum(Object.values(add)) }
}
const any = (p, d) => p.every((r, i) => (r.mask & d[i]) !== 0)
const all = (p, d) => p.every((r, i) => (r.mask & d[i]) === d[i])
const rows = (p, lines) => p.map((r, i) => ({
  id: lines[i].id, kit: r.kit, source: r.key, condition: r.when
}))

function questionTree(lines, usable, domains) {
  const memo = new Map()
  function visit(d) {
    const signature = d.join('')
    if (memo.has(signature)) return memo.get(signature)
    const available = usable.filter(p => any(p, d))
    const total = 2 ** d.filter(v => v === 3).length
    let answer
    if (!available.length) answer = { action: 'HOLD', depth: 0, total, feasible: 0 }
    else if (available.some(p => all(p, d))) answer = { action: 'PICK', depth: 0, total, feasible: total }
    else {
      for (let i = 0; i < d.length; i++) {
        if (d[i] !== 3) continue
        const branches = [1, 2].map((mask, j) => {
          const next = [...d]
          next[i] = mask
          const { action, depth, feasible, total } = visit(next)
          const option = lines[i].options[j]
          return { when: option.when, action, depth, feasible, total }
        })
        const depth = 1 + Math.max(...branches.map(b => b.depth))
        // Lines are sorted by ID, so a depth tie keeps the lowest ID.
        if (!answer || depth < answer.depth) answer = {
          action: 'ASK', depth, total, feasible: sum(branches.map(b => b.feasible)),
          ask: { id: lines[i].id, field: lines[i].field, branches }
        }
        if (depth === 1) break
      }
    }
    need(answer, 'An exact completion must have a decision')
    memo.set(signature, answer)
    return answer
  }
  return visit(domains)
}

function *groups(xs, n, at = 0, prefix = []) {
  if (!n) return yield prefix
  for (let i = at; i <= xs.length - n; i++) {
    yield *groups(xs, n - 1, i + 1, [...prefix, xs[i]])
  }
}

// Removing a ticket can never consume stock. Supply one feasible witness
// for each one-ticket deletion from a smallest impossible group.
function blockingSet(lines, stock) {
  const witness = g => enumerate(g).find(p => balance(p, stock).units === 0)
  for (let n = 1; n <= lines.length; n++) for (const g of groups(lines, n)) {
    if (witness(g)) continue
    const deletions = g.map(r => {
      const kept = g.filter(item => item !== r)
      return { remove: r.id, possible: rows(witness(kept), kept) }
    })
    return { tickets: g.map(r => r.id), deletions }
  }
  throw new Error('No blocking set')
}

export function decide(records, batch) {
  const rules = catalog(records)
  const lines = tickets(batch).map(t => line(t, rules))
  const domains = lines.map(l => l.domain)
  const plans = enumerate(lines)
  const usable = plans.filter(p => balance(p, batch.stock).units === 0)
  const decision = questionTree(lines, usable, domains)
  const cites = ['direct', 'direction', 'stock', 'unknown']
  for (const key of ['serial', 'tray']) {
    if (lines.some(l => l.choices.some(c => c.key === key))) cites.push(key)
  }
  if (decision.action === 'PICK') {
    const p = usable.find(p => all(p, domains))
    return { ...decision, picks: rows(p, lines), remaining: balance(p, batch.stock).remaining, cites }
  }
  if (decision.action === 'ASK') {
    const reason = decision.total === decision.feasible ? 'different-kits' : 'conditional-stock'
    return { ...decision, reason, cites }
  }
  let restock
  for (const p of plans) {
    if (!all(p, domains)) continue
    const { units, add } = balance(p, batch.stock)
    if (!restock || units < restock.units) restock = { units, add, after: rows(p, lines) }
  }
  return { ...decision, blocker: blockingSet(lines, batch.stock), restock, cites: [...cites, 'shortage'] }
}
