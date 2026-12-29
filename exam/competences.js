/**
 * The competences of a curriculum (`competences`, curriculum-competences
 * design D1 to D4): what the official curriculum demands, the ticks that
 * assign them to the curriculum's pages and online tests, and what follows
 * from both - which competences a gradebook column assesses, and which ones a
 * student has not been assessed in yet.
 *
 * A tick belongs to the curriculum and the page's path, not to an item, so
 * the same page has the same ticks wherever it stands. An online test carries
 * the ticks of its units' presentations and technology sheets besides its own; those are computed
 * at every read, as are the columns' and the missing assessments: nothing of
 * it is stored. Only teachers are told of competences, which the routes and
 * the MCP tools see to; no answer to a student is built from here.
 */

import { ConflictError, inTransaction, InvalidInputError, NotFoundError, now, problemAt } from "./classes.js";
import { examKinds } from "./grading.js";
import { coursePlanned, presentationUnits } from "./planned-setup.js";

/** The most competences a curriculum holds: as many columns of ticks as its page can show. */
export const competenceLimit = 24;
const nameMax = 80;
const descriptionMax = 1000;

/** Whether the database holds competences yet (migration 062). */
export function hasCompetences(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'competence'").get() !== undefined;
}

// ------------------------------------------------------------------ checks

function checkedName(value) {
  const text = typeof value === "string" ? value.replace(/\p{Cc}+/gu, " ").trim() : "";
  if (text === "" || [...text].length > nameMax) throw new InvalidInputError("exam.errors.competences.name", { max: nameMax });
  return text;
}

/** A description: trimmed, line breaks kept, empty for none. */
function checkedDescription(value) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new InvalidInputError("exam.errors.competences.description", { max: descriptionMax });
  const text = value
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n]+/gu, " ")
    .trim();
  if ([...text].length > descriptionMax) throw new InvalidInputError("exam.errors.competences.description", { max: descriptionMax });
  return text;
}

/** The semester a competence belongs to: 1, 2, or null for the whole year. */
function checkedSemester(value) {
  if (value !== 1 && value !== 2 && value !== null) throw new InvalidInputError("exam.errors.competences.semester");
  return value;
}

/** A name as compared: whatever its capitalization, umlauts included. */
const nameKey = (name) => name.toLowerCase();

function curriculumExists(db, id) {
  if (!Number.isInteger(id) || !db.prepare("SELECT 1 FROM curriculum WHERE id = ?").get(id)) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
}

function competenceRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM competence WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.competences.none");
  return row;
}

// ----------------------------------------------------------------- reading

const rowsOf = (db, curriculumId) => db.prepare("SELECT * FROM competence WHERE curriculum_id = ? ORDER BY position, id").all(curriculumId);

/** The competences of a curriculum in order: `[{ id, number, name, description, semester }]`, `semester` 1, 2 or null for the whole year. */
export function competencesOf(db, curriculumId) {
  if (curriculumId === null || curriculumId === undefined || !hasCompetences(db)) return [];
  return rowsOf(db, curriculumId).map((row, index) => ({ id: row.id, number: index + 1, name: row.name, description: row.description, semester: row.semester }));
}

/** The curriculum a competence belongs to, for Undo and the record of who wrote it. */
export function curriculumOfCompetence(db, id) {
  return competenceRow(db, id).curriculum_id;
}

/** The ids of `ids` in the order of `competences`, each once. */
const inOrder = (competences, ids) => competences.filter((competence) => ids.has(competence.id)).map((competence) => competence.id);

/** Rows `{ key, competence_id }` as a map from key to the ids, in the rows' order. */
function byKey(rows) {
  const found = new Map();
  for (const row of rows) found.set(row.key, [...(found.get(row.key) ?? []), row.competence_id]);
  return found;
}

/** The ticks of a curriculum's pages by path, in the competences' order. */
function pageTicks(db, curriculumId) {
  return byKey(
    db
      .prepare("SELECT t.path AS key, t.competence_id FROM competence_page t JOIN competence c ON c.id = t.competence_id WHERE t.curriculum_id = ? ORDER BY c.position, c.id")
      .all(curriculumId)
  );
}

/** What teaches a unit an online test asks about: its presentations and its technology sheets (D3). */
const teaching = ["PRES", "TECH"];

/** The ticked presentations and technology sheets of a curriculum that are a unit of the question pool: `{ categories, units }` of `presentationUnits`. */
const tickedUnits = (db, curriculumId, pages) => presentationUnits(db, curriculumId, (corpusPath) => pages.has(corpusPath), teaching);

/**
 * Every tick of a curriculum (D2, D3): `{ pages, setups }`, `pages` from a
 * path to its competences' ids and `setups` from an online test's id to
 * `{ own, derived }`. Derived is every competence ticked on a presentation
 * or technology sheet of the curriculum whose category is one of the test's units or lies below one.
 */
export function ticksOf(db, curriculumId, competences = competencesOf(db, curriculumId)) {
  if (competences.length === 0) return { pages: new Map(), setups: new Map() };
  const pages = pageTicks(db, curriculumId);
  const own = byKey(
    db
      .prepare(
        `SELECT t.setup_id AS key, t.competence_id FROM competence_setup t JOIN competence c ON c.id = t.competence_id
         WHERE c.curriculum_id = ? ORDER BY c.position, c.id`
      )
      .all(curriculumId)
  );
  const unitRows = db
    .prepare("SELECT u.setup_id, u.category_id FROM planned_setup_category u JOIN planned_setup s ON s.id = u.setup_id WHERE s.curriculum_id = ?")
    .all(curriculumId);
  const { units } = unitRows.length > 0 ? tickedUnits(db, curriculumId, pages) : { units: [] };
  const derived = new Map();
  for (const { setup_id: setupId, category_id: categoryId } of unitRows) {
    for (const unit of units) {
      if (!unit.category.ancestors.includes(categoryId)) continue;
      if (!derived.has(setupId)) derived.set(setupId, new Set());
      for (const id of pages.get(unit.path)) derived.get(setupId).add(id);
    }
  }
  const setups = new Map();
  for (const id of new Set([...own.keys(), ...derived.keys()])) setups.set(id, { own: own.get(id) ?? [], derived: inOrder(competences, derived.get(id) ?? new Set()) });
  return { pages, setups };
}

// ---------------------------------------------------- writing the competences

const stampOf = (by) => [now(), by?.username ?? null, by?.via ?? null];

function writeOrder(db, ids) {
  const update = db.prepare("UPDATE competence SET position = ? WHERE id = ?");
  ids.forEach((id, index) => update.run(index, id));
}

function refuseTaken(db, curriculumId, name, exceptId = null) {
  if (rowsOf(db, curriculumId).some((row) => row.id !== exceptId && nameKey(row.name) === nameKey(name))) {
    throw new ConflictError("exam.errors.competences.nameTaken", { name });
  }
}

function insertCompetence(db, curriculumId, { position, name, description, semester }, by) {
  return Number(
    db
      .prepare("INSERT INTO competence (curriculum_id, position, name, description, semester, written_at, written_by, written_via) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(curriculumId, position, name, description, semester, ...stampOf(by)).lastInsertRowid
  );
}

/** Adds a competence at the end of a curriculum's list, in the first semester unless `semester` says otherwise. Answers its id. */
export function addCompetence(db, curriculumId, { name, description, semester = 1 } = {}, by = null) {
  curriculumExists(db, curriculumId);
  const values = { name: checkedName(name), description: checkedDescription(description), semester: checkedSemester(semester) };
  return inTransaction(db, () => {
    refuseTaken(db, curriculumId, values.name);
    const { length } = rowsOf(db, curriculumId);
    if (length >= competenceLimit) throw new ConflictError("exam.errors.competences.limit", { max: competenceLimit });
    return insertCompetence(db, curriculumId, { ...values, position: length }, by);
  });
}

/** Changes a competence's name, description or semester, each only when sent. Its ticks stay. */
export function updateCompetence(db, id, { name, description, semester } = {}, by = null) {
  const row = competenceRow(db, id);
  const values = {
    name: name === undefined ? row.name : checkedName(name),
    description: description === undefined ? row.description : checkedDescription(description),
    semester: semester === undefined ? row.semester : checkedSemester(semester),
  };
  refuseTaken(db, row.curriculum_id, values.name, id);
  changeCompetence(db, row, values, by);
}

/** Writes `values` into a competence's row, with its author when anything changed. */
function changeCompetence(db, row, values, by) {
  if (row.name === values.name && row.description === values.description && row.semester === values.semester) return;
  db.prepare("UPDATE competence SET name = ?, description = ?, semester = ?, written_at = ?, written_by = ?, written_via = ? WHERE id = ?").run(
    values.name,
    values.description,
    values.semester,
    ...stampOf(by),
    row.id
  );
}

/** Moves a competence to `position` of its curriculum's list, counted without it. */
export function moveCompetence(db, id, { position } = {}) {
  const row = competenceRow(db, id);
  const ids = rowsOf(db, row.curriculum_id).map((each) => each.id).filter((each) => each !== id);
  if (!Number.isInteger(position) || position < 0 || position > ids.length) throw new InvalidInputError("exam.errors.curriculum.position");
  ids.splice(position, 0, id);
  inTransaction(db, () => writeOrder(db, ids));
}

// ------------------------------------------------------ the ticks of one competence

/** An SQL condition: the row named by `parent` belongs to a course of an open school year. */
const openYear = (join) => `EXISTS (SELECT 1 FROM ${join} JOIN class cl ON cl.id = k.class_id JOIN school_year y ON y.id = cl.school_year_id WHERE y.closed_at IS NULL AND `;

/**
 * Every table that names a competence, with the column of what it ticks and
 * the condition under which a tick may be put back: what it ticks is still
 * there and its year open. `?1` stands for that column's value; a page's tick
 * needs nothing.
 */
const tickTables = Object.freeze([
  { table: "competence_page", key: "path", there: "1 = 1 OR ?1 IS NULL" },
  { table: "competence_setup", key: "setup_id", there: "EXISTS (SELECT 1 FROM planned_setup WHERE id = ?1)" },
  { table: "assessment_competence", key: "assessment_id", there: `${openYear("assessment a JOIN course k ON k.id = a.course_id")}a.id = ?1)` },
  { table: "test_competence", key: "test_id", there: `${openYear("test t JOIN course k ON k.id = t.course_id")}t.id = ?1)` },
  { table: "result_competence", key: "result_id", there: `${openYear("manual_entry m JOIN assessment a ON a.id = m.assessment_id JOIN course k ON k.id = a.course_id")}m.id = ?1)` },
]);

/** The ticks of a competence that count for a teacher: those of pages, online tests, and columns and results of open years. */
function ticksOfCompetence(db, id) {
  return tickTables.flatMap((place) => {
    const there = db.prepare(`SELECT 1 WHERE ${place.there}`);
    return db
      .prepare(`SELECT * FROM ${place.table} WHERE competence_id = ?`)
      .all(id)
      .filter((row) => there.get(row[place.key]) !== undefined)
      .map((row) => ({ place, row: { ...row } }));
  });
}

/** How many ticks name each competence of a curriculum, by id. */
export function tickCounts(db, curriculumId) {
  return Object.fromEntries(competencesOf(db, curriculumId).map(({ id }) => [id, ticksOfCompetence(db, id).length]));
}

/**
 * Removes a competence with every tick that names it (`spec`, the cascades of
 * 062). Answers `{ removed, name, ticks }`, `ticks` how many went.
 */
export function removeCompetence(db, id) {
  const row = competenceRow(db, id);
  return inTransaction(db, () => {
    const ticks = ticksOfCompetence(db, id).length;
    db.prepare("DELETE FROM competence WHERE id = ?").run(id);
    writeOrder(db, rowsOf(db, row.curriculum_id).map((each) => each.id));
    return { removed: id, name: row.name, ticks };
  });
}

/**
 * What Undo needs to bring competence `id` back (`undo.js`): read before the
 * removal, `restore()` puts it at its place with every tick whose page, test,
 * column or result is still there. Inside the caller's transaction. Answers
 * false when it can no longer come back: its curriculum is gone, its name
 * taken or the list full.
 */
export function keptCompetence(db, id) {
  const row = { ...competenceRow(db, id) };
  const ticks = ticksOfCompetence(db, id);
  return () => {
    if (!db.prepare("SELECT 1 FROM curriculum WHERE id = ?").get(row.curriculum_id)) return false;
    const others = rowsOf(db, row.curriculum_id);
    if (others.length >= competenceLimit || others.some((each) => each.id === id || nameKey(each.name) === nameKey(row.name))) return false;
    const columns = Object.keys(row);
    db.prepare(`INSERT INTO competence (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...Object.values(row));
    const ids = others.map((each) => each.id);
    ids.splice(Math.min(row.position, ids.length), 0, id);
    writeOrder(db, ids);
    for (const { place, row: tick } of ticks) {
      if (db.prepare(`SELECT 1 WHERE ${place.there}`).get(tick[place.key]) === undefined) continue;
      const names = Object.keys(tick);
      db.prepare(`INSERT OR IGNORE INTO ${place.table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`).run(...Object.values(tick));
    }
    return true;
  };
}

/**
 * Writes a curriculum's competences as a whole, in the order sent
 * (`set_competences`, D8): an entry with an `id` changes that competence and
 * keeps its ticks, one without adds a competence, and one not sent goes with
 * its ticks. All or nothing: every refused part is a problem at its field.
 * Answers `{ removed: [{ removed, name, ticks }] }`.
 */
export function setCompetences(db, curriculumId, entries, by = null) {
  curriculumExists(db, curriculumId);
  const known = new Map(rowsOf(db, curriculumId).map((row) => [row.id, row]));
  const problems = [];
  if (!Array.isArray(entries)) problems.push(problemAt("competences", "exam.errors.competences.list"));
  else if (entries.length > competenceLimit) problems.push(problemAt("competences", "exam.errors.competences.limit", { max: competenceLimit }));
  const names = new Set();
  const ids = new Set();
  const checked = (Array.isArray(entries) ? entries : []).map((entry, index) => {
    const attempt = (field, fn) => {
      try {
        return fn();
      } catch (error) {
        if (!(error instanceof InvalidInputError || error instanceof ConflictError)) throw error;
        problems.push(problemAt(`competences[${index}].${field}`, error.key, error.params));
        return null;
      }
    };
    const id = entry?.id ?? null;
    attempt("id", () => {
      if (id === null) return;
      if (!known.has(id)) throw new InvalidInputError("exam.errors.competences.foreign", { id: String(id) });
      if (ids.has(id)) throw new InvalidInputError("exam.errors.competences.twice", { id });
      ids.add(id);
    });
    const name = attempt("name", () => {
      const text = checkedName(entry?.name);
      if (names.has(nameKey(text))) throw new ConflictError("exam.errors.competences.nameTaken", { name: text });
      names.add(nameKey(text));
      return text;
    });
    return {
      id,
      name,
      // A description or semester left out keeps what a known competence has; a new one starts in the first semester.
      description: attempt("description", () => (entry?.description === undefined && known.has(id) ? known.get(id).description : checkedDescription(entry?.description))),
      semester: attempt("semester", () => checkedSemester(entry?.semester === undefined ? (known.has(id) ? known.get(id).semester : 1) : entry.semester)),
    };
  });
  refuseProblems(problems);
  return inTransaction(db, () => {
    const removed = [...known.keys()].filter((id) => !ids.has(id)).map((id) => removeCompetence(db, id));
    // Two competences may swap their names: out of the way first, since the names are unique at every step.
    const aside = db.prepare("UPDATE competence SET name = ? WHERE id = ?");
    for (const { id, name } of checked) if (id !== null && known.get(id).name !== name) aside.run(`\u0001${id}`, id);
    const order = checked.map(({ id, ...values }) => {
      if (id === null) return insertCompetence(db, curriculumId, { ...values, position: known.size }, by);
      changeCompetence(db, known.get(id), values, by);
      return id;
    });
    writeOrder(db, order);
    return { removed };
  });
}

function refuseProblems(problems) {
  if (problems.length === 0) return;
  const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.curriculum.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
  error.problems = problems;
  throw error;
}

// ------------------------------------------------------- ticks of a curriculum

/** Whether `corpusPath` is a page item of the curriculum. */
const isPageItem = (db, curriculumId, corpusPath) =>
  typeof corpusPath === "string" &&
  db
    .prepare("SELECT 1 FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND i.kind = 'page' AND i.path = ?")
    .get(curriculumId, corpusPath) !== undefined;

/** Whether `setupId` is an online test of the curriculum. */
const isOnlineTest = (db, curriculumId, setupId) =>
  Number.isInteger(setupId) && db.prepare("SELECT 1 FROM planned_setup WHERE id = ? AND curriculum_id = ? AND kind = 'onlinetest'").get(setupId, curriculumId) !== undefined;

const tickPage = (db, curriculumId, corpusPath, id) => db.prepare("INSERT OR IGNORE INTO competence_page (competence_id, curriculum_id, path) VALUES (?, ?, ?)").run(id, curriculumId, corpusPath);
const tickSetup = (db, setupId, id) => db.prepare("INSERT OR IGNORE INTO competence_setup (competence_id, setup_id) VALUES (?, ?)").run(id, setupId);

/**
 * Ticks or unticks one competence on a page of the curriculum, named by its
 * `path`, or on an online test itself, by its `setupId`. Refused for anything
 * else - a text, a divider, a page that is no item - and for a competence of
 * another curriculum.
 */
export function setTick(db, curriculumId, { path: corpusPath, setupId, competenceId, ticked } = {}) {
  curriculumExists(db, curriculumId);
  if (typeof ticked !== "boolean") throw new InvalidInputError("exam.errors.competences.ticked");
  if (!Number.isInteger(competenceId) || !db.prepare("SELECT 1 FROM competence WHERE id = ? AND curriculum_id = ?").get(competenceId, curriculumId)) {
    throw new InvalidInputError("exam.errors.competences.foreign", { id: String(competenceId ?? "") });
  }
  const onTest = setupId !== undefined && setupId !== null;
  if (onTest ? !isOnlineTest(db, curriculumId, setupId) : !isPageItem(db, curriculumId, corpusPath)) throw new InvalidInputError("exam.errors.competences.noItem");
  if (onTest) {
    if (ticked) tickSetup(db, setupId, competenceId);
    else db.prepare("DELETE FROM competence_setup WHERE competence_id = ? AND setup_id = ?").run(competenceId, setupId);
  } else if (ticked) tickPage(db, curriculumId, corpusPath, competenceId);
  else db.prepare("DELETE FROM competence_page WHERE competence_id = ? AND path = ?").run(competenceId, corpusPath);
}

/**
 * Replaces the ticks of the pages and the own ticks of the online tests
 * `entries` names - `[{ path | title, competences: [id] }]` -, all or nothing
 * (`set_competence_ticks`, D8). What is not named stays as it is.
 */
export function setTicks(db, curriculumId, entries) {
  curriculumExists(db, curriculumId);
  const known = new Set(rowsOf(db, curriculumId).map((row) => row.id));
  const problems = [];
  if (!Array.isArray(entries) || entries.length === 0) problems.push(problemAt("ticks", "exam.errors.competences.ticks"));
  const seen = new Set();
  const test = db.prepare("SELECT id FROM planned_setup WHERE curriculum_id = ? AND kind = 'onlinetest' AND title = ?");
  const checked = (Array.isArray(entries) ? entries : []).map((entry, index) => {
    const at = (field, key, params) => problems.push(problemAt(`ticks[${index}].${field}`, key, params));
    const byTitle = entry?.title !== undefined && entry?.title !== null;
    const field = byTitle ? "title" : "path";
    const setupId = byTitle ? test.get(curriculumId, String(entry.title).trim())?.id ?? null : null;
    if (byTitle && entry.path !== undefined && entry.path !== null) at("title", "exam.errors.competences.pathOrTitle");
    else if (byTitle ? setupId === null : !isPageItem(db, curriculumId, entry?.path)) at(field, "exam.errors.competences.noItemNamed", { item: String(entry?.[field] ?? "") });
    const key = byTitle ? `test ${setupId}` : `page ${entry?.path}`;
    if (seen.has(key)) at(field, "exam.errors.competences.itemTwice", { item: String(entry?.[field] ?? "") });
    seen.add(key);
    const ids = Array.isArray(entry?.competences) ? entry.competences : null;
    if (ids === null) at("competences", "exam.errors.competences.ids");
    for (const id of ids ?? []) if (!known.has(id)) at("competences", "exam.errors.competences.foreign", { id: String(id) });
    return { path: byTitle ? null : entry?.path, setupId, ids: ids ?? [] };
  });
  refuseProblems(problems);
  inTransaction(db, () => {
    for (const { path: corpusPath, setupId, ids } of checked) {
      if (setupId === null) db.prepare("DELETE FROM competence_page WHERE curriculum_id = ? AND path = ?").run(curriculumId, corpusPath);
      else db.prepare("DELETE FROM competence_setup WHERE setup_id = ?").run(setupId);
      for (const id of ids) {
        if (setupId === null) tickPage(db, curriculumId, corpusPath, id);
        else tickSetup(db, setupId, id);
      }
    }
  });
}

/** An item names the page `to` instead of `from`: it takes over the ticks when `to` has none of its own. Inside the caller's transaction. */
export function copyTicks(db, curriculumId, from, to) {
  if (!hasCompetences(db) || from === to) return;
  if (db.prepare("SELECT 1 FROM competence_page WHERE curriculum_id = ? AND path = ?").get(curriculumId, to)) return;
  db.prepare("INSERT INTO competence_page (competence_id, curriculum_id, path) SELECT competence_id, curriculum_id, ? FROM competence_page WHERE curriculum_id = ? AND path = ?").run(to, curriculumId, from);
}

/** The ticks of a curriculum's pages as rows, for Undo of a change that copied some. */
export function pageTickRows(db, curriculumId) {
  if (!hasCompetences(db)) return [];
  return db.prepare("SELECT competence_id, path FROM competence_page WHERE curriculum_id = ? ORDER BY path, competence_id").all(curriculumId).map((row) => ({ ...row }));
}

// --------------------------------------------------- what a column assesses

/**
 * The checked ids of competences of the course's curriculum, for a column's or
 * a result's own ticks, each once. Refused with the field `competences` for
 * anything else.
 */
export function checkedCompetences(db, course, value) {
  const refused = (key, params) => {
    const error = new InvalidInputError(key, params);
    error.field = "competences";
    return error;
  };
  if (!Array.isArray(value)) throw refused("exam.errors.competences.ids");
  const known = new Set(competencesOf(db, course.curriculumId).map((competence) => competence.id));
  const foreign = value.find((id) => !known.has(id));
  if (foreign !== undefined) throw refused("exam.errors.competences.foreign", { id: String(foreign) });
  return [...new Set(value)];
}

/**
 * Replaces the own ticks `table` holds of `key` with `ids`, as far as they
 * are of the course's curriculum: those of a curriculum the course used
 * before stay stored and silent (D4). Inside the caller's transaction.
 */
function replaceTicks(db, course, table, column, key, ids) {
  db.prepare(`DELETE FROM ${table} WHERE ${column} = ? AND competence_id IN (SELECT id FROM competence WHERE curriculum_id = ?)`).run(key, course.curriculumId);
  const insert = db.prepare(`INSERT INTO ${table} (${column}, competence_id) VALUES (?, ?)`);
  for (const id of ids) insert.run(key, id);
}

/** A gradebook column's own ticks; checked ids. */
export const writeColumnTicks = (db, course, assessmentId, ids) => replaceTicks(db, course, "assessment_competence", "assessment_id", assessmentId, ids);

/** The own ticks of an online test's column, which is the test's and no `assessment` row; checked ids. */
export const writeTestTicks = (db, course, testId, ids) => replaceTicks(db, course, "test_competence", "test_id", testId, ids);

/** One result's own competences in an exam column, or with `null` none of its own: it follows its column again. */
export function writeResultTicks(db, course, resultId, ids) {
  db.prepare("UPDATE manual_entry SET own_competences = ? WHERE id = ?").run(ids === null ? 0 : 1, resultId);
  if (ids === null) db.prepare("DELETE FROM result_competence WHERE result_id = ?").run(resultId);
  else replaceTicks(db, course, "result_competence", "result_id", resultId, ids);
}

/**
 * The competences results of the course have of their own, by result id; a
 * result that follows its column is absent. One whose own are all of a
 * curriculum the course no longer uses follows its column as well; an own
 * empty list assesses nothing.
 */
export function resultTicks(db, course) {
  const found = new Map();
  if (!hasCompetences(db)) return found;
  const rows = db
    .prepare(
      `SELECT m.id, c.id AS competence_id, c.curriculum_id FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id
       LEFT JOIN result_competence r ON r.result_id = m.id LEFT JOIN competence c ON c.id = r.competence_id
       WHERE a.course_id = ? AND m.own_competences = 1 ORDER BY m.id, c.position, c.id`
    )
    .all(course.id);
  const foreign = new Set();
  for (const row of rows) {
    if (!found.has(row.id)) found.set(row.id, []);
    if (row.competence_id === null) continue;
    if (row.curriculum_id === course.curriculumId) found.get(row.id).push(row.competence_id);
    else foreign.add(row.id);
  }
  for (const id of foreign) if (found.get(id).length === 0) found.delete(id);
  return found;
}

/**
 * What every column of the course assesses (D4), by the column's key - an
 * `assessment` id or `test-<id>`, as text -: `{ inherited, own }`, ids of the
 * competences of the course's curriculum in its order. Inherited are those of
 * the planned item the column was created from, of its handouts, and of the
 * presentations and technology sheets an online test assembled by hand draws its questions from.
 * An exam assesses only what is ticked on it; a project's `+`/`−` column
 * assesses nothing and is absent.
 */
export function assessedBy(db, course, competences = competencesOf(db, course.curriculumId)) {
  const columns = new Map();
  if (competences.length === 0) return columns;
  const { pages, setups } = ticksOf(db, course.curriculumId, competences);
  const kinds = db.prepare("SELECT id, kind FROM assessment WHERE course_id = ?").all(course.id);
  const tests = db.prepare("SELECT * FROM test WHERE course_id = ?").all(course.id);
  for (const { id, kind } of kinds) if (kind !== "projectmark") columns.set(String(id), { inherited: new Set(), own: new Set(), fixed: examKinds.includes(kind) });
  for (const test of tests) if (test.kind !== "offline") columns.set(`test-${test.id}`, { inherited: new Set(), own: new Set(), fixed: false });
  const keyOfTest = new Map(tests.map((test) => [test.id, test.kind === "offline" ? String(test.assessment_id) : `test-${test.id}`]));
  const inherit = (key, ids) => {
    const column = columns.get(key);
    if (column && !column.fixed) for (const id of ids ?? []) column.inherited.add(id);
  };

  const planned = new Set();
  for (const row of coursePlanned(db, course.id)) {
    if (row.state !== "created") continue;
    const key = row.assessment_id !== null ? String(row.assessment_id) : keyOfTest.get(row.test_id);
    if (row.setup_id === null) inherit(key, pages.get(row.path));
    else if (setups.has(row.setup_id) || isOnlineTest(db, course.curriculumId, row.setup_id)) {
      const ticks = setups.get(row.setup_id);
      inherit(key, [...(ticks?.own ?? []), ...(ticks?.derived ?? [])]);
      planned.add(key);
    }
  }
  const handouts = (table) => db.prepare(`SELECT h.assessment_id AS id, h.path FROM ${table} h JOIN assessment a ON a.id = h.assessment_id WHERE a.course_id = ? AND h.path IS NOT NULL`).all(course.id);
  for (const row of [...handouts("homework_handout"), ...handouts("project_handout")]) inherit(String(row.id), pages.get(row.path));
  for (const test of tests) for (const corpusPath of [test.handout_a, test.handout_b]) if (test.kind === "offline" && corpusPath) inherit(keyOfTest.get(test.id), pages.get(corpusPath));

  // An online test put together by hand: the presentations and technology sheets its questions come from.
  const byHand = tests.filter((test) => test.kind !== "offline" && !planned.has(`test-${test.id}`));
  if (byHand.length > 0) {
    const { categories, units } = tickedUnits(db, course.curriculumId, pages);
    const above = new Map(categories.map((category) => [category.id, category.ancestors]));
    const asked = units.length === 0 ? null : db.prepare("SELECT DISTINCT q.category_id AS id FROM test_question t JOIN question q ON q.id = t.question_id WHERE t.test_id = ?");
    for (const test of asked ? byHand : []) {
      const held = new Set(asked.all(test.id).flatMap((row) => above.get(row.id) ?? []));
      for (const unit of units) if (held.has(unit.category.id)) inherit(`test-${test.id}`, pages.get(unit.path));
    }
  }

  const own = [
    ...db.prepare("SELECT t.assessment_id AS id, t.competence_id FROM assessment_competence t JOIN assessment a ON a.id = t.assessment_id WHERE a.course_id = ?").all(course.id).map((row) => [String(row.id), row.competence_id]),
    ...db.prepare("SELECT t.test_id AS id, t.competence_id FROM test_competence t JOIN test k ON k.id = t.test_id WHERE k.course_id = ?").all(course.id).map((row) => [`test-${row.id}`, row.competence_id]),
  ];
  for (const [key, id] of own) columns.get(key)?.own.add(id);
  // Only the competences of the course's curriculum are answered, in its order.
  return new Map([...columns].map(([key, column]) => [key, { inherited: inOrder(competences, column.inherited), own: inOrder(competences, column.own) }]));
}

/**
 * Who is missing an assessment of what (D4): a competence is assessed in the
 * course once a column that is no exam assesses it and holds a result of
 * anybody; a student misses it then while no result of theirs assesses it for
 * them, an exam's included. `results` are `[{ columnId, username, exam, own }]`,
 * `own` the ids that apply in place of the column's or null. Answers
 * `{ notAssessed: [id], students: Map(username → [id]) }`, each in the
 * curriculum's order; `students` names those who miss something.
 */
export function missingFrom({ competences, columns, results, usernames }) {
  const opened = new Set();
  const held = new Map(usernames.map((username) => [username, new Set()]));
  for (const { columnId, username, exam, own } of results) {
    const column = columns.get(String(columnId));
    if (!column) continue;
    for (const id of own ?? [...column.inherited, ...column.own]) {
      if (!exam) opened.add(id);
      held.get(username)?.add(id);
    }
  }
  const students = new Map();
  for (const [username, has] of held) {
    const missing = competences.filter(({ id }) => opened.has(id) && !has.has(id)).map(({ id }) => id);
    if (missing.length > 0) students.set(username, missing);
  }
  return { notAssessed: competences.filter(({ id }) => !opened.has(id)).map(({ id }) => id), students };
}
