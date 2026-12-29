/**
 * The gradebook (`gradebook`, `gradebook-sheet`, `year-grade`), unit by unit:
 * the pure grading functions, then the migration of entries into columns,
 * columns and their results, overrides, the course's sheet, the year grade and
 * a student's own results against a database.
 *
 * No browser, no login, no server: every database lives in a temporary
 * directory created and removed by the check that uses it. The same behaviour
 * against a running instance is `test/exam.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, test } from "node:test";

import { addToRoster, asRefusal, closeYear, ConflictError, createClass, createCourse, createYear, InvalidInputError, NotFoundError, removeFromRoster, setCurrentYear, updateCourse } from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import {
  applyResults,
  courseColumns,
  courseOverview,
  createColumn,
  deleteColumn,
  deleteNote,
  deleteResult,
  evaluateColumn,
  findCourse,
  getColumn,
  readScale,
  releaseKinds,
  resultsOf,
  semesterToday,
  setColumnRelease,
  setNote,
  setOnlineWeight,
  setResult,
  setSemesterGrade,
  studentRecord,
  updateColumn,
  updateScale,
} from "../exam/gradebook.js";
import {
  bandMidpoint,
  categoryFractions,
  entryCategory,
  entriesOfSemester,
  gradeCategories,
  gradeFor,
  gradeFraction,
  proposal,
  semesterOf,
  weightedMean,
  yearProposal,
} from "../exam/grading.js";
import { getTest, setAttendance, setRelease } from "../exam/tests.js";

const temporaryDirs = [];
const openDatabases = [];

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-gradebook-"));
  temporaryDirs.push(dir);
  return path.join(dir, "exam.sqlite");
}

function freshDatabase() {
  const { db } = openDatabase(temporaryPath());
  openDatabases.push(db);
  return db;
}

const seededScale = [
  { grade: 1, minPercent: 88 },
  { grade: 2, minPercent: 75 },
  { grade: 3, minPercent: 63 },
  { grade: 4, minPercent: 50 },
  { grade: 5, minPercent: 0 },
];

const year = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const weights = { onlineTests: 40, manualTests: 30, shortTests: 0, presentations: 0, projects: 0, participation: 15, homework: 15 };

const close = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? "the fraction"} is ${actual}, not ${expected}`);

describe("grading functions", () => {
  test("a fraction maps to the best grade whose threshold it reaches", () => {
    assert.equal(gradeFor(0.88, seededScale), 1);
    assert.equal(gradeFor(0.75, seededScale), 2, "exactly on the threshold gets the better grade");
    assert.equal(gradeFor(0.7499, seededScale), 3, "just below does not");
    assert.equal(gradeFor(0.63, seededScale), 3);
    assert.equal(gradeFor(0.5, seededScale), 4);
    assert.equal(gradeFor(0.4999, seededScale), 5);
    assert.equal(gradeFor(0, seededScale), 5);
    assert.equal(gradeFor(1, seededScale), 1);
  });

  test("a threshold is compared after rounding to four decimal places", () => {
    assert.equal(gradeFor(0.7499999999, seededScale), 2, "0.75 computed with a rounding error is not demoted");
    assert.equal(gradeFor(0.74994, seededScale), 3, "0.7499 is still below");
    assert.equal(gradeFor(0.1 + 0.2 + 0.45, seededScale), 2, "0.75000000000000001 and friends");
  });

  test("a category's fraction is the mean of its entries, and an empty category is absent", () => {
    const fractions = categoryFractions([
      { category: "manualTests", value: 0.5 },
      { category: "manualTests", value: 1 },
      { category: "participation", value: 1 },
    ]);
    assert.deepEqual(fractions, {
      manualTests: { fraction: 0.75, count: 2 },
      participation: { fraction: 1, count: 1 },
    });
  });

  test("a column's weight weighs its entries within the category: 90 % homework makes 0.763, not 0.75", () => {
    const fractions = categoryFractions([
      { category: "homework", value: 1, weight: 100 },
      { category: "homework", value: 0.5, weight: 90 },
    ]);
    close(fractions.homework.fraction, (1 * 100 + 0.5 * 90) / 190);
    assert.equal(fractions.homework.fraction.toFixed(3), "0.763");
    assert.equal(fractions.homework.count, 2, "the count stays the number of entries");
  });

  test("every column at 100 %, or without a weight, gives the plain mean", () => {
    const plain = categoryFractions([
      { category: "manualTests", value: 0.3 },
      { category: "manualTests", value: 0.8 },
      { category: "homework", value: 0.6 },
    ]);
    const weighted = categoryFractions([
      { category: "manualTests", value: 0.3, weight: 100 },
      { category: "manualTests", value: 0.8, weight: 100 },
      { category: "homework", value: 0.6, weight: 100 },
    ]);
    assert.deepEqual(weighted, plain);
    close(plain.manualTests.fraction, 0.55);
  });

  test("a category whose results all weigh 0 % is left out like an empty one", () => {
    const entries = [
      { category: "homework", value: 1, weight: 0, date: "2026-11-03" },
      { category: "manualTests", value: 0.7, weight: 100, date: "2026-11-04" },
      { category: "participation", value: 0.9, weight: 100, date: "2026-11-05" },
    ];
    assert.deepEqual(Object.keys(categoryFractions(entries)).sort(), ["manualTests", "participation"]);
    const proposed = proposal(entries, { semester: "ws", year, weights, scale: seededScale });
    close(proposed.fraction, (30 * 0.7 + 15 * 0.9) / 45);
    assert.equal(proposed.categories.homework, undefined);
  });

  test("a column weighing 200 % counts double: 0.60 at 200 % and 0.90 at 100 % make 0.70", () => {
    const fractions = categoryFractions([
      { category: "manualTests", value: 0.6, weight: 200 },
      { category: "manualTests", value: 0.9, weight: 100 },
    ]);
    close(fractions.manualTests.fraction, 0.7);
  });

  test("a devalued online test: 0.80 at 50 % and 0.60 at 100 % make 0.667", () => {
    const fractions = categoryFractions([
      { category: "onlineTests", value: 0.8, weight: 50 },
      { category: "onlineTests", value: 0.6, weight: 100 },
    ]);
    close(fractions.onlineTests.fraction, (0.8 * 50 + 0.6 * 100) / 150);
    assert.equal(fractions.onlineTests.fraction.toFixed(3), "0.667");
  });

  test("the spec's example: 40/30/15/15 over 0.80, 0.70, 0.90, 1.00 is 0.815 and grade 2", () => {
    const categories = {
      onlineTests: { fraction: 0.8 },
      manualTests: { fraction: 0.7 },
      participation: { fraction: 0.9 },
      homework: { fraction: 1 },
    };
    const mean = weightedMean(categories, weights);
    assert.ok(Math.abs(mean - 0.815) < 1e-12, `the mean is ${mean}`);
    assert.equal(gradeFor(mean, seededScale), 2);
  });

  test("an empty category is left out and the remaining weights are scaled to 100 %", () => {
    const categories = { onlineTests: { fraction: 0.8 }, manualTests: { fraction: 0.7 }, participation: { fraction: 0.9 } };
    const expected = (40 * 0.8 + 30 * 0.7 + 15 * 0.9) / 85;
    assert.ok(Math.abs(weightedMean(categories, weights) - expected) < 1e-12);
  });

  test("a quiz weighs less than a test: 60 % manual tests and 40 % short tests over 12/24 and 6/6 is 0.7", () => {
    const entries = [
      { category: entryCategory.test, value: 12 / 24, date: "2026-11-03" },
      { category: entryCategory.shorttest, value: 6 / 6, date: "2026-11-10" },
    ];
    const quizWeights = { onlineTests: 0, manualTests: 60, shortTests: 40, presentations: 0, projects: 0, participation: 0, homework: 0 };
    const proposed = proposal(entries, { semester: "ws", year, weights: quizWeights, scale: seededScale });
    assert.deepEqual(Object.keys(proposed.categories).sort(), ["manualTests", "shortTests"]);
    close(proposed.fraction, 0.7);
  });

  test("no category, or only categories that weigh nothing, means no proposal", () => {
    assert.equal(weightedMean({}, weights), null);
    assert.equal(weightedMean({ homework: { fraction: 1 } }, { ...weights, homework: 0 }), null);
  });

  test("each semester counts the entries dated in it, the summer semester summer entries only", () => {
    assert.equal(semesterOf("2027-02-14", year), "ws");
    assert.equal(semesterOf("2027-02-15", year), "ss", "the first day of the summer semester belongs to it");
    const entries = [
      { category: "manualTests", value: 1, date: "2026-11-03" },
      { category: "manualTests", value: 0, date: "2027-03-10" },
    ];
    assert.deepEqual(entriesOfSemester(entries, "ws", year), [entries[0]]);
    assert.deepEqual(entriesOfSemester(entries, "ss", year), [entries[1]]);

    const ws = proposal(entries, { semester: "ws", year, weights, scale: seededScale });
    const ss = proposal(entries, { semester: "ss", year, weights, scale: seededScale });
    assert.equal(ws.grade, 1);
    assert.equal(ss.fraction, 0, "the summer semester's own fraction leaves the winter out");
  });

  test("a grade's band midpoint lies halfway to the next better grade's threshold", () => {
    assert.deepEqual(
      [1, 2, 3, 4, 5].map((grade) => bandMidpoint(grade, seededScale)),
      [0.94, 0.815, 0.69, 0.565, 0.25],
      "the spec's values for the initial scale"
    );
    const moved = seededScale.map((step) => (step.grade === 1 ? { ...step, minPercent: 90 } : step));
    assert.equal(bandMidpoint(1, moved), 0.95, "a scale change moves the midpoint");
    assert.equal(bandMidpoint(2, moved), 0.825);
  });

  test("the grade curve: its points, a value between two, and whole grades in the middle of their bands", () => {
    assert.deepEqual(
      [1, 1.5, 2.5, 3.5, 4.5, 5].map((grade) => gradeFraction(grade, seededScale)),
      [1, 0.88, 0.75, 0.63, 0.5, 0.25],
      "88/75/63/50: the points are the thresholds themselves"
    );
    close(gradeFraction(1.25, seededScale), 0.94, "halfway between 1.00 and 0.88");
    assert.deepEqual(
      [2, 3, 4, 5].map((grade) => gradeFraction(grade, seededScale)),
      [2, 3, 4, 5].map((grade) => bandMidpoint(grade, seededScale)),
      "a whole grade from 2 to 5 is its band's midpoint, as before"
    );
    assert.equal(gradeFor(gradeFraction(3.5, seededScale), seededScale), 3, "a half grade lies on the threshold and gets the better grade");

    const other = [90, 80, 65, 50, 0].map((minPercent, index) => ({ grade: index + 1, minPercent }));
    assert.deepEqual([1, 1.5, 2.5, 3.5, 4.5, 5].map((grade) => gradeFraction(grade, other)), [1, 0.9, 0.8, 0.65, 0.5, 0.25]);
    close(gradeFraction(2, other), 0.85, "90/80/65/50: halfway between 0.90 and 0.80");
    close(gradeFraction(1.25, other), 0.95);
    for (const bad of [0.5, 5.5, "2", null, Number.NaN]) assert.throws(() => gradeFraction(bad, seededScale), /No grade from 1 to 5/, String(bad));
  });

  test("the categories of grades are participation, presentations and projects", () => {
    assert.deepEqual([...gradeCategories].sort(), ["participation", "presentations", "projects"]);
  });

  test("every multiset of up to five grades gives the mean grade, rounded half towards the better grade", () => {
    const scales = [seededScale, [90, 80, 65, 50, 0].map((minPercent, index) => ({ grade: index + 1, minPercent })), [87.5, 74.5, 62.5, 49.5, 0].map((minPercent, index) => ({ grade: index + 1, minPercent }))];
    const multisets = (size, from = 1) => (size === 0 ? [[]] : [1, 2, 3, 4, 5].filter((grade) => grade >= from).flatMap((grade) => multisets(size - 1, grade).map((rest) => [grade, ...rest])));
    let checked = 0;
    for (const scale of scales) {
      for (let size = 1; size <= 5; size += 1) {
        for (const grades of multisets(size)) {
          const entries = grades.map((grade) => ({ category: "participation", typed: grade, value: gradeFraction(grade, scale) }));
          const { fraction } = categoryFractions(entries, scale).participation;
          const sum = grades.reduce((total, grade) => total + grade, 0);
          // Half towards the better grade: 2.5 is a 2. In whole numbers, so the expectation has no rounding of its own.
          const expected = Math.ceil((2 * sum - size) / (2 * size));
          assert.equal(gradeFor(fraction, scale), expected, `${grades.join(", ")} on ${scale.map((step) => step.minPercent).join("/")}`);
          checked += 1;
        }
      }
    }
    assert.equal(checked, 3 * (5 + 15 + 35 + 70 + 126));
  });

  test("a category of grades averages the grades by the columns' weights: 1, 1, 1 is 100 %, 3 and 5 a 4, 4 and 5 a 4", () => {
    const of = (grades) => categoryFractions(grades.map(([typed, weight]) => ({ category: "participation", typed, weight, value: gradeFraction(typed, seededScale) })), seededScale).participation;
    assert.deepEqual(of([[1], [1], [1]]), { fraction: 1, count: 3 }, "only ones");
    assert.equal(of([[1], [2]]).fraction, 0.88, "1 and 2: the mean 1.5 is the threshold of the 1");
    close(of([[1], [3]]).fraction, 0.815, "1 and 3: the mean 2.0");
    close(of([[3], [5]]).fraction, 0.565, "3 and 5: the mean 4.0, not a 5");
    assert.equal(of([[4], [5]]).fraction, 0.5, "4 and 5: the mean 4.5 is the threshold of the 4");
    // (1 x 100 + 3 x 50) / 150 = 1.667, on the line from 0.88 at 1.5 to 0.75 at 2.5.
    close(of([[1, 100], [3, 50]]).fraction, 0.88 - 0.13 * (5 / 3 - 1.5), "columns of different weight");
    assert.equal(gradeFor(of([[1, 100], [3, 50]]).fraction, seededScale), 2);
    assert.deepEqual(of([[1, 100], [5, 0]]), { fraction: 1, count: 2 }, "a column weighing 0 % counts for nothing");
    assert.equal(categoryFractions([{ category: "participation", typed: 5, weight: 0, value: 0.25 }], seededScale).participation, undefined, "a category whose grades all weigh 0 % is left out");
  });

  test("a category of points is unchanged by the curve, and a category of grades without a typed grade falls back to its values", () => {
    const points = [
      { category: "manualTests", value: 0.94 },
      { category: "manualTests", value: 0.69 },
      { category: "homework", value: 1, weight: 100 },
      { category: "homework", value: 0.5, weight: 90 },
    ];
    assert.deepEqual(categoryFractions(points, seededScale), categoryFractions(points), "with and without a scale");
    close(categoryFractions(points, seededScale).manualTests.fraction, 0.815);
    const stray = [
      { category: "participation", typed: 1, value: 1 },
      { category: "participation", typed: null, value: 0.6 },
    ];
    close(categoryFractions(stray, seededScale).participation.fraction, 0.8, "the mean of the values, so nothing is dropped");
  });

  test("the year proposal weighs the winter's fraction by the share and the summer's by the rest", () => {
    assert.deepEqual(yearProposal(0.8, 0.7, 50, seededScale).grade, 2);
    close(yearProposal(0.8, 0.7, 50, seededScale).fraction, 0.75, "both semesters at 50 %");
    close(yearProposal(bandMidpoint(1, seededScale), 0.7, 50, seededScale).fraction, 0.82, "an overridden 1 counts as 94 %");
    assert.equal(yearProposal(bandMidpoint(1, seededScale), 0.7, 50, seededScale).grade, 2);
    close(yearProposal(0.8, 0.7, 40, seededScale).fraction, 0.74, "a share of 40 %");
    close(yearProposal(0.8, 0.2, 100, seededScale).fraction, 0.8, "a share of 100 % is the winter alone");
    close(yearProposal(0.2, 0.8, 0, seededScale).fraction, 0.8, "a share of 0 % is the summer alone");
    assert.deepEqual(yearProposal(0.8, null, 50, seededScale), { fraction: 0.8, grade: 2 }, "no summer entries yet");
    assert.deepEqual(yearProposal(null, 0.6, 50, seededScale), { fraction: 0.6, grade: 4 }, "no winter result");
    assert.equal(yearProposal(null, null, 50, seededScale), null);
  });

  test("a student without any entry has no proposal", () => {
    const empty = proposal([], { semester: "ws", year, weights, scale: seededScale });
    assert.deepEqual(empty, { categories: {}, fraction: null, grade: null });
  });
});

/** A school year, a class with two students and a course, ready for columns. */
function gradebookFixture() {
  const db = freshDatabase();
  const schoolYear = createYear(db, year);
  const klass = createClass(db, schoolYear.id, {
    name: "4BHIF",
    students: [
      { username: "anna", givenName: "Anna", familyName: "Berger" },
      { username: "ben", givenName: "Ben", familyName: "Huber" },
    ],
  });
  const course = createCourse(db, klass.id, { subject: "WMC", language: "en", weights });
  return { db, schoolYear, klass, course };
}

/** A column with one result per `results` entry (`[username, input]`). */
/**
 * A column with `results`, released if its kind has a release
 * (column-grade-release), since these checks are about what a released column
 * shows; `{ released: false }` keeps it unreleased.
 */
function column(db, course, spec, results = [], { released = true } = {}) {
  const created = createColumn(db, course.id, spec);
  for (const [username, input] of results) setResult(db, created.id, username, input);
  return released && releaseKinds.includes(created.kind) ? setColumnRelease(db, created.id, true) : created;
}

/** The migrations up to 018, before participation marks became grades (019). */
function beforeParticipationGrades() {
  return readMigrations().slice(0, 18);
}

describe("existing entries become columns", () => {
  /** A database at schema version 3, as the module left it before columns. */
  function schemaThreeDatabase() {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 3));
    db.exec(`
      INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES (1, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
      INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '4bhif'), (2, 1, '4ahif');
      INSERT INTO student (username) VALUES ('anna'), ('ben'), ('carla');
      INSERT INTO roster_entry (class_id, username, joined_at) VALUES (1, 'anna', 'x'), (1, 'ben', 'x'), (2, 'carla', 'x');
      INSERT INTO course (id, class_id, subject, weights) VALUES
        (1, 1, 'WMC', '{"onlineTests":40,"manualTests":30,"participation":15,"homework":15}'),
        (2, 2, 'NVS', '{"onlineTests":25,"manualTests":25,"participation":25,"homework":25}');
    `);
    const insert = db.prepare(
      `INSERT INTO manual_entry (course_id, username, kind, value, points, max_points, entered_on, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const rows = [
      // A paper test for the class, with a note, in points.
      [1, "anna", "test", 18 / 24, 18, 24, "2026-11-03", "1st test"],
      [1, "ben", "test", 6 / 24, 6, 24, "2026-11-03", "1st test"],
      // Same day, same maximum, no note: a column of its own.
      [1, "anna", "test", 20 / 24, 20, 24, "2026-11-03", null],
      // Participation without a note, both semesters.
      [1, "anna", "plusminus", 1, null, null, "2026-11-04", null],
      [1, "ben", "plusminus", 0, null, null, "2026-11-04", null],
      [1, "anna", "plusminus", 0, null, null, "2027-03-01", null],
      // A homework as a fraction, in the summer semester.
      [1, "ben", "homework", 0.9, null, null, "2027-04-01", "essay"],
      // Two results of one student in what would be one column.
      [1, "ben", "plusminus", 1, null, null, "2026-11-04", null],
      // Another course.
      [2, "carla", "test", 0.55, null, null, "2026-12-01", "1st test"],
    ];
    rows.forEach((row, index) => insert.run(...row, `2026-10-0${(index % 9) + 1}T00:00:00Z`, "2026-10-17T00:00:00Z"));
    db.exec(`INSERT INTO semester_grade (course_id, username, semester, override, comment, comment_visible, updated_at)
             VALUES (1, 'ben', 'ws', 4, 'oral exam', 1, 'x')`);
    const scale = readScale(db, 1);
    const course = (id) => {
      const row = db.prepare("SELECT * FROM course WHERE id = ?").get(id);
      return { weights: JSON.parse(row.weights) };
    };
    // Every own semester proposal before the move, from the rows themselves.
    const before = {};
    for (const [courseId, username] of [[1, "anna"], [1, "ben"], [2, "carla"]]) {
      const entries = db
        .prepare("SELECT * FROM manual_entry WHERE course_id = ? AND username = ?")
        .all(courseId, username)
        .map((row) => ({ category: entryCategory[row.kind], value: row.value, date: row.entered_on }));
      for (const semester of ["ws", "ss"]) {
        before[`${courseId}/${username}/${semester}`] = proposal(entries, { semester, year, weights: course(courseId).weights, scale });
      }
    }
    const results = db
      .prepare("SELECT course_id, username, kind, value, points, max_points, entered_on FROM manual_entry ORDER BY id")
      .all()
      .map((row) => ({ ...row }));
    return { db, dbPath, before, results };
  }

  test("migrating from schema 3 groups entries into columns and changes no result, proposal or override", () => {
    const { db, dbPath, before, results } = schemaThreeDatabase();
    // Up to 018: 019 turns participation marks into grades on purpose, and has its own test.
    const migrated = migrate(db, dbPath, beforeParticipationGrades());
    assert.deepEqual(migrated, { from: 3, to: 18 });

    const columns = db.prepare("SELECT * FROM assessment ORDER BY id").all();
    assert.deepEqual(
      columns.map((c) => [c.course_id, c.kind, c.name, c.held_on, c.max_points]),
      [
        [1, "test", "1st test", "2026-11-03", 24],
        [1, "test", "Test 2026-11-03", "2026-11-03", 24],
        [1, "plusminus", "Participation 2026-11-04", "2026-11-04", null],
        [1, "plusminus", "Participation 2027-03-01", "2027-03-01", null],
        [1, "homework", "essay", "2027-04-01", null],
        [1, "plusminus", "Participation 2026-11-04 (2)", "2026-11-04", null],
        [2, "test", "1st test", "2026-12-01", null],
      ],
      "one column per course, kind, date, maximum and note, named by the note or by kind and date"
    );

    const after = db
      .prepare(
        `SELECT a.course_id, e.username, a.kind, e.value, e.points, a.max_points, a.held_on AS entered_on
         FROM manual_entry e JOIN assessment a ON a.id = e.assessment_id ORDER BY e.id`
      )
      .all()
      .map((row) => ({ ...row }));
    assert.deepEqual(after, results, "every result kept its value, points, maximum and date");

    for (const [key, proposed] of Object.entries(before)) {
      const [courseId, username, semester] = key.split("/");
      const record = studentRecord(db, Number(courseId), username).semesters[semester];
      assert.deepEqual(record.categories, proposed.categories, `${key}: the categories`);
      if (semester === "ws") assert.equal(record.proposal?.fraction ?? null, proposed.fraction, `${key}: the proposal`);
    }
    const ben = studentRecord(db, 1, "ben").semesters.ws;
    assert.equal(ben.override, 4, "the override stays");
    assert.deepEqual({ ...db.prepare("SELECT comment, comment_visible FROM semester_grade").get() }, { comment: "oral exam", comment_visible: 1 }, "so does its comment, until 032");
    assert.equal(db.prepare("SELECT winter_share FROM course WHERE id = 1").get().winter_share, 50, "a course starts at 50 %");
    assert.equal(db.prepare("SELECT name FROM sqlite_temp_master").all().length, 0, "the migration leaves no temporary table");
  });
});

describe("short tests join the categories", () => {
  test("migrating from schema 9 keeps every id, result and proposal, and gives every course a short-test weight of 0 %", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 9));
    db.exec(`
      INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES (1, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
      INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '4bhif');
      INSERT INTO student (username) VALUES ('anna'), ('ben');
      INSERT INTO roster_entry (class_id, username, joined_at) VALUES (1, 'anna', 'x'), (1, 'ben', 'x');
      INSERT INTO course (id, class_id, subject, weights) VALUES
        (1, 1, 'WMC', '{"onlineTests":40,"manualTests":30,"participation":15,"homework":15}'),
        (2, 1, 'NVS', '{}'),
        (3, 1, 'POS', '{"onlineTests":10,"manualTests":40}');
      INSERT INTO assessment (id, course_id, kind, name, held_on, max_points, created_at) VALUES
        (3, 1, 'test', '1st test', '2026-11-03', 24, 'x'),
        (7, 1, 'plusminus', '2026-11-04', '2026-11-04', NULL, 'x'),
        (8, 2, 'homework', 'Essay', '2027-03-01', NULL, 'x'),
        (9, 3, 'test', 'Quiz', '2026-12-01', 6, 'x'),
        (12, 3, 'homework', 'Lab', '2026-12-02', NULL, 'x');
      INSERT INTO manual_entry (id, assessment_id, username, value, points, created_at, updated_at) VALUES
        (10, 3, 'anna', 0.75, 18, 'x', 'x'),
        (11, 3, 'ben', 0.25, 6, 'x', 'x'),
        (20, 7, 'anna', 1, NULL, 'x', 'x'),
        (21, 8, 'ben', 0.9, NULL, 'x', 'x'),
        (30, 9, 'anna', 0.5, 3, 'x', 'x'),
        (31, 12, 'anna', 1, NULL, 'x', 'x');
    `);
    const scale = readScale(db, 1);
    // Until now a key missing from the stored weights read as 25.
    const oldDefaults = { onlineTests: 25, manualTests: 25, participation: 25, homework: 25 };
    const storedWeights = (id) => JSON.parse(db.prepare("SELECT weights FROM course WHERE id = ?").get(id).weights);
    const before = {};
    for (const [courseId, username] of [[1, "anna"], [1, "ben"], [2, "ben"], [3, "anna"]]) {
      const entries = db
        .prepare("SELECT e.value, a.kind, a.held_on FROM manual_entry e JOIN assessment a ON a.id = e.assessment_id WHERE a.course_id = ? AND e.username = ?")
        .all(courseId, username)
        .map((row) => ({ category: entryCategory[row.kind], value: row.value, date: row.held_on }));
      for (const semester of ["ws", "ss"]) {
        before[`${courseId}/${username}/${semester}`] = proposal(entries, { semester, year, weights: { ...oldDefaults, ...storedWeights(courseId) }, scale });
      }
    }
    const rows = (sql) => db.prepare(sql).all().map((row) => ({ ...row }));
    const columnsBefore = rows("SELECT * FROM assessment ORDER BY id");
    const resultsBefore = rows("SELECT * FROM manual_entry ORDER BY id");

    assert.deepEqual(migrate(db, dbPath, beforeParticipationGrades()), { from: 9, to: 18 });

    // 014 adds a mark column's project and a result's typed grade, both empty here.
    assert.deepEqual(rows("SELECT * FROM assessment ORDER BY id"), columnsBefore.map((row) => ({ ...row, project_id: null })), "every column keeps its id and values");
    assert.deepEqual(rows("SELECT * FROM manual_entry ORDER BY id"), resultsBefore.map((row) => ({ ...row, grade: null })), "every result keeps its id and values");
    const later = { presentations: 0, projects: 0 };
    assert.deepEqual(
      [1, 2, 3].map(storedWeights),
      [
        { onlineTests: 40, manualTests: 30, participation: 15, homework: 15, shortTests: 0, ...later },
        { onlineTests: 25, manualTests: 25, participation: 25, homework: 25, shortTests: 0, ...later },
        { onlineTests: 10, manualTests: 40, participation: 25, homework: 25, shortTests: 0, ...later },
      ],
      "the weights a course read are written down, short tests at 0 %"
    );
    for (const [key, proposed] of Object.entries(before)) {
      const [courseId, username, semester] = key.split("/");
      const record = studentRecord(db, Number(courseId), username).semesters[semester];
      assert.deepEqual(record.categories, proposed.categories, `${key}: the categories`);
      if (semester === "ws") assert.equal(record.proposal?.fraction ?? null, proposed.fraction, `${key}: the proposal`);
    }

    assert.deepEqual(
      db.prepare("PRAGMA foreign_key_list(manual_entry)").all().map((key) => key.table).sort(),
      ["assessment", "student"],
      "the results reference the new column table"
    );
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    const indexes = rows("SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('assessment_course', 'manual_entry_username') ORDER BY name");
    assert.deepEqual(indexes.map((index) => index.name), ["assessment_course", "manual_entry_username"]);
    updateCourse(db, 1, { weights: { onlineTests: 40, manualTests: 30, shortTests: 10, presentations: 0, projects: 0, participation: 10, homework: 10 } });
    assert.equal(createColumn(db, 1, { kind: "shorttest", name: "Quiz", date: "2026-11-10", maxPoints: 6 }).category, "shortTests", "the new kind is taken");
  });
});

describe("columns and their results", () => {
  test("a paper test as a column: points out of its maximum, in the manual-test category", () => {
    const { db, course } = gradebookFixture();
    const test1 = column(db, course, { kind: "test", name: "1st test", date: "2026-11-03", maxPoints: 24 }, [["anna", { points: 17 }]]);
    assert.deepEqual([test1.category, test1.name, test1.date, test1.maxPoints], ["manualTests", "1st test", "2026-11-03", 24]);
    const [entry] = studentRecord(db, course.id, "anna").entries;
    assert.deepEqual([entry.value, entry.points, entry.maxPoints, entry.category, entry.date, entry.name], [17 / 24, 17, 24, "manualTests", "2026-11-03", "1st test"]);
    assert.equal(entry.grade, 3, "17/24 is 70.8 %, a 3");
  });

  test("a short test as a column: in points or in percent, in the short-test category and not the manual-test one", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: { ...weights, shortTests: 10, homework: 5 } });
    const quiz = column(db, course, { kind: "shorttest", name: "Quiz 1", date: "2026-11-10", maxPoints: 6 }, [["anna", { points: 5 }]]);
    assert.deepEqual([quiz.kind, quiz.category, quiz.maxPoints], ["shorttest", "shortTests", 6]);
    column(db, course, { kind: "shorttest", name: "Quiz 2", date: "2026-11-17" }, [["anna", { percent: 50 }]]);
    const anna = studentRecord(db, course.id, "anna");
    assert.deepEqual(
      anna.entries.map((e) => [e.name, e.category, e.value, e.points, e.maxPoints]),
      [
        ["Quiz 1", "shortTests", 5 / 6, 5, 6],
        ["Quiz 2", "shortTests", 0.5, null, null],
      ]
    );
    assert.deepEqual(Object.keys(anna.semesters.ws.categories), ["shortTests"], "nothing counts as a manual test");
    close(anna.semesters.ws.categories.shortTests.fraction, (5 / 6 + 0.5) / 2);
  });

  test("a column without a name is named by its date; participation takes a grade, a column without a maximum percent", () => {
    const { db, course } = gradebookFixture();
    const round = column(db, course, { kind: "plusminus", date: "2026-11-04" }, [["anna", { grade: 1 }], ["ben", { grade: 5 }]]);
    assert.equal(round.name, "2026-11-04");
    assert.equal(round.category, "participation");
    const homework = column(db, course, { kind: "homework", name: "Essay", date: "2026-11-05" }, [["anna", { percent: 90 }]]);
    const anna = studentRecord(db, course.id, "anna").entries;
    assert.deepEqual(anna.map((e) => [e.category, e.value, e.grade]), [["participation", 1, 1], ["homework", 0.9, 1]]);
    assert.equal(studentRecord(db, course.id, "ben").entries[0].value, 0.25);
    assert.throws(() => setResult(db, homework.id, "anna", { points: 9 }), InvalidInputError, "a column in percent takes percent");
  });

  test("malformed columns and results are refused", () => {
    const { db, course } = gradebookFixture();
    for (const spec of [
      { kind: "essay", date: "2026-11-03" },
      { kind: "test", date: "2026-08-31" },
      { kind: "test", date: "2027-07-03" },
      { kind: "test", date: "3.11.2026" },
      { kind: "test", date: "2026-11-03", maxPoints: 0 },
      { kind: "plusminus", date: "2026-11-03", maxPoints: 10 },
      { kind: "test", date: "2026-11-03", name: "x".repeat(101) },
    ]) {
      assert.throws(() => createColumn(db, course.id, spec), InvalidInputError, JSON.stringify(spec));
    }
    const points = createColumn(db, course.id, { kind: "test", date: "2026-11-03", maxPoints: 24 });
    const percent = createColumn(db, course.id, { kind: "test", date: "2026-11-03" });
    const marks = createColumn(db, course.id, { kind: "plusminus", date: "2026-11-03" });
    for (const [target, input] of [
      [points, { points: 25 }],
      [points, { points: -1 }],
      [points, { points: "18" }],
      [percent, { percent: 120 }],
      [marks, { mark: "x" }],
    ]) {
      assert.throws(() => setResult(db, target.id, "anna", input), InvalidInputError, JSON.stringify(input));
    }
    assert.throws(() => setResult(db, points.id, "nobody", { points: 1 }), InvalidInputError, "only a student on the roster");
    assert.throws(() => setResult(db, 9999, "anna", { points: 1 }), NotFoundError);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM manual_entry").get().n, 0, "nothing refused landed");
  });

  test("two results in one column: the second replaces the first", () => {
    const { db, course } = gradebookFixture();
    const test1 = column(db, course, { kind: "test", date: "2026-11-03", maxPoints: 24 }, [["anna", { points: 12 }]]);
    const row = setResult(db, test1.id, "anna", { points: 18 });
    assert.equal(studentRecord(db, course.id, "anna").entries.length, 1, "still exactly one result");
    assert.deepEqual(row.results, { [test1.id]: { value: 0.75, points: 18 } }, "the answer is the recomputed row");
    assert.equal(row.proposal.grade, 2);
    assert.equal(row.effective, 2);
  });

  test("emptying a field removes the result, and the row follows", () => {
    const { db, course } = gradebookFixture();
    const test1 = column(db, course, { kind: "test", date: "2026-11-03", maxPoints: 24 }, [["anna", { points: 18 }]]);
    const row = deleteResult(db, test1.id, "anna");
    assert.deepEqual([row.results, row.proposal, row.effective], [{}, null, null]);
    assert.equal(deleteResult(db, test1.id, "anna").proposal, null, "removing nothing changes nothing");
  });

  test("a column is renamed and re-dated; a new maximum recomputes its results or is refused", () => {
    const { db, course } = gradebookFixture();
    const test1 = column(db, course, { kind: "test", name: "1st test", date: "2026-11-03", maxPoints: 24 }, [["anna", { points: 20 }]]);
    const renamed = updateColumn(db, test1.id, { name: "Test 1", date: "2026-11-05" });
    assert.deepEqual([renamed.name, renamed.date, renamed.maxPoints, renamed.results], ["Test 1", "2026-11-05", 24, 1]);

    updateColumn(db, test1.id, { maxPoints: 30 });
    const [entry] = studentRecord(db, course.id, "anna").entries;
    assert.deepEqual([entry.points, entry.maxPoints], [20, 30]);
    close(entry.value, 20 / 30, "the result became 20/30");

    assert.throws(() => updateColumn(db, test1.id, { maxPoints: 18 }), /20 points/, "a maximum below a stored result");
    assert.equal(studentRecord(db, course.id, "anna").entries[0].maxPoints, 30, "the column kept its maximum");
    assert.throws(() => updateColumn(db, test1.id, { maxPoints: null }), InvalidInputError, "points do not turn into percent");
    assert.throws(() => updateColumn(db, test1.id, { date: "2027-07-03" }), InvalidInputError);

    const empty = createColumn(db, course.id, { kind: "homework", date: "2026-11-03" });
    assert.equal(updateColumn(db, empty.id, { maxPoints: 10 }).maxPoints, 10, "an empty column may change both ways");
  });

  test("deleting a column removes its results", () => {
    const { db, course } = gradebookFixture();
    const test1 = column(db, course, { kind: "test", date: "2026-11-03", maxPoints: 24 }, [["anna", { points: 20 }], ["ben", { points: 10 }]]);
    assert.deepEqual(deleteColumn(db, test1.id), { deleted: test1.id, courseId: course.id, results: 2, notes: 0, columns: 0 });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM manual_entry").get().n, 0);
    assert.throws(() => deleteColumn(db, test1.id), NotFoundError);
  });

  test("the sheet's columns: by category in the config sheet's order, then date, then when added, per semester", () => {
    const { db, course } = gradebookFixture();
    const late = createColumn(db, course.id, { kind: "test", name: "2nd test", date: "2026-11-03" });
    const homework = createColumn(db, course.id, { kind: "homework", name: "HW", date: "2026-10-01" });
    const round = createColumn(db, course.id, { kind: "plusminus", name: "round", date: "2026-10-02" });
    const early = createColumn(db, course.id, { kind: "test", name: "1st test", date: "2026-10-20" });
    const sameDay = createColumn(db, course.id, { kind: "test", name: "retake", date: "2026-11-03" });
    const summer = createColumn(db, course.id, { kind: "test", name: "summer test", date: "2027-03-01" });
    assert.deepEqual(courseColumns(db, course.id, "ws").map((c) => c.id), [early.id, late.id, sameDay.id, round.id, homework.id]);
    assert.deepEqual(courseColumns(db, course.id, "ss").map((c) => c.id), [summer.id]);
    const overview = courseOverview(db, course.id, "ws");
    assert.deepEqual(overview.columns.map((c) => c.name), ["1st test", "2nd test", "retake", "round", "HW"]);
  });
});

describe("proposals, overrides and the course overview", () => {
  test("the proposal follows new results and new weights; an override stays beside it", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 70 }]]);
    column(db, course, { kind: "plusminus", date: "2026-11-04" }, [["anna", { mark: "+" }]]);
    const before = studentRecord(db, course.id, "anna").semesters.ws;
    // 30 % at 0.7 and 15 % at 1.00 (a + is the grade 1), scaled to 45 %.
    close(before.proposal.fraction, (30 * 0.7 + 15 * 1) / 45);
    assert.equal(before.proposal.grade, 2);

    column(db, course, { kind: "test", date: "2026-12-01" }, [["anna", { percent: 40 }]]);
    assert.equal(studentRecord(db, course.id, "anna").semesters.ws.proposal.grade, 3, "a new result is reflected at once");

    updateCourse(db, course.id, { weights: { onlineTests: 0, manualTests: 10, shortTests: 0, presentations: 0, projects: 0, participation: 90, homework: 0 } });
    assert.equal(studentRecord(db, course.id, "anna").semesters.ws.proposal.grade, 1, "so are new weights");

    const set = setSemesterGrade(db, course.id, "anna", "ws", { override: 2, privateNote: "strong oral exam" });
    assert.deepEqual(
      [set.semesters.ws.proposal.grade, set.semesters.ws.override, set.semesters.ws.privateNote, set.semesters.ws.feedback, set.semesters.ws.effective],
      [1, 2, "strong oral exam", null, 2],
      "teachers see the proposal, the override and the private note"
    );
    const removed = setSemesterGrade(db, course.id, "anna", "ws", { override: null, privateNote: "" });
    assert.equal(removed.semesters.ws.effective, 1, "without the override the proposal counts again");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM semester_grade").get().n, 0, "an empty row is not kept");
  });

  test("the override alone can be saved, and keeps the texts that are there", () => {
    const { db, course } = gradebookFixture();
    setSemesterGrade(db, course.id, "anna", "ws", { privateNote: "talk to parents", feedback: "oral exam" });
    const set = setSemesterGrade(db, course.id, "anna", "ws", { override: 2 }).semesters.ws;
    assert.deepEqual([set.override, set.privateNote, set.feedback], [2, "talk to parents", "oral exam"]);
    const cleared = setSemesterGrade(db, course.id, "anna", "ws", { override: null }).semesters.ws;
    assert.deepEqual([cleared.override, cleared.privateNote, cleared.feedback], [null, "talk to parents", "oral exam"]);
  });

  test("an override is a grade from 1 to 5 for a student on the roster", () => {
    const { db, course } = gradebookFixture();
    for (const override of [0, 6, 2.5, "2"]) {
      assert.throws(() => setSemesterGrade(db, course.id, "anna", "ws", { override }), InvalidInputError);
    }
    assert.throws(() => setSemesterGrade(db, course.id, "anna", "q3", { override: 2 }), InvalidInputError);
    assert.throws(() => setSemesterGrade(db, course.id, "nobody", "ws", { override: 2 }), InvalidInputError);
  });

  test("the overview has one row per attending student with their results by column, those who left separately", () => {
    const { db, klass, course } = gradebookFixture();
    updateCourse(db, course.id, { winterShare: 50 });
    const winter = column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 90 }], ["ben", { percent: 60 }]]);
    const summer = column(db, course, { kind: "test", date: "2027-03-03" }, [["ben", { percent: 100 }]]);
    removeFromRoster(db, klass.id, "ben");
    const ws = courseOverview(db, course.id, "ws");
    assert.deepEqual(ws.columns.map((c) => c.id), [winter.id], "a winter answer has the winter's columns");
    assert.deepEqual(ws.students.map((row) => [row.username, row.effective]), [["anna", 1]]);
    assert.deepEqual(ws.students[0].results, { [winter.id]: { value: 0.9, points: null } });
    assert.deepEqual(ws.left.map((row) => [row.username, row.effective]), [["ben", 4]], "what was recorded for ben stays");
    assert.deepEqual(Object.keys(ws.left[0].results), [String(winter.id)], "and only the semester's results");
    const ss = courseOverview(db, course.id, "ss");
    assert.deepEqual(ss.columns.map((c) => c.id), [summer.id], "the year view has the summer's columns only");
    assert.equal(ss.left[0].categories.manualTests.count, 1, "the summer's own categories count summer results only");
    close(ss.left[0].proposal.fraction, 0.8, "the year proposal combines 0.6 and 1.0 at 50 %");
    assert.deepEqual(ss.left[0].winter, { grade: 4, overridden: false }, "the winter grade it builds on");
  });

  test("a course is found by class, subject and school year, the current one by default", () => {
    const { db, course } = gradebookFixture();
    assert.equal(findCourse(db, { className: "4bhif", subject: "wmc" }).id, course.id);
    assert.equal(findCourse(db, { className: "4BHIF", subject: "WMC", yearName: "2026/27" }).id, course.id);
    assert.equal(findCourse(db, { className: "4bhif", subject: "WMC", yearName: "2027/28" }), null);
    assert.equal(findCourse(db, { className: "4ahif", subject: "WMC" }), null);
  });

  test("the semester running today", () => {
    assert.equal(semesterToday(year, "2026-10-17"), "ws");
    assert.equal(semesterToday(year, "2027-02-15"), "ss");
  });
});

describe("a student's neighbours in the sheet", () => {
  test("previous and next follow the sheet's order, attending first, and are missing at either end", () => {
    const { db, klass, course } = gradebookFixture();
    addToRoster(db, klass.id, { username: "cleo", givenName: "Cleo", familyName: "Wolf" });
    addToRoster(db, klass.id, { username: "dana", givenName: "Dana", familyName: "Zach" });
    removeFromRoster(db, klass.id, "ben");
    const order = overviewOrder(db, course.id);
    const neighbours = (username) => {
      const record = studentRecord(db, course.id, username);
      return [record.previous?.username ?? null, record.next?.username ?? null];
    };
    assert.deepEqual(order.map((username) => neighbours(username)), order.map((_, index) => [order[index - 1] ?? null, order[index + 1] ?? null]));
    assert.equal(order.at(-1), "ben", "who left comes last, as on the sheet");
    assert.deepEqual(neighbours(order[0])[0], null, "the first has no previous");
    assert.deepEqual(neighbours("ben")[1], null, "the last no next");
    assert.equal(studentRecord(db, course.id, order[0]).next.givenName, studentRecord(db, course.id, order[1]).student.givenName, "with their names");
  });
});

/** The sheet's order of usernames: those attending, then those who left. */
function overviewOrder(db, courseId) {
  const overview = courseOverview(db, courseId, "ws");
  return [...overview.students, ...overview.left].map((row) => row.username);
}

describe("the year grade", () => {
  /** Anna at 0.80 in the winter and 0.70 in the summer, both in manual tests, at a winter share of 50 %. */
  function twoSemesters() {
    const fixture = gradebookFixture();
    const { db } = fixture;
    const course = (fixture.course = updateCourse(db, fixture.course.id, { winterShare: 50 }));
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 80 }]]);
    column(db, course, { kind: "test", date: "2027-03-03" }, [["anna", { percent: 70 }]]);
    return fixture;
  }

  test("both semesters present: the weighted mean by the winter share", () => {
    const { db, course } = twoSemesters();
    const ss = studentRecord(db, course.id, "anna").semesters.ss;
    close(ss.proposal.fraction, 0.75);
    assert.equal(ss.proposal.grade, 2);
    assert.deepEqual(ss.winter, { grade: 2, overridden: false });
    assert.equal(ss.categories.manualTests.fraction, 0.7, "the summer's own categories");

    updateCourse(db, course.id, { winterShare: 40 });
    close(studentRecord(db, course.id, "anna").semesters.ss.proposal.fraction, 0.74, "a new share recalculates the year");
    updateCourse(db, course.id, { winterShare: 100 });
    close(studentRecord(db, course.id, "anna").semesters.ss.proposal.fraction, 0.8);
    updateCourse(db, course.id, { winterShare: 0 });
    close(studentRecord(db, course.id, "anna").semesters.ss.proposal.fraction, 0.7);
    for (const winterShare of [-1, 101, 50.5, "50"]) {
      assert.throws(() => updateCourse(db, course.id, { winterShare }), InvalidInputError, JSON.stringify(winterShare));
    }
  });

  test("an overridden winter 1 still counts as its band's midpoint, 0.94, on the current scale, and the year override stays", () => {
    const { db, course } = twoSemesters();
    setSemesterGrade(db, course.id, "anna", "ws", { override: 1 });
    let ss = studentRecord(db, course.id, "anna").semesters.ss;
    close(ss.proposal.fraction, 0.82, "(0.94 + 0.70) / 2");
    assert.equal(ss.proposal.grade, 2);
    assert.deepEqual(ss.winter, { grade: 1, overridden: true });

    updateScale(db, course.id, { 1: 90, 2: 75, 3: 63, 4: 50 });
    ss = studentRecord(db, course.id, "anna").semesters.ss;
    close(ss.proposal.fraction, (0.95 + 0.7) / 2, "the midpoint follows the scale");

    setSemesterGrade(db, course.id, "anna", "ss", { override: 3 });
    updateCourse(db, course.id, { winterShare: 30 });
    ss = studentRecord(db, course.id, "anna").semesters.ss;
    assert.deepEqual([ss.override, ss.effective], [3, 3], "a year override is untouched by a new share");
  });

  test("no summer entries yet: the year proposal is the winter's", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 80 }]]);
    const ss = studentRecord(db, course.id, "anna").semesters.ss;
    assert.deepEqual(ss.categories, {}, "no summer category");
    assert.deepEqual(ss.proposal, { fraction: 0.8, grade: 2 });
    assert.equal(studentRecord(db, course.id, "ben").semesters.ss.proposal, null, "neither semester: no year proposal");
  });

  test("a new course starts at a winter share of 40 %", () => {
    const { course } = gradebookFixture();
    assert.equal(course.winterShare, 40);
  });
});

describe("a semester's private note and feedback", () => {
  const keyOf = (fn) => {
    try {
      fn();
    } catch (error) {
      return asRefusal(error)?.key ?? error.key;
    }
    return null;
  };
  const stored = (db) => db.prepare("SELECT override, private_note, feedback FROM semester_grade").all().map((row) => ({ ...row }));

  test("each text is set, changed and cleared on its own, and the override stays as it is", () => {
    const { db, course } = gradebookFixture();
    setSemesterGrade(db, course.id, "anna", "ws", { override: 3 });
    let ws = setSemesterGrade(db, course.id, "anna", "ws", { privateNote: "  Needs extra time,\nsee the letter  " }).semesters.ws;
    assert.deepEqual([ws.override, ws.privateNote, ws.feedback], [3, "Needs extra time,\nsee the letter", null], "trimmed, line break kept");
    ws = setSemesterGrade(db, course.id, "anna", "ws", { feedback: "Streng Dich an!" }).semesters.ws;
    assert.deepEqual([ws.override, ws.privateNote, ws.feedback], [3, "Needs extra time,\nsee the letter", "Streng Dich an!"]);
    ws = setSemesterGrade(db, course.id, "anna", "ws", { feedback: "   " }).semesters.ws;
    assert.deepEqual([ws.override, ws.privateNote, ws.feedback], [3, "Needs extra time,\nsee the letter", null], "white space alone removes the feedback");
    ws = setSemesterGrade(db, course.id, "anna", "ws", { feedback: "Gut", privateNote: null }).semesters.ws;
    assert.deepEqual([ws.override, ws.privateNote, ws.feedback], [3, null, "Gut"]);
    assert.equal(ws.effective, 3, "neither text counts");
  });

  test("a text holds up to 2000 characters; a longer one is refused and the stored one stays", () => {
    const { db, course } = gradebookFixture();
    setSemesterGrade(db, course.id, "anna", "ws", { privateNote: "kept", feedback: "kept too" });
    assert.equal(setSemesterGrade(db, course.id, "anna", "ws", { feedback: "x".repeat(2000) }).semesters.ws.feedback.length, 2000);
    assert.equal(keyOf(() => setSemesterGrade(db, course.id, "anna", "ws", { feedback: "x".repeat(2001) })), "exam.errors.gradebook.feedbackLength");
    assert.equal(keyOf(() => setSemesterGrade(db, course.id, "anna", "ws", { privateNote: "x".repeat(2001) })), "exam.errors.gradebook.privateNoteLength");
    assert.equal(keyOf(() => setSemesterGrade(db, course.id, "anna", "ws", { privateNote: 5 })), "exam.errors.gradebook.privateNoteText");
    assert.equal(keyOf(() => setSemesterGrade(db, course.id, "anna", "ws", { feedback: true })), "exam.errors.gradebook.feedbackText");
    assert.deepEqual(stored(db), [{ override: null, private_note: "kept", feedback: "x".repeat(2000) }]);
  });

  test("the row goes once override, private note and feedback are all empty", () => {
    const { db, course } = gradebookFixture();
    setSemesterGrade(db, course.id, "anna", "ws", { override: 2, privateNote: "p", feedback: "f" });
    setSemesterGrade(db, course.id, "anna", "ws", { override: null });
    setSemesterGrade(db, course.id, "anna", "ws", { privateNote: "" });
    assert.deepEqual(stored(db), [{ override: null, private_note: null, feedback: "f" }], "the feedback alone keeps it");
    setSemesterGrade(db, course.id, "anna", "ws", { feedback: "" });
    assert.deepEqual(stored(db), []);
  });

  test("the retired comment fields are refused, and nothing changes", () => {
    const { db, course } = gradebookFixture();
    setSemesterGrade(db, course.id, "anna", "ws", { feedback: "f" });
    for (const body of [{ comment: "old" }, { commentVisible: true }, { feedback: "new", comment: null }]) {
      assert.equal(keyOf(() => setSemesterGrade(db, course.id, "anna", "ws", body)), "exam.errors.gradebook.unknownField", JSON.stringify(body));
    }
    assert.deepEqual(stored(db), [{ override: null, private_note: null, feedback: "f" }]);
  });

  test("a closed school year refuses the texts and keeps them", () => {
    const { db, schoolYear, course } = gradebookFixture();
    setSemesterGrade(db, course.id, "anna", "ws", { privateNote: "p", feedback: "f" });
    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" }).id);
    closeYear(db, schoolYear.id, "2027-07-10");
    for (const body of [{ feedback: "new" }, { privateNote: "" }]) {
      assert.equal(keyOf(() => setSemesterGrade(db, course.id, "anna", "ws", body)), "exam.errors.years.closed", JSON.stringify(body));
    }
    assert.deepEqual(stored(db), [{ override: null, private_note: "p", feedback: "f" }]);
  });

  test("no answer to the student carries the private note, with and without an override or feedback", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", name: "1st test", date: "2026-11-03" }, [["anna", { percent: 70 }]]);
    const secret = "PRIVATE-Parents called on 3 Dec";
    const answers = () => [resultsOf(db, "anna", { today: "2026-11-20" }), resultsOf(db, "anna", { today: "2027-03-01" }), resultsOf(db, "anna")].map((answer) => JSON.stringify(answer));
    for (const [label, input] of [
      ["the note alone", { privateNote: secret }],
      ["with feedback", { feedback: "Gut gemacht, weiter so" }],
      ["with an override", { override: 2 }],
      ["the feedback gone again", { feedback: null }],
    ]) {
      setSemesterGrade(db, course.id, "anna", "ws", input);
      setSemesterGrade(db, course.id, "anna", "ss", { privateNote: secret, ...input });
      for (const json of answers()) {
        assert.ok(!json.includes("PRIVATE-"), `${label}: a student's answer holds the private note`);
        assert.ok(!json.includes("privateNote"), `${label}: a student's answer names the private note`);
      }
    }
    assert.equal(resultsOf(db, "anna", { today: "2026-11-20" }).courses[0].semesters.ws.feedback, null);
    setSemesterGrade(db, course.id, "anna", "ws", { feedback: "Gut gemacht, weiter so" });
    assert.equal(resultsOf(db, "anna", { today: "2026-11-20" }).courses[0].semesters.ws.feedback, "Gut gemacht, weiter so", "the feedback reaches the student");
    assert.equal(studentRecord(db, course.id, "anna").semesters.ws.privateNote, secret, "teachers still see the private note");
  });

  test("migrating to 032 turns a visible comment into feedback and every other into a private note, closed years included", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    const before = readMigrations().slice(0, 31);
    migrate(db, dbPath, before);
    const weights = '{"onlineTests":0,"manualTests":100,"shortTests":0,"presentations":0,"projects":0,"participation":0,"homework":0}';
    db.exec(`
      INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES
        (1, '2025/26', '2025-09-08', '2026-02-16', '2026-07-03', 0),
        (2, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
      INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '3bhif'), (2, 2, '4bhif');
      INSERT INTO student (username) VALUES ('anna'), ('ben');
      INSERT INTO roster_entry (class_id, username, joined_at) VALUES (1, 'anna', 'x'), (1, 'ben', 'x'), (2, 'anna', 'x'), (2, 'ben', 'x');
      INSERT INTO course (id, class_id, subject, weights) VALUES (1, 1, 'WMC', '${weights}'), (2, 2, 'WMC', '${weights}');
      INSERT INTO semester_grade (course_id, username, semester, override, comment, comment_visible, updated_at) VALUES
        (1, 'anna', 'ws', NULL, 'strong oral exam', 1, 'x'),
        (1, 'ben', 'ws', 4, 'talk to parents', 0, 'x'),
        (2, 'anna', 'ws', 2, NULL, 0, 'x'),
        (2, 'ben', 'ss', NULL, 'Gut gemacht', 1, 'x'),
        (2, 'anna', 'ss', NULL, 'hidden', 0, 'x');
      UPDATE school_year SET closed_at = '2026-07-10T00:00:00Z' WHERE id = 1;
    `);

    assert.deepEqual(migrate(db, dbPath), { from: 31, to: readMigrations().length });

    assert.deepEqual(
      db.prepare("SELECT course_id, username, semester, override, private_note, feedback, updated_at FROM semester_grade ORDER BY course_id, username, semester").all().map((row) => ({ ...row })),
      [
        { course_id: 1, username: "anna", semester: "ws", override: null, private_note: null, feedback: "strong oral exam", updated_at: "x" },
        { course_id: 1, username: "ben", semester: "ws", override: 4, private_note: "talk to parents", feedback: null, updated_at: "x" },
        { course_id: 2, username: "anna", semester: "ss", override: null, private_note: "hidden", feedback: null, updated_at: "x" },
        { course_id: 2, username: "anna", semester: "ws", override: 2, private_note: null, feedback: null, updated_at: "x" },
        { course_id: 2, username: "ben", semester: "ss", override: null, private_note: null, feedback: "Gut gemacht", updated_at: "x" },
      ],
      "visible comments became feedback, every other a private note, in the closed year too; overrides stay"
    );
    const columns = db.prepare("SELECT name FROM pragma_table_info('semester_grade')").all().map((row) => row.name);
    assert.ok(!columns.includes("comment") && !columns.includes("comment_visible"), `no comment column is left: ${columns}`);

    const triggers = db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'semester_grade' ORDER BY name").all().map((row) => row.name);
    assert.deepEqual(triggers, ["semester_grade_closed_year_delete", "semester_grade_closed_year_insert", "semester_grade_closed_year_update"]);
    assert.throws(() => db.prepare("UPDATE semester_grade SET feedback = 'x' WHERE course_id = 1").run(), /school year closed/, "the closed year's trigger is back");
    db.prepare("UPDATE semester_grade SET feedback = 'x' WHERE course_id = 2 AND username = 'anna' AND semester = 'ws'").run();
  });
});

describe("a student's own results", () => {
  test("the proposal until an override, the override afterwards, the feedback and never the private note", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", name: "1st test", date: "2026-11-03", maxPoints: 24 }, [["anna", { points: 18 }]]);
    const winter = { today: "2026-11-20" };

    const proposed = resultsOf(db, "anna", winter).courses[0];
    assert.equal(proposed.subject, "WMC");
    assert.deepEqual(Object.keys(proposed.semesters), ["ws"], "the year grade is not shown before the summer semester");
    assert.deepEqual([proposed.semesters.ws.grade, proposed.semesters.ws.fraction, proposed.semesters.ws.overridden], [2, 0.75, false]);
    assert.deepEqual(
      proposed.entries.map((e) => [e.points, e.maxPoints, e.grade, e.name, e.date]),
      [[18, 24, 2, "1st test", "2026-11-03"]],
      "each result with its column's name and date"
    );
    assert.equal(proposed.entries[0].note, null, "a result without a note says so");

    setSemesterGrade(db, course.id, "anna", "ws", { override: 1, privateNote: "strong oral exam" });
    const overridden = resultsOf(db, "anna", winter).courses[0].semesters.ws;
    assert.deepEqual([overridden.grade, overridden.fraction, overridden.overridden, overridden.feedback], [1, null, true, null]);
    assert.ok(!JSON.stringify(overridden).includes('"grade":2,"fraction"'), "the proposal is not part of the answer");
    assert.ok(!("privateNote" in overridden), "the private note has no field in a student's semester");

    setSemesterGrade(db, course.id, "anna", "ws", { feedback: "Gut gemacht" });
    assert.equal(resultsOf(db, "anna", winter).courses[0].semesters.ws.feedback, "Gut gemacht");

    const summer = resultsOf(db, "anna", { today: "2027-02-15" }).courses[0].semesters;
    assert.deepEqual(Object.keys(summer), ["ws", "ss"]);
    assert.deepEqual([summer.ss.grade, summer.ss.fraction], [1, 0.94], "the year builds on the overridden winter");
    assert.deepEqual(summer.ss.winter, { grade: 1, overridden: true });
  });

  test("an answer holds the asking student's data and nobody else's", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", name: "1st test", date: "2026-11-03" }, [["anna", { percent: 90 }], ["ben", { percent: 30 }]]);
    column(db, course, { kind: "test", name: "ben's retake", date: "2026-11-10" }, [["ben", { percent: 40 }]]);
    setSemesterGrade(db, course.id, "ben", "ws", { override: 5, feedback: "about ben", privateNote: "ben's parents" });
    const anna = JSON.stringify(resultsOf(db, "ANNA"));
    assert.ok(anna.includes("1st test"));
    for (const foreign of ["ben", "about ben", "parents", "0.3", "retake"]) assert.ok(!anna.includes(foreign), `anna's answer mentions ${foreign}`);
    assert.deepEqual(resultsOf(db, "carla").courses, [], "someone on no roster has no courses");
  });
});

describe("the grading scale", () => {
  test("starts at 88/75/63/50 and changes every proposal from then on", () => {
    const { db, course } = gradebookFixture();
    assert.deepEqual(readScale(db, course.id), seededScale);
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 80 }]]);
    assert.equal(studentRecord(db, course.id, "anna").semesters.ws.effective, 2);
    updateScale(db, course.id, { 1: 80, 2: 70, 3: 60, 4: 50 });
    assert.equal(studentRecord(db, course.id, "anna").semesters.ws.effective, 1);
  });

  test("refuses thresholds out of order or out of range", () => {
    const { db, course } = gradebookFixture();
    for (const thresholds of [
      { 1: 75, 2: 88, 3: 63, 4: 50 },
      { 1: 88, 2: 75, 3: 63, 4: 63 },
      { 1: 101, 2: 75, 3: 63, 4: 50 },
      { 1: 88, 2: 75, 3: 63, 4: 0 },
      { 1: 88, 2: 75, 3: 63 },
      { 1: 88, 2: 75.25, 3: 63, 4: 50 },
      null,
    ]) {
      assert.throws(() => updateScale(db, course.id, thresholds), InvalidInputError, JSON.stringify(thresholds));
    }
    assert.deepEqual(readScale(db, course.id), seededScale, "nothing changed");
  });
});

describe("presentations and projects", () => {
  /** Weights that put presentations and projects in use, the other categories as before. */
  const inUse = { onlineTests: 30, manualTests: 20, shortTests: 0, presentations: 10, projects: 10, participation: 15, homework: 15 };
  const only = (category) => ({ onlineTests: 0, manualTests: 0, shortTests: 0, presentations: 0, projects: 0, participation: 0, homework: 0, [category]: 100 });
  const keyOf = (fn) => {
    try {
      fn();
    } catch (error) {
      return error.key;
    }
    return null;
  };

  test("migrating from schema 13 keeps every id, result and record, and gives every course both new weights at 0 %, closed years included", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 13));
    db.exec(`
      INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES
        (1, '2025/26', '2025-09-08', '2026-02-16', '2026-07-03', 0),
        (2, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
      INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '3bhif'), (2, 2, '4bhif');
      INSERT INTO student (username) VALUES ('anna'), ('ben');
      INSERT INTO roster_entry (class_id, username, joined_at) VALUES (1, 'anna', 'x'), (1, 'ben', 'x'), (2, 'anna', 'x'), (2, 'ben', 'x');
      INSERT INTO course (id, class_id, subject, weights) VALUES
        (1, 1, 'WMC', '{"onlineTests":40,"manualTests":30,"shortTests":0,"participation":15,"homework":15}'),
        (2, 2, 'WMC', '{"onlineTests":20,"manualTests":20,"shortTests":20,"participation":20,"homework":20}');
      INSERT INTO assessment (id, course_id, kind, name, held_on, max_points, created_at) VALUES
        (4, 1, 'test', '1st test', '2025-11-03', 24, 'x'),
        (5, 1, 'plusminus', 'round', '2026-03-04', NULL, 'x'),
        (8, 2, 'shorttest', 'Quiz', '2026-11-10', 6, 'x'),
        (9, 2, 'homework', 'Essay', '2027-03-01', NULL, 'x');
      INSERT INTO manual_entry (id, assessment_id, username, value, points, created_at, updated_at) VALUES
        (10, 4, 'anna', 0.75, 18, 'x', 'x'), (11, 4, 'ben', 0.25, 6, 'x', 'x'),
        (12, 5, 'anna', 1, NULL, 'x', 'x'),
        (20, 8, 'anna', 0.5, 3, 'x', 'x'), (21, 9, 'ben', 0.9, NULL, 'x', 'x');
      UPDATE school_year SET closed_at = '2026-07-10T00:00:00Z' WHERE id = 1;
    `);
    const rows = (sql) => db.prepare(sql).all().map((row) => ({ ...row }));
    const records = () => [1, 2].flatMap((courseId) => ["anna", "ben"].map((username) => studentRecord(db, courseId, username)));
    const before = { columns: rows("SELECT * FROM assessment ORDER BY id"), results: rows("SELECT * FROM manual_entry ORDER BY id"), records: records() };

    assert.deepEqual(migrate(db, dbPath, beforeParticipationGrades()), { from: 13, to: 18 });

    assert.deepEqual(rows("SELECT * FROM assessment ORDER BY id"), before.columns.map((row) => ({ ...row, project_id: null })), "every column keeps its id and values");
    assert.deepEqual(rows("SELECT * FROM manual_entry ORDER BY id"), before.results.map((row) => ({ ...row, grade: null })), "every result keeps its id and values");
    assert.deepEqual(records(), before.records, "every record, category and proposal is what it was");
    const stored = (id) => JSON.parse(db.prepare("SELECT weights FROM course WHERE id = ?").get(id).weights);
    assert.deepEqual([stored(1).presentations, stored(1).projects, stored(2).presentations, stored(2).projects], [0, 0, 0, 0], "written down, the closed year's course too");
    assert.throws(() => db.prepare("UPDATE course SET language = 'en' WHERE id = 1").run(), /school year closed/, "the closed year's trigger is back");
    assert.throws(() => db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (1, 'test', 'x', '2025-11-03', 'x')").run(), /school year closed/);
    assert.throws(() => db.prepare("DELETE FROM manual_entry WHERE id = 10").run(), /school year closed/);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    const indexes = rows("SELECT name FROM sqlite_master WHERE type = 'index' AND name IN ('assessment_course', 'assessment_project') ORDER BY name");
    assert.deepEqual(indexes.map((index) => index.name), ["assessment_course", "assessment_project"]);
    assert.throws(() => db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (2, 'projectmark', 'x', '2026-11-03', 'x')").run(), /CHECK/, "a mark column needs its project");
  });

  test("a presentation graded 2 counts as the middle of its band, and follows a change of the scale", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: only("presentations") });
    const git = column(db, course, { kind: "presentation", name: "Referat Git", date: "2026-11-10" }, [["anna", { grade: 2 }]]);
    assert.deepEqual([git.category, git.maxPoints], ["presentations", null]);
    const [entry] = studentRecord(db, course.id, "anna").entries;
    close(entry.value, 0.815, "88/75/63/50: grade 2 is the middle of 75 % and 88 %");
    assert.equal(entry.grade, 2);
    assert.equal(courseOverview(db, course.id, "ws").students[0].results[git.id].grade, 2, "the sheet's field shows the grade typed");

    updateScale(db, course.id, { 1: 88, 2: 77, 3: 63, 4: 50 });
    const moved = studentRecord(db, course.id, "anna");
    close(moved.entries[0].value, 0.825, "the midpoint moves with the threshold");
    assert.equal(moved.entries[0].grade, 2, "and the grade stays as typed");
    close(moved.semesters.ws.categories.presentations.fraction, 0.825);
  });

  test("two presentations graded 1 and 3 make the category 0.815, a 2; a grade out of range is refused", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: only("presentations") });
    const git = column(db, course, { kind: "presentation", name: "Referat Git", date: "2026-11-10" }, [["anna", { grade: 1 }]]);
    column(db, course, { kind: "presentation", name: "Referat Docker", date: "2026-12-10" }, [["anna", { grade: 3 }]]);
    const ws = studentRecord(db, course.id, "anna").semesters.ws;
    close(ws.categories.presentations.fraction, 0.815, "the mean grade 2.0 on the curve, not the mean of 1.00 and 0.69");
    assert.deepEqual(ws.proposal.grade, 2);
    for (const bad of [{ grade: 6 }, { grade: 0 }, { grade: 2.5 }, { grade: "2" }, { percent: 80 }]) {
      assert.equal(keyOf(() => setResult(db, git.id, "anna", bad)), "exam.errors.gradebook.gradeRange", JSON.stringify(bad));
    }
    assert.equal(studentRecord(db, course.id, "anna").entries[0].grade, 1, "the result stays as it was");
    assert.equal(keyOf(() => createColumn(db, course.id, { kind: "presentation", date: "2026-11-10", maxPoints: 10 })), "exam.errors.gradebook.noMaxForKind");
  });

  test("a project's end grade counts; its marks count nowhere, and a project without an end grade is left out", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: inUse });
    const webshop = column(db, course, { kind: "project", name: "Webshop", date: "2027-01-20" });
    const marks = ["2027-01-10", "2027-01-12", "2027-01-14"].map((date) => column(db, course, { kind: "projectmark", projectId: webshop.id, date }, [["anna", { mark: "-" }]]));
    assert.deepEqual(marks.map((mark) => [mark.category, mark.projectId]), marks.map(() => ["projects", webshop.id]));
    const withoutGrade = studentRecord(db, course.id, "anna");
    assert.equal(withoutGrade.semesters.ws.categories.projects, undefined, "no end grade: no entry in projects");
    assert.equal(withoutGrade.semesters.ws.proposal, null, "and nothing else counts either");
    assert.deepEqual(withoutGrade.entries.map((entry) => [entry.kind, entry.category, entry.projectName]), marks.map(() => ["projectmark", null, "Webshop"]));

    setResult(db, webshop.id, "anna", { grade: 2 });
    const graded = studentRecord(db, course.id, "anna").semesters.ws;
    close(graded.categories.projects.fraction, 0.815, "three − marks change nothing");
    assert.equal(graded.categories.projects.count, 1);
    close(graded.proposal.fraction, 0.815);
    assert.equal(keyOf(() => setResult(db, marks[0].id, "anna", { grade: 1 })), "exam.errors.gradebook.projectMark", "a mark is + or −");
  });

  test("a project's marks stand right before it and go by its semester, whatever their own dates", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: inUse });
    const talk = createColumn(db, course.id, { kind: "presentation", name: "Talk", date: "2027-03-05" });
    const webshop = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2027-03-01" });
    const early = createColumn(db, course.id, { kind: "projectmark", projectId: webshop.id, name: "early", date: "2027-01-15" });
    const later = createColumn(db, course.id, { kind: "projectmark", projectId: webshop.id, name: "later", date: "2027-02-20" });
    const blog = createColumn(db, course.id, { kind: "project", name: "Blog", date: "2027-02-16" });
    const round = createColumn(db, course.id, { kind: "plusminus", date: "2027-02-16" });
    assert.deepEqual(courseColumns(db, course.id, "ws").map((c) => c.id), [], "the winter sheet shows nothing of Webshop");
    assert.deepEqual(courseColumns(db, course.id, "ss").map((c) => c.id), [talk.id, blog.id, early.id, later.id, webshop.id, round.id]);
    setResult(db, early.id, "anna", { mark: "+" });
    const anna = studentRecord(db, course.id, "anna");
    assert.equal(anna.entries[0].semester, "ss", "a mark's semester is its project's");
    assert.deepEqual(Object.keys(courseOverview(db, course.id, "ss").students[0].results), [String(early.id)]);
  });

  test("deleting a project deletes its mark columns and every result in the project", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: inUse });
    const webshop = column(db, course, { kind: "project", name: "Webshop", date: "2027-01-20" }, [["anna", { grade: 1 }]]);
    column(db, course, { kind: "projectmark", projectId: webshop.id, date: "2027-01-10" }, [["anna", { mark: "+" }], ["ben", { mark: "-" }]]);
    column(db, course, { kind: "projectmark", projectId: webshop.id, date: "2027-01-12" }, [["anna", { mark: "+" }]]);
    const other = column(db, course, { kind: "project", name: "Blog", date: "2027-01-21" });
    const otherMark = column(db, course, { kind: "projectmark", projectId: other.id, date: "2027-01-12" }, [["ben", { mark: "+" }]]);
    assert.deepEqual(deleteColumn(db, otherMark.id), { deleted: otherMark.id, courseId: course.id, results: 1, notes: 0, columns: 0 }, "a mark column goes alone");
    assert.deepEqual(deleteColumn(db, webshop.id), { deleted: webshop.id, courseId: course.id, results: 4, notes: 0, columns: 2 });
    assert.deepEqual(courseColumns(db, course.id).map((c) => c.id), [other.id]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM manual_entry").get().n, 0);
  });

  test("a mark column needs a project of its course, and only a mark column has one", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: inUse });
    const webshop = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2027-01-20" });
    const talk = createColumn(db, course.id, { kind: "presentation", name: "Talk", date: "2027-01-20" });
    const elsewhere = createCourse(db, course.classId, { subject: "POS", weights: inUse });
    const foreign = createColumn(db, elsewhere.id, { kind: "project", name: "Foreign", date: "2027-01-20" });
    const mark = (projectId) => keyOf(() => createColumn(db, course.id, { kind: "projectmark", projectId, date: "2027-01-10" }));
    assert.equal(mark(undefined), "exam.errors.gradebook.projectIdMissing");
    assert.equal(mark("1"), "exam.errors.gradebook.projectIdMissing");
    assert.equal(mark(talk.id), "exam.errors.gradebook.noProject", "a presentation is no project");
    assert.equal(mark(foreign.id), "exam.errors.gradebook.noProject", "another course's project");
    assert.equal(mark(999), "exam.errors.gradebook.noProject");
    assert.equal(keyOf(() => createColumn(db, course.id, { kind: "test", projectId: webshop.id, date: "2027-01-10" })), "exam.errors.gradebook.projectIdNotMark");
    assert.equal(keyOf(() => createColumn(db, course.id, { kind: "projectmark", projectId: webshop.id, date: "2027-01-10", maxPoints: 2 })), "exam.errors.gradebook.noMaxForKind");
  });

  test("a category not in use takes no new column", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: inUse });
    const webshop = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2027-01-20" });
    updateCourse(db, course.id, { weights });
    for (const spec of [{ kind: "presentation" }, { kind: "project" }, { kind: "projectmark", projectId: webshop.id }, { kind: "shorttest" }]) {
      assert.equal(keyOf(() => createColumn(db, course.id, { ...spec, date: "2027-01-10" })), "exam.errors.gradebook.categoryNotInUse", spec.kind);
    }
  });

  test("a category at 0 % is hidden from the sheet, the record and the results, kept, and shown again above 0 %", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 70 }]]);
    const essay = column(db, course, { kind: "homework", name: "Essay", date: "2026-11-05" }, [["anna", { percent: 0 }]]);
    const lab = column(db, course, { kind: "homework", name: "Lab", date: "2026-11-06" }, [["anna", { percent: 0 }]]);
    const shown = { overview: courseOverview(db, course.id, "ws"), record: studentRecord(db, course.id, "anna"), results: resultsOf(db, "anna", { today: "2026-11-20" }) };

    updateCourse(db, course.id, { weights: { ...weights, homework: 0, participation: 30 } });
    const overview = courseOverview(db, course.id, "ws");
    assert.ok(!overview.course.categoriesInUse.includes("homework"));
    assert.ok(!overview.columns.some((c) => c.category === "homework"), "no homework group in the sheet");
    assert.deepEqual(Object.keys(overview.students[0].results).map(Number), [overview.columns[0].id], "nor its results");
    assert.deepEqual(Object.keys(overview.students[0].categories), ["manualTests"]);
    const record = studentRecord(db, course.id, "anna");
    assert.deepEqual(record.entries.map((e) => e.category), ["manualTests"]);
    assert.deepEqual(Object.keys(record.semesters.ws.categories), ["manualTests"]);
    close(record.semesters.ws.proposal.fraction, 0.7, "0/10 in homework does not count");
    const [own] = resultsOf(db, "anna", { today: "2026-11-20" }).courses;
    assert.deepEqual(own.entries.map((e) => e.category), ["manualTests"]);
    assert.deepEqual(Object.keys(own.semesters.ws.categories), ["manualTests"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM manual_entry").get().n, 3, "nothing is deleted");

    updateCourse(db, course.id, { weights });
    assert.deepEqual(courseOverview(db, course.id, "ws"), shown.overview, "both columns and their results are back as they were");
    assert.deepEqual(studentRecord(db, course.id, "anna"), shown.record);
    assert.deepEqual(resultsOf(db, "anna", { today: "2026-11-20" }), shown.results);
    assert.deepEqual([essay.id, lab.id].every((id) => courseOverview(db, course.id, "ws").columns.some((c) => c.id === id)), true);
  });

  test("a student's results carry a grade entry's grade and a mark's project", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: inUse });
    const webshop = column(db, course, { kind: "project", name: "Webshop", date: "2026-11-20" }, [["anna", { grade: 2 }]]);
    column(db, course, { kind: "projectmark", projectId: webshop.id, date: "2026-11-10" }, [["anna", { mark: "+" }]]);
    const [own] = resultsOf(db, "anna", { today: "2026-11-25" }).courses;
    assert.deepEqual(
      own.entries.map((e) => [e.kind, e.category, e.grade, e.projectId, e.projectName]),
      [
        ["projectmark", null, null, webshop.id, "Webshop"],
        ["project", "projects", 2, null, null],
      ]
    );
    close(own.semesters.ws.categories.projects.fraction, 0.815);
  });
});

describe("notes", () => {
  const greeting = "You forgot GreetingService.java (-1)\nOtherwise great.";
  const keyOf = (fn) => {
    try {
      fn();
    } catch (error) {
      return error.key;
    }
    return null;
  };
  const noteRows = (db) => db.prepare("SELECT COUNT(*) AS n FROM result_note").get().n;
  /** A record's semesters - its categories and proposals - which no note may move. */
  const grades = (db, course, username) => studentRecord(db, course.id, username).semesters;

  test("migrating from schema 15 adds an empty table of notes and changes no record or proposal", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 15));
    db.exec(`
      INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES (1, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
      INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '4bhif');
      INSERT INTO student (username) VALUES ('anna'), ('ben');
      INSERT INTO roster_entry (class_id, username, joined_at) VALUES (1, 'anna', 'x'), (1, 'ben', 'x');
      INSERT INTO course (id, class_id, subject, weights) VALUES
        (1, 1, 'WMC', '{"onlineTests":40,"manualTests":30,"shortTests":0,"presentations":0,"projects":0,"participation":15,"homework":15}');
      INSERT INTO assessment (id, course_id, kind, name, held_on, max_points, created_at) VALUES
        (3, 1, 'test', '1st test', '2026-11-03', 24, 'x'), (4, 1, 'homework', 'Essay', '2027-03-01', NULL, 'x');
      INSERT INTO manual_entry (id, assessment_id, username, value, points, created_at, updated_at) VALUES
        (10, 3, 'anna', 0.75, 18, 'x', 'x'), (11, 3, 'ben', 0.25, 6, 'x', 'x'), (12, 4, 'ben', 0.9, NULL, 'x', 'x');
    `);
    const records = () => ["anna", "ben"].map((username) => studentRecord(db, 1, username));
    // The time of a release is the migration's (031), before which a column reads as released without one.
    const sheets = () =>
      ["ws", "ss"].map((semester) => {
        const sheet = courseOverview(db, 1, semester);
        return { ...sheet, columns: sheet.columns.map(({ releasedAt, ...c }) => c) };
      });
    const before = { records: records(), sheets: sheets() };

    assert.deepEqual(migrate(db, dbPath), { from: 15, to: readMigrations().length });
    assert.equal(noteRows(db), 0, "the table is there, and empty");
    assert.deepEqual(
      records(),
      before.records.map((record) => ({ ...record, entries: record.entries.map((entry) => ({ ...entry, note: null })) })),
      "every record and proposal is what it was, each entry now saying it has no note"
    );
    assert.deepEqual(
      sheets(),
      before.sheets.map((sheet) => ({
        ...sheet,
        columns: sheet.columns.map((c) => ({ ...c, notes: 0 })),
        students: sheet.students.map((row) => ({ ...row, notes: {} })),
        left: sheet.left.map((row) => ({ ...row, notes: {} })),
      }))
    );
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  });

  test("a note beside a result, without one, kept when the value goes, and gone while the value stays", () => {
    const { db, course } = gradebookFixture();
    const homework = column(db, course, { kind: "homework", name: "Greeting service", date: "2026-11-05", maxPoints: 10 });
    const before = grades(db, course, "anna");

    setResult(db, homework.id, "anna", { points: 9 });
    const withResult = grades(db, course, "anna");
    assert.deepEqual(setNote(db, course.id, homework.id, "anna", greeting.replace("\n", "\r\n")), { note: greeting }, "stored with its line break as \\n");
    assert.deepEqual(grades(db, course, "anna"), withResult, "the note moves no proposal");
    assert.deepEqual(setNote(db, course.id, String(homework.id), "anna", greeting), { note: greeting }, "a second write replaces it");
    assert.equal(noteRows(db), 1, "one note per cell");

    deleteResult(db, homework.id, "anna");
    assert.equal(courseOverview(db, course.id, "ws").students[0].notes[homework.id], greeting, "emptying the value keeps the note");
    assert.deepEqual(grades(db, course, "anna"), before, "the homework category is computed without the column");

    setResult(db, homework.id, "anna", { points: 9 });
    assert.deepEqual(deleteNote(db, course.id, homework.id, "anna"), { note: null });
    const row = courseOverview(db, course.id, "ws").students[0];
    assert.deepEqual([row.results[homework.id].points, row.notes[homework.id]], [9, undefined], "removing the note keeps the value");

    setNote(db, course.id, homework.id, "ben", "Not handed in, due Friday");
    assert.deepEqual(setNote(db, course.id, homework.id, "ben", "  \n\t "), { note: null }, "white space only removes it");
    assert.equal(noteRows(db), 0);
  });

  test("a note is at most 4000 characters, and a refused one leaves the stored note as it was", () => {
    const { db, course } = gradebookFixture();
    const homework = column(db, course, { kind: "homework", date: "2026-11-05" });
    const long = "é".repeat(4000);
    assert.deepEqual(setNote(db, course.id, homework.id, "anna", long), { note: long }, "4000 characters, whatever their bytes");
    assert.equal(keyOf(() => setNote(db, course.id, homework.id, "anna", `${long}x`)), "exam.errors.gradebook.noteTooLong");
    assert.equal(courseOverview(db, course.id, "ws").students[0].notes[homework.id], long);
    assert.equal(keyOf(() => setNote(db, course.id, homework.id, "anna", 42)), "exam.errors.gradebook.noteText");
  });

  test("a note needs a column of the course and a student on its roster", () => {
    const { db, klass, course } = gradebookFixture();
    const homework = column(db, course, { kind: "homework", date: "2026-11-05" });
    const other = createCourse(db, klass.id, { subject: "NVS", language: "en", weights });
    const foreign = column(db, other, { kind: "homework", date: "2026-11-05" });
    assert.throws(() => setNote(db, course.id, foreign.id, "anna", "x"), NotFoundError, "a column of another course");
    assert.throws(() => setNote(db, course.id, "test-999", "anna", "x"), NotFoundError, "no such online test");
    assert.throws(() => setNote(db, course.id, "nonsense", "anna", "x"), NotFoundError);
    assert.equal(keyOf(() => setNote(db, course.id, homework.id, "carla", "x")), "exam.errors.gradebook.notOnCourseRoster");
    assert.equal(noteRows(db), 0);
  });

  test("notes in the sheet by semester, in the record and in the student's own results, never another student's", () => {
    const { db, course } = gradebookFixture();
    const test1 = column(db, course, { kind: "test", name: "1st test", date: "2026-11-03", maxPoints: 24 }, [["anna", { points: 18 }]]);
    const homework = column(db, course, { kind: "homework", name: "Greeting service", date: "2026-11-05", maxPoints: 10 });
    const summer = column(db, course, { kind: "homework", name: "Essay", date: "2027-03-01" });
    const before = { anna: grades(db, course, "anna"), ben: grades(db, course, "ben") };
    setNote(db, course.id, test1.id, "anna", greeting);
    setNote(db, course.id, homework.id, "anna", "Not handed in, due Friday");
    setNote(db, course.id, summer.id, "anna", "Summer");
    setNote(db, course.id, homework.id, "ben", "Ben's secret");
    assert.deepEqual({ anna: grades(db, course, "anna"), ben: grades(db, course, "ben") }, before, "no note moves a proposal");

    const ws = courseOverview(db, course.id, "ws");
    assert.deepEqual(ws.students.find((r) => r.username === "anna").notes, { [test1.id]: greeting, [homework.id]: "Not handed in, due Friday" });
    assert.deepEqual(courseOverview(db, course.id, "ss").students.find((r) => r.username === "anna").notes, { [summer.id]: "Summer" });
    assert.deepEqual([ws.columns.find((c) => c.id === homework.id).notes, ws.columns.find((c) => c.id === homework.id).results], [2, 0]);

    const record = studentRecord(db, course.id, "anna");
    assert.deepEqual(
      record.entries.map((e) => [e.name, e.points, e.note, e.semester]),
      [
        ["1st test", 18, greeting, "ws"],
        ["Greeting service", null, "Not handed in, due Friday", "ws"],
        ["Essay", null, "Summer", "ss"],
      ],
      "a note-only cell is an item with no result"
    );
    const item = record.entries[1];
    assert.deepEqual([item.value, item.grade, item.kind, item.category, item.date, item.maxPoints], [null, null, "homework", "homework", "2026-11-05", 10]);
    assert.equal(record.semesters.ws.categories.homework, undefined, "and is no entry of its category");

    const [own] = resultsOf(db, "anna", { today: "2027-03-02" }).courses;
    assert.deepEqual(own.entries.map((e) => [e.name, e.points, e.note]), record.entries.map((e) => [e.name, e.points, e.note]));
    assert.ok(!JSON.stringify(resultsOf(db, "anna", { today: "2027-03-02" })).includes("Ben's secret"), "nobody else's note");
    const [bens] = resultsOf(db, "ben", { today: "2027-03-02" }).courses;
    assert.deepEqual(bens.entries.map((e) => [e.name, e.note]), [["Greeting service", "Ben's secret"]]);
  });

  test("a category weighted 0 % hides its notes with it, and shows them again above 0 %", () => {
    const { db, course } = gradebookFixture();
    const homework = column(db, course, { kind: "homework", name: "Essay", date: "2026-11-05" });
    setNote(db, course.id, homework.id, "anna", "Not handed in");
    updateCourse(db, course.id, { weights: { ...weights, homework: 0, participation: 30 } });
    assert.deepEqual(courseOverview(db, course.id, "ws").students[0].notes, {});
    assert.deepEqual(studentRecord(db, course.id, "anna").entries, []);
    assert.deepEqual(resultsOf(db, "anna", { today: "2026-11-20" }).courses[0].entries, []);
    updateCourse(db, course.id, { weights });
    assert.deepEqual(resultsOf(db, "anna", { today: "2026-11-20" }).courses[0].entries.map((e) => e.note), ["Not handed in"]);
  });

  test("a project's mark columns carry notes, shown under the project, and both go when the project is deleted", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: { onlineTests: 30, manualTests: 20, shortTests: 0, presentations: 10, projects: 10, participation: 15, homework: 15 } });
    const webshop = column(db, course, { kind: "project", name: "Webshop", date: "2026-11-20" });
    const mark = column(db, course, { kind: "projectmark", projectId: webshop.id, date: "2026-11-10" }, [["anna", { mark: "+" }]]);
    setNote(db, course.id, mark.id, "anna", "Good stand-up");
    setNote(db, course.id, mark.id, "ben", "Missing");
    setNote(db, course.id, webshop.id, "ben", "Ask about the cart");
    const [own] = resultsOf(db, "ben", { today: "2026-11-25" }).courses;
    assert.deepEqual(
      own.entries.map((e) => [e.kind, e.value, e.projectId, e.projectName, e.note]),
      [
        ["projectmark", null, webshop.id, "Webshop", "Missing"],
        ["project", null, null, null, "Ask about the cart"],
      ]
    );
    assert.equal(courseColumns(db, course.id).find((c) => c.id === webshop.id).notes, 3, "a project counts its marks' notes");
    assert.deepEqual(deleteColumn(db, webshop.id), { deleted: webshop.id, courseId: course.id, results: 1, notes: 3, columns: 1 });
    assert.equal(noteRows(db), 0);
  });

  test("deleting a column takes its notes, a column holding notes only included", () => {
    const { db, course } = gradebookFixture();
    const homework = column(db, course, { kind: "homework", date: "2026-11-05" });
    const kept = column(db, course, { kind: "homework", date: "2026-11-06" });
    setNote(db, course.id, homework.id, "anna", "a");
    setNote(db, course.id, homework.id, "ben", "b");
    setNote(db, course.id, kept.id, "ben", "c");
    assert.deepEqual(deleteColumn(db, homework.id), { deleted: homework.id, courseId: course.id, results: 0, notes: 2, columns: 0 });
    assert.deepEqual(db.prepare("SELECT text FROM result_note").all().map((row) => row.text), ["c"]);
  });

  test("a closed year refuses a note being set, changed or removed", () => {
    const { db, schoolYear, course } = gradebookFixture();
    const homework = column(db, course, { kind: "homework", date: "2026-11-05" });
    setNote(db, course.id, homework.id, "anna", "kept");
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" });
    setCurrentYear(db, next.id);
    closeYear(db, schoolYear.id, "2027-07-10");
    const refused = (fn) => {
      try {
        fn();
      } catch (error) {
        const refusal = asRefusal(error);
        return refusal instanceof ConflictError ? refusal.key : null;
      }
      return null;
    };
    assert.equal(refused(() => setNote(db, course.id, homework.id, "ben", "new")), "exam.errors.years.closed");
    assert.equal(refused(() => setNote(db, course.id, homework.id, "anna", "changed")), "exam.errors.years.closed");
    assert.equal(refused(() => deleteNote(db, course.id, homework.id, "anna")), "exam.errors.years.closed");
    assert.deepEqual(db.prepare("SELECT username, text FROM result_note").all().map((row) => ({ ...row })), [{ username: "anna", text: "kept" }]);
  });
});

describe("participation as grades", () => {
  const onlyParticipation = { onlineTests: 0, manualTests: 0, shortTests: 0, presentations: 0, projects: 0, participation: 100, homework: 0 };
  const keyOf = (fn) => {
    try {
      fn();
    } catch (error) {
      return error.key;
    }
    return null;
  };

  test("a participation column takes a grade, and + o - as the grades 1, 3 and 5, each worth the grade curve at it", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: onlyParticipation });
    const round = createColumn(db, course.id, { kind: "plusminus", date: "2026-11-04" });
    const cases = [
      [{ grade: 2 }, 2, 0.815],
      [{ mark: "+" }, 1, 1],
      [{ mark: "o" }, 3, 0.69],
      [{ mark: "O" }, 3, 0.69],
      [{ mark: "-" }, 5, 0.25],
      [{ mark: "−" }, 5, 0.25],
    ];
    for (const [input, grade, value] of cases) {
      const row = setResult(db, round.id, "anna", input);
      assert.equal(row.results[round.id].grade, grade, `${JSON.stringify(input)}: the sheet shows the grade`);
      const [entry] = studentRecord(db, course.id, "anna").entries;
      assert.deepEqual([entry.category, entry.grade], ["participation", grade], JSON.stringify(input));
      close(entry.value, value, `${JSON.stringify(input)}: the grade curve on 88/75/63/50`);
    }
    close(studentRecord(db, course.id, "anna").semesters.ws.categories.participation.fraction, 0.25);
  });

  test("only ones in participation are 100 % and pull no other category down; ben without any is not better off", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 98 }], ["ben", { percent: 98 }]]);
    for (const date of ["2026-11-04", "2026-11-11", "2026-11-18"]) column(db, course, { kind: "plusminus", date }, [["anna", { grade: 1 }]]);
    const anna = studentRecord(db, course.id, "anna").semesters.ws;
    assert.deepEqual(anna.categories.participation, { fraction: 1, count: 3, grade: 1 });
    // 30 % at 0.98 and 15 % at 1.00, scaled to 45 %: above the tests alone.
    close(anna.proposal.fraction, (30 * 0.98 + 15 * 1) / 45);
    const ben = studentRecord(db, course.id, "ben").semesters.ws;
    close(ben.proposal.fraction, 0.98);
    assert.ok(anna.proposal.fraction > ben.proposal.fraction, "a Sehr gut in participation lifts, it never lowers");
  });

  test("the participation grades 3 and 5 make a 4, 4 and 5 a 4, 1 and 2 a 1, by the columns' weights", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: onlyParticipation });
    const first = createColumn(db, course.id, { kind: "plusminus", date: "2026-11-04" });
    const second = createColumn(db, course.id, { kind: "plusminus", date: "2026-11-11" });
    const category = (a, b) => {
      setResult(db, first.id, "anna", { grade: a });
      return setResult(db, second.id, "anna", { grade: b }).categories.participation;
    };
    assert.deepEqual([category(3, 5).grade, category(4, 5).grade, category(1, 2).grade], [4, 4, 1]);
    close(category(3, 5).fraction, 0.565, "the mean grade 4.0");
    assert.equal(category(4, 5).fraction, 0.5, "the mean grade 4.5 is the threshold of the 4");
    assert.equal(category(1, 2).fraction, 0.88, "the mean grade 1.5 is the threshold of the 1");
    updateColumn(db, second.id, { weight: 50 });
    // (1 x 100 + 3 x 50) / 150 = 1.667
    close(category(1, 3).fraction, 0.88 - 0.13 / 6);
    assert.equal(category(1, 3).grade, 2);
    assert.equal(resultsOf(db, "anna").courses[0].semesters.ws.categories.participation.grade, 2, "the student's own results follow the same rule");
  });

  test("anything but a grade from 1 to 5 or a shortcut is refused, and the result stays", () => {
    const { db, course } = gradebookFixture();
    const round = column(db, course, { kind: "plusminus", date: "2026-11-04" }, [["anna", { grade: 2 }]]);
    for (const bad of [{ mark: "++" }, { mark: "x" }, { grade: 0 }, { grade: 6 }, { grade: 2.5 }, { grade: "2" }, { percent: 80 }, {}]) {
      assert.equal(keyOf(() => setResult(db, round.id, "anna", bad)), "exam.errors.gradebook.participationGrade", JSON.stringify(bad));
    }
    assert.equal(studentRecord(db, course.id, "anna").entries[0].grade, 2, "the result stays as it was");
    assert.equal(keyOf(() => createColumn(db, course.id, { kind: "plusminus", date: "2026-11-04", maxPoints: 10 })), "exam.errors.gradebook.participationMax");
  });

  test("migrating to 019 turns + into 1 and − into 5, closed years included, and leaves a project's marks and every note and date", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, beforeParticipationGrades());
    const allWeights = '{"onlineTests":0,"manualTests":0,"shortTests":0,"presentations":0,"projects":10,"participation":90,"homework":0}';
    db.exec(`
      INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES
        (1, '2025/26', '2025-09-08', '2026-02-16', '2026-07-03', 0),
        (2, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
      INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '3bhif'), (2, 2, '4bhif');
      INSERT INTO student (username) VALUES ('anna'), ('ben');
      INSERT INTO roster_entry (class_id, username, joined_at) VALUES (1, 'anna', 'x'), (1, 'ben', 'x'), (2, 'anna', 'x'), (2, 'ben', 'x');
      INSERT INTO course (id, class_id, subject, weights) VALUES (1, 1, 'WMC', '${allWeights}'), (2, 2, 'WMC', '${allWeights}');
      INSERT INTO assessment (id, course_id, kind, name, held_on, max_points, created_at, project_id) VALUES
        (4, 1, 'plusminus', 'old round', '2026-03-04', NULL, 'x', NULL),
        (5, 2, 'plusminus', 'round', '2026-10-02', NULL, 'x', NULL),
        (6, 2, 'project', 'Webshop', '2026-11-20', NULL, 'x', NULL),
        (7, 2, 'projectmark', 'check', '2026-11-10', NULL, 'x', 6);
      INSERT INTO manual_entry (id, assessment_id, username, value, points, grade, created_at, updated_at) VALUES
        (10, 4, 'anna', 1, NULL, NULL, 'x', 'x'), (11, 4, 'ben', 0, NULL, NULL, 'x', 'x'),
        (20, 5, 'anna', 1, NULL, NULL, 'x', 'x'), (21, 5, 'ben', 0, NULL, NULL, 'x', 'x'),
        (30, 7, 'anna', 1, NULL, NULL, 'x', 'x'), (31, 7, 'ben', 0, NULL, NULL, 'x', 'x');
      INSERT INTO result_note (assessment_id, username, text, created_at, updated_at) VALUES (5, 'ben', 'was ill', 'x', 'x'), (4, 'anna', 'kept', 'x', 'x');
      UPDATE school_year SET closed_at = '2026-07-10T00:00:00Z' WHERE id = 1;
    `);
    const rows = (sql) => db.prepare(sql).all().map((row) => ({ ...row }));
    const before = { columns: rows("SELECT * FROM assessment ORDER BY id"), notes: rows("SELECT * FROM result_note ORDER BY id") };

    assert.deepEqual(migrate(db, dbPath), { from: 18, to: readMigrations().length });

    assert.deepEqual(
      rows("SELECT id, assessment_id, username, value, points, grade FROM manual_entry ORDER BY id"),
      [
        { id: 10, assessment_id: 4, username: "anna", value: 0.94, points: null, grade: 1 },
        { id: 11, assessment_id: 4, username: "ben", value: 0.25, points: null, grade: 5 },
        { id: 20, assessment_id: 5, username: "anna", value: 0.94, points: null, grade: 1 },
        { id: 21, assessment_id: 5, username: "ben", value: 0.25, points: null, grade: 5 },
        { id: 30, assessment_id: 7, username: "anna", value: 1, points: null, grade: null },
        { id: 31, assessment_id: 7, username: "ben", value: 0, points: null, grade: null },
      ],
      "+ is 1 at 0.94, − is 5 at 0.25, in the closed year too; a project's marks stay + and −"
    );
    assert.deepEqual(
      rows("SELECT * FROM assessment ORDER BY id"),
      before.columns.map((c) => ({ ...c, released_at: null, weight: 100, name_from_handout: 0, due_follows: 0, due_entry_id: null, exam_mode: null })),
      "every column keeps its name and date; none of these kinds has a release (031), each weighs 100 % (033), each name typed (052), no due date following (053), none is an exam (061)"
    );
    assert.deepEqual(rows("SELECT * FROM result_note ORDER BY id"), before.notes, "every note stays");

    const anna = studentRecord(db, 2, "anna");
    const round = anna.entries.find((entry) => entry.columnId === 5);
    assert.deepEqual([round.grade, round.date], [1, "2026-10-02"]);
    close(anna.semesters.ws.categories.participation.fraction, 1, "a + from before counts as the grade 1, 100 %");
    const mark = anna.entries.find((entry) => entry.columnId === 7);
    assert.deepEqual([mark.grade, mark.value, mark.category], [null, 1, null], "a project's mark counts nowhere, as before");
    assert.equal(studentRecord(db, 1, "ben").entries[0].grade, 5, "the closed year's − is a 5");

    assert.throws(() => db.prepare("UPDATE manual_entry SET value = 0.5 WHERE id = 10").run(), /school year closed/, "the closed year's trigger is back");
    db.prepare("UPDATE manual_entry SET value = 0.5 WHERE id = 20").run();
  });
});

describe("the factor A:B of an offline test", () => {
  /**
   * An offline test of the course with its column out of `maxPoints` (null
   * for percent), handout B unless `twoHandouts` is false, and one started
   * sitting for anna and ben, both present in group A. Written straight into
   * the tables, so no corpus is needed for the handouts.
   */
  function offlineTest(db, course, { maxPoints = 24, twoHandouts = true } = {}) {
    const at = "2026-11-03T08:00:00.000Z";
    const columnId = Number(
      db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, max_points, created_at) VALUES (?, 'test', 'LT1', '2026-11-03', ?, ?)").run(course.id, maxPoints, at)
        .lastInsertRowid
    );
    const testId = Number(
      db
        .prepare(
          `INSERT INTO test (course_id, name, kind, duration_s, handout_a, handout_b, assessment_id, created_at, updated_at)
           VALUES (?, 'LT1', 'offline', 6000, 'POS/A.md', ?, ?, ?, ?)`
        )
        .run(course.id, twoHandouts ? "POS/B.md" : null, columnId, at, at).lastInsertRowid
    );
    const sittingId = sitting(db, testId, at, ["anna", "ben"]);
    return { columnId, testId, sittingId };
  }

  /** A started sitting of `testId` at `at` for `usernames`, everyone present in group A. */
  function sitting(db, testId, at, usernames) {
    const closes = new Date(Date.parse(at) + 6000 * 1000).toISOString();
    const id = Number(
      db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, makeup, created_at, started_at) VALUES (?, ?, ?, 6000, 0, ?, ?)").run(testId, at, closes, at, at)
        .lastInsertRowid
    );
    for (const username of usernames) db.prepare("INSERT INTO sitting_participant (sitting_id, username) VALUES (?, ?)").run(id, username);
    return id;
  }

  const counted = (db, course, columnId, username) =>
    courseOverview(db, course.id, "ws").students.find((row) => row.username === username).results[columnId];

  test("the migration keeps every test at 1:1 and refuses both groups raised", () => {
    const db = freshDatabase();
    const { course } = (() => {
      const schoolYear = createYear(db, year);
      const klass = createClass(db, schoolYear.id, { name: "4BHIF", students: [{ username: "anna" }, { username: "ben" }] });
      return { course: createCourse(db, klass.id, { subject: "WMC", language: "en", weights }) };
    })();
    const { testId } = offlineTest(db, course);
    assert.deepEqual({ ...db.prepare("SELECT group_factor_a AS a, group_factor_b AS b FROM test WHERE id = ?").get(testId) }, { a: 1, b: 1 });
    assert.throws(() => db.prepare("UPDATE test SET group_factor_a = 1.2, group_factor_b = 1.1 WHERE id = ?").run(testId), /CHECK/);
    assert.throws(() => db.prepare("UPDATE test SET group_factor_b = 2.5 WHERE id = ?").run(testId), /CHECK/);
    db.prepare("UPDATE test SET group_factor_b = 1.2 WHERE id = ?").run(testId);
  });

  test("raises the group's results by its factor, capped at the full result, and leaves the other group and the stored points alone", () => {
    const { db, course } = gradebookFixture();
    const { columnId, sittingId } = offlineTest(db, course);
    setAttendance(db, sittingId, "ben", { group: "B" });
    setResult(db, columnId, "anna", { points: 18 });
    setResult(db, columnId, "ben", { points: 18 });
    const column = updateColumn(db, columnId, { groupFactor: { a: 1, b: 1.2 } });
    assert.deepEqual([column.groupFactor, column.twoHandouts], [{ a: 1, b: 1.2 }, true]);

    const ben = counted(db, course, columnId, "ben");
    assert.equal(ben.points, 18, "the field still shows the points entered");
    assert.equal(ben.enteredValue, 0.75);
    assert.equal(Math.round(ben.value * 1000) / 1000, 0.9, "18 / 24 × 1.20");
    assert.deepEqual([ben.group, ben.factor], ["B", 1.2]);
    assert.deepEqual(counted(db, course, columnId, "anna"), { value: 0.75, points: 18, group: "A", factor: 1, enteredValue: 0.75 }, "group A as entered");
    assert.equal(db.prepare("SELECT value FROM manual_entry WHERE assessment_id = ? AND username = 'ben'").get(columnId).value, 0.75, "nothing is written");

    setResult(db, columnId, "ben", { points: 22 });
    assert.equal(counted(db, course, columnId, "ben").value, 1, "22 / 24 × 1.20 is capped at 100 %");

    updateColumn(db, columnId, { groupFactor: { a: 1.1, b: 1 } });
    assert.equal(Math.round(counted(db, course, columnId, "anna").value * 1000) / 1000, 0.825, "handout A was the harder one");
    assert.equal(Math.round(counted(db, course, columnId, "ben").value * 10000) / 10000, Math.round((22 / 24) * 10000) / 10000);
    updateColumn(db, columnId, { groupFactor: { a: 1, b: 1 } });
    assert.equal(counted(db, course, columnId, "anna").value, 0.75, "back in the middle, both count as entered");
  });

  test("a percent column is raised too, and one handout ignores a stored factor", () => {
    const { db, course } = gradebookFixture();
    const { columnId, testId, sittingId } = offlineTest(db, course, { maxPoints: null });
    setAttendance(db, sittingId, "ben", { group: "B" });
    setResult(db, columnId, "ben", { percent: 50 });
    updateColumn(db, columnId, { groupFactor: { a: 1, b: 1.5 } });
    assert.equal(counted(db, course, columnId, "ben").value, 0.75);
    assert.equal(counted(db, course, columnId, "ben").enteredValue, 0.5, "the percent typed stays readable");

    db.prepare("UPDATE test SET handout_b = NULL WHERE id = ?").run(testId);
    assert.deepEqual(counted(db, course, columnId, "ben"), { value: 0.5, points: null }, "no factor counts with one handout");
    assert.deepEqual(db.prepare("SELECT group_factor_b AS b FROM test WHERE id = ?").get(testId).b, 1.5, "but it is kept");
    assert.equal(updateColumn(db, columnId, {}).twoHandouts, false);
  });

  test("the proposal, the year grade and the student's results use the counted value; a regrouping takes effect without a write", () => {
    const { db, course } = gradebookFixture();
    const { columnId, sittingId } = offlineTest(db, course);
    setResult(db, columnId, "anna", { points: 18 });
    updateColumn(db, columnId, { groupFactor: { a: 1, b: 1.2 } });
    const proposalOf = () => courseOverview(db, course.id, "ws").students.find((row) => row.username === "anna").proposal;
    assert.equal(proposalOf().fraction, 0.75, "in group A, as entered");
    const stamp = db.prepare("SELECT updated_at FROM manual_entry WHERE assessment_id = ?").get(columnId).updated_at;

    setAttendance(db, sittingId, "anna", { group: "B" });
    assert.equal(Math.round(proposalOf().fraction * 1000) / 1000, 0.9, "moved to group B, the proposal follows");
    assert.equal(proposalOf().grade, 1);
    assert.equal(db.prepare("SELECT updated_at FROM manual_entry WHERE assessment_id = ?").get(columnId).updated_at, stamp, "no write to the result");

    const ss = courseOverview(db, course.id, "ss").students.find((row) => row.username === "anna");
    assert.equal(Math.round(ss.proposal.fraction * 1000) / 1000, 0.9, "the year grade builds on the counted value");

    // The student sees the test once it is released (offline-test-grade-release).
    setRelease(db, db.prepare("SELECT id FROM test WHERE assessment_id = ?").get(columnId).id, true);
    const own = resultsOf(db, "anna", { today: "2026-11-20" }).courses[0];
    assert.deepEqual(
      own.entries.map((entry) => [entry.points, entry.maxPoints, entry.group, entry.factor, entry.enteredValue, Math.round(entry.value * 1000) / 1000, entry.grade]),
      [[18, 24, "B", 1.2, 0.75, 0.9, 1]]
    );
    assert.equal(Math.round(own.semesters.ws.fraction * 1000) / 1000, 0.9);
    const record = studentRecord(db, course.id, "anna").entries[0];
    assert.deepEqual([record.factor, record.group], [1.2, "B"]);
  });

  test("the evaluation counts a raised group's result as the sheet does", () => {
    const { db, course } = gradebookFixture();
    const { columnId, sittingId } = offlineTest(db, course);
    setAttendance(db, sittingId, "ben", { group: "B" });
    setResult(db, columnId, "anna", { points: 15 });
    setResult(db, columnId, "ben", { points: 15 });
    updateColumn(db, columnId, { groupFactor: { a: 1, b: 1.2 } });
    const evaluation = evaluateColumn(db, course.id, columnId);
    assert.deepEqual(evaluation.distribution, { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 }, "ben's 15 / 24 × 1.20 is 75 %, a 2; anna's 62.5 % a 4");
    close(evaluation.averageFraction, (0.625 + 0.75) / 2);
  });

  test("refuses a factor out of range, both raised, and on a column without two handouts, leaving it unchanged", () => {
    const { db, course } = gradebookFixture();
    const { columnId } = offlineTest(db, course);
    updateColumn(db, columnId, { groupFactor: { a: 1, b: 1.2 } });
    const refused = (input) => assert.throws(() => updateColumn(db, columnId, { groupFactor: input }), (error) => error.key === "exam.errors.gradebook.groupFactorRange", JSON.stringify(input));
    refused({ a: 1, b: 2.5 });
    refused({ a: 1.1, b: 1.2 });
    refused({ a: 0.8, b: 1 });
    refused({ a: "x", b: 1 });
    refused(null);
    assert.deepEqual(courseColumns(db, course.id).find((c) => c.id === columnId).groupFactor, { a: 1, b: 1.2 }, "the factor stays as it was");
    assert.deepEqual(updateColumn(db, columnId, { groupFactor: { a: 1, b: 1.234 } }).groupFactor, { a: 1, b: 1.25 }, "rounded to the grid of 0.05");

    const single = offlineTest(db, course, { twoHandouts: false }).columnId;
    const manual = column(db, course, { kind: "test", name: "Paper", date: "2026-11-04", maxPoints: 10 });
    for (const id of [single, manual.id]) {
      assert.throws(() => updateColumn(db, id, { groupFactor: { a: 1, b: 1.2 } }), (error) => error.key === "exam.errors.gradebook.noGroupFactor");
    }
    assert.equal(manual.groupFactor, undefined, "an ordinary column carries no factor");
  });
});

describe("a test's evaluation for its class", () => {
  /** A course whose class has `count` students, s01 to s<count>. */
  function classOf(count) {
    const db = freshDatabase();
    const schoolYear = createYear(db, year);
    const students = Array.from({ length: count }, (_, index) => ({ username: `s${String(index + 1).padStart(2, "0")}` }));
    const klass = createClass(db, schoolYear.id, { name: "4BHIF", students });
    const course = createCourse(db, klass.id, { subject: "WMC", language: "en", weights });
    return { db, klass, course, students: students.map((student) => student.username) };
  }

  /** An online test of the course with one sitting, and an attempt per `[username, score or null]`, out of 4. */
  function onlineTest(db, course, attempts = []) {
    const at = "2026-11-10T08:00:00.000Z";
    const testId = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'HTTP caching', ?, ?)").run(course.id, at, at).lastInsertRowid);
    const sittingId = Number(
      db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, makeup, created_at) VALUES (?, ?, ?, 3000, 0, ?)").run(testId, at, "2026-11-10T09:00:00.000Z", at)
        .lastInsertRowid
    );
    for (const [username, score] of attempts) {
      db.prepare("INSERT INTO attempt (test_id, sitting_id, username, started_at, deadline, submitted_at, score, question_count) VALUES (?, ?, ?, ?, ?, ?, ?, 4)").run(
        testId,
        sittingId,
        username,
        at,
        "2026-11-10T09:00:00.000Z",
        score === null ? null : "2026-11-10T08:40:00.000Z",
        score
      );
    }
    return testId;
  }

  test("a test out of 24: the distribution, the average grade and the average percentage", () => {
    const { db, course, students } = classOf(4);
    const results = [22, 18, 16, 11].map((points, index) => [students[index], { points }]);
    const created = column(db, course, { kind: "test", name: "1st test", date: "2026-11-03", maxPoints: 24 }, results);
    const evaluation = evaluateColumn(db, course.id, String(created.id));
    assert.deepEqual(evaluation.column, { key: String(created.id), name: "1st test", date: "2026-11-03", category: "manualTests" });
    assert.deepEqual(evaluation.distribution, { 1: 1, 2: 1, 3: 1, 4: 0, 5: 1 });
    assert.deepEqual([evaluation.results, evaluation.missing], [4, 0]);
    close(evaluation.averageGrade, 2.75, "the average grade");
    close(evaluation.averageFraction, 67 / 96, "the average fraction");
    assert.equal(Math.round(evaluation.averageGrade * 10) / 10, 2.8);
    assert.equal(Math.round(evaluation.averageFraction * 100), 70);
  });

  test("a column without results: every grade 0, no averages, the whole roster missing", () => {
    const { db, course } = classOf(25);
    updateCourse(db, course.id, { weights: { ...weights, shortTests: 10, homework: 5 } });
    const created = column(db, course, { kind: "shorttest", name: "Quiz", date: "2026-11-03", maxPoints: 6 });
    const evaluation = evaluateColumn(db, course.id, created.id);
    assert.deepEqual(evaluation.distribution, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 });
    assert.deepEqual([evaluation.results, evaluation.missing, evaluation.averageGrade, evaluation.averageFraction], [0, 25, null, null]);
    assert.equal(evaluation.column.category, "shortTests");
  });

  test("22 of 25 with a result leaves 3 missing", () => {
    const { db, course, students } = classOf(25);
    const results = students.slice(0, 22).map((username) => [username, { points: 12 }]);
    const created = column(db, course, { kind: "test", name: "1st test", date: "2026-11-03", maxPoints: 24 }, results);
    const evaluation = evaluateColumn(db, course.id, created.id);
    assert.deepEqual([evaluation.results, evaluation.missing, evaluation.distribution[4]], [22, 3, 22]);
  });

  test("an online test counts its submitted attempts only; one still writing is missing", () => {
    const { db, course, students } = classOf(3);
    const testId = onlineTest(db, course, [
      [students[0], 4],
      [students[1], 2],
      [students[2], null],
    ]);
    const evaluation = evaluateColumn(db, course.id, `test-${testId}`);
    assert.deepEqual(evaluation.column, { key: `test-${testId}`, name: "HTTP caching", date: "2026-11-10", category: "onlineTests" });
    assert.deepEqual(evaluation.distribution, { 1: 1, 2: 0, 3: 0, 4: 1, 5: 0 });
    assert.deepEqual([evaluation.results, evaluation.missing], [2, 1]);
    close(evaluation.averageFraction, 0.75);
  });

  test("a student who left counts with a result and is never missing without one", () => {
    const { db, klass, course, students } = classOf(4);
    const created = column(db, course, { kind: "test", name: "1st test", date: "2026-11-03", maxPoints: 24 }, [
      [students[0], { points: 22 }],
      [students[1], { points: 13 }],
    ]);
    removeFromRoster(db, klass.id, students[1]);
    removeFromRoster(db, klass.id, students[2]);
    const evaluation = evaluateColumn(db, course.id, created.id);
    assert.deepEqual(evaluation.distribution, { 1: 1, 2: 0, 3: 0, 4: 1, 5: 0 }, "the 4 of the one who left counts");
    assert.deepEqual([evaluation.results, evaluation.missing], [2, 1], "only s04 is missing");
  });

  test("homework, participation, a column of another course and an unknown key have no evaluation", () => {
    const { db, klass, course } = classOf(2);
    const homework = column(db, course, { kind: "homework", name: "Greeting service", date: "2026-11-03" });
    const participation = column(db, course, { kind: "plusminus", date: "2026-11-04" });
    const other = createCourse(db, klass.id, { subject: "POS", language: "en", weights });
    const foreign = column(db, other, { kind: "test", name: "POS test", date: "2026-11-03", maxPoints: 10 });
    for (const key of [homework.id, participation.id, foreign.id, "test-999", "x", ""]) {
      assert.throws(() => evaluateColumn(db, course.id, key), NotFoundError, `column ${key}`);
    }
    assert.equal(evaluateColumn(db, other.id, foreign.id).column.name, "POS test");
  });

  test("a test names its sheet column: an online test from its first sitting on, an offline test always", () => {
    const { db, course } = classOf(2);
    const at = "2026-11-10T08:00:00.000Z";
    const assembled = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'Only assembled', ?, ?)").run(course.id, at, at).lastInsertRowid);
    assert.equal(getTest(db, assembled).column, null);
    const sat = onlineTest(db, course);
    assert.equal(getTest(db, sat).column, `test-${sat}`);
    const columnId = Number(
      db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, max_points, created_at) VALUES (?, 'test', 'LT1', '2026-11-03', 24, ?)").run(course.id, at).lastInsertRowid
    );
    const offline = Number(
      db
        .prepare("INSERT INTO test (course_id, name, kind, duration_s, handout_a, assessment_id, created_at, updated_at) VALUES (?, 'LT1', 'offline', 6000, 'POS/A.md', ?, ?, ?)")
        .run(course.id, columnId, at, at).lastInsertRowid
    );
    assert.equal(getTest(db, offline).column, columnId);
    assert.equal(evaluateColumn(db, course.id, getTest(db, offline).column).column.name, "LT1");
    updateCourse(db, course.id, { weights: { ...weights, onlineTests: 0, manualTests: 70 } });
    assert.equal(getTest(db, sat).column, null, "a category at 0 % has no column on the sheet");
  });
});

describe("a column's weight", () => {
  const at = "2026-11-10T08:00:00.000Z";

  /** An online test of the course with one sitting on `day` and an attempt per `[username, score]`, out of 4. */
  function onlineTest(db, course, name, day, attempts = []) {
    const opens = `${day}T08:00:00.000Z`;
    const testId = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, ?, ?, ?)").run(course.id, name, at, at).lastInsertRowid);
    const sittingId = Number(
      db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, makeup, created_at) VALUES (?, ?, ?, 3000, 0, ?)").run(testId, opens, `${day}T09:00:00.000Z`, at)
        .lastInsertRowid
    );
    for (const [username, score] of attempts) {
      db.prepare("INSERT INTO attempt (test_id, sitting_id, username, started_at, deadline, submitted_at, score, question_count) VALUES (?, ?, ?, ?, ?, ?, ?, 4)").run(
        testId,
        sittingId,
        username,
        opens,
        `${day}T09:00:00.000Z`,
        `${day}T08:40:00.000Z`,
        score
      );
    }
    return testId;
  }

  /** An offline test on paper with its computed column, written straight into the tables. */
  function paperTest(db, course) {
    const columnId = Number(
      db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, max_points, created_at) VALUES (?, 'test', 'LT1', '2026-11-03', NULL, ?)").run(course.id, at).lastInsertRowid
    );
    const testId = Number(
      db
        .prepare("INSERT INTO test (course_id, name, kind, duration_s, assessment_id, paper, created_at, updated_at) VALUES (?, 'LT1', 'offline', 6000, ?, 1, ?, ?)")
        .run(course.id, columnId, at, at).lastInsertRowid
    );
    return { columnId, testId };
  }

  test("every column starts at 100 %, and a weight given on creation is kept", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: { ...weights, shortTests: 10, homework: 5 } });
    assert.equal(createColumn(db, course.id, { kind: "shorttest", date: "2026-11-03" }).weight, 100);
    assert.equal(createColumn(db, course.id, { kind: "homework", date: "2026-11-03", weight: 50 }).weight, 50);
    assert.deepEqual(
      courseColumns(db, course.id, "ws").map((c) => c.weight),
      [100, 50]
    );
  });

  test("a changed weight is kept and the homework category follows: 1.00 at 100 % and 0.50 at 90 % make 0.763", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "homework", name: "HÜ 1", date: "2026-11-03" }, [["anna", { percent: 100 }]]);
    const second = column(db, course, { kind: "homework", name: "HÜ 2", date: "2026-11-04" }, [["anna", { percent: 50 }]]);
    close(studentRecord(db, course.id, "anna").semesters.ws.categories.homework.fraction, 0.75);
    const changed = updateColumn(db, second.id, { weight: 90 });
    assert.deepEqual([changed.weight, changed.name], [90, "HÜ 2"], "only the weight changed");
    const anna = studentRecord(db, course.id, "anna");
    close(anna.semesters.ws.categories.homework.fraction, (100 + 0.5 * 90) / 190);
    assert.equal(anna.entries.find((entry) => entry.name === "HÜ 2").weight, 90, "the entry carries its column's weight");
  });

  test("a weight that is not a whole number from 0 to 200 is refused, and the column keeps its weight", () => {
    const { db, course } = gradebookFixture();
    const homework = createColumn(db, course.id, { kind: "homework", date: "2026-11-03", weight: 80 });
    for (const weight of [250, 201, -1, 92.5, "90", null]) {
      assert.throws(() => updateColumn(db, homework.id, { weight }), (error) => error instanceof InvalidInputError && error.key === "exam.errors.gradebook.weightRange", String(weight));
    }
    assert.throws(() => createColumn(db, course.id, { kind: "homework", date: "2026-11-03", weight: 300 }), InvalidInputError);
    assert.equal(courseColumns(db, course.id).length, 1, "the refused column was not added");
    assert.equal(updateColumn(db, homework.id, {}).weight, 80);
    assert.equal(updateColumn(db, homework.id, { weight: 0 }).weight, 0, "0 % is a weight");
    assert.equal(updateColumn(db, homework.id, { weight: 200 }).weight, 200, "and so is 200 %");
  });

  test("a project's +/− column takes no weight", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: { ...weights, projects: 10, homework: 5 } });
    const project = createColumn(db, course.id, { kind: "project", name: "Shop", date: "2026-11-03" });
    const marks = createColumn(db, course.id, { kind: "projectmark", date: "2026-11-03", projectId: project.id });
    const refused = (error) => error instanceof InvalidInputError && error.key === "exam.errors.gradebook.weightNotCounted";
    assert.throws(() => updateColumn(db, marks.id, { weight: 50 }), refused);
    assert.throws(() => createColumn(db, course.id, { kind: "projectmark", date: "2026-11-03", projectId: project.id, weight: 50 }), refused);
    assert.equal(updateColumn(db, project.id, { weight: 50 }).weight, 50, "the project itself takes one");
  });

  test("a paper test's column takes a weight, while its maximum is still refused with 409", () => {
    const { db, course } = gradebookFixture();
    const { columnId } = paperTest(db, course);
    assert.equal(updateColumn(db, columnId, { weight: 80 }).weight, 80);
    assert.throws(() => updateColumn(db, columnId, { weight: 70, maxPoints: 20 }), ConflictError);
    assert.equal(courseColumns(db, course.id).find((c) => c.id === columnId).weight, 80, "the refused call changed nothing");
  });

  test("an online test's weight: set through its test, counted in the category, refused for an offline test", () => {
    const { db, course } = gradebookFixture();
    const caching = onlineTest(db, course, "HTTP caching", "2026-11-10", [["anna", 4]]);
    onlineTest(db, course, "REST", "2026-11-17", [["anna", 2]]);
    close(studentRecord(db, course.id, "anna").semesters.ws.categories.onlineTests.fraction, 0.75);
    const answered = setOnlineWeight(db, caching, 50);
    assert.deepEqual([answered.id, answered.weight], [`test-${caching}`, 50]);
    assert.equal(courseColumns(db, course.id).find((c) => c.id === `test-${caching}`).weight, 50);
    close(studentRecord(db, course.id, "anna").semesters.ws.categories.onlineTests.fraction, (1 * 50 + 0.5 * 100) / 150);

    assert.throws(() => setOnlineWeight(db, caching, 201), InvalidInputError);
    assert.throws(() => setOnlineWeight(db, caching, 33.3), InvalidInputError);
    assert.equal(courseColumns(db, course.id).find((c) => c.id === `test-${caching}`).weight, 50, "a refused weight changes nothing");
    const { testId } = paperTest(db, course);
    assert.throws(() => setOnlineWeight(db, testId, 50), ConflictError, "an offline test's weight is its column's");
    assert.throws(() => setOnlineWeight(db, 9999, 50), NotFoundError);
  });
});

describe("exams", () => {
  const all = ["onlineTests", "manualTests", "shortTests", "presentations", "projects", "participation", "homework"];
  const used = ["onlineTests", "manualTests", "participation", "homework"];
  const weighted = (given) => ({ onlineTests: 0, manualTests: 0, shortTests: 0, presentations: 0, projects: 0, participation: 0, homework: 0, ...given });
  const keyOf = (fn) => {
    try {
      fn();
    } catch (error) {
      return error.key;
    }
    return null;
  };
  const ws = (db, course, username = "anna") => studentRecord(db, course.id, username).semesters.ws;
  const fractions = (semester) => Object.fromEntries(Object.entries(semester.categories).map(([category, value]) => [category, Math.round(value.fraction * 1e6) / 1e6]));

  test("migrating to 061 keeps every column, result, note and trigger, in a closed year too, and admits the two kinds", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 60));
    const allWeights = '{"onlineTests":0,"manualTests":40,"shortTests":0,"presentations":10,"projects":10,"participation":20,"homework":20}';
    db.exec(`
      INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES
        (1, '2025/26', '2025-09-08', '2026-02-16', '2026-07-03', 0),
        (2, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
      INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '3bhif'), (2, 2, '4bhif');
      INSERT INTO student (username) VALUES ('anna'), ('ben');
      INSERT INTO roster_entry (class_id, username, joined_at) VALUES (1, 'anna', 'x'), (1, 'ben', 'x'), (2, 'anna', 'x'), (2, 'ben', 'x');
      INSERT INTO course (id, class_id, subject, weights) VALUES (1, 1, 'WMC', '${allWeights}'), (2, 2, 'WMC', '${allWeights}');
      INSERT INTO course_scale (course_id, grade, min_percent) SELECT k.id, g.column1, g.column2 FROM course k, (VALUES (1, 88), (2, 75), (3, 63), (4, 50), (5, 0)) g;
      INSERT INTO assessment (id, course_id, kind, name, held_on, max_points, created_at, project_id, released_at, weight, name_from_handout, due_follows, due_entry_id) VALUES
        (3, 1, 'test', 'old test', '2026-03-04', 24, 'x', NULL, '2026-03-05T00:00:00Z', 100, 0, 0, NULL),
        (4, 2, 'test', '1st test', '2026-10-02', 24, 'x', NULL, NULL, 150, 0, 0, NULL),
        (5, 2, 'plusminus', 'round', '2026-10-03', NULL, 'x', NULL, NULL, 100, 0, 0, NULL),
        (6, 2, 'project', 'Webshop', '2026-11-20', NULL, 'x', NULL, NULL, 100, 1, 0, NULL),
        (7, 2, 'projectmark', 'check', '2026-11-10', NULL, 'x', 6, NULL, 100, 0, 0, NULL),
        (8, 2, 'homework', 'HÜ 1', '2026-11-12', 10, 'x', NULL, '2026-11-13T00:00:00Z', 90, 0, 1, 77),
        (9, 2, 'presentation', 'Referat', '2026-11-14', NULL, 'x', NULL, NULL, 0, 0, 0, NULL),
        (10, 2, 'shorttest', 'Quickie', '2026-11-15', NULL, 'x', NULL, NULL, 200, 0, 0, NULL);
      INSERT INTO manual_entry (id, assessment_id, username, value, points, grade, created_at, updated_at) VALUES
        (10, 3, 'anna', 0.5, 12, NULL, 'x', 'x'), (11, 4, 'ben', 0.75, 18, NULL, 'x', 'x'),
        (20, 5, 'anna', 0.94, NULL, 1, 'x', 'x'), (21, 6, 'ben', 0.815, NULL, 2, 'x', 'x'),
        (30, 7, 'anna', 1, NULL, NULL, 'x', 'x'), (31, 8, 'ben', 0.9, 9, NULL, 'x', 'x');
      INSERT INTO result_note (assessment_id, username, text, created_at, updated_at) VALUES (5, 'ben', 'was ill', 'x', 'x'), (3, 'anna', 'kept', 'x', 'x');
      UPDATE school_year SET closed_at = '2026-07-10T00:00:00Z' WHERE id = 1;
    `);
    const rows = (sql) => db.prepare(sql).all().map((row) => ({ ...row }));
    const schema = () => rows("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT IN ('assessment', 'manual_entry') AND tbl_name NOT IN ('assessment_cover', 'result_cover') ORDER BY type, name");
    const before = {
      columns: rows("SELECT * FROM assessment ORDER BY id"),
      results: rows("SELECT * FROM manual_entry ORDER BY id"),
      notes: rows("SELECT * FROM result_note ORDER BY id"),
      schema: schema(),
    };

    assert.deepEqual(migrate(db, dbPath, readMigrations().slice(0, 61)), { from: 60, to: 61 });

    assert.deepEqual(rows("SELECT * FROM assessment ORDER BY id"), before.columns.map((column) => ({ ...column, exam_mode: null })), "every column as it was, none an exam");
    assert.deepEqual(rows("SELECT * FROM manual_entry ORDER BY id"), before.results.map((result) => ({ ...result, exam_mode: null })), "every result as it was, none with a reach of its own");
    assert.deepEqual(rows("SELECT * FROM result_note ORDER BY id"), before.notes, "every note stays");
    assert.deepEqual(schema(), before.schema, "every other table, index and trigger is word for word what it was");
    assert.deepEqual(rows("PRAGMA foreign_key_check"), []);
    assert.deepEqual(rows("PRAGMA integrity_check"), [{ integrity_check: "ok" }]);
    assert.equal(db.prepare("PRAGMA legacy_alter_table").get().legacy_alter_table, 0, "the legacy rename is switched off again");
    assert.equal(db.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
    assert.deepEqual(
      rows("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'assessment' ORDER BY name").map((row) => row.name),
      ["assessment_closed_year_delete", "assessment_closed_year_insert", "assessment_closed_year_update", "course_planned_work_gone", "submission_assignment_follow"],
      "the triggers on the rebuilt table are back"
    );
    assert.throws(() => db.exec("UPDATE assessment SET name = 'x' WHERE id = 3"), /school year closed/, "a closed year still refuses a change of its column");
    assert.throws(() => db.exec("UPDATE manual_entry SET value = 1 WHERE id = 10"), /school year closed/, "and of its result, whose trigger reads the rebuilt table");
    assert.throws(() => db.exec("INSERT INTO result_note (assessment_id, username, text, created_at, updated_at) VALUES (3, 'ben', 'x', 'x', 'x')"), /school year closed/);

    const proposals = studentRecord(db, 2, "ben").semesters.ws;
    assert.equal(proposals.categories.manualTests.fraction, 0.75, "the gradebook reads the migrated course");
    const exam = createColumn(db, 2, { kind: "determinationexam", date: "2026-12-01" });
    assert.deepEqual([exam.kind, exam.mode, exam.categories], ["determinationexam", "counts", all], "and takes an exam");
    assert.throws(() => db.exec("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (2, 'requestexam', 'x', '2026-12-01', 'x')"), /CHECK/, "an exam needs its mode");
    assert.throws(() => db.exec("UPDATE assessment SET exam_mode = 'counts' WHERE id = 4"), /CHECK/, "and only an exam has one");
  });

  test("an exam column: either kind on a course of any weights, counting with every category unless told otherwise, after the last category", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "homework", date: "2026-11-05" });
    const determination = createColumn(db, course.id, { kind: "determinationexam", name: "Feststellungsprüfung Huber", date: "2026-10-01" });
    assert.deepEqual(
      [determination.kind, determination.category, determination.mode, determination.categories, determination.maxPoints, determination.weight, determination.released],
      ["determinationexam", null, "counts", all, null, 100, undefined],
      "no category, no maximum, no release; presentations weigh 0 % here and are covered all the same"
    );
    const oral = createColumn(db, course.id, { kind: "requestexam", date: "2026-12-01", categories: ["manualTests"] });
    assert.deepEqual([oral.name, oral.mode, oral.categories], ["2026-12-01", "counts", ["manualTests"]], "named by its date; an exam on request counts with as well");
    const replacing = createColumn(db, course.id, { kind: "requestexam", name: "Mündliche Prüfung", date: "2026-12-02", mode: "replaces", categories: ["homework", "manualTests", "homework"], weight: 50 });
    assert.deepEqual([replacing.mode, replacing.categories, replacing.weight], ["replaces", ["manualTests", "homework"], 50], "the list in the config sheet's order, each category once");
    assert.deepEqual(getColumn(db, oral.id).categories, ["manualTests"]);
    assert.deepEqual(courseColumns(db, course.id).map((entry) => entry.kind), ["homework", "determinationexam", "requestexam", "requestexam"], "the exams stand after the last category, by date");
    assert.deepEqual(courseOverview(db, course.id, "ws").columns.find((entry) => entry.id === replacing.id).categories, ["manualTests", "homework"]);

    updateCourse(db, course.id, { weights: weighted({ onlineTests: 100 }) });
    assert.equal(createColumn(db, course.id, { kind: "determinationexam", date: "2026-10-02" }).kind, "determinationexam", "a course whose manual categories all weigh 0 % takes one");
    assert.deepEqual(courseColumns(db, course.id).map((entry) => entry.kind), ["determinationexam", "determinationexam", "requestexam", "requestexam"], "and shows its exams");
  });

  test("an exam refuses no category, an unknown one, an unknown mode and a maximum; every other kind refuses a mode and categories", () => {
    const { db, course } = gradebookFixture();
    const exam = { kind: "requestexam", date: "2026-12-01" };
    assert.equal(keyOf(() => createColumn(db, course.id, { ...exam, categories: [] })), "exam.errors.gradebook.examCategoriesEmpty");
    assert.equal(keyOf(() => createColumn(db, course.id, { ...exam, categories: "manualTests" })), "exam.errors.gradebook.examCategoriesEmpty");
    assert.equal(keyOf(() => createColumn(db, course.id, { ...exam, categories: ["manualTests", "oral"] })), "exam.errors.gradebook.examCategoryUnknown");
    assert.equal(keyOf(() => createColumn(db, course.id, { ...exam, mode: "instead" })), "exam.errors.gradebook.examMode");
    assert.equal(keyOf(() => createColumn(db, course.id, { ...exam, maxPoints: 10 })), "exam.errors.gradebook.noMaxForKind");
    assert.equal(keyOf(() => createColumn(db, course.id, { kind: "homework", date: "2026-12-01", mode: "counts" })), "exam.errors.gradebook.examOnly");
    assert.equal(keyOf(() => createColumn(db, course.id, { kind: "test", date: "2026-12-01", categories: ["manualTests"] })), "exam.errors.gradebook.examOnly");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n, 0, "nothing was created");

    const created = createColumn(db, course.id, exam);
    const homework = createColumn(db, course.id, { kind: "homework", date: "2026-12-01" });
    assert.equal(keyOf(() => updateColumn(db, created.id, { categories: [] })), "exam.errors.gradebook.examCategoriesEmpty");
    assert.equal(keyOf(() => updateColumn(db, created.id, { name: "renamed", mode: "both" })), "exam.errors.gradebook.examMode");
    assert.equal(keyOf(() => updateColumn(db, homework.id, { mode: "replaces" })), "exam.errors.gradebook.examOnly");
    assert.equal(keyOf(() => updateColumn(db, homework.id, { categories: ["homework"] })), "exam.errors.gradebook.examOnly");
    assert.deepEqual([getColumn(db, created.id).name, getColumn(db, created.id).mode, getColumn(db, created.id).categories], ["2026-12-01", "counts", all], "the column stays as it was");
    assert.equal(keyOf(() => setColumnRelease(db, created.id, true)), "exam.errors.gradebook.releaseKind", "an exam has no release");
    for (const bad of [{ grade: 6 }, { grade: 2.5 }, { percent: 80 }, { mark: "+" }]) {
      assert.equal(keyOf(() => setResult(db, created.id, "anna", bad)), "exam.errors.gradebook.gradeRange", JSON.stringify(bad));
    }
    assert.equal(keyOf(() => setResult(db, homework.id, "anna", { percent: 80, mode: "replaces" })), "exam.errors.gradebook.examOnly");
    assert.equal(keyOf(() => setResult(db, homework.id, "anna", { percent: 80, followColumn: true })), "exam.errors.gradebook.examOnly");
    assert.equal(keyOf(() => setResult(db, created.id, "anna", { grade: 2, categories: [] })), "exam.errors.gradebook.examCategoriesEmpty");
    assert.equal(keyOf(() => setResult(db, created.id, "anna", { grade: 2, followColumn: true, mode: "replaces" })), "exam.errors.gradebook.examFollowColumn");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM manual_entry").get().n, 0, "no result was written");
  });

  test("nothing but a determination exam: its grade is every used category and the proposal, for that student alone", () => {
    const { db, course } = gradebookFixture();
    const before = ws(db, course, "ben");
    const exam = createColumn(db, course.id, { kind: "determinationexam", date: "2026-12-01" });
    const row = setResult(db, exam.id, "anna", { grade: 3 });
    assert.deepEqual(row.results[exam.id], { value: 0.69, points: null, grade: 3, mode: "counts", categories: all, own: false });
    const anna = ws(db, course);
    assert.deepEqual(fractions(anna), Object.fromEntries(used.map((category) => [category, 0.69])), "the only entry of every category the course uses, none of the others");
    assert.deepEqual([anna.categories.manualTests.count, anna.categories.manualTests.replacedBy], [1, undefined], "counting with, it replaces nothing");
    close(anna.proposal.fraction, 0.69);
    assert.equal(anna.proposal.grade, 3);
    assert.deepEqual(ws(db, course, "ben"), before, "The classmates: as without that column");
    assert.equal(ws(db, course, "ben").proposal, null);
    assert.equal(studentRecord(db, course.id, "anna").semesters.ss.categories.manualTests, undefined, "an exam counts in the semester its date falls in");
  });

  test("a determination exam replacing every category stands over poor results, which stay listed", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 40 }]]);
    column(db, course, { kind: "homework", date: "2026-11-04" }, [["anna", { percent: 30 }]]);
    const exam = createColumn(db, course.id, { kind: "determinationexam", date: "2026-12-01", mode: "replaces" });
    setResult(db, exam.id, "anna", { grade: 4 });
    const record = studentRecord(db, course.id, "anna");
    close(record.semesters.ws.proposal.fraction, 0.565);
    assert.equal(record.semesters.ws.proposal.grade, 4);
    assert.deepEqual(record.semesters.ws.categories.homework, { fraction: 0.565, count: 1, replacedBy: [exam.id], grade: 4 });
    assert.deepEqual(record.entries.map((entry) => [entry.kind, entry.category, entry.value]), [["test", "manualTests", 0.4], ["homework", "homework", 0.3], ["determinationexam", null, 0.565]], "the two earlier results are still shown");
  });

  test("replacing one category leaves the others to their own entries: 0.6 x 0.815 + 0.4 x 0.90 = 0.849", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: weighted({ manualTests: 60, homework: 40 }) });
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 40 }]]);
    column(db, course, { kind: "homework", date: "2026-11-04" }, [["anna", { percent: 90 }]]);
    const exam = createColumn(db, course.id, { kind: "requestexam", date: "2026-12-01", mode: "replaces", categories: ["manualTests"] });
    setResult(db, exam.id, "anna", { grade: 2 });
    const anna = ws(db, course);
    assert.deepEqual(fractions(anna), { manualTests: 0.815, homework: 0.9 });
    assert.deepEqual([anna.categories.manualTests.replacedBy, anna.categories.homework.replacedBy], [[exam.id], undefined]);
    close(anna.proposal.fraction, 0.849);
    assert.equal(anna.proposal.grade, 2);
  });

  test("an exam on request counts with the tests as one more entry, and with participation as one more grade", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 60 }]]);
    const withTests = createColumn(db, course.id, { kind: "requestexam", date: "2026-12-01", categories: ["manualTests"] });
    setResult(db, withTests.id, "anna", { grade: 2 });
    assert.deepEqual(fractions(ws(db, course)), { manualTests: 0.7075 }, "(0.60 + 0.815) / 2");
    assert.equal(ws(db, course).categories.manualTests.count, 2);
    updateColumn(db, withTests.id, { weight: 200 });
    close(ws(db, course).categories.manualTests.fraction, (0.6 + 2 * 0.815) / 3, "with its column's weight");

    column(db, course, { kind: "plusminus", date: "2026-11-04" }, [["anna", { grade: 2 }]]);
    column(db, course, { kind: "plusminus", date: "2026-11-11" }, [["anna", { grade: 3 }]]);
    const withParticipation = createColumn(db, course.id, { kind: "requestexam", date: "2026-12-02", categories: ["participation"] });
    setResult(db, withParticipation.id, "anna", { grade: 1 });
    close(ws(db, course).categories.participation.fraction, 0.815, "the grades 2, 3 and 1: the curve at the mean grade 2.0");
    assert.equal(ws(db, course).categories.participation.count, 3);
  });

  test("two replacing exams graded 3 and 5 make every category the curve at 4.0; an exam that counts with does not count beside them", () => {
    const { db, course } = gradebookFixture();
    const first = createColumn(db, course.id, { kind: "determinationexam", date: "2026-12-01", mode: "replaces" });
    const second = createColumn(db, course.id, { kind: "requestexam", date: "2026-12-02", mode: "replaces" });
    const beside = createColumn(db, course.id, { kind: "requestexam", date: "2026-12-03" });
    setResult(db, first.id, "anna", { grade: 3 });
    setResult(db, second.id, "anna", { grade: 5 });
    setResult(db, beside.id, "anna", { grade: 1 });
    const anna = ws(db, course);
    assert.deepEqual(fractions(anna), Object.fromEntries(used.map((category) => [category, 0.565])));
    assert.deepEqual(anna.categories.manualTests.replacedBy, [first.id, second.id]);
    assert.equal(anna.proposal.grade, 4);
    updateColumn(db, second.id, { weight: 50 });
    // (3 x 100 + 5 x 50) / 150 = 3.667, on the line from 0.63 at 3.5 to 0.50 at 4.5.
    close(ws(db, course).categories.manualTests.fraction, 0.63 - 0.13 / 6, "weighted by the columns' weights");
  });

  test("one exam, different categories per student; a result without its own follows its column, and one goes back to it", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: weighted({ manualTests: 30, shortTests: 20, participation: 25, homework: 25 }) });
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 50 }], ["ben", { percent: 50 }]]);
    column(db, course, { kind: "plusminus", date: "2026-11-04" }, [["anna", { grade: 2 }], ["ben", { grade: 2 }]]);
    column(db, course, { kind: "homework", date: "2026-11-05" }, [["anna", { percent: 90 }], ["ben", { percent: 90 }]]);
    const exam = createColumn(db, course.id, { kind: "determinationexam", date: "2026-12-01", mode: "replaces" });
    const anna = setResult(db, exam.id, "anna", { grade: 1, categories: ["manualTests", "shortTests"] });
    assert.deepEqual(anna.results[exam.id], { value: 1, points: null, grade: 1, mode: "replaces", categories: ["manualTests", "shortTests"], own: true }, "the mode it did not name is the column's");
    setResult(db, exam.id, "ben", { grade: 1, mode: "replaces", categories: ["shortTests", "participation", "homework"] });
    assert.deepEqual(fractions(ws(db, course, "anna")), { manualTests: 1, shortTests: 1, participation: 0.815, homework: 0.9 }, "A: manual tests and short tests alone");
    assert.deepEqual(fractions(ws(db, course, "ben")), { manualTests: 0.5, shortTests: 1, participation: 1, homework: 1 }, "B: short tests, participation and homework alone");
    assert.deepEqual(ws(db, course, "ben").categories.shortTests, { fraction: 1, count: 1, replacedBy: [exam.id], grade: 1 }, "a covered category without another entry counts as one with entries");

    // A new grade alone leaves the reach; the mode alone keeps the list.
    assert.deepEqual(setResult(db, exam.id, "anna", { grade: 2 }).results[exam.id].categories, ["manualTests", "shortTests"]);
    const counting = setResult(db, exam.id, "anna", { grade: 2, mode: "counts" }).results[exam.id];
    assert.deepEqual([counting.mode, counting.categories, counting.own], ["counts", ["manualTests", "shortTests"], true]);
    close(ws(db, course, "anna").categories.manualTests.fraction, (0.5 + 0.815) / 2);

    // Ben goes back to the column's, which is then narrowed: he follows, Anna's own stays.
    const back = setResult(db, exam.id, "ben", { grade: 1, followColumn: true }).results[exam.id];
    assert.deepEqual([back.mode, back.categories, back.own], ["replaces", all, false], "Back to the column's");
    assert.deepEqual(db.prepare("SELECT COUNT(*) AS n FROM result_cover c JOIN manual_entry e ON e.id = c.result_id WHERE e.username = 'ben'").get().n, 0);
    updateColumn(db, exam.id, { categories: ["manualTests"] });
    assert.deepEqual(fractions(ws(db, course, "ben")), { manualTests: 1, participation: 0.815, homework: 0.9 }, "A result follows its column");
    assert.deepEqual(courseOverview(db, course.id, "ws").students.find((student) => student.username === "anna").results[exam.id].categories, ["manualTests", "shortTests"], "a classmate's result with a list of its own is unchanged");
  });

  test("a category at 0 % stays out, an exam weighing 0 % counts nowhere, and changing the mode changes no result", () => {
    const { db, course } = gradebookFixture();
    column(db, course, { kind: "test", date: "2026-11-03" }, [["anna", { percent: 40 }]]);
    const exam = createColumn(db, course.id, { kind: "requestexam", date: "2026-12-01" });
    setResult(db, exam.id, "anna", { grade: 1 });
    const stored = () => db.prepare("SELECT * FROM manual_entry ORDER BY id").all().map((row) => ({ ...row }));
    const before = stored();
    assert.deepEqual(Object.keys(ws(db, course).categories).sort(), [...used].sort(), "presentations, projects and short tests weigh 0 % and stay out");
    close(ws(db, course).categories.manualTests.fraction, 0.7, "counting with: (0.40 + 1.00) / 2");

    updateColumn(db, exam.id, { mode: "replaces" });
    assert.deepEqual(fractions(ws(db, course)), Object.fromEntries(used.map((category) => [category, 1])), "Changing the mode: the proposal follows at the next read");
    assert.deepEqual(stored(), before, "and no result is changed");
    assert.deepEqual(Object.keys(resultsOf(db, "anna").courses[0].semesters.ws.categories).sort(), [...used].sort(), "the student's own results count the same");

    updateColumn(db, exam.id, { weight: 0 });
    assert.deepEqual(fractions(ws(db, course)), { manualTests: 0.4 }, "An exam weighing 0 %: as without it");
    updateColumn(db, exam.id, { mode: "counts" });
    assert.deepEqual(ws(db, course).categories.manualTests, { fraction: 0.4, count: 1, grade: 5 });
  });

  test("an exam's result reaches its student at once, with its name, date and grade, and is listed in the record", () => {
    const { db, course } = gradebookFixture();
    const exam = createColumn(db, course.id, { kind: "requestexam", name: "Mündliche Prüfung", date: "2026-12-01", mode: "replaces", categories: ["manualTests"] });
    setResult(db, exam.id, "anna", { grade: 2 });
    setNote(db, course.id, String(exam.id), "anna", "sehr sicher");
    const own = resultsOf(db, "anna").courses[0];
    assert.deepEqual(
      own.entries.map((entry) => [entry.kind, entry.category, entry.name, entry.date, entry.grade, entry.value, entry.note, entry.semester]),
      [["requestexam", null, "Mündliche Prüfung", "2026-12-01", 2, 0.815, "sehr sicher", "ws"]],
      "nothing of an exam needs a release"
    );
    assert.deepEqual([own.semesters.ws.grade, own.semesters.ws.categories.manualTests.replacedBy], [2, [exam.id]]);
    assert.deepEqual(resultsOf(db, "ben").courses[0].entries, [], "and nobody else's");
    const record = studentRecord(db, course.id, "anna");
    assert.deepEqual(record.entries.map((entry) => [entry.columnId, entry.name, entry.grade, entry.exam.mode, entry.exam.covers]), [[exam.id, "Mündliche Prüfung", 2, "replaces", ["manualTests"]]]);
    assert.equal(keyOf(() => evaluateColumn(db, course.id, String(exam.id))), "exam.errors.gradebook.noColumn", "an exam has no evaluation");
  });

  test("a batch enters an exam with each student's own categories, shows them in the plan, and refuses them elsewhere", () => {
    const { db, course } = gradebookFixture();
    updateCourse(db, course.id, { weights: weighted({ manualTests: 30, shortTests: 20, participation: 25, homework: 25 }) });
    const exam = createColumn(db, course.id, { kind: "determinationexam", date: "2026-12-01", mode: "replaces" });
    const entries = [
      { username: "anna", grade: 3, categories: ["manualTests", "shortTests"] },
      { username: "ben", grade: 4, categories: ["shortTests", "participation", "homework"] },
    ];
    const checked = applyResults(db, exam.id, entries, { dryRun: true });
    assert.deepEqual(
      checked.plan.map((entry) => [entry.username, entry.before, entry.after]),
      [
        ["anna", null, { percent: 69, grade: 3, mode: "replaces", categories: ["manualTests", "shortTests"] }],
        ["ben", null, { percent: 56.5, grade: 4, mode: "replaces", categories: ["shortTests", "participation", "homework"] }],
      ]
    );
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM manual_entry").get().n + db.prepare("SELECT COUNT(*) AS n FROM result_cover").get().n, 0, "a check writes nothing");
    assert.equal(applyResults(db, exam.id, entries).written, true);
    assert.deepEqual(fractions(ws(db, course, "anna")), { manualTests: 0.69, shortTests: 0.69 });
    assert.deepEqual(fractions(ws(db, course, "ben")), { shortTests: 0.565, participation: 0.565, homework: 0.565 });
    const back = applyResults(db, exam.id, [{ username: "anna", grade: 3, followColumn: true }]);
    assert.deepEqual([back.plan[0].before.categories, back.plan[0].after], [["manualTests", "shortTests"], { percent: 69, grade: 3 }], "the way back to the column's");

    const homework = createColumn(db, course.id, { kind: "homework", date: "2026-12-02" });
    const refused = (columnId, batch) => {
      try {
        applyResults(db, columnId, batch);
      } catch (error) {
        return error.problems.map((problem) => [problem.field, problem.key]);
      }
      return null;
    };
    assert.deepEqual(refused(homework.id, [{ username: "anna", percent: 80, mode: "replaces" }]), [["results[0].mode", "exam.errors.gradebook.examOnly"]]);
    assert.deepEqual(refused(exam.id, [{ username: "anna", grade: 2, categories: [] }, { username: "ben", grade: 2, mode: "x" }]), [
      ["results[0].categories", "exam.errors.gradebook.examCategoriesEmpty"],
      ["results[1].mode", "exam.errors.gradebook.examMode"],
    ]);
    const participation = createColumn(db, course.id, { kind: "plusminus", date: "2026-12-03" });
    setResult(db, participation.id, "anna", { grade: 1 });
    assert.equal(applyResults(db, participation.id, [{ username: "anna", grade: 1 }], { dryRun: true }).plan[0].before.percent, 100, "a typed 1 answers 100 %");
  });

  test("deleting a result or an exam column takes what it covered; a closed year refuses a change of either", () => {
    const { db, schoolYear, course } = gradebookFixture();
    const exam = createColumn(db, course.id, { kind: "requestexam", date: "2026-12-01" });
    setResult(db, exam.id, "anna", { grade: 2, mode: "replaces", categories: ["manualTests"] });
    setResult(db, exam.id, "ben", { grade: 3, categories: ["homework"] });
    const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
    assert.deepEqual([count("assessment_cover"), count("result_cover")], [7, 2]);
    deleteResult(db, exam.id, "anna");
    assert.equal(count("result_cover"), 1, "a deleted result's own list goes with it");
    assert.equal(setResult(db, exam.id, "anna", { grade: 2 }).results[exam.id].own, false, "a new result starts with its column's");

    const kept = createColumn(db, course.id, { kind: "determinationexam", date: "2027-03-01", mode: "replaces", categories: ["manualTests"] });
    setResult(db, kept.id, "anna", { grade: 2, categories: ["homework"] });
    assert.deepEqual(deleteColumn(db, exam.id), { deleted: exam.id, courseId: course.id, results: 2, notes: 0, columns: 0 });
    assert.deepEqual([count("assessment_cover"), count("result_cover")], [1, 1], "the deleted column's lists are gone, the other's stay");

    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" }).id);
    closeYear(db, schoolYear.id, "2027-07-10");
    assert.throws(() => updateColumn(db, kept.id, { mode: "counts", categories: ["homework"] }), /closed/);
    assert.throws(() => setResult(db, kept.id, "anna", { grade: 2, followColumn: true }), /closed/);
    assert.deepEqual([getColumn(db, kept.id).mode, getColumn(db, kept.id).categories], ["replaces", ["manualTests"]], "the closed year's exam is as it was");
    assert.equal(count("result_cover"), 1);
  });
});
