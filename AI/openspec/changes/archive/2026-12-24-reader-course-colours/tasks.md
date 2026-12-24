## 1. The family of a subject

- [x] 1.1 Migration `NNN-subject-colour.sql` with the next free number: the table `subject_colour` (design D1)
- [x] 1.2 `exam/subject-colours.js`: the six families in order, the map of preference, and the idempotent function that gives every subject without a row its family, the first fill ordered by number of courses and name (design D2)
- [x] 1.3 Call it after the migrations and from `createCourse` and `updateCourse` when the subject is new
- [x] 1.4 `lessonGuideCourses`: add `family` per course (design D3)
- [x] 1.5 Unit tests: the same subject in two classes and two years; names differing in case and spaces; `WMC` orange and `POS` blue; the seventh subject gets the least used family in order; a deleted course's subject keeps its row; calling the function twice changes nothing

## 2. The theme's values

- [x] 2.1 `css/tokens.css`: `--sl-course-<family>` and its eight tones for the six families, light and dark, orange and blue from the trial tones of the source entry
- [x] 2.2 The rules `[data-sl-course]` and `[data-sl-tone]`: `--sl-course`, `--sl-tone-n`, `--sl-accent`, `--sl-on-accent` and the shares of `--sl-accent-deep` and `--sl-accent-wash` for dark and light tones in both schemes (design D4, D7)
- [x] 2.3 Pull apart orange 6 and 8 and blue 1 and 7; lay every family beside the chips of the kinds (design D8)
- [x] 2.4 `test/reader-css.test.js`: every family has its strong colour and eight tones in both schemes

## 3. The reader

- [x] 3.1 `obsidian.js`: `data-sl-course` on `<html>` for a chosen course; for one with a curriculum `data-sl-material`, no `data-sl-topic` of the folder, and the folder's topic in a `data-` attribute for the fallback (design D3, D5, D6)
- [x] 3.2 `css/guide.css`, `css/sidebar.css`: the row of the course and the sign of the line below the top bar on `--sl-course`; folder heads neutral under `html[data-sl-course][data-sl-material]`; accents used as text read `--sl-accent-deep`
- [x] 3.3 A unit test that computes the contrast: text on each strong colour and each tone, the deep variant on paper and on the top bar, soft text and each kind's chip on each wash, light and dark, at least 4.5:1; and a least distance between the tones of a family
- [x] 3.4 `exam/client/guide.js`: `data-sl-tone` in place of `topicOf` on tabs, view and the line into the material; the tone of the page's tab on `<html>`; `data-sl-course` and `data-sl-material` follow a change of course; the fallback puts the folder's topic back (design D5, D6)
- [x] 3.5 `reader-themes.js` and `docs-development.md`: what a further theme has to give for the families

## 4. Checks with the module on

- [x] 4.1 Seed: the checks' class has courses of two subjects with material and one without a curriculum; the second demo accounts alike
- [x] 4.2 The row and the sign have the family's colour at first paint and follow a change of course without a reload
- [x] 4.3 Tabs 1 to 3 have three different tones with the right text colour; a tenth tab repeats the second tone; the tab without a number is neutral
- [x] 4.4 A page a tab lists has that tab's tone, a page no tab lists the strong colour, and neither ever shows its folder's colour while loading (observed from the first paint)
- [x] 4.5 Folder heads are neutral with material and coloured again for the course without a curriculum, the student on no roster, the anonymous reader and the instance without the module
- [x] 4.6 A failing guide request leaves the folders' colours and a readable page
- [x] 4.7 Adapt the existing checks that read `data-sl-topic` on tabs and views in `test/exam.test.js`, `test/checks/views.js`, `test/checks/navigation-tree.js` and `test/coverage-map.json`

## 5. Verification and records

- [x] 5.1 Extend the step file of `AI/ui-review/shots/`: each family with eight tabs, an open view on a dark and on a light tone, a page of each, the tree with neutral folders, at 1440, 820 and 390 px, light and dark, in Chromium and Firefox; show them to Gerald with the points under "Assumptions"
- [x] 5.2 Run the unit group and the affected browser groups; ask Gerald before a full `npm test` and note the change in `AI/memory/test-full-run-state.md`
- [x] 5.3 Update `DESIGN.md`, `docs-exam-module.md` and `AI/architecture.md`
