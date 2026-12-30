/**
 * Curricula (`curriculum`, curriculum-and-lesson-plan design D1, D5, D6),
 * unit by unit: the record outside the school year, its blocks and items,
 * dense positions after every move, names and refusals, a course's choice,
 * deleting, closing a year, and writing a curriculum as a whole.
 *
 * No browser, no login, no server: the database and the corpus are fixtures
 * in temporary directories.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

import {
  addBlock,
  addItems,
  createCurriculum,
  deleteCurriculum,
  getCurriculum,
  listCurricula,
  moveBlock,
  moveItem,
  removeBlock,
  removeItem,
  renameBlock,
  renameCurriculum,
  setCurriculum,
  updateItem,
} from "../exam/curriculum.js";
import { closeYear, ConflictError, copyCourse, createClass, createCourse, createYear, getCourse, InvalidInputError, NotFoundError, setCurrentYear, updateCourse } from "../exam/classes.js";
import { openDatabase } from "../exam/db.js";
import { withCurriculumChange } from "../exam/undo.js";
import { scanFiles } from "../obsidian.js";

const year2026 = { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" };
const year2027 = { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" };
const pages = {
  basics: "WMC 4/JPA/(01) Basics (PRES).md",
  inDepth: "WMC 4/JPA/(02) In Depth (PRES).md",
  transactions: "WMC 4/JPA/(03) Transactions (PRES).md",
  queries: "WMC 4/JPA/(04) Queries (PRES).md",
  firstJpa: "WMC 4/JPA/(01) First JPA (EXE).md",
  compose: "WMC 4/Docker/(02) Docker Compose (TECH).md",
  diagrams: "WMC 4/Docker/(01) Diagrams (TECH).md",
};

let corpus;
let dir;
let db;

const write = (relative) => {
  fs.mkdirSync(path.dirname(path.join(corpus, relative)), { recursive: true });
  fs.writeFileSync(path.join(corpus, relative), "# Page\n");
};

beforeEach(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-curriculum-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-curriculum-"));
  for (const file of Object.values(pages)) write(file);
  await scanFiles("md/", corpus);
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(corpus, { recursive: true, force: true });
});

const keyOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};

/** The curriculum as lines: `S1 JPA: PRES Basics | divider | EXE First JPA`. */
const outline = (curriculum) =>
  curriculum.blocks.map(
    (block) =>
      `S${block.semester} ${block.title}: ${block.items.map((item) => (item.kind === "page" ? `${item.materialKind} ${item.name}${item.note ? ` (${item.note})` : ""}` : item.kind === "text" ? `"${item.text}"` : "divider")).join(" | ")}`
  );

const page = (corpusPath, note) => ({ kind: "page", path: corpusPath, ...(note ? { note } : {}) });

/** WMC 4 with JPA (first semester) and Docker, Kubernetes (second). */
function wmc4() {
  let curriculum = createCurriculum(db, { name: "WMC 4" });
  curriculum = addBlock(db, curriculum.id, { grade: 5, semester: 1, title: "JPA" });
  curriculum = addBlock(db, curriculum.id, { grade: 5, semester: 2, title: "Docker" });
  curriculum = addBlock(db, curriculum.id, { grade: 5, semester: 2, title: "Kubernetes" });
  const [jpa, docker] = curriculum.blocks;
  addItems(db, jpa.id, { items: [page(pages.basics), page(pages.queries), { kind: "divider" }, page(pages.firstJpa)] });
  curriculum = addItems(db, docker.id, { items: [page(pages.diagrams), page(pages.compose)] });
  return curriculum;
}

/** A year 2026/27 with 4AHIF, 4BHIF, 4IHIF, each with WMC. */
function school() {
  const year = createYear(db, year2026);
  const courses = ["4AHIF", "4BHIF", "4IHIF"].map((name) => createCourse(db, createClass(db, year.id, { name }).id, { subject: "WMC" }));
  return { year, courses };
}

describe("a curriculum is a named record outside the school year", () => {
  test("a curriculum of two semesters, with kinds read from the pages' names", () => {
    const curriculum = wmc4();
    assert.deepEqual(outline(getCurriculum(db, curriculum.id)), [
      "S1 JPA: PRES Basics | PRES Queries | divider | EXE First JPA",
      "S2 Docker: TECH Diagrams | TECH Docker Compose",
      "S2 Kubernetes: ",
    ]);
    const item = getCurriculum(db, curriculum.id).blocks[0].items[0];
    assert.equal(item.href, "/md/WMC%204/JPA/(01)%20Basics%20(PRES).md");
    assert.equal(item.dead, false);
  });

  test("a note on a page, and a text line", () => {
    const curriculum = wmc4();
    const docker = curriculum.blocks[1];
    let read = updateItem(db, docker.items[0].id, { note: "Crowfoot ERD" });
    read = addItems(db, docker.id, { items: [{ kind: "text", text: "Loading the starter code" }] });
    assert.deepEqual(outline(read)[1], 'S2 Docker: TECH Diagrams (Crowfoot ERD) | TECH Docker Compose | "Loading the starter code"');
    assert.equal(keyOf(() => updateItem(db, docker.items[0].id, { note: "x".repeat(201) })), "exam.errors.curriculum.note");
  });

  test("a name that is taken, empty or too long is refused", () => {
    wmc4();
    assert.equal(keyOf(() => createCurriculum(db, { name: "wmc 4" })), "exam.errors.curriculum.nameTaken");
    assert.equal(keyOf(() => createCurriculum(db, { name: "  " })), "exam.errors.curriculum.name");
    assert.equal(keyOf(() => createCurriculum(db, { name: "x".repeat(81) })), "exam.errors.curriculum.name");
    assert.equal(listCurricula(db).length, 1);
    const other = createCurriculum(db, { name: "DBI 4" });
    assert.equal(keyOf(() => renameCurriculum(db, other.id, { name: "WMC 4" })), "exam.errors.curriculum.nameTaken");
    assert.equal(renameCurriculum(db, other.id, { name: "DBI 5" }).name, "DBI 5");
  });

  test("a page that was moved is kept and counts as dead", async () => {
    const curriculum = wmc4();
    fs.renameSync(path.join(corpus, "WMC 4/JPA"), path.join(corpus, "WMC 4/(02) JPA"));
    await scanFiles("md/", corpus);
    const item = getCurriculum(db, curriculum.id).blocks[0].items[1];
    assert.deepEqual([item.path, item.dead, item.href], [pages.queries, true, null]);
  });

  test("a page that names nothing, a wrong kind or semester is refused when added", () => {
    const curriculum = wmc4();
    assert.equal(keyOf(() => addItems(db, curriculum.blocks[0].id, { items: [page("WMC 4/Nothing.md")] })), "exam.errors.curriculum.path");
    assert.equal(keyOf(() => addItems(db, curriculum.blocks[0].id, { items: [{ kind: "video" }] })), "exam.errors.curriculum.itemKind");
    assert.equal(keyOf(() => addBlock(db, curriculum.id, { grade: 5, semester: 3, title: "x" })), "exam.errors.curriculum.semester");
    assert.equal(keyOf(() => addBlock(db, curriculum.id, { grade: 5, semester: 1, title: "" })), "exam.errors.curriculum.blockTitle");
    assert.equal(getCurriculum(db, curriculum.id).blocks[0].items.length, 4, "nothing of a refused addition is stored");
  });

  test("the school year is closed: the curriculum is unchanged and can still be edited", () => {
    const { year, courses } = school();
    const curriculum = wmc4();
    for (const course of courses) updateCourse(db, course.id, { curriculumId: curriculum.id });
    setCurrentYear(db, createYear(db, year2027).id);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(renameCurriculum(db, curriculum.id, { name: "WMC IV" }).name, "WMC IV");
    addItems(db, curriculum.blocks[0].id, { items: [page(pages.inDepth)] });
    assert.equal(getCourse(db, courses[0].id).curriculum.name, "WMC IV");
    // Deleting it is allowed too; the closed year's course keeps what it named, read as none.
    assert.equal(deleteCurriculum(db, curriculum.id).courses.length, 0, "no course of an open year used it");
    assert.equal(getCourse(db, courses[0].id).curriculum, null);
  });
});

describe("the editor's changes", () => {
  test("adding three pages at once, in the picker's order, at the end", () => {
    const curriculum = wmc4();
    const read = addItems(db, curriculum.blocks[0].id, { items: [page(pages.inDepth), page(pages.transactions), page(pages.queries)] });
    assert.deepEqual(outline(read)[0], "S1 JPA: PRES Basics | PRES Queries | divider | EXE First JPA | PRES In Depth | PRES Transactions | PRES Queries");
  });

  test("dragging an item into another block; positions stay dense", () => {
    const curriculum = wmc4();
    const [jpa, docker] = curriculum.blocks;
    const compose = docker.items[1];
    const read = moveItem(db, compose.id, { blockId: jpa.id, position: 1 });
    assert.deepEqual(outline(read).slice(0, 2), ["S1 JPA: PRES Basics | TECH Docker Compose | PRES Queries | divider | EXE First JPA", "S2 Docker: TECH Diagrams"]);
    const positions = db.prepare("SELECT block_id, group_concat(position) AS p FROM (SELECT * FROM curriculum_item ORDER BY block_id, position) GROUP BY block_id").all();
    assert.deepEqual(positions.map((row) => row.p), ["0,1,2,3,4", "0"]);
  });

  test("reordering one place up, moving a block to the other semester and back, renaming", () => {
    const curriculum = wmc4();
    const [jpa, docker, kubernetes] = curriculum.blocks;
    let read = moveItem(db, jpa.items[1].id, { position: 0 });
    assert.equal(outline(read)[0], "S1 JPA: PRES Queries | PRES Basics | divider | EXE First JPA");
    read = moveBlock(db, kubernetes.id, { position: 0 });
    assert.deepEqual(read.blocks.map((block) => block.title), ["JPA", "Kubernetes", "Docker"]);
    read = moveBlock(db, docker.id, { semester: 1, position: 0 });
    assert.deepEqual(read.blocks.map((block) => `${block.semester}${block.title}${block.position}`), ["1Docker0", "1JPA1", "2Kubernetes0"]);
    read = renameBlock(db, docker.id, { title: "Containers" });
    assert.equal(read.blocks[0].title, "Containers");
    assert.equal(keyOf(() => moveItem(db, jpa.items[0].id, { position: 9 })), "exam.errors.curriculum.position");
  });

  test("removing a block with its items and taking it back", () => {
    const curriculum = wmc4();
    const docker = curriculum.blocks[1];
    const before = outline(getCurriculum(db, curriculum.id));
    const { restore } = withCurriculumChange(db, curriculum.id, () => removeBlock(db, docker.id));
    assert.deepEqual(outline(getCurriculum(db, curriculum.id)), [before[0], before[2]]);
    restore();
    assert.deepEqual(outline(getCurriculum(db, curriculum.id)), before);
    assert.equal(getCurriculum(db, curriculum.id).blocks[1].id, docker.id, "under its old id");
  });

  test("Undo of an item's removal is refused once the curriculum changed since", () => {
    const curriculum = wmc4();
    const { restore } = withCurriculumChange(db, curriculum.id, () => removeItem(db, curriculum.blocks[0].items[0].id));
    addItems(db, curriculum.blocks[0].id, { items: [{ kind: "divider" }] });
    assert.throws(() => restore(), (error) => error instanceof ConflictError);
  });

  test("an unknown curriculum, block or item is not found", () => {
    assert.throws(() => getCurriculum(db, 99), NotFoundError);
    assert.equal(keyOf(() => addItems(db, 99, { items: [{ kind: "divider" }] })), "exam.errors.curriculum.noBlock");
    assert.equal(keyOf(() => removeItem(db, 99)), "exam.errors.curriculum.noItem");
  });
});

describe("a course uses one curriculum", () => {
  test("three parallel classes use the same one, listed with them", () => {
    const { courses } = school();
    const curriculum = wmc4();
    for (const course of courses) updateCourse(db, course.id, { curriculumId: curriculum.id });
    assert.deepEqual(courses.map((course) => getCourse(db, course.id).curriculum), courses.map(() => ({ id: curriculum.id, name: "WMC 4", forecasts: [] })));
    const [listed] = listCurricula(db);
    assert.deepEqual([listed.name, listed.items, listed.courses.map((course) => course.className)], ["WMC 4", 5, ["4ahif", "4bhif", "4ihif"]]);
    // A teacher sees only the classes they are entered in.
    const scope = { all: false, classIds: new Set([courses[1].classId]) };
    assert.deepEqual(listCurricula(db, scope)[0].courses.map((course) => course.className), ["4bhif"]);
    assert.equal(getCurriculum(db, curriculum.id).usedBy, 3);
  });

  test("the next year's course has no curriculum and no info page", () => {
    const { courses } = school();
    const curriculum = wmc4();
    updateCourse(db, courses[1].id, { curriculumId: curriculum.id, infoPage: pages.basics });
    const next = createYear(db, year2027);
    const copied = copyCourse(db, courses[1].id, createClass(db, next.id, { name: "5BHIF" }).id);
    assert.deepEqual([copied.curriculum, copied.infoPage], [null, null]);
  });

  test("an unknown curriculum or info page is refused; null removes them", () => {
    const { courses } = school();
    assert.equal(keyOf(() => updateCourse(db, courses[0].id, { curriculumId: 99 })), "exam.errors.curriculum.noCurriculum");
    assert.equal(keyOf(() => updateCourse(db, courses[0].id, { infoPage: "4BHIF/Nothing.md" })), "exam.errors.curriculum.path");
    const curriculum = wmc4();
    updateCourse(db, courses[0].id, { curriculumId: curriculum.id, infoPage: pages.basics });
    const info = getCourse(db, courses[0].id).infoPage;
    assert.deepEqual([info.path, info.dead, info.classReadable], [pages.basics, false, true]);
    updateCourse(db, courses[0].id, { curriculumId: null, infoPage: null });
    assert.deepEqual([getCourse(db, courses[0].id).curriculum, getCourse(db, courses[0].id).infoPage], [null, null]);
  });

  test("in a closed year the choice is refused", () => {
    const { year, courses } = school();
    const curriculum = wmc4();
    setCurrentYear(db, createYear(db, year2027).id);
    closeYear(db, year.id, "2027-08-01");
    assert.throws(() => updateCourse(db, courses[0].id, { curriculumId: curriculum.id }), (error) => error.key === "exam.errors.years.closed");
  });

  test("deleting a curriculum in use leaves the courses without one and their plans untouched", () => {
    const { courses } = school();
    const curriculum = wmc4();
    for (const course of courses) updateCourse(db, course.id, { curriculumId: curriculum.id });
    const item = curriculum.blocks[0].items[0];
    db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, item_id) VALUES (?, '2026-09-14', 1, 0, ?, ?)").run(courses[1].id, item.path, item.id);
    const answer = deleteCurriculum(db, curriculum.id);
    assert.deepEqual(answer.courses.map((course) => course.className), ["4ahif", "4bhif", "4ihif"]);
    assert.ok(courses.every((course) => getCourse(db, course.id).curriculum === null));
    assert.deepEqual({ ...db.prepare("SELECT path, item_id FROM plan_entry").get() }, { path: item.path, item_id: item.id });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM curriculum_item").get().n, 0);
  });
});

describe("writing a curriculum as a whole", () => {
  const content = {
    name: "WMC 4",
    blocks: [
      { grade: 5, semester: 1, title: "JPA", items: [page(pages.basics), page(pages.queries, "Teil 2"), { kind: "divider" }, page(pages.firstJpa)] },
      { grade: 5, semester: 2, title: "Docker", items: [{ kind: "text", text: "Outlook" }] },
    ],
  };

  test("transferring creates it in order and answers its id", () => {
    const written = setCurriculum(db, content);
    assert.ok(written.id);
    assert.deepEqual(outline(written), ["S1 JPA: PRES Basics | PRES Queries (Teil 2) | divider | EXE First JPA", 'S2 Docker: "Outlook"']);
  });

  test("one path that names no page: nothing stored, the answer names it", () => {
    const bad = structuredClone(content);
    bad.blocks[0].items[2] = page("WMC 4/JPA/(05) Gone (PRES).md");
    bad.blocks[1].title = "";
    assert.throws(
      () => setCurriculum(db, bad),
      (error) => error instanceof InvalidInputError && error.problems.length === 2 && error.problems.some((problem) => problem.field === "blocks[0].items[2]" && /Gone/.test(problem.message))
    );
    assert.equal(listCurricula(db).length, 0);
  });

  test("replacing keeps the plans' entries made from items that go", () => {
    const { courses } = school();
    const written = setCurriculum(db, content);
    const item = written.blocks[0].items[1];
    db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, item_id) VALUES (?, '2026-09-14', 1, 0, ?, ?)").run(courses[1].id, item.path, item.id);
    const replaced = setCurriculum(db, { curriculumId: written.id, name: "WMC 4", blocks: [{ grade: 5, semester: 1, title: "JPA", items: [page(pages.basics)] }] });
    assert.deepEqual(outline(replaced), ["S1 JPA: PRES Basics"]);
    assert.equal(db.prepare("SELECT path FROM plan_entry").get().path, pages.queries);
  });

  test("a name another curriculum carries is refused", () => {
    setCurriculum(db, content);
    assert.throws(() => setCurriculum(db, { ...content }), (error) => error.problems?.[0]?.field === "name");
  });
});
