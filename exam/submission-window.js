/**
 * The submission window of a column's assignment (`submission-close`, design
 * D2-D4, D6): whether students can still newly accept it, and the events
 * that open and close it.
 *
 * The server changes the window only on events, never by a level rule:
 *
 *   - a project ends            → closed by the server
 *   - a project starts (again)  → opened by the server
 *   - a homework's or offline test's date has passed (the sweep notices it,
 *     once per date)            → closed by the server
 *   - such a date moves to today or later while the server had closed it
 *                               → opened by the server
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
import { platform } from "./submission-platform/index.js";
import { closesWindows, hasSubmissionTables, serverActor } from "./submission-link.js";

export { closesWindows, serverActor };

/** The column's assignment row with the column's kind and date, or undefined. */
function windowRow(db, assessmentId) {
  if (!closesWindows() || assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return undefined;
  return db
    .prepare(
      `SELECT s.*, a.kind, a.held_on FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id
       WHERE s.assessment_id = ? AND s.platform = ?`
    )
    .get(assessmentId, platform().id);
}

/** Whether the column's date closes its window: a homework's or offline test's, not a project's (design D3). */
const dateCloses = (row) => row.kind !== "project";

/**
 * Stores the desired window and marks it to be written. A failed update's
 * reason is cleared, as a rename clears it, so the flush sends it; a never
 * created assignment keeps its state and carries the window into its creation.
 */
function writeWindow(db, assessmentId, { closed, by, forDate = undefined, at = now() }) {
  db.prepare(
    `UPDATE submission_assignment
     SET closed = ?, closed_at = ?, closed_by = ?, closed_for_date = CASE WHEN ? THEN ? ELSE closed_for_date END,
         window_dirty = 1, error = CASE WHEN state = 'stale' THEN NULL ELSE error END, updated_at = ?
     WHERE assessment_id = ?`
  ).run(closed ? 1 : 0, at, by, forDate === undefined ? 0 : 1, forDate ?? null, at, assessmentId);
}

/** A project ended: its assignment closes. Inside the end's transaction. */
export function windowOnProjectEnd(db, assessmentId, at = now()) {
  const row = windowRow(db, assessmentId);
  if (!row || row.closed) return;
  writeWindow(db, assessmentId, { closed: true, by: serverActor, at });
}

/** A project started, for the first time or again: its assignment opens. Inside the start's transaction. */
export function windowOnProjectStart(db, assessmentId, at = now()) {
  const row = windowRow(db, assessmentId);
  if (!row || !row.closed) return;
  writeWindow(db, assessmentId, { closed: false, by: serverActor, at });
}

/**
 * A column's date moved from `before` to the date it has now: the
 * assignment of a homework or offline test the server had closed opens when
 * the new date is today or later. A teacher's close stays (design D2). A new
 * date still in the past re-arms the sweep by itself, since the window was
 * closed for the old date. Inside the redate's transaction.
 */
export function windowOnRedate(db, assessmentId, before, today = viennaToday()) {
  const row = windowRow(db, assessmentId);
  if (!row || !dateCloses(row) || row.held_on === before) return;
  if (!row.closed || row.closed_by !== serverActor || row.held_on < today) return;
  writeWindow(db, assessmentId, { closed: false, by: serverActor });
}

/**
 * The teacher's switch: closes or opens the assignment as `username`. Used
 * after a homework's or offline test's date, it counts as that date's close,
 * so the sweep does not close a reopened assignment again for that date.
 */
export function windowByTeacher(db, assessmentId, closed, username, today = viennaToday()) {
  const row = windowRow(db, assessmentId);
  if (!row) return false;
  const passed = dateCloses(row) && row.held_on < today;
  writeWindow(db, assessmentId, { closed, by: username, forDate: passed ? row.held_on : undefined });
  return true;
}

/**
 * The window a just inserted assignment row starts with: closed by the
 * server when it is a homework's or offline test's whose date has passed,
 * so it is created closed (design D4). Inside the creation's transaction.
 */
export function initialWindow(db, assessmentId, today = viennaToday()) {
  const row = windowRow(db, assessmentId);
  if (!row || !dateCloses(row) || row.held_on >= today || row.closed) return;
  writeWindow(db, assessmentId, { closed: true, by: serverActor, forDate: row.held_on });
}

/**
 * The sweep's marking (design D6): every open assignment of a homework or
 * offline test whose date is before `today` and that was not closed for that
 * date yet, outside closed school years, is closed by the server for that
 * date. Answers the ids it closed; the caller flushes.
 */
export function closeDueWindows(db, today = viennaToday()) {
  if (!closesWindows() || !hasSubmissionTables(db)) return [];
  const rows = db
    .prepare(
      `SELECT s.assessment_id AS id, a.held_on FROM submission_assignment s
       JOIN assessment a ON a.id = s.assessment_id
       JOIN course k ON k.id = a.course_id
       JOIN class c ON c.id = k.class_id
       JOIN school_year y ON y.id = c.school_year_id
       WHERE s.platform = ? AND a.kind <> 'project' AND a.held_on < ? AND s.closed = 0
         AND (s.closed_for_date IS NULL OR s.closed_for_date <> a.held_on) AND y.closed_at IS NULL`
    )
    .all(platform().id, today);
  for (const row of rows) writeWindow(db, row.id, { closed: true, by: serverActor, forDate: row.held_on });
  return rows.map((row) => row.id);
}
