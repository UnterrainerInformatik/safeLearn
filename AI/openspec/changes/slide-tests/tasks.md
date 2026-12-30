## 1. Data and server

- [ ] 1.1 `exam/migrations/064-slide-tests.sql`: `curriculum_test_slide`, removed with the curriculum
- [ ] 1.2 `exam/planned-setup.js`: set and read the mark, a slide's question set, the mark following a corrected path and a rewritten curriculum
- [ ] 1.3 `exam/curriculum.js`, `exam/forecast.js`: `testRequired`, `questions` and the hint's competences on page items and lesson plan entries; the count of test slides without questions
- [ ] 1.4 `exam/planned.js`, `exam/plan.js`: the next lesson, creating the online test or the offline one, `course_planned` by the slide's path, Undo; readers of `course_planned` keep a slide a slide
- [ ] 1.5 `exam/routes-plan.js` and the curriculum's routes: the mark, the button
- [ ] 1.6 `exam/mcp-tools/planning.js`: the fields in `get_curriculum`, `set_curriculum`, `get_lesson_plan`, `get_lesson_log`

## 2. Pages (with `impeccable`)

- [ ] 2.1 Curriculum: the mark, the error, the hint with its action, the toggle in the brick's menu, the count above the semesters, the head's marks following
- [ ] 2.1a Curriculum: the section "Still to assess" below the semesters, groups by overlap, the box per slide, test slides without questions, folded state
- [ ] 2.2 Lesson plan: mark and error on presentation entries and in the panel
- [ ] 2.3 Lesson log: mark, error, tested; the button on a held presentation, its notice with Undo; the offline variants and "no test weighed"
- [ ] 2.4 Texts in both catalogs, help of the three pages

## 3. Docs

- [ ] 3.1 `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`, MCP descriptions

## 4. Checks

- [ ] 4.1 Unit tests: mark, question set, next lesson, weights, competences of the created test, Undo, `course_planned` readers
- [ ] 4.2 Browser tests: the overview's groups and their change on marking, the three pages, the button, moving the brick, online tests off, a student sees nothing
- [ ] 4.3 MCP tests; layout in Firefox
