/**
 * The accept link a column's handouts show as `REPO_LINK` (`submission-platform`,
 * design D8): the link of the column's assignment while the instance has a
 * platform and the assignment is created or out of date. Kept apart from
 * `submissions.js`, so `tests.js` and `projects.js` can ask without importing
 * the service that imports them.
 */

import { englishText } from "./classes.js";
import { windowOf } from "./handout-day.js";
import { platform } from "./submission-platform/index.js";
import { i18nFor } from "../i18n/server.js";
import { languageOf, localeOf } from "../i18n/t.js";

/** The variable the module fills with the accept link; the existing handouts already use this name. */
export const repoLinkVariable = "REPO_LINK";

/** Who the server's own window changes are recorded as (`submission-close`, design D4). */
export const serverActor = "auto";

/** Whether the instance's platform keeps group teams (`submission-groups`, design D10). */
export function keepsTeams() {
  return platform()?.capabilities?.has("teams") === true;
}

/** The kinds of a project's assignment (`submission-groups`, design D1). */
export const assignmentKinds = Object.freeze(["individual", "team", "team_per_group"]);

/** "Group <n>" in `lang`, the language of the teacher who chose the project's kind (`submission-groups`, design D3, D7). */
export function groupName(lang, n) {
  return i18nFor(languageOf(lang), localeOf()).t("exam.submission.groups.groupName", { n });
}

/** The kind chosen for the project `assessmentId` and its language; null while none was chosen. */
export function projectKind(db, assessmentId) {
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'submission_project'").get() === undefined) return null;
  const row = db.prepare("SELECT kind, lang FROM submission_project WHERE assessment_id = ?").get(assessmentId);
  return row ? { kind: row.kind, lang: row.lang } : null;
}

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

/** Whether the database has the group tables (migration 038). */
export function hasGroupTables(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'submission_team'").get() !== undefined;
}

/**
 * The accept link the handout `handoutId` of the column `assessmentId` shows,
 * or null while it has none (`submission-groups`, design D8): its own
 * assignment's in a project with one assignment per group, else the
 * column's. Without `handoutId`, the column's.
 */
export function repoLink(db, assessmentId, handoutId = null) {
  const adapter = platform();
  if (!adapter || assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return null;
  const live = "platform = ? AND state IN ('created', 'stale')";
  if (handoutId !== null && handoutId !== undefined && hasGroupTables(db)) {
    const own = db.prepare(`SELECT accept_link FROM submission_assignment WHERE assessment_id = ? AND handout_id = ? AND ${live}`).get(assessmentId, handoutId, adapter.id);
    if (own) return own.accept_link;
  }
  const wide = hasGroupTables(db) ? " AND handout_id IS NULL" : "";
  const row = db.prepare(`SELECT accept_link FROM submission_assignment WHERE assessment_id = ?${wide} AND ${live}`).get(assessmentId, adapter.id);
  return row?.accept_link ?? null;
}

/** The assignment rows of the column `assessmentId`: the column-wide one, or one per handout by position. */
export function assignmentRows(db, assessmentId) {
  if (!hasSubmissionTables(db)) return [];
  if (!hasGroupTables(db)) return db.prepare("SELECT *, assessment_id AS id, NULL AS handout_id, 'individual' AS kind FROM submission_assignment WHERE assessment_id = ?").all(assessmentId);
  return db
    .prepare(
      `SELECT s.*, h.position FROM submission_assignment s LEFT JOIN project_handout h ON h.id = s.handout_id
       WHERE s.assessment_id = ? ORDER BY s.handout_id IS NOT NULL, h.position, s.id`
    )
    .all(assessmentId);
}

/** A stored error (`{ key, params }` JSON) as `{ key, params, message }`, the message English for the log and MCP. */
export function storedError(text) {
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
 * failure. With the close capability it carries `window` (see `windowView`),
 * and a homework's or project's `dates`: `{ from, last, empty }` of its
 * window (`windowOf`), `from` null without a hand-out day.
 * With the teams capability it carries `kind`; a project with one assignment
 * per group answers a summary - its worst state, no slug or link of its own -
 * with `groups`, one view per handout's assignment (`submission-groups`).
 */
export function assignmentView(db, assessmentId) {
  const view = columnAssignmentView(db, assessmentId);
  if (!view || !closesWindows()) return view;
  // A homework's or project's window by its dates, for the pages and tools (submission-window-by-dates D1).
  const dates = windowOf(db, assessmentId);
  return dates ? { ...view, dates } : view;
}

/** `assignmentView` without the window's dates. */
function columnAssignmentView(db, assessmentId) {
  const adapter = platform();
  if (!adapter) return undefined;
  if (assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return null;
  const rows = assignmentRows(db, assessmentId);
  const wide = rows.find((row) => row.handout_id === null);
  if (wide) return rowView(wide, adapter);
  // One assignment per group (`submission-groups`, design D7): the column's view sums up its handouts' assignments,
  // listing each handout - one without its assignment yet with no state, so it can be created.
  const perGroup = keepsTeams() && projectKind(db, assessmentId)?.kind === "team_per_group";
  if (rows.length === 0 && !perGroup) return null;
  const handouts = perGroup ? db.prepare("SELECT id, position FROM project_handout WHERE assessment_id = ? ORDER BY position").all(assessmentId) : [];
  const groups = perGroup
    ? handouts.map((handout) => {
        const row = rows.find((candidate) => candidate.handout_id === handout.id);
        return row ? { handoutId: handout.id, group: handout.position, ...rowView(row, adapter) } : { handoutId: handout.id, group: handout.position, state: null, slug: null, template: null, acceptLink: null, error: null, updatedAt: null };
      })
    : rows.map((row) => ({ handoutId: row.handout_id, group: row.position, ...rowView(row, adapter) }));
  const made = groups.filter((group) => group.state);
  // Null while no handout has its assignment yet (none added, or each one's still to be created).
  const worst = ["failed", "stale", "pending", "created"].find((state) => made.some((group) => group.state === state)) ?? null;
  const first = made[0] ?? { ...bindingFields(db, assessmentId, adapter), window: undefined };
  return {
    platform: first.platform,
    label: first.label,
    org: first.org,
    classroom: first.classroom,
    kind: "team_per_group",
    state: worst,
    slug: null,
    template: null,
    acceptLink: null,
    error: groups.find((group) => group.error)?.error ?? null,
    updatedAt: made.map((group) => group.updatedAt).sort().at(-1) ?? null,
    groups: groups.map(({ platform: _platform, label: _label, org: _org, classroom: _classroom, kind: _kind, window: _window, ...group }) => group),
    ...(first.window === undefined ? {} : { window: first.window }),
  };
}

/** The platform, its label and the course's org and classroom of a project without any assignment row yet. */
function bindingFields(db, assessmentId, adapter) {
  const row = db.prepare("SELECT p.binding, p.platform FROM assessment a JOIN course_platform p ON p.course_id = a.course_id WHERE a.id = ?").get(assessmentId);
  let binding = {};
  try {
    binding = JSON.parse(row?.binding ?? "{}");
  } catch {
    // Shown without org and classroom.
  }
  return { platform: row?.platform ?? adapter.id, label: adapter.label, org: binding.org ?? null, classroom: binding.classroom ?? null };
}

/** One assignment row as a page and a tool read it. */
function rowView(row, adapter) {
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
    ...(keepsTeams() ? { kind: row.kind ?? "individual" } : {}),
    state: row.state,
    slug: row.slug ?? null,
    template: row.template ?? null,
    acceptLink: row.state === "created" || row.state === "stale" ? row.accept_link : null,
    error: storedError(row.error),
    updatedAt: row.updated_at,
    ...(windowView(row) === undefined ? {} : { window: windowView(row) }),
  };
}
