/**
 * Study programmes and a class's curriculum (`study-programmes`,
 * `class-curriculum`), unit by unit: which programme a class belongs to and
 * which classes are one over the years, a programme with its refusals, where
 * a line and a class teach a block and what follows for the courses, the line
 * a class follows, the cut that gives it a copy and the way back
 * (`curriculum-lines`), what a block needs, what a class has held and
 * assessed by a date over a closed and an open school year, the boards of the
 * school, of a line and of a class, and a curriculum's colour.
 *
 * No browser, no login, no server: database and corpus are fixtures in
 * temporary directories (`planned-fixtures.js`).
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { boardOf, yearsOfCohort } from "../exam/class-board.js";
import { needsOf, needStates, placesOf, setBlockNeeds, setLineBlock, teachesIn, withBlockNeedsChange } from "../exam/class-curriculum.js";
import { closeYear, cohortOf, createClass, createCourse, createYear, getCourse, programmeCodeOfClass, programmeOfClass, renameClass, sameCohort, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, competencesOf, coversOf, owed, removeCompetence, setCover, setTick, updateCompetence } from "../exam/competences.js";
import { courseScope, movedInOf, movedOf } from "../exam/course-scope.js";
import { addBlock, addItems, createCurriculum, deleteCurriculum, getCurriculum, moveBlock, removeBlock } from "../exam/curriculum.js";
import { createColumn, missingAndCoverage, setResult } from "../exam/gradebook.js";
import { classLineOf, createLine, deleteLine, effectiveLineId, followLine, linesOf, mayChangeClass, mayChangeLine, proposedLines, requireLineChange, setDefaultLine, updateLine, withLineChange } from "../exam/lines.js";
import { deleteProgramme, getProgramme, listProgrammes, setProgramme, withProgrammeChange } from "../exam/programmes.js";
import { colourFamilies, subjectFamilies } from "../exam/subject-colours.js";
import { enterLessons } from "./exam-fixtures.js";
import { openPlanned, pages, periods, year2036 } from "./planned-fixtures.js";

const year2035 = { name: "2035/36", startsOn: "2035-09-10", summerStartsOn: "2036-02-18", endsOn: "2036-07-04" };
const page = (corpusPath) => ({ kind: "page", path: corpusPath });
const by = { username: "amaier" };

let open;
let db;

beforeEach(async () => {
  open = await openPlanned();
  db = open.db;
});

afterEach(() => open.close());

/** The refusal `run` throws: its key and the keys of its problems. */
function refused(run) {
  try {
    run();
  } catch (error) {
    return { key: error.key ?? error.message, kind: error.constructor.name, problems: (error.problems ?? []).map((problem) => problem.key), error };
  }
  return assert.fail("was not refused");
}

/**
 * A school of two school years: `4AHIF` of 2035/36 and `5AHIF` of 2036/37 are
 * one class, `5BHIF` another. The curriculum `WMC` has two blocks in grade 4
 * and two in grade 5, each with one page, and stands in the programme
 * `Informatik` (`hif`) with lessons in the grades 4 and 5 alone. Its line
 * `Standard`, which `gunter` owns, is its default line: it holds four
 * competences, each covered by one block and ticked on that block's page.
 * `amaier` teaches the subject in `4AHIF` and `5AHIF`, `bbauer` in `5BHIF`.
 * `place` places a block for a class over its years (`5AHIF` unless told
 * otherwise), which cuts the class loose while it follows a line, and `own`
 * is what the class follows then (`classLineOf`).
 */
function school() {
  const before = createYear(db, year2035);
  const now = createYear(db, year2036);
  setCurrentYear(db, now.id);
  const curriculum = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" });
  const add = (grade, semester, title, corpusPath) => {
    const made = addBlock(db, curriculum.id, { grade, semester, title }).blocks.find((block) => block.title === title);
    addItems(db, made.id, { items: [page(corpusPath)] });
    return made.id;
  };
  const blocks = { backend: add(4, 1, "Backend", pages.acid), kubernetes: add(4, 2, "Kubernetes", pages.cqrs), architecture: add(5, 1, "Architecture", pages.homework), queues: add(5, 2, "Queues", pages.handout) };
  const legal4 = addLegalCompetence(db, curriculum.id, { grade: 4, name: "Verteilte Systeme" });
  const legal5 = addLegalCompetence(db, curriculum.id, { grade: 5, name: "Parallele Systeme" });
  const line = createLine(db, curriculum.id, { name: "Standard" }, { username: "gunter" });
  setDefaultLine(db, curriculum.id, line);
  const competence = (legalId, name, blockId, corpusPath) => {
    const id = addCompetence(db, line, { name, legalId });
    setCover(db, line, blockId, id, true);
    setTick(db, line, { path: corpusPath, competenceId: id, ticked: true });
    return id;
  };
  const c = {
    rest: competence(legal4, "REST entwickeln", blocks.backend, pages.acid),
    k8s: competence(legal4, "Kubernetes betreiben", blocks.kubernetes, pages.cqrs),
    threads: competence(legal5, "Threads einsetzen", blocks.architecture, pages.homework),
    mqtt: competence(legal5, "Message Queues und MQTT", blocks.queues, pages.handout),
  };
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 3, 3] }] }, by);
  const klass = (yearId, name, teacher) => {
    const made = createClass(db, yearId, { name, students: [{ username: "if150001", name: "Anna Aigner" }] });
    const course = createCourse(db, made.id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: curriculum.id });
    if (teacher) enterLessons(db, course.id, teacher, [{ weekday: 1, period: 1 }], periods);
    return { id: made.id, course: () => getCourse(db, course.id) };
  };
  const a4 = klass(before.id, "4AHIF", "amaier");
  const a5 = klass(now.id, "5AHIF", "amaier");
  const b5 = klass(now.id, "5BHIF", "bbauer");
  const cohort = cohortOf("5ahif", now);
  const other = cohortOf("5bhif", now);
  const place = (blockId, to, of = cohort) => withLineChange(db, { cohort: of, curriculumId: curriculum.id }, (lineId) => setLineBlock(db, lineId, blockId, to, { programmeId: programme, username: "amaier" }), by);
  const own = (of = cohort) => classLineOf(db, of, curriculum.id);
  return { before, now, curriculum, id: curriculum.id, line, blocks, legal4, legal5, c, programme, a4, a5, b5, cohort, other, place, own };
}

const labels = (list) => list.map((each) => `${each.label} ${each.name}${each.changed ? " (changed)" : ""}${each.own ? " (own)" : ""}`);
const admin = { admin: true, username: "admin", scope: { all: true, classIds: null } };
const teacher = (username, classIds) => ({ admin: false, username, scope: { all: false, classIds: new Set(classIds) } });

describe("a class's programme and the class over its years (study-programmes)", () => {
  test("the programme is read from the name: 5chif is hif, kolleg-a has none, and a programme created later takes its classes", () => {
    assert.equal(programmeCodeOfClass("5chif"), "hif");
    assert.equal(programmeCodeOfClass("3bhif"), "hif");
    assert.equal(programmeCodeOfClass("2ahitm"), "hitm");
    assert.equal(programmeCodeOfClass("kolleg-a"), null);
    assert.equal(programmeCodeOfClass("5c"), null);
    assert.equal(programmeOfClass(db, "2ahitm"), null);
    const id = setProgramme(db, { name: "Medientechnik", code: "hitm", subjects: [] }, by);
    assert.equal(programmeOfClass(db, "2ahitm").id, id);
    assert.equal(programmeOfClass(db, "kolleg-a"), null);
  });

  test("4chif of 2025/26 and 5chif of 2026/27 are one class; two classes of one name in two years are two; a class without a grade is none", () => {
    const one = cohortOf("4chif", { startsOn: "2025-09-08" });
    assert.deepEqual(one, { letters: "chif", entry: 2022 });
    assert.ok(sameCohort(one, cohortOf("5chif", { startsOn: "2026-09-14" })));
    const later = cohortOf("5chif", { startsOn: "2027-09-13" });
    assert.deepEqual(later, { letters: "chif", entry: 2023 });
    assert.equal(sameCohort(one, later), false);
    assert.equal(cohortOf("kolleg-a", { startsOn: "2026-09-14" }), null);
    assert.equal(sameCohort(null, null), false);
  });

  test("what a class holds, holds for its class of every year, also one created later; a renamed class is the class its new name says", () => {
    const made = school();
    made.place(made.blocks.kubernetes, { grade: 5, semester: 1 });
    assert.deepEqual([...movedInOf(db, made.a5.course())].map((each) => each.blockId), [made.blocks.kubernetes]);
    assert.deepEqual(movedOf(db, made.a4.course()).map((each) => [each.blockId, each.grade, each.semester]), [[made.blocks.kubernetes, 5, 1]]);
    assert.deepEqual(movedInOf(db, made.b5.course()), []);
    // The class of the year after is the next cohort's: it holds nothing.
    const next = createYear(db, { name: "2037/38", startsOn: "2037-09-14", summerStartsOn: "2038-02-22", endsOn: "2038-07-09" });
    const later = createClass(db, next.id, { name: "5AHIF" });
    const course = createCourse(db, later.id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: made.curriculum.id });
    assert.deepEqual(movedInOf(db, getCourse(db, course.id)), []);
    // Renamed to 5AHIF, the other class of the year is refused by the name being taken; renamed to a free name it becomes that class.
    renameClass(db, made.b5.id, { name: "5CHIF" });
    assert.deepEqual(getCourse(db, made.b5.course().id).cohort, { letters: "chif", entry: 2032 });
    assert.deepEqual(yearsOfCohort(db, made.cohort).map((year) => [year.grade, year.name, year.yearId !== null]), [
      [1, "32/33", false],
      [2, "33/34", false],
      [3, "34/35", false],
      [4, "35/36", true],
      [5, "36/37", true],
    ]);
  });
});

describe("study programmes (study-programmes)", () => {
  test("a programme lists its subjects in the order of the table of lessons; one curriculum stands in two programmes; deleting leaves the curricula", () => {
    const pose = createCurriculum(db, { name: "POSE" }).id;
    const wmc = createCurriculum(db, { name: "WMC" }).id;
    const id = setProgramme(db, { name: "Informatik", code: "hif", source: "Anlage 1.10", subjects: [{ curriculumId: pose, lessons: [4, 4, 4, 4, 4] }, { curriculumId: wmc, lessons: [0, 0, 0, 3, 3] }] }, by);
    const read = getProgramme(db, id);
    assert.deepEqual(read.subjects.map((subject) => [subject.name, subject.lessons.filter((n) => n > 0).length]), [["POSE", 5], ["WMC", 2]]);
    assert.equal(read.source, "Anlage 1.10");
    const other = setProgramme(db, { name: "Elektronik", code: "hel", subjects: [{ curriculumId: wmc, lessons: [0, 0, 2, 0, 0] }] }, by);
    assert.deepEqual(listProgrammes(db).map((each) => [each.name, each.code, each.subjects]), [["Elektronik", "hel", 1], ["Informatik", "hif", 2]]);
    assert.deepEqual(getCurriculum(db, wmc).id, wmc);
    // Written as a whole: the subjects sent replace those stored.
    setProgramme(db, { programmeId: id, name: "Informatik", code: "hif", source: "", subjects: [{ curriculumId: wmc, lessons: [0, 0, 0, 2, 2] }] }, by);
    assert.deepEqual(getProgramme(db, id).subjects.map((subject) => [subject.name, subject.lessons]), [["WMC", [0, 0, 0, 2, 2]]]);
    assert.equal(getProgramme(db, id).source, "");
    // Deleting a curriculum takes it out of every programme; deleting a programme deletes no curriculum.
    deleteCurriculum(db, wmc);
    assert.deepEqual(getProgramme(db, id).subjects, []);
    assert.deepEqual(getProgramme(db, other).subjects, []);
    const undo = withProgrammeChange(db, id, () => deleteProgramme(db, id));
    assert.deepEqual(listProgrammes(db).map((each) => each.code), ["hel"]);
    assert.equal(getCurriculum(db, pose).name, "POSE");
    undo.restore();
    assert.deepEqual(listProgrammes(db).map((each) => each.code), ["hel", "hif"]);
  });

  test("refused, and nothing written: a name or code that is malformed or taken, lessons that are no five numbers, a subject taught nowhere, a curriculum twice or unknown", () => {
    const wmc = createCurriculum(db, { name: "WMC" }).id;
    const good = { name: "Informatik", code: "hif", subjects: [{ curriculumId: wmc, lessons: [0, 0, 0, 3, 3] }] };
    setProgramme(db, good, by);
    const keyOf = (input) => refused(() => setProgramme(db, input, by)).key;
    assert.equal(keyOf({ ...good, name: "informatik", code: "hxx" }), "exam.errors.programmes.nameTaken");
    assert.equal(keyOf({ ...good, name: "Zweite" }), "exam.errors.programmes.codeTaken");
    assert.equal(keyOf({ ...good, name: "", code: "hel" }), "exam.errors.programmes.name");
    assert.equal(keyOf({ ...good, name: "Elektronik", code: "HEL" }), "exam.errors.programmes.code");
    assert.equal(keyOf({ ...good, name: "Elektronik", code: "h" }), "exam.errors.programmes.code");
    assert.equal(keyOf({ name: "Elektronik", code: "hel", source: "x".repeat(301), subjects: [] }), "exam.errors.programmes.source");
    assert.equal(keyOf({ name: "Elektronik", code: "hel", subjects: "WMC" }), "exam.errors.programmes.subjects");
    assert.equal(keyOf({ name: "Elektronik", code: "hel", subjects: [{ curriculumId: wmc, lessons: [0, 0, 0, 0, 0] }] }), "exam.errors.programmes.notTaught");
    assert.equal(keyOf({ name: "Elektronik", code: "hel", subjects: [{ curriculumId: wmc, lessons: [1, 2, 3] }] }), "exam.errors.programmes.lessons");
    assert.equal(keyOf({ name: "Elektronik", code: "hel", subjects: [{ curriculumId: wmc, lessons: [0, 0, 0, 21, 0] }] }), "exam.errors.programmes.lessons");
    assert.equal(keyOf({ name: "Elektronik", code: "hel", subjects: [{ curriculumId: 999, lessons: [1, 0, 0, 0, 0] }] }), "exam.errors.programmes.noCurriculum");
    assert.equal(keyOf({ name: "Elektronik", code: "hel", subjects: [{ curriculumId: wmc, lessons: [1, 0, 0, 0, 0] }, { curriculumId: wmc, lessons: [1, 0, 0, 0, 0] }] }), "exam.errors.programmes.twice");
    const several = refused(() => setProgramme(db, { name: "", code: "H", subjects: [] }, by));
    assert.equal(several.key, "exam.errors.programmes.refused");
    assert.deepEqual(several.problems, ["exam.errors.programmes.name", "exam.errors.programmes.code"]);
    assert.equal(refused(() => getProgramme(db, 999)).key, "exam.errors.programmes.none");
    assert.deepEqual(listProgrammes(db).map((each) => each.code), ["hif"]);
  });
});

describe("where a line and a class teach a block (curriculum-lines, curriculum-grades)", () => {
  test("a line departs and only the departure is stored; every class that follows is taught there; back at the school's place nothing is; the school and another line are untouched", () => {
    const made = school();
    const { kubernetes } = made.blocks;
    const stored = () => db.prepare("SELECT COUNT(*) AS n FROM line_block").get().n;
    const maier = createLine(db, made.id, { name: "Maier", copyOf: made.line }, { username: "amaier" });
    assert.equal(stored(), 0);
    setLineBlock(db, made.line, kubernetes, { grade: 5, semester: 1 }, { programmeId: made.programme, username: "gunter" });
    assert.equal(stored(), 1);
    const place = placesOf(db, made.id, made.line).get(kubernetes);
    assert.deepEqual([place.grade, place.semester, place.school, place.moved, place.by], [5, 1, { grade: 4, semester: 2 }, true, "gunter"]);
    assert.equal(placesOf(db, made.id).get(kubernetes).moved, false);
    assert.equal(placesOf(db, made.id, maier).get(kubernetes).moved, false);
    assert.deepEqual(getCurriculum(db, made.id).blocks.find((block) => block.id === kubernetes).grade, 4);
    // Both classes follow the default line, and a class that follows another line does not.
    assert.deepEqual([made.a5, made.b5].map((klass) => movedInOf(db, klass.course()).map((each) => each.blockId)), [[kubernetes], [kubernetes]]);
    followLine(db, made.other, made.id, maier, {}, by);
    assert.deepEqual(movedInOf(db, made.b5.course()), []);
    // Placed where the school has it: nothing stays stored.
    setLineBlock(db, made.line, kubernetes, { grade: 4, semester: 2 });
    assert.equal(stored(), 0);
    // Returned with null, and taken back with Undo.
    setLineBlock(db, made.line, kubernetes, { grade: 5, semester: 2 });
    const undo = withLineChange(db, { lineId: made.line }, (lineId) => setLineBlock(db, lineId, kubernetes, null), by);
    assert.deepEqual([stored(), undo.cut, undo.answer.moved], [0, null, false]);
    undo.restore();
    assert.deepEqual([placesOf(db, made.id, made.line).get(kubernetes)].map((each) => [each.grade, each.semester]), [[5, 2]]);
    const again = (at) => withLineChange(db, { lineId: made.line }, (lineId) => setLineBlock(db, lineId, kubernetes, { grade: 5, semester: 1 }, { username: "gunter", at }), by).restore;
    assert.deepEqual([typeof again("2036-09-15T07:00:00.000Z"), again("2036-09-15T07:00:00.000Z")], ["function", null], "placed there twice changes nothing");
  });

  test("refused, and nothing stored: a grade the subject has no lessons in, a place that is none, a line or a block that is not there, a block of another curriculum, a class without a grade", () => {
    const made = school();
    const to = (place, blockId = made.blocks.kubernetes, lineId = made.line) => refused(() => setLineBlock(db, lineId, blockId, place, { programmeId: made.programme })).key;
    assert.equal(to({ grade: 3, semester: 1 }), "exam.errors.classCurriculum.notTaught");
    assert.equal(to({ grade: 5, semester: 3 }), "exam.errors.classCurriculum.place");
    assert.equal(to({ grade: 6, semester: 1 }), "exam.errors.classCurriculum.place");
    assert.equal(to({ grade: 5, semester: 1 }, 999), "exam.errors.curriculum.noBlock");
    assert.equal(to({ grade: 5, semester: 1 }, made.blocks.kubernetes, 999), "exam.errors.lines.none");
    const foreign = addBlock(db, createCurriculum(db, { name: "POSE" }).id, { grade: 4, semester: 1, title: "X" }).blocks[0];
    assert.equal(to({ grade: 5, semester: 1 }, foreign.id), "exam.errors.curriculum.noBlock");
    assert.equal(refused(() => made.place(made.blocks.kubernetes, { grade: 5, semester: 1 }, null)).key, "exam.errors.classCurriculum.noProgramme");
    // A refused change for a class leaves the class following its line.
    assert.equal(refused(() => made.place(made.blocks.kubernetes, { grade: 3, semester: 1 })).key, "exam.errors.classCurriculum.notTaught");
    assert.deepEqual([made.own().own, db.prepare("SELECT COUNT(*) AS n FROM line").get().n, db.prepare("SELECT COUNT(*) AS n FROM line_block").get().n], [false, 1, 0]);
  });

  test("the school moves a block onto a line's place: the departure goes; a block removed takes its departures along", () => {
    const made = school();
    setLineBlock(db, made.line, made.blocks.kubernetes, { grade: 5, semester: 1 });
    setLineBlock(db, made.line, made.blocks.backend, { grade: 5, semester: 2 });
    moveBlock(db, made.blocks.kubernetes, { grade: 5, semester: 1 });
    assert.deepEqual(db.prepare("SELECT block_id FROM line_block").all().map((row) => row.block_id), [made.blocks.backend]);
    assert.equal(placesOf(db, made.id, made.line).get(made.blocks.kubernetes).moved, false);
    removeBlock(db, made.blocks.backend);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line_block").get().n, 0);
    // The school moves a block the line left alone: the line teaches it there.
    moveBlock(db, made.blocks.architecture, { grade: 5, semester: 2 });
    assert.deepEqual([placesOf(db, made.id, made.line).get(made.blocks.architecture)].map((each) => [each.grade, each.semester, each.moved]), [[5, 2, false]]);
  });

  test("a course works on the blocks its class teaches in its grade, and owes what follows", () => {
    const made = school();
    const idsOf = (course) => [...courseScope(db, course).blockIds].sort((a, b) => a - b);
    const owes = (course) => [...owed(db, course)].sort((a, b) => a - b);
    assert.deepEqual(idsOf(made.a5.course()), [made.blocks.architecture, made.blocks.queues]);
    assert.deepEqual(owes(made.a5.course()), [made.c.threads, made.c.mqtt]);
    assert.deepEqual(owes(made.a4.course()), [made.c.rest, made.c.k8s]);

    made.place(made.blocks.kubernetes, { grade: 5, semester: 1 });
    // The class teaches Kubernetes in grade 5: listed there, said where the school has it, and what the block covers owed there.
    const scope = courseScope(db, made.a5.course());
    assert.deepEqual(idsOf(made.a5.course()), [made.blocks.kubernetes, made.blocks.architecture, made.blocks.queues]);
    assert.deepEqual([...scope.movedIn], [made.blocks.kubernetes]);
    assert.ok(scope.paths.has(pages.cqrs));
    assert.deepEqual(movedInOf(db, made.a5.course()).map((each) => [each.blockId, each.school]), [[made.blocks.kubernetes, { grade: 4, semester: 2 }]]);
    assert.deepEqual(owes(made.a5.course()), [made.c.k8s, made.c.threads, made.c.mqtt]);
    // Not owed in the grade it left: only Kubernetes covers it.
    assert.deepEqual(idsOf(made.a4.course()), [made.blocks.backend]);
    assert.deepEqual([...courseScope(db, made.a4.course()).movedOut], [made.blocks.kubernetes]);
    assert.deepEqual(owes(made.a4.course()), [made.c.rest]);
    // Another class follows the line, which has departed in nothing.
    assert.deepEqual(idsOf(made.b5.course()), [made.blocks.architecture, made.blocks.queues]);
    assert.deepEqual(owes(made.b5.course()), [made.c.threads, made.c.mqtt]);
    assert.equal(courseScope(db, made.b5.course()).paths.has(pages.cqrs), false);
    // A competence a block of the grade still covers stays owed in the grade the block left.
    setCover(db, made.own().line.id, made.blocks.backend, made.c.k8s, true);
    assert.deepEqual(owes(made.a4.course()), [made.c.rest, made.c.k8s]);
  });

  test("a class without a digit follows the default line, works on the whole curriculum and owes all of it", () => {
    const made = school();
    const kolleg = createClass(db, made.now.id, { name: "kolleg-a" });
    const course = createCourse(db, kolleg.id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: made.curriculum.id });
    const read = getCourse(db, course.id);
    assert.equal(read.cohort, null);
    assert.equal(courseScope(db, read).whole, true);
    assert.deepEqual([...owed(db, read)].sort((a, b) => a - b), Object.values(made.c));
  });
});

describe("a class follows a line, is cut loose and finds back (curriculum-lines)", () => {
  test("a class follows the default line, or the one chosen for it, and none where the curriculum names no default; its teachers' lines are proposed; a line a class chose is not deleted", () => {
    const made = school();
    assert.deepEqual((({ line, chosen, own }) => [line.name, line.default, chosen, own])(made.own()), ["Standard", true, false, false]);
    const maier = createLine(db, made.id, { name: "Maier", copyOf: made.line }, { username: "amaier" });
    assert.deepEqual(linesOf(db, made.id).map((line) => [line.name, line.owners, line.copiedFrom?.name ?? null]), [["Maier", ["amaier"], "Standard"], ["Standard", ["gunter"], null]]);
    // Proposed, not chosen: the line of the teacher the timetable names for the subject in the class.
    assert.deepEqual([made.cohort, made.other].map((cohort) => proposedLines(db, cohort, made.id).map((line) => line.name)), [["Maier"], []]);
    assert.equal(made.own().line.name, "Standard");
    // The copy holds the same competences under their ids; another wording there shows for the class that follows it alone.
    updateCompetence(db, maier, made.c.mqtt, { name: "MQTT und Kafka" });
    assert.deepEqual(followLine(db, made.cohort, made.id, maier, {}, by).followed, true);
    assert.deepEqual((({ line, chosen, own }) => [line.name, chosen, own])(made.own()), ["Maier", true, false]);
    const seenBy = (cohort) => labels(competencesOf(db, made.id, effectiveLineId(db, cohort, made.id))).slice(2);
    assert.deepEqual([seenBy(made.cohort), seenBy(made.other)], [["5.1.1 Threads einsetzen", "5.1.2 MQTT und Kafka"], ["5.1.1 Threads einsetzen", "5.1.2 Message Queues und MQTT"]]);
    // The line changes: the class that follows it is taught there from then on.
    setLineBlock(db, maier, made.blocks.kubernetes, { grade: 5, semester: 1 });
    assert.deepEqual([made.a5, made.b5].map((klass) => movedInOf(db, klass.course()).map((each) => each.blockId)), [[made.blocks.kubernetes], []]);
    // Refused while a class chose it - the refusal names the class - and while it is the default line.
    const followed = refused(() => deleteLine(db, maier));
    assert.equal(followed.key, "exam.errors.lines.followed");
    assert.deepEqual(followed.error.classes, [{ classId: made.a5.id, name: "5ahif" }]);
    assert.equal(refused(() => deleteLine(db, made.line)).key, "exam.errors.lines.isDefault");
    assert.equal(refused(() => followLine(db, made.cohort, made.id, 999)).key, "exam.errors.lines.none");
    // No default and nothing chosen: taught where the school places the blocks, and nothing owed.
    setDefaultLine(db, made.id, null);
    assert.deepEqual((({ line, chosen, own }) => ({ line, chosen, own }))(made.own(made.other)), { line: null, chosen: false, own: false });
    assert.deepEqual([[...owed(db, made.b5.course())], movedInOf(db, made.b5.course()), [...courseScope(db, made.b5.course()).blockIds].sort((a, b) => a - b)], [[], [], [made.blocks.architecture, made.blocks.queues]]);
    assert.equal(missingAndCoverage(db, made.b5.course().id).missing, null, "the gradebook tells nothing as open");
  });

  test("the first change for a class cuts it loose: a copy of the line as it stood, the line unchanged, and later changes of the line do not reach the class; Undo of that change lets it follow again", () => {
    const made = school();
    const { kubernetes, backend } = made.blocks;
    const lines = () => db.prepare("SELECT COUNT(*) AS n FROM line").get().n;
    const held = (lineId) => [labels(competencesOf(db, made.id, lineId)), [...coversOf(db, lineId)], db.prepare("SELECT competence_id, path FROM competence_page WHERE line_id = ? ORDER BY 1, 2").all(lineId).map((row) => ({ ...row }))];
    const standard = held(made.line);
    // Undo of the change that cut the class loose takes the copy away.
    const first = made.place(kubernetes, { grade: 5, semester: 1 });
    assert.deepEqual([first.cut, lines(), made.own().own], [{ id: made.line, name: "Standard" }, 2, true]);
    first.restore();
    assert.deepEqual([lines(), (({ line, chosen, own }) => [line.id, chosen, own])(made.own()), movedInOf(db, made.a5.course())], [1, [made.line, false, false], []]);

    const moved = made.place(kubernetes, { grade: 5, semester: 1 });
    assert.deepEqual(moved.cut, { id: made.line, name: "Standard" });
    const { line: copy, chosen, own } = made.own();
    assert.deepEqual([chosen, own, copy.name, copy.owners, copy.own, copy.cohort, copy.copiedFrom], [true, true, null, [], true, made.cohort, { id: made.line, name: "Standard", gone: false }]);
    assert.match(copy.cutAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(copy.id, moved.lineId);
    // What the line held, the copy holds: the competences under their ids and labels, the links and the ticks.
    assert.deepEqual(held(copy.id), standard);
    assert.deepEqual([placesOf(db, made.id, copy.id).get(kubernetes), placesOf(db, made.id, made.line).get(kubernetes)].map((each) => [each.grade, each.semester, each.moved]), [[5, 1, true], [4, 2, false]]);
    assert.deepEqual(held(made.line), standard, "the line is as it was");
    assert.deepEqual(linesOf(db, made.id).map((line) => line.name), ["Standard"], "a class's copy is no line to choose");
    // Another class follows the line still.
    assert.deepEqual([made.own(made.other).own, movedInOf(db, made.b5.course())], [false, []]);
    // A second change of the class is made in its copy.
    assert.deepEqual([made.place(backend, { grade: 5, semester: 2 }).cut, lines()], [null, 2]);

    // In the copy: another wording tells the line's, a competence of its own says so; the line holds neither.
    updateCompetence(db, copy.id, made.c.mqtt, { name: "Message Queues, MQTT und Kafka" });
    const kafka = addCompetence(db, copy.id, { name: "Kafka Streams einsetzen", legalId: made.legal5 });
    assert.deepEqual(labels(competencesOf(db, made.id, copy.id)).slice(2), ["5.1.1 Threads einsetzen", "5.1.2 Message Queues, MQTT und Kafka (changed)", "5.1.3 Kafka Streams einsetzen (own)"]);
    assert.equal(competencesOf(db, made.id, copy.id).find((each) => each.id === made.c.mqtt).lineName, "Message Queues und MQTT");
    assert.deepEqual(held(made.line), standard);
    assert.ok(owed(db, made.a5.course()).has(kafka));
    assert.equal(owed(db, made.b5.course()).has(kafka), false);
    // The line changes afterwards: the class that follows it sees it, the class planned for itself does not.
    updateCompetence(db, made.line, made.c.threads, { name: "Threads und Tasks" });
    setLineBlock(db, made.line, made.blocks.queues, { grade: 5, semester: 1 });
    assert.equal(competencesOf(db, made.id, copy.id).find((each) => each.id === made.c.threads).name, "Threads einsetzen");
    assert.equal(competencesOf(db, made.id, effectiveLineId(db, made.other, made.id)).find((each) => each.id === made.c.threads).name, "Threads und Tasks");
    assert.equal(placesOf(db, made.id, copy.id).get(made.blocks.queues).moved, false);
    // The copy is the class's over its years: its class of the year before reads it too.
    assert.deepEqual(movedOf(db, made.a4.course()).map((each) => [each.blockId, each.grade, each.semester]), [[backend, 5, 2], [kubernetes, 5, 1]]);
  });

  test("the way back: without a confirmation nothing changes and the answer tells what the class loses; confirmed, the copy goes with what only it held", () => {
    const made = school();
    const { kubernetes } = made.blocks;
    made.place(kubernetes, { grade: 5, semester: 1 });
    const copy = made.own().line.id;
    const kafka = addCompetence(db, copy, { name: "Kafka Streams einsetzen", legalId: made.legal5 });
    updateCompetence(db, copy, made.c.mqtt, { name: "MQTT" });
    const column = createColumn(db, made.a5.course().id, { kind: "plusminus", date: "2036-10-01", competences: [kafka, made.c.mqtt] });
    const ticks = () => db.prepare("SELECT competence_id FROM assessment_competence WHERE assessment_id = ? ORDER BY 1").all(column.id).map((row) => row.competence_id);
    assert.deepEqual(ticks(), [made.c.mqtt, kafka]);
    // Another class's column cannot name what only this class holds.
    assert.equal(refused(() => createColumn(db, made.b5.course().id, { kind: "plusminus", date: "2036-10-01", competences: [kafka] })).kind, "InvalidInputError");

    const loses = {
      competences: [{ id: kafka, name: "Kafka Streams einsetzen", ticks: 1 }],
      places: [{ blockId: kubernetes, title: "Kubernetes", own: { grade: 5, semester: 1 }, line: { grade: 4, semester: 2 } }],
      blocks: [],
      pages: [],
    };
    const preview = followLine(db, made.cohort, made.id, made.line);
    assert.deepEqual([preview.followed, preview.line.name, preview.loses], [false, "Standard", loses]);
    assert.deepEqual([made.own().line.id, ticks()], [copy, [made.c.mqtt, kafka]], "nothing changed");

    const done = followLine(db, made.cohort, made.id, made.line, { confirm: true }, by);
    assert.deepEqual([done.followed, done.line.id, done.lost], [true, made.line, loses]);
    assert.deepEqual((({ line, chosen, own }) => [line.id, chosen, own])(made.own()), [made.line, true, false]);
    assert.equal(db.prepare("SELECT 1 FROM line WHERE id = ?").get(copy), undefined);
    assert.equal(db.prepare("SELECT 1 FROM competence WHERE id = ?").get(kafka), undefined);
    // The column stays; the tick of the competence the line holds too, the other went with its competence.
    assert.deepEqual(ticks(), [made.c.mqtt]);
    assert.deepEqual(movedInOf(db, made.a5.course()), []);
    assert.equal(competencesOf(db, made.id, effectiveLineId(db, made.cohort, made.id)).find((each) => each.id === made.c.mqtt).name, "Message Queues und MQTT");
  });

  test("Undo of the cut lets the class follow the line chosen for it again; a copy whose line was deleted stays and says so", () => {
    const made = school();
    const maier = createLine(db, made.id, { name: "Maier", copyOf: made.line }, { username: "bbauer" });
    followLine(db, made.other, made.id, maier, {}, by);
    const cut = made.place(made.blocks.kubernetes, { grade: 5, semester: 1 }, made.other);
    assert.deepEqual(cut.cut, { id: maier, name: "Maier" });
    cut.restore();
    assert.deepEqual((({ line, chosen, own }) => [line.id, chosen, own])(made.own(made.other)), [maier, true, false]);
    made.place(made.blocks.kubernetes, { grade: 5, semester: 1 }, made.other);
    // The class follows its copy, so the line is nobody's choice and can go.
    assert.deepEqual(deleteLine(db, maier), { deleted: maier, name: "Maier" });
    const { line, own } = made.own(made.other);
    assert.deepEqual([own, line.copiedFrom], [true, { id: null, name: "Maier", gone: true }]);
    assert.deepEqual(labels(competencesOf(db, made.id, line.id)), labels(competencesOf(db, made.id, made.line)));
    assert.deepEqual(movedInOf(db, made.b5.course()).map((each) => each.blockId), [made.blocks.kubernetes]);
    // The competences are the other line's too: they stay with their ticks of columns.
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM competence WHERE curriculum_id = ?").get(made.id).n, 4);
  });

  test("who may change a line: its owners and an admin; a class's planning: who sees the class and teaches the subject there; the last owner stays", () => {
    const made = school();
    const may = (who, line) => mayChangeLine(db, who, line);
    assert.deepEqual([may(teacher("gunter", []), { id: made.line }), may(teacher("Gunter", []), { id: made.line }), may(teacher("amaier", [made.a5.id]), { id: made.line }), may(admin, { id: made.line })], [true, true, false, true]);
    const no = refused(() => requireLineChange(db, teacher("amaier", [made.a5.id]), { id: made.line }));
    assert.deepEqual([no.key, no.kind, no.error.owners.map((owner) => owner.username)], ["exam.errors.lines.notYours", "ForbiddenError", ["gunter"]]);
    assert.equal(requireLineChange(db, teacher("gunter", []), { id: made.line }), undefined);
    // Owners are written as a whole; nobody but an admin leaves a line without one.
    assert.deepEqual(updateLine(db, made.line, { owners: ["Franz", "gunter"] }).owners, ["franz", "gunter"]);
    assert.equal(may(teacher("franz", []), { id: made.line }), true);
    const last = refused(() => updateLine(db, made.line, { owners: [] }));
    assert.deepEqual([last.key, last.kind], ["exam.errors.lines.lastOwner", "ConflictError"]);
    assert.equal(refused(() => updateLine(db, made.line, { name: "" })).key, "exam.errors.lines.name");
    assert.equal(refused(() => createLine(db, made.id, { name: "standard" }, by)).key, "exam.errors.lines.nameTaken");
    assert.deepEqual(updateLine(db, made.line, { owners: [] }, { admin: true }).owners, []);
    assert.equal(refused(() => requireLineChange(db, teacher("gunter", []), { id: made.line })).key, "exam.errors.lines.adminOnly");
    // A class's planning, before and after the cut.
    const planning = (who) => mayChangeClass(db, who, made.cohort, made.id);
    assert.deepEqual([planning(teacher("amaier", [made.a5.id])), planning(teacher("bbauer", [made.a5.id, made.b5.id])), planning(teacher("amaier", [])), planning(admin)], [true, false, false, true]);
    made.place(made.blocks.kubernetes, { grade: 5, semester: 1 });
    const copy = made.own().line;
    assert.deepEqual([may(teacher("amaier", [made.a5.id]), copy), may(teacher("bbauer", [made.a5.id, made.b5.id]), copy), may(teacher("amaier", []), copy), may(admin, copy)], [true, false, false, true]);
    assert.equal(refused(() => requireLineChange(db, teacher("bbauer", [made.a5.id]), copy)).key, "exam.errors.classCurriculum.notYours");
  });
});

describe("what a block needs (class-curriculum)", () => {
  test("set and removed as a whole; no need of itself, no circle - the answer names it -; a removed block takes its needs along", () => {
    const made = school();
    const { backend, kubernetes, architecture, queues } = made.blocks;
    setBlockNeeds(db, kubernetes, [backend], by);
    setBlockNeeds(db, queues, [kubernetes, architecture], by);
    const pairs = () => needsOf(db, [made.curriculum.id]).map((need) => [need.blockId, need.needsId]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    assert.deepEqual(pairs(), [[kubernetes, backend], [queues, kubernetes], [queues, architecture]]);
    assert.equal(refused(() => setBlockNeeds(db, backend, [backend], by)).key, "exam.errors.needs.self");
    const circle = refused(() => setBlockNeeds(db, backend, [queues], by));
    assert.equal(circle.key, "exam.errors.needs.circle");
    assert.match(circle.error.params.blocks, /Backend → Queues → Kubernetes → Backend/);
    assert.equal(refused(() => setBlockNeeds(db, backend, [999], by)).key, "exam.errors.curriculum.noBlock");
    assert.equal(refused(() => setBlockNeeds(db, backend, "x", by)).key, "exam.errors.needs.list");
    assert.equal(refused(() => setBlockNeeds(db, backend, [queues, queues], by)).key, "exam.errors.needs.list");
    assert.deepEqual(pairs(), [[kubernetes, backend], [queues, kubernetes], [queues, architecture]]);
    const undo = withBlockNeedsChange(db, queues, () => setBlockNeeds(db, queues, [], by));
    assert.deepEqual(pairs(), [[kubernetes, backend]]);
    undo.restore();
    assert.deepEqual(pairs(), [[kubernetes, backend], [queues, kubernetes], [queues, architecture]]);
    removeBlock(db, kubernetes);
    assert.deepEqual(pairs(), [[queues, architecture]]);
  });

  test("before what it needs and in the same semester, per layer: the school's, a class that repairs it and causes another, and the line another class follows", () => {
    const made = school();
    const { backend, kubernetes, architecture, queues } = made.blocks;
    // In the school's standard Backend (4 WS) needs Kubernetes (4 SS): it stands before what it needs.
    setBlockNeeds(db, backend, [kubernetes], by);
    setBlockNeeds(db, queues, [architecture], by);
    const needs = needsOf(db, [made.curriculum.id]);
    const states = (lineId) => {
      const told = needStates(placesOf(db, made.curriculum.id, lineId), needs);
      return { before: told.before.map((need) => need.blockId), same: told.same.map((need) => need.blockId) };
    };
    assert.deepEqual(states(null), { before: [backend], same: [] });
    // 5AHIF repairs it by teaching Backend in 5 WS, and causes another by teaching Queues in 5 WS beside Architecture.
    made.place(backend, { grade: 5, semester: 1 });
    made.place(queues, { grade: 5, semester: 1 });
    const own = made.own().line.id;
    assert.deepEqual(states(own), { before: [], same: [queues] });
    made.place(architecture, { grade: 5, semester: 2 });
    assert.deepEqual(states(own), { before: [queues], same: [] });
    assert.deepEqual(states(effectiveLineId(db, made.other, made.id)), { before: [backend], same: [] });
  });
});

describe("what a class has held and assessed by a date, and the boards of the school and of a line (class-curriculum)", () => {
  const hold = (courseId, date, corpusPath) => db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, held_by, held_at) VALUES (?, ?, 1, 0, ?, 'amaier', ?)").run(courseId, date, corpusPath, `${date}T08:00:00.000Z`);

  test("over a closed and an open school year of one class: held by the date, open once the block's semester is over, assessed from the columns up to the date", () => {
    const made = school();
    hold(made.a4.course().id, "2035-10-01", pages.acid);
    const column = createColumn(db, made.a4.course().id, { kind: "plusminus", date: "2035-11-03", competences: [made.c.rest] });
    setResult(db, column.id, "if150001", { mark: "+" });
    closeYear(db, made.before.id, "2036-08-01");
    hold(made.a5.course().id, "2036-10-05", pages.homework);

    const at = (date) => {
      const board = boardOf(db, { classId: made.a5.id, date }, admin);
      const subject = board.subjects[0];
      const block = (id) => subject.blocks.find((each) => each.id === id);
      return { board, subject, block };
    };
    // In the first weeks of grade 4 nothing is held.
    const early = at("2035-09-20");
    assert.deepEqual(early.board.line && [early.board.line.grade, early.board.line.semester], [4, 1]);
    assert.deepEqual(early.block(made.blocks.backend).held, { done: 0, total: 1, state: "none" });
    assert.deepEqual(early.block(made.blocks.backend).assessed, { done: 0, total: 1, state: "none" });
    // By December of grade 4 Backend is held and assessed; the closed year reads like an open one.
    const winter = at("2035-12-01");
    assert.deepEqual(winter.block(made.blocks.backend).held, { done: 1, total: 1, state: "all" });
    assert.deepEqual(winter.block(made.blocks.backend).assessed, { done: 1, total: 1, state: "all" });
    assert.equal(winter.block(made.blocks.kubernetes).held.state, "none");
    // In grade 5 Kubernetes, which nobody held, is left open; Architecture is held, Queues still to come.
    const now = at("2036-10-10");
    assert.equal(now.board.shown.kind, "class");
    assert.deepEqual([now.board.line.grade, now.board.line.semester], [5, 1]);
    assert.deepEqual(now.block(made.blocks.kubernetes).held, { done: 0, total: 1, state: "open" });
    assert.deepEqual(now.block(made.blocks.kubernetes).assessed, { done: 0, total: 1, state: "open" });
    assert.deepEqual(now.block(made.blocks.architecture).held, { done: 1, total: 1, state: "all" });
    assert.deepEqual(now.block(made.blocks.queues).held, { done: 0, total: 1, state: "none" });
    assert.equal(now.subject.competences.find((each) => each.id === made.c.rest).assessed, true);
    assert.equal(now.subject.competences.find((each) => each.id === made.c.threads).assessed, false);
    assert.deepEqual((({ line, chosen, own }) => [line.name, line.owners.map((owner) => owner.username), chosen, own])(now.subject.follows), ["Standard", ["gunter"], false, false]);
    assert.deepEqual(now.block(made.blocks.kubernetes).competences, [made.c.k8s]);
    // The class moves Kubernetes to 5 SS: it is not open any more. A block that covers nothing for the class has no filling of what is assessed.
    made.place(made.blocks.kubernetes, { grade: 5, semester: 2 });
    removeCompetence(db, made.own().line.id, made.c.k8s);
    const moved = at("2036-10-10");
    assert.deepEqual([moved.subject.follows.own, moved.subject.follows.line.copiedFrom.name, moved.subject.lineId], [true, "Standard", made.own().line.id]);
    assert.equal(moved.subject.competences.some((each) => each.id === made.c.k8s), false);
    assert.deepEqual(moved.block(made.blocks.kubernetes).held, { done: 0, total: 1, state: "none" });
    assert.equal(moved.block(made.blocks.kubernetes).assessed, null);
    assert.deepEqual([moved.block(made.blocks.kubernetes).moved, moved.block(made.blocks.kubernetes).school], [true, { grade: 4, semester: 2 }]);
    // The school's standard has no calendar, and holds no competences: they belong to the lines it lists.
    const standard = boardOf(db, { programmeId: made.programme }, admin);
    assert.deepEqual([standard.shown, standard.line, standard.date], [{ kind: "school" }, null, null]);
    assert.equal(standard.subjects[0].blocks[0].held, undefined);
    assert.equal(standard.subjects[0].blocks.find((each) => each.id === made.blocks.kubernetes).moved, false);
    assert.deepEqual([standard.subjects[0].competences, standard.subjects[0].lineId, standard.subjects[0].defaultLineId, standard.subjects[0].follows], [[], null, made.line, undefined]);
    assert.deepEqual(standard.lines.map((line) => [line.subject, line.name, line.default]), [["WMC", "Standard", true]]);
    // A line: its subject as the line has it, no calendar either.
    setLineBlock(db, made.line, made.blocks.backend, { grade: 4, semester: 2 });
    const line = boardOf(db, { programmeId: made.programme, lineId: made.line }, admin);
    assert.deepEqual((({ kind, lineId, name, curriculumId, subject, owners, default: standardLine, copiedFrom }) => [kind, lineId, name, curriculumId, subject, owners.map((owner) => owner.username), standardLine, copiedFrom])(line.shown), ["line", made.line, "Standard", made.id, "WMC", ["gunter"], true, null]);
    assert.deepEqual([line.line, line.date, line.subjects[0].lineId, line.subjects[0].blocks[0].held], [null, null, made.line, undefined]);
    assert.deepEqual(line.subjects[0].competences.map((each) => [each.id, each.blocks]), [[made.c.rest, [made.blocks.backend]], [made.c.k8s, [made.blocks.kubernetes]], [made.c.threads, [made.blocks.architecture]], [made.c.mqtt, [made.blocks.queues]]]);
    assert.deepEqual((({ grade, semester, school, moved: departs }) => [grade, semester, school, departs])(line.subjects[0].blocks.find((each) => each.id === made.blocks.backend)), [4, 2, { grade: 4, semester: 1 }, true]);
    // A class's copy is read through its class, and a line of a subject outside the programme is none here.
    assert.equal(refused(() => boardOf(db, { programmeId: made.programme, lineId: made.own().line.id }, admin)).key, "exam.errors.lines.none");
    const pose = createCurriculum(db, { name: "POSE" }).id;
    assert.equal(refused(() => boardOf(db, { programmeId: made.programme, lineId: createLine(db, pose, { name: "Standard" }, by) }, admin)).key, "exam.errors.lines.none");
  });

  test("what a session may change: an admin everything, a teacher the subject the timetable names them in, in the class they see, and the lines they own", () => {
    const made = school();
    assert.equal(teachesIn(db, "amaier", made.cohort, made.curriculum.id), true);
    assert.equal(teachesIn(db, "AMaier", made.cohort, made.curriculum.id), true);
    assert.equal(teachesIn(db, "bbauer", made.cohort, made.curriculum.id), false);
    assert.equal(teachesIn(db, "amaier", cohortOf("5bhif", made.now), made.curriculum.id), false);
    assert.deepEqual(boardOf(db, { classId: made.a5.id }, admin).may, { school: true, subjects: [made.curriculum.id] });
    const mine = boardOf(db, { classId: made.a5.id }, teacher("amaier", [made.a5.id]));
    assert.deepEqual(mine.may, { school: false, subjects: [made.curriculum.id] });
    assert.equal(mine.subjects[0].mine, true);
    // Entered in the class without a lesson in the subject: reads, changes nothing.
    const colleague = boardOf(db, { classId: made.a5.id }, teacher("bbauer", [made.a5.id, made.b5.id]));
    assert.deepEqual(colleague.may, { school: false, subjects: [] });
    assert.equal(colleague.subjects[0].mine, false);
    // A class the teacher does not see is not found; the school's standard is every teacher's to read.
    assert.equal(refused(() => boardOf(db, { classId: made.a5.id }, teacher("bbauer", [made.b5.id]))).kind, "NotFoundError");
    assert.deepEqual(boardOf(db, { programmeId: made.programme }, teacher("bbauer", [made.b5.id])).may, { school: false, subjects: [] });
    // A line: its owners change its subject, and a class's board proposes the lines of the class's teachers.
    const onLine = (who) => boardOf(db, { programmeId: made.programme, lineId: made.line }, who);
    assert.deepEqual([onLine(admin).may, onLine(teacher("gunter", [])).may, onLine(teacher("amaier", [made.a5.id])).may], [{ school: true, subjects: [made.curriculum.id] }, { school: false, subjects: [made.curriculum.id] }, { school: false, subjects: [] }]);
    assert.deepEqual([onLine(teacher("gunter", [])).subjects[0].mine, onLine(teacher("amaier", [made.a5.id])).subjects[0].mine], [true, false]);
    createLine(db, made.curriculum.id, { name: "Maier" }, { username: "amaier" });
    const proposing = boardOf(db, { classId: made.a5.id }, teacher("amaier", [made.a5.id]));
    assert.deepEqual([proposing.subjects[0].proposed.map((line) => line.name), proposing.lines.map((line) => [line.subject, line.name])], [["Maier"], [["WMC", "Maier"], ["WMC", "Standard"]]]);
    assert.equal(proposing.subjects[0].follows.line.name, "Standard", "proposed, not chosen");
    // A class without a programme has no board.
    const kolleg = createClass(db, made.now.id, { name: "kolleg-a" });
    assert.equal(refused(() => boardOf(db, { classId: kolleg.id }, admin)).key, "exam.errors.classCurriculum.noProgramme");
  });
});

describe("the colour family of a curriculum (reader-course-colours)", () => {
  test("a curriculum no course is named like gets a family by its name, and keeps it", () => {
    createCurriculum(db, { name: "DBI" });
    createCurriculum(db, { name: "POSE" });
    const family = (name) => subjectFamilies(db)(name);
    assert.ok(colourFamilies.includes(family("DBI")));
    assert.notEqual(family("POSE"), family("DBI"));
    const before = family("DBI");
    createCurriculum(db, { name: "AM" });
    assert.equal(family("DBI"), before);
    assert.ok(colourFamilies.includes(family("AM")));
  });
});
