/**
 * The competences of a curriculum (`competences`, curriculum-competences
 * design D1 to D4): what the official curriculum demands, the ticks that
 * assign them to the curriculum's pages and online tests, and what follows
 * from both - which competences a gradebook column assesses, and which ones a
 * student has not been assessed in yet.
 *
 * Competences belong to a line of their curriculum (`curriculum-lines`,
 * curriculum-lines design 2, 3): `competence` holds a competence's identity
 * alone, `line_competence` what a line says about it - its name, description,
 * semester, grade, legal competence and place. A copy of a line holds the
 * same competences under the same ids, so a tick of a gradebook column counts
 * in every line that holds its competence. The school's standard holds none.
 * Every reader says which line it reads, by the line's id; for a course that
 * is the line its class follows or its class's own copy (`lineIdOfCourse`).
 *
 * In a line a block covers competences (`line_block_competence`): that is
 * what the block carries, and what a course owes and a class's board tells
 * follow from it. A tick belongs to the line and the page's path, not to an
 * item, so the same page has the same ticks wherever it stands; it says what
 * a test or a column made from the page assesses, and is accepted only for a
 * competence one of the page's blocks covers. An online test carries the
 * ticks of its units' presentations and technology sheets besides its own;
 * those are computed at every read, as are the columns' and the missing
 * assessments: nothing of it is stored. Only teachers are told of
 * competences, which the routes and the MCP tools see to; no answer to a
 * student is built from here.
 *
 * Above the competences a curriculum holds legal competences
 * (legal-competences design L1 to L5): the regulation's sentences, a reference
 * only and the school's, whatever the line. They belong to one regulation of
 * the curriculum (`regulations`, two-regulations design 3): named, numbered,
 * ordered and limited within it, and a line's competences stand under those
 * of the line's regulation alone. A competence belongs to one or to
 * none, is ordered and labelled by it, and nothing is ticked on a legal
 * competence itself. Removing one leaves its competences and their ticks in
 * place; how far each is covered by assessments is computed (`coverageOf`)
 * and stored nowhere.
 *
 * A curriculum covers a subject over all its grades (`curriculum-grades`,
 * subject-curriculum design 2, 3, 8): a legal competence carries the grade
 * the regulation names, and it and each of its competences can be assigned to
 * the grade they are taught in. The grade a competence is taught in, its
 * label and whether it is brought forward or moved back are computed here
 * (`competencesOf`) and nowhere else; what a course of a grade owes is `owed`.
 */

import { ConflictError, inTransaction, InvalidInputError, NotFoundError, now, problemAt } from "./classes.js";
import { placesOf, refuseClosedLine } from "./class-curriculum.js";
import { courseScope } from "./course-scope.js";
import { examKinds } from "./grading.js";
import { columnTickCount, lineIdOfCourse } from "./lines.js";
import { hasRegulations, regulationMeant, regulationOf } from "./regulations.js";
import { coursePlanned, doneEarlier, notDone, plannedKindOf, presentationUnits, testSlidePaths } from "./planned-setup.js";

/** The most competences a grade holds in a line: as many columns of ticks as the grade's page can show. */
export const competenceLimit = 24;
const nameMax = 80;
const descriptionMax = 1000;
/** The most legal competences a grade of a regulation holds. */
export const legalCompetenceLimit = 24;
const sourceMax = 300;

/** Whether the database holds competences in lines yet (migration 068). */
export function hasCompetences(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'line_competence'").get() !== undefined;
}

/** Whether the database holds legal competences yet (migration 063). */
function hasLegalCompetences(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'legal_competence'").get() !== undefined;
}

// ------------------------------------------------------------------ checks

function checkedName(value, key = "exam.errors.competences.name") {
  const text = typeof value === "string" ? value.replace(/\p{Cc}+/gu, " ").trim() : "";
  if (text === "" || [...text].length > nameMax) throw new InvalidInputError(key, { max: nameMax });
  return text;
}

/** A text of several lines: trimmed, line breaks kept, empty for none. */
function checkedText(value, max, key) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new InvalidInputError(key, { max });
  const text = value
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n]+/gu, " ")
    .trim();
  if ([...text].length > max) throw new InvalidInputError(key, { max });
  return text;
}

const checkedDescription = (value) => checkedText(value, descriptionMax, "exam.errors.competences.description");

/** The semester a competence belongs to: 1, 2, or null for the whole year. */
function checkedSemester(value) {
  if (value !== 1 && value !== 2 && value !== null) throw new InvalidInputError("exam.errors.competences.semester");
  return value;
}

/** A grade of a curriculum: 1 to 9 (`curriculum-grades`). */
export function checkedGrade(value, key = "exam.errors.curriculum.grade") {
  if (!Number.isInteger(value) || value < 1 || value > 9) throw new InvalidInputError(key);
  return value;
}

/** A grade or null for none. */
const checkedGradeOrNone = (value, key) => (value === null || value === undefined ? null : checkedGrade(value, key));

/** A name as compared: whatever its capitalization, umlauts included. */
const nameKey = (name) => name.toLowerCase();

function curriculumExists(db, id) {
  if (!Number.isInteger(id) || !db.prepare("SELECT 1 FROM curriculum WHERE id = ?").get(id)) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
}

/** Line `lineId`'s row, for a write: refused for none, and for the closed copy of a stretch that ended (`line-takeover`). */
function lineOf(db, lineId) {
  const row = Number.isInteger(lineId) && hasCompetences(db) ? db.prepare("SELECT * FROM line WHERE id = ?").get(lineId) : null;
  if (!row) throw new NotFoundError("exam.errors.lines.none");
  refuseClosedLine(db, lineId);
  return row;
}

/** A competence as line `lineId` holds it, by the competence's id: its row of `line_competence`, with `id` and the line's `curriculum_id` and `regulation_id`. One the line does not hold is none here. */
function heldRow(db, lineId, id) {
  const row =
    Number.isInteger(id) && Number.isInteger(lineId) && hasCompetences(db)
      ? db.prepare("SELECT h.*, h.competence_id AS id, k.curriculum_id, k.regulation_id FROM line_competence h JOIN line k ON k.id = h.line_id WHERE h.line_id = ? AND h.competence_id = ?").get(lineId, id)
      : null;
  if (!row) throw new NotFoundError("exam.errors.competences.none");
  refuseClosedLine(db, lineId);
  return row;
}

/** The competences of the line a course's class follows, or of its class's own copy (`competencesOf`); none for a course without a line. */
export const competencesOfCourse = (db, course) => competencesOf(db, course.curriculumId, lineIdOfCourse(db, course));

function legalRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM legal_competence WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.legalCompetences.none");
  return row;
}

/** The legal competence a competence of a line of regulation `regulationId` is given: null for none, or the id of one of that regulation (L1). */
function checkedLegalId(db, regulationId, value) {
  if (value === null) return null;
  if (!Number.isInteger(value) || !db.prepare("SELECT 1 FROM legal_competence WHERE id = ? AND regulation_id = ?").get(value, regulationId)) {
    throw new InvalidInputError("exam.errors.legalCompetences.foreign", { id: String(value) });
  }
  return value;
}

// ----------------------------------------------------------------- reading

/** The rows of the legal competences of a regulation in their order: by the grade the regulation names, and within one by their position. */
const legalRowsOf = (db, regulationId) => db.prepare("SELECT * FROM legal_competence WHERE regulation_id = ? ORDER BY grade, position, id").all(regulationId);

/** The rows of the legal competences line `line` (its row) stands under: those of its regulation, before migration 073 those of its curriculum. */
function legalRowsOfLine(db, line) {
  if (hasRegulations(db)) return legalRowsOf(db, line.regulation_id);
  return hasLegalCompetences(db) ? db.prepare("SELECT * FROM legal_competence WHERE curriculum_id = ? ORDER BY grade, position, id").all(line.curriculum_id) : [];
}

/**
 * The rows of the competences line `lineId` holds, in the order they are
 * shown (L2): by their legal competence, in the legal competences' order,
 * those without one last by their grade, and within one group by their own
 * position. `writeOrder` keeps the stored positions in this order, so a query
 * that sorts by position alone answers the same. Each row carries `id`, the
 * competence's, `taught_in`, the grade it is taught in (subject-curriculum
 * design 2): its own, else the one its legal competence is assigned to, else
 * the one the regulation names; and `required_in`, the regulation's, null
 * without a legal competence.
 */
const rowsOf = (db, lineId) =>
  lineId === null || lineId === undefined
    ? []
    : db
        .prepare(
          `SELECT h.*, h.competence_id AS id, k.curriculum_id, COALESCE(h.grade, l.taught_grade, l.grade) AS taught_in, l.grade AS required_in
           FROM line_competence h JOIN line k ON k.id = h.line_id LEFT JOIN legal_competence l ON l.id = h.legal_id
           WHERE h.line_id = ?
           ORDER BY l.id IS NULL, l.grade, l.position, l.id, CASE WHEN l.id IS NULL THEN h.grade END, h.position, h.competence_id`
        )
        .all(lineId);

/** The ids of every line of a regulation, the classes' copies included. */
const linesIn = (db, regulationId) => db.prepare("SELECT id FROM line WHERE regulation_id = ? ORDER BY id").all(regulationId).map((row) => row.id);

/**
 * The legal competences of regulation `regulationId` of a curriculum in
 * order, none for null and refused for an id that is no regulation: `[{ id, number, grade,
 * semester, taughtGrade, taughtSemester, name, description, subjectMatter,
 * source }]`. `grade` and `semester` are what the regulation names, `semester`
 * 1, 2 or null for the whole year; `number` is the grade and its place among
 * the legal competences of that grade in the regulation, as `4.1`, so no
 * other grade and no other regulation moves it.
 * `taughtGrade` and `taughtSemester` are where the school teaches it, both
 * null while that is where the regulation says; with a grade, a semester of
 * null is the whole year. `description` is the regulation's sentence.
 */
export function legalCompetencesOf(db, regulationId) {
  if (regulationId === null || regulationId === undefined) return [];
  return numbered(legalRowsOf(db, regulationOf(db, regulationId).id));
}

/** The legal competences line `lineId` is held to, those of its regulation (`legalCompetencesOf`); none for null. */
export function legalCompetencesOfLine(db, lineId) {
  const line = Number.isInteger(lineId) ? db.prepare("SELECT * FROM line WHERE id = ?").get(lineId) : null;
  return line ? numbered(legalRowsOfLine(db, line)) : [];
}

/** Rows of legal competences in their order as `legalCompetencesOf` tells them, each with its number. */
function numbered(rows) {
  const places = new Map();
  return rows.map((row) => {
    const place = (places.get(row.grade) ?? 0) + 1;
    places.set(row.grade, place);
    return {
      id: row.id,
      number: `${row.grade}.${place}`,
      grade: row.grade,
      semester: row.semester,
      taughtGrade: row.taught_grade,
      taughtSemester: row.taught_grade === null ? null : row.taught_semester,
      name: row.name,
      description: row.description,
      subjectMatter: row.subject_matter,
      source: row.source,
    };
  });
}

/** What stands for the number of a legal competence in the label of a competence that has none (L3). */
const noLegalMark = "–";

/**
 * The competences line `lineId` of curriculum `curriculumId` holds, in order:
 * `[{ id, number, label, legalId, name, description, semester, grade,
 * taughtGrade, requiredGrade, shift }]`, `semester` 1, 2 or null for the whole
 * year. `number` is the place in that order, from 1. `label` is what every
 * page and tool shows (L3), computed here and nowhere else: the number of its
 * legal competence, which starts with the grade the regulation names, and its
 * place among that one's competences in this line, as `5.1.3`; without a
 * legal competence its own grade, `–` and its place among the competences of
 * that grade that have none, as `4.–.1`. Two lines may label the same
 * competence differently. `grade` is a grade of its own or null,
 * `taughtGrade` the grade it is taught in, `requiredGrade` the grade the
 * regulation names for its legal competence or null, and `shift` what follows
 * from it and the regulation's grade: `forward` when it is taught earlier,
 * `back` when later, else null. Nothing of it is stored, and no assignment
 * changes a label.
 *
 * The school's standard holds no competences (`curriculum-lines`): without a
 * line, and for a line of another curriculum, the list is empty. Every reader
 * says which line it reads.
 *
 * For a class's own copy each competence also says how it stands to the line
 * the copy was made from, while that line is there: `changed` when the copy
 * words it differently, with that line's `lineName` and `lineDescription`,
 * and `own` when the copy holds it and that line does not.
 */
export function competencesOf(db, curriculumId, lineId = null) {
  if (curriculumId === null || curriculumId === undefined || lineId === null || lineId === undefined || !hasCompetences(db)) return [];
  const line = db.prepare("SELECT * FROM line WHERE id = ? AND curriculum_id = ?").get(lineId, curriculumId);
  if (!line) return [];
  const numberOf = new Map(legalCompetencesOfLine(db, lineId).map((legal) => [legal.id, legal.number]));
  const origin =
    line.name === null && line.copied_from !== null
      ? new Map(db.prepare("SELECT competence_id, name, description FROM line_competence WHERE line_id = ?").all(line.copied_from).map((row) => [row.competence_id, row]))
      : null;
  const places = new Map();
  return rowsOf(db, lineId).map((row, index) => {
    const group = row.legal_id ?? `grade ${row.grade}`;
    const place = (places.get(group) ?? 0) + 1;
    places.set(group, place);
    const label = row.legal_id !== null ? `${numberOf.get(row.legal_id)}.${place}` : `${row.grade}.${noLegalMark}.${place}`;
    const shift = row.required_in === null || row.taught_in === row.required_in ? null : row.taught_in < row.required_in ? "forward" : "back";
    const theirs = origin?.get(row.id) ?? null;
    const changed = theirs !== null && (theirs.name !== row.name || theirs.description !== row.description);
    return {
      id: row.id,
      number: index + 1,
      label,
      legalId: row.legal_id,
      name: row.name,
      description: row.description,
      semester: row.semester,
      grade: row.grade,
      taughtGrade: row.taught_in,
      requiredGrade: row.required_in,
      shift,
      ...(changed ? { changed: true, lineName: theirs.name, lineDescription: theirs.description } : {}),
      ...(origin !== null && theirs === null ? { own: true } : {}),
    };
  });
}

/** The curriculum a competence belongs to, whatever line holds it. */
export function curriculumOfCompetence(db, id) {
  const row = Number.isInteger(id) && hasCompetences(db) ? db.prepare("SELECT curriculum_id FROM competence WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.competences.none");
  return row.curriculum_id;
}

/** The curriculum a legal competence belongs to. */
export function curriculumOfLegalCompetence(db, id) {
  return legalRow(db, id).curriculum_id;
}

/** The ids of `ids` in the order of `competences`, each once. */
const inOrder = (competences, ids) => competences.filter((competence) => ids.has(competence.id)).map((competence) => competence.id);

/** Rows `{ key, competence_id }` as a map from key to the ids, in the rows' order. */
function byKey(rows) {
  const found = new Map();
  for (const row of rows) found.set(row.key, [...(found.get(row.key) ?? []), row.competence_id]);
  return found;
}

/** The ticks of a line's pages by path, in the competences' order. */
function pageTicks(db, lineId) {
  return byKey(
    db
      .prepare(
        `SELECT t.path AS key, t.competence_id FROM competence_page t JOIN line_competence h ON h.line_id = t.line_id AND h.competence_id = t.competence_id
         WHERE t.line_id = ? ORDER BY h.position, h.competence_id`
      )
      .all(lineId)
  );
}

/** What teaches a unit an online test asks about: its presentations and its technology sheets (D3). */
const teaching = ["PRES", "TECH"];

/** The ticked presentations and technology sheets of a curriculum that are a unit of the question pool: `{ categories, units }` of `presentationUnits`. */
const tickedUnits = (db, curriculumId, pages) => presentationUnits(db, curriculumId, (corpusPath) => pages.has(corpusPath), teaching);

/**
 * Every tick of a line (D2, D3): `{ pages, setups }`, `pages` from a path to
 * its competences' ids and `setups` from an online test's id to `{ own,
 * derived }`. Derived is every competence ticked in the line on a
 * presentation or technology sheet of the curriculum whose category is one of
 * the test's units or lies below one. Empty without a line.
 */
export function ticksOf(db, curriculumId, lineId, competences = competencesOf(db, curriculumId, lineId)) {
  if (competences.length === 0 || lineId === null || lineId === undefined) return { pages: new Map(), setups: new Map() };
  const pages = pageTicks(db, lineId);
  const own = byKey(
    db
      .prepare(
        `SELECT t.setup_id AS key, t.competence_id FROM competence_setup t JOIN line_competence h ON h.line_id = t.line_id AND h.competence_id = t.competence_id
         WHERE t.line_id = ? ORDER BY h.position, h.competence_id`
      )
      .all(lineId)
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

function writeOrder(db, lineId, ids) {
  const update = db.prepare("UPDATE line_competence SET position = ? WHERE line_id = ? AND competence_id = ?");
  ids.forEach((id, index) => update.run(index, lineId, id));
}

/** Rewrites a line's competences' positions in the order they are shown, after anything that changed a group (L2). */
const regroup = (db, lineId) => writeOrder(db, lineId, rowsOf(db, lineId).map((row) => row.id));

/** The same for every line of a regulation, after a change of its legal competences. */
function regroupAll(db, regulationId) {
  for (const lineId of linesIn(db, regulationId)) regroup(db, lineId);
}

function writeLegalOrder(db, ids) {
  const update = db.prepare("UPDATE legal_competence SET position = ? WHERE id = ?");
  ids.forEach((id, index) => update.run(index, id));
}

/** Rewrites the legal competences' positions in the order they are shown, after anything that changed a grade. */
const regroupLegal = (db, regulationId) => writeLegalOrder(db, legalRowsOf(db, regulationId).map((row) => row.id));

/** The first grade more than `competenceLimit` of `rows` fall into by `gradeOf`, or null. */
function fullGrade(rows, gradeOf) {
  const found = new Map();
  for (const row of rows) found.set(gradeOf(row), (found.get(gradeOf(row)) ?? 0) + 1);
  return [...found].find(([, n]) => n > competenceLimit)?.[0] ?? null;
}

/**
 * Refuses the state a line is in when a grade holds more competences than its
 * limit (subject-curriculum design 8), counted by the grade they are taught
 * in. Called after a write, inside its transaction, which the refusal rolls
 * back.
 */
function refuseOverLimit(db, lineId) {
  const full = fullGrade(rowsOf(db, lineId), (row) => row.taught_in);
  if (full !== null) throw new ConflictError("exam.errors.competences.limit", { max: competenceLimit, grade: full });
}

/**
 * The same after a change of the legal competences, which moves the
 * competences of every line of the regulation with it: no line may hold more
 * than the limit in a grade, and no grade the regulation names more legal
 * competences than theirs.
 */
function refuseLimits(db, regulationId) {
  for (const lineId of linesIn(db, regulationId)) refuseOverLimit(db, lineId);
  const fullLegal = fullGrade(legalRowsOf(db, regulationId), (row) => row.grade);
  if (fullLegal !== null) throw new ConflictError("exam.errors.legalCompetences.limit", { max: legalCompetenceLimit, grade: fullLegal });
}

/** Brings a line that was filled as a whole into order, a copy into another regulation (`createLine`): its competences' positions, and the limit of a grade. Inside the caller's transaction. */
export function settleLine(db, lineId) {
  regroup(db, lineId);
  refuseOverLimit(db, lineId);
}

/** The grade the legal competence `legalId` is taught in, or null for none. */
function taughtGradeOfLegal(db, legalId) {
  if (legalId === null) return null;
  const row = db.prepare("SELECT grade, taught_grade FROM legal_competence WHERE id = ?").get(legalId);
  return row ? row.taught_grade ?? row.grade : null;
}

/**
 * The grade of its own a competence is stored with (subject-curriculum design
 * 2): `wanted` when it differs from the grade its legal competence is taught
 * in, null when it follows that one. Without a legal competence it carries a
 * grade, and none is refused.
 */
function ownGrade(db, legalId, wanted) {
  if (legalId === null) {
    if (wanted === null) throw new InvalidInputError("exam.errors.competences.gradeNeeded");
    return wanted;
  }
  return wanted === taughtGradeOfLegal(db, legalId) ? null : wanted;
}

/** Refuses a name line `lineId` holds already; two lines may name competences alike. */
function refuseTaken(db, lineId, name, exceptId = null) {
  if (rowsOf(db, lineId).some((row) => row.id !== exceptId && nameKey(row.name) === nameKey(name))) {
    throw new ConflictError("exam.errors.competences.nameTaken", { name });
  }
}

/** A new competence of `line` (its row): its identity, and what the line says about it. Answers its id. */
function insertCompetence(db, line, { position, name, description, semester, legalId = null, grade = null }, by) {
  const id = Number(db.prepare("INSERT INTO competence (curriculum_id) VALUES (?)").run(line.curriculum_id).lastInsertRowid);
  db.prepare("INSERT INTO line_competence (line_id, competence_id, position, name, description, semester, legal_id, grade, written_at, written_by, written_via) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    line.id,
    id,
    position,
    name,
    description,
    semester,
    legalId,
    grade,
    ...stampOf(by)
  );
  return id;
}

/**
 * Adds a competence to line `lineId`, at the end of its group - that of the
 * legal competence `legalId`, or of those of its grade without one -, in the
 * first semester unless `semester` says otherwise. `grade` assigns it to a
 * grade of its own; without a legal competence it is required. It is a new
 * competence: no other line holds it. Answers its id.
 */
export function addCompetence(db, lineId, { name, description, semester = 1, legalId = null, grade = null } = {}, by = null) {
  const line = lineOf(db, lineId);
  const values = { name: checkedName(name), description: checkedDescription(description), semester: checkedSemester(semester), legalId: checkedLegalId(db, line.regulation_id, legalId) };
  values.grade = ownGrade(db, values.legalId, checkedGradeOrNone(grade));
  return inTransaction(db, () => {
    refuseTaken(db, lineId, values.name);
    const id = insertCompetence(db, line, { ...values, position: rowsOf(db, lineId).length }, by);
    regroup(db, lineId);
    refuseOverLimit(db, lineId);
    return id;
  });
}

/**
 * The grade of its own a competence has after a change (subject-curriculum
 * design 2): `grade` when sent - null takes the assignment back -, else what
 * it had. A competence that loses its legal competence keeps the grade it was
 * taught in as its own.
 */
function gradeAfter(db, row, legalId, grade) {
  if (grade !== undefined) return ownGrade(db, legalId, checkedGradeOrNone(grade));
  if (legalId === row.legal_id) return row.grade;
  return ownGrade(db, legalId, row.grade ?? taughtGradeOfLegal(db, row.legal_id));
}

/**
 * Changes what line `lineId` says about competence `id`: its name,
 * description, semester, legal competence or grade, each only when sent. Its
 * ticks stay, and no other line changes; given another legal competence, or
 * none with null, it stands at the end of that group. `grade` assigns it to a
 * grade of its own, and null takes that back: it is taught where its legal
 * competence is again.
 */
export function updateCompetence(db, lineId, id, { name, description, semester, legalId, grade } = {}, by = null) {
  const row = heldRow(db, lineId, id);
  const values = {
    name: name === undefined ? row.name : checkedName(name),
    description: description === undefined ? row.description : checkedDescription(description),
    semester: semester === undefined ? row.semester : checkedSemester(semester),
    legalId: legalId === undefined ? row.legal_id : checkedLegalId(db, row.regulation_id, legalId),
  };
  values.grade = gradeAfter(db, row, values.legalId, grade);
  refuseTaken(db, lineId, values.name, id);
  inTransaction(db, () => {
    changeCompetence(db, row, values, by);
    if (values.legalId !== row.legal_id) db.prepare("UPDATE line_competence SET position = (SELECT COUNT(*) FROM line_competence WHERE line_id = ?1) WHERE line_id = ?1 AND competence_id = ?2").run(lineId, id);
    if (values.legalId !== row.legal_id || values.grade !== row.grade) {
      regroup(db, lineId);
      refuseOverLimit(db, lineId);
    }
  });
}

/** Writes `values` into a competence's row of its line, with its author when anything changed. */
function changeCompetence(db, row, values, by) {
  if (row.name === values.name && row.description === values.description && row.semester === values.semester && row.legal_id === values.legalId && row.grade === values.grade) return;
  db.prepare("UPDATE line_competence SET name = ?, description = ?, semester = ?, legal_id = ?, grade = ?, written_at = ?, written_by = ?, written_via = ? WHERE line_id = ? AND competence_id = ?").run(
    values.name,
    values.description,
    values.semester,
    values.legalId,
    values.grade,
    ...stampOf(by),
    row.line_id,
    row.id
  );
}

/**
 * Moves competence `id` of line `lineId` to `position` of a group, counted
 * without it (L2): the group of the legal competence `legalId`, of those of
 * its grade without one with null, or its own when `legalId` is left out. Its
 * ticks stay.
 */
export function moveCompetence(db, lineId, id, { legalId, position } = {}) {
  const row = heldRow(db, lineId, id);
  const target = legalId === undefined ? row.legal_id : checkedLegalId(db, row.regulation_id, legalId);
  const grade = gradeAfter(db, row, target, undefined);
  const group = rowsOf(db, lineId)
    .filter((each) => each.id !== id && each.legal_id === target && (target !== null || each.grade === grade))
    .map((each) => each.id);
  if (!Number.isInteger(position) || position < 0 || position > group.length) throw new InvalidInputError("exam.errors.curriculum.position");
  group.splice(position, 0, id);
  inTransaction(db, () => {
    db.prepare("UPDATE line_competence SET legal_id = ?, grade = ? WHERE line_id = ? AND competence_id = ?").run(target, grade, lineId, id);
    // Only the order within the group has to hold here; `regroup` then counts every position anew.
    writeOrder(db, lineId, group);
    regroup(db, lineId);
    refuseOverLimit(db, lineId);
  });
}

// ------------------------------------------------- writing the legal competences

const legalNameKey = "exam.errors.legalCompetences.name";

function refuseLegalTaken(db, regulationId, name, exceptId = null) {
  if (legalRowsOf(db, regulationId).some((row) => row.id !== exceptId && nameKey(row.name) === nameKey(name))) {
    throw new ConflictError("exam.errors.legalCompetences.nameTaken", { name });
  }
}

/**
 * The fields of a legal competence: the column each is stored in and its
 * check. A semester left out is the first; the grade the regulation names is
 * required; the grade and semester the school teaches it in are null while it
 * is taught where the regulation says.
 */
const legalFields = Object.freeze({
  name: ["name", (value) => checkedName(value, legalNameKey)],
  description: ["description", (value) => checkedText(value, descriptionMax, "exam.errors.legalCompetences.description")],
  subjectMatter: ["subject_matter", (value) => checkedText(value, descriptionMax, "exam.errors.legalCompetences.subjectMatter")],
  source: ["source", (value) => checkedText(value, sourceMax, "exam.errors.legalCompetences.source")],
  grade: ["grade", (value) => checkedGrade(value, "exam.errors.legalCompetences.gradeNeeded")],
  semester: ["semester", (value) => checkedSemester(value === undefined ? 1 : value)],
  taughtGrade: ["taught_grade", (value) => checkedGradeOrNone(value)],
  taughtSemester: ["taught_semester", (value) => checkedSemester(value ?? null)],
});

/** One checked field of a legal competence; left out, it keeps what `row` has. */
function legalValue(field, input, row = null) {
  const [column, check] = legalFields[field];
  return input?.[field] === undefined && row ? row[column] : check(input?.[field]);
}

/**
 * An assignment as stored (subject-curriculum design 2): the grade and the
 * semester the regulation names are no assignment, and without a grade there
 * is no semester.
 */
function assigned(values) {
  const same = values.taughtGrade === values.grade && values.taughtSemester === values.semester;
  return values.taughtGrade === null || same ? { ...values, taughtGrade: null, taughtSemester: null } : values;
}

/** An assignment sent without its semester is to the semester the regulation names. */
const withTaughtSemester = (input, values) => (input?.taughtGrade !== undefined && input?.taughtSemester === undefined ? { ...values, taughtSemester: values.semester } : values);

/** The checked fields of a legal competence, each only when sent; `row` gives what is kept otherwise. */
const legalValues = (input, row = null) => assigned(withTaughtSemester(input, Object.fromEntries(Object.keys(legalFields).map((field) => [field, legalValue(field, input, row)]))));

/** A new legal competence of `regulation` (`{ id, curriculumId }`). Answers its id. */
function insertLegal(db, regulation, position, values, by) {
  return Number(
    db
      .prepare(
        "INSERT INTO legal_competence (curriculum_id, regulation_id, position, name, description, subject_matter, source, grade, semester, taught_grade, taught_semester, written_at, written_by, written_via) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .run(regulation.curriculumId, regulation.id, position, values.name, values.description, values.subjectMatter, values.source, values.grade, values.semester, values.taughtGrade, values.taughtSemester, ...stampOf(by)).lastInsertRowid
  );
}

function changeLegal(db, row, values, by) {
  const columns = Object.entries(legalFields).map(([field, [column]]) => [column, values[field]]);
  if (columns.every(([column, value]) => row[column] === value)) return;
  db.prepare(`UPDATE legal_competence SET ${columns.map(([column]) => `${column} = ?`).join(", ")}, written_at = ?, written_by = ?, written_via = ? WHERE id = ?`).run(...columns.map(([, value]) => value), ...stampOf(by), row.id);
  // A competence assigned to the grade its legal competence is taught in now follows it.
  db.prepare("UPDATE line_competence SET grade = NULL WHERE legal_id = ? AND grade = ?").run(row.id, values.taughtGrade ?? values.grade);
}

/**
 * Adds a legal competence at the end of its grade's, in the first semester
 * unless `semester` says otherwise: `name`, `description` (the regulation's
 * sentence), `subjectMatter`, `source` and `grade`, the grade the regulation
 * names. `taughtGrade` and `taughtSemester` assign it to where the school
 * teaches it. `regulationId` is the regulation it belongs to, needed where
 * the curriculum holds several (`regulationMeant`). Answers its id.
 */
export function addLegalCompetence(db, curriculumId, { regulationId = null, ...input } = {}, by = null) {
  curriculumExists(db, curriculumId);
  const regulation = { id: regulationMeant(db, curriculumId, regulationId).id, curriculumId };
  const values = legalValues(input);
  return inTransaction(db, () => {
    refuseLegalTaken(db, regulation.id, values.name);
    const id = insertLegal(db, regulation, legalRowsOf(db, regulation.id).length, values, by);
    regroupLegal(db, regulation.id);
    // The competences without a legal competence stand last from the first legal competence on.
    regroupAll(db, regulation.id);
    refuseLimits(db, regulation.id);
    return id;
  });
}

/**
 * Changes a legal competence's name, texts, grade or semester, each only when
 * sent, and where the school teaches it: `taughtGrade` with `taughtSemester`
 * assigns it, `taughtGrade` null takes the assignment back. Its competences
 * stay, and those without a grade of their own are taught where it is. In
 * another grade of the regulation it stands at the end of that grade.
 */
export function updateLegalCompetence(db, id, input = {}, by = null) {
  const row = legalRow(db, id);
  const values = legalValues(input, row);
  refuseLegalTaken(db, row.regulation_id, values.name, id);
  inTransaction(db, () => {
    changeLegal(db, row, values, by);
    if (values.grade !== row.grade) db.prepare("UPDATE legal_competence SET position = (SELECT COUNT(*) FROM legal_competence WHERE regulation_id = ?) WHERE id = ?").run(row.regulation_id, id);
    regroupLegal(db, row.regulation_id);
    regroupAll(db, row.regulation_id);
    refuseLimits(db, row.regulation_id);
  });
}

/** Moves a legal competence to `position` among those of its grade, counted without it; its competences move with it. */
export function moveLegalCompetence(db, id, { position } = {}) {
  const row = legalRow(db, id);
  const ids = legalRowsOf(db, row.regulation_id).filter((each) => each.grade === row.grade && each.id !== id).map((each) => each.id);
  if (!Number.isInteger(position) || position < 0 || position > ids.length) throw new InvalidInputError("exam.errors.curriculum.position");
  ids.splice(position, 0, id);
  inTransaction(db, () => {
    // Only the order within the grade has to hold here; `regroupLegal` then counts every position anew.
    writeLegalOrder(db, ids);
    regroupLegal(db, row.regulation_id);
    regroupAll(db, row.regulation_id);
  });
}

/**
 * Removes a legal competence (L4). No competence and no tick goes with it:
 * its competences stay, in every line, without a legal competence. Answers
 * `{ removed, name, competences: [{ id, name, lineId }] }`, the competences
 * that lost it, each once for each line that holds it.
 */
export function removeLegalCompetence(db, id) {
  const row = legalRow(db, id);
  return inTransaction(db, () => {
    const competences = db.prepare("SELECT competence_id AS id, name, line_id AS lineId FROM line_competence WHERE legal_id = ? ORDER BY line_id, position, competence_id").all(id).map((each) => ({ ...each }));
    // Its competences keep the grade they were taught in as their own (066).
    db.prepare("DELETE FROM legal_competence WHERE id = ?").run(id);
    regroupLegal(db, row.regulation_id);
    regroupAll(db, row.regulation_id);
    return { removed: id, name: row.name, competences };
  });
}

/**
 * What Undo needs to bring legal competence `id` back (`undo.js`, L4): read
 * before the removal, `restore()` puts it at its place under its id and links
 * again, in every line, each of its competences that is still held there and
 * has no legal competence, each with the grade of its own it had. Inside the caller's
 * transaction. Answers false when it can no longer come back: its regulation
 * is gone, its name taken or its grade full.
 */
export function keptLegalCompetence(db, id) {
  const row = { ...legalRow(db, id) };
  const competences = db.prepare("SELECT line_id AS lineId, competence_id AS id, grade FROM line_competence WHERE legal_id = ?").all(id).map((each) => ({ ...each }));
  return () => {
    if (!db.prepare("SELECT 1 FROM curriculum_regulation WHERE id = ?").get(row.regulation_id)) return false;
    const others = legalRowsOf(db, row.regulation_id);
    if (others.filter((each) => each.grade === row.grade).length >= legalCompetenceLimit) return false;
    if (db.prepare("SELECT 1 FROM legal_competence WHERE id = ?").get(id) || others.some((each) => nameKey(each.name) === nameKey(row.name))) return false;
    const columns = Object.keys(row);
    db.prepare(`INSERT INTO legal_competence (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...Object.values(row));
    const ids = others.map((each) => each.id);
    ids.splice(Math.min(row.position, ids.length), 0, id);
    writeLegalOrder(db, ids);
    regroupLegal(db, row.regulation_id);
    const link = db.prepare("UPDATE line_competence SET legal_id = ?, grade = ? WHERE line_id = ? AND competence_id = ? AND legal_id IS NULL");
    for (const competence of competences) link.run(id, competence.grade, competence.lineId, competence.id);
    regroupAll(db, row.regulation_id);
    return true;
  };
}

/**
 * Writes the legal competences of one regulation of a curriculum as a whole,
 * in the order sent (`set_legal_competences`, L8) - that of `regulationId`,
 * needed where the curriculum holds several (`regulationMeant`) -: an entry with an `id` changes that one and
 * keeps its competences, one without adds one, and one not sent is removed,
 * which leaves its competences and their ticks in place. All or nothing:
 * every refused part is a problem at its field. Answers `{ removed:
 * [{ removed, name, competences }] }`.
 */
export function setLegalCompetences(db, curriculumId, entries, by = null, { regulationId = null } = {}) {
  curriculumExists(db, curriculumId);
  const regulation = { id: regulationMeant(db, curriculumId, regulationId).id, curriculumId };
  const known = new Map(legalRowsOf(db, regulation.id).map((row) => [row.id, row]));
  const problems = [];
  if (!Array.isArray(entries)) problems.push(problemAt("legalCompetences", "exam.errors.legalCompetences.list"));
  const names = new Set();
  const ids = new Set();
  const checked = (Array.isArray(entries) ? entries : []).map((entry, index) => {
    const attempt = attemptAt(problems, `legalCompetences[${index}]`);
    const id = entry?.id ?? null;
    attempt("id", () => {
      if (id === null) return;
      if (!known.has(id)) throw new InvalidInputError("exam.errors.legalCompetences.foreign", { id: String(id) });
      if (ids.has(id)) throw new InvalidInputError("exam.errors.legalCompetences.twice", { id });
      ids.add(id);
    });
    const row = known.get(id) ?? null;
    // An id that is refused says enough: its entry is not asked for a grade as a new one is.
    const foreign = id !== null && row === null;
    const one = (field) => attempt(field, () => legalValue(field, entry, row));
    const name = attempt("name", () => {
      const text = checkedName(entry?.name, legalNameKey);
      if (names.has(nameKey(text))) throw new ConflictError("exam.errors.legalCompetences.nameTaken", { name: text });
      names.add(nameKey(text));
      return text;
    });
    // A text, grade or semester left out keeps what a known legal competence has; a new one needs its grade and starts in the first semester.
    const values = { name, description: one("description"), subjectMatter: one("subjectMatter"), source: one("source"), grade: foreign && entry?.grade === undefined ? null : one("grade"), semester: one("semester"), taughtGrade: one("taughtGrade"), taughtSemester: one("taughtSemester") };
    return { id, ...assigned(withTaughtSemester(entry, values)) };
  });
  // At most 24 in each grade the regulation names, counted before anything is written.
  const perGrade = new Map();
  checked.forEach((entry, index) => {
    if (entry.grade === null) return;
    perGrade.set(entry.grade, (perGrade.get(entry.grade) ?? 0) + 1);
    if (perGrade.get(entry.grade) === legalCompetenceLimit + 1) problems.push(problemAt(`legalCompetences[${index}].grade`, "exam.errors.legalCompetences.limit", { max: legalCompetenceLimit, grade: entry.grade }));
  });
  refuseProblems(problems);
  return inTransaction(db, () => {
    const removed = [...known.keys()].filter((id) => !ids.has(id)).map((id) => removeLegalCompetence(db, id));
    // Two may swap their names: out of the way first, since the names are unique at every step.
    const aside = db.prepare("UPDATE legal_competence SET name = ? WHERE id = ?");
    for (const { id, name } of checked) if (id !== null && known.get(id).name !== name) aside.run(`\u0001${id}`, id);
    const order = checked.map(({ id, ...values }) => {
      if (id === null) return insertLegal(db, regulation, known.size, values, by);
      changeLegal(db, known.get(id), values, by);
      return id;
    });
    writeLegalOrder(db, order);
    regroupLegal(db, regulation.id);
    regroupAll(db, regulation.id);
    refuseLimits(db, regulation.id);
    return { removed };
  });
}

/** Runs a check of one field of one entry of a list written as a whole; a refusal becomes a problem at that field and answers null. */
const attemptAt = (problems, at) => (field, fn) => {
  try {
    return fn();
  } catch (error) {
    if (!(error instanceof InvalidInputError || error instanceof ConflictError)) throw error;
    problems.push(problemAt(`${at}.${field}`, error.key, error.params));
    return null;
  }
};

// ------------------------------------------------------ the ticks of one competence

/**
 * How many ticks go with competence `id` once line `lineId` holds it no
 * more: `{ pageTicks, columnTicks }`. `pageTicks` are those of pages and
 * online tests in that line. `columnTicks` are those of gradebook columns,
 * tests and results, which go only when no other line of the curriculum
 * holds the competence (`curriculum-lines`, "A line holds the competences").
 */
function ticksWith(db, lineId, id) {
  const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE line_id = ? AND competence_id = ?`).get(lineId, id).n;
  const held = db.prepare("SELECT 1 FROM line_competence WHERE competence_id = ? AND line_id <> ?").get(id, lineId) !== undefined;
  return { pageTicks: count("competence_page") + count("competence_setup"), columnTicks: held ? 0 : columnTickCount(db, id) };
}

/** How many ticks go with each competence of line `lineId` when it is removed from it, by id. */
export function tickCounts(db, curriculumId, lineId) {
  return Object.fromEntries(
    competencesOf(db, curriculumId, lineId).map(({ id }) => {
      const { pageTicks, columnTicks } = ticksWith(db, lineId, id);
      return [id, pageTicks + columnTicks];
    })
  );
}

/**
 * Removes competence `id` from line `lineId`, with its links and its ticks
 * on pages and online tests in that line (the cascades of 068). When no
 * other line holds it, it is gone as a competence, and the ticks of gradebook
 * columns and results that name it go with it. Answers `{ removed, name,
 * ticks, pageTicks, columnTicks }`: how many ticks went, in all and apart.
 */
export function removeCompetence(db, lineId, id) {
  const row = heldRow(db, lineId, id);
  return inTransaction(db, () => {
    const { pageTicks, columnTicks } = ticksWith(db, lineId, id);
    db.prepare("DELETE FROM line_competence WHERE line_id = ? AND competence_id = ?").run(lineId, id);
    regroup(db, lineId);
    return { removed: id, name: row.name, ticks: pageTicks + columnTicks, pageTicks, columnTicks };
  });
}

/**
 * Writes the competences of line `lineId` as a whole, in the order sent
 * (`set_competences`, D8): an entry with an `id` changes that competence of
 * the line and keeps its ticks, one without adds a competence, and one of the
 * line that is not sent is removed from it with its links and ticks. An
 * entry's `legalId` names its legal competence (L8): left out, a known
 * competence keeps its own and a new one has none; null takes it away. The
 * competences then stand in the order sent within each legal competence. All
 * or nothing: every refused part is a problem at its field. Answers
 * `{ removed: [{ removed, name, ticks, pageTicks, columnTicks }] }`.
 */
export function setCompetences(db, lineId, entries, by = null) {
  const line = lineOf(db, lineId);
  const known = new Map(rowsOf(db, lineId).map((row) => [row.id, row]));
  const problems = [];
  if (!Array.isArray(entries)) problems.push(problemAt("competences", "exam.errors.competences.list"));
  const names = new Set();
  const ids = new Set();
  const checked = (Array.isArray(entries) ? entries : []).map((entry, index) => {
    const attempt = attemptAt(problems, `competences[${index}]`);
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
    let legalKnown = true;
    const legalId = attempt("legalId", () => {
      legalKnown = false;
      const checkedId = entry?.legalId === undefined ? (known.get(id)?.legal_id ?? null) : checkedLegalId(db, line.regulation_id, entry.legalId);
      legalKnown = true;
      return checkedId;
    });
    return {
      id,
      name,
      // A description or semester left out keeps what a known competence has; a new one starts in the first semester.
      description: attempt("description", () => (entry?.description === undefined && known.has(id) ? known.get(id).description : checkedDescription(entry?.description))),
      semester: attempt("semester", () => checkedSemester(entry?.semester === undefined ? (known.has(id) ? known.get(id).semester : 1) : entry.semester)),
      legalId,
      // A grade left out keeps what a known competence has; null takes it back; without a legal competence it is required.
      grade: !legalKnown || (id !== null && !known.has(id) && entry?.grade === undefined) ? null : attempt("grade", () => (known.has(id) ? gradeAfter(db, known.get(id), legalId, entry?.grade) : ownGrade(db, legalId, checkedGradeOrNone(entry?.grade)))),
    };
  });
  // At most 24 in each grade they are taught in, counted before anything is written.
  const perGrade = new Map();
  checked.forEach((entry, index) => {
    const grade = entry.grade ?? taughtGradeOfLegal(db, entry.legalId);
    if (grade === null) return;
    perGrade.set(grade, (perGrade.get(grade) ?? 0) + 1);
    if (perGrade.get(grade) === competenceLimit + 1) problems.push(problemAt(`competences[${index}]`, "exam.errors.competences.limit", { max: competenceLimit, grade }));
  });
  refuseProblems(problems);
  return inTransaction(db, () => {
    const removed = [...known.keys()].filter((id) => !ids.has(id)).map((id) => removeCompetence(db, lineId, id));
    // Two competences may swap their names: out of the way first, since the names are unique at every step.
    const aside = db.prepare("UPDATE line_competence SET name = ? WHERE line_id = ? AND competence_id = ?");
    for (const { id, name } of checked) if (id !== null && known.get(id).name !== name) aside.run(`\u0001${id}`, lineId, id);
    const order = checked.map(({ id, ...values }) => {
      if (id === null) return insertCompetence(db, line, { ...values, position: known.size }, by);
      changeCompetence(db, known.get(id), values, by);
      return id;
    });
    writeOrder(db, lineId, order);
    regroup(db, lineId);
    refuseOverLimit(db, lineId);
    return { removed };
  });
}

function refuseProblems(problems) {
  if (problems.length === 0) return;
  const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.curriculum.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
  error.problems = problems;
  throw error;
}

// ------------------------------------------------------- what a block covers

/**
 * What each block covers in line `lineId` (`curriculum-lines`, "A block
 * covers competences in a line"): a map from a block's id to the ids of its
 * competences, in the line's order. That is what the block carries there, and
 * nothing else: a tick on a page adds nothing. Empty without a line.
 */
export function coversOf(db, lineId) {
  const covers = new Map();
  if (lineId === null || lineId === undefined || !hasCompetences(db)) return covers;
  const rows = db
    .prepare(
      `SELECT c.block_id, c.competence_id FROM line_block_competence c
       JOIN line_competence h ON h.line_id = c.line_id AND h.competence_id = c.competence_id LEFT JOIN legal_competence l ON l.id = h.legal_id
       WHERE c.line_id = ? ORDER BY l.id IS NULL, l.grade, l.position, l.id, h.position, h.competence_id`
    )
    .all(lineId);
  for (const row of rows) covers.set(row.block_id, [...(covers.get(row.block_id) ?? []), row.competence_id]);
  return covers;
}

/**
 * The blocks that carry each competence in line `lineId`, by the
 * competence's id, as lists of block ids in the curriculum's order: a block
 * carries what it covers in the line, as long as the line uses the block
 * (`subject-blocks`, design 5). A link to a block the line leaves out or does
 * not take stays stored and counts for nothing here; `missingOf` names it.
 */
export function carriersOf(db, curriculumId, lineId) {
  const carriers = new Map();
  if (lineId === null || lineId === undefined || !hasCompetences(db)) return carriers;
  const places = placesOf(db, curriculumId, lineId);
  const rows = db
    .prepare("SELECT c.competence_id, c.block_id FROM line_block_competence c JOIN curriculum_block b ON b.id = c.block_id WHERE c.line_id = ? AND b.curriculum_id = ? ORDER BY b.grade, b.semester, b.position, b.id")
    .all(lineId, curriculumId);
  for (const row of rows) if (places.get(row.block_id)?.used) carriers.set(row.competence_id, [...(carriers.get(row.competence_id) ?? []), row.block_id]);
  return carriers;
}

/**
 * The competences missing in line `lineId` (`subject-blocks`, "A competence
 * that no used block covers is told as missing", design 6): those the line
 * holds that a block covers there and that no block the line uses covers.
 * `[{ id, label, name, taughtGrade, legalId, blocks: [{ id, title, reason }]
 * }]` in the line's order, `blocks` the ones that cover it and are not used,
 * each with `reason`: `left` for a block of the school's standard the line
 * leaves out, `notTaken` for an offered block it does not take. A competence
 * no block covers at all is not among them. Derived, nothing is stored.
 */
export function missingOf(db, curriculumId, lineId) {
  if (lineId === null || lineId === undefined || !hasCompetences(db)) return [];
  const places = placesOf(db, curriculumId, lineId);
  const unused = new Map();
  const carried = new Set();
  const rows = db
    .prepare("SELECT c.competence_id, c.block_id FROM line_block_competence c JOIN curriculum_block b ON b.id = c.block_id WHERE c.line_id = ? AND b.curriculum_id = ? ORDER BY b.grade, b.semester, b.position, b.id")
    .all(lineId, curriculumId);
  for (const row of rows) {
    const place = places.get(row.block_id);
    if (!place) continue;
    if (place.used) carried.add(row.competence_id);
    else unused.set(row.competence_id, [...(unused.get(row.competence_id) ?? []), { id: place.id, title: place.title, reason: place.offered ? "notTaken" : "left" }]);
  }
  return competencesOf(db, curriculumId, lineId)
    .filter((competence) => unused.has(competence.id) && !carried.has(competence.id))
    .map(({ id, label, name, taughtGrade, legalId }) => ({ id, label, name, taughtGrade, legalId, blocks: unused.get(id) }));
}

/**
 * What can be ticked on each page and online test of curriculum
 * `curriculumId` in line `lineId`: the competences the blocks that hold it
 * cover there. `{ pages, setups }`, maps from a page's path and from an
 * online test's setup to the ids; an item no block of which covers anything
 * is absent.
 */
export function coverableOf(db, curriculumId, lineId) {
  const found = { pages: new Map(), setups: new Map() };
  if (lineId === null || lineId === undefined || !hasCompetences(db)) return found;
  const rows = db
    .prepare(
      `SELECT DISTINCT i.kind, i.path, i.setup_id, c.competence_id FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id
       JOIN line_block_competence c ON c.block_id = b.id AND c.line_id = ?
       WHERE b.curriculum_id = ? AND ((i.kind = 'page' AND i.path IS NOT NULL) OR (i.path IS NULL AND i.setup_id IS NOT NULL)) ORDER BY c.competence_id`
    )
    .all(lineId, curriculumId);
  for (const row of rows) {
    const [map, key] = row.kind === "page" ? [found.pages, row.path] : [found.setups, row.setup_id];
    map.set(key, [...(map.get(key) ?? []), row.competence_id]);
  }
  return found;
}

/** The blocks of a curriculum that hold page `path` or the online test `setupId`, `[{ id, title }]` in the curriculum's order. */
function holdersOf(db, curriculumId, { path: corpusPath = null, setupId = null }) {
  const [where, value] = setupId !== null && setupId !== undefined ? ["i.path IS NULL AND i.setup_id = ?", setupId] : ["i.kind = 'page' AND i.path = ?", corpusPath];
  return db
    .prepare(`SELECT DISTINCT b.id, b.title, b.grade, b.semester, b.position FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND ${where} ORDER BY b.grade, b.semester, b.position, b.id`)
    .all(curriculumId, value)
    .map(({ id, title }) => ({ id, title }));
}

/** Whether one of `blocks` covers competence `competenceId` in line `lineId`. */
function coveredBy(db, lineId, blocks, competenceId) {
  const covers = db.prepare("SELECT 1 FROM line_block_competence WHERE line_id = ? AND block_id = ? AND competence_id = ?");
  return blocks.some((block) => covers.get(lineId, block.id, competenceId) !== undefined);
}

/**
 * Takes the link from block `blockId` to competence `competenceId` away in
 * `line`, and with it the ticks of that competence on the block's pages and
 * online tests in the line, but for a page or test another block holds that
 * still covers it. Answers how many ticks went.
 */
function dropLink(db, line, blockId, competenceId) {
  db.prepare("DELETE FROM line_block_competence WHERE line_id = ? AND block_id = ? AND competence_id = ?").run(line.id, blockId, competenceId);
  let gone = 0;
  const pages = db.prepare("SELECT DISTINCT i.path FROM curriculum_item i JOIN competence_page t ON t.path = i.path AND t.line_id = ? AND t.competence_id = ? WHERE i.block_id = ? AND i.kind = 'page'").all(line.id, competenceId, blockId);
  for (const { path: corpusPath } of pages) {
    if (coveredBy(db, line.id, holdersOf(db, line.curriculum_id, { path: corpusPath }), competenceId)) continue;
    gone += Number(db.prepare("DELETE FROM competence_page WHERE line_id = ? AND competence_id = ? AND path = ?").run(line.id, competenceId, corpusPath).changes);
  }
  const tests = db.prepare("SELECT DISTINCT i.setup_id FROM curriculum_item i JOIN competence_setup t ON t.setup_id = i.setup_id AND t.line_id = ? AND t.competence_id = ? WHERE i.block_id = ? AND i.path IS NULL").all(line.id, competenceId, blockId);
  for (const { setup_id: setupId } of tests) {
    if (coveredBy(db, line.id, holdersOf(db, line.curriculum_id, { setupId }), competenceId)) continue;
    gone += Number(db.prepare("DELETE FROM competence_setup WHERE line_id = ? AND competence_id = ? AND setup_id = ?").run(line.id, competenceId, setupId).changes);
  }
  return gone;
}

/** A block of the line's curriculum by its id; one of another curriculum is none here. */
function blockOf(db, line, blockId) {
  const block = Number.isInteger(blockId) ? db.prepare("SELECT id, title FROM curriculum_block WHERE id = ? AND curriculum_id = ?").get(blockId, line.curriculum_id) : null;
  if (!block) throw new NotFoundError("exam.errors.curriculum.noBlock");
  return block;
}

/**
 * Replaces what block `blockId` covers in line `lineId` by the competences
 * `ids` of that line (`set_block_competences`). A block of another
 * curriculum and a competence the line does not hold are refused. A link
 * that goes takes the ticks of its competence on the block's pages and
 * online tests with it (`dropLink`). Answers `{ blockId, competences, ticks }`:
 * what the block covers then, in the line's order, and how many ticks went.
 */
export function setBlockCompetences(db, lineId, blockId, ids) {
  const line = lineOf(db, lineId);
  const block = blockOf(db, line, blockId);
  if (!Array.isArray(ids)) throw new InvalidInputError("exam.errors.competences.ids");
  const known = new Set(rowsOf(db, lineId).map((row) => row.id));
  const foreign = ids.find((id) => !known.has(id));
  if (foreign !== undefined) throw new InvalidInputError("exam.errors.competences.foreign", { id: String(foreign) });
  const wanted = new Set(ids);
  return inTransaction(db, () => {
    const had = coversOf(db, lineId).get(block.id) ?? [];
    let ticks = 0;
    for (const id of had) if (!wanted.has(id)) ticks += dropLink(db, line, block.id, id);
    const insert = db.prepare("INSERT OR IGNORE INTO line_block_competence (line_id, block_id, competence_id) VALUES (?, ?, ?)");
    for (const id of wanted) insert.run(lineId, block.id, id);
    return { blockId: block.id, competences: coversOf(db, lineId).get(block.id) ?? [], ticks };
  });
}

/** Lets block `blockId` cover competence `competenceId` in line `lineId`, or with `covered` false no more; answers as `setBlockCompetences`. */
export function setCover(db, lineId, blockId, competenceId, covered) {
  if (typeof covered !== "boolean") throw new InvalidInputError("exam.errors.competences.ticked");
  const had = coversOf(db, lineId).get(blockId) ?? [];
  if (covered && !Number.isInteger(competenceId)) throw new InvalidInputError("exam.errors.competences.foreign", { id: String(competenceId ?? "") });
  return setBlockCompetences(db, lineId, blockId, covered ? [...new Set([...had, competenceId])] : had.filter((id) => id !== competenceId));
}

// ------------------------------------------------------------ ticks of a line

/** Whether `corpusPath` is a page item of the curriculum. */
const isPageItem = (db, curriculumId, corpusPath) =>
  typeof corpusPath === "string" &&
  db
    .prepare("SELECT 1 FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND i.kind = 'page' AND i.path = ?")
    .get(curriculumId, corpusPath) !== undefined;

/** Whether `setupId` is an online test of the curriculum. */
const isOnlineTest = (db, curriculumId, setupId) =>
  Number.isInteger(setupId) && db.prepare("SELECT 1 FROM planned_setup WHERE id = ? AND curriculum_id = ? AND kind = 'onlinetest'").get(setupId, curriculumId) !== undefined;

const tickPage = (db, line, corpusPath, id) => db.prepare("INSERT OR IGNORE INTO competence_page (line_id, competence_id, curriculum_id, path) VALUES (?, ?, ?, ?)").run(line.id, id, line.curriculum_id, corpusPath);
const tickSetup = (db, line, setupId, id) => db.prepare("INSERT OR IGNORE INTO competence_setup (line_id, competence_id, setup_id) VALUES (?, ?, ?)").run(line.id, id, setupId);

/** The refusal of a tick none of the item's blocks covers, naming those blocks: in `params.blocks` by title and as the list `blocks`. */
function notCovered(blocks, competence, item) {
  const error = new InvalidInputError("exam.errors.competences.notCovered", { competence: competence.name, item: String(item ?? ""), blocks: blocks.map((block) => block.title).join(", ") });
  error.blocks = blocks;
  return error;
}

/**
 * Ticks or unticks one competence of line `lineId` on a page of the
 * curriculum, named by its `path`, or on an online test itself, by its
 * `setupId`. Refused for anything else - a text, a divider, a page that is no
 * item -, for a competence the line does not hold, and for a tick no block
 * that holds the page or the test covers in the line: that refusal names the
 * blocks (`competences`, "Competences are assigned to the pages of a
 * curriculum"). A tick can always be taken away.
 */
export function setTick(db, lineId, { path: corpusPath, setupId, competenceId, ticked } = {}) {
  const line = lineOf(db, lineId);
  if (typeof ticked !== "boolean") throw new InvalidInputError("exam.errors.competences.ticked");
  const competence = Number.isInteger(competenceId) ? rowsOf(db, lineId).find((row) => row.id === competenceId) : null;
  if (!competence) throw new InvalidInputError("exam.errors.competences.foreign", { id: String(competenceId ?? "") });
  const onTest = setupId !== undefined && setupId !== null;
  if (onTest ? !isOnlineTest(db, line.curriculum_id, setupId) : !isPageItem(db, line.curriculum_id, corpusPath)) throw new InvalidInputError("exam.errors.competences.noItem");
  if (ticked) {
    const blocks = holdersOf(db, line.curriculum_id, onTest ? { setupId } : { path: corpusPath });
    if (!coveredBy(db, lineId, blocks, competenceId)) throw notCovered(blocks, competence, onTest ? db.prepare("SELECT title FROM planned_setup WHERE id = ?").get(setupId)?.title : corpusPath);
  }
  if (onTest) {
    if (ticked) tickSetup(db, line, setupId, competenceId);
    else db.prepare("DELETE FROM competence_setup WHERE line_id = ? AND competence_id = ? AND setup_id = ?").run(lineId, competenceId, setupId);
  } else if (ticked) tickPage(db, line, corpusPath, competenceId);
  else db.prepare("DELETE FROM competence_page WHERE line_id = ? AND competence_id = ? AND path = ?").run(lineId, competenceId, corpusPath);
}

/**
 * Replaces, in line `lineId`, the ticks of the pages and the own ticks of
 * the online tests `entries` names - `[{ path | title, competences: [id] }]` -,
 * all or nothing (`set_competence_ticks`, D8). What is not named stays as it
 * is. A competence none of the page's or the test's blocks covers in the line
 * is a problem that names the blocks.
 */
export function setTicks(db, lineId, entries) {
  const line = lineOf(db, lineId);
  const curriculumId = line.curriculum_id;
  const known = new Map(rowsOf(db, lineId).map((row) => [row.id, row]));
  const problems = [];
  if (!Array.isArray(entries) || entries.length === 0) problems.push(problemAt("ticks", "exam.errors.competences.ticks"));
  const seen = new Set();
  const test = db.prepare("SELECT id FROM planned_setup WHERE curriculum_id = ? AND kind = 'onlinetest' AND title = ?");
  const checked = (Array.isArray(entries) ? entries : []).map((entry, index) => {
    const at = (field, key, params, answer = null) => problems.push(problemAt(`ticks[${index}].${field}`, key, params, answer));
    const byTitle = entry?.title !== undefined && entry?.title !== null;
    const field = byTitle ? "title" : "path";
    const setupId = byTitle ? test.get(curriculumId, String(entry.title).trim())?.id ?? null : null;
    let named = true;
    if (byTitle && entry.path !== undefined && entry.path !== null) at("title", "exam.errors.competences.pathOrTitle");
    else if (byTitle ? setupId === null : !isPageItem(db, curriculumId, entry?.path)) {
      named = false;
      at(field, "exam.errors.competences.noItemNamed", { item: String(entry?.[field] ?? "") });
    }
    const key = byTitle ? `test ${setupId}` : `page ${entry?.path}`;
    if (seen.has(key)) at(field, "exam.errors.competences.itemTwice", { item: String(entry?.[field] ?? "") });
    seen.add(key);
    const ids = Array.isArray(entry?.competences) ? entry.competences : null;
    if (ids === null) at("competences", "exam.errors.competences.ids");
    const blocks = named ? holdersOf(db, curriculumId, byTitle ? { setupId } : { path: entry?.path }) : [];
    for (const id of ids ?? []) {
      if (!known.has(id)) at("competences", "exam.errors.competences.foreign", { id: String(id) });
      else if (named && !coveredBy(db, lineId, blocks, id)) {
        const refused = notCovered(blocks, known.get(id), entry?.[field]);
        at("competences", refused.key, refused.params, { competenceId: id, blocks });
      }
    }
    return { path: byTitle ? null : entry?.path, setupId, ids: ids ?? [] };
  });
  refuseProblems(problems);
  inTransaction(db, () => {
    for (const { path: corpusPath, setupId, ids } of checked) {
      if (setupId === null) db.prepare("DELETE FROM competence_page WHERE line_id = ? AND path = ?").run(lineId, corpusPath);
      else db.prepare("DELETE FROM competence_setup WHERE line_id = ? AND setup_id = ?").run(lineId, setupId);
      for (const id of ids) {
        if (setupId === null) tickPage(db, line, corpusPath, id);
        else tickSetup(db, line, setupId, id);
      }
    }
  });
}

/** An item names the page `to` instead of `from`: in every line it takes over the ticks when `to` has none of its own there. Inside the caller's transaction. */
export function copyTicks(db, curriculumId, from, to) {
  if (!hasCompetences(db) || from === to) return;
  db.prepare(
    `INSERT INTO competence_page (line_id, competence_id, curriculum_id, path)
     SELECT p.line_id, p.competence_id, p.curriculum_id, ?1 FROM competence_page p
     WHERE p.curriculum_id = ?2 AND p.path = ?3 AND NOT EXISTS (SELECT 1 FROM competence_page q WHERE q.line_id = p.line_id AND q.path = ?1)`
  ).run(to, curriculumId, from);
}

/** The ticks of a curriculum's pages in every line as rows, for Undo of a change that copied some. */
export function pageTickRows(db, curriculumId) {
  if (!hasCompetences(db)) return [];
  return db.prepare("SELECT line_id, competence_id, path FROM competence_page WHERE curriculum_id = ? ORDER BY line_id, path, competence_id").all(curriculumId).map((row) => ({ ...row }));
}

// --------------------------------------------------- what a column assesses

/**
 * The checked ids of competences of the line the course's class follows, for
 * a column's or a result's own ticks, each once. Refused with the field
 * `competences` for anything else.
 */
export function checkedCompetences(db, course, value) {
  const refused = (key, params) => {
    const error = new InvalidInputError(key, params);
    error.field = "competences";
    return error;
  };
  if (!Array.isArray(value)) throw refused("exam.errors.competences.ids");
  const known = new Set(competencesOfCourse(db, course).map((competence) => competence.id));
  const foreign = value.find((id) => !known.has(id));
  if (foreign !== undefined) throw refused("exam.errors.competences.foreign", { id: String(foreign) });
  return [...new Set(value)];
}

/**
 * Replaces the own ticks `table` holds of `key` with `ids`, as far as they
 * are of the line the course's class follows: a tick for a competence that
 * line does not hold - of a line the class followed before, or of a
 * curriculum the course used before - stays stored and silent (D4,
 * `curriculum-lines`). Inside the caller's transaction.
 */
function replaceTicks(db, course, table, column, key, ids) {
  const lineId = lineIdOfCourse(db, course);
  db.prepare(`DELETE FROM ${table} WHERE ${column} = ? AND competence_id IN (SELECT competence_id FROM line_competence WHERE line_id = ?)`).run(key, lineId);
  const insert = db.prepare(`INSERT OR IGNORE INTO ${table} (${column}, competence_id) VALUES (?, ?)`);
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
 * result that follows its column is absent. One whose own are all competences
 * the line of the course's class does not hold follows its column as well; an
 * own empty list assesses nothing.
 */
export function resultTicks(db, course) {
  const found = new Map();
  if (!hasCompetences(db)) return found;
  const rows = db
    .prepare(
      `SELECT m.id, r.competence_id, h.competence_id AS held FROM manual_entry m JOIN assessment a ON a.id = m.assessment_id
       LEFT JOIN result_competence r ON r.result_id = m.id LEFT JOIN line_competence h ON h.competence_id = r.competence_id AND h.line_id = ?
       WHERE a.course_id = ? AND m.own_competences = 1 ORDER BY m.id, h.position, r.competence_id`
    )
    .all(lineIdOfCourse(db, course), course.id);
  const foreign = new Set();
  for (const row of rows) {
    if (!found.has(row.id)) found.set(row.id, []);
    if (row.competence_id === null) continue;
    if (row.held !== null) found.get(row.id).push(row.competence_id);
    else foreign.add(row.id);
  }
  for (const id of foreign) if (found.get(id).length === 0) found.delete(id);
  return found;
}

/**
 * What every column of the course assesses (D4), by the column's key - an
 * `assessment` id or `test-<id>`, as text -: `{ inherited, own }`, ids of the
 * competences of the line the course's class follows, in its order.
 * Inherited are those of the planned item the column was created from, of its
 * handouts, and of the presentations and technology sheets an online test
 * assembled by hand draws its questions from, all by that line's ticks. An
 * exam assesses only what is ticked on it; a project's `+`/`−` column
 * assesses nothing and is absent. A tick for a competence the line does not
 * hold is stored and not answered.
 */
export function assessedBy(db, course, competences = competencesOfCourse(db, course)) {
  const columns = new Map();
  if (competences.length === 0) return columns;
  const { pages, setups } = ticksOf(db, course.curriculumId, lineIdOfCourse(db, course), competences);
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
    if (row.setup_id === null) {
      inherit(key, pages.get(row.path));
      // The online test of a presentation assesses that slide's competences, not those of every page its questions touch (slide-tests D4).
      if (row.kind === "onlinetest") planned.add(key);
    } else if (setups.has(row.setup_id) || isOnlineTest(db, course.curriculumId, row.setup_id)) {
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
 * The competences `course` (`getCourse`) owes (`curriculum-grades`, "A course
 * works on the grade of its class", curriculum-lines design 5), as a set of
 * ids, read from the line its class follows or its class's own copy:
 *
 * - those the line teaches in the course's grade, but for those that only
 *   blocks cover that its class is taught in another grade;
 * - those covered by a block its class is taught in the grade and the school
 *   places in another.
 *
 * A competence that only blocks cover that the class does not use is not
 * owed (`subject-blocks`, "A class is taught only the blocks it uses"): it is
 * told as missing on the board and the curriculum's first page (`missingOf`).
 *
 * A course without a grade owes every competence of its class's line, and a
 * course whose class follows no line owes nothing. `competences` are that
 * line's. Derived, nothing is stored.
 */
export function owed(db, course, competences = competencesOfCourse(db, course), scope = courseScope(db, course)) {
  if (scope.whole) return new Set(competences.map((competence) => competence.id));
  const ids = new Set(competences.filter((competence) => competence.taughtGrade === scope.grade).map((competence) => competence.id));
  if (competences.length === 0) return ids;
  const lineId = lineIdOfCourse(db, course);
  if (scope.unused.size > 0) for (const { id } of missingOf(db, course.curriculumId, lineId)) ids.delete(id);
  if (scope.movedIn.size === 0 && scope.movedOut.size === 0) return ids;
  if (scope.movedOut.size > 0) {
    const carriers = carriersOf(db, course.curriculumId, lineId);
    for (const id of [...ids]) {
      const blocks = carriers.get(id) ?? [];
      if (blocks.some((block) => scope.movedOut.has(block)) && !blocks.some((block) => scope.blockIds.has(block))) ids.delete(id);
    }
  }
  const covers = coversOf(db, lineId);
  for (const blockId of scope.movedIn) for (const id of covers.get(blockId) ?? []) ids.add(id);
  return ids;
}

/**
 * The competences covered earlier in `course` (course-done-earlier D6), as a
 * set of ids: those a page or online test done earlier in the course carries
 * - an online test its own and its derived ones -, and that no planned graded
 * work, online test or test slide the course is shown (`courseScope`) carries
 * that is not done earlier. Derived from the marks and the ticks of the line
 * the course's class follows; nothing is stored.
 *
 * What the course does not do on purpose (`course-not-done`, design 5)
 * covers nothing: it is not done earlier. And it stands in nobody's way: the
 * course will not assess through it, so graded work or a test slide on such
 * a page keeps no competence from counting as covered earlier through
 * another page, as for a page the line does not use.
 */
export function coveredEarlier(db, course, competences = competencesOfCourse(db, course), scope = courseScope(db, course)) {
  const marked = doneEarlier(db, course.id);
  if (!marked.any || competences.length === 0) return new Set();
  const curriculumId = course.curriculumId;
  const ticks = ticksOf(db, curriculumId, lineIdOfCourse(db, course), competences);
  const slides = testSlidePaths(db, curriculumId);
  const items = db
    .prepare("SELECT DISTINCT i.path, i.setup_id AS setupId FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND (i.path IS NOT NULL OR i.setup_id IS NOT NULL)")
    .all(curriculumId)
    .filter((item) => scope.holds(item));
  const earlier = new Set();
  const now = new Set();
  const skipped = notDone(db, course.id);
  for (const item of items) {
    const setup = item.path === null ? ticks.setups.get(item.setupId) : null;
    const carried = item.path !== null ? ticks.pages.get(item.path) ?? [] : [...(setup?.own ?? []), ...(setup?.derived ?? [])];
    if (marked.is(item)) for (const id of carried) earlier.add(id);
    else if (skipped.is(item)) continue;
    else if (item.path === null || plannedKindOf(item.path) !== null || slides.has(item.path)) for (const id of carried) now.add(id);
  }
  return new Set([...earlier].filter((id) => !now.has(id)));
}

/**
 * What the results of the earlier-year course `earlier` assess, read with
 * that course's own line (`lineIdOfCourse`, line-takeover design 6): for each
 * result `[username, ids, exam]`, the ids of the competences it assesses for
 * its student. `results` are the course's, as `missingFrom` takes them.
 */
function assessedInCourse(db, earlier, results) {
  const competences = competencesOfCourse(db, earlier);
  if (competences.length === 0 || results.length === 0) return [];
  const columns = assessedBy(db, earlier, competences);
  return results.flatMap(({ columnId, username, exam, own }) => {
    const column = columns.get(String(columnId));
    return column ? [[username, own ?? [...column.inherited, ...column.own], exam]] : [];
  });
}

/** The school year and the class of a course, as an earlier assessment is told: no value, no points and no note leave with them. */
const whereOf = (course) => ({ year: course.year.name, class: course.className });

/**
 * What the students `usernames` of `course` are assessed in by results of
 * earlier school years (`competences`, "A student's missing assessments are
 * told to teachers", line-takeover design 9): a map from the username to a
 * map from the competence's id to `{ year, class }`, the school year and the
 * class of the latest such result.
 *
 * A student is the same person by their username, whatever class the earlier
 * course belonged to: the courses read are those of the same curriculum in a
 * school year that started earlier, in a class one of the students was on
 * the roster of. Each is read with its own line, and a competence is matched
 * by its id. An exam's result counts for its student. `courseOf(id)` gives a
 * course (`getCourse`), `resultsOf(course)` a course's results.
 */
export function earlierOfStudents(db, course, usernames, { courseOf, resultsOf }) {
  const found = new Map();
  if (!hasCompetences(db) || course.curriculumId === null || usernames.length === 0) return found;
  const wanted = new Set(usernames);
  const ids = db
    .prepare(
      `SELECT DISTINCT k.id, y.starts_on FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id JOIN roster_entry r ON r.class_id = c.id
       WHERE k.curriculum_id = ? AND y.starts_on < ? AND r.username IN (SELECT value FROM json_each(?)) ORDER BY y.starts_on, k.id`
    )
    .all(course.curriculumId, course.year.startsOn, JSON.stringify(usernames));
  for (const { id } of ids) {
    const earlier = courseOf(id);
    const where = whereOf(earlier);
    for (const [username, assessed] of assessedInCourse(db, earlier, resultsOf(earlier).filter((result) => wanted.has(result.username)))) {
      if (!found.has(username)) found.set(username, new Map());
      // Oldest first: a later year's result takes the place of an earlier one's.
      for (const competenceId of assessed) found.get(username).set(competenceId, where);
    }
  }
  return found;
}

/**
 * What the class of `course` was assessed in in earlier school years: a map
 * from the competence's id to `{ year, class }` of the latest column, no
 * exam, of a course of the same curriculum of the same class over its years
 * (`study-programmes`) that assessed it with a result of anybody. Each
 * earlier course is read with its own line. Empty for a class without a
 * grade.
 */
export function earlierOfClass(db, course, { courseOf, resultsOf }) {
  const found = new Map();
  if (!hasCompetences(db) || course.curriculumId === null || !course.cohort) return found;
  const ids = db
    .prepare(
      `SELECT k.id, c.name, y.starts_on FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id
       WHERE k.curriculum_id = ? AND y.starts_on < ? AND substr(c.name, 2) = ? ORDER BY y.starts_on, k.id`
    )
    .all(course.curriculumId, course.year.startsOn, course.cohort.letters)
    // The class of that year that is this class: one grade lower for each year before.
    .filter((row) => /^[1-9]/.test(row.name) && Number(row.starts_on.slice(0, 4)) - Number(row.name[0]) + 1 === course.cohort.entry);
  for (const { id } of ids) {
    const earlier = courseOf(id);
    const where = whereOf(earlier);
    for (const [, assessed, exam] of assessedInCourse(db, earlier, resultsOf(earlier))) if (!exam) for (const competenceId of assessed) found.set(competenceId, where);
  }
  return found;
}

/**
 * Who is missing an assessment of what (D4): a competence is assessed in the
 * course once a column that is no exam assesses it and holds a result of
 * anybody; a student misses it then while no result of theirs assesses it for
 * them, an exam's included. `results` are `[{ columnId, username, exam, own }]`,
 * `own` the ids that apply in place of the column's or null. Answers
 * `{ notAssessed: [id], students: Map(username → [id]), held: Map(username →
 * Set(id)) }`, the lists in the curriculum's order; `students` names those
 * who miss something, `held` says for everybody what they are assessed in.
 *
 * `earlier` are the ids covered earlier in the course (`coveredEarlier`):
 * while no such column assesses one of them it is `coveredEarlier` in place
 * of `notAssessed`, and nobody misses it (course-done-earlier D6).
 *
 * Results of earlier school years count (`competences`, line-takeover design
 * 9). `studentsEarlier` maps a username to the ids they are assessed in by
 * such a result (`earlierOfStudents`): they are assessed in them, and
 * `heldEarlier` names for each student those that no result of the course
 * assesses for them. `classEarlier` are the ids the class assessed in an
 * earlier year (`earlierOfClass`), as far as the course owes them: one that
 * no column of the course assesses is `assessedEarlier` in place of
 * `notAssessed` and of `coveredEarlier`, and a student who is not assessed in
 * it misses it.
 */
export function missingFrom({ competences, columns, results, usernames, earlier = new Set(), classEarlier = new Set(), studentsEarlier = new Map() }) {
  const opened = new Set();
  const known = new Set(competences.map(({ id }) => id));
  const inCourse = new Map(usernames.map((username) => [username, new Set()]));
  for (const { columnId, username, exam, own } of results) {
    const column = columns.get(String(columnId));
    if (!column) continue;
    for (const id of own ?? [...column.inherited, ...column.own]) {
      if (!exam) opened.add(id);
      inCourse.get(username)?.add(id);
    }
  }
  const held = new Map();
  const heldEarlier = new Map();
  for (const [username, has] of inCourse) {
    const before = [...(studentsEarlier.get(username)?.keys() ?? [])].filter((id) => known.has(id) && !has.has(id));
    held.set(username, new Set([...has, ...before]));
    if (before.length > 0) heldEarlier.set(username, competences.filter(({ id }) => before.includes(id)).map(({ id }) => id));
  }
  const byYear = (id) => classEarlier.has(id) && !opened.has(id);
  const students = new Map();
  for (const [username, has] of held) {
    const missing = competences.filter(({ id }) => (opened.has(id) || byYear(id)) && !has.has(id)).map(({ id }) => id);
    if (missing.length > 0) students.set(username, missing);
  }
  const before = (id) => earlier.has(id) && !opened.has(id) && !byYear(id);
  return {
    notAssessed: competences.filter(({ id }) => !opened.has(id) && !before(id) && !byYear(id)).map(({ id }) => id),
    coveredEarlier: competences.filter(({ id }) => before(id)).map(({ id }) => id),
    assessedEarlier: competences.filter(({ id }) => byYear(id)).map(({ id }) => id),
    students,
    held,
    heldEarlier,
  };
}

/**
 * How far each legal competence is covered (L5): `[{ id, state, assessed:
 * [id], open: [id] }]` in the legal competences' order, `state` `all`, `some`
 * or `none` of its competences being in `assessed`, a set of competence ids,
 * or `empty` for a legal competence without competences. Called with what the
 * course assessed and with what one student is assessed in. No count becomes
 * a share, and nothing is stored.
 *
 * `earlier`, the ids covered earlier in the course and assessed by no column
 * yet, count as assessed where they are not (course-done-earlier D6); a
 * legal competence that rests on some names them as `earlier`. `byYear` are
 * the ids among `assessed` that count by an earlier school year
 * (`competences`, "The coverage of a legal competence is derived"): a legal
 * competence names its own as `earlierYear`.
 */
export function coverageOf({ legalCompetences, competences, assessed, earlier = new Set(), byYear = new Set() }) {
  return legalCompetences.map(({ id }) => {
    const own = competences.filter((competence) => competence.legalId === id).map((competence) => competence.id);
    const has = (each) => assessed.has(each) || earlier.has(each);
    const done = own.filter(has);
    const state = own.length === 0 ? "empty" : done.length === own.length ? "all" : done.length > 0 ? "some" : "none";
    const before = own.filter((each) => earlier.has(each) && !assessed.has(each));
    const years = own.filter((each) => assessed.has(each) && byYear.has(each));
    return { id, state, assessed: done, open: own.filter((each) => !has(each)), ...(before.length > 0 ? { earlier: before } : {}), ...(years.length > 0 ? { earlierYear: years } : {}) };
  });
}
