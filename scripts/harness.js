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
  // JobsDB is SEEK's Asian platform and ships the same markup, so it reads
  // with the same selectors. Only the id prefix, the URL and the location
  // vocabulary differ.
  const jobsdb = host.includes('jobsdb')
  const seek = host.includes('seek') || jobsdb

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

  // Australian states, or Thai provinces. A Thai advert has no state, and
  // recording one would be worse than recording nothing.
  const STATE_AU = /\b(NSW|VIC|QLD|WA|SA|TAS|NT|ACT)\b/
  const STATE_TH =
    /\b(Bangkok|Nonthaburi|Pathum Thani|Samut Prakan|Samut Sakhon|Chon ?Buri|Rayong|Chiang Mai|Chiang Rai|Phuket|Ayutthaya|Songkhla|Khon Kaen|Nakhon Ratchasima|Prachin ?Buri|Lamphun|Saraburi|Hat Yai|Pattaya)\b/i
  const STATE = jobsdb ? STATE_TH : STATE_AU
  const loc = seek
    ? document.querySelector('[data-automation="job-detail-location"]')?.innerText || ''
    : document.querySelector('.job-details-jobs-unified-top-card__primary-description-container')
        ?.innerText || ''
  const state = (loc.match(STATE) || text.slice(0, 400).match(STATE) || [null])[0]

  // --- the sentences worth keeping ----------------------------------------
  // Anything naming a credential, plus anything carrying an acronym shaped
  // like a certification, so an unknown one still leaves a trace.
  // Thai terms sit alongside the English ones. Thai security adverts are
  // mostly English, but the requirements list sometimes switches language
  // mid-advert, and a Thai line naming CISSP must not be dropped before the
  // extractor ever sees it.
  const CRED =
    /certif|credential|qualificat|accredit|endorse|licen[cs]e|clearance|citizen|permanent resident|right to work|ใบรับรอง|ประกาศนียบัตร|คุณสมบัติ|ประสบการณ์|ปริญญา|สัญชาติไทย|ใบอนุญาตทำงาน|ความรู้/i
  const ACRONYM = /\b(?:[A-Z]{2,}[A-Za-z0-9|+\-]{0,10}|[A-Z]{2}[\s-]?\d{3})\b/
  // Names that are not all capitals. A bullet reading only "CompTIA Security+"
  // matches neither rule above, and was dropped before the extractor saw it.
  const MIXED =
    /[Cc]om[Pp][Tt][Ii][Aa]|Off[Ss]ec|\b(?:Security|Network|CySA|CYSA|Cysa|Pen[Tt]est|Cloud|Server|Linux|Data|SecAI|SecOT|CASP) ?\+|SecurityX|\be[A-Z]{2,}[a-z]?[A-Z]*\b|\bEnCE\b|OSCE|AzRTS|Hack ?[Tt]he ?[Bb]ox|Splunk/

  // Some adverts are one long paragraph, and Thai runs without full stops. A
  // line over 400 characters used to be dropped whole and one over 300 cut
  // short, with any certification in it. Now it is cut into pieces that
  // overlap, so a name on a cut is still whole in one of them.
  const pieces = (s) => {
    if (s.length <= 300) return [s]
    const out = []
    for (let i = 0; i < s.length; ) {
      let j = Math.min(s.length, i + 300)
      if (j < s.length) {
        const k = s.lastIndexOf(' ', j)
        if (k > i + 200) j = k
      }
      out.push(s.slice(i, j).trim())
      if (j >= s.length) break
      const k = s.lastIndexOf(' ', j - 60)
      i = k > i + 100 ? k + 1 : j - 60
    }
    return out
  }

  const sentences = text
    .split(/(?<=[.!?;:•·])\s+|\n+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .flatMap(pieces)
    .filter((s) => s.length > 3)
    .filter((s) => CRED.test(s) || ACRONYM.test(s) || MIXED.test(s))

  // Dedupe, then cap. The cap is a copyright guard, not a performance one.
  const seen = new Set()
  const kept = []
  for (const s of sentences) {
    const k = s.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    kept.push(s)
    if (kept.length >= 60) break
  }

  const id =
    (seek
      ? (jobsdb ? 'jobsdb-' : 'seek-') + (location.pathname.match(/\/job\/(\d+)/) || [])[1]
      : 'li-' + (location.href.match(/currentJobId=(\d+)|\/jobs\/view\/(\d+)/) || []).filter(Boolean)[1]) ||
    'unknown'

  const row = {
    id,
    source: jobsdb ? 'jobsdb' : seek ? 'seek' : 'linkedin',
    url: seek
      ? (jobsdb ? 'https://th.jobsdb.com' : 'https://au.seek.com') + location.pathname
      : 'https://www.linkedin.com/jobs/view/' + id.replace('li-', '') + '/',
    title,
    employer,
    state,
    bodyChars: text.length,
    sentences: kept,
    capturedAt: new Date().toISOString().slice(0, 10),
    harness: 6,
  }

  /*
   * Two ways out. When scripts/demand-receiver.mjs is running and its token
   * has been put in `phk_post`, each row goes straight to disk and the dev
   * server reloads — the dataset fills as you browse. Otherwise rows pile up
   * in localStorage for the clipboard route, which is what to use when the
   * receiver cannot be reached.
   */
  const post = JSON.parse(localStorage.getItem('phk_post') || 'null')
  if (post && post.token) {
    const sent = fetch(post.url || 'http://127.0.0.1:4399/', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-demand-token': post.token },
      body: JSON.stringify({ ...row, country: post.country || 'au' }),
    })
      .then((r) => (r.ok ? 'saved' : 'receiver ' + r.status))
      .catch((e) => 'receiver unreachable: ' + e.message)
    return sent.then(
      (s) => `${s} | ${title.slice(0, 44)} | ${employer.slice(0, 22)} | ${state || '-'} | ${kept.length} sentences`,
    )
  }

  const rows = JSON.parse(localStorage.getItem('phk_rows') || '[]')
  rows.push(row)
  localStorage.setItem('phk_rows', JSON.stringify(rows))
  return `${rows.length} | ${title.slice(0, 44)} | ${employer.slice(0, 22)} | ${state || '-'} | ${kept.length} sentences`
})()
