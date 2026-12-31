## Context

See proposal.md - Why. Today `curriculum` is a name; `curriculum_block`, `legal_competence`, `competence` and `forecast_lesson` each carry a semester (1 or 2) and nothing else on the time axis. A course points at one curriculum and one forecast. htl.dev holds three curricula (`POSE 3`, `WMC 4`, `WMC 5`), seven courses in one open school year and no closed year. A class's name is the only place a grade stands (`5ahif`).

## Goals / Non-Goals

**Goals:**
- One place for the law (grade the regulation names) and one for the school (grade it is taught in), with the difference derived.
- Courses keep working per grade with as little change to the lesson log, lesson plans and gradebook as possible.
- Existing ids survive: items, competences, ticks, forecast entries, plan entries.

**Non-Goals:**
- No rights change and no owner of a curriculum.
- Nothing that reads a student's results of an earlier school year.
- No view over several curricula.

## Decisions

**1. Merge into one curriculum, not a layer above several.** A layer "subject" over `WMC 4` and `WMC 5` would keep every table as it is, but a competence of grade 5 ticked on a page of grade 4 would cross curricula, and `competence_page`, `planned_setup` and `curriculum_test_slide` are all keyed by curriculum. With one curriculum those stay as they are and the grade is one more column.

**2. Three grades, two of them optional.**
- `curriculum_block.grade` NOT NULL: where the block is taught.
- `legal_competence.grade` NOT NULL with its existing `semester`: what the regulation names. `legal_competence.taught_grade` and `taught_semester`, NULL: the school's assignment.
- `competence.grade` NULL: an assignment of its own; its existing `semester` already is the school's.
- The grade a competence is taught in is `competence.grade`, else its legal competence's `taught_grade`, else that one's `grade`. One function in `exam/competences.js` computes it together with the label and the shift, as the label is computed in one place today.

Alternative: derive the taught grade from the blocks whose pages tick the competence. Rejected: phase 3 comes before blocks exist, and a competence ticked in two grades would have no answer. The blocks are instead compared with the assignment and the difference is told on the first page.

**3. Labels `grade.number.place`.** The number of a legal competence runs within its grade, so a new grade moves nothing. Without a legal competence: `grade.–.place`, one rule for every curriculum; the special case "a curriculum without any legal competence labels by place alone" goes.

**4. The grade of a class is read from its name.** No column, no admin page: the leading digit, in one function in `exam/classes.js`. A class without one has no grade, and its courses see the whole curriculum under grade headings. Storing it would need a second truth beside the name that `rename_class` and `create_next_class` would have to keep in step.

**5. What a course takes in is stored like what it did earlier.** A table `course_block (course_id, block_id, by, at)` beside `course_done_earlier`, with the same closed-year triggers and the same clearing when the course's curriculum changes. Alternative: derive it from the lesson log (a block counts once one of its pages is planned). Rejected: the panel's "not planned yet" and the graded work that is created ahead need to know the block before anything of it is planned.

**6. One function says what a course is shown and owes.** `exam/curriculum.js` gets `courseScope(db, courseId)`: the block ids of the course's grade plus those taken in, and from them the item, setup and slide ids. `plan.js`, `planned.js`, `planned-setup.js`, `forecast.js` and `gradebook.js` filter through it instead of reading the whole curriculum. `competences.js` gets `owed(db, courseId)`: competences taught in the grade plus those ticked on the scope's items of blocks taken in. A course without a grade gets everything from both.

**7. Two pages, one route family.** `/exam/curricula/:id` becomes the first page (new client `exam/client/subject.js`); `/exam/curricula/:id/grades/:grade` is the page that exists today, filtered. The first page reuses the competence editing of `exam/client/competences.js` and the brick and drag code of `planning-bricks`; blocks there are bricks without content. The layout is worked out with the `impeccable` skill: grades as columns will not fit a phone, where one grade is shown at a time.

**8. The limit of 24 per grade.** The limit exists for the width of the tick columns, and those are per grade now.

**9. The merge is part of the migration.** A permanent "merge two curricula" tool would be a second way to move every table for a job done once. The migration instead:
- gives every row its grade: from a trailing digit of the curriculum's name, else from the classes of the courses that use it when they agree, else 1;
- for curricula whose names differ only in that trailing digit, keeps the one with the lowest id, renames it to the name without the digit, and moves blocks, legal competences, competences, `competence_page`, `planned_setup`, `curriculum_test_slide` and forecasts to it by updating `curriculum_id`, then repoints `course.curriculum_id` and deletes the emptied curricula;
- renames a single curriculum with a trailing digit the same way (`POSE 3` becomes `POSE`), unless the name is taken;
- where two rows would clash on a unique name (competence, legal competence, forecast, online test title), suffixes the one of the higher grade with ` (5)`, and where two `planned_setup` or `curriculum_test_slide` rows name the same path, keeps the one of the lower grade and repoints `competence_setup`.

## Risks / Trade-offs

- [A course renamed out of its grade loses sight of its blocks] → the grade is read at each request, and the course page names the grade it works on, so the cause is visible.
- [The merge guesses from names] → it runs on a copy of the htl.dev database first (task 1.4), and its result is compared row by row; the nightly backup (`exam/backup.js`) is the way back.
- [A competence assigned to grade 4 whose pages stay in a grade 5 block is owed by grade 4 and assessed by nobody] → the first page tells exactly this case, and the gradebook of grade 4 tells it as not assessed.
- [A lesson plan of grade 5 that holds Kubernetes shows it through in a course that has not taken the block in] → the entry is shown as any entry; only the panel's count and the graded work follow the taking in. Taking in is offered on the entry when its block is not in scope.
- [The first page grows wide with five grades] → columns only for grades and semesters that hold something, and one grade at a time on narrow screens.

## Migration Plan

1. `066-curriculum-grades.sql` adds the columns and `course_block`, fills the grades and merges, in one transaction.
2. Deploy to htl.dev after a backup; check the three curricula by `list_curricula` and `get_curriculum`.
3. On htl.dev, with Gerald: assign the Kubernetes competences to grade 4, move the block `Kubernetes` to grade 4, and take it in for the grade 5 courses that teach it this year.
4. Rollback: restore the backup and deploy the previous image.

## Open Questions

- Which words the pages use in German for "brought forward", "moved back" and "taken in" (proposal: "vorgezogen", "später", "übernommen"); settled with the UI work.
