/**
 * The routes of the submission platform (`submission-platform`, design D10):
 * a course's binding, and a column's assignment - reading it, creating the
 * missing one, retrying. A teacher's alone, like every course route: a
 * student and a teacher in student view are refused with 403 (`requireTeacher`),
 * a course or column of a class the teacher is not entered in is answered as
 * one that does not exist (`classScope`, `visibleRecord`).
 *
 * Registered only while the instance has a platform: without one, none of
 * these paths exists. The roster sync's paths (`submission-roster`, design
 * D8) exist only while the platform offers the roster capability, and answer
 * 404 for an unbound course. The window switch (`submission-close`) exists only
 * while the platform offers the close capability.
 *
 * `localizeAssignments` writes an assignment's stored reason in the reader's
 * language wherever an answer of the module carries one.
 */

import { ConflictError, NotFoundError, readableMessage, visibleRecord } from "./classes.js";
import { classScope, identityOf, requireTeacher } from "./gate.js";
import { i18nOf } from "../i18n/server.js";
import { applyPreview, previewPlan, removeLink, retryRun, rosterPlatform, runOnOpen, syncState } from "./roster-sync.js";
import { platform, PlatformError, asPlatformError } from "./submission-platform/index.js";
import { closesWindows, keepsTeams } from "./submission-link.js";
import { bindCourse, courseBinding, createAssignment, readAssignment, retryAssignment, setAssignmentClosed, unbindCourse } from "./submissions.js";

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

/** `item` with its error's message in the reader's language. */
function withMessage(item, i18n) {
  if (!item?.error?.key) return item;
  return { ...item, error: { ...item.error, message: readableMessage(item.error, i18n) } };
}

/** `assignment` with its error's message in the reader's language, and each group's of one assignment per group (`submission-groups`). */
function localized(assignment, i18n) {
  const out = withMessage(assignment, i18n);
  return Array.isArray(out?.groups) ? { ...out, groups: out.groups.map((group) => withMessage(group, i18n)) } : out;
}

/** A project's `teams` with every team's error in the reader's language (`submission-groups`). */
function localizedTeams(teams, i18n) {
  if (!teams || typeof teams !== "object") return teams;
  return {
    ...teams,
    groups: (teams.groups ?? []).map((group) => (group.team ? { ...group, team: withMessage(group.team, i18n) } : group)),
    orphans: (teams.orphans ?? []).map((team) => withMessage(team, i18n)),
  };
}

/**
 * `value` with every `assignment` it carries - at its top, in `columns`,
 * `groups[].columns` or `projects` - and a project's `teams` localized for
 * `i18n`. Anything else passes unchanged.
 */
export function localizeAssignments(value, i18n) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => localizeAssignments(item, i18n));
  if (!("assignment" in value) && !("columns" in value) && !("teams" in value)) return value;
  const out = { ...value };
  if (out.assignment) out.assignment = localized(out.assignment, i18n);
  if (out.teams) out.teams = localizedTeams(out.teams, i18n);
  if (Array.isArray(out.columns)) out.columns = out.columns.map((column) => (column?.assignment ? { ...column, assignment: localized(column.assignment, i18n) } : column));
  return out;
}

export function registerSubmissionRoutes(router, { db, handle }) {
  const adapter = platform();
  if (!adapter) return;
  const api = (method, path, fn) =>
    router[method](
      `/api${path}`,
      requireTeacher,
      handle(async (req, res) => {
        res.json(await fn(req));
      })
    );
  const seen = async (req, kind) => visibleRecord(db, await classScope(db, req), kind, idParam(req.params.id));

  // The course's binding: `{ platform: { id, label, roster }, binding }`, binding null while unbound; `roster` while the platform syncs rosters.
  const bindingAnswer = (courseId) => ({ platform: { id: adapter.id, label: adapter.label, ...(rosterPlatform() ? { roster: true } : {}), ...(keepsTeams() ? { teams: true } : {}), ...(closesWindows() ? { close: true } : {}) }, binding: courseBinding(db, courseId) });
  api("get", "/courses/:id/submission", async (req) => bindingAnswer(await seen(req, "course")));
  // Saved only after the platform checked it; refused with the platform's reason at its field otherwise.
  api("put", "/courses/:id/submission", async (req) => {
    const courseId = await seen(req, "course");
    await bindCourse(db, courseId, { org: req.body?.org, classroom: req.body?.classroom });
    return bindingAnswer(courseId);
  });
  // Removing keeps every assignment already created, and its link.
  api("delete", "/courses/:id/submission", async (req) => {
    const courseId = await seen(req, "course");
    unbindCourse(db, courseId);
    return bindingAnswer(courseId);
  });

  // A column's assignment: `{ assignment }`, null while it has none.
  api("get", "/assessments/:id/assignment", async (req) => ({ assignment: readAssignment(db, await seen(req, "assessment")) }));
  // Creates the missing one (`{ template }`; a project's also `{ kind, templates }` while the platform keeps teams), or sends a failed or out-of-date one again.
  api("post", "/assessments/:id/assignment", async (req) => {
    const id = await seen(req, "assessment");
    const groups = keepsTeams() ? { kind: req.body?.kind, templates: req.body?.templates, lang: (await i18nOf(req)).lang } : {};
    return { assignment: await createAssignment(db, id, { template: req.body?.template, ...groups, by: identityOf(req) }) };
  });
  api("post", "/assessments/:id/assignment/retry", async (req) => ({ assignment: await retryAssignment(db, await seen(req, "assessment")) }));
  // The window switch (`submission-close`): `{ closed }` closes or opens the assignment as this teacher; a platform failure shows as out of date.
  if (closesWindows()) {
    api("put", "/assessments/:id/assignment/window", async (req) => ({
      assignment: await setAssignmentClosed(db, await seen(req, "assessment"), req.body?.closed, identityOf(req)),
    }));
  }

  if (rosterPlatform()) registerRosterRoutes(router, { db, handle, seen });
}

/** The session a preview's plan belongs to: its id, else the identity behind the request. */
function planOwner(req) {
  return req.sessionID ?? `user:${req.user?.preferred_username ?? ""}`;
}

/** `state` with its error's message in the reader's language. */
function localizedState(state, i18n) {
  return state?.error?.key ? { ...state, error: { ...state.error, message: readableMessage(state.error, i18n) } } : state;
}

/**
 * The roster sync of a bound course (`submission-roster`, design D8):
 *
 *   GET    /courses/:id/submission/roster              the sync state and each student's state;
 *                                                      `?open=1` first runs the automatic sync when due
 *   POST   /courses/:id/submission/roster/plan         the preview: the plan, writing nothing
 *   POST   /courses/:id/submission/roster/apply        `{ planId, untick, picks }`
 *   POST   /courses/:id/submission/roster/retry        the automatic sync now
 *   DELETE /courses/:id/submission/roster/links/:user  removes a student's link
 *
 * A platform failure is answered as a refusal with the platform's reason.
 */
function registerRosterRoutes(router, { db, handle, seen }) {
  const api = (method, path, fn) =>
    router[method](
      `/api${path}`,
      requireTeacher,
      handle(async (req, res) => {
        const i18n = await i18nOf(req);
        try {
          res.json(await fn(req, i18n));
        } catch (error) {
          if (!(error instanceof PlatformError)) throw error;
          const failure = asPlatformError(error);
          throw new ConflictError(failure.key, failure.params);
        }
      })
    );
  const boundCourse = async (req) => {
    const courseId = await seen(req, "course");
    if (!courseBinding(db, courseId)) throw new NotFoundError("exam.errors.submission.notBound");
    return courseId;
  };
  const withState = (outcome, i18n) => ({
    ...outcome,
    failed: outcome.failed.map((failure) => ({ ...failure, error: { ...failure.error, message: readableMessage(failure.error, i18n) } })),
    state: localizedState(outcome.state, i18n),
  });

  api("get", "/courses/:id/submission/roster", async (req, i18n) => {
    const courseId = await boundCourse(req);
    if (req.query.open === "1") await runOnOpen(db, courseId);
    return localizedState(syncState(db, courseId), i18n);
  });
  api("post", "/courses/:id/submission/roster/plan", async (req) => previewPlan(db, await boundCourse(req), planOwner(req)));
  api("post", "/courses/:id/submission/roster/apply", async (req, i18n) => {
    const courseId = await boundCourse(req);
    const outcome = await applyPreview(db, courseId, planOwner(req), {
      planId: req.body?.planId,
      untick: req.body?.untick ?? [],
      picks: req.body?.picks ?? {},
      by: req.user?.preferred_username ?? null,
    });
    return withState(outcome, i18n);
  });
  api("post", "/courses/:id/submission/roster/retry", async (req, i18n) => localizedState(await retryRun(db, await boundCourse(req)), i18n));
  api("delete", "/courses/:id/submission/roster/links/:username", async (req, i18n) => localizedState(removeLink(db, await boundCourse(req), req.params.username), i18n));
}
