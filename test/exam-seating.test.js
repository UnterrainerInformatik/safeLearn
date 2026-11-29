/**
 * The seating plan of a class (`seating-plan`) and what the live view gains
 * with it (live-view-and-seating-plan), through the module's functions and
 * its router, without a browser:
 *
 * - one plan per class, shared by its teachers, not found for a teacher of
 *   another class, read-only in a closed year;
 * - the default layout, benches refused on another bench or off the grid,
 *   swapping, placing on a taken seat from the list, unseating, removing a
 *   bench, a new roster student without a seat, a student who left gone and
 *   their seat free, photo versions only with `student-images`;
 * - the live snapshot's grade after submission, kept from the view for the
 *   class, and the signs current with the latest heartbeat.
 *
 * Every database lives in a temporary directory removed after the check.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";
import express from "express";

import { addToRoster, closeYear, createClass, createCourse, createYear, removeFromRoster, setCurrentYear } from "../exam/classes.js";
import { openDatabase } from "../exam/db.js";
import { createSitting, createTest } from "../exam/tests.js";
import { startAttempt, submitAttempt } from "../exam/attempts.js";
import { liveParticipant, liveSilence, liveSnapshot } from "../exam/live.js";
import { storePhoto } from "../exam/photos.js";
import { createQuestion } from "../exam/pool-edit.js";
import { addBench, createSeatingPlan, deleteSeatingPlan, moveBench, placeStudent, removeBench, seatingPlan, unseatStudent } from "../exam/seating.js";
import { init } from "../exam/index.js";
import { enterTeacher } from "./exam-fixtures.js";

const temporaryDirs = [];
const openDatabases = [];

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-seating-"));
  temporaryDirs.push(dir);
  return path.join(dir, "exam.sqlite");
}

/** A JPEG's header as far as the photo check reads it. */
function jpeg(width = 134, height = 200) {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sof = Buffer.alloc(19);
  sof.writeUInt16BE(0xffc0, 0);
  sof.writeUInt16BE(17, 2);
  sof[4] = 8;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = 3;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

const year2026 = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };

/** 4ahif with anna, ben and cleo, `tdent` and `amaier` entered; 9zzz with foreignkid, `fremd` entered. */
function seeded(dbPath = temporaryPath()) {
  const { db } = openDatabase(dbPath);
  openDatabases.push(db);
  const year = createYear(db, year2026);
  const students = [
    { username: "anna", familyName: "Ahorn", givenName: "Anna" },
    { username: "ben", familyName: "Berg", givenName: "Ben" },
    { username: "cleo", familyName: "Christ", givenName: "Cleo" },
  ];
  const klass = createClass(db, year.id, { name: "4ahif", students });
  enterTeacher(db, klass.id, "tdent");
  enterTeacher(db, klass.id, "amaier");
  const foreign = createClass(db, year.id, { name: "9zzz", students: [{ username: "foreignkid" }] });
  enterTeacher(db, foreign.id, "fremd");
  return { db, dbPath, year, klass, foreign };
}

/** Who sits where: `{ "x,y,side": username }`, and those without a seat. */
function seating(plan) {
  const seats = {};
  for (const bench of plan.benches) bench.seats.forEach((person, side) => person && (seats[`${bench.x},${bench.y},${side}`] = person.username));
  return { seats, unseated: plan.unseated.map((person) => person.username) };
}

/** The bench at `x`, `y` of `plan`. */
const benchAt = (plan, x, y) => plan.benches.find((bench) => bench.x === x && bench.y === y);

describe("the seating plan", () => {
  test("a new plan has 4 rows of 5 benches with a free row between them, and every student without a seat", () => {
    const { db, klass } = seeded();
    assert.equal(seatingPlan(db, klass.id), null, "no plan until one is created");
    const plan = createSeatingPlan(db, klass.id);
    assert.equal(plan.benches.length, 20);
    assert.deepEqual([...new Set(plan.benches.map((bench) => bench.y))], [0, 2, 4, 6], "every other grid row from the front");
    assert.deepEqual([...new Set(plan.benches.map((bench) => bench.x))], [1, 3, 5, 7, 9], "5 benches, centred in 12 cells");
    assert.deepEqual([plan.width, plan.height, plan.className, plan.yearClosed, plan.photos], [12, 9, "4ahif", false, false]);
    assert.deepEqual(seating(plan), { seats: {}, unseated: ["anna", "ben", "cleo"] });
    assert.throws(() => createSeatingPlan(db, klass.id), /seating plan already/, "one plan per class");
  });

  test("a student dropped on a taken seat swaps; one from the list takes it and the other is without a seat; unseating frees it", () => {
    const { db, klass } = seeded();
    const plan = createSeatingPlan(db, klass.id);
    const front = benchAt(plan, 1, 0);
    const second = benchAt(plan, 3, 0);
    placeStudent(db, klass.id, "anna", { benchId: front.id, side: 0 });
    let now = placeStudent(db, klass.id, "ben", { benchId: second.id, side: 1 });
    assert.deepEqual(seating(now), { seats: { "1,0,0": "anna", "3,0,1": "ben" }, unseated: ["cleo"] });
    now = placeStudent(db, klass.id, "anna", { benchId: second.id, side: 1 });
    assert.deepEqual(seating(now).seats, { "3,0,1": "anna", "1,0,0": "ben" }, "Anna on Ben's seat, Ben on Anna's");
    now = placeStudent(db, klass.id, "cleo", { benchId: second.id, side: 1 });
    assert.deepEqual(seating(now), { seats: { "3,0,1": "cleo", "1,0,0": "ben" }, unseated: ["anna"] }, "from the list onto a taken seat: the other has none");
    now = placeStudent(db, klass.id, "cleo", { benchId: front.id, side: 1 });
    assert.deepEqual(seating(now).seats, { "1,0,0": "ben", "1,0,1": "cleo" }, "onto a free seat: the previous one is free");
    now = unseatStudent(db, klass.id, "ben");
    assert.deepEqual(seating(now), { seats: { "1,0,1": "cleo" }, unseated: ["anna", "ben"] });
    assert.throws(() => placeStudent(db, klass.id, "foreignkid", { benchId: front.id, side: 0 }), /not on the class's roster/);
    assert.throws(() => placeStudent(db, klass.id, "anna", { benchId: front.id, side: 2 }), /left \(0\) or the right \(1\)/);
  });

  test("a bench moves with its students to free cells; on another bench or off the grid it is refused and nothing changes", () => {
    const { db, klass } = seeded();
    const plan = createSeatingPlan(db, klass.id);
    const bench = benchAt(plan, 1, 0);
    placeStudent(db, klass.id, "anna", { benchId: bench.id, side: 0 });
    placeStudent(db, klass.id, "ben", { benchId: bench.id, side: 1 });
    const before = seatingPlan(db, klass.id);
    for (const [at, reason] of [
      [{ x: 2, y: 0 }, /cover a cell of another bench/],
      [{ x: 3, y: 0 }, /cover a cell of another bench/],
      [{ x: 11, y: 1 }, /wholly within the grid/],
      [{ x: 0, y: 9 }, /wholly within the grid/],
      [{ x: -1, y: 1 }, /wholly within the grid/],
      [{ x: 1.5, y: 1 }, /wholly within the grid/],
    ]) {
      assert.throws(() => moveBench(db, klass.id, bench.id, at), reason, JSON.stringify(at));
      assert.deepEqual(seatingPlan(db, klass.id), before, `nothing saved for ${JSON.stringify(at)}`);
    }
    const moved = moveBench(db, klass.id, bench.id, { x: 10, y: 1 });
    assert.deepEqual(seating(moved).seats, { "10,1,0": "anna", "10,1,1": "ben" }, "the students move with it");
    assert.throws(() => addBench(db, klass.id, { x: 9, y: 0 }), /cover a cell of another bench/);
    assert.equal(addBench(db, klass.id, { x: 0, y: 8 }).benches.length, 21);
  });

  test("removing a bench leaves its students without a seat; deleting the plan or the class takes it all", () => {
    const { db, klass } = seeded();
    const bench = benchAt(createSeatingPlan(db, klass.id), 5, 2);
    placeStudent(db, klass.id, "anna", { benchId: bench.id, side: 0 });
    placeStudent(db, klass.id, "ben", { benchId: bench.id, side: 1 });
    const removed = removeBench(db, klass.id, bench.id);
    assert.deepEqual([removed.benches.length, seating(removed).unseated], [19, ["anna", "ben", "cleo"]]);
    assert.throws(() => removeBench(db, klass.id, bench.id), /no such bench/);
    assert.equal(deleteSeatingPlan(db, klass.id), null);
    assert.equal(seatingPlan(db, klass.id), null);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM seating_bench").get().n, 0, "its benches went with it");

    const empty = createClass(db, klass.year.id, { name: "1ahif" });
    createSeatingPlan(db, empty.id);
    db.prepare("DELETE FROM class WHERE id = ?").run(empty.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM seating_plan WHERE class_id = ?").get(empty.id).n, 0, "a deleted class takes its plan");
  });

  test("a student added to the roster has no seat; one marked as left disappears and their seat is free", () => {
    const { db, klass } = seeded();
    const bench = benchAt(createSeatingPlan(db, klass.id), 1, 0);
    placeStudent(db, klass.id, "anna", { benchId: bench.id, side: 0 });
    addToRoster(db, klass.id, { username: "dora", familyName: "Dorn", givenName: "Dora" });
    assert.deepEqual(seating(seatingPlan(db, klass.id)).unseated, ["ben", "cleo", "dora"]);
    removeFromRoster(db, klass.id, "anna");
    const after = seatingPlan(db, klass.id);
    assert.deepEqual(seating(after), { seats: {}, unseated: ["ben", "cleo", "dora"] }, "gone from the plan");
    assert.throws(() => placeStudent(db, klass.id, "anna", { benchId: bench.id, side: 1 }), /not on the class's roster/);
    const taken = placeStudent(db, klass.id, "ben", { benchId: bench.id, side: 0 });
    assert.deepEqual(seating(taken).seats, { "1,0,0": "ben" }, "the seat counts as free");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM seating_seat WHERE username = 'anna'").get().n, 0, "and the old seat is gone");
  });

  test("a closed year's plan is shown and nothing in it moves", () => {
    const { db, klass, year } = seeded();
    const plan = createSeatingPlan(db, klass.id);
    placeStudent(db, klass.id, "anna", { benchId: plan.benches[0].id, side: 0 });
    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" }).id);
    closeYear(db, year.id, "2027-08-01");
    const closed = seatingPlan(db, klass.id);
    assert.equal(closed.yearClosed, true);
    for (const write of [
      () => placeStudent(db, klass.id, "ben", { benchId: plan.benches[0].id, side: 1 }),
      () => unseatStudent(db, klass.id, "anna"),
      () => moveBench(db, klass.id, plan.benches[0].id, { x: 0, y: 8 }),
      () => addBench(db, klass.id, { x: 0, y: 8 }),
      () => removeBench(db, klass.id, plan.benches[0].id),
      () => deleteSeatingPlan(db, klass.id),
    ]) {
      assert.throws(write, /school year closed/);
    }
    assert.deepEqual(seatingPlan(db, klass.id), closed, "nothing was written");
  });
});

/**
 * The module's router in a local app, every request as the session `X-As`
 * names with the roles `X-Role` lists, in teacher view. Answers `ask` and `close`.
 */
async function serveModule(dbPath) {
  const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
  process.env.EXAM_DB_PATH = dbPath;
  delete process.env.SCHOOL_PERIODS;
  const started = await init({ startPage: () => "/index.html", renderHandout: async () => "<p>handout</p>", directory: () => ({ configured: false, people: null, state: "unavailable" }) });
  assert.equal(started.active, true, started.reason);
  global.fetch = async (url, options) => {
    if (String(url).startsWith("http://127.0.0.1")) return saved.fetch(url, options);
    return { ok: true, json: async () => ({ attributes: { config: [JSON.stringify({ vt: 1 })] } }) };
  };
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
      rolesCalculated: JSON.stringify(Object.fromEntries((req.get("X-Role") ?? "").split(",").filter(Boolean).map((role) => [role, true]))),
    };
    next();
  });
  app.use("/exam", started.router);
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/exam/api`;
  const ask = async (url, as, roles = "teacher", { method = "GET", body } = {}) => {
    const answer = await saved.fetch(`${base}${url}`, {
      method,
      headers: { "X-As": as, "X-Role": roles, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await answer.text();
    return { status: answer.status, json: text ? JSON.parse(text) : null };
  };
  return {
    ask,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      server.closeAllConnections?.();
      global.fetch = saved.fetch;
      if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
      else process.env.EXAM_DB_PATH = saved.path;
      if (saved.periods !== undefined) process.env.SCHOOL_PERIODS = saved.periods;
    },
  };
}

describe("the seating plan's routes", () => {
  test("two teachers of a class share the plan, a teacher of another class finds none, and photos come only with the role", async () => {
    const { db, dbPath, klass, foreign } = seeded();
    storePhoto(db, "anna", jpeg(), "admin1");
    const app = await serveModule(dbPath);
    try {
      const path = `/classes/${klass.id}/seating`;
      assert.deepEqual(await app.ask(path, "tdent"), { status: 200, json: null }, "no plan yet");
      const created = await app.ask(path, "tdent", "teacher", { method: "POST" });
      assert.equal(created.status, 200);
      const bench = benchAt(created.json, 1, 0);
      const placed = await app.ask(`${path}/seats/anna`, "tdent", "teacher", { method: "PUT", body: { benchId: bench.id, side: 0 } });
      assert.equal(placed.status, 200);
      const second = await app.ask(path, "amaier");
      assert.deepEqual(seating(second.json).seats, { "1,0,0": "anna" }, "the second teacher sees the move");

      const moved = await app.ask(`${path}/benches/${bench.id}`, "amaier", "teacher", { method: "PUT", body: { x: 3, y: 0 } });
      assert.equal(moved.status, 400, "onto another bench");
      assert.match(moved.json.error, /another bench/);
      assert.deepEqual(seating((await app.ask(path, "tdent")).json).seats, { "1,0,0": "anna" }, "nothing saved");

      for (const [method, url, body] of [
        ["GET", path],
        ["POST", path],
        ["DELETE", path],
        ["POST", `${path}/benches`, { x: 0, y: 8 }],
        ["PUT", `${path}/benches/${bench.id}`, { x: 0, y: 8 }],
        ["DELETE", `${path}/benches/${bench.id}`],
        ["PUT", `${path}/seats/ben`, { benchId: bench.id, side: 1 }],
        ["DELETE", `${path}/seats/anna`],
      ]) {
        const answer = await app.ask(url, "fremd", "teacher", { method, body });
        assert.equal(answer.status, 404, `${method} ${url}`);
      }
      assert.equal((await app.ask(`/classes/${foreign.id}/seating`, "tdent")).status, 404, "nor the other way round");
      assert.equal((await app.ask(path, "anna", "student")).status, 403, "no student gets it");
      assert.deepEqual(seating((await app.ask(path, "tdent")).json).seats, { "1,0,0": "anna" }, "the foreign teacher changed nothing");

      const plain = (await app.ask(path, "tdent")).json;
      assert.equal(plain.photos, false);
      assert.ok(!JSON.stringify(plain).includes('"photo"'), "no photo version without the role");
      const withRole = (await app.ask(path, "tdent", "teacher,student-images")).json;
      assert.equal(withRole.photos, true);
      assert.equal(typeof benchAt(withRole, 1, 0).seats[0].photo, "string", "a photo version with the role");
      assert.equal(withRole.unseated.find((person) => person.username === "ben").photo, null, "and none for a student without a photo");
    } finally {
      await app.close();
    }
  });
});

describe("the live view's grade and current signs", () => {
  /** A class with a course, a test of one question worth 1 and an open sitting, all three students in it. */
  function sitting() {
    const seed = seeded();
    const { db, klass } = seed;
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
    const course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    const test = createTest(db, course.id, { name: "Quiz", questionIds: [question.id] });
    const created = createSitting(db, test.id, { opensAt: new Date(Date.now() + 60 * 60000).toISOString(), closesAt: new Date(Date.now() + 120 * 60000).toISOString(), durationMinutes: 20 });
    db.prepare("UPDATE sitting SET opens_at = ? WHERE id = ?").run(new Date(Date.now() - 60000).toISOString(), created.id);
    return { ...seed, test, sitting: created };
  }

  test("a submitted participant carries score, total and grade; a writing one none; the view for the class none of the keys", () => {
    const { db, test, sitting: created } = sitting();
    startAttempt(db, "anna", test.id);
    startAttempt(db, "ben", test.id);
    const row = db.prepare("SELECT * FROM attempt WHERE username = 'anna'").get();
    submitAttempt(db, row);
    db.prepare("UPDATE attempt SET score = 14.5, question_count = 18 WHERE username = 'anna'").run();
    const anna = liveParticipant(db, created.id, "anna");
    assert.deepEqual([anna.score, anna.questionCount, anna.grade], [14.5, 18, 2], "14.5 of 18 gives a 2 on the default scale");
    const ben = liveParticipant(db, created.id, "ben");
    assert.deepEqual([ben.score, ben.questionCount, ben.grade], [null, null, null], "writing: no grade");
    assert.equal(liveSnapshot(db, created.id).participants.find((p) => p.username === "anna").grade, 2);
    const screen = liveSnapshot(db, created.id, undefined, { screen: true });
    assert.doesNotMatch(JSON.stringify(screen), /"grade"|"score"|"questionCount"/, "the class's view carries none of them");
  });

  test("the current signs follow the latest beat's category, for writing participants only", () => {
    const { db, test, sitting: created } = sitting();
    startAttempt(db, "anna", test.id);
    startAttempt(db, "ben", test.id);
    db.prepare("UPDATE attempt SET beat_out = 1, out_ms = 40000 WHERE username = 'anna'").run();
    db.prepare("UPDATE attempt SET beat_slow = 1 WHERE username = 'ben'").run();
    const anna = liveParticipant(db, created.id, "anna");
    assert.deepEqual([anna.nowHidden, anna.nowOut, anna.nowSlow], [false, true, false]);
    const { now } = liveSilence(db, created.id);
    assert.deepEqual(now.anna, { hidden: false, out: true, slow: false, hiddenMs: 0, outMs: 40000, slowMs: 0 }, "with the times so far");
    assert.deepEqual([now.ben.slow, now.ben.out], [true, false]);
    db.prepare("UPDATE attempt SET beat_out = 0 WHERE username = 'anna'").run();
    assert.equal(liveParticipant(db, created.id, "anna").nowOut, false, "over once a beat finds them back");
    submitAttempt(db, db.prepare("SELECT * FROM attempt WHERE username = 'ben'").get());
    const ben = liveParticipant(db, created.id, "ben");
    assert.deepEqual([ben.nowHidden, ben.nowOut, ben.nowSlow], [false, false, false], "never once submitted");
    assert.equal("ben" in liveSilence(db, created.id).now, false);
  });
});
