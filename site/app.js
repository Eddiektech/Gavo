{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const css = v => { const p = document.createElement('i'); p.style.color = `var(${v})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };
const fmt = (v, d) => v == null ? '–' : v.toLocaleString('en-GB', {maximumFractionDigits: d ?? (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2)});
const mwf = v => v >= 1000 ? fmt(v / 1000, 1) + ' GW' : fmt(v, v < 10 ? 1 : 0) + ' MW', twf = v => v >= 1 ? fmt(v, v < 100 ? 1 : 0) + ' TWh' : fmt(v * 1000, v < .01 ? 1 : 0) + ' GWh';
const ST = {O: 'Operating', P: 'Partly open', U: 'Under construction', N: 'Planned', L: 'Status not stated', X: 'Paused'};
const STG = [['O', 'Operating or partly open', '--op'], ['U', 'Under construction', '--uc'], ['N', 'Planned', '--pl'], ['L', 'Status not stated', '--un']];
const SZ = [['a', 'Under 10 MW', 0, 10], ['b', '10 to 100 MW', 10, 100], ['c', '100 to 500 MW', 100, 500], ['d', '500 MW to 1 GW', 500, 1000], ['e', '1 GW and over', 1000, 1e9]];
const TY = {H: 'Cloud and tech giants', C: 'Colocation', A: 'AI specialists', T: 'Telecoms and network', S: 'Public supercomputers', O: 'Other or not disclosed'};
const FUEL = ['Coal', 'Gas', 'Nuclear', 'Hydro', 'Wind and solar', 'Oil and other'];
const PW = [['dg', 'Dedicated or on-site gas'], ['df', 'Fuel cells'], ['dn', 'Dedicated nuclear'], ['dh', 'Hydro or geothermal supply'], ['dw', 'Wind or solar supply'], ['dx', 'Other or mixed dedicated'],
  ['g1', 'Grid, mostly gas'], ['g0', 'Grid, mostly coal'], ['g2', 'Grid, mostly nuclear'], ['g3', 'Grid, mostly hydro'], ['g4', 'Grid, mostly wind and solar'], ['g5', 'Grid, mostly oil or other'], ['gn', 'Grid mix not known']];
const pwc = p => /gas/i.test(p) ? 'dg' : /fuel/i.test(p) ? 'df' : /^nuclear/i.test(p) ? 'dn' : /hydro/i.test(p) ? 'dh' : /solar/i.test(p) ? 'dw' : 'dx';
const AREAS = {World: [-168, -56, 178, 78], 'North America': [-128, 22, -64, 54], 'Northern Virginia': [-78.6, 38.2, -76.7, 39.5], Texas: [-106, 26, -93.5, 36.5], Europe: [-11, 36, 32, 66], 'Middle East': [30, 12, 62, 40], India: [67, 6, 92, 35], 'South-East Asia': [94, -10, 128, 21], 'East Asia': [98, 20, 146, 47], Australasia: [112, -46, 179, -9], 'South America': [-82, -40, -34, 12], Africa: [-19, -35, 52, 37]};
const Y0 = 2026, Y1 = 2050;
// "Today" is the end of the latest year that is nearly over: from October that is this year, before then last year. Same rule as scripts/update.py.
const NOW = Math.max(Y0, new Date().getMonth() >= 9 ? new Date().getFullYear() : new Date().getFullYear() - 1);
// all-data-centre demand points (TWh); the AI part is derived below
const ext = (a, b) => { let r = Math.pow(b / a, .2) - 1, v = b, o = []; for (let i = 0; i < 15; i++) { if (i % 5 === 0) r *= .6; v *= 1 + r; o.push(v); } return o; };
const SC = {
  mid: {n: 'Stated policies (IEA, 2026)', p: {2025: 500, 2030: 1000, 2035: 1500}, last: 2035, v: '--op'},
  high: {n: 'High (BloombergNEF, 2026)', p: {2025: 501, 2030: 1114, 2035: 1837, 2050: 4627}, last: 2050, v: '--uc'},
  low: {n: 'Headwinds (IEA, 2025)', p: {2025: 485, 2030: 670, 2035: 700}, last: 2035, v: '--pl'}};
for (const s of Object.values(SC)) { const k = Object.keys(s.p).map(Number); s.y = {}; for (let y = 2025; y <= 2050; y++) { const b = k.find(q => q >= y); if (b == null) continue; const a = k.filter(q => q <= y).pop(); s.y[y] = a === b ? s.p[a] : s.p[a] * Math.pow(s.p[b] / s.p[a], (y - a) / (b - a)); } if (s.last < 2050) ext(s.p[2030], s.p[2035]).forEach((v, i) => s.y[2036 + i] = v); }
const AI0 = 150, AIS = .75;   // IEA: about 150 TWh in 2025, and about three quarters of growth to 2030
for (const s of Object.values(SC)) { const b = s.y[2025]; for (const y in s.y) s.y[y] = AI0 + AIS * (s.y[y] - b); s.last = 2030; }
let S = [], CO = {}, world, worldLow, states, mesh, stp, mode = 'globe', yf = NOW, hub = null, pins = [], mine = null, drawing = false, F = {ai: ['A'], q: '', c: [], op: [], st: [], sz: [], pw: [], ty: [], pub: 0}, year = NOW, shade = 'pct', scen = 'mid', util = 50, build = 100, sel = null, view = 'map', hits = [], sort = ['mw', -1], page = 0, dcv = '';
let sims = {g1: 75, e1: 40, g2: 12, e2: 18};
// a country's AI demand: its named sites to 2035, then growing in line with the world scenario
let NM = null;
const named = (c, y) => { if (!NM) { NM = {}; for (const s of S) if (!F.ai.length || F.ai.includes(s.ai)) { const o = NM[s.c] ??= {}; for (let q = 2026; q <= 2035; q++) o[q] = (o[q] || 0) + eff(s, q); } } return (NM[c]?.[y] || 0) * 8.76 * util / 1e5; };
const cdem = (c, y, s = scen) => y <= 2035 ? named(c, Math.max(2026, y)) : named(c, 2035) * SC[s].y[y] / SC[s].y[2035];
const start = s => s.y || (s.s === 'U' ? 2028 : 2031);
function cap(s, y) {               // megawatts running in year y, on announced plans
  if (s.s === 'X') return 0;
  if (s.tl) { const v = s.tl[Math.min(y, 2035) - 2023], top = Math.max(...s.tl); if (v < top || s.mw <= top) return v; const l = 2023 + s.tl.indexOf(top); return Math.min(s.mw, top + 400 * Math.max(0, y - l)); }
  if (s.s === 'O' || s.s === 'L') return s.mw;
  if (s.s === 'P') return s.mw * Math.min(1, .5 + .125 * (y - 2026));
  const a = start(s); return y < a ? 0 : Math.min(s.mw, (y - a + 1) * Math.max(250, s.mw / 8));
}
const open26 = s => s._26 ??= cap(s, NOW);   // already open, so the "gets built" slider leaves it alone
const eff = (s, y) => { const b = open26(s), v = cap(s, y); return y <= NOW ? v : b + (v - b) * build / 100; };   // after the "gets built" slider
const effF = (s, y) => { const a = Math.floor(y), t = y - a; return t ? eff(s, a) * (1 - t) + eff(s, a + 1) * t : eff(s, a); };
const twh = (s, y) => eff(s, y) * 8.76 * util / 1e5;
const grp = s => s.s === 'P' ? 'O' : s.s === 'X' ? 'N' : s.s;
const szk = s => SZ.find(z => s.mw < z[3])[0];

async function get(f) { const r = await fetch('data/' + f, {cache: 'no-cache'}); if (!r.ok) throw Error(f + ' ' + r.status); return r.json(); }
(async () => {
  try {
    const [cam, co, w, us, wl, meta, changes] = await Promise.all([get('campuses.json'), get('countries.json'), get('world.json'), get('states.json'), get('world-low.json'), get('meta.json'), get('changes.json')]);
    CO = co; world = w; states = us; worldLow = wl; fresh(meta, changes);
    S = cam.map(x => ({...x, big: x.lst ? 0 : 1}));
    S.forEach((s, i) => { s.i = i; const m = CO[s.c]?.m; s.pw = s.p ? pwc(s.p) : m ? 'g' + m.indexOf(Math.max(...m)) : 'gn'; s.t = (s.n + ' ' + s.op + ' ' + (s.own || '') + ' ' + (s.ci || '') + ' ' + CO[s.c].n).toLowerCase(); });
    const go = d => { if (d?.F) { F = {ai: ['A'], ...d.F}; year = d.year; shade = d.shade; scen = d.scen; util = d.util; build = d.build; sims = d.sims; dcv = d.dcv; sort = d.sort; mode = d.mode || mode; mine = d.mine || null; } boot(); };
    go();
  } catch (e) { console.error(e); $('load').textContent = 'The site data did not load. Reload the page to try again.'; }
})();

const day = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}) : 'not yet';
function fresh(m, ch) {
  $('fresh').textContent = `Sources checked ${day(m.checked)}`;
  $('when').textContent = `Sources last checked ${day(m.checked)}. The map last changed ${day(m.changed)}.`;
  $('src').innerHTML = Object.values(m.sources).map(s => `<li>${esc(s.name)}: ${s.ok ? `checked ${day(s.checked)}` : `could not be read today, so the last good copy is in use (${day(s.checked)})`}</li>`).join('');
  const K = {new: 'New site', status: 'Status', size: 'Size', dates: 'Dates', grid: 'Grid', data: 'Data'};
  $('chg').innerHTML = ch.length ? ch.map(c => `<tr><td>${day(c.d)}</td><td>${K[c.k] || ''}</td><td>${esc(c.n)}</td><td>${esc(c.t)}</td></tr>`).join('') : '<tr><td colspan="4">No changes yet. New sites and updated figures will appear here.</td></tr>';
  $('cited').textContent = `Gavo (${new Date().getFullYear()}). Map of AI data centres and their electricity demand. ${location.origin + location.pathname}. Data checked ${day(m.checked)}.`;
}
// ------------------------------------------------------------------ filters
function pass(s, skip) {
  return (skip === 'ai' || !F.ai.length || F.ai.includes(s.ai)) && (!F.q || s.t.includes(F.q)) && (skip === 'c' || !F.c.length || F.c.includes(s.c)) && (skip === 'op' || !F.op.length || F.op.includes(s.op)) && (skip === 'st' || !F.st.length || F.st.includes(grp(s)))
    && (skip === 'sz' || !F.sz.length || F.sz.includes(szk(s))) && (skip === 'pw' || !F.pw.length || F.pw.includes(s.pw)) && (skip === 'ty' || !F.ty.length || F.ty.includes(s.k)) && (!F.pub || s.b !== 'E');
}
const count = (k, f) => { const m = new Map(); for (const s of S) if (pass(s, k)) { const v = f(s); m.set(v, (m.get(v) || 0) + 1); } return m; };
function group(id, key, items, f) {
  const n = count(key, f), box = $(id), act = document.activeElement?.id;
  box.querySelectorAll('label').forEach(e => e.remove());
  box.insertAdjacentHTML('beforeend', items.filter(i => n.get(i[0]) || F[key].includes(i[0])).map(i => `<label class="chk"><input type="checkbox" id="${id + i[0]}" value="${i[0]}" ${F[key].includes(i[0]) ? 'checked' : ''}>${i[2]?.[0] === '-' ? `<i class="dot ${i[0] === 'N' ? 'ring' : ''}" style="background:var(${i[2]})"></i>` : ''}<span>${i[1]}</span><span>${fmt(n.get(i[0]) || 0, 0)}</span></label>`).join(''));
  if (act?.startsWith(id)) $(act)?.focus();
}
function picker(id, key, name) {
  const inp = $(id), pop = inp.nextElementSibling, tags = pop.nextElementSibling, f = s => s[key];
  const show = () => { const q = inp.value.toLowerCase(), n = [...count(key, f)].filter(([v]) => v !== 'Not disclosed' && name(v).toLowerCase().includes(q)).sort((a, b) => b[1] - a[1]).slice(0, 60);
    pop.innerHTML = n.map(([v, c]) => `<label class="chk"><input type="checkbox" value="${esc(v)}" ${F[key].includes(v) ? 'checked' : ''}><span>${esc(name(v))}</span><span>${fmt(c, 0)}</span></label>`).join('') || '<p class="sm mut" style="padding:8px 0">No match with the other filters on.</p>'; pop.hidden = false; };
  inp.onfocus = inp.onclick = show; inp.oninput = show;
  inp.onkeydown = e => { if (e.key === 'Escape') pop.hidden = true; if (e.key === 'Enter') { const b = pop.querySelector('input'); if (b && inp.value) b.click(); } };
  pop.onchange = e => { const v = e.target.value; F[key] = e.target.checked ? [...F[key], v] : F[key].filter(x => x !== v); inp.value = ''; if (key === 'c' && F.c.length === 1) fly(F.c[0]); changed(); };
  document.addEventListener('pointerdown', e => { if (!inp.parentNode.contains(e.target)) pop.hidden = true; });
  document.addEventListener('focusin', e => { if (!inp.parentNode.contains(e.target)) pop.hidden = true; });
  tags.onclick = e => { const b = e.target.closest('button'); if (b) { F[key] = F[key].filter(x => x !== b.dataset.v); changed(); } };
  return () => { tags.innerHTML = F[key].map(v => `<button class="tag" type="button" data-v="${esc(v)}" aria-label="Remove ${esc(name(v))}">${esc(name(v))}</button>`).join(''); };
}
let tagC, tagO;
const AIL = [['A', 'Built for AI'], ['B', 'Shared or cloud site that also runs AI']];
function rail() { group('fai', 'ai', AIL, s => s.ai); group('fst', 'st', STG, grp); group('fsz', 'sz', SZ.map(z => [z[0], z[1]]), szk); group('fpw', 'pw', PW, s => s.pw); group('fty', 'ty', Object.entries(TY), s => s.k); tagC(); tagO(); $('pub').checked = !!F.pub; }
function changed() { page = 0; NM = null; SHV = shadeOf(); hits = S.filter(s => pass(s)); rail(); if (sel && !hits.includes(sel)) sel = null; panels(); }
function active() { const n = F.c.length + F.op.length + F.st.length + F.sz.length + F.pw.length + F.ty.length + F.pub + (F.q ? 1 : 0); $('clr').hidden = !n; }
function reset() { F = {ai: ['A'], q: '', c: [], op: [], st: [], sz: [], pw: [], ty: [], pub: 0}; $('q').value = ''; changed(); }
function panels() { kpi(); side(); hist(); compare(); active(); draw(); if (view === 'sites') list(); }

// ------------------------------------------------------------------ summary
const mixOf = (arr, y) => { const v = [0, 0, 0, 0, 0, 0]; let un = 0; for (const s of arr) { const e = twh(s, y); if (!e) continue; const k = {dg: 1, df: 1, dn: 2, dh: 3, dw: 4}[s.pw], m = CO[s.c].m; if (k != null) v[k] += e; else if (m) m.forEach((x, i) => v[i] += e * x); else un += e; } return v; };
function kpi() {
  let n = 0, mw = 0, e = 0, est = 0, co = 0, wait = 0;
  for (const s of hits) { const c = effF(s, yf); if (c > 0) { n++; mw += c; const t = c * 8.76 * util / 1e5; e += t; if (s.b === 'E') est += t; co += t * (CO[s.c].ci || 450) / 1000; } else if (s.s !== 'X') wait += s.mw * build / 100; }
  $('kpi').innerHTML = `<div><b>${fmt(n, 0)}</b><small>AI sites running in ${year}, of ${fmt(hits.length, 0)} selected</small></div><div><b>${mwf(mw)}</b><small>capacity${wait ? `, ${mwf(wait)} still to open` : ''}</small></div><div><b>${twf(e)}</b><small>a year at ${util}% average use</small></div><div><b>${e ? Math.round(100 * est / e) : 0}%</b><small>of that rests on estimated sizes</small></div>`;
}
const bars = (rows, tag = 'div', suf = twf) => { const mx = Math.max(...rows.map(r => r[1]), 1e-9); return rows.map(r => `<${tag} class="bar" ${r[2] ? `type="button" data-k="${r[3]}" data-c="${esc(r[2])}"` : ''}><span>${esc(r[0])}</span><span class="num">${suf(r[1])}</span><i><u style="width:${100 * r[1] / mx}%"></u></i></${tag}>`).join(''); };
const siteBtns = el => el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sel = S[+b.dataset.s]; hub = null; $('hb').setAttribute('aria-pressed', false); focus(sel); panels(); });
const sbtn = (s, v) => `<button class="bar" type="button" data-s="${s.i}"><span>${esc(s.n)}</span><span class="num">${v}</span></button>`;
function hubSide(el) {
  const q = hits.filter(s => d3.geoDistance([s.lo, s.la], hub.c) * 6371 <= hub.r).sort((a, b) => eff(b, year) - eff(a, year) || b.mw - a.mw), mw = d3.sum(q, s => eff(s, year)), full = d3.sum(q, s => s.s === 'X' ? 0 : s.mw);
  if (!$('hr')) { el.innerHTML = `<div><h3>Measure a hub</h3><p class="sm mut">Move over the map, then click to fix the circle. Click again to release it.</p></div><label class="sm" for="hr">Radius <output id="hro"></output><input type="range" id="hr" min="25" max="500" step="25" value="${hub.r}"></label><div id="hres"></div><button class="btn" id="hx" type="button">Finish measuring</button>`; $('hr').oninput = e => { hub.r = +e.target.value; hubSide(el); draw(); }; $('hx').onclick = () => { hub = null; $('hb').setAttribute('aria-pressed', false); side(); draw(); }; }
  $('hro').textContent = hub.r + ' km'; $('hres').innerHTML = `<b style="font:600 32px/1 Spectral,serif">${mwf(mw)}</b><p class="sm mut">running in ${year}, across ${q.length} site${q.length === 1 ? '' : 's'}. ${mwf(full)} at full build.</p><p class="sm" style="margin:8px 0 12px"><strong>${twf(mw * 8.76 * util / 1e5)}</strong> a year. ${hub.r === 100 ? (mw >= 500 ? 'Big enough to count as a large hub on the IEA’s map (over 500 MW within 100 km).' : full >= 500 ? 'Under the IEA’s 500 MW large-hub mark now, over it at full build.' : 'Too small to show as a large hub on the IEA’s map.') : 'Set the radius to 100 km to match the IEA’s definition of a hub.'}</p>${q.slice(0, 7).map(s => sbtn(s, mwf(eff(s, year) || s.mw))).join('')}`; siteBtns($('hres'));
}
function news() { const y = year, prev = s => y === 2026 ? (s.tl ? s.tl[2] : 1) : eff(s, y - 1), q = hits.filter(s => s.s !== 'L' && prev(s) === 0 && eff(s, y) > 0).sort((a, b) => eff(b, y) - eff(a, y)); return q.length ? `<div><span class="lab">Switching on in ${y}: ${q.length} site${q.length > 1 ? 's' : ''}</span>${q.slice(0, 5).map(s => sbtn(s, mwf(eff(s, y)))).join('')}</div>` : ''; }
function side() {
  const el = $('side'); if (hub) return hubSide(el);
  if (!sel) {
    const by = new Map(), bo = new Map(); for (const s of hits) { const e = twh(s, year); by.set(s.c, (by.get(s.c) || 0) + e); if (s.op !== 'Not disclosed') bo.set(s.op, (bo.get(s.op) || 0) + e); }
    const top = m => [...m].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 6), mix = mixOf(hits, year), t = d3.sum(mix) || 1;
    el.innerHTML = hits.length ? `<div><h3>Your selection in ${year}</h3><p class="sm mut">Click a dot for its details, or a country or bar to filter.</p></div>${news()}<div><span class="lab">Electricity of these sites, by country</span>${bars(top(by).map(([c, v]) => [CO[c].n, v, c, 'c']), 'button')}${by.has('CN') ? '<p class="sm mut">China is probably well under-counted, because few of its AI sites are public.</p>' : ''}</div><div><span class="lab">By operator</span>${bars(top(bo).map(([o, v]) => [o, v, o, 'op']), 'button')}</div><div><span class="lab">Estimated power mix</span>${bars(mix.map((v, i) => [FUEL[i], 100 * v / t]).filter(r => r[1] >= .5).sort((a, b) => b[1] - a[1]), 'div', v => Math.round(v) + '%')}<p class="sm mut">Dedicated supply where known, today’s national grid mix elsewhere.</p></div>` : '<h3>No sites match</h3><p>Remove a filter to see more.</p>';
    el.querySelectorAll('button.bar').forEach(b => b.onclick = () => { const k = b.dataset.k, v = b.dataset.c, on = F[k].length === 1 && F[k][0] === v; F[k] = on ? [] : [v]; if (k === 'c') on ? area('World') : fly(v); changed(); }); siteBtns(el); return;
  }
  const s = sel, c = CO[s.c], ys = d3.range(2026, 2041), mx = Math.max(...ys.map(y => eff(s, y)), 1), e = twh(s, year);
  const basis = {R: s.big ? 'stated or reported' : 'from permit or planning records', I: 'IT load plus 20% for overheads', S: 'satellite and permit estimate, Epoch AI', E: 'not published, typical size for its type'}[s.b];
  const when = s.s === 'X' ? 'Paused, so not counted' : s.tl ? 'Build timeline from Epoch AI' : s.s === 'U' || s.s === 'N' ? (s.y ? `First power around ${s.y}, read from the source note` : `No date published. Assumed ${start(s)}`) : s.s === 'P' ? 'Assumed half open now, full by 2030' : s.s === 'L' ? 'Assumed running' : 'Running';
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${v}</dd>` : '';
  el.innerHTML = `<div style="display:grid;gap:4px"><h3>${esc(s.n)}</h3><p class="sm mut">${esc([s.ci, c.n].filter(Boolean).join(', '))}</p></div>
  <div><b style="font:600 32px/1 Spectral,serif">${twf(e)}</b><p class="sm mut">a year in ${year}, at ${util}% average use${s.b === 'E' ? '. Rough estimate' : ''}</p></div>
  <div><span class="lab">Capacity running, 2026 to 2040</span><div style="display:flex;gap:2px;align-items:end;height:64px" role="img" aria-label="Capacity by year, reaching ${mwf(mx)}">${ys.map(y => `<i title="${y}: ${mwf(eff(s, y))}" data-yy="${y}" style="flex:1;cursor:pointer;border-radius:2px 2px 0 0;height:${Math.max(2, 100 * eff(s, y) / mx)}%;background:var(${y === year ? '--uc' : '--op'})"></i>`).join('')}</div><p class="sm mut">${when}</p></div>
  <dl>${row('AI use', s.ai === 'A' ? 'Built for AI' : 'Shared or cloud site that also runs AI')}${row('Operator', esc(s.own || s.op))}${row('Status', ST[s.s])}${row('Full size', `${mwf(s.mw)}<br><span class="mut">${basis}</span>`)}${row('Power', s.p ? `${esc(s.p)}<br><span class="mut">${esc(s.pn)}</span>` : PW.find(p => p[0] === s.pw)[1])}${row('Grid carbon', c.ci ? `${c.ci} g CO₂ per kWh, ${c.ey}` : '')}${row('Chips', esc(s.ch))}${row('Compute', s.h ? `about ${fmt(s.h, 0)} H100-class chips` : '')}${row('Cooling', s.w ? esc({evaporative: 'Evaporative, uses water', dry_closed_loop: 'Dry or closed loop, little water', hybrid: 'Hybrid'}[s.w] || s.w) : '')}${row('Position', s.ap || s.pr === 'C' ? 'City level, not the exact building' : 'Site level')}</dl>
  ${s.nt ? `<p class="sm">${esc(s.nt)}</p>` : ''}${s.u && /^https?:/.test(s.u) ? `<p class="sm"><a href="${esc(s.u)}">Source for this site</a></p>` : ''}<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn on" id="pin" type="button">${pins.includes(s) ? 'Remove from compare' : pins.length > 3 ? 'Compare is full (4)' : 'Add to compare'}</button><button class="btn" id="back" type="button">Back</button></div>`;
  $('pin').disabled = pins.length > 3 && !pins.includes(s); $('pin').onclick = () => { pins.includes(s) ? pins.splice(pins.indexOf(s), 1) : pins.push(s); compare(); side(); draw(); }; el.querySelectorAll('[data-yy]').forEach(b => b.onclick = () => { stop(); setYear(+b.dataset.yy); });
  $('back').onclick = () => { sel = null; panels(); };
}

// ------------------------------------------------------------------ map
const cv = $('cv'), cx = cv.getContext('2d'); let W = 0, H = 0, T = d3.zoomIdentity, proj, geo, low, shapes, raf = 0, col = {};
let R0 = 200, GK = 1, rot = [92, -33], lastT = d3.zoomIdentity, ease = 0;
// 3D view: the camera looks from the south, so columns stand up instead of pointing at the viewer
const near1 = () => Math.max(0, Math.min(1, (GK - 1) / 1.6)), lean = () => 15 + 28 * near1(), tilt = () => Math.max(-88, Math.min(88, rot[1] + lean())), ctr = () => [-rot[0], -tilt()], cyG = () => H / 2 + R0 * GK * Math.sin(lean() / 57.3) * near1() + H * .055 * (1 - near1());
const calm = matchMedia('(prefers-reduced-motion:reduce)'), gp = d3.geoOrthographic().clipAngle(90).precision(.6), globe = () => mode === 'globe';
const zoomF = d3.zoom().scaleExtent([.9, 900]).on('zoom', e => { T = e.transform; $('tip').hidden = true; draw(); });
const zoomG = d3.zoom().scaleExtent([.7, 60]).on('zoom', e => { const t = e.transform; if (e.sourceEvent) { ease++; if (Math.abs(t.k - lastT.k) < 1e-6) { const f = 57.3 / (R0 * GK); rot = [rot[0] + (t.x - lastT.x) * f, Math.max(-85, Math.min(85, rot[1] - (t.y - lastT.y) * f))]; } } GK = t.k; lastT = t; $('tip').hidden = true; draw(); });
const zb = () => globe() ? zoomG : zoomF, sc = () => globe() ? GK * 1.6 : T.k;
function setMode(m) { mode = m; $('mg').setAttribute('aria-pressed', globe()); $('mf').setAttribute('aria-pressed', !globe()); const c = d3.select(cv); c.on('.zoom', null).call(zb()).on('dblclick.zoom', null); if (globe()) { lastT = d3.zoomIdentity.scale(GK); c.property('__zoom', lastT); } else { c.property('__zoom', T); } if (col.op) key(); draw(); }
function size() {
  const r = $('stage').getBoundingClientRect(); if (!r.width || (r.width === W && r.height === H)) return; const old = W && [(W / 2 - T.x) / T.k, (H / 2 - T.y) / T.k], first = !W; W = r.width; H = r.height; R0 = Math.min(W, H) * .425; const d = Math.min(2, devicePixelRatio || 1); cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0);
  if (!proj) { proj = d3.geoNaturalEarth1().scale(160).translate([0, 0]); const p = d3.geoPath(proj), nm = f => Object.values(CO).find(c => c.id === f.id)?.n || f.properties.name, ok = f => f.id !== '010'; geo = topojson.feature(world, world.objects.countries).features.filter(ok); low = topojson.feature(worldLow, worldLow.objects.countries).features.filter(ok); for (const f of [...geo, ...low]) { f.nm = nm(f); f.ct = d3.geoCentroid(f); f.ar = d3.geoArea(f); }
    shapes = geo.map(f => ({id: f.id, n: f.nm, p: new Path2D(p(f)), c: p.centroid(f), a: p.area(f), b: p.bounds(f)})); mesh = topojson.mesh(states, states.objects.states, (a, b) => a !== b); stp = new Path2D(p(mesh)); const seen = {}; S.forEach(s => { [s.x, s.yy] = proj([s.lo, s.la]); const k = s.lo + ',' + s.la; s.o = seen[k] = (seen[k] ?? -1) + 1; }); }
  if (first) { const [x0, y0] = proj([-168, 78]), [x1, y1] = proj([178, -56]), k = .94 * Math.min(W / 330 / 160 * 57.3, H / 230 / 160 * 57.3); T = d3.zoomIdentity.translate(W / 2, H / 2 + 18 * k).scale(k); setMode(mode); if (globe() && !calm.matches) { rot = [20, -18]; spin([92, -33], 1.35, 1600); } }
  else { T = d3.zoomIdentity.translate(W / 2 - old[0] * T.k, H / 2 - old[1] * T.k).scale(T.k); if (!globe()) d3.select(cv).property('__zoom', T); draw(); }
}
function spin(to, k, ms = 900) { const id = ++ease, a = rot.slice(), k0 = GK; let dl = to[0] - a[0]; dl = ((dl + 540) % 360 + 360) % 360 - 180; const go = t => { rot = [a[0] + dl * t, a[1] + (to[1] - a[1]) * t]; GK = Math.exp(Math.log(k0) + (Math.log(k) - Math.log(k0)) * t); lastT = d3.zoomIdentity.scale(GK); d3.select(cv).property('__zoom', lastT); draw(); }; if (calm.matches || !ms) return go(1); let t0 = 0; const f = n => { if (id !== ease) return; t0 ||= n; const t = Math.min(1, (n - t0) / ms); go(d3.easeCubicInOut(t)); if (t < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
function toBox(x0, y0, x1, y1, ms) { const k = Math.min(400, .94 * Math.min(W / (x1 - x0), H / (y1 - y0))), t = d3.zoomIdentity.translate(W / 2 - k * (x0 + x1) / 2, H / 2 - k * (y0 + y1) / 2).scale(k), c = d3.select(cv); (ms && !calm.matches ? c.transition().duration(ms) : c).call(zoomF.transform, t); }
function box(b, ms = 800) { // [west, south, east, north], in either view
  if (globe()) { const h = Math.max(b[3] - b[1], (b[2] - b[0]) * Math.cos((b[1] + b[3]) * Math.PI / 360) * H / W); return spin([-(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2], b[2] - b[0] > 300 ? 1 : Math.min(30, Math.max(1, 100 / Math.max(3, h))), ms); }
  const pts = []; for (let i = 0; i <= 8; i++) for (const y of [b[1], (b[1] + b[3]) / 2, b[3]]) pts.push(proj([b[0] + (b[2] - b[0]) * i / 8, y])); const [x0, x1] = d3.extent(pts, p => p[0]), [y0, y1] = d3.extent(pts, p => p[1]); toBox(x0, y0, x1, y1, ms);
}
const area = (a, ms) => a === 'World' && globe() ? spin([92, -33], 1.35, ms ?? 900) : box(AREAS[a], ms);
const focus = (s, d = 2.6) => box([s.lo - d * 1.4, s.la - d, s.lo + d * 1.4, s.la + d]);
function fly(c) { if (!proj) return; const q = S.filter(s => s.c === c), g = f => { const v = q.map(f).sort(d3.ascending); return [d3.quantile(v, .03), d3.quantile(v, .97)]; }, [a, b] = g(s => s.lo), [d, e] = g(s => s.la), p = 3; box([a - p, d - p, b + p, e + p]); }
function pos(s) { if (globe()) { if (d3.geoDistance([s.lo, s.la], ctr()) > 1.55) return null; const [x, y] = gp([s.lo, s.la]), f = Math.max(0, Math.min(1, (GK - 3) / 8)), r = f * 3.6 * Math.sqrt(s.o), a = s.o * 2.39996; return [x + r * Math.cos(a), y + r * Math.sin(a)]; }
  const f = s.o ? Math.max(0, Math.min(1, (T.k - 5) / 20)) : 0, r = f * 3.6 * Math.sqrt(s.o), a = s.o * 2.39996; return [s.x * T.k + T.x + r * Math.cos(a), s.yy * T.k + T.y + r * Math.sin(a)]; }
const inv = (x, y) => { if (globe()) return Math.hypot(x - W / 2, y - cyG()) < R0 * GK ? gp.invert([x, y]) : null; return proj.invert([(x - T.x) / T.k, (y - T.y) / T.k]); };
const rad = m => (1.7 + Math.sqrt(m) * .18) * Math.min(2.4, Math.max(.8, Math.pow(sc(), .26)));
function shadeOf() {
  if (shade === 'no') return null; const v = {}; for (const c in CO) { const o = CO[c]; v[o.id] = shade === 'twh' ? cdem(c, year) : shade === 'ci' ? o.ci : o.d ? 100 * cdem(c, year) / o.d : null; }
  return {v, st: {pct: [.5, 2, 5, 10, 20], twh: [1, 5, 20, 100, 400], ci: [50, 150, 300, 450, 600]}[shade], u: {pct: '%', twh: ' TWh', ci: ' g/kWh'}[shade]};
}
let SHV = null;
function colours() { col = {op: css('--op'), uc: css('--uc'), pl: css('--pl'), un: css('--un'), land: css('--land'), edge: css('--edge'), ink: css('--ink'), bg: css('--bg'), mut: css('--mut'), sea: css('--sea'), mine: css('--mine')}; const i = d3.interpolateLab(col.land, d3.interpolateLab(col.ink, col.bg)(.62)); col.ramp = d3.range(6).map(k => i(k / 5)); }
function key() {
  const g = SHV; $('key').innerHTML = [['--op', 'Running'], ['--uc', 'Being built'], ['--pl', 'Planned'], ...(hits.some(s => s.s === 'L') ? [['--un', 'Status not stated']] : [])].map(([c, n]) => `<span><i class="dot ${c === '--pl' ? 'ring' : ''}" style="background:var(${c})"></i>${n}</span>`).join('') + (globe() ? '<span>More buildings, more megawatts: a full one is 500 MW. Pale ones are still to come. Buildings are symbols, not to scale.</span>' : '<span>Bigger dot, more megawatts</span>')
    + (g ? `<span>${{pct: 'AI share of today’s electricity', twh: 'AI demand', ci: 'Grid carbon'}[shade]}: ${g.st.map((v, i) => `<i style="width:14px;height:11px;background:${col.ramp[i + 1]}"></i>${v}`).join(' ')}${g.u} and over</span>` : '');
}
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); }
function paint() {
  if (!proj || !W || $('stage').offsetParent === null) return; cx.clearRect(0, 0, W, H); const k = sc(), g = SHV, G = globe(); let pth;
  const fill = id => { const v = g?.v[id]; return v == null ? col.land : col.ramp[d3.bisectRight(g.st, v)]; };
  if (G) { const r = R0 * GK; const cy = cyG(); gp.scale(r).translate([W / 2, cy]).rotate([rot[0], tilt()]).clipExtent([[-20, -20], [W + 20, H + 20]]); pth = d3.geoPath(gp, cx); cx.beginPath(); cx.arc(W / 2, cy, r, 0, 7); cx.fillStyle = col.sea; cx.fill(); cx.lineWidth = .7; cx.strokeStyle = col.edge; for (const f of GK > 3.2 ? geo : low) { cx.beginPath(); pth(f); cx.fillStyle = fill(f.id); cx.fill(); cx.stroke(); } if (GK > 1.7) { cx.beginPath(); pth(mesh); cx.stroke(); }
    const sh = cx.createRadialGradient(W / 2 - r * .38, cy - r * .42, r * .15, W / 2, cy, r); sh.addColorStop(0, 'rgba(12,16,48,0)'); sh.addColorStop(.62, 'rgba(12,16,48,.03)'); sh.addColorStop(1, 'rgba(12,16,48,.17)'); cx.fillStyle = sh; cx.beginPath(); cx.arc(W / 2, cy, r, 0, 7); cx.fill(); }
  else { cx.save(); cx.translate(T.x, T.y); cx.scale(T.k, T.k); cx.lineWidth = .7 / T.k; cx.strokeStyle = col.edge; for (const s of shapes) { cx.fillStyle = fill(s.id); cx.fill(s.p); cx.stroke(s.p); } if (T.k > 2.2) { cx.lineWidth = .8 / T.k; cx.stroke(stp); } cx.restore(); }
  for (const s of S) s.X = null; const L = {L: [], O: [], U: [], N: []};
  for (const s of hits) { const p = pos(s); if (!p) continue; const [x, y] = p; if (x < -20 || y < -20 || x > W + 20 || y > H + (G ? 260 : 20)) continue; const c = effF(s, yf), l = s.s === 'L' ? 'L' : c > 0 ? 'O' : grp(s) === 'O' ? 'U' : grp(s); s.X = x; s.Y = y; s.C = c; s.R = rad(l === 'O' ? c : s.mw); s.L = l; L[l].push(s);
    if (G) { s.top = s.s === 'X' ? s.mw : Math.max(c, open26(s) + (s.mw - open26(s)) * build / 100, 1); s.f3 = frame3(s); s.R = extent3(s); } }
  if (G) buildings([...L.L, ...L.N, ...L.U, ...L.O]);
  if (!G) for (const [t, c] of [['L', 'un'], ['N', 'pl'], ['U', 'uc'], ['O', 'op']]) { L[t].sort((a, b) => b.R - a.R); for (const s of L[t]) { cx.beginPath(); cx.arc(s.X, s.Y, Math.max(2, s.R), 0, 7); if (t === 'N') { cx.lineWidth = 1.6; cx.strokeStyle = col.pl; cx.stroke(); } else { cx.globalAlpha = .86; cx.fillStyle = col[c]; cx.fill(); cx.globalAlpha = 1; cx.lineWidth = 1; cx.strokeStyle = col.edge; cx.stroke(); }
    if (timer && t === 'O' && 0) { const y0 = Math.floor(yf), age = yf - y0; if (y0 < 2050 && eff(s, y0) === 0) { cx.globalAlpha = 1 - age; cx.lineWidth = 2.5; cx.strokeStyle = col.op; cx.beginPath(); cx.arc(s.X, s.Y, s.R + 4 + 26 * age, 0, 7); cx.stroke(); cx.globalAlpha = 1; } } } }
  if (hub) { const p = d3.geoPath(G ? gp : d3.geoNaturalEarth1().scale(160 * T.k).translate([T.x, T.y]), cx); cx.beginPath(); p(d3.geoCircle().center(hub.c).radius(hub.r / 111.2)()); cx.globalAlpha = .14; cx.fillStyle = col.mine; cx.fill(); cx.globalAlpha = 1; cx.lineWidth = 2; cx.strokeStyle = col.mine; cx.stroke(); }
  const used = [], put = (t, x, y, f, c, al) => { cx.font = f; const w = cx.measureText(t).width, x0 = al ? x : x - w / 2, b = [x0 - 3, y - 13, x0 + w + 3, y + 4]; if (x0 < 4 || x0 + w > W - 4 || y < 66 || y > H - 6 || used.some(u => b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1])) return 0; used.push(b); cx.lineWidth = 3.5; cx.strokeStyle = col.bg; cx.lineJoin = 'round'; cx.strokeText(t, x0, y); cx.fillStyle = c; cx.fillText(t, x0, y); return 1; };
  const lab = (s, f = '500 13px Inter,sans-serif') => put(s.n.length > 34 ? s.n.slice(0, 33) + '…' : s.n, s.X + s.R + (G ? 8 : 5), s.Y + 4, f, col.ink, 1);
  if (sel?.X != null) lab(sel, '600 14px Inter,sans-serif'); let q = 0; for (const s of [...L.O, ...L.U, ...L.N].sort((a, b) => G ? b.mw - a.mw : b.R - a.R)) { if (q >= (k > 7 ? 14 : k > 2.5 ? 7 : timer ? 0 : 3)) break; if (s.X > 0 && s.X < W) q += lab(s); }
  if (G) { for (const f of low) if (f.ar * GK * GK > .022 && GK < 14 && d3.geoDistance(f.ct, ctr()) < 1.15) { const [x, y] = gp(f.ct); put(f.nm, x, y, '13px Inter,sans-serif', col.mut); } }
  else for (const s of shapes) if ((s.b[1][0] - s.b[0][0]) * T.k > s.n.length * 9 && s.a * T.k * T.k > 2600 && T.k < 40) put(s.n, s.c[0] * T.k + T.x, s.c[1] * T.k + T.y, '13px Inter,sans-serif', col.mut);
  if (!G) for (const [s, c] of [...pins.map((s, i) => [s, css(PC[i])]), ...(sel ? [[sel, col.ink]] : [])]) if (s.X != null) { cx.lineWidth = 2.5; cx.strokeStyle = c; cx.beginPath(); cx.arc(s.X, s.Y, Math.max(4, s.R) + 4, 0, 7); cx.stroke(); }
}
// Each site is drawn as a campus of data halls standing on the ground: one full hall is 500 MW.
// Solid halls are running in the chosen year, pale ones are still to come.
const HALL = 500, hallPx = () => Math.max(3.4, Math.min(42, 2.5 + GK * 1.15));
const nHalls = s => Math.max(1, Math.ceil(s.top / HALL - .05));
function frame3(s) {         // screen direction and depth of east, north and up at this site
  const r = Math.PI / 180, l = s.lo * r, f = s.la * r, [l0, f0] = ctr().map(v => v * r), X = [-Math.sin(l0), Math.cos(l0), 0], Y = [-Math.sin(f0) * Math.cos(l0), -Math.sin(f0) * Math.sin(l0), Math.cos(f0)], Z = [Math.cos(f0) * Math.cos(l0), Math.cos(f0) * Math.sin(l0), Math.sin(f0)];
  const p = v => [v[0] * X[0] + v[1] * X[1], -(v[0] * Y[0] + v[1] * Y[1] + v[2] * Y[2]), v[0] * Z[0] + v[1] * Z[1] + v[2] * Z[2]];
  const e = p([-Math.sin(l), Math.cos(l), 0]), n = p([-Math.sin(f) * Math.cos(l), -Math.sin(f) * Math.sin(l), Math.cos(f)]), u = p([Math.cos(f) * Math.cos(l), Math.cos(f) * Math.sin(l), Math.sin(f)]), c = Math.cos(.5), d = Math.sin(.5);
  return {a: e.map((v, i) => v * c + n[i] * d), b: n.map((v, i) => v * c - e[i] * d), u};
}
const TONE = {}, tone = c => TONE[c] ??= {c, dark: String(d3.rgb(c).darker(.9)), roof: d3.interpolateRgb(c, '#ffffff')(.7)};
const STEEL = {wall: '#e3e6ec', side: '#aab0be', roof: '#f3f4f7', slat: '#6d7486', deck: '#c3c8d3', kit: '#8b92a2', kitS: '#636a7a', kitT: '#d5d9e1', fan: '#343947', glass: '#7fb0d8', glassS: '#4c7ba3'};
function dims(s) { const px = hallPx(), n = nHalls(s), k = n === 1 ? Math.max(.45, Math.min(1, Math.sqrt(s.top / HALL))) : 1, L = px * 2.05 * k, D = px * .86 * k, gx = L * 1.2, gy = D * 1.62, cols = Math.max(1, Math.round(Math.sqrt(n * gy / gx))), rows = Math.ceil(n / cols); return {px, n, k, L, D, H: px * .68 * Math.max(.6, k), gx, gy, cols, rows, W2: cols * gx / 2, D2: rows * gy / 2}; }
function buildings(q) {
  const ns = {O: col.op, U: col.uc, N: col.pl, L: col.un}; q.sort((a, b) => a.Y - b.Y);
  for (const s of q) {
    const F = s.f3, t = tone(ns[s.L]), m = dims(s), {px, n, L, D} = m, fine = px > 8, run = s.L === 'O' || s.L === 'L', fb = F.b[2] > 0 ? 1 : -1, fa = F.a[2] > 0 ? 1 : -1;
    const P = (a, b, h) => [s.X + F.a[0] * a + F.b[0] * b + F.u[0] * h, s.Y + F.a[1] * a + F.b[1] * b + F.u[1] * h];
    const face = (pts, c) => { cx.beginPath(); pts.forEach((p, i) => i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1])); cx.closePath(); cx.fillStyle = c; cx.fill(); };
    const front = (a, b, l, d, h0, h1, c) => face([P(a - l / 2, b + fb * d / 2, h0), P(a + l / 2, b + fb * d / 2, h0), P(a + l / 2, b + fb * d / 2, h1), P(a - l / 2, b + fb * d / 2, h1)], c);
    const end = (a, b, l, d, h0, h1, c) => face([P(a + fa * l / 2, b - d / 2, h0), P(a + fa * l / 2, b + d / 2, h0), P(a + fa * l / 2, b + d / 2, h1), P(a + fa * l / 2, b - d / 2, h1)], c);
    const top = (a, b, l, d, h, c) => face([P(a - l / 2, b - d / 2, h), P(a + l / 2, b - d / 2, h), P(a + l / 2, b + d / 2, h), P(a - l / 2, b + d / 2, h)], c);
    const pad = px * .3, on = s === sel || pins.includes(s), pads = [P(-m.W2 - pad, -m.D2 - pad, 0), P(m.W2 + pad, -m.D2 - pad, 0), P(m.W2 + pad, m.D2 + pad, 0), P(-m.W2 - pad, m.D2 + pad, 0)];
    if (px > 5) { cx.globalAlpha = .3; face(pads, d3.interpolateRgb(t.c, '#7d8494')(.45)); cx.globalAlpha = 1; }
    if (on) { cx.beginPath(); pads.forEach((p, i) => i ? cx.lineTo(...p) : cx.moveTo(...p)); cx.closePath(); cx.lineWidth = 2.5; cx.strokeStyle = s === sel ? col.ink : css(PC[pins.indexOf(s)]); cx.stroke(); }
    const hall = (a, b, h, al) => { cx.globalAlpha = al;
      if (!fine) { front(a, b, L, D, 0, h, t.c); end(a, b, L, D, 0, h, t.dark); top(a, b, L, D, h, t.roof); if (px > 4.5) top(a, b, L * .74, D * .3, h, t.dark); cx.globalAlpha = 1; return; }
      const o = h * .75; cx.globalAlpha = al * .22; face([P(a - L / 2, b - fb * D / 2, 0), P(a - L / 2 - fa * o * .5, b - fb * (D / 2 + o), 0), P(a + L / 2 - fa * o * .5, b - fb * (D / 2 + o), 0), P(a + L / 2, b - fb * D / 2, 0)], '#0a0d18'); face([P(a - fa * L / 2, b + fb * D / 2, 0), P(a - fa * (L / 2 + o * .5), b + fb * (D / 2 - o), 0), P(a - fa * (L / 2 + o * .5), b - fb * (D / 2 + o), 0), P(a - fa * L / 2, b - fb * D / 2, 0)], '#0a0d18'); cx.globalAlpha = al;
      const y = h * .64, sl = Math.round(L / px * 9);
      front(a, b, L, D, 0, y, STEEL.wall); front(a, b, L, D, y, h, t.c); end(a, b, L, D, 0, y, STEEL.side); end(a, b, L, D, y, h, t.dark);
      cx.strokeStyle = STEEL.slat; cx.lineWidth = Math.max(.6, px * .035); cx.beginPath(); for (let i = 1; i < sl; i++) { if (i % 5 === 0) continue; const x = a - L / 2 + L * i / sl, y0 = b + fb * D / 2; cx.moveTo(...P(x, y0, y * .18)); cx.lineTo(...P(x, y0, y * .82)); } cx.stroke();
      top(a, b, L, D, h, STEEL.roof); top(a, b, L * .93, D * .82, h, STEEL.deck);
      const u = px > 14 ? 7 : 5, kl = L * .86 / u, kh = px * .1; for (const r of [-fb, fb]) for (let i = 0; i < u; i++) { const x = a - L * .43 + kl * (i + .5), z = b + r * D * .2; front(x, z, kl * .72, D * .24, h, h + kh, STEEL.kit); end(x, z, kl * .72, D * .24, h, h + kh, STEEL.kitS); top(x, z, kl * .72, D * .24, h + kh, STEEL.kitT); if (px > 13) { const c = P(x, z, h + kh); cx.fillStyle = STEEL.fan; cx.beginPath(); cx.ellipse(c[0], c[1], kl * .2, kl * .14, 0, 0, 7); cx.fill(); } }
      // office block with glass, on the corner facing the viewer
      const ol = L * .2, od = D * .3, oa = a - fa * (L / 2 - ol * .7), ob = b + fb * (D / 2 + od / 2), oh = h * .62; front(oa, ob, ol, od, 0, oh, STEEL.glass); end(oa, ob, ol, od, 0, oh, STEEL.glassS); top(oa, ob, ol, od, oh, STEEL.roof);
      cx.globalAlpha = 1; };
    const G = d3.range(n).map(i => ({i, a: (i % m.cols + .5) * m.gx - m.W2, b: m.D2 - (Math.floor(i / m.cols) + .5) * m.gy})).sort((g, h) => P(g.a, g.b, 0)[1] - P(h.a, h.b, 0)[1]);
    for (const g of G) { const part = n === 1 ? (s.C > 0 ? Math.max(.4, Math.min(1, s.C / s.top)) : 0) : Math.max(0, Math.min(1, (s.C - g.i * HALL) / HALL));
      if (!run) hall(g.a, g.b, m.H, s.L === 'U' ? .85 : .6); else { if (part < .98) hall(g.a, g.b, m.H, .3); if (part > .04) hall(g.a, g.b, m.H * Math.max(.3, part), 1); } }
  }
}
const extent3 = s => { const m = dims(s); return Math.max(m.W2, m.D2); };
function near(ev) { const [x, y] = d3.pointer(ev, cv); let b = null, bd = 1e9; for (const s of hits) { if (s.X == null) continue; const d = Math.hypot(s.X - x, s.Y - y) - s.R * (globe() ? .9 : 1); if (d < (ev.pointerType === 'touch' ? 14 : 6) && d < bd) { bd = d; b = s; } } return [b, x, y]; }
function land(x, y) { const ll = inv(x, y); if (!ll || !isFinite(ll[0])) return null; const f = geo.find(f => { const b = f.bb ??= d3.geoBounds(f); return ll[1] >= b[0][1] && ll[1] <= b[1][1] && (b[0][0] > b[1][0] || ll[0] >= b[0][0] && ll[0] <= b[1][0]) && d3.geoContains(f, ll); }); return f && Object.keys(CO).find(c => CO[c].id === f.id); }
let tipRaf = 0;
cv.addEventListener('pointermove', ev => { if (ev.pointerType === 'touch' || ev.buttons || tipRaf) return; tipRaf = requestAnimationFrame(() => { tipRaf = 0; const t = $('tip'), [s, x, y] = near(ev); 
  if (hub && !hub.lock) { const ll = inv(x, y); if (ll) { hub.c = ll; draw(); side(); } t.hidden = true; cv.style.cursor = 'crosshair'; return; }
  let h = ''; const c = s ? null : land(x, y); cv.style.cursor = s || c && hits.some(q => q.c === c) ? 'pointer' : 'grab';
  if (s) h = `<strong>${esc(s.n)}</strong><br>${esc(s.op)}<br>${ST[s.s]}, ${mwf(s.mw)}${s.b === 'E' ? ' (estimate)' : ''}<br>${twf(twh(s, year))} in ${year}`;
  else if (c) { const d = cdem(c, year), n = hits.filter(q => q.c === c).length; h = `<strong>${esc(CO[c].n)}</strong>, ${year}<br>${n ? `${n} AI site${n > 1 ? 's' : ''}, ${twf(d)}` : 'No AI site found'}${CO[c].d && d ? `<br>${fmt(100 * d / CO[c].d, 1)}% of today’s electricity` : ''}${n ? '<br>Click to zoom in and filter' : ''}`; }
  if (!h) { t.hidden = true; return; } t.innerHTML = h; t.hidden = false; t.style.left = Math.min(x + 14, W - t.offsetWidth - 6) + 'px'; t.style.top = (y + 18 + t.offsetHeight > H ? y - t.offsetHeight - 10 : y + 18) + 'px'; }); });
cv.addEventListener('pointerleave', () => $('tip').hidden = true);
cv.addEventListener('click', ev => { const [s, x, y] = near(ev); $('tip').hidden = true;
  if (hub) { const ll = inv(x, y); if (ll) { hub.lock = ev.pointerType === 'touch' || !hub.lock; hub.c = ll; side(); draw(); } return; }
  if (s) { sel = s; side(); draw(); if (innerWidth <= 1120) $('side').scrollIntoView({behavior: calm.matches ? 'auto' : 'smooth', block: 'nearest'}); return; }
  if (sel) { sel = null; side(); draw(); return; }
  const c = land(x, y); if (c && hits.some(q => q.c === c) && !(F.c.length === 1 && F.c[0] === c)) { F.c = [c]; fly(c); changed(); } });

// ---- time
let timer = 0;
function setYear(y, keep) { year = y; if (!keep) yf = y; $('yr').value = y; $('yo').textContent = y; SHV = shadeOf();
  $('tnote').textContent = y <= 2035 ? 'Dots follow announced dates. Where none is published, building sites are assumed to open in 2028 and planned ones in 2031.' : 'No named site has a schedule this far out, so dots stop changing. Country shading carries the forecast, using the ' + SC[scen].n + ' scenario.'; key(); kpi(); side(); hist(); draw(); }
function stop() { cancelAnimationFrame(timer); timer = 0; yf = year; $('play').textContent = 'Play'; draw(); }
function play(to = Y1) { if (timer) return stop(); if (year >= to) setYear(Y0); $('play').textContent = 'Pause'; let t0 = 0, a = year; const ms = calm.matches ? 900 : 1300, step = n => { t0 ||= n; const v = Math.min(to, a + (n - t0) / ms), y = Math.floor(v); yf = calm.matches ? y : v; if (y !== year) setYear(y, 1); else if (!calm.matches) { kpi(); draw(); } if (v >= to) return stop(); timer = requestAnimationFrame(step); }; timer = requestAnimationFrame(step); }
function hist() { const el = $('hist'), v = d3.range(Y0, Y1 + 1).map(y => d3.sum(hits, s => eff(s, y))), m = Math.max(...v, 1); el.innerHTML = v.map((q, i) => `<button type="button" tabindex="-1" data-y="${Y0 + i}" title="${Y0 + i}: ${mwf(q)} running" class="${Y0 + i === year ? 'on' : ''}"><i style="height:${Math.max(2, 100 * q / m)}%"></i></button>`).join(''); }

// ---- compare
const PC = ['--op', '--uc', '--pl', '--mine'];
function compare() { const el = $('cmp'); el.hidden = !pins.length; if (!pins.length) return; const ys = d3.range(2026, 2041), mx = Math.max(...pins.flatMap(s => ys.map(y => eff(s, y))), 1), w = el.clientWidth - 32 || 600, h = 150, x = d3.scaleLinear([2026, 2040], [54, w - 8]), y = d3.scaleLinear([0, mx], [h - 22, 8]).nice(4);
  el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3>Compare sites</h3><button class="btn" id="cx" type="button">Clear</button></div><p class="sm mut">${pins.length < 2 ? 'Pick another site and add it to compare.' : 'Capacity running each year.'}</p><svg width="${w}" height="${h}" style="display:block" role="img" aria-label="Capacity by year for the compared sites">${y.ticks(3).map(t => `<line x1="54" x2="${w - 8}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="48" y="${y(t) + 4}" text-anchor="end" font-size="13" fill="var(--mut)">${mwf(t)}</text>`).join('')}${[2026, 2030, 2035, 2040].map(t => `<text x="${x(t)}" y="${h - 4}" text-anchor="${t === 2040 ? 'end' : 'middle'}" font-size="13" fill="var(--mut)">${t}</text>`).join('')}${pins.map((s, i) => `<path d="${d3.line(d => x(d), d => y(eff(s, d)))(ys)}" fill="none" stroke="var(${PC[i]})" stroke-width="2.5"/>`).join('')}</svg>
  <div class="tags">${pins.map((s, i) => `<button class="tag" type="button" data-p="${i}" aria-label="Remove ${esc(s.n)}"><i class="dot" style="background:var(${PC[i]});margin-inline-end:7px"></i>${esc(s.n)}: ${mwf(s.mw)}, ${twf(twh(s, year))} in ${year}</button>`).join('')}</div>`;
  $('cx').onclick = () => { pins = []; compare(); side(); draw(); }; el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { pins.splice(+b.dataset.p, 1); compare(); side(); draw(); }); }

// ---- tour
const sumIn = (f, y) => { const q = S.filter(s => s.ai === 'A' && f(s)); return {n: q.filter(s => eff(s, y) > 0).length, mw: d3.sum(q, s => eff(s, y)), t: d3.sum(q, s => twh(s, y)), all: q.length}; }, inB = b => s => s.lo > b[0] && s.la > b[1] && s.lo < b[2] && s.la < b[3];
const TOUR = [
  {h: 'Where AI runs today', y: NOW, a: 'World', t: () => { const w = sumIn(() => 1, NOW), u = sumIn(s => s.c === 'US', NOW); return `${w.n} AI sites are running, using about ${twf(w.t)} a year. The US has ${Math.round(100 * u.t / w.t)}% of that.`; }},
  {h: 'Texas, the biggest building site', y: 2030, a: 'Texas', t: () => { const b = AREAS.Texas, x = sumIn(inB(b), NOW), z = sumIn(inB(b), 2030); return `In and around Texas, capacity would go from ${mwf(x.mw)} now to ${mwf(z.mw)} by 2030 if every announced site opens on time.`; }},
  {h: 'Memphis brings its own gas', y: 2027, p: 'xAI Colossus 2', t: s => `xAI’s Colossus 2 has gas turbines and batteries on site. It would reach ${mwf(eff(s, 2027))} in 2027.`},
  {h: 'One site, five gigawatts', y: 2035, p: 'Meta Hyperion (Richland Parish)', t: s => `Meta’s Hyperion in Louisiana is planned at ${mwf(s.mw)}. By 2035 it alone could use ${twf(twh(s, 2035))} a year, with new gas plants alongside.`},
  {h: 'Johor, across from Singapore', y: 2030, b: [102.2, .8, 105, 2.6], t: () => { const m = sumIn(s => s.c === 'MY', 2030); return `Malaysia has ${m.all} AI sites here, most of them in Johor. By 2030 they would use ${twf(m.t)}, about ${fmt(100 * m.t / CO.MY.d, 1)}% of the country’s electricity today.`; }},
  {h: 'The Gulf joins in', y: 2030, b: [36, 15, 60, 33], t: () => { const g = sumIn(s => 'AE SA QA BH OM KW'.split(' ').includes(s.c), 2030), n = sumIn(s => 'AE SA QA BH OM KW'.split(' ').includes(s.c), NOW); return `Gulf states would go from ${mwf(n.mw)} to ${mwf(g.mw)} by 2030 on announced plans.`; }},
  {h: 'Your turn', y: NOW, a: 'World', t: () => 'Press Play, click a country, or measure a hub. The two “What if” sliders below the map change every figure.'}];
let ti = -1;
function tour(i) { ti = i; const el = $('tour'); el.hidden = i < 0; if (i < 0) return; stop(); if (i === 0) { reset(); } hub = null; $('hb').setAttribute('aria-pressed', false); const q = TOUR[i], s = q.p && S.find(s => s.n === q.p); sel = s || null; setYear(q.y); if (s) focus(s, 6); else q.b ? box(q.b, 1100) : area(q.a, 1100);
  el.innerHTML = `<h3>${q.h}</h3><p class="sm">${esc(q.t(s))}</p><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><button class="btn" id="tb" type="button" ${i ? '' : 'disabled'}>Back</button><button class="btn on" id="tn" type="button">${i < TOUR.length - 1 ? 'Next' : 'Finish'}</button><span class="sm mut" style="margin-inline-start:auto">${i + 1} of ${TOUR.length}</span><button class="btn" id="tc" type="button" aria-label="Close the tour">×</button></div>`;
  $('tb').onclick = () => tour(i - 1); $('tn').onclick = () => tour(i < TOUR.length - 1 ? i + 1 : -1); $('tc').onclick = () => tour(-1); $('tn').focus({preventScroll: true}); }

// ------------------------------------------------------------------ list
const COLS = [['n', 'Site'], ['op', 'Operator'], ['c', 'Country'], ['s', 'Status'], ['mw', 'Full size', 1], ['e', '', 1], ['pw', 'Power']];
function rows() { const [k, d] = sort, f = {c: s => CO[s.c].n, s: s => ST[s.s], e: s => twh(s, year), pw: s => PW.findIndex(p => p[0] === s.pw)}[k] || (s => s[k]); return hits.slice().sort((a, b) => { const x = f(a), y = f(b); return d * (typeof x === 'string' ? x.localeCompare(y) : x - y) || a.i - b.i; }); }
function list() {
  const r = rows(), n = 50, last = Math.max(0, Math.ceil(r.length / n) - 1); page = Math.min(page, last);
  $('lcount').textContent = `${fmt(r.length, 0)} sites match. Electricity is for ${year}. An asterisk marks an estimated size.`;
  $('lh').innerHTML = '<tr>' + COLS.map(c => `<th class="${c[2] ? 'r' : ''}" aria-sort="${sort[0] === c[0] ? (sort[1] > 0 ? 'ascending' : 'descending') : 'none'}"><button data-k="${c[0]}" style="border:0;background:none;padding:6px 0;font-weight:600">${c[1] || 'Electricity a year'}${sort[0] === c[0] ? (sort[1] > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('') + '</tr>';
  $('lb').innerHTML = r.slice(page * n, page * n + n).map(s => `<tr><td><button data-i="${s.i}" style="border:0;background:none;padding:0;text-align:start;color:var(--op);text-decoration:underline">${esc(s.n)}</button></td><td>${esc(s.op)}</td><td>${esc(CO[s.c].n)}</td><td>${ST[s.s]}</td><td class="r num">${mwf(s.mw)}${s.b === 'E' ? '*' : ''}</td><td class="r num">${twf(twh(s, year))}</td><td>${s.p ? esc(s.p) : PW.find(p => p[0] === s.pw)[1]}</td></tr>`).join('');
  $('pg').textContent = `Page ${page + 1} of ${last + 1}`; $('pv').disabled = !page; $('nx').disabled = page >= last;
}

// ------------------------------------------------------------------ demand
let siteY = null;
function sitesTotals(c) { const o = {}; for (let y = 2025; y <= 2050; y++) o[y] = 0; for (const s of S) { if (c && s.c !== c || F.ai.length && !F.ai.includes(s.ai)) continue; for (let y = 2026; y <= 2050; y++) o[y] += eff(s, y); } for (const y in o) o[y] *= 8.76 * util / 1e5; delete o[2025]; return o; }
function frame(id, ymax) { const svg = d3.select($(id)); svg.selectAll('*').remove(); const w = $(id).clientWidth, h = $(id).clientHeight, m = {l: 48, r: w < 560 ? 12 : 120, t: 16, b: 28}; const x = d3.scaleLinear([2025, 2050], [m.l, w - m.r]), y = d3.scaleLinear([0, ymax], [h - m.b, m.t]).nice(5); for (const t of y.ticks(5)) { svg.append('line').attr('class', 'g').attr('x1', m.l).attr('x2', w - m.r).attr('y1', y(t)).attr('y2', y(t)); svg.append('text').attr('x', m.l - 8).attr('y', y(t) + 5).attr('text-anchor', 'end').text(fmt(t, t < 10 ? 1 : 0)); } svg.append('text').attr('x', m.l + 4).attr('y', 12).text('TWh a year'); for (const t of [2025, 2030, 2035, 2040, 2045, 2050]) svg.append('text').attr('x', x(t)).attr('y', h - 6).attr('text-anchor', 'middle').text(t); return {svg, x, y, w, h, m}; }
function hover(id, f, html) { const s = $(id), ct = s.nextElementSibling, l = f.svg.append('line').attr('class', 'g').attr('y1', f.m.t).attr('y2', f.h - f.m.b).style('display', 'none'); s.onpointermove = e => { if (drawing && id === 'c1') { ct.hidden = true; return; } const y = Math.max(2025, Math.min(2050, Math.round(f.x.invert(d3.pointer(e, s)[0])))); l.attr('x1', f.x(y)).attr('x2', f.x(y)).style('display', null); ct.innerHTML = html(y); ct.hidden = false; ct.style.left = Math.max(0, Math.min(f.x(y) + 12, f.w - ct.offsetWidth)) + 'px'; ct.style.top = '20px'; }; s.onpointerleave = () => { ct.hidden = true; l.style('display', 'none'); }; }
let F1 = null;
function syncWhat() { for (const [i, v] of [['ut', util], ['mu', util], ['bd', build], ['mb', build]]) { $(i).value = v; $(i + 'o').textContent = v + '%'; } }
function what() { NM = null; SHV = shadeOf(); syncWhat(); chart1(); ctable(); if (view === 'map') { hist(); key(); compare(); } kpi(); side(); draw(); if (view === 'sites') list(); }
function setMine(y, v) { if (!mine) { mine = {}; for (let q = 2025; q <= 2050; q++) mine[q] = SC.mid.y[q]; } if (y > 2025) mine[y] = Math.max(0, Math.min(3500, v)); }
function drawOn() { const s = $('c1'); let last = null; const at = e => { const [px, py] = d3.pointer(e, s), y = Math.max(2025, Math.min(2050, Math.round(F1.x.invert(px)))), v = F1.y.invert(py); if (last) { const [a, b] = last; for (let q = Math.min(a, y); q <= Math.max(a, y); q++) setMine(q, a === y ? v : b + (v - b) * (q - a) / (y - a)); } else setMine(y, v); last = [y, v]; chart1(); };
  s.addEventListener('pointerdown', e => { if (!drawing || dcv) return; e.preventDefault(); s.setPointerCapture(e.pointerId); last = null; at(e); }); s.addEventListener('pointermove', e => { if (drawing && !dcv && s.hasPointerCapture(e.pointerId)) at(e); }); s.addEventListener('pointerup', () => { if (last && last[0] > 2044) { for (let q = last[0]; q <= 2050; q++) setMine(q, last[1]); chart1(); } last = null; }); }
function chart1() { NM = null;
  if ($('demv').hidden) return; siteY = sitesTotals(dcv); const k = (s, y) => dcv ? cdem(dcv, y, s) : SC[s].y[y], yrs = d3.range(2025, 2051);
  const L = Object.entries(SC).map(([i, s]) => ({n: s.n, v: s.v, d: yrs.map(y => [y, k(i, y)]), last: s.last})); L.push({n: 'Named AI sites', v: '--ink', d: yrs.slice(1).map(y => [y, siteY[y]]), last: 2050, thin: 1});
  const you = !dcv && mine; if (you) L.push({n: 'Your forecast', v: '--mine', d: yrs.map(y => [y, mine[y]]), last: 2050});
  const f = frame('c1', dcv ? d3.max(L, l => d3.max(l.d, d => d[1])) : 3500), ln = d3.line(d => f.x(d[0]), d => f.y(d[1]));
  for (const l of L) { f.svg.append('path').attr('d', ln(l.d.filter(d => d[0] <= l.last))).attr('fill', 'none').attr('stroke', `var(${l.v})`).attr('stroke-width', l.thin ? 2 : 2.5); if (l.last < 2050) f.svg.append('path').attr('d', ln(l.d.filter(d => d[0] >= l.last))).attr('fill', 'none').attr('stroke', `var(${l.v})`).attr('stroke-width', 2.5).attr('stroke-dasharray', '5 5'); }
  if (f.w >= 560) { const e = L.map(l => ({t: l.n.split(/ \(|,/)[0], y: f.y(l.d.at(-1)[1]) + 5})).sort((a, b) => a.y - b.y); e.forEach((q, i) => { if (i && q.y < e[i - 1].y + 18) q.y = e[i - 1].y + 18; }); e.forEach(q => f.svg.append('text').attr('class', 'd').attr('x', f.w - f.m.r + 8).attr('y', q.y).text(q.t)); }
  $('dk').innerHTML = L.map(l => `<span><i style="background:var(${l.v})"></i>${l.n}</span>`).join('');
  hover('c1', f, y => `<strong>${y}</strong><br>` + L.map(l => { const d = l.d.find(d => d[0] === y); return d ? `${l.n}: ${fmt(d[1], d[1] < 10 ? 1 : 0)}` : ''; }).filter(Boolean).join('<br>'));
  F1 = f; $('c1').style.touchAction = drawing ? 'none' : ''; $('c1').style.cursor = drawing ? 'crosshair' : ''; $('yb').hidden = !!dcv; $('dw').setAttribute('aria-pressed', drawing);
  if (!dcv) { const e = mine?.[2050]; $('my').value = e ?? 1600; $('myt').textContent = mine ? `Your line reaches ${fmt(e, 0)} TWh in 2050, ${e > SC.high.y[2050] ? 'above even the High case' : e > SC.mid.y[2050] ? 'between Stated policies and High' : e > SC.low.y[2050] ? 'between Headwinds and Stated policies' : 'below even Headwinds'}. That is about ${fmt(e / 150, 1)} times AI’s use in 2025.` : drawing ? 'Drag across the chart, from left to right.' : 'Think you can do better? Draw it on the chart, or set a figure for 2050.'; }
  syncWhat(); const a = siteY[2035], b = k('mid', 2035);
  $('pipe').textContent = dcv ? `Named AI sites in ${CO[dcv].n} would use ${twf(a)} in 2035 with these settings. Scenario lines follow named sites to 2035, then the world trend.` : `With these settings, named AI sites would use ${twf(a)} in 2035, against ${twf(b)} for AI in the stated policies case. ${a > b * 1.1 ? 'More is announced than that case expects to run.' : a < b * .9 ? 'The rest would come from sites not yet named or announced.' : 'The two are close.'}`;
}
function sim() { const o = []; let ai = 150, ot = 350; for (let y = 2025; y <= 2050; y++) { o.push([y, ai, ot]); const t = Math.max(0, Math.min(1, (y - 2030) / 20)), g = sims.g1 + (sims.g2 - sims.g1) * t, e = sims.e1 + (sims.e2 - sims.e1) * t; ai *= (1 + g / 100) / (1 + e / 100); ot *= y < 2030 ? Math.pow(485 / 350, .2) : 1.02; } return o; }
function chart2() {
  if ($('demv').hidden) return; const d = sim(), f = frame('c2', Math.max(1000, d3.max(d, r => r[1] + r[2]))); const ar = (a, b) => d3.area(r => f.x(r[0]), r => f.y(a(r)), r => f.y(b(r)))(d);
  f.svg.append('path').attr('d', ar(r => 0, r => r[2])).attr('fill', 'var(--un)'); f.svg.append('path').attr('d', ar(r => r[2], r => r[1] + r[2])).attr('fill', 'var(--op)').attr('stroke', 'var(--bg)').attr('stroke-width', 2);
  hover('c2', f, y => { const r = d[y - 2025]; return `<strong>${y}</strong><br>AI-focused: ${fmt(r[1], 0)} TWh<br>Everything else: ${fmt(r[2], 0)} TWh<br>Total: ${fmt(r[1] + r[2], 0)} TWh`; });
  for (const i in sims) $(i + 'o').textContent = sims[i] + '%'; const t = y => d[y - 2025][1] + d[y - 2025][2]; $('sim').textContent = `These settings give ${fmt(t(2030), 0)} TWh in 2030, ${fmt(t(2035), 0)} in 2035 and ${fmt(t(2050), 0)} in 2050.`;
}
function ctable() { $('ctb').innerHTML = Object.keys(CO).filter(c => cdem(c, 2035) > 0).sort((a, b) => cdem(b, 2030) - cdem(a, 2030)).slice(0, 25).map(c => `<tr><td>${esc(CO[c].n)}</td>${[2026, 2030, 2035, 2050].map(y => `<td class="r">${fmt(cdem(c, y), cdem(c, y) < 10 ? 1 : 0)}</td>`).join('')}<td class="r">${CO[c].d ? fmt(100 * cdem(c, 2030) / CO[c].d, 1) + '%' : '–'}</td></tr>`).join(''); }

// ------------------------------------------------------------------ IEA comparison
function iea() {
  const A = S.filter(s => s.ai === 'A'), nA = A.length, nc = new Set(A.map(s => s.c)).size, src = A.filter(s => s.b !== 'E').length, tl = A.filter(s => s.tl).length;
  $('gaps').innerHTML = [['Which sites are AI?', 'The map shows hubs of all data centres. Its legend has no AI layer.', `Only sites with AI evidence. ${nA} built for AI by default, and ${S.length - nA} shared or cloud sites you can add.`],
    ['What is a dot?', 'A hub: the centre of all data centres within 100 km of each other. Large hubs are those over 500 MW.', `A named site, in ${nc} countries and territories.`],
    ['Who runs it?', 'No operator on the map legend. The locations come from Omdia, a commercial database, and Data Centre Map.', 'Operator on every record that discloses one, and you can filter by it.'],
    ['What about smaller plans?', 'Planned hubs appear only above 500 MW, so smaller plans drop out.', `Every size is kept. ${A.filter(s => 'UN'.includes(s.s) && s.mw < 500).length} AI sites being built or planned here are under 500 MW.`],
    ['How much electricity?', 'World and regional totals, not site by site.', `An estimate for each site. ${src} of the ${nA} have a sourced capacity.`],
    ['What powers it?', 'Power lines and fuel mix by region.', `Dedicated supply where a source names it, as for ${A.filter(s => s.p).length} AI sites, and the national grid mix elsewhere.`],
    ['When does it open?', 'Two states: operating or planned.', `A year slider. ${tl} sites follow dated build timelines from satellite images.`],
    ['How far ahead?', 'AI demand figures to 2030, and all data centres to 2035.', 'Scenarios to 2050, with published figures and extensions drawn differently.'],
    ['Will the plans be built?', 'The report warns that only part of the pipeline may happen, with no way to test it on the map.', 'Set the share that gets built and see the effect.']].map(r => `<tr>${r.map((c, i) => `<td>${i ? c : `<strong>${c}</strong>`}</td>`).join('')}</tr>`).join('');
  const e = (y, f) => d3.sum(A.filter(f), s => cap(s, y)) * 8.76 * 50 / 1e5, run = s => open26(s) > 0, rows = [['IEA, AI-focused sites (April 2026 report)', 465, 0], ['IEA, implied by the November 2026 outlook', 525, 0], ['Named AI sites here, if all open on time', e(2030, s => s.b !== 'E'), e(2030, s => s.b === 'E')]], mx = Math.max(...rows.map(r => r[1] + r[2]));
  $('trace').innerHTML = rows.map(([n, v, w]) => `<div class="bar" style="margin-bottom:14px"><span>${n}</span><span class="num">${fmt(v + w, 0)} TWh</span><i style="height:20px"><u style="width:${100 * v / mx}%"></u><u style="width:${100 * w / mx}%;background:var(--un)"></u></i></div>`).join('');
  $('meth').textContent = `${nA} sites count as built for AI: ${tl} from Epoch AI’s list of AI data centres, and the rest because their source describes an AI campus, AI factory, GPU cluster, AI supercomputer or AI-specialist operator. Another ${S.length - nA} are cloud or shared sites whose source mentions AI work. They are off by default because the AI share of their power is not published. Ordinary data centres, and large sites with no AI evidence, are left out.`;
  const d = A.filter(s => 'UN'.includes(s.s) && !s.tl); $('ey').textContent = `${tl} AI sites use Epoch AI’s dated timelines and ${d.filter(s => s.y).length} use a year read from the source note. The other ${d.filter(s => !s.y).length} planned or unfinished ones have no date we could find, so 2028 or 2031 is assumed.`;
  $('pwn').textContent = A.filter(s => s.p).length;
}

// ------------------------------------------------------------------ boot
function route() {
  const h = ['map', 'demand', 'sites', 'iea', 'updates'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'map'; view = h; document.querySelectorAll('nav a').forEach(a => a.hash === '#' + h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('work').hidden = !['map', 'sites'].includes(h); $('updv').hidden = h !== 'updates'; $('mapv').hidden = h !== 'map'; $('listv').hidden = h !== 'sites'; $('demv').hidden = h !== 'demand'; $('ieav').hidden = h !== 'iea';
  if (h === 'map') { size(); draw(); } if (h === 'sites') list(); if (h === 'demand') { chart1(); chart2(); ctable(); } scrollTo(0, 0);
}
function boot() {
  $('load').hidden = true; const st = S.length; $('tag').textContent = `${fmt(S.filter(s => s.ai === 'A').length, 0)} data centres built for AI, running and planned. What each one draws, what powers it, and where demand could be by 2050.`;
  tagC = picker('fc', 'c', c => CO[c].n); tagO = picker('fo', 'op', o => o); if (innerWidth <= 820) $('rail').open = false;
  $('q').value = F.q; $('q').oninput = e => { F.q = e.target.value.trim().toLowerCase(); changed(); };
  for (const [id, k] of [['fai', 'ai'], ['fst', 'st'], ['fsz', 'sz'], ['fpw', 'pw'], ['fty', 'ty']]) $(id).onchange = e => { const v = e.target.value; F[k] = e.target.checked ? [...F[k], v] : F[k].filter(x => x !== v); changed(); };
  $('pub').onchange = e => { F.pub = +e.target.checked; changed(); }; $('reset').onclick = $('clr').onclick = () => { reset(); area('World'); };
  $('area').innerHTML = Object.keys(AREAS).map(a => `<option>${a}</option>`).join(''); $('area').onchange = e => area(e.target.value);
  $('zi').onclick = () => globe() ? spin(rot, Math.min(60, GK * 1.8), 250) : d3.select(cv).transition().duration(250).call(zoomF.scaleBy, 2); $('zo').onclick = () => globe() ? spin(rot, Math.max(.7, GK / 1.8), 250) : d3.select(cv).transition().duration(250).call(zoomF.scaleBy, .5);
  $('yr').oninput = e => { stop(); setYear(+e.target.value); }; $('play').onclick = () => play(); $('hist').onclick = e => { const b = e.target.closest('button'); if (b) { stop(); setYear(+b.dataset.y); } };
  $('mg').onclick = () => { setMode('globe'); }; $('mf').onclick = () => { setMode('flat'); }; $('tg').onclick = () => tour(0);
  $('hb').onclick = () => { if (hub) hub = null; else { sel = null; hub = {c: inv(W / 2, H / 2) || [-rot[0], -rot[1]], r: 100, lock: false}; $('side').innerHTML = ''; } $('hb').setAttribute('aria-pressed', !!hub); side(); draw(); };
  for (const i of ['mu', 'ut']) $(i).oninput = e => { util = +e.target.value; what(); }; for (const i of ['mb', 'bd']) $(i).oninput = e => { build = +e.target.value; what(); };
  $('dw').onclick = () => { drawing = !drawing; chart1(); }; $('dx').onclick = () => { mine = null; drawing = false; chart1(); }; $('my').oninput = e => { const v = +e.target.value, r = Math.pow(Math.max(1, v) / 150, 1 / 25); for (let y = 2025; y <= 2050; y++) setMine(y, 150 * Math.pow(r, y - 2025)); chart1(); }; drawOn(); syncWhat();
  $('shade').value = shade; $('shade').onchange = e => { shade = e.target.value; SHV = shadeOf(); key(); draw(); };
  $('lh').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k) { sort = [k, sort[0] === k ? -sort[1] : ['mw', 'e'].includes(k) ? -1 : 1]; page = 0; list(); } };
  $('lb').onclick = e => { const i = e.target.closest('button')?.dataset.i; if (i != null) { sel = S[+i]; location.hash = 'map'; hub = null; setTimeout(() => { side(); focus(sel); }, 60); } };
  $('pv').onclick = () => { page--; list(); }; $('nx').onclick = () => { page++; list(); };
  $('dc').innerHTML = '<option value="">the world</option>' + Object.keys(CO).filter(c => S.some(s => s.c === c)).sort((a, b) => CO[a].n.localeCompare(CO[b].n)).map(c => `<option value="${c}">${esc(CO[c].n)}</option>`).join(''); $('dc').value = dcv; $('dc').onchange = e => { dcv = e.target.value; chart1(); };
  $('scn').innerHTML = Object.entries(SC).map(([k, s]) => `<option value="${k}">${s.n}</option>`).join(''); $('scn').value = scen; $('scn').onchange = e => { scen = e.target.value; ctable(); setYear(year); };
  for (const i in sims) { $(i).value = sims[i]; $(i).oninput = e => { sims[i] = +e.target.value; chart2(); }; }
  colours(); $('work').hidden = false; hits = S.filter(s => pass(s)); iea(); route(); setYear(year); changed();
  addEventListener('hashchange', route); new ResizeObserver(() => { if (view === 'map') { size(); draw(); compare(); } if (view === 'demand') { chart1(); chart2(); } }).observe(document.querySelector('main'));
  const th = () => { colours(); key(); draw(); }; new MutationObserver(th).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']}); matchMedia('(prefers-color-scheme:dark)').addEventListener('change', th); document.fonts?.ready.then(draw);
  $('csv').hidden = false; $('csv').onclick = () => { const q = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v) && isNaN(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; const out = [['name', 'ai_use', 'operator', 'country', 'place', 'latitude', 'longitude', 'status', 'capacity_mw', 'capacity_basis', 'year', 'estimated_gwh_in_year', 'power', 'source'].join(',')].concat(rows().map(s => [s.n, AIL.find(x => x[0] === s.ai)[1], s.op, CO[s.c].n, s.ci, s.la, s.lo, ST[s.s], s.mw, {R: 'reported', I: 'IT load plus 20%', S: 'satellite estimate', E: 'estimated from type'}[s.b], year, (twh(s, year) * 1000).toFixed(1), s.p || PW.find(p => p[0] === s.pw)[1], s.u || 'Data centers (c) Ringmast4r - Global-Data-Center-Map'].map(q).join(','))); const u = URL.createObjectURL(new Blob(['\ufeff' + out.join('\n')], {type: 'text/csv'})), l = Object.assign(document.createElement('a'), {href: u, download: 'gavo-selection.csv'}); l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
}
}
