/**
 * CI gate for the collected dataset. Runs before every build.
 *
 * Every posting is hand-captured, and a batch row written with a field missing
 * shifts every later value one place left: two APRA postings sat in the file
 * for a day with the employer in the title, the body length in the employer,
 * and the clearance in the residency, and nothing noticed. These checks are
 * what notices.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const errors: string[] = []
const warnings: string[] = []

/*
 * The cached roadmap catalogue. Its absence is not fatal — every count still
 * renders without it — but the tier chips and the difficulty tiebreak quietly
 * vanish, which is worth saying out loud rather than finding in the page.
 */
const cache = join(root, 'data', 'roadmap-certs.json')
if (!existsSync(cache)) {
  warnings.push('data/roadmap-certs.json missing — run `npm run sync:certs`. Tier chips will not render.')
} else {
  const c = JSON.parse(readFileSync(cache, 'utf8'))
  if (!c.certifications?.length) errors.push('roadmap-certs.json holds no certifications')
  if (!c.tiers?.length) errors.push('roadmap-certs.json holds no tiers')
}

const demandDir = join(root, 'data', 'demand')
if (!existsSync(demandDir)) {
  console.error('✗ missing data/demand')
  process.exit(1)
}

const patterns = JSON.parse(readFileSync(join(demandDir, 'patterns.json'), 'utf8'))
const roleIds = new Set(
  JSON.parse(readFileSync(join(demandDir, 'roles.json'), 'utf8')).roles.map((r: any) => r.id),
)
const vocab = {
  certs: new Set(patterns.certifications.map((c: any) => c.id)),
  clearance: new Set(patterns.clearance.map((c: any) => c.id)),
  residency: new Set((patterns.residency ?? []).map((c: any) => c.id)),
  frameworks: new Set(patterns.frameworks.map((f: any) => f.id)),
}

for (const entry of readdirSync(demandDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  const file = join(demandDir, entry.name, 'postings.json')
  if (!existsSync(file)) continue
  const rows = JSON.parse(readFileSync(file, 'utf8'))
  const ids = new Set<string>()
  const where = (id: string) => `${entry.name} ${id}`

  for (const r of rows) {
    if (ids.has(r.id)) errors.push(`${where(r.id)}: duplicate posting id`)
    ids.add(r.id)
    // A row normally carries the advert's URL. A row without one must say
    // where it came from instead, so nothing is ever unattributable: that is
    // for adverts transcribed after the listing closed.
    if (r.url === null) {
      if (!r.provenance) errors.push(`${where(r.id)}: no url and no provenance saying where it came from`)
    } else if (!/^https?:\/\//.test(r.url ?? '')) {
      errors.push(`${where(r.id)}: url is not a link`)
    }
    // This file is public. Advert text belongs in data/private/ only.
    for (const k of ['sentences', 'unknownCerts', '_old'])
      if (k in r) errors.push(`${where(r.id)}: "${k}" holds advert text and must not be published`)
    if (typeof r.genericCert === 'string') errors.push(`${where(r.id)}: genericCert quotes the advert`)
    if (!r.title?.trim()) errors.push(`${where(r.id)}: empty title`)
    if (!r.employer?.trim()) errors.push(`${where(r.id)}: empty employer`)
    // A field shift puts the body length where the employer belongs.
    if (/^\d+$/.test(r.employer ?? '')) errors.push(`${where(r.id)}: employer is a number — shifted row?`)
    if (!roleIds.has(r.role)) errors.push(`${where(r.id)}: unknown role "${r.role}"`)
    if (r.bodyChars != null && !(Number.isInteger(r.bodyChars) && r.bodyChars > 0))
      errors.push(`${where(r.id)}: bodyChars must be a positive integer or null`)
    for (const c of r.certs ?? [])
      if (!vocab.certs.has(c)) errors.push(`${where(r.id)}: unknown certification "${c}"`)
    for (const f of r.frameworks ?? [])
      if (!vocab.frameworks.has(f)) errors.push(`${where(r.id)}: unknown framework "${f}"`)
    if (r.clearance && !vocab.clearance.has(r.clearance))
      errors.push(`${where(r.id)}: unknown clearance "${r.clearance}"`)
    if (r.residency && !vocab.residency.has(r.residency))
      errors.push(`${where(r.id)}: unknown residency "${r.residency}"`)
    if (new Set(r.certs ?? []).size !== (r.certs ?? []).length)
      errors.push(`${where(r.id)}: the same certification listed twice`)
  }

  for (const r of rows) {
    if (!r.duplicateOf) continue
    const target = rows.find((x: any) => x.id === r.duplicateOf)
    if (!target) errors.push(`${where(r.id)}: duplicateOf points at a missing posting`)
    else if (target.duplicateOf) errors.push(`${where(r.id)}: duplicate of a duplicate`)
    if (r.duplicateOf === r.id) errors.push(`${where(r.id)}: marked a duplicate of itself`)
  }

  const counted = rows.filter((r: any) => !r.duplicateOf && !r.excluded).length
  console.log(`\n  ${entry.name}: ${rows.length} captured, ${counted} counted`)
}

if (warnings.length) {
  console.log(`\n  ${warnings.length} warning(s):`)
  for (const w of warnings.slice(0, 25)) console.log(`    ! ${w}`)
  if (warnings.length > 25) console.log(`    … and ${warnings.length - 25} more`)
}

if (errors.length) {
  console.error(`\n✗ ${errors.length} error(s):`)
  for (const e of errors.slice(0, 50)) console.error(`    ${e}`)
  if (errors.length > 50) console.error(`    … and ${errors.length - 50} more`)
  process.exit(1)
}

console.log('\n✓ dataset valid\n')
