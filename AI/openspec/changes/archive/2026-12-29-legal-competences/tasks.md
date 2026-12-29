## 0. Before

- [x] 0.1 `curriculum-competences` is archived (Gerald, fresh session), so its requirements stand in the main specs

## 1. Database

- [x] 1.1 `exam/migrations/063-legal-competences.sql`: table `legal_competence`, column `competence.legal_id`, the two same-curriculum triggers, the backfill (design L1, L6)
- [x] 1.2 Migration test: every competence keeps its id, every row of `competence_page`, `competence_setup`, `assessment_competence`, `test_competence` and `result_competence` is unchanged, every former competence has a legal competence of its name, description and semester

## 2. Server

- [x] 2.1 `exam/competences.js`: legal competences (read, add, change, move, remove, `setLegalCompetences`), checks and refusals as for competences, limit 24
- [x] 2.2 `competencesOf`: derived order, `number`, `label`, `legalId`; `writeOrder` keeps positions in the shown order; add, change and move take `legalId`; foreign curriculum refused (L2, L3)
- [x] 2.3 `setCompetences`: `legalId` left out, given and null
- [x] 2.4 `exam/undo.js`: `keptLegalCompetence` / `withoutLegalCompetence`; `keptCompetence` keeps `legal_id` (L4)
- [x] 2.5 `coverageOf`; `missingFrom` also answers what each student holds (L5)
- [x] 2.6 `exam/curriculum.js`: `legalCompetences` in `getCurriculum`, counts in the list and in the delete dialog's data
- [x] 2.7 `exam/routes-plan.js`: routes for legal competences; `legalId` on the competence routes
- [x] 2.8 `exam/gradebook.js`, `exam/routes-gradebook.js`: legal competences, labels and coverage in the sheet's payload, the `missing` request and the student's record; nothing for students and closed years
- [x] 2.9 Unit tests: foreign curriculum refused, moving keeps ticks, removing only unlinks, Undo (also with a competence linked elsewhere meanwhile), labels in the three cases, coverage all/some/none/empty for course and student, `legalId` left out against null, the limits

## 3. UI (Fable with /impeccable, inside DESIGN.md)

- [x] 3.1 Load /impeccable; shape the two-level section, the grouped tick head and the grouped lists from design L7; measure label widths with 4, 12 and 24 columns at 1280 px in Chromium and Firefox before fixing the layout
- [x] 3.2 Competences section in two levels: group rows, popover with sentence, Lehrstoff and source (hover, focus, tap, editing), add-rows, gap sign and words, folded heading's counts, flat list without legal competences
- [x] 3.3 Dragging and keyboard: within a group, into another group, legal competences with their group; announcements; Undo notices of both removals
- [x] 3.4 Tick columns grouped with labels; narrow fallback's checklist grouped; box names for assistive technology
- [x] 3.5 Gradebook: grouped boxes in the column dialog and the exam popover, grouped hover of the mark, the course's line with coverage, the record's section with coverage
- [x] 3.6 `i18n/de.json` ("Gesetzes-Kompetenz", "Kompetenz") and `i18n/en.json`; light and dark
- [x] 3.7 Review in the browser with /impeccable (critique and polish), then fix what it finds

## 4. MCP

- [x] 4.1 `exam/mcp-tools/shared.js`, `planning.js`: views with `legalCompetences`, `legalId`, `label`; `set_legal_competences`; `legalId` in `set_competences`; count in `list_curricula`
- [x] 4.2 `exam/mcp-tools/gradebook.js`: legal competences and `legalCoverage` in `get_gradebook`
- [x] 4.3 Server instructions and the lists of reading and changing tools
- [x] 4.4 MCP tests for every scenario of the two MCP specs

## 5. Browser checks

- [x] 5.1 Curriculum group in `test/exam.test.js`: two levels, add in a group, move between groups by keyboard and by dragging, remove and Undo of a legal competence, gap, flat list, popover by hover, focus and Escape
- [x] 5.2 Tick columns with 4, 12 and 24 competences at 1280 px and the narrow fallback at 400 px, no sideways scrolling
- [x] 5.3 Gradebook group: grouped dialog and popover, mark's hover, the course's line, the record; nothing in a student's view
- [x] 5.4 Firefox: measure the curriculum's page and the dialog headless with the real CSS

## 6. Docs and skills

- [x] 6.1 `docs-exam-module.md`, `docs-mcp.md`, `AI/architecture.md`
- [x] 6.2 Core skills that mention competences (`generate-lesson-plan`, `generate-online-test-questions`, `generate-shorttest`, `generate-homework`, `generate-test`)
- [x] 6.3 The Lehrplan skill in the instance's Nextcloud skills folder: the regulation's text word for word into the legal competence, competences proposed and confirmed by the teacher. Staged as `instance-skill/SKILL.md` in this change: the folder is live on htl.dev, so it is copied there only with the deploy, when `set_legal_competences` exists

## 7. Finish

- [x] 7.1 Unit tests and the affected browser groups green; note the change in the full-run state
- [x] 7.2 Ask Gerald before a full `npm test`, with the number of changes since the last full run
- [x] 7.3 Commit locally. Ask Gerald before pushing and before merging into secureLectures, since both deploy
- [x] 7.4 After the deploy, tell Gerald so he can split the competences on htl.dev
