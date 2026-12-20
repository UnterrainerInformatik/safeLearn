## Why

Marking what was held is now what a teacher does most often in the module, after nearly every lesson. Today it takes the bar (course, Planning, Lesson log), scrolling to the week and two menu clicks per lesson. The start page does not help: "Your next lessons" only shows lessons from now on, so the lesson that just ended — the one to check off — is never there.

Source: conversation of 2026-12-20 (variants 1 and 2 of "a faster way to a class's lesson log")

## What Changes

- The start page gains a section **"To check off"** (*Abhaken*) above "Your next lessons": the signed-in teacher's lessons of the last 14 days that have started, take place and still hold a page or text entry not marked as held, latest first, as tiles like those of the next lessons. On a tile the teacher marks an entry as held and takes the mark back, marks all the lesson's entries as held, and uses "Reached up to …" — without opening the lesson log. A tile whose entries are all held stays until the page is left, marked as done. Older lessons with entries not held are counted in one line that leads to the lesson log.
- Each course card on the start page carries a third link, **Lesson log**, beside Gradebook and Tests, where the course has a lesson log.
- The lesson log opens at the oldest of the signed-in teacher's lessons of the last 14 days that still holds an entry not held, and otherwise at the current week as before. This applies to every way into it: the bar, the course page, the cards, the tiles.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `exam-home`: new requirement for the section "To check off"; the course cards gain the link Lesson log.
- `lesson-plan`: the page opens at the oldest lesson still to check off, instead of always at the current week.

## Impact

- `exam/home.js`: new read `lessonsToCheck` next to `lessonsAhead`; `exam/routes-classes.js`: its route (loaded after the rest of the page, like the next lessons).
- `exam/client/classes.js`: the section's tiles, reusing the held toggle, "Mark all as held" and the "Reached up to …" dialog of `exam/client/plan.js` (factored out so both pages share them); the card link.
- `exam/plan.js` / plan route: the answer names the lesson to open at; `exam/client/plan.js` scrolls there.
- Uses the existing endpoints for held and "Reached up to …"; no new write, no migration.
- i18n: new keys in `i18n/en.json` and `i18n/de.json`.
- Tests: `test/exam-home.test.js` (or the exam suite's home group) and the lesson log's opening position.
