// The page around the question: start, pause, panels, keys, the cover, saving, old data, export and import.
const { chromium } = require('playwright');
const fs = require('fs');
const URL_ = process.env.URL || 'http://localhost:8771/Syllogimous-v3-main/';
(async () => {
  const b = await chromium.launch(), errs = [], out = [];
  const ok = (n, c, i) => out.push((c ? 'ok   ' : 'FAIL ') + n + (i !== undefined ? '  ' + JSON.stringify(i) : ''));
  const c = await b.newContext({ acceptDownloads: true }), p = await c.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  // somebody who used the old version: dark layout, a pile of history, their own level
  await p.goto(URL_); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('sllgms-v3-profiles'));
    Object.assign(s[0].savedata, { premises: 6, timer: 25, enableDistinction: false, overrideDirectionPremises: 6, overrideDirectionTime: 31, arity: 2, autoProgression: true, spoilerConclusion: true });
    delete s[0].savedata.answerStyle; delete s[0].savedata.enableGrouping;
    localStorage.setItem('sllgms-v3-profiles', JSON.stringify(s));
    const q = { category: 'Space Two D', type: 'space-two-d', premises: ['<span class="subject">A</span> <span class="relation">is North of</span> <span class="subject">B</span>'], conclusion: 'x', isValid: true, answerUser: false, correctness: 'wrong', startedAt: 1, answeredAt: 9000, pad: 'x'.repeat(1500) };
    localStorage.setItem('sllgms-v3-app-state', JSON.stringify({ score: 5, questions: Array.from({ length: 900 }, () => q), darkMode: true, gameAreaColor: '#1B1C1EE6', fastUi: true }));
  });
  await p.reload(); await p.waitForTimeout(400);
  let s = await p.evaluate(() => ({ dark: document.body.classList.contains('dark'), P: savedata.overrideDirectionPremises, T: savedata.overrideDirectionTime, style: savedata.answerStyle, started, q: appState.questions.length, rows: document.querySelector('#start-levels').innerText }));
  ok('old data: light layout once, level kept, true / false kept', !s.dark && s.P === 6 && s.T === 31 && s.style === 'tf', s);
  await p.waitForTimeout(1500);
  ok('nothing runs before Start', await p.evaluate(() => !timerRunning || timerCount === 31));
  await p.keyboard.press('Space'); await p.waitForTimeout(2300);
  let t = await p.evaluate(() => [timerCount, document.querySelector('.ring__secs').textContent]);
  ok('the clock counts down', t[0] === 29, t);
  ok('covered question: no answer possible', await p.evaluate(() => { const n = appState.questions.length; checkIfTrue(); return appState.questions.length === n && getComputedStyle(document.querySelector('.formatted-conclusion')).display === 'none'; }));
  await p.keyboard.press('Space');       // shows the question first, when covered
  ok('Space uncovers it', await p.evaluate(() => getComputedStyle(document.querySelector('.formatted-conclusion')).display !== 'none' && !document.querySelector('.confirmation-buttons').hidden));
  await p.keyboard.press('Space'); await p.waitForTimeout(1500);
  const t1 = await p.evaluate(() => [timerCount, paused, document.querySelector('#game-area').hidden]);
  await p.waitForTimeout(1200);
  ok('pause stops the clock and hides the question', t1[1] && t1[2] && await p.evaluate(() => timerCount) === t1[0], t1);
  await p.keyboard.press('ArrowLeft');
  ok('no answering while paused', await p.evaluate(() => !processingAnswer));
  await p.keyboard.press('Space'); await p.waitForTimeout(1200);
  ok('and it carries on', await p.evaluate(() => timerCount) < t1[0]);
  await p.keyboard.press('s'); await p.waitForTimeout(200);
  ok('settings pause it', await p.evaluate(() => paused && !document.querySelector('#panel-settings').hidden));
  await p.keyboard.press('Escape');
  ok('closing them resumes', await p.evaluate(() => !paused));
  const n0 = await p.evaluate(() => appState.questions.length);
  await p.evaluate(() => question.isValid ? checkIfTrue() : checkIfFalse()); await p.waitForTimeout(700);
  s = await p.evaluate(() => ({ n: appState.questions.length, kept: JSON.parse(localStorage.getItem('sllgms-v3-app-state')).questions.length, streak: runState().streak, dots: document.querySelectorAll('.chain__dot.is-on').length }));
  ok('history kept to 200, run counts', s.n === 200 && s.kept === 200 && s.streak === 1 && s.dots === 1, { n0, ...s });
  // storage already full: levels still have to be saved
  s = await p.evaluate(() => { let k = 0; try { for (; k < 200; k++) localStorage.setItem('fill' + k, 'x'.repeat(60000)); } catch (e) {} savedata.overrideDirectionPremises = 9; save(); const P = JSON.parse(localStorage.getItem('sllgms-v3-profiles'))[0].savedata.overrideDirectionPremises; for (let i = 0; i <= k; i++) localStorage.removeItem('fill' + i); return { P, left: appState.questions.length }; });
  ok('full storage: the level is still saved', s.P === 9, s);
  // four choices by key
  await p.evaluate(() => { savedata.answerStyle = 'choice'; savedata.spoilerConclusion = false; savedata.overrideDirectionPremises = 5; refresh(); }); await p.waitForTimeout(100);
  await p.evaluate(() => { window.__k = question.answerIndex; }); await p.keyboard.press('abcd'[await p.evaluate(() => window.__k)]); await p.waitForTimeout(100);
  ok('A–D answer four choices', await p.evaluate(() => question.correctness === 'right'));
  await p.waitForTimeout(600);
  await p.keyboard.press(String(1 + (await p.evaluate(() => question.answerIndex) + 1) % 4)); await p.waitForTimeout(700);
  ok('a miss breaks the chain and the explanation marks the right one', await p.evaluate(() => document.querySelector('.xp-choice.is-right').innerText.includes(document.querySelectorAll('.answer--tile')[question.answerIndex].innerText) && !document.querySelector('.chain .is-on')));
  await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  // the page out of sight
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  ok('leaving the page pauses', await p.evaluate(() => paused)); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); }); await p.keyboard.press('Space');
  // history, charts
  await p.keyboard.press('h'); await p.waitForTimeout(300);
  await p.click('.hqli summary'); await p.waitForTimeout(100);
  ok('history opens an item', await p.evaluate(() => !!document.querySelector('.hqli__body .hqli-premise')));
  await p.click('#graph-label'); await p.waitForTimeout(400);
  ok('charts open', await p.evaluate(() => document.querySelector('#graph-popup').classList.contains('visible'))); await p.click('#graph-close-popup');
  // export, wipe, import
  await p.keyboard.press('Escape'); await p.keyboard.press('s');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#export-data')]);
  const f = await d.path(), data = JSON.parse(fs.readFileSync(f, 'utf8'));
  const c2 = await b.newContext(), p2 = await c2.newPage(); p2.on('pageerror', e => errs.push(e.message)); p2.on('dialog', x => x.accept());
  await p2.goto(URL_); await p2.waitForTimeout(300);
  await p2.setInputFiles('#import-file', { name: 'x.json', mimeType: 'application/json', buffer: fs.readFileSync(f) }); await p2.waitForTimeout(900);
  s = await p2.evaluate(async () => ({ P: savedata.overrideDirectionPremises, style: savedata.answerStyle, hist: (await getAllRRTProgress()).length }));
  ok('export and import carry levels and answers', s.P === 5 && s.style === 'choice' && s.hist === data.history.length && s.hist >= 3, s);
  console.log(out.join('\n')); console.log('errors', errs); await b.close();
})();
