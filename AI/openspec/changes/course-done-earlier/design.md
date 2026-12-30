## Context

- `course_planned` with `state = 'skipped'` takes one planned graded work out of one course ("Not in this class"); pages of other kinds have nothing like it.
- `layForecast` (`exam/forecast.js`) decides from the lesson log alone which lesson of the lesson plan each open lesson shows; a lesson left without entries still takes an open lesson.
- `missingFrom` and `coverageOf` (`exam/competences.js`) derive what is not assessed from the course's columns and results.

## Decisions

- **D1. Stored per course and item identity.** New table `course_done_earlier (course_id, path, setup_id, by, at)`, one of `path` and `setup_id` set, unique per course: a page by its path, an online test by its setup. As with ticks, the same page in several items is one. Texts and dividers are not stored; a text counts as done earlier when its block is (D2).
- **D2. A block is an action and a state.** "Done earlier" on a block marks every page and online test it holds now. A block shows as done earlier while all of them are; an item added to it later is not marked and the block then shows as partly done.
- **D3. The lesson plan passes them over.** Entries of the lesson plan that are done earlier are left out of what shows through, like graded work the course has already; a lesson of the lesson plan all of whose entries are left out for this reason, texts aside, takes no open lesson. They do not count as "reached", and not as lessons that do not fit the year.
- **D4. Nothing is refused.** A page done earlier can still be dragged into a lesson; it is then an ordinary entry, and its mark stays until taken away. Marking a page the lesson log already holds is allowed: the entries stay.
- **D5. Graded work.** Planned graded work done earlier is not shown from the lesson plan and stands in the panel as done earlier, not as "not used". Work that was created already is untouched and the mark is refused for it, with the reason; "Not in this class" removes it first.
- **D6. Covered earlier.** A competence is covered earlier in a course when at least one item done earlier carries it and no graded work item, online test or test slide of the curriculum that is not done earlier does. While no column of the course assesses it with a result, it is told as covered earlier in place of "not assessed yet" and counts as assessed for the coverage of its legal competence, with its own state. Once a column assesses it, the ordinary rules hold, students missing it included.
- **D7. The year.** Fixed in a closed year, deleted with the course, not copied to the next year's course, cleared when the course is given another curriculum.
- **D8. Students** see the lesson plan without the entries done earlier, and no word about it. The reader's guide leaves the blocks done earlier out of what the course plans.
- **D9. MCP.** `get_lesson_log` lists what is done earlier; `set_done_earlier` marks and unmarks items or a block.

## Risks

- A lesson of the lesson plan that mixes a page done earlier with one that is not still takes its open lesson, shorter. Accepted.
