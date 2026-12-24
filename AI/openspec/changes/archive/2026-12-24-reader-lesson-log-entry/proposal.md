Source: AI/open-proposals.md ("1. Lehrstoff-Knopf in der oberen Leiste und Lehrstoff als Startseite", Gerald, 2026-12-24)

## Why

The lesson log page of a course (the grid of weeks with the course's info page below it) is the most important overview a student has, and today it is two steps away: the "Tests" button, then the link at the course on `/exam/my`. Students should reach it from every page with one click, and land on it when they open the instance.

## What Changes

- A "Lesson log" button ("Lehrstoff") stands beside the "Tests" button in the top bar, for a session not acting as a teacher that has at least one course with a lesson log. With one course it leads straight to that course's lesson log page; with several it opens a list that names each course by subject and class. On a phone it shows its icon alone.
- The course chosen in that list is the course the sidebar's lesson log view remembers (preference `gc`), and the other way round.
- The settings menu gets one choice "Start with" in place of the toggle "Remember last visited page": start page, lesson log, last visited page. "Lesson log" is offered only to a reader who has the button.
- Opening the instance's root follows that choice. A student with a lesson log course who has never chosen starts on the lesson log (Gerald, 2026-12-24); every other reader keeps what they have today. The choice applies to the root address only: a link to a page opens that page, and the home icon still leads to the start page.
- The stored toggle `sl` is read as before for readers who have not chosen; the page script no longer turns a stored "off" back on (`sl: a.sl || 1`).

## Capabilities

### New Capabilities
- `reader-lesson-log-entry`: how a student reaches the lesson log page of a course from the reader - the button in the top bar, the list of courses, and which page the instance's root opens.

### Modified Capabilities
- `reader-settings-menu`: the content group holds the choice "Start with" instead of the toggle for the last visited page.

## Impact

- `obsidian.js`: the top bar (button and list), the settings menu, a registration for the student's lesson log courses beside `registerLessonGuide`.
- `obsidian-page.js`: the list's behaviour, storing `gc` and the new preference `st`, the `sl` default.
- `app.js`: the redirect of `/`.
- `permission-context.js`: reading `st` with the other preferences.
- `exam/guide.js`, `exam/index.js`: the courses a user is a student of that have a lesson log.
- `i18n/en.json`, `i18n/de.json`, `css/`.
- Checks: unit tests of the courses and of the start decision, browser checks for the button, the list, the setting and the root; `anonymous.test.js` where it drives the toggle.
- No schema change, no new route, no change to the lesson log page itself. Teachers are not affected: they reach the lesson logs of their courses from the module's home.
