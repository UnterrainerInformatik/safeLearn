## 1. Before the work

- [x] 1.1 Read UC-F1, UC-F2, UC-O2, UC-O3 and `gaps.md` in `AI/use-cases/` against the specs of this change; stop and ask if one contradicts
- [x] 1.2 Check what the design rests on and correct it where it differs: dropping `curriculum.default_line_id`, where Undo records live, and every reader of `legal_competence`, `default_line_id`, `programme_subject` and `programme.source` (`grep` over `exam/`, tests and tools, `AI/tools/ris-curriculum` included)
- [x] 1.3 Take the answers of today as a reference: board of a programme, a line and a class, Coverage, curriculum, gradebook and the MCP reads on the test fixtures, kept outside the repository

## 2. Data and reading

- [x] 2.1 Migration `073`: `curriculum_regulation`, `programme_table`, the rebuilt `legal_competence` and `programme_subject`, `line.regulation_id`, triggers, the first regulation and table for each record, the report (design 1); migration tests for ids, sequence, triggers and default lines
- [x] 2.2 `exam/regulations.js`: `regulationsOf`, `tablesOf`, `regulationFor`, `tableFor`, `entryOfClass`, `rangesOf` (design 3); unit tests in `test/exam-regulations.test.js` with years before, between and after, a class without a grade, and a first regulation alone
- [x] 2.3 `exam/competences.js`: legal competences read, written, limited, ordered and restored within a regulation; `competencesOf` by its line's regulation; a competence under a legal competence of another regulation refused; `exam/undo.js` with it
- [x] 2.4 Creating a curriculum and a programme creates its first regulation and table
- [x] 2.5 A fixture with two regulations of one subject and two tables of one programme, run through every reader found in 1.2; compare the single-regulation answers with 1.3

## 3. Lines and classes

- [x] 3.1 `exam/lines.js`: a line's regulation, the default line per regulation, `effectiveLine`, `followersOf`, `deleteLine`, `setDefaultLine`, `proposedLines`; a class's own and closed copies take their line's, an empty copy the class's (design 4)
- [x] 3.2 Copying a line into another regulation through `origin_id`, with the competences left without a legal competence in the answer and the limit per grade checked (design 2, 4)
- [x] 3.3 `followLine` and `changeLineFrom` refuse a line of another regulation; `classLineOf` says when a class's line belongs to another one; taking back and Undo restore as before
- [x] 3.4 Unit tests in `test/exam-lines.test.js` and `test/exam-line-takeover.test.js` for the scenarios of `curriculum-lines` and of `regulations`, "The year a class started in decides"

## 4. Programmes, board, Coverage, comparisons

- [x] 4.1 `exam/programmes.js`: tables with subjects and source, `getProgramme` by starting year or over all tables, `setProgramme` for one table, `withProgrammeChange`; `lessonsIn` and `taughtIn` in `exam/class-curriculum.js` (design 5)
- [x] 4.2 `exam/class-board.js`: the class's table and regulations; ranges and the range chosen for the school's standard and a line
- [x] 4.3 `exam/curriculum.js`: the regulation shown, `regulations` in the answers, counts per regulation, the grades' pages
- [x] 4.4 `exam/floor.js`: the floor by the line's regulation, findings per regulation, a regulation without a line, `outside` over the tables that overlap
- [x] 4.5 `exam/takeover.js` and `exam/coverage-forecast.js`: legal competences translated through `origin_id` (design 6); `exam/gradebook.js` by the course's line
- [x] 4.6 Unit tests for the scenarios of `study-programmes`, `class-curriculum`, `legal-competence-floor`, `line-takeover` and of `regulations`, "Two regulations meet in the legal competences they share"

## 5. Starting, correcting, deleting

- [x] 5.1 `exam/regulations.js`: the plan of a start (what is created, sharing programmes, classes, what is there already, refusals) and the start itself from the same plan, all or nothing
- [x] 5.2 Changing a starting year and deleting a regulation or a table, each with its preview and refusals
- [x] 5.3 Routes for the page's data, the preview and the three writes, admin alone, in `exam/routes-board.js`; tests for the scenarios of `regulations`, "An admin starts a regulation in one step" and "A starting year can be corrected and a regulation taken back", a teacher and a student refused

## 6. Pages

- [x] 6.1 The page Regulations with its dialog, preview, correction and deletion (`exam/client/regulations.js`), the ways to it from the board and the list of curricula, and what the newest table changes (design 7)
- [x] 6.2 The curriculum's pages: the regulation in the band, the chooser of lines by regulation, a regulation without a line, copying a line into the regulation shown, starting one for this curriculum
- [x] 6.3 The board: the choice of starting years, the class's starting year, the note on a line of another regulation with the lines offered; the line choosers of a class offer its regulation's alone
- [x] 6.4 Coverage: lines under their regulation, a regulation without a line
- [x] 6.5 Translations for every new text in `i18n/de.json` and `i18n/en.json` with the same keys ("Verordnung", "Stundentafel", "Klassen mit Start ab 2028")
- [x] 6.6 UI pass with the skill `impeccable`: one regulation (nothing new to see), two, three, a forgotten subject; light and dark scheme, 390 px, keyboard and screen reader names; layout measured headless in Firefox as well
- [x] 6.7 Browser checks for the scenarios of `regulations`, "A page shows a programme's regulations side by side", of `curriculum-grades` and of `class-curriculum`

## 7. MCP

- [x] 7.1 `start_regulation`, `update_regulation`, `delete_regulation` in `exam/mcp-tools/programmes.js`; the server's instructions (tools that change data, those that cannot be undone, the layers' text)
- [x] 7.2 `regulationId` and `tableId` in the existing tools, refused when missing and ambiguous; the added fields of the reads (`mcp-planning-tools`)
- [x] 7.3 Tests in `test/mcp-tools.test.js` and `test/mcp-endpoint.test.js`, among them every old call with one regulation; `docs-mcp.md` and the `/ai` page

## 8. Docs and check

- [x] 8.1 `AI/use-cases/`: UC-F1 ("Today" and "Missing"), UC-F2, the layers and words in `README.md`, `gaps.md` (gap 7 closed, what stays of gap 8, the open question "Versions of the regulation" answered with lines per regulation)
- [x] 8.2 `AI/architecture.md`, `docs-exam-module.md`; the heads of the modules touched
- [ ] 8.3 Run the unit tests and the browser groups of the curriculum, the board, Coverage and the gradebook; add `two-regulations` to `AI/memory/test-full-run-state.md`; ask Gerald before a full `npm test`, and recommend it: the change touches migrations and shared readers
- [x] 8.4 `openspec validate two-regulations --strict`

## 9. Rollout

- [x] 9.1 Rehearse the migration on a copy of the htl.dev database, if the copy can be had: counts, `foreign_key_check`, answers before and after
- [ ] 9.2 Commit and push safeLearn, merge into secureLectures and push; check that a deploy run starts for HEAD
- [ ] 9.3 On htl.dev, read-only: compare board, Coverage and curriculum of `WMC` and `POSE` with before the deploy; start no regulation there
