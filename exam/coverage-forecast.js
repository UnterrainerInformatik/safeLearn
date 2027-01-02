/**
 * The coverage forecast (`coverage-forecast`, German Prognose der Abdeckung):
 * which legal competences a class covers by the end of the current school
 * year, per subject, from its line, its lesson log and its lesson plan.
 *
 * Named apart from `exam/forecast.js`: that is the lesson plan
 * (Stoffplanung), whose code name is "forecast". This module reads what the
 * lesson plan puts onto the coming lessons (`comingOf` in `exam/plan.js`) and
 * says what follows for the legal competences.
 *
 * One derivation for every reader (design 1): the page Coverage of a
 * programme, the subject's sheet on a class's board, the notice in the lesson
 * log and the MCP tool `check_coverage_forecast`. It is told by today, stored
 * nowhere, and reading it writes nothing. It refuses nothing.
 *
 * Each legal competence of this year is in the first state that holds:
 *
 * - `covered`: one of its competences is assessed, or covered earlier;
 * - `toAssess`: something of it is taught, or planned in a coming lesson;
 * - `noForecast`: a course of the class chose no lesson plan, or the instance
 *   has no periods, so nothing can be said about what is still to come;
 * - `notTaught`: none of these. This is the warning, and per block it says
 *   why (`reasonOf`).
 *
 * The legal competences are those of the regulation the class's line belongs
 * to; what was held or assessed under another regulation counts for the
 * counterpart (`counterpartsIn` in `exam/regulations.js`).
 *
 * How it stands to its neighbours: the floor (`exam/floor.js`) checks the
 * plan of a line and not a class, and what is below it is not told here; the
 * board's fillings follow a key date and count pages, the forecast is always
 * today's and asks for one page of a block (design 3); the gradebook's
 * coverage counts how many competences are assessed, here one is enough.
 */

import { coursesOfCohort, heldItemsOf, heldUntil } from "./class-board.js";
import { cohortOf, currentYear, getCourse, gradeOfClass, NotFoundError, now, programmeOfClass, viennaToday } from "./classes.js";
import { competencesOfCourse, coveredEarlier, coversOf, legalCompetencesOfLine, owed } from "./competences.js";
import { courseScope } from "./course-scope.js";
import { stillAssessing } from "./gradebook.js";
import { lineIdOfCourse, lineRow } from "./lines.js";
import { comingOf } from "./plan.js";
import { doneEarlier } from "./planned-setup.js";
import { getProgramme } from "./programmes.js";
import { counterpartsIn, entryOfClass } from "./regulations.js";
import { subjectFamilies } from "./subject-colours.js";
import { assessedOverStretches } from "./takeover.js";

/** Whether `items` (`{ paths, setups }`, as sets or maps) holds a block's page or online test. */
const holds = (items, { path, setupId }) => (path !== null ? items.paths.has(path) : items.setups.has(setupId));

/**
 * The legal competences that are of the year of `course` (design 5), read by
 * the line that holds for it: a map from a legal competence's id to `{ owed,
 * blocks }` - `owed` the competences under it the course owes, `blocks` the
 * ids of the blocks its class is taught that year that cover any competence
 * under it. Of the year are those under which the course owes a competence
 * that such a block covers: `owed` alone would bring in one whose blocks all
 * stand in another grade, and the blocks alone one that another grade
 * teaches. What is below the floor is carried by no block and so not here.
 *
 * `competences`, `covers`, `scope` and `items` (the pages and online tests
 * the line uses per block) are answered beside it, for the caller to go on.
 */
function ofTheYear(db, course) {
  const lineId = lineIdOfCourse(db, course);
  const competences = competencesOfCourse(db, course);
  const scope = courseScope(db, course);
  const covers = coversOf(db, lineId);
  const legalIdOf = new Map(competences.map((competence) => [competence.id, competence.legalId]));
  const blocksOf = new Map();
  const taught = new Set();
  for (const blockId of scope.places.keys()) {
    if (!scope.blockIds.has(blockId)) continue;
    for (const id of covers.get(blockId) ?? []) {
      taught.add(id);
      const legalId = legalIdOf.get(id) ?? null;
      if (legalId !== null) blocksOf.set(legalId, (blocksOf.get(legalId) ?? new Set()).add(blockId));
    }
  }
  const owes = owed(db, course, competences, scope);
  const legal = new Map();
  for (const competence of competences) {
    if (competence.legalId === null || !owes.has(competence.id) || !taught.has(competence.id)) continue;
    legal.set(competence.legalId, { owed: [], blocks: [...blocksOf.get(competence.legalId)] });
  }
  for (const competence of competences) if (owes.has(competence.id)) legal.get(competence.legalId)?.owed.push(competence);
  // A course without a grade is shown the school's standard (`courseScope`), whatever its class's line.
  return { lineId, competences, covers, scope, legalIdOf, legal, items: heldItemsOf(db, course.curriculumId, scope.whole ? null : lineId) };
}

/**
 * Why nothing of a block is taught any more: `{ reason, semesters }`, the
 * first that holds - `noRoom` with the semesters in which it finds no lesson,
 * `over` (past, and not marked as held), `notDone` (every page and online
 * test of it is marked as not done, on purpose), `notPlanned`. `coming` are
 * the answers of `comingOf`, one per course of the class.
 */
function reasonOf(items, coming, notDone) {
  const inAny = (pick) => coming.some((each) => items.some((item) => holds(pick(each), item)));
  const semesters = [1, 2].filter((semester) => inAny((each) => each.noRoom[semester]));
  if (semesters.length > 0) return { reason: "noRoom", semesters };
  if (inAny((each) => each.over)) return { reason: "over" };
  if (items.length > 0 && items.every((item) => holds(notDone, item))) return { reason: "notDone" };
  return { reason: "notPlanned" };
}

/**
 * The legal competences open from earlier years (`coverage-forecast`, "What
 * is open from earlier years stands apart"): those of the year of an earlier
 * course of the class, each read by its own line, that are not of this year
 * and not in `covered`. `{ earlier, unknownGrades }`:
 *
 * - `earlier`: a map from the id to `{ year, taught }`, the school year's
 *   name and whether something of it was held then; of several years the last
 *   in which something was taught, else the last;
 * `counterpart` translates a legal competence of an earlier line's regulation
 * into the one told (`counterpartsIn`); one without a counterpart is told
 * nowhere here.
 *
 * - `unknownGrades`: the grades below the class's in which its line teaches
 *   something that covers a competence and for which the instance holds no
 *   course of the class in the curriculum.
 */
function openFromEarlier(db, course, all, here, covered, counterpart) {
  const earlier = new Map();
  const before = all.filter((each) => each.year.startsOn < course.year.startsOn);
  for (const each of before) {
    const then = ofTheYear(db, each);
    const held = heldUntil(db, [each], each.year.endsOn);
    for (const [legalId, { blocks }] of then.legal) {
      const id = counterpart(legalId);
      if (id === null || here.legal.has(id) || covered.has(id)) continue;
      const taught = blocks.some((blockId) => (then.items.get(blockId) ?? []).some((item) => holds(held, item)));
      if (taught || !earlier.get(id)?.taught) earlier.set(id, { year: each.year.name, taught });
    }
  }
  const known = new Set(before.map((each) => each.grade));
  const grades = new Set();
  for (const [blockId, place] of here.scope.places) if (place.used && place.grade < (course.grade ?? 0) && (here.covers.get(blockId) ?? []).length > 0) grades.add(place.grade);
  return { earlier, unknownGrades: [...grades].filter((grade) => !known.has(grade)).sort((a, b) => a - b) };
}

/**
 * The forecast of one subject of a class: `courses` are the class's courses
 * that use curriculum `curriculumId`, told as one (design 6). Null when there
 * is nothing to forecast: the class follows no line there, or no legal
 * competence is of this year or open from an earlier one.
 */
function subjectForecast(db, courses, { periods, at, today }) {
  const [course] = courses;
  const { curriculumId } = course;
  const here = ofTheYear(db, course);
  if (here.lineId === null) return null;

  // A class without a grade is no class over the years: its courses are read alone, by their own line (design 4).
  const all = course.cohort ? coursesOfCohort(db, course.cohort, curriculumId) : courses;
  const stretches = course.cohort ? undefined : [{ from: null, until: null, lineId: here.lineId, own: false, name: null }];
  // Everything is told by the regulation of the line that holds for the class (`regulations`).
  const counterpart = counterpartsIn(db, curriculumId, lineRow(db, here.lineId).regulation_id);
  const assessed = new Set();
  const covered = new Set();
  const cover = (id, legalId) => {
    assessed.add(id);
    const here = counterpart(legalId);
    if (here !== null) covered.add(here);
  };
  for (const each of assessedOverStretches(db, course.cohort, curriculumId, today, { courses: all, ...(stretches ? { stretches } : {}) }).values()) if (each.assessed) cover(each.id, each.legalId);
  for (const each of all) {
    // Few courses did anything earlier: what it takes to read it is asked for those alone.
    if (!doneEarlier(db, each.id).any) continue;
    const competences = competencesOfCourse(db, each);
    const legalIdOf = new Map(competences.map((competence) => [competence.id, competence.legalId]));
    for (const id of coveredEarlier(db, each, competences)) cover(id, legalIdOf.get(id));
  }

  const held = heldUntil(db, all, today);
  const coming = courses.map((each) => comingOf(db, each, periods, { at }));
  const assessing = new Set(courses.flatMap((each) => [...stillAssessing(db, each, today, here.competences)]).map((id) => here.legalIdOf.get(id)));
  const inHand = (item) => holds(held, item) || coming.some((each) => holds(each.planned, item));
  const blind = periods.length === 0 || courses.some((each) => !each.forecast);

  const counts = { covered: 0, toAssess: 0, noForecast: 0, notTaught: 0, earlier: 0 };
  const named = legalCompetencesOfLine(db, here.lineId).map(({ id, number, name, grade }) => ({ id, number, name, grade }));
  const legal = named
    .filter(({ id }) => here.legal.has(id))
    .map((each) => {
      const { owed: owes, blocks } = here.legal.get(each.id);
      const going = assessing.has(each.id) || blocks.some((blockId) => (here.items.get(blockId) ?? []).some(inHand));
      const state = covered.has(each.id) ? "covered" : going ? "toAssess" : blind ? "noForecast" : "notTaught";
      counts[state] += 1;
      const told = { ...each, state, notAssessed: owes.filter((competence) => !assessed.has(competence.id)).map(({ id, label, name }) => ({ id, label, name })) };
      if (state !== "notTaught") return told;
      const placed = (blockId) => {
        const { id, title, grade, semester } = here.scope.places.get(blockId);
        return { id, title, grade, semester };
      };
      const later = [...here.scope.places.values()].filter((place) => place.used && course.grade !== null && place.grade > course.grade && (here.covers.get(place.id) ?? []).some((id) => here.legalIdOf.get(id) === each.id));
      return { ...told, blocks: blocks.map((blockId) => ({ ...placed(blockId), ...reasonOf(here.items.get(blockId) ?? [], coming, held.notDone) })), later: later.map((place) => placed(place.id)) };
    });

  const { earlier: open, unknownGrades } = openFromEarlier(db, course, all, here, covered, counterpart);
  const earlier = named.filter(({ id }) => open.has(id)).map((each) => ({ ...each, ...open.get(each.id) }));
  counts.earlier = earlier.length;
  if (legal.length === 0 && earlier.length === 0) return null;
  return {
    curriculumId,
    name: course.curriculum.name,
    fullName: db.prepare("SELECT full_name FROM curriculum WHERE id = ?").get(curriculumId)?.full_name ?? "",
    courses: courses.map((each, index) => ({ id: each.id, subject: each.subject, lessonPlan: each.forecast ? { id: each.forecast.id, name: each.forecast.name } : null, lessonsLeft: coming[index].lessonsLeft })),
    legal,
    earlier,
    unknownGrades,
    counts,
  };
}

/**
 * The coverage forecast of class `classId`: `{ classId, name, grade,
 * current, subjects }`. `current` says whether the class is of the current
 * school year and that year is open; of any other class nothing is forecast
 * and `subjects` is empty. With `curriculumId` only that subject is told.
 *
 * `subjects` are the curricula the class's courses use for which there is
 * something to forecast, in the order of the programme's table of lessons and
 * those outside it at the end (`onBoard: false`: the class's board does not
 * hold them), each:
 *
 * - `curriculumId`, `name`, `fullName`, `family` (its colour);
 * - `courses`: `[{ id, subject, lessonPlan: { id, name } | null, lessonsLeft
 *   }]`, `lessonsLeft` the lessons that still take place until the end of the
 *   school year, null without configured periods;
 * - `legal`: the legal competences of this year, `[{ id, number, name, grade,
 *   state, notAssessed }]`, `notAssessed` the competences owed under it that
 *   are not assessed, `[{ id, label, name }]`. One `notTaught` also carries
 *   `blocks`, the blocks of this year that cover it with the reason, `[{ id,
 *   title, grade, semester, reason, semesters }]`, and `later`, the blocks of
 *   later grades of the class that cover it too;
 * - `earlier`: those open from earlier years, `[{ id, number, name, grade,
 *   year, taught }]`, and `unknownGrades`, the grades nothing is known of;
 * - `counts`: how many are in each state, and `earlier`.
 *
 * `periods` are the school's, `at` is now. Who may ask is decided by the
 * routes and the MCP tools: the teachers who see the class, and no student.
 */
export function forecastOfClass(db, classId, { curriculumId = null, periods = [], at = now(), familyOf = subjectFamilies(db) } = {}) {
  const row = Number.isInteger(classId) ? db.prepare("SELECT * FROM class WHERE id = ?").get(classId) : null;
  if (!row) throw new NotFoundError("exam.errors.classes.noClass", { id: classId });
  const year = currentYear(db);
  const current = year !== null && year.id === row.school_year_id && !year.closed;
  const courses = db.prepare("SELECT id FROM course WHERE class_id = ? AND curriculum_id IS NOT NULL ORDER BY id").all(classId).map((each) => getCourse(db, each.id));
  const answer = { classId: row.id, name: row.name, grade: gradeOfClass(row.name), current, subjects: [] };
  if (!current) return answer;
  const programme = programmeOfClass(db, row.name);
  // The table of lessons that holds for the class (`regulations`).
  const places = programme ? getProgramme(db, programme.id, null, { entry: entryOfClass(cohortOf(row.name, year), year) }).subjects.map((subject) => subject.curriculumId) : [];
  const byCurriculum = new Map();
  for (const course of courses) if (curriculumId === null || course.curriculumId === curriculumId) byCurriculum.set(course.curriculumId, [...(byCurriculum.get(course.curriculumId) ?? []), course]);
  const today = viennaToday(at);
  const rank = (id) => (places.includes(id) ? places.indexOf(id) : places.length);
  answer.subjects = [...byCurriculum.values()]
    .map((each) => subjectForecast(db, each, { periods, at, today }))
    .filter(Boolean)
    .map((subject) => ({ ...subject, family: familyOf(subject.name), onBoard: places.includes(subject.curriculumId) }))
    .sort((a, b) => rank(a.curriculumId) - rank(b.curriculumId) || a.name.localeCompare(b.name, "de", { sensitivity: "base" }));
  return answer;
}

/**
 * The coverage forecast over the classes of programme `programmeId` in the
 * current school year that `who.scope` sees, by name: `{ classes, summary }`,
 * each class as `forecastOfClass` answers it. `summary` is `{ classes,
 * courses }`: how many classes have a legal competence that is not taught any
 * more, and how many courses have no forecast, because they chose no lesson
 * plan or the instance has no periods. A class the session does not see is in
 * neither.
 */
export function forecastOfProgramme(db, programmeId, who = null, { periods = [], at = now() } = {}) {
  const programme = getProgramme(db, programmeId, who?.scope ?? null);
  const familyOf = subjectFamilies(db);
  const classes = programme.classes.map((klass) => forecastOfClass(db, klass.id, { periods, at, familyOf })).sort((a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" }));
  const subjects = classes.flatMap((klass) => klass.subjects);
  return {
    classes,
    summary: {
      classes: classes.filter((klass) => klass.subjects.some((subject) => subject.counts.notTaught > 0)).length,
      courses: subjects.flatMap((subject) => subject.courses).filter((course) => course.lessonPlan === null || periods.length === 0).length,
    },
  };
}
