## Why

A planned homework becomes a real homework of the course when its lesson is taken over from the lesson plan. Short tests, tests, projects and online tests do not: their pages arrive in the lesson log as plain links, and the teacher creates the real thing by hand elsewhere. Nothing says which of them still needs something, so it is found out on the day.

The curriculum's panel beside the lesson log has two gaps of its own. It says in how many lessons an item is planned, but not in which. And a click puts an item at the end of the chosen lesson, which is easily not the lesson the teacher is looking at.

Gerald decided the points below on 2026-12-22.

## What Changes

**The panel**

- **An item shows where it is used.** A click unfolds the lessons that hold it, with their dates. A click on a date scrolls there and chooses the lesson. Pointing at an item lights up all its bricks in the grid, as a homework's two bricks do today.
- **BREAKING: items are dragged in, a click no longer adds.** An item lands exactly where it is dropped. Shift + click goes. The unfolded list offers "Add to the chosen lesson", for the keyboard and for phones. Both hold on the lesson log and on the lesson plan's page.

**Graded work**

- **The curriculum's red items are the planned graded work.** An item with a page of kind HW, STST, MTST or PROJ is a planned homework, short test, test or project. It always has its file, the template of its paper, which may still be empty.
- **An online test is a planned item without a file.** It names units, each by a category of the question pool.
- **Settings stand once, in the curriculum:** template repository, duration, a project's length. They hold for every class.
- **Taking over, or dropping into the lesson log, creates the real thing at once,** without a dialog:
  - homework: as today;
  - short test: lesson start + 10 minutes, 20 minutes long;
  - online test: lesson start + 5 minutes, 10 minutes long, with all usable questions of its units;
  - test: from the lesson's start to the end of the consecutive lessons;
  - project: planned start in the lesson, due 4 weeks later.
- **An icon says "ready" or "still to configure",** in the curriculum, the lesson plan and the lesson log. A click opens a small dialog that lists what is missing and changes it on the spot, so none of the three pages has to be left for it.
- **Too many questions are warned about.** An online test with more questions than its duration carries is created with its date all the same; the teacher takes questions out, lengthens it, or keeps all.
- **The test's page proposes a fitting duration.** Planning an online test's first sitting proposes 1.5 minutes per question instead of a fixed 15 minutes. The same rule decides what "too many questions" are.
- **An online test without questions is remembered.** Its brick waits in the lesson, the lesson is warned about in the last 7 days, and an LLM reading the lesson log is told to ask the teacher for the scope.
- **"Not in this class"** takes a planned item out of one course until it is dragged back in.
- **Repositories:** a homework gets its repository as today, with the item's template. A short test or test gets one only when its item names a template or its paper asks for the link. A project gets one once the teacher has chosen single work or groups.
- **A short sitting no longer blocks its lesson.** A sitting that covers less than half of a lesson leaves it open for the lesson plan's content.

Not part of this change: writing files into the corpus; writing questions on the server; starting an offline test or a project by itself; moving a test's date by push or pull (it stays, as today).

## Capabilities

### New Capabilities

- `planned-assessments`: which items are planned graded work, their settings, what is created with which defaults, readiness and the dialog that changes it, online tests and their units, taking an item out of one course.

### Modified Capabilities

- `curriculum`: the online test as an item.
- `lesson-plan`: filling from the panel by dragging; where an item is used.
- `lesson-forecast`: the same on the lesson plan's page; every type of planned graded work shows through and is taken over; short sittings; the warning about missing questions.
- `planning-bricks`: a panel item is picked up like a brick; the readiness icon.
- `online-test`: the duration proposed for a first sitting.
- `submission-platform`: the repository of graded work created from the plan.
- `mcp-planning-tools`: online tests, settings, readiness and missing questions; every type is taken over by its entry id.

## Impact

- Migration `056-planned-assessments.sql`; only adds.
- Server: new `exam/planned.js`; `exam/curriculum.js`, `exam/forecast.js`, `exam/plan.js`, `exam/undo.js`, `exam/references.js`, `exam/routes-plan.js`, `exam/submissions.js`; `exam/tests.js`, `exam/projects.js` and `exam/gradebook.js` are reused.
- Client: `exam/client/plan.js`, `exam/client/curriculum.js`, `exam/client/grid-drag.js`, `exam/client/tests.js`, new `exam/client/planned.js`, `css/exam.css`, `i18n/*.json`.
- MCP: `exam/mcp-tools/planning.js`, `middlewares/mcp/ai-page.js`; skills `generate-lesson-plan` and `generate-online-test-questions`.
- Docs: `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`.
- `planning-page-insights` (proposal only) also touches the panel and adapts to this change.
