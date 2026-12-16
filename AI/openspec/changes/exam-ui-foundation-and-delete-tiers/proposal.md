Source: AI/open-proposals.md ("1 · Grundlage: ein Stil für Felder, Dialoge, Tabellen und Rückmeldungen" and "2 · Löschen in drei Stufen nach Schaden")

## Why

Only the buttons of the exam module have a style of their own. Fields, selects, dialogs and tables look like browser defaults, stay white in dark mode, and hide the reason of a refused value in a tooltip. Every destructive action asks in the same way, so a double click deletes at once, and discarding a test with 20 results costs as little as taking a student off a list. The four further proposals of the UI review build on these parts, so they come first, and together: the strongest delete tier needs the new dialog.

## What Changes

- One set of design values (spacing, radii, colours in light and dark, two sizes of secondary text) that the module's stylesheet uses throughout.
- One style each for text field, select, checkbox, textarea, dialog and table, in light and dark mode.
- One form pattern: label above the field, hint below it, no example values as placeholders, a required field marked only after it was left.
- Link buttons look exactly like buttons.
- A refused value shows its reason at the field. One save status per page replaces the sentence "Every field is saved as it changes".
- One help pattern: explanations fold away behind a "?" at the section's title, remembered per user. The permanent explanations in the gradebook, pool, project, make-up, offline test and column dialog move there.
- Pointer targets of at least 24 × 24 px; icons from the Lucide set instead of characters.
- Destructive actions are confirmed in three tiers:
  - **can be taken back** (student off a roster, question out of an unwritten test, bench, teacher off a class): done at once, with Undo for eight seconds;
  - **final, without student data**: second click on the same button, which counts only after 400 ms without a click;
  - **final, with student data**: a dialog of the page that names what is lost.
- **BREAKING** (for teachers' habits only): the rule "one way to confirm, by a second click" ends.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `exam-ui-conventions`: the two-click rule is replaced by three tiers; the save hint becomes a save status; new requirements for fields, dialogs, tables, forms, help, targets and icons.
- `exam-record-maintenance`: deleting records, ending a sitting, rescheduling over attempts and discarding a test are confirmed in the dialog.
- `class-roster`: taking a student off the roster can be undone.
- `seating-plan`: removing a bench can be undone, its students' seats included.

## Impact

- Client: `css/exam.css`, `exam/client/frame.js` and every element module that confirms, saves, explains or opens a dialog; a new icon module.
- Server: a short-lived undo for three kinds of removal, with one new route. No migration; existing answer bodies and the MCP tools stay as they are.
- Texts: `i18n/de.json`, `i18n/en.json`.
- Tests: the browser checks that click twice, plus new ones for the tiers, the styles and the undo.
