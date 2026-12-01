## Context

The winter share lives in `course.winter_share`. Migration `004-assessment-columns.sql` added the column as `INTEGER NOT NULL DEFAULT 50 CHECK (winter_share BETWEEN 0 AND 100)`. The value is also defaulted in code: `createCourse(db, classId, { …, winterShare = 50 })` in `exam/classes.js`. That function is the only production path that inserts a course, and it always writes `winter_share` explicitly. The bar's `course-new` dialog and `POST /exam/api/classes/:id/courses` send no share, so they get the code default. `copyCourse` (year change) calls `createCourse` with the source's `winterShare`.

The column's SQL default is read in two places only. The first is the migration itself, which gave rows that existed before 004 the value 50. The second is the test fixtures that insert raw `INSERT INTO course (id, class_id, subject, weights)` rows.

## Goals / Non-Goals

**Goals:**
- A course created without a share gets 40 %.
- No stored share changes.

**Non-Goals:**
- Rewriting the share of existing courses, or offering a "reset to default" action.
- Showing the default anywhere in the UI beyond the value a new course already displays.

## Decisions

**D1 — The default lives in code only: `createCourse` defaults to 40, and the SQL column keeps `DEFAULT 50`.**
SQLite cannot change a column's default with `ALTER TABLE`. Changing it means the twelve-step rebuild: create `course_new`, copy the rows, drop `course`, rename, recreate the indexes. That rebuild has to run with foreign keys off, because `course` is referenced by the gradebook, tests, sittings and more. It would buy nothing: no production insert relies on the column default. *Alternative considered:* a migration `029-course-winter-share-default.sql` that rebuilds `course` with `DEFAULT 40`. It was rejected for its risk and because the result would be unused. The mismatch is documented in a comment at `createCourse` so nobody mistakes the SQL default for the effective one.

**D2 — Existing courses keep their stored share.**
Year proposals are computed on read, so rewriting `winter_share` would silently move year grades that teachers and students have already seen. That includes courses in a running year. *Alternative considered:* an `UPDATE course SET winter_share = 40 WHERE winter_share = 50`. It was rejected because it cannot tell an untouched default from a share a teacher set to 50 on purpose.

**D3 — `copyCourse` keeps copying the source's share.**
A copy continues a course its teacher already configured, and the year-change spec promises "the same language, weights and winter share". *Alternative considered:* copies get the new default of 40. That would make the default spread one year faster, but it would override a teacher's deliberate choice and break the year-change spec's promise. If 50 was never chosen on purpose, the teacher changes it once on the copied course.

**D4 — Tests that depend on the old default state 50 explicitly instead of recomputing their expectations for 40.**
The year-grade tests check the formula with numbers like `(0.94 + 0.70) / 2`. Setting the fixture's share to 50 keeps those expectations self-explanatory. One test, the default check, moves to 40.

## Risks / Trade-offs

- [The SQL default (50) and the effective default (40) disagree] → A comment at `createCourse` and in this design. A future insert path that bypasses `createCourse` would silently get 50, but every course goes through `createCourse` today.
- [Teachers expect "the new default" on courses copied at the next year change] → By design (D3). The course page shows the share, and it is one field to change.

## Migration Plan

Code-only. Deploying it changes nothing for stored data. Rolling back restores the 50 default for courses created afterwards, and courses created at 40 in the meantime keep 40.
