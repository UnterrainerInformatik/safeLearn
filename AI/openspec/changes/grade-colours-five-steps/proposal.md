## Why

The module colours a grade in three steps: green for a 1 or 2, nothing for a 3 or 4, red for a 5. A 3 and a 4 look alike, and so do a 1 and a 2, so a glance at the sheet, the evaluation or the seating plan does not tell them apart. Gerald asked on 2026-12-08 for one colour per grade: light green, dark green, yellow, orange, red.

## What Changes

- Each grade gets its own colour: **1** light green, **2** dark green, **3** yellow, **4** orange, **5** red, each with a light-mode and a dark-mode variant. A row or cell **without a grade** stays neutral.
- This applies everywhere the grade colours are used today: the sheet's student rows, a student's record and results tables, the grading scale's table, the evaluation's bars, and the grade frames on the attendance page and the seating plan.
- The other row colours (a test's state, a participant's status, flags) keep their good, bad, warn and info tones unchanged.

## Capabilities

### New Capabilities

### Modified Capabilities
- `exam-ui-conventions`: the row colours gain five grade tones beside good, bad, warn and info.
- `gradebook-sheet`: "Rows are coloured by their grade" uses one colour per grade.
- `gradebook`: "The grading scale shows the grade colours" shows all five.
- `offline-test`: the attendance page's grade frames use one colour per grade.
- `test-evaluation`: the distribution's bars use one colour per grade.

## Impact

- `exam/client/row-tone.js` (`gradeTone`), `css/exam.css` (tone variables, `data-tone` and `data-grade-tone` rules), `exam/client/live.js` comment.
- `test/exam-row-tone.test.js`, colour assertions in `test/exam.test.js`, `docs-exam-module.md` where it names the grade colours.
- No server, API or data change.
