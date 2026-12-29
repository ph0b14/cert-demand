/*
 * Record the pay line each advert prints.
 *
 *   node scripts/demand-pay.mjs <country> <results.json> [date]
 *
 * results.json is { "<row id>": "<pay line as printed>" | "" | null }:
 * a string is what the advert's heading says ("$120k - $140k + super",
 * "Competitive"), "" means the advert was read and prints no pay, and null
 * means the advert has gone and could not be read. Rows not named are left
 * alone.
 *
 * Only two fields are touched: `salary` and `payChecked`. A pay line already
 * held is never replaced by an empty one, because an advert that has been
 * taken down, or edited, does not unsay what it said when it was read.
 */
import { load, save } from './postings.mjs'
import { readFileSync } from 'node:fs'

const [country, file, date = new Date().toISOString().slice(0, 10)] = process.argv.slice(2)
if (!country || !file) {
  console.error('usage: node scripts/demand-pay.mjs <country> <results.json> [date]')
  process.exit(1)
}
const results = JSON.parse(readFileSync(file, 'utf8'))
const rows = load(country)
const byId = new Map(rows.map((r) => [r.id, r]))
let stated = 0
let none = 0
let gone = 0
let unknown = 0
for (const [id, line] of Object.entries(results)) {
  const row = byId.get(id)
  if (!row) {
    unknown++
    continue
  }
  if (line === null) {
    gone++
    if (row.salary === undefined) row.salary = null
    continue
  }
  const text = String(line).replace(/\s+/g, ' ').trim()
  if (text) {
    row.salary = text
    stated++
  } else {
    if (!row.salary) row.salary = null
    none++
  }
  row.payChecked = date
}
save(country, rows)
console.log(`${country}: ${stated} print a pay line, ${none} print none, ${gone} have gone, ${unknown} ids not in the file`)
