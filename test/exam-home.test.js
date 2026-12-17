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
import { enterTeacher } from "./exam-fixtures.js";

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
