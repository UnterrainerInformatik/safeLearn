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
import { assignmentKinds, assignmentView, closesWindows, groupName, hasGroupTables, hasSubmissionTables, keepsTeams, projectKind, repoLinkVariable } from "./submission-link.js";
import { variableNamesOf } from "./handout.js";
import { dueAfterDays, getHomeworkHandout, updateHomeworkHandout } from "./homework.js";
import { addDays } from "./holidays.js";
import { closeDueWindows, dueDay, initialWindow, openDueWindows, rewriteWindowsOnce, windowByTeacher } from "./submission-window.js";
import { languageOf } from "../i18n/t.js";
import { queueReconcile } from "./group-sync.js";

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

/**
 * The kind of a project's assignment as the request gives it (`submission-groups`,
 * design D1): `individual` by default; a group kind only for a project on a
 * platform that keeps teams, refused otherwise.
 */
export function assignmentKind(kind, columnKind) {
  if (kind === undefined || kind === null || kind === "individual") return "individual";
  if (!assignmentKinds.includes(kind)) throw new InvalidInputError("exam.errors.submission.kindUnknown", { kind: String(kind) });
  if (!keepsTeams()) throw new InvalidInputError("exam.errors.submission.noTeams");
  if (columnKind !== "project") throw new InvalidInputError("exam.errors.submission.groupsProjectOnly");
  return kind;
}

/** The templates of a project's handouts as `{ position: template }`; each checked as one template is. */
function handoutTemplates(templates) {
  if (templates === undefined || templates === null) return {};
  if (typeof templates !== "object" || Array.isArray(templates)) throw new InvalidInputError("exam.errors.submission.templateList");
  const out = {};
  for (const [key, value] of Object.entries(templates)) {
    if (!/^([1-9]|10)$/.test(key)) throw new InvalidInputError("exam.errors.submission.templateList");
    out[Number(key)] = templateText(value);
  }
  return out;
}

/**
 * Writes the `pending` row of the column with the course's binding, inside
 * the column's transaction, and answers its id. `handoutId` names the
 * handout of a project with one assignment per group; its row starts with
 * the window its siblings have, or closed while the project has ended.
 */
function beginAssignment(db, assessmentId, template, { kind = "individual", handoutId = null, by = null } = {}) {
  const adapter = requirePlatform();
  const row = columnRow(db, assessmentId);
  const binding = courseBinding(db, row.course_id);
  if (!binding) throw new InvalidInputError("exam.errors.submission.notBound");
  const at = now();
  const { org, classroom } = binding;
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO submission_assignment (assessment_id, handout_id, kind, platform, binding, template, state, max_group_size, created_at, updated_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`
    )
    .run(assessmentId, handoutId, kind, adapter.id, JSON.stringify({ org, classroom }), template, kind === "individual" ? null : 2, at, at, typeof by === "string" && by.trim() ? by.trim() : null);
  const id = Number(lastInsertRowid);
  if (handoutId === null) initialWindow(db, assessmentId);
  else {
    const sibling = db.prepare("SELECT * FROM submission_assignment WHERE assessment_id = ? AND id <> ? ORDER BY id LIMIT 1").get(assessmentId, id);
    // The first handout's assignment starts as a column-wide one would; a later one with the window its siblings have.
    if (!sibling) initialWindow(db, assessmentId);
    else {
      db.prepare("UPDATE submission_assignment SET closed = ?, closed_at = ?, closed_by = ?, closed_for_date = ? WHERE id = ?").run(sibling.closed, sibling.closed_at, sibling.closed_by, sibling.closed_for_date, id);
      if ("opened_for_date" in sibling) db.prepare("UPDATE submission_assignment SET opened_for_date = ? WHERE id = ?").run(sibling.opened_for_date, id);
    }
  }
  return id;
}

/** Records the kind of the project's assignment, once; a kind already chosen stays (design D1). */
function rememberKind(db, assessmentId, kind, lang) {
  db.prepare("INSERT INTO submission_project (assessment_id, kind, lang, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (assessment_id) DO NOTHING").run(
    assessmentId,
    kind,
    languageOf(lang),
    now()
  );
}

/**
 * Begins the assignments of the project `assessmentId` of `kind`: the one
 * column-wide row, or for one assignment per group a row per handout with
 * its template from `templates`. Inside the transaction. Answers the row ids.
 */
function beginProjectAssignments(db, assessmentId, { kind, template, templates = {}, lang, by = null }) {
  rememberKind(db, assessmentId, kind, lang);
  if (kind !== "team_per_group") return [beginAssignment(db, assessmentId, template, { kind, by })];
  return db
    .prepare("SELECT id, position FROM project_handout WHERE assessment_id = ? ORDER BY position")
    .all(assessmentId)
    .map((handout) => beginAssignment(db, assessmentId, templates[handout.position] ?? null, { kind, handoutId: handout.id, by }));
}

// ------------------------------------------------------------------ the run

const inFlight = new Set();

/** The row `rowId` with its column's name and date and its handout's position. */
function rowWithColumn(db, rowId) {
  return db
    .prepare(
      `SELECT s.*, a.name AS column_name, a.held_on AS column_date, a.kind AS column_kind, a.course_id, h.position, p.lang AS project_lang,
              k.subject AS course_subject, c.name AS class_name
       FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id
       JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id
       LEFT JOIN project_handout h ON h.id = s.handout_id
       LEFT JOIN submission_project p ON p.assessment_id = s.assessment_id
       WHERE s.id = ?`
    )
    .get(rowId);
}

const columnKindWords = { homework: "Homework", project: "Project", test: "Offline test", offline: "Offline test" };
const assignmentKindWords = { team: "group assignment, one template", team_per_group: "group assignment, one template per group" };

/**
 * The description of the row's assignment on the platform: where it comes
 * from and some facts a teacher reading Classroom 50 wants, ending in the
 * marker's reference that lets a lost answer be adopted (design D6). What
 * the column is comes first, so a list that cuts the description still
 * shows it:
 * `safeLearn / Project "Web Shop", group assignment, one template · 4ahif WMC · created by gerald on 2026-12-13 · #16`.
 */
export function assignmentDescription(row, marker) {
  const day = String(row.created_at ?? "").slice(0, 10);
  const who = row.created_by ? `created by ${row.created_by} on ${day}` : `created on ${day}`;
  const what = [`${columnKindWords[row.column_kind] ?? "Column"} "${row.column_name}"`, assignmentKindWords[row.kind] ?? null].filter(Boolean).join(", ");
  const course = [row.class_name, row.course_subject].filter(Boolean).join(" ");
  return ["safeLearn / " + what, course || null, who, marker.replace(/^safeLearn /, "")].filter(Boolean).join(" · ");
}

/** A name that already says it is a homework: "HW - CDI", "hw2 - Diagrams", "HÜ 3", "Hausübung 1". */
const homeworkPrefix = /^\s*(hw|hü|hausübung)(\s*\d+[a-z]?)?(?![\p{L}\p{N}])/iu;

/**
 * The assignment's name on the platform: the column's, a homework's with
 * `HW - ` in front unless it already starts so. The gradebook shows a
 * homework under its category, Classroom 50 does not; the slug follows
 * the name (`hw-cdi-1`).
 */
export function assignmentName(row) {
  const name = row.column_name;
  return row.column_kind === "homework" && !homeworkPrefix.test(name) ? `HW - ${name}` : name;
}

/** What the platform is asked for the row: name, slug base, marker, description and mode (`submission-groups`, design D7). */
function specOf(row) {
  const perGroup = row.kind === "team_per_group";
  const group = perGroup ? groupName(row.project_lang, row.position) : null;
  const marker = perGroup ? `safeLearn #${row.assessment_id}/${row.handout_id}` : `safeLearn #${row.assessment_id}`;
  return {
    name: perGroup ? `${row.column_name} – ${group}` : assignmentName(row),
    ...(perGroup ? { slugBase: `${row.column_name} ${row.position}` } : {}),
    marker,
    description: assignmentDescription(row, marker),
    fallbackSlug: perGroup ? `${row.column_kind}-${row.assessment_id}-${row.position}` : `${row.column_kind}-${row.assessment_id}`,
    ...(row.kind !== "individual" && keepsTeams() ? { mode: "team", maxGroupSize: row.max_group_size ?? 2 } : {}),
  };
}

/**
 * Asks the platform for one assignment row as it and its column stand now,
 * and stores its answer. A column renamed or redated, or a handout moved,
 * while the call was out is sent again. A row another call is already
 * sending, or a closed year's, is left alone.
 *
 * With the close capability the window safeLearn holds goes along
 * (`submission-close`, design D4): a new assignment is created with it, and
 * a window marked `window_dirty` is written after the update. A window
 * changed while the call was out is sent again; a refused one keeps the row
 * out of date with the reason, as a refused rename does.
 */
export async function runAssignmentRow(db, rowId) {
  const adapter = platform();
  if (!adapter || inFlight.has(rowId)) return;
  inFlight.add(rowId);
  try {
    for (let round = 0; round < 3; round++) {
      const row = rowWithColumn(db, rowId);
      if (!row || row.platform !== adapter.id) break;
      if (getCourse(db, row.course_id).year.closed) break;
      const windows = closesWindows();
      const spec = specOf(row);
      const sent = { name: spec.name, date: row.column_date, closed: row.closed ?? 0 };
      let answer = null;
      let failure = null;
      try {
        answer = await adapter.upsertAssignment(JSON.parse(row.binding), {
          slug: row.slug,
          // A homework's or project's is due the day before its date, an offline test's on it (submission-window-by-dates D5).
          date: dueDay({ kind: row.column_kind, held_on: sent.date }),
          template: row.template,
          ...spec,
          ...(windows ? { closed: sent.closed === 1 } : {}),
        });
        if (windows && row.window_dirty === 1 && !answer.created) await adapter.setClosed(JSON.parse(row.binding), answer.slug, sent.closed === 1);
      } catch (error) {
        failure = error;
        // The assignment may have been created before its window was refused: keep its slug, so the retry updates it.
        if (answer) {
          db.prepare("UPDATE submission_assignment SET slug = ?, accept_link = ?, updated_at = ? WHERE id = ? AND slug IS NULL").run(answer.slug, answer.acceptLink, now(), rowId);
          row.slug = answer.slug;
          answer = null;
        }
      }
      const at = now();
      try {
        if (answer) {
          db.prepare(
            `UPDATE submission_assignment SET state = 'created', slug = ?, accept_link = ?, error = NULL, updated_at = ?,
             window_dirty = CASE WHEN closed = ? THEN 0 ELSE window_dirty END WHERE id = ?`
          ).run(answer.slug, answer.acceptLink, at, sent.closed, rowId);
        } else {
          console.warn(`[exam] Submission platform: the assignment ${rowId} of column ${row.assessment_id} failed: ${redact(asPlatformError(failure).message)}`);
          db.prepare("UPDATE submission_assignment SET state = ?, error = ?, updated_at = ? WHERE id = ?").run(row.slug ? "stale" : "failed", storedError(failure), at, rowId);
          break;
        }
      } catch (error) {
        // The column or handout went meanwhile (cascade) or its year was closed: nothing left to store.
        if (!/school year closed|FOREIGN KEY/.test(error?.message ?? "")) throw error;
        break;
      }
      const after = rowWithColumn(db, rowId);
      const windowMoved = windows && after?.window_dirty === 1;
      if (!after) break;
      const moved = specOf(after).name !== sent.name || after.column_date !== sent.date;
      if (!moved && !windowMoved) break;
      if (moved) db.prepare("UPDATE submission_assignment SET state = 'stale', updated_at = ? WHERE id = ?").run(now(), rowId);
    }
  } finally {
    inFlight.delete(rowId);
  }
}

/** The ids of the column's assignment rows. */
function rowIds(db, assessmentId) {
  return db.prepare("SELECT id FROM submission_assignment WHERE assessment_id = ? ORDER BY id").all(assessmentId).map((row) => row.id);
}

/**
 * Runs every assignment row of the column (`runAssignmentRow`) and answers
 * the column's assignment as a page reads it.
 */
export async function runAssignment(db, assessmentId) {
  if (platform() && hasSubmissionTables(db)) {
    for (const id of rowIds(db, assessmentId)) await runAssignmentRow(db, id);
    // A group assignment just created gets its teams (`submission-groups`).
    queueReconcile(db, assessmentId);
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
  // A database before migration 038 is only ever one a check migrates step by step.
  if (!adapter || !hasSubmissionTables(db) || !hasGroupTables(db)) return;
  const windows = closesWindows();
  const rows = db
    .prepare(
      `SELECT id FROM submission_assignment
       WHERE platform = ? AND ((state = 'stale' AND error IS NULL)${windows ? " OR (state = 'created' AND window_dirty = 1)" : ""})`
    )
    .all(adapter.id);
  for (const { id } of rows) {
    if (!inFlight.has(id)) await runAssignmentRow(db, id);
  }
}

// ------------------------------------------------------ creating and retrying

/**
 * Creates the missing assignment of an existing column - one created without
 * it, or in a course bound later - with `template`; or, for a column whose
 * assignment failed or is out of date, sends it again. For a project, `kind`
 * chooses individual or a group kind (`submission-groups`, design D1), and
 * one assignment per group takes `templates` by handout position. Refused
 * for a column that takes none, an unbound course, a created assignment and
 * a closed year. Answers the assignment.
 */
export async function createAssignment(db, assessmentId, { template, kind, templates, lang, by = null } = {}) {
  requirePlatform();
  const row = columnRow(db, assessmentId);
  openCourse(db, row.course_id);
  if (!takesAssignment(db, row)) throw new ConflictError("exam.errors.submission.kindTakesNone");
  const chosen = assignmentKind(kind, row.kind);
  const existing = db.prepare("SELECT state FROM submission_assignment WHERE assessment_id = ?").all(assessmentId);
  if (existing.length > 0) {
    if (existing.every((candidate) => candidate.state === "created")) throw new ConflictError("exam.errors.submission.exists");
    return retryAssignment(db, assessmentId);
  }
  const text = templateText(template);
  const perHandout = handoutTemplates(templates);
  if (row.kind === "project" && hasProjectKindTable(db)) {
    const previous = projectKind(db, assessmentId);
    if (previous && previous.kind !== chosen) throw new ConflictError("exam.errors.submission.kindFixed");
    inTransaction(db, () => beginProjectAssignments(db, assessmentId, { kind: chosen, template: text, templates: perHandout, lang, by }));
  } else inTransaction(db, () => beginAssignment(db, assessmentId, text, { by }));
  return runAssignment(db, assessmentId);
}

/**
 * Creates the missing assignment of the handout at `position` of a project
 * with one assignment per group (`submission-groups`, design D7): one added
 * without it. Refused for any other project, a handout that has one, and a
 * closed year. Answers the project's assignment.
 */
export async function createHandoutAssignment(db, assessmentId, position, { template, by = null } = {}) {
  requirePlatform();
  const row = columnRow(db, assessmentId);
  openCourse(db, row.course_id);
  if (projectKind(db, assessmentId)?.kind !== "team_per_group") throw new ConflictError("exam.errors.submission.notPerGroup");
  const handout = db.prepare("SELECT id FROM project_handout WHERE assessment_id = ? AND position = ?").get(assessmentId, position);
  if (!handout) throw new InvalidInputError("exam.errors.handouts.none");
  if (db.prepare("SELECT 1 FROM submission_assignment WHERE handout_id = ?").get(handout.id)) throw new ConflictError("exam.errors.submission.exists");
  const text = templateText(template);
  const id = inTransaction(db, () => beginAssignment(db, assessmentId, text, { kind: "team_per_group", handoutId: handout.id, by }));
  await runAssignmentRow(db, id);
  queueReconcile(db, assessmentId);
  return assignmentView(db, assessmentId);
}

/** Whether the database has the project kind table (migration 038). */
function hasProjectKindTable(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'submission_project'").get() !== undefined;
}

/** Repeats the missing creation or update of the column's assignments, from whatever state they are in. */
export async function retryAssignment(db, assessmentId) {
  requirePlatform();
  const row = columnRow(db, assessmentId);
  openCourse(db, row.course_id);
  const existing = db.prepare("SELECT 1 FROM submission_assignment WHERE assessment_id = ?").get(assessmentId);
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
  const existing = db.prepare("SELECT state FROM submission_assignment WHERE assessment_id = ?").all(assessmentId);
  if (existing.length === 0) throw new ConflictError("exam.errors.submission.none");
  // Every assignment of the column at once: a project with one per group closes and opens together (`submission-groups`, design D9).
  inTransaction(db, () => windowByTeacher(db, assessmentId, closed, username));
  if (existing.some((candidate) => candidate.state === "created" || candidate.state === "stale")) return runAssignment(db, assessmentId);
  return assignmentView(db, assessmentId);
}

/**
 * The sweep (`submission-close` D6, submission-window-by-dates D2, D7): once
 * after migration 055 the rewrite of the windows whose hand-out day lies
 * ahead; then closes every homework's and project's assignment whose window
 * has ended and every offline test's whose date has passed, once per date,
 * and opens every homework's and project's the server closed whose hand-out
 * day has begun, once per hand-out day; then flushes. Run at start-up and
 * every ten minutes. Answers the ids whose window it changed.
 */
export async function sweepWindows(db, today = undefined) {
  if (!closesWindows() || !hasSubmissionTables(db)) return [];
  const ids = inTransaction(db, () => [...rewriteWindowsOnce(db, today), ...closeDueWindows(db, today), ...openDueWindows(db, today)]);
  await flushAssignments(db);
  return [...new Set(ids)];
}

/** How often the sweep looks for passed dates and begun hand-out days (design D6). */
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
      const changed = await sweepWindows(db);
      if (changed.length > 0) console.log(`[exam] Changed the submission window of ${changed.length} assignment(s) by their dates.`);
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
  const { assignment, template, assignmentKind: kind, templates, lang, by, handoutFields, ...rest } = input ?? {};
  return { rest, option: assignment, template, kind, templates, lang, by: by ?? null, handoutFields: handoutFields ?? null };
}

/**
 * A homework sent with a handout and its hand-out day but without a date is
 * due 7 days after that day and follows it (homework-from-lesson-plan D5):
 * the input with that date and `dueFollows`. Any other input stays as sent.
 */
function followingInput(input, handoutFields) {
  const empty = input.date === undefined || input.date === null || (typeof input.date === "string" && input.date.trim() === "");
  const from = handoutFields?.visibleFrom;
  if (input.kind !== "homework" || !empty || !handoutFields?.path || typeof from !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(from)) return input;
  return { ...input, date: addDays(from, dueAfterDays), dueFollows: true };
}

/**
 * Creates a gradebook column as `createColumn` does and, for a homework or a
 * project in a bound course with the option on (its default there), its
 * assignment right after (design D6); a project's of the kind
 * `assignmentKind` (`submission-groups`) - one per group has no handout yet,
 * so its assignments come with its handouts. Answers the column with its
 * `assignment`; a platform failure shows there and never refuses the column.
 */
export async function createColumnWithAssignment(db, courseId, input) {
  const { rest, option, template, kind, lang, by, handoutFields } = splitInput(input);
  const wanted = wantsAssignment(db, courseId, option, assignmentColumnKinds.includes(rest.kind));
  const text = wanted ? templateText(template) : null;
  const chosen = wanted ? assignmentKind(kind, rest.kind) : "individual";
  const column = inTransaction(db, () => {
    const created = createColumn(db, courseId, followingInput(rest, handoutFields));
    // A homework's handout, set with the column so a refused one creates nothing (`homework-handout`, design D8).
    if (handoutFields) updateHomeworkHandout(db, created.id, handoutFields);
    if (wanted && rest.kind === "project") beginProjectAssignments(db, created.id, { kind: chosen, template: text, lang, by });
    else if (wanted) beginAssignment(db, created.id, text, { by });
    return created;
  });
  // A homework answers its handout as it stands after the assignment, whose link fills REPO_LINK.
  const withHandout = (answer) => (rest.kind === "homework" ? { ...answer, handout: getHomeworkHandout(db, column.id) } : answer);
  if (!wanted) return withHandout(column);
  const assignment = await runAssignment(db, column.id);
  return withHandout({ ...column, assignment });
}

/** Whether planned graded work gets a repository without being asked: a homework always, a short test or test whose item names a template or whose page uses the link. */
function wantsRepository({ kind, template, path }) {
  if (kind === "homework") return true;
  return (kind === "shorttest" || kind === "test") && (template !== null || variableNamesOf(path).includes(repoLinkVariable));
}

/**
 * Gives the graded work just created from a lesson plan or its curriculum
 * (homework-from-lesson-plan D4, assessments-from-planning D3) its assignment
 * as a new column gets one: in a bound course, with the template its item
 * brings along, after the commit. A project gets none before its kind is
 * chosen, an online test never. `made` are `{ kind, columnId, template, path
 * }`. A failure shows on the column and never undoes the creation. Answers
 * the assignments by column id.
 */
export async function startPlannedAssignments(db, made, { by = null } = {}) {
  const started = [];
  for (const { columnId: id, ...item } of made ?? []) {
    if (!id || !wantsRepository(item)) continue;
    const row = db.prepare("SELECT course_id FROM assessment WHERE id = ?").get(id);
    if (!row || !wantsAssignment(db, row.course_id, undefined)) continue;
    if (db.prepare("SELECT 1 FROM submission_assignment WHERE assessment_id = ?").get(id)) continue;
    inTransaction(db, () => beginAssignment(db, id, item.template ?? null, { by }));
    started.push(id);
  }
  const assignments = {};
  for (const id of started) assignments[id] = await runAssignment(db, id);
  return assignments;
}

/**
 * Creates an offline test as `createOfflineTest` does and, in a bound course
 * with the option on, its column's assignment right after. Answers the test
 * with its `assignment`.
 */
export async function createOfflineTestWithAssignment(db, courseId, input) {
  const { rest, option, template, by } = splitInput(input);
  const wanted = wantsAssignment(db, courseId, option);
  const text = wanted ? templateText(template) : null;
  const test = inTransaction(db, () => {
    const created = createOfflineTest(db, courseId, rest);
    if (wanted) beginAssignment(db, created.assessmentId, text, { by });
    return created;
  });
  if (!wanted) return test;
  const assignment = await runAssignment(db, test.assessmentId);
  return { ...test, assignment };
}

/** The template of the source column's assignment, for a copy's; null without one. */
function sourceTemplate(db, assessmentId) {
  if (assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return null;
  return db.prepare("SELECT template FROM submission_assignment WHERE assessment_id = ? AND handout_id IS NULL").get(assessmentId)?.template ?? null;
}

/** The templates of the source project's per-group assignments by handout position. */
function sourceTemplates(db, assessmentId) {
  return Object.fromEntries(
    db
      .prepare("SELECT h.position, s.template FROM submission_assignment s JOIN project_handout h ON h.id = s.handout_id WHERE s.assessment_id = ?")
      .all(assessmentId)
      .map((row) => [row.position, row.template])
  );
}

/**
 * Copies a project as `copyProject` does and, when `assignment` is on - its
 * default when the target course is bound - gives the copy an assignment of
 * its own in the target's classroom, with the source assignment's template,
 * of the source's kind (`submission-groups`): one per group gets one per
 * handout with each handout's template. Its teams come as its groups fill.
 * The source's assignments and teams are never shared or moved.
 */
export async function copyProjectWithAssignment(db, sourceId, targetCourseId, input = {}) {
  const { rest, option, lang, by } = splitInput(input);
  const wanted = wantsAssignment(db, targetCourseId, option);
  const template = sourceTemplate(db, sourceId);
  const source = hasSubmissionTables(db) && hasProjectKindTable(db) ? projectKind(db, sourceId) : null;
  // A group kind needs a platform that keeps teams; without one the copy's assignment is individual.
  const kind = source && keepsTeams() ? source.kind : "individual";
  const copy = inTransaction(db, () => {
    const created = copyProject(db, sourceId, targetCourseId, rest);
    if (wanted) beginProjectAssignments(db, created.id, { kind, template, templates: kind === "team_per_group" ? sourceTemplates(db, sourceId) : {}, lang: source?.lang ?? lang, by });
    return created;
  });
  if (!wanted) return copy;
  const assignment = await runAssignment(db, copy.id);
  return { ...copy, assignment };
}

/** Copies a test as `copyTest` does; an offline copy gets its own assignment as a project's copy does. */
export async function copyTestWithAssignment(db, sourceId, targetCourseId, input = {}) {
  const { rest, option, by } = splitInput(input);
  const source = db.prepare("SELECT kind, assessment_id FROM test WHERE id = ?").get(sourceId);
  const offline = source?.kind === "offline";
  const wanted = wantsAssignment(db, targetCourseId, option, offline);
  const template = offline ? sourceTemplate(db, source.assessment_id) : null;
  const copy = inTransaction(db, () => {
    const created = copyTest(db, sourceId, targetCourseId, rest);
    if (wanted) beginAssignment(db, created.assessmentId, template, { by });
    return created;
  });
  if (!wanted) return copy;
  const assignment = await runAssignment(db, copy.assessmentId);
  return { ...copy, assignment };
}

/** The slugs that stay on the platform when the column `assessmentId` is deleted, comma-separated, or null (`submission-platform`: deleting). */
export function slugLeftBehind(db, assessmentId) {
  if (!platform() || assessmentId === null || assessmentId === undefined || !hasSubmissionTables(db)) return null;
  const slugs = db.prepare("SELECT slug FROM submission_assignment WHERE assessment_id = ? AND slug IS NOT NULL ORDER BY id").all(assessmentId).map((row) => row.slug);
  return slugs.length > 0 ? slugs.join(", ") : null;
}

/** The slug that stays on the platform when the handout `handoutId` is removed, or null (`submission-groups`, design D2). */
export function handoutSlugLeftBehind(db, handoutId) {
  if (!platform() || !hasSubmissionTables(db) || !hasProjectKindTable(db)) return null;
  return db.prepare("SELECT slug FROM submission_assignment WHERE handout_id = ? AND slug IS NOT NULL").get(handoutId)?.slug ?? null;
}
