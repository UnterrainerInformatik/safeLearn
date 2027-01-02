/**
 * What the change marks keep and answer (`planning-change-marks`,
 * planning-page-insights D2, D3): who last wrote which entry of a curriculum,
 * a lesson plan and a lesson log, through every route and tool that writes
 * one; and what a teacher's page marks since their last visit.
 *
 * No browser, no login, no server: the routes run in this process over a
 * database and a corpus of the check's own (`plan-routes.js`), and the clock
 * is set by each check.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import { closeYear, createClass, createCourse, createYear, deleteCourse, NotFoundError, setCurrentYear, updateCourse } from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { parsePeriods } from "../exam/client/periods.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { recorded, VISIT_MS } from "../exam/planning-marks.js";
import { correctHandout } from "../exam/references.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { scanFiles } from "../obsidian.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";
import { people, planRoutes } from "./plan-routes.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45");
const pages = {
  queries: "WMC/(01) Queries (PRES).md",
  panache: "WMC/(02) Panache (PRES).md",
  exercise: "WMC/(03) Exercise (EXE).md",
  homework: "WMC/(04) Practice (HW).md",
  moved: "WMC/(05) Moved (TECH).md",
};
const [first, second] = [new Date("2026-12-14T07:00:00Z"), new Date("2026-12-14T09:00:00Z")];
let corpus;
let dir;
let db;
let call;
let routes;
let course;

beforeEach(async () => {
  mock.method(console, "log", () => {});
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-marks-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-marks-"));
  for (const file of Object.values(pages)) {
    fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
    fs.writeFileSync(path.join(corpus, file), "# Page\n");
  }
  await scanFiles("md/", corpus);
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
  ({ call, routes } = planRoutes(db, periods));
  mock.timers.enable({ apis: ["Date"], now: first });
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const klass = createClass(db, year.id, { name: "4ahif" });
  for (const username of ["tdent", "tother"]) enterTeacher(db, klass.id, username);
  course = createCourse(db, klass.id, { subject: "WMC" });
  enterLessons(db, course.id, "tdent", [{ weekday: 1, period: 1 }, { weekday: 3, period: 2 }], periods);
});

afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
  db.close();
  for (const each of [corpus, dir]) fs.rmSync(each, { recursive: true, force: true });
});

const at = (time) => mock.timers.setTime(new Date(time).getTime());
const minutes = (count) => mock.timers.setTime(Date.now() + count * 60 * 1000);

/** The tool `name` as `who` calls it over MCP. */
const tool = (name, args = {}, who = people.teacher) =>
  examTools(db, { periods })
    .find((each) => each.name === name)
    .handler(args, { req: (views) => mcpRequestFor(who, views), claims: who });

/** A change on a page that has to be stored. */
const ok = async (...args) => {
  const answer = await call(...args);
  assert.equal(answer.status, 200, `${args[0]} ${args[1]}: ${answer.error?.key ?? answer.error?.message ?? answer.status}`);
  return answer;
};

const tables = { curriculum: "curriculum_item", forecast: "forecast_entry", course: "plan_entry" };
/** Every stamp of a table: `{ [path or text]: "added|written by via" }`, times as minutes of the day in UTC. */
const stampsOf = (kind) =>
  Object.fromEntries(
    db
      .prepare(`SELECT id, path, text, added_at, written_at, written_by, written_via FROM ${tables[kind]} ORDER BY id`)
      .all()
      .map((row) => [row.path ? path.posix.basename(row.path).replace(/^\(\d+\) | \([A-Z]+\)\.md$/g, "") : row.text, row.written_at === null ? null : `${row.added_at.slice(11, 16)}|${row.written_at.slice(11, 16)} ${row.written_by} ${row.written_via}`])
  );

/** The frame of a curriculum - the curriculum itself, its blocks, its competences - is an admin's (class-curriculum); a teacher fills the blocks. */
const asAdmin = { who: people.admin };

/** A curriculum of one block, made by an admin, with these items, added by the teacher. */
async function curriculumOf(items) {
  const id = (await ok("post", "/curricula", { name: "WMC 4" }, asAdmin)).json.id;
  const block = (await ok("post", `/curricula/${id}/blocks`, { grade: 4, semester: 1, title: "JPA" }, asAdmin)).json.blocks[0].id;
  const list = (await ok("post", `/curriculum-blocks/${block}/items`, { items })).json.blocks[0].items;
  return { id, block, items: list };
}

describe("migration 057", () => {
  test("adds what is kept and changes no row, those of a closed year included", () => {
    const dbPath = path.join(dir, "old.sqlite");
    const old = new DatabaseSync(dbPath);
    try {
      migrate(old, dbPath, readMigrations().slice(0, 56));
      old.exec(`INSERT INTO curriculum (name) VALUES ('WMC 5');
        INSERT INTO curriculum_block (curriculum_id, semester, position, title) VALUES (1, 1, 0, 'A');
        INSERT INTO curriculum_item (block_id, position, kind, text) VALUES (1, 0, 'text', 'Revision')`);
      const year = createYear(old, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-10" });
      const taught = createCourse(old, createClass(old, year.id, { name: "3ahif" }).id, { subject: "WMC" });
      old.prepare("INSERT INTO plan_entry (course_id, date, period, position, text) VALUES (?, '2025-12-15', 1, 0, 'Exam')").run(taught.id);
      old.prepare("UPDATE school_year SET closed_at = '2026-07-10T10:00:00Z' WHERE id = ?").run(year.id);
      const rows = () => ["curriculum_item", "forecast_entry", "plan_entry"].map((table) => old.prepare(`SELECT * FROM ${table}`).all().map(({ added_at, written_at, written_by, written_via, offered, ...row }) => [row, added_at ?? null, written_at ?? null, written_by ?? null, written_via ?? null]));
      const before = rows();
      assert.deepEqual(migrate(old, dbPath, readMigrations()), { from: 56, to: readMigrations().length });
      assert.deepEqual(rows(), before);
      assert.equal(old.prepare("SELECT COUNT(*) AS n FROM planning_visit").get().n, 0);
    } finally {
      old.close();
    }
  });
});

describe("what a write keeps", () => {
  test("a curriculum: added, a note changed by a colleague; moved and reordered keeps it; a whole rewrite counts what is new", async () => {
    const { id, block, items } = await curriculumOf([{ kind: "page", path: pages.queries }, { kind: "text", text: "Break" }, { kind: "divider" }, { kind: "page", path: pages.panache }]);
    const added = "07:00|07:00 tdent page";
    assert.deepEqual(stampsOf("curriculum"), { Queries: added, Break: added, null: null, Panache: added });
    mock.timers.setTime(second.getTime());
    await ok("patch", `/curriculum-items/${items[0].id}`, { note: "up to JPQL" }, { who: people.otherTeacher });
    await ok("put", `/curriculum-items/${items[1].id}/move`, { position: 3 });
    const other = (await ok("post", `/curricula/${id}/blocks`, { grade: 4, semester: 2, title: "Docker" }, asAdmin)).json.blocks[1].id;
    await ok("put", `/curriculum-items/${items[3].id}/move`, { blockId: other, position: 0 });
    await ok("put", `/curriculum-blocks/${block}/move`, { semester: 2, position: 1 }, asAdmin);
    assert.deepEqual(stampsOf("curriculum"), { Queries: "07:00|09:00 tother page", Break: added, null: null, Panache: added });

    // Written as a whole over MCP, by a teacher within the blocks as they are: the same ones keep theirs under new ids, the two new ones are the assistant's; of two alike only one is new.
    minutes(60);
    const kept = stampsOf("curriculum");
    await assert.rejects(
      tool("set_curriculum", { curriculumId: id, name: "WMC 4", blocks: [{ grade: 4, semester: 1, title: "All", items: [{ kind: "text", text: "Break" }] }] }),
      (error) => error.status === 403 && error.problems.some((problem) => problem.field === "blocks"),
      "a teacher's write that changes the blocks is refused"
    );
    assert.deepEqual(stampsOf("curriculum"), kept);
    await tool("set_curriculum", {
      curriculumId: id,
      name: "WMC 4",
      blocks: [
        { grade: 4, semester: 2, title: "Docker", items: [{ kind: "text", text: "Break" }, { kind: "page", path: pages.queries, note: "up to JPQL" }, { kind: "page", path: pages.panache }] },
        { grade: 4, semester: 2, title: "JPA", items: [{ kind: "page", path: pages.exercise }, { kind: "text", text: "Break" }] },
      ],
    });
    const rows = db.prepare("SELECT path, text, written_at, written_via FROM curriculum_item ORDER BY id").all().map((row) => [row.path ?? row.text, row.written_at.slice(11, 16), row.written_via]);
    assert.deepEqual(rows, [["Break", "07:00", "page"], [pages.queries, "09:00", "page"], [pages.panache, "07:00", "page"], [pages.exercise, "10:00", "mcp"], ["Break", "10:00", "mcp"]]);
    // A new one, which an admin writes, is all added.
    await assert.rejects(tool("set_curriculum", { name: "POSE 3", blocks: [{ grade: 4, semester: 1, title: "One", items: [{ kind: "text", text: "Pointers" }] }] }), (error) => error.status === 403, "creating a curriculum is an admin's");
    await tool("set_curriculum", { name: "POSE 3", blocks: [{ grade: 4, semester: 1, title: "One", items: [{ kind: "text", text: "Pointers" }] }] }, people.admin);
    assert.equal(stampsOf("curriculum").Pointers, "10:00|10:00 tadmin mcp");
  });

  test("a lesson log: ids used again say nothing, a push and a held mark keep it, Undo brings it back, a refused write keeps everything", async () => {
    const base = `/courses/${course.id}/plan`;
    const entry = async (date, period, text) => (await ok("post", `${base}/entries`, { date, period, text })).json.id;
    const ids = [await entry("2026-12-14", 1, "A"), await entry("2026-12-16", 2, "B")];
    await ok("post", `${base}/notes`, { monday: "2026-12-14", text: "Open day" });
    const added = "07:00|07:00 tdent page";
    assert.deepEqual(stampsOf("course"), { A: added, B: added, "Open day": added });
    minutes(120);
    await ok("put", `${base}/shift`, { from: { date: "2026-12-14", period: 1 }, direction: "push", scope: "all" });
    await ok("put", `${base}/entries/${ids[0]}/held`, { held: false });
    assert.deepEqual(stampsOf("course"), { A: added, B: added, "Open day": added });

    // Undo is accepted after a change that stamped, and what was kept before is back.
    const continued = await ok("post", `${base}/entries/${ids[1]}/continue`, { text: "chapter 4" }, { who: people.otherTeacher });
    const rows = () => db.prepare("SELECT text, reached_to, continued, added_at, written_by FROM plan_entry WHERE text = 'B' ORDER BY id").all().map((row) => [row.reached_to, row.continued, row.added_at.slice(11, 16), row.written_by]);
    assert.deepEqual(rows(), [["chapter 4", 0, "07:00", "tother"], [null, 1, "09:00", "tother"]]);
    await ok("post", `/undo/${continued.undo}`, undefined, { who: people.otherTeacher });
    assert.deepEqual(rows(), [[null, 0, "07:00", "tdent"]]);
    const removed = await ok("delete", `${base}/entries/${ids[1]}`);
    await ok("post", `/undo/${removed.undo}`);
    assert.equal(stampsOf("course").B, added);

    // Whole lessons over MCP: the entry that stays is unchanged under any id, the other is new.
    const where = db.prepare("SELECT date, period FROM plan_entry WHERE text = 'A'").get();
    await tool("set_lesson_log", { courseId: course.id, lessons: [{ date: where.date, period: where.period, entries: [{ text: "C" }, { text: "A" }] }] });
    assert.deepEqual(stampsOf("course"), { A: added, B: added, "Open day": added, C: "09:00|09:00 tdent mcp" });
    minutes(5);
    const kept = stampsOf("course");
    await assert.rejects(tool("set_lesson_log", { courseId: course.id, lessons: [{ date: where.date, period: where.period, entries: [{ text: "D" }, { path: "WMC/none.md" }] }] }));
    assert.deepEqual(stampsOf("course"), kept);
  });

  test("a lesson plan: 108 lessons rewritten with one note changed mark one entry; edited by operations; a copy and what is taken over count as added", async () => {
    const { id: curriculumId } = await curriculumOf([{ kind: "page", path: pages.queries }]);
    const lessons = (note) => Array.from({ length: 54 }, (_, index) => ({ entries: [index === 7 ? { path: pages.queries, note } : { text: `L${index}` }] }));
    const whole = (note, ids) => tool("set_lesson_plan", { ...ids, firstSemester: lessons(note), secondSemester: lessons("same") });
    const id = (await whole("one", { curriculumId, name: "WMC 4", grade: 4 })).id;
    mock.timers.setTime(second.getTime());
    await whole("another", { lessonPlanId: id });
    const now = () => db.prepare("SELECT COUNT(*) AS n FROM forecast_entry WHERE written_at >= ?").get(new Date(Date.now()).toISOString()).n;
    assert.equal(now(), 1);
    minutes(10);
    const [entry] = (await tool("get_lesson_plan", { lessonPlanId: id })).semesters[0].lessons[0].entries;
    await tool("edit_lesson_plan", { lessonPlanId: id, operations: [{ op: "note", entryId: entry.id, note: "L0 revised" }, { op: "add", semester: 1, lesson: 1, text: "Quiz" }, { op: "move", entryId: entry.id, semester: 1, lesson: 2 }] });
    assert.equal(now(), 2);
    assert.deepEqual([stampsOf("forecast")["L0 revised"], stampsOf("forecast").Quiz], ["07:00|09:10 tdent mcp", "09:10|09:10 tdent mcp"]);
    await assert.rejects(tool("edit_lesson_plan", { lessonPlanId: id, operations: [{ op: "add", semester: 1, lesson: 1, text: "No" }, { op: "remove", entryId: 999999 }] }));
    assert.equal(stampsOf("forecast").No, undefined);

    minutes(10);
    const copy = (await ok("post", `/curricula/${curriculumId}/forecasts`, { name: "Copy", from: id }, { who: people.otherTeacher })).json.id;
    const copied = db.prepare("SELECT DISTINCT added_at, written_by, written_via FROM forecast_entry e JOIN forecast_lesson l ON l.id = e.lesson_id WHERE l.forecast_id = ?").all(copy);
    assert.deepEqual(copied.map((row) => [row.added_at.slice(11, 16), row.written_by, row.written_via]), [["09:20", "tother", "page"]]);
    updateCourse(db, course.id, { curriculumId, forecastId: id });
    minutes(10);
    await ok("post", `/courses/${course.id}/plan/take-over`, { date: "2026-12-16", period: 2 });
    assert.deepEqual([...new Set(Object.values(stampsOf("course")))], ["09:30|09:30 tdent page"]);
  });
});

describe("every writer", () => {
  /** The routes that write no entry's content, each with why. */
  const without = {
    "post /api/curricula": "an empty curriculum",
    "patch /api/curricula/:id": "its name",
    "delete /api/curricula/:id": "goes",
    "post /api/curricula/:id/blocks": "an empty block",
    "patch /api/curriculum-blocks/:id": "its title",
    "put /api/curriculum-blocks/:id/move": "moved",
    "delete /api/curriculum-blocks/:id": "goes",
    "put /api/curriculum-blocks/:id/offered": "into the school's standard or out of it, no brick's content changes",
    "put /api/programmes/:id/lines/:line/blocks/:block/use": "a line takes or leaves a block, which keeps its own author and time; no brick's content changes",
    "put /api/classes/:id/curriculum/blocks/:block/use": "a class takes or leaves a block, which keeps its own author and time; no brick's content changes",
    "put /api/curriculum-blocks/:id/use": "a line takes or leaves pages of a block, each choice with its own author and time; no brick's content changes",
    "put /api/programmes/:id/lines/:line/blocks/:block/pages": "a line takes or leaves pages of a block, each choice with its own author and time; no brick's content changes",
    "put /api/classes/:id/curriculum/blocks/:block/pages": "a class takes or leaves pages of a block, each choice with its own author and time; no brick's content changes",
    "put /api/curriculum-items/:id/move": "moved",
    "put /api/curricula/:id/test-slide": "a mark of the page beside its kind, no brick's content changes",
    "post /api/courses/:id/plan/entries/:entry/slide-test": "creates a test, no entry is written",
    "put /api/courses/:id/plan/done-earlier": "a mark of the course on the panel's items, no entry is written",
    "put /api/courses/:id/plan/not-done": "a mark of the course on the panel's items, no entry is written",
    "delete /api/curriculum-items/:id": "goes",
    "post /api/curricula/:id/competences": "a competence keeps its own author, no brick changes",
    "patch /api/competences/:id": "a competence keeps its own author, no brick changes",
    "put /api/competences/:id/move": "moved",
    "delete /api/competences/:id": "goes",
    "post /api/curricula/:id/legal-competences": "a legal competence keeps its own author, no brick changes",
    "patch /api/legal-competences/:id": "a legal competence keeps its own author, no brick changes",
    "put /api/legal-competences/:id/move": "moved",
    "delete /api/legal-competences/:id": "goes, its competences stay",
    "post /api/regulations": "a regulation or a table of lessons keeps its own author, no brick changes",
    "patch /api/regulations/:id": "its starting year",
    "delete /api/regulations/:id": "goes with its legal competences",
    "patch /api/programme-tables/:id": "its starting year",
    "delete /api/programme-tables/:id": "goes, the subjects stay",
    "put /api/forecasts/:id": "its name and lessons a week",
    "delete /api/forecasts/:id": "goes",
    "post /api/forecasts/:id/lessons": "an empty lesson",
    "put /api/forecasts/:id/move": "moved",
    "put /api/forecasts/:id/shift": "moved",
    "delete /api/forecast-lessons/:id": "goes",
    "delete /api/forecast-entries/:id": "goes",
    "delete /api/courses/:id/plan/entries/:entry": "goes",
    "put /api/courses/:id/plan/move": "moved",
    "put /api/courses/:id/plan/shift": "moved",
    "post /api/courses/:id/plan/planned/:entry/create": "a waiting entry becomes work",
    "put /api/courses/:id/plan/planned/skip": "goes",
    "put /api/courses/:id/plan/planned/confirm": "a confirmation",
    "post /api/courses/:id/plan/match-homework": "a handout of a homework",
    "post /api/courses/:id/plan/back-to-forecast": "goes",
    "post /api/courses/:id/plan/sittings/:sitting/move": "a test's sitting",
    "put /api/courses/:id/plan/entries/:entry/held": "held",
    "put /api/courses/:id/plan/held": "held",
    "post /api/planning-visits": "a visit",
    "post /api/planning-visits/:kind/:id/seen": "a visit",
    "post /api/undo/:token": "what was kept comes back",
    // The study programmes and the board (`class-curriculum`): none of them writes a brick.
    "post /api/programmes": "a study programme",
    "put /api/programmes/:id": "a study programme",
    "delete /api/programmes/:id": "goes",
    "put /api/programmes/:id/blocks/:block": "moved",
    "put /api/classes/:id/curriculum/blocks/:block": "where a class teaches a block, no entry is written",
    "put /api/curriculum-blocks/:id/needs": "what a block needs, no entry is written",
    // The lines (`curriculum-lines`): a line, what it holds and which line a class follows are no brick's content.
    "post /api/curricula/:id/lines": "a line",
    "patch /api/lines/:id": "a line's name and owners",
    "delete /api/lines/:id": "goes",
    "put /api/curricula/:id/default-line": "which line a class follows that has chosen none",
    "put /api/curricula/:id/covers": "what a block covers in a line, no brick changes",
    "put /api/classes/:id/curriculum/subjects/:curriculum/line": "which line a class follows",
    "put /api/classes/:id/curriculum/subjects/:curriculum/line/from": "the day a class's line holds from, no brick changes",
    "delete /api/classes/:id/curriculum/subjects/:curriculum/line/change": "a class's last change of line taken back, no brick changes",
    "put /api/programmes/:id/lines/:line/blocks/:block": "where a line teaches a block, no entry is written",
    "post /api/programmes/:id/lines/:line/subjects/:curriculum/competences": "a competence keeps its own author, no brick changes",
    "patch /api/programmes/:id/lines/:line/competences/:competence": "a competence keeps its own author, no brick changes",
    "delete /api/programmes/:id/lines/:line/competences/:competence": "goes",
    "put /api/programmes/:id/lines/:line/blocks/:block/competences": "what a block covers in a line, no brick changes",
    "post /api/classes/:id/curriculum/subjects/:curriculum/competences": "a class's competence keeps its own author, no brick changes",
    "patch /api/classes/:id/curriculum/competences/:competence": "a class's wording keeps its own author, no brick changes",
    "delete /api/classes/:id/curriculum/competences/:competence": "goes from the class's planning",
    "put /api/classes/:id/curriculum/blocks/:block/competences": "what a block covers for a class, no brick changes",
  };

  test("every planning route and tool that writes content stamps it with its author; a new one has to be listed here", async () => {
    const { id: curriculumId, block, items } = await curriculumOf([{ kind: "page", path: pages.queries }, { kind: "text", text: "Break" }, { kind: "onlinetest", title: "Quiz" }]);
    const forecastId = (await ok("post", `/curricula/${curriculumId}/forecasts`, { name: "Main", grade: 4 })).json.id;
    const lessons = [];
    for (let index = 0; index < 60; index += 1) lessons.push((await ok("post", `/forecasts/${forecastId}/lessons`, { semester: 1 })).json.lessonId);
    updateCourse(db, course.id, { curriculumId, forecastId });
    const base = `/courses/${course.id}/plan`;
    let clock = 0;
    const stamped = new Set();
    /** Runs `act` a minute later and expects entries of `kind` written then by `who`, `via`. */
    const expectStamp = async (name, kind, act, { who = "tother", via = "page" } = {}) => {
      clock += 1;
      mock.timers.setTime(second.getTime() + clock * 60 * 1000);
      const answer = await act();
      const found = db.prepare(`SELECT written_by, written_via FROM ${tables[kind]} WHERE written_at = ?`).all(new Date(Date.now()).toISOString());
      assert.ok(found.length > 0, `${name} stamps`);
      for (const row of found) assert.deepEqual([row.written_by, row.written_via], [who, via], name);
      stamped.add(name);
      return answer;
    };
    const page = (method, route, url, kind, body, options = {}) => expectStamp(`${method} /api${route}`, kind, () => ok(method, url, body, { who: people.otherTeacher, ...options }));

    await page("post", "/curriculum-blocks/:id/items", `/curriculum-blocks/${block}/items`, "curriculum", { items: [{ kind: "text", text: "New" }] });
    await page("patch", "/curriculum-items/:id", `/curriculum-items/${items[0].id}`, "curriculum", { path: pages.panache });
    await page("put", "/curricula/:id/planned", `/curricula/${curriculumId}/planned`, "curriculum", { setupId: items[2].setupId, title: "Quiz 1" });
    // A tick is a line's (`curriculum-lines`): the colleague's own line, with a competence the block covers there.
    const inLine = { who: people.otherTeacher, line: (await ok("post", `/curricula/${curriculumId}/lines`, { name: "Other" }, { who: people.otherTeacher })).json.id };
    const competence = (await ok("post", `/curricula/${curriculumId}/competences`, { name: "Explain", grade: 4 }, inLine)).json.added;
    await ok("put", `/curricula/${curriculumId}/covers`, { blockId: block, competenceId: competence, covered: true }, inLine);
    await page("put", "/curricula/:id/ticks", `/curricula/${curriculumId}/ticks`, "curriculum", { path: pages.panache, competenceId: competence, ticked: true }, inLine);
    const entry = (await page("post", "/forecast-lessons/:id/entries", `/forecast-lessons/${lessons[0]}/entries`, "forecast", { text: "Start" })).json.id;
    await page("patch", "/forecast-entries/:id", `/forecast-entries/${entry}`, "forecast", { text: "Start here" });
    for (const lesson of lessons.slice(1)) await ok("post", `/forecast-lessons/${lesson}/entries`, { text: "Next" });
    await page("post", "/curricula/:id/forecasts", `/curricula/${curriculumId}/forecasts`, "forecast", { name: "Copy", from: forecastId });
    const own = (await page("post", "/courses/:id/plan/entries", `${base}/entries`, "course", { date: "2026-12-21", period: 1, text: "Own" })).json.id;
    await page("patch", "/courses/:id/plan/entries/:entry", `${base}/entries/${own}`, "course", { text: "Own again" });
    await page("post", "/courses/:id/plan/notes", `${base}/notes`, "course", { monday: "2026-12-21", text: "Note" });
    await page("post", "/courses/:id/plan/entries/:entry/continue", `${base}/entries/${own}/continue`, "course", { text: "half" });
    await page("post", "/courses/:id/plan/take-over", `${base}/take-over`, "course", { date: "2027-01-11", period: 1 });
    await page("post", "/courses/:id/plan/planned", `${base}/planned`, "course", { date: "2027-01-13", period: 2, itemId: items[2].id });

    const over = (name, kind, args) => expectStamp(name, kind, () => tool(name, args, people.otherTeacher), { via: "mcp" });
    // A colleague's assistant writes the items of the block as it is: the frame stays.
    await over("set_curriculum", "curriculum", { curriculumId, name: "WMC 4", blocks: [{ grade: 4, semester: 1, title: "JPA", items: [{ kind: "text", text: "Whole" }, { kind: "onlinetest", title: "Quiz 1" }] }] });
    const setupId = (await ok("get", `/curricula/${curriculumId}`)).json.blocks[0].items[1].setupId;
    await over("set_planned_setup", "curriculum", { curriculumId, setupId, title: "Quiz 2" });
    await over("set_competence_ticks", "curriculum", { lineId: inLine.line, ticks: [{ title: "Quiz 2", competences: [competence] }] });
    await over("edit_lesson_plan", "forecast", { lessonPlanId: forecastId, operations: [{ op: "add", semester: 1, lesson: 1, text: "Added" }] });
    await over("set_lesson_plan", "forecast", { lessonPlanId: forecastId, firstSemester: [{ entries: [{ text: "Only" }] }], secondSemester: [] });
    await over("set_lesson_log", "course", { courseId: course.id, lessons: [{ date: "2027-01-18", period: 1, entries: [{ text: "Written" }] }] });

    const writing = routes.filter((route) => route.method !== "get").map((route) => `${route.method} ${route.path}`);
    assert.deepEqual(writing.filter((name) => !stamped.has(name) && !Object.hasOwn(without, name)), [], "a route that writes is stamped, or listed with why not");
    assert.deepEqual(Object.keys(without).filter((name) => !writing.includes(name)), [], "every listed route exists");
    // No answer names what is kept.
    for (const [url, who] of [[`/curricula/${curriculumId}`], [`/forecasts/${forecastId}`], [base]]) assert.ok(!/written_|writtenAt|added_at/.test(JSON.stringify((await ok("get", url, undefined, { who: who ?? people.teacher })).json)), url);
    for (const [name, args] of [["get_curriculum", { curriculumId }], ["get_lesson_plan", { lessonPlanId: forecastId }], ["get_lesson_log", { courseId: course.id }]]) assert.ok(!/written_|writtenAt|added_at/.test(JSON.stringify(await tool(name, args))), name);
  });

  test("a path corrected on the references page leaves what was kept, in the curriculum and in its lesson plans", async () => {
    const { id, items } = await curriculumOf([{ kind: "page", path: pages.moved }]);
    const forecast = (await ok("post", `/curricula/${id}/forecasts`, { name: "Main", grade: 4 })).json.id;
    const lesson = (await ok("post", `/forecasts/${forecast}/lessons`, { semester: 1 })).json.lessonId;
    await ok("post", `/forecast-lessons/${lesson}/entries`, { itemId: items[0].id });
    const before = [stampsOf("curriculum"), stampsOf("forecast")];
    const to = pages.moved.replace("WMC/", "JPA/");
    fs.mkdirSync(path.join(corpus, "JPA"));
    fs.renameSync(path.join(corpus, pages.moved), path.join(corpus, to));
    await scanFiles("md/", corpus);
    minutes(60);
    correctHandout(db, { all: true }, { kind: "curriculum", id, from: pages.moved, to });
    assert.equal(db.prepare("SELECT path FROM forecast_entry").get().path, to);
    assert.deepEqual([stampsOf("curriculum"), stampsOf("forecast")], before);
  });

  test("a change that fails stamps nothing and leaves the record", () => {
    assert.throws(() =>
      recorded(db, { kind: "course", id: course.id }, { username: "tdent", via: "page" }, () => {
        db.prepare("INSERT INTO plan_entry (course_id, date, period, position, text) VALUES (?, '2026-12-14', 1, 0, 'Half')").run(course.id);
        throw new Error("refused");
      })
    );
    assert.deepEqual(stampsOf("course"), {});
  });
});

describe("a teacher's visits", () => {
  const open = async (kind, id, who = people.teacher) => (await ok("post", "/planning-visits", { kind, id }, { who })).json;
  const read = async (kind, id, who = people.teacher) => (await ok("get", `/planning-visits/${kind}/${id}`, undefined, { who })).json;
  const words = ({ marks }) => marks.map((mark) => `${mark.word} ${mark.by} ${mark.via}`);

  test("the first visit marks nothing, but what an assistant writes during it; within half an hour the visit goes on, later the next counts from its last opening", async () => {
    const { id } = await curriculumOf([{ kind: "text", text: "Old" }]);
    assert.deepEqual(await read("curriculum", id), { since: null, marks: [] });
    minutes(1);
    assert.deepEqual((await open("curriculum", id)).marks, []);
    minutes(5);
    await tool("set_curriculum", { curriculumId: id, name: "WMC 4", blocks: [{ grade: 4, semester: 1, title: "JPA", items: [{ kind: "text", text: "Old" }, { kind: "text", text: "Written" }] }] });
    minutes(5);
    const reloaded = await open("curriculum", id);
    assert.deepEqual(words(reloaded), ["new tdent mcp"], "one's own assistant is marked");
    assert.equal(reloaded.marks[0].at, "2026-12-14T07:06:00.000Z");
    assert.equal(reloaded.since, "2026-12-14T07:01:00.000Z");

    // Just under half an hour after the last opening: the same visit. From half an hour on: the next one.
    mock.timers.setTime(Date.now() + VISIT_MS - 1);
    assert.equal((await open("curriculum", id)).since, "2026-12-14T07:01:00.000Z");
    const last = new Date(Date.now()).toISOString();
    mock.timers.setTime(Date.now() + VISIT_MS);
    assert.deepEqual(await open("curriculum", id), { since: last, marks: [] });
  });

  test("written while the page was open is marked at the next opening; one's own writes on a page are not; a changed note reads changed", async () => {
    at("2026-12-14T08:00:00Z");
    const base = `/courses/${course.id}/plan`;
    const id = (await ok("post", `${base}/entries`, { date: "2026-12-16", period: 2, text: "Mine" })).json.id;
    await open("course", course.id);
    at("2026-12-14T08:20:00Z");
    await tool("set_lesson_log", { courseId: course.id, lessons: [{ date: "2026-12-21", period: 1, entries: [{ text: "Assistant's" }] }] });
    await ok("post", `${base}/entries`, { date: "2026-12-23", period: 2, text: "Mine too" });
    await ok("patch", `${base}/entries/${id}`, { text: "Hers now" }, { who: people.otherTeacher });
    at("2026-12-14T08:45:00Z");
    assert.deepEqual(words(await open("course", course.id)).sort(), ["changed tother page", "new tdent mcp"]);
    // Edited by oneself, its mark goes.
    await ok("patch", `${base}/entries/${id}`, { text: "Mine again" });
    assert.deepEqual(words(await read("course", course.id)), ["new tdent mcp"]);
  });

  test("marked as seen for this teacher only, for now and later; no answer tells of another's visit, an admin's neither", async () => {
    const { id, items } = await curriculumOf([{ kind: "page", path: pages.queries }]);
    for (const who of [people.teacher, people.admin]) await open("curriculum", id, who);
    minutes(40);
    await ok("patch", `/curriculum-items/${items[0].id}`, { note: "new" }, { who: people.otherTeacher });
    minutes(1);
    assert.deepEqual(words(await open("curriculum", id)), ["changed tother page"]);
    const seen = (await ok("post", `/planning-visits/curriculum/${id}/seen`)).json;
    assert.deepEqual(seen.marks, []);
    assert.deepEqual((await open("curriculum", id)).marks, []);
    const admins = await open("curriculum", id, people.admin);
    assert.deepEqual(words(admins), ["changed tother page"]);
    assert.deepEqual(Object.keys(admins), ["since", "marks"]);
    assert.ok(!JSON.stringify(admins).includes("tdent"));
    // Reading over MCP and on other pages is no visit.
    await tool("get_curriculum", { curriculumId: id }, people.otherTeacher);
    await ok("get", `/curricula/${id}`, undefined, { who: people.otherTeacher });
    assert.deepEqual(await read("curriculum", id, people.otherTeacher), { since: null, marks: [] });
  });

  test("a closed year keeps no visit; a record one may not read or that is not there is refused; a visit goes with its record", async () => {
    const { id } = await curriculumOf([{ kind: "text", text: "A" }]);
    const forecast = (await ok("post", `/curricula/${id}/forecasts`, { name: "Main", grade: 4 })).json.id;
    for (const [kind, record] of [["curriculum", id], ["forecast", forecast], ["course", course.id]]) await open(kind, record);
    const visits = () => db.prepare("SELECT record_kind FROM planning_visit ORDER BY record_kind").all().map((row) => row.record_kind);
    assert.deepEqual(visits(), ["course", "curriculum", "forecast"]);
    const stranger = { ...people.otherTeacher, preferred_username: "tstranger" };
    for (const [body, who] of [[{ kind: "course", id: course.id }, stranger], [{ kind: "course", id: 999 }], [{ kind: "curriculum", id: 999 }], [{ kind: "class", id: 1 }], [{ kind: "forecast" }]]) {
      const answer = await call("post", "/planning-visits", body, { who: who ?? people.teacher });
      assert.ok(answer.error instanceof NotFoundError, JSON.stringify(body));
    }
    assert.equal((await call("post", "/planning-visits", { kind: "curriculum", id }, { who: people.student })).status, 403);
    assert.equal(visits().length, 3);

    await ok("delete", `/forecasts/${forecast}`);
    assert.equal((await call("delete", `/curricula/${id}`)).status, 403, "deleting a curriculum is an admin's");
    await ok("delete", `/curricula/${id}`, undefined, asAdmin);
    assert.deepEqual(visits(), ["course"]);
    const other = createCourse(db, db.prepare("SELECT class_id FROM course WHERE id = ?").get(course.id).class_id, { subject: "POSE" });
    await open("course", other.id);
    deleteCourse(db, other.id);
    assert.equal(visits().length, 1);
    db.prepare("DELETE FROM planning_visit").run();
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" });
    setCurrentYear(db, next.id);
    at("2027-07-12T08:00:00Z");
    closeYear(db, db.prepare("SELECT id FROM school_year WHERE name = '2026/27'").get().id);
    assert.deepEqual(await open("course", course.id), { since: null, marks: [] });
    assert.deepEqual(visits(), []);
  });
});
