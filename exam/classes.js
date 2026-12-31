/**
 * School years, classes, rosters and courses (`class-roster`), and closing a
 * year and starting the next one from it (`school-year-change`), as plain SQL
 * over the module's database. Every function takes the open database first and
 * is synchronous, like `DatabaseSync` itself. Nothing here knows about HTTP or
 * fetches the directory: the router decides who may call what and passes the
 * directory's people in, and the roster source (`roster-source.js`) decides
 * whom a class's checklist offers.
 */

import { EventEmitter } from "node:events";

import { i18nFor } from "../i18n/server.js";
import { viennaLocal } from "./client/periods.js";
import { classCandidates, findPerson, isKnownTeacher, isTeacher } from "./roster-source.js";
import { refreshClassMakeups } from "./makeups.js";
import { defaultScale, storedScale, writeScale } from "./scale.js";
import { giveSubjectColours } from "./subject-colours.js";
// A cycle (calendar.js imports this module): harmless, as both only call each other inside functions.
import { fillYearHolidays } from "./calendar.js";
import { curriculumOfCourse, pageHref } from "./curriculum.js";
import { hasForecasts } from "./forecast.js";
import { handoutPath, handoutResolves, readableByClassAt } from "./handout.js";

const { t: englishT, format: englishFormat } = i18nFor("en", "de-AT");

/** A day as a message parameter, formatted in the format of whoever reads the message. */
export function dateParam(iso) {
  return { isoDate: iso };
}

/** `params` with every `dateParam` written as a day in `format`. */
function filledParams(params, format) {
  return Object.fromEntries(
    Object.entries(params).map(([name, value]) => [name, value?.isoDate !== undefined ? format.date(value.isoDate) : value])
  );
}

const english = (key, params = {}) => englishT(key, filledParams(params, englishFormat));

/** Whether `text` names a text of the catalogs' `exam.errors` group. */
function isErrorKey(text) {
  return typeof text === "string" && /^exam\.errors\.[\w.]+$/.test(text);
}

/**
 * A refusal a teacher or student reads (`ui-language`): `key` names its text
 * in the catalogs' `exam.errors` group and `params` fill it. The message is
 * the English text, for the log and the unit checks; the module's error
 * handler answers in the reader's language (`readableMessage`). A plain
 * sentence in place of a key is kept as it is.
 */
class Refusal extends Error {
  constructor(key, params = {}) {
    super(isErrorKey(key) ? english(key, params) : key);
    if (isErrorKey(key)) {
      this.key = key;
      this.params = params;
    }
  }
}

/** A request the module refuses as malformed. Answered with 400. */
export class InvalidInputError extends Refusal {}

/** A request that would create something that exists already. Answered with 409. */
export class ConflictError extends Refusal {}

/** A request the session may not make, though the gate let it through. Answered with 403. */
export class ForbiddenError extends Refusal {}

/** A request about a record there is none of. Answered with 404. */
export class NotFoundError extends Refusal {}

/**
 * A problem at a field, as a list of them reports it: `{ field, answer,
 * message }`, the message English like a refusal's. `key` and `params` ride
 * along unlisted, for `readableMessage`, so the problem reads and compares
 * as it did before it could be translated.
 */
export function problemAt(field, key, params = {}, answer = null) {
  return withKey({ field, answer, message: english(key, params) }, key, params);
}

/** `item` with `key` and `params` attached unlisted, for `readableMessage`. */
export function withKey(item, key, params = {}) {
  Object.defineProperty(item, "key", { value: key });
  Object.defineProperty(item, "params", { value: params });
  return item;
}

/** The English text of `key`, for a message built where no refusal is raised. */
export function englishText(key, params = {}) {
  return english(key, params);
}

/**
 * The text of a refusal or of a problem for the reader `i18n` (`i18nOf`): its
 * catalog text in their language, days in their format, where it has a key,
 * else its message as it was written.
 */
export function readableMessage(item, { t, format }) {
  return item.key ? t(item.key, filledParams(item.params ?? {}, format)) : item.message;
}

/**
 * The gradebook's categories, in the order a config sheet lists them, and the
 * weights a new course starts with until a teacher sets its own.
 */
export const weightCategories = Object.freeze([
  "onlineTests",
  "manualTests",
  "shortTests",
  "presentations",
  "projects",
  "participation",
  "homework",
]);
export const defaultWeights = Object.freeze({
  onlineTests: 20,
  manualTests: 20,
  shortTests: 20,
  presentations: 0,
  projects: 0,
  participation: 20,
  homework: 20,
});

/**
 * The categories a course uses: those weighted above 0 %. Every other one is
 * hidden from the sheet, the records and the results, with its columns and
 * results kept (gradebook-presentations-projects design D4).
 */
export function categoriesInUse(course) {
  return weightCategories.filter((category) => course.weights[category] > 0);
}

export const languages = Object.freeze(["de", "en"]);

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

export function now() {
  return new Date().toISOString();
}

/** `value` when it is an ISO date; refused with the refusal `key` names otherwise. */
export function validDate(value, key) {
  if (typeof value !== "string" || !isoDate.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new InvalidInputError(key);
  }
  return value;
}

/**
 * Runs `fn` inside one transaction: everything it writes lands, or nothing
 * does. Called inside another one, it joins it, so the outer one decides.
 */
export function inTransaction(db, fn) {
  if (db.isTransaction) return fn();
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/**
 * True for the database's refusal of a write to a closed school year: the
 * abort every trigger of migration 010 raises (exam-year-change design D2).
 */
export function isClosedYearError(error) {
  return /exam: school year closed/.test(error?.message ?? "");
}

/**
 * `error` as the module answers it: the database's refusal of a write to a
 * closed year becomes a `ConflictError`, so every route answers 409 with a
 * readable text without a check of its own. Anything else stays as it is.
 */
export function asRefusal(error) {
  return isClosedYearError(error) ? new ConflictError("exam.errors.years.closed") : error;
}

/** Today in Vienna, as `YYYY-MM-DD`: the day a school year's dates are compared with. */
export function viennaToday(at = now()) {
  return viennaLocal(at).date;
}

/** True for SQLite's answer to a broken UNIQUE constraint. */
function isUniqueViolation(error) {
  return /UNIQUE constraint failed/.test(error?.message ?? "");
}

// ---------------------------------------------------------------- school years

function yearFromRow(row) {
  return {
    id: row.id,
    name: row.name,
    startsOn: row.starts_on,
    summerStartsOn: row.summer_starts_on,
    endsOn: row.ends_on,
    current: row.is_current === 1,
    closed: (row.closed_at ?? null) !== null,
    closedAt: row.closed_at ?? null,
    region: row.region ?? null,
  };
}

/** Whether the database holds time off and a year's federal state yet (migration 044). */
function hasTimeOff(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'time_off'").get());
}

export function listYears(db) {
  return db.prepare("SELECT * FROM school_year ORDER BY starts_on").all().map(yearFromRow);
}

export function getYear(db, id) {
  const row = db.prepare("SELECT * FROM school_year WHERE id = ?").get(id);
  if (!row) throw new NotFoundError("exam.errors.classes.noYear", { id });
  return yearFromRow(row);
}

export function currentYear(db) {
  const row = db.prepare("SELECT * FROM school_year WHERE is_current = 1").get();
  return row ? yearFromRow(row) : null;
}

/**
 * Creates a school year such as `2026/27`. Its dates have to be in order: the
 * start, then the first day of the summer semester, then the end. The first
 * year there is becomes the current one, so there is always exactly one
 * current year once there is any; a later one is created in advance and made
 * current by `setCurrentYear`.
 */
/** A school year's name as stored, `2026/27`, refused unless the two years follow each other. */
function yearName(name) {
  const trimmed = typeof name === "string" ? name.trim() : "";
  const match = /^(\d{4})\/(\d{2})$/.exec(trimmed);
  if (!match || (Number(match[1]) + 1) % 100 !== Number(match[2])) {
    throw new InvalidInputError("exam.errors.classes.yearName");
  }
  return trimmed;
}

export function createYear(db, { name, startsOn, summerStartsOn, endsOn } = {}) {
  const trimmed = yearName(name);
  validDate(startsOn, "exam.errors.classes.yearStartFormat");
  validDate(summerStartsOn, "exam.errors.classes.summerStartFormat");
  validDate(endsOn, "exam.errors.classes.yearEndFormat");
  if (!(startsOn < summerStartsOn && summerStartsOn < endsOn)) {
    throw new InvalidInputError("exam.errors.classes.yearOrder");
  }
  try {
    return inTransaction(db, () => {
      const first = db.prepare("SELECT COUNT(*) AS n FROM school_year").get().n === 0;
      const { lastInsertRowid } = db
        .prepare(
          "INSERT INTO school_year (name, starts_on, summer_starts_on, ends_on, is_current) VALUES (?, ?, ?, ?, ?)"
        )
        .run(trimmed, startsOn, summerStartsOn, endsOn, first ? 1 : 0);
      const id = Number(lastInsertRowid);
      // The federal state of the year before, and the holidays at once (`school-calendar`, design D3).
      if (hasTimeOff(db)) {
        const before = previousYear(db, { startsOn });
        if (before?.region) db.prepare("UPDATE school_year SET region = ? WHERE id = ?").run(before.region, id);
        fillYearHolidays(db, id);
      }
      return getYear(db, id);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.classes.yearExists", { name: trimmed });
    throw error;
  }
}

/** Makes `id` the current school year, and every other one not current. */
export function setCurrentYear(db, id) {
  getYear(db, id);
  inTransaction(db, () => {
    db.prepare("UPDATE school_year SET is_current = 0 WHERE is_current = 1").run();
    db.prepare("UPDATE school_year SET is_current = 1 WHERE id = ?").run(id);
  });
  return getYear(db, id);
}

/**
 * Renames a school year, by the same rules as on creation (exam-ui-consistency
 * design D8). Nothing else of the year changes.
 */
export function renameYear(db, id, { name } = {}) {
  getYear(db, id);
  const trimmed = yearName(name);
  try {
    db.prepare("UPDATE school_year SET name = ? WHERE id = ?").run(trimmed, id);
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.classes.yearExists", { name: trimmed });
    throw error;
  }
  return getYear(db, id);
}

/**
 * What a year's dates would leave outside them (lesson-log-tasks D10): the
 * dated records of its courses before `startsOn` or after `endsOn` - gradebook
 * columns, sittings by their Vienna day, projects' planned starts, lesson log
 * entries and held marks (a week's note by its week), events of its classes
 * and courses - as `{ columns, sittings, projects, entries, events, earliest,
 * latest }`, `earliest` and `latest` the outermost such dates or null.
 */
function recordsOutside(db, yearId, startsOn, endsOn) {
  const ofYear = "SELECT k.id FROM course k JOIN class c ON c.id = k.class_id WHERE c.school_year_id = ?";
  const dates = { columns: [], sittings: [], projects: [], entries: [], events: [] };
  dates.columns = db.prepare(`SELECT held_on AS d FROM assessment WHERE course_id IN (${ofYear}) AND held_on IS NOT NULL`).all(yearId).map((row) => row.d);
  dates.sittings = db.prepare(`SELECT s.opens_at FROM sitting s JOIN test t ON t.id = s.test_id WHERE t.course_id IN (${ofYear})`).all(yearId).map((row) => viennaLocal(row.opens_at).date);
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'project_run'").get()) {
    dates.projects = db.prepare(`SELECT r.planned_start AS d FROM project_run r JOIN assessment a ON a.id = r.assessment_id WHERE a.course_id IN (${ofYear}) AND r.planned_start IS NOT NULL`).all(yearId).map((row) => row.d);
  }
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'plan_entry'").get()) {
    const sunday = (monday) => new Date(Date.parse(`${monday}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
    for (const row of db.prepare(`SELECT date, period FROM plan_entry WHERE course_id IN (${ofYear}) AND task_id IS NULL`).all(yearId)) {
      // A week's note stands on its Monday, which may lie before the first day: it counts by its week.
      dates.entries.push(row.period === null ? (sunday(row.date) < startsOn ? row.date : row.date < startsOn ? startsOn : row.date) : row.date);
    }
  }
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'calendar_event'").get()) {
    for (const row of db.prepare("SELECT from_date, to_date FROM calendar_event WHERE school_year_id = ? AND (class_id IS NOT NULL OR course_id IS NOT NULL)").all(yearId)) {
      // One date per event: the end that lies outside, if one does.
      dates.events.push(row.from_date < startsOn ? row.from_date : row.to_date > endsOn ? row.to_date : row.from_date);
    }
  }
  const answer = { earliest: null, latest: null };
  for (const [what, list] of Object.entries(dates)) {
    const outside = list.filter((date) => date < startsOn || date > endsOn);
    answer[what] = outside.length;
    for (const date of outside) {
      if (date < startsOn && (answer.earliest === null || date < answer.earliest)) answer.earliest = date;
      if (date > endsOn && (answer.latest === null || date > answer.latest)) answer.latest = date;
    }
  }
  return answer;
}

/**
 * The gradebook columns, sittings and projects of a year whose semester
 * changes when its summer semester starts on `summerStartsOn` instead
 * (lesson-log-tasks D10): `{ columns, sittings, projects }`, a project by its
 * gradebook date.
 */
function semesterMoves(db, year, summerStartsOn) {
  const ofYear = "SELECT k.id FROM course k JOIN class c ON c.id = k.class_id WHERE c.school_year_id = ?";
  const [low, high] = [year.summerStartsOn, summerStartsOn].sort();
  const flips = (date) => date >= low && date < high;
  const moves = { columns: 0, sittings: 0, projects: 0 };
  if (low === high) return moves;
  // A test's own column moves with its sitting and is counted as that sitting.
  for (const row of db.prepare(`SELECT kind, held_on FROM assessment a WHERE course_id IN (${ofYear}) AND held_on IS NOT NULL AND NOT EXISTS (SELECT 1 FROM test t WHERE t.assessment_id = a.id)`).all(year.id)) {
    if (flips(row.held_on)) moves[row.kind === "project" ? "projects" : "columns"] += 1;
  }
  for (const row of db.prepare(`SELECT s.opens_at FROM sitting s JOIN test t ON t.id = s.test_id WHERE t.course_id IN (${ofYear})`).all(year.id)) {
    if (flips(viennaLocal(row.opens_at).date)) moves.sittings += 1;
  }
  return moves;
}

/**
 * Corrects the dates of a school year that is not closed (lesson-log-tasks
 * D10, `exam-record-maintenance`): its first day, its summer semester's first
 * day and its last day, each left as it is when not given, by the rules of
 * creating a year. Refused when a new first or last day would leave a record
 * of the year outside it, naming how many of each and the outermost date.
 * When gradebook columns, sittings or projects change semester, nothing is
 * saved without `confirm`: the answer is `{ saved: false, moves }`. Saved,
 * the school's time off outside the new dates goes, the holidays of the days
 * the year gains are filled in, and the answer is `{ saved: true, moves, year }`.
 * Everything else counts by the dates on its next reading.
 */
export function updateYearDates(db, id, { startsOn, summerStartsOn, endsOn } = {}, { confirm = false } = {}) {
  const year = getYear(db, id);
  if (year.closed) throw new ConflictError("exam.errors.years.closed");
  const dates = { startsOn: startsOn ?? year.startsOn, summerStartsOn: summerStartsOn ?? year.summerStartsOn, endsOn: endsOn ?? year.endsOn };
  validDate(dates.startsOn, "exam.errors.classes.yearStartFormat");
  validDate(dates.summerStartsOn, "exam.errors.classes.summerStartFormat");
  validDate(dates.endsOn, "exam.errors.classes.yearEndFormat");
  if (!(dates.startsOn < dates.summerStartsOn && dates.summerStartsOn < dates.endsOn)) throw new InvalidInputError("exam.errors.classes.yearOrder");
  if (dates.startsOn !== year.startsOn || dates.endsOn !== year.endsOn) {
    const outside = recordsOutside(db, id, dates.startsOn, dates.endsOn);
    const total = outside.columns + outside.sittings + outside.projects + outside.entries + outside.events;
    if (total > 0) {
      const error = new ConflictError("exam.errors.years.datesLeaveRecords", { ...outside, earliest: outside.earliest ?? "–", latest: outside.latest ?? "–" });
      error.outside = outside;
      throw error;
    }
  }
  const moves = semesterMoves(db, year, dates.summerStartsOn);
  const moving = moves.columns + moves.sittings + moves.projects > 0;
  if (moving && confirm !== true) return { saved: false, moves, dates };
  try {
    inTransaction(db, () => {
      db.prepare("UPDATE school_year SET starts_on = ?, summer_starts_on = ?, ends_on = ? WHERE id = ?").run(dates.startsOn, dates.summerStartsOn, dates.endsOn, id);
      if (hasTimeOff(db)) {
        // The school's time off: what lies wholly outside goes, what reaches over an edge is cut at it.
        const school = "school_year_id = ? AND class_id IS NULL AND course_id IS NULL";
        db.prepare(`DELETE FROM time_off WHERE ${school} AND (to_date < ? OR from_date > ?)`).run(id, dates.startsOn, dates.endsOn);
        db.prepare(`UPDATE time_off SET from_date = ? WHERE ${school} AND from_date < ?`).run(dates.startsOn, id, dates.startsOn);
        db.prepare(`UPDATE time_off SET to_date = ? WHERE ${school} AND to_date > ?`).run(dates.endsOn, id, dates.endsOn);
        if (dates.startsOn < year.startsOn || dates.endsOn > year.endsOn) fillYearHolidays(db, id, { outside: { from: year.startsOn, to: year.endsOn } });
      }
    });
  } catch (error) {
    throw asRefusal(error);
  }
  return { saved: true, moves, year: getYear(db, id) };
}

/**
 * Closes a school year for good (exam-year-change design D1): from then on the
 * database refuses every change to what it holds. Only a year whose end date
 * has passed in Vienna and that is not the current one can be closed; the
 * current year is moved on first. A closed year is never opened again.
 */
export function closeYear(db, id, today = viennaToday()) {
  const year = getYear(db, id);
  if (year.closed) throw new ConflictError("exam.errors.years.alreadyClosed", { name: year.name });
  if (year.current) throw new ConflictError("exam.errors.years.closeCurrent", { name: year.name });
  if (year.endsOn >= today) throw new ConflictError("exam.errors.years.notEnded", { name: year.name, endsOn: dateParam(year.endsOn) });
  db.prepare("UPDATE school_year SET closed_at = ? WHERE id = ? AND closed_at IS NULL").run(now(), id);
  return getYear(db, id);
}

/** Deletes a school year that is not the current one and has no classes. */
export function deleteYear(db, id) {
  const year = getYear(db, id);
  if (year.current) throw new ConflictError("exam.errors.classes.yearIsCurrent", { name: year.name });
  const classes = db.prepare("SELECT COUNT(*) AS n FROM class WHERE school_year_id = ?").get(id).n;
  if (classes > 0) throw new ConflictError("exam.errors.classes.yearHasClasses", { name: year.name, count: classes });
  db.prepare("DELETE FROM school_year WHERE id = ?").run(id);
  return { deleted: id };
}

// --------------------------------------------------------------------- classes

/**
 * A class name as the module stores it: lowercased, the way the directory's
 * role values are (`5AHIF` → `5ahif`). It is the value the class's checklist
 * looks members up by, so it allows what a directory unit's name allows.
 */
export function normalizeClassName(name) {
  const normalized = typeof name === "string" ? name.trim().toLowerCase() : "";
  if (!/^[0-9a-z][0-9a-z_-]{0,31}$/.test(normalized)) {
    throw new InvalidInputError("exam.errors.classes.className");
  }
  return normalized;
}

/**
 * The grade of a class (`curriculum-grades`, subject-curriculum design 4): the
 * leading digit of its name, 1 to 9 - `5ahif` is 5 -, or null for a name that
 * starts with none. Read from the name wherever it is needed and stored
 * nowhere, so a renamed class is in its new grade at the next reading.
 */
export function gradeOfClass(name) {
  const match = /^[1-9]/.exec(String(name ?? ""));
  return match ? Number(match[0]) : null;
}

/**
 * The code of the study programme a class's name ends in (`study-programmes`,
 * class-curriculum design 1): the name without its leading digit and the one
 * letter after it - `5chif` is `hif` -, or null for a name that is not built
 * so, such as `kolleg-a`.
 */
export function programmeCodeOfClass(name) {
  return /^[1-9][a-z]([0-9a-z]{2,16})$/.exec(String(name ?? ""))?.[1] ?? null;
}

/**
 * The study programme of a class, `{ id, name, code, source }`, or null: the
 * programme whose code the class's name ends in. Read from the name wherever
 * it is needed and stored nowhere, so a programme created later takes its
 * classes at the next reading.
 */
export function programmeOfClass(db, name) {
  const code = programmeCodeOfClass(name);
  if (code === null || !db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'programme'").get()) return null;
  const row = db.prepare("SELECT id, name, code, source FROM programme WHERE code = ?").get(code);
  return row ? { ...row } : null;
}

/**
 * The class over its school years a class of one school year is
 * (`study-programmes`, class-curriculum design 2): `{ letters, entry }`, its
 * name without the leading digit and the year it started in - the start of
 * `year` (`{ startsOn }`) less its grade plus one. `4chif` of 2025/26 and
 * `5chif` of 2026/27 are `{ letters: "chif", entry: 2022 }`. What a class
 * holds over its years is keyed by the two, so nothing links the classes and
 * nothing has to be done when the next year's class is created; a renamed
 * class is the class its new name says. Null for a class without a grade,
 * which is a class of its own in each school year and holds nothing over them.
 */
export function cohortOf(name, year) {
  const grade = gradeOfClass(name);
  const start = /^(\d{4})-/.exec(String(year?.startsOn ?? year ?? ""))?.[1] ?? null;
  const letters = String(name ?? "").slice(1);
  if (grade === null || start === null || letters === "") return null;
  return { letters, entry: Number(start) - grade + 1 };
}

/** Whether two classes over the years are the same one; null is none. */
export const sameCohort = (a, b) => Boolean(a && b) && a.letters === b.letters && a.entry === b.entry;

/**
 * The classes of every school year that are the class over the years
 * `cohort`, oldest first: `[{ id, name, grade, year }]`, `year` as `getYear`
 * gives it. Empty for none.
 */
export function classesOfCohort(db, cohort) {
  if (!cohort) return [];
  return db
    .prepare("SELECT c.id, c.name, c.school_year_id FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE substr(c.name, 2) = ? ORDER BY y.starts_on, c.id")
    .all(cohort.letters)
    .map((row) => ({ id: row.id, name: row.name, grade: gradeOfClass(row.name), year: getYear(db, row.school_year_id) }))
    .filter((each) => sameCohort(cohortOf(each.name, each.year), cohort));
}

/**
 * A person as the roster records them: the lowercased directory username and
 * the names known for them, if any.
 */
function normalizePerson(person) {
  const username = typeof person?.username === "string" ? person.username.trim().toLowerCase() : "";
  if (!/^[^\s/]{1,128}$/.test(username)) {
    throw new InvalidInputError("exam.errors.classes.studentUsername");
  }
  const name = (value) => (typeof value === "string" && value.trim().length > 0 ? value.trim() : null);
  return { username, givenName: name(person.givenName), familyName: name(person.familyName) };
}

/**
 * Records the person, or updates the names of one already recorded. A name the
 * caller does not know never erases one the module has.
 */
function upsertStudent(db, person) {
  db.prepare(
    `INSERT INTO student (username, given_name, family_name, names_refreshed_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (username) DO UPDATE SET
       given_name = COALESCE(excluded.given_name, student.given_name),
       family_name = COALESCE(excluded.family_name, student.family_name),
       names_refreshed_at = COALESCE(excluded.names_refreshed_at, student.names_refreshed_at)`
  ).run(
    person.username,
    person.givenName,
    person.familyName,
    person.givenName || person.familyName ? now() : null
  );
}

function classFromRow(row) {
  return {
    id: row.id,
    yearId: row.school_year_id,
    name: row.name,
    students: row.students ?? 0,
    courses: row.courses ?? 0,
  };
}

/**
 * The classes of a school year that `scope` sees, with how many attend and how
 * many courses each has. With `teachers`, for an admin's overview (design D8),
 * each also says how many teachers are entered in it, and the classes without
 * any come first.
 */
export function listClasses(db, yearId, scope = null, { teachers = false } = {}) {
  getYear(db, yearId);
  const filter = scopeSql(scope, "c.id");
  const classes = db
    .prepare(
      `SELECT c.*,
         (SELECT COUNT(*) FROM roster_entry r WHERE r.class_id = c.id AND r.left_at IS NULL) AS students,
         (SELECT COUNT(*) FROM course k WHERE k.class_id = c.id) AS courses
       FROM class c WHERE c.school_year_id = ?${filter.sql} ORDER BY c.name`
    )
    .all(yearId, ...filter.params)
    .map(classFromRow);
  if (!teachers) return classes;
  const counts = teacherCounts(db, classes.map((klass) => klass.id));
  const counted = classes.map((klass) => ({ ...klass, teacherCount: counts.get(klass.id) }));
  return [...counted.filter((klass) => klass.teacherCount === 0), ...counted.filter((klass) => klass.teacherCount > 0)];
}

/**
 * The roster of a class: everyone ever on it this year, those who left marked
 * with when. Ordered by family name, then given name, then username, with
 * those still attending first.
 */
export function rosterOf(db, classId) {
  return db
    .prepare(
      `SELECT r.username, s.given_name, s.family_name, r.joined_at, r.left_at
       FROM roster_entry r JOIN student s ON s.username = r.username
       WHERE r.class_id = ?
       ORDER BY r.left_at IS NOT NULL, s.family_name COLLATE NOCASE, s.given_name COLLATE NOCASE, r.username`
    )
    .all(classId)
    .map((row) => ({
      username: row.username,
      givenName: row.given_name,
      familyName: row.family_name,
      joinedAt: row.joined_at,
      leftAt: row.left_at,
    }));
}

export function getClass(db, id) {
  const row = db.prepare("SELECT * FROM class WHERE id = ?").get(id);
  if (!row) throw new NotFoundError("exam.errors.classes.noClass", { id });
  const year = getYear(db, row.school_year_id);
  // The page of the class's curriculum over all its subjects (`class-curriculum`), for a class whose name belongs to a study programme.
  const curriculumBoard = programmeOfClass(db, row.name) ? `/exam/classes/${id}/curriculum` : null;
  return { ...classFromRow(row), year, roster: rosterOf(db, id), courses: listCourses(db, id), teachers: listClassTeachers(db, id), curriculumBoard };
}

/**
 * Creates a class for a school year with the people the admin ticked as its
 * roster - and only those. Nobody is added because the directory lists them;
 * the caller passes exactly the ticked ones. `teachers` are the usernames to
 * enter in it, checked against the directory `directory` (`enterTeacher`).
 */
export function createClass(db, yearId, { name, students = [], teachers = [], directory = null } = {}) {
  getYear(db, yearId);
  const normalized = normalizeClassName(name);
  if (!Array.isArray(students)) throw new InvalidInputError("exam.errors.classes.rosterList");
  if (!Array.isArray(teachers)) throw new InvalidInputError("exam.errors.classes.teacherList");
  const people = students.map(normalizePerson);
  try {
    return inTransaction(db, () => {
      const { lastInsertRowid } = db
        .prepare("INSERT INTO class (school_year_id, name) VALUES (?, ?)")
        .run(yearId, normalized);
      const classId = Number(lastInsertRowid);
      const joinedAt = now();
      const enter = db.prepare(
        "INSERT OR IGNORE INTO roster_entry (class_id, username, joined_at) VALUES (?, ?, ?)"
      );
      for (const person of people) {
        upsertStudent(db, person);
        enter.run(classId, person.username, joinedAt);
      }
      // The teachers the admin confirmed, each checked against the directory (`class-teachers`).
      for (const teacher of teachers) enterTeacher(db, classId, teacher, directory);
      return getClass(db, classId);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("exam.errors.classes.classExists", { name: normalized.toUpperCase() });
    }
    throw error;
  }
}

/**
 * Renames a class - the module's record only, meant for a typo (design D8).
 * The roster proposals look the directory up by the new name from then on.
 */
export function renameClass(db, id, { name } = {}) {
  const klass = getClass(db, id);
  const normalized = normalizeClassName(name);
  try {
    db.prepare("UPDATE class SET name = ? WHERE id = ?").run(normalized, id);
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.classes.classExists", { name: normalized.toUpperCase() });
    throw error;
  }
  return klass.name === normalized ? klass : getClass(db, id);
}

/**
 * Deletes a class that has no courses, with its roster and - through the
 * foreign key's cascade - its teacher entries; the students' records stay.
 */
export function deleteClass(db, id) {
  const klass = getClass(db, id);
  if (klass.courses.length > 0) {
    throw new ConflictError("exam.errors.classes.classHasCourses", { name: klass.name.toUpperCase(), count: klass.courses.length });
  }
  inTransaction(db, () => {
    db.prepare("DELETE FROM roster_entry WHERE class_id = ?").run(id);
    db.prepare("DELETE FROM class WHERE id = ?").run(id);
  });
  publishAccessChange({ classId: id, username: null });
  return { deleted: id, yearId: klass.year.id };
}

// ------------------------------------------------------ the class's teachers

/**
 * Who may look at a class changed: `{ classId, username }` when a teacher was
 * removed from it, `{ classId, username: null }` when the class was deleted
 * (class-bound-teachers D5). The live streams listen and drop what the
 * change closes. Internal to the process; nothing of it reaches a client.
 */
const accessChanges = new EventEmitter();
accessChanges.setMaxListeners(0);

/** Calls `listener` with every access change; answers the function that stops it. */
export function onClassAccessChange(listener) {
  accessChanges.on("change", listener);
  return () => accessChanges.off("change", listener);
}

function publishAccessChange(change) {
  accessChanges.emit("change", change);
}

/** A teacher's username as the list stores it: trimmed and lowercased. */
function teacherKey(username) {
  const key = typeof username === "string" ? username.trim().toLowerCase() : "";
  if (!/^[^\s/]{1,128}$/.test(key)) throw new InvalidInputError("exam.errors.classes.teacherUsername");
  return key;
}

/**
 * The teachers entered in a class (`class-teachers`), by name where the
 * directory (`people`, null while it holds nothing) knows them, then by
 * username.
 */
export function listClassTeachers(db, classId, people = null) {
  if (!hasClassTeachers(db)) return [];
  return db
    .prepare("SELECT username FROM class_teacher WHERE class_id = ? ORDER BY username")
    .all(classId)
    .map(({ username }) => {
      const person = findPerson(people, username);
      return { username, givenName: person?.firstName ?? null, familyName: person?.lastName ?? null };
    })
    .sort(
      (a, b) =>
        (a.familyName ?? a.username).localeCompare(b.familyName ?? b.username, "de", { sensitivity: "base" }) ||
        (a.givenName ?? "").localeCompare(b.givenName ?? "", "de", { sensitivity: "base" }) ||
        a.username.localeCompare(b.username)
    );
}

/**
 * Enters the directory teacher `username` in a class. Only a person the
 * directory (`people`) holds as a teacher is entered; anybody else - a
 * student, a username nobody has - is refused, and so is any entry while the
 * directory holds nothing to decide by. Allowed in a closed year: the list is
 * no record of the year (design D1). Entering someone entered already
 * changes nothing.
 */
export function enterTeacher(db, classId, username, people) {
  getClass(db, classId);
  const key = teacherKey(username);
  if (!people) throw new ConflictError("exam.errors.classes.directoryNotReady");
  const person = findPerson(people, key);
  if (!person || !isTeacher(person)) throw new InvalidInputError("exam.errors.classes.notATeacher", { username: key });
  db.prepare("INSERT OR IGNORE INTO class_teacher (class_id, username) VALUES (?, ?)").run(classId, key);
  return listClassTeachers(db, classId, people);
}

/**
 * Removes a teacher from a class; their open live views of it are closed
 * (design D5). They are taken off the lessons of the class's courses, and a
 * lesson left without a teacher goes (`course-timetable`), except in a closed
 * year: there the list may still change, but the lessons are part of the
 * year's record and stay.
 */
export function removeTeacher(db, classId, username, people = null) {
  getClass(db, classId);
  const key = teacherKey(username);
  inTransaction(db, () => {
    const { changes } = db.prepare("DELETE FROM class_teacher WHERE class_id = ? AND username = ?").run(classId, key);
    if (changes === 0) throw new NotFoundError("exam.errors.classes.notEntered", { username: key });
    const teacher = db.prepare("DELETE FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ? AND username = ?");
    const empty = db.prepare(
      `DELETE FROM course_lesson WHERE course_id = ? AND weekday = ? AND period = ?
       AND NOT EXISTS (SELECT 1 FROM course_lesson_teacher t WHERE t.course_id = course_lesson.course_id AND t.weekday = course_lesson.weekday AND t.period = course_lesson.period)`
    );
    for (const lesson of removableLessons(db, classId, key)) {
      teacher.run(lesson.course_id, lesson.weekday, lesson.period, key);
      empty.run(lesson.course_id, lesson.weekday, lesson.period);
    }
  });
  publishAccessChange({ classId, username: key });
  return listClassTeachers(db, classId, people);
}

/**
 * The lessons `username` is taken off when removed from the class `classId`
 * (course-lesson-teachers design D5): theirs in its courses, none while the
 * class's year is closed, each `{ course_id, weekday, period, label, empties }`
 * with `empties` true when nobody else teaches it, so the lesson goes. Read by
 * the undo before the removal (`undo.js`).
 */
export function removableLessons(db, classId, username) {
  return db
    .prepare(
      `SELECT l.course_id, l.weekday, l.period, l.label,
         NOT EXISTS (SELECT 1 FROM course_lesson_teacher o WHERE o.course_id = l.course_id AND o.weekday = l.weekday AND o.period = l.period AND o.username <> t.username) AS empties
       FROM course_lesson_teacher t
       JOIN course_lesson l ON l.course_id = t.course_id AND l.weekday = t.weekday AND l.period = t.period
       JOIN course k ON k.id = l.course_id JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id
       WHERE k.class_id = ? AND t.username = ? AND y.closed_at IS NULL`
    )
    .all(classId, username)
    .map((row) => ({ ...row, empties: row.empties === 1 }));
}

/** Whether the schema has the teachers' list (schema 26); the checks of earlier migrations read through here. */
function hasClassTeachers(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'class_teacher'").get() !== undefined;
}

/** How many teachers are entered in each class of `classIds`, as a map; 0 for none. */
function teacherCounts(db, classIds) {
  const counts = new Map(classIds.map((id) => [id, 0]));
  if (classIds.length === 0) return counts;
  const rows = db
    .prepare(`SELECT class_id, COUNT(*) AS n FROM class_teacher WHERE class_id IN (${classIds.map(() => "?").join(", ")}) GROUP BY class_id`)
    .all(...classIds);
  for (const row of rows) counts.set(row.class_id, row.n);
  return counts;
}

/**
 * The directory's teachers, by name, for the admin to pick from: everyone the
 * directory (`people`) holds as a teacher. Empty while it holds nothing.
 */
export function directoryTeachers(people) {
  if (!people) return [];
  return people
    .filter(isTeacher)
    .map((person) => ({ username: person.username, givenName: person.firstName ?? "", familyName: person.lastName ?? "" }))
    .sort(
      (a, b) =>
        a.familyName.localeCompare(b.familyName, "de", { sensitivity: "base" }) ||
        a.givenName.localeCompare(b.givenName, "de", { sensitivity: "base" }) ||
        a.username.localeCompare(b.username)
    );
}

// ------------------------------------------------------------- the scope

/**
 * Whether a session with `scope` (`classScope` in `gate.js`) sees the class
 * `classId`. A scope that is not given sees every class: the module's own
 * reads, not a request's.
 */
export function seesClass(scope, classId) {
  if (!scope || scope.all) return true;
  return classId !== null && classId !== undefined && scope.classIds.has(classId);
}

/**
 * The one SQL filter every list of a request goes through (design D2):
 * `{ sql, params }` restricting `column`, a class id, to the classes `scope`
 * sees - nothing for a scope of every class, and no row at all for a scope
 * of none. Used as `WHERE ... ${filter.sql}` with `...filter.params`.
 */
export function scopeSql(scope, column) {
  if (!scope || scope.all) return { sql: "", params: [] };
  const ids = [...scope.classIds];
  if (ids.length === 0) return { sql: " AND 0", params: [] };
  return { sql: ` AND ${column} IN (${ids.map(() => "?").join(", ")})`, params: ids };
}

/**
 * What each kind of record a route names resolves its class by, along the
 * chain attempt → sitting → test → course → class, and the refusal the
 * loader of that kind answers a missing id with - an invisible record is
 * answered with the same (design D3).
 */
const recordKinds = {
  // A school year belongs to no class: every teacher sees it (the school's calendar, `school-calendar`).
  year: { sql: "SELECT NULL AS class_id FROM school_year WHERE id = ?", missing: (id) => new NotFoundError("exam.errors.classes.noYear", { id }) },
  // A curriculum belongs to no class either: every teacher reads and changes it (`curriculum`).
  curriculum: { sql: "SELECT NULL AS class_id FROM curriculum WHERE id = ?", missing: () => new NotFoundError("exam.errors.curriculum.noCurriculum") },
  class: { sql: "SELECT id AS class_id FROM class WHERE id = ?", missing: (id) => new NotFoundError("exam.errors.classes.noClass", { id }) },
  course: { sql: "SELECT class_id FROM course WHERE id = ?", missing: (id) => new NotFoundError("exam.errors.classes.noCourse", { id }) },
  assessment: {
    sql: "SELECT k.class_id FROM assessment a JOIN course k ON k.id = a.course_id WHERE a.id = ?",
    missing: (id) => new NotFoundError("exam.errors.gradebook.noColumn", { id }),
  },
  test: { sql: "SELECT k.class_id FROM test t JOIN course k ON k.id = t.course_id WHERE t.id = ?", missing: () => new NotFoundError("exam.errors.tests.noTest") },
  sitting: {
    sql: "SELECT k.class_id FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id WHERE s.id = ?",
    missing: () => new NotFoundError("exam.errors.tests.noSitting"),
  },
  attempt: {
    sql: "SELECT k.class_id FROM attempt a JOIN test t ON t.id = a.test_id JOIN course k ON k.id = t.course_id WHERE a.id = ?",
    missing: () => new NotFoundError("exam.errors.attempts.noAttempt"),
  },
};

/** The class a record of `kind` with the id `id` belongs to, or null when there is no such record. */
export function classOfRecord(db, kind, id) {
  const entry = recordKinds[kind];
  if (!entry) throw new Error(`Unknown record kind ${kind}`);
  return db.prepare(entry.sql).get(id)?.class_id ?? null;
}

/**
 * Refuses a record of `kind` the scope does not see exactly as its loader
 * refuses one that does not exist: the same `NotFoundError`, so a page is a
 * path with nothing behind it and an API call a 404 that cannot be told from
 * a missing id (design D2, D3). A record that does not exist passes, and its
 * loader refuses it as before. Answers `id`.
 */
export function visibleRecord(db, scope, kind, id) {
  if (!scope || scope.all) return id;
  const classId = classOfRecord(db, kind, id);
  if (classId !== null && !seesClass(scope, classId)) throw recordKinds[kind].missing(id);
  return id;
}

/**
 * Puts a student on a class's roster during the year. Someone who left the
 * roster earlier and comes back is on it again from now, with their records
 * from before still theirs.
 */
export function addToRoster(db, classId, person) {
  getClass(db, classId);
  const student = normalizePerson(person);
  const roster = inTransaction(db, () => {
    upsertStudent(db, student);
    const entry = db
      .prepare("SELECT left_at FROM roster_entry WHERE class_id = ? AND username = ?")
      .get(classId, student.username);
    if (entry && entry.left_at === null) {
      throw new ConflictError("exam.errors.classes.onRosterAlready", { username: student.username });
    }
    if (entry) {
      db.prepare("UPDATE roster_entry SET left_at = NULL WHERE class_id = ? AND username = ?").run(
        classId,
        student.username
      );
    } else {
      db.prepare("INSERT INTO roster_entry (class_id, username, joined_at) VALUES (?, ?, ?)").run(
        classId,
        student.username,
        now()
      );
    }
    // A student who joins has not written, so the make-ups ahead take them in (makeup-for-everyone-not-written D1).
    refreshClassMakeups(db, classId);
    return rosterOf(db, classId);
  });
  publishRosterChange({ classId, username: student.username });
  return roster;
}

/**
 * Takes a student off a class's roster. The entry is kept and marked as left,
 * so everything already recorded for them in the class's courses stays theirs
 * and visible to the class's teachers.
 */
export function removeFromRoster(db, classId, username) {
  getClass(db, classId);
  const key = typeof username === "string" ? username.trim().toLowerCase() : "";
  const roster = inTransaction(db, () => {
    const { changes } = db
      .prepare("UPDATE roster_entry SET left_at = ? WHERE class_id = ? AND username = ? AND left_at IS NULL")
      .run(now(), classId, key);
    if (changes === 0) throw new NotFoundError("exam.errors.classes.notOnRoster", { username: key });
    // Who leaves is no participant of a make-up ahead, retake or not.
    refreshClassMakeups(db, classId);
    return rosterOf(db, classId);
  });
  publishRosterChange({ classId, username: key });
  return roster;
}

/**
 * A class's roster changed during the year: `{ classId, username }` after a
 * student was added, came back or left (`submission-roster` D6). Told after
 * the change returned; a listener that acts on it defers its work, so it runs
 * after the outermost transaction committed. Internal to the process.
 */
const rosterChanges = new EventEmitter();
rosterChanges.setMaxListeners(0);

/** Calls `listener` with every roster change; answers the function that stops it. */
export function onRosterChange(listener) {
  rosterChanges.on("change", listener);
  return () => rosterChanges.off("change", listener);
}

/** Tells the listeners of `onRosterChange`; the roster writes here and an undone one (`undo.js`). */
export function publishRosterChange(change) {
  try {
    rosterChanges.emit("change", change);
  } catch {
    // A listener's failure never fails the roster change.
  }
}

/**
 * Updates the names of the people on a class's roster from `people` (what the
 * directory holds now, as `heldDirectoryPeople()` answers it). Membership is never touched: a person the directory no
 * longer lists, or lists in another class, stays where the roster has them.
 * Answers how many people's names were looked up.
 */
export function refreshNames(db, classId, people) {
  const roster = rosterOf(db, classId);
  const byUsername = new Map(people.map((person) => [person.username, person]));
  let refreshed = 0;
  inTransaction(db, () => {
    const update = db.prepare(
      "UPDATE student SET given_name = ?, family_name = ?, names_refreshed_at = ? WHERE username = ?"
    );
    for (const entry of roster) {
      const person = byUsername.get(entry.username);
      if (!person) continue;
      const given = person.firstName?.trim() || entry.givenName;
      const family = person.lastName?.trim() || entry.familyName;
      update.run(given ?? null, family ?? null, now(), entry.username);
      refreshed += 1;
    }
  });
  return refreshed;
}

// --------------------------------------------------------------------- courses

/**
 * A config sheet's weights: one whole percentage per category, 0 to 100, that
 * together make 100. Anything else is refused rather than repaired.
 */
export function normalizeWeights(weights) {
  if (weights === null || typeof weights !== "object" || Array.isArray(weights)) {
    throw new InvalidInputError("exam.errors.classes.weightsShape");
  }
  const unknown = Object.keys(weights).filter((key) => !weightCategories.includes(key));
  if (unknown.length > 0) {
    throw new InvalidInputError("exam.errors.classes.noWeightCategory", { names: unknown.join(", ") });
  }
  const normalized = {};
  for (const category of weightCategories) {
    const value = weights[category];
    if (!Number.isInteger(value) || value < 0 || value > 100) {
      throw new InvalidInputError("exam.errors.classes.weightRange", { category });
    }
    normalized[category] = value;
  }
  const sum = weightCategories.reduce((total, category) => total + normalized[category], 0);
  if (sum !== 100) {
    throw new InvalidInputError("exam.errors.classes.weightsSum", { sum });
  }
  return normalized;
}

/**
 * The winter semester's share in the year grade: a whole percentage from 0 to
 * 100 (`year-grade`). The summer semester has the rest.
 */
export function normalizeWinterShare(share) {
  if (!Number.isInteger(share) || share < 0 || share > 100) {
    throw new InvalidInputError("exam.errors.classes.winterShare");
  }
  return share;
}

function normalizeLanguage(language) {
  if (!languages.includes(language)) {
    throw new InvalidInputError("exam.errors.classes.courseLanguage", { languages: languages.join(", ") });
  }
  return language;
}

function normalizeSubject(subject) {
  const trimmed = typeof subject === "string" ? subject.trim() : "";
  if (trimmed.length === 0 || trimmed.length > 40) {
    throw new InvalidInputError("exam.errors.classes.courseSubject");
  }
  return trimmed;
}

function courseFromRow(row) {
  return {
    id: row.id,
    classId: row.class_id,
    subject: row.subject,
    language: row.language,
    weights: { ...defaultWeights, ...JSON.parse(row.weights) },
    winterShare: row.winter_share,
    curriculumId: row.curriculum_id ?? null,
    infoPagePath: row.info_page ?? null,
    // The forecast of its curriculum the plan shows behind its entries (`lesson-forecast`), or null.
    forecastId: row.forecast_id ?? null,
  };
}

/**
 * A course's info page as its page shows it (`lesson-plan`): its path,
 * whether it names no page (`dead`), whether the course's class can read it
 * under its own directive, and its link; null without one.
 */
function infoPageOf(corpusPath, className) {
  if (corpusPath === null || corpusPath === undefined) return null;
  const dead = !handoutResolves(corpusPath);
  return { path: corpusPath, dead, classReadable: !dead && readableByClassAt(corpusPath, className), href: dead ? null : pageHref(corpusPath) };
}

export function listCourses(db, classId) {
  return db
    .prepare("SELECT * FROM course WHERE class_id = ? ORDER BY subject COLLATE NOCASE")
    .all(classId)
    .map(courseFromRow);
}

// --------------------------------------------------------------------- lessons

/** A teacher's name as lessons show it: family and given name where the directory (`people`) knows them, else the username. */
export function lessonTeacherName(people, username) {
  const person = findPerson(people, username);
  return [person?.lastName, person?.firstName].filter(Boolean).join(" ") || username;
}

/**
 * `rows` of a lesson and one of its teachers, with their course's subject, as
 * lessons (`course-timetable`, course-lesson-teachers design D4): only those
 * whose period is configured, the teacher by name where the directory
 * (`people`) knows them, and `title`, the name the lesson is shown by: its
 * display name, or else the subject.
 */
function lessonsFrom(rows, periods, people) {
  const configured = new Set(periods.map((period) => period.n));
  return rows
    .filter((row) => configured.has(row.period))
    .map((row) => ({
      weekday: row.weekday,
      period: row.period,
      username: row.username,
      name: lessonTeacherName(people, row.username),
      label: row.label,
      title: row.label ?? row.subject,
    }));
}

/**
 * The lessons of a course, one per lesson and teacher, by weekday, period and
 * teacher; none without `periods`. A lesson of two teachers is two entries,
 * so whoever counts lessons as someone's own reads it per teacher.
 */
export function courseLessons(db, courseId, periods, people = null) {
  if (periods.length === 0) return [];
  const rows = db
    .prepare(
      `SELECT l.weekday, l.period, l.label, t.username, k.subject FROM course_lesson l
       JOIN course_lesson_teacher t ON t.course_id = l.course_id AND t.weekday = l.weekday AND t.period = l.period
       JOIN course k ON k.id = l.course_id
       WHERE l.course_id = ? ORDER BY l.weekday, l.period, t.username`
    )
    .all(courseId);
  return lessonsFrom(rows, periods, people);
}

/**
 * The lessons of a course, each once, as the grid and MCP show them:
 * `{ weekday, period, label, title, teachers: [{ username, name }] }`.
 */
export function courseLessonCells(db, courseId, periods, people = null) {
  return cellsOf(courseLessons(db, courseId, periods, people));
}

/** Per-teacher `lessons` (`courseLessons`) grouped into one entry per weekday and period. */
export function cellsOf(lessons) {
  const cells = new Map();
  for (const { weekday, period, username, name, label, title } of lessons) {
    const key = `${weekday}-${period}`;
    if (!cells.has(key)) cells.set(key, { weekday, period, label, title, teachers: [] });
    cells.get(key).teachers.push({ username, name });
  }
  return [...cells.values()];
}

/**
 * The teachers a lesson of a course of the class `classId` may be given
 * (course-lesson-teachers design D3): those entered in the class, each
 * `{ username, name }` in the order of the class's list.
 */
export function lessonTeacherChoices(db, classId, people = null) {
  return listClassTeachers(db, classId, people).map(({ username }) => ({ username, name: lessonTeacherName(people, username) }));
}

/** The lessons of the other courses of the class of `course`, each with its course's `subject`. */
export function otherClassLessons(db, course, periods, people = null) {
  if (periods.length === 0) return [];
  return listCourses(db, course.classId)
    .filter((other) => other.id !== course.id)
    .flatMap((other) => courseLessons(db, other.id, periods, people).map((lesson) => ({ ...lesson, subject: other.subject, courseId: other.id })));
}

/** Per-teacher `lessons`, each saying whether it is `username`'s own. */
export function withMine(lessons, username) {
  return lessons.map((lesson) => ({ ...lesson, mine: lesson.username === username }));
}

/** Lesson `cells`, each saying whether `username` is among its teachers. */
export function withMineCells(cells, username) {
  return cells.map((cell) => ({ ...cell, mine: cell.teachers.some((teacher) => teacher.username === username) }));
}

/** The usernames teaching the stored lesson of a course at `weekday` and `period`, in order. */
function storedTeachers(db, courseId, weekday, period) {
  return db
    .prepare("SELECT username FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ? ORDER BY username")
    .all(courseId, weekday, period)
    .map((row) => row.username);
}

/**
 * The teachers of one lesson as they will be stored (design D3): `teachers`
 * lowercased and distinct, each entered in the course's class (`entered`) or
 * already teaching the stored lesson. Without `teachers` the stored lesson
 * keeps its own, and a new one gets `caller` when they are entered in the
 * class; otherwise the lesson is refused, naming weekday and period.
 */
function lessonTeachers(teachers, { stored, entered, caller, weekday, period }) {
  const at = { weekday: String(weekday), period: String(period) };
  if (teachers === undefined || teachers === null) {
    if (stored.length > 0) return stored;
    if (caller && entered.has(caller)) return [caller];
    throw new InvalidInputError("exam.errors.classes.lessonTeachers", at);
  }
  if (!Array.isArray(teachers) || teachers.some((teacher) => typeof teacher !== "string")) throw new InvalidInputError("exam.errors.classes.lessonTeachers", at);
  const keys = [...new Set(teachers.map((teacher) => teacher.trim().toLowerCase()).filter(Boolean))];
  if (keys.length === 0) throw new InvalidInputError("exam.errors.classes.lessonTeachers", at);
  const outside = keys.find((key) => !entered.has(key) && !stored.includes(key));
  if (outside !== undefined) throw new InvalidInputError("exam.errors.classes.lessonTeacherNotInClass", { ...at, username: outside });
  return keys.sort();
}

/**
 * A list of a course's lessons `{ weekday, period, label?, teachers? }` as it
 * is stored, refused as a whole for a weekday outside Monday to Friday, a
 * period the deployment does not configure, a display name over 40
 * characters, or teachers that may not be chosen (`lessonTeachers`). A
 * weekday and period named twice is one lesson, the later one's.
 *
 * `courseId` and `caller` decide the teachers; without `courseId` only the
 * rest is checked and `teachers` is left out of the answer.
 */
export function checkedLessons(lessons, periods, { db = null, courseId = null, caller = null } = {}) {
  if (!Array.isArray(lessons)) throw new InvalidInputError("exam.errors.classes.lessonList");
  if (lessons.length > 0 && periods.length === 0) throw new InvalidInputError("exam.errors.classes.lessonsWithoutPeriods");
  const entered = courseId === null ? null : new Set(listClassTeachers(db, getCourse(db, courseId).classId).map((teacher) => teacher.username));
  const checked = new Map();
  for (const lesson of lessons) {
    const { weekday, period, label = null, teachers } = lesson ?? {};
    if (!Number.isInteger(weekday) || weekday < 1 || weekday > 5) throw new InvalidInputError("exam.errors.classes.lessonWeekday");
    if (!periods.some((candidate) => candidate.n === period)) throw new InvalidInputError("exam.errors.classes.lessonPeriod", { period: String(period) });
    if (label !== null && typeof label !== "string") throw new InvalidInputError("exam.errors.classes.lessonLabel");
    const name = (label ?? "").replace(/\p{Cc}+/gu, " ").trim();
    if ([...name].length > 40) throw new InvalidInputError("exam.errors.classes.lessonLabel");
    const entry = { weekday, period, label: name || null };
    if (entered) entry.teachers = lessonTeachers(teachers, { stored: storedTeachers(db, courseId, weekday, period), entered, caller, weekday, period });
    checked.set(`${weekday}-${period}`, entry);
  }
  return [...checked.values()];
}

/** Stores the checked `lessons` of a course, each with its teachers; the cells must be free. */
function insertLessons(db, courseId, lessons) {
  const cell = db.prepare("INSERT INTO course_lesson (course_id, weekday, period, label) VALUES (?, ?, ?, ?)");
  const teacher = db.prepare("INSERT INTO course_lesson_teacher (course_id, weekday, period, username) VALUES (?, ?, ?, ?)");
  for (const { weekday, period, label, teachers } of lessons) {
    cell.run(courseId, weekday, period, label);
    for (const username of teachers) teacher.run(courseId, weekday, period, username);
  }
}

/** Removes the lesson of a course at `weekday` and `period`, its teachers with it. */
function deleteLesson(db, courseId, weekday, period) {
  db.prepare("DELETE FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ?").run(courseId, weekday, period);
  db.prepare("DELETE FROM course_lesson WHERE course_id = ? AND weekday = ? AND period = ?").run(courseId, weekday, period);
}

/**
 * Replaces all lessons of a course with `lessons`, whoever teaches them, all
 * or nothing (course-lesson-teachers design D3); a lesson in a period the
 * deployment no longer configures stays, as nobody is shown it. `caller` is
 * who asks: a new lesson without teachers becomes theirs.
 */
export function setCourseLessons(db, courseId, lessons, periods, { caller = null } = {}) {
  if (getCourse(db, courseId).year.closed) throw new ConflictError("exam.errors.years.closed");
  const checked = checkedLessons(lessons, periods, { db, courseId, caller });
  inTransaction(db, () => {
    const cells = db.prepare("SELECT weekday, period FROM course_lesson WHERE course_id = ?").all(courseId);
    const configured = new Set(periods.map((period) => period.n));
    for (const { weekday, period } of cells) if (configured.has(period)) deleteLesson(db, courseId, weekday, period);
    insertLessons(db, courseId, checked);
  });
}

/**
 * Sets the lesson of a course at `weekday` and `period` to `value`,
 * `{ label, teachers }`, or removes it with `null` (design D3): what the grid
 * saves for one cell. Refused like `setCourseLessons`.
 */
export function setCourseLesson(db, courseId, weekday, period, value, periods, { caller = null } = {}) {
  if (getCourse(db, courseId).year.closed) throw new ConflictError("exam.errors.years.closed");
  const [checked] = checkedLessons([{ ...(value ?? {}), weekday, period }], periods, value === null ? {} : { db, courseId, caller });
  inTransaction(db, () => {
    deleteLesson(db, courseId, checked.weekday, checked.period);
    if (value !== null) insertLessons(db, courseId, [checked]);
  });
}

/**
 * A course with the class and school year it belongs to; with `periods`, the
 * school's, also its lessons (`course-timetable`), their teachers named from
 * the directory `people`.
 */
export function getCourse(db, id, { periods = null, people = null } = {}) {
  const row = db.prepare("SELECT * FROM course WHERE id = ?").get(id);
  if (!row) throw new NotFoundError("exam.errors.classes.noCourse", { id });
  const klass = db.prepare("SELECT * FROM class WHERE id = ?").get(row.class_id);
  const course = courseFromRow(row);
  const grade = gradeOfClass(klass.name);
  const year = getYear(db, klass.school_year_id);
  return {
    ...course,
    className: klass.name,
    // The grade it works on (`curriculum-grades`), or null for a class without one: then the whole curriculum.
    grade,
    // The class over its school years its class is (`study-programmes`), or null: whose layer of the curriculum it works on.
    cohort: cohortOf(klass.name, year),
    year,
    categoriesInUse: categoriesInUse(course),
    // The curriculum it uses, with the lesson plans of its grade to choose from, and its info page (`curriculum`, `lesson-plan`).
    curriculum: curriculumOfCourse(db, course.curriculumId, grade),
    // The forecast it chose, `{ id, name, grade }`, or null - also for one gone since or of another curriculum.
    forecast: forecastOfCourse(db, course.forecastId, course.curriculumId),
    infoPage: infoPageOf(course.infoPagePath, klass.name),
    ...(periods ? { lessons: courseLessons(db, id, periods, people) } : {}),
  };
}

/**
 * Creates the course `subject` for a class, in its school year. A class has
 * each subject once, however it is capitalized; a second attempt is refused.
 * The course has no owner - every teacher sees and edits it.
 *
 * The effective default winter share (40 %) lives here. The column's SQL
 * `DEFAULT 50` from migration 004 only filled rows that existed before it; no
 * insert relies on it, because every course is created through this function.
 */
export function createCourse(db, classId, { subject, language = "de", weights = defaultWeights, winterShare = 40, scale = defaultScale } = {}) {
  getClass(db, classId);
  const values = {
    subject: normalizeSubject(subject),
    language: normalizeLanguage(language),
    weights: normalizeWeights(weights),
    winterShare: normalizeWinterShare(winterShare),
  };
  try {
    // The course and its grading scale together (mcp-write-tools D3).
    const id = inTransaction(db, () => {
      const { lastInsertRowid } = db
        .prepare("INSERT INTO course (class_id, subject, language, weights, winter_share) VALUES (?, ?, ?, ?, ?)")
        .run(classId, values.subject, values.language, JSON.stringify(values.weights), values.winterShare);
      writeScale(db, Number(lastInsertRowid), scale);
      giveSubjectColours(db);
      return Number(lastInsertRowid);
    });
    return getCourse(db, id);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("exam.errors.classes.courseExists", { subject: values.subject });
    }
    throw error;
  }
}

/**
 * Changes a course's language or its config sheet - the weights and the winter
 * semester's share in the year grade. New values apply to every student and
 * every semester of the course; proposals are computed on read, so they follow
 * at once, and overrides are not touched.
 */
export function updateCourse(db, id, { subject, language, weights, winterShare, curriculumId, infoPage, forecastId } = {}) {
  const course = getCourse(db, id);
  const next = {
    subject: subject === undefined ? course.subject : normalizeSubject(subject),
    language: language === undefined ? course.language : normalizeLanguage(language),
    weights: weights === undefined ? course.weights : normalizeWeights(weights),
    winterShare: winterShare === undefined ? course.winterShare : normalizeWinterShare(winterShare),
    curriculumId: curriculumId === undefined ? course.curriculumId : checkedCurriculumId(db, curriculumId),
    infoPage: infoPage === undefined ? course.infoPagePath : checkedInfoPage(infoPage),
  };
  // The forecast it chooses has to belong to the curriculum it will use; a
  // changed curriculum without one clears it (several-lesson-plans D2).
  const curriculumChanged = curriculumId !== undefined && next.curriculumId !== course.curriculumId;
  next.forecastId = forecastId !== undefined ? checkedForecastId(db, forecastId, next.curriculumId, course.grade) : curriculumChanged ? null : course.forecastId;
  const forecastWritten = forecastId !== undefined || curriculumChanged;
  // A curriculum, an info page or the forecast in a closed year is refused like any change of it (`school-year-change`).
  if ((curriculumId !== undefined || infoPage !== undefined || forecastId !== undefined) && course.year.closed) throw new ConflictError("exam.errors.years.closed");
  try {
    // The plan's choices are written only when given, so the rest stays a write of what it always was.
    const plan = [
      ...(curriculumId === undefined ? [] : [["curriculum_id", next.curriculumId]]),
      ...(infoPage === undefined ? [] : [["info_page", next.infoPage]]),
      ...(forecastWritten ? [["forecast_id", next.forecastId]] : []),
    ];
    db.prepare(`UPDATE course SET subject = ?, language = ?, weights = ?, winter_share = ?${plan.map(([column]) => `, ${column} = ?`).join("")} WHERE id = ?`).run(
      next.subject,
      next.language,
      JSON.stringify(next.weights),
      next.winterShare,
      ...plan.map(([, value]) => value),
      id
    );
    if (next.subject !== course.subject) giveSubjectColours(db);
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.classes.courseExists", { subject: next.subject });
    throw error;
  }
  return getCourse(db, id);
}

/**
 * A forecast a course may choose: null for none, else one of the curriculum
 * `curriculumId` that belongs to the course's `grade` (`curriculum-grades`); a
 * course without a grade chooses among all of its curriculum.
 */
function checkedForecastId(db, value, curriculumId, grade = null) {
  if (value === null) return null;
  const row = Number.isInteger(value) && hasForecasts(db) ? db.prepare("SELECT * FROM forecast WHERE id = ?").get(value) : null;
  if (!row) throw new NotFoundError("exam.errors.forecast.noForecast");
  if (row.curriculum_id !== curriculumId) throw new InvalidInputError("exam.errors.forecast.otherCurriculum");
  if (grade !== null && (row.grade ?? grade) !== grade) throw new InvalidInputError("exam.errors.forecast.otherGrade", { grade: row.grade, own: grade });
  return value;
}

/** The forecast a course chose as `{ id, name, grade }`, or null: none, gone, or not of its curriculum. */
function forecastOfCourse(db, forecastId, curriculumId) {
  if (forecastId === null || forecastId === undefined || !hasForecasts(db)) return null;
  const row = db.prepare("SELECT * FROM forecast WHERE id = ? AND curriculum_id = ?").get(forecastId, curriculumId);
  return row ? { id: row.id, name: row.name, grade: row.grade ?? null } : null;
}

/** A curriculum id a course may use: null for none, else one that exists. */
function checkedCurriculumId(db, value) {
  if (value === null) return null;
  if (!Number.isInteger(value) || !db.prepare("SELECT 1 FROM curriculum WHERE id = ?").get(value)) {
    throw new NotFoundError("exam.errors.curriculum.noCurriculum");
  }
  return value;
}

/** An info page as stored: null for none, else a corpus path that names a page now. */
function checkedInfoPage(value) {
  if (value === null || value === "") return null;
  let corpusPath;
  try {
    corpusPath = handoutPath(value);
  } catch {
    throw new InvalidInputError("exam.errors.curriculum.path", { path: String(value) });
  }
  if (!handoutResolves(corpusPath)) throw new InvalidInputError("exam.errors.curriculum.path", { path: corpusPath });
  return corpusPath;
}

/**
 * Copies a course of an earlier year into the class `classId`: its subject,
 * language, weights, winter share and grading scale, and nothing else - no
 * column, result or test (exam-year-change design D6, mcp-write-tools D3).
 */
export function copyCourse(db, courseId, classId) {
  const source = getCourse(db, courseId);
  return createCourse(db, classId, {
    subject: source.subject,
    language: source.language,
    weights: source.weights,
    winterShare: source.winterShare,
    scale: storedScale(db, courseId),
  });
}

/**
 * Deletes a course nothing depends on: no gradebook column (an empty one
 * counts), no result, no semester grade and no online test (design D8). The
 * refusal names each by its count.
 */
export function deleteCourse(db, id) {
  const course = getCourse(db, id);
  const count = (sql) => db.prepare(sql).get(id).n;
  const held = {
    columns: count("SELECT COUNT(*) AS n FROM assessment WHERE course_id = ?"),
    entries: count("SELECT COUNT(*) AS n FROM manual_entry e JOIN assessment a ON a.id = e.assessment_id WHERE a.course_id = ?"),
    grades: count("SELECT COUNT(*) AS n FROM semester_grade WHERE course_id = ?"),
    tests: count("SELECT COUNT(*) AS n FROM test WHERE course_id = ?") + count("SELECT COUNT(*) AS n FROM question_usage WHERE course_id = ?"),
  };
  if (Object.values(held).some((n) => n > 0)) throw new ConflictError("exam.errors.classes.courseInUse", { subject: course.subject, ...held });
  db.prepare("DELETE FROM course WHERE id = ?").run(id);
  return { deleted: id, classId: course.classId };
}

// ------------------------------------------------------------ the next year

/** The school year before `year` by its start, or null for the first one. */
export function previousYear(db, year) {
  const row = db.prepare("SELECT * FROM school_year WHERE starts_on < ? ORDER BY starts_on DESC LIMIT 1").get(year.startsOn);
  return row ? yearFromRow(row) : null;
}

/**
 * The class a class moves up to the next year: the leading year digit raised
 * by one (`3ahif` → `4ahif`). A fifth-year class, or one whose name does not
 * start with a digit from 1 to 4, has none.
 */
export function successorName(name) {
  const match = /^([1-4])(.*)$/.exec(name);
  return match ? `${Number(match[1]) + 1}${match[2]}` : null;
}

/**
 * What the year `yearId` is offered from the year before it (exam-year-change
 * design D6): for each of that year's classes the successor's name, or none,
 * and whether it exists in `yearId` already; last year's roster - those who
 * did not leave - and the directory's current members of the successor
 * (`people`, null while the directory holds nothing), each person flagged
 * whether they were on last year's roster; the class's courses to copy; and
 * its teachers (class-bound-teachers, task 3.3): last year's, flagged
 * `lastYear` to be offered ticked, then the directory's other teachers. A
 * known teacher is never offered for the roster. Reading a closed year is
 * allowed.
 */
export function nextYearProposal(db, yearId, people) {
  const year = getYear(db, yearId);
  const previous = previousYear(db, year);
  if (!previous) return { year, previous: null, classes: [] };
  const existing = new Map(
    db.prepare("SELECT id, name FROM class WHERE school_year_id = ?").all(yearId).map((row) => [row.name, row.id])
  );
  const classes = db
    .prepare("SELECT * FROM class WHERE school_year_id = ? ORDER BY name")
    .all(previous.id)
    .map((row) => {
      const successor = successorName(row.name);
      const proposal = { from: { id: row.id, name: row.name }, name: successor, existing: successor ? (existing.get(successor) ?? null) : null };
      if (!successor || proposal.existing !== null) return proposal;
      const offered = (person) => !isKnownTeacher(people, person.username);
      const lastRoster = rosterOf(db, row.id)
        .filter((entry) => entry.leftAt === null && offered(entry))
        .map((entry) => ({ username: entry.username, givenName: entry.givenName, familyName: entry.familyName, lastYear: true }));
      const onLastRoster = new Set(lastRoster.map((person) => person.username));
      const directory = classCandidates(people, successor);
      const newcomers = directory.ready
        ? directory.candidates.filter((person) => !onLastRoster.has(person.username)).map((person) => ({ ...person, lastYear: false }))
        : [];
      const courses = listCourses(db, row.id).map((course) => ({ id: course.id, subject: course.subject, language: course.language }));
      const lastTeachers = listClassTeachers(db, row.id, people).map((teacher) => ({ ...teacher, lastYear: true }));
      const enteredLastYear = new Set(lastTeachers.map((teacher) => teacher.username));
      const otherTeachers = directoryTeachers(people)
        .filter((teacher) => !enteredLastYear.has(teacher.username))
        .map((teacher) => ({ ...teacher, lastYear: false }));
      return { ...proposal, people: [...lastRoster, ...newcomers], courses, teachers: [...lastTeachers, ...otherTeachers] };
    });
  return { year, previous, classes };
}

/**
 * Creates the successor of last year's class `from` in the year `yearId`, with
 * the people the admin ticked (`students`, as `createClass` takes them), the
 * teachers confirmed for it (`teachers`, usernames checked against
 * `directory`) and copies of the courses `courseIds` of `from`, all in one
 * transaction. Last year's class keeps its own teachers.
 */
export function createNextClass(db, yearId, { from, students = [], teachers = [], directory = null, courseIds = [] } = {}) {
  const year = getYear(db, yearId);
  const source = Number.isInteger(from) ? db.prepare("SELECT * FROM class WHERE id = ?").get(from) : undefined;
  if (!source) throw new NotFoundError("exam.errors.classes.noClass", { id: from });
  const previous = previousYear(db, year);
  if (!previous || source.school_year_id !== previous.id) {
    throw new InvalidInputError("exam.errors.years.notPreviousYear", { name: source.name.toUpperCase() });
  }
  const name = successorName(source.name);
  if (!name) throw new InvalidInputError("exam.errors.years.noSuccessor", { name: source.name.toUpperCase() });
  if (!Array.isArray(courseIds)) throw new InvalidInputError("exam.errors.years.courseList");
  const own = new Set(listCourses(db, source.id).map((course) => course.id));
  if (!courseIds.every((id) => own.has(id))) throw new InvalidInputError("exam.errors.years.courseList");
  return inTransaction(db, () => {
    const klass = createClass(db, yearId, { name, students, teachers, directory });
    for (const courseId of courseIds) copyCourse(db, courseId, klass.id);
    return getClass(db, klass.id);
  });
}
