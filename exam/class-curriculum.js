/**
 * The layer a class holds over the school's curricula (`class-curriculum`,
 * class-curriculum design 2 to 4, 7): where it teaches a block when that is
 * not where the school does, what a block needs before it can start, and who
 * teaches a subject in a class.
 *
 * A class over its school years is `{ letters, entry }` (`cohortOf` in
 * `classes.js`); what it holds is keyed by the two and belongs to no school
 * year. Only the departure is stored: a class without a row for a block
 * follows the school, a place that is the school's is never written, and the
 * school moving a block onto a class's place takes the row away (migration
 * 067).
 *
 * `placesOf` is the one reading of "where does this class teach this block".
 * The board, a course's scope (`course-scope.js`), what a course owes
 * (`competences.js`), the lesson log and the MCP tools all ask it.
 *
 * Who may call is decided by the routes and the MCP tools (`classLayerGate`
 * in `class-board.js`); nothing here asks.
 */

import { classesOfCohort, ConflictError, currentYear, InvalidInputError, NotFoundError, now } from "./classes.js";

/** Whether the database holds the class layer yet (migration 067). */
export function hasClassLayer(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'class_block'").get() !== undefined;
}

/** The grades a programme's table of lessons covers, and so the board: 1 to 5. */
export const boardGrades = Object.freeze([1, 2, 3, 4, 5]);

/** A grade and semester as one number that grows along the board's columns. */
export const columnOf = ({ grade, semester }) => grade * 2 + semester;

/** A grade and semester as every answer writes them, `4 SS`: never `4.2`, which is how legal competences are numbered. */
export const semesterLabel = ({ grade, semester }) => `${grade} ${semester === 1 ? "WS" : "SS"}`;

// ---------------------------------------------------------------- the places

/**
 * Where each block of curriculum `curriculumId` is taught for the class over
 * the years `cohort`, or with null for the school: a map from the block's id
 * to `{ id, title, position, grade, semester, school: { grade, semester },
 * moved, by, at }`, in the order of the school's blocks. `grade` and
 * `semester` are the class's place when it holds one, else the block's own;
 * `moved` says that the class departs, `by` and `at` who placed it and when.
 */
export function placesOf(db, curriculumId, cohort = null) {
  const places = new Map();
  if (curriculumId === null || curriculumId === undefined) return places;
  const own = new Map(
    cohort && hasClassLayer(db)
      ? db
          .prepare("SELECT t.block_id, t.grade, t.semester, t.by, t.at FROM class_block t JOIN curriculum_block b ON b.id = t.block_id WHERE b.curriculum_id = ? AND t.letters = ? AND t.entry = ?")
          .all(curriculumId, cohort.letters, cohort.entry)
          .map((row) => [row.block_id, row])
      : []
  );
  for (const block of db.prepare("SELECT * FROM curriculum_block WHERE curriculum_id = ? ORDER BY grade, semester, position, id").all(curriculumId)) {
    const departure = own.get(block.id) ?? null;
    places.set(block.id, {
      id: block.id,
      title: block.title,
      position: block.position,
      grade: departure?.grade ?? block.grade,
      semester: departure?.semester ?? block.semester,
      school: { grade: block.grade, semester: block.semester },
      moved: departure !== null,
      by: departure?.by ?? null,
      at: departure?.at ?? null,
    });
  }
  return places;
}

function blockRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum_block WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noBlock");
  return row;
}

/** The weekly lessons programme `programmeId` names for curriculum `curriculumId` by grade, `[n1 … n5]`; null when the curriculum is no subject of it. */
export function lessonsIn(db, programmeId, curriculumId) {
  const row = db.prepare("SELECT lessons_1, lessons_2, lessons_3, lessons_4, lessons_5 FROM programme_subject WHERE programme_id = ? AND curriculum_id = ?").get(programmeId, curriculumId);
  return row ? boardGrades.map((grade) => row[`lessons_${grade}`]) : null;
}

/**
 * Places block `blockId` for the class over the years `cohort` of programme
 * `programmeId` in `place`, `{ grade, semester }`, or with null returns it to
 * the school's standard. A place that is the school's takes the departure
 * back, so nothing is stored for it. Refused for a block whose curriculum is
 * no subject of the programme, and for a grade the programme names no lessons
 * of the subject for. Changes nothing in the block, for the school or for any
 * other class. Answers the block's entry of `placesOf`.
 */
export function setClassBlock(db, { cohort, programmeId }, blockId, place, { username = null, at = now() } = {}) {
  if (!cohort || programmeId === null || programmeId === undefined) throw new NotFoundError("exam.errors.classCurriculum.noProgramme");
  const block = blockRow(db, blockId);
  const lessons = lessonsIn(db, programmeId, block.curriculum_id);
  if (lessons === null) throw new NotFoundError("exam.errors.curriculum.noBlock");
  const gone = () => db.prepare("DELETE FROM class_block WHERE letters = ? AND entry = ? AND block_id = ?").run(cohort.letters, cohort.entry, blockId);
  if (place === null || place === undefined) gone();
  else {
    const { grade, semester } = place;
    if (!boardGrades.includes(grade) || (semester !== 1 && semester !== 2)) throw new InvalidInputError("exam.errors.classCurriculum.place");
    if (lessons[grade - 1] === 0) throw new InvalidInputError("exam.errors.classCurriculum.notTaught", { title: block.title, grade });
    if (grade === block.grade && semester === block.semester) gone();
    else {
      db.prepare(
        `INSERT INTO class_block (letters, entry, block_id, grade, semester, by, at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (letters, entry, block_id) DO UPDATE SET grade = excluded.grade, semester = excluded.semester, by = excluded.by, at = excluded.at`
      ).run(cohort.letters, cohort.entry, blockId, grade, semester, username, at);
    }
  }
  return placesOf(db, block.curriculum_id, cohort).get(blockId);
}

const classBlockRow = (db, cohort, blockId) => {
  const row = db.prepare("SELECT * FROM class_block WHERE letters = ? AND entry = ? AND block_id = ?").get(cohort.letters, cohort.entry, blockId);
  return row ? { ...row } : null;
};

/**
 * Runs a change of where a class teaches block `blockId` that can be undone:
 * `{ answer, restore }`, `restore` null when nothing changed. Undo puts the
 * departure back as it was, also "none", and is refused once it was changed
 * again or the block is gone.
 */
export function withClassBlockChange(db, cohort, blockId, change) {
  const before = classBlockRow(db, cohort, blockId);
  const answer = change();
  const after = JSON.stringify(classBlockRow(db, cohort, blockId));
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      if (JSON.stringify(classBlockRow(db, cohort, blockId)) !== after || !db.prepare("SELECT 1 FROM curriculum_block WHERE id = ?").get(blockId)) throw new ConflictError("exam.errors.undo.changed");
      db.prepare("DELETE FROM class_block WHERE letters = ? AND entry = ? AND block_id = ?").run(cohort.letters, cohort.entry, blockId);
      // The school may have moved the block onto the place the class had: then there is no departure to put back.
      const school = db.prepare("SELECT grade, semester FROM curriculum_block WHERE id = ?").get(blockId);
      if (before && (before.grade !== school.grade || before.semester !== school.semester)) {
        const columns = Object.keys(before);
        db.prepare(`INSERT INTO class_block (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...Object.values(before));
      }
    },
  };
}

// ------------------------------------------------------------------ the needs

/** Every need there is, `[{ blockId, needsId }]`, or those of the blocks of `curriculumIds`: a need counts when either end is one of them. */
export function needsOf(db, curriculumIds = null) {
  if (!hasClassLayer(db)) return [];
  const rows = db.prepare("SELECT n.block_id AS blockId, n.needs_block_id AS needsId, a.curriculum_id AS ofBlock, b.curriculum_id AS ofNeeded FROM block_need n JOIN curriculum_block a ON a.id = n.block_id JOIN curriculum_block b ON b.id = n.needs_block_id ORDER BY n.block_id, n.needs_block_id").all();
  const within = curriculumIds === null ? null : new Set(curriculumIds);
  return rows.filter((row) => within === null || within.has(row.ofBlock) || within.has(row.ofNeeded)).map(({ blockId, needsId }) => ({ blockId, needsId }));
}

/**
 * The circle a need of `blockId` for `needsId` would close, as block ids from
 * `blockId` round to itself, or null: a way from `needsId` back to `blockId`
 * along what blocks need.
 */
function circleOf(needs, blockId, needsId) {
  const next = new Map();
  for (const need of needs) next.set(need.blockId, [...(next.get(need.blockId) ?? []), need.needsId]);
  const seen = new Set();
  const walk = (id, path) => {
    if (id === blockId) return path;
    if (seen.has(id)) return null;
    seen.add(id);
    for (const needed of next.get(id) ?? []) {
      const found = walk(needed, [...path, needed]);
      if (found) return found;
    }
    return null;
  };
  return walk(needsId, [blockId, needsId]);
}

/**
 * Replaces the blocks block `blockId` needs by `needsIds`, blocks of any
 * curriculum (`class-curriculum`, "A block names the blocks it needs"). All or
 * nothing: a block that needs itself, one that does not exist, one named
 * twice, and a need that would close a circle are refused, the last with the
 * blocks of the circle, by title in `params.blocks` and by id in `circle`.
 * Needs are the school's and hold for every class. Answers the ids it needs
 * afterwards.
 */
export function setBlockNeeds(db, blockId, needsIds, { username = null, at = now() } = {}) {
  const block = blockRow(db, blockId);
  if (!Array.isArray(needsIds) || needsIds.length > 50 || new Set(needsIds).size !== needsIds.length) throw new InvalidInputError("exam.errors.needs.list");
  for (const id of needsIds) {
    if (id === blockId) throw new InvalidInputError("exam.errors.needs.self", { title: block.title });
    blockRow(db, id);
  }
  // What the others need stays; this block's needs are checked one by one against it and against each other.
  const kept = needsOf(db).filter((need) => need.blockId !== blockId);
  for (const id of needsIds) {
    const circle = circleOf(kept, blockId, id);
    if (circle) {
      const title = db.prepare("SELECT title FROM curriculum_block WHERE id = ?");
      const error = new ConflictError("exam.errors.needs.circle", { blocks: circle.map((each) => title.get(each).title).join(" → ") });
      error.circle = circle;
      throw error;
    }
  }
  db.exec("SAVEPOINT block_needs");
  try {
    // A need that stays keeps who set it.
    const kept = new Map(db.prepare("SELECT needs_block_id, by, at FROM block_need WHERE block_id = ?").all(blockId).map((row) => [row.needs_block_id, row]));
    db.prepare("DELETE FROM block_need WHERE block_id = ?").run(blockId);
    const insert = db.prepare("INSERT INTO block_need (block_id, needs_block_id, by, at) VALUES (?, ?, ?, ?)");
    for (const id of needsIds) insert.run(blockId, id, kept.get(id)?.by ?? username, kept.get(id)?.at ?? at);
    db.exec("RELEASE block_needs");
  } catch (error) {
    db.exec("ROLLBACK TO block_needs");
    db.exec("RELEASE block_needs");
    throw error;
  }
  return [...needsIds];
}

/** What block `blockId` needs, as stored, for Undo. */
export function withBlockNeedsChange(db, blockId, change) {
  const read = () => db.prepare("SELECT needs_block_id FROM block_need WHERE block_id = ? ORDER BY needs_block_id").all(blockId).map((row) => row.needs_block_id);
  const rows = db.prepare("SELECT * FROM block_need WHERE block_id = ?").all(blockId).map((row) => ({ ...row }));
  const before = read();
  const answer = change();
  const after = JSON.stringify(read());
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      if (JSON.stringify(read()) !== after) throw new ConflictError("exam.errors.undo.changed");
      const there = db.prepare("SELECT 1 FROM curriculum_block WHERE id = ?");
      setBlockNeeds(db, blockId, before.filter((id) => there.get(id)));
      const stamp = db.prepare("UPDATE block_need SET by = ?, at = ? WHERE block_id = ? AND needs_block_id = ?");
      for (const row of rows) stamp.run(row.by, row.at, row.block_id, row.needs_block_id);
    },
  };
}

/**
 * Where the needs stand for one layer (`class-curriculum`): `places` maps a
 * block's id to its `{ grade, semester }` there, `needs` are `[{ blockId,
 * needsId }]`. Answers `{ before, same }`, each a list of `{ blockId, needsId
 * }`: `before` the blocks that stand in an earlier semester than a block they
 * need, `same` those in the same one. A need with an end `places` does not
 * hold is told as neither.
 */
export function needStates(places, needs) {
  const before = [];
  const same = [];
  for (const need of needs) {
    const block = places.get(need.blockId);
    const needed = places.get(need.needsId);
    if (!block || !needed) continue;
    if (columnOf(block) < columnOf(needed)) before.push(need);
    else if (columnOf(block) === columnOf(needed)) same.push(need);
  }
  return { before, same };
}

// ------------------------------------------------------- who teaches a subject

/** The class of the current school year that is the class over the years `cohort`: `{ id, name, grade, year }`, or null. */
export function currentClassOf(db, cohort) {
  const year = currentYear(db);
  return (year && classesOfCohort(db, cohort).find((each) => each.year.id === year.id)) ?? null;
}

/**
 * Whether `username` teaches the subject of curriculum `curriculumId` in the
 * class over the years `cohort` (class-curriculum design 7): the timetable of
 * a course that uses the curriculum, in the class of the current school year
 * that is this class, names them in a lesson. Without a timetable nobody
 * does.
 */
export function teachesIn(db, username, cohort, curriculumId) {
  const klass = currentClassOf(db, cohort);
  if (!klass || !username) return false;
  return (
    db
      .prepare("SELECT 1 FROM course k JOIN course_lesson_teacher t ON t.course_id = k.id WHERE k.class_id = ? AND k.curriculum_id = ? AND t.username = ? LIMIT 1")
      .get(klass.id, curriculumId, String(username).toLowerCase()) !== undefined
  );
}
