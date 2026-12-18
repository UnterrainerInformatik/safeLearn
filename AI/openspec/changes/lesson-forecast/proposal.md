Source: AI/open-proposals.md — **Forecast als Vorlage, Kachel und Warnung** (category "Planung")

Builds on the change `curriculum-and-lesson-plan`, which must be applied and archived first: its capabilities `curriculum`, `lesson-plan` and `mcp-planning-tools` are extended here.

## Why

The same material is taught in every parallel class of a grade, so the lesson plan of each class would be filled with the same clicks three times, and a teacher who plans only two weeks ahead leaves the students, who are meant to read ahead, with an empty table. Today a hand-made forecast file per subject and grade answers both: the expected course of the year, derived from the curriculum and last year's pace. In the server, the forecast becomes the background of every class's plan: it shows through where nothing is planned yet, moves along when the class is slower, and is taken over with a click.

## What Changes

- **A curriculum can carry a forecast**: per semester an ordered row of lessons, each with entries like a lesson of a plan (a page with a note, or text), or empty as a buffer. It counts in lessons, not in dates, and has no columns of its own: theory and practice are not told apart (decided 2026-12-18 — no course needs a fixed assignment at present). For reading it is laid out in teaching weeks of a number of lessons the teacher sets.
- **A page that edits the forecast** like a plan: the curriculum beside it with what the forecast already holds ticked, filling by clicks, dragging entries and lessons, pushing and pulling back from a lesson on, adding and removing lessons, all saved as made, with Undo.
- **Applying it to a course** is a switch on the course, not a copy. The course keeps only its real entries. In every lesson from today on that takes place and holds nothing, the plan shows the forecast, pale and marked as forecast, with its links: the forecast's lessons after the last one the class has reached, in order.
- **It moves along.** What the class has reached is read from its real entries, so a class that is pushed back, or needs two lessons for one, simply meets the rest of the forecast later; the forecast never shows what the class has already had. Nothing is stored for this.
- **Taking over.** A click makes a lesson's forecast real; another takes over everything up to a lesson. Typing into a forecast entry takes it over. "Back to the forecast from here" removes the real entries of the lessons not yet held from a lesson on, so that a changed forecast shows there again.
- **Deviation.** The plan says how many lessons the class is ahead of or behind the forecast, and how many of the forecast's lessons no longer fit into the semester.
- **Students see the forecast** in the plan of their course, pale and marked, with links to the pages they may read.
- **A tile "Your next lessons"** on the teacher's start page: their lessons of the next seven days with what is planned in them, real or forecast.
- **A warning** on that tile and on the course's page when one of those lessons has no real entry — the forecast alone does not count as prepared, but is offered for taking over with one click — or holds an entry whose page no longer exists. Text alone counts as prepared (decided 2026-12-18).
- **MCP:** tools that read and write a curriculum's forecast; `update_course` switches it on; the plan's reading tool carries the forecast's entries and the deviation.
- **Fix on the way: the plan's tags and the cancelled-lesson notice are readable in dark mode.** The tag "Test" (and "Homework", "Due") and the notice about a cancelled lesson set `--sl-exam-surface-notice` as background and `--sl-exam-text-on-light` as text; in dark mode that is near-black text on dark brown. They take the theme's text colour instead (reported by Gerald 2026-12-18).
- **A core skill `generate-forecast`**: deriving a forecast is an LLM's work, not the server's (decided 2026-12-18), because it has to weigh the length of a lesson, the length of a presentation and the pace of earlier years. The skill reads the curriculum, the periods and the held lessons of earlier courses and writes the forecast after the teacher has seen it.

Interfaces, by the project's rule: editing, applying, taking over, the tile and the warning are UI, because they happen without a conversation; deriving a forecast is MCP and a skill only.

Not part of this change: generating a forecast in the server; columns, roles or rooms in a forecast and an assignment of them to a course's weekly lessons; several forecasts per curriculum; a forecast per class; notifications by mail or push; warnings for colleagues' lessons; the forecast in the Obsidian plugin.

## Capabilities

### New Capabilities

- `lesson-forecast`: a curriculum's forecast and its page, applying it to a course, the forecast showing through in the plan for teachers and students, taking over and going back, the deviation, and the warning about an unprepared lesson.

### Modified Capabilities

- `exam-home`: a new section with the teacher's lessons of the next seven days and what is planned in them, with the warning.
- `mcp-planning-tools`: the forecast can be read and written, switched on for a course, and is part of the plan's answer.

## Impact

- `exam/migrations/046-forecast.sql`: `forecast_lesson`, `forecast_entry`, `curriculum.forecast_per_week`, `course.forecast`, `plan_entry.forecast_entry_id`.
- `exam/forecast.js` (new): reading and writing a forecast; the pure function that lays the rest of a forecast onto a plan (`reached`, the ghost entries, the deviation). `exam/plan-moves.js`: the same moves over an undated row of lessons.
- `exam/plan.js`: `planOf` and `studentPlan` carry the forecast's entries and the deviation; taking over, going back; `nextLessonOf` carries the forecast and the warning. `exam/home.js`: the teacher's lessons of the next seven days.
- `exam/routes-plan.js`: the forecast's page `/exam/curricula/:id/forecast` and API, the take-over and go-back routes. `exam/undo.js`: a change of a forecast.
- `exam/references.js`: a forecast's entries as one more place a path is stored (listed with the curriculum's).
- `exam/client/plan.js`: the grid over a forecast, ghost entries and their actions, the deviation line. `exam/client/curriculum.js`: the link to the forecast. `exam/client/classes.js`: the switch on the course page, the warning at the next lesson, the start page's section.
- `exam/mcp-tools/planning.js`: `get_forecast`, `set_forecast`; `get_lesson_plan` and `update_course` extended; the server instructions.
- `skills/generate-forecast/` (new core skill).
- `css/exam.css`, `i18n/en.json`, `i18n/de.json`.
- `test/`: unit checks for the laying and the deviation, storage and rights, MCP, browser checks of the forecast page, the ghosts for teacher and student, the tile and the warning; the layout measured in Firefox as well.
- `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`.
- No new dependency and no new deployment variable.
- Downstream (secureLectures, after deployment, not a task of this change): derive or transfer the forecasts of `4-WMC-forcast` and `5-WMC-forcast` with the skill, switch them on per course, retire the two files.
