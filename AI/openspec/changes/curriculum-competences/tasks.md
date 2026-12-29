## 1. Database

- [x] 1.1 Migration `062-competences`: `competence`, `competence_page`, `competence_setup`, `assessment_competence`, `result_competence`, `manual_entry.own_competences`, with the closed-year triggers of 061 for the two gradebook tables (design D1, D2, D4)
- [x] 1.2 In the same migration, rebuild `assessment` with the kind `teacherexam` in both checks, reusing 061's statements and recreating its triggers (design D5)
- [x] 1.3 Migration test: every existing column, result, note, cover and planned row keeps its id and values; a `teacherexam` column with a mode is accepted, one without is refused

## 2. Competences and ticks on the server

- [x] 2.1 `exam/competences.js`: read, add, change, reorder and remove a curriculum's competences with the refusals of the spec (name, length, 24, uniqueness); removal answers the ticks that went and a token Undo restores from (`exam/undo.js`)
- [x] 2.2 Ticks of a page by curriculum and path, an online test's own ticks by setup; refusal of text items, dividers and foreign competences
- [x] 2.3 Derived competences of an online test from its units, reusing the presentation-to-category mapping of `exam/planned-setup.js` (design D3)
- [x] 2.4 `exam/references.js`: a corrected path carries its ticks; "Choose another page" copies them to a page that has none
- [x] 2.5 `exam/curriculum.js` and `exam/routes-plan.js`: the curriculum's payload carries competences and ticks per item; routes for the competences and the ticks, teachers only; the delete dialog's data names the number of competences
- [x] 2.6 Unit tests for every scenario of "A curriculum holds competences", "Competences are assigned to the pages of a curriculum" and "An online test carries the competences of its presentations", and that a student's payloads (lesson log, own results, guide) name none

## 3. What a column assesses and who is missing what

- [x] 3.1 `assessedBy(courseId)`: planned item, handouts, a hand-assembled online test's question categories, the column's own ticks; only the course's current curriculum; `+`/`−` columns nothing (design D4)
- [x] 3.2 A result's own competences in an exam column, with the flag that tells an own empty list from following the column
- [x] 3.3 One helper in `exam/gradebook.js` that answers per column and student whether a result exists (manual entry, submitted attempt, paper result), used by the sheet and by `missingIn`
- [x] 3.4 `missingIn(courseId)` by the spec's rule; nothing for a closed year, a course without a curriculum or a curriculum without competences
- [x] 3.5 Unit tests for every scenario of "A gradebook column assesses competences" and "A student's missing assessments are told to teachers", and a timing check on a seeded course of 30 students and 40 columns

## 4. The third exam kind

- [x] 4.1 `exam/grading.js` `examKinds` gains `teacherexam`; go through every place that names the two kinds in code and SQL (`exam/gradebook.js`, `home.js`, evaluation, year change and course copy, retention, skills' texts) and extend or route it through the list
- [x] 4.2 Unit test for the scenario "An oral exam required by the teacher" and that it computes like an exam on request in both modes
- [x] 4.3 i18n: `examKinds.teacherexam` (`Mündlich (vom Lehrer verlangt)`), and `examOnly` in both languages

## 5. The curriculum's page

- [x] 5.1 Read `reference/craft-floor.md` of the impeccable skill before the first UI edit, and take every colour, radius and space from the `--sl-exam-*` tokens (design D6)
- [x] 5.2 The Competences section: ruled list with number, name in place, semester, the add-row, folding remembered per curriculum, the empty state with its sentence
- [x] 5.3 The description: its popover on mouse-over, focus and tap, with `aria-describedby` and Escape; its editing field at the row, saving as it changes
- [x] 5.4 Reordering by dragging and by keyboard with announcements; removal with the count of ticks and Undo
- [x] 5.5 The tick track beside the bricks: one sticky head with numbers and semester rules, a box per page item, empty beside texts and dividers, derived ticks of an online test in their own shape; saved as it changes, the same page in another item following
- [x] 5.6 Block heads with the counts per column, alone when folded; the head's mark on a competence without graded work
- [x] 5.7 Keyboard: the boxes as one tab stop with roving focus, arrows, Home, End, Space; accessible names by competence and item
- [x] 5.8 Dragging: the track is no pick-up area, ticks travel with a carried brick
- [x] 5.9 The narrow fallback: count chip with the checklist popover, switched at the computed width; no sideways scroll
- [x] 5.10 `css/exam.css` for the list, the track, the two tick shapes, the popover and the chip, light and dark; i18n in `en.json` and `de.json`

## 6. The gradebook sheet

- [x] 6.1 The column dialog's group Competences: inherited boxes ticked and locked with their words, own boxes saved as they change; the header's hover names the competences; no group without a curriculum or without competences
- [x] 6.2 The exam cell's popover: the student's competence boxes, the way back resetting them too, the cell's mark and its hover
- [x] 6.3 The mark at a student's name with count, accessible name, keyboard reach and hover; refreshed after each saved result and tick by asking the server (design D7)
- [x] 6.4 The line of competences not assessed in the course yet, with its disclosure
- [x] 6.5 The student record's section Competences with the three states and the opening sentence; absent from the student's own results
- [x] 6.6 The Exams dialog offers the third kind
- [x] 6.7 CSS and i18n for 6.1 to 6.6, including the sentence "Der Person fehlt eine Beurteilung folgender Kompetenzen: …"

## 7. MCP

- [x] 7.1 `exam/mcp-tools/planning.js`: `get_curriculum` and `list_curricula` answer competences and ticks; new `set_competences` and `set_competence_ticks`, all or nothing, recorded with their author
- [x] 7.2 `exam/mcp-tools/gradebook.js`: `competences` on creating and changing a column and, per entry of an exam column, on checking and entering results; the kind `teacherexam`; reading the gradebook answers what is assessed and what is missing, also without students
- [x] 7.3 The server's instructions and the tool lists (read-only, changing data), with the sentence that `set_competences` removes what is left out
- [x] 7.4 Tests in `test/mcp-tools.test.js` for every scenario of both MCP deltas

## 8. Browser checks

- [x] 8.1 Seed data: a curriculum with four competences and ticks, a course using it, a test with one absent student; for the second demo accounts alike
- [x] 8.2 Curriculum page: adding, renaming and removing a competence with Undo; the description on hover and on focus, closed by Escape; ticking, the same page twice, block counts, a folded block, derived ticks, arrow keys, dragging a ticked brick, the narrow fallback at 400 px
- [x] 8.3 Sheet: the absent student's mark and its disappearance after a result; the not-assessed line; the column dialog's locked and own boxes; an oral exam required by the teacher with competences closing the gap; a result's own competences; the record's section; a student sees none of it
- [x] 8.4 Measure the tick track and the sticky head headless in Firefox as well as in Chromium, with 4, 8 and 24 competences at 1280 px
- [x] 8.5 Update `test/coverage-map.json` for the new checks

## 9. Documentation and skills

- [x] 9.1 `docs-exam-module.md`: competences, ticks, derivation for online tests, what a column assesses, the warning's rule with its two examples (absent at the test, not held yet), the third exam kind
- [x] 9.2 `docs-mcp.md`: the new tools and fields
- [x] 9.3 `AI/architecture.md`: the feature row, the tables, `exam/competences.js`, the routes
- [x] 9.4 The core skills that write curricula and graded work (`generate-lesson-plan`, `generate-test`, `generate-shorttest`, `generate-homework`, `generate-online-test-questions`): one paragraph each where competences matter

## 10. Verification

- [x] 10.1 `npm run test:unit`, then the curriculum and gradebook groups of the browser checks
- [x] 10.2 `openspec validate curriculum-competences --strict`
- [ ] 10.3 Ask Gerald before a full `npm test`, with the number of changes since the last full run

## 11. The instance, after the deploy

- [x] 11.1 Put `reference/anlage-1.10-pose-wmc.txt` and a skill text into the Nextcloud skills folder of secureLectures: source and version of the Lehrplan, which semesters belong to which year, descriptions verbatim, short names proposed and confirmed
- [ ] 11.2 Ask Gerald, then enter the competences of the existing WMC and POSE curricula on htl.dev over MCP and propose ticks for their pages for him to check
