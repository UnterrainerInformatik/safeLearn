/**
 * The stored handout paths that no longer name a page (`corpus-references`):
 * which ones are listed and for whom, the pages proposed for them, and the
 * correction with everything it refuses, up to the route and the MCP tool.
 *
 * No browser, no login, no server of the instance: the database and the corpus
 * are fixtures in temporary directories. The page itself is
 * `test/checks/references.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import express from "express";

import { closeYear, createClass, createCourse, createYear, setCurrentYear } from "../exam/classes.js";
import { openDatabase } from "../exam/db.js";
import { createColumn } from "../exam/gradebook.js";
import { handoutResolves } from "../exam/handout.js";
import { getHomeworkHandout, setHomeworkHandout } from "../exam/homework.js";
import { addProjectHandout, getProject } from "../exam/projects.js";
import { correctHandout, unresolvedHandouts } from "../exam/references.js";
import { registerReferenceRoutes } from "../exam/routes-references.js";
import { refusalStatus } from "../exam/actions.js";
import { createOfflineTest, createSitting, endSitting, getSitting, startSitting } from "../exam/tests.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { corpusTools } from "../middlewares/mcp/corpus-tools.js";
import { scanFiles } from "../obsidian.js";
import { enterTeacher } from "./exam-fixtures.js";

const everyClass = { all: true, classIds: null };
const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
const old = {
  a: "TOPICS/JPA/(04) Basics (Gruppe A) (MTST).md",
  b: "TOPICS/JPA/(04) Basics (Gruppe B) (MTST).md",
  project: "TOPICS/JPA/(04) AlpinNetz (PROJ).md",
  homework: "TOPICS/JPA/(05) Panache (HW).md",
};
const moved = (corpusPath) => corpusPath.replace("TOPICS/JPA/", "TOPICS/(02) JPA/");

let corpus;
let dir;
let db;
let ids;
let logged;

const write = (relative, text = "@@@ teacher\n# Page\n") => {
  fs.mkdirSync(path.dirname(path.join(corpus, relative)), { recursive: true });
  fs.writeFileSync(path.join(corpus, relative), text);
};
const scan = () => scanFiles("md/", corpus);
/** Renames the topic's folder, as a teacher does in Obsidian. */
async function renameTopic() {
  fs.renameSync(path.join(corpus, "TOPICS/JPA"), path.join(corpus, "TOPICS/(02) JPA"));
  await scan();
}

/** The key a refused call names, or null when it passes. */
const keyOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};
const correction = (entry, to = entry.candidates[0]) => ({ kind: entry.kind, id: entry.id, part: entry.part, from: entry.path, to });
const of = (kind, part = undefined) => unresolvedHandouts(db, everyClass).find((entry) => entry.kind === kind && (part === undefined || entry.part === part));

beforeEach(async () => {
  logged = [];
  mock.method(console, "log", (...args) => logged.push(args.join(" ")));
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-references-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-references-"));
  for (const file of Object.values(old)) write(file);
  await scan();
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
  const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }] });
  const other = createClass(db, year.id, { name: "4bhif", students: [{ username: "ben" }] });
  const course = createCourse(db, klass.id, { subject: "WMC", language: "de", weights });
  const otherCourse = createCourse(db, other.id, { subject: "WMC", language: "de", weights });
  const offline = createOfflineTest(db, course.id, { name: "Test 1", durationMinutes: 50, gradebookKind: "test", handoutA: old.a, handoutB: old.b });
  const project = createColumn(db, course.id, { kind: "project", name: "AlpinNetz", date: "2027-03-01" }).id;
  addProjectHandout(db, project, old.project);
  const homework = createColumn(db, otherCourse.id, { kind: "homework", name: "HÜ 4", date: "2027-01-25" }).id;
  setHomeworkHandout(db, homework, old.homework);
  ids = { year: year.id, klass: klass.id, other: other.id, course: course.id, otherCourse: otherCourse.id, test: offline.id, project, homework };
});

afterEach(() => {
  mock.restoreAll();
  db.close();
  for (const target of [corpus, dir]) fs.rmSync(target, { recursive: true, force: true });
});

describe("the list", () => {
  test("is empty while every stored path resolves", () => {
    assert.deepEqual(unresolvedHandouts(db, everyClass), []);
  });

  test("names every path a renamed folder left behind, what it belongs to, where it is chosen and where the file went", async () => {
    await renameTopic();
    const list = unresolvedHandouts(db, everyClass);
    assert.deepEqual(
      list.map(({ kind, id, label, name, className, path: stored, href, editable, candidates }) => ({ kind, id, label, name, className, stored, href, editable, candidates })),
      [
        { kind: "test", id: ids.test, label: "A", name: "Test 1", className: "4ahif", stored: old.a, href: `/exam/tests/${ids.test}`, editable: true, candidates: [moved(old.a)] },
        { kind: "test", id: ids.test, label: "B", name: "Test 1", className: "4ahif", stored: old.b, href: `/exam/tests/${ids.test}`, editable: true, candidates: [moved(old.b)] },
        { kind: "project", id: ids.project, label: "1", name: "AlpinNetz", className: "4ahif", stored: old.project, href: `/exam/projects/${ids.project}`, editable: true, candidates: [moved(old.project)] },
        { kind: "homework", id: ids.homework, label: null, name: "HÜ 4", className: "4bhif", stored: old.homework, href: `/exam/courses/${ids.otherCourse}/gradebook?semester=ws`, editable: true, candidates: [moved(old.homework)] },
      ]
    );
  });

  test("leaves out the records of a class the session may not open", async () => {
    await renameTopic();
    const kinds = (classIds) => unresolvedHandouts(db, { all: false, classIds: new Set(classIds) }).map((entry) => entry.kind);
    assert.deepEqual(kinds([ids.klass]), ["test", "test", "project"]);
    assert.deepEqual(kinds([ids.other]), ["homework"]);
    assert.deepEqual(kinds([]), []);
  });

  test("offers every page of the file name, and none for a file renamed as well", async () => {
    write("Archive/(04) AlpinNetz (PROJ).md");
    fs.renameSync(path.join(corpus, old.homework), path.join(corpus, "TOPICS/JPA/(06) Other (HW).md"));
    await renameTopic();
    assert.deepEqual(of("project").candidates, ["Archive/(04) AlpinNetz (PROJ).md", moved(old.project)].sort());
    assert.deepEqual(of("homework").candidates, []);
    assert.equal(db.prepare("SELECT path FROM project_handout").get().path, old.project, "nothing is applied by itself");
  });
});

describe("the correction", () => {
  test("stores the page for each kind, changes nothing else, and logs the path it replaced", async () => {
    await renameTopic();
    const before = { test: db.prepare("SELECT * FROM test").get(), homework: db.prepare("SELECT * FROM homework_handout").get() };
    for (const entry of unresolvedHandouts(db, everyClass)) {
      correctHandout(db, everyClass, correction(entry));
      assert.ok(logged.some((line) => line.includes(entry.path) && line.includes(entry.candidates[0])), `the log names ${entry.path}`);
    }
    assert.deepEqual(unresolvedHandouts(db, everyClass), []);
    assert.deepEqual({ ...db.prepare("SELECT * FROM test").get() }, { ...before.test, handout_a: moved(old.a), handout_b: moved(old.b) });
    assert.deepEqual({ ...db.prepare("SELECT * FROM homework_handout").get() }, { ...before.homework, path: moved(old.homework) });
    assert.ok(getProject(db, ids.project).handouts[0].resolves);
    assert.ok(getHomeworkHandout(db, ids.homework).resolves);
  });

  test("is possible for a test whose sitting has ended", async () => {
    const sitting = createSitting(db, ids.test, { opensAt: new Date(Date.now() + 60_000).toISOString() });
    const sittingId = sitting.id ?? db.prepare("SELECT id FROM sitting").get().id;
    startSitting(db, sittingId);
    endSitting(db, sittingId);
    assert.equal(getSitting(db, sittingId).state, "over");
    await renameTopic();
    correctHandout(db, everyClass, correction(of("test", "A")));
    assert.ok(handoutResolves(db.prepare("SELECT handout_a FROM test").get().handout_a));
  });

  test("is refused for a record of another class, like one that does not exist", async () => {
    await renameTopic();
    const entry = of("homework");
    assert.equal(keyOf(() => correctHandout(db, { all: false, classIds: new Set([ids.klass]) }, correction(entry))), "exam.errors.gradebook.noColumn");
    assert.equal(keyOf(() => correctHandout(db, everyClass, { ...correction(entry), id: 999 })), "exam.errors.noSuchRecord");
    assert.equal(keyOf(() => correctHandout(db, everyClass, { ...correction(entry), kind: "constructor" })), "exam.errors.noSuchRecord");
    assert.equal(of("homework").path, old.homework);
  });

  test("is refused once the stored path resolves again or was changed elsewhere", async () => {
    await renameTopic();
    const entry = of("project");
    write(old.project);
    await scan();
    assert.equal(keyOf(() => correctHandout(db, everyClass, correction(entry))), "exam.errors.references.changed");
    const homework = of("homework");
    setHomeworkHandout(db, ids.homework, moved(old.project));
    assert.equal(keyOf(() => correctHandout(db, everyClass, correction(homework))), "exam.errors.references.changed");
  });

  test("is refused when the offered page is gone, and for a page of another file name", async () => {
    await renameTopic();
    const entry = of("project");
    assert.equal(keyOf(() => correctHandout(db, everyClass, correction(entry, moved(old.a)))), "exam.errors.references.otherFile");
    fs.rmSync(path.join(corpus, entry.candidates[0]));
    await scan();
    assert.equal(keyOf(() => correctHandout(db, everyClass, correction(entry))), "exam.errors.references.gone");
    assert.equal(of("project").path, old.project, "the stored path is unchanged");
  });

  test("is neither offered nor taken in a closed school year", async () => {
    await renameTopic();
    const entry = of("test", "A");
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" });
    setCurrentYear(db, next.id);
    closeYear(db, ids.year, "2027-07-03");
    assert.deepEqual([of("test", "A").editable, of("test", "A").candidates], [false, []]);
    assert.equal(keyOf(() => correctHandout(db, everyClass, correction(entry))), "exam.errors.years.closed");
  });
});

/** A session as passport leaves it on `req`; its account is answered by the test. */
const session = (username, groups) => ({
  name: username,
  preferred_username: username,
  accessToken: "access-token",
  accessTokenDecoded: { preferred_username: username, exp: Date.now() / 1000 + 3600 },
  keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
  rolesCalculated: JSON.stringify(Object.fromEntries(groups.map((group) => [group, true]))),
});

describe("the route and the MCP tool", () => {
  test("the route takes a teacher of the class only", async () => {
    await renameTopic();
    enterTeacher(db, ids.klass, "dent");
    let user;
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      req.user = user;
      req.session = {};
      next();
    });
    const router = express.Router();
    registerReferenceRoutes(router, { db, handle: (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next) });
    app.use(router);
    app.use((error, req, res, next) => res.status(refusalStatus(error) ?? 500).json({ error: error.key ?? error.message }));
    // The account's preferences: the teacher view is on.
    const ask = global.fetch;
    mock.method(global, "fetch", async () => ({ ok: true, json: async () => ({ attributes: { config: [JSON.stringify({ vt: 1 })] } }) }));
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const put = async (body) =>
      (await ask(`http://localhost:${server.address().port}/api/references/handout`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).status;
    try {
      user = session("anna", ["student"]);
      assert.equal(await put(correction(of("project"))), 403);
      user = session("dent", ["teacher"]);
      assert.equal(await put(correction(of("homework"))), 404, "another teacher's class");
      assert.equal(await put(correction(of("project"))), 200);
      assert.equal(of("project"), undefined);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });

  test("the tool answers the stored paths with the module, and only the links without it", async () => {
    write("plan.md", "[[(01) Twice]] and [[Nowhere]]");
    write("one/(01) Twice.md");
    write("two/(01) Twice.md");
    await renameTopic();
    const answer = (options) => corpusTools(options).find((tool) => tool.name === "check_references").handler({}, { req: () => ({}) });
    const without = await answer();
    assert.deepEqual(without.ambiguous, [{ page: "plan.md", link: "[[(01) Twice]]", candidates: ["one/(01) Twice.md", "two/(01) Twice.md"] }]);
    assert.deepEqual(without.dead, [{ page: "plan.md", link: "[[Nowhere]]", suggestions: [] }]);
    assert.ok(!("handouts" in without));
    const withModule = await answer({ unresolvedHandouts: async () => unresolvedHandouts(db, everyClass) });
    assert.equal(withModule.handouts.length, 4);
    fs.rmSync(path.join(corpus, "plan.md"));
    await scan();
    assert.deepEqual([(await answer()).ambiguous, (await answer()).dead], [[], []], "nothing unresolved is an answer with empty lists");
  });

  test("correct_handout_path stores a candidate for a teacher of the class, and refuses what the button refuses", async () => {
    await renameTopic();
    enterTeacher(db, ids.klass, "dent");
    const claims = (username, unit) => ({ preferred_username: username, name: username, ldap: `CN=${username},OU=${unit},DC=example`, exp: Date.now() / 1000 + 3600 });
    const tool = examTools(db).find((candidate) => candidate.name === "correct_handout_path");
    assert.equal(tool.annotations.readOnlyHint, false);
    const call = (who, entry, to) => tool.handler(correction(entry, to), { req: (views) => mcpRequestFor(who, views), claims: who });
    const refused = async (promise) => {
      const error = await promise.then(() => null, (thrown) => thrown);
      return error?.status ?? null;
    };
    const dent = claims("dent", "Teachers");
    assert.equal(await refused(call(claims("anna", "Students"), of("project"))), 403);
    assert.equal(await refused(call(dent, of("homework"))), 404, "another teacher's class");
    const project = of("project");
    assert.equal((await call(dent, project)).path, moved(old.project));
    assert.equal(of("project"), undefined);
    assert.equal(await refused(call(dent, project)), 409, "it resolves again");
  });
});

describe("curricula, lesson plans and info pages", () => {
  const queries = "TOPICS/JPA/(04) Queries (PRES).md";

  /** `WMC 4` with the page in one item, and the plans of the three courses with two entries each. */
  async function planned() {
    write(queries);
    await scan();
    const third = createCourse(db, createClass(db, ids.year, { name: "4ihif" }).id, { subject: "WMC", language: "de", weights });
    ids.third = third.id;
    const curriculum = db.prepare("INSERT INTO curriculum (name) VALUES ('WMC 4') RETURNING id").get().id;
    const block = db.prepare("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, 4, 1, 0, 'JPA') RETURNING id").get(curriculum).id;
    db.prepare("INSERT INTO curriculum_item (block_id, position, kind, path, text) VALUES (?, 0, 'page', ?, 'bis Contexts')").run(block, queries);
    for (const course of [ids.course, ids.otherCourse, third.id]) {
      db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text) VALUES (?, '2026-11-09', 1, 0, ?, 'Teil 1'), (?, '2026-11-16', 1, 0, ?, 'Teil 2')").run(course, queries, course, queries);
    }
    db.prepare("UPDATE course SET info_page = ? WHERE id = ?").run(queries, ids.otherCourse);
    ids.curriculum = curriculum;
    await renameTopic();
  }

  const grouped = (scope = everyClass) =>
    unresolvedHandouts(db, scope)
      .filter((entry) => ["curriculum", "plan", "course-info"].includes(entry.kind))
      .map((entry) => `${entry.kind} ${entry.className ?? entry.name} ${entry.count}`);

  test("a page used in a curriculum and in three plans: once for the curriculum, once per course", async () => {
    await planned();
    assert.deepEqual(grouped(), ["curriculum WMC 4 1", "plan 4ahif 2", "plan 4bhif 2", "plan 4ihif 2", "course-info 4bhif 1"]);
    const entry = of("plan").href;
    assert.equal(entry, `/exam/courses/${ids.course}/plan`);
    assert.deepEqual(of("curriculum").candidates, [moved(queries)]);
  });

  test("a teacher outside the class gets the curriculum but not the course's rows", async () => {
    await planned();
    assert.deepEqual(grouped({ all: false, classIds: new Set([ids.klass]) }), ["curriculum WMC 4 1", "plan 4ahif 2"]);
    assert.equal(keyOf(() => correctHandout(db, { all: false, classIds: new Set([ids.klass]) }, { kind: "plan", id: ids.otherCourse, from: queries, to: moved(queries) })), "exam.errors.classes.noCourse");
  });

  test("correcting a plan's entries: both entries, their notes kept, the other rows still listed", async () => {
    await planned();
    const answer = correctHandout(db, everyClass, { kind: "plan", id: ids.otherCourse, from: queries, to: moved(queries) });
    assert.equal(answer.count, 2);
    assert.deepEqual(db.prepare("SELECT path, text FROM plan_entry WHERE course_id = ? ORDER BY date").all(ids.otherCourse).map((row) => `${row.path} ${row.text}`), [`${moved(queries)} Teil 1`, `${moved(queries)} Teil 2`]);
    assert.deepEqual(grouped(), ["curriculum WMC 4 1", "plan 4ahif 2", "plan 4ihif 2", "course-info 4bhif 1"]);
    correctHandout(db, everyClass, { kind: "curriculum", id: ids.curriculum, from: queries, to: moved(queries) });
    correctHandout(db, everyClass, { kind: "course-info", id: ids.otherCourse, from: queries, to: moved(queries) });
    assert.equal(db.prepare("SELECT text FROM curriculum_item").get().text, "bis Contexts");
    assert.deepEqual(grouped(), ["plan 4ahif 2", "plan 4ihif 2"]);
    assert.equal(keyOf(() => correctHandout(db, everyClass, { kind: "plan", id: ids.otherCourse, from: queries, to: moved(queries) })), "exam.errors.references.changed");
  });

  test("a moved page in one item and one entry each of two forecasts: listed once for WMC 4 with three places, one correction repairs all three", async () => {
    await planned();
    // One entry in each of two forecasts of the curriculum.
    const forecast = (name) => db.prepare("INSERT INTO forecast (curriculum_id, grade, name) VALUES (?, 4, ?) RETURNING id").get(ids.curriculum, name).id;
    const lesson = (forecastId) => db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, 1, 0) RETURNING id").get(forecastId).id;
    db.prepare("INSERT INTO forecast_entry (lesson_id, position, path, text) VALUES (?, 0, ?, 'Teil 1'), (?, 0, ?, NULL)").run(lesson(forecast("WMC 4")), queries, lesson(forecast("WMC 4 – Maier")), queries);
    assert.equal(grouped()[0], "curriculum WMC 4 3");
    const answer = correctHandout(db, everyClass, { kind: "curriculum", id: ids.curriculum, from: queries, to: moved(queries) });
    assert.equal(answer.count, 3);
    assert.deepEqual(db.prepare("SELECT path, text FROM forecast_entry ORDER BY position").all().map((row) => `${row.path} ${row.text}`), [`${moved(queries)} Teil 1`, `${moved(queries)} null`]);
    assert.equal(grouped().some((line) => line.startsWith("curriculum")), false);
  });

  test("a plan of a closed year is not listed and not corrected; the curriculum still is", async () => {
    await planned();
    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" }).id);
    closeYear(db, ids.year, "2027-08-01");
    assert.deepEqual(grouped(), ["curriculum WMC 4 1"]);
    assert.equal(keyOf(() => correctHandout(db, everyClass, { kind: "plan", id: ids.course, from: queries, to: moved(queries) })), "exam.errors.years.closed");
  });
});
