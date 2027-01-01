# Browser checks

These drive the real page in headless Chromium (Playwright). Serve the repo root first:

    python3 -m http.server 8771        # from the repository root
    node tests/browser/<check>.js      # URL=... to point elsewhere

- `wording.js` — every k-ary fact (2 to 5 terms, premises and conclusion candidates, negation on and
  off) is rendered, read back by a reader written from the English, and compared with the fact's own
  truth function on random arrangements. Should print `wrong 0`; `unread` is only the two-term compass
  directions, which it does not parse.
- `families.js [reps]` — Difference, Intervals and Perspective: every shape's wording read back by an
  independent reader, and answers re-derived independently (exact rational elimination, every endpoint
  order, every arrangement with every way of facing). Should print zeros in every wrong column.
- `e2e.js` — items built at every arity, answers re-derived by enumerating every arrangement; also
  checks the hidden arrangement satisfies the premises, the support contains a top-arity premise and
  no single premise settles the conclusion. Should print all zeros.
- `sweep.js [n]` — every family and answer format at arity 2–5 and 2–12 premises: items that fail to
  build (`:k`), throw (`T`), step down in arity (`d`, expected for Analogy, Mapping, Repair) or take
  over 500 ms. Should end with `errors []`.
- `play.js [items] [accuracy] [arity] [tf|choice]` — plays through the buttons with everything on
  (formats, interrogate, explanations, auto progression). Should print `stalls 0`
  and `errors []`.
- `progression.js` — drives the progression rule directly: a perfect run lifts the types in it that
  have their own evidence, misses step down only the type that made them, load before speed, levels kept
  per arity. Every line should start with `ok`.
- `shortcuts.js [n]` — can an item be answered without working it out: from the conclusion's wording, by counting
  "opposite"s, from the two end premises, or (four choices) from how often terms are mentioned. Also solves every
  two-term four-choice item again from its text. Should end with `wrong keys: 0` and `over the line: none`. Takes about 6 minutes.
- `page.js` — start, pause, panels, keys, the cover, old saved data, a full store, export and import. Every line `ok`.
- `terms.js [questions per setting]` — every relation type, answer format and arity with figures, with words and with
  both: no raw tags, both kinds in every question when both are on, no look-alike words, figures present in the explanation and the history.
- `insights.js [folder for pictures]` — Progress on made-up histories: finds the effects put in, its numbers match the
  records, chance alone rarely gets a sentence, and an empty history is fine.
