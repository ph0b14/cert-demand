/**
 * Title -> role classifier for collected job postings.
 *
 * Kept as a standalone script and re-run over the whole dataset rather than
 * applied once at capture time, so improving a rule corrects every row already
 * collected instead of only future ones.
 *
 * Order is the whole design. Rules run top to bottom, first match wins, so the
 * specific titles must sit above the generic ones. "Cyber Security Analyst -
 * Vulnerability Management" is a vulnerability management job, not a SOC job;
 * "Senior Security Analyst - Offensive" is a pentester. Both were landing in
 * the SOC bucket because "security analyst" matched first.
 *
 *   node scripts/classify-roles.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs'

const re = (...parts) => new RegExp(parts.join('|'), 'i')

/** Not security-practitioner work, however often the ad says "security". */
export const EXCLUDE = re(
  'lecturer', 'course coordinator', 'teacher', 'trainer', 'tutor', 'student',
  'sales', 'account manager', 'business development', 'recruitment consultant',
  'talent acquisition', '^service delivery|service delivery (manager|lead|analyst)', 'help ?desk', 'service desk',
  'electronic security', 'security technician', 'security guard', 'patrol',
  'locksmith', 'cctv', 'linux sys ?admin', 'hardware system administrator',
  // Indeed's role searches drift much further than SEEK's: a "penetration
  // tester" query returns nursing, reception and firefighting once the
  // keyword appears anywhere in the body or the employer's boilerplate.
  'receptionist', 'nurse', 'midwife', 'clinician', 'psycholog', 'physiothera',
  'firefighter', 'paramedic', 'hr manager', 'human resources', 'payroll',
  'accountant', 'bookkeeper', 'marketing', 'social media', 'copywriter',
  'chef', 'barista', 'cleaner', 'driver', 'warehouse', 'retail assistant',
  // SEEK's deep pages drift into general IT, project delivery and defence
  // engineering, because "cyber security" appears somewhere in the ad body.
  'servicenow', 'technologyone', 'underwriter', 'it administrator',
  '^project manager', 'project manager -', 'program manager',
  'ict system administrator', 'networking technician', 'systems technician',
  'associate network engineer', 'verification & validation', 'combat systems',
  'human resources', 'defence engineering and technical',
  '^software engineer$', '^systems engineer$', 'technical support officer',
  // Vendor product support, not security practice: CrowdStrike's "Sr.
  // Technical Support Engineer" troubleshoots the product for customers.
  'technical support engineer',
  // Guard posts, but never the Chief Security Officer at the top of the field.
  // "Security Officer" alone is a guard. Prefixed, it is an information
  // security post: CISO, Information Security Officer, and Information
  // SYSTEM Security Officer, which the old lookbehinds missed because of
  // the word between.
  '(?<!chief )(?<!information )(?<!system )(?<!systems )(?<!cyber )(?<!it )(?<!ict )(?<!protective )security officer',
  'mobile patrol', 'close protection',
  // Multi-role adverts and open expressions of interest name no single job,
  // so they cannot honestly be counted as one posting.
  'consultants, project managers', 'engineering and technical professionals',
  'infrastructure, networks, cloud and security',
  // Protective-security clerical posts. ASIO advertises "Security
  // Administration Officers" who triage the public line, run key access and
  // co-ordinate VIP visits. The word "security" is literal, not technical.
  'security administration officer',
  // "Biosecurity Officer" (quarantine inspection at the border) matched a
  // title filter looking for the word "security". Likewise the physical
  // protective-intelligence trade, which is people-threat work, not cyber.
  'biosecurity', 'behavio(u)?ral threat', 'hse & security', 'hse and security',
  // APS Jobs drifts the same way the commercial boards do: a search for
  // "ICT security" returns submarine capability analysts and fisheries
  // observers, because the phrase appears once in a long agency preamble.
  'model.based systems engineering', 'transfer register', 'capability analyst',
  'fisheries', 'corporate reporting', 'service desk', 'applications support',
  'business support analyst', 'software and data engineer',
  'data governance lead', 'network and connectivity',
  'integrity transformation',
)

/**
 * Some adverts only reveal themselves in the body. "Embedded Security
 * Manager" reads like an information-security post; the text asks for a NSW
 * Security Licence and manages CCTV, alarms and guards.
 *
 * Deliberately two-sided: a strong physical-security signal only excludes an
 * advert when nothing technical appears anywhere in it. A government cyber
 * role that mentions the PSPF, or a SOC that watches physical access logs,
 * keeps its place.
 */
const PHYSICAL = re(
  // Anchored on word boundaries. An unanchored 'guarding' matched
  // "safeguarding" and threw out four Privacy Officer adverts.
  '\\bsecurity licence\\b', '\\bsecurity license\\b',
  '\\bguard force\\b', '\\bsecurity guards?\\b',
  '\\bclose personal protection\\b', '\\bcrowd control\\b',
  '\\balarm response\\b', '\\bmobile patrols?\\b', '\\bstatic guard',
  '\\bcontrol room\\b',
  // ASIS International credentials are the physical/corporate protective
  // security trade: CPP (Certified Protection Professional), PSP (Physical
  // Security Professional), PCI (Professional Certified Investigator - not
  // PCI DSS). A converged role naming them keeps its place, because the
  // technical half of the test still has to come back empty.
  // Must be ASIS International, the trade body - never the Australian
  // Secret Intelligence Service, which advertises technical officers and
  // writes its own name the same way.
  'ASIS\\s+(?:International|Certified|CPP|PSP|PCI)\\b',
  'Certified Protection Professional', 'Physical Security Professional',
)
const TECHNICAL = re(
  'cyber', 'information security', 'infosec', 'network security', 'firewall',
  // Not 'soc': a guarding company's physical control room is also a
  // "Security Operations Centre", and MSS Security's "SOC Operator" (CCTV,
  // alarms, a Victorian Security Licence) was passing on that word alone.
  'siem', 'endpoint', 'vulnerability', 'penetration test',
  'malware', 'phishing', 'encryption', 'iso 27001', 'essential eight',
  'essential 8', 'ism\\b', 'cloud security', 'identity and access',
  'incident response plan.{0,40}cyber', 'threat intelligence',
)

/**
 * "Intelligence Analyst" means cyber threat intelligence at ASD and something
 * else entirely at an environmental regulator. The title cannot tell them
 * apart, so the employer decides.
 */
const NON_CYBER_INTEL = re(
  'environmental protection', 'fisheries', 'marine park', 'border force',
  'quarantine',
)
export const nonCyberIntel = (r) =>
  /intelligence analyst/i.test(r.title ?? '') &&
  NON_CYBER_INTEL.test(r.employer ?? '') &&
  !/cyber|information security|threat actor|malware/i.test((r.sentences ?? []).join(' '))

/** True when an advert is physical/protective security despite its title. */
export const physicalOnly = (r) => {
  const body = (r.sentences ?? []).join(' ')
  return PHYSICAL.test(body) && !TECHNICAL.test(body) && !TECHNICAL.test(r.title ?? '')
}

export const RULES = [
  // --- Offensive, ahead of anything saying "analyst" or "engineer"
  [re('penetration test', 'pen test', 'pentest', 'offensive secur', 'ethical hack',
      'security analyst\\s*[-–|]\\s*offensive'), 'pentest-role'],
  [re('red team', 'adversary simulation', 'purple team'), 'redteam'],
  [re('application security', 'appsec', 'product security', 'secure code', 'bug bounty'), 'appsec-role'],

  // --- Defensive specialisms, ahead of the generic SOC catch
  // Threat hunting outranks the forensics rule, because a hunter advertised
  // inside a DFIR practice ("Threat Hunter - DFIR") is a hunter; the DFIR
  // half names the team, not the job.
  [re('threat hunt'), 'hunter'],
  [re('digital forensic', '\\bdfir\\b', 'forensic (analyst|investigator|officer)',
      'lead investigator', 'cyber.*investigator'), 'forensics'],
  [re('incident respon', 'incident manager', 'incident responder', 'cyber incident'), 'incident-response'],
  // "Intelligence Analyst" and "Investigations Analyst - Threats" are threat
  // intelligence jobs; without these they fell through to the generic analyst
  // rule and landed in the SOC bucket.
  [re('threat intel', 'cyber intelligence', '\\bcti\\b', 'intelligence analyst',
      'threat investigat', 'investigations analyst'), 'cti'],
  [re('threat hunt', 'threat responder', 'hunt and'), 'hunter'],
  [re('malware', 'reverse engineer'), 'malware-role'],
  [re('detection engineer', 'threat detection', 'detection (analyst|lead)', 'detection & response'), 'detection'],

  // --- Vulnerability management is its own AU job title, not a SOC duty
  [re('vulnerability (management|analyst|remediation|engineer)', 'cyber exposure', 'patching'), 'vuln-mgmt'],

  // --- Leadership, before "manager" or "lead" gets swallowed elsewhere
  // "Associate Director" is a Big 4 consulting grade, not a security leadership
  // title -- KPMG's "Associate Director - AI Security/Engineering" is a
  // practitioner job -- so it is excluded from the director pattern.
  [(t) =>
    !/associate director/i.test(t) &&
    /chief information security|\bciso\b|head of (cyber|information) security|information security manager|security manager\b|director.*security|manager digital technology/i.test(t),
   'leadership'],

  // AI security, ahead of architect: "Applied AI Architect, Cybersecurity" is
  // an AI security role that happens to be an architect job. Bare /AI/ is far
  // too greedy though -- it also claims "Data & AI Risk Lead" -- so require AI
  // next to security or cyber, and bail out on governance titles.
  [(t) =>
    !/\brisk\b|\bgrc\b|governance|compliance|audit/i.test(t) &&
    /\bAI\b[^,]{0,22}(security|cyber)|(security|cyber)[^,]{0,22}\bAI\b|artificial intelligence[^,]{0,22}(security|cyber)|\bAI\b\s*(architect|engineer)[,\s-]*(cyber|security)/i.test(t),
   'ai-role'],

  // --- OT before the platform rules. "Principal OT Cybersecurity
  // Infrastructure Engineer" is an OT job in a rail network, but the cloud rule
  // matches "security.*infrastructure" and claimed it.
  // Bails on governance titles for the same reason the AI rule does:
  // "GRC Analyst - AI & OT" is a GRC job that happens to cover OT.
  [(t) =>
    !/\brisk\b|\bgrc\b|governance|compliance|audit|assurance/i.test(t) &&
    /\bot\b|\bics\b|scada|operational technology|industrial/i.test(t),
   'ot-role'],

  // --- Platform
  [re('architect'), 'architect'],
  [re('identity', '\\biam\\b', 'access management', 'privileged access'), 'iam'],
  [re('devsecops', 'platform security', 'pipeline security'), 'devsecops'],
  [re('cloud', '\\baws\\b', 'azure', '\\bgcp\\b', 'kubernetes',
      'infrastructure (&|and) security', 'security.*infrastructure'), 'cloud-eng'],

  // --- Governance
  [re('\\birap\\b', 'assurance', 'assessor', 'compliance officer'), 'irap'],
  [re('privacy', 'freedom of information'), 'privacy'],
  [re('\\bgrc\\b', 'governance', 'compliance', 'audit'), 'grc-analyst'],
  [re('\\brisk\\b'), 'risk'],

  // AI security ahead of architect and detection: in "Applied AI Architect,
  // Cybersecurity" and "AI Intrusion Detection Engineer" the AI is the
  // specialism and the rest is the setting.
  [re('\\bai\\b', 'artificial intelligence', 'machine learning'), 'ai-role'],

  // --- Generic last
  [re('\\bsoc\\b', 'security operation', 'monitoring', 'defence analyst', 'defense analyst',
      'security analyst', 'cyber ?security analyst', 'cybersecurity analyst', 'analyst'), 'soc-role'],
  [re('consultant', 'advisor', 'advisory'), 'consultant'],
  [re('engineer', 'specialist', 'administrator', 'researcher', 'lead', 'manager', 'security'), 'sec-eng'],
]

// Titles that mislead. A handful of ads carry a generic title while the body
// names the team and the work plainly; a title rule broad enough to catch them
// would mis-sort many honest titles. Each entry cites the phrase in the ad that
// settles it, so the call can be re-checked against the posting.
const OVERRIDES = {
  // "Global Hunting, Oversight, and Strategic Triage (GHOST) team" — a hunting
  // team, though the title says only "Security Researcher".
  'li-4498167925': ['hunter', 'GHOST = Global Hunting, Oversight, and Strategic Triage'],
  'li-4498185041': ['hunter', 'GHOST = Global Hunting, Oversight, and Strategic Triage'],
  // "Threat emulation" is adversary simulation; the advert asks for OSCP,
  // OSEP, GPEN and CRTO. "Consultant" in the title matched first.
  'seek-96647631': ['redteam', 'threat emulation = adversary simulation; OSEP + CRTO'],
  // Not a system administrator: the advert is security policy, controls,
  // audit remediation and compliance.
  'seek-96645408': ['grc-analyst', 'security policy, controls, audit and compliance remediation'],
}

export function classify(title) {
  for (const [pat, role] of RULES) {
    const hit = typeof pat === 'function' ? pat(title) : pat.test(title)
    if (hit) return role
  }
  return 'sec-eng'
}

/*
 * Deduplication.
 *
 * One recruiter advertises the same DFIR role in four cities; the same job is
 * posted to SEEK and to LinkedIn. Counting each copy would inflate whatever
 * those adverts happen to ask for, so only the first is counted and the rest
 * carry `duplicateOf`.
 *
 * The key is employer + title, never posting id -- but the employer name is
 * written differently each time ("ABC" / "Australian Broadcasting Corporation
 * (ABC)", "Kmart" / "Kmart Australia Limited", "Accenture" / "CyberCX, Part of
 * Accenture"). Matching on the raw string missed thirteen real duplicates, so
 * the name is normalised and a short form that is contained in a longer one is
 * treated as the same advertiser.
 */
const LEGAL = /\b(pty|ltd|limited|inc|incorporated|llc|plc|group|holdings|australia|australian|au|services|technologies|technology)\b/g

function normEmployer(name) {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(LEGAL, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const normTitle = (t) =>
  (t || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()

function dedupe(rows) {
  // Longest normalised employer names first, so "australian broadcasting
  // corporation abc" is the canonical form and bare "abc" folds into it.
  const names = [...new Set(rows.map((r) => normEmployer(r.employer)))].filter(Boolean)
  names.sort((a, b) => b.length - a.length)
  const canonical = new Map()
  for (const n of names) {
    const host = names.find(
      (m) => m.length > n.length && (m.startsWith(n + ' ') || m.endsWith(' ' + n) || m.includes(' ' + n + ' ')),
    )
    canonical.set(n, host || n)
  }

  const seen = new Map()
  let n = 0
  for (const r of rows) {
    delete r.duplicateOf
    if (r.excluded) continue
    const key = (canonical.get(normEmployer(r.employer)) || '') + '||' + normTitle(r.title)
    if (seen.has(key)) {
      r.duplicateOf = seen.get(key)
      n++
    } else {
      seen.set(key, r.id)
    }
  }
  return n
}

if ((process.argv[1] ?? '').endsWith('classify-roles.mjs')) {
  const f = 'data/demand/au/postings.json'
  const rows = JSON.parse(readFileSync(f, 'utf8'))
  const moved = []
  const dropped = []
  const kept = []
  for (const r of rows) {
    if (EXCLUDE.test(r.title) || physicalOnly(r) || nonCyberIntel(r)) {
      // Flag, never delete: a too-greedy pattern used to destroy rows that
      // could only be recovered by re-visiting the advert.
      if (!r.excluded) dropped.push(r.title)
      r.excluded = true
      kept.push(r)
      continue
    }
    delete r.excluded
    const override = OVERRIDES[r.id]
    const next = override ? override[0] : classify(r.title)
    if (next !== r.role) {
      const why = override ? `  [${override[1]}]` : ''
      moved.push(`${r.role} -> ${next}`.padEnd(32) + r.title.slice(0, 52) + why)
    }
    r.role = next
    kept.push(r)
  }
  const dupes = dedupe(kept)
  writeFileSync(f, JSON.stringify(kept, null, 2) + '\n')
  const counted = kept.filter((r) => !r.excluded && !r.duplicateOf).length
  console.log(
    `${moved.length} reclassified, ${dropped.length} newly excluded, ` +
      `${dupes} duplicates, ${counted} counted of ${kept.length}\n`,
  )
  for (const m of moved) console.log('  ' + m)
  if (dropped.length) console.log('\ndropped: ' + dropped.join('; '))
}
