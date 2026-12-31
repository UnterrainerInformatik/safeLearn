/**
 * Study programmes and a class's curriculum (`study-programmes`,
 * `class-curriculum`), unit by unit: which programme a class belongs to and
 * which classes are one over the years, a programme with its refusals, where
 * a class teaches a block and what follows for its courses, a class's layer
 * of competences, what a block needs, what a class has held and assessed by
 * a date over a closed and an open school year, and a curriculum's colour.
 *
 * No browser, no login, no server: database and corpus are fixtures in
 * temporary directories (`planned-fixtures.js`).
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { boardOf, yearsOfCohort } from "../exam/class-board.js";
import { needsOf, needStates, placesOf, setBlockNeeds, setClassBlock, teachesIn, withBlockNeedsChange, withClassBlockChange } from "../exam/class-curriculum.js";
import { closeYear, cohortOf, createClass, createCourse, createYear, getCourse, programmeCodeOfClass, programmeOfClass, renameClass, sameCohort, setCurrentYear, updateCourse } from "../exam/classes.js";
import {
  addClassCompetence,
  addCompetence,
  addLegalCompetence,
  competencesOf,
  owed,
  removeClassCompetence,
  removeCompetence,
  setClassCompetence,
  setClassCompetences,
  setTick,
  updateCompetence,
  withClassCompetenceChange,
} from "../exam/competences.js";
import { courseScope, movedInOf, movedOf } from "../exam/course-scope.js";
import { addBlock, addItems, createCurriculum, deleteCurriculum, getCurriculum, moveBlock, removeBlock } from "../exam/curriculum.js";
import { createColumn, missingAndCoverage, setResult } from "../exam/gradebook.js";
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
 * and two in grade 5, each with one page that carries one competence, and
 * stands in the programme `Informatik` (`hif`) with lessons in the grades 4
 * and 5 alone.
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
  const competence = (legalId, name, corpusPath) => {
    const id = addCompetence(db, curriculum.id, { name, legalId });
    setTick(db, curriculum.id, { path: corpusPath, competenceId: id, ticked: true });
    return id;
  };
  const c = { rest: competence(legal4, "REST entwickeln", pages.acid), k8s: competence(legal4, "Kubernetes betreiben", pages.cqrs), threads: competence(legal5, "Threads einsetzen", pages.homework), mqtt: competence(legal5, "Message Queues und MQTT", pages.handout) };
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
  return { before, now, curriculum, blocks, legal4, legal5, c, programme, a4, a5, b5, cohort, layer: { cohort, programmeId: programme } };
}

const labels = (list) => list.map((each) => `${each.label} ${each.name}${each.struck ? " (struck)" : ""}${each.own ? " (own)" : ""}`);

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
    setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 5, semester: 1 }, by);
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

describe("where a class teaches a block (class-curriculum, curriculum-grades)", () => {
  test("a class departs and only the departure is stored; back at the school's place nothing is; another class and the school are untouched", () => {
    const made = school();
    const stored = () => db.prepare("SELECT COUNT(*) AS n FROM class_block").get().n;
    assert.equal(stored(), 0);
    setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 5, semester: 1 }, by);
    assert.equal(stored(), 1);
    const place = placesOf(db, made.curriculum.id, made.cohort).get(made.blocks.kubernetes);
    assert.deepEqual([place.grade, place.semester, place.school, place.moved, place.by], [5, 1, { grade: 4, semester: 2 }, true, "amaier"]);
    assert.equal(placesOf(db, made.curriculum.id).get(made.blocks.kubernetes).moved, false);
    assert.equal(placesOf(db, made.curriculum.id, cohortOf("5bhif", made.now)).get(made.blocks.kubernetes).moved, false);
    assert.deepEqual(getCurriculum(db, made.curriculum.id).blocks.find((block) => block.id === made.blocks.kubernetes).grade, 4);
    // Placed where the school has it: nothing stays stored.
    setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 4, semester: 2 }, by);
    assert.equal(stored(), 0);
    // Returned with null, and taken back with Undo.
    setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 5, semester: 2 }, by);
    const undo = withClassBlockChange(db, made.cohort, made.blocks.kubernetes, () => setClassBlock(db, made.layer, made.blocks.kubernetes, null, by));
    assert.equal(stored(), 0);
    undo.restore();
    assert.deepEqual([placesOf(db, made.curriculum.id, made.cohort).get(made.blocks.kubernetes)].map((each) => [each.grade, each.semester]), [[5, 2]]);
  });

  test("refused: a grade the subject has no lessons in, a place that is none, a class without a programme, a block that is not there", () => {
    const made = school();
    assert.equal(refused(() => setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 3, semester: 1 }, by)).key, "exam.errors.classCurriculum.notTaught");
    assert.equal(refused(() => setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 5, semester: 3 }, by)).key, "exam.errors.classCurriculum.place");
    assert.equal(refused(() => setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 6, semester: 1 }, by)).key, "exam.errors.classCurriculum.place");
    assert.equal(refused(() => setClassBlock(db, { cohort: made.cohort, programmeId: null }, made.blocks.kubernetes, { grade: 5, semester: 1 }, by)).key, "exam.errors.classCurriculum.noProgramme");
    assert.equal(refused(() => setClassBlock(db, made.layer, 999, { grade: 5, semester: 1 }, by)).key, "exam.errors.curriculum.noBlock");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_block").get().n, 0);
  });

  test("the school moves a block onto a class's place: the departure goes; a block removed takes its departures along", () => {
    const made = school();
    setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 5, semester: 1 }, by);
    setClassBlock(db, made.layer, made.blocks.backend, { grade: 5, semester: 2 }, by);
    moveBlock(db, made.blocks.kubernetes, { grade: 5, semester: 1 });
    assert.deepEqual(db.prepare("SELECT block_id FROM class_block").all().map((row) => row.block_id), [made.blocks.backend]);
    assert.equal(placesOf(db, made.curriculum.id, made.cohort).get(made.blocks.kubernetes).moved, false);
    removeBlock(db, made.blocks.backend);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_block").get().n, 0);
  });

  test("a course works on the blocks its class teaches in its grade, and owes what follows", () => {
    const made = school();
    const idsOf = (course) => [...courseScope(db, course).blockIds].sort((a, b) => a - b);
    const owes = (course) => [...owed(db, course)].sort((a, b) => a - b);
    assert.deepEqual(idsOf(made.a5.course()), [made.blocks.architecture, made.blocks.queues]);
    assert.deepEqual(owes(made.a5.course()), [made.c.threads, made.c.mqtt]);
    assert.deepEqual(owes(made.a4.course()), [made.c.rest, made.c.k8s]);

    setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 5, semester: 1 }, by);
    // The class teaches Kubernetes in grade 5: listed there, said where the school has it, and its competences owed there.
    const scope = courseScope(db, made.a5.course());
    assert.deepEqual(idsOf(made.a5.course()), [made.blocks.kubernetes, made.blocks.architecture, made.blocks.queues]);
    assert.deepEqual([...scope.movedIn], [made.blocks.kubernetes]);
    assert.ok(scope.paths.has(pages.cqrs));
    assert.deepEqual(movedInOf(db, made.a5.course()).map((each) => [each.blockId, each.school]), [[made.blocks.kubernetes, { grade: 4, semester: 2 }]]);
    assert.deepEqual(owes(made.a5.course()), [made.c.k8s, made.c.threads, made.c.mqtt]);
    // Not owed in the grade it left: only Kubernetes carries it.
    assert.deepEqual(idsOf(made.a4.course()), [made.blocks.backend]);
    assert.deepEqual([...courseScope(db, made.a4.course()).movedOut], [made.blocks.kubernetes]);
    assert.deepEqual(owes(made.a4.course()), [made.c.rest]);
    // Another class has departed in nothing.
    assert.deepEqual(idsOf(made.b5.course()), [made.blocks.architecture, made.blocks.queues]);
    assert.deepEqual(owes(made.b5.course()), [made.c.threads, made.c.mqtt]);
    assert.equal(courseScope(db, made.b5.course()).paths.has(pages.cqrs), false);
    // A competence a block of the grade still carries stays owed in the grade the block left.
    setTick(db, made.curriculum.id, { path: pages.acid, competenceId: made.c.k8s, ticked: true });
    assert.deepEqual(owes(made.a4.course()), [made.c.rest, made.c.k8s]);
  });

  test("a class without a digit works on the whole curriculum and owes all of it", () => {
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

describe("a class's layer of competences (competences)", () => {
  test("another wording shows for the class alone and keeps label and ticks; the school's later change shows where the class has not changed", () => {
    const made = school();
    const ticks = () => db.prepare("SELECT COUNT(*) AS n FROM competence_page").get().n;
    const before = ticks();
    setClassCompetence(db, made.cohort, made.c.mqtt, { name: "Message Queues, MQTT und Kafka" }, by);
    const mine = competencesOf(db, made.curriculum.id, made.cohort).find((each) => each.id === made.c.mqtt);
    assert.deepEqual([mine.label, mine.name, mine.changed, mine.schoolName], ["5.1.2", "Message Queues, MQTT und Kafka", true, "Message Queues und MQTT"]);
    assert.equal(competencesOf(db, made.curriculum.id).find((each) => each.id === made.c.mqtt).name, "Message Queues und MQTT");
    assert.equal(competencesOf(db, made.curriculum.id, cohortOf("5bhif", made.now)).find((each) => each.id === made.c.mqtt).name, "Message Queues und MQTT");
    assert.equal(ticks(), before);
    updateCompetence(db, made.c.threads, { name: "Threads und Tasks" });
    updateCompetence(db, made.c.mqtt, { name: "MQTT" });
    assert.deepEqual(labels(competencesOf(db, made.curriculum.id, made.cohort)).slice(2), ["5.1.1 Threads und Tasks", "5.1.2 Message Queues, MQTT und Kafka"]);
    // Back to the school's wording: nothing stays stored.
    setClassCompetence(db, made.cohort, made.c.mqtt, { name: null, description: null }, by);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_competence").get().n, 0);
    assert.equal(competencesOf(db, made.curriculum.id, made.cohort).find((each) => each.id === made.c.mqtt).name, "MQTT");
  });

  test("struck: not owed by the class, its label and the labels after it stay, another class owes it; taken up again nothing is stored", () => {
    const made = school();
    setClassCompetence(db, made.cohort, made.c.threads, { struck: true }, by);
    assert.deepEqual(labels(competencesOf(db, made.curriculum.id, made.cohort)).slice(2), ["5.1.1 Threads einsetzen (struck)", "5.1.2 Message Queues und MQTT"]);
    assert.deepEqual([...owed(db, made.a5.course())], [made.c.mqtt]);
    assert.deepEqual([...owed(db, made.b5.course())].sort((a, b) => a - b), [made.c.threads, made.c.mqtt]);
    const told = missingAndCoverage(db, made.a5.course().id);
    assert.deepEqual(told.missing.notAssessed, [made.c.mqtt]);
    assert.deepEqual(told.legalCoverage.course.map((each) => [each.id, each.open]), [[made.legal5, [made.c.mqtt]]]);
    assert.equal(refused(() => setClassCompetence(db, made.cohort, made.c.threads, { struck: "yes" }, by)).key, "exam.errors.competences.struck");
    const undo = withClassCompetenceChange(db, made.cohort, made.curriculum.id, () => setClassCompetence(db, made.cohort, made.c.threads, { struck: false }, by));
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_competence").get().n, 0);
    assert.deepEqual([...owed(db, made.a5.course())].sort((a, b) => a - b), [made.c.threads, made.c.mqtt]);
    undo.restore();
    assert.deepEqual([...owed(db, made.a5.course())], [made.c.mqtt]);
  });

  test("the class's own: labelled after the school's, ticked on that class's columns alone and on no page, told to no other class; a taken name is refused", () => {
    const made = school();
    const own = addClassCompetence(db, made.cohort, made.curriculum.id, { name: "Kafka Streams einsetzen", legalId: made.legal5 }, by);
    assert.deepEqual(labels(competencesOf(db, made.curriculum.id, made.cohort)).slice(2), ["5.1.1 Threads einsetzen", "5.1.2 Message Queues und MQTT", "5.1.3 Kafka Streams einsetzen (own)"]);
    assert.equal(competencesOf(db, made.curriculum.id).some((each) => each.id === own), false);
    assert.equal(competencesOf(db, made.curriculum.id, cohortOf("5bhif", made.now)).some((each) => each.id === own), false);
    assert.ok(owed(db, made.a5.course()).has(own));
    assert.equal(owed(db, made.a4.course()).has(own), false);
    const column = createColumn(db, made.a5.course().id, { kind: "plusminus", date: "2036-10-01", competences: [own] });
    assert.ok(column.id > 0);
    assert.equal(refused(() => createColumn(db, made.b5.course().id, { kind: "plusminus", date: "2036-10-01", competences: [own] })).kind, "InvalidInputError");
    assert.equal(refused(() => setTick(db, made.curriculum.id, { path: pages.handout, competenceId: own, ticked: true })).key, "exam.errors.competences.foreign");
    assert.equal(refused(() => updateCompetence(db, own, { name: "Für alle" })).kind, "NotFoundError");
    // A name the class sees already, whatever its capitalization: the school's and its own.
    assert.equal(refused(() => addClassCompetence(db, made.cohort, made.curriculum.id, { name: "threads einsetzen", legalId: made.legal5 }, by)).key, "exam.errors.competences.nameTaken");
    assert.equal(refused(() => addClassCompetence(db, made.cohort, made.curriculum.id, { name: "KAFKA Streams einsetzen", legalId: made.legal5 }, by)).key, "exam.errors.competences.nameTaken");
    // Another class may use the name for its own.
    assert.ok(addClassCompetence(db, cohortOf("5bhif", made.now), made.curriculum.id, { name: "Kafka Streams einsetzen", legalId: made.legal5 }, by) > 0);
    // Removed with its ticks.
    removeClassCompetence(db, made.cohort, own);
    assert.equal(competencesOf(db, made.curriculum.id, made.cohort).some((each) => each.id === own), false);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment_competence WHERE competence_id = ?").get(own).n, 0);
  });

  test("written as a whole: changed, struck and own replace the layer, all or nothing; removing a school's competence removes what classes hold for it", () => {
    const made = school();
    setClassCompetences(db, made.cohort, made.curriculum.id, { changed: [{ id: made.c.mqtt, name: "MQTT und Kafka" }], struck: [made.c.threads], own: [{ name: "Kafka Streams", legalId: made.legal5 }] }, by);
    assert.deepEqual(labels(competencesOf(db, made.curriculum.id, made.cohort)).slice(2), ["5.1.1 Threads einsetzen (struck)", "5.1.2 MQTT und Kafka", "5.1.3 Kafka Streams (own)"]);
    const own = competencesOf(db, made.curriculum.id, made.cohort).find((each) => each.own).id;
    // Refused as a whole: a struck one that is changed too, and an id that is no competence of the curriculum.
    const bad = refused(() => setClassCompetences(db, made.cohort, made.curriculum.id, { changed: [{ id: 999, name: "X" }], struck: [made.c.rest], own: [{ id: own, name: "Kafka Streams" }] }, by));
    assert.match(bad.kind, /InvalidInputError|NotFoundError|ConflictError/);
    assert.deepEqual(labels(competencesOf(db, made.curriculum.id, made.cohort)).slice(2), ["5.1.1 Threads einsetzen (struck)", "5.1.2 MQTT und Kafka", "5.1.3 Kafka Streams (own)"]);
    // What is not named follows the school again; an own one not sent goes.
    const answer = setClassCompetences(db, made.cohort, made.curriculum.id, { changed: [], struck: [], own: [] }, by);
    assert.deepEqual(answer.removed.map((each) => each.name), ["Kafka Streams"]);
    assert.deepEqual(labels(competencesOf(db, made.curriculum.id, made.cohort)), labels(competencesOf(db, made.curriculum.id)));
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_competence").get().n, 0);
    setClassCompetence(db, made.cohort, made.c.threads, { struck: true }, by);
    removeCompetence(db, made.c.threads);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_competence").get().n, 0);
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

  test("before what it needs and in the same semester, per layer: the school's, a class that repairs it and a class that causes it", () => {
    const made = school();
    const { backend, kubernetes, architecture, queues } = made.blocks;
    // In the school's standard Backend (4 WS) needs Kubernetes (4 SS): it stands before what it needs.
    setBlockNeeds(db, backend, [kubernetes], by);
    setBlockNeeds(db, queues, [architecture], by);
    const needs = needsOf(db, [made.curriculum.id]);
    const states = (cohort) => {
      const told = needStates(placesOf(db, made.curriculum.id, cohort), needs);
      return { before: told.before.map((need) => need.blockId), same: told.same.map((need) => need.blockId) };
    };
    assert.deepEqual(states(null), { before: [backend], same: [] });
    // 5AHIF repairs it by teaching Backend in 5 WS, and causes another by teaching Queues in 5 WS beside Architecture.
    setClassBlock(db, made.layer, backend, { grade: 5, semester: 1 }, by);
    setClassBlock(db, made.layer, queues, { grade: 5, semester: 1 }, by);
    assert.deepEqual(states(made.cohort), { before: [], same: [queues] });
    setClassBlock(db, made.layer, architecture, { grade: 5, semester: 2 }, by);
    assert.deepEqual(states(made.cohort), { before: [queues], same: [] });
    assert.deepEqual(states(cohortOf("5bhif", made.now)), { before: [backend], same: [] });
  });
});

describe("what a class has held and assessed by a date (class-curriculum)", () => {
  const admin = { admin: true, username: "admin", scope: { all: true, classIds: null } };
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
    // The class moves Kubernetes to 5 SS: it is not open any more. A struck competence is assessed by nobody.
    setClassBlock(db, made.layer, made.blocks.kubernetes, { grade: 5, semester: 2 }, by);
    setClassCompetence(db, made.cohort, made.c.k8s, { struck: true }, by);
    const moved = at("2036-10-10");
    assert.deepEqual(moved.block(made.blocks.kubernetes).held, { done: 0, total: 1, state: "none" });
    assert.equal(moved.block(made.blocks.kubernetes).assessed, null);
    assert.deepEqual([moved.block(made.blocks.kubernetes).moved, moved.block(made.blocks.kubernetes).school], [true, { grade: 4, semester: 2 }]);
    // The school's standard has no calendar.
    const standard = boardOf(db, { programmeId: made.programme }, admin);
    assert.equal(standard.shown.kind, "school");
    assert.equal(standard.line, null);
    assert.equal(standard.subjects[0].blocks[0].held, undefined);
    assert.equal(standard.subjects[0].blocks.find((each) => each.id === made.blocks.kubernetes).moved, false);
  });

  test("what a session may change: an admin everything, a teacher the subject the timetable names them in, in the class they see", () => {
    const made = school();
    assert.equal(teachesIn(db, "amaier", made.cohort, made.curriculum.id), true);
    assert.equal(teachesIn(db, "AMaier", made.cohort, made.curriculum.id), true);
    assert.equal(teachesIn(db, "bbauer", made.cohort, made.curriculum.id), false);
    assert.equal(teachesIn(db, "amaier", cohortOf("5bhif", made.now), made.curriculum.id), false);
    const teacher = (username, classIds) => ({ admin: false, username, scope: { all: false, classIds: new Set(classIds) } });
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
