/*
 * What one country's counts add up to, for the Insights view.
 *
 * Only counting happens here. The sentences are written by the page from these
 * numbers (insightsView in lib/view.ts), so a new batch of adverts changes
 * what the view says without anyone rewriting it, and a new country gets the
 * view the moment it has adverts.
 *
 * Nothing here knows a country by name. A citizenship rule is grouped by the
 * `kind` it carries in the dictionary (citizen, resident, rights), so adding a
 * country means adding its rules there, not editing this file.
 */
import patterns from '../../data/demand/patterns.json'
import rolesData from '../../data/demand/roles.json'
import { BY_COUNTRY, certName, postings, roadmapLevel, type Posting } from './demand'
import { JUNIOR, LEVELS, levelOf, median, payOf, type PayRule } from './level'

/** What an advert says about who may apply, strictest first. */
export type Bar = 'citizen' | 'clearance' | 'resident' | 'rights' | 'none'

const KIND = new Map<string, string>(((patterns as any).residency ?? []).map((r: any) => [r.id, r.kind ?? 'resident']))

/**
 * One answer per advert. An advert that names both a clearance and a
 * citizenship rule is counted once, under the stricter of the two.
 */
export function barOf(p: Posting): Bar {
  const kind = p.residency ? (KIND.get(p.residency) ?? 'resident') : null
  if (kind === 'citizen') return 'citizen'
  if (p.clearance) return 'clearance'
  if (kind === 'resident') return 'resident'
  if (kind === 'rights') return 'rights'
  return 'none'
}
/** Closed to someone without citizenship, residency or a clearance, whatever their skills. */
const HARD: Bar[] = ['citizen', 'clearance', 'resident']

/** How pay is quoted in each country that has a rule for it (data/demand/roles.json). */
const PAY = new Map<string, PayRule>(
  (rolesData.countries as any[]).filter((c) => c.pay).map((c) => [c.id as string, c.pay as PayRule]),
)
const zeros = () => LEVELS.map(() => 0)
/** What a set of [low, high] figures adds up to, or null for an empty set. */
function paySummary(xs: [number, number, number][]) {
  if (!xs.length) return null
  return {
    n: xs.length,
    min: Math.min(...xs.map((x) => x[0])),
    max: Math.max(...xs.map((x) => x[1])),
    lo: median(xs.map((x) => x[0])),
    hi: median(xs.map((x) => x[1])),
    mid: median(xs.map((x) => (x[0] + x[1]) / 2)),
  }
}

export function countryInsights(country: string) {
  const rows = postings(country)
  const bars: Record<Bar, number> = { citizen: 0, clearance: 0, resident: 0, rights: 0, none: 0 }
  /** role -> [adverts with a hard bar, adverts asking for existing work rights] */
  const byRole: Record<string, [number, number]> = {}
  const openCerts = new Map<string, number>()
  const juniorRoles = new Map<string, number>()
  let junior = 0
  let juniorHard = 0
  /** Adverts at each level (junior, mid, senior, management), for the country and per role. */
  const levelAll = zeros()
  const levels: Record<string, number[]> = {}
  /** Per level: how many of its adverts name a certification, and which ones. */
  const levelWithCert = zeros()
  const levelCerts = LEVELS.map(() => new Map<string, number>())
  /** Advertised pay in the country's own period, per role: one [low, high] per advert. */
  const rule = PAY.get(country)
  const payRows: Record<string, [number, number, number][]> = {}
  let payOther = 0
  /** Contract adverts that quote a rate for a day's work: kept apart from salaries. */
  const dayRates: [number, number, number][] = []
  /**
   * One job is often listed on several boards, and only some copies print the
   * pay. Where the counted copy prints no figure, another copy's figure is
   * used: it is the same job.
   */
  const copyPay = new Map<string, NonNullable<ReturnType<typeof payOf>>>()
  if (rule)
    for (const d of BY_COUNTRY[country] ?? []) {
      if (!d.duplicateOf || d.excluded || copyPay.has(d.duplicateOf)) continue
      const pay = payOf(d.salary, rule)
      if (pay) copyPay.set(d.duplicateOf, pay)
    }
  for (const p of rows) {
    const bar = barOf(p)
    const lv = levelOf(p.title)
    levelAll[lv] += 1
    ;(levels[p.role] ??= zeros())[lv] += 1
    if (p.certs.length) levelWithCert[lv] += 1
    for (const c of p.certs) levelCerts[lv].set(c, (levelCerts[lv].get(c) ?? 0) + 1)
    const pay = rule ? (payOf(p.salary, rule) ?? copyPay.get(p.id) ?? null) : null
    if (pay && rule && pay.unit === rule.period) (payRows[p.role] ??= []).push([pay.lo, pay.hi, lv])
    else if (pay) {
      payOther += 1
      if (pay.unit === 'day') dayRates.push([pay.lo, pay.hi, lv])
    }
    bars[bar] += 1
    const r = (byRole[p.role] ??= [0, 0])
    if (HARD.includes(bar)) r[0] += 1
    if (bar === 'rights') r[1] += 1
    if (bar === 'none') for (const c of p.certs) openCerts.set(c, (openCerts.get(c) ?? 0) + 1)
    if (lv === JUNIOR) {
      junior += 1
      if (HARD.includes(bar)) juniorHard += 1
      juniorRoles.set(p.role, (juniorRoles.get(p.role) ?? 0) + 1)
    }
  }
  const ranked = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  /** Certifications: most named first, and of two named equally often, the harder one first. */
  const rankedCerts = (m: Map<string, number>) =>
    [...m].sort(
      (a, b) =>
        b[1] - a[1] ||
        (roadmapLevel(b[0]) ?? -1) - (roadmapLevel(a[0]) ?? -1) ||
        certName(a[0]).localeCompare(certName(b[0])),
    )
  return {
    bars,
    byRole,
    /** Certifications named in adverts that state no rule, most named first. */
    openCerts: rankedCerts(openCerts).slice(0, 8),
    junior: { n: junior, hard: juniorHard, roles: ranked(juniorRoles).slice(0, 4) },
    levels: { all: levelAll, roles: levels },
    levelCerts: LEVELS.map((_, i) => ({ withCert: levelWithCert[i], certs: rankedCerts(levelCerts[i]).slice(0, 5) })),
    /**
     * What the adverts that state pay add up to, per role: how many, the lowest
     * and highest figure, the middle low and middle high (the typical range)
     * and the middle of the midpoints. Null where the country has no pay rule.
     */
    pay: rule
      ? {
          symbol: rule.symbol,
          period: rule.period,
          /** Adverts quoting a day or hourly rate: real, but not comparable with a salary. */
          other: payOther,
          /** What the day rates add up to, all roles together. */
          day: paySummary(dayRates),
          /** Every role's adverts together, split by level. */
          levels: LEVELS.map((_, i) => paySummary(Object.values(payRows).flat().filter((x) => x[2] === i))),
          roles: Object.fromEntries(
            Object.entries(payRows).map(([role, xs]) => [
              role,
              { ...paySummary(xs)!, levels: LEVELS.map((_, i) => paySummary(xs.filter((x) => x[2] === i))) },
            ]),
          ),
        }
      : null,
  }
}
