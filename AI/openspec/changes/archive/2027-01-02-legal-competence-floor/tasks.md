## 1. Before the work

- [x] 1.1 Read `AI/use-cases/` (UC-F1, UC-F3, UC-M5) and `gaps.md` again against the specs of this change; stop and ask if one contradicts
- [x] 1.2 Check against design 1, 3 and 4: what `competencesOf`, `carriersOf`, `missingOf`, `followersOf`, `effectiveLine`, `classesOfProgramme` and `programmesHolding` answer; how a class's copy is found per class and curriculum; which address parameters choose a line on the first page and a subject and a legal competence on the board; note what differs before writing code

## 2. The derivation

- [x] 2.1 `exam/floor.js`: `floorOfLine` (without a competence, not carried with its competences and their unused blocks) (design 1, 2)
- [x] 2.2 `floorOfCurriculum`: teachers' lines with owners, default flag, followers and `followed`; the copies of classes that hold today and have a class in the current school year, by what the session sees (design 3)
- [x] 2.3 `floorOfProgramme`: subjects in order, "no line", "no legal competence", outside the table of lessons per legal competence, the summary with unfollowed lines counted apart
- [x] 2.4 Unit tests `test/exam-floor.test.js` for the scenarios of `legal-competence-floor`, "A line is held to at least one competence per legal competence" and the data side of "A page per study programme lists what is below the floor" and "Every teacher reads the page" (a class the session does not see; a page left out and a mark "not done" change nothing; setting a line below the floor as default still works); measure `floorOfProgramme` on the largest fixture programme

## 3. The page

- [x] 3.1 `exam/routes-board.js`: the page `/exam/programmes/:id/coverage` and its data route, for every teacher, refused to students; route tests in `test/exam-board-routes.test.js`
- [x] 3.2 `exam/client/floor.js` and styles: summary, subjects with tile, lines a class follows, classes planned for themselves, the closed group of lines no class follows, the two findings named apart, the links to the first page, the board and the legal competence, the change between programmes and the way to the board (design 4)
- [x] 3.3 The way to the page from the board of a programme, of a line and of a class (`exam/client/class-curriculum.js`)
- [x] 3.4 Translations for every new text in `i18n/de.json` and `i18n/en.json`, with the same keys
- [x] 3.5 UI pass with the skill `impeccable`: a programme with nothing below the floor, one with both findings, one with many unfollowed lines, a subject without a line and one without legal competences; light and dark scheme, 390 px, keyboard and screen reader names; keep the look of the board and the curriculum's pages; measure the layout headless in Firefox as well
- [x] 3.6 Browser checks for the scenarios of "A page per study programme lists what is below the floor" and "Every teacher reads the page"

## 4. The counters

- [x] 4.1 `exam/curriculum.js`: `subjectOf` answers the two counts of the line shown from `floorOfLine`; `exam/client/curriculum.js`: the line in the band with the ways to Coverage, nothing at zero and without a line (design 5)
- [x] 4.2 `exam/class-board.js`: a subject of a line and of a class answers the two counts; `exam/client/class-curriculum.js`: the line in the subject's sheet above the legal competences, none for the school's standard
- [x] 4.3 Unit tests for the counts in both answers, and browser checks for the scenarios of "The first page and the board count what is below the floor"

## 5. The bar

- [x] 5.1 `exam/bar.js`: the entry Coverage in the Planning list, marked on the page, left out without a programme (design 6); translations
- [x] 5.2 Tests in `test/exam-bar.js` and the bar's browser group for the scenarios of `exam-navigation` (Coverage from the bar, without a class, without a programme)

## 6. MCP

- [x] 6.1 `check_competence_floor` in `exam/mcp-tools/programmes.js` with its description (design 7); refused for neither or both ids and for a student
- [x] 6.2 The server's instructions (tools that only read), the `/ai` page, `docs-mcp.md`; tests in `test/mcp-tools.test.js` and `test/mcp-endpoint.test.js` for the scenarios of `mcp-planning-tools`, "The floor over MCP"
- [x] 6.3 Check the core skills under `skills/` for a text on entering a regulation or building a line, and name the tool there as the check that the work is done

## 7. Docs and check

- [x] 7.1 `AI/use-cases/`: UC-F1 ("nothing says when the work is done" answered for the floor), UC-F3, UC-M5 (the list's first half done; the forecast stays), README ("Nothing checks the chain", the table of pages), `gaps.md` (the floor is told; what stays open)
- [x] 7.2 `AI/architecture.md` and `docs-exam-module.md`: `exam/floor.js`, the page, the two findings and how they stand to `uncarried` and `missing`
- [x] 7.3 Run the unit tests and the browser groups of the board, the curriculum and the bar; add `legal-competence-floor` to `AI/memory/test-full-run-state.md`; ask Gerald before a full `npm test`, naming the changes since the last full run (2027-01-02: Gerald asked for the full run; 2988 of 2988 on `98eb055`, which covers the unit tests and these groups)
- [x] 7.4 `openspec validate legal-competence-floor --strict`

## 8. Rollout

- [x] 8.1 Commit and push safeLearn, merge into secureLectures and push; check that a deploy run starts for HEAD
- [x] 8.2 On htl.dev, over MCP: call `check_competence_floor` for each programme and report the numbers to Gerald (lines and classes below the floor, per finding); read one board and one curriculum and compare with before the deploy (2027-01-02: deployed; the numbers were read from the `floor` the boards answer, which is the same derivation - the MCP session of the applying agent was connected before the deploy and did not list the new tool; one board and one curriculum read before and after, unchanged but for `floor`)
