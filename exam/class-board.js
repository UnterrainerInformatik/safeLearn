/**
 * The board of a study programme (`class-curriculum`): every subject of the
 * programme as a row and the ten semesters of the grades 1 to 5 as columns,
 * for the school's standard or for one class over its school years.
 *
 * `boardOf` is the one reading the page and the MCP tool `get_class_curriculum`
 * are answered from. It stores nothing: the places come from `placesOf`, the
 * needs from `block_need`, the competences from `competencesOf` for the layer
 * shown, and what a class has held and assessed by the key date is computed
 * here from the lesson logs and gradebooks of the class's courses in all its
 * school years, closed ones included (class-curriculum design 8).
 *
 * `layerRights` says what a session may change (design 7): an admin the
 * school's standard and every class's layer; a teacher the layer of a class
 * they see, for the subjects the timetable names them in.
 */

import { classesOfCohort, cohortOf, ConflictError, currentYear, getCourse, getYear, gradeOfClass, inTransaction, listYears, NotFoundError, programmeOfClass, seesClass, viennaToday } from "./classes.js";
import { boardGrades, columnOf, needsOf, needStates, placesOf, teachesIn } from "./class-curriculum.js";
import { moveBlock } from "./curriculum.js";
import { carriersOf, competencesOf, hasCompetences, legalCompetencesOf, ticksOf } from "./competences.js";
import { assessedUntil } from "./gradebook.js";
import { hasDoneEarlier } from "./planned-setup.js";
import { getProgramme, listProgrammes } from "./programmes.js";
import { subjectFamilies } from "./subject-colours.js";

/** A school year's short name by the year it starts in: `25/26`. */
export const shortYear = (start) => `${String(start % 100).padStart(2, "0")}/${String((start + 1) % 100).padStart(2, "0")}`;

const startOf = (year) => Number(year.startsOn.slice(0, 4));

/**
 * The school years of the class over the years `cohort`, one for each grade
 * of the board: `[{ grade, name, yearId, startsOn, summerStartsOn, endsOn,
 * closed, classId }]`. `name` is the short name (`25/26`) also for a school
 * year the instance does not hold; then `yearId` and the dates are null.
 * `classId` is the class of that year that is this class, or null.
 */
export function yearsOfCohort(db, cohort) {
  const years = new Map(listYears(db).map((year) => [startOf(year), year]));
  const classes = new Map(classesOfCohort(db, cohort).map((each) => [each.year.id, each.id]));
  return boardGrades.map((grade) => {
    const start = cohort.entry + grade - 1;
    const year = years.get(start) ?? null;
    return {
      grade,
      name: shortYear(start),
      start,
      yearId: year?.id ?? null,
      startsOn: year?.startsOn ?? null,
      summerStartsOn: year?.summerStartsOn ?? null,
      endsOn: year?.endsOn ?? null,
      closed: year?.closed ?? false,
      classId: year ? (classes.get(year.id) ?? null) : null,
    };
  });
}

const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/**
 * Where `date` stands on the board of a class: `{ grade, semester, share }`,
 * the share of its semester that has passed, from 0 to 1; null for a date
 * outside the class's school years the instance holds.
 */
export function placeOfDate(years, date) {
  const year = years.find((each) => each.yearId !== null && each.startsOn <= date && date <= each.endsOn);
  if (!year) return null;
  const semester = date < year.summerStartsOn ? 1 : 2;
  const [from, to] = semester === 1 ? [year.startsOn, year.summerStartsOn] : [year.summerStartsOn, year.endsOn];
  const span = Math.max(1, dayNumber(to) - dayNumber(from));
  return { grade: year.grade, semester, share: Math.min(1, Math.max(0, (dayNumber(date) - dayNumber(from)) / span)) };
}

/** Whether `date` lies after the end of the semester `place` for the class: by the school year's dates, or by its years where the instance holds none. */
function afterSemester(years, place, date) {
  const year = years.find((each) => each.grade === place.grade);
  if (!year) return false;
  if (year.yearId !== null) return place.semester === 1 ? date >= year.summerStartsOn : date > year.endsOn;
  // A school year the instance does not hold: winter ends in February, summer in July of the year after its start.
  return date > `${year.start + 1}-${place.semester === 1 ? "02-15" : "07-15"}`;
}

/** The courses of the class over the years `cohort` that use curriculum `curriculumId`, of every school year, oldest first, as `getCourse` gives them. */
function coursesOfCohort(db, cohort, curriculumId) {
  const find = db.prepare("SELECT id FROM course WHERE class_id = ? AND curriculum_id = ? ORDER BY id");
  return classesOfCohort(db, cohort).flatMap((klass) => find.all(klass.id, curriculumId).map((row) => getCourse(db, row.id)));
}

/**
 * What the lesson logs of `courses` hold as held on or before `date`:
 * `{ paths, setups }`, the pages and the online tests, as sets. A page or an
 * online test done earlier in one of the courses (`course-done-earlier`)
 * counts whatever the date; an online test also counts once a sitting of the
 * test created from it opened.
 */
function heldUntil(db, courses, date) {
  const paths = new Set();
  const setups = new Set();
  const entries = db.prepare("SELECT DISTINCT path, setup_id FROM plan_entry WHERE course_id = ? AND held_by IS NOT NULL AND date <= ? AND (path IS NOT NULL OR setup_id IS NOT NULL)");
  const earlier = hasDoneEarlier(db) ? db.prepare("SELECT path, setup_id FROM course_done_earlier WHERE course_id = ?") : null;
  const planned = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'course_planned'").get()
    ? db.prepare("SELECT DISTINCT p.setup_id FROM course_planned p JOIN sitting s ON s.test_id = p.test_id WHERE p.course_id = ? AND p.setup_id IS NOT NULL AND substr(s.opens_at, 1, 10) <= ?")
    : null;
  for (const course of courses) {
    for (const row of [...entries.all(course.id, date), ...(earlier?.all(course.id) ?? [])]) {
      if (row.path !== null) paths.add(row.path);
      else if (row.setup_id !== null) setups.add(row.setup_id);
    }
    for (const row of planned?.all(course.id, date) ?? []) setups.add(row.setup_id);
  }
  return { paths, setups };
}

/** The pages and online tests of each block of a curriculum, each once per block: a map from the block's id to `[{ path, setupId }]`. */
function heldItemsOf(db, curriculumId) {
  const blocks = new Map();
  const rows = db
    .prepare(
      `SELECT i.block_id, i.path, i.setup_id FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id
       WHERE b.curriculum_id = ? AND (i.kind = 'page' OR (i.path IS NULL AND i.setup_id IS NOT NULL)) ORDER BY i.position, i.id`
    )
    .all(curriculumId);
  for (const row of rows) {
    const list = blocks.get(row.block_id) ?? [];
    if (!list.some((each) => each.path === row.path && each.setupId === row.setup_id)) list.push({ path: row.path, setupId: row.setup_id });
    blocks.set(row.block_id, list);
  }
  return blocks;
}

/** A filling's state: `all`, or `open` once the block's semester is over for the class, else `some` or `none`. */
const stateOf = (done, total, over) => (done === total ? "all" : over ? "open" : done > 0 ? "some" : "none");

/**
 * One subject of the board: the curriculum's blocks with both places, its
 * legal competences and its competences for the layer shown, each competence
 * with the blocks that carry it and the semester it stands in in the row of
 * competences. With `key` (`{ years, date }`, a class's board) each block
 * says what is held and assessed by the date.
 */
function subjectOf(db, subject, cohort, key, familyOf) {
  const id = subject.curriculumId;
  const places = placesOf(db, id, cohort);
  const competences = hasCompetences(db) ? competencesOf(db, id, cohort) : [];
  const legalCompetences = hasCompetences(db) ? legalCompetencesOf(db, id) : [];
  const carriers = competences.length > 0 ? carriersOf(db, id, ticksOf(db, id, competences)) : new Map();
  const carried = new Map();
  for (const [competenceId, blockIds] of carriers) for (const blockId of blockIds) carried.set(blockId, [...(carried.get(blockId) ?? []), competenceId]);
  const struck = new Set(competences.filter((competence) => competence.struck).map((competence) => competence.id));
  const count = db.prepare("SELECT COUNT(*) AS n FROM curriculum_item WHERE block_id = ? AND kind <> 'divider'");

  let held = null;
  let assessed = null;
  let items = null;
  if (key) {
    const courses = coursesOfCohort(db, cohort, id);
    held = heldUntil(db, courses, key.date);
    items = heldItemsOf(db, id);
    assessed = new Set();
    const live = competences.filter((competence) => !competence.struck);
    for (const course of courses) for (const competenceId of assessedUntil(db, course, key.date, live)) assessed.add(competenceId);
  }

  const blocks = [...places.values()]
    .sort((a, b) => columnOf(a) - columnOf(b) || Number(a.moved) - Number(b.moved) || columnOf(a.school) - columnOf(b.school) || a.position - b.position || a.id - b.id)
    .map((place) => {
      const carries = (carried.get(place.id) ?? []).filter((competenceId) => !struck.has(competenceId));
      const block = {
        id: place.id,
        title: place.title,
        grade: place.grade,
        semester: place.semester,
        school: place.school,
        moved: place.moved,
        ...(place.moved ? { by: place.by, at: place.at } : {}),
        // A grade the programme names no lessons of the subject for: the block stands outside the table of lessons.
        outside: (subject.lessons[place.grade - 1] ?? 0) === 0,
        items: count.get(place.id).n,
        competences: carries,
      };
      if (key) {
        const over = afterSemester(key.years, place, key.date);
        const list = items.get(place.id) ?? [];
        const done = list.filter((item) => (item.path !== null ? held.paths.has(item.path) : held.setups.has(item.setupId))).length;
        block.held = { done, total: list.length, state: list.length === 0 ? "empty" : stateOf(done, list.length, over) };
        const marked = carries.filter((competenceId) => assessed.has(competenceId)).length;
        block.assessed = carries.length === 0 ? null : { done: marked, total: carries.length, state: stateOf(marked, carries.length, over) };
      }
      return block;
    });
  const byId = new Map(blocks.map((block) => [block.id, block]));
  return {
    curriculumId: id,
    name: subject.name,
    fullName: subject.fullName,
    family: familyOf(subject.name),
    lessons: subject.lessons,
    blocks,
    legalCompetences,
    competences: competences.map((competence) => {
      const blockIds = carriers.get(competence.id) ?? [];
      // Of the blocks that carry it, the first in the grade it is taught in, else the first of all; without one the first semester of that grade.
      const carrier = blockIds.map((blockId) => byId.get(blockId)).find((block) => block.grade === competence.taughtGrade) ?? byId.get(blockIds[0]) ?? null;
      return { ...competence, blocks: blockIds, place: carrier ? { grade: carrier.grade, semester: carrier.semester } : { grade: competence.taughtGrade, semester: 1 }, ...(key && !competence.struck ? { assessed: assessed.has(competence.id) } : {}) };
    }),
  };
}

/**
 * What a session may change on a board (class-curriculum design 7):
 * `{ school, subjects }` - `school` whether it changes the school's standard
 * and the needs, an admin's alone; `subjects` the ids of the curricula whose
 * layer of the class `klass` (`{ id, cohort }`, null on the school's standard)
 * it changes: all of them for an admin, and for a teacher who sees the class
 * those the timetable of the class's current school year names them in.
 */
export function layerRights(db, { admin, username, scope }, klass, curriculumIds) {
  if (!klass || !klass.cohort) return { school: admin, subjects: [] };
  if (admin) return { school: true, subjects: [...curriculumIds] };
  if (!seesClass(scope, klass.id)) return { school: false, subjects: [] };
  return { school: false, subjects: curriculumIds.filter((id) => teachesIn(db, username, klass.cohort, id)) };
}

/** The class a board is shown for: `{ id, name, grade, cohort, programme }` with its programme, or the refusal of a class without one. */
export function boardClass(db, classId) {
  const row = Number.isInteger(classId) ? db.prepare("SELECT * FROM class WHERE id = ?").get(classId) : null;
  if (!row) throw new NotFoundError("exam.errors.classes.noClass", { id: classId });
  const year = getYear(db, row.school_year_id);
  const programme = programmeOfClass(db, row.name);
  const cohort = cohortOf(row.name, year);
  if (!programme || !cohort) throw new NotFoundError("exam.errors.classCurriculum.noProgramme", { name: row.name });
  return { id: row.id, name: row.name, grade: gradeOfClass(row.name), year, cohort, programme };
}

/**
 * The board of programme `programmeId`, for the school's standard or with
 * `classId` for that class (which has to belong to the programme):
 *
 * - `programme`, `programmes` (all, for the switch) and `classes`, those of
 *   the programme in the current school year that `who.scope` sees;
 * - `shown`: `{ kind: "school" }`, or `{ kind: "class", classId, name, grade,
 *   cohort, years, today }` with the class's school year of each grade and
 *   where today stands (`placeOfDate`) or null;
 * - `date` and `line`, the key date and where it stands, null on the school's
 *   standard;
 * - `subjects` in the programme's order (`subjectOf`), each with `mine`,
 *   whether the session changes the class's layer of it;
 * - `needs`, `[{ blockId, needsId }]` of the programme's blocks, and `states`,
 *   which of them stand before what they need or in the same semester, for
 *   the layer shown (`needStates`);
 * - `may`: `{ school, subjects }` (`layerRights`).
 *
 * `who` is `{ admin, username, scope }`. `date` is the key date of a class's
 * board, today without one.
 */
export function boardOf(db, { programmeId, classId = null, date = null }, who, { clock } = {}) {
  const klass = classId === null || classId === undefined ? null : boardClass(db, classId);
  // A class the session does not see is answered like one that is not there.
  if (klass && !seesClass(who.scope, klass.id)) throw new NotFoundError("exam.errors.classes.noClass", { id: classId });
  const programme = getProgramme(db, klass ? klass.programme.id : programmeId, who.scope);
  if (klass && programmeId !== null && programmeId !== undefined && programmeId !== klass.programme.id) throw new NotFoundError("exam.errors.programmes.none");
  const today = viennaToday(clock ? clock() : undefined);
  const years = klass ? yearsOfCohort(db, klass.cohort) : null;
  const keyDate = klass ? (date ?? today) : null;
  const key = klass ? { years, date: keyDate } : null;
  const familyOf = subjectFamilies(db);
  const curriculumIds = programme.subjects.map((subject) => subject.curriculumId);
  const may = layerRights(db, who, klass, curriculumIds);
  const subjects = programme.subjects.map((subject) => ({ ...subjectOf(db, subject, klass?.cohort ?? null, key, familyOf), mine: may.subjects.includes(subject.curriculumId) }));
  const places = new Map(subjects.flatMap((subject) => subject.blocks.map((block) => [block.id, block])));
  const needs = needsOf(db, curriculumIds);
  // A need of a block for one outside the programme's subjects is listed, and stands nowhere on this board.
  const titles = db.prepare("SELECT b.title, c.name FROM curriculum_block b JOIN curriculum c ON c.id = b.curriculum_id WHERE b.id = ?");
  const outside = [...new Set(needs.flatMap((need) => [need.blockId, need.needsId]))].filter((id) => !places.has(id)).map((id) => ({ id, ...titles.get(id) }));
  const current = currentYear(db);
  return {
    programme: { id: programme.id, name: programme.name, code: programme.code, source: programme.source },
    programmes: listProgrammes(db).map(({ id, name, code }) => ({ id, name, code })),
    classes: programme.classes.map(({ id, name, grade }) => ({ id, name, grade })),
    shown: klass ? { kind: "class", classId: klass.id, name: klass.name, grade: klass.grade, cohort: klass.cohort, years, today: placeOfDate(years, today), currentYear: current && klass.year.id === current.id } : { kind: "school" },
    today,
    date: keyDate,
    line: klass ? placeOfDate(years, keyDate) : null,
    subjects,
    needs,
    outside,
    states: needStates(places, needs),
    may,
  };
}

/**
 * Runs a move of block `blockId` of the school's standard that can be undone:
 * `{ answer, restore }`, `restore` null when the block stands where it stood.
 * Undo puts the block back into its grade, semester and place, and gives the
 * classes back the departures the move took away by landing on their place
 * (migration 067). Refused once the block was moved again or is gone.
 */
export function withSchoolMove(db, blockId, change) {
  const read = () => db.prepare("SELECT grade, semester, position FROM curriculum_block WHERE id = ?").get(blockId) ?? null;
  const before = read();
  const departures = db.prepare("SELECT * FROM class_block WHERE block_id = ?").all(blockId).map((row) => ({ ...row }));
  const answer = change();
  const after = read();
  if (!before || !after || (before.grade === after.grade && before.semester === after.semester && before.position === after.position)) return { answer, restore: null };
  return {
    answer,
    restore() {
      const now = read();
      if (!now || now.grade !== after.grade || now.semester !== after.semester) throw new ConflictError("exam.errors.undo.changed");
      inTransaction(db, () => {
        const others = db.prepare("SELECT COUNT(*) AS n FROM curriculum_block WHERE curriculum_id = (SELECT curriculum_id FROM curriculum_block WHERE id = ?1) AND grade = ?2 AND semester = ?3 AND id <> ?1").get(blockId, before.grade, before.semester).n;
        moveBlock(db, blockId, { grade: before.grade, semester: before.semester, position: Math.min(before.position, others) });
        const put = db.prepare("INSERT OR IGNORE INTO class_block (letters, entry, block_id, grade, semester, by, at) VALUES (?, ?, ?, ?, ?, ?, ?)");
        for (const row of departures) if (row.grade !== before.grade || row.semester !== before.semester) put.run(row.letters, row.entry, row.block_id, row.grade, row.semester, row.by, row.at);
      });
    },
  };
}
