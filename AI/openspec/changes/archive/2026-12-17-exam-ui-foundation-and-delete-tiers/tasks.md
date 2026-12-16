## 1. Design values and styles

- [x] 1.1 Take screenshots and `probe.mjs` values of the present state as the baseline
- [x] 1.2 Define the variables for spacing, radii, colours (light and dark) and secondary text sizes, and move the literal values of `css/exam.css` to them (D1)
- [x] 1.3 Static test: no literal colour outside a variable definition in `css/exam.css`
- [x] 1.4 Style text field, select, checkbox, textarea and date input in both modes, with the exceptions for slider, rich text and sheet cells (D2)
- [x] 1.5 Style tables with row lines and a bold head without fill, keeping row tones, marked row and sticky cells
- [x] 1.6 Make `linkButton` look like `button` in every state and both modes
- [x] 1.7 Bring every teacher page control to at least 24 × 24 px

## 2. Shared parts

- [x] 2.1 `openDialog` with title, body, actions, Escape and focus return; move the existing dialogs to it (D3)
- [x] 2.2 `formField` with label, hint and message; move the module's forms to it, remove example placeholders and mark required fields only after they were left
- [x] 2.3 Reason of a refusal at the field, under it in forms and as a popover in tables (D4)
- [x] 2.4 `saveStatus` in place of the "saved as it changes" sentence on every page with such fields (D5)
- [x] 2.5 `helpSection`; move the gradebook, pool, project, make-up, offline test, config sheet and column dialog explanations to it (D6)
- [x] 2.6 `icons.js` with its test against `lucide-static`; replace the characters used as controls and add their `aria-label` (D7)

## 3. Undo on the server

- [x] 3.1 Undo store: random token, bound to the user, 60 seconds, usable once; route `POST /exam/api/undo/:token` and header `Exam-Undo` (D11)
- [x] 3.2 Record and restore a roster entry with the participants of the make-ups ahead
- [x] 3.3 Record and restore a bench with its seats in the plan and in sittings' arrangements
- [x] 3.4 Record and restore a question of an unwritten test, online and on paper
- [x] 3.5 Record and restore a class's teacher
- [x] 3.6 Unit tests: restored exactly, refused when changed meanwhile, for another user, when expired and when used twice

## 4. Three tiers in the client

- [x] 4.1 `confirmButton`: second click counts only after 400 ms without a click (D9)
- [x] 4.2 `undoableButton` and the undo notice (D12); move the actions of tier a
- [x] 4.3 `dangerButton` on `openDialog` (D10); move the actions of tier c, with their numbers
- [x] 4.4 Check every remaining caller of `confirmButton` against the table in D8
- [x] 4.5 Texts in `i18n/de.json` and `i18n/en.json`; remove unused keys

## 5. Checks

- [x] 5.1 Test helper that confirms per tier; move the existing browser checks to it
- [x] 5.2 Browser checks: double click and held Enter delete nothing, undo brings back, dialog names the numbers and starts on Cancel
- [x] 5.3 Browser checks: no default-styled field, select or dialog on the module's pages in light and dark; target sizes; refusal reason, save status, help state after a reload
- [x] 5.4 Take the screenshots again and compare them with the baseline and with sketches 4 and 5

## 6. Wrap-up

- [x] 6.1 Update `AI/architecture.md` (shared client parts, undo store) and `test/coverage-map.json`
- [x] 6.2 Run the affected tests, then the full `npm test` once
