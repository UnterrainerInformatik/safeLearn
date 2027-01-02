/**
 * The gradebook's records (`gradebook`, `gradebook-sheet`, `year-grade`): the
 * grading scale, a course's columns and the results in them, overrides with
 * their private notes and feedback, and the views made of them - a course's sheet for teachers,
 * one student's record in a course for teachers, and a student's own results. Plain SQL over the module's database, synchronous
 * like `DatabaseSync`; who may ask for what is the router's business.
 *
 * Proposals are computed on read by `grading.js` and never stored, so they
 * follow every new entry, weight and threshold at once (design.md, D7).
 */

import { followDueOfCourse, reconcileCourseTasks, usePlannedHomeworkMaker } from "./plan.js";
import {
  categoriesInUse,
  ConflictError,
  currentYear,
  getCourse,
  getYear,
  inTransaction,
  InvalidInputError,
  listYears,
  NotFoundError,
  now,
  problemAt,
  rosterOf,
  validDate,
  weightCategories,
} from "./classes.js";
import { lineIdOfCourse } from "./lines.js";
import { assessedBy, checkedCompetences, competencesOfCourse, coverageOf, coveredEarlier, earlierOfClass, earlierOfStudents, hasCompetences, legalCompetencesOfLine, missingFrom, owed, resultTicks, writeColumnTicks, writeResultTicks, writeTestTicks } from "./competences.js";
import { bandMidpoint, entryCategory, examKinds, examModes, gradeFor, gradeFraction, proposal, semesterOf, semesters, yearProposal } from "./grading.js";
import { reviewOpenCondition } from "./attempts.js";
import { countingGroups, hasTwoGroups, isPaper, viennaDate } from "./tests.js";
import { paperResults } from "./paper-grades.js";
import { defaultScale, storedScale, writeScale } from "./scale.js";
import { courseProjects, projectRunning } from "./projects.js";
import { followDue, getHomeworkHandout, hasDueEntry, hasDueFollows, setHomeworkHandout, setHomeworkVisibleFrom } from "./homework.js";
import { assignmentView } from "./submission-link.js";
import { windowOnRedate } from "./submission-window.js";
import { followHandout, hasFlag } from "./handout-title.js";

/** The kinds whose name may follow their handout (handout-named-bricks D1). */
const handoutNamedKinds = Object.freeze(["homework", "project"]);

// The default a new course starts with lives beside the stored rows (`scale.js`).
export { defaultScale };

/**
 * The kinds of manual column: those of the categories, a project's `+`/`-`
 * column (`projectmark`), which counts towards nothing (design D1), and the
 * kinds of exam, which belong to no category and count in the ones they
 * cover (grade-mean-categories D9).
 */
export const entryKinds = Object.freeze([...Object.keys(entryCategory), "projectmark", ...examKinds]);

export { examKinds, examModes };

/**
 * The kinds of column that reach students only once released, an offline
 * test's included (column-grade-release design D2). Participation,
 * presentations, projects and their `+`/`-` columns and online tests have no
 * release: their results reach the student as soon as they are saved.
 */
export const releaseKinds = Object.freeze(["test", "shorttest", "homework"]);

/**
 * The kinds whose result is a grade from 1 to 5 the teacher types (design D3).
 * Participation (`plusminus`) is one too, and also takes the shortcuts of
 * `participationShortcuts`. An exam's result is typed, checked and shown like
 * a presentation's (grade-mean-categories D9).
 */
const gradeKinds = Object.freeze(["presentation", "project", "plusminus", ...examKinds]);

/** Whether `kind` is an exam. */
function isExam(kind) {
  return examKinds.includes(kind);
}

/** A participation field's shortcuts and the grade each one stands for. */
const participationShortcuts = Object.freeze({ "+": 1, o: 3, O: 3, "-": 5, "−": 5 });

/** A participation result's grade: the typed grade, or the one of a shortcut. */
function participationGrade(input) {
  if (typeof input?.mark === "string") return participationShortcuts[input.mark.trim()] ?? null;
  return input?.grade;
}

/**
 * The category a column of `kind` is shown in: the one it counts towards, and
 * for a project's mark column its project's, `projects`. Null for an exam,
 * which stands in a group of its own (grade-mean-categories D12).
 */
function shownCategory(kind) {
  if (isExam(kind)) return null;
  return kind === "projectmark" ? "projects" : entryCategory[kind];
}

/**
 * Whether `course` uses the category a column or entry of `kind` is shown in.
 * An exam belongs to none and is in use on every course.
 */
function kindInUse(course, kind) {
  if (isExam(kind)) return true;
  return course.categoriesInUse.includes(kind === "online" ? "onlineTests" : shownCategory(kind));
}

// ------------------------------------------------- what an exam covers

/** Whether the database holds exams yet (migration 061). One before it answers every read without them. */
function hasExams(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'assessment_cover'").get());
}

/** Categories in the config sheet's order, each once. */
function inSheetOrder(categories) {
  return weightCategories.filter((category) => categories.includes(category));
}

/** A refusal that names the field of the request it is about, for a batch's list of problems. */
function refusedField(field, key, params = {}) {
  const error = new InvalidInputError(key, params);
  error.field = field;
  return error;
}

/** An exam's mode as given: `counts` or `replaces`. */
function examMode(value) {
  if (!examModes.includes(value)) throw refusedField("mode", "exam.errors.gradebook.examMode", { modes: examModes.join(", ") });
  return value;
}

/** The categories an exam covers as given: at least one, each one of the config sheet's. Stored in full (D10). */
function examCategories(value) {
  if (!Array.isArray(value) || value.length === 0) throw refusedField("categories", "exam.errors.gradebook.examCategoriesEmpty");
  const unknown = value.find((category) => !weightCategories.includes(category));
  if (unknown !== undefined) throw refusedField("categories", "exam.errors.gradebook.examCategoryUnknown", { category: String(unknown), categories: weightCategories.join(", ") });
  return inSheetOrder(value);
}

/** Refuses a mode, covered categories or the way back to the column's for anything but an exam. */
function refuseReach(input) {
  for (const field of ["mode", "categories", "followColumn"]) {
    if (input?.[field] !== undefined) throw refusedField(field, "exam.errors.gradebook.examOnly", { field });
  }
}

/** The categories the exam column `id` covers, in the config sheet's order. */
function columnCover(db, id) {
  if (!hasExams(db)) return [];
  return inSheetOrder(db.prepare("SELECT category FROM assessment_cover WHERE assessment_id = ?").all(id).map((row) => row.category));
}

/** The covered categories of every exam column of a course, by column id. */
function columnCovers(db, courseId) {
  const covers = new Map();
  if (!hasExams(db)) return covers;
  const rows = db.prepare("SELECT c.assessment_id AS id, c.category FROM assessment_cover c JOIN assessment a ON a.id = c.assessment_id WHERE a.course_id = ?").all(courseId);
  for (const row of rows) covers.set(row.id, [...(covers.get(row.id) ?? []), row.category]);
  for (const [id, categories] of covers) covers.set(id, inSheetOrder(categories));
  return covers;
}

/** The categories the results of a course cover on their own, by result id; a result without its own is absent. */
function resultCovers(db, courseId) {
  const covers = new Map();
  if (!hasExams(db)) return covers;
  const rows = db
    .prepare(
      `SELECT c.result_id AS id, c.category FROM result_cover c JOIN manual_entry e ON e.id = c.result_id
       JOIN assessment a ON a.id = e.assessment_id WHERE a.course_id = ?`
    )
    .all(courseId);
  for (const row of rows) covers.set(row.id, [...(covers.get(row.id) ?? []), row.category]);
  for (const [id, categories] of covers) covers.set(id, inSheetOrder(categories));
  return covers;
}

/** Writes the list of categories the exam column `id` covers, replacing the one there was. */
function writeColumnCover(db, id, categories) {
  db.prepare("DELETE FROM assessment_cover WHERE assessment_id = ?").run(id);
  const insert = db.prepare("INSERT INTO assessment_cover (assessment_id, category) VALUES (?, ?)");
  for (const category of categories) insert.run(id, category);
}

/**
 * What applies to one student's result in the exam column `column` (a row
 * with its `cover`): the result's own mode and categories where it has them,
 * else its column's (D10). `own` says which. Null without a result.
 */
function resultReach(db, column, username) {
  const entry = db.prepare("SELECT id, exam_mode FROM manual_entry WHERE assessment_id = ? AND username = ?").get(column.id, username);
  if (!entry) return null;
  if (entry.exam_mode === null) return { mode: column.exam_mode, categories: column.cover, own: false };
  const categories = db.prepare("SELECT category FROM result_cover WHERE result_id = ?").all(entry.id).map((row) => row.category);
  return { mode: entry.exam_mode, categories: inSheetOrder(categories), own: true };
}

/**
 * What a write to a result says about its reach, checked: `undefined` leaves
 * it as it is, `null` takes the result's own away so that it follows its
 * column, and `{ mode, categories }` gives it its own - a field left out
 * taking what applies to the student now. Refused for anything but an exam.
 */
function reachInput(input, column) {
  if (!isExam(column.kind)) {
    refuseReach(input);
    return undefined;
  }
  const { mode, categories, followColumn } = input ?? {};
  if (followColumn !== undefined && typeof followColumn !== "boolean") throw refusedField("followColumn", "exam.errors.gradebook.examFollowColumn");
  if (followColumn === true) {
    if (mode !== undefined || categories !== undefined || input?.competences !== undefined) throw refusedField("followColumn", "exam.errors.gradebook.examFollowColumn");
    return null;
  }
  if (mode === undefined && categories === undefined) return undefined;
  return { mode: mode === undefined ? null : examMode(mode), categories: categories === undefined ? null : examCategories(categories) };
}

/** Applies a checked reach (`reachInput`) to one student's result in the exam column `column`. */
function writeReach(db, column, username, reach) {
  if (reach === undefined) return;
  const entry = db.prepare("SELECT id FROM manual_entry WHERE assessment_id = ? AND username = ?").get(column.id, username);
  const applies = resultReach(db, column, username);
  db.prepare("DELETE FROM result_cover WHERE result_id = ?").run(entry.id);
  if (reach === null) {
    db.prepare("UPDATE manual_entry SET exam_mode = NULL WHERE id = ?").run(entry.id);
    return;
  }
  db.prepare("UPDATE manual_entry SET exam_mode = ? WHERE id = ?").run(reach.mode ?? applies.mode, entry.id);
  const insert = db.prepare("INSERT INTO result_cover (result_id, category) VALUES (?, ?)");
  for (const category of reach.categories ?? applies.categories) insert.run(entry.id, category);
}

// --------------------------------------------- the competences of a column

/**
 * The checked own competences a write to a column names, or null when it
 * names none (`competences`). Refused for a project's `+`/`-` column, which
 * assesses nothing.
 */
function columnTicks(db, course, kind, value) {
  if (value === undefined || value === null) return null;
  if (kind === "projectmark") throw refusedField("competences", "exam.errors.competences.noMark");
  return checkedCompetences(db, course, value);
}

/**
 * What a write to a result says about the student's own competences, checked:
 * `undefined` leaves them, `null` - the way back to the column's - takes them
 * away, a list replaces them. Refused for anything but an exam.
 */
function resultTicksInput(db, course, column, input) {
  if (isExam(column.kind) && input?.followColumn === true) return hasCompetences(db) ? null : undefined;
  if (input?.competences === undefined) return undefined;
  if (!isExam(column.kind)) throw refusedField("competences", "exam.errors.gradebook.examOnly", { field: "competences" });
  return checkedCompetences(db, course, input.competences);
}

/**
 * The competences of `competences` that are assessed in `course` by `date`
 * (`class-curriculum`, "A key date tells what a class has held and
 * assessed"), as a set of ids: those a column that is no exam assesses
 * (`assessedBy`) and that holds a result of anybody, the column dated on or
 * before `date`. Reads a closed school year like an open one.
 */
export function assessedUntil(db, course, date, competences) {
  return assessedBetween(db, course, "", date, competences);
}

/**
 * `assessedUntil` for the columns dated from `from` to `until`, both days
 * included; `from` empty for "from the start". With `course.lineId` the
 * columns are read by that line instead of the one the course's class
 * follows: the comparison of a takeover reads each stretch by its own line
 * (line-takeover design 8).
 */
export function assessedBetween(db, course, from, until, competences) {
  const ids = new Set();
  if (competences.length === 0) return ids;
  const columns = assessedBy(db, course, competences);
  for (const entry of courseEntries(db, course, readScale(db, course.id))) {
    if (isExam(entry.kind) || entry.date > until || entry.date < from) continue;
    const column = columns.get(String(entry.columnId));
    if (column) for (const id of [...column.inherited, ...column.own]) ids.add(id);
  }
  return ids;
}

/**
 * The competences of `competences` a column of `course` is there to assess
 * and has not assessed by `date` (`coverage-forecast`, "What counts as taught
 * and as planned"), as a set of ids: those of every column that is no exam
 * and holds no result of anybody dated up to `date`. A column created and
 * without results counts, whatever its date.
 */
export function stillAssessing(db, course, date, competences) {
  const ids = new Set();
  if (competences.length === 0) return ids;
  const columns = assessedBy(db, course, competences);
  for (const { id, kind } of db.prepare("SELECT id, kind FROM assessment WHERE course_id = ?").all(course.id)) if (isExam(kind)) columns.delete(String(id));
  for (const entry of courseEntries(db, course, readScale(db, course.id))) if (entry.date <= date) columns.delete(String(entry.columnId));
  for (const column of columns.values()) for (const id of [...column.inherited, ...column.own]) ids.add(id);
  return ids;
}

/**
 * What the course tells about competences (`competences`), or null when there
 * is nothing to tell: no curriculum, or no line its class follows that holds
 * competences. `columns`
 * is what each column assesses, by its key (`assessedBy`). In an open school
 * year `notAssessed` and `students` say who is missing what, from the
 * results the sheet shows (`courseEntries`); a closed year tells only the
 * columns'. `entries` spares reading them again.
 *
 * `legalCompetences` are those of the regulation the line belongs to
 * (legal-competences L5, `regulations`), empty when it holds none. With some, an open year also tells `coverage`: the course's
 * per legal competence (`coverageOf`), and `coverageFor(username)`, that of
 * one student.
 *
 * A curriculum covers every grade of its subject, and a course works on one
 * (`curriculum-grades`): `competences` are those the course owes (`owed`) and
 * every other one a column of it assesses, so nothing of another grade is
 * told as not assessed; `legalCompetences` are theirs, and those of the
 * course's grade that have no competence yet.
 */
function courseCompetences(db, course, entries = null) {
  // Those of the line the course's class follows, or of its class's own copy (`curriculum-lines`): none without a line.
  const all = competencesOfCourse(db, course);
  if (all.length === 0) return null;
  const columns = assessedBy(db, course, all);
  const due = owed(db, course, all);
  const named = new Set([...columns.values()].flatMap((column) => [...column.inherited, ...column.own]));
  const competences = all.filter(({ id }) => due.has(id) || named.has(id));
  const linked = new Set(competences.map((competence) => competence.legalId));
  const divided = new Set(all.map((competence) => competence.legalId));
  const legalCompetences = legalCompetencesOfLine(db, lineIdOfCourse(db, course)).filter(
    (legal) => linked.has(legal.id) || (!divided.has(legal.id) && (course.grade === null || course.grade === undefined || (legal.taughtGrade ?? legal.grade) === course.grade))
  );
  if (course.year.closed) return { competences, legalCompetences, columns, missing: null, coverage: null };
  const resultsOf = (of, list = null) =>
    (list ?? courseEntries(db, of, readScale(db, of.id))).map((entry) => ({
      columnId: entry.columnId,
      username: entry.username,
      exam: isExam(entry.kind),
      own: entry.exam?.competences ?? null,
    }));
  const results = resultsOf(course, entries);
  const usernames = rosterOf(db, course.classId).map((student) => student.username);
  // What earlier school years assessed (`competences`, line-takeover design 9): for the students by their username, for the class by its years. Only the fact, the year and the class.
  const earlierReads = { courseOf: (id) => getCourse(db, id), resultsOf: (of) => resultsOf(of) };
  const studentsEarlier = earlierOfStudents(db, course, usernames, earlierReads);
  const classEarlier = earlierOfClass(db, course, earlierReads);
  // What the course did earlier covers a competence until a column assesses it (course-done-earlier D6).
  const found = missingFrom({ competences, columns, results, usernames, earlier: coveredEarlier(db, course, competences), classEarlier: new Set([...classEarlier.keys()].filter((id) => due.has(id))), studentsEarlier });
  // A competence the course does not owe is told once a result assesses it, and never as open (`curriculum-grades`).
  const idle = new Set([...found.notAssessed, ...found.coveredEarlier].filter((id) => !due.has(id)));
  const where = { course: classEarlier, student: (username, id) => studentsEarlier.get(username)?.get(id) ?? null };
  const missing = { ...found, notAssessed: found.notAssessed.filter((id) => !idle.has(id)), coveredEarlier: found.coveredEarlier.filter((id) => !idle.has(id)), where };
  if (legalCompetences.length === 0) return { competences, legalCompetences, columns, missing, coverage: null };
  const before = new Set(missing.coveredEarlier);
  const byYear = new Set(missing.assessedEarlier);
  const counted = competences.filter(({ id }) => !idle.has(id));
  const covered = (assessed, years) => coverageOf({ legalCompetences, competences: counted, assessed, earlier: before, byYear: years });
  const open = new Set(missing.notAssessed);
  const coverage = {
    course: covered(new Set(counted.filter(({ id }) => !open.has(id) && !before.has(id)).map(({ id }) => id)), byYear),
    usernames,
    coverageFor: (username) => covered(missing.held.get(username) ?? new Set(), new Set(missing.heldEarlier.get(username) ?? [])),
  };
  return { competences, legalCompetences, columns, missing, coverage };
}

/** The course's part of `missing`: what is not assessed yet, what is covered earlier in the course, and what the class assessed in an earlier school year, `assessedEarlier` as `[{ id, year, class }]`. */
const courseMissingView = (missing) => ({
  notAssessed: missing.notAssessed,
  coveredEarlier: missing.coveredEarlier,
  assessedEarlier: missing.assessedEarlier.map((id) => ({ id, ...missing.where.course.get(id) })),
});

/**
 * `missing` as the API answers it: `{ notAssessed: [id], coveredEarlier:
 * [id], assessedEarlier: [{ id, year, class }], students: { username: [id] },
 * studentsEarlier: { username: [{ id, year, class }] } }`. `studentsEarlier`
 * names for each student what they are assessed in by a result of an earlier
 * school year and not in the course, with the school year and the class of
 * that result and nothing else of it.
 */
const missingView = (missing) => ({
  ...courseMissingView(missing),
  students: Object.fromEntries(missing.students),
  studentsEarlier: Object.fromEntries([...missing.heldEarlier].map(([username, ids]) => [username, ids.map((id) => ({ id, ...missing.where.student(username, id) }))])),
});

/**
 * The coverage as the API answers it: `{ course: [{ id, state, assessed,
 * open }] }`, with `students` also `{ username: [...] }` for everybody on the
 * roster.
 */
const coverageView = (coverage, { students = false } = {}) => ({
  course: coverage.course,
  ...(students ? { students: Object.fromEntries(coverage.usernames.map((username) => [username, coverage.coverageFor(username)])) } : {}),
});

/** The curriculum's competences as a view tells them: both levels, the legal one only where there is any. */
const competencesView = (told) => (told ? { competences: told.competences, ...(told.legalCompetences.length > 0 ? { legalCompetences: told.legalCompetences } : {}) } : {});

/**
 * Who is missing an assessment of which competence in the course `courseId`
 * (`competences`), computed now: `{ notAssessed: [id], students: { username:
 * [id] } }`, or null for a closed year, a course without a curriculum and a
 * curriculum without competences. For teachers only.
 */
export function missingIn(db, courseId) {
  return missingAndCoverage(db, courseId).missing;
}

/**
 * `missingIn` as `missing`, and with it `legalCoverage`, the course's
 * coverage of each legal competence, where its curriculum holds some and its
 * year is open: what the sheet asks for after each saved result or tick.
 */
export function missingAndCoverage(db, courseId) {
  const found = courseCompetences(db, getCourse(db, courseId));
  return { missing: found?.missing ? missingView(found.missing) : null, ...(found?.coverage ? { legalCoverage: coverageView(found.coverage) } : {}) };
}

/** The columns with the competences each assesses, `{ inherited, own }`; a column that assesses nothing by its kind has none. */
function withAssessed(columns, assessed) {
  if (!assessed) return columns;
  return columns.map((column) => (assessed.has(String(column.id)) ? { ...column, competences: assessed.get(String(column.id)) } : column));
}

/** The columns of a course (`courseColumns`) with their competences, and the curriculum's, for a view without students. */
export function columnsWithCompetences(db, course, semester) {
  const told = courseCompetences(db, course);
  const columns = withAssessed(courseColumns(db, course.id, semester), told?.columns);
  return {
    columns,
    ...competencesView(told),
    ...(told?.missing ? { missing: courseMissingView(told.missing) } : {}),
    ...(told?.coverage ? { legalCoverage: coverageView(told.coverage) } : {}),
  };
}

/**
 * Sets the own competences of an online test's column (`test-<id>`), which
 * is the test's; the presentations its questions come from still count.
 * Answers the column as `setOnlineWeight` does, with its competences.
 */
export function setOnlineCompetences(db, testId, value) {
  const test = db.prepare("SELECT id, course_id, kind FROM test WHERE id = ?").get(testId);
  if (!test) throw new NotFoundError("exam.errors.tests.noTest");
  if (test.kind === "offline") throw new ConflictError("exam.errors.gradebook.weightOfflineTest");
  const course = getCourse(db, test.course_id);
  const ids = checkedCompetences(db, course, value);
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
  inTransaction(db, () => writeTestTicks(db, course, test.id, ids));
  const column = onlineColumns(db, course.id).find((each) => each.testId === test.id) ?? { id: `test-${test.id}`, testId: test.id };
  return withAssessed([column], assessedBy(db, course))[0];
}

// ----------------------------------------------------------------- the scale

/**
 * The grading scale of the course `courseId`, best grade first:
 * `[{ grade, minPercent }]`. Every course has its own (design D4); there is no
 * fallback, so a caller that forgot its course fails loudly.
 */
export function readScale(db, courseId) {
  if (!Number.isInteger(courseId)) throw new Error("readScale needs the course whose scale it reads.");
  const rows = storedScale(db, courseId);
  if (rows.length !== 5) throw new NotFoundError("exam.errors.noSuchCourse");
  return rows;
}

/** The grading scale of the course the test `testId` belongs to (`readScale`). */
export function readTestScale(db, testId) {
  const test = db.prepare("SELECT course_id FROM test WHERE id = ?").get(testId);
  if (!test) throw new NotFoundError("exam.errors.noSuchRecord");
  return readScale(db, test.course_id);
}

/**
 * Sets the thresholds of grades 1 to 4 of the course `courseId`, in percent,
 * given as `{ 1: 88, 2: 75, 3: 63, 4: 50 }`. Below grade 4's threshold is a 5.
 * Each threshold has to lie above 0 and at most 100, with at most one decimal,
 * and below the one of the grade before it. Every proposal of that course
 * follows at once; no other course changes.
 */
export function updateScale(db, courseId, thresholds) {
  getCourse(db, courseId);
  if (thresholds === null || typeof thresholds !== "object" || Array.isArray(thresholds)) {
    throw new InvalidInputError("exam.errors.gradebook.scaleShape");
  }
  const values = [1, 2, 3, 4].map((grade) => {
    const value = thresholds[grade];
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 100 || Math.round(value * 10) !== value * 10) {
      throw new InvalidInputError("exam.errors.gradebook.thresholdRange", { grade });
    }
    return value;
  });
  for (let i = 1; i < values.length; i += 1) {
    if (values[i] >= values[i - 1]) {
      throw new InvalidInputError("exam.errors.gradebook.thresholdOrder", { grade: i + 1, better: i });
    }
  }
  inTransaction(db, () => writeScale(db, courseId, [...values.map((minPercent, index) => ({ grade: index + 1, minPercent })), { grade: 5, minPercent: 0 }]));
  return readScale(db, courseId);
}

// ------------------------------------------------------------ the columns

/** The roster entry of `username` in a course's class, or null. Left students count. */
function rosterEntry(db, course, username) {
  return rosterOf(db, course.classId).find((entry) => entry.username === username) ?? null;
}

function normalizeUsername(username) {
  return typeof username === "string" ? username.trim().toLowerCase() : "";
}

/** A student of the course: on its class's roster now or before. Anyone else is refused. */
function requireRosterEntry(db, course, username) {
  const key = normalizeUsername(username);
  const entry = rosterEntry(db, course, key);
  if (!entry) {
    throw key ? new InvalidInputError("exam.errors.gradebook.notOnCourseRoster", { username: key }) : new InvalidInputError("exam.errors.gradebook.nobodyOnRoster");
  }
  return entry;
}

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

/** A column's date: inside the course's school year, since it decides the semester. */
function columnDate(value, year) {
  const date = validDate(value, "exam.errors.gradebook.columnDateFormat");
  if (date < year.startsOn || date > year.endsOn) {
    throw new InvalidInputError("exam.errors.gradebook.columnDateRange", { year: year.name, from: year.startsOn, to: year.endsOn });
  }
  return date;
}

/** A column's name, trimmed; empty means "named by its date". */
function columnName(value, date) {
  if (value !== undefined && value !== null && typeof value !== "string") {
    throw new InvalidInputError("exam.errors.gradebook.columnNameText");
  }
  const name = value?.trim() ? value.trim() : date;
  if (name.length > 100) throw new InvalidInputError("exam.errors.gradebook.columnNameLength");
  return name;
}

/** A column's maximum: null for a column in percent, or a number of points above 0. */
function columnMax(value, kind) {
  if (value === undefined || value === null) return null;
  if (kind === "plusminus") throw new InvalidInputError("exam.errors.gradebook.participationMax");
  if (gradeKinds.includes(kind) || kind === "projectmark") throw new InvalidInputError("exam.errors.gradebook.noMaxForKind");
  if (!isNumber(value) || value <= 0) throw new InvalidInputError("exam.errors.gradebook.maxPositive");
  return value;
}

/**
 * A column's weight within its category (column-weight D2, D5): a whole
 * percentage from 0 to 200. A project's `+`/`-` column counts nowhere and
 * takes none.
 */
function columnWeight(value, kind) {
  if (kind === "projectmark") throw new InvalidInputError("exam.errors.gradebook.weightNotCounted");
  if (!Number.isInteger(value) || value < 0 || value > 200) throw new InvalidInputError("exam.errors.gradebook.weightRange");
  return value;
}

function columnFromRow(row, results = 0, notes = 0) {
  const factor = row.group_factor ?? null;
  return {
    id: row.id,
    courseId: row.course_id,
    kind: row.kind,
    category: shownCategory(row.kind),
    name: row.name,
    date: row.held_on,
    maxPoints: row.max_points,
    // The column's weight within its category, in whole percent (column-weight D1). A database before 033 reads 100.
    weight: row.weight ?? 100,
    results,
    // How many notes the column holds, for the delete confirmation (gradebook-result-notes D4).
    notes,
    // A mark column's project, whose group it stands in (design D5).
    projectId: row.project_id ?? null,
    // The offline test this column belongs to, which its header links to (`offline-test`).
    testId: row.test_id ?? null,
    // An offline test's factor A:B and whether it counts, with two groups (offline-test-group-factor D4):
    // two handouts, or questions for group B. `twoHandouts` keeps its name.
    ...(factor ? { groupFactor: { a: factor.a, b: factor.b }, twoHandouts: factor.twoHandouts } : {}),
    // The column of a test on paper is computed from its correction table and read-only (`offline-test-questions`).
    ...(row.paper ? { paper: true, readOnly: true } : {}),
    // The release of a test, short test or homework column, an offline test's included: whether its results reach
    // its students, and since when (column-grade-release D1, D6). A database before migration 031 reads as released.
    ...(releaseKinds.includes(row.kind) ? { released: row.released_at !== null, releasedAt: row.released_at ?? null } : {}),
    // Whether a homework's or project's name follows its handout (handout-named-bricks D1); 0 before migration 052.
    // An offline test's column says the same of its test's name, unless the test is on paper (offline-test-named-by-handout D1).
    ...(handoutNamedKinds.includes(row.kind) || followingTestColumn(row) ? { nameFromHandout: row.name_from_handout === 1 } : {}),
    // Whether a homework's due date follows its hand-out day (homework-from-lesson-plan D5); 0 before migration 053.
    ...(row.kind === "homework" ? { dueFollows: row.due_follows === 1 } : {}),
    // An exam's mode and the categories it covers, what each of its results starts with (grade-mean-categories D10).
    ...(isExam(row.kind) ? { mode: row.exam_mode, categories: row.cover ?? [] } : {}),
  };
}

/** Whether a date sent for a homework is empty: its due date then follows its hand-out day (homework-from-lesson-plan D5). */
function emptyDate(value) {
  return value === null || (typeof value === "string" && value.trim() === "");
}

/** Whether `row` is the column of an offline test whose name can follow its handouts: one that is not on paper. */
function followingTestColumn(row) {
  return row.test_id !== null && row.test_id !== undefined && !row.paper;
}

/** Whether a name given to a column is empty: it then follows the handout, for a homework or a project. */
function emptyName(value) {
  return value === null || (typeof value === "string" && value.trim() === "");
}

/** A test row's factor A:B; a database before migration 020 reads 1:1. `two_groups` is set by `testsByColumn`. */
function factorOf(test) {
  return { a: test.group_factor_a ?? 1, b: test.group_factor_b ?? 1, twoHandouts: test.two_groups ?? (test.handout_b !== null && test.handout_b !== undefined) };
}

/**
 * The offline tests of a course by the column each one owns, as whole test
 * rows. Read from whole rows, so a database before that migration still
 * answers.
 */
function testsByColumn(db, courseId) {
  return new Map(
    db
      .prepare("SELECT * FROM test WHERE course_id = ?")
      .all(courseId)
      .filter((test) => test.assessment_id !== undefined && test.assessment_id !== null)
      .map((test) => [test.assessment_id, { ...test, two_groups: hasTwoGroups(db, test) }])
  );
}

/** A column's fields from the offline test it belongs to: `test_id`, `group_factor` and `paper`, or nulls. */
function testFields(test) {
  return test ? { test_id: test.id, group_factor: factorOf(test), paper: isPaper(test) } : { test_id: null, group_factor: null, paper: false };
}

/** A column's row with the offline test it belongs to, if any, as `test_id`. */
function getColumnRow(db, id) {
  const found = db.prepare("SELECT * FROM assessment WHERE id = ?").get(id);
  const row = found
    ? { ...found, ...testFields(testsByColumn(db, found.course_id).get(found.id)), ...(isExam(found.kind) ? { cover: columnCover(db, found.id) } : {}) }
    : undefined;
  if (!row) throw new NotFoundError("exam.errors.gradebook.noColumn", { id });
  return row;
}

function resultCount(db, id) {
  return db.prepare("SELECT COUNT(*) AS n FROM manual_entry WHERE assessment_id = ?").get(id).n;
}

/** How many complete results each column of a test on paper holds, by column id. */
function paperCounts(db, courseId) {
  const counts = new Map();
  for (const { test, rows } of paperResults(db, courseId, readScale(db, courseId)).values()) {
    counts.set(test.assessment_id, [...rows.values()].filter((row) => row.value !== null).length);
  }
  return counts;
}

/** Refuses a typed result, a maximum or a delete for the computed column of a test on paper. */
function requireTyped(column) {
  if (column.paper) throw new ConflictError("exam.errors.gradebook.columnComputed");
}

/**
 * Whether the database holds notes yet (migration 016). A database before it
 * still answers every read, with no notes.
 */
function hasNotes(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'result_note'").get());
}

/** How many notes a column holds; a project's count includes its mark columns' (design D4). */
function noteCount(db, row) {
  if (!hasNotes(db)) return 0;
  const own = db.prepare("SELECT COUNT(*) AS n FROM result_note WHERE assessment_id = ?").get(row.id).n;
  if (row.kind !== "project") return own;
  return own + db.prepare("SELECT COUNT(*) AS n FROM result_note WHERE assessment_id IN (SELECT id FROM assessment WHERE project_id = ?)").get(row.id).n;
}

export function getColumn(db, id) {
  const row = getColumnRow(db, id);
  const results = row.paper ? paperCounts(db, row.course_id).get(row.id) ?? 0 : resultCount(db, id);
  const assignment = assignmentView(db, row.id);
  const course = getCourse(db, row.course_id);
  const assessed = row.kind === "projectmark" ? undefined : assessedBy(db, course).get(String(row.id));
  return {
    ...columnFromRow(row, results, noteCount(db, row)),
    // What it assesses, while the course's curriculum holds competences (curriculum-competences D4).
    ...(assessed ? { competences: assessed } : {}),
    ...(row.kind === "project" ? (projectFields(db, row.course_id).get(row.id) ?? {}) : {}),
    ...homeworkFields(db, row),
    // Its assignment on the submission platform, null without one; absent without a platform (submission-platform).
    ...(assignment === undefined ? {} : { assignment }),
  };
}

/**
 * What a project's column carries of its handouts (`project-handout`), by
 * column id: how many it has and its state, for the sheet's dialog and its
 * delete confirmation.
 */
function projectFields(db, courseId) {
  return new Map(courseProjects(db, courseId).map((project) => [project.id, { handouts: project.handouts, projectState: project.state }]));
}

/**
 * What a homework's column carries of its handout (`homework-handout`): the
 * handout as its dialog, its delete confirmation and the MCP tools read it.
 * Nothing for a column of another kind.
 */
function homeworkFields(db, row) {
  return row.kind === "homework" ? { handout: getHomeworkHandout(db, row.id) } : {};
}

/**
 * The date that decides the semester of a column's results: its own, or for a
 * project's mark column its project's (design D5).
 */
function semesterDate(db, row) {
  if (row.project_id === null || row.project_id === undefined) return row.held_on;
  return db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(row.project_id).held_on;
}

/**
 * The columns of a course as the sheet shows them: grouped by category in the
 * config sheet's order, then by date, then by when they were added. Within
 * projects, each project's mark columns stand right before it (design D5).
 * Columns of a category the course does not use are left out (design D4).
 * The exams, which have no category, stand after the last one
 * (grade-mean-categories D12). With `semester`, only the columns dated in it;
 * a mark column goes by its project's date.
 */
export function courseColumns(db, courseId, semester = null) {
  const course = getCourse(db, courseId);
  const counts = new Map(
    db
      .prepare(
        `SELECT e.assessment_id AS id, COUNT(*) AS n FROM manual_entry e JOIN assessment a ON a.id = e.assessment_id
         WHERE a.course_id = ? GROUP BY e.assessment_id`
      )
      .all(courseId)
      .map((row) => [row.id, row.n])
  );
  const order = (column) => (column.category === null ? weightCategories.length : weightCategories.indexOf(column.category));
  const tests = testsByColumn(db, courseId);
  const covers = columnCovers(db, courseId);
  const rows = db.prepare("SELECT * FROM assessment WHERE course_id = ? ORDER BY held_on, created_at, id").all(courseId);
  const notes = columnNoteCounts(db, courseId, rows);
  for (const [id, n] of paperCounts(db, courseId)) counts.set(id, n);
  const projects = projectFields(db, courseId);
  // A homework's, project's or offline test's assignment on the submission platform, null without one;
  // no field at all without a platform (submission-platform).
  const assignmentOf = (row) => {
    if (row.kind !== "homework" && row.kind !== "project" && !tests.has(row.id)) return {};
    const assignment = assignmentView(db, row.id);
    return assignment === undefined ? {} : { assignment };
  };
  const manual = rows.map((row) => ({
    ...columnFromRow({ ...row, ...testFields(tests.get(row.id)), cover: covers.get(row.id) }, counts.get(row.id) ?? 0, notes.get(row.id) ?? 0),
    ...(projects.get(row.id) ?? {}),
    ...homeworkFields(db, row),
    ...assignmentOf(row),
  }));
  const projectDates = new Map(manual.filter((column) => column.kind === "project").map((column) => [column.id, column.date]));
  const sorted = [...onlineColumns(db, courseId), ...manual]
    .filter((column) => kindInUse(course, column.kind))
    .filter((column) => semester === null || semesterOf(projectDates.get(column.projectId) ?? column.date, course.year) === semester)
    .sort((a, b) => order(a) - order(b));
  const marks = sorted.filter((column) => column.kind === "projectmark");
  return sorted
    .filter((column) => column.kind !== "projectmark")
    .flatMap((column) => (column.kind === "project" ? [...marks.filter((mark) => mark.projectId === column.id), column] : [column]));
}

/**
 * How many notes each manual column of a course holds, by column id; a
 * project's count includes its mark columns', as its delete takes them too.
 */
function columnNoteCounts(db, courseId, rows) {
  if (!hasNotes(db)) return new Map();
  const counts = new Map(
    db
      .prepare(
        `SELECT n.assessment_id AS id, COUNT(*) AS n FROM result_note n JOIN assessment a ON a.id = n.assessment_id
         WHERE a.course_id = ? GROUP BY n.assessment_id`
      )
      .all(courseId)
      .map((row) => [row.id, row.n])
  );
  const totals = new Map(counts);
  for (const row of rows) {
    if (row.project_id !== null && row.project_id !== undefined && counts.has(row.id)) {
      totals.set(row.project_id, (totals.get(row.project_id) ?? 0) + counts.get(row.id));
    }
  }
  return totals;
}

/**
 * A mark column's project: `projectId` has to name a project of the same
 * course (design D2).
 */
function columnProject(db, courseId, projectId) {
  if (!Number.isInteger(projectId)) throw new InvalidInputError("exam.errors.gradebook.projectIdMissing");
  const project = db.prepare("SELECT * FROM assessment WHERE id = ?").get(projectId);
  if (!project || project.course_id !== courseId || project.kind !== "project") {
    throw new InvalidInputError("exam.errors.gradebook.noProject", { id: projectId });
  }
  return project.id;
}

/**
 * How many columns a course holds per category, hidden ones included: for the
 * config sheet's note on a category at 0 % (design, Risks). A project's mark
 * columns count with projects.
 */
export function columnCounts(db, courseId) {
  const counts = { onlineTests: onlineColumns(db, courseId).length };
  for (const { kind } of db.prepare("SELECT kind FROM assessment WHERE course_id = ?").all(courseId)) {
    // An exam belongs to no category, so no category's weight hides it.
    if (isExam(kind)) continue;
    const category = shownCategory(kind);
    counts[category] = (counts[category] ?? 0) + 1;
  }
  return counts;
}

/**
 * Adds a column to a course: a manual test, a short test, a presentation, a
 * project, a participation round or a homework, with a name, a date inside
 * the school year and, for a test, a short test or a homework, optionally a
 * maximum. Without a maximum its results are percent. A project's `+`/`-`
 * column (`projectmark`) names its project as `projectId`. Only a category
 * the course uses takes a new column (design D4). A test, short test or
 * homework starts not released (column-grade-release D5): `released_at` stays
 * NULL. An exam (`examKinds`) is added whatever the
 * course's weights, with a `mode` and the `categories` it covers: left out,
 * it counts with every category (grade-mean-categories D9, D10). Every kind but
 * a mark column takes `competences`, its own ticks (curriculum-competences D4).
 */
export function createColumn(db, courseId, input) {
  const course = getCourse(db, courseId);
  const { kind } = input ?? {};
  if (!entryKinds.includes(kind)) {
    throw new InvalidInputError("exam.errors.gradebook.columnKind", { kinds: entryKinds.join(", ") });
  }
  if (!kindInUse(course, kind)) throw new InvalidInputError("exam.errors.gradebook.categoryNotInUse", { category: shownCategory(kind) });
  const exam = isExam(kind);
  if (!exam) refuseReach(input);
  const mode = !exam ? null : input.mode === undefined || input.mode === null ? "counts" : examMode(input.mode);
  const cover = !exam ? null : input.categories === undefined || input.categories === null ? [...weightCategories] : examCategories(input.categories);
  const projectId = kind === "projectmark" ? columnProject(db, courseId, input.projectId) : null;
  if (kind !== "projectmark" && input.projectId !== undefined && input.projectId !== null) {
    throw new InvalidInputError("exam.errors.gradebook.projectIdNotMark");
  }
  // A homework sent with its hand-out day and without a date is due 7 days later, following it (homework-from-lesson-plan D5).
  const follows = kind === "homework" && input.dueFollows === true && hasDueFollows(db);
  const date = columnDate(input.date, course.year);
  const name = columnName(input.name, date);
  const maxPoints = columnMax(input.maxPoints, kind);
  const weight = input.weight === undefined || input.weight === null ? null : columnWeight(input.weight, kind);
  const ticks = columnTicks(db, course, kind, input.competences);
  // `project_id` only where there is one, so a database before 014 still takes a column;
  // `weight` only where one is given, so a database before 033 still does (column-weight D1).
  const id = inTransaction(db, () => {
    const { lastInsertRowid } = exam
      ? db
          .prepare("INSERT INTO assessment (course_id, kind, name, held_on, max_points, created_at, exam_mode) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .run(courseId, kind, name, date, maxPoints, now(), mode)
      : projectId === null
        ? db
            .prepare("INSERT INTO assessment (course_id, kind, name, held_on, max_points, created_at) VALUES (?, ?, ?, ?, ?, ?)")
            .run(courseId, kind, name, date, maxPoints, now())
        : db
            .prepare("INSERT INTO assessment (course_id, kind, name, held_on, max_points, created_at, project_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
            .run(courseId, kind, name, date, maxPoints, now(), projectId);
    if (weight !== null && weight !== 100) db.prepare("UPDATE assessment SET weight = ? WHERE id = ?").run(weight, lastInsertRowid);
    if (exam) writeColumnCover(db, lastInsertRowid, cover);
    if (ticks !== null && ticks.length > 0) writeColumnTicks(db, course, Number(lastInsertRowid), ticks);
    // A homework or project without a name follows its handout; until it has one it is named by its date (handout-named-bricks D1).
    if (handoutNamedKinds.includes(kind) && (input.name === undefined || emptyName(input.name)) && hasFlag(db)) {
      db.prepare("UPDATE assessment SET name_from_handout = 1 WHERE id = ?").run(lastInsertRowid);
    }
    if (follows) db.prepare("UPDATE assessment SET due_follows = 1 WHERE id = ?").run(lastInsertRowid);
    // A homework or project puts its due brick into the lesson log (lesson-log-tasks D2).
    reconcileCourseTasks(db, courseId);
    return Number(lastInsertRowid);
  });
  return getColumn(db, id);
}

/**
 * Creates the homework of a planned homework taken over into `lesson` of
 * `course` (homework-from-lesson-plan D4): a homework column without a
 * maximum, named by its handout `path`, visible from the lesson's date and
 * due on `dueDate`, following that day - or, with `dueEntryLineage`, the
 * lesson of that due element. Its hand-out brick is inserted at
 * `position` of the lesson, anchored on that day and remembered as taken over
 * (`lineage`); the due brick is placed by the usual rule. Inside the caller's
 * transaction. Answers `{ id, rowId, name, dueDate }`.
 */
function createPlannedHomework(db, course, lesson, { path, lineage, position, dueDate, dueEntryLineage = null }) {
  const { id } = createColumn(db, course.id, { kind: "homework", date: dueDate, name: "", dueFollows: true });
  // It follows its due element's lesson instead of its hand-out day (homework-due-element-and-matching D3, D5).
  if (dueEntryLineage !== null && hasDueEntry(db)) db.prepare("UPDATE assessment SET due_entry_id = ? WHERE id = ?").run(dueEntryLineage, id);
  // The visible-from day first, without a path, so that no brick is placed yet; then the brick, then the handout it anchors on.
  setHomeworkVisibleFrom(db, id, lesson.date);
  const rowId = Number(
    db
      .prepare("INSERT INTO plan_entry (course_id, date, period, position, task_id, task_role, task_anchor, forecast_entry_id) VALUES (?, ?, ?, ?, ?, 'handout', ?, ?)")
      .run(course.id, lesson.date, lesson.period, position, id, lesson.date, lineage).lastInsertRowid
  );
  setHomeworkHandout(db, id, path);
  const row = db.prepare("SELECT name, held_on FROM assessment WHERE id = ?").get(id);
  return { id, rowId, name: row.name, dueDate: row.held_on };
}
usePlannedHomeworkMaker(createPlannedHomework);

/**
 * A factor A:B as written through a column (offline-test-group-factor D4):
 * only for an offline test's column with two handouts, each part from 1 to 2
 * on the grid of 0.05 after rounding, and at most one of them above 1.
 */
function groupFactor(input, row) {
  if (!row.group_factor?.twoHandouts) throw new InvalidInputError("exam.errors.gradebook.noGroupFactor");
  const grid = (value) => (isNumber(value) ? Math.round(value * 20) / 20 : Number.NaN);
  const a = grid(input?.a);
  const b = grid(input?.b);
  const inRange = (value) => value >= 1 && value <= 2;
  if (!inRange(a) || !inRange(b) || (a > 1 && b > 1)) throw new InvalidInputError("exam.errors.gradebook.groupFactorRange");
  return { a, b };
}

/**
 * Renames, re-dates or changes the maximum of a column; what `input` leaves
 * out stays. A new maximum recomputes every result from its points in one
 * transaction, and is refused while a result has more points than it. A column
 * holding results keeps counting in points or in percent: switching between
 * the two would change what every typed result means. An offline test's
 * column with two handouts also takes the test's `groupFactor` `{ a, b }`.
 * Every column but a project's `+`/`-` one takes a `weight`, the computed
 * column of a test on paper included (column-weight D5). An exam also takes
 * its `mode` and the `categories` it covers; its results without their own
 * follow at once, and any other kind refuses both (grade-mean-categories D10).
 * `competences` replaces the column's own ticks as a whole, an empty list
 * clearing them; what it takes from the curriculum stays (curriculum-competences D4).
 */
export function updateColumn(db, id, input = {}) {
  const row = getColumnRow(db, id);
  const course = getCourse(db, row.course_id);
  const exam = isExam(row.kind);
  if (!exam) refuseReach(input);
  const mode = !exam || input.mode === undefined ? null : examMode(input.mode);
  const cover = !exam || input.categories === undefined ? null : examCategories(input.categories);
  const weight = input.weight === undefined ? null : columnWeight(input.weight, row.kind);
  const ticks = columnTicks(db, course, row.kind, input.competences);
  // A homework's empty date makes it follow its hand-out day again, a date given stops it (homework-from-lesson-plan D5).
  const dueFollows = row.kind !== "homework" || input.date === undefined || !hasDueFollows(db) ? null : emptyDate(input.date) ? 1 : 0;
  if (dueFollows === 1 && !hasHandoutPath(db, id)) throw new InvalidInputError("exam.errors.gradebook.dueNeedsHandout");
  const date = input.date === undefined || dueFollows === 1 ? row.held_on : columnDate(input.date, course.year);
  const name = input.name === undefined ? row.name : columnName(input.name, date);
  if (input.maxPoints !== undefined) requireTyped(row);
  const maxPoints = input.maxPoints === undefined ? row.max_points : columnMax(input.maxPoints, row.kind);
  const factor = input.groupFactor === undefined ? null : groupFactor(input.groupFactor, row);
  const results = resultCount(db, id);
  if (results > 0 && (maxPoints === null) !== (row.max_points === null)) {
    throw new InvalidInputError(row.max_points === null ? "exam.errors.gradebook.percentKeepsNoMax" : "exam.errors.gradebook.pointsKeepMax");
  }
  if (maxPoints !== null && maxPoints !== row.max_points) {
    const highest = db.prepare("SELECT MAX(points) AS p FROM manual_entry WHERE assessment_id = ?").get(id).p;
    if (highest !== null && highest > maxPoints) {
      throw new InvalidInputError("exam.errors.gradebook.resultAboveMax", { highest, max: maxPoints });
    }
  }
  // A homework's or project's empty name follows its handout again, a typed one stops it (handout-named-bricks D1).
  const follows = !handoutNamedKinds.includes(row.kind) || input.name === undefined || !hasFlag(db) ? null : emptyName(input.name) ? 1 : 0;
  // Another name given to an offline test's column is a typed one: the test's name stops following its handouts
  // (offline-test-named-by-handout D3). Following is switched back on in Rename on the test's page.
  const typedForTest = followingTestColumn(row) && input.name !== undefined && name !== row.name && hasFlag(db);
  inTransaction(db, () => {
    db.prepare("UPDATE assessment SET name = ?, held_on = ?, max_points = ? WHERE id = ?").run(name, date, maxPoints, id);
    if (mode !== null) db.prepare("UPDATE assessment SET exam_mode = ? WHERE id = ?").run(mode, id);
    if (cover !== null) writeColumnCover(db, id, cover);
    if (ticks !== null) writeColumnTicks(db, course, id, ticks);
    if (follows !== null) {
      db.prepare("UPDATE assessment SET name_from_handout = ? WHERE id = ?").run(follows, id);
      if (follows === 1) followHandout(db, id);
    }
    if (typedForTest) db.prepare("UPDATE assessment SET name_from_handout = 0 WHERE id = ?").run(id);
    // A homework's date moved to today or later opens the assignment the server closed (submission-close).
    windowOnRedate(db, id, row.held_on);
    if (weight !== null) db.prepare("UPDATE assessment SET weight = ? WHERE id = ?").run(weight, id);
    if (factor) db.prepare("UPDATE test SET group_factor_a = ?, group_factor_b = ? WHERE id = ?").run(factor.a, factor.b, row.test_id);
    if (maxPoints !== null && maxPoints !== row.max_points) {
      db.prepare("UPDATE manual_entry SET value = points / ?, updated_at = ? WHERE assessment_id = ?").run(maxPoints, now(), id);
    }
    if (dueFollows !== null) {
      // `due_entry_id` stays: an emptied date follows the due lesson again while its due element is laid out, else the hand-out day (homework-due-element-and-matching D3).
      db.prepare("UPDATE assessment SET due_follows = ? WHERE id = ?").run(dueFollows, id);
      if (dueFollows === 1) {
        followDueOfCourse(db, row.course_id);
        followDue(db, id);
      }
    }
    if (date !== row.held_on) reconcileCourseTasks(db, row.course_id);
  });
  return getColumn(db, id);
}

/** Whether homework `id` has a handout file, which a following due date needs. */
function hasHandoutPath(db, id) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'homework_handout'").get() !== undefined &&
    db.prepare("SELECT 1 FROM homework_handout WHERE assessment_id = ? AND path IS NOT NULL").get(id) !== undefined;
}

/**
 * Sets an online test's weight within the online-test category (column-weight
 * D5b): the only setting of its column the gradebook changes, since its name,
 * date and results follow the test. An offline test's weight is its column's,
 * set through `updateColumn`; a closed year changes nothing. Answers the
 * test's column, or just its id and weight while it has no sitting yet.
 */
export function setOnlineWeight(db, testId, weight) {
  const test = db.prepare("SELECT id, course_id, kind FROM test WHERE id = ?").get(testId);
  if (!test) throw new NotFoundError("exam.errors.tests.noTest");
  if (test.kind === "offline") throw new ConflictError("exam.errors.gradebook.weightOfflineTest");
  const value = columnWeight(weight, "online");
  if (getCourse(db, test.course_id).year.closed) throw new ConflictError("exam.errors.years.closed");
  db.prepare("UPDATE test SET weight = ? WHERE id = ?").run(value, test.id);
  return onlineColumns(db, test.course_id).find((column) => column.testId === test.id) ?? { id: `test-${test.id}`, testId: test.id, weight: value };
}

/**
 * What deleting a column would remove: its results and notes, a project's
 * counting those of its mark columns too.
 */
function deleteCounts(db, row) {
  const ids = row.kind === "project" ? "SELECT id FROM assessment WHERE id = ? OR project_id = ?" : "SELECT ?";
  const args = row.kind === "project" ? [row.id, row.id] : [row.id];
  const results = db.prepare(`SELECT COUNT(*) AS n FROM manual_entry WHERE assessment_id IN (${ids})`).get(...args).n;
  const notes = hasNotes(db) ? db.prepare(`SELECT COUNT(*) AS n FROM result_note WHERE assessment_id IN (${ids})`).get(...args).n : 0;
  return { results, notes };
}

/**
 * Releases a column's results and notes to its students, or takes the release
 * back (`gradebook-sheet`, column-grade-release design D3). Always the whole
 * column: every student, every result entered later. Releasing again keeps
 * the first time; taking back an unreleased column does nothing. Changes no
 * result. Refused for a kind without a release and in a closed school year.
 * Answers the column as the sheet reads it.
 */
export function setColumnRelease(db, columnId, released) {
  const row = getColumnRow(db, columnId);
  if (!releaseKinds.includes(row.kind)) throw new ConflictError("exam.errors.gradebook.releaseKind", { kinds: releaseKinds.join(", ") });
  if (getCourse(db, row.course_id).year.closed) throw new ConflictError("exam.errors.years.closed");
  if (released) db.prepare("UPDATE assessment SET released_at = ? WHERE id = ? AND released_at IS NULL").run(now(), columnId);
  else db.prepare("UPDATE assessment SET released_at = NULL WHERE id = ? AND released_at IS NOT NULL").run(columnId);
  return getColumn(db, columnId);
}

/**
 * Deletes a column and every result and note in it. A project goes with its
 * mark columns and their results and notes (design D5); `columns` counts the
 * mark columns. With `expected` (`{ results, notes }`, mcp-column-tools D2)
 * the delete happens only if the column holds exactly that many, checked in
 * the same transaction; otherwise a conflict names the actual counts. What an
 * exam column and its results cover goes with them, by the cascade of 061.
 */
export function deleteColumn(db, id, expected = null) {
  const row = getColumnRow(db, id);
  // An offline test's column goes with its test, not on its own.
  if (row.test_id !== null) throw new ConflictError("exam.errors.gradebook.columnOfTest");
  // A running project is ended first (`project-handout`); its handouts, groups, values and run go by cascade.
  if (row.kind === "project" && projectRunning(db, id)) throw new ConflictError("exam.errors.projects.deleteRunning", { name: row.name });
  return inTransaction(db, () => {
    if (expected) {
      const actual = deleteCounts(db, row);
      if (actual.results !== expected.results || actual.notes !== expected.notes) {
        throw new ConflictError("exam.errors.gradebook.deleteCountChanged", actual);
      }
    }
    let results = 0;
    let notes = 0;
    let columns = 0;
    if (row.kind === "project") {
      const marks = "SELECT id FROM assessment WHERE project_id = ?";
      results += db.prepare(`DELETE FROM manual_entry WHERE assessment_id IN (${marks})`).run(id).changes;
      if (hasNotes(db)) notes += db.prepare(`DELETE FROM result_note WHERE assessment_id IN (${marks})`).run(id).changes;
      columns = db.prepare("DELETE FROM assessment WHERE project_id = ?").run(id).changes;
    }
    results += db.prepare("DELETE FROM manual_entry WHERE assessment_id = ?").run(id).changes;
    if (hasNotes(db)) notes += db.prepare("DELETE FROM result_note WHERE assessment_id = ?").run(id).changes;
    db.prepare("DELETE FROM assessment WHERE id = ?").run(id);
    reconcileCourseTasks(db, row.course_id);
    return { deleted: id, courseId: row.course_id, results, notes, columns };
  });
}

// ------------------------------------------------------------ the results

/**
 * A result as typed into a column's field, turned into what is stored: `mark`
 * (`+` or `-`) for a project's mark, `grade` (1 to 5) for participation, a
 * presentation or a project, `points` (0 to the maximum) for a column with a
 * maximum, `percent` (0 to 100) for one without. Participation also takes the
 * shortcuts `+`, `o` and `-` as `mark`, which become the grades 1, 3 and 5. A
 * grade's `value` is the grade curve at it now (`gradeFraction`); it is
 * recomputed on every read (design D3, grade-mean-categories D4).
 */
function normalizeResult(input, column, scale) {
  if (column.kind === "projectmark") {
    const mark = typeof input?.mark === "string" ? input.mark.trim().replace("−", "-") : null;
    if (mark !== "+" && mark !== "-") throw new InvalidInputError("exam.errors.gradebook.projectMark");
    return { value: mark === "+" ? 1 : 0, points: null, grade: null };
  }
  if (gradeKinds.includes(column.kind)) {
    const participation = column.kind === "plusminus";
    const grade = participation ? participationGrade(input) : input?.grade;
    if (!Number.isInteger(grade) || grade < 1 || grade > 5) {
      throw new InvalidInputError(participation ? "exam.errors.gradebook.participationGrade" : "exam.errors.gradebook.gradeRange");
    }
    return { value: gradeFraction(grade, scale), points: null, grade };
  }
  if (column.max_points !== null) {
    const points = input?.points;
    if (!isNumber(points) || points < 0 || points > column.max_points) {
      throw new InvalidInputError("exam.errors.gradebook.pointsRange", { max: column.max_points });
    }
    return { value: points / column.max_points, points, grade: null };
  }
  const percent = input?.percent;
  if (!isNumber(percent) || percent < 0 || percent > 100) {
    throw new InvalidInputError("exam.errors.gradebook.percentRange");
  }
  return { value: percent / 100, points: null, grade: null };
}

/**
 * Sets one student's result in one column, replacing the one there was: a
 * student has at most one result per column. Answers the student's row of the
 * sheet for the column's semester, recomputed.
 *
 * A result in an exam column can carry a reach of its own beside its grade
 * (grade-mean-categories D10, D13): `mode` and `categories` give it one, a
 * field left out taking what applies to the student now, and
 * `followColumn: true` takes it away again. A new grade alone leaves the
 * reach as it is. `competences` gives the result competences of its own in
 * place of the column's, an empty list none at all, and `followColumn` takes
 * them away too (curriculum-competences D4). Any other column refuses the four.
 */
export function setResult(db, columnId, username, input) {
  const column = getColumnRow(db, columnId);
  requireTyped(column);
  const course = getCourse(db, column.course_id);
  const student = requireRosterEntry(db, course, username);
  const { value, points, grade } = normalizeResult(input, column, readScale(db, course.id));
  const reach = reachInput(input, column);
  const ticks = resultTicksInput(db, course, column, input);
  const stamp = now();
  inTransaction(db, () => {
    // `grade` only for a grade result, so a database before 014 still takes the others.
    if (grade === null && !db.prepare("SELECT 1 FROM pragma_table_info('manual_entry') WHERE name = 'grade'").get()) {
      db.prepare(
        `INSERT INTO manual_entry (assessment_id, username, value, points, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (assessment_id, username) DO UPDATE SET value = excluded.value, points = excluded.points, updated_at = excluded.updated_at`
      ).run(columnId, student.username, value, points, stamp, stamp);
    } else {
      db.prepare(
        `INSERT INTO manual_entry (assessment_id, username, value, points, grade, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (assessment_id, username) DO UPDATE SET
           value = excluded.value, points = excluded.points, grade = excluded.grade, updated_at = excluded.updated_at`
      ).run(columnId, student.username, value, points, grade, stamp, stamp);
    }
    writeReach(db, column, student.username, reach);
    if (ticks !== undefined) {
      writeResultTicks(db, course, db.prepare("SELECT id FROM manual_entry WHERE assessment_id = ? AND username = ?").get(columnId, student.username).id, ticks);
    }
  });
  return sheetRow(db, course, student.username, semesterOf(semesterDate(db, column), course.year));
}

/**
 * Removes one student's result in one column, if there is one - with an
 * exam's result, what it covered on its own (the cascade of 061). Answers the
 * row as `setResult` does.
 */
export function deleteResult(db, columnId, username) {
  const column = getColumnRow(db, columnId);
  requireTyped(column);
  const course = getCourse(db, column.course_id);
  const student = requireRosterEntry(db, course, username);
  db.prepare("DELETE FROM manual_entry WHERE assessment_id = ? AND username = ?").run(columnId, student.username);
  return sheetRow(db, course, student.username, semesterOf(semesterDate(db, column), course.year));
}

// ------------------------------------------------------- a batch of results

/** The most entries one batch of results takes (mcp-write-tools D6). */
export const resultBatchLimit = 200;

/** The fields an entry of a batch gives its result in, exactly one of them. */
const resultFields = Object.freeze(["points", "percent", "grade", "mark"]);

/** Marks a checked batch's transaction for rollback: the plan without the effect. */
class DryRun extends Error {
  constructor(plan) {
    super("dry run");
    this.plan = plan;
  }
}

/**
 * One student's result in a manual column as a plan shows it, or null:
 * points or percent, the grade on `scale`, and a project's `+`/`-` mark. A
 * typed grade's percent is the grade curve at it on the scale as it is now,
 * like everywhere else. An exam's result with a reach of its own also shows
 * its `mode` and `categories`, and one with competences of its own its
 * `competences`.
 */
function plannedResult(db, row, username, scale) {
  const entry = db.prepare("SELECT id, value, points, grade FROM manual_entry WHERE assessment_id = ? AND username = ?").get(row.id, username);
  if (!entry) return null;
  if (row.kind === "projectmark") return { mark: entry.value >= 1 ? "+" : "-" };
  const typed = entry.grade ?? null;
  const value = typed === null ? entry.value : gradeFraction(typed, scale);
  const percent = Math.round(value * 1000) / 10;
  const reach = isExam(row.kind) ? resultReach(db, row, username) : null;
  return {
    ...(entry.points !== null ? { points: entry.points } : {}),
    percent,
    grade: typed ?? gradeFor(value, scale),
    ...(reach?.own ? { mode: reach.mode, categories: reach.categories } : {}),
    ...(isExam(row.kind) ? ownCompetences(resultTicks(db, getCourse(db, row.course_id)).get(entry.id)) : {}),
  };
}

/** A result's own competences as a field, or nothing where it follows its column. */
const ownCompetences = (ids) => (ids === undefined || ids === null ? {} : { competences: ids });

/** How a note changed: `new`, `changed`, `deleted` or `unchanged`. */
function noteChange(before, after) {
  if (before === after) return "unchanged";
  if (before === null) return "new";
  if (after === null) return "deleted";
  return "changed";
}

/**
 * Checks one entry of a batch the way the sheet checks a field, collecting a
 * problem at `results[i].<field>` for each thing wrong instead of refusing
 * at the first. Answers what the write needs: the student's username, the
 * result's input (`null` deletes it) and the note's text (`undefined` leaves
 * it as it is, empty text deletes it).
 */
function checkedEntry(db, row, course, scale, entry, index, problems, taken) {
  const at = (field) => `results[${index}].${field}`;
  const refused = (field, error) => {
    if (!(error instanceof InvalidInputError) && !(error instanceof NotFoundError)) throw error;
    problems.push(problemAt(at(field), error.key ?? "exam.errors.failed", error.params ?? {}));
  };
  const item = entry !== null && typeof entry === "object" && !Array.isArray(entry) ? entry : {};
  let username = null;
  try {
    username = requireRosterEntry(db, course, item.username).username;
    if (taken.has(username)) {
      problems.push(problemAt(at("username"), "exam.errors.gradebook.batchTwice", { username }));
    }
    taken.add(username);
  } catch (error) {
    refused("username", error);
  }
  const given = resultFields.filter((field) => item[field] !== undefined);
  let input;
  if (given.length !== 1) {
    problems.push(problemAt(at(given[1] ?? "points"), "exam.errors.gradebook.batchOneResult"));
  } else if (item[given[0]] === null) {
    input = null;
  } else {
    input = { [given[0]]: item[given[0]] };
    try {
      normalizeResult(input, row, scale);
    } catch (error) {
      refused(given[0], error);
    }
  }
  // An exam result's own reach, checked like the sheet checks it; refused for any other column (D10).
  const reach = Object.fromEntries(["mode", "categories", "followColumn"].filter((field) => item[field] !== undefined).map((field) => [field, item[field]]));
  const own = item.competences === undefined ? {} : { competences: item.competences };
  try {
    reachInput({ ...reach, ...own }, row);
    if (input) Object.assign(input, reach);
  } catch (error) {
    refused(error.field ?? "categories", error);
  }
  try {
    resultTicksInput(db, course, row, { ...reach, ...own });
    if (input) Object.assign(input, own);
  } catch (error) {
    refused("competences", error);
  }
  const note = item.note;
  if (note !== undefined && note !== null && typeof note !== "string") {
    problems.push(problemAt(at("note"), "exam.errors.gradebook.noteText"));
  } else if (typeof note === "string" && [...note.replace(/\r\n?/g, "\n")].length > noteMaxLength) {
    problems.push(problemAt(at("note"), "exam.errors.gradebook.noteTooLong", { max: noteMaxLength }));
  }
  return { username, input, note: note === null ? "" : note };
}

/**
 * Enters a batch of results and notes into the manual column `columnId`, all
 * or nothing (mcp-write-tools D6, D7): each entry names a student of the
 * course's roster and exactly one of `points`, `percent`, `grade` or `mark` -
 * `null` deletes the result - and optionally a `note`, empty text deleting
 * it. An entry of an exam column can also carry that student's own `mode`
 * and `categories` and own `competences`, or `followColumn: true` for the way
 * back to the column's (grade-mean-categories D10). Every entry is checked first; any problem refuses the whole batch with
 * one `results[i].field` problem each, and nothing is written. Otherwise the
 * entries are written through the sheet's own `setResult`, `deleteResult`,
 * `setNote` and `deleteNote` in one transaction, and the plan is built from
 * what they wrote: per entry the student, the result before and after with
 * its grade on the course's scale, and whether the note is new, changed,
 * deleted or unchanged. With `dryRun` the transaction is rolled back, so a
 * check and the write cannot disagree. Students not in the batch stay as they
 * are; `notInBatch` names those of the roster now.
 */
export function applyResults(db, columnId, entries, { dryRun = false } = {}) {
  const row = getColumnRow(db, columnId);
  requireTyped(row);
  const course = getCourse(db, row.course_id);
  if (!Array.isArray(entries) || entries.length === 0) throw new InvalidInputError("exam.errors.gradebook.batchEmpty");
  if (entries.length > resultBatchLimit) throw new InvalidInputError("exam.errors.gradebook.batchTooLarge", { max: resultBatchLimit });
  const scale = readScale(db, course.id);
  const problems = [];
  const taken = new Set();
  const checked = entries.map((entry, index) => checkedEntry(db, row, course, scale, entry, index, problems, taken));
  if (problems.length > 0) {
    const error = new InvalidInputError("exam.errors.gradebook.batchRefused", { count: problems.length });
    error.problems = problems;
    throw error;
  }
  const column = String(row.id);
  const noteCell = { assessmentId: row.id, testId: null };
  const write = () =>
    checked.map(({ username, input, note }) => {
      const before = { result: plannedResult(db, row, username, scale), note: readNote(db, noteCell, username) };
      if (input === null) deleteResult(db, row.id, username);
      else setResult(db, row.id, username, input);
      if (note !== undefined) setNote(db, course.id, column, username, note);
      const after = { result: plannedResult(db, row, username, scale), note: readNote(db, noteCell, username) };
      return { username, before: before.result, after: after.result, note: noteChange(before.note, after.note) };
    });
  let plan;
  try {
    plan = inTransaction(db, () => {
      const written = write();
      if (dryRun) throw new DryRun(written);
      return written;
    });
  } catch (error) {
    if (!(error instanceof DryRun)) throw error;
    plan = error.plan;
  }
  const inBatch = new Set(checked.map((entry) => entry.username));
  const notInBatch = rosterOf(db, course.classId)
    .filter((entry) => !entry.leftAt && !inBatch.has(entry.username))
    .map((entry) => entry.username);
  return { column: getColumn(db, row.id), scale, plan, notInBatch, written: !dryRun };
}

// ---------------------------------------------------------------- the notes

/** The longest note, in characters (`gradebook-sheet`). */
const noteMaxLength = 4000;

/**
 * A cell's column from the sheet's column id: a number for a manual column of
 * the course, `test-<id>` for one of its online tests (gradebook-result-notes
 * design D2). Answers which key of `result_note` it is stored under.
 */
function noteColumn(db, courseId, columnKey) {
  const key = String(columnKey ?? "");
  const online = /^test-([1-9]\d{0,9})$/.exec(key);
  if (online) {
    const test = db.prepare("SELECT * FROM test WHERE id = ?").get(Number(online[1]));
    if (!test || test.course_id !== courseId || test.kind === "offline") throw new NotFoundError("exam.errors.gradebook.noColumn", { id: key });
    return { assessmentId: null, testId: test.id };
  }
  const id = /^[1-9]\d{0,9}$/.test(key) ? Number(key) : null;
  const column = id === null ? null : db.prepare("SELECT * FROM assessment WHERE id = ?").get(id);
  if (!column || column.course_id !== courseId) throw new NotFoundError("exam.errors.gradebook.noColumn", { id: key });
  return { assessmentId: column.id, testId: null };
}

/** The note of one cell, or null. */
function readNote(db, cell, username) {
  const row =
    cell.testId === null
      ? db.prepare("SELECT text FROM result_note WHERE assessment_id = ? AND username = ?").get(cell.assessmentId, username)
      : db.prepare("SELECT text FROM result_note WHERE test_id = ? AND username = ?").get(cell.testId, username);
  return row?.text ?? null;
}

/**
 * Sets the note of one student's cell, replacing the one there was. The text
 * is stored as typed, line endings as `\n`; one that is empty or white space
 * only removes the note, so the sheet can always send what its field holds.
 * Answers `{ note }`, null once removed: a note moves no proposal, so there is
 * no row to recompute (design D2).
 */
export function setNote(db, courseId, columnKey, username, text) {
  const course = getCourse(db, courseId);
  const cell = noteColumn(db, course.id, columnKey);
  const student = requireRosterEntry(db, course, username);
  if (text !== null && text !== undefined && typeof text !== "string") throw new InvalidInputError("exam.errors.gradebook.noteText");
  const normalized = (text ?? "").replace(/\r\n?/g, "\n");
  if (!normalized.trim()) return deleteNote(db, courseId, columnKey, username);
  if ([...normalized].length > noteMaxLength) throw new InvalidInputError("exam.errors.gradebook.noteTooLong", { max: noteMaxLength });
  const stamp = now();
  if (cell.testId === null) {
    db.prepare(
      `INSERT INTO result_note (assessment_id, username, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (assessment_id, username) WHERE assessment_id IS NOT NULL DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`
    ).run(cell.assessmentId, student.username, normalized, stamp, stamp);
  } else {
    db.prepare(
      `INSERT INTO result_note (test_id, username, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (test_id, username) WHERE test_id IS NOT NULL DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`
    ).run(cell.testId, student.username, normalized, stamp, stamp);
  }
  return { note: readNote(db, cell, student.username) };
}

/** Removes the note of one student's cell, if there is one. Answers `{ note: null }`. */
export function deleteNote(db, courseId, columnKey, username) {
  const course = getCourse(db, courseId);
  const cell = noteColumn(db, course.id, columnKey);
  const student = requireRosterEntry(db, course, username);
  if (cell.testId === null) {
    db.prepare("DELETE FROM result_note WHERE assessment_id = ? AND username = ?").run(cell.assessmentId, student.username);
  } else {
    db.prepare("DELETE FROM result_note WHERE test_id = ? AND username = ?").run(cell.testId, student.username);
  }
  return { note: null };
}

/**
 * The notes of a course in its columns in use, for one student or for all:
 * `[{ column, username, text, semesterDate, projectName }]`, where `column` is
 * the column as `courseColumns` answers it, `semesterDate` the date deciding
 * its semester and `projectName` a mark column's project's name. A note of a category the course does
 * not use is left out with its column (design D3).
 */
export function courseNotes(db, course, username = null) {
  if (!hasNotes(db)) return [];
  const columns = courseColumns(db, course.id);
  const byKey = new Map(columns.map((column) => [String(column.id), column]));
  const projects = new Map(columns.filter((column) => column.kind === "project").map((column) => [column.id, column]));
  const select = `SELECT n.assessment_id, n.test_id, n.username, n.text FROM result_note n
    LEFT JOIN assessment a ON a.id = n.assessment_id LEFT JOIN test t ON t.id = n.test_id
    WHERE (a.course_id = ? OR t.course_id = ?)`;
  const rows =
    username === null
      ? db.prepare(`${select} ORDER BY n.id`).all(course.id, course.id)
      : db.prepare(`${select} AND n.username = ? ORDER BY n.id`).all(course.id, course.id, username);
  return rows.flatMap((row) => {
    const column = byKey.get(row.test_id === null ? String(row.assessment_id) : `test-${row.test_id}`);
    if (!column) return [];
    const project = projects.get(column.projectId) ?? null;
    return [{ column, username: row.username, text: row.text, semesterDate: project?.date ?? column.date, projectName: project?.name ?? null }];
  });
}

/**
 * Entries with the notes of their cells: each entry gains `note` (null where
 * there is none), and a note without an entry becomes an item of its own with
 * no result, in its column's kind, category, name and date (design D3).
 * Applied only after the proposals are computed, so a note moves no grade.
 */
function withNotes(entries, notes) {
  const byColumn = new Map(notes.map((note) => [String(note.column.id), note]));
  const noted = entries.map((entry) => ({ ...entry, note: byColumn.get(String(entry.columnId))?.text ?? null }));
  const taken = new Set(entries.map((entry) => String(entry.columnId)));
  const extra = notes
    .filter((note) => !taken.has(String(note.column.id)))
    .map(({ column, username, text, semesterDate, projectName }) => ({
      id: `note-${column.id}`,
      columnId: column.id,
      username,
      kind: column.kind,
      category: entryCategory[column.kind] ?? null,
      value: null,
      points: null,
      maxPoints: column.maxPoints,
      grade: null,
      date: column.date,
      semesterDate,
      projectId: column.projectId ?? null,
      projectName,
      name: column.name,
      note: text,
    }));
  if (extra.length === 0) return noted;
  return [...noted, ...extra].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * A manual result as an entry. A grade result's fraction is the grade curve
 * at its grade on the scale as it is now - 100 % for a 1, the middle of its
 * band for every other grade - and its grade the one typed, also carried as
 * `typed`, since `grade` is filled for results in points too
 * (grade-mean-categories D3, D4). A project's mark has no category, so it
 * counts nowhere; `semesterDate` is its project's date, which decides where
 * it shows. An exam's entry has no category either: it reaches the ones it
 * covers through `exam`, set by `courseEntries` (D11).
 */
function entryFromRow(row, scale) {
  const typed = row.grade ?? null;
  const mark = row.kind === "projectmark";
  return {
    id: row.id,
    columnId: row.assessment_id,
    username: row.username,
    kind: row.kind,
    category: entryCategory[row.kind] ?? null,
    value: typed === null ? row.value : gradeFraction(typed, scale),
    points: row.points,
    maxPoints: row.max_points,
    // A project's mark is + or -, not a grade.
    grade: mark ? null : (typed ?? gradeFor(row.value, scale)),
    // The grade as typed, for a result that is a grade; null for points, percent and a mark.
    typed,
    date: row.held_on,
    semesterDate: row.project_held_on ?? row.held_on,
    projectId: row.project_id ?? null,
    // A mark's project by name, for a project without an end grade yet (design D6).
    projectName: row.project_name ?? null,
    name: row.name,
  };
}

/** Whether the schema has the versions of a written test's question (schema 40); only the current ones make the column's total. */
function hasVersions(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('test_question') WHERE name = 'superseded'").get() !== undefined;
}

/** Whether the schema has the weights of a test's questions (schema 24). */
function hasWeights(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('test_question') WHERE name = 'weight'").get() !== undefined;
}

/**
 * The online tests of a course that have a sitting, as columns of the
 * category `onlineTests` (exam-online-tests design D3): named by the test,
 * dated by its first sitting's start in Vienna - which decides the semester,
 * also for a later make-up - and out of its total weight (pool-quickie D1). Their
 * results are the attempts', so the sheet shows them and never edits them.
 */
function onlineColumns(db, courseId) {
  return db
    .prepare(
      `SELECT t.*, MIN(s.opens_at) AS first_opens_at,
         (SELECT ${hasWeights(db) ? "COALESCE(SUM(q.weight), 0)" : "COUNT(*)"} FROM test_question q WHERE q.test_id = t.id${hasVersions(db) ? " AND q.superseded = 0" : ""}) AS questions,
         (SELECT COUNT(*) FROM attempt a WHERE a.test_id = t.id AND a.submitted_at IS NOT NULL) AS results
       FROM test t JOIN sitting s ON s.test_id = t.id
       WHERE t.course_id = ?
       GROUP BY t.id
       ORDER BY MIN(s.opens_at), t.created_at, t.id`
    )
    .all(courseId)
    // An offline test is a manual column of its own (`offline-test`). Read
    // from the whole row, so a database before that migration still answers.
    .filter((row) => row.kind !== "offline")
    .map((row) => ({
      id: `test-${row.id}`,
      testId: row.id,
      courseId,
      kind: "online",
      category: "onlineTests",
      name: row.name,
      date: viennaDate(row.first_opens_at),
      maxPoints: row.questions,
      // An online test's weight lives on its test row (column-weight D1).
      weight: row.weight ?? 100,
      results: row.results,
      readOnly: true,
    }));
}

/**
 * The submitted attempts of a course's online tests as entries - one
 * student's, or everyone's. Each names its attempt and whether its student
 * may review it now, by the rule of `reviewOpen` (exam-attempt-review D4).
 */
function onlineEntries(db, courseId, scale, username = null) {
  const columns = new Map(onlineColumns(db, courseId).map((column) => [column.testId, column]));
  const select = `SELECT a.id, a.test_id, a.username, a.score, a.question_count, ${reviewOpenCondition("a")} AS review_open
    FROM attempt a JOIN test t ON t.id = a.test_id
    WHERE t.course_id = ? AND a.submitted_at IS NOT NULL`;
  const at = now();
  const rows =
    username === null
      ? db.prepare(`${select} ORDER BY a.id`).all(at, courseId)
      : db.prepare(`${select} AND a.username = ? ORDER BY a.id`).all(at, courseId, username);
  return rows.map((row) => {
    const column = columns.get(row.test_id);
    const value = row.question_count === 0 ? 0 : row.score / row.question_count;
    return {
      id: `attempt-${row.id}`,
      columnId: column.id,
      username: row.username,
      kind: "online",
      category: "onlineTests",
      value,
      points: row.score,
      maxPoints: row.question_count,
      grade: gradeFor(value, scale),
      date: column.date,
      semesterDate: column.date,
      projectId: null,
      projectName: null,
      name: column.name,
      weight: column.weight,
      attemptId: row.id,
      reviewOpen: row.review_open === 1,
    };
  });
}

/**
 * What applies a course's factors A:B to its entries (offline-test-group-
 * factor D2): an entry of an offline test's column with two handouts gets the
 * group that counts for its student (D3) and that group's `factor`; where the
 * factor is above 1 the stored fraction moves to `enteredValue` and `value`
 * becomes it times the factor, capped at 1, with the grade derived from it.
 * Nothing is written: the stored result stays as typed. Every other entry
 * passes unchanged.
 */
function groupRaise(db, courseId, scale) {
  const factors = new Map(
    [...testsByColumn(db, courseId)].map(([columnId, test]) => [columnId, { testId: test.id, ...factorOf(test) }]).filter(([, factor]) => factor.twoHandouts)
  );
  if (factors.size === 0) return (entry) => entry;
  const groups = countingGroups(db, courseId);
  return (entry) => {
    const factor = factors.get(entry.columnId);
    if (!factor) return entry;
    const group = groups.get(`${factor.testId}/${entry.username}`) ?? "A";
    const times = group === "A" ? factor.a : factor.b;
    if (times <= 1 || entry.value === null) return { ...entry, group, factor: 1 };
    const value = Math.min(1, entry.value * times);
    return { ...entry, group, factor: times, enteredValue: entry.value, value, grade: gradeFor(value, scale) };
  };
}

/**
 * Every result of a course shown in its categories in use, for one student or
 * for all, oldest first, each with its column's kind, name, date and maximum:
 * the manual columns' results and the submitted attempts of the course's
 * online tests, under the category `onlineTests`. A category the course does
 * not use is left out with its results (design D4); it would weigh nothing in
 * a proposal anyway. An exam's result has no category and is always part of
 * the answer, with what it covers as `exam`.
 */
function courseEntries(db, course, scale, username = null) {
  // Whole rows, so a database before 014 (no `grade`, no `project_id`) still answers.
  const columns = new Map(db.prepare("SELECT * FROM assessment WHERE course_id = ?").all(course.id).map((row) => [row.id, row]));
  const select = `SELECT e.*, a.kind, a.name, a.held_on, a.max_points
    FROM manual_entry e JOIN assessment a ON a.id = e.assessment_id WHERE a.course_id = ?`;
  const rows =
    username === null
      ? db.prepare(`${select} ORDER BY a.held_on, a.created_at, a.id`).all(course.id)
      : db.prepare(`${select} AND e.username = ? ORDER BY a.held_on, a.created_at, a.id`).all(course.id, username);
  const raise = groupRaise(db, course.id, scale);
  // What each exam's result covers: its own mode and list where it has them, else its column's, so that
  // `grading.js` sees one reach per entry (grade-mean-categories D11).
  const covers = columnCovers(db, course.id);
  const ownCovers = resultCovers(db, course.id);
  // The competences of a result of its own, in place of its column's (curriculum-competences D4).
  const ownTicks = resultTicks(db, course);
  const reachOf = (row, column) => {
    if (!isExam(column.kind)) return {};
    const own = (row.exam_mode ?? null) !== null;
    return { exam: { mode: own ? row.exam_mode : column.exam_mode, covers: (own ? ownCovers.get(row.id) : covers.get(column.id)) ?? [], own, competences: ownTicks.get(row.id) ?? null } };
  };
  // A test on paper's column takes no typed result: its entries are computed from its grades (pool-quickie D5).
  const paper = paperResults(db, course.id, scale);
  const computed = new Set([...paper.values()].map(({ test }) => test.assessment_id));
  const manual = rows
    .filter((row) => !computed.has(row.assessment_id))
    .map((row) => {
      const column = columns.get(row.assessment_id);
      const projectId = column.project_id ?? null;
      const project = columns.get(projectId);
      const entry = entryFromRow({ ...row, project_id: projectId, project_held_on: project?.held_on, project_name: project?.name }, scale);
      // The column's weight, read from the whole row so a database before 033 counts 100 (column-weight D3).
      return raise({ ...entry, weight: column.weight ?? 100, ...reachOf(row, column) });
    });
  for (const { test, rows: results } of paper.values()) {
    const column = columns.get(test.assessment_id);
    if (!column) continue;
    for (const [student, result] of results) {
      if (result.value === null || (username !== null && student !== username)) continue;
      manual.push(raise(paperEntry(test, column, student, result.value, scale)));
    }
  }
  const online = onlineEntries(db, course.id, scale, username);
  // A stable sort: entries of one date keep the order they had.
  const all = online.length === 0 && paper.size === 0 ? manual : [...online, ...manual].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return all.filter((entry) => kindInUse(course, entry.kind));
}

/**
 * The entries of one column of a course - everyone's, or one student's - by
 * username, exactly as the sheet counts them (`courseEntries`: the factor A:B
 * applied, a test on paper's result only once complete, the grade on
 * `scale`). The attendance page of an offline sitting reads its participants'
 * grades here (offline-live-view-grade D1), so it never disagrees with the sheet.
 */
export function columnEntries(db, courseId, columnId, scale, username = null) {
  const course = getCourse(db, courseId);
  const entries = courseEntries(db, course, scale, username).filter((entry) => entry.columnId === columnId);
  return new Map(entries.map((entry) => [entry.username, entry]));
}

/**
 * A computed result of a test on paper as an entry, like a typed percentage:
 * its fraction, no points, and the grade the scale gives it. The factor A:B
 * is applied by `groupRaise` after.
 */
function paperEntry(test, column, username, value, scale) {
  return {
    id: `paper-${test.id}-${username}`,
    columnId: column.id,
    username,
    kind: column.kind,
    category: entryCategory[column.kind] ?? null,
    value,
    points: null,
    maxPoints: null,
    grade: gradeFor(value, scale),
    date: column.held_on,
    semesterDate: column.held_on,
    projectId: null,
    projectName: null,
    name: column.name,
    weight: column.weight ?? 100,
    computed: true,
  };
}

// ------------------------------------------- overrides, private notes, feedback

function normalizeSemester(semester) {
  if (!semesters.includes(semester)) {
    throw new InvalidInputError("exam.errors.gradebook.semester", { semesters: semesters.join(" or ") });
  }
  return semester;
}

/**
 * The overrides and semester texts of a course, as
 * `Map("username/semester" → { override, privateNote, feedback })`. The
 * private note is for teachers only: no answer to a student may carry it.
 */
function courseGrades(db, courseId) {
  const grades = new Map();
  for (const row of db.prepare("SELECT * FROM semester_grade WHERE course_id = ?").all(courseId)) {
    grades.set(`${row.username}/${row.semester}`, {
      override: row.override,
      privateNote: row.private_note,
      feedback: row.feedback,
    });
  }
  return grades;
}

/** The fields a semester grade was written with before the private note and the feedback. */
const retiredSemesterFields = ["comment", "commentVisible"];

/** The reasons each semester text is refused with. */
const semesterTextReasons = {
  privateNote: { text: "exam.errors.gradebook.privateNoteText", length: "exam.errors.gradebook.privateNoteLength" },
  feedback: { text: "exam.errors.gradebook.feedbackText", length: "exam.errors.gradebook.feedbackLength" },
};

/** A semester text as stored: trimmed, null when empty, at most 2000 characters. */
function semesterText(value, reasons) {
  if (value !== null && typeof value !== "string") throw new InvalidInputError(reasons.text);
  const text = value?.trim() ? value.trim() : null;
  if (text !== null && text.length > 2000) throw new InvalidInputError(reasons.length);
  return text;
}

/**
 * Sets, changes or removes a teacher's override, private note and feedback
 * for one student's semester. `override` is a grade from 1 to 5, or null for
 * none - the proposal is the grade again. The private note is for teachers
 * only; the feedback reaches the student. What `input` leaves out stays as it
 * is, so the sheet saves each field alone. None of the three: nothing is kept.
 * The retired `comment`/`commentVisible` are refused, so a stale client fails
 * loudly instead of losing a text.
 */
export function setSemesterGrade(db, courseId, username, semester, input = {}) {
  const course = getCourse(db, courseId);
  const entry = requireRosterEntry(db, course, username);
  normalizeSemester(semester);
  const retired = retiredSemesterFields.filter((field) => Object.hasOwn(input, field));
  if (retired.length > 0) throw new InvalidInputError("exam.errors.gradebook.unknownField", { fields: retired.join(", ") });
  const stored = courseGrades(db, courseId).get(`${entry.username}/${semester}`) ?? null;
  const override = input.override === undefined ? (stored?.override ?? null) : input.override;
  if (override !== null && !(Number.isInteger(override) && override >= 1 && override <= 5)) {
    throw new InvalidInputError("exam.errors.gradebook.override");
  }
  const privateNote = input.privateNote === undefined ? (stored?.privateNote ?? null) : semesterText(input.privateNote, semesterTextReasons.privateNote);
  const feedback = input.feedback === undefined ? (stored?.feedback ?? null) : semesterText(input.feedback, semesterTextReasons.feedback);

  if (override === null && privateNote === null && feedback === null) {
    db.prepare("DELETE FROM semester_grade WHERE course_id = ? AND username = ? AND semester = ?").run(
      courseId,
      entry.username,
      semester
    );
  } else {
    db.prepare(
      `INSERT INTO semester_grade (course_id, username, semester, override, private_note, feedback, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (course_id, username, semester) DO UPDATE SET
         override = excluded.override, private_note = excluded.private_note,
         feedback = excluded.feedback, updated_at = excluded.updated_at`
    ).run(courseId, entry.username, semester, override, privateNote, feedback, now());
  }
  return studentRecord(db, courseId, entry.username);
}

// ------------------------------------------------------------------ the views

/** The semester `today` (an ISO date) falls in for `year`; WS before the year starts. */
export function semesterToday(year, today = now().slice(0, 10)) {
  return today >= year.summerStartsOn ? "ss" : "ws";
}

/**
 * The fraction the winter semester brings into the year grade, and the grade
 * shown for it: its proposal's while it has no override, the middle of the
 * override grade's band on the scale once it has one (`year-grade`).
 */
function winterContribution(entries, set, course, scale) {
  const proposed = proposal(entries, { semester: "ws", year: course.year, weights: course.weights, scale });
  const override = set?.override ?? null;
  if (override !== null) return { fraction: bandMidpoint(override, scale), grade: override, overridden: true };
  return { fraction: proposed.fraction, grade: proposed.grade, overridden: false };
}

/**
 * What a semester proposes for one student: the categories of its own
 * entries, and the proposal - for `ws` the mean of those, for `ss` the year
 * proposal, which also brings the winter semester's contribution as `winter`.
 */
function semesterProposal(entries, grades, username, semester, course, scale) {
  const own = proposal(entries, { semester, year: course.year, weights: course.weights, scale });
  if (semester === "ws") return { categories: own.categories, proposal: own.grade === null ? null : { fraction: own.fraction, grade: own.grade } };
  const winter = winterContribution(entries, grades.get(`${username}/ws`), course, scale);
  return {
    categories: own.categories,
    proposal: yearProposal(winter.fraction, own.fraction, course.winterShare, scale),
    winter,
  };
}

/**
 * One student's semester as a teacher sees it: the categories, the proposal,
 * the override, private note and feedback if any, and the effective grade - the override
 * where there is one, the proposal otherwise. The year (`ss`) also answers
 * the winter grade it builds on.
 */
function teacherSemester(entries, grades, username, semester, course, scale) {
  const proposed = semesterProposal(entries, grades, username, semester, course, scale);
  const set = grades.get(`${username}/${semester}`) ?? null;
  return {
    categories: proposed.categories,
    proposal: proposed.proposal,
    ...(proposed.winter ? { winter: { grade: proposed.winter.grade, overridden: proposed.winter.overridden } } : {}),
    override: set?.override ?? null,
    privateNote: set?.privateNote ?? null,
    feedback: set?.feedback ?? null,
    effective: set?.override ?? proposed.proposal?.grade ?? null,
  };
}

/**
 * A student's results by column id, for the columns of `semester`:
 * `{ id: { value, points } }`, and the typed `grade` for a grade result. An
 * exam's result also says what applies to its student: `mode`, `categories`
 * and whether they are its `own` or its column's (grade-mean-categories D13),
 * and its own `competences` where it has them.
 */
function resultsByColumn(entries, semester, year) {
  return Object.fromEntries(
    entries
      .filter((entry) => semesterOf(entry.semesterDate, year) === semester)
      .map((entry) => [
        entry.columnId,
        gradeKinds.includes(entry.kind)
          ? { value: entry.value, points: entry.points, grade: entry.grade, ...(entry.exam ? { mode: entry.exam.mode, categories: entry.exam.covers, own: entry.exam.own, ...ownCompetences(entry.exam.competences) } : {}) }
          : { value: entry.value, points: entry.points, ...raisedFields(entry) },
      ])
  );
}

/** An entry's group, factor and the fraction entered, where a factor A:B applies to it (D4). */
function raisedFields(entry) {
  if (entry.group === undefined) return {};
  return { group: entry.group, factor: entry.factor, enteredValue: entry.enteredValue ?? entry.value };
}

/** A student's notes by column id, for the columns of `semester`: `{ id: text }`. */
function notesByColumn(notes, semester, year) {
  return Object.fromEntries(notes.filter((note) => semesterOf(note.semesterDate, year) === semester).map((note) => [note.column.id, note.text]));
}

/** One student's row of the sheet, as `courseOverview` answers it. */
function overviewRow(student, entries, grades, semester, course, scale, notes = []) {
  return {
    ...student,
    entries: entries.length,
    results: resultsByColumn(entries, semester, course.year),
    notes: notesByColumn(notes, semester, course.year),
    ...teacherSemester(entries, grades, student.username, semester, course, scale),
  };
}

/** One student's row of the sheet for `semester`, recomputed, as a cell write answers it. */
function sheetRow(db, course, username, semester) {
  const scale = readScale(db, course.id);
  const student = rosterEntry(db, course, username);
  const notes = courseNotes(db, course, username);
  return overviewRow(student, courseEntries(db, course, scale, username), courseGrades(db, course.id), semester, course, scale, notes);
}

/**
 * A course's sheet for teachers, for one semester: its columns in the order
 * the sheet shows them - those dated in that semester only - and a row per
 * student on the class's roster, those who left the roster separately. Where
 * the course's curriculum holds competences, also those, what each column
 * assesses, and in an open year who is `missing` an assessment.
 */
export function courseOverview(db, courseId, semester) {
  const course = getCourse(db, courseId);
  normalizeSemester(semester);
  const scale = readScale(db, course.id);
  const entries = courseEntries(db, course, scale);
  const grades = courseGrades(db, courseId);
  const byStudent = new Map();
  for (const entry of entries) {
    if (!byStudent.has(entry.username)) byStudent.set(entry.username, []);
    byStudent.get(entry.username).push(entry);
  }
  const notesOf = new Map();
  for (const note of courseNotes(db, course)) {
    if (!notesOf.has(note.username)) notesOf.set(note.username, []);
    notesOf.get(note.username).push(note);
  }
  const rows = rosterOf(db, course.classId).map((student) =>
    overviewRow(student, byStudent.get(student.username) ?? [], grades, semester, course, scale, notesOf.get(student.username) ?? [])
  );
  const told = courseCompetences(db, course, entries);
  return {
    course,
    semester,
    scale,
    columns: withAssessed(courseColumns(db, courseId, semester), told?.columns),
    // The curriculum's competences and who is missing an assessment, the same in either semester (curriculum-competences D4).
    ...competencesView(told),
    ...(told?.missing ? { missing: missingView(told.missing) } : {}),
    // How far each legal competence is covered, for the course and for each student (legal-competences L5).
    ...(told?.coverage ? { legalCoverage: coverageView(told.coverage, { students: true }) } : {}),
    students: rows.filter((row) => !row.leftAt),
    left: rows.filter((row) => row.leftAt),
  };
}

/** The categories whose columns have an evaluation (`test-evaluation`). */
const evaluatedCategories = Object.freeze(["onlineTests", "manualTests", "shortTests"]);

/**
 * One test column's evaluation for its course (`test-evaluation`, design D1):
 * the column's name, date and category, how many results have each grade
 * from 1 to 5, how many students have a result and how many on the roster
 * (not left) have none, and the unrounded mean grade and fraction - null
 * without a result. `columnKey` is the sheet's key: a manual column's id or
 * `test-<id>` for an online test. The results are the sheet's, from
 * `courseEntries`: only submitted attempts, a factor A:B applied. A column
 * not on the sheet, or of a category without an evaluation, is refused.
 */
export function evaluateColumn(db, courseId, columnKey) {
  const course = getCourse(db, courseId);
  const key = String(columnKey ?? "");
  const column = courseColumns(db, courseId).find((candidate) => String(candidate.id) === key);
  if (!column || !evaluatedCategories.includes(column.category)) throw new NotFoundError("exam.errors.gradebook.noColumn", { id: key });
  const roster = rosterOf(db, course.classId);
  const onRoster = new Set(roster.map((student) => student.username));
  const entries = courseEntries(db, course, readScale(db, course.id)).filter((entry) => String(entry.columnId) === key && onRoster.has(entry.username));
  const graded = entries.filter((entry) => entry.grade !== null);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const entry of graded) distribution[entry.grade] += 1;
  const withResult = new Set(entries.map((entry) => entry.username));
  const mean = (values) => (values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length);
  const fractions = entries.map((entry) => entry.value).filter(isNumber);
  return {
    column: { key, name: column.name, date: column.date, category: column.category },
    distribution,
    results: entries.length,
    missing: roster.filter((student) => !student.leftAt && !withResult.has(student.username)).length,
    averageGrade: mean(graded.map((entry) => entry.grade)),
    averageFraction: mean(fractions),
  };
}

/**
 * One student's record in a course, for teachers: every result, both
 * semesters, and the students before and after them in the sheet (null at
 * either end).
 */
export function studentRecord(db, courseId, username) {
  const course = getCourse(db, courseId);
  const key = normalizeUsername(username);
  const student = rosterEntry(db, course, key);
  if (!student) throw new NotFoundError("exam.errors.gradebook.notOnCourseRoster", { username: key });
  const scale = readScale(db, course.id);
  const entries = courseEntries(db, course, scale, key);
  const grades = courseGrades(db, courseId);
  // The neighbours in the sheet's order: those attending, then those who left (design D10).
  const roster = rosterOf(db, course.classId);
  const order = [...roster.filter((entry) => !entry.leftAt), ...roster.filter((entry) => entry.leftAt)];
  const at = order.findIndex((entry) => entry.username === key);
  const neighbour = (entry) => (entry ? { username: entry.username, givenName: entry.givenName, familyName: entry.familyName } : null);
  return {
    course,
    student,
    ...studentCompetences(db, course, key),
    scale,
    previous: neighbour(order[at - 1]),
    next: neighbour(order[at + 1]),
    // Notes join only after the proposals below are computed from `entries` alone (design D3).
    entries: withNotes(entries, courseNotes(db, course, key)).map(({ semesterDate: decides, ...entry }) => ({
      ...entry,
      semester: semesterOf(decides, course.year),
    })),
    semesters: Object.fromEntries(
      semesters.map((semester) => [semester, teacherSemester(entries, grades, key, semester, course, scale)])
    ),
  };
}

/**
 * The competences on a student's record (`gradebook-sheet`,
 * curriculum-competences D7): each with its `state` - `assessed` in the
 * `columns` that did so for this student, `missing` though the `columns`
 * assess it in the course, or `open`, not assessed in the course yet. Where
 * the curriculum holds legal competences, `legalCompetences` lists them, each
 * with the student's `coverage` of it: `all`, `some`, `none` or `empty`
 * (legal-competences L5). Nothing for a closed year or without competences.
 */
function studentCompetences(db, course, username) {
  const entries = courseEntries(db, course, readScale(db, course.id));
  const told = courseCompetences(db, course, entries);
  if (!told?.missing) return {};
  const missing = new Set(told.missing.students.get(username) ?? []);
  const open = new Set(told.missing.notAssessed);
  const before = new Set(told.missing.coveredEarlier);
  const byYear = new Set(told.missing.heldEarlier.get(username) ?? []);
  const assesses = (entry, id) => {
    const column = told.columns.get(String(entry.columnId));
    return column !== undefined && (entry.exam?.competences ?? [...column.inherited, ...column.own]).includes(id);
  };
  // A column's name once, in the order of their dates; a name two columns share stands once per column.
  const names = (list) => [...new Map(list.map((entry) => [String(entry.columnId), entry.name])).values()];
  const coverage = new Map((told.coverage?.coverageFor(username) ?? []).map((each) => [each.id, each]));
  return {
    // `earlier` where the student's coverage rests on what the course did earlier (course-done-earlier D6).
    ...(told.coverage ? { legalCompetences: told.legalCompetences.map((legal) => ({ ...legal, coverage: coverage.get(legal.id)?.state, ...(coverage.get(legal.id)?.earlier ? { earlier: coverage.get(legal.id).earlier } : {}), ...(coverage.get(legal.id)?.earlierYear ? { earlierYear: coverage.get(legal.id).earlierYear } : {}) })) } : {}),
    competences: told.competences.map((competence) => {
      const theirs = names(entries.filter((entry) => entry.username === username && assesses(entry, competence.id)));
      if (theirs.length > 0) return { ...competence, state: "assessed", columns: theirs };
      // Assessed by a result of an earlier school year (`competences`): the year and the class, and nothing of the result.
      if (byYear.has(competence.id)) return { ...competence, state: "assessedEarlier", columns: [], earlier: told.missing.where.student(username, competence.id) };
      if (missing.has(competence.id)) return { ...competence, state: "missing", columns: names(entries.filter((entry) => !isExam(entry.kind) && assesses(entry, competence.id))), ...(told.missing.where.course.has(competence.id) && told.missing.assessedEarlier.includes(competence.id) ? { classEarlier: told.missing.where.course.get(competence.id) } : {}) };
      // Covered earlier (course-done-earlier D6): done before this year, and no column assesses it yet.
      if (before.has(competence.id)) return { ...competence, state: "earlier", columns: [] };
      return { ...competence, state: open.has(competence.id) ? "open" : "missing", columns: [] };
    }),
  };
}

/**
 * Finds a course by class, subject and school year, the way a page names it
 * in a block: `yearName` like `2026/27`, the current year when it is not
 * given. Null if there is none.
 */
export function findCourse(db, { className, subject, yearName = null }) {
  const year =
    yearName === null
      ? currentYear(db)
      : (listYears(db).find((candidate) => candidate.name === String(yearName).trim()) ?? null);
  if (!year || typeof className !== "string" || typeof subject !== "string") return null;
  const row = db
    .prepare(
      `SELECT k.id FROM course k JOIN class c ON c.id = k.class_id
       WHERE c.school_year_id = ? AND c.name = ? AND k.subject = ? COLLATE NOCASE`
    )
    .get(year.id, className.trim().toLowerCase(), subject.trim());
  return row ? getCourse(db, row.id) : null;
}

/**
 * The column ids, as strings, of a course's test, short test and homework
 * columns that are not released, offline tests' included (column-grade-release
 * design D4). Read from whole rows, so a database before migration 031
 * answers none.
 */
function unreleasedColumns(db, courseId) {
  return new Set(
    db
      .prepare(`SELECT * FROM assessment WHERE course_id = ? AND kind IN (${releaseKinds.map(() => "?").join(", ")})`)
      .all(courseId, ...releaseKinds)
      .filter((column) => column.released_at === null)
      .map((column) => String(column.id))
  );
}

/**
 * A student's own results in one school year (the current one unless `yearId`
 * names another), for that student only: every course of a class whose roster
 * they are or were on, with their own results - each with its column's name and
 * date - and, per semester, the category fractions and the grade. While no override exists that is the proposal;
 * once one does, it is the override, and the proposal is not part of the
 * answer. The semester's feedback is part of it; its private note never is -
 * each semester is built field by field, never from the teacher's row. The
 * year grade (`ss`) is shown once the summer semester has begun, or once a
 * teacher set it.
 */
export function resultsOf(db, username, { yearId = null, today = now().slice(0, 10) } = {}) {
  const key = normalizeUsername(username);
  const years = db
    .prepare(
      `SELECT DISTINCT y.id FROM roster_entry r JOIN class c ON c.id = r.class_id JOIN school_year y ON y.id = c.school_year_id
       WHERE r.username = ? ORDER BY y.starts_on`
    )
    .all(key)
    .map((row) => getYear(db, row.id));
  const year = yearId === null ? (currentYear(db) ?? years.at(-1) ?? null) : getYear(db, yearId);
  if (!year) return { year: null, years, courses: [] };

  const rows = db
    .prepare(
      `SELECT k.id, r.left_at FROM roster_entry r JOIN class c ON c.id = r.class_id JOIN course k ON k.class_id = c.id
       WHERE r.username = ? AND c.school_year_id = ? ORDER BY k.subject COLLATE NOCASE`
    )
    .all(key, year.id);
  const courses = rows.map((row) => {
    const course = getCourse(db, row.id);
    const scale = readScale(db, course.id);
    // The release filter (column-grade-release design D4): nothing of an
    // unreleased test, short test or homework column, an offline test's
    // included, reaches the student - no entry, no
    // note, no share in the fractions, the proposal or the winter
    // contribution. Dropped before the notes are joined and the proposals
    // computed. Teachers' views read `courseEntries` and `courseNotes` on
    // their own paths and count everything. Every route that answers a
    // student MUST go through `resultsOf`, or apply this same filter.
    const hidden = unreleasedColumns(db, course.id);
    const entries = courseEntries(db, course, scale, key).filter((entry) => !hidden.has(String(entry.columnId)));
    const notes = courseNotes(db, course, key).filter((note) => !hidden.has(String(note.column.id)));
    const grades = courseGrades(db, course.id);
    const shown = semesters.filter(
      (semester) =>
        semester === "ws" || today >= year.summerStartsOn || (grades.get(`${key}/${semester}`)?.override ?? null) !== null
    );
    return {
      id: course.id,
      subject: course.subject,
      className: course.className,
      leftAt: row.left_at,
      // Only this student's notes, by construction; joined after the proposals (design D3).
      entries: withNotes(entries, notes).map(({ id, columnId, kind, category, value, points, maxPoints, grade, date, semesterDate: decides, projectId, projectName, name, note, attemptId, reviewOpen, ...rest }) => ({
        id,
        columnId,
        kind,
        category,
        value,
        points,
        maxPoints,
        grade,
        date,
        semester: semesterOf(decides, course.year),
        projectId,
        projectName,
        name,
        note,
        // Only an online test's entry can be reviewed (exam-attempt-review D4).
        ...(kind === "online" ? { attemptId, reviewOpen } : {}),
        // The group's factor, where it raised this result (offline-test-group-factor D6).
        ...(rest.factor > 1 ? { group: rest.group, factor: rest.factor, enteredValue: rest.enteredValue } : {}),
        // The column's weight within its category, shown beside a result where it is not 100 % (column-weight D6).
        weight: rest.weight ?? 100,
      })),
      semesters: Object.fromEntries(
        shown.map((semester) => {
          const proposed = semesterProposal(entries, grades, key, semester, course, scale);
          const set = grades.get(`${key}/${semester}`) ?? null;
          const overridden = (set?.override ?? null) !== null;
          return [
            semester,
            {
              categories: proposed.categories,
              grade: overridden ? set.override : (proposed.proposal?.grade ?? null),
              fraction: overridden ? null : (proposed.proposal?.fraction ?? null),
              overridden,
              ...(proposed.winter ? { winter: { grade: proposed.winter.grade, overridden: proposed.winter.overridden } } : {}),
              feedback: set?.feedback ?? null,
            },
          ];
        })
      ),
    };
  });
  return { year, years, courses };
}
