/**
 * The board of a study programme (`class-curriculum`): every subject of the
 * programme as a row and the ten semesters of the grades 1 to 5 as columns,
 * for the school's standard, for one line of one of its subjects, or for one
 * class over its school years.
 *
 * `boardOf` is the one reading the page and the MCP tool `get_class_curriculum`
 * are answered from. It stores nothing: the places come from `placesOf`, the
 * needs from `block_need`, the competences and what each block covers from
 * the line shown (`competencesOf`, `coversOf`), and what a class has held and
 * assessed by the key date is computed here from the lesson logs and
 * gradebooks of the class's courses in all its school years, closed ones
 * included (class-curriculum design 8).
 *
 * A line belongs to one subject and the board shows a programme
 * (curriculum-lines design 7): the board of a line shows the line's subject
 * as the line has it and every other subject as the school has it. On the
 * board of a class each subject is read in the line the class follows there,
 * or in the class's own copy (`effectiveLine`).
 *
 * The table of lessons and the legal competences are those of one starting
 * year (`regulations`): a class's own, and for the school's standard and a
 * line that of the range chosen (`boardRanges`). Where a subject is read in a
 * line, its legal competences are those of the line's regulation.
 *
 * `layerRights` says what a session may change (design 6, 7): an admin the
 * school's standard, every line and every class's planning; a teacher the
 * lines they own, and the planning of a class they see for the subjects the
 * timetable names them in.
 */

import { classesOfCohort, cohortOf, ConflictError, currentYear, dateParam, getCourse, getYear, gradeOfClass, inTransaction, listYears, NotFoundError, programmeOfClass, seesClass, viennaToday } from "./classes.js";
import { boardGrades, columnOf, dayBefore, itemUseOf, needsOf, needStates, pageTitle, placesOf, teachesIn } from "./class-curriculum.js";
import { moveBlock } from "./curriculum.js";
import { carriersOf, competencesOf, coversOf, hasCompetences, legalCompetencesOf, legalCompetencesOfLine, missingOf } from "./competences.js";
import { floorCountsOfLine } from "./floor.js";
import { assessedUntil } from "./gradebook.js";
import { classLineOf, lineRow, lineView, linesOf, mayChangeLine, namedOwners, proposedLines, stretchesOf } from "./lines.js";
import { hasDoneEarlier, hasNotDone } from "./planned-setup.js";
import { getProgramme, listProgrammes } from "./programmes.js";
import { overlaps, rangeAt, rangesOf, regulationFor, regulationsOf, startingNow, subjectsOfTable, tableFor, yearsOfLine, yearWithin } from "./regulations.js";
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
export function afterSemester(years, place, date) {
  const year = years.find((each) => each.grade === place.grade);
  if (!year) return false;
  if (year.yearId !== null) return place.semester === 1 ? date >= year.summerStartsOn : date > year.endsOn;
  // A school year the instance does not hold: winter ends in February, summer in July of the year after its start.
  return date > `${year.start + 1}-${place.semester === 1 ? "02-15" : "07-15"}`;
}

/** The courses of the class over the years `cohort` that use curriculum `curriculumId`, of every school year, oldest first, as `getCourse` gives them. */
export function coursesOfCohort(db, cohort, curriculumId) {
  const find = db.prepare("SELECT id FROM course WHERE class_id = ? AND curriculum_id = ? ORDER BY id");
  return classesOfCohort(db, cohort).flatMap((klass) => find.all(klass.id, curriculumId).map((row) => getCourse(db, row.id)));
}

/**
 * What the lesson logs of `courses` hold as held on or before `date`:
 * `{ paths, setups }`, the pages and the online tests, as sets. A page or an
 * online test done earlier in one of the courses (`course-done-earlier`)
 * counts whatever the date; an online test also counts once a sitting of the
 * test created from it opened.
 *
 * `notDone` is what one of the courses marks as not done, on purpose
 * (`course-not-done`, design 4): `{ paths, setups }`, maps from the page's
 * path and the online test's id to the school year of the course that marks
 * it, the latest of several. It is no part of `paths` and `setups`: such a
 * page is not held. Whoever counts what a block is held by drops it on both
 * sides unless it is held all the same (`heldOf`). The date is not applied
 * to the mark, as it is not applied to what is done earlier.
 */
export function heldUntil(db, courses, date) {
  const paths = new Set();
  const setups = new Set();
  const entries = db.prepare("SELECT DISTINCT path, setup_id FROM plan_entry WHERE course_id = ? AND held_by IS NOT NULL AND date <= ? AND (path IS NOT NULL OR setup_id IS NOT NULL)");
  const earlier = hasDoneEarlier(db) ? db.prepare("SELECT path, setup_id FROM course_done_earlier WHERE course_id = ?") : null;
  const planned = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'course_planned'").get()
    ? db.prepare("SELECT DISTINCT p.setup_id FROM course_planned p JOIN sitting s ON s.test_id = p.test_id WHERE p.course_id = ? AND p.setup_id IS NOT NULL AND substr(s.opens_at, 1, 10) <= ?")
    : null;
  const skipped = hasNotDone(db) ? db.prepare("SELECT path, setup_id FROM course_not_done WHERE course_id = ?") : null;
  const notDone = { paths: new Map(), setups: new Map() };
  for (const course of courses) {
    for (const row of [...entries.all(course.id, date), ...(earlier?.all(course.id) ?? [])]) {
      if (row.path !== null) paths.add(row.path);
      else if (row.setup_id !== null) setups.add(row.setup_id);
    }
    for (const row of planned?.all(course.id, date) ?? []) setups.add(row.setup_id);
    for (const row of skipped?.all(course.id) ?? []) {
      if (row.path !== null) notDone.paths.set(row.path, course.year?.name ?? null);
      else if (row.setup_id !== null) notDone.setups.set(row.setup_id, course.year?.name ?? null);
    }
  }
  return { paths, setups, notDone };
}

/**
 * What of a block's pages and online tests `list` (`heldItemsOf`) the class
 * held, by `held` (`heldUntil`): `{ done, total, notDone }`.
 *
 * A page a course of the class marks as not done, on purpose, and that the
 * class did not hold all the same counts on neither side (`course-not-done`,
 * design 4): it is out of `total`, and `notDone` names it, `[{ path,
 * setupId, title, year }]` with the school year of the course that marks
 * it. A lesson that holds the page, and "done earlier" in another year's
 * course, win over the mark. This is the one place that says so: the board
 * and the comparison of a takeover both count through it.
 */
export function heldOf(db, list, held) {
  const isHeld = (item) => (item.path !== null ? held.paths.has(item.path) : held.setups.has(item.setupId));
  const yearOf = (item) => (item.path !== null ? held.notDone?.paths.get(item.path) : held.notDone?.setups.get(item.setupId));
  const notDone = list.filter((item) => !isHeld(item) && yearOf(item) !== undefined);
  const counted = list.filter((item) => !notDone.includes(item));
  return {
    done: counted.filter(isHeld).length,
    total: counted.length,
    notDone: notDone.map((item) => ({ path: item.path, setupId: item.setupId, title: pageTitle(db, item), year: yearOf(item) })),
  };
}

/**
 * The pages and online tests of each block of a curriculum that line
 * `lineId` uses, or with null the school's standard (`block-page-offers`,
 * design 5, `itemUseOf`), each once per block: a map from the block's id to
 * `[{ path, setupId }]`. What a block is held by: a page the line does not
 * use counts on neither side. With `every` it is all of them, whatever the
 * line uses: whether a class has begun a block at all.
 */
export function heldItemsOf(db, curriculumId, lineId = null, { every = false } = {}) {
  return new Map([...itemUseOf(db, curriculumId, lineId)].map(([blockId, list]) => [blockId, list.filter((item) => every || item.used).map(({ path, setupId }) => ({ path, setupId }))]));
}

/** A filling's state: `all`, or `open` once the block's semester is over for the class, else `some` or `none`. */
const stateOf = (done, total, over) => (done === total ? "all" : over ? "open" : done > 0 ? "some" : "none");

/** A line as the board names it: `lineView` with its owners by name (`{ username, name }`) from the directory `people`. */
const namedLine = (line, people) => (line ? { ...line, owners: namedOwners(line.owners, people) } : null);

/**
 * One subject of the board: the curriculum's blocks with both places, its
 * legal competences and the competences of the layer shown - `lineId`, a
 * line's or a class's copy's, null for the school's standard, which holds
 * none -, each competence with the blocks that cover it and the semester it
 * stands in in the row of competences. `regulation`, `{ id, from, until }`,
 * is the one told: that of the line `lineId`, without one the one that holds
 * for classes that started in `entry`. `lines` are the lines of that latter
 * regulation, which alone a class of that year can choose, and
 * `defaultLineId` the one it follows when it chose none. With `key`
 * (`{ years, date, cohort }`, a class's board) each block says what is held
 * and assessed by the date.
 *
 * `blocks` are those the layer teaches (`subject-blocks`): the blocks of the
 * school's standard it does not leave out, and the offered blocks it takes,
 * each saying `offered`. `left` are the blocks of the standard the layer
 * leaves out, which the board marks where the school has them, and `offers`
 * the offered blocks it does not take, which stand in the subject's tray: on
 * the school's standard every offered block. Each is told as a block is,
 * with `used: false`. `missing` are the competences no block the layer uses
 * covers (`missingOf`); each of them says so among `competences` too, with
 * the blocks that would cover it. `floor` counts the legal competences below
 * the floor in the layer (`floorCountsOfLine`), null for the school's
 * standard.
 */
function subjectOf(db, subject, lineId, key, entry, familyOf, people) {
  const id = subject.curriculumId;
  const holds = regulationFor(db, id, entry);
  const line = lineId === null || lineId === undefined ? null : lineRow(db, lineId);
  const { id: regulationId, from, until } = line ? regulationsOf(db, id).find((each) => each.id === (line.regulation_id ?? null)) : holds;
  const places = placesOf(db, id, lineId);
  const competences = hasCompetences(db) ? competencesOf(db, id, lineId) : [];
  const legalCompetences = !hasCompetences(db) ? [] : line ? legalCompetencesOfLine(db, line.id) : legalCompetencesOf(db, regulationId);
  const carriers = competences.length > 0 ? carriersOf(db, id, lineId) : new Map();
  const covers = competences.length > 0 ? coversOf(db, lineId) : new Map();
  const count = db.prepare("SELECT COUNT(*) AS n FROM curriculum_item WHERE block_id = ? AND kind <> 'divider'");

  let held = null;
  let assessed = null;
  let items = null;
  if (key) {
    const courses = coursesOfCohort(db, key.cohort, id);
    held = heldUntil(db, courses, key.date);
    // What the line shown uses: in a semester an earlier line shows, this is called with that line (`block-page-offers`, design 5).
    items = heldItemsOf(db, id, lineId);
    assessed = new Set();
    // Read by the line shown: a stretch that ended is told by its own links, whatever line its courses read today (line-takeover design 7).
    for (const course of courses) for (const competenceId of assessedUntil(db, lineId === null || lineId === undefined ? course : { ...course, lineId }, key.date, competences)) assessed.add(competenceId);
  }

  const told = [...places.values()]
    .sort((a, b) => columnOf(a) - columnOf(b) || Number(a.moved) - Number(b.moved) || Number(a.offered) - Number(b.offered) || columnOf(a.school) - columnOf(b.school) || a.position - b.position || a.id - b.id)
    .map((place) => {
      const carries = covers.get(place.id) ?? [];
      const block = {
        id: place.id,
        title: place.title,
        grade: place.grade,
        semester: place.semester,
        school: place.school,
        moved: place.moved,
        offered: place.offered,
        used: place.used,
        ...(place.moved || place.taken ? { by: place.by, at: place.at } : {}),
        // A grade the programme names no lessons of the subject for: the block stands outside the table of lessons.
        outside: (subject.lessons[place.grade - 1] ?? 0) === 0,
        items: count.get(place.id).n,
        competences: carries,
      };
      if (key) {
        const over = afterSemester(key.years, place, key.date);
        // Without what the class did not do on purpose (`course-not-done`): a block with nothing left has no filling.
        const { done, total, notDone } = heldOf(db, items.get(place.id) ?? [], held);
        block.held = { done, total, state: total === 0 ? "empty" : stateOf(done, total, over) };
        block.notDone = notDone;
        const marked = carries.filter((competenceId) => assessed.has(competenceId)).length;
        block.assessed = carries.length === 0 ? null : { done: marked, total: carries.length, state: stateOf(marked, carries.length, over) };
      }
      return block;
    });
  const blocks = told.filter((block) => block.used);
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const missing = competences.length > 0 ? missingOf(db, id, lineId) : [];
  const missingBy = new Map(missing.map((each) => [each.id, each.blocks]));
  return {
    curriculumId: id,
    name: subject.name,
    fullName: subject.fullName,
    family: familyOf(subject.name),
    lessons: subject.lessons,
    lineId: lineId ?? null,
    regulation: { id: regulationId, from, until },
    lines: linesOf(db, id, holds.id).map((each) => namedLine(each, people)),
    defaultLineId: holds.defaultLineId,
    blocks,
    left: told.filter((block) => !block.used && !block.offered),
    offers: told.filter((block) => !block.used && block.offered),
    missing,
    // What is below the floor in the layer shown (`legal-competence-floor`); the school's standard holds no competence and is held to none.
    floor: floorCountsOfLine(db, id, lineId),
    legalCompetences,
    competences: competences.map((competence) => {
      const blockIds = carriers.get(competence.id) ?? [];
      // Of the blocks that cover it, the first in the grade it is taught in, else the first of all; without one the first semester of that grade.
      const carrier = blockIds.map((blockId) => byId.get(blockId)).find((block) => block.grade === competence.taughtGrade) ?? byId.get(blockIds[0]) ?? null;
      // One that only blocks cover that the layer does not use stands under the semester it is taught in, and says which blocks those are.
      const unused = missingBy.get(competence.id) ?? null;
      const fallback = { grade: competence.taughtGrade, semester: unused ? (competence.semester ?? 1) : 1 };
      return { ...competence, blocks: blockIds, place: carrier ? { grade: carrier.grade, semester: carrier.semester } : fallback, ...(unused ? { missing: true, missingBlocks: unused } : {}), ...(key ? { assessed: assessed.has(competence.id) } : {}) };
    }),
  };
}

// ------------------------------------------------- the stretches on the board

/** The last day of the semester `place` for the class: by the school year's dates, or by its years where the instance holds none (as `afterSemester`). */
function lastDayOf(years, { grade, semester }) {
  const year = years.find((each) => each.grade === grade);
  if (!year) return null;
  if (year.yearId !== null) return semester === 1 ? dayBefore(year.summerStartsOn) : year.endsOn;
  return `${year.start + 1}-${semester === 1 ? "02-15" : "07-15"}`;
}

/**
 * The stretch a semester of a class's board is drawn by (`class-curriculum`,
 * "The board of a class shows each semester by the line that held in it",
 * line-takeover design 7): the one that held on the semester's last day, and
 * the stretch that holds today for the semester that runs today and every
 * later one. `stretches` as `stretchesOf` gives them.
 */
function stretchOfColumn(stretches, years, place, today) {
  const last = lastDayOf(years, place);
  if (last === null || last >= today) return stretches.at(-1);
  return stretches.findLast((stretch) => (stretch.from ?? "") <= last) ?? stretches[0];
}

/** How a stretch that ended is named on the board: `{ lineId, name, own, until, closedAt }`, `name` null for the class's own planning and for none. */
const pastLine = (stretch) => ({ lineId: stretch.lineId, name: stretch.name, own: stretch.own, until: stretch.until, closedAt: stretch.closedAt });

/**
 * The earlier line a semester of the board of the class over the years
 * `cohort` is drawn by in curriculum `curriculumId`, as `pastLine`, or null
 * for a semester drawn by the line that holds today: there nothing of an
 * earlier stretch is in the way of a change.
 */
export function pastColumnOf(db, cohort, curriculumId, place, today = viennaToday()) {
  const stretches = stretchesOf(db, cohort, curriculumId);
  if (stretches.length < 2 || !place) return null;
  const stretch = stretchOfColumn(stretches, yearsOfCohort(db, cohort), place, today);
  return stretch === stretches.at(-1) ? null : pastLine(stretch);
}

/**
 * Refuses a change of the class's planning in a semester an earlier line
 * draws (`class-curriculum`): moving a block into it or within it, taking or
 * leaving a block there, and changing what a block covers there. `place` is
 * the semester the write would touch. The refusal names the line and the day
 * its stretch ended, in `params` and as `until`.
 */
export function refusePastSemester(db, cohort, curriculumId, place, today = viennaToday()) {
  const past = pastColumnOf(db, cohort, curriculumId, place, today);
  if (!past) return;
  const error = new ConflictError(past.name === null ? "exam.errors.takeover.pastOwn" : "exam.errors.takeover.pastSemester", { name: past.name ?? "", date: dateParam(past.until) });
  error.until = past.until;
  throw error;
}

/**
 * A subject of a class's board, stitched from the class's stretches
 * (line-takeover design 7). `base` is the subject read in the line that
 * holds today (`subjectOf`), `history` the class's stretches. With one
 * stretch `base` is answered as it is. Else:
 *
 * - `blocks` and `left` are the base's, but for those that stand in a
 *   semester an earlier line draws: they are not drawn there;
 * - `open` are those of them the class has not held wholly, the blocks open
 *   from the takeover, `[{ id, title, grade, semester, held }]`;
 * - `past` are the bricks of the earlier lines: each line's blocks in the
 *   semesters it draws, held and assessed by that line's links, and in the
 *   semester a change falls in the earlier line's blocks of which something
 *   was held before the day, unless the line that holds today has them there
 *   itself (`inChange`). Each is told as a block is, with `ofLine`
 *   (`pastLine`); a block of the standard that line left out says `used:
 *   false`;
 * - `competences` keep the base's, each with `past: true` when its place is
 *   a semester an earlier line draws, and `pastCompetences` are the earlier
 *   lines' in the semesters they draw, each with `ofLine`;
 * - `pastColumns` are the semesters earlier lines draw, `[{ grade, semester,
 *   ...pastLine }]`, and `changes` the marks, `[{ date, place, from, to }]`:
 *   the day of each change, where it stands (`placeOfDate`) and the names of
 *   the two lines, null for the class's own planning.
 */
function stitched(db, subject, base, history, key, today, familyOf, people) {
  if (history.length < 2) return base;
  const current = history.at(-1);
  const drawnBy = (place) => stretchOfColumn(history, key.years, place, today);
  const isPast = (place) => drawnBy(place) !== current;
  const read = new Map();
  const subjectIn = (stretch) => {
    if (!read.has(stretch.lineId)) read.set(stretch.lineId, subjectOf(db, subject, stretch.lineId, key, key.cohort.entry, familyOf, people));
    return read.get(stretch.lineId);
  };
  const past = [];
  const pastCompetences = [];
  const pastColumns = [];
  for (const grade of boardGrades) {
    for (const semester of [1, 2]) {
      const stretch = drawnBy({ grade, semester });
      if (stretch === current) continue;
      const told = pastLine(stretch);
      pastColumns.push({ grade, semester, ...told });
      const theirs = subjectIn(stretch);
      for (const block of [...theirs.blocks, ...theirs.left]) if (block.grade === grade && block.semester === semester) past.push({ ...block, ofLine: told });
      for (const competence of theirs.competences) if (competence.place.grade === grade && competence.place.semester === semester) pastCompetences.push({ ...competence, ofLine: told });
    }
  }
  // The semester a change falls in: what the earlier line had there and the class had begun before the day.
  const changes = [];
  const courses = coursesOfCohort(db, key.cohort, subject.curriculumId);
  // Begun at all, by any page of the block: also by an offer the earlier line did not take.
  const items = heldItemsOf(db, subject.curriculumId, null, { every: true });
  for (let index = 1; index < history.length; index += 1) {
    const [before, after] = [history[index - 1], history[index]];
    const place = placeOfDate(key.years, after.from);
    changes.push({ date: after.from, place, from: before.own ? null : before.name, to: after.own ? null : after.name });
    if (!place || isPast(place)) continue;
    const begun = heldUntil(db, courses, dayBefore(after.from));
    const started = (block) => (items.get(block.id) ?? []).some((item) => (item.path !== null ? begun.paths.has(item.path) : begun.setups.has(item.setupId)));
    const here = new Set(base.blocks.filter((block) => block.grade === place.grade && block.semester === place.semester).map((block) => block.id));
    for (const block of subjectIn(before).blocks) {
      if (block.grade !== place.grade || block.semester !== place.semester || here.has(block.id) || !started(block) || past.some((each) => each.id === block.id && each.inChange)) continue;
      past.push({ ...block, ofLine: pastLine(before), inChange: true });
    }
  }
  const hidden = base.blocks.filter(isPast);
  return {
    ...base,
    blocks: base.blocks.filter((block) => !isPast(block)),
    left: base.left.filter((block) => !isPast(block)),
    open: hidden.filter((block) => block.held && block.held.total > 0 && block.held.done < block.held.total).map(({ id, title, grade, semester, held }) => ({ id, title, grade, semester, held: { done: held.done, total: held.total } })),
    past,
    competences: base.competences.map((competence) => (isPast(competence.place) ? { ...competence, past: true } : competence)),
    pastCompetences,
    pastColumns,
    changes,
  };
}

/**
 * What a session may change on a board (class-curriculum design 7,
 * curriculum-lines design 6): `{ school, subjects }` - `school` whether it
 * changes the school's standard and the needs, an admin's alone; `subjects`
 * the ids of the curricula it changes in the layer shown. On the board of
 * the class `klass` (`{ id, cohort }`) those are all of them for an admin,
 * and for a teacher who sees the class those the timetable of the class's
 * current school year names them in. On the board of `line` (a row) it is
 * the line's curriculum, when the session may change the line
 * (`mayChangeLine`). On the school's standard there is none.
 */
export function layerRights(db, { admin, username, scope }, klass, curriculumIds, line = null) {
  if (line) return { school: admin, subjects: mayChangeLine(db, { admin, username, scope }, line) ? [line.curriculum_id] : [] };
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
 * The ranges of starting years a board of programme `programmeId` can be
 * shown for (`rangesOf`), for a line (its row) those of them in which its
 * regulation holds and the table holds its subject.
 */
export function boardRanges(db, programmeId, line = null) {
  const ranges = rangesOf(db, programmeId);
  if (!line) return ranges;
  const years = yearsOfLine(db, line);
  return ranges.filter((range) => overlaps(range, years) && subjectsOfTable(db, tableFor(db, programmeId, yearWithin(db, range)).id).some((subject) => subject.curriculumId === line.curriculum_id));
}

/**
 * The board of programme `programmeId`: for the school's standard, with
 * `lineId` for that line (whose curriculum has to be a subject of the
 * programme), or with `classId` for that class (which has to belong to the
 * programme). The school's standard and a line are shown for one range of
 * starting years (`boardRanges`): the one the year `from` lies in, without it
 * the one of the classes that start in the current school year, and for a
 * line the nearest to it in which the line holds.
 *
 * - `programme`, `programmes` (all, for the switch), `classes`, those of the
 *   programme in the current school year that `who.scope` sees, and `lines`,
 *   the lines of the programme's subjects, each with its `subject`;
 * - `ranges` and `range`, `{ from, until }` each, the ranges that can be
 *   chosen and the one shown; empty and null on a class's board and where
 *   there is one only;
 * - `shown`: `{ kind: "school" }`, `{ kind: "line", lineId, name,
 *   curriculumId, subject, owners, default, copiedFrom }`, or `{ kind:
 *   "class", classId, name, grade, cohort, years, today }` with the class's
 *   school year of each grade and where today stands (`placeOfDate`) or null;
 * - `date` and `line`, the key date and where it stands: a class's alone,
 *   null on the school's standard and on a line;
 * - `subjects` in the programme's order (`subjectOf`), each with `mine`,
 *   whether the session changes it in the layer shown. On the board of a
 *   class each also says `follows`, `{ line, chosen, own }` (`classLineOf`):
 *   the line the class follows there or its own copy, with `history`, its
 *   stretches (`stretchesOf`), and `proposed`, the lines of the teachers the
 *   timetable names (`proposedLines`). A class that changed its line from a
 *   day on is stitched from its stretches (`stitched`): `past`,
 *   `pastCompetences`, `pastColumns`, `changes` and `open`;
 * - `needs`, `[{ blockId, needsId }]` of the programme's blocks, and `states`,
 *   which of them stand before what they need or in the same semester, and
 *   which blocks the layer uses need one it does not use, for the layer
 *   shown (`needStates`);
 * - `may`: `{ school, subjects }` (`layerRights`).
 *
 * `who` is `{ admin, username, scope }`. `date` is the key date of a class's
 * board, today without one. `people` is the directory, for the owners' names.
 */
export function boardOf(db, { programmeId, classId = null, lineId = null, date = null, from = null }, who, { clock, people = null } = {}) {
  const klass = classId === null || classId === undefined ? null : boardClass(db, classId);
  // A class the session does not see is answered like one that is not there.
  if (klass && !seesClass(who.scope, klass.id)) throw new NotFoundError("exam.errors.classes.noClass", { id: classId });
  const whole = getProgramme(db, klass ? klass.programme.id : programmeId, who.scope);
  if (klass && programmeId !== null && programmeId !== undefined && programmeId !== klass.programme.id) throw new NotFoundError("exam.errors.programmes.none");
  const line = klass || lineId === null || lineId === undefined ? null : lineRow(db, lineId);
  // A line of a subject the programme does not hold, and a class's copy, which is read through its class, are none here.
  if (line && (line.name === null || !whole.subjects.some((subject) => subject.curriculumId === line.curriculum_id))) throw new NotFoundError("exam.errors.lines.none");
  const ranges = klass ? [] : boardRanges(db, whole.id, line);
  const range = klass ? null : rangeAt(ranges, from ?? startingNow(db));
  // A line whose regulation holds for no class the subject is taught in is not on this programme's board.
  if (!klass && !range) throw new NotFoundError("exam.errors.lines.none");
  const entry = klass ? klass.cohort.entry : yearWithin(db, range);
  const programme = getProgramme(db, whole.id, who.scope, { entry });
  const curriculumIds = programme.subjects.map((subject) => subject.curriculumId);
  const today = viennaToday(clock ? clock() : undefined);
  const years = klass ? yearsOfCohort(db, klass.cohort) : null;
  const keyDate = klass ? (date ?? today) : null;
  const key = klass ? { years, date: keyDate, cohort: klass.cohort } : null;
  const familyOf = subjectFamilies(db);
  const may = layerRights(db, who, klass, curriculumIds, line);
  const subjects = programme.subjects.map((subject) => {
    const follows = klass ? classLineOf(db, klass.cohort, subject.curriculumId, today) : null;
    const layer = klass ? (follows.line?.id ?? null) : line && line.curriculum_id === subject.curriculumId ? line.id : null;
    const base = subjectOf(db, subject, layer, key, entry, familyOf, people);
    return {
      ...(klass ? stitched(db, subject, base, follows.history, key, today, familyOf, people) : base),
      mine: may.subjects.includes(subject.curriculumId),
      ...(klass ? { follows: { ...follows, line: namedLine(follows.line, people) }, proposed: proposedLines(db, klass.cohort, subject.curriculumId).map((each) => namedLine(each, people)) } : {}),
    };
  });
  // Every block of the programme's subjects with its place in the layer shown and whether the layer uses it.
  const places = new Map(subjects.flatMap((subject) => [...subject.blocks, ...subject.left, ...subject.offers].map((block) => [block.id, block])));
  const needs = needsOf(db, curriculumIds);
  // A need of a block for one outside the programme's subjects is listed, and stands nowhere on this board.
  const titles = db.prepare("SELECT b.title, c.name FROM curriculum_block b JOIN curriculum c ON c.id = b.curriculum_id WHERE b.id = ?");
  const outside = [...new Set(needs.flatMap((need) => [need.blockId, need.needsId]))].filter((id) => !places.has(id)).map((id) => ({ id, ...titles.get(id) }));
  const current = currentYear(db);
  const shownLine = line ? namedLine(lineView(db, line), people) : null;
  return {
    programme: { id: programme.id, name: programme.name, code: programme.code, source: programme.source },
    programmes: listProgrammes(db).map(({ id, name, code }) => ({ id, name, code })),
    classes: programme.classes.map(({ id, name, grade }) => ({ id, name, grade })),
    ...(ranges.length > 1 ? { ranges, range } : { ranges: [], range: null }),
    lines: subjects.flatMap((subject) => subject.lines.map((each) => ({ ...each, subject: subject.name }))),
    shown: klass
      ? { kind: "class", classId: klass.id, name: klass.name, grade: klass.grade, cohort: klass.cohort, years, today: placeOfDate(years, today), currentYear: current && klass.year.id === current.id }
      : shownLine
        ? { kind: "line", lineId: shownLine.id, name: shownLine.name, curriculumId: shownLine.curriculumId, subject: subjects.find((subject) => subject.curriculumId === shownLine.curriculumId).name, owners: shownLine.owners, default: shownLine.default, copiedFrom: shownLine.copiedFrom }
        : { kind: "school" },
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
 * lines back the departures the move took away by landing on their place
 * (migration 068). Refused once the block was moved again or is gone.
 */
export function withSchoolMove(db, blockId, change) {
  const read = () => db.prepare("SELECT grade, semester, position FROM curriculum_block WHERE id = ?").get(blockId) ?? null;
  const before = read();
  const departures = db.prepare("SELECT * FROM line_block WHERE block_id = ?").all(blockId).map((row) => ({ ...row }));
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
        const put = db.prepare("INSERT OR IGNORE INTO line_block (line_id, block_id, grade, semester, by, at) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM line WHERE id = ?)");
        for (const row of departures) if (row.grade !== before.grade || row.semester !== before.semester) put.run(row.line_id, row.block_id, row.grade, row.semester, row.by, row.at, row.line_id);
      });
    },
  };
}
