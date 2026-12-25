#!/usr/bin/env node
/*
 * Put the advert's own words in front of a reader, next to what the patterns
 * guessed, so the guess can be corrected.
 *
 * A pattern cannot read. It cannot tell "GCIH required" from "we will fund
 * your GCIH" from "you will be mentored by a GCIH holder" — all three are the
 * same five characters. It cannot tell that "CISA" is an agency here and a
 * certification there, or spot a credential written in a way nobody
 * anticipated. The dictionary exists to make a first pass and to normalise
 * names, not to decide what an advert says.
 *
 * So this prints, per advert, the sentences that mention credentials and the
 * machine's guess. The reader writes a verdict file; --apply folds it in and
 * marks the row `reviewed`, which is what the pages should eventually trust
 * over the raw pattern hits.
 *
 * Usage
 *   node scripts/demand-review.mjs au                 next 10 unreviewed
 *   node scripts/demand-review.mjs au --id seek-123   one advert
 *   node scripts/demand-review.mjs au --apply v.json  fold verdicts in
 *
 * Verdict file: [{ "id": "seek-123", "certs": ["giac-gcih"], "drop": ["isaca-cisa"],
 *                  "note": "CISA is the agency here" }]
 * `certs` replaces the list outright; `drop` subtracts from the machine's.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const country = process.argv[2] ?? 'au'
const FILE = join(ROOT, `data/demand/${country}/postings.json`)
const rows = read(FILE)
const names = new Map(
  read(join(ROOT, 'data/demand/patterns.json')).certifications.map((c) => [c.id, c.name]),
)

const flag = (f) => {
  const i = process.argv.indexOf(f)
  return i === -1 ? null : process.argv[i + 1]
}

if (flag('--apply')) {
  const verdicts = read(flag('--apply'))
  const byId = new Map(rows.map((r) => [r.id, r]))
  let n = 0
  for (const v of verdicts) {
    const r = byId.get(v.id)
    if (!r) {
      console.error(`  ? no such row: ${v.id}`)
      continue
    }
    const before = r.certs ?? []
    r.certs = v.certs ?? before.filter((c) => !(v.drop ?? []).includes(c))
    r.reviewed = new Date().toISOString().slice(0, 10)
    if (v.note) r.reviewNote = v.note
    const added = r.certs.filter((c) => !before.includes(c))
    const gone = before.filter((c) => !r.certs.includes(c))
    if (added.length || gone.length) {
      console.log(
        `  ${r.id}  ${added.map((c) => '+' + (names.get(c) ?? c)).join(' ')} ` +
          `${gone.map((c) => '−' + (names.get(c) ?? c)).join(' ')}`,
      )
    }
    n++
  }
  writeFileSync(FILE, JSON.stringify(rows, null, 2) + '\n')
  console.log(`\n${n} advert(s) reviewed`)
} else {
  const one = flag('--id')
  const queue = rows
    .filter((r) => r.sentences && !r.reviewed && !r.duplicateOf && !r.excluded)
    .filter((r) => !one || r.id === one)
    .slice(0, one ? 1 : Number(flag('--n') ?? 10))

  if (!queue.length) {
    const waiting = rows.filter((r) => !r.sentences).length
    console.log(
      `nothing to review` +
        (waiting ? ` — ${waiting} row(s) predate harness 4 and have no stored sentences` : ''),
    )
  }

  const CRED = /certif|credential|qualificat|accredit|endorse|clearance|citizen|permanent resident/i
  for (const r of queue) {
    console.log(`\n${'─'.repeat(78)}\n${r.id}  ${r.title}\n${r.employer} · ${r.state ?? '—'} · ${r.url}`)
    console.log(`guess: ${(r.certs ?? []).map((c) => names.get(c) ?? c).join(', ') || '(none)'}`)
    if (r.unknownCerts?.length) {
      console.log(`unnamed: ${r.unknownCerts.map((u) => u.token).join(', ')}`)
    }
    console.log('—')
    // "Desirable Certifications:" is a heading — the list it introduces is the
    // next sentence and may not contain the word at all. Show the sentence
    // each match actually came from, and the one after any heading.
    const dict = read(join(ROOT, 'data/demand/patterns.json')).certifications
    const hit = (s) =>
      CRED.test(s) || (r.certs ?? []).some((id) => {
        const c = dict.find((x) => x.id === id)
        return c && new RegExp(c.pattern, 'i').test(s)
      })
    r.sentences.forEach((s, i) => {
      const prev = r.sentences[i - 1] ?? ''
      if (hit(s) || (/certificat\w*:\s*$/i.test(prev) && !hit(prev))) console.log(`  ${s}`)
    })
  }
}
