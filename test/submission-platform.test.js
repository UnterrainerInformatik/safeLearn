/**
 * The submission platform (`submission-platform`), unit by unit: the
 * migration that adds the course binding and the column's assignment, the
 * Classroom 50 adapter against a fake GitHub (binding check, creating with
 * and without a template, the slug, concurrent writes, foreign fields, an
 * unknown schema, adopting an entry whose answer was lost, the token never
 * shown), and the service around it (failure and retry, following a rename
 * and a redate, `REPO_LINK`, copying, an unbound course, no platform, the
 * student's homework), and the submission window (`submission-close`):
 * the adapter's close and reopen, the events that close and open it, the
 * teacher's switch over the routes and MCP.
 *
 * No browser, no login, no network: every database lives in a temporary
 * directory, and GitHub is `test/fake-github.js`, an HTTP server in this
 * process. Live Classroom 50 is never touched.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, afterEach, before, beforeEach, describe, mock, test } from "node:test";

import {
  addToRoster,
  asRefusal,
  closeYear,
  ConflictError,
  copyCourse,
  createClass,
  createCourse,
  createNextClass,
  createYear,
  InvalidInputError,
  removeFromRoster,
  setCurrentYear,
} from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { createColumn, getColumn, updateColumn } from "../exam/gradebook.js";
import { addProjectHandout, endProject, getProject, projectVariablesFor, setProjectVariables, startProject } from "../exam/projects.js";
import { getTest, setTestVariables, updateTest, variablesFor } from "../exam/tests.js";
import { configurePlatform, platform, setPlatform } from "../exam/submission-platform/index.js";
import { acceptLink, availableSlug, deriveSlug, dueFields, slugBudget } from "../exam/submission-platform/classroom50.js";
import {
  bindCourse,
  copyProjectWithAssignment,
  courseBinding,
  createAssignment,
  createColumnWithAssignment,
  createOfflineTestWithAssignment,
  flushAssignments,
  retryAssignment,
  scheduleWindowSweep,
  setAssignmentClosed,
  slugLeftBehind,
  sweepWindows,
  unbindCourse,
} from "../exam/submissions.js";
import { scanFiles } from "../obsidian.js";
import { homeworkOf } from "../exam/homework.js";
import { init } from "../exam/index.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { ToolRefusal } from "../middlewares/mcp/errors.js";
import { enterTeacher } from "./exam-fixtures.js";
import { startFakeGitHub } from "./fake-github.js";
import express from "express";

const temporaryDirs = [];
const openDatabases = [];
const originalLog = console.log;
let corpus;
let github;

const org = "2627-WMC";
const year2026 = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const year2027 = { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" };
const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };

before(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-submission-corpus-"));
  const write = (relative, content) => {
    fs.mkdirSync(path.dirname(path.join(corpus, relative)), { recursive: true });
    fs.writeFileSync(path.join(corpus, relative), content);
  };
  write("WMC/Webshop.md", "@@@ teacher\n# Webshop %%var CLASS%%\nRepository: %%var REPO_LINK%%\n");
  write("WMC/Test.md", "@@@ teacher\n# Test %%var CLASS%%\nRepository: %%var REPO_LINK%%\n");
  console.log = () => {};
  try {
    await scanFiles("md/", corpus);
  } finally {
    console.log = originalLog;
  }
});

after(() => fs.rmSync(corpus, { recursive: true, force: true }));

beforeEach(async () => {
  github = await startFakeGitHub();
  github.addClassroom(org, "4ahif");
  configurePlatform({ SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: github.token, CLASSROOM50_API_URL: github.url }, { log: { warn: () => {} } });
});

afterEach(async () => {
  mock.timers.reset();
  setPlatform(null);
  await github.close();
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-submission-"));
  temporaryDirs.push(dir);
  return path.join(dir, "exam.sqlite");
}

/** 2026/27 with 4ahif (students anna, ben), its course WMC and, unless `bound` is false, its binding to 2627-WMC / 4ahif. */
async function seeded({ bound = true } = {}) {
  const { db } = openDatabase(temporaryPath());
  openDatabases.push(db);
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }, { username: "ben" }] });
  const course = createCourse(db, klass.id, { subject: "WMC", weights });
  if (bound) await bindCourse(db, course.id, { org, classroom: "4ahif" });
  return { db, year, klass, course };
}

const entries = (classroom = "4ahif") => github.assignments(org, classroom).assignments;
const refusalKey = async (promise) => {
  try {
    await promise;
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};

describe("the migration to the submission platform", () => {
  test("existing courses are unbound and existing columns have no assignment; a closed year refuses every write", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 34));
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4ahif" });
    const course = createCourse(db, klass.id, { subject: "WMC", weights });
    const homework = createColumn(db, course.id, { kind: "homework", name: "HÜ 1", date: "2026-10-01" });
    assert.deepEqual(migrate(db, dbPath, readMigrations().slice(0, 35)), { from: 34, to: 35 });
    assert.equal(courseBinding(db, course.id), null, "unbound");
    assert.equal(getColumn(db, homework.id).assignment, null, "no assignment");

    const binding = JSON.stringify({ org, classroom: "4ahif" });
    db.prepare("INSERT INTO course_platform (course_id, platform, binding, updated_at) VALUES (?, 'classroom50', ?, 'x')").run(course.id, binding);
    db.prepare("INSERT INTO submission_assignment (assessment_id, platform, binding, state, created_at, updated_at) VALUES (?, 'classroom50', ?, 'failed', 'x', 'x')").run(homework.id, binding);
    setCurrentYear(db, createYear(db, year2027).id);
    closeYear(db, year.id, "2027-08-01");
    const closed = (fn) => assert.throws(() => {
      try {
        fn();
      } catch (error) {
        throw asRefusal(error);
      }
    }, (error) => error instanceof ConflictError && error.key === "exam.errors.years.closed");
    closed(() => db.prepare("UPDATE course_platform SET binding = binding").run());
    closed(() => db.prepare("DELETE FROM course_platform").run());
    closed(() => db.prepare("UPDATE submission_assignment SET state = 'pending'").run());
    closed(() => db.prepare("DELETE FROM submission_assignment").run());
    assert.throws(() => db.prepare("UPDATE submission_assignment SET state = 'created'").run(), /CHECK|closed/, "a created row needs a slug and a link");
  });

  test("the next school year's class, a copied course and a new course start unbound", async () => {
    const { db, klass, course } = await seeded();
    assert.equal(courseBinding(db, course.id).classroom, "4ahif");
    const next = createYear(db, year2027);
    const fifth = createNextClass(db, next.id, { from: klass.id, students: [{ username: "anna" }], courseIds: [course.id] });
    assert.equal(courseBinding(db, fifth.courses[0].id), null, "next year's WMC");
    assert.equal(courseBinding(db, copyCourse(db, course.id, createClass(db, next.id, { name: "4bhif" }).id).id), null, "a copy");
    assert.equal(courseBinding(db, createCourse(db, klass.id, { subject: "POS", weights }).id), null, "a new course");
  });
});

describe("the Classroom 50 adapter", () => {
  test("checks a binding: found, a misspelt classroom, an unknown org, an archived classroom, a refused token", async () => {
    const adapter = platform();
    assert.deepEqual(await adapter.checkBinding({ org, classroom: " 4AHIF " }), { org, classroom: "4ahif", name: "4AHIF" });
    const missing = await adapter.checkBinding({ org, classroom: "4ahfi" }).catch((error) => error);
    assert.equal(missing.key, "exam.errors.submission.classroomNotFound");
    assert.equal(missing.field, "classroom");
    assert.equal((await adapter.checkBinding({ org: "nobody", classroom: "4ahif" }).catch((error) => error)).field, "org");
    github.addClassroom(org, "old", { active: false });
    assert.equal((await adapter.checkBinding({ org, classroom: "old" }).catch((error) => error)).key, "exam.errors.submission.classroomArchived");
    assert.equal((await adapter.checkBinding({ org, classroom: "x" }).catch((error) => error)).key, "exam.errors.submission.classroomFormat");

    const warnings = [];
    configurePlatform({ SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: "ghp_wrong-secret-token", CLASSROOM50_API_URL: github.url }, { log: { warn: (line) => warnings.push(line) } });
    const refused = await platform().checkBinding({ org, classroom: "4ahif" }).catch((error) => error);
    assert.equal(refused.key, "exam.errors.submission.tokenRefused");
    assert.deepEqual(refused.params, { name: "CLASSROOM50_TOKEN" });
    assert.doesNotMatch(`${refused.message} ${JSON.stringify(refused.params)} ${warnings.join(" ")}`, /wrong-secret/);
    configurePlatform({ SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_API_URL: github.url });
    assert.equal((await platform().checkBinding({ org, classroom: "4ahif" }).catch((error) => error)).key, "exam.errors.submission.tokenMissing");
    assert.equal(configurePlatform({ SUBMISSION_PLATFORM: "moodle" }, { log: { warn: () => {} } }), null, "an unknown platform is none");
    assert.equal(configurePlatform({}), null);
  });

  test("creates an individual, unlisted assignment without a template, due 23:59 in Vienna, and its link", async () => {
    const answer = await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "Web Shop", date: "2027-01-20", marker: "safeLearn #7", fallbackSlug: "project-7" });
    assert.deepEqual(answer, { slug: "web-shop", created: true, acceptLink: `https://classroom50.org/${org}/4ahif/assignments/web-shop/accept` });
    const file = github.assignments(org, "4ahif");
    assert.equal(file.schema, "classroom50/assignments/v1");
    assert.deepEqual(file.assignments, [
      {
        slug: "web-shop",
        name: "Web Shop",
        description: "safeLearn #7",
        due: "2027-01-20T22:59:00Z",
        due_meta: { input: "2027-01-20T23:59:00", zone: "Europe/Vienna", offset: "+01:00", source: "auto-detected" },
        mode: "individual",
        autograder: "default",
        feedback_pr: false,
        empty_repo: true,
        grading: { mode: "off" },
      },
    ]);
    assert.ok(!("available_from" in file.assignments[0]), "unlisted");
    assert.match(github.files.get(`${org}/classroom50/4ahif/assignments.json`).message, /^\[Classroom 50\] assignment: add web-shop in 4ahif/);
    assert.equal(dueFields("2027-06-20").due, "2027-06-20T21:59:00Z", "summer time");
    github.addClassroom(org, "4bhif", { secret: "s3cr/et" });
    assert.equal(acceptLink({ org, classroom: "4bhif" }, "x1", "s3cr/et"), `https://classroom50.org/${org}/4bhif/assignments/x1/accept?k=s3cr%2Fet`);
    const keyed = await platform().upsertAssignment({ org, classroom: "4bhif" }, { slug: null, name: "HÜ 4", date: "2027-01-20", marker: "safeLearn #8", fallbackSlug: "homework-8" });
    assert.equal(keyed.acceptLink, `https://classroom50.org/${org}/4bhif/assignments/hue-4/accept?k=s3cr%2Fet`);
  });

  test("a private template of the org is granted to the classroom's teams; a template not marked as one is refused", async () => {
    github.repos.set(`${org}/webshop-start`, { private: true, is_template: true, default_branch: "main", size: 5, fork: false });
    github.repos.set("htl-leonding/webshop-start", { private: false, is_template: false, default_branch: "main", size: 5 });
    const answer = await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "Web Shop", date: "2027-01-20", template: `https://github.com/${org}/webshop-start`, marker: "safeLearn #7", fallbackSlug: "project-7" });
    const entry = entries().find((candidate) => candidate.slug === answer.slug);
    assert.deepEqual(entry.template, { owner: org, repo: "webshop-start", branch: "main" });
    assert.equal(entry.no_autograder, true);
    assert.ok(!("empty_repo" in entry));
    for (const team of ["classroom50-4ahif", "classroom50-4ahif-hta", "classroom50-4ahif-ta"]) assert.ok(github.grants.get(`${org}/${team}`)?.has(`${org}/webshop-start`), team);
    const refused = await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "Other", date: "2027-01-20", template: "htl-leonding/webshop-start", marker: "safeLearn #9", fallbackSlug: "project-9" }).catch((error) => error);
    assert.equal(refused.key, "exam.errors.submission.templateNotTemplate");
    assert.equal(refused.field, "template");
    assert.equal(entries().length, 1, "nothing written");
  });

  test("derives the slug: umlauts, ß, diacritics, runs, the length budget, a taken slug, a reserved one, the fallback", async () => {
    assert.equal(deriveSlug("Übung 3: Größen & Einheiten"), "uebung-3-groessen-einheiten");
    assert.equal(deriveSlug("Café — Crème brûlée"), "cafe-creme-brulee");
    assert.equal(deriveSlug("!!!"), null);
    assert.equal(slugBudget("4ahif"), 54);
    assert.equal(deriveSlug("a".repeat(30) + " " + "b".repeat(40), slugBudget("4ahif")), `${"a".repeat(30)}-${"b".repeat(23)}`);
    const taken = [{ slug: "web-shop" }, { slug: "Web-Shop-2" }, { slug: "x", renamed_from: "web-shop-3" }];
    assert.equal(availableSlug(taken, "web-shop", 54), "web-shop-4");
    github.writeAssignments(org, "4ahif", { schema: "classroom50/assignments/v1", assignments: [{ slug: "web-shop", name: "Web Shop", mode: "individual", autograder: "default" }] });
    assert.equal((await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "Web Shop", date: "2027-01-20", marker: "safeLearn #7", fallbackSlug: "project-7" })).slug, "web-shop-2");
    assert.equal((await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "???", date: "2027-01-20", marker: "safeLearn #12", fallbackSlug: "homework-12" })).slug, "homework-12");
  });

  test("a concurrent write is kept: the stale write reads again and both assignments exist", async () => {
    let once = true;
    github.hooks.beforePut = async () => {
      if (!once) return;
      once = false;
      const file = github.assignments(org, "4ahif");
      file.assignments.push({ slug: "from-the-web", name: "From the web", mode: "individual", autograder: "default" });
      github.writeAssignments(org, "4ahif", file);
    };
    await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "Web Shop", date: "2027-01-20", marker: "safeLearn #7", fallbackSlug: "project-7" });
    assert.deepEqual(entries().map((entry) => entry.slug), ["from-the-web", "web-shop"]);
  });

  test("an update changes only name and due: foreign fields and entries stay as they were", async () => {
    const foreign = { slug: "other", name: "Other", mode: "individual", autograder: "default", zzz_unknown: { kept: [1, 2] } };
    const own = {
      slug: "web-shop", name: "Web Shop", description: "safeLearn #7", due: "2027-01-20T22:59:00Z",
      due_meta: { input: "2027-01-20T23:59:00", zone: "Europe/Vienna", offset: "+01:00", source: "auto-detected" },
      mode: "individual", autograder: "default", tests: [{ name: "t" }], locked: true, pass_threshold: 60, custom_field: "x",
    };
    github.writeAssignments(org, "4ahif", { schema: "classroom50/assignments/v1", assignments: [foreign, own] });
    const answer = await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: "web-shop", name: "Online Shop", date: "2027-01-27", template: "ignored/on-update", marker: "safeLearn #7", fallbackSlug: "project-7" });
    assert.equal(answer.slug, "web-shop");
    const [first, second] = entries();
    assert.deepEqual(first, foreign);
    assert.deepEqual(second, { ...own, name: "Online Shop", due: "2027-01-27T22:59:00Z", due_meta: { ...own.due_meta, input: "2027-01-27T23:59:00" } });
  });

  test("an unknown schema is refused and the file stays untouched; an entry whose answer was lost is adopted, not doubled", async () => {
    github.writeAssignments(org, "4ahif", { schema: "classroom50/assignments/v2", assignments: [] });
    const before = github.files.get(`${org}/classroom50/4ahif/assignments.json`).text;
    assert.equal(await refusalKey(platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "X", date: "2027-01-20", marker: "safeLearn #1", fallbackSlug: "homework-1" })), "exam.errors.submission.schemaUnknown");
    assert.equal(github.files.get(`${org}/classroom50/4ahif/assignments.json`).text, before);

    github.addClassroom(org, "4ahif");
    await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "HÜ 4", date: "2027-01-20", marker: "safeLearn #3", fallbackSlug: "homework-3" });
    const again = await platform().upsertAssignment({ org, classroom: "4ahif" }, { slug: null, name: "HÜ 4", date: "2027-01-22", marker: "safeLearn #3", fallbackSlug: "homework-3" });
    assert.deepEqual([again.slug, again.created], ["hue-4", false]);
    assert.equal(entries().length, 1);
    assert.equal(entries()[0].due, "2027-01-22T22:59:00Z");
  });
});

describe("the assignment service", () => {
  test("a homework in a bound course gets its assignment by default; a project can opt out; an unbound course offers nothing", async () => {
    const { db, course, klass } = await seeded();
    const homework = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 4", date: "2027-01-22" });
    assert.equal(homework.assignment.state, "created");
    assert.equal(homework.assignment.acceptLink, `https://classroom50.org/${org}/4ahif/assignments/hue-4/accept`);
    assert.equal(getColumn(db, homework.id).assignment.slug, "hue-4");
    const project = await createColumnWithAssignment(db, course.id, { kind: "project", name: "Webshop", date: "2027-01-20", assignment: false });
    assert.equal(project.assignment, null);
    assert.equal(getColumn(db, project.id).assignment, null);
    assert.equal(await refusalKey(createColumnWithAssignment(db, course.id, { kind: "presentation", name: "Talk", date: "2027-01-20", assignment: true })), "exam.errors.submission.kindTakesNone");
    const talk = await createColumnWithAssignment(db, course.id, { kind: "presentation", name: "Talk", date: "2027-01-20" });
    assert.equal(talk.assignment, null, "a presentation takes none");

    const pos = createCourse(db, klass.id, { subject: "POS", weights });
    const unbound = await createColumnWithAssignment(db, pos.id, { kind: "homework", name: "HÜ 1", date: "2027-01-22" });
    assert.equal(getColumn(db, unbound.id).assignment, null);
    assert.equal(await refusalKey(createColumnWithAssignment(db, pos.id, { kind: "homework", name: "HÜ 2", date: "2027-01-22", assignment: true })), "exam.errors.submission.notBound");
    assert.equal(entries().length, 1, "only HÜ 4 went to Classroom 50");
    assert.equal(slugLeftBehind(db, homework.id), "hue-4");
  });

  test("a failure keeps the column and shows the reason; a retry creates exactly one assignment", async () => {
    const { db, course } = await seeded();
    github.hooks.unreachable = true;
    const homework = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 4", date: "2027-01-22" });
    assert.equal(homework.assignment.state, "failed");
    assert.equal(homework.assignment.error.key, "exam.errors.submission.unreachable");
    assert.equal(getColumn(db, homework.id).name, "HÜ 4", "the column is there");
    github.hooks.unreachable = false;
    assert.equal((await retryAssignment(db, homework.id)).state, "created");
    assert.equal((await retryAssignment(db, homework.id)).state, "created");
    assert.equal(entries().length, 1, "one assignment");
    assert.equal(await refusalKey(createAssignment(db, homework.id)), "exam.errors.submission.exists");

    github.hooks.fail = 401;
    const later = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 5", date: "2027-01-29" });
    assert.equal(later.assignment.error.key, "exam.errors.submission.tokenRefused");
    assert.doesNotMatch(JSON.stringify(later.assignment), new RegExp(github.token));
  });

  test("a rename and a redate update name and due, the slug stays; a failed update is out of date with its reason", async () => {
    const { db, course } = await seeded();
    const project = await createColumnWithAssignment(db, course.id, { kind: "project", name: "Web Shop", date: "2027-01-20" });
    updateColumn(db, project.id, { name: "Online Shop", date: "2027-01-27" });
    assert.equal(getColumn(db, project.id).assignment.state, "stale");
    await flushAssignments(db);
    assert.equal(getColumn(db, project.id).assignment.state, "created");
    assert.deepEqual([entries()[0].slug, entries()[0].name, entries()[0].due], ["web-shop", "Online Shop", "2027-01-27T22:59:00Z"]);

    github.hooks.fail = 503;
    updateColumn(db, project.id, { date: "2027-02-03" });
    await flushAssignments(db);
    const stale = getColumn(db, project.id).assignment;
    assert.deepEqual([stale.state, stale.error.key, stale.acceptLink !== null], ["stale", "exam.errors.submission.githubFailed", true]);
    github.hooks.fail = null;
    await flushAssignments(db);
    assert.equal(getColumn(db, project.id).assignment.state, "stale", "a failed update waits for its retry");
    assert.equal((await retryAssignment(db, project.id)).state, "created");
    assert.equal(entries()[0].due, "2027-02-03T22:59:00Z");
    assert.equal(entries().length, 1);
  });

  test("a homework's assignment is named HW - unless its name says so, its description starts with what it is, and an older one learns both", async () => {
    const { db, course } = await seeded();
    const plain = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "Quarkus First Backend 2 (REST)", date: "2027-01-22" });
    const named = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "hw2 - Diagrams 3", date: "2027-01-22" });
    const project = await createColumnWithAssignment(db, course.id, { kind: "project", name: "Web Shop", date: "2027-01-20" });
    const of = (slug) => entries().find((entry) => entry.slug === slug);
    assert.equal(plain.assignment.slug, "hw-quarkus-first-backend-2-rest");
    assert.equal(of("hw-quarkus-first-backend-2-rest").name, "HW - Quarkus First Backend 2 (REST)");
    assert.match(of("hw-quarkus-first-backend-2-rest").description, new RegExp(`^safeLearn / Homework "Quarkus First Backend 2 \\(REST\\)" · 4ahif \\S+ · created .* · #${plain.id}$`));
    assert.deepEqual([named.assignment.slug, of(named.assignment.slug).name], ["hw2-diagrams-3", "hw2 - Diagrams 3"], "a name that says homework stays");
    const german = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ Abgabe", date: "2027-01-22" });
    assert.equal(german.assignment.slug, "hue-abgabe", "HÜ says homework as well");
    assert.equal(of(project.assignment.slug).name, "Web Shop", "a project keeps its name");

    // An entry written before: the column's bare name and the older description.
    const file = structuredClone(github.assignments(org, "4ahif"));
    const older = file.assignments.find((entry) => entry.slug === plain.assignment.slug);
    Object.assign(older, { name: "Quarkus First Backend 2 (REST)", description: `safeLearn / created on 2026-12-14 · 4ahif WMC · Homework "Quarkus First Backend 2 (REST)" · #${plain.id}` });
    github.writeAssignments(org, "4ahif", file);
    updateColumn(db, plain.id, { date: "2027-01-29" });
    await flushAssignments(db);
    const learnt = of("hw-quarkus-first-backend-2-rest");
    assert.equal(learnt.name, "HW - Quarkus First Backend 2 (REST)");
    assert.match(learnt.description, /^safeLearn \/ Homework "Quarkus First Backend 2 \(REST\)"/);
    assert.equal(entries().length, 4, "renamed in place, the slug stays");
  });

  test("REPO_LINK is the accept link while the assignment exists, read-only; the teacher's value comes back without it", async () => {
    const { db, course } = await seeded();
    const project = createColumn(db, course.id, { kind: "project", name: "Web Shop", date: "2027-01-20" });
    addProjectHandout(db, project.id, "WMC/Webshop.md");
    setProjectVariables(db, project.id, { REPO_LINK: "https://example.org/by-hand" });
    await createAssignment(db, project.id, {});
    const link = `https://classroom50.org/${org}/4ahif/assignments/web-shop/accept`;
    assert.deepEqual(getProject(db, project.id).variables.find((variable) => variable.name === "REPO_LINK"), { name: "REPO_LINK", value: link, auto: true, missing: false });
    assert.equal(projectVariablesFor(db, project.id).REPO_LINK, link);
    assert.throws(() => setProjectVariables(db, project.id, { REPO_LINK: "x" }), InvalidInputError);
    setPlatform(null);
    assert.equal(projectVariablesFor(db, project.id).REPO_LINK, "https://example.org/by-hand", "without a platform the teacher's value");
    assert.equal(getProject(db, project.id).assignment, undefined, "and no assignment field");

    configurePlatform({ SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: github.token, CLASSROOM50_API_URL: github.url });
    const test = await createOfflineTestWithAssignment(db, course.id, { name: "Test 1", durationMinutes: 50, gradebookKind: "test", handoutA: "WMC/Test.md" });
    assert.equal(test.assignment.slug, "test-1");
    assert.equal(variablesFor(db, test.id).REPO_LINK, `https://classroom50.org/${org}/4ahif/assignments/test-1/accept`);
    assert.equal(getTest(db, test.id).variables.find((variable) => variable.name === "REPO_LINK").auto, true);
    assert.throws(() => setTestVariables(db, test.id, { REPO_LINK: "x" }), InvalidInputError);
    updateTest(db, test.id, { name: "Test 1 (WMC)" });
    await flushAssignments(db);
    assert.equal(entries().find((entry) => entry.slug === "test-1").name, "Test 1 (WMC)", "the offline test's name renames it");
  });

  test("a copy gets its own assignment in the target's classroom with the source's template; the source stays", async () => {
    const { db, course, year } = await seeded();
    github.repos.set(`${org}/webshop-start`, { private: false, is_template: true, default_branch: "main", size: 5 });
    github.addClassroom(org, "4bhif");
    const source = await createColumnWithAssignment(db, course.id, { kind: "project", name: "Web Shop", date: "2027-01-20", template: `${org}/webshop-start` });
    const other = createClass(db, year.id, { name: "4bhif" });
    const target = createCourse(db, other.id, { subject: "WMC", weights });
    await bindCourse(db, target.id, { org, classroom: "4bhif" });
    const copy = await copyProjectWithAssignment(db, source.id, target.id, { date: "2027-01-21" });
    assert.equal(copy.assignment.state, "created");
    assert.deepEqual(entries("4bhif")[0].template, { owner: org, repo: "webshop-start", branch: "main" });
    assert.equal(getColumn(db, source.id).assignment.acceptLink, `https://classroom50.org/${org}/4ahif/assignments/web-shop/accept`);
    assert.equal(entries("4ahif").length, 1);
    const plain = await copyProjectWithAssignment(db, source.id, target.id, { date: "2027-01-22", assignment: false });
    assert.equal(plain.assignment, null);
  });

  test("binding refuses a misspelt classroom at its field and keeps the old binding; removing keeps the assignments", async () => {
    const { db, course } = await seeded();
    const refused = await bindCourse(db, course.id, { org, classroom: "4ahfi" }).catch((error) => error);
    assert.ok(refused instanceof InvalidInputError);
    assert.equal(refused.problems[0].field, "classroom");
    assert.equal(courseBinding(db, course.id).classroom, "4ahif", "unchanged");
    const homework = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 4", date: "2027-01-22" });
    unbindCourse(db, course.id);
    assert.equal(courseBinding(db, course.id), null);
    assert.equal(getColumn(db, homework.id).assignment.state, "created", "kept");
  });

  test("without a platform every path behaves as before", async () => {
    const { db, course } = await seeded();
    setPlatform(null);
    assert.equal(courseBinding(db, course.id), undefined);
    const homework = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 4", date: "2027-01-22" });
    assert.equal("assignment" in homework, false);
    assert.equal(await refusalKey(createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 5", date: "2027-01-22", assignment: true })), "exam.errors.submission.noPlatform");
    assert.equal(await refusalKey(bindCourse(db, course.id, { org, classroom: "4ahif" })), "exam.errors.submission.noPlatform");
    assert.deepEqual(homeworkOf(db, "anna", "2027-01-01"), { open: [], earlier: [] });
  });

  test("the student's homework: due today shown, yesterday not, a leaver not, one without an assignment not", async () => {
    const { db, course, klass } = await seeded();
    const today = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ heute", date: "2027-01-20" });
    await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ gestern", date: "2027-01-19" });
    const later = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ später", date: "2027-01-27" });
    await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ ohne", date: "2027-01-21", assignment: false });
    const shown = homeworkOf(db, "anna", "2027-01-20").open;
    assert.deepEqual(shown.map((entry) => entry.id), [today.id, later.id]);
    assert.deepEqual(Object.keys(shown[0]).sort(), ["acceptLink", "className", "courseId", "dueDate", "handoutLink", "id", "name", "subject"]);
    removeFromRoster(db, klass.id, "ben");
    assert.deepEqual(homeworkOf(db, "ben", "2027-01-20").open, []);
    addToRoster(db, klass.id, { username: "ben" });
    assert.equal(homeworkOf(db, "ben", "2027-01-20").open.length, 2, "back on the roster");
  });
});

/**
 * The module's app with the platform configured from the environment, as the
 * server starts it, a fake login by `X-As`/`X-Role`, and `ask()`. Without
 * `platform` the instance has none.
 */
async function served({ platform: withPlatform = true } = {}) {
  const dbPath = temporaryPath();
  const keys = ["EXAM_DB_PATH", "SCHOOL_PERIODS", "SUBMISSION_PLATFORM", "CLASSROOM50_TOKEN", "CLASSROOM50_API_URL"];
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.EXAM_DB_PATH = dbPath;
  delete process.env.SCHOOL_PERIODS;
  if (withPlatform) Object.assign(process.env, { SUBMISSION_PLATFORM: "classroom50", CLASSROOM50_TOKEN: github.token, CLASSROOM50_API_URL: github.url });
  else for (const key of ["SUBMISSION_PLATFORM", "CLASSROOM50_TOKEN", "CLASSROOM50_API_URL"]) delete process.env[key];
  console.log = () => {};
  let started;
  try {
    started = await init({ startPage: () => "/index.html", renderHandout: async () => "<p></p>" });
  } finally {
    console.log = originalLog;
  }
  assert.equal(started.active, true, started.reason);
  const { db } = openDatabase(dbPath);
  openDatabases.push(db);
  // The teacher check reads the session's attributes; every local server (the app, the fake GitHub) is asked for real.
  const realFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (String(url).startsWith("http://127.0.0.1")) return realFetch(url, options);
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
  const ask = async (url, as, roles, { method = "GET", body } = {}) => {
    const answer = await realFetch(`${base}${url}`, {
      method,
      headers: { "X-As": as, "X-Role": roles, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await answer.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // A page.
    }
    return { status: answer.status, text, json };
  };
  const close = async () => {
    await new Promise((resolve) => server.close(resolve));
    global.fetch = realFetch;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  return { db, ask, close };
}

/** 2026/27 with 4ahif (anna, ben), tdent entered, and the course WMC, unbound. */
function seedServed(db) {
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }, { username: "ben" }] });
  enterTeacher(db, klass.id, "tdent");
  const course = createCourse(db, klass.id, { subject: "WMC", weights });
  return { year, klass, course };
}

describe("the routes of the submission platform", () => {
  test("a course teacher binds, creates, retries and reads; a student and a teacher of another class get nothing", async () => {
    const app = await served();
    try {
      const { db, ask } = app;
      const { course } = seedServed(db);
      const me = await ask("/api/me", "tdent", "teacher");
      assert.deepEqual(me.json.submission, { id: "classroom50", label: "Classroom 50", roster: true, close: true, teams: true });

      const misspelt = await ask(`/api/courses/${course.id}/submission`, "tdent", "teacher", { method: "PUT", body: { org, classroom: "4ahfi" } });
      assert.equal(misspelt.status, 400);
      assert.equal(misspelt.json.problems[0].field, "classroom");
      const bound = await ask(`/api/courses/${course.id}/submission`, "tdent", "teacher", { method: "PUT", body: { org, classroom: "4ahif" } });
      assert.equal(bound.status, 200);
      assert.deepEqual([bound.json.binding.org, bound.json.binding.classroom], [org, "4ahif"]);
      assert.equal(bound.json.platform.label, "Classroom 50");

      const created = await ask(`/api/courses/${course.id}/assessments`, "tdent", "teacher", { method: "POST", body: { kind: "homework", name: "HÜ 4", date: "2027-07-01" } });
      assert.equal(created.status, 200, created.text);
      assert.equal(created.json.assignment.state, "created");
      assert.equal(created.json.assignment.slug, "hue-4");
      const column = created.json.id;
      const again = await ask(`/api/assessments/${column}/assignment`, "tdent", "teacher", { method: "POST", body: {} });
      assert.equal(again.status, 409, "a created one is not created twice");
      assert.match(again.json.error, /has its assignment already/);

      const later = await ask(`/api/courses/${course.id}/assessments`, "tdent", "teacher", { method: "POST", body: { kind: "project", name: "Webshop", date: "2027-06-20", assignment: false } });
      assert.equal(later.json.assignment, null);
      github.hooks.unreachable = true;
      const failed = await ask(`/api/assessments/${later.json.id}/assignment`, "tdent", "teacher", { method: "POST", body: {} });
      assert.equal(failed.status, 200, "the column stays; the failure is its state");
      assert.equal(failed.json.assignment.state, "failed");
      assert.match(failed.json.assignment.error.message, /could not be reached/);
      assert.equal(failed.text.includes(github.token), false, "the token is never shown");
      github.hooks.unreachable = false;
      const retried = await ask(`/api/assessments/${later.json.id}/assignment/retry`, "tdent", "teacher", { method: "POST" });
      assert.equal(retried.json.assignment.state, "created");
      assert.equal(entries().length, 2);

      const renamed = await ask(`/api/assessments/${column}`, "tdent", "teacher", { method: "PUT", body: { name: "HÜ 4 neu" } });
      assert.equal(renamed.json.assignment.state, "created", "the update went out with the request");
      assert.equal(entries().find((entry) => entry.slug === "hue-4").name, "HÜ 4 neu");

      const sheet = await ask(`/api/courses/${course.id}/gradebook?semester=ss`, "tdent", "teacher");
      const homework = sheet.json.columns.find((candidate) => candidate.id === column);
      assert.equal(homework.assignment.acceptLink, `https://classroom50.org/${org}/4ahif/assignments/hue-4/accept`);

      for (const [as, roles, expected] of [
        ["anna", "student", 403],
        ["tdent", "student", 403],
        ["fremd", "teacher", 404],
      ]) {
        assert.equal((await ask(`/api/courses/${course.id}/submission`, as, roles)).status, expected, `${as} as ${roles} reads the binding`);
        assert.equal((await ask(`/api/courses/${course.id}/submission`, as, roles, { method: "DELETE" })).status, expected, `${as} unbinds`);
        assert.equal((await ask(`/api/assessments/${column}/assignment/retry`, as, roles, { method: "POST" })).status, expected, `${as} retries`);
      }
      assert.equal(courseBinding(db, course.id).classroom, "4ahif", "still bound");

      const deleted = await ask(`/api/assessments/${column}`, "tdent", "teacher", { method: "DELETE" });
      assert.equal(deleted.json.assignmentSlug, "hue-4", "the delete names what stays in Classroom 50");
      assert.equal(entries().length, 2, "the assignment stays");

      const unbound = await ask(`/api/courses/${course.id}/submission`, "tdent", "teacher", { method: "DELETE" });
      assert.equal(unbound.json.binding, null);
    } finally {
      await app.close();
    }
  });

  test("a student's /my lists an open homework with its accept link; another course's student does not see it", async () => {
    const app = await served();
    try {
      const { db, ask } = app;
      const { course, year } = seedServed(db);
      const other = createClass(db, year.id, { name: "4bhif", students: [{ username: "cara" }] });
      createCourse(db, other.id, { subject: "WMC", weights });
      await bindCourse(db, course.id, { org, classroom: "4ahif" });
      await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 9", date: "2027-07-01" });
      const listed = await ask("/api/my/homework", "anna", "student");
      assert.equal(listed.status, 200);
      assert.deepEqual(
        listed.json.open.map((entry) => [entry.name, entry.acceptLink]),
        [["HÜ 9", `https://classroom50.org/${org}/4ahif/assignments/hue-9/accept`]]
      );
      assert.deepEqual((await ask("/api/my/homework", "cara", "student")).json, { open: [], earlier: [] });
      const page = await ask("/my", "anna", "student");
      assert.match(page.text, /sl-exam-my-homework-link/);
      assert.match(page.text, /hue-9\/accept/);
    } finally {
      await app.close();
    }
  });

  test("without a platform the routes are absent, /me names none, and a create sends nothing", async () => {
    const app = await served({ platform: false });
    try {
      const { db, ask } = app;
      const { course } = seedServed(db);
      assert.equal((await ask("/api/me", "tdent", "teacher")).json.submission, undefined);
      assert.equal((await ask(`/api/courses/${course.id}/submission`, "tdent", "teacher")).status, 404);
      const created = await ask(`/api/courses/${course.id}/assessments`, "tdent", "teacher", { method: "POST", body: { kind: "homework", name: "HÜ 1", date: "2027-07-01" } });
      assert.equal(created.status, 200);
      assert.equal("assignment" in created.json, false);
      assert.equal((await ask(`/api/assessments/${created.json.id}/assignment`, "tdent", "teacher", { method: "POST", body: {} })).status, 404);
      assert.equal(github.requests.length, 0, "GitHub was never asked");
    } finally {
      await app.close();
    }
  });
});

/** Claims of an active token of the MCP client. */
function claims(username, ldap) {
  return { active: true, aud: ["safelearn-mcp"], exp: Math.floor(Date.now() / 1000) + 300, preferred_username: username, name: username, ldap };
}
const mcpTeacher = claims("tdent", "CN=Teacher Dent,OU=Teachers,DC=example");

function caller(tools) {
  return (name, args = {}, who = mcpTeacher) => {
    const tool = tools.find((candidate) => candidate.name === name);
    assert.ok(tool, `there is a tool ${name}`);
    return tool.handler(args, { req: (views) => mcpRequestFor(who, views), claims: who });
  };
}

async function toolRefusal(promise) {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ToolRefusal, `a ToolRefusal, not ${error}`);
    return error;
  }
  assert.fail("the call was not refused");
}

describe("the MCP tools of the submission platform", () => {
  test("bind through update_course, create with create_column and create_test, retry with create_assignment, read in get_gradebook", async () => {
    const { db } = openDatabase(temporaryPath());
    openDatabases.push(db);
    const { course } = seedServed(db);
    const tools = examTools(db);
    const call = caller(tools);
    const schemaOf = (name) => tools.find((tool) => tool.name === name).inputSchema;
    assert.ok(schemaOf("create_column"), "create_column has a schema");

    const refused = await toolRefusal(call("update_course", { courseId: course.id, binding: { org, classroom: "4ahfi" } }));
    assert.equal(refused.status, 400);
    assert.ok(refused.problems.some((problem) => problem.field === "classroom"));
    await call("update_course", { courseId: course.id, binding: { org, classroom: "4ahif" } });
    const { binding } = await call("get_course", { courseId: course.id });
    assert.deepEqual([binding.org, binding.classroom, binding.label], [org, "4ahif", "Classroom 50"]);

    const homework = await call("create_column", { courseId: course.id, kind: "homework", name: "HÜ 4", date: "2027-01-22" });
    assert.equal(homework.assignment.state, "created");
    const project = await call("create_column", { courseId: course.id, kind: "project", name: "Webshop", date: "2027-01-20", assignment: false });
    assert.equal(project.assignment, null);
    const online = await toolRefusal(call("create_test", { courseId: course.id, name: "Online", kind: "online", assignment: true }));
    assert.equal(online.status, 400);
    const offline = await call("create_test", { courseId: course.id, name: "Quarkus", kind: "offline", durationMinutes: 50, gradebookKind: "test" });
    assert.equal((await call("get_test", { testId: offline.id })).assignment.state, "created");

    github.hooks.unreachable = true;
    const late = await call("create_assignment", { columnId: project.id });
    assert.equal(late.assignment.state, "failed");
    github.hooks.unreachable = false;
    const retried = await call("create_assignment", { columnId: project.id });
    assert.equal(retried.assignment.state, "created");
    assert.equal((await toolRefusal(call("create_assignment", { columnId: homework.id }))).status, 409, "a created one is refused");

    const sheet = await call("get_gradebook", { courseId: course.id });
    const columns = sheet.columns ?? sheet.gradebook?.columns;
    assert.equal(columns.find((column) => column.id === homework.id).assignment.slug, "hue-4");
    assert.equal(entries().length, 3);
    assert.equal((await call("delete_column", { columnId: homework.id, results: 0, notes: 0 })).assignmentSlug, "hue-4");
    assert.equal(entries().length, 3, "the assignment stays");
  });

  test("without a platform there is no create_assignment and the assignment arguments are refused as unknown", async () => {
    setPlatform(null);
    const { db } = openDatabase(temporaryPath());
    openDatabases.push(db);
    const { course } = seedServed(db);
    const tools = examTools(db);
    assert.equal(tools.some((tool) => tool.name === "create_assignment"), false);
    const schema = tools.find((tool) => tool.name === "create_column").inputSchema;
    const parsed = (typeof schema.safeParse === "function" ? schema : (await import("zod")).z.object(schema).strict()).safeParse({
      courseId: course.id,
      kind: "homework",
      name: "HÜ",
      date: "2027-01-22",
      assignment: true,
    });
    assert.equal(parsed.success, false, "assignment is not an argument");
    assert.equal((await caller(tools)("get_course", { courseId: course.id })).binding, undefined);
  });
});

// ------------------------------------------------------- submission-close

/** Sets the clock to `local` (`YYYY-MM-DDTHH:MM`) in Vienna, winter time. */
function at(local) {
  const time = Date.parse(`${local}:00+01:00`);
  if (mock.timers.enabled ?? false) mock.timers.setTime(time);
  else {
    try {
      mock.timers.setTime(time);
    } catch {
      mock.timers.enable({ apis: ["Date"], now: time });
    }
  }
}

const entry = (slug) => entries().find((candidate) => candidate.slug === slug);
const assignmentFile = () => github.files.get(`${org}/classroom50/4ahif/assignments.json`);

describe("the migration to the submission window", () => {
  test("existing assignments are open and written; a closed year refuses a window change", async () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 36));
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4ahif" });
    const course = createCourse(db, klass.id, { subject: "WMC", weights });
    const homework = createColumn(db, course.id, { kind: "homework", name: "HÜ 1", date: "2026-10-01" });
    const binding = JSON.stringify({ org, classroom: "4ahif" });
    db.prepare(
      "INSERT INTO submission_assignment (assessment_id, platform, binding, slug, accept_link, state, created_at, updated_at) VALUES (?, 'classroom50', ?, 'hue-1', 'https://x', 'created', 'x', 'x')"
    ).run(homework.id, binding);
    assert.deepEqual(migrate(db, dbPath, readMigrations().slice(0, 37)), { from: 36, to: 37 });
    const row = db.prepare("SELECT closed, closed_at, closed_by, closed_for_date, window_dirty FROM submission_assignment").get();
    assert.deepEqual({ ...row }, { closed: 0, closed_at: null, closed_by: null, closed_for_date: null, window_dirty: 0 });
    assert.deepEqual(getColumn(db, homework.id).assignment.window, { closed: false, since: null, by: null, byServer: false, dirty: false });

    setCurrentYear(db, createYear(db, year2027).id);
    closeYear(db, year.id, "2027-08-01");
    assert.throws(() => {
      try {
        db.prepare("UPDATE submission_assignment SET closed = 1, window_dirty = 1").run();
      } catch (error) {
        throw asRefusal(error);
      }
    }, (error) => error instanceof ConflictError && error.key === "exam.errors.years.closed");
    assert.deepEqual(await sweepWindows(db, "2027-09-10"), [], "the sweep skips a closed year");
  });
});

describe("the Classroom 50 adapter's submission window", () => {
  test("close and reopen touch only closed: the entry comes back byte-identical, locked and foreign fields stay, no repository is asked", async () => {
    const { db, course } = await seeded();
    await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 3", date: "2027-01-20" });
    const file = github.assignments(org, "4ahif");
    Object.assign(file.assignments[0], { locked: true, grading: { mode: "autograder" }, x_custom: { keep: 1 } });
    github.writeAssignments(org, "4ahif", file);
    const before = assignmentFile().text;
    const adapter = platform();
    assert.ok(adapter.capabilities.has("close"));
    github.requests.length = 0;
    assert.deepEqual(await adapter.setClosed({ org, classroom: "4ahif" }, "hue-3", true), { slug: "hue-3", closed: true, changed: true });
    assert.equal(entry("hue-3").closed, true);
    assert.equal(entry("hue-3").locked, true, "locked unchanged");
    assert.deepEqual(entry("hue-3").grading, { mode: "autograder" }, "autograding unchanged");
    assert.match(assignmentFile().message, /Close assignment: 4ahif\/hue-3/);
    const keys = Object.keys(entry("hue-3"));
    assert.deepEqual(keys.filter((key) => key !== "closed"), Object.keys(file.assignments[0]), "no other key moves");
    assert.equal(keys[keys.indexOf("closed") + 1], "grading", "closed goes before the first key the CLI writes after it");
    assert.deepEqual(
      [...new Set(github.requests.map((request) => `${request.method} ${request.path.split("/").slice(0, 4).join("/")}`))].sort(),
      [`GET /repos/${org}/classroom50`, `PUT /repos/${org}/classroom50`].sort(),
      "only the config repository is read and written: no collaborator or team call"
    );
    assert.equal((await adapter.setClosed({ org, classroom: "4ahif" }, "hue-3", true)).changed, false, "already closed: no commit");
    await adapter.setClosed({ org, classroom: "4ahif" }, "hue-3", false);
    assert.equal(assignmentFile().text, before, "reopened, the file is byte-identical: closed is omitted when false");
    assert.match(assignmentFile().message, /Reopen assignment: 4ahif\/hue-3/);

    const explicit = github.assignments(org, "4ahif");
    explicit.assignments[0].closed = false;
    github.writeAssignments(org, "4ahif", explicit);
    const sha = assignmentFile().sha;
    assert.equal((await adapter.setClosed({ org, classroom: "4ahif" }, "hue-3", false)).changed, false, "an explicit false reads as open");
    assert.equal(assignmentFile().sha, sha);
  });

  test("a concurrent edit is kept; a gone entry and a refused token are reported without the token", async () => {
    const { db, course } = await seeded();
    await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 3", date: "2027-01-20" });
    let once = true;
    github.hooks.beforePut = () => {
      if (!once) return;
      once = false;
      const file = github.assignments(org, "4ahif");
      file.assignments.push({ slug: "by-hand", name: "By hand", mode: "individual" });
      github.writeAssignments(org, "4ahif", file);
    };
    await platform().setClosed({ org, classroom: "4ahif" }, "hue-3", true);
    github.hooks.beforePut = null;
    assert.deepEqual(entries().map((item) => [item.slug, item.closed ?? false]), [["hue-3", true], ["by-hand", false]]);

    const gone = await refusalKey(platform().setClosed({ org, classroom: "4ahif" }, "nope", true));
    assert.equal(gone, "exam.errors.submission.assignmentGone");
    github.hooks.fail = 403;
    try {
      await platform().setClosed({ org, classroom: "4ahif" }, "hue-3", false);
      assert.fail("refused");
    } catch (error) {
      assert.doesNotMatch(`${error.message} ${JSON.stringify(error.params ?? {})}`, new RegExp(github.token));
    }
  });
});

describe("the submission window follows the column", () => {
  /** A bound course, its project "Web Shop" (2027-01-20) with a handout and its homework "HÜ 3" (2027-01-20), created on 2027-01-15. */
  async function windowed() {
    at("2027-01-15T10:00");
    const seed = await seeded();
    const project = await createColumnWithAssignment(seed.db, seed.course.id, { kind: "project", name: "Web Shop", date: "2027-01-20" });
    addProjectHandout(seed.db, project.id, "WMC/Webshop.md");
    const homework = await createColumnWithAssignment(seed.db, seed.course.id, { kind: "homework", name: "HÜ 3", date: "2027-01-20" });
    return { ...seed, project, homework };
  }
  const windowOf = (db, id) => getColumn(db, id).assignment.window;

  test("a homework's date passes: by the next sweep it is closed by the server, locked unchanged; a running project past its date stays open", async () => {
    const { db, project, homework } = await windowed();
    startProject(db, project.id);
    await flushAssignments(db);
    at("2027-01-20T23:50");
    assert.deepEqual(await sweepWindows(db), [], "nothing before midnight");
    at("2027-01-21T00:05");
    assert.deepEqual(await sweepWindows(db), [homework.id]);
    assert.equal(entry("hue-3").closed, true);
    assert.equal("locked" in entry("hue-3"), false);
    assert.deepEqual(windowOf(db, homework.id), { closed: true, since: new Date().toISOString(), by: "auto", byServer: true, dirty: false });
    assert.equal(getColumn(db, homework.id).assignment.state, "created");
    assert.deepEqual(await sweepWindows(db), [], "once per date");
    at("2027-01-25T12:00");
    await sweepWindows(db);
    assert.equal("closed" in entry("web-shop"), false, "the running project is open");
    assert.equal(windowOf(db, project.id).closed, false);
  });

  test("ending a project closes its assignment and starting it again opens it", async () => {
    const { db, project } = await windowed();
    startProject(db, project.id);
    await flushAssignments(db);
    assert.equal("closed" in entry("web-shop"), false);
    at("2027-01-21T09:00");
    endProject(db, project.id);
    assert.equal(windowOf(db, project.id).dirty, true, "marked in the end's transaction");
    await flushAssignments(db);
    assert.equal(entry("web-shop").closed, true);
    assert.equal(windowOf(db, project.id).byServer, true);
    startProject(db, project.id);
    await flushAssignments(db);
    assert.equal("closed" in entry("web-shop"), false, "open again after the restart");
    assert.equal(windowOf(db, project.id).closed, false);
  });

  test("moving the date after the server's close opens it; a teacher's close survives a redate; a teacher's reopening is not closed again", async () => {
    const { db, homework } = await windowed();
    at("2027-01-21T00:05");
    await sweepWindows(db);
    assert.equal(entry("hue-3").closed, true);
    updateColumn(db, homework.id, { date: "2027-01-19" });
    await flushAssignments(db);
    assert.equal(entry("hue-3").closed, true, "a date still in the past keeps it closed");
    updateColumn(db, homework.id, { date: "2027-01-28" });
    await flushAssignments(db);
    assert.equal("closed" in entry("hue-3"), false, "moved to next week: open");
    assert.equal(entry("hue-3").due, "2027-01-28T22:59:00Z");

    await setAssignmentClosed(db, homework.id, true, "tdent");
    assert.deepEqual([entry("hue-3").closed, windowOf(db, homework.id).by], [true, "tdent"]);
    updateColumn(db, homework.id, { date: "2027-02-04" });
    await flushAssignments(db);
    assert.equal(entry("hue-3").closed, true, "the teacher's close stays");

    updateColumn(db, homework.id, { date: "2027-01-20" });
    await setAssignmentClosed(db, homework.id, false, "tdent");
    assert.equal("closed" in entry("hue-3"), false);
    at("2027-01-22T08:00");
    assert.deepEqual(await sweepWindows(db), [], "a teacher's reopening after the date is not closed again");
    assert.equal("closed" in entry("hue-3"), false);
    updateColumn(db, homework.id, { date: "2027-01-21" });
    assert.deepEqual(await sweepWindows(db), [homework.id], "a new past date re-arms the sweep");
  });

  test("the server was down at midnight: the sweep at start-up closes it; a homework created after its date is created closed", async () => {
    const { db, course, homework } = await windowed();
    at("2027-01-21T07:00");
    const stop = scheduleWindowSweep(db, 60 * 60 * 1000);
    try {
      for (let i = 0; i < 50 && entry("hue-3").closed !== true; i++) await new Promise((resolve) => setImmediate(resolve));
    } finally {
      stop();
    }
    assert.equal(entry("hue-3").closed, true);
    assert.equal(windowOf(db, homework.id).closed, true);

    at("2027-01-25T10:00");
    const commits = [];
    github.hooks.beforePut = (key) => commits.push(key);
    const late = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 2", date: "2027-01-20" });
    github.hooks.beforePut = null;
    assert.equal(entry("hue-2").closed, true);
    assert.equal(commits.length, 1, "created closed in one commit");
    assert.deepEqual([late.assignment.window.closed, late.assignment.window.byServer, late.assignment.window.dirty], [true, true, false]);
  });

  test("GitHub down at the end: the project is ended, the assignment out of date with the reason, and the retry closes it", async () => {
    const { db, project } = await windowed();
    startProject(db, project.id);
    await flushAssignments(db);
    github.hooks.unreachable = true;
    endProject(db, project.id);
    await flushAssignments(db);
    assert.equal(getProject(db, project.id).state, "ended");
    const stale = getColumn(db, project.id).assignment;
    assert.deepEqual([stale.state, stale.error.key, stale.window.closed, stale.window.dirty], ["stale", "exam.errors.submission.unreachable", true, true]);
    github.hooks.unreachable = false;
    await flushAssignments(db);
    assert.equal("closed" in entry("web-shop"), false, "a failure waits for its retry");
    const retried = await retryAssignment(db, project.id);
    assert.deepEqual([retried.state, retried.window.dirty], ["created", false]);
    assert.equal(entry("web-shop").closed, true);
  });

  test("without the close capability nothing is marked, read or offered", async () => {
    const { db, project, homework } = await windowed();
    setPlatform({ ...platform(), capabilities: new Set(["assignments", "roster"]) });
    startProject(db, project.id);
    endProject(db, project.id);
    at("2027-01-22T10:00");
    assert.deepEqual(await sweepWindows(db), []);
    assert.equal("window" in getColumn(db, homework.id).assignment, false);
    assert.equal(await refusalKey(setAssignmentClosed(db, homework.id, true, "tdent")), "exam.errors.submission.noClose");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM submission_assignment WHERE closed = 1 OR window_dirty = 1").get().n, 0);
    assert.equal(examTools(db).some((tool) => tool.name === "set_assignment_closed"), false);
  });
});

describe("the window switch over the routes and MCP", () => {
  test("a course teacher closes and opens; a student and another class's teacher are refused; a closed year refuses", async () => {
    const app = await served();
    try {
      const { db, ask } = app;
      const { course, year } = seedServed(db);
      await bindCourse(db, course.id, { org, classroom: "4ahif" });
      const homework = await createColumnWithAssignment(db, course.id, { kind: "homework", name: "HÜ 3", date: "2027-07-01" });
      assert.deepEqual(homework.assignment.window.closed, false);
      const url = `/api/assessments/${homework.id}/assignment/window`;
      const closed = await ask(url, "tdent", "teacher", { method: "PUT", body: { closed: true } });
      assert.equal(closed.status, 200, closed.text);
      assert.deepEqual([closed.json.assignment.window.closed, closed.json.assignment.window.by], [true, "tdent"]);
      assert.equal(entry("hue-3").closed, true);
      const read = await ask(`/api/assessments/${homework.id}/assignment`, "tdent", "teacher");
      assert.equal(read.json.assignment.window.closed, true);
      assert.equal((await ask(url, "tdent", "teacher", { method: "PUT", body: { closed: "yes" } })).status, 400);
      assert.equal((await ask(url, "anna", "student", { method: "PUT", body: { closed: false } })).status, 403);
      const other = createClass(db, year.id, { name: "4bhif" });
      enterTeacher(db, other.id, "tprefect");
      assert.equal((await ask(url, "tprefect", "teacher", { method: "PUT", body: { closed: false } })).status, 404);
      const opened = await ask(url, "tdent", "teacher", { method: "PUT", body: { closed: false } });
      assert.equal(opened.json.assignment.window.closed, false);
      assert.equal("closed" in entry("hue-3"), false);

      setCurrentYear(db, createYear(db, year2027).id);
      closeYear(db, year.id, "2027-08-01");
      assert.equal((await ask(url, "tdent", "teacher", { method: "PUT", body: { closed: true } })).status, 409);
      assert.equal("closed" in entry("hue-3"), false);
    } finally {
      await app.close();
    }
  });

  test("set_assignment_closed closes as the teacher's switch; get_test and get_project return the window", async () => {
    at("2027-01-15T10:00");
    const { db } = openDatabase(temporaryPath());
    openDatabases.push(db);
    const { course } = seedServed(db);
    await bindCourse(db, course.id, { org, classroom: "4ahif" });
    const call = caller(examTools(db));
    const homework = await call("create_column", { courseId: course.id, kind: "homework", name: "HÜ 3", date: "2027-01-20" });
    const closed = await call("set_assignment_closed", { columnId: homework.id, closed: true });
    assert.deepEqual([closed.assignment.window.closed, closed.assignment.window.by], [true, "tdent"]);
    assert.equal(entry("hue-3").closed, true);
    const offline = await call("create_test", { courseId: course.id, name: "Quarkus", kind: "offline", durationMinutes: 50, gradebookKind: "test" });
    assert.equal((await call("get_test", { testId: offline.id })).assignment.window.closed, false);
    const project = await call("create_column", { courseId: course.id, kind: "project", name: "Web Shop", date: "2027-01-20" });
    assert.equal((await call("get_project", { projectId: project.id })).assignment.window.closed, false);
  });
});
