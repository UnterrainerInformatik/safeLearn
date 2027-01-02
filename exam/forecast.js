/**
 * The forecasts of a curriculum (`lesson-forecast`, lesson-forecast design
 * D1, D2, D5; several-lesson-plans design D1-D4): a curriculum holds any
 * number of named forecasts, each per semester an ordered row of lessons,
 * each lesson with entries as a lesson of a plan has them - a page with a
 * note, or a text - or none, a lesson kept free. No dates, no periods, no
 * teachers. A forecast belongs to one grade of its curriculum
 * (`curriculum-grades`), and a course chooses one forecast of its curriculum
 * and its grade (`course.forecast_id`). An entry may name an item of any
 * grade.
 *
 * - Reading and writing: every teacher reads and changes every forecast; who
 *   may call is decided by the routes and the MCP tools, as for curricula.
 * - Moving: the arithmetic of `plan-moves.js` over a semester's lessons, each
 *   one a slot. A push appends a lesson and a pull removes the last one, so
 *   the semester grows and shrinks instead of merging at its end (D5).
 * - Laying out: `layForecast` is pure. It counts what a course's plan covers
 *   and answers, per semester, the forecast lesson the class has reached and
 *   which forecast lesson each open lesson of the plan shows (D2). Nothing of
 *   this is stored: every reading lays the forecast out anew.
 *
 * A forecast entry's id is never reused (AUTOINCREMENT), and moves change an
 * entry's lesson and position, never its id. A copied entry names the root of
 * its chain in `origin_id`; `origin_id ?? id` is its lineage key (D4), which a
 * plan entry taken over from it stores, so a text taken over from an original
 * covers its copies too.
 */

import { inTransaction, InvalidInputError, NotFoundError, problemAt } from "./classes.js";
import { ConflictError, currentYear, scopeSql } from "./classes.js";
import { checkedGrade } from "./competences.js";
import { checkedNote, checkedPage, checkedText, pageView, testHintsOf } from "./curriculum.js";
import { homeworkHandoutTitle } from "./handout-title.js";
import { changedIndices, pull, push, rotate } from "./plan-moves.js";
import { subjectFamilies } from "./subject-colours.js";
import { plannedFields, plannedKindOf, setupRow, slideFields, slideReader, sweepSetups } from "./planned-setup.js";

/** Whether the database holds named forecasts yet (migration 048). */
export function hasForecasts(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'forecast'").get());
}

/** The lineage key of a stored forecast entry or its view (D4): the original it was copied from, else itself. */
export const lineageOf = (entry) => entry.origin_id ?? entry.originId ?? entry.id;

// ------------------------------------------------------------------ reading

function curriculumRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
  return row;
}

function forecastRow(db, id) {
  const row = Number.isInteger(id) && hasForecasts(db) ? db.prepare("SELECT * FROM forecast WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.forecast.noForecast");
  return row;
}

function lessonRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM forecast_lesson WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.forecast.noLesson");
  return row;
}

function entryRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM forecast_entry WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.forecast.noEntry");
  return row;
}

/** The role of a forecast entry that is a planned homework's due element (homework-due-element-and-matching D1). */
export const dueRole = "due";

/** Whether the database knows due elements yet (migration 054). */
export function hasDueElements(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('forecast_entry') WHERE name = 'role'").get() !== undefined;
}

/**
 * A stored entry as the forecast shows it: a page with its name, kind, note,
 * dead and link, or a text. A due element is `{ kind: "due", dueOf, title }`,
 * `dueOf` the path of its homework's page, never a page itself (D1). An
 * online test is `{ kind: "onlinetest", setupId, title }`
 * (assessments-from-planning D2), `itemId` its item in the curriculum.
 */
export function forecastEntryView(row, db = null) {
  if (row.role === dueRole) {
    return { id: row.id, kind: "due", dueOf: row.path, title: homeworkHandoutTitle(row.path), note: null, text: null, itemId: null, originId: row.origin_id ?? null };
  }
  const page = row.path !== null;
  if (!page && row.setup_id) {
    // The item by its settings when a rewritten curriculum gave it another id.
    const itemId = row.item_id ?? db?.prepare("SELECT id FROM curriculum_item WHERE setup_id = ?").get(row.setup_id)?.id ?? null;
    return { id: row.id, kind: "onlinetest", setupId: row.setup_id, title: row.text, note: null, text: row.text, itemId, originId: row.origin_id ?? null };
  }
  return {
    id: row.id,
    kind: page ? "page" : "text",
    ...(page ? pageView(row.path) : {}),
    note: page ? row.text : null,
    text: page ? null : row.text,
    itemId: row.item_id ?? null,
    // The original this entry was copied from, null for an original (D4).
    originId: row.origin_id ?? null,
  };
}

/**
 * The forecast `id`: `{ id, name, grade, curriculum: { id, name }, perWeek,
 * semesters: [{ semester, lessons }] }`, both semesters always, each lesson
 * `{ id, number, entries }` numbered from 1 within its semester. With
 * `planned` every entry that is planned graded work carries `graded`, `setup`
 * and `readiness` (`plannedFields`), for a page or a tool to show, and every
 * presentation whether it requires a test, the size of its question set and,
 * while it requires none, its `testHint` (slide-tests D9).
 */
export function getForecast(db, id, { planned = false } = {}) {
  const row = forecastRow(db, id);
  const curriculum = curriculumRow(db, row.curriculum_id);
  const entries = db.prepare("SELECT * FROM forecast_entry WHERE lesson_id = ? ORDER BY position, id");
  const lessons = db.prepare("SELECT * FROM forecast_lesson WHERE forecast_id = ? AND semester = ? ORDER BY position, id");
  const forecast = {
    id: row.id,
    name: row.name,
    grade: row.grade ?? null,
    curriculum: { id: curriculum.id, name: curriculum.name, family: subjectFamilies(db)(curriculum.name) },
    perWeek: row.per_week,
    semesters: [1, 2].map((semester) => ({
      semester,
      lessons: lessons.all(id, semester).map((lesson, index) => ({ id: lesson.id, number: index + 1, entries: entries.all(lesson.id).map((entry) => forecastEntryView(entry, db)) })),
    })),
  };
  if (!planned) return forecast;
  const graded = plannedAssessments(forecast);
  const slides = slideReader(db, curriculum.id);
  let hints = null;
  const slide = (entry) => {
    const read = entry.kind === "page" ? slides(entry.path) : null;
    if (!read) return {};
    hints ??= testHintsOf(db, curriculum.id);
    return { ...slideFields(read), ...(!read.testRequired && hints.has(entry.path) ? { testHint: hints.get(entry.path) } : {}) };
  };
  const fields = (entry) => (graded.has(entry.id) ? { ...entry, ...plannedFields(db, curriculum.id, { path: entry.path ?? null, setupId: entry.setupId ?? null }) } : { ...entry, ...slide(entry) });
  return { ...forecast, semesters: forecast.semesters.map((semester) => ({ ...semester, lessons: semester.lessons.map((lesson) => ({ ...lesson, entries: lesson.entries.map(fields) })) })) };
}

/** The forecast a lesson or an entry belongs to, for the routes and Undo. */
export function forecastOfLesson(db, lessonId) {
  return lessonRow(db, lessonId).forecast_id;
}
export function forecastOfEntry(db, entryId) {
  return lessonRow(db, entryRow(db, entryId).lesson_id).forecast_id;
}

/** The forecasts of a curriculum by name, `{ id, name, grade }`; none before migration 048. */
export function forecastsOfCurriculum(db, curriculumId) {
  if (!hasForecasts(db)) return [];
  return db
    .prepare("SELECT * FROM forecast WHERE curriculum_id = ? ORDER BY name COLLATE NOCASE, id")
    .all(curriculumId)
    .map((row) => ({ id: row.id, name: row.name, grade: row.grade ?? null }));
}

/**
 * The courses of open years that chose forecast `id`, with class, subject and
 * year; within `scope` when given, of the current year with `currentOnly`.
 */
export function coursesChoosing(db, id, scope = null, { currentOnly = false } = {}) {
  const filter = scopeSql(scope, "c.id");
  const year = currentOnly ? currentYear(db) : null;
  if (currentOnly && !year) return [];
  return db
    .prepare(
      `SELECT k.id, k.subject, c.id AS classId, c.name AS className, y.id AS yearId, y.name AS yearName
       FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id
       WHERE k.forecast_id = ? AND y.closed_at IS NULL${currentOnly ? " AND y.id = ?" : ""}${filter.sql}
       ORDER BY y.starts_on, c.name COLLATE NOCASE, k.subject COLLATE NOCASE`
    )
    .all(id, ...(currentOnly ? [year.id] : []), ...filter.params)
    .map((row) => ({ ...row }));
}

/**
 * The id of the only course of the current year that chose forecast `id` in a
 * class `username` is entered in, or null - none or several (D3).
 */
export function ownCourseChoosing(db, id, username) {
  const year = currentYear(db);
  if (!year || !username) return null;
  const rows = db
    .prepare(
      `SELECT k.id FROM course k JOIN class c ON c.id = k.class_id
       WHERE k.forecast_id = ? AND c.school_year_id = ? AND c.id IN (SELECT class_id FROM class_teacher WHERE username = ?)`
    )
    .all(id, year.id, String(username).toLowerCase());
  return rows.length === 1 ? rows[0].id : null;
}

/**
 * The forecasts by curriculum and name, of curriculum `curriculumId` when
 * given: `{ id, name, grade, curriculum: { id, name }, perWeek, lessons: { first,
 * second }, courses }`, `courses` those of the current year that chose it, as
 * far as `scope` sees their classes.
 */
export function listForecasts(db, curriculumId = null, scope = null) {
  if (!hasForecasts(db)) return [];
  if (curriculumId !== null && curriculumId !== undefined) curriculumRow(db, curriculumId);
  const count = db.prepare("SELECT semester, COUNT(*) AS n FROM forecast_lesson WHERE forecast_id = ? GROUP BY semester");
  return db
    .prepare(
      `SELECT f.*, c.name AS curriculum_name FROM forecast f JOIN curriculum c ON c.id = f.curriculum_id
       ${curriculumId === null || curriculumId === undefined ? "" : "WHERE f.curriculum_id = ?"}
       ORDER BY c.name COLLATE NOCASE, f.name COLLATE NOCASE, f.id`
    )
    .all(...(curriculumId === null || curriculumId === undefined ? [] : [curriculumId]))
    .map((row) => {
      const counts = new Map(count.all(row.id).map((line) => [line.semester, line.n]));
      return {
        id: row.id,
        name: row.name,
        grade: row.grade ?? null,
        curriculum: { id: row.curriculum_id, name: row.curriculum_name },
        perWeek: row.per_week,
        lessons: { first: counts.get(1) ?? 0, second: counts.get(2) ?? 0 },
        courses: coursesChoosing(db, row.id, scope, { currentOnly: true }),
      };
    });
}

// ------------------------------------------------------------------ checks

function checkedSemester(semester) {
  if (semester !== 1 && semester !== 2) throw new InvalidInputError("exam.errors.forecast.semester");
  return semester;
}

function checkedPerWeek(value) {
  if (!Number.isInteger(value) || value < 1 || value > 10) throw new InvalidInputError("exam.errors.forecast.perWeek");
  return value;
}

/** A forecast's name: trimmed, control characters as spaces, 1 to 80 characters. */
function checkedName(value) {
  const text = typeof value === "string" ? value.replace(/\p{Cc}+/gu, " ").trim() : "";
  if (text.length === 0 || [...text].length > 80) throw new InvalidInputError("exam.errors.forecast.name", { max: 80 });
  return text;
}

const isUniqueViolation = (error) => /UNIQUE constraint failed/.test(error?.message ?? "");

/** Runs `fn`, answering a second forecast of one name in one curriculum as a conflict. */
function uniqueName(name, fn) {
  try {
    return fn();
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.forecast.nameTaken", { name });
    throw error;
  }
}

/**
 * An entry as stored from what a call sends: `{ path, text, itemId }` - a
 * page with a note, a text, or an item of the curriculum `curriculumId`.
 */
function checkedEntry(db, curriculumId, input) {
  // A planned homework's due element names its page (D1); where it may stand is checked on the whole lesson plan.
  if (input?.dueOf !== undefined && input.dueOf !== null) {
    if (!hasDueElements(db)) throw new InvalidInputError("exam.errors.forecast.entry");
    return { path: checkedPage(input.dueOf, "exam.errors.forecast.path"), text: null, itemId: null, role: dueRole };
  }
  if (input?.itemId !== undefined && input.itemId !== null) {
    const item = Number.isInteger(input.itemId)
      ? db.prepare("SELECT i.* FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE i.id = ? AND b.curriculum_id = ?").get(input.itemId, curriculumId)
      : null;
    if (!item) throw new NotFoundError("exam.errors.curriculum.noItem");
    if (item.kind === "divider") throw new InvalidInputError("exam.errors.forecast.entry");
    return { path: item.path, text: item.text, itemId: item.id, role: null, setupId: item.setup_id ?? null };
  }
  // An online test whose item the curriculum no longer holds, as an entry read names it (assessments-from-planning D11).
  if (input?.setupId !== undefined && input.setupId !== null) {
    const setup = Number.isInteger(input.setupId) ? setupRow(db, input.setupId) : null;
    if (!setup || setup.curriculum_id !== curriculumId || setup.kind !== "onlinetest") throw new NotFoundError("exam.errors.planned.noItem");
    return { path: null, text: setup.title, itemId: null, role: null, setupId: setup.id };
  }
  if (input?.path !== undefined && input.path !== null) {
    return { path: checkedPage(input.path, "exam.errors.forecast.path"), text: checkedNote(input.note, "exam.errors.forecast.note"), itemId: null, role: null };
  }
  if (input?.text !== undefined) return { path: null, text: checkedText(input.text, "exam.errors.forecast.text"), itemId: null, role: null };
  throw new InvalidInputError("exam.errors.forecast.entry");
}

/**
 * What is wrong with the due elements of `forecast` (`getForecast`'s answer,
 * D1), pure: `[{ entryId, key, params }]`. A due element needs the planned
 * homework of its page - the page's first entry in the lesson plan's order,
 * of the kind HW - in an earlier lesson of the same semester, and a page has
 * at most one due element.
 */
export function dueProblems(forecast) {
  const planned = new Map();
  const seen = new Set();
  const dueSeen = new Set();
  const problems = [];
  for (const { semester, lessons } of forecast.semesters) {
    lessons.forEach((lesson, index) => {
      for (const entry of lesson.entries) {
        if (entry.kind === "page") {
          if (seen.has(entry.path)) continue;
          seen.add(entry.path);
          if (entry.materialKind === homeworkKind) planned.set(entry.path, { semester, index });
          continue;
        }
        if (entry.kind !== "due") continue;
        const params = { name: entry.title ?? entry.dueOf };
        const home = planned.get(entry.dueOf);
        if (dueSeen.has(entry.dueOf)) problems.push({ entryId: entry.id, key: "exam.errors.forecast.dueTwice", params });
        else if (!home && !laterPlanned(forecast, entry.dueOf)) problems.push({ entryId: entry.id, key: "exam.errors.forecast.dueWithoutHomework", params });
        else if (!home || home.semester !== semester || home.index >= index) problems.push({ entryId: entry.id, key: "exam.errors.forecast.dueBefore", params });
        dueSeen.add(entry.dueOf);
      }
    });
  }
  return problems;
}

/** Whether `path` is a planned homework of `forecast` at all, wherever it stands. */
function laterPlanned(forecast, path) {
  const first = entriesInOrder(forecast).find((entry) => entry.kind === "page" && entry.path === path);
  return first?.materialKind === homeworkKind;
}

/** Refuses the state forecast `forecastId` is in when a due element of it is misplaced (D1); inside the caller's transaction. */
function checkDue(db, forecastId) {
  if (!hasDueElements(db)) return;
  const [problem] = dueProblems(getForecast(db, forecastId));
  if (problem) throw new InvalidInputError(problem.key, problem.params);
}

/** The due elements of page `path` in forecast `forecastId`, their ids. */
function dueIdsOf(db, forecastId, path) {
  if (!hasDueElements(db)) return [];
  return db
    .prepare("SELECT e.id FROM forecast_entry e JOIN forecast_lesson l ON l.id = e.lesson_id WHERE l.forecast_id = ? AND e.role = 'due' AND e.path = ?")
    .all(forecastId, path)
    .map((row) => row.id);
}

/** Whether forecast entry `entryId` is the planned homework of its forecast. */
function isPlannedHomework(db, forecastId, entryId) {
  return plannedAssessments(getForecast(db, forecastId)).get(entryId) === "homework";
}

// ------------------------------------------------------------------ writes

/** The ids of a semester's lessons in their order. */
function lessonIds(db, forecastId, semester) {
  return db.prepare("SELECT id FROM forecast_lesson WHERE forecast_id = ? AND semester = ? ORDER BY position, id").all(forecastId, semester).map((row) => row.id);
}

/** The ids of a lesson's entries in their order. */
function entryIds(db, lessonId) {
  return db.prepare("SELECT id FROM forecast_entry WHERE lesson_id = ? ORDER BY position, id").all(lessonId).map((row) => row.id);
}

/** Makes the forecast entry `id` the online test of the settings `setupId` (assessments-from-planning D2). */
function nameSetup(db, id, setupId) {
  db.prepare("UPDATE forecast_entry SET setup_id = ? WHERE id = ?").run(setupId, id);
}

/** Writes `ids` as the lessons of a semester, in that order. */
function placeLessons(db, ids) {
  const update = db.prepare("UPDATE forecast_lesson SET position = ? WHERE id = ?");
  ids.forEach((id, position) => update.run(position, id));
}

/** Writes `ids` as the entries of lesson `lessonId`, in that order. */
function placeEntries(db, ids, lessonId) {
  const update = db.prepare("UPDATE forecast_entry SET lesson_id = ?, position = ? WHERE id = ?");
  ids.forEach((id, position) => update.run(lessonId, position, id));
}

/** The grade of a forecast: 1 to 9; one without is refused (`curriculum-grades`). */
const checkedForecastGrade = (grade) => checkedGrade(grade, "exam.errors.forecast.grade");

/** Creates a forecast of curriculum `curriculumId` for `grade`, without lessons, 3 lessons a week. Answers it. */
export function createForecast(db, curriculumId, { name, grade } = {}) {
  curriculumRow(db, curriculumId);
  const checked = checkedName(name);
  const ofGrade = checkedForecastGrade(grade);
  const id = uniqueName(checked, () => Number(db.prepare("INSERT INTO forecast (curriculum_id, name, grade) VALUES (?, ?, ?)").run(curriculumId, checked, ofGrade).lastInsertRowid));
  return getForecast(db, id);
}

/**
 * Gives forecast `id` another grade, inside the caller's transaction; refused
 * while a course uses it, of any year: the course chose it for its own grade.
 */
function changeGrade(db, row, grade) {
  if (grade === row.grade) return;
  if (db.prepare("SELECT 1 FROM course WHERE forecast_id = ?").get(row.id)) throw new ConflictError("exam.errors.forecast.gradeInUse", { name: row.name });
  db.prepare("UPDATE forecast SET grade = ? WHERE id = ?").run(grade, row.id);
}

/**
 * Copies forecast `id` under a new name into the same curriculum and the same
 * grade: its lessons
 * a week, lessons and entries with their notes. Each entry of the copy names
 * the root of its chain in `origin_id` (D4). Answers the copy.
 */
export function copyForecast(db, id, { name } = {}) {
  const source = forecastRow(db, id);
  const checked = checkedName(name);
  const copy = inTransaction(db, () => {
    const made = uniqueName(checked, () =>
      Number(db.prepare("INSERT INTO forecast (curriculum_id, name, per_week, grade) VALUES (?, ?, ?, ?)").run(source.curriculum_id, checked, source.per_week, source.grade).lastInsertRowid)
    );
    const insertLesson = db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, ?, ?)");
    const insertEntry = db.prepare("INSERT INTO forecast_entry (lesson_id, position, path, text, item_id, origin_id) VALUES (?, ?, ?, ?, ?, ?)");
    const roleOf = hasDueElements(db) ? db.prepare("UPDATE forecast_entry SET role = ? WHERE id = ?") : null;
    const entries = db.prepare("SELECT * FROM forecast_entry WHERE lesson_id = ? ORDER BY position, id");
    for (const lesson of db.prepare("SELECT * FROM forecast_lesson WHERE forecast_id = ? ORDER BY semester, position, id").all(id)) {
      const lessonId = Number(insertLesson.run(made, lesson.semester, lesson.position).lastInsertRowid);
      for (const entry of entries.all(lesson.id)) {
        const copied = Number(insertEntry.run(lessonId, entry.position, entry.path, entry.text, entry.item_id, lineageOf(entry)).lastInsertRowid);
        // A due element stays one, with its lineage as every entry (D1).
        if (entry.role) roleOf.run(entry.role, copied);
        if (entry.setup_id) nameSetup(db, copied, entry.setup_id);
      }
    }
    return made;
  });
  return getForecast(db, copy);
}

/** Renames a forecast; the courses that chose it keep it. Answers it. */
export function renameForecast(db, id, { name } = {}) {
  forecastRow(db, id);
  const checked = checkedName(name);
  uniqueName(checked, () => db.prepare("UPDATE forecast SET name = ? WHERE id = ?").run(checked, id));
  return getForecast(db, id);
}

/**
 * Deletes a forecast with its lessons and entries. The courses of open years
 * that chose it choose none afterwards; their plans stay as they are. Answers
 * the courses that chose it, as far as `scope` sees their classes, and their
 * number in all.
 */
export function deleteForecast(db, id, scope = null) {
  const row = forecastRow(db, id);
  const all = coursesChoosing(db, id);
  const courses = coursesChoosing(db, id, scope);
  inTransaction(db, () => {
    db.prepare(
      `UPDATE course SET forecast_id = NULL WHERE forecast_id = ? AND class_id IN
         (SELECT c.id FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE y.closed_at IS NULL)`
    ).run(id);
    db.prepare("DELETE FROM forecast WHERE id = ?").run(id);
    sweepSetups(db, row.curriculum_id);
  });
  return { deleted: id, name: row.name, courses, count: all.length };
}

/** Sets how many lessons a teaching week of the forecast has. Changes no lesson. Answers the forecast. */
export function setForecastPerWeek(db, id, { perWeek } = {}) {
  forecastRow(db, id);
  db.prepare("UPDATE forecast SET per_week = ? WHERE id = ?").run(checkedPerWeek(perWeek), id);
  return getForecast(db, id);
}

/** Changes a forecast's name, its lessons a week and/or its grade, as sent; the grade only while no course uses it. Answers the forecast. */
export function updateForecast(db, id, { name, perWeek, grade } = {}) {
  const row = forecastRow(db, id);
  const values = { name: name === undefined ? null : checkedName(name), perWeek: perWeek === undefined ? null : checkedPerWeek(perWeek), grade: grade === undefined ? null : checkedForecastGrade(grade) };
  inTransaction(db, () => {
    if (values.name !== null) uniqueName(values.name, () => db.prepare("UPDATE forecast SET name = ? WHERE id = ?").run(values.name, id));
    if (values.perWeek !== null) db.prepare("UPDATE forecast SET per_week = ? WHERE id = ?").run(values.perWeek, id);
    if (values.grade !== null) changeGrade(db, row, values.grade);
  });
  return getForecast(db, id);
}

/** Adds a lesson without entries at the end of a semester, or at `position`. Answers `{ forecast, lessonId }`. */
export function addForecastLesson(db, forecastId, { semester, position } = {}) {
  forecastRow(db, forecastId);
  const checked = checkedSemester(semester);
  const lessonId = inTransaction(db, () => {
    const ids = lessonIds(db, forecastId, checked);
    const at = position === undefined || position === null ? ids.length : position;
    if (!Number.isInteger(at) || at < 0 || at > ids.length) throw new InvalidInputError("exam.errors.forecast.position");
    const id = Number(db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, ?, ?)").run(forecastId, checked, ids.length).lastInsertRowid);
    ids.splice(at, 0, id);
    placeLessons(db, ids);
    return id;
  });
  return { forecast: getForecast(db, forecastId), lessonId };
}

/** Removes a lesson without entries; the later ones close up. Answers the forecast. */
export function removeForecastLesson(db, lessonId) {
  const lesson = lessonRow(db, lessonId);
  if (entryIds(db, lessonId).length > 0) throw new InvalidInputError("exam.errors.forecast.lessonNotEmpty");
  inTransaction(db, () => {
    db.prepare("DELETE FROM forecast_lesson WHERE id = ?").run(lessonId);
    placeLessons(db, lessonIds(db, lesson.forecast_id, lesson.semester));
  });
  return getForecast(db, lesson.forecast_id);
}

/** Adds an entry to a lesson at `position` (the end without one): a page with a note, a text, or an item of the curriculum. Answers the entry. */
export function addForecastEntry(db, lessonId, { position, ...input } = {}) {
  const lesson = lessonRow(db, lessonId);
  const entry = checkedEntry(db, forecastRow(db, lesson.forecast_id).curriculum_id, input);
  return inTransaction(db, () => {
    const ids = entryIds(db, lessonId);
    const at = position === undefined || position === null ? ids.length : Math.max(0, Math.min(ids.length, Number(position) || 0));
    const id = Number(
      db.prepare("INSERT INTO forecast_entry (lesson_id, position, path, text, item_id) VALUES (?, ?, ?, ?, ?)").run(lessonId, ids.length, entry.path, entry.text, entry.itemId).lastInsertRowid
    );
    if (entry.role) db.prepare("UPDATE forecast_entry SET role = ? WHERE id = ?").run(entry.role, id);
    if (entry.setupId) nameSetup(db, id, entry.setupId);
    ids.splice(at, 0, id);
    placeEntries(db, ids, lessonId);
    checkDue(db, lesson.forecast_id);
    return forecastEntryView(db.prepare("SELECT * FROM forecast_entry WHERE id = ?").get(id), db);
  });
}

/** Changes an entry's note (a page) or text (a text). Answers it. */
export function updateForecastEntry(db, entryId, { note, text } = {}) {
  const row = entryRow(db, entryId);
  // A due element carries no note (D1).
  if (row.role === dueRole) throw new InvalidInputError("exam.errors.forecast.dueNote");
  // An online test is renamed in its settings, for every place it stands (assessments-from-planning D2).
  if (row.setup_id) throw new InvalidInputError("exam.errors.planned.renameInSettings");
  const value = row.path !== null ? checkedNote(note ?? text, "exam.errors.forecast.note") : checkedText(text ?? note, "exam.errors.forecast.text");
  db.prepare("UPDATE forecast_entry SET text = ? WHERE id = ?").run(value, entryId);
  return forecastEntryView(db.prepare("SELECT * FROM forecast_entry WHERE id = ?").get(entryId));
}

/**
 * Removes an entry; the others of its lesson close up. Removing a planned
 * homework removes its due element too (D1). Answers the ids removed.
 */
export function removeForecastEntry(db, entryId) {
  const row = entryRow(db, entryId);
  const forecastId = lessonRow(db, row.lesson_id).forecast_id;
  const removed = [entryId];
  inTransaction(db, () => {
    if (row.role !== dueRole && row.path !== null && isPlannedHomework(db, forecastId, entryId)) removed.push(...dueIdsOf(db, forecastId, row.path));
    const lessons = new Set(removed.map((id) => entryRow(db, id).lesson_id));
    const remove = db.prepare("DELETE FROM forecast_entry WHERE id = ?");
    for (const id of removed) remove.run(id);
    for (const lessonId of lessons) placeEntries(db, entryIds(db, lessonId), lessonId);
    sweepSetups(db, forecastRow(db, forecastId).curriculum_id);
  });
  return { removed: entryId, ...(removed.length > 1 ? { dueRemoved: removed.slice(1) } : {}) };
}

/** The contents of `lessons` - each its entries' ids in order - for the moves. */
function semesterContents(db, lessons) {
  return lessons.map((id) => entryIds(db, id));
}

/** Applies new contents to a list of lessons; answers the ids of the lessons whose content changed. */
function applyContents(db, lessons, before, after) {
  const changed = changedIndices(before, after);
  for (const index of changed) placeEntries(db, after[index], lessons[index]);
  return changed.map((index) => lessons[index]);
}

/**
 * Moves by an intent (D5): `entry` (`from: { id }`, `to: { lessonId,
 * position }`) to any lesson of the same forecast, or `lesson` (`from`, `to`:
 * `{ lessonId }`) within its semester, the lessons between each taking their
 * neighbour's entries. Answers the ids of the lessons whose content changed.
 */
export function moveForecast(db, forecastId, { kind, from, to } = {}) {
  forecastRow(db, forecastId);
  if (kind === "entry") {
    const row = entryRow(db, from?.id);
    const source = lessonRow(db, row.lesson_id);
    const target = lessonRow(db, to?.lessonId);
    if (source.forecast_id !== forecastId || target.forecast_id !== forecastId) throw new NotFoundError("exam.errors.forecast.noLesson");
    return inTransaction(db, () => {
      const sourceIds = entryIds(db, source.id).filter((id) => id !== row.id);
      const same = source.id === target.id;
      const targetIds = same ? sourceIds : entryIds(db, target.id);
      const at = Number.isInteger(to?.position) ? Math.max(0, Math.min(targetIds.length, to.position)) : targetIds.length;
      targetIds.splice(at, 0, row.id);
      if (!same) placeEntries(db, sourceIds, source.id);
      placeEntries(db, targetIds, target.id);
      // Never a due element in front of its planned homework (D1).
      checkDue(db, forecastId);
      return same ? [target.id] : [source.id, target.id];
    });
  }
  if (kind === "lesson") {
    const source = lessonRow(db, from?.lessonId);
    const target = lessonRow(db, to?.lessonId);
    if (source.forecast_id !== forecastId || target.forecast_id !== forecastId) throw new NotFoundError("exam.errors.forecast.noLesson");
    if (source.semester !== target.semester) throw new InvalidInputError("exam.errors.forecast.otherSemester");
    const lessons = lessonIds(db, forecastId, source.semester);
    const before = semesterContents(db, lessons);
    const after = rotate(before, lessons.indexOf(source.id), lessons.indexOf(target.id));
    return inTransaction(db, () => {
      const changed = applyContents(db, lessons, before, after);
      checkDue(db, forecastId);
      return changed;
    });
  }
  throw new InvalidInputError("exam.errors.forecast.moveKind");
}

/**
 * Pushes or pulls back from a lesson on (`direction` `push` or `pull`, D5).
 * A push moves every lesson's entries from `from` to the semester's end one
 * lesson on into a lesson added at the end; a pull into a lesson without
 * entries moves them one lesson back and removes the last lesson. Answers the
 * ids of the lessons whose content changed.
 */
export function shiftForecast(db, forecastId, { from, direction } = {}) {
  forecastRow(db, forecastId);
  if (!["push", "pull"].includes(direction)) throw new InvalidInputError("exam.errors.forecast.direction");
  const start = lessonRow(db, from?.lessonId);
  if (start.forecast_id !== forecastId) throw new NotFoundError("exam.errors.forecast.noLesson");
  return inTransaction(db, () => {
    let lessons = lessonIds(db, forecastId, start.semester);
    if (direction === "push") {
      const added = Number(db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, ?, ?)").run(forecastId, start.semester, lessons.length).lastInsertRowid);
      lessons = [...lessons, added];
    }
    const sequence = lessons.slice(lessons.indexOf(start.id));
    const before = semesterContents(db, sequence);
    if (direction === "pull" && before[0].length > 0) throw new InvalidInputError("exam.errors.forecast.pullIntoFilled");
    const after = direction === "push" ? (sequence.length > 1 ? push(before, 0) : before) : sequence.length > 1 ? pull(before, 0) : before;
    const changed = applyContents(db, sequence, before, after);
    if (direction === "pull") {
      const last = lessons.at(-1);
      db.prepare("DELETE FROM forecast_lesson WHERE id = ?").run(last);
      placeLessons(db, lessons.slice(0, -1));
      return changed.filter((id) => id !== last);
    }
    return changed;
  });
}

/**
 * Writes a forecast as a whole (`set_lesson_plan`, D7; several-lesson-plans
 * D6): the lessons a week and both semesters' lessons, each `{ entries: [{
 * path, note } | { text } | { dueOf }] }`, a misplaced due element refused at
 * its entry (homework-due-element-and-matching D1). With `forecastId` they replace what that
 * forecast held, and `name` renames it when sent; with `curriculumId`,
 * `name` and `grade` instead a forecast of that curriculum and grade is
 * created. `grade` with `forecastId` gives the forecast another grade, which
 * is refused while a course uses it. All or nothing:
 * every refused part is a problem at its field. A semester sent without
 * lessons is left without lessons. Plan entries taken over from the old
 * forecast stay as they are. Answers the forecast.
 */
export function setForecast(db, { forecastId, curriculumId, name, grade } = {}, { lessonsPerWeek, firstSemester, secondSemester } = {}) {
  const given = (value) => value !== undefined && value !== null;
  if (given(forecastId) && given(curriculumId)) throw new InvalidInputError("exam.errors.forecast.target");
  if (!given(forecastId) && !given(curriculumId)) throw new InvalidInputError("exam.errors.forecast.target");
  if (given(curriculumId) && !given(name)) throw new InvalidInputError("exam.errors.forecast.nameNeeded");
  const existing = given(forecastId) ? forecastRow(db, forecastId) : null;
  const target = existing ? existing.curriculum_id : curriculumRow(db, curriculumId).id;
  const problems = [];
  const attempt = (field, fn) => {
    try {
      return fn();
    } catch (error) {
      if (!(error instanceof InvalidInputError || error instanceof NotFoundError)) throw error;
      problems.push(problemAt(field, error.key, error.params));
      return null;
    }
  };
  const checkedTitle = given(name) ? attempt("name", () => checkedName(name)) : null;
  // A new lesson plan needs its grade; one there keeps its own unless another is sent.
  const ofGrade = existing && !given(grade) ? existing.grade : attempt("grade", () => checkedForecastGrade(grade));
  if (existing && ofGrade !== null && ofGrade !== existing.grade && db.prepare("SELECT 1 FROM course WHERE forecast_id = ?").get(existing.id)) {
    problems.push(problemAt("grade", "exam.errors.forecast.gradeInUse", { name: existing.name }));
  }
  const perWeek = lessonsPerWeek === undefined ? null : attempt("lessonsPerWeek", () => checkedPerWeek(lessonsPerWeek));
  const semesters = [
    ["firstSemester", 1, firstSemester],
    ["secondSemester", 2, secondSemester],
  ].map(([field, semester, lessons]) => {
    if (!Array.isArray(lessons)) {
      problems.push(problemAt(field, "exam.errors.forecast.lessons"));
      return { field, semester, lessons: [] };
    }
    return {
      field,
      semester,
      lessons: lessons.map((lesson, index) =>
        Array.isArray(lesson?.entries)
          ? lesson.entries.map((entry, at) => attempt(`${field}[${index}].entries[${at}]`, () => checkedEntry(db, target, entry)))
          : (problems.push(problemAt(`${field}[${index}].entries`, "exam.errors.forecast.entry")), [])
      ),
    };
  });
  if (problems.length > 0) {
    const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.forecast.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
    error.problems = problems;
    throw error;
  }
  const id = inTransaction(db, () => {
    const forecastId = existing
      ? existing.id
      : uniqueName(checkedTitle, () => Number(db.prepare("INSERT INTO forecast (curriculum_id, name, grade) VALUES (?, ?, ?)").run(target, checkedTitle, ofGrade).lastInsertRowid));
    if (existing && checkedTitle !== null) uniqueName(checkedTitle, () => db.prepare("UPDATE forecast SET name = ? WHERE id = ?").run(checkedTitle, forecastId));
    if (existing) changeGrade(db, existing, ofGrade);
    if (perWeek !== null) db.prepare("UPDATE forecast SET per_week = ? WHERE id = ?").run(perWeek, forecastId);
    db.prepare("DELETE FROM forecast_lesson WHERE forecast_id = ?").run(forecastId);
    const insertLesson = db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, ?, ?)");
    const insertEntry = db.prepare("INSERT INTO forecast_entry (lesson_id, position, path, text, item_id) VALUES (?, ?, ?, ?, ?)");
    const roleOf = hasDueElements(db) ? db.prepare("UPDATE forecast_entry SET role = ? WHERE id = ?") : null;
    // Where each entry was sent, to name a misplaced due element at its field (D1).
    const fields = new Map();
    for (const { field, semester, lessons } of semesters) {
      lessons.forEach((entries, position) => {
        const lessonId = Number(insertLesson.run(forecastId, semester, position).lastInsertRowid);
        entries.forEach((entry, at) => {
          const id = Number(insertEntry.run(lessonId, at, entry.path, entry.text, entry.itemId).lastInsertRowid);
          if (entry.role) roleOf.run(entry.role, id);
          if (entry.setupId) nameSetup(db, id, entry.setupId);
          fields.set(id, `${field}[${position}].entries[${at}]`);
        });
      });
    }
    const misplaced = dueProblems(getForecast(db, forecastId)).map((problem) => problemAt(fields.get(problem.entryId), problem.key, problem.params));
    if (misplaced.length > 0) {
      const error = new InvalidInputError(misplaced.length === 1 ? misplaced[0].key : "exam.errors.forecast.refused", misplaced.length === 1 ? misplaced[0].params : { count: misplaced.length });
      error.problems = misplaced;
      throw error;
    }
    sweepSetups(db, target);
    return forecastId;
  });
  return getForecast(db, id);
}

/**
 * Edits single entries and lessons of forecast `forecastId` by a list of
 * operations, in order, all or nothing (`edit_lesson_plan`,
 * homework-from-lesson-plan D7), through the lesson plan page's own writes,
 * so every entry not removed keeps its id. Lessons are numbered from 1 per
 * semester, positions from 1 within a lesson or a semester, each as the
 * lesson plan stands when the operation runs. Operations (`op`):
 *
 * - `add` `{ semester, lesson, position?, path | text | dueOf | itemId, note? }` -
 *   `dueOf` a planned homework's due element (homework-due-element-and-matching D1),
 *   `itemId` an item of the curriculum, the way an online test is named
 *   (assessments-from-planning D11)
 * - `remove` `{ entryId }`
 * - `move` `{ entryId, semester, lesson, position? }`
 * - `note` `{ entryId, note }` - a page's note or a text's text
 * - `addLesson` `{ semester, position? }` - an empty lesson
 * - `removeLesson` `{ semester, lesson }` - with its entries
 *
 * Every refused operation is a problem at `operations[i]`; with one, nothing
 * is stored. Answers the forecast.
 */
export function editForecast(db, forecastId, operations) {
  forecastRow(db, forecastId);
  if (!Array.isArray(operations) || operations.length === 0) throw new InvalidInputError("exam.errors.forecast.operations");
  const problems = [];
  const lessonAt = (semester, number) => {
    const ids = lessonIds(db, forecastId, checkedSemester(semester));
    const id = Number.isInteger(number) && number >= 1 ? ids[number - 1] : undefined;
    if (id === undefined) throw new NotFoundError("exam.errors.forecast.noLesson");
    return id;
  };
  const ownEntry = (entryId) => {
    const row = entryRow(db, entryId);
    if (lessonRow(db, row.lesson_id).forecast_id !== forecastId) throw new NotFoundError("exam.errors.forecast.noEntry");
    return row;
  };
  const index = (position) => (position === undefined || position === null ? null : Number.isInteger(position) && position >= 1 ? position - 1 : Number.NaN);
  const run = (operation) => {
    switch (operation?.op) {
      case "add": {
        const at = index(operation.position);
        if (Number.isNaN(at)) throw new InvalidInputError("exam.errors.forecast.position");
        const { path, text, note, dueOf, itemId, setupId } = operation;
        const input = dueOf !== undefined ? { dueOf } : itemId !== undefined && itemId !== null ? { itemId } : setupId !== undefined && setupId !== null ? { setupId } : path !== undefined ? { path, note } : { text };
        return addForecastEntry(db, lessonAt(operation.semester, operation.lesson), { position: at, ...input });
      }
      case "remove":
        ownEntry(operation.entryId);
        return removeForecastEntry(db, operation.entryId);
      case "move": {
        ownEntry(operation.entryId);
        const at = index(operation.position);
        if (Number.isNaN(at)) throw new InvalidInputError("exam.errors.forecast.position");
        return moveForecast(db, forecastId, { kind: "entry", from: { id: operation.entryId }, to: { lessonId: lessonAt(operation.semester, operation.lesson), ...(at === null ? {} : { position: at }) } });
      }
      case "note": {
        const row = ownEntry(operation.entryId);
        return updateForecastEntry(db, operation.entryId, row.path !== null ? { note: operation.note ?? null } : { text: operation.note });
      }
      case "addLesson": {
        const at = index(operation.position);
        if (Number.isNaN(at)) throw new InvalidInputError("exam.errors.forecast.position");
        return addForecastLesson(db, forecastId, { semester: operation.semester, position: at });
      }
      case "removeLesson": {
        const id = lessonAt(operation.semester, operation.lesson);
        // Entry by entry, so that a planned homework takes its due element along (D1).
        for (let left = entryIds(db, id); left.length > 0; left = entryIds(db, id)) removeForecastEntry(db, left[0]);
        return removeForecastLesson(db, id);
      }
      default:
        throw new InvalidInputError("exam.errors.forecast.operation");
    }
  };
  inTransaction(db, () => {
    operations.forEach((operation, at) => {
      // Each operation on its own savepoint: a refused one leaves nothing behind for the next to see.
      db.exec("SAVEPOINT operation");
      try {
        run(operation);
        db.exec("RELEASE operation");
      } catch (error) {
        db.exec("ROLLBACK TO operation");
        db.exec("RELEASE operation");
        if (!(error instanceof InvalidInputError || error instanceof NotFoundError)) throw error;
        problems.push(problemAt(`operations[${at}]`, error.key, error.params));
      }
    });
    if (problems.length > 0) {
      const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.forecast.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
      error.problems = problems;
      throw error;
    }
  });
  return getForecast(db, forecastId);
}

// ------------------------------------------------------------------ laying out

/** The kind of a page that is a homework (`material-names`): its first entry in a forecast is a planned homework. */
export const homeworkKind = "HW";

/** A forecast's entries in its order: the first semester's lessons, then the second's. */
function entriesInOrder(forecast) {
  return forecast.semesters.flatMap((semester) => semester.lessons.flatMap((lesson) => lesson.entries));
}

/**
 * The planned graded work of a forecast (assessments-from-planning D1): a map
 * from an entry's id to its type - the first entry of a page of the kinds HW,
 * STST, MTST and PROJ, and of an online test, in the forecast's order. Every
 * later entry of the same is an entry as any other. Computed on read, nothing
 * is stored.
 */
export function plannedAssessments(forecast) {
  const seen = new Set();
  const planned = new Map();
  for (const entry of entriesInOrder(forecast)) {
    const key = entry.kind === "page" ? entry.path : entry.kind === "onlinetest" ? entry.setupId : null;
    if (key === null || seen.has(key)) continue;
    seen.add(key);
    const kind = entry.kind === "onlinetest" ? "onlinetest" : plannedKindOf(entry.path);
    if (kind) planned.set(entry.id, kind);
  }
  return planned;
}

/** The pages of a forecast's planned homework, in its order (homework-due-element-and-matching D7). */
export function plannedHomeworkPaths(forecast) {
  const planned = plannedAssessments(forecast);
  return entriesInOrder(forecast).filter((entry) => planned.get(entry.id) === "homework").map((entry) => entry.path);
}

/**
 * The due elements of a forecast by the page they name
 * (homework-due-element-and-matching D1, D2): the entry views, the first one
 * per page. Computed on read.
 */
export function dueElements(forecast) {
  const found = new Map();
  for (const entry of entriesInOrder(forecast)) if (entry.kind === "due" && !found.has(entry.dueOf)) found.set(entry.dueOf, entry);
  return found;
}

/**
 * Which entries of a forecast a plan covers (D2; homework-from-lesson-plan
 * D2). `planEntries` are `{ path, forecastEntryId }` of the whole plan, a task
 * brick's with its path null.
 *
 * 1. By lineage: a plan entry taken over from the forecast stores the lineage
 *    key of its forecast entry (D4) and covers the entry of that lineage, a
 *    page, a text or a planned homework alike. It is not counted in step 2.
 * 2. By count, for the pages of the plan not taken over: a page's *k*-th
 *    occurrence in the forecast's order, among the occurrences not covered in
 *    step 1, when the plan holds at least *k* such entries of that page. A
 *    planned homework takes its place in that count but is never covered by
 *    it; planned graded work of the other types is, as any page: logs from
 *    before hold those pages as entries (assessments-from-planning D4). A due
 *    element and an online test are no pages: only their lineage covers them
 *    (homework-due-element-and-matching D2).
 *
 * `created` are the lineage keys of the graded work the course created that
 * no entry of its plan names, a test above all. Answers the set of covered
 * forecast entry ids.
 */
export function coveredEntries(forecast, planEntries, created = []) {
  const pages = new Map();
  const taken = new Set(created);
  for (const entry of planEntries) {
    if (entry.forecastEntryId !== null && entry.forecastEntryId !== undefined) taken.add(entry.forecastEntryId);
    else if (entry.path) pages.set(entry.path, (pages.get(entry.path) ?? 0) + 1);
  }
  const planned = plannedAssessments(forecast);
  const seen = new Map();
  const covered = new Set();
  for (const entry of entriesInOrder(forecast)) {
    if (taken.has(lineageOf(entry))) {
      covered.add(entry.id);
      continue;
    }
    if (entry.kind !== "page") continue;
    const k = (seen.get(entry.path) ?? 0) + 1;
    seen.set(entry.path, k);
    if (k <= (pages.get(entry.path) ?? 0) && planned.get(entry.id) !== "homework") covered.add(entry.id);
  }
  return covered;
}

/**
 * The planned graded work of a forecast the course has already
 * (homework-from-lesson-plan D2, assessments-from-planning D4): those whose
 * page is in `handouts`, the handout paths of the course's graded work and
 * the pages it created work from or took out, or whose online test is in
 * `setups`, and that are not covered, with the due elements of those pages no
 * homework follows (`followed`, lineage keys). Answers their ids.
 */
export function handedOutEntries(forecast, handouts, covered = new Set(), followed = new Set(), setups = new Set()) {
  const paths = handouts instanceof Set ? handouts : new Set(handouts ?? []);
  const planned = plannedAssessments(forecast);
  const had = (entry) => planned.has(entry.id) && (entry.kind === "onlinetest" ? setups.has(entry.setupId) : paths.has(entry.path));
  // A due element of a page handed out goes with it, unless a homework follows it (homework-due-element-and-matching D3).
  const due = (entry) => entry.kind === "due" && paths.has(entry.dueOf) && !followed.has(lineageOf(entry));
  return new Set(entriesInOrder(forecast).filter((entry) => !covered.has(entry.id) && (had(entry) || due(entry))).map((entry) => entry.id));
}

/**
 * Lays a forecast onto a plan (D2), pure. `forecast` is `getForecast`'s
 * answer, `planEntries` every entry of the course's plan as `{ path,
 * forecastEntryId }`, and `open` per semester the keys of the plan's open
 * lessons in order of date and period. `handouts`, `setups` and `created` are
 * what the course has already (`handedOutEntries`, `coveredEntries`). Answers per semester
 * `{ semester, reached, upcoming, unfit, shown }`: `reached` the number of the
 * last forecast lesson with a covered entry (0 without one), `upcoming` the
 * number of forecast lessons after it, `unfit` how many of those with entries
 * find no open lesson, and `shown` a map from an open lesson's key to the
 * forecast lesson it shows. `unfitLessons` are the lessons `unfit` counts,
 * with their entries, and `leftBehind` the entries of the lessons up to the
 * one reached that the plan does not cover and the course does not pass over:
 * the class is past them (`coverage-forecast`). A shown lesson leaves out the planned graded work
 * the course has already, and marks each one it shows with `planned`, its
 * type; a lesson left without entries still takes its open lesson.
 * A due element takes its lesson's place like any entry, and is left out with
 * its handed-out page unless a homework follows it (`followed`, the lineage
 * keys of the course's homework's `due_entry_id`).
 *
 * `earlier(entry)` says whether an entry's page or online test is done
 * earlier in the course (course-done-earlier D3): such an entry is left out
 * of what is shown, and a lesson that holds nothing else but texts is passed
 * over - it takes no open lesson and counts neither as reached nor as
 * upcoming or unfit, as if the lesson plan did not hold it.
 *
 * `otherBlock(entry)` names the block of another grade that holds an entry's
 * page or online test while the course is not shown that block
 * (`courseScope`, subject-curriculum design, risks): such an entry is shown
 * as any entry, with that block as `otherBlock` and without `planned`, so no
 * graded work is created from it until the course takes the block in.
 */
export function layForecast(forecast, planEntries, open, { handouts = [], followed = new Set(), setups = new Set(), created = [], earlier = () => false, otherBlock = () => null } = {}) {
  const covered = coveredEntries(forecast, planEntries, created);
  const planned = plannedAssessments(forecast);
  const suppressed = handedOutEntries(forecast, handouts, covered, followed, setups);
  const shownAs = (entry) => {
    const block = otherBlock(entry);
    if (block) return { ...entry, otherBlock: block };
    return planned.has(entry.id) ? { ...entry, planned: planned.get(entry.id) } : entry;
  };
  const visible = (lesson) => ({
    ...lesson,
    entries: lesson.entries.filter((entry) => !suppressed.has(entry.id) && !earlier(entry)).map(shownAs),
  });
  const passed = (lesson) => lesson.entries.some(earlier) && lesson.entries.every((entry) => earlier(entry) || entry.kind === "text");
  return forecast.semesters.map(({ semester, lessons: all }) => {
    const lessons = all.filter((lesson) => !passed(lesson));
    let reached = 0;
    lessons.forEach((lesson, index) => {
      if (lesson.entries.some((entry) => covered.has(entry.id))) reached = index + 1;
    });
    const rest = lessons.slice(reached).map(visible);
    const keys = open[semester] ?? [];
    const shown = new Map();
    rest.slice(0, keys.length).forEach((lesson, index) => shown.set(keys[index], lesson));
    const unfitLessons = rest.slice(keys.length).filter((lesson) => lesson.entries.length > 0);
    const leftBehind = lessons.slice(0, reached).flatMap((lesson) => lesson.entries.filter((entry) => !covered.has(entry.id) && !earlier(entry)));
    return { semester, reached, upcoming: rest.length, unfit: unfitLessons.length, unfitLessons, leftBehind, shown };
  });
}
