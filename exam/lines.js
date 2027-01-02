/**
 * The lines of a curriculum (`curriculum-lines`, curriculum-lines design 1, 2,
 * 6): a teacher's way through a subject - where the blocks stand, the
 * competences and which block covers which -, which a class follows, and of
 * which a class that is planned for itself holds a copy.
 *
 * A line is a row of `line` (migration 068). A teachers' line has a name and
 * owners; a class's copy has neither and carries the class over its years
 * (`cohortOf`), the line it was copied from and the day it was cut loose.
 * Everything a line holds hangs on its id, so `effectiveLine` is the one
 * lookup of "what holds for this class in this subject", and every reader
 * then asks the same tables for a teachers' line and for a class's copy.
 *
 * What a line holds is read and written elsewhere, by the line's id: its
 * places in `class-curriculum.js`, its competences, links and ticks in
 * `competences.js`. This module holds the lines themselves, who follows which,
 * the cut and the way back, and who may change one (`mayChangeLine`).
 *
 * A line belongs to one regulation of its curriculum (`regulations`,
 * two-regulations design 4), named when it is made and never changed: a
 * class's copy to that of the line it was copied from. Each regulation has a
 * default line of its own, and a class chooses among the lines of the
 * regulation that holds for it (`regulationFor`). A class that chose its line
 * before its regulation was started keeps it, and everything of the class is
 * read by that line's regulation.
 */

import { classesOfCohort, ConflictError, dateParam, ForbiddenError, inTransaction, InvalidInputError, lessonTeacherName, NotFoundError, now, problemAt, seesClass, viennaToday } from "./classes.js";
import { currentClassOf, dayBefore, hasItemUse, hasOffered, itemUseOf, pageTitle, placesOf, refuseClosedLine, teachesIn } from "./class-curriculum.js";
import { settleLine } from "./competences.js";
import { counterpartsIn, entryOfClass, hasRegulations, regulationFor, regulationMeant, regulationOf, regulationsOf } from "./regulations.js";

const nameMax = 80;
const ownersMax = 30;

/** Whether the database holds lines yet (migration 068). */
export function hasLines(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'line'").get() !== undefined;
}

// ------------------------------------------------------------------- checks

function checkedName(value) {
  const text = typeof value === "string" ? value.replace(/\p{Cc}+/gu, " ").trim() : "";
  if (text === "" || [...text].length > nameMax) throw new InvalidInputError("exam.errors.lines.name", { max: nameMax });
  return text;
}

/** The owners as stored: usernames in lower case, each once, by name. */
function checkedOwners(value) {
  if (!Array.isArray(value) || value.length > ownersMax) throw new InvalidInputError("exam.errors.lines.owners", { max: ownersMax });
  const owners = value.map((each) => (typeof each === "string" ? each.trim().toLowerCase() : ""));
  if (owners.some((each) => each === "" || each.length > 256 || /\s/.test(each))) throw new InvalidInputError("exam.errors.lines.owners", { max: ownersMax });
  return [...new Set(owners)].sort();
}

function curriculumRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
  return row;
}

/** A line's row by its id. */
export function lineRow(db, id) {
  const row = Number.isInteger(id) && hasLines(db) ? db.prepare("SELECT * FROM line WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.lines.none");
  return row;
}

/** A teachers' line by its id: a class's copy is none here. */
function teachersLine(db, id) {
  const row = lineRow(db, id);
  if (row.name === null) throw new NotFoundError("exam.errors.lines.none");
  return row;
}

function refuseTaken(db, curriculumId, name, exceptId = null) {
  const taken = db.prepare("SELECT id, name FROM line WHERE curriculum_id = ? AND name IS NOT NULL").all(curriculumId);
  if (taken.some((row) => row.id !== exceptId && row.name.toLowerCase() === name.toLowerCase())) throw new ConflictError("exam.errors.lines.nameTaken", { name });
}

// ------------------------------------------------------------------ reading

export const ownersOf = (db, lineId) => db.prepare("SELECT username FROM line_owner WHERE line_id = ? ORDER BY username").all(lineId).map((row) => row.username);

const cohortOfLine = (row) => (row.class_letters === null ? null : { letters: row.class_letters, entry: row.class_entry });

/**
 * A line as every answer tells it: `{ id, curriculumId, name, owners,
 * default, copiedFrom }` for a teachers' line, `copiedFrom` `{ id, name }` of
 * the line it is a copy of or null. A class's copy has `name` null and no
 * owners, and says `own: true`, `cohort`, `cutAt` (the day it was cut loose,
 * an ISO date) and `copiedFrom` as `{ id, name, gone }`: `gone` when that line
 * was deleted since, `id` null then; null for a copy of nothing. Both say
 * `regulationId`, the regulation the line belongs to, and `default` is
 * whether it is that regulation's default line.
 */
export function lineView(db, row) {
  const from = row.copied_from === null ? null : db.prepare("SELECT id, name FROM line WHERE id = ?").get(row.copied_from);
  if (row.name === null) {
    const copiedFrom = from ? { id: from.id, name: from.name, gone: false } : row.copied_from_name !== null ? { id: null, name: row.copied_from_name, gone: true } : null;
    return { id: row.id, curriculumId: row.curriculum_id, regulationId: row.regulation_id ?? null, name: null, owners: [], default: false, own: true, cohort: cohortOfLine(row), cutAt: row.cut_at === null ? null : row.cut_at.slice(0, 10), closedAt: row.closed_at ? viennaToday(row.closed_at) : null, copiedFrom };
  }
  const isDefault = regulationsOf(db, row.curriculum_id).some((regulation) => regulation.defaultLineId === row.id);
  return { id: row.id, curriculumId: row.curriculum_id, regulationId: row.regulation_id ?? null, name: row.name, owners: ownersOf(db, row.id), default: isDefault, copiedFrom: from ? { id: from.id, name: from.name } : row.copied_from_name !== null ? { id: null, name: row.copied_from_name, gone: true } : null };
}

/** One line (`lineView`), a teachers' line or a class's copy. */
export const getLine = (db, id) => lineView(db, lineRow(db, id));

/** The teachers' lines of a curriculum by name (`lineView`), with `regulationId` those of that regulation alone; a class's copy is not among them. */
export function linesOf(db, curriculumId, regulationId = null) {
  if (curriculumId === null || curriculumId === undefined || !hasLines(db)) return [];
  return db
    .prepare("SELECT * FROM line WHERE curriculum_id = ? AND name IS NOT NULL ORDER BY name COLLATE NOCASE, id")
    .all(curriculumId)
    .filter((row) => regulationId === null || row.regulation_id === regulationId)
    .map((row) => lineView(db, row));
}

/** The id of the default line of a curriculum for the classes that started in `entry`, or null: that of their regulation (`regulationFor`), without a year that of the classes that start in the current school year. */
export function defaultLineId(db, curriculumId, entry = null) {
  if (curriculumId === null || curriculumId === undefined || !hasLines(db)) return null;
  return regulationFor(db, curriculumId, entry)?.defaultLineId ?? null;
}

/** Owners with their names from the directory `people`: `[{ username, name }]`. */
export const namedOwners = (owners, people = null) => owners.map((username) => ({ username, name: lessonTeacherName(people, username) }));

// --------------------------------------------------------- a class's line

/** Whether a class's choice of a line holds from a day yet (migration 070). */
export function hasStretches(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('class_line') WHERE name = 'from_date'").get() !== undefined;
}

/** The rows of `class_line` of the class over the years `cohort` in curriculum `curriculumId`, by the day each holds from: the first from the start (`from_date` empty). */
function stretchRows(db, cohort, curriculumId) {
  if (!cohort) return [];
  if (!hasStretches(db)) return db.prepare("SELECT * FROM class_line WHERE letters = ? AND entry = ? AND curriculum_id = ?").all(cohort.letters, cohort.entry, curriculumId);
  return db.prepare("SELECT * FROM class_line WHERE letters = ? AND entry = ? AND curriculum_id = ? ORDER BY from_date").all(cohort.letters, cohort.entry, curriculumId);
}

/** The row of `class_line` that holds for the class on `date`: the one with the latest day on or before it. ISO days sort as text, and the empty day before each. Null for a class that chose nothing. */
const classLineRow = (db, cohort, curriculumId, date = viennaToday()) => stretchRows(db, cohort, curriculumId).findLast((row) => (row.from_date ?? "") <= date) ?? null;

/** The row of the line the class chose or holds as its own copy today, or null for a class that chose none and so follows its regulation's default line. */
export function chosenLine(db, cohort, curriculumId, today = viennaToday()) {
  const chosen = classLineRow(db, cohort, curriculumId, today);
  return chosen === null ? null : (db.prepare("SELECT * FROM line WHERE id = ?").get(chosen.line_id) ?? null);
}

/**
 * The line that holds for the class over the years `cohort` in curriculum
 * `curriculumId` on `date`, today without one (design 1, line-takeover design
 * 1): the one chosen for it or its own copy, else the default line of the
 * regulation that holds for the class (`regulations`), else null - then the
 * class is taught where the school places the blocks and owes no competence.
 * For a day in a stretch that ended it is the class's closed copy of what it
 * followed then. A class without a grade, `cohort` null, chose none; `entry`
 * then says the year it started in (`entryOfClass`). Answers the line's row.
 */
export function effectiveLine(db, cohort, curriculumId, date = viennaToday(), entry = cohort?.entry ?? null) {
  if (curriculumId === null || curriculumId === undefined || !hasLines(db)) return null;
  const chosen = classLineRow(db, cohort, curriculumId, date);
  const id = chosen?.line_id ?? defaultLineId(db, curriculumId, entry);
  return id === null ? null : (db.prepare("SELECT * FROM line WHERE id = ?").get(id) ?? null);
}

/** The id of `effectiveLine`, or null. */
export const effectiveLineId = (db, cohort, curriculumId, date = viennaToday(), entry = cohort?.entry ?? null) => effectiveLine(db, cohort, curriculumId, date, entry)?.id ?? null;

/**
 * The day a course reads its class's line by (line-takeover design 6): the
 * last day of its school year once that year has ended, else `today`. A
 * change of line within a school year so holds for the whole course of that
 * year.
 */
export function dayOfCourse(course, today = viennaToday()) {
  const end = course.year?.endsOn ?? null;
  return end !== null && end < today ? end : today;
}

/** The line a course's class follows in the course's curriculum on the course's day (`dayOfCourse`), as an id or null; `course` as `getCourse` gives it. */
export function lineIdOfCourse(db, course, today = viennaToday()) {
  if (course.lineId !== undefined) return course.lineId;
  const curriculumId = course.curriculumId ?? course.curriculum?.id ?? null;
  return effectiveLineId(db, course.cohort ?? null, curriculumId, dayOfCourse(course, today), entryOfClass(course.cohort, course.year));
}

/**
 * Whether the class's copy `row` was made when its stretch ended
 * (`closeStretch`), of a line the class followed: such a copy is closed and
 * was never cut loose, so it has no `cut_at`. Else it is the class's own
 * planning.
 */
const madeByClosing = (row) => row.name === null && row.closed_at !== null && row.closed_at !== undefined && row.cut_at === null;

/**
 * The stretches of the class over the years `cohort` in curriculum
 * `curriculumId` (`line-takeover`, "A class's line holds from a day"), oldest
 * first: `[{ from, until, lineId, name, own, copiedFrom, closed, closedAt, by
 * }]`. `from` is null for "from the start" and `until` null for the open
 * one, both ISO days. `lineId` is the line that holds in the stretch: a
 * teachers' line, the class's own copy, or for a stretch that ended the
 * class's closed copy; null for a class that follows none. `own` says that
 * the class was planned for itself in it; `name` is the line's name, for an
 * ended stretch that of the line it followed (null for own planning and for
 * none), and `copiedFrom` `{ id, name, gone }` the line a copy was made from.
 * `closed` says that the stretch ended and `closedAt` the day its copy was
 * made. A class that chose nothing holds one stretch: the default line.
 */
export function stretchesOf(db, cohort, curriculumId) {
  if (curriculumId === null || curriculumId === undefined || !hasLines(db)) return [];
  const rows = stretchRows(db, cohort, curriculumId);
  const read = db.prepare("SELECT * FROM line WHERE id = ?");
  const told = (row, lineId, until) => {
    const line = lineId === null ? null : (read.get(lineId) ?? null);
    const view = line ? lineView(db, line) : null;
    const closing = line ? madeByClosing(line) : false;
    return {
      from: row?.from_date ? row.from_date : null,
      until,
      lineId: line?.id ?? null,
      name: line === null ? null : line.name !== null ? line.name : closing ? (view.copiedFrom?.name ?? null) : null,
      own: line !== null && line.name === null && !closing,
      copiedFrom: line !== null && line.name === null ? view.copiedFrom : null,
      closed: Boolean(line?.closed_at),
      closedAt: line?.closed_at ? viennaToday(line.closed_at) : null,
      by: row?.by ?? null,
    };
  };
  if (rows.length === 0) return [told(null, defaultLineId(db, curriculumId, cohort?.entry ?? null), null)];
  return rows.map((row, index) => told(row, row.line_id, index + 1 < rows.length ? dayBefore(rows[index + 1].from_date) : null));
}

/**
 * What a class follows in a curriculum, as the pages tell it: `{ line, chosen,
 * own, history }` - `line` (`lineView`) of the line that holds today or null,
 * `chosen` whether it was chosen for the class (else it is the default line),
 * `own` whether it is the class's copy, and `history`, the class's stretches
 * (`stretchesOf`). When the line belongs to another regulation than the one
 * that holds for the class - it was chosen before that one was started -,
 * `otherRegulation` says so: `{ line, class }`, the starting years of both as
 * `{ id, from, until }`.
 */
export function classLineOf(db, cohort, curriculumId, today = viennaToday()) {
  const row = effectiveLine(db, cohort, curriculumId, today);
  const chosen = classLineRow(db, cohort, curriculumId, today) !== null;
  const holds = regulationFor(db, curriculumId, cohort?.entry ?? null);
  const years = ({ id, from, until }) => ({ id, from, until });
  const other = row !== null && hasRegulations(db) && row.regulation_id !== holds.id ? { otherRegulation: { line: years(regulationOf(db, row.regulation_id)), class: years(holds) } } : {};
  return { line: row ? lineView(db, row) : null, chosen, own: row !== null && row.name === null, history: stretchesOf(db, cohort, curriculumId), ...other };
}

/**
 * The lines proposed for a class in a curriculum (`curriculum-lines`, "A
 * class follows a line"): those of the class's regulation owned by a teacher
 * the timetable names for that subject in the class of the current school
 * year. Only proposed: none is chosen by this.
 */
export function proposedLines(db, cohort, curriculumId) {
  const klass = currentClassOf(db, cohort);
  if (!klass || !hasLines(db)) return [];
  const teachers = new Set(
    db
      .prepare("SELECT DISTINCT t.username FROM course k JOIN course_lesson_teacher t ON t.course_id = k.id WHERE k.class_id = ? AND k.curriculum_id = ?")
      .all(klass.id, curriculumId)
      .map((row) => row.username)
  );
  return linesOf(db, curriculumId, regulationFor(db, curriculumId, cohort.entry)?.id ?? null).filter((line) => line.owners.some((owner) => teachers.has(owner)));
}

/**
 * The classes that follow line `lineId`, each as the class over its years
 * with the class of the current school year where there is one: `[{ cohort,
 * classId, name }]`, by name. A class that chose none follows the default
 * line of its regulation and is listed for it, as far as it has a course that
 * uses the curriculum. `name` is the current class's name, else the newest one's.
 */
export function followersOf(db, lineId) {
  const row = lineRow(db, lineId);
  if (row.name === null) return [];
  const found = new Map();
  const add = (cohort) => {
    const key = `${cohort.letters} ${cohort.entry}`;
    if (found.has(key)) return;
    const classes = classesOfCohort(db, cohort);
    const shown = currentClassOf(db, cohort) ?? classes.at(-1) ?? null;
    found.set(key, { cohort, classId: shown?.id ?? null, name: shown?.name ?? cohort.letters });
  };
  for (const each of db.prepare("SELECT letters, entry FROM class_line WHERE line_id = ?").all(lineId)) add({ letters: each.letters, entry: each.entry });
  const regulation = regulationsOf(db, row.curriculum_id).find((each) => each.defaultLineId === lineId);
  if (regulation) {
    // Every class with a course of the curriculum that the line's regulation holds for and that chose nothing.
    const classes = db.prepare("SELECT DISTINCT c.name, y.starts_on FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.curriculum_id = ?").all(row.curriculum_id);
    for (const klass of classes) {
      const grade = /^[1-9]/.test(klass.name) ? Number(klass.name[0]) : null;
      if (grade === null || klass.name.length < 2) continue;
      const cohort = { letters: klass.name.slice(1), entry: Number(klass.starts_on.slice(0, 4)) - grade + 1 };
      if (regulationFor(db, row.curriculum_id, cohort.entry).id === regulation.id && classLineRow(db, cohort, row.curriculum_id) === null) add(cohort);
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" }));
}

/** The classes that chose line `lineId` themselves: what keeps it from being deleted. */
const choosersOf = (db, lineId) => {
  const chosen = new Set(db.prepare("SELECT letters, entry FROM class_line WHERE line_id = ?").all(lineId).map((row) => `${row.letters} ${row.entry}`));
  return followersOf(db, lineId).filter((each) => chosen.has(`${each.cohort.letters} ${each.cohort.entry}`));
};

/**
 * The lines `lineIds` as a refusal or a preview names them (`subject-blocks`):
 * `{ lines, classes }` - the teachers' lines among them as `[{ id, name }]` by
 * name, and for the copies of classes the classes, `[{ classId, name }]`, the
 * class of the current school year where there is one, else the newest.
 */
export function layersNamed(db, lineIds) {
  const lines = [];
  const classes = [];
  for (const id of lineIds) {
    const row = db.prepare("SELECT * FROM line WHERE id = ?").get(id);
    if (!row) continue;
    if (row.name !== null) lines.push({ id: row.id, name: row.name });
    else {
      const cohort = cohortOfLine(row);
      const shown = currentClassOf(db, cohort) ?? classesOfCohort(db, cohort).at(-1) ?? null;
      classes.push({ classId: shown?.id ?? null, name: shown?.name ?? cohort.letters });
    }
  }
  const byName = (a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" });
  return { lines: lines.sort(byName), classes: classes.sort(byName) };
}

// ------------------------------------------------------------------- rights

/**
 * Whether a session may change line `line`, a row or a view (design 6): an
 * admin every one; a teacher a teachers' line they own, and a class's copy
 * when they see the class and the timetable names them for the subject in
 * the class of the current school year (`teachesIn`). `who` is `{ admin,
 * username, scope }`. A line without an owner is an admin's alone.
 */
export function mayChangeLine(db, who, line) {
  if (!line) return false;
  if (who.admin) return true;
  const row = line.curriculum_id !== undefined ? line : lineRow(db, line.id);
  if (row.name !== null) return Boolean(who.username) && ownersOf(db, row.id).includes(String(who.username).toLowerCase());
  return mayChangeClass(db, who, cohortOfLine(row), row.curriculum_id);
}

/** Whether a session may change the planning of the class over the years `cohort` in curriculum `curriculumId`: an admin, or a teacher who sees the class and teaches the subject there. */
export function mayChangeClass(db, who, cohort, curriculumId) {
  if (who.admin) return true;
  const klass = currentClassOf(db, cohort);
  if (!klass || !seesClass(who.scope, klass.id)) return false;
  return teachesIn(db, who.username, cohort, curriculumId);
}

/**
 * Refuses a write to line `line` by a session that may not change it; the
 * refusal names the owners, in `params.owners` and as the list `owners`.
 */
export function requireLineChange(db, who, line, people = null) {
  if (mayChangeLine(db, who, line)) return;
  const row = line.curriculum_id !== undefined ? line : lineRow(db, line.id);
  if (row.name === null) throw new ForbiddenError("exam.errors.classCurriculum.notYours");
  const owners = namedOwners(ownersOf(db, row.id), people);
  const error = new ForbiddenError(owners.length > 0 ? "exam.errors.lines.notYours" : "exam.errors.lines.adminOnly", { name: row.name, owners: owners.map((owner) => owner.name).join(", ") });
  error.owners = owners;
  throw error;
}

// ------------------------------------------------------------------ writing

/** The tables that hold what a line holds, each with its columns but the line's id; `key` are those that name a row. */
const everyHeldTable = Object.freeze([
  { table: "line_block", key: ["block_id"], columns: ["block_id", "grade", "semester", "by", "at"] },
  // What the line leaves out of the school's standard (`subject-blocks`, migration 069); the offered blocks it takes are rows of `line_block`.
  { table: "line_block_left", key: ["block_id"], columns: ["block_id", "by", "at"] },
  // The offers it takes and the pages of the standard it leaves out among the pages of a block (`block-page-offers`, migration 071).
  { table: "line_item_use", key: ["block_id", "path", "setup_id"], columns: ["block_id", "path", "setup_id", "by", "at"] },
  { table: "line_competence", key: ["competence_id"], columns: ["competence_id", "position", "name", "description", "semester", "grade", "legal_id", "written_at", "written_by", "written_via"] },
  { table: "line_block_competence", key: ["block_id", "competence_id"], columns: ["block_id", "competence_id"] },
  { table: "competence_page", key: ["path", "competence_id"], columns: ["competence_id", "curriculum_id", "path"] },
  { table: "competence_setup", key: ["setup_id", "competence_id"], columns: ["competence_id", "setup_id"] },
]);

/** Those of them the database holds: before migration 069 a line leaves nothing out, before 071 it chooses no pages. */
const heldTables = (db) => everyHeldTable.filter(({ table }) => (table !== "line_block_left" || hasOffered(db)) && (table !== "line_item_use" || hasItemUse(db)));

/** Copies what line `fromId` holds into line `toId`, which holds nothing: the places and with them the offered blocks it takes, what it leaves out, the pages it takes and leaves out, the competences under their ids, the links and the ticks. */
function copyHeld(db, fromId, toId, except = []) {
  for (const { table } of heldTables(db)) if (!except.includes(table)) copyTable(db, table, fromId, toId);
}

/** Copies the rows of one of the tables of `everyHeldTable` from line `fromId` into line `toId`. */
function copyTable(db, table, fromId, toId) {
  const columns = everyHeldTable.find((each) => each.table === table).columns.join(", ");
  db.prepare(`INSERT INTO ${table} (line_id, ${columns}) SELECT ?, ${columns} FROM ${table} WHERE line_id = ?`).run(toId, fromId);
}

/**
 * Hangs what line `fromId` holds, copied into `toId` of another regulation,
 * under the legal competences of that regulation (`regulations`, "Two
 * regulations meet in the legal competences they share"): each competence
 * under the counterpart of its legal competence, and one whose legal
 * competence has none there under none, with the grade it was taught in as
 * its own. Places, links and ticks hang on the competence and are copied as
 * they are.
 */
function copyHeldAcross(db, from, toId, regulationId) {
  copyHeld(db, from.id, toId, ["line_competence", "line_block_competence", "competence_page", "competence_setup"]);
  const counterpart = counterpartsIn(db, from.curriculum_id, regulationId);
  const taughtIn = db.prepare("SELECT COALESCE(taught_grade, grade) AS grade FROM legal_competence WHERE id = ?");
  for (const row of db.prepare("SELECT * FROM line_competence WHERE line_id = ? ORDER BY position, competence_id").all(from.id)) {
    const legalId = counterpart(row.legal_id);
    // A grade of its own that is where its legal competence is taught now is none (`competences.js`).
    const grade = legalId !== null ? (row.grade === taughtIn.get(legalId).grade ? null : row.grade) : (row.grade ?? taughtIn.get(row.legal_id).grade);
    putRow(db, "line_competence", { ...row, line_id: toId, legal_id: legalId, grade });
  }
  for (const table of ["line_block_competence", "competence_page", "competence_setup"]) copyTable(db, table, from.id, toId);
}

/**
 * Creates a line in curriculum `curriculumId` under `name`: empty, or with
 * `copyOf` as a copy of that teachers' line of the same curriculum, with its
 * places, its competences - the same ones, under their ids -, its links and
 * its ticks. `by.username` becomes its owner. Answers its id.
 *
 * `regulationId` is the regulation it belongs to (`curriculum-lines`, "A
 * curriculum holds lines"): without one that of the line copied, else the
 * curriculum's only one, and refused where it holds several. A copy into
 * another regulation than the line's stands under that one's legal
 * competences (`copyHeldAcross`; `unlinkedByCopy` names what has none there)
 * and is refused when a grade would hold too many competences.
 */
export function createLine(db, curriculumId, { name, copyOf = null, regulationId = null } = {}, by = null) {
  curriculumRow(db, curriculumId);
  const checked = checkedName(name);
  const from = copyOf === null || copyOf === undefined ? null : teachersLine(db, copyOf);
  if (from && from.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.lines.none");
  const regulation = regulationMeant(db, curriculumId, regulationId ?? from?.regulation_id ?? null);
  return inTransaction(db, () => {
    refuseTaken(db, curriculumId, checked);
    const id = Number(
      db.prepare("INSERT INTO line (curriculum_id, regulation_id, name, copied_from, copied_from_name, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(curriculumId, regulation.id, checked, from?.id ?? null, from?.name ?? null, by?.username ?? null, now()).lastInsertRowid
    );
    if (by?.username) db.prepare("INSERT INTO line_owner (line_id, username) VALUES (?, ?)").run(id, String(by.username).toLowerCase());
    if (from && from.regulation_id === regulation.id) copyHeld(db, from.id, id);
    else if (from) {
      copyHeldAcross(db, from, id, regulation.id);
      settleLine(db, id);
    }
    return id;
  });
}

/** The competences line `lineId` holds without a legal competence though the line it was copied from has them under one: what a copy into another regulation left open. `[{ id, name }]` in the line's order. */
export function unlinkedByCopy(db, lineId) {
  return db
    .prepare(
      `SELECT h.competence_id AS id, h.name FROM line k JOIN line_competence h ON h.line_id = k.id JOIN line_competence o ON o.line_id = k.copied_from AND o.competence_id = h.competence_id
       WHERE k.id = ? AND h.legal_id IS NULL AND o.legal_id IS NOT NULL ORDER BY h.position, h.competence_id`
    )
    .all(lineId)
    .map((row) => ({ ...row }));
}

/**
 * Changes a teachers' line's name, its owners, or both, each only when sent.
 * `owners` replaces them as a whole. A line is left without an owner only by
 * an admin (`admin`): anybody else is refused the last one's removal.
 */
export function updateLine(db, id, { name, owners } = {}, { admin = false } = {}) {
  const row = teachersLine(db, id);
  const problems = [];
  const attempt = (field, fn) => {
    try {
      return fn();
    } catch (error) {
      if (!(error instanceof InvalidInputError || error instanceof ConflictError)) throw error;
      problems.push(problemAt(field, error.key, error.params));
      return null;
    }
  };
  const newName = name === undefined ? row.name : attempt("name", () => checkedName(name));
  const newOwners = owners === undefined ? null : attempt("owners", () => checkedOwners(owners));
  if (newOwners !== null && newOwners.length === 0 && !admin && ownersOf(db, id).length > 0) problems.push(problemAt("owners", "exam.errors.lines.lastOwner", { name: row.name }));
  if (newName !== null && newName !== row.name) attempt("name", () => refuseTaken(db, row.curriculum_id, newName, id));
  if (problems.length > 0) {
    const error = new (problems.some((problem) => problem.key === "exam.errors.lines.nameTaken" || problem.key === "exam.errors.lines.lastOwner") ? ConflictError : InvalidInputError)(problems[0].key, problems[0].params);
    error.problems = problems;
    throw error;
  }
  inTransaction(db, () => {
    if (newName !== row.name) {
      db.prepare("UPDATE line SET name = ? WHERE id = ?").run(newName, id);
      // The copies name it by what it is called now.
      db.prepare("UPDATE line SET copied_from_name = ? WHERE copied_from = ?").run(newName, id);
    }
    if (newOwners !== null) {
      db.prepare("DELETE FROM line_owner WHERE line_id = ?").run(id);
      const insert = db.prepare("INSERT INTO line_owner (line_id, username) VALUES (?, ?)");
      for (const owner of newOwners) insert.run(id, owner);
    }
  });
  return getLine(db, id);
}

/**
 * Deletes a teachers' line with everything it holds. Refused while it is its
 * regulation's default line, and while a class chose it: the refusal names
 * those classes, in `params.classes` and as the list `classes`. A class's
 * copy of it stays and says that its line is gone. A competence no other line
 * holds goes with it, and the gradebook's ticks that name it. Answers
 * `{ deleted, name }`.
 */
export function deleteLine(db, id) {
  const row = teachersLine(db, id);
  if (lineView(db, row).default) throw new ConflictError("exam.errors.lines.isDefault", { name: row.name });
  const classes = choosersOf(db, id);
  if (classes.length > 0) {
    const error = new ConflictError("exam.errors.lines.followed", { name: row.name, classes: classes.map((each) => each.name).join(", ") });
    error.classes = classes.map(({ classId, name }) => ({ classId, name }));
    throw error;
  }
  inTransaction(db, () => {
    db.prepare("DELETE FROM line WHERE id = ?").run(id);
  });
  return { deleted: id, name: row.name };
}

/**
 * Makes the teachers' line `lineId` of curriculum `curriculumId` the default
 * line of the regulation it belongs to; with null the regulation
 * `regulationId` has none, which has to be named where the curriculum holds
 * several. An admin's, which the caller sees to. Answers `{ curriculumId,
 * defaultLineId }`, and `regulationId` where there are several.
 */
export function setDefaultLine(db, curriculumId, lineId, { regulationId = null } = {}) {
  curriculumRow(db, curriculumId);
  const line = lineId === null ? null : teachersLine(db, lineId);
  if (line && (line.curriculum_id !== curriculumId || (regulationId !== null && line.regulation_id !== regulationId))) throw new NotFoundError("exam.errors.lines.none");
  const regulation = regulationMeant(db, curriculumId, line?.regulation_id ?? regulationId);
  db.prepare("UPDATE curriculum_regulation SET default_line_id = ? WHERE id = ?").run(lineId, regulation.id);
  return { curriculumId, defaultLineId: lineId, ...(regulationsOf(db, curriculumId).length > 1 ? { regulationId: regulation.id } : {}) };
}

// ------------------------------------------------ the cut and the way back

/**
 * Cuts the class over the years `cohort` loose from its line in curriculum
 * `curriculumId` (`curriculum-lines`, "A class that is planned for itself
 * holds a copy"): the class gets a copy of the line it follows as it stands,
 * an empty one when it follows none, and follows that from now on. A class
 * that holds its copy already keeps it. The copy belongs to the regulation of
 * the line it is made from, an empty one to the class's. Call it inside the transaction of the
 * class's change, so a refused change leaves the class following. Answers
 * `{ lineId, cut, from }`: the copy's id, whether this call made it, and the
 * line it was cut from as `{ id, name }` or null.
 */
export function cutLoose(db, cohort, curriculumId, by = null, today = viennaToday()) {
  if (!cohort) throw new NotFoundError("exam.errors.classCurriculum.noProgramme");
  curriculumRow(db, curriculumId);
  const followed = effectiveLine(db, cohort, curriculumId, today);
  if (followed && followed.name === null) return { lineId: followed.id, cut: false, from: null };
  const at = now();
  const id = Number(
    db
      .prepare("INSERT INTO line (curriculum_id, regulation_id, class_letters, class_entry, copied_from, copied_from_name, cut_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(curriculumId, regulationOfCopy(db, cohort, curriculumId, followed), cohort.letters, cohort.entry, followed?.id ?? null, followed?.name ?? null, at, by?.username ?? null, at).lastInsertRowid
  );
  if (followed) copyHeld(db, followed.id, id);
  chooseForToday(db, cohort, curriculumId, id, by, at, today);
  return { lineId: id, cut: true, from: followed ? { id: followed.id, name: followed.name } : null };
}

/** The regulation a class's copy belongs to: that of the line it is made from, for an empty one the class's own. */
const regulationOfCopy = (db, cohort, curriculumId, followed) => followed?.regulation_id ?? regulationFor(db, curriculumId, cohort.entry).id;

/** Writes line `lineId` as the line of the stretch that holds today: into its row, or as the class's first row, which holds from the start. Earlier stretches are not touched (line-takeover design 4). */
function chooseForToday(db, cohort, curriculumId, lineId, by, at, today) {
  const held = classLineRow(db, cohort, curriculumId, today);
  if (held === null) db.prepare("INSERT INTO class_line (letters, entry, curriculum_id, line_id, by, at) VALUES (?, ?, ?, ?, ?, ?)").run(cohort.letters, cohort.entry, curriculumId, lineId, by?.username ?? null, at);
  else if (!hasStretches(db)) db.prepare("UPDATE class_line SET line_id = ?, by = ?, at = ? WHERE letters = ? AND entry = ? AND curriculum_id = ?").run(lineId, by?.username ?? null, at, cohort.letters, cohort.entry, curriculumId);
  else db.prepare("UPDATE class_line SET line_id = ?, by = ?, at = ? WHERE letters = ? AND entry = ? AND curriculum_id = ? AND from_date = ?").run(lineId, by?.username ?? null, at, cohort.letters, cohort.entry, curriculumId, held.from_date);
}

/** How many ticks of gradebook columns, tests and results name competence `id`. */
export function columnTickCount(db, id) {
  return ["assessment_competence", "test_competence", "result_competence"].reduce((sum, table) => sum + db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE competence_id = ?`).get(id).n, 0);
}

/**
 * What a class planned for itself loses by following line `target` (a row)
 * instead of its copy `own` (a row): `{ competences, places, blocks }`.
 * `competences` are those only the class holds - no other line of the
 * curriculum does -, `[{ id, name, ticks }]` with the number of ticks of
 * gradebook columns and results that go with each. `places` are the blocks
 * both teach, which the copy teaches elsewhere than the target, `[{ blockId,
 * title, own: { grade, semester }, line: { grade, semester } }]`. `blocks`
 * are those the class takes and leaves out otherwise than the target
 * (`subject-blocks`), `[{ blockId, title, offered, own, line }]`: `own` and
 * `line` say whether the copy and the target use the block. `pages` are the
 * pages and online tests of the blocks both use that the class takes and
 * leaves out otherwise than the target (`block-page-offers`), `[{ blockId,
 * title, path, setupId, name, offered, own, line }]`: `title` the block's,
 * `name` the page's or the online test's.
 */
function lossOf(db, own, target) {
  const competences = db
    .prepare(
      `SELECT h.competence_id AS id, h.name FROM line_competence h
       WHERE h.line_id = ? AND NOT EXISTS (SELECT 1 FROM line_competence o WHERE o.competence_id = h.competence_id AND o.line_id <> h.line_id)
       ORDER BY h.position, h.competence_id`
    )
    .all(own.id)
    .map((row) => ({ id: row.id, name: row.name, ticks: columnTickCount(db, row.id) }));
  const mine = placesOf(db, own.curriculum_id, own.id);
  const theirs = placesOf(db, own.curriculum_id, target.id);
  const places = [];
  const blocks = [];
  for (const a of mine.values()) {
    const b = theirs.get(a.id);
    if (a.used !== b.used) blocks.push({ blockId: a.id, title: a.title, offered: a.offered, own: a.used, line: b.used });
    else if (a.used && (a.grade !== b.grade || a.semester !== b.semester)) places.push({ blockId: a.id, title: a.title, own: { grade: a.grade, semester: a.semester }, line: { grade: b.grade, semester: b.semester } });
  }
  const pages = [];
  if (hasItemUse(db)) {
    const theirUse = itemUseOf(db, own.curriculum_id, target.id);
    for (const [blockId, list] of itemUseOf(db, own.curriculum_id, own.id)) {
      if (!mine.get(blockId)?.used || !theirs.get(blockId)?.used) continue;
      const other = theirUse.get(blockId) ?? [];
      list.forEach((item, index) => {
        if (item.used !== other[index].used) pages.push({ blockId, title: mine.get(blockId).title, path: item.path, setupId: item.setupId, name: pageTitle(db, item), offered: item.offered, own: item.used, line: other[index].used });
      });
    }
  }
  return { competences, places, blocks, pages };
}

/** Refuses a line (its row) of another regulation than the one that holds for the class (`regulations`): a class chooses among the lines of its own. */
function refuseOtherRegulation(db, cohort, target) {
  const holds = regulationFor(db, target.curriculum_id, cohort.entry);
  if (target.regulation_id !== holds.id) throw new ConflictError("exam.errors.lines.otherRegulation", { name: target.name, year: cohort.entry });
}

/**
 * Lets the class over the years `cohort` follow the teachers' line `lineId`
 * of curriculum `curriculumId` (`curriculum-lines`, "A class follows a line").
 * Refused for a line of another regulation than the class's.
 *
 * A class that follows a line or none is switched at once: `{ followed: true,
 * line }`. A class planned for itself would lose its copy: without `confirm`
 * nothing changes and the answer is `{ followed: false, loses }` (`lossOf`);
 * with `confirm` the copy goes with what only it held, and the class follows
 * the line. No entry of a lesson log and no gradebook column changes.
 */
export function followLine(db, cohort, curriculumId, lineId, { confirm = false, today = viennaToday() } = {}, by = null) {
  if (!cohort) throw new NotFoundError("exam.errors.classCurriculum.noProgramme");
  const target = teachersLine(db, lineId);
  if (target.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.lines.none");
  refuseOtherRegulation(db, cohort, target);
  const followed = effectiveLine(db, cohort, curriculumId, today);
  const own = followed && followed.name === null ? followed : null;
  if (own && confirm !== true) return { followed: false, line: lineView(db, target), loses: lossOf(db, own, target) };
  return inTransaction(db, () => {
    const loses = own ? lossOf(db, own, target) : null;
    chooseForToday(db, cohort, curriculumId, lineId, by, now(), today);
    if (own) db.prepare("DELETE FROM line WHERE id = ?").run(own.id);
    return { followed: true, line: lineView(db, target), ...(loses ? { lost: loses } : {}) };
  });
}

// ------------------------------------------------- a change from a day on

const isoDay = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The day a change of line may hold from, checked (line-takeover design 3):
 * refused after `today`, on or before the day `after` (the day the stretch
 * before it began, empty for "from the start"), and in a closed school year.
 * A day before lessons already held is accepted: facts keep their own day.
 * Each refusal carries the field `from`.
 */
function checkedDay(db, date, after, today) {
  const refused = (Kind, key, params = {}) => {
    const error = new Kind(key, params);
    error.field = "from";
    return error;
  };
  if (typeof date !== "string" || !isoDay.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) throw refused(InvalidInputError, "exam.errors.takeover.day");
  if (date > today) throw refused(InvalidInputError, "exam.errors.takeover.future", { date: dateParam(today) });
  if (after !== "" && date <= after) throw refused(ConflictError, "exam.errors.takeover.behind", { date: dateParam(after) });
  const closed = db.prepare("SELECT name FROM school_year WHERE closed_at IS NOT NULL AND starts_on <= ?1 AND ends_on >= ?1").get(date);
  if (closed) throw refused(ConflictError, "exam.errors.takeover.closedYear", { year: closed.name });
  return date;
}

/**
 * Checks the day `date` as a change of the class's line would (`checkedDay`),
 * without changing anything: what the comparison asks before a change, so a
 * day that would be refused is refused there too. Answers the day.
 */
export function checkChangeDay(db, cohort, curriculumId, date, today = viennaToday()) {
  return checkedDay(db, date, classLineRow(db, cohort, curriculumId, today)?.from_date ?? "", today);
}

/**
 * Closes the stretch of the class that holds today, because another begins
 * (line-takeover design 2): from now on it is a copy of the class that
 * nothing changes any more. A line the class followed, chosen or the default,
 * is copied as it stands; the class's own copy stays and is closed; a class
 * that followed none gets an empty copy, so that there was a stretch. A class
 * without a row gets its first one, from the start. Inside the caller's
 * transaction. Answers the closed copy's id.
 */
function closeStretch(db, cohort, curriculumId, by, at, today) {
  const held = classLineRow(db, cohort, curriculumId, today);
  const followed = effectiveLine(db, cohort, curriculumId, today);
  if (followed && followed.name === null) {
    db.prepare("UPDATE line SET closed_at = ? WHERE id = ?").run(at, followed.id);
    return followed.id;
  }
  // No `cut_at`: the class was never cut loose for this copy, which marks it as made here (`madeByClosing`).
  const id = Number(
    db
      .prepare("INSERT INTO line (curriculum_id, regulation_id, class_letters, class_entry, copied_from, copied_from_name, closed_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(curriculumId, regulationOfCopy(db, cohort, curriculumId, followed), cohort.letters, cohort.entry, followed?.id ?? null, followed?.name ?? null, at, by?.username ?? null, at).lastInsertRowid
  );
  if (followed) copyHeld(db, followed.id, id);
  // Who chose the line of that stretch, and when, stays with its row.
  if (held === null) db.prepare("INSERT INTO class_line (letters, entry, curriculum_id, from_date, line_id, by, at) VALUES (?, ?, ?, '', ?, NULL, ?)").run(cohort.letters, cohort.entry, curriculumId, id, at);
  else db.prepare("UPDATE class_line SET line_id = ? WHERE letters = ? AND entry = ? AND curriculum_id = ? AND from_date = ?").run(id, cohort.letters, cohort.entry, curriculumId, held.from_date);
  return id;
}

/**
 * Lets the class over the years `cohort` follow the teachers' line `lineId`
 * of curriculum `curriculumId` from the day `date` on (`line-takeover`, "A
 * class's line holds from a day", design 4): the stretch that holds today
 * ends the day before and stays as it stood (`closeStretch`), and a new one
 * begins. Nothing is lost, so nothing is confirmed: no lesson, no column, no
 * tick and no copy of the class goes.
 *
 * Refused for a day a change does not accept (`checkedDay`), for a line of
 * another regulation than the class's, and for the line that already holds. `today` is the check's own day. Answers `{ changed:
 * true, from, line, stretches }`.
 */
export function changeLineFrom(db, cohort, curriculumId, lineId, date, by = null, { today = viennaToday() } = {}) {
  if (!cohort) throw new NotFoundError("exam.errors.classCurriculum.noProgramme");
  if (!hasStretches(db)) throw new NotFoundError("exam.errors.lines.none");
  const target = teachersLine(db, lineId);
  if (target.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.lines.none");
  refuseOtherRegulation(db, cohort, target);
  const held = classLineRow(db, cohort, curriculumId, today);
  const day = checkedDay(db, date, held?.from_date ?? "", today);
  if (effectiveLineId(db, cohort, curriculumId, today) === lineId) throw new ConflictError("exam.errors.takeover.same", { name: target.name });
  return inTransaction(db, () => {
    const at = now();
    closeStretch(db, cohort, curriculumId, by, at, today);
    db.prepare("INSERT INTO class_line (letters, entry, curriculum_id, from_date, line_id, by, at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(cohort.letters, cohort.entry, curriculumId, day, lineId, by?.username ?? null, at);
    return { changed: true, from: day, line: lineView(db, target), stretches: stretchesOf(db, cohort, curriculumId) };
  });
}

/** The last change of the class's line in the curriculum: `{ rows, last, before }`, the rows of `class_line` and the two the change lies between. Refused for a class with one stretch. */
function lastChange(db, cohort, curriculumId) {
  if (!cohort) throw new NotFoundError("exam.errors.classCurriculum.noProgramme");
  const rows = hasStretches(db) ? stretchRows(db, cohort, curriculumId) : [];
  if (rows.length < 2) throw new ConflictError("exam.errors.takeover.noChange");
  return { rows, last: rows.at(-1), before: rows.at(-2) };
}

/**
 * Moves the day of the last change of the class's line to `date`
 * (`line-takeover`, "The last change of line can be corrected", design 5),
 * within the limits a change has, reckoned against the stretch before it.
 * Nothing else changes: the closed copy stays as it stood when the change was
 * made. Answers `{ moved, from, stretches }`, `moved` false for the day it
 * has.
 */
export function moveLineChange(db, cohort, curriculumId, date, by = null, { today = viennaToday() } = {}) {
  const { last, before } = lastChange(db, cohort, curriculumId);
  const day = checkedDay(db, date, before.from_date, today);
  if (day !== last.from_date) {
    db.prepare("UPDATE class_line SET from_date = ?, by = ?, at = ? WHERE letters = ? AND entry = ? AND curriculum_id = ? AND from_date = ?").run(day, by?.username ?? null, now(), cohort.letters, cohort.entry, curriculumId, last.from_date);
  }
  return { moved: day !== last.from_date, from: day, stretches: stretchesOf(db, cohort, curriculumId) };
}

/** The competences only the lines `lineIds` hold among all lines: what goes when those lines go. `[{ id, name, ticks }]`. */
function onlyHeldBy(db, lineIds) {
  if (lineIds.length === 0) return [];
  const marks = lineIds.map(() => "?").join(", ");
  return db
    .prepare(
      `SELECT h.competence_id AS id, MIN(h.name) AS name FROM line_competence h
       WHERE h.line_id IN (${marks}) AND NOT EXISTS (SELECT 1 FROM line_competence o WHERE o.competence_id = h.competence_id AND o.line_id NOT IN (${marks}))
       GROUP BY h.competence_id ORDER BY MIN(h.position), h.competence_id`
    )
    .all(...lineIds, ...lineIds)
    .map((row) => ({ id: row.id, name: row.name, ticks: columnTickCount(db, row.id) }));
}

/**
 * Takes the last change of the class's line back (`line-takeover`, "The last
 * change of line can be corrected", design 5): the last stretch goes, and
 * the one before it holds until today again.
 *
 * That stretch's closed copy goes and the class follows the line it was
 * copied from again, when the copy was made by the change from a teachers'
 * line that still exists; a class that followed the default line without
 * choosing it follows the default line again. Else - the stretch was the
 * class's own planning, or its line is gone - the copy is opened again and
 * the class is planned for itself on it.
 *
 * Something can go with it: the class's own copy of the last stretch, when
 * it was planned for itself since the change, and a competence only a copy
 * that goes still holds, with its ticks on gradebook columns and results.
 * Then nothing changes without `confirm`, and the answer is `{ takenBack:
 * false, loses }` (`lossOf`, its `competences` all that go). Else `{
 * takenBack: true, follows, stretches }` with what the class follows then
 * (`classLineOf`).
 */
export function takeBackLineChange(db, cohort, curriculumId, { confirm = false, today = viennaToday() } = {}) {
  const { last, before } = lastChange(db, cohort, curriculumId);
  const read = db.prepare("SELECT * FROM line WHERE id = ?");
  const lastLine = read.get(last.line_id);
  const copy = read.get(before.line_id);
  const source = madeByClosing(copy) && copy.copied_from !== null ? (read.get(copy.copied_from) ?? null) : null;
  // The copy goes when it only stood in for a line that is still there, or for no line at all.
  const back = madeByClosing(copy) && (source !== null || copy.copied_from_name === null) && db.prepare("SELECT COUNT(*) AS n FROM class_line WHERE line_id = ?").get(copy.id).n === 1;
  const own = lastLine.name === null ? lastLine : null;
  const going = [...(own ? [own.id] : []), ...(back ? [copy.id] : [])];
  const competences = onlyHeldBy(db, going);
  if ((own || competences.length > 0) && confirm !== true) {
    const loss = own ? lossOf(db, own, back && source ? source : copy) : { places: [], blocks: [], pages: [] };
    return { takenBack: false, loses: { ...loss, competences } };
  }
  return inTransaction(db, () => {
    const key = [cohort.letters, cohort.entry, curriculumId];
    db.prepare("DELETE FROM class_line WHERE letters = ? AND entry = ? AND curriculum_id = ? AND from_date = ?").run(...key, last.from_date);
    if (own) db.prepare("DELETE FROM line WHERE id = ?").run(own.id);
    // Opened again, the copy is the class's own planning: cut loose now, where it was a line's copy until here.
    if (!back) db.prepare("UPDATE line SET closed_at = NULL, cut_at = COALESCE(cut_at, ?) WHERE id = ?").run(now(), copy.id);
    else {
      // A first stretch on the default line was no choice: the class follows the default line again, whatever it becomes.
      const chosen = source !== null && !(before.from_date === "" && before.by === null && defaultLineId(db, curriculumId, cohort.entry) === source.id);
      if (chosen) db.prepare("UPDATE class_line SET line_id = ? WHERE letters = ? AND entry = ? AND curriculum_id = ? AND from_date = ?").run(source.id, ...key, before.from_date);
      // Its row, where it still points to the copy, goes with the copy.
      db.prepare("DELETE FROM line WHERE id = ?").run(copy.id);
    }
    return { takenBack: true, follows: classLineOf(db, cohort, curriculumId, today), stretches: stretchesOf(db, cohort, curriculumId), ...(competences.length > 0 || own ? { lost: { competences } } : {}) };
  });
}

/**
 * Runs `change()`, a change of the class's stretches in a curriculum - a
 * change of line from a day on, or its day moved -, so that it can be undone:
 * `{ answer, restore }`, `restore` null when nothing changed. Undo puts the
 * rows of `class_line` back with their days, takes away the copy the change
 * made and opens the class's own copy it closed (design 5). Refused once the
 * class's stretches or its copies changed again.
 */
export function withStretchChange(db, cohort, curriculumId, change) {
  const read = () => ({
    rows: db.prepare("SELECT * FROM class_line WHERE letters = ? AND entry = ? AND curriculum_id = ? ORDER BY from_date").all(cohort.letters, cohort.entry, curriculumId).map((row) => ({ ...row })),
    copies: db.prepare("SELECT id, closed_at FROM line WHERE curriculum_id = ? AND class_letters = ? AND class_entry = ? ORDER BY id").all(curriculumId, cohort.letters, cohort.entry).map((row) => ({ ...row })),
  });
  const before = read();
  const answer = change();
  const after = JSON.stringify(read());
  if (after === JSON.stringify(before)) return { answer, restore: null };
  const restore = () => {
    if (JSON.stringify(read()) !== after) throw new ConflictError("exam.errors.undo.changed");
    inTransaction(db, () => {
      db.prepare("DELETE FROM class_line WHERE letters = ? AND entry = ? AND curriculum_id = ?").run(cohort.letters, cohort.entry, curriculumId);
      const kept = new Map(before.copies.map((copy) => [copy.id, copy.closed_at]));
      for (const { id } of read().copies) {
        if (kept.has(id)) db.prepare("UPDATE line SET closed_at = ? WHERE id = ?").run(kept.get(id), id);
        else db.prepare("DELETE FROM line WHERE id = ?").run(id);
      }
      const there = db.prepare("SELECT 1 FROM line WHERE id = ?");
      for (const row of before.rows) if (there.get(row.line_id)) putRow(db, "class_line", row);
    });
  };
  return { answer, restore };
}

// --------------------------------------------------------------------- Undo

const gradebookTables = Object.freeze([
  { table: "assessment_competence", key: "assessment_id", there: "EXISTS (SELECT 1 FROM assessment a JOIN course k ON k.id = a.course_id JOIN class cl ON cl.id = k.class_id JOIN school_year y ON y.id = cl.school_year_id WHERE y.closed_at IS NULL AND a.id = ?)" },
  { table: "test_competence", key: "test_id", there: "EXISTS (SELECT 1 FROM test t JOIN course k ON k.id = t.course_id JOIN class cl ON cl.id = k.class_id JOIN school_year y ON y.id = cl.school_year_id WHERE y.closed_at IS NULL AND t.id = ?)" },
  { table: "result_competence", key: "result_id", there: "EXISTS (SELECT 1 FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id JOIN class cl ON cl.id = k.class_id JOIN school_year y ON y.id = cl.school_year_id WHERE y.closed_at IS NULL AND m.id = ?)" },
]);

/** Everything line `lineId` holds, every column: what `withLineChange` compares and puts back. Null for a line that is not there. */
function heldBy(db, lineId) {
  const line = db.prepare("SELECT * FROM line WHERE id = ?").get(lineId);
  if (!line) return null;
  const held = { line: { ...line } };
  for (const { table, key } of heldTables(db)) held[table] = db.prepare(`SELECT * FROM ${table} WHERE line_id = ? ORDER BY ${key.join(", ")}`).all(lineId).map((row) => ({ ...row }));
  return held;
}

/** The gradebook's ticks of the competences line `lineId` holds, by table. */
function gradebookTicksOf(db, lineId) {
  return Object.fromEntries(gradebookTables.map(({ table }) => [table, db.prepare(`SELECT t.* FROM ${table} t WHERE t.competence_id IN (SELECT competence_id FROM line_competence WHERE line_id = ?)`).all(lineId).map((row) => ({ ...row }))]));
}

function putRow(db, table, row, { ignore = false } = {}) {
  const columns = Object.keys(row);
  db.prepare(`INSERT ${ignore ? "OR IGNORE " : ""}INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...Object.values(row));
}

/**
 * Runs `change(lineId)`, a change of what a line holds - a place, a
 * competence, a link, a tick -, so that it can be undone: `{ answer, restore,
 * cut }`, `restore` null when nothing changed.
 *
 * `target` names the line: `{ lineId }`, or `{ cohort, curriculumId }` for a
 * class's planning, which cuts the class loose when it still follows a line
 * (`cutLoose`), inside the change's transaction; `cut` then tells the line it
 * was cut from, `{ id, name }` or `{ id: null, name: null }` for none, and is
 * null otherwise.
 *
 * Undo puts the line back as it stood, with a competence the change removed
 * under its id and with the ticks of gradebook columns and results of open
 * school years that went with it. Undo of the change that cut a class loose
 * takes the copy away, and the class follows what it followed. Refused once
 * the line was changed again.
 */
export function withLineChange(db, target, change, by = null, today = viennaToday()) {
  return inTransaction(db, () => {
    let cut = null;
    let lineId = target.lineId ?? null;
    let chosen = null;
    if (lineId === null) {
      // The row of the stretch that holds today, with its day: what Undo of the cut puts back.
      chosen = classLineRow(db, target.cohort, target.curriculumId, today);
      const loose = cutLoose(db, target.cohort, target.curriculumId, by, today);
      lineId = loose.lineId;
      if (loose.cut) cut = loose.from ?? { id: null, name: null };
    }
    // A stretch that ended is nobody's to change (`line-takeover`).
    refuseClosedLine(db, lineId);
    const before = heldBy(db, lineId);
    const ticksBefore = gradebookTicksOf(db, lineId);
    const answer = change(lineId);
    const after = JSON.stringify(heldBy(db, lineId));
    if (cut === null && after === JSON.stringify(before)) return { answer, restore: null, cut, lineId };
    const restore = () => {
      if (JSON.stringify(heldBy(db, lineId)) !== after) throw new ConflictError("exam.errors.undo.changed");
      inTransaction(db, () => {
        if (cut !== null) {
          // The class follows again what it followed: the line chosen for it, or the default line with no row.
          db.prepare("DELETE FROM line WHERE id = ?").run(lineId);
          if (chosen && db.prepare("SELECT 1 FROM line WHERE id = ?").get(chosen.line_id)) putRow(db, "class_line", { ...chosen }, { ignore: true });
          return;
        }
        for (const table of ["line_block", ...(before.line_block_left ? ["line_block_left"] : []), ...(before.line_item_use ? ["line_item_use"] : []), "line_block_competence", "competence_page", "competence_setup"]) db.prepare(`DELETE FROM ${table} WHERE line_id = ?`).run(lineId);
        const blockThere = db.prepare(`SELECT grade, semester, ${before.line_block_left ? "offered" : "0 AS offered"} FROM curriculum_block WHERE id = ?`);
        const setupThere = db.prepare("SELECT 1 FROM planned_setup WHERE id = ?");
        const legalThere = db.prepare("SELECT 1 FROM legal_competence WHERE id = ?");
        const known = db.prepare("SELECT 1 FROM competence WHERE id = ?");
        // The competences one by one: deleting a row the line alone holds would take its identity and the gradebook's ticks with it.
        const wanted = new Set(before.line_competence.map((row) => row.competence_id));
        for (const { competence_id: id } of db.prepare("SELECT competence_id FROM line_competence WHERE line_id = ?").all(lineId)) {
          if (!wanted.has(id)) db.prepare("DELETE FROM line_competence WHERE line_id = ? AND competence_id = ?").run(lineId, id);
        }
        // Names out of the way first: they are unique at every step.
        db.prepare("UPDATE line_competence SET name = char(1) || competence_id WHERE line_id = ?").run(lineId);
        const held = db.prepare("SELECT 1 FROM line_competence WHERE line_id = ? AND competence_id = ?");
        const back = new Set();
        for (const row of before.line_competence) {
          // Its legal competence, when that one is still there; else the grade it had stays its own.
          const linked = row.legal_id !== null && legalThere.get(row.legal_id) !== undefined;
          if (!linked && row.grade === null) throw new ConflictError("exam.errors.undo.changed");
          const values = { ...row, legal_id: linked ? row.legal_id : null };
          if (held.get(lineId, row.competence_id)) {
            const columns = Object.keys(values).filter((column) => column !== "line_id" && column !== "competence_id");
            db.prepare(`UPDATE line_competence SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE line_id = ? AND competence_id = ?`).run(...columns.map((column) => values[column]), lineId, row.competence_id);
            continue;
          }
          if (!known.get(row.competence_id)) {
            db.prepare("INSERT INTO competence (id, curriculum_id) VALUES (?, ?)").run(row.competence_id, before.line.curriculum_id);
            back.add(row.competence_id);
          }
          putRow(db, "line_competence", values);
        }
        for (const row of before.line_block) {
          const school = blockThere.get(row.block_id);
          // The school may have moved the block onto the line's place since: then there is no departure to put back. An offered block is taken by its row, wherever.
          if (school && (school.offered === 1 || school.grade !== row.grade || school.semester !== row.semester)) putRow(db, "line_block", row);
        }
        // What the line left out, as far as the block still stands in the school's standard.
        for (const row of before.line_block_left ?? []) if (blockThere.get(row.block_id)?.offered === 0) putRow(db, "line_block_left", row);
        // The pages it took and left out, as far as their blocks are there: a row of a page a block holds no more counts for nothing.
        for (const row of before.line_item_use ?? []) if (blockThere.get(row.block_id)) putRow(db, "line_item_use", row);
        for (const row of before.line_block_competence) if (blockThere.get(row.block_id)) putRow(db, "line_block_competence", row);
        for (const row of before.competence_page) putRow(db, "competence_page", row);
        for (const row of before.competence_setup) if (setupThere.get(row.setup_id)) putRow(db, "competence_setup", row);
        // The ticks of columns and results that went with a competence no line held any more.
        for (const { table, key, there } of gradebookTables) {
          const open = db.prepare(`SELECT 1 WHERE ${there}`);
          for (const row of ticksBefore[table]) if (back.has(row.competence_id) && open.get(row[key])) putRow(db, table, row, { ignore: true });
        }
      });
    };
    return { answer, restore, cut, lineId };
  });
}
