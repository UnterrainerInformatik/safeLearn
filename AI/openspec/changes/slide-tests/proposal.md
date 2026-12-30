## Why

Gerald follows most presentations with a short online test in the next lesson, which assesses the competences ticked on the slides. The curriculum has no place for that habit: only an online test added as an item of its own counts as graded work, so competences that are in fact tested show the yellow mark "no graded work", and each test is assembled by hand (2026-12-30).

## What Changes

- A presentation of a curriculum can be marked **test required**, for every class. Such a **test slide** counts as graded work for its competences.
- A presentation that is no test slide but carries a competence nothing else assesses is hinted as such, with one click to make it a test slide.
- A test slide whose unit has no usable question in the pool is marked as an error, on the curriculum's page, in a lesson plan and in a lesson log.
- Test slides are marked in the curriculum, in every lesson plan and in the lesson log, there with whether this course has tested them.
- In a lesson log, a presentation marked as held offers **Test in the next lesson**: an online test of all usable questions of its unit, opening 5 minutes after the start of the course's next lesson. Its brick is moved like any test's, which moves its date. Nothing is created before the slide is held.
- The button needs online tests to be weighted above 0 % in the course. Without that, a test slide offers a short test or a test instead, whichever the course weighs.
- Below the semesters the curriculum's page lists the presentations whose competences nothing assesses yet, those that overlap in one group, each to be marked as test required there. It is the overview for planning a test or seeing which online tests are needed.
- The existing online test items of a curriculum stay, for tests over several units.

## Capabilities

### New Capabilities

- `slide-tests`: test slides, their marks, and the test created from a held presentation.

### Modified Capabilities

- `curriculum`: a test slide counts as graded work for the marks in the head of the competence columns; a section below the semesters lists the presentations still to assess.
- `mcp-planning-tools`: the curriculum's read and write name test slides; the lesson log's read names the test of a slide.

## Impact

`exam/migrations/064-slide-tests.sql`, `exam/planned-setup.js`, `exam/planned.js`, `exam/plan.js`, `exam/curriculum.js`, `exam/forecast.js`, `exam/competences.js`, `exam/routes-plan.js`, `exam/mcp-tools/planning.js`, `exam/client/{curriculum,plan,competences,planned}.js`, `css/exam.css`, `i18n/*.json`, `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`, tests. The UI work is done with the `impeccable` skill.
