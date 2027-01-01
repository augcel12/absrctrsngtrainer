function createNonsenseWord() {
    const vowels = ['A', 'E', 'I', 'O', 'U'], consonants = ['B', 'C', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'X', 'Y', 'Z'];
    for (string = ''; string.length < savedata.nonsenseWordLength;) {
        if ((string.length + 1) % 2) 
            string += consonants[Math.floor(Math.random() * 21)];
        else 
            string += vowels[Math.floor(Math.random() * 5)];

        if (string.length == savedata.nonsenseWordLength) {
            if (bannedWords.some(d => string.includes(d))) {
                string = '';
            } else {
                return string;
            }
        }
    }
}

function createGarbageWord() {
    const consonants = ['B', 'C', 'D', 'F', 'G', 'H', 'J', 'K', 'L', 'M', 'N', 'P', 'Q', 'R', 'S', 'T', 'V', 'W', 'X', 'Z'];
    let string = '';
    while (string.length < savedata.garbageWordLength) {
        const c = consonants[Math.floor(Math.random() * consonants.length)]
        if (string.length > 0 && string.endsWith(c)) {
            continue;
        }
        string += c;
    }
    return string;
}

let currentJunkEmojiSequence = [0, 3, 6, 9, 1, 4, 7, 2, 5, 8];
let currentJunkEmojiSequenceId = 0;
function createJunkEmoji() {
    const splitSize = Math.floor(JUNK_EMOJI_COUNT / currentJunkEmojiSequence.length);
    const numSplits = JUNK_EMOJI_COUNT / splitSize;
    let offset = currentJunkEmojiSequence[currentJunkEmojiSequenceId] * splitSize;
    const choice = Math.floor(Math.random() * JUNK_EMOJI_COUNT / numSplits);
    const id = offset + choice;
    currentJunkEmojiSequenceId++;
    if (currentJunkEmojiSequenceId >= currentJunkEmojiSequence.length) {
        currentJunkEmojiSequenceId = 0;
    }
    return `[junk]${id}[/junk]`;
}

function createVisualNoiseTag() {
    const id = Math.floor(Math.random() * 999999);
    const splits = savedata.visualNoiseSplits;
    return `[vnoise]${id},${splits}[/vnoise]`;
}

function maxStimuliAllowed() {
    const stimuliConfigs = createStimuliConfigs();
    return stimuliConfigs.reduce((a, b) => Math.min(a, b.limit), 999) - 1;
}

function createStimuliConfigs() {
    const stimuliConfigs = [];
    if (savedata.useMeaningfulWords && savedata.meaningfulWordNouns) {
        stimuliConfigs.push({
            limit: meaningfulWords.nouns.length,
            generate: () => pickRandomItems(meaningfulWords.nouns, 1).picked[0],
            kind: 'nouns',
        });
    };
    if (savedata.useMeaningfulWords && savedata.meaningfulWordAdjectives) {
        stimuliConfigs.push({
            limit: meaningfulWords.adjectives.length,
            generate: () => pickRandomItems(meaningfulWords.adjectives, 1).picked[0],
            kind: 'adjectives',
        });
    };
    if (savedata.useEmoji) {
        stimuliConfigs.push({
            limit: emoji.length,
            generate: () => pickRandomItems(emoji, 1).picked[0],
            kind: 'emoji',
        });
    };
    if (savedata.useJunkEmoji) {
        stimuliConfigs.push({
            limit: JUNK_EMOJI_COUNT,
            generate: () => createJunkEmoji(),
            kind: 'shapes',
        });
    };
    if (savedata.useVisualNoise) {
        stimuliConfigs.push({
            limit: 1000,
            generate: () => createVisualNoiseTag(),
            kind: 'noise',
        });
    };
    if (savedata.useGarbageWords) {
        stimuliConfigs.push({
            limit: 19 ** (savedata.garbageWordLength),
            generate: createGarbageWord,
            kind: 'consonants',
            near: lookAlike,
        });
    };
    if (savedata.useFigures) {
        stimuliConfigs.push({ kind: 'figures', limit: FIGURES.length, generate: createFigure });
    }
    if (savedata.useNonsenseWords || stimuliConfigs.length === 0) {
        let limit;
        if (savedata.nonsenseWordLength % 2)
            limit = (20 ** (Math.floor(savedata.nonsenseWordLength / 2) + 1)) * (5 ** Math.floor(savedata.nonsenseWordLength / 2));
        else 
            limit = (20 ** (savedata.nonsenseWordLength / 2)) * (5 ** (savedata.nonsenseWordLength / 2));
        stimuliConfigs.push({ kind: 'words', limit, generate: createNonsenseWord, near: lookAlike });
    };
    return stimuliConfigs;
}

// Words that differ in one letter, or only in the order of their letters, are easy to misread for each other. A
// miss should come from the reasoning, not the reading, so no question holds two of them.
function lookAlike(a, b) {
    if (a.length < 3 || a.length !== b.length) return a === b;
    const same = [...a].filter((c, i) => c === b[i]).length;
    return same >= a.length - 1 || [...a].sort().join('') === [...b].sort().join('');
}

// Every question mixes the kinds of term that are switched on, in equal shares.
let termTurns = [], termsUsed = [];
function newTerms() {
    termTurns = [];
    termsUsed = [];
}

function createStimuli(numberOfStimuli) {
    const configs = createStimuliConfigs();
    const isWord = w => /^[A-Z]+$/.test(w);
    const made = [];
    while (made.length < numberOfStimuli) {
        // the kinds take turns; what is left of a round carries on if the same question asks for more terms
        termTurns = termTurns.filter(k => configs.some(c => c.kind === k));
        if (!termTurns.length) termTurns = shuffle(configs.map(c => c.kind));
        const config = configs.find(c => c.kind === termTurns[0]), used = [...termsUsed, ...made];
        const clash = (w, strict) => used.some(u => u === w || (strict && config.near && isWord(u) && config.near(u, w)));
        let next = config.generate(used);
        for (let tries = 0; tries < 400 && clash(next, tries < 300); tries++) next = config.generate(used);
        termTurns.shift();
        made.push(next);
    }
    termsUsed = [...termsUsed, ...made].slice(-24);
    return shuffle(made);
}
