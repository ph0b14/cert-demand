/*
 * How the page draws what it shows: data access, the certifications the
 * visitor holds, and the pieces every view builds the same way (the ranked
 * list, small bar lists, the panels). Plain strings of HTML, handed to the
 * page script, which owns state and events. Motion, sheets and confirmations
 * come from the shared kit in ./ui.
 */
import { toast } from './ui'

/**
 * What every country shares: roles, the certification catalogue, the list of
 * countries. A country's own counts are merged into its entry once fetched
 * (see lib/page-data.ts and the page's loader).
 */
export const D: any = JSON.parse(document.getElementById('demand-data')?.textContent || '{}')

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
export const num = (x: number) => x.toLocaleString('en-AU')
/** A share as a whole percentage; anything real but under 1% says so. */
export const pct = (k: number, n: number) => {
  if (!n || !k) return '0%'
  const p = (k / n) * 100
  return p < 1 ? '<1%' : `${Math.round(p)}%`
}
export const countryOf = (id: string) => D.countries.find((c: any) => c.id === id) ?? D.countries[0]
export const roleById = (id: string) => D.roles.find((r: any) => r.id === id)
export const tierOf = (ci: number) => {
  const t = D.certs[ci]?.tier
  return t ? D.tiers.find((x: any) => x.id === t) : null
}
export const tierIndex = (ci: number) => {
  const t = D.certs[ci]?.tier
  return t ? D.tiers.findIndex((x: any) => x.id === t) : -1
}
/** Five small pips for the difficulty tier; none when the roadmap does not score it. */
export const pips = (ci: number) => {
  const i = tierIndex(ci)
  if (i < 0) return ''
  const t = D.tiers[i]
  return `<span class="ui-pips" role="img" aria-label="${esc(t.label)} difficulty" title="${esc(t.label)}: ${esc(t.blurb)}">${[0, 1, 2, 3, 4]
    .map((k) => `<i${k <= i ? ' class="on"' : ''}></i>`)
    .join('')}</span>`
}
export function axisMax(shares: number[]) {
  const top = Math.max(0, ...shares)
  for (const step of [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75]) if (top <= step) return step
  return 1
}
export const isThin = (n: number) => n < 25
export const vendorMap = (c: any) => new Map<number, string>(c.certs.map((x: any) => [x.i, x.v]))
export const topRole = (c: any) =>
  (Object.entries(c.roles) as [string, any][]).sort((a, b) => b[1].n - a[1].n)[0]?.[0] ?? D.roles[0].id
/** A country's flag from its two-letter code: au gives the Australian flag. Any other id gives nothing. */
export const flag = (id: string) =>
  /^[a-z]{2}$/i.test(id) ? String.fromCodePoint(...[...id.toUpperCase()].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : ''
export const flagTag = (id: string) => (flag(id) ? `<i class="dm-flag" aria-hidden="true">${flag(id)}</i>` : '')
/** A country as it reads in a sentence, with its flag kept on the same line as the last word: "Singapore" then the flag. */
export const place = (c: { id: string; inName: string }) => esc(c.inName) + (flag(c.id) ? `&nbsp;${flagTag(c.id)}` : '')
export const ICON = {
  chev: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5"/></svg>',
  tick: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.4 4 5.600 4 9s-1.400 6.600-4 9c-2.600-2.400-4-5.600-4-9s1.400-6.600 4-9z"/></svg>',
  // Up-and-down chevrons: the mark of a control that opens a list of choices.
  updown: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.500 4.500L6 2l2.500 2.500M3.500 7.500L6 10l2.500-2.500"/></svg>',
  // Filled, like tab-bar symbols.
  roles: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 3h6a2 2 0 012 2v1h2.5A2.5 2.5 0 0122 8.500V11H2V8.500A2.5 2.5 0 014.500 6H7V5a2 2 0 012-2zm0 3h6V5H9v1zM2 13h8v1a1 1 0 001 1h2a1 1 0 001-1v-1h8v5.500A2.500 2.500 0 0119.500 21h-15A2.500 2.500 0 012 18.500V13z"/></svg>',
  certs: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 014.9 12l1.600 6.400a.8.8 0 01-1.200.870L12 19.200l-5.300 2.070a.8.8 0 01-1.200-.870L7.100 14A7 7 0 0112 2zm0 3.500a3.500 3.500 0 100 7 3.500 3.500 0 000-7z"/></svg>',
  mine: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a5 5 0 110 10 5 5 0 010-10zm0 12c4.400 0 8 2.200 8 5v1a2 2 0 01-2 2H6a2 2 0 01-2-2v-1c0-2.800 3.600-5 8-5z"/></svg>',
  insights: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 00-4 12.740V17a1 1 0 001 1h6a1 1 0 001-1v-2.260A7 7 0 0012 2zM9 19.500h6V20a2 2 0 01-2 2h-2a2 2 0 01-2-2v-.500z"/></svg>',
}

/* ---- certifications the visitor holds: same storage key as the live site ---- */
const KEY = 'phk.certs.held'
const subs = new Set<() => void>()
export const held = {
  ids(): string[] {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
    } catch {
      return []
    }
  },
  has(id: string) {
    return this.ids().includes(id)
  },
  /** Indexes into D.certs, for the ones this dataset knows. */
  idx(): Set<number> {
    const s = new Set<number>()
    const ids = new Set(this.ids())
    D.certs.forEach((c: any, i: number) => ids.has(c.id) && s.add(i))
    return s
  },
  set(ids: string[]) {
    try {
      localStorage.setItem(KEY, JSON.stringify([...new Set(ids)]))
    } catch {
      /* private mode: marks just won't persist */
    }
    subs.forEach((f) => f())
  },
  toggle(id: string) {
    const ids = this.ids()
    this.set(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
  },
  subscribe(f: () => void) {
    subs.add(f)
  },
}
window.addEventListener('storage', (e) => e.key === KEY && subs.forEach((f) => f()))

/** Toggle a held mark and confirm it in the interface, with a way back. */
export function toggleHeld(ci: number) {
  const c = D.certs[ci]
  const before = held.ids()
  const was = before.includes(c.id)
  held.toggle(c.id)
  toast(was ? `Removed ${c.name}` : `Marked ${c.name} as held`, () => held.set(before))
}

/**
 * How far the held certifications go. An ad "matches" when it names at least
 * one certification the visitor holds; `next` ranks what is missing by how
 * many more ads each one would match.
 */
export function coverage(c: any, heldIdx: Set<number>) {
  const byRole = new Map<number, [number, number]>()
  const gain = new Map<number, number>()
  let matched = 0
  for (const [ri, cs] of c.ads as [number, number[]][]) {
    const hit = cs.some((i) => heldIdx.has(i))
    const e = byRole.get(ri) ?? [0, 0]
    e[1]++
    if (hit) {
      e[0]++
      matched++
    } else for (const i of cs) gain.set(i, (gain.get(i) ?? 0) + 1)
    byRole.set(ri, e)
  }
  return { matched, total: c.ads.length as number, byRole, next: [...gain].sort((a, b) => b[1] - a[1]) }
}

/** Arrow keys move between the buttons of a tab list or segmented control. */
export function arrowKeys(list: HTMLElement | null) {
  list?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    const items = [...list.querySelectorAll<HTMLElement>('button')]
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (i < 0) return
    e.preventDefault()
    const next = items[(i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length]
    next.focus()
    next.click()
  })
}

export const fmtDate = (iso: string | null) => {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m - 1]} ${y}`
}
/** "22–26 Dec 2026", or one date when the sweep was a single day. */
export const dateRange = (a: string | null, b: string | null) => {
  if (!a || !b) return ''
  if (a === b) return fmtDate(a)
  const [ya, ma] = a.split('-')
  const [yb, mb] = b.split('-')
  return ya === yb && ma === mb ? `${Number(a.slice(8))}–${fmtDate(b)}` : `${fmtDate(a)} – ${fmtDate(b)}`
}

/* ---------------------------------------------------------------------------
 * Pieces every design draws the same way.
 * ------------------------------------------------------------------------- */
export interface RowItem {
  i: number
  n: number
  rank: number
  v: string
}
/** A ranked list of certifications. Rows open in place when `detail` is given. */
export function certRows(
  items: RowItem[],
  total: number,
  o: { max?: number; open?: Set<number>; detail?: (ci: number) => string; countLabel?: (n: number) => string; popup?: boolean } = {},
) {
  const max = o.max ?? axisMax(items.map((x) => x.n / total))
  const mine = new Set(held.ids())
  return `<ol class="ui-rows">${items
    .map((x) => {
      const c = D.certs[x.i]
      const t = tierOf(x.i)
      const on = mine.has(c.id)
      const open = !!o.open?.has(x.i)
      return `<li class="ui-row${on ? ' is-held' : ''}${open ? ' is-open' : ''}" data-ci="${x.i}">
        <button type="button" class="ui-rowmain"${o.detail ? ` aria-expanded="${open}"` : o.popup ? ' aria-haspopup="dialog"' : ''}>
          <span class="ui-rank">${x.rank}</span>
          <span class="ui-name"><b>${esc(c.name)}</b><small><span>${esc(x.v)}</span>${t ? `<span class="ui-tier">${pips(x.i)}${esc(t.label)}</span>` : ''}</small></span>
          <span class="ui-val ui-num"><b>${pct(x.n, total)}</b><small>${o.countLabel ? o.countLabel(x.n) : `${x.n} of ${num(total)}`}</small></span>
          <span class="ui-track"><i style="width:${Math.min(100, (x.n / total / max) * 100).toFixed(1)}%"></i></span>
        </button>
        <button type="button" class="ui-held" aria-pressed="${on}" aria-label="${on ? 'Unmark' : 'Mark'} ${esc(c.name)} as held" title="${on ? 'You hold this' : 'I hold this'}">${ICON.tick}</button>
        ${open && o.detail ? `<div class="ui-more">${o.detail(x.i)}</div>` : ''}
      </li>`
    })
    .join('')}</ol>`
}
/** What a certification is, and where else it is asked for. */
export function certAbout(c: any, ci: number, hereRole: string | null) {
  const cert = D.certs[ci]
  const t = tierOf(ci)
  const all = c.certs.find((x: any) => x.i === ci)
  if (!all) return ''
  const rank = c.certs.findIndex((x: any) => x.i === ci) + 1
  const others = all.roles
    .map(([ri, n]: [number, number]) => ({ r: D.roles[ri], n, of: c.roles[D.roles[ri].id].n }))
    .filter((x: any) => x.r.id !== hereRole)
    .sort((a: any, b: any) => b.n / b.of - a.n / a.of || b.n - a.n)
    .slice(0, 5)
  return `<p>${cert.full ? `<b class="ui-strong">${esc(cert.full)}.</b> ` : ''}${
    t
      ? `${esc(t.label)} difficulty, ${cert.level} out of 100 on the roadmap. <a class="ui-link" href="${D.roadmap}/cert/${esc(cert.rid)}/">Open on the roadmap</a>`
      : 'Not scored on the roadmap, which covers technical certifications only.'
  }</p>
  <p>Across all ${esc(c.demonym)} ads, <b class="ui-strong">${all.n}</b> name it (${pct(all.n, c.n)}). That makes it number ${rank} overall.</p>
  ${
    others.length
      ? `<p class="ui-quiet ui-tight">${hereRole ? 'Also asked for in' : 'Asked for in'}</p>
         <div class="ui-flow">${others
           .map((x: any) => `<button type="button" class="ui-tagbtn" data-go-role="${x.r.id}">${esc(x.r.label)} <small>${pct(x.n, x.of)}</small></button>`)
           .join('')}</div>`
      : ''
  }`
}
export interface MiniItem {
  l: string
  n: number
  tag?: string
  sub?: string
  go?: string
}
/** Label, value and a bar: the small ranked lists (issuers, frameworks, places). */
export function miniBars(items: MiniItem[], total: number, fixedMax?: number) {
  const max = fixedMax ?? axisMax(items.map((x) => x.n / total))
  return `<ul class="ui-mini">${items
    .map(
      (x) => `<li>
        <span class="ui-l">${x.go ? `<button type="button" class="ui-plain" data-go-role="${x.go}">${esc(x.l)}</button>` : esc(x.l)}${
          x.tag ? `<span class="ui-tag ui-tag--acc">${esc(x.tag)}</span>` : ''
        }</span>
        <span class="ui-v ui-num">${pct(x.n, total)}<small>${x.n}</small></span>
        <span class="ui-track"><i style="width:${Math.min(100, (x.n / total / max) * 100).toFixed(1)}%"></i></span>
        ${x.sub ? `<span class="ui-sub2">${x.sub}</span>` : ''}
      </li>`,
    )
    .join('')}</ul>`
}
/**
 * The certifications of one issuing body, each with its own count. Long lists
 * show the first eight and a button for the rest, when the page keeps track of
 * which bodies are open; otherwise every certification is shown.
 */
export function bodyTags(list: [number, number][], body: string, open?: Set<string>) {
  const cut = open && !open.has(body) && list.length > 9 ? 8 : list.length
  return (
    list
      .slice(0, cut)
      .map(([i, k]) => `<span class="ui-tag ui-tag--mono">${esc(D.certs[i].name)} <b>${k}</b></span>`)
      .join('') +
    (cut < list.length
      ? `<button type="button" class="ui-tag ui-tag--more" data-body-more="${esc(body)}">+${list.length - cut} more</button>`
      : open?.has(body) && list.length > 9
        ? `<button type="button" class="ui-tag ui-tag--more" data-body-more="${esc(body)}">Show fewer</button>`
        : '')
  )
}
/** The four supporting sections of a role, as { title, lead, body }. */
export function roleSections(c: any, roleId: string, o: { allBodies?: boolean; openBodies?: Set<string> } = {}) {
  const r = c.roles[roleId]
  if (!r) return []
  const out: { id: string; title: string; lead: string; body: string }[] = []
  if (r.bodies.length) {
    const list = (o.allBodies ? r.bodies : r.bodies.slice(0, 5)).map(([v, n, cs]: any) => ({
      l: v,
      n,
      sub: bodyTags(cs, v, o.openBodies),
    }))
    out.push({
      id: 'bodies',
      title: 'Issuing bodies',
      lead: `${r.bodies[0][0]} leads`,
      body:
        miniBars(list, r.n) +
        (r.bodies.length > 5
          ? `<button type="button" class="ui-pill ui-pill--sm ui-gap" data-act="bodies">${o.allBodies ? 'Show fewer' : `Show all ${r.bodies.length}`}</button>`
          : ''),
    })
  }
  if (r.frameworks.length)
    out.push({
      id: 'frameworks',
      title: 'Frameworks named',
      lead: `${r.frameworks[0][0]}, ${pct(r.frameworks[0][1], r.n)}`,
      body: miniBars(r.frameworks.slice(0, 7).map(([l, n]: any) => ({ l, n })), r.n),
    })
  if (r.gates.length)
    out.push({
      id: 'gates',
      title: 'Clearance and citizenship',
      lead: `${r.gates[0][0]}, ${pct(r.gates[0][2], r.n)}`,
      body: miniBars(r.gates.map(([l, , n]: any) => ({ l, n })), r.n),
    })
  if (r.states.length) {
    const natl = new Map<string, number>(c.states)
    const states = r.states.slice(0, 6).map(([s, n]: [string, number]) => {
      const idx = n / r.n / ((natl.get(s) ?? 0) / c.n || 1)
      return { l: s, n, tag: n < 3 ? undefined : idx >= 1.5 ? 'more than usual' : idx <= 0.67 ? 'less than usual' : undefined }
    })
    out.push({ id: 'states', title: 'Where the jobs are', lead: `${states[0].l}, ${pct(states[0].n, r.n)}`, body: miniBars(states, r.n) })
  }
  return out
}
/** "My certs": the chips, the add field, what to get next, and where you stand. */
export function mineParts(c: any, addQ: string) {
  const mine = held.idx()
  const cov = coverage(c, mine)
  const vend = vendorMap(c)
  const q = addQ.trim().toLowerCase()
  const sugg = q
    ? D.certs
        .map((m: any, i: number) => ({ m, i }))
        .filter(({ m, i }: any) => !mine.has(i) && `${m.name} ${m.full ?? ''}`.toLowerCase().includes(q))
        .slice(0, 6)
    : []
  const popular = c.certs.filter((x: any) => !mine.has(x.i)).slice(0, 7)
  const maxGain = cov.next[0]?.[1] ?? 1
  const roles = [...cov.byRole].map(([ri, [m, t]]) => ({ r: D.roles[ri], m, t })).sort((a, b) => b.m - a.m || b.t - a.t)
  return {
    cov,
    count: mine.size,
    chips: mine.size
      ? `<div class="ui-flow ui-heldchips">${[...mine]
          .map((i) => `<button type="button" class="ui-tagbtn ui-tagbtn--on" data-unhold="${i}" aria-label="Remove ${esc(D.certs[i].name)}">${esc(D.certs[i].name)} <span aria-hidden="true">×</span></button>`)
          .join('')}</div>`
      : `<p class="ui-empty">Add what you hold to see which ads you already match, and which certification would open the most doors next.</p>`,
    add: `<div class="ui-add">
        <input class="ui-input" type="search" id="ui-add-q" placeholder="Add a certification" value="${esc(addQ)}" autocomplete="off" aria-label="Add a certification you hold" />
        ${
          sugg.length
            ? `<ul class="ui-sugg">${sugg
                .map(({ m, i }: any) => `<li><button type="button" data-hold="${i}"><span>${esc(m.name)}</span><small>${esc(m.full ?? vend.get(i) ?? '')}</small></button></li>`)
                .join('')}</ul>`
            : q
              ? '<p class="ui-quiet ui-gap">No certification in these ads matches that.</p>'
              : ''
        }
      </div>
      <div class="ui-flow ui-gap"><span class="ui-quiet">Most asked for</span>${popular
        .map((x: any) => `<button type="button" class="ui-tagbtn" data-hold="${x.i}">+ ${esc(D.certs[x.i].name)}</button>`)
        .join('')}</div>`,
    next: cov.next.length
      ? `<ol class="ui-next">${cov.next
          .slice(0, 6)
          .map(
            ([i, g]) => `<li>
              <span><b>${esc(D.certs[i].name)}</b><small><span>${esc(vend.get(i) ?? '')}</span>${tierOf(i) ? `<span class="ui-tier">${pips(i)}${esc(tierOf(i).label)}</span>` : ''}</small></span>
              <span class="ui-gain ui-num">+${g} ads</span>
              <button type="button" class="ui-pill ui-pill--sm" data-hold="${i}">I hold this</button>
              <span class="ui-track"><i style="width:${((g / maxGain) * 100).toFixed(1)}%"></i></span>
            </li>`,
          )
          .join('')}</ol>`
      : '<p class="ui-empty">You already match every ad that names a certification.</p>',
    stand: `<p class="ui-bigstat"><b class="ui-num">${pct(cov.matched, cov.total)}</b>${num(cov.matched)} of the ${num(cov.total)} ads that name a certification name one you hold.</p>
      ${miniBarsRaw(roles.map((x) => ({ l: x.r.label, n: x.m, of: x.t, go: x.r.id })))}`,
  }
}
/** Like miniBars, but each row has its own total (matched of that role's ads). */
function miniBarsRaw(items: { l: string; n: number; of: number; go?: string }[]) {
  return `<ul class="ui-mini">${items
    .map(
      (x) => `<li>
        <span class="ui-l">${x.go ? `<button type="button" class="ui-plain" data-go-role="${x.go}">${esc(x.l)}</button>` : esc(x.l)}</span>
        <span class="ui-v ui-num">${pct(x.n, x.of)}<small>${x.n} of ${x.of}</small></span>
        <span class="ui-track"><i style="width:${x.of ? ((x.n / x.of) * 100).toFixed(1) : 0}%"></i></span>
      </li>`,
    )
    .join('')}</ul>`
}
/** The role chooser: search plus roles grouped by family. */
export function roleOptions(c: any, q: string, current: string | null) {
  q = q.trim().toLowerCase()
  return (
    D.bands
      .map((b: any) => {
        const rs = D.roles.filter((r: any) => r.band === b.id && (!q || `${r.label} ${r.blurb} ${r.short}`.toLowerCase().includes(q)))
        if (!rs.length) return ''
        return `<p class="ui-band" style="--c:var(--band-${b.id})"><i></i>${esc(b.label)}</p>${rs
          .map((r: any) => {
            const s = c.roles[r.id]
            return `<button type="button" class="ui-opt${s ? '' : ' is-empty'}" data-role="${r.id}" aria-current="${r.id === current}"${s ? '' : ' disabled'}>
              <span><b>${esc(r.label)}</b><small>${esc(r.blurb)}</small></span>
              <span class="ui-n">${s ? s.n : 0}<small>ads</small></span></button>`
          })
          .join('')}`
      })
      .join('') || '<p class="ui-quiet ui-gap">No role matches that.</p>'
  )
}

/* ---------- insights: sentences written from the counts ---------- */
const andList = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
/** "about one ad in four", for a share that is easier to picture as a fraction. */
const oneIn = (k: number, n: number) => {
  const r = Math.round(n / k)
  const words = ['', '', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
  return r <= 1 ? 'almost every ad' : `about one ad in ${words[r] ?? r}`
}
/** What each kind of rule is called on the page. */
const BAR_LABEL: [string, string][] = [
  ['citizen', 'Citizens only'],
  ['clearance', 'Security clearance needed'],
  ['resident', 'Citizen or permanent resident'],
  ['rights', 'Existing work rights'],
  ['none', 'No rule stated'],
]

/**
 * The Insights view for one country: findings, what the ads say to someone
 * applying from abroad, and the lists behind both.
 *
 * Every sentence is assembled here from the country's counts, and a finding
 * that the counts cannot support is left out, not padded. Nothing is written
 * per country, so the view keeps up with the data by itself.
 */
export function insightsParts(c: any) {
  const N: number = c.n
  const ins = c.ins
  const b = (s: unknown) => `<b>${esc(s)}</b>`
  const roles = (Object.entries(c.roles) as [string, any][])
    .map(([id, r]) => ({ id, label: roleById(id).label as string, hard: ins.byRole[id]?.[0] ?? 0, ...r }))
    .sort((x, y) => y.n - x.n)
  const name = (x: any) => D.certs[x.i].name as string
  const top = c.certs.slice(0, 5)
  const hard: number = ins.bars.citizen + ins.bars.clearance + ins.bars.resident
  const open: number = ins.bars.none
  const big = roles.filter((r) => !isThin(r.n))
  const roleChips = (rs: typeof roles) =>
    `<div class="dm-ins__go">${rs
      .map((r) => `<button type="button" class="ui-tagbtn" data-go-role="${r.id}">${esc(r.label)} <small>${num(r.n)}</small></button>`)
      .join('')}</div>`

  /* ---- findings ---- */
  const items: { title: string; body: string }[] = []
  if (roles.length) {
    const [r1, r2, r3] = roles
    items.push({
      title: `${r1.label} has the most ads`,
      body:
        `<p>${b(num(r1.n))} of the ${num(N)} ads (${pct(r1.n, N)}) are for ${esc(r1.label)}.` +
        (r2 ? ` ${esc(r2.label)} (${num(r2.n)})${r3 ? ` and ${esc(r3.label)} (${num(r3.n)})` : ''} ${r3 ? 'come' : 'comes'} next.` : '') +
        `</p>${roleChips(roles.slice(0, 3))}`,
    })
  }
  if (top.length) {
    items.push({
      title: `${name(top[0])} is the certification named most`,
      body:
        `<p>${b(pct(top[0].n, N))} of ads name ${esc(name(top[0]))}.` +
        (top.length > 1 ? ` After it: ${andList(top.slice(1).map((x: any) => `${esc(name(x))} (${pct(x.n, N)})`))}.` : '') +
        ` ${pct(c.withCert, N)} of ads name at least one certification, so ${pct(N - c.withCert, N)} name none.</p>`,
    })
  }
  const early = c.certs.filter((x: any) => tierIndex(x.i) >= 0 && tierIndex(x.i) <= 1).slice(0, 3)
  const j = ins.junior
  if (early.length || j.n) {
    const tiers = D.tiers.slice(0, 2).map((t: any) => String(t.label).toLowerCase())
    items.push({
      title: 'Starting out',
      body:
        '<p>' +
        (early.length
          ? `At ${andList(tiers)} level the ads name ${andList(early.map((x: any) => `${esc(name(x))} (${pct(x.n, N)})`))} most. `
          : '') +
        (j.n
          ? `${b(num(j.n))} ${j.n === 1 ? 'ad is' : 'ads are'} titled for graduates, interns or juniors (${pct(j.n, N)})` +
            (j.roles.length ? `, mostly ${andList(j.roles.slice(0, 2).map(([id]: [string]) => esc(roleById(id).label)))}.` : '.')
          : 'No ad read is titled for graduates, interns or juniors.') +
        '</p>',
    })
  }
  if (c.states.length) {
    const [s1, s2, s3] = c.states
    const located = c.states.reduce((t: number, s: [string, number]) => t + s[1], 0)
    items.push({
      title: `${s1[0]} has the most ads`,
      body:
        `<p>${b(pct(s1[1], N))} of ads are in ${esc(s1[0])}` +
        (s2 ? `${s3 ? ',' : ' and'} ${pct(s2[1], N)} in ${esc(s2[0])}` : '') +
        (s3 ? ` and ${pct(s3[1], N)} in ${esc(s3[0])}` : '') +
        '.' +
        (located < N ? ` ${num(N - located)} ads do not say where the job is.` : '') +
        '</p>',
    })
  }
  if (big.length >= 2) {
    const by = [...big].sort((x, y) => y.withCert / y.n - x.withCert / x.n)
    const hi = by[0]
    const lo = by[by.length - 1]
    items.push({
      title: 'Where a certification counts most',
      body: `<p>${b(pct(hi.withCert, hi.n))} of ${esc(hi.label)} ads name a certification, the most of any role with 25 or more ads. ${esc(lo.label)} is lowest, at ${pct(lo.withCert, lo.n)}.</p>${roleChips([hi, lo])}`,
    })
  }
  if (c.frameworks.length) {
    const f = c.frameworks.slice(0, 3)
    items.push({
      title: 'Frameworks to know',
      body:
        `<p>${b(f[0][0])} is named in ${pct(f[0][1], N)} of ads` +
        (f.length > 1 ? `, then ${andList(f.slice(1).map(([l, n]: [string, number]) => `${esc(l)} (${pct(n, N)})`))}` : '') +
        '.</p>',
    })
  }

  /* ---- applying from abroad ---- */
  const bars = BAR_LABEL.filter(([k]) => ins.bars[k] > 0).map(([k, l]) => ({ l, n: ins.bars[k] as number }))
  const lead =
    hard || ins.bars.rights
      ? `<p>${b(num(hard))} of the ${num(N)} ads (${pct(hard, N)}) are only for citizens, permanent residents or people who hold a security clearance.` +
        (ins.bars.rights ? ` ${num(ins.bars.rights)} more ask for work rights you already hold.` : '') +
        ` The other ${b(num(open))} (${pct(open, N)}) state no rule.</p>`
      : `<p>None of the ${num(N)} ads read states a citizenship, residency or clearance rule.</p>`
  const openness = big.filter((r) => r.n).map((r) => ({ ...r, share: r.hard / r.n }))
  const fewest = [...openness].sort((x, y) => x.share - y.share || y.n - x.n).slice(0, 3)
  const most = [...openness].filter((r) => r.hard > 0).sort((x, y) => y.share - x.share).slice(0, 3)
  const roleShare = (rs: typeof openness) => andList(rs.map((r) => `${esc(r.label)} (${pct(r.hard, r.n)})`))
  const byRule =
    // Only worth comparing roles when rules are common enough to differ between them.
    hard / N >= 0.05 && openness.length >= 2 && most.length >= 2
      ? `<dl class="dm-ins__pairs">
          ${most.length ? `<div><dt>Roles with the most rules</dt><dd>${roleShare(most)}</dd></div>` : ''}
          <div><dt>Roles with the fewest</dt><dd>${roleShare(fewest)}</dd></div>
        </dl>
        <p class="ui-quiet dm-ins__fine">Share of each role's ads that are closed to people without citizenship, residency or a clearance. Roles with 25 or more ads.</p>`
      : ''
  const openCerts: [number, number][] = ins.openCerts.slice(0, 5)
  const certLine = openCerts.length
    ? `<p class="dm-ins__lbl">Named most in the ${num(open)} ads that state no rule</p>
       <div class="dm-ins__tags">${openCerts.map(([i, n]) => `<span class="ui-tag ui-tag--mono">${esc(D.certs[i].name)} <b>${pct(n, open)}</b></span>`).join('')}</div>`
    : ''
  // What to do with it: each line appears only when the counts behind it exist.
  const todo: string[] = []
  if (hard / N >= 0.15)
    todo.push(
      `Read the citizenship line before anything else: ${oneIn(hard, N)} is closed whatever your skills${most.length ? `, most often ${esc(most[0].label)}` : ''}.`,
    )
  else if (hard) todo.push(`Few ads carry a rule here (${pct(hard, N)}), so most of the market is at least open to an application.`)
  const openRoles = roles.map((r) => ({ ...r, free: r.n - r.hard - (ins.byRole[r.id]?.[1] ?? 0) })).sort((x, y) => y.free - x.free).slice(0, 2)
  if (openRoles.length && openRoles[0].free)
    todo.push(`Most ads with no stated rule are for ${andList(openRoles.filter((r) => r.free).map((r) => `${esc(r.label)} (${num(r.free)})`))}.`)
  if (openCerts.length)
    todo.push(
      `${esc(D.certs[openCerts[0][0]].name)} is the certification those ads name most` +
        (early.length ? `; at ${String(D.tiers[0].label).toLowerCase()} or ${String(D.tiers[1].label).toLowerCase()} level it is ${esc(name(early[0]))}` : '') +
        '.',
    )
  if (j.n) todo.push(`${num(j.n)} graduate, intern or junior ${j.n === 1 ? 'ad' : 'ads'}${j.hard ? `, ${num(j.hard)} of them closed by a citizenship or clearance rule` : ', none with a citizenship or clearance rule'}.`)
  const abroad =
    lead +
    (bars.length > 1 ? miniBars(bars, N, 1) : '') +
    byRule +
    certLine +
    (todo.length ? `<p class="dm-ins__lbl">What to do with this</p><ul class="dm-ins__todo">${todo.map((t) => `<li>${t}</li>`).join('')}</ul>` : '') +
    `<p class="ui-note dm-ins__note"><strong>No rule stated is not an offer to sponsor.</strong> It means the ad does not rule you out in writing. Visas and sponsorship are not in the ads: check them with the employer and the country's immigration authority.</p>`

  /* ---- the lists behind it ---- */
  const sections: { title: string; lead: string; body: string }[] = []
  if (roles.length)
    sections.push({
      title: 'Roles with the most ads',
      lead: `${roles[0].label}, ${pct(roles[0].n, N)}`,
      body: miniBars(roles.slice(0, 6).map((r) => ({ l: r.label, n: r.n, go: r.id })), N),
    })
  if (top.length)
    sections.push({
      title: `Top ${top.length === 5 ? 'five' : top.length} certifications`,
      lead: `${name(top[0])}, ${pct(top[0].n, N)}`,
      body: miniBars(top.map((x: any) => ({ l: name(x), n: x.n })), N),
    })
  if (c.states.length)
    sections.push({
      title: 'Where the jobs are',
      lead: `${c.states[0][0]}, ${pct(c.states[0][1], N)}`,
      body: miniBars(c.states.slice(0, 6).map(([l, n]: [string, number]) => ({ l, n })), N),
    })
  if (c.frameworks.length)
    sections.push({
      title: 'Frameworks named',
      lead: `${c.frameworks[0][0]}, ${pct(c.frameworks[0][1], N)}`,
      body: miniBars(c.frameworks.slice(0, 5).map(([l, n]: [string, number]) => ({ l, n })), N),
    })
  return { items, abroad, sections, topRole: roles[0], topCert: top[0] ? name(top[0]) : null, topCertN: top[0]?.n ?? 0, open, hard }
}
