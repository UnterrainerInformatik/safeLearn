Source: AI/open-proposals.md ("5 · Tests, Testseite und Live-Ansicht")

## Why

During a sitting the live view must answer one question: who needs me right now? Today it cannot.
- A row is three to four text lines high, so 22 students take more than 2,500 px. At 1440×900 two students are visible, and both have not started, because "not started" sorts first.
- The head takes seven lines before the table, and at 390 px no student is on the first screen.
- "Discard test" stands in the same line as the extensions, which are number fields without a unit.

The test page has the same kind of problem:
- A test's state shows only as a word in its sitting line.
- Its actions are spread over the page: three at the top, a rename field that is always open, then "Discard test", "Copy to a course" and "Schedule a make-up sitting" one below the other.
- Explanations stand in brackets under the buttons, and a test on paper shows the heading "Questions" twice in a row.

The list of tests gives a course without a test three lines. It holds projects under a title that only says "Tests", and the project form asks for the "Name of the test". Proposals 1 to 4 gave the module its styles, the breadcrumb bar and the gradebook, so the test pages are next.

## What Changes

- **Test page head:**
  - The title carries a **state mark**: draft, planned, running or written. It uses the row colours of the list of tests.
  - Below the title, one meta line: course, language, questions, total weight and how many have written.
  - Below that, one **action line**: Preview, Solution on the board, Add from pool (until written) and Evaluation (primary).
  - A **⋯ menu** holds Rename, Copy to a course, Discard test… and Delete test….
  - The explanations in brackets become tooltips of their buttons.
  - Renaming opens from the menu as a small form. It is no longer an open field. An offline test's page gets the same head.
- **Sittings as a table:** one row per sitting, with the columns date and time, duration, who, state and actions (Live view, Class screen, Change, Delete, Reschedule). A refusal is told in the sitting's own row.
  - Once someone has not written, a row "Make-up for n students" names them and offers "Plan make-up". This replaces the button below the list.
- **Test on paper:** with one group, the group's own "Questions" heading goes; the section heading stays.
- **Live view, head:**
  - One line with the live badge, the state, the window, the latest end and the server time.
  - One action line: "+5 min start window", "+5 min writing time" (other amounts behind a field labelled in minutes) and Class screen. **End now…** stands apart at the right.
  - **"Discard test" leaves the live view.** It stays on the test page. **BREAKING** (spec): the discard requirement names the live view as one of its places.
- **Live view, table:**
  - **One line per participant.** The columns are student, status, time left, clean share, sign, grade, browser, note and ⋯.
  - The suspicious signs, tick rate and refused browsers become **one short sign mark** ("away now · 1 min 41 s", "2× out of full screen · 18 s", "+2"). Every sign stays in the mark's tooltip and in the row's details.
  - The **row menu** holds Details (every figure with its explanation, the full browser strings), Unbind browser, Note and, for an admin, Delete attempt.
  - The teacher's note opens in a popover from a note mark in the row. It is no longer a two-line field.
- **Live view, order and filters:**
  - The order becomes **flagged → writing → not started → submitted**. Within each group the clean share still decides. **BREAKING** (spec): it reverses "not started first".
  - "Flagged" means writing with a current sign, an amber stripe, or a clean share below 98 %.
  - The counts above the table become **filter chips**: All, Flagged, Writing, Not started, Submitted.
  - The table's **header stays in view** while scrolling.
  - The legend moves behind the help control at the table.
- **Up to 700 px:** cards instead of the table, flagged first, with the extensions and End now below them.
- **List of tests:**
  - A course without a test takes one line: its name, "no test yet" and New test.
  - The page and its tab are called **"Tests and projects"**.
  - The project form's field reads "Name of the project".
- **Solution on the board:** the stack overflow seen in the shot run on `/exam/tests/:id/solution` is reproduced first. It is fixed only if it occurs without the harness blocking other hosts.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `online-test`: the following requirements change.
  - The list of tests is "Tests and projects", and a course without a test takes one line.
  - The live view orders flagged → writing → not started → submitted, filters by its counts, keeps its header in view, draws one line per participant and shows cards up to 700 px.
  - The legend moves behind the help control.
  - The note opens from a mark in a popover.
  - The bound browser's full string and Unbind browser move into the row's details and menu.
  - Explanations reach the short sign mark and the details.
  - New: a test's page opens with its state mark, action line and ⋯ menu, and lists its sittings as a table with a make-up row.
- `offline-test`: an offline test's page has the same head and the same table of sittings.
- `offline-test-questions`: a test on paper with one group shows one "Questions" heading.
- `exam-record-maintenance`: the extensions are offered as "+5 min" with other amounts in minutes, and End now stands apart. Discarding happens on the test page only.
- `exam-ui-conventions`: the test example of "Actions stand at the structure they act on" moves Delete and Rename into the head's ⋯ menu.

## Impact

- `exam/client/tests.js`:
  - `TestList.group` and `projectForm`;
  - `TestDetail.render`, `renderOffline`, `renameForm`, `deleteButton`, `discardSection`, `copySection`, `sittingsSection`, `offlineSittingsSection`, `drawSittingForm` (the make-up button), `paperSection`;
  - `sittingLinks`.
- `exam/client/live.js`:
  - `LiveView.render` (head, legend, table);
  - `windowControls`, `discardControl`/`discarded` (the discarded message stays, because another teacher may discard on the test page);
  - `row`, `place`, `noteCell`, `boundCell`, `fillSuspicious`, `fillTick`;
  - `sort`, `orderKey`, `summarize`;
  - a card layout up to 700 px.
- `exam/client/projects.js`: the copy form's name label.
- `exam/client/frame.js`: a small `menu()` helper on top of `popover()`, shared by the test page and the live view's rows.
- `css/exam.css`: the state mark, the head, the sittings table, the live table's one-line rows, sign mark, filter chips, sticky header and cards.
- `i18n/en.json`, `i18n/de.json`: new and renamed keys (BabelEdit format).
- Browser checks in `test/` that drive `.sl-exam-test-rename`, `.sl-exam-test-discard`, `.sl-exam-test-copy`, `.sl-exam-sitting-makeup`, `.sl-exam-test-sittings li`, `.sl-exam-live-discard`, `.sl-exam-live-extend-*`, `.sl-exam-live-note`, `.sl-exam-live-release`, `.sl-exam-live-ua-toggle` and the live view's order.
- `AI/ui-review/shots/shots.mjs` and `probe.mjs`: selectors and a measurement of the live view.
- No server or API change. The extensions, End now, discard, notes, unbind and the snapshot keep their endpoints. The make-up row reads `test.written` and the roster the page already loads.
