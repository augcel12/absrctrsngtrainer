const TYPE_TO_OVERRIDES = {
    "distinction"  : [ "overrideDistinctionPremises", "overrideDistinctionTime" ],
    "syllogism"    : [ "overrideSyllogismPremises"  , "overrideSyllogismTime" ],
    "binary"       : [ "overrideBinaryPremises"     , "overrideBinaryTime" ],
    "space-two-d"  : [ "overrideDirectionPremises"  , "overrideDirectionTime" ],
    "space-three-d": [ "overrideDirection3DPremises", "overrideDirection3DTime" ],
    "anchor-space" : [ "overrideAnchorSpacePremises", "overrideAnchorSpaceTime" ],
    "requirement" : [ "overrideRequirementPremises", "overrideRequirementTime" ],
    "contexts" : [ "overrideContextsPremises", "overrideContextsTime" ],
    "balance" : [ "overrideBalancePremises", "overrideBalanceTime" ],
    "ring" : [ "overrideRingPremises", "overrideRingTime" ],
    "hierarchy" : [ "overrideHierarchyPremises", "overrideHierarchyTime" ],
    "difference" : [ "overrideDifferencePremises", "overrideDifferenceTime" ],
    "intervals" : [ "overrideIntervalsPremises", "overrideIntervalsTime" ],
    "perspective" : [ "overridePerspectivePremises", "overridePerspectiveTime" ],
    "fmt-name" : [ "overrideFmtNamePremises", "overrideFmtNameTime" ],
    "fmt-missing" : [ "overrideFmtMissingPremises", "overrideFmtMissingTime" ],
    "fmt-repair" : [ "overrideFmtRepairPremises", "overrideFmtRepairTime" ],
    "grouping"     : [ "overrideGroupingPremises"   , "overrideGroupingTime" ],
    "mapping"      : [ "overrideMappingPremises"    , "overrideMappingTime" ],
};

const progressTracker = document.getElementById("progress-tracker");
const goalNote = document.getElementById("goal-note");

const TYPE_NAMES = {
    "distinction": "Distinction", "syllogism": "Syllogism", "binary": "Binary", "space-two-d": "Space 2D", "space-three-d": "Space 3D",
    "anchor-space": "Anchor space", "requirement": "Requirement", "contexts": "Contexts", "balance": "Balance", "ring": "Ring",
    "hierarchy": "Hierarchy", "difference": "Difference", "intervals": "Intervals", "perspective": "Perspective", "grouping": "Grouping",
    "mapping": "Mapping", "fmt-name": "Name the relation", "fmt-missing": "Missing link", "fmt-repair": "Repair",
};
// the switch that turns each type on
const TYPE_TOGGLES = {
    "distinction": "enableDistinction", "syllogism": "enableSyllogism", "space-two-d": "enableDirection", "space-three-d": "enableDirection3D",
    "anchor-space": "enableAnchorSpace", "requirement": "enableRequirement", "contexts": "enableContexts", "balance": "enableBalance", "ring": "enableRing",
    "hierarchy": "enableHierarchy", "difference": "enableDifference", "intervals": "enableIntervals", "perspective": "enablePerspective",
    "grouping": "enableGrouping", "mapping": "enableMapping",
};

function findAutoProgressionTrailing() {
    return Math.max(5, Math.min(savedata.autoProgressionTrailing || 20, 50));
}

// ---------------------------------------------------------------- the progression
// Each type has its own level (premises and time) at each arity, so every type sits at its own edge
// instead of the easy ones carrying the hard ones on a pooled score.
//
// Going UP still takes a perfect run: N right in a row (20 by default) across the mixed stream,
// every item at its own type's level. One miss anywhere breaks it. When a run completes, every type
// that took part in it and has been right at least RUN_EVIDENCE times in a row at its current level
// goes up a step; the others keep their count and go up on a later run.
// Going DOWN is charged to the type that missed: DEMOTE_MISSES misses among its last DEMOTE_WINDOW
// items at its level step that type down, and only that type.
//
// A type that has never had a level is placed first: three right in a row add a premise, until its first
// miss, and from there the run of 20 is the only way up. Starting everyone at the bottom behind the same
// gate spends the first weeks on items that ask nothing.
//
// A step up is load first: if the time limit is within the budget (seconds per premise), add a
// premise and that premise's time; if not, take time off toward the budget. A step down is time
// first: add time while it stays under 1.5x the budget per premise, then drop a premise.
const RUN_EVIDENCE = 3, DEMOTE_MISSES = 2, DEMOTE_WINDOW = 8, PLACE_RUN = 3;

function levelArity() {
    const a = +savedata.arity || 2;
    return a >= 3 ? Math.min(5, a) : 2;
}
// Four-choice questions keep levels of their own: the same premises ask more of you there.
function levelMode() {
    return savedata.answerStyle === 'choice' ? levelArity() + 'c' : levelArity();
}
function levelKey(type) { return type + '@' + levelMode(); }

// The overrides always hold the levels of the CURRENT arity (the generators read them). When the
// arity dial moves, they are stored under the old arity and the new arity's levels are put back.
// An arity met for the first time starts from the levels you had.
function syncArityLevels() {
    const a = levelMode(), from = savedata.levelsArity;
    if (from === a) return;
    const levels = { ...(savedata.levels || {}) };
    for (const [type, [pKey, tKey]] of Object.entries(TYPE_TO_OVERRIDES)) {
        if (from != null && (savedata[pKey] || savedata[tKey])) levels[type + '@' + from] = { P: savedata[pKey], T: savedata[tKey] };
        const L = levels[type + '@' + a];
        if (L) { savedata[pKey] = L.P; savedata[tKey] = L.T; }
    }
    savedata.levels = levels;
    savedata.levelsArity = a;
}

function runState() {
    const st = appState.run || (appState.run = { streak: 0, inRun: [], own: {}, recent: {} });
    st.own = st.own || {}; st.recent = st.recent || {}; st.inRun = st.inRun || []; st.placing = st.placing || {};
    return st;
}

// is this type still being placed? Decided the first time it is answered, ended by its first miss.
function isPlacing(type) {
    const st = runState(), key = levelKey(type);
    if (st.placing[key] === undefined) {
        const [pKey, tKey] = TYPE_TO_OVERRIDES[type];
        st.placing[key] = !savedata[pKey] && !savedata[tKey] && !(key in st.own) && !((savedata.levels || {})[key]);
    }
    return st.placing[key];
}
function setLevel(type, P, T) {
    const [pKey, tKey] = TYPE_TO_OVERRIDES[type];
    savedata[pKey] = Math.max(2, Math.min(30, P));
    savedata[tKey] = Math.max(5, Math.min(600, Math.round(T)));
    savedata.levels = { ...(savedata.levels || {}), [levelKey(type)]: { P: savedata[pKey], T: savedata[tKey] } };
    savedata.levelsArity = levelMode();
}

function stepLevel(type, dir) {
    const [pKey, tKey] = TYPE_TO_OVERRIDES[type];
    let P = savedata[pKey] || savedata.premises, T = savedata[tKey] || +savedata.timer;
    const b = Math.max(1, +savedata.autoProgressionGoal || 10);
    const drop = savedata.autoProgressionTimeDrop || 5, bump = savedata.autoProgressionTimeBump || 5;
    if (dir > 0) {
        if (T <= b * P) { P += 1; T += b; }
        else T = Math.max(Math.round(b * P), T - drop);
    } else {
        if (T + bump <= 1.5 * b * P || P <= 2) T += bump;
        else P -= 1;
    }
    setLevel(type, P, T);
}

class ProgressStore {
    calculateKey(question) {
        return this.calculateKeyFromCustomType(question, question.type);
    }

    calculateKeyFromCustomType(question, type) {
        let plen = question.premises;
        let countdown = question.countdown;
        let key = `${type}-${plen}-${countdown}`;
        if (question.modifiers && question.modifiers.length !== 0) {
            key += `-${question.modifiers.join('-')}`
        }
        return key;
    }

    convertForDatabase(question) {
        const q = {...question};
        q.timestamp = q.answeredAt;
        // interrogate: the clock stopped when the premises were hidden, so the time is the study time
        q.timeElapsed = (q.hiddenAt || q.answeredAt) - q.startedAt;
        delete q.hiddenAt;
        q.premises = q.plen || getLevelPremises(q);
        q.countdown = q.tlen || q.countdown || savedata.timer;
        q.key = this.calculateKey(q);
        delete q.plen;
        delete q.startedAt;
        delete q.answeredAt;
        delete q.wordCoordMap;
        delete q.bucket;
        delete q.buckets;
        delete q.operations;
        delete q.conclusion;
        delete q.isValid;
        delete q.answerUser;
        delete q.category;
        delete q.subresults;
        delete q.tlen;
        return q;
    }

    async storeCompletedQuestion(question) {
        const q = this.convertForDatabase(question);
        if (savedata.autoProgression) this.levelChange(q);
        await storeProgressData(q);
    }

    levelChange(q) {
        syncArityLevels();
        const st = runState();
        const type = TYPE_TO_OVERRIDES[q.type] ? q.type : null;
        const key = type && levelKey(type);
        const right = q.correctness === 'right';
        let changed = false, steps = 0;
        if (key && isPlacing(type)) {
            const [pKey] = TYPE_TO_OVERRIDES[type], b = Math.max(1, +savedata.autoProgressionGoal || 10);
            const P = savedata[pKey] || savedata.premises;
            if (right) {
                st.own[key] = (st.own[key] || 0) + 1;
                if (st.own[key] >= PLACE_RUN) { setLevel(type, P + 1, Math.max(b * (P + 1), +savedata.timer)); st.own[key] = 0; changed = true; steps = 1; }
            } else {
                st.placing[key] = false;
                st.own[key] = 0;
                if (savedata[pKey]) { setLevel(type, P - 1, Math.max(b * (P - 1), +savedata.timer)); changed = true; }
                else setLevel(type, P, +savedata.timer);
            }
            st.streak = right ? st.streak + 1 : 0;
            if (!right) st.inRun = [];
        } else {
        if (key) st.recent[key] = [...(st.recent[key] || []), right].slice(-DEMOTE_WINDOW);
        if (right) {
            st.streak++;
            if (key) {
                st.own[key] = (st.own[key] || 0) + 1;
                if (!st.inRun.includes(type)) st.inRun.push(type);
            }
            if (st.streak >= findAutoProgressionTrailing()) {
                for (const t of st.inRun) {
                    const k = levelKey(t);
                    if ((st.own[k] || 0) >= RUN_EVIDENCE) {
                        stepLevel(t, 1);
                        steps++;
                        st.own[k] = 0; st.recent[k] = [];
                        changed = true;
                    }
                }
                st.streak = 0; st.inRun = [];
            }
        } else {
            st.streak = 0; st.inRun = [];
            if (key) {
                st.own[key] = 0;
                if (st.recent[key].filter(r => !r).length >= DEMOTE_MISSES) {
                    stepLevel(type, -1);
                    steps--;
                    st.recent[key] = [];
                    changed = true;
                }
            }
        }
        }
        this.lastSteps = steps;
        if (steps) q.steps = steps;
        if (changed) {
            q.didTriggerProgress = true;
            populateSettings();
        }
    }

    async renderCurrentProgress(question) {
        this.renderRun();
        this.renderLevel(question);
        await this.renderGoal();
    }

    // the run toward the next level, as a chain. `after` is how the question just answered went: a miss shows
    // the links it cost before they go, and a run that is complete stays whole until the next question.
    renderRun(after) {
        const on = savedata.autoProgression && timerToggled;
        progressTracker.classList.toggle('visible', !!on);
        if (!on) return;
        const n = findAutoProgressionTrailing();
        const done = after === 'right' && runState().streak === 0;
        const streak = done ? n : Math.min(n, runState().streak);
        if (progressTracker.childElementCount !== 2 * n - 1) {
            progressTracker.replaceChildren(...Array.from({ length: 2 * n - 1 }, (_, i) => {
                const el = document.createElement('span');
                el.className = i % 2 ? 'chain__link' : 'chain__dot';
                return el;
            }));
            progressTracker.classList.toggle('is-long', n > 30);
        }
        const broke = after === 'wrong' || after === 'missed';
        progressTracker.classList.toggle('is-broken', broke);
        [...progressTracker.children].forEach((el, i) => {
            // dot i/2 is on from its answer; the link before it joins at the same moment
            const lit = i < 2 * streak - 1;
            el.classList.toggle('is-was', broke && el.classList.contains('is-on'));
            el.classList.toggle('is-on', lit);
        });
        progressTracker.setAttribute('aria-label', `${streak} of ${n} right in a row`);
        progressTracker.title = `${streak} of ${n} in a row to level up`;
    }

    renderLevel(question) {
        const type = question && TYPE_TO_OVERRIDES[question.type] ? question.type : null;
        if (type && timerToggled && savedata.autoProgression && isPlacing(type)) {
            displayLabelLevel.textContent += ', finding your level';
        }
    }

    async renderGoal() {
        const today = totals(await getTodayRRTProgress());
        goalNote.textContent = savedata.dailyProgressGoal ? `${Math.floor(today.minutes)} of ${savedata.dailyProgressGoal} min today` : `${Math.floor(today.minutes)} min today`;
    }

    // before the first question: what is on, at which level, and how today stands
    async renderStart() {
        const on = Object.entries(TYPE_TOGGLES).filter(([, k]) => savedata[k]);
        document.getElementById('start-levels').innerHTML = on.map(([t]) => {
            const [pKey, tKey] = TYPE_TO_OVERRIDES[t];
            return `<div class="start__row"><span>${TYPE_NAMES[t]}</span><span>${savedata[pKey] || savedata.premises} premises, ${savedata[tKey] || savedata.timer} s</span></div>`;
        }).join('');
        const today = totals(await getTodayRRTProgress());
        const goal = savedata.dailyProgressGoal;
        document.getElementById('start-note').textContent = today.count
            ? `${Math.floor(today.minutes)}${goal ? ` of ${goal}` : ''} min done today${today.steps ? `, ${today.steps} ${today.steps === 1 ? 'level' : 'levels'} up` : ''}`
            : goal ? `${goal} min to do today` : 'Nothing done yet today';
        this.renderRun();
        goalNote.textContent = '';
    }

    async renderStats() {
        const day = totals(await getTodayRRTProgress()), week = totals(await getWeekRRTProgress()), all = totals(await getAllRRTProgress());
        const mins = m => (m >= 120 ? `${(m / 60).toFixed(1)} h` : `${Math.floor(m)} min`);
        const rows = [['', day, week, all], ['Time', ...[day, week, all].map(t => mins(t.minutes))], ['Questions', day.count, week.count, all.count],
            ['Right', ...[day, week, all].map(t => (t.count ? Math.round(100 * t.right / t.count) + '%' : '–'))], ['Levels up', day.steps, week.steps, all.steps]];
        document.getElementById('progress-stats').innerHTML = rows.map((r, i) => (i === 0
            ? ['', 'Today', 'This week', 'All'].map(h => `<span class="stats__head">${h}</span>`)
            : r.map(v => `<span>${v}</span>`)).join('')).join('');
        // the same levels asked with two kinds of term: where they come out equal, the terms have stopped mattering
        const since = (await getAllRRTProgress()).filter(q => q.terms);
        const line = (kind, name) => {
            const list = since.filter(q => q.terms === kind).slice(-200), right = list.filter(q => q.correctness === 'right');
            const secs = right.map(q => q.timeElapsed / 1000).sort((a, b) => a - b);
            return list.length < 20 ? '' : `${name} ${Math.round(100 * right.length / list.length)}% right` + (secs.length ? `, ${Math.round(secs[secs.length >> 1])} s` : '');
        };
        const words = line('words', 'Words'), figures = line('figures', 'Figures');
        document.getElementById('terms-note').textContent = words && figures ? `Last 200 of each: ${words}. ${figures}.` : '';
    }
}

// the reminder lines above some items are not premises
const getLevelPremises = q => (q.premises || []).filter(p => !/^<span class="negation-explainer">/.test(p)).length;
function totals(list) {
    return {
        minutes: list.reduce((a, q) => a + (q.timeElapsed || 0), 0) / 60000,
        count: list.length,
        right: list.filter(q => q.correctness === 'right').length,
        steps: list.reduce((a, q) => a + Math.max(0, q.steps || 0), 0),
    };
}

const PROGRESS_STORE = new ProgressStore();
