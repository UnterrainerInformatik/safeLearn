/**
 * The lesson plan (`lesson-plan`, curriculum-and-lesson-plan design D2-D5,
 * D8), unit by unit: the read model's columns, weeks and lessons with time
 * off, tests and homework; entries without a lesson and their return; the
 * students' projection field by field; the next lesson; the arithmetic of
 * moving and shifting against the scenarios of the spec, on the pure
 * functions and on the storage; held entries and "Reached up to ..."
 * (held-entries); migration 051; Undo.
 *
 * No browser, no login, no server: the database and the corpus are fixtures
 * in temporary directories.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

import { createClass, createCourse, createYear, closeYear, ConflictError, setCurrentYear } from "../exam/classes.js";
import { enterLessons } from "./exam-fixtures.js";
import { getCourse } from "../exam/classes.js";
import { resolveTarget, setEvent, setTimeOff } from "../exam/calendar.js";
import { DatabaseSync } from "node:sqlite";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { createColumn } from "../exam/gradebook.js";
import { readableByClassAt } from "../exam/handout.js";
import { parsePeriods, viennaInstant } from "../exam/client/periods.js";
import { pull, push, rotate } from "../exam/plan-moves.js";
import {
  addEntry,
  addWeekNote,
  checkOffDays,
  comingOf,
  continueEntry,
  lessonDatesOf,
  movePlan,
  nextLessonOf,
  planOf,
  removeEntry,
  markLessonHeld,
  setEntryHeld,
  setLessonPlan,
  shiftPlan,
  studentPlan,
  updateEntry,
} from "../exam/plan.js";
import { withPlanChange } from "../exam/undo.js";
import { scanFiles } from "../obsidian.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30,8=14:35-15:25");
const year2026 = { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" };
const pages = {
  queries: "WMC 4/JPA/(04) Queries (PRES).md",
  quarkus: "WMC 4/JPA/(05) Quarkus and Panache (PRES).md",
  rest2: "WMC 4/REST/(05) First REST Service 2 (EXE).md",
  inDepth: "WMC 4/JPA/(02) In Depth (PRES).md",
  websockets: "WMC 4/REST/(05) WebSockets (TECH).md",
};
/** A moment in Vienna time, for the clock-dependent reads. */
const at = (date, time = "12:00") => new Date(viennaInstant(date, time)).toISOString();

let corpus;
let dir;
let db;

beforeEach(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-plan-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-plan-"));
  for (const file of Object.values(pages)) {
    fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
    fs.writeFileSync(path.join(corpus, file), "# Page\n");
  }
  await scanFiles("md/", corpus);
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(corpus, { recursive: true, force: true });
});

const keyOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};

/**
 * 2026/27 with 4BHIF and its course WMC: `amaier` teaches Monday, periods 1
 * and 5, `mhuber` Monday, period 4 as POSE. The Christmas break of the
 * nationwide holidays runs from 2026-12-24 to 2027-01-06.
 */
function school() {
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4BHIF" });
  const created = createCourse(db, klass.id, { subject: "WMC" });
  enterLessons(db, created.id, "amaier", [{ weekday: 1, period: 1 }, { weekday: 1, period: 5 }], periods);
  enterLessons(db, created.id, "mhuber", [{ weekday: 1, period: 4, label: "POSE" }], periods);
  const course = () => getCourse(db, created.id);
  return { year, klass, course };
}

/** The texts or page names of a lesson's entries, `-` for none. */
function contents(course, date, period) {
  const rows = db.prepare("SELECT path, text FROM plan_entry WHERE course_id = ? AND date = ? AND period = ? ORDER BY position").all(course.id, date, period);
  return rows.length === 0 ? "-" : rows.map((row) => (row.path ? path.posix.basename(row.path, ".md") : row.text)).join("+");
}

/** Enters texts into lessons: `{ "2026-11-09|1": "A" }`. */
function fill(course, layout) {
  for (const [lesson, texts] of Object.entries(layout)) {
    const [date, period] = lesson.split("|");
    for (const text of texts.split("+")) addEntry(db, course, periods, { date, period: Number(period), text });
  }
}

const countEntries = () => db.prepare("SELECT COUNT(*) AS n FROM plan_entry").get().n;
/** The id of the entry whose text is `text`. */
const idOf = (text) => db.prepare("SELECT id FROM plan_entry WHERE text = ?").get(text).id;
/** Marks the text entry `text` as held by `amaier` on `date`. */
const hold = (course, text, date) => setEntryHeld(db, course, periods, idOf(text), { held: true }, { username: "amaier", at: at(date) });
/** Whether the entry whose text is `text` is held. */
const isHeld = (text) => db.prepare("SELECT held_by FROM plan_entry WHERE text = ?").get(text).held_by !== null;
const weekOf = (plan, monday) => plan.weeks.find((week) => week.monday === monday);

describe("a course's plan holds entries on its dated lessons", () => {
  test("three entries in one lesson, a colleague's lesson, a date without a lesson", () => {
    const { course } = school();
    addEntry(db, course(), periods, { date: "2026-12-14", period: 5, path: pages.queries });
    addEntry(db, course(), periods, { date: "2026-12-14", period: 5, path: pages.quarkus });
    addEntry(db, course(), periods, { date: "2026-12-14", period: 5, text: "Loading the starter code" });
    assert.equal(contents(course(), "2026-12-14", 5), "(04) Queries (PRES)+(05) Quarkus and Panache (PRES)+Loading the starter code");
    // mhuber's lesson, written by amaier's colleague or anyone of the class: the plan does not ask whose it is.
    addEntry(db, course(), periods, { date: "2026-12-14", period: 4, text: "Teil 2" });
    assert.equal(keyOf(() => addEntry(db, course(), periods, { date: "2026-12-16", period: 2, text: "x" })), "exam.errors.plan.noLesson");
    assert.equal(keyOf(() => addEntry(db, course(), periods, { date: "2026-12-14", period: 1, path: "WMC 4/Gone.md" })), "exam.errors.plan.path");
    assert.equal(keyOf(() => addEntry(db, course(), periods, { date: "2026-12-14", period: 1, text: "x".repeat(201) })), "exam.errors.plan.text");
    assert.equal(keyOf(() => addEntry(db, course(), [], { date: "2026-12-14", period: 1, text: "x" })), "exam.errors.plan.noPeriods");
    assert.equal(countEntries(), 4);
  });

  test("a lesson cancelled later keeps its entries", () => {
    const { course, klass } = school();
    fill(course(), { "2027-03-01|1": "A+B" });
    setTimeOff(db, resolveTarget(db, { classId: klass.id }), { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" }, periods);
    assert.equal(contents(course(), "2027-03-01", 1), "A+B");
    const lesson = weekOf(planOf(db, course(), periods), "2027-03-01").lessons[0];
    assert.deepEqual([lesson.cancelled, lesson.cancelledBy.label, lesson.entries.length], [true, "Ski course", 2]);
  });

  test("a closed year refuses an entry and still shows the plan", () => {
    const { course, year } = school();
    fill(course(), { "2026-12-14|1": "A" });
    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" }).id);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(keyOf(() => addEntry(db, course(), periods, { date: "2026-12-14", period: 1, text: "x" })), "exam.errors.years.closed");
    assert.equal(weekOf(planOf(db, course(), periods), "2026-12-14").lessons[0].entries[0].text, "A");
  });

  test("a week's Info names the events the course sees that touch the week, for the teacher and the student alike (calendar-events)", () => {
    const { year, klass, course } = school();
    setEvent(db, resolveTarget(db, { classId: klass.id }), { from: "2027-06-14", to: "2027-06-16", kind: "matura-oral", on: true });
    setEvent(db, resolveTarget(db, { yearId: year.id }), { from: "2027-06-25", kind: "grade-deadline", on: true });
    const plan = planOf(db, course(), periods);
    assert.deepEqual(weekOf(plan, "2027-06-14").events.map((event) => [event.level, event.kind, event.fromDate, event.toDate]), [["class", "matura-oral", "2027-06-14", "2027-06-16"]]);
    assert.deepEqual(weekOf(plan, "2027-06-21").events.map((event) => [event.level, event.kind, event.fromDate]), [["school", "grade-deadline", "2027-06-25"]]);
    assert.deepEqual(weekOf(plan, "2027-06-07").events, []);
    const seen = studentPlan(plan, { readable: new Set() });
    assert.deepEqual(weekOf(seen, "2027-06-14").events, [{ kind: "matura-oral", label: null, fromDate: "2027-06-14", toDate: "2027-06-16" }]);
  });

  test("notes, changes and removals of entries and of a week's notes", () => {
    const { course } = school();
    const entry = addEntry(db, course(), periods, { date: "2026-12-14", period: 1, path: pages.inDepth });
    assert.equal(updateEntry(db, course(), periods, entry.id, { note: "up to Inheritance" }).note, "up to Inheritance");
    const note = addWeekNote(db, course(), periods, { monday: "2027-02-01", text: "End of grade entry: 5 Feb" });
    assert.deepEqual(weekOf(planOf(db, course(), periods), "2027-02-01").notes, [{ id: note.id, text: "End of grade entry: 5 Feb" }]);
    assert.equal(keyOf(() => addWeekNote(db, course(), periods, { monday: "2027-02-02", text: "x" })), "exam.errors.plan.week");
    fill(course(), { "2026-12-14|1": "B" });
    removeEntry(db, course(), periods, entry.id);
    assert.equal(contents(course(), "2026-12-14", 1), "B");
    assert.deepEqual(db.prepare("SELECT position FROM plan_entry WHERE period = 1").all().map((row) => row.position), [0], "the rest closes up");
  });
});

describe("the plan's page shows the school year as a grid", () => {
  test("the grid of 4BHIF: three columns and every week of the year", () => {
    const { course } = school();
    const plan = planOf(db, course(), periods, { at: at("2026-12-18") });
    assert.deepEqual(plan.columns.map((column) => `${column.title} ${column.weekday}/${column.period} ${column.teachers.map((teacher) => teacher.username).join(",")}`), ["WMC 1/1 amaier", "POSE 1/4 mhuber", "WMC 1/5 amaier"]);
    assert.equal(plan.weeks[0].monday, "2026-09-14");
    assert.equal(plan.weeks.at(-1).monday, "2027-07-05");
    assert.equal(plan.weeks.length, 43);
    assert.deepEqual([weekOf(plan, "2027-02-15").semester, weekOf(plan, "2027-02-22").semester], [1, 2]);
    assert.equal(weekOf(plan, "2026-12-14").number, 51);
    // Opening it on Friday 2026-12-18: the next lesson is the first of Monday 2026-12-21.
    assert.deepEqual(plan.next, { date: "2026-12-21", period: 1 });
  });

  test("two teachers in one lesson: one column naming both", () => {
    const { course } = school();
    enterLessons(db, course().id, "mhuber", [{ weekday: 1, period: 4, label: "POSE" }, { weekday: 1, period: 5 }], periods);
    const column = planOf(db, course(), periods).columns.find((candidate) => candidate.period === 5);
    assert.deepEqual(column.teachers.map((teacher) => teacher.username), ["amaier", "mhuber"]);
    assert.equal(planOf(db, course(), periods).columns.length, 3);
  });

  test("the Christmas break, and one cancelled lesson", () => {
    const { course, year } = school();
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2027-01-11", fromPeriod: 5, toPeriod: 5, off: true, label: "Conference" }, periods);
    const plan = planOf(db, course(), periods);
    for (const monday of ["2026-12-28", "2027-01-04"]) assert.ok(weekOf(plan, monday).lessons.every((lesson) => lesson.cancelled), monday);
    assert.ok(weekOf(plan, "2026-12-21").lessons.every((lesson) => !lesson.cancelled));
    assert.deepEqual(weekOf(plan, "2027-01-11").lessons.map((lesson) => (lesson.cancelled ? lesson.cancelledBy.label : "takes place")), ["takes place", "takes place", "Conference"]);
  });

  test("a test over periods 4 to 6, and one outside any lesson", () => {
    const { course } = school();
    const testId = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at, kind) VALUES (?, 'Quarkus REST Basics', 'x', 'x', 'online') RETURNING id").get(course().id).id);
    const sitting = (from, to, date = "2026-11-30") =>
      db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, created_at) VALUES (?, ?, ?, 600, 'x')").run(testId, at(date, from), at(date, to));
    sitting("10:55", "13:35");
    sitting("15:00", "16:00", "2026-12-02");
    const week = weekOf(planOf(db, course(), periods), "2026-11-30");
    assert.deepEqual(week.lessons.map((lesson) => lesson.sittings.map((item) => item.name).join()), ["", "Quarkus REST Basics", "Quarkus REST Basics"]);
    assert.equal(week.lessons[1].sittings[0].href, `/exam/tests/${testId}`);
    assert.deepEqual(week.sittings.map((item) => item.date), ["2026-12-02"], "in Info when it overlaps no lesson");
  });

  test("homework as a hand-out and a due brick, not in the Info", () => {
    const { course } = school();
    const column = createColumn(db, course().id, { kind: "homework", name: "CDI 1", date: "2026-11-09" });
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2026-10-05')").run(column.id, pages.queries);
    const plan = planOf(db, course(), periods);
    const [handout] = weekOf(plan, "2026-10-05").lessons[0].entries;
    assert.deepEqual(
      [handout.kind, handout.role, handout.taskKind, handout.name, handout.dueDate, handout.href],
      ["task", "handout", "homework", "CDI 1", "2026-11-09", `/exam/courses/${course().id}/gradebook?semester=ws`]
    );
    assert.deepEqual(weekOf(plan, "2026-11-09").lessons[2].entries.map((entry) => `${entry.role} ${entry.name}`), ["due CDI 1"]);
    assert.deepEqual([weekOf(plan, "2026-10-05").tasks, weekOf(plan, "2026-11-09").tasks], [[], []]);
  });

  test("a range of dates answers only its weeks and lessons", () => {
    const { course } = school();
    fill(course(), { "2026-12-21|1": "A", "2027-01-11|1": "B" });
    const plan = planOf(db, course(), periods, { from: "2026-12-21", to: "2026-12-27" });
    assert.deepEqual(plan.weeks.map((week) => week.monday), ["2026-12-21"]);
    assert.equal(plan.weeks[0].lessons[0].entries[0].text, "A");
  });

  test("entries without a lesson after unticking, and back after ticking again", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|4": "A", "2026-12-21|4": "B" });
    enterLessons(db, course().id, "mhuber", [], periods);
    let plan = planOf(db, course(), periods);
    assert.equal(plan.columns.length, 2);
    assert.deepEqual(plan.orphans.map((entry) => `${entry.date}|${entry.period} ${entry.text}`), ["2026-12-14|4 A", "2026-12-21|4 B"]);
    // Dragged into a cell, an orphan is the last entry of that lesson.
    movePlan(db, course(), periods, { kind: "entry", from: { id: plan.orphans[0].id }, to: { date: "2027-01-11", period: 5 } });
    enterLessons(db, course().id, "mhuber", [{ weekday: 1, period: 4 }], periods);
    plan = planOf(db, course(), periods);
    assert.deepEqual(plan.orphans, []);
    assert.equal(contents(course(), "2026-12-21", 4), "B");
    assert.equal(contents(course(), "2027-01-11", 5), "A");
  });

  test("without periods: no grid", () => {
    const { course } = school();
    const plan = planOf(db, course(), []);
    assert.deepEqual([plan.hasPeriods, plan.columns, plan.weeks], [false, [], []]);
  });
});

describe("the students' projection", () => {
  test("field by field: named fields only, links where the student may read, their own make-ups", () => {
    const { course } = school();
    addEntry(db, course(), periods, { date: "2026-12-14", period: 1, path: pages.queries, note: "bis Contexts" });
    addEntry(db, course(), periods, { date: "2026-12-14", period: 1, path: pages.websockets });
    addEntry(db, course(), periods, { date: "2026-12-14", period: 4, text: "Teil 2" });
    fill(course(), { "2026-12-14|5": "X" });
    enterLessons(db, course().id, "mhuber", [], periods);
    const testId = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at, kind) VALUES (?, 'JPA Test', 'x', 'x', 'online') RETURNING id").get(course().id).id);
    const first = Number(db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, created_at) VALUES (?, ?, ?, 600, 'x') RETURNING id").get(testId, at("2026-12-21", "08:00"), at("2026-12-21", "08:50")).id);
    const makeup = Number(db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, makeup, created_at) VALUES (?, ?, ?, 600, 1, 'x') RETURNING id").get(testId, at("2027-01-11", "08:00"), at("2027-01-11", "08:50")).id);
    const other = Number(db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, makeup, created_at) VALUES (?, ?, ?, 600, 1, 'x') RETURNING id").get(testId, at("2027-01-18", "08:00"), at("2027-01-18", "08:50")).id);
    const column = createColumn(db, course().id, { kind: "homework", name: "CDI 1", date: "2026-11-09" });
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2026-10-05')").run(column.id, pages.queries);
    const plan = planOf(db, course(), periods, { at: at("2026-12-18") });
    assert.ok(plan.orphans.length > 0);
    const seen = studentPlan(plan, { readable: new Set([pages.queries]), handoutLinks: new Map([[column.id, `/exam/my/homework/${column.id}/handout`]]), makeups: new Set([makeup]) });
    assert.deepEqual(Object.keys(seen).sort(), ["columns", "course", "hasPeriods", "next", "now", "readOnly", "today", "weeks", "year"]);
    assert.deepEqual(Object.keys(seen.columns[0]).sort(), ["end", "key", "period", "start", "teachers", "title", "weekday"]);
    assert.deepEqual(seen.columns[0].teachers, [{ name: "amaier" }]);
    const lesson = weekOf(seen, "2026-12-14").lessons[0];
    assert.deepEqual(Object.keys(lesson).sort(), ["cancelled", "cancelledBy", "date", "end", "entries", "forecast", "period", "plannedDue", "running", "sittings", "start", "teachers", "title"]);
    assert.deepEqual(lesson.entries, [
      { kind: "page", name: "Queries", materialKind: "PRES", note: "bis Contexts", text: null, dead: false, href: "/md/WMC%204/JPA/(04)%20Queries%20(PRES).md", continued: false, reachedTo: null, continuedFrom: null },
      { kind: "page", name: "WebSockets", materialKind: "TECH", note: null, text: null, dead: false, href: null, continued: false, reachedTo: null, continuedFrom: null },
    ]);
    assert.deepEqual(weekOf(seen, "2026-12-21").lessons[0].sittings, [{ name: "JPA Test", opensAt: at("2026-12-21", "08:00"), closesAt: at("2026-12-21", "08:50") }]);
    assert.equal(weekOf(seen, "2027-01-11").lessons[0].sittings.length, 1, "their own make-up");
    assert.equal(weekOf(seen, "2027-01-18").lessons[0].sittings.length, 0, "not another's");
    // The handout's title "Queries" differs from the name and is served: both bricks carry it (handout-named-bricks D4).
    const brick = { kind: "task", taskId: column.id, taskKind: "homework", name: "CDI 1", dueDate: "2026-11-09", handoutDay: "2026-10-05", handoutTitle: "Queries", note: null, text: null, continued: false, reachedTo: null, continuedFrom: null };
    assert.deepEqual(weekOf(seen, "2026-10-05").lessons[0].entries, [{ ...brick, role: "handout", href: `/exam/my/homework/${column.id}/handout` }]);
    assert.deepEqual(weekOf(seen, "2026-11-09").lessons[1].entries, [{ ...brick, role: "due", href: null }]);
    assert.deepEqual(weekOf(seen, "2026-10-05").tasks, []);
    assert.ok(first && other);
    assert.ok(!JSON.stringify(seen).includes("testId") && !JSON.stringify(seen).includes("username") && !JSON.stringify(seen).includes("Teil 2"));
  });
});

describe("the next lesson", () => {
  test("Monday's lesson on Friday, across the holidays, nothing planned, a colleague without lessons", () => {
    const { course } = school();
    addEntry(db, course(), periods, { date: "2026-12-21", period: 4, path: pages.rest2 });
    const friday = nextLessonOf(db, course(), "mhuber", at("2026-12-18"), periods);
    assert.deepEqual([friday.date, friday.period, friday.title, friday.entries[0].name], ["2026-12-21", 4, "POSE", "First REST Service 2"]);
    const tuesday = nextLessonOf(db, course(), "mhuber", at("2026-12-22"), periods);
    assert.deepEqual([tuesday.date, tuesday.entries], ["2027-01-11", []]);
    assert.equal(nextLessonOf(db, course(), "tdent", at("2026-12-18"), periods), null);
    assert.equal(nextLessonOf(db, course(), "mhuber", at("2027-07-10"), periods), null);
    // On the lesson's day, before its end it is the next one; after it the following week's.
    assert.equal(nextLessonOf(db, course(), "amaier", at("2026-12-21", "08:30"), periods).period, 1);
    assert.equal(nextLessonOf(db, course(), "amaier", at("2026-12-21", "13:00"), periods).date, "2027-01-11");
  });
});

describe("the arithmetic", () => {
  test("rotate, push and pull never lose or double an entry", () => {
    assert.deepEqual(rotate([[1], [2], [3], [4]], 0, 3), [[2], [3], [4], [1]]);
    assert.deepEqual(rotate([[1], [2], [3], [4]], 3, 0), [[4], [1], [2], [3]]);
    assert.deepEqual(push([[1], [2], [3]], 0), [[], [1], [2, 3]]);
    assert.deepEqual(push([[1], [2]], 0), [[], [1, 2]]);
    assert.deepEqual(pull([[], [1], [2]], 0), [[1], [2], []]);
    assert.throws(() => pull([[1], [2]], 0), /pull|Pulling/i);
    assert.throws(() => push([[1]], 0));
    // Push followed by pull is the identity when the last slot was empty.
    const start = [[1], [2, 3], [], [4], []];
    assert.deepEqual(pull(push(start, 1), 1), start);
  });
});

describe("entries, lessons and weeks are moved by dragging", () => {
  test("an entry to another lesson, with its note", () => {
    const { course } = school();
    const entry = addEntry(db, course(), periods, { date: "2026-10-12", period: 4, path: pages.rest2, note: "Teil 1" });
    fill(course(), { "2026-10-19|5": "X" });
    const changed = movePlan(db, course(), periods, { kind: "entry", from: { id: entry.id }, to: { date: "2026-10-19", period: 5, position: 0 } });
    assert.deepEqual(changed, [{ date: "2026-10-12", period: 4 }, { date: "2026-10-19", period: 5 }]);
    assert.equal(contents(course(), "2026-10-19", 5), "(05) First REST Service 2 (EXE)+X");
    assert.equal(contents(course(), "2026-10-12", 4), "-");
    assert.equal(db.prepare("SELECT text FROM plan_entry WHERE id = ?").get(entry.id).text, "Teil 1");
  });

  test("a lesson three lessons later in its column", () => {
    const { course } = school();
    fill(course(), { "2026-11-09|1": "A", "2026-11-16|1": "B", "2026-11-23|1": "C", "2026-11-30|1": "D", "2026-11-09|5": "Z" });
    movePlan(db, course(), periods, { kind: "lesson", from: { date: "2026-11-09", period: 1 }, to: { date: "2026-11-30", period: 1 } });
    assert.deepEqual(["2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"].map((date) => contents(course(), date, 1)), ["B", "C", "D", "A"]);
    assert.equal(contents(course(), "2026-11-09", 5), "Z");
  });

  test("across columns", () => {
    const { course } = school();
    fill(course(), { "2026-11-09|1": "A", "2026-11-09|4": "B", "2026-11-09|5": "C" });
    movePlan(db, course(), periods, { kind: "lesson", from: { date: "2026-11-09", period: 5 }, to: { date: "2026-11-09", period: 1 } });
    assert.deepEqual([1, 4, 5].map((period) => contents(course(), "2026-11-09", period)), ["C", "A", "B"]);
  });

  test("past the holidays, the cancelled lessons unchanged", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|1": "A", "2026-12-21|1": "B", "2027-01-11|1": "C", "2027-01-04|1": "H" });
    movePlan(db, course(), periods, { kind: "lesson", from: { date: "2026-12-14", period: 1 }, to: { date: "2027-01-11", period: 1 } });
    assert.deepEqual(["2026-12-14", "2026-12-21", "2027-01-04", "2027-01-11"].map((date) => contents(course(), date, 1)), ["B", "C", "H", "A"]);
    assert.equal(keyOf(() => movePlan(db, course(), periods, { kind: "lesson", from: { date: "2026-12-14", period: 1 }, to: { date: "2027-01-04", period: 1 } })), "exam.errors.plan.notASlot");
  });

  test("a week, column by column", () => {
    const { course } = school();
    fill(course(), { "2026-11-16|1": "A1", "2026-11-23|1": "B1", "2026-11-30|1": "C1", "2026-11-16|4": "A4", "2026-11-30|4": "C4" });
    movePlan(db, course(), periods, { kind: "week", from: { monday: "2026-11-16" }, to: { monday: "2026-11-30" } });
    assert.deepEqual(["2026-11-16", "2026-11-23", "2026-11-30"].map((date) => `${contents(course(), date, 1)} ${contents(course(), date, 4)}`), ["B1 -", "C1 C4", "A1 A4"]);
  });

  test("a held entry stays, the entries that are not held move around it", () => {
    const { course } = school();
    fill(course(), { "2026-11-09|1": "A", "2026-11-16|1": "T+B", "2026-11-23|1": "C", "2026-11-30|1": "D" });
    hold(course(), "T", "2026-11-16");
    movePlan(db, course(), periods, { kind: "lesson", from: { date: "2026-11-09", period: 1 }, to: { date: "2026-11-30", period: 1 } });
    assert.deepEqual(["2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"].map((date) => contents(course(), date, 1)), ["B", "T+C", "D", "A"]);
    assert.ok(isHeld("T"));
  });

  test("a held entry moved by hand stays held in the past and loses it in the future", () => {
    const { course } = school();
    fill(course(), { "2026-12-07|1": "T", "2026-12-14|1": "P" });
    hold(course(), "T", "2026-12-07");
    updateEntry(db, course(), periods, idOf("T"), { text: "T" });
    movePlan(db, course(), periods, { kind: "entry", from: { id: idOf("T") }, to: { date: "2026-12-14", period: 1, position: 0 } }, { at: at("2026-12-18") });
    assert.deepEqual([contents(course(), "2026-12-14", 1), isHeld("T")], ["T+P", true]);
    movePlan(db, course(), periods, { kind: "entry", from: { id: idOf("T") }, to: { date: "2026-12-21", period: 1 } }, { at: at("2026-12-18") });
    assert.deepEqual([contents(course(), "2026-12-21", 1), isHeld("T")], ["T", false]);
  });

  test("Undo restores every lesson in order; refused after a second change; no move changes the number of entries", () => {
    const { course } = school();
    fill(course(), { "2026-11-16|1": "A+a", "2026-11-23|1": "B", "2026-11-30|1": "C", "2026-11-16|5": "Z" });
    const before = countEntries();
    const snapshot = () => ["2026-11-16", "2026-11-23", "2026-11-30"].map((date) => contents(course(), date, 1)).join(" ");
    const was = snapshot();
    const { restore } = withPlanChange(db, course().id, () => movePlan(db, course(), periods, { kind: "week", from: { monday: "2026-11-16" }, to: { monday: "2026-11-30" } }));
    assert.equal(countEntries(), before);
    assert.notEqual(snapshot(), was);
    restore();
    assert.equal(snapshot(), was);
    const second = withPlanChange(db, course().id, () => shiftPlan(db, course(), periods, { from: { date: "2026-11-16", period: 1 }, direction: "push" }));
    fill(course(), { "2026-12-07|1": "new" });
    assert.throws(() => second.restore(), (error) => error instanceof ConflictError);
    const removal = withPlanChange(db, course().id, () => removeEntry(db, course(), periods, db.prepare("SELECT id FROM plan_entry WHERE text = 'Z'").get().id));
    removal.restore();
    assert.equal(contents(course(), "2026-11-16", 5), "Z");
    const nothing = withPlanChange(db, course().id, () => movePlan(db, course(), periods, { kind: "week", from: { monday: "2026-11-16" }, to: { monday: "2026-11-16" } }));
    assert.equal(nothing.restore, null);
  });
});

describe("everything from a lesson on is shifted by one lesson", () => {
  test("a lesson fell out: push in its column, past the holidays", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|1": "A", "2026-12-21|1": "B", "2027-01-11|1": "C", "2026-12-14|4": "P", "2026-12-14|5": "Q" });
    shiftPlan(db, course(), periods, { from: { date: "2026-12-14", period: 1 }, direction: "push", scope: "column" });
    assert.deepEqual(["2026-12-14", "2026-12-21", "2027-01-11", "2027-01-18"].map((date) => contents(course(), date, 1)), ["-", "A", "B", "C"]);
    assert.deepEqual([contents(course(), "2026-12-14", 4), contents(course(), "2026-12-14", 5)], ["P", "Q"]);
  });

  test("all columns", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|1": "A", "2026-12-14|4": "B", "2026-12-14|5": "C" });
    shiftPlan(db, course(), periods, { from: { date: "2026-12-14", period: 4 }, direction: "push", scope: "all" });
    assert.deepEqual([1, 4, 5].map((period) => contents(course(), "2026-12-14", period)), ["A", "-", "B"]);
    assert.equal(contents(course(), "2026-12-21", 1), "C");
  });

  test("content on a lesson that was cancelled since is pushed on", () => {
    const { course, klass } = school();
    fill(course(), { "2027-03-01|1": "A", "2027-03-08|1": "B", "2027-03-15|1": "C" });
    setTimeOff(db, resolveTarget(db, { classId: klass.id }), { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" }, periods);
    shiftPlan(db, course(), periods, { from: { date: "2027-03-01", period: 1 }, direction: "push" });
    // The Easter holidays of 2027 take the Mondays 2027-03-22 and 2027-03-29.
    assert.deepEqual(["2027-03-01", "2027-03-08", "2027-03-15", "2027-03-22", "2027-04-05"].map((date) => contents(course(), date, 1)), ["-", "A", "B", "-", "C"]);
    assert.equal(keyOf(() => shiftPlan(db, course(), periods, { from: { date: "2027-03-01", period: 1 }, direction: "push" })), "exam.errors.plan.notASlot", "an empty cancelled lesson is no source");
  });

  test("closing a gap; pulling back into a filled lesson is refused", () => {
    const { course } = school();
    fill(course(), { "2026-12-21|1": "A", "2027-01-11|1": "B" });
    shiftPlan(db, course(), periods, { from: { date: "2026-12-14", period: 1 }, direction: "pull" });
    assert.deepEqual(["2026-12-14", "2026-12-21", "2027-01-11"].map((date) => contents(course(), date, 1)), ["A", "B", "-"]);
    assert.equal(keyOf(() => shiftPlan(db, course(), periods, { from: { date: "2026-12-14", period: 1 }, direction: "pull" })), "exam.errors.plan.pullIntoFilled");
  });

  test("the end of the year: the last lesson keeps both", () => {
    const { course } = school();
    fill(course(), { "2027-06-28|1": "X", "2027-07-05|1": "Y" });
    shiftPlan(db, course(), periods, { from: { date: "2027-06-28", period: 1 }, direction: "push" });
    assert.deepEqual([contents(course(), "2027-06-28", 1), contents(course(), "2027-07-05", 1)], ["-", "X+Y"]);
    assert.equal(keyOf(() => shiftPlan(db, course(), periods, { from: { date: "2027-07-05", period: 1 }, direction: "push" })), "exam.errors.plan.noNextLesson");
  });

  test("the class got only halfway: the held entry stays, the rest is pushed on", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|1": "A+B", "2026-12-21|1": "C", "2027-01-11|1": "D" });
    hold(course(), "A", "2026-12-14");
    shiftPlan(db, course(), periods, { from: { date: "2026-12-14", period: 1 }, direction: "push" });
    assert.deepEqual(["2026-12-14", "2026-12-21", "2027-01-11", "2027-01-18"].map((date) => contents(course(), date, 1)), ["A", "B", "C", "D"]);
  });

  test("pulling back behind a held entry; refused while a lesson holds an entry that is not held", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|1": "T", "2026-12-21|1": "A", "2027-01-11|1": "B" });
    hold(course(), "T", "2026-12-14");
    shiftPlan(db, course(), periods, { from: { date: "2026-12-14", period: 1 }, direction: "pull" });
    assert.deepEqual(["2026-12-14", "2026-12-21", "2027-01-11"].map((date) => contents(course(), date, 1)), ["T+A", "B", "-"]);
    assert.equal(keyOf(() => shiftPlan(db, course(), periods, { from: { date: "2026-12-14", period: 1 }, direction: "pull" })), "exam.errors.plan.pullIntoFilled");
  });

  test("a push writes held entries first, then what arrives", () => {
    const { course } = school();
    fill(course(), { "2026-12-07|1": "A", "2026-12-14|1": "P+T" });
    hold(course(), "T", "2026-12-18");
    shiftPlan(db, course(), periods, { from: { date: "2026-12-07", period: 1 }, direction: "push" });
    assert.deepEqual(["2026-12-07", "2026-12-14", "2026-12-21"].map((date) => contents(course(), date, 1)), ["-", "T+A", "P"]);
  });

  test("push then pull from the same lesson is the identity while the last lesson was empty", () => {
    const { course } = school();
    fill(course(), { "2026-11-09|1": "A", "2026-11-16|1": "B", "2026-11-23|4": "C" });
    const all = () => db.prepare("SELECT id, date, period, position FROM plan_entry ORDER BY id").all().map((row) => ({ ...row }));
    const was = all();
    shiftPlan(db, course(), periods, { from: { date: "2026-11-09", period: 1 }, direction: "push", scope: "all" });
    shiftPlan(db, course(), periods, { from: { date: "2026-11-09", period: 1 }, direction: "pull", scope: "all" });
    assert.deepEqual(all(), was);
  });
});

describe("the lesson log counts what is not checked off (planning-quiet-editing D4)", () => {
  test("the page's window is the server's: the plan's answer does not carry it", () => {
    const source = fs.readFileSync(path.join(import.meta.dirname, "..", "exam", "client", "plan.js"), "utf8");
    const days = Number(/const CHECK_OFF_DAYS = (\d+);/.exec(source)?.[1]);
    assert.equal(days, checkOffDays);
  });
});

describe("an entry is marked as held, and an entry reached part-way continues in the next", () => {
  test("marking an entry, taking it back; the future, a cancelled lesson and a task brick refused", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|1": "In Depth+Exercise", "2026-12-21|1": "Next" });
    const entry = hold(course(), "In Depth", "2026-12-14");
    assert.deepEqual([entry.held, isHeld("Exercise")], [true, false]);
    const lesson = weekOf(planOf(db, course(), periods), "2026-12-14").lessons[0];
    assert.deepEqual(lesson.entries.map((item) => item.held), [true, false]);
    assert.equal("held" in lesson, false, "the lesson carries no mark of its own");
    assert.deepEqual({ ...db.prepare("SELECT held_by, held_at FROM plan_entry WHERE text = 'In Depth'").get() }, { held_by: "amaier", held_at: at("2026-12-14") });
    assert.equal(keyOf(() => hold(course(), "Next", "2026-12-18")), "exam.errors.plan.heldFuture");
    const cancelled = addEntry(db, course(), periods, { date: "2026-12-28", period: 1, text: "In the break" });
    assert.equal(keyOf(() => setEntryHeld(db, course(), periods, cancelled.id, { held: true }, { username: "amaier", at: at("2027-01-18") })), "exam.errors.plan.heldCancelled");
    const column = createColumn(db, course().id, { kind: "homework", name: "CDI 1", date: "2026-12-14" });
    planOf(db, course(), periods);
    const brick = db.prepare("SELECT id FROM plan_entry WHERE task_id = ?").get(column.id).id;
    assert.equal(keyOf(() => setEntryHeld(db, course(), periods, brick, { held: true }, { username: "amaier", at: at("2026-12-18") })), "exam.errors.plan.heldTask");
    setEntryHeld(db, course(), periods, idOf("In Depth"), { held: false }, { username: "amaier" });
    assert.equal(isHeld("In Depth"), false);
  });

  test("a whole lesson at once: pages and texts, not the due brick", () => {
    const { course } = school();
    addEntry(db, course(), periods, { date: "2026-12-14", period: 5, path: pages.queries });
    addEntry(db, course(), periods, { date: "2026-12-14", period: 5, path: pages.quarkus });
    fill(course(), { "2026-12-14|5": "Exercise" });
    createColumn(db, course().id, { kind: "homework", name: "CDI 1", date: "2026-12-14" });
    const answer = markLessonHeld(db, course(), periods, { date: "2026-12-14", period: 5 }, { username: "amaier", at: at("2026-12-18") });
    assert.equal(answer.marked.length, 3);
    const entries = weekOf(planOf(db, course(), periods), "2026-12-14").lessons[2].entries;
    assert.deepEqual(entries.map((item) => [item.kind, item.held]), [["page", true], ["page", true], ["text", true], ["task", false]]);
    assert.equal(keyOf(() => markLessonHeld(db, course(), periods, { date: "2026-12-21", period: 5 }, { username: "amaier", at: at("2026-12-18") })), "exam.errors.plan.heldFuture");
    assert.equal(keyOf(() => markLessonHeld(db, course(), periods, { date: "2026-12-14", period: 5, held: false }, { username: "amaier", at: at("2026-12-18") })), "exam.errors.plan.held");
  });

  test("Reached up to Chapter 4: held, up to on the entry, the continuation first with from", () => {
    const { course } = school();
    const entry = addEntry(db, course(), periods, { date: "2026-11-30", period: 1, path: pages.inDepth, note: "bis Inheritance" });
    fill(course(), { "2026-11-30|5": "X" });
    assert.deepEqual(continueEntry(db, course(), periods, entry.id, { text: "  Chapter 4 " }, { username: "amaier", at: at("2026-11-30") }), { date: "2026-11-30", period: 5 });
    const lessons = weekOf(planOf(db, course(), periods), "2026-11-30").lessons;
    assert.deepEqual(lessons[0].entries.map((item) => [item.name, item.held, item.reachedTo, item.continuedFrom]), [["In Depth", true, "Chapter 4", null]]);
    assert.deepEqual(lessons[2].entries.map((item) => [item.name ?? item.text, item.continued, item.note, item.held, item.continuedFrom]), [["In Depth", true, null, false, "Chapter 4"], ["X", false, null, false, null]]);
    assert.equal(keyOf(() => continueEntry(db, course(), periods, entry.id, { text: "x".repeat(101) }, { username: "amaier" })), "exam.errors.plan.reachText");
  });

  test("Reached up to, planned ahead: not held; without a text: neither text", () => {
    const { course } = school();
    fill(course(), { "2027-01-11|1": "Ahead", "2026-12-14|1": "Today" });
    continueEntry(db, course(), periods, idOf("Ahead"), { text: "Step 2" }, { username: "amaier", at: at("2026-12-19") });
    assert.deepEqual({ ...db.prepare("SELECT held_by, reached_to FROM plan_entry WHERE text = 'Ahead' AND continued = 0").get() }, { held_by: null, reached_to: "Step 2" });
    assert.deepEqual({ ...db.prepare("SELECT date, period, continued_from FROM plan_entry WHERE text = 'Ahead' AND continued = 1").get() }, { date: "2027-01-11", period: 5, continued_from: "Step 2" });
    continueEntry(db, course(), periods, idOf("Today"), { text: "  " }, { username: "amaier", at: at("2026-12-14") });
    assert.deepEqual({ ...db.prepare("SELECT held_by IS NOT NULL AS held, reached_to FROM plan_entry WHERE text = 'Today' AND continued = 0").get() }, { held: 1, reached_to: null });
    assert.deepEqual({ ...db.prepare("SELECT continued_from FROM plan_entry WHERE text = 'Today' AND continued = 1").get() }, { continued_from: null });
  });

  test("the continuation stands after the target's held entries and before the others", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|1": "A", "2026-12-14|5": "P+T" });
    hold(course(), "T", "2026-12-14");
    continueEntry(db, course(), periods, idOf("A"), {}, { username: "amaier", at: at("2026-12-14") });
    assert.equal(contents(course(), "2026-12-14", 5), "T+A+P");
  });

  test("Reached up to before the holidays goes to the same teacher's first lesson after them; none at the end of the year", () => {
    const { course } = school();
    const entry = addEntry(db, course(), periods, { date: "2026-12-21", period: 4, text: "Teil 2" });
    assert.deepEqual(continueEntry(db, course(), periods, entry.id, {}, { username: "mhuber", at: at("2026-12-19") }), { date: "2027-01-11", period: 4 });
    const last = addEntry(db, course(), periods, { date: "2027-07-05", period: 5, text: "end" });
    assert.equal(keyOf(() => continueEntry(db, course(), periods, last.id, {}, { username: "amaier" })), "exam.errors.plan.noNextLesson");
  });

  test("Undo takes back the continuation, the up to and the held mark", () => {
    const { course } = school();
    fill(course(), { "2026-12-14|1": "A", "2026-12-14|5": "X" });
    const was = db.prepare("SELECT * FROM plan_entry ORDER BY id").all().map((row) => ({ ...row }));
    const { restore } = withPlanChange(db, course().id, () => continueEntry(db, course(), periods, idOf("A"), { text: "Chapter 4" }, { username: "amaier", at: at("2026-12-14") }));
    assert.ok(isHeld("A"));
    restore();
    assert.deepEqual(db.prepare("SELECT * FROM plan_entry ORDER BY id").all().map((row) => ({ ...row })), was);
  });

  test("up to and from are corrected on the entry; the other keeps its text", () => {
    const { course } = school();
    fill(course(), { "2026-11-30|1": "A" });
    continueEntry(db, course(), periods, idOf("A"), { text: "Chapter 4" }, { username: "amaier", at: at("2026-11-30") });
    const [first, second] = db.prepare("SELECT id FROM plan_entry WHERE text = 'A' ORDER BY continued").all().map((row) => row.id);
    assert.equal(updateEntry(db, course(), periods, first, { reachedTo: "Chapter 5" }).reachedTo, "Chapter 5");
    assert.deepEqual(db.prepare("SELECT text, reached_to, continued_from FROM plan_entry WHERE id IN (?, ?) ORDER BY continued").all(first, second).map((row) => ({ ...row })), [
      { text: "A", reached_to: "Chapter 5", continued_from: null },
      { text: "A", reached_to: null, continued_from: "Chapter 4" },
    ]);
    assert.equal(updateEntry(db, course(), periods, second, { continuedFrom: "" }).continuedFrom, null);
    assert.equal(keyOf(() => updateEntry(db, course(), periods, first, { reachedTo: "x".repeat(101) })), "exam.errors.plan.reachText");
  });

  test("the students see up to and from, never whether an entry is held", () => {
    const { course } = school();
    fill(course(), { "2026-11-30|1": "A" });
    continueEntry(db, course(), periods, idOf("A"), { text: "Chapter 4" }, { username: "amaier", at: at("2026-11-30") });
    const seen = studentPlan(planOf(db, course(), periods, { at: at("2026-12-18") }), { readable: new Set() });
    const lessons = weekOf(seen, "2026-11-30").lessons;
    assert.deepEqual([lessons[0].entries[0].reachedTo, lessons[2].entries[0].continuedFrom], ["Chapter 4", "Chapter 4"]);
    assert.ok(!JSON.stringify(seen).includes('"held"'));
  });
});

describe("migration 051: held lessons become held entries", () => {
  test("a held lesson's pages are held by the same teacher at the same time, its task brick is not; an empty held lesson keeps nothing; a closed year migrates", () => {
    const migrated = path.join(dir, "at-050.sqlite");
    const old = new DatabaseSync(migrated);
    try {
      old.exec("PRAGMA foreign_keys = ON");
      migrate(old, migrated, readMigrations().slice(0, 50));
      const closed = createYear(old, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-03" });
      const open = createYear(old, year2026);
      const course = createCourse(old, createClass(old, open.id, { name: "4bhif" }).id, { subject: "WMC" });
      const before = createCourse(old, createClass(old, closed.id, { name: "3bhif" }).id, { subject: "WMC" });
      const entry = old.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, task_id, task_role, task_anchor) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
      entry.run(course.id, "2026-12-07", 1, 0, pages.queries, null, null, null, null);
      entry.run(course.id, "2026-12-07", 1, 1, null, "Teil 2", null, null, null);
      entry.run(course.id, "2026-12-07", 1, 2, null, null, 99, "handout", "2026-12-07");
      entry.run(course.id, "2026-12-14", 1, 0, null, "not held", null, null, null);
      entry.run(before.id, "2025-12-01", 2, 0, null, "last year", null, null, null);
      const held = old.prepare("INSERT INTO plan_held (course_id, date, period, username, marked_at) VALUES (?, ?, ?, ?, ?)");
      held.run(course.id, "2026-12-07", 1, "amaier", "2026-12-07T10:00:00.000Z");
      held.run(course.id, "2026-12-07", 4, "mhuber", "2026-12-07T11:00:00.000Z");
      held.run(before.id, "2025-12-01", 2, "zorn", "2025-12-01T09:00:00.000Z");
      setCurrentYear(old, open.id);
      closeYear(old, closed.id, "2026-08-01");

      assert.deepEqual(migrate(old, migrated, readMigrations()), { from: 50, to: readMigrations().length });
      const rows = old.prepare("SELECT course_id, date, period, path, text, task_role, held_by, held_at FROM plan_entry ORDER BY course_id, date, period, position").all().map((row) => ({ ...row }));
      assert.deepEqual(
        rows.map((row) => [row.text ?? row.task_role ?? path.posix.basename(row.path), row.held_by, row.held_at]),
        [
          ["(04) Queries (PRES).md", "amaier", "2026-12-07T10:00:00.000Z"],
          ["Teil 2", "amaier", "2026-12-07T10:00:00.000Z"],
          ["handout", null, null],
          ["not held", null, null],
          ["last year", "zorn", "2025-12-01T09:00:00.000Z"],
        ]
      );
      assert.equal(old.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'plan_held'").get().n, 0);
      // The closed year's triggers are back.
      assert.throws(() => old.prepare("UPDATE plan_entry SET held_by = NULL WHERE course_id = ?").run(before.id), /school year closed/);
      assert.throws(() => old.prepare("UPDATE plan_entry SET reached_to = ? WHERE course_id = ?").run("x".repeat(101), course.id), /CHECK/);
    } finally {
      old.close();
    }
  });
});

describe("writing a plan over MCP", () => {
  test("lessons and weeks replaced, others unchanged; held in the past; a cancelled lesson named", () => {
    const { course } = school();
    fill(course(), { "2026-09-21|1": "keep" });
    const answer = setLessonPlan(
      db,
      course(),
      periods,
      {
        lessons: [
          { date: "2026-09-14", period: 1, entries: [{ path: pages.queries, note: "bis Contexts", held: true, reachedTo: "Contexts" }, { text: "Teil 2", continued: true, continuedFrom: "Teil 1" }] },
          { date: "2026-12-28", period: 5, entries: [{ text: "in the break" }] },
        ],
        weeks: [{ monday: "2026-09-14", notes: ["Start"] }],
      },
      { username: "amaier", at: at("2026-12-18") }
    );
    assert.deepEqual(answer.cancelled, [{ date: "2026-12-28", period: 5 }]);
    assert.equal(contents(course(), "2026-09-14", 1), "(04) Queries (PRES)+Teil 2");
    assert.equal(contents(course(), "2026-09-21", 1), "keep");
    const week = weekOf(planOf(db, course(), periods), "2026-09-14");
    assert.deepEqual(
      week.lessons[0].entries.map((item) => [item.held, item.continued, item.reachedTo, item.continuedFrom]),
      [
        [true, false, "Contexts", null],
        [false, true, null, "Teil 1"],
      ]
    );
    assert.deepEqual(week.notes.map((note) => note.text), ["Start"]);
    assert.equal(db.prepare("SELECT held_by FROM plan_entry WHERE path IS NOT NULL").get().held_by, "amaier");
  });

  test("one wrong date: nothing stored, every refused part named", () => {
    const { course } = school();
    assert.throws(
      () =>
        setLessonPlan(
          db,
          course(),
          periods,
          {
            lessons: [
              { date: "2026-09-14", period: 1, entries: [{ text: "A" }] },
              { date: "2026-09-15", period: 1, entries: [] },
              { date: "2026-12-21", period: 1, entries: [{ text: "B", held: true }, { text: "C", reachedTo: "x".repeat(101) }] },
              { date: "2026-12-14", period: 1, entries: [], held: true },
            ],
          },
          { username: "amaier", at: at("2026-12-18") }
        ),
      (error) =>
        error.problems.map((problem) => `${problem.field} ${problem.key}`).join() ===
        "lessons[1] exam.errors.plan.noLesson,lessons[2].entries[0].held exam.errors.plan.heldFuture,lessons[2].entries[1].reachedTo exam.errors.plan.reachText,lessons[3].held exam.errors.plan.lessonHeld"
    );
    assert.equal(countEntries(), 0);
  });
});

describe("the routes", () => {
  const temporary = [];
  afterEach(() => {
    for (const each of temporary.splice(0)) fs.rmSync(each, { recursive: true, force: true });
  });

  /** The module's router on a port of its own, asked as `X-As` with the roles of `X-Role`. */
  async function served(dbPath, renderPage = async () => "<p>Rules of the course</p>", renderHandout = async () => "") {
    const { default: express } = await import("express");
    const { init } = await import("../exam/index.js");
    const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
    process.env.EXAM_DB_PATH = dbPath;
    process.env.SCHOOL_PERIODS = periods.map((p) => `${p.n}=${p.start}-${p.end}`).join(",");
    const started = await init({ startPage: () => "/index.html", renderHandout, renderPage, directory: () => ({ people: null, state: "unavailable" }) });
    assert.equal(started.active, true, started.reason);
    global.fetch = async (url, options) =>
      String(url).startsWith("http://127.0.0.1") ? saved.fetch(url, options) : { ok: true, json: async () => ({ attributes: { config: [JSON.stringify({ vt: 1 })] } }) };
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      const username = req.get("X-As");
      req.user = {
        name: username,
        preferred_username: username,
        accessToken: "access-token",
        accessTokenDecoded: { preferred_username: username, exp: Date.now() / 1000 + 3600 },
        keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
        rolesCalculated: JSON.stringify(Object.fromEntries(req.get("X-Role").split(",").map((role) => [role, true]))),
      };
      req.session = {};
      next();
    });
    app.use("/exam", started.router);
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const base = `http://127.0.0.1:${server.address().port}/exam`;
    const ask = async (method, route, { as = "amaier", role = "teacher", body } = {}) => {
      const response = await fetch(`${base}/api${route}`, { method, headers: { "X-As": as, "X-Role": role, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
      return { status: response.status, token: response.headers.get("Exam-Undo"), body: await response.json() };
    };
    const open = async (route, { as = "amaier", role = "teacher" } = {}) => {
      const response = await fetch(`${base}${route}`, { headers: { "X-As": as, "X-Role": role } });
      return { status: response.status, url: response.url, html: await response.text() };
    };
    const close = () => {
      server.close();
      global.fetch = saved.fetch;
      for (const [name, value] of [["EXAM_DB_PATH", saved.path], ["SCHOOL_PERIODS", saved.periods]]) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    };
    return { ask, open, close };
  }

  /** `school()` on a database file of its own, amaier entered in 4BHIF, `schueler1` on its roster. */
  function servedSchool() {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-plan-routes-"));
    temporary.push(folder);
    const dbPath = path.join(folder, "exam.sqlite");
    db.close();
    db = openDatabase(dbPath).db;
    const s = school();
    db.prepare("INSERT INTO class_teacher (class_id, username) VALUES (?, 'amaier')").run(s.klass.id);
    db.prepare("INSERT INTO student (username) VALUES ('schueler1'), ('schueler2')").run();
    db.prepare("INSERT INTO roster_entry (class_id, username, joined_at) VALUES (?, 'schueler1', 'x')").run(s.klass.id);
    return { ...s, dbPath };
  }

  test("curricula for every teacher, a plan for who sees the class, a student only their own", async () => {
    const s = servedSchool();
    const { ask, open, close } = await served(s.dbPath);
    try {
      const course = s.course().id;
      // Curricula: every teacher reads them and fills their blocks, no student; the frame - a curriculum and its blocks - is an admin's (class-curriculum).
      const boss = { as: "boss", role: "teacher,admin" };
      assert.equal((await ask("POST", "/curricula", { as: "tdent", body: { name: "WMC 4" } })).status, 403);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM curriculum WHERE name = 'WMC 4'").get().n, 0, "a refused write stores nothing");
      const created = await ask("POST", "/curricula", { ...boss, body: { name: "WMC 4" } });
      assert.equal(created.status, 200);
      assert.equal(created.body.frame, true);
      const readByTeacher = await ask("GET", `/curricula/${created.body.id}`);
      assert.deepEqual([readByTeacher.status, readByTeacher.body.frame], [200, false]);
      assert.equal((await ask("GET", "/curricula", { as: "schueler1", role: "student" })).status, 403);
      assert.equal((await ask("POST", `/curricula/${created.body.id}/blocks`, { body: { grade: 4, semester: 1, title: "JPA" } })).status, 403);
      const block = await ask("POST", `/curricula/${created.body.id}/blocks`, { ...boss, body: { grade: 4, semester: 1, title: "JPA" } });
      const item = await ask("POST", `/curriculum-blocks/${block.body.blocks[0].id}/items`, { body: { items: [{ kind: "page", path: pages.queries }] } });
      assert.equal(item.status, 200, "a teacher fills a block");
      const removal = await ask("DELETE", `/curriculum-items/${item.body.blocks[0].items[0].id}`, { as: "tdent" });
      assert.ok(removal.token, "a removal offers Undo");
      assert.equal((await ask("POST", `/undo/${removal.token}`, { as: "tdent" })).status, 200);
      assert.equal((await ask("GET", `/curricula/${created.body.id}`)).body.blocks[0].items.length, 1);
      const files = await ask("GET", "/corpus-files");
      assert.ok(files.body.files.length > 0 && files.body.files.every((file) => !("classReadable" in file)));
      // The plan: the class's teacher reads and writes, a teacher outside it does neither.
      assert.equal((await ask("GET", `/courses/${course}/plan`)).status, 200);
      assert.equal((await ask("GET", `/courses/${course}/plan`, { as: "tdent" })).status, 404);
      assert.equal((await ask("POST", `/courses/${course}/plan/entries`, { as: "tdent", body: { date: "2026-12-14", period: 1, text: "x" } })).status, 404);
      const entry = await ask("POST", `/courses/${course}/plan/entries`, { body: { date: "2026-12-14", period: 1, text: "Intro" } });
      assert.equal(entry.status, 200);
      assert.equal((await ask("POST", `/courses/${course}/plan/entries`, { body: { date: "2026-12-15", period: 1, text: "x" } })).status, 400, "no lesson on that date");
      const shift = await ask("PUT", `/courses/${course}/plan/shift`, { body: { from: { date: "2026-12-14", period: 1 }, direction: "push" } });
      assert.equal(shift.status, 200);
      assert.ok(shift.token, "a shift offers Undo");
      assert.equal((await ask("POST", `/undo/${shift.token}`)).status, 200);
      assert.equal(contents(s.course(), "2026-12-14", 1), "Intro");
      // Held, one entry or the whole lesson, offers Undo (planning-quiet-editing D3): who held it and when go back too.
      const heldOne = await ask("PUT", `/courses/${course}/plan/entries/${idOf("Intro")}/held`, { body: { held: true } });
      assert.equal(heldOne.status, 200);
      assert.ok(heldOne.token, "holding an entry offers Undo");
      assert.equal(isHeld("Intro"), true);
      assert.equal((await ask("POST", `/undo/${heldOne.token}`)).status, 200);
      assert.deepEqual({ ...db.prepare("SELECT held_by, held_at FROM plan_entry WHERE text = 'Intro'").get() }, { held_by: null, held_at: null });
      const heldAll = await ask("PUT", `/courses/${course}/plan/held`, { body: { date: "2026-12-14", period: 1, held: true } });
      assert.equal(heldAll.status, 200);
      assert.ok(heldAll.token, "marking a lesson as held offers Undo");
      assert.equal(isHeld("Intro"), true);
      assert.equal((await ask("POST", `/undo/${heldAll.token}`)).status, 200);
      assert.equal(isHeld("Intro"), false);
      assert.equal((await ask("GET", `/courses/${course}`)).body.nextLesson !== undefined, true);
      // The student's: their own course, nothing of a teacher's view.
      const mine = await ask("GET", `/my/courses/${course}/plan`, { as: "schueler1", role: "student" });
      assert.equal(mine.status, 200);
      assert.equal(mine.body.readOnly, true);
      assert.equal((await ask("GET", `/my/courses/${course}/plan`, { as: "schueler2", role: "student" })).status, 404);
      assert.equal((await ask("GET", `/courses/${course}/plan`, { as: "schueler1", role: "student" })).status, 403);
      // The pages.
      assert.equal((await open("/curricula")).status, 200);
      assert.equal((await open(`/courses/${course}/plan`)).status, 200);
      assert.equal((await open(`/courses/${course}/plan`, { as: "tdent" })).status, 404);
      const page = await open(`/my/courses/${course}/plan`, { as: "schueler1", role: "student" });
      assert.equal(page.status, 200);
      assert.ok(!page.html.includes("Rules of the course"), "no info page chosen, none rendered");
      const myPage = await open("/my", { as: "schueler1", role: "student" });
      assert.match(myPage.html, new RegExp(`/exam/my/courses/${course}/plan`));
    } finally {
      close();
    }
  });

  test("the forecast: every teacher, no student; taking over and going back for who sees the class, with Undo; a closed year", async () => {
    const s = servedSchool();
    const { ask, open, close } = await served(s.dbPath);
    try {
      const course = s.course().id;
      // The curriculum is made by an admin (class-curriculum); its lesson plans are every teacher's.
      const curriculum = (await ask("POST", "/curricula", { as: "boss", role: "teacher,admin", body: { name: "WMC 4" } })).body.id;
      // The forecasts' API and page: every teacher, no student.
      const created = await ask("POST", `/curricula/${curriculum}/forecasts`, { as: "tdent", body: { name: "WMC 4", grade: 4 } });
      assert.equal(created.status, 200, JSON.stringify(created.body));
      const forecast = created.body.id;
      assert.equal((await ask("POST", `/curricula/${curriculum}/forecasts`, { body: { name: "wmc 4", grade: 4 } })).status, 409, "a name used twice");
      const first = await ask("POST", `/forecasts/${forecast}/lessons`, { as: "tdent", body: { semester: 1 } });
      assert.equal(first.status, 200, JSON.stringify(first.body));
      const second = await ask("POST", `/forecasts/${forecast}/lessons`, { body: { semester: 1 } });
      for (const [lesson, text] of [[first.body.lessonId, "D"], [second.body.lessonId, "E"]]) {
        assert.equal((await ask("POST", `/forecast-lessons/${lesson}/entries`, { body: { text } })).status, 200);
      }
      assert.equal((await ask("PUT", `/forecasts/${forecast}`, { body: { perWeek: 2 } })).body.perWeek, 2);
      const moved = await ask("PUT", `/forecasts/${forecast}/move`, { as: "tdent", body: { kind: "lesson", from: { lessonId: second.body.lessonId }, to: { lessonId: first.body.lessonId } } });
      assert.ok(moved.token, "a drag offers Undo");
      assert.equal((await ask("POST", `/undo/${moved.token}`, { as: "tdent" })).status, 200);
      const pushed = await ask("PUT", `/forecasts/${forecast}/shift`, { body: { from: { lessonId: first.body.lessonId }, direction: "push" } });
      assert.ok(pushed.token, "a push offers Undo");
      assert.equal((await ask("POST", `/undo/${pushed.token}`)).status, 200);
      const read = await ask("GET", `/forecasts/${forecast}`);
      assert.deepEqual([read.body.name, read.body.curriculum.id, read.body.semesters[0].lessons.map((lesson) => lesson.entries[0].text)], ["WMC 4", curriculum, ["D", "E"]]);
      for (const [method, route] of [["GET", `/forecasts/${forecast}`], ["POST", `/forecasts/${forecast}/lessons`], ["POST", `/curricula/${curriculum}/forecasts`], ["DELETE", `/forecasts/${forecast}`], ["DELETE", `/forecast-entries/${read.body.semesters[0].lessons[0].entries[0].id}`]]) {
        assert.equal((await ask(method, route, { as: "schueler1", role: "student", body: method === "GET" ? undefined : { semester: 1, name: "x" } })).status, 403, `${method} ${route}`);
      }
      assert.equal((await open(`/forecasts/${forecast}`)).status, 200);
      assert.notEqual((await open(`/forecasts/${forecast}`, { as: "schueler1", role: "student" })).status, 200);
      // The old page leads to the only forecast, keeping the query.
      const old = await open(`/curricula/${curriculum}/forecast?course=${course}`);
      assert.deepEqual([old.status, new URL(old.url).pathname + new URL(old.url).search], [200, `/exam/forecasts/${forecast}?course=${course}`]);
      // The choice on the course's route; the course then shows it.
      assert.deepEqual((await ask("PUT", `/courses/${course}`, { body: { curriculumId: curriculum, forecastId: forecast } })).body.forecast, { id: forecast, name: "WMC 4", grade: 4 });
      assert.deepEqual((await ask("GET", `/courses/${course}`)).body.curriculum.forecasts, [{ id: forecast, name: "WMC 4", grade: 4 }]);
      // The curriculum's reading: amaier's only own course chose it.
      const listed = (await ask("GET", `/curricula/${curriculum}`)).body.forecasts;
      assert.deepEqual(listed.map((each) => [each.name, each.courses.map((one) => one.id), each.own]), [["WMC 4", [course], course]]);
      assert.equal((await ask("GET", `/curricula/${curriculum}`, { as: "tdent" })).body.forecasts[0].own, null);
      // Copy and choose for the course: not for a teacher outside the class, then for amaier in one step.
      assert.equal((await ask("POST", `/curricula/${curriculum}/forecasts`, { as: "tdent", body: { name: "WMC 4 – Maier", from: forecast, course } })).status, 404);
      assert.equal((await ask("GET", `/forecasts/${forecast}`)).status, 200);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM forecast").get().n, 1, "the refused copy stored nothing");
      const copied = await ask("POST", `/curricula/${curriculum}/forecasts`, { body: { name: "WMC 4 – Maier", from: forecast, course } });
      assert.deepEqual([copied.status, copied.body.chosenFor, (await ask("GET", `/courses/${course}`)).body.forecast?.name], [200, course, "WMC 4 – Maier"]);
      // Two forecasts: the old page leads to the curriculum.
      assert.equal(new URL((await open(`/curricula/${curriculum}/forecast`)).url).pathname, `/exam/curricula/${curriculum}`);
      // Rename keeps the choice, delete clears it.
      assert.equal((await ask("PUT", `/forecasts/${copied.body.id}`, { body: { name: "WMC 4 – Docker first" } })).body.name, "WMC 4 – Docker first");
      assert.equal((await ask("GET", `/courses/${course}`)).body.forecast.name, "WMC 4 – Docker first");
      const deleted = await ask("DELETE", `/forecasts/${copied.body.id}`);
      assert.deepEqual([deleted.status, deleted.body.courses.map((each) => each.id), (await ask("GET", `/courses/${course}`)).body.forecast], [200, [course], null]);
      assert.equal((await ask("PUT", `/courses/${course}`, { body: { forecastId: forecast } })).status, 200);
      // Taking over and going back: the class's teacher, not a teacher outside it. The lesson is the last that shows the forecast today.
      const shown = (await ask("GET", `/courses/${course}/plan`)).body.weeks.flatMap((week) => week.lessons).filter((each) => each?.forecast?.length);
      assert.equal(shown.length, 2);
      const lesson = { date: shown[1].date, period: shown[1].period };
      assert.equal((await ask("POST", `/courses/${course}/plan/take-over`, { as: "tdent", body: lesson })).status, 404);
      const taken = await ask("POST", `/courses/${course}/plan/take-over`, { body: { ...lesson, upTo: true } });
      assert.equal(taken.status, 200, JSON.stringify(taken.body));
      assert.ok(taken.token, "taking over offers Undo");
      assert.equal(contents(s.course(), "2026-12-14", 1), "-", "the past shows no forecast and takes none");
      const counted = await ask("POST", `/courses/${course}/plan/back-to-forecast?count=1`, { body: { date: "2026-09-14", period: 1 } });
      assert.deepEqual([counted.status, counted.body.count, counted.token], [200, 2, null]);
      assert.equal((await ask("POST", `/courses/${course}/plan/back-to-forecast`, { as: "tdent", body: { date: "2026-09-14", period: 1 } })).status, 404);
      const back = await ask("POST", `/courses/${course}/plan/back-to-forecast`, { body: { date: "2026-09-14", period: 1 } });
      assert.deepEqual([back.status, back.body.count], [200, 2]);
      assert.ok(back.token, "going back offers Undo");
      assert.equal((await ask("POST", `/undo/${back.token}`)).status, 200);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM plan_entry WHERE forecast_entry_id IS NOT NULL").get().n, 2);
      // The admin reads the forecast; the student's plan carries the ghosts and no deviation.
      assert.equal((await ask("GET", `/forecasts/${forecast}`, { as: "boss", role: "teacher,admin" })).status, 200);
      const mine = await ask("GET", `/my/courses/${course}/plan`, { as: "schueler1", role: "student" });
      assert.equal("deviation" in mine.body, false);
      // A closed year: the switch and the plan's writes are refused.
      setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" }).id);
      closeYear(db, s.year.id, "2027-08-01");
      assert.equal((await ask("PUT", `/courses/${course}`, { body: { forecastId: null } })).status, 409);
      assert.equal((await ask("POST", `/courses/${course}/plan/take-over`, { body: lesson })).status, 409);
    } finally {
      close();
    }
  });

  test("an admin reads every plan; a closed year is read-only for teachers and gone for students", async () => {
    const s = servedSchool();
    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" }).id);
    closeYear(db, s.year.id, "2027-08-01");
    const { ask, close } = await served(s.dbPath);
    try {
      const course = s.course().id;
      const read = await ask("GET", `/courses/${course}/plan`, { as: "boss", role: "teacher,admin" });
      assert.deepEqual([read.status, read.body.canWrite], [200, false]);
      assert.equal((await ask("POST", `/courses/${course}/plan/entries`, { body: { date: "2026-12-14", period: 1, text: "x" } })).status, 409);
      assert.equal((await ask("GET", `/my/courses/${course}/plan`, { as: "schueler1", role: "student" })).status, 404);
    } finally {
      close();
    }
  });

  test("the info page below the student's plan: rendered when the page admits them, left out when not", async () => {
    const s = servedSchool();
    db.prepare("UPDATE course SET info_page = ? WHERE id = ?").run(pages.queries, s.course().id);
    let admits = true;
    const { open, close } = await served(s.dbPath, async (corpusPath) => (admits ? `<p>Rules of ${corpusPath}</p>` : null));
    try {
      assert.match((await open(`/my/courses/${s.course().id}/plan`, { as: "schueler1", role: "student" })).html, /Rules of WMC 4/);
      admits = false;
      assert.doesNotMatch((await open(`/my/courses/${s.course().id}/plan`, { as: "schueler1", role: "student" })).html, /Rules of/);
    } finally {
      close();
    }
  });

  test("the teachers' preview of the students' plan: the class's teachers only, rendered for the class, the info page with the views fixed", async () => {
    const s = servedSchool();
    const course = s.course().id;
    db.prepare("UPDATE course SET info_page = ? WHERE id = ?").run(pages.queries, course);
    const views = [];
    const { ask, open, close } = await served(s.dbPath, async () => "<p>Rendered for the session</p>", async (corpusPath, req, options) => {
      views.push(options);
      return `<p>Fixed views of ${corpusPath}</p>`;
    });
    try {
      assert.equal((await ask("POST", `/courses/${course}/plan/entries`, { body: { date: "2026-12-14", period: 1, text: "Intro" } })).status, 200);
      const preview = await ask("GET", `/courses/${course}/plan/student-view`);
      assert.equal(preview.status, 200);
      assert.equal(preview.body.readOnly, true);
      assert.equal("canWrite" in preview.body, false, "the students' shape, not the teacher's");
      assert.deepEqual(Object.keys(preview.body).sort(), Object.keys((await ask("GET", `/my/courses/${course}/plan`, { as: "schueler1", role: "student" })).body).sort());
      assert.equal((await ask("GET", `/courses/${course}/plan/student-view`, { as: "tdent" })).status, 404);
      assert.equal((await ask("GET", `/courses/${course}/plan/student-view`, { as: "schueler1", role: "student" })).status, 403);
      const page = await open(`/courses/${course}/plan/student-view`);
      assert.equal(page.status, 200);
      assert.match(page.html, /data-sl-preview="1"/);
      assert.match(page.html, /sl-exam-plan-preview-note/);
      assert.doesNotMatch(page.html, /Rendered for the session/, "never rendered with the teacher's own permissions");
      if (readableByClassAt(pages.queries, s.course().className)) {
        assert.match(page.html, /Fixed views of WMC 4/);
        assert.deepEqual(views.at(-1), { variantPrivate: false, optional: false });
      } else {
        assert.doesNotMatch(page.html, /Fixed views of/);
      }
      assert.equal((await open(`/courses/${course}/plan/student-view`, { as: "tdent" })).status, 404);
    } finally {
      close();
    }
  });
});

describe("what the coming lessons hold, for the coverage forecast (coverage-forecast)", () => {
  const sorted = (items) => [...items.paths].sort();

  test("entries of today and later are planned; a cancelled and a gone lesson leave them without room; a past one is over until it is held", () => {
    const { course, year } = school();
    const enter = (date, period, path) => addEntry(db, course(), periods, { date, period, path });
    const past = enter("2026-09-14", 1, pages.queries);
    enter("2026-09-21", 1, pages.quarkus);
    enter("2026-09-28", 1, pages.rest2);
    enter("2027-03-01", 5, pages.inDepth);
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2026-09-28", off: true, label: "Conference" }, periods);
    const coming = () => comingOf(db, course(), periods, { at: at("2026-09-21", "18:00") });
    let found = coming();
    assert.deepEqual([sorted(found.planned), sorted(found.noRoom[1]), sorted(found.noRoom[2]), sorted(found.over)], [[pages.inDepth, pages.quarkus].sort(), [pages.rest2], [], [pages.queries]]);
    const dates = lessonDatesOf(db, course(), periods).semesters.flatMap((semester) => semester.lessons);
    assert.equal(found.lessonsLeft, dates.filter((lesson) => lesson.date >= "2026-09-21").length, "today's lessons included");
    setEntryHeld(db, course(), periods, past.id, { held: true }, { username: "amaier", at: at("2026-09-14", "18:00") });
    // The lesson of period 5 is unticked: its entry of March has no lesson any more.
    db.prepare("DELETE FROM course_lesson WHERE period = 5").run();
    found = coming();
    assert.deepEqual([sorted(found.planned), sorted(found.noRoom[2]), sorted(found.over)], [[pages.quarkus], [pages.inDepth], []]);
  });

  test("the handout of a homework on a coming lesson is planned; without periods nothing is answered; nothing is written", () => {
    const { course } = school();
    const id = createColumn(db, course().id, { kind: "homework", name: "First REST", date: "2026-10-12" }).id;
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, ?)").run(id, pages.rest2, "2026-10-05");
    planOf(db, course(), periods, { at: at("2026-09-21") });
    const changes = () => db.prepare("SELECT total_changes() AS n").get().n;
    const before = changes();
    assert.deepEqual(sorted(comingOf(db, course(), periods, { at: at("2026-09-21") }).planned), [pages.rest2]);
    const none = comingOf(db, course(), [], { at: at("2026-09-21") });
    assert.deepEqual([none.lessonsLeft, none.planned.paths.size, none.noRoom[1].paths.size], [null, 0, 0]);
    assert.equal(changes(), before);
  });
});

describe("the clock and a course's dates (planning-bricks)", () => {
  test("the plan carries the school's clock, for the teacher and the student", () => {
    const { course } = school();
    const plan = planOf(db, course(), periods, { at: at("2026-12-19", "15:07") });
    assert.deepEqual(plan.now, { date: "2026-12-19", time: "15:07" });
    assert.deepEqual(studentPlan(plan, new Set()).now, plan.now);
    assert.deepEqual(planOf(db, course(), [], { at: at("2026-12-19", "15:07") }).now, plan.now, "also without periods");
  });

  test("a course's lessons that take place, per semester and in order, cancelled ones left out", () => {
    const { course, year } = school();
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2026-09-21", fromPeriod: 4, toPeriod: 4, off: true, label: "Conference" }, periods);
    const dates = lessonDatesOf(db, course(), periods, { at: at("2026-12-19", "15:00") });
    assert.deepEqual(dates.now, { date: "2026-12-19", time: "15:00" });
    assert.equal(dates.curriculumId, null);
    assert.equal(dates.year.closed, false);
    const first = dates.semesters[0].lessons;
    assert.deepEqual(first.slice(0, 6).map((lesson) => `${lesson.date}|${lesson.period}`), ["2026-09-14|1", "2026-09-14|4", "2026-09-14|5", "2026-09-21|1", "2026-09-21|5", "2026-09-28|1"]);
    assert.deepEqual([first[0].weekday, first[0].start, first[0].end], [1, "08:00", "08:50"]);
    // The grid's columns and the weeks' numbers, for the lesson plan's rows (planning-page-insights D5).
    assert.deepEqual(dates.columns, [{ weekday: 1, period: 1 }, { weekday: 1, period: 4 }, { weekday: 1, period: 5 }]);
    assert.deepEqual([first[0].week, first[3].week, first.find((lesson) => lesson.date === "2027-01-11").week], [38, 39, 2]);
    assert.equal(dates.year.endsOn, year.endsOn);
    assert.ok(first.every((lesson) => lesson.date < year2026.summerStartsOn));
    assert.ok(dates.semesters[1].lessons.every((lesson) => lesson.date >= year2026.summerStartsOn));
    assert.ok(!first.some((lesson) => lesson.date >= "2026-12-24" && lesson.date <= "2027-01-06"), "the Christmas break is left out");
    assert.deepEqual(dates.semesters.map((semester) => semester.semester), [1, 2]);
  });

  test("the time off between a course's lessons: its place, days and name, a break around a public holiday once, periods named", () => {
    const { course, year } = school();
    const target = resolveTarget(db, { yearId: year.id });
    db.prepare("DELETE FROM time_off").run();
    setTimeOff(db, target, { from: "2026-09-21", fromPeriod: 4, toPeriod: 5, off: true, label: "Conference" }, periods);
    setTimeOff(db, target, { from: "2026-10-05", to: "2026-10-20", off: true, label: "Break" }, periods);
    setTimeOff(db, target, { from: "2026-10-12", off: true, label: "Holiday" }, periods);
    setTimeOff(db, target, { from: "2026-10-28", off: true, label: "No lesson that day" }, periods);
    const [first, second] = lessonDatesOf(db, course(), periods).semesters;
    assert.deepEqual(first.off.map(({ after, label, from, to, periods: some }) => ({ after, label, from, to, some })), [
      { after: 4, label: "Conference", from: "2026-09-21", to: "2026-09-21", some: [4, 5] },
      { after: 7, label: "Break", from: "2026-10-05", to: "2026-10-20", some: null },
    ]);
    assert.equal(first.lessons[7].date, "2026-10-26");
    assert.deepEqual(second.off, []);
  });

  test("a course without lessons and a school without periods answer empty semesters", () => {
    const { klass, course: taught } = school();
    const course = getCourse(db, createCourse(db, klass.id, { subject: "POS" }).id);
    assert.deepEqual(lessonDatesOf(db, course, periods).semesters, [{ semester: 1, lessons: [], off: [] }, { semester: 2, lessons: [], off: [] }]);
    assert.deepEqual(lessonDatesOf(db, taught(), []).semesters, [{ semester: 1, lessons: [], off: [] }, { semester: 2, lessons: [], off: [] }]);
  });
});
