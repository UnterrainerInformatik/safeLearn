/**
 * The forecasts of a curriculum (`lesson-forecast`, lesson-forecast design
 * D1, D2, D5; several-lesson-plans design D1-D4): a curriculum holds any
 * number of named forecasts, each per semester an ordered row of lessons,
 * each lesson with entries as a lesson of a plan has them - a page with a
 * note, or a text - or none, a lesson kept free. No dates, no periods, no
 * teachers. A course chooses one forecast of its curriculum
 * (`course.forecast_id`).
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
import { checkedNote, checkedPage, checkedText, pageView } from "./curriculum.js";
import { changedIndices, pull, push, rotate } from "./plan-moves.js";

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

/** A stored entry as the forecast shows it: a page with its name, kind, note, dead and link, or a text. */
export function forecastEntryView(row) {
  const page = row.path !== null;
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
 * The forecast `id`: `{ id, name, curriculum: { id, name }, perWeek,
 * semesters: [{ semester, lessons }] }`, both semesters always, each lesson
 * `{ id, number, entries }` numbered from 1 within its semester.
 */
export function getForecast(db, id) {
  const row = forecastRow(db, id);
  const curriculum = curriculumRow(db, row.curriculum_id);
  const entries = db.prepare("SELECT * FROM forecast_entry WHERE lesson_id = ? ORDER BY position, id");
  const lessons = db.prepare("SELECT * FROM forecast_lesson WHERE forecast_id = ? AND semester = ? ORDER BY position, id");
  return {
    id: row.id,
    name: row.name,
    curriculum: { id: curriculum.id, name: curriculum.name },
    perWeek: row.per_week,
    semesters: [1, 2].map((semester) => ({
      semester,
      lessons: lessons.all(id, semester).map((lesson, index) => ({ id: lesson.id, number: index + 1, entries: entries.all(lesson.id).map(forecastEntryView) })),
    })),
  };
}

/** The forecast a lesson or an entry belongs to, for the routes and Undo. */
export function forecastOfLesson(db, lessonId) {
  return lessonRow(db, lessonId).forecast_id;
}
export function forecastOfEntry(db, entryId) {
  return lessonRow(db, entryRow(db, entryId).lesson_id).forecast_id;
}

/** The forecasts of a curriculum by name, `{ id, name }`; none before migration 048. */
export function forecastsOfCurriculum(db, curriculumId) {
  if (!hasForecasts(db)) return [];
  return db
    .prepare("SELECT id, name FROM forecast WHERE curriculum_id = ? ORDER BY name COLLATE NOCASE, id")
    .all(curriculumId)
    .map((row) => ({ id: row.id, name: row.name }));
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
 * given: `{ id, name, curriculum: { id, name }, perWeek, lessons: { first,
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
  if (input?.itemId !== undefined && input.itemId !== null) {
    const item = Number.isInteger(input.itemId)
      ? db.prepare("SELECT i.* FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE i.id = ? AND b.curriculum_id = ?").get(input.itemId, curriculumId)
      : null;
    if (!item) throw new NotFoundError("exam.errors.curriculum.noItem");
    if (item.kind === "divider") throw new InvalidInputError("exam.errors.forecast.entry");
    return { path: item.path, text: item.text, itemId: item.id };
  }
  if (input?.path !== undefined && input.path !== null) {
    return { path: checkedPage(input.path, "exam.errors.forecast.path"), text: checkedNote(input.note, "exam.errors.forecast.note"), itemId: null };
  }
  if (input?.text !== undefined) return { path: null, text: checkedText(input.text, "exam.errors.forecast.text"), itemId: null };
  throw new InvalidInputError("exam.errors.forecast.entry");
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

/** Creates a forecast of curriculum `curriculumId` without lessons, 3 lessons a week. Answers it. */
export function createForecast(db, curriculumId, { name } = {}) {
  curriculumRow(db, curriculumId);
  const checked = checkedName(name);
  const id = uniqueName(checked, () => Number(db.prepare("INSERT INTO forecast (curriculum_id, name) VALUES (?, ?)").run(curriculumId, checked).lastInsertRowid));
  return getForecast(db, id);
}

/**
 * Copies forecast `id` under a new name into the same curriculum: its lessons
 * a week, lessons and entries with their notes. Each entry of the copy names
 * the root of its chain in `origin_id` (D4). Answers the copy.
 */
export function copyForecast(db, id, { name } = {}) {
  const source = forecastRow(db, id);
  const checked = checkedName(name);
  const copy = inTransaction(db, () => {
    const made = uniqueName(checked, () =>
      Number(db.prepare("INSERT INTO forecast (curriculum_id, name, per_week) VALUES (?, ?, ?)").run(source.curriculum_id, checked, source.per_week).lastInsertRowid)
    );
    const insertLesson = db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, ?, ?)");
    const insertEntry = db.prepare("INSERT INTO forecast_entry (lesson_id, position, path, text, item_id, origin_id) VALUES (?, ?, ?, ?, ?, ?)");
    const entries = db.prepare("SELECT * FROM forecast_entry WHERE lesson_id = ? ORDER BY position, id");
    for (const lesson of db.prepare("SELECT * FROM forecast_lesson WHERE forecast_id = ? ORDER BY semester, position, id").all(id)) {
      const lessonId = Number(insertLesson.run(made, lesson.semester, lesson.position).lastInsertRowid);
      for (const entry of entries.all(lesson.id)) insertEntry.run(lessonId, entry.position, entry.path, entry.text, entry.item_id, lineageOf(entry));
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
  });
  return { deleted: id, name: row.name, courses, count: all.length };
}

/** Sets how many lessons a teaching week of the forecast has. Changes no lesson. Answers the forecast. */
export function setForecastPerWeek(db, id, { perWeek } = {}) {
  forecastRow(db, id);
  db.prepare("UPDATE forecast SET per_week = ? WHERE id = ?").run(checkedPerWeek(perWeek), id);
  return getForecast(db, id);
}

/** Changes a forecast's name and/or its lessons a week, as sent. Answers the forecast. */
export function updateForecast(db, id, { name, perWeek } = {}) {
  forecastRow(db, id);
  const values = { name: name === undefined ? null : checkedName(name), perWeek: perWeek === undefined ? null : checkedPerWeek(perWeek) };
  inTransaction(db, () => {
    if (values.name !== null) uniqueName(values.name, () => db.prepare("UPDATE forecast SET name = ? WHERE id = ?").run(values.name, id));
    if (values.perWeek !== null) db.prepare("UPDATE forecast SET per_week = ? WHERE id = ?").run(values.perWeek, id);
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
    ids.splice(at, 0, id);
    placeEntries(db, ids, lessonId);
    return forecastEntryView(db.prepare("SELECT * FROM forecast_entry WHERE id = ?").get(id));
  });
}

/** Changes an entry's note (a page) or text (a text). Answers it. */
export function updateForecastEntry(db, entryId, { note, text } = {}) {
  const row = entryRow(db, entryId);
  const value = row.path !== null ? checkedNote(note ?? text, "exam.errors.forecast.note") : checkedText(text ?? note, "exam.errors.forecast.text");
  db.prepare("UPDATE forecast_entry SET text = ? WHERE id = ?").run(value, entryId);
  return forecastEntryView(db.prepare("SELECT * FROM forecast_entry WHERE id = ?").get(entryId));
}

/** Removes an entry; the others of its lesson close up. */
export function removeForecastEntry(db, entryId) {
  const row = entryRow(db, entryId);
  inTransaction(db, () => {
    db.prepare("DELETE FROM forecast_entry WHERE id = ?").run(entryId);
    placeEntries(db, entryIds(db, row.lesson_id), row.lesson_id);
  });
  return { removed: entryId };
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
    return inTransaction(db, () => applyContents(db, lessons, before, after));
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
 * path, note } | { text }] }`. With `forecastId` they replace what that
 * forecast held, and `name` renames it when sent; with `curriculumId` and
 * `name` instead a forecast of that curriculum is created. All or nothing:
 * every refused part is a problem at its field. A semester sent without
 * lessons is left without lessons. Plan entries taken over from the old
 * forecast stay as they are. Answers the forecast.
 */
export function setForecast(db, { forecastId, curriculumId, name } = {}, { lessonsPerWeek, firstSemester, secondSemester } = {}) {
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
  const perWeek = lessonsPerWeek === undefined ? null : attempt("lessonsPerWeek", () => checkedPerWeek(lessonsPerWeek));
  const semesters = [
    ["firstSemester", 1, firstSemester],
    ["secondSemester", 2, secondSemester],
  ].map(([field, semester, lessons]) => {
    if (!Array.isArray(lessons)) {
      problems.push(problemAt(field, "exam.errors.forecast.lessons"));
      return { semester, lessons: [] };
    }
    return {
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
      : uniqueName(checkedTitle, () => Number(db.prepare("INSERT INTO forecast (curriculum_id, name) VALUES (?, ?)").run(target, checkedTitle).lastInsertRowid));
    if (existing && checkedTitle !== null) uniqueName(checkedTitle, () => db.prepare("UPDATE forecast SET name = ? WHERE id = ?").run(checkedTitle, forecastId));
    if (perWeek !== null) db.prepare("UPDATE forecast SET per_week = ? WHERE id = ?").run(perWeek, forecastId);
    db.prepare("DELETE FROM forecast_lesson WHERE forecast_id = ?").run(forecastId);
    const insertLesson = db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, ?, ?)");
    const insertEntry = db.prepare("INSERT INTO forecast_entry (lesson_id, position, path, text, item_id) VALUES (?, ?, ?, ?, ?)");
    for (const { semester, lessons } of semesters) {
      lessons.forEach((entries, position) => {
        const lessonId = Number(insertLesson.run(forecastId, semester, position).lastInsertRowid);
        entries.forEach((entry, at) => insertEntry.run(lessonId, at, entry.path, entry.text, entry.itemId));
      });
    }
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
 * - `add` `{ semester, lesson, position?, path | text, note? }`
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
        const { path, text, note } = operation;
        return addForecastEntry(db, lessonAt(operation.semester, operation.lesson), { position: at, ...(path !== undefined ? { path, note } : { text }) });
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
        db.prepare("DELETE FROM forecast_entry WHERE lesson_id = ?").run(id);
        return removeForecastLesson(db, id);
      }
      default:
        throw new InvalidInputError("exam.errors.forecast.operation");
    }
  };
  db.exec("BEGIN");
  try {
    operations.forEach((operation, at) => {
      try {
        run(operation);
      } catch (error) {
        if (!(error instanceof InvalidInputError || error instanceof NotFoundError)) throw error;
        problems.push(problemAt(`operations[${at}]`, error.key, error.params));
      }
    });
    if (problems.length > 0) {
      const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.forecast.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
      error.problems = problems;
      throw error;
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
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
 * The planned homework of a forecast (homework-from-lesson-plan D1): the ids
 * of the entries that are the first entry of a page of the kind HW in the
 * forecast's order. Every later entry of the same page is a page as any other.
 * Computed on read, nothing is stored.
 */
export function plannedHomework(forecast) {
  const seen = new Set();
  const planned = new Set();
  for (const entry of entriesInOrder(forecast)) {
    if (entry.kind !== "page" || seen.has(entry.path)) continue;
    seen.add(entry.path);
    if (entry.materialKind === homeworkKind) planned.add(entry.id);
  }
  return planned;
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
 *    it.
 *
 * Answers the set of covered forecast entry ids.
 */
export function coveredEntries(forecast, planEntries) {
  const pages = new Map();
  const taken = new Set();
  for (const entry of planEntries) {
    if (entry.forecastEntryId !== null && entry.forecastEntryId !== undefined) taken.add(entry.forecastEntryId);
    else if (entry.path) pages.set(entry.path, (pages.get(entry.path) ?? 0) + 1);
  }
  const planned = plannedHomework(forecast);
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
    if (k <= (pages.get(entry.path) ?? 0) && !planned.has(entry.id)) covered.add(entry.id);
  }
  return covered;
}

/**
 * The planned homework of a forecast handed out already (homework-from-lesson-plan
 * D2): those whose page is in `handouts`, the handout paths of the course's
 * homework, and that are not covered. Answers their ids.
 */
export function handedOutEntries(forecast, handouts, covered = new Set()) {
  const paths = handouts instanceof Set ? handouts : new Set(handouts ?? []);
  const planned = plannedHomework(forecast);
  return new Set(entriesInOrder(forecast).filter((entry) => planned.has(entry.id) && !covered.has(entry.id) && paths.has(entry.path)).map((entry) => entry.id));
}

/**
 * Lays a forecast onto a plan (D2), pure. `forecast` is `getForecast`'s
 * answer, `planEntries` every entry of the course's plan as `{ path,
 * forecastEntryId }`, and `open` per semester the keys of the plan's open
 * lessons in order of date and period. `handouts` are the handout paths of
 * the course's homework (homework-from-lesson-plan D2). Answers per semester
 * `{ semester, reached, upcoming, unfit, shown }`: `reached` the number of the
 * last forecast lesson with a covered entry (0 without one), `upcoming` the
 * number of forecast lessons after it, `unfit` how many of those with entries
 * find no open lesson, and `shown` a map from an open lesson's key to the
 * forecast lesson it shows. A shown lesson leaves out the planned homework
 * handed out already, and marks each planned homework it shows with
 * `planned: true`; a lesson left without entries still takes its open lesson.
 */
export function layForecast(forecast, planEntries, open, { handouts = [] } = {}) {
  const covered = coveredEntries(forecast, planEntries);
  const planned = plannedHomework(forecast);
  const suppressed = handedOutEntries(forecast, handouts, covered);
  const visible = (lesson) => ({
    ...lesson,
    entries: lesson.entries.filter((entry) => !suppressed.has(entry.id)).map((entry) => (planned.has(entry.id) ? { ...entry, planned: true } : entry)),
  });
  return forecast.semesters.map(({ semester, lessons }) => {
    let reached = 0;
    lessons.forEach((lesson, index) => {
      if (lesson.entries.some((entry) => covered.has(entry.id))) reached = index + 1;
    });
    const rest = lessons.slice(reached).map(visible);
    const keys = open[semester] ?? [];
    const shown = new Map();
    rest.slice(0, keys.length).forEach((lesson, index) => shown.set(keys[index], lesson));
    const unfit = rest.slice(keys.length).filter((lesson) => lesson.entries.length > 0).length;
    return { semester, reached, upcoming: rest.length, unfit, shown };
  });
}
