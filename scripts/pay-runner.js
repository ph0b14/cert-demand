/*
 * Read the pay line of adverts that are already held.
 *
 * Adverts read before harness 9 were stored without the pay their heading
 * prints. This goes back to them, once, at reading speed, and takes that one
 * line and nothing else. Run it in a tab that is on the job board (the reads
 * are same-site), with the adverts to read in localStorage:
 *
 *   localStorage.setItem('phk_pay_ids', JSON.stringify([...]))   // what follows /job/ on that site
 *   <paste this file>
 *
 * Progress is in window.__payRun; results pile up in localStorage.phk_pay as
 * { <id>: { s: "<pay line, or empty>" } | { g: 1 } }, where g means the
 * advert has gone. Store them with scripts/demand-pay.mjs.
 *
 * Rules, the same as for any read (scripts/demand-capture.md):
 * - one advert at a time, at the site's pace; a Web Worker keeps time so a
 *   tab in the background does not crawl;
 * - two refusals in a row and it stops. A human check is never worked
 *   around: ask the owner to clear it, then start again (done ids are kept).
 */
;(() => {
  const host = location.hostname
  /** How each board is read, and how fast. */
  const SITE =
    // SEEK, JobStreet and JobsDB are one platform: the advert is in the page source.
    /seek|jobstreet|jobsdb/.test(host)
      ? {
          pace: host.includes('seek') ? 10000 : 15000,
          path: (id) => '/job/' + id,
          key: (id) => id,
          read: (d) =>
            d.querySelector('[data-automation="job-detail-title"]')
              ? { s: text(d.querySelector('[data-automation="job-detail-salary"]')) }
              : null,
        }
      : // Jora prints pay as one of the small labels under the title. A page that says 410 is still readable.
        host.includes('jora')
        ? {
            pace: 8000,
            path: (id) => '/job/' + id,
            key: (id) => id.slice(-32),
            ok: (status) => status === 410,
            read: (d) =>
              d.querySelector('h1')
                ? { s: [...d.querySelectorAll('.badge')].map(text).find((b) => /\d/.test(b) && /[$]/.test(b)) || '' }
                : null,
          }
        : // JobThai fills the page in after it loads, so each advert is opened in a frame and read there.
          host.includes('jobthai')
          ? { pace: 7000, path: (id) => '/en/job/' + id, key: (id) => id, frame: '#job-salary' }
          : // JobBKK prints it after the label "salary (baht)". The site blocks Web Workers, so it keeps time with a plain timer.
            host.includes('jobbkk')
            ? {
                pace: 7000,
                plainTimer: true,
                path: (id) => '/jobs/detail/' + id,
                key: (id) => id,
                read: (d) => {
                  const m = (d.body.textContent || '').replace(/\s+/g, ' ').match(/เงินเดือน\s*\(บาท\)\s*:\s*(.*?)\s*สาขาอาชีพหลัก/)
                  return m ? { s: m[1].trim().slice(0, 160) } : null
                },
              }
            : null
  if (!SITE) return 'no reader for ' + host
  if (window.__payRun && window.__payRun.state === 'running') return 'already running'

  function text(e) {
    return ((e && e.textContent) || '').replace(/\s+/g, ' ').trim().slice(0, 160)
  }
  const IDS = JSON.parse(localStorage.getItem('phk_pay_ids') || '[]')
  const KEY = 'phk_pay'
  const worker = SITE.plainTimer
    ? null
    : new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(0),e.data)'])))
  const sleep = (ms) =>
    new Promise((done) => {
      if (!worker) return setTimeout(done, ms)
      worker.onmessage = () => done()
      worker.postMessage(ms)
    })
  const store = JSON.parse(localStorage.getItem(KEY) || '{}')
  const st = (window.__payRun = { total: IDS.length, done: 0, refused: 0, state: 'running', last: '' })
  const CHECK = /Just a moment|challenge-platform|captcha/i

  async function viaSource(id) {
    const r = await fetch(SITE.path(id), { credentials: 'include' })
    const t = await r.text()
    if (r.status === 404) return { g: 1 }
    if ((!r.ok && !(SITE.ok && SITE.ok(r.status))) || CHECK.test(t.slice(0, 4000))) return 'refused ' + r.status
    return SITE.read(new DOMParser().parseFromString(t, 'text/html')) || { g: 2 }
  }
  let frame = null
  async function viaFrame(id) {
    if (!frame) {
      frame = document.createElement('iframe')
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:900px;height:700px;opacity:0.01;pointer-events:none'
      document.body.appendChild(frame)
    }
    frame.src = SITE.path(id)
    for (let i = 0; i < 24; i++) {
      await sleep(500)
      let d = null
      try {
        d = frame.contentDocument
      } catch {
        /* not ours to read yet */
      }
      if (!d || !d.body || !d.location.pathname.endsWith('/' + id)) continue
      const e = d.querySelector(SITE.frame)
      if (e && e.textContent.trim()) return { s: text(e) }
      if (CHECK.test((d.body.innerText || '').slice(0, 600))) return 'refused: human check'
    }
    return { g: 2 }
  }

  ;(async () => {
    let bad = 0
    for (const id of IDS) {
      if (store[SITE.key(id)]) continue
      let got
      try {
        got = await (SITE.frame ? viaFrame(id) : viaSource(id))
      } catch (e) {
        got = 'refused: ' + e
      }
      if (typeof got === 'string') {
        bad++
        st.refused++
        st.last = got + ' at ' + SITE.key(id)
        if (bad >= 2) {
          st.state = 'stopped: refused twice'
          return
        }
        await sleep(SITE.pace * 4)
        continue
      }
      bad = 0
      store[SITE.key(id)] = got
      localStorage.setItem(KEY, JSON.stringify(store))
      st.done = IDS.filter((x) => store[SITE.key(x)]).length
      await sleep(SITE.pace + Math.random() * 2000)
    }
    st.done = IDS.filter((x) => store[SITE.key(x)]).length
    st.state = 'finished'
  })()
  return 'started ' + IDS.length
})()
