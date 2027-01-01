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
import { readFileSync } from 'node:fs'
import { load, save } from './postings.mjs'

const re = (...parts) => new RegExp(parts.join('|'), 'i')

/** Not security-practitioner work, however often the ad says "security". */
export const EXCLUDE = re(
  // Guarding, sites and vehicles. Roads authorities run "incident response
  // crews" with tow trucks; schools and campuses have alarm advisers.
  'school security advis', 'unit security officer', 'campus security', 'aviation security',
  '^(\\d )?physical security', 'security equipment', 'security shift manager', 'events security',
  'security vetting', 'security & surveillance', 'medical & security assist',
  'incident response.{0,16}crew', 'account executive', 'bids & proposals', 'marketplace lead',
  'lecturer', 'course coordinator', 'teacher', 'trainer', 'tutor', 'student',
  // Vietnamese: sales and presales ("kinh doanh", "tư vấn giải pháp", "tư vấn
  // kỹ thuật"), lecturers, and guards ("bảo vệ", "bảo an", and "nhân viên an
  // ninh" unless it goes on to say network or information security).
  'kinh doanh', 'tư vấn giải pháp', 'tư vấn kỹ thuật', 'giảng viên', 'bảo vệ', 'bảo an',
  'nhân viên an ninh(?! mạng| thông tin| bảo mật)',
  // French (Canada): guards, sales and trainers.
  'agente? de sécurité', 'gardien', 'représentant', 'ventes', 'formateur', 'enseignant',
  'sales', 'pre[- ]?sale', 'account manager', 'business development', 'recruitment consultant',
  'talent acquisition', '^service delivery|service delivery (manager|lead|analyst)', 'help ?desk', 'service desk',
  'electronic security', 'security technician', 'security guard', 'patrol',
  'locksmith', 'cctv', 'linux sys ?admin', 'hardware system administrator',
  // Indeed's role searches drift much further than SEEK's: a "penetration
  // tester" query returns nursing, reception and firefighting once the
  // keyword appears anywhere in the body or the employer's boilerplate.
  'receptionist', 'nurse', 'midwife', 'clinician', 'psycholog', 'physiothera',
  'firefighter', 'paramedic', 'hr manager', 'human resources', 'payroll',
  'accountant', 'bookkeeper', 'marketing', 'social media', 'copywriter',
  // A cook, not the French "chef d'équipe" (team lead) or "chef de la sécurité".
  "\\bchef\\b(?! d[e'’])", 'barista', 'cleaner', 'driver', 'warehouse', 'retail assistant',
  // SEEK's deep pages drift into general IT, project delivery and defence
  // engineering, because "cyber security" appears somewhere in the ad body.
  'servicenow', 'technologyone', 'underwriter', 'it administrator',
  '^project manager', 'project manager -', 'program manager',
  'ict system administrator', 'networking technician', 'systems technician',
  'associate network engineer', 'verification & validation', 'combat systems',
  'human resources', 'defence engineering and technical',
  '^software engineer$', '^systems engineer$', 'technical support officer',
  // Lawyers. "Privacy Counsel" and "Avocat·e en cybersécurité" advise on the
  // law; a privacy officer or analyst, who runs the programme, is still counted.
  '\\bcounsel\\b', 'lawyer', '\\bavocat', 'solicitor', 'paralegal',
  // Product management: decides what a security product should do and sells
  // the roadmap. Seventeen were dropped by hand before this was a rule.
  'product manager', 'product owner', 'chef de produit',
  // Vendor product support, not security practice: CrowdStrike's "Sr.
  // Technical Support Engineer" troubleshoots the product for customers.
  'technical support engineer',
  // Guard posts, but never the Chief Security Officer at the top of the field.
  // "Security Officer" alone is a guard. Prefixed, it is an information
  // security post: CISO, Information Security Officer, and Information
  // SYSTEM Security Officer, which the old lookbehinds missed because of
  // the word between.
  '(?<!chief )(?<!information )(?<!technology )(?<!system )(?<!systems )(?<!cyber )(?<!cyber)(?<!it )(?<!ict )(?<!protective )security officer',
  'mobile patrol', 'close protection',
  // Guarding and site security as Canadian boards title it: Allied Universal's
  // guards are "Security Professionals", a hotel advertises "Security (919
  // Douglas Street)", and integrators hire "Security Systems Designers" for
  // cameras and door hardware.
  'front desk', 'security site (?:manager|supervisor|lead)', 'site supervisor',
  '^security professional', 'security service manager', 'security systems design',
  'security field manager', 'security dispatch', '^security \\(',
  // Multi-role adverts and open expressions of interest name no single job,
  // so they cannot honestly be counted as one posting.
  'consultants, project managers', 'engineering and technical professionals',
  'infrastructure, networks, cloud and security',
  // Protective-security clerical posts. ASIO advertises "Security
  // Administration Officers" who triage the public line, run key access and
  // co-ordinate VIP visits. The word "security" is literal, not technical.
  'security administration officer',
  // Physical/corporate protective security, by title. Thai adverts carry a
  // lot of this: loss prevention, facilities security and site supervision
  // sit under the same "security" keyword as the technical roles.
  // Not "Security Engineer – Data Loss Prevention": DLP is a security control.
  '(?<!data )loss prevention', 'facilities security', 'security supervisor',
  // "Assurance" alone is not security: quality, credit and supplier
  // assurance all use the word and none of them is this field.
  'quality assurance', 'credit & assurance', 'credit and assurance',
  'supplier assurance', 'clinical assurance',
  // Financial-crime compliance is a different profession from information
  // security, however often the two sit in the same risk division.
  'aml/cft', 'anti-money laundering', 'money laundering',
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
  // Thai adverts list the ASIS credentials without naming ASIS: "PSP, CPP,
  // or OEM system certifications". Require the pair, so a stray three-letter
  // acronym on its own cannot trip this.
  '\\bPSP\\b[^.]{0,40}\\bCPP\\b|\\bCPP\\b[^.]{0,40}\\bPSP\\b',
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
  [re('penetration test', 'penetration (and|&|/) ?vulnerab', 'penetration & vulnerab', 'pen test', 'pentest', 'offensive secur', 'offensive engineer', 'ethical hack',
      'security analyst\\s*[-–|]\\s*offensive', 'kiểm thử xâm nhập', 'kiểm thử (an toàn|bảo mật)', 'đánh giá,? kiểm thử an toàn', "tests? d.intrusion"), 'pentest-role'],
  [re('red team', 'adversary simulation', 'purple team'), 'redteam'],
  [re('application security', 'appsec', 'product security', 'secure code', 'bug bounty'), 'appsec-role'],

  // --- Defensive specialisms, ahead of the generic SOC catch
  // Threat hunting outranks the forensics rule, because a hunter advertised
  // inside a DFIR practice ("Threat Hunter - DFIR") is a hunter; the DFIR
  // half names the team, not the job.
  [re('threat hunt'), 'hunter'],
  [re('digital forensic', '\\bdfir\\b', 'forensic (analyst|investigator|officer)',
      'lead investigator', 'cyber.*investigator'), 'forensics'],
  [re('incident respon', 'incident manager', 'incident commander', 'incident responder', 'cyber incident', 'xử lý sự cố', 'ứng cứu sự cố', 'réponse aux incidents', 'gestion des incidents'), 'incident-response'],
  [re('threat detection engineer'), 'detection'],
  [re('vulnerability assess'), 'vuln-mgmt'],
  // "Intelligence Analyst" and "Investigations Analyst - Threats" are threat
  // intelligence jobs; without these they fell through to the generic analyst
  // rule and landed in the SOC bucket.
  [re('threat intel', 'cyber intelligence', '\\bcti\\b', 'intelligence analyst',
      'threat investigat', 'investigations analyst'), 'cti'],
  [re('threat hunt', 'threat responder', 'hunt and'), 'hunter'],
  [re('malware', 'reverse engineer'), 'malware-role'],
  [re('detection engineer', 'threat detection', 'detection (analyst|lead)', 'detection (and|&) response'), 'detection'],

  // --- Vulnerability management is its own AU job title, not a SOC duty
  [re('vulnerability (management|analyst|remediation|engineer)', '(cyber )?exposure (management|specialist)', 'cyber exposure', 'patching'), 'vuln-mgmt'],

  // --- Leadership, before "manager" or "lead" gets swallowed elsewhere
  // "Associate Director" is a Big 4 consulting grade, not a security leadership
  // title -- KPMG's "Associate Director - AI Security/Engineering" is a
  // practitioner job -- so it is excluded from the director pattern.
  [(t) =>
    !/associate director/i.test(t) &&
    /chief information security|\bciso\b|chief security officer|head of ((cyber|information|it) ?)?security|information security manager|security manager\b|\bdirector\b.*security|manager digital technology|(?:trưởng (?:trung tâm|phòng|bộ phận|ban|khối)|giám đốc)[^,]{0,40}(?:an ninh|an toàn thông tin|bảo mật|attt)|(?:directeur|directrice|chef|vice-président)[^,]{0,40}(?:sécurité|cybersécurité)/i.test(t),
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
  [re('architect', 'kiến trúc'), 'architect'],
  [re('identity', '\\biam\\b', 'entra id', 'access management', 'privileged access', 'gestion des identités', 'identités et (des )?accès'), 'iam'],
  // "Workday Security Analyst" configures who may see and do what in the HR
  // system: access management, not monitoring.
  [re('workday', 'sailpoint', 'cyberark', 'forgerock', 'saviynt', '\\bokta\\b', 'beyondtrust', '\\bpam\\b'), 'iam'],
  [re('devsecops', 'platform security', 'pipeline security'), 'devsecops'],
  [re('cloud', '\\baws\\b', 'azure', '\\bgcp\\b', 'kubernetes',
      'infrastructure (&|and) security', 'security.*infrastructure'), 'cloud-eng'],

  // --- Governance
  /*
   * IRAP is a named Australian scheme, so the rule must name it. The earlier
   * pattern also took "assurance", "assessor" and "compliance officer", which
   * correlate with IRAP work in Australia and mean nothing of the sort
   * elsewhere: it filed 12 Thai AML/CFT compliance officers as IRAP
   * assessors, and only 7 of 34 Australian rows in the bucket actually named
   * the scheme. Generic assurance work falls through to GRC below.
   */
  [re('\\birap\\b', 'information security registered assessor'), 'irap'],
  [re('privacy', 'freedom of information', 'data protection', 'dữ liệu cá nhân', 'bảo vệ dữ liệu', 'vie privée', 'renseignements personnels', 'protection des données'), 'privacy'],
  [re('\\b(it)?grc\\b', 'governance', 'compliance', 'audit', 'tuân thủ', 'kiểm toán', 'gouvernance', 'conformité', 'vérificat'), 'grc-analyst'],
  [re('\\brisk(\\b|_)', 'rủi ro', 'risques?\\b'), 'risk'],

  // AI security ahead of architect and detection: in "Applied AI Architect,
  // Cybersecurity" and "AI Intrusion Detection Engineer" the AI is the
  // specialism and the rest is the setting.
  [re('\\bai\\b', 'artificial intelligence', 'machine learning'), 'ai-role'],

  // --- Generic last
  [re('\\bsoc\\b', 'security operation', 'monitoring', 'defence analyst', 'defense analyst',
      'security analyst', 'cyber ?security analyst', 'cybersecurity analyst', 'analyst', 'security analysis',
      'นักวิเคราะห์.{0,4}ความ(มั่นคง)?ปลอดภัย',
      'giám sát an (toàn|ninh)', 'phân tích an ninh', 'phân tích bảo mật', 'điều hành an ninh'), 'soc-role'],
  [re('consultant', 'advisor', 'advisory', 'tư vấn', 'conseill(er|ère)'), 'consultant'],
  [re('engineer', 'specialist', 'administrator', 'researcher', 'lead', 'manager', 'security',
      'bảo mật', 'an ninh', 'an toàn thông tin', '\\battt\\b', 'kỹ sư', 'chuyên viên', 'chuyên gia',
      'sécurité', 'ingénieur', 'spécialiste', 'administrateur'), 'sec-eng'],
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
  // SIEM and SOAR automation; threat intelligence is one of its feeds.
  'jora-65586cc077b301591b25a95817aa1aad': ['sec-eng', 'SIEM and SOAR automation engineering'],
  // PCI DSS assessment work; the title never says security.
  'careers-alphasec-associate-qsa': ['grc-analyst', 'QSA = PCI DSS assessor'],
  // "AWS Security" is the team; the job is governance, risk and compliance.
  'careers-amazon-10602560': ['grc-analyst', 'GRC specialist in AWS Security'],
  // Thai titles: "IT and third-party risk officer", and a PDPA officer.
  'jobtopgun-j352-176': ['risk', 'IT and third-party risk officer'],
  'jobtopgun-j3482-309': ['privacy', 'PDPA policy, consent and impact assessments'],
  // Bank of Thailand: supervises and audits banks' IT and cyber risk.
  'indeed-786a2e0b70231d25': ['risk', 'IT and cyber risk supervision'],
  'indeed-057b573bec6d8553': ['risk', 'IT and cyber risk supervision'],
  // Runs the MDR analyst shifts.
  'careers-sophos-4b3d24e7-9eac-46b3-8c45-47e4aa3648a7': ['soc-role', 'MDR operations manager'],
  // CIAM is customer identity and access management; the title has no word the rules know.
  'seek-96658298': ['iam', 'CIAM = customer identity and access management (PingFederate)'],
  // Kernellix's ASVA team: "Adversary Simulation and Vulnerability Assessment".
  'careers-kernellix-security-analyst': ['pentest-role', 'ASVA = adversary simulation and vulnerability assessment'],
  // "Lead and execute end-to-end vulnerability assessments and penetration tests (VAPT)".
  'careers-ritz-senior-cyber-security-specialist': ['pentest-role', 'leads vulnerability assessments and penetration tests'],
}

/*
 * A title has to name the field before it counts. Every rule above answers
 * "which security role is this?", and the generic ones ("analyst", "audit",
 * "risk", "cloud", "engineer") answer it for any job at all. With no gate the
 * unmatched fell through to sec-eng, and a wide Thai sweep filed graphic
 * designers and credit card underwriters as security engineers.
 */
const FIELD = re(
  'cyber', 'secur', 'secops', 'infosec', '\\bc?soc\\b', 'siem', 'threat', 'vulnerab',
  'pen(etration)?[ -]?test', 'red team', 'blue team', 'purple team', 'offensive', 'ethical hack',
  'forensic', '\\bdfir\\b', 'malware', 'reverse engineer', 'incident respon', 'detection engineer',
  'detection (and|&) response', '\\bmdr\\b', 'falcon complete', '\\bapp ?sec', '\\bitgrc\\b', 'zero trust', 'entra id',
  '\\biam\\b', 'identity', 'privileged access', '\\bgrc\\b', '\\birap\\b',
  'privacy', 'pdpa', 'data protection', '\\bdpo\\b', 'technology risk', 'tech risk',
  // "Vice President CISO" and "Senior PKI / PQC Engineer" name the field by its initials.
  '\\bciso\\b', '\\bpki\\b',
  // An identity product in the title names the field: "SailPoint Administrator", "CyberArk Engineer".
  'sailpoint', 'cyberark', 'forgerock',
  // A security control or product in the title names the field too: "SIEM & EDR
  // Engineer", "Firewall Engineer", "Senior Netskope Engineer", "XSOAR Specialist".
  '\\bedr\\b', '\\bxdr\\b', '\\bx?soar\\b', 'fortisoar', 'firewall', '\\bwaf\\b', '\\bdlp\\b', '\\bpam\\b',
  'netskope', 'zscaler', 'qradar', 'crowdstrike', 'fortinet', 'fortigate', 'palo alto', 'check ?point',
  // MSS and MSSP: managed security services.
  '\\bmssp?\\b',
  'saviynt', '\\bokta\\b', 'beyondtrust', 'proofpoint', 'forcepoint', 'imperva', 'tenable', 'qualys', 'encryption', '\\bhsm\\b',
  '\\b(it|is|ict|information (systems?|technology)|technology)\\b.{0,12}(audit|risk|governance|compliance)',
  '(audit|risk|governance|compliance).{0,20}\\b(it|ict|technology|information)\\b',
  'ไซเบอร์', 'ความมั่นคงปลอดภัย', 'ความปลอดภัย(ของ)?(ข้อมูล|สารสนเทศ|ระบบ)',
  // Vietnamese: "bảo mật" (security), "an ninh mạng" (cyber security), "an
  // toàn thông tin" and its short form ATTT (information security).
  'bảo mật', 'an ninh mạng', 'an ninh thông tin', 'an toàn thông tin', 'an toàn bảo mật', 'an ninh bảo mật',
  '\\battt\\b', 'kiểm thử xâm nhập', 'mã độc', 'sự cố an (ninh|toàn)',
  // French (Canada): "sécurité" and its compounds; "cybersécurité" already matches "cyber".
  'sécurité', "tests? d.intrusion", 'gestion des identités', 'renseignements personnels', 'vie privée',
  '(risques?|vérification|gouvernance|conformité).{0,24}\\b(ti|technologi\\w+|informatique)\\b',
)
const REVIEWED = JSON.parse(
  readFileSync(new URL('../data/demand/reviewed.json', import.meta.url), 'utf8'),
).decisions

/*
 * "Cyber Security Project Manager" passed while "Project Manager - Cyber
 * Security Program" did not: the same job with the words the other way round.
 * Either order counts when the title names cyber or information security.
 */
const CYBER_DELIVERY = /^(?=.*\b(?:project|program(?:me)?) manager)(?=.*(?:cyber|information security|aws (?:infrastructure )?security))/i

/** Why a row does not count, or null when it does. A read advert beats every pattern. */
export function rejectReason(r) {
  const read = REVIEWED[r.id]
  if (read) return read.keep ? null : `read: ${read.why}`
  if (EXCLUDE.test(r.title) && !CYBER_DELIVERY.test(r.title)) return 'title is not security practice'
  if (physicalOnly(r)) return 'physical security'
  if (nonCyberIntel(r)) return 'non-cyber intelligence'
  // "Database Administrator (AU Citizen with Security Clearance)" names a
  // clearance, not a field: the clearance words are set aside before the test.
  if (!OVERRIDES[r.id] && !FIELD.test(r.title.replace(/security[- ]clear\w*|secret clearance/gi, ' '))) return 'title names no security field'
  return null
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
    // Any script, not just Latin: stripping Thai left every Thai-named company
    // as the same empty string, so unrelated employers were merged.
    .replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ')
    .replace(/บริษัท|จำกัด|มหาชน/g, ' ')
    .replace(LEGAL, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const normTitle = (t) =>
  (t || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()

/*
 * The same advert under two company names ("Com7" / "คอมเซเว่น") defeats the
 * employer key, so also compare the text: same title once bracketed notes are
 * dropped, and at least half the stored sentences shared. The title must still
 * agree, because "Security Engineer" and "Senior Security Engineer" at one
 * company can share nearly all their wording and are two jobs.
 */
const bareTitle = (t) => normTitle((t || '').replace(/\([^)]*\)/g, ' '))
const lines = (r) => new Set((r.sentences ?? []).map((s) => normTitle(s).slice(0, 80)).filter((s) => s.length > 20))
// Pairs read side by side and judged one job, where neither check above can
// tell: "Thai Oil"/"Thaioil", or a posting reworded for a second board.
const SAME = JSON.parse(
  readFileSync(new URL('../data/demand/reviewed.json', import.meta.url), 'utf8'),
).sameJob ?? {}
function sameText(a, b) {
  const [x, y] = [lines(a), lines(b)]
  const small = Math.min(x.size, y.size)
  return small >= 3 && [...x].filter((s) => y.has(s)).length / small >= 0.5
}

/*
 * One job is counted once, from whichever copy was read first. That copy is
 * sometimes the poorer one: a board that cuts the text short, or an early read
 * that dropped a bullet. When another copy of the same advert names a
 * certification the counted copy lacks, it is carried across and `certsFrom`
 * says which copy it was read in. Copies whose text differs are left alone:
 * an agency can run two different jobs under one title.
 */
function sameAdvert(kept, copy) {
  if (sameText(kept, copy)) return true
  const [a, b] = [kept.bodyChars || 0, copy.bodyChars || 0]
  return a < 800 || Math.abs(a - b) / Math.max(a, b) <= 0.08
}

function carryCerts(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]))
  for (const r of rows) {
    if (!r.certsFrom) continue
    r.certs = r.certs.filter((c) => !(c in r.certsFrom))
    delete r.certsFrom
  }
  let n = 0
  for (const copy of rows) {
    const kept = !copy.excluded && byId.get(copy.duplicateOf)
    if (!kept || kept.excluded || !sameAdvert(kept, copy)) continue
    // Only what the copy itself says, never what was carried into it.
    for (const c of copy.certs) {
      if (kept.certs.includes(c)) continue
      kept.certs = [...kept.certs, c]
      kept.certsFrom = { ...kept.certsFrom, [c]: copy.id }
      n++
    }
  }
  return n
}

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
  const byTitle = new Map()
  let n = 0
  for (const r of rows) {
    delete r.duplicateOf
    if (r.excluded) continue
    const key = (canonical.get(normEmployer(r.employer)) || '') + '||' + normTitle(r.title)
    const bare = bareTitle(r.title)
    const twin = SAME[r.id] ?? seen.get(key) ?? (byTitle.get(bare) ?? []).find((o) => sameText(o, r))?.id
    if (twin) {
      r.duplicateOf = twin
      n++
    } else {
      seen.set(key, r.id)
      byTitle.set(bare, [...(byTitle.get(bare) ?? []), r])
    }
  }
  return n
}

if ((process.argv[1] ?? '').endsWith('classify-roles.mjs')) {
  // Which country file to classify. The rules themselves are not
  // country-specific — a SOC analyst is a SOC analyst — so the same pass runs
  // over each dataset rather than being forked per market.
  const country = process.argv[2] ?? 'au'
  const rows = load(country)
  const moved = []
  const dropped = []
  const kept = []
  // Dropping one copy of an advert must drop them all, or the copy that was a
  // duplicate a moment ago becomes the one that counts.
  const readOut = rows.filter((r) => REVIEWED[r.id]?.keep === false)
  const twinOut = (r) =>
    !REVIEWED[r.id] && readOut.find((o) => bareTitle(o.title) === bareTitle(r.title) && sameText(o, r))
  for (const r of rows) {
    const copy = twinOut(r)
    const why = rejectReason(r) ?? (copy ? `copy of ${copy.id}, read: ${REVIEWED[copy.id].why}` : null)
    if (why) {
      // Flag, never delete: a too-greedy pattern used to destroy rows that
      // could only be recovered by re-visiting the advert.
      if (!r.excluded) dropped.push(r.title)
      r.excluded = true
      r.excludedWhy = why
      kept.push(r)
      continue
    }
    delete r.excluded
    delete r.excludedWhy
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
  const carried = carryCerts(kept)
  save(country, kept)
  const counted = kept.filter((r) => !r.excluded && !r.duplicateOf).length
  console.log(
    `${moved.length} reclassified, ${dropped.length} newly excluded, ` +
      `${dupes} duplicates, ${counted} counted of ${kept.length}, ` +
      `${carried} certifications carried from a fuller copy\n`,
  )
  for (const m of moved) console.log('  ' + m)
  if (dropped.length) console.log('\ndropped: ' + dropped.join('; '))
}
