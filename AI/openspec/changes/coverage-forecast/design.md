## Context

See `proposal.md` for the motivation and Gerald's decisions. What exists and shapes the approach:

- `forecastLayout` in `exam/plan.js` lays the chosen lesson plan onto the open lessons (`layForecast`, `exam/forecast.js`); it answers what each open lesson shows and, per semester, only the **number** of lessons without room (`unfit`).
- `planOf` is the read of the lesson log, but it writes: it lets due dates follow and reconciles the task bricks before it answers.
- `heldUntil`, `heldOf` and `heldItemsOf` in `exam/class-board.js` say what a class held; `owed`, `coveredEarlier`, `carriersOf` in `exam/competences.js` what a course owes, has covered earlier, and which blocks carry a competence; `courseScope` which blocks and items a course is shown.
- `compareLine` in `exam/takeover.js` already reads the columns of a class over its stretches, each by its own line, and answers `covered` per legal competence by the same rule "one is enough".
- `exam/floor.js` and `exam/client/floor.js` are the page Coverage.

## Goals / Non-Goals

**Goals:**

- One derivation read by the page, the sheet, the lesson log and the tool.
- The same laying-out as the lesson log: no second opinion on which lesson is open.
- A read that never writes.

**Non-Goals:**

- No change of how the lesson plan shows through, of `deviation`, or of any state the board or the gradebook tells.
- No estimate of how long a page takes.

## Decisions

### 1. A module `exam/coverage-forecast.js`

- `forecastOfClass(db, classId, { curriculumId, periods, today })` → per curriculum the courses, `legal` (states), `earlier`, `unknownGrades`.
- `forecastOfProgramme(db, programmeId, who, ...)` → the classes `seesClass` lets through, and the counts.

It is named apart from `exam/forecast.js`, which is the lesson plan (its code name is "forecast"). In texts the word is "Prognose"; in English "coverage forecast".

### 2. What the coming lessons hold, from `plan.js`

`plan.js` exports `comingOf(db, course, periods, { at })`, built on `loadPlan`, `sittingsOf` and `forecastLayout` and nothing that writes. It answers pages and online tests as sets: `planned` (entries on coming lessons that take place, waiting planned work, what open lessons show, sittings to come), `noRoom` per semester (lessons without room, entries on coming cancelled lessons and orphans dated today or later), `over` (past entries not held, and uncovered entries of lesson plan lessons up to the one reached), and `lessonsLeft`. `layForecast` additionally answers the list of lessons without room; `unfit` stays their count of those with entries.

Alternative: read `planOf`'s answer. Rejected: it writes on reading, and a page over all classes would reconcile the task bricks of every course.

### 3. Blocks, not ticks

Taught and planned are read at the block: any page or online test the line uses of a block that covers a competence. Ticks on pages say what a test assesses and "add nothing to what a block carries" (`competences`), and the board counts "held" per block too. The price is a quieter warning: one held page of a large block is enough. The mild note "still to assess" still stands then.

### 4. Assessed per legal competence

The reading of the columns over the stretches moves out of `compareLine` into a function of `exam/takeover.js` (`assessedOverStretches(db, cohort, curriculumId, until)`) that both use. A class without a grade and letters has no cohort; its course is then read alone by its own line. `coveredEarlier` is added per course.

### 5. Which legal competences are of this year

`owed` of each course, narrowed to competences a block of `courseScope(...).blockIds` covers, grouped by legal competence, minus what `floorOfLine` lists as not carried. `owed` alone would bring in a competence whose blocks all stand in another grade: nothing this year could teach it. The blocks alone would bring in `5.3` in grade 4, because `Quarkus` covers `5.3.3` there. For the state itself any competence of the legal competence counts.

An earlier year's course is asked the same question with its own line (`lineIdOfCourse`), and its answer minus this year's and minus what is covered is "open from".

### 6. Several courses, one class

States are derived over the union of the class's courses in the curriculum. "Not taught any more" needs every one of them to have a lesson plan: one without could still teach it. The lesson log of either course shows the class's statement.

### 7. Where it is attached

- The page: `GET /programmes/:id/coverage` answers `forecast` beside the floor; `exam/client/floor.js` renders the section.
- The board: the class board's subject answer carries `forecast` for a class of the current year when the sheet needs it. To keep the board's read small it is computed for the chosen subject by a route of its own, `GET /classes/:id/coverage-forecast?curriculumId=`.
- The lesson log: the client reads the same route for its class and curriculum after loading and after every refresh of the plan, and keeps the last notice while it waits. `planOf` is not touched, so its callers (home page, student's plan, MCP) cost nothing more.

### 8. MCP

`check_coverage_forecast({ programmeId } | { classId, curriculumId? })` in `exam/mcp-tools/programmes.js`, beside `check_competence_floor`. States are `covered`, `toAssess`, `notTaught`, `noForecast`; reasons `noRoom`, `over`, `notDone`, `notPlanned`.

### 9. Look

UI work with the skill `impeccable`, in the look of the page Coverage and of the sheet. Only "not taught any more" carries the warning sign; "still to assess" is plain text, folded. The lesson log's notice stands beside "do not fit" and opens its names as the counts in that row do.

## Risks / Trade-offs

- [A teacher who does not mark lessons as held gets warnings] → the reason "over, not marked as held" names exactly that, and marking ends it.
- [The page reads the whole lesson log of every course of a programme] → task 2.5 measures it with a full school of courses; nothing is cached unless it is slow.
- [A lesson plan's winter rest counts as falling out although the teacher will carry it on in summer] → intended: the lesson log shows none of it in summer either, and the reason "no room" with the semester says what to enter.
- [A lesson plan shared by classes that holds a page of no block] → it is in no block that covers a competence and changes nothing.
- [Few findings today on htl.dev] → expected: one competence is enough, and only two curricula hold lines. The rollout reports the numbers.
- [The word "forecast" is the lesson plan in code] → decision 1; the module's head says so.

## Migration Plan

No data step. Deploy as usual; rollback is the previous image, nothing to undo.
