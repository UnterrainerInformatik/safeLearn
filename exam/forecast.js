/**
 * The forecast of a curriculum (`lesson-forecast`, lesson-forecast design
 * D1, D2, D5): per semester an ordered row of lessons, each with entries as a
 * lesson of a plan has them - a page with a note, or a text - or none, a
 * lesson kept free. No dates, no periods, no teachers.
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
 * entry's lesson and position, never its id, so a plan entry taken over from
 * a text keeps naming it.
 */

import { inTransaction, InvalidInputError, NotFoundError, problemAt } from "./classes.js";
import { checkedNote, checkedPage, checkedText, pageView } from "./curriculum.js";
import { changedIndices, pull, push, rotate } from "./plan-moves.js";

/** Whether the database holds forecasts yet (migration 046). */
export function hasForecasts(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'forecast_lesson'").get());
}

/** The number of a curriculum's forecast lessons; 0 is no forecast. */
export function forecastSize(db, curriculumId) {
  if (curriculumId === null || curriculumId === undefined || !hasForecasts(db)) return 0;
  return db.prepare("SELECT COUNT(*) AS n FROM forecast_lesson WHERE curriculum_id = ?").get(curriculumId).n;
}

// ------------------------------------------------------------------ reading

function curriculumRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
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
  };
}

/**
 * The forecast of curriculum `id`: `{ curriculumId, name, perWeek,
 * semesters: [{ semester, lessons }] }`, both semesters always, each lesson
 * `{ id, number, entries }` numbered from 1 within its semester.
 */
export function getForecast(db, id) {
  const row = curriculumRow(db, id);
  const entries = db.prepare("SELECT * FROM forecast_entry WHERE lesson_id = ? ORDER BY position, id");
  const lessons = db.prepare("SELECT * FROM forecast_lesson WHERE curriculum_id = ? AND semester = ? ORDER BY position, id");
  return {
    curriculumId: row.id,
    name: row.name,
    perWeek: row.forecast_per_week,
    semesters: [1, 2].map((semester) => ({
      semester,
      lessons: lessons.all(id, semester).map((lesson, index) => ({ id: lesson.id, number: index + 1, entries: entries.all(lesson.id).map(forecastEntryView) })),
    })),
  };
}

/** The curriculum id a forecast lesson or entry belongs to, for the routes and Undo. */
export function curriculumOfForecastLesson(db, lessonId) {
  return lessonRow(db, lessonId).curriculum_id;
}
export function curriculumOfForecastEntry(db, entryId) {
  return lessonRow(db, entryRow(db, entryId).lesson_id).curriculum_id;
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
function lessonIds(db, curriculumId, semester) {
  return db.prepare("SELECT id FROM forecast_lesson WHERE curriculum_id = ? AND semester = ? ORDER BY position, id").all(curriculumId, semester).map((row) => row.id);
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

/** Sets how many lessons a teaching week of the forecast has. Changes no lesson. Answers the forecast. */
export function setForecastPerWeek(db, curriculumId, { perWeek } = {}) {
  curriculumRow(db, curriculumId);
  db.prepare("UPDATE curriculum SET forecast_per_week = ? WHERE id = ?").run(checkedPerWeek(perWeek), curriculumId);
  return getForecast(db, curriculumId);
}

/** Adds a lesson without entries at the end of a semester, or at `position`. Answers `{ forecast, lessonId }`. */
export function addForecastLesson(db, curriculumId, { semester, position } = {}) {
  curriculumRow(db, curriculumId);
  const checked = checkedSemester(semester);
  const lessonId = inTransaction(db, () => {
    const ids = lessonIds(db, curriculumId, checked);
    const at = position === undefined || position === null ? ids.length : position;
    if (!Number.isInteger(at) || at < 0 || at > ids.length) throw new InvalidInputError("exam.errors.forecast.position");
    const id = Number(db.prepare("INSERT INTO forecast_lesson (curriculum_id, semester, position) VALUES (?, ?, ?)").run(curriculumId, checked, ids.length).lastInsertRowid);
    ids.splice(at, 0, id);
    placeLessons(db, ids);
    return id;
  });
  return { forecast: getForecast(db, curriculumId), lessonId };
}

/** Removes a lesson without entries; the later ones close up. Answers the forecast. */
export function removeForecastLesson(db, lessonId) {
  const lesson = lessonRow(db, lessonId);
  if (entryIds(db, lessonId).length > 0) throw new InvalidInputError("exam.errors.forecast.lessonNotEmpty");
  inTransaction(db, () => {
    db.prepare("DELETE FROM forecast_lesson WHERE id = ?").run(lessonId);
    placeLessons(db, lessonIds(db, lesson.curriculum_id, lesson.semester));
  });
  return getForecast(db, lesson.curriculum_id);
}

/** Adds an entry to a lesson at `position` (the end without one): a page with a note, a text, or an item of the curriculum. Answers the entry. */
export function addForecastEntry(db, lessonId, { position, ...input } = {}) {
  const lesson = lessonRow(db, lessonId);
  const entry = checkedEntry(db, lesson.curriculum_id, input);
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
export function moveForecast(db, curriculumId, { kind, from, to } = {}) {
  curriculumRow(db, curriculumId);
  if (kind === "entry") {
    const row = entryRow(db, from?.id);
    const source = lessonRow(db, row.lesson_id);
    const target = lessonRow(db, to?.lessonId);
    if (source.curriculum_id !== curriculumId || target.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.forecast.noLesson");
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
    if (source.curriculum_id !== curriculumId || target.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.forecast.noLesson");
    if (source.semester !== target.semester) throw new InvalidInputError("exam.errors.forecast.otherSemester");
    const lessons = lessonIds(db, curriculumId, source.semester);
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
export function shiftForecast(db, curriculumId, { from, direction } = {}) {
  curriculumRow(db, curriculumId);
  if (!["push", "pull"].includes(direction)) throw new InvalidInputError("exam.errors.forecast.direction");
  const start = lessonRow(db, from?.lessonId);
  if (start.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.forecast.noLesson");
  return inTransaction(db, () => {
    let lessons = lessonIds(db, curriculumId, start.semester);
    if (direction === "push") {
      const added = Number(db.prepare("INSERT INTO forecast_lesson (curriculum_id, semester, position) VALUES (?, ?, ?)").run(curriculumId, start.semester, lessons.length).lastInsertRowid);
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
 * Writes a forecast as a whole (`set_forecast`, D7): the lessons a week and
 * both semesters' lessons, each `{ entries: [{ path, note } | { text }] }`,
 * replace what the curriculum held. All or nothing: every refused part is a
 * problem at its field. A semester sent without lessons is left without a
 * forecast. Plan entries taken over from the old forecast stay as they are.
 * Answers the forecast.
 */
export function setForecast(db, curriculumId, { lessonsPerWeek, firstSemester, secondSemester } = {}) {
  curriculumRow(db, curriculumId);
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
          ? lesson.entries.map((entry, at) => attempt(`${field}[${index}].entries[${at}]`, () => checkedEntry(db, curriculumId, entry)))
          : (problems.push(problemAt(`${field}[${index}].entries`, "exam.errors.forecast.entry")), [])
      ),
    };
  });
  if (problems.length > 0) {
    const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.forecast.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
    error.problems = problems;
    throw error;
  }
  inTransaction(db, () => {
    if (perWeek !== null) db.prepare("UPDATE curriculum SET forecast_per_week = ? WHERE id = ?").run(perWeek, curriculumId);
    db.prepare("DELETE FROM forecast_lesson WHERE curriculum_id = ?").run(curriculumId);
    const insertLesson = db.prepare("INSERT INTO forecast_lesson (curriculum_id, semester, position) VALUES (?, ?, ?)");
    const insertEntry = db.prepare("INSERT INTO forecast_entry (lesson_id, position, path, text, item_id) VALUES (?, ?, ?, ?, ?)");
    for (const { semester, lessons } of semesters) {
      lessons.forEach((entries, position) => {
        const lessonId = Number(insertLesson.run(curriculumId, semester, position).lastInsertRowid);
        entries.forEach((entry, at) => insertEntry.run(lessonId, at, entry.path, entry.text, entry.itemId));
      });
    }
  });
  return getForecast(db, curriculumId);
}

// ------------------------------------------------------------------ laying out

/**
 * Which entries of a forecast a plan covers (D2): a page's *k*-th occurrence
 * in the forecast's order - the first semester's lessons, then the second's -
 * when the plan holds at least *k* entries of that page; a text when a plan
 * entry was taken over from it. `planEntries` are `{ path, forecastEntryId }`
 * of the whole plan. Answers the set of covered forecast entry ids.
 */
export function coveredEntries(forecast, planEntries) {
  const pages = new Map();
  const taken = new Set();
  for (const entry of planEntries) {
    if (entry.path) pages.set(entry.path, (pages.get(entry.path) ?? 0) + 1);
    if (entry.forecastEntryId !== null && entry.forecastEntryId !== undefined) taken.add(entry.forecastEntryId);
  }
  const seen = new Map();
  const covered = new Set();
  for (const semester of forecast.semesters) {
    for (const lesson of semester.lessons) {
      for (const entry of lesson.entries) {
        if (entry.kind === "page") {
          const k = (seen.get(entry.path) ?? 0) + 1;
          seen.set(entry.path, k);
          if (k <= (pages.get(entry.path) ?? 0)) covered.add(entry.id);
        } else if (taken.has(entry.id)) {
          covered.add(entry.id);
        }
      }
    }
  }
  return covered;
}

/**
 * Lays a forecast onto a plan (D2), pure. `forecast` is `getForecast`'s
 * answer, `planEntries` every entry of the course's plan as `{ path,
 * forecastEntryId }`, and `open` per semester the keys of the plan's open
 * lessons in order of date and period. Answers per semester `{ semester,
 * reached, upcoming, unfit, shown }`: `reached` the number of the last
 * forecast lesson with a covered entry (0 without one), `upcoming` the number
 * of forecast lessons after it, `unfit` how many of those with entries find no
 * open lesson, and `shown` a map from an open lesson's key to the forecast
 * lesson it shows.
 */
export function layForecast(forecast, planEntries, open) {
  const covered = coveredEntries(forecast, planEntries);
  return forecast.semesters.map(({ semester, lessons }) => {
    let reached = 0;
    lessons.forEach((lesson, index) => {
      if (lesson.entries.some((entry) => covered.has(entry.id))) reached = index + 1;
    });
    const rest = lessons.slice(reached);
    const keys = open[semester] ?? [];
    const shown = new Map();
    rest.slice(0, keys.length).forEach((lesson, index) => shown.set(keys[index], lesson));
    const unfit = rest.slice(keys.length).filter((lesson) => lesson.entries.length > 0).length;
    return { semester, reached, upcoming: rest.length, unfit, shown };
  });
}
