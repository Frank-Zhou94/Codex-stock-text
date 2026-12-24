import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { server } from './lab.mjs'

// A reader talks to the published @knolo/mcp executable over JSON-RPC.
// The process and its audit directory belong only to this verification run.
export async function withReader(home, fn) {
  const child = server(home)
  const closed = once(child, 'close')
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })
  const responses = lines[Symbol.asyncIterator]()
  let seq = 0, stderr = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', s => { stderr = (stderr + s).slice(-1200) })
  child.stdin.on('error', err => { stderr += err.message })
  const timer = setTimeout(() => child.kill(), 90000)
  function send(value) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...value }) + '\n')
  }
  async function call(method, params) {
    const id = ++seq
    send({ id, method, params })
    for (;;) {
      const { value, done } = await responses.next()
      if (done) throw new Error('MCP ended during ' + method + ' ' + stderr)
      const event = JSON.parse(value)
      if (event.id === undefined) continue
      if (event.id !== id || event.error) throw new Error(JSON.stringify(event))
      if (event.result?.isError) throw new Error(JSON.stringify(event.result.content))
      return event.result
    }
  }
  try {
    await call('initialize', { protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: { name: 'parts-desk', version: '1.0.0' } })
    send({ method: 'notifications/initialized' })
    const result = await fn(call)
    child.stdin.end()
    const [code] = await closed
    if (code !== 0) throw new Error('Reader failed ' + code + ' ' + stderr)
    return result
  } finally {
    clearTimeout(timer)
    if (child.exitCode === null && child.signalCode === null) child.kill()
    lines.close()
    await closed
  }
}
