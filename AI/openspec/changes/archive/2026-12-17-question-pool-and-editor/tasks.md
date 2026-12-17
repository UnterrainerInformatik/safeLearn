## 1. Baseline and test helpers

- [x] 1.1 Pull. Then run `SHOTS_FILTER='pool|question'` with `node AI/ui-review/shots/driver.mjs shots.mjs`, and keep the "before" numbers: questions visible in the pool at 1440×900 without and with a course, at 1100 px and at 390 px, the height of one row, and the toolbars in the editor of a question with four answers
  - Before (`probe-pool-before.json`, sidebar folded): 1440×900 without a course 4 questions visible, with a course 1 (list from y = 692); 1100 px 2, with a course 0; 390 px 0; one row 120 px (145-171 px at 1100, 171-200 px at 390); the editor of a question with four answers shows 10 toolbars, focused or not, and its category as "Grundlagen / Basics"
- [x] 1.2 Add browser-test helpers `poolRows(page)` (name, marks, line 2 per row), `poolView(page, "all" | "chosen")`, `openPreview(page, name)` and `closePreview(page)`. Move the checks that read `.sl-exam-pool-kind`, `.sl-exam-pool-not-online`, `.sl-exam-pool-used-in-class` or `.sl-exam-pool-only-chosen` to these helpers, still against today's markup, and run them green
  - Helpers in `test/exam-pool.js` (`poolRows`, `poolRow`, `poolView`, `poolViewLabel`, `openPreview`, `closePreview`). They read the old markup as well while the baseline ran; the instance served the working tree then, so the migrated checks were first run against the new markup, where they pass, and the fallback was removed

## 2. Pool list

- [x] 2.1 `drawList`: the question cell in two lines. Line 1 holds the name and the marks for type (short, full in `title`/`aria-label`), unreviewed, retired, class had it (class and date) and paper only. Line 2 holds the path (only while no category is chosen) and the excerpt, cut to one line. The mark classes keep the old names (D1)
- [x] 2.2 `css/exam.css`: `.sl-exam-pool-line1`/`line2` with `nowrap` and ellipsis, `.sl-exam-pool-mark` in light and dark, and the rows' padding tightened so that one row is about two lines high
- [x] 2.3 i18n (BabelEdit, `i18n/en.json` and `i18n/de.json`, same keys): `exam.pool.typeShort.*`, the mark texts and their tooltips

## 3. Choice switch and assembly panel

- [x] 3.1 `choiceTools()`: the switch "All | Chosen (n)" as two `aria-pressed` buttons (`data-view`) in a shared `.sl-exam-switch` style, lifted from `.sl-exam-live-filter`, which then uses it too. Remove `onlyChosenBox`. `leaveChosenView()` and `updateCount()` update the switch (D3)
- [x] 3.2 "Show retired" in the tools line, labelled as a filter. "Add all displayed" stays beside the switch
- [x] 3.3 `assemblyPanel`/`targetPanel`: heading and count in one line, and the create form's fields in one row at ≥ 1200 px (D4)
- [x] 3.4 i18n: `exam.pool.viewAll`, `exam.pool.viewChosen` (with count), and the filter label for retired questions

## 4. Preview overlay

- [x] 4.1 CSS breakpoints: three columns at ≥ 1200 px, tree and list at 1000–1199 px with the preview as a fixed right panel, and one column below 1000 px with a full-width panel (D2)
- [x] 4.2 `PoolView`: a `matchMedia` for the overlay. `showQuestion` opens the panel and remembers its row. The close button (Lucide `x`, ≥ 24 × 24) and Escape close it and focus the row. The close button is hidden at ≥ 1200 px
- [x] 4.3 With a course and the overlay active, a row click only toggles the choice, and the name button opens the preview. At ≥ 1200 px the behaviour is unchanged
- [x] 4.4 i18n: `exam.pool.closePreview`

## 5. Editor

- [x] 5.1 `rich-text.js` and CSS: the toolbar floats above its field and is visible only on `:focus-within` (`visibility`). `insertImageFile` focuses the area before inserting (D5)
- [x] 5.2 `flatCategories`: the German path as label and the English path as `title`, in tree order. The select shows the chosen option's English path as its own `title` (D6)
- [x] 5.3 Grep `exam/client/*.js` for direct `replaceChildren`/`append`/`prepend`/`after`/`before` calls with a conditional `null` argument, fix any that do not filter, and note the result in the task (D7)
  - Result: every direct call with conditional children already filters them (`live.js:815`, `question-editor.js:193`, `tests.js:1973`, `submission.js:739`); the other hits pass `null` only inside `h()`, which skips it. Nothing to fix

## 6. Verification

- [x] 6.1 Browser checks for the pool rows:
  - every row is at most two text lines high;
  - the type mark with its full label in the tooltip;
  - no path with a category chosen, and the path while searching without one;
  - the marks "class had it" (class and date) and "paper only" with their tooltips;
  - the unreviewed and retired marks
- [x] 6.2 Browser checks for the switch:
  - "Chosen (4)" after choosing four;
  - the chosen view across three categories;
  - choosing a category sets the switch back to All, and the choice is unchanged;
  - "Show retired" still filters independently
- [x] 6.3 Browser checks for the overlay at 1100 px:
  - the list keeps its width with the preview open;
  - Escape and the close button return the focus to the row;
  - with a course, a row click chooses without opening the preview, and the name opens it;
  - at 1440 px the preview stands in the third column without a close button
- [x] 6.4 Browser checks for the editor:
  - with four answers and the cursor in an answer, exactly one toolbar is visible and the fields keep their positions (measured before and after focus);
  - Tab and Shift+Tab reach the toolbar;
  - an image inserted through the toolbar lands in that field;
  - the category select shows `Web / HTTP und REST / Caching`
- [x] 6.5 Regression checks (D7):
  - a question held only by a written test shows `[data-reach=written]` alone;
  - no "null" or "undefined" text in the editor across new, choice, true/false, free text, pending tests and a refused save
- [x] 6.6 Acceptance checks at 1440×900 with the sidebar folded:
  - Recorded 2026-12-17 in the check run: 12 questions visible without a course (was 4), 8 with one (was 1). Reaching 8 needed the assembly panel's labels beside their fields ("Kind of test" for screen readers only), the count beside the heading in a smaller size, "n questions" in the switch's line, column heads without wrapping and rows of about 46 px
  - the pool without a course shows at least ten questions;
  - with a course, at least eight, recorded
- [x] 6.7 Update `AI/ui-review/shots/shots.mjs` and `probe.mjs` (pool: visible questions and row height; editor: visible toolbars). Run them again and compare with the numbers from 1.1 and the captions in `sketches.html`
  - After (`probe-pool-after.json`): rows 43 px (were 120); 1440×900 12 visible without a course (4), 8 with one (1); 1100×900 12 (2) and 7 (0), the preview lies over the list there and at 390 px; the editor shows 1 toolbar, on the focused field (10); the category reads `WMC / HTTP / Grundlagen`. Matches the sketch captions. The shots showed rows through the sticky list head (also before): the head got the surface colour.
- [x] 6.8 Run the affected checks, then the full `npm test` once
  - Full run 1915/1918; the 3 red ones fixed and run again, 20/20: the name's target was 21 px high (now its whole first line, 2 px beyond it), and two submission checks met the new `HW - ` prefix, which missed `HÜ <word>`.
