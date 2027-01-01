// interrogate.js — an answer format you cannot pass by resolving one pair.
//
// A true/false item names the pair it cares about. That is its weakness: the chain between those two
// terms is all you ever have to work out, and everything else in the premises can be dropped on sight.
// A solver who never builds the arrangement still scores.
//
// Interrogate takes the naming away. The premises go up; when you say you are ready they are REMOVED,
// the clock stops (it is the same clock every item gets: the timed part is building the arrangement),
// and only then does it ask — about several different parts of the structure at once, parts you could
// not have known in advance. Nothing can be looked up again, so a partial reading cannot be repaired
// by re-reading. What you have is whatever you built and kept.
//
// Three things keep it honest:
//   - Three-way answers. "Can't tell" is a real option, so knowing one consistent arrangement is not
//     enough: you have to know which claims every consistent arrangement agrees on and which it does
//     not. That is the whole model space, not one picture of it.
//   - Every query needs integration. A claim settled by one premise on its own is thrown out, the same
//     test the conclusion of a normal item has to pass.
//   - Each answer counts. Two right out of three is worth two thirds toward the level, the same footing
//     as a true/false item, so a run of interrogated items doesn't drag the level down just for having
//     more questions in it. A clean sweep is what counts as "right" in the history and the score.
//
// Queries are worded plainly (never negated): the premises carry the inversion explainer and the
// premises are gone by the time you answer.

function interrogateActive() { return !!savedata.enableInterrogate; }
function interrogateCount() { return Math.max(2, Math.min(6, +savedata.interrogateQueries || 3)); }

// Binary builds its item out of two whole sub-items and combines their answers, so a sub-item has to
// have one answer to give. An interrogated item does not — it has a set of them, and its isValid is a
// sentence rather than a truth value. Anything generating a component asks for the plain item.
let interrogateHeld = 0;
function interrogateSuspend(fn) {
    interrogateHeld++;
    try { return fn(); } finally { interrogateHeld--; }
}
function interrogateRoll() {
    return !interrogateHeld && interrogateActive()
        && Math.random() * 100 < (+savedata.interrogateChance || 0);
}

const AR_Q_LABEL = { true: 'Must be true', false: "Can't be true", null: "Can't tell" };

// Pick n claims about DIFFERENT parts of the arrangement, mixing forced-true, forced-false and
// genuinely undetermined, each one needing more than a single premise to settle.
// `keep` hands back the live fact objects alongside the wording, so a checker can re-derive each
// answer from the fact's own truth function. Never passed on the question-building path: facts carry
// functions and a question has to survive structuredClone on its way into storage.
function arInterrogateQueries(fam, r, W, n, keep) {
    try {
        const eng = fam.engine(r.N);
        const M = eng.mask(r.facts);
        const banned = new Set([r.concl.key, ...r.facts.map(f => f.key)]);
        const pool = shuffle(fam.conclusions(r.h, r.N, r.k, {}, { facts: r.facts, M, eng }))
            .filter(c => !banned.has(c.key));

        // candidates sorted by wording, then by answer. A wording that could only have one answer here is
        // used last, and the answer is drawn after the wording, so the phrasing of a question and how
        // often "must be true" comes up tell you nothing.
        const groups = new Map();
        for (const c of pool.slice(0, 220)) {
            const v = eng.valueM(M, c);
            // a claim one premise settles on its own asks nothing of the rest of the structure
            if (v !== null && r.facts.some(f => eng.value([f], c) === v)) continue;
            const g = groups.get(arForm(c)) || groups.set(arForm(c), new Map()).get(arForm(c));
            (g.get(v) || g.set(v, []).get(v)).push(c);
        }
        const picked = [], termSets = new Set();
        const termKey = c => (c.terms || []).slice().sort((a, b) => a - b).join(',');
        const take = (g, v) => {
            const list = g.get(v);
            const i = list.findIndex(c => !termSets.has(termKey(c)));
            if (i < 0) { g.delete(v); return false; }
            const c = list.splice(i, 1)[0];
            if (!list.length) g.delete(v);
            termSets.add(termKey(c));
            picked.push({ html: c.html(W, true), answer: v, ...(keep ? { fact: c } : {}) });
            return true;
        };
        for (let guard = 0; picked.length < n && guard < 200; guard++) {
            const live = [...groups.values()].filter(g => g.size);
            if (!live.length) break;
            // wordings where all three answers are open come up most
            const open = live.flatMap(g => (g.size === 3 ? [g, g, g, g, g, g] : g.size === 2 ? [g] : []));
            const g = arPick(open.length ? open : live);
            take(g, arPick([...g.keys()]));
        }
        // a set that is all one answer is a giveaway: trade one for a different answer when there is one
        if (picked.length === n && picked.every(x => x.answer === picked[0].answer)) {
            const same = picked[0].answer;
            for (const g of shuffle([...groups.values()])) {
                const v = [...g.keys()].find(k => k !== same);
                if (v === undefined) continue;
                if (take(g, v)) { picked.shift(); break; }
            }
        }

        return picked.length === n ? shuffle(picked) : null;
    } catch (e) { return null; }
}

function applyInterrogate(out, queries) {
    out.format = 'interrogate';
    out.queries = queries;
    out.queryAnswers = queries.map(q => `<div class="support__line">${q.html} <b>${AR_Q_LABEL[String(q.answer)]}</b></div>`).join('');
    out.conclusion = `<span class="fmt-instruction">Learn the whole arrangement. When you hide the premises you will be asked `
        + `${queries.length} things about it, and they do not come back.</span>`;
    out.isValid = 'every answer has to be right';
    if (savedata.overrideInterrogateTime) out.countdown = savedata.overrideInterrogateTime;
    return out;
}

// scoring: right only if every answer is; the share of answers right is the credit the level sees
function interrogateCheck(q, answers) {
    const hits = q.queries.filter((qq, i) => answers[i] === qq.answer).length;
    const text = q.queries.map((qq, i) => AR_Q_LABEL[String(answers[i])]).join(', ');
    return { correct: hits === q.queries.length, text, credit: hits / q.queries.length, picks: answers.slice() };
}
