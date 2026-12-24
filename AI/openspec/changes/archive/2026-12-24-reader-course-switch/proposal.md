Source: AI/open-proposals.md ("Kursleiste als Schalter: eigene Liste statt select", Gerald, 2026-12-24)

Depends on: `reader-course-colours` (the colour of a course's family). Apply after it.

## Why

The row of the course names the course in large letters, yet the way to another course is a small field "Course" at its right end with the browser's own list behind it: a second, smaller target beside the thing one wants to change, and a list that cannot show the colours that tell the courses apart.

## What Changes

- The native `select` and the field "Course" at the right of the row go.
- For a reader with more than one course the whole row is the switch: a click on it opens a list below it, built by the reader itself.
- The list names every course by subject and class on the strong colour of its family, and marks the course in effect with a check mark, not by colour alone. Choosing an entry changes the course as the `select` did.
- The list is worked like a native one: arrow keys, Home and End, a typed letter, Enter or Space to choose, Escape or a click beside it to close.
- With one course the row is a label and nothing to click.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reader-lesson-guide`: how the reader chooses the course: the row itself opens a list of the reader's own make, with each course on its colour and the keyboard of a native list.

## Impact

- Reader: `obsidian.js` (`getSideBar`: the row as a button with its list), `obsidian-page.js` (opening, closing, keys; `chooseGuideCourse` stays the one way a course is changed), `exam/client/guide.js` (the row follows a change; no `select` to set back after a failure).
- Styles: `css/guide.css` (the row as a button, the list, the check mark; the rules of `.sl-guide-choice` go).
- i18n: `en.json`, `de.json` (the row's name for assistive technology, the list's name).
- Checks: the guide suite of `test/exam.test.js` and `test/checks/views.js`, which choose a course through the `select` today.
- No change of the module's routes, of the preference `gc` or of the top bar's lesson log menu.
