/*
 * Two things read from an advert's own words, with nothing added: the level
 * its title names, and the pay it states.
 *
 * Neither is a judgement about the job. A title that says "Manager" is counted
 * as management even where the work is managing a project, and an advert that
 * prints no figure has no pay here, whatever the role usually earns.
 */

/** The four levels, lowest first. An advert's level is an index into this list. */
export const LEVELS = [
  { id: 'junior', label: 'Junior' },
  { id: 'mid', label: 'Mid' },
  { id: 'senior', label: 'Senior' },
  { id: 'management', label: 'Management' },
] as const
export const JUNIOR = 0
export const MID = 1
export const SENIOR = 2
export const MANAGEMENT = 3

/** Bank grades that sound like management and are not: an AVP is a senior grade. */
const GRADE = /\b(?:a\.?v\.?p|assistant vice[- ]president|associate vice[- ]president)\b/gi
const MGMT_WORDS =
  /\b(?:managers?|mgr|head|director|chief|ciso|cio|cto|cso|s?vp|evp|vice[- ]president|president|supervisor|team[- ]lead(?:er)?|el ?2|ses)\b|ผู้จัดการ|หัวหน้า|ผู้อำนวยการ/i
const SENIOR_WORDS = /\b(?:senior|sr|snr|lead|principal|staff|expert|avp|(?:level|tier|l) ?3|iii|el ?1)\b|อาวุโส/i
/** "Associate" is left out: at a bank it is a grade, not a start. */
const JUNIOR_WORDS =
  /\b(?:intern(?:ship)?s?|graduates?|grad|junior|jr|entry[- ]level|trainee|apprentice(?:ship)?|cadet|early[- ]career|(?:level|tier|l) ?1)\b|นักศึกษาจบใหม่|ฝึกงาน/i
const MID_WORDS = /\b(?:mid|mid[- ]level|intermediate|(?:level|tier|l) ?2|ii)\b/i
/** "Level 1, 2 & 3", "Tier1, Tier2": one advert for several levels. */
const SPREAD = /\b(?:level|tier|l) ?1\b[\s,&/+-]*(?:and |to )?(?:(?:level|tier|l) ?)?[23]\b/i

/**
 * The level a job title names. Management words win ("Senior Manager" is
 * management). A title that names no level, or a spread of them ("Junior to
 * Senior", "Level 1, 2 & 3"), is mid.
 */
export function levelOf(title: string): number {
  if (MGMT_WORDS.test(title.replace(GRADE, ' '))) return MANAGEMENT
  const t = title.replace(GRADE, ' avp ')
  const senior = SENIOR_WORDS.test(t)
  const junior = JUNIOR_WORDS.test(t)
  if (junior && (senior || MID_WORDS.test(t) || SPREAD.test(t))) return MID
  if (senior) return SENIOR
  if (junior) return JUNIOR
  return MID
}

/** How pay is quoted in one country: set on the country in data/demand/roles.json. */
export interface PayRule {
  /** The period salaries are quoted for there. */
  period: 'year' | 'month'
  /** Written before an amount: "A$". */
  symbol: string
  /** A figure with no period beside it is read as this period only inside these bounds. */
  min: number
  max: number
  /** Marks of another country's money ("USD|CA\\$"): a line carrying one is not counted. */
  not?: string
}
export interface Pay {
  lo: number
  hi: number
  unit: 'year' | 'month' | 'day' | 'hour'
}

const UNIT: [Pay['unit'], RegExp][] = [
  ['hour', /(?:per|an) hour|\/ ?h(?:ou)?r\b|\bhourly\b|\bp\.?h\b|\bphr\b/],
  ['day', /(?:per|a) day|\/ ?d(?:ay)?\b|\bdaily\b|\bp\.?d\b/],
  ['month', /(?:per|a) month|\/ ?(?:month|mth|mo)\b|\bp\.?m\b|ต่อเดือน|\/ ?เดือน/],
  ['year', /(?:per|a) year|per annum|\/ ?(?:year|yr)\b|\bannual(?:ly)?\b|\byearly\b|\bp\.?\/?a\b|ต่อปี/],
]
/** Below these a number beside a period is not pay: "2 days WFH", "4 month contract". */
const FLOOR: Record<Pay['unit'], number> = { hour: 10, day: 80, month: 500, year: 5000 }

/**
 * The figure an advert states, or null when it states none that can be read
 * ("Competitive", "Open daily rate", a bare "900-1000" with no period).
 * A single figure is a range of one. Percentages (super, a bonus) are not
 * amounts, and neither is a number that is part of a code ("VPSG6", "F04").
 */
export function payOf(text: string | null | undefined, rule: PayRule): Pay | null {
  if (!text) return null
  if (rule.not && new RegExp(rule.not, 'i').test(text)) return null
  const s = text
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/[–—]|\bto\b/g, '-')
  const found: number[] = []
  const scaled: boolean[] = []
  for (const m of s.matchAll(/(?<![a-z0-9.])(\d+(?:\.\d+)?)\s*(k\b)?(\s*%)?/g)) {
    if (m[3]) continue
    found.push(Number(m[1]) * (m[2] ? 1e3 : 1))
    scaled.push(Boolean(m[2]))
    if (found.length === 2) break
  }
  if (!found.length) return null
  // "150-180k": the first figure borrows the second one's thousands. Not "$900 - $1k", where it is already the smaller.
  if (found.length === 2 && scaled[1] && !scaled[0] && found[0] <= found[1] / 1e3) found[0] *= 1e3
  const lo = Math.min(...found)
  const hi = Math.max(...found)
  const unit = UNIT.find(([, re]) => re.test(s))?.[0] ?? null
  const plausible = lo >= rule.min && hi <= rule.max
  if (!unit) return plausible ? { lo, hi, unit: rule.period } : null
  if (unit === rule.period) return plausible ? { lo, hi, unit } : null
  return lo >= FLOOR[unit] ? { lo, hi, unit } : null
}

export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  const h = s.length >> 1
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
}
