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

### Malaysia

First hunt 2026-12-30: 755 adverts read, 579 counted. Two sources: JobStreet
(`my.jobstreet.com`, 310 read) and LinkedIn (`geoId=106808692`, 445 read).

**Sites not read, and why.** Read each board's terms and robots file before the
first advert. On 2026-12-30:

- **Indeed** (`malaysia.indeed.com`): the terms forbid any automated system
  ("bots, scrapers, spiders, AI or Agentic AI") without written permission, and
  its bot detection stopped a read in Australia the day before. Not used in any
  country from here on.
- **Foundit**: the terms forbid robots and "intelligent agents" navigating or
  searching the site.
- **Maukerja**: the terms forbid scraping or systematic extraction without
  written consent, and the robots file bars this reader by name.
- **JobStreet**: the robots file disallows `*/job/` for all agents. It is read
  the way Singapore's was: in the site owner's signed-in browser, one advert
  every 15 seconds, stopping on two refusals in a row. Say so in the report.

**What Malaysia needed that the others did not.**

- **States and towns.** `areas: "states"`. Adverts name a town more often than
  a state, so the capture script maps towns to their state (`MY_TOWN` in
  `scripts/harness.js`): Petaling Jaya, Cyberjaya and Bangi are Selangor;
  Bangsar, Cheras and KL Eco City are Kuala Lumpur; Bayan Lepas is Penang. Add
  a town when one turns up unplaced; "Malaysia" alone and "Malaysia (Remote)"
  stay unplaced, which is correct.
- **On LinkedIn the place comes from the advert's own result card.** The top
  of a results page is the list, not the advert, so reading the place from the
  page gave every advert the first card's town. The walker now passes the
  card's text as `loc` and keeps every card's text in `phk_li_loc`. This flaw
  also put wrong states on 47 Australian adverts captured on 29 December;
  they were corrected from their cards on 30 December (11 are remote and now
  carry no state).
- **Citizenship.** Two rules, both `in: my`: Malaysian citizens only, and
  citizen or permanent resident. Seven counted adverts state the first. The
  capture script (harness 10) now also keeps lines about locals only, work
  permits, visas and sponsorship; a 30-advert re-read with it found no rule
  the first read had missed.
- **Frameworks.** BNM RMiT (Bank Negara's Risk Management in Technology
  policy) and the Cyber Security Act 2024 / NACSA / NCII are in the
  dictionary. "PDPA" in a Malaysian advert is Malaysia's Act of 2010.
- **Certifications found here first**: CyberSecurity Malaysia's Global ACE
  scheme (CSOC and CPT), NCSP, CCAK, CQRM, CHPS, RHCSS, CFCS, JNCIA, VCP,
  PMI-ACP, Open FAIR, CAIP and SANS SSAP. Left uncounted because the advert's
  wording matches no certification that exists: "CrowdStrike Certified
  Incident Responder (CCIR)", "GWAB" and "CCSM".
- **Pay.** Monthly, in RM; the rule drops figures in other currencies (a few
  JobStreet adverts for Malaysian jobs quote SGD) and anything under RM 1,500,
  which is an intern allowance. A few adverts write thousands with a dot
  ("RM 4.000"); the pay rule's `dots` flag reads those as thousands. Only JobStreet prints pay, so only
  Security Engineer and SOC Analyst have enough figures for a chart, and the
  Insights page shows no role comparison yet.
- **Titles.** "Security" in a Malaysian title is very often guarding: 14 of
  the 31 titles dropped after reading the advert were guards, CCTV or site
  security. "Securities Operations" is finance. Four real security jobs were
  rescued from the gate, one of them a misspelt "Penetrating Testing Intern".

### Vietnam

First hunt 2026-12-30: 371 adverts read, 292 counted. Four sources: LinkedIn
(`geoId=104195383`, 216 read), TopCV (83), VietnamWorks (54) and CareerLink
(18).

| board | how to search | notes |
|---|---|---|
| LinkedIn | `/jobs/search-results/?keywords=<role>&geoId=104195383` | one pool of about 210 security adverts; every search after the first returns the same ones |
| TopCV | `topcv.vn/tim-viec-lam-<words-with-hyphens>`, then `?page=2` | the most precise board; adverts also sit under `/brand/<x>/tuyen-dung/<slug>-j<id>.html` |
| VietnamWorks | `vietnamworks.com/viec-lam?q=<words>&page=N` | 50 a page; a page past the last shows suggestions, not results |
| CareerLink | `careerlink.vn/vieclam/list?keyword_use=A&keyword=<words>&page=N` | loose search: 360 titles for 18 security jobs |

**Sites not read, and why** (terms and robots files read on 2026-12-30):

- **CareerViet**: the terms forbid any "engine, software, tool, agent" or
  "intelligent agents" navigating or searching the site.
- **ITviec**: the terms say site content may not be taken, copied or
  downloaded without written consent, beyond what is necessary. Left out; the
  owner can decide otherwise.
- **Indeed**: as everywhere, the terms forbid automated access.
- **TopCV** has no clause on automated reading and its robots file allows job
  pages. It answers 403 to anything that is not a browser, so it is read only
  in the owner's browser, and reading stops if a check appears.
- **CareerLink**'s robots file bars Anthropic's training crawlers by name and
  says in a comment that user-directed agents follow the shared rules, which
  allow job pages. **VietnamWorks**' terms mention only mass account
  registration. Say all of this in the report.

**The reader.** TopCV, VietnamWorks and CareerLink all carry a schema.org
JobPosting block on the advert page, so one script reads all three:
`scripts/scan-ld.js`, stored as `phk_ld` (`__ldList()`, `__ldCands()`,
`__ldRead(paceMs)`). It takes the advert's text from that block, cuts it at
the benefits heading ("Quyền lợi") because "we pay for your certification
exams" is not a requirement, and passes employer, place and the printed pay
line to the capture script. The LinkedIn walker now lives in
`scripts/walk-linkedin.js`.

**What Vietnam needed that the others did not.**

- **Vietnamese titles.** The role classifier, the title gates and the level
  reader all learned Vietnamese on this hunt: "bảo mật", "an ninh mạng",
  "an toàn thông tin" (ATTT) name the field; "kiểm thử xâm nhập" is
  penetration testing, "giám sát an toàn thông tin" is SOC, "xử lý sự cố" is
  incident response; "chuyên viên cao cấp" (CVCC) and "chuyên gia" are senior,
  "trưởng phòng" and "giám đốc" management, "thực tập sinh" and "fresher"
  junior. Before that the classifier dropped 41 real security jobs as naming
  no security field. "Tư vấn giải pháp" and "tư vấn kỹ thuật" are presales;
  "bảo vệ", "bảo an" and a bare "nhân viên an ninh" are guards.
- **Places.** `areas: "provinces"`. Names are stored without tone marks
  ("Hanoi", "Ho Chi Minh City", "Da Nang"). LinkedIn often prints only a
  district or ward: the common districts of the two big cities are mapped to
  their city when the rows are saved, and an unknown ward stays unplaced.
- **Pay.** Monthly, in dong. "20tr", "20 triệu" and "20.000.000" all mean
  twenty million; `payOf` learned "tr"/"triệu" and dot-separated thousands
  (`dots` on the pay rule). Most adverts say "Thương lượng" or "Thoả thuận"
  (negotiable). Lines in US dollars are kept as worded and not counted: there
  is no honest fixed rate to convert them with. `money()` now writes millions
  as "₫20M".
- **Regulations.** Four framework rules: the Cybersecurity Law, the personal
  data protection law (Decree 13/2023 and the 2025 Law), the system security
  level scheme ("cấp độ"), and the State Bank of Vietnam's rules (NHNN/SBV).
- **Nationality.** A rule for "Vietnamese nationals only" exists; no counted
  advert states one.
- **"A certification is wanted, none named"** learned the Vietnamese forms:
  "Có chứng chỉ về bảo mật", "chứng chỉ ... là lợi thế".
- **Left uncounted**: "CSSP" (probably CISSP or CCSP; the advert does not say
  which). OffSec's SOC-200 course is counted as OSDA.
- **Titles read and dropped**: 19, among them guards and site security, QA
  engineers testing security products, presales, and one Workday job that is
  in Canada. Two jobs were rescued from the gate.

### New Zealand

First hunt 2026-12-30: 173 adverts read, 104 counted. Three sources: LinkedIn
(`geoId=105490917`, 98 read), SEEK (70) and jobs.govt.nz (5). More than half
of SEEK's adverts are also on LinkedIn: 53 duplicates.

- **SEEK New Zealand is `nz.seek.com`** (`www.seek.co.nz` redirects there).
  Same platform and same reader as Australia (`scripts/scan-seek.js`), same
  robots file: `*/job/` is disallowed for all agents, so it is read in the
  owner's browser at one advert every 10 seconds, and the report says so.
- **jobs.govt.nz** carries a JobPosting block, so `scripts/scan-ld.js` reads
  it. Its results turn pages with a form button, not a link. It stops taking
  new vacancies on 1 February 2027 and closes on 1 March 2027; after that,
  government jobs are on each agency's own careers site.
- **Not read**: Trade Me Jobs (terms: "You may not use a robot, spider,
  scraper or other unauthorised automated means to access the Site") and
  Indeed. Jora New Zealand has closed: every page answers 410.
- **Regions.** `areas: "regions"`. Towns map to their region (`NZ_PLACE`):
  Christchurch is Canterbury, Hamilton is Waikato, Lower Hutt and Masterton
  are Wellington. On a LinkedIn card the last place named before the badges is
  the advert's, because an employer's name can hold a town; a card that says
  only "New Zealand (Remote)" has no region.
- **Citizenship and work rights.** Three rules, all `in: nz`. Most adverts
  that say anything say "the right to work in New Zealand" or "a valid work
  visa", which is the rights rule. A sentence that lists citizens and
  residents and then adds "or a valid visa" is a rights rule too, not a
  residency one: the residency and citizenship patterns stand down when the
  rest of the sentence offers a visa or the right to work. "Visa sponsorship
  is not available" counts as rights.
- **Clearance.** Top Secret, Secret and Confidential are New Zealand's levels;
  an advert that says only "security clearance" is level unstated.
- **Frameworks**: NZISM, PSR, the Privacy Act 2020, HISO, SMB1001.
- **Pay** is yearly in NZ dollars. Contract rates written "$120-$130p/h" are
  read as hourly.
- **Titles read and dropped**: 10 (a lawyer, building and hospital security,
  AI-training piecework, presales). One rescued: a chief information security
  officer whose title says "General Manager, Sector Advisory (CISO)".
- "OWSE" is counted as OSWE: the advert lists it after OSCP, OSCE and GXPN.

### Canada

First hunt 2026-12-30 and 31: 2,408 adverts read, 1,457 counted. Three sources:
LinkedIn (`geoId=101174742`, 2,067 read), CareerBeacon (305) and Job Bank (36).
LinkedIn posts the same job once per city, so duplicates are heavy: 738.

| board | how to search | notes |
|---|---|---|
| LinkedIn | `/jobs/search-results/?keywords=<role>&geoId=101174742` | stops at 1,000 results a search; role searches reach the rest. Raise `window.__dry` to 8 or 10: the first pages of every search repeat, and a search that stops in its first pages can be restarted with `&start=150` |
| CareerBeacon | `careerbeacon.com/en/jobs?q=<words>&page=N`, French at `/fr/offres?q=` | 25 a page; cards are not links, each carries `data-posting_url`; its own adverts are `/job/<n>/`, carried ones `/job-<feed>/<n>/`, French `/emplois…` |
| Job Bank | `jobbank.gc.ca/jobsearch/jobsearch?searchstring=<word>` | titles are occupation names ("systems security analyst"), so search "cybersecurity", "information security", "systems security"; "cyber", "cyber security" and "security analyst" return nothing |

- **Terms** (read 2026-12-30). **Job Bank**'s robots file asks only for a
  five-second crawl delay, and its terms cover accounts, not reading.
  **CareerBeacon** publishes `/llms.txt`, allows user-directed agents in its
  robots file, and forbids using the site to train AI models or harvesting
  personal information. **Eluta**'s robots file disallows `/search/`, and
  **Jobillico**'s disallows keyword searches and every result page after the
  first. **Indeed** is not used. Workopolis, Monster and Talent.com answer 403
  to anything but a browser and were not opened.
- **GC Jobs** (the federal public service board) lists every posting on 26
  pages; of 513 on 2026-12-31, four were security posts, and three of those
  only point to the employer's own site (CMHC, the Bank of Canada), which
  LinkedIn already carries. Not added. Its pages show an error box if a script
  fetches anything in them: browse it by navigation only.
- **LinkedIn runs dry.** After "cyber security" and eleven role searches, the
  next ones (vulnerability management, threat intelligence, consulting,
  identity tools, "jobs in Ottawa") returned 0 to 7 new adverts each. That is
  the signal to stop. A French search returns the same adverts as the English.
- **Quebec sits deep.** The first 1,000 results of an English search are
  mostly Ontario; Quebec's adverts, many in French, came from the later pages
  of the role searches and took the province from 19% to 25% of counted
  adverts. Do not stop a Canadian hunt at the first search.
- **CareerBeacon shows a sign-up pop-up and a terms banner.** Neither is
  accepted. The pop-up traps keyboard focus, which makes a copy grab the page
  instead of the rows: close it with its own close button before copying, and
  check `document.activeElement` is the text box. Its reader skips adverts
  already in `phk_rows`, so that store is never cleared there; a batch is the
  rows whose ids were not in it before the read.
- **CareerBeacon's "security" is often a guard.** "Security Professional" is
  Allied Universal's guard, "Security Site Manager" Paladin's, and integrators
  hire "Security Systems Designers" for cameras and doors. The classifier
  excludes these by title; five more were dropped by hand after reading.
- **Provinces.** `areas: "provinces"`, stored by name. A place may be a code
  after a comma or in brackets ("Toronto, ON", "Ottawa (ON)"), a name, or a
  city; the last one before a LinkedIn card's badges wins ("Bank of Montreal,
  Calgary, Alberta" is Alberta). "Canada (Remote)" has no province: 13% of
  counted adverts.
- **French.** The classifier, level reader and title gates learned French:
  "sécurité", "conseiller", "gestion des identités", "tests d'intrusion",
  "directeur", "gestionnaire", "stagiaire". "Chef d'équipe" is a team lead:
  the exclusion list had "chef" as a cook, which dropped a Hitachi incident
  response lead.
- **French words that look like certifications.** JavaScript's `\b` does not
  know accented letters, so "régime" (a pension plan) was read as GIME on 27
  adverts: a match glued to an accented letter is now refused. "Sans"
  (without) is not SANS, "carte OPUS" is a transit pass, not CARTE, "Cape
  Town" is not CAPE and "CWEs" are weakness enumerations, not CWES. Those four
  carry a guard (`requires`, or the new case-sensitive `cased`). After any
  hunt in a new language, list the certifications matched only by a lowercase
  word and read them.
- **Pay.** Yearly, in Canadian dollars. LinkedIn's result cards print it
  ("154.4K CAD/yr - 193K CAD/yr"), and the walker passes that line on as the
  pay line. CareerBeacon's comes from its JobPosting block; Job Bank's is
  mostly hourly. Lines in US dollars are not counted.
- **Citizenship.** Three rules, `in: ca`. Most adverts that say anything say
  "legally eligible to work in Canada" (rights). A sentence that offers a work
  permit or a visa, or only gives citizens priority, is not a citizenship rule;
  the citizen rule needs "must", "required" or "mandatory" beside it.
- **Clearance.** Reliability Status, Secret (Level II) and Top Secret
  (Level III). An advert saying only "security clearance" is level unstated.
- **Frameworks**: ITSG-33, PIPEDA, Quebec's Law 25, OSFI B-13, Protected B /
  PBMM, PHIPA, the Controlled Goods Program, CPCSC.
- **Certifications**: CWNA, CWSP, CWNE, CBAP, CTPRP, CTPRA, CCSFP, SAFe SPC,
  ASIS PSP, Cisco CyberOps Associate, CIMP and SAP's security administrator
  were added. "PEN-200" is counted as OSCP; "CRSIC" and "CIRISC" as CRISC;
  "PNCSA" as PCNSA; "NSE/FCP" as Fortinet FCP. Left uncounted: "CSSP",
  "CCISP", "CIM", "CRM".
- **Titles.** Lawyers ("Privacy Counsel", "Avocat·e en cybersécurité") and
  product managers are now excluded by title in every country; before, they
  were dropped one at a time. 80 Canadian adverts were dropped after reading,
  most of them general software engineering on an identity or security
  product (Okta, Kong, AWS IAM Identity Center) or login features inside
  another product; an IAM developer who implements ForgeRock or SailPoint for
  an employer is kept. Four were rescued. "Workday Security Analyst" is filed
  under identity and access.
- **LinkedIn's browser storage fills up.** Past about 1,000 rows, clear the
  rows that are already on disk from `phk_rows` after each save. A batch that
  holds only the new rows merges safely: nothing is marked gone unless a row
  in the batch itself came back empty.
- **Job Bank descriptions carried from other boards arrive with their tags
  escaped.** The reader decodes them a second time; eight adverts were
  re-read after this was found.

### United Arab Emirates

First hunt 31 December 2026 to 1 January 2027: 391 adverts read, 267 counted.
Geo id on LinkedIn: 104305776. Emirates are stored by name (`AE_PLACE` in the
capture script takes the last one named before a result card's badges, so
"Abu Dhabi Commercial Bank · Dubai" is Dubai).

| source | how | notes |
|---|---|---|
| LinkedIn | `/jobs/search-results/?keywords=<role>&geoId=104305776`, the walker, 45 searches | 353 adverts read. The pool is small: "cyber security" repeats after 7 pages, and by the fifth role search almost every card is one already seen. Arabic searches return the same adverts |
| Help AG | `help-ag.whitecarrot.ai/?page=1..4`, `__ldList()` then `__ldRead()` | 46 vacancies, 32 in the UAE; 28 were already held from LinkedIn. Pages without a JobPosting block are read from their marked parts |
| G42 group | `careers.g42.ai/global/en/search-results?keywords=<word>&from=<n>`, `__phList()` then `__ldRead()` | Phenom platform; hosts CPX, Core42, Inception and others. 6 security vacancies, all already held |

Checked and found to add nothing LinkedIn did not have: ADNOC (`jobs.adnoc.ae`,
Phenom), the Technology Innovation Institute (`careers.tii.ae`, Phenom), First
Abu Dhabi Bank and e& (both Oracle recruiting sites; e&'s is
`peoplehub.eand.com`). Employer sites are a check on LinkedIn here, not a
second source: 34 of 38 security adverts on the two that were read were
already held.

Not used, and why:

- **Bayt**: its terms forbid using any "engine, software, tool, agent" to
  navigate or search the site, and its robots file closes the job search.
- **GulfTalent**: robots closes `/jobs/search` to everyone and the whole site
  to Claude's agents by name.
- **Dr.Job**: terms forbid robots, crawlers or scripts without permission.
- **Dubizzle**: terms forbid compiling a collection from the site by any
  means, manual included.
- **Foundit Gulf, Indeed**: as in the other countries.
- **Qureos, Khaleej Times, Glassdoor, Wuzzuf, Akhtaboot, Jobzella, Careerjet,
  Jooble, Tanqeeb**: robots files close them, wholly or to Claude's agents.
- **Naukrigulf, Dubai Careers (the Dubai Government portal), the federal
  FAHR site**: no answer from where this was collected. Not worked around.
- **Jora**: the UAE site is closed (it answers 410).
- **Mashreq**: a bot check stands in front of its careers page.

What the UAE needed that no other country had:

- **A nationality rule read from the title.** About one advert in ten is kept
  for UAE nationals and says so in its title, not its text: "SOC Analyst (UAE
  National)", "Network and Security Engineer (UAEN only)", "Emirati Talent".
  A residency rule may now carry a `title` pattern beside its sentence
  pattern. In the text, "Emirati candidates are encouraged to apply" and
  "UAE Nationals will be preferred" are not rules; "UAE Nationals with a
  Family Book only" is.
- **Pay from the advert's text.** LinkedIn prints no pay line for the UAE and
  three adverts state a monthly figure in their own words. A country opts in
  with `pay.inText` (its currency marks); only the figure is kept, never the
  sentence, and the row is marked `salaryFrom: "text"`. A US-dollar hourly
  rate on a card is not dirhams and is not counted.
- **Frameworks**: NESA / UAE Information Assurance, Dubai ISR (DESC), ADHICS,
  the Central Bank, DFSA / ADGM, the PDPL, and Saudi Arabia's SAMA and NCA,
  which regional roles name. All are limited to the UAE with `in`.
- **A second LinkedIn pass for titles that name only a product.** The title
  gate let "SIEM & EDR Engineer", "XSOAR Specialist", "Senior Netskope
  Engineer" and "BeyondTrust PAM Engineer" go by unread. A pass over twelve
  searches with a gate that read only such titles found 14 adverts. The
  walker's gate and the classifier's field list now include these words
  (SIEM, EDR, XDR, SOAR, firewall, WAF, DLP, PAM, MSS and the main vendors'
  names), so a first pass reads them. **The other eight countries were
  collected with the old gate and have not had this second pass.**

Judged by hand (see `reviewed.json`): piecework training AI models (Begun's
"Expert Opportunity" adverts, Crewlia, Synthires), university teaching and
research, CCTV and site security (hotels, an aluminium smelter, construction
consultancies), KPMG's enterprise-risk and internal-audit GRC adverts (IT
audit is kept), presales, a cyber-insurance broker, and a storage architect
whose "data protection" is backup. Rescued: post-quantum cryptography
consulting at CPX, SOAR and Netskope engineers, a technology risk head.

Running a queue of searches unattended: keep the search words in
`phk_queue`, store the advance step as `phk_adv` (it logs the finished
search to `phk_log` and moves to the next) and call it between waits in one
long batch. A batch whose reply times out still runs to the end; read
`phk_log` afterwards. Rows stay in the page's storage across navigations,
so flush every twenty or so, removing only the ids that were copied.

## Auditing what was counted

`python3 scripts/demand-audit.py <cc>` prints four lists to read by hand and
changes nothing. Run it after every hunt, and on every country after a change
to the dictionary or the title rules. It was written on 2026-12-31, after the
Canadian hunt showed mistakes that had been sitting in the older countries.

1. **Certifications matched only by an ordinary word.** French "régime" was
   GIME, "Cape Town" CAPE, "CWEs" CWES.
2. **Certifications with nothing about credentials around them.** Most are
   bullet lines and fine. The rest were the real finds: CISA the US agency
   (KEV, advisories, the Zero Trust Maturity Model), a firm calling itself
   "CREST-accredited", "working with a QSA", IRAP the assessment programme,
   "Nmap NSE scripts", the Canadian Centre for Cyber Security read as
   CrowdStrike's CCCS, and a guard word, `EnCE`, that matched inside
   "experience" because guards ignore case.
3. **Counted titles that may not be security practice.** Read the advert
   before dropping one, and write the reason in `reviewed.json`.
4. **Excluded adverts naming two or more certifications.** These are the
   rescues: "Vice President CISO", SingCERT's deputy director and an
   "Information Technology Security Officer" were all being thrown away.

Three guards exist for a certification pattern, all in
`patterns.manual.json`: `requires` (the sentence must also match this),
`cased` (the same, with capitals as written) and `in` (the acronym means this
certification only in these countries). `in` is why CPA is CPA Australia's in
Australia, CPA Canada's in Canada and "Several" elsewhere: an advert in
Bangkok asking for a CPA was being credited to CPA Australia.

What counts as security practice, as decided so far:

- **Counted**: an in-house security or privacy engineering team, an IAM
  developer implementing ForgeRock, SailPoint or Oracle for an employer,
  vulnerability and malware research at an agency or a vendor, a managed SOC,
  IT audit and technology risk.
- **Not counted**: general software engineering on a vendor's security or
  identity product; login and permission features built into another product;
  product managers; lawyers; presales and partner enablement; vendor product
  support by phone and ticket; university research and teaching posts; public
  policy, partnerships and programme administration; fraud and KYC casework;
  physical, site, personnel and industrial security.

Citizenship labels get the same reading. A rule says who may apply. "Australian
citizenship preferred" is not one, and "citizens, permanent residents or
anyone with unrestricted work rights" is a work-rights line, not a
citizens-only one: Australia's citizens-only count fell from 224 to 183 when
the rule stopped taking any mention of "Australian citizen" as a requirement.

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

## Level and pay

**Level** needs no collecting. `levelOf` in `src/lib/level.ts` reads it from the
job title at build time: junior (graduate, intern, junior, level 1), senior
(senior, lead, principal, staff), management (manager, head, director, chief,
vice president) and mid for a title that names no level or a spread of them.
It is literal on purpose: a project manager counts as management, and an AVP,
which is a bank grade, counts as senior. Change the rule there and every
country follows.

**Pay** is the line an advert prints in its heading, stored as worded in
`salary` ("$120k - $140k + super", "Negotiable"), with `payChecked` for the day
it was read. Nothing is estimated and nothing is taken from the advert's body.
`payOf` turns the line into figures only when it can: a range or one amount,
in the period the country quotes pay in. That period, the currency sign and
the bounds for a figure with no period beside it are the country's `pay` rule
in `data/demand/roles.json`; a country with no rule shows no pay. Day and
hourly rates are read but kept out of the salary charts.

- From harness 9 the capture script records `salary` on SEEK, JobStreet and
  JobsDB as it reads. On other sites pass it in `window.__phk.salary`.
- Adverts read before that were revisited once, on 2026-12-29, with
  `scripts/pay-runner.js` and stored with `node scripts/demand-pay.mjs
  <country> <results.json>`. The runner reads one line per advert at the
  site's pace and stops on two refusals.
- One job listed on several boards uses another copy's figure when the counted
  copy prints none (`copyPay` in `src/lib/insights.ts`). So read the
  duplicates too: most of Jora's pay comes from copies of SEEK and LinkedIn
  jobs.
- A role's pay is shown once five of its adverts state a salary, and the
  comparison between roles once three roles have that many.

Where the pay line is, and what happened on the first pass:

| board | where | notes |
|---|---|---|
| SEEK, JobStreet, JobsDB | `[data-automation="job-detail-salary"]` in the page source | SEEK: 129 of 334 live adverts printed a line, about 70 of them a salary figure and 30 a day or hourly rate. JobStreet 107 of 645, JobsDB 19 of 147. Advertisers also use the box for slogans, and one put a link in it |
| Jora | one of the `.badge` labels under the title | 146 of 986; a page that answers 410 still shows it. Jora rewrites every figure as "$x - $y a year", so a day rate can arrive as "$800 - $950 a year": the country's bounds drop it |
| JobThai | `#job-salary`, filled in after the page loads | open each advert in a same-site frame and read it there |
| JobBKK | after `เงินเดือน (บาท) :` in the page text | the site blocks Web Workers, so its reader keeps time with a plain timer |
| JobTopGun | `Salary: …` in the page's description tag | readable without a browser |
| JobNet | `.salary-no-link` | all nine said "Negotiable" |
| Indeed | the "Job details" block: "Pay information not provided" or the figure | one advert at a time in the tab. After 42 it sent the tab to a sign-in page marked as bot detection; reading stopped there and was not resumed |
| I work for NSW | — | showed a human check; not read |
| LinkedIn, Careers@Gov, employer feeds | — | not read for pay: they rarely print it |

Result of the first pass (2026-12-29), counted jobs with a salary figure:
Australia 123 of 1,264, Singapore 95 of 1,362, Thailand 50 of 385, Myanmar none
(every JobNet advert says "Negotiable"). All readers ran at the pace above for
about three hours with no refusal except Indeed's.

## The third run (2026-12-29): what a return visit looks like now

Two days after the second run, every board was sorted by date and walked back
to what was already held. Counted adverts went from 1,264 to 1,361 in
Australia, 1,362 to 1,408 in Singapore and 385 to 396 in Thailand; Myanmar
stayed at 14.

- **SEEK, JobStreet, JobsDB** share one reader, `scripts/scan-seek.js`, stored
  on each site as `phk_scan` beside the capture script. `__list(3)` walks
  `/<words>-jobs?sortmode=ListedDate` with the page's Next link until a page is
  nearly all older than three days; `__cands()` returns the titles that pass
  the gate; `__read(ids)` reads each advert from its page source, lays its
  markup out off screen and hands it to the capture script with the place and
  the pay line. "cyber security" found almost everything: "information
  security", "penetration tester", "SOC analyst", "IT audit" and "identity
  access management" added three titles between the three sites.
- **Jora**: 478 cards in three days, 168 past the gate, 88 of those already
  held by title and employer's first word, 77 read. Its result pages are full
  page loads, so each page turn is a click from outside. Jora glues a "Hybrid"
  badge to some titles: strip it after merging.
- **LinkedIn**: one search per country (`keywords=cyber security`,
  `sortBy=DD&f_TPR=r259200`) with the stored walker `phk_liw`. Australia 79
  read (23 of them turned out to be held: `phk_li_seen` does not know the
  adverts read before the walker existed), Singapore 45, Thailand 18, Myanmar
  one, already held.
- **Careers@Gov** keeps its own `phk_rows` as the record of what is held, so
  do not clear it there: its reader skips whatever is in it. Three new.
- **Nothing new that is security work**: JobTopGun (titles are in the page's
  ItemList block), JobThai and JobBKK.
- **Not reached**: JobNet answered 522 all day; Indeed was left alone after
  the previous day's bot-detection page; I work for NSW shows a human check;
  APSJobs is closed until 4 January.
- Moving rows out uses the clipboard both ways (the capture script in, the
  rows out). Save what is on it first and put it back after each use.
- Nine titles were dropped on reading (a lawyer, a police audio-visual unit,
  two physical security posts, two expert-network piecework listings, a
  distributor's product manager, an alliances director, a network architect)
  and one rescued (a data security officer the guard rule had dropped). All
  are in `reviewed.json` with the reason.

## The fourth run (2026-12-31): eight countries in one pass

Every board of every country, sorted by date and walked back to what was
held: 246 adverts read, 114 counted after duplicates and title review.

| country | read | counted | where they came from |
|---|---|---|---|
| Australia | 66 | 23 | LinkedIn 47, SEEK 13, Jora 6 |
| Singapore | 85 | 37 | JobStreet 43, LinkedIn 40, Careers@Gov 2 |
| Canada | 40 | 24 | LinkedIn (the boards had been read the night before) |
| Malaysia | 33 | 19 | LinkedIn 18, JobStreet 15 |
| Thailand | 14 | 5 | LinkedIn 6, JobTopGun 4, JobsDB 2, JobThai 2 |
| Vietnam | 7 | 6 | LinkedIn 5, VietnamWorks 2 |
| Myanmar | 1 | 0 | LinkedIn; the one new advert was already held from JobNet |
| New Zealand | 0 | 0 | 76 LinkedIn cards and two SEEK searches, all held |

- **Two tabs at once.** LinkedIn's walker in one tab and a fetch-based reader
  (SEEK, JobStreet, JobsDB, TopCV) in the other run side by side and halve the
  time. Ask the result of a long batch again if the reply times out: the
  batch still ran.
- **LinkedIn**: `keywords=cyber security&sortBy=DD&f_TPR=r345600` (four days)
  with `window.__dry = 4`. One search per country; set `phk_country` first.
- **SEEK family**: `__list(4, 12)` on `/<words>-jobs?sortmode=ListedDate` for
  five searches, `__cands(4)` out as a comma list of ids, `reports/sweep/held.py`
  to drop the held ones, `__read(ids)` for the rest.
- **Jora**: 250 cards in three days, 115 past a broad gate, 86 already held by
  title and employer, 23 not security by title, 6 read. The cards print each
  title twice; halve it before matching.
- **Nothing new**: TopCV, CareerLink, CareerBeacon, Job Bank, jobs.govt.nz,
  JobBKK and JobNet (reachable again). APSJobs is closed until 4 January.
- **Saving a batch is one round trip**: put the rows in the text box, take the
  screenshot, click, select all and copy in a single batch, then
  `reports/sweep/save.sh <cc> <name>`.
- **Titles dropped on reading**: 25, most of them physical security (a hotel,
  an airport, a factory, a school alarm centre), four listings that recruit
  people to write tasks for AI training, and two Internal Security Department
  posts that are national security, not information security. The capture
  keeps only requirement lines, so four adverts had to be opened again to see
  what the job was.
- **A title that names a clearance names no field.** "Database Administrator
  (AU Citizen with Security Clearance)" was passing the title gate on the word
  "security"; clearance words are now set aside before the test.
- **Check the issuing body before adding a certification.** SCMC, a Singapore
  management consulting credential, is certified by TÜV SÜD PSB; the first
  guess from memory was a different body and would have been wrong.

## The audit of 31 December 2026: is what the site says true?

Every figure, sentence and label the site shows was checked, in five layers.
Run the first two after any change to the data or the code.

1. **The numbers.** `npx tsx scripts/demand-derived.ts && python3
   scripts/demand-recount.py` recounts everything the site publishes without
   using the site's code. It found one error: "N more ads ask for a
   certification without naming one" counted adverts that also named one (34
   shown where the answer was 3).
2. **The matches.** `python3 scripts/demand-audit.py` (see "Auditing what was
   counted"). The accented-letter guard now covers frameworks, clearances and
   citizenship rules too: French "société" had been read as Australia's SOCI
   Act on 13 Canadian adverts.
3. **The words.** Each sentence the page writes was read against what the
   counts can support. Changed: "only for people who hold a clearance" (most
   Canadian adverts say "able to obtain"), "closed whatever your skills",
   "ads do not say where the job is" (some name a place the site cannot map),
   "employers" (the count includes recruiters, and one employer spelled three
   ways was three), and the level sentence, whose rounded parts did not add up
   to its headline.
4. **The labels.**
   - A clearance an advert only prefers ("NV1 advantageous") is no longer a
     clearance it asks for: 20 Australian adverts.
   - "Security Engineer" was the bucket for every title naming no narrower
     field, and only half its adverts say engineer; "SOC Analyst" held every
     analyst. They are now "Security Engineer / Generalist" and "SOC /
     Security Analyst".
   - A framework label must not claim more than its pattern: any mention of
     APRA was shown as "APRA CPS 234", any OSFI as "OSFI B-13". SCADA is a
     technology, not a framework, and was removed. "ISM" and "SOCI" are
     Australian and are matched only there.
   - Pay: LinkedIn marks Canadian dollars "CAD". A pay line there with a bare
     "$" is a United States employer quoting US dollars; 36 were being counted
     as Canadian dollars. The same rule now covers Australia, New Zealand and
     Singapore.
5. **The notes and the README.** Country notes in `roles.json` are no longer
   shown on the site but are public: several were out of date ("Singapore is
   the largest market"), overstated ("no overseas equivalent", "most
   departmental data") or wrong ("Indeed is not used" beside eight Indeed
   adverts). Avoid exact counts in a note; they drift with the next sweep.

Checked and found sound: every count and share, the role given to each title
(a sample of sixteen per role), the state or province (against any city named
in the title), the level words, the duplicates, and the issuing body of all
212 off-roadmap certifications (two looked up: EXIN's AICP and TÜV SÜD's
SCMC).

Pay is now shown for every role with at least one advert that states it, with
a reminder above each chart that the figures come from job postings and small
samples. The sentence that names the best and worst paid role still needs five
adverts a role, because it is a claim and not a chart.

