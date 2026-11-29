## Why

Teachers cannot read the live view. Nobody knows what "left 15×, 2 min 35 s", "out of full screen 11×, 4 min 55 s" or "Tickrate" mean, or how they relate. The bar misleads too. It shows only the share of the attempt the page was in focus. A student who spent most of the attempt out of full screen still gets a long bar: Hasem Ali, 70.6 % "in focus" with about 7½ of roughly 9 minutes suspicious. The order within a status adds up absolute times, so a long attempt with a few slips sorts above a short attempt that was mostly suspicious.

Gerald also wants an optional **seating plan per class**: to learn the names, to follow a sitting seat by seat, and to find a student in the room quickly. It builds on exactly what this change gives the live view (clean share, red "right now", grade), so both go in one change and one apply.

Teachers also have to switch to the gradebook to see how a submitted student did, although the grade is fixed the moment they submit.

Source: AI/open-proposals.md — entries "Live-Ansicht: rotes Aufleuchten bei „gerade weg“ oder „Tickrate gerade niedrig“" and "Sitzplan pro Klasse (Ziehen, Live-Ansicht, Schnellsuche)", plus (Gerald, 2026-11-29, in conversation: live view explanations, clean share, order by share, grade after submission)

## What Changes

- **New:** every column header of the live view's participant table and every figure in its cells explains itself on mouse-over (a `title` tooltip). Covered: status, time left, the bar with its percentage, "left …", each suspicious sign, the tick rate share and "Tickrate Down!", the bound and refused browsers, and the note. The legend's entries get one too. The tooltip says what is measured, how it is counted, and that it never changes the grade.
- **Changed:** the bar and its percentage show the **clean share**: the share of the attempt so far that counts in none of the four categories: away by the focus log, hidden by timing, out of full screen, tick rate down. The server counts each heartbeat span in at most one of them, so the four times add up without overlap. The column is renamed from "In focus" to "Clean" ("Unauffällig"). The thresholds stay: green above 98 %, yellow from 70 %, red below. "left n×, time" stays beside the bar as the focus log's own figure.
- **Changed:** the three status groups stay (not started, writing, submitted). Within a group the rows are ordered by the clean share, **lowest first**, then by name. Previously they were ordered by the sum of the four times, longest first.
- **New:** once a participant has submitted, their row shows their **grade** in a new column "Grade", with points out of the total in its tooltip. It is the grade their attempt gives on the grading scale, the same the student sees on submitting. While not started or writing, the cell shows "–". The grade comes with the live snapshot and stream for teachers only. It is not sent to the view for the class. It changes neither the order nor the row's colour.
- **New:** while a writing participant is **right now** away by the focus log, hidden by timing, out of full screen or with tick rate down, their row is **tinted red**, without pulsing. The tint ends when the sign ends. The amber stripe stays as the memory of past signs. Away comes at once, the other three with the latest heartbeat. The legend names the red row. Teacher view only.
- **New: seating plan per class** (optional, one per class, shared by all teachers who see the class, read-only in a closed year):
  - The grid is 12 × 9 cells. Benches are always 2 × 1 (two seats). A new plan starts with 4 rows of 5 benches and a free row between them.
  - Benches can be added and removed.
  - Benches and students are dragged. A student dropped on a taken seat swaps with the one sitting there. Every move is saved at once.
  - A list beside the grid holds students without a seat: new ones, and those of a removed bench. Students who left disappear, and their seat becomes free.
  - The plan shows names always, and photos optionally (only with `student-images`).
- **New: "Seating plan" popup** from the bar (whenever a class is chosen) and from the live view. It opens read-only with a search field that highlights the matching students as the teacher types. Esc closes it.
- **New: live view on the seating plan**, as a switch between list and plan. Each seat shows its name, its status colour, the clean-share bar, the grade after submission, the amber mark and the red "right now" tint.
- The row's amber stripe no longer carries the signs as the row's tooltip. Each sign has its own tooltip now, and the row's one would hide them.

## Capabilities

### New Capabilities

- `seating-plan`: the class's seating plan, its editing by drag and drop, the popup to find a student, and the live view on the plan.

### Modified Capabilities

- `online-test`:
  - "Leaving the page is recorded and shown, never penalized automatically": the view after the sitting shows the clean share instead of the share in focus.
  - "The live view colours a participant's row by status": a writing row is tinted red while a sign is current, and the legend names it.
  - "Teachers follow a sitting live": the order within a status follows the clean share, lowest first. There are new requirements for the clean share and the bar, for the mouse-over explanations, and for the grade after submission.

## Impact

- `exam/client/live.js`:
  - `focusFigures`/`fillFocus`: the share now counts all four times, and the cell gets a tooltip.
  - `orderKey`/`sort`: now ordered by share, ascending.
  - `fillSuspicious`, `fillTick`, `browserCell`/refused cells: one tooltip per sign.
  - Table head: the header tooltips.
  - `flagRow`: drops the row tooltip and keeps `data-flag`.
- `i18n/de.json`, `i18n/en.json`: a new column label and one explanation key per header and figure (BabelEdit format, same keys in both).
- `css/exam.css`: a dotted underline / `cursor: help` on elements with an explanation.
- `test/exam.test.js`: browser checks for the share, the order and the tooltips. The existing order checks are adapted.
- `docs-exam-module.md`: update the live-view paragraph.
- `exam/live.js`: `participantFrom` adds `score`, `questionCount` and `grade` for a submitted participant (from `resultView`/`readScale`). The view for the class (`screen`) gets none of them, as with the teacher note. `participantFrom` and `liveSilence` (the 5-second `beats` message) also send the current signs `nowHidden`, `nowOut` and `nowSlow` from `beat_hidden`, `beat_out` and `beat_slow` for writing participants.
- New migration `exam/migrations/027-seating-plan.sql` (benches and seats, closed-year triggers). New `exam/seating.js` + `exam/routes-seating.js` (API under `/classes/:id/seating`), `exam/client/seating.js` (editor, popup, live seat view). `exam/bar.js` / `exam/client/bar.js` get the button. `exam/client/classes.js` links the plan from the class page.
- Apart from the new migration, no database change. `hiddenMs`, `outMs` and `slowMs` are already in the snapshot and the stream.
