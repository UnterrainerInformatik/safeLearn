/**
 * The assignments of a course's columns on the instance's submission platform
 * (`submission-platform`, design D5, D6): binding a course, creating a
 * column's assignment, following its name and date, retrying, and the
 * homework a student sees on `/exam/my`.
 *
 * The flow never holds the database across a network call (design D6): the
 * column and its assignment row (`pending`) are written in one transaction,
 * the platform is asked after the commit, and its answer sets the row to
 * `created` (slug, accept link) or `failed` (reason). A rename or redate of
 * the column marks a created row `stale` - a trigger of migration 035 does
 * that for every path that writes the column - and `flush` sends the update
 * and marks it `created` again, or keeps it `stale` with the reason. Since
 * the slug is stored the moment the platform accepts it and an update names
 * it, neither a retry nor a crash creates a second assignment; the adapter's
 * marker covers the one gap left (a commit whose answer was lost).
 *
 * A platform failure never refuses the column's own write. Who may ask is
 * the router's business: every function takes ids already checked against
 * the request's class scope.
 */

import { ConflictError, getCourse, inTransaction, InvalidInputError, now, problemAt } from "./classes.js";
import { createColumn } from "./gradebook.js";
import { copyProject } from "./projects.js";
import { copyTest, createOfflineTest } from "./tests.js";
import { asPlatformError, platform, redact } from "./submission-platform/index.js";
import { assignmentView, closesWindows, hasSubmissionTables } from "./submission-link.js";
import { closeDueWindows, initialWindow, windowByTeacher } from "./submission-window.js";

/** The column kinds that take an assignment of their own; an offline test's column takes one through its test. */
export const assignmentColumnKinds = Object.freeze(["homework", "project"]);

/** The platform, or a refusal for a request that names a platform action without one. */
function requirePlatform() {
  const adapter = platform();
  if (!adapter) throw new InvalidInputError("exam.errors.submission.noPlatform");
  return adapter;
}

/** The course of `courseId`, refused in a closed school year. */
function openCourse(db, courseId) {
  const course = getCourse(db, courseId);
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
  return course;
}

function columnRow(db, assessmentId) {
  const row = db.prepare("SELECT * FROM assessment WHERE id = ?").get(assessmentId);
  if (!row) throw new InvalidInputError("exam.errors.gradebook.noColumn", { id: assessmentId });
  return row;
}

/** Whether the column takes an assignment: a homework, a project, or an offline test's column. */
export function takesAssignment(db, row) {
  if (assignmentColumnKinds.includes(row.kind)) return true;
  return db.prepare("SELECT 1 FROM test WHERE assessment_id = ? AND kind = 'offline'").get(row.id) !== undefined;
}

/** A platform failure as stored with the row: `{ key, params }` JSON, nothing of the token in it. */
function storedError(error) {
  const failure = asPlatformError(error);
  return JSON.stringify({ key: failure.key, params: failure.params });
}

/** A platform refusal of a binding or template as the module's refusal, at its field when it names one. */
function asRefusal(error) {
  const failure = asPlatformError(error);
  if (error?.field) {
    const refusal = new InvalidInputError(failure.key, failure.params);
    refusal.problems = [problemAt(error.field, failure.key, failure.params)];
    return refusal;
  }
  return new ConflictError(failure.key, failure.params);
}

// ------------------------------------------------------------------ binding

/** The course's binding as `{ platform, label, org, classroom }`, null when unbound; undefined without a platform. */
export function courseBinding(db, courseId) {
  const adapter = platform();
  if (!adapter) return undefined;
  if (!hasSubmissionTables(db)) return null;
  const row = db.prepare("SELECT * FROM course_platform WHERE course_id = ? AND platform = ?").get(courseId, adapter.id);
  if (!row) return null;
  return { platform: adapter.id, label: adapter.label, ...JSON.parse(row.binding) };
}

/**
 * Binds the course to a classroom of the platform, after the platform checked
 * that the instance's credential can read it; refused with the platform's
 * reason otherwise, and nothing is saved. Answers the binding.
 */
export async function bindCourse(db, courseId, input) {
  const adapter = requirePlatform();
  openCourse(db, courseId);
  let checked;
  try {
    checked = await adapter.checkBinding(input ?? {});
  } catch (error) {
    throw asRefusal(error);
  }
  const binding = adapter.normalizeBinding(checked);
  openCourse(db, courseId);
  db.prepare(
    `INSERT INTO course_platform (course_id, platform, binding, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (course_id) DO UPDATE SET platform = excluded.platform, binding = excluded.binding, updated_at = excluded.updated_at`
  ).run(courseId, adapter.id, JSON.stringify(binding), now());
  return courseBinding(db, courseId);
}

/** Removes the course's binding; every assignment already created keeps its classroom and link. */
export function unbindCourse(db, courseId) {
  requirePlatform();
  openCourse(db, courseId);
  db.prepare("DELETE FROM course_platform WHERE course_id = ?").run(courseId);
  return null;
}

// --------------------------------------------------------------- the option

/**
 * Whether a column created now gets an assignment: `option` as the request
 * gives it (`assignment`), on by default in a bound course. Without a
 * platform nothing is asked; asking for one in an unbound course or for a
 * column that takes none is refused.
 */
export function wantsAssignment(db, courseId, option, takes = true) {
  const adapter = platform();
  if (!adapter) {
    if (option === true) throw new InvalidInputError("exam.errors.submission.noPlatform");
    return false;
  }
  if (option !== undefined && option !== null && typeof option !== "boolean") throw new InvalidInputError("exam.errors.submission.optionFlag");
  if (option === false) return false;
  const bound = courseBinding(db, courseId) !== null;
  if (option === true && !takes) throw new InvalidInputError("exam.errors.submission.kindTakesNone");
  if (option === true && !bound) throw new InvalidInputError("exam.errors.submission.notBound");
  return bound && takes;
}

/** The template as typed, trimmed, or null; its checks are the platform's, at creation. */
function templateText(template) {
  if (template === undefined || template === null) return null;
  if (typeof template !== "string") throw new InvalidInputError("exam.errors.submission.templateFormat");
  const text = template.trim();
  if (text.length > 200) throw new InvalidInputError("exam.errors.submission.templateFormat");
  return text === "" ? null : text;
}

/** Writes the `pending` row of the column with the course's binding; inside the column's transaction. */
function beginAssignment(db, assessmentId, template) {
  const adapter = requirePlatform();
  const row = columnRow(db, assessmentId);
  const binding = courseBinding(db, row.course_id);
  if (!binding) throw new InvalidInputError("exam.errors.submission.notBound");
  const at = now();
  const { org, classroom } = binding;
  db.prepare(
    `INSERT INTO submission_assignment (assessment_id, platform, binding, template, state, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'pending', ?, ?)`
  ).run(assessmentId, adapter.id, JSON.stringify({ org, classroom }), template, at, at);
  initialWindow(db, assessmentId);
}

// ------------------------------------------------------------------ the run

const inFlight = new Set();

/**
 * Asks the platform for the column's assignment as the row and the column
 * stand now, and stores its answer. A column renamed or redated while the
 * call was out is sent again. A row another call is already sending, or a
 * closed year's, is left alone.
 *
 * With the close capability the window safeLearn holds goes along
 * (`submission-close`, design D4): a new assignment is created with it, and
 * a window marked `window_dirty` is written after the update. A window
 * changed while the call was out is sent again; a refused one keeps the row
 * out of date with the reason, as a refused rename does.
 */
export async function runAssignment(db, assessmentId) {
  const adapter = platform();
  if (!adapter || inFlight.has(assessmentId)) return assignmentView(db, assessmentId);
  inFlight.add(assessmentId);
  try {
    for (let round = 0; round < 3; round++) {
      const row = db.prepare("SELECT * FROM submission_assignment WHERE assessment_id = ?").get(assessmentId);
      const column = db.prepare("SELECT * FROM assessment WHERE id = ?").get(assessmentId);
      if (!row || !column || row.platform !== adapter.id) break;
      if (getCourse(db, column.course_id).year.closed) break;
      const windows = closesWindows();
      const sent = { name: column.name, date: column.held_on, closed: row.closed ?? 0 };
      let answer = null;
      let failure = null;
      try {
        answer = await adapter.upsertAssignment(JSON.parse(row.binding), {
          slug: row.slug,
          name: sent.name,
          date: sent.date,
          template: row.template,
          marker: `safeLearn #${assessmentId}`,
          fallbackSlug: `${column.kind}-${assessmentId}`,
          ...(windows ? { closed: sent.closed === 1 } : {}),
        });
        if (windows && row.window_dirty === 1 && !answer.created) await adapter.setClosed(JSON.parse(row.binding), answer.slug, sent.closed === 1);
      } catch (error) {
        failure = error;
        // The assignment may have been created before its window was refused: keep its slug, so the retry updates it.
        if (answer) {
          db.prepare("UPDATE submission_assignment SET slug = ?, accept_link = ?, updated_at = ? WHERE assessment_id = ? AND slug IS NULL").run(
            answer.slug,
            answer.acceptLink,
            now(),
            assessmentId
          );
          row.slug = answer.slug;
          answer = null;
        }
      }
      const at = now();
      try {
        if (answer) {
          db.prepare(
            `UPDATE submission_assignment SET state = 'created', slug = ?, accept_link = ?, error = NULL, updated_at = ?,
             window_dirty = CASE WHEN closed = ? THEN 0 ELSE window_dirty END WHERE assessment_id = ?`
          ).run(answer.slug, answer.acceptLink, at, sent.closed, assessmentId);
        } else {
          console.warn(`[exam] Submission platform: the assignment of column ${assessmentId} failed: ${redact(asPlatformError(failure).message)}`);
          db.prepare("UPDATE submission_assignment SET state = ?, error = ?, updated_at = ? WHERE assessment_id = ?").run(
            row.slug ? "stale" : "failed",
            storedError(failure),
            at,
            assessmentId
          );
          break;
        }
      } catch (error) {
        // The column went meanwhile (cascade) or its year was closed: nothing left to store.
        if (!/school year closed|FOREIGN KEY/.test(error?.message ?? "")) throw error;
        break;
      }
      const after = db.prepare("SELECT name, held_on FROM assessment WHERE id = ?").get(assessmentId);
      const window = db.prepare("SELECT window_dirty FROM submission_assignment WHERE assessment_id = ?").get(assessmentId);
      const windowMoved = windows && window?.window_dirty === 1;
      if (!after || (after.name === sent.name && after.held_on === sent.date && !windowMoved)) break;
      if (after.name !== sent.name || after.held_on !== sent.date) {
        db.prepare("UPDATE submission_assignment SET state = 'stale', updated_at = ? WHERE assessment_id = ?").run(now(), assessmentId);
      }
    }
  } finally {
    inFlight.delete(assessmentId);
  }
  return assignmentView(db, assessmentId);
}

/**
 * Sends every out-of-date assignment's update that has not failed yet: the
 * columns renamed or redated since, and with the close capability every
 * created assignment whose window changed (`submission-close`). Called after
 * every write the module answers and by the sweep; cheap when there is
 * nothing to send.
 */
export async function flushAssignments(db) {
  const adapter = platform();
  if (!adapter || !hasSubmissionTables(db)) return;
  const windows = closesWindows() && db.prepare("SELECT 1 FROM pragma_table_info('submission_assignment') WHERE name = 'window_dirty'").get() !== undefined;
  const rows = db
    .prepare(
      `SELECT assessment_id FROM submission_assignment
       WHERE platform = ? AND ((state = 'stale' AND error IS NULL)${windows ? " OR (state = 'created' AND window_dirty = 1)" : ""})`
    )
    .all(adapter.id);
  for (const { assessment_id: id } of rows) {
    if (!inFlight.has(id)) await runAssignment(db, id);
  }
}

// ------------------------------------------------------ creating and retrying

/**
 * Creates the missing assignment of an existing column - one created without
 * it, or in a course bound later - with `template`; or, for a column whose
 * assignment failed or is out of date, sends it again. Refused for a column
 * that takes none, an unbound course, a created assignment and a closed year.
 * Answers the assignment.
 */
export async function createAssignment(db, assessmentId, { template } = {}) {
  requirePlatform();
  const row = columnRow(db, assessmentId);
  openCourse(db, row.course_id);
  if (!takesAssignment(db, row)) throw new ConflictError("exam.errors.submission.kindTakesNone");
  const existing = db.prepare("SELECT state FROM submission_assignment WHERE assessment_id = ?").get(assessmentId);
  if (existing?.state === "created") throw new ConflictError("exam.errors.submission.exists");
  if (existing) return retryAssignment(db, assessmentId);
  const text = templateText(template);
  inTransaction(db, () => beginAssignment(db, assessmentId, text));
  return runAssignment(db, assessmentId);
}

/** Repeats the missing creation or update of the column's assignment, from whatever state it is in. */
export async function retryAssignment(db, assessmentId) {
  requirePlatform();
  const row = columnRow(db, assessmentId);
  openCourse(db, row.course_id);
  const existing = db.prepare("SELECT state FROM submission_assignment WHERE assessment_id = ?").get(assessmentId);
  if (!existing) throw new ConflictError("exam.errors.submission.none");
  db.prepare("UPDATE submission_assignment SET error = NULL, state = CASE WHEN state = 'created' THEN 'stale' ELSE state END, updated_at = ? WHERE assessment_id = ?").run(
    now(),
    assessmentId
  );
  return runAssignment(db, assessmentId);
}

// ------------------------------------------------------------ the window

/**
 * The teacher's switch (`submission-close`): closes or opens the column's
 * assignment as `username`, then writes it to the platform. A platform
 * failure never refuses the switch; it shows as out of date with the reason.
 * Refused without the close capability, for a column without an assignment
 * and in a closed year. Answers the assignment.
 */
export async function setAssignmentClosed(db, assessmentId, closed, username) {
  requirePlatform();
  if (!closesWindows()) throw new InvalidInputError("exam.errors.submission.noClose");
  if (typeof closed !== "boolean") throw new InvalidInputError("exam.errors.submission.closedFlag");
  const row = columnRow(db, assessmentId);
  openCourse(db, row.course_id);
  const existing = db.prepare("SELECT state FROM submission_assignment WHERE assessment_id = ?").get(assessmentId);
  if (!existing) throw new ConflictError("exam.errors.submission.none");
  inTransaction(db, () => windowByTeacher(db, assessmentId, closed, username));
  if (existing.state === "created" || existing.state === "stale") return runAssignment(db, assessmentId);
  return assignmentView(db, assessmentId);
}

/**
 * The sweep (`submission-close`, design D6): closes every homework's and
 * offline test's assignment whose date has passed and that was not closed
 * for that date yet, then flushes. Run at start-up and every ten minutes.
 * Answers the ids it closed.
 */
export async function sweepWindows(db, today = undefined) {
  if (!closesWindows() || !hasSubmissionTables(db)) return [];
  const ids = inTransaction(db, () => closeDueWindows(db, today));
  await flushAssignments(db);
  return ids;
}

/** How often the sweep looks for passed dates (design D6). */
export const windowSweepMs = 10 * 60 * 1000;

/**
 * Runs the sweep now and every `intervalMs`, without keeping the process
 * alive; nothing without the close capability. Answers the function that
 * stops it.
 */
export function scheduleWindowSweep(db, intervalMs = windowSweepMs) {
  if (!closesWindows()) return () => {};
  let running = false;
  const sweep = async () => {
    if (running) return;
    running = true;
    try {
      const closed = await sweepWindows(db);
      if (closed.length > 0) console.log(`[exam] Closed ${closed.length} assignment(s) whose date has passed.`);
    } catch (error) {
      console.error(`[exam] The sweep of submission windows failed: ${error.message}`);
    } finally {
      running = false;
    }
  };
  sweep();
  const timer = setInterval(sweep, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}

/** The column's assignment as a page or a tool reads it; null without one, undefined without a platform. */
export function readAssignment(db, assessmentId) {
  columnRow(db, assessmentId);
  return assignmentView(db, assessmentId);
}

// --------------------------------------------- creation with the assignment

/**
 * `input` without the assignment's own fields, and those fields:
 * `assignment` (the option) and `template`.
 */
function splitInput(input) {
  const { assignment, template, ...rest } = input ?? {};
  return { rest, option: assignment, template };
}

/**
 * Creates a gradebook column as `createColumn` does and, for a homework or a
 * project in a bound course with the option on (its default there), its
 * assignment right after (design D6). Answers the column with its
 * `assignment`; a platform failure shows there and never refuses the column.
 */
export async function createColumnWithAssignment(db, courseId, input) {
  const { rest, option, template } = splitInput(input);
  const wanted = wantsAssignment(db, courseId, option, assignmentColumnKinds.includes(rest.kind));
  const text = wanted ? templateText(template) : null;
  const column = inTransaction(db, () => {
    const created = createColumn(db, courseId, rest);
    if (wanted) beginAssignment(db, created.id, text);
    return created;
  });
  if (!wanted) return column;
  const assignment = await runAssignment(db, column.id);
  return { ...column, assignment };
}

/**
 * Creates an offline test as `createOfflineTest` does and, in a bound course
 * with the option on, its column's assignment right after. Answers the test
 * with its `assignment`.
 */
export async function createOfflineTestWithAssignment(db, courseId, input) {
  const { rest, option, template } = splitInput(input);
  const wanted = wantsAssignment(db, courseId, option);
  const text = wanted ? templateText(template) : null;
  const test = inTransaction(db, () => {
    const created = createOfflineTest(db, courseId, rest);
    if (wanted) beginAssignment(db, created.assessmentId, text);
    return created;
  });
  if (!wanted) return test;
  const assignment = await runAssignment(db, test.assessmentId);
  return { ...test, assignment };
}

/** The template of the source column's assignment, for a copy's; null without one. */
function sourceTemplate(db, assessmentId) {
  if (assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return null;
  return db.prepare("SELECT template FROM submission_assignment WHERE assessment_id = ?").get(assessmentId)?.template ?? null;
}

/**
 * Copies a project as `copyProject` does and, when `assignment` is on - its
 * default when the target course is bound - gives the copy an assignment of
 * its own in the target's classroom, with the source assignment's template.
 * The source's assignment is never shared or moved.
 */
export async function copyProjectWithAssignment(db, sourceId, targetCourseId, input = {}) {
  const { rest, option } = splitInput(input);
  const wanted = wantsAssignment(db, targetCourseId, option);
  const template = sourceTemplate(db, sourceId);
  const copy = inTransaction(db, () => {
    const created = copyProject(db, sourceId, targetCourseId, rest);
    if (wanted) beginAssignment(db, created.id, template);
    return created;
  });
  if (!wanted) return copy;
  const assignment = await runAssignment(db, copy.id);
  return { ...copy, assignment };
}

/** Copies a test as `copyTest` does; an offline copy gets its own assignment as a project's copy does. */
export async function copyTestWithAssignment(db, sourceId, targetCourseId, input = {}) {
  const { rest, option } = splitInput(input);
  const source = db.prepare("SELECT kind, assessment_id FROM test WHERE id = ?").get(sourceId);
  const offline = source?.kind === "offline";
  const wanted = wantsAssignment(db, targetCourseId, option, offline);
  const template = offline ? sourceTemplate(db, source.assessment_id) : null;
  const copy = inTransaction(db, () => {
    const created = copyTest(db, sourceId, targetCourseId, rest);
    if (wanted) beginAssignment(db, created.assessmentId, template);
    return created;
  });
  if (!wanted) return copy;
  const assignment = await runAssignment(db, copy.assessmentId);
  return { ...copy, assignment };
}

/** The slug that stays on the platform when the column `assessmentId` is deleted, or null (`submission-platform`: deleting). */
export function slugLeftBehind(db, assessmentId) {
  if (!platform() || assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return null;
  return db.prepare("SELECT slug FROM submission_assignment WHERE assessment_id = ? AND slug IS NOT NULL").get(assessmentId)?.slug ?? null;
}

// ------------------------------------------------------- the student's page

/**
 * The homework `username` sees on `/exam/my` (design D9): of the courses
 * whose roster they are on and have not left, each homework not yet due -
 * its date today or later in Vienna - with a created or out-of-date
 * assignment, earliest first, as `{ id, name, dueDate, courseId, subject,
 * className, acceptLink }`. Empty without a platform.
 */
export function openHomeworkOf(db, username, today) {
  const adapter = platform();
  if (!adapter || typeof username !== "string" || !hasSubmissionTables(db)) return [];
  return db
    .prepare(
      `SELECT a.id, a.name, a.held_on AS dueDate, k.id AS courseId, k.subject, c.name AS className, s.accept_link AS acceptLink
       FROM assessment a
       JOIN submission_assignment s ON s.assessment_id = a.id
       JOIN course k ON k.id = a.course_id
       JOIN class c ON c.id = k.class_id
       JOIN school_year y ON y.id = c.school_year_id
       JOIN roster_entry r ON r.class_id = c.id AND r.username = ? AND r.left_at IS NULL
       WHERE a.kind = 'homework' AND a.held_on >= ? AND s.state IN ('created', 'stale') AND s.platform = ? AND y.closed_at IS NULL
       ORDER BY a.held_on, a.id`
    )
    .all(username.toLowerCase(), today, adapter.id)
    .map((row) => ({ ...row }));
}
