/**
 * A grading scale per course (`gradebook`, mcp-write-tools D3-D5): the
 * upgrade copies the global scale into every course and changes no grade,
 * two courses on different scales grade the same fraction differently in
 * every place a grade is computed - the sheet, the live view of an offline
 * test, the grade after submission and the correction of a test on paper -,
 * a course copied into the next year takes its scale along, and a closed
 * year's scale stays as it is.
 *
 * No browser: the services over a fresh database. The routes are in
 * `test/exam.test.js` and `test/exam-class-scope.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, afterEach, before, describe, test } from "node:test";

import { asRefusal, closeYear, ConflictError, copyCourse, createClass, createCourse, createYear, setCurrentYear } from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { courseColumns, courseOverview, createColumn, defaultScale, readScale, readTestScale, setResult, studentRecord, updateColumn, updateScale } from "../exam/gradebook.js";
import { createOfflineTest, createSitting } from "../exam/tests.js";
import { liveSnapshot } from "../exam/live.js";
import { resultView } from "../exam/attempts.js";
import { scanFiles } from "../obsidian.js";

const temporaryDirs = [];
const openDatabases = [];
let corpus;

// A handout for the offline tests, in a corpus of the check's own.
before(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-scale-corpus-"));
  fs.mkdirSync(path.join(corpus, "WMC"));
  fs.writeFileSync(path.join(corpus, "WMC", "LT1-A.md"), "@@@ teacher\n# Long test A\n");
  const log = console.log;
  console.log = () => {};
  try {
    await scanFiles("md/", corpus);
  } finally {
    console.log = log;
  }
});
after(() => fs.rmSync(corpus, { recursive: true, force: true }));

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-scale-"));
  temporaryDirs.push(dir);
  return path.join(dir, "exam.sqlite");
}

const thresholds = (scale) => scale.map((row) => [row.grade, row.minPercent]);
const inMinutes = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();

/** Two courses of one class, `anna` and `ben` on its roster; course A on 87/74/62/50, course B on the default. */
function twoCourses() {
  const { db } = openDatabase(temporaryPath());
  openDatabases.push(db);
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
  const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
  const a = createCourse(db, klass.id, { subject: "WMC", language: "de" });
  const b = createCourse(db, klass.id, { subject: "POS", language: "de" });
  updateScale(db, a.id, { 1: 87, 2: 74, 3: 62, 4: 50 });
  return { db, year, klass, a, b };
}

describe("the upgrade to a scale per course", () => {
  test("gives every course the global scale as it stood, and changes no grade", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 29));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }] });
    const courses = [createCourse(db, klass.id, { subject: "WMC" }), createCourse(db, klass.id, { subject: "POS" })];
    db.exec("UPDATE grading_scale SET min_percent = CASE grade WHEN 1 THEN 85 WHEN 2 THEN 70 WHEN 3 THEN 60 WHEN 4 THEN 50 ELSE 0 END");
    for (const course of courses) {
      const column = createColumn(db, course.id, { kind: "test", date: "2026-11-03", maxPoints: 100 });
      setResult(db, column.id, "anna", { points: 72 });
    }
    const before = courses.map((course) => studentRecord(db, course.id, "anna").semesters);

    assert.deepEqual(migrate(db, dbPath, readMigrations()), { from: 29, to: readMigrations().length });
    for (const [index, course] of courses.entries()) {
      assert.deepEqual(thresholds(readScale(db, course.id)), [[1, 85], [2, 70], [3, 60], [4, 50], [5, 0]], `${course.subject} has the global scale`);
      assert.deepEqual(studentRecord(db, course.id, "anna").semesters, before[index], `no grade of ${course.subject} changed`);
    }
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'grading_scale'").get(), undefined, "the global scale is gone");
  });
});

describe("two courses on different scales", () => {
  test("a new course starts on the default, and a change moves its own grades only", () => {
    const { db, klass, a, b } = twoCourses();
    assert.deepEqual(readScale(db, b.id), defaultScale);
    assert.deepEqual(thresholds(createCourse(db, klass.id, { subject: "NVS" }) && readScale(db, b.id + 1)), thresholds(defaultScale));
    assert.deepEqual(thresholds(readScale(db, a.id)), [[1, 87], [2, 74], [3, 62], [4, 50], [5, 0]]);
    assert.throws(() => readScale(db), /course/, "a caller without its course fails loudly");
  });

  test("the sheet grades 74.5 % as a 2 in course A and a 3 in course B", () => {
    const { db, a, b } = twoCourses();
    const graded = new Map();
    for (const course of [a, b]) {
      const column = createColumn(db, course.id, { kind: "test", date: "2026-11-03", maxPoints: 200 });
      setResult(db, column.id, "anna", { points: 149 });
      graded.set(course.id, studentRecord(db, course.id, "anna").entries.find((entry) => entry.columnId === column.id).grade);
    }
    assert.deepEqual([graded.get(a.id), graded.get(b.id)], [2, 3]);
    assert.deepEqual(thresholds(courseOverview(db, a.id, "ws").scale), [[1, 87], [2, 74], [3, 62], [4, 50], [5, 0]], "the sheet carries its course's scale");
  });

  test("the live view, the grade after submission and the correction of a test on paper use their course's scale", () => {
    const { db, a, b } = twoCourses();
    const grades = new Map();
    for (const course of [a, b]) {
      const offline = createOfflineTest(db, course.id, { name: "Langtest", durationMinutes: 100, gradebookKind: "test", handoutA: "WMC/LT1-A.md" });
      const sitting = createSitting(db, offline.id, { opensAt: inMinutes(30) });
      const column = courseColumns(db, course.id).find((candidate) => candidate.testId === offline.id);
      updateColumn(db, column.id, { maxPoints: 200 });
      setResult(db, column.id, "anna", { points: 149 });
      const live = liveSnapshot(db, sitting.id).participants.find((participant) => participant.username === "anna").grade;
      // What a submitted attempt of a test of this course shows its student.
      const submitted = resultView(db, { score: 745, question_count: 1000, test_id: offline.id }).grade;
      grades.set(course.id, { live, submitted, paper: thresholds(readTestScale(db, offline.id)) });
    }
    assert.deepEqual(grades.get(a.id), { live: 2, submitted: 2, paper: [[1, 87], [2, 74], [3, 62], [4, 50], [5, 0]] });
    assert.deepEqual(grades.get(b.id), { live: 3, submitted: 3, paper: thresholds(defaultScale) });
  });
});

describe("the scale across school years", () => {
  test("a course copied into the next year takes its scale along", () => {
    const { db, a } = twoCourses();
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-01" });
    const klass = createClass(db, next.id, { name: "5bhif", students: [{ username: "anna" }] });
    const copy = copyCourse(db, a.id, klass.id);
    assert.deepEqual(thresholds(readScale(db, copy.id)), [[1, 87], [2, 74], [3, 62], [4, 50], [5, 0]]);
    updateScale(db, copy.id, { 1: 90, 2: 80, 3: 70, 4: 60 });
    assert.deepEqual(thresholds(readScale(db, a.id)), [[1, 87], [2, 74], [3, 62], [4, 50], [5, 0]], "the original keeps its own");
  });

  test("a closed year's scale cannot be changed", () => {
    const { db, year, a } = twoCourses();
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-01" });
    setCurrentYear(db, next.id);
    closeYear(db, year.id, "2027-08-01");
    let refused = null;
    try {
      updateScale(db, a.id, { 1: 90, 2: 80, 3: 70, 4: 60 });
    } catch (error) {
      refused = asRefusal(error);
    }
    assert.ok(refused instanceof ConflictError, "refused as a closed year");
    assert.deepEqual(thresholds(readScale(db, a.id)), [[1, 87], [2, 74], [3, 62], [4, 50], [5, 0]], "unchanged");
  });
});
