#!/usr/bin/env python3
"""
Audit the counted adverts of one or more countries after a hunt.

    python3 scripts/demand-audit.py ca            one country
    python3 scripts/demand-audit.py               every country

It reads data/private/<cc>/postings.json and prints four lists to read by hand.
Nothing is changed. Each list is the residue of a mistake that was made once:

  1. certifications matched only by an ordinary word      "Cape Town" as CAPE
  2. certifications matched with nothing about              CISA the US agency,
     credentials around them                                "CREST-accredited firm"
  3. counted titles that may not be security practice      guards, lawyers,
                                                            product engineering
  4. adverts the title rules excluded that name two         "Vice President CISO",
     or more certifications                                 SingCERT's deputy director

A wrong certification match is fixed in data/demand/patterns.manual.json with
`requires`, `cased` or `in`; a wrong title in data/demand/reviewed.json, or in
scripts/classify-roles.mjs when the same title will come back.
"""
import collections, glob, json, re, sys

ROOT = __file__.rsplit('/scripts/', 1)[0]
DICT = json.load(open(f'{ROOT}/data/demand/patterns.json'))
DECIDED = json.load(open(f'{ROOT}/data/demand/reviewed.json'))['decisions']

CERTS = []
for c in DICT['certifications']:
    try:
        CERTS.append((c['id'], re.compile(c['pattern'], re.I),
                      re.compile(c['requires'], re.I) if c.get('requires') else None,
                      re.compile(c['cased']) if c.get('cased') else None))
    except re.error:
        pass  # a few patterns use look-behinds Python cannot read; the extractor still applies them

CONTEXT = re.compile(
    r"certif|credential|qualificat|accredit|endorse|desirable|preferred|advantageous|highly regarded|"
    r"hold(?:s|ing)?\b|working towards|chứng chỉ|chứng nhận|ใบรับรอง|ประกาศนียบัตร|sijil|diploma|licen[cs]e|"
    r"designation|\bcerts?\b|equivalent|or similar|such as|e\.g\.|ưu tiên|หรือเทียบเท่า|atout|titre", re.I)

DOUBT = {
    'software or product engineering':
        r"software (engineer|developer|development)|développeur|developer|full.?stack|front.?end|back.?end|"
        r"site reliability|\bsre\b|firmware|embedded|engineering manager|sdet|test engineer|qa engineer",
    'physical or site security':
        r"physical|guard|loss prevention|facilit|building|site (manager|supervisor)|estimat|systems design|"
        r"access control|cctv|camera|alarm|badg|patrol|concierge|fire|safety|emergency|corporate security|"
        r"protective|security supervisor|security coordinator|bảo vệ|รักษาความปลอดภัย|pengawal",
    'sales, teaching, research, fraud, support':
        r"sales|account (exec|manager|director)|business development|pre-?sales|customer success|partner|"
        r"marketing|recruit|instructor|professor|lecturer|teacher|trainer|faculty|research|scientist|"
        r"underwrit|insurance|fraud|\baml\b|investigat|data scientist|data engineer|evangelist|help ?desk|"
        r"service desk|support (analyst|specialist|technician|engineer|officer)|technician|policy|"
        r"kinh doanh|giảng viên|ขาย|อาจารย์",
}


def counted(cc):
    rows = json.load(open(f'{ROOT}/data/private/{cc}/postings.json'))
    return rows, [r for r in rows if not r.get('excluded') and not r.get('duplicateOf')]


def cert_hits(row):
    have = set(row.get('certs') or [])
    for cid, pat, req, cased in CERTS:
        if cid not in have:
            continue
        hits = [(s, pat.search(s)) for s in row.get('sentences') or []
                if pat.search(s) and (not req or req.search(s)) and (not cased or cased.search(s))]
        if hits:
            yield cid, hits


def around(s, m, before=70, after=60):
    return s[max(0, m.start() - before):m.end() + after].replace('\n', ' ')


def audit(cc):
    rows, cnt = counted(cc)
    print(f'\n######## {cc}: {len(rows)} read, {len(cnt)} counted')

    word, weak = collections.defaultdict(list), collections.defaultdict(list)
    for r in cnt:
        for cid, hits in cert_hits(r):
            texts = [m.group(0) for _, m in hits]
            # "eJPT", "EnCE" and "AiGP" are written that way; a word with no capital inside it is the suspect.
            if all(len(t) <= 8 and t.isalpha() and not any(ch.isupper() for ch in t[1:]) for t in texts):
                word[cid].append(around(*hits[0]))
            elif not any(CONTEXT.search(s) or sum(1 for o, p, _, _ in CERTS if o != cid and p.search(s))
                         for s, _ in hits) and any(len(s) > 45 for s, _ in hits):
                weak[cid].append(around(*next(h for h in hits if len(h[0]) > 45)))

    for title, found in (('1. matched only by an ordinary word', word), ('2. no credential context', weak)):
        print(f'\n== {title}: {sum(len(v) for v in found.values())} adverts')
        for cid, ctxs in sorted(found.items(), key=lambda x: -len(x[1])):
            for t in sorted(set(ctxs))[:4]:
                print(f'   {cid} ({len(ctxs)}) | {t}')

    print('\n== 3. counted titles to read')
    used = set()
    for name, pat in DOUBT.items():
        p, seen, out = re.compile(pat, re.I), set(), []
        for r in cnt:
            if r['id'] in DECIDED or r['id'] in used or not p.search(r['title']):
                continue
            used.add(r['id'])
            key = (r['title'][:42].lower(), r['employer'][:10].lower())
            if key not in seen:
                seen.add(key)
                out.append(f"{r['title'][:58]} @{r['employer'][:16]} [{r['id']}]")
        print(f'   -- {name}: {len(out)}')
        for o in sorted(out):
            print('      ' + o)

    print('\n== 4. excluded by a title rule, naming two or more certifications')
    seen = set()
    for r in sorted((r for r in rows if r.get('excluded') and not r.get('duplicateOf') and r['id'] not in DECIDED
                     and len(r.get('certs') or []) >= 2), key=lambda r: -len(r['certs'])):
        key = r['title'][:40].lower()
        if key not in seen:
            seen.add(key)
            print(f"   {len(r['certs'])} | {r['title'][:60]} @{r['employer'][:16]} | {', '.join(r['certs'][:4])} [{r['id']}]")


for cc in sys.argv[1:] or sorted(p.split('/')[-2] for p in glob.glob(f'{ROOT}/data/private/*/postings.json')):
    audit(cc)
