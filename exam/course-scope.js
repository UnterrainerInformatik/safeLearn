/**
 * What a course is shown of its curriculum (`curriculum-grades`,
 * subject-curriculum design 4 to 6, curriculum-lines design 4): a curriculum
 * covers a subject over all its grades, and a course works on the grade of
 * its class - the blocks its class is taught in that grade. Those are the
 * blocks the school places there, but for the ones the line its class
 * follows, or its class's own copy, places elsewhere, and the ones that line
 * places there (`placesOf`). Of those it works on the blocks its class uses
 * (`subject-blocks`): not on a block of the school's standard its line leaves
 * out, and on an offered block only when its line takes it. A class without a
 * grade works on the whole curriculum as the school teaches it.
 *
 * `courseScope` is the one place that says so. The lesson log's panel, what
 * is not planned yet, the graded work created ahead, the test slides, what a
 * course did earlier and the competences it owes all ask it instead of
 * reading the whole curriculum. Nothing of it is stored per course: the grade
 * is read from the class's name and the places from its line at each
 * request: the line that holds today, and for a course of a school year that
 * has ended the line that held on that year's last day (`line-takeover`).
 */

import { cohortOf, gradeOfClass } from "./classes.js";
import { itemUseOf, placesOf, useIn, usedPlacesOf } from "./class-curriculum.js";
import { dayOfCourse, effectiveLineId } from "./lines.js";
import { entryOfClass } from "./regulations.js";

/** Whether the database knows grades yet (migration 066). */
export function hasGrades(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('curriculum_block') WHERE name = 'grade'").get() !== undefined;
}

const curriculumOf = (course) => course.curriculumId ?? course.curriculum?.id ?? null;
const gradeOf = (course) => (course.grade !== undefined ? course.grade : gradeOfClass(course.className));
const cohortOfCourse = (course) => (course.cohort !== undefined ? course.cohort : cohortOf(course.className, course.year));
/**
 * The line the course's class follows in the course's curriculum, or its own
 * copy, as an id; null for none, then the school's places hold. Read by the
 * course's day (`dayOfCourse`, line-takeover design 6): a course of a school
 * year that has ended reads the line that held at its end.
 */
const lineOfCourse = (db, course) => (course.lineId !== undefined ? course.lineId : effectiveLineId(db, cohortOfCourse(course), curriculumOf(course), dayOfCourse(course), entryOfClass(cohortOfCourse(course), course.year)));

/**
 * The blocks of another grade the class of `course` teaches in the course's
 * grade: `[{ blockId, title, grade, semester, school: { grade, semester }, by,
 * at }]` in the curriculum's order, `grade` and `semester` the class's place
 * and `school` the school's. Empty for a course without a grade.
 */
export function movedInOf(db, course) {
  const grade = gradeOf(course);
  if (grade === null || !hasGrades(db)) return [];
  return [...usedPlacesOf(db, curriculumOf(course), lineOfCourse(db, course)).values()]
    .filter((place) => place.grade === grade && place.school.grade !== grade)
    .map(({ id, title, semester, school, by, at }) => ({ blockId: id, title, grade, semester, school, by, at }));
}

/**
 * The blocks of the course's grade its class teaches somewhere else, moved
 * within the grade or out of it: `[{ blockId, title, grade, semester, school
 * }]`, `grade` and `semester` the class's place.
 */
export function movedOf(db, course) {
  const grade = gradeOf(course);
  if (grade === null || !hasGrades(db)) return [];
  return [...usedPlacesOf(db, curriculumOf(course), lineOfCourse(db, course)).values()]
    .filter((place) => place.moved && place.school.grade === grade)
    .map(({ id, title, grade: to, semester, school }) => ({ blockId: id, title, grade: to, semester, school }));
}

/**
 * The blocks of the curriculum the class of `course` does not use
 * (`subject-blocks`): `[{ blockId, title, grade, semester, reason }]` in the
 * curriculum's order, `reason` `left` for a block of the school's standard
 * its line leaves out and `notTaken` for an offered block it does not take,
 * `grade` and `semester` where the line would teach it.
 */
export function unusedOf(db, course) {
  if (!hasGrades(db)) return [];
  const grade = gradeOf(course);
  return [...placesOf(db, curriculumOf(course), grade === null ? null : lineOfCourse(db, course)).values()]
    .filter((place) => !place.used)
    .map(({ id, title, grade: at, semester, offered }) => ({ blockId: id, title, grade: at, semester, reason: offered ? "notTaken" : "left" }));
}

/**
 * What `course` (`getCourse`) is shown of its curriculum and works on:
 *
 * - `grade`: the course's grade, or null; `whole` says that it works on the
 *   whole curriculum, as a course without a grade does.
 * - `places`: where its class teaches each block, and whether it uses it
 *   (`placesOf`).
 * - `blockIds`: the blocks its class uses and teaches in its grade;
 *   `movedIn`, the ids of those the school places in another grade, and
 *   `movedOut`, the blocks of the school's grade its class teaches in
 *   another. `unused` are the ids of the blocks its class does not use: they
 *   are none of the three.
 * - `itemIds`, `paths` and `setupIds`: the items of those blocks, the pages
 *   they name and their online tests, as far as the course's line uses them
 *   (`block-page-offers`, `itemUseOf`); `movedPaths` and `movedSetupIds`,
 *   those of the blocks moved in.
 * - `unusedItems`: the pages and online tests of those blocks the line does
 *   not use, `[{ blockId, path, setupId, offered, reason }]` with `reason`
 *   `left` for a page of the standard the line leaves out and `notTaken` for
 *   an offer it does not take. They count for nothing in the course: not as
 *   not planned yet, not for graded work, not for a test slide. A page the
 *   line uses in one block of the course and not in another is used.
 * - `takenOffers`: the offers of those blocks the line takes, `[{ blockId,
 *   path, setupId }]`. They count as any page of the standard does; the
 *   lesson log names them as offers where they are planned
 *   (`block-page-offers`, "An offer the line takes is named where it is
 *   planned").
 * - `holds(item)`: whether a page (`path`) or an online test (`setupId`) is
 *   among what is used. A page counts wherever it stands, as its ticks do.
 * - `otherBlock(item)`: for a page or an online test the curriculum holds
 *   only in blocks the course is not shown, the first of those blocks,
 *   `{ id, grade, title }` with the grade the class teaches it in, and for a
 *   block the class does not use `used: false` and `reason`, `left` or
 *   `notTaken` (`subject-blocks`); for a page or an online test of a block
 *   of the course that its line does not use, that block with `unusedItem:
 *   true` and `reason` (`block-page-offers`); null for
 *   what the course is shown and for what the curriculum does not hold at
 *   all, such as a page a lesson plan names by hand.
 *
 * Empty for a course without a curriculum.
 */
export function courseScope(db, course) {
  const curriculumId = curriculumOf(course);
  const grade = gradeOf(course);
  const scope = { curriculumId, grade, whole: grade === null, places: new Map(), blockIds: new Set(), movedIn: new Set(), movedOut: new Set(), unused: new Set(), itemIds: new Set(), paths: new Set(), setupIds: new Set(), movedPaths: new Set(), movedSetupIds: new Set(), unusedItems: [], takenOffers: [] };
  const others = { paths: new Map(), setups: new Map() };
  // The pages and online tests of the course's blocks its line does not use, by what they name.
  const notUsed = { paths: new Map(), setups: new Map() };
  // A due element is of its homework's page.
  const pathOf = (item) => item.path ?? item.dueOf ?? null;
  const setupOf = (item) => item.setupId ?? item.setup_id ?? null;
  scope.holds = (item) => (pathOf(item) !== null ? scope.paths.has(pathOf(item)) : scope.setupIds.has(setupOf(item)));
  scope.otherBlock = (item) => {
    if (scope.holds(item)) return null;
    const [unusedHere, elsewhere] = pathOf(item) !== null ? [notUsed.paths.get(pathOf(item)), others.paths.get(pathOf(item))] : [notUsed.setups.get(setupOf(item)), others.setups.get(setupOf(item))];
    return unusedHere ?? elsewhere ?? null;
  };
  if (curriculumId === null) return scope;
  const graded = hasGrades(db);
  // A course without a grade, and one whose class follows no line, reads the school: the standard.
  const lineId = graded && grade !== null ? lineOfCourse(db, course) : null;
  scope.places = graded ? placesOf(db, curriculumId, lineId) : new Map();
  const use = itemUseOf(db, curriculumId, lineId);
  const order = graded ? "b.grade, b.semester, b.position, b.id" : "b.semester, b.position, b.id";
  const items = db
    .prepare(`SELECT i.id, i.block_id, i.path, i.setup_id FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? ORDER BY ${order}, i.position, i.id`)
    .all(curriculumId);
  const unusedFields = (place) => (place && !place.used ? { used: false, reason: place.offered ? "notTaken" : "left" } : {});
  const blocks = new Map(
    db
      .prepare("SELECT b.id, b.title FROM curriculum_block b WHERE b.curriculum_id = ?")
      .all(curriculumId)
      .map((block) => [block.id, { id: block.id, grade: scope.places.get(block.id)?.grade ?? null, title: block.title, ...unusedFields(scope.places.get(block.id)) }])
  );
  for (const block of blocks.values()) {
    const place = scope.places.get(block.id);
    if (place && !place.used) scope.unused.add(block.id);
    else if (grade === null || !place || place.grade === grade) {
      scope.blockIds.add(block.id);
      if (grade !== null && place && place.school.grade !== grade) scope.movedIn.add(block.id);
    } else if (place.school.grade === grade) scope.movedOut.add(block.id);
  }
  for (const item of items) {
    if (!scope.blockIds.has(item.block_id)) {
      if (item.path !== null && !others.paths.has(item.path)) others.paths.set(item.path, blocks.get(item.block_id));
      if (item.path === null && item.setup_id !== null && !others.setups.has(item.setup_id)) others.setups.set(item.setup_id, blocks.get(item.block_id));
      continue;
    }
    const moved = scope.movedIn.has(item.block_id);
    const told = item.path !== null || item.setup_id !== null ? useIn(use, item.block_id, { path: item.path, setupId: item.setup_id }) : null;
    if (told && !told.used) {
      const [map, key] = item.path !== null ? [notUsed.paths, item.path] : [notUsed.setups, item.setup_id];
      if (!map.has(key)) map.set(key, { ...blocks.get(item.block_id), unusedItem: true, reason: told.reason, offered: told.offered });
      continue;
    }
    scope.itemIds.add(item.id);
    if (told?.offered) {
      const offer = { blockId: item.block_id, path: item.path, setupId: item.path === null ? item.setup_id : null };
      if (!scope.takenOffers.some((each) => each.blockId === offer.blockId && each.path === offer.path && each.setupId === offer.setupId)) scope.takenOffers.push(offer);
    }
    if (item.path !== null) {
      scope.paths.add(item.path);
      if (moved) scope.movedPaths.add(item.path);
    } else if (item.setup_id !== null) {
      scope.setupIds.add(item.setup_id);
      if (moved) scope.movedSetupIds.add(item.setup_id);
    }
  }
  // Used in one block of the course and not in another: used.
  for (const [map, held, name] of [
    [notUsed.paths, scope.paths, "path"],
    [notUsed.setups, scope.setupIds, "setupId"],
  ]) {
    for (const [key, block] of [...map]) {
      if (held.has(key)) map.delete(key);
      else scope.unusedItems.push({ blockId: block.id, path: null, setupId: null, [name]: key, offered: block.offered, reason: block.reason });
    }
  }
  return scope;
}
