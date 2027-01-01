/*
 * Reader for boards whose advert pages carry a schema.org JobPosting block:
 * VietnamWorks, TopCV, CareerLink and New Zealand's jobs.govt.nz. Stored on
 * each site as `phk_ld`.
 *
 *   __ldList()         on a results page: load every card and note each
 *                      advert's id and title
 *   __ldCands()        ids whose title passes the gate
 *   __ldRead(paceMs)   read every noted advert that passes, one at a time,
 *                      and run the capture script on it
 *
 * An advert is fetched as its own page. Its text is the JobPosting
 * description, placed off screen so line breaks survive, and cut at the
 * benefits heading: "we pay for your certification exams" is a benefit, not a
 * requirement. Employer and place come from the same block; the pay line is
 * the one the page prints. Progress is in window.__st; two refusals in a row
 * stop it.
 */
;(() => {
  const host = location.hostname
  // `q`: the advert's id is in the link's query string. `cut`: drop the text
  // from the benefits heading on (the Vietnamese boards; a government advert
  // puts its eligibility rules last, and they must be kept).
  // Canada's Job Bank has no JobPosting block: the advert is microdata on the
  // page. Its requirements box is the advert (education, tasks, credentials);
  // the "Who can apply" box under it is the same sentence on every posting and
  // is left out. Results load 25 at a time behind a "Show more" button, and a
  // card's title sits in its own element.
  const jobbank = (d) => {
    const t = (sel) => (d.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim()
    // An advert Job Bank carries from another board has no requirements box, only a description.
    const box = d.querySelector('.job-posting-detail-requirements') || d.querySelector('[property="description"]')
    const pay = t('[property="baseSalary"]').replace(/(?<=\d)(?:HOUR|YEAR|WEEK|MONTH|DAY)\b/g, ' ').split(' / ')[0].replace(/\s+/g, ' ').trim()
    return box && {
      title: t('[property="title"]'),
      employer: t('[property="hiringOrganization"] [property="name"]').replace(/This link will open.*$/i, '').trim(),
      loc: [t('[property="addressLocality"]'), t('[property="addressRegion"]')].filter(Boolean).join(', '),
      pay,
      html: box.innerHTML,
    }
  }
  /** The pay a JobPosting block states, written out: "$85,000 - $105,000 per year". */
  const ldPay = (ld) => {
    const v = ld?.baseSalary?.value
    if (!v) return ''
    const n = (x) => (x == null || x === '' || isNaN(+x) ? null : '$' + Math.round(+x).toLocaleString('en-CA'))
    const lo = n(v.minValue ?? v.value), hi = n(v.maxValue)
    const per = { YEAR: 'per year', MONTH: 'per month', HOUR: 'per hour', DAY: 'per day', WEEK: 'per week' }[String(v.unitText || '').toUpperCase()] || ''
    return lo ? `${lo}${hi && hi !== lo ? ' - ' + hi : ''} ${per}`.trim() : ''
  }
  // An employer's own careers site on the Phenom platform (the G42 group,
  // ADNOC): the results page holds its vacancies as data, each with the
  // brand that is hiring and its city, and __phList() notes them from there.
  // The JobPosting block names a legal entity and no city, so the brand and
  // the place noted from the results are the ones used.
  const PHENOM = { 'careers.g42.ai': 'g42', 'jobs.adnoc.ae': 'adnoc' }[host]
  // An employer's vacancies on Whitecarrot (Help AG). The same list holds
  // its jobs in other countries, so only adverts whose JobPosting block is
  // in the country being collected are read.
  const WHITECARROT = host.endsWith('.whitecarrot.ai') ? host.split('.')[0] : null
  const SITE = PHENOM
    ? { key: PHENOM, source: 'employer', link: 'a[href*="/job/"]', id: /\/job\/([^/]+)\//, pay: () => '' }
    : WHITECARROT
    ? { key: WHITECARROT, source: 'employer', link: 'a[href*="/jobs/"]', id: /\/jobs\/([0-9a-f-]{36})/, pay: () => '', here: true,
        // Not every advert there has a JobPosting block, so the page's own marked parts are read.
        parse: (d) => {
          const box = d.querySelector('[data-testid="job-description"]')
          const t = (sel) => (d.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim()
          return box && { title: t('[data-testid="job-desc-role-name"]'), employer: (d.title.split(' at ').pop() || '').trim(), loc: t('[data-testid="job-desc-location"]'), pay: '', html: box.innerHTML }
        } }
    : host.includes('careerbeacon')
    ? { key: 'careerbeacon', source: 'careerbeacon', cards: '.non_featured_job_container', link: 'a[href*="/job/"]', id: /\/((?:job|emplois?)(?:-\d+)?\/\d+)\//, pay: () => '', payLd: true }
    : host.includes('jobbank.gc.ca')
    ? { key: 'jobbank', source: 'jobbank', link: 'a[href*="/jobsearch/jobposting/"]', id: /\/jobposting\/(\d+)/, title: '.noctitle', more: '#moreresultbutton', parse: jobbank, pay: () => '' }
    : host.includes('jobs.govt.nz')
    ? { key: 'govtnz', source: 'jobsgovtnz', link: 'a[href*="viewFullSingle"]', id: /in_jnCounter=(\d+)/, q: true, pay: () => '' }
    : host.includes('vietnamworks')
    ? { key: 'vnw', source: 'vietnamworks', cut: true, link: 'a[href*="-jv"]', id: /-(\d+)-jv/, pay: (d) => payAfterTitle(d) }
    : host.includes('topcv')
      ? { key: 'topcv', source: 'topcv', cut: true, link: 'a[href*="/viec-lam/"], a[href*="/tuyen-dung/"]', id: /(?:\/viec-lam\/[^/]+\/|-j)(\d+)\.html/, pay: (d) => d.querySelector('.box-header-job__salary--title')?.textContent }
      : { key: 'careerlink', source: 'careerlink', cut: true, link: 'a[href*="/tim-viec-lam/"]', id: /\/tim-viec-lam\/[^/]+\/(\d+)$/, pay: (d) => d.querySelector('[class*="JobDetail-module"][class*="sala"]')?.textContent }
  const LIST = 'phk_ld_list'
  // VietnamWorks prints the pay as the first piece of text after the title,
  // in a wrapper of its own: "Thương lượng", "Tới 13tr ₫/tháng", "$1,000 - $2,000 /tháng".
  function payAfterTitle(d) {
    const h1 = d.querySelector('h1')
    if (!h1) return ''
    let e = h1
    for (let i = 0; i < 3 && e.parentElement; i++) e = e.parentElement
    const leaves = [...e.querySelectorAll('*')].filter((x) => x.children.length === 0 && x.textContent.trim())
    const next = leaves[leaves.indexOf(h1) + 1]
    const t = (next?.textContent || '').trim()
    return /thương lượng|negotiable|[₫$]|\d|USD|VND|triệu/i.test(t) && t.length < 60 ? t : ''
  }
  const GATE =
    /secur|cyber|\bsoc\b|penetrat|pentest|threat|incident resp|forensic|\bgrc\b|vulnerab|\biam\b|identity|privacy|data protection|devsecops|red team|blue team|purple team|detection|\bciso\b|it risk|technology risk|tech risk|it audit|is audit|technology audit|it governance|malware|\bdfir\b|appsec|infosec|cryptograph|\bpki\b|zero trust|\bsiem\b|\bedr\b|\bxdr\b|soar\b|netskope|firewall|\bwaf\b|\bdlp\b|\bpam\b|bảo mật|an ninh mạng|an toàn thông tin|an ninh thông tin|\battt\b|kiểm thử xâm nhập|mã độc|ứng cứu sự cố/i
  const DROP =
    /security (guard|supervisor|concierge|officer \(guard)|safety|cctv|technician|\bsales\b|account (manager|executive)|business development|recruit|lecturer|trainer|teacher|giảng viên|kinh doanh|bảo vệ|chứng khoán|securities|an ninh (tòa nhà|khách sạn|nội bộ)/i
  const blob = new Blob(['onmessage = (e) => setTimeout(() => postMessage(e.data), e.data.ms)'], { type: 'application/javascript' })
  const w = new Worker(URL.createObjectURL(blob))
  let n = 0
  const waiting = new Map()
  w.onmessage = (e) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f && f() }
  const sleep = (ms) => new Promise((f) => { const id = ++n; waiting.set(id, f); w.postMessage({ id, ms }) })
  const src = localStorage.getItem('phk_cap4')
  const cap = new Function('return ' + src.slice(src.indexOf(';(() => {') + 1).trim())
  const load = () => JSON.parse(localStorage.getItem(LIST) || localStorage.getItem('phk_vnw_list') || '{}')

  window.__ldList = async () => {
    let last = -1
    for (let i = 0; i < 60; i++) {
      scrollTo(0, document.body.scrollHeight)
      const more = SITE.more && document.querySelector(SITE.more)
      if (more && more.offsetParent !== null) { more.click(); await sleep(5200) } else await sleep(700)
      const c = document.querySelectorAll(SITE.link).length
      if (c === last && i > 3) break
      last = c
    }
    const list = load()
    let fresh = 0
    const seen = new Set()
    // CareerBeacon's cards are not links: each carries its advert's address.
    const links = SITE.cards
      ? [...document.querySelectorAll(SITE.cards)].map((c) => { const u = new URL(c.dataset.posting_url, location.href); return { pathname: u.pathname, search: u.search, innerText: c.querySelector('strong')?.textContent || '', querySelector: () => null } })
      : document.querySelectorAll(SITE.link)
    for (const a of links) {
      // A card may hold a second, empty link ("open in a new tab"), and a badge
      // ("Mới", "Tuyển gấp") can be glued to the front of the title.
      const title = ((SITE.title ? a.querySelector(SITE.title)?.innerText : a.innerText) || '').replace(/\s+/g, ' ').trim().replace(/^(?:Tuyển gấp\s*|Hot\s*|Urgent\s*|Mới(?=\s*[A-ZÀ-Ỹ\[(]))+/, '')
      const path = a.pathname + (SITE.q ? a.search : '')
      // CareerBeacon's own adverts are /job/<n>/, the ones it carries from elsewhere /job-<feed>/<n>/.
      const id = ((path.match(SITE.id) || [])[1] || '').replace(/^(?:job|emplois?)-?/, '').replace(/^\//, '').replace('/', '-')
      if (!id || title.length < 4) continue
      seen.add(id)
      if (!list[id]) { list[id] = { path, title }; fresh++ }
    }
    localStorage.setItem(LIST, JSON.stringify(list))
    return `cards ${seen.size}, new ${fresh}, noted in all ${Object.keys(list).length}`
  }

  /** On a Phenom results page: note every vacancy the page holds. `brand` overrides the hiring brand when the site has one employer. */
  window.__phList = (brand) => {
    const jobs = window.phApp?.ddo?.eagerLoadRefineSearch?.data?.jobs || []
    const base = location.pathname.replace(/\/search-results.*$/, '')
    const list = load()
    let fresh = 0
    for (const j of jobs) {
      const id = String(j.jobId || '')
      if (!id || !j.title) continue
      if (!list[id]) {
        list[id] = { path: `${base}/job/${id}/${encodeURIComponent(String(j.title).replace(/[^A-Za-z0-9]+/g, '-'))}`, title: String(j.title).trim(), employer: brand || j.brand || j.businessUnit || '', loc: j.cityStateCountry || j.location || '' }
        fresh++
      }
    }
    localStorage.setItem(LIST, JSON.stringify(list))
    return `vacancies ${jobs.length} of ${window.phApp?.ddo?.eagerLoadRefineSearch?.totalHits ?? '?'}, new ${fresh}, noted in all ${Object.keys(list).length}`
  }

  window.__ldCands = () => Object.entries(load()).filter(([, x]) => GATE.test(x.title) && !DROP.test(x.title)).map(([id]) => id)

  window.__ldRead = async (paceMs = 12000) => {
    const list = load()
    const have = new Set(JSON.parse(localStorage.getItem('phk_rows') || '[]').map((r) => r.id))
    const ids = window.__ldCands().filter((id) => !have.has(SITE.key + '-' + id))
    const st = (window.__st = { phase: 'reading', total: ids.length, read: 0, refused: 0, log: [] })
    window.__stop = false
    let bad = 0
    for (const id of ids) {
      if (window.__stop) break
      try {
        const r = await fetch(list[id].path, { credentials: 'include' })
        if (!r.ok) {
          st.refused++; bad++
          st.log.push(id + ' ' + r.status)
          if (bad >= 2) { st.phase = 'stopped: two refusals in a row'; return }
          await sleep(paceMs)
          continue
        }
        bad = 0
        const d = new DOMParser().parseFromString(await r.text(), 'text/html')
        let ld = null
        const own = SITE.parse ? SITE.parse(d) : null
        if (own) ld = { description: own.html, title: own.title, hiringOrganization: { name: own.employer }, jobLocation: [{ address: { addressRegion: own.loc } }] }
        else for (const s of d.querySelectorAll('script[type="application/ld+json"]')) {
          try { const j = JSON.parse(s.textContent); if (j && j['@type'] === 'JobPosting') { ld = j; break } } catch {}
        }
        if (!ld || String(ld.description || '').length < 150) { st.log.push(id + ' no advert text'); await sleep(paceMs); continue }
        if (SITE.here) {
          const want = { ae: /United Arab Emirates|\bUAE\b|"AE"/, sg: /Singapore|"SG"/, au: /Australia|"AU"/ }[localStorage.getItem('phk_country') || '']
          const where = JSON.stringify(ld.jobLocation || '')
          if (want && where.length > 4 && !want.test(where)) { st.elsewhere = (st.elsewhere || 0) + 1; st.log.push(id + ' elsewhere'); await sleep(paceMs); continue }
        }
        document.getElementById('phk-ad')?.remove()
        const box = document.createElement('div')
        box.id = 'phk-ad'
        box.style.cssText = 'position:absolute;left:-99999px;top:0;width:800px'
        box.innerHTML = new DOMParser().parseFromString('<div>' + ld.description + '</div>', 'text/html').body.innerHTML
        // Some descriptions arrive with their tags escaped, so the first pass leaves them as text.
        if (/<\/?(?:p|li|ul|ol|br|div|b|strong|span)\b[^>]*>/i.test(box.textContent)) box.innerHTML = new DOMParser().parseFromString('<div>' + box.textContent + '</div>', 'text/html').body.innerHTML
        box.querySelectorAll('script, style, img, iframe').forEach((x) => x.remove())
        document.body.appendChild(box)
        // Everything from the benefits heading on is dropped.
        const lines = box.innerText.split('\n')
        const cut = lines.findIndex((l, i) => i > 2 && /^\s*(Quyền lợi( ứng viên| được hưởng)?|Phúc lợi|Chế độ đãi ngộ|Benefits?|What we offer|Why (join|you)[^.]{0,30})\s*:?\s*$/i.test(l))
        if (SITE.cut && cut > 0) { box.textContent = ''; const pre = document.createElement('pre'); pre.style.whiteSpace = 'pre-wrap'; pre.textContent = lines.slice(0, cut).join('\n'); box.appendChild(pre) }
        const pay = (own ? own.pay : SITE.payLd ? ldPay(ld) : SITE.pay(d) || '').replace(/\s+/g, ' ').trim()
        const addr = (Array.isArray(ld.jobLocation) ? ld.jobLocation : [ld.jobLocation]).filter(Boolean).map((x) => x.address || {})
        window.__phk = {
          id: SITE.key + '-' + id,
          source: SITE.source,
          url: location.origin + list[id].path,
          title: String(ld.title || d.querySelector('h1')?.textContent || list[id].title).replace(/\s+/g, ' ').trim(),
          employer: String(list[id].employer || ld.hiringOrganization?.name || '').replace(/\s+/g, ' ').trim(),
          body: '#phk-ad',
          loc: list[id].loc || addr.map((x) => [x.addressLocality, x.addressRegion].filter(Boolean).join(', ')).join(' | '),
          ...(SITE.key === 'govtnz' ? {} : { salary: pay || null }),
        }
        cap()
        box.remove()
        st.read++
        st.note = window.__phk.title.slice(0, 50)
      } catch (e) {
        st.log.push(id + ' ' + String(e.message).slice(0, 60))
      }
      await sleep(paceMs)
    }
    st.phase = 'read'
  }
})()
