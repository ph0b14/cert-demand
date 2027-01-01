/*
 * Everything the page draws, built from the same functions the counts come
 * from, so every number on the page is the counted one.
 *
 * It is split in two so the page does not grow as countries are added:
 *   shell()        what every country shares: roles, the catalogue of
 *                  certifications, and the list of countries. Sits in the page.
 *   countryFile()  one country's counts. Served as /data/<id>.json and fetched
 *                  when that country is chosen.
 * Certifications are referred to by their place in the shell's catalogue, so a
 * country file only makes sense beside the shell of the same build. Both carry
 * the same `build` stamp, and the page checks it.
 */
import { createHash } from 'node:crypto'
import {
  ROLES,
  BANDS,
  COUNTRIES,
  postings,
  roleStats,
  countrySummary,
  certStats,
  vendorStats,
  certName,
  certRoadmapId,
  roadmapLevel,
  frameworkLabel,
  clearanceLabel,
  residencyLabel,
} from './demand'
import { countryInsights } from './insights'
import { TIERS, tierFor } from '../tiers'
import { ROADMAP_SITE, ADD_COUNTRY_URL } from '../site'
import roadmap from '../../data/roadmap-certs.json'

/** How each place the ads were read is named on the page. */
const SOURCE: Record<string, string> = {
  seek: 'SEEK',
  linkedin: 'LinkedIn',
  jora: 'Jora',
  indeed: 'Indeed',
  accenture: 'CyberCX',
  careers: 'employer sites',
  employer: 'employer sites',
  iworkfornsw: 'I work for NSW',
  apsjobs: 'APSJobs',
  salesforce: 'employer sites',
  jobsdb: 'JobsDB',
  jobthai: 'JobThai',
  jobtopgun: 'JobTopGun',
  jobbkk: 'JobBKK',
  jobstreet: 'JobStreet',
  careersgov: 'Careers@Gov',
  jobnet: 'JobNet',
  vietnamworks: 'VietnamWorks',
  topcv: 'TopCV',
  careerlink: 'CareerLink',
  jobsgovtnz: 'jobs.govt.nz',
  jobbank: 'Job Bank',
  careerbeacon: 'CareerBeacon',
}
/** A role's name where there is room for a word or two: the bar of roles on a phone. */
const SHORT: Record<string, string> = {
  'pentest-role': 'Pen test',
  redteam: 'Red team',
  'appsec-role': 'AppSec',
  consultant: 'Consulting',
  'soc-role': 'SOC',
  detection: 'Detection',
  'incident-response': 'IR',
  forensics: 'Forensics',
  cti: 'Threat intel',
  hunter: 'Hunting',
  'malware-role': 'Malware',
  'sec-eng': 'Sec eng',
  'cloud-eng': 'Cloud',
  iam: 'IAM',
  devsecops: 'DevSecOps',
  architect: 'Architect',
  'vuln-mgmt': 'Vuln mgmt',
  'grc-analyst': 'GRC',
  risk: 'Risk',
  irap: 'IRAP',
  privacy: 'Privacy',
  leadership: 'Leadership',
  'ot-role': 'OT / ICS',
  'ai-role': 'AI',
}
const FULL = new Map(roadmap.certifications.map((c: any) => [c.id, c.fullName as string]))

function compute() {
  const ids: string[] = []
  const idx = new Map<string, number>()
  const ci = (id: string) => {
    let i = idx.get(id)
    if (i === undefined) {
      i = ids.length
      idx.set(id, i)
      ids.push(id)
    }
    return i
  }
  const roleIdx = new Map(ROLES.map((r, i) => [r.id, i]))

  // COUNTRIES is already only the countries with ads counted: one being set up is not offered yet.
  const countries = COUNTRIES.map((c: any) => {
    const sum = countrySummary(c.id)
    const rows = postings(c.id)
    const roles: Record<string, unknown> = {}
    for (const r of ROLES) {
      const s = roleStats(c.id, r.id)
      if (!s.n) continue
      roles[r.id] = {
        n: s.n,
        employers: s.employers,
        withCert: s.withCert,
        withClearance: s.withClearance,
        generic: s.genericCert,
        certs: s.certs.map((x) => [ci(x.id), x.n]),
        bodies: s.bodies.map((b) => [b.vendor, b.n, b.certs.map((x) => [ci(x.id), x.n])]),
        states: s.states.map((x) => [x.state, x.n]),
        frameworks: s.frameworks.map((f) => [frameworkLabel(f.id), f.n]),
        gates: [
          ...s.clearance.map((x) => [clearanceLabel(x.id), 'Clearance', x.n]),
          ...s.residency.map((x) => [residencyLabel(x.id), 'Residency', x.n]),
        ].sort((a: any, b: any) => b[2] - a[2]),
      }
    }
    const src = new Map<string, number>()
    for (const p of rows) src.set(SOURCE[p.source] ?? p.source, (src.get(SOURCE[p.source] ?? p.source) ?? 0) + 1)
    const ins = countryInsights(c.id)
    const fw = new Map<string, number>()
    for (const p of rows) for (const f of p.frameworks) fw.set(frameworkLabel(f), (fw.get(frameworkLabel(f)) ?? 0) + 1)
    return {
      /** What the page needs before the country is opened: enough to list it and to choose where to start. */
      meta: {
        id: c.id as string,
        label: c.label as string,
        // The name as it reads inside a sentence, when that differs: "the United States".
        inName: (c.inName ?? c.label) as string,
        // Time zones that place a visitor in this country, for choosing where to open.
        zones: (c.zones ?? []) as string[],
        n: sum.n,
        // The newest day ads were collected here: this country's "updated" date.
        updated: sum.lastSweep,
      },
      detail: {
        demonym: c.demonym,
        areas: c.areas ?? 'states',
        captured: sum.captured,
        employers: sum.employers,
        withCert: sum.withCert,
        withClearance: sum.withClearance,
        withResidency: sum.withResidency,
        first: sum.firstCapture,
        last: sum.lastCapture,
        updated: sum.lastSweep,
        sources: [...src].sort((a, b) => b[1] - a[1]),
        states: sum.states.map((s) => [s.state, s.n]),
        frameworks: [...fw].sort((a, b) => b[1] - a[1]),
        roles,
        certs: certStats(c.id).map((x) => ({
          i: ci(x.id),
          n: x.n,
          v: x.vendor,
          roles: x.roles.map((r) => [roleIdx.get(r.role), r.n]),
        })),
        vendors: vendorStats(c.id).map((v) => [v.vendor, v.n, v.certs.map((x) => ci(x.id))]),
        // What the Insights view is written from: who may apply, and who is starting out.
        ins: {
          bars: ins.bars,
          byRole: ins.byRole,
          openCerts: ins.openCerts.map(([id, n]) => [ci(id), n]),
          junior: ins.junior,
          levels: ins.levels,
          levelCerts: ins.levelCerts.map((l) => ({ withCert: l.withCert, certs: l.certs.map(([id, n]) => [ci(id), n]) })),
          pay: ins.pay,
        },
        // One entry per counted ad that names a certification: [role, [certs]].
        ads: rows.filter((p) => p.certs.length).map((p) => [roleIdx.get(p.role), p.certs.map(ci)]),
      },
    }
  })

  const certs = ids.map((id) => {
    const level = roadmapLevel(id)
    const rid = certRoadmapId(id)
    return {
      id,
      name: certName(id),
      full: (rid && FULL.get(rid)) || null,
      level,
      tier: level === null ? null : tierFor(level).id,
      rid,
    }
  })

  const shared = {
    roadmap: ROADMAP_SITE,
    addCountryUrl: ADD_COUNTRY_URL,
    tiers: TIERS,
    bands: BANDS,
    roles: ROLES.map((r) => ({ ...r, short: SHORT[r.id] ?? r.label })),
    certs,
    countries: countries.map((c) => c.meta),
  }
  // A stamp of the content, not of the clock: the same data builds the same addresses.
  const build = createHash('sha1')
    .update(JSON.stringify([shared, countries.map((c) => c.detail)]))
    .digest('hex')
    .slice(0, 10)
  return { build, shared, countries }
}

let memo: ReturnType<typeof compute> | undefined
const data = () => (memo ??= compute())

/** What the page carries inline. */
export const shell = () => ({ build: data().build, ...data().shared })

/** The ids of the countries that have a file. */
export const countryIds = () => data().countries.map((c) => c.meta.id)

/** One country's counts, as served from /data/<id>.json. */
export function countryFile(id: string) {
  const c = data().countries.find((x) => x.meta.id === id)
  return c ? { build: data().build, id, ...c.detail } : null
}

/** What the script in the page's head needs to start fetching before anything else has loaded. */
export const boot = () => ({
  build: data().build,
  countries: data().countries.map((c) => ({ id: c.meta.id, zones: c.meta.zones })),
})

/** Safe to drop inside a <script type="application/json">. */
export const safeJson = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c')
