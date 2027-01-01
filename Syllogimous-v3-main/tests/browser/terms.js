// Every relation type, answer format and arity with figures as terms: nothing may show a raw tag, leave out a
// kind that is on, use two look-alike words or lose a figure from the explanation or the history. node terms.js [questions per setting]
const { chromium } = require('playwright');
const N = +process.argv[2] || 6;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto(process.env.URL || 'http://localhost:8771/Syllogimous-v3-main/');
  await p.waitForTimeout(400);
  const out = await p.evaluate(async N => {
    const TYPES = ['enableDistinction', 'enableSyllogism', 'enableDirection', 'enableDirection3D', 'enableAnchorSpace', 'enableRequirement', 'enableContexts', 'enableBalance', 'enableRing',
      'enableHierarchy', 'enableMapping', 'enableDifference', 'enableIntervals', 'enablePerspective', 'enableGrouping', 'enableFmtName', 'enableFmtMissing', 'enableFmtRepair', 'enableAnalogy', 'enableBinary'];
    const bad = [], seen = { figures: 0, words: 0, mixed: 0 }, formats = {};
    let slow = 0;
    const clean = (html, where, q) => { html = html.replace(/ data-word="[^"]*"/g, ''); if (/\[\/?(fig|junk|vnoise|svg)\]|undefined|NaN/.test(html)) bad.push(where + ': ' + q.category + ' a' + savedata.arity + ' ' + (html.match(/.{0,40}(\[\/?fig\]|undefined|NaN).{0,30}/) || [''])[0]); };
    const tags = html => (html.match(/\[fig\]/g) || []).length, words = html => [...html.matchAll(/<span class="subject">([A-Z]{3})<\/span>/g)].map(m => m[1]);
    for (const kind of ['figures', 'words', 'both']) for (const t of TYPES) for (const arity of ['2', '3', '4', '5']) for (const style of ['tf', 'choice']) for (const inter of [false, true]) {
      if (inter && (arity === '2' || style === 'choice')) continue;
      for (const k of Object.keys(savedata)) if (/^enable[A-Z]/.test(k) && typeof savedata[k] === 'boolean') savedata[k] = false;
      Object.assign(savedata, { [t]: true, arity, answerStyle: style, enableInterrogate: inter, interrogateChance: 100, useFigures: kind !== 'words', useNonsenseWords: kind !== 'figures', premises: 5, onlyFormats: /Fmt/.test(t), onlyAnalogy: t === 'enableAnalogy', onlyBinary: t === 'enableBinary' });
      if (/Fmt|Analogy|Binary/.test(t)) Object.assign(savedata, { enableDirection: true, enableDistinction: true });
      for (const k of Object.keys(savedata)) if (/^override.*Premises$/.test(k)) savedata[k] = null;
      for (let i = 0; i < N; i++) {
        const t0 = performance.now(); let q;
        try { q = generateQuestion(); } catch (e) { bad.push('threw ' + t + ' ' + e.message); continue; }
        slow = Math.max(slow, performance.now() - t0);
        if (!q) { bad.push('nothing built: ' + t + ' a' + arity + ' ' + kind); continue; }
        const raw = JSON.stringify(q), body = [...(q.premises || []), q.conclusion || '', ...(q.choices || []), ...(q.queries || []).map(x => x.html)].join(' ');
        formats[q.format || 'tf'] = (formats[q.format || 'tf'] || 0) + 1;
        const f = tags(body), w = [...new Set(words(body))];
        seen[f && w.length ? 'mixed' : f ? 'figures' : 'words']++;
        if (kind === 'both' ? !f || !w.length : kind === 'figures' ? !f || w.length : f) bad.push('wrong kinds: ' + q.category + ' ' + kind);
        for (const a of w) for (const c of w) if (a < c && lookAlike(a, c)) bad.push('look-alikes ' + a + ' ' + c + ' in ' + q.category);
        question = q; carouselIndex = 0;
        try {
          displayInit();
          const shown = document.querySelector('#game-area');
          clean(shown.innerHTML, 'page', q);
          if (kind !== 'words' && !shown.querySelector('svg.fig')) bad.push('no figure drawn: ' + q.category);
          q.correctness = 'wrong'; q.answerUser = !q.isValid; q.answeredAt = q.startedAt = Date.now(); if (q.choices) q.choicePick = (q.answerIndex + 1) % 4;
          xpPrepare(q);
          const x = createMissExplanationHTML(renderJunkEmojis(q));
          clean(x, 'explanation', q);
          if (kind !== 'words' && !/class="fig"/.test(x)) bad.push('explanation without figures: ' + q.category);
          const li = createHQLI(q, 0);
          clean(typeof li === 'string' ? li : li.outerHTML, 'history', q);
        } catch (e) { bad.push('draw ' + q.category + ' ' + (q.format || '') + ': ' + e.message); }
      }
    }
    return { seen, formats, slow: Math.round(slow), bad: bad.length, list: [...new Set(bad)].slice(0, 25) };
  }, N);
  console.log(JSON.stringify(out, null, 1)); console.log('errors', [...new Set(errs)].slice(0, 8));
  await b.close();
})();
