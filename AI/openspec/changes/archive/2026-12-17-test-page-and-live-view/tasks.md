## 1. Baseline, the solution page and test helpers

- [x] 1.1 Pull. Then run `SHOTS_FILTER='tests|live'` with `node AI/ui-review/shots/driver.mjs shots.mjs`, and keep the "before" numbers: rows visible in the live view at 1440×900 and at 390 px, head height of the live view, height of one live row, and the test page's head and sittings
- [x] 1.2 Reproduce the stack overflow on `/exam/tests/:id/solution` in three ways: in the harness, in the harness with the host block lifted, and in a normal browser against the test instance. If it occurs only with the block, park it in `AI/parked-proposals.md`. Otherwise read the stack and add its fix and a check as a new section 9 (D12)
- [x] 1.3 Add browser-test helpers `testMenu(page, item)`, `renameTest(page, name)`, `sittingRow(page, sitting)`, `liveMenu(page, student, item)`, `liveDetails(page, student)`, `liveNote(page, student, text)`, `extend(page, kind, minutes)` and `liveOrder(page)`. Move every check in `test/exam.test.js` and `test/exam-ui.test.js` that drives `.sl-exam-test-rename`, `.sl-exam-test-discard`, `.sl-exam-test-copy`, `.sl-exam-test-delete`, `.sl-exam-sitting-makeup`, `.sl-exam-test-sittings li`, `.sl-exam-live-discard`, `.sl-exam-live-extend-*`, `.sl-exam-live-note`, `.sl-exam-live-release`, `.sl-exam-live-ua-toggle`, or reads the suspicious, tick or refused cells, to these helpers, still against today's markup, and run those checks green

## 2. Building blocks

- [x] 2.1 `exam/client/frame.js`: `menu({ label, items })` on top of `popover()`: a ⋯ button of at least 24 × 24 with `aria-haspopup`, `role="menu"` items, arrow keys, Escape returning the focus, a danger item opening `openDanger`, and a confirm item showing its confirmation inside the popover (D1)
- [x] 2.2 `exam/client/test-timing.js`: `testState(test)` → `draft` / `planned` / `running` / `written` for online and offline tests, with unit checks beside those of `testTiming` (D2)
- [x] 2.3 `css/exam.css`: `.sl-exam-menu-button`, `.sl-exam-menu`, and `.sl-exam-state` with `data-tone` in the shared row colours, light and dark

## 3. Test page

- [x] 3.1 `recordHead` in `tests.js`: the state mark in the page's `h1`, the meta line, and the action line ending in `menu()`. Drop the bracketed-notes paragraph, and keep the notes as `title` of Preview and Solution on the board (D2)
- [x] 3.2 Menu items Rename (a popover with the name field and Save through `change({ renamed: true })`, refusal inside it), Copy to a course (the existing form, in a slot below the head), Discard test… (today's `discardDanger` dialog) and Delete test… (dialog for a written test, inline confirmation otherwise). Remove `renameForm` from the page. A closed year shows only Preview, Solution, Evaluation and Copy
- [x] 3.3 `renderOffline` uses the same head: the kind, duration and category in the meta line, the release line right below, and the duration field kept while no sitting has started
- [x] 3.4 `sittingsSection`: a table with when, duration, who, state and actions, keeping `data-sitting`, `data-state` and the action classes. Put the message row below each sitting (D3)
- [x] 3.5 The make-up row "Make-up for n students" with the names and "Plan make-up", computed from the roster, `test.written` and the planned make-ups. Keep the `sl-exam-sitting-makeup` button below the table when there is no such row
- [x] 3.6 `offlineSittingsSection`: the same table, with the absent participants in who, and Start, Attendance, Change and Delete in the actions
- [x] 3.7 `paperSection`: the group's `h3` only with two groups (D4)

## 4. Live view head and actions

- [x] 4.1 Head in two lines (state, window, end and server time; then test, course and duration, with the save status at the right), keeping the span classes `drawWindow` writes into. The class screen layout stays unchanged (D5)
- [x] 4.2 `windowControls`: "+5 min start window", "+5 min writing time" and offline "+5 min" as buttons sending 5. "Other…" reveals one minutes field labelled with its unit and the same buttons with that amount. Keep today's show/hide rules. End now stands apart at the end of the line (D6)
- [x] 4.3 Remove `discardControl` from the live view. Keep `discarded()` for the stream event and the 404

## 5. Live view rows

- [x] 5.1 `signMark(participant)`: collect the signs of `fillSuspicious`, `fillTick` and the refused browsers. Show the first by now, then time, then order, plus "+n", with a tooltip listing all with their explanations. Keep `data-suspicious` and `data-down` on the cell so that `flagRow` and the stripe still work (D7)
- [x] 5.2 `row()`: one line with student, status, time left, clean (bar and percent), sign, grade, browser (short), note mark and `menu()`. Use `nowrap` cells, with the name cut by ellipsis. Update the header cells and their explanations
- [x] 5.3 Details row: a `tr.sl-exam-live-details` below the row with the focus log, every sign and the tick rate with explanations, and the bound and refused browsers with full strings. Only one is open at a time, it moves with its row in `sort()`, and `tick()`/`silence()` refill it while it is open. Remove the `ua-toggle`
- [x] 5.4 Menu items Details, Unbind browser (today's `release`), Note, and for an admin Delete attempt (today's dialog)
- [x] 5.5 Note: the mark (≥ 24 × 24, filled with the note as `title`) opens the popover with today's textarea, `saveOnChange` and busy logic. `place()` keeps the mark cell. `noteFocused()` sees the popover's field, so the sort holds while it is open. Updates refresh the mark (D8)

## 6. Live view order, filters and layout

- [x] 6.1 `flagged(participant)` and the new rank: flagged, writing, not started, submitted. Within a rank, the clean share and then the server's order (D9)
- [x] 6.2 `summarize()` → filter chips All, Flagged, Writing, Not started and Submitted with counts and explanations. `this.filter` hides the rows that do not match (with their details), and "n of m shown" appears while filtered
- [x] 6.3 The chip line holds the chips, the legend behind `helpToggle({ id: "live-legend" })` and the list/plan switch at the right
- [x] 6.4 Sticky `thead` below `--sl-exam-bar-bottom`
- [x] 6.5 Up to 700 px: rows laid out as cards by CSS grid (name and time left, then sign and clean share, with the note mark and menu at the top right). Hide the `thead`, status, grade and browser. The details span the card, the chips scroll sideways, and End now goes to its own line (D10)

## 7. List of tests and wording

- [x] 7.1 `TestList.group`: a course without a test, in a list of several courses, takes one line with its link, "no test yet" and New test (and New offline test). Its projects follow (D11)
- [x] 7.2 i18n (BabelEdit, `i18n/en.json` and `i18n/de.json`, same keys):
  - `exam.bar.tests` and `exam.pages.tests` → "Tests and projects" / "Tests und Projekte";
  - new `exam.projects.nameLabel`, used in `projectForm` and in the copy form of `projects.js`;
  - new keys for the state marks, the menu items, "Make-up for n students", "Plan make-up", "+5 min …", "Other…", the sign mark's "+n", the filter chips and "n of m shown"
- [x] 7.3 Check the breadcrumb at 390 px with the longer tab name, and note the result in the screenshot comparison (8.8)

## 8. Verification

- [x] 8.1 Browser checks for the test page head: the marks draft, planned, running and written (online and offline) with their tones. The menu items per state, and in a closed year. Rename without a reload and no name field on the page. The tooltips of Preview and Solution, with no bracketed sentence on the page
- [x] 8.2 Browser checks for the sittings table: columns and actions per state, a refusal in the sitting's row, and the make-up row with names and "Plan make-up" opening the form. No make-up row once a make-up is planned. The offline table with absent names and Start
- [x] 8.3 Browser check for a test on paper: one "Questions" heading with one group, and "Group A"/"Group B" with two
- [x] 8.4 Browser checks for the live head and actions: "+5 min writing time" moves the deadlines by 5, the other amount by 12, End now still asks with the count, and there is no Discard in the live view. A discard on the test page turns an open live view into the discarded message
- [x] 8.5 Browser checks for the live rows:
  - one line per participant (row height measured);
  - the sign mark's text and "+n", and its tooltip listing every sign;
  - Details showing figures and full strings, then closing;
  - Unbind browser from the menu without confirmation;
  - the note mark opening the popover and saving with a line break, the mark filled for a second view, Escape returning the focus;
  - the order held while the popover is open
- [x] 8.6 Browser checks for order and filters:
  - away now, then lower share, then writer, then not started by name, then submitted;
  - the Flagged chip showing only the flagged with "3 of 22 shown";
  - the legend behind help, remembered;
  - the header below the bar after scrolling
- [x] 8.7 Acceptance checks:
  - at 1440×900, with the sidebar folded, the live view of 22 shows at least 15 participants, flagged on top;
  - at 390 px the first screen shows cards, flagged first;
  - the list of a class with two courses without tests shows each in one line, and the page and tab read "Tests and projects";
  - the project form says "Name of the project"
- [x] 8.8 Update `AI/ui-review/shots/shots.mjs` and `probe.mjs` (live-view measurements: visible rows, head height and row height). Run them again and compare with sketches 2 and 7 and the numbers from 1.1
- [x] 8.9 Run the affected checks, then the full `npm test` once

## 9. The decks' stack overflow (D12)

- [x] 9.1 Task 1.2 found it in every deck, not only under the host block: Reveal dispatches its own `resize` on `.reveal` with `bubbles: true`; it reached `window`, where Reveal's window-resize handler laid the deck out again and dispatched it again whenever the scale changed - and with the body still hidden the scale is `NaN`, never equal to itself. `wrapInReveal` stops the event at `.reveal`; `Reveal.on` listeners sit there and still hear it
- [x] 9.2 Checks: a corpus deck lays itself out without an uncaught error and at a finite scale (`test/checks/presentation.js`); the solution on the board throws nothing (`test/exam.test.js`)
