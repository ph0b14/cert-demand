# Manual posting capture

How a job posting becomes a row in `data/demand/<country>/postings.json`.

Collection is **manual and human-paced** — a person reads a posting in their own
browser and the page's own text is matched against a published dictionary. There
is no crawler, no queue, and no bulk download. That is a deliberate constraint,
not a limitation to engineer around: LinkedIn, SEEK and Indeed all prohibit
automated collection, and a dataset nobody else can reproduce would undermine
the certification scores it sits next to.

## What gets stored, and what does not

**Stored:** the posting URL, title, employer, location, work type, advertised
salary when published, how long it had been live, the matched certifications,
clearance and frameworks, and a short quoted snippet around each match.

**Not stored:** the ad text. Job ads are the advertiser's copyright. The snippet
is a few words either side of a match, kept so a reader can see the context a
count came from — the same job the `sources` array does on a certification.

Because the URL is stored, any row can be checked against the live posting while
it is up. Rows outlive the ads, so a row is a claim about what an ad said on
`capturedAt`, not a link that will always resolve.

## The dictionary

`data/demand/patterns.json` holds every pattern: certifications (with the
roadmap id where one exists), Australian vetting levels, and frameworks.
Improving a pattern improves every future capture, and the file is reviewable on
its own — someone who thinks a count is wrong can look at exactly what matched.

Two cases it handles deliberately:

- **Frameworks are not certifications.** "Experience with ISO 27001" is not
  "holds ISO 27001 Lead Auditor". They are separate lists.
- **Ambiguity is flagged, not guessed.** `CISA` is both an ISACA certification
  and the US cyber agency. The entry carries a `note` saying to review each hit.

## Capturing

With a SEEK posting open, in the browser console or via tooling:

**First time per browser profile** — load the dictionary and the capture
function into `localStorage` for the `au.seek.com` origin. (Generated from
`patterns.json`; regenerate whenever that file changes.)

**Per posting** — one line:

```js
eval(localStorage.getItem('phk_cap'))
```

It returns a record ready to append to `postings.json`. Add `role` by hand: the
classifier is a judgement call and a wrong title-to-role mapping is invisible
once it is aggregated.

### A bug worth remembering

The first version read the ad with `textContent`. That concatenates block
elements with no separator, so a bulleted list of certifications arrives as
`...ISC2 CCSPISACA Cloud+...` and every `\b`-anchored pattern silently misses.
It cost one real certification on the first ad that had a list. The extractor
now uses `innerText`. Records carry `extractor: 2`; anything captured under
`extractor: 1` should be re-captured rather than trusted.

This is the failure mode to watch for generally — the extractor does not report
what it failed to find, so it has to be checked against ads read by eye.

## Classifying the role

Role ids match `src/lib/mockDemand.ts`. Where a role maps onto a roadmap domain
the ids are kept the same, including `forensics` and `incident-response`, which
are separate roles: AU ads say "DFIR" loosely, but incident response is roughly
twice the volume and the two ask for different credentials.

## Aggregating

`postings.json` is the record of fact. Everything the site shows is derived from
it, so a correction to a posting flows through without the aggregate being
edited by hand. Until the sample is large enough to mean anything, the page must
say so — a per-role `n` next to every percentage, and no national claims at all
below a few hundred postings per role.

---

# Runbook: refreshing the dataset

Collection is a recurring task, not a one-off. This section is what a later
session needs to resume without rediscovering it.

## The loop

1. **List the page's job ids**, then filter against what is already collected —
   never open an advert twice.

   ```js
   // SEEK results page
   [...document.querySelectorAll('a[href*="/job/"]')]
     .map(a => (a.getAttribute('href') || '').match(/^\/job\/(\d+)/))
     .filter(Boolean).map(m => m[1])
     .filter((v, i, a) => a.indexOf(v) === i).join(' ')
   ```

   ```bash
   python3 -c "
   import json
   have = {r['id'].split('-',1)[1] for r in json.load(open('data/demand/au/postings.json')) if r['source']=='seek'}
   ids = '<paste ids>'.split()
   print(' '.join(i for i in ids if i not in have))"
   ```

2. **Open each advert and capture.** The harness lives in the origin's
   `localStorage`, so it survives tab closure but is per-site — SEEK and
   LinkedIn each hold their own copy.

   | key | what it is |
   |---|---|
   | `phk_pat` | the term dictionary, mirroring `data/demand/patterns.json` |
   | `phk_cap2` | the capture function; appends one row to `phk_rows` |
   | `phk_cap3` | LinkedIn only — wraps `phk_cap2` and repairs the title |
   | `phk_rows` | rows captured so far this batch |

   ```js
   localStorage.setItem('phk_rows','[]'); eval(localStorage.getItem('phk_cap2'))  // first advert
   eval(localStorage.getItem('phk_cap2'))                                          // each one after
   ```

3. **Dump the batch** as pipe-delimited rows, **exactly ten fields**:

   `id|state|certs|clearance|residency|frameworks|generic|bodyChars|employer|title`

   ```js
   JSON.parse(localStorage.getItem('phk_rows')).map(r => [
     r.id, r.state || '', r.certs.map(c => c.id).join(','),
     (r.clearance && r.clearance.id) || '', (r.residency && r.residency.id) || '',
     r.frameworks.join(','), r.genericCert ? 'G' : '',
     r.bodyChars, r.employer, r.title,
   ].join('|')).join('\n')
   ```

   A row with nine fields is padded from the right and silently shifts
   `bodyChars` into `generic`. Count the pipes.

4. **Merge, classify, build** — after *every* batch, so the live page fills as
   you work rather than in one lump at the end.

   ```bash
   python3 scripts/demand-merge.py <batch>.psv
   node scripts/classify-roles.mjs
   npm run build
   ```

## What counts as a certification

Every one an advert names, technical or not. The roadmap covers technical
certifications only; this site reports what employers write. After each hunt,
read what is still unnamed on lines that name a certification, and add it to
`patterns.manual.json`, including names written out in full ("Microsoft Security
Operations Analyst" is SC-200). A standard mentioned as a framework is not a
certification. Leave out only what cannot be identified, and never guess an
issuing body.

## Where the postings actually are

**LinkedIn personalises page one to the signed-in profile.** Searching by role
returns the same handful of adverts matched to that person, whatever the terms.
Paginate — `&start=75`, `125`, `175`, `225`:

| | new rows | already held |
|---|---|---|
| `start=0` | ~2 | ~10 |
| `start=75`+ | ~9 | ~1 |

SEEK paginates with `?page=N` and does not personalise, but its deep pages
dilute badly: by page 7 the results are Linux sysadmins, help desk, a cyber
*underwriter* and, once, a Director of Human Resources. Every one of those
adverts contains the phrase "cyber security" somewhere.

**Indeed** serves a Cloudflare "Additional Verification Required" interstitial.
Do not work around it: ask the owner to clear it in the browser, then carry on
at reading speed.

### Thailand

| board | how to search | notes |
|---|---|---|
| JobsDB | `th.jobsdb.com/<role>-jobs?page=N` | SEEK's platform, same selectors |
| LinkedIn | `/jobs/search-results/?keywords=<role>&geoId=105146118&start=N` | ids are in `componentkey="job-card-component-ref-<id>"`; security titles last to about `start=125` |
| JobTopGun | `jobtopgun.com/en/jobs?keywords=<role>`, then `?page=N` | Thai security firms that post nowhere else |
| JobBKK | `jobbkk.com/jobs/lists/N/หางาน,<role>,ทุกจังหวัด,ทั้งหมด.html` | most of the SOC analyst adverts; stop before the contact section |
| JobThai | `jobthai.com/en/jobs?keyword=<role>&page=N` | |
| Indeed | `th.indeed.com` | needs the owner to clear the human check first |
| Blognone Jobs | `jobs.blognone.com/search?q=security` | a handful |
| Company career pages | see below | ids are `careers-<company>-<slug>`, `source: "careers"` |

### Myanmar

The market is small: a full sweep on 2026-12-27 counted 14 adverts. Much of
Myanmar's hiring is posted as pictures on Facebook, TikTok and Instagram, which
are not read.

| source | how to search | notes |
|---|---|---|
| JobNet | `jobnet.com.mm/jobs?kw=<role>`; further pages are a postback, `__doPostBack('ctl00$BodyPlaceHolder$pagerControl','N')` | the advert is `.job-details__wrapper-left`; the employer and region are in the page's JobPosting block, which is not valid JSON. Closed adverts stay readable, with `datePosted` and `validThrough` |
| LinkedIn | `/jobs/search-results/?keywords=<role>&geoId=104136533` | about 50 jobs across every security search; results include Yemen, Peru and Germany, so check the place |
| Employers' own pages | Kernellix `/hiring/`, RITZ (a PDF the owner links), BIM Group | ids are `careers-<company>-<slug>`. A PDF is read on screen and its lines typed in, with `bodyChars: null` and a `provenance` |

Checked and empty: MyJobs (`myjobs.com.mm`, no `www`), Alote (guards and
drivers), Global Technology's careers site, JobExpress, TalentShowOff.

- One page listing several grades of one job with one shared line about
  certifications is one advert (Kernellix).
- An advert that has closed is counted only when it was posted in the last
  twelve months; record `posted` and `closed` on the row.
- The capture script is installed per site by pasting it into a temporary text
  box. The local receiver cannot be used: Chrome holds the request for a
  local-network permission prompt.
- On LinkedIn the page's own rules forbid `eval` inside stored code. Run each
  stored snippet at the top level, one call each.
- "Myanmar Citizens Bank" is not a nationality rule.

### Singapore

First hunt 2026-12-27: 2,083 adverts read, 1,362 counted. Singapore is the
largest market so far: JobStreet alone lists about 1,500 results for "cyber
security" and roughly half the titles are security work.

| source | how to search | notes |
|---|---|---|
| JobStreet | `sg.jobstreet.com/<role>-jobs`, then the page's own Next link | SEEK's platform, same selectors, ids are `jobstreet-<n>`. The advert is in the page source of `/job/<n>` |
| LinkedIn | `/jobs/search-results/?keywords=<role>&geoId=102454443` | 25 cards a page; the Next button has no label, only the text "Next" |
| Careers@Gov | `jobs.careers.gov.sg/?s=<word>`, then "Next page" | every ministry and agency except GovTech's own feed. Ids are `careers-gov-<n>` from `/jobs/hrp/<n>/…`. The advert is in the page source; keep what lies between "What the role is" and "About your application process" |
| GovTech | Greenhouse feed `govtech` | the same jobs appear on Careers@Gov under `/jobs/greenhouse/<n>`, so those links are skipped there |
| Employer feeds | Greenhouse, Ashby, SmartRecruiters, Amazon | Binance, OKX, Airwallex, Cloudflare and others; see "Employer and recruiter sites" |

- **Timers stop in a background tab.** After five minutes hidden, Chrome runs a
  page's timers once a minute, and a reader left running in a tab that is not
  in front crawls. Sleep through a Web Worker instead: a worker's timers are
  not slowed. Every runner on every site does this now.
- **List pages want real clicks.** Fetching JobStreet's result pages from a
  script was refused with 429 on the third page at four seconds apart. Clicking
  the page's own Next link, in the tab or in a same-site frame, is not.
- **JobStreet stops a fast read.** Adverts were fetched one every 9 seconds, then
  6.5. After about 400 the site began answering with Cloudflare's "Just a
  moment" check, in bursts, and kept doing so at one every 15 seconds. The read
  was stopped at 458 of 753. The check is not worked around, and opening the
  same adverts another way after it has appeared is working around it. The
  owner reloaded the site to clear it, and the other 294 were then read at one
  every 15 seconds without a single refusal. So: read JobStreet at one every 15
  seconds from the start (about 75 minutes for 300), stop on two refusals in a
  row, and ask the owner to clear the check.
- **LinkedIn shows 1,000 results a search and no more.** "Cyber security" filled
  all 40 pages. "IT audit", "identity access management", "data protection
  officer", "DevSecOps" and "threat intelligence" each reached adverts the first
  search never showed; "information security", "SOC analyst", "penetration
  tester", "GRC" and "cloud security" added almost nothing. A search is stopped
  after three pages in a row with fewer than two new security titles.
- **Check the copy of the capture script on each site.** LinkedIn still held the
  script from the Thailand hunt, patched in place, without the rule that
  Singapore has no states; 61 rows came back marked "SA". Paste the current
  script on every site at the start of a hunt, and after merging confirm no
  Singapore row has a state.
- Singapore's clearance categories are in the dictionary as Cat 1 and Cat 2.
- **Stop a search when it runs dry.** JobStreet answers "security consultant"
  with thousands of results sorted by relevance. Walk a search until three
  pages in a row bring fewer than three new security titles, then move on.
- **The title gate needs a second rule for guards.** "Security Officer",
  "Security Systems Engineer" (CCTV) and airport security pass any gate that
  looks for the word "security". A title is read when it names the field
  (cyber, information, cloud, application … security) or when it has none of
  the guarding words.
- `it risk` matches "Cred**it risk**". Write `\bit risk`.
- **Citizenship rules belong to a country** (`in` in the dictionary). "Singapore
  Citizenship is required" was first counted as Australian citizenship, because
  the rule for "citizenship is required" dated from when Australia was the only
  country. Singapore has two: citizens only, and citizen or PR.
- A title can carry the rule: "Security Engineer (Singaporean Only)". From
  harness 8 a title that talks about credentials or citizenship is kept as a
  line.

Not used in Singapore:

- **MyCareersFuture**: its terms say no part of the site may be "stored in a
  retrieval system" without written permission.
- **Indeed** (`sg.indeed.com`): after the owner cleared the human check, the
  results page carried a card no visitor can see, with a made-up id, that
  exists to catch automated readers. Eight adverts had been read by then and
  are kept; nothing more was read, and the trap was not worked around.
- **Jora Singapore** has closed.
- **Careers@Gov in a frame**: the site forbids framing, so adverts are fetched
  one at a time instead.
- **Workday sites** (DBS, Singtel, UOB, PayPal, CrowdStrike) answered 429 to a
  single request each.

Not used: **WorkVenture**, whose site notice does not permit extracting or
compiling its listings, and **Jooble**, whose terms forbid any automated process
from accessing or copying the site. A cleared human check does not change that.

**Company career pages.** The large employers post the same adverts to JobsDB
and LinkedIn. The local security firms do not: Secure-D, Siam Thanat Hack,
ALPHASEC and DataX are worth reading on every hunt. Three rules:

- Check the date in the page source first. Cybertron's pages say "join us" and
  were last edited in July 2022, and i-secure's list is about as old. Neither
  is counted.
- An advert with no description is skipped (G-Able's Workday listings).
- Workday sites get one page at a time in the browser. Querying many at once was
  answered with 429, and every zero it returned was a refusal, not a result.

When the career page and the board copy are the same job, pair them under
`sameJob` in `reviewed.json` and keep whichever says more.

Search by role, in English and Thai. Never search by certification or framework
name: it finds adverts *because* they name the thing being counted.

Load pages at reading speed. Rapid in-page fetches to JobsDB were answered with
429, and a fetch that does not check the status records the refusal as "no
advert" — which is how a rate limit was once mistaken for the end of the results.

LinkedIn's Thailand search includes jobs elsewhere. One advert was for an air
force base in Louisiana, so check any advert with no Thai location.

The same job is often on four boards under an English name, a Thai name and a
trading name (Makro PRO / CP Axtra / Lotus's). `classify-roles.mjs` matches on
shared text; pairs it cannot see go in `sameJob` in `reviewed.json`.

## After every hunt

1. **Read every counted title**, by role. The title gate keeps out most of what
   is not security work, but guarding, campus and roadside "incident response"
   adverts use the same words. Record the call in `reviewed.json` with a reason;
   dropping one copy of an advert drops them all.
2. **Read every certification match with no credential wording near it.** Known
   traps: "AWS security" is usually a skill, GSOC a Global Security Operations
   Centre, GRID the electricity grid, "CISA KEV" the US agency, "SANS Top 25" a
   list, and SABSA or TOGAF a framework.
3. Fix the rule, not the row: edit `patterns.manual.json`, run `npm run dict`,
   then `--rescan` both countries and read what each one lost and gained.

## Never write a row you have not just read back

Every field in a batch file must be copied from a `phk_rows` dump taken in the
same session. Do not reconstruct an id, an employer or a `bodyChars` from the
tab title, from a screenshot, or from memory of what the capture printed.

This has gone wrong twice. Once an invented posting id (`li-4497575843`) entered
the file and had to be deleted and re-collected; once an employer and body
length were written from memory and were both wrong. The capture line that
prints after each advert shows only the title, state and certifications — it is
a progress indicator, **not** the row. Dump before you write.

A quick audit for ids that do not resolve:

```bash
python3 -c "
import json
rows = json.load(open('data/demand/au/postings.json'))
print(len(rows), 'rows;', len({r['id'] for r in rows}), 'distinct ids')"
```

## Finding what is new since the last hunt

Do not re-walk the paged results on a return visit. Sort by date instead and
stop at the first advert already in the file:

- SEEK: `https://au.seek.com/cyber-security-jobs?sortmode=ListedDate`
- LinkedIn: add `&sortBy=DD&f_TPR=r86400` (past 24 hours; `r604800` for a week)

On the first run of this, twelve of twelve SEEK adverts and six of eight
LinkedIn adverts were new — a far better hit rate than any deep page.

What the second run (2026-12-27, two days after the first) added to that:

- **A return visit only adds.** Rows already held are never re-read, so an
  advert that has since been taken down stays in the dataset as it was read.
- **Jora cannot be checked by id.** It gives the same job a new id each time it
  re-lists it: none of 348 date-sorted adverts matched a held id, and about
  three in four were jobs already held. Read the result cards' title and
  company (`.job-card`, `.job-company`), match those against held rows, and
  open only what is left. Search with `&st=date&a=3d`; the advert is
  `#job-description-container`, with `h1`, `.company` and `.location`.
- **LinkedIn's "past 3 days" is one pool.** Every keyword returned the same
  adverts, so one search paged to the end (`&sortBy=DD&f_TPR=r259200&start=N`)
  is enough. Set `phk_country` before capturing: it is shared by every country
  read on that site.
- **Lists of ids come back as an array of short strings**, not through the
  clipboard, which the owner may be using. Only captured rows need the
  clipboard, and each paste is checked for length before it is trusted.
- JobsDB, JobThai, JobTopGun and the NSW board held nothing new that was
  security work. Indeed showed its human check and was left for the owner.

## Reading titles before opening adverts

On a deep SEEK results page most adverts are not security-practitioner work, so
read the titles first and open only what is worth opening — page 9 of
`cyber-security-jobs` yielded three usable adverts out of thirty-two.

```js
[...document.querySelectorAll('article')].map(a => {
  const l = a.querySelector('a[href*="/job/"]')
  const m = (l?.getAttribute('href') || '').match(/^\/job\/(\d+)/)
  if (!m) return null
  // The anchor's own text is empty; the title is the card's first real line.
  const lines = (a.innerText || '').split('\n').map((s) => s.trim())
    .filter((s) => s && !/^Listed |^Save|^Quick apply|^Featured|^\$|^New$/i.test(s))
  return m[1] + '  ' + (lines[0] || '?').slice(0, 54)
}).filter(Boolean).join('\n')
```

## Rules the data depends on

- **Exclusion flags, it never deletes.** `classify-roles.mjs` marks a
  non-practitioner advert `excluded: true` and leaves the row in the file. An
  earlier version deleted them, and one over-greedy pattern — `security
  officer`, meant for guard posts — destroyed the Chief Information Security
  Officer and Information Security Officer rows, which could only be recovered
  by finding the adverts again.
- **Re-run the classifier over everything, never only new rows.** Improving a
  rule is supposed to correct the whole history.
- **Judge an ambiguous title by reading the advert, not by guessing.** SSX
  Group's "Security Operations Coordinator" reads like a SOC job; the body is
  armed guards and mobile patrols. Aurecon's "Lead Security Consultant" reads
  like physical security; the body is Technology Consulting.
- **A title that misleads gets an override, not a looser rule.** Microsoft's
  "Senior Security Researcher" is the GHOST team — Global Hunting, Oversight
  and Strategic Triage. `OVERRIDES` in `classify-roles.mjs` carries the phrase
  from the advert that settles each one.
- **Deduplicate on employer + title, not posting id.** One recruiter posts the
  same DFIR role in four cities; Airservices and Optus advertise on both
  platforms at once.

## A new country

A country is an entry in `countries` in `data/demand/roles.json` plus a
`data/demand/<id>/postings.json`. It appears on the site by itself once it has
counted ads. Beside `label` and `demonym`, two optional fields shape how the
site treats it:

- `zones`: time zones that place a visitor there (`["Asia/Bangkok"]`, or a
  prefix such as `"Australia/"`). A first-time visitor in one of them opens on
  that country.
- `inName`: the name as it reads inside a sentence, when that differs from the
  label: `"the United States"`, for "ads in the United States ask for".

## The denominator, and why it is not the job board's number

The sample paragraph on both demand pages is built from `DemandSample.astro`
and reads only counted data plus the `board` block in `data/demand/roles.json`.
Nothing in it is written by hand.

`board.listed` is what the platform's own keyword search reported on
`board.on` — an observation with a date, not an estimate. It is a bad
denominator on its own, because the same search returns IT support, sales
engineers and licensed security guards.

`board.scans` records the title reads that bound the real pool: every title on
a result page judged before any advert was opened. Those rates are what the
page multiplies the board total by, so the stated pool moves when the evidence
does. Add a scan whenever you read a full result page; do not adjust the range
by feel.

## The pipeline, after the rebuild of 25 December

The collector used to match certifications **in the browser** against a
hand-written list of 56 names, then throw the advert text away. Anything not
on the list was recorded as "this advert names no certification", with no
trace that something had been missed. That is a wrong answer dressed as data,
and it was biased: the 56 were the mainstream credentials, so the counts
flattered CISSP and CISM and hid every practical certification.

It now runs in four steps, and the advert's own words survive the first one.

1. **Capture** — `scripts/harness.js`, installed once per origin as
   `phk_cap4`. It keeps the sentences that mention credentials, clearances or
   citizenship, plus the few names that are not all capitals (Security+, eJPT):
   until harness 6 a bullet reading only "CompTIA Security+" was dropped. At
   most 60 sentences, in pieces of up to 300 characters each. Bounded because job
   advertisements are the advertiser's copyright.

2. **Move** — the batch leaves the browser through the clipboard
   (`document.execCommand('copy')`, then `pbpaste > batch.json`). Click the
   page first; the copy fails silently without focus.

3. **Extract** — `node scripts/demand-extract.mjs --merge batch.json au`.
   Every pattern in `patterns.json`, plus an open pass that records any
   acronym it cannot name in `unknownCerts`. `npm run demand:unknown` ranks
   those: each is either a dictionary entry to add or noise for `NOT_A_CERT`.

4. **Read** — `npm run demand:review`. This is the step that matters. A
   pattern cannot tell "GCIH required" from "we will fund your GCIH" from
   "you will be mentored by a GCIH holder". It cannot tell the CISA agency
   from the CISA certification. Read the sentences, write a verdict file, and
   `node scripts/demand-review.mjs au --apply verdicts.json`. The row is then
   marked `reviewed`.

Because the sentences are stored, improving the dictionary re-derives every
advert already collected — `npm run demand:rescan` — with no second visit to
the job board. That was the whole reason for the rebuild.

### The dictionary is generated

`npm run demand:dict` builds `data/demand/patterns.json` from
`data/certs/*.json` (300 certifications) plus `patterns.manual.json` (the
off-roadmap ones employers actually ask for -- CISSP, CISM, CISA, SABSA,
IRAP, CSIH -- and per-certification aliases). Never edit `patterns.json`.

Generated patterns tolerate how people really type: `GX-IH` also matches
`GXIH` and `GX IH`, `CEH` also matches `C|EH`, `Security+` also matches
`Security +`. A manual pattern **adds** alternatives rather than replacing
the generated one, so a hand-written `\bCEH\b` cannot silently undo that.

Acronyms of three characters or fewer, and acronyms two vendors share, never
match bare -- they need the vendor's name beside them, and they carry
`review: true`. Every pattern is probed against ordinary advertisement prose
before shipping; the probe must come back clean.

## Employer and recruiter sites

Checked on 2026-12-26, after the job boards. About three in four adverts found
this way were already held from a job board.

- **Readable without a browser:** Greenhouse, Lever, Ashby and SmartRecruiters
  feeds, Accenture (CyberCX), Amazon, Deloitte Southeast Asia, DHL, JobTopGun.
  Microsoft's list answers a few requests and then returns 429; stop there.
- **Browser needed:** LinkedIn, SEEK, Queensland and NSW government. Load
  one page every 7 or 8 seconds. Parallel requests to SEEK or JobsDB get 429.
- **Human check, so ask the owner:** Indeed (both countries), Krungsri,
  InfoTrust. All three were cleared and read on 2026-12-26: Krungsri had no
  security roles, InfoTrust had one. Loading Indeed pages in a frame brings the
  check back after two or three, so open them one at a time in the tab.
- **No adverts published:** CyberSec People.
- **Closed for the holidays:** APSJobs, 17 December 2026 to 4 January 2027.
- **Did not load or refused:** Talent, Kinexus, NAB, Ionize, SA government.

When one job is held from several places, the copy read first is the one
counted. `classify-roles.mjs` carries across any certification that only a
fuller copy names, and records where it came from in `certsFrom`.

## Long paragraphs

Until 2026-12-26 the reader skipped any line of 400 characters or more and cut
the rest at 300. Jora strips the line breaks out of its bullet lists, so a whole
requirements section arrives as one line and its certifications were lost.
Always split long lines with `pieces()` in `harness.js`; never drop them.

Indeed's newer page keeps the description in `.react-native-html-content`; the
older one uses `#jobDescriptionText`.

## The Insights view

Nothing is written by hand for it. `src/lib/insights.ts` counts, at build time,
who each advert says may apply and which adverts are for people starting out;
`insightsParts` in `src/lib/view.ts` puts those counts, and the ones the other
views already use, into sentences. A finding the counts cannot support is left
out. So after a hunt there is nothing to update: build, and the view says what
the new data says.

Two things keep it true when a country is added:

- Give every citizenship rule in `patterns.manual.json` a `kind`: `citizen`
  (citizens only), `resident` (citizen or permanent resident) or `rights`
  (work rights the applicant already holds). The view groups by kind and never
  by a rule's name. A clearance always counts as a bar.
- Give it `in`, the countries the rule makes sense in.

"No rule stated" means only that: the advert does not rule anyone out in
writing. The view says so beside the number, and must keep saying so.

## What is published

The repository is public and the adverts are not ours, so their text never goes
into git. The scripts work on `data/private/<country>/postings.json`, which is
ignored, and every save rewrites `data/demand/<country>/postings.json` without
the text. `npm run validate` fails if any gets in. The private copy exists only
on this machine: back it up, because a rescan needs it.
