/**
 * The hand-out day of a homework or project (`lesson-log-tasks` D2), the one
 * rule the lesson log and the submission window share, and the window of
 * dates it gives (submission-window-by-dates D1, D5):
 *
 *   - a homework: its handout's visible-from day while it has a handout file;
 *   - a project: the Vienna day of its first start, before that its planned
 *     start;
 *   - otherwise none (null).
 *
 * `handoutDayOf` is pure; `windowOf` reads the column's dates. Nothing here
 * knows the platform, so the submission modules and the lesson log can all
 * import it.
 */

import { viennaLocal } from "./client/periods.js";
import { addDays } from "./holidays.js";

/** The column kinds whose window runs from the hand-out day to the day before the due date. */
const taskKinds = Object.freeze(["homework", "project"]);
const isTask = (kind) => taskKinds.includes(kind);

/**
 * The hand-out day `YYYY-MM-DD` of a task of `kind` from its stored fields,
 * or null: `handoutPath` and `visibleFrom` of a homework's handout,
 * `firstStartedAt` (an ISO instant) and `plannedStart` of a project's run.
 */
export function handoutDayOf(kind, { handoutPath = null, visibleFrom = null, firstStartedAt = null, plannedStart = null } = {}) {
  if (kind === "homework") return handoutPath ? visibleFrom ?? null : null;
  if (kind === "project") return firstStartedAt ? viennaLocal(firstStartedAt).date : plannedStart ?? null;
  return null;
}

/** Whether the database has the homework handout table (migration 041). */
function hasHomeworkHandouts(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'homework_handout'").get() !== undefined;
}

/** The column's kind, date, hand-out day and whether it is an ended project, or undefined. */
export function taskDates(db, assessmentId) {
  const handout = hasHomeworkHandouts(db)
    ? "LEFT JOIN homework_handout h ON h.assessment_id = a.id AND a.kind = 'homework'"
    : "LEFT JOIN (SELECT NULL AS assessment_id, NULL AS path, NULL AS visible_from) h ON 0";
  const row = db
    .prepare(
      `SELECT a.kind, a.held_on, h.path AS handout_path, h.visible_from, r.first_started_at, r.planned_start, r.ended_at
       FROM assessment a ${handout}
       LEFT JOIN project_run r ON r.assessment_id = a.id AND a.kind = 'project'
       WHERE a.id = ?`
    )
    .get(assessmentId);
  if (!row) return undefined;
  const from = handoutDayOf(row.kind, { handoutPath: row.handout_path, visibleFrom: row.visible_from, firstStartedAt: row.first_started_at, plannedStart: row.planned_start });
  return { kind: row.kind, heldOn: row.held_on, from, ended: row.kind === "project" && row.ended_at !== null && row.ended_at !== undefined };
}

/** The window of a task with hand-out day `from` (or null) due on `heldOn`: `{ from, last, empty }`. */
export function windowFor(from, heldOn) {
  return { from: from ?? null, last: addDays(heldOn, -1), empty: from !== null && from !== undefined && from >= heldOn };
}

/**
 * The window of the homework or project `assessmentId` (design D1): `from`,
 * its hand-out day or null when it has none (its window then begins at its
 * creation); `last`, the day before its due date; `empty` when the due date
 * is not after the hand-out day. Null for any other column and an unknown id.
 */
export function windowOf(db, assessmentId) {
  const dates = taskDates(db, assessmentId);
  if (!dates || !isTask(dates.kind)) return null;
  return windowFor(dates.from, dates.heldOn);
}

/**
 * The day the platform's due date stands on (design D5): the day before the
 * column's date for a homework or project, the column's date for an offline
 * test. `row` names `kind` and `held_on`.
 */
export function dueDay(row) {
  return isTask(row.kind) ? addDays(row.held_on, -1) : row.held_on;
}
