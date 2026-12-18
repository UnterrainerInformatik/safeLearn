## 1. Storage

- [x] 1.1 `exam/migrations/045-curriculum-and-plan.sql`: `curriculum`, `curriculum_block`, `curriculum_item` as in D1 with their checks (name and title lengths, `semester` 1 or 2, `kind` one of three, `path` only for a page, text lengths); `course.curriculum_id` (`ON DELETE SET NULL`) and `course.info_page`; `plan_entry` and `plan_held` as in D2 with their checks, indexes on `course_id` and on `path`, and the closed-year insert, update and delete triggers through `course_id`
- [x] 1.2 `exam/curriculum.js`: list (with item counts and the using courses of a year), read (kinds from `material-names.js`, `dead` from `handoutResolves`), create, rename, delete; add, rename, move and remove a block; add (several pages at once), change, move and remove an item; `setCurriculum` replacing the whole content in one transaction with every refusal collected, each with its own `exam.errors.curriculum.*` key
- [x] 1.3 `exam/classes.js`: `updateCourse` takes `curriculumId` and `infoPage` (a corpus path that resolves, or `null`) within the class scope; `getCourse` answers `curriculum` and `infoPage` with `dead` and whether the class can read it; `copyCourse` copies neither
- [x] 1.4 Unit checks in `test/exam-curriculum.test.js`: every scenario of "A curriculum is a named record outside the school year" and "A course uses one curriculum"; positions stay dense after moves; deleting a curriculum leaves courses without one and plan entries untouched; closing a year leaves curricula editable

## 2. The plan's read model

- [x] 2.1 `exam/plan.js` `planOf` as in D3: columns from the course's lessons, weeks from the year's first to its last with their semester, dated lessons through one call of `datedLessons`, entries, held marks, week notes, orphans, the next lesson
- [x] 2.2 Derived rows: homework handed out (`homework_handout.visible_from`, only with a handout) and due (`assessment.held_on`); sittings of the course's tests assigned to the lessons their window overlaps in Vienna time, else to the week
- [x] 2.3 `studentPlan(plan, viewer)`: the whitelisted projection of D3 — first sittings and the viewer's own make-ups by name, pages as `{ name, kind, href }` with `href` only where the corpus's permission check lets this request read the page, the homework's handout link only while `servableHomeworkHandout` serves it, no orphans
- [x] 2.4 `nextLessonOf` (D8) and `getCourse` carrying `nextLesson`
- [x] 2.5 Unit checks in `test/exam-plan.test.js`: the scenarios of "The plan's page shows the school year as a grid" that are data (columns, two teachers in one lesson, a cancelled week, one cancelled lesson, a test over two lessons, homework in two weeks), the orphans after unticking a lesson and their return after ticking it again, the student's projection field by field, the next lesson across the Christmas break and for a teacher without lessons

## 3. Writing the plan

- [x] 3.1 `exam/plan.js`: add an entry (page with note, text, from a curriculum item), change its note or text, reorder within a lesson, remove; week notes likewise; every write checks the dated lesson, the class scope and the open year, with `exam.errors.plan.*` keys
- [x] 3.2 `exam/plan-moves.js`, pure: slots and sequences, `rotate`, `push`, `pull` and the move of one entry as in D4
- [x] 3.3 `exam/plan.js`: `movePlan` (entry, lesson, week) and `shiftPlan` (push, pull; column, all) applying 3.2 in one transaction and answering the changed lessons; `setHeld`; `continueEntry` ("Not finished": the next slot taught by a teacher of the entry's lesson)
- [x] 3.4 `setLessonPlan` for MCP: the named lessons' entries replaced, week notes and held marks, all or nothing with every refusal collected
- [x] 3.5 `exam/undo.js`: `withPlanChange` and `withCurriculumChange` (D5)
- [x] 3.6 Unit checks: every scenario of "Entries, lessons and weeks are moved by dragging", "Everything from a lesson on is shifted by one lesson" and "A lesson is marked as held, and an unfinished entry continues in the next" against `plan-moves.js` and the storage; no move changes the number of entries; push followed by pull is the identity when the last slot was empty; Undo after each kind of change and refused after a second change

## 4. Routes

- [x] 4.1 `exam/routes-plan.js`, mounted in `exam/index.js`: the curricula API (list, read, create, patch, delete; blocks and items; move) for teachers; the plan API of a course (`GET`, entries, week notes, `PUT …/move`, `PUT …/shift`, held, continue) with the class scope, each change through `offerUndo` where D5 says so
- [x] 4.2 The pages `/exam/curricula`, `/exam/curricula/:id` and `/exam/courses/:id/plan` behind `teacherPage`, with the module's bar at the course's year, class and course
- [x] 4.3 `GET /exam/api/my/courses/:id/plan` and the page `/exam/my/courses/:id/plan` for a student on the class's roster in an open year, not found otherwise; the info page rendered through the corpus's render pipeline for the request and inserted below the grid (D7)
- [x] 4.4 The corpus file list for the picker without a class (curricula) beside the existing one per course
- [x] 4.5 Checks: the rights of every route for a teacher of the class, a teacher outside it, an admin and a student; a student of another class; a closed year; the info page for a reader who may and who may not read it

## 5. Curriculum pages

- [x] 5.1 `exam/client/grid-drag.js`: pointer-event dragging with a drop indicator in the shape of `tree-drag.js` (`sourceOf`, `targetAt`, `drop`), usable for a list and for table cells
- [x] 5.2 `exam/client/handout-picker.js`: a mode that ticks several pages and returns them in the picker's order, without the "already readable" warning
- [x] 5.3 `exam/client/curriculum.js`: `<exam-curricula>` (the list with counts, creating, the empty state) and `<exam-curriculum>` (semesters, blocks, items with kind, link, note field and dead mark; adding pages, text and dividers; renaming through `saveStatus`; removing with Undo; deleting with the confirmation that names the courses)
- [x] 5.4 Reordering blocks and items by dragging (5.1) and by keyboard on the handle, with the focus kept
- [x] 5.5 `exam/client/classes.js`: on the course page the curriculum choice, the info page (pick, remove, dead mark, "the class cannot read this page"), the link to the plan, and the link to the curricula from the start page

## 6. The plan page

- [x] 6.1 `exam/client/plan.js`: `<exam-plan>` read-only first — the table of D7 with semester headings, week rows, column heads, entries with kind and link, cancelled cells and bands, held cells, tests, the Info column, the current week highlighted and scrolled into view, the next lesson marked, the empty states (no lessons, no periods)
- [x] 6.2 The curriculum panel: blocks and items, ticks with the number of lessons (D6), folding remembered per user, the choice of a curriculum for a course without one
- [x] 6.3 Filling: the chosen lesson (roving focus, arrow keys), click and Shift-click on an item, the cursor's advance to the next empty slot; in a cell the picker, a text entry, the note field through `saveStatus`, reordering, removing with Undo; the week's notes in Info
- [x] 6.4 Moving: dragging an entry, a lesson by its handle and a week by its handle (5.1) with the drop indicator; the keyboard equivalents; each sending the intent of D4 and redrawing the answered lessons, with the Undo notice
- [x] 6.5 The lesson's menu: push and pull back from here, for the column and for all columns; mark as held and take it back; "Not finished" on an entry
- [x] 6.6 Content on cancelled lessons (the mark, the count above the grid with the jump to the first) and the list of entries without a lesson, draggable and removable
- [x] 6.7 The read-only mode for a closed year and for students: no panel, no handles, no fields, links as the payload gives them; the info page below
- [x] 6.8 The course page's "Your next lesson" from `nextLesson`, with "nothing planned" and the link to the week
- [x] 6.9 `exam/routes-attempts.js`: `/exam/my` links the plan of each of the student's courses that has lessons

## 7. Styles and words

- [x] 7.1 `css/exam.css`: the grid with sticky head and first column, the panel beside it, entries with their kind, the marks for cancelled, held, current week, next lesson, continued and dead (none by colour alone), drop indicators, the block layout at a phone's width, light and dark, visible focus
- [x] 7.2 i18n keys in `i18n/en.json` and `i18n/de.json` (BabelEdit, same keys): the curricula pages, the plan ("Lesson plan" / "Stundentabelle", "Curriculum" / "Lehrplan"), the menus, the notices, the accessible names of cells and handles, and the refusals of 1.2 and 3.1

## 8. References

- [x] 8.1 `exam/references.js`: the places `curriculum`, `plan` and `course-info` grouped as in D10, listed within the session's scope and corrected in one statement per group
- [x] 8.2 The references page and `check_references` / `correct_handout_path` show and take the new kinds, with links to the curriculum, the plan and the course page
- [x] 8.3 Checks in `test/exam-references.test.js`: the two new scenarios of the `corpus-references` delta, a plan of a closed year not listed, a teacher outside the class not offered the course's row

## 9. MCP

- [x] 9.1 `exam/mcp-tools/planning.js`: `list_curricula`, `get_curriculum`, `set_curriculum`, `delete_curriculum`, `get_lesson_plan`, `set_lesson_plan`, `shift_lesson_plan` as in D9, with their descriptions
- [x] 9.2 `exam/mcp-tools/school-year.js`: `update_course` takes `curriculumId` and `infoPage`; `get_course` carries `curriculum`, `infoPage` and `nextLesson`
- [x] 9.3 `exam/mcp-tools/index.js`: the tools among those that read, change and cannot be undone, and the paragraph on planning in the server instructions; the MCP page's text
- [x] 9.4 Checks in `test/mcp-tools.test.js`: every scenario of the `mcp-planning-tools` spec

## 10. Verification

- [x] 10.1 Browser check, curricula: creating, adding three pages at once, dragging an item into another block, reordering by keyboard, removing a block with Undo, a dead item, deleting a curriculum in use
- [x] 10.2 Browser check, grid: the columns and weeks of a course, the Christmas band, a cancelled cell, a test over two lessons, homework in Info, the highlighted week in view, the empty states
- [x] 10.3 Browser check, filling: three clicks fill three lessons and tick three items, Shift-click, the cursor across the holidays, a note that survives a reload, removing with Undo, a week's note
- [x] 10.4 Browser check, moving: an entry dragged to another lesson, a lesson dragged within its column and across columns, a week dragged, a held lesson passed over, push in a column and across all, pull back, content on a cancelled lesson pushed on, Undo, the keyboard move, an orphan put back
- [x] 10.5 Browser check, students: the whole year read-only for a student of the class, a page without a link, the homework's handout link, the info page below and its absence without permission, not found for another class, the link on `/exam/my`
- [x] 10.6 Browser check, course page: curriculum choice, info page, the next lesson and "nothing planned"
- [x] 10.7 Measure the teacher's grid with the panel at 1440 × 900 and the students' page at 390 px headless in Firefox against the real CSS, light and dark; no sideways scroll on the phone
- [x] 10.8 Run the affected checks while working; ask Gerald before the full `npm test` at the end

## 11. Documentation

- [x] 11.1 `docs-exam-module.md`: curricula, the lesson plan, filling, moving and shifting, held and "Not finished", the students' page and the info page; `docs-mcp.md`: the seven tools and the two new fields of `update_course`, with the transfer of an existing Markdown plan as the worked example
- [x] 11.2 `AI/architecture.md`: migration 045, `exam/curriculum.js`, `exam/plan.js`, `exam/plan-moves.js`, `exam/routes-plan.js`, `exam/client/curriculum.js`, `exam/client/plan.js`, `exam/client/grid-drag.js`, the new feature rows for teachers and students, the routes
