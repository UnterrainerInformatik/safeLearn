/**
 * A homework's handout (`homework-handout`), unit by unit: the migration that
 * adds it, choosing the handout and its visible-from date, the variables with
 * `CLASS`, `DATE`, `DUE_DATE` and `REPO_LINK`, who is served the handout,
 * which attachments that opens, the homework `/exam/my` lists, deleting a
 * homework, and the routes with their rights.
 *
 * No browser, no login, no server of the instance: every database lives in a
 * temporary directory, the corpus is a fixture scanned from another, and both
 * are removed after the check. The MCP tools are `test/mcp-tools.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, afterEach, before, describe, test } from "node:test";
import express from "express";

import { closeYear, createClass, createCourse, createYear, removeFromRoster, setCurrentYear, viennaToday } from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { createColumn, getColumn, updateColumn } from "../exam/gradebook.js";
import {
  getHomeworkHandout,
  homeworkOf,
  homeworkPrintBlockers,
  homeworkVariablesFor,
  servableHomeworkHandout,
  servableHomeworkPaths,
  everyHomeworkHandoutPath,
  setHomeworkHandout,
  setHomeworkVariables,
  setHomeworkVisibleFrom,
  updateHomeworkHandout,
} from "../exam/homework.js";
import { handoutAttachmentCheck } from "../exam/handout.js";
import { setPlatform } from "../exam/submission-platform/index.js";
import { init } from "../exam/index.js";
import { scanFiles } from "../obsidian.js";
import { enterTeacher } from "./exam-fixtures.js";

const temporaryDirs = [];
const openDatabases = [];
const originalLog = console.log;
let corpus;

afterEach(() => {
  setPlatform(null);
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function temporaryPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-homework-"));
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

const greeting = [
  "@@@ teacher",
  "# HÜ 4 - %%var CLASS%%",
  "Ausgabe %%var DATE%% - Abgabe %%var DUE_DATE%%",
  "Repository: %%var REPO_LINK%%",
  "Abgabe bis %%var DEADLINE_TIME%%",
  "[[starter.zip]]",
  "@@@ #variant-private",
  "SOLUTION",
  "![[solution.png]]",
  "@@@",
  "",
].join("\n");

before(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-homework-corpus-"));
  for (const file of ["WMC/starter.zip", "WMC/solution.png"]) write(file);
  write("WMC/HÜ 4 - Greeting Service.md", greeting);
  write("WMC/Plain.md", "@@@ teacher\n# Plain\nNo values.\n");
  write("WMC/Open.md", "# Open to everyone\n");
  await scan();
});

after(() => {
  fs.rmSync(corpus, { recursive: true, force: true });
});

const year2026 = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
const handout = "WMC/HÜ 4 - Greeting Service.md";
const plain = "WMC/Plain.md";
/** Vienna noon of `date`, an instant on that day whatever the zone. */
const noon = (date) => `${date}T11:00:00.000Z`;

/** A database with 2026/27, the class 4ahif with anna and ben, the course WMC and the homework HÜ 4 due 2027-01-25. */
function seeded() {
  const { db } = openDatabase(temporaryPath());
  openDatabases.push(db);
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }, { username: "ben" }] });
  const course = createCourse(db, klass.id, { subject: "WMC", language: "de", weights });
  const homework = createColumn(db, course.id, { kind: "homework", name: "HÜ 4", date: "2027-01-25" }).id;
  return { db, year, klass, course, homework };
}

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
    originalUrl: "/exam/my/homework/1/handout",
    query: {},
    headers: {},
    session: {},
    user: { name: username, preferred_username: username, rolesCalculated: JSON.stringify(groups) },
  };
}

/** A platform that knows only its id, and a created assignment with its accept link for homework `id`. */
function withAssignment(db, id, slug = "hue-4") {
  setPlatform({ id: "classroom50", label: "Classroom 50", capabilities: new Set() });
  const link = `https://classroom50.org/2627-WMC/4ahif/assignments/${slug}/accept`;
  db.prepare(
    "INSERT INTO submission_assignment (assessment_id, platform, binding, slug, state, accept_link, created_at, updated_at) VALUES (?, 'classroom50', '{}', ?, 'created', ?, 'x', 'x')"
  ).run(id, slug, link);
  return link;
}

describe("the migration to homework handouts", () => {
  test("an existing homework reads without a handout, and a closed year's homework refuses every write", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 40));
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }] });
    const course = createCourse(db, klass.id, { subject: "WMC", weights });
    const homework = createColumn(db, course.id, { kind: "homework", name: "HÜ 4", date: "2027-01-25" }).id;
    migrate(db, dbPath);
    const read = getHomeworkHandout(db, homework, noon("2027-01-11"));
    assert.equal(read.path, null);
    assert.equal(read.visibleFrom, null);
    assert.equal(read.served, false);
    assert.deepEqual(read.variables, []);
    assert.deepEqual(homeworkOf(db, "anna", "2027-01-11"), { open: [], earlier: [] }, "listed as before: not at all without an assignment");

    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" });
    setCurrentYear(db, next.id);
    closeYear(db, year.id, "2027-08-01");
    assert.throws(() => db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, 'WMC/Plain.md', '2027-01-11')").run(homework), /school year closed/);
    assert.throws(() => db.prepare("INSERT INTO homework_variable (assessment_id, name, value) VALUES (?, 'X', 'y')").run(homework), /school year closed/);
    assert.equal(keyOf(() => setHomeworkHandout(db, homework, plain)), "exam.errors.years.closed");
  });

  test("only a homework takes a handout and values", () => {
    const { db, course } = seeded();
    const participation = createColumn(db, course.id, { kind: "plusminus", name: "Mitarbeit", date: "2026-10-01" }).id;
    assert.throws(() => db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, 'WMC/Plain.md', '2027-01-11')").run(participation), /not a homework/);
    assert.throws(() => db.prepare("INSERT INTO homework_variable (assessment_id, name, value) VALUES (?, 'X', 'y')").run(participation), /not a homework/);
    assert.equal(keyOf(() => setHomeworkHandout(db, participation, plain)), "exam.errors.homework.notHomework");
    assert.equal(keyOf(() => getHomeworkHandout(db, participation)), "exam.errors.homework.notHomework");
  });
});

describe("a homework's handout and its variables", () => {
  test("choosing sets the visible-from date to today; changing or removing keeps it; a missing file and a class-readable one", () => {
    const { db, homework } = seeded();
    const chosen = setHomeworkHandout(db, homework, handout, noon("2027-01-11"));
    assert.equal(chosen.path, handout);
    assert.equal(chosen.visibleFrom, "2027-01-11");
    assert.equal(chosen.resolves, true);
    assert.equal(chosen.hasSolution, true);
    assert.equal(chosen.classReadable, false);
    assert.equal(setHomeworkHandout(db, homework, plain, noon("2027-01-14")).visibleFrom, "2027-01-11", "a change keeps the date");
    const removed = setHomeworkHandout(db, homework, null, noon("2027-01-15"));
    assert.equal(removed.path, null);
    assert.equal(removed.visibleFrom, "2027-01-11", "a removal keeps the date");
    assert.equal(keyOf(() => setHomeworkHandout(db, homework, "WMC/Gone.md")), "exam.errors.handouts.notFound");
    assert.equal(keyOf(() => setHomeworkHandout(db, homework, "WMC/starter.zip")), "exam.errors.handouts.path");
    const open = setHomeworkHandout(db, homework, "WMC/Open.md", noon("2027-01-15"));
    assert.equal(open.path, "WMC/Open.md", "set despite the warning");
    assert.equal(open.classReadable, true);
  });

  test("the visible-from date is a day of the course's year; empty is today", () => {
    const { db, homework } = seeded();
    setHomeworkHandout(db, homework, plain, noon("2027-01-11"));
    assert.equal(setHomeworkVisibleFrom(db, homework, "2027-01-18", noon("2027-01-14")).visibleFrom, "2027-01-18");
    assert.equal(keyOf(() => setHomeworkVisibleFrom(db, homework, "2027-08-01")), "exam.errors.homework.visibleFromRange");
    assert.equal(keyOf(() => setHomeworkVisibleFrom(db, homework, "18.01.2027")), "exam.errors.homework.visibleFrom");
    assert.equal(setHomeworkVisibleFrom(db, homework, "", noon("2027-01-14")).visibleFrom, "2027-01-14");
  });

  test("CLASS, DATE and DUE_DATE are the module's, dotted, DUE_DATE following a redate; the rest is the teacher's", () => {
    const { db, homework } = seeded();
    setHomeworkHandout(db, homework, handout, noon("2027-01-11"));
    const read = getHomeworkHandout(db, homework, noon("2027-01-11"));
    assert.deepEqual(
      read.variables.map(({ name, value, auto, missing }) => [name, value, auto, missing]),
      [
        ["CLASS", "4AHIF", true, false],
        ["DATE", "11.01.2027", true, false],
        ["DUE_DATE", "25.01.2027", true, false],
        ["REPO_LINK", null, false, true],
        ["DEADLINE_TIME", null, false, true],
      ]
    );
    assert.deepEqual(read.missing, ["REPO_LINK", "DEADLINE_TIME"]);
    assert.deepEqual(homeworkPrintBlockers(db, homework), ["REPO_LINK", "DEADLINE_TIME"]);
    for (const name of ["CLASS", "DATE", "DUE_DATE"]) {
      assert.equal(keyOf(() => setHomeworkVariables(db, homework, { [name]: "x" })), "exam.errors.projects.variableAuto", name);
    }
    assert.equal(keyOf(() => setHomeworkVariables(db, homework, { DEADLINE_TIME: "23:59", bad: "x" })), "exam.errors.tests.variableName");
    assert.equal(keyOf(() => setHomeworkVariables(db, homework, { DEADLINE_TIME: "a\nb" })), "exam.errors.tests.variableValue");
    assert.equal(keyOf(() => setHomeworkVariables(db, homework, { DEADLINE_TIME: "x".repeat(501) })), "exam.errors.tests.variableValue");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM homework_variable").get().n, 0, "a refused call writes nothing");
    const filled = setHomeworkVariables(db, homework, { DEADLINE_TIME: "23:59", REPO_LINK: "https://example.org/repo" });
    assert.deepEqual(filled.missing, []);
    updateColumn(db, homework, { date: "2027-02-01" });
    assert.deepEqual(homeworkVariablesFor(db, homework), {
      CLASS: "4AHIF",
      DATE: "11.01.2027",
      DUE_DATE: "01.02.2027",
      REPO_LINK: "https://example.org/repo",
      DEADLINE_TIME: "23:59",
    });
    setHomeworkVariables(db, homework, { DEADLINE_TIME: "" });
    assert.deepEqual(homeworkPrintBlockers(db, homework), ["DEADLINE_TIME"], "an empty value removes it");
  });

  test("REPO_LINK is the accept link while the homework has an assignment, and then cannot be set; the teacher's value stays", () => {
    const { db, homework } = seeded();
    setHomeworkHandout(db, homework, handout, noon("2027-01-11"));
    setHomeworkVariables(db, homework, { REPO_LINK: "https://example.org/repo", DEADLINE_TIME: "23:59" });
    const link = withAssignment(db, homework);
    const read = getHomeworkHandout(db, homework, noon("2027-01-11"));
    assert.deepEqual(read.variables.find((variable) => variable.name === "REPO_LINK"), { name: "REPO_LINK", value: link, auto: true, missing: false });
    assert.equal(keyOf(() => setHomeworkVariables(db, homework, { REPO_LINK: "x" })), "exam.errors.projects.variableAuto");
    setPlatform(null);
    assert.equal(homeworkVariablesFor(db, homework).REPO_LINK, "https://example.org/repo", "without the link the teacher's value again");
  });

  test("updating several fields is all or nothing", () => {
    const { db, homework } = seeded();
    assert.equal(keyOf(() => updateHomeworkHandout(db, homework, { path: plain, visibleFrom: "2030-01-01" }, noon("2027-01-11"))), "exam.errors.homework.visibleFromRange");
    assert.equal(getHomeworkHandout(db, homework).path, null, "the handout was not set");
    const done = updateHomeworkHandout(db, homework, { path: plain, visibleFrom: "2027-01-18", variables: { X: "y" } }, noon("2027-01-11"));
    assert.equal(done.path, plain);
    assert.equal(done.visibleFrom, "2027-01-18");
  });
});

describe("a homework's due date follows its hand-out day unless set by hand (homework-from-lesson-plan)", () => {
  /** HÜ 4 with its handout, visible from 2027-01-11, due 2027-01-18 and following. */
  function following() {
    const seed = seeded();
    const { db, homework } = seed;
    setHomeworkHandout(db, homework, plain, noon("2027-01-04"));
    setHomeworkVisibleFrom(db, homework, "2027-01-11");
    updateColumn(db, homework, { date: "" });
    return seed;
  }

  test("handed out later: a following due date moves to the new day + 7", () => {
    const { db, homework } = following();
    assert.equal(getColumn(db, homework).date, "2027-01-18");
    assert.equal(getColumn(db, homework).dueFollows, true);
    setHomeworkVisibleFrom(db, homework, "2027-01-13");
    assert.equal(getColumn(db, homework).date, "2027-01-20");
    setHomeworkHandout(db, homework, handout);
    assert.equal(homeworkVariablesFor(db, homework).DUE_DATE, "20.01.2027", "the handout's DUE_DATE follows");
  });

  test("a due date typed by hand stays; emptied, it follows again", () => {
    const { db, homework } = following();
    updateColumn(db, homework, { date: "2027-01-22" });
    assert.equal(getColumn(db, homework).dueFollows, false);
    setHomeworkVisibleFrom(db, homework, "2027-01-18");
    assert.equal(getColumn(db, homework).date, "2027-01-22");
    updateColumn(db, homework, { date: null });
    assert.equal(getColumn(db, homework).date, "2027-01-25", "7 days after its visible-from day again");
    assert.equal(getColumn(db, homework).dueFollows, true);
    setHomeworkVisibleFrom(db, homework, "2027-01-19");
    assert.equal(getColumn(db, homework).date, "2027-01-26", "and it follows from then on");
  });

  test("a homework without a handout needs a date; a column of another kind never follows", () => {
    const { db, course, homework } = seeded();
    assert.equal(keyOf(() => updateColumn(db, homework, { date: "" })), "exam.errors.gradebook.dueNeedsHandout");
    assert.equal(getColumn(db, homework).dueFollows, false);
    const test = createColumn(db, course.id, { kind: "test", name: "Test 1", date: "2027-01-12" }).id;
    assert.equal(getColumn(db, test).dueFollows, undefined);
    assert.equal(keyOf(() => updateColumn(db, test, { date: "" })), "exam.errors.gradebook.columnDateFormat");
  });

  test("a homework from before: due exactly 7 days later it follows, otherwise not (migration 053)", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 52));
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }] });
    const course = createCourse(db, klass.id, { subject: "WMC", weights });
    const insert = (name, date, from, file) => {
      const id = createColumn(db, course.id, { kind: "homework", name, date }).id;
      if (from) db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, ?)").run(id, file, from);
      return id;
    };
    const cdi = insert("CDI 1", "2026-11-09", "2026-10-05", plain);
    const week = insert("HÜ 2", "2026-10-12", "2026-10-05", plain);
    const removed = insert("HÜ 3", "2026-10-12", "2026-10-05", null);
    const none = insert("HÜ 5", "2026-10-12", null, null);
    migrate(db, dbPath);
    const follows = (id) => db.prepare("SELECT due_follows FROM assessment WHERE id = ?").get(id).due_follows;
    assert.deepEqual([cdi, week, removed, none].map(follows), [0, 1, 0, 0]);
    setHomeworkVisibleFrom(db, cdi, "2026-10-12");
    assert.equal(getColumn(db, cdi).date, "2026-11-09", "CDI 1 keeps its due date");
    setHomeworkVisibleFrom(db, week, "2026-10-07");
    assert.equal(getColumn(db, week).date, "2026-10-14");
  });
});

describe("serving a homework's handout", () => {
  /** HÜ 4 with its handout chosen on 2027-01-11 and every value filled. */
  function ready() {
    const seed = seeded();
    setHomeworkHandout(seed.db, seed.homework, handout, noon("2027-01-11"));
    setHomeworkVariables(seed.db, seed.homework, { REPO_LINK: "https://example.org/repo", DEADLINE_TIME: "23:59" });
    return seed;
  }

  test("visible at once, from next Monday, after the due date, and not in a closed year", () => {
    const { db, year, homework } = ready();
    assert.deepEqual(servableHomeworkHandout(db, "anna", homework, noon("2027-01-11")), { path: handout, homeworkId: homework, name: "HÜ 4", dueDate: "2027-01-25" });
    setHomeworkVisibleFrom(db, homework, "2027-01-18", noon("2027-01-14"));
    assert.equal(servableHomeworkHandout(db, "anna", homework, noon("2027-01-17")), null, "before the visible-from date");
    assert.equal(servableHomeworkHandout(db, "anna", homework, "2027-01-17T22:59:00.000Z"), null, "23:59 in Vienna the day before");
    assert.ok(servableHomeworkHandout(db, "anna", homework, "2027-01-17T23:00:00.000Z"), "00:00 in Vienna on the day");
    assert.ok(servableHomeworkHandout(db, "ben", homework, noon("2027-02-03")), "after the due date");
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" });
    setCurrentYear(db, next.id);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(servableHomeworkHandout(db, "anna", homework, noon("2027-08-02")), null, "a closed year");
    assert.equal(getHomeworkHandout(db, homework, noon("2027-08-02")).served, false);
  });

  test("not to another class, a leaver, a renamed file or with a value missing", () => {
    const { db, year, klass, homework } = ready();
    createClass(db, year.id, { name: "4bhif", students: [{ username: "zoe" }] });
    assert.equal(servableHomeworkHandout(db, "zoe", homework, noon("2027-01-12")), null, "another class");
    assert.equal(servableHomeworkHandout(db, "tea", homework, noon("2027-01-12")), null, "a teacher on no roster");
    removeFromRoster(db, klass.id, "ben");
    assert.equal(servableHomeworkHandout(db, "ben", homework, noon("2027-01-12")), null, "a leaver");
    db.prepare("UPDATE homework_handout SET path = 'WMC/Renamed.md'").run();
    assert.equal(servableHomeworkHandout(db, "anna", homework, noon("2027-01-12")), null, "a file that does not resolve");
    const broken = getHomeworkHandout(db, homework, noon("2027-01-12"));
    assert.equal(broken.resolves, false);
    assert.equal(broken.served, false);
    setHomeworkHandout(db, homework, handout);
    assert.ok(servableHomeworkHandout(db, "anna", homework, noon("2027-01-12")), "choosing the file again serves it");
    setHomeworkVariables(db, homework, { DEADLINE_TIME: "" });
    assert.equal(servableHomeworkHandout(db, "anna", homework, noon("2027-01-12")), null, "a value missing");
    assert.equal(homeworkOf(db, "anna", "2027-01-12").open[0].handoutLink, null, "listed without its link");
    setHomeworkHandout(db, homework, null);
    assert.equal(servableHomeworkHandout(db, "anna", homework, noon("2027-01-12")), null, "removed");
  });

  test("an attachment is served while the handout is, outside the private variant only; a teacher's are every homework's", async () => {
    const { db, homework } = ready();
    setHomeworkVisibleFrom(db, homework, "2027-01-18", noon("2027-01-14"));
    assert.deepEqual(servableHomeworkPaths(db, "anna", noon("2027-01-17")), []);
    assert.deepEqual(servableHomeworkPaths(db, "anna", noon("2027-01-18")), [handout]);
    assert.deepEqual(everyHomeworkHandoutPath(db), [handout]);
    // The gate asks with the real clock: a visible-from date in the past serves, one ahead does not.
    const check = (attachment) => handoutAttachmentCheck(db, session("anna", { student: true, "4ahif": true }), attachment, { username: "anna", teacher: false });
    setHomeworkVisibleFrom(db, homework, "2027-07-02");
    const future = viennaToday() < "2027-07-02";
    assert.equal(await check("WMC/starter.zip"), !future, "before the visible-from date");
    setHomeworkVisibleFrom(db, homework, "2026-09-07");
    assert.equal(await check("WMC/starter.zip"), true, "the archive its handout links");
    assert.equal(await check("WMC/solution.png"), false, "inside the private variant");
    const teacher = (attachment) => handoutAttachmentCheck(db, session("tea", { teacher: true }), attachment, { username: "tea", teacher: true });
    assert.equal(await teacher("WMC/solution.png"), true, "the solution page's");
  });
});

describe("the homework on /exam/my", () => {
  test("without a platform, assignment only, held back by a future date, past due moved to earlier, neither never", () => {
    const { db, course, homework } = seeded();
    const onlyAssignment = createColumn(db, course.id, { kind: "homework", name: "HÜ 5", date: "2027-01-28" }).id;
    const neither = createColumn(db, course.id, { kind: "homework", name: "HÜ 6", date: "2027-01-29" }).id;
    setHomeworkHandout(db, homework, plain, noon("2027-01-11"));
    const without = homeworkOf(db, "anna", "2027-01-13");
    assert.deepEqual(
      without.open.map(({ id, acceptLink, handoutLink }) => ({ id, acceptLink, handoutLink })),
      [{ id: homework, acceptLink: null, handoutLink: `/exam/my/homework/${homework}/handout` }],
      "without a platform: the handout's homework only"
    );
    const link = withAssignment(db, onlyAssignment, "hue-5");
    assert.deepEqual(
      homeworkOf(db, "anna", "2027-01-13").open.map(({ id, acceptLink, handoutLink }) => ({ id, acceptLink, handoutLink })),
      [
        { id: homework, acceptLink: null, handoutLink: `/exam/my/homework/${homework}/handout` },
        { id: onlyAssignment, acceptLink: link, handoutLink: null },
      ],
      "an assignment only, listed as before"
    );
    setHomeworkHandout(db, onlyAssignment, plain, noon("2027-01-13"));
    setHomeworkVisibleFrom(db, onlyAssignment, "2027-01-18", noon("2027-01-13"));
    assert.deepEqual(homeworkOf(db, "anna", "2027-01-13").open.map(({ id }) => id), [homework], "held back by a future visible-from, assignment or not");
    assert.deepEqual(homeworkOf(db, "anna", "2027-01-18").open.map(({ id }) => id), [homework, onlyAssignment]);
    const later = homeworkOf(db, "anna", "2027-01-30");
    assert.deepEqual(later.open, []);
    assert.deepEqual(later.earlier.map(({ id }) => id), [onlyAssignment, homework], "past due, the latest first");
    assert.ok(!later.earlier.some((entry) => entry.id === neither), "neither handout nor assignment never");
  });
});

describe("deleting a homework", () => {
  test("the column takes its handout record and values; the file stays", () => {
    const { db, homework } = seeded();
    setHomeworkHandout(db, homework, handout, noon("2027-01-11"));
    setHomeworkVariables(db, homework, { DEADLINE_TIME: "23:59" });
    assert.equal(getColumn(db, homework).handout.path, handout, "the column carries its handout");
    db.prepare("DELETE FROM assessment WHERE id = ?").run(homework);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM homework_handout").get().n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM homework_variable").get().n, 0);
    assert.ok(fs.existsSync(path.join(corpus, handout)));
  });
});

describe("the homework routes", () => {
  /** The module served over HTTP against a fresh database, with `renderHandout` recording its calls. */
  async function served() {
    const dbPath = temporaryPath();
    const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
    process.env.EXAM_DB_PATH = dbPath;
    delete process.env.SCHOOL_PERIODS;
    const renders = [];
    const started = await init({
      startPage: () => "/index.html",
      renderHandout: async (corpusPath, req, options) => {
        renders.push({ corpusPath, ...options });
        return `<p>${corpusPath}</p>`;
      },
    });
    assert.equal(started.active, true, started.reason);
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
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
    const ask = async (url, as, roles, { method = "GET", body } = {}) => {
      const answer = await saved.fetch(`${base}${url}`, {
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
      global.fetch = saved.fetch;
      if (saved.path === undefined) delete process.env.EXAM_DB_PATH;
      else process.env.EXAM_DB_PATH = saved.path;
      if (saved.periods !== undefined) process.env.SCHOOL_PERIODS = saved.periods;
    };
    return { db, ask, renders, close };
  }

  /** The year around today, so the real clock is inside it, with 4ahif (anna), 4bhif (zoe), the course WMC and HÜ 4 due in a week. */
  function seedServed(db) {
    const today = viennaToday();
    const shift = (days) => new Date(Date.parse(`${today}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
    const year = createYear(db, { name: "2026/27", startsOn: shift(-200), summerStartsOn: shift(-10), endsOn: shift(150) });
    const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }] });
    createClass(db, year.id, { name: "4bhif", students: [{ username: "zoe" }] });
    enterTeacher(db, klass.id);
    const course = createCourse(db, klass.id, { subject: "WMC", weights });
    const homework = createColumn(db, course.id, { kind: "homework", name: "HÜ 4", date: shift(7) }).id;
    const participation = createColumn(db, course.id, { kind: "plusminus", name: "Mitarbeit", date: shift(-1) }).id;
    return { year, course, homework, participation, shift, today };
  }

  test("a teacher sets the handout through the dialog's route; other kinds, students and other teachers are refused", async () => {
    const app = await served();
    try {
      const { db, ask } = app;
      const { homework, participation, shift, today } = seedServed(db);
      for (const [as, roles] of [
        ["anna", "student"],
        ["tdent", "student"],
        ["fremd", "teacher"],
      ]) {
        assert.ok([403, 404].includes((await ask(`/api/columns/${homework}/handout`, as, roles)).status), `${as} as ${roles} reads`);
        assert.ok([403, 404].includes((await ask(`/api/columns/${homework}/handout`, as, roles, { method: "PUT", body: { path: plain } })).status), `${as} writes`);
      }
      assert.equal(getHomeworkHandout(db, homework).path, null, "nothing was written");
      const other = await ask(`/api/columns/${participation}/handout`, "tdent", "teacher", { method: "PUT", body: { path: plain } });
      assert.equal(other.status, 400, "another kind");
      assert.equal((await ask(`/api/columns/${participation}/handout`, "tdent", "teacher")).status, 400);
      const chosen = await ask(`/api/columns/${homework}/handout`, "tdent", "teacher", { method: "PUT", body: { path: handout } });
      assert.equal(chosen.status, 200);
      assert.equal(chosen.json.visibleFrom, today);
      assert.deepEqual(chosen.json.missing, ["REPO_LINK", "DEADLINE_TIME"]);
      const missing = await ask(`/api/columns/${homework}/handout`, "tdent", "teacher", { method: "PUT", body: { path: "WMC/Gone.md" } });
      assert.equal(missing.status, 400);
      assert.equal(missing.json.problems[0].field, "handout");
      const auto = await ask(`/api/columns/${homework}/handout`, "tdent", "teacher", { method: "PUT", body: { variables: { CLASS: "x" } } });
      assert.equal(auto.status, 400);
      const filled = await ask(`/api/columns/${homework}/handout`, "tdent", "teacher", {
        method: "PUT",
        body: { variables: { REPO_LINK: "https://example.org/repo", DEADLINE_TIME: "23:59" }, visibleFrom: shift(1) },
      });
      assert.deepEqual(filled.json.missing, []);
      assert.equal(filled.json.visible, false);
      assert.equal((await ask(`/api/columns/${homework}/handout`, "tdent", "teacher")).json.visibleFrom, shift(1));
    } finally {
      await app.close();
    }
  });

  test("the teacher's preview, solution and prints; the student's page from the visible-from date; /exam/my links it", async () => {
    const app = await served();
    try {
      const { db, ask, renders } = app;
      const { homework, participation, shift } = seedServed(db);
      setHomeworkHandout(db, homework, handout);
      setHomeworkVisibleFrom(db, homework, shift(1));
      const blocked = await ask(`/homework/${homework}/handout/print`, "tdent", "teacher");
      assert.equal(blocked.status, 409, "a print with values missing");
      assert.match(blocked.text, /DEADLINE_TIME/);
      setHomeworkVariables(db, homework, { REPO_LINK: "https://example.org/repo", DEADLINE_TIME: "23:59" });
      for (const suffix of ["preview", "solution", "print", "solution/print"]) {
        const page = await ask(`/homework/${homework}/handout/${suffix}`, "tdent", "teacher");
        assert.equal(page.status, 200, suffix);
        const render = renders.at(-1);
        assert.equal(render.corpusPath, handout);
        assert.equal(render.variantPrivate, suffix.startsWith("solution"), suffix);
        assert.equal(render.vars.DEADLINE_TIME, "23:59");
      }
      assert.equal((await ask(`/homework/${homework}/handout/preview`, "anna", "student")).text, "UNMATCHED", "no teacher's page for a student");
      assert.equal((await ask(`/homework/${participation}/handout/preview`, "tdent", "teacher")).status, 404, "another kind");
      assert.equal((await ask(`/homework/${homework}/handout/preview`, "fremd", "teacher")).status, 404, "another class's teacher");

      assert.equal((await ask(`/my/homework/${homework}/handout`, "anna", "student")).status, 404, "before the visible-from date");
      let my = await ask("/api/my/homework", "anna", "student");
      assert.deepEqual(my.json, { open: [], earlier: [] }, "held back");
      setHomeworkVisibleFrom(db, homework, shift(0));
      const page = await ask(`/my/homework/${homework}/handout`, "anna", "student");
      assert.equal(page.status, 200);
      assert.equal(renders.at(-1).variantPrivate, false);
      assert.equal(renders.at(-1).optional, false);
      assert.equal(renders.at(-1).vars.DUE_DATE, shift(7).split("-").reverse().join("."));
      assert.doesNotMatch(page.text, /handout-watch/);
      const refused = await ask(`/my/homework/${homework}/handout`, "zoe", "student");
      assert.equal(refused.status, 404, "a student of another class");
      assert.doesNotMatch(refused.text, /Greeting/);
      my = await ask("/api/my/homework", "anna", "student");
      assert.deepEqual(my.json.open.map((entry) => [entry.name, entry.handoutLink]), [["HÜ 4", `/exam/my/homework/${homework}/handout`]]);
      const list = await ask("/my", "anna", "student");
      assert.match(list.text, new RegExp(`/exam/my/homework/${homework}/handout`));
      assert.doesNotMatch(list.text, /sl-exam-my-homework-link/, "no accept link without an assignment");

      updateColumn(db, homework, { date: shift(-1) });
      my = await ask("/api/my/homework", "anna", "student");
      assert.deepEqual(my.json.open, []);
      assert.deepEqual(my.json.earlier.map((entry) => entry.id), [homework], "past due: earlier homework");
      assert.match((await ask("/my", "anna", "student")).text, /<details class="sl-exam-my-homework-earlier">/);
    } finally {
      await app.close();
    }
  });

  test("deleting the homework column removes its handout record; the closed year refuses the dialog's writes", async () => {
    const app = await served();
    try {
      const { db, ask } = app;
      const { homework, year } = seedServed(db);
      setHomeworkHandout(db, homework, handout);
      const column = await ask(`/api/assessments/${homework}`, "tdent", "teacher", { method: "DELETE" });
      assert.equal(column.status, 200);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM homework_handout").get().n, 0);
      assert.ok(fs.existsSync(path.join(corpus, handout)), "the file stays");

      const again = createColumn(db, getColumnCourse(db, year), { kind: "homework", name: "HÜ 5", date: year.startsOn }).id;
      const next = createYear(db, { name: "2099/00", startsOn: "2099-09-07", summerStartsOn: "2100-02-15", endsOn: "2100-07-02" });
      setCurrentYear(db, next.id);
      db.prepare("UPDATE school_year SET closed_at = 'x' WHERE id = ?").run(year.id);
      assert.equal((await ask(`/api/columns/${again}/handout`, "tdent", "teacher", { method: "PUT", body: { path: plain } })).status, 409);
    } finally {
      await app.close();
    }
  });
});

/** The id of the one course of `year`. */
function getColumnCourse(db, year) {
  return db.prepare("SELECT k.id FROM course k JOIN class c ON c.id = k.class_id WHERE c.school_year_id = ? LIMIT 1").get(year.id).id;
}
