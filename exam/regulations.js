/**
 * Regulations side by side (`regulations`, two-regulations design 1 to 6): a
 * new regulation enters ascending by year, so a curriculum holds its legal
 * competences, its lines and its default line once per regulation
 * (`curriculum_regulation`), and a programme its table of lessons once per
 * starting year (`programme_table`, migration 073).
 *
 * This module is the one place that says which of them holds for a class: the
 * latest whose starting year is not after the year the class started in
 * (`regulationFor`, `tableFor`). Nothing of it is stored with a class. The
 * starting years of a programme's tables and of its subjects' regulations are
 * independent of each other.
 *
 * Where a class follows a line, that line's regulation is read and not this
 * one (design 4): the labels, the floor, the forecast and the gradebook then
 * always agree with the class's competences, also for a class that chose its
 * line before its regulation was started.
 *
 * Below are the writes, each told before it is done by the same function that
 * does it: starting a regulation for a table and any number of curricula
 * (`planStart`, `startRegulations`), correcting a starting year
 * (`setStartingYear`) and taking one back (`deleteRegulation`). Who may call
 * them - an admin alone - is decided by the routes and the MCP tools.
 */

import { cohortOf, ConflictError, currentYear, getYear, inTransaction, InvalidInputError, NotFoundError, now, programmeCodeOfClass, viennaToday } from "./classes.js";
import { boardGrades } from "./class-curriculum.js";
import { chosenLine, layersNamed } from "./lines.js";
import { subjectFamilies } from "./subject-colours.js";

const yearMin = 2000;
const yearMax = 2100;

/** Whether the database holds regulations yet (migration 073): the check of an older migration stops before them. */
export function hasRegulations(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'curriculum_regulation'").get() !== undefined;
}

// ------------------------------------------------------------- which holds

/** Rows with `from_year`, ordered, each told with `from` and `until`: the starting years it holds for, null for no bound. */
const withYears = (rows, view) => rows.map((row, index) => ({ id: row.id, from: row.from_year, until: index + 1 < rows.length ? rows[index + 1].from_year - 1 : null, ...view(row) }));

/**
 * The regulations of a curriculum, the first one first: `[{ id, from, until,
 * defaultLineId }]`. `from` is the starting year of the classes it holds from,
 * null for the first, and `until` the last one it holds for, null for the
 * newest.
 */
export function regulationsOf(db, curriculumId) {
  if (curriculumId === null || curriculumId === undefined) return [];
  if (!hasRegulations(db)) {
    const row = db.prepare("SELECT * FROM curriculum WHERE id = ?").get(curriculumId);
    return row ? [{ id: null, from: null, until: null, defaultLineId: row.default_line_id ?? null }] : [];
  }
  return withYears(db.prepare("SELECT * FROM curriculum_regulation WHERE curriculum_id = ? ORDER BY from_year IS NOT NULL, from_year").all(curriculumId), (row) => ({ defaultLineId: row.default_line_id }));
}

/** The tables of lessons of a programme, the first one first: `[{ id, from, until, source }]`, the years as those of `regulationsOf`. */
export function tablesOf(db, programmeId) {
  if (!hasRegulations(db)) return db.prepare("SELECT * FROM programme WHERE id = ?").all(programmeId).map((row) => ({ id: row.id, from: null, until: null, source: row.source }));
  return withYears(db.prepare("SELECT * FROM programme_table WHERE programme_id = ? ORDER BY from_year IS NOT NULL, from_year").all(programmeId), (row) => ({ source: row.source }));
}

/** Of `list` (`regulationsOf`, `tablesOf`) the one that holds for classes that started in `entry`. */
const holding = (list, entry) => list.findLast((each) => each.from === null || each.from <= entry) ?? null;

/** Whether two spans of starting years, `{ from, until }`, have a year in common. */
export const overlaps = (a, b) => (a.until === null || b.from === null || b.from <= a.until) && (b.until === null || a.from === null || a.from <= b.until);

/** The year the classes of the current school year's grade 1 started in; without one, the year `today`'s school year began in. */
export function startingNow(db, today = viennaToday()) {
  const year = currentYear(db);
  if (year) return Number(year.startsOn.slice(0, 4));
  const [calendar, month] = today.split("-").map(Number);
  return month >= 9 ? calendar : calendar - 1;
}

/**
 * The regulation of a curriculum that holds for the classes that started in
 * `entry`, as `regulationsOf` tells it; without a year that of the classes
 * that start in the current school year, which is what a page shows that
 * nobody asked for a class, a line or a regulation.
 */
export function regulationFor(db, curriculumId, entry = null) {
  const list = regulationsOf(db, curriculumId);
  return list.length < 2 ? (list[0] ?? null) : holding(list, entry ?? startingNow(db));
}

/** The table of lessons of a programme that holds for the classes that started in `entry`, as `regulationFor`. */
export function tableFor(db, programmeId, entry = null) {
  const list = tablesOf(db, programmeId);
  return list.length < 2 ? (list[0] ?? null) : holding(list, entry ?? startingNow(db));
}

/** The year a class started in: that of the class over its years (`cohortOf`), and for a class without a grade the start of its school year, a `getYear` or its ISO day. */
export const entryOfClass = (cohort, year) => cohort?.entry ?? (Number(String(year?.startsOn ?? year ?? "").slice(0, 4)) || null);

/**
 * The starting years of the classes a line (its row) is for: the class's own
 * for a class's copy, for a teachers' line those its regulation holds for.
 */
export function yearsOfLine(db, line) {
  if (line.class_entry !== null && line.class_entry !== undefined) return { from: line.class_entry, until: line.class_entry };
  const { from = null, until = null } = regulationsOf(db, line.curriculum_id).find((each) => each.id === line.regulation_id) ?? {};
  return { from, until };
}

/** One regulation by its id, with its curriculum: `{ id, curriculumId, from, until, defaultLineId }`. */
export function regulationOf(db, id) {
  const row = Number.isInteger(id) && hasRegulations(db) ? db.prepare("SELECT curriculum_id FROM curriculum_regulation WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.regulations.none");
  return { ...regulationsOf(db, row.curriculum_id).find((each) => each.id === id), curriculumId: row.curriculum_id };
}

/** One table of lessons by its id, with its programme: `{ id, programmeId, from, until, source }`. */
export function tableOf(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT programme_id FROM programme_table WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.regulations.noTable");
  return { ...tablesOf(db, row.programme_id).find((each) => each.id === id), programmeId: row.programme_id };
}

/** The starting years of a regulation in digits, for a refusal in any language: `–2027`, `2028–2030`, `2028–`. */
const yearsText = ({ from, until }) => `${from ?? ""}–${until ?? ""}`;

/**
 * Which of several a write means: `id` when it is one of `list`, the only one
 * without an id, else the refusal that names them with their ids and years.
 * `missing` is the refusal of an id that is none of them.
 */
function meant(list, id, { key, missing, name }) {
  if (id !== undefined && id !== null) {
    const found = list.find((each) => each.id === id);
    if (!found) throw new NotFoundError(missing);
    return found;
  }
  if (list.length === 1) return list[0];
  const error = new InvalidInputError(key, { name, list: list.map((each) => `${each.id} (${yearsText(each)})`).join(", ") });
  error.choices = list.map(({ id: choice, from, until }) => ({ id: choice, from, until }));
  throw error;
}

/** The regulation a write to curriculum `curriculumId` means (design 8): the one of `regulationId`, the only one without it, else a refusal that names them. */
export function regulationMeant(db, curriculumId, regulationId = null) {
  const name = db.prepare("SELECT name FROM curriculum WHERE id = ?").get(curriculumId)?.name ?? "";
  return meant(regulationsOf(db, curriculumId), regulationId, { key: "exam.errors.regulations.which", missing: "exam.errors.regulations.none", name });
}

/** The table of lessons a write to programme `programmeId` means, as `regulationMeant`. */
export function tableMeant(db, programmeId, tableId = null) {
  const name = db.prepare("SELECT name FROM programme WHERE id = ?").get(programmeId)?.name ?? "";
  return meant(tablesOf(db, programmeId), tableId, { key: "exam.errors.regulations.whichTable", missing: "exam.errors.regulations.noTable", name });
}

/**
 * Translates the legal competences of a curriculum's other regulations into
 * those of `regulationId` (design 2, 6): a function from an id to the id of
 * the same legal competence there, or null for one that has none there and
 * for null. One of that regulation is itself.
 */
export function counterpartsIn(db, curriculumId, regulationId) {
  if (!hasRegulations(db)) return (legalId) => legalId ?? null;
  const rows = db.prepare("SELECT id, regulation_id, COALESCE(origin_id, id) AS origin FROM legal_competence WHERE curriculum_id = ?").all(curriculumId);
  const there = new Map(rows.filter((row) => row.regulation_id === regulationId).map((row) => [row.origin, row.id]));
  const found = new Map(rows.map((row) => [row.id, there.get(row.origin) ?? null]));
  return (legalId) => (legalId === null || legalId === undefined ? null : (found.get(legalId) ?? null));
}

// -------------------------------------------------------------- a programme

/** The subjects of table `tableId` in its order: `[{ curriculumId, name, fullName, lessons }]`, `lessons` the weekly ones of the grades 1 to 5. */
export const subjectsOfTable = (db, tableId) =>
  db
    .prepare(`SELECT s.*, c.name, c.full_name FROM programme_subject s JOIN curriculum c ON c.id = s.curriculum_id WHERE s.${hasRegulations(db) ? "table_id" : "programme_id"} = ? ORDER BY s.position, s.curriculum_id`)
    .all(tableId)
    .map((row) => ({ curriculumId: row.curriculum_id, name: row.name, fullName: row.full_name, lessons: boardGrades.map((grade) => row[`lessons_${grade}`]) }));

/** The subjects of any table of a programme, those of the newest first, each as its newest table has it. */
export function subjectsOfProgramme(db, programmeId) {
  const found = new Map();
  for (const table of tablesOf(db, programmeId).reverse()) for (const subject of subjectsOfTable(db, table.id)) if (!found.has(subject.curriculumId)) found.set(subject.curriculumId, subject);
  return [...found.values()];
}

/**
 * The ranges of starting years of a programme between which something changes
 * - its table, or the regulation of a subject of the table that holds then -,
 * the earliest first: `[{ from, until }]`. One range without bounds when
 * there is one table and one regulation each.
 */
export function rangesOf(db, programmeId) {
  const tables = tablesOf(db, programmeId);
  const starts = new Set(tables.map((table) => table.from).filter((year) => year !== null));
  for (const table of tables) {
    for (const { curriculumId } of subjectsOfTable(db, table.id)) {
      for (const { from } of regulationsOf(db, curriculumId)) if (from !== null && holding(tables, from)?.id === table.id) starts.add(from);
    }
  }
  const years = [null, ...[...starts].sort((a, b) => a - b)];
  return years.map((from, index) => ({ from, until: index + 1 < years.length ? years[index + 1] - 1 : null }));
}

/** A starting year within a range of `rangesOf`, which answers for all of it. */
export const yearWithin = (db, { from, until }) => from ?? until ?? startingNow(db);

/** Of `ranges` the one the year `entry` lies in, or the nearest to it; null for no ranges. */
export function rangeAt(ranges, entry) {
  const distance = ({ from, until }) => (from !== null && entry < from ? from - entry : until !== null && entry > until ? entry - until : 0);
  return [...ranges].sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

/**
 * A programme's regulations side by side (`regulations`, "A page shows a
 * programme's regulations side by side"): `{ programme, tables, subjects }`.
 *
 * - `tables`: the tables of lessons, the first one first, each `{ id, from,
 *   until, source, subjects }`; each but the first also `changes`, what
 *   differs from the one before it: `{ came, left, lessons }`, the subjects
 *   that came and left, `[{ curriculumId, name }]`, and those whose lessons
 *   changed, `[{ curriculumId, name, before, after }]`.
 * - `subjects`: every subject of any table, those of the newest first, each
 *   `{ curriculumId, name, fullName, family, current, regulations, differs }`:
 *   `current` whether the newest table holds it, `regulations` as
 *   `regulationsOf` with `legalCompetences` and `lines`, their numbers, and
 *   `defaultLine` `{ id, name }` or null, and `differs` whether its newest
 *   starting year is another than that of the newest table.
 */
export function regulationsOfProgramme(db, programmeId) {
  const programme = Number.isInteger(programmeId) ? db.prepare("SELECT id, name, code FROM programme WHERE id = ?").get(programmeId) : null;
  if (!programme) throw new NotFoundError("exam.errors.programmes.none");
  const tables = tablesOf(db, programmeId).map((table) => ({ ...table, subjects: subjectsOfTable(db, table.id) }));
  const named = ({ curriculumId, name }) => ({ curriculumId, name });
  tables.forEach((table, index) => {
    if (index === 0) return;
    const before = new Map(tables[index - 1].subjects.map((subject) => [subject.curriculumId, subject]));
    const here = new Set(table.subjects.map((subject) => subject.curriculumId));
    table.changes = {
      came: table.subjects.filter((subject) => !before.has(subject.curriculumId)).map(named),
      left: [...before.values()].filter((subject) => !here.has(subject.curriculumId)).map(named),
      lessons: table.subjects.filter((subject) => before.has(subject.curriculumId) && String(before.get(subject.curriculumId).lessons) !== String(subject.lessons)).map((subject) => ({ ...named(subject), before: before.get(subject.curriculumId).lessons, after: subject.lessons })),
    };
  });
  const newest = tables.at(-1);
  const current = new Set(newest.subjects.map((subject) => subject.curriculumId));
  const familyOf = subjectFamilies(db);
  const subjects = subjectsOfProgramme(db, programmeId).map((subject) => {
    const regulations = regulationsInDetail(db, subject.curriculumId);
    return { ...named(subject), fullName: subject.fullName, family: familyOf(subject.name), current: current.has(subject.curriculumId), regulations, differs: regulations.at(-1).from !== newest.from };
  });
  return { programme: { ...programme }, tables, subjects };
}

/** The regulations of a curriculum (`regulationsOf`), each with what it holds: `legalCompetences` and `lines`, the numbers of its legal competences and of its teachers' lines, and `defaultLine`, `{ id, name }` or null. */
export function regulationsInDetail(db, curriculumId) {
  const legal = db.prepare("SELECT COUNT(*) AS n FROM legal_competence WHERE regulation_id = ?");
  const lines = db.prepare("SELECT COUNT(*) AS n FROM line WHERE regulation_id = ? AND name IS NOT NULL");
  const line = db.prepare("SELECT id, name FROM line WHERE id = ?");
  return regulationsOf(db, curriculumId).map(({ defaultLineId, ...each }) => ({ ...each, legalCompetences: legal.get(each.id).n, lines: lines.get(each.id).n, defaultLine: defaultLineId === null ? null : { ...line.get(defaultLineId) } }));
}

// ------------------------------------------------- the classes it is about

/**
 * Every class the instance holds, over its school years: `[{ cohort, entry,
 * classId, name, code, curriculumIds }]` by name. `classId` and `name` are
 * the class of the current school year, else the newest; `curriculumIds` the
 * curricula its courses use. A class without a grade stands alone, with the
 * start of its school year as the year it started in.
 */
function classesOverYears(db) {
  const current = currentYear(db)?.id ?? null;
  const years = new Map();
  const yearOf = (id) => years.get(id) ?? years.set(id, getYear(db, id)).get(id);
  const courses = db.prepare("SELECT DISTINCT curriculum_id AS id FROM course WHERE class_id = ? AND curriculum_id IS NOT NULL");
  const found = new Map();
  for (const row of db.prepare("SELECT c.id, c.name, c.school_year_id FROM class c JOIN school_year y ON y.id = c.school_year_id ORDER BY y.starts_on, c.id").all()) {
    const year = yearOf(row.school_year_id);
    const cohort = cohortOf(row.name, year);
    const key = cohort ? `${cohort.letters} ${cohort.entry}` : `class ${row.id}`;
    const each = found.get(key) ?? { cohort, entry: entryOfClass(cohort, year), curriculumIds: new Set(), current: false };
    if (!each.current) Object.assign(each, { classId: row.id, name: row.name, code: programmeCodeOfClass(row.name), current: row.school_year_id === current });
    for (const { id } of courses.all(row.id)) each.curriculumIds.add(id);
    found.set(key, each);
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" }));
}

const shown = ({ classId, name }) => ({ classId, name });

/** The classes of `classes` that are taught curriculum `curriculumId`: by the table of their programme that holds for them, or by a course of theirs. */
function taughtTo(db, classes, curriculumId) {
  const programmes = new Map(db.prepare("SELECT id, code FROM programme").all().map((row) => [row.code, row.id]));
  const holds = db.prepare("SELECT 1 FROM programme_subject WHERE table_id = ? AND curriculum_id = ?");
  return classes.filter((each) => each.curriculumIds.has(curriculumId) || (programmes.has(each.code) && holds.get(tableFor(db, programmes.get(each.code), each.entry).id, curriculumId) !== undefined));
}

// -------------------------------------------------------- starting, changing

function checkedYear(value) {
  if (!Number.isInteger(value) || value < yearMin || value > yearMax) throw new InvalidInputError("exam.errors.regulations.year", { min: yearMin, max: yearMax });
  return value;
}

/** The programmes other than `exceptId` that hold a curriculum in any of their tables, by name: `[{ id, name }]`. */
const programmesWith = (db, curriculumId, exceptId) =>
  db
    .prepare("SELECT DISTINCT p.id, p.name FROM programme p JOIN programme_table t ON t.programme_id = p.id JOIN programme_subject s ON s.table_id = t.id WHERE s.curriculum_id = ? AND p.id IS NOT ? ORDER BY p.name COLLATE NOCASE")
    .all(curriculumId, exceptId)
    .map((row) => ({ ...row }));

/**
 * What starting a regulation from `year` on would do (`regulations`, "An
 * admin starts a regulation in one step"): for the table of lessons of
 * programme `programmeId` with `table`, for the curricula `curriculumIds`, or
 * both. Changes nothing and is what `startRegulations` carries out, so what
 * is told is what is done. Refused for a year that is none, that is not after
 * the newest of the table or of a ticked curriculum, and with nothing ticked.
 *
 * Answers `{ year, programme, table, curricula, classes }`:
 *
 * - `programme`: `{ id, name }` or null;
 * - `table`: null, or what is copied: `{ copies, subjects }`, the newest
 *   table's `{ id, from, until }` and the number of its subjects;
 * - `curricula`: per ticked curriculum `{ id, name, there, copies,
 *   legalCompetences, programmes, withoutLine, keepLine }`. `there` says that
 *   it holds a regulation from that very year already, which is left as it
 *   is. `copies` is the regulation copied and `legalCompetences` their
 *   number; `programmes` the other programmes that hold the curriculum.
 *   `withoutLine` are the classes that started in that year or later and
 *   chose no line: they follow none until the new regulation has a default
 *   line. `keepLine` are those that chose one of an older regulation, `[{
 *   classId, name, line }]`, `line` its name or null for a class planned for
 *   itself: they keep it;
 * - `classes`: every class the step changes something for, by name.
 */
export function planStart(db, { year, programmeId = null, table = false, curriculumIds = [] } = {}) {
  const from = checkedYear(year);
  const programme = programmeId === null || programmeId === undefined ? null : Number.isInteger(programmeId) ? db.prepare("SELECT id, name, code FROM programme WHERE id = ?").get(programmeId) : null;
  if (programmeId !== null && programmeId !== undefined && !programme) throw new NotFoundError("exam.errors.programmes.none");
  const ids = Array.isArray(curriculumIds) ? [...new Set(curriculumIds)] : [];
  const withTable = table === true;
  if (withTable && !programme) throw new NotFoundError("exam.errors.programmes.none");
  if (!withTable && ids.length === 0) throw new InvalidInputError("exam.errors.regulations.nothing");

  const curriculumRow = db.prepare("SELECT id, name FROM curriculum WHERE id = ?");
  const late = [];
  let copiedTable = null;
  if (withTable) {
    copiedTable = tablesOf(db, programme.id).at(-1);
    if (copiedTable.from !== null && copiedTable.from >= from) late.push({ name: programme.name, from: copiedTable.from });
  }
  const ticked = ids.map((id) => {
    const row = Number.isInteger(id) ? curriculumRow.get(id) : null;
    if (!row) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
    const list = regulationsOf(db, id);
    const there = list.find((each) => each.from === from) ?? null;
    const newest = list.at(-1);
    if (!there && newest.from !== null && newest.from >= from) late.push({ name: row.name, from: newest.from });
    return { id, name: row.name, there, newest };
  });
  if (late.length > 0) {
    const error = new ConflictError("exam.errors.regulations.notLater", { year: from, names: late.map((each) => `${each.name} (${each.from})`).join(", ") });
    error.late = late;
    throw error;
  }

  const since = classesOverYears(db).filter((each) => each.entry !== null && each.entry >= from);
  const touched = new Set(withTable ? since.filter((each) => each.code === programme.code) : []);
  const count = db.prepare("SELECT COUNT(*) AS n FROM legal_competence WHERE regulation_id = ?");
  const curricula = ticked.map(({ id, name, there, newest }) => {
    const withoutLine = [];
    const keepLine = [];
    for (const each of there ? [] : taughtTo(db, since, id)) {
      touched.add(each);
      const line = chosenLine(db, each.cohort, id);
      if (line === null) withoutLine.push(shown(each));
      else keepLine.push({ ...shown(each), line: line.name });
    }
    const copied = there ?? newest;
    return { id, name, there: there !== null, copies: { id: copied.id, from: copied.from, until: copied.until }, legalCompetences: count.get(copied.id).n, programmes: programmesWith(db, id, programme?.id ?? null), withoutLine, keepLine };
  });
  return {
    year: from,
    programme: programme ? { id: programme.id, name: programme.name } : null,
    table: withTable ? { copies: { id: copiedTable.id, from: copiedTable.from, until: copiedTable.until }, subjects: subjectsOfTable(db, copiedTable.id).length } : null,
    curricula,
    classes: since.filter((each) => touched.has(each)).map(shown),
  };
}

/**
 * Starts a regulation from a year on as `planStart` tells it, all or nothing:
 * the new table with the subjects, lessons and source of the newest, and for
 * each ticked curriculum that has none from that year yet a regulation with
 * copies of the newest's legal competences - their texts, order, grades,
 * semesters and where the school teaches them -, each naming what it is the
 * copy of (`origin_id`). No line, block, competence, tick or choice of a
 * class is made or changed. `by` (`{ username, via }`) is kept as its author.
 * Answers the plan with `created`, `{ tableId, regulations: [{ curriculumId,
 * id }] }`.
 */
export function startRegulations(db, input, by = null) {
  return inTransaction(db, () => {
    const plan = planStart(db, input);
    const stamp = [by?.username ?? null, now(), by?.via ?? null];
    const created = { tableId: null, regulations: [] };
    if (plan.table) {
      created.tableId = Number(db.prepare("INSERT INTO programme_table (programme_id, from_year, source, written_by, written_at, written_via) SELECT programme_id, ?, source, ?, ?, ? FROM programme_table WHERE id = ?").run(plan.year, ...stamp, plan.table.copies.id).lastInsertRowid);
      db.prepare(
        "INSERT INTO programme_subject (table_id, curriculum_id, position, lessons_1, lessons_2, lessons_3, lessons_4, lessons_5) SELECT ?, curriculum_id, position, lessons_1, lessons_2, lessons_3, lessons_4, lessons_5 FROM programme_subject WHERE table_id = ?"
      ).run(created.tableId, plan.table.copies.id);
    }
    for (const { id: curriculumId, there, copies } of plan.curricula) {
      if (there) continue;
      const id = Number(db.prepare("INSERT INTO curriculum_regulation (curriculum_id, from_year, written_by, written_at, written_via) VALUES (?, ?, ?, ?, ?)").run(curriculumId, plan.year, ...stamp).lastInsertRowid);
      db.prepare(
        `INSERT INTO legal_competence (curriculum_id, regulation_id, origin_id, position, name, description, subject_matter, source, semester, grade, taught_grade, taught_semester, written_by, written_at, written_via)
         SELECT curriculum_id, ?, COALESCE(origin_id, id), position, name, description, subject_matter, source, semester, grade, taught_grade, taught_semester, ?, ?, ?
           FROM legal_competence WHERE regulation_id = ? ORDER BY position, id`
      ).run(id, ...stamp, copies.id);
      created.regulations.push({ curriculumId, id });
    }
    return { ...plan, created };
  });
}

/**
 * What a correction or a deletion is about: `{ kind, one, list, name, classes
 * }` of a regulation (`regulationId`) or of a table of lessons (`tableId`),
 * exactly one of the two. `list` are all of its curriculum or programme and
 * `classes(from, until)` the classes that started in those years and are
 * taught the curriculum, or belong to the programme. Refused for a first one,
 * which has no starting year.
 */
function addressed(db, { regulationId = null, tableId = null }) {
  if ((regulationId === null) === (tableId === null)) throw new InvalidInputError("exam.errors.regulations.address");
  const kind = regulationId !== null ? "regulation" : "table";
  const one = kind === "regulation" ? regulationOf(db, regulationId) : tableOf(db, tableId);
  const owner = kind === "regulation" ? db.prepare("SELECT id, name FROM curriculum WHERE id = ?").get(one.curriculumId) : db.prepare("SELECT id, name, code FROM programme WHERE id = ?").get(one.programmeId);
  if (one.from === null) throw new ConflictError("exam.errors.regulations.first", { name: owner.name });
  const list = kind === "regulation" ? regulationsOf(db, one.curriculumId) : tablesOf(db, one.programmeId);
  const classes = (from, until) => {
    const within = classesOverYears(db).filter((each) => each.entry !== null && each.entry >= from && (until === null || each.entry <= until));
    return (kind === "regulation" ? taughtTo(db, within, owner.id) : within.filter((each) => each.code === owner.code)).map(shown);
  };
  return { kind, one, list, name: owner.name, classes };
}

/**
 * Changes the starting year of the regulation `regulationId` or of the table
 * `tableId` to `year` (`regulations`, "A starting year can be corrected and a
 * regulation taken back"), between those of its neighbours. Without `confirm`
 * nothing changes. Answers `{ changed, kind, id, name, from, year, classes
 * }`: `from` the starting year it had, `classes` those that are told another
 * regulation or table by it.
 */
export function setStartingYear(db, address, year, { confirm = false } = {}, by = null) {
  const { kind, one, list, name, classes } = addressed(db, address);
  const wanted = checkedYear(year);
  const index = list.findIndex((each) => each.id === one.id);
  const before = list[index - 1].from;
  const after = list[index + 1]?.from ?? null;
  if ((before !== null && wanted <= before) || (after !== null && wanted >= after)) throw new ConflictError("exam.errors.regulations.between", { name, year: wanted, years: list.filter((each) => each.from !== null && each.id !== one.id).map((each) => each.from).join(", ") });
  const told = { kind, id: one.id, name, from: one.from, year: wanted, classes: wanted === one.from ? [] : classes(Math.min(one.from, wanted), Math.max(one.from, wanted) - 1) };
  if (confirm !== true) return { changed: false, ...told };
  if (wanted !== one.from) db.prepare(`UPDATE ${kind === "regulation" ? "curriculum_regulation" : "programme_table"} SET from_year = ?, written_by = ?, written_at = ?, written_via = ? WHERE id = ?`).run(wanted, by?.username ?? null, now(), by?.via ?? null, one.id);
  return { changed: wanted !== one.from, ...told };
}

/**
 * Deletes the regulation `regulationId` with its legal competences, or the
 * table of lessons `tableId` with its subjects. The classes it held for are
 * told by the one before it. A first one is not deletable alone, and neither
 * is a regulation a line belongs to, a class's copy included: the refusal
 * names the lines and the classes, in `params` and as `lines` and `classes`.
 * Without `confirm` nothing goes. Answers `{ deleted, kind, id, name, from,
 * count, classes }`, `count` the number of legal competences or subjects that
 * go. It cannot be undone.
 */
export function deleteRegulation(db, address, { confirm = false } = {}) {
  const { kind, one, name, classes } = addressed(db, address);
  if (kind === "regulation") {
    const { lines, classes: copies } = layersNamed(db, db.prepare("SELECT id FROM line WHERE regulation_id = ? ORDER BY id").all(one.id).map((row) => row.id));
    if (lines.length + copies.length > 0) {
      const names = [...new Set([...lines, ...copies].map((each) => each.name))];
      const error = new ConflictError("exam.errors.regulations.hasLines", { name, year: one.from, lines: names.join(", ") });
      error.lines = lines;
      error.classes = copies;
      throw error;
    }
  }
  const [table, count] =
    kind === "regulation"
      ? ["curriculum_regulation", db.prepare("SELECT COUNT(*) AS n FROM legal_competence WHERE regulation_id = ?").get(one.id).n]
      : ["programme_table", db.prepare("SELECT COUNT(*) AS n FROM programme_subject WHERE table_id = ?").get(one.id).n];
  const told = { kind, id: one.id, name, from: one.from, count, classes: classes(one.from, one.until) };
  if (confirm !== true) return { deleted: false, ...told };
  db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(one.id);
  return { deleted: true, ...told };
}
