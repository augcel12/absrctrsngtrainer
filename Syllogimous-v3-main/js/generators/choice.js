// choice.js — "Which one must be true?": four statements about four different parts of the arrangement,
// one of which follows.
//
// A true / false item names one pair, so one chain of premises is all that gets worked out, and half of
// all guesses are right. Here nothing says which pair matters until all four have been placed, and a guess
// is right one time in four, so a run of right answers means what it says. All four statements are worded
// alike and the three wrong ones are made the way wrong conclusions always are (close to true, or true of
// one arrangement that fits but not of all), so nothing in the list stands out.
//
// The premises, the clock and the levels are the same as for true / false; only the question changes.
// Types that can't put four such statements together at a given size fall back to true / false.

function choiceActive() {
    return savedata.answerStyle === 'choice' && !savedata.enableCarouselMode && !interrogateHeld;
}

// claims: [{ html, ok }], exactly one ok
function applyChoice(out, claims) {
    const set = shuffle(claims.slice());
    if (set.length !== 4 || set.filter(c => c.ok).length !== 1 || new Set(set.map(c => c.html)).size !== 4) return out;
    out.format = 'choice';
    out.choices = set.map(c => c.html);
    out.answerIndex = set.findIndex(c => c.ok);
    // the stored conclusion is the one that follows, so the explanation is a proof of the right answer
    out.conclusion = out.choices[out.answerIndex];
    out.isValid = true;
    return out;
}

// ---------------------------------------------------------------- items built on the arity engines
// One claim the premises force and three they don't, in the same wording, about different terms, none of
// them settled by a single premise. Returns { claims, concl, support } or null.
// `keep` also hands back the claims as engine facts, for the checks.
function arChoice(fam, r, W, keep) {
    try {
        const eng = fam.engine(r.N), M = eng.mask(r.facts);
        const banned = new Set(r.facts.map(f => f.key));
        const termKey = c => (c.terms || []).slice().sort((a, b) => a - b).join(',');
        const groups = new Map();
        const pool = shuffle([...fam.conclusions(r.h, r.N, r.k, {}, { facts: r.facts, M, eng }), ...(r.isValid ? [r.concl] : [])]);
        for (const c of pool.slice(0, 260)) {
            if (banned.has(c.key)) continue;
            banned.add(c.key);
            const v = eng.valueM(M, c);
            if (v !== null && r.facts.some(f => eng.value([f], c) === v)) continue;
            const g = groups.get(arForm(c)) || groups.set(arForm(c), { yes: [], no: [], open: [] }).get(arForm(c));
            g[v === true ? 'yes' : v === false ? 'no' : 'open'].push(c);
        }
        let best = null;
        for (const g of groups.values()) {
            if (!g.yes.length || g.no.length + g.open.length < 3) continue;
            // not the one with the longest proof: that one tends to sit at the ends of the arrangement, and
            // "the terms named least" would find it
            let yes = null;
            for (const c of g.yes) { const sup = arSupport(eng, r.facts, c, true); if (sup.length >= 2) { yes = { c, sup }; break; } }
            if (!yes) continue;
            // wrong ones: half ruled out, half left open, as far as there are both
            const used = new Set([termKey(yes.c)]), wrong = [];
            const take = (list, fresh) => {
                const i = list.findIndex(c => !fresh || !used.has(termKey(c)));
                if (i < 0) return false;
                const c = list.splice(i, 1)[0]; used.add(termKey(c)); wrong.push(c); return true;
            };
            const no = g.no.slice(), open = g.open.slice();
            for (const fresh of [true, false]) {
                while (wrong.length < 3) {
                    const first = coinFlip() ? [no, open] : [open, no];
                    if (!take(first[0], fresh) && !take(first[1], fresh)) break;
                }
            }
            if (wrong.length < 3) continue;
            const score = yes.sup.length + used.size + Math.random();
            if (!best || score > best.score) best = { score, concl: yes.c, support: yes.sup, wrong };
        }
        if (!best) return null;
        return {
            claims: [{ html: best.concl.html(W, true), ok: true }, ...best.wrong.map(c => ({ html: c.html(W, true), ok: false }))],
            concl: best.concl, support: best.support, ...(keep ? { facts: [best.concl, ...best.wrong] } : {}),
        };
    } catch (e) { return null; }
}

// ---------------------------------------------------------------- two-term items on a premise graph
// every pair of terms at least two links apart, nearer ones less likely, in random order and orientation
function choicePairs(neighbors) {
    const words = Object.keys(neighbors), out = [];
    for (const a of words) {
        const dist = { [a]: 0 }, queue = [a];
        while (queue.length) { const w = queue.shift(); for (const n of neighbors[w]) if (!(n in dist)) { dist[n] = dist[w] + 1; queue.push(n); } }
        for (const b of words) if (a < b && dist[b] >= 2) out.push({ pair: coinFlip() ? [a, b] : [b, a], key: Math.random() ** (1 / dist[b] ** 2) });
    }
    return out.sort((x, y) => y.key - x.key).map(o => o.pair);
}

// claim(a, b, truth) gives the statement's html, or null when that pair has none
function choiceFromGraph(out, neighbors, claim) {
    if (!choiceActive()) return out;
    for (let tries = 0; tries < 12; tries++) {
        const pairs = choicePairs(neighbors);
        if (!pairs.length) return out;
        // small items have fewer than four such pairs; then a pair comes up twice, with different claims
        for (let i = 0; pairs.length < 4; i++) pairs.push(pairs[i].slice().reverse());
        const four = pairs.slice(0, 4), right = Math.floor(Math.random() * 4);
        const claims = four.map(([a, b], i) => ({ html: claim(a, b, i === right), ok: i === right }));
        if (claims.some(c => !c.html)) continue;
        const done = applyChoice({ ...out }, claims);
        if (done.format === 'choice') return done;
    }
    return out;
}

const choiceStatement = o => `<span class="subject">${o.start}</span> <span class="relation">${o.relation}</span> <span class="subject">${o.end}</span>`;

function choiceCheck(q, i) {
    return { correct: i === q.answerIndex, text: q.choices[i].replace(/<[^>]+>/g, ''), pick: i };
}
