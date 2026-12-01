## Why

The bar's "new class" dialog grows with its lists. With a long student list from the directory and the long teacher list below it, the dialog becomes taller than the window, and its Create and Cancel buttons end up below the bottom edge. The page behind a modal dialog cannot be scrolled, so the dialog can no longer be finished or closed with the mouse. The two lists already scroll on their own (`sl-exam-checklist-long`, at most 50 % of the window each), but two of them stacked under the other fields still overflow.

Source: AI/open-proposals.md — entry "Redesign: Dialog „Neue Klasse“"

## What Changes

- **Changed:** every dialog the bar opens to create a record (new school year, new class, new course) is split into three parts: the heading at the top, the content in the middle, and an **action row** at the bottom holding the create button, Cancel and the message line. The dialog is never taller than the window. The heading and the action row stay in view, and only the content in the middle scrolls when it does not fit.
- **Changed:** Create and Cancel stand side by side in that action row. Before, Create was the last line of the content and Cancel a separate line below it.
- **Changed:** an error from creating (for example a refused duplicate) appears in the action row next to the buttons, so it is visible without scrolling.
- **Unchanged:** the new school year's date fields keep their calendar standing out over the dialog's edge. The year and course dialogs have few fields, always fit, and do not scroll. The two long lists in the class dialog keep scrolling on their own inside the scrolling content.
- **Checked, unchanged:** the module's other dialogs (evaluation, handout picker, seating popup, gradebook dialog) are not opened from the bar and are not part of this change.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `exam-navigation`: a new requirement that the bar's creation dialogs keep their heading and actions in view and never grow taller than the window.

## Impact

- `exam/client/bar.js` (`openCreator`): builds the dialog as heading, scrolling body and action row.
- `exam/client/classes.js` (`YearNew`, `ClassNew`, `CourseNew`): put their create button and message line into the dialog's action row. A submit button outside its form keeps submitting it through the `form` attribute.
- `css/exam.css`: layout of the creation dialog (flex column, height limited to the window, scrolling body, action row). The existing `overflow: visible` on `.sl-exam-dialog` stays for the module's other dialogs.
- `test/exam.test.js`: a browser check that opens the class dialog in a low window with a long list and finds Create and Cancel inside the window.
- No server, API or data changes.
