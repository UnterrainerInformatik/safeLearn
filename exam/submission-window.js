/**
 * The submission window of a column's assignment (`submission-close`, design
 * D2-D4, D6; submission-window-by-dates D1-D7): whether students can still
 * newly accept it, and the events that open and close it.
 *
 * A homework's or project's window is the days from its hand-out day to the
 * day before its due date (`windowOf`); the server changes the stored state
 * only on events, never by a level rule:
 *
 *   - a hand-out day begins (the sweep, once per hand-out day, only after a
 *     server close)            → opened by the server
 *   - a homework's or project's due date is today or earlier (the sweep,
 *     once per due date)       → closed by the server
 *   - an offline test's date has passed (the sweep, once per date)
 *                               → closed by the server
 *   - a homework's or project's hand-out day or due date changes
 *     (`windowOnDatesChanged`)  → opened or closed by the server as the new
 *                                 window says, a teacher's state stays
 *   - an offline test's date moves to today or later while the server had
 *     closed it                 → opened by the server
 *   - a project ends            → closed by the server
 *   - a project starts (again)  → opened by the server
 *   - the teacher's switch      → as asked, by that teacher
 *
 * Every event only writes the desired state into `submission_assignment`
 * and marks it `window_dirty`, inside the transaction of the change that
 * caused it; `flushAssignments` sends it to the platform afterwards (design
 * D4). Nothing here talks to the network, and nothing happens on a platform
 * without the `close` capability (design D7). Kept apart from
 * `submissions.js`, so `projects.js`, `gradebook.js` and `tests.js` can call
 * it without importing the service that imports them.
 */

import { now, viennaToday } from "./classes.js";
import { dueDay, taskDates, windowFor, windowOf } from "./handout-day.js";
import { platform } from "./submission-platform/index.js";
import { closesWindows, hasSubmissionTables, serverActor } from "./submission-link.js";

export { closesWindows, dueDay, serverActor, windowOf };


const isTask = (kind) => kind === "homework" || kind === "project";

/** Whether the database knows the hand-out day marker (migration 055). */
export function hasWindowDates(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('submission_assignment') WHERE name = 'opened_for_date'").get() !== undefined;
}

/** Where `today` lies against a task's window: `before` its hand-out day, `inside`, or `ended` (an empty window counts as ended). */
function phaseOf(window, heldOn, today) {
  if (window.from !== null && today < window.from) return "before";
  if (window.empty || heldOn <= today) return "ended";
  return "inside";
}

/** The column's assignment row with the column's kind, date and dates, or undefined. */
function windowRow(db, assessmentId) {
  if (!closesWindows() || assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return undefined;
  const row = db
    .prepare(
      `SELECT s.*, a.kind, a.held_on FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id
       WHERE s.assessment_id = ? AND s.platform = ? ORDER BY s.rowid`
    )
    .get(assessmentId, platform().id);
  if (!row) return undefined;
  if (!isTask(row.kind)) return row;
  const dates = taskDates(db, assessmentId);
  return { ...row, window: windowFor(dates.from, dates.heldOn), ended: dates.ended };
}

/**
 * Stores the desired window and marks it to be written. A failed update's
 * reason is cleared, as a rename clears it, so the flush sends it; a never
 * created assignment keeps its state and carries the window into its creation.
 * `forDate` sets `closed_for_date`, `openedFor` sets `opened_for_date`; left
 * out, each stays.
 */
function writeWindow(db, assessmentId, { closed, by, forDate = undefined, openedFor = undefined, at = now() }) {
  db.prepare(
    `UPDATE submission_assignment
     SET closed = ?, closed_at = ?, closed_by = ?, closed_for_date = CASE WHEN ? THEN ? ELSE closed_for_date END,
         window_dirty = 1, error = CASE WHEN state = 'stale' THEN NULL ELSE error END, updated_at = ?
     WHERE assessment_id = ?`
  ).run(closed ? 1 : 0, at, by, forDate === undefined ? 0 : 1, forDate ?? null, at, assessmentId);
  if (openedFor !== undefined && hasWindowDates(db)) markOpenedFor(db, assessmentId, openedFor);
}

/** Records the hand-out day the server opened the column's assignment for (design D2). */
function markOpenedFor(db, assessmentId, day) {
  db.prepare("UPDATE submission_assignment SET opened_for_date = ? WHERE assessment_id = ?").run(day, assessmentId);
}

/** Whether the window's last change was the server's, or no one's. */
const serverOwned = (row) => row.closed_by === serverActor || row.closed_by === null || row.closed_by === undefined;

/** A project ended: its assignment closes. Inside the end's transaction. */
export function windowOnProjectEnd(db, assessmentId, at = now()) {
  const row = windowRow(db, assessmentId);
  if (!row || row.closed) return;
  writeWindow(db, assessmentId, { closed: true, by: serverActor, at });
}

/**
 * A project started, for the first time or again: its assignment opens, for
 * its hand-out day, so the sweep does not open it again. A start after the
 * window has ended counts as the opening for that due date, so the sweep does
 * not close it again until the date changes (design D6). Inside the start's
 * transaction, after the start's own write.
 */
export function windowOnProjectStart(db, assessmentId, at = now()) {
  const row = windowRow(db, assessmentId);
  if (!row) return;
  const ended = phaseOf(row.window, row.held_on, viennaToday(at)) === "ended";
  if (row.closed) {
    writeWindow(db, assessmentId, { closed: false, by: serverActor, at, forDate: ended ? row.held_on : undefined, openedFor: row.window.from });
    return;
  }
  if (ended) db.prepare("UPDATE submission_assignment SET closed_for_date = ? WHERE assessment_id = ?").run(row.held_on, assessmentId);
  if (hasWindowDates(db)) markOpenedFor(db, assessmentId, row.window.from);
}

/**
 * A homework's or project's hand-out day or due date may have changed
 * (design D3): today inside the window opens an assignment the server had
 * closed; today before the hand-out day, or after the window, closes one the
 * server had opened or no one had closed - after the window for that due
 * date, unless a start or a teacher already held it for that date. A
 * teacher's state stays, and so does an ended project's close: only its
 * start opens it. Inside the transaction of the change.
 */
export function windowOnDatesChanged(db, assessmentId, today = viennaToday()) {
  const row = windowRow(db, assessmentId);
  if (!row || !isTask(row.kind) || row.ended) return;
  const phase = phaseOf(row.window, row.held_on, today);
  if (phase === "inside") {
    if (row.closed && row.closed_by === serverActor) writeWindow(db, assessmentId, { closed: false, by: serverActor, openedFor: row.window.from ?? undefined });
    return;
  }
  if (row.closed || !serverOwned(row)) return;
  if (phase === "ended" && row.closed_for_date === row.held_on) return;
  writeWindow(db, assessmentId, { closed: true, by: serverActor, forDate: phase === "ended" ? row.held_on : undefined });
}

/**
 * A column's date moved from `before` to the date it has now. A homework's or
 * project's window follows its dates (`windowOnDatesChanged`). An offline
 * test's assignment the server had closed opens when the new date is today or
 * later; a teacher's close stays (design D2). A new date still in the past
 * re-arms the sweep by itself, since the window was closed for the old date.
 * Inside the redate's transaction.
 */
export function windowOnRedate(db, assessmentId, before, today = viennaToday()) {
  const row = windowRow(db, assessmentId);
  if (!row) return;
  if (isTask(row.kind)) return windowOnDatesChanged(db, assessmentId, today);
  if (row.held_on === before) return;
  if (!row.closed || row.closed_by !== serverActor || row.held_on < today) return;
  writeWindow(db, assessmentId, { closed: false, by: serverActor });
}

/**
 * The teacher's switch: closes or opens the assignment as `username`. Used
 * after the window has ended - a homework's or project's due date today or
 * earlier, an empty window, an offline test's date passed - it counts as that
 * date's close, so the sweep does not close a reopened assignment again for
 * that date.
 */
export function windowByTeacher(db, assessmentId, closed, username, today = viennaToday()) {
  const row = windowRow(db, assessmentId);
  if (!row) return false;
  const passed = isTask(row.kind) ? phaseOf(row.window, row.held_on, today) === "ended" : row.held_on < today;
  writeWindow(db, assessmentId, { closed, by: username, forDate: passed ? row.held_on : undefined });
  return true;
}

/**
 * The window a just inserted assignment row starts with (design D4): a
 * homework's or project's is closed by the server before its hand-out day,
 * after its window has ended (for that due date) and while the project has
 * ended, and otherwise open, for its hand-out day; an offline test's is
 * closed when its date has passed. Inside the creation's transaction.
 */
export function initialWindow(db, assessmentId, today = viennaToday()) {
  const row = windowRow(db, assessmentId);
  if (!row || row.closed) return;
  if (!isTask(row.kind)) {
    if (row.held_on < today) writeWindow(db, assessmentId, { closed: true, by: serverActor, forDate: row.held_on });
    return;
  }
  const phase = phaseOf(row.window, row.held_on, today);
  if (row.ended || phase !== "inside") {
    writeWindow(db, assessmentId, { closed: true, by: serverActor, forDate: phase === "ended" ? row.held_on : undefined });
    return;
  }
  if (row.window.from !== null && hasWindowDates(db)) markOpenedFor(db, assessmentId, row.window.from);
}

/** The assignments of open school years on the platform with the window's fields, one per column. */
function sweepRows(db, where) {
  return db
    .prepare(
      `SELECT s.assessment_id AS id, MIN(s.rowid) AS row_id, a.kind, a.held_on FROM submission_assignment s
       JOIN assessment a ON a.id = s.assessment_id
       JOIN course k ON k.id = a.course_id
       JOIN class c ON c.id = k.class_id
       JOIN school_year y ON y.id = c.school_year_id
       WHERE s.platform = ? AND y.closed_at IS NULL AND ${where}
       GROUP BY s.assessment_id ORDER BY s.assessment_id`
    )
    .all(platform().id)
    .map((row) => ({ ...row, ...db.prepare("SELECT closed, closed_by, closed_for_date FROM submission_assignment WHERE rowid = ?").get(row.row_id) }));
}

/** Whether the sweep can act: the close capability and the tables. */
const sweepable = (db) => closesWindows() && hasSubmissionTables(db);

/**
 * The sweep's closing (design D2, `submission-close` D6), outside closed
 * school years: every open assignment of a homework or project whose window
 * has ended - its due date today or earlier, or an empty window - and every
 * open assignment of an offline test whose date is before `today`, that was
 * not closed for that date yet, is closed by the server for that date.
 * Answers the ids it closed; the caller flushes.
 */
export function closeDueWindows(db, today = viennaToday()) {
  if (!sweepable(db)) return [];
  const closed = [];
  for (const row of sweepRows(db, "s.closed = 0 AND (s.closed_for_date IS NULL OR s.closed_for_date <> a.held_on)")) {
    if (isTask(row.kind)) {
      const dates = taskDates(db, row.id);
      if (phaseOf(windowFor(dates.from, dates.heldOn), row.held_on, today) !== "ended") continue;
    } else if (row.held_on >= today) continue;
    writeWindow(db, row.id, { closed: true, by: serverActor, forDate: row.held_on });
    closed.push(row.id);
  }
  return closed;
}

/**
 * The sweep's opening (design D2): every homework's or project's assignment
 * the server closed, whose hand-out day has begun and whose window has not
 * ended, and that the server did not open for that hand-out day yet, opens -
 * never a teacher's close, never an ended project's. Answers the ids it
 * opened; the caller flushes.
 */
export function openDueWindows(db, today = viennaToday()) {
  if (!sweepable(db) || !hasWindowDates(db)) return [];
  const opened = [];
  for (const row of sweepRows(db, `s.closed = 1 AND s.closed_by = '${serverActor}' AND a.kind IN ('homework', 'project')`)) {
    const dates = taskDates(db, row.id);
    if (dates.ended || dates.from === null) continue;
    if (phaseOf(windowFor(dates.from, dates.heldOn), row.held_on, today) !== "inside") continue;
    const marked = db.prepare("SELECT opened_for_date FROM submission_assignment WHERE rowid = ?").get(row.row_id).opened_for_date;
    if (marked === dates.from) continue;
    writeWindow(db, row.id, { closed: false, by: serverActor, openedFor: dates.from });
    opened.push(row.id);
  }
  return opened;
}

/**
 * The one-time rewrite after migration 055 (design D7), at the first sweep:
 * every open homework's or project's assignment whose window was last changed
 * by the server or by no one and whose hand-out day lies after `today`
 * closes, then the marker goes. The sweep's closing handles the windows that
 * have ended; a teacher's state stays. Answers the ids it closed.
 */
export function rewriteWindowsOnce(db, today = viennaToday()) {
  if (!sweepable(db) || !hasWindowDates(db)) return [];
  if (!db.prepare("SELECT 1 FROM submission_window_rewrite").get()) return [];
  const closed = [];
  for (const row of sweepRows(db, `s.closed = 0 AND (s.closed_by IS NULL OR s.closed_by = '${serverActor}') AND a.kind IN ('homework', 'project')`)) {
    const dates = taskDates(db, row.id);
    if (dates.from === null || today >= dates.from) continue;
    writeWindow(db, row.id, { closed: true, by: serverActor });
    closed.push(row.id);
  }
  db.prepare("DELETE FROM submission_window_rewrite").run();
  return closed;
}
