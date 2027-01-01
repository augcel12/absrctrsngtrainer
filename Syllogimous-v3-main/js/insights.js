/* insights.js — the Progress panel. Each part answers one question, from the timed answers kept in the database:
 *   what stands out      plain sentences, each shown only when the difference is bigger than chance
 *   levels               where every type stands and how it got there; pick one to see the charts for it alone
 *   same question        then and now at the same type and number of premises, so a gain can't be an easier level
 *   how much you hold    share solved at each number of premises, lucky guesses taken out
 *   the clock            share right by how much of the time was used
 *   the session          share right by minutes since the session began
 *   minutes a day */
const DAY = 864e5, INSIGHT = { arity: null, type: null, all: [] };
const inDay = t => Math.floor((t - 4 * 36e5 - new Date(t).getTimezoneOffset() * 6e4) / DAY);        // a day starts at 4 am
const typeName = t => TYPE_NAMES[t] || t.replace(/^\w/, c => c.toUpperCase()).replace(/-/g, ' ');
const median = l => { const s = l.slice().sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };
const rate = l => (l.length ? l.filter(a => a.ok).length / l.length : 0);
const pct = x => Math.round(100 * x) + '%';
const secsText = s => (s < 9.95 ? s.toFixed(1) : Math.round(s)) + ' s';

function toAnswer(q) {
    return {
        t: q.timestamp, type: q.type, ar: +(q.arityAsked || q.arity) || 2, P: +q.premises, lim: +q.countdown, s: q.timeElapsed / 1000,
        ok: q.correctness === 'right', out: q.correctness === 'missed', format: q.format || 'tf', steps: q.steps || 0,
    };
}
// A guess is right 1 time in 2 (or 4), so a wrong answer takes back what a lucky one would have given: the mean is
// the share really solved. Other formats can hardly be guessed.
const credit = a => (a.ok ? 1 : a.out ? 0 : a.format === 'tf' ? -1 : a.format === 'choice' ? -1 / 3 : 0);
const solved = l => Math.max(0, l.reduce((s, a) => s + credit(a), 0) / (l.length || 1));
// how many standard errors apart two shares are
function apart(a, b) {
    const n = a.length, m = b.length, p = (rate(a) * n + rate(b) * m) / (n + m);
    return n && m && p > 0 && p < 1 ? (rate(a) - rate(b)) / Math.sqrt(p * (1 - p) * (1 / n + 1 / m)) : 0;
}
// the last 30 days, or the last 300 answers when those hold too few
function lately(list) {
    const from = Date.now() - 30 * DAY, month = list.filter(a => a.t >= from);
    return month.length >= 60 || month.length === list.length ? { list: month, text: 'last 30 days' } : { list: list.slice(-300), text: `last ${Math.min(300, list.length)} questions` };
}

// minutes since the session began; a break of 15 minutes ends one
function markSessions(all) {
    let start = 0, last = -Infinity;
    for (const a of all) {
        if (a.t - a.s * 1000 - last > 15 * 6e4) start = a.t - a.s * 1000;
        a.into = (a.t - start) / 6e4;
        last = a.t;
    }
}

// how clearly the times in `a` are longer than those in `b`, in standard errors (rank sum, so one slow answer can't decide it)
function slower(a, b) {
    const all = [...a.map(s => [s, 1]), ...b.map(s => [s, 0])].sort((x, y) => x[0] - y[0]), n = a.length, m = b.length;
    const sum = all.reduce((t, [, mine], i) => t + (mine ? i + 1 : 0), 0);
    return (sum - n * (n + m + 1) / 2) / Math.sqrt(n * m * (n + m + 1) / 12);
}

// Right answers at one type, number of premises and answer style: the first third against the latest third, 12 to 30
// of each.
function thenAndNow(list) {
    const cells = {};
    for (const a of list) (cells[[a.type, a.P, a.format === 'choice' ? 'choice' : 'tf']] ||= []).push(a);
    return Object.values(cells).map(c => {
        const right = c.filter(a => a.ok), third = Math.ceil(c.length / 3);
        if (right.length < 24 || inDay(c.at(-1).t) === inDay(c[0].t)) return null;
        const k = Math.max(12, Math.min(30, Math.floor(right.length / 3))), early = right.slice(0, k).map(a => a.s), recent = right.slice(-k).map(a => a.s);
        return {
            type: c[0].type, P: c[0].P, choice: c[0].format === 'choice', last: c.at(-1).t, n: c.length, since: c[0].t,
            then: median(early), now: median(recent), z: slower(early, recent), okThen: rate(c.slice(0, third)), okNow: rate(c.slice(-third)),
        };
    }).filter(Boolean).sort((a, b) => b.last - a.last);
}

const groupBy = (list, key, keys, least) => keys.map(k => ({ k, list: list.filter(a => key(a) === k) })).filter(g => g.list.length >= least);
const byPremises = list => groupBy(list, a => a.P, [...new Set(list.map(a => a.P))].sort((a, b) => a - b), 8);
const CLOCK = ['0–25%', '25–50%', '50–75%', '75–100%'];
const byClock = list => groupBy(list.filter(a => !a.out && a.lim), a => CLOCK[Math.min(3, Math.floor(4 * a.s / a.lim))], CLOCK, 8);
const INTO = [[5, '0–5'], [10, '5–10'], [20, '10–20'], [30, '20–30'], [Infinity, '30+']];
const bySession = list => groupBy(list, a => INTO.find(([m]) => a.into < m)[1], INTO.map(i => i[1]), 10);

// ---------------------------------------------------------------- what stands out
// A gain at the same difficulty comes first, then the rest by how clear it is. SURE is set so that a history with
// nothing in it rarely gets a sentence (tests/browser/insights.js counts how often).
const SURE = 3;
function findings(all) {
    const { list } = lately(all), out = [], misses = list.filter(a => !a.ok), say = (text, z) => out.push({ text, z: Math.abs(z) });
    const faster = thenAndNow(all).filter(c => c.z > 3.3 && c.now < .9 * c.then && c.okNow >= c.okThen - .04).sort((a, b) => b.z - a.z)[0];
    if (faster) say(`${typeName(faster.type)} at ${faster.P} premises now takes you <b>${secsText(faster.now)}</b>, down from ${secsText(faster.then)}, ${faster.okNow > faster.okThen + .04 ? 'and you get more of them right' : 'without losing accuracy'}.`, Infinity);

    const P = byPremises(list).filter(g => g.list.length >= 15);
    const edge = P.slice(1).map((g, i) => ({ g, before: P[i], drop: solved(P[i].list) - solved(g.list), z: apart(P[i].list, g.list) })).filter(e => e.z > SURE && e.drop > .15).sort((a, b) => b.drop - a.drop)[0];
    if (edge) say(`Your edge is <b>${edge.g.k} premises</b>: you solve ${pct(solved(edge.before.list))} at ${edge.before.k} and ${pct(solved(edge.g.list))} at ${edge.g.k}.`, edge.z);

    const types = [...new Set(list.map(a => a.type))];
    if (types.length > 1 && misses.length >= 10) {
        const worst = types.map(t => ({ t, mine: list.filter(a => a.type === t), rest: list.filter(a => a.type !== t) })).filter(w => w.mine.length >= 15)
            .map(w => ({ ...w, z: apart(w.rest, w.mine) })).sort((a, b) => b.z - a.z)[0];
        if (worst && worst.z > SURE) say(`<b>${typeName(worst.t)}</b> breaks your runs most: ${pct(worst.mine.length / list.length)} of your questions, ${pct(misses.filter(a => a.type === worst.t).length / misses.length)} of your misses.`, worst.z);
    }
    if (misses.length >= 12) {
        const outs = misses.filter(a => a.out).length / misses.length;
        if (outs >= .5) say(`<b>Time</b> costs you more than mistakes: ${pct(outs)} of your misses are the clock running out.`, 3);
        else if (outs <= .15) {
            const left = median(misses.filter(a => !a.out).map(a => a.lim - a.s));
            if (left >= 5) say(`Your misses are <b>mistakes, not time</b>: half of them come with more than ${Math.round(left)} s left on the clock.`, 3);
        }
    }
    const timed = list.filter(a => !a.out && a.lim), quick = timed.filter(a => a.s < a.lim / 4), slower = timed.filter(a => a.s >= a.lim / 4);
    const late = timed.filter(a => a.s >= .75 * a.lim), before = timed.filter(a => a.s < .75 * a.lim);
    if (quick.length >= 15 && apart(slower, quick) > SURE) say(`You <b>answer too soon</b> at times: ${pct(rate(quick))} right in the first quarter of the clock, ${pct(rate(slower))} after it.`, apart(slower, quick));
    else if (late.length >= 15 && apart(before, late) > SURE) say(`Once <b>three quarters of the clock</b> is gone you get ${pct(rate(late))} right, against ${pct(rate(before))} before that.`, apart(before, late));

    const fresh = list.filter(a => a.into < 15), tired = list.filter(a => a.into >= 20);
    if (tired.length >= 20 && fresh.length >= 20) {
        const z = apart(fresh, tired);
        if (z > SURE) say(`You <b>fade after 20 minutes</b>: ${pct(rate(fresh))} right in the first 15, ${pct(rate(tired))} after 20. Shorter sessions would keep your runs alive.`, z);
        else if (z < -SURE) say(`You <b>warm up</b>: ${pct(rate(fresh))} right in the first 15 minutes, ${pct(rate(tired))} after 20.`, z);
    }
    return out.sort((a, b) => b.z - a.z).slice(0, 4).map(f => f.text);
}

// ---------------------------------------------------------------- drawing
function bars(groups, value, tip) {
    return `<div class="bars">${groups.map(g => {
        const v = value(g);
        return `<div class="bars__col" tabindex="0" data-tip="${tip(g, v)}"><span class="bars__plot"><span class="bars__value">${pct(v)}</span><span class="bars__bar" style="height:${Math.max(1, 84 * v)}%"></span></span><span class="bars__label">${g.k}</span></div>`;
    }).join('')}</div>`;
}
const figure = (title, sub, body, wide) => `<figure class="chart${wide ? ' chart--wide' : ''}"><figcaption><h4>${title}</h4><p class="note">${sub}</p></figcaption>${body}</figure>`;

function sparkline(days) {
    if (days.length < 2) return '';
    const lo = Math.min(...days), hi = Math.max(...days), W = 104, H = 26, x = i => 3 + (W - 9) * i / (days.length - 1), y = v => H - 4 - (H - 8) * (hi === lo ? .5 : (v - lo) / (hi - lo));
    let d = `M${x(0).toFixed(1)} ${y(days[0]).toFixed(1)}`;
    for (let i = 1; i < days.length; i++) d += `H${x(i).toFixed(1)}V${y(days[i]).toFixed(1)}`;
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><path d="${d}"/><circle cx="${x(days.length - 1)}" cy="${y(days.at(-1))}" r="4"/></svg>`;
}

function dumbbells(cells) {
    const top = Math.max(...cells.flatMap(c => [c.then, c.now])), at = s => (100 * s / top).toFixed(1);
    return `<div class="pairs"><div class="pairs__key"><span><i class="dot dot--then"></i>first answers</span><span><i class="dot"></i>latest answers</span></div>${cells.map(c => `
        <div class="pairs__row" tabindex="0" data-tip="${new Date(c.since).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} to now, ${c.n} questions. Right ${pct(c.okThen)} then, ${pct(c.okNow)} now">
            <span class="pairs__name">${typeName(c.type)}, ${c.P} premises${c.choice ? ', four choices' : ''}</span>
            <span class="pairs__value">${Math.abs(c.z) < 2 ? `about the same, ${secsText(c.now)}` : `${secsText(c.then)} then, <b>${secsText(c.now)}</b> now`}</span>
            <span class="pairs__track"><i class="pairs__line" style="left:${Math.min(at(c.then), at(c.now))}%;width:${Math.abs(at(c.then) - at(c.now))}%"></i><i class="dot dot--then" style="left:${at(c.then)}%"></i><i class="dot" style="left:${at(c.now)}%"></i></span>
        </div>`).join('')}</div>`;
}

function minutesADay(list) {
    const today = inDay(Date.now()), days = Array.from({ length: 30 }, (_, i) => ({ d: today - 29 + i, min: 0, n: 0 }));
    for (const a of list) { const day = days[inDay(a.t) - today + 29]; if (day) { day.min += a.s / 60; day.n++; } }
    const goal = +savedata.dailyProgressGoal || 0, top = Math.max(goal, ...days.map(d => d.min), 1), total = days.reduce((s, d) => s + d.min, 0), on = days.filter(d => d.n).length;
    const date = d => new Date(d * DAY + 12 * 36e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
    if (!on) return '';
    return figure('Minutes a day', `Last 30 days: ${Math.round(total)} min over ${on} ${on === 1 ? 'day' : 'days'}, ${Math.round(total / on)} min on a day you train`,
        `<div class="days"><div class="days__plot">${goal ? `<span class="days__goal" style="bottom:${100 * goal / top}%"><span>goal ${goal}</span></span>` : ''}${days.map(d =>
            `<span class="days__col" tabindex="${d.n ? 0 : -1}" data-tip="${date(d.d)}: ${d.n ? `${Math.round(d.min)} min, ${d.n} questions` : 'none'}"><i style="height:${100 * d.min / top}%"></i></span>`).join('')}</div>
            <div class="days__axis"><span>${date(days[0].d)}</span><span>${date(days[15].d)}</span><span>today</span></div></div>`, true);
}

// ---------------------------------------------------------------- the panel
function statRows(all) {
    const now = inDay(Date.now()), monday = now - (new Date(now * DAY).getUTCDay() + 6) % 7;
    const spans = [['Today', a => inDay(a.t) === now], ['This week', a => inDay(a.t) >= monday], ['Last week', a => inDay(a.t) >= monday - 7 && inDay(a.t) < monday], ['All', () => true]].map(([h, f]) => [h, all.filter(f)]);
    const mins = l => { const m = l.reduce((s, a) => s + a.s, 0) / 60; return m >= 120 ? (m / 60).toFixed(1) + ' h' : Math.floor(m) + ' min'; };
    const best = l => { let b = 0, r = 0; for (const a of l) { r = a.ok ? r + 1 : 0; b = Math.max(b, r); } return b; };
    const row = (name, f) => [name, ...spans.map(([, l]) => (l.length ? f(l) : '–'))];
    return [['', ...spans.map(s => s[0])], row('Time', mins), row('Questions', l => l.length), row('Right', l => pct(rate(l))), row('Longest run', best), row('Levels up', l => l.reduce((s, a) => s + Math.max(0, a.steps), 0))];
}

function levelRows(list, arity) {
    const on = Object.keys(TYPE_TOGGLES).filter(t => savedata[TYPE_TOGGLES[t]]), recent = Date.now() - 60 * DAY;
    const here = [...new Set([...(arity === levelArity() ? on : []), ...list.filter(a => a.t > recent).map(a => a.type)])];
    return here.sort((a, b) => Object.keys(TYPE_NAMES).indexOf(a) - Object.keys(TYPE_NAMES).indexOf(b)).map(type => {
        const mine = list.filter(a => a.type === type), last = mine.at(-1), style = last && last.format === 'choice';
        const same = mine.filter(a => (a.format === 'choice') === !!style), latest = same.slice(-50), days = new Map();
        for (const a of same) days.set(inDay(a.t), a.P);
        const [pKey, tKey] = TYPE_TO_OVERRIDES[type] || [], now = arity === levelArity() && pKey && savedata[pKey];
        const P = now || (last ? last.P : savedata.premises), T = now ? savedata[tKey] || savedata.timer : last ? last.lim : savedata.timer;
        const old = [...days].filter(([d]) => d <= inDay(Date.now()) - 30).at(-1), moved = old ? P - old[1] : same.length ? P - same[0].P : 0;
        const pace = latest.filter(a => a.ok).map(a => a.s / a.P);
        return { type, P, T, n: mine.length, spark: sparkline([...days.values()].slice(-40)), moved, right: latest.length >= 5 ? pct(rate(latest)) : '', pace: pace.length >= 5 ? secsText(median(pace)) : '' };
    });
}

function drawInsights() {
    const { all, type } = INSIGHT, arities = [...new Set([levelArity(), ...all.map(a => a.ar)])].sort();
    const arity = INSIGHT.arity = arities.includes(INSIGHT.arity) ? INSIGHT.arity : levelArity();
    document.getElementById('progress-stats').innerHTML = statRows(all).map((r, i) => r.map(v => `<span${i ? '' : ' class="stats__head"'}>${v}</span>`).join('')).join('');

    const here = all.filter(a => a.ar === arity && a.s >= 1.5), notes = findings(here);
    document.getElementById('progress-notes').innerHTML = notes.length ? '<h3>What stands out</h3><ul class="finds">' + notes.map(n => `<li>${n}</li>`).join('') + '</ul>'
        : `<p class="note">${here.length < 60 ? `What stands out shows up here after about 60 timed questions${arities.length > 1 ? ` at arity ${arity}` : ''}. So far: ${here.length}.` : 'Nothing stands out lately: no type, premise count or part of a session is clearly worse than the rest.'}</p>`;

    const rows = levelRows(here, arity);
    document.getElementById('progress-levels').innerHTML = `<div class="levels__top"><h3>Levels</h3>${arities.length > 1 ? `<div class="levels__arity" role="group" aria-label="Arity">${arities.map(a => `<button class="graph-select${a === arity ? ' selected' : ''}" type="button" data-arity="${a}" aria-pressed="${a === arity}">Arity ${a}</button>`).join('')}</div>` : ''}</div>`
        + `<div class="levels"><div class="levels__row levels__head"><span>Type</span><span>Now</span><span class="levels__spark">Over time</span><span>Right</span><span class="levels__pace">Per premise</span></div>`
        + rows.map(r => `<button type="button" class="levels__row${r.type === type ? ' is-on' : ''}" data-type="${r.type}" aria-pressed="${r.type === type}"><span class="levels__name">${typeName(r.type)}</span><span>${r.P} premises, ${r.T} s${r.moved ? `<small>${r.moved > 0 ? 'up' : 'down'} ${Math.abs(r.moved)} in 30 days</small>` : ''}</span><span class="levels__spark">${r.spark}</span><span>${r.right}</span><span class="levels__pace">${r.pace}</span></button>`).join('') + '</div>'
        + `<p class="note">Right and seconds per premise are over the last 50 of each type. Pick a type to see the charts for it alone.</p>`;

    const mine = type ? here.filter(a => a.type === type) : here, { list, text } = lately(mine), charts = [];
    const cells = thenAndNow(mine).slice(0, 6), held = byPremises(list), clock = byClock(list), into = bySession(list), outs = list.filter(a => a.out).length;
    const count = g => `${g.list.length} questions`;
    if (cells.length) charts.push(figure('Same question, then and now', 'Seconds to a right answer at the same type and number of premises, so a change is you and not the level. Further left is faster', dumbbells(cells), true));
    if (held.length > 1) charts.push(figure('How much you can hold', `Share solved by number of premises, lucky guesses taken out, ${text}`, bars(held, g => solved(g.list), (g, v) => `${g.k} premises: ${pct(v)} solved, ${pct(rate(g.list))} right, ${count(g)}`)));
    if (clock.length > 1) charts.push(figure('Quick answers and slow ones', `Share right by how much of the time you used${outs ? `. Ran out ${outs} ${outs === 1 ? 'time' : 'times'}` : ''}`, bars(clock, g => rate(g.list), (g, v) => `${pct(v)} right, ${count(g)}`)));
    if (into.length > 1) charts.push(figure('How long you last', 'Share right by minutes since you started. A 15 minute break starts a new session', bars(into, g => rate(g.list), (g, v) => `${g.k} min in: ${pct(v)} right, ${count(g)}`)));
    const days = minutesADay(type ? mine : all);
    document.getElementById('progress-charts').innerHTML = (type || arities.length > 1 ? `<h3>${type ? typeName(type) : 'All types'}${arities.length > 1 ? `, arity ${arity}` : ''}${type ? ' <button class="link" type="button" data-type="">show all types</button>' : ''}</h3>` : '') + `<div class="charts" style="--n:${Math.max(1, charts.length - (cells.length ? 1 : 0))}">${charts.join('')}${days}</div>`;
}

async function renderInsights() {
    INSIGHT.all = (await getAllRRTProgress()).map(toAnswer).filter(a => a.t && a.s >= 0).sort((a, b) => a.t - b.t);
    markSessions(INSIGHT.all);
    drawInsights();
}

// one line per timed answer, for a spreadsheet or a script
async function downloadAnswers() {
    const rows = (await getAllRRTProgress()).sort((a, b) => a.timestamp - b.timestamp).map(q => {
        const a = toAnswer(q);
        return [new Date(a.t).toISOString(), a.type, a.ar, a.format, a.P, a.lim, a.s.toFixed(1), q.correctness, a.steps].join(',');
    });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([['time,type,arity,format,premises,limit_s,seconds,result,level_change', ...rows].join('\n') + '\n'], { type: 'text/csv' }));
    link.download = 'syllogimous-answers.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

(() => {
    const panel = document.getElementById('panel-progress'), tip = document.getElementById('chart-tip');
    panel.addEventListener('click', e => {
        const t = e.target.closest('[data-type], [data-arity]');
        if (!t) return;
        if (t.dataset.arity) INSIGHT.arity = +t.dataset.arity;
        else INSIGHT.type = t.dataset.type && t.dataset.type !== INSIGHT.type ? t.dataset.type : null;
        drawInsights();
    });
    const show = e => {
        const el = e.target.closest && e.target.closest('[data-tip]');
        tip.hidden = !el;
        if (!el) return;
        tip.textContent = el.dataset.tip;
        const r = el.getBoundingClientRect(), w = tip.offsetWidth;
        tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
        tip.style.top = Math.max(8, r.top - tip.offsetHeight - 6) + 'px';
    };
    panel.addEventListener('pointerover', show);
    panel.addEventListener('focusin', show);
    panel.addEventListener('pointerleave', () => tip.hidden = true);
    panel.addEventListener('focusout', () => tip.hidden = true);
    panel.querySelector('.panel__body').addEventListener('scroll', () => tip.hidden = true);
    document.getElementById('misses-only').addEventListener('change', e => document.getElementById('history-list').classList.toggle('is-misses', e.target.checked));
    document.getElementById('download-answers').addEventListener('click', downloadAnswers);
})();
