#!/usr/bin/env node
/*
 * Rank the acronyms the extractor could not name, commonest first.
 *
 * This is the queue that keeps the dictionary honest. Anything here appeared
 * in a sentence about certifications and matched nothing we know, so it is
 * either a certification missing from the roadmap and the manual layer, or
 * noise that belongs in NOT_A_CERT in scripts/demand-extract.mjs. Either way
 * it is visible, which is the whole difference from the collector this
 * replaced: that one dropped what it did not recognise and left no trace.
 *
 * Usage: npm run demand:unknown
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const country = process.argv[2] ?? 'au'
const rows = JSON.parse(readFileSync(join(ROOT, `data/demand/${country}/postings.json`), 'utf8'))

const tally = new Map()
for (const r of rows) {
  if (r.duplicateOf || r.excluded) continue
  for (const u of r.unknownCerts ?? []) {
    const k = u.token.toUpperCase()
    const e = tally.get(k) ?? { token: u.token, n: 0, quote: u.q, where: [] }
    e.n++
    if (e.where.length < 3) e.where.push(r.title.slice(0, 38))
    tally.set(k, e)
  }
}

const ranked = [...tally.values()].sort((a, b) => b.n - a.n)
const withSentences = rows.filter((r) => r.sentences).length

if (!ranked.length) {
  console.log(
    withSentences
      ? `nothing unnamed across ${withSentences} adverts with stored sentences`
      : 'no adverts carry stored sentences yet — capture with harness 4 first',
  )
} else {
  console.log(`${ranked.length} unnamed acronyms across ${withSentences} adverts\n`)
  for (const e of ranked) {
    console.log(`${String(e.n).padStart(3)}  ${e.token.padEnd(14)} ${e.where.join(' · ')}`)
    console.log(`     "${e.quote.slice(0, 96)}"`)
  }
  console.log(
    '\nEach one is either a certification to add to data/demand/patterns.manual.json\n' +
      '(then `npm run demand:dict && npm run demand:rescan`), or noise for NOT_A_CERT\n' +
      'in scripts/demand-extract.mjs. Leaving it here counts it nowhere.',
  )
}
