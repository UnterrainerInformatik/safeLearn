/**
 * What the planning routes add to the functions behind them
 * (planning-page-insights): who uses a lesson plan, what the curricula's list
 * says beyond the MCP tool's, another page for a curriculum's item with its
 * Undo.
 *
 * No browser, no login, no server: the routes run in this process over a
 * database and a corpus of the check's own (`plan-routes.js`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

import { createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence } from "../exam/competences.js";
import { addBlock, addItems, createCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { createForecast } from "../exam/forecast.js";
import { parsePeriods } from "../exam/client/periods.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { scanFiles } from "../obsidian.js";
import { enterTeacher } from "./exam-fixtures.js";
import { people, planRoutes } from "./plan-routes.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45");
const pages = {
  queries: "WMC/(01) Queries (PRES).md",
  panache: "WMC/(02) Panache (PRES).md",
  exercise: "WMC/(03) Exercise (HW).md",
  exercise2: "WMC/(04) Exercise 2 (HW).md",
};
let corpus;
let dir;
let db;
let call;

beforeEach(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-plan-routes-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-plan-routes-"));
  for (const file of Object.values(pages)) {
    fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
    fs.writeFileSync(path.join(corpus, file), "# Page\n");
  }
  await scanFiles("md/", corpus);
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
  ({ call } = planRoutes(db, periods));
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(corpus, { recursive: true, force: true });
});

/** The tool `name` as the teacher calls it over MCP. */
const tool = (name, args = {}) =>
  examTools(db, { periods })
    .find((each) => each.name === name)
    .handler(args, { req: (views) => mcpRequestFor(people.teacher, views), claims: people.teacher });

/** The current year with `4ahif` and `4bhif`, WMC in both; the teacher is entered in the first only. */
function school() {
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const courses = ["4ahif", "4bhif"].map((name) => createCourse(db, createClass(db, year.id, { name }).id, { subject: "WMC" }));
  const classOf = (course) => db.prepare("SELECT class_id FROM course WHERE id = ?").get(course.id).class_id;
  enterTeacher(db, classOf(courses[0]));
  return { year, courses };
}

describe("who uses a lesson plan", () => {
  test("the courses of classes the teacher sees by name, the others by their number, an admin all of them; the MCP tool answers what it did", async () => {
    const { year, courses } = school();
    const curriculum = createCurriculum(db, { name: "WMC 4" });
    const forecast = createForecast(db, curriculum.id, { grade: 4, name: "WMC 4" });
    assert.deepEqual((await call("get", `/forecasts/${forecast.id}`)).json.users, { courses: [], count: 0 });
    for (const course of courses) updateCourse(db, course.id, { curriculumId: curriculum.id, forecastId: forecast.id });

    const { users } = (await call("get", `/forecasts/${forecast.id}`)).json;
    assert.equal(users.count, 2);
    assert.deepEqual(users.courses.map(({ id, className, subject, yearName, current }) => ({ id, className, subject, yearName, current })), [{ id: courses[0].id, className: "4ahif", subject: "WMC", yearName: year.name, current: true }]);
    assert.equal((await call("get", `/forecasts/${forecast.id}`, undefined, { who: people.admin })).json.users.courses.length, 2);
    assert.equal((await call("get", `/forecasts/${forecast.id}`, undefined, { who: people.student })).status, 403);

    const told = JSON.stringify(await tool("get_lesson_plan", { lessonPlanId: forecast.id }));
    assert.ok(!told.includes('"users"'), told.slice(0, 300));
  });
});

describe("another page for a curriculum's item, and the list's numbers", () => {
  test("this item only, at its place with its note and its settings; lesson plans keep the old page; Undo brings it all back; a path that names no page is refused", async () => {
    school();
    const curriculum = createCurriculum(db, { name: "WMC 4" });
    const block = addBlock(db, curriculum.id, { grade: 4, semester: 1, title: "JPA" }).blocks[0].id;
    addItems(db, block, { items: [{ kind: "page", path: pages.exercise, note: "In pairs", setup: { template: "org/exercise" } }, { kind: "page", path: pages.queries }] });
    const items = async () => (await call("get", `/curricula/${curriculum.id}`)).json.blocks[0].items;
    const [item] = await items();
    const forecast = createForecast(db, curriculum.id, { grade: 4, name: "WMC 4" });
    const lesson = (await call("post", `/forecasts/${forecast.id}/lessons`, { semester: 1 })).json.lessonId;
    await call("post", `/forecast-lessons/${lesson}/entries`, { itemId: item.id });
    const planned = () => db.prepare("SELECT path FROM forecast_entry").all().map((row) => row.path);
    const setups = () => db.prepare("SELECT path, template FROM planned_setup ORDER BY path").all().map((row) => ({ ...row }));
    // The page is gone.
    fs.rmSync(path.join(corpus, pages.exercise));
    await scanFiles("md/", corpus);
    assert.equal((await items())[0].dead, true);
    assert.deepEqual((await call("get", "/curricula")).json.curricula.map(({ lessonPlans, gone }) => ({ lessonPlans, gone })), [{ lessonPlans: 1, gone: 1 }]);
    const told = JSON.stringify(await tool("list_curricula"));
    assert.ok(!told.includes('"gone"') && !told.includes('"lessonPlans"'), told);

    const refused = await call("patch", `/curriculum-items/${item.id}`, { path: "WMC/none.md" });
    assert.equal(refused.error?.key, "exam.errors.curriculum.path");
    const answer = await call("patch", `/curriculum-items/${item.id}`, { path: pages.exercise2 });
    const [now, other] = answer.json.blocks[0].items;
    assert.deepEqual([now.id, now.path, now.note, now.dead, now.setup.template, other.path], [item.id, pages.exercise2, "In pairs", false, "org/exercise", pages.queries]);
    assert.deepEqual(planned(), [pages.exercise], "the lesson plan keeps what it names");
    assert.deepEqual(setups(), [{ path: pages.exercise, template: "org/exercise" }, { path: pages.exercise2, template: "org/exercise" }], "the lesson plan's page keeps its settings");
    assert.equal((await call("get", "/curricula")).json.curricula[0].gone, 0);

    assert.ok(answer.undo);
    assert.equal((await call("post", `/undo/${answer.undo}`)).status, 200);
    assert.deepEqual((await items()).map((each) => [each.path, each.note ?? null]), [[pages.exercise, "In pairs"], [pages.queries, null]]);
    assert.deepEqual(setups(), [{ path: pages.exercise, template: "org/exercise" }]);

    // Another type of page: no settings come along, and none stay behind once nothing names the old page.
    db.prepare("DELETE FROM forecast_entry").run();
    const changed = (await call("patch", `/curriculum-items/${item.id}`, { path: pages.panache })).json.blocks[0].items[0];
    assert.equal(changed.setup, undefined);
    assert.deepEqual(setups(), []);
    // A text has no page.
    const text = addItems(db, block, { items: [{ kind: "text", text: "Exercise in pairs" }] }).blocks[0].items.at(-1);
    assert.equal((await call("patch", `/curriculum-items/${text.id}`, { path: pages.panache })).error?.key, "exam.errors.curriculum.itemKind");
  });
});

describe("a curriculum over its grades (subject-curriculum)", () => {
  /** `WMC` with `JPA` in grade 4 and `LLMs` in grade 5, a legal competence and a competence in each grade, used by 4ahif. */
  function subject() {
    const { courses } = school();
    const curriculum = createCurriculum(db, { name: "WMC" });
    const jpa = addBlock(db, curriculum.id, { grade: 4, semester: 1, title: "JPA" }).blocks[0];
    addItems(db, jpa.id, { items: [{ kind: "page", path: pages.queries }] });
    const llms = addBlock(db, curriculum.id, { grade: 5, semester: 1, title: "LLMs" }).blocks[1];
    addItems(db, llms.id, { items: [{ kind: "page", path: pages.panache }] });
    const legal = [4, 5].map((grade) => addLegalCompetence(db, curriculum.id, { grade, name: `Legal ${grade}` }));
    const competences = legal.map((legalId, index) => addCompetence(db, curriculum.id, { name: `Competence ${index + 4}`, legalId }));
    updateCourse(db, courses[0].id, { curriculumId: curriculum.id });
    return { id: curriculum.id, jpa, llms, legal, competences, course: courses[0] };
  }

  test("the first page's data, one grade's, and a write answered as the asking page shows the curriculum", async () => {
    const made = subject();
    const first = (await call("get", `/curricula/${made.id}/subject`)).json;
    assert.deepEqual([first.name, first.grades, first.blocks.map((block) => [block.grade, block.title, block.items]), first.told.map((each) => each.grade)], ["WMC", [4, 5], [[4, "JPA", 1], [5, "LLMs", 1]], [4, 5]]);
    assert.deepEqual(first.courses.map((course) => [course.className, course.grade]), [["4ahif", 4]]);
    const four = (await call("get", `/curricula/${made.id}?grade=4`)).json;
    assert.deepEqual([four.grade, four.blocks.map((block) => block.title), four.competences.map((each) => each.label)], [4, ["JPA"], ["4.1.1"]]);
    assert.equal((await call("get", `/curricula/${made.id}`)).json.blocks.length, 2, "the whole curriculum without a grade");
    // A block added on the page of grade 4 answers grade 4; on the first page, the subject.
    const onGrade = (await call("post", `/curricula/${made.id}/blocks`, { grade: 4, semester: 2, title: "Docker" }, { view: "grade 4" })).json;
    assert.deepEqual([onGrade.grade, onGrade.blocks.map((block) => block.title)], [4, ["JPA", "Docker"]]);
    const onSubject = (await call("put", `/curriculum-blocks/${made.llms.id}/move`, { grade: 4, semester: 2, position: 0 }, { view: "subject" })).json;
    assert.deepEqual([onSubject.blocks.map((block) => [block.grade, block.semester, block.title]), onSubject.told.length, onSubject.blocks.some((block) => Array.isArray(block.items))], [[[4, 1, "JPA"], [4, 2, "LLMs"], [4, 2, "Docker"]], 2, false]);
    // An assignment on the first page: the competence of grade 5 taught in grade 4.
    const assigned = (await call("patch", `/competences/${made.competences[1]}`, { grade: 4 }, { view: "subject" })).json;
    assert.deepEqual(assigned.told.find((each) => each.grade === 5).legal[0].forward, [{ id: made.competences[1], grade: 4 }]);
    assert.equal((await call("post", `/curricula/${made.id}/blocks`, { semester: 1, title: "No grade" })).error?.key, "exam.errors.curriculum.grade");
    for (const path of [`/curricula/${made.id}/subject`, `/curricula/${made.id}?grade=4`]) assert.equal((await call("get", path, undefined, { who: people.student })).status, 403, path);
  });

  test("a lesson plan is created for a grade; a block is taken in for a course and given back with Undo, for who sees the class", async () => {
    const made = subject();
    assert.equal((await call("post", `/curricula/${made.id}/forecasts`, { name: "WMC 4" })).error?.key, "exam.errors.forecast.grade");
    const plan = (await call("post", `/curricula/${made.id}/forecasts`, { name: "WMC 4", grade: 4 })).json;
    assert.equal(plan.grade, 4);
    assert.equal((await call("put", `/forecasts/${plan.id}`, { grade: 5 })).json.grade, 5);
    const taken = await call("put", `/courses/${made.course.id}/plan/blocks`, { takeIn: [made.llms.id] });
    assert.deepEqual(taken.json.takenIn.map((each) => [each.blockId, each.grade, each.title, each.by]), [[made.llms.id, 5, "LLMs", people.teacher.preferred_username]]);
    assert.ok(taken.undo);
    assert.equal((await call("put", `/courses/${made.course.id}/plan/blocks`, { takeIn: [made.jpa.id] })).error?.key, "exam.errors.courseBlocks.ownGrade");
    const back = await call("put", `/courses/${made.course.id}/plan/blocks`, { giveBack: [made.llms.id] });
    assert.deepEqual(back.json.takenIn, []);
    assert.equal((await call("post", `/undo/${back.undo}`)).status, 200);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_block WHERE course_id = ?").get(made.course.id).n, 1);
    assert.equal((await call("put", `/courses/${made.course.id}/plan/blocks`, { takeIn: [made.llms.id] }, { who: people.otherTeacher })).error?.constructor.name, "NotFoundError", "a class the teacher is not entered in");
  });
});
