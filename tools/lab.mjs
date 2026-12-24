// Each run uses two fresh, empty homes. Knolo receives only catalog Markdown,
// or a copy of a verified image and its read policy. No Hub credentials.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

export const root = dirname(dirname(fileURLToPath(import.meta.url)))
const deps = join(root, 'node_modules')
export const queries = {
  direct: 'direct fit', serial: 'serial cutoff', tray: 'film tray',
  direction: 'indirect substitution', stock: 'shared stock',
  unknown: 'fixed pick list', shortage: 'blocking set'
}
export const keys = Object.keys(queries)
export const read = file => readFileSync(file, 'utf8')
export const json = file => JSON.parse(read(file))
export const save = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
export const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex')
export const image = 'files.v5'
export const scope = 'Fictional catalog. Receipts establish rule retrieval. Recompute the allocation separately.'

export async function isolated(fn) {
  const parent = resolve(tmpdir())
  const dir = mkdtempSync(join(parent, 'parts-desk-'))
  try {
    return await fn(dir)
  } finally {
    // The only directory this module removes is the one it just created.
    assert.equal(dirname(dir), parent)
    assert(!lstatSync(dir).isSymbolicLink())
    rmSync(dir, { recursive: true, maxRetries: 4, retryDelay: 150 })
  }
}

function processFor(home, tool, args) {
  const env = { HOME: home, USERPROFILE: home, TEMP: home, TMP: home,
    TMPDIR: home, NO_COLOR: '1', TZ: 'UTC', LANG: 'C.UTF-8' }
  if (process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot
  const bin = tool === 'cli' ? 'knolo' : 'knolo-' + tool
  const program = join(deps, '@knolo', tool, 'bin', bin + '.mjs')
  // Node 24 on Windows may reject permitted directories in realpath().
  // Use the ordinary CLI there, with the same fresh home and explicit roots.
  const access = process.platform === 'win32' ? [] : ['--permission',
    '--allow-fs-read=' + deps, '--allow-fs-read=' + home, '--allow-fs-write=' + home]
  return { argv: [...access, program, ...args],
    options: { cwd: home, env, windowsHide: true } }
}
export function run(home, tool, args) {
  const { argv, options } = processFor(home, tool, args)
  const r = spawnSync(process.execPath, argv, {
    ...options, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000
  })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(tool + ' ' + args[0] + ' failed\n' + r.stderr + r.stdout)
  return r.stdout.trim()
}
export function server(home) {
  const { argv, options } = processFor(home, 'mcp', ['--config', join(home, 'knolo-mcp.json')])
  return spawn(process.execPath, argv, { ...options, stdio: ['pipe', 'pipe', 'pipe'] })
}

export function build(home) {
  const source = join(root, 'catalog')
  const base = join(home, 'publisher')
  const catalog = join(base, 'catalog')
  const output = join(base, 'build')
  mkdirSync(catalog, { recursive: true })
  assert(!lstatSync(source).isSymbolicLink())
  const names = keys.map(k => k + '.md').sort()
  assert.deepEqual(readdirSync(source).sort(), names)
  for (const name of names) {
    const from = join(source, name)
    assert(lstatSync(from).isFile())
    const text = read(from)
    assert(!text.includes('\r') && text.endsWith('\n') && text.length < 1000)
    writeFileSync(join(catalog, name), text, { flag: 'wx' })
  }
  const config = join(base, 'box.json')
  save(config, { output, grokHome: join(base, 'unused'), agentId: 'publisher',
    scopes: { files: { roots: [catalog] }, skills: { roots: [] },
      memory: { roots: [] }, transcripts: { roots: [] } } })
  run(base, 'box', ['build', '--config', config])
  const pins = json(join(output, 'pins.json'))
  assert.deepEqual(Object.keys(pins.scopes), ['files'])
  const { sha256, stateRoot } = pins.scopes.files
  assert.equal(sha(join(output, image)), sha256)
  assert.match(stateRoot, /^sha256-[0-9a-f]{64}$/u)
  return { output, pin: { sha256, stateRoot } }
}

export function mount(home, output, pin) {
  const receiver = join(home, 'reader')
  mkdirSync(join(receiver, 'audit'), { recursive: true })
  for (const file of [image, 'policy.json']) copyFileSync(join(output, file), join(receiver, file))
  const pack = join(receiver, image)
  assert.equal(sha(pack), pin.sha256)
  const verify = run(receiver, 'cli', ['verify', pack])
  const config = join(receiver, 'knolo-mcp.json')
  run(receiver, 'cli', ['mount', 'add', 'sha256:' + pin.sha256, '--path', pack,
    '--policy', join(receiver, 'policy.json'), '--config', config,
    '--id', 'catalog', '--agent', 'reader', '--audit-dir', join(receiver, 'audit')])
  return { receiver, config, pack, verify }
}
