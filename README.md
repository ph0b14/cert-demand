# Cert Demand

Which certifications employers actually ask for, counted from real job advertisements.

Sister project to the [Technical Security Certification Roadmap](https://certs.pyaeheinnkyaw.com).
The roadmap answers *which certification should I take next*. This answers
*which one are employers asking for*, and the two disagree often enough to be
worth reporting separately.

## What it reports

Per role, per country: the certifications named, their issuing bodies, the
frameworks mentioned, clearance and residency requirements, and where the work
is. Every percentage is printed beside the sample size that produced it.

Nine countries are collected so far: Australia, New Zealand, Canada, Singapore,
Malaysia, Vietnam, Thailand, Myanmar and the United Arab Emirates. A country appears on the site once it
has counted ads; the picker's "Ask for it" link opens a short form to request another.

## The site

One page. Its headline is a sentence the reader edits ("SOC Analyst ads in
Australia ask for") and the list underneath finishes it. The same page shows
every certification named in a country, and how the certifications a visitor
holds measure up; those marks stay in the visitor's browser.

- `src/pages/index.astro` is the page and its script.
- `src/lib/page-data.ts` turns the counted ads into what the page draws. What
  every country shares sits in the page; each country's counts are a file of
  their own (`/data/<id>.json`), fetched when it is opened, so the page does not
  grow as countries are added.
- `src/lib/view.ts` builds the lists and panels.
- `src/styles/ui.css` and `src/lib/ui.ts` are the interface kit shared with the
  roadmap, kept identical in both repositories. `src/styles/demand.css` holds
  this site's own pieces.

## How the data is collected

Read one advert at a time in the owner's own signed-in browser, by small
scripts that pause several seconds between adverts. A board is used only after
its terms and robots file have been read, and boards that rule out automated
reading (Indeed, Trade Me, Foundit and others) are left out. Each advert's
credential-bearing sentences are stored privately, and matching happens offline
afterwards. That ordering matters: because the sentences are kept, improving
the dictionary re-derives every advert already collected instead of only
future ones.

```
capture (browser)  ->  clipboard  ->  demand-extract.mjs  ->  classify-roles.mjs
```

`scripts/demand-capture.md` is the runbook. Its first rule is the important
one: never write a row you have not just read back.

### Counting rules

- **Duplicates are excluded.** The same ad on SEEK and LinkedIn, or posted in
  four cities, counts once. The rows stay in the file; only the first counts.
- **Non-security ads are flagged, never deleted.** Job-board search drifts
  badly at depth — a "penetration tester" query returns nurses and firefighters
  — so exclusions are a reviewable field, not a silent drop.
- **Physical security is separated from technical.** A guarding company's
  "Security Operations Centre" is a CCTV control room, not a SOC.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local preview |
| `npm run build` | Validate, then build |
| `npm run validate` | Dataset integrity gate; runs before every build |
| `npm run sync:certs` | Refresh the roadmap catalogue cache |
| `npm run dict` | Rebuild the matching dictionary |
| `npm run rescan` | Re-derive every stored advert against the current dictionary |
| `npm run classify` | Re-run role classification over the whole dataset |
| `npm run unknown` | List acronyms the dictionary does not recognise |

## The roadmap dependency

Certification names, issuing bodies and difficulty levels come from the
roadmap's public API, cached in `data/roadmap-certs.json` and committed.

The build reads that file and never the network, so builds are reproducible and
work offline. Run `npm run sync:certs` to pull a newer catalogue; it prints
what changed, refuses a response that looks too small to be real, and keeps the
existing cache rather than writing an empty one if the fetch fails.

Most of what this site reports is **not** in the roadmap, which covers hands-on
technical certifications only: CISSP, CISM, CISA and CRISC lead the table and
none of them is on it. Those live in
`data/demand/patterns.manual.json`, which is the hand-written half of the
dictionary. `data/demand/patterns.json` is generated; never edit it.

## Licence

Code MIT. Collected data CC-BY-4.0. The roadmap catalogue is CC-BY-4.0 and
attributed in `data/roadmap-certs.json`.
