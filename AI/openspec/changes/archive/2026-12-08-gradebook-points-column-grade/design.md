## Context

The sheet (`exam/client/gradebook.js`) draws each manual-test, short-test and homework result as an `input.sl-exam-cell` showing points or a percentage. Online and paper-test columns already render their grade with `gradeOn(result.value, this.scale)`, which mirrors the server's `gradeFor`. The course's scale is loaded with the overview (`overview.scale`). A row is marked client-side by `markRows` (`tr.is-marked`) on click and on focusin. Arrow keys move the focus by querying `input.sl-exam-cell[data-row][data-col]`. A group factor's counted value is shown in `.sl-exam-counted` as `→ 90 %`.

## Goals / Non-Goals

**Goals:** a grade beside or instead of the points in point-based test columns, purely in the client, with no change to entry, saving or navigation.

**Non-Goals:** grades for columns in percent or for homework; any server or API change; a grade on the student's own pages.

## Decisions

**D1 – Scope: manual and short tests with a maximum.** The request names tests with points. Homework is points too, but a grade per homework is not how it is read. Percent columns are left out because the request is about points. This is a one-line condition (`isPointsTest(column)`), easy to widen later.

**D2 – CSS decides by the row's mark, no redraw.** Each such cell gets a `.sl-exam-points-grade` span next to the input. CSS hides the input visually in rows without `.is-marked` and shows the grade large in its place. In `tr.is-marked` the input is shown and the grade is shown small after it, like `.sl-exam-counted`. Alternative: redraw the cell on mark changes. Rejected: it would fight the field's save state and focus.

**D3 – The hidden input stays focusable.** `display: none` would make the arrow-key target unfocusable. Instead the input is collapsed (zero width, no padding or border, transparent) but stays in the layout, so `focus()` works. Focusin marks the row, which shows the input at once. A click on the grade text focuses the input, with `mousedown` default prevented like the online-test cell, so the sheet does not shift under the pointer.

**D4 – The grade follows the stored result.** The grade is computed from `stored.value` with `gradeOn`. It is refreshed in `onSaved` together with `showCounted`, not on every keystroke, so it always shows what is saved. The hover title uses `testResultTitle`, which already gives `17/24 · 70,8 %`.

**D5 – Read-only sheet.** Where the sheet is not editable, `cellText` with the scale returns the grade for these columns, with the same title. The counted `→ 90 %` text is not shown there: the grade already includes the factor, and the factor stays on hover.

## Risks / Trade-offs

- [A collapsed input in unmarked rows could still be reached with Tab and type unseen] → focusin marks the row before the next paint, so the field is visible as soon as it has the focus.
- [Client and server grade could differ] → `gradeOn` already mirrors `gradeFor` in basis points and is used for online tests; the browser check compares a threshold case.
- [In the marked row the counted `→ 90 %` and the grade both show] → the grade follows the counted span, so the row reads `18 → 90 % → 1`; acceptable, both are small text.
