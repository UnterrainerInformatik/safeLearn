## Context

- A curriculum's online test is an item of its own with units (`planned_setup`, `planned_setup_category`); taking over its lesson creates it (`exam/planned.js`).
- `presentationUnits` (`exam/planned-setup.js`) finds a presentation's category of the pool by year, topic folder and unit number; `usableQuestions` lists what a test may ask.
- `course_planned` records what a course created from a planned item, unique per course and path; `assessedBy` (`exam/competences.js`) gives such a column the ticks of its page.
- `categoriesInUse(course)` (`exam/classes.js`) names the categories weighted above 0 %, `onlineTests` among them.
- A sitting's brick is dragged onto another lesson and keeps its offset into the lesson (`lesson-log-tasks`).
- The yellow mark is drawn in the client from the items the page holds (`competence-content-mark`).

## Decisions

- **D1. The mark is the curriculum's.** New table `curriculum_test_slide (curriculum_id, path)`, as ticks are stored: by curriculum and page, the same wherever the page stands, kept when items move or the curriculum is written anew, following a corrected path. Only a `PRES` page can carry it.
- **D2. A slide's question set is derived, never stored.** It is the usable questions of the category `presentationUnits` finds for the page. No category, or no usable question, is "no question set".
- **D3. A test slide is graded work and stays learning content.** For the red mark it counts as content, for the yellow one as graded work. The hint of an unmarked slide is computed from the same data: it carries a competence that no graded work item, online test or test slide of the curriculum carries.
- **D4. Created on a button, never by itself.** Taking over, dropping and holding create nothing. Holding a presentation makes the button appear on its brick; the button stays until the course has a test of that slide. One test per slide and course, by `course_planned` with the slide's path (`state = 'created'`, `kind` the test's). `assessedBy` then gives the test the slide's competences without new code. Every reader of `course_planned` that takes a path for a handed-out page (`gradedHandoutPaths`, the panel's "has", the forecast's `handouts`) is checked so that a slide stays a slide.
- **D5. The next lesson.** The first lesson of the course that takes place after the held entry's lesson and has not ended; a lesson that already holds a sitting is taken as well. The online test opens 5 minutes after its start with 10 minutes to write and the usual start window (`plannedWindow`); named by the slide's title. No such lesson in the year: refused with the reason.
- **D6. Without online tests.** `onlineTests` not in use: an ordinary presentation offers nothing. A test slide offers a short test (20 minutes, 10 minutes after the start) where `shortTests` is in use, else a test where `manualTests` is, named by the slide's title, without a handout. Neither in use: the brick says that the course weighs no test.
- **D7. Marks.** One icon for "test required" beside the kind's tag, with states by shape and words: required, required without a question set (error, `--sl-exam-error`), and in a lesson log tested (check). The hint is a quiet outlined icon. Students see none of it.
- **D8. Undo and removal.** The button's notice offers Undo under the rules of planned graded work (`removeWork`, `refuseInUse`). Deleting the test by any way frees the slide, by the triggers of `course_planned`.
- **D9. MCP.** `get_curriculum` gives each page item `testRequired` and `questions`; `set_curriculum` takes `testRequired`. `get_lesson_log` names the test of a slide on its entry. Creating the test stays with the existing test tools: an assistant can already create a test and a sitting.

- **D10. The overview groups by overlap.** An open competence is one no graded work and no test slide carries. Two unmarked presentations overlap when they share an open competence; a group is a set connected that way, in the curriculum's order, headed by its open competences. Computed in the client from the page's items, like the head's marks, so it follows every tick and mark. Marking one slide closes its competences; what is left of the group is drawn anew, and a slide whose competences are all closed leaves the list. Test slides without a question set stand in a second list below, since they are decided but cannot be tested.

## Risks

- A unit matched by number can be the wrong one when folders are renumbered: the brick's words name the category, so the teacher sees what would be asked.
- More than one question per 1.5 minutes: the existing "too many questions" point of the created test applies.

## Open

- Whether the start page warns about a held test slide without a test. Left out here.
