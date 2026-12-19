/**
 * Undo of the removals a teacher can take back (`exam-ui-conventions`,
 * `exam/undo.js`), without a browser: a student off the roster, a teacher off
 * a class, a question out of a test nobody has begun, a bench off the class's
 * plan. Each is restored exactly, and refused - changing nothing - once the
 * data has moved on. The store hands a removal out once, to its own user,
 * within a minute; the route offers it in the header `Exam-Undo`.
 *
 * Every database lives in a temporary directory removed after the check.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";
import express from "express";

import { addToRoster, closeYear, createClass, createCourse, createYear, deleteCourse, rosterOf, setCourseLesson, setCurrentYear } from "../exam/classes.js";
import { openDatabase } from "../exam/db.js";
import { createQuestion } from "../exam/pool-edit.js";
import { addBench, createSeatingPlan, deleteSeatingPlan, moveBench, placeInSitting, placeStudent, seatingPlan, sittingArrangement } from "../exam/seating.js";
import { createOfflineTest, createSitting, createTest, getTest, setQuestionSettings, updateTest } from "../exam/tests.js";
import { startAttempt, submitAttempt } from "../exam/attempts.js";
import { createUndoStore, withLessonChange, withoutBench, withoutQuestion, withoutStudent, withoutTeacher } from "../exam/undo.js";
import { init } from "../exam/index.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";

const temporaryDirs = [];
const openDatabases = [];

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

/** 4ahif with anna, ben and cleo, the course POS, and five choice questions and one free-text one in the pool. */
function seeded() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-undo-"));
  temporaryDirs.push(dir);
  const dbPath = path.join(dir, "exam.sqlite");
  const { db } = openDatabase(dbPath);
  openDatabases.push(db);
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
  const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }, { username: "ben" }, { username: "cleo" }] });
  enterTeacher(db, klass.id);
  const course = createCourse(db, klass.id, { subject: "POS", language: "de" });
  const categoryId = Number(db.prepare("INSERT INTO question_category (name_de, name_en, position) VALUES ('Kat', 'Cat', 0)").run().lastInsertRowid);
  const question = (n, type = "multichoice") =>
    createQuestion(db, {
      categoryId,
      type,
      nameDe: `F${n}`,
      nameEn: `Q${n}`,
      textDe: `<p>Frage ${n}</p>`,
      textEn: `<p>Question ${n}</p>`,
      ...(type === "freetext" ? { solutionDe: "<p>L</p>", solutionEn: "<p>S</p>" } : {}),
      answers: type === "freetext" ? [] : [{ textDe: "<p>a</p>", textEn: "<p>a</p>", correct: true }, { textDe: "<p>b</p>", textEn: "<p>b</p>", correct: false }],
    }).question.id;
  const ids = [1, 2, 3, 4, 5].map((n) => question(n));
  return { db, dbPath, year, klass, course, ids, freetext: question(6, "freetext") };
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
/** Every row of `tables`, to compare before and after. */
const rowsOf = (db, ...tables) => Object.fromEntries(tables.map((table) => [table, db.prepare(`SELECT * FROM ${table} ORDER BY 1, 2`).all()]));
const closeTheYear = (db, year) => {
  setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" }).id);
  closeYear(db, year.id, "2027-08-01");
};

describe("the undo store", () => {
  test("hands a removal out once, to the user who did it, for a minute", () => {
    let time = 0;
    const store = createUndoStore({ clock: () => time });
    const entry = { restore() {}, kind: "class", id: 1 };
    const token = store.offer("tdent", entry);
    assert.match(token, /^[\w-]{32}$/);
    assert.equal(keyOf(() => store.take(token, "amaier")), "exam.errors.undo.gone", "somebody else");
    assert.equal(store.take(token, "tdent").restore, entry.restore, "still there for its user");
    assert.equal(keyOf(() => store.take(token, "tdent")), "exam.errors.undo.gone", "used");
    const late = store.offer("tdent", entry);
    time = 60000;
    assert.equal(keyOf(() => store.take(late, "tdent")), "exam.errors.undo.gone", "expired");
  });
});

describe("undoing a removed student", () => {
  /** Anna wrote the test; a make-up ahead has her as a retake and Ben and Cleo as everybody who has not written. */
  function withMakeup() {
    const s = seeded();
    const test1 = createTest(s.db, s.course.id, { name: "T", questionIds: s.ids });
    const first = createSitting(s.db, test1.id, { opensAt: inMinutes(-1), closesAt: inMinutes(10), durationMinutes: 5 });
    startAttempt(s.db, "anna", test1.id);
    submitAttempt(s.db, s.db.prepare("SELECT * FROM attempt").get());
    s.db.prepare("UPDATE sitting SET closes_at = ? WHERE id = ?").run(inMinutes(-0.5), first.id);
    const makeup = createSitting(s.db, test1.id, { opensAt: inMinutes(60), closesAt: inMinutes(70), durationMinutes: 5, makeup: true, retakes: ["anna"] });
    return { ...s, makeup };
  }

  test("brings back the joining date and the make-up ahead, the retake included", () => {
    const { db, klass, makeup } = withMakeup();
    const before = rowsOf(db, "roster_entry", "sitting_participant");
    assert.equal(before.sitting_participant.find((row) => row.sitting_id === makeup.id && row.username === "anna")?.retake, 1, "a retake to begin with");
    const { answer, restore } = withoutStudent(db, klass.id, "Anna");
    assert.ok(answer.find((entry) => entry.username === "anna").leftAt);
    assert.notDeepEqual(rowsOf(db, "sitting_participant").sitting_participant, before.sitting_participant);
    restore();
    assert.deepEqual(rowsOf(db, "roster_entry", "sitting_participant"), before);
  });

  test("is refused when they were added or removed again since, and in a closed year", () => {
    const { db, klass, year } = seeded();
    const { restore } = withoutStudent(db, klass.id, "anna");
    addToRoster(db, klass.id, { username: "anna" });
    assert.equal(keyOf(restore), "exam.errors.undo.changed");
    const second = withoutStudent(db, klass.id, "ben");
    closeTheYear(db, year);
    const before = rosterOf(db, klass.id);
    assert.throws(second.restore, /school year closed/);
    assert.deepEqual(rosterOf(db, klass.id), before);
  });
});

test("undoing a removed teacher enters them again", () => {
  const { db, klass } = seeded();
  enterTeacher(db, klass.id, "amaier");
  const before = rowsOf(db, "class_teacher");
  const { answer, restore } = withoutTeacher(db, klass.id, "AMaier", null);
  assert.deepEqual(answer.map((teacher) => teacher.username), ["tdent"]);
  restore();
  assert.deepEqual(rowsOf(db, "class_teacher"), before);
});

describe("undoing a removed teacher", () => {
  const periods = [{ n: 1, start: "08:00", end: "08:50" }, { n: 2, start: "08:55", end: "09:45" }];
  const lessonsOf = (db) =>
    db
      .prepare(
        `SELECT l.course_id, l.weekday, l.period, l.label, GROUP_CONCAT(t.username) AS teachers FROM course_lesson l
         LEFT JOIN course_lesson_teacher t ON t.course_id = l.course_id AND t.weekday = l.weekday AND t.period = l.period
         GROUP BY l.course_id, l.weekday, l.period ORDER BY l.course_id, l.weekday, l.period`
      )
      .all()
      .map((row) => ({ ...row }));

  test("brings them back in the lessons they shared and the lessons that went, but for a course deleted since", () => {
    const { db, klass, course } = seeded();
    enterTeacher(db, klass.id, "mhuber");
    const gone = createCourse(db, klass.id, { subject: "DBI" });
    for (const id of [course.id, gone.id]) enterLessons(db, id, "mhuber", [{ weekday: 2, period: 1, label: "POSE" }], periods);
    enterLessons(db, course.id, "tdent", [{ weekday: 1, period: 2 }], periods);
    enterLessons(db, course.id, "mhuber", [{ weekday: 2, period: 1, label: "POSE" }, { weekday: 1, period: 2 }], periods);
    const before = lessonsOf(db).filter((row) => row.course_id === course.id);
    assert.deepEqual(before.map((row) => `${row.weekday}/${row.period} ${row.teachers}`), ["1/2 mhuber,tdent", "2/1 mhuber"]);
    const { restore } = withoutTeacher(db, klass.id, "mhuber", null);
    assert.deepEqual(lessonsOf(db).map((row) => `${row.weekday}/${row.period} ${row.teachers}`), ["1/2 tdent"], "taken off the shared one, the others gone");
    deleteCourse(db, gone.id);
    restore();
    assert.deepEqual(lessonsOf(db), before);
    assert.ok(db.prepare("SELECT 1 FROM class_teacher WHERE username = 'mhuber'").get());
  });

  test("leaves a closed year's lessons as they are", () => {
    const { db, klass, course } = seeded();
    enterTeacher(db, klass.id, "mhuber");
    enterLessons(db, course.id, "mhuber", [{ weekday: 2, period: 1 }], periods);
    const year = db.prepare("SELECT school_year_id AS id FROM class WHERE id = ?").get(klass.id);
    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" }).id);
    closeYear(db, year.id, "2027-08-01");
    const before = lessonsOf(db);
    const { restore } = withoutTeacher(db, klass.id, "mhuber", null);
    assert.deepEqual(lessonsOf(db), before);
    restore();
    assert.deepEqual(lessonsOf(db), before);
  });
});

describe("undoing a change of one lesson", () => {
  const periods = [{ n: 1, start: "08:00", end: "08:50" }, { n: 2, start: "08:55", end: "09:45" }];
  const cell = (db, courseId) => {
    const lesson = db.prepare("SELECT label FROM course_lesson WHERE course_id = ? AND weekday = 2 AND period = 1").get(courseId);
    const teachers = db.prepare("SELECT username FROM course_lesson_teacher WHERE course_id = ? AND weekday = 2 AND period = 1 ORDER BY username").all(courseId);
    return lesson ? `${lesson.label} ${teachers.map((row) => row.username).join("+")}` : null;
  };

  test("brings back a removed lesson with its name and teachers, takes back a changed teacher set, and removes a new lesson", () => {
    const { db, klass, course } = seeded();
    enterTeacher(db, klass.id, "mhuber");
    const change = (value) => withLessonChange(db, course.id, 2, 1, () => setCourseLesson(db, course.id, 2, 1, value, periods, { caller: "tdent" }));
    const added = change({ label: "POSE", teachers: ["tdent"] });
    assert.equal(cell(db, course.id), "POSE tdent");
    const widened = change({ label: "POSE", teachers: ["tdent", "mhuber"] });
    assert.equal(cell(db, course.id), "POSE mhuber+tdent");
    widened.restore();
    assert.equal(cell(db, course.id), "POSE tdent");
    const removed = change(null);
    assert.equal(cell(db, course.id), null);
    removed.restore();
    assert.equal(cell(db, course.id), "POSE tdent");
    assert.equal(change({ label: "POSE", teachers: ["tdent"] }).restore, null, "nothing changed, nothing to undo");
    added.restore();
    assert.equal(cell(db, course.id), null, "a new lesson is taken back by removing it");
    change({ label: "POSE", teachers: ["tdent"] });
    const again = change(null);
    setCourseLesson(db, course.id, 2, 1, { label: null, teachers: ["mhuber"] }, periods, { caller: "tdent" });
    assert.throws(() => again.restore(), (error) => error.key === "exam.errors.undo.changed");
    assert.equal(cell(db, course.id), "null mhuber");
  });
});

describe("undoing a removed bench", () => {
  /** Anna and Ben on one bench, in the plan and - swapped - in a sitting with its own seats. */
  function withSeats() {
    const s = seeded();
    const plan = createSeatingPlan(s.db, s.klass.id);
    const [bench, other] = plan.benches;
    placeStudent(s.db, s.klass.id, "anna", { benchId: bench.id, side: 0 });
    placeStudent(s.db, s.klass.id, "ben", { benchId: bench.id, side: 1 });
    const test1 = createTest(s.db, s.course.id, { name: "T", questionIds: s.ids });
    const sitting = createSitting(s.db, test1.id, { opensAt: inMinutes(60), closesAt: inMinutes(70), durationMinutes: 5 });
    placeInSitting(s.db, sitting.id, "anna", { benchId: bench.id, side: 1 });
    return { ...s, bench, other, sitting };
  }

  test("puts it back with its id and its students, in the plan and in a sitting's own arrangement", () => {
    const { db, klass, bench, sitting } = withSeats();
    const before = [seatingPlan(db, klass.id), sittingArrangement(db, sitting.id)];
    withoutBench(db, klass.id, bench.id).restore();
    assert.deepEqual([seatingPlan(db, klass.id), sittingArrangement(db, sitting.id)], before);
  });

  test("leaves a student seated elsewhere meanwhile on the new seat", () => {
    const { db, klass, bench, other } = withSeats();
    const { restore } = withoutBench(db, klass.id, bench.id);
    placeStudent(db, klass.id, "anna", { benchId: other.id, side: 0 });
    restore();
    const seats = new Map(seatingPlan(db, klass.id).benches.map((one) => [one.id, one.seats.map((person) => person?.username ?? null)]));
    assert.deepEqual([seats.get(bench.id), seats.get(other.id)], [[null, "ben"], ["anna", null]]);
  });

  test("is refused when another bench stands there, and when the plan was made anew", () => {
    const { db, klass, bench, other } = withSeats();
    const { restore } = withoutBench(db, klass.id, bench.id);
    moveBench(db, klass.id, other.id, { x: bench.x, y: bench.y });
    const before = seatingPlan(db, klass.id);
    assert.equal(keyOf(restore), "exam.errors.undo.placeTaken");
    assert.deepEqual(seatingPlan(db, klass.id), before);
    deleteSeatingPlan(db, klass.id);
    assert.equal(keyOf(restore), "exam.errors.undo.changed");
  });

  test("takes a new id when the old one has been given to another bench", () => {
    const { db, klass } = seeded();
    const last = createSeatingPlan(db, klass.id).benches.reduce((a, b) => (a.id > b.id ? a : b));
    placeStudent(db, klass.id, "anna", { benchId: last.id, side: 0 });
    const { restore } = withoutBench(db, klass.id, last.id);
    addBench(db, klass.id, { x: 0, y: 8 });
    restore();
    const back = seatingPlan(db, klass.id).benches.find((bench) => bench.x === last.x && bench.y === last.y);
    assert.equal(back.seats[0]?.username, "anna");
  });
});

describe("undoing a question taken out of a test", () => {
  const copyTables = ["test_question", "test_answer", "question_usage", "test_image", "image"];

  test("restores it in its place with its weight", () => {
    const { db, course, ids } = seeded();
    const made = createTest(db, course.id, { name: "T", questionIds: ids });
    setQuestionSettings(db, made.id, made.questions[1].id, { weight: 3 });
    const before = rowsOf(db, ...copyTables);
    const { answer, restore } = withoutQuestion(db, made.id, { questionIds: ids.filter((id) => id !== ids[1]) });
    assert.equal(answer.questions.length, 4);
    restore();
    assert.deepEqual(rowsOf(db, ...copyTables), before);
    assert.deepEqual([getTest(db, made.id).questions[1].questionId, getTest(db, made.id).questions[1].weight], [ids[1], 3]);
  });

  test("on paper restores the group, also when group B had become A, with the answer lines", () => {
    const { db, course, ids, freetext } = seeded();
    const made = createOfflineTest(db, course.id, { name: "P", durationMinutes: 20, gradebookKind: "shorttest", questionIds: [freetext] });
    updateTest(db, made.id, { questionIds: [ids[0]], group: "B" });
    setQuestionSettings(db, made.id, made.questions[0].id, { answerLines: 12 });
    const before = rowsOf(db, ...copyTables);
    const { answer, restore } = withoutQuestion(db, made.id, { questionIds: [], group: "A" });
    assert.deepEqual(answer.questions.map((question) => [question.questionId, question.group]), [[ids[0], "A"]], "B is A now");
    restore();
    assert.deepEqual(rowsOf(db, ...copyTables), before);
    withoutQuestion(db, made.id, { questionIds: [], group: "B" });
    const sitting = createSitting(db, made.id, { opensAt: inMinutes(5) });
    const second = withoutQuestion(db, made.id, { questionIds: [], group: "A" });
    startSittingOf(db, sitting.id);
    assert.equal(keyOf(second.restore), "exam.errors.undo.begun");
  });

  /** Starts an offline sitting without its checks for questions. */
  function startSittingOf(db, id) {
    db.prepare("UPDATE sitting SET started_at = opens_at, opens_at = ? WHERE id = ?").run(inMinutes(-1), id);
  }

  test("brings back an image nothing else showed", () => {
    const { db, course, ids } = seeded();
    const made = createTest(db, course.id, { name: "T", questionIds: ids });
    const columns = db.prepare("SELECT name, \"notnull\" AS required, type FROM pragma_table_info('image')").all();
    const values = columns.map(({ name, required, type }) => (name === "id" ? 77 : !required ? null : type === "BLOB" ? Buffer.from("x") : type === "INTEGER" ? 1 : "image/png"));
    db.prepare(`INSERT INTO image (${columns.map((column) => column.name).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...values);
    db.prepare("INSERT INTO test_image (test_id, image_id) VALUES (?, 77)").run(made.id);
    const before = rowsOf(db, "image", "test_image");
    const { restore } = withoutQuestion(db, made.id, { questionIds: ids.slice(1) });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM image").get().n, 0, "swept");
    restore();
    assert.deepEqual(rowsOf(db, "image", "test_image"), before);
  });

  test("is refused once a student began, once the test or the pool question went another way, and offered for one question only", () => {
    const { db, course, ids } = seeded();
    const made = createTest(db, course.id, { name: "T", questionIds: ids });
    const begun = withoutQuestion(db, made.id, { questionIds: ids.slice(1) });
    const sitting = createSitting(db, made.id, { opensAt: inMinutes(-1), closesAt: inMinutes(10), durationMinutes: 5 });
    startAttempt(db, "anna", made.id);
    const before = getTest(db, made.id);
    assert.equal(keyOf(begun.restore), "exam.errors.undo.begun");
    assert.deepEqual(getTest(db, made.id).questions, before.questions);
    assert.ok(sitting.id);

    const other = createTest(db, course.id, { name: "U", questionIds: ids });
    const changed = withoutQuestion(db, other.id, { questionIds: ids.slice(1) });
    setQuestionSettings(db, other.id, changed.answer.questions[0].id, { weight: 2 });
    assert.equal(keyOf(changed.restore), "exam.errors.undo.changed", "a weight set since");

    const third = createTest(db, course.id, { name: "V", questionIds: ids });
    const gone = withoutQuestion(db, third.id, { questionIds: ids.slice(0, 4) });
    db.prepare("DELETE FROM question_usage WHERE question_id = ?").run(ids[4]);
    db.prepare("DELETE FROM question WHERE id = ?").run(ids[4]);
    assert.equal(keyOf(gone.restore), "exam.errors.undo.changed", "its pool question is gone");

    assert.equal(withoutQuestion(db, third.id, { questionIds: ids.slice(0, 2) }).restore, null, "two at once");
    assert.equal(withoutQuestion(db, third.id, { name: "W" }).restore, null, "a new name");
    assert.equal(withoutQuestion(db, third.id, { questionIds: [ids[1], ids[0]] }).restore, null, "a new order");
  });
});

test("the routes offer Undo in a header, with the answer as it was, to the same user and an admin's removal to an admin", async () => {
  const { dbPath, db, klass, course, ids } = seeded();
  enterTeacher(db, klass.id, "amaier");
  const made = createTest(db, course.id, { name: "T", questionIds: ids });
  createSeatingPlan(db, klass.id);
  const saved = { path: process.env.EXAM_DB_PATH, fetch: global.fetch };
  process.env.EXAM_DB_PATH = dbPath;
  const started = await init({ startPage: () => "/index.html", renderHandout: async () => "", directory: () => ({ people: null, state: "unavailable" }) });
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
  const ask = async (method, route, { as = "tdent", role = "teacher", body } = {}) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/exam/api${route}`, {
      method,
      headers: { "X-As": as, "X-Role": role, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    return { status: response.status, token: response.headers.get("Exam-Undo"), body: await response.json() };
  };
  try {
    const removed = await ask("DELETE", `/classes/${klass.id}/roster/anna`);
    assert.ok(Array.isArray(removed.body) && removed.token);
    assert.equal((await ask("POST", `/undo/${removed.token}`, { as: "amaier" })).status, 404);
    assert.deepEqual((await ask("POST", `/undo/${removed.token}`)).body, { undone: true });
    assert.equal((await ask("POST", `/undo/${removed.token}`)).status, 404, "once");

    const teacher = await ask("DELETE", `/classes/${klass.id}/teachers/amaier`, { role: "teacher,admin" });
    assert.ok(teacher.token);
    assert.equal((await ask("POST", `/undo/${teacher.token}`)).status, 404, "no admin any more");

    const bench = await ask("DELETE", `/classes/${klass.id}/seating/benches/${seatingPlan(db, klass.id).benches[0].id}`);
    assert.equal((await ask("POST", `/undo/${bench.token}`)).status, 200);
    const question = await ask("PUT", `/tests/${made.id}`, { body: { questionIds: ids.slice(1) } });
    assert.equal(question.body.questions.length, 4);
    assert.equal((await ask("POST", `/undo/${question.token}`)).status, 200);
    assert.equal(getTest(db, made.id).questions.length, 5);
    assert.equal((await ask("PUT", `/tests/${made.id}`, { body: { name: "Anders" } })).token, null, "nothing to take back");
  } finally {
    server.close();
    global.fetch = saved.fetch;
    if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
    else process.env.EXAM_DB_PATH = saved.path;
  }
});
