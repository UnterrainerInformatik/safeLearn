/**
 * The forecast of a curriculum (`lesson-forecast`, lesson-forecast design
 * D1-D6), unit by unit: the record and its moves, written as a whole, Undo;
 * laid onto a course's plan - covered per page, reached, the open lessons, the
 * semester's end, the deviation - and following every change of the plan;
 * taking over and going back; the warning about an unprepared lesson.
 *
 * No browser, no login, no server: the database and the corpus are fixtures
 * in temporary directories. "Today" is Friday 2026-12-18 unless said.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

import { closeYear, ConflictError, copyCourse, createClass, createCourse, createYear, getCourse, setCourseLessons, setCurrentYear, updateCourse } from "../exam/classes.js";
import { createCurriculum, deleteCurriculum, addBlock, addItems, getCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import {
  addForecastEntry,
  addForecastLesson,
  coveredEntries,
  getForecast,
  layForecast,
  moveForecast,
  removeForecastEntry,
  removeForecastLesson,
  setForecast,
  setForecastPerWeek,
  shiftForecast,
  updateForecastEntry,
} from "../exam/forecast.js";
import { parsePeriods, viennaInstant } from "../exam/client/periods.js";
import { addEntry, backToForecast, movePlan, nextLessonOf, planOf, shiftPlan, studentPlan, takeOver, unprepared, updateEntry } from "../exam/plan.js";
import { withForecastChange, withPlanChange } from "../exam/undo.js";
import { scanFiles } from "../obsidian.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30,8=14:35-15:25");
const year2026 = { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" };
const pages = {
  queries: "WMC 4/JPA/(04) Queries (PRES).md",
  quarkus: "WMC 4/JPA/(05) Quarkus and Panache (PRES).md",
  rest: "WMC 4/REST/(03) First REST Service 1 (EXE).md",
  kubernetes: "WMC 4/Cloud/(01) Kubernetes (PRES).md",
  compose: "WMC 4/Cloud/(02) Docker Compose (TECH).md",
};
const at = (date, time = "12:00") => new Date(viennaInstant(date, time)).toISOString();
const friday = at("2026-12-18");

let corpus;
let dir;
let db;

beforeEach(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-forecast-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-forecast-"));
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

/** A forecast semester from a compact list: a string is a text, `{ path }` a page, `null` a lesson kept free. */
const lessonsOf = (list) => list.map((item) => ({ entries: item === null ? [] : [typeof item === "string" ? { text: item } : item] }));

/** What each lesson of a forecast semester holds, joined: texts, page names, `-` for none. */
const row = (forecast, semester = 1) =>
  forecast.semesters[semester - 1].lessons.map((lesson) => lesson.entries.map((entry) => entry.text ?? entry.name).join("+") || "-").join(" ");

/**
 * 2026/27 with 4BHIF and its course WMC, which uses the curriculum `WMC 4`:
 * `amaier` teaches Monday, periods 1 and 5, `mhuber` Monday, period 4. The
 * Christmas break runs from 2026-12-24 to 2027-01-06.
 */
function school({ forecast = true } = {}) {
  const year = createYear(db, year2026);
  setCurrentYear(db, year.id);
  const klass = createClass(db, year.id, { name: "4BHIF" });
  const curriculum = createCurriculum(db, { name: "WMC 4" });
  const created = createCourse(db, klass.id, { subject: "WMC" });
  setCourseLessons(db, created.id, "amaier", [{ weekday: 1, period: 1 }, { weekday: 1, period: 5 }], periods);
  setCourseLessons(db, created.id, "mhuber", [{ weekday: 1, period: 4 }], periods);
  updateCourse(db, created.id, { curriculumId: curriculum.id, forecast });
  const course = () => getCourse(db, created.id);
  return { year, klass, curriculum, course };
}

/** The lessons of a plan by `date|period`. */
const lessonsOfPlan = (plan) => new Map(plan.weeks.flatMap((week) => week.lessons.filter(Boolean)).map((lesson) => [`${lesson.date}|${lesson.period}`, lesson]));
/** What a plan's lesson shows as forecast, joined, `-` for nothing. */
const ghosts = (plan, key) => (lessonsOfPlan(plan).get(key)?.forecast ?? []).map((entry) => entry.text ?? entry.name).join("+") || "-";
const reals = (plan, key) => (lessonsOfPlan(plan).get(key)?.entries ?? []).map((entry) => entry.text ?? entry.name).join("+") || "-";
const plan = (course, when = friday) => planOf(db, course(), periods, { at: when });

/** Lessons 1 to 35 as texts, lesson 36 the page Queries, then `rest` from lesson 37 on. */
const reachedAt36 = (rest) => lessonsOf([...Array.from({ length: 35 }, (_, index) => `L${index + 1}`), { path: pages.queries }, ...rest]);

/** A sitting of a test of the course, from `from` to `to` on `date`, Vienna time. */
function sitting(course, date, from, to) {
  const testId = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at, kind) VALUES (?, 'Test 1', 'x', 'x', 'online') RETURNING id").get(course().id).id);
  db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, created_at) VALUES (?, ?, ?, 600, 'x')").run(testId, at(date, from), at(date, to));
}

describe("a curriculum carries a forecast as a row of lessons per semester", () => {
  test("54 lessons with 3 a week, a buffer kept as a lesson of its own, no date anywhere", () => {
    const { curriculum } = school();
    const first = [...Array.from({ length: 52 }, (_, index) => `L${index + 1}`), null, "Test 1"];
    const forecast = setForecast(db, curriculum.id, { lessonsPerWeek: 3, firstSemester: lessonsOf(first), secondSemester: [] });
    assert.equal(forecast.perWeek, 3);
    assert.equal(forecast.semesters[0].lessons.length, 54);
    assert.deepEqual(forecast.semesters[0].lessons.slice(-2).map((lesson) => [lesson.number, lesson.entries.length]), [[53, 0], [54, 1]]);
    assert.deepEqual(forecast.semesters[1].lessons, []);
    assert.doesNotMatch(JSON.stringify(forecast), /\d{4}-\d{2}-\d{2}|"period"|"date"/);
  });

  test("written as a whole: every refused part named, nothing stored; a semester without lessons has none", () => {
    const { curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: lessonsOf(["A"]), secondSemester: lessonsOf(["B"]) });
    let refusal;
    try {
      setForecast(db, curriculum.id, {
        lessonsPerWeek: 11,
        firstSemester: [{ entries: [{ path: "WMC 4/Gone (PRES).md" }, { text: "x".repeat(201) }] }],
        secondSemester: [{ entries: [{ path: pages.queries, note: "y".repeat(201) }] }],
      });
    } catch (error) {
      refusal = error;
    }
    assert.deepEqual(
      refusal.problems.map((problem) => [problem.field, problem.key]),
      [
        ["lessonsPerWeek", "exam.errors.forecast.perWeek"],
        ["firstSemester[0].entries[0]", "exam.errors.forecast.path"],
        ["firstSemester[0].entries[1]", "exam.errors.forecast.text"],
        ["secondSemester[0].entries[0]", "exam.errors.forecast.note"],
      ]
    );
    assert.equal(row(getForecast(db, curriculum.id)), "A");
    assert.equal(keyOf(() => setForecast(db, curriculum.id, { firstSemester: [] })), "exam.errors.forecast.lessons");
    const replaced = setForecast(db, curriculum.id, { firstSemester: lessonsOf(["C", null]), secondSemester: [] });
    assert.deepEqual([row(replaced, 1), replaced.semesters[1].lessons.length], ["C -", 0]);
  });

  test("lessons and entries one by one: added, changed, reordered, removed; a lesson with entries is not removed", () => {
    const { curriculum } = school();
    const block = addBlock(db, curriculum.id, { semester: 1, title: "JPA" }).blocks[0];
    const item = addItems(db, block.id, { items: [{ kind: "page", path: pages.queries, note: "from the curriculum" }] }).blocks[0].items[0];
    const { lessonId } = addForecastLesson(db, curriculum.id, { semester: 1 });
    const fromItem = addForecastEntry(db, lessonId, { itemId: item.id });
    assert.deepEqual([fromItem.name, fromItem.note, fromItem.itemId, fromItem.materialKind], ["Queries", "from the curriculum", item.id, "PRES"]);
    const text = addForecastEntry(db, lessonId, { text: "Revision", position: 0 });
    assert.equal(row(getForecast(db, curriculum.id)), "Revision+Queries");
    updateForecastEntry(db, text.id, { text: "Revision for the test" });
    updateForecastEntry(db, fromItem.id, { note: "up to Step 2" });
    assert.equal(getForecast(db, curriculum.id).semesters[0].lessons[0].entries[1].note, "up to Step 2");
    moveForecast(db, curriculum.id, { kind: "entry", from: { id: fromItem.id }, to: { lessonId, position: 0 } });
    assert.equal(row(getForecast(db, curriculum.id)), "Queries+Revision for the test");
    assert.equal(keyOf(() => removeForecastLesson(db, lessonId)), "exam.errors.forecast.lessonNotEmpty");
    removeForecastEntry(db, text.id);
    removeForecastEntry(db, fromItem.id);
    removeForecastLesson(db, lessonId);
    assert.equal(getForecast(db, curriculum.id).semesters[0].lessons.length, 0);
    // An item of another curriculum is not taken.
    const other = createCurriculum(db, { name: "WMC 5" });
    const { lessonId: otherLesson } = addForecastLesson(db, other.id, { semester: 2 });
    assert.equal(keyOf(() => addForecastEntry(db, otherLesson, { itemId: item.id })), "exam.errors.curriculum.noItem");
  });

  test("making room: a push from lesson 10 grows the semester to 55, and Undo brings the 54 back", () => {
    const { curriculum } = school();
    const first = Array.from({ length: 54 }, (_, index) => (index < 9 ? null : `L${index + 1}`));
    const forecast = setForecast(db, curriculum.id, { firstSemester: lessonsOf(first), secondSemester: [] });
    const was = row(forecast);
    const lesson10 = forecast.semesters[0].lessons[9].id;
    const { restore } = withForecastChange(db, curriculum.id, () => shiftForecast(db, curriculum.id, { from: { lessonId: lesson10 }, direction: "push" }));
    const pushed = getForecast(db, curriculum.id).semesters[0].lessons;
    assert.deepEqual([pushed.length, pushed[9].entries.length, pushed[10].entries[0].text, pushed[54].entries[0].text], [55, 0, "L10", "L54"]);
    restore();
    assert.equal(row(getForecast(db, curriculum.id)), was);
  });

  test("taking a buffer out: a pull from the empty lesson 20 shortens the semester; into a filled lesson it is refused", () => {
    const { curriculum } = school();
    const first = Array.from({ length: 30 }, (_, index) => (index === 19 ? null : `L${index + 1}`));
    const forecast = setForecast(db, curriculum.id, { firstSemester: lessonsOf(first), secondSemester: [] });
    const lessons = forecast.semesters[0].lessons;
    assert.equal(keyOf(() => shiftForecast(db, curriculum.id, { from: { lessonId: lessons[18].id }, direction: "pull" })), "exam.errors.forecast.pullIntoFilled");
    shiftForecast(db, curriculum.id, { from: { lessonId: lessons[19].id }, direction: "pull" });
    const pulled = getForecast(db, curriculum.id).semesters[0].lessons;
    assert.deepEqual([pulled.length, pulled[19].entries[0].text, pulled.at(-1).entries[0].text], [29, "L21", "L30"]);
  });

  test("dragging lesson 6 onto lesson 4: A, B, C become C, A, B; lessons stay in their semester", () => {
    const { curriculum } = school();
    const forecast = setForecast(db, curriculum.id, { firstSemester: lessonsOf(["1", "2", "3", "A", "B", "C", "7"]), secondSemester: lessonsOf(["S"]) });
    const lessons = forecast.semesters[0].lessons;
    moveForecast(db, curriculum.id, { kind: "lesson", from: { lessonId: lessons[5].id }, to: { lessonId: lessons[3].id } });
    assert.equal(row(getForecast(db, curriculum.id)), "1 2 3 C A B 7");
    assert.equal(keyOf(() => moveForecast(db, curriculum.id, { kind: "lesson", from: { lessonId: lessons[0].id }, to: { lessonId: forecast.semesters[1].lessons[0].id } })), "exam.errors.forecast.otherSemester");
  });

  test("the lessons a week change how it is laid out and no lesson", () => {
    const { curriculum } = school();
    setForecast(db, curriculum.id, { lessonsPerWeek: 3, firstSemester: lessonsOf(Array.from({ length: 54 }, (_, index) => `L${index + 1}`)), secondSemester: [] });
    const was = row(getForecast(db, curriculum.id));
    const changed = setForecastPerWeek(db, curriculum.id, { perWeek: 2 });
    assert.deepEqual([changed.perWeek, Math.ceil(changed.semesters[0].lessons.length / changed.perWeek), row(changed)], [2, 27, was]);
    assert.equal(keyOf(() => setForecastPerWeek(db, curriculum.id, { perWeek: 0 })), "exam.errors.forecast.perWeek");
  });

  test("Undo is refused after a second change; deleting the curriculum removes its forecast", () => {
    const { curriculum } = school();
    const forecast = setForecast(db, curriculum.id, { firstSemester: lessonsOf(["A", "B"]), secondSemester: [] });
    const removal = withForecastChange(db, curriculum.id, () => removeForecastEntry(db, forecast.semesters[0].lessons[0].entries[0].id));
    addForecastEntry(db, forecast.semesters[0].lessons[1].id, { text: "C" });
    assert.throws(() => removal.restore(), (error) => error instanceof ConflictError);
    deleteCurriculum(db, curriculum.id);
    assert.deepEqual([db.prepare("SELECT COUNT(*) AS n FROM forecast_lesson").get().n, db.prepare("SELECT COUNT(*) AS n FROM forecast_entry").get().n], [0, 0]);
  });
});

describe("a course switches the forecast on", () => {
  test("off for a new course and for a copy, refused in a closed year; the switch changes no entry", () => {
    const { course, curriculum, year } = school({ forecast: false });
    assert.equal(course().forecast, false);
    assert.equal(course().curriculum.hasForecast, false);
    setForecast(db, curriculum.id, { firstSemester: lessonsOf(["A"]), secondSemester: [] });
    assert.equal(course().curriculum.hasForecast, true);
    addEntry(db, course(), periods, { date: "2026-12-21", period: 1, text: "Real" });
    const entries = () => JSON.stringify(db.prepare("SELECT * FROM plan_entry ORDER BY id").all());
    const was = entries();
    updateCourse(db, course().id, { forecast: true });
    assert.equal(course().forecast, true);
    assert.equal(entries(), was);
    assert.equal(ghosts(plan(course), "2026-12-21|4"), "A");
    updateCourse(db, course().id, { forecast: false });
    assert.equal(entries(), was);
    assert.equal(ghosts(plan(course), "2026-12-21|4"), "-");
    assert.equal(keyOf(() => updateCourse(db, course().id, { forecast: "yes" })), "exam.errors.forecast.switch");
    updateCourse(db, course().id, { forecast: true });
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" });
    const copy = copyCourse(db, course().id, createClass(db, next.id, { name: "5BHIF" }).id);
    assert.equal(copy.forecast, false);
    setCurrentYear(db, next.id);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(keyOf(() => updateCourse(db, course().id, { forecast: false })), "exam.errors.years.closed");
  });
});

describe("the forecast shows through where nothing is planned", () => {
  test("covered per page: a page three times in the forecast and twice in the plan leaves the third to come", () => {
    const forecast = {
      semesters: [
        { semester: 1, lessons: [4, 5, 6, 7, 8].map((number) => ({ number, entries: [{ id: number, kind: "page", path: number >= 5 && number <= 7 ? pages.rest : `p${number}` }] })) },
        { semester: 2, lessons: [] },
      ],
    };
    const covered = coveredEntries(forecast, [{ path: pages.rest }, { path: pages.rest }]);
    assert.deepEqual([...covered], [5, 6]);
    const [first] = layForecast(forecast, [{ path: pages.rest }, { path: pages.rest }], { 1: ["a", "b"], 2: [] });
    assert.equal(first.reached, 3);
    assert.deepEqual([...first.shown.values()].map((lesson) => lesson.number), [7, 8]);
    // A text is covered only by an entry taken over from it.
    const texts = { semesters: [{ semester: 1, lessons: [{ number: 1, entries: [{ id: 9, kind: "text", text: "Test 1" }] }] }, { semester: 2, lessons: [] }] };
    assert.equal(layForecast(texts, [{ path: null, forecastEntryId: null }], { 1: [], 2: [] })[0].reached, 0);
    assert.equal(layForecast(texts, [{ path: null, forecastEntryId: 9 }], { 1: [], 2: [] })[0].reached, 1);
  });

  test("behind the planned weeks: Monday 2027-01-11 shows lessons 37 to 39, the next Monday 40 to 42; the break and the past show nothing", () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: reachedAt36(["D", "E", "F", "G", "H", "I", "J"]), secondSemester: [] });
    for (const [period, text] of [[1, "x"], [4, "y"]]) addEntry(db, course(), periods, { date: "2026-12-21", period, text });
    addEntry(db, course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    const read = plan(course);
    assert.deepEqual([1, 4, 5].map((period) => ghosts(read, `2027-01-11|${period}`)), ["D", "E", "F"]);
    assert.deepEqual([1, 4, 5].map((period) => ghosts(read, `2027-01-18|${period}`)), ["G", "H", "I"]);
    assert.deepEqual(lessonsOfPlan(read).get("2027-01-11|1").forecastLesson, { semester: 1, number: 37 });
    assert.equal(ghosts(read, "2026-12-28|1"), "-", "the Christmas break");
    assert.equal(ghosts(read, "2026-12-14|1"), "-", "last week, empty and not held");
    // Forecast entries count as nothing else: the lesson still holds no entry.
    assert.deepEqual(lessonsOfPlan(read).get("2027-01-11|1").entries, []);
  });

  test("the class is pushed back: the last real entry in the first lesson of 2027-01-11, D in the second, nothing skipped or shown twice", () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: reachedAt36(["D", "E", "F", "G"]), secondSemester: [] });
    for (const [date, period, text] of [["2026-12-14", 1, "a"], ["2026-12-14", 4, "b"], ["2026-12-14", 5, "c"], ["2026-12-21", 1, "d"], ["2026-12-21", 4, "e"]]) addEntry(db, course(), periods, { date, period, text });
    addEntry(db, course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    const before = plan(course);
    shiftPlan(db, course(), periods, { from: { date: "2026-12-14", period: 1 }, direction: "push", scope: "all" });
    const after = plan(course);
    assert.equal(reals(after, "2027-01-11|1"), "Queries");
    assert.deepEqual([ghosts(after, "2027-01-11|1"), ghosts(after, "2027-01-11|4"), ghosts(after, "2027-01-11|5"), ghosts(after, "2027-01-18|1")], ["-", "D", "E", "F"]);
    assert.equal(ghosts(before, "2027-01-11|1"), "D");
    // A move that changes no number of entries lays the same forecast out: a lesson dragged within the planned weeks.
    movePlan(db, course(), periods, { kind: "lesson", from: { date: "2026-12-21", period: 1 }, to: { date: "2026-12-14", period: 4 } });
    const dragged = plan(course);
    assert.deepEqual(["2027-01-11|4", "2027-01-11|5", "2027-01-18|1"].map((key) => ghosts(dragged, key)), ["D", "E", "F"]);
  });

  test("across the holidays and a test: no forecast in the break or the sitting's two lessons, the next open lesson continues", () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: reachedAt36(["D", "E", "F"]), secondSemester: [] });
    for (const period of [1, 4]) addEntry(db, course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    sitting(course, "2027-01-11", "10:55", "12:40");
    const read = plan(course);
    assert.deepEqual(["2027-01-11|1", "2027-01-11|4", "2027-01-11|5", "2027-01-18|1"].map((key) => ghosts(read, key)), ["D", "-", "-", "E"]);
  });

  test("an open lesson between planned ones shows the next forecast lesson; the planned ones their entries only", () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: reachedAt36(["D", "E", "F"]), secondSemester: [] });
    for (const period of [1, 4]) addEntry(db, course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    for (const period of [4, 5]) addEntry(db, course(), periods, { date: "2027-01-11", period, text: "planned" });
    const read = plan(course);
    assert.deepEqual(["2027-01-11|1", "2027-01-11|4", "2027-01-11|5", "2027-01-18|1"].map((key) => ghosts(read, key)), ["D", "-", "-", "E"]);
  });

  test("the semester ends first: as many as fit, nothing of the first semester in the second, which starts with its own lesson 1", () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: lessonsOf(["probe"]), secondSemester: [] });
    const open = [...lessonsOfPlan(plan(course)).values()].filter((lesson) => lesson.date >= "2026-12-18" && lesson.date < "2027-02-22" && !lesson.cancelled);
    setForecast(db, curriculum.id, { firstSemester: lessonsOf(Array.from({ length: open.length + 2 }, (_, index) => `W${index + 1}`)), secondSemester: lessonsOf(["S1", "S2"]) });
    const read = plan(course);
    const shown = [...lessonsOfPlan(read).values()].filter((lesson) => lesson.forecast?.length);
    assert.equal(shown.filter((lesson) => lesson.date < "2027-02-22").length, open.length);
    assert.equal(shown.filter((lesson) => lesson.date >= "2027-02-22").map((lesson) => lesson.forecast[0].text).join(" "), "S1 S2");
    assert.deepEqual([read.deviation.semester, read.deviation.unfit, read.deviation.semesters[1].unfit], [1, 2, 0]);
  });

  test("the students' projection: the forecast with its links where they may read, nothing else", () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: lessonsOf([{ path: pages.kubernetes }, { path: pages.quarkus }]), secondSemester: [] });
    const read = plan(course);
    const student = studentPlan(read, { readable: new Set([pages.kubernetes]) });
    const lessons = new Map(student.weeks.flatMap((week) => week.lessons.filter(Boolean)).map((lesson) => [`${lesson.date}|${lesson.period}`, lesson]));
    assert.deepEqual(lessons.get("2026-12-21|1").forecast, [{ kind: "page", name: "Kubernetes", materialKind: "PRES", note: null, text: null, dead: false, href: "/md/WMC%204/Cloud/(01)%20Kubernetes%20(PRES).md" }]);
    assert.equal(lessons.get("2026-12-21|4").forecast[0].href, null);
    assert.equal("deviation" in student, false);
    // The teacher then plans the lesson with a page the forecast does not hold: the ghost moves on to a later lesson.
    addEntry(db, course(), periods, { date: "2026-12-21", period: 1, path: pages.compose });
    const again = plan(course);
    assert.deepEqual([reals(again, "2026-12-21|1"), ghosts(again, "2026-12-21|4")], ["Docker Compose", "Kubernetes"]);
  });
});

describe("the forecast is taken over, and a plan goes back to it", () => {
  /** Lessons 37 on hold D to I; the plan is planned up to Monday 2026-12-21. */
  function planned() {
    const made = school();
    setForecast(db, made.curriculum.id, { firstSemester: reachedAt36(["D", "E", "F", "G", "H", "I", "J", "K", "L", "M"]), secondSemester: [] });
    for (const period of [1, 4]) addEntry(db, made.course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, made.course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    return made;
  }

  test("one lesson: D becomes an entry, the lessons after it show the forecast as before", () => {
    const { course } = planned();
    const answer = takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    assert.deepEqual(answer.changed, [{ date: "2027-01-11", period: 1 }]);
    const read = plan(course);
    assert.deepEqual([reals(read, "2027-01-11|1"), ghosts(read, "2027-01-11|1"), ghosts(read, "2027-01-11|4")], ["D", "-", "E"]);
    assert.equal(lessonsOfPlan(read).get("2027-01-11|1").entries[0].forecastEntryId, answer.entries[0].forecastEntryId);
    assert.equal(keyOf(() => takeOver(db, course(), periods, { date: "2026-12-21", period: 1 }, { at: friday })), "exam.errors.plan.noForecast");
  });

  test("up to a lesson: every lesson that showed the forecast holds it, and Undo makes it forecast again", () => {
    const { course } = planned();
    const { restore } = withPlanChange(db, course().id, () => takeOver(db, course(), periods, { date: "2027-01-25", period: 5, upTo: true }, { at: friday }));
    const read = plan(course);
    assert.deepEqual(["2027-01-11|1", "2027-01-18|5", "2027-01-25|5", "2027-02-01|1"].map((key) => reals(read, key)), ["D", "I", "L", "-"]);
    assert.equal(ghosts(read, "2027-02-01|1"), "M");
    restore();
    assert.deepEqual(["2027-01-11|1", "2027-01-25|5"].map((key) => ghosts(plan(course), key)), ["D", "L"]);
  });

  test("a note on a forecast entry: its lesson is taken over first, and that entry carries the note", () => {
    const { course, curriculum } = planned();
    setForecast(db, curriculum.id, { firstSemester: reachedAt36([{ path: pages.rest }, "E"]), secondSemester: [] });
    const { entries } = takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    updateEntry(db, course(), periods, entries[0].id, { note: "up to Step 2" });
    const lesson = lessonsOfPlan(plan(course)).get("2027-01-11|1");
    assert.deepEqual([lesson.entries[0].name, lesson.entries[0].note, lesson.forecast], ["First REST Service 1", "up to Step 2", undefined]);
  });

  test("the forecast was rewritten: back to the forecast from Monday 2027-03-08 after a confirmation with the count; held lessons and notes stay", () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: [], secondSemester: lessonsOf(["old1", "old2", "old3", "old4", "old5", "old6"]) });
    takeOver(db, course(), periods, { date: "2027-03-08", period: 5, upTo: true }, { at: at("2027-03-05") });
    addEntry(db, course(), periods, { date: "2027-03-01", period: 1, text: "before" });
    const second = setForecast(db, curriculum.id, { firstSemester: [], secondSemester: lessonsOf(["new1", "new2", "new3"]) });
    assert.equal(second.semesters[1].lessons.length, 3);
    // The entries taken over from the old forecast stay as they are.
    assert.equal(reals(plan(course, at("2027-03-05")), "2027-03-08|1"), "old1");
    assert.deepEqual(backToForecast(db, course(), periods, { date: "2027-03-08", period: 1, count: true }), { count: 3 });
    const { restore } = withPlanChange(db, course().id, () => backToForecast(db, course(), periods, { date: "2027-03-08", period: 1 }));
    const read = plan(course, at("2027-03-05"));
    assert.deepEqual(["2027-03-08|1", "2027-03-08|4", "2027-03-08|5"].map((key) => reals(read, key)), ["-", "-", "-"]);
    assert.deepEqual(["2027-03-08|1", "2027-03-08|4", "2027-03-08|5"].map((key) => ghosts(read, key)), ["new1", "new2", "new3"]);
    assert.equal(reals(read, "2027-03-01|1"), "before");
    restore();
    assert.equal(reals(plan(course, at("2027-03-05")), "2027-03-08|1"), "old1");
    updateCourse(db, course().id, { forecast: false });
    assert.equal(keyOf(() => backToForecast(db, course(), periods, { date: "2027-03-08", period: 1 })), "exam.errors.plan.forecastOff");
  });
});

describe("the plan tells how far the class is from the forecast", () => {
  test("behind, on course and ahead: the lessons that took place against the forecast lesson reached", () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: lessonsOf(["probe"]), secondSemester: [] });
    const { tookPlace } = plan(course).deviation;
    assert.ok(tookPlace > 20, `${tookPlace} lessons took place before 2026-12-18`);
    const reachedAt = (number) => lessonsOf([...Array.from({ length: number - 1 }, () => null), { path: pages.queries }, "next"]);
    addEntry(db, course(), periods, { date: "2026-12-14", period: 1, path: pages.queries });
    for (const [number, behind] of [[tookPlace - 2, 2], [tookPlace, 0], [tookPlace + 3, -3]]) {
      setForecast(db, curriculum.id, { firstSemester: reachedAt(number), secondSemester: [] });
      const { deviation } = plan(course);
      assert.deepEqual([deviation.reached, deviation.behind], [number, behind]);
    }
    // Students are told nothing of it; neither is a course without the forecast.
    assert.equal("deviation" in studentPlan(plan(course), {}), false);
    updateCourse(db, course().id, { forecast: false });
    assert.equal(plan(course).deviation, null);
  });
});

describe("a teacher is warned about an unprepared lesson", () => {
  test("only the forecast, taken over; a text is enough; a dead page; a test; beyond a week", async () => {
    const { course, curriculum } = school();
    setForecast(db, curriculum.id, { firstSemester: lessonsOf(["D", "E", "F", "G"]), secondSemester: [] });
    const next = () => nextLessonOf(db, course(), "amaier", friday, periods);
    assert.deepEqual([next().date, next().period, next().warning, next().forecast.map((entry) => entry.text).join()], ["2026-12-21", 1, "forecast-only", "D"]);
    takeOver(db, course(), periods, { date: "2026-12-21", period: 1 }, { at: friday });
    assert.equal(next().warning, null);
    db.prepare("DELETE FROM plan_entry").run();
    addEntry(db, course(), periods, { date: "2026-12-21", period: 1, text: "Revision for the test" });
    assert.equal(next().warning, null);
    db.prepare("DELETE FROM plan_entry").run();
    addEntry(db, course(), periods, { date: "2026-12-21", period: 1, path: pages.compose });
    fs.rmSync(path.join(corpus, pages.compose));
    await scanFiles("md/", corpus);
    assert.equal(next().warning, "dead-page");
    db.prepare("DELETE FROM plan_entry").run();
    updateCourse(db, course().id, { forecast: false });
    assert.equal(next().warning, "nothing");
    sitting(course, "2026-12-21", "08:00", "08:50");
    assert.equal(next().warning, null, "a test");
    const tuesday = nextLessonOf(db, course(), "mhuber", at("2026-12-22"), periods);
    assert.deepEqual([tuesday.date, tuesday.warning], ["2027-01-11", null]);
    // The predicate alone.
    assert.equal(unprepared({ cancelled: true, entries: [], sittings: [] }), null);
    assert.equal(unprepared({ held: true, entries: [], sittings: [] }), null);
  });
});
