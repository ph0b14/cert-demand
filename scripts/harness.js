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
  // JobStreet is the same platform again, for Singapore and Malaysia.
  const jobstreet = host.includes('jobstreet')
  const seek = host.includes('seek') || jobsdb || jobstreet
  // JobNet is Myanmar's main board. Its page carries the employer and the
  // region in a JobPosting block that is not valid JSON, so both are read out
  // of it with a pattern.
  const jobnet = host.includes('jobnet.com.mm')
  const ld = jobnet ? document.querySelector('script[type="application/ld+json"]')?.textContent || '' : ''
  // Anywhere else (an employer's own careers page, a recruiter's site) the
  // page says who it is: set window.__phk = { id, source, title, employer,
  // state, url, body } before running, and whatever is given is used as is.
  const given = window.__phk || {}
  // Which country is being collected. It only chooses the place names to look
  // for; set localStorage.phk_country to 'mm' or 'th' on sites both share.
  const country =
    localStorage.getItem('phk_country') ||
    (jobsdb ? 'th' : jobnet ? 'mm' : jobstreet ? (host.startsWith('my.') ? 'my' : 'sg') : 'au')

  const body =
    (given.body && document.querySelector(given.body)) ||
    // The left column is the advert. The whole section also holds "top
    // employers hiring", which put other companies' names into every advert.
    (jobnet && (document.querySelector('.job-details__wrapper-left') || document.querySelector('#job-details'))) ||
    document.querySelector('[data-automation="jobAdDetails"]') ||
    document.querySelector('.jobs-description__content') ||
    // LinkedIn's newer page has no stable class names. The advert is the
    // smallest block that opens with "About the job"; without this the whole
    // page was read, "similar jobs" and all. Expand "… more" before running.
    (!seek && !jobnet &&
      [...document.querySelectorAll('div, section, article')]
        .filter((e) => /^\s*About the job/i.test(e.innerText || '') && e.innerText.length > 400)
        .sort((x, y) => x.innerText.length - y.innerText.length)[0]) ||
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
  } else if (jobnet) {
    title = (document.querySelector('.job-details__card-title')?.innerText || '').trim()
    employer = ((ld.match(/"hiringOrganization"[\s\S]*?"name"\s*:\s*"([^"]+)"/) || [])[1] || '').trim()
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
  // Myanmar's states and regions, by the city an advert names.
  const STATE_MM =
    /\b(Yangon|Mandalay|Nay ?Pyi ?Taw|Naypyidaw|Bago|Mawlamyine|Taunggyi|Pathein|Monywa|Myitkyina|Sittwe|Magway|Lashio|Thanlyin|Pyin Oo Lwin|Myawaddy|Dawei|Hpa-?An)\b/i
  // Singapore is one city: there is no region to record, and no pattern that
  // could mistake a word for one.
  // Malaysia's states and federal territories, and the towns adverts name
  // instead of them. A town is recorded as its state (see MY_TOWN below).
  const STATE_MY =
    /\b(Kuala Lumpur|Selangor|Penang|Pulau Pinang|Johor|Sabah|Sarawak|Perak|Kedah|Kelantan|Terengganu|Pahang|Negeri Sembilan|Melaka|Malacca|Perlis|Putrajaya|Labuan|Petaling Jaya|Shah Alam|Subang Jaya|Cyberjaya|Klang|Puchong|Bangsar|Damansara|Mont Kiara|Johor Bahru|Iskandar Puteri|George ?Town|Bayan Lepas|Butterworth|Kuching|Kota Kinabalu|Ipoh|Seremban|Kuantan|Alor Setar|Kulim|Bukit Jalil|Cheras|Sentul|Setapak|Kepong|Segambut|Wangsa Maju|Bukit Bintang|KLCC|Taman Wilayah|Ampang|Sepang|Sungai Buloh|Bangi|Kajang|Seri Kembangan|Rawang|Selayang|Port Klang|Putra Heights|Bandar Sunway|Bandar Utama|Gelang Patah|Pasir Gudang|Senai|Kulai|Bayan Baru|Batu Kawan|Nilai|Bukit Raja|Petaling|Muar|KL Eco City)\b/i
  const MY_TOWN = {
    'pulau pinang': 'Penang', malacca: 'Melaka', 'petaling jaya': 'Selangor', 'shah alam': 'Selangor',
    'subang jaya': 'Selangor', cyberjaya: 'Selangor', klang: 'Selangor', puchong: 'Selangor', damansara: 'Selangor',
    bangsar: 'Kuala Lumpur', 'mont kiara': 'Kuala Lumpur', 'johor bahru': 'Johor', 'iskandar puteri': 'Johor',
    georgetown: 'Penang', 'george town': 'Penang', 'bayan lepas': 'Penang', butterworth: 'Penang',
    kuching: 'Sarawak', 'kota kinabalu': 'Sabah', ipoh: 'Perak', seremban: 'Negeri Sembilan', kuantan: 'Pahang',
    'alor setar': 'Kedah', kulim: 'Kedah',
    'bukit jalil': 'Kuala Lumpur', cheras: 'Kuala Lumpur', sentul: 'Kuala Lumpur', setapak: 'Kuala Lumpur',
    kepong: 'Kuala Lumpur', segambut: 'Kuala Lumpur', 'wangsa maju': 'Kuala Lumpur', 'bukit bintang': 'Kuala Lumpur',
    klcc: 'Kuala Lumpur', 'taman wilayah': 'Kuala Lumpur', ampang: 'Selangor', sepang: 'Selangor',
    'sungai buloh': 'Selangor', bangi: 'Selangor', kajang: 'Selangor', 'seri kembangan': 'Selangor', rawang: 'Selangor',
    selayang: 'Selangor', 'port klang': 'Selangor', 'putra heights': 'Selangor', 'bandar sunway': 'Selangor',
    'bandar utama': 'Selangor', 'gelang patah': 'Johor', 'pasir gudang': 'Johor', senai: 'Johor', kulai: 'Johor',
    'bayan baru': 'Penang', 'batu kawan': 'Penang', nilai: 'Negeri Sembilan',
    'bukit raja': 'Selangor', petaling: 'Selangor', muar: 'Johor', 'kl eco city': 'Kuala Lumpur',
  }
  const STATE =
    country === 'th' ? STATE_TH : country === 'mm' ? STATE_MM : country === 'sg' ? /(?!)/ : country === 'my' ? STATE_MY : STATE_AU
  // A reader that fetched the advert instead of opening it passes the place
  // in `loc`: the page on screen is then a list of results, not the advert.
  const loc = given.loc !== undefined
    ? given.loc
    : seek
    ? document.querySelector('[data-automation="job-detail-location"]')?.innerText || ''
    : jobnet
      ? (ld.match(/"addressRegion"\s*:\s*"([^"]*)"/) || [])[1] || ''
      : document.querySelector('.job-details-jobs-unified-top-card__primary-description-container')
          ?.innerText || ''
  let state = (loc.match(STATE) ||
    text.slice(0, 400).match(STATE) ||
    // The place is in the page's heading, outside the advert's own text. Not
    // for Australia: its state codes (SA, WA, NT, ACT) are ordinary words.
    (country !== 'au' && given.loc === undefined && (document.body.innerText || '').slice(0, 1500).match(STATE)) || [null])[0]
  if (state && /^nay ?pyi ?taw$|^naypyidaw$/i.test(state)) state = 'Nay Pyi Taw'
  if (state && country === 'my') {
    const k = state.toLowerCase()
    // Written as the advert may have cased it; stored one way.
    state = MY_TOWN[k] || k.replace(/\b[a-z]/g, (c) => c.toUpperCase())
  }
  // LinkedIn's heading writes the place as "Sydney, New South Wales, Australia"
  // or "Sydney, NSW", outside the advert's text. Only a state that follows a
  // comma is taken, so "SA" or "ACT" in a sentence is never mistaken for one.
  if (!state && country === 'au' && !seek) {
    // On a results page the top of the body is the list, and its first card is
    // some other job: a reader working there passes this advert's own place in
    // `loc`, and that is used instead.
    const head = given.loc !== undefined ? ', ' + given.loc : (document.body.innerText || '').slice(0, 1500)
    const FULL = { 'New South Wales': 'NSW', Victoria: 'VIC', Queensland: 'QLD', 'Western Australia': 'WA', 'South Australia': 'SA', Tasmania: 'TAS', 'Northern Territory': 'NT', 'Australian Capital Territory': 'ACT' }
    const m = head.match(/,\s*(NSW|VIC|QLD|WA|SA|TAS|NT|ACT)\b/) || head.match(new RegExp(',\\s*(' + Object.keys(FULL).join('|') + ')\\b'))
    if (m) state = FULL[m[1]] || m[1]
    // A card may name only the city: "Greater Sydney Area", "Melbourne, Australia".
    const CITY = { Sydney: 'NSW', Melbourne: 'VIC', Brisbane: 'QLD', 'Gold Coast': 'QLD', Perth: 'WA', Adelaide: 'SA', Canberra: 'ACT', Hobart: 'TAS', Darwin: 'NT' }
    const c = !state && given.loc !== undefined && given.loc.match(new RegExp('\\b(' + Object.keys(CITY).join('|') + ')\\b'))
    if (c) state = CITY[c[1]]
  }

  // --- the sentences worth keeping ----------------------------------------
  // Anything naming a credential, plus anything carrying an acronym shaped
  // like a certification, so an unknown one still leaves a trace.
  // Thai terms sit alongside the English ones. Thai security adverts are
  // mostly English, but the requirements list sometimes switches language
  // mid-advert, and a Thai line naming CISSP must not be dropped before the
  // extractor ever sees it.
  const CRED =
    /certif|credential|qualificat|accredit|endorse|licen[cs]e|clearance|citizen|Singaporean|work pass|employment pass|permanent resident|right to work|Malaysians?\s+(?:only|citizen|national|and|or|\/|&)|(?:open|only|restricted|limited)\s+to\s+(?:Malaysian|local)|locals?\s+only|local\s+candidates?|warganegara|pemastautin|work\s+(?:permit|visa)|\bvisa\b|sponsorship|expatriate|ใบรับรอง|ประกาศนียบัตร|คุณสมบัติ|ประสบการณ์|ปริญญา|สัญชาติไทย|ใบอนุญาตทำงาน|ความรู้|လက်မှတ်|အရည်အချင်း|ဘွဲ့|အတွေ့အကြုံ|နိုင်ငံသား/i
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

  // A title can carry the rule itself ("Security Engineer (Singaporean Only)"),
  // so a title that talks about credentials or citizenship is read as a line.
  const head = given.title || title
  const sentences = ((CRED.test(head) ? head + '\n' : '') + text)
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
    given.id ||
    (seek
      ? (jobsdb ? 'jobsdb-' : jobstreet ? 'jobstreet-' : 'seek-') + (location.pathname.match(/\/job\/(\d+)/) || [])[1]
      : jobnet
        ? 'jobnet-' + (location.pathname.match(/\/(\d+)\/?$/) || [])[1]
      : 'li-' + (location.href.match(/currentJobId=(\d+)|\/jobs\/view\/(\d+)/) || []).filter(Boolean)[1]) ||
    'unknown'

  const row = {
    id,
    source: given.source || (jobsdb ? 'jobsdb' : jobstreet ? 'jobstreet' : seek ? 'seek' : jobnet ? 'jobnet' : 'linkedin'),
    url:
      given.url ||
      (seek
        ? (jobsdb ? 'https://th.jobsdb.com' : jobstreet ? 'https://' + host : 'https://au.seek.com') + location.pathname
        : jobnet
          ? 'https://www.jobnet.com.mm' + location.pathname
          : 'https://www.linkedin.com/jobs/view/' + id.replace('li-', '') + '/'),
    title: given.title || title,
    employer: given.employer || employer,
    state: given.state || state,
    bodyChars: text.length,
    // The pay the advert prints in its own heading, as worded, or null. Read
    // here so a hunt records it on the first visit (harness 9); adverts read
    // before that were revisited once with scripts/pay-runner.js.
    salary:
      ('salary' in given
        ? given.salary
        : seek
          ? (document.querySelector('[data-automation="job-detail-salary"]')?.innerText || '').replace(/\s+/g, ' ').trim()
          : '') || null,
    sentences: kept,
    capturedAt: new Date().toISOString().slice(0, 10),
    harness: 10,
  }
  // The pay line was looked for on this visit, whether or not the advert prints one.
  if (seek || 'salary' in given) row.payChecked = row.capturedAt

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
