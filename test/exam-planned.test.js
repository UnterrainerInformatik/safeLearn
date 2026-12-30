/**
 * The planned graded work of a curriculum (`planned-assessments`,
 * assessments-from-planning design D1, D2, D5, D6), unit by unit: types by the
 * page's kind, settings by page and online tests by title, usable questions,
 * proposed units, what is open before a course is involved, Undo, a moved
 * page, and the migration of a database from before.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

import { addBlock, addItems, getCurriculum, moveItem, removeItem, setCurriculum, setPlanned, updateItem } from "../exam/curriculum.js";
import { migrate, readMigrations } from "../exam/db.js";
import { addForecastEntry, copyForecast, getForecast, plannedAssessments, removeForecastEntry, setForecast, updateForecastEntry } from "../exam/forecast.js";
import { createCategory, retireQuestion } from "../exam/pool-edit.js";
import { plannedKindOf, proposedUnits, usableQuestions } from "../exam/planned-setup.js";
import { correctHandout } from "../exam/references.js";
import { withCurriculumChange, withForecastChange } from "../exam/undo.js";
import { minutesFor } from "../exam/client/question-time.js";
import { addQuestions, openPlanned, pages, plannedSchool, pool } from "./planned-fixtures.js";

let open;
let db;
beforeEach(async () => {
  open = await openPlanned();
  db = open.db;
});
afterEach(() => open.close());

const keyOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};
const openKeys = (item) => item.readiness.open.map((point) => point.key);
const setups = () => db.prepare("SELECT kind, path, title FROM planned_setup ORDER BY id").all().map((row) => row.path ?? row.title);

describe("the type of planned graded work follows the page's kind", () => {
  test("HW, STST, MTST and PROJ are graded, every other kind is a page", () => {
    assert.deepEqual([pages.homework, pages.shorttest, pages.test, pages.project, pages.handout, pages.acid, null].map(plannedKindOf), ["homework", "shorttest", "test", "project", null, null, null]);
  });

  test("a block with a homework, a short test, a handout and an online test: three are graded", () => {
    const { items } = plannedSchool(db, { items: [{ kind: "page", path: pages.homework }, { kind: "page", path: pages.shorttest }, { kind: "page", path: pages.handout }, { kind: "onlinetest", title: "CDI" }] });
    assert.deepEqual(items().map((item) => [item.kind, item.graded ?? null]), [["page", "homework"], ["page", "shorttest"], ["page", null], ["onlinetest", "onlinetest"]]);
  });

  test("a lesson plan plans the first entry of a page or an online test, a later one is an entry", () => {
    const { lp } = plannedSchool(db, { items: [{ kind: "page", path: pages.homework }, { kind: "onlinetest", title: "CDI" }], lessons: [[0], [1], [0, 1]] });
    const forecast = getForecast(db, lp, { planned: true });
    const entries = forecast.semesters[0].lessons.map((lesson) => lesson.entries.map((entry) => entry.graded ?? null));
    assert.deepEqual(entries, [["homework"], ["onlinetest"], [null, null]]);
    assert.deepEqual([...plannedAssessments(forecast).values()], ["homework", "onlinetest"]);
  });
});

describe("settings belong to the curriculum", () => {
  test("a template, a duration and a length are kept by page and read wherever it stands; an empty template is none", () => {
    const { curriculum, items, lp } = plannedSchool(db, { items: [{ kind: "page", path: pages.shorttest }, { kind: "page", path: pages.project }], lessons: [[0], [1]] });
    setPlanned(db, curriculum.id, { path: pages.shorttest, template: " org/quickie ", durationMinutes: 25 });
    setPlanned(db, curriculum.id, { path: pages.project, lengthDays: 14 });
    assert.deepEqual(items().map((item) => item.setup), [{ template: "org/quickie", durationMinutes: 25, lengthDays: null }, { template: null, durationMinutes: null, lengthDays: 14 }]);
    assert.equal(getForecast(db, lp, { planned: true }).semesters[0].lessons[0].entries[0].setup.durationMinutes, 25);
    // Only what is sent changes.
    setPlanned(db, curriculum.id, { path: pages.shorttest, template: "" });
    assert.deepEqual(items()[0].setup, { template: null, durationMinutes: 25, lengthDays: null });
  });

  test("what a type does not have, and an item the curriculum does not hold, are refused", () => {
    const { curriculum } = plannedSchool(db, { items: [{ kind: "page", path: pages.homework }, { kind: "page", path: pages.shorttest }, { kind: "page", path: pages.handout }] });
    const set = (input) => keyOf(() => setPlanned(db, curriculum.id, input));
    assert.equal(set({ path: pages.homework, durationMinutes: 20 }), "exam.errors.planned.noDuration");
    assert.equal(set({ path: pages.shorttest, lengthDays: 3 }), "exam.errors.planned.noLength");
    assert.equal(set({ path: pages.shorttest, durationMinutes: 601 }), "exam.errors.tests.durationMinutes");
    assert.equal(set({ path: pages.homework, categoryIds: [] }), "exam.errors.planned.unitsOnlyOnline");
    assert.equal(set({ path: pages.homework, title: "x" }), "exam.errors.planned.titleOnlyOnline");
    assert.equal(set({ path: pages.handout, template: "a/b" }), "exam.errors.planned.noItem");
    assert.equal(set({ path: pages.project, template: "a/b" }), "exam.errors.planned.noItem");
    assert.equal(set({ setupId: 99, template: null }), "exam.errors.planned.noItem");
    assert.deepEqual(setups(), []);
  });

  test("an online test has a title once per curriculum, whatever its capitals; renaming it changes every place", () => {
    const { curriculum, block, items, lp } = plannedSchool(db, { items: [{ kind: "onlinetest", title: "ACID" }, { kind: "onlinetest", title: "CDI" }], lessons: [[0]] });
    assert.equal(keyOf(() => addItems(db, block.id, { items: [{ kind: "onlinetest", title: "acid" }] })), "exam.errors.planned.titleTaken");
    assert.equal(keyOf(() => updateItem(db, items()[0].id, { title: "cdi" })), "exam.errors.planned.titleTaken");
    assert.equal(keyOf(() => addItems(db, block.id, { items: [{ kind: "onlinetest", title: "  " }] })), "exam.errors.planned.title");
    setPlanned(db, curriculum.id, { setupId: items()[0].setupId, title: "ACID and BASE" });
    assert.equal(items()[0].title, "ACID and BASE");
    const entry = getForecast(db, lp).semesters[0].lessons[0].entries[0];
    assert.deepEqual([entry.kind, entry.title, entry.itemId], ["onlinetest", "ACID and BASE", items()[0].id]);
    assert.equal(keyOf(() => updateForecastEntry(db, entry.id, { text: "x" })), "exam.errors.planned.renameInSettings");
  });

  test("settings go with their last item or entry, a move keeps them, and Undo brings them back", () => {
    const { acid } = pool(db);
    const { curriculum, items, lp } = plannedSchool(db, { items: [{ kind: "page", path: pages.shorttest }, { kind: "onlinetest", title: "ACID", categoryIds: [acid] }], lessons: [[1]] });
    setPlanned(db, curriculum.id, { path: pages.shorttest, durationMinutes: 25 });
    const other = addBlock(db, curriculum.id, { grade: 5, semester: 2, title: "Later" }).blocks.find((block) => block.title === "Later");
    moveItem(db, items()[0].id, { blockId: other.id, position: 0 });
    assert.equal(getCurriculum(db, curriculum.id).blocks.find((block) => block.id === other.id).items[0].setup.durationMinutes, 25);
    const removal = withCurriculumChange(db, curriculum.id, () => removeItem(db, getCurriculum(db, curriculum.id).blocks.find((block) => block.id === other.id).items[0].id));
    assert.deepEqual(setups(), ["ACID"]);
    removal.restore();
    assert.equal(getCurriculum(db, curriculum.id).blocks.find((block) => block.id === other.id).items[0].setup.durationMinutes, 25);
    // The online test still stands in the lesson plan when its item goes.
    removeItem(db, items()[0].id);
    assert.deepEqual(setups().sort(), ["ACID", pages.shorttest].sort());
    const gone = withForecastChange(db, lp, () => removeForecastEntry(db, getForecast(db, lp).semesters[0].lessons[0].entries[0].id));
    assert.deepEqual(setups(), [pages.shorttest]);
    gone.restore();
    const entry = getForecast(db, lp, { planned: true }).semesters[0].lessons[0].entries[0];
    assert.deepEqual([entry.title, entry.setup.units.map((unit) => unit.categoryId)], ["ACID", [acid]]);
  });

  test("a curriculum written as a whole keeps the settings it does not send, and a copy of a lesson plan its online tests", () => {
    const { acid } = pool(db);
    const { curriculum, items, lp } = plannedSchool(db, { items: [{ kind: "page", path: pages.shorttest }, { kind: "onlinetest", title: "ACID", categoryIds: [acid] }], lessons: [[0, 1]] });
    setPlanned(db, curriculum.id, { path: pages.shorttest, template: "org/quickie" });
    const setupId = items()[1].setupId;
    setCurriculum(db, { curriculumId: curriculum.id, name: "WMC 5", blocks: [{ title: "New", grade: 5, semester: 1, items: [{ kind: "onlinetest", title: "ACID" }, { kind: "page", path: pages.shorttest, setup: { durationMinutes: 15 } }] }] });
    assert.deepEqual([items()[0].setupId, items()[0].setup.units.length, items()[1].setup], [setupId, 1, { template: "org/quickie", durationMinutes: 15, lengthDays: null }]);
    assert.equal(keyOf(() => setCurriculum(db, { curriculumId: curriculum.id, name: "WMC 5", blocks: [{ title: "New", grade: 5, semester: 1, items: [{ kind: "onlinetest", title: "A" }, { kind: "onlinetest", title: "a" }] }] })), "exam.errors.planned.titleTaken");
    assert.equal(items()[0].title, "ACID", "a refused one stores nothing");
    const copy = copyForecast(db, lp, { name: "Copy" });
    assert.deepEqual(getForecast(db, copy.id).semesters[0].lessons[0].entries.map((entry) => entry.setupId ?? null), [null, setupId]);
    // An entry names its online test by the item or, without one, by its settings.
    const lesson = getForecast(db, lp).semesters[0].lessons[0];
    assert.equal(addForecastEntry(db, lesson.id, { itemId: items()[0].id }).setupId, setupId);
    assert.equal(addForecastEntry(db, lesson.id, { setupId }).kind, "onlinetest");
    assert.equal(setForecast(db, { forecastId: lp }, { firstSemester: [{ entries: [{ setupId }] }], secondSemester: [] }).semesters[0].lessons[0].entries[0].title, "ACID");
  });

  test("settings follow a page that was moved", async () => {
    const { curriculum, items } = plannedSchool(db, { items: [{ kind: "page", path: pages.shorttest }] });
    setPlanned(db, curriculum.id, { path: pages.shorttest, durationMinutes: 25 });
    const to = pages.shorttest.replace("(01) Architecture", "(02) Services");
    open.remove(pages.shorttest);
    open.write(to, "# Page\n\nWork.\n");
    await open.rescan();
    correctHandout(db, { all: true }, { kind: "curriculum", id: curriculum.id, from: pages.shorttest, to });
    assert.deepEqual([items()[0].path, items()[0].setup.durationMinutes, setups()], [to, 25, [to]]);
  });
});

describe("the questions of an online test", () => {
  test("those of its units and below, neither retired nor free text, each once, in the pool's order", () => {
    const { topic, acid, cqrs, questions } = pool(db, 3);
    const below = createCategory(db, { parentId: acid, nameDe: "Details", nameEn: "Details" }).id;
    const [detail] = addQuestions(db, below, 1);
    const [other] = addQuestions(db, cqrs, 1);
    addQuestions(db, acid, 1, { type: "freetext", answers: [], solutionDe: "<p>L</p>", solutionEn: "<p>S</p>" });
    retireQuestion(db, questions[1]);
    assert.deepEqual(usableQuestions(db, [acid]), [questions[0], questions[2], detail]);
    assert.deepEqual(usableQuestions(db, [cqrs, topic, below]), [questions[0], questions[2], detail, other]);
    assert.deepEqual(usableQuestions(db, []), []);
  });

  test("the slides propose the categories of their year, topic folder and unit number, and nothing is stored", () => {
    const { acid, cqrs } = pool(db);
    const { curriculum, items } = plannedSchool(db, { items: [{ kind: "page", path: pages.acid }, { kind: "page", path: pages.cqrs }, { kind: "page", path: pages.handout }, { kind: "onlinetest", title: "ACID" }] });
    const proposed = proposedUnits(db, curriculum.id);
    assert.deepEqual(proposed.map((unit) => [unit.categoryId, unit.questions, unit.path.en.join(" / ")]), [
      [acid, 6, "WMC 5 / Architecture / (01) ACID, BASE and Event Sourcing"],
      [cqrs, 0, "WMC 5 / Architecture / (02) CQRS"],
    ]);
    assert.deepEqual(items()[3].setup.units, []);
  });

  test("1.5 minutes each, rounded up to whole minutes", () => {
    assert.deepEqual([1, 6, 7, 8, 20].map(minutesFor), [2, 9, 11, 12, 30]);
  });
});

describe("what is open before a course is involved", () => {
  test("a page that is missing or holds only headings, directives and comments", async () => {
    const { items } = plannedSchool(db, { items: [{ kind: "page", path: pages.shorttest }, { kind: "page", path: pages.homework }] });
    assert.deepEqual(items().map(openKeys), [[], []]);
    open.write(pages.shorttest, "---\ntitle: x\n---\n# Quickie\n\n%% to do %%\n<!-- and more -->\n");
    open.remove(pages.homework);
    await open.rescan();
    assert.deepEqual(items().map(openKeys), [["file-empty"], ["file-missing"]]);
    // Read again as soon as the file changes, not only after a restart.
    open.write(pages.shorttest, "# Quickie\n\nExplain CDI in two sentences.\n");
    assert.deepEqual(openKeys(items()[0]), []);
  });

  test("a test's duration until it is set; a short test has one already", () => {
    const { curriculum, items } = plannedSchool(db, { items: [{ kind: "page", path: pages.test }, { kind: "page", path: pages.shorttest }] });
    assert.deepEqual(items().map(openKeys), [["duration"], []]);
    assert.deepEqual(setPlanned(db, curriculum.id, { path: pages.test, durationMinutes: 100 }).readiness, { ready: true, open: [] });
  });

  test("an online test: no unit, no question, too many of them for its duration", () => {
    const { acid, cqrs } = pool(db, 8);
    const { curriculum, items } = plannedSchool(db, { items: [{ kind: "onlinetest", title: "ACID and BASE" }] });
    const { setupId } = items()[0];
    assert.deepEqual(openKeys(items()[0]), ["units-missing"]);
    assert.deepEqual(setPlanned(db, curriculum.id, { setupId, categoryIds: [cqrs] }).readiness.open.map((point) => point.key), ["questions-missing"]);
    const many = setPlanned(db, curriculum.id, { setupId, categoryIds: [acid] });
    assert.deepEqual(many.readiness.open, [{ key: "questions-many", params: { count: 8, minutes: 10, fitting: 12 } }]);
    assert.equal(setPlanned(db, curriculum.id, { setupId, durationMinutes: 12 }).readiness.ready, true);
    assert.equal(keyOf(() => setPlanned(db, curriculum.id, { setupId, categoryIds: [999] })), "exam.errors.planned.noUnit");
  });
});

describe("migration 056", () => {
  test("adds the settings and leaves every curriculum, lesson plan and lesson log as it was", () => {
    const dbPath = path.join(path.dirname(open.dbPath), "old.sqlite");
    const old = new DatabaseSync(dbPath);
    try {
      migrate(old, dbPath, readMigrations().slice(0, 55));
      old.prepare("INSERT INTO curriculum (name) VALUES ('WMC 5')").run();
      old.prepare("INSERT INTO curriculum_block (curriculum_id, semester, position, title) VALUES (1, 1, 0, 'A')").run();
      old.prepare("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (1, 0, 'page', ?)").run(pages.shorttest);
      old.prepare("INSERT INTO curriculum_item (block_id, position, kind, text) VALUES (1, 1, 'text', 'Revision')").run();
      assert.deepEqual(migrate(old, dbPath, readMigrations()), { from: 55, to: readMigrations().length });
      assert.deepEqual(getCurriculum(old, 1).blocks[0].items.map((item) => [item.kind, item.graded ?? null]), [["page", "shorttest"], ["text", null]]);
      assert.equal(old.prepare("SELECT COUNT(*) AS n FROM planned_setup").get().n, 0);
      assert.throws(() => old.prepare("INSERT INTO planned_setup (curriculum_id, kind, path, title) VALUES (1, 'page', 'a', 'b')").run(), /CHECK constraint failed/);
    } finally {
      old.close();
    }
  });
});

describe("a planned item gets another file (D6)", () => {
  test("in the whole curriculum, its settings with it; what another type does not have goes", () => {
    const { curriculum: { id }, lp, items } = plannedSchool(db, { items: [{ kind: "page", path: pages.shorttest }], lessons: [[0]] });
    setPlanned(db, id, { path: pages.shorttest, durationMinutes: 25, template: "HTL/quickie" });
    const answer = setPlanned(db, id, { path: pages.shorttest, newPath: pages.homework });
    assert.equal(answer.graded, "homework");
    assert.deepEqual([answer.setup.template, answer.setup.durationMinutes], ["HTL/quickie", null]);
    assert.deepEqual(items().map((item) => item.path), [pages.homework]);
    assert.deepEqual(getForecast(db, lp, { planned: true }).semesters[0].lessons[0].entries.map((entry) => [entry.path, entry.graded]), [[pages.homework, "homework"]]);
    assert.deepEqual(setups(), [pages.homework]);
  });

  test("not a page that is no graded work, and not one the curriculum holds", () => {
    const { curriculum: { id } } = plannedSchool(db, { items: [{ kind: "page", path: pages.shorttest }, { kind: "page", path: pages.homework }] });
    assert.equal(keyOf(() => setPlanned(db, id, { path: pages.shorttest, newPath: pages.handout })), "exam.errors.planned.page");
    assert.equal(keyOf(() => setPlanned(db, id, { path: pages.shorttest, newPath: pages.homework })), "exam.errors.planned.pageTaken");
  });
});
