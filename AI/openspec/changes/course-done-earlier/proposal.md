## Why

A curriculum belongs to no class and no year, so it cannot say that one class already did a part of it: `5AHIF` did Kubernetes last year, and its lesson log still plans it, its panel lists it as not planned and its gradebook would tell its competences as not assessed (Gerald, 2026-12-30).

## What Changes

- In a course's lesson log, a block of the curriculum or single items of it can be marked **done earlier**, for this course only, with Undo.
- Such items count as done in the panel, are passed over by the lesson plan that shows through, create no graded work and ask for no test of a slide.
- A competence that only such items would assess counts as **covered earlier** in the course: it is not told as "not assessed yet", and no student misses it.
- The curriculum, its lesson plans and every other course stay as they are.

## Capabilities

### New Capabilities

- `course-done-earlier`: marking parts of a curriculum as done earlier in one course, and what follows from it.

### Modified Capabilities

- `competences`: a new requirement for a competence covered earlier, which the missing assessments and the coverage of a legal competence follow.
- `mcp-planning-tools`: the lesson log's read names what is done earlier; a tool sets it.

## Impact

`exam/migrations/065-course-done-earlier.sql`, `exam/planned-setup.js`, `exam/plan.js`, `exam/forecast.js`, `exam/competences.js`, `exam/gradebook.js`, `exam/guide.js`, `exam/routes-plan.js`, `exam/mcp-tools/planning.js`, `exam/client/{plan,gradebook,competences}.js`, `css/exam.css`, `i18n/*.json`, docs, tests. Builds on `slide-tests` for test slides. The UI work is done with the `impeccable` skill.
