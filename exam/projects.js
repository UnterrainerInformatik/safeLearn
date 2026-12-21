/**
 * A gradebook project's handouts (`project-handout`, project-handouts design
 * D1-D3, D6, D10): the project's 0 to 10 handouts, each defining one group,
 * the students' groups, the values of the handouts' variables, the run the
 * teacher starts and ends, and copying a project with its handouts into
 * another course.
 *
 * A project is a row of `assessment` with `kind = 'project'`; its name and
 * date stay the gradebook's. Who may ask is the router's business: every
 * function here takes ids the caller has already checked against the
 * request's class scope.
 *
 * A group is the handout row a student points at, not a number, so changing
 * the order moves each group with its file; the group's number is always its
 * handout's position. No row, or a removed handout, is group 1.
 */

import { courseOfTask, reconcileCourseTasks } from "./plan.js";
import { randomInt } from "node:crypto";

import {
  categoriesInUse,
  ConflictError,
  getCourse,
  inTransaction,
  InvalidInputError,
  listClasses,
  listCourses,
  listYears,
  NotFoundError,
  now,
  problemAt,
  rosterOf,
  validDate,
  viennaToday,
} from "./classes.js";
import { handoutPath, handoutResolves, hasSolution, readableByClassAt, variableNamesOf } from "./handout.js";
import { courseEvents } from "./calendar.js";
import { viennaLocal } from "./client/periods.js";
import { handoutVariableName } from "../obsidian.js";
import { assignmentView, projectKind, repoLink, repoLinkVariable } from "./submission-link.js";
import { windowOnDatesChanged, windowOnProjectEnd, windowOnProjectStart } from "./submission-window.js";
import { followHandoutOrder, queueReconcile, teamsView } from "./group-sync.js";
import { followHandout } from "./handout-title.js";

/** The most handouts a project holds (design D1). */
export const maxProjectHandouts = 10;

/** The variables the module fills for a project's handouts; a teacher cannot set them. */
export const projectAutoVariables = Object.freeze(["CLASS", "DATE", "DUE_DATE"]);

/** The longest value a handout variable may have, as for an offline test's. */
const variableValueMax = 500;

/** Whether the database has the project tables (migration 034); a database before it has no project data. */
function hasProjectTables(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'project_run'").get() !== undefined;
}

/** The column `id` as a project row; not found when there is none, refused with 409 when it is no project. */
function projectRow(db, id) {
  const row = db.prepare("SELECT * FROM assessment WHERE id = ?").get(id);
  if (!row) throw new NotFoundError("exam.errors.gradebook.noColumn", { id });
  if (row.kind !== "project") throw new ConflictError("exam.errors.projects.notProject", { name: row.name });
  return row;
}

/** A project row with its course; refused with 409 in a closed school year, for every write. */
function openProject(db, id) {
  const row = projectRow(db, id);
  const course = getCourse(db, row.course_id);
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
  return { row, course };
}

/** A Vienna date `YYYY-MM-DD` as a handout writes it: `DD.MM.YYYY`. */
function dotted(date) {
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

function runRow(db, id) {
  return db.prepare("SELECT * FROM project_run WHERE assessment_id = ?").get(id) ?? null;
}

/**
 * The run of a project as the page shows it: `notStarted`, `running` or
 * `ended`, with its times and planned start. A project still running when its
 * year was closed counts as ended, at the moment the year was closed (design,
 * Risks): nothing is written, since the year's triggers refuse it.
 */
function runState(run, year) {
  const base = { plannedStart: run?.planned_start ?? null, startedAt: run?.started_at ?? null, firstStartedAt: run?.first_started_at ?? null, endedAt: run?.ended_at ?? null };
  if (!run || run.started_at === null) return { state: "notStarted", ...base };
  if (run.ended_at !== null) return { state: "ended", ...base };
  if (year.closed) return { state: "ended", ...base, endedAt: year.closedAt };
  return { state: "running", ...base };
}

/** Whether the project `id` runs now; false on a database without project tables. */
export function projectRunning(db, id) {
  if (!hasProjectTables(db)) return false;
  const row = db.prepare("SELECT * FROM assessment WHERE id = ?").get(id);
  if (!row || row.kind !== "project") return false;
  return runState(runRow(db, id), getCourse(db, row.course_id).year).state === "running";
}

function handoutRows(db, id) {
  return db.prepare("SELECT id, position, path FROM project_handout WHERE assessment_id = ? ORDER BY position").all(id);
}

/** The students on the course's roster who have not left, in the roster's order. */
function activeStudents(db, course) {
  return rosterOf(db, course.classId).filter((entry) => entry.leftAt === null);
}

/** Each stored group of the project as username → handout row id (null for a removed handout). */
function storedGroups(db, id) {
  return new Map(db.prepare("SELECT username, handout_id FROM project_group WHERE assessment_id = ?").all(id).map((row) => [row.username, row.handout_id]));
}

/** The group number of a student with the stored handout `handoutId` among `handouts`: its position, 1 by default. */
function groupNumber(handouts, handoutId) {
  return handouts.find((handout) => handout.id === handoutId)?.position ?? 1;
}

/**
 * The variables of a project's handouts as its page shows them (design D3):
 * `{ name, value, auto, missing }` for every name the resolving handouts
 * hold now, handout 1 first, each once. `CLASS` is the course's class,
 * `DATE` the day of the first start, else the planned start, else none, and
 * `DUE_DATE` the project's gradebook date; none of the three is ever missing.
 * Every other name has its stored value, or none and is missing.
 */
function variablesOf(db, row, course, handouts, run, handoutId = undefined) {
  const names = [...new Set(handouts.flatMap((handout) => variableNamesOf(handout.path)))];
  if (names.length === 0) return [];
  const stored = new Map(db.prepare("SELECT name, value FROM project_variable WHERE assessment_id = ?").all(row.id).map((entry) => [entry.name, entry.value]));
  const perGroup = groupLinks(db, row.id, handouts);
  // One handout's link, or the column's; with one assignment per group the page's view holds when every handout has its own (submission-groups D8).
  const link = perGroup === null ? repoLink(db, row.id) : handoutId !== undefined ? (perGroup.get(handoutId) ?? null) : null;
  const everyGroup = perGroup !== null && handoutId === undefined && handouts.length > 0 && handouts.every((handout) => perGroup.get(handout.id));
  return names.map((name) => {
    // The accept link of the project's assignment while it has one; the teacher's value stays stored (submission-platform D8).
    if (name === repoLinkVariable && link !== null) return { name, value: link, auto: true, missing: false };
    if (name === repoLinkVariable && everyGroup) return { name, value: null, auto: true, missing: false, perGroup: true };
    if (name === "CLASS") return { name, value: course.className.toUpperCase(), auto: true, missing: false };
    if (name === "DATE") {
      const date = run?.first_started_at ? viennaLocal(run.first_started_at).date : (run?.planned_start ?? null);
      return { name, value: date ? dotted(date) : null, auto: true, missing: false };
    }
    if (name === "DUE_DATE") return { name, value: dotted(row.held_on), auto: true, missing: false };
    const value = stored.get(name) ?? null;
    return { name, value, auto: false, missing: value === null };
  });
}

/**
 * The accept link of each handout's own assignment, by handout id, for a
 * project with one assignment per group (`submission-groups`, design D8);
 * null for any other project.
 */
function groupLinks(db, id, handouts) {
  if (projectKind(db, id)?.kind !== "team_per_group") return null;
  return new Map(handouts.map((handout) => [handout.id, repoLink(db, id, handout.id)]));
}

/**
 * The values `renderHandout` fills a handout of project `id` with: a name to
 * its value, for the names that have one (design D3). `position` names the
 * handout rendered, so `REPO_LINK` is its group's own link in a project with
 * one assignment per group (`submission-groups`, design D8).
 */
export function projectVariablesFor(db, id, position = null) {
  const row = projectRow(db, id);
  const course = getCourse(db, row.course_id);
  const handouts = handoutRows(db, id);
  const handoutId = position === null ? undefined : (handouts.find((handout) => handout.position === position)?.id ?? undefined);
  const values = {};
  for (const { name, value } of variablesOf(db, row, course, handouts, runRow(db, id), handoutId)) {
    if (value !== null) values[name] = value;
  }
  return values;
}

/**
 * What keeps the handout at `position` of project `id` from being printed:
 * the names of that handout's own variables without a value, in their order
 * - `DATE` among them while the project has neither started nor a planned
 * start. A missing value of another handout does not keep this one back.
 */
export function projectPrintBlockers(db, id, position) {
  const row = projectRow(db, id);
  const course = getCourse(db, row.course_id);
  const handouts = handoutRows(db, id);
  const handout = handouts.find((candidate) => candidate.position === position);
  if (!handout) return [];
  const own = new Set(variableNamesOf(handout.path));
  return variablesOf(db, row, course, handouts, runRow(db, id), handout.id)
    .filter((variable) => own.has(variable.name) && variable.value === null)
    .map((variable) => variable.name);
}

/**
 * A project as its page and the MCP tool read it (design D1-D3): its name,
 * date and weight, its course, its run, its handouts in order - each with its
 * group number, path, whether it resolves, whether it has a solution, its own
 * variables and whether the class can read it already -, its variables, and
 * every student on the roster who has not left with their group, and per
 * group its usernames and count. Nothing of a student but the names the
 * roster shows and the group.
 */
export function getProject(db, id) {
  const row = projectRow(db, id);
  const course = getCourse(db, row.course_id);
  const run = runRow(db, id);
  const handouts = handoutRows(db, id);
  const stored = storedGroups(db, id);
  const students = activeStudents(db, course).map((entry) => ({
    username: entry.username,
    givenName: entry.givenName,
    familyName: entry.familyName,
    group: groupNumber(handouts, stored.get(entry.username) ?? null),
  }));
  const groupList = handouts.map((handout) => {
    const usernames = students.filter((student) => student.group === handout.position).map((student) => student.username);
    return { group: handout.position, path: handout.path, count: usernames.length, usernames };
  });
  return {
    id: row.id,
    courseId: course.id,
    course: {
      id: course.id,
      classId: course.classId,
      className: course.className,
      subject: course.subject,
      yearId: course.year.id,
      yearName: course.year.name,
      yearClosed: course.year.closed,
      startsOn: course.year.startsOn,
      summerStartsOn: course.year.summerStartsOn,
      endsOn: course.year.endsOn,
    },
    // The events the course sees, for the date pickers (`calendar-events`).
    events: courseEvents(db, course.id),
    name: row.name,
    // Whether the name follows the handouts' title (handout-named-bricks D1); a typed one does not.
    nameFromHandout: row.name_from_handout === 1,
    date: row.held_on,
    weight: row.weight ?? 100,
    ...runState(run, course.year),
    handouts: handouts.map((handout) => {
      const resolves = handoutResolves(handout.path);
      return {
        position: handout.position,
        group: handout.position,
        path: handout.path,
        resolves,
        hasSolution: resolves && hasSolution(handout.path),
        variables: variableNamesOf(handout.path),
        classReadable: readableByClassAt(handout.path, course.className),
      };
    }),
    variables: variablesOf(db, row, course, handouts, run),
    students,
    groups: groupList,
    // The project's assignment on the submission platform, null without one; absent without a platform.
    ...withAssignment(db, row.id),
    // Its group teams, while its assignment is one for groups (submission-groups); absent otherwise.
    ...withTeams(db, row.id),
  };
}

/** `{ teams }` while the project has a group assignment the server keeps teams for, else nothing. */
function withTeams(db, assessmentId) {
  const teams = teamsView(db, assessmentId);
  return teams === undefined ? {} : { teams };
}

/** `{ assignment }` for the column `assessmentId` while the instance has a platform, else nothing (submission-platform). */
function withAssignment(db, assessmentId) {
  const assignment = assignmentView(db, assessmentId);
  return assignment === undefined ? {} : { assignment };
}

/**
 * A course's projects for its list of tests and for `list_tests` (design
 * D7, D8): id, name, date, state and number of handouts, by date. None on a
 * database before migration 034.
 */
export function courseProjects(db, courseId) {
  const rows = db.prepare("SELECT * FROM assessment WHERE course_id = ? AND kind = 'project' ORDER BY held_on, id").all(courseId);
  if (rows.length === 0) return [];
  const year = getCourse(db, courseId).year;
  const tables = hasProjectTables(db);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    date: row.held_on,
    state: tables ? runState(runRow(db, row.id), year).state : "notStarted",
    handouts: tables ? db.prepare("SELECT COUNT(*) AS n FROM project_handout WHERE assessment_id = ?").get(row.id).n : 0,
  }));
}

/** A path a teacher chose: a Markdown file of the corpus that is there now. */
function chosenPath(value) {
  const corpusPath = handoutPath(value);
  if (!handoutResolves(corpusPath)) throw new InvalidInputError("exam.errors.handouts.notFound", { path: corpusPath });
  return corpusPath;
}

/** A handout position from the client: a whole number naming one of `handouts`; otherwise not found. */
function positionOf(handouts, position) {
  const handout = Number.isInteger(position) ? handouts.find((candidate) => candidate.position === position) : undefined;
  if (!handout) throw new NotFoundError("exam.errors.handouts.none");
  return handout;
}

/** What a change of the handouts answers: the project, and the warning and count its page shows. */
function handoutAnswer(db, id, { classReadable = [], moved = 0 } = {}) {
  return { ...getProject(db, id), classReadable, moved };
}

/** The students on the roster who have not left and are in the group of the handout row `handoutId`. */
function studentsOfHandout(db, row, course, handouts, handoutId) {
  const stored = storedGroups(db, row.id);
  const position = handouts.find((handout) => handout.id === handoutId)?.position;
  return activeStudents(db, course).filter((entry) => groupNumber(handouts, stored.get(entry.username) ?? null) === position).length;
}

/**
 * Adds the handout `path` at the end (design D2): refused for an eleventh
 * one and for a path without a Markdown file. Answers the project with
 * `classReadable` naming the path when the class can read it already - a
 * warning, not a refusal.
 */
export function addProjectHandout(db, id, path) {
  const { course } = openProject(db, id);
  const corpusPath = chosenPath(path);
  const handouts = handoutRows(db, id);
  if (handouts.length >= maxProjectHandouts) throw new ConflictError("exam.errors.projects.tooManyHandouts", { max: maxProjectHandouts });
  db.prepare("INSERT INTO project_handout (assessment_id, position, path) VALUES (?, ?, ?)").run(id, handouts.length + 1, corpusPath);
  followHandout(db, id);
  queueReconcile(db, id);
  return handoutAnswer(db, id, { classReadable: readableByClassAt(corpusPath, course.className) ? [corpusPath] : [] });
}

/** Replaces the file of the handout at `position`; its students keep their group. */
export function replaceProjectHandout(db, id, position, path) {
  const { course } = openProject(db, id);
  const corpusPath = chosenPath(path);
  const handout = positionOf(handoutRows(db, id), position);
  db.prepare("UPDATE project_handout SET path = ? WHERE id = ?").run(corpusPath, handout.id);
  followHandout(db, id);
  queueReconcile(db, id);
  return handoutAnswer(db, id, { classReadable: readableByClassAt(corpusPath, course.className) ? [corpusPath] : [] });
}

/**
 * Removes the handout at `position` (design D2): its students go to group 1
 * of the handouts left - their rows lose the handout by `ON DELETE SET NULL`
 * -, the handouts behind it move up one place, and `moved` counts the
 * students on the roster who were moved. Removing the last handout of a
 * running project is refused.
 */
export function removeProjectHandout(db, id, position) {
  const { row, course } = openProject(db, id);
  const handouts = handoutRows(db, id);
  const handout = positionOf(handouts, position);
  const running = runState(runRow(db, id), course.year).state === "running";
  if (running && handouts.length === 1) throw new ConflictError("exam.errors.projects.lastHandoutRunning");
  // Group 1's own students stay where they are; only another group's are moved.
  const moved = handout.position === 1 ? 0 : studentsOfHandout(db, row, course, handouts, handout.id);
  return inTransaction(db, () => {
    db.prepare("DELETE FROM project_handout WHERE id = ?").run(handout.id);
    const shift = db.prepare("UPDATE project_handout SET position = ? WHERE id = ?");
    // One after the other from the front, so no two rows ever share a place.
    for (const later of handouts.filter((candidate) => candidate.position > handout.position)) shift.run(later.position - 1, later.id);
    // The later handouts' groups changed their number: their per-group assignments' names follow (submission-groups D7).
    if (handouts.some((candidate) => candidate.position > handout.position)) {
      db.prepare("UPDATE submission_assignment SET state = 'stale', error = NULL, updated_at = ? WHERE assessment_id = ? AND handout_id IS NOT NULL AND state IN ('created', 'stale')").run(now(), id);
    }
    followHandout(db, id);
    queueReconcile(db, id);
    return handoutAnswer(db, id, { moved });
  });
}

/**
 * Puts the handouts in a new order (design D2): `order` lists every current
 * position once, in the new order. Each row keeps its place and takes the
 * file of the position it now stands for, and every student is pointed at
 * the row that now holds their file, so each group moves with its handout.
 * Students in group 1 without a row of their own are written down first, so
 * they keep their file too.
 */
export function orderProjectHandouts(db, id, order) {
  const { course } = openProject(db, id);
  const handouts = handoutRows(db, id);
  const positions = handouts.map((handout) => handout.position);
  if (!Array.isArray(order) || order.length !== handouts.length || new Set(order).size !== order.length || !order.every((position) => positions.includes(position))) {
    throw new InvalidInputError("exam.errors.projects.order");
  }
  return inTransaction(db, () => {
    if (handouts.length > 0) writeDefaultGroups(db, id, course, handouts[0].id);
    // The row at new place i takes the file of old position order[i]; the students of that old row follow it.
    const byPosition = new Map(handouts.map((handout) => [handout.position, handout]));
    const target = new Map(order.map((oldPosition, index) => [byPosition.get(oldPosition).id, handouts[index]]));
    const setPath = db.prepare("UPDATE project_handout SET path = ? WHERE id = ?");
    for (const [oldId, row] of target) setPath.run(handouts.find((handout) => handout.id === oldId).path, row.id);
    const groups = db.prepare("SELECT username, handout_id FROM project_group WHERE assessment_id = ? AND handout_id IS NOT NULL").all(id);
    const setGroup = db.prepare("UPDATE project_group SET handout_id = ? WHERE assessment_id = ? AND username = ?");
    for (const group of groups) setGroup.run(target.get(group.handout_id).id, id, group.username);
    // Each group's assignment and team stay with its file and students (submission-groups D2).
    followHandoutOrder(db, id, new Map([...target].map(([oldId, row]) => [oldId, row.id])));
    // Group 1 may hold another file now: a name that follows the handouts takes their title (handout-named-bricks D2).
    followHandout(db, id);
    queueReconcile(db, id);
    return handoutAnswer(db, id);
  });
}

/** Moves the handout at `position` to the place `to`, the others keeping their order. */
export function moveProjectHandout(db, id, position, to) {
  const positions = handoutRows(db, projectRow(db, id).id).map((handout) => handout.position);
  if (!positions.includes(position)) throw new NotFoundError("exam.errors.handouts.none");
  if (!positions.includes(to)) throw new InvalidInputError("exam.errors.projects.order");
  const order = positions.filter((candidate) => candidate !== position);
  order.splice(to - 1, 0, position);
  return orderProjectHandouts(db, id, order);
}

/** Writes group 1 down for every student on the roster without a group of their own, as the handout row `firstId`. */
function writeDefaultGroups(db, id, course, firstId) {
  const stored = storedGroups(db, id);
  const write = db.prepare(
    "INSERT INTO project_group (assessment_id, username, handout_id) VALUES (?, ?, ?) ON CONFLICT (assessment_id, username) DO UPDATE SET handout_id = excluded.handout_id"
  );
  for (const entry of activeStudents(db, course)) {
    if ((stored.get(entry.username) ?? null) === null) write.run(id, entry.username, firstId);
  }
}

/**
 * Sets the handouts as a whole list of 0 to 10 paths, for the MCP tool
 * (design D2): the row at position k keeps its id and takes the k-th path,
 * so group k stays group k; new rows are added behind, rows beyond the list
 * removed, and their students go to group 1. Every path is checked before
 * anything is written. Emptying the list of a running project is refused.
 * Answers the project, the paths the class can read already and how many
 * students were moved.
 */
export function setProjectHandouts(db, id, paths) {
  const { row, course } = openProject(db, id);
  if (!Array.isArray(paths)) throw new InvalidInputError("exam.errors.projects.handoutList");
  if (paths.length > maxProjectHandouts) throw new InvalidInputError("exam.errors.projects.tooManyHandouts", { max: maxProjectHandouts });
  const chosen = paths.map(chosenPath);
  const running = runState(runRow(db, id), course.year).state === "running";
  if (running && chosen.length === 0) throw new ConflictError("exam.errors.projects.lastHandoutRunning");
  const handouts = handoutRows(db, id);
  const removed = handouts.filter((handout) => handout.position > chosen.length);
  const moved = removed.reduce((sum, handout) => sum + (handout.position === 1 ? 0 : studentsOfHandout(db, row, course, handouts, handout.id)), 0);
  return inTransaction(db, () => {
    for (const handout of removed) db.prepare("DELETE FROM project_handout WHERE id = ?").run(handout.id);
    chosen.forEach((corpusPath, index) => {
      const existing = handouts[index];
      if (existing) db.prepare("UPDATE project_handout SET path = ? WHERE id = ?").run(corpusPath, existing.id);
      else db.prepare("INSERT INTO project_handout (assessment_id, position, path) VALUES (?, ?, ?)").run(id, index + 1, corpusPath);
    });
    const classReadable = [...new Set(chosen.filter((corpusPath) => readableByClassAt(corpusPath, course.className)))];
    followHandout(db, id);
    queueReconcile(db, id);
    return handoutAnswer(db, id, { classReadable, moved });
  });
}

/** The usernames on the course's roster who have not left. */
function rosterNames(db, course) {
  return new Set(activeStudents(db, course).map((entry) => entry.username));
}

/** Points `username` at the handout of `group` among `handouts`. */
function writeGroup(db, id, handouts, username, group) {
  db.prepare(
    "INSERT INTO project_group (assessment_id, username, handout_id) VALUES (?, ?, ?) ON CONFLICT (assessment_id, username) DO UPDATE SET handout_id = excluded.handout_id"
  ).run(id, username, handouts.find((handout) => handout.position === group)?.id ?? null);
}

/** The project's groups after a change: each one's number and count. */
function groupCounts(db, id) {
  const project = getProject(db, id);
  return { ...project, counts: project.groups.map(({ group, count }) => ({ group, count })) };
}

/**
 * Puts `username` of the course's roster into `group` (design D2), taking
 * effect at once, while the project runs too. Refused for a student not on
 * the roster and a group the project has no handout for.
 */
export function setProjectGroup(db, id, username, group) {
  const { course } = openProject(db, id);
  const handouts = handoutRows(db, id);
  const name = typeof username === "string" ? username.trim().toLowerCase() : "";
  if (!rosterNames(db, course).has(name)) throw new InvalidInputError("exam.errors.projects.notOnRoster", { username: String(username) });
  if (!Number.isInteger(group) || group < 1 || group > handouts.length) throw new InvalidInputError("exam.errors.projects.noSuchGroup", { group: String(group), count: handouts.length });
  writeGroup(db, id, handouts, name, group);
  queueReconcile(db, id);
  return groupCounts(db, id);
}

/**
 * Puts students into groups by a list (design D8): `groups` maps a group
 * number to usernames. All or nothing: a username not on the roster, a
 * group without a handout and a username named twice refuse the whole call,
 * each named as a problem, and no group changes. Students not named keep
 * their group.
 */
export function setProjectGroups(db, id, groups) {
  const { course } = openProject(db, id);
  if (groups === null || typeof groups !== "object" || Array.isArray(groups)) throw new InvalidInputError("exam.errors.projects.groupList");
  const handouts = handoutRows(db, id);
  const roster = rosterNames(db, course);
  const problems = [];
  const writes = [];
  const seen = new Set();
  for (const [key, usernames] of Object.entries(groups)) {
    const group = /^[1-9]\d*$/.test(key) ? Number(key) : Number.NaN;
    if (!Number.isInteger(group) || group > handouts.length) {
      problems.push(problemAt(`groups.${key}`, "exam.errors.projects.noSuchGroup", { group: key, count: handouts.length }));
      continue;
    }
    if (!Array.isArray(usernames)) {
      problems.push(problemAt(`groups.${key}`, "exam.errors.projects.groupList"));
      continue;
    }
    for (const value of usernames) {
      const name = typeof value === "string" ? value.trim().toLowerCase() : "";
      if (!roster.has(name)) problems.push(problemAt(`groups.${key}`, "exam.errors.projects.notOnRoster", { username: String(value) }));
      else if (seen.has(name)) problems.push(problemAt(`groups.${key}`, "exam.errors.projects.namedTwice", { username: name }));
      else {
        seen.add(name);
        writes.push([name, group]);
      }
    }
  }
  if (problems.length > 0) {
    const error = new InvalidInputError("exam.errors.projects.groupsRefused", { count: problems.length });
    error.problems = problems;
    throw error;
  }
  return inTransaction(db, () => {
    for (const [name, group] of writes) writeGroup(db, id, handouts, name, group);
    queueReconcile(db, id);
    return groupCounts(db, id);
  });
}

/**
 * Distributes every student on the roster evenly at random (design D6): the
 * roster shuffled (Fisher–Yates with `crypto.randomInt`) and dealt round the
 * handouts in their order, so no two groups differ by more than one. One
 * transaction; every group stays changeable after.
 */
export function distributeProjectGroups(db, id) {
  const { course } = openProject(db, id);
  const handouts = handoutRows(db, id);
  if (handouts.length === 0) throw new ConflictError("exam.errors.projects.noHandout");
  const usernames = activeStudents(db, course).map((entry) => entry.username);
  for (let index = usernames.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [usernames[index], usernames[other]] = [usernames[other], usernames[index]];
  }
  return inTransaction(db, () => {
    usernames.forEach((username, index) => writeGroup(db, id, handouts, username, (index % handouts.length) + 1));
    queueReconcile(db, id);
    return groupCounts(db, id);
  });
}

/**
 * Sets the values of the project's handout variables (design D3), with the
 * rules of an offline test's: `values` maps a name to its value, an empty
 * value removes it. Refused, with nothing written, for `CLASS`, `DATE` and
 * `DUE_DATE`, a name the syntax cannot write, and a value that is no single
 * line of at most 500 characters or holds `%%` or `@@@`. Names not given keep
 * their values. Allowed in every state of the project.
 */
export function setProjectVariables(db, id, values) {
  openProject(db, id);
  if (values === null || typeof values !== "object" || Array.isArray(values)) throw new InvalidInputError("exam.errors.tests.variableValue");
  const linked = variablesOf(db, projectRow(db, id), getCourse(db, projectRow(db, id).course_id), handoutRows(db, id), runRow(db, id)).some((variable) => variable.name === repoLinkVariable && variable.auto);
  const auto = !linked && repoLink(db, id) === null ? projectAutoVariables : [...projectAutoVariables, repoLinkVariable];
  const writes = Object.entries(values).map(([name, value]) => {
    if (auto.includes(name)) throw new InvalidInputError("exam.errors.projects.variableAuto", { name });
    if (!handoutVariableName.test(name)) throw new InvalidInputError("exam.errors.tests.variableName", { name });
    if (value !== null && typeof value !== "string") throw new InvalidInputError("exam.errors.tests.variableValue", { name });
    const text = (value ?? "").trim();
    if (/[\r\n]/.test(text) || text.includes("%%") || text.includes("@@@") || text.length > variableValueMax) {
      throw new InvalidInputError("exam.errors.tests.variableValue", { name });
    }
    return [name, text];
  });
  return inTransaction(db, () => {
    for (const [name, text] of writes) {
      if (text === "") db.prepare("DELETE FROM project_variable WHERE assessment_id = ? AND name = ?").run(id, name);
      else {
        db.prepare(
          "INSERT INTO project_variable (assessment_id, name, value) VALUES (?, ?, ?) ON CONFLICT (assessment_id, name) DO UPDATE SET value = excluded.value"
        ).run(id, name, text);
      }
    }
    return getProject(db, id);
  });
}

/** Writes the project's run row with `fields`, creating it when there is none. */
function writeRun(db, id, fields) {
  db.prepare("INSERT INTO project_run (assessment_id) VALUES (?) ON CONFLICT (assessment_id) DO NOTHING").run(id);
  const columns = Object.keys(fields);
  db.prepare(`UPDATE project_run SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE assessment_id = ?`).run(...columns.map((column) => fields[column]), id);
}

/** Sets or, with null, clears the project's planned start, an ISO date; it only feeds `DATE` before the first start. */
export function setProjectPlannedStart(db, id, date) {
  openProject(db, id);
  const value = date === null || date === undefined || date === "" ? null : validDate(date, "exam.errors.projects.plannedStart");
  inTransaction(db, () => {
    writeRun(db, id, { planned_start: value });
    // The window follows the planned start until the first start (submission-window-by-dates D3).
    windowOnDatesChanged(db, id);
    // The hand-out brick follows the planned start until the first start (lesson-log-tasks D2).
    reconcileCourseTasks(db, courseOfTask(db, id));
  });
  return getProject(db, id);
}

/**
 * Starts the project, or starts an ended one again (design D1): refused
 * while it runs, while it has no handout, while a handout does not resolve
 * or a variable of its handouts has no value, naming them. The first start
 * stays the day `DATE` stands for.
 */
export function startProject(db, id, at = now()) {
  const { course } = openProject(db, id);
  const run = runRow(db, id);
  if (runState(run, course.year).state === "running") throw new ConflictError("exam.errors.projects.running");
  const project = getProject(db, id);
  if (project.handouts.length === 0) throw new ConflictError("exam.errors.projects.noHandout");
  const broken = project.handouts.filter((handout) => !handout.resolves);
  if (broken.length > 0) throw new ConflictError("exam.errors.projects.handoutsBroken", { paths: broken.map((handout) => `${handout.group}: ${handout.path}`).join(", ") });
  const missing = project.variables.filter((variable) => variable.missing).map((variable) => variable.name);
  // With one assignment per group, REPO_LINK is missing for exactly the handouts whose own assignment has no link (submission-groups D8).
  const perGroup = groupLinks(db, id, handoutRows(db, id));
  const names = perGroup === null ? missing : missing.flatMap((name) => (name !== repoLinkVariable ? [name] : project.handouts.filter((handout) => handout.variables.includes(name) && !perGroup.get(handoutRows(db, id).find((row) => row.position === handout.position)?.id)).map((handout) => `${name} (${handout.group})`)));
  if (names.length > 0) throw new ConflictError("exam.errors.projects.variablesMissing", { names: names.join(", ") });
  inTransaction(db, () => {
    writeRun(db, id, { started_at: at, first_started_at: run?.first_started_at ?? at, ended_at: null });
    // A start opens the project's assignment again (submission-close); a first start sets the hand-out day, and the start wins (submission-window-by-dates D6).
    windowOnProjectStart(db, id, at);
    windowOnDatesChanged(db, id, viennaToday(at));
    reconcileCourseTasks(db, courseOfTask(db, id));
  });
  return getProject(db, id);
}

/** Ends the running project and closes its assignment; refused when it does not run. An ended project can be started again. */
export function endProject(db, id, at = now()) {
  const { course } = openProject(db, id);
  if (runState(runRow(db, id), course.year).state !== "running") throw new ConflictError("exam.errors.projects.notRunning");
  inTransaction(db, () => {
    writeRun(db, id, { ended_at: at });
    windowOnProjectEnd(db, id, at);
  });
  return getProject(db, id);
}

/**
 * The courses a project can be copied into (design D10): those of every
 * class `visible` sees, in the school years not closed, newest year first,
 * each saying whether it uses projects, with each year's dates for the
 * date's preset.
 */
export function projectCopyTargets(db, sourceId, visible = null) {
  const source = projectRow(db, sourceId);
  const years = listYears(db)
    .filter((year) => !year.closed)
    .reverse()
    .map((year) => ({
      id: year.id,
      name: year.name,
      startsOn: year.startsOn,
      summerStartsOn: year.summerStartsOn,
      endsOn: year.endsOn,
      classes: listClasses(db, year.id, visible)
        .map((klass) => ({
          id: klass.id,
          name: klass.name,
          courses: listCourses(db, klass.id).map((course) => ({ id: course.id, subject: course.subject, projectsInUse: categoriesInUse(course).includes("projects"), events: courseEvents(db, course.id) })),
        }))
        .filter((klass) => klass.courses.length > 0),
    }))
    .filter((year) => year.classes.length > 0);
  return { sourceCourseId: source.course_id, name: source.name, date: source.held_on, years };
}

/**
 * Copies the project `sourceId` into the course `targetCourseId` (design
 * D10): a new project that has not started, named `name` (the source's
 * without one) and dated `date` in the target's school year, with the
 * source's weight, its handouts at the same positions and the values a
 * teacher set. No run, no planned start, no groups, no `+`/`-` columns, no
 * result. Refused, with nothing written, for a target in a closed year, one
 * whose projects weigh 0 % and a date outside the target's year. The source
 * does not change. Answers the new project.
 */
export function copyProject(db, sourceId, targetCourseId, { name, date } = {}) {
  const source = projectRow(db, sourceId);
  const course = getCourse(db, targetCourseId);
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
  if (!course.categoriesInUse.includes("projects")) throw new InvalidInputError("exam.errors.projects.copyNotInUse", { subject: course.subject, className: course.className.toUpperCase() });
  const day = validDate(date, "exam.errors.gradebook.columnDateFormat");
  if (day < course.year.startsOn || day > course.year.endsOn) {
    throw new InvalidInputError("exam.errors.projects.copyDateRange", { date: day, year: course.year.name, from: course.year.startsOn, to: course.year.endsOn });
  }
  if (name !== undefined && name !== null && typeof name !== "string") throw new InvalidInputError("exam.errors.gradebook.columnNameText");
  const trimmed = typeof name === "string" && name.trim() ? name.trim() : source.name;
  if (trimmed.length > 100) throw new InvalidInputError("exam.errors.gradebook.columnNameLength");
  return inTransaction(db, () => {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO assessment (course_id, kind, name, held_on, max_points, created_at) VALUES (?, 'project', ?, ?, NULL, ?)")
      .run(course.id, trimmed, day, now());
    const id = Number(lastInsertRowid);
    if ((source.weight ?? 100) !== 100) db.prepare("UPDATE assessment SET weight = ? WHERE id = ?").run(source.weight, id);
    // A name of its own counts as typed; otherwise the copy follows its handouts as the source does (handout-named-bricks D3).
    if (source.name_from_handout === 1 && trimmed === source.name) db.prepare("UPDATE assessment SET name_from_handout = 1 WHERE id = ?").run(id);
    db.prepare("INSERT INTO project_handout (assessment_id, position, path) SELECT ?, position, path FROM project_handout WHERE assessment_id = ? ORDER BY position").run(id, source.id);
    db.prepare("INSERT INTO project_variable (assessment_id, name, value) SELECT ?, name, value FROM project_variable WHERE assessment_id = ?").run(id, source.id);
    reconcileCourseTasks(db, course.id);
    return getProject(db, id);
  });
}

// ------------------------------------------------------------ serving

/**
 * The handout `username` may be served of project `projectId` at `at`, as
 * `{ path, group, projectId, name, dueDate }`, or null (design D3): the
 * project is running, its year open, the student is on its course's roster
 * and has not left, and the handout of their group resolves. The one
 * authorization of the student's project route.
 */
export function servableProjectHandout(db, username, projectId, at = now()) {
  if (typeof username !== "string" || !hasProjectTables(db)) return null;
  const row = db
    .prepare(
      `SELECT a.id, a.name, a.held_on FROM assessment a
       JOIN project_run r ON r.assessment_id = a.id
       JOIN course k ON k.id = a.course_id
       JOIN class c ON c.id = k.class_id
       JOIN school_year y ON y.id = c.school_year_id
       JOIN roster_entry e ON e.class_id = c.id AND e.username = ? AND e.left_at IS NULL
       WHERE a.id = ? AND a.kind = 'project' AND y.closed_at IS NULL
         AND r.started_at IS NOT NULL AND r.started_at <= ? AND r.ended_at IS NULL`
    )
    .get(username.toLowerCase(), projectId, at);
  if (!row) return null;
  const handout = servedHandoutOf(db, row.id, username.toLowerCase());
  if (!handout || !handoutResolves(handout.path)) return null;
  return { path: handout.path, group: handout.position, projectId: row.id, name: row.name, dueDate: row.held_on };
}

/** The handout row the student's group points at: their stored one, else the one at position 1. */
function servedHandoutOf(db, projectId, username) {
  const handouts = handoutRows(db, projectId);
  const stored = db.prepare("SELECT handout_id FROM project_group WHERE assessment_id = ? AND username = ?").get(projectId, username)?.handout_id ?? null;
  return handouts.find((handout) => handout.id === stored) ?? handouts.find((handout) => handout.position === 1) ?? null;
}

/** The running projects of `username`'s courses at `at`: `{ id, name, dueDate, group, courseId, subject }`, by due date. */
export function runningProjectsOf(db, username, at = now()) {
  if (typeof username !== "string" || !hasProjectTables(db)) return [];
  const rows = db
    .prepare(
      `SELECT a.id, a.name, a.held_on, k.id AS course_id, k.subject FROM assessment a
       JOIN project_run r ON r.assessment_id = a.id
       JOIN course k ON k.id = a.course_id
       JOIN class c ON c.id = k.class_id
       JOIN school_year y ON y.id = c.school_year_id
       JOIN roster_entry e ON e.class_id = c.id AND e.username = ? AND e.left_at IS NULL
       WHERE a.kind = 'project' AND y.closed_at IS NULL
         AND r.started_at IS NOT NULL AND r.started_at <= ? AND r.ended_at IS NULL
       ORDER BY a.held_on, a.id`
    )
    .all(username.toLowerCase(), at);
  return rows.flatMap((row) => {
    const served = servableProjectHandout(db, username, row.id, at);
    const handout = served ?? servedHandoutOf(db, row.id, username.toLowerCase());
    if (!handout) return [];
    return [{ id: row.id, name: row.name, dueDate: row.held_on, group: served?.group ?? handout.position, available: served !== null, courseId: row.course_id, subject: row.subject }];
  });
}

/** Every handout path `username` is served right now across their running projects; for the attachment gate. */
export function servableProjectPaths(db, username, at = now()) {
  return runningProjectsOf(db, username, at)
    .map((project) => servableProjectHandout(db, username, project.id, at)?.path ?? null)
    .filter((corpusPath) => corpusPath !== null);
}

/** Every path any project names that resolves: what a teacher's previews and solution pages show. */
export function everyProjectHandoutPath(db) {
  if (!hasProjectTables(db)) return [];
  return db
    .prepare("SELECT DISTINCT path FROM project_handout")
    .all()
    .map((row) => row.path)
    .filter(handoutResolves);
}
