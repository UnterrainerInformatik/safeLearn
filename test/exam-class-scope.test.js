/**
 * The teachers entered in a class (`class-teachers`) and what they decide,
 * through the module's whole router and without a browser:
 *
 * - every route the module registers, walked as a teacher entered in another
 *   class: a route naming a record of the foreign class answers 403 or 404
 *   and changes nothing, and no answer of any route carries a name of the
 *   foreign class, its course, its test or its student - a route added later
 *   without a scope fails here, and so does one the walk cannot fill in;
 * - the lists that carry a photo version carry one only for rows of a class
 *   the session sees;
 * - creating, renaming and deleting a class and its teacher list are an
 *   admin's, a student is refused as a teacher, an entry takes effect with the
 *   next request, an admin sees the classes without teachers first;
 * - the year change offers last year's teachers ticked and enters only the
 *   confirmed ones; a closed year keeps its teachers' list editable;
 * - removing a teacher closes their open live view of the class.
 *
 * Every database lives in a temporary directory removed after the check.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";
import express from "express";

import { closeYear, createClass, createCourse, createYear, getClass, listClasses, setCurrentYear } from "../exam/classes.js";
import { openDatabase } from "../exam/db.js";
import { createColumn, setResult } from "../exam/gradebook.js";
import { createOfflineTest, createSitting, createTest } from "../exam/tests.js";
import { startAttempt } from "../exam/attempts.js";
import { storePhoto } from "../exam/photos.js";
import { createQuestion } from "../exam/pool-edit.js";
import { init } from "../exam/index.js";
import { addCompetence } from "../exam/competences.js";
import { defaultLine, enterTeacher } from "./exam-fixtures.js";

const temporaryDirs = [];
const openDatabases = [];

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-scope-"));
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

/** A directory of its own, as `heldDirectoryPeople()` answers it. */
const person = (username, lastName, firstName, ...roles) => ({ username, lastName, firstName, roles: Object.fromEntries(roles.map((role) => [role, true])) });
const people = [
  person("tdent", "Dent", "Tina", "teacher"),
  person("fremd", "Fremd", "Fritz", "teacher"),
  person("amaier", "Maier", "Anna", "teacher"),
  person("mhuber", "Huber", "Max", "teacher"),
  person("anna", "Ahorn", "Anna", "4ahif", "student"),
  person("foreignkid", "Kind", "Fremdes", "9zzz", "student"),
];
const directory = () => ({ configured: true, people, state: "ready" });

/**
 * The module's router in a local app, every request as the session `X-As`
 * names with the roles `X-Role` lists; the stored preferences say teacher
 * view. `periods` is its `SCHOOL_PERIODS`, none unless given. Answers the
 * app's base and a `close`.
 */
async function serveModule(dbPath, { periods = null } = {}) {
  const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
  process.env.EXAM_DB_PATH = dbPath;
  delete process.env.SCHOOL_PERIODS;
  if (periods) process.env.SCHOOL_PERIODS = periods;
  const started = await init({ startPage: () => "/index.html", renderHandout: async () => "<p>handout</p>", directory });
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
  app.use((req, res) => res.status(404).send("UNMATCHED"));
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/exam`;
  /** A request as `as` with `roles`; a JSON `body` for a write. Answers status and text. */
  const ask = async (url, as, roles, { method = "GET", body, signal } = {}) => {
    const answer = await saved.fetch(`${base}${url}`, {
      method,
      signal,
      headers: { "X-As": as, "X-Role": roles, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await answer.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // A page or an image.
    }
    return { status: answer.status, text, json };
  };
  return {
    router: started.router,
    base,
    ask,
    raw: saved.fetch,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      server.closeAllConnections?.();
      global.fetch = saved.fetch;
      if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
      else process.env.EXAM_DB_PATH = saved.path;
      delete process.env.SCHOOL_PERIODS;
      if (saved.periods !== undefined) process.env.SCHOOL_PERIODS = saved.periods;
    },
  };
}

/**
 * Two classes of one year, each with a course, a column with a result, a
 * note, an online test with an open sitting and an attempt, an offline
 * test with a sitting, and a running project with a handout: `own` (4ahif, with anna, `tdent` entered) and
 * `foreign` (9zzz, with foreignkid, `fremd` entered). The foreign class's
 * names are the markers no answer to `tdent` may carry. One pool question is
 * used in both classes' tests. Both students have a photo.
 */
function twoClasses(db) {
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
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
  const free = createQuestion(db, { categoryId: category, type: "freetext", nameDe: "Frei", nameEn: "Free", textDe: "<p>F</p>", textEn: "<p>F</p>", solutionDe: "<p>S</p>", solutionEn: "<p>S</p>", answers: [] }).question;
  const build = (name, student, teacher, subject, testName) => {
    const klass = createClass(db, year.id, { name, students: [{ username: student, familyName: "X", givenName: "Y" }] });
    enterTeacher(db, klass.id, teacher);
    const course = createCourse(db, klass.id, { subject, language: "de" });
    const column = createColumn(db, course.id, { kind: "test", name: `${testName} SA`, date: "2026-11-03", maxPoints: 24 });
    setResult(db, column.id, student, { points: 17 });
    const test = createTest(db, course.id, { name: testName, questionIds: [question.id] });
    const sitting = createSitting(db, test.id, { opensAt: new Date(Date.now() + 60 * 60000).toISOString(), closesAt: new Date(Date.now() + 120 * 60000).toISOString(), durationMinutes: 20 });
    db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ? WHERE id = ?").run(new Date(Date.now() - 60000).toISOString(), new Date(Date.now() + 60 * 60000).toISOString(), sitting.id);
    const attempt = startAttempt(db, student, test.id).attemptId;
    const offline = createOfflineTest(db, course.id, { name: `${testName} Quickie`, durationMinutes: 15, gradebookKind: "shorttest", questionIds: [free.id] });
    const offlineSitting = createSitting(db, offline.id, { opensAt: new Date(Date.now() + 60 * 60000).toISOString() });
    // A running project with a handout (`project-handout`), written straight in: the course weighs projects 0 %.
    const project = Number(
      db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (?, 'project', ?, '2026-12-01', ?)").run(course.id, `${testName} Projekt`, new Date().toISOString())
        .lastInsertRowid
    );
    db.prepare("INSERT INTO project_handout (assessment_id, position, path) VALUES (?, 1, 'POS/Projekt.md')").run(project);
    db.prepare("INSERT INTO project_run (assessment_id, started_at, first_started_at) VALUES (?, ?, ?)").run(project, new Date().toISOString(), new Date().toISOString());
    const testQuestion = db.prepare("SELECT id FROM test_question WHERE test_id = ?").get(test.id).id;
    storePhoto(db, student, jpeg(), "admin1");
    // A day the class has off (`school-calendar`), named so that an answer carrying it would show.
    const timeOff = db
      .prepare("INSERT INTO time_off (school_year_id, class_id, from_date, to_date, kind, label) VALUES (?, ?, '2026-11-10', '2026-11-10', 'free', ?) RETURNING id")
      .get(year.id, klass.id, `${testName} Tag`).id;
    // An event of the class (`calendar-events`), named so that an answer carrying it would show.
    const event = db
      .prepare("INSERT INTO calendar_event (school_year_id, class_id, from_date, to_date, kind, label) VALUES (?, ?, '2026-11-12', '2026-11-12', 'other', ?) RETURNING id")
      .get(year.id, klass.id, `${testName} Termin`).id;
    // A lesson plan's entry (`lesson-plan`), named so that an answer carrying it would show; the course uses the shared curriculum.
    const planEntry = db
      .prepare("INSERT INTO plan_entry (course_id, date, period, position, text) VALUES (?, '2026-11-09', 1, 0, ?) RETURNING id")
      .get(course.id, `${testName} Eintrag`).id;
    db.prepare("UPDATE course SET curriculum_id = ?, info_page = 'POS/Info.md' WHERE id = ?").run(curriculum.id, course.id);
    return { klass, course, column, test, sitting, attempt, offline, offlineSitting, testQuestion, student, project, timeOff, event, planEntry };
  };
  // A curriculum belongs to no class (`curriculum`): every teacher reads and changes it; both courses use it.
  const curriculum = db.prepare("INSERT INTO curriculum (name) VALUES ('Shared') RETURNING id").get();
  curriculum.block = db.prepare("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, 4, 1, 0, 'Block') RETURNING id").get(curriculum.id).id;
  curriculum.item = db.prepare("INSERT INTO curriculum_item (block_id, position, kind, text) VALUES (?, 0, 'text', 'Item') RETURNING id").get(curriculum.block).id;
  // Its line with a competence as well (`curriculum-lines`, `competences`): every teacher reads a line, its owners change it.
  curriculum.line = defaultLine(db, curriculum.id);
  curriculum.competence = addCompetence(db, curriculum.line, { name: "Shared", grade: 4 });
  // And a legal competence above it (`legal-competences`).
  curriculum.legal = db.prepare("INSERT INTO legal_competence (curriculum_id, regulation_id, grade, position, name) SELECT curriculum_id, id, 4, 0, 'Shared law' FROM curriculum_regulation WHERE curriculum_id = ? RETURNING id").get(curriculum.id).id;
  // The study programme of the foreign class, by its name's ending (`study-programmes`), with the shared curriculum as its subject: its board lists the classes the session sees.
  curriculum.programme = db.prepare("INSERT INTO programme (name, code) VALUES ('Shared programme', 'zz') RETURNING id").get().id;
  db.prepare("INSERT INTO programme_subject (table_id, curriculum_id, position, lessons_4, lessons_5) SELECT id, ?, 0, 2, 2 FROM programme_table WHERE programme_id = ?").run(curriculum.id, curriculum.programme);
  curriculum.table = db.prepare("SELECT id FROM programme_table WHERE programme_id = ?").get(curriculum.programme).id;
  curriculum.regulation = db.prepare("SELECT id FROM curriculum_regulation WHERE curriculum_id = ?").get(curriculum.id).id;
  // Its forecast belongs to no class either (`lesson-forecast`).
  curriculum.forecast = db.prepare("INSERT INTO forecast (curriculum_id, grade, name) VALUES (?, 4, 'Shared') RETURNING id").get(curriculum.id).id;
  curriculum.forecastLesson = db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, 1, 0) RETURNING id").get(curriculum.forecast).id;
  curriculum.forecastEntry = db.prepare("INSERT INTO forecast_entry (lesson_id, position, text) VALUES (?, 0, 'Forecast') RETURNING id").get(curriculum.forecastLesson).id;
  const spare = createQuestion(db, {
    categoryId: category,
    type: "multichoice",
    nameDe: "Ersatz",
    nameEn: "Spare",
    textDe: "<p>E</p>",
    textEn: "<p>S</p>",
    answers: [
      { textDe: "<p>a</p>", textEn: "<p>a</p>", correct: true },
      { textDe: "<p>b</p>", textEn: "<p>b</p>", correct: false },
    ],
  }).question;
  return {
    year,
    question,
    spare,
    category,
    curriculum,
    own: build("4ahif", "anna", "tdent", "WMC", "Owntest"),
    foreign: build("9zzz", "foreignkid", "fremd", "FOREIGNSUBJ", "Foreigntest"),
  };
}

/** What no answer to a teacher of the other class may carry. */
const markers = ["9zzz", "9ZZZ", "FOREIGNSUBJ", "Foreigntest", "foreignkid"];

/**
 * The path of a registered route with every parameter filled from the
 * foreign class's records, and whether it names one of them; null for a
 * parameter the walk does not know, which fails the walk.
 */
function filled(routePath, fixture) {
  const { foreign, year, spare, category, curriculum } = fixture;
  const segments = routePath.split("/");
  let namesForeign = false;
  const byPrevious = {
    years: () => year.id,
    classes: () => ((namesForeign = true), foreign.klass.id),
    courses: () => ((namesForeign = true), foreign.course.id),
    assessments: () => ((namesForeign = true), foreign.column.id),
    tests: () => ((namesForeign = true), foreign.test.id),
    sittings: () => ((namesForeign = true), foreign.sitting.id),
    attempts: () => ((namesForeign = true), foreign.attempt),
    projects: () => ((namesForeign = true), foreign.project),
    // A homework's handout (`homework-handout`): a column, the class decides before its kind.
    columns: () => ((namesForeign = true), foreign.column.id),
    homework: () => ((namesForeign = true), foreign.column.id),
    // An entry of the school calendar (`school-calendar`): the class it belongs to decides.
    "time-off": () => ((namesForeign = true), foreign.timeOff),
    // An event of the school calendar (`calendar-events`): the class it belongs to decides.
    events: () => ((namesForeign = true), foreign.event),
    // The pool belongs to no class: the walk's writes go to a question of its own.
    questions: () => spare.id,
    categories: () => category,
    imports: () => 1,
    images: () => 1,
    // Curricula belong to no class: the walk's writes go to the shared one.
    curricula: () => curriculum.id,
    "curriculum-blocks": () => curriculum.block,
    "curriculum-items": () => curriculum.item,
    competences: () => curriculum.competence,
    lines: () => curriculum.line,
    "legal-competences": () => curriculum.legal,
    forecasts: () => curriculum.forecast,
    course: () => ((namesForeign = true), foreign.course.id),
    "forecast-lessons": () => curriculum.forecastLesson,
    "forecast-entries": () => curriculum.forecastEntry,
    // A study programme belongs to no class (`study-programmes`): the walk goes to the one the foreign class's name ends in.
    programmes: () => curriculum.programme,
    // Nor do its table of lessons and a regulation of its subject (`regulations`); both are an admin's to change.
    "programme-tables": () => curriculum.table,
    regulations: () => curriculum.regulation,
  };
  const byName = {
    testId: () => ((namesForeign = true), foreign.test.id),
    username: () => foreign.student,
    attempt: () => foreign.attempt,
    column: () => foreign.column.id,
    testQuestion: () => foreign.testQuestion,
    group: () => "A",
    semester: () => "ws",
    // The page of one grade of a curriculum (curriculum-grades).
    grade: () => 4,
    n: () => 1,
    token: () => "x",
    name: () => "9zzz",
    // A seating plan's bench (`seating-plan`): the class in the path decides first.
    bench: () => 1,
    // A project's handout (`project-handout`): the project in the path decides first.
    position: () => 1,
    // A lesson plan's entry (`lesson-plan`): the course in the path decides first.
    entry: () => foreign.planEntry,
    // A test moved by its brick (`lesson-log-tasks`): the course in the path decides first.
    sitting: () => foreign.sitting.id,
    // A visit of a planning page (`planning-change-marks`): of the foreign course's lesson log.
    kind: () => "course",
    // One lesson of a course (`course-timetable`): the course in the path decides first.
    weekday: () => 1,
    period: () => 1,
    // A block, a subject and a competence on a board (`class-curriculum`): the programme or the class in the path decides first.
    block: () => curriculum.block,
    curriculum: () => curriculum.id,
    competence: () => curriculum.competence,
    // A line on a programme's board (`curriculum-lines`).
    line: () => curriculum.line,
  };
  for (let index = 0; index < segments.length; index++) {
    const segment = segments[index];
    if (!segment.startsWith(":")) continue;
    const name = segment.slice(1);
    const fill = name === "id" ? byPrevious[segments[index - 1]] : byName[name];
    if (!fill) return null;
    segments[index] = String(fill());
  }
  // A student's own pages name the asker's records only; their routes decide by the asker, not by a class.
  return { path: segments.join("/"), namesForeign: namesForeign && !routePath.startsWith("/my/") && !routePath.startsWith("/api/my/") };
}

/**
 * The routes that answer from the directory, not from the module's records:
 * its class units and its people, which every teacher searches to maintain a
 * roster (`class-roster`). The foreign class's directory unit is named there
 * by design.
 */
const fromTheDirectory = (url) => url.startsWith("/api/directory/");

/** Every route the router registers, as `{ method, path }`. */
function registeredRoutes(router) {
  return router.stack
    .filter((layer) => layer.route)
    .flatMap((layer) => Object.keys(layer.route.methods).map((method) => ({ method: method.toUpperCase(), path: layer.route.path })));
}

describe("a teacher of another class", () => {
  test("every registered route answers 403 or 404 for the foreign class's records, and no answer names them", async () => {
    const dbPath = temporaryPath();
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const fixture = twoClasses(db);
    // What the foreign class holds, compared after the walk.
    const holdings = () =>
      db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM roster_entry WHERE class_id = :class AND left_at IS NULL) AS roster,
             (SELECT COUNT(*) FROM course WHERE class_id = :class) AS courses,
             (SELECT COUNT(*) FROM test t JOIN course k ON k.id = t.course_id WHERE k.class_id = :class) AS tests,
             (SELECT COUNT(*) FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id WHERE k.class_id = :class) AS sittings,
             (SELECT COUNT(*) FROM assessment a JOIN course k ON k.id = a.course_id WHERE k.class_id = :class) AS columns,
             (SELECT COUNT(*) FROM manual_entry e JOIN assessment a ON a.id = e.assessment_id JOIN course k ON k.id = a.course_id WHERE k.class_id = :class) AS results,
             (SELECT COUNT(*) FROM attempt a JOIN test t ON t.id = a.test_id JOIN course k ON k.id = t.course_id WHERE k.class_id = :class) AS attempts,
             (SELECT COUNT(*) FROM class_teacher WHERE class_id = :class) AS teachers,
             (SELECT COUNT(*) FROM project_handout h JOIN assessment a ON a.id = h.assessment_id JOIN course k ON k.id = a.course_id WHERE k.class_id = :class) AS handouts,
             (SELECT COUNT(*) FROM project_run r JOIN assessment a ON a.id = r.assessment_id JOIN course k ON k.id = a.course_id WHERE k.class_id = :class AND r.ended_at IS NULL) AS running,
             (SELECT COUNT(*) || ':' || GROUP_CONCAT(label) FROM time_off WHERE class_id = :class) AS timeOff,
             (SELECT COUNT(*) || ':' || GROUP_CONCAT(label) FROM calendar_event WHERE class_id = :class) AS events,
             (SELECT COUNT(*) || ':' || GROUP_CONCAT(text) FROM plan_entry e JOIN course k ON k.id = e.course_id WHERE k.class_id = :class) AS plan,
             -- Not the curriculum: deleting the shared one takes it from every course, by design (\`curriculum\`).
             (SELECT GROUP_CONCAT(COALESCE(info_page, '-')) FROM course WHERE class_id = :class) AS infoPage,
             (SELECT COUNT(*) FROM course_lesson l JOIN course k ON k.id = l.course_id WHERE k.class_id = :class) AS lessons,
             (SELECT name FROM class WHERE id = :class) AS name`
        )
        .get({ class: fixture.foreign.klass.id });
    const before = { ...holdings() };
    const app = await serveModule(dbPath);
    try {
      const routes = registeredRoutes(app.router);
      assert.ok(routes.length > 80, `found ${routes.length} routes`);
      const unknown = routes.filter((route) => filled(route.path, fixture) === null);
      assert.deepEqual(unknown, [], "every parameter of every route can be filled in");
      // Reads first, then writes, so a write that wrongly went through cannot hide a read.
      const ordered = [...routes.filter((route) => route.method === "GET"), ...routes.filter((route) => route.method !== "GET")];
      const leaks = [];
      for (const route of ordered) {
        const { path: url, namesForeign } = filled(route.path, fixture);
        let answer;
        try {
          answer = await app.ask(url, "tdent", "teacher,student-images", {
            method: route.method,
            body: route.method === "GET" ? undefined : {},
            signal: AbortSignal.timeout(1500),
          });
        } catch (error) {
          // A stream that opened and stayed open: only the student's own may.
          if (error.name !== "TimeoutError") throw error;
          if (namesForeign || route.path !== "/api/my/events") leaks.push(`${route.method} ${url}: a stream opened`);
          continue;
        }
        if (namesForeign && ![403, 404].includes(answer.status)) leaks.push(`${route.method} ${url}: ${answer.status}`);
        if (answer.status < 300 && !fromTheDirectory(url) && markers.some((marker) => answer.text.includes(marker))) leaks.push(`${route.method} ${url}: names the foreign class`);
        assert.ok(answer.status < 500, `${route.method} ${url} failed: ${answer.text.slice(0, 300)}`);
      }
      // The pages and lists the bar's query names.
      for (const url of [
        `/tests?class=${fixture.foreign.klass.id}`,
        `/tests?course=${fixture.foreign.course.id}`,
        `/pool?course=${fixture.foreign.course.id}`,
        `/scale?course=${fixture.foreign.course.id}`,
        `/api/tests?class=${fixture.foreign.klass.id}`,
        `/api/tests?course=${fixture.foreign.course.id}`,
        `/api/pool/questions?course=${fixture.foreign.course.id}`,
        "/api/pool/questions?course=999999",
        `/api/course-lookup?class=9zzz&subject=FOREIGNSUBJ&year=2026%2F27`,
        `/api/photos/foreignkid`,
      ]) {
        const answer = await app.ask(url, "tdent", "teacher,student-images");
        if (![403, 404].includes(answer.status)) leaks.push(`GET ${url}: ${answer.status}`);
      }
      for (const url of [`/?year=${fixture.year.id}`, "/tests", `/api/tests?year=${fixture.year.id}`, `/api/years/${fixture.year.id}/classes`, `/api/pool/questions/${fixture.question.id}`]) {
        const answer = await app.ask(url, "tdent", "teacher");
        assert.equal(answer.status, 200, url);
        if (markers.some((marker) => answer.text.includes(marker))) leaks.push(`GET ${url}: names the foreign class`);
      }
      assert.deepEqual(leaks, [], "nothing of the foreign class reaches the teacher");

      // Nothing of the foreign class changed.
      assert.deepEqual({ ...holdings() }, before, "A write to another class: nothing is stored");

      // The own class is there for the same teacher, and the usage counts the foreign test without naming it.
      assert.equal((await app.ask(`/api/courses/${fixture.own.course.id}/gradebook?semester=ws`, "tdent", "teacher")).status, 200);
      const usage = (await app.ask(`/api/pool/questions/${fixture.question.id}`, "tdent", "teacher")).json;
      assert.deepEqual([usage.usage.length, usage.usesElsewhere, usage.uses], [1, 1, 2], "the question pool's usage list: one shown, one counted");
      const inOwnClass = await app.ask(`/api/pool/questions?course=${fixture.own.course.id}`, "tdent", "teacher");
      assert.equal(inOwnClass.status, 200);
      assert.match(inOwnClass.json.find((question) => question.id === fixture.question.id).usedInClassOn, /^\d{4}-\d{2}-\d{2}$/, "the own class's use is dated");
      const adminUsage = (await app.ask(`/api/pool/questions/${fixture.question.id}`, "boss", "teacher,admin")).json;
      assert.deepEqual([adminUsage.usage.length, adminUsage.usesElsewhere], [2, 0], "an admin sees every use");
    } finally {
      await app.close();
    }
  });

  test("the lists that carry a photo version carry it only for rows of a class the session sees", async () => {
    const dbPath = temporaryPath();
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const fixture = twoClasses(db);
    const app = await serveModule(dbPath);
    try {
      const { own } = fixture;
      const lists = [
        [`/api/classes/${own.klass.id}`, (json) => json.roster],
        [`/api/courses/${own.course.id}/gradebook?semester=ws`, (json) => [...json.students, ...json.left]],
        [`/api/courses/${own.course.id}/students/anna`, (json) => [json.student]],
        [`/api/sittings/${own.sitting.id}/live`, (json) => json.participants],
        [`/api/tests/${own.offline.id}/grades`, (json) => json.rows],
      ];
      for (const [url, rows] of lists) {
        const answer = await app.ask(url, "tdent", "teacher,student-images");
        assert.equal(answer.status, 200, url);
        const withPhoto = rows(answer.json).filter((row) => row && typeof row.photo === "string").map((row) => row.username);
        assert.ok(withPhoto.every((username) => username === "anna"), `${url}: only the own class's rows carry a photo (${withPhoto})`);
        assert.ok(!answer.text.includes("foreignkid"), `${url}: no row of the foreign class`);
      }
      assert.equal((await app.ask("/photos/anna", "tdent", "teacher,student-images")).status, 200, "the own class's photo is served");
      assert.equal((await app.ask("/photos/foreignkid", "tdent", "teacher,student-images")).status, 404, "the foreign class's is not");
      // The photo route serves by the helper the import asks too (photo-import-without-admin D2).
      db.prepare("UPDATE roster_entry SET left_at = ? WHERE username = 'anna'").run("2026-11-28T08:00:00.000Z");
      assert.equal((await app.ask("/photos/anna", "tdent", "teacher,student-images")).status, 200, "a roster entry marked as left still counts");
      assert.equal((await app.ask("/photos/foreignkid", "boss", "teacher,admin,student-images")).status, 200, "an admin is served every photo");
      assert.equal((await app.ask("/photos/anna", "nobodys", "teacher,student-images")).status, 404, "a teacher entered in no class is served none");
    } finally {
      await app.close();
    }
  });
});

describe("the routes of an attempt written question by question", () => {
  test("the steps are the student's own, opening again is for a teacher of the class, and no student submits by hand", async () => {
    const dbPath = temporaryPath();
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const { own, foreign } = twoClasses(db);
    const app = await serveModule(dbPath);
    try {
      const post = (url, as, role, body) => app.ask(url, as, role, { method: "POST", body });
      const closed = (sitting, student) => `/api/sittings/${sitting.id}/participants/${student}/closed`;
      const reopen = `/api/sittings/${own.sitting.id}/participants/anna/reopen`;
      const question = { question: own.testQuestion };
      assert.deepEqual((await app.ask(closed(own.sitting, "anna"), "tdent", "teacher")).json, { submitted: false, questions: [] });
      assert.equal((await post(reopen, "tdent", "teacher", question)).status, 409, "the question is still open");
      assert.equal((await post(`/api/attempts/${own.attempt}/submit`, "anna", "student", {})).status, 404, "no route submits by hand");
      assert.equal((await post(`/api/attempts/${own.attempt}/next`, "foreignkid", "student", { n: 1, tokens: [], later: false })).status, 404, "somebody else's attempt");
      for (const [as, role, status, sitting, student] of [
        ["anna", "student", 403, own.sitting, "anna"],
        ["tdent", "teacher", 404, foreign.sitting, "foreignkid"],
      ]) {
        assert.equal((await app.ask(closed(sitting, student), as, role)).status, status, `${as}: the list`);
        assert.equal((await post(`/api/sittings/${sitting.id}/participants/${student}/reopen`, as, role, question)).status, status, `${as}: opening again`);
      }
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM attempt_reopen").get().n, 0, "nothing was opened");
    } finally {
      await app.close();
    }
  });
});

describe("a course's lessons", () => {
  test("are set per lesson with their teachers by anyone who sees the class, shown with the class's in a test, and neither a stranger's nor a student's", async () => {
    const dbPath = temporaryPath();
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const { own, year } = twoClasses(db);
    enterTeacher(db, own.klass.id, "mhuber");
    const dbi = createCourse(db, own.klass.id, { subject: "DBI", language: "de" });
    const app = await serveModule(dbPath, { periods: "1=08:00-08:50,2=08:55-09:45" });
    const put = (as, [weekday, period], body, { course = own.course, roles = "teacher" } = {}) =>
      app.ask(`/api/courses/${course.id}/lessons/${weekday}/${period}`, as, roles, { method: "PUT", body });
    const brief = (lessons) => lessons.map((lesson) => [lesson.weekday, lesson.period, lesson.teachers.map((teacher) => teacher.name).join("+"), lesson.title, lesson.mine]);
    try {
      assert.equal((await put("tdent", [1, 2], { label: "POSE", teachers: ["tdent"] })).status, 200);
      const second = await put("mhuber", [1, 2], { label: "POSE", teachers: ["tdent", "mhuber"] });
      assert.deepEqual(brief(second.json.lessons), [[1, 2, "Huber Max+Dent Tina", "POSE", true]], "one lesson, both teachers");
      assert.equal((await put("tdent", [2, 1], { teachers: ["mhuber"] }, { course: dbi })).status, 200, "a colleague's lesson");
      const course = (await app.ask(`/api/courses/${own.course.id}`, "tdent", "teacher")).json;
      assert.deepEqual(brief(course.lessons), [[1, 2, "Huber Max+Dent Tina", "POSE", true]]);
      assert.deepEqual(course.classTeachers.map((teacher) => teacher.username).sort(), ["mhuber", "tdent"]);
      const test1 = (await app.ask(`/api/tests/${own.test.id}`, "tdent", "teacher")).json.course;
      assert.deepEqual(test1.lessons.map((lesson) => [lesson.weekday, lesson.period, lesson.username, lesson.title, lesson.mine]), [[1, 2, "mhuber", "POSE", false], [1, 2, "tdent", "POSE", true]]);
      assert.deepEqual(test1.classLessons.map((lesson) => [lesson.subject, lesson.weekday, lesson.period, lesson.mine]), [["DBI", 2, 1, false]]);
      assert.deepEqual([test1.startsOn, test1.endsOn], [year.startsOn, year.endsOn]);

      const refused = await put("tdent", [1, 7], { teachers: ["tdent"] });
      assert.equal(refused.status, 400);
      assert.match(refused.json.error, /7/);
      assert.equal((await put("tdent", [1, 1], { teachers: ["fremd"] })).status, 400, "a teacher outside the class");
      assert.equal((await put("tdent", [1, 1], { teachers: [] })).status, 400, "no teacher");
      assert.equal((await put("fremd", [1, 1], { teachers: ["fremd"] })).status, 404, "a class the teacher does not see");
      assert.equal((await put("anna", [1, 1], { teachers: ["tdent"] }, { roles: "student" })).status, 403, "a student");
      assert.equal((await app.ask(`/api/courses/${own.course.id}`, "anna", "student")).status, 403);
      assert.equal((await put("boss", [5, 1], { teachers: ["boss"] }, { roles: "teacher,admin" })).status, 400, "an admin not entered in the class, for themselves");
      assert.equal((await put("boss", [5, 1], { teachers: ["tdent"] }, { roles: "teacher,admin" })).status, 200, "and for a teacher of the class");
      const removed = await app.ask(`/api/courses/${own.course.id}/lessons/1/2`, "mhuber", "teacher", { method: "DELETE" });
      assert.equal(removed.status, 200);
      assert.deepEqual(brief(removed.json.lessons), [[5, 1, "Dent Tina", "WMC", false]]);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_lesson").get().n, 2);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_lesson_teacher").get().n, 2);
    } finally {
      await app.close();
    }
  });
});

describe("the class's teachers", () => {
  test("creating, renaming and deleting a class and its teachers are an admin's; an entry counts from the next request", async () => {
    const dbPath = temporaryPath();
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const app = await serveModule(dbPath);
    const teacher = (url, options) => app.ask(url, "amaier", "teacher", options);
    const admin = (url, options) => app.ask(url, "boss", "teacher,admin", options);
    try {
      assert.equal((await teacher(`/api/years/${year.id}/classes`, { method: "POST", body: { name: "4bhif" } })).status, 403, "A teacher tries to create a class");
      assert.equal(listClasses(db, year.id).length, 0, "no class is created");
      const created = await admin(`/api/years/${year.id}/classes`, { method: "POST", body: { name: "4bhif", students: ["anna"], teachers: ["mhuber"] } });
      assert.equal(created.status, 200, created.text);
      const classId = created.json.id;
      assert.deepEqual(created.json.teachers.map((entry) => entry.username), ["mhuber"], "the teachers ticked on creation are entered");
      assert.equal((await teacher(`/api/classes/${classId}`)).status, 404, "a teacher not entered does not see it");
      assert.deepEqual((await teacher(`/api/years/${year.id}/classes`)).json, [], "nor in the year's list");

      for (const [method, url, body] of [
        ["POST", `/api/classes/${classId}/teachers`, { username: "amaier" }],
        ["DELETE", `/api/classes/${classId}/teachers/mhuber`, undefined],
        ["PUT", `/api/classes/${classId}`, { name: "4chif" }],
        ["DELETE", `/api/classes/${classId}`, undefined],
        ["GET", "/api/directory/teachers", undefined],
        ["GET", `/api/years/${year.id}/next-classes`, undefined],
        ["POST", `/api/years/${year.id}/next-classes`, { from: classId }],
      ]) {
        assert.equal((await teacher(url, { method, body })).status, 403, `A teacher tries ${method} ${url}`);
      }
      enterTeacher(db, classId, "amaier");
      assert.equal((await teacher(`/api/classes/${classId}`)).status, 200, "an entered teacher sees it with the next request");
      for (const [method, url, body] of [
        ["POST", `/api/classes/${classId}/teachers`, { username: "tdent" }],
        ["PUT", `/api/classes/${classId}`, { name: "4chif" }],
        ["DELETE", `/api/classes/${classId}`, undefined],
      ]) {
        assert.equal((await teacher(url, { method, body })).status, 403, `An entered teacher tries ${method} ${url}`);
      }
      assert.equal(getClass(db, classId).name, "4bhif", "the class keeps its name");

      assert.equal((await admin(`/api/classes/${classId}/teachers`, { method: "POST", body: { username: "anna" } })).status, 400, "A student is entered as a teacher");
      assert.equal((await admin(`/api/classes/${classId}/teachers`, { method: "POST", body: { username: "nobody" } })).status, 400, "a username the directory does not hold");
      const entered = await admin(`/api/classes/${classId}/teachers`, { method: "POST", body: { username: "TDent" } });
      assert.equal(entered.status, 200, entered.text);
      assert.deepEqual(entered.json.map((entry) => [entry.username, entry.familyName]), [["tdent", "Dent"], ["mhuber", "Huber"], ["amaier", "Maier"]], "by family name");
      assert.deepEqual((await teacher(`/api/classes/${classId}`)).json.teachers.map((entry) => entry.username), ["tdent", "mhuber", "amaier"], "the class page lists its teachers for every teacher of it");
      const picker = (await admin("/api/directory/teachers")).json;
      assert.deepEqual(picker.teachers.map((entry) => entry.username), ["tdent", "fremd", "mhuber", "amaier"], "the picker offers the directory's teachers, no student");

      assert.equal((await admin(`/api/classes/${classId}/teachers/amaier`, { method: "DELETE" })).status, 200);
      assert.equal((await teacher(`/api/classes/${classId}`)).status, 404, "A teacher is removed: their next request does not see it");
      assert.equal((await admin(`/api/classes/${classId}/teachers/amaier`, { method: "DELETE" })).status, 404, "removing one not entered");

      const renamed = await admin(`/api/classes/${classId}`, { method: "PUT", body: { name: "4chif" } });
      assert.equal(renamed.status, 200);
      assert.equal(getClass(db, classId).teachers.length, 2, "renaming changes no teacher entry");
      assert.equal((await admin(`/api/classes/${classId}`, { method: "DELETE" })).status, 200, "an admin deletes the empty class");
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_teacher WHERE class_id = ?").get(classId).n, 0, "its teacher entries went with it");
    } finally {
      await app.close();
    }
  });

  test("an admin sees every class, those without teachers first and marked by their count; a teacher sees no count", async () => {
    const dbPath = temporaryPath();
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const [a, b, c] = ["3ahif", "4bhif", "5chif"].map((name) => createClass(db, year.id, { name }));
    enterTeacher(db, b.id, "tdent");
    enterTeacher(db, b.id, "amaier");
    const app = await serveModule(dbPath);
    try {
      const overview = (await app.ask(`/api/years/${year.id}/classes`, "boss", "teacher,admin")).json;
      assert.deepEqual(overview.map((klass) => [klass.name, klass.teacherCount]), [["3ahif", 0], ["5chif", 0], ["4bhif", 2]], "After the migration: the classes without teachers first");
      assert.equal((await app.ask(`/api/classes/${a.id}`, "boss", "teacher,admin")).status, 200, "An admin opens a class without teachers");
      const own = (await app.ask(`/api/years/${year.id}/classes`, "tdent", "teacher")).json;
      assert.deepEqual(own.map((klass) => klass.name), ["4bhif"], "The overview of a school year: only the teacher's classes");
      assert.ok(!("teacherCount" in own[0]), "no count for a teacher");
      assert.equal((await app.ask(`/api/classes/${c.id}`, "tdent", "teacher")).status, 404);
    } finally {
      await app.close();
    }
  });

  test("the year change offers last year's teachers ticked and enters only the confirmed ones; a closed year keeps its list editable", async () => {
    const dbPath = temporaryPath();
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const last = createYear(db, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-03" });
    const old = createClass(db, last.id, { name: "3ahif", students: [{ username: "anna" }] });
    enterTeacher(db, old.id, "amaier");
    enterTeacher(db, old.id, "mhuber");
    const next = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    setCurrentYear(db, next.id);
    const app = await serveModule(dbPath);
    const admin = (url, options) => app.ask(url, "boss", "teacher,admin", options);
    try {
      const proposal = (await admin(`/api/years/${next.id}/next-classes`)).json;
      const offered = proposal.classes.find((entry) => entry.from.name === "3ahif");
      assert.equal(offered.name, "4ahif");
      assert.deepEqual(
        offered.teachers.map((entry) => [entry.username, entry.lastYear]),
        [["mhuber", true], ["amaier", true], ["tdent", false], ["fremd", false]],
        "last year's teachers ticked, the directory's other teachers beside them"
      );
      const created = await admin(`/api/years/${next.id}/next-classes`, { method: "POST", body: { from: old.id, students: ["anna"], teachers: ["amaier"] } });
      assert.equal(created.status, 200, created.text);
      assert.deepEqual(getClass(db, created.json.id).teachers.map((entry) => entry.username), ["amaier"], "Carrying the teachers over: only the confirmed one");
      assert.deepEqual(getClass(db, old.id).teachers.map((entry) => entry.username).sort(), ["amaier", "mhuber"], "last year's class keeps both");

      closeYear(db, last.id);
      const roster = getClass(db, old.id).roster;
      const entered = await admin(`/api/classes/${old.id}/teachers`, { method: "POST", body: { username: "tdent" } });
      assert.equal(entered.status, 200, `Entering a teacher in a closed year: ${entered.text}`);
      const seen = await app.ask(`/api/classes/${old.id}`, "tdent", "teacher");
      assert.equal(seen.status, 200, "tdent sees the closed year's class");
      assert.deepEqual(seen.json.roster.map((entry) => [entry.username, entry.leftAt]), roster.map((entry) => [entry.username, entry.leftAt]), "and nothing of the year changed");
      assert.equal((await app.ask(`/api/classes/${old.id}/roster`, "tdent", "teacher", { method: "POST", body: { username: "ben" } })).status, 409, "the year's roster stays read-only");
      assert.equal((await admin(`/api/classes/${old.id}/teachers/mhuber`, { method: "DELETE" })).status, 200, "removing in a closed year");
      const triggers = db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'class_teacher'").all();
      assert.deepEqual(triggers, [], "the teachers' list has no closed-year trigger");
    } finally {
      await app.close();
    }
  });

  test("removing a teacher closes their open live view of the class", async () => {
    const dbPath = temporaryPath();
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const fixture = twoClasses(db);
    const app = await serveModule(dbPath);
    try {
      const controller = new AbortController();
      const response = await app.raw(`${app.base}/api/sittings/${fixture.own.sitting.id}/events`, { headers: { "X-As": "tdent", "X-Role": "teacher" }, signal: controller.signal });
      assert.equal(response.status, 200);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let received = "";
      const until = async (pattern) => {
        while (!pattern.test(received)) {
          const { value, done } = await reader.read();
          if (done) return false;
          received += decoder.decode(value);
        }
        return true;
      };
      assert.ok(await until(/event: snapshot/), "the live view opened");
      // Another teacher's removal and another class's do not close it.
      enterTeacher(db, fixture.own.klass.id, "amaier");
      assert.equal((await app.ask(`/api/classes/${fixture.own.klass.id}/teachers/amaier`, "boss", "teacher,admin", { method: "DELETE" })).status, 200);
      assert.equal((await app.ask(`/api/classes/${fixture.foreign.klass.id}/teachers/fremd`, "boss", "teacher,admin", { method: "DELETE" })).status, 200);
      assert.equal((await app.ask(`/api/classes/${fixture.own.klass.id}/teachers/tdent`, "boss", "teacher,admin", { method: "DELETE" })).status, 200);
      const timeout = setTimeout(() => controller.abort(), 5000);
      assert.ok(await until(/event: refused/), `the stream is refused: ${received}`);
      assert.equal(received.match(/event: refused/g).length, 1, "once, for the teacher's own removal");
      const { done } = await reader.read();
      clearTimeout(timeout);
      assert.equal(done, true, "and ends");
      assert.equal((await app.ask(`/api/sittings/${fixture.own.sitting.id}/events`, "tdent", "teacher", { signal: AbortSignal.timeout(1500) })).status, 404, "reconnecting is not found");
    } finally {
      await app.close();
    }
  });
});
