// Get rid of all the PWA stuff
if ('serviceWorker' in navigator)
    navigator.serviceWorker.getRegistrations()
        .then(registrations => {
            if (registrations.length) for (let r of registrations) r.unregister();
        });

const trueButton = document.getElementById("true-button");
const falseButton = document.getElementById("false-button");
const timerInput = document.querySelector("#timer-input");
const timerToggle = document.querySelector("#timer-toggle");
const timerBar = document.querySelector(".timer__bar");
const clockEl = document.getElementById("clock");
const pauseButton = document.getElementById("pause-button");
const startScreen = document.getElementById("start-screen");
const pauseScreen = document.getElementById("pause-screen");
const revealButton = document.getElementById("reveal-button");
const verdictEl = document.getElementById("verdict");
const questionNumberEl = document.getElementById("q-number");

let timerToggled = true;
let timerTime = 30;
let timerCount = 30;
let timerInstance;
let timerRunning = false;
let processingAnswer = false;
// nothing runs until Start is pressed, so opening the page never costs an item (or a run)
let started = false;
let paused = false;
let pausedAt = 0;
let questionNumber = 1;

const historyList = document.getElementById("history-list");
const averageCorrectDisplay = document.getElementById("average-correct-display");
const percentCorrectDisplay = document.getElementById("percent-correct-display");

let carouselIndex = 0;
let carouselEnabled = false;
let question;
const carousel = document.querySelector(".carousel");
const carouselDisplayLabelType = carousel.querySelector(".carousel_display_label_type");
const carouselDisplayLabelProgress = carousel.querySelector(".carousel_display_label_progress");
const carouselDisplayText = carousel.querySelector(".carousel_display_text");
const carouselBackButton = carousel.querySelector("#carousel-back");
const carouselNextButton = carousel.querySelector("#carousel-next");

const display = document.querySelector(".display-outer");
const displayLabelType = document.querySelector(".display_label_type");
const displayLabelLevel = document.querySelector(".display_label_level");
const displayText = display.querySelector(".display_text");

const gameArea = document.getElementById('game-area');
const spoilerArea = document.getElementById('spoiler-area');

const confirmationButtons = document.querySelector(".confirmation-buttons");

const keySettingMapInverse = Object.entries(keySettingMap)
    .reduce((a, b) => (a[b[1]] = b[0], a), {});

carouselBackButton.addEventListener("click", carouselBack);
carouselNextButton.addEventListener("click", carouselNext);

function isKeyNullable(key) {
    return key.endsWith("premises") || key.endsWith("time") || key.endsWith("optional");
}

function registerEventHandlers() {
    for (const key in keySettingMap) {
        const value = keySettingMap[key];
        const input = document.querySelector("#" + key);

        // Checkbox handler
        if (input.type === "checkbox") {
            input.addEventListener("input", evt => {
                savedata[value] = !!input.checked;
                refresh();
            });
        }

        // Number handler
        if (input.type === "number") {
            input.addEventListener("input", evt => {

                let num = input?.value;
                if (num === undefined || num === null || num === '')
                    num = null;
                if (input.min && +num < +input.min)
                    num = null;
                if (input.max && +num > +input.max)
                    num = null;

                if (num == null) {
                    if (isKeyNullable(key)) {
                        savedata[value] = null;
                    } else {
                        // Fix infinite loop on mobile when changing # of premises
                        return;
                    }
                } else {
                    savedata[value] = +num;
                }
                refresh();
            });
        }

        if (input.type === "select-one") {
            input.addEventListener("change", evt => {
                savedata[value] = input.value;
                refresh();
            })
        }
    }
}

// The last items are kept for the list in Progress; every timed answer is also in the database that the
// charts read. Keeping them all here filled the browser's storage after a couple of thousand items, and
// from then on nothing was saved, levels included.
const KEPT_QUESTIONS = 200;
function save() {
    if (appState.questions.length > KEPT_QUESTIONS) appState.questions = appState.questions.slice(-KEPT_QUESTIONS);
    for (let keep = appState.questions.length; ; keep = Math.floor(keep / 2)) {
        try {
            PROFILE_STORE.saveProfiles();
            setLocalStorageObj(appStateKey, appState);
            return;
        } catch (e) {
            if (!keep) { console.error('Could not save', e); return; }
            appState.questions = keep > 1 ? appState.questions.slice(-Math.floor(keep / 2)) : [];
        }
    }
}

function appStateStartup() {
    const appStateObj = getLocalStorageObj(appStateKey);
    if (appStateObj) {
        appState.layout = 0;
        Object.assign(appState, appStateObj);
    }
    // the plain layout is light; whoever had the old dark one starts on it once and can switch back
    if (appState.layout !== 2) {
        appState.layout = 2;
        appState.darkMode = false;
    }
    for (const gone of ['backgroundImage', 'gameAreaColor', 'gameAreaLightColor', 'isExperimentalOpen', 'isLegacyOpen', 'fastUi', 'staticButtons']) delete appState[gone];
    if (appState.timerOn === undefined) appState.timerOn = true;
    timerToggle.checked = timerToggled = appState.timerOn;
}

function load() {
    appStateStartup();
    PROFILE_STORE.startup();
    syncArityLevels();

    renderHQL();
    populateSettings();
}

function populateSettings() {
    for (let key in savedata) {
        if (!(key in keySettingMapInverse)) continue;
        let value = savedata[key];
        let id = keySettingMapInverse[key];
        
        const input = document.querySelector("#" + id);
        if (input.type === "checkbox") {
            if (value === true || value === false) {
                input.checked = value;
            }
        }
        else if (input.type === "number") {
            if (!value && isKeyNullable(id)) {
                input.value = '';
            } else if (typeof value === "number") {
                input.value = +value;
            }
        }
        else if (input.type === "text") {
            input.value = value;
        } else if (input.type === "select-one") {
            input.value = value;
        }
    }

    populateAppearanceSettings();

    timerInput.value = savedata.timer;
    timerTime = timerInput.value;
}

function refresh() {
    syncArityLevels();
    save();
    populateSettings();
    init();
}

function carouselInit() {
    carouselIndex = 0;
    renderCarousel();
}

function displayInit() {
    const q = renderJunkEmojis(question);
    const P = q.plen || q.premises.filter(p => !/^<span class="negation-explainer">/.test(p)).length;
    displayLabelType.textContent = (!/^Analogy/.test(q.category) && TYPE_NAMES[q.type]) || q.category.split(":")[0];
    // show the arity the item ACTUALLY has, not the one the dial asked for
    const label = [`${P} premises`];
    if (q.arity > 2) label.push(`arity ${q.arity}`);
    displayLabelLevel.textContent = label.join(' · ');
    questionNumberEl.textContent = questionNumber;
    verdictEl.textContent = '';
    gameArea.classList.remove('right', 'wrong', 'missed');
    displayText.innerHTML = [
        ...q.premises.map(p => `<div class="formatted-premise">${p}</div>`),
        ...((q.operations && q.operations.length > 0) ? ['<div class="transform-header">Then</div>'] : []),
        ...(q.operations ? q.operations.map(o => `<div class="formatted-operation">${o}</div>`) : []),
        `<div class="postamble">${q.format ? FMT_PROMPT_LABEL[q.format] : 'True or false?'}</div>`,
        q.format === 'choice' ? '' : '<div class="formatted-conclusion">'+q.conclusion+'</div>',
    ].join('');
    displayText.classList.toggle('wide-premises', !!savedata.widePremises && question.type !== 'syllogism');
    displayText.classList.toggle('big-question', P > 9);
    gameArea.classList.toggle('is-tall', P > 6);
    document.querySelectorAll('.answer').forEach(b => b.classList.remove('is-picked'));
    renderFormatPanel(question);
    document.body.classList.toggle('dark', !!appState.darkMode);
    document.querySelector('.page').scrollTop = 0;
}

function populateAppearanceSettings() {
    document.getElementById('p-sfx').value = appState.sfx;
    document.getElementById('p-dark-mode').checked = appState.darkMode;
}

function handleSfxChange(event) {
    appState.sfx = event.target.value;
    save();
}

function handleDarkModeChange(event) {
    appState.darkMode = event.target.checked;
    document.body.classList.toggle('dark', appState.darkMode);
    save();
}

function enableConfirmationButtons() { confirmationButtons.hidden = false; }
function disableConfirmationButtons() { confirmationButtons.hidden = true; }

function renderCarousel() {
    if (!savedata.enableCarouselMode || (question && question.format)) {
        display.classList.add("visible");
        carousel.classList.remove("visible");
        enableConfirmationButtons();
        return;
    }
    const q = renderJunkEmojis(question);

    carousel.classList.add("visible");
    display.classList.remove("visible");
    if (carouselIndex == 0) {
        carouselBackButton.disabled = true;
    } else {
        carouselBackButton.disabled = false;
    }
    
    if (carouselIndex < q.premises.length) {
        carouselNextButton.disabled = false;
        disableConfirmationButtons();
        carouselDisplayLabelType.textContent = "Premise";
        carouselDisplayLabelProgress.textContent = (carouselIndex + 1) + "/" + q.premises.length;
        carouselDisplayText.innerHTML = q.premises[carouselIndex];
    } else if (q.operations && carouselIndex < q.operations.length + q.premises.length) {
        carouselNextButton.disabled = false;
        const operationIndex = carouselIndex - q.premises.length;
        disableConfirmationButtons();
        carouselDisplayLabelType.textContent = "Then";
        carouselDisplayLabelProgress.textContent = (operationIndex + 1) + "/" + q.operations.length;
        carouselDisplayText.innerHTML = q.operations[operationIndex];
    } else {
        carouselNextButton.disabled = true;
        enableConfirmationButtons();
        carouselDisplayLabelType.textContent = "True or false?";
        carouselDisplayLabelProgress.textContent = "";
        carouselDisplayText.innerHTML = q.conclusion;
    }
}

function carouselBack() {
    carouselIndex--;
    renderCarousel();
}
  
function carouselNext() {
    carouselIndex++;
    renderCarousel();
}

// ---------------------------------------------------------------- the clock
// One clock. It starts with the question, stops while anything covers the question (pause, a panel, the
// page out of sight) and carries on where it was.
function startCountDown() {
    timerRunning = true;
    if (question) question.startedAt = Date.now();
    timerCount = findStartingTimerCount();
    timerBar.classList.add('is-reset');
    renderTimerBar();
    void timerBar.offsetWidth;
    timerBar.classList.remove('is-reset');
    clearTimeout(timerInstance);
    if (started && !paused) timerInstance = setTimeout(tick, 1000);
}

function stopCountDown() {
    timerRunning = false;
    clearTimeout(timerInstance);
}

function tick() {
    timerCount--;
    renderTimerBar();
    if (timerCount > 0) timerInstance = setTimeout(tick, 1000);
    else timeElapsed();
}

const clockText = t => `${Math.floor(t / 60)}:${String(Math.max(0, Math.round(t % 60))).padStart(2, '0')}`;
function renderTimerBar() {
    document.body.classList.toggle('is-untimed', !timerToggled);
    clockEl.textContent = timerToggled ? clockText(timerCount) : 'No timer';
    timerBar.style.width = (timerToggled ? 100 * timerCount / findStartingTimerCount() : 0) + '%';
}

function pauseApp() {
    if (!started || paused || missExplanationOpen) return;
    paused = true;
    pausedAt = Date.now();
    clearTimeout(timerInstance);
    renderStage();
}

function resumeApp() {
    if (!paused) return;
    paused = false;
    // time spent paused is not time spent on the question
    if (question) {
        question.startedAt += Date.now() - pausedAt;
        if (question.hiddenAt) question.hiddenAt += Date.now() - pausedAt;
    }
    renderStage();
    if (timerRunning) timerInstance = setTimeout(tick, 1000);
}

function startApp() {
    if (started) return;
    started = true;
    renderStage();
    init();
}

// which of the three the page shows: start, paused, or the question
function renderStage() {
    startScreen.hidden = started;
    pauseScreen.hidden = !started || !paused;
    gameArea.hidden = !started || paused;
    pauseButton.hidden = !started;
    clockEl.hidden = !started;
    pauseButton.textContent = paused ? 'Resume' : 'Pause';
    displayLabelType.style.visibility = started ? '' : 'hidden';
    document.body.classList.toggle('is-idle', !started);
}

function findStartingTimerCount() {
    const [_, count] = findStartingTimerState();
    return count;
}

function findStartingTimerState() {
    // one clock: nothing about the item (arity, format) stretches it
    if (question) {
        if (question.countdown) {
            return ['override', Math.max(1, Math.round(question.countdown))];
        } else if (question.timeOffset) {
            return ['override', Math.max(1, Math.round(+timerTime + question.timeOffset))];
        }
    }
    return ['default', Math.max(1, +timerTime)];
}

function generateQuestion() {
    const analogyEnable = [
        savedata.enableDistinction,
        savedata.enableDirection,
        savedata.enableDirection3D,
        savedata.enableAnchorSpace
    ].reduce((a, c) => a + +c, 0) > 0;

    const binaryEnable = [
        savedata.enableDistinction,
        savedata.enableDirection,
        savedata.enableDirection3D,
        savedata.enableSyllogism
    ].reduce((a, c) => a + +c, 0) > 1;

    const generators = [];
    let quota = savedata.premises;
    quota = Math.max(2, quota);
    quota = Math.min(quota, maxStimuliAllowed());

    const banNormalModes = savedata.onlyAnalogy || savedata.onlyBinary || savedata.onlyFormats;
    if (!banNormalModes) {
        if (savedata.enableDistinction)
            generators.push(createDistinctionGenerator(quota));
        if (savedata.enableSyllogism)
            generators.push(createSyllogismGenerator(quota));
        if (savedata.enableDirection)
            generators.push(createDirectionGenerator(quota));
        if (savedata.enableDirection3D)
            generators.push(createDirection3DGenerator(quota));
        if (savedata.enableAnchorSpace)
            generators.push(createAnchorSpaceGenerator(quota));
        if (savedata.enableMapping)
            generators.push(createMappingGenerator(quota));
        if (savedata.enableRequirement)
            generators.push(createRequirementGenerator(quota));
        if (savedata.enableContexts)
            generators.push(createContextsGenerator(quota));
        if (savedata.enableBalance)
            generators.push(createBalanceGenerator(quota));
        if (savedata.enableRing)
            generators.push(createRingGenerator(quota));
        if (savedata.enableHierarchy)
            generators.push(createHierarchyGenerator(quota));
        if (savedata.enableGrouping)
            generators.push(createGroupingGenerator(quota));
        if (savedata.enableDifference)
            generators.push(createDifferenceGenerator(quota));
        if (savedata.enableIntervals)
            generators.push(createIntervalsGenerator(quota));
        if (savedata.enablePerspective)
            generators.push(createPerspectiveGenerator(quota));
    }
    generators.push(...createFormatGenerators(quota));

    if (
     savedata.enableAnalogy
     && !savedata.onlyBinary
     && !savedata.onlyFormats
     && analogyEnable
    ) {
        generators.push(createAnalogyGenerator(quota));
    }

    const binaryQuota = getPremisesFor('overrideBinaryPremises', quota);
    if (
     savedata.enableBinary
     && !savedata.onlyAnalogy
     && !savedata.onlyFormats
     && binaryEnable
    ) {
        if ((savedata.maxNestedBinaryDepth ?? 1) <= 1)
            generators.push(createBinaryGenerator(quota));
        else
            generators.push(createNestedBinaryGenerator(quota));
    }

    if (savedata.enableAnalogy && !analogyEnable) {
        alert('ANALOGY needs at least 1 other question class (SYLLOGISM and BINARY do not count).');
        if (savedata.onlyAnalogy)
            return;
    }

    if (savedata.enableBinary && !binaryEnable) {
        alert('BINARY needs at least 2 other question class (ANALOGY do not count).');
        if (savedata.onlyBinary)
            return;
    }
    if (generators.length === 0)
        return;

    const totalWeight = generators.reduce((sum, item) => sum + item.weight, 0);
    const pickGenerator = () => {
        const randomValue = Math.random() * totalWeight;
        let cumulativeWeight = 0;
        for (let generator of generators) {
            cumulativeWeight += generator.weight;
            if (randomValue < cumulativeWeight) return generator;
        }
        return generators[generators.length - 1];
    };
    // A generator that can't build at this setting hands back nothing; that used to leave the old item
    // on screen with the clock stopped. Draw again, and as a last resort step the premise count down.
    let q = null;
    for (let attempt = 0; attempt < 6 && !q; attempt++) {
        const g = pickGenerator();
        try { q = g.question.create(g.premiseCount); } catch (e) { console.error(e); q = null; }
    }
    for (const g of shuffle(generators.slice())) {
        if (q) break;
        for (let n = g.premiseCount - 1; n >= 2 && !q; n--) {
            try { q = g.question.create(n); } catch (e) { q = null; }
        }
    }
    if (!q) return;

    if (!savedata.removeNegationExplainer && /is-negated/.test(JSON.stringify(q)))
        q.premises.unshift('<span class="negation-explainer">Invert the <span class="is-negated">Red</span> text</span>');

    return q;
}

// The next question is built while the current one is being read, so a slow one never shows as a wait.
// It is thrown away if any setting or level has changed by the time it is needed.
let readyNext = null, readyTimer = null;
const settingsSignature = () => JSON.stringify(savedata);
function prepareNext() {
    clearTimeout(readyTimer);
    if (savedata.enableAnalogy || savedata.enableBinary) return;      // these can raise an alert
    readyTimer = setTimeout(() => {
        try { readyNext = { sig: settingsSignature(), q: generateQuestion() }; } catch (e) { readyNext = null; }
    }, 500);
}
function takeNext() {
    const r = readyNext;
    readyNext = null;
    return r && r.q && r.sig === settingsSignature() ? r.q : generateQuestion();
}

function init() {
    stopCountDown();
    question = takeNext();
    if (!question) {
        // nothing in the current settings can make an item: say so instead of leaving the last item up
        displayLabelType.textContent = '';
        displayLabelLevel.textContent = '';
        displayText.innerHTML = '<div class="formatted-premise"><b>No question fits these settings.</b></div>'
            + '<div class="formatted-premise">Turn on a relation type in Settings.</div>';
        display.classList.add('visible');
        carousel.classList.remove('visible');
        confirmationButtons.hidden = true;
        revealButton.hidden = true;
        renderFormatPanel(null);
        return;
    }
    question.startedAt = Date.now();
    if (paused) pausedAt = Date.now();

    if (timerToggled) startCountDown();
    else renderTimerBar();
    if (!started) PROGRESS_STORE.renderStart();

    displayInit();
    carouselInit();
    renderConclusionSpoiler();
    if (started) {
        PROGRESS_STORE.renderCurrentProgress(question);
        prepareNext();
    }
}

// The question stays covered until asked for, when that setting is on, and the cover goes back for every
// new question. (In Interrogate the questions come after the premises are gone, so there is nothing to cover.)
function renderConclusionSpoiler() {
    const covered = savedata.spoilerConclusion && !savedata.enableCarouselMode && question && question.format !== 'interrogate';
    spoilerArea.classList.toggle('spoiler', !!covered);
    spoilerArea.classList.remove('revealed');
    revealButton.hidden = !covered;
    if (covered) confirmationButtons.hidden = true;
}
function revealQuestion() {
    if (revealButton.hidden) return;
    spoilerArea.classList.add('revealed');
    revealButton.hidden = true;
    confirmationButtons.hidden = false;
}
revealButton.addEventListener('click', revealQuestion);

const DEFAULT_SOUNDS = {
    success: { audio: new Audio('sounds/default/success.mp3'), time: 2000},
    failure: { audio: new Audio('sounds/default/failure.mp3'), time: 1400},
    missed: { audio: new Audio('sounds/default/missed.mp3'), time: 1400},
}

const ZEN_SOUNDS = {
    success: { audio: new Audio('sounds/zen/success.mp3'), time: 2000 },
    failure: { audio: new Audio('sounds/zen/failure.mp3'), time: 1400 },
    missed: { audio: new Audio('sounds/zen/missed.mp3'), time: 1400 },
}

function playSoundFor(sound, duration) {
    sound.currentTime = 0;
    sound.volume = 0.6;
    sound.play();

    setTimeout(() => {
        let fadeOut = setInterval(() => {
            if (sound.volume > 0.10) {
                sound.volume -= 0.10;
            } else {
                clearInterval(fadeOut);
                sound.pause();
                sound.currentTime = 0;
                sound.volume = 0.6;
            }
        }, 100);
    }, duration - 600);
}

function getCurrentSoundPack() {
    if (appState.sfx === 'sfx1') {
        return DEFAULT_SOUNDS;
    } else if (appState.sfx === 'sfx2') {
        return ZEN_SOUNDS;
    }
    return null;
}

function playSound(property) {
    const sounds = getCurrentSoundPack();
    if (sounds) {
        playSoundFor(sounds[property].audio, sounds[property].time);
    }
}

// a short word and a colour on the answer picked, then on
function showVerdict(kind, next) {
    playSound({ right: 'success', wrong: 'failure', missed: 'missed' }[kind]);
    gameArea.classList.remove('right', 'wrong', 'missed');
    gameArea.classList.add(kind);
    verdictEl.textContent = { right: 'Correct', wrong: 'Incorrect', missed: 'Out of time' }[kind];
    setTimeout(() => {
        processingAnswer = false;
        next();
    }, 400);
}

function wowFeedback() {
    const missed = question.correctness !== 'right';
    // Interrogate is the exception among formats: what you missed is the arrangement itself, so the
    // drawn explanation is the whole value of getting it wrong.
    const explain = missed && savedata.explainOnMiss
        && (!question.format || question.format === 'interrogate' || question.format === 'choice');
    // renderJunkEmojis: the explanation must show the same shapes the item did, not the raw tags
    const next = explain ? () => { xpPrepare(question); showMissExplanation(renderJunkEmojis(question)); } : init;
    showVerdict(question.correctness, missed ? next : init);
}

// After a miss: the answer, the premises that settle it (stated plainly) and the hidden arrangement,
// before the next item. Continue with Space / Enter / J / K or the button.
let missExplanationOpen = false;
function showMissExplanation(q) {
    stopCountDown();
    missExplanationOpen = true;
    const box = document.createElement('div');
    box.className = 'miss-explanation';
    box.innerHTML = `<div class="miss-explanation__inner"><div class="miss-explanation__scroll">${createMissExplanationHTML(q)}</div><button class="miss-explanation__continue btn btn--main">Continue</button></div>`;
    document.body.appendChild(box);
    box.querySelector('button').addEventListener('click', closeMissExplanation);
}
function closeMissExplanation() {
    if (!missExplanationOpen) return;
    missExplanationOpen = false;
    document.querySelectorAll('.miss-explanation').forEach(el => el.remove());
    init();
}

function storeQuestionAndSave() {
    clearTimeout(timerInstance);
    questionNumber++;
    appState.answered = (appState.answered || 0) + 1;
    appState.questions.push(question);
    if (timerToggle.checked) {
        PROGRESS_STORE.storeCompletedQuestion(question)
    }
    save();
}

const canAnswer = () => started && !paused && !processingAnswer && !missExplanationOpen && !!question;

function checkIfTrue() {
    trueButton.blur();
    if (!canAnswer() || question.format || confirmationButtons.hidden) return;
    processingAnswer = true;
    trueButton.classList.add('is-picked');
    question.answerUser = true;
    if (question.isValid) {
        appState.score++;
        question.correctness = 'right';
    } else {
        appState.score--;
        question.correctness = 'wrong';
    }
    question.answeredAt = new Date().getTime();
    storeQuestionAndSave();
    renderHQL(true);
    wowFeedback();
}

function checkIfFalse() {
    falseButton.blur();
    if (!canAnswer() || question.format || confirmationButtons.hidden) return;
    processingAnswer = true;
    falseButton.classList.add('is-picked');
    question.answerUser = false;
    if (!question.isValid) {
        appState.score++;
        question.correctness = 'right';
    } else {
        appState.score--;
        question.correctness = 'wrong';
    }
    question.answeredAt = new Date().getTime();
    storeQuestionAndSave();
    renderHQL(true);
    wowFeedback();
}

// Generative formats report here instead of through the TRUE/FALSE buttons.
function submitFormatAnswer(correct, userText, credit, picks) {
    if (processingAnswer) {
        return;
    }
    processingAnswer = true;
    question.answerUser = userText;
    // interrogate: the share of its questions answered right (the level counts this, not all-or-nothing)
    if (typeof credit === 'number') question.credit = credit;
    if (Array.isArray(picks)) question.queryPicks = picks;
    if (correct) {
        appState.score++;
        question.correctness = 'right';
    } else {
        appState.score--;
        question.correctness = 'wrong';
    }
    question.answeredAt = new Date().getTime();
    storeQuestionAndSave();
    renderHQL(true);
    wowFeedback();
}

function timeElapsed() {
    if (processingAnswer) {
        return;
    }
    processingAnswer = true;
    appState.score--;
    question.correctness = 'missed';
    question.answerUser = undefined;
    question.answeredAt = new Date().getTime();
    storeQuestionAndSave();
    renderHQL(true);
    wowFeedback();
}

function resetApp() {
    const confirmed = confirm("Reset levels, history and settings? This can't be undone.");
    if (confirmed) {
        localStorage.removeItem(oldSettingsKey);
        localStorage.removeItem(profilesKey);
        localStorage.removeItem(selectedProfileKey);
        localStorage.removeItem(appStateKey);
        document.getElementById("reset-app").innerText = 'Resetting...';
        deleteDatabase("SyllDB").then(() => {
            window.location.reload();
        });
    }
}

function clearHistory() {
    const confirmed = confirm("Clear the list of recent questions? Levels and charts stay.");
    if (confirmed) {
        appState.questions = [];
        appState.score = 0;
        save();
        renderHQL();
    }
}

const SHOWN_HISTORY = 50;
function renderHQL(didAddSingleQuestion=false) {
    if (didAddSingleQuestion) {
        historyList.prepend(createHQLI(appState.questions[appState.questions.length - 1]));
        while (historyList.children.length > SHOWN_HISTORY) historyList.lastElementChild.remove();
    } else {
        historyList.replaceChildren(...appState.questions.slice(-SHOWN_HISTORY).reverse().map(createHQLI));
    }
    updateAverage(appState.questions);
}

function updateAverage(list) {
    const done = list.filter(q => q.answeredAt && q.startedAt), right = done.filter(q => q.correctness === 'right');
    const secs = q => (q.answeredAt - q.startedAt) / 1000;
    percentCorrectDisplay.textContent = done.length ? `${right.length} of the last ${done.length} right.` : 'Nothing here yet.';
    averageCorrectDisplay.textContent = right.length ? ` ${(right.reduce((a, q) => a + secs(q), 0) / right.length).toFixed(1)} s on average when right.` : '';
}

// one line per item; opening it shows the item, what was answered and the explanation
function createHQLI(question) {
    const el = document.createElement('details');
    const kind = question.correctness || 'missed';
    el.className = `hqli hqli--${kind}`;
    const secs = question.startedAt && question.answeredAt ? Math.round((question.answeredAt - question.startedAt) / 1000) + ' s' : '';
    el.innerHTML = `<summary><span class="hqli__mark">${{ right: 'Correct', wrong: 'Incorrect', missed: 'Out of time' }[kind]}</span>`
        + `<span>${String(question.category || '').replace('Space Two D', 'Space 2D').replace('Space Three D', 'Space 3D')}, ${question.plen || getLevelPremises(question)} premises</span><span class="hqli__time">${secs}</span></summary>`;
    // filled in when it is opened: most never are
    el.addEventListener('toggle', () => {
        if (!el.open || el.querySelector('.hqli__body')) return;
        const q = renderJunkEmojis(question);
        const word = v => (v === true ? 'True' : v === false ? 'False' : v);
        const asked = q.format === 'choice'
            ? q.choices.map((c, i) => `<div>${i === q.answerIndex ? '<b>' : ''}${'ABCD'[i]}${i === q.answerIndex ? '</b>' : ''}. ${c}</div>`).join('')
            : q.conclusion;
        const answer = q.format === 'choice' ? 'ABCD'[q.answerIndex] : word(q.isValid);
        const body = document.createElement('div');
        body.className = 'hqli__body';
        body.innerHTML = (q.premises || []).map(p => `<div class="hqli-premise">${p}</div>`).join('')
            + (q.operations || []).map(o => `<div class="hqli-operation">${o}</div>`).join('')
            + `<div class="hqli-conclusion">${asked}</div>`
            + `<div class="hqli__said">Answer: ${answer}${kind === 'wrong' ? `. You said ${word(q.answerUser)}` : ''}</div>`
            + `<div class="btns">${createExplanationButton(q)}<button class="btn delete" type="button">Remove</button></div>`;
        el.append(body);
        body.querySelector('.delete').addEventListener('click', () => {
            const i = appState.questions.indexOf(question);
            if (i >= 0) appState.questions.splice(i, 1);
            save();
            el.remove();
            updateAverage(appState.questions);
        });
        body.querySelector('.explanation-button')?.addEventListener('click', () => showExplanationModal(question));
    });
    return el;
}

// Events
timerInput.addEventListener("input", evt => {
    if (!(+evt.target.value >= 1)) return;
    timerTime = evt.target.value;
    savedata.timer = evt.target.value;
    save();
    init();
});

timerToggle.addEventListener("click", () => {
    timerToggled = appState.timerOn = timerToggle.checked;
    save();
    stopCountDown();
    init();
});

document.getElementById('start-button').addEventListener('click', startApp);
document.getElementById('resume-button').addEventListener('click', resumeApp);
pauseButton.addEventListener('click', () => { pauseButton.blur(); paused ? resumeApp() : pauseApp(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseApp(); });

function handleKeyPress(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const tagName = event.target.tagName.toLowerCase();
    if (event.code === 'Escape' && typeof closePanels === 'function' && closePanels()) return;
    if (["input", "textarea", "select", "summary"].includes(tagName) || event.target.isContentEditable) return;
    if (tagName === 'button' && ["Space", "Enter"].includes(event.code)) return;
    if (missExplanationOpen) {
        if (["Space", "Enter", "KeyJ", "KeyK", "Digit1", "Digit2", "ArrowLeft", "ArrowRight", "Escape"].includes(event.code)) {
            event.preventDefault();
            closeMissExplanation();
        }
        return;
    }
    if (event.code === 'KeyH') return togglePanel('panel-progress');
    if (event.code === 'KeyS') return togglePanel('panel-settings');
    if (panelOpen()) return;
    if (["Space", "Enter"].includes(event.code)) {
        event.preventDefault();
        if (!started) startApp();
        else if (paused) resumeApp();
        else if (!revealButton.hidden) revealQuestion();
        else if (event.code === 'Space') pauseApp();
        return;
    }
    if (!canAnswer()) return;
    if (question.format === 'choice') {
        const i = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(event.code), j = ["KeyA", "KeyB", "KeyC", "KeyD"].indexOf(event.code);
        if (revealButton.hidden && Math.max(i, j) >= 0) pickChoice(Math.max(i, j));
        return;
    }
    switch (event.code) {
        case "KeyA":
            if (savedata.enableCarouselMode) carouselBackButton.click();
            break;
        case "KeyD":
            if (savedata.enableCarouselMode) carouselNextButton.click();
            break;
        case "KeyJ":
        case "Digit1":
        case "ArrowLeft":
            checkIfTrue();
            break;
        case "KeyK":
        case "Digit2":
        case "ArrowRight":
            checkIfFalse();
            break;
    }
}

document.addEventListener("keydown", handleKeyPress);

registerEventHandlers();
load();
renderStage();
init();
