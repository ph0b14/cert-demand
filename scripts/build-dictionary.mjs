#!/usr/bin/env node
/*
 * Build data/demand/patterns.json from the roadmap plus the hand-written half.
 *
 * Why this exists: the dictionary was maintained by hand and had drifted to 56
 * entries against a roadmap of 300. An advert naming one of the other 244 was
 * recorded as naming no certification at all -- a wrong answer that looks like
 * data, and biased, because the entries that existed were the mainstream ones.
 * Generating the dictionary from the roadmap's catalogue makes that gap
 * impossible: add a certification to the roadmap, re-sync, and the collector
 * can see it the same day.
 *
 * Inputs
 *   data/roadmap-certs.json      the roadmap's 300 certifications, cached from
 *                                its public API by scripts/sync-certs.mjs
 *   data/demand/patterns.manual.json
 *                                off-roadmap certifications (CISSP, CISM, ...)
 *                                and per-certification pattern overrides
 * Output
 *   data/demand/patterns.json    never edit by hand; it is overwritten
 *
 * Run: npm run demand:dict
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const ROADMAP = join(ROOT, 'data/roadmap-certs.json')
const MANUAL = join(ROOT, 'data/demand/patterns.manual.json')
const OUT = join(ROOT, 'data/demand/patterns.json')

const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/*
 * An acronym this short is a word, a file format or someone's initials before
 * it is a certification: CC, CSA, CDE (PCI's cardholder data environment),
 * IME (a Windows input method), ACP, CRP. Matching those bare would poison
 * every count they touch, so they need their spelled-out name instead.
 */
const TOO_SHORT = 3

if (!existsSync(ROADMAP)) {
  console.error('data/roadmap-certs.json is missing. Run `npm run sync:certs` first.')
  process.exit(1)
}
const certs = read(ROADMAP).certifications

const manual = read(MANUAL)
const overrides = manual.overrides ?? {}

// An acronym two different vendors both use cannot be resolved from the advert
// text alone. One shared entry carries the bare acronym and says so; each
// certification keeps its own entry, reachable only by its spelled-out name.
const byName = new Map()
for (const c of certs) {
  const k = c.name.toUpperCase()
  byName.set(k, [...(byName.get(k) ?? []), c])
}
// Sorted by vendor so the generated note reads the same whatever order the
// catalogue arrived in. Without this the text churns on every re-sync and
// shows up as a spurious diff.
const collisions = new Map(
  [...byName]
    .filter(([, v]) => v.length > 1)
    .map(([k, v]) => [k, [...v].sort((a, b) => a.vendor.localeCompare(b.vendor))]),
)

/** Patterns for one certification, before overrides. */
function derive(c) {
  const alts = []
  const bare = c.name.toUpperCase()
  const short = c.name.length <= TOO_SHORT
  const collides = collisions.has(bare)

  /*
   * Nobody types a certification the way the vendor spells it. GX-IH is
   * written GXIH and GX IH; CEH is written C|EH; CCT APP is written CCT-APP;
   * Security+ is written "Security +". So every separator the canonical name
   * contains becomes optional and interchangeable, a pipe is allowed after
   * the first letter (EC-Council's house style), and a two-letter family
   * prefix may be followed by a separator the canonical name does not have.
   *
   * This is damage control, not a solution. A pattern still cannot tell
   * "GCIH would be great" from "we will fund your GCIH" — only reading the
   * advert does that, which is why scripts/demand-review.mjs exists.
   */
  const SEP = '[\\s\\-|._]?'
  // Work on the raw name first, then escape each piece. Doing it the other
  // way round lets a later replace chew through a character class it just
  // inserted — which silently turned "Security+" into bare "Security".
  const trailing = /\+$/.test(c.name) ? `${SEP}\\+` : ''
  let pieces = c.name.replace(/\+$/, '').split(/[-\s/_.]+/).filter(Boolean).map(esc)

  // GX-IH ⇄ GXIH, CCT APP ⇄ CCTAPP: let a two-letter family prefix detach
  // from the rest, so the dash the vendor uses is optional both ways.
  if (pieces.length === 1 && /^[A-Za-z]{2}[A-Za-z0-9]{2,}$/.test(pieces[0])) {
    // Never by a space here: "such as CP Axtra" is not ASCP.
    pieces = [`${pieces[0].slice(0, 2)}[\\-|._]?${pieces[0].slice(2)}`]
  }
  const acr = pieces.join(SEP).replace(/^([A-Za-z])/, '$1\\|?') + trailing

  const vouched = new RegExp(`\\\\b${esc(esc(c.name))}\\\\b`).test(overrides[c.id]?.pattern ?? '')
  if ((!short && !collides) || vouched) alts.push(`\\b${acr}\\b`)
  if (c.fullName && c.fullName.length > 10 && c.fullName.toUpperCase() !== bare) {
    alts.push(esc(c.fullName))
  }
  // A short or colliding acronym is still unambiguous when the vendor's name
  // sits beside it: "13Cubed IME" is a forensics certification, bare "IME" is
  // a Windows input method. Always offer that route, never the bare acronym.
  if (short || collides || !alts.length) alts.push(`${esc(c.vendor)}[\\s-]+${acr}\\b`)

  return {
    pattern: alts.join('|'),
    review: short || collides ? true : undefined,
    note: collides
      ? `Ambiguous acronym: ${collisions.get(bare).map((x) => `${x.vendor} ${x.name}`).join(', ')}. ` +
        `This entry matches the spelled-out name only; the bare acronym goes to ambiguous-${bare.toLowerCase()}.`
      : short
        ? `Acronym is ${c.name.length} characters and would match ordinary prose. Spelled-out name or vendor context required.`
        : undefined,
  }
}

const generated = certs.map((c) => {
  const d = derive(c)
  const o = overrides[c.id] ?? {}
  return {
    id: c.id,
    name: o.name ?? c.name,
    vendor: c.vendor,
    roadmap: c.id,
    /*
     * A manual pattern ADDS alternatives, it does not replace the generated
     * one — otherwise a hand-written `\bCEH\b` would quietly undo the
     * spelling tolerance above and C|EH would stop matching again. Set
     * `replace: true` on the override for the rare case that needs it.
     */
    pattern: o.pattern
      ? o.replace
        ? o.pattern
        : d.pattern === o.pattern
          ? d.pattern
          : `${d.pattern}|${o.pattern}`
      : d.pattern,
    ...(d.review ? { review: true } : {}),
    // A sentence-level guard set in the manual layer has to survive the
    // build, or the pattern runs unguarded and the acronym matches prose.
    ...(o.requires ? { requires: o.requires } : {}),
    // `cased`: a case-sensitive test the sentence must also pass. Patterns run
    // case-insensitively, so without it CAPE matches "Cape Town" and CWES matches "CWEs".
    ...(o.cased ? { cased: o.cased } : {}),
    ...(o.note ?? d.note ? { note: o.note ?? d.note } : {}),
  }
})

// One shared entry per colliding acronym, same shape as the existing
// giac-any / crest-any catch-alls.
const ambiguous = [...collisions].map(([acr, list]) => ({
  id: `ambiguous-${acr.toLowerCase()}`,
  name: `${acr} (unspecified)`,
  vendor: 'Several',
  roadmap: null,
  pattern: overrides[`ambiguous-${acr.toLowerCase()}`]?.pattern ?? `\\b${esc(acr)}\\b`,
  review: true,
  note:
    `${list.map((c) => `${c.vendor} ${c.name}`).join(', ')} all use this acronym. ` +
    `Read the advert and move the hit to the right certification, or leave it here if it cannot be told.`,
}))

const certifications = [...(manual.offRoadmap ?? []), ...generated, ...ambiguous]

const dupes = certifications.map((c) => c.id).filter((id, i, a) => a.indexOf(id) !== i)
if (dupes.length) {
  console.error(`✗ duplicate certification ids: ${[...new Set(dupes)].join(', ')}`)
  process.exit(1)
}
for (const c of certifications) {
  try {
    new RegExp(c.pattern, 'i')
  } catch (e) {
    console.error(`✗ ${c.id}: bad pattern — ${e.message}`)
    process.exit(1)
  }
}

const out = {
  $comment:
    'GENERATED by scripts/build-dictionary.mjs from data/roadmap-certs.json and ' +
    'data/demand/patterns.manual.json. Do not edit by hand — edit the manual file and re-run ' +
    '`npm run demand:dict`. Patterns are case-insensitive JavaScript regex sources. ' +
    'Entries carrying `review: true` have an acronym that cannot be trusted on its own; ' +
    'read every hit before counting it.',
  version: 3,
  generated: new Date().toISOString().slice(0, 10),
  certifications,
}
for (const k of ['clearance', 'frameworks', 'residency', 'genericCert']) {
  out['$comment_' + k] = manual['$comment_' + k] ?? ''
  out[k] = manual[k]
}

writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n')

const review = certifications.filter((c) => c.review).length
console.log(
  `dictionary: ${certifications.length} certifications ` +
    `(${manual.offRoadmap?.length ?? 0} off-roadmap, ${generated.length} from the roadmap, ` +
    `${ambiguous.length} ambiguous acronyms), ${review} need every hit read`,
)
