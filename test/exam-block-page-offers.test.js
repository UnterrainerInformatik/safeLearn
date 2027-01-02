/**
 * Offers among the pages of a block (`block-page-offers`), unit by unit: the
 * step that adds them to a database (migration 071) with its triggers, a
 * block that holds pages of the standard and offers, who changes what an
 * item is, a line that takes an offer and leaves a page out, a class that
 * does so for itself, the copy of a line, the way back, Undo, and what
 * follows for a course: what counts in its lesson log, graded work, test
 * slides, what is covered earlier, the held filling of the board and the
 * comparison of a takeover.
 *
 * One school serves all of it: `WMC` with `Docker` in 4 WS - seven pages of
 * the standard and two offers, one of them a homework - and `Kubernetes` in
 * 4 SS; the line `Maier` takes the `Docker Lernstrecke` and leaves `Images`
 * out; `4AHIF` follows `Maier`, `4BHIF` follows `Standard`, `4CHIF` follows
 * no line.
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

import { boardOf, heldItemsOf } from "../exam/class-board.js";
import { itemUseOf, setLineBlockUse, setLineItemUse, useIn } from "../exam/class-curriculum.js";
import { cohortOf, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, coveredEarlier, coversOf, setCover, setTick, ticksOf, competencesOf } from "../exam/competences.js";
import { courseScope } from "../exam/course-scope.js";
import { addBlock, addItems, createCurriculum, getCurriculum, moveItem, removeItem, setCurriculum, setItemOffered, setTestRequired, updateItem, usersOfItem } from "../exam/curriculum.js";
import { migrate, readMigrations } from "../exam/db.js";
import { changeLineFrom, createLine, effectiveLineId, followLine, withLineChange } from "../exam/lines.js";
import { createFromPanel, planOf } from "../exam/plan.js";
import { setDoneEarlier } from "../exam/planned-setup.js";
import { setProgramme } from "../exam/programmes.js";
import { compareLine } from "../exam/takeover.js";
import { withCurriculumChange } from "../exam/undo.js";
import { enterLessons } from "./exam-fixtures.js";
import { mondays, openPlanned, periods, year2036 } from "./planned-fixtures.js";

const folder = "TOPICS/WMC 4/(02) Docker";
const docker = {
  intro: `${folder}/(01) Docker Intro (PRES).md`,
  containers: `${folder}/(02) Containers (PRES).md`,
  images: `${folder}/(03) Images (PRES).md`,
  volumes: `${folder}/(04) Volumes (PRES).md`,
  networks: `${folder}/(05) Networks (PRES).md`,
  compose: `${folder}/(06) Compose (PRES).md`,
  depth: `${folder}/(07) Compose in Depth (PRES).md`,
};
const offers = {
  lernstrecke: `${folder}/(08) Docker Lernstrecke (TECH).md`,
  homework: `${folder}/(09) Compose Übung (HW).md`,
};
const kube = {
  basics: "TOPICS/WMC 4/(03) Kubernetes/(01) Kubernetes Basics (PRES).md",
  complex: "TOPICS/WMC 4/(03) Kubernetes/(06) Complex Deployment (PRES).md",
};

const page = (corpusPath, more = {}) => ({ kind: "page", path: corpusPath, ...more });
const by = { username: "amaier" };
const admin = { admin: true, username: "admin", scope: { all: true, classIds: new Set() } };

let open;
let db;

beforeEach(async () => {
  open = await openPlanned();
  db = open.db;
  for (const file of [...Object.values(docker), ...Object.values(offers), ...Object.values(kube)]) open.write(file, "# Page\n\nSome work to do.\n");
  await open.rescan();
});

afterEach(() => open.close());

/** The refusal `run` throws: its key and its kind. */
function refused(run) {
  try {
    run();
  } catch (error) {
    return { key: error.key ?? error.message, kind: error.constructor.name, error };
  }
  return assert.fail("was not refused");
}

/** The school of the change's scenarios, in the school year 2036/37 (see the file's head). */
function school() {
  const year = createYear(db, year2036);
  setCurrentYear(db, year.id);
  const curriculum = createCurriculum(db, { name: "WMC" });
  const add = (semester, title, items) => {
    const made = addBlock(db, curriculum.id, { grade: 4, semester, title }).blocks.find((block) => block.title === title);
    addItems(db, made.id, { items });
    return made.id;
  };
  const blocks = {
    docker: add(1, "Docker", Object.values(docker).map((file) => page(file))),
    kubernetes: add(2, "Kubernetes", Object.values(kube).map((file) => page(file))),
  };
  addItems(db, blocks.docker, { items: [page(offers.lernstrecke), page(offers.homework)], offered: true });
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 3, 3] }] }, by);
  const legal = addLegalCompetence(db, curriculum.id, { grade: 4, name: "Container" });
  const standard = createLine(db, curriculum.id, { name: "Standard" }, { username: "gunter" });
  const images = addCompetence(db, standard, { name: "Images bauen", legalId: legal });
  setCover(db, standard, blocks.docker, images, true);
  setTick(db, standard, { path: docker.images, competenceId: images, ticked: true });
  const maier = createLine(db, curriculum.id, { name: "Maier", copyOf: standard }, by);
  setLineItemUse(db, maier, blocks.docker, [{ path: offers.lernstrecke }], true, { username: "amaier" });
  setLineItemUse(db, maier, blocks.docker, [{ path: docker.images }], false, { username: "amaier" });
  const klass = (name, teacher) => {
    const made = createClass(db, year.id, { name, students: [{ username: "if150001", name: "Anna Aigner" }] });
    const course = createCourse(db, made.id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: curriculum.id });
    enterLessons(db, course.id, teacher, [{ weekday: 1, period: 1 }], periods);
    return { id: made.id, cohort: cohortOf(name.toLowerCase(), year), course: () => getCourse(db, course.id) };
  };
  const a = klass("4AHIF", "amaier");
  const b = klass("4BHIF", "bbauer");
  const c = klass("4CHIF", "cclar");
  followLine(db, a.cohort, curriculum.id, maier, {}, by);
  followLine(db, b.cohort, curriculum.id, standard, {}, by);
  return { year, id: curriculum.id, blocks, programme, standard, maier, images, a, b, c };
}

const nameOf = (corpusPath) => path.posix.basename(corpusPath, ".md").replace(/^\(\d+\) /, "").replace(/ \([A-Z]+\)$/, "");
/** What line `lineId` (null: the school) says of the pages of `blockId`: `name offered/standard used/reason`. */
const told = (curriculumId, lineId, blockId) => (itemUseOf(db, curriculumId, lineId).get(blockId) ?? []).map((item) => `${nameOf(item.path)} ${item.offered ? "offer" : "standard"} ${item.used ? "used" : item.reason}`);
const usedIn = (curriculumId, lineId, blockId) => (itemUseOf(db, curriculumId, lineId).get(blockId) ?? []).filter((item) => item.used).map((item) => nameOf(item.path));
const uses = (curriculumId, lineId, blockId, corpusPath) => useIn(itemUseOf(db, curriculumId, lineId), blockId, { path: corpusPath }).used;
const itemOf = (curriculumId, corpusPath, blockId = null) => getCurriculum(db, curriculumId).blocks.filter((block) => blockId === null || block.id === blockId).flatMap((block) => block.items).find((item) => item.path === corpusPath);
const rows = () => db.prepare("SELECT line_id, block_id, path FROM line_item_use ORDER BY line_id, block_id, path").all().map((row) => ({ ...row }));

describe("the step that adds offers among the pages of a block (migration 071)", () => {
  /** A database at the schema before: `WMC` with `Docker` holding two pages, a text, a divider and an online test, an open line and the closed line of a stretch that ended. */
  function before() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-page-offers-"));
    const dbPath = path.join(dir, "old.sqlite");
    const old = new DatabaseSync(dbPath);
    old.exec("PRAGMA foreign_keys = ON");
    migrate(old, dbPath, readMigrations().slice(0, 70));
    const insert = (sql, ...params) => Number(old.prepare(sql).run(...params).lastInsertRowid);
    const wmc = insert("INSERT INTO curriculum (name) VALUES ('WMC')");
    const dbi = insert("INSERT INTO curriculum (name) VALUES ('DBI')");
    const block = insert("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, 4, 1, 0, 'Docker')", wmc);
    const other = insert("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, 4, 1, 0, 'SQL')", dbi);
    const setup = insert("INSERT INTO planned_setup (curriculum_id, kind, title) VALUES (?, 'onlinetest', 'Docker Quiz')", wmc);
    const item = (position, kind, file, text, setupId = null) => insert("INSERT INTO curriculum_item (block_id, position, kind, path, text, setup_id) VALUES (?, ?, ?, ?, ?, ?)", block, position, kind, file, text, setupId);
    const ids = { wmc, block, other, setup, intro: item(0, "page", docker.intro, null), images: item(1, "page", docker.images, null), text: item(2, "text", null, "Recap"), divider: item(3, "divider", null, null), quiz: item(4, "text", null, "Docker Quiz", setup) };
    ids.line = insert("INSERT INTO line (curriculum_id, name) VALUES (?, 'Standard')", wmc);
    ids.closed = insert("INSERT INTO line (curriculum_id, class_letters, class_entry, closed_at) VALUES (?, 'chif', 2033, '2036-10-01T08:00:00.000Z')", wmc);
    ids.closedToo = insert("INSERT INTO line (curriculum_id, class_letters, class_entry, closed_at) VALUES (?, 'dhif', 2033, '2036-10-01T08:00:00.000Z')", wmc);
    return { old, dbPath, ids, close: () => (old.close(), fs.rmSync(dir, { recursive: true, force: true })) };
  }

  test("an updated database counts every page as before: nothing is an offer, no row is written, and every line uses every page", () => {
    const { old, dbPath, ids, close } = before();
    try {
      const was = JSON.stringify([...itemUseOf(old, ids.wmc, ids.line)]);
      const heldWas = JSON.stringify([...heldItemsOf(old, ids.wmc, ids.line)]);
      migrate(old, dbPath);
      assert.deepEqual(old.prepare("SELECT offered FROM curriculum_item ORDER BY id").all().map((row) => row.offered), [0, 0, 0, 0, 0]);
      assert.equal(old.prepare("SELECT COUNT(*) AS n FROM line_item_use").get().n, 0);
      assert.equal(JSON.stringify([...itemUseOf(old, ids.wmc, ids.line)]), was);
      assert.equal(JSON.stringify([...heldItemsOf(old, ids.wmc, ids.line)]), heldWas);
      assert.deepEqual(itemUseOf(old, ids.wmc, null).get(ids.block).map((item) => [item.path ?? item.setupId, item.offered, item.used]), [[docker.intro, false, true], [docker.images, false, true], [ids.setup, false, true]], "the school uses the pages and the online test; a text and a divider are neither");
    } finally {
      close();
    }
  });

  test("the triggers refuse an offer that is no page, a row of another curriculum and a row that names nothing or both", () => {
    const { old, dbPath, ids, close } = before();
    try {
      migrate(old, dbPath);
      const at = "2036-09-15T07:00:00.000Z";
      assert.throws(() => old.prepare("UPDATE curriculum_item SET offered = 1 WHERE id = ?").run(ids.text), /an offer that is no page and no online test/);
      assert.throws(() => old.prepare("UPDATE curriculum_item SET offered = 1 WHERE id = ?").run(ids.divider), /an offer that is no page and no online test/);
      assert.throws(() => old.prepare("INSERT INTO curriculum_item (block_id, position, kind, text, offered) VALUES (?, 9, 'text', 'No', 1)").run(ids.block), /an offer that is no page and no online test/);
      old.prepare("UPDATE curriculum_item SET offered = 1 WHERE id = ?").run(ids.quiz);
      old.prepare("UPDATE curriculum_item SET offered = 0 WHERE id = ?").run(ids.quiz);
      assert.throws(() => old.prepare("INSERT INTO line_item_use (line_id, block_id, path, at) VALUES (?, ?, ?, ?)").run(ids.line, ids.other, docker.intro, at), /a block of another curriculum/);
      assert.throws(() => old.prepare("INSERT INTO line_item_use (line_id, block_id, at) VALUES (?, ?, ?)").run(ids.line, ids.block, at), /CHECK/);
      assert.throws(() => old.prepare("INSERT INTO line_item_use (line_id, block_id, path, setup_id, at) VALUES (?, ?, ?, ?, ?)").run(ids.line, ids.block, docker.intro, ids.setup, at), /CHECK/);
      old.prepare("INSERT INTO line_item_use (line_id, block_id, path, at) VALUES (?, ?, ?, ?)").run(ids.line, ids.block, docker.intro, at);
      assert.throws(() => old.prepare("INSERT INTO line_item_use (line_id, block_id, path, at) VALUES (?, ?, ?, ?)").run(ids.line, ids.block, docker.intro, at), /UNIQUE/);
    } finally {
      close();
    }
  });

  test("what an item is changes: the rows of open lines are dropped, and a closed line goes on using what it used, in both directions", () => {
    const { old, dbPath, ids, close } = before();
    try {
      migrate(old, dbPath);
      const at = "2036-09-15T07:00:00.000Z";
      const leave = (lineId) => old.prepare("INSERT INTO line_item_use (line_id, block_id, path, at) VALUES (?, ?, ?, ?)").run(lineId, ids.block, docker.images, at);
      const state = () => [ids.line, ids.closed, ids.closedToo].map((lineId) => useIn(itemUseOf(old, ids.wmc, lineId), ids.block, { path: docker.images }).used);
      // The open line and one closed line leave `Images` out; the other closed line uses it.
      leave(ids.line);
      leave(ids.closedToo);
      assert.deepEqual(state(), [false, true, false]);
      old.prepare("UPDATE curriculum_item SET offered = 1 WHERE id = ?").run(ids.images);
      assert.deepEqual(state(), [false, true, false], "out of the standard: nobody open uses it, the closed lines as before");
      assert.deepEqual(old.prepare("SELECT line_id FROM line_item_use ORDER BY line_id").all().map((row) => row.line_id), [ids.closed], "the closed line that used it takes it now");
      // The open line takes the offer; into the standard everybody open uses it.
      old.prepare("INSERT INTO line_item_use (line_id, block_id, path, at) VALUES (?, ?, ?, ?)").run(ids.line, ids.block, docker.images, at);
      old.prepare("UPDATE curriculum_item SET offered = 0 WHERE id = ?").run(ids.images);
      assert.deepEqual(state(), [true, true, false]);
      assert.deepEqual(old.prepare("SELECT line_id FROM line_item_use ORDER BY line_id").all().map((row) => row.line_id), [ids.closedToo], "the closed line that did not use it leaves it out now");
      // The same for an online test, by its settings.
      old.prepare("INSERT INTO line_item_use (line_id, block_id, setup_id, at) VALUES (?, ?, ?, ?)").run(ids.line, ids.block, ids.setup, at);
      old.prepare("UPDATE curriculum_item SET offered = 1 WHERE id = ?").run(ids.quiz);
      assert.deepEqual([ids.line, ids.closed].map((lineId) => useIn(itemUseOf(old, ids.wmc, lineId), ids.block, { setupId: ids.setup }).used), [false, true]);
      // A page that stands twice is an offer only when each of its items is one: the rows are read the other way round once, when the last item changes.
      const twice = Number(old.prepare("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, 9, 'page', ?)").run(ids.block, docker.intro).lastInsertRowid);
      old.prepare("INSERT INTO line_item_use (line_id, block_id, path, at) VALUES (?, ?, ?, ?)").run(ids.line, ids.block, docker.intro, at);
      old.prepare("UPDATE curriculum_item SET offered = 1 WHERE id = ?").run(twice);
      assert.equal(useIn(itemUseOf(old, ids.wmc, ids.line), ids.block, { path: docker.intro }).reason, "left", "one item of two: still part of the standard, still left out");
      old.prepare("UPDATE curriculum_item SET offered = 1 WHERE id = ?").run(ids.intro);
      assert.equal(useIn(itemUseOf(old, ids.wmc, ids.line), ids.block, { path: docker.intro }).reason, "notTaken");
    } finally {
      close();
    }
  });
});

describe("a block holds pages of the standard and offers (block-page-offers)", () => {
  test("a Lernstrecke beside the slides: the block holds nine pages in its order, seven of the standard and two offers, and the school uses the seven", () => {
    const s = school();
    const items = getCurriculum(db, s.id, null, { lineId: s.standard }).blocks.find((block) => block.id === s.blocks.docker).items;
    assert.deepEqual(items.map((item) => item.offered), [false, false, false, false, false, false, false, true, true]);
    assert.deepEqual(items.slice(7).map((item) => [item.name, item.used, item.reason]), [["Docker Lernstrecke", false, "notTaken"], ["Compose Übung", false, "notTaken"]]);
    assert.equal(usedIn(s.id, null, s.blocks.docker).length, 7);
    // An offer is an item like any other: it carries a note, is moved within its block and stays what it is.
    const lernstrecke = items[7];
    updateItem(db, lernstrecke.id, { note: "für Schnelle" });
    moveItem(db, lernstrecke.id, { position: 0 });
    const moved = itemOf(s.id, offers.lernstrecke);
    assert.deepEqual([moved.note, moved.offered, getCurriculum(db, s.id).blocks[0].items[0].id], ["für Schnelle", true, lernstrecke.id]);
    assert.equal(uses(s.id, s.maier, s.blocks.docker, offers.lernstrecke), true, "the line's choice stays when the item moves within its block");
  });

  test("the same page in two blocks is part of the standard in one and an offer in the other; a text and a divider are neither", () => {
    const s = school();
    addItems(db, s.blocks.kubernetes, { items: [page(docker.compose)], offered: true });
    assert.equal(itemOf(s.id, docker.compose, s.blocks.docker).offered, false);
    assert.equal(itemOf(s.id, docker.compose, s.blocks.kubernetes).offered, true);
    assert.equal(refused(() => addItems(db, s.blocks.docker, { items: [{ kind: "text", text: "Recap", offered: true }] })).key, "exam.errors.pageOffers.kind");
    assert.equal(refused(() => addItems(db, s.blocks.docker, { items: [{ kind: "divider", offered: true }] })).key, "exam.errors.pageOffers.kind");
    // Added to a call of offers, a text is a text.
    addItems(db, s.blocks.docker, { items: [{ kind: "text", text: "Recap" }], offered: true });
    const text = getCurriculum(db, s.id).blocks[0].items.at(-1);
    assert.deepEqual([text.kind, text.offered], ["text", undefined]);
    // A page the block holds already stays what it is there.
    addItems(db, s.blocks.docker, { items: [page(docker.intro)], offered: true });
    assert.deepEqual(getCurriculum(db, s.id).blocks[0].items.filter((item) => item.path === docker.intro).map((item) => item.offered), [false, false]);
  });
});

describe("every teacher adds an offer and changes what an item is (block-page-offers)", () => {
  test("a colleague's offer is used by no line; added for a line, that line takes it in the same step, and Undo takes both back", () => {
    const s = school();
    removeItem(db, itemOf(s.id, offers.lernstrecke).id);
    db.prepare("DELETE FROM line_item_use WHERE path = ?").run(offers.lernstrecke);
    addItems(db, s.blocks.docker, { items: [page(offers.lernstrecke)], offered: true });
    assert.deepEqual([s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, offers.lernstrecke)), [false, false]);
    assert.equal(courseScope(db, s.b.course()).paths.has(offers.lernstrecke), false, "no course is told it as not planned yet");
    removeItem(db, itemOf(s.id, offers.lernstrecke).id);
    const added = withCurriculumChange(db, s.id, () => addItems(db, s.blocks.docker, { items: [page(offers.lernstrecke)], offered: true, takeFor: s.maier }, by));
    assert.deepEqual([s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, offers.lernstrecke)), [false, true]);
    added.restore();
    assert.equal(itemOf(s.id, offers.lernstrecke), undefined);
    assert.equal(rows().some((row) => row.path === offers.lernstrecke), false);
  });

  test("into the standard: the line that took it and every other line use it; Undo makes it an offer again that only the taker uses", () => {
    const s = school();
    const item = itemOf(s.id, offers.lernstrecke);
    const change = withCurriculumChange(db, s.id, () => setItemOffered(db, item.id, false));
    assert.deepEqual(change.answer, { changed: true, offered: false, stops: { lines: [], classes: [] } });
    assert.deepEqual([null, s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, offers.lernstrecke)), [true, true, true]);
    assert.deepEqual([item.note, item.id], [itemOf(s.id, offers.lernstrecke).note, itemOf(s.id, offers.lernstrecke).id], "the item stays what it was otherwise");
    change.restore();
    assert.deepEqual([null, s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, offers.lernstrecke)), [false, false, true]);
    assert.deepEqual(setItemOffered(db, item.id, true), { changed: false, offered: true, stops: { lines: [], classes: [] } }, "what it is already changes nothing");
  });

  test("out of the standard: no line uses it, the answer names who used it, and Undo makes it part of the standard again with the line that left it out", () => {
    const s = school();
    const gunter = createLine(db, s.id, { name: "Gunter", copyOf: s.standard }, { username: "gunter" });
    setLineItemUse(db, gunter, s.blocks.docker, [{ path: docker.depth }], false);
    // A class planned for itself that uses the page is named by its class.
    withLineChange(db, { cohort: s.c.cohort, curriculumId: s.id }, (lineId) => setLineItemUse(db, lineId, s.blocks.docker, [{ path: docker.intro }], false), by);
    const item = itemOf(s.id, docker.depth);
    assert.deepEqual(usersOfItem(db, s.blocks.docker, { path: docker.depth }).lines.map((line) => line.name), ["Maier", "Standard"]);
    const change = withCurriculumChange(db, s.id, () => setItemOffered(db, item.id, true));
    assert.deepEqual([change.answer.changed, change.answer.stops.lines.map((line) => line.name), change.answer.stops.classes.map((klass) => klass.name)], [true, ["Maier", "Standard"], ["4chif"]]);
    assert.deepEqual([s.standard, s.maier, gunter].map((lineId) => uses(s.id, lineId, s.blocks.docker, docker.depth)), [false, false, false]);
    assert.equal(rows().some((row) => row.path === docker.depth), false, "what was stored as left out is dropped");
    change.restore();
    assert.deepEqual([s.standard, s.maier, gunter].map((lineId) => uses(s.id, lineId, s.blocks.docker, docker.depth)), [true, true, false]);
    assert.equal(refused(() => setItemOffered(db, getCurriculum(db, s.id).blocks[0].items.find((each) => each.kind === "page").id, "yes")).key, "exam.errors.pageOffers.offered");
  });

  test("a line's stretch that has ended goes on using what it used", () => {
    const s = school();
    // `4BHIF` followed `Standard` until a change to `Maier`: the stretch that ended is a closed copy of `Standard`.
    changeLineFrom(db, s.b.cohort, s.id, s.maier, "2027-01-01", by, { today: "2027-01-02" });
    const closed = effectiveLineId(db, s.b.cohort, s.id, "2026-12-01");
    assert.notEqual(closed, s.standard);
    assert.equal(uses(s.id, closed, s.blocks.docker, docker.depth), true);
    setItemOffered(db, itemOf(s.id, docker.depth).id, true);
    assert.deepEqual([s.standard, closed].map((lineId) => uses(s.id, lineId, s.blocks.docker, docker.depth)), [false, true]);
    setItemOffered(db, itemOf(s.id, offers.lernstrecke).id, false);
    assert.deepEqual([s.standard, closed].map((lineId) => uses(s.id, lineId, s.blocks.docker, offers.lernstrecke)), [true, false]);
    // And nothing writes into it.
    assert.equal(refused(() => setLineItemUse(db, closed, s.blocks.docker, [{ path: docker.intro }], false)).key, "exam.errors.takeover.ended");
  });

  test("the whole write: `offered` is kept for a page the block holds when left out, a new page is part of the standard, and a line's choices stay", () => {
    const s = school();
    const whole = () => {
      const { name, blocks } = getCurriculum(db, s.id);
      return { curriculumId: s.id, name, blocks: blocks.map(({ grade, semester, title, items }) => ({ grade, semester, title, items: items.map((item) => ({ kind: "page", path: item.path, offered: item.offered })) })) };
    };
    const sent = whole();
    assert.deepEqual(sent.blocks[0].items.map((item) => item.offered), [false, false, false, false, false, false, false, true, true], "the whole write returns it");
    const before = told(s.id, s.maier, s.blocks.docker);
    // Written back without a word on `offered`, by a teacher (`frame: false`): everything stays what it is, under new item ids.
    const ids = getCurriculum(db, s.id).blocks[0].items.map((item) => item.id);
    setCurriculum(db, { ...sent, frame: false, blocks: sent.blocks.map((block) => ({ ...block, items: block.items.map(({ offered: _, ...item }) => item) })) });
    assert.notDeepEqual(getCurriculum(db, s.id).blocks[0].items.map((item) => item.id), ids);
    assert.deepEqual(told(s.id, s.maier, s.blocks.docker), before);
    // One more page as an offer, and one without a word: an offer nobody uses, and a page of the standard.
    open.write(`${folder}/(10) Registry (TECH).md`, "# Registry\n");
    open.write(`${folder}/(11) Swarm (TECH).md`, "# Swarm\n");
    const more = whole();
    more.blocks[0].items.push({ kind: "page", path: `${folder}/(10) Registry (TECH).md`, offered: true }, { kind: "page", path: `${folder}/(11) Swarm (TECH).md` });
    return open.rescan().then(() => {
      setCurriculum(db, { ...more, frame: false });
      assert.deepEqual(told(s.id, s.standard, s.blocks.docker).slice(-2), ["Registry offer notTaken", "Swarm standard used"]);
      // A page made an offer by the write is read the other way round once: the line that left it out does not take it.
      const flipped = whole();
      flipped.blocks[0].items.find((item) => item.path === docker.images).offered = true;
      flipped.blocks[0].items.find((item) => item.path === offers.lernstrecke).offered = false;
      setCurriculum(db, flipped);
      assert.deepEqual([s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, docker.images)), [false, false]);
      assert.deepEqual([s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, offers.lernstrecke)), [true, true]);
      // A page sent no more: the choices stay stored and count for nothing, and hold again when it comes back as what it was.
      setLineItemUse(db, s.maier, s.blocks.docker, [{ path: docker.volumes }], false);
      const without = whole();
      without.blocks[0].items = without.blocks[0].items.filter((item) => item.path !== docker.volumes);
      setCurriculum(db, without);
      assert.equal(rows().some((row) => row.path === docker.volumes && row.line_id === s.maier), true);
      assert.equal(useIn(itemUseOf(db, s.id, s.maier), s.blocks.docker, { path: docker.volumes }), null);
      assert.equal(refused(() => setCurriculum(db, { ...whole(), blocks: [{ grade: 4, semester: 1, title: "Docker", items: [{ kind: "text", text: "No", offered: true }] }] })).error.problems[0].key, "exam.errors.pageOffers.kind");
    });
  });
});

describe("a line takes an offer and leaves a page out (block-page-offers)", () => {
  test("Maier takes the Lernstrecke and leaves the slides out: every other line is as it was, and the block covers what it covered", () => {
    const s = school();
    assert.deepEqual(usedIn(s.id, s.maier, s.blocks.docker), ["Docker Intro", "Containers", "Volumes", "Networks", "Compose", "Compose in Depth", "Docker Lernstrecke"]);
    assert.deepEqual(usedIn(s.id, s.standard, s.blocks.docker), Object.values(docker).map(nameOf));
    assert.deepEqual(told(s.id, s.maier, s.blocks.docker).filter((each) => !each.endsWith(" used")), ["Images standard left", "Compose Übung offer notTaken"]);
    assert.deepEqual(coversOf(db, s.maier).get(s.blocks.docker), [s.images], "the block covers the competence however many of its pages the line uses");
    assert.deepEqual(ticksOf(db, s.id, s.maier, competencesOf(db, s.id, s.maier)).pages.get(docker.images), [s.images], "the tick stays");
  });

  test("used again, given back, all or nothing over a list, and Undo for each", () => {
    const s = school();
    const change = (items, use) => withLineChange(db, { lineId: s.maier }, (lineId) => setLineItemUse(db, lineId, s.blocks.docker, items, use, by), by);
    const again = change([{ path: docker.images }], true);
    assert.deepEqual(again.answer, [{ path: docker.images, setupId: null, offered: false, used: true, reason: null }]);
    again.restore();
    assert.equal(uses(s.id, s.maier, s.blocks.docker, docker.images), false);
    const back = change([{ path: offers.lernstrecke }], false);
    assert.equal(back.answer[0].reason, "notTaken");
    back.restore();
    assert.equal(uses(s.id, s.maier, s.blocks.docker, offers.lernstrecke), true);
    const both = change([{ path: offers.homework }, { path: docker.depth }], true);
    assert.deepEqual(both.answer.map((item) => item.used), [true, true], "an offer is taken, and a page that is used stays used");
    assert.equal(change([{ path: docker.depth }], true).restore, null, "nothing changed, nothing to undo");
    // A page the block does not hold: nothing is stored, and the refusal names it.
    const before = JSON.stringify(rows());
    const stranger = refused(() => setLineItemUse(db, s.maier, s.blocks.docker, [{ path: docker.intro }, { path: kube.complex }], false));
    assert.deepEqual([stranger.key, stranger.kind, stranger.error.params.page, stranger.error.items], ["exam.errors.pageOffers.notInBlock", "NotFoundError", "Complex Deployment", [{ path: kube.complex, setupId: null }]]);
    assert.equal(JSON.stringify(rows()), before);
    assert.equal(refused(() => setLineItemUse(db, s.maier, s.blocks.docker, [], true)).key, "exam.errors.pageOffers.items");
    assert.equal(refused(() => setLineItemUse(db, s.maier, s.blocks.docker, [{ path: docker.intro }], "no")).key, "exam.errors.pageOffers.use");
  });

  test("the choice stays when the item is removed and added again, follows it into another block, and follows another page given to the item", () => {
    const s = school();
    removeItem(db, itemOf(s.id, docker.images).id);
    assert.equal(useIn(itemUseOf(db, s.id, s.maier), s.blocks.docker, { path: docker.images }), null);
    addItems(db, s.blocks.docker, { items: [page(docker.images)] });
    assert.deepEqual([s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, docker.images)), [true, false], "Maier leaves it out as before");
    // Into another block: what it is and what the lines chose go with it.
    const moved = withCurriculumChange(db, s.id, () => moveItem(db, itemOf(s.id, offers.lernstrecke).id, { blockId: s.blocks.kubernetes }));
    assert.deepEqual([s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.kubernetes, offers.lernstrecke)), [false, true]);
    assert.equal(rows().some((row) => row.block_id === s.blocks.docker && row.path === offers.lernstrecke), false);
    moved.restore();
    assert.deepEqual([s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, offers.lernstrecke)), [false, true], "Undo of the move brings both back");
    // Another page for the item of `Images`: Maier leaves that one out.
    open.write(`${folder}/(03) Images neu (PRES).md`, "# Images\n");
    return open.rescan().then(() => {
      updateItem(db, itemOf(s.id, docker.images).id, { path: `${folder}/(03) Images neu (PRES).md` });
      assert.deepEqual([s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.docker, `${folder}/(03) Images neu (PRES).md`)), [true, false]);
    });
  });
});

describe("a class takes and leaves pages for itself (block-page-offers)", () => {
  test("one class without the deepening: it is planned for itself from then on, its line and the other class are unchanged, and Undo lets it follow again", () => {
    const s = school();
    const change = withLineChange(db, { cohort: s.b.cohort, curriculumId: s.id }, (lineId) => setLineItemUse(db, lineId, s.blocks.kubernetes, [{ path: kube.complex }], false, by), by);
    assert.deepEqual(change.cut, { id: s.standard, name: "Standard" });
    const own = effectiveLineId(db, s.b.cohort, s.id);
    assert.notEqual(own, s.standard);
    assert.deepEqual([own, s.standard, s.maier].map((lineId) => uses(s.id, lineId, s.blocks.kubernetes, kube.complex)), [false, true, true]);
    assert.equal(courseScope(db, s.b.course()).paths.has(kube.complex), false);
    assert.equal(courseScope(db, s.a.course()).paths.has(kube.complex), true);
    // The way back names what the class takes and leaves out otherwise than the line.
    const back = followLine(db, s.b.cohort, s.id, s.standard, {}, by);
    assert.deepEqual([back.followed, back.loses.pages], [false, [{ blockId: s.blocks.kubernetes, title: "Kubernetes", path: kube.complex, setupId: null, name: "Complex Deployment", offered: false, own: false, line: true }]]);
    change.restore();
    assert.equal(effectiveLineId(db, s.b.cohort, s.id), s.standard);
    assert.equal(rows().some((row) => row.path === kube.complex), false);
  });

  test("a copy of Maier, made for a teacher or for a class, takes the Lernstrecke and leaves the slides out", () => {
    const s = school();
    const copy = createLine(db, s.id, { name: "Huber", copyOf: s.maier }, { username: "huber" });
    assert.deepEqual(told(s.id, copy, s.blocks.docker), told(s.id, s.maier, s.blocks.docker));
    // Cut loose by a change of its own, `4AHIF` holds what `Maier` held, and the change.
    withLineChange(db, { cohort: s.a.cohort, curriculumId: s.id }, (lineId) => setLineItemUse(db, lineId, s.blocks.docker, [{ path: offers.homework }], true, by), by);
    assert.deepEqual(usedIn(s.id, effectiveLineId(db, s.a.cohort, s.id), s.blocks.docker), ["Docker Intro", "Containers", "Volumes", "Networks", "Compose", "Compose in Depth", "Docker Lernstrecke", "Compose Übung"]);
    assert.equal(uses(s.id, s.maier, s.blocks.docker, offers.homework), false);
  });
});

describe("only what the line uses counts for a course (block-page-offers)", () => {
  /** The course's scope in words: the names of the pages it counts in `Docker`, and what it does not use there. */
  const scopeOf = (course) => {
    const scope = courseScope(db, course);
    return { used: [...Object.values(docker), ...Object.values(offers)].filter((file) => scope.paths.has(file)).map(nameOf), unused: scope.unusedItems.map((item) => `${nameOf(item.path)} ${item.reason}`) };
  };

  test("a class on Standard, a class on Maier and a class without a line: each counts what its line uses, and is told the rest with its reason", () => {
    const s = school();
    assert.deepEqual(scopeOf(s.b.course()), { used: Object.values(docker).map(nameOf), unused: ["Docker Lernstrecke notTaken", "Compose Übung notTaken"] });
    assert.deepEqual(scopeOf(s.a.course()), { used: ["Docker Intro", "Containers", "Volumes", "Networks", "Compose", "Compose in Depth", "Docker Lernstrecke"], unused: ["Images left", "Compose Übung notTaken"] });
    assert.deepEqual(scopeOf(s.c.course()), { used: Object.values(docker).map(nameOf), unused: ["Docker Lernstrecke notTaken", "Compose Übung notTaken"] }, "without a line: the standard");
    // The lesson log carries them for its panel.
    const plan = planOf(db, s.a.course(), periods);
    assert.deepEqual(plan.unusedItems.map((item) => [item.blockId, nameOf(item.path), item.offered, item.reason]), [[s.blocks.docker, "Images", false, "left"], [s.blocks.docker, "Compose Übung", true, "notTaken"]]);
    // A page used in one block of the course and not in another is used.
    addItems(db, s.blocks.kubernetes, { items: [page(offers.homework)] });
    const scope = courseScope(db, s.b.course());
    assert.deepEqual([scope.paths.has(offers.homework), scope.unusedItems.some((item) => item.path === offers.homework)], [true, false]);
  });

  test("a homework that is an offer creates no graded work: refused from the panel with the words for an offer not taken, and for a page left out", () => {
    const s = school();
    const course = s.b.course();
    const homework = refused(() => createFromPanel(db, course, periods, { date: mondays[0], period: 1, itemId: itemOf(s.id, offers.homework).id }));
    assert.deepEqual([homework.key, homework.kind, homework.error.params], ["exam.errors.pageOffers.notTaken", "ConflictError", { page: "Compose Übung", title: "Docker" }]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n, 0);
    // The lesson plan's entry of such a page shows through without graded work: the course's scope names its block.
    const other = courseScope(db, course).otherBlock({ path: offers.homework });
    assert.deepEqual([other.id, other.unusedItem, other.reason], [s.blocks.docker, true, "notTaken"]);
    // Left out by the line: the other words.
    setLineItemUse(db, s.standard, s.blocks.docker, [{ path: offers.homework }], true);
    setItemOffered(db, itemOf(s.id, offers.homework).id, false);
    setLineItemUse(db, s.standard, s.blocks.docker, [{ path: offers.homework }], false);
    assert.equal(refused(() => createFromPanel(db, s.b.course(), periods, { date: mondays[0], period: 1, itemId: itemOf(s.id, offers.homework).id })).key, "exam.errors.pageOffers.left");
    // Once the line takes it, it is graded work like any other.
    setLineItemUse(db, s.standard, s.blocks.docker, [{ path: offers.homework }], true);
    const made = createFromPanel(db, s.b.course(), periods, { date: mondays[0], period: 1, itemId: itemOf(s.id, offers.homework).id });
    assert.ok(made.homework.length + made.created.length + made.waiting.length > 0, `graded work is created or waits in its lesson: ${JSON.stringify(made)}`);
  });

  test("a test slide left out asks for no test in the classes of that line, and done earlier as a whole counts what the line uses", () => {
    const s = school();
    setTestRequired(db, s.id, { path: docker.images, required: true });
    assert.equal(courseScope(db, s.a.course()).holds({ path: docker.images }), false, "Maier's classes are not shown the slide");
    assert.equal(courseScope(db, s.b.course()).holds({ path: docker.images }), true);
    // The block as a whole done earlier: the pages the line uses.
    setDoneEarlier(db, s.a.course(), { blockId: s.blocks.docker, done: true }, { username: "amaier" });
    const marked = db.prepare("SELECT path FROM course_done_earlier ORDER BY path").all().map((row) => nameOf(row.path));
    assert.deepEqual(marked.toSorted(), ["Docker Intro", "Containers", "Volumes", "Networks", "Compose", "Compose in Depth", "Docker Lernstrecke"].toSorted());
    // Covered earlier: a test slide on a page the line does not use does not stand in the way.
    setTick(db, s.maier, { path: docker.intro, competenceId: s.images, ticked: true });
    assert.deepEqual([...coveredEarlier(db, s.a.course())], [s.images]);
  });

  test("a curriculum read for a line: the presentations still to assess are those the line uses", () => {
    const s = school();
    const hints = (lineId) => getCurriculum(db, s.id, null, { lineId }).blocks.flatMap((block) => block.items).filter((item) => (item.testHint ?? []).length > 0).map((item) => item.name);
    assert.deepEqual(hints(s.standard), ["Images"]);
    assert.deepEqual(hints(s.maier), [], "Maier leaves the slide out");
  });
});

describe("the board and the comparison count the pages the line uses (class-curriculum, line-takeover)", () => {
  const clock = () => "2037-03-10T10:00:00.000Z";
  const brick = (s, klass) => boardOf(db, { classId: klass.id, date: "2037-03-10" }, admin, { clock }).subjects.find((subject) => subject.curriculumId === s.id).blocks.find((block) => block.id === s.blocks.docker).held;
  const hold = (klass, files) => setDoneEarlier(db, klass.course(), { items: files.map((file) => ({ path: file })), done: true }, { username: "amaier" });

  test("an offer nobody took and a page left out: the brick says held as before; a page the line does not use counts on neither side", () => {
    const s = school();
    hold(s.b, Object.values(docker));
    assert.deepEqual(brick(s, s.b), { done: 7, total: 7, state: "all" }, "the two offers do not make it 7/9");
    hold(s.b, [offers.lernstrecke]);
    assert.deepEqual(brick(s, s.b), { done: 7, total: 7, state: "all" }, "also when a lesson holds the offer");
    // `4AHIF` on `Maier`: six pages of the standard and the Lernstrecke.
    hold(s.a, Object.values(docker).filter((file) => file !== docker.images));
    assert.deepEqual(brick(s, s.a), { done: 6, total: 7, state: "open" });
    hold(s.a, [offers.lernstrecke]);
    assert.deepEqual(brick(s, s.a), { done: 7, total: 7, state: "all" });
    // A block of which the line uses no page has no filling.
    setLineItemUse(db, s.standard, s.blocks.kubernetes, Object.values(kube).map((file) => ({ path: file })), false);
    const kubernetes = boardOf(db, { classId: s.b.id, date: "2037-03-10" }, admin, { clock }).subjects.find((subject) => subject.curriculumId === s.id).blocks.find((block) => block.id === s.blocks.kubernetes).held;
    assert.deepEqual(kubernetes, { done: 0, total: 0, state: "empty" });
  });

  test("a page the line takes: the comparison tells the block as open by the pages the compared line uses", () => {
    const s = school();
    hold(s.b, Object.values(docker));
    const names = (list) => list.map((each) => `${each.title} ${each.held.done}/${each.held.total}`);
    const today = "2037-03-10";
    const withMaier = compareLine(db, s.b.cohort, s.id, { lineId: s.maier, date: today, today });
    assert.deepEqual(names(withMaier.blocks.open), ["Docker 6/7"], "six of the standard it uses and the Lernstrecke it takes");
    setLineItemUse(db, s.maier, s.blocks.docker, [{ path: offers.lernstrecke }], false);
    assert.deepEqual(names(compareLine(db, s.b.cohort, s.id, { lineId: s.maier, date: today, today }).blocks.open), [], "given back, everything it uses is held");
    // A block the line does not teach is told by anything the class held of it.
    setLineBlockUse(db, s.maier, s.blocks.docker, false, { programmeId: s.programme });
    assert.deepEqual(names(compareLine(db, s.b.cohort, s.id, { lineId: s.maier, date: today, today }).blocks.dropped), ["Docker 7/9"]);
  });
});
