// Can an item be answered without working it out? Three ways of guessing, measured on real items.
//   wording   true / false from how the conclusion is phrased (terms and amounts taken out), learned on half
//             the items and tried on the other half
//   counting  Distinction and Contexts: even number of "opposite"s on the page -> same
//   ends      Requirement: look only at the two premises that name the asked terms
// and for four choices, picking the option whose terms come up most, or least, in the premises.
// Also re-derives every four-choice key for the two-term types from the text shown, with a reader and a
// solver that share nothing with the app.
//   node tests/browser/shortcuts.js [items per setting, 600]
// Should end with "over the line: none" and "wrong keys: 0".
const { chromium } = require('playwright');
const N = +process.argv[2] || 600;
const TYPES = ['enableDistinction', 'enableDirection', 'enableDirection3D', 'enablePerspective', 'enableIntervals', 'enableRing', 'enableMapping', 'enableBalance',
  'enableDifference', 'enableGrouping', 'enableRequirement', 'enableContexts', 'enableHierarchy', 'enableSyllogism'];
const strip = h => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const subj = h => [...h.matchAll(/<span class="subject">(.*?)<\/span>/g)].map(m => m[1]);
const form = h => { const t = strip(h.replace(/<span class="subject">.*?<\/span>/g, ' _ ')); return /exactly \d/i.test(t) ? t : t.replace(/\d+/g, '#'); };

function wording(items) {
  let ok = 0;
  for (const k of [0, 1]) {
    const c = {}; let t = 0, n = 0;
    items.forEach((q, i) => { if (i % 2 === k) { (c[form(q.c)] = c[form(q.c)] || [0, 0])[+q.v]++; t += +q.v; n++; } });
    items.forEach((q, i) => { if (i % 2 !== k) { const [f, g] = c[form(q.c)] || [0, 0]; ok += (f === g ? 2 * t >= n : g > f) === q.v; } });
  }
  return ok / items.length;
}
const counting = items => items.filter(q => {
  const ctx = (strip(q.c).match(/^Under (\S+) ?:/) || [])[1];
  const lines = q.p.map(strip).filter(l => { const m = l.match(/^Under (\S+) ?:/); return !m || m[1] === ctx; });
  return ([...lines, strip(q.c)].filter(l => l.includes('opposite')).length % 2 === 0) === q.v;
}).length / items.length;
const ends = items => items.filter(q => {
  let [x, y] = subj(q.c); if (!/works/.test(strip(q.c).split(',')[0])) [x, y] = [y, x];
  let a = false, b = false;
  for (const l of q.p) { let [u, w] = subj(l); if (/required by/.test(strip(l))) [u, w] = [w, u]; if (u === x) a = true; if (w === y) b = true; }
  return (a && b) === q.v;
}).length / items.length;

// ---- the two-term types, solved again from their text
const DIRS = { North: [0, 1, 0], South: [0, -1, 0], East: [1, 0, 0], West: [-1, 0, 0], Above: [0, 0, 1], Below: [0, 0, -1] };
const dirOf = t => { const v = [0, 0, 0]; for (const [w, d] of Object.entries(DIRS)) if (new RegExp('\\b' + w + '\\b').test(t)) d.forEach((x, i) => v[i] += x); return v; };
function solve(type, premises, claim) {
  const P = premises.filter(l => subj(l).length >= 2), key = l => strip(l);
  if (type === 'enableRequirement') {
    const req = {}; for (const l of P) { let [u, w] = subj(l); if (/required by/.test(key(l))) [u, w] = [w, u]; (req[u] = req[u] || []).push(w); }
    let [x, y] = subj(claim); if (!/works/.test(key(claim).split(',')[0])) [x, y] = [y, x];
    const seen = new Set([x]), st = [x]; while (st.length) for (const n of req[st.pop()] || []) if (!seen.has(n)) { seen.add(n); st.push(n); }
    return seen.has(y);
  }
  const ctx = type === 'enableContexts' ? subj(claim)[0] : null, edges = {};
  const link = (a, b, v, inv) => { (edges[a] = edges[a] || []).push([b, v]); (edges[b] = edges[b] || []).push([a, inv]); };
  for (const l of P) {
    let s = subj(l);
    if (type === 'enableContexts' && /^Under /.test(key(l))) { if (s[0] !== ctx) continue; s = s.slice(1); }
    if (type === 'enableDirection' || type === 'enableDirection3D') { const d = dirOf(key(l)); link(s[1], s[0], d, d.map(x => -x)); }
    else if (type === 'enableBalance') { const [p, q] = key(l).match(/\d+/g).map(Number); link(s[0], s[1], p / q, q / p); }
    else { const o = key(l).includes('opposite') ? 1 : 0; link(s[0], s[1], o, o); }
  }
  const s = subj(claim).slice(ctx ? 1 : 0), val = { [s[0]]: type.startsWith('enableDirection') ? [0, 0, 0] : type === 'enableBalance' ? 1 : 0 }, st = [s[0]];
  while (st.length) { const w = st.pop(); for (const [n, v] of edges[w] || []) if (!(n in val)) { val[n] = Array.isArray(v) ? val[w].map((x, i) => x + v[i]) : type === 'enableBalance' ? val[w] * v : val[w] ^ v; st.push(n); } }
  const r = val[s[1]];
  if (type.startsWith('enableDirection')) return dirOf(key(claim)).every((x, i) => x === Math.sign(-r[i]));
  if (type === 'enableBalance') { const [p, q] = key(claim).match(/\d+/g).map(Number); return Math.abs(p - q * r) < 1e-9; }
  return r === (key(claim).includes('opposite') ? 1 : 0);
}

(async () => {
  const b = await chromium.launch(), p = await b.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(process.env.URL || 'http://localhost:8771/Syllogimous-v3-main/'); await p.waitForTimeout(400);
  const make = (t, ar, P, style) => p.evaluate(({ t, ar, P, style, N, TYPES }) => {
    for (const k of TYPES) savedata[k] = k === t;
    Object.assign(savedata, { arity: ar, premises: P, answerStyle: style, enableInterrogate: false, enableNegation: false, useFigures: false });
    for (const k of Object.keys(savedata)) if (/^override.*(Premises|Time)$/.test(k)) savedata[k] = null;
    const out = [], end = performance.now() + 9000;
    while (out.length < N && performance.now() < end) { const q = generateQuestion(); if (q) out.push({ v: q.isValid, p: q.premises, c: q.conclusion, o: q.choices, k: q.answerIndex }); }
    return out;
  }, { t, ar, P, style, N, TYPES });
  const over = [], line = (base, n) => base + 0.05 + 2.6 * Math.sqrt(0.25 / n);      // room for chance at this sample size
  let checked = 0, wrong = 0;
  for (const t of TYPES) {
    const row = [];
    for (const ar of [2, 3, 4, 5]) for (const P of [3, 5, 8]) {
      const it = await make(t, ar, P, 'tf'); if (it.length < 40) continue;
      const w = wording(it); row.push(Math.round(100 * w)); if (w > line(0.5, it.length)) over.push(`${t} a${ar} P${P} wording ${Math.round(100 * w)}% n${it.length}`);
      if (ar === 2 && P >= 5 && ['enableDistinction', 'enableContexts'].includes(t)) { const c = counting(it); if (c > line(0.5, it.length)) over.push(`${t} P${P} counting ${Math.round(100 * c)}%`); }
      if (ar === 2 && P >= 5 && t === 'enableRequirement') { const c = ends(it); if (c > line(0.58, it.length)) over.push(`${t} P${P} ends ${Math.round(100 * c)}%`); }
    }
    console.log(t.slice(6).padEnd(12), 'wording alone, % right at arity 2 / 3 / 4 / 5 (3, 5, 8 premises):', row.join(' '));
    for (const P of [3, 5, 8]) {
      const it = (await make(t, 2, P, 'choice')).filter(q => q.o);
      if (['enableDistinction', 'enableDirection', 'enableDirection3D', 'enableContexts', 'enableRequirement', 'enableBalance'].includes(t)) for (const q of it) {
        checked++; const truth = q.o.map(o => solve(t, q.p, o)); if (truth.filter(Boolean).length !== 1 || !truth[q.k]) { wrong++; if (wrong < 4) console.log('WRONG', t, q.p.map(strip), q.o.map(strip), q.k, truth); }
      }
      if (it.length >= 100) {
        const rate = pick => it.reduce((a, q) => { const m = q.o.map(o => subj(o).reduce((s, w) => s + q.p.filter(l => l.includes('>' + w + '<')).length, 0)), best = pick(...m), top = m.flatMap((x, i) => (x === best ? [i] : [])); return a + (top.includes(q.k) ? 1 / top.length : 0); }, 0) / it.length;
        for (const [n, f] of [['most', Math.max], ['least', Math.min]]) { const r = rate(f); if (r > 0.5) over.push(`${t} P${P} choices, ${n} mentioned ${Math.round(100 * r)}%`); }
      }
    }
  }
  console.log('four-choice keys re-derived:', checked, 'wrong keys:', wrong);
  console.log('over the line:', over.length ? '\n  ' + over.join('\n  ') : 'none');
  console.log('errors', errs); await b.close();
})();
