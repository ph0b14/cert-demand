#!/usr/bin/env python3
"""Merge a pipe-delimited capture batch into data/private/<country>/postings.json.

Usage:  python3 scripts/demand-merge.py <batch>.psv

Ten fields per row, title last:
    id|state|certs|clearance|residency|frameworks|generic|bodyChars|employer|title

Role classification here is a first guess only -- scripts/classify-roles.mjs is
the authority and re-runs over the whole file afterwards. See
scripts/demand-capture.md for the full runbook.
"""
import json, sys, re, datetime
from collections import Counter

# Title -> role classifier. Order matters: first match wins, so the specific
# patterns sit above the generic ones.
RULES = [
 (r'penetration test|pen test|offensive security|ethical hack', 'pentest-role'),
 (r'red team|adversary simulation', 'redteam'),
 (r'application security|appsec|product security|secure code', 'appsec-role'),
 (r'digital forensic|forensic', 'forensics'),
 (r'incident respon|dfir|incident manager', 'incident-response'),
 (r'threat intel|cyber intelligence', 'cti'),
 (r'threat hunt|threat responder', 'hunter'),
 (r'malware|reverse engineer', 'malware-role'),
 (r'detection engineer|threat detection', 'detection'),
 (r'\bsoc\b|security operation|monitoring|defence analyst|defense analyst|security analyst|cyber ?security analyst|cybersecurity analyst|vulnerability management', 'soc-role'),
 (r'architect', 'architect'),
 (r'identity|iam\b|access management', 'iam'),
 (r'devsecops|platform security', 'devsecops'),
 (r'cloud security|cloud & infra|cloud and infra', 'cloud-eng'),
 (r'irap|assurance|assessor', 'irap'),
 (r'privacy|freedom of information', 'privacy'),
 (r'\bgrc\b|governance|compliance|audit', 'grc-analyst'),
 (r'\brisk\b', 'risk'),
 (r'\bot\b|ics|scada|operational technology', 'ot-role'),
 (r'\bai\b|artificial intelligence|machine learning', 'ai-role'),
 (r'consultant|advisor', 'consultant'),
 (r'engineer|specialist|manager|lead|security', 'sec-eng'),
]
def classify(title):
    t = title.lower()
    for pat, role in RULES:
        if re.search(pat, t):
            return role
    return 'sec-eng'

# Not security-practitioner roles. They surface in a "cyber security" search
# because the phrase is in the ad, but counting a lecturer's course outline as
# employer demand for certifications would be nonsense.
EXCLUDE = re.compile(r'lecturer|course coordinator|teacher|trainer|tutor|student|'
                     r'\bit support\b|help ?desk|service desk|networking technician|'
                     r'sales|account manager|business development|recruitment consultant|'
                     r'talent acquisition|service delivery (manager|lead|analyst)|servicenow|technical support officer|'
                     r'system administrator \(infra|'
                     # Physical and electronic security, not information security.
                     # SSX Group's "Security Operations Coordinator" turned out to be
                     # armed guards and mobile patrols; MSS Security's "Security
                     # Officer | Data Centre" is a guard post.
                     # "Security Officer" is a guard post, but "Chief Security
                     # Officer" is the job at the top of this dataset.
                     r'security technician|(?<!chief )(?<!information )(?<!cyber )(?<!it )security officer|mobile patrol|guard|'
                     r'close protection|alarm response|'
                     # Project/programme delivery and generic IT, not practitioners.
                     r'^project manager|project manager -|program manager|'
                     r'systems? administrator|it administrator|systems engineer$|'
                     r'technologyone|underwriter|'
                     # Multi-role adverts and open expressions of interest name no
                     # single job, so they cannot be counted as one posting.
                     r'expression of interest|\beoi\b|consultants, project managers',
                     re.I)
excluded = []

rows = {r['id']: r for r in json.load(open('data/private/au/postings.json'))}
added = 0
for line in open(sys.argv[1]):
    line = line.rstrip('\n')
    if not line.strip(): continue
    # maxsplit=9: the title is last and may itself contain a pipe
    # ("Managing Consultant | OT/ICS Cyber Security").
    p = line.split('|', 9)
    if len(p) < 10:
        # A row written with a field missing used to vanish without trace.
        # Pad from the right: the last two are always employer and title.
        p = p[:-2] + [''] * (10 - len(p)) + p[-2:]
        print(f'  PADDED short row: {p[0]}')
    jid, state, certs, clearance, residency, frameworks, generic, chars, employer, title = p[:10]
    src = 'linkedin' if jid.startswith('li-') else 'seek'
    url = (f"https://www.linkedin.com/jobs/view/{jid.split('-')[1]}/" if src == 'linkedin'
           else f"https://au.seek.com/job/{jid.split('-')[1]}")
    if jid in rows: continue
    # Flagged, never skipped: classify-roles.mjs owns exclusion now, and a row
    # that is in the file can be un-excluded by fixing a pattern.
    is_excluded = bool(EXCLUDE.search(title))
    if is_excluded:
        excluded.append(title)
    rows[jid] = {
      "id": jid, "source": src, "url": url, "title": title, "employer": employer,
      "location": None, "state": state or None, "workType": None, "salary": None,
      "postedAgo": None, "bodyChars": int(chars or 0), "role": classify(title),
      "certs": [c for c in certs.split(',') if c],
      "clearance": clearance or None, "residency": residency or None,
      "frameworks": [f for f in frameworks.split(',') if f],
      "genericCert": "(unnamed certification requested)" if generic == 'G' else None,
      "capturedAt": datetime.date.today().isoformat(), "extractor": 2, "dictionary": 2,
    }
    if is_excluded: rows[jid]["excluded"] = True
    added += 1

out = list(rows.values())
seen = {}
for r in out:
    r.pop('duplicateOf', None)
    k = (r['employer'] or '').lower().strip() + '||' + (r['title'] or '').lower().strip()
    if k in seen: r['duplicateOf'] = seen[k]
    else: seen[k] = r['id']

json.dump(out, open('data/private/au/postings.json', 'w'), indent=2, ensure_ascii=False)
open('data/private/au/postings.json', 'a').write('\n')
uniq = [r for r in out if not r.get('duplicateOf')]
print(f'+{added} new | {len(out)} captured | {len(uniq)} unique | '
      f'{len(set(r["role"] for r in uniq))} roles | dupes {len(out)-len(uniq)}')
if excluded: print(f'  excluded {len(excluded)} non-practitioner: ' + '; '.join(t[:42] for t in excluded))
