/* Writes each advert's level and parsed pay, as the site's own functions read them, for scripts/demand-recount.py. */
import { readFileSync, writeFileSync } from 'node:fs'
import { levelOf, payOf, LEVELS, JUNIOR } from '../src/lib/level'
const roles = JSON.parse(readFileSync('data/demand/roles.json', 'utf8'))
const out: any = {}
for (const c of roles.countries) {
  let P: any[]
  try { P = JSON.parse(readFileSync(`data/private/${c.id}/postings.json`, 'utf8')) } catch { continue }
  out[c.id] = P.map((p) => ({ id: p.id, level: levelOf(p.title), pay: c.pay ? payOf(p.salary, c.pay) : null, salary: p.salary ?? null }))
}
writeFileSync('reports/derived.json', JSON.stringify({ levels: LEVELS.map((l: any) => l.label), rows: out }))
console.log(Object.fromEntries(Object.entries(out).map(([k, v]: any) => [k, v.length])))
