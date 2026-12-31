#!/usr/bin/env python3
"""
Recount everything the site publishes, independently of the site's own code,
and compare. Run after `npm run build`:

    npx tsx scripts/demand-derived.ts && python3 scripts/demand-recount.py

Part 1 recounts adverts, advertisers, certifications, frameworks and places per
country and per role from data/demand/<cc>/postings.json. Part 2 recounts the
citizenship bars, the level splits and every pay summary, taking each advert's
level and parsed pay from scripts/demand-derived.ts. "mismatches: 0" twice is
a pass. It was written for the audit of 31 December 2026, where it found that
"N more ads ask for a certification without naming one" was counting adverts
that also named one.
"""

# ---- part 1 ----
import json,re,glob,collections,sys
h=open('dist/index.html').read()
m=re.search(r'<script[^>]*type="application/json"[^>]*>(.*?)</script>',h,re.S)
G=json.loads(m.group(1)); CERTS=G['certs']
pat=json.load(open('data/demand/patterns.json'))
FW={f['id']:f['label'] for f in pat['frameworks']}

def ekey(name):
    k=name.lower()
    k=re.sub(r'\(.*?\)|,.*$|\|.*$',' ',k)
    k=re.sub(r'\b(pty|ltd|limited|inc|incorporated|llc|llp|plc|corp|corporation|co|company|group|holdings|sdn|bhd|pte|berhad|public|australia|canada|singapore|malaysia|thailand|vietnam|new zealand|asia pacific|apac|the|of|and)\b',' ',k)
    k=re.sub(r"[\s.,&'’\-_/]+",'',k)
    return k or name.lower()
bad=0
def cmp(cc,what,a,b):
    global bad
    if a!=b:
        bad+=1; print(f'  MISMATCH {cc} {what}: site {str(a)[:160]} | recomputed {str(b)[:160]}')
for f in sorted(glob.glob('dist/data/*.json')):
    cc=f.split('/')[-1][:-5]; c=json.load(open(f))
    P=json.load(open(f'data/demand/{cc}/postings.json'))
    cnt=[r for r in P if not r.get('excluded') and not r.get('duplicateOf')]
    n=sum(r['n'] for r in c['roles'].values())
    cmp(cc,'counted',n,len(cnt)); cmp(cc,'captured',c.get('captured'),len(P))
    cmp(cc,'withCert',c['withCert'],sum(1 for r in cnt if r.get('certs')))
    cmp(cc,'withClearance',c['withClearance'],sum(1 for r in cnt if r.get('clearance')))
    cmp(cc,'withResidency',c['withResidency'],sum(1 for r in cnt if r.get('residency')))
    cmp(cc,'employers',c['employers'],len({ekey(r['employer']) for r in cnt}))
    # certs
    cc_c=collections.Counter(x for r in cnt for x in r.get('certs') or [])
    site={CERTS[x['i']]['id']:x['n'] for x in c['certs']}
    cmp(cc,'cert counts',dict(sorted(site.items())),dict(sorted(cc_c.items())))
    # states
    st=collections.Counter(r.get('state') for r in cnt if r.get('state'))
    cmp(cc,'states',dict(sorted(dict(c['states']).items())),dict(sorted(st.items())))
    # roles
    for rid,r in c['roles'].items():
        rows=[x for x in cnt if x.get('role')==rid]
        cmp(cc,f'role {rid} n',r['n'],len(rows))
        cmp(cc,f'role {rid} withCert',r['withCert'],sum(1 for x in rows if x.get('certs')))
        cmp(cc,f'role {rid} withClearance',r['withClearance'],sum(1 for x in rows if x.get('clearance')))
        cmp(cc,f'role {rid} employers',r['employers'],len({ekey(x['employer']) for x in rows}))
        rc=collections.Counter(y for x in rows for y in x.get('certs') or [])
        cmp(cc,f'role {rid} certs',dict(sorted({CERTS[i]['id']:k for i,k in r['certs']}.items())),dict(sorted(rc.items())))
        fw=collections.Counter(FW.get(y,y) for x in rows for y in x.get('frameworks') or [])
        cmp(cc,f'role {rid} frameworks',dict(sorted(dict(r['frameworks']).items())),dict(sorted(fw.items())))
        rs=collections.Counter(x.get('state') for x in rows if x.get('state'))
        cmp(cc,f'role {rid} states',dict(sorted(dict(r['states']).items())),dict(sorted(rs.items())))
        cmp(cc,f'role {rid} generic',r['generic'],sum(1 for x in rows if x.get('genericCert') and not x.get('certs')))
    roles_in_data={x.get('role') for x in cnt}
    cmp(cc,'role set',sorted(c['roles'].keys()),sorted(roles_in_data))
    print(f'{cc}: counted {len(cnt)} of {len(P)}, {len(c["roles"])} roles checked')
print('mismatches:',bad)

# ---- part 2 ----
import json,re,glob,collections,statistics
h=open('dist/index.html').read()
G=json.loads(re.search(r'<script[^>]*type="application/json"[^>]*>(.*?)</script>',h,re.S).group(1)); CERTS=G['certs']
pat=json.load(open('data/demand/patterns.json'))
KIND={r['id']:r.get('kind') for r in pat['residency']}
DER=json.load(open('reports/derived.json'))['rows']
roles=json.load(open('data/demand/roles.json'))
RULE={c['id']:c.get('pay') for c in roles['countries']}
bad=0
def cmp(cc,what,a,b):
    global bad
    if a!=b: bad+=1; print(f'  MISMATCH {cc} {what}: site {str(a)[:200]} | recomputed {str(b)[:200]}')
def med(xs):
    s=sorted(xs); h=len(s)//2
    return s[h] if len(s)%2 else (s[h-1]+s[h])/2
def summ(xs):
    if not xs: return None
    return {'n':len(xs),'min':min(x[0] for x in xs),'max':max(x[1] for x in xs),'lo':med([x[0] for x in xs]),'hi':med([x[1] for x in xs]),'mid':med([(x[0]+x[1])/2 for x in xs])}
for f in sorted(glob.glob('dist/data/*.json')):
    cc=f.split('/')[-1][:-5]; c=json.load(open(f)); ins=c['ins']
    P=json.load(open(f'data/demand/{cc}/postings.json'))
    D={d['id']:d for d in DER[cc]}
    cnt=[r for r in P if not r.get('excluded') and not r.get('duplicateOf')]
    def bar(r):
        k=KIND.get(r.get('residency'))
        if k=='citizen': return 'citizen'
        if r.get('clearance'): return 'clearance'
        if k=='resident': return 'resident'
        if k=='rights': return 'rights'
        return 'none'
    bars=collections.Counter(bar(r) for r in cnt)
    cmp(cc,'bars',ins['bars'],{k:bars.get(k,0) for k in ('citizen','clearance','resident','rights','none')})
    lv=[0,0,0,0]; lr=collections.defaultdict(lambda:[0,0,0,0])
    for r in cnt:
        l=D[r['id']]['level']; lv[l]+=1; lr[r['role']][l]+=1
    cmp(cc,'levels all',ins['levels']['all'],lv)
    cmp(cc,'levels roles',{k:v for k,v in sorted(ins['levels']['roles'].items())},{k:v for k,v in sorted(lr.items())})
    j=[r for r in cnt if D[r['id']]['level']==0]
    cmp(cc,'junior n',ins['junior']['n'],len(j))
    cmp(cc,'junior hard',ins['junior']['hard'],sum(1 for r in j if bar(r) in('citizen','clearance','resident')))
    # pay
    rule=RULE.get(cc)
    if rule:
        copy={}
        for r in P:
            if r.get('duplicateOf') and not r.get('excluded') and r['duplicateOf'] not in copy and D[r['id']]['pay']: copy[r['duplicateOf']]=D[r['id']]['pay']
        rows=collections.defaultdict(list); other=0; day=[]
        for r in cnt:
            p=D[r['id']]['pay'] or copy.get(r['id'])
            l=D[r['id']]['level']
            if p and p['unit']==rule['period']: rows[r['role']].append((p['lo'],p['hi'],l))
            elif p:
                other+=1
                if p['unit']=='day': day.append((p['lo'],p['hi'],l))
        site=ins['pay']
        cmp(cc,'pay other',site['other'],other)
        cmp(cc,'pay day',site['day'],summ(day))
        for rid,xs in rows.items():
            s=dict(site['roles'].get(rid) or {}); s.pop('levels',None)
            cmp(cc,f'pay {rid}',s,summ(xs))
        cmp(cc,'pay role set',sorted(site['roles']),sorted(rows))
        allx=[x for xs in rows.values() for x in xs]
        cmp(cc,'pay levels',site['levels'],[summ([x for x in allx if x[2]==i]) for i in range(4)])
    else: cmp(cc,'pay none',ins.get('pay'),None)
    # level certs
    for i in range(4):
        rows_i=[r for r in cnt if D[r['id']]['level']==i]
        cmp(cc,f'level {i} withCert',ins['levelCerts'][i]['withCert'],sum(1 for r in rows_i if r.get('certs')))
        cc_c=collections.Counter(x for r in rows_i for x in r.get('certs') or [])
        for cid,n in ins['levelCerts'][i]['certs']:
            cmp(cc,f'level {i} cert {CERTS[cid]["id"]}',n,cc_c[CERTS[cid]['id']])
    # sources, first/last/updated
    print(f"{cc}: bars {dict(bars)} | levels {lv} | first {c.get('first')} last {c.get('last')} updated {c.get('updated')} | sources {c.get('sources')}")
print('mismatches:',bad)
