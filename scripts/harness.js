/*
 * The browser half of the collector. Paste once per origin into localStorage
 * as `phk_cap4`; run `eval(localStorage.getItem('phk_cap4'))` on each advert.
 *
 * It knows nothing about certifications. That is the point. The old harness
 * carried the dictionary into the page and recorded only what the dictionary
 * already knew, so an advert naming a certification we had not listed was
 * stored as naming none — and because the advert text was gone, there was no
 * way to find out later. This one grabs the sentences that talk about
 * certifications and leaves every judgement to scripts/demand-extract.mjs,
 * which runs offline over data/demand/patterns.json. Improve the dictionary
 * and every advert already collected is re-read from its stored sentences,
 * with no second visit to the job board.
 *
 * What it keeps is bounded on purpose: sentences that mention a credential,
 * capped, not the advert. Job advertisements are the advertiser's copyright.
 */
;(() => {
  const host = location.hostname
  const seek = host.includes('seek')

  const body =
    document.querySelector('[data-automation="jobAdDetails"]') ||
    document.querySelector('.jobs-description__content') ||
    document.querySelector('article') ||
    document.body
  const text = (body.innerText || '').replace(/\u00a0/g, ' ')

  // --- identity -----------------------------------------------------------
  let title = '',
    employer = ''
  if (seek) {
    title = (document.querySelector('[data-automation="job-detail-title"]')?.innerText || '').trim()
    employer = (
      document.querySelector('[data-automation="advertiser-name"]')?.innerText || ''
    ).trim()
  } else {
    // "<title> | <employer> | LinkedIn" — rejoin from the right, because a
    // title may itself contain a pipe.
    const parts = (document.title || '').split('|').map((s) => s.trim())
    if (parts.at(-1) === 'LinkedIn') parts.pop()
    employer = parts.pop() || ''
    title = parts.join(' | ')
  }

  const STATE = /\b(NSW|VIC|QLD|WA|SA|TAS|NT|ACT)\b/
  const loc = seek
    ? document.querySelector('[data-automation="job-detail-location"]')?.innerText || ''
    : document.querySelector('.job-details-jobs-unified-top-card__primary-description-container')
        ?.innerText || ''
  const state = (loc.match(STATE) || text.slice(0, 400).match(STATE) || [null])[0]

  // --- the sentences worth keeping ----------------------------------------
  // Anything naming a credential, plus anything carrying an acronym shaped
  // like a certification, so an unknown one still leaves a trace.
  const CRED =
    /certif|credential|qualificat|accredit|endorse|licen[cs]e|clearance|citizen|permanent resident|right to work/i
  const ACRONYM = /\b(?:[A-Z]{2,}[A-Za-z0-9|+\-]{0,10}|[A-Z]{2}[\s-]?\d{3})\b/

  const sentences = text
    .split(/(?<=[.!?;:•·])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 8 && s.length < 400)
    .filter((s) => CRED.test(s) || ACRONYM.test(s))

  // Dedupe, then cap. The cap is a copyright guard, not a performance one.
  const seen = new Set()
  const kept = []
  for (const s of sentences) {
    const k = s.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    kept.push(s.slice(0, 300))
    if (kept.length >= 40) break
  }

  const id =
    (seek
      ? 'seek-' + (location.pathname.match(/\/job\/(\d+)/) || [])[1]
      : 'li-' + (location.href.match(/currentJobId=(\d+)|\/jobs\/view\/(\d+)/) || []).filter(Boolean)[1]) ||
    'unknown'

  const row = {
    id,
    source: seek ? 'seek' : 'linkedin',
    url: seek
      ? 'https://au.seek.com' + location.pathname
      : 'https://www.linkedin.com/jobs/view/' + id.replace('li-', '') + '/',
    title,
    employer,
    state,
    bodyChars: text.length,
    sentences: kept,
    capturedAt: new Date().toISOString().slice(0, 10),
    harness: 4,
  }

  const rows = JSON.parse(localStorage.getItem('phk_rows') || '[]')
  rows.push(row)
  localStorage.setItem('phk_rows', JSON.stringify(rows))
  return `${rows.length} | ${title.slice(0, 44)} | ${employer.slice(0, 22)} | ${state || '-'} | ${kept.length} sentences`
})()
