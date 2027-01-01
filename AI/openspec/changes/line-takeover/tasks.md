## 1. Before the work

- [x] 1.1 Read `AI/use-cases/` (UC-O1 to UC-O4, UC-M4) and `gaps.md` again against the specs of this change; stop and ask if one contradicts
- [x] 1.2 List every query on `line.class_letters`/`class_entry` and every caller of `effectiveLine`, `effectiveLineId`, `lineIdOfCourse`, `classLineOf`, `cutLoose` and `followLine`; note for each whether it means "today" or the day of a course or a column (design 1, 2, 6)
- [x] 1.3 List every write that takes a line id (`withLineChange` and what bypasses it) for the refusal of a closed copy (design 2)

## 2. Data model

- [x] 2.1 Write `exam/migrations/070-line-takeover.sql`: `class_line` rebuilt with `from_date` in its key and its two triggers, the unique index `line_class` replaced by a plain one, `line.closed_at`, the report line (design 1, 2, Migration Plan)
- [x] 2.2 Migration test in `test/`: on an updated database every class follows what it followed, and the suites of `curriculum-lines` and `subject-blocks` pass

## 3. The line by day

- [x] 3.1 `exam/lines.js`: `effectiveLine` and `effectiveLineId` with a day; `stretchesOf(db, cohort, curriculumId)` with `from`, `until`, the line and `closed`; `classLineOf` answers the history
- [x] 3.2 `closeStretch`: the copy of the ending stretch with `closed_at`, for a followed line, the default line, the class's own copy and no line (design 2)
- [x] 3.3 `changeLineFrom` with the refusals of the day (design 3), its author and its answer; `followLine` and `cutLoose` limited to the stretch that holds today (design 4)
- [x] 3.4 Refuse every write into a line with `closed_at`, naming the day, in the places listed in 1.3; `deleteLine` and `followersOf` ignore closed copies
- [x] 3.5 `moveLineChange` and `takeBackLineChange` with the confirmation and what goes (design 5); `lossOf` sees closed copies as holders of a competence
- [x] 3.6 `withLineChange` and `exam/undo.js`: the snapshot carries the rows of `class_line` with their day and the closed copy; Undo of a change with a day
- [x] 3.7 Unit tests for the scenarios of `line-takeover`, "A class's line holds from a day", "A stretch that ended stays as it was" and "The last change of line can be corrected", and of `curriculum-lines`, "A class follows a line"

## 4. A course reads the line of its year

- [x] 4.1 `lineIdOfCourse` and `course-scope.js` pass the day of the course (design 6); every caller listed in 1.2 that meant a course is moved to it
- [x] 4.2 Unit tests with one fixture (`4CHIF` of a closed year under `Standard`, `5CHIF` under `Maier`, a class changed in March) for the scenarios of `line-takeover`, "A course and a column read the line of their time": panel, what is owed, what a column assesses, which ids a tick may name

## 5. Assessed earlier

- [x] 5.1 `exam/competences.js`: `earlierOfStudents` and `earlierOfClass` (design 9), each earlier course read with its own line, no value leaving the function
- [x] 5.2 Missing assessments, "not assessed in the course" and the coverage per legal competence built on them; the gradebook's data carry the school year and the class of each earlier assessment
- [x] 5.3 The gradebook's pages: "früher beurteilt" with year and class for a competence of the course and for a student, in the places that tell what is missing and the coverage; translations in both language files
- [x] 5.4 Unit tests for the new scenarios of `competences` (assessed last year, joined later, a student who repeats, one student's earlier result opens nothing, no value, counted from last year), and that the old scenarios still hold
- [x] 5.5 Measure reading a gradebook with earlier years on a copy of the htl.dev database (`securelectures-exam-db-restore`); note the numbers in design.md

## 6. The comparison

- [x] 6.1 `exam/takeover.js`: `compareLine` (design 8) with `legal`, the group without a legal competence, `blocks.open`, `blocks.held`, `blocks.dropped`; a candidate line and day, and the last change by default
- [x] 6.2 Route in `routes-board.js` for the comparison, for the change with a day, for moving the day and for taking back; route tests for an admin, the teacher of the subject in the class, a teacher of another subject, a teacher who does not see the class and a student
- [x] 6.3 Unit tests for the scenarios of `line-takeover`, "What a class had is compared with what a line expects"

## 7. The board

- [x] 7.1 `exam/class-board.js`: per subject the stretches, the line of each semester, the stitched blocks and competences, the blocks of the earlier line in the semester of the change, `open`, the marks of the changes (design 7)
- [x] 7.2 `exam/class-curriculum.js` and the board's routes: refuse moving, taking, leaving and linking in a semester of an earlier line, and moving into one, with the day in the answer
- [x] 7.3 `exam/client/class-curriculum.js`: semesters of an earlier line named and not draggable (also by keyboard, `brick-keys.js`), the mark of a change in the row, the brick marked as of the earlier line, the count at the row head
- [x] 7.4 The sheet of a subject: the history, the choice of a line with "ganzer Abschnitt" or "ab" and the day field with its refusals, the comparison before confirming and after, "Tag ändern", "Wechsel zurücknehmen" with its confirmation, the link to mark a block as done earlier, and the words for a session that may not change
- [x] 7.5 The announcements with Undo; translations for every new text in both language files, with the same keys
- [x] 7.6 UI pass with the skill `impeccable` on the mark, the earlier semesters, the comparison and the history, in the light and the dark scheme and at 390 px; settle the German wording of an ended stretch (design, Open Questions); measure the changed layout headless in Firefox as well
- [x] 7.7 Browser checks for the scenarios of `class-curriculum` (the two added requirements)

## 8. MCP

- [x] 8.1 `set_class_line` with `from`; `compare_class_line`, `move_class_line_change`, `take_back_class_line_change` in `exam/mcp-tools/lines.js`
- [x] 8.2 `get_class_curriculum`: the stretches per subject, the earlier line per block, what is open
- [x] 8.3 `get_gradebook`: assessed earlier for the course and per student, and in the coverage
- [x] 8.4 Descriptions, the server's instructions (tools that only read, that change data, that cannot be undone), the `/ai` page; tests in `test/mcp-tools.test.js` and `test/mcp-endpoint.test.js` for the scenarios of `mcp-planning-tools` and `mcp-gradebook-tools`
- [x] 8.5 Check the core skills under `skills/` for a text on choosing a class's line or on missing competences, and fit it

## 9. Docs and check

- [x] 9.1 `AI/use-cases/`: UC-O1 to UC-O3 and UC-M4 ("Today" and "Missing"), `gaps.md` (gaps 5 and 6 closed, the open question on the takeover answered, per student over the years decided), README if it names the pages
- [x] 9.2 `AI/architecture.md`: the feature row, migration `070`, the assumption that a username is never given to another person
- [x] 9.3 Run the unit tests and the browser groups of the board, the curriculum and the gradebook; ask Gerald before the full `npm test`, with the changes since the last full run
- [x] 9.4 After the deploy on htl.dev: the board of `5chif` and the gradebook of one course of `2026/27` read as before but for what is told as assessed earlier; compare one such competence with the gradebook of `2025/26` - done 2027-01-01 over MCP, read only: the deploy of `9381e762` went through, the board of `5chif` reads as before (one stretch per subject in `follows.history`, WMC still the class's own copy of `Default`, the two moved blocks in place, no earlier semesters), the gradebook of its WMC course has the same columns and `missing.assessedEarlier` empty. htl.dev holds the one school year `2026/27`, so there is no gradebook of `2025/26` to compare a competence with; that comparison waits for the first year change.
