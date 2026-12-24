// Independent reference. Write down all fully specified printers and all
// legal baskets in each world, using the fictional policy by hand. No imports
// from the allocator and no parser, masks, shared search state or solver code.
const order = (x, y) => x > y ? 1 : x < y ? -1 : 0

function expand(ticket) {
  if (ticket.request === 'R10' && ticket.serial === null) {
    return [2499, 2500].map(serial => ({ ...ticket, serial }))
  }
  if (ticket.request === 'R20' && ticket.tray === null) {
    return ['paper', 'film'].map(tray => ({ ...ticket, tray }))
  }
  return [ticket]
}
function approved(t) {
  if (t.request === 'R10') return ['R10', t.serial < 2500 ? 'R20+CLIP' : 'R20']
  if (t.request === 'R20') return ['R20', t.tray === 'film' ? 'R30+SHIM' : 'R30']
  return ['R30']
}

function *product(lists, i = 0, path = []) {
  if (i === lists.length) return yield path
  for (const v of lists[i]) yield *product(lists, i + 1, path.concat(v))
}
function describe(basket, stock, ts) {
  const extras = {}
  const use = {}
  let units = 0, changes = 0, fittings = 0
  for (const [i, item] of basket.entries()) {
    if (item !== ts[i].request) changes++
    const pieces = item.split('+')
    fittings += pieces.length - 1
    for (const part of pieces) {
      use[part] = (use[part] || 0) + 1
      if (use[part] > stock[part]) {
        units++
        extras[part] = (extras[part] || 0) + 1
      }
    }
  }
  return { basket, units, extras, use, changes, fittings }
}

export function reference(batch) {
  const ts = batch.tickets.slice().sort((a,b) => order(a.id, b.id))
  const worlds = []
  for (const printers of product(ts.map(expand))) {
    const possible = new Map()
    for (const items of product(printers.map(approved))) {
      possible.set(JSON.stringify(items), describe(items, batch.stock, ts))
    }
    const free = new Set([...possible].filter(([, a]) => a.units === 0).map(([name]) => name))
    worlds.push({ printers, possible, free })
  }
  // In a completed world the same sorted basket string is the same physical pick.
  const common = [...worlds[0].possible.entries()].filter(([name]) =>
    worlds.every(w => w.possible.has(name))).map(([, value]) => value)
  common.sort((x, y) => x.units - y.units || x.changes - y.changes ||
    x.fittings - y.fittings || order(JSON.stringify(x.basket), JSON.stringify(y.basket)))

  function classify(states) {
    if (states.every(w => !w.free.size)) return { action: 'HOLD', depth: 0 }
    if ([...states[0].free].some(name => states.every(w => w.free.has(name)))) {
      return { action: 'PICK', depth: 0 }
    }
    const questions = []
    for (const [i, t] of ts.entries()) {
      const field = t.request === 'R10' ? 'serial' : 'tray'
      const byValue = new Map()
      for (const w of states) {
        const v = w.printers[i][field]
        if (!byValue.has(v)) byValue.set(v, [])
        byValue.get(v).push(w)
      }
      if (byValue.size < 2) continue
      const children = Array.from(byValue.values(), classify)
      questions.push({ action: 'ASK', id: t.id, field,
        depth: Math.max(...children.map(c => c.depth)) + 1 })
    }
    return questions.sort((x, y) => x.depth - y.depth || order(x.id, y.id))[0]
  }
  return { ts, worlds, feasible: worlds.filter(w => w.free.size > 0).length,
    best: common[0], ...classify(worlds) }
}

export function conflict(batch) {
  const groups = [[]]
  for (const t of batch.tickets.slice().sort((a, b) => order(a.id, b.id))) {
    groups.push(...groups.map(g => g.concat(t)))
  }
  groups.sort((a,b) => a.length - b.length ||
    order(JSON.stringify(a.map(t => t.id)), JSON.stringify(b.map(t => t.id))))
  return groups.find(g => g.length && reference({ ...batch, tickets: g }).feasible === 0)
}
