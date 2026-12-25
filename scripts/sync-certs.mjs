/**
 * Pull the certification catalogue from the roadmap's public JSON API.
 *
 * Cert Demand needs three things the roadmap already curates: a certification's
 * display name, its issuing body, and its difficulty level. Copying that data
 * once would be simpler, but the roadmap is rescored and extended often, and a
 * copy has no way of knowing it has gone stale. Fetching the published endpoint
 * keeps the roadmap as the single source of truth.
 *
 * The result is written to data/roadmap-certs.json and committed. The build
 * reads that file and never the network, so a build is reproducible, works
 * offline, and cannot break because the roadmap is briefly down. Re-run this
 * when you want the newer catalogue:
 *
 *   npm run sync:certs
 *
 * The endpoint is CC-BY-4.0 and CORS-open; attribution travels in the payload
 * and is rendered in the page footer.
 */
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'data/roadmap-certs.json')
const SOURCE = process.env.ROADMAP_API ?? 'https://certs.pyaeheinnkyaw.com/api/certs.json'

/** Only the fields Cert Demand actually renders, so the cache stays small. */
const slim = (c) => ({
  id: c.id,
  name: c.name,
  vendor: c.vendor,
  level: c.level ?? null,
  fullName: c.fullName ?? null,
  domain: c.domain ?? null,
  status: c.status ?? null,
})

const main = async () => {
  let payload
  try {
    const res = await fetch(SOURCE, { headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    payload = await res.json()
  } catch (err) {
    // A failed sync must never silently produce an empty catalogue: that would
    // quietly strip every tier chip and vendor name from the site.
    const have = existsSync(OUT)
    console.error(`sync failed: ${err.message}`)
    console.error(have ? 'keeping the existing cache; nothing written.' : 'no cache exists yet — run again when online.')
    process.exit(have ? 0 : 1)
  }

  const certs = payload.certifications ?? []
  if (!Array.isArray(certs) || certs.length < 50) {
    console.error(`refusing to write: endpoint returned ${certs.length} certifications, which is too few to be real.`)
    process.exit(1)
  }

  const before = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : null
  const out = {
    source: SOURCE,
    license: payload.license ?? 'CC-BY-4.0',
    attribution: payload.attribution ?? 'Technical Security Certification Roadmap',
    fetchedAt: new Date().toISOString().slice(0, 10),
    tiers: payload.tiers ?? [],
    certifications: certs.map(slim).sort((a, b) => a.id.localeCompare(b.id)),
  }
  writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n')

  // Say what moved, so a sync that changes scores is visible in review.
  if (before) {
    const was = new Map(before.certifications.map((c) => [c.id, c]))
    const added = out.certifications.filter((c) => !was.has(c.id))
    const moved = out.certifications.filter((c) => was.has(c.id) && was.get(c.id).level !== c.level)
    const gone = before.certifications.filter((c) => !out.certifications.some((n) => n.id === c.id))
    console.log(`${out.certifications.length} certifications | +${added.length} new, ${moved.length} rescored, -${gone.length} removed`)
    for (const c of moved) console.log(`  ${c.name}: ${was.get(c.id).level} -> ${c.level}`)
    for (const c of added) console.log(`  + ${c.name}`)
    for (const c of gone) console.log(`  - ${c.name}`)
  } else {
    console.log(`${out.certifications.length} certifications cached from ${SOURCE}`)
  }
}

main()
