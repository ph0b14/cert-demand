#!/usr/bin/env node
/*
 * Turn captured sentences into a posting row. Runs offline, so it can be
 * re-run over everything already collected whenever the dictionary improves —
 * no second visit to the job board.
 *
 * Two passes over each advert's stored sentences:
 *
 *   1. Dictionary pass. Every pattern in data/demand/patterns.json, plus the
 *      clearance, residency and framework lists.
 *
 *   2. Open pass. Anything acronym-shaped sitting in a sentence that talks
 *      about certifications, minus what pass 1 already claimed, minus a
 *      stop-list of things that look like certifications and are not. These
 *      land in `unknownCerts` rather than being thrown away, which is the
 *      whole point: a certification nobody has listed yet still leaves a
 *      trace, and `npm run demand:unknown` ranks what to add next.
 *
 * Usage
 *   node scripts/demand-extract.mjs <captured>.json   merge into the country file
 *   node scripts/demand-extract.mjs --rescan au       re-derive every row in place
 */
import { readFileSync } from 'node:fs'
import { load, save } from './postings.mjs'
import { classify } from './classify-roles.mjs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const DICT = read(join(ROOT, 'data/demand/patterns.json'))

/*
 * Acronyms that turn up beside the word "certification" and are not one:
 * tooling, frameworks, job titles, degrees, legislation, states. Everything
 * here was seen in a real advert — add to it rather than widening the stop
 * rules, so each exclusion stays attributable.
 */
const NOT_A_CERT = new Set(
  `SIEM SOAR EDR XDR NDR DLP IAM PAM MFA SSO VPN WAF IDS IPS SOC NOC CSIRT CERT
   AWS GCP API APIS SQL CSS HTML HTTP HTTPS DNS TCP UDP SSH TLS SSL PKI VPC IaC
   CI CD CICD SDLC DEVOPS AGILE SCRUM KANBAN ITIL PMO KPI KPIS SLA SLAS OKR ROI
   ATTCK MITRE NIST ISO IEC PCI DSS GDPR HIPAA SOX APRA CPS ISM PSPF SOCI DISP
   NV NV1 NV2 PV TSPV AGSVA ADF DEFENCE ASD ACSC ASIO AFP
   NSW VIC QLD WA SA TAS NT ACT APAC EMEA ANZ AU AUS UK USA
   IT ICT HR CEO CTO CIO CISO COO CFO GM EA PA VP SVP EVP AVP
   PHD MBA BSC MSC BA MA TAFE ATAR
   AI ML LLM GENAI NLP RPA SAAS PAAS IAAS XLS PDF CSV JSON XML YAML
   EOI FAQ ETC EG IE NA TBC TBA ASAP FIFO WFH PTO EAP
   M365 O365 AD ADFS LDAP SCCM MDM MAM VDI RDP SMB NTFS
   PYTHON BASH POWERSHELL GOLANG JAVA JS TS SQLI XSS CSRF RCE
   CVE CVSS CWE OWASP MITREATTCK TTP TTPS IOC IOCS IOA
   EST AEST AEDT GMT UTC
   SEEK LINKEDIN ISACA ISC2 COMPTIA GIAC OFFSEC SANS PECB IAPP
   RMF ENMP MOU MOA SOW RFT RFP EOI KPI
   MUST ONLY NOT AND THE YOU WHO ALL NEW FULL PART TIME WORK ROLE TEAM
   WORK180 DFIR SSP SRMP IRP CMP BIL DSPF ITAR ATT CBD SAML OIDC OAUTH
   IBM GRC MSP MSSP GBV AXIOM SME DCE CMS HCF PCDCC VICSES MSIC REST
   ATO CQL FY27 FY26 FY25 NVIDIA RCH SCIM MCP SPIFFE SPIRE ELK PRM
   RIW ETCS MPMS CSIRO LGBTQIA FIS CTF SOAR EDR NDR SASE SSE ZTNA
   III SAI IAF PIM ADCS SAN TQM ASIS HPE ACNA JATTS SAP CSAA CIRP SSP
   ASC NCS FOI SAR SATCOM ACS GAPS MTC IDAM XSIAM ACL PMI DHCP SDWAN
   SSPA MFA EPP DLP CASB SWG NGFW IPSEC BGP OSPF VLAN WAN LAN
   ISSO ICTSB EXPERIENCE VCM BHP OAIC MIM URS CDN NPP ICA GS007 CAP
   ESSENTIAL8 E8 SOCI SONS DISP HCF PCDCC NZISM GITC
   PCI PCIDSS ISA IEC CORIE COBIT CMMC SCADA DCS PLC HMI RTU ICS OT
   OSINT STIX TAXII YARA SIGMA JIRA SNOW ITSM CMDB SOE MOE VDI
   AUSTRALIAN AUSTRALIA CITIZENS CITIZEN RESIDENT PERMANENT CLEARANCE
   ESSENTIAL DESIRABLE REQUIRED PREFERRED ABOUT APPLY NOW JOIN WHY HOW
   SECURITY CYBER INFORMATION TECHNOLOGY ANALYST ENGINEER MANAGER LEAD WTC ISMS SIEMS EDRS ISO27001 NIST800 CSF ACSC E8
   PTY LTD INC LLC ABN ACN GST NFP NDIS APS EL1 EL2 APS6 ASD DFAT
   OSINT TTX BCP DRP RTO RPO SOE MOE ITSM CMDB ITIL4
   USD AUD NZD GBP EUR
   UOB HSM KQL APT CLI SSDLC DPO MAS TRM NAT JWT JWS KMS JIT ABAC RADIUS GCC
   IDPS HAVE FOLLOWING QUALITIES DHL SWDA VAPT PRD DTC OTP SMS IMS UNIX AIX AIG
   CCTV SAST DAST DTLS ESCI VBA CLM EKMS PKCS PAC PROFESSIONAL CAPABILITIES FTK
   TSK SIFT ANJP IDA PQC HDB CSA MHA SPF GPA NITEC WSQ ISCA TAPA RBA DCAM OSSTMM
   CTM DPTM SGD IM8 CCOP MTCS CII GOVTECH HTX DSTA MINDEF IMDA MOM CPF OCBC DBS
   EASM IGA JML RAG SOA ITDR INCOSE EKS BRG SRE XSOAR MDR ISO27000 SOC2 NITES TIC
   OTCCF MSS DDOS DPIA LTA MRT MSA NSA DHS CAE STEM ETS JOS CBEST APP DSPM FPSO
   FLNG ICSS ABB KRI OSI NET NUMEN LABS CDI TISAX NIS2 OSPAR GIC PDSA HITRUST CIF
   LPT GAIC IRM DAM FIM RBAC PIA DAMA CDE`
    .split(/\s+/)
    .filter(Boolean),
)

const CRED_CONTEXT =
  /certif|credential|qualificat|accredit|endorse|desirable|preferred|advantageous|highly regarded|well regarded|hold(?:s|ing)?\b|studying towards|working towards/i

/**
 * A match that is glued to an accented letter is the inside of a longer word.
 *
 * JavaScript's `\b` only knows ASCII letters, so it sees a word boundary
 * between "é" and "g": French "régime" (a pension plan) was read as GIME, on
 * sixteen Canadian adverts. Only non-ASCII neighbours are refused, so every
 * pattern behaves exactly as before on unaccented text.
 */
const ACCENTED = /[^\x00-\x7F]/
// Latin letters only: Thai has no spaces, so "มีCISSP" must still count.
const LETTER = /\p{Script=Latin}/u
const glued = (ch, edge) => !!ch && ACCENTED.test(ch) && LETTER.test(ch) && LETTER.test(edge)
const standsAlone = (s, re) => {
  if (!re.test(s)) return false
  if (!ACCENTED.test(s)) return true
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
  for (const m of s.matchAll(g)) {
    if (!m[0]) continue
    const end = m.index + m[0].length
    if (glued(s[m.index - 1], m[0][0]) || glued(s[end], m[0][m[0].length - 1])) continue
    return true
  }
  return false
}

const compiled = DICT.certifications.map((c) => ({
  ...c,
  re: new RegExp(c.pattern, 'i'),
  // `requires`: the sentence must ALSO match this, or the hit does not count.
  needs: c.requires ? new RegExp(c.requires, 'i') : null,
  // `cased`: the sentence must ALSO match this with its capitals as written.
  // French "sans" (without) is not SANS, and "Cape Town" is not CAPE.
  cased: c.cased ? new RegExp(c.cased) : null,
}))
const lists = Object.fromEntries(
  ['clearance', 'residency', 'frameworks'].map((k) => [
    k,
    // `title`: a rule may also be met by the advert's title alone. In the
    // United Arab Emirates a role kept for nationals says so there:
    // "SOC Analyst (UAE National)", "Network Security Engineer (UAEN only)".
    (DICT[k] ?? []).map((x) => ({ ...x, re: new RegExp(x.pattern, 'i'), titleRe: x.title ? new RegExp(x.title, 'i') : null })),
  ]),
)
const genericRe = new RegExp(DICT.genericCert.pattern, 'i')

/*
 * Pay stated in an advert's own text, for countries whose boards print no pay
 * line. A country opts in with `pay.inText`, the marks of its currency
 * ("AED|Dhs?\\.?|dirhams?"). Only the figure and its currency are kept,
 * not the sentence: "AED 18000- 19000 per month", "13-15K AED". A company's
 * size ("valued at over AED 284 billion") is not pay.
 */
const PAY_TEXT = Object.fromEntries(
  JSON.parse(readFileSync(new URL('../data/demand/roles.json', import.meta.url), 'utf8'))
    .countries.filter((c) => c.pay?.inText)
    .map((c) => {
      const cur = `(?:${c.pay.inText})`
      const n = '\\d[\\d,.]*\\s*k?'
      const range = `${n}(?:\\s*(?:-|–|to)\\s*(?:${cur}\\s*)?${n})?`
      const per = '(?:\\s*(?:(?:per|a|/)\\s*(?:month|annum|year)|monthly|p\\.?m\\.?|p\\.?a\\.?)\\b)?'
      return [c.id, new RegExp(`(?<![A-Za-z/])(?:${cur}\\s*${range}|${range}\\s*${cur}(?![A-Za-z]))${per}`, 'i')]
    }),
)
const NOT_PAY = /billion|million|\bbn\b|\bmn\b|portfolio|revenue|valued|turnover|\bfund|budget|assets|contracts?\b|projects?\b|penalt|fine[sd]?\b|transaction|invest/i
const textPay = (S, cc) => {
  const re = PAY_TEXT[cc]
  if (!re) return null
  for (const s of S) {
    if (s.length > 220 || NOT_PAY.test(s)) continue
    const m = s.match(re)
    if (m) return m[0].replace(/\s+/g, ' ').trim()
  }
  return null
}

/** A few words either side of the match, so a count can be checked. */
const quote = (s, re) => {
  const m = s.match(re)
  if (!m) return s.slice(0, 120)
  const i = Math.max(0, m.index - 55)
  return s.slice(i, m.index + m[0].length + 55).trim()
}

/**
 * Some boards drop the line break between two bullets, which leaves
 * "ExperienceOSCP" or "CAPMExposure" and hides the acronym from every \b
 * pattern. Only for matching: the stored sentence stays as it was read.
 */
const unglue = (s) =>
  s.replace(/\b([A-Z]{4,})(?=[A-Z][a-z]{2,})/g, '$1 ').replace(/([a-z]{4,})(?=[A-Z]{4,}\b)/g, '$1 ')

/**
 * `cc` is the country the advert was collected for. A citizenship rule can be
 * limited to the countries it makes sense in (`in` in the dictionary): "Singapore
 * Citizenship is required" was once counted as Australian citizenship, because
 * the rule for "citizenship is required" was written when Australia was the
 * only country.
 */
export function extract(row, cc) {
  const S = (row.sentences ?? []).map(unglue)
  const certs = []
  const claimed = []

  for (const c of compiled) {
    // `in`: the acronym means this certification only in these countries. "CPA" is CPA
    // Australia's in Australia and CPA Canada's in Canada.
    if (c.in && cc && !c.in.includes(cc)) continue
    const hit = S.find((s) => standsAlone(s, c.re) && (!c.needs || c.needs.test(s)) && (!c.cased || c.cased.test(s)))
    if (!hit) continue
    certs.push({ id: c.id, q: quote(hit, c.re), ...(c.review ? { review: true } : {}) })
    claimed.push(c.re)
  }

  // The GIAC catch-all only earns its place when no specific G-code matched.
  const specific = certs.some((c) => c.id.startsWith('giac-') && c.id !== 'giac-any')
  const certsOut = specific ? certs.filter((c) => c.id !== 'giac-any') : certs

  // --- open pass ---------------------------------------------------------
  /**
   * Spans of a sentence that pass 1 already accounted for.
   *
   * Testing a claimed pattern against the bare token is not enough: NCSC's
   * CHECK is matched by /\\bCHECK\\s+(?:team|scheme|certif)/, which can never
   * match the single word "CHECK", so a correctly identified certification
   * was being reported as an unnamed acronym. Compare positions instead.
   */
  const claimedSpans = (sentence) => {
    const spans = []
    for (const re of claimed) {
      const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')
      for (const hit of sentence.matchAll(g)) spans.push([hit.index, hit.index + hit[0].length])
    }
    return spans
  }

  const unknown = new Map()
  for (const s of S) {
    if (!CRED_CONTEXT.test(s)) continue
    const spans = claimedSpans(s)
    for (const m of s.matchAll(/\b[A-Za-z][A-Za-z0-9|+\-]{1,13}\b/g)) {
      const tok = m[0]
      // Inside something pass 1 already named.
      if (spans.some(([a, b]) => m.index >= a && m.index < b)) continue
      const flat = tok.toUpperCase().replace(/[|\-]/g, '')
      // Must look like an acronym or a product code, not a word.
      const acronymish = /^[A-Z0-9|+\-]{2,}$/.test(tok) || /^[A-Za-z]{1,3}[-|]?\d{3}$/.test(tok)
      if (!acronymish) continue
      if (flat.length < 3 || flat.length > 12) continue
      if (NOT_A_CERT.has(flat)) continue
      if (claimed.some((re) => re.test(tok))) continue
      if (lists.frameworks.some((f) => f.re.test(tok))) continue
      if (!unknown.has(flat)) unknown.set(flat, { token: tok, q: quote(s, new RegExp(`\\b${tok.replace(/[|+\-]/g, '\\$&')}\\b`)) })
    }
  }

  /*
   * A clearance an advert only prefers is not a clearance it asks for:
   * "Existing NV1 is advantageous", "Baseline highly regarded", "While not
   * required, ...". A sentence counts when it is not soft, or when it also
   * says must, required or essential ("NV1 required, NV2 desirable").
   */
  const SOFT = /desirable|preferred|preferably|advantag|highly regarded|well regarded|will be regarded|nice to have|not (?:required|essential|necessary|mandatory)|\bideal|\bbonus\b|a plus\b|beneficial|un atout|souhaitable/i
  const FIRM = /\bmust\b|\brequired\b|\brequirement|\bessential\b|\bmandatory\b|\bneed(?:s|ed)? to\b|obligatoire|exigé/i
  const firm = (s) => !SOFT.test(s) || FIRM.test(s.replace(/not (?:required|essential|necessary|mandatory)|desirable but not essential/gi, ' '))
  const pick = (k) => {
    const T = k === 'clearance' ? S.filter(firm) : S
    const inTitle = (x) => !!x.titleRe && x.titleRe.test(row.title || '')
    const hits = lists[k].filter((x) => (!x.in || !cc || x.in.includes(cc)) && (inTitle(x) || T.some((s) => standsAlone(s, x.re))))
    if (!hits.length) return null
    const best = hits.sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0))[0]
    const s = T.find((s) => standsAlone(s, best.re))
    return { id: best.id, q: s ? quote(s, best.re) : row.title }
  }

  const genericHit = S.find((s) => genericRe.test(s))

  return {
    ...row,
    // Some aggregators carry a listing without naming the advertiser.
    employer: row.employer || 'Not stated',
    ...(!row.salary && textPay(S, cc) ? { salary: textPay(S, cc), salaryFrom: 'text' } : {}),
    // JobsDB runs the province together; every other board spaces it.
    state: row.state === 'Chonburi' ? 'Chon Buri' : row.state,
    // Ids only. The quote a count rests on is re-derivable from `sentences`
    // at any time, so storing it twice would only let the two drift apart.
    certs: certsOut.map((c) => c.id),
    /** Hits on an acronym the dictionary says cannot be trusted alone. */
    reviewCerts: certsOut.filter((c) => c.review).map((c) => c.id),
    unknownCerts: [...unknown.values()],
    clearance: pick('clearance')?.id ?? null,
    residency: pick('residency')?.id ?? null,
    // A framework rule may be limited to some countries (`in`), as the others are: "PSR" is New Zealand's
    // protective security requirements there and a payments regulation in Singapore.
    // The same accented-letter guard as certifications: "société" is not the SOCI Act.
    frameworks: lists.frameworks.filter((f) => (!f.in || !cc || f.in.includes(cc)) && S.some((s) => standsAlone(s, f.re))).map((f) => f.id),
    genericCert: genericHit ? quote(genericHit, genericRe) : null,
    dictionary: DICT.version,
  }
}

// --- CLI -------------------------------------------------------------------
const [, , arg, country] = process.argv
if (arg === '--rescan') {
  const rows = load(country)
  let rescanned = 0,
    skipped = 0
  const out = rows.map((r) => {
    if (!r.sentences) {
      skipped++
      return r
    }
    rescanned++
    return { ...r, ...extract(r, country), certsFrom: undefined }
  })
  save(country, out)
  console.log(
    `rescanned ${rescanned} rows against dictionary v${DICT.version}; ` +
      `${skipped} have no stored sentences and were left alone (captured before harness 4)`,
  )
} else if (arg === '--merge') {
  // <captured>.json straight into the country file. Rows already present keep
  // their hand-made judgements (role, exclusions, duplicate links) and take
  // the fresh extraction for everything the dictionary decides.
  const [, , , file, cc] = process.argv
  const existing = load(cc)
  const byId = new Map(existing.map((r) => [r.id, r]))
  let added = 0,
    refreshed = 0,
    gone = 0
  for (const row of read(file)) {
    // The advert has been taken down. Keep the row and date the finding; the
    // numbers it contributed are still a true record of what it said when it
    // was read, they just cannot be improved any more.
    if (row.expired) {
      const prev = byId.get(row.id)
      if (prev) {
        gone++
        byId.set(row.id, { ...prev, gone: new Date().toISOString().slice(0, 10) })
      }
      continue
    }
    const e = extract(row, cc)
    const prev = byId.get(e.id)
    if (prev) {
      // An advert taken down returns a page with no title and no sentences.
      // Keep what we already had and mark it, rather than blanking the row.
      // A page that did load but holds no line worth keeping is still live.
      const empty = (row.sentences ?? []).length === 0
      if (row.title && empty && (row.bodyChars ?? 0) >= 500) {
        refreshed++
        continue
      }
      if (!row.title || empty) {
        gone++
        byId.set(e.id, { ...prev, gone: new Date().toISOString().slice(0, 10) })
        continue
      }
      refreshed++
      // A re-read may fail to find a field the first read got — LinkedIn
      // moves its location markup around. Never let an empty new value
      // overwrite a good old one; only the extraction itself is replaced.
      const merged = { ...prev, ...e, role: prev.role }
      for (const k of ['state', 'employer', 'title', 'location', 'workType', 'salary']) {
        if (!merged[k] && prev[k]) merged[k] = prev[k]
      }
      byId.set(e.id, merged)
    } else {
      added++
      byId.set(e.id, { ...e, role: classify(e.title) })
    }
  }
  save(cc, [...byId.values()])
  console.log(`+${added} new, ${refreshed} refreshed, ${gone} gone | ${byId.size} captured`)
} else if (arg && !arg.startsWith('--')) {
  console.log(JSON.stringify(read(arg).map(extract), null, 2))
}
