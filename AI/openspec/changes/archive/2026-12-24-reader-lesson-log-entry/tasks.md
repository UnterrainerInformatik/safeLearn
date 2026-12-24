## 1. The student's courses

- [x] 1.1 `exam/guide.js`: an option of `lessonGuideCourses` that leaves the teacher branch out (design D1); unit tests in `test/exam-guide.test.js` for a student, a teacher on no roster, a teacher who is on a roster, a closed year, a course without entry and lesson plan
- [x] 1.2 `exam/index.js`, `app.js`, `obsidian.js`: hand `studentCourses(req)` to the reader beside `courses` in `registerLessonGuide`; one read per request, kept on the request, a failure logged and read as none (D6)

## 2. The button

- [x] 2.1 `obsidian.js`: the "Lesson log" button after the "Tests" button, a link for one course, a menu button with the list of courses for several, the remembered course marked (D2, D7); texts in `i18n/en.json` and `i18n/de.json`
- [x] 2.2 `obsidian-page.js`: open and close the list (button, Escape, outside click, arrow keys, focus back to the button); a choice stores `gc`, then follows the link (D3)
- [x] 2.3 CSS: the list below the button in every theme, light and dark; label hidden where the "Tests" label is; hidden while a test is written
- [x] 2.4 Browser checks: one course, several courses with the sidebar following the choice and the list following the sidebar, no course, teacher, 390 px, Escape; a check without the module in `test/anonymous.test.js`

## 3. Start with

- [x] 3.1 `permission-context.js`: read `st` (`h`, `l`, `v`) with the preferences; unit tests for a missing and an unknown value
- [x] 3.2 `startTarget` as an exported pure function (D4) with unit tests for every scenario of "The root opens what the reader chose to start with" and "A student starts with the lesson log until they choose otherwise"; use it in the redirect of `/` in `app.js`
- [x] 3.3 `obsidian.js`: the choice "Start with" in the content group in place of the toggle, showing the effective value, the lesson log only with the button (D5); texts in both languages, the toggle's key removed
- [x] 3.4 `obsidian-page.js`: store `st` and the matching `sl`, carry `st` in the block, load `sl` as stored, remove `toggleStartWithLastPage`
- [x] 3.5 Browser checks: a student who never chose lands on the lesson log from the root, the choice of the start page lasts over a reload, a link to a page and the home link are not affected, a teacher sees two options; update the checks that drive the old toggle (reader and `anonymous.test.js`)

## 4. Verification and records

- [x] 4.1 Measure the top bar with both buttons at 1440, 820 and 390 px in Chromium and headless Firefox, light and dark
- [x] 4.2 Run `unit` and the affected browser groups; add the checks to `test/coverage-map.json`; ask Gerald before a full `npm test`
- [x] 4.3 Update `AI/architecture.md` (preferences `st`, the button) and the reader's docs where they name "remember last visited page"; note the change in the memory file of the full test run
