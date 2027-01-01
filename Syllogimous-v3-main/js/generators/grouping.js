// grouping.js — same or different, with three groups.
//
// Distinction has two sides, so "opposite" always composes: two opposites make a same. Here everything
// belongs to one of three groups, and "different" does not compose: A differs from B and B differs from C
// leaves A and C open. What closes it is elimination (D differs from A and from B, which differ from each
// other, so D is with C's group), which no other type here asks for.
//
//   2  "A is in the same group as B";  "A is in a different group from B"
//   3  "A, B and C are in three different groups";  "A shares a group with B or C"
//   4  "A shares a group with B exactly when C shares one with D";  "Exactly one of B, C and D shares A's group"
//   5  "Exactly 2 of B, C, D and E share A's group"
//
// Models: every way of putting n terms into at most three groups, up to renaming the groups.
function arTriples(n) {
    const key = 'g' + n;
    if (AR_MODELS[key]) return AR_MODELS[key];
    const out = [], cur = new Int8Array(n);
    const rec = (i, top) => {
        if (i === n) { out.push(Int8Array.from(cur)); return; }
        for (let g = 0; g <= Math.min(2, top + 1); g++) { cur[i] = g; rec(i + 1, Math.max(top, g)); }
    };
    rec(0, -1);
    return AR_MODELS[key] = out;
}
class ArGroupEngine extends ArEngine {
    constructor(n) { super('groups', arTriples(n), 1); }
    pairClasses(x, y) {
        const key = x + ',' + y;
        let cls = this.pairCache.get(key);
        if (!cls) this.pairCache.set(key, cls = [abFrom(this.models, m => m[x] === m[y]), abFrom(this.models, m => m[x] !== m[y])]);
        return cls;
    }
}
const AR_GROUP_ENGINES = {};
const arGroupEngine = n => AR_GROUP_ENGINES[n] || (AR_GROUP_ENGINES[n] = new ArGroupEngine(n));

function arGroupingFamily() {
    const list = (W, xs) => `${xs.slice(0, -1).map(i => arS(W[i])).join(', ')} ${arR('and')} ${arS(W[xs[xs.length - 1]])}`;
    const SAME = 'is in the same group as', DIFF = 'is in a different group from';
    const same = (a, b) => ({
        key: `s${Math.min(a, b)},${Math.max(a, b)}`, arity: 2, terms: [a, b], pairs: [],
        truth: m => m[a] === m[b],
        html: (W, plain) => `${arS(W[a])} ${arPhrase(SAME, DIFF, plain)} ${arS(W[b])}`,
    });
    const diff = (a, b) => ({
        key: `d${Math.min(a, b)},${Math.max(a, b)}`, arity: 2, terms: [a, b], pairs: [],
        truth: m => m[a] !== m[b],
        html: (W, plain) => `${arS(W[a])} ${arPhrase(DIFF, SAME, plain)} ${arS(W[b])}`,
    });
    const three = (a, b, c) => ({
        key: 't' + [a, b, c].sort((p, q) => p - q), arity: 3, terms: [a, b, c], pairs: [[a, b, null], [b, c, null], [a, c, null]],
        truth: m => m[a] !== m[b] && m[b] !== m[c] && m[a] !== m[c],
        html: W => `${list(W, [a, b, c])} ${arR('are in three different groups')}`,
    });
    const two = (a, b, c) => ({
        key: 'u' + [a, b, c].sort((p, q) => p - q), arity: 3, terms: [a, b, c], pairs: [[a, b, null], [b, c, null], [a, c, null]],
        truth: m => (m[a] === m[b]) + (m[b] === m[c]) + (m[a] === m[c]) === 1,
        html: W => `${arR('Exactly two of')} ${list(W, [a, b, c])} ${arR('share a group')}`,
    });
    const oneOf = (a, b, c) => ({
        key: `o${a};${Math.min(b, c)},${Math.max(b, c)}`, arity: 3, terms: [a, b, c], pairs: [[a, b, null], [a, c, null]],
        truth: m => m[a] === m[b] || m[a] === m[c],
        html: W => `${arS(W[a])} ${arR('shares a group with')} ${arS(W[b])} ${arR('or')} ${arS(W[c])}`,
    });
    const iff = (w, x, y, z) => ({
        key: 'q' + [[w, x], [y, z]].map(p => p.sort((a, b) => a - b).join(',')).sort().join('|'), arity: 4, terms: [w, x, y, z], pairs: [[w, x, null], [y, z, null]],
        truth: m => (m[w] === m[x]) === (m[y] === m[z]),
        html: (W, plain) => `${arS(W[w])} ${arR('shares a group with')} ${arS(W[x])} ${arR('exactly when')} ${arS(W[y])} ${arPhrase('shares one with', 'does not share one with', plain)} ${arS(W[z])}`,
    });
    const count = (a, rest, n) => ({
        key: `k${a};${rest.slice().sort((p, q) => p - q)};${n}`, arity: rest.length + 1, terms: [a, ...rest], pairs: rest.map(r => [a, r, null]),
        truth: m => rest.filter(r => m[r] === m[a]).length === n,
        html: W => `${arR(n === 1 ? 'Exactly one of' : `Exactly ${n} of`)} ${list(W, rest)} ${arR(n === 1 ? 'shares' : 'share')} ${arS(W[a])}${arR("'s group")}`,
    });
    return {
        id: 'groups',
        engine: N => arGroupEngine(N),
        terms: (P, k) => Math.max(4, k + 1, Math.min(8, Math.floor(P * 0.6) + 2)),
        hidden(N) {
            for (;;) {
                const m = Int8Array.from(arRange(N).map(() => Math.floor(Math.random() * 3)));
                // with four terms in three groups only two of them share one, so "same" could never be true
                if (new Set(m).size === (N < 5 ? 2 : 3)) return m;
            }
        },
        simple(h, N) {
            const out = [];
            for (const a of arRange(N)) for (const b of arRange(N)) if (a < b) out.push(h[a] === h[b] ? same(a, b) : diff(a, b));
            return out;
        },
        fact(h, N, a, used) {
            if (a === 2) {
                const [x, y] = arTerms(N, 2, used);
                return h[x] === h[y] ? same(x, y) : diff(x, y);
            }
            const t = arTerms(N, a, used), opts = [];
            if (a === 3) {
                opts.push(three(...t), two(...t), oneOf(t[0], t[1], t[2]), oneOf(t[1], t[0], t[2]), oneOf(t[2], t[0], t[1]));
            } else if (a === 4) {
                opts.push(iff(t[0], t[1], t[2], t[3]), iff(t[0], t[2], t[1], t[3]));
                for (const n of [1, 2]) opts.push(count(t[0], t.slice(1), n));
            } else for (const n of [1, 2, 3]) opts.push(count(t[0], t.slice(1), n));
            const ok = opts.filter(f => f.truth(h));
            return ok.length ? arPick(ok) : null;
        },
        conclusions(h, N, k) {
            const out = [];
            for (const a of arRange(N)) for (const b of arRange(N)) if (a < b) { const [x, y] = coinFlip() ? [a, b] : [b, a]; out.push(same(x, y), diff(x, y)); }
            if (k >= 3) for (let i = 0; i < 40; i++) {
                const t = shuffle(arRange(N)).slice(0, 3);
                out.push(arPick([three, two, oneOf])(...t));
            }
            if (k >= 4) for (let i = 0; i < 30; i++) {
                const t = shuffle(arRange(N)).slice(0, 4);
                out.push(coinFlip() ? iff(...t) : count(t[0], t.slice(1), arPick([1, 2])));
            }
            if (k >= 5 && N >= 5) for (let i = 0; i < 24; i++) {
                const t = shuffle(arRange(N)).slice(0, 5);
                out.push(count(t[0], t.slice(1), arPick([1, 2, 3])));
            }
            return out;
        },
    };
}

class GroupingQuestion {
    create(length) {
        return arQuestion(arGroupingFamily(), length, {
            category: 'Grouping', type: 'grouping', analogy: false, meta: false, minK: 2,
            explainer: 'Everything is in one of three groups',
            countdown: savedata.overrideGroupingTime || null,
            model: (r, W) => ({ trio: [0, 1, 2].map(g => arRange(r.N).filter(i => r.h[i] === g).map(i => W[i])) }),
        });
    }
}
function createGroupingGenerator(length) {
    return {
        question: new GroupingQuestion(),
        premiseCount: getPremisesFor('overrideGroupingPremises', length),
        weight: savedata.overrideGroupingWeight,
    };
}
