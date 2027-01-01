/* Figures: terms with no name and no sound.
 *
 * A word gets held by saying it. These can't be said, so what is left to hold is where each one stands to the
 * others. Each is a few joined strokes and solid pieces on a 3 x 3 grid of points, drawn in the text
 * colour. The list in
 * figures-data.js was made by tools/make-figures.js, which throws out anything close to a letter, a digit, an
 * arrow or a familiar sign, upright as it is shown.
 *
 * Written as parts; a, b, c are points 0-8, row by row. Lab line, Aab / Bab quarter circle bending either way,
 * Sab / Tab half circle, Qabc solid quarter disc centred on a, Pabc solid triangle. An item carries the
 * parts themselves ([fig]L04S48P367[/fig]), so the history can always redraw it. */
const FIG_AT = n => [5 + 9 * (n % 3), 5 + 9 * Math.floor(n / 3)];
const figParts = code => code.match(/[LABST]\d\d|[QP]\d{3}/g) || [];

function figArc(s) {
    const [x1, y1] = FIG_AT(+s[1]), [x2, y2] = FIG_AT(+s[2]), d = Math.hypot(x2 - x1, y2 - y1);
    return { x1, y1, x2, y2, d, r: 'ST'.includes(s[0]) ? d / 2 : d / Math.SQRT2, sweep: 'AS'.includes(s[0]) ? 1 : 0 };
}

// points along a stroke, or spread over a solid piece
function figPoints(s, step = 1.2) {
    const out = [], [x1, y1] = FIG_AT(+s[1]);
    const [x2, y2] = FIG_AT(+s[2]);
    if (s[0] === 'Q' || s[0] === 'P') {
        const [x3, y3] = FIG_AT(+s[3]);
        for (let u = 0; u <= 1.001; u += 1 / 6) for (let v = 0; v <= 1.001; v += 1 / 6) {
            if (s[0] === 'P' ? u + v <= 1.001 : u * u + v * v <= 1.001) out.push([x1 + u * (x2 - x1) + v * (x3 - x1), y1 + u * (y2 - y1) + v * (y3 - y1)]);
        }
        return out;
    }
    if (s[0] === 'L') {
        const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / step);
        for (let k = 0; k <= n; k++) out.push([x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n]);
        return out;
    }
    const a = figArc(s), h = Math.sqrt(Math.max(0, a.r * a.r - a.d * a.d / 4)), k = a.sweep ? 1 : -1;
    const cx = (x1 + x2) / 2 - k * h * (y2 - y1) / a.d, cy = (y1 + y2) / 2 + k * h * (x2 - x1) / a.d, t0 = Math.atan2(y1 - cy, x1 - cx);
    let t = Math.atan2(y2 - cy, x2 - cx) - t0;
    if (k > 0 && t < 0) t += 2 * Math.PI;
    if (k < 0 && t > 0) t -= 2 * Math.PI;
    const n = Math.ceil(Math.abs(t) * a.r / step);
    for (let q = 0; q <= n; q++) out.push([cx + a.r * Math.cos(t0 + t * q / n), cy + a.r * Math.sin(t0 + t * q / n)]);
    return out;
}

function figSVG(code) {
    let d = '', solid = '';
    for (const s of figParts(code)) {
        const [x1, y1] = FIG_AT(+s[1]);
        const [x2, y2] = FIG_AT(+s[2]);
        if (s[0] === 'L') d += `M${x1} ${y1}L${x2} ${y2}`;
        else if (s[0] === 'P') solid += `M${x1} ${y1}L${x2} ${y2}L${FIG_AT(+s[3]).join(' ')}Z`;
        else if (s[0] === 'Q') {
            const [x3, y3] = FIG_AT(+s[3]), turn = (x2 - x1) * (y3 - y1) - (y2 - y1) * (x3 - x1) > 0 ? 1 : 0;
            solid += `M${x1} ${y1}L${x2} ${y2}A9 9 0 0 ${turn} ${x3} ${y3}Z`;
        } else {
            const a = figArc(s), r = +a.r.toFixed(2);
            d += `M${x1} ${y1}A${r} ${r} 0 0 ${a.sweep} ${x2} ${y2}`;
        }
    }
    return `<svg class="fig" viewBox="0 0 28 28" role="img" aria-label="figure">${d ? `<path d="${d}"/>` : ''}`
        + `${solid ? `<path class="fig__solid" d="${solid}"/>` : ''}</svg>`;
}

// the eight ways of turning and mirroring a figure, for comparing them
const FIG_N = 12;
const figMove = (size, flip, k) => (x, y) => {
    if (flip) x = size - 1 - x;
    for (let i = 0; i < k; i++) [x, y] = [size - 1 - y, x];
    return size * y + x;
};
const FIG_TURNS = [0, 1].flatMap(flip => [0, 1, 2, 3].map(k => {
    const px = figMove(FIG_N, flip, k);
    return Array.from({ length: FIG_N * FIG_N }, (_, n) => px(n % FIG_N, Math.floor(n / FIG_N)));
}));

// a soft 12 x 12 picture of a figure, for telling how alike two of them look
function figPicture(code) {
    const g = new Float64Array(FIG_N * FIG_N), cell = 28 / FIG_N;
    for (const s of figParts(code)) {
        for (const [x, y] of figPoints(s)) for (let j = 0; j < FIG_N; j++) for (let i = 0; i < FIG_N; i++) {
            const d2 = ((i + .5) * cell - x) ** 2 + ((j + .5) * cell - y) ** 2;
            if (d2 < 60) g[j * FIG_N + i] += Math.exp(-d2 / 9);
        }
    }
    return figNorm(g.map(v => Math.min(v, 2.5)));
}
function figNorm(g) {
    let m = 0, n = 0;
    for (const v of g) m += v / g.length;
    const c = Float64Array.from(g, v => v - m);
    for (const v of c) n += v * v;
    n = Math.sqrt(n) || 1;
    return c.map(v => v / n);
}
function figAlike(a, b) {                                                      // 1 = the same picture
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
}
const figTurned = (pic, t) => { const o = new Float64Array(pic.length); t.forEach((to, from) => o[to] = pic[from]); return o; };

// one figure unlike all of `used` (tags), in whatever orientation makes them most alike: no question may hold a
// figure and its own turned copy, which would make telling them apart a rotation task. With many terms the
// limit gives way a little at a time.
const FIG_MAX_ALIKE = .5;
const FIG_KINDS = [FIGURES.filter(f => /[QP]/.test(f)), FIGURES.filter(f => !/[QP]/.test(f))];     // drawn from equally
const FIG_SEEN = new Map();                                                    // code: its eight pictures, upright first
function figPictures(code) {
    if (!FIG_SEEN.has(code)) { const pic = figPicture(code); FIG_SEEN.set(code, FIG_TURNS.map(t => figTurned(pic, t))); }
    return FIG_SEEN.get(code);
}
function createFigure(used = []) {
    const pics = used.filter(w => w.startsWith('[fig]')).map(w => figPictures(w.slice(5, -6))[0]);
    for (let tries = 1, limit = FIG_MAX_ALIKE; ; tries++) {
        if (tries % 50 === 0) limit += .04;
        const pool = FIG_KINDS[Math.random() < .5 ? 0 : 1], code = pool[Math.floor(Math.random() * pool.length)], turned = figPictures(code);
        if (pics.every(p => turned.every(g => figAlike(g, p) < limit))) return `[fig]${code}[/fig]`;
    }
}
