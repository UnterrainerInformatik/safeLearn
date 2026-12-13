/**
 * The accept link a column's handouts show as `REPO_LINK` (`submission-platform`,
 * design D8): the link of the column's assignment while the instance has a
 * platform and the assignment is created or out of date. Kept apart from
 * `submissions.js`, so `tests.js` and `projects.js` can ask without importing
 * the service that imports them.
 */

import { englishText } from "./classes.js";
import { platform } from "./submission-platform/index.js";

/** The variable the module fills with the accept link; the existing handouts already use this name. */
export const repoLinkVariable = "REPO_LINK";

/** Who the server's own window changes are recorded as (`submission-close`, design D4). */
export const serverActor = "auto";

/** Whether the instance's platform opens and closes assignments (`submission-close`, design D7). */
export function closesWindows() {
  return platform()?.capabilities?.has("close") === true;
}

/**
 * The submission window of an assignment row as a page or a tool reads it,
 * or undefined without the close capability (`submission-close`):
 * `{ closed, since, by, byServer, dirty }`. `since` and `by` are the last
 * change, null while the window never changed; `dirty` while it is not
 * written to the platform yet.
 */
export function windowView(row) {
  if (!closesWindows() || !row || row.closed === undefined) return undefined;
  return {
    closed: row.closed === 1,
    since: row.closed_at ?? null,
    by: row.closed_by ?? null,
    byServer: row.closed_by === serverActor,
    dirty: row.window_dirty === 1,
  };
}

/** Whether the database has the submission tables (migration 035). */
export function hasSubmissionTables(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'submission_assignment'").get() !== undefined;
}

/** The accept link of the column `assessmentId`, or null while it has none the handouts may show. */
export function repoLink(db, assessmentId) {
  const adapter = platform();
  if (!adapter || assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return null;
  const row = db
    .prepare("SELECT accept_link FROM submission_assignment WHERE assessment_id = ? AND platform = ? AND state IN ('created', 'stale')")
    .get(assessmentId, adapter.id);
  return row?.accept_link ?? null;
}

/** A stored error (`{ key, params }` JSON) as `{ key, params, message }`, the message English for the log and MCP. */
function storedError(text) {
  if (!text) return null;
  try {
    const { key, params = {} } = JSON.parse(text);
    return { key, params, message: englishText(key, params) };
  } catch {
    return { key: null, params: {}, message: String(text) };
  }
}

/**
 * The assignment of the column `assessmentId` as a page and a tool read it,
 * or null when it has none, or undefined without a platform - so a caller
 * leaves the field out entirely (`submission-platform`: without a platform
 * these results are absent). `state` is `pending`, `created`, `stale` (out of
 * date) or `failed`; `error` carries the platform's reason of the last
 * failure. With the close capability it carries `window` (see `windowView`).
 */
export function assignmentView(db, assessmentId) {
  const adapter = platform();
  if (!adapter) return undefined;
  if (assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return null;
  const row = db.prepare("SELECT * FROM submission_assignment WHERE assessment_id = ?").get(assessmentId);
  if (!row) return null;
  let binding = {};
  try {
    binding = JSON.parse(row.binding);
  } catch {
    // Shown without org and classroom.
  }
  return {
    platform: row.platform,
    label: row.platform === adapter.id ? adapter.label : row.platform,
    org: binding.org ?? null,
    classroom: binding.classroom ?? null,
    state: row.state,
    slug: row.slug ?? null,
    template: row.template ?? null,
    acceptLink: row.state === "created" || row.state === "stale" ? row.accept_link : null,
    error: storedError(row.error),
    updatedAt: row.updated_at,
    ...(windowView(row) === undefined ? {} : { window: windowView(row) }),
  };
}
