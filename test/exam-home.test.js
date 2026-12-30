/**
 * The module start page's data (`exam-home`, design D8), read by
 * `homeOverview` as `GET /exam/api/home` answers it, without a browser:
 *
 * - a teacher's "Now and this week" covers only the classes they see, and
 *   their course cards only the classes they are entered in;
 * - a sitting is due up to the end of the seventh day ahead in Vienna's
 *   calendar, not a minute later;
 * - a release column without a result is not counted, a released one neither;
 * - an admin sees every class's sittings but gets course cards only for the
 *   classes they are entered in;
 * - another school year than the current one has nothing due.
 *
 * Every database lives in a temporary directory removed after the check.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, test } from "node:test";

import { createClass, createCourse, createYear, setCurrentYear } from "../exam/classes.js";
import { openDatabase } from "../exam/db.js";
import { createColumn, setResult } from "../exam/gradebook.js";
import { createSitting, createTest } from "../exam/tests.js";
import { createQuestion } from "../exam/pool-edit.js";
import { endOfWeekAhead, homeOverview } from "../exam/home.js";
import { everyClass } from "../exam/gate.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";

const temporaryDirs = [];
const openDatabases = [];

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function freshDatabase() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-home-"));
  temporaryDirs.push(dir);
  const { db } = openDatabase(path.join(dir, "exam.sqlite"));
  openDatabases.push(db);
  return db;
}

/** Thursday 17 December 2026, 10:00 in Vienna. */
const thursday = "2026-12-17T09:00:00.000Z";

/**
 * Two classes of the current year, each with a course and a test: `own`
 * (4ahif, `tdent` entered) and `foreign` (9zzz, `fremd` entered).
 */
function twoClasses(db) {
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
  setCurrentYear(db, year.id);
  const category = db.prepare("INSERT INTO question_category (parent_id, name_de, name_en, position) VALUES (NULL, 'K', 'K', 0) RETURNING id").get().id;
  const { question } = createQuestion(db, {
    categoryId: category,
    type: "multichoice",
    nameDe: "Frage",
    nameEn: "Question",
    textDe: "<p>F</p>",
    textEn: "<p>Q</p>",
    answers: [
      { textDe: "<p>a</p>", textEn: "<p>a</p>", correct: true },
      { textDe: "<p>b</p>", textEn: "<p>b</p>", correct: false },
    ],
  });
  const build = (name, student, teacher, subject) => {
    const klass = createClass(db, year.id, { name, students: [{ username: student, familyName: "X", givenName: "Y" }] });
    enterTeacher(db, klass.id, teacher);
    const course = createCourse(db, klass.id, { subject, language: "de" });
    const test = createTest(db, course.id, { name: `${subject} test`, questionIds: [question.id] });
    return { klass, course, test, student };
  };
  return { year, question, own: build("4ahif", "anna", "tdent", "WMC"), foreign: build("9zzz", "foreignkid", "fremd", "NVS") };
}

/** A sitting of `testId` opening at `opensAt`, written straight in, as the scheduling form's checks lie elsewhere. */
function sittingAt(db, testId, opensAt, minutes = 50) {
  const sitting = createSitting(db, testId, {
    opensAt: new Date(Date.now() + 60 * 60000).toISOString(),
    closesAt: new Date(Date.now() + 120 * 60000).toISOString(),
    durationMinutes: 20,
  });
  const closesAt = new Date(Date.parse(opensAt) + minutes * 60000).toISOString();
  db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ? WHERE id = ?").run(opensAt, closesAt, sitting.id);
  return sitting.id;
}

const scopeOf = (...classes) => Object.freeze({ all: false, classIds: new Set(classes.map((klass) => klass.id)) });

test("a teacher sees what is due in the classes they see, and course cards of the classes they are entered in", () => {
  const db = freshDatabase();
  const { own, foreign } = twoClasses(db);
  const ownRunning = sittingAt(db, own.test.id, "2026-12-17T08:30:00.000Z");
  sittingAt(db, foreign.test.id, "2026-12-17T08:30:00.000Z");
  const ownMonday = sittingAt(db, own.test.id, "2026-12-21T08:00:00.000Z");
  sittingAt(db, foreign.test.id, "2026-12-21T08:00:00.000Z");

  const home = homeOverview(db, { scope: scopeOf(own.klass), username: "tdent", at: thursday });
  assert.equal(home.due, true);
  assert.deepEqual(home.running.map((sitting) => sitting.id), [ownRunning], "only the own class's running sitting");
  assert.equal(home.running[0].endsAt, "2026-12-17T09:40:00.000Z", "it ends at the latest a writing time after its start window");
  assert.deepEqual([home.running[0].class.name, home.running[0].course.subject, home.running[0].test.name], ["4ahif", "WMC", "WMC test"]);
  assert.deepEqual(home.upcoming.map((sitting) => sitting.id), [ownMonday], "only the own class's sitting on Monday");
  assert.deepEqual(home.courses.map((course) => [course.class.name, course.subject, course.students, course.tests, course.projects]), [["4ahif", "WMC", 1, 1, 0]]);
  assert.ok(!JSON.stringify(home).includes("9zzz"), "nothing of the foreign class");
});

test("a sitting is due up to the end of the seventh day ahead in Vienna, and not a minute later", () => {
  const db = freshDatabase();
  const { own } = twoClasses(db);
  // Thursday 24 December 2026 ends at 23:00 UTC in Vienna's winter time.
  assert.equal(endOfWeekAhead(thursday), "2026-12-24T23:00:00.000Z");
  const lastMinute = sittingAt(db, own.test.id, "2026-12-24T22:59:00.000Z");
  sittingAt(db, own.test.id, "2026-12-24T23:00:00.000Z");
  const home = homeOverview(db, { scope: scopeOf(own.klass), username: "tdent", at: thursday });
  assert.deepEqual(home.upcoming.map((sitting) => sitting.id), [lastMinute]);
});

test("a release column counts once it holds a result and only while it is not released", () => {
  const db = freshDatabase();
  const { own } = twoClasses(db);
  const empty = createColumn(db, own.course.id, { kind: "test", name: "Empty", date: "2026-11-03", maxPoints: 24 });
  const held = createColumn(db, own.course.id, { kind: "test", name: "Held", date: "2026-11-10", maxPoints: 24 });
  const released = createColumn(db, own.course.id, { kind: "test", name: "Released", date: "2026-11-17", maxPoints: 24 });
  setResult(db, held.id, own.student, { points: 17 });
  setResult(db, released.id, own.student, { points: 12 });
  db.prepare("UPDATE assessment SET released_at = NULL WHERE id IN (?, ?, ?)").run(empty.id, held.id, released.id);
  db.prepare("UPDATE assessment SET released_at = ? WHERE id = ?").run(thursday, released.id);

  const home = homeOverview(db, { scope: scopeOf(own.klass), username: "tdent", at: thursday });
  assert.deepEqual(
    home.unreleased.map((entry) => [entry.class.name, entry.course.subject, entry.columns, entry.results]),
    [["4ahif", "WMC", 1, 1]],
    "one column with one result: the empty and the released one are not counted"
  );
});

test("an admin entered in no class sees every class's sittings and gets no course card", () => {
  const db = freshDatabase();
  const { own, foreign } = twoClasses(db);
  sittingAt(db, own.test.id, "2026-12-17T08:30:00.000Z");
  sittingAt(db, foreign.test.id, "2026-12-17T08:30:00.000Z");
  const home = homeOverview(db, { scope: everyClass, username: "admin1", at: thursday });
  assert.equal(home.running.length, 2, "every class's running sitting");
  assert.deepEqual(home.courses, [], "no course card");
  enterTeacher(db, foreign.klass.id, "admin1");
  assert.deepEqual(
    homeOverview(db, { scope: everyClass, username: "admin1", at: thursday }).courses.map((course) => course.subject),
    ["NVS"],
    "once entered, the cards of that class"
  );
});

test("a school year other than the current one has nothing due, only its course cards", () => {
  const db = freshDatabase();
  const { own } = twoClasses(db);
  sittingAt(db, own.test.id, "2026-12-17T08:30:00.000Z");
  const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" });
  const later = createClass(db, next.id, { name: "5ahif" });
  enterTeacher(db, later.id, "tdent");
  createCourse(db, later.id, { subject: "WMC", language: "de" });
  const home = homeOverview(db, { yearId: next.id, scope: scopeOf(own.klass, later), username: "tdent", at: thursday });
  assert.equal(home.due, false);
  assert.deepEqual([home.running, home.upcoming, home.unreleased], [[], [], []]);
  assert.deepEqual(home.courses.map((course) => `${course.class.name} ${course.subject}`), ["5ahif WMC"]);
});

// ------------------------------------------------------- your next lessons

/**
 * "Your next lessons" (`exam-home`, lesson-forecast design D6) as data:
 * `amaier` teaches Monday, periods 1 and 5 in WMC of 4BHIF, which uses the
 * forecast of `WMC 4`, and Tuesday, period 3 in WMC of 5CHIF.
 */
test("your next lessons: by day with what is planned, the unprepared one counted and taken over; the holidays; no lessons; no periods", async () => {
  const { parsePeriods, viennaInstant } = await import("../exam/client/periods.js");
  const { getCourse, updateCourse } = await import("../exam/classes.js");
  const { createCurriculum } = await import("../exam/curriculum.js");
  const { setForecast } = await import("../exam/forecast.js");
  const { addEntry, takeOver } = await import("../exam/plan.js");
  const { lessonsAhead } = await import("../exam/home.js");
  const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40");
  const at = (date, time = "12:00") => new Date(viennaInstant(date, time)).toISOString();
  const friday = at("2026-12-18");
  const db = freshDatabase();
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const fourth = createCourse(db, createClass(db, year.id, { name: "4BHIF" }).id, { subject: "WMC" });
  const fifth = createCourse(db, createClass(db, year.id, { name: "5CHIF" }).id, { subject: "WMC" });
  enterLessons(db, fourth.id, "amaier", [{ weekday: 1, period: 1 }, { weekday: 1, period: 5 }], periods);
  enterLessons(db, fifth.id, "amaier", [{ weekday: 2, period: 3 }], periods);
  const curriculum = createCurriculum(db, { name: "WMC 4" });
  const forecast = setForecast(db, { curriculumId: curriculum.id, name: "WMC 4", grade: 4 }, { firstSemester: [{ entries: [{ text: "Docker Compose" }] }, { entries: [{ text: "Kubernetes" }] }], secondSemester: [] });
  updateCourse(db, fourth.id, { curriculumId: curriculum.id, forecastId: forecast.id });
  addEntry(db, getCourse(db, fourth.id), periods, { date: "2026-12-21", period: 1, text: "Revision" });
  addEntry(db, getCourse(db, fifth.id), periods, { date: "2026-12-22", period: 3, text: "Project work" });

  const ahead = lessonsAhead(db, { username: "amaier", at: friday, periods });
  assert.deepEqual(
    ahead.lessons.map((lesson) => [lesson.date, lesson.period, lesson.class.name, lesson.monday]),
    [
      ["2026-12-21", 1, "4bhif", "2026-12-21"],
      ["2026-12-21", 5, "4bhif", "2026-12-21"],
      ["2026-12-22", 3, "5chif", "2026-12-21"],
    ]
  );
  const [first, fifthPeriod] = ahead.lessons;
  assert.deepEqual([first.entries.map((entry) => entry.text), first.warning], [["Revision"], null]);
  // Period 5 holds no entry and shows the forecast: prepared by it, not counted (lesson-log-tasks D8).
  assert.deepEqual([fifthPeriod.forecast.map((entry) => entry.text), fifthPeriod.warning, ahead.unprepared], [["Docker Compose"], null, 0]);
  takeOver(db, getCourse(db, fourth.id), periods, { date: "2026-12-21", period: 5 }, { at: friday });
  const after = lessonsAhead(db, { username: "amaier", at: friday, periods });
  assert.deepEqual([after.lessons[1].entries.map((entry) => entry.text), after.lessons[1].warning, after.unprepared], [["Docker Compose"], null, 0]);
  // A lesson that has started is no longer ahead.
  assert.equal(lessonsAhead(db, { username: "amaier", at: at("2026-12-21", "08:10"), periods }).lessons[0].period, 5);
  // In the Christmas break nothing takes place in the next seven days.
  assert.deepEqual(lessonsAhead(db, { username: "amaier", at: at("2026-12-28"), periods }), { hasLessons: true, lessons: [], unprepared: 0, events: [] });
  assert.deepEqual(lessonsAhead(db, { username: "tdent", at: friday, periods }), { hasLessons: false, lessons: [], unprepared: 0, events: [] });
  assert.equal(lessonsAhead(db, { username: "amaier", at: friday, periods: [] }), null);
});

test("your next lessons: a lesson in which a project runs is not counted as unprepared and names the project (project-runs-in-lesson-log)", async () => {
  const { parsePeriods, viennaInstant } = await import("../exam/client/periods.js");
  const { usePlanPeriods } = await import("../exam/plan.js");
  const { setProjectPlannedStart } = await import("../exam/projects.js");
  const { lessonsAhead } = await import("../exam/home.js");
  const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40");
  const at = (date, time = "12:00") => new Date(viennaInstant(date, time)).toISOString();
  const db = freshDatabase();
  usePlanPeriods(periods);
  try {
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
    setCurrentYear(db, year.id);
    const course = createCourse(db, createClass(db, year.id, { name: "4BHIF" }).id, { subject: "WMC", weights: { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 } });
    enterLessons(db, course.id, "amaier", [{ weekday: 1, period: 1 }, { weekday: 1, period: 5 }], periods);
    const before = lessonsAhead(db, { username: "amaier", at: at("2026-12-18"), periods });
    assert.deepEqual([before.lessons.map((lesson) => lesson.warning), before.unprepared], [["nothing", "nothing"], 2]);
    const project = createColumn(db, course.id, { kind: "project", name: "Web Shop", date: "2027-01-18" });
    setProjectPlannedStart(db, project.id, "2026-12-14");
    const ahead = lessonsAhead(db, { username: "amaier", at: at("2026-12-18"), periods });
    assert.deepEqual(
      ahead.lessons.map((lesson) => [lesson.period, lesson.entries.length, lesson.running.map((item) => `${item.name} ${item.dueDate}`), lesson.warning]),
      [
        [1, 0, ["Web Shop 2027-01-18"], null],
        [5, 0, ["Web Shop 2027-01-18"], null],
      ]
    );
    assert.equal(ahead.unprepared, 0);
  } finally {
    usePlanPeriods([]);
  }
});

test("your next lessons name the events of the seven days the teacher sees, a range once under its first day, never as a lesson (calendar-events)", async () => {
  const { parsePeriods, viennaInstant } = await import("../exam/client/periods.js");
  const { resolveTarget, setEvent } = await import("../exam/calendar.js");
  const { lessonsAhead } = await import("../exam/home.js");
  const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50");
  const at = (date, time = "12:00") => new Date(viennaInstant(date, time)).toISOString();
  const db = freshDatabase();
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const fifth = createClass(db, year.id, { name: "5AHIF" });
  const other = createClass(db, year.id, { name: "4BHIF" });
  enterTeacher(db, fifth.id, "amaier");
  const course = createCourse(db, fifth.id, { subject: "WMC" });
  enterLessons(db, course.id, "amaier", [{ weekday: 1, period: 1 }], periods);
  setEvent(db, resolveTarget(db, { classId: fifth.id }), { from: "2027-05-03", to: "2027-05-07", kind: "matura-written", on: true });
  setEvent(db, resolveTarget(db, { classId: other.id }), { from: "2027-05-04", kind: "other", on: true, label: "Not mine" });
  setEvent(db, resolveTarget(db, { yearId: year.id }), { from: "2027-06-25", kind: "grade-deadline", on: true });

  const ahead = lessonsAhead(db, { username: "amaier", at: at("2027-04-30"), periods });
  assert.deepEqual(ahead.events.map((event) => [event.date, event.kind, event.fromDate, event.toDate, event.class?.name ?? null]), [["2027-05-03", "matura-written", "2027-05-03", "2027-05-07", "5ahif"]]);
  assert.deepEqual(ahead.lessons.map((lesson) => lesson.date), ["2027-05-03"]);
  // Seen from the middle of the Matura: once, under the first day within the window.
  assert.deepEqual(lessonsAhead(db, { username: "amaier", at: at("2027-05-05"), periods }).events.map((event) => [event.date, event.kind]), [["2027-05-05", "matura-written"]]);
  // A grade deadline on a day without lessons is listed; events are not lessons.
  const june = lessonsAhead(db, { username: "amaier", at: at("2027-06-22"), periods });
  assert.deepEqual(june.events.map((event) => [event.date, event.kind, event.level]), [["2027-06-25", "grade-deadline", "school"]]);
  assert.ok(june.lessons.every((lesson) => lesson.date !== "2027-06-25"));
});

test("your next lessons: a lesson an admin entered for a teacher is that teacher's, with its warning, and not the admin's (course-lesson-teachers)", async () => {
  const { parsePeriods, viennaInstant } = await import("../exam/client/periods.js");
  const { setCourseLesson } = await import("../exam/classes.js");
  const { lessonsAhead } = await import("../exam/home.js");
  const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45");
  const friday = new Date(viennaInstant("2026-12-18", "12:00")).toISOString();
  const db = freshDatabase();
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const klass = createClass(db, year.id, { name: "4AHIF" });
  enterTeacher(db, klass.id, "amaier");
  const course = createCourse(db, klass.id, { subject: "WMC" });
  // The admin `boss` is not entered in the class and enters Monday, period 2 for `amaier`.
  setCourseLesson(db, course.id, 1, 2, { label: "1POSEVS", teachers: ["amaier"] }, periods, { caller: "boss" });

  const ahead = lessonsAhead(db, { username: "amaier", at: friday, periods });
  assert.deepEqual(ahead.lessons.map((lesson) => [lesson.date, lesson.period]), [["2026-12-21", 2]]);
  assert.ok(ahead.lessons[0].warning, "nothing is planned: the warning is amaier's");
  assert.equal(ahead.unprepared, 1);
  assert.deepEqual(lessonsAhead(db, { username: "boss", at: friday, periods }), { hasLessons: false, lessons: [], unprepared: 0, events: [] });
});

/**
 * "To check off" (quick-lesson-log D1, D2) and where the lesson log opens
 * (D5): `amaier` teaches WMC 4BHIF on Mondays, periods 1 and 5; `bhuber` alone
 * on Tuesdays, period 2. Monday 2026-12-07, period 1 is cancelled; a homework
 * due 2026-11-30 leaves only its due brick in that day's period 5.
 */
async function checkOffCourse() {
  const { parsePeriods, viennaInstant } = await import("../exam/client/periods.js");
  const { getCourse } = await import("../exam/classes.js");
  const { resolveTarget, setTimeOff } = await import("../exam/calendar.js");
  const plan = await import("../exam/plan.js");
  const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40");
  const at = (date, time = "12:00") => new Date(viennaInstant(date, time)).toISOString();
  const db = freshDatabase();
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const klass = createClass(db, year.id, { name: "4BHIF" });
  const created = createCourse(db, klass.id, { subject: "WMC", weights: { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 } });
  enterLessons(db, created.id, "amaier", [{ weekday: 1, period: 1 }, { weekday: 1, period: 5 }], periods);
  enterLessons(db, created.id, "bhuber", [{ weekday: 2, period: 2 }], periods);
  const course = () => getCourse(db, created.id);
  const add = (date, period, text) => plan.addEntry(db, course(), periods, { date, period, text }).id;
  const ids = {
    november: add("2026-11-23", 1, "November"),
    cancelled: add("2026-12-07", 1, "Cancelled one"),
    edge: add("2026-12-07", 5, "Edge"),
    inDepth: add("2026-12-14", 1, "In Depth"),
    exercise: add("2026-12-14", 1, "Exercise"),
    later: add("2026-12-14", 5, "Later"),
    colleague: add("2026-12-15", 2, "Colleague"),
  };
  setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2026-12-07", fromPeriod: 1, toPeriod: 1, off: true, label: "Conference" }, periods);
  createColumn(db, created.id, { kind: "homework", name: "CDI 1", date: "2026-11-30" });
  const hold = (id, date = "2026-12-19") => plan.setEntryHeld(db, course(), periods, id, { held: true }, { username: "amaier", at: at(date) });
  return { db, periods, at, course, ids, hold, plan };
}

test("to check off: the teacher's started lessons of 14 days with an entry not held, latest first, the older counted", async () => {
  const { lessonsToCheck } = await import("../exam/home.js");
  const { db, periods, at, ids, hold, plan, course } = await checkOffCourse();
  const listed = (answer) => answer.lessons.map((lesson) => [lesson.date, lesson.period]);
  // The due brick alone does not count; the cancelled lesson and the colleague's never.
  const saturday = lessonsToCheck(db, { username: "amaier", at: at("2026-12-19"), periods });
  assert.deepEqual(listed(saturday), [["2026-12-14", 5], ["2026-12-14", 1], ["2026-12-07", 5]]);
  assert.equal(saturday.older, 1);
  const [, first] = saturday.lessons;
  assert.deepEqual(Object.keys(first).sort(), ["class", "course", "date", "end", "entries", "monday", "period", "start", "title"]);
  assert.deepEqual([first.monday, first.start, first.end, first.class.name, first.course.subject], ["2026-12-14", "08:00", "08:50", "4bhif", "WMC"]);
  assert.deepEqual(first.entries.map((entry) => [entry.text, entry.held]), [["In Depth", false], ["Exercise", false]]);
  // Right after period 1: period 5 has not started.
  assert.deepEqual(listed(lessonsToCheck(db, { username: "amaier", at: at("2026-12-14", "09:00"), periods })), [["2026-12-14", 1], ["2026-12-07", 5]]);
  // One entry held keeps the lesson; all held drops it.
  hold(ids.inDepth);
  assert.deepEqual(listed(lessonsToCheck(db, { username: "amaier", at: at("2026-12-19"), periods })), [["2026-12-14", 5], ["2026-12-14", 1], ["2026-12-07", 5]]);
  plan.markLessonHeld(db, course(), periods, { date: "2026-12-14", period: 1 }, { username: "amaier", at: at("2026-12-19") });
  assert.deepEqual(listed(lessonsToCheck(db, { username: "amaier", at: at("2026-12-19"), periods })), [["2026-12-14", 5], ["2026-12-07", 5]]);
  // The window's edge: on Sunday 2026-12-20 Monday 2026-12-07 is the first day of the window, a day later it is older.
  assert.deepEqual(listed(lessonsToCheck(db, { username: "amaier", at: at("2026-12-20"), periods })), [["2026-12-14", 5], ["2026-12-07", 5]]);
  const monday = lessonsToCheck(db, { username: "amaier", at: at("2026-12-21", "07:00"), periods });
  assert.deepEqual([listed(monday), monday.older], [[["2026-12-14", 5]], 2]);
  // The colleague sees their own lesson only.
  assert.deepEqual(listed(lessonsToCheck(db, { username: "bhuber", at: at("2026-12-19"), periods })), [["2026-12-15", 2]]);
  // Nothing left: an empty list, not null.
  hold(ids.later);
  hold(ids.edge);
  assert.deepEqual(lessonsToCheck(db, { username: "amaier", at: at("2026-12-19"), periods }), { lessons: [], older: 1 });
  // Without periods, or for a teacher who entered no lesson: no section.
  assert.equal(lessonsToCheck(db, { username: "amaier", at: at("2026-12-19"), periods: [] }), null);
  assert.equal(lessonsToCheck(db, { username: "tdent", at: at("2026-12-19"), periods }), null);
});

test("the lesson log opens at the oldest lesson of 14 days still to check off, the user's own, never in a closed year", async () => {
  const { db, periods, at, course, ids, hold, plan } = await checkOffCourse();
  const openAt = (username, date = "2026-12-19", time = "12:00") => plan.openAtOf(db, course(), periods, username, { at: at(date, time) });
  assert.deepEqual(openAt("amaier"), { date: "2026-12-07", period: 5, monday: "2026-12-07" });
  // Last Monday not checked off: 2026-12-07 held, period 1 of 2026-12-14 held, period 5 not.
  hold(ids.edge);
  hold(ids.inDepth);
  hold(ids.exercise);
  assert.deepEqual(openAt("amaier"), { date: "2026-12-14", period: 5, monday: "2026-12-14" });
  // A colleague's lesson does not decide where amaier's page opens, but bhuber's.
  assert.deepEqual(openAt("bhuber"), { date: "2026-12-15", period: 2, monday: "2026-12-14" });
  // Everything checked off, only November left: the current week.
  hold(ids.later);
  assert.equal(openAt("amaier"), null);
  assert.equal(openAt(null), null);
  assert.equal(plan.openAtOf(db, course(), [], "amaier", { at: at("2026-12-19") }), null);
  // A closed year (closing needs a later current year; the course as a closed year reads it).
  const closed = { ...course(), year: { ...course().year, closed: true } };
  assert.equal(plan.openAtOf(db, closed, periods, "bhuber", { at: at("2026-12-19") }), null);
});
