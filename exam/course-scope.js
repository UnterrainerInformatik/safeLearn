/**
 * What a course is shown of its curriculum (`curriculum-grades`,
 * subject-curriculum design 4 to 6): a curriculum covers a subject over all
 * its grades, and a course works on the grade of its class - the blocks of
 * that grade, and those of another grade it takes in (`course_block`). A
 * class without a grade works on the whole curriculum.
 *
 * `courseScope` is the one place that says so. The lesson log's panel, what
 * is not planned yet, the graded work created ahead, the test slides, what a
 * course did earlier and the competences it owes all ask it instead of
 * reading the whole curriculum. Nothing of it is stored but the blocks taken
 * in; the grade is read from the class's name at each request.
 */

import { ConflictError, gradeOfClass, InvalidInputError, NotFoundError } from "./classes.js";

/** Whether the database knows grades yet (migration 066). */
export function hasGrades(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'course_block'").get() !== undefined;
}

const curriculumOf = (course) => course.curriculumId ?? course.curriculum?.id ?? null;
const gradeOf = (course) => (course.grade !== undefined ? course.grade : gradeOfClass(course.className));

/** The blocks of another grade `course` takes in, by id, as stored: those of its curriculum, in its order. */
function takenRows(db, course) {
  const curriculumId = curriculumOf(course);
  if (curriculumId === null || !hasGrades(db)) return [];
  return db
    .prepare(
      `SELECT b.id AS blockId, b.grade, b.semester, b.title, t.by, t.at FROM course_block t JOIN curriculum_block b ON b.id = t.block_id
       WHERE t.course_id = ? AND b.curriculum_id = ? ORDER BY b.grade, b.semester, b.position, b.id`
    )
    .all(course.id, curriculumId)
    .map((row) => ({ ...row }));
}

/**
 * The blocks of another grade `course` takes in: `[{ blockId, grade, semester,
 * title, by, at }]` in the curriculum's order. A block that was moved into the
 * course's own grade since is one of its own and is not named.
 */
export function takenInOf(db, course) {
  const grade = gradeOf(course);
  return grade === null ? [] : takenRows(db, course).filter((row) => row.grade !== grade);
}

/**
 * What `course` (`getCourse`) is shown of its curriculum and works on:
 *
 * - `grade`: the course's grade, or null; `whole` says that it works on the
 *   whole curriculum, as a course without a grade does.
 * - `blockIds`: the blocks of its grade and those it takes in; `takenIn`, the
 *   ids of the latter.
 * - `itemIds`, `paths` and `setupIds`: the items of those blocks, the pages
 *   they name and their online tests; `takenPaths` and `takenSetupIds`, those
 *   of the blocks taken in.
 * - `holds(item)`: whether a page (`path`) or an online test (`setupId`) is
 *   among them. A page counts wherever it stands, as its ticks do.
 * - `otherBlock(item)`: for a page or an online test the curriculum holds
 *   only in blocks the course is not shown, the first of those blocks,
 *   `{ id, grade, title }`; null for what the course is shown and for what
 *   the curriculum does not hold at all, such as a page a lesson plan names
 *   by hand.
 *
 * Empty for a course without a curriculum.
 */
export function courseScope(db, course) {
  const curriculumId = curriculumOf(course);
  const grade = gradeOf(course);
  const scope = { curriculumId, grade, whole: grade === null, blockIds: new Set(), takenIn: new Set(), itemIds: new Set(), paths: new Set(), setupIds: new Set(), takenPaths: new Set(), takenSetupIds: new Set() };
  const others = { paths: new Map(), setups: new Map() };
  // A due element is of its homework's page.
  const pathOf = (item) => item.path ?? item.dueOf ?? null;
  const setupOf = (item) => item.setupId ?? item.setup_id ?? null;
  scope.holds = (item) => (pathOf(item) !== null ? scope.paths.has(pathOf(item)) : scope.setupIds.has(setupOf(item)));
  scope.otherBlock = (item) => (scope.holds(item) ? null : (pathOf(item) !== null ? others.paths.get(pathOf(item)) : others.setups.get(setupOf(item))) ?? null);
  if (curriculumId === null) return scope;
  if (grade !== null) for (const row of takenRows(db, course)) if (row.grade !== grade) scope.takenIn.add(row.blockId);
  const graded = hasGrades(db);
  const order = graded ? "b.grade, b.semester, b.position, b.id" : "b.semester, b.position, b.id";
  const items = db
    .prepare(`SELECT i.id, i.block_id, i.path, i.setup_id FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? ORDER BY ${order}, i.position, i.id`)
    .all(curriculumId);
  const blocks = new Map(db.prepare(`SELECT b.id, ${graded ? "b.grade" : "NULL"} AS grade, b.title FROM curriculum_block b WHERE b.curriculum_id = ?`).all(curriculumId).map((block) => [block.id, { ...block }]));
  for (const block of blocks.values()) if (grade === null || block.grade === grade || scope.takenIn.has(block.id)) scope.blockIds.add(block.id);
  for (const item of items) {
    if (!scope.blockIds.has(item.block_id)) {
      if (item.path !== null && !others.paths.has(item.path)) others.paths.set(item.path, blocks.get(item.block_id));
      if (item.path === null && item.setup_id !== null && !others.setups.has(item.setup_id)) others.setups.set(item.setup_id, blocks.get(item.block_id));
      continue;
    }
    const taken = scope.takenIn.has(item.block_id);
    scope.itemIds.add(item.id);
    if (item.path !== null) {
      scope.paths.add(item.path);
      if (taken) scope.takenPaths.add(item.path);
    } else if (item.setup_id !== null) {
      scope.setupIds.add(item.setup_id);
      if (taken) scope.takenSetupIds.add(item.setup_id);
    }
  }
  return scope;
}

/**
 * Takes blocks of another grade in for `course`, or gives them back
 * (subject-curriculum design 5): `takeIn` and `giveBack`, lists of block ids,
 * all or nothing. Changes nothing in the curriculum, in its lesson plans or in
 * any other course; giving a block back removes no entry of the lesson log and
 * no gradebook column. Refused in a closed year, for a course without a
 * curriculum or without a grade, for a block of another curriculum and for
 * one of the course's own grade. Answers `takenInOf`. `username` is who does
 * it, `at` when.
 */
export function setCourseBlocks(db, course, { takeIn = [], giveBack = [] } = {}, { username = null, at = new Date().toISOString() } = {}) {
  if (course.year?.closed) throw new ConflictError("exam.errors.years.closed");
  const curriculumId = curriculumOf(course);
  if (curriculumId === null || !hasGrades(db)) throw new InvalidInputError("exam.errors.courseBlocks.noCurriculum");
  const grade = gradeOf(course);
  if (grade === null) throw new InvalidInputError("exam.errors.courseBlocks.noGrade");
  const ids = (list) => Array.isArray(list) && list.length <= 200 && list.every((id) => Number.isInteger(id));
  if (!ids(takeIn) || !ids(giveBack) || takeIn.length + giveBack.length === 0 || takeIn.some((id) => giveBack.includes(id))) throw new InvalidInputError("exam.errors.courseBlocks.what");
  const block = db.prepare("SELECT id, grade, title FROM curriculum_block WHERE id = ? AND curriculum_id = ?");
  for (const id of [...takeIn, ...giveBack]) if (!block.get(id, curriculumId)) throw new NotFoundError("exam.errors.courseBlocks.noBlock");
  for (const id of takeIn) {
    const row = block.get(id, curriculumId);
    if (row.grade === grade) throw new InvalidInputError("exam.errors.courseBlocks.ownGrade", { title: row.title, grade });
  }
  db.exec("SAVEPOINT course_blocks");
  try {
    for (const id of takeIn) db.prepare("INSERT OR IGNORE INTO course_block (course_id, block_id, by, at) VALUES (?, ?, ?, ?)").run(course.id, id, username, at);
    for (const id of giveBack) db.prepare("DELETE FROM course_block WHERE course_id = ? AND block_id = ?").run(course.id, id);
    db.exec("RELEASE course_blocks");
  } catch (error) {
    db.exec("ROLLBACK TO course_blocks");
    db.exec("RELEASE course_blocks");
    throw error;
  }
  return takenInOf(db, course);
}

/** The rows of `course_block` of a course, every column, by block. */
export function courseBlockRows(db, courseId) {
  if (!hasGrades(db)) return [];
  return db.prepare("SELECT * FROM course_block WHERE course_id = ? ORDER BY block_id").all(courseId).map((row) => ({ ...row }));
}

/**
 * Runs a change of what a course takes in that can be undone: `{ answer,
 * restore }`, `restore` null when nothing changed. Undo puts the rows back as
 * they were, as far as their blocks are still there, and is refused once they
 * were changed again.
 */
export function withCourseBlocksChange(db, courseId, change) {
  const before = courseBlockRows(db, courseId);
  const answer = change();
  const after = JSON.stringify(courseBlockRows(db, courseId));
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      if (JSON.stringify(courseBlockRows(db, courseId)) !== after) throw new ConflictError("exam.errors.undo.changed");
      db.exec("SAVEPOINT course_blocks_undo");
      try {
        db.prepare("DELETE FROM course_block WHERE course_id = ?").run(courseId);
        const there = db.prepare("SELECT 1 FROM curriculum_block WHERE id = ?");
        for (const row of before) if (there.get(row.block_id)) db.prepare("INSERT INTO course_block (course_id, block_id, by, at) VALUES (?, ?, ?, ?)").run(row.course_id, row.block_id, row.by, row.at);
        db.exec("RELEASE course_blocks_undo");
      } catch (error) {
        db.exec("ROLLBACK TO course_blocks_undo");
        db.exec("RELEASE course_blocks_undo");
        throw error;
      }
    },
  };
}
