/**
 * The routes of the submission platform (`submission-platform`, design D10):
 * a course's binding, and a column's assignment - reading it, creating the
 * missing one, retrying. A teacher's alone, like every course route: a
 * student and a teacher in student view are refused with 403 (`requireTeacher`),
 * a course or column of a class the teacher is not entered in is answered as
 * one that does not exist (`classScope`, `visibleRecord`).
 *
 * Registered only while the instance has a platform: without one, none of
 * these paths exists.
 *
 * `localizeAssignments` writes an assignment's stored reason in the reader's
 * language wherever an answer of the module carries one.
 */

import { NotFoundError, readableMessage, visibleRecord } from "./classes.js";
import { classScope, requireTeacher } from "./gate.js";
import { platform } from "./submission-platform/index.js";
import { bindCourse, courseBinding, createAssignment, readAssignment, retryAssignment, unbindCourse } from "./submissions.js";

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

/** `assignment` with its error's message in the reader's language. */
function localized(assignment, i18n) {
  if (!assignment?.error?.key) return assignment;
  return { ...assignment, error: { ...assignment.error, message: readableMessage(assignment.error, i18n) } };
}

/**
 * `value` with every `assignment` it carries - at its top, in `columns`,
 * `groups[].columns` or `projects` - localized for `i18n`. Anything else
 * passes unchanged.
 */
export function localizeAssignments(value, i18n) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => localizeAssignments(item, i18n));
  if (!("assignment" in value) && !("columns" in value)) return value;
  const out = { ...value };
  if (out.assignment) out.assignment = localized(out.assignment, i18n);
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

  // The course's binding: `{ platform: { id, label }, binding }`, binding null while unbound.
  const bindingAnswer = (courseId) => ({ platform: { id: adapter.id, label: adapter.label }, binding: courseBinding(db, courseId) });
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
  // Creates the missing one (`{ template }`), or sends a failed or out-of-date one again.
  api("post", "/assessments/:id/assignment", async (req) => ({ assignment: await createAssignment(db, await seen(req, "assessment"), { template: req.body?.template }) }));
  api("post", "/assessments/:id/assignment/retry", async (req) => ({ assignment: await retryAssignment(db, await seen(req, "assessment")) }));
}
