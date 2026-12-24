Source: AI/open-proposals.md ("Kursfarben: jedes Fach eine Farbfamilie", Gerald, 2026-12-24, after trial pictures with WMC in orange and POS in blue)

## Why

A reader with several courses cannot see at a glance which course leads them: the row of the course is a dark bar that looks the same for every course, and the tabs of the material take the eight folder colours by their number, so tab 1 of `WMC` and tab 1 of `POS` are the same blue. A page of the material carries the colour of its folder, which says nothing about the tab it stands under, and in the tree a violet folder stands beside an orange view.

## What Changes

- Every subject gets one colour family, the same in every class and every school year: `WMC` is orange everywhere. The families are given automatically; there is no setting and no way to change one.
- The row of the course in the sidebar and the course's sign in the line below the top bar carry the strong colour of the course's family.
- The tabs of the material and the material view carry tones of that family in place of the folder colours: eight tones per family, in turn a dark one with white text and a light one with dark text; the ninth tab starts over.
- A page takes its colour from the course: a page of the material has the tone of its tab instead of the colour of its folder, every other page the course's colour.
- While a course with material is chosen, the folders of the tree are neutral grey. Without a course, or for a course without a curriculum, the folders keep their colours.
- Coloured text on the page's ground (the page's number, the open page in the top bar) uses a darker tone of the family where the tone itself is too pale, and the tint of the material view keeps its contrast in the dark scheme.

## Capabilities

### New Capabilities

- `reader-course-colours`: which family a subject has and how it comes to it, and where the reader shows the family: the course's row and sign, the tabs' tones, a page's accent, the neutral folders.

### Modified Capabilities

- `reader-topic-tabs`: a tab shows its number on a tone of the course's family, no longer on the colour a theme gives that number.
- `reader-themes`: a numbered folder's colour and a page's accent from its folder hold only while no course with material is chosen.

## Impact

- Exam module: a table that keeps each subject's family, filled when a course is written and once for the courses there are; `lessonGuideCourses` (`exam/guide.js`) tells the reader the family of each course.
- Reader: `obsidian.js` (`getSideBar`, the attributes of `<html>`, the folder heads), `reader-themes.js`, `exam/client/guide.js` (tones in place of `topicOf`, the page's accent).
- Styles: `css/tokens.css` and `css/theme-tabellenbuch.css` (six families of nine colours in both schemes), `css/guide.css`, `css/sidebar.css`; the static check `test/reader-css.test.js` and a contrast check of every tone.
- Checks: `test/exam-guide.test.js`, `test/exam.test.js` (guide suite), `test/checks/views.js`, `test/checks/navigation-tree.js`; the shots of `AI/ui-review/shots/`.
- Docs: `DESIGN.md`, `docs-exam-module.md`, `docs-development.md` (what a further theme has to give), `AI/architecture.md`.
- No change of the MCP tools, of the teacher pages or of the lesson log page.
