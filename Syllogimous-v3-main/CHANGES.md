# Changes in this fork

Four question classes added, each built the same way as Distinction (a branching tree of
premises, answer read off the model the tree defines). Toggle them in Settings, below Space 3D.

- **Influence**: "A varies directly / inversely with B". Asks: if A increases or decreases, what does D do?
- **Requirement**: "A requires B" (A can only work if B works). Asks: if X fails, must Y fail? If X works, must Y work?
- **Contexts**: "Under X: A is same as B" / "Under Y: A is opposite of B". Unmarked premises hold in both
  contexts. The asked pair always depends on a context-specific premise, so the answer differs between contexts.
- **Balance**: "1 A balances 3 B" (A weighs 3 times B). Asks: do p A balance q D?

Files touched: `js/generators/extra-relations.js` (new), `js/constants.js`, `js/index.js`,
`js/progress.js`, `index.html`.

`tests/check-extra-relations.js` generates items with the real app code, parses the rendered
premises back into relations, and brute-forces every answer independently. Run it after any change.

## Generative answer formats

Five answer formats that replace TRUE/FALSE with an answer you have to produce. Toggle them in
Settings below the relation types. They use whichever relation types are enabled above them
(Distinction, Linear, Space 2D/3D, Influence, Requirement, Contexts, Balance; not yet Syllogism,
Binary, Analogy, 4D or Anchor). "Only answer formats" turns the TRUE/FALSE items off.

- **Judge**: necessary / possible / impossible. Each answer is equally likely.
- **Name the relation**: pick the relation between two terms, or "can't tell".
- **Build**: tap together a premise that would make the target true.
- **Missing link**: a premise was removed; build one that makes every listed fact true.
- **Repair**: the premises contradict; rewrite one premise so they fit together.

(Judge and Build were cut later. Missing link and Repair are answered by tapping two terms in order and
picking the relation — a 3×3 direction pad for Space — rather than typing it.)

Any answer that works is accepted, not just the one the generator removed. In Space items,
premises are one-step moves and questions/facts are directions, as in the rest of Syllogimous.

Files: `js/generators/formats.js` (engine and items), `js/format-ui.js` (answer panel), plus small
hooks in `js/index.js`, `js/constants.js`, `js/progress.js`, `index.html`, `css/styles.css`.

`tests/check-formats.js` compares the answer engine with a brute force that enumerates every model
on thousands of random premise sets, then checks generated items (keys, that a working answer
exists and is accepted, that the target isn't already forced, and that rendered premises read back
exactly). Run it after any change.

## Symbol relations, five-term premises, robustness (Nov 2026)

**Symbol relations drawn as pictures** (`js/generators/notation.js`). The setting used to swap each
relation phrase for an arbitrary shape (● for "is left of", ★ for "is over", arrows for "Exactly 2
of"), with no key. Now each relation is drawn as a small picture of itself, under one rule: the filled
dot is the term written before the sign, the hollow dot(s) the term(s) after it. ●○ is "left of", ○●○
"between", a 3×3 compass with the filled dot where A is for directions (side and time tracks for 3D
and space-time), half-filled discs for same/opposite, ⇈ ⇅ for influence, Euler circles for
syllogisms; logic for the rest (⇔ exactly when, ⇒ requires, ∨, ∧, ¬, a circled number for "exactly N
of"). Red still means invert, a slash means not. The key is under the setting, and after a miss each
premise is shown in signs with its words underneath. It is a display-time rewrite of the generated
HTML, so it cannot change what an item means; anything it doesn't recognise keeps its words.
Interrogate questions and the answer panels (relation chips, direction pad) use the signs too.

**Arity 5 is real** for Linear, Space 2D/3D/space-time/anchor, Distinction, Influence, Contexts and
Ring, which used to step down to 4 (and took 1–6 s per item trying): "Exactly one of A, B and C is
between D and E", "Exactly 2 of B, C, D and E are left of A", "Among A … E, A is at one end", the same
per axis in space, "Exactly 2 of B, C, D and E are same as A", "Exactly one of A, B and C lies on the
clockwise way from D round to E". At arity 5 the other premises mix two-, three- and four-term ones.
Analogy and Mapping stop at 4 and say so on the item.

**Fixed**
- Ring at the classic setting failed to build at 2 premises and at 6+ (and at arity 3 from 9), which
  left the previous item on screen with the clock stopped. It now has 4+ seats, up to 7, and a second
  two-term fact ("is not the next one clockwise after").
- Any generator that can't build now draws again instead of stalling; settings that allow no item say so.
- Answer formats froze the tab past ~9 premises: their explanation enumerated every order of 10+ terms.
  It now reads the arrangement straight off the premise graph; the arity engines are only used for
  k-ary premises, on at most 8 terms (6 for space).
- Missing link at arity 5 with two premises built a five-term fact out of four words and broke the panel.
- Balance could never reach arity 3+ at 7+ premises (six independent weighings on seven weights).
- Space-time could word a same-place relation "SED was  of NAT"; it now says "was at the same place as".
- Interrogate gives partial credit to the level: two of three right counts two thirds (only a clean
  sweep counts as right in the history and score). The explanation marks each question.
- The arity help still said the dial scales the time; it doesn't.

`tests/browser/` holds the checks used for this pass (see its README).

## Three new relation types, step-by-step explanations, symbol mode removed (Nov 2026)

**Symbol relations are gone.** The setting, `notation.js`, its key and its styles are removed; premises
are words again everywhere.

**Three relation types**, each built on the arity engines, so each runs at every arity (2 to 5) and works
with Interrogate and recall probes. Settings → Relation types, now grouped as *Order and space*,
*Quantity* and *Logic and structure*.
- **Difference** (`js/generators/difference.js`): amounts related by how much. "A is 3 more than B";
  3: "A and B together are 4 more than C", "A is halfway between B and C"; 4: "A is as much more than B as C
  is more than D", sums against sums; 5: three against two. Exact linear algebra (an equation per premise,
  entailment = lying in their span). The additive partner of Balance, which multiplies.
- **Intervals** (`js/generators/intervals.js`): stretches of time with a start and an end. "A is wholly
  before B", "A overlaps the start / end of B", "A lies within B", "A covers all of B", plus endpoint facts
  ("A starts before B starts", "A and B overlap"); 3: "A comes between B and C", "A overlaps B or C", "A, B
  and C are never all going at once"; 4: "exactly when", counts; 5: counts over four, "exactly one of A, B
  and C comes between D and E". Every endpoint order is enumerated (up to five spans).
- **Perspective** (`js/generators/perspective.js`): every term faces its own way, and positions are given
  from the named term's point of view: "B is ahead and to the left of A", "A faces a quarter turn right of
  B"; 3: "From A: B and C are on the same side", "From A: B is further left than C"; 4: "From A: B is between
  C and D, left to right", counts; 5: "From A: exactly 2 of B, C, D and E are on the left". The engine runs
  one Space problem per way of turning the terms (the first fixed). Turn-only questions (pure quarter-turn
  arithmetic) are never asked. Negation mirrors left and right.

**Gaps filled in existing types**: Ring has "A sits directly across from B" (even rings); Hierarchy has "A is
directly over B".

**Explanations now show how the answer follows** (`js/generators/derive.js`). For every item built on the
arity engines the explanation is a short proof: from the premises that settle the conclusion, each step
adds a simple fact that follows from at most two things already known (three when a count needs its cases
closed), until the conclusion follows; only the steps the last one leans on are kept. Every step is checked
by the engine. When no short proof turns up in 350 ms the premises that settle it are listed instead.
Classic two-term items show the chain of premises linking the two terms, in order.

The drawings are labelled: orders say which end is which (left/right, top/bottom, least/most,
earliest/latest, outermost/innermost); space grids carry the compass, 3D is drawn as flat layers
(highest to lowest), space-time as moments; Ring is drawn as a circle with the clockwise arrow; Difference
as a number line; Intervals as bars on a timeline; Perspective as a grid with each term's facing arrow.
Engine-built arrangements are labelled "one arrangement that fits". The window scrolls, and the history's
Explanation button now opens the same window on click (it used to be a hover pop-up that cut long ones off).

**Settings** are grouped under section headings (Difficulty, Item modes, Progression, Stimuli, Premises,
Relation types, Answer formats, Appearance) and set in one typeface.

**Fixed**: removing the symbol hook had left `renderJunkEmojis` passing an undefined variable to Binary
sub-items.

Checks: `tests/browser/families.js` (new; wording read back and answers re-derived independently for the
three new types — exact rational elimination, every endpoint order, every arrangement), `wording.js` now
also reads Hierarchy and the new Ring wording (6.5 million checks, 0 wrong), `e2e.js`, `sweep.js`,
`play.js`, `check-formats.js`, `check-extra-relations.js`.


## Pictures and Possible arrangements (Nov 19 2026)

- **Pictures** (Item modes): every premise and the conclusion are drawn as the arrangements they allow,
  with the terms placed in them — rows along the relation's own line (left–right, top–bottom, rising
  steps for more, a time arrow, boxes inside boxes for contains, W–E / N–S / ▲▼ for compass lines), a
  dashed box for "any order", a number on it for "exactly that many here", panels side by side for "any
  one of these", a crossed panel for "can't be", a 3×3 grid for directions, two halves for same /
  opposite, two dotted arrows for "the same way". Covers Linear (all five wordings), Space 2D/3D/space-
  time, Distinction and Influence at every arity; with it on, arity 2 is built by the arity engine too
  so it can be drawn. Families without pictures keep their words.
- **Possible arrangements** (Item modes): study, hide the premises, then judge drawn arrangements of
  every term as possible or impossible. Every impossible one breaks exactly one premise. Linear, Space,
  Distinction, Influence, Ring, Hierarchy.
- `tests/browser/pictures.js`: every picture read back as a rule and compared with its fact's truth
  function on every enumerated arrangement (53k facts, 258M checks, 0 wrong); Possible-arrangements
  answers re-read from the drawn arrangement and re-checked against the premises (792 queries, 0 wrong,
  every impossible one breaks exactly one premise).

## Minimal Mode for everything (Nov 19 2026)

Minimal Mode used to cover only two-term premises. `js/generators/minimal.js` now rewrites every
premise, conclusion and Interrogate query into signs at display time: every arity form (between ∈,
at one end ∉, counts ②{…}, ⇔, ∨, ∧), every type (Space, Distinction, Influence, Requirement, Balance,
Contexts, Ring, Hierarchy, Difference as equations, Intervals, Perspective, Syllogism as set
notation). Red still means inverted. The key is in the Minimal Mode tooltip. `tests/browser/minimal.js`
rewrites 10,590 premises across every type at arity 2–5 and counts what is left in words (0).

## Removed: anything that could weaken the core training (Nov 24 2026)

- **Pictures** — a drawn arrangement hands you the model you are supposed to build from the premises.
- **Possible arrangements** — each impossible arrangement broke exactly one premise, so it could be
  answered by checking premises one at a time, without ever integrating them.
- **Minimal Mode** (the stock two-term version and the extension to everything) — signs cut the
  decoding cost while the progression stayed tuned to word items, so the level could climb while
  the real load fell.
- **Recall probes** — knowing an earlier item may be asked about splits attention between holding
  old arrangements and building the current one.
- **Retry missed items** (was on by default) — a returning true/false item can be answered by
  recognising it and flipping your last answer. A miss now goes straight to the explanation.
- **Time multipliers** — Interrogate stretched the clock by its number of questions (×2 at 3) and
  Mapping doubled it. Interrogate only rides arity-engine items, so raising arity to 3 made the clock
  jump. Now every item gets the same clock. Interrogate's clock covers the study and freezes when
  the premises are hidden; answering is untimed, and the progression records the study time. Its
  separate time override is gone (it uses its type's clock, which the progression moves).

## Auto progression rebuilt: per-type levels, perfect runs kept (Nov 24 2026)

The old default moved every type together on one pooled 20-item score, so easy types carried hard ones
(in a simulation, the hardest of five types was really solved 13% of the time, the easiest 92%), and a
premise was only added once the whole item fit near a flat 10 s goal, which capped load by speed.

- **Each type has its own level** (premises and time) **at each arity**. Moving the arity dial stores the
  levels under the old arity and brings back the new arity's; an arity met for the first time starts from
  the levels you had.
- **Up takes a perfect run**: 20 right in a row (setting) across the mixed stream, each item at its own
  type's level; one miss anywhere breaks it. When a run completes, every type in it that was right 3+ times
  in a row at its level goes up; the rest keep their count for a later run.
- **Down is charged to the type that missed**: 2 misses in its last 8 items step that type down, only it.
- **Load first**: up adds a premise (and its time) once the time limit is within the budget per premise
  (setting, 10 s); until then it takes time off. Down adds time while it stays under 1.5× the budget per
  premise, then drops a premise.
- Removed: success/failure %, grouping and timer-mode settings. The bar under the item shows the run.
- In simulation every type settles at the same accuracy (~87% observed, ~74% really solved), stricter
  than the old 20/20 rule on a single type (~84% observed, ~68% solved).

`tests/browser/progression.js` drives the rule directly.

## Duplicate frames removed (Nov 24 2026)

A frame stays only if it trains an operation no other frame does. Removed as duplicates:
- **Linear** — one-dimensional order, a strict subset of Space 2D; its comparison / temporal / contains
  wordings were the same structure in other words. (Its wording dropdown and weights are gone too.)
- **Influence** — the same same/opposite composition as Distinction.
- **Space-time** — Space 3D plus one more axis; 3D stays as the load step.

Their toggles, settings and progression levels are gone and nothing generates them any more (Analogy,
Binary and the answer formats draw only from the types that remain). The engines they shared with other
types are kept. Defaults: Distinction and Space 2D on.

## Spoiler Conclusion: click to reveal, reset per question (Dec 21 2026)

The stock setting revealed the conclusion on hover anywhere over the game area, so a stray mouse
move gave it away and it re-hid when the pointer left. Now the cover is clicked to lift (it reads
"reveal" and takes a pointer cursor), it stays lifted for that item only, and `renderConclusionSpoiler()`
puts it back for every new question. Hover does nothing. Clicking elsewhere in the game area does
nothing — only the conclusion itself, which is where the cover is drawn.

## Checked against two SMART trials; plain layout (Dec 31 2026)

Read Cummins et al. 2026 (JCBS 42, 101032) and McLoughlin et al. 2022 (J Behav Educ 31, 298-325) for what the
original program does and where it falls down, then tested this page for the same things.

**Answers that could be guessed.** SMART only ever asks yes / no. Here the wording of a conclusion often gave its
answer away, because the best candidate was picked *after* deciding whether the item should be true. Guessing from
the wording alone was right up to 97% of the time (Hierarchy, Intervals and Perspective worst; Space 2D at two-term
premises 64% at 8 premises, "plain direction means false"). Now a wording is only used when the same premises could
make it true or false, and it is chosen first (`arBuild`); Space draws how many axes a false direction names from
another item; syllogisms fail by one change to a valid form; Interrogate picks the wording before the answer. All
types now sit at about 50%.
- Distinction, Contexts: counting the "opposite"s on the page answered 65-89%. From four premises (Contexts: five) at
  least one premise hangs off the path, so which ones count has to be traced. Now about 50%.
- Requirement: the two premises naming the asked terms answered 93%. False items now mostly break in the middle: 57-60%.
- Perspective at three premises and arity 2 was always false. Fixed.

**Four choices** (`choice.js`, Settings, Questions, Answer; off for existing profiles). Four statements about
different terms, worded alike, one of which must be true. One chain is no longer enough and a guess is right 1 in 4.
Every type; falls back to true / false where four can't be built. Levels are kept separately from true / false.

**Grouping** (`grouping.js`). SMART's tests include "different", which nothing here covered: Distinction has two
sides, so its opposites always combine. With three groups "different" does not combine; elimination does the work.

**Levels.** A type that has never had a level climbs every 3 right until its first miss, then the run of 20 is the
only way up, as before. Anyone who already has levels is unaffected. Levels gained are counted in Progress.

**Nothing lost.** The history was kept whole in localStorage; once that filled, saving failed, levels included. The
last 200 items are kept there now (every timed answer is still in the database), and a full store gives up history
before levels. The timer was off on every load, and untimed answers are not recorded, so it now stays as you left it.
Export and import in Settings.

**Layout.** Start and Pause; the clock stops when a panel is open or the page is out of sight, and nothing runs
until Start. Settings are one list with the rarely used ones folded. Gone: background picture, colour box,
full-screen feedback, "Fast UI", the decorative fonts and images. Dark is a switch. `css/app.css` replaces styles /
minimal / codec / arity.css; `panels.js`, `backup.js` are new. The look itself was redone on Jan 1, below.
The next question is built while the current one is being read.

Checks added: `shortcuts.js`, `page.js`; `e2e.js`, `wording.js`, `sweep.js`, `progression.js`, `play.js` extended.

## One card (Jan 1 2027)

The Dec 31 page looked like a College Board test screen: numbered question, lettered rows, bar along the bottom. This
one is laid out around what the program does.
- One card in the middle: premises centred, what is asked in the accent colour, True and False side by side. Four
  choices are two by two, no letters (1-4 in reading order; A-D still work). No question number, no bottom bar.
- The run is a chain above the card, one link per right answer. A miss turns it red, then it is empty. When it is
  full the card says "Correct, level up" and stays a second instead of 0.4 s.
- The countdown is a ring with the seconds in it.
- Explanations and history show the statements themselves, marked "must be true" and "your answer".
- Typeface: Atkinson Hyperlegible Next (SIL OFL, licence in `fonts/`), which keeps look-alike letters apart in the
  nonsense words. Roboto removed.

No change to questions, levels or timing apart from that second on a level up.

## Terms: figures, and no look-alike words (Jan 1 2027)

Would other kinds of stimulus help? Judged on what a term is for here: it only has to mark which thing is which, and
the difficulty has to sit in the relations.
- **Figures: added, on by default.** With words only, a question can be carried by saying the words over. Figures have
  no name and no sound, so what is left to hold is where each stands to the others. 324 signs, joined strokes and
  solid pieces (`figures.js`, `figures-data.js`, made by `tools/make-figures.js`, which drops anything close to a
  letter, digit, arrow or known sign). In a question no two are alike, turned copies included, so telling them apart
  is never a rotation task. Drawn at reading size they are as distinct as the words are.
- **Mixed inside every question,** in equal shares, like any other kinds that are on. (For a few hours on Jan 1 each
  question used one kind only; Josiah wanted them mixed, as before.)
- **Look-alike words: gone.** Words one letter apart, or the same letters reordered, met in 27% of questions with 6
  terms, 53% with 9 and 81% with 13. A misread broke the run as surely as a reasoning error. Now none.
- **Left off:** real words and emoji (they bring meanings), consonants only (has to be spelled out), coloured shapes and
  visual noise (hard to tell apart, so the work moves to looking). **Not added:** sounds (more to say over), numbers and
  letters (they bring an order), symbols for the relations (tried and dropped), motion or sound effects (take
  attention, add no relations).

Check added: `tests/browser/terms.js`, every type, format and arity with figures, words and both.

## Progress, rebuilt (Jan 1 2027)

The charts drew one randomly coloured line for every type, premise count and modifier, and mixed up harder levels with
slower answers. Now (`insights.js`, in place of `graph.js` and the three chart libraries, 360 KB less to load):
- **What stands out:** up to four plain sentences, shown only when the difference is clearer than chance (3 standard
  errors; a speed gain 3.3, by rank sum). On histories with nothing in them a sentence appears about 1 time in 100.
  It looks for: faster at the same difficulty, fading in a session, the type that breaks runs, the premise count where
  solving drops, time against mistakes, answering too soon or too late.
- **Levels:** each type's level, its path, right and seconds per premise over the last 50. Picking a type narrows the
  charts to it. Arities are kept apart.
- **Same question, then and now:** seconds to a right answer at the same type and number of premises. Differences
  within chance say "about the same".
- **How much you can hold:** share solved by premises, lucky guesses taken out (a wrong true / false answer cancels a
  right one; four choices, a third of one).
- **Quick answers and slow ones, how long you last, minutes a day.**
- Recent questions can show only the misses. All answers download as CSV.
- New answers are stored without the question text, which only the history needs.

Check added: `tests/browser/insights.js`.

