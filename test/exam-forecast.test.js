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

import { addToRoster, closeYear, ConflictError, copyCourse, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { enterLessons } from "./exam-fixtures.js";
import { createCurriculum, deleteCurriculum, addBlock, addItems, getCurriculum } from "../exam/curriculum.js";
import { DatabaseSync } from "node:sqlite";

import { migrate, openDatabase, readMigrations } from "../exam/db.js";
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
  copyForecast,
  createForecast,
  editForecast,
  deleteForecast,
  listForecasts,
  renameForecast,
  setForecastPerWeek,
  shiftForecast,
  updateForecast,
  updateForecastEntry,
} from "../exam/forecast.js";
import { parsePeriods, viennaInstant } from "../exam/client/periods.js";
import { createColumn, getColumn, setResult, updateColumn } from "../exam/gradebook.js";
import { getHomeworkHandout, setHomeworkHandout, setHomeworkVisibleFrom } from "../exam/homework.js";
import { resolveTarget, setTimeOff } from "../exam/calendar.js";
import { addEntry, backToForecast, homeworkWithoutHandout, matchHomework, movePlan, nextLessonOf, planOf, setEntryHeld, setLessonPlan, shiftPlan, studentPlan, takeOver, unprepared, updateEntry, usePlanPeriods } from "../exam/plan.js";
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
  sse: "WMC 4/Backend/(02) SSE Chat (EXE).md",
  homework: "WMC 4/Backend/(03) First Backend 3 - Queries (HW).md",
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
 * 2026/27 with 4BHIF and its course WMC, which uses the curriculum `WMC 4`
 * and, with `forecast`, chose its forecast `WMC 4` (`lp`, without lessons):
 * `amaier` teaches Monday, periods 1 and 5, `mhuber` Monday, period 4. The
 * Christmas break runs from 2026-12-24 to 2027-01-06.
 */
function school({ forecast = true } = {}) {
  const year = createYear(db, year2026);
  setCurrentYear(db, year.id);
  const klass = createClass(db, year.id, { name: "4BHIF" });
  const curriculum = createCurriculum(db, { name: "WMC 4" });
  const created = createCourse(db, klass.id, { subject: "WMC" });
  enterLessons(db, created.id, "amaier", [{ weekday: 1, period: 1 }, { weekday: 1, period: 5 }], periods);
  enterLessons(db, created.id, "mhuber", [{ weekday: 1, period: 4 }], periods);
  const lp = createForecast(db, curriculum.id, { grade: 4, name: "WMC 4" }).id;
  updateCourse(db, created.id, { curriculumId: curriculum.id, forecastId: forecast ? lp : null });
  const course = () => getCourse(db, created.id);
  return { year, klass, curriculum, course, lp };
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
    const { curriculum, lp } = school();
    const first = [...Array.from({ length: 52 }, (_, index) => `L${index + 1}`), null, "Test 1"];
    const forecast = setForecast(db, { forecastId: lp }, { lessonsPerWeek: 3, firstSemester: lessonsOf(first), secondSemester: [] });
    assert.equal(forecast.perWeek, 3);
    assert.equal(forecast.semesters[0].lessons.length, 54);
    assert.deepEqual(forecast.semesters[0].lessons.slice(-2).map((lesson) => [lesson.number, lesson.entries.length]), [[53, 0], [54, 1]]);
    assert.deepEqual(forecast.semesters[1].lessons, []);
    assert.doesNotMatch(JSON.stringify(forecast), /\d{4}-\d{2}-\d{2}|"period"|"date"/);
  });

  test("written as a whole: every refused part named, nothing stored; a semester without lessons has none", () => {
    const { curriculum, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["A"]), secondSemester: lessonsOf(["B"]) });
    let refusal;
    try {
      setForecast(db, { forecastId: lp }, {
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
    assert.equal(row(getForecast(db, lp)), "A");
    assert.equal(keyOf(() => setForecast(db, { forecastId: lp }, { firstSemester: [] })), "exam.errors.forecast.lessons");
    const replaced = setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["C", null]), secondSemester: [] });
    assert.deepEqual([row(replaced, 1), replaced.semesters[1].lessons.length], ["C -", 0]);
  });

  test("lessons and entries one by one: added, changed, reordered, removed; a lesson with entries is not removed", () => {
    const { curriculum, lp } = school();
    const block = addBlock(db, curriculum.id, { grade: 4, semester: 1, title: "JPA" }).blocks[0];
    const item = addItems(db, block.id, { items: [{ kind: "page", path: pages.queries, note: "from the curriculum" }] }).blocks[0].items[0];
    const { lessonId } = addForecastLesson(db, lp, { semester: 1 });
    const fromItem = addForecastEntry(db, lessonId, { itemId: item.id });
    assert.deepEqual([fromItem.name, fromItem.note, fromItem.itemId, fromItem.materialKind], ["Queries", "from the curriculum", item.id, "PRES"]);
    const text = addForecastEntry(db, lessonId, { text: "Revision", position: 0 });
    assert.equal(row(getForecast(db, lp)), "Revision+Queries");
    updateForecastEntry(db, text.id, { text: "Revision for the test" });
    updateForecastEntry(db, fromItem.id, { note: "up to Step 2" });
    assert.equal(getForecast(db, lp).semesters[0].lessons[0].entries[1].note, "up to Step 2");
    moveForecast(db, lp, { kind: "entry", from: { id: fromItem.id }, to: { lessonId, position: 0 } });
    assert.equal(row(getForecast(db, lp)), "Queries+Revision for the test");
    assert.equal(keyOf(() => removeForecastLesson(db, lessonId)), "exam.errors.forecast.lessonNotEmpty");
    removeForecastEntry(db, text.id);
    removeForecastEntry(db, fromItem.id);
    removeForecastLesson(db, lessonId);
    assert.equal(getForecast(db, lp).semesters[0].lessons.length, 0);
    // An item of another curriculum is not taken.
    const other = createCurriculum(db, { name: "WMC 5" });
    const { lessonId: otherLesson } = addForecastLesson(db, createForecast(db, other.id, { grade: 4, name: "WMC 5" }).id, { semester: 2 });
    assert.equal(keyOf(() => addForecastEntry(db, otherLesson, { itemId: item.id })), "exam.errors.curriculum.noItem");
  });

  test("making room: a push from lesson 10 grows the semester to 55, and Undo brings the 54 back", () => {
    const { curriculum, lp } = school();
    const first = Array.from({ length: 54 }, (_, index) => (index < 9 ? null : `L${index + 1}`));
    const forecast = setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(first), secondSemester: [] });
    const was = row(forecast);
    const lesson10 = forecast.semesters[0].lessons[9].id;
    const { restore } = withForecastChange(db, lp, () => shiftForecast(db, lp, { from: { lessonId: lesson10 }, direction: "push" }));
    const pushed = getForecast(db, lp).semesters[0].lessons;
    assert.deepEqual([pushed.length, pushed[9].entries.length, pushed[10].entries[0].text, pushed[54].entries[0].text], [55, 0, "L10", "L54"]);
    restore();
    assert.equal(row(getForecast(db, lp)), was);
  });

  test("taking a buffer out: a pull from the empty lesson 20 shortens the semester; into a filled lesson it is refused", () => {
    const { curriculum, lp } = school();
    const first = Array.from({ length: 30 }, (_, index) => (index === 19 ? null : `L${index + 1}`));
    const forecast = setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(first), secondSemester: [] });
    const lessons = forecast.semesters[0].lessons;
    assert.equal(keyOf(() => shiftForecast(db, lp, { from: { lessonId: lessons[18].id }, direction: "pull" })), "exam.errors.forecast.pullIntoFilled");
    shiftForecast(db, lp, { from: { lessonId: lessons[19].id }, direction: "pull" });
    const pulled = getForecast(db, lp).semesters[0].lessons;
    assert.deepEqual([pulled.length, pulled[19].entries[0].text, pulled.at(-1).entries[0].text], [29, "L21", "L30"]);
  });

  test("dragging lesson 6 onto lesson 4: A, B, C become C, A, B; lessons stay in their semester", () => {
    const { curriculum, lp } = school();
    const forecast = setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["1", "2", "3", "A", "B", "C", "7"]), secondSemester: lessonsOf(["S"]) });
    const lessons = forecast.semesters[0].lessons;
    moveForecast(db, lp, { kind: "lesson", from: { lessonId: lessons[5].id }, to: { lessonId: lessons[3].id } });
    assert.equal(row(getForecast(db, lp)), "1 2 3 C A B 7");
    assert.equal(keyOf(() => moveForecast(db, lp, { kind: "lesson", from: { lessonId: lessons[0].id }, to: { lessonId: forecast.semesters[1].lessons[0].id } })), "exam.errors.forecast.otherSemester");
  });

  test("the lessons a week change how it is laid out and no lesson", () => {
    const { curriculum, lp } = school();
    setForecast(db, { forecastId: lp }, { lessonsPerWeek: 3, firstSemester: lessonsOf(Array.from({ length: 54 }, (_, index) => `L${index + 1}`)), secondSemester: [] });
    const was = row(getForecast(db, lp));
    const changed = setForecastPerWeek(db, lp, { perWeek: 2 });
    assert.deepEqual([changed.perWeek, Math.ceil(changed.semesters[0].lessons.length / changed.perWeek), row(changed)], [2, 27, was]);
    assert.equal(keyOf(() => setForecastPerWeek(db, lp, { perWeek: 0 })), "exam.errors.forecast.perWeek");
  });

  test("Undo is refused after a second change; deleting the curriculum removes its forecast", () => {
    const { curriculum, lp } = school();
    const forecast = setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["A", "B"]), secondSemester: [] });
    const removal = withForecastChange(db, lp, () => removeForecastEntry(db, forecast.semesters[0].lessons[0].entries[0].id));
    addForecastEntry(db, forecast.semesters[0].lessons[1].id, { text: "C" });
    assert.throws(() => removal.restore(), (error) => error instanceof ConflictError);
    deleteCurriculum(db, curriculum.id);
    assert.deepEqual([db.prepare("SELECT COUNT(*) AS n FROM forecast_lesson").get().n, db.prepare("SELECT COUNT(*) AS n FROM forecast_entry").get().n], [0, 0]);
  });
});

describe("a curriculum holds several named forecasts", () => {
  test("two forecasts of one curriculum stay apart: lessons, lessons a week, Undo", () => {
    const { curriculum, lp } = school();
    const other = createForecast(db, curriculum.id, { grade: 4, name: "WMC 4 – Docker first" });
    assert.deepEqual([other.perWeek, other.semesters[0].lessons.length, other.curriculum], [3, 0, { id: curriculum.id, name: "WMC 4", family: "orange" }]);
    setForecast(db, { forecastId: lp }, { lessonsPerWeek: 3, firstSemester: lessonsOf(["A", "B"]), secondSemester: [] });
    setForecast(db, { forecastId: other.id }, { lessonsPerWeek: 2, firstSemester: lessonsOf(["X", "Y"]), secondSemester: [] });
    const lesson = getForecast(db, lp).semesters[0].lessons[0];
    const removal = withForecastChange(db, lp, () => removeForecastEntry(db, lesson.entries[0].id));
    moveForecast(db, other.id, { kind: "lesson", from: { lessonId: getForecast(db, other.id).semesters[0].lessons[1].id }, to: { lessonId: getForecast(db, other.id).semesters[0].lessons[0].id } });
    assert.deepEqual([row(getForecast(db, lp)), row(getForecast(db, other.id))], ["- B", "Y X"]);
    removal.restore();
    assert.deepEqual([row(getForecast(db, lp)), row(getForecast(db, other.id)), getForecast(db, other.id).perWeek], ["A B", "Y X", 2], "Undo restores only its own forecast");
    // A lesson of the other forecast is not one of this one.
    assert.equal(keyOf(() => moveForecast(db, lp, { kind: "lesson", from: { lessonId: lesson.id }, to: { lessonId: getForecast(db, other.id).semesters[0].lessons[0].id } })), "exam.errors.forecast.noLesson");
    assert.deepEqual(listForecasts(db, curriculum.id).map((forecast) => [forecast.name, forecast.lessons.first, forecast.perWeek]), [["WMC 4", 2, 3], ["WMC 4 – Docker first", 2, 2]]);
  });

  test("a name used twice, in any case, is refused; another curriculum may carry it; empty or too long is refused", () => {
    const { curriculum, lp } = school();
    createForecast(db, curriculum.id, { grade: 4, name: "WMC 4 – Maier" });
    assert.equal(keyOf(() => createForecast(db, curriculum.id, { grade: 4, name: "wmc 4 – maier" })), "exam.errors.forecast.nameTaken");
    assert.equal(keyOf(() => renameForecast(db, lp, { name: "WMC 4 – MAIER" })), "exam.errors.forecast.nameTaken");
    assert.equal(keyOf(() => copyForecast(db, lp, { name: "wmc 4 – Maier" })), "exam.errors.forecast.nameTaken");
    assert.equal(keyOf(() => createForecast(db, curriculum.id, { grade: 4, name: "  " })), "exam.errors.forecast.name");
    assert.equal(keyOf(() => createForecast(db, curriculum.id, { grade: 4, name: "x".repeat(81) })), "exam.errors.forecast.name");
    const other = createCurriculum(db, { name: "POSE 3" });
    assert.equal(createForecast(db, other.id, { grade: 4, name: "WMC 4 – Maier" }).name, "WMC 4 – Maier");
    assert.equal(keyOf(() => setForecast(db, { curriculumId: curriculum.id, name: "WMC 4", grade: 4 }, { firstSemester: [], secondSemester: [] })), "exam.errors.forecast.nameTaken");
  });

  test("written as a whole: by id, or created from a curriculum and a name; a curriculum alone or both ids are refused and change nothing", () => {
    const { curriculum, lp } = school();
    const made = setForecast(db, { curriculumId: curriculum.id, name: "WMC 4 – Maier", grade: 4 }, { lessonsPerWeek: 2, firstSemester: lessonsOf(["A"]), secondSemester: [] });
    assert.deepEqual([made.name, made.perWeek, row(made)], ["WMC 4 – Maier", 2, "A"]);
    const renamed = setForecast(db, { forecastId: made.id, name: "WMC 4 – Docker first" }, { firstSemester: lessonsOf(["B"]), secondSemester: [] });
    assert.deepEqual([renamed.id, renamed.name, renamed.perWeek, row(renamed)], [made.id, "WMC 4 – Docker first", 2, "B"]);
    const count = () => db.prepare("SELECT COUNT(*) AS n FROM forecast").get().n;
    const before = count();
    assert.equal(keyOf(() => setForecast(db, { curriculumId: curriculum.id, grade: 4 }, { firstSemester: lessonsOf(["C"]), secondSemester: [] })), "exam.errors.forecast.nameNeeded");
    assert.equal(keyOf(() => setForecast(db, { forecastId: lp, curriculumId: curriculum.id, name: "x", grade: 4 }, { firstSemester: [], secondSemester: [] })), "exam.errors.forecast.target");
    assert.equal(keyOf(() => setForecast(db, {}, { firstSemester: [], secondSemester: [] })), "exam.errors.forecast.target");
    // A refused part of a new one stores nothing, not even the forecast.
    assert.equal(keyOf(() => setForecast(db, { curriculumId: curriculum.id, name: "New", grade: 4 }, { firstSemester: lessonsOf([{ path: "Gone (PRES).md" }]), secondSemester: [] })), "exam.errors.forecast.path");
    assert.equal(count(), before);
  });

  test("a copy keeps lessons a week, lessons, entries and notes, and names its originals", () => {
    const { curriculum, lp } = school();
    const block = addBlock(db, curriculum.id, { grade: 4, semester: 1, title: "JPA" }).blocks[0];
    const item = addItems(db, block.id, { items: [{ kind: "page", path: pages.queries }] }).blocks[0].items[0];
    setForecast(db, { forecastId: lp }, { lessonsPerWeek: 4, firstSemester: [{ entries: [{ path: pages.rest, note: "up to Step 2" }, { text: "Test 1" }] }, { entries: [] }], secondSemester: lessonsOf(["S"]) });
    addForecastEntry(db, getForecast(db, lp).semesters[0].lessons[1].id, { itemId: item.id });
    const original = getForecast(db, lp);
    const copy = copyForecast(db, lp, { name: "WMC 4 – Maier" });
    const shape = (forecast) => forecast.semesters.map((semester) => semester.lessons.map((lesson) => lesson.entries.map((entry) => [entry.kind, entry.path ?? null, entry.note, entry.text, entry.itemId])));
    assert.deepEqual([copy.perWeek, copy.curriculum.id, shape(copy)], [4, curriculum.id, shape(original)]);
    const ids = original.semesters.flatMap((semester) => semester.lessons.flatMap((lesson) => lesson.entries.map((entry) => entry.id)));
    assert.deepEqual(copy.semesters.flatMap((semester) => semester.lessons.flatMap((lesson) => lesson.entries.map((entry) => entry.originId))), ids);
    // A copy of the copy names the first original, not the copy.
    const again = copyForecast(db, copy.id, { name: "WMC 4 – Maier 2" });
    assert.deepEqual(again.semesters.flatMap((semester) => semester.lessons.flatMap((lesson) => lesson.entries.map((entry) => entry.originId))), ids);
    // Changing the copy leaves the original.
    removeForecastEntry(db, copy.semesters[0].lessons[0].entries[0].id);
    assert.deepEqual(shape(getForecast(db, lp)), shape(original));
    updateForecast(db, copy.id, { name: "WMC 4 – Docker first", perWeek: 2 });
    assert.deepEqual([getForecast(db, copy.id).name, getForecast(db, copy.id).perWeek, getForecast(db, lp).perWeek], ["WMC 4 – Docker first", 2, 4]);
  });
});

describe("a course chooses one forecast of its curriculum", () => {
  test("none for a new course and for a copy, refused in a closed year; the choice changes no entry", () => {
    const { course, curriculum, year, lp } = school({ forecast: false });
    assert.equal(course().forecast, null);
    assert.deepEqual(course().curriculum.forecasts, [{ id: lp, name: "WMC 4", grade: 4 }]);
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["A"]), secondSemester: [] });
    const maier = createForecast(db, curriculum.id, { grade: 4, name: "WMC 4 – Maier" });
    setForecast(db, { forecastId: maier.id }, { firstSemester: lessonsOf(["M"]), secondSemester: [] });
    addEntry(db, course(), periods, { date: "2026-12-21", period: 1, text: "Real" });
    const entries = () => JSON.stringify(db.prepare("SELECT * FROM plan_entry ORDER BY id").all());
    const was = entries();
    updateCourse(db, course().id, { forecastId: maier.id });
    assert.deepEqual(course().forecast, { id: maier.id, name: "WMC 4 – Maier", grade: 4 });
    assert.equal(entries(), was);
    assert.equal(ghosts(plan(course), "2026-12-21|4"), "M");
    updateCourse(db, course().id, { forecastId: lp });
    assert.equal(ghosts(plan(course), "2026-12-21|4"), "A");
    updateCourse(db, course().id, { forecastId: null });
    assert.equal(entries(), was);
    assert.equal(ghosts(plan(course), "2026-12-21|4"), "-");
    assert.equal(keyOf(() => updateCourse(db, course().id, { forecastId: 9999 })), "exam.errors.forecast.noForecast");
    updateCourse(db, course().id, { forecastId: lp });
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" });
    const copy = copyCourse(db, course().id, createClass(db, next.id, { name: "5BHIF" }).id);
    assert.equal(copy.forecast, null);
    setCurrentYear(db, next.id);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(keyOf(() => updateCourse(db, course().id, { forecastId: null })), "exam.errors.years.closed");
    assert.deepEqual(course().forecast, { id: lp, name: "WMC 4", grade: 4 }, "shown in the closed year");
  });

  test("a forecast of another curriculum is refused; a changed curriculum clears the choice unless it names one of the new curriculum's", () => {
    const { course, lp } = school();
    const pose = createCurriculum(db, { name: "POSE 3" });
    const poseForecast = createForecast(db, pose.id, { grade: 4, name: "POSE 3" });
    assert.equal(keyOf(() => updateCourse(db, course().id, { forecastId: poseForecast.id })), "exam.errors.forecast.otherCurriculum");
    assert.deepEqual(course().forecast, { id: lp, name: "WMC 4", grade: 4 }, "the course keeps its choice");
    updateCourse(db, course().id, { subject: "WMC" });
    assert.equal(course().forecast.id, lp, "a change of something else keeps it");
    updateCourse(db, course().id, { curriculumId: pose.id });
    assert.deepEqual([course().curriculum.id, course().forecast], [pose.id, null]);
    updateCourse(db, course().id, { curriculumId: getCourse(db, course().id).curriculumId, forecastId: poseForecast.id });
    assert.equal(course().forecast.id, poseForecast.id);
  });

  test("deleting a forecast clears the courses of open years only, and answers those in scope", () => {
    const { course, year, klass, curriculum, lp } = school();
    const other = createCourse(db, createClass(db, year.id, { name: "4AHIF" }).id, { subject: "WMC" });
    updateCourse(db, other.id, { curriculumId: curriculum.id, forecastId: lp });
    // A closed year's course that chose it.
    const old = createYear(db, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-03" });
    const oldCourse = createCourse(db, createClass(db, old.id, { name: "4BHIF" }).id, { subject: "WMC" });
    updateCourse(db, oldCourse.id, { curriculumId: curriculum.id, forecastId: lp });
    closeYear(db, old.id, "2026-08-01");
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["A"]), secondSemester: [] });
    const listed = listForecasts(db, curriculum.id, { classIds: new Set([klass.id]) })[0];
    assert.deepEqual(listed.courses.map((each) => each.className), ["4bhif"]);
    const answer = deleteForecast(db, lp, { classIds: new Set([klass.id]) });
    assert.deepEqual([answer.name, answer.courses.map((each) => each.className), answer.count], ["WMC 4", ["4bhif"], 2]);
    assert.deepEqual([course().forecast, getCourse(db, other.id).forecast], [null, null]);
    assert.equal(db.prepare("SELECT forecast_id FROM course WHERE id = ?").get(oldCourse.id).forecast_id, lp, "the closed year keeps its record");
    assert.equal(getCourse(db, oldCourse.id).forecast, null, "and reads it as none");
    assert.deepEqual([db.prepare("SELECT COUNT(*) AS n FROM forecast_lesson").get().n, db.prepare("SELECT COUNT(*) AS n FROM forecast_entry").get().n], [0, 0]);
  });

  test("a curriculum's reading lists its forecasts with their courses and the reader's own course", () => {
    const { year, klass, curriculum, course, lp } = school();
    const maier = createForecast(db, curriculum.id, { grade: 4, name: "WMC 4 – Maier" });
    const aClass = createClass(db, year.id, { name: "4AHIF" });
    const iClass = createClass(db, year.id, { name: "4IHIF" });
    for (const each of [aClass, iClass]) {
      const made = createCourse(db, each.id, { subject: "WMC" });
      updateCourse(db, made.id, { curriculumId: curriculum.id, forecastId: lp });
    }
    updateCourse(db, course().id, { forecastId: maier.id });
    db.prepare("INSERT INTO class_teacher (class_id, username) VALUES (?, 'amaier')").run(klass.id);
    db.prepare("INSERT INTO class_teacher (class_id, username) VALUES (?, 'twoclasses'), (?, 'twoclasses')").run(aClass.id, iClass.id);
    const read = (username) => getCurriculum(db, curriculum.id, null, { username }).forecasts.map((each) => [each.name, each.courses.map((one) => one.className).join(" "), each.own]);
    assert.deepEqual(read("amaier"), [["WMC 4", "4ahif 4ihif", null], ["WMC 4 – Maier", "4bhif", course().id]]);
    assert.deepEqual(read("twoclasses").map((line) => line[2]), [null, null], "two own courses chose WMC 4: the bar keeps its choice");
  });
});

describe("coverage follows a copied entry back to its original", () => {
  test("Test 1 taken over from lesson 18 of WMC 4: the copy and the copy of the copy are reached at lesson 18 too", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf([...Array.from({ length: 17 }, (_, index) => `L${index + 1}`), "Test 1", "After"]), secondSemester: [] });
    // Lesson 18's text is taken over into a lesson before today, so that it counts as covered.
    const testEntry = getForecast(db, lp).semesters[0].lessons[17].entries[0];
    db.prepare("INSERT INTO plan_entry (course_id, date, period, position, text, continued, forecast_entry_id) VALUES (?, '2026-12-14', 1, 0, 'Test 1', 0, ?)").run(course().id, testEntry.id);
    assert.equal(plan(course).deviation.reached, 18);
    const copy = copyForecast(db, lp, { name: "WMC 4 – Maier" });
    updateCourse(db, course().id, { forecastId: copy.id });
    assert.equal(plan(course).deviation.reached, 18, "the copy");
    const again = copyForecast(db, copy.id, { name: "WMC 4 – Maier 2" });
    updateCourse(db, course().id, { forecastId: again.id });
    assert.equal(plan(course).deviation.reached, 18, "the copy of the copy");
    // Taking over from a copy stores the original's key, which the original counts too.
    const taken = takeOver(db, course(), periods, { date: "2026-12-21", period: 1 }, { at: friday });
    const stored = db.prepare("SELECT forecast_entry_id FROM plan_entry WHERE id = ?").get(taken.entries[0].id).forecast_entry_id;
    const shown = getForecast(db, again.id).semesters[0].lessons[18].entries[0];
    assert.deepEqual([taken.entries[0].forecastEntryId, stored], [shown.id, shown.originId]);
    updateCourse(db, course().id, { forecastId: lp });
    assert.equal(plan(course).deviation.semesters[0].reached, 19);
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
    // The lessons left over are named with their entries, and what the class is past without covering it (coverage-forecast).
    assert.deepEqual([first.unfit, first.unfitLessons], [0, []]);
    assert.deepEqual(first.leftBehind.map((entry) => entry.path), ["p4"], "lesson 4 was passed without its page; 5 and 6 are covered");
    const [tight] = layForecast(forecast, [{ path: pages.rest }, { path: pages.rest }], { 1: ["a"], 2: [] });
    assert.deepEqual([tight.unfit, tight.unfitLessons.map((lesson) => [lesson.number, lesson.entries[0].path])], [1, [[8, "p8"]]]);
    // A text is covered only by an entry taken over from it.
    const texts = { semesters: [{ semester: 1, lessons: [{ number: 1, entries: [{ id: 9, kind: "text", text: "Test 1" }] }] }, { semester: 2, lessons: [] }] };
    assert.equal(layForecast(texts, [{ path: null, forecastEntryId: null }], { 1: [], 2: [] })[0].reached, 0);
    assert.equal(layForecast(texts, [{ path: null, forecastEntryId: 9 }], { 1: [], 2: [] })[0].reached, 1);
  });

  describe("coverage by lineage first and planned homework (homework-from-lesson-plan D1, D2)", () => {
    const hw = "WMC 4/Backend/(03) First Backend 3 - Queries (HW).md";
    const sse = "WMC 4/Backend/(05) SSE Chat (EXE).md";
    /** Forecast lessons numbered from 1, each `[id, path]` pairs; ids are the entries' own, no copies. */
    const forecastOf = (lessons) => ({
      semesters: [
        { semester: 1, lessons: lessons.map((entries, index) => ({ number: index + 1, entries: entries.map(([id, path]) => ({ id, kind: "page", path, materialKind: /\((HW|EXE|PRES)\)\.md$/.exec(path)?.[1] ?? null })) })) },
        { semester: 2, lessons: [] },
      ],
    });

    test("a page in three lessons is covered by count as before; one taken over by id covers exactly its entry", () => {
      const forecast = forecastOf([[[1, pages.queries]], [[5, pages.rest]], [[6, pages.rest]], [[7, pages.rest]]]);
      assert.deepEqual([...coveredEntries(forecast, [{ path: pages.rest }, { path: pages.rest }])], [5, 6]);
      assert.deepEqual([...coveredEntries(forecast, [{ path: pages.rest, forecastEntryId: 7 }])], [7], "the later lesson by id, the earlier ones not");
      assert.deepEqual([...coveredEntries(forecast, [{ path: pages.rest, forecastEntryId: 7 }, { path: pages.rest }])].sort(), [5, 7], "a page without id counts among the rest");
    });

    test("a shortened take-over of lesson 4 reaches it; the planned homework left out is not shown again", () => {
      const forecast = forecastOf([[[1, pages.queries]], [[2, "D"]], [[3, "E"]], [[4, sse], [5, hw]], [[6, "G"]]]);
      const [first] = layForecast(forecast, [{ path: pages.queries }, { path: sse, forecastEntryId: 4 }], { 1: ["a", "b"], 2: [] });
      assert.equal(first.reached, 4);
      assert.deepEqual([...first.shown.values()].map((lesson) => lesson.number), [5]);
    });

    test("a planned homework is shown, marked; its later entry for the correction is a page", () => {
      const forecast = forecastOf([[[1, pages.queries]], [[4, sse], [5, hw]], [[6, pages.rest]], [[7, hw]]]);
      const [first] = layForecast(forecast, [{ path: pages.queries }], { 1: ["a", "b", "c"], 2: [] });
      const shown = [...first.shown.values()];
      assert.deepEqual(shown[0].entries.map((entry) => [entry.id, entry.planned ?? false]), [[4, false], [5, "homework"]]);
      assert.deepEqual(shown[2].entries.map((entry) => [entry.id, entry.planned ?? false]), [[7, false]]);
      // The homework's page in the plan without id: it takes the planned entry's place in the count, covering nothing.
      assert.deepEqual([...coveredEntries(forecast, [{ path: hw }])], []);
      assert.deepEqual([...coveredEntries(forecast, [{ path: hw }, { path: hw }])], [7]);
      // Its hand-out brick, taken over by id, covers it.
      assert.deepEqual([...coveredEntries(forecast, [{ path: null, forecastEntryId: 5 }])], [5]);
    });

    test("a planned homework handed out by hand: not shown, the reached lesson unchanged; a lesson left empty still takes its open lesson", () => {
      const forecast = forecastOf([[[1, pages.queries]], [[2, "D"]], [[5, hw]], [[4, sse]]]);
      const [first] = layForecast(forecast, [{ path: pages.queries }], { 1: ["a", "b", "c"], 2: [] }, { handouts: [hw] });
      assert.equal(first.reached, 1);
      const shown = [...first.shown.entries()];
      assert.deepEqual(shown.map(([key, lesson]) => [key, lesson.number, lesson.entries.map((entry) => entry.id)]), [["a", 2, [2]], ["b", 3, []], ["c", 4, [4]]]);
      // Covered by its brick, it counts although its page is a handout.
      assert.equal(layForecast(forecast, [{ path: null, forecastEntryId: 5 }], { 1: [], 2: [] }, { handouts: [hw] })[0].reached, 3);
    });
  });

  test("behind the planned weeks: Monday 2027-01-11 shows lessons 37 to 39, the next Monday 40 to 42; the break and the past show nothing", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: reachedAt36(["D", "E", "F", "G", "H", "I", "J"]), secondSemester: [] });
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
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: reachedAt36(["D", "E", "F", "G"]), secondSemester: [] });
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
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: reachedAt36(["D", "E", "F"]), secondSemester: [] });
    for (const period of [1, 4]) addEntry(db, course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    sitting(course, "2027-01-11", "10:55", "12:40");
    const read = plan(course);
    assert.deepEqual(["2027-01-11|1", "2027-01-11|4", "2027-01-11|5", "2027-01-18|1"].map((key) => ghosts(read, key)), ["D", "-", "-", "E"]);
  });

  test("today's lesson with a held entry shows no forecast, the next open lesson continues", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: reachedAt36(["D", "E", "F"]), secondSemester: [] });
    for (const period of [1, 4]) addEntry(db, course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    const held = addEntry(db, course(), periods, { date: "2027-01-11", period: 1, text: "Held" });
    const monday = at("2027-01-11", "07:00");
    setEntryHeld(db, course(), periods, held.id, { held: true }, { username: "amaier", at: monday });
    const read = plan(course, monday);
    assert.deepEqual(["2027-01-11|1", "2027-01-11|4", "2027-01-11|5"].map((key) => ghosts(read, key)), ["-", "D", "E"]);
  });

  test("an open lesson between planned ones shows the next forecast lesson; the planned ones their entries only", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: reachedAt36(["D", "E", "F"]), secondSemester: [] });
    for (const period of [1, 4]) addEntry(db, course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    for (const period of [4, 5]) addEntry(db, course(), periods, { date: "2027-01-11", period, text: "planned" });
    const read = plan(course);
    assert.deepEqual(["2027-01-11|1", "2027-01-11|4", "2027-01-11|5", "2027-01-18|1"].map((key) => ghosts(read, key)), ["D", "-", "-", "E"]);
  });

  test("the semester ends first: as many as fit, nothing of the first semester in the second, which starts with its own lesson 1", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["probe"]), secondSemester: [] });
    const open = [...lessonsOfPlan(plan(course)).values()].filter((lesson) => lesson.date >= "2026-12-18" && lesson.date < "2027-02-22" && !lesson.cancelled);
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(Array.from({ length: open.length + 2 }, (_, index) => `W${index + 1}`)), secondSemester: lessonsOf(["S1", "S2"]) });
    const read = plan(course);
    const shown = [...lessonsOfPlan(read).values()].filter((lesson) => lesson.forecast?.length);
    assert.equal(shown.filter((lesson) => lesson.date < "2027-02-22").length, open.length);
    assert.equal(shown.filter((lesson) => lesson.date >= "2027-02-22").map((lesson) => lesson.forecast[0].text).join(" "), "S1 S2");
    assert.deepEqual([read.deviation.semester, read.deviation.unfit, read.deviation.semesters[1].unfit], [1, 2, 0]);
  });

  test("the students' projection: the forecast with its links where they may read, nothing else", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf([{ path: pages.kubernetes }, { path: pages.quarkus }]), secondSemester: [] });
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
    setForecast(db, { forecastId: made.lp }, { firstSemester: reachedAt36(["D", "E", "F", "G", "H", "I", "J", "K", "L", "M"]), secondSemester: [] });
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

  test("a homework's hand-out brick: the forecast shows beside it, a take-over puts it after the entries, going back leaves it (lesson-log-tasks)", () => {
    const { course } = planned();
    const column = createColumn(db, course().id, { kind: "homework", name: "CDI 1", date: "2027-02-01" });
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2027-01-11')").run(column.id, pages.queries);
    let read = plan(course);
    assert.deepEqual([reals(read, "2027-01-11|1"), ghosts(read, "2027-01-11|1"), ghosts(read, "2027-01-11|4")], ["CDI 1", "D", "E"]);
    takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    read = plan(course);
    assert.deepEqual([reals(read, "2027-01-11|1"), ghosts(read, "2027-01-11|1")], ["D+CDI 1", "-"]);
    assert.equal(backToForecast(db, course(), periods, { date: "2027-01-11", period: 1, count: true }).count, 1, "the brick is not counted");
    backToForecast(db, course(), periods, { date: "2027-01-11", period: 1 });
    read = plan(course);
    assert.deepEqual([reals(read, "2027-01-11|1"), ghosts(read, "2027-01-11|1")], ["CDI 1", "D"]);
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
    const { course, lp } = planned();
    setForecast(db, { forecastId: lp }, { firstSemester: reachedAt36([{ path: pages.rest }, "E"]), secondSemester: [] });
    const { entries } = takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    updateEntry(db, course(), periods, entries[0].id, { note: "up to Step 2" });
    const lesson = lessonsOfPlan(plan(course)).get("2027-01-11|1");
    assert.deepEqual([lesson.entries[0].name, lesson.entries[0].note, lesson.forecast], ["First REST Service 1", "up to Step 2", undefined]);
  });

  test("the forecast was rewritten: back to the forecast from Monday 2027-03-08 after a confirmation with the count; held lessons and notes stay", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: [], secondSemester: lessonsOf(["old1", "old2", "old3", "old4", "old5", "old6"]) });
    takeOver(db, course(), periods, { date: "2027-03-08", period: 5, upTo: true }, { at: at("2027-03-05") });
    addEntry(db, course(), periods, { date: "2027-03-01", period: 1, text: "before" });
    const second = setForecast(db, { forecastId: lp }, { firstSemester: [], secondSemester: lessonsOf(["new1", "new2", "new3"]) });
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
    updateCourse(db, course().id, { forecastId: null });
    assert.equal(keyOf(() => backToForecast(db, course(), periods, { date: "2027-03-08", period: 1 })), "exam.errors.plan.forecastOff");
  });

  test("held entries stay: not counted, still in their lesson, which shows no forecast; the lessons after it show it again", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["f1", "f2", "f3", "f4"]), secondSemester: [] });
    const monday = at("2026-12-14", "07:00");
    const a = addEntry(db, course(), periods, { date: "2026-12-14", period: 1, text: "A" });
    addEntry(db, course(), periods, { date: "2026-12-14", period: 1, text: "B" });
    for (const period of [4, 5]) addEntry(db, course(), periods, { date: "2026-12-14", period, text: `P${period}` });
    setEntryHeld(db, course(), periods, a.id, { held: true }, { username: "amaier", at: monday });
    assert.deepEqual(backToForecast(db, course(), periods, { date: "2026-12-14", period: 1, count: true }), { count: 3 });
    backToForecast(db, course(), periods, { date: "2026-12-14", period: 1 });
    const read = plan(course, monday);
    assert.deepEqual([reals(read, "2026-12-14|1"), ghosts(read, "2026-12-14|1")], ["A", "-"]);
    assert.deepEqual(["2026-12-14|4", "2026-12-14|5"].map((key) => [reals(read, key), ghosts(read, key)]), [["-", "f1"], ["-", "f2"]]);
  });
});

describe("a planned homework is shown and taken over as a homework (homework-from-lesson-plan)", () => {
  /** The plan up to Monday 2026-12-21; lesson 37 holds SSE Chat and the planned homework, lesson 40 the homework again for the correction. */
  function planned() {
    const made = school();
    setForecast(db, { forecastId: made.lp }, {
      firstSemester: reachedAt36(["D", "E", "F", "G", "H", "I", "J"]).map((lesson, index) =>
        index === 36 ? { entries: [{ path: pages.sse }, { path: pages.homework }] } : index === 39 ? { entries: [{ path: pages.homework, note: "Korrektur" }] } : lesson
      ),
      secondSemester: [],
    });
    for (const period of [1, 4]) addEntry(db, made.course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, made.course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    return made;
  }
  const homeworkOf = (course) => db.prepare("SELECT id FROM assessment WHERE course_id = ? AND kind = 'homework'").all(course().id).map((row) => row.id);

  test("shown as a planned hand-out brick with its due date, its planned due brick a week later; the correction is a page", () => {
    const { course } = planned();
    const read = plan(course);
    const lesson = lessonsOfPlan(read).get("2027-01-11|1");
    assert.deepEqual(lesson.forecast.map((entry) => [entry.name, entry.plannedHomework ?? null]), [
      ["SSE Chat", null],
      ["First Backend 3 - Queries", { path: pages.homework, title: "First Backend 3 - Queries", dueDate: "2027-01-18" }],
    ]);
    assert.deepEqual(lessonsOfPlan(read).get("2027-01-18|5").plannedDue, [{ forecastEntryId: lesson.forecast[1].forecastEntryId, path: pages.homework, title: "First Backend 3 - Queries", dueDate: "2027-01-18" }]);
    assert.equal(lessonsOfPlan(read).get("2027-01-18|4").plannedDue, undefined);
    // Lesson 40 shows the homework again for the correction: a page.
    assert.deepEqual(lessonsOfPlan(read).get("2027-01-18|1").forecast.map((entry) => [entry.name, entry.note, entry.plannedHomework ?? null]), [["First Backend 3 - Queries", "Korrektur", null]]);
    // The planned due brick counts as no entry: the lesson is still open.
    assert.deepEqual(lessonsOfPlan(read).get("2027-01-18|5").entries, []);
    // The students read it without a link.
    const student = studentPlan(read, { readable: new Set([pages.homework, pages.sse]) });
    const seen = new Map(student.weeks.flatMap((week) => week.lessons.filter(Boolean)).map((item) => [`${item.date}|${item.period}`, item]));
    assert.deepEqual(seen.get("2027-01-11|1").forecast[1].plannedHomework, { title: "First Backend 3 - Queries", dueDate: "2027-01-18" });
    assert.equal(seen.get("2027-01-11|1").forecast[1].href, null);
    assert.deepEqual(seen.get("2027-01-18|5").plannedDue, [{ title: "First Backend 3 - Queries", dueDate: "2027-01-18" }]);
  });

  test("taking over creates the homework with its bricks; Undo deletes it; back to the forecast keeps it", () => {
    const { course } = planned();
    const { answer, restore } = withPlanChange(db, course().id, () => takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday }));
    const [made] = homeworkOf(course);
    assert.deepEqual(answer.homework, [{ id: made, name: "First Backend 3 - Queries", dueDate: "2027-01-18" }]);
    const column = getColumn(db, made);
    assert.deepEqual([column.name, column.date, column.maxPoints, column.dueFollows, column.nameFromHandout], ["First Backend 3 - Queries", "2027-01-18", null, true, true]);
    assert.deepEqual([getHomeworkHandout(db, made).path, getHomeworkHandout(db, made).visibleFrom], [pages.homework, "2027-01-11"]);
    let read = plan(course);
    const lesson = lessonsOfPlan(read).get("2027-01-11|1");
    assert.deepEqual(lesson.entries.map((entry) => [entry.kind, entry.name, entry.role ?? null]), [["page", "SSE Chat", null], ["task", "First Backend 3 - Queries", "handout"]]);
    assert.deepEqual(lessonsOfPlan(read).get("2027-01-18|5").entries.map((entry) => [entry.kind, entry.role]), [["task", "due"]]);
    assert.equal(db.prepare("SELECT forecast_entry_id FROM plan_entry WHERE task_id = ? AND task_role = 'handout'").get(made).forecast_entry_id !== null, true);
    assert.equal(read.deviation.semesters[0].reached, 37);
    assert.equal([...lessonsOfPlan(read).values()].some((item) => item.forecast?.some((entry) => entry.plannedHomework) || item.plannedDue), false, "no planned homework any more");
    restore();
    read = plan(course);
    assert.deepEqual(homeworkOf(course), []);
    assert.equal(lessonsOfPlan(read).get("2027-01-11|1").forecast[1].plannedHomework.dueDate, "2027-01-18");
    // Taken over again, then back to the forecast from an earlier lesson: the homework and its bricks stay.
    takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    backToForecast(db, course(), periods, { date: "2026-12-21", period: 1 });
    read = plan(course);
    const [again] = homeworkOf(course);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM plan_entry WHERE task_id = ?").get(again).n, 2);
    assert.equal([...lessonsOfPlan(read).values()].some((item) => item.forecast?.some((entry) => entry.plannedHomework)), false, "not shown again");
  });

  test("Undo is refused once the homework has a result", () => {
    const { course, klass } = planned();
    addToRoster(db, klass.id, { username: "anna" });
    const { restore } = withPlanChange(db, course().id, () => takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday }));
    setResult(db, homeworkOf(course)[0], "anna", { percent: 80 });
    assert.equal(keyOf(restore), "exam.errors.undo.changed");
    assert.equal(homeworkOf(course).length, 1);
  });

  test("a homework created by hand with that page: no planned homework, the reached lesson unchanged", () => {
    const { course } = planned();
    const column = createColumn(db, course().id, { kind: "homework", name: "", date: "2027-02-01" });
    setHomeworkHandout(db, column.id, pages.homework, friday);
    const read = plan(course);
    assert.deepEqual(lessonsOfPlan(read).get("2027-01-11|1").forecast.map((entry) => entry.name), ["SSE Chat"]);
    assert.equal(read.deviation.semesters[0].reached, 36);
    const answer = takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    assert.deepEqual(answer.homework, []);
  });
});

describe("a planned homework's due element (homework-due-element-and-matching)", () => {
  beforeEach(() => usePlanPeriods(periods));
  afterEach(() => usePlanPeriods([]));

  /**
   * As for the planned homework above: lesson 37 holds SSE Chat and the
   * planned homework, lesson 40 the homework again for the correction, and
   * lesson `dueAt` (45: Monday 2027-01-25, period 5) its due element after a
   * text; 20 more lessons follow. Lessons 37 to 45 fall on 2027-01-11, -18
   * and -25, periods 1, 4, 5; the semester's lessons end before lesson 60.
   */
  function withDue(dueAt = 45) {
    const made = school();
    setForecast(db, { forecastId: made.lp }, {
      firstSemester: reachedAt36(["D", "E", "F", "G", "H", "I", "J", "K", "L", ...Array.from({ length: 20 }, (_, index) => `M${index + 1}`)]).map((lesson, index) =>
        index === 36
          ? { entries: [{ path: pages.sse }, { path: pages.homework }] }
          : index === 39
            ? { entries: [{ path: pages.homework, note: "Korrektur" }] }
            : index === dueAt - 1
              ? { entries: [...lesson.entries, { dueOf: pages.homework }] }
              : lesson
      ),
      secondSemester: [],
    });
    for (const period of [1, 4]) addEntry(db, made.course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, made.course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    return made;
  }
  const lessonsOfForecast = (lp) => getForecast(db, lp).semesters[0].lessons;
  const dueOf = (lp) => lessonsOfForecast(lp).flatMap((lesson) => lesson.entries).find((entry) => entry.kind === "due");
  const homeworkOf = (course) => db.prepare("SELECT id FROM assessment WHERE course_id = ? AND kind = 'homework'").all(course().id).map((row) => row.id);
  const dueEntryOf = (id) => db.prepare("SELECT due_entry_id FROM assessment WHERE id = ?").get(id).due_entry_id;
  const bricksIn = (read, key) => (lessonsOfPlan(read).get(key)?.entries ?? []).filter((entry) => entry.kind === "task").map((entry) => entry.role);
  const title = "First Backend 3 - Queries";

  test("set in a later lesson it reads as the due element; before its homework, twice or without one it is refused and nothing changes", () => {
    const { lp } = withDue();
    const lessons = lessonsOfForecast(lp);
    const due = lessons[44].entries[1];
    assert.deepEqual([due.kind, due.dueOf, due.title, due.path, due.note], ["due", pages.homework, title, undefined, null]);
    const before = getForecast(db, lp);
    const to = (index) => ({ lessonId: lessons[index].id });
    assert.equal(keyOf(() => moveForecast(db, lp, { kind: "entry", from: { id: due.id }, to: to(35) })), "exam.errors.forecast.dueBefore");
    assert.equal(keyOf(() => moveForecast(db, lp, { kind: "entry", from: { id: due.id }, to: to(36) })), "exam.errors.forecast.dueBefore", "not in the homework's own lesson");
    assert.equal(keyOf(() => moveForecast(db, lp, { kind: "lesson", from: to(44), to: to(29) })), "exam.errors.forecast.dueBefore");
    assert.equal(keyOf(() => addForecastEntry(db, lessons[43].id, { dueOf: pages.homework })), "exam.errors.forecast.dueTwice");
    assert.equal(keyOf(() => addForecastEntry(db, lessons[43].id, { dueOf: pages.sse })), "exam.errors.forecast.dueWithoutHomework");
    assert.equal(keyOf(() => updateForecastEntry(db, due.id, { note: "bring it" })), "exam.errors.forecast.dueNote");
    assert.deepEqual(getForecast(db, lp), before, "nothing changed");
    // Moved like any entry, behind its homework.
    moveForecast(db, lp, { kind: "entry", from: { id: due.id }, to: to(41) });
    assert.deepEqual(lessonsOfForecast(lp)[41].entries.map((entry) => entry.kind), ["text", "due"]);
  });

  test("written as a whole or by operations: refused at its entry or operation with nothing stored", () => {
    const { lp } = withDue();
    const before = getForecast(db, lp);
    let error;
    try {
      setForecast(db, { forecastId: lp }, { firstSemester: [{ entries: [{ dueOf: pages.homework }] }, { entries: [{ path: pages.homework }] }], secondSemester: [] });
    } catch (caught) {
      error = caught;
    }
    assert.equal(error.key, "exam.errors.forecast.dueBefore");
    assert.deepEqual(error.problems.map((problem) => problem.field), ["firstSemester[0].entries[0]"]);
    assert.deepEqual(getForecast(db, lp), before);
    const refused = (operations) => {
      try {
        editForecast(db, lp, operations);
      } catch (caught) {
        return caught.problems.map((problem) => [problem.field, problem.key]);
      }
      return null;
    };
    assert.deepEqual(refused([{ op: "add", semester: 1, lesson: 44, dueOf: pages.homework }]), [["operations[0]", "exam.errors.forecast.dueTwice"]]);
    // In the second semester there is no planned homework before it.
    assert.deepEqual(refused([{ op: "addLesson", semester: 2 }, { op: "remove", entryId: dueOf(lp).id }, { op: "add", semester: 2, lesson: 1, dueOf: pages.homework }]), [["operations[2]", "exam.errors.forecast.dueBefore"]]);
    assert.deepEqual(getForecast(db, lp), before);
    editForecast(db, lp, [{ op: "remove", entryId: dueOf(lp).id }, { op: "add", semester: 1, lesson: 43, dueOf: pages.homework }]);
    assert.deepEqual(lessonsOfForecast(lp)[42].entries.map((entry) => entry.kind), ["text", "due"]);
  });

  test("removing the planned homework's page takes its due element along; a copy keeps it with its original", () => {
    const { lp } = withDue();
    const due = dueOf(lp);
    const copy = copyForecast(db, lp, { name: "WMC 4 B" });
    const copied = copy.semesters[0].lessons[44].entries[1];
    assert.deepEqual([copied.kind, copied.dueOf, copied.originId], ["due", pages.homework, due.id]);
    // The correction's page is no planned homework: its removal keeps the due element.
    removeForecastEntry(db, lessonsOfForecast(lp)[39].entries[0].id);
    assert.equal(dueOf(lp).id, due.id);
    assert.deepEqual(removeForecastEntry(db, lessonsOfForecast(lp)[36].entries[1].id).dueRemoved, [due.id]);
    assert.equal(dueOf(lp), undefined);
    assert.deepEqual(lessonsOfForecast(lp)[44].entries.map((entry) => entry.text), ["L"]);
    // A lesson removed with its planned homework takes it along too.
    editForecast(db, copy.id, [{ op: "removeLesson", semester: 1, lesson: 37 }]);
    assert.equal(getForecast(db, copy.id).semesters[0].lessons.flatMap((lesson) => lesson.entries).some((entry) => entry.kind === "due"), false);
  });

  test("the planned due brick stands in the due lesson, a week later stands nothing; the students read it without a link", () => {
    const { course } = withDue();
    const read = plan(course);
    assert.deepEqual(lessonsOfPlan(read).get("2027-01-11|1").forecast[1].plannedHomework, { path: pages.homework, title, dueDate: "2027-01-25" });
    const dueLesson = lessonsOfPlan(read).get("2027-01-25|5");
    assert.deepEqual(dueLesson.forecast.map((entry) => [entry.kind, entry.text ?? entry.title, entry.dueDate ?? null]), [["text", "L", null], ["due", title, "2027-01-25"]]);
    assert.equal(dueLesson.forecast[1].dueOf, pages.homework);
    assert.equal([...lessonsOfPlan(read).values()].some((lesson) => lesson.plannedDue), false, "no planned due brick a week later");
    assert.equal(read.weeks.some((week) => week.plannedDue.length > 0), false);
    const student = studentPlan(read, { readable: new Set([pages.homework]) });
    const seen = new Map(student.weeks.flatMap((week) => week.lessons.filter(Boolean)).map((item) => [`${item.date}|${item.period}`, item]));
    assert.deepEqual(seen.get("2027-01-25|5").forecast[1], { kind: "due", title, dueDate: "2027-01-25" });
  });

  test("a due element beyond the semester's lessons: the planned due brick a week after the hand-out lesson, as without one", () => {
    const { course } = withDue(60);
    const read = plan(course);
    assert.equal(lessonsOfPlan(read).get("2027-01-11|1").forecast[1].plannedHomework.dueDate, "2027-01-18");
    assert.equal(lessonsOfPlan(read).get("2027-01-18|5").plannedDue[0].dueDate, "2027-01-18");
  });

  test("taken over it follows its due lesson: a cancelled day moves it, the due lesson taken over fixes it, Undo brings it back", () => {
    const { course, year, lp } = withDue();
    takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    const [id] = homeworkOf(course);
    assert.deepEqual([getColumn(db, id).date, getColumn(db, id).dueFollows], ["2027-01-25", true]);
    assert.equal(dueEntryOf(id), dueOf(lp).id);
    let read = plan(course);
    assert.deepEqual(bricksIn(read, "2027-01-25|5"), ["due"]);
    assert.equal(lessonsOfPlan(read).get("2027-01-25|5").forecast.find((entry) => entry.kind === "due").taskId, id);
    // The lessons of 2027-01-18 cancelled: lesson 45 falls on 2027-02-01.
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2027-01-18", off: true, label: "Ski course" }, periods);
    read = plan(course);
    assert.equal(getColumn(db, id).date, "2027-02-01");
    assert.deepEqual(bricksIn(read, "2027-02-01|5"), ["due"]);
    assert.deepEqual(bricksIn(read, "2027-01-25|5"), []);
    // The due lesson taken over: the date is fixed and the due element covered.
    const { answer, restore } = withPlanChange(db, course().id, () => takeOver(db, course(), periods, { date: "2027-02-01", period: 5 }, { at: friday }));
    assert.deepEqual(answer.dueFixed, [{ id, name: title, dueDate: "2027-02-01" }]);
    assert.deepEqual([getColumn(db, id).date, getColumn(db, id).dueFollows], ["2027-02-01", false]);
    read = plan(course);
    assert.deepEqual(lessonsOfPlan(read).get("2027-02-01|5").entries.map((entry) => entry.text ?? entry.role), ["L", "due"]);
    assert.equal(read.deviation.semesters[0].reached, 45);
    restore();
    assert.deepEqual([getColumn(db, id).date, getColumn(db, id).dueFollows, dueEntryOf(id)], ["2027-02-01", true, dueOf(lp).id]);
    // Taken over again, a later cancelled day no longer moves it.
    takeOver(db, course(), periods, { date: "2027-02-01", period: 5 }, { at: friday });
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2027-01-25", off: true, label: "Conference" }, periods);
    plan(course);
    assert.equal(getColumn(db, id).date, "2027-02-01");
  });

  test("a typed date stays; emptied it follows the due lesson again; the due element removed keeps the date, then the hand-out day + 7 days", () => {
    const { course, year, lp } = withDue();
    takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    const [id] = homeworkOf(course);
    updateColumn(db, id, { date: "2027-01-29" });
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2027-01-18", off: true, label: "Ski course" }, periods);
    plan(course);
    assert.deepEqual([getColumn(db, id).date, getColumn(db, id).dueFollows], ["2027-01-29", false]);
    updateColumn(db, id, { date: "" });
    assert.deepEqual([getColumn(db, id).date, getColumn(db, id).dueFollows], ["2027-02-01", true]);
    removeForecastEntry(db, dueOf(lp).id);
    plan(course);
    assert.deepEqual([getColumn(db, id).date, dueEntryOf(id)], ["2027-02-01", null]);
    setHomeworkVisibleFrom(db, id, "2027-01-12");
    assert.equal(getColumn(db, id).date, "2027-01-19");
  });

  test("dragging the hand-out brick moves the hand-out day and leaves a due date that follows its lesson", () => {
    const { course } = withDue();
    takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    const [id] = homeworkOf(course);
    const brick = db.prepare("SELECT id FROM plan_entry WHERE task_id = ? AND task_role = 'handout'").get(id).id;
    movePlan(db, course(), periods, { kind: "entry", from: { id: brick }, to: { date: "2027-01-18", period: 1 } }, { at: friday });
    plan(course);
    assert.deepEqual([getHomeworkHandout(db, id).visibleFrom, getColumn(db, id).date, getColumn(db, id).dueFollows], ["2027-01-18", "2027-01-25", true]);
    // Behind the due lesson: due 7 days later, following the hand-out day from then on (brick-sets-date D2).
    movePlan(db, course(), periods, { kind: "entry", from: { id: brick }, to: { date: "2027-02-01", period: 1 } }, { at: friday });
    plan(course);
    plan(course);
    assert.deepEqual([getHomeworkHandout(db, id).visibleFrom, getColumn(db, id).date, getColumn(db, id).dueFollows, dueEntryOf(id)], ["2027-02-01", "2027-02-08", true, null]);
  });

  test("a push leaves a due date to its due lesson, its due brick with it; dragged, the due brick sets it", () => {
    const { course } = withDue();
    takeOver(db, course(), periods, { date: "2027-01-11", period: 1 }, { at: friday });
    const [id] = homeworkOf(course);
    const due = () => db.prepare("SELECT id, date, period FROM plan_entry WHERE task_id = ? AND task_role = 'due'").get(id);
    const moved = [];
    shiftPlan(db, course(), periods, { from: { date: "2027-01-25", period: 5 }, direction: "push" }, { at: friday, moved });
    plan(course);
    assert.deepEqual([getColumn(db, id).date, getColumn(db, id).dueFollows, dueEntryOf(id) !== null, due().date], ["2027-01-25", true, true, "2027-01-25"]);
    assert.deepEqual(moved, []);
    movePlan(db, course(), periods, { kind: "entry", from: { id: due().id }, to: { date: "2027-02-01", period: 4 } }, { at: friday });
    plan(course);
    assert.deepEqual([getColumn(db, id).date, getColumn(db, id).dueFollows, due().date, due().period], ["2027-02-01", false, "2027-02-01", 4]);
  });

  test("over the lesson log as a whole: the due element is taken with its homework only", () => {
    const { course, lp } = withDue();
    const lessons = lessonsOfForecast(lp);
    const [planned, due] = [lessons[36].entries[1], lessons[44].entries[1]];
    const refused = (fn) => {
      try {
        fn();
      } catch (error) {
        return error.problems?.map((problem) => [problem.field, problem.key]) ?? error.key;
      }
      return null;
    };
    assert.deepEqual(refused(() => setLessonPlan(db, course(), periods, { lessons: [{ date: "2027-01-25", period: 5, entries: [{ lessonPlanEntryId: due.id }] }] }, { username: "amaier", at: friday })), [
      ["lessons[0].entries[0].lessonPlanEntryId", "exam.errors.plan.dueWithoutHomework"],
    ]);
    // With its planned homework in the same call: created, due on the due lesson's date, fixed there.
    const answer = setLessonPlan(db, course(), periods, {
      lessons: [
        { date: "2027-01-11", period: 1, entries: [{ path: pages.sse }, { lessonPlanEntryId: planned.id }] },
        { date: "2027-01-25", period: 5, entries: [{ lessonPlanEntryId: due.id }] },
      ],
    }, { username: "amaier", at: friday });
    const [id] = homeworkOf(course);
    assert.deepEqual(answer.homework, [{ id, name: title, dueDate: "2027-01-25" }]);
    assert.deepEqual([getColumn(db, id).date, getColumn(db, id).dueFollows], ["2027-01-25", false]);
    assert.deepEqual(bricksIn(plan(course), "2027-01-25|5"), ["due"]);
  });
});

describe("a planned homework is matched to an old homework column without a handout (homework-due-element-and-matching D6)", () => {
  beforeEach(() => usePlanPeriods(periods));
  afterEach(() => usePlanPeriods([]));

  /** The planned homework in lesson 37 (2027-01-11, period 1), and three homework columns: two without a handout, one with. */
  function oldColumns() {
    const made = school();
    setForecast(db, { forecastId: made.lp }, { firstSemester: reachedAt36(["D"]).map((lesson, index) => (index === 36 ? { entries: [{ path: pages.homework }] } : lesson)), secondSemester: [] });
    for (const period of [1, 4]) addEntry(db, made.course(), periods, { date: "2026-12-21", period, text: "x" });
    addEntry(db, made.course(), periods, { date: "2026-12-21", period: 5, path: pages.queries });
    const other = createColumn(db, made.course().id, { kind: "homework", name: "SSE Chat", date: "2026-11-02" });
    const match = createColumn(db, made.course().id, { kind: "homework", name: "First Backend 3 – Queries", date: "2026-12-07" });
    const handedOut = createColumn(db, made.course().id, { kind: "homework", name: "Compose", date: "2026-10-05" });
    setHomeworkHandout(db, handedOut.id, pages.compose, friday);
    return { ...made, other, match, handedOut };
  }
  const plannedShown = (course) => [...lessonsOfPlan(plan(course)).values()].some((lesson) => lesson.forecast?.some((entry) => entry.plannedHomework));

  test("the columns without a handout, the matching one first and marked; choosing it gives it the page, the planned homework goes, Undo brings both back", () => {
    const { course, other, match } = oldColumns();
    assert.deepEqual(homeworkWithoutHandout(db, course(), { path: pages.homework }), [
      { columnId: match.id, name: "First Backend 3 – Queries", dueDate: "2026-12-07", matches: true },
      { columnId: other.id, name: "SSE Chat", dueDate: "2026-11-02", matches: false },
    ]);
    const { answer, restore } = matchHomework(db, course(), periods, { path: pages.homework, columnId: match.id }, { at: friday });
    assert.deepEqual(answer, { columnId: match.id, name: "First Backend 3 – Queries", path: pages.homework, dueDate: "2026-12-07" });
    assert.equal(getHomeworkHandout(db, match.id).path, pages.homework);
    assert.deepEqual([getColumn(db, match.id).name, getColumn(db, match.id).date], ["First Backend 3 – Queries", "2026-12-07"]);
    assert.equal(plannedShown(course), false, "the planned homework is gone");
    assert.deepEqual(homeworkWithoutHandout(db, course(), { path: pages.homework }).map((column) => column.columnId), [other.id]);
    restore();
    assert.equal(getHomeworkHandout(db, match.id).path, null);
    assert.equal(plannedShown(course), true, "and back");
  });

  test("refused: another course's column, a column with a handout, a page that is no planned homework, a closed year; Undo after another handout", () => {
    const { course, klass, match, handedOut } = oldColumns();
    const elsewhere = createCourse(db, klass.id, { subject: "POSE" });
    const foreign = createColumn(db, elsewhere.id, { kind: "homework", name: "First Backend 3 - Queries", date: "2026-12-07" });
    const refused = (input) => keyOf(() => matchHomework(db, course(), periods, input, { at: friday }));
    assert.equal(refused({ path: pages.homework, columnId: foreign.id }), "exam.errors.gradebook.noColumn");
    assert.equal(refused({ path: pages.homework, columnId: handedOut.id }), "exam.errors.plan.matchHasHandout");
    assert.equal(refused({ path: pages.sse, columnId: match.id }), "exam.errors.plan.notPlannedHomework");
    assert.equal(getHomeworkHandout(db, match.id).path, null, "nothing changed");
    const { restore } = matchHomework(db, course(), periods, { path: pages.homework, columnId: match.id }, { at: friday });
    setHomeworkHandout(db, match.id, pages.sse, friday);
    assert.equal(keyOf(restore), "exam.errors.undo.changed");
    assert.equal(keyOf(() => matchHomework(db, { ...course(), year: { ...course().year, closed: true } }, periods, { path: pages.homework, columnId: match.id })), "exam.errors.years.closed");
  });
});

describe("the plan tells how far the class is from the forecast", () => {
  test("behind, on course and ahead: the lessons that took place against the forecast lesson reached", () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["probe"]), secondSemester: [] });
    const { tookPlace } = plan(course).deviation;
    assert.ok(tookPlace > 20, `${tookPlace} lessons took place before 2026-12-18`);
    const reachedAt = (number) => lessonsOf([...Array.from({ length: number - 1 }, () => null), { path: pages.queries }, "next"]);
    addEntry(db, course(), periods, { date: "2026-12-14", period: 1, path: pages.queries });
    for (const [number, behind] of [[tookPlace - 2, 2], [tookPlace, 0], [tookPlace + 3, -3]]) {
      setForecast(db, { forecastId: lp }, { firstSemester: reachedAt(number), secondSemester: [] });
      const { deviation } = plan(course);
      assert.deepEqual([deviation.reached, deviation.behind], [number, behind]);
    }
    // Students are told nothing of it; neither is a course without the forecast.
    assert.equal("deviation" in studentPlan(plan(course), {}), false);
    updateCourse(db, course().id, { forecastId: null });
    assert.equal(plan(course).deviation, null);
  });
});

describe("a teacher is warned about an unprepared lesson", () => {
  test("only the forecast, taken over; a text is enough; a dead page; a test; beyond a week", async () => {
    const { course, lp } = school();
    setForecast(db, { forecastId: lp }, { firstSemester: lessonsOf(["D", "E", "F", "G"]), secondSemester: [] });
    const next = () => nextLessonOf(db, course(), "amaier", friday, periods);
    assert.deepEqual([next().date, next().period, next().warning, next().forecast.map((entry) => entry.text).join()], ["2026-12-21", 1, null, "D"]);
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
    updateCourse(db, course().id, { forecastId: null });
    assert.equal(next().warning, "nothing");
    sitting(course, "2026-12-21", "08:00", "08:50");
    assert.equal(next().warning, null, "a test");
    const tuesday = nextLessonOf(db, course(), "mhuber", at("2026-12-22"), periods);
    assert.deepEqual([tuesday.date, tuesday.warning], ["2027-01-11", null]);
    // The predicate alone.
    assert.equal(unprepared({ cancelled: true, entries: [], sittings: [] }), null);
    assert.equal(unprepared({ entries: [{ kind: "text", text: "Revision", held: true }], sittings: [] }), null, "a held entry is an entry");
  });
});

describe("migration 048: the curriculum's forecast becomes its first named forecast", () => {
  test("lessons and entries keep their ids, both switched-on courses point to it, a curriculum without lessons gets none", () => {
    const dbPath = path.join(dir, "at-047.sqlite");
    const old = new DatabaseSync(dbPath);
    try {
      old.exec("PRAGMA foreign_keys = ON");
      migrate(old, dbPath, readMigrations().slice(0, 47));
      const closed = createYear(old, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-03" });
      const open = createYear(old, year2026);
      const wmc = createCurriculum(old, { name: "WMC 4" });
      const empty = createCurriculum(old, { name: "POSE 3" });
      old.prepare("UPDATE curriculum SET forecast_per_week = 2 WHERE id = ?").run(wmc.id);
      const on = createCourse(old, createClass(old, open.id, { name: "4BHIF" }).id, { subject: "WMC" });
      const off = createCourse(old, createClass(old, open.id, { name: "4AHIF" }).id, { subject: "WMC" });
      const before = createCourse(old, createClass(old, closed.id, { name: "3BHIF" }).id, { subject: "WMC" });
      old.prepare("UPDATE course SET curriculum_id = ?, forecast = 1 WHERE id IN (?, ?)").run(wmc.id, on.id, before.id);
      old.prepare("UPDATE course SET curriculum_id = ? WHERE id = ?").run(wmc.id, off.id);
      const lesson = (semester, position) => Number(old.prepare("INSERT INTO forecast_lesson (curriculum_id, semester, position) VALUES (?, ?, ?)").run(wmc.id, semester, position).lastInsertRowid);
      const lessons = [lesson(1, 0), lesson(1, 1), lesson(2, 0)];
      // The last lesson was removed again: its id is never given out twice.
      const gone = lesson(2, 1);
      old.prepare("DELETE FROM forecast_lesson WHERE id = ?").run(gone);
      const entry = (lessonId, text) => Number(old.prepare("INSERT INTO forecast_entry (lesson_id, position, text) VALUES (?, 0, ?)").run(lessonId, text).lastInsertRowid);
      const entries = [entry(lessons[0], "A"), entry(lessons[1], "Test 1"), entry(lessons[2], "S")];
      setCurrentYear(old, open.id);
      closeYear(old, closed.id, "2026-08-01");

      assert.deepEqual(migrate(old, dbPath, readMigrations()), { from: 47, to: readMigrations().length });
      const forecasts = old.prepare("SELECT * FROM forecast ORDER BY id").all().map((row) => ({ ...row }));
      assert.deepEqual(forecasts.map((row) => [row.curriculum_id, row.name, row.per_week]), [[wmc.id, "WMC 4", 2]]);
      const [forecast] = forecasts;
      assert.deepEqual(old.prepare("SELECT id, forecast_id FROM forecast_lesson ORDER BY id").all().map((row) => [row.id, row.forecast_id]), lessons.map((id) => [id, forecast.id]));
      assert.deepEqual(old.prepare("SELECT id, lesson_id, origin_id FROM forecast_entry ORDER BY id").all().map((row) => [row.id, row.lesson_id, row.origin_id]), entries.map((id, index) => [id, lessons[index], null]));
      assert.deepEqual(old.prepare("SELECT id, forecast_id FROM course ORDER BY id").all().map((row) => [row.id, row.forecast_id]), [[on.id, forecast.id], [off.id, null], [before.id, forecast.id]]);
      assert.equal(getForecast(old, forecast.id).semesters[0].lessons.length, 2);
      assert.deepEqual(getCourse(old, on.id).forecast, { id: forecast.id, name: "WMC 4", grade: 4 });
      assert.equal(getCurriculum(old, empty.id).forecasts.length, 0);
      assert.ok(old.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'forecast_lesson'").get().seq >= gone, "the counter went on");
      assert.equal(old.prepare("PRAGMA table_info(course)").all().some((column) => column.name === "forecast"), false);
      assert.equal(old.prepare("PRAGMA table_info(curriculum)").all().some((column) => column.name === "forecast_per_week"), false);
      // The closed year's trigger is back.
      assert.throws(() => old.prepare("UPDATE course SET forecast_id = NULL WHERE id = ?").run(before.id), /school year closed/);
    } finally {
      old.close();
    }
  });
});

describe("migration 054: due elements and homework that follow them", () => {
  test("existing entries and columns keep what they were: no due element, no homework following one", () => {
    const dbPath = path.join(dir, "at-053.sqlite");
    const old = new DatabaseSync(dbPath);
    try {
      old.exec("PRAGMA foreign_keys = ON");
      migrate(old, dbPath, readMigrations().slice(0, 53));
      const year = createYear(old, year2026);
      const course = createCourse(old, createClass(old, year.id, { name: "4BHIF" }).id, { subject: "WMC" });
      const curriculum = createCurriculum(old, { name: "WMC 4" });
      const forecast = Number(old.prepare("INSERT INTO forecast (curriculum_id, name) VALUES (?, 'WMC 4')").run(curriculum.id).lastInsertRowid);
      const lesson = Number(old.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, 1, 0)").run(forecast).lastInsertRowid);
      old.prepare("INSERT INTO forecast_entry (lesson_id, position, path) VALUES (?, 0, ?)").run(lesson, pages.homework);
      old.prepare("INSERT INTO assessment (course_id, kind, name, held_on, created_at, due_follows) VALUES (?, 'homework', 'HÜ 1', '2026-10-05', 'x', 1)").run(course.id);
      assert.deepEqual(migrate(old, dbPath, readMigrations()), { from: 53, to: readMigrations().length });
      assert.deepEqual(old.prepare("SELECT path, role FROM forecast_entry").all().map((row) => ({ ...row })), [{ path: pages.homework, role: null }]);
      assert.deepEqual(old.prepare("SELECT due_follows, due_entry_id FROM assessment").all().map((row) => ({ ...row })), [{ due_follows: 1, due_entry_id: null }]);
      assert.equal(getForecast(old, forecast).semesters[0].lessons[0].entries[0].kind, "page");
      assert.throws(() => old.prepare("UPDATE forecast_entry SET role = 'handout'").run(), /CHECK constraint failed/);
    } finally {
      old.close();
    }
  });
});
