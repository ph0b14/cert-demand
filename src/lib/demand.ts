/*
 * Real collected job-posting data. Everything here is derived from
 * data/demand/<country>/postings.json — no figure is assumed or modelled.
 *
 * The contrast with mockDemand.ts is the point: that file invents a whole
 * market, this one reports a handful of real ads and says how few. Every
 * function returns an `n` alongside its numbers so the page can never print a
 * percentage without the sample size that produced it.
 */
import roadmap from '../../data/roadmap-certs.json'
import rolesData from '../../data/demand/roles.json'
import patterns from '../../data/demand/patterns.json'

const files = import.meta.glob<{ default: Posting[] }>('../../data/demand/*/postings.json', {
  eager: true,
})

export interface Posting {
  id: string
  source: string
  url: string
  title: string
  employer: string
  location: string
  state: string | null
  workType: string | null
  /** The pay line as the advert words it: a figure, "Competitive", or null when it prints none. */
  salary: string | null
  /** The day the advert was last read for its pay line. Absent on a row never read for it. */
  payChecked?: string
  postedAgo: string | null
  bodyChars: number | null
  /** Collected, then judged not to be security-practitioner work. Kept in
   *  the file so the judgement can be revisited; counted nowhere. */
  excluded?: boolean
  role: string
  certs: string[]
  clearance: string | null
  residency: string | null
  frameworks: string[]
  capturedAt: string
  extractor: number
  dictionary: number
  /** Set when this is the same ad as another row: same employer, same title. */
  duplicateOf?: string
  /**
   * True when the ad asks for a certification without naming one, false when it
   * was checked and asks for none, absent when it predates the check.
   */
  genericCert?: boolean
}

/** country code -> its postings */
export const BY_COUNTRY: Record<string, Posting[]> = {}
for (const [path, mod] of Object.entries(files)) {
  const cc = path.split('/').slice(-2)[0]
  BY_COUNTRY[cc] = (mod.default ?? []) as Posting[]
}

/**
 * One key per advertiser. Boards print the same employer several ways ("PwC",
 * "PwC Singapore", "Leidos Australia Pty Ltd"), which inflated the count of
 * employers by a few percent: the legal suffix, the country and anything in
 * brackets or after a comma are dropped before names are compared.
 */
export const employerKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\(.*?\)|,.*$|\|.*$/g, ' ')
    .replace(
      /\b(pty|ltd|limited|inc|incorporated|llc|llp|plc|corp|corporation|co|company|group|holdings|sdn|bhd|pte|berhad|public|australia|canada|singapore|malaysia|thailand|vietnam|new zealand|asia pacific|apac|the|of|and)\b/g,
      ' ',
    )
    .replace(/[\s.,&'’\-_/]+/g, '') || name.toLowerCase()

export const ROLES = rolesData.roles
export const BANDS = rolesData.bands
/** Countries with at least one counted ad, A to Z. The rest stay off the site. */
export const COUNTRIES = rolesData.countries
  .filter((c) => postings(c.id).length > 0)
  .sort((a, b) => a.label.localeCompare(b.label))
export const ROLE_BY_ID = new Map(ROLES.map((r) => [r.id, r]))

/** Lookup tables built from the same dictionary the collector matched with. */
const CERT_META = new Map(patterns.certifications.map((c) => [c.id, c]))
const CLEARANCE_META = new Map(patterns.clearance.map((c) => [c.id, c]))
const RESIDENCY_META = new Map((patterns.residency ?? []).map((c) => [c.id, c]))
const FRAMEWORK_META = new Map(patterns.frameworks.map((f) => [f.id, f]))
/*
 * The roadmap's catalogue, cached by scripts/sync-certs.mjs from its public
 * API. Cert Demand reports on certifications the roadmap does not carry — most
 * of the top of the table, in fact — so this is a lookup for difficulty and
 * nothing more, and a miss is ordinary rather than an error.
 */
const ROADMAP = new Map(roadmap.certifications.map((c) => [c.id, c]))

/*
 * Duplicates are excluded from every count. One recruiter posts the same DFIR
 * role in four cities and the same ad appears on SEEK and LinkedIn; counting
 * each copy would quietly inflate whatever that ad happens to ask for. The rows
 * stay in the file — they are real postings — but only the first is counted.
 */
export function postings(country: string): Posting[] {
  return (BY_COUNTRY[country] ?? []).filter((p) => !p.duplicateOf && !p.excluded)
}
export function allPostings(country: string): Posting[] {
  return BY_COUNTRY[country] ?? []
}
export function forRole(country: string, roleId: string): Posting[] {
  return postings(country).filter((p) => p.role === roleId)
}

/** The roadmap level for a collected certification id, or null when out of scope. */
export function roadmapLevel(certId: string): number | null {
  const rid = CERT_META.get(certId)?.roadmap
  if (!rid) return null
  return ROADMAP.get(rid)?.level ?? null
}
export function certName(id: string): string {
  return CERT_META.get(id)?.name ?? id
}
/**
 * Who issues it, in the country the ad was placed in. "CPA" is CPA Australia in
 * an Australian ad and the Thai accounting federation's licence in a Thai one.
 */
export function certVendor(id: string, country: string): string {
  const meta = CERT_META.get(id) as
    | { vendor: string; vendorByCountry?: Record<string, string> }
    | undefined
  return meta?.vendorByCountry?.[country] ?? meta?.vendor ?? 'Unknown'
}
export function certRoadmapId(id: string): string | null {
  return CERT_META.get(id)?.roadmap ?? null
}
export function frameworkLabel(id: string): string {
  return FRAMEWORK_META.get(id)?.label ?? id
}
export function clearanceLabel(id: string): string {
  return CLEARANCE_META.get(id)?.label ?? id
}
export function residencyLabel(id: string): string {
  return RESIDENCY_META.get(id)?.label ?? id
}

/** Count of a key across postings, ranked, always carrying n. */
function tally<T>(rows: Posting[], pick: (p: Posting) => T[]): { key: T; n: number }[] {
  const m = new Map<T, number>()
  for (const p of rows) for (const k of pick(p)) m.set(k, (m.get(k) ?? 0) + 1)
  return [...m.entries()].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n)
}

export interface RoleStats {
  role: (typeof ROLES)[number]
  n: number
  employers: number
  withCert: number
  withClearance: number
  certs: { id: string; n: number; share: number; level: number | null }[]
  /** Postings wanting an unnamed certification, and those never scanned for it. */
  genericCert: number
  unscanned: number
  /** The raw postings, so a role too thin for statistics can show its evidence. */
  rows: Posting[]
  bodies: { vendor: string; n: number; share: number; certs: { id: string; n: number }[] }[]
  states: { state: string; n: number; share: number }[]
  frameworks: { id: string; n: number; share: number }[]
  clearance: { id: string; n: number; share: number }[]
  residency: { id: string; n: number; share: number }[]
}

export function roleStats(country: string, roleId: string): RoleStats {
  const rows = forRole(country, roleId)
  const n = rows.length
  const share = (k: number) => (n ? k / n : 0)

  const certs = tally(rows, (p) => p.certs)
    .map((t) => ({
      id: t.key,
      n: t.n,
      share: share(t.n),
      level: roadmapLevel(t.key),
    }))
    .sort(byDemand((id) => certVendor(id, country), roadmapLevel, certName))

  const byVendor = new Map<string, { vendor: string; n: number; certs: Map<string, number> }>()
  for (const p of rows) {
    // A posting counts once per vendor even if it names three of their certs,
    // otherwise OffSec's four-acronym ads would triple-count a single employer.
    const seen = new Set<string>()
    for (const c of p.certs) {
      const v = certVendor(c, country)
      const row = byVendor.get(v) ?? { vendor: v, n: 0, certs: new Map() }
      if (!seen.has(v)) {
        row.n += 1
        seen.add(v)
      }
      row.certs.set(c, (row.certs.get(c) ?? 0) + 1)
      byVendor.set(v, row)
    }
  }

  return {
    role: ROLE_BY_ID.get(roleId)!,
    n,
    employers: new Set(rows.map((p) => employerKey(p.employer))).size,
    withCert: rows.filter((p) => p.certs.length).length,
    withClearance: rows.filter((p) => p.clearance).length,
    // Adverts that ask for "a relevant certification" and name none. An advert that says
    // "certifications such as CISSP" also trips the generic phrase, and is not one of these.
    genericCert: rows.filter((p) => p.genericCert && !p.certs.length).length,
    unscanned: rows.filter((p) => !p.certs.length && p.genericCert === undefined).length,
    rows,
    certs,
    bodies: [...byVendor.values()]
      .map((v) => ({
        vendor: v.vendor,
        n: v.n,
        share: share(v.n),
        certs: [...v.certs.entries()]
          .map(([id, c]) => ({ id, n: c }))
          .sort(byDemand((id) => certVendor(id, country), roadmapLevel, certName)),
      }))
      .sort(byBody),
    states: tally(rows, (p) => (p.state ? [p.state] : [])).map((t) => ({
      state: t.key,
      n: t.n,
      share: share(t.n),
    })),
    frameworks: tally(rows, (p) => p.frameworks).map((t) => ({
      id: t.key,
      n: t.n,
      share: share(t.n),
    })),
    clearance: tally(rows, (p) => (p.clearance ? [p.clearance] : [])).map((t) => ({
      id: t.key,
      n: t.n,
      share: share(t.n),
    })),
    residency: tally(rows, (p) => (p.residency ? [p.residency] : [])).map((t) => ({
      id: t.key,
      n: t.n,
      share: share(t.n),
    })),
  }
}

/**
 * Below this many postings a role's percentages are noise. The page still shows
 * the counts — seeing "3 of 4" fill up is the point — but it must not dress
 * them up as a market reading.
 */
/**
 * The end of the bar axis, as a share.
 *
 * A full 0-100% axis wastes most of the track: the most-asked-for
 * certification in a role is usually named in 10-25% of its postings, so
 * nine tenths of every bar is empty and the differences that matter are
 * squeezed into a sliver. This rounds up to the next sensible step instead.
 *
 * The scale is only honest if it is stated, so whatever uses this must print
 * the maximum next to the bars. Never scale to the leading row itself —
 * that draws a full bar for whatever happens to be first and tells the
 * reader nothing about how common it actually is.
 */
export function axisMax(shares: number[]): number {
  const top = Math.max(0, ...shares)
  for (const step of [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75]) {
    if (top <= step) return step
  }
  return 1
}

/**
 * Order for any ranked list of certifications.
 *
 * Demand first, because that is what the list is for. Ties are common once
 * the tail is reached — a dozen certifications named three times each — and
 * leaving those in whatever order the data happened to arrive makes the list
 * look arbitrary and shuffle between builds. So ties break on difficulty,
 * hardest first: of two certifications asked for equally often, the more
 * demanding one leads. Certifications the roadmap does not score sort after
 * the scored ones at the same count (-1 puts them last). The issuing body and
 * then the name settle what is left, so the order is fully determined and
 * never shuffles between builds.
 */
export function byDemand<T extends { n: number; id: string }>(
  vendorOf: (id: string) => string,
  levelOf: (id: string) => number | null,
  nameOf: (id: string) => string,
) {
  return (a: T, b: T) =>
    b.n - a.n ||
    (levelOf(b.id) ?? -1) - (levelOf(a.id) ?? -1) ||
    vendorOf(a.id).localeCompare(vendorOf(b.id)) ||
    nameOf(a.id).localeCompare(nameOf(b.id))
}

export const MIN_N = 25
export const isThin = (n: number) => n < MIN_N

/**
 * Under this, aggregate panels are worse than useless: four stat tiles and six
 * charts all reading "1/1" look like a broken page, not a finding. Below it the
 * role shows the postings themselves, which at that size is strictly more
 * informative and cannot be misread as a statistic.
 */
export const MIN_AGGREGATE = 5

export function countrySummary(country: string) {
  const rows = postings(country)
  return {
    n: rows.length,
    captured: allPostings(country).length,
    /** Same job advertised twice: another city, or both platforms. */
    duplicates: allPostings(country).filter((p) => p.duplicateOf).length,
    /** Read, then judged not to be security-practitioner work. */
    excluded: allPostings(country).filter((p) => p.excluded).length,
    /** Adverts read per platform, counted before duplicates are folded, so
     *  the three numbers add up to `captured`. */
    bySource: tally(allPostings(country), (p) => [p.source]).map((t) => ({
      source: t.key,
      n: t.n,
    })),
    employers: new Set(rows.map((p) => employerKey(p.employer))).size,
    withCert: rows.filter((p) => p.certs.length).length,
    withClearance: rows.filter((p) => p.clearance).length,
    withResidency: rows.filter((p) => p.residency).length,
    /** National split, so a role's geography can be shown as a multiple of it. */
    states: tally(rows, (p) => (p.state ? [p.state] : [])).map((t) => ({
      state: t.key,
      n: t.n,
      share: rows.length ? t.n / rows.length : 0,
    })),
    sources: [...new Set(rows.map((p) => p.source))],
    firstCapture: rows.map((p) => p.capturedAt).sort()[0] ?? null,
    lastCapture: rows.map((p) => p.capturedAt).sort().at(-1) ?? null,
    /** The newest day this country was swept. Counts every advert read that day, so a sweep
     *  that found only repeats of jobs already held still moves it. */
    lastSweep: allPostings(country).map((p) => p.capturedAt).sort().at(-1) ?? null,
    roles: ROLES.map((r) => ({ role: r, n: rows.filter((p) => p.role === r.id).length })).sort(
      (a, b) => b.n - a.n,
    ),
  }
}

export interface CertStat {
  id: string
  name: string
  vendor: string
  roadmapId: string | null
  level: number | null
  /** Postings naming it. */
  n: number
  /** Share of all postings in the country. */
  share: number
  /** Where it is asked for, biggest first. */
  roles: { role: string; label: string; n: number; ofRole: number }[]
  states: { state: string; n: number }[]
  /** How often it appears alongside a clearance or citizenship requirement. */
  withClearance: number
  withResidency: number
}

/**
 * Every certification named anywhere in the country's postings, ranked.
 *
 * This is the headline view. The role lens answers "I am a SOC analyst, what do
 * I need"; this answers the question the project is actually named after —
 * which certifications does this market ask for, and who issues them. It also
 * degrades gracefully: a thin role has nothing to show, but a cert with three
 * mentions is still a cert with three mentions.
 */
export function certStats(country: string): CertStat[] {
  const rows = postings(country)
  const n = rows.length
  const m = new Map<string, CertStat>()
  for (const p of rows) {
    for (const cid of p.certs) {
      const c =
        m.get(cid) ??
        ({
          id: cid,
          name: certName(cid),
          vendor: certVendor(cid, country),
          roadmapId: certRoadmapId(cid),
          level: roadmapLevel(cid),
          n: 0,
          share: 0,
          roles: [],
          states: [],
          withClearance: 0,
          withResidency: 0,
        } as CertStat)
      c.n += 1
      if (p.clearance) c.withClearance += 1
      if (p.residency) c.withResidency += 1
      const r = c.roles.find((x) => x.role === p.role)
      if (r) r.n += 1
      else
        c.roles.push({
          role: p.role,
          label: ROLE_BY_ID.get(p.role)?.label ?? p.role,
          n: 1,
          ofRole: 0,
        })
      if (p.state) {
        const st = c.states.find((x) => x.state === p.state)
        if (st) st.n += 1
        else c.states.push({ state: p.state, n: 1 })
      }
      m.set(cid, c)
    }
  }
  const roleTotals = new Map<string, number>()
  for (const p of rows) roleTotals.set(p.role, (roleTotals.get(p.role) ?? 0) + 1)
  for (const c of m.values()) {
    c.share = n ? c.n / n : 0
    for (const r of c.roles) r.ofRole = roleTotals.get(r.role) ?? 0
    c.roles.sort((a, b) => b.n - a.n)
    c.states.sort((a, b) => b.n - a.n)
  }
  return [...m.values()].sort(byDemand((id) => certVendor(id, country), roadmapLevel, certName))
}

/**
 * The order of issuing bodies. First by how many adverts name at least one of
 * the body's certifications, which is what the bar shows. Bodies level on that
 * are split by their mentions in total: one advert naming four GIAC
 * certifications and CISSP puts GIAC first. Then by how many different
 * certifications, then by name, so the order never depends on which advert
 * happened to be read first.
 */
function byBody(
  a: { vendor: string; n: number; certs: { n: number }[] },
  b: { vendor: string; n: number; certs: { n: number }[] },
) {
  const total = (v: { certs: { n: number }[] }) => v.certs.reduce((t, c) => t + c.n, 0)
  return b.n - a.n || total(b) - total(a) || b.certs.length - a.certs.length || a.vendor.localeCompare(b.vendor)
}

/** Issuing bodies ranked by how many postings name at least one of their certs. */
export function vendorStats(country: string) {
  const rows = postings(country)
  const m = new Map<string, { vendor: string; n: number; certs: CertStat[] }>()
  const byCert = new Map(certStats(country).map((c) => [c.id, c]))
  for (const p of rows) {
    const seen = new Set<string>()
    for (const cid of p.certs) {
      const v = certVendor(cid, country)
      const row = m.get(v) ?? { vendor: v, n: 0, certs: [] }
      if (!seen.has(v)) {
        row.n += 1
        seen.add(v)
      }
      m.set(v, row)
    }
  }
  for (const c of byCert.values()) m.get(c.vendor)?.certs.push(c)
  return [...m.values()]
    .map((v) => ({ ...v, certs: v.certs.sort(byDemand((id) => certVendor(id, country), roadmapLevel, certName)) }))
    .sort(byBody)
}

export const FMT = {
  pct: (x: number) => `${Math.round(x * 100)}%`,
  pct1: (x: number) => `${(x * 100).toFixed(1)}%`,
  num: (x: number) => x.toLocaleString('en-AU'),
}
