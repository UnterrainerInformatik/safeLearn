## Context

Motivation: proposal.md. What shapes the approach:

- The bar is rendered on the server (`exam/bar.js`, `renderBar`) as four `<select data-position>` elements with `data-keep-*` options, plus "+" buttons and page links. `exam/client/bar.js` turns a `change` into navigation (`destination`, `keptDestination`, `samePage`), opens the creation dialogs (`openCreator`, also used by the class page's `+ Course`), and runs the single-choice cascade via `sessionStorage`. `publishBottom` writes `--sl-exam-bar-bottom` for the gradebook's sticky columns.
- `teacherShell` puts the page's title into both `<h1>` and the browser title. The gradebook route already builds a long `heading` from course, class, year and semester. The class page overwrites its `h1` on the client.
- `/exam/` and `/exam/?year=` render `ClassesHome`: the year heading and its actions, the dates, the classes table, the next classes, closing and retention.
- The class page (`ClassView`) draws teachers, roster, adding students and courses, in that order. Its directory search is a bare `<input>` and a button, with no `<form>`, so Enter does nothing. Matches already on the roster are filtered out after the "nobody found" decision, so that case shows an empty list.
- The ☰ toggle and the sidebar live in `obsidian-page.js` and `obsidian.js`. Module pages are rendered with `wide: true`.
- Building blocks from proposal 1 exist: `openDialog`, `helpSection` with per-user state in `localStorage`, design variables, icons and `linkButton`.
- `exam/tests.js` provides `sittingState` and `runningUntil`, and `exam/live.js` provides `liveSnapshot`, with the counts the live view shows.

Sketches 3, 6 and 8 in `AI/ui-review/sketches.html` show the structure and density; their colours and spacing are not binding.

## Goals / Non-Goals

**Goals:**
- From `/exam/`, one click reaches a course's gradebook and one click reaches a running sitting.
- At 390 px the bar is one line and not sticky. At 1440 px the bar and the heading take less height than today.
- Navigation behaviour (choices, kept records, creation, refusals, scope) stays as today, in a different shape.

**Non-Goals:**
- The inside of the gradebook, test pages, live view and pool (proposals 4 to 6). The class screen and the student's course page get only their width fixes.
- Changing who may create what, or which classes a session sees.
- The instance's top bar and its pages outside the module.

## Decisions

**D1 - The breadcrumb stays server-rendered, as a disclosure button and list per position.** Each position becomes `<button aria-haspopup="listbox" aria-expanded data-position>` followed by a hidden `<ul role="listbox">`. Its `<li role="option">` entries carry `data-value` and the existing `data-keep-class` / `data-keep-course`, plus one `data-create` entry at the end where creating is offered. The keep logic (`keptInYear`, `keptInClass`) and `barState` stay unchanged. The client keeps `destination`, `keptDestination` and `samePage`, and swaps the `change` listener for a choose handler that the click and keyboard paths share. Choosing the value already chosen leads to the position's overview (`destination` with the same value), which replaces the old link on the position's label. Alternative: native `<select>` styled as a crumb. Rejected: a select cannot hold a "New …" action entry or show the crumb text without its arrow box. Alternative: building the bar on the client. Rejected: the bar would appear later and cost a request (exam-navigation D7).

**D2 - Keyboard and focus follow the listbox pattern.** Enter, Space or Down on the crumb opens the list with the chosen entry active. Up and Down move. Home and End jump. Enter chooses. Escape and Tab close the list and return focus to the crumb. A click outside closes it. Only one list is open at a time. The list uses `aria-activedescendant`, so focus stays on the crumb. Escape inside an open list does not reach a dialog behind it.

**D3 - Positions not yet choosable are dropped, and one "Choose …" crumb leads on.** `renderBar` emits positions up to the last one with a value, plus one more crumb labelled `exam.bar.choose<Position>` whose list is that position's choices. When that list would be empty and offers no creation, the crumb is not rendered either (for example a teacher who is no admin in a year without classes).

**D4 - Tabs at the right.** `pageButton` becomes a tab list:
- **Gradebook**, while a course is chosen. It leads to the chosen semester, or to `semesterToday`. It is marked on the gradebook route, so that route passes `current: "gradebook"`.
- **Tests** and **Question pool**.
- **Grading scale**, while a course is chosen.
- **Seating plan**, while a class is chosen. It opens the popup, so it is a button and is never marked.
- **Photos**, for the photo admin.

They keep `contextQuery` as today. The seating button keeps `data-seating`, so `seating-plan` is unchanged.

**D5 - Phone form: a `<details>`-like toggle in the same markup.** At ≤700 px, CSS hides the crumbs and the tabs behind one summary button that shows `class · course · semester-short` and the current tab. The summary text is rendered on the server, so no client work is needed to show it. Pressing the summary toggles a class that shows the full bar stacked below. Choosing anything navigates, so the bar closes by itself. At ≤700 px the bar is `position: static`, and `publishBottom` then publishes only the top bar's height (it measures the bar only while the bar is sticky, via `getComputedStyle(bar).position`). Alternative: a `<details>` element. Rejected: its open state survives bfcache restores inconsistently, and its summary cannot sit inside a flex row together with the tabs at wider widths.

**D6 - Heading and browser title are separate.** `teacherShell` takes `title` (the page's own name, used for `<h1>`) and a new `record` (a function of `t` that returns "4AHIF WMC", "4AHIF" or null). It builds the document title as `record – title`. Routes stop passing long headings: the gradebook's `heading` goes away, and the class page stops rewriting its `h1` and shows the class name in its own header line below (class-roster requirement). `record` is derived in `teacherShell` from `barState`'s class and course, so no route has to compute it. Below 700 px, `h1` uses the smaller heading size variable from proposal 1.

**D7 - The sidebar folds on module pages through a page flag, not a stored preference.** `wrapInPage` already gets `wide: true` from `teacherShell`. `teacherShell` also passes `sidebarFolded: true`, which renders the body with the class that ☰ toggles to, so the page is folded on first paint, with no flash and no script ordering. ☰ toggles from there as before. Nothing is stored, so the next corpus page opens shown (page-navigation requirement). Alternative: folding in `connectBar`. Rejected: the page would visibly jump after load.

**D8 - Start page data comes from one read route, `GET /exam/api/home?year=`.** The route is scoped with `classScope` and `seen`, like every other route. It answers:
- `running`: each running sitting (`sittingState`) of a visible course, with test, course, class, `runningUntil`, and writing, submitted and flagged counts taken from `liveSnapshot(…, { participants: false })` or the counts it uses.
- `upcoming`: scheduled sittings whose start lies before the end of day +7 (Vienna time, as `viennaDate`).
- `unreleased`: grouped per course, the count of columns of a release kind with `released_at IS NULL` and at least one result, and the sum of their results.
- `courses`: the year's courses in classes the user is **entered in** (not merely visible to an admin), with students, tests and projects counts.

Only the current year gets the first three. `ClassesHome` loads this route together with what it loads today. Alternative: reusing `/tests` and `/courses/:id/gradebook` per course. Rejected: that costs N requests and transfers whole sheets for a count.

**D9 - The administration folds with the help pattern's storage.** The year's existing sections move unchanged under one disclosure titled "School year 2026/27 · dates" with "Manage classes and school year". The disclosure is closed by default on the current year and open on any other. Its state is stored like `helpSection` (per user, `localStorage`, id `exam-home-admin`). The closed state only applies to the current year: a past or future year always opens, because a teacher goes there to administer it.

**D10 - The single-choice cascade leaves the start page.** `isModuleStart()` no longer triggers it. The start page's card is the one click a teacher with one course needs, and it now also shows the running sitting, which the jump would skip. The cascade after choosing a year stays (`cascadeKey`). Tests for "one class, one course opens the config sheet from `/exam/`" are rewritten to the year-choice path.

**D11 - Class page order and roster.** `ClassView.render` builds:
1. A header line: year, teachers' names, and the seating plan as `linkButton`. An admin's teacher picker sits in a closed disclosure after it.
2. Course cards. The course counts come from `/classes/:id`, which is extended with each course's test count.
3. The roster.
4. Adding students.

The roster drops the `since` text when `joinedAt <= year.startsOn`. The remove control becomes the quiet variant of `undoableButton` (an icon with the accessible name "Remove <name>"), with CSS turning it red on `:hover` and `:focus-visible`. Above 1024 px the roster is split by the client into two tables side by side in a grid, first half left, so a row never breaks and the reading order stays top-to-bottom; below that it is one table.

**D12 - The directory search becomes a form.** The field and the button sit in a `<form>` whose `submit` runs the search, which gives Enter for free. The answer distinguishes three outcomes, each rendered as one line: nobody found, everyone found is already on the roster, or the list. The directory notice stays as it is.

**D13 - The width fixes are found by measuring, not guessed.** `probe.mjs` already reports 563 px and 421 px. Apply starts by finding the widest descendant at 390 px, which is likely a non-wrapping table or flex row, and fixes it at its rule. The browser check asserts `scrollWidth <= innerWidth` for both pages.

## Risks / Trade-offs

- [Many browser checks drive the bar through `select[data-position]`] → a shared test helper `chooseInBar(page, position, label)` replaces them in one place before the markup changes.
- [A custom listbox is less robust than a native select (screen readers, mobile)] → the listbox pattern of D2, with the arrangement's names checked in the browser test and on a phone-sized viewport.
- [Teachers used to landing on their only course] → the card is one click. The changed jump is named in the proposal as a habit change.
- [Home route cost on every visit to `/exam/`] → its queries are bounded by the teacher's classes and run synchronously on SQLite, like the sheet. `probe.mjs` timing is compared before and after.
- [Folding the sidebar by default hides the corpus on module pages] → ☰ brings it back in one click, and nothing is stored.

## Migration Plan

No database migration. Client and server deploy together, and rolling back is the previous image. The i18n keys for the removed "+" titles stay until proposal 6 has passed, in case its pages still use them, and are then pruned.

## Open Questions

None. The habit change of D10 is named in the proposal.
