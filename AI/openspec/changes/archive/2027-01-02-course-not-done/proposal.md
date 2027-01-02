Source: AI/open-proposals.md, entry **Kurs-Kennzeichen „absichtlich nicht gemacht“** (that entry alone; the entry **Nach den Vorlagen: eigene Blöcke und Linienwechsel** with its "Später, ohne Zuschnitt" stays there)

Use cases: `AI/use-cases/` UC-M3 ("Leaving out, for one course"), UC-T4 ("A course cannot choose for itself alone"), UC-T5, UC-O3; in `AI/use-cases/gaps.md` the answered question "Vertiefungen: part of a block or a block of its own" with its two open ends: the course's mark "not done, on purpose", and whether a deepening is known as optional when it is planned. Gerald's decisions of 2027-01-02: this mark is the next change, and the label at planning time belongs to it.

## Why

Two classes are taught along one line, and the slower one leaves a deepening out (UC-M3). Today that has two ways, and both say something that is not true. "Done earlier" on the page tells the board that the class held it and the gradebook that its competences are covered. Leaving the page out for the class (`block-page-offers`) is a change of the class's own and cuts it loose from its line, so the class gets none of the line's later improvements because of one page. What is missing is a mark on the course: this page is not done here, on purpose, and everything else stays as the line has it.

The second end is small: an offer a line takes (`block-page-offers`) looks like any page of the standard in the lesson log's panel. The teacher who plans cannot see there that it is the optional part, which is what they would leave out first.

## What Changes

- **A course marks a page or an online test as not done, on purpose**, for that course alone, beside "Done earlier" in the lesson log's panel, with Undo. The class goes on following its line; the line, the curriculum and every other course stay as they are. A page carries one of the two marks, not both.
- **In planning it acts as "Done earlier" does**: not told as not planned yet, left out of the lesson plan that shows through (the lessons behind it move up, which is what the slower class needs), no graded work and no call for a test from it, and it can still be dragged into a lesson.
- **It does not say that the class had the matter**: on the class's board and in the comparison of a takeover the page counts on neither side of "held" and is named as not done; no competence counts as covered earlier through it, and what the course owes does not change.
- **The panel names an offer the line takes** as an offer, in words, while it counts as it does today.
- **MCP**: `get_lesson_log` lists what is not done and says `offered` per item; a tool `set_not_done` marks and unmarks.

Interfaces, by the rule "UI unless the teacher does it with an LLM anyway": the mark is set during the year in the lesson log, so it has a control there; an assistant that fits a plan to a slower class needs it too, so it is also a tool. Nothing runs on its own.

Not in this change: a mark on a whole block (a block left out changes which competences are covered and is the line's or the class's choice, `subject-blocks`); the two classes side by side; the warning for a legal competence without a competence and the AV's list; the forecast of coverage (UC-M5); two regulations side by side; FV as a role of its own; a lesson plan that follows a line (gap 10). None of them is needed for this part.

## Capabilities

### New Capabilities

- `course-not-done`: a course's mark "not done, on purpose" on pages and online tests of its curriculum: who sets it, how it stands to "Done earlier", what follows in planning, and what it does not say (held, covered).

### Modified Capabilities

- `class-curriculum`: the held filling of a brick counts a page the class did not do on purpose on neither side, and the block says how many there are.
- `line-takeover`: the comparison counts as the board does and names, per block, the pages the class did not do on purpose.
- `mcp-planning-tools`: `get_lesson_log` lists what is not done and says `offered` per item; the tool `set_not_done`.
- `block-page-offers`: the lesson log's panel names an offer the course's line takes.

## Impact

- **Database**: migration `072`: a table `course_not_done`, shaped and guarded as `course_done_earlier` (065). It writes no row; no stored data changes.
- **Server**: `exam/planned-setup.js` (the marks of a course: reading, writing, Undo over both tables), `exam/plan.js` (panel data, the forecast's `earlier`, test slides, graded work), `exam/class-board.js` (`heldUntil`, the held filling), `exam/takeover.js` (the comparison), `exam/competences.js` (`coveredEarlier`), `exam/references.js` (a corrected path), `exam/routes-plan.js`, `exam/mcp-tools/planning.js` and `programmes.js`.
- **Client**: `exam/client/plan.js` (the panel: the second mark, the word on an offer taken), `exam/client/class-curriculum.js` (the block's sheet), the subject's sheet with the comparison, translations in both language files.
- **Docs**: `AI/use-cases/` (UC-M3, UC-T4, UC-T5, `gaps.md`), `AI/architecture.md`, `docs-mcp.md`, `docs-exam-module.md`, the `/ai` page.
- **Instances**: no step at deploy. On htl.dev nothing changes until a teacher sets the mark; the only thing seen at once is the word "Angebot" on offers a line takes, of which htl.dev holds none or few.
