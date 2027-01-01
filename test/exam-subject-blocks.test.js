/**
 * Offered blocks and the choice of blocks of a line (`subject-blocks`), unit
 * by unit: the step that adds them to a database (migration 069) with its
 * triggers, a curriculum that holds offered blocks, who changes them and who
 * the school's standard, a line that takes an offered block and leaves a
 * block of the standard out, a class that does so for itself, the copy of a
 * line, the way back to a line, Undo, and what follows for a course: the
 * blocks it works on, what it owes, what is missing, a need left open, the
 * lesson log's panel and the blocks a student is told.
 *
 * One school serves all of it: `WMC` with `Docker`, `Backend` and
 * `Kubernetes` in the school's standard and the offers `Podman` and
 * `Flutter`; the line `Maier` takes `Podman` and leaves `Docker` out,
 * `4AHIF` follows it, `4BHIF` follows `Standard`.
 *
 * No browser, no login, no server: database and corpus are fixtures in
 * temporary directories (`planned-fixtures.js`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, test } from "node:test";

import { boardOf } from "../exam/class-board.js";
import { needsOf, needStates, placesOf, setBlockNeeds, setLineBlock, setLineBlockUse, usedPlacesOf } from "../exam/class-curriculum.js";
import { cohortOf, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, carriersOf, competencesOf, coversOf, missingOf, owed, setCover, setTick } from "../exam/competences.js";
import { courseScope, movedInOf, unusedOf } from "../exam/course-scope.js";
import { addBlock, addItems, createCurriculum, getCurriculum, moveBlock, removeBlock, renameBlock, requireBlockChange, setBlockOffered, setCurriculum, stoppersOf, subjectOf, takersOf } from "../exam/curriculum.js";
import { migrate, readMigrations } from "../exam/db.js";
import { missingAndCoverage } from "../exam/gradebook.js";
import { guideTabs } from "../exam/guide.js";
import { classLineOf, createLine, followLine, setDefaultLine, withLineChange } from "../exam/lines.js";
import { createFromPanel, planOf, studentPlan } from "../exam/plan.js";
import { setProgramme } from "../exam/programmes.js";
import { withCurriculumChange } from "../exam/undo.js";
import { enterLessons } from "./exam-fixtures.js";
import { at, mondays, openPlanned, pages, periods, year2036 } from "./planned-fixtures.js";

const page = (corpusPath) => ({ kind: "page", path: corpusPath });
const by = { username: "amaier" };

let open;
let db;

beforeEach(async () => {
  open = await openPlanned();
  db = open.db;
});

afterEach(() => open.close());

/** The refusal `run` throws: its key, its kind and the keys of its problems. */
function refused(run) {
  try {
    run();
  } catch (error) {
    return { key: error.key ?? error.message, kind: error.constructor.name, problems: (error.problems ?? []).map((problem) => problem.key), error };
  }
  return assert.fail("was not refused");
}

/**
 * The school of the change's scenarios, in the school year 2036/37:
 *
 * `WMC` holds in the school's standard `Docker` and `Backend` in 4 WS and
 * `Kubernetes` in 4 SS, and as offers `Podman`, meant for 4 WS, and
 * `Flutter`, meant for 4 SS; each of `Docker`, `Kubernetes` and `Podman`
 * holds one page. `Kubernetes` needs `Docker`.
 *
 * The line `Standard` (owner `gunter`, the default) holds `Container bauen`,
 * covered by `Docker` alone, `Images bauen`, covered by `Docker` and
 * `Podman`, and `Cluster betreiben`, covered by `Kubernetes`. The line
 * `Maier` (owner `amaier`) is a copy of it that takes `Podman` and leaves
 * `Docker` out. `4AHIF` follows `Maier`, `4BHIF` the default line.
 */
function school() {
  const year = createYear(db, year2036);
  setCurrentYear(db, year.id);
  const curriculum = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" });
  const add = (grade, semester, title, { corpusPath = null, offered = false } = {}) => {
    const made = addBlock(db, curriculum.id, { grade, semester, title, offered }).blocks.find((block) => block.title === title);
    if (corpusPath) addItems(db, made.id, { items: [page(corpusPath)] });
    return made.id;
  };
  const blocks = {
    docker: add(4, 1, "Docker", { corpusPath: pages.acid }),
    backend: add(4, 1, "Backend"),
    kubernetes: add(4, 2, "Kubernetes", { corpusPath: pages.cqrs }),
    podman: add(4, 1, "Podman", { corpusPath: pages.homework, offered: true }),
    flutter: add(4, 2, "Flutter", { offered: true }),
  };
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 3, 3] }] }, by);
  setBlockNeeds(db, blocks.kubernetes, [blocks.docker], { username: "admin" });
  const legal = addLegalCompetence(db, curriculum.id, { grade: 4, name: "Container" });
  const standard = createLine(db, curriculum.id, { name: "Standard" }, { username: "gunter" });
  setDefaultLine(db, curriculum.id, standard);
  const competence = (name, ...carriers) => {
    const id = addCompetence(db, standard, { name, legalId: legal });
    for (const blockId of carriers) setCover(db, standard, blockId, id, true);
    return id;
  };
  const c = {
    container: competence("Container bauen", blocks.docker),
    images: competence("Images bauen", blocks.docker, blocks.podman),
    cluster: competence("Cluster betreiben", blocks.kubernetes),
  };
  setTick(db, standard, { path: pages.acid, competenceId: c.container, ticked: true });
  const maier = createLine(db, curriculum.id, { name: "Maier", copyOf: standard }, by);
  const use = (lineId, blockId, value, place = null) => setLineBlockUse(db, lineId, blockId, value, { place, programmeId: programme, username: "amaier" });
  use(maier, blocks.podman, true);
  use(maier, blocks.docker, false);
  const klass = (name, teacher) => {
    const made = createClass(db, year.id, { name, students: [{ username: "if150001", name: "Anna Aigner" }] });
    const course = createCourse(db, made.id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: curriculum.id });
    enterLessons(db, course.id, teacher, [{ weekday: 1, period: 1 }], periods);
    return { id: made.id, cohort: cohortOf(name.toLowerCase(), year), course: () => getCourse(db, course.id) };
  };
  const a = klass("4AHIF", "amaier");
  const b = klass("4BHIF", "bbauer");
  followLine(db, a.cohort, curriculum.id, maier, {}, by);
  return { year, id: curriculum.id, blocks, programme, legal, standard, maier, c, a, b, use };
}

/** The titles of the blocks of `places` that say `flag`, in order. */
const titles = (places, flag = "used") => [...places.values()].filter((place) => place[flag]).map((place) => place.title);

describe("the step that adds offered blocks (migration 069)", () => {
  /** A database at the schema before offered blocks: `WMC` with `Docker` in 4 WS and `Kubernetes` in 4 SS, a line `Standard` that teaches `Kubernetes` in 5 WS, and `DBI` with `SQL`. */
  function before() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-offered-"));
    const dbPath = path.join(dir, "old.sqlite");
    const old = new DatabaseSync(dbPath);
    old.exec("PRAGMA foreign_keys = ON");
    migrate(old, dbPath, readMigrations().slice(0, 68));
    const insert = (sql, ...params) => Number(old.prepare(sql).run(...params).lastInsertRowid);
    const wmc = insert("INSERT INTO curriculum (name) VALUES ('WMC')");
    const dbi = insert("INSERT INTO curriculum (name) VALUES ('DBI')");
    const block = (curriculum, grade, semester, position, title) => insert("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, ?, ?, ?, ?)", curriculum, grade, semester, position, title);
    const ids = { wmc, dbi, docker: block(wmc, 4, 1, 0, "Docker"), kubernetes: block(wmc, 4, 2, 0, "Kubernetes"), sql: block(dbi, 4, 1, 0, "SQL") };
    ids.line = insert("INSERT INTO line (curriculum_id, name) VALUES (?, 'Standard')", wmc);
    old.prepare("INSERT INTO line_block (line_id, block_id, grade, semester, at) VALUES (?, ?, 5, 1, '2036-09-15T07:00:00.000Z')").run(ids.line, ids.kubernetes);
    return { old, dbPath, ids, close: () => (old.close(), fs.rmSync(dir, { recursive: true, force: true })) };
  }

  test("an updated database teaches every block as before: nothing is offered, nothing left out, and a line's place stays", () => {
    const { old, dbPath, ids, close } = before();
    try {
      const was = [...placesOf(old, ids.wmc, ids.line).values()].map(({ title, grade, semester, moved }) => [title, grade, semester, moved]);
      migrate(old, dbPath);
      assert.deepEqual(old.prepare("SELECT title, offered FROM curriculum_block ORDER BY id").all().map((row) => [row.title, row.offered]), [["Docker", 0], ["Kubernetes", 0], ["SQL", 0]]);
      assert.equal(old.prepare("SELECT COUNT(*) AS n FROM line_block_left").get().n, 0);
      const places = placesOf(old, ids.wmc, ids.line);
      assert.deepEqual([...places.values()].map(({ title, grade, semester, moved }) => [title, grade, semester, moved]), was);
      assert.deepEqual([...places.values()].map(({ title, offered, left, taken, used }) => [title, offered, left, taken, used]), [["Docker", false, false, false, true], ["Kubernetes", false, false, false, true]]);
      assert.deepEqual(titles(placesOf(old, ids.wmc, null)), ["Docker", "Kubernetes"], "the school teaches both");
    } finally {
      close();
    }
  });

  test("the triggers refuse an offered block left out and a block of another curriculum, and clean up in both directions of `offered`", () => {
    const { old, dbPath, ids, close } = before();
    try {
      migrate(old, dbPath);
      const at = "2036-09-15T07:00:00.000Z";
      const left = (blockId) => old.prepare("INSERT INTO line_block_left (line_id, block_id, at) VALUES (?, ?, ?)").run(ids.line, blockId, at);
      const placed = (blockId, grade, semester) => old.prepare("INSERT INTO line_block (line_id, block_id, grade, semester, at) VALUES (?, ?, ?, ?, ?)").run(ids.line, blockId, grade, semester, at);
      const rows = (table, blockId) => old.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE block_id = ?`).get(blockId).n;
      const offered = (blockId, value) => old.prepare("UPDATE curriculum_block SET offered = ? WHERE id = ?").run(value, blockId);

      assert.throws(() => left(ids.sql), /a block of another curriculum/);
      // A place that is the school's is refused for a block of the standard, as before.
      assert.throws(() => placed(ids.docker, 4, 1), /a line's place that is the school's/);

      // Out of the standard: what was left out is dropped, a place of the line's own stays and means "taken".
      left(ids.docker);
      left(ids.kubernetes);
      offered(ids.kubernetes, 1);
      assert.deepEqual([rows("line_block_left", ids.kubernetes), rows("line_block", ids.kubernetes), rows("line_block_left", ids.docker)], [0, 1, 1]);
      assert.throws(() => left(ids.kubernetes), /an offered block left out/);
      // An offered block is taken by a row, also in the place it is meant for; moving the block there keeps that row.
      old.prepare("UPDATE curriculum_block SET grade = 5, semester = 1 WHERE id = ?").run(ids.kubernetes);
      assert.equal(rows("line_block", ids.kubernetes), 1, "taken where it is meant for");
      offered(ids.docker, 1);
      assert.equal(rows("line_block_left", ids.docker), 0);
      placed(ids.docker, 4, 1);

      // Into the standard: a row in the block's own place is no departure any more and goes; one elsewhere stays.
      offered(ids.kubernetes, 0);
      assert.equal(rows("line_block", ids.kubernetes), 0);
      old.prepare("UPDATE line_block SET grade = 4, semester = 2 WHERE block_id = ?").run(ids.docker);
      offered(ids.docker, 0);
      assert.deepEqual(old.prepare("SELECT grade, semester FROM line_block WHERE block_id = ?").all(ids.docker).map((row) => [row.grade, row.semester]), [[4, 2]]);
      // A write that does not change `offered` cleans up nothing.
      left(ids.kubernetes);
      offered(ids.kubernetes, 0);
      assert.equal(rows("line_block_left", ids.kubernetes), 1);
    } finally {
      close();
    }
  });
});

describe("a curriculum holds offered blocks (subject-blocks)", () => {
  test("an offered block stands apart from the school's standard, is meant for a grade and semester, and nobody teaches it until it is taken", () => {
    const s = school();
    const view = getCurriculum(db, s.id, null, { lineId: s.standard });
    assert.deepEqual(view.blocks.map((block) => [block.title, block.grade, block.semester, block.offered, block.used]), [
      ["Docker", 4, 1, false, true],
      ["Backend", 4, 1, false, true],
      ["Podman", 4, 1, true, false],
      ["Kubernetes", 4, 2, false, true],
      ["Flutter", 4, 2, true, false],
    ]);
    assert.deepEqual(titles(placesOf(db, s.id, null)), ["Docker", "Backend", "Kubernetes"], "the school teaches its standard alone");
    assert.deepEqual(titles(placesOf(db, s.id, s.standard)), ["Docker", "Backend", "Kubernetes"]);
    // Its own order among the offers of its semester, and that of the standard is untouched by it.
    const second = addBlock(db, s.id, { grade: 4, semester: 1, title: "Bun", offered: true }).blocks;
    assert.deepEqual(second.filter((block) => block.semester === 1).map((block) => [block.title, block.position, block.offered]), [["Docker", 0, false], ["Backend", 1, false], ["Podman", 0, true], ["Bun", 1, true]]);
    const bun = second.find((block) => block.title === "Bun").id;
    moveBlock(db, bun, { position: 0 });
    assert.deepEqual(getCurriculum(db, s.id).blocks.filter((block) => block.semester === 1).map((block) => block.title), ["Docker", "Backend", "Bun", "Podman"]);
  });

  test("every teacher changes an offered block and the admin the school's standard", () => {
    const s = school();
    const rowOf = (id) => db.prepare("SELECT * FROM curriculum_block WHERE id = ?").get(id);
    requireBlockChange(db, { admin: false }, rowOf(s.blocks.flutter));
    requireBlockChange(db, { admin: true }, rowOf(s.blocks.docker));
    const no = refused(() => requireBlockChange(db, { admin: false }, rowOf(s.blocks.docker)));
    assert.deepEqual([no.kind, no.key], ["ForbiddenError", "exam.errors.subjectBlocks.standard"]);
    renameBlock(db, s.blocks.flutter, { title: "Flutter 3" });
    moveBlock(db, s.blocks.flutter, { grade: 5, semester: 1 });
    assert.deepEqual([rowOf(s.blocks.flutter).title, rowOf(s.blocks.flutter).grade, rowOf(s.blocks.flutter).semester, rowOf(s.blocks.flutter).offered], ["Flutter 3", 5, 1, 1]);
  });

  test("an offered block that a line or a class takes is not removed, and the refusal names them; given back it goes, with Undo", () => {
    const s = school();
    // 4BHIF takes Podman for itself, which cuts it loose.
    withLineChange(db, { cohort: s.b.cohort, curriculumId: s.id }, (lineId) => setLineBlockUse(db, lineId, s.blocks.podman, true, { programmeId: s.programme }), { username: "bbauer" });
    assert.deepEqual(takersOf(db, s.blocks.podman), { lines: [{ id: s.maier, name: "Maier" }], classes: [{ classId: s.b.id, name: "4bhif" }] });
    const no = refused(() => removeBlock(db, s.blocks.podman));
    assert.deepEqual([no.kind, no.key, no.error.params.names], ["ConflictError", "exam.errors.subjectBlocks.taken", "Maier, 4bhif"]);
    s.use(s.maier, s.blocks.podman, false);
    s.use(classLineOf(db, s.b.cohort, s.id).line.id, s.blocks.podman, false);
    const { restore } = withCurriculumChange(db, s.id, () => removeBlock(db, s.blocks.podman));
    assert.equal(getCurriculum(db, s.id).blocks.some((block) => block.title === "Podman"), false);
    restore();
    const back = getCurriculum(db, s.id).blocks.find((block) => block.title === "Podman");
    assert.deepEqual([back.id, back.offered, back.items.length], [s.blocks.podman, true, 1]);
  });

  test("into the school's standard: every line teaches the block, and one that took it elsewhere keeps its place", () => {
    const s = school();
    s.use(s.maier, s.blocks.flutter, true, { grade: 5, semester: 1 });
    assert.deepEqual(setBlockOffered(db, s.blocks.podman, false), { changed: true, offered: false, stops: { lines: [], classes: [] } });
    setBlockOffered(db, s.blocks.flutter, false);
    const of = (lineId, blockId) => (({ grade, semester, offered, used, moved, taken }) => [grade, semester, offered, used, moved, taken])(placesOf(db, s.id, lineId).get(blockId));
    assert.deepEqual(of(s.standard, s.blocks.podman), [4, 1, false, true, false, false]);
    assert.deepEqual(of(s.maier, s.blocks.podman), [4, 1, false, true, false, false], "taken where it was meant for: no departure");
    assert.deepEqual(of(s.maier, s.blocks.flutter), [5, 1, false, true, true, false], "taken elsewhere: a departure now");
    assert.deepEqual(of(null, s.blocks.flutter), [4, 2, false, true, false, false]);
  });

  test("out of the school's standard: the lines and classes that would stop teaching the block are named first, and nothing changes without the confirmation", () => {
    const s = school();
    // Standard teaches Kubernetes where the school has it; Maier gives it a place of its own.
    setLineBlock(db, s.maier, s.blocks.kubernetes, { grade: 5, semester: 1 }, { programmeId: s.programme, username: "amaier" });
    const stops = { lines: [{ id: s.standard, name: "Standard", classes: [{ classId: s.b.id, name: "4bhif" }] }], classes: [] };
    assert.deepEqual(stoppersOf(db, s.blocks.kubernetes), stops);
    assert.deepEqual(setBlockOffered(db, s.blocks.kubernetes, true), { changed: false, offered: false, stops });
    assert.equal(placesOf(db, s.id, s.standard).get(s.blocks.kubernetes).used, true);
    assert.deepEqual(setBlockOffered(db, s.blocks.kubernetes, true, { confirm: true }), { changed: true, offered: true, stops });
    assert.equal(placesOf(db, s.id, s.standard).get(s.blocks.kubernetes).used, false);
    assert.deepEqual((({ grade, semester, used, taken }) => [grade, semester, used, taken])(placesOf(db, s.id, s.maier).get(s.blocks.kubernetes)), [5, 1, true, true], "a place of its own means taken");
    // What was left out is dropped with it: Docker out of the standard is no longer "left out" by Maier, it is an offer Maier does not take.
    setBlockOffered(db, s.blocks.docker, true, { confirm: true });
    assert.deepEqual((({ offered, left, taken, used }) => [offered, left, taken, used])(placesOf(db, s.id, s.maier).get(s.blocks.docker)), [true, false, false, false]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line_block_left WHERE block_id = ?").get(s.blocks.docker).n, 0);
  });

  test("the whole write carries `offered`: a teacher adds, changes and removes offers and changes nothing of the standard; an admin changes both", () => {
    const s = school();
    const sent = () => getCurriculum(db, s.id).blocks.map(({ grade, semester, title, offered, items }) => ({ grade, semester, title, offered, items: items.map((item) => ({ kind: item.kind, path: item.path })) }));
    const write = (blocks, frame = false) => setCurriculum(db, { curriculumId: s.id, name: "WMC", fullName: "Web- und Mobile-Computing", blocks, frame });
    // A teacher: a new offer, an offer renamed by leaving the old out and sending a new one, an untaken offer left out.
    const withBun = [...sent().filter((block) => block.title !== "Flutter"), { grade: 4, semester: 2, title: "Bun", offered: true, items: [] }];
    write(withBun);
    assert.deepEqual(getCurriculum(db, s.id).blocks.map((block) => [block.title, block.offered]), [["Docker", false], ["Backend", false], ["Podman", true], ["Kubernetes", false], ["Bun", true]]);
    assert.equal(getCurriculum(db, s.id).blocks.find((block) => block.title === "Podman").id, s.blocks.podman, "a block sent under its title keeps its id");
    assert.equal(placesOf(db, s.id, s.maier).get(s.blocks.podman).used, true, "and with it who takes it");
    // A teacher may not make a block of the standard an offer, nor add one to the standard, nor leave out a taken offer.
    const toOffer = refused(() => write(sent().map((block) => (block.title === "Backend" ? { ...block, offered: true } : block))));
    assert.ok(toOffer.problems.includes("exam.errors.subjectBlocks.frameOffered"), JSON.stringify(toOffer.problems));
    const newStandard = refused(() => write([...sent(), { grade: 4, semester: 2, title: "OAuth", offered: false, items: [] }]));
    assert.ok(newStandard.problems.some((key) => key.startsWith("exam.errors.curriculum.frame")), JSON.stringify(newStandard.problems));
    const taken = refused(() => write(sent().filter((block) => block.title !== "Podman")));
    assert.ok([taken.key, ...taken.problems].includes("exam.errors.subjectBlocks.taken"), JSON.stringify([taken.key, taken.problems]));
    assert.deepEqual(getCurriculum(db, s.id).blocks.map((block) => block.title), ["Docker", "Backend", "Podman", "Kubernetes", "Bun"], "a refused write stores nothing");
    // An admin: a new block of the standard, and an offer into the standard.
    write([...sent().map((block) => (block.title === "Bun" ? { ...block, offered: false } : block)), { grade: 4, semester: 2, title: "OAuth", items: [] }], true);
    assert.deepEqual(getCurriculum(db, s.id).blocks.filter((block) => block.semester === 2).map((block) => [block.title, block.offered]), [["Kubernetes", false], ["Bun", false], ["OAuth", false]]);
  });
});

describe("a line takes and leaves blocks (subject-blocks)", () => {
  test("a line takes an offered block where it is meant for or in a place it names, and gives it back", () => {
    const s = school();
    const of = (blockId, lineId = s.maier) => (({ grade, semester, offered, taken, used, moved }) => [grade, semester, offered, taken, used, moved])(placesOf(db, s.id, lineId).get(blockId));
    assert.deepEqual(of(s.blocks.podman), [4, 1, true, true, true, false]);
    assert.deepEqual(of(s.blocks.podman, s.standard), [4, 1, true, false, false, false], "another line does not take it by that");
    const placed = s.use(s.maier, s.blocks.flutter, true, { grade: 5, semester: 1 });
    assert.deepEqual([placed.grade, placed.semester, placed.used], [5, 1, true]);
    // Moving a taken block is the move of any block; the school's place for it is the place it is meant for.
    setLineBlock(db, s.maier, s.blocks.flutter, { grade: 4, semester: 2 }, { programmeId: s.programme });
    assert.deepEqual(of(s.blocks.flutter), [4, 2, true, true, true, false]);
    // Given back by `use: false`, and by the way back to the school's place.
    assert.equal(s.use(s.maier, s.blocks.flutter, false).used, false);
    assert.deepEqual(of(s.blocks.flutter), [4, 2, true, false, false, false]);
    setLineBlock(db, s.maier, s.blocks.podman, null, { programmeId: s.programme });
    assert.equal(placesOf(db, s.id, s.maier).get(s.blocks.podman).used, false);
    // A grade the programme names no lessons for is refused, as for a block that is moved.
    assert.equal(refused(() => s.use(s.maier, s.blocks.podman, true, { grade: 3, semester: 1 })).kind, "InvalidInputError");
    assert.equal(refused(() => setLineBlockUse(db, s.maier, s.blocks.podman, "yes")).key, "exam.errors.subjectBlocks.use");
  });

  test("a line leaves a block of the standard out: nothing is removed, the block keeps a place of its own, and teaching it again brings it back there", () => {
    const s = school();
    const counts = () => ["curriculum_item", "line_block_competence", "competence_page"].map((table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
    const was = counts();
    setLineBlock(db, s.maier, s.blocks.kubernetes, { grade: 5, semester: 1 }, { programmeId: s.programme });
    const left = s.use(s.maier, s.blocks.kubernetes, false);
    assert.deepEqual([left.used, left.left, left.grade, left.semester], [false, true, 5, 1]);
    assert.deepEqual(counts(), was, "items, covers and ticks stay");
    assert.deepEqual(titles(placesOf(db, s.id, s.maier)), ["Backend", "Podman"]);
    assert.deepEqual(titles(usedPlacesOf(db, s.id, s.maier)), ["Backend", "Podman"]);
    assert.deepEqual(titles(placesOf(db, s.id, s.standard)), ["Docker", "Backend", "Kubernetes"], "the other line is untouched");
    const again = s.use(s.maier, s.blocks.kubernetes, true);
    assert.deepEqual([again.used, again.left, again.grade, again.semester, again.moved], [true, false, 5, 1, true]);
  });

  test("a copy of a line carries what it takes and leaves", () => {
    const s = school();
    const copy = createLine(db, s.id, { name: "Huber", copyOf: s.maier }, { username: "hhuber" });
    assert.deepEqual(titles(placesOf(db, s.id, copy)), ["Backend", "Podman", "Kubernetes"]);
    assert.deepEqual(titles(placesOf(db, s.id, copy), "left"), ["Docker"]);
  });

  test("a class takes and leaves blocks for itself: the first change cuts it loose on a copy, Undo lets it follow again, and the way back names what it loses", () => {
    const s = school();
    // 4BHIF follows Standard; leaving Kubernetes out cuts it loose.
    const change = withLineChange(db, { cohort: s.b.cohort, curriculumId: s.id }, (lineId) => setLineBlockUse(db, lineId, s.blocks.kubernetes, false, { programmeId: s.programme, username: "bbauer" }), { username: "bbauer" });
    assert.deepEqual(change.cut, { id: s.standard, name: "Standard" });
    const own = classLineOf(db, s.b.cohort, s.id);
    assert.equal(own.own, true);
    assert.deepEqual(titles(placesOf(db, s.id, own.line.id)), ["Docker", "Backend"]);
    assert.deepEqual(titles(placesOf(db, s.id, s.standard)), ["Docker", "Backend", "Kubernetes"], "the line it followed is as it was");
    change.restore();
    assert.deepEqual([classLineOf(db, s.b.cohort, s.id).own, classLineOf(db, s.b.cohort, s.id).line.id], [false, s.standard]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line_block_left").get().n, 1, "only Maier's Docker");

    // Planned for itself: Undo of a later change puts back what was taken and left.
    withLineChange(db, { cohort: s.b.cohort, curriculumId: s.id }, (lineId) => setLineBlockUse(db, lineId, s.blocks.kubernetes, false, { programmeId: s.programme }), { username: "bbauer" });
    const copy = classLineOf(db, s.b.cohort, s.id).line.id;
    const take = withLineChange(db, { cohort: s.b.cohort, curriculumId: s.id }, (lineId) => setLineBlockUse(db, lineId, s.blocks.flutter, true, { programmeId: s.programme }), { username: "bbauer" });
    assert.equal(take.cut, null);
    const again = withLineChange(db, { lineId: copy }, (lineId) => setLineBlockUse(db, lineId, s.blocks.kubernetes, true, { programmeId: s.programme }), { username: "bbauer" });
    again.restore();
    assert.deepEqual(titles(placesOf(db, s.id, copy)), ["Docker", "Backend", "Flutter"]);
    // The way back to Standard names the blocks whose use differs, and drops the copy with them.
    const asked = followLine(db, s.b.cohort, s.id, s.standard, {}, { username: "bbauer" });
    assert.equal(asked.followed, false);
    assert.deepEqual(asked.loses.blocks, [
      { blockId: s.blocks.kubernetes, title: "Kubernetes", offered: false, own: false, line: true },
      { blockId: s.blocks.flutter, title: "Flutter", offered: true, own: true, line: false },
    ]);
    assert.equal(followLine(db, s.b.cohort, s.id, s.standard, { confirm: true }, { username: "bbauer" }).followed, true);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line_block_left WHERE line_id = ?").get(copy).n, 0);
  });
});

describe("what follows for a course (subject-blocks)", () => {
  test("a class is taught only the blocks it uses: the course's scope, its blocks moved in, and the blocks it does not use with the reason", () => {
    const s = school();
    const scopeA = courseScope(db, s.a.course());
    const scopeB = courseScope(db, s.b.course());
    assert.deepEqual([...scopeA.blockIds].sort(), [s.blocks.backend, s.blocks.kubernetes, s.blocks.podman].sort());
    assert.deepEqual([...scopeB.blockIds].sort(), [s.blocks.docker, s.blocks.backend, s.blocks.kubernetes].sort());
    assert.deepEqual([...scopeA.unused].sort(), [s.blocks.docker, s.blocks.flutter].sort());
    assert.deepEqual([scopeA.paths.has(pages.homework), scopeA.paths.has(pages.acid), scopeB.paths.has(pages.homework), scopeB.paths.has(pages.acid)], [true, false, false, true]);
    assert.deepEqual(unusedOf(db, s.a.course()).map((each) => [each.title, each.reason]), [["Docker", "left"], ["Flutter", "notTaken"]]);
    assert.deepEqual(unusedOf(db, s.b.course()).map((each) => [each.title, each.reason]), [["Podman", "notTaken"], ["Flutter", "notTaken"]]);
    assert.deepEqual(movedInOf(db, s.a.course()), [], "an offer taken in the course's grade is no block of another grade");
    // A page of a block the class does not use names that block, and why.
    const other = scopeA.otherBlock({ path: pages.acid, setupId: null });
    assert.deepEqual([other.title, other.used, other.reason], ["Docker", false, "left"]);
    assert.equal(scopeB.otherBlock({ path: pages.acid, setupId: null }), null);
  });

  test("a competence that no used block covers is told as missing and is not owed; one a taken block covers too is carried by that block", () => {
    const s = school();
    const label = (id, lineId) => competencesOf(db, s.id, lineId).find((each) => each.id === id).label;
    const missing = missingOf(db, s.id, s.maier);
    assert.deepEqual(missing.map((each) => [each.id, each.label, each.name, each.blocks]), [[s.c.container, label(s.c.container, s.maier), "Container bauen", [{ id: s.blocks.docker, title: "Docker", reason: "left" }]]]);
    assert.deepEqual(missingOf(db, s.id, s.standard), [], "in Standard a block that is taught covers each");
    assert.deepEqual(carriersOf(db, s.id, s.maier).get(s.c.images), [s.blocks.podman]);
    assert.deepEqual(carriersOf(db, s.id, s.standard).get(s.c.images), [s.blocks.docker], "Podman is not taken there");
    assert.equal(coversOf(db, s.maier).get(s.blocks.docker).length, 2, "what the block covers stays stored");
    assert.deepEqual([...owed(db, s.a.course())].sort(), [s.c.images, s.c.cluster].sort());
    assert.deepEqual([...owed(db, s.b.course())].sort(), [s.c.container, s.c.images, s.c.cluster].sort());
    // The gradebook lists what is owed and not assessed: not what is missing.
    const open = (course) => missingAndCoverage(db, course.id).missing.notAssessed.map((each) => each.name ?? competencesOf(db, s.id, s.standard).find((competence) => competence.id === each).name).sort();
    assert.deepEqual(open(s.a.course()), ["Cluster betreiben", "Images bauen"]);
    assert.deepEqual(open(s.b.course()), ["Cluster betreiben", "Container bauen", "Images bauen"]);
    // Giving Podman back leaves Images bauen without a block that is taught, too.
    s.use(s.maier, s.blocks.podman, false);
    assert.deepEqual(missingOf(db, s.id, s.maier).map((each) => [each.name, each.blocks.map((block) => [block.title, block.reason])]), [
      ["Container bauen", [["Docker", "left"]]],
      ["Images bauen", [["Docker", "left"], ["Podman", "notTaken"]]],
    ]);
  });

  test("the curriculum's pages tell the use per line, what is missing, and on the first page under its legal competence", () => {
    const s = school();
    const view = getCurriculum(db, s.id, null, { lineId: s.maier });
    assert.deepEqual(view.blocks.map((block) => [block.title, block.offered, block.used, block.left ?? null, block.taken ?? null]), [
      ["Docker", false, false, true, false],
      ["Backend", false, true, false, false],
      ["Podman", true, true, false, true],
      ["Kubernetes", false, true, false, false],
      ["Flutter", true, false, false, false],
    ]);
    assert.deepEqual(view.missing.map((each) => each.name), ["Container bauen"]);
    s.use(s.maier, s.blocks.flutter, true, { grade: 5, semester: 1 });
    const subject = subjectOf(db, s.id, null, { lineId: s.maier });
    assert.deepEqual(subject.blocks.find((block) => block.title === "Flutter").place, { grade: 5, semester: 1 });
    assert.deepEqual((({ grade, semester }) => [grade, semester])(subject.blocks.find((block) => block.title === "Flutter")), [4, 2], "the block itself says what it is meant for");
    const told = subject.told.find((entry) => entry.grade === 4).legal.find((each) => each.id === s.legal);
    assert.deepEqual(told.missing, [{ id: s.c.container, blocks: [{ id: s.blocks.docker, title: "Docker", reason: "left" }] }]);
    assert.equal(told.uncarried.includes(s.c.container), false, "missing is not 'no block covers it yet'");
    assert.deepEqual(subjectOf(db, s.id, null, { lineId: s.standard }).told.find((entry) => entry.grade === 4).legal.find((each) => each.id === s.legal).missing, []);
  });

  test("a need for a block that is not used is told, and not for a block that is itself not used", () => {
    const s = school();
    const needs = needsOf(db, [s.id]);
    const maier = needStates(placesOf(db, s.id, s.maier), needs);
    assert.deepEqual(maier.unused, [{ blockId: s.blocks.kubernetes, needsId: s.blocks.docker, reason: "left" }]);
    assert.deepEqual([maier.before, maier.same], [[], []]);
    assert.deepEqual(needStates(placesOf(db, s.id, s.standard), needs).unused, []);
    // Once Kubernetes is left out as well nothing is told: a block that is not taught needs nothing.
    s.use(s.maier, s.blocks.kubernetes, false);
    assert.deepEqual(needStates(placesOf(db, s.id, s.maier), needs).unused, []);
  });

  test("the board of a line and of a class: the used blocks in their semesters, what is left out, the offers not taken, what is missing and the need left open", () => {
    const s = school();
    const admin = { admin: true, username: "admin", scope: { all: true, classIds: null } };
    const ofLine = boardOf(db, { programmeId: s.programme, lineId: s.maier }, admin);
    const wmc = ofLine.subjects.find((subject) => subject.curriculumId === s.id);
    assert.deepEqual(wmc.blocks.map((block) => [block.title, block.offered, block.used]), [["Backend", false, true], ["Podman", true, true], ["Kubernetes", false, true]]);
    assert.deepEqual(wmc.left.map((block) => [block.title, block.school.grade, block.school.semester]), [["Docker", 4, 1]]);
    assert.deepEqual(wmc.offers.map((block) => [block.title, block.grade, block.semester]), [["Flutter", 4, 2]]);
    assert.deepEqual(wmc.missing.map((each) => each.name), ["Container bauen"]);
    assert.deepEqual(wmc.competences.filter((each) => each.missing).map((each) => [each.name, each.missingBlocks.map((block) => block.title)]), [["Container bauen", ["Docker"]]]);
    assert.deepEqual(ofLine.states.unused, [{ blockId: s.blocks.kubernetes, needsId: s.blocks.docker, reason: "left" }]);
    // The school's standard: every offer in the tray, nothing left out.
    const ofSchool = boardOf(db, { programmeId: s.programme }, admin).subjects.find((subject) => subject.curriculumId === s.id);
    assert.deepEqual([ofSchool.blocks.map((block) => block.title), ofSchool.left, ofSchool.offers.map((block) => block.title)], [["Docker", "Backend", "Kubernetes"], [], ["Podman", "Flutter"]]);
    // A class that follows Maier reads Maier's choice.
    const ofClass = boardOf(db, { classId: s.a.id }, admin).subjects.find((subject) => subject.curriculumId === s.id);
    assert.deepEqual([ofClass.blocks.map((block) => block.title), ofClass.left.map((block) => block.title), ofClass.offers.map((block) => block.title)], [["Backend", "Podman", "Kubernetes"], ["Docker"], ["Flutter"]]);
  });

  test("the lesson log: the panel's plan names the blocks the class does not use, a lesson that holds a page of one says so, and such a page creates no graded work", () => {
    const s = school();
    const monday = "2036-09-15";
    const plan = (course) => planOf(db, course, periods, { from: monday, to: monday });
    assert.deepEqual(plan(s.a.course()).unused.map((each) => [each.title, each.reason]), [["Docker", "left"], ["Flutter", "notTaken"]]);
    assert.deepEqual(plan(s.b.course()).unused.map((each) => each.title), ["Podman", "Flutter"]);
    // Docker's page in a lesson of 4AHIF, which leaves Docker out, and in one of 4BHIF, which teaches it.
    const enter = (course) => db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, continued) VALUES (?, ?, 1, 0, ?, 0)").run(course.id, monday, pages.acid);
    enter(s.a.course());
    enter(s.b.course());
    const entryOf = (course) => plan(course).weeks.flatMap((week) => week.lessons).filter(Boolean).flatMap((lesson) => lesson.entries).find((entry) => entry.path === pages.acid);
    assert.deepEqual(entryOf(s.a.course()).unusedBlock, { id: s.blocks.docker, title: "Docker", reason: "left" });
    assert.equal(entryOf(s.b.course()).unusedBlock, undefined);
  });

  test("a student is told the blocks the class uses, and not one it leaves out or does not take", () => {
    const s = school();
    // Docker's and Podman's page stand in a lesson of each class.
    const enter = (course, position, corpusPath) => db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, continued) VALUES (?, '2036-09-15', 1, ?, ?, 0)").run(course.id, position, corpusPath);
    for (const course of [s.a.course(), s.b.course()]) {
      enter(course, 0, pages.acid);
      enter(course, 1, pages.homework);
    }
    const tabs = (course) => guideTabs(db, course, studentPlan(planOf(db, course, periods, { from: "2036-09-15", to: "2036-09-15" }), { readable: new Set(Object.values(pages)), sources: true })).tabs.map((tab) => tab.title ?? null);
    // The page of a block the class does not use stands with the pages of no block.
    assert.deepEqual(tabs(s.a.course()), ["Podman", null]);
    assert.deepEqual(tabs(s.b.course()), ["Docker", null]);
  });
});

describe("graded work of a block the class does not use (subject-blocks)", () => {
  test("the homework of `Podman` is created for the class that takes it and refused for the one that does not", () => {
    const s = school();
    const item = db.prepare("SELECT id FROM curriculum_item WHERE block_id = ?").get(s.blocks.podman).id;
    const drop = (course) => createFromPanel(db, course, periods, { date: mondays[1], period: 1, itemId: item }, { at: at(mondays[0]) });
    const no = refused(() => drop(s.b.course()));
    assert.deepEqual([no.kind, no.key, no.error.params.title], ["ConflictError", "exam.errors.subjectBlocks.notUsed", "Podman"]);
    assert.doesNotThrow(() => drop(s.a.course()), "4AHIF takes Podman: its homework is created");
  });
});
