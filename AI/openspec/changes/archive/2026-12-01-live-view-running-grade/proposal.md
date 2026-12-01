## Why

The live view of an online sitting shows a participant's grade only after they submitted. While the class is writing, the teacher cannot see how anyone is doing, although every answer is already saved on the server as it is chosen. Seeing the grade build up during the sitting tells the teacher early who is struggling and how hard the test turns out to be.

Source: AI/open-proposals.md — entry "Live-View: momentane Note während des Schreibens"

## What Changes

- **New:** while a participant of an online sitting is writing, the live view shows their **grade so far** in the Grade column: the grade their saved answers would give if they submitted now. A question without an answer counts as wrong, so everyone starts at the lowest grade of the scale and improves with every correctly answered question. The tooltip gives the points so far out of the total.
- **New:** the grade so far is set apart from a final grade (muted and italic, with its own explanation on mouse-over) until the attempt is submitted. Then the cell shows the final grade exactly as today.
- **New:** the grade so far follows each saved answer without reloading, carried by the change the live view already receives for a saved answer. No new event type.
- **Changed:** the live view's seating plan shows the grade so far on a writing participant's seat, set apart in the same way.
- **Unchanged:** the grade so far is for teachers only. The view for the class (projector) neither shows nor loads any grade or points, as before. The student is not shown it either. It changes neither the row order nor the row's colour or stripe.
- **Unchanged:** offline (paper) sittings: they have no answers in the system while being written and show no grade.
- **Changed:** the view for the class (projector) no longer shows "updating every 5 seconds" under the clock. The line only confused the class. It still updates every 5 seconds, and it still says "waiting for the connection…" while an update fails.
- **Checked, not needed:** marking the grade as a lower bound for tests with manually graded questions. An online test cannot hold a free-text question (`online-test`, "An online test holds no free-text question"), so every question of an online attempt is scored automatically and the grade so far is exact for the answers saved.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `online-test`: the view for the class shows no line about how it updates, only one while the connection is lost; the live view's grade requirement no longer shows "–" for a writing participant; a new requirement for the grade so far while writing.
- `seating-plan`: a writing participant's seat on the live view's plan shows the grade so far.

## Impact

- `exam/live.js`: `participantFrom` adds the grade so far for a writing attempt (scored with `scoreAttempt`, the one scoring rule); the view for the class strips it with the other grade keys; the stream's change handler stops scoring every participant just to read the sitting.
- `exam/routes-live.js`: the change handler reads the sitting without building the full participant list.
- `exam/client/live.js`: the view for the class leaves its connection line empty while polling works; the grade cell and the seat show the grade so far, muted and italic, with its own tooltip.
- `css/exam.css`: style for the grade so far.
- `i18n/en.json`, `i18n/de.json`: explanation and tooltip texts.
- `test/exam-seating.test.js` (server) and `test/exam.test.js` (browser): checks for the grade so far, its update on a saved answer, and its absence from the view for the class.
- No database, migration or new API route.
