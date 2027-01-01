// Makes js/generators/figures-data.js. node tools/make-figures.js [how many]
// Draws random figures on the grid and keeps those that are clean, fill their box, and look like no letter, digit,
// arrow or familiar sign; then thins them so that no two kept are close.
const fs = require('fs'), path = require('path'), vm = require('vm');
const { chromium } = require('playwright');
const WANT = +process.argv[2] || 900, TRIES = +process.argv[3] || 120000, dir = path.join(__dirname, '..', 'js', 'generators');
global.FIGURES = [];                                                          // not made yet
vm.runInThisContext(fs.readFileSync(path.join(dir, 'figures.js'), 'utf8').replace(/^const /gm, 'var '));
const R = n => Math.floor(Math.random() * n), xy = n => [n % 3, Math.floor(n / 3)];

// direction a stroke leaves its end in (degrees), to keep strokes from running along each other
function leave(s, at) {
    const o = at === +s[1] ? +s[2] : +s[1], [x1, y1] = xy(at), [x2, y2] = xy(o);
    const base = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI, fwd = at === +s[1];
    const bend = { L: 0, A: -45, B: 45, S: -90, T: 90 }[s[0]];
    return base + (fwd ? bend : -bend);
}
const gap = (a, b) => { const d = Math.abs(((a - b) % 360 + 540) % 360 - 180); return d; };
const via = s => {                                                         // grid points a straight stroke runs over
    const [x1, y1] = xy(+s[1]), [x2, y2] = xy(+s[2]), out = [];
    if (s[0] === 'L' && (x1 + x2) % 2 === 0 && (y1 + y2) % 2 === 0) out.push(3 * (y1 + y2) / 2 + (x1 + x2) / 2);
    return out;
};
function stroke(a, b) {
    const [x1, y1] = xy(a), [x2, y2] = xy(b), dx = Math.abs(x1 - x2), dy = Math.abs(y1 - y2);
    const kinds = ['L'];
    if (dx === dy) kinds.push('A', 'B', 'A', 'B');
    if (dx + dy === 2 && dx !== dy) kinds.push('S', 'T', 'S', 'T');
    return kinds[R(kinds.length)] + a + b;
}
// no part may cross or run close past another: at reading size that turns into a blot
const clear = (s, o) => {
    const shared = [...s.slice(1)].filter(p => o.slice(1).includes(p)).map(p => FIG_AT(+p));
    const B = figPoints(o, 2);
    return figPoints(s, 2).every(a => B.every(b => Math.hypot(a[0] - b[0], a[1] - b[1]) > 5.5
        || shared.some(c => Math.hypot(a[0] - c[0], a[1] - c[1]) < 6.5 && Math.hypot(b[0] - c[0], b[1] - c[1]) < 6.5)));
};
const inBox = s => {                                                       // half circles must stay on the grid
    if (!'ST'.includes(s[0])) return true;
    const a = figArc(s), mx = (a.x1 + a.x2) / 2, my = (a.y1 + a.y2) / 2, d = Math.hypot(a.x2 - a.x1, a.y2 - a.y1), k = a.sweep ? 1 : -1;
    const px = mx + k * a.r * (a.y2 - a.y1) / d, py = my - k * a.r * (a.x2 - a.x1) / d;
    return px > 4 && px < 24 && py > 4 && py < 24;
};
const CELLS = [[0, 1, 4, 3], [1, 2, 5, 4], [3, 4, 7, 6], [4, 5, 8, 7]];
function solid() {
    const c = CELLS[R(4)], k = R(4);
    return 'QP'[R(2)] + c[k] + c[(k + 1) % 4] + c[(k + 3) % 4];
}
function draw() {
    const S = [], deg = Array(9).fill(0), touch = new Set();
    const put = s => { S.push(s); [...s.slice(1)].forEach(p => { deg[p]++; touch.add(+p); }); };
    // one connected body: most have a solid piece, some two, and every stroke starts from what is already there
    if (Math.random() < .85) put(solid()); else touch.add(R(9));
    if (S.length && Math.random() < .4) for (let t = 0; S.length < 2 && t < 20; t++) {
        const s = solid();
        if ([...s.slice(1)].some(p => touch.has(+p)) && clear(s, S[0])) put(s);
    }
    const n = S.length + (S.length === 2 ? 1 + R(2) : S.length ? 2 + R(2) : 3 + R(3));
    let at = [...touch][R(touch.size)];
    for (let t = 0; S.length < n && t < 50; t++) {
        const from = Math.random() < .6 ? at : [...touch][R(touch.size)], to = R(9);
        if (to === from) continue;
        const s = stroke(from, to);
        if (!inBox(s) || via(s).some(v => touch.has(v)) || S.some(o => via(o).includes(to) || via(o).includes(from))) continue;
        if (S.some(o => o.length === 3 && [o[1], o[2]].sort().join() === [s[1], s[2]].sort().join())) continue;
        if ([from, to].some(p => S.some(o => o.length === 3 && (+o[1] === p || +o[2] === p) && gap(leave(o, p), leave(s, p)) < 60))) continue;
        if (deg[from] >= 3 || deg[to] >= 2 || (touch.has(to) && Math.random() < .7) || !S.every(o => clear(s, o))) continue;
        put(s); via(s).forEach(v => touch.add(v)); at = to;
    }
    if (S.length < n) return null;
    const pts = S.flatMap(s => [...s.slice(1)].map(p => xy(+p)));
    for (const i of [0, 1]) if (Math.max(...pts.map(p => p[i])) - Math.min(...pts.map(p => p[i])) < 2) return null;
    return S.join('');
}

// An arrow is a corner, drawn or solid, with a slanted stroke running into its point along the middle. Checked from
// the parts, since a small arrow hides well in a soft picture, and one would be poison in a question on directions.
function arrow(code) {
    const parts = figParts(code), slants = parts.filter(s => 'LAB'.includes(s[0])).map(s => [xy(+s[1]), xy(+s[2])])
        .filter(([a, b]) => a[0] !== b[0] && a[1] !== b[1]);
    const into = (tip, dx, dy) => slants.some(ends => {                     // does a slant lie on the line through the tip, behind it?
        const on = ([x, y]) => (x - tip[0]) * dy === (y - tip[1]) * dx && (x - tip[0]) * dx >= 0;
        return ends.every(on);
    });
    for (const s of parts) if ('QP'.includes(s[0])) {
        const [a, b, c] = [...s.slice(1)].map(p => xy(+p)), dx = b[0] + c[0] - 2 * a[0], dy = b[1] + c[1] - 2 * a[1];
        if (into(a, dx, dy)) return true;
        if (slants.some(([p, q]) => [p, q].some(([x, y]) => x === a[0] + dx && y === a[1] + dy) && (q[0] - p[0]) * dy === (q[1] - p[1]) * dx)) return true;
    }
    // a solid triangle with a slant or a curve trailing off behind it reads as a bent arrow
    for (const s of parts) if (s[0] === 'P') {
        const [a, b, c] = [...s.slice(1)].map(p => xy(+p)), dx = b[0] + c[0] - 2 * a[0], dy = b[1] + c[1] - 2 * a[1];
        for (const [p, q] of slants) for (const [from, to] of [[p, q], [q, p]]) {
            if ([b, c].some(v => v[0] === from[0] && v[1] === from[1]) && (to[0] - from[0]) * dx > 0 && (to[1] - from[1]) * dy > 0) return true;
        }
    }
    for (let n = 0; n < 9; n++) {
        const at = xy(n), out = parts.filter(s => s[0] === 'L' && s.slice(1).includes(n)).map(s => xy(+(+s[1] === n ? s[2] : s[1]))).map(([x, y]) => [Math.sign(x - at[0]), Math.sign(y - at[1])]);
        for (const u of out) for (const v of out) {
            if (u[0] && !u[1] && v[1] && !v[0] && into(at, u[0], v[1])) return true;              // corner with a slant up its middle
            if (u[0] && u[1] && v[0] && v[1] && u[0] * v[0] + u[1] * v[1] === 0 && out.some(w => w[0] === (u[0] + v[0]) / 2 && w[1] === (u[1] + v[1]) / 2)) return true;   // > with a shaft
        }
    }
    // a bare corner points too
    const all = parts.flatMap(s => 'L' === s[0] ? [...s.slice(1)].map(p => xy(+p)) : [[-1, -1]]);
    return [0, 2].some(x => [0, 2].some(y => all.every(p => p[0] === x || p[1] === y)));
}

(async () => {
    const b = await chromium.launch(), p = await b.newPage();
    const signs = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+=<>?!&%#@*/|$€£×÷√∞∫∑πΩθφψλγβδσμ∂∇∈∪∩→←↑↓↗↘↙↖⇒¶§○□△◇☆♡♢✓✕♪☽⌂⚓☂✂'];
    const shapes = await p.evaluate(({ signs, N }) => signs.flatMap(ch => ['sans-serif', 'serif'].flatMap(font => {
        const c = document.createElement('canvas'); c.width = c.height = 300;
        const g = c.getContext('2d', { willReadFrequently: true }); g.font = '500 180px ' + font; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(ch, 150, 150);
        const d = g.getImageData(0, 0, 300, 300).data; let x0 = 300, x1 = 0, y0 = 300, y1 = 0;
        for (let y = 0; y < 300; y++) for (let x = 0; x < 300; x++) if (d[4 * (y * 300 + x) + 3] > 90) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        if (x1 <= x0) return [];
        // once in its own proportions, once stretched to fill the box as the figures do
        return [false, true].map(stretch => {
            const w = x1 - x0, h = y1 - y0, m = Math.max(w, h), sx = 18 / (stretch ? w : m), sy = 18 / (stretch ? h : m), out = new Array(N * N).fill(0), cell = 28 / N;
            for (let y = y0; y <= y1; y += 3) for (let x = x0; x <= x1; x += 3) if (d[4 * (y * 300 + x) + 3] > 90) {
                const X = 14 + (x - (x0 + x1) / 2) * sx, Y = 14 + (y - (y0 + y1) / 2) * sy;
                for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = ((i + .5) * cell - X) ** 2 + ((j + .5) * cell - Y) ** 2; if (q < 60) out[j * N + i] += Math.exp(-q / 9); }
            }
            const top = Math.max(...out);
            return { ch, g: out.map(v => Math.min(v / top * 3.5, 2.5)) };
        });
    })), { signs, N: FIG_N });
    await b.close();
    const known = shapes.map(s => figNorm(Float64Array.from(s.g)));
    const keep = [], pics = [], seen = new Set();
    let tried = 0, sign = 0, close = 0, arrows = 0;
    while (keep.length < WANT && tried < TRIES) {
        tried++;
        const code = draw();
        if (!code || seen.has(code)) continue;
        seen.add(code);
        if (arrow(code)) { arrows++; continue; }
        const pic = figPicture(code);
        if (known.some(k => figAlike(pic, k) > .65)) { sign++; continue; }
        if (pics.some(k => figAlike(pic, k) > .93)) { close++; continue; }
        keep.push(code); pics.push(pic);
    }
    console.log({ tried, kept: keep.length, arrows, likeASign: sign, likeAnother: close });
    fs.writeFileSync(path.join(dir, 'figures-data.js'), '// made by tools/make-figures.js; see figures.js\nconst FIGURES = (\n'
        + keep.join(' ').match(/.{1,110}(?: |$)/g).map(l => `    '${l}'`).join(' +\n') + '\n).split(\' \').filter(Boolean);\n');
})();
