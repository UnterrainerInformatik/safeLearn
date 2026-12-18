## Context

See proposal.md for the motivation. What the design builds on:

- `course_lesson` (migration 043) holds a course's lessons as teacher, weekday and period, with an optional display name. `datedLessons(db, resolved, from, to, periods, people)` in `exam/calendar.js` answers them per date with `cancelled` and `cancelledBy` (school-calendar D8); it is the one answer to "does this lesson take place?".
- A school year has `starts_on`, `summer_starts_on` and `ends_on`. On htl.dev, `WMC` of `4bhif` has three lessons, all on Monday (periods 1, 4 as `1POSEVS`, 5), which is exactly the three columns of the hand-made table; the tables of the other classes have two to three columns.
- The files this replaces, read on 2026-12-18 in the secureLectures corpus: `lesson-plans/WMC Curriculum 4th Year.md` is two semesters of `###` blocks, each a list of wiki links with an occasional prefix (`HW -`, `EX -`), a trailing remark, an alternative ("A or B only") and `---` between topic areas. `4BHIF/26-27 - 4BHIF - WS.md` is one row per week; a cell is one or several links, each with a free remark before or after ("bis Contexts", "Teil 2", "Korrektur HÜ: …"), or plain text; `FERIEN`, `FREI` and `TEST` are typed into the first cell; the Info column holds homework handed out and due.
- Paths into the corpus are stored as paths (`handoutPath`, `handoutResolves` in `exam/handout.js`), listed by `corpusFiles(className)` for the picker, and repaired through `exam/references.js`, whose `places` table names every stored path. The corpus moves often (three reorganisations in December 2026).
- Rights come from `classScope`; a record of another class is answered as not found. `teacherPage` gates teacher pages, `requireStudent` the student's.
- A change a teacher can take back goes through `exam/undo.js`: the state before is kept for 60 seconds under a one-use token; `withTimeOff` is the pattern for "restore a set of rows, refuse when they changed since".
- Every field saves as it changes; there is no save button in the module. Gerald reads the pages in Firefox; the harness is Chromium only.
- Decided with Gerald on 2026-12-18: a curriculum is a record of its own that courses choose; the curriculum has a UI editor as well as MCP; students get a page per course, not a new start page; no stored preference for theory or practice.

## Goals / Non-Goals

**Goals:**

- Nothing the server knows is typed again: weeks, dates, time off, tests, homework.
- Moving a plan is one gesture with a predictable result, and no gesture can lose an entry.
- One read model for the teacher's grid, the students' page, the course page's next lesson and MCP, so that the forecast (next change) has one place to shine through.
- Stored paths survive a reorganisation of the corpus by the mechanism handouts already use.

**Non-Goals:**

- Live collaboration. Two teachers editing the same plan see each other's changes on the next load; each write is small and checked on the server.
- Reflowing a plan by itself when the calendar or the timetable changes. The server flags, the teacher pushes.
- Parsing Markdown tables in the server. The transfer is an LLM's work over MCP.
- A general rich-text cell. An entry is a page with a note, or a line of text.

## Decisions

### D1: A curriculum is three plain tables without a year

| table | columns |
|---|---|
| `curriculum` | `id`, `name` (1–80, unique `COLLATE NOCASE`) |
| `curriculum_block` | `id`, `curriculum_id` (cascade), `semester` (1 or 2), `position`, `title` (1–80) |
| `curriculum_item` | `id`, `block_id` (cascade), `position`, `kind` (`page`, `text`, `divider`), `path` (set for `page` only), `text` (the note of a page, up to 200, nullable; the line of a text, 1–200; `NULL` for a divider) |

No closed-year triggers: a curriculum has no path to `school_year`. `course.curriculum_id` is nullable with `ON DELETE SET NULL`; `course.info_page` is a nullable path. `copyCourse` copies neither.

The prefixes of the Markdown file (`HW -`, `EX -`) are not stored: the kind is read from the page's name by `material-names.js` at read time, so it follows a rename. An alternative ("A or B only") becomes two items, the second with the note "alternative" — a structure for alternatives would serve four lines of one file.

*Alternative considered:* an item as a line of Markdown with wiki links, as today. It would keep every nuance, but a link by name breaks silently when a second page of that name appears, cannot be repaired by `exam/references.js`, and cannot be ticked as planned without parsing. Stored paths are what the module does everywhere else.

*Alternative considered:* a curriculum per course, copied to parallel classes and the next year. Rejected by Gerald: three copies to maintain.

Positions are dense integers rewritten in one transaction per move; a block holds tens of items.

### D2: An entry is stored on a date and a period, not in a sequence

`plan_entry`:

| column | |
|---|---|
| `id` | |
| `course_id` | cascade |
| `date` | ISO date; for a week's note the Monday of the week |
| `period` | the period number; `NULL` for a week's note |
| `position` | order within the lesson or the week's notes |
| `path` | the page, or `NULL` for a text |
| `text` | the note of a page (nullable) or the text (1–200) |
| `item_id` | the curriculum item it was made from, `ON DELETE SET NULL` |
| `continued` | 0 or 1 |

`plan_held (course_id, date, period)` with the time and the teacher who marked it. Both tables get the closed-year triggers through `course_id`, as `course_lesson` has them.

A lesson is not a row; it is what `datedLessons` computes. An entry therefore survives everything that happens to its lesson: cancelled (the lesson is still computed, `cancelled: true`), unticked in the timetable or its period no longer configured (no lesson is computed, the entry is an orphan; ticking the lesson again puts it back in its cell). This is the property the spec's "an entry SHALL never be lost" asks for, and it costs nothing.

*Alternative considered:* a sequence per column that is laid onto the dated lessons at read time, so that a new day off reflows the plan by itself. It is the right model for the forecast, which counts in teaching weeks. For a class's plan it is wrong: a held lesson must not move, a colleague's day off entered for the school would silently shift what every class planned, and Undo would have to span features. The plan is dated; pushing is an explicit act.

Writes check that the date and period are a dated lesson of the course (`datedLessons` for that one day), except that moves may read orphans and cancelled lessons as sources.

### D3: One read model, two projections

`exam/plan.js` `planOf(db, course, periods, { from, to, people })` answers:

- `columns`: the distinct weekday and period of the course's lessons, each with `title` (the distinct display names, the subject when none) and `teachers`;
- `weeks`: per Monday from the week of `starts_on` to the week of `ends_on`, with `semester`, `notes`, `homework` (`handedOut` from `homework_handout.visible_from` where a handout is set, `due` from `assessment.held_on`), `sittings` that overlap no lesson, and `lessons`: per column the dated lesson with `cancelled`, `cancelledBy`, `held`, `entries`, `sittings`;
- `orphans`: entries whose date and period are no lesson;
- `next`: the first lesson from now that takes place.

`datedLessons` is called once for the whole year (its limit of 366 days holds a school year). A sitting belongs to a lesson when its window overlaps the period's clock times on that date in Vienna time (`viennaLocal`), so a test over periods 4 to 6 shows in both columns it covers.

The teacher's payload is `planOf` as it is. The student's is built by a second function, `studentPlan(plan, viewer)`, that copies named fields into a new object — it is not the teacher's payload with fields deleted, so a field added later is closed to students until someone opens it. It drops `orphans` and other students' make-ups, replaces a sitting by the test's name, and resolves each page to `{ name, kind, href }` with `href` only when the viewer may read the page: the corpus's own permission check for that request (the function the renderer uses), not `readableByClass`, so time windows and personal roles behave as on the page itself.

A year is at most 44 rows by a handful of columns; the grid is rendered whole, without virtualisation.

### D4: Every move is an assignment of entries to slots, computed on the server

The client sends an intent; `exam/plan-moves.js` (pure, no database) computes the new `(date, period, position)` of every affected entry from the plan's lessons, and `exam/plan.js` applies it in one transaction.

- A **slot** is a dated lesson that takes place and is not held. The **sequence** is the slots of one column in order of date, or of all columns in order of date and period.
- `rotate(sequence, from, to)`: the content of `from` goes to `to`, every slot between takes its neighbour's on the side of `to`. Drag of a lesson: sequence of the column when both are in it, else of all. Drag of a week: `rotate` per column over the slots of the weeks; a column without a slot in the source or the target week is skipped.
- `push(sequence, from)`: content of each slot from `from` on goes to the next; the last slot keeps its own after what arrives. `from` may be a cancelled lesson with content: it is prepended to the sequence as a source only.
- `pull(sequence, from)`: refused unless `from` is empty; each slot takes the next one's content.
- An entry's move sets its lesson and position and renumbers both lessons.

Intents: `PUT /exam/api/courses/:id/plan/move` with `{ kind: "entry" | "lesson" | "week", from, to }` and `PUT …/plan/shift` with `{ from, direction, scope }`. The server recomputes from the stored plan, so a stale page cannot write a stale layout; it answers the changed lessons.

*Alternative considered:* the client computes and sends the new layout. It would make the drop preview trivial, but two code paths (browser and MCP) would have to agree on the rules, and the server would have to validate a layout instead of an intent.

Week notes, sittings and homework are not entries of a lesson and never move.

### D5: Undo restores the course's plan rows

Following `withTimeOff`: `withPlanChange(db, courseId, change)` keeps the course's `plan_entry` and `plan_held` rows before, runs the change, and offers a restore that refuses when the rows are no longer what the change left behind. A course's plan is a few hundred rows; keeping them for 60 seconds is cheap, and one mechanism covers removal, drag, push, pull and "Not finished". Field edits (a note, a week's note text) offer no Undo, as elsewhere. The curriculum editor's removals use the same shape over the curriculum's blocks and items.

### D6: Ticks come from the item and from the page

An item is ticked when an entry of the course has its `item_id`, or — for a page item — the same `path`. The second half makes plans written over MCP and entries added from the picker count, and survives replacing a curriculum over MCP (which gives items new ids). Computed on the client from the two payloads; the panel is not a source of truth.

`set_curriculum` replaces blocks and items by delete and insert; `item_id` of existing entries becomes `NULL` and the path keeps the tick.

### D7: Pages, API and client

| page | gate | |
|---|---|---|
| `/exam/curricula`, `/exam/curricula/:id` | `teacherPage` | `<exam-curricula>`, `<exam-curriculum>` in `exam/client/curriculum.js` |
| `/exam/courses/:id/plan` | `teacherPage`, class scope | `<exam-plan>` in `exam/client/plan.js`, the curriculum panel beside it |
| `/exam/my/courses/:id/plan` | student on the class's roster | the same grid component in its read-only mode, fed by `GET /exam/api/my/courses/:id/plan` |

The grid is a `<table>` with a sticky head and a sticky first column on wide screens; at a phone's width CSS turns each row into a block (the cells carry their column's name as a label), which is also the students' phone layout. The chosen lesson is a roving `tabindex`; the arrow keys move it.

Dragging: `exam/client/tree-drag.js` handles pointer drags over a tree with a drop indicator; the grid needs the same over cells. A sibling `exam/client/grid-drag.js` takes `sourceOf`, `targetAt`, `drop` in the same shape, so the curriculum editor (a list) and the grid share it. Pointer events only, no HTML5 drag and drop: it behaves the same in Firefox and Chromium and works with touch. Keyboard moves are separate key handlers that send the same intents.

The page picker is `pickHandout`, extended by a mode in which several files can be ticked; its "the class can read this already" warning is switched off here, where being readable is the point. For a curriculum, which has no class, the list comes without the `classReadable` flag.

The info page is rendered on the server by the corpus's own render pipeline for the request, as an embed is, and inserted below the grid; a reader without permission gets an empty fragment. No iframe.

UI words: English "Curriculum" and "Lesson plan", German "Lehrplan" and "Stundentabelle" (Gerald's words for the two files).

### D8: The next lesson is one function

`nextLessonOf(db, course, username, at, periods)`: the first dated lesson of that teacher from `at` on that takes place, with its entries — `datedLessons` for the days ahead in steps, stopping at the year's end. `getCourse` carries it as `nextLesson`, so the course page and `get_course` show the same. The start page's tile (next change) will call it per course.

### D9: MCP tools

New file `exam/mcp-tools/planning.js`:

| tool | |
|---|---|
| `list_curricula`, `get_curriculum` | read |
| `set_curriculum` | write; whole curriculum, creates without `curriculumId` |
| `delete_curriculum` | destroys; named among the tools that cannot be undone |
| `get_lesson_plan` | read; `courseId`, optional `from`, `to` |
| `set_lesson_plan` | write; `lessons: [{ date, period, entries, held? }]`, `weeks: [{ monday, notes }]`; all or nothing |
| `shift_lesson_plan` | write; `date`, `period`, `direction`, `scope` |

`update_course` gains `curriculumId` and `infoPage` (each `null` to remove); `get_course` gains `curriculum`, `infoPage`, `nextLesson`. The tools call the services the routes call, through `exam/actions.js` where a route and a tool share a wrapper. The server instructions get a paragraph: read the plan before writing it, show the teacher what a write or shift will change, and that `set_lesson_plan` replaces the entries of every lesson it names.

No tool for single drags: an LLM that wants to move content reads the plan and writes the lessons, or shifts.

### D10: References

`exam/references.js` gets three more places: `curriculum` (grouped by curriculum and path), `plan` (grouped by course and path, open years only, scoped by `visibleRecord` like the others) and `course-info`. A correction of a group is one `UPDATE … WHERE path = ?` within the curriculum or the course. The references page and `check_references` / `correct_handout_path` take the new kinds without a change of their own shape.

## Risks / Trade-offs

- [The change is large: two editors, a grid with drag, a students' page, seven tools] → The task groups are ordered so that each ends in something checkable (storage and arithmetic with unit checks before any UI; the read-only grid before filling; filling before moving). The arithmetic of D4 is pure and carries the scenarios of the spec as unit checks, so the browser checks only have to prove the gestures.
- [A push across all columns moves theory into a practice teacher's lesson] → Accepted with Gerald: the column push is the default action, the all-columns push the second; dragging corrects. The kind is visible on every entry.
- [A wrong push rewrites a semester] → One click of Undo for 60 seconds; after that, pull back from the same lesson is its inverse unless the year's last lesson had content. The nightly backup of the exam database is the last resort.
- [Two teachers change the plan at once] → Intents are recomputed on the server from the stored state; a stale page at worst moves something the user did not see, and the answer redraws the changed lessons. Undo refuses when the rows changed since.
- [Students read the titles of pages they may not open yet, and the names of planned tests] → Intended: the Markdown table shows the same today, and reading ahead is the point. Content stays behind the page's own permissions.
- [`datedLessons` over a whole year on every load] → A course has a handful of lessons and a year some hundred time-off entries; measured need before caching. The students' page is the hot path; if it shows, cache per course until a write to `plan_entry`, `course_lesson` or `time_off`.
- [Drag in a wide table is hard to hit on a touch screen] → Every drag has a menu or key equivalent (push, pull, move by keyboard); the students' page has no drag.
- [The picker lists the whole corpus without a class filter] → It does today for handouts; the search field narrows it.

**Deviation found while applying:** `course.curriculum_id` and `plan_entry.item_id` carry no foreign key. A key with `ON DELETE SET NULL` would update rows of a closed year when a curriculum or an item goes, and the closed-year triggers refuse that, so deleting a curriculum used by any closed year's course would fail. The services clear the open years' references themselves; a closed year keeps an id that names nothing, which reads as "no curriculum" and "no item".

## Migration Plan

1. Migration 045 only adds tables and two nullable columns; every course starts without curriculum, info page and entries. Nothing existing reads them.
2. Deploy safeLearn, merge into secureLectures as usual.
3. In secureLectures, with an LLM over MCP (not part of this change's tasks): `set_curriculum` for the three curricula; the teachers who have not yet entered their lessons do so; `set_lesson_plan` per class from the running Markdown table, lessons before the transfer marked as held; choose curriculum and info page per course. Then move what the class files hold below the table into an info page per course, delete the tables, and repoint links (`check_references`). `CONVENTIONS.md` of the instance says where info pages lie.
4. Rollback: revert the code; the tables stay and are ignored. The Markdown files are only removed once the transfer is checked, so nothing is lost before then.

## Open Questions

- Whether the students' plan should replace `/exam/my` as their landing page — to be decided once it is in use; nothing here depends on it.
- Whether a teacher preference for theory or practice is needed after all — only use will tell; the entry's kind and the lesson's teachers are both in the read model, so a later mark or rule needs no new storage beyond the preference itself.
