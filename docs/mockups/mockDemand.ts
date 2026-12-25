/*
 * ============================================================================
 *  MOCK DATA — FABRICATED. NOT MEASURED. FOR DESIGN REVIEW ONLY.
 * ============================================================================
 *
 * Every number in this file was invented to make the mockups legible. No job
 * board was queried to produce it. The shapes are plausible for the Australian
 * market (SEEK/LinkedIn/Indeed/APSJobs volumes, Canberra's clearance skew,
 * Essential Eight and IRAP prevalence) but not one count is real.
 *
 * It exists so the three candidate designs can be judged on information
 * architecture rather than on wireframe boxes. Delete this file when a real
 * collection pipeline lands; the page components read only the exported
 * helpers below, so swapping the source is a one-file change.
 *
 * Deliberate simplification: each posting is classified to exactly ONE primary
 * role, so role counts sum to the snapshot total. Real postings blur across
 * roles and a production model will need either multi-label classification or
 * an explicit primary/secondary split.
 */

import { allCerts } from './certs'

export const MOCK = true

export const SNAPSHOT = {
  /** Rolling collection window the mock pretends to cover. */
  window: '90 days to 21 Dec 2026',
  /** Total security postings classified in the window. */
  postings: 4824,
  /** Distinct employers. */
  employers: 1142,
  /** Share of postings that name at least one certification. */
  withAnyCert: 0.61,
  country: 'Australia',
}

export interface Role {
  id: string
  label: string
  band: string
  /** Postings classified to this role as primary. */
  postings: number
  /** Share of this role's postings that require a government security clearance. */
  clearanceRate: number
  /** Distinct employers advertising this role — how concentrated the market is. */
  employers: number
  blurb: string
}

export const BANDS = [
  { id: 'offensive', label: 'Offensive' },
  { id: 'defensive', label: 'Defensive' },
  { id: 'platform', label: 'Platform & Build' },
  { id: 'grc', label: 'Governance, Risk & Compliance' },
  { id: 'specialist', label: 'Specialist' },
] as const

export const ROLES: Role[] = [
  // --- Offensive
  { id: 'pentest-role', label: 'Penetration Tester', band: 'offensive', postings: 318, clearanceRate: 0.34, employers: 142, blurb: 'Network, infrastructure and mobile assessment.' },
  { id: 'redteam', label: 'Red Team Operator', band: 'offensive', postings: 74, clearanceRate: 0.46, employers: 41, blurb: 'Adversary simulation and purple teaming.' },
  { id: 'appsec-role', label: 'Application Security Engineer', band: 'offensive', postings: 236, clearanceRate: 0.12, employers: 118, blurb: 'Code review, threat modelling, web and API testing.' },
  { id: 'consultant', label: 'Security Consultant', band: 'offensive', postings: 402, clearanceRate: 0.38, employers: 164, blurb: 'Generalist advisory and assessment delivery. A very large AU category.' },

  // --- Defensive
  { id: 'soc-role', label: 'SOC Analyst', band: 'defensive', postings: 561, clearanceRate: 0.29, employers: 238, blurb: 'Triage and monitoring, L1 through L3.' },
  { id: 'detection', label: 'Detection Engineer', band: 'defensive', postings: 118, clearanceRate: 0.24, employers: 61, blurb: 'Rule authoring, SIEM content, coverage mapping.' },
  { id: 'incident-response', label: 'Incident Response', band: 'defensive', postings: 96, clearanceRate: 0.38, employers: 52, blurb: 'Containment, eradication and recovery. The larger half of what AU ads call DFIR.' },
  { id: 'forensics', label: 'Digital Forensics', band: 'defensive', postings: 51, clearanceRate: 0.47, employers: 27, blurb: 'Evidence handling and artifact analysis. Skews government and law enforcement.' },
  { id: 'cti', label: 'Threat Intelligence Analyst', band: 'defensive', postings: 83, clearanceRate: 0.52, employers: 44, blurb: 'CTI production and adversary tracking.' },
  { id: 'hunter', label: 'Threat Hunter', band: 'defensive', postings: 61, clearanceRate: 0.37, employers: 34, blurb: 'Hypothesis-driven hunting.' },
  { id: 'malware-role', label: 'Malware Analyst', band: 'defensive', postings: 29, clearanceRate: 0.48, employers: 18, blurb: 'Reverse engineering. A genuinely thin AU market.' },

  // --- Platform & Build
  { id: 'sec-eng', label: 'Security Engineer', band: 'platform', postings: 724, clearanceRate: 0.26, employers: 301, blurb: 'The largest single AU title. Very broad.' },
  { id: 'cloud-eng', label: 'Cloud Security Engineer', band: 'platform', postings: 389, clearanceRate: 0.19, employers: 176, blurb: 'AWS, Azure and GCP posture and controls.' },
  { id: 'iam', label: 'IAM Engineer', band: 'platform', postings: 214, clearanceRate: 0.22, employers: 103, blurb: 'Identity platform engineering: Entra, Okta, PAM.' },
  { id: 'devsecops', label: 'DevSecOps Engineer', band: 'platform', postings: 176, clearanceRate: 0.16, employers: 88, blurb: 'Pipeline and supply-chain security.' },
  { id: 'architect', label: 'Security Architect', band: 'platform', postings: 298, clearanceRate: 0.31, employers: 139, blurb: 'Enterprise and solution architecture.' },

  // --- GRC
  { id: 'grc-analyst', label: 'GRC Analyst', band: 'grc', postings: 486, clearanceRate: 0.44, employers: 211, blurb: 'Control assurance, policy, framework alignment.' },
  { id: 'risk', label: 'Security Risk & Compliance', band: 'grc', postings: 251, clearanceRate: 0.39, employers: 118, blurb: 'Risk assessment and regulatory compliance.' },
  { id: 'irap', label: 'IRAP Assessor & Gov Assurance', band: 'grc', postings: 68, clearanceRate: 0.91, employers: 24, blurb: 'Australia-only. ISM and PSPF assessment work.' },
  { id: 'privacy', label: 'Privacy Officer', band: 'grc', postings: 57, clearanceRate: 0.28, employers: 36, blurb: 'Privacy Act, notifiable breaches, data governance.' },

  // --- Specialist
  { id: 'ot-role', label: 'OT / ICS Security', band: 'specialist', postings: 94, clearanceRate: 0.21, employers: 47, blurb: 'Mining, utilities and SOCI-regulated operators.' },
  { id: 'ai-role', label: 'AI Security', band: 'specialist', postings: 38, clearanceRate: 0.13, employers: 24, blurb: 'Emerging. Mostly appended to existing roles.' },
]

export interface DemandCert {
  id: string
  name: string
  fullName: string
  vendor: string
  /** Matching roadmap record, or null when the cert is outside the roadmap's technical-only scope. */
  roadmapId: string | null
  /** Percentage change in mentions against the previous 90-day window. */
  change: number
  /** Mentions per role id. */
  byRole: Record<string, number>
}

const RAW: Omit<DemandCert, 'id'>[] = [
  { name: 'CISSP', fullName: 'Certified Information Systems Security Professional', vendor: 'ISC2', roadmapId: null, change: 4, byRole: { 'sec-eng': 318, architect: 214, 'grc-analyst': 198, consultant: 171, 'cloud-eng': 112, risk: 94, 'soc-role': 88, 'appsec-role': 52, iam: 48, 'incident-response': 15, forensics: 7, irap: 25 } },
  { name: 'Security+', fullName: 'CompTIA Security+', vendor: 'CompTIA', roadmapId: 'comptia-security-plus', change: -2, byRole: { 'soc-role': 241, 'sec-eng': 148, consultant: 61, 'cloud-eng': 42, 'grc-analyst': 38, 'incident-response': 19, forensics: 9, iam: 24, 'ot-role': 12, detection: 10 } },
  { name: 'CISM', fullName: 'Certified Information Security Manager', vendor: 'ISACA', roadmapId: null, change: 9, byRole: { 'grc-analyst': 188, risk: 112, architect: 74, 'sec-eng': 58, consultant: 34, irap: 21 } },
  { name: 'AWS Security', fullName: 'AWS Certified Security — Specialty', vendor: 'Amazon Web Services', roadmapId: 'aws-security-specialty', change: 22, byRole: { 'cloud-eng': 196, 'sec-eng': 118, devsecops: 54, architect: 38, 'appsec-role': 21, consultant: 14 } },
  { name: 'OSCP', fullName: 'OffSec Certified Professional', vendor: 'OffSec', roadmapId: 'oscp', change: 3, byRole: { 'pentest-role': 198, consultant: 94, redteam: 47, 'appsec-role': 32, 'sec-eng': 18, 'soc-role': 9 } },
  { name: 'CEH', fullName: 'Certified Ethical Hacker', vendor: 'EC-Council', roadmapId: 'ceh', change: -14, byRole: { consultant: 118, 'pentest-role': 96, 'soc-role': 68, 'sec-eng': 44, 'grc-analyst': 28, 'incident-response': 10, forensics: 6, 'ot-role': 11 } },
  { name: 'AZ-500', fullName: 'Microsoft Azure Security Engineer Associate', vendor: 'Microsoft', roadmapId: 'ms-az-500', change: 12, byRole: { 'cloud-eng': 141, 'sec-eng': 109, iam: 48, architect: 26, devsecops: 18, 'soc-role': 10 } },
  { name: 'CISA', fullName: 'Certified Information Systems Auditor', vendor: 'ISACA', roadmapId: null, change: -6, byRole: { 'grc-analyst': 142, risk: 88, irap: 34, consultant: 27, architect: 20 } },
  { name: 'ISO 27001 LA', fullName: 'ISO/IEC 27001 Lead Auditor', vendor: 'PECB / BSI and others', roadmapId: null, change: 6, byRole: { 'grc-analyst': 134, risk: 81, consultant: 38, irap: 29, privacy: 16 } },
  { name: 'SC-200', fullName: 'Microsoft Security Operations Analyst', vendor: 'Microsoft', roadmapId: 'ms-sc-200', change: 41, byRole: { 'soc-role': 148, detection: 42, 'sec-eng': 28, 'incident-response': 10, forensics: 4, hunter: 12 } },
  { name: 'CCSP', fullName: 'Certified Cloud Security Professional', vendor: 'ISC2', roadmapId: 'isc2-ccsp', change: 18, byRole: { 'cloud-eng': 98, architect: 46, 'grc-analyst': 38, 'sec-eng': 31, risk: 18 } },
  { name: 'GCIH', fullName: 'GIAC Certified Incident Handler', vendor: 'GIAC', roadmapId: 'giac-gcih', change: 7, byRole: { 'soc-role': 84, 'incident-response': 38, forensics: 10, detection: 26, hunter: 21, 'sec-eng': 18, consultant: 11 } },
  { name: 'CRISC', fullName: 'Certified in Risk and Information Systems Control', vendor: 'ISACA', roadmapId: null, change: 3, byRole: { risk: 96, 'grc-analyst': 61, architect: 16, consultant: 13 } },
  { name: 'SABSA', fullName: 'SABSA Chartered Security Architect', vendor: 'The SABSA Institute', roadmapId: null, change: 11, byRole: { architect: 112, 'sec-eng': 31, consultant: 18, 'grc-analyst': 13 } },
  { name: 'CySA+', fullName: 'CompTIA Cybersecurity Analyst', vendor: 'CompTIA', roadmapId: 'comptia-cysa-plus', change: -5, byRole: { 'soc-role': 94, detection: 24, 'sec-eng': 21, 'incident-response': 11, forensics: 5, hunter: 13 } },
  { name: 'GCFA', fullName: 'GIAC Certified Forensic Analyst', vendor: 'GIAC', roadmapId: 'giac-gcfa', change: 2, byRole: { 'incident-response': 28, forensics: 48, 'soc-role': 24, hunter: 18, detection: 12, 'malware-role': 11 } },
  { name: 'Splunk Power User', fullName: 'Splunk Core Certified Power User', vendor: 'Splunk', roadmapId: null, change: -9, byRole: { 'soc-role': 78, detection: 31, 'sec-eng': 12, hunter: 11 } },
  { name: 'CKS', fullName: 'Certified Kubernetes Security Specialist', vendor: 'CNCF', roadmapId: 'cncf-cks', change: 34, byRole: { devsecops: 54, 'cloud-eng': 41, 'sec-eng': 15, 'appsec-role': 8 } },
  { name: 'ISSAP', fullName: 'Information Systems Security Architecture Professional', vendor: 'ISC2', roadmapId: 'isc2-issap', change: 5, byRole: { architect: 71, 'sec-eng': 16, consultant: 10 } },
  { name: 'GCIA', fullName: 'GIAC Certified Intrusion Analyst', vendor: 'GIAC', roadmapId: 'giac-gcia', change: -11, byRole: { 'soc-role': 48, detection: 21, hunter: 14, 'incident-response': 7, forensics: 4 } },
  { name: 'GREM', fullName: 'GIAC Reverse Engineering Malware', vendor: 'GIAC', roadmapId: 'giac-grem', change: -4, byRole: { 'incident-response': 9, forensics: 15, 'malware-role': 22, 'soc-role': 12, hunter: 8, cti: 5 } },
  { name: 'BSCP', fullName: 'Burp Suite Certified Practitioner', vendor: 'PortSwigger', roadmapId: 'portswigger-bscp', change: 19, byRole: { 'appsec-role': 34, 'pentest-role': 18, consultant: 8, devsecops: 4 } },
  { name: 'CRTO', fullName: 'Certified Red Team Operator', vendor: 'Zero-Point Security', roadmapId: 'zps-crto', change: 27, byRole: { redteam: 31, 'pentest-role': 16, consultant: 7, hunter: 4 } },
  { name: 'GCTI', fullName: 'GIAC Cyber Threat Intelligence', vendor: 'GIAC', roadmapId: 'giac-gcti', change: 14, byRole: { cti: 31, hunter: 12, 'soc-role': 9 } },
  { name: 'GICSP', fullName: 'Global Industrial Cyber Security Professional', vendor: 'GIAC', roadmapId: 'giac-gicsp', change: 16, byRole: { 'ot-role': 38, 'sec-eng': 7, consultant: 4 } },
  { name: 'CIPM', fullName: 'Certified Information Privacy Manager', vendor: 'IAPP', roadmapId: null, change: 22, byRole: { privacy: 31, 'grc-analyst': 12, risk: 3 } },
  { name: 'CPTS', fullName: 'HTB Certified Penetration Testing Specialist', vendor: 'Hack The Box', roadmapId: 'htb-cpts', change: 31, byRole: { 'pentest-role': 26, consultant: 11, 'appsec-role': 4, redteam: 3 } },
  { name: 'GNFA', fullName: 'GIAC Network Forensic Analyst', vendor: 'GIAC', roadmapId: 'giac-gnfa', change: -7, byRole: { 'incident-response': 6, forensics: 12, 'soc-role': 9, detection: 7, hunter: 4 } },
  { name: 'AIGP', fullName: 'Artificial Intelligence Governance Professional', vendor: 'IAPP', roadmapId: null, change: 82, byRole: { privacy: 18, 'grc-analyst': 9, 'ai-role': 7 } },
  { name: 'AAISM', fullName: 'Advanced in AI Security Management', vendor: 'ISACA', roadmapId: 'isaca-aaism', change: 148, byRole: { 'ai-role': 11, 'grc-analyst': 6, architect: 4 } },
]

export const CERTS: DemandCert[] = RAW.map((c) => ({
  ...c,
  id: c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
}))

/** Australia-specific signals no global tracker surfaces. */
export const AU = {
  states: [
    { id: 'nsw', label: 'NSW', postings: 1584 },
    { id: 'vic', label: 'VIC', postings: 1247 },
    { id: 'act', label: 'ACT', postings: 742 },
    { id: 'qld', label: 'QLD', postings: 538 },
    { id: 'wa', label: 'WA', postings: 361 },
    { id: 'sa', label: 'SA', postings: 212 },
    { id: 'other', label: 'Remote / other', postings: 140 },
  ],
  clearance: [
    { id: 'none', label: 'None stated', postings: 3106 },
    { id: 'baseline', label: 'Baseline', postings: 724 },
    { id: 'nv1', label: 'NV1', postings: 612 },
    { id: 'nv2', label: 'NV2', postings: 331 },
    { id: 'pv', label: 'Positive Vetting', postings: 51 },
  ],
  frameworks: [
    { id: 'iso27001', label: 'ISO/IEC 27001', postings: 1402 },
    { id: 'e8', label: 'Essential Eight', postings: 1187 },
    { id: 'nist', label: 'NIST CSF', postings: 968 },
    { id: 'ism', label: 'ISM', postings: 684 },
    { id: 'apra', label: 'APRA CPS 234', postings: 412 },
    { id: 'pspf', label: 'PSPF', postings: 331 },
    { id: 'soci', label: 'SOCI Act', postings: 214 },
  ],
}

/*
 * The collection sources the design assumes. These are the terms-of-service
 * safe routes, not the boards themselves: LinkedIn, SEEK and Indeed all
 * prohibit automated collection in their terms, so the mockups are drawn
 * against aggregator APIs and official AU government feeds instead.
 */
export const SOURCES = [
  { name: 'Adzuna API (au)', note: 'Aggregates AU listings, documented API, free tier', status: 'primary' },
  { name: 'APSJobs gazette', note: 'Australian Public Service vacancies, public feed', status: 'primary' },
  { name: 'Jobs and Skills Australia', note: 'Official labour-market series for calibration', status: 'calibration' },
  { name: 'Careerjet / Jooble partner APIs', note: 'Secondary coverage', status: 'secondary' },
  { name: 'Employer career pages', note: 'The big AU consultancies and banks, politely crawled', status: 'secondary' },
]

/*
 * ---------------------------------------------------------------------------
 *  Countries
 * ---------------------------------------------------------------------------
 *
 * Australia is the only one with data. The others are declared, not populated,
 * because a picker that silently invents numbers for four more countries would
 * be the worst possible thing this page could do.
 *
 * What each entry carries is the part that does NOT generalise: every country
 * has its own vetting scheme, its own national frameworks, its own word for a
 * subdivision, and its own set of job feeds that can legally be read. Those
 * four fields are the real cost of adding a country — the roles, the
 * certifications and the whole layout carry over unchanged.
 */
export interface Country {
  id: string
  label: string
  demonym: string
  status: 'live' | 'planned'
  /** What a first-level subdivision is called there. */
  regionWord: string
  /** The national vetting scheme, in ascending order. */
  clearanceScheme: { name: string; levels: string[] } | null
  /** Frameworks that show up in that country's ads the way Essential Eight does here. */
  frameworks: string[]
  /** Candidate collection routes. Terms-of-service safe ones only. */
  sources: { name: string; note: string; status: string }[]
  note: string
}

export const COUNTRIES: Country[] = [
  {
    id: 'au',
    label: 'Australia',
    demonym: 'Australian',
    status: 'live',
    regionWord: 'state',
    clearanceScheme: { name: 'AGSVA', levels: ['Baseline', 'NV1', 'NV2', 'Positive Vetting'] },
    frameworks: ['Essential Eight', 'ISM', 'PSPF', 'SOCI Act', 'APRA CPS 234'],
    sources: SOURCES,
    note: '',
  },
  {
    id: 'nz',
    label: 'New Zealand',
    demonym: 'New Zealand',
    status: 'planned',
    regionWord: 'region',
    clearanceScheme: { name: 'NZSIS / PSR', levels: ['Confidential', 'Secret', 'Top Secret', 'TSSA'] },
    frameworks: ['NZISM', 'Protective Security Requirements', 'ISO/IEC 27001', 'NIST CSF'],
    sources: [
      { name: 'Adzuna API (nz)', note: 'Same API, different endpoint', status: 'primary' },
      { name: 'Jobs.govt.nz', note: 'Public sector vacancies', status: 'primary' },
      { name: 'Seek NZ via aggregators', note: 'Not scraped directly', status: 'secondary' },
    ],
    note: 'The closest market to Australia and the cheapest second country: shared frameworks lineage, same vendors, similar clearance culture.',
  },
  {
    id: 'gb',
    label: 'United Kingdom',
    demonym: 'British',
    status: 'planned',
    regionWord: 'region',
    clearanceScheme: { name: 'UKSV', levels: ['BPSS', 'CTC', 'SC', 'DV'] },
    frameworks: ['Cyber Essentials', 'NCSC CAF', 'ISO/IEC 27001', 'NIS Regulations', 'PCI DSS'],
    sources: [
      { name: 'Adzuna API (gb)', note: 'Adzuna is a UK company; coverage is strongest here', status: 'primary' },
      { name: 'Civil Service Jobs', note: 'Public listings, clearance-heavy', status: 'primary' },
      { name: 'Find a job (DWP)', note: 'Government job service', status: 'secondary' },
    ],
    note: 'The largest English-language market after the US, and the one where CREST and NCSC-assured credentials would finally outrank the American ones.',
  },
  {
    id: 'sg',
    label: 'Singapore',
    demonym: 'Singaporean',
    status: 'planned',
    regionWord: 'district',
    clearanceScheme: null,
    frameworks: ['CSA Cybersecurity Code of Practice', 'MAS TRM Guidelines', 'ISO/IEC 27001'],
    sources: [
      { name: 'MyCareersFuture', note: 'Government job portal with a documented API', status: 'primary' },
      { name: 'Adzuna API (sg)', note: 'Secondary coverage', status: 'secondary' },
    ],
    note: 'A single city, so the geography panel collapses, but the regulated-finance signal (MAS TRM) is unusually strong.',
  },
  {
    id: 'us',
    label: 'United States',
    demonym: 'American',
    status: 'planned',
    regionWord: 'state',
    clearanceScheme: { name: 'DoD / DCSA', levels: ['Public Trust', 'Secret', 'Top Secret', 'TS/SCI'] },
    frameworks: ['NIST 800-53', 'NIST CSF', 'CMMC', 'FedRAMP', 'HIPAA', 'PCI DSS'],
    sources: [
      { name: 'USAJOBS API', note: 'Official federal listings, free documented API', status: 'primary' },
      { name: 'Adzuna API (us)', note: 'Commercial coverage', status: 'primary' },
      { name: 'State government portals', note: 'Fragmented; low priority', status: 'secondary' },
    ],
    note: 'By far the largest market and by far the most work: DoD 8140 approval drives demand in a way nothing in Australia does, so the whole picture changes rather than scaling.',
  },
]

export const COUNTRY_BY_ID = new Map(COUNTRIES.map((c) => [c.id, c]))
export const DEFAULT_COUNTRY = 'au'

// ---------------------------------------------------------------------------
// Derivations
// ---------------------------------------------------------------------------

const ROADMAP = new Map(allCerts.map((c) => [c.id, c]))

/** The roadmap level for a demand row, or null when it is outside scope. */
export function roadmapLevel(c: DemandCert): number | null {
  if (!c.roadmapId) return null
  return ROADMAP.get(c.roadmapId)?.level ?? null
}

export function total(c: DemandCert): number {
  return Object.values(c.byRole).reduce((a, b) => a + b, 0)
}

export const ROLE_BY_ID = new Map(ROLES.map((r) => [r.id, r]))

/** Certs ranked by mentions for one role, with each one's share of that role's postings. */
export function forRole(roleId: string) {
  const role = ROLE_BY_ID.get(roleId)
  if (!role) return []
  return CERTS.filter((c) => c.byRole[roleId])
    .map((c) => ({ cert: c, mentions: c.byRole[roleId], share: c.byRole[roleId] / role.postings }))
    .sort((a, b) => b.mentions - a.mentions)
}

/** Certs ranked by total mentions across every role. */
export function ranked(): { cert: DemandCert; mentions: number }[] {
  return CERTS.map((c) => ({ cert: c, mentions: total(c) })).sort((a, b) => b.mentions - a.mentions)
}

/** Vendors ranked by the combined mentions of all their certs. */
export function byVendor() {
  const m = new Map<string, { vendor: string; mentions: number; certs: number }>()
  for (const c of CERTS) {
    const row = m.get(c.vendor) ?? { vendor: c.vendor, mentions: 0, certs: 0 }
    row.mentions += total(c)
    row.certs += 1
    m.set(c.vendor, row)
  }
  return [...m.values()].sort((a, b) => b.mentions - a.mentions)
}

/** The biggest movers, rising first, with a floor so noise on tiny counts is excluded. */
export function movers(minMentions = 40) {
  return CERTS.filter((c) => total(c) >= minMentions).sort((a, b) => b.change - a.change)
}

/*
 * Per-role geography. Stored as multipliers against the national split rather
 * than as 21 x 7 hand-written counts, so the two can never drift apart: a role
 * with no entry inherits the national shape, and the apportionment below always
 * sums back to that role's posting count. 1 means "same as the country".
 *
 * The interesting rows are the ones that depart from it. IRAP work is a Canberra
 * monopoly; OT/ICS follows mining and utilities to WA, QLD and SA; cloud and
 * DevSecOps are the most remote-friendly categories in the market.
 */
const STATE_SKEW: Record<string, Record<string, number>> = {
  'pentest-role': { act: 1.2, wa: 0.9 },
  redteam: { nsw: 1.3, vic: 1.1, act: 1.2, qld: 0.5, wa: 0.4, sa: 0.3 },
  'appsec-role': { nsw: 1.3, vic: 1.2, act: 0.5, other: 1.8 },
  consultant: { nsw: 1.1, vic: 1.1, act: 1.3, qld: 0.8 },
  'soc-role': { nsw: 1.05, act: 0.9, qld: 1.1 },
  detection: { nsw: 1.2, vic: 1.1, act: 0.9, other: 1.5 },
  'incident-response': { nsw: 1.1, act: 1.2 },
  forensics: { act: 1.6, nsw: 0.95, vic: 0.9, qld: 0.9 },
  cti: { act: 2.1, nsw: 0.9, vic: 0.7, qld: 0.5, wa: 0.4, sa: 0.3 },
  hunter: { act: 1.5, vic: 0.9 },
  'malware-role': { act: 2.3, nsw: 0.8, vic: 0.6, qld: 0.3, wa: 0.2, sa: 0.2 },
  'sec-eng': {},
  'cloud-eng': { nsw: 1.2, vic: 1.2, act: 0.6, other: 1.9 },
  iam: { nsw: 1.15, vic: 1.1, act: 0.9 },
  devsecops: { nsw: 1.2, vic: 1.2, act: 0.6, other: 2.0 },
  architect: { nsw: 1.1, act: 1.2 },
  'grc-analyst': { act: 1.4 },
  risk: { nsw: 1.2, vic: 1.1 },
  irap: { act: 4.2, nsw: 0.5, vic: 0.3, qld: 0.2, wa: 0.1, sa: 0.1, other: 0.1 },
  privacy: { nsw: 1.2, vic: 1.2, act: 1.1 },
  'ot-role': { wa: 4.0, qld: 2.2, sa: 1.6, vic: 0.8, nsw: 0.6, act: 0.3 },
  'ai-role': { nsw: 1.4, vic: 1.3, act: 0.8, other: 1.6 },
}

/*
 * Share of a role's postings that name each framework. Absolute rates, not
 * multipliers, because the spread between roles is the whole point: an IRAP
 * assessor posting names the ISM 97% of the time and a DevSecOps one almost
 * never does.
 */
const FRAMEWORK_RATE: Record<string, Record<string, number>> = {
  'pentest-role': { e8: 0.34, ism: 0.21, iso27001: 0.19, nist: 0.14, pspf: 0.08, soci: 0.05, apra: 0.04 },
  redteam: { e8: 0.26, ism: 0.24, nist: 0.19, iso27001: 0.14, pspf: 0.09, soci: 0.04, apra: 0.04 },
  'appsec-role': { iso27001: 0.21, nist: 0.19, e8: 0.16, apra: 0.06, ism: 0.05, pspf: 0.02, soci: 0.02 },
  consultant: { iso27001: 0.48, e8: 0.44, nist: 0.29, ism: 0.26, apra: 0.13, pspf: 0.12, soci: 0.07 },
  'soc-role': { e8: 0.24, nist: 0.22, iso27001: 0.19, ism: 0.14, apra: 0.06, pspf: 0.05, soci: 0.03 },
  detection: { nist: 0.31, e8: 0.22, iso27001: 0.14, ism: 0.13, apra: 0.04, pspf: 0.04, soci: 0.03 },
  'incident-response': { nist: 0.26, e8: 0.23, ism: 0.17, iso27001: 0.18, pspf: 0.06, apra: 0.06, soci: 0.05 },
  forensics: { nist: 0.19, ism: 0.21, e8: 0.16, iso27001: 0.14, pspf: 0.12, soci: 0.04, apra: 0.03 },
  cti: { nist: 0.29, ism: 0.21, e8: 0.16, iso27001: 0.12, pspf: 0.11, soci: 0.07, apra: 0.03 },
  hunter: { nist: 0.33, e8: 0.2, ism: 0.15, iso27001: 0.11, pspf: 0.05, apra: 0.03, soci: 0.03 },
  'malware-role': { nist: 0.21, ism: 0.17, e8: 0.1, iso27001: 0.07, pspf: 0.07, soci: 0.03, apra: 0 },
  'sec-eng': { e8: 0.31, iso27001: 0.28, nist: 0.22, ism: 0.16, apra: 0.09, pspf: 0.06, soci: 0.04 },
  'cloud-eng': { iso27001: 0.34, nist: 0.26, e8: 0.24, apra: 0.14, ism: 0.11, pspf: 0.04, soci: 0.03 },
  iam: { e8: 0.29, iso27001: 0.26, nist: 0.18, ism: 0.13, apra: 0.11, pspf: 0.05, soci: 0.02 },
  devsecops: { nist: 0.24, iso27001: 0.22, e8: 0.17, apra: 0.07, ism: 0.06, pspf: 0.02, soci: 0.02 },
  architect: { iso27001: 0.46, e8: 0.38, nist: 0.34, ism: 0.22, apra: 0.17, pspf: 0.11, soci: 0.07 },
  'grc-analyst': { iso27001: 0.72, e8: 0.58, nist: 0.41, ism: 0.34, pspf: 0.21, apra: 0.19, soci: 0.06 },
  risk: { iso27001: 0.68, nist: 0.46, e8: 0.44, apra: 0.34, ism: 0.26, pspf: 0.14, soci: 0.08 },
  irap: { ism: 0.97, pspf: 0.88, e8: 0.84, iso27001: 0.52, nist: 0.21, soci: 0.09, apra: 0.03 },
  privacy: { iso27001: 0.54, nist: 0.26, e8: 0.18, pspf: 0.14, ism: 0.12, apra: 0.11, soci: 0.03 },
  'ot-role': { soci: 0.61, e8: 0.31, iso27001: 0.27, ism: 0.24, nist: 0.22, pspf: 0.06, apra: 0.02 },
  'ai-role': { iso27001: 0.24, nist: 0.21, e8: 0.11, apra: 0.08, ism: 0.07, pspf: 0.03, soci: 0.03 },
}

/**
 * Largest-remainder apportionment. Rounding each weighted share independently
 * loses or gains a handful of postings per role, and a column of numbers that
 * does not add up to the figure printed above it is the fastest way to lose a
 * reader's trust.
 */
function apportion(weights: number[], totalCount: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (sum <= 0) return weights.map(() => 0)
  const exact = weights.map((w) => (w / sum) * totalCount)
  const out = exact.map(Math.floor)
  let left = totalCount - out.reduce((a, b) => a + b, 0)
  const order = exact
    .map((e, i) => ({ i, frac: e - Math.floor(e) }))
    .sort((a, b) => b.frac - a.frac)
  for (let k = 0; left > 0; k++, left--) out[order[k % order.length].i]++
  return out
}

/** Where a given role's postings are, summing exactly to the role's total. */
export function statesForRole(roleId: string) {
  const role = ROLE_BY_ID.get(roleId)
  if (!role) return []
  const skew = STATE_SKEW[roleId] ?? {}
  const weights = AU.states.map((st) => st.postings * (skew[st.id] ?? 1))
  const counts = apportion(weights, role.postings)
  return AU.states
    .map((st, i) => ({
      ...st,
      postings: counts[i],
      share: counts[i] / role.postings,
      /** Multiple of this state's national share — the bit worth reading. */
      index: role.postings ? counts[i] / role.postings / (st.postings / SNAPSHOT.postings) : 1,
    }))
    .sort((a, b) => b.postings - a.postings)
}

/** Frameworks named in a given role's postings, most common first. */
export function frameworksForRole(roleId: string) {
  const role = ROLE_BY_ID.get(roleId)
  if (!role) return []
  const rates = FRAMEWORK_RATE[roleId] ?? {}
  return AU.frameworks
    .map((fw) => {
      const rate = rates[fw.id] ?? fw.postings / SNAPSHOT.postings
      return { ...fw, postings: Math.round(rate * role.postings), share: rate }
    })
    .filter((f) => f.postings > 0)
    .sort((a, b) => b.share - a.share)
}

/**
 * One role's demand, grouped by who issues the certification.
 *
 * This replaced a demand-against-difficulty scatter, which could only plot
 * certifications that have a roadmap level — so it silently dropped CISSP,
 * CISM, CISA, CRISC, ISO 27001 and SABSA, and drew an empty chart for the GRC
 * roles where those are the entire answer. Grouping by issuing body has no such
 * blind spot: every certification belongs to exactly one, scored or not.
 */
export function bodiesForRole(roleId: string) {
  const role = ROLE_BY_ID.get(roleId)
  if (!role) return []
  const groups = new Map<string, { vendor: string; mentions: number; certs: ReturnType<typeof forRole> }>()
  for (const row of forRole(roleId)) {
    const g = groups.get(row.cert.vendor) ?? { vendor: row.cert.vendor, mentions: 0, certs: [] }
    g.mentions += row.mentions
    g.certs.push(row)
    groups.set(row.cert.vendor, g)
  }
  return [...groups.values()]
    .map((g) => ({
      ...g,
      share: g.mentions / role.postings,
      /** How much of this body's pull in this role rests on a single credential. */
      topCertShare: g.certs[0].mentions / g.mentions,
      scored: g.certs.filter((c) => roadmapLevel(c.cert) !== null).length,
    }))
    .sort((a, b) => b.mentions - a.mentions)
}

/** Share of a role's total mentions held by its three largest issuing bodies. */
export function bodyConcentration(roleId: string): number {
  const bodies = bodiesForRole(roleId)
  const all = bodies.reduce((a, b) => a + b.mentions, 0)
  if (!all) return 0
  return bodies.slice(0, 3).reduce((a, b) => a + b.mentions, 0) / all
}

export const MAX_CELL = Math.max(...CERTS.flatMap((c) => Object.values(c.byRole)))

/**
 * Seven-step sequential crimson ramp, one hue, light to dark, matching the
 * site's primary colour. Step index 0 is "near zero" and recedes toward the
 * surface; dark mode is a separately chosen set of steps for the dark surface,
 * not an automatic flip. Steps 0-4 take ink A for their label, 5-6 take ink B;
 * both inks swap with the theme, so every cell label clears 4.5:1.
 */
export const HEAT_STEPS = 7
export function heatStep(v: number, max = MAX_CELL): number {
  if (v <= 0) return -1
  // Square-root scaling: without it the long tail of 4s and 8s is invisible
  // next to CISSP's 318 and the matrix reads as one hot corner.
  const t = Math.sqrt(v) / Math.sqrt(max)
  return Math.min(HEAT_STEPS - 1, Math.max(0, Math.round(t * (HEAT_STEPS - 1))))
}

export const FMT = {
  pct: (n: number) => `${Math.round(n * 100)}%`,
  pct1: (n: number) => `${(n * 100).toFixed(1)}%`,
  num: (n: number) => n.toLocaleString('en-AU'),
  change: (n: number) => `${n > 0 ? '+' : ''}${n}%`,
}
