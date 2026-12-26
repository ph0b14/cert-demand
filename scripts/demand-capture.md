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

## What is published

The repository is public and the adverts are not ours, so their text never goes
into git. The scripts work on `data/private/<country>/postings.json`, which is
ignored, and every save rewrites `data/demand/<country>/postings.json` without
the text. `npm run validate` fails if any gets in. The private copy exists only
on this machine: back it up, because a rescan needs it.
