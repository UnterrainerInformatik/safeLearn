## 1. Data and server

- [x] 1.1 `exam/migrations/064-slide-tests.sql`: `curriculum_test_slide`, removed with the curriculum
- [x] 1.2 `exam/planned-setup.js`: set and read the mark, a slide's question set, the mark following a corrected path and a rewritten curriculum
- [x] 1.3 `exam/curriculum.js`, `exam/forecast.js`: `testRequired`, `questions` and the hint's competences on page items and lesson plan entries; the count of test slides without questions
- [x] 1.4 `exam/planned.js`, `exam/plan.js`: the next lesson, creating the online test or the offline one, `course_planned` by the slide's path, Undo; readers of `course_planned` keep a slide a slide
- [x] 1.5 `exam/routes-plan.js` and the curriculum's routes: the mark, the button
- [x] 1.6 `exam/mcp-tools/planning.js`: the fields in `get_curriculum`, `set_curriculum`, `get_lesson_plan`, `get_lesson_log`

## 2. Pages (with `impeccable`)

- [x] 2.1 Curriculum: the mark, the error, the hint with its action, the toggle in the brick's menu, the count above the semesters, the head's marks following
- [x] 2.1a Curriculum: the section "Still to assess" below the semesters, groups by overlap, the box per slide, test slides without questions, folded state
- [x] 2.2 Lesson plan: mark and error on presentation entries and in the panel
- [x] 2.3 Lesson log: mark, error, tested; the button on a held presentation, its notice with Undo; the offline variants and "no test weighed"
- [x] 2.4 Texts in both catalogs, help of the three pages

## 3. Docs

- [x] 3.1 `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`, MCP descriptions

## 4. Checks

- [x] 4.1 Unit tests: mark, question set, next lesson, weights, competences of the created test, Undo, `course_planned` readers
- [x] 4.2 Browser tests: the overview's groups and their change on marking, the three pages, the button, moving the brick, online tests off, a student sees nothing
- [x] 4.3 MCP tests; layout in Firefox
