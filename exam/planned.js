/**
 * Planned graded work becoming real (`planned-assessments`,
 * assessments-from-planning design D3, D5, D7): what a short test, a test, an
 * online test and a project of a curriculum are created with in a lesson, why
 * one cannot be created yet, what is still open on work created, and taking
 * it out of a course again.
 *
 * Every creation goes through the function its own page uses. A homework is
 * created by the gradebook (`createPlannedHomework`), whose due date `plan.js`
 * knows. `plan.js` gets these functions handed over (`usePlannedWork`), as it
 * gets the homework's, because importing them there would close an import
 * cycle. The settings of an item are `planned-setup.js`'s.
 */

import { ConflictError, getCourse, now, rosterOf } from "./classes.js";
import { viennaInstant } from "./client/periods.js";
import { entryCategory } from "./grading.js";
import { createColumn, deleteColumn } from "./gradebook.js";
import { handoutResolves } from "./handout.js";
import { homeworkPrintBlockers } from "./homework.js";
import { addDays } from "./holidays.js";
import { usePlannedWork } from "./plan.js";
import { coursePlanned, pagePoints, plannedDefaults, plannedKindOf, questionsMany, readinessFrom, setupOfPage, setupRow, testLike, unitIds, usableQuestions } from "./planned-setup.js";
import { projectPrintBlockers, setProjectHandouts, setProjectPlannedStart } from "./projects.js";
import { assignmentView, projectKind, repoLinkVariable } from "./submission-link.js";
import { courseBinding } from "./submissions.js";
import { createOfflineTest, createSitting, createTest, deleteTest, gradeCount, printBlockers, testStarted } from "./tests.js";

/** How many minutes after the lesson's start a test opens, by type. */
const opensAfter = Object.freeze({ shorttest: 10, test: 0, onlinetest: 5 });

/** How long the start window of an online test stays open, in minutes. */
const startWindow = 10;

/** The longest name a test takes. */
const maxTestName = 80;

const minutesLater = (iso, minutes) => new Date(Date.parse(iso) + minutes * 60000).toISOString();
const instantOf = (date, time) => new Date(viennaInstant(date, time)).toISOString();

/**
 * The window a test of `kind` gets in `lesson` (D3): `{ opensAt, closesAt,
 * durationMinutes }`. `block` are the course's lessons of the day from this
 * one on that follow each other directly: a test without a duration of its
 * own lasts to their end. `closesAt` is the end of an online test's start
 * window, of an offline one's sitting.
 */
export function plannedWindow(kind, lesson, block, setup) {
  const opensAt = minutesLater(instantOf(lesson.date, lesson.start), opensAfter[kind]);
  const last = block.at(-1) ?? lesson;
  const durationMinutes = setup?.duration_min ?? plannedDefaults[kind] ?? Math.round((Date.parse(instantOf(last.date, last.end)) - Date.parse(opensAt)) / 60000);
  return { opensAt, durationMinutes, closesAt: minutesLater(opensAt, kind === "onlinetest" ? startWindow : durationMinutes) };
}

/** The settings row of a planned item of `course`, or null. */
const settingsOf = (db, course, item) => (item.setupId ? setupRow(db, item.setupId) : setupOfPage(db, course.curriculum?.id ?? null, item.path));

/** The categories a type counts in, by the gradebook. */
const categoryOf = (kind) => (kind === "onlinetest" ? null : entryCategory[kind]);

/**
 * Why the planned `item` (`{ kind, path, setupId }`) cannot be created in
 * `lesson` yet (D3), as an open point `{ key, params }`, or null: its time is
 * over at `at`, its page is gone, its gradebook category is not in use, an
 * online test has no unit or no usable question, or nobody is on the roster.
 */
export function waitReason(db, course, lesson, block, item, at = now()) {
  const { kind } = item;
  // Over is over, whatever else is missing: a test can never be created there.
  if (testLike.includes(kind) && plannedWindow(kind, lesson, block, settingsOf(db, course, item)).closesAt <= at) return { key: "over", params: {} };
  if (kind !== "onlinetest" && !handoutResolves(item.path)) return { key: "file-missing", params: { path: item.path } };
  const category = categoryOf(kind);
  if (category && !course.categoriesInUse.includes(category)) return { key: "category", params: { category } };
  if (kind === "onlinetest") {
    const units = unitIds(db, item.setupId);
    if (units.length === 0) return { key: "units-missing", params: {} };
    if (usableQuestions(db, units).length === 0) return { key: "questions-missing", params: {} };
  }
  if (!testLike.includes(kind)) return null;
  return rosterOf(db, course.classId).some((entry) => entry.leftAt === null) ? null : { key: "roster", params: {} };
}

/**
 * Creates the planned `item` - a short test, a test, an online test or a
 * project - in `lesson` of `course` with its defaults (D3); a project with
 * its hand-out brick at `position` of the lesson, remembered as taken over
 * from the lesson plan entry `lineage`. `waitReason` was asked before. Inside
 * the caller's transaction. Answers `{ id, columnId, testId, rowId, name,
 * dueDate, template }`: `id` the test's or the project's, `rowId` the brick's
 * or null.
 */
export function createPlannedWork(db, course, lesson, block, item, position, lineage) {
  const setup = settingsOf(db, course, item);
  const template = setup?.template ?? null;
  if (item.kind === "project") {
    const due = addDays(lesson.date, setup?.length_days ?? plannedDefaults.project);
    const { id } = createColumn(db, course.id, { kind: "project", name: "", date: due < course.year.endsOn ? due : course.year.endsOn });
    setProjectHandouts(db, id, [item.path]);
    // The brick before the planned start it is anchored on, so that it is placed here.
    const rowId = Number(
      db
        .prepare("INSERT INTO plan_entry (course_id, date, period, position, task_id, task_role, task_anchor, forecast_entry_id) VALUES (?, ?, ?, ?, ?, 'handout', ?, ?)")
        .run(course.id, lesson.date, lesson.period, position, id, lesson.date, lineage).lastInsertRowid
    );
    const project = setProjectPlannedStart(db, id, lesson.date);
    return { id, columnId: id, testId: null, rowId, name: project.name, dueDate: project.date, template };
  }
  const { opensAt, closesAt, durationMinutes } = plannedWindow(item.kind, lesson, block, setup);
  if (item.kind === "onlinetest") {
    const test = createTest(db, course.id, { name: [...item.title].slice(0, maxTestName).join("").trim(), questionIds: usableQuestions(db, unitIds(db, item.setupId)) });
    createSitting(db, test.id, { opensAt, closesAt, durationMinutes });
    return { id: test.id, columnId: null, testId: test.id, rowId: null, name: test.name, dueDate: null, template: null };
  }
  const test = createOfflineTest(db, course.id, { name: "", durationMinutes, gradebookKind: item.kind, handoutA: item.path });
  createSitting(db, test.id, { opensAt });
  return { id: test.id, columnId: test.assessmentId, testId: test.id, rowId: null, name: test.name, dueDate: null, template };
}

/**
 * Creates the test of a presentation in `lesson` of `course` (slide-tests D5,
 * D6): for `kind` `onlinetest` an online test of the questions `questionIds`,
 * else an offline short test or test without a handout, which nobody starts
 * here; each named `title`, with the window its kind has in a lesson
 * (`plannedWindow`). Inside the caller's transaction. Answers `{ testId,
 * columnId, name, opensAt }`.
 */
export function createSlideWork(db, course, lesson, block, { kind, title, questionIds }) {
  const { opensAt, closesAt, durationMinutes } = plannedWindow(kind, lesson, block, null);
  if (kind === "onlinetest") {
    const test = createTest(db, course.id, { name: title, questionIds });
    createSitting(db, test.id, { opensAt, closesAt, durationMinutes });
    return { testId: test.id, columnId: null, name: test.name, opensAt };
  }
  const test = createOfflineTest(db, course.id, { name: title, durationMinutes, gradebookKind: kind });
  createSitting(db, test.id, { opensAt });
  return { testId: test.id, columnId: test.assessmentId, name: test.name, opensAt };
}

// ------------------------------------------------------------ taking it out

/** The name of the work a `course_planned` row created, for a refusal. */
function nameOf(db, row) {
  return (row.test_id !== null ? db.prepare("SELECT name FROM test WHERE id = ?").get(row.test_id) : db.prepare("SELECT name FROM assessment WHERE id = ?").get(row.assessment_id))?.name ?? "";
}

/**
 * Whether somebody worked on what `row` (`course_planned`) created (D8): an
 * attempt, a started sitting or project, a result, a note, or another
 * handout than its page - any handout for the test of a presentation, which
 * has none (slide-tests D8).
 */
export function workInUse(db, row) {
  const any = (sql, ...params) => db.prepare(sql).get(...params) !== undefined;
  if (row.test_id !== null) {
    if (testStarted(db, row.test_id) || gradeCount(db, row.test_id) > 0) return true;
    if (any("SELECT 1 FROM sitting WHERE test_id = ? AND started_at IS NOT NULL", row.test_id)) return true;
    if (any("SELECT 1 FROM result_note WHERE test_id = ?", row.test_id) || any("SELECT 1 FROM teacher_note WHERE test_id = ?", row.test_id)) return true;
    const test = db.prepare("SELECT handout_a, handout_b FROM test WHERE id = ?").get(row.test_id);
    const handout = plannedKindOf(row.path) === null ? null : row.path;
    if (row.kind !== "onlinetest" && (test.handout_a !== handout || test.handout_b !== null)) return true;
  }
  if (row.assessment_id === null) return false;
  const column = row.assessment_id;
  if (any("SELECT 1 FROM manual_entry WHERE assessment_id = ? OR assessment_id IN (SELECT id FROM assessment WHERE project_id = ?)", column, column)) return true;
  if (any("SELECT 1 FROM result_note WHERE assessment_id = ? OR assessment_id IN (SELECT id FROM assessment WHERE project_id = ?)", column, column)) return true;
  if (row.kind === "homework") return db.prepare("SELECT path FROM homework_handout WHERE assessment_id = ?").get(column)?.path !== row.path;
  if (row.kind !== "project") return false;
  if (any("SELECT 1 FROM project_run WHERE assessment_id = ? AND first_started_at IS NOT NULL", column)) return true;
  const paths = db.prepare("SELECT path FROM project_handout WHERE assessment_id = ? ORDER BY position").all(column).map((each) => each.path);
  return paths.length !== 1 || paths[0] !== row.path;
}

/** Refuses to take away what `row` created, naming it, once somebody worked on it. */
export function refuseInUse(db, row) {
  if (workInUse(db, row)) throw new ConflictError("exam.errors.plan.plannedInUse", { name: nameOf(db, row) });
}

/** Deletes what `row` created, through its own page's deletion; refused as `refuseInUse`. Inside the caller's transaction. Answers its name. */
export function removeWork(db, row) {
  const name = nameOf(db, row);
  refuseInUse(db, row);
  if (row.test_id !== null) deleteTest(db, row.test_id);
  else deleteColumn(db, row.assessment_id);
  return name;
}

// ---------------------------------------------------------------- readiness

/** The open points of handouts `paths` of work created: a page missing or empty, then the variables without a value. */
function handoutPoints(paths, missing) {
  const names = [...new Set(missing)];
  return [...paths.flatMap(pagePoints), ...(names.length > 0 ? [{ key: "variables", params: { names: names.join(", ") } }] : [])];
}

/** The open points about the repository of column `columnId` (D5): one that failed, and a project's kind still to be chosen. */
function repositoryPoints(db, course, row, kind, columnId) {
  if (columnId === null || kind === "onlinetest") return [];
  const assignment = assignmentView(db, columnId);
  if (assignment === undefined) return [];
  if (assignment?.error || assignment?.state === "failed") return [{ key: "repository-failed", params: { error: assignment.error } }];
  const open = kind === "project" && row && row.no_repository !== 1 && assignment === null && !projectKind(db, columnId) && courseBinding(db, course.id) !== null;
  return open ? [{ key: "repository", params: {} }] : [];
}

/**
 * What is still open on graded work of `course` that exists (D5): `{ ready,
 * open }`, for `work` `{ kind, columnId, testId }`. What only a person can
 * judge - a test's duration, too many questions, a project's due date and
 * groups - is asked of work created from the plan (`row`, its
 * `course_planned`) until it is confirmed; work made by hand was set up by
 * its teacher.
 */
export function workReadiness(db, course, { kind, columnId = null, testId = null }, row = null) {
  const unconfirmed = row !== null && row.confirmed_at === null;
  const repository = repositoryPoints(db, course, row, kind, columnId);
  // A repository that is still missing says so itself; its link is no variable to fill in.
  const own = (names) => (repository.length > 0 ? names.filter((name) => name !== repoLinkVariable) : names);
  // The test of a presentation has no handout to miss (slide-tests D6).
  const gone = (paths) => (paths.length === 0 && row?.path && plannedKindOf(row.path) !== null ? [{ key: "file-missing", params: { path: row.path } }] : []);
  const open = [];
  if (kind === "homework") {
    const path = db.prepare("SELECT path FROM homework_handout WHERE assessment_id = ?").get(columnId)?.path ?? null;
    const paths = path ? [path] : [];
    open.push(...gone(paths), ...handoutPoints(paths, own(path ? homeworkPrintBlockers(db, columnId) : [])));
  } else if (kind === "project") {
    const handouts = db.prepare("SELECT position, path FROM project_handout WHERE assessment_id = ? ORDER BY position").all(columnId);
    const paths = handouts.map((handout) => handout.path);
    open.push(...gone(paths), ...handoutPoints(paths, own(handouts.flatMap((handout) => projectPrintBlockers(db, columnId, handout.position)))));
    if (unconfirmed) open.push({ key: "due", params: { date: db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(columnId).held_on } }, { key: "groups", params: {} });
  } else {
    const test = db.prepare("SELECT * FROM test WHERE id = ?").get(testId);
    const sitting = db.prepare("SELECT * FROM sitting WHERE test_id = ? AND makeup = 0 ORDER BY opens_at, id LIMIT 1").get(testId) ?? null;
    const minutes = Math.round((sitting?.duration_s ?? test.duration_s ?? 0) / 60);
    if (kind === "onlinetest") {
      const questions = db.prepare("SELECT COUNT(DISTINCT question_id) AS n FROM test_question WHERE test_id = ? AND question_id IS NOT NULL").get(testId).n;
      if (unconfirmed && sitting) open.push(...questionsMany(questions, minutes));
    } else {
      const paths = [test.handout_a, test.handout_b].filter(Boolean);
      open.push(...gone(paths), ...handoutPoints(paths, own(["A", "B"].flatMap((group) => printBlockers(db, test, group, sitting ?? undefined)))));
      if (unconfirmed && kind === "test" && (settingsOf(db, course, { path: row.path })?.duration_min ?? null) === null) open.push({ key: "duration", params: { minutes } });
    }
  }
  return readinessFrom([...open, ...repository]);
}

/**
 * "That is right" and "Keep all" (D5): the teacher confirmed what only a
 * person can judge on the work row `plannedId` of `course` names; with
 * `noRepository` a project that needs none. Answers the work's readiness.
 */
export function confirmPlanned(db, course, plannedId, { noRepository } = {}, at = now()) {
  const row = coursePlanned(db, course.id).find((candidate) => candidate.id === plannedId && candidate.state === "created");
  if (!row) throw new ConflictError("exam.errors.plan.plannedGone");
  if (getCourse(db, course.id).year.closed) throw new ConflictError("exam.errors.years.closed");
  if (typeof noRepository === "boolean") db.prepare("UPDATE course_planned SET no_repository = ? WHERE id = ?").run(noRepository ? 1 : 0, row.id);
  else db.prepare("UPDATE course_planned SET confirmed_at = ? WHERE id = ?").run(at, row.id);
  const after = coursePlanned(db, course.id).find((candidate) => candidate.id === row.id);
  return { plannedId: row.id, readiness: workReadiness(db, course, { kind: row.kind, columnId: row.assessment_id, testId: row.test_id }, after) };
}

usePlannedWork({ reason: waitReason, create: createPlannedWork, readiness: workReadiness, inUse: workInUse, remove: removeWork, window: plannedWindow, ofSlide: createSlideWork });
