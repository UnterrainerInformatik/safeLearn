/**
 * A homework's or project's name that follows its handout (`gradebook-sheet`,
 * handout-named-bricks design D1-D3), unit by unit: the title read from one
 * handout and from a project's group handouts, the flag set by an empty name
 * and cleared by a typed one, every writer of a handout path renaming a
 * following column, and a copied project.
 *
 * No browser, no login, no server: the database and the corpus are fixtures
 * in temporary directories.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, before, describe, test } from "node:test";

import { createClass, createCourse, createYear } from "../exam/classes.js";
import { openDatabase } from "../exam/db.js";
import { courseColumns, createColumn, getColumn, updateColumn } from "../exam/gradebook.js";
import { followHandout, homeworkHandoutTitle, projectHandoutTitle, titleMatches } from "../exam/handout-title.js";
import { setHomeworkHandout } from "../exam/homework.js";
import {
  addProjectHandout,
  copyProject,
  moveProjectHandout,
  orderProjectHandouts,
  removeProjectHandout,
  replaceProjectHandout,
  setProjectHandouts,
} from "../exam/projects.js";
import { correctHandout } from "../exam/references.js";
import { InvalidInputError } from "../exam/classes.js";
import { copyTest, createOfflineTest, getTest, listTests, updateTest } from "../exam/tests.js";
import { scanFiles } from "../obsidian.js";

const originalLog = console.log;
const temporaryDirs = [];
const openDatabases = [];
let corpus;

const pages = {
  cdi1: "WMC 4/CDI/(01) CDI 1 (EXE).md",
  cdi2: "WMC 4/CDI/(02) CDI 2 (EXE).md",
  shopA: "WMC 4/Shop/(03) Web Shop A (PRJ).md",
  shopB: "WMC 4/Shop/(03) Web Shop B (PRJ).md",
  chat: "WMC 4/Chat/(04) Chat (PRJ).md",
  kanban: "WMC 4/Kanban/(05) Kanban (PRJ).md",
  lt1: "WMC 4/CDI/(03) Langtest 1 (TEST).md",
  lt2: "WMC 4/CDI/(04) Langtest 2 (TEST).md",
  lt1A: "WMC 4/Groups/(03) Langtest 1 A (TEST).md",
  lt1B: "WMC 4/Groups/(03) Langtest 1 B (TEST).md",
};

function write(relative, content = "@@@ teacher\n# Page\n") {
  const target = path.join(corpus, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

async function scan() {
  console.log = () => {};
  try {
    await scanFiles("md/", corpus);
  } finally {
    console.log = originalLog;
  }
}

before(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-handout-title-corpus-"));
  for (const page of Object.values(pages)) write(page);
  await scan();
});

after(() => {
  fs.rmSync(corpus, { recursive: true, force: true });
});

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

const year2026 = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };

/** A database with 2026/27, 4ahif and the course WMC using every category. */
function seeded() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-handout-title-"));
  temporaryDirs.push(dir);
  const { db } = openDatabase(path.join(dir, "exam.sqlite"));
  openDatabases.push(db);
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }, { username: "ben" }] });
  const course = createCourse(db, klass.id, { subject: "WMC", language: "de", weights });
  return { db, course };
}

const nameOf = (db, id) => getColumn(db, id).name;

describe("the handout's title", () => {
  test("a homework: its page's name without position and kind; none without a handout", () => {
    assert.equal(homeworkHandoutTitle(pages.cdi1), "CDI 1");
    assert.equal(homeworkHandoutTitle("WMC/Plain.md"), "Plain");
    assert.equal(homeworkHandoutTitle(null), null);
    assert.equal(homeworkHandoutTitle(""), null);
  });

  test("a project: the shared leading words, separators trimmed; else group 1's name; one handout; none", () => {
    assert.equal(projectHandoutTitle([pages.shopA, pages.shopB]), "Web Shop");
    assert.equal(projectHandoutTitle(["P/(01) Web Shop - A (PRJ).md", "P/(02) Web Shop - B (PRJ).md"]), "Web Shop");
    assert.equal(projectHandoutTitle(["P/(01) Chat: Server (PRJ).md", "P/(02) Chat: Client (PRJ).md"]), "Chat");
    assert.equal(projectHandoutTitle([pages.chat, pages.kanban]), "Chat");
    assert.equal(projectHandoutTitle([pages.kanban]), "Kanban");
    assert.equal(projectHandoutTitle([]), null);
    assert.equal(projectHandoutTitle(null), null);
  });

  test("a column's name matches a page's title ignoring case, spaces, punctuation, position and kind (homework-due-element-and-matching D6)", () => {
    assert.equal(titleMatches("CDI 1", "CDI 1"), true);
    assert.equal(titleMatches("cdi-1", "CDI 1"), true);
    assert.equal(titleMatches("(03) CDI 1 (HW)", "CDI 1"), true);
    assert.equal(titleMatches("Software Architecture Diagram", "Software-Architecture  Diagram!"), true);
    assert.equal(titleMatches("CDI 2", "CDI 1"), false);
    assert.equal(titleMatches("CDI 1 Extra", "CDI 1"), false);
    assert.equal(titleMatches("", ""), false, "nothing matches nothing");
    assert.equal(titleMatches("--", "!"), false);
  });

  test("cut to the column's 100 characters", () => {
    const { db, course } = seeded();
    const long = `WMC 4/Long/(01) ${"x".repeat(120)} (EXE).md`;
    write(long);
    const column = createColumn(db, course.id, { kind: "homework", date: "2026-11-09" });
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2026-10-05')").run(column.id, long);
    assert.equal(followHandout(db, column.id), true);
    assert.equal(nameOf(db, column.id), "x".repeat(100));
  });
});

describe("a homework's or project's name follows its handout unless typed", () => {
  test("a homework named by its handout: its date first, then the handout's title, in the sheet too", () => {
    const { db, course } = seeded();
    const column = createColumn(db, course.id, { kind: "homework", name: "", date: "2026-11-09" });
    assert.deepEqual([column.name, column.nameFromHandout], ["2026-11-09", true]);
    setHomeworkHandout(db, column.id, pages.cdi1);
    assert.equal(nameOf(db, column.id), "CDI 1");
    assert.equal(courseColumns(db, course.id).find((each) => each.id === column.id).name, "CDI 1");
  });

  test("the handout changes: the name follows; removed: the name keeps its last title", () => {
    const { db, course } = seeded();
    const column = createColumn(db, course.id, { kind: "homework", date: "2026-11-09" });
    setHomeworkHandout(db, column.id, pages.cdi1);
    setHomeworkHandout(db, column.id, pages.cdi2);
    assert.equal(nameOf(db, column.id), "CDI 2");
    setHomeworkHandout(db, column.id, null);
    assert.deepEqual([nameOf(db, column.id), getColumn(db, column.id).nameFromHandout], ["CDI 2", true]);
    setHomeworkHandout(db, column.id, pages.cdi1);
    assert.equal(nameOf(db, column.id), "CDI 1");
  });

  test("a typed name stays; emptied, the name follows again; left out, nothing changes", () => {
    const { db, course } = seeded();
    const column = createColumn(db, course.id, { kind: "homework", date: "2026-11-09" });
    setHomeworkHandout(db, column.id, pages.cdi1);
    updateColumn(db, column.id, { name: "HÜ 3" });
    setHomeworkHandout(db, column.id, pages.cdi2);
    assert.deepEqual([nameOf(db, column.id), getColumn(db, column.id).nameFromHandout], ["HÜ 3", false]);
    updateColumn(db, column.id, { weight: 50 });
    assert.equal(nameOf(db, column.id), "HÜ 3");
    updateColumn(db, column.id, { name: "  " });
    assert.deepEqual([nameOf(db, column.id), getColumn(db, column.id).nameFromHandout], ["CDI 2", true]);
    updateColumn(db, column.id, { date: "2026-11-16" });
    assert.equal(nameOf(db, column.id), "CDI 2");
  });

  test("a homework added with a name is typed; a column from before counts as typed", () => {
    const { db, course } = seeded();
    const named = createColumn(db, course.id, { kind: "homework", name: "HÜ 1", date: "2026-11-09" });
    assert.equal(named.nameFromHandout, false);
    setHomeworkHandout(db, named.id, pages.cdi1);
    assert.equal(nameOf(db, named.id), "HÜ 1");
  });

  test("a test keeps its rules: named by its date, never following", () => {
    const { db, course } = seeded();
    const short = createColumn(db, course.id, { kind: "shorttest", date: "2026-11-09" });
    assert.equal(short.name, "2026-11-09");
    assert.equal("nameFromHandout" in short, false);
    assert.equal(db.prepare("SELECT name_from_handout FROM assessment WHERE id = ?").get(short.id).name_from_handout, 0);
    updateColumn(db, short.id, { name: "" });
    assert.equal(db.prepare("SELECT name_from_handout FROM assessment WHERE id = ?").get(short.id).name_from_handout, 0);
  });

  test("a project with group handouts, through every writer of its handouts", () => {
    const { db, course } = seeded();
    const project = createColumn(db, course.id, { kind: "project", date: "2027-01-20" });
    addProjectHandout(db, project.id, pages.shopA);
    assert.equal(nameOf(db, project.id), "Web Shop A");
    addProjectHandout(db, project.id, pages.shopB);
    assert.equal(nameOf(db, project.id), "Web Shop");
    replaceProjectHandout(db, project.id, 2, pages.kanban);
    assert.equal(nameOf(db, project.id), "Web Shop A", "nothing in common: group 1's name");
    orderProjectHandouts(db, project.id, [2, 1]);
    assert.equal(nameOf(db, project.id), "Kanban", "reordering changes group 1");
    moveProjectHandout(db, project.id, 2, 1);
    assert.equal(nameOf(db, project.id), "Web Shop A");
    removeProjectHandout(db, project.id, 1);
    assert.equal(nameOf(db, project.id), "Kanban");
    setProjectHandouts(db, project.id, [pages.chat, pages.kanban]);
    assert.equal(nameOf(db, project.id), "Chat");
    setProjectHandouts(db, project.id, []);
    assert.equal(nameOf(db, project.id), "Chat", "no handouts: the last title stays");
  });

  test("a project with a typed name keeps it", () => {
    const { db, course } = seeded();
    const project = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2027-01-20" });
    setProjectHandouts(db, project.id, [pages.shopA, pages.shopB]);
    assert.equal(nameOf(db, project.id), "Webshop");
  });

  test("a corrected path keeps the file name and the name", () => {
    const { db, course } = seeded();
    const column = createColumn(db, course.id, { kind: "homework", date: "2026-11-09" });
    const gone = "WMC 4/Old/(01) CDI 1 (EXE).md";
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2026-10-05')").run(column.id, gone);
    const scope = { all: true };
    console.log = () => {};
    try {
      correctHandout(db, scope, { kind: "homework", id: column.id, from: gone, to: pages.cdi1 });
    } finally {
      console.log = originalLog;
    }
    assert.equal(nameOf(db, column.id), "CDI 1");
  });
});

describe("copying a project", () => {
  test("with the same name it follows as the source does; with another name the copy is typed", () => {
    const { db, course } = seeded();
    const project = createColumn(db, course.id, { kind: "project", date: "2027-01-20" });
    setProjectHandouts(db, project.id, [pages.shopA, pages.shopB]);
    const same = copyProject(db, project.id, course.id, { date: "2027-03-01" });
    assert.deepEqual([nameOf(db, same.id), getColumn(db, same.id).nameFromHandout], ["Web Shop", true]);
    const other = copyProject(db, project.id, course.id, { name: "Shop 2", date: "2027-03-08" });
    assert.deepEqual([nameOf(db, other.id), getColumn(db, other.id).nameFromHandout], ["Shop 2", false]);
    const typed = createColumn(db, course.id, { kind: "project", name: "Webshop", date: "2027-01-20" });
    assert.equal(getColumn(db, copyProject(db, typed.id, course.id, { date: "2027-03-15" }).id).nameFromHandout, false);
  });
});

describe("an offline test named by its handouts (offline-test-named-by-handout)", () => {
  const base = { durationMinutes: 100, gradebookKind: "test" };
  /** The test's name, its column's name and whether it follows, as the test and the column read them. */
  const state = (db, id) => {
    const read = getTest(db, id);
    const column = getColumn(db, read.assessmentId);
    return [read.name, column.name, read.nameFromHandout, column.nameFromHandout];
  };
  const keyOf = (run) => {
    try {
      run();
    } catch (error) {
      assert.ok(error instanceof InvalidInputError, error.message);
      return error.key;
    }
    return null;
  };

  test("created from its handout: named by the page, with the file as handout A, and listed as following", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, handoutA: pages.lt1 });
    assert.deepEqual(state(db, made.id), ["Langtest 1", "Langtest 1", true, true]);
    assert.deepEqual(made.handouts.map((each) => [each.group, each.path]), [["A", pages.lt1]]);
    assert.equal(listTests(db, { courseId: course.id }).groups[0].tests[0].nameFromHandout, true);
    assert.deepEqual(state(db, createOfflineTest(db, course.id, { ...base, name: "  ", handoutA: pages.lt1 }).id), ["Langtest 1", "Langtest 1", true, true], "an empty name is none");
  });

  test("neither a name nor a handout is refused and creates nothing; a test on paper needs a name", () => {
    const { db, course } = seeded();
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base })), "exam.errors.tests.nameOrHandout");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, name: "" })), "exam.errors.tests.nameOrHandout");
    assert.equal(keyOf(() => createOfflineTest(db, course.id, { ...base, name: "", questionIds: [1] })), "exam.errors.tests.name");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM test").get().n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n, 0);
  });

  test("a typed name stays, also when another handout is chosen later", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, name: "LT 1 Nachtermin", handoutA: pages.lt1 });
    assert.deepEqual(state(db, made.id), ["LT 1 Nachtermin", "LT 1 Nachtermin", false, false]);
    updateTest(db, made.id, { handoutA: pages.lt2 });
    assert.deepEqual(state(db, made.id), ["LT 1 Nachtermin", "LT 1 Nachtermin", false, false]);
  });

  test("the handout changes: the test and its column are renamed", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, handoutA: pages.lt1 });
    assert.equal(updateTest(db, made.id, { handoutA: pages.lt2 }).name, "Langtest 2");
    assert.deepEqual(state(db, made.id), ["Langtest 2", "Langtest 2", true, true]);
  });

  test("two group handouts: the words both share; nothing shared: A's name", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, handoutA: pages.lt1A });
    assert.equal(getTest(db, made.id).name, "Langtest 1 A");
    updateTest(db, made.id, { handoutB: pages.lt1B });
    assert.deepEqual(state(db, made.id), ["Langtest 1", "Langtest 1", true, true]);
    updateTest(db, made.id, { handoutB: pages.kanban });
    assert.equal(getTest(db, made.id).name, "Langtest 1 A");
    updateTest(db, made.id, { handoutA: null });
    assert.equal(getTest(db, made.id).name, "Kanban", "B becomes the only handout");
    assert.equal(createOfflineTest(db, course.id, { ...base, handoutA: pages.lt1A, handoutB: pages.lt1B }).name, "Langtest 1", "both at once");
  });

  test("back to following: an emptied name takes the handout's title; a name stops it again", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, name: "LT 1 Nachtermin", handoutA: pages.lt1 });
    assert.equal(updateTest(db, made.id, { name: "" }).name, "Langtest 1");
    assert.deepEqual(state(db, made.id), ["Langtest 1", "Langtest 1", true, true]);
    updateTest(db, made.id, { handoutA: pages.lt2 });
    assert.equal(getTest(db, made.id).name, "Langtest 2");
    assert.deepEqual([updateTest(db, made.id, { name: "LT 2" }).name, getTest(db, made.id).nameFromHandout], ["LT 2", false]);
    updateTest(db, made.id, { handoutA: pages.lt1 });
    assert.equal(getTest(db, made.id).name, "LT 2");
    assert.equal(updateTest(db, made.id, { name: "", handoutA: pages.lt2 }).name, "Langtest 2", "name and handout in one call");
    assert.equal(updateTest(db, made.id, { durationMinutes: 90 }).nameFromHandout, true, "a name left out changes nothing");
  });

  test("an empty name without a handout, or on paper, is refused and the name stays", () => {
    const { db, course } = seeded();
    const plain = createOfflineTest(db, course.id, { ...base, name: "LT" });
    assert.equal(keyOf(() => updateTest(db, plain.id, { name: "" })), "exam.errors.tests.nameOrHandout");
    const made = createOfflineTest(db, course.id, { ...base, name: "LT 1", handoutA: pages.lt1 });
    assert.equal(keyOf(() => updateTest(db, made.id, { name: "", handoutA: null })), "exam.errors.tests.nameOrHandout", "no handout after this same call");
    assert.deepEqual([getTest(db, plain.id).name, getTest(db, made.id).name, getTest(db, made.id).handouts.length], ["LT", "LT 1", 1]);
    db.prepare("UPDATE test SET paper = 1, handout_a = NULL WHERE id = ?").run(plain.id);
    assert.equal(keyOf(() => updateTest(db, plain.id, { name: "" })), "exam.errors.tests.name");
    assert.equal("nameFromHandout" in getColumn(db, getTest(db, plain.id).assessmentId), false, "the column of a test on paper says nothing of it");
  });

  test("the last handout removed: the last title stays, and a handout chosen again renames it", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, handoutA: pages.lt1 });
    updateTest(db, made.id, { handoutA: null });
    assert.deepEqual(state(db, made.id), ["Langtest 1", "Langtest 1", true, true]);
    updateTest(db, made.id, { handoutA: pages.lt2 });
    assert.deepEqual(state(db, made.id), ["Langtest 2", "Langtest 2", true, true]);
  });

  test("a test from before keeps its name when it gets another handout", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, name: "POS Langtest 1", handoutA: pages.lt1 });
    assert.equal(db.prepare("SELECT name_from_handout FROM assessment WHERE id = ?").get(made.assessmentId).name_from_handout, 0);
    updateTest(db, made.id, { handoutA: pages.lt2 });
    assert.deepEqual(state(db, made.id), ["POS Langtest 1", "POS Langtest 1", false, false]);
  });

  test("cut to a test's 80 characters, on the test and its column alike", async () => {
    const { db, course } = seeded();
    const long = `WMC 4/Long/(01) ${"y".repeat(120)} (TEST).md`;
    write(long);
    await scan();
    const made = createOfflineTest(db, course.id, { ...base, handoutA: long });
    assert.deepEqual(state(db, made.id), ["y".repeat(80), "y".repeat(80), true, true]);
  });

  test("a name typed in the column's dialog stops following; the same name sent again does not", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, handoutA: pages.lt1 });
    updateColumn(db, made.assessmentId, { name: "Langtest 1", weight: 150 });
    assert.equal(getTest(db, made.id).nameFromHandout, true, "the dialog saved with its name unchanged");
    updateColumn(db, made.assessmentId, { name: "LT eins" });
    assert.deepEqual(state(db, made.id), ["Langtest 1", "LT eins", false, false], "only the column's name, as before");
    updateTest(db, made.id, { handoutA: pages.lt2 });
    assert.deepEqual(state(db, made.id), ["Langtest 1", "LT eins", false, false]);
  });

  test("a copy follows when the source does and it keeps the name; another name is typed", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, handoutA: pages.lt1 });
    const same = copyTest(db, made.id, course.id, { name: "Langtest 1", gradebookKind: "test" });
    assert.deepEqual(state(db, same.id), ["Langtest 1", "Langtest 1", true, true]);
    updateTest(db, same.id, { handoutA: pages.lt2 });
    assert.deepEqual([getTest(db, same.id).name, getTest(db, made.id).name], ["Langtest 2", "Langtest 1"], "the copy follows its own handout");
    const other = copyTest(db, made.id, course.id, { name: "LT 1 (4b)", gradebookKind: "test" });
    assert.deepEqual(state(db, other.id), ["LT 1 (4b)", "LT 1 (4b)", false, false]);
    const typed = createOfflineTest(db, course.id, { ...base, name: "Typed", handoutA: pages.lt1 });
    assert.equal(copyTest(db, typed.id, course.id, { name: "Typed", gradebookKind: "test" }).nameFromHandout, false);
  });

  test("a corrected path is followed as every handout write is", () => {
    const { db, course } = seeded();
    const made = createOfflineTest(db, course.id, { ...base, handoutA: pages.lt1 });
    const gone = "WMC 4/Old/(03) Langtest 1 (TEST).md";
    // A name that fell behind its handout is caught up by the correction.
    db.prepare("UPDATE test SET handout_a = ?, name = 'Stale' WHERE id = ?").run(gone, made.id);
    console.log = () => {};
    try {
      correctHandout(db, { all: true }, { kind: "test", id: made.id, part: "A", from: gone, to: pages.lt1 });
    } finally {
      console.log = originalLog;
    }
    assert.deepEqual(state(db, made.id), ["Langtest 1", "Langtest 1", true, true]);
  });
});
