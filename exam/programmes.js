/**
 * Study programmes (`study-programmes`, class-curriculum design 1): the
 * school types the school runs (Schulart), each a record outside any school
 * year with a name, a code and the subjects of its table of lessons in the
 * regulation's order. A subject is one curriculum with the weekly lessons of
 * each grade from 1 to 5; a grade with 0 is one the subject is not taught in.
 * A programme holds one table of lessons per starting year (`regulations`,
 * `exam/regulations.js`), each with its source: a class has the subjects of
 * the one that holds for it, and where no class is named a subject of any
 * table is one of the programme.
 *
 * A class belongs to the programme its name ends in (`programmeOfClass` in
 * `classes.js`): nothing links the two in the database, so a programme
 * created later takes its classes at the next reading.
 *
 * Every teacher reads the programmes and an admin alone writes them; who may
 * call is decided by the routes and the MCP tools.
 */

import { entryOfClass, subjectsOfProgramme, subjectsOfTable, tableFor, tableMeant, tablesOf } from "./regulations.js";
import { cohortOf, ConflictError, currentYear, getYear, gradeOfClass, inTransaction, InvalidInputError, NotFoundError, problemAt, programmeCodeOfClass, scopeSql } from "./classes.js";
import { boardGrades } from "./class-curriculum.js";

/** Whether the database holds programmes yet (migration 067). */
export function hasProgrammes(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'programme'").get() !== undefined;
}

function programmeRow(db, id) {
  const row = Number.isInteger(id) && hasProgrammes(db) ? db.prepare("SELECT * FROM programme WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.programmes.none");
  return row;
}

function checkedName(value) {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < 1 || text.length > 80 || /[\r\n]/.test(text)) throw new InvalidInputError("exam.errors.programmes.name");
  return text;
}

function checkedCode(value) {
  if (typeof value !== "string" || !/^[0-9a-z]{2,16}$/.test(value)) throw new InvalidInputError("exam.errors.programmes.code");
  return value;
}

function checkedSource(value) {
  if (value === undefined || value === null) return "";
  const text = typeof value === "string" ? value.trim() : null;
  if (text === null || text.length > 300) throw new InvalidInputError("exam.errors.programmes.source");
  return text;
}

/** The weekly lessons of a subject by grade, `[n1 … n5]`: whole numbers from 0 to 20, at least one above 0. */
function checkedLessons(value) {
  if (!Array.isArray(value) || value.length !== boardGrades.length || value.some((n) => !Number.isInteger(n) || n < 0 || n > 20)) throw new InvalidInputError("exam.errors.programmes.lessons");
  if (value.every((n) => n === 0)) throw new InvalidInputError("exam.errors.programmes.notTaught");
  return [...value];
}

/** The programmes by name: `[{ id, name, code, source, subjects }]`, `source` the newest table's and `subjects` the number of those of any table. */
export function listProgrammes(db) {
  if (!hasProgrammes(db)) return [];
  return db
    .prepare("SELECT id, name, code FROM programme ORDER BY name COLLATE NOCASE")
    .all()
    .map((row) => ({ id: row.id, name: row.name, code: row.code, source: tablesOf(db, row.id).at(-1).source, subjects: subjectsOfProgramme(db, row.id).length }));
}

/**
 * The classes of the current school year that belong to the programme with
 * `code`, as far as `scope` (the asker's classes, null for all) sees them:
 * `[{ id, name, grade, cohort }]` by name.
 */
export function classesOfProgramme(db, code, scope = null) {
  const year = currentYear(db);
  if (!year) return [];
  const seen = scopeSql(scope, "c.id");
  return db
    .prepare(`SELECT c.id, c.name FROM class c WHERE c.school_year_id = ?${seen.sql} ORDER BY c.name COLLATE NOCASE`)
    .all(year.id, ...seen.params)
    .filter((row) => programmeCodeOfClass(row.name) === code)
    .map((row) => ({ id: row.id, name: row.name, grade: gradeOfClass(row.name), cohort: cohortOf(row.name, getYear(db, year.id)) }));
}

/**
 * One programme: `{ id, name, code, source, subjects, classes }`, `subjects`
 * in the order of the table of lessons, each `{ curriculumId, name, fullName,
 * lessons }` with the weekly lessons of the grades 1 to 5, and `classes` as
 * `classesOfProgramme` gives them.
 *
 * With `entry` the subjects and the source are those of the table that holds
 * for classes that started in that year. Without it `subjects` are those of
 * any table, the newest's first and each with the lessons of the newest that
 * holds it, and `source` is the newest's. A programme with more than one
 * table also says `tables`, each `{ id, from, until, source, subjects }`, the
 * first one first, and each class its `tableId`.
 */
export function getProgramme(db, id, scope = null, { entry = null } = {}) {
  const row = programmeRow(db, id);
  const tables = tablesOf(db, id);
  const table = entry === null ? tables.at(-1) : tableFor(db, id, entry);
  const several = tables.length > 1;
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    source: table.source,
    subjects: entry === null ? subjectsOfProgramme(db, id) : subjectsOfTable(db, table.id),
    classes: classesOfProgramme(db, row.code, scope).map((each) => (several ? { ...each, tableId: tableFor(db, id, entryOfClass(each.cohort, currentYear(db))).id } : each)),
    ...(several ? { tables: tables.map((each) => ({ ...each, subjects: subjectsOfTable(db, each.id) })) } : {}),
  };
}

/**
 * Writes a programme as a whole (`set_programme`): without `programmeId` a
 * new one, with it that one's name and code, and the source and subjects of
 * its table `tableId`, replaced by what is sent; the other tables stay. The
 * table has to be named where the programme holds several (`tableMeant`).
 * `subjects` are `[{ curriculumId, lessons }]` in the order of
 * the table of lessons. All or nothing: every refused part is a problem at
 * its field - a name or code that is malformed or taken, a curriculum there
 * is none of or that is named twice, lessons that are no five whole numbers
 * from 0 to 20, and a subject taught in no grade. Changing the code changes
 * which classes belong to the programme; nothing a class holds is touched.
 * `by` (`{ username }`) is kept as who wrote it. Answers the programme's id.
 */
export function setProgramme(db, { programmeId = null, tableId = null, name, code, source, subjects } = {}, by = null) {
  const stored = programmeId === null || programmeId === undefined ? null : programmeRow(db, programmeId);
  const table = stored ? tableMeant(db, stored.id, tableId) : null;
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
  const values = {
    name: attempt("name", () => {
      const checked = checkedName(name);
      const taken = db.prepare("SELECT id FROM programme WHERE name = ? COLLATE NOCASE").get(checked);
      if (taken && taken.id !== stored?.id) throw new ConflictError("exam.errors.programmes.nameTaken", { name: checked });
      return checked;
    }),
    code: attempt("code", () => {
      const checked = checkedCode(code);
      const taken = db.prepare("SELECT id FROM programme WHERE code = ?").get(checked);
      if (taken && taken.id !== stored?.id) throw new ConflictError("exam.errors.programmes.codeTaken", { code: checked });
      return checked;
    }),
    source: attempt("source", () => (source === undefined && stored ? table.source : checkedSource(source))),
  };
  if (!Array.isArray(subjects) || subjects.length > 100) problems.push(problemAt("subjects", "exam.errors.programmes.subjects"));
  const seen = new Set();
  const there = db.prepare("SELECT 1 FROM curriculum WHERE id = ?");
  const rows = (Array.isArray(subjects) ? subjects.slice(0, 100) : []).map((subject, index) => ({
    curriculumId: attempt(`subjects[${index}].curriculumId`, () => {
      const id = subject?.curriculumId;
      if (!Number.isInteger(id) || !there.get(id)) throw new InvalidInputError("exam.errors.programmes.noCurriculum", { id: String(id ?? "") });
      if (seen.has(id)) throw new InvalidInputError("exam.errors.programmes.twice", { id });
      seen.add(id);
      return id;
    }),
    lessons: attempt(`subjects[${index}].lessons`, () => checkedLessons(subject?.lessons)),
  }));
  if (problems.length > 0) {
    const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.programmes.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
    error.problems = problems;
    throw error;
  }
  return inTransaction(db, () => {
    const stamp = [by?.username ?? null, new Date().toISOString()];
    const id = stored ? stored.id : Number(db.prepare("INSERT INTO programme (name, code, written_by, written_at) VALUES (?, ?, ?, ?)").run(values.name, values.code, ...stamp).lastInsertRowid);
    if (stored) db.prepare("UPDATE programme SET name = ?, code = ?, written_by = ?, written_at = ? WHERE id = ?").run(values.name, values.code, ...stamp, id);
    // A new programme holds its first table already (migration 073).
    const into = table?.id ?? tablesOf(db, id)[0].id;
    db.prepare("UPDATE programme_table SET source = ?, written_by = ?, written_at = ? WHERE id = ?").run(values.source, ...stamp, into);
    db.prepare("DELETE FROM programme_subject WHERE table_id = ?").run(into);
    const insert = db.prepare("INSERT INTO programme_subject (table_id, curriculum_id, position, lessons_1, lessons_2, lessons_3, lessons_4, lessons_5) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    rows.forEach((row, position) => insert.run(into, row.curriculumId, position, ...row.lessons));
    return id;
  });
}

/** Deletes a programme with its tables of lessons; no curriculum goes with it. Answers `{ deleted, name }`. */
export function deleteProgramme(db, id) {
  const row = programmeRow(db, id);
  db.prepare("DELETE FROM programme WHERE id = ?").run(id);
  return { deleted: id, name: row.name };
}

/** A programme with its tables and their subjects as stored, for Undo; null for none. */
function snapshot(db, id) {
  const row = hasProgrammes(db) ? db.prepare("SELECT * FROM programme WHERE id = ?").get(id) : null;
  if (!row) return null;
  const all = (sql) => db.prepare(sql).all(id).map((each) => ({ ...each }));
  return {
    row: { ...row },
    tables: all("SELECT * FROM programme_table WHERE programme_id = ? ORDER BY id"),
    subjects: all("SELECT s.* FROM programme_subject s JOIN programme_table t ON t.id = s.table_id WHERE t.programme_id = ? ORDER BY s.table_id, s.position, s.curriculum_id"),
  };
}

/**
 * Runs a change of programme `id` that can be undone: `{ answer, restore }`,
 * `restore` null when nothing changed or the programme is new. Undo puts the
 * programme, its tables and their subjects back as they were, as far as their curricula are
 * still there, and is refused once it was changed again or its name or code
 * is taken since.
 */
export function withProgrammeChange(db, id, change) {
  const before = id === null || id === undefined ? null : snapshot(db, id);
  const answer = change();
  if (before === null) return { answer, restore: null };
  const after = JSON.stringify(snapshot(db, id));
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      if (JSON.stringify(snapshot(db, id)) !== after) throw new ConflictError("exam.errors.undo.changed");
      const taken = db.prepare("SELECT 1 FROM programme WHERE id <> ? AND (name = ? COLLATE NOCASE OR code = ?)").get(id, before.row.name, before.row.code);
      if (taken) throw new ConflictError("exam.errors.undo.changed");
      inTransaction(db, () => {
        db.prepare("DELETE FROM programme WHERE id = ?").run(id);
        const put = (table, row) => {
          const columns = Object.keys(row);
          db.prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...Object.values(row));
        };
        put("programme", before.row);
        // The table a programme is created with makes room for those it had.
        db.prepare("DELETE FROM programme_table WHERE programme_id = ?").run(id);
        for (const table of before.tables) put("programme_table", table);
        const there = db.prepare("SELECT 1 FROM curriculum WHERE id = ?");
        for (const subject of before.subjects) {
          if (there.get(subject.curriculum_id)) put("programme_subject", subject);
        }
      });
    },
  };
}
