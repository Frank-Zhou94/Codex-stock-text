import assert from 'node:assert/strict'
import { writeFileSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { batches, disk } from './demo.mjs'
import { json, read, root } from './lab.mjs'

const data = { records: disk(), examples: batches,
  receipts: json(join(root, 'evidence', 'results.json')),
  proofPin: json(join(root, 'evidence', 'pin.json')) }
const values = Object.entries(data).map(([name, value]) =>
  'const ' + name + '=' + JSON.stringify(value).replaceAll('<','\\u003c')).join('\n')
const layout = read(join(root, 'web', 'shell.html'))
const core = read(join(root, 'src', 'allocate.mjs'))
const ui = read(join(root, 'web', 'desk.mjs'))
assert(!/<\/script/i.test(core + ui + values))
for (const token of ['/* ALLOCATOR */', '/* INTERACTION */', '/* DATA */']) {
  assert.equal(layout.split(token).length, 2)
}
const page = layout.replace('/* ALLOCATOR */', () => core)
  .replace('/* INTERACTION */', () => ui).replace('/* DATA */', () => values)
const out = join(root, 'parts-desk.html')
if (process.argv.includes('--check')) assert.equal(read(out), page, 'Rebuild with node tools/page.mjs')
else if (process.argv.includes('--update')) {
  assert(lstatSync(out).isFile() && read(out).includes('const proofPin='))
  writeFileSync(out, page)
} else writeFileSync(out, page, { flag: 'wx' })
console.log('Standalone page', Buffer.byteLength(page, 'utf8'), 'bytes')
