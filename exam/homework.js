/**
 * A homework's handout (`homework-handout`, homework-handout design D1-D3,
 * D6): one corpus Markdown file a homework column names, the day from which
 * the course's students are served it, the values of its variables, who may
 * be served it right now, and the homework `/exam/my` lists.
 *
 * A homework is a row of `assessment` with `kind = 'homework'`; its name and
 * date stay the gradebook's. Who may ask is the router's business: every
 * function here takes ids the caller has already checked against the
 * request's class scope.
 *
 * "Who may be served the handout now" is answered from the database and the
 * corpus at every request - year, roster, path, visible-from, values - so a
 * filled value or a renamed file takes effect at the next request.
 */

import { courseOfTask, reconcileCourseTasks } from "./plan.js";
import { ConflictError, getCourse, inTransaction, InvalidInputError, NotFoundError, now, problemAt, validDate, viennaToday } from "./classes.js";
import { handoutPath, handoutResolves, hasSolution, readableByClassAt, variableNamesOf } from "./handout.js";
import { handoutVariableName } from "../obsidian.js";
import { hasSubmissionTables, repoLink, repoLinkVariable } from "./submission-link.js";
import { platform } from "./submission-platform/index.js";
import { followHandout } from "./handout-title.js";
import { addDays } from "./holidays.js";
import { windowOnDatesChanged, windowOnRedate } from "./submission-window.js";

/** The variables the module fills for a homework's handout; a teacher cannot set them. */
export const homeworkAutoVariables = Object.freeze(["CLASS", "DATE", "DUE_DATE"]);

/** How many days after its hand-out day a homework whose due date follows is due (homework-from-lesson-plan D5). */
export const dueAfterDays = 7;

/** Whether the database knows a following due date (migration 053). */
export function hasDueFollows(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('assessment') WHERE name = 'due_follows'").get() !== undefined;
}

/** Whether the database knows homework that follow a due element (migration 054). */
export function hasDueEntry(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('assessment') WHERE name = 'due_entry_id'").get() !== undefined;
}

/**
 * Moves the due date of homework `id` to its handout's visible-from day + 7
 * days while it follows (homework-from-lesson-plan D5): `due_follows` is set
 * and the homework has a handout with a visible-from day. A homework that
 * follows a due element of its lesson plan (`due_entry_id`) follows that
 * lesson instead (`followDueLessons` of `plan.js`,
 * homework-due-element-and-matching D3) and is left alone here. A day outside the
 * course's school year is not taken. The date's effects follow as for any
 * change of the column's date: the assignment's window and deadline, the
 * lesson log's due brick. Answers whether the date changed.
 */
export function followDue(db, id) {
  if (!hasDueFollows(db) || !hasHomeworkTables(db)) return false;
  const row = db
    .prepare(
      `SELECT a.id, a.course_id, a.held_on, h.visible_from FROM assessment a JOIN homework_handout h ON h.assessment_id = a.id
       WHERE a.id = ? AND a.kind = 'homework' AND a.due_follows = 1 AND h.path IS NOT NULL${hasDueEntry(db) ? " AND a.due_entry_id IS NULL" : ""}`
    )
    .get(id);
  if (!row) return false;
  const due = addDays(row.visible_from, dueAfterDays);
  if (due === row.held_on) return false;
  const year = getCourse(db, row.course_id).year;
  if (due < year.startsOn || due > year.endsOn) return false;
  db.prepare("UPDATE assessment SET held_on = ? WHERE id = ?").run(due, id);
  windowOnRedate(db, id, row.held_on);
  reconcileCourseTasks(db, row.course_id);
  return true;
}

/** The longest value a handout variable may have, as for an offline test's. */
const variableValueMax = 500;

/** Whether the database has the homework handout tables (migration 041). */
function hasHomeworkTables(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'homework_handout'").get() !== undefined;
}

/** A refusal with 400 that names the field it is about, as the MCP tools report it. */
function refusedAt(field, key, params = {}) {
  const error = new InvalidInputError(key, params);
  error.problems = [problemAt(field, key, params)];
  return error;
}

/** The column `id` as a homework row; not found when there is none, refused with 400 when it is no homework. */
function homeworkRow(db, id) {
  const row = db.prepare("SELECT * FROM assessment WHERE id = ?").get(id);
  if (!row) throw new NotFoundError("exam.errors.gradebook.noColumn", { id });
  if (row.kind !== "homework") throw refusedAt("handout", "exam.errors.homework.notHomework", { name: row.name });
  return row;
}

/** A homework row with its course; refused with 409 in a closed school year, for every write. */
function openHomework(db, id) {
  const row = homeworkRow(db, id);
  const course = getCourse(db, row.course_id);
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
  return { row, course };
}

/** A Vienna date `YYYY-MM-DD` as a handout writes it: `DD.MM.YYYY`. */
function dotted(date) {
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

/** The handout row of homework `id`, `{ path, visible_from }`, or null while it has none. */
function handoutRow(db, id) {
  if (!hasHomeworkTables(db)) return null;
  return db.prepare("SELECT path, visible_from FROM homework_handout WHERE assessment_id = ?").get(id) ?? null;
}

/**
 * The variables of a homework's handout (design D2): `{ name, value, auto,
 * missing }` for every name the resolving handout holds now, in its order,
 * each once. `CLASS` is the course's class, `DATE` the visible-from date,
 * `DUE_DATE` the gradebook date and `REPO_LINK` the accept link while the
 * homework has an assignment; none of those is ever missing. Every other
 * name has its stored value, or none and is missing.
 */
function variablesOf(db, row, course, handout) {
  const names = handout?.path ? variableNamesOf(handout.path) : [];
  if (names.length === 0) return [];
  const stored = new Map(db.prepare("SELECT name, value FROM homework_variable WHERE assessment_id = ?").all(row.id).map((entry) => [entry.name, entry.value]));
  const link = repoLink(db, row.id);
  return names.map((name) => {
    if (name === repoLinkVariable && link !== null) return { name, value: link, auto: true, missing: false };
    if (name === "CLASS") return { name, value: course.className.toUpperCase(), auto: true, missing: false };
    if (name === "DATE") return { name, value: dotted(handout.visible_from), auto: true, missing: false };
    if (name === "DUE_DATE") return { name, value: dotted(row.held_on), auto: true, missing: false };
    const value = stored.get(name) ?? null;
    return { name, value, auto: false, missing: value === null };
  });
}

/**
 * The handout of homework `id` as its dialog and the MCP tools read it
 * (design D2): `{ path, resolves, hasSolution, classReadable, visibleFrom,
 * visible, served, variables, missing }`. `path` is null while it has none;
 * `visibleFrom` is kept after a removal. `visible` holds from the
 * visible-from date on, `served` when the course's students are served it
 * right now: visible, resolving, every value there and the year open.
 */
export function getHomeworkHandout(db, id, at = now()) {
  const row = homeworkRow(db, id);
  const course = getCourse(db, row.course_id);
  const handout = handoutRow(db, id);
  const corpusPath = handout?.path ?? null;
  const resolves = corpusPath !== null && handoutResolves(corpusPath);
  const variables = variablesOf(db, row, course, handout);
  const missing = variables.filter((variable) => variable.missing).map((variable) => variable.name);
  const visible = corpusPath !== null && handout.visible_from <= viennaToday(at);
  return {
    path: corpusPath,
    resolves,
    hasSolution: resolves && hasSolution(corpusPath),
    classReadable: resolves && readableByClassAt(corpusPath, course.className),
    visibleFrom: handout?.visible_from ?? null,
    visible,
    served: visible && resolves && missing.length === 0 && !course.year.closed,
    variables,
    missing,
  };
}

/** A day from the client in the course's school year; refused with 400 naming `visibleFrom` otherwise. */
function dayInYear(value, year) {
  try {
    validDate(value, "exam.errors.homework.visibleFrom");
  } catch {
    throw refusedAt("visibleFrom", "exam.errors.homework.visibleFrom");
  }
  if (value < year.startsOn || value > year.endsOn) {
    throw refusedAt("visibleFrom", "exam.errors.homework.visibleFromRange", { date: value, year: year.name, from: year.startsOn, to: year.endsOn });
  }
  return value;
}

/**
 * Sets the handout of homework `id` to the corpus file `path`, or with null
 * removes it (design D2). A path without a Markdown file is refused with 400
 * naming it. The first handout of a homework sets its visible-from date to
 * Vienna's today; a change or a removal keeps the date. A file the class can
 * read already is set: `classReadable` in the answer warns.
 */
export function setHomeworkHandout(db, id, path, at = now()) {
  openHomework(db, id);
  if (path === null || path === undefined || path === "") {
    db.prepare("UPDATE homework_handout SET path = NULL WHERE assessment_id = ?").run(id);
    // Without a handout the homework has no hand-out day: its window begins at once (submission-window-by-dates D3).
    windowOnDatesChanged(db, id, viennaToday(at));
    // Without a handout the homework has no hand-out brick (lesson-log-tasks D2).
    reconcileCourseTasks(db, courseOfTask(db, id));
    return getHomeworkHandout(db, id, at);
  }
  let corpusPath;
  try {
    corpusPath = handoutPath(path);
  } catch {
    throw refusedAt("handout", "exam.errors.handouts.path");
  }
  if (!handoutResolves(corpusPath)) throw refusedAt("handout", "exam.errors.handouts.notFound", { path: corpusPath });
  db.prepare(
    "INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, ?) ON CONFLICT (assessment_id) DO UPDATE SET path = excluded.path"
  ).run(id, corpusPath, viennaToday(at));
  // A name that follows the handout takes its title (handout-named-bricks D2); a removed handout keeps it.
  followHandout(db, id);
  // A following due date follows the hand-out day the handout now has (homework-from-lesson-plan D5).
  followDue(db, id);
  // The handout gives the homework its hand-out day, and the window follows it (submission-window-by-dates D3).
  windowOnDatesChanged(db, id, viennaToday(at));
  reconcileCourseTasks(db, courseOfTask(db, id));
  return getHomeworkHandout(db, id, at);
}

/**
 * Sets the day from which homework `id`'s handout is visible: a day of the
 * course's school year, or with null or empty Vienna's today. A homework
 * without a handout keeps the date for the handout chosen later.
 */
export function setHomeworkVisibleFrom(db, id, date, at = now()) {
  const { course } = openHomework(db, id);
  const day = date === null || date === undefined || date === "" ? viennaToday(at) : dayInYear(date, course.year);
  db.prepare(
    "INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, NULL, ?) ON CONFLICT (assessment_id) DO UPDATE SET visible_from = excluded.visible_from"
  ).run(id, day);
  // A following due date moves with it (homework-from-lesson-plan D5).
  followDue(db, id);
  // The window follows the hand-out day (submission-window-by-dates D3).
  windowOnDatesChanged(db, id, viennaToday(at));
  reconcileCourseTasks(db, courseOfTask(db, id));
  return getHomeworkHandout(db, id, at);
}

/**
 * Sets the values of homework `id`'s variables (design D2): a name to its
 * value, an empty one or null removing it. `CLASS`, `DATE` and `DUE_DATE`
 * are refused, and so is `REPO_LINK` while the homework has an assignment
 * with a link. A value is one line of at most 500 characters. A refused call
 * changes nothing.
 */
export function setHomeworkVariables(db, id, values, at = now()) {
  openHomework(db, id);
  if (values === null || typeof values !== "object" || Array.isArray(values)) throw refusedAt("variables", "exam.errors.tests.variableValue");
  const auto = repoLink(db, id) === null ? homeworkAutoVariables : [...homeworkAutoVariables, repoLinkVariable];
  const writes = Object.entries(values).map(([name, value]) => {
    if (auto.includes(name)) throw refusedAt("variables", "exam.errors.projects.variableAuto", { name });
    if (!handoutVariableName.test(name)) throw refusedAt("variables", "exam.errors.tests.variableName", { name });
    if (value !== null && typeof value !== "string") throw refusedAt("variables", "exam.errors.tests.variableValue", { name });
    const text = (value ?? "").trim();
    if (/[\r\n]/.test(text) || text.includes("%%") || text.includes("@@@") || text.length > variableValueMax) {
      throw refusedAt("variables", "exam.errors.tests.variableValue", { name });
    }
    return [name, text];
  });
  return inTransaction(db, () => {
    for (const [name, text] of writes) {
      if (text === "") db.prepare("DELETE FROM homework_variable WHERE assessment_id = ? AND name = ?").run(id, name);
      else {
        db.prepare(
          "INSERT INTO homework_variable (assessment_id, name, value) VALUES (?, ?, ?) ON CONFLICT (assessment_id, name) DO UPDATE SET value = excluded.value"
        ).run(id, name, text);
      }
    }
    return getHomeworkHandout(db, id, at);
  });
}

/** The values `renderHandout` fills homework `id`'s handout with: a name to its value, for the names that have one. */
export function homeworkVariablesFor(db, id) {
  const row = homeworkRow(db, id);
  const values = {};
  for (const { name, value } of variablesOf(db, row, getCourse(db, row.course_id), handoutRow(db, id))) {
    if (value !== null) values[name] = value;
  }
  return values;
}

/**
 * What the MCP column tools warn about for homework `id`
 * (homework-from-lesson-plan D7): its course is bound to a classroom of the
 * platform and its handout does not use `REPO_LINK`, so its students find no
 * link to their repository. Answers the warnings, none as an empty list.
 */
export function homeworkWarnings(db, id) {
  const adapter = platform();
  if (!adapter || !hasSubmissionTables(db)) return [];
  const row = homeworkRow(db, id);
  const handout = handoutRow(db, id);
  if (!handout?.path) return [];
  if (!db.prepare("SELECT 1 FROM course_platform WHERE course_id = ? AND platform = ?").get(row.course_id, adapter.id)) return [];
  return variableNamesOf(handout.path).includes(repoLinkVariable) ? [] : [`handout does not use ${repoLinkVariable}`];
}

/** What keeps homework `id`'s handout from being printed or served: the names of its variables without a value, in their order. */
export function homeworkPrintBlockers(db, id) {
  const row = homeworkRow(db, id);
  return variablesOf(db, row, getCourse(db, row.course_id), handoutRow(db, id))
    .filter((variable) => variable.value === null)
    .map((variable) => variable.name);
}

// ------------------------------------------------------------ serving

/** The homework of `username`'s courses in open years with their handout row, as `{ id, name, held_on, course_id, subject, class_name, path, visible_from }`. */
function homeworkOfCourses(db, username) {
  if (typeof username !== "string") return [];
  const handout = hasHomeworkTables(db) ? "h.path, h.visible_from" : "NULL AS path, NULL AS visible_from";
  const join = hasHomeworkTables(db) ? "LEFT JOIN homework_handout h ON h.assessment_id = a.id" : "";
  return db
    .prepare(
      `SELECT a.id, a.name, a.held_on, k.id AS course_id, k.subject, c.name AS class_name, ${handout}
       FROM assessment a
       ${join}
       JOIN course k ON k.id = a.course_id
       JOIN class c ON c.id = k.class_id
       JOIN school_year y ON y.id = c.school_year_id
       JOIN roster_entry e ON e.class_id = c.id AND e.username = ? AND e.left_at IS NULL
       WHERE a.kind = 'homework' AND y.closed_at IS NULL
       ORDER BY a.held_on, a.id`
    )
    .all(username.toLowerCase());
}

/** Whether a row of `homeworkOfCourses` has a handout served on `today`: path resolving, visible and every value there. */
function servedOn(db, row, today) {
  return row.path !== null && row.visible_from <= today && handoutResolves(row.path) && homeworkPrintBlockers(db, row.id).length === 0;
}

/**
 * The handout `username` may be served of homework `homeworkId` at `at`, as
 * `{ path, homeworkId, name, dueDate }`, or null (design D3): the column is a
 * homework in an open year, the student is on its course's roster and has
 * not left, its handout resolves, its visible-from date has come in Vienna
 * and every variable has a value. The one authorization of the student's
 * homework route.
 */
export function servableHomeworkHandout(db, username, homeworkId, at = now()) {
  const row = homeworkOfCourses(db, username).find((candidate) => candidate.id === homeworkId);
  if (!row || !servedOn(db, row, viennaToday(at))) return null;
  return { path: row.path, homeworkId: row.id, name: row.name, dueDate: row.held_on };
}

/** The student's link to homework `id`'s handout on `/exam/my`. */
function handoutLinkOf(id) {
  return `/exam/my/homework/${id}/handout`;
}

/**
 * The homework `username` sees on `/exam/my` on the Vienna day `today`
 * (design D6), as `{ open, earlier }`, each entry `{ id, name, dueDate,
 * courseId, subject, className, acceptLink, handoutLink }`. `open` holds
 * every homework not yet due with an assignment or a visible handout,
 * earliest first; one whose handout is visible only later is held back,
 * assignment or not. `earlier` holds every homework past its due date whose
 * handout is served, the latest due date first.
 */
export function homeworkOf(db, username, today) {
  const open = [];
  const earlier = [];
  for (const row of homeworkOfCourses(db, username)) {
    const acceptLink = repoLink(db, row.id);
    const served = servedOn(db, row, today);
    const entry = {
      id: row.id,
      name: row.name,
      dueDate: row.held_on,
      courseId: row.course_id,
      subject: row.subject,
      className: row.class_name,
      acceptLink,
      handoutLink: served ? handoutLinkOf(row.id) : null,
    };
    if (row.held_on >= today) {
      const hasHandout = row.path !== null;
      if (hasHandout && row.visible_from > today) continue;
      if (hasHandout || acceptLink !== null) open.push(entry);
    } else if (served) {
      earlier.push(entry);
    }
  }
  earlier.sort((a, b) => (a.dueDate === b.dueDate ? b.id - a.id : a.dueDate < b.dueDate ? 1 : -1));
  return { open, earlier };
}

/** Every handout path `username` is served right now across their courses' homework; for the attachment gate. */
export function servableHomeworkPaths(db, username, at = now()) {
  const today = viennaToday(at);
  return homeworkOfCourses(db, username)
    .filter((row) => servedOn(db, row, today))
    .map((row) => row.path);
}

/** Every path any homework names that resolves: what a teacher's previews and solution pages show. */
export function everyHomeworkHandoutPath(db) {
  if (!hasHomeworkTables(db)) return [];
  return db
    .prepare("SELECT DISTINCT path FROM homework_handout WHERE path IS NOT NULL")
    .all()
    .map((row) => row.path)
    .filter(handoutResolves);
}

/**
 * Applies the fields given of a homework's handout in one transaction, as
 * the dialog and the MCP tools send them: `path` (a corpus path, or null to
 * remove the handout), `visibleFrom` and `variables`. A field left out stays
 * as it is; a refused field changes nothing. Answers the handout.
 */
export function updateHomeworkHandout(db, id, fields, at = now()) {
  if (fields === null || typeof fields !== "object" || Array.isArray(fields)) throw refusedAt("handout", "exam.errors.homework.fields");
  return inTransaction(db, () => {
    if (fields.path !== undefined) setHomeworkHandout(db, id, fields.path, at);
    if (fields.visibleFrom !== undefined) setHomeworkVisibleFrom(db, id, fields.visibleFrom, at);
    if (fields.variables !== undefined) setHomeworkVariables(db, id, fields.variables, at);
    return getHomeworkHandout(db, id, at);
  });
}

/** The arguments the MCP column tools take for a homework's handout. */
const handoutArgNames = Object.freeze(["handout", "visibleFrom", "variables"]);

/**
 * Splits an MCP column tool's input into the column's own arguments and the
 * handout's (`mcp-gradebook-tools`): `fields` for `updateHomeworkHandout`,
 * null while none is given, and `given`, the names given.
 */
export function splitHandoutArgs(input) {
  const { handout, visibleFrom, variables, ...rest } = input ?? {};
  const args = { handout, visibleFrom, variables };
  const given = handoutArgNames.filter((name) => args[name] !== undefined);
  return { rest, given, fields: given.length > 0 ? { path: handout, visibleFrom, variables } : null };
}

/** Refuses the handout arguments `given` with 400 naming the first, for a column of a kind other than a homework. */
export function requireHomeworkFor(kind, given) {
  if (given.length > 0 && kind !== "homework") throw refusedAt(given[0], "exam.errors.homework.argsNotHomework", { names: given.join(", ") });
}
