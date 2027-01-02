/**
 * The coverage forecast (`coverage-forecast`), unit by unit over
 * `exam/coverage-forecast.js`, `comingOf` of the lesson log and
 * `assessedOverStretches`: the state of each legal competence of the year,
 * what counts as taught and as planned, why a legal competence falls out,
 * what is open from earlier years, the classes of a programme as a session
 * sees them, and that reading writes nothing.
 *
 * One school serves it, in 2036/37 (with 2035/36 before it where a check
 * asks for it): `WMC` with `Docker` and `Parallel Algorithms` in 4 WS,
 * `Android & Kotlin` in 4 SS, `Kubernetes` in 5 WS and `IoT` in 5 SS. Under
 * `4.1` four competences, the first three covered by `Docker` and the fourth
 * by `Kubernetes`; `4.2` by `Parallel Algorithms`, `4.3` by `Android &
 * Kotlin`, `5.4` by `IoT`, and under `4.5` none. `4BHIF` and `5CHIF` have
 * `WMC` on Mondays, one lesson a week, and follow the default line.
 *
 * No browser, no login, no server: database and corpus are fixtures in
 * temporary directories (`planned-fixtures.js`).
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { resolveTarget, setTimeOff } from "../exam/calendar.js";
import { setLineBlockUse } from "../exam/class-curriculum.js";
import { cohortOf, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, setCover } from "../exam/competences.js";
import { forecastOfClass, forecastOfProgramme } from "../exam/coverage-forecast.js";
import { addBlock, addItems, createCurriculum } from "../exam/curriculum.js";
import { createForecast, setForecast } from "../exam/forecast.js";
import { createColumn, setResult } from "../exam/gradebook.js";
import { createLine, setDefaultLine } from "../exam/lines.js";
import { addEntry, comingOf, lessonDatesOf, planOf, setEntryHeld, usePlanPeriods } from "../exam/plan.js";
import "../exam/planned.js";
import { setDoneEarlier, setNotDone } from "../exam/planned-setup.js";
import { setProgramme } from "../exam/programmes.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";
import { at, openPlanned, periods, year2036 } from "./planned-fixtures.js";

const year2035 = { name: "2035/36", startsOn: "2035-09-17", summerStartsOn: "2036-02-18", endsOn: "2036-07-04" };
const by = { username: "gunter" };
const everybody = { scope: { all: true, classIds: null } };
const files = {
  docker: "TOPICS/WMC 4/(02) Docker/(01) Docker Intro (PRES).md",
  images: "TOPICS/WMC 4/(02) Docker/(02) Images (PRES).md",
  parallel: "TOPICS/WMC 4/(03) Parallel Algorithms/(01) Threads (PRES).md",
  forkjoin: "TOPICS/WMC 4/(03) Parallel Algorithms/(02) Fork Join (PRES).md",
  android: "TOPICS/WMC 4/(04) Android/(01) Kotlin (PRES).md",
  compose: "TOPICS/WMC 4/(04) Android/(02) Compose (PRES).md",
  pods: "TOPICS/WMC 5/(01) Kubernetes/(01) Pods (PRES).md",
  iot: "TOPICS/WMC 5/(02) IoT/(01) MQTT (PRES).md",
};
/** A Monday in October, in the winter semester, and one in the summer semester. */
const october = "2036-10-06";
const march = "2037-03-09";

let open;
let db;

beforeEach(async () => {
  usePlanPeriods(periods);
  open = await openPlanned();
  db = open.db;
  for (const file of Object.values(files)) open.write(file, "# Page\n\nSome work to do.\n");
  await open.rescan();
});

afterEach(() => {
  usePlanPeriods([]);
  open.close();
});

function school({ earlier = false } = {}) {
  const before = earlier ? createYear(db, year2035) : null;
  const year = createYear(db, year2036);
  setCurrentYear(db, year.id);
  const curriculum = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" });
  const block = (grade, semester, title, ...paths) => {
    const id = addBlock(db, curriculum.id, { grade, semester, title }).blocks.find((each) => each.title === title).id;
    addItems(db, id, { items: paths.map((path) => ({ kind: "page", path })) });
    return id;
  };
  const blocks = {
    docker: block(4, 1, "Docker", files.docker, files.images),
    parallel: block(4, 1, "Parallel Algorithms", files.parallel, files.forkjoin),
    android: block(4, 2, "Android & Kotlin", files.android, files.compose),
    kubernetes: block(5, 1, "Kubernetes", files.pods),
    iot: block(5, 2, "IoT", files.iot),
  };
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 1, 1] }] }, by);
  const legal = {
    l41: addLegalCompetence(db, curriculum.id, { grade: 4, name: "Container" }),
    l42: addLegalCompetence(db, curriculum.id, { grade: 4, name: "Parallelität" }),
    l43: addLegalCompetence(db, curriculum.id, { grade: 4, name: "Mobile" }),
    l44: addLegalCompetence(db, curriculum.id, { grade: 4, name: "Leer" }),
    l51: addLegalCompetence(db, curriculum.id, { grade: 5, name: "Dinge" }),
  };
  const line = createLine(db, curriculum.id, { name: "Standard" }, by);
  setDefaultLine(db, curriculum.id, line);
  const competence = (name, legalId, blockId, grade = null) => {
    const id = addCompetence(db, line, { name, legalId, grade });
    setCover(db, line, blockId, id, true);
    return id;
  };
  const c = {
    build: competence("Container bauen", legal.l41, blocks.docker),
    images: competence("Images bauen", legal.l41, blocks.docker),
    compose: competence("Container verbinden", legal.l41, blocks.docker),
    cluster: competence("Container verteilen", legal.l41, blocks.kubernetes, 5),
    threads: competence("Threads", legal.l42, blocks.parallel),
    mobile: competence("Apps bauen", legal.l43, blocks.android),
    things: competence("Dinge verbinden", legal.l51, blocks.iot),
  };
  /** A lesson plan of `grade` with lessons of texts and pages per semester. */
  const planned = (name, grade, first = [], second = []) => {
    const id = createForecast(db, curriculum.id, { grade, name }).id;
    const lessons = (list) => list.map((entries) => ({ entries: entries.map((entry) => (entry.endsWith(".md") ? { path: entry } : { text: entry })) }));
    setForecast(db, { forecastId: id }, { firstSemester: lessons(first), secondSemester: lessons(second) });
    return id;
  };
  const courseOf = (classId, subject, { lessonPlan = null, period = 1, curriculumId = curriculum.id } = {}) => {
    const made = createCourse(db, classId, { subject });
    enterLessons(db, made.id, "amaier", [{ weekday: 1, period }], periods);
    updateCourse(db, made.id, { curriculumId, ...(lessonPlan === null ? {} : { forecastId: lessonPlan }) });
    const course = () => getCourse(db, made.id);
    const enter = (date, path) => addEntry(db, course(), periods, { date, period, path });
    const hold = (date, path) => setEntryHeld(db, course(), periods, enter(date, path).id, { held: true }, { username: "amaier", at: at(date, "18:00") });
    const column = (date, competences, { kind = "homework", result = true, value = { percent: 80 } } = {}) => {
      const id = createColumn(db, made.id, { kind, name: `Übung ${date}`, date, competences }).id;
      if (result) setResult(db, id, "if150001", value);
      return id;
    };
    return { id: made.id, course, enter, hold, column };
  };
  const classOf = (name, options = {}, inYear = year) => {
    const made = createClass(db, inYear.id, { name, students: [{ username: "if150001", name: "Anna Aigner" }] });
    enterTeacher(db, made.id, "amaier");
    return { id: made.id, cohort: cohortOf(name.toLowerCase(), inYear), ...courseOf(made.id, "WMC", options) };
  };
  return { before, year, id: curriculum.id, blocks, programme, legal, line, c, planned, courseOf, classOf };
}

const read = (classId, when = october, options = {}) => forecastOfClass(db, classId, { periods, at: at(when), ...options });
/** The forecast of `WMC` of a class. */
const wmc = (klass, when, options) => read(klass.id, when, options).subjects.find((subject) => subject.name === "WMC");
const states = (subject) => Object.fromEntries(subject.legal.map((legal) => [legal.number, legal.state]));
const legalOf = (subject, number) => subject.legal.find((legal) => legal.number === number);
const reasons = (subject, number) => legalOf(subject, number).blocks.map((block) => [block.title, block.reason, ...(block.semesters ? [block.semesters] : [])]);

describe("each legal competence of the year has a state for the class", () => {
  test("one assessed competence is enough, the others are named as not assessed; an exam, a column without results and one of tomorrow cover nothing", () => {
    const s = school();
    const b = s.classOf("4BHIF");
    b.column("2036-09-22", [s.c.build]);
    const found = wmc(b);
    assert.equal(legalOf(found, "4.1").state, "covered");
    assert.deepEqual(legalOf(found, "4.1").notAssessed.map(({ label, name }) => [label, name]), [["4.1.2", "Images bauen"], ["4.1.3", "Container verbinden"]], "what the course owes; `4.1.4` is taught in grade 5");
    b.column("2036-09-29", [s.c.mobile], { result: false });
    b.column("2036-10-20", [s.c.threads]);
    assert.deepEqual(states(wmc(b)), { 4.1: "covered", 4.2: "toAssess", 4.3: "toAssess" }, "a column without results is planned, and so is one dated later");
    assert.equal(states(wmc(b, "2036-10-20"))["4.2"], "covered", "on its day it is assessed");
    const other = s.classOf("4CHIF");
    other.column("2036-09-22", [s.c.build], { kind: "teacherexam", value: { grade: 2 } });
    assert.equal(states(wmc(other))["4.1"], "noForecast", "an exam opens nothing");
  });

  test("planned for the summer by the lesson plan, held, and not taught any more", () => {
    const s = school();
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4, [[files.docker]], [["Start"], ["Mehr"], [files.android]]) });
    b.hold("2036-09-22", files.docker);
    const found = wmc(b);
    assert.deepEqual(states(found), { 4.1: "toAssess", 4.2: "notTaught", 4.3: "toAssess" });
    assert.deepEqual(found.counts, { covered: 0, toAssess: 2, noForecast: 0, notTaught: 1, earlier: 0 });
    assert.deepEqual(reasons(found, "4.2"), [["Parallel Algorithms", "notPlanned"]], "the lesson plan holds no page of it and the lesson log none either");
    assert.equal(legalOf(found, "4.1").blocks, undefined, "only the warning says why");
  });

  test("without a lesson plan nothing is told as not taught; a page entered by hand counts as planned", () => {
    const s = school();
    const a = s.classOf("4AHIF");
    assert.deepEqual(states(wmc(a)), { 4.1: "noForecast", 4.2: "noForecast", 4.3: "noForecast" });
    assert.deepEqual(wmc(a).courses.map(({ subject, lessonPlan }) => [subject, lessonPlan]), [["WMC", null]]);
    a.enter("2036-10-13", files.android);
    assert.equal(states(wmc(a))["4.3"], "toAssess");
    assert.equal(states(wmc(a, "2036-10-13"))["4.3"], "toAssess", "today's lesson is a coming one");
    assert.equal(states(wmc(a, "2036-10-14"))["4.3"], "noForecast", "over and not held");
  });

  test("assessed last year, by the same class a grade lower", () => {
    const s = school({ earlier: true });
    const before = s.classOf("4CHIF", {}, s.before);
    before.column("2035-10-08", [s.c.build]);
    const c = s.classOf("5CHIF", { lessonPlan: s.planned("WMC 5", 5) });
    assert.deepEqual(states(wmc(c)), { 4.1: "covered", 5.1: "notTaught" });
  });

  test("covered earlier in the course counts as covered", () => {
    const s = school();
    const b = s.classOf("4BHIF");
    db.prepare("INSERT INTO competence_page (line_id, competence_id, curriculum_id, path) VALUES (?, ?, ?, ?)").run(s.line, s.c.threads, s.id, files.parallel);
    setDoneEarlier(db, b.course(), { items: [{ path: files.parallel }], done: true }, { username: "amaier", at: at(october) });
    const found = legalOf(wmc(b), "4.2");
    assert.deepEqual([found.state, found.notAssessed], ["covered", []]);
  });

  test("a later grade teaches it too: still not taught any more this year, and the forecast names the block", () => {
    const s = school();
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4) });
    const found = legalOf(wmc(b), "4.1");
    assert.equal(found.state, "notTaught");
    assert.deepEqual(found.later.map(({ title, grade, semester }) => [title, grade, semester]), [["Kubernetes", 5, 1]]);
    assert.deepEqual(legalOf(wmc(b), "4.3").later, []);
  });

  test("below the floor and another grade's are not named; a block the line leaves out takes its legal competence along", () => {
    const s = school();
    const b = s.classOf("4BHIF");
    assert.deepEqual(wmc(b).legal.map((legal) => legal.number), ["4.1", "4.2", "4.3"], "neither `4.4`, which holds no competence, nor `5.1`");
    setLineBlockUse(db, s.line, s.blocks.parallel, false, { programmeId: s.programme, username: "gunter" });
    assert.deepEqual(wmc(b).legal.map((legal) => legal.number), ["4.1", "4.3"]);
  });

  test("two courses of one curriculum are told as one: what one holds counts, and one without a lesson plan forbids the warning", () => {
    const s = school();
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4) });
    const second = s.courseOf(b.id, "WMC2", { period: 4 });
    b.hold("2036-09-22", files.parallel);
    const found = wmc(b);
    assert.deepEqual(states(found), { 4.1: "noForecast", 4.2: "toAssess", 4.3: "noForecast" });
    assert.deepEqual(found.courses.map((course) => [course.subject, course.lessonPlan?.name ?? null]), [["WMC", "WMC 4"], ["WMC2", null]]);
    updateCourse(db, second.id, { forecastId: s.planned("WMC 4 B", 4, [], [[files.android]]) });
    assert.deepEqual(states(wmc(b)), { 4.1: "notTaught", 4.2: "toAssess", 4.3: "toAssess" });
  });

  test("nothing is forecast for another school year, a class without a line and one without a curriculum; without periods there is no forecast", () => {
    const s = school({ earlier: true });
    const before = s.classOf("4CHIF", {}, s.before);
    assert.deepEqual([read(before.id).current, read(before.id).subjects], [false, []]);
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4) });
    assert.deepEqual(states(wmc(b, october, { periods: [] })), { 4.1: "noForecast", 4.2: "noForecast", 4.3: "noForecast" });
    assert.equal(wmc(b, october, { periods: [] }).courses[0].lessonsLeft, null);
    const bare = createClass(db, s.year.id, { name: "1AHIF" });
    createCourse(db, bare.id, { subject: "D" });
    assert.deepEqual([read(bare.id).current, read(bare.id).subjects], [true, []]);
    setDefaultLine(db, s.id, null);
    assert.deepEqual(read(b.id).subjects, [], "no line");
    setDefaultLine(db, s.id, s.line);
    const next = createYear(db, { name: "2037/38", startsOn: "2037-09-14", summerStartsOn: "2038-02-22", endsOn: "2038-07-09" });
    setCurrentYear(db, next.id);
    assert.deepEqual([read(b.id).current, read(b.id).subjects], [false, []]);
    assert.throws(() => read(9999), /no class 9999/);
  });

  test("a class without a grade is read alone, by the default line and over the whole curriculum", () => {
    const s = school();
    const k = s.classOf("kolleg-a");
    k.column("2036-09-22", [s.c.build]);
    const found = wmc(k);
    assert.deepEqual(states(found), { 4.1: "covered", 4.2: "noForecast", 4.3: "noForecast", 5.1: "noForecast" });
    assert.deepEqual([found.earlier, found.unknownGrades, found.onBoard], [[], [], false]);
  });

  test("reading writes nothing, whatever the lesson log would reconcile", () => {
    const s = school();
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4, [[files.docker]]) });
    b.column("2036-10-20", [s.c.build], { result: false });
    db.prepare("DELETE FROM plan_entry WHERE task_id IS NOT NULL").run();
    const changes = () => db.prepare("SELECT total_changes() AS n").get().n;
    const before = changes();
    read(b.id);
    forecastOfProgramme(db, s.programme, everybody, { periods, at: at(october) });
    comingOf(db, b.course(), periods, { at: at(october) });
    assert.equal(changes(), before);
    planOf(db, b.course(), periods, { at: at(october) });
    assert.ok(changes() > before, "the lesson log's own reading places the homework's brick again");
  });
});

describe("what counts as taught and as planned", () => {
  test("the winter's rest plans nothing, though the summer has room, until somebody enters it there", () => {
    const s = school();
    const b = s.classOf("4BHIF");
    const winter = lessonDatesOf(db, b.course(), periods).semesters[0].lessons.map((lesson) => lesson.date);
    const late = winter.at(-2);
    updateCourse(db, b.id, { forecastId: s.planned("WMC 4", 4, [["Eins"], ["Zwei"], [files.docker], [files.images]]) });
    const found = wmc(b, late);
    assert.equal(legalOf(found, "4.1").state, "notTaught");
    assert.deepEqual(reasons(found, "4.1"), [["Docker", "noRoom", [1]]]);
    b.enter(march, files.docker);
    assert.equal(states(wmc(b, late))["4.1"], "toAssess");
  });

  test("a cancelled lesson plans nothing, and says why", () => {
    const s = school();
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4) });
    b.enter("2036-10-13", files.docker);
    assert.equal(states(wmc(b))["4.1"], "toAssess");
    setTimeOff(db, resolveTarget(db, { courseId: b.id }), { from: "2036-10-13", off: true, label: "Ausflug" }, periods);
    assert.equal(states(wmc(b))["4.1"], "notTaught");
    assert.deepEqual(reasons(wmc(b), "4.1"), [["Docker", "noRoom", [1]]]);
  });

  test("left out on purpose is neither taught nor planned, also where the lesson plan holds it", () => {
    const s = school();
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4, [[files.parallel], [files.forkjoin]]) });
    assert.equal(states(wmc(b))["4.2"], "toAssess");
    setNotDone(db, b.course(), { items: [{ path: files.parallel }], done: true }, { username: "amaier", at: at(october) });
    assert.equal(states(wmc(b))["4.2"], "toAssess", "the other page is still to come");
    setNotDone(db, b.course(), { items: [{ path: files.forkjoin }], done: true }, { username: "amaier", at: at(october) });
    assert.deepEqual(reasons(wmc(b), "4.2"), [["Parallel Algorithms", "notDone"]]);
    b.enter("2036-10-13", files.parallel);
    assert.equal(states(wmc(b))["4.2"], "toAssess", "a lesson that holds it all the same counts as for any page");
  });

  test("a homework handed out without results counts as planned", () => {
    const s = school();
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4) });
    assert.equal(states(wmc(b))["4.3"], "notTaught");
    b.column("2036-09-29", [s.c.mobile], { result: false });
    assert.equal(states(wmc(b))["4.3"], "toAssess");
  });
});

describe("a warning says why the matter falls out", () => {
  test("forgotten to mark: a past lesson holds it and is not marked as held; marking ends the warning", () => {
    const s = school();
    const c = s.classOf("5CHIF", { lessonPlan: s.planned("WMC 5", 5) });
    const entry = c.enter("2036-09-29", files.iot);
    assert.deepEqual(reasons(wmc(c), "5.1"), [["IoT", "over"]]);
    setEntryHeld(db, c.course(), periods, entry.id, { held: true }, { username: "amaier", at: at(october) });
    assert.equal(states(wmc(c))["5.1"], "toAssess");
  });

  test("the class is past the lesson of the lesson plan that holds it", () => {
    const s = school();
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4, [[files.parallel], [files.docker], [files.images]]) });
    b.hold("2036-09-22", files.docker);
    assert.deepEqual(reasons(wmc(b), "4.2"), [["Parallel Algorithms", "over"]]);
  });

  test("the lessons left are counted from today on, without the cancelled ones, with and without a lesson plan", () => {
    const s = school();
    const a = s.classOf("4AHIF");
    const dates = lessonDatesOf(db, a.course(), periods).semesters.flatMap((semester) => semester.lessons.map((lesson) => lesson.date));
    const left = (from) => dates.filter((date) => date >= from).length;
    assert.ok(left(october) > 20);
    assert.equal(wmc(a).courses[0].lessonsLeft, left(october));
    assert.equal(wmc(a, "2036-10-07").courses[0].lessonsLeft, left(october) - 1);
    setTimeOff(db, resolveTarget(db, { courseId: a.id }), { from: "2036-10-13", off: true, label: "Ausflug" }, periods);
    assert.equal(wmc(a).courses[0].lessonsLeft, left(october) - 1);
  });
});

describe("what is open from earlier years stands apart", () => {
  test("taught in grade 4 and never assessed: open from that year, apart from this year's; assessed since, it is gone", () => {
    const s = school({ earlier: true });
    const before = s.classOf("4CHIF", {}, s.before);
    before.hold("2035-10-08", files.compose);
    const c = s.classOf("5CHIF", { lessonPlan: s.planned("WMC 5", 5, [[files.iot]]) });
    const found = wmc(c);
    assert.deepEqual(found.earlier.map(({ number, year, taught }) => [number, year, taught]), [["4.2", "2035/36", false], ["4.3", "2035/36", true]]);
    assert.deepEqual(states(found), { 4.1: "notTaught", 5.1: "toAssess" }, "`4.1` is of this year too, by `Kubernetes`, and told there alone");
    assert.deepEqual([found.counts.notTaught, found.counts.earlier, found.unknownGrades], [1, 2, []]);
    c.column("2036-09-22", [s.c.mobile]);
    assert.deepEqual(wmc(c).earlier.map((legal) => legal.number), ["4.2"]);
  });

  test("of a grade the instance holds no course of, nothing is open, and it says that it knows nothing of it", () => {
    const s = school();
    const c = s.classOf("5CHIF");
    assert.deepEqual([wmc(c).earlier, wmc(c).unknownGrades], [[], [4]]);
    assert.deepEqual(wmc(s.classOf("4BHIF")).unknownGrades, [], "nothing of `WMC` is taught before grade 4");
  });
});

describe("the classes of a programme", () => {
  test("by name, as far as the session sees them, with the two counts; a hidden class is in no count", () => {
    const s = school();
    const c = s.classOf("5CHIF");
    const b = s.classOf("4BHIF", { lessonPlan: s.planned("WMC 4", 4) });
    const bare = createClass(db, s.year.id, { name: "1AHIF" });
    s.classOf("4AHEL");
    const all = forecastOfProgramme(db, s.programme, everybody, { periods, at: at(october) });
    assert.deepEqual(all.classes.map((klass) => [klass.name, klass.subjects.map((subject) => subject.name)]), [["1ahif", []], ["4bhif", ["WMC"]], ["5chif", ["WMC"]]]);
    assert.deepEqual(all.summary, { classes: 1, courses: 1 });
    assert.deepEqual(all.classes[1], read(b.id), "the page tells what the class's own reading tells");
    const some = forecastOfProgramme(db, s.programme, { scope: { all: false, classIds: new Set([bare.id, c.id]) } }, { periods, at: at(october) });
    assert.deepEqual([some.classes.map((klass) => klass.name), some.summary], [["1ahif", "5chif"], { classes: 0, courses: 1 }]);
  });

  test("a full programme - ten classes with fourteen subjects each - is derived fast enough to compute at every request", () => {
    const year = createYear(db, year2036);
    setCurrentYear(db, year.id);
    const subjects = [];
    const plans = [];
    for (let n = 0; n < 14; n += 1) {
      const curriculum = createCurriculum(db, { name: `F${n}`, fullName: `Fach ${n}` });
      const line = createLine(db, curriculum.id, { name: "Standard" }, by);
      setDefaultLine(db, curriculum.id, line);
      const ofGrade = {};
      for (const grade of [1, 2, 3, 4, 5]) {
        for (const semester of [1, 2]) {
          const title = `B${grade}.${semester}`;
          const blockId = addBlock(db, curriculum.id, { grade, semester, title }).blocks.find((each) => each.title === title).id;
          addItems(db, blockId, { items: Object.values(files).map((path) => ({ kind: "page", path })) });
          for (const part of [1, 2]) setCover(db, line, blockId, addCompetence(db, line, { name: `K${title}.${part}`, legalId: addLegalCompetence(db, curriculum.id, { grade, name: `L${title}.${part}` }) }), true);
        }
        ofGrade[grade] = createForecast(db, curriculum.id, { grade, name: `P${grade}` }).id;
        const lessons = Array.from({ length: 36 }, (_, index) => ({ entries: [{ path: Object.values(files)[index % 8] }, { text: `T${index}` }] }));
        setForecast(db, { forecastId: ofGrade[grade] }, { firstSemester: lessons, secondSemester: lessons });
      }
      plans.push({ curriculumId: curriculum.id, ofGrade });
      subjects.push({ curriculumId: curriculum.id, lessons: [2, 2, 2, 2, 2] });
    }
    const programme = setProgramme(db, { name: "Gross", code: "hif", subjects }, by);
    for (const name of ["1AHIF", "1BHIF", "2AHIF", "2BHIF", "3AHIF", "3BHIF", "4AHIF", "4BHIF", "5AHIF", "5BHIF"]) {
      const klass = createClass(db, year.id, { name, students: [{ username: "if150001", name: "Anna Aigner" }] });
      plans.forEach(({ curriculumId, ofGrade }, n) => {
        const course = createCourse(db, klass.id, { subject: `F${n}` });
        enterLessons(db, course.id, "amaier", [{ weekday: 1 + (n % 5), period: 1 + Math.floor(n / 5) }, { weekday: 1 + ((n + 2) % 5), period: 4 }], periods);
        updateCourse(db, course.id, { curriculumId, forecastId: ofGrade[Number(name[0])] });
      });
    }
    const started = performance.now();
    const found = forecastOfProgramme(db, programme, everybody, { periods, at: at(october) });
    const took = performance.now() - started;
    assert.equal(found.classes.flatMap((klass) => klass.subjects).length, 140);
    console.log(`forecastOfProgramme, 10 classes x 14 courses with a lesson plan: ${Math.round(took)} ms`);
    assert.ok(took < 6000, `forecastOfProgramme took ${Math.round(took)} ms`);
  });
});
