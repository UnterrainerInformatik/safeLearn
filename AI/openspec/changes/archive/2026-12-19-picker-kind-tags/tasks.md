## 1. Server

- [x] 1.1 `exam/handout.js`: `corpusFiles` adds `materialKind` and `label` from `parsePageName` (D1); `name` unchanged
- [x] 1.2 Unit check: a file with position and kind, one with neither, one whose parenthesis is not a kind (`material-names` scenarios), with and without a class

## 2. Tags and colours

- [x] 2.1 `css/sidebar.css` / `css/exam.css`: the kind colour pairs as shared custom properties (D2), the nav chips reading them unchanged
- [x] 2.2 `exam/client/curriculum.js`: `kindBadge` sets `data-kind` and keeps its title (accessible name); `.sl-exam-kind[data-kind]` coloured, border and quiet colour removed, size kept
- [x] 2.3 Check curriculum page, lesson plan page and lesson log cells still line up (no height change)

## 3. Pickers

- [x] 3.1 `exam/client/handout-picker.js`: both pickers show `kindBadge(file.materialKind)` and `file.label` (D4); search unchanged on `name`
- [x] 3.2 Opening per folder from a set of open paths; the remembered folder, the `TOPICS` fallback, all closed otherwise; search opens all, clearing restores (D3)
- [x] 3.3 Remember on choosing (`pickHandout`) and on adding (`pickPages`, last added in tree order); nothing on cancel; `localStorage` errors ignored
- [x] 3.4 CSS for the row (flex, wrapping label), measured at 1440 and 390 px, light and dark, headless in Chromium and Firefox

## 4. Checks

- [x] 4.1 Browser (curricula and lesson plans group): tags in the multi picker; reopening opens the last folder; a corpus fixture with `TOPICS/` at the top for the first-time case, and the demo corpus without it stays closed; a removed remembered folder falls back; cancel keeps the memory
- [x] 4.2 Browser (offline test handout group): tag and label in the single picker, the readable note still shown, search for a kind
- [x] 4.3 `test/coverage-map.json` if a guarded file is touched; `test/coverage.test.js` passes

## 5. Documentation and verification

- [x] 5.1 `docs-exam-module.md`: the picker's tags and where it opens
- [x] 5.2 Unit group and the two browser groups
- [x] 5.3 Ask Gerald before the full `npm test` (asked 2026-12-19: no full run, archive)
