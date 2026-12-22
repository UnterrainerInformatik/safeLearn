/**
 * Offline tests and their handouts (`offline-test`, `exam-handout`), unit by
 * unit: the migration that adds them, the test with its gradebook column, the
 * sitting started by a button, the attendance table and its effect on the
 * open tests, make-ups, the guards that keep an offline test away from every
 * question path, who is served a handout, which attachments that opens, and
 * the views the handout rendering fixes.
 *
 * No browser, no login, no server: every database lives in a temporary
 * directory, the corpus is a fixture scanned from another, and both are
 * removed after the check. The same behaviour against a running instance is
 * `test/exam.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, afterEach, before, describe, test } from "node:test";

import { addToRoster, createClass, createCourse, createYear, updateCourse } from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import {
  courseColumns,
  courseOverview,
  createColumn,
  deleteColumn,
  deleteResult,
  readScale,
  resultsOf,
  setColumnRelease,
  setNote,
  setResult,
  studentRecord,
  updateColumn,
} from "../exam/gradebook.js";
import { gradeFor } from "../exam/grading.js";
import { importPool } from "../exam/pool-import.js";
import { listQuestions } from "../exam/pool.js";
import {
  copyTest,
  createOfflineTest,
  createSitting,
  createTest,
  deleteSitting,
  deleteTest,
  endSitting,
  extendSitting,
  getSitting,
  countingGroups,
  getTest,
  listTests,
  printBlockers,
  rescheduleSitting,
  setAttendance,
  setRelease,
  setTestVariables,
  startSitting,
  updateSitting,
  updateTest,
  variablesFor,
  viennaDate,
} from "../exam/tests.js";
import { init } from "../exam/index.js";
import express from "express";
import { nextOpenTestsChange, openTestsOf, previewView, startAttempt } from "../exam/attempts.js";
import { listen, liveParticipant, liveSnapshot } from "../exam/live.js";
import { setTeacherNote } from "../exam/teacher-notes.js";
import { corpusFiles, pickerName, handoutAttachmentCheck, handoutPath, handoutsOf, handoutVariableNames, hasSolution, servableHandout, variableNamesOf } from "../exam/handout.js";
import { Marked } from "marked";

import { fillVariables, preParse, scanFiles, wrapAsDocument } from "../obsidian.js";
import { sanitizeHtml } from "../sanitize.js";
import { getPermissionContext, handoutViews } from "../permission-context.js";
import { enterTeacher } from "./exam-fixtures.js";

const temporaryDirs = [];
const openDatabases = [];
const originalLog = console.log;
let corpus;

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-offline-"));
  temporaryDirs.push(dir);
  return path.join(dir, "exam.sqlite");
}

/** Writes `content` to `relative` inside the fixture corpus. */
function write(relative, content = "x") {
  const target = path.join(corpus, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

/** Scans the fixture corpus quietly. */
async function scan() {
  console.log = () => {};
  try {
    await scanFiles("md/", corpus);
  } finally {
    console.log = originalLog;
  }
}

const handoutA = [
  "@@@ teacher",
  "# Long test A",
  "Task text for everyone.",
  "![[diagram.png]]",
  "[[starter.zip]]",
  "@@@ #variant-private",
  "EXAM-VARIANT",
  "![[exam-only.png]]",
  "@@@",
  "@@@ #variant-public",
  "PRACTICE-VARIANT",
  "@@@",
  "@@@ #optional",
  "ANSWER-TEXT",
  "![[answer-only.png]]",
  "@@@",
  "@@@ teacher",
  "TEACHER-HINT",
  "![[hint.png]]",
  "@@@",
  "",
].join("\n");

const varA = "@@@ teacher\n#### Test - %%var CLASS%% - %%var DATE%% - Quarkus REST Basics\n\nAbgabe: %%var SUBMISSION_LINK%%\n\nPIN: %%var FRANKLYN_PIN%%\n";

before(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-offline-corpus-"));
  for (const file of ["POS/diagram.png", "POS/starter.zip", "POS/exam-only.png", "POS/answer-only.png", "POS/hint.png", "POS/b.png"]) write(file);
  write("POS/LT1-A.md", handoutA);
  write("POS/LT1-B.md", "@@@ teacher\n# Long test B\n![[b.png]]\n");
  write("POS/Open.md", "# Open to everyone\n");
  write("POS/Class.md", "@@@ 4bhif\n# For the class\n");
  write("POS/Other.md", "@@@ 5ahif\n# For another class\n");
  write("POS/Later.md", "# Another file\n");
  write("POS/Var-A.md", varA);
  write("POS/Var-B.md", "@@@ teacher\nPIN: %%var FRANKLYN_PIN%%\n\nAbgabe: %%var SUBMISSION_LINK_B%% `%%var CODE%%`\n");
  write("POS/Var-Auto.md", "@@@ teacher\n#### Test - %%var CLASS%% - %%var DATE%%\n%%var lower%% %% var: PIN %%\n");
  write("POS/ExamOnly.md", "@@@ teacher\n# Solutions in exam blocks\nTask.\n@@@ #variant-private\nSolution.\n@@@\n");
  write("POS/NestedOnly.md", "# Test\n@@@ 4ahif\nFrage?\n@@@ #variant-private\nLösung.\n@@@\n@@@\n");
  write("POS/MentionOnly.md", "@@@ teacher\n# Notes\nDie Musterlösung steht in den `@@@ #variant-private`-Blöcken.\n\n```\n@@@ #optional\nx\n@@@\n```\n");
  write("POS/AnswerOnly.md", "@@@ teacher\n# Solutions in answer blocks\nTask.\n@@@ 4bhif, #optional\nSolution.\n@@@\n");
  write("POS/Retired.md", "@@@ teacher\n# Solutions under a retired name\nTask.\n@@@ #exam\nRETIRED-SOLUTION\n@@@\n");
  await scan();
});

after(() => {
  fs.rmSync(corpus, { recursive: true, force: true });
});

/** A database with a school year, the class 4bhif with three students and the course POS. */
function seeded() {
  const { db } = openDatabase(temporaryPath());
  openDatabases.push(db);
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
  const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }, { username: "cara" }] });
  const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
  return { db, year, klass, course };
}

const inMinutes = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();
const keyOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};

/** A session as passport leaves it on `req`, without an account lookup. */
function session(username, groups) {
  return {
    protocol: "https",
    get: (header) => (header.toLowerCase() === "host" ? "learn.example" : undefined),
    originalUrl: "/exam/my/sittings/1/handout",
    query: {},
    headers: {},
    session: {},
    user: { name: username, preferred_username: username, rolesCalculated: JSON.stringify(groups) },
  };
}
const studentReq = (username) => session(username, { student: true, "4bhif": true });
const teacherReq = () => session("tea", { teacher: true });

/** An offline test with both handouts and a started sitting for the whole class. */
function running(db, course, options = {}) {
  const test = createOfflineTest(db, course.id, { name: "POS Langtest 1", durationMinutes: 100, gradebookKind: "test", handoutA: "POS/LT1-A.md", handoutB: "POS/LT1-B.md", ...options });
  const sitting = createSitting(db, test.id, { opensAt: inMinutes(30) });
  return { test, sitting };
}

describe("the migration to offline tests", () => {
  test("existing tests read as online, existing participants as present in group A, and nothing else changes", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 12));
    const pool = `<?xml version="1.0" encoding="UTF-8"?><quiz>
      <question type="category"><category><text>$course$/top/A</text></category></question>
      <question type="truefalse"><name><text>Q</text></name><questiontext format="html"><text>&lt;p&gt;s&lt;/p&gt;</text></questiontext>
      <answer fraction="100" format="moodle_auto_format"><text>true</text></answer><answer fraction="0" format="moodle_auto_format"><text>false</text></answer></question></quiz>`;
    importPool(db, pool, pool);
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    const course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'Old', 'x', 'x')").run(course.id);
    db.exec(`INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, created_at) VALUES (1, '2026-10-01T08:00:00.000Z', '2026-10-01T09:00:00.000Z', 600, 'x');
      INSERT INTO sitting_participant (sitting_id, username) VALUES (1, 'anna'), (1, 'ben');`);
    const rows = (table) => db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2`).all().map((row) => ({ ...row }));
    const before = Object.fromEntries(["test", "sitting", "sitting_participant", "assessment"].map((table) => [table, rows(table)]));

    assert.deepEqual(migrate(db, dbPath, readMigrations().slice(0, 13)), { from: 12, to: 13 });
    assert.deepEqual(
      rows("test"),
      before.test.map((row) => ({ ...row, kind: "online", duration_s: null, handout_a: null, handout_b: null, assessment_id: null }))
    );
    assert.deepEqual(rows("sitting"), before.sitting.map((row) => ({ ...row, started_at: null })));
    assert.deepEqual(rows("sitting_participant"), before.sitting_participant.map((row) => ({ ...row, present: 1, handout_group: "A" })));
    assert.deepEqual(rows("assessment"), before.assessment);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.throws(() => db.prepare("UPDATE test SET handout_b = 'x.md' WHERE id = 1").run(), /CHECK/, "a second handout needs a first");
    assert.throws(() => db.prepare("UPDATE sitting_participant SET handout_group = 'C'").run(), /CHECK/);
  });

  test("to handout variables adds their table, and deleting a test removes its values", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 20));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }] });
    const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
    const offline = createOfflineTest(db, course.id, { name: "LT", durationMinutes: 50, gradebookKind: "test", handoutA: "POS/LT1-A.md" });
    const other = createOfflineTest(db, course.id, { name: "LT2", durationMinutes: 50, gradebookKind: "test", handoutA: "POS/LT1-A.md" });

    assert.deepEqual(migrate(db, dbPath, readMigrations().slice(0, 21)), { from: 20, to: 21 });
    const insert = db.prepare("INSERT INTO test_variable (test_id, name, value) VALUES (?, ?, ?)");
    insert.run(offline.id, "FRANKLYN_PIN", "4711");
    insert.run(other.id, "FRANKLYN_PIN", "1234");
    assert.throws(() => insert.run(offline.id, "pin", "x"), /CHECK/, "a name the syntax cannot write");
    assert.throws(() => insert.run(offline.id, "PIN-2", "x"), /CHECK/);
    assert.throws(() => insert.run(offline.id, "EMPTY", ""), /CHECK/, "an empty value is no row");
    deleteTest(db, offline.id);
    assert.deepEqual(db.prepare("SELECT test_id, name FROM test_variable").all().map((row) => ({ ...row })), [{ test_id: other.id, name: "FRANKLYN_PIN" }]);
  });
});

describe("an offline test", () => {
  test("is created with its column, listed beside online tests by kind, and scheduled without questions", () => {
    const { db, course } = seeded();
    const offline = createOfflineTest(db, course.id, { name: "POS Langtest 1", durationMinutes: 100, gradebookKind: "test" });
    assert.equal(offline.kind, "offline");
    assert.equal(offline.durationS, 6000);
    assert.equal(offline.gradebookKind, "test");
    assert.deepEqual(offline.questions, []);
    const column = courseColumns(db, course.id).find((candidate) => candidate.testId === offline.id);
    assert.equal(column.kind, "test");
    assert.equal(column.name, "POS Langtest 1");
    assert.equal(column.readOnly, undefined, "its fields are editable like any manual column's");
    assert.ok(!courseColumns(db, course.id).some((candidate) => candidate.kind === "online"), "it is no online column");

    const short = createOfflineTest(db, course.id, { name: "SWP Short", durationMinutes: 15, gradebookKind: "shorttest" });
    assert.equal(courseColumns(db, course.id).find((candidate) => candidate.testId === short.id).kind, "shorttest");
    const sitting = createSitting(db, short.id, { opensAt: inMinutes(30) });
    assert.equal(sitting.durationS, 900);
    assert.equal(Date.parse(sitting.closesAt) - Date.parse(sitting.opensAt), 900000);
    assert.deepEqual(sitting.participants, ["anna", "ben", "cara"]);
    const listed = listTests(db, { courseId: course.id }).groups[0].tests;
    assert.deepEqual(listed.map((t) => t.kind), ["offline", "offline"]);
  });

  test("refuses a name, a duration, a category and a handout it cannot take", () => {
    const { db, course } = seeded();
    const base = { name: "T", durationMinutes: 50, gradebookKind: "test" };
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, name: " " })), "exam.errors.tests.nameOrHandout", "neither a name nor a handout");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, name: "x".repeat(81) })), "exam.errors.tests.name");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, durationMinutes: 0 })), "exam.errors.tests.durationMinutes");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, gradebookKind: "homework" })), "exam.errors.tests.gradebookKind");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, handoutA: "../secret.md" })), "exam.errors.handouts.path");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, handoutA: "POS/diagram.png" })), "exam.errors.handouts.path");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, handoutA: "POS/Missing.md" })), "exam.errors.handouts.notFound");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, handoutB: "POS/LT1-B.md" })), "exam.errors.handouts.bWithoutA");
    assert.equal(handoutPath("md/POS/LT1-A.md"), "POS/LT1-A.md");
  });

  test("counts only in a category the course uses, and is not offered while it uses neither", () => {
    const { db, course } = seeded();
    const base = { name: "T", durationMinutes: 50 };
    const weighted = (manualTests, shortTests) =>
      updateCourse(db, course.id, { weights: { onlineTests: 40 - manualTests - shortTests + 40, manualTests, shortTests, presentations: 0, projects: 0, participation: 10, homework: 10 } });
    weighted(30, 0);
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, gradebookKind: "shorttest" })), "exam.errors.gradebook.categoryNotInUse");
    assert.equal(createOfflineTest(db, course.id, { ...base, gradebookKind: "test" }).gradebookKind, "test");
    assert.deepEqual(listTests(db, { courseId: course.id }).groups[0].offlineKinds, ["test"]);
    weighted(0, 0);
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, gradebookKind: "test" })), "exam.errors.gradebook.categoryNotInUse");
    assert.deepEqual(listTests(db, { courseId: course.id }).groups[0].offlineKinds, [], "no new offline test");
    weighted(10, 10);
    assert.deepEqual(listTests(db, { courseId: course.id }).groups[0].offlineKinds, ["test", "shorttest"]);
  });

  test("renaming renames its column; removing handout A makes B the only one", () => {
    const { db, course } = seeded();
    const { test: offline } = running(db, course);
    const renamed = updateTest(db, offline.id, { name: "POS Langtest 1 (neu)" });
    assert.equal(courseColumns(db, course.id).find((c) => c.testId === offline.id).name, "POS Langtest 1 (neu)");
    assert.deepEqual(renamed.handouts.map((h) => [h.group, h.path]), [["A", "POS/LT1-A.md"], ["B", "POS/LT1-B.md"]]);
    const shifted = updateTest(db, offline.id, { handoutA: null });
    assert.deepEqual(shifted.handouts.map((h) => [h.group, h.path]), [["A", "POS/LT1-B.md"]]);
    assert.equal(keyOf(() => updateTest(db, offline.id, { questionIds: [1] })), "exam.errors.tests.handoutsOrQuestions", "a test with a handout takes no questions");
  });

  test("is deleted with its column while the column holds no result, and refused once it does", () => {
    const { db, course } = seeded();
    const first = createOfflineTest(db, course.id, { name: "A", durationMinutes: 50, gradebookKind: "test" });
    const second = createOfflineTest(db, course.id, { name: "B", durationMinutes: 50, gradebookKind: "test" });
    const column = courseColumns(db, course.id).find((c) => c.testId === second.id);
    assert.equal(keyOf(() => deleteColumn(db, column.id)), "exam.errors.gradebook.columnOfTest", "the column goes with its test only");
    updateColumn(db, column.id, { maxPoints: 50 });
    setResult(db, column.id, "anna", { points: 42 });
    assert.equal(keyOf(() => deleteTest(db, second.id)), "exam.errors.tests.offlineHasResults");
    assert.equal(getTest(db, second.id).name, "B", "the test is unchanged");
    assert.ok(courseColumns(db, course.id).some((c) => c.id === column.id), "the column is unchanged");
    deleteTest(db, first.id);
    assert.ok(!courseColumns(db, course.id).some((c) => c.name === "A"), "an empty column goes with its test");
  });

  test("notes alone do not keep an offline test, and go with its column", () => {
    const { db, course } = seeded();
    const offline = createOfflineTest(db, course.id, { name: "A", durationMinutes: 50, gradebookKind: "test" });
    const column = courseColumns(db, course.id).find((c) => c.testId === offline.id);
    setNote(db, course.id, column.id, "anna", "Cheat sheet found");
    setNote(db, course.id, column.id, "ben", "Left early");
    assert.equal(courseColumns(db, course.id).find((c) => c.id === column.id).notes, 2);
    deleteTest(db, offline.id);
    assert.ok(!courseColumns(db, course.id).some((c) => c.id === column.id), "the column went with its test");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM result_note").get().n, 0, "and its notes with it");
  });

  test("keeps away from every question path", () => {
    const { db, course } = seeded();
    const { test: offline, sitting } = running(db, course);
    startSitting(db, sitting.id);
    assert.equal(keyOf(() => startAttempt(db, "anna", offline.id)), "exam.errors.attempts.offlineTest");
    assert.equal(keyOf(() => previewView(db, offline.id)), "exam.errors.attempts.offlineTest");
    assert.equal(keyOf(() => rescheduleSitting(db, sitting.id, {})), "exam.errors.tests.offlineNoReschedule");
    // An online test still needs questions to be scheduled.
    const ids = [];
    assert.equal(keyOf(() => createTest(db, course.id, { name: "Online", questionIds: ids })), "exam.errors.tests.oneQuestion");
  });
});

describe("the release of an offline test", () => {
  /** Two offline tests with a column of 50 points: `LT0` released with a 42 for anna, `LT1` new and so not released. */
  function twoTests() {
    const { db, year, klass, course } = seeded();
    const make = (name) => {
      const made = createOfflineTest(db, course.id, { name, durationMinutes: 50, gradebookKind: "test" });
      const column = courseColumns(db, course.id).find((c) => c.testId === made.id);
      updateColumn(db, column.id, { maxPoints: 50 });
      return { test: made, column };
    };
    const lt0 = make("LT0");
    setRelease(db, lt0.test.id, true);
    setResult(db, lt0.column.id, "anna", { points: 42 });
    return { db, year, klass, course, lt0, lt1: make("LT1") };
  }
  const own = (db, username = "anna") => resultsOf(db, username).courses[0];
  const names = (db, username = "anna") => own(db, username).entries.map((entry) => entry.name);
  const teacherFraction = (db, course) => courseOverview(db, course.id, "ws").students.find((row) => row.username === "anna").proposal.fraction;

  test("a result and a note of an unreleased test reach no student and move no proposal they see, while teachers count them", () => {
    const { db, course, lt1 } = twoTests();
    assert.equal(getTest(db, lt1.test.id).released, false, "a new test starts unreleased");
    assert.equal(getTest(db, lt1.test.id).releasedAt, null);
    assert.equal(lt1.column.released, false, "the sheet's column says so");
    const before = own(db).semesters.ws.fraction;
    const teacherBefore = teacherFraction(db, course);

    setResult(db, lt1.column.id, "anna", { points: 5 });
    setNote(db, course.id, lt1.column.id, "anna", "Cheat sheet found");
    setNote(db, course.id, lt1.column.id, "ben", "Left early");
    assert.deepEqual(names(db), ["LT0"], "neither the result nor the note");
    assert.deepEqual(names(db, "ben"), [], "a note alone does not list the column");
    assert.equal(own(db).semesters.ws.fraction, before, "the proposal the student sees is unchanged");
    assert.ok(own(db).semesters.ws.categories, "the categories are still answered");

    assert.notEqual(teacherFraction(db, course), teacherBefore, "the teacher's proposal counts it");
    assert.ok(courseColumns(db, course.id).find((c) => c.id === lt1.column.id).results === 1, "the sheet counts the result");
    assert.ok(studentRecord(db, course.id, "anna").entries.some((entry) => entry.columnId === lt1.column.id), "the student's record shows it");
  });

  test("released, every result and note shows; a later result shows at once; taken back, they are hidden again", () => {
    const { db, course, lt1 } = twoTests();
    setResult(db, lt1.column.id, "anna", { points: 5 });
    setNote(db, course.id, lt1.column.id, "anna", "Cheat sheet found");
    const hidden = own(db).semesters.ws.fraction;

    const released = setRelease(db, lt1.test.id, true);
    assert.equal(released.released, true);
    assert.match(released.releasedAt, /^\d{4}-\d{2}-\d{2}T/);
    const entry = own(db).entries.find((e) => e.name === "LT1");
    assert.equal(entry.points, 5);
    assert.equal(entry.note, "Cheat sheet found");
    assert.notEqual(own(db).semesters.ws.fraction, hidden, "the proposal counts it");
    assert.equal(courseColumns(db, course.id).find((c) => c.id === lt1.column.id).released, true);

    assert.equal(setRelease(db, lt1.test.id, true).releasedAt, released.releasedAt, "releasing again keeps the first time");
    setResult(db, lt1.column.id, "ben", { points: 30 });
    assert.deepEqual(names(db, "ben"), ["LT1"], "a make-up after the release shows without another release");
    deleteResult(db, lt1.column.id, "ben");
    assert.deepEqual(names(db, "ben"), [], "and a deleted one goes");

    const back = setRelease(db, lt1.test.id, false);
    assert.equal(back.released, false);
    assert.equal(back.releasedAt, null, "the earlier time is dropped");
    assert.deepEqual(names(db), ["LT0"], "taken back, hidden again");
    assert.equal(own(db).semesters.ws.fraction, hidden, "and the proposal without it");
    assert.equal(setRelease(db, lt1.test.id, false).released, false, "taking back an unreleased test does nothing");
    assert.equal(db.prepare("SELECT points FROM manual_entry WHERE assessment_id = ? AND username = 'anna'").get(lt1.column.id).points, 5, "no result changed");
  });

  test("is refused for an online test; a copy starts unreleased", () => {
    const { db, course, lt0 } = twoTests();
    const online = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'Online', 'x', 'x')").run(course.id).lastInsertRowid);
    assert.equal(keyOf(() => setRelease(db, online, true)), "exam.errors.tests.releaseOnlyOffline");
    assert.equal(keyOf(() => setRelease(db, online, false)), "exam.errors.tests.releaseOnlyOffline");
    const copy = copyTest(db, lt0.test.id, course.id, { name: "LT0 copy", gradebookKind: "test" });
    assert.equal(getTest(db, lt0.test.id).released, true);
    assert.equal(copy.released, false, "a copy of a released test is not released");
  });

  test("the routes are a course teacher's; the student's results API follows the release", async () => {
    const dbPath = temporaryPath();
    const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
    process.env.EXAM_DB_PATH = dbPath;
    delete process.env.SCHOOL_PERIODS;
    const started = await init({ startPage: () => "/index.html", renderHandout: async () => "" });
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    enterTeacher(db, klass.id);
    const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
    const lt1 = createOfflineTest(db, course.id, { name: "LT1", durationMinutes: 50, gradebookKind: "test" });
    const column = courseColumns(db, course.id).find((c) => c.testId === lt1.id);
    updateColumn(db, column.id, { maxPoints: 50 });
    setResult(db, column.id, "anna", { points: 5 });
    setNote(db, course.id, column.id, "anna", "Cheat sheet found");
    const online = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'Online', 'x', 'x')").run(course.id).lastInsertRowid);
    let view = { vt: 1 };
    global.fetch = async () => ({ ok: true, json: async () => ({ attributes: { config: [JSON.stringify(view)] } }) });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      const username = req.get("X-As");
      req.user = {
        name: username,
        preferred_username: username,
        accessToken: "access-token",
        accessTokenDecoded: { preferred_username: username },
        keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
        rolesCalculated: JSON.stringify({ [req.get("X-Role")]: true, ...(req.get("X-Role") === "student" ? { "4bhif": true } : {}) }),
      };
      next();
    });
    app.use("/exam", started.router);
    const server = app.listen(0);
    try {
      const base = `http://127.0.0.1:${server.address().port}/exam/api`;
      const call = (method, url, as = "tdent", role = "teacher") => saved.fetch(`${base}${url}`, { method, headers: { "X-As": as, "X-Role": role } });
      const shown = async () => {
        const answer = await call("GET", "/my/results", "anna", "student");
        assert.equal(answer.status, 200);
        return (await answer.json()).courses[0].entries.map((entry) => [entry.name, entry.points, entry.note]);
      };
      assert.deepEqual(await shown(), [], "not released: nothing of it");

      assert.equal((await call("PUT", `/tests/${lt1.id}/release`, "anna", "student")).status, 403, "a student");
      view = { vt: 0 };
      assert.equal((await call("PUT", `/tests/${lt1.id}/release`)).status, 403, "a teacher in student view");
      view = { vt: 1 };
      assert.equal((await call("PUT", `/tests/${lt1.id}/release`, "other", "teacher")).status, 404, "a teacher not entered in the class");
      assert.equal(getTest(db, lt1.id).released, false, "the test stays not released");
      assert.equal((await call("PUT", `/tests/${online}/release`)).status, 409, "an online test");

      const answer = await call("PUT", `/tests/${lt1.id}/release`);
      assert.equal(answer.status, 200);
      assert.equal((await answer.json()).released, true, "it answers with the test");
      assert.deepEqual(await shown(), [["LT1", 5, "Cheat sheet found"]], "released: the result with its note");

      assert.equal((await call("DELETE", `/tests/${lt1.id}/release`, "anna", "student")).status, 403, "a student cannot take it back");
      view = { vt: 0 };
      assert.equal((await call("DELETE", `/tests/${lt1.id}/release`)).status, 403, "nor a teacher in student view");
      view = { vt: 1 };
      const back = await call("DELETE", `/tests/${lt1.id}/release`);
      assert.equal(back.status, 200);
      assert.equal((await back.json()).released, false);
      assert.deepEqual(await shown(), [], "taken back: hidden again");
    } finally {
      await new Promise((resolve) => server.close(resolve));
      global.fetch = saved.fetch;
      if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
      else process.env.EXAM_DB_PATH = saved.path;
      if (saved.periods !== undefined) process.env.SCHOOL_PERIODS = saved.periods;
    }
  });
});

describe("the release of a column", () => {
  /** A course using every category, so every kind of column can be made. */
  function everyKind() {
    const seed = seeded();
    updateCourse(seed.db, seed.course.id, {
      weights: { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 },
    });
    return seed;
  }
  const own = (db, username = "anna") => resultsOf(db, username).courses[0];
  const names = (db, username = "anna") => own(db, username).entries.map((entry) => entry.name);

  test("a new test, short test or homework starts unreleased; participation, presentation, project and +/- have no release", () => {
    const { db, course } = everyKind();
    for (const kind of ["test", "shorttest", "homework"]) {
      const made = createColumn(db, course.id, { kind, name: kind, date: "2026-11-05" });
      assert.deepEqual([made.released, made.releasedAt], [false, null], `a new ${kind} column`);
    }
    const project = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2026-11-20" });
    const others = [
      createColumn(db, course.id, { kind: "plusminus", name: "Round", date: "2026-11-05" }),
      createColumn(db, course.id, { kind: "presentation", name: "Referat Git", date: "2026-11-05" }),
      project,
      createColumn(db, course.id, { kind: "projectmark", projectId: project.id, date: "2026-11-10" }),
    ];
    for (const column of others) {
      assert.equal(column.released, undefined, `${column.kind} carries no release`);
      assert.equal(keyOf(() => setColumnRelease(db, column.id, true)), "exam.errors.gradebook.releaseKind", `${column.kind} is refused`);
      assert.equal(keyOf(() => setColumnRelease(db, column.id, false)), "exam.errors.gradebook.releaseKind");
    }
    const offline = createOfflineTest(db, course.id, { name: "LT", durationMinutes: 50, gradebookKind: "shorttest" });
    assert.equal(courseColumns(db, course.id).find((c) => c.testId === offline.id).released, false, "an offline test's column too");
  });

  test("an unreleased homework shows neither result, note nor share in the proposal; released it does, and later results with it", () => {
    const { db, course } = everyKind();
    const round = createColumn(db, course.id, { kind: "plusminus", name: "Round", date: "2026-11-04" });
    setResult(db, round.id, "anna", { mark: "+" });
    assert.deepEqual(names(db), ["Round"], "participation is shown at once");
    const before = own(db).semesters.ws.fraction;

    const homework = createColumn(db, course.id, { kind: "homework", name: "Greeting service", date: "2026-11-05", maxPoints: 10 });
    setResult(db, homework.id, "anna", { points: 2 });
    setNote(db, course.id, homework.id, "anna", "You forgot GreetingService.java");
    setNote(db, course.id, homework.id, "ben", "Handed in late");
    assert.deepEqual(names(db), ["Round"], "neither the result nor the note");
    assert.deepEqual(names(db, "ben"), [], "a note alone does not list the column");
    assert.equal(own(db).semesters.ws.fraction, before, "no share in the proposal the student sees");
    assert.ok(studentRecord(db, course.id, "anna").entries.some((entry) => entry.columnId === homework.id), "the teacher sees it");

    const released = setColumnRelease(db, homework.id, true);
    assert.equal(released.released, true);
    assert.match(released.releasedAt, /^\d{4}-\d{2}-\d{2}T/);
    const entry = own(db).entries.find((e) => e.name === "Greeting service");
    assert.deepEqual([entry.points, entry.note], [2, "You forgot GreetingService.java"]);
    assert.notEqual(own(db).semesters.ws.fraction, before, "the proposal counts it");
    assert.equal(setColumnRelease(db, homework.id, true).releasedAt, released.releasedAt, "releasing again keeps the first time");
    setResult(db, homework.id, "cara", { points: 8 });
    assert.deepEqual(names(db, "cara"), ["Greeting service"], "a later result shows without another release");

    const back = setColumnRelease(db, homework.id, false);
    assert.deepEqual([back.released, back.releasedAt], [false, null], "taken back, the time is dropped");
    assert.deepEqual(names(db), ["Round"], "hidden again");
    assert.equal(own(db).semesters.ws.fraction, before);
  });

  test("an offline test's release is its column's: either way releases both", () => {
    const { db, course } = everyKind();
    const offline = createOfflineTest(db, course.id, { name: "LT", durationMinutes: 50, gradebookKind: "test" });
    const column = courseColumns(db, course.id).find((c) => c.testId === offline.id);
    setColumnRelease(db, column.id, true);
    assert.equal(getTest(db, offline.id).released, true, "the test reads its column");
    setRelease(db, offline.id, false);
    assert.equal(courseColumns(db, course.id).find((c) => c.id === column.id).released, false, "the column follows the test");
    assert.equal(db.prepare("SELECT released_at FROM test WHERE id = ?").get(offline.id).released_at, null, "the test's own field in step");
    setRelease(db, offline.id, true);
    const at = db.prepare("SELECT released_at FROM test WHERE id = ?").get(offline.id).released_at;
    assert.equal(at, courseColumns(db, course.id).find((c) => c.id === column.id).releasedAt, "the same time on both");
  });

  test("is refused in a closed year", () => {
    const { db, year, course } = everyKind();
    const homework = createColumn(db, course.id, { kind: "homework", name: "HÜ", date: "2026-11-05" });
    db.prepare("UPDATE school_year SET closed_at = ? WHERE id = ?").run("2027-07-10T00:00:00Z", year.id);
    assert.equal(keyOf(() => setColumnRelease(db, homework.id, true)), "exam.errors.years.closed");
  });

  test("the column routes are a course teacher's; the student's results API follows the release", async () => {
    const dbPath = temporaryPath();
    const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
    process.env.EXAM_DB_PATH = dbPath;
    delete process.env.SCHOOL_PERIODS;
    const started = await init({ startPage: () => "/index.html", renderHandout: async () => "" });
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    enterTeacher(db, klass.id);
    const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
    const homework = createColumn(db, course.id, { kind: "homework", name: "Greeting service", date: "2026-11-05" });
    setResult(db, homework.id, "anna", { percent: 70 });
    setNote(db, course.id, homework.id, "anna", "Missing tests");
    const round = createColumn(db, course.id, { kind: "plusminus", name: "Round", date: "2026-11-04" });
    setResult(db, round.id, "anna", { mark: "+" });
    let view = { vt: 1 };
    global.fetch = async () => ({ ok: true, json: async () => ({ attributes: { config: [JSON.stringify(view)] } }) });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      const username = req.get("X-As");
      req.user = {
        name: username,
        preferred_username: username,
        accessToken: "access-token",
        accessTokenDecoded: { preferred_username: username },
        keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
        rolesCalculated: JSON.stringify({ [req.get("X-Role")]: true, ...(req.get("X-Role") === "student" ? { "4bhif": true } : {}) }),
      };
      next();
    });
    app.use("/exam", started.router);
    const server = app.listen(0);
    try {
      const base = `http://127.0.0.1:${server.address().port}/exam/api`;
      const call = (method, url, as = "tdent", role = "teacher") => saved.fetch(`${base}${url}`, { method, headers: { "X-As": as, "X-Role": role } });
      const shown = async () => {
        const answer = await call("GET", "/my/results", "anna", "student");
        assert.equal(answer.status, 200);
        return (await answer.json()).courses[0].entries.map((entry) => [entry.name, entry.note]);
      };
      assert.deepEqual(await shown(), [["Round", null]], "participation at once, the homework not");

      assert.equal((await call("PUT", `/assessments/${homework.id}/release`, "anna", "student")).status, 403, "a student");
      view = { vt: 0 };
      assert.equal((await call("PUT", `/assessments/${homework.id}/release`)).status, 403, "a teacher in student view");
      view = { vt: 1 };
      assert.equal((await call("PUT", `/assessments/${homework.id}/release`, "other", "teacher")).status, 404, "a teacher not entered in the class");
      assert.equal(courseColumns(db, course.id).find((c) => c.id === homework.id).released, false, "the column stays not released");
      assert.equal((await call("PUT", `/assessments/${round.id}/release`)).status, 409, "participation has no release");

      const answer = await call("PUT", `/assessments/${homework.id}/release`);
      assert.equal(answer.status, 200);
      const column = await answer.json();
      assert.deepEqual([column.id, column.released], [homework.id, true], "it answers with the column");
      assert.deepEqual(await shown(), [["Round", null], ["Greeting service", "Missing tests"]], "released: the result with its note");

      assert.equal((await call("DELETE", `/assessments/${homework.id}/release`, "anna", "student")).status, 403, "a student cannot take it back");
      const back = await call("DELETE", `/assessments/${homework.id}/release`);
      assert.equal(back.status, 200);
      assert.equal((await back.json()).released, false);
      assert.deepEqual(await shown(), [["Round", null]], "taken back: hidden again");
    } finally {
      await new Promise((resolve) => server.close(resolve));
      global.fetch = saved.fetch;
      if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
      else process.env.EXAM_DB_PATH = saved.path;
      if (saved.periods !== undefined) process.env.SCHOOL_PERIODS = saved.periods;
    }
  });
});

describe("the migration to releases", () => {
  test("an offline test from before is released, an online one is not; a new and a copied one are not", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    const all = readMigrations();
    const release = all.findIndex((migration) => migration.name.startsWith("029-"));
    assert.ok(release > 0, "migration 029 is there");
    migrate(db, dbPath, all.slice(0, release));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }] });
    const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
    const old = createOfflineTest(db, course.id, { name: "Before", durationMinutes: 50, gradebookKind: "test" });
    const column = courseColumns(db, course.id).find((c) => c.testId === old.id);
    updateColumn(db, column.id, { maxPoints: 50 });
    setResult(db, column.id, "anna", { points: 40 });
    assert.deepEqual(resultsOf(db, "anna").courses[0].entries.map((entry) => entry.name), ["Before"], "before 029 the student sees it");
    const online = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'Online', 'x', 'x')").run(course.id).lastInsertRowid);

    migrate(db, dbPath, all);
    assert.equal(getTest(db, old.id).released, true, "an existing offline test counts as released");
    assert.match(getTest(db, old.id).releasedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(db.prepare("SELECT released_at FROM test WHERE id = ?").get(online).released_at, null, "an online test keeps NULL");
    assert.deepEqual(resultsOf(db, "anna").courses[0].entries.map((entry) => entry.name), ["Before"], "and the student still sees it");
    assert.equal(createOfflineTest(db, course.id, { name: "After", durationMinutes: 50, gradebookKind: "test" }).released, false, "a new one is not");
    assert.equal(copyTest(db, old.id, course.id, { name: "Copy", gradebookKind: "test" }).released, false, "a copied one is not");
  });

  test("031 keeps every existing test, short test and homework released and each offline test's state, closed years included", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    const all = readMigrations();
    const columnRelease = all.findIndex((migration) => migration.name.startsWith("031-"));
    assert.ok(columnRelease > 0, "migration 031 is there");
    migrate(db, dbPath, all.slice(0, columnRelease));
    const old = createYear(db, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-03" });
    const oldClass = createClass(db, old.id, { name: "3bhif", students: [{ username: "anna" }] });
    const oldCourse = createCourse(db, oldClass.id, { subject: "POS", language: "de" });
    const oldHomework = createColumn(db, oldCourse.id, { kind: "homework", name: "Old HÜ", date: "2026-03-01" });
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }] });
    const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
    const homework = createColumn(db, course.id, { kind: "homework", name: "HÜ 1", date: "2026-11-05" });
    const short = createColumn(db, course.id, { kind: "shorttest", name: "Quickie", date: "2026-11-06" });
    const round = createColumn(db, course.id, { kind: "plusminus", name: "Round", date: "2026-11-04" });
    setResult(db, homework.id, "anna", { percent: 80 });
    const released = createOfflineTest(db, course.id, { name: "Released", durationMinutes: 50, gradebookKind: "test" });
    // Released as the code before 031 did it, on the test.
    db.prepare("UPDATE test SET released_at = '2026-11-20T10:00:00.000Z' WHERE id = ?").run(released.id);
    const open = createOfflineTest(db, course.id, { name: "Open", durationMinutes: 50, gradebookKind: "test" });
    db.prepare("UPDATE school_year SET closed_at = ? WHERE id = ?").run("2026-07-10T00:00:00Z", old.id);
    const columnOf = (testId) => db.prepare("SELECT assessment_id FROM test WHERE id = ?").get(testId).assessment_id;

    migrate(db, dbPath, all);
    const state = (id) => db.prepare("SELECT released_at FROM assessment WHERE id = ?").get(id).released_at;
    for (const id of [homework.id, short.id, oldHomework.id]) assert.match(state(id), /^\d{4}-\d{2}-\d{2}T/, `column ${id} counts as released`);
    assert.equal(state(round.id), null, "participation keeps NULL");
    assert.equal(state(columnOf(released.id)), db.prepare("SELECT released_at FROM test WHERE id = ?").get(released.id).released_at, "a released test's column takes its time");
    assert.equal(state(columnOf(open.id)), null, "an unreleased offline test stays unreleased");
    assert.equal(getTest(db, open.id).released, false);
    assert.deepEqual(resultsOf(db, "anna", { yearId: year.id }).courses[0].entries.map((entry) => entry.name), ["HÜ 1"], "the student still sees the homework");
    assert.equal(createColumn(db, course.id, { kind: "homework", name: "HÜ 2", date: "2026-11-10" }).released, false, "a new one is not");
    assert.throws(() => db.prepare("UPDATE assessment SET name = 'x' WHERE id = ?").run(oldHomework.id), /school year closed/, "the closed-year trigger is back");
  });
});

describe("an offline sitting", () => {
  test("does not open at its planned time, only when started, for the test's duration", () => {
    const { db, course } = seeded();
    const { sitting } = running(db, course);
    db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ? WHERE id = ?").run(inMinutes(-5), inMinutes(95), sitting.id);
    assert.equal(getSitting(db, sitting.id).state, "scheduled", "the planned time passed, nobody pressed start");
    assert.deepEqual(openTestsOf(db, "anna"), []);
    assert.equal(nextOpenTestsChange(db, "anna"), null, "no timer waits for a planned time");

    const at = new Date().toISOString();
    const started = startSitting(db, sitting.id, at);
    assert.equal(started.state, "open");
    assert.equal(started.startedAt, at);
    assert.equal(started.opensAt, at);
    assert.equal(Date.parse(started.closesAt) - Date.parse(at), 100 * 60000, "the window runs from the press for the duration");
    assert.equal(courseColumns(db, course.id).find((c) => c.name === "POS Langtest 1").date, viennaDate(at), "the column is dated by the start");
    assert.equal(keyOf(() => startSitting(db, sitting.id)), "exam.errors.tests.sittingStarted");
    assert.equal(keyOf(() => updateSitting(db, sitting.id, { opensAt: inMinutes(60) })), "exam.errors.tests.sittingStarted");
    assert.equal(keyOf(() => deleteSitting(db, sitting.id)), "exam.errors.tests.sittingRunning", "never while it runs");
    const [entry] = openTestsOf(db, "anna");
    assert.equal(entry.kind, "offline");
    assert.equal(entry.sittingId, sitting.id);
    assert.equal(entry.handout, "A");
    assert.equal(entry.attempt, null);
    assert.equal(nextOpenTestsChange(db, "anna"), started.closesAt);
  });

  test("is extended and ended only once started, for everyone on it", () => {
    const { db, course } = seeded();
    const { sitting } = running(db, course);
    assert.equal(keyOf(() => extendSitting(db, sitting.id, { minutes: 10 })), "exam.errors.tests.sittingNotOpen");
    assert.equal(keyOf(() => endSitting(db, sitting.id)), "exam.errors.tests.sittingNotOpen");
    // Started a minute back, so the end below cannot fall into the millisecond
    // the window opened in (`endSitting` refuses that, by design).
    const started = startSitting(db, sitting.id, inMinutes(-1));
    const extended = extendSitting(db, sitting.id, { minutes: 10 });
    assert.equal(Date.parse(extended.closesAt) - Date.parse(started.closesAt), 10 * 60000);
    const ended = endSitting(db, sitting.id);
    assert.equal(ended.state, "over");
    assert.deepEqual(openTestsOf(db, "anna"), [], "the window closed for everyone");
    deleteSitting(db, sitting.id);
    assert.equal(getTest(db, sitting.testId).sittings.length, 0, "once over it can go, in an emergency");
  });

  test("is not ended at the moment it opened, and stays open as it was", () => {
    const { db, course } = seeded();
    const { sitting } = running(db, course);
    const started = startSitting(db, sitting.id, inMinutes(-1));
    assert.equal(keyOf(() => endSitting(db, sitting.id, started.opensAt)), "exam.errors.tests.sittingEndBeforeOpen");
    const after = getSitting(db, sitting.id);
    assert.equal(after.state, "open", "a refused end leaves the sitting open");
    assert.equal(after.closesAt, started.closesAt, "and its window as it was");
  });

  test("is not started while a handout does not resolve, and the refusal names it", async () => {
    const { db, course } = seeded();
    const { test: offline, sitting } = running(db, course);
    fs.renameSync(path.join(corpus, "POS/LT1-B.md"), path.join(corpus, "POS/LT1-B-renamed.md"));
    await scan();
    try {
      assert.deepEqual(getTest(db, offline.id).handouts.map((h) => h.resolves), [true, false], "the old path shows unresolved");
      assert.throws(() => startSitting(db, sitting.id), (error) => error.key === "exam.errors.tests.handoutUnresolved" && error.params.group === "B");
      updateTest(db, offline.id, { handoutB: "POS/LT1-B-renamed.md" });
      assert.equal(startSitting(db, sitting.id).state, "open", "choosing the file again clears it");
    } finally {
      fs.renameSync(path.join(corpus, "POS/LT1-B-renamed.md"), path.join(corpus, "POS/LT1-B.md"));
      await scan();
    }
  });

  test("an online sitting has no start button", () => {
    const { db, course } = seeded();
    const xml = `<?xml version="1.0" encoding="UTF-8"?><quiz><question type="category"><category><text>$course$/top/A</text></category></question>
      <question type="truefalse"><name><text>Q</text></name><questiontext format="html"><text>&lt;p&gt;s&lt;/p&gt;</text></questiontext>
      <answer fraction="100" format="moodle_auto_format"><text>true</text></answer><answer fraction="0" format="moodle_auto_format"><text>false</text></answer></question></quiz>`;
    importPool(db, xml, xml);
    const online = createTest(db, course.id, { name: "Online", questionIds: listQuestions(db).map((q) => q.id) });
    const sitting = createSitting(db, online.id, { opensAt: inMinutes(60), closesAt: inMinutes(120), durationMinutes: 15 });
    assert.equal(keyOf(() => startSitting(db, sitting.id)), "exam.errors.tests.onlineNoStart");
    assert.equal(keyOf(() => setAttendance(db, sitting.id, "anna", { present: false })), "exam.errors.tests.onlineNoAttendance");
  });
});

describe("the duration of an offline sitting", () => {
  test("is its own: a 160-minute plan of a 100-minute test runs 160 minutes from its start", () => {
    const { db, course } = seeded();
    const offline = createOfflineTest(db, course.id, { name: "POS Langtest 1", durationMinutes: 100, gradebookKind: "test" });
    const opensAt = inMinutes(30);
    const planned = createSitting(db, offline.id, { opensAt, durationMinutes: 160 });
    assert.equal(planned.durationS, 160 * 60);
    assert.equal(Date.parse(planned.closesAt) - Date.parse(planned.opensAt), 160 * 60000, "the planned end follows the sitting's duration");
    const at = "2026-11-30T09:57:00.000Z"; // 10:57 Vienna time
    const started = startSitting(db, planned.id, at);
    assert.equal(started.closesAt, "2026-11-30T12:37:00.000Z", "10:57 to 13:37 Vienna time");
  });

  test("defaults to the test's for a first sitting, the first sitting's for a make-up, and its own on a change", () => {
    const { db, course } = seeded();
    const offline = createOfflineTest(db, course.id, { name: "POS Langtest 1", durationMinutes: 100, gradebookKind: "test" });
    const first = createSitting(db, offline.id, { opensAt: inMinutes(30) });
    assert.equal(first.durationS, 100 * 60, "the test's duration is the proposal");
    const changed = updateSitting(db, first.id, { opensAt: inMinutes(40), durationMinutes: 160 });
    assert.equal(changed.durationS, 160 * 60);
    assert.equal(updateSitting(db, first.id, { opensAt: inMinutes(50) }).durationS, 160 * 60, "kept without durationMinutes");
    const makeup = createSitting(db, offline.id, { opensAt: inMinutes(300) });
    assert.equal(makeup.durationS, 160 * 60, "a make-up proposes the first sitting's");
    const shorter = updateSitting(db, makeup.id, { durationMinutes: 100 });
    assert.equal(Date.parse(shorter.closesAt) - Date.parse(shorter.opensAt), 100 * 60000);
    assert.equal(getSitting(db, first.id).durationS, 160 * 60, "the first sitting keeps its own");
  });

  test("refuses 0 and 601 minutes and plans nothing", () => {
    const { db, course } = seeded();
    const offline = createOfflineTest(db, course.id, { name: "POS Langtest 1", durationMinutes: 100, gradebookKind: "test" });
    for (const durationMinutes of [0, 601, 2.5, "50"]) {
      assert.equal(keyOf(() => createSitting(db, offline.id, { opensAt: inMinutes(30), durationMinutes })), "exam.errors.tests.durationMinutes", String(durationMinutes));
    }
    assert.deepEqual(getTest(db, offline.id).sittings ?? [], []);
    const sitting = createSitting(db, offline.id, { opensAt: inMinutes(30) });
    assert.equal(keyOf(() => updateSitting(db, sitting.id, { durationMinutes: 601 })), "exam.errors.tests.durationMinutes");
    assert.equal(getSitting(db, sitting.id).durationS, 100 * 60);
  });

  test("changing the test's duration leaves a planned sitting's alone", () => {
    const { db, course } = seeded();
    const offline = createOfflineTest(db, course.id, { name: "POS Langtest 1", durationMinutes: 100, gradebookKind: "test" });
    const sitting = createSitting(db, offline.id, { opensAt: inMinutes(30), durationMinutes: 160 });
    assert.equal(updateTest(db, offline.id, { durationMinutes: 90 }).durationS, 90 * 60);
    const kept = getSitting(db, sitting.id);
    assert.equal(kept.durationS, 160 * 60);
    assert.equal(Date.parse(kept.closesAt) - Date.parse(kept.opensAt), 160 * 60000);
  });
});

describe("the attendance table", () => {
  test("everyone starts present in group A; absence and group take effect on the open tests at once", () => {
    const { db, course } = seeded();
    const { sitting } = running(db, course);
    assert.deepEqual(
      liveSnapshot(db, sitting.id).participants.map((p) => [p.username, p.present, p.group]),
      [["anna", true, "A"], ["ben", true, "A"], ["cara", true, "A"]]
    );
    setAttendance(db, sitting.id, "cara", { present: false });
    setAttendance(db, sitting.id, "ben", { group: "B" });
    startSitting(db, sitting.id);
    assert.deepEqual(openTestsOf(db, "cara"), [], "an absent participant sees nothing");
    assert.equal(openTestsOf(db, "ben")[0].handout, "B");
    setAttendance(db, sitting.id, "cara", { present: true });
    assert.equal(openTestsOf(db, "cara")[0].handout, "A", "arriving late, without starting anything again");
    setAttendance(db, sitting.id, "ben", { group: "A" });
    assert.equal(openTestsOf(db, "ben")[0].handout, "A");
    const snapshot = liveSnapshot(db, sitting.id);
    assert.equal(snapshot.kind, "offline");
    assert.ok(snapshot.sitting.startedAt);
    assert.deepEqual(Object.keys(snapshot.participants[0]).sort(), ["familyName", "givenName", "grade", "group", "maxPoints", "points", "present", "retake", "teacherNote", "username", "value"], "names, the retake mark, the teacher's note and the result only");
    // The teacher's note is independent of presence and group (`offline-test`).
    setTeacherNote(db, snapshot.test.id, "ben", "Phone on the desk, taken away at 10:12");
    setAttendance(db, sitting.id, "ben", { present: false });
    setAttendance(db, sitting.id, "ben", { present: true, group: "B" });
    assert.equal(liveParticipant(db, sitting.id, "ben").teacherNote, "Phone on the desk, taken away at 10:12", "absent, present again and another group leave it");
  });

  test("refuses a non-participant, a group B without handout B, and values it cannot read", () => {
    const { db, course } = seeded();
    const { sitting } = running(db, course, { handoutB: null });
    assert.equal(keyOf(() => setAttendance(db, sitting.id, "zoe", { present: false })), "exam.errors.tests.notParticipant");
    assert.equal(keyOf(() => setAttendance(db, sitting.id, "anna", { group: "B" })), "exam.errors.tests.noHandoutB");
    assert.equal(keyOf(() => setAttendance(db, sitting.id, "anna", { group: "C" })), "exam.errors.tests.handoutGroup");
    assert.equal(keyOf(() => setAttendance(db, sitting.id, "anna", { present: "no" })), "exam.errors.tests.presentFlag");
  });

  test("changing a planned sitting's participants keeps the attendance of those who stay", () => {
    const { db, course } = seeded();
    const { sitting } = running(db, course);
    setAttendance(db, sitting.id, "ben", { present: false, group: "B" });
    updateSitting(db, sitting.id, { participants: ["ben", "cara"] });
    assert.deepEqual(
      liveSnapshot(db, sitting.id).participants.map((p) => [p.username, p.present, p.group]),
      [["ben", false, "B"], ["cara", true, "A"]]
    );
  });
});

describe("the grade on the attendance page (offline-live-view-grade)", () => {
  /** `running` with its column out of 24 points. */
  function graded(db, course) {
    const made = running(db, course);
    const column = courseColumns(db, course.id).find((c) => c.testId === made.test.id);
    updateColumn(db, column.id, { maxPoints: 24 });
    return { ...made, column };
  }
  const resultKeys = ["grade", "value", "points", "maxPoints", "factor", "enteredValue", "resultGroup"];
  const of = (snapshot, username) => snapshot.participants.find((participant) => participant.username === username);

  test("a typed result shows its grade, points and percentage; without one the grade is null; release does not matter", () => {
    const { db, course } = seeded();
    const { sitting, column, test: offline } = graded(db, course);
    setResult(db, column.id, "anna", { points: 18 });
    assert.equal(getTest(db, offline.id).released, false, "not released");
    const scale = readScale(db, course.id);
    const anna = of(liveSnapshot(db, sitting.id), "anna");
    assert.deepEqual([anna.grade, anna.value, anna.points, anna.maxPoints], [gradeFor(0.75, scale), 0.75, 18, 24], "the grade the sheet counts for 75 %");
    assert.equal(anna.factor, undefined, "no factor raised it");
    const ben = of(liveSnapshot(db, sitting.id), "ben");
    assert.deepEqual([ben.grade, ben.value, ben.points, ben.maxPoints], [null, null, null, null], "not graded yet");
    assert.equal(liveParticipant(db, sitting.id, "anna").grade, anna.grade, "a single participant carries it as well");
    assert.equal(liveParticipant(db, sitting.id, "ben").grade, null);
    assert.equal(anna.group, "A", "the attendance's group stays");
    deleteResult(db, column.id, "anna");
    assert.equal(liveParticipant(db, sitting.id, "anna").grade, null, "a deleted result goes");
  });

  test("the factor A:B shows the counted grade with the entered result", () => {
    const { db, course } = seeded();
    const { sitting, column } = graded(db, course);
    setAttendance(db, sitting.id, "ben", { group: "B" });
    startSitting(db, sitting.id, inMinutes(-1));
    updateColumn(db, column.id, { groupFactor: { a: 1, b: 1.2 } });
    setResult(db, column.id, "ben", { points: 18 });
    const ben = of(liveSnapshot(db, sitting.id), "ben");
    assert.equal(ben.grade, gradeFor(0.9, readScale(db, course.id)), "the grade for 90 %");
    assert.ok(Math.abs(ben.value - 0.9) < 1e-9, "the counted value");
    assert.deepEqual([ben.points, ben.maxPoints, ben.factor, ben.enteredValue, ben.resultGroup, ben.group], [18, 24, 1.2, 0.75, "B", "B"]);
  });

  test("a make-up's page shows the result, and so does the first sitting's for the absent student", () => {
    const { db, course } = seeded();
    const { test: offline, sitting, column } = graded(db, course);
    setAttendance(db, sitting.id, "cara", { present: false });
    startSitting(db, sitting.id, inMinutes(-1));
    endSitting(db, sitting.id);
    const makeup = createSitting(db, offline.id, { opensAt: inMinutes(60) });
    setResult(db, column.id, "cara", { points: 12 });
    const expected = gradeFor(0.5, readScale(db, course.id));
    assert.equal(of(liveSnapshot(db, makeup.id), "cara").grade, expected, "the make-up's page");
    const first = of(liveSnapshot(db, sitting.id), "cara");
    assert.deepEqual([first.present, first.grade], [false, expected], "absent in the first sitting, the one result shows there too");
  });

  test("the view for the class carries none of the result's keys", () => {
    const { db, course } = seeded();
    const { sitting, column } = graded(db, course);
    setAttendance(db, sitting.id, "ben", { group: "B" });
    startSitting(db, sitting.id, inMinutes(-1));
    updateColumn(db, column.id, { groupFactor: { a: 1, b: 1.2 } });
    setResult(db, column.id, "anna", { points: 18 });
    setResult(db, column.id, "ben", { points: 18 });
    for (const participant of liveSnapshot(db, sitting.id, undefined, { screen: true }).participants) {
      for (const key of resultKeys) assert.equal(key in participant, false, `${participant.username} carries no ${key}`);
    }
  });

  test("a result typed or deleted through the sheet's routes reaches the sitting's stream", async () => {
    const dbPath = temporaryPath();
    const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
    process.env.EXAM_DB_PATH = dbPath;
    delete process.env.SCHOOL_PERIODS;
    const started = await init({ startPage: () => "/index.html", renderHandout: async () => "" });
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    enterTeacher(db, klass.id);
    const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
    const { sitting, column } = graded(db, course);
    const manual = createColumn(db, course.id, { kind: "test", name: "Manual", date: "2026-10-01", maxPoints: 10 }).id;
    global.fetch = async () => ({ ok: true, json: async () => ({ attributes: { config: [JSON.stringify({ vt: 1 })] } }) });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      const username = req.get("X-As");
      req.user = {
        name: username,
        preferred_username: username,
        accessToken: "access-token",
        accessTokenDecoded: { preferred_username: username },
        keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
        rolesCalculated: JSON.stringify({ teacher: true }),
      };
      next();
    });
    app.use("/exam", started.router);
    const server = app.listen(0);
    const heard = [];
    const stop = listen(sitting.id, (event) => heard.push(event));
    try {
      const base = `http://127.0.0.1:${server.address().port}/exam/api`;
      const call = (method, url, body) =>
        saved.fetch(`${base}${url}`, { method, headers: { "X-As": "tdent", "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      assert.equal((await call("PUT", `/assessments/${column.id}/results/Anna`, { points: 18 })).status, 200);
      assert.equal((await call("DELETE", `/assessments/${column.id}/results/anna`)).status, 200);
      assert.equal((await call("PUT", `/assessments/${manual}/results/ben`, { points: 5 })).status, 200);
      assert.deepEqual(heard, [{ type: "result", username: "anna" }, { type: "result", username: "anna" }], "the test's column only, once per change");
    } finally {
      stop();
      await new Promise((resolve) => server.close(resolve));
      global.fetch = saved.fetch;
      if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
      else process.env.EXAM_DB_PATH = saved.path;
      if (saved.periods !== undefined) process.env.SCHOOL_PERIODS = saved.periods;
    }
  });
});

describe("a make-up of an offline test", () => {
  test("is for everybody not present in a started sitting, with the same duration and handouts, and its own start", () => {
    const { db, klass, course } = seeded();
    const { test: offline, sitting } = running(db, course);
    for (const username of ["ben", "cara"]) setAttendance(db, sitting.id, username, { present: false });
    // Started a minute back, so the end below cannot fall into the millisecond
    // the window opened in (`endSitting` refuses that, by design).
    startSitting(db, sitting.id, inMinutes(-1));
    endSitting(db, sitting.id);
    assert.equal(keyOf(() => createSitting(db, offline.id, { opensAt: inMinutes(60), participants: ["ben"] })), "exam.errors.tests.makeupNoChoice");
    const makeup = createSitting(db, offline.id, { opensAt: inMinutes(60) });
    assert.equal(makeup.makeup, true);
    assert.deepEqual([makeup.participants, makeup.retakes], [["ben", "cara"], []], "both absent ones, nobody chosen");
    assert.deepEqual(getTest(db, offline.id).written, ["anna"], "the form names who was present");
    assert.equal(makeup.durationS, 6000);
    assert.equal(makeup.state, "scheduled");
    // Marked present after the make-up was planned: no longer a participant.
    setAttendance(db, sitting.id, "cara", { present: true });
    assert.deepEqual(getSitting(db, makeup.id).participants, ["ben"]);
    assert.deepEqual(getTest(db, offline.id).written, ["anna", "cara"]);
    setAttendance(db, sitting.id, "cara", { present: false });
    setAttendance(db, makeup.id, "cara", { present: false });
    startSitting(db, makeup.id);
    // Fixed at the start: a student added now is not in it.
    addToRoster(db, klass.id, { username: "dora" });
    assert.deepEqual(getSitting(db, makeup.id).participants, ["ben", "cara"]);
    assert.equal(openTestsOf(db, "ben")[0].sittingId, makeup.id);
    assert.deepEqual(openTestsOf(db, "cara"), [], "the third has no sitting left");
  });

  test("a retake on paper is marked, present in group B, and counts with group B", () => {
    const { db, course } = seeded();
    const { test: offline, sitting } = running(db, course);
    setAttendance(db, sitting.id, "ben", { present: false });
    startSitting(db, sitting.id, inMinutes(-1));
    endSitting(db, sitting.id);
    assert.equal(keyOf(() => createSitting(db, offline.id, { opensAt: inMinutes(60), retakes: ["ben"] })), "exam.errors.tests.retakeNotWritten");
    const makeup = createSitting(db, offline.id, { opensAt: inMinutes(60), retakes: ["anna"] });
    assert.deepEqual([makeup.participants, makeup.retakes], [["anna", "ben"], ["anna"]]);
    setAttendance(db, makeup.id, "anna", { group: "B" });
    const back = updateSitting(db, makeup.id, { retakes: [] });
    assert.deepEqual(back.participants, ["ben"], "a retake taken back");
    const again = updateSitting(db, makeup.id, { retakes: ["anna"] });
    assert.deepEqual(again.retakes, ["anna"]);
    setAttendance(db, makeup.id, "anna", { group: "B" });
    startSitting(db, makeup.id);
    assert.equal(liveSnapshot(db, makeup.id).participants.find((p) => p.username === "anna").retake, true, "the attendance table marks the retake");
    assert.equal(countingGroups(db, course.id).get(`${offline.id}/anna`), "B");
  });
});

describe("the group that counts for the factor A:B", () => {
  test("is the group of the latest started sitting a participant was present at, otherwise A", () => {
    const { db, course } = seeded();
    const { test: offline, sitting } = running(db, course);
    setAttendance(db, sitting.id, "ben", { present: false });
    setAttendance(db, sitting.id, "cara", { present: false });
    setAttendance(db, sitting.id, "anna", { group: "B" });
    assert.deepEqual([...countingGroups(db, course.id)], [], "a planned sitting has nobody present yet");
    startSitting(db, sitting.id, inMinutes(-1));
    endSitting(db, sitting.id);
    const makeup = createSitting(db, offline.id, { opensAt: inMinutes(60) });
    setAttendance(db, makeup.id, "ben", { group: "B" });
    setAttendance(db, makeup.id, "cara", { present: false });
    startSitting(db, makeup.id);
    const groups = countingGroups(db, course.id);
    assert.equal(groups.get(`${offline.id}/anna`), "B");
    assert.equal(groups.get(`${offline.id}/ben`), "B", "absent from the first sitting, in group B at the make-up");
    assert.equal(groups.has(`${offline.id}/cara`), false, "present in no sitting, so group A");
  });
});

describe("a handout", () => {
  test("is served to a present participant of their group, while the window is open, and to nobody else", () => {
    const { db, course } = seeded();
    const { sitting } = running(db, course);
    setAttendance(db, sitting.id, "ben", { group: "B" });
    setAttendance(db, sitting.id, "cara", { present: false });
    assert.equal(servableHandout(db, "anna", sitting.id), null, "before the start");
    startSitting(db, sitting.id);
    assert.equal(servableHandout(db, "anna", sitting.id).path, "POS/LT1-A.md");
    assert.equal(servableHandout(db, "ben", sitting.id).path, "POS/LT1-B.md", "the other group's file");
    assert.equal(servableHandout(db, "cara", sitting.id), null, "absent");
    assert.equal(servableHandout(db, "zoe", sitting.id), null, "not a participant");
    assert.equal(servableHandout(db, "anna", sitting.id + 1), null, "another sitting");
    const closes = getSitting(db, sitting.id).closesAt;
    assert.equal(servableHandout(db, "anna", sitting.id, new Date(Date.parse(closes) + 1000).toISOString()), null, "one second after the window");
  });

  test("the picker lists every Markdown file and flags those the class can read already", () => {
    const flagged = Object.fromEntries(corpusFiles("4BHIF").map((file) => [file.path, file.classReadable]));
    assert.equal(flagged["POS/Open.md"], true, "no directive");
    assert.equal(flagged["POS/Class.md"], true, "the class's own role");
    assert.equal(flagged["POS/Other.md"], false);
    assert.equal(flagged["POS/LT1-A.md"], false);
    assert.ok(corpusFiles("4bhif").every((file) => file.path.endsWith(".md") && typeof file.folder === "string"));
  });

  test("the picker's files carry their kind and a label without the kind's suffix (corpus-picker)", () => {
    assert.deepEqual(pickerName("(04) Queries (PRES).md"), { materialKind: "PRES", label: "(04) Queries", title: "Queries" });
    assert.deepEqual(pickerName("Notes.md"), { materialKind: null, label: "Notes", title: "Notes" });
    assert.deepEqual(pickerName("Docker Compose (TECH).md"), { materialKind: "TECH", label: "Docker Compose", title: "Docker Compose" });
    assert.deepEqual(pickerName("(02) Test (draft).md"), { materialKind: null, label: "(02) Test (draft)", title: "Test (draft)" }, "a parenthesis that is no kind stays");
    assert.deepEqual(pickerName("(01) (PRES).md"), { materialKind: null, label: "(01) (PRES)", title: "(01) (PRES)" }, "a position and a kind only are a name");
    for (const files of [corpusFiles(null), corpusFiles("4BHIF")]) {
      assert.ok(files.every((file) => typeof file.label === "string" && "materialKind" in file && file.name.endsWith(".md")), "name stays the whole file name");
    }
  });

  test("renders the practice variant and hides exam, answers and teacher blocks, whatever the stored views; the solution shows exam and answers", async () => {
    const markdown = handoutA.split("\n").slice(1).join("\n");
    const participant = async (preferences) => {
      const req = studentReq("anna");
      if (preferences) {
        (await getPermissionContext(req)).applyWrittenAttribute("config", JSON.stringify(preferences));
        assert.match(await preParse(markdown, req), /ANSWER-TEXT/, "without the override the stored answer view shows the answers");
      }
      req[handoutViews] = { variantPrivate: false, optional: false };
      return preParse(markdown, req, { embedDefaults: true });
    };
    for (const preferences of [null, { ve: 1, va: 1 }]) {
      const shown = await participant(preferences);
      assert.match(shown, /PRACTICE-VARIANT/, JSON.stringify(preferences));
      assert.doesNotMatch(shown, /EXAM-VARIANT|ANSWER-TEXT|TEACHER-HINT/, JSON.stringify(preferences));
    }

    // The preview: a teacher with both views on is shown what the participant is.
    const preview = teacherReq();
    (await getPermissionContext(preview)).applyWrittenAttribute("config", JSON.stringify({ ve: 1, va: 1, vt: 1 }));
    preview[handoutViews] = { variantPrivate: false, optional: false };
    assert.equal(await preParse(markdown, preview, { embedDefaults: true }), await participant(null));

    const deck = teacherReq();
    deck[handoutViews] = { variantPrivate: true, optional: true };
    const solution = await preParse(markdown, deck, { embedDefaults: true });
    assert.match(solution, /EXAM-VARIANT/);
    assert.match(solution, /ANSWER-TEXT/);
    assert.doesNotMatch(solution, /PRACTICE-VARIANT|TEACHER-HINT/, "rendered as a student, the teacher's own blocks hidden");
  });

  test("an override without an exam field hides the exam variant", async () => {
    const markdown = handoutA.split("\n").slice(1).join("\n");
    const req = teacherReq();
    (await getPermissionContext(req)).applyWrittenAttribute("config", JSON.stringify({ ve: 1, vt: 1 }));
    assert.match(await preParse(markdown, req), /EXAM-VARIANT/, "without the override this teacher sees the exam variant");
    req[handoutViews] = { optional: true };
    const shown = await preParse(markdown, req, { embedDefaults: true });
    assert.match(shown, /PRACTICE-VARIANT/);
    assert.doesNotMatch(shown, /EXAM-VARIANT/);
  });

  test("offers a solution for #variant-private or #optional blocks, and none for neither", () => {
    assert.equal(hasSolution("POS/LT1-A.md"), true, "both");
    assert.equal(hasSolution("POS/ExamOnly.md"), true, "only #variant-private blocks");
    assert.equal(hasSolution("POS/AnswerOnly.md"), true, "only #optional blocks");
    assert.equal(hasSolution("POS/LT1-B.md"), false, "neither");
    assert.equal(hasSolution("POS/MentionOnly.md"), false, "named only in running text and in code");
    assert.equal(hasSolution("POS/NestedOnly.md"), true, "its only #variant-private block is nested in another block");
    assert.equal(hasSolution("POS/Missing.md"), false, "does not resolve");
  });

  test("a solution page shows nothing of a block under a retired name, and offers no button for it", async () => {
    // rename-view-markers-by-mechanism D1: `#exam` is an unknown marker now, so
    // it fails closed even where the module fixes every view to shown.
    assert.equal(hasSolution("POS/Retired.md"), false, "a retired name is no solution");
    const markdown = "Task.\n@@@ #exam\nRETIRED-SOLUTION\n@@@\n@@@ #answer\nRETIRED-ANSWER\n@@@\n";
    const deck = teacherReq();
    (await getPermissionContext(deck)).applyWrittenAttribute("config", JSON.stringify({ ve: 1, va: 1, vt: 1 }));
    deck[handoutViews] = { variantPrivate: true, optional: true };
    const solution = await preParse(markdown, deck, { embedDefaults: true });
    assert.match(solution, /Task\./);
    assert.doesNotMatch(solution, /RETIRED-SOLUTION|RETIRED-ANSWER/);
  });

  test("its views are not reachable by query, header or preference, and do not leak to another page", async () => {
    const markdown = handoutA.split("\n").slice(1).join("\n");
    const forged = studentReq("anna");
    forged.query = { handoutViews: "1", ve: "1", answer: "1" };
    forged.headers = { "x-handout-views": "1" };
    forged.body = { handoutViews: { variantPrivate: true, optional: true } };
    forged.handoutViews = { variantPrivate: true, optional: true };
    const page = await preParse(markdown, forged);
    assert.match(page, /PRACTICE-VARIANT/);
    assert.doesNotMatch(page, /EXAM-VARIANT|ANSWER-TEXT/);
    // The same session, after a handout check ran on its request, sees the practice variant again.
    const { db, course } = seeded();
    const { sitting } = running(db, course);
    startSitting(db, sitting.id);
    const req = studentReq("anna");
    await handoutAttachmentCheck(db, req, "POS/diagram.png", { username: "anna", teacher: false });
    assert.equal(req[handoutViews], undefined, "the views are gone after the check");
    assert.match(await preParse(markdown, req), /PRACTICE-VARIANT/);
  });
  test("a variable's value is rendered and sanitized with the rest of the file", async () => {
    // The steps of `renderHandout` after the directive: fill, pre-parse, Markdown, sanitizer.
    const req = studentReq("anna");
    req[handoutViews] = { variantPrivate: false, optional: false };
    const markdown = "Abgabe: %%var LINK%%\n\nPIN: %%var PIN%% %%note%%\n\nRaum: %%var ROOM%%\n";
    const filled = fillVariables(markdown, { LINK: "https://example.org", PIN: "<script>alert(1)</script>**4711**" });
    const html = sanitizeHtml(await new Marked({ gfm: true }).parse(await preParse(filled, req, { embedDefaults: true })));
    assert.match(html, /<a href="https:\/\/example\.org">https:\/\/example\.org<\/a>/, "a bare URL becomes a link");
    assert.match(html, /<strong>4711<\/strong>/, "inline Markdown in a value works");
    assert.doesNotMatch(html, /<script|alert/, "a script in a value is sanitized away");
    assert.match(html, /Raum: ‹ROOM›/, "a variable without a value");
    assert.doesNotMatch(html, /note/, "other comments are cut");
  });
});

describe("a handout's attachments", () => {
  test("are served while the handout is, under its views, and stop at once with the window, an absence or a regrouping", async () => {
    const { db, course } = seeded();
    const { sitting } = running(db, course);
    const check = (username, attachment) => handoutAttachmentCheck(db, studentReq(username), attachment, { username, teacher: false });
    assert.equal(await check("anna", "POS/diagram.png"), false, "before the start");
    // Started a minute back, so the end below cannot fall into the millisecond
    // the window opened in (`endSitting` refuses that, by design).
    startSitting(db, sitting.id, inMinutes(-1));
    assert.equal(await check("anna", "POS/diagram.png"), true, "the image it embeds");
    assert.equal(await check("anna", "POS/starter.zip"), true, "the archive it links");
    assert.equal(await check("anna", "POS/exam-only.png"), false, "inside the exam variant");
    assert.equal(await check("anna", "POS/answer-only.png"), false, "inside the answers");
    assert.equal(await check("anna", "POS/hint.png"), false, "inside a teacher block");
    assert.equal(await check("anna", "POS/b.png"), false, "only the other group's handout references it");
    assert.equal(await check("zoe", "POS/diagram.png"), false, "not a participant");

    setAttendance(db, sitting.id, "anna", { group: "B" });
    assert.equal(await check("anna", "POS/diagram.png"), false, "moved to the other group");
    assert.equal(await check("anna", "POS/b.png"), true);
    setAttendance(db, sitting.id, "anna", { group: "A", present: false });
    assert.equal(await check("anna", "POS/diagram.png"), false, "marked absent");
    setAttendance(db, sitting.id, "anna", { present: true });
    assert.equal(await check("anna", "POS/diagram.png"), true);
    endSitting(db, sitting.id);
    assert.equal(await check("anna", "POS/diagram.png"), false, "right after the window closed");
  });

  test("a teacher's decks are served the exam variant's and the answers' attachments, never the teacher blocks'", async () => {
    const { db, course } = seeded();
    running(db, course);
    const check = (attachment) => handoutAttachmentCheck(db, teacherReq(), attachment, { username: "tea", teacher: true });
    assert.equal(await check("POS/answer-only.png"), true);
    assert.equal(await check("POS/exam-only.png"), true);
    assert.equal(await check("POS/hint.png"), false, "rendered as a student");
  });
});

describe("a handout's variables", () => {
  /** An offline test with the variable handouts, and a sitting planned for `opensAt`. */
  function withVariables(db, course, options = {}) {
    const test = createOfflineTest(db, course.id, { name: "Quarkus", durationMinutes: 50, gradebookKind: "test", handoutA: "POS/Var-A.md", handoutB: "POS/Var-B.md", ...options });
    return test;
  }
  const names = (test) => test.variables.map((variable) => variable.name);
  const stored = (db) => db.prepare("SELECT test_id, name, value FROM test_variable ORDER BY test_id, name").all().map((row) => ({ ...row }));

  test("are the union of A and B in the order they first appear, with CLASS and DATE filled by the module", () => {
    const { db, course } = seeded();
    const test = withVariables(db, course);
    assert.deepEqual(names(test), ["CLASS", "DATE", "SUBMISSION_LINK", "FRANKLYN_PIN", "SUBMISSION_LINK_B"]);
    assert.deepEqual(test.variables[0], { name: "CLASS", value: "4BHIF", auto: true, missing: false });
    assert.deepEqual(test.variables[1], { name: "DATE", value: null, auto: true, missing: false }, "without a sitting no date, and never missing");
    assert.deepEqual(test.variables[3], { name: "FRANKLYN_PIN", value: null, auto: false, missing: true });
    const set = setTestVariables(db, test.id, { FRANKLYN_PIN: " 4711 " });
    assert.deepEqual(set.variables[3], { name: "FRANKLYN_PIN", value: "4711", auto: false, missing: false });
    assert.deepEqual(variablesFor(db, test.id), { CLASS: "4BHIF", FRANKLYN_PIN: "4711" });
    assert.deepEqual(names(withVariables(db, course, { handoutB: null })), ["CLASS", "DATE", "SUBMISSION_LINK", "FRANKLYN_PIN"]);
    assert.deepEqual(names(withVariables(db, course, { handoutA: "POS/Var-Auto.md", handoutB: null })), ["CLASS", "DATE"], "a lower-case name and other comments are none");
    assert.deepEqual(createOfflineTest(db, course.id, { name: "Plain", durationMinutes: 50, gradebookKind: "test", handoutA: "POS/LT1-A.md" }).variables, []);
  });

  test("DATE is the participant's sitting, started or planned; the preview's is the first started sitting", () => {
    const { db, course } = seeded();
    const test = withVariables(db, course);
    const first = createSitting(db, test.id, { opensAt: "2027-01-20T08:00:00.000Z" });
    assert.equal(variablesFor(db, test.id, first.id).DATE, "20.01.2027", "the planned day");
    assert.equal(variablesFor(db, test.id).DATE, "20.01.2027", "the preview before any start");
    setTestVariables(db, test.id, { SUBMISSION_LINK: "a", FRANKLYN_PIN: "b", SUBMISSION_LINK_B: "c" });
    startSitting(db, first.id, "2026-11-14T08:00:00.000Z");
    assert.equal(variablesFor(db, test.id, first.id).DATE, "14.11.2026", "the started day");
    const makeup = createSitting(db, test.id, { opensAt: "2027-01-27T08:00:00.000Z" });
    assert.equal(variablesFor(db, test.id, makeup.id).DATE, "27.01.2027");
    startSitting(db, makeup.id, "2026-11-21T08:00:00.000Z");
    assert.equal(variablesFor(db, test.id, makeup.id).DATE, "21.11.2026", "the make-up's own day");
    assert.equal(variablesFor(db, test.id).DATE, "14.11.2026", "the preview and the deck: the first started sitting");
    assert.equal(getTest(db, test.id).variables[1].value, "14.11.2026");
    assert.equal(getSitting(db, makeup.id).variables[1].value, "21.11.2026");
  });

  test("a value whose variable leaves both files is kept, not shown, and comes back with it", () => {
    const { db, course } = seeded();
    const test = withVariables(db, course, { handoutB: null });
    setTestVariables(db, test.id, { FRANKLYN_PIN: "4711" });
    try {
      write("POS/Var-A.md", varA.replace("PIN: %%var FRANKLYN_PIN%%\n", "%%var ROOM%%\n"));
      const changed = getTest(db, test.id);
      assert.deepEqual(names(changed), ["CLASS", "DATE", "SUBMISSION_LINK", "ROOM"], "an added variable appears, a removed one goes");
      assert.equal(changed.variables[3].missing, true);
      assert.deepEqual(variablesFor(db, test.id), { CLASS: "4BHIF" });
      assert.deepEqual(stored(db), [{ test_id: test.id, name: "FRANKLYN_PIN", value: "4711" }]);
    } finally {
      write("POS/Var-A.md", varA);
    }
    assert.equal(getTest(db, test.id).variables.find((variable) => variable.name === "FRANKLYN_PIN").value, "4711");
  });

  test("an empty value deletes it; every refusal leaves the stored values as they were", () => {
    const { db, course } = seeded();
    const test = withVariables(db, course);
    setTestVariables(db, test.id, { FRANKLYN_PIN: "4711", SUBMISSION_LINK: "https://classroom.github.com/a/abc123" });
    const before = stored(db);
    for (const [values, key] of [
      [{ CLASS: "5AHIF" }, "exam.errors.tests.variableAuto"],
      [{ FRANKLYN_PIN: "1", DATE: "1.1.2027" }, "exam.errors.tests.variableAuto"],
      [{ FRANKLYN_PIN: "1", pin: "x" }, "exam.errors.tests.variableName"],
      [{ "PIN-2": "x" }, "exam.errors.tests.variableName"],
      [{ FRANKLYN_PIN: "47\n11" }, "exam.errors.tests.variableValue"],
      [{ FRANKLYN_PIN: "47\r11" }, "exam.errors.tests.variableValue"],
      [{ FRANKLYN_PIN: "a %%note%%" }, "exam.errors.tests.variableValue"],
      [{ FRANKLYN_PIN: "@@@ teacher" }, "exam.errors.tests.variableValue"],
      [{ FRANKLYN_PIN: "x".repeat(501) }, "exam.errors.tests.variableValue"],
      [{ FRANKLYN_PIN: 4711 }, "exam.errors.tests.variableValue"],
      [["FRANKLYN_PIN"], "exam.errors.tests.variableValue"],
      [undefined, "exam.errors.tests.variableValue"],
    ]) {
      assert.equal(keyOf(() => setTestVariables(db, test.id, values)), key, JSON.stringify(values));
      assert.deepEqual(stored(db), before, JSON.stringify(values));
    }
    setTestVariables(db, test.id, { FRANKLYN_PIN: "x".repeat(500) });
    setTestVariables(db, test.id, { FRANKLYN_PIN: "", SUBMISSION_LINK: null });
    assert.deepEqual(stored(db), [], "an empty value is no value");
    const online = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'Online', 'x', 'x')").run(course.id).lastInsertRowid);
    assert.equal(keyOf(() => setTestVariables(db, online, { PIN: "1" })), "exam.errors.tests.onlineNoVariables");
  });

  test("starting is refused while a variable has no value, and names them; CLASS and DATE need nothing", () => {
    const { db, course } = seeded();
    const test = withVariables(db, course);
    const sitting = createSitting(db, test.id, { opensAt: inMinutes(30) });
    assert.throws(
      () => startSitting(db, sitting.id),
      (error) => error.key === "exam.errors.tests.handoutVariablesMissing" && error.params.names === "SUBMISSION_LINK, FRANKLYN_PIN, SUBMISSION_LINK_B"
    );
    assert.deepEqual(getSitting(db, sitting.id).variables.filter((variable) => variable.missing).map((variable) => variable.name), ["SUBMISSION_LINK", "FRANKLYN_PIN", "SUBMISSION_LINK_B"]);
    setTestVariables(db, test.id, { SUBMISSION_LINK: "a", FRANKLYN_PIN: "4711" });
    assert.throws(() => startSitting(db, sitting.id), (error) => error.params?.names === "SUBMISSION_LINK_B");
    assert.equal(getSitting(db, sitting.id).startedAt ?? null, null, "not started");
    setTestVariables(db, test.id, { SUBMISSION_LINK_B: "b" });
    assert.ok(startSitting(db, sitting.id).startedAt);
    // Correcting a value during the window.
    setTestVariables(db, test.id, { FRANKLYN_PIN: "4712" });
    assert.equal(variablesFor(db, test.id, sitting.id).FRANKLYN_PIN, "4712");

    const auto = withVariables(db, course, { handoutA: "POS/Var-Auto.md", handoutB: null });
    const autoSitting = createSitting(db, auto.id, { opensAt: inMinutes(30) });
    assert.ok(startSitting(db, autoSitting.id).startedAt, "only CLASS and DATE");
  });

  test("each handout lists its own names, and the union keeps A before B with each name once", () => {
    assert.deepEqual(variableNamesOf("POS/Var-A.md"), ["CLASS", "DATE", "SUBMISSION_LINK", "FRANKLYN_PIN"]);
    assert.deepEqual(variableNamesOf("POS/Var-B.md"), ["FRANKLYN_PIN", "SUBMISSION_LINK_B"], "a mark in inline code is none");
    assert.deepEqual(variableNamesOf("POS/Missing.md"), [], "a path that does not resolve has none");
    assert.deepEqual(variableNamesOf(null), []);
    const row = { handout_a: "POS/Var-A.md", handout_b: "POS/Var-B.md" };
    assert.deepEqual(handoutVariableNames(row), ["CLASS", "DATE", "SUBMISSION_LINK", "FRANKLYN_PIN", "SUBMISSION_LINK_B"]);
    assert.deepEqual(handoutVariableNames({ handout_a: "POS/Var-B.md", handout_b: "POS/Var-A.md" }), ["FRANKLYN_PIN", "SUBMISSION_LINK_B", "CLASS", "DATE", "SUBMISSION_LINK"]);
    assert.deepEqual(
      handoutsOf(row).map(({ group, variables }) => ({ group, variables })),
      [
        { group: "A", variables: ["CLASS", "DATE", "SUBMISSION_LINK", "FRANKLYN_PIN"] },
        { group: "B", variables: ["FRANKLYN_PIN", "SUBMISSION_LINK_B"] },
      ]
    );
  });

  test("a print is kept back by its own handout's names without a value, DATE without a sitting among them, never CLASS", () => {
    const { db, course } = seeded();
    const test = withVariables(db, course);
    const row = () => db.prepare("SELECT * FROM test WHERE id = ?").get(test.id);
    assert.deepEqual(printBlockers(db, row(), "A"), ["DATE", "SUBMISSION_LINK", "FRANKLYN_PIN"], "no sitting: DATE has no value");
    assert.deepEqual(printBlockers(db, row(), "B"), ["FRANKLYN_PIN", "SUBMISSION_LINK_B"], "B holds no DATE");
    const planned = createSitting(db, test.id, { opensAt: "2027-01-20T08:00:00.000Z" });
    assert.deepEqual(printBlockers(db, row(), "A"), ["SUBMISSION_LINK", "FRANKLYN_PIN"], "a planned sitting dates the print");
    assert.deepEqual(printBlockers(db, row(), "A", db.prepare("SELECT * FROM sitting WHERE id = ?").get(planned.id)), ["SUBMISSION_LINK", "FRANKLYN_PIN"]);
    setTestVariables(db, test.id, { SUBMISSION_LINK: "a", FRANKLYN_PIN: "4711" });
    assert.deepEqual(printBlockers(db, row(), "A"), [], "a missing value of B does not keep A back");
    assert.deepEqual(printBlockers(db, row(), "B"), ["SUBMISSION_LINK_B"]);
    const auto = withVariables(db, course, { handoutA: "POS/Var-Auto.md", handoutB: null });
    const autoRow = db.prepare("SELECT * FROM test WHERE id = ?").get(auto.id);
    assert.deepEqual(printBlockers(db, autoRow, "A"), ["DATE"], "CLASS never blocks");
    createSitting(db, auto.id, { opensAt: inMinutes(30) });
    assert.deepEqual(printBlockers(db, autoRow, "A"), []);
    assert.deepEqual(printBlockers(db, autoRow, "B"), [], "a group without a handout has no names");
  });

  test("the route is a teacher's, and the handout routes render with the saved values", async () => {
    const dbPath = temporaryPath();
    const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
    process.env.EXAM_DB_PATH = dbPath;
    delete process.env.SCHOOL_PERIODS;
    const renders = [];
    const renderHandout = async (corpusPath, req, options) => {
      renders.push({ corpusPath, ...options });
      return `<p>${corpusPath}</p>`;
    };
    const started = await init({ startPage: () => "/index.html", renderHandout });
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const { course } = (() => {
      const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
      const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }, { username: "cara" }] });
      enterTeacher(db, klass.id);
      return { course: createCourse(db, klass.id, { subject: "POS", language: "de" }) };
    })();
    const test = withVariables(db, course, { handoutB: null });
    const sitting = createSitting(db, test.id, { opensAt: inMinutes(30) });
    global.fetch = async () => ({ ok: true, json: async () => ({ attributes: { config: [JSON.stringify({ vt: 1 })] } }) });
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      const username = req.get("X-As");
      req.user = {
        name: username,
        preferred_username: username,
        accessToken: "access-token",
        accessTokenDecoded: { preferred_username: username },
        keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
        rolesCalculated: JSON.stringify({ [req.get("X-Role")]: true }),
      };
      next();
    });
    app.use("/exam", started.router);
    const server = app.listen(0);
    try {
      const base = `http://127.0.0.1:${server.address().port}/exam`;
      const put = (as, role, values) =>
        saved.fetch(`${base}/api/tests/${test.id}/variables`, {
          method: "PUT",
          headers: { "X-As": as, "X-Role": role, "Content-Type": "application/json" },
          body: JSON.stringify({ values }),
        });
      assert.equal((await put("anna", "student", { FRANKLYN_PIN: "1" })).status, 403, "a student");
      assert.deepEqual(getTest(db, test.id).variables.find((variable) => variable.name === "FRANKLYN_PIN").value, null);
      assert.equal((await put("tdent", "teacher", { CLASS: "x" })).status, 400, "a refused value");
      const answer = await put("tdent", "teacher", { FRANKLYN_PIN: "4711", SUBMISSION_LINK: "https://example.org" });
      assert.equal(answer.status, 200);
      assert.equal((await answer.json()).variables.find((variable) => variable.name === "FRANKLYN_PIN").value, "4711", "it answers with the test");

      const ask = (url, as, role) => saved.fetch(`${base}${url}`, { headers: { "X-As": as, "X-Role": role } });
      assert.equal((await ask(`/tests/${test.id}/handouts/A/preview`, "tdent", "teacher")).status, 200);
      assert.deepEqual(renders.pop().vars, { CLASS: "4BHIF", DATE: viennaDate(sitting.opensAt).split("-").reverse().join("."), SUBMISSION_LINK: "https://example.org", FRANKLYN_PIN: "4711" });
      assert.equal((await ask(`/tests/${test.id}/handouts/A/solution`, "tdent", "teacher")).status, 200);
      assert.equal(renders.pop().vars.FRANKLYN_PIN, "4711", "the deck");
      startSitting(db, sitting.id);
      assert.equal((await put("tdent", "teacher", { FRANKLYN_PIN: "4712" })).status, 200, "during the window");
      assert.equal((await ask(`/my/sittings/${sitting.id}/handout`, "anna", "student")).status, 200);
      const participant = renders.pop();
      assert.equal(participant.vars.FRANKLYN_PIN, "4712", "the participant's handout");
      assert.equal(participant.vars.DATE, viennaDate(getSitting(db, sitting.id).startedAt).split("-").reverse().join("."));
    } finally {
      await new Promise((resolve) => server.close(resolve));
      global.fetch = saved.fetch;
      if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
      else process.env.EXAM_DB_PATH = saved.path;
      if (saved.periods !== undefined) process.env.SCHOOL_PERIODS = saved.periods;
    }
  });
  test("the print view takes its title from the corpus file, or from the title a module page names", async () => {
    const saved = global.fetch;
    global.fetch = async () => ({ ok: true, json: async () => ({ attributes: { config: [JSON.stringify({ vt: 1 })] } }) });
    try {
      const corpusPage = await wrapAsDocument("<p>x</p>", { ...teacherReq(), file: { name: "LT1-A.md" } });
      assert.match(corpusPage, /<title>LT1-A\.md<\/title>/, "?document on a corpus page");
      const modulePage = await wrapAsDocument("<p>x</p>", teacherReq(), { title: "Quiz <A> & B" });
      assert.match(modulePage, /<title>Quiz &lt;A&gt; &amp; B<\/title>/, "no req.file, the title escaped");
    } finally {
      global.fetch = saved;
    }
  });

  test("a print is a teacher's, refused naming what has no value, and dated by its page's sitting", async () => {
    const dbPath = temporaryPath();
    const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
    process.env.EXAM_DB_PATH = dbPath;
    delete process.env.SCHOOL_PERIODS;
    const renders = [];
    const renderHandout = async (corpusPath, req, options) => {
      renders.push({ corpusPath, ...options });
      return `<p>FILE-CONTENT ${corpusPath} ${options.vars.DATE ?? ""}</p>`;
    };
    const started = await init({ startPage: () => "/index.html", renderHandout });
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }, { username: "cara" }] });
    enterTeacher(db, klass.id);
    const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
    const test = withVariables(db, course);
    const plain = withVariables(db, course, { name: "Plain", handoutA: "POS/Open.md", handoutB: null });
    let view = { vt: 1 };
    global.fetch = async () => ({ ok: true, json: async () => ({ attributes: { config: [JSON.stringify(view)] } }) });
    const app = express();
    app.use((req, res, next) => {
      const username = req.get("X-As");
      req.user = {
        name: username,
        preferred_username: username,
        accessToken: "access-token",
        accessTokenDecoded: { preferred_username: username },
        keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
        rolesCalculated: JSON.stringify({ [req.get("X-Role")]: true }),
      };
      next();
    });
    app.use("/exam", started.router);
    app.use((req, res) => res.status(404).send("UNMATCHED"));
    const server = app.listen(0);
    try {
      const base = `http://127.0.0.1:${server.address().port}/exam`;
      const ask = async (url, as = "tdent", role = "teacher") => {
        const answer = await saved.fetch(`${base}${url}`, { headers: { "X-As": as, "X-Role": role } });
        return { status: answer.status, text: await answer.text() };
      };
      const print = `/tests/${test.id}/handouts/A/print`;

      const noSitting = await ask(print);
      assert.equal(noSitting.status, 409, "no sitting: DATE has no value");
      assert.match(JSON.parse(noSitting.text).error, /DATE, SUBMISSION_LINK, FRANKLYN_PIN/);
      const first = createSitting(db, test.id, { opensAt: "2027-01-20T08:00:00.000Z" });
      assert.match(JSON.parse((await ask(print)).text).error, /SUBMISSION_LINK, FRANKLYN_PIN/, "a planned sitting dates it");
      setTestVariables(db, test.id, { SUBMISSION_LINK: "a", FRANKLYN_PIN: "4711" });
      assert.equal((await ask(`/tests/${test.id}/handouts/B/print`)).status, 409, "B still misses SUBMISSION_LINK_B");
      assert.equal(renders.length, 0, "a refused print renders nothing");

      const page = await ask(print);
      assert.equal(page.status, 200, "before the start");
      assert.match(page.text, /<div class="sl-exam-handout"><p>FILE-CONTENT POS\/Var-A.md 20.01.2027<\/p><\/div>/);
      assert.match(page.text, /<title>Quarkus – handout A<\/title>/);
      assert.doesNotMatch(page.text, /id="topbar"|id="sidebar"/, "no top bar and no navigation");
      assert.deepEqual(renders.pop(), { corpusPath: "POS/Var-A.md", variantPrivate: false, optional: false, vars: { CLASS: "4BHIF", DATE: "20.01.2027", SUBMISSION_LINK: "a", FRANKLYN_PIN: "4711" } });
      // Var-A holds no solution block, so its solution's print is not found, like the missing button.
      assert.equal((await ask(`/tests/${test.id}/handouts/A/solution/print`)).text, "UNMATCHED");

      setTestVariables(db, test.id, { SUBMISSION_LINK_B: "b" });
      startSitting(db, first.id, "2026-11-14T08:00:00.000Z");
      const makeup = createSitting(db, test.id, { opensAt: "2027-01-27T08:00:00.000Z" });
      assert.equal((await ask(print)).status, 200);
      assert.equal(renders.pop().vars.DATE, "14.11.2026", "the test's page: the first started sitting");
      assert.equal((await ask(`/sittings/${makeup.id}/handouts/A/print`)).status, 200);
      assert.equal(renders.pop().vars.DATE, "27.01.2027", "a make-up's page: its own date");
      assert.equal((await ask(`/sittings/${first.id}/handouts/A/print`)).status, 200);
      assert.equal(renders.pop().vars.DATE, "14.11.2026");

      const lt = withVariables(db, course, { name: "LT", handoutA: "POS/LT1-A.md", handoutB: "POS/LT1-B.md" });
      const ltSitting = createSitting(db, lt.id, { opensAt: inMinutes(30) });
      const solution = await ask(`/sittings/${ltSitting.id}/handouts/A/solution/print`);
      assert.equal(solution.status, 200);
      assert.match(solution.text, /<div class="sl-exam-handout sl-exam-handout-solution-page">/);
      assert.match(solution.text, /<title>LT – solution A<\/title>/);
      assert.deepEqual(renders.pop(), { corpusPath: "POS/LT1-A.md", variantPrivate: true, optional: true, vars: {} }, "a file without variables gets none");
      assert.equal((await ask(`/tests/${lt.id}/handouts/B/solution/print`)).text, "UNMATCHED", "B has no solution");
      assert.equal((await ask(`/tests/${plain.id}/handouts/A/print`)).status, 200, "a handout without variables prints at once");
      renders.pop();

      for (const url of [print, `/tests/${lt.id}/handouts/A/solution/print`, `/sittings/${makeup.id}/handouts/A/print`, `/sittings/${ltSitting.id}/handouts/A/solution/print`]) {
        const student = await ask(url, "anna", "student");
        assert.equal(student.text, "UNMATCHED", `a student: ${url}`);
        view = { vt: 0 };
        const downgraded = await ask(url);
        view = { vt: 1 };
        assert.equal(downgraded.text, "UNMATCHED", `a teacher in student view: ${url}`);
      }
      for (const url of [
        `/sittings/9999/handouts/A/print`,
        `/sittings/x/handouts/A/print`,
        `/tests/${test.id}/handouts/C/print`,
        `/tests/9999/handouts/A/print`,
      ]) {
        assert.equal((await ask(url)).text, "UNMATCHED", url);
      }
      const online = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'Online', 'x', 'x')").run(course.id).lastInsertRowid);
      assert.equal((await ask(`/tests/${online}/handouts/A/print`)).text, "UNMATCHED", "an online test");
      assert.equal(renders.length, 0, "no refusal rendered the file");
    } finally {
      await new Promise((resolve) => server.close(resolve));
      global.fetch = saved.fetch;
      if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
      else process.env.EXAM_DB_PATH = saved.path;
      if (saved.periods !== undefined) process.env.SCHOOL_PERIODS = saved.periods;
    }
  });
});
