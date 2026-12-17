Source: AI/open-proposals.md ("3 · Navigation und Einstieg: Leiste, Startseite, Klassenseite")

## Why

The module bar has four selects, two unlabelled "+" buttons and up to four link buttons. On a phone it covers four sticky lines, and the page heading ("Gradebook – WMC – 4AHIF – 2026/27 – Winter semester") repeats what the bar already shows. The start page shows the school year's administration: the gradebook is three steps away and no path leads to a running sitting. On the class page, the courses (the way into the gradebook) come last, after every student row, and each row has a red "Remove" button. The pages of proposals 4 to 6 sit under this bar, so it changes first.

## What Changes

- **The bar becomes a breadcrumb line** ("2026/27 › 4AHIF › WMC › Winter semester"):
  - Each link opens a list of its choices. The last entry of the list is "New …" and names what it creates ("New course in 4AHIF"). The separate "+" buttons are dropped.
  - A position that cannot be chosen yet is not shown. After the last chosen link, one link names the next level to pick ("Choose a class").
  - Pool, Tests, Grading scale, Seating plan and Photos become tabs at the right end. With a course chosen, the gradebook is a tab as well.
  - On a phone the bar is one line, the chosen path, that opens to the full bar. On a phone it is not sticky.
- **The corpus sidebar folds away by itself** on the module's teacher pages above 1024 px. ☰ still brings it back.
- **Headings name the page only.** "Gradebook" replaces the chain of names, and `h1` is smaller below 700 px. The browser title puts the record first ("4AHIF WMC – Gradebook" instead of "Gradebook").
- **New start page `/exam/`:**
  - First, "Now and this week": running sittings with a link to the live view, sittings of the next seven days, and columns with results that are not released yet.
  - Below that, the teacher's own courses as cards, each with "Gradebook" and "Tests".
  - The year's administration comes last: classes, the next year's classes, closing the year and retention.
  - **BREAKING** (navigation habit): the start page no longer jumps to a teacher's only class or course. It is now worth seeing itself, and the course card is one click away. Choosing a year in the bar still jumps.
- **Class page:**
  - Courses come first, as cards.
  - The roster follows. Its Remove control stays quiet and turns red only on hover or focus, and "since" is shown only for a student who joined after the year began.
  - Fix: the directory search reacts to Enter. It always answers, either with matches or with "nobody found", also when every match is already on the roster.
- **Fix:** At 390 px, the student page in a course is 563 px wide and the class screen `/sittings/:id/screen` is 421 px wide. Both are brought back to the screen width.

## Capabilities

### New Capabilities

- `exam-home`: the module's start page for a teacher. It holds what is due now and this week, the teacher's own courses, and the school year's administration below them.

### Modified Capabilities

- `exam-navigation`:
  - The bar's shape becomes a breadcrumb with choice lists, "New …" entries and tabs.
  - Choices are made in lists instead of selects.
  - The bar's phone form is added.
  - Headings and browser titles are added.
  - The start page's single-choice jump ends.
  - The scale requirement's start-page scenario changes.
  - Teacher pages must fit a phone's width.
- `class-roster`: adds how the class page is laid out (courses first, quiet removal, "since" only for late joiners) and that the directory search always answers.
- `page-navigation`: on the exam module's teacher pages, the sidebar starts folded above 1024 px.

## Impact

- Client: `exam/client/bar.js` is rewritten as the breadcrumb client. `exam/client/classes.js` changes the start page and the class page. `css/exam.css` changes the bar, the cards, the headings and the phone width. A small change in `obsidian-page.js` folds the sidebar on module pages.
- Server:
  - `exam/bar.js` renders the breadcrumb and the browser title.
  - Every `teacherShell` caller passes a short page name.
  - One new read route, `GET /exam/api/home`, serves the start page's "Now and this week" and the course cards, limited to the session's class scope.
  - No migration.
- Texts: `i18n/de.json`, `i18n/en.json`.
- Tests:
  - Browser checks that select in the bar (`select[data-position]`) move to the breadcrumb.
  - The checks for the single-choice jump on the start page are rewritten.
  - New checks cover the start page, the class page order and the 390 px widths.
  - `AI/ui-review/shots` is run again and compared with sketches 3, 6 and 8.
