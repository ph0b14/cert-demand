/*
 * New adverts on SEEK, JobStreet or JobsDB since the last hunt.
 *
 * Stored on the site as `phk_scan` beside the capture script (`phk_cap4`) and
 * run with eval(localStorage.getItem('phk_scan')) on a results page sorted by
 * date (/<words>-jobs?sortmode=ListedDate). It adds three things to the page:
 *
 *   __list(days, pages)  walks the results with the page's own Next link and
 *                        notes every card in localStorage.phk_new, stopping
 *                        at the first page that is nearly all older than
 *                        `days`. Result pages are clicked, never fetched: a
 *                        fetched list was refused (see demand-capture.md).
 *   __cands()            the noted cards whose title passes the gate, as short
 *                        strings, for checking against what is already held.
 *   __read(ids)          reads each advert from its page source, one at a
 *                        time at the site's pace, and hands it to the capture
 *                        script; rows pile up in localStorage.phk_rows. Two
 *                        refusals in a row and it stops.
 *
 * Progress is in window.__st.
 */
;(() => {
  const blob = new Blob(['onmessage = (e) => setTimeout(() => postMessage(e.data), e.data.ms)'], { type: 'application/javascript' })
  const w = new Worker(URL.createObjectURL(blob))
  let n = 0
  const waiting = new Map()
  w.onmessage = (e) => {
    const f = waiting.get(e.data.id)
    waiting.delete(e.data.id)
    f && f()
  }
  const sleep = (ms) =>
    new Promise((f) => {
      const id = ++n
      waiting.set(id, f)
      w.postMessage({ id, ms })
    })

  // The title gate: security work in, guarding and sales out. A title is read
  // when it names the field or when it has none of the guarding words.
  const G = /secur|cyber|\bsoc\b|penetrat|pentest|threat|incident resp|forensic|\bgrc\b|vulnerab|\biam\b|identity|privacy|data protection|devsecops|red team|blue team|purple team|detection|\bciso\b|\bit risk|technology risk|tech risk|it audit|is audit|technology audit|it governance|malware|\bdfir\b|appsec|infosec|cryptograph|\bpki\b|zero trust/i
  const D = /security (guard|supervisor|concierge|executive officer)|^(senior |assistant |in.house )?security (executive|officer|operations executive)\b|physical security|aviation security|corporate security|safety|cctv|technician|\bsales\b|account (manager|executive)|business development|recruit|lecturer|trainer|teacher|soc (digital|design|verification)|smart security|credit risk/i
  const STRONG = /cyber|infosec|information security|it security|ict security|\bsoc\b|penetrat|pentest|threat|incident resp|forensic|\bgrc\b|vulnerab|\biam\b|identity|privacy|data protection|devsecops|red team|blue team|purple team|detection|\bciso\b|\bit risk|technology risk|tech risk|it audit|is audit|technology audit|it governance|malware|\bdfir\b|appsec|cryptograph|\bpki\b|zero trust|(network|cloud|application|product|data|platform|software|system|systems|technology|endpoint|infrastructure|infra|ai|mobile|offensive|enterprise|web3|blockchain|ot|ics) security|security (engineer|architect|analyst|consultant|researcher|specialist|operations cent|governance|compliance|assurance|risk|testing|automation|solution|presales|software|platform|product|infrastructure|incident|monitoring)/i
  const PHYS = /officers?\b|patrol|guard|security systems?\b|electronic sec|\belv\b|\behs\b|airport|buggy|ambassador|command centre|crisis|security services?|security manager|training coordinator|security planning|security training|regional security|facilities|custodial|security business partner|duty manager|security portfolio|security \( ?operations ?\)|security centre|^security$|data cent(er|re) security|security clearance/i
  const gate = (t) => G.test(t) && !D.test(t) && (STRONG.test(t) || !PHYS.test(t))

  const host = location.hostname
  const pre = host.includes('jobsdb') ? 'jobsdb-' : host.includes('jobstreet') ? 'jobstreet-' : 'seek-'
  const PACE = pre === 'seek-' ? 10000 : 15000
  const WORDS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ')
  /** How many days ago a result card says it was listed; 0 for today, -1 when it does not say. */
  const days = (a) => {
    const t = a.innerText || ''
    let m = t.match(/(\d+)\+?d ago/)
    if (m) return +m[1]
    m = t.match(/Listed (\w+) days? ago/i)
    if (m) return WORDS.indexOf(m[1].toLowerCase()) + 1 || 99
    if (/\d+[hm] ago|Listed \w+ (hours?|minutes?) ago|just now/i.test(t)) return 0
    return -1
  }
  const idOf = (a) => ((a.querySelector('a[href*="/job/"]')?.getAttribute('href') || '').match(/\/job\/(\d+)/) || [])[1]
  const st = (window.__st = { phase: 'idle', pages: 0, note: '', read: 0, refused: 0, log: [] })

  // `dry` ends a walk after that many pages in a row with no new title past the gate: for a first
  // hunt, where a search is walked by relevance to its end and not by date back to the last visit.
  window.__list = async (maxDays = 3, maxPages = 10, dry = 0) => {
    st.phase = 'listing'
    st.pages = 0
    let stale = 0
    for (let i = 0; i < 30 && !document.querySelector('article'); i++) await sleep(500)
    for (let p = 0; p < maxPages; p++) {
      const cards = [...document.querySelectorAll('article')]
      const list = JSON.parse(localStorage.getItem('phk_new') || '{}')
      let add = 0
      let old = 0
      let fresh = 0
      let first = ''
      for (const a of cards) {
        const id = idOf(a)
        if (!id) continue
        first = first || id
        const d = days(a)
        if (d > maxDays) old++
        if (!list[id]) {
          add++
          if (gate((a.querySelector('[data-automation="jobTitle"]')?.textContent || '').trim())) fresh++
          list[id] =
            (a.querySelector('[data-automation="jobTitle"]')?.textContent || '').trim().slice(0, 90) +
            ' @' +
            (a.querySelector('[data-automation="jobCompany"]')?.textContent || '').trim().slice(0, 40) +
            ' |' +
            d
        }
      }
      localStorage.setItem('phk_new', JSON.stringify(list))
      st.pages++
      st.note = `${location.pathname} page ${p + 1}: ${cards.length} cards, ${add} not noted before (${fresh} past the gate), ${old} older than ${maxDays} days`
      stale = fresh ? 0 : stale + 1
      if (dry && stale >= dry) {
        st.note += ` | ${dry} pages with no new security title`
        break
      }
      // Promoted cards sit out of order, so "nearly all older" ends the walk, not "all".
      if (!cards.length || old >= cards.length - 2) {
        st.note += ' | reached older adverts'
        break
      }
      const next = document.querySelector('a[aria-label="Next"]')
      if (!next) {
        st.note += ' | last page'
        break
      }
      next.click()
      let changed = false
      for (let i = 0; i < 40; i++) {
        await sleep(500)
        const f = idOf(document)
        if (f && f !== first) {
          changed = true
          break
        }
      }
      if (!changed) {
        st.note += ' | the page did not change'
        break
      }
      await sleep(5500)
    }
    st.phase = 'listed'
  }

  /** Noted cards with a title that passes the gate and a listing date inside `maxDays`. */
  window.__cands = (maxDays = 3) =>
    Object.entries(JSON.parse(localStorage.getItem('phk_new') || '{}'))
      .filter(([, v]) => gate(v.split(' @')[0]) && +v.split(' |').pop() <= maxDays)
      .map(([id, v]) => id + ' ' + v.replace(/[=&?]/g, ' '))

  window.__read = async (ids) => {
    const src = localStorage.getItem('phk_cap4')
    // The capture script, as a function to call once per advert.
    eval('window.__cap = function(){ return ' + src.slice(src.indexOf(';(() => {') + 1).trim() + ' }')
    Object.assign(st, { phase: 'reading', read: 0, refused: 0, inRow: 0, total: ids.length, log: [] })
    const t = (doc, s) => (doc.querySelector(s)?.textContent || '').replace(/\s+/g, ' ').trim()
    for (const id of ids) {
      const have = new Set(JSON.parse(localStorage.getItem('phk_rows') || '[]').map((r) => r.id))
      if (have.has(pre + id)) continue
      let r
      let html = ''
      try {
        r = await fetch('/job/' + id)
        html = await r.text()
      } catch (e) {
        r = { status: 0, ok: false }
      }
      if (r.status === 403 || r.status === 429 || /Just a moment|challenge-platform/i.test(html.slice(0, 4000))) {
        st.refused++
        st.inRow++
        st.log.push(id + ' refused ' + r.status)
        if (st.inRow >= 2) {
          st.phase = 'stopped: refused twice in a row'
          return
        }
        await sleep(300000)
        continue
      }
      st.inRow = 0
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const det = doc.querySelector('[data-automation="jobAdDetails"]')
      const title = t(doc, '[data-automation="job-detail-title"]')
      if (!r.ok || !det || !title) {
        st.log.push(id + (r.ok ? ' no advert' : ' HTTP ' + r.status))
        await sleep(PACE)
        continue
      }
      // The advert's own markup, laid out off screen: only laid-out text keeps its line breaks.
      document.getElementById('phk-body')?.remove()
      const d = document.createElement('div')
      d.id = 'phk-body'
      d.style.cssText = 'position:absolute;left:-9999px;top:0;width:700px'
      d.innerHTML = det.innerHTML
      document.body.appendChild(d)
      window.__phk = {
        id: pre + id,
        source: pre.slice(0, -1),
        title,
        employer: t(doc, '[data-automation="advertiser-name"]') || 'Not stated',
        url: location.origin + '/job/' + id,
        body: '#phk-body',
        loc: t(doc, '[data-automation="job-detail-location"]'),
        salary: t(doc, '[data-automation="job-detail-salary"]'),
      }
      try {
        window.__cap()
      } catch (e) {
        st.log.push(id + ' ' + String(e.message).slice(0, 40))
      }
      d.remove()
      st.read++
      st.note = id + ' ' + title.slice(0, 40)
      await sleep(PACE + Math.random() * 2000)
    }
    st.phase = 'read'
  }
  return 'scan ready on ' + host
})()
