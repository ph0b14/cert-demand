/**
 * Local collection receiver.
 *
 * Run while collecting. The browser-side capture posts one record per posting
 * here and this appends it to data/private/<country>/postings.json, so captured
 * data never has to be copied by hand and the Astro dev server hot-reloads the
 * page on every write — the dataset visibly fills as you browse.
 *
 *   node scripts/demand-receiver.mjs
 *
 * Bound to 127.0.0.1 only, and every request must carry the token printed at
 * startup. Without that, any page open in the browser could write to the
 * dataset while this is running.
 *
 * It is a collection aid, not part of the build. Nothing in the site depends
 * on it, and it should not be running outside a collection session.
 */
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { load, save } from './postings.mjs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 4399
const TOKEN = process.env.DEMAND_TOKEN || randomBytes(8).toString('hex')

const json = (res, code, body) => {
  res.writeHead(code, {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type, x-demand-token',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    // Chrome's Private Network Access blocks a public HTTPS page from reaching
    // a loopback address unless the preflight says this explicitly. Without it
    // every capture silently hangs rather than erroring.
    'access-control-allow-private-network': 'true',
    'access-control-max-age': '86400',
  })
  res.end(JSON.stringify(body))
}

createServer((req, res) => {
  if (req.method === 'OPTIONS') return json(res, 204, {})

  /*
   * Serve the harness to the job board page, so the browser half is always
   * the file in this repo rather than a copy pasted into localStorage months
   * ago. A pasted copy is invisible once it drifts, which is how the old
   * collector ended up matching against a stale dictionary.
   *
   *   eval(await (await fetch('http://127.0.0.1:4399/harness.js')).text())
   *
   * Public read of one source file on loopback; the token still guards every
   * write, which is the side that can change the dataset.
   */
  if (req.method === 'GET' && req.url.startsWith('/harness.js')) {
    res.writeHead(200, {
      'content-type': 'application/javascript; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-private-network': 'true',
      'cache-control': 'no-store',
    })
    return res.end(readFileSync(join(root, 'scripts', 'harness.js'), 'utf8'))
  }

  if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
  if (req.headers['x-demand-token'] !== TOKEN) return json(res, 403, { error: 'bad token' })

  let raw = ''
  req.on('data', (c) => {
    raw += c
    if (raw.length > 2_000_000) req.destroy()
  })
  req.on('end', () => {
    let rec
    try {
      rec = JSON.parse(raw)
    } catch {
      return json(res, 400, { error: 'bad json' })
    }
    const country = (rec.country || 'au').replace(/[^a-z]/g, '')
    delete rec.country
    if (!rec.id || !rec.url) return json(res, 400, { error: 'id and url required' })

    const rows = load(country)
    const at = rows.findIndex((r) => r.id === rec.id)
    // Re-capturing a posting replaces it: a dictionary fix should be able to
    // correct an existing row rather than duplicate it.
    const action = at >= 0 ? 'replaced' : 'added'
    if (at >= 0) rows[at] = rec
    else rows.push(rec)
    save(country, rows)

    const certs = rows.filter((r) => r.certs?.length).length
    console.log(
      `${action.padEnd(8)} ${country} ${String(rows.length).padStart(3)}  ${rec.title ?? ''}` +
        `  [${(rec.certs ?? []).map((c) => c.name ?? c.id).join(', ')}]`,
    )
    json(res, 200, { ok: true, action, total: rows.length, withCerts: certs })
  })
}).listen(PORT, '127.0.0.1', () => {
  console.log(`demand receiver on http://127.0.0.1:${PORT}`)
  console.log(`token: ${TOKEN}`)
})
