#!/usr/bin/env python3
"""Daily refresh for Gavo. Standard library only.

Reads three open sources, applies what changed to site/data, and writes a change log.
Safe by design: a source that fails, shrinks or changes shape is skipped and the last good data stays.
"""
import csv, io, json, re, sys, os, zipfile, datetime, unicodedata, urllib.request, collections
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA, HERE = os.path.join(ROOT, 'site', 'data'), os.path.join(ROOT, 'scripts')
TODAY = os.environ.get('GAVO_TODAY') or datetime.date.today().isoformat()
YEAR = max(2026, int(TODAY[:4]) if int(TODAY[5:7]) >= 10 else int(TODAY[:4]) - 1)   # latest year that is (nearly) complete; same rule as app.js
SRC = {
    'epoch': os.environ.get('GAVO_EPOCH', 'https://epoch.ai/data/data_centers/data_centers.zip'),
    'campus': os.environ.get('GAVO_CAMPUS', 'https://raw.githubusercontent.com/tedngai/datacenter-efficiency-study/HEAD/data/published/data_centers.csv'),
    'owid': os.environ.get('GAVO_OWID', 'https://raw.githubusercontent.com/owid/energy-data/master/owid-energy-data.csv'),
    'cities': os.environ.get('GAVO_CITIES', 'https://cdn.jsdelivr.net/npm/cities.json@1.1.67/cities.json')}
NAMES = {'epoch': 'Epoch AI, AI data centers', 'campus': 'Ted Ngai, AI Data Centers', 'owid': 'Our World in Data, energy'}
load = lambda p, d=None: json.load(open(p, encoding='utf-8')) if os.path.exists(p) else d
def save(p, o, rows=False):
    t = '[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in o) + '\n]\n' if rows else json.dumps(o, ensure_ascii=False, separators=(',', ':')) + '\n'
    with open(p + '.tmp', 'w', encoding='utf-8') as f: f.write(t)
    os.replace(p + '.tmp', p)
def get(u):
    if '://' not in u: return open(u, 'rb').read()
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Gavo daily update (https://github.com/Eddiektech/Gavo)'}), timeout=90).read()
rows = lambda b: list(csv.DictReader(io.StringIO(b.decode('utf-8-sig'))))
num = lambda v: float(v) if v not in (None, '') else None
norm = lambda s: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()).strip()
mwt = lambda v: f'{v / 1000:.1f} GW' if v >= 1000 else f'{v:.0f} MW'
ST = {'O': 'operating', 'P': 'partly open', 'U': 'under construction', 'N': 'planned', 'X': 'paused', 'L': 'status not stated'}

sites = load(f'{DATA}/campuses.json'); countries = load(f'{DATA}/countries.json'); iso = load(f'{HERE}/iso.json')
state = load(f'{HERE}/state.json', {}); meta = load(f'{DATA}/meta.json', {'sources': {}}); log = load(f'{DATA}/changes.json', [])
review = load(f'{HERE}/review.json', []); by = {s['n']: s for s in sites}; new, health = [], {}
def note(kind, name, text): new.append({'d': TODAY, 'k': kind, 'n': name, 't': text})
def queue(name, why):
    if not any(r['n'] == name for r in review): review.append({'d': TODAY, 'n': name, 'why': why})
def country_code(n):
    t = norm(n); return next((v[0] for v in iso.values() if norm(v[2]) == t), {'united states of america': 'US', 'usa': 'US', 'uk': 'GB', 'uae': 'AE'}.get(t))
def ensure_country(c):
    if c in countries: return
    v = next(v for v in iso.values() if v[0] == c); countries[c] = {'n': v[2], 'id': v[1], 'd': None, 'ey': None, 'ci': None, 'm': None}

# ---- 1. Epoch AI: dated build timelines
def tables(b):
    out = {}
    if b[:2] == b'PK':
        z = zipfile.ZipFile(io.BytesIO(b))
        for n in z.namelist():
            if n.lower().endswith('.csv'):
                r = rows(z.read(n))
                if r and {'Data center', 'Date', 'Power (MW)'} <= set(r[0]): out['tl'] = r
                elif r and {'Name', 'Country', 'Address'} <= set(r[0]): out['dc'] = r
    return out
def yearly(v):
    v = sorted(v); o = []
    for y in range(2023, 2036):
        q = [p for d, p in v if d[:4] <= str(y)]; o.append(round(q[-1]) if q else 0)
    return o
_g = None
def geocode(address, c):
    """City-level position, only when the match is unambiguous."""
    global _g
    if _g is None:
        _g = collections.defaultdict(list)
        for q in json.loads(get(SRC['cities'])): _g[(q['country'], norm(q['name']))].append((float(q['lat']), float(q['lng']), q['admin1'], q['name']))
    st = re.search(r'\b([A-Z]{2})\b(?:\s+\d{5})?', address) if c == 'US' else None
    for part in [p for p in address.split(',')][::-1]:
        m = _g.get((c, norm(re.sub(r'\d+', '', part))), [])
        if st: m = [q for q in m if q[2] == st.group(1)]
        if m and max(abs(q[0] - m[0][0]) + abs(q[1] - m[0][1]) for q in m) < .6: return m[0]
def epoch():
    t = tables(get(SRC['epoch'])); assert t.get('tl') and t.get('dc'), 'expected tables not found'
    n0 = state.get('epoch_n', 0); assert len(t['dc']) >= .9 * n0, f"only {len(t['dc'])} sites, had {n0}"
    mp = load(f'{HERE}/epoch_map.json'); added = state.setdefault('epoch_added', []); ser, tot = collections.defaultdict(list), {}
    for r in t['tl']:
        if re.match(r'20\d\d-\d\d', r['Date'] or ''): ser[r['Data center']].append((r['Date'], num(r['Power (MW)']) or 0))
    for r in t['dc']:
        n = r['Name']
        if not ser.get(n): continue
        target = mp[n] if isinstance(mp.get(n), str) else n; y = yearly(ser[n])
        if target not in by:
            c = country_code(r['Country']); g = c and geocode(r['Address'] or '', c)
            if not g: queue(n, 'New in Epoch AI, but its place could not be found automatically'); continue
            if any(norm(s['op']) in norm(r['Owner']) and abs(s['la'] - g[0]) + abs(s['lo'] - g[1]) < .35 for s in sites if len(s['op']) > 2): queue(n, 'New in Epoch AI, may already be on the map under another name'); continue
            ensure_country(c); op = re.sub(r'\s*#\w+', '', (r['Owner'] or 'Not disclosed').split(',')[0]).strip()
            s = dict(n=n, op=op, k='H' if re.search('amazon|google|microsoft|meta|oracle|alibaba|tencent', op, re.I) else 'A', c=c, ci=g[3], la=round(g[0], 3), lo=round(g[1], 3), mw=max(y), b='S', s='U', tl=y, u='https://epoch.ai/data/ai-data-centers', src='E', ap=1, ai='A')
            sites.append(s); by[n] = s; added.append(n); note('new', n, f'Added from Epoch AI: {mwt(max(y))} at full build.')
        tot[target] = [a + b for a, b in zip(tot[target], y)] if target in tot else y
    for n, y in tot.items():
        s = by[n]; old, top, was = s.get('tl'), max(y), s['mw']
        if old == y: continue
        s['tl'] = y; s['src'] = 'E'
        if s['b'] in 'SIE' or s['mw'] < top: s['mw'] = top; s['b'] = 'S'
        run = y[YEAR - 2023]; s['s'] = 'X' if s['s'] == 'X' else 'U' if not run else 'O' if run >= .75 * s['mw'] else 'P'
        if old and abs(s['mw'] - was) > .05 * was: note('size', n, f"Full size changed from {mwt(was)} to {mwt(s['mw'])}.")
        elif old: note('dates', n, 'Build timeline updated.')
    state['epoch_n'] = len(t['dc']); return len(t['dc'])

# ---- 2. Campus research: status, capacity and notes
MAP = {'operational': 'O', 'partially_operational': 'P', 'under_construction': 'U', 'planned': 'N'}
def campus():
    r = rows(get(SRC['campus'])); assert r and {'name', 'status', 'power_capacity_mw', 'status_note', 'country'} <= set(r[0]), 'columns changed'
    snap = state.get('campus', {}); assert len(r) >= .9 * len(snap), f'only {len(r)} rows, had {len(snap)}'
    now = {x['name']: [x['status'], x['power_capacity_mw'], x['it_load_mw'], x['status_note']] for x in r}
    for x in r:
        n, old = x['name'], snap.get(x['name'])
        if not snap or old == now[n]: continue          # the first run only records a baseline
        s = by.get(n)
        if s:
            if x['status_note'] and old and x['status_note'] != old[3]: s['nt'] = x['status_note']
            if not s.get('tl'):
                mw = num(x['power_capacity_mw']) or (num(x['it_load_mw']) or 0) * 1.2
                if mw and old and old[1:3] != now[n][1:3] and abs(mw - s['mw']) > 1: note('size', n, f"Full size changed from {mwt(s['mw'])} to {mwt(mw)}."); s['mw'] = round(mw, 1); s['b'] = 'R' if x['power_capacity_mw'] else 'I'
                k = MAP.get(x['status'])
                if k and old and old[0] != x['status'] and k != s['s']: note('status', n, f"Now {ST[k]} (was {ST[s['s']]})."); s['s'] = k
        elif snap and re.search(r'\bAI\b|GPU|supercomput', n + ' ' + x['status_note']): queue(n, 'New in the campus research list, check before adding')
    state['campus'] = now; return len(r)

# ---- 3. National grids
def owid():
    r = rows(get(SRC['owid'])); assert r and 'electricity_demand' in r[0], 'columns changed'
    f = lambda v: num(v) or 0; last = {}
    for x in r:
        if x['iso_code'] in iso and x['electricity_demand'] and int(x['year']) >= 2019: last[iso[x['iso_code']][0]] = x
    assert len(last) > 100, 'too few countries'
    for c, o in countries.items():
        e = last.get(c)
        if not e: continue
        v = [f(e['coal_electricity']), f(e['gas_electricity']), f(e['nuclear_electricity']), f(e['hydro_electricity']), f(e['solar_electricity']) + f(e['wind_electricity']), f(e['oil_electricity']) + f(e['biofuel_electricity']) + f(e['other_renewable_exc_biofuel_electricity'])]
        if o.get('ey') and int(e['year']) > o['ey'] and any(s['c'] == c for s in sites): note('grid', o['n'], f"National electricity figures updated to {e['year']}.")
        o.update(d=round(f(e['electricity_demand']), 1), ey=int(e['year']), ci=round(f(e['carbon_intensity_elec'])) if e['carbon_intensity_elec'] else None, m=[round(q / sum(v), 3) for q in v] if sum(v) else None)
    return len(last)

def main():
    import copy
    global sites, by
    for name, fn in (('epoch', epoch), ('campus', campus), ('owid', owid)):
        keep = copy.deepcopy((sites, countries, state, review)), len(new)
        try: health[name] = {'ok': True, 'n': fn()}
        except Exception as e:                      # keep yesterday's data for this source
            (a, b, c, d), k = keep; sites = a; by = {s['n']: s for s in sites}; countries.clear(); countries.update(b); state.clear(); state.update(c); review[:] = d; del new[k:]
            health[name] = {'ok': False, 'error': str(e)[:160]}; print(f'::warning::{NAMES[name]} skipped: {e}')
    assert len(sites) >= 300 and all(-90 <= s['la'] <= 90 and -180 <= s['lo'] <= 180 and 0 < s['mw'] < 20000 for s in sites), 'data check failed, nothing saved'
    for k, h in health.items(): meta['sources'][k] = {'name': NAMES[k], 'checked': TODAY if h['ok'] else meta['sources'].get(k, {}).get('checked'), 'ok': h['ok']}
    if new: meta['changed'] = TODAY
    meta.setdefault('changed', '2026-12-27'); meta['checked'] = TODAY if any(h['ok'] for h in health.values()) else meta.get('checked')
    save(f'{DATA}/campuses.json', sites, 1); save(f'{DATA}/countries.json', countries); save(f'{DATA}/meta.json', meta); save(f'{DATA}/changes.json', (new[::-1] + log)[:200], 1)
    save(f'{HERE}/state.json', state); save(f'{HERE}/review.json', review, 1)
    BASIS = {'R': 'reported', 'I': 'IT load plus 20%', 'S': 'satellite and permit estimate', 'E': 'placeholder, not published'}
    with open(f'{DATA}/gavo-ai-data-centres.csv', 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow('name,ai_use,operator,country,place,latitude,longitude,status,full_capacity_mw,capacity_basis,power,source'.split(','))
        for s in sorted(sites, key=lambda s: -s['mw']): w.writerow([s['n'], 'built for AI' if s['ai'] == 'A' else 'shared or cloud', s['op'], countries[s['c']]['n'], s.get('ci', ''), s['la'], s['lo'], ST[s['s']], s['mw'], BASIS[s['b']], s.get('p', ''), s.get('u', '')])
    print(json.dumps({'health': health, 'changes': len(new), 'review': len(review), 'sites': len(sites)}))
    if not any(h['ok'] for h in health.values()): sys.exit('every source failed')
if __name__ == '__main__': main()
