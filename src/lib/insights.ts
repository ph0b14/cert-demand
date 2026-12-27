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
import { postings, type Posting } from './demand'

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

/** Titles that say the job is for someone starting out. "Associate" is left out: at a bank it is a grade, not a start. */
const JUNIOR = /\b(?:intern(?:ship)?s?|graduates?|grad|junior|jr|entry[- ]level|trainee|apprentice(?:ship)?|cadet|early[- ]career|fresh graduates?)\b/i

export function countryInsights(country: string) {
  const rows = postings(country)
  const bars: Record<Bar, number> = { citizen: 0, clearance: 0, resident: 0, rights: 0, none: 0 }
  /** role -> [adverts with a hard bar, adverts asking for existing work rights] */
  const byRole: Record<string, [number, number]> = {}
  const openCerts = new Map<string, number>()
  const juniorRoles = new Map<string, number>()
  let junior = 0
  let juniorHard = 0
  for (const p of rows) {
    const bar = barOf(p)
    bars[bar] += 1
    const r = (byRole[p.role] ??= [0, 0])
    if (HARD.includes(bar)) r[0] += 1
    if (bar === 'rights') r[1] += 1
    if (bar === 'none') for (const c of p.certs) openCerts.set(c, (openCerts.get(c) ?? 0) + 1)
    if (JUNIOR.test(p.title)) {
      junior += 1
      if (HARD.includes(bar)) juniorHard += 1
      juniorRoles.set(p.role, (juniorRoles.get(p.role) ?? 0) + 1)
    }
  }
  const ranked = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  return {
    bars,
    byRole,
    /** Certifications named in adverts that state no rule, most named first. */
    openCerts: ranked(openCerts).slice(0, 8),
    junior: { n: junior, hard: juniorHard, roles: ranked(juniorRoles).slice(0, 4) },
  }
}
