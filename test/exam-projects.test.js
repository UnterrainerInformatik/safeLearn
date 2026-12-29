/**
 * A gradebook project's handouts (`project-handout`), unit by unit: the
 * migration that adds them, the project's handouts and their groups, the
 * group table's writes and the even distribution, the variables with
 * `CLASS`, `DATE` and `DUE_DATE`, the run the teacher starts and ends,
 * copying a project into another course, who is served a project's handout,
 * which attachments that opens, deleting a project, and the routes with
 * their rights.
 *
 * No browser, no login, no server of the instance: every database lives in a
 * temporary directory, the corpus is a fixture scanned from another, and both
 * are removed after the check. The same behaviour against a running instance
 * is `test/exam.test.js`; the MCP tools are `test/mcp-tools.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, afterEach, before, describe, test } from "node:test";
import express from "express";

import { addToRoster, closeYear, createClass, createCourse, createYear, removeFromRoster, setCurrentYear } from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { courseColumns, createColumn, deleteColumn, setResult, updateColumn } from "../exam/gradebook.js";
import {
  addProjectHandout,
  copyProject,
  courseProjects,
  distributeProjectGroups,
  endProject,
  getProject,
  moveProjectHandout,
  projectPrintBlockers,
  projectVariablesFor,
  removeProjectHandout,
  replaceProjectHandout,
  runningProjectsOf,
  servableProjectHandout,
  setProjectGroup,
  setProjectGroups,
  setProjectHandouts,
  setProjectPlannedStart,
  setProjectVariables,
  startProject,
} from "../exam/projects.js";
import { listTests, viennaDate } from "../exam/tests.js";
import { handoutAttachmentCheck } from "../exam/handout.js";
import { init } from "../exam/index.js";
import { scanFiles } from "../obsidian.js";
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-projects-"));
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

const projectOne = [
  "@@@ teacher",
  "# Projekt - %%var CLASS%% - %%var DATE%% bis %%var DUE_DATE%%",
  "Repository: %%var REPO_LINK%%",
  "[[starter.zip]]",
  "@@@ #variant-private",
  "SOLUTION-ONE",
  "![[solution.png]]",
  "@@@",
  "",
].join("\n");

before(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-projects-corpus-"));
  for (const file of ["POS/starter.zip", "POS/solution.png", "POS/two.png"]) write(file);
  write("POS/Projekt-01.md", projectOne);
  write("POS/Projekt-02.md", "@@@ teacher\n# Projekt 2\n![[two.png]]\nKey: %%var API_KEY%%\n");
  for (const n of ["03", "04", "05", "06", "07", "08", "09", "10", "11"]) write(`POS/Projekt-${n}.md`, `@@@ teacher\n# Projekt ${n}\n`);
  write("POS/Open.md", "# Open to everyone\n");
  write("POS/Dated.md", "@@@ teacher\n# Am %%var DATE%%\n");
  await scan();
});

after(() => {
  fs.rmSync(corpus, { recursive: true, force: true });
});

const year2026 = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
const students = (count, prefix = "s") => Array.from({ length: count }, (_, index) => ({ username: `${prefix}${String(index + 1).padStart(2, "0")}` }));

/** A database with 2026/27, the class 4bhif with `count` students and the course POS weighing projects 15 %, and the project Webshop. */
function seeded(count = 6) {
  const { db } = openDatabase(temporaryPath());
  openDatabases.push(db);
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4bhif", students: students(count) });
  const course = createCourse(db, klass.id, { subject: "POS", language: "de", weights });
  const project = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2027-01-20" });
  return { db, year, klass, course, project: project.id };
}

/** The path each student of the project is served by group, username → path. */
function pathsByStudent(db, id) {
  const project = getProject(db, id);
  const byGroup = new Map(project.handouts.map((handout) => [handout.group, handout.path]));
  return Object.fromEntries(project.students.map((student) => [student.username, byGroup.get(student.group)]));
}

const keyOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};
const inMinutes = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();
const dotted = (iso) => viennaDate(iso).split("-").reverse().join(".");

/** A session as passport leaves it on `req`, without an account lookup. */
function session(username, groups) {
  return {
    protocol: "https",
    get: (header) => (header.toLowerCase() === "host" ? "learn.example" : undefined),
    originalUrl: "/exam/my/projects/1/handout",
    query: {},
    headers: {},
    session: {},
    user: { name: username, preferred_username: username, rolesCalculated: JSON.stringify(groups) },
  };
}

describe("the migration to project handouts", () => {
  test("existing projects read as not started without handouts, their results stay, and a closed year's project refuses every write", () => {
    const dbPath = temporaryPath();
    const db = new DatabaseSync(dbPath);
    openDatabases.push(db);
    db.exec("PRAGMA foreign_keys = ON");
    migrate(db, dbPath, readMigrations().slice(0, 33));
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4bhif", students: students(2) });
    const course = createCourse(db, klass.id, { subject: "POS", weights });
    const project = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2027-01-20" });
    setResult(db, project.id, "s01", { grade: 2 });
    const before = db.prepare("SELECT * FROM manual_entry ORDER BY id").all().map((row) => ({ ...row }));
    migrate(db, dbPath);
    const read = getProject(db, project.id);
    assert.equal(read.state, "notStarted");
    assert.deepEqual(read.handouts, []);
    assert.deepEqual(read.variables, []);
    assert.deepEqual(read.groups, []);
    assert.deepEqual(db.prepare("SELECT * FROM manual_entry ORDER BY id").all().map((row) => ({ ...row })), before.map((row) => ({ ...row, exam_mode: null, own_competences: 0 })), "every result unchanged, with the later columns of an exam's result empty");
    assert.deepEqual(courseProjects(db, course.id), [{ id: project.id, name: "Webshop", date: "2027-01-20", state: "notStarted", handouts: 0 }]);

    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" });
    setCurrentYear(db, next.id);
    closeYear(db, year.id, "2027-08-01");
    assert.throws(() => db.prepare("INSERT INTO project_handout (assessment_id, position, path) VALUES (?, 1, 'POS/Projekt-01.md')").run(project.id), /school year closed/);
    assert.throws(() => db.prepare("INSERT INTO project_run (assessment_id, planned_start) VALUES (?, '2027-01-01')").run(project.id), /school year closed/);
    assert.equal(keyOf(() => addProjectHandout(db, project.id, "POS/Projekt-01.md")), "exam.errors.years.closed");
  });

  test("only a project takes handouts, groups, values and a run", () => {
    const { db, course } = seeded();
    const homework = createColumn(db, course.id, { kind: "homework", name: "Essay", date: "2026-10-01" });
    for (const sql of [
      "INSERT INTO project_handout (assessment_id, position, path) VALUES (?, 1, 'POS/Projekt-01.md')",
      "INSERT INTO project_run (assessment_id) VALUES (?)",
      "INSERT INTO project_variable (assessment_id, name, value) VALUES (?, 'X', 'y')",
      "INSERT INTO project_group (assessment_id, username) VALUES (?, 's01')",
    ]) {
      assert.throws(() => db.prepare(sql).run(homework.id), /not a project/, sql);
    }
    assert.equal(keyOf(() => getProject(db, homework.id)), "exam.errors.projects.notProject");
  });
});

describe("a project's handouts", () => {
  test("are added at the end up to ten, each one group; an eleventh and a missing file are refused; an open file is warned about", () => {
    const { db, project } = seeded();
    const first = addProjectHandout(db, project, "POS/Projekt-01.md");
    assert.deepEqual(first.classReadable, []);
    assert.deepEqual(addProjectHandout(db, project, "POS/Open.md").classReadable, ["POS/Open.md"], "set, with the warning");
    for (const n of ["03", "04", "05", "06", "07", "08", "09", "10"]) addProjectHandout(db, project, `POS/Projekt-${n}.md`);
    const full = getProject(db, project);
    assert.deepEqual(full.handouts.map((handout) => handout.group), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(full.handouts[1].classReadable, true);
    assert.equal(keyOf(() => addProjectHandout(db, project, "POS/Projekt-11.md")), "exam.errors.projects.tooManyHandouts");
    assert.equal(keyOf(() => replaceProjectHandout(db, project, 2, "POS/Nothing.md")), "exam.errors.handouts.notFound");
    assert.equal(getProject(db, project).handouts[1].path, "POS/Open.md", "nothing changed");
    replaceProjectHandout(db, project, 2, "POS/Projekt-01.md");
    assert.equal(getProject(db, project).handouts[1].path, "POS/Projekt-01.md", "the same file for two groups");
  });

  test("reordering moves each group with its file, the students of group 1 included", () => {
    const { db, project } = seeded(6);
    for (const n of ["01", "02", "03"]) addProjectHandout(db, project, `POS/Projekt-${n}.md`);
    setProjectGroups(db, project, { 2: ["s03", "s04"], 3: ["s05"] });
    const before = pathsByStudent(db, project);
    const moved = moveProjectHandout(db, project, 2, 1);
    assert.deepEqual(moved.handouts.map((handout) => handout.path), ["POS/Projekt-02.md", "POS/Projekt-01.md", "POS/Projekt-03.md"]);
    assert.deepEqual(pathsByStudent(db, project), before, "every student keeps their file");
    assert.deepEqual(moved.groups.find((group) => group.group === 1).usernames.sort(), ["s03", "s04"], "the moved handout's students are shown in group 1");
    moveProjectHandout(db, project, 1, 3);
    assert.deepEqual(pathsByStudent(db, project), before);
  });

  test("removing one puts its students into group 1, moves the later groups up and counts the moved students", () => {
    const { db, project } = seeded(10);
    for (const n of ["01", "02", "03", "04"]) addProjectHandout(db, project, `POS/Projekt-${n}.md`);
    setProjectGroups(db, project, { 3: ["s01", "s02", "s03", "s04", "s05"], 4: ["s06", "s07"] });
    const removed = removeProjectHandout(db, project, 3);
    assert.equal(removed.moved, 5);
    assert.deepEqual(removed.handouts.map((handout) => handout.path), ["POS/Projekt-01.md", "POS/Projekt-02.md", "POS/Projekt-04.md"]);
    const groups = Object.fromEntries(removed.groups.map((group) => [group.group, group.usernames.sort()]));
    assert.deepEqual(groups[3], ["s06", "s07"], "former group 4 is group 3 with its students and file");
    assert.ok(["s01", "s02", "s03", "s04", "s05"].every((username) => groups[1].includes(username)));
    assert.equal(removeProjectHandout(db, project, 1).moved, 0, "group 1's own students stay in group 1");
  });

  test("as a whole list keep each position's group, add and remove behind, check every path first, and refuse emptying a running project", () => {
    const { db, project } = seeded(4);
    setProjectHandouts(db, project, ["POS/Projekt-01.md", "POS/Projekt-02.md", "POS/Projekt-03.md"]);
    setProjectGroups(db, project, { 2: ["s01"], 3: ["s02"] });
    const changed = setProjectHandouts(db, project, ["POS/Projekt-04.md", "POS/Projekt-05.md"]);
    assert.equal(changed.moved, 1, "group 3's student");
    assert.deepEqual(changed.handouts.map((handout) => handout.path), ["POS/Projekt-04.md", "POS/Projekt-05.md"]);
    assert.equal(changed.students.find((student) => student.username === "s01").group, 2, "group 2 stays group 2");
    assert.equal(changed.students.find((student) => student.username === "s02").group, 1);
    assert.equal(keyOf(() => setProjectHandouts(db, project, ["POS/Projekt-01.md", "POS/Nothing.md"])), "exam.errors.handouts.notFound");
    assert.equal(keyOf(() => setProjectHandouts(db, project, Array(11).fill("POS/Projekt-01.md"))), "exam.errors.projects.tooManyHandouts");
    assert.deepEqual(getProject(db, project).handouts.map((handout) => handout.path), ["POS/Projekt-04.md", "POS/Projekt-05.md"], "nothing changed");
    assert.deepEqual(setProjectHandouts(db, project, ["POS/Open.md"]).classReadable, ["POS/Open.md"]);
    startProject(db, project);
    assert.equal(keyOf(() => setProjectHandouts(db, project, [])), "exam.errors.projects.lastHandoutRunning");
    assert.equal(keyOf(() => removeProjectHandout(db, project, 1)), "exam.errors.projects.lastHandoutRunning");
  });
});

describe("the group table", () => {
  test("everyone starts in group 1, a late joiner too; a student is moved alone; a list is all or nothing", () => {
    const { db, klass, project } = seeded(4);
    for (const n of ["01", "02", "03"]) addProjectHandout(db, project, `POS/Projekt-${n}.md`);
    assert.deepEqual(getProject(db, project).groups.map((group) => group.count), [4, 0, 0]);
    assert.deepEqual(setProjectGroup(db, project, "s01", 3).counts, [{ group: 1, count: 3 }, { group: 2, count: 0 }, { group: 3, count: 1 }]);
    assert.equal(keyOf(() => setProjectGroup(db, project, "s01", 4)), "exam.errors.projects.noSuchGroup");
    assert.equal(keyOf(() => setProjectGroup(db, project, "zoe", 2)), "exam.errors.projects.notOnRoster");
    let refusal;
    try {
      setProjectGroups(db, project, { 2: ["s02", "zoe", "s02"], 4: ["s03"] });
    } catch (error) {
      refusal = error;
    }
    assert.equal(refusal?.key, "exam.errors.projects.groupsRefused");
    assert.deepEqual(refusal.problems.map((problem) => problem.key).sort(), ["exam.errors.projects.namedTwice", "exam.errors.projects.noSuchGroup", "exam.errors.projects.notOnRoster"]);
    assert.deepEqual(getProject(db, project).groups.map((group) => group.count), [3, 0, 1], "no group changed");
    setProjectGroups(db, project, { 2: ["s02", "S03"] });
    assert.deepEqual(getProject(db, project).groups.map((group) => group.usernames), [["s04"], ["s02", "s03"], ["s01"]], "those not named keep theirs");
    addToRoster(db, klass.id, { username: "s05" });
    assert.equal(getProject(db, project).students.find((student) => student.username === "s05").group, 1, "a late joiner");
  });

  test("distributing evenly puts 23 students into groups of 5, 5, 5, 4 and 4, every one of them once", () => {
    const { db, project } = seeded(23);
    for (const n of ["01", "02", "03", "04", "05"]) addProjectHandout(db, project, `POS/Projekt-${n}.md`);
    const distributed = distributeProjectGroups(db, project);
    assert.deepEqual(distributed.counts.map((group) => group.count), [5, 5, 5, 4, 4]);
    assert.equal(new Set(distributed.groups.flatMap((group) => group.usernames)).size, 23);
    setProjectGroup(db, project, distributed.groups[0].usernames[0], 5);
    assert.deepEqual(getProject(db, project).groups.map((group) => group.count), [4, 5, 5, 4, 5], "every group stays changeable");
  });

  test("a leaver keeps their group and gets it back on return; the table lists only those on the roster", () => {
    const { db, klass, project } = seeded(3);
    for (const n of ["01", "02"]) addProjectHandout(db, project, `POS/Projekt-${n}.md`);
    setProjectGroup(db, project, "s02", 2);
    removeFromRoster(db, klass.id, "s02");
    assert.deepEqual(getProject(db, project).students.map((student) => student.username), ["s01", "s03"]);
    assert.equal(keyOf(() => setProjectGroup(db, project, "s02", 1)), "exam.errors.projects.notOnRoster");
    addToRoster(db, klass.id, { username: "s02" });
    assert.equal(getProject(db, project).students.find((student) => student.username === "s02").group, 2);
  });
});

describe("a project's variables and run", () => {
  test("list the resolving handouts' names in order, CLASS, DATE and DUE_DATE filled by the module and never set", () => {
    const { db, project } = seeded();
    setProjectHandouts(db, project, ["POS/Projekt-01.md", "POS/Projekt-02.md"]);
    const variables = getProject(db, project).variables;
    assert.deepEqual(variables.map((variable) => variable.name), ["CLASS", "DATE", "DUE_DATE", "REPO_LINK", "API_KEY"]);
    assert.deepEqual(variables.slice(0, 3).map(({ value, auto, missing }) => ({ value, auto, missing })), [
      { value: "4BHIF", auto: true, missing: false },
      { value: null, auto: true, missing: false },
      { value: "20.01.2027", auto: true, missing: false },
    ]);
    for (const name of ["CLASS", "DATE", "DUE_DATE"]) assert.equal(keyOf(() => setProjectVariables(db, project, { [name]: "x" })), "exam.errors.projects.variableAuto", name);
    assert.equal(keyOf(() => setProjectVariables(db, project, { REPO_LINK: "a %% b" })), "exam.errors.tests.variableValue");
    assert.equal(keyOf(() => setProjectVariables(db, project, { REPO_LINK: "x", lower: "y" })), "exam.errors.tests.variableName");
    assert.equal(getProject(db, project).variables[3].value, null, "a refusal writes nothing");
    setProjectVariables(db, project, { REPO_LINK: " https://classroom.github.com/a/xyz " });
    assert.equal(projectVariablesFor(db, project).REPO_LINK, "https://classroom.github.com/a/xyz");
    setProjectVariables(db, project, { REPO_LINK: "" });
    assert.equal(projectVariablesFor(db, project).REPO_LINK, undefined, "an empty value is none");
  });

  test("starting is refused without a handout, with one that does not resolve or a value missing, naming them; it keeps its first day", () => {
    const { db, course, project } = seeded();
    assert.equal(keyOf(() => startProject(db, project)), "exam.errors.projects.noHandout");
    setProjectHandouts(db, project, ["POS/Projekt-01.md", "POS/Projekt-03.md"]);
    db.prepare("UPDATE project_handout SET path = 'POS/Renamed.md' WHERE position = 2").run();
    let refusal;
    try {
      startProject(db, project);
    } catch (error) {
      refusal = error;
    }
    assert.equal(refusal.key, "exam.errors.projects.handoutsBroken");
    assert.match(refusal.message, /2: POS\/Renamed\.md/);
    assert.equal(getProject(db, project).handouts[1].resolves, false);
    removeProjectHandout(db, project, 2);
    try {
      startProject(db, project);
    } catch (error) {
      refusal = error;
    }
    assert.equal(refusal.key, "exam.errors.projects.variablesMissing");
    assert.match(refusal.message, /REPO_LINK/);
    assert.equal(getProject(db, project).state, "notStarted");
    setProjectVariables(db, project, { REPO_LINK: "https://example.org" });
    setProjectPlannedStart(db, project, "2026-12-14");
    assert.equal(projectVariablesFor(db, project).DATE, "14.12.2026", "the planned start before the start");
    const first = inMinutes(-60 * 24 * 3);
    const started = startProject(db, project, first);
    assert.equal(started.state, "running");
    assert.equal(projectVariablesFor(db, project).DATE, dotted(first), "the first start");
    assert.equal(keyOf(() => startProject(db, project)), "exam.errors.projects.running");
    assert.equal(endProject(db, project).state, "ended");
    assert.equal(keyOf(() => endProject(db, project)), "exam.errors.projects.notRunning");
    assert.equal(startProject(db, project).state, "running", "started again");
    assert.equal(projectVariablesFor(db, project).DATE, dotted(first), "DATE stays the first start's day");
    updateColumn(db, project, { date: "2027-01-27" });
    assert.equal(projectVariablesFor(db, project).DUE_DATE, "27.01.2027", "DUE_DATE follows the gradebook's date");
    assert.deepEqual(courseProjects(db, course.id)[0], { id: project, name: "Webshop", date: "2027-01-27", state: "running", handouts: 1 });
  });

  test("a print is kept back by its own handout's names without a value, DATE among them while there is no date", () => {
    const { db, project } = seeded();
    setProjectHandouts(db, project, ["POS/Dated.md", "POS/Projekt-02.md"]);
    assert.deepEqual(projectPrintBlockers(db, project, 1), ["DATE"]);
    assert.deepEqual(projectPrintBlockers(db, project, 2), ["API_KEY"]);
    setProjectPlannedStart(db, project, "2026-12-14");
    assert.deepEqual(projectPrintBlockers(db, project, 1), []);
    setProjectPlannedStart(db, project, null);
    assert.deepEqual(projectPrintBlockers(db, project, 1), ["DATE"]);
  });

  test("a project still running when its year is closed counts as ended, and refuses every write", () => {
    const { db, year, project } = seeded();
    setProjectHandouts(db, project, ["POS/Projekt-03.md"]);
    startProject(db, project);
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" });
    setCurrentYear(db, next.id);
    closeYear(db, year.id, "2027-08-01");
    const read = getProject(db, project);
    assert.equal(read.state, "ended");
    assert.ok(read.endedAt);
    assert.equal(servableProjectHandout(db, "s01", project), null);
    for (const write of [() => endProject(db, project), () => startProject(db, project), () => setProjectGroup(db, project, "s01", 1), () => setProjectVariables(db, project, { X: "y" })]) {
      assert.equal(keyOf(write), "exam.errors.years.closed");
    }
  });

  test("a running project is not deleted; an ended one goes with its handouts, groups, values and run", () => {
    const { db, project } = seeded();
    setProjectHandouts(db, project, ["POS/Projekt-01.md", "POS/Projekt-03.md"]);
    setProjectGroup(db, project, "s01", 2);
    setProjectVariables(db, project, { REPO_LINK: "x" });
    startProject(db, project);
    assert.equal(keyOf(() => deleteColumn(db, project)), "exam.errors.projects.deleteRunning");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM project_handout").get().n, 2, "unchanged");
    const column = courseColumns(db, getProject(db, project).courseId).find((candidate) => candidate.id === project);
    assert.deepEqual([column.handouts, column.projectState], [2, "running"], "the sheet's dialog says so");
    endProject(db, project);
    deleteColumn(db, project);
    for (const table of ["project_handout", "project_group", "project_variable", "project_run"]) {
      assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, table);
    }
  });
});

describe("copying a project", () => {
  /** The source project with five handouts, groups, a value, a planned start, a mark column and a result, running. */
  function prepared(db, course, project) {
    setProjectHandouts(db, project, ["POS/Projekt-01.md", "POS/Projekt-03.md", "POS/Projekt-04.md", "POS/Projekt-05.md", "POS/Projekt-06.md"]);
    setProjectGroups(db, project, { 2: ["s01"], 5: ["s02"] });
    setProjectVariables(db, project, { REPO_LINK: "https://example.org" });
    setProjectPlannedStart(db, project, "2026-12-14");
    createColumn(db, course.id, { kind: "projectmark", projectId: project, name: "Zwischenstand", date: "2027-01-10" });
    setResult(db, project, "s01", { grade: 1 });
    updateColumn(db, project, { weight: 150 });
    startProject(db, project);
  }

  test("makes a project of the target that has not started, with the handouts in order and the set values, and nothing else", () => {
    const { db, year, course, project } = seeded();
    prepared(db, course, project);
    const other = createClass(db, year.id, { name: "4chif", students: students(3, "c") });
    const target = createCourse(db, other.id, { subject: "POS", weights });
    const before = getProject(db, project);
    const copy = copyProject(db, project, target.id, { date: "2027-01-27" });
    assert.notEqual(copy.id, project);
    assert.equal(copy.name, "Webshop");
    assert.equal(copy.date, "2027-01-27");
    assert.equal(copy.weight, 150, "the source column's weight");
    assert.equal(copy.state, "notStarted");
    assert.equal(copy.plannedStart, null);
    assert.deepEqual(copy.handouts.map((handout) => handout.path), before.handouts.map((handout) => handout.path));
    assert.deepEqual(copy.groups.map((group) => group.count), [3, 0, 0, 0, 0], "everyone in group 1");
    assert.deepEqual(projectVariablesFor(db, copy.id), { CLASS: "4CHIF", DUE_DATE: "27.01.2027", REPO_LINK: "https://example.org" });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment WHERE project_id = ?").get(copy.id).n, 0, "no +/- column");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM manual_entry WHERE assessment_id = ?").get(copy.id).n, 0, "no result");
    assert.deepEqual(getProject(db, project), before, "the source is unchanged and still running");
    const own = copyProject(db, project, course.id, { name: "Webshop 2", date: "2027-03-01" });
    assert.deepEqual([own.name, own.courseId], ["Webshop 2", course.id], "into its own course");
  });

  test("is refused for a course weighing projects 0 %, a date outside the target's year and a closed year, creating nothing", () => {
    const { db, year, klass, course, project } = seeded();
    prepared(db, course, project);
    const unused = createCourse(db, klass.id, { subject: "WMC" });
    const count = () => db.prepare("SELECT COUNT(*) AS n FROM assessment WHERE kind = 'project'").get().n;
    assert.equal(keyOf(() => copyProject(db, project, unused.id, { date: "2027-01-27" })), "exam.errors.projects.copyNotInUse");
    assert.equal(keyOf(() => copyProject(db, project, course.id, { date: "2027-08-01" })), "exam.errors.projects.copyDateRange");
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" });
    setCurrentYear(db, next.id);
    const nextClass = createClass(db, next.id, { name: "5bhif", students: students(1) });
    const nextCourse = createCourse(db, nextClass.id, { subject: "POS", weights });
    endProject(db, project);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(copyProject(db, project, nextCourse.id, { date: "2027-10-01" }).state, "notStarted", "a closed year's project is copied into an open one");
    assert.equal(keyOf(() => copyProject(db, project, course.id, { date: "2027-01-27" })), "exam.errors.years.closed");
    assert.equal(count(), 2, "the source and the one copy");
  });
});

describe("serving a project's handout", () => {
  test("only the student's group's handout, only while running, only on the roster", () => {
    const { db, year, klass, project } = seeded(3);
    setProjectHandouts(db, project, ["POS/Projekt-01.md", "POS/Projekt-02.md"]);
    setProjectVariables(db, project, { REPO_LINK: "x", API_KEY: "y" });
    setProjectGroup(db, project, "s02", 2);
    assert.equal(servableProjectHandout(db, "s01", project), null, "before the start");
    startProject(db, project, inMinutes(-1));
    assert.equal(servableProjectHandout(db, "s01", project).path, "POS/Projekt-01.md");
    assert.deepEqual(servableProjectHandout(db, "s02", project), { path: "POS/Projekt-02.md", group: 2, projectId: project, name: "Webshop", dueDate: "2027-01-20" });
    const other = createClass(db, year.id, { name: "4chif", students: [{ username: "zoe" }] });
    assert.ok(other);
    assert.equal(servableProjectHandout(db, "zoe", project), null, "a student of another class");
    assert.equal(servableProjectHandout(db, "tea", project), null, "a teacher on no roster");
    setProjectGroup(db, project, "s01", 2);
    assert.equal(servableProjectHandout(db, "s01", project).path, "POS/Projekt-02.md", "a move takes effect at once");
    removeFromRoster(db, klass.id, "s03");
    assert.equal(servableProjectHandout(db, "s03", project), null, "a leaver");
    db.prepare("UPDATE project_handout SET path = 'POS/Gone.md' WHERE position = 2").run();
    assert.equal(servableProjectHandout(db, "s01", project), null, "a handout that does not resolve is served to nobody");
    assert.deepEqual(
      runningProjectsOf(db, "s01").map(({ id, group, available }) => ({ id, group, available })),
      [{ id: project, group: 2, available: false }],
      "the Exams page still lists it, without its link"
    );
    db.prepare("UPDATE project_handout SET path = 'POS/Projekt-02.md' WHERE position = 2").run();
    endProject(db, project);
    assert.equal(servableProjectHandout(db, "s01", project), null, "after the end");
    assert.deepEqual(runningProjectsOf(db, "s01"), []);
  });

  test("an attachment is served while the handout referencing it is, under the student's views, and not after a move or the end", async () => {
    const { db, project } = seeded(2);
    setProjectHandouts(db, project, ["POS/Projekt-01.md", "POS/Projekt-02.md"]);
    setProjectVariables(db, project, { REPO_LINK: "x", API_KEY: "y" });
    const check = (username, attachment) => handoutAttachmentCheck(db, session(username, { student: true, "4bhif": true }), attachment, { username, teacher: false });
    assert.equal(await check("s01", "POS/starter.zip"), false, "before the start");
    startProject(db, project, inMinutes(-1));
    assert.equal(await check("s01", "POS/starter.zip"), true, "the archive its handout links");
    assert.equal(await check("s01", "POS/solution.png"), false, "inside the private variant");
    assert.equal(await check("s01", "POS/two.png"), false, "only another group's handout references it");
    setProjectGroup(db, project, "s01", 2);
    assert.equal(await check("s01", "POS/starter.zip"), false, "moved to group 2");
    assert.equal(await check("s01", "POS/two.png"), true);
    endProject(db, project);
    assert.equal(await check("s01", "POS/two.png"), false, "after the end");
    const teacher = (attachment) => handoutAttachmentCheck(db, session("tea", { teacher: true }), attachment, { username: "tea", teacher: true });
    assert.equal(await teacher("POS/solution.png"), true, "the solution page's");
  });
});

describe("the project routes", () => {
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

  test("are a course teacher's: a student, a teacher in student view and a teacher of another class get nothing", async () => {
    const app = await served();
    try {
      const { db } = app;
      const year = createYear(db, year2026);
      const klass = createClass(db, year.id, { name: "4bhif", students: students(2) });
      enterTeacher(db, klass.id);
      const course = createCourse(db, klass.id, { subject: "POS", weights });
      const project = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2027-01-20" }).id;
      const homework = createColumn(db, course.id, { kind: "homework", name: "Essay", date: "2026-10-01" }).id;
      const writes = [
        ["POST", `/api/projects/${project}/handouts`, { path: "POS/Projekt-03.md" }],
        ["PUT", `/api/projects/${project}/variables`, { values: { X: "y" } }],
        ["POST", `/api/projects/${project}/groups/distribute`, {}],
        ["POST", `/api/projects/${project}/start`, {}],
        ["POST", `/api/projects/${project}/copy`, { courseId: course.id, date: "2027-01-27" }],
      ];
      for (const [as, roles] of [
        ["s01", "student"],
        ["tdent", "student"],
        ["fremd", "teacher"],
      ]) {
        const read = await app.ask(`/api/projects/${project}`, as, roles);
        assert.equal(read.status, as === "fremd" ? 404 : 403, `${as} as ${roles} reads`);
        for (const [method, url, body] of writes) assert.ok([403, 404].includes((await app.ask(url, as, roles, { method, body })).status), `${as} ${method} ${url}`);
        assert.equal((await app.ask(`/projects/${project}`, as, roles)).text, "UNMATCHED", `${as}: no page`);
      }
      assert.equal(getProject(db, project).handouts.length, 0, "nothing was written");
      assert.equal(courseProjects(db, course.id).length, 1, "no copy");
      assert.equal((await app.ask(`/projects/${project}`, "tdent", "teacher")).status, 200, "the page");
      assert.equal((await app.ask(`/projects/${homework}`, "tdent", "teacher")).text, "UNMATCHED", "a homework column has no project page");
      assert.equal((await app.ask(`/api/projects/${homework}`, "tdent", "teacher")).status, 409, "not a project");
    } finally {
      await app.close();
    }
  });

  test("a teacher prepares and starts a project; the student is served their group's handout with its values until the end", async () => {
    const app = await served();
    try {
      const { db, ask, renders } = app;
      const year = createYear(db, year2026);
      const klass = createClass(db, year.id, { name: "4bhif", students: students(2) });
      enterTeacher(db, klass.id);
      const course = createCourse(db, klass.id, { subject: "POS", weights });
      const created = await ask(`/api/courses/${course.id}/assessments`, "tdent", "teacher", { method: "POST", body: { kind: "project", name: "Webshop", date: "2027-01-20" } });
      const project = created.json.id;
      assert.equal((await ask(`/api/projects/${project}/handouts`, "tdent", "teacher", { method: "POST", body: { path: "POS/Projekt-01.md" } })).status, 200);
      const second = await ask(`/api/projects/${project}/handouts`, "tdent", "teacher", { method: "POST", body: { path: "POS/Open.md" } });
      assert.deepEqual(second.json.classReadable, ["POS/Open.md"]);
      assert.equal((await ask(`/api/projects/${project}/groups/s02`, "tdent", "teacher", { method: "PUT", body: { group: 2 } })).json.counts[1].count, 1);
      assert.equal((await ask(`/api/projects/${project}/handouts/1/print`.replace("/api", ""), "tdent", "teacher")).status, 409, "a print without DATE and REPO_LINK");
      const refused = await ask(`/api/projects/${project}/start`, "tdent", "teacher", { method: "POST" });
      assert.equal(refused.status, 409);
      assert.match(refused.json.error, /REPO_LINK/);
      assert.equal((await ask(`/api/projects/${project}/variables`, "tdent", "teacher", { method: "PUT", body: { values: { DATE: "x" } } })).status, 400);
      await ask(`/api/projects/${project}/variables`, "tdent", "teacher", { method: "PUT", body: { values: { REPO_LINK: "https://example.org" } } });
      await ask(`/api/projects/${project}/planned-start`, "tdent", "teacher", { method: "PUT", body: { date: "2026-12-14" } });
      assert.equal((await ask(`/projects/${project}/handouts/1/print`, "tdent", "teacher")).status, 200);
      assert.equal(renders.pop().vars.DATE, "14.12.2026", "the print takes the planned start");
      assert.equal((await ask(`/projects/${project}/handouts/1/solution`, "tdent", "teacher")).status, 200);
      assert.equal(renders.pop().variantPrivate, true, "the solution page shows the private variant");
      assert.equal((await ask(`/projects/${project}/handouts/2/solution`, "tdent", "teacher")).text, "UNMATCHED", "no solution without one");
      assert.equal((await ask(`/projects/${project}/handouts/1/preview`, "s01", "student")).text, "UNMATCHED", "a student gets no preview");
      assert.equal((await ask(`/my/projects/${project}/handout`, "s01", "student")).text, "UNMATCHED", "before the start");

      assert.equal((await ask(`/api/projects/${project}/start`, "tdent", "teacher", { method: "POST" })).json.state, "running");
      const page = await ask(`/my/projects/${project}/handout`, "s01", "student");
      assert.equal(page.status, 200);
      const render = renders.pop();
      assert.deepEqual([render.corpusPath, render.variantPrivate, render.optional], ["POS/Projekt-01.md", false, false]);
      assert.deepEqual(render.vars, { CLASS: "4BHIF", DATE: dotted(getProject(db, project).firstStartedAt), DUE_DATE: "20.01.2027", REPO_LINK: "https://example.org" });
      assert.match(page.text, /data-sl-embed="handout-watch"/);
      await ask(`/my/projects/${project}/handout`, "s02", "student");
      assert.equal(renders.pop().corpusPath, "POS/Open.md", "group 2's handout");
      assert.equal((await ask(`/my/projects/${project}/handout`, "zoe", "student")).text, "UNMATCHED", "not on the roster");
      const my = await ask("/my", "s01", "student");
      assert.match(my.text, /sl-exam-my-projects/);
      assert.match(my.text, new RegExp(`/exam/my/projects/${project}/handout`));
      assert.deepEqual((await ask("/api/my/projects", "s01", "student")).json.projects.map((entry) => entry.id), [project]);
      assert.equal((await ask(`/api/assessments/${project}`, "tdent", "teacher", { method: "DELETE" })).status, 409, "a running project is not deleted");

      const copy = await ask(`/api/projects/${project}/copy`, "tdent", "teacher", { method: "POST", body: { courseId: course.id, name: "Webshop B", date: "2027-02-01" } });
      assert.equal(copy.status, 200);
      assert.equal(getProject(db, copy.json.id).state, "notStarted");
      assert.equal((await ask(`/api/projects/${project}/copy-targets`, "tdent", "teacher")).json.years[0].classes[0].courses[0].projectsInUse, true);

      assert.equal((await ask(`/api/projects/${project}/end`, "tdent", "teacher", { method: "POST" })).json.state, "ended");
      assert.equal((await ask(`/my/projects/${project}/handout`, "s01", "student")).text, "UNMATCHED", "after the end");
      assert.doesNotMatch((await ask("/my", "s01", "student")).text, /sl-exam-my-projects/);
      assert.equal((await ask(`/api/projects/${project}/end`, "tdent", "teacher", { method: "POST" })).status, 409, "not running");
      assert.equal((await ask(`/api/assessments/${project}`, "tdent", "teacher", { method: "DELETE" })).status, 200, "an ended project is deleted");
      assert.equal(listTests(db, { courseId: course.id }).groups[0].projects.length, 1, "the copy stays");
    } finally {
      await app.close();
    }
  });
});
