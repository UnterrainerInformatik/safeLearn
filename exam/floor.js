/**
 * The floor "at least one competence per legal competence"
 * (`legal-competence-floor`): what is below it in a line, in the lines and
 * the classes' own plannings of a curriculum, and over all subjects of a
 * study programme.
 *
 * One derivation for every reader (design 1): the page Coverage of a
 * programme, the counter in the band of a curriculum's first page and in a
 * subject's sheet on the board, and the MCP tool `check_competence_floor` all
 * read `floorOfLine`, so they cannot disagree. Nothing is stored and nothing
 * is refused: the floor warns.
 *
 * A legal competence is in one of three states in a line:
 *
 * - **without a competence**: the line holds no competence under it;
 * - **not carried**: it holds competences under it and no block the line uses
 *   covers one of them there;
 * - **met**: a block the line uses covers at least one.
 *
 * "Not carried" is a statement about the legal competence (design 2). The
 * statements about one competence stay where they are: `uncarried` and
 * `missing` of the first page's `told` (`exam/curriculum.js`) and `missingOf`
 * (`exam/competences.js`). A legal competence with one carried competence and
 * three missing ones is met; the three are still told there.
 *
 * The legal competences checked are those of the line's regulation
 * (`regulations`, `exam/regulations.js`).
 *
 * The state follows from the line's competences and links alone: which pages
 * of a block a line takes, what a course marked as done earlier or as not
 * done, what was held and what was assessed do not change it.
 */

import { currentClassOf, lessonsIn } from "./class-curriculum.js";
import { NotFoundError, programmeCodeOfClass, seesClass } from "./classes.js";
import { carriersOf, competencesOf, legalCompetencesOf, legalCompetencesOfLine, missingOf } from "./competences.js";
import { followersOf, effectiveLineId, hasLines, lineView, linesOf, namedOwners } from "./lines.js";
import { getProgramme } from "./programmes.js";
import { regulationFor, regulationsOf } from "./regulations.js";
import { subjectFamilies } from "./subject-colours.js";

/** A legal competence as a finding names it. */
const legalOf = ({ id, number, name, grade }) => ({ id, number, name, grade });

/**
 * What is below the floor in line `lineId` of curriculum `curriculumId`, a
 * teachers' line or a class's copy: `{ withoutCompetence, notCarried }`, both
 * in the legal competences' order.
 *
 * - `withoutCompetence`: `[{ id, number, name, grade }]`, the legal
 *   competences under which the line holds no competence;
 * - `notCarried`: `[{ id, number, name, grade, competences }]`, those whose
 *   competences no block the line uses covers, `competences` as `[{ id,
 *   label, name, blocks }]` with `blocks` the ones that cover it and that the
 *   line does not use, `[{ id, title, reason }]` with `reason` `left` or
 *   `notTaken` (`missingOf`); empty for a competence no block covers yet.
 *
 * Every legal competence of the regulation the line belongs to
 * (`regulations`) counts, in every grade, and none of another. A competence
 * without a legal competence is no finding. Without a line, and for a line of
 * another curriculum, which holds no competence here, every legal competence
 * of the regulation that holds for the classes that start now is without one.
 */
export function floorOfLine(db, curriculumId, lineId, legalCompetences = legalCompetencesFor(db, curriculumId, lineId)) {
  const competences = competencesOf(db, curriculumId, lineId);
  const under = new Map();
  for (const competence of competences) if (competence.legalId !== null) under.set(competence.legalId, [...(under.get(competence.legalId) ?? []), competence]);
  const carriers = competences.length > 0 ? carriersOf(db, curriculumId, lineId) : new Map();
  const unused = new Map((competences.length > 0 ? missingOf(db, curriculumId, lineId) : []).map((each) => [each.id, each.blocks]));
  const withoutCompetence = [];
  const notCarried = [];
  for (const legal of legalCompetences) {
    const own = under.get(legal.id) ?? [];
    if (own.length === 0) withoutCompetence.push(legalOf(legal));
    else if (!own.some((competence) => carriers.has(competence.id))) notCarried.push({ ...legalOf(legal), competences: own.map(({ id, label, name }) => ({ id, label, name, blocks: unused.get(id) ?? [] })) });
  }
  return { withoutCompetence, notCarried };
}

/** The legal competences line `lineId` of curriculum `curriculumId` is held to; for none, and for a line of another curriculum, those of the regulation that holds now. */
function legalCompetencesFor(db, curriculumId, lineId) {
  const own = Number.isInteger(lineId) && db.prepare("SELECT 1 FROM line WHERE id = ? AND curriculum_id = ?").get(lineId, curriculumId) !== undefined;
  return own ? legalCompetencesOfLine(db, lineId) : legalCompetencesOf(db, regulationFor(db, curriculumId)?.id);
}

/** The two counts of a floor, as the counters say them: `{ withoutCompetence, notCarried }`. */
export const floorCounts = (floor) => ({ withoutCompetence: floor.withoutCompetence.length, notCarried: floor.notCarried.length });

/** The two counts of line `lineId`, or null without a line: what the first page's band and the board's sheet say. */
export function floorCountsOfLine(db, curriculumId, lineId) {
  if (lineId === null || lineId === undefined) return null;
  return floorCounts(floorOfLine(db, curriculumId, lineId));
}

/** Whether a floor holds a finding. */
export const belowFloor = (floor) => floor.withoutCompetence.length > 0 || floor.notCarried.length > 0;

/** A curriculum's row, or the refusal of one there is none of. */
function curriculumRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
  return row;
}

/**
 * The classes planned for themselves in curriculum `curriculumId` (design 3):
 * those whose own copy is the line that holds today and that have a class in
 * the current school year, as far as `scope` sees that class, and with
 * `code` only the classes of the programme with that code. `[{ classId,
 * name, lineId, regulationId, copiedFrom }]` by name, `copiedFrom` `{ id, name, gone }` of
 * the line the copy was made from, or null. A stretch that ended is history
 * and is not among them, nor is a class that has left the school.
 */
function ownPlannings(db, curriculumId, scope, code = null) {
  if (!hasLines(db)) return [];
  const found = [];
  for (const row of db.prepare("SELECT * FROM line WHERE curriculum_id = ? AND name IS NULL AND class_letters IS NOT NULL ORDER BY id").all(curriculumId)) {
    const cohort = { letters: row.class_letters, entry: row.class_entry };
    const klass = currentClassOf(db, cohort);
    if (!klass || !seesClass(scope, klass.id)) continue;
    if (code !== null && programmeCodeOfClass(klass.name) !== code) continue;
    if (effectiveLineId(db, cohort, curriculumId) !== row.id) continue;
    found.push({ classId: klass.id, name: klass.name, lineId: row.id, regulationId: row.regulation_id, copiedFrom: lineView(db, row).copiedFrom });
  }
  return found.sort((a, b) => a.name.localeCompare(b.name, "de", { sensitivity: "base" }));
}

/**
 * What is below the floor in curriculum `curriculumId`, over its teachers'
 * lines and the classes planned for themselves:
 *
 * `{ id, name, fullName, legalCompetences, hasLine, regulations, lines,
 * classes }` - `legalCompetences` the number of those of the regulation that
 * holds for the classes that start now, `hasLine` whether the curriculum
 * holds a teachers' line.
 *
 * - `regulations`: the curriculum's regulations (`regulations`), the newest
 *   first, each `{ id, from, until, legalCompetences, hasLine }`;
 * - `lines`: every teachers' line, those of the newest regulation first, and
 *   within one its default line first and the others by name, each `{ id,
 *   regulationId, name, owners, default, classes, followed,
 *   withoutCompetence, notCarried }`. `classes` are the classes that follow
 *   it (`followersOf`) as far as `who.scope` sees them, `[{ classId, name }]`;
 *   `followed` says whether any class follows it, whatever the session sees:
 *   whether a line is a draft does not depend on who looks.
 * - `classes`: the classes planned for themselves (`ownPlannings`), each
 *   `{ classId, name, lineId, regulationId, copiedFrom, withoutCompetence,
 *   notCarried }`.
 *
 * `who` is `{ scope }` (null for the module's own read, which sees every
 * class), `people` the directory for the owners' names, and `code` limits the
 * classes planned for themselves to those of one programme.
 */
export function floorOfCurriculum(db, curriculumId, who = null, { people = null, code = null } = {}) {
  const row = curriculumRow(db, curriculumId);
  const scope = who?.scope ?? null;
  const legal = new Map(regulationsOf(db, curriculumId).map((each) => [each.id, legalCompetencesOf(db, each.id)]));
  const teachers = linesOf(db, curriculumId);
  const regulations = regulationsOf(db, curriculumId)
    .map(({ id, from, until }) => ({ id, from, until, legalCompetences: legal.get(id).length, hasLine: teachers.some((line) => line.regulationId === id) }))
    .reverse();
  const order = regulations.map((each) => each.id);
  const lines = teachers
    .map((line) => {
      const followers = followersOf(db, line.id);
      return {
        id: line.id,
        regulationId: line.regulationId,
        name: line.name,
        owners: namedOwners(line.owners, people),
        default: line.default,
        classes: followers.filter((each) => each.classId !== null && seesClass(scope, each.classId)).map(({ classId, name }) => ({ classId, name })),
        followed: followers.length > 0,
        ...floorOfLine(db, curriculumId, line.id, legal.get(line.regulationId)),
      };
    })
    // `linesOf` answers by name; the default line of a regulation goes first.
    .sort((a, b) => order.indexOf(a.regulationId) - order.indexOf(b.regulationId) || Number(b.default) - Number(a.default));
  const classes = ownPlannings(db, curriculumId, scope, code).map((each) => ({ ...each, ...floorOfLine(db, curriculumId, each.lineId, legal.get(each.regulationId)) }));
  return { id: row.id, name: row.name, fullName: row.full_name ?? "", legalCompetences: legal.get(regulationFor(db, curriculumId).id).length, hasLine: teachers.length > 0, regulations, lines, classes };
}

/**
 * What is below the floor over all subjects of programme `programmeId`, those
 * of any of its tables of lessons, in the newest's order and those of an
 * older one alone last: `{ programme, subjects, summary }`.
 *
 * - `programme`: `{ id, name, code }`;
 * - `subjects`: each as `floorOfCurriculum` answers it, with the classes of
 *   this programme alone, `family` (its colour, `reader-course-colours`) and
 *   `lessons`, and every legal competence listed saying `outside`: whether
 *   no table of the programme that holds for classes of the regulation names
 *   lessons of the subject in the grade the regulation names for it;
 * - `summary`: `{ subjects, lines, classes, unfollowedLines }`, how many are
 *   below the floor - `lines` those a class follows, `unfollowedLines` the
 *   ones no class follows, counted apart, `classes` the classes planned for
 *   themselves, and `subjects` those with such a line or class. A line no
 *   class follows makes no subject one below the floor.
 */
export function floorOfProgramme(db, programmeId, who = null, { people = null } = {}) {
  const programme = getProgramme(db, programmeId, who?.scope ?? null);
  const familyOf = subjectFamilies(db);
  const summary = { subjects: 0, lines: 0, classes: 0, unfollowedLines: 0 };
  const subjects = programme.subjects.map((subject) => {
    const found = floorOfCurriculum(db, subject.curriculumId, who, { people, code: programme.code });
    const lessons = new Map(found.regulations.map((each) => [each.id, lessonsIn(db, programme.id, subject.curriculumId, each)]));
    const marked = (entry) => {
      const outside = (legal) => ({ ...legal, outside: (lessons.get(entry.regulationId)?.[legal.grade - 1] ?? 0) === 0 });
      return { ...entry, withoutCompetence: entry.withoutCompetence.map(outside), notCarried: entry.notCarried.map(outside) };
    };
    const lines = found.lines.map(marked);
    const classes = found.classes.map(marked);
    const taught = lines.filter((line) => line.followed && belowFloor(line)).length;
    const own = classes.filter(belowFloor).length;
    summary.lines += taught;
    summary.classes += own;
    summary.unfollowedLines += lines.filter((line) => !line.followed && belowFloor(line)).length;
    if (taught + own > 0) summary.subjects += 1;
    return { ...found, curriculumId: subject.curriculumId, family: familyOf(subject.name), lessons: subject.lessons, lines, classes };
  });
  return { programme: { id: programme.id, name: programme.name, code: programme.code }, subjects, summary };
}
