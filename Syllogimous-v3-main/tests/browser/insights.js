// The Progress panel on made-up histories whose truth is known: it must find what was put in, give the numbers the
// records give, say nothing on a history without effects, and survive an empty one. node insights.js [folder for pictures]
const { chromium } = require('playwright');
const OUT = process.argv[2];
(async () => {
  const b = await chromium.launch(), errs = [];
  const open = async (w, h) => { const c = await b.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(process.env.URL || 'http://localhost:8771/Syllogimous-v3-main/'); await p.waitForTimeout(400); return p; };
  const ok = (name, yes, info) => { console.log((yes ? 'ok   ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!yes) process.exitCode = 1; };
  const fill = (p, kind) => p.evaluate(async kind => {
    let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const db = await initDB(), store = db.transaction('RRTHistory', 'readwrite').objectStore('RRTHistory'), DAYMS = 864e5;
    const TY = ['space-two-d', 'distinction', 'contexts', 'ring'], lvl = { 'space-two-d': 4, distinction: 4, contexts: 3, ring: 3 };
    for (const t of TY) savedata[TYPE_TOGGLES[t]] = true;
    const noon = new Date(); noon.setHours(Math.max(5, new Date().getHours() - 1), 0, 0, 0);
    for (let d = 44; d >= 0; d--) {
      if (rnd() < .25 && d) continue;
      let t = noon.getTime() - d * DAYMS, start = t; const len = d ? (10 + rnd() * 30) * 6e4 : 6e5;
      while (t - start < len) {
        const type = TY[Math.floor(rnd() * 4)], P = lvl[type] + (kind === 'effects' && rnd() < .25 ? 1 : 0), lim = 10 * P + 10, into = (t - start) / 6e4;
        let p = .88, s = lim * (.3 + .4 * rnd());
        if (kind === 'effects') {
          if (type === 'contexts') p -= .2;
          if (into > 20) p -= .22;
          if (P >= 6) p -= .2;
          s *= .55 + .45 * d / 44;
        }
        const r = rnd(), correctness = r < p ? 'right' : r < p + (1 - p) * .2 ? 'missed' : 'wrong';
        if (correctness === 'missed') s = lim;
        t += s * 1000 + 1500;
        store.add({ type, premises: P, correctness, timestamp: t, timeElapsed: s * 1000, countdown: lim, key: 'x', ...(rnd() < .15 ? { arity: '3', arityAsked: '3' } : {}) });
      }
      if (d % 11 === 5) for (const x of TY) lvl[x]++;
    }
    await new Promise(r => { store.transaction.oncomplete = r; });
    for (const x of TY) { savedata[TYPE_TO_OVERRIDES[x][0]] = lvl[x]; savedata[TYPE_TO_OVERRIDES[x][1]] = 10 * lvl[x] + 10; }
  }, kind);
  const show = async p => { await p.click('[data-panel="panel-progress"]'); await p.waitForTimeout(500); };
  const pic = async (p, n) => { if (OUT) { await p.evaluate(() => { const e = document.querySelector('#panel-progress'); e.style.position = 'absolute'; e.style.bottom = 'auto'; e.querySelector('.panel__body').style.overflow = 'visible'; }); await p.locator('#panel-progress').screenshot({ path: OUT + '/' + n + '.png' }); } };

  let p = await open(1280, 900); await show(p);
  ok('empty history: panel opens, no charts', await p.evaluate(() => !document.querySelector('.chart') && /after about 60/.test(document.querySelector('#progress-notes').textContent)));
  await pic(p, 'empty');

  p = await open(1280, 900); await fill(p, 'effects'); await show(p);
  const notes = await p.evaluate(() => [...document.querySelectorAll('.finds li')].map(l => l.textContent));
  ok('finds the speed gain', notes.some(n => /down from/.test(n)), notes);
  ok('finds the weak type', notes.some(n => /^Contexts breaks/.test(n)));
  ok('finds the fade', notes.some(n => /fade after 20/.test(n)));
  // the numbers again, straight from the records
  const same = await p.evaluate(async () => {
    const recs = (await getAllRRTProgress()).sort((a, b) => a.timestamp - b.timestamp), bad = [];
    const cells = [...document.querySelectorAll('#progress-stats > span')].map(s => s.textContent);
    if (+cells[14] !== recs.length) bad.push(['questions', cells[14], recs.length]);
    const right = Math.round(100 * recs.filter(r => r.correctness === 'right').length / recs.length) + '%';
    if (cells[19] !== right) bad.push(['right', cells[19], right]);
    let run = 0, best = 0; for (const r of recs) { run = r.correctness === 'right' ? run + 1 : 0; best = Math.max(best, run); }
    if (+cells[24] !== best) bad.push(['run', cells[24], best]);
    const recent = recs.filter(r => !r.arity && r.timestamp >= Date.now() - 30 * 864e5);
    const charts = [...document.querySelectorAll('.chart')], held = charts.find(c => /How much you can hold/.test(c.textContent));
    for (const col of held.querySelectorAll('.bars__col')) {
      const P = +col.querySelector('.bars__label').textContent, mine = recent.filter(r => r.premises === P);
      const v = mine.reduce((s, r) => s + (r.correctness === 'right' ? 1 : r.correctness === 'wrong' ? -1 : 0), 0) / mine.length, want = Math.round(100 * Math.max(0, v)) + '%';
      if (col.querySelector('.bars__value').textContent !== want) bad.push(['held ' + P, col.querySelector('.bars__value').textContent, want]);
    }
    const med = l => { l.sort((a, b) => a - b); return (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2; };
    for (const row of document.querySelectorAll('.pairs__row')) {
      const [, name, P] = row.querySelector('.pairs__name').textContent.match(/^(.*), (\d+) premises/), type = Object.keys(TYPE_NAMES).find(k => TYPE_NAMES[k] === name);
      const r = recs.filter(x => !x.arity && x.type === type && x.premises === +P && x.correctness === 'right').map(x => x.timeElapsed / 1000), k = Math.max(12, Math.min(30, Math.floor(r.length / 3)));
      const text = row.querySelector('.pairs__value').textContent, now = secsText(med(r.slice(-k)));
      if (text !== secsText(med(r.slice(0, k))) + ' then, ' + now + ' now' && text !== 'about the same, ' + now) bad.push(['pair', name, P, text, now]);
    }
    return bad;
  });
  ok('numbers match the records', !same.length, same);
  await pic(p, 'effects');
  await p.hover('.bars__col'); await p.waitForTimeout(100);
  ok('pointing at a bar explains it', await p.evaluate(() => !document.querySelector('#chart-tip').hidden && /premises: \d+% solved/.test(document.querySelector('#chart-tip').textContent)), await p.evaluate(() => document.querySelector('#chart-tip').textContent));
  await p.click('[data-type="contexts"]'); await p.waitForTimeout(100);
  ok('picking a type narrows the charts', await p.evaluate(() => /^Contexts/.test(document.querySelector('#progress-charts h3').textContent) && [...document.querySelectorAll('.pairs__name')].every(n => /^Contexts/.test(n.textContent))));
  await p.click('[data-arity="3"]'); await p.waitForTimeout(100);
  ok('arity switch works', await p.evaluate(() => INSIGHT.arity === 3 && document.querySelector('[data-arity="3"]').classList.contains('selected')));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#download-answers')]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8').trim().split('\n');
  ok('the download has every answer', csv.length - 1 === await p.evaluate(() => INSIGHT.all.length) && csv[1].split(',').length === 9, csv[1]);

  let noisy = 0; p = await open(1280, 900); await fill(p, 'flat'); await show(p);
  noisy = await p.evaluate(() => [...document.querySelectorAll('.finds li')].map(l => l.textContent)); ok('a flat history gets no sentence but the clock one', !noisy.some(n => !/^Your misses are|^Time costs/.test(n)), noisy);

  // how often plain chance gets a sentence: 300 histories of 600 answers, every type, time and minute equally hard
  const chance = await p.evaluate(() => { let said = 0; const which = {}; for (let h = 0; h < 300; h++) { const l = []; let t = Date.now() - 20 * 864e5; for (let i = 0; i < 600; i++) { const s = 10 + 40 * Math.random(); t += s * 1000 + (Math.random() < .02 ? 36e5 : 1500); l.push({ t, type: ['ring', 'contexts', 'distinction', 'balance', 'mapping'][i % 5], ar: 2, P: 4 + Math.floor(3 * Math.random()), lim: 60, s, ok: Math.random() < .85, out: false, format: 'tf', steps: 0 }); } for (const a of l) if (!a.ok && Math.random() < .3) a.out = true; markSessions(l); const f = findings(l); if (f.length) said++; for (const x of f) { const k = x.replace(/<[^>]+>/g, '').split(' ').slice(0, 3).join(' '); which[k] = (which[k] || 0) + 1; } } return { said: said / 300, which }; });
  ok('chance alone rarely gets a sentence', chance.said < .1, chance);

  p = await open(390, 800); await fill(p, 'effects'); await show(p);
  ok('fits a phone', await p.evaluate(() => document.querySelector('#panel-progress .panel__body').scrollWidth <= document.querySelector('#panel-progress .panel__body').clientWidth)); await pic(p, 'phone');
  p = await open(1280, 900); await fill(p, 'effects'); await p.evaluate(() => { appState.darkMode = true; document.body.classList.add('dark'); }); await show(p); await pic(p, 'dark');
  console.log('errors', errs); await b.close();
})();
