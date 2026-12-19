/**
 * Time off of the school, a class or a course (`school-calendar`,
 * school-calendar design D1-D4, D8): reading what a level sees, the one write
 * that marks or clears a rectangle of dates and periods on one level, naming
 * an entry, filling in the holidays, and the dated lessons of a class or
 * course with whether they are cancelled.
 *
 * A level is named by a target: `{ yearId }` (the school's), `{ classId }` or
 * `{ courseId }`. Who may read or change which level is decided by the caller
 * (`routes-calendar.js`, the MCP tools) through `checkAccess` here.
 *
 * The rectangle arithmetic is pure and exported for the unit checks: an entry
 * is `{ fromDate, toDate, fromPeriod, toPeriod, kind, code, label }`, periods
 * `null` for an open bound ("from the first", "to the last").
 */

import { addDays, holidaysOf, regions } from "./holidays.js";
import {
  asRefusal,
  ConflictError,
  courseLessons,
  ForbiddenError,
  getCourse,
  getYear,
  inTransaction,
  InvalidInputError,
  listCourses,
  NotFoundError,
  seesClass,
  validDate,
} from "./classes.js";
import { offAt, weekdayOf } from "./client/periods.js";

export const kinds = Object.freeze(["holiday", "vacation", "free"]);

/** The longest stretch of dated lessons one call answers (design D8). */
export const maxLessonDays = 366;

const levelOrder = { school: 0, class: 1, course: 2 };

function entryFromRow(row) {
  return {
    id: row.id,
    level: row.course_id !== null ? "course" : row.class_id !== null ? "class" : "school",
    yearId: row.school_year_id,
    classId: row.class_id,
    courseId: row.course_id,
    fromDate: row.from_date,
    toDate: row.to_date,
    fromPeriod: row.from_period,
    toPeriod: row.to_period,
    kind: row.kind,
    code: row.code,
    label: row.label,
  };
}

const byDate = (a, b) =>
  a.fromDate.localeCompare(b.fromDate) || (a.fromPeriod ?? -1) - (b.fromPeriod ?? -1) || levelOrder[a.level] - levelOrder[b.level] || (a.id ?? 0) - (b.id ?? 0);

/**
 * The level a target names, with its year, class and course: `{ level, year,
 * classId, courseId, course? }`. Refused as not found for a missing record.
 */
export function resolveTarget(db, target = {}) {
  const { yearId, classId, courseId } = target;
  const given = [yearId, classId, courseId].filter((value) => value !== undefined && value !== null);
  if (given.length !== 1) throw new InvalidInputError("exam.errors.calendar.oneLevel");
  if (courseId !== undefined && courseId !== null) {
    const course = getCourse(db, courseId);
    return { level: "course", year: course.year, classId: course.classId, courseId: course.id, course };
  }
  if (classId !== undefined && classId !== null) {
    const row = db.prepare("SELECT * FROM class WHERE id = ?").get(classId);
    if (!row) throw new NotFoundError("exam.errors.classes.noClass", { id: classId });
    return { level: "class", year: getYear(db, row.school_year_id), classId: row.id, courseId: null, className: row.name };
  }
  return { level: "school", year: getYear(db, yearId), classId: null, courseId: null };
}

/**
 * Whether a request may read or change the level `resolved` names (design
 * D5): the school's is read by every teacher and changed by an admin; a
 * class's or course's is read and changed by whoever sees the class, and is
 * not found for anyone else. `scope` is `classScope`'s answer.
 */
export function checkAccess(resolved, { scope, admin }, { write = false } = {}) {
  if (resolved.level === "school") {
    if (write && !admin) throw new ForbiddenError("exam.errors.calendar.schoolAdminOnly");
    return;
  }
  if (!seesClass(scope, resolved.classId)) {
    throw resolved.level === "course"
      ? new NotFoundError("exam.errors.classes.noCourse", { id: resolved.courseId })
      : new NotFoundError("exam.errors.classes.noClass", { id: resolved.classId });
  }
}

/** The rows of exactly the level `resolved` names. */
function levelRows(db, resolved) {
  if (resolved.level === "course") return db.prepare("SELECT * FROM time_off WHERE course_id = ? ORDER BY id").all(resolved.courseId);
  if (resolved.level === "class") return db.prepare("SELECT * FROM time_off WHERE class_id = ? ORDER BY id").all(resolved.classId);
  return db.prepare("SELECT * FROM time_off WHERE school_year_id = ? AND class_id IS NULL AND course_id IS NULL ORDER BY id").all(resolved.year.id);
}

/** The entries of exactly the level `resolved` names, in order of date. */
export function levelEntries(db, resolved) {
  return levelRows(db, resolved).map(entryFromRow).sort(byDate);
}

/**
 * The time off the level `target` sees, each entry with its `level` (design
 * D4): a year sees the school's; a class the school's, its own and those of
 * its courses; a course the school's, its class's and its own.
 */
export function calendarOf(db, target) {
  const resolved = target.level ? target : resolveTarget(db, target);
  const school = "school_year_id = ? AND class_id IS NULL AND course_id IS NULL";
  let rows;
  if (resolved.level === "school") {
    rows = db.prepare(`SELECT * FROM time_off WHERE ${school}`).all(resolved.year.id);
  } else if (resolved.level === "class") {
    rows = db
      .prepare(`SELECT * FROM time_off WHERE (${school}) OR class_id = ? OR course_id IN (SELECT id FROM course WHERE class_id = ?)`)
      .all(resolved.year.id, resolved.classId, resolved.classId);
  } else {
    rows = db.prepare(`SELECT * FROM time_off WHERE (${school}) OR class_id = ? OR course_id = ?`).all(resolved.year.id, resolved.classId, resolved.courseId);
  }
  return rows.map(entryFromRow).sort(byDate);
}

/** The time off a course sees, for `getCourse` and the test detail (`timeOff`). */
export function courseTimeOff(db, courseId) {
  if (!hasTimeOff(db)) return [];
  return calendarOf(db, { courseId });
}

/** Whether the database holds time off yet (migration 044). */
export function hasTimeOff(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'time_off'").get());
}

// ----------------------------------------------------------- the arithmetic

const whole = (entry) => entry.fromPeriod === null && entry.toPeriod === null;
const low = (bound) => bound ?? -Infinity;
const high = (bound) => bound ?? Infinity;

/** True when no Monday to Friday lies strictly between the dates `a` and `b` (`a` < `b`). */
function noWeekdayBetween(a, b) {
  for (let day = addDays(a, 1); day < b; day = addDays(day, 1)) if (weekdayOf(day) <= 5) return false;
  return true;
}

/**
 * Period bounds as stored: a bound at the first or last of `periods` is open,
 * so a range over every period of a day is the whole day. Without periods the
 * bounds stay as they are.
 */
export function normalizeBounds(entry, periods) {
  if (periods.length === 0 || whole(entry)) return entry;
  const first = periods[0].n;
  const last = periods[periods.length - 1].n;
  return { ...entry, fromPeriod: entry.fromPeriod !== null && entry.fromPeriod <= first ? null : entry.fromPeriod, toPeriod: entry.toPeriod !== null && entry.toPeriod >= last ? null : entry.toPeriod };
}

/**
 * What is left of `entry` once the rectangle `rect` (dates × periods) is taken
 * out of it (design D2): up to four pieces - the days before, the days after,
 * and on a single day the periods before and after - each keeping the entry's
 * kind, code and name. `periods` are the school's, in order.
 */
export function subtract(entry, rect, periods) {
  if (rect.toDate < entry.fromDate || rect.fromDate > entry.toDate) return [entry];
  const pieces = [];
  if (entry.fromDate < rect.fromDate) pieces.push({ ...entry, fromDate: entry.fromDate, toDate: addDays(rect.fromDate, -1) });
  if (!whole(rect)) {
    // `rect` lies on one date, within the entry's dates.
    const day = rect.fromDate;
    const overlaps = low(rect.fromPeriod) <= high(entry.toPeriod) && low(entry.fromPeriod) <= high(rect.toPeriod);
    if (!overlaps) {
      pieces.push({ ...entry, fromDate: day, toDate: day });
    } else {
      const before = rect.fromPeriod === null ? undefined : [...periods].reverse().find((period) => period.n < rect.fromPeriod && period.n >= low(entry.fromPeriod));
      const after = rect.toPeriod === null ? undefined : periods.find((period) => period.n > rect.toPeriod && period.n <= high(entry.toPeriod));
      if (before) pieces.push(normalizeBounds({ ...entry, fromDate: day, toDate: day, fromPeriod: entry.fromPeriod, toPeriod: before.n }, periods));
      if (after) pieces.push(normalizeBounds({ ...entry, fromDate: day, toDate: day, fromPeriod: after.n, toPeriod: entry.toPeriod }, periods));
    }
  }
  if (entry.toDate > rect.toDate) pieces.push({ ...entry, fromDate: addDays(rect.toDate, 1), toDate: entry.toDate });
  return pieces;
}

/**
 * `entries` with the whole-day ones that touch or overlap and agree in kind,
 * code and name merged into one (design D2, step 3). Two touch when no Monday
 * to Friday lies between them, so a Friday and the next Monday merge. An
 * entry that is not merged keeps its id.
 */
export function mergeTouching(entries) {
  const keyOf = (entry) => JSON.stringify([entry.kind, entry.code, entry.label]);
  const partial = entries.filter((entry) => !whole(entry));
  const merged = [];
  for (const entry of entries.filter(whole).sort((a, b) => a.fromDate.localeCompare(b.fromDate))) {
    const previous = merged.findLast((candidate) => keyOf(candidate) === keyOf(entry));
    if (previous && (entry.fromDate <= previous.toDate || noWeekdayBetween(previous.toDate, entry.fromDate))) {
      const index = merged.indexOf(previous);
      merged[index] = { ...previous, id: undefined, toDate: entry.toDate > previous.toDate ? entry.toDate : previous.toDate };
    } else {
      merged.push(entry);
    }
  }
  return [...merged, ...partial];
}

/** The contents of an entry, without its id and level, to compare by. */
const contentOf = (entry) => JSON.stringify([entry.fromDate, entry.toDate, entry.fromPeriod, entry.toPeriod, entry.kind, entry.code, entry.label]);

// ------------------------------------------------------------------ writes

/** A name as stored: trimmed, control characters as spaces, null for none; refused over 60 characters. */
export function checkedLabel(label) {
  if (label === undefined || label === null) return null;
  if (typeof label !== "string") throw new InvalidInputError("exam.errors.calendar.label");
  const name = label.replace(/\p{Cc}+/gu, " ").trim();
  if ([...name].length > 60) throw new InvalidInputError("exam.errors.calendar.label");
  return name || null;
}

/** A period bound: null, or the number of one of `periods`. */
function checkedPeriod(value, periods) {
  if (value === undefined || value === null) return null;
  if (!periods.some((period) => period.n === value)) throw new InvalidInputError("exam.errors.calendar.unknownPeriod", { period: String(value) });
  return value;
}

/**
 * The rectangle a change names, checked against the year and the school's
 * periods, with each refusal of the spec under its own key.
 */
export function checkedRange(year, { from, to = from, fromPeriod = null, toPeriod = null } = {}, periods) {
  validDate(from, "exam.errors.calendar.dateFormat");
  validDate(to, "exam.errors.calendar.dateFormat");
  if (to < from) throw new InvalidInputError("exam.errors.calendar.dateOrder");
  if (from < year.startsOn || to > year.endsOn) throw new InvalidInputError("exam.errors.calendar.outsideYear", { name: year.name });
  const bounded = (fromPeriod ?? null) !== null || (toPeriod ?? null) !== null;
  if (bounded && periods.length === 0) throw new InvalidInputError("exam.errors.calendar.noPeriods");
  if (bounded && from !== to) throw new InvalidInputError("exam.errors.calendar.periodsSingleDate");
  const rect = { fromDate: from, toDate: to, fromPeriod: checkedPeriod(fromPeriod, periods), toPeriod: checkedPeriod(toPeriod, periods) };
  if (rect.fromPeriod !== null && rect.toPeriod !== null && rect.fromPeriod > rect.toPeriod) throw new InvalidInputError("exam.errors.calendar.periodOrder");
  return normalizeBounds(rect, periods);
}

/**
 * A kind as stored for the level `resolved` (school-calendar design D2):
 * free without one; any of `kinds` on the school's level, only free below.
 */
export function checkedKind(kind, resolved) {
  if (kind === undefined || kind === null) return "free";
  if (!kinds.includes(kind)) throw new InvalidInputError("exam.errors.calendar.kind");
  if (kind !== "free" && resolved.level !== "school") throw new InvalidInputError("exam.errors.calendar.kindBelowSchool");
  return kind;
}

/** Refuses a change in a closed year. */
function checkOpen(year) {
  if (year.closed) throw new ConflictError("exam.errors.years.closed");
}

/**
 * Brings the rows of the level `resolved` to `entries`: a row whose contents
 * are among them stays as it is, with its id; the others go, and what is new
 * is inserted. Runs inside the caller's transaction.
 */
function writeLevel(db, resolved, entries) {
  const rows = levelRows(db, resolved).map(entryFromRow);
  const wanted = entries.map(contentOf);
  const kept = new Set();
  for (const row of rows) {
    const index = wanted.findIndex((content, at) => content === contentOf(row) && !kept.has(at));
    if (index >= 0) kept.add(index);
    else db.prepare("DELETE FROM time_off WHERE id = ?").run(row.id);
  }
  const insert = db.prepare(
    "INSERT INTO time_off (school_year_id, class_id, course_id, from_date, to_date, from_period, to_period, kind, code, label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  );
  entries.forEach((entry, at) => {
    if (kept.has(at)) return;
    insert.run(resolved.year.id, resolved.level === "class" ? resolved.classId : null, resolved.courseId, entry.fromDate, entry.toDate, entry.fromPeriod, entry.toPeriod, entry.kind, entry.code, entry.label);
  });
}

/**
 * Marks a rectangle off or clears it on the level `resolved` (design D2), in
 * one transaction: the rectangle is taken out of every entry of that level,
 * with `off` one entry of the kind `kind` (free without one, `checkedKind`)
 * and the name `label` is put in, and
 * whole-day entries that touch and agree are merged. Entries of other levels
 * are never changed. Idempotent. Answers the level's entries afterwards.
 */
export function setTimeOff(db, resolved, { from, to, fromPeriod, toPeriod, off, label, kind } = {}, periods) {
  if (typeof off !== "boolean") throw new InvalidInputError("exam.errors.calendar.off");
  checkOpen(resolved.year);
  const rect = checkedRange(resolved.year, { from, to, fromPeriod, toPeriod }, periods);
  const name = checkedLabel(label);
  const markedKind = checkedKind(kind, resolved);
  try {
    inTransaction(db, () => {
      const current = levelEntries(db, resolved);
      let next = current.flatMap((entry) => subtract(entry, rect, periods));
      if (off) next.push({ ...rect, kind: markedKind, code: null, label: name });
      next = mergeTouching(next);
      writeLevel(db, resolved, next);
    });
  } catch (error) {
    throw asRefusal(error);
  }
  return levelEntries(db, resolved);
}

/** The entry `id` with its level resolved, or not found. */
export function timeOffEntry(db, id) {
  const row = db.prepare("SELECT * FROM time_off WHERE id = ?").get(id);
  if (!row) throw new NotFoundError("exam.errors.calendar.noEntry");
  const entry = entryFromRow(row);
  const resolved = resolveTarget(db, entry.level === "course" ? { courseId: entry.courseId } : entry.level === "class" ? { classId: entry.classId } : { yearId: entry.yearId });
  return { entry, resolved };
}

/** Names the entry `id` (`label` empty for none); answers it. */
export function renameTimeOff(db, id, label) {
  const { resolved } = timeOffEntry(db, id);
  checkOpen(resolved.year);
  const name = checkedLabel(label);
  try {
    db.prepare("UPDATE time_off SET label = ? WHERE id = ?").run(name, id);
  } catch (error) {
    throw asRefusal(error);
  }
  return entryFromRow(db.prepare("SELECT * FROM time_off WHERE id = ?").get(id));
}

/**
 * Sets the kind of the entry `id` (`checkedKind`: any of the three on the
 * school's level, only free below); its code, dates and name stay. Answers it.
 */
export function setTimeOffKind(db, id, kind) {
  const { resolved } = timeOffEntry(db, id);
  checkOpen(resolved.year);
  if (kind === undefined || kind === null) throw new InvalidInputError("exam.errors.calendar.kind");
  const checked = checkedKind(kind, resolved);
  try {
    db.prepare("UPDATE time_off SET kind = ? WHERE id = ?").run(checked, id);
  } catch (error) {
    throw asRefusal(error);
  }
  return entryFromRow(db.prepare("SELECT * FROM time_off WHERE id = ?").get(id));
}

/**
 * The entries filling in adds to the school's `current` ones
 * (calendar-refill-and-kinds design D1): for each `computed` entry, the runs
 * of consecutive days on which no entry of `current` lies, wholly or in part,
 * each with the computed kind and code, and with the name the school's
 * remaining entries of that code agree on (none when they disagree or none is
 * left). Pure, for the unit checks.
 */
export function missingHolidayRuns(current, computed) {
  const held = (day) => current.some((entry) => entry.fromDate <= day && day <= entry.toDate);
  const runs = [];
  for (const entry of computed) {
    const labels = new Set(current.filter((other) => other.code === entry.code).map((other) => other.label));
    const label = labels.size === 1 ? [...labels][0] : null;
    let run = null;
    for (let day = entry.fromDate; day <= entry.toDate; day = addDays(day, 1)) {
      if (held(day)) {
        run = null;
      } else if (run) {
        run.toDate = day;
      } else {
        run = { fromDate: day, toDate: day, fromPeriod: null, toPeriod: null, kind: entry.kind, code: entry.code, label };
        runs.push(run);
      }
    }
  }
  return runs;
}

/**
 * Fills in the holidays of the year `yearId`'s federal state (`holidaysOf`)
 * as the school's time off, by day (calendar-refill-and-kinds design D1):
 * `missingHolidayRuns` are added and merged with the pieces they touch;
 * every entry the school holds stays as it is, and a complete year is not
 * written at all. Inside the caller's transaction; `fillHolidays` is the
 * checked way in, `createYear` the other caller.
 */
export function fillYearHolidays(db, yearId, { outside = null } = {}) {
  const year = getYear(db, yearId);
  const resolved = { level: "school", year, classId: null, courseId: null };
  const current = levelEntries(db, resolved);
  // With `outside` (`{ from, to }`, a year's former dates): only the days the year gained (lesson-log-tasks D10).
  const runs = missingHolidayRuns(current, holidaysOf(year, year.region)).flatMap((run) => (outside ? outsideOf(run, outside) : [run]));
  if (runs.length === 0) return;
  writeLevel(db, resolved, mergeTouching([...current, ...runs]));
}

/** The parts of a whole-day `run` before `from` and after `to`. */
function outsideOf(run, { from, to }) {
  const parts = [];
  if (run.fromDate < from) parts.push({ ...run, toDate: run.toDate < from ? run.toDate : addDays(from, -1) });
  if (run.toDate > to) parts.push({ ...run, fromDate: run.fromDate > to ? run.fromDate : addDays(to, 1) });
  return parts;
}

/**
 * Sets the federal state of the year `yearId` - unless `region` is undefined,
 * which keeps the stored one - and fills in its holidays (`fillYearHolidays`):
 * every computed day the school holds nothing on is added, every other entry
 * stays as it is. Answers the school's entries.
 */
export function fillHolidays(db, yearId, region = undefined) {
  const year = getYear(db, yearId);
  checkOpen(year);
  if (region !== undefined && region !== null && !regions.includes(region)) throw new InvalidInputError("exam.errors.calendar.region");
  try {
    inTransaction(db, () => {
      if (region !== undefined) db.prepare("UPDATE school_year SET region = ? WHERE id = ?").run(region, yearId);
      fillYearHolidays(db, yearId);
    });
  } catch (error) {
    throw asRefusal(error);
  }
  return levelEntries(db, resolveTarget(db, { yearId }));
}

// ------------------------------------------------------------------ events

/** The kinds of event (`calendar-events`, design D1), fixed in code. */
export const eventKinds = Object.freeze(["matura-written", "matura-oral", "grade-deadline", "other"]);

function eventFromRow(row) {
  return {
    id: row.id,
    level: row.course_id !== null ? "course" : row.class_id !== null ? "class" : "school",
    yearId: row.school_year_id,
    classId: row.class_id,
    courseId: row.course_id,
    fromDate: row.from_date,
    toDate: row.to_date,
    kind: row.kind,
    label: row.label,
  };
}

const eventsByDate = (a, b) =>
  a.fromDate.localeCompare(b.fromDate) || levelOrder[a.level] - levelOrder[b.level] || eventKinds.indexOf(a.kind) - eventKinds.indexOf(b.kind) || (a.id ?? 0) - (b.id ?? 0);

/** Whether the database holds events yet (migration 047). */
export function hasEvents(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'calendar_event'").get());
}

/** The event rows of exactly the level `resolved` names. */
function eventLevelRows(db, resolved) {
  if (resolved.level === "course") return db.prepare("SELECT * FROM calendar_event WHERE course_id = ? ORDER BY id").all(resolved.courseId);
  if (resolved.level === "class") return db.prepare("SELECT * FROM calendar_event WHERE class_id = ? ORDER BY id").all(resolved.classId);
  return db.prepare("SELECT * FROM calendar_event WHERE school_year_id = ? AND class_id IS NULL AND course_id IS NULL ORDER BY id").all(resolved.year.id);
}

/** The events of exactly the level `resolved` names, in order of date. */
export function levelEvents(db, resolved) {
  if (!hasEvents(db)) return [];
  return eventLevelRows(db, resolved).map(eventFromRow).sort(eventsByDate);
}

/**
 * The events the level `target` sees, each with its `level` (design D2), as
 * `calendarOf` answers time off: a year sees the school's; a class the
 * school's, its own and those of its courses; a course the school's, its
 * class's and its own.
 */
export function calendarEventsOf(db, target) {
  if (!hasEvents(db)) return [];
  const resolved = target.level ? target : resolveTarget(db, target);
  const school = "school_year_id = ? AND class_id IS NULL AND course_id IS NULL";
  let rows;
  if (resolved.level === "school") {
    rows = db.prepare(`SELECT * FROM calendar_event WHERE ${school}`).all(resolved.year.id);
  } else if (resolved.level === "class") {
    rows = db
      .prepare(`SELECT * FROM calendar_event WHERE (${school}) OR class_id = ? OR course_id IN (SELECT id FROM course WHERE class_id = ?)`)
      .all(resolved.year.id, resolved.classId, resolved.classId);
  } else {
    rows = db.prepare(`SELECT * FROM calendar_event WHERE (${school}) OR class_id = ? OR course_id = ?`).all(resolved.year.id, resolved.classId, resolved.courseId);
  }
  return rows.map(eventFromRow).sort(eventsByDate);
}

/** The events a course sees, for the course payloads (`events`). */
export function courseEvents(db, courseId) {
  if (!hasEvents(db)) return [];
  return calendarEventsOf(db, { courseId });
}

/**
 * `events` with those of one level that touch or overlap and agree in kind
 * and name merged into one (design D2): no Monday to Friday between them, as
 * `mergeTouching` does for time off. Grade deadlines stay single dates. An
 * event that is not merged keeps its id. Pure, for the unit checks.
 */
export function mergeEvents(events) {
  const keyOf = (event) => JSON.stringify([event.kind, event.label]);
  const merged = [];
  for (const event of [...events].sort((a, b) => a.fromDate.localeCompare(b.fromDate))) {
    const previous = event.kind === "grade-deadline" ? undefined : merged.findLast((candidate) => keyOf(candidate) === keyOf(event));
    if (previous && (event.fromDate <= previous.toDate || noWeekdayBetween(previous.toDate, event.fromDate))) {
      const index = merged.indexOf(previous);
      merged[index] = { ...previous, id: undefined, toDate: event.toDate > previous.toDate ? event.toDate : previous.toDate };
    } else if (event.kind === "grade-deadline" && merged.some((other) => other.kind === event.kind && other.fromDate === event.fromDate && other.label === event.label)) {
      // the same deadline twice is one
    } else {
      merged.push(event);
    }
  }
  return merged;
}

/** What is left of `event` once the dates `from`..`to` are taken out of it. */
function subtractDates(event, from, to) {
  if (to < event.fromDate || from > event.toDate) return [event];
  const pieces = [];
  if (event.fromDate < from) pieces.push({ ...event, toDate: addDays(from, -1) });
  if (event.toDate > to) pieces.push({ ...event, fromDate: addDays(to, 1) });
  return pieces;
}

const eventContentOf = (event) => JSON.stringify([event.fromDate, event.toDate, event.kind, event.label]);

/** Brings the event rows of the level `resolved` to `events`, keeping the rows that stay (as `writeLevel`). */
function writeEventLevel(db, resolved, events) {
  const rows = eventLevelRows(db, resolved).map(eventFromRow);
  const wanted = events.map(eventContentOf);
  const kept = new Set();
  for (const row of rows) {
    const index = wanted.findIndex((content, at) => content === eventContentOf(row) && !kept.has(at));
    if (index >= 0) kept.add(index);
    else db.prepare("DELETE FROM calendar_event WHERE id = ?").run(row.id);
  }
  const insert = db.prepare("INSERT INTO calendar_event (school_year_id, class_id, course_id, from_date, to_date, kind, label) VALUES (?, ?, ?, ?, ?, ?, ?)");
  events.forEach((event, at) => {
    if (kept.has(at)) return;
    insert.run(resolved.year.id, resolved.level === "class" ? resolved.classId : null, resolved.courseId, event.fromDate, event.toDate, event.kind, event.label);
  });
}

/** A kind of event, or refused. */
export function checkedEventKind(kind) {
  if (!eventKinds.includes(kind)) throw new InvalidInputError("exam.errors.calendar.eventKind");
  return kind;
}

/**
 * Marks a range of whole days with the event kind `kind` or clears that kind
 * in it on the level `resolved` (design D2), in one transaction: the range is
 * taken out of the level's events of that kind, with `on` one event of that
 * kind and the name `label` is put in, and events of that kind that touch and
 * agree are merged. Events of other kinds and other levels never change. A
 * grade deadline is a single date. Idempotent. Answers the level's events.
 */
export function setEvent(db, resolved, { from, to, kind, on, label, fromPeriod, toPeriod } = {}) {
  if (typeof on !== "boolean") throw new InvalidInputError("exam.errors.calendar.eventOn");
  if ((fromPeriod ?? null) !== null || (toPeriod ?? null) !== null) throw new InvalidInputError("exam.errors.calendar.eventWholeDays");
  checkOpen(resolved.year);
  const markedKind = checkedEventKind(kind);
  const rect = checkedRange(resolved.year, { from, to }, []);
  if (markedKind === "grade-deadline" && rect.fromDate !== rect.toDate) throw new InvalidInputError("exam.errors.calendar.gradeDeadlineSingleDay");
  const name = checkedLabel(label);
  try {
    inTransaction(db, () => {
      const current = levelEvents(db, resolved);
      const others = current.filter((event) => event.kind !== markedKind);
      let same = current.filter((event) => event.kind === markedKind).flatMap((event) => subtractDates(event, rect.fromDate, rect.toDate));
      if (on) same.push({ fromDate: rect.fromDate, toDate: rect.toDate, kind: markedKind, label: name });
      same = mergeEvents(same);
      writeEventLevel(db, resolved, [...others, ...same]);
    });
  } catch (error) {
    throw asRefusal(error);
  }
  return levelEvents(db, resolved);
}

/** The event `id` with its level resolved, or not found. */
export function calendarEvent(db, id) {
  const row = hasEvents(db) ? db.prepare("SELECT * FROM calendar_event WHERE id = ?").get(id) : undefined;
  if (!row) throw new NotFoundError("exam.errors.calendar.noEvent");
  const event = eventFromRow(row);
  const resolved = resolveTarget(db, event.level === "course" ? { courseId: event.courseId } : event.level === "class" ? { classId: event.classId } : { yearId: event.yearId });
  return { event, resolved };
}

/** Names the event `id` (`label` empty for none); answers it. */
export function renameEvent(db, id, label) {
  const { resolved } = calendarEvent(db, id);
  checkOpen(resolved.year);
  const name = checkedLabel(label);
  try {
    db.prepare("UPDATE calendar_event SET label = ? WHERE id = ?").run(name, id);
  } catch (error) {
    throw asRefusal(error);
  }
  return eventFromRow(db.prepare("SELECT * FROM calendar_event WHERE id = ?").get(id));
}

/** Removes the event `id`; answers its level's events afterwards. */
export function deleteEvent(db, id) {
  const { resolved } = calendarEvent(db, id);
  checkOpen(resolved.year);
  try {
    db.prepare("DELETE FROM calendar_event WHERE id = ?").run(id);
  } catch (error) {
    throw asRefusal(error);
  }
  return levelEvents(db, resolved);
}

// ---------------------------------------------------------- dated lessons

/**
 * The lessons of a class or course on each date from `from` to `to` (design
 * D8): `{ date, period, start, end, courseId, subject, username, name, title,
 * cancelled, cancelledBy }`, in order of date, period and course. A lesson is
 * cancelled when the time off its course sees covers it; `cancelledBy` is the
 * entry that wins (`offAt`). None without periods.
 */
export function datedLessons(db, resolved, from, to, periods, people = null) {
  validDate(from, "exam.errors.calendar.dateFormat");
  validDate(to, "exam.errors.calendar.dateFormat");
  if (to < from) throw new InvalidInputError("exam.errors.calendar.dateOrder");
  if ((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 + 1 > maxLessonDays) {
    throw new InvalidInputError("exam.errors.calendar.rangeTooLong", { days: maxLessonDays });
  }
  if (resolved.level === "school" || periods.length === 0) return [];
  const courses = resolved.level === "course" ? [resolved.course] : listCourses(db, resolved.classId);
  const timeOff = calendarOf(db, resolved);
  const byPeriod = new Map(periods.map((period) => [period.n, period]));
  const answer = [];
  for (const course of courses) {
    const seen = timeOff.filter((entry) => entry.level !== "course" || entry.courseId === course.id);
    const lessons = courseLessons(db, course.id, periods, people);
    for (let date = from; date <= to; date = addDays(date, 1)) {
      const weekday = weekdayOf(date);
      for (const lesson of lessons) {
        if (lesson.weekday !== weekday) continue;
        const period = byPeriod.get(lesson.period);
        const entry = offAt(seen, date, lesson.period);
        answer.push({
          date,
          period: lesson.period,
          start: period.start,
          end: period.end,
          courseId: course.id,
          subject: course.subject,
          username: lesson.username,
          name: lesson.name,
          title: lesson.title,
          cancelled: entry !== null,
          cancelledBy: entry,
        });
      }
    }
  }
  return answer.sort((a, b) => a.date.localeCompare(b.date) || a.period - b.period || a.subject.localeCompare(b.subject) || a.username.localeCompare(b.username));
}
