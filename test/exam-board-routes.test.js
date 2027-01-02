/**
 * The routes and MCP tools of the study programmes and of a class's
 * curriculum (`study-programmes`, `class-curriculum`), and who may change
 * what: the frame of a curriculum, the programmes and the needs are an
 * admin's, a class's layer is the teacher's whom the class's timetable names
 * in the subject, and a student is refused everything.
 *
 * No browser, no login, no server: the routes run in this process over a
 * database and a corpus of the check's own (`plan-routes.js`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import { refusalStatus } from "../exam/actions.js";
import { cohortOf, createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, removeCompetence, setCover } from "../exam/competences.js";
import { addBlock, addItems, createCurriculum, getCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { createForecast } from "../exam/forecast.js";
import { createLine, cutLoose, followLine } from "../exam/lines.js";
import { setProgramme } from "../exam/programmes.js";
import { parsePeriods } from "../exam/client/periods.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { scanFiles } from "../obsidian.js";
import { defaultLine, enterLessons, enterTeacher, tickItem } from "./exam-fixtures.js";
import { people, planRoutes } from "./plan-routes.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45");
const pages = { rest: "WMC/(01) REST (PRES).md", k8s: "WMC/(02) Kubernetes (PRES).md", threads: "WMC/(03) Threads (PRES).md", more: "WMC/(04) More (PRES).md" };
let corpus;
let dir;
let db;
let call;

beforeEach(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-board-routes-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-board-routes-"));
  for (const file of Object.values(pages)) {
    fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
    fs.writeFileSync(path.join(corpus, file), "# Page\n");
  }
  await scanFiles("md/", corpus);
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
  const routes = planRoutes(db, periods);
  // A refusal a route throws is answered with the status the module gives its kind.
  call = async (...args) => {
    const answer = await routes.call(...args);
    return answer.error ? { ...answer, status: refusalStatus(answer.error) ?? answer.status } : answer;
  };
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(corpus, { recursive: true, force: true });
});

/** The tool `name` as `who` calls it over MCP; a refusal comes back as `{ refused }` with its message. */
async function tool(name, args = {}, who = people.teacher) {
  const found = examTools(db, { periods }).find((each) => each.name === name);
  assert.ok(found, `there is a tool ${name}`);
  try {
    return await found.handler(args, { req: (views) => mcpRequestFor(who, views), claims: who });
  } catch (error) {
    return { refused: error.message, key: error.key ?? error.cause?.key ?? null, error };
  }
}

const as = (who) => ({ who });

/**
 * `WMC` with `Backend` (4 WS), `Kubernetes` (4 SS) and `Threads` (5 WS), each
 * with a page, in the programme `Informatik` (`hif`) with lessons in the
 * grades 4 and 5. Its default line `Standard`, owned by nobody, holds the
 * competence `Kubernetes betreiben`, which `Kubernetes` covers and whose page
 * carries it. The teacher sees `5ahif` and teaches WMC
 * there; the other teacher is entered in `5ahif` without a lesson in WMC and
 * teaches it in `5bhif`.
 */
function school() {
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const curriculum = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" });
  const add = (grade, semester, title, corpusPath) => {
    const id = addBlock(db, curriculum.id, { grade, semester, title }).blocks.find((block) => block.title === title).id;
    addItems(db, id, { items: [{ kind: "page", path: corpusPath }] });
    return id;
  };
  const blocks = { backend: add(4, 1, "Backend", pages.rest), kubernetes: add(4, 2, "Kubernetes", pages.k8s), threads: add(5, 1, "Threads", pages.threads) };
  const legal = addLegalCompetence(db, curriculum.id, { grade: 4, name: "Verteilte Systeme" });
  const line = defaultLine(db, curriculum.id);
  const competence = addCompetence(db, line, { name: "Kubernetes betreiben", legalId: legal });
  tickItem(db, line, competence, { path: pages.k8s });
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 3, 3] }] });
  const klass = (name) => {
    const id = createClass(db, year.id, { name }).id;
    const course = createCourse(db, id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: curriculum.id });
    return { id, courseId: course.id };
  };
  const a = klass("5ahif");
  const b = klass("5bhif");
  enterTeacher(db, a.id, "tdent");
  enterLessons(db, a.courseId, "tdent", [{ weekday: 1, period: 1 }], periods);
  enterTeacher(db, a.id, "tother");
  enterTeacher(db, b.id, "tother");
  enterLessons(db, b.courseId, "tother", [{ weekday: 1, period: 2 }], periods);
  return { year, curriculum, blocks, legal, line, competence, programme, a, b };
}

describe("the programmes' routes (study-programmes)", () => {
  test("every teacher reads, an admin writes with Undo, a teacher's write and a student are refused and change nothing", async () => {
    const made = school();
    const list = await call("get", "/programmes");
    assert.deepEqual(list.json.programmes.map((each) => [each.name, each.code, each.subjects]), [["Informatik", "hif", 1]]);
    assert.equal(list.json.admin, false);
    const read = (await call("get", `/programmes/${made.programme}`)).json;
    assert.deepEqual(read.subjects.map((subject) => [subject.name, subject.fullName, subject.lessons]), [["WMC", "Web- und Mobile-Computing", [0, 0, 0, 3, 3]]]);
    // The classes of the programme the teacher sees.
    assert.deepEqual(read.classes.map((each) => each.name), ["5ahif"]);
    assert.deepEqual((await call("get", `/programmes/${made.programme}`, undefined, as(people.admin))).json.classes.map((each) => each.name), ["5ahif", "5bhif"]);

    const body = { name: "Informatik", code: "hif", subjects: [{ curriculumId: made.curriculum.id, lessons: [0, 0, 2, 3, 3] }] };
    for (const [method, url, sent] of [["post", "/programmes", { ...body, name: "Elektronik", code: "hel" }], ["put", `/programmes/${made.programme}`, body], ["delete", `/programmes/${made.programme}`]]) {
      assert.equal((await call(method, url, sent)).status, 403, `${method} ${url} as a teacher`);
      assert.equal((await call(method, url, sent, as(people.student))).status, 403, `${method} ${url} as a student`);
    }
    for (const url of ["/programmes", `/programmes/${made.programme}`, `/programmes/${made.programme}/board`, `/classes/${made.a.id}/curriculum`]) assert.equal((await call("get", url, undefined, as(people.student))).status, 403, `get ${url} as a student`);
    assert.deepEqual((await call("get", `/programmes/${made.programme}`)).json.subjects[0].lessons, [0, 0, 0, 3, 3]);

    const changed = await call("put", `/programmes/${made.programme}`, body, as(people.admin));
    assert.deepEqual(changed.json.subjects[0].lessons, [0, 0, 2, 3, 3]);
    assert.ok(changed.undo);
    assert.equal((await call("post", `/undo/${changed.undo}`, undefined, as(people.admin))).status, 200);
    assert.deepEqual((await call("get", `/programmes/${made.programme}`)).json.subjects[0].lessons, [0, 0, 0, 3, 3]);
    const created = await call("post", "/programmes", { name: "Elektronik", code: "hel", subjects: [] }, as(people.admin));
    assert.equal(created.json.code, "hel");
    assert.equal((await call("post", "/programmes", { name: "Zweite", code: "hif", subjects: [] }, as(people.admin))).error?.key, "exam.errors.programmes.codeTaken");
    const gone = await call("delete", `/programmes/${created.json.id}`, undefined, as(people.admin));
    assert.equal(gone.status, 200);
    assert.deepEqual((await call("get", "/programmes")).json.programmes.map((each) => each.code), ["hif"]);
  });
});

describe("who changes the frame of a curriculum and who a line (curriculum, competences, curriculum-lines)", () => {
  test("a teacher fills a block, is refused each frame write and each write to a line that is not theirs; an admin is not", async () => {
    const made = school();
    const { backend, kubernetes } = made.blocks;
    const id = made.curriculum.id;
    const inLine = { line: made.line };
    // What every teacher does: items.
    const filled = await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "page", path: pages.more }] });
    assert.equal(filled.status, 200);
    assert.equal(filled.json.frame, false);
    const item = filled.json.blocks.find((block) => block.id === backend).items.at(-1);
    assert.equal((await call("patch", `/curriculum-items/${item.id}`, { note: "In pairs" })).status, 200);
    assert.equal((await call("delete", `/curriculum-items/${item.id}`)).status, 200);

    const frame = [
      ["post", "/curricula", { name: "POSE" }],
      ["patch", `/curricula/${id}`, { name: "WMC neu" }],
      ["patch", `/curricula/${id}`, { fullName: "Anders" }],
      ["delete", `/curricula/${id}`],
      ["post", `/curricula/${id}/blocks`, { grade: 5, semester: 2, title: "Neu" }],
      ["patch", `/curriculum-blocks/${backend}`, { title: "Anders" }],
      ["put", `/curriculum-blocks/${backend}/move`, { grade: 5, semester: 1 }],
      ["delete", `/curriculum-blocks/${backend}`],
      ["post", `/curricula/${id}/legal-competences`, { grade: 5, name: "Neu" }],
      ["patch", `/legal-competences/${made.legal}`, { name: "Anders" }],
      ["delete", `/legal-competences/${made.legal}`],
      ["put", `/programmes/${made.programme}/blocks/${backend}`, { grade: 5, semester: 1 }],
      ["put", `/curriculum-blocks/${kubernetes}/needs`, { needs: [backend] }],
      ["put", `/curricula/${id}/default-line`, { lineId: made.line }],
    ];
    // The line `Standard` has no owner: its competences, covers, places and ticks are the administration's.
    const ofLine = [
      ["post", `/curricula/${id}/competences`, { name: "Neu", legalId: made.legal }, inLine],
      ["patch", `/competences/${made.competence}`, { name: "Anders" }, inLine],
      ["put", `/competences/${made.competence}/move`, { legalId: made.legal, position: 0 }, inLine],
      ["delete", `/competences/${made.competence}`, undefined, inLine],
      ["put", `/curricula/${id}/covers`, { blockId: backend, competenceId: made.competence, covered: true }, inLine],
      ["put", `/curricula/${id}/ticks`, { path: pages.k8s, competenceId: made.competence, ticked: false }, inLine],
      ["patch", `/lines/${made.line}`, { name: "Meine" }],
      ["delete", `/lines/${made.line}`],
      ["put", `/programmes/${made.programme}/lines/${made.line}/blocks/${kubernetes}`, { grade: 5, semester: 1 }],
      ["post", `/programmes/${made.programme}/lines/${made.line}/subjects/${id}/competences`, { name: "Neu", legalId: made.legal }],
      ["patch", `/programmes/${made.programme}/lines/${made.line}/competences/${made.competence}`, { name: "Anders" }],
      ["delete", `/programmes/${made.programme}/lines/${made.line}/competences/${made.competence}`],
      ["put", `/programmes/${made.programme}/lines/${made.line}/blocks/${backend}/competences`, { competenceId: made.competence, covered: true }],
    ];
    const state = () => JSON.stringify([getCurriculum(db, id, null, { lineId: made.line }), db.prepare("SELECT * FROM line ORDER BY id").all(), db.prepare("SELECT * FROM line_block").all()]);
    const before = state();
    for (const [method, url, body] of frame) assert.equal((await call(method, url, body)).status, 403, `${method} ${url} as a teacher`);
    for (const [method, url, body, options] of ofLine) {
      const answer = await call(method, url, body, options);
      assert.deepEqual([answer.status, answer.error?.key], [403, "exam.errors.lines.adminOnly"], `${method} ${url} as a teacher`);
    }
    assert.equal(state(), before);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM block_need").get().n, 0);
    // A competence written without naming a line has nowhere to go: the school's standard holds none.
    assert.equal((await call("post", `/curricula/${id}/competences`, { name: "Neu", legalId: made.legal }, as(people.admin))).error?.key, "exam.errors.lines.schoolHoldsNone");

    // An admin is refused none of them.
    const admin = { who: people.admin, line: made.line };
    const read = (await call("get", `/curricula/${id}`, undefined, admin)).json;
    assert.deepEqual([read.frame, read.line.name, read.line.may], [true, "Standard", true]);
    assert.equal((await call("patch", `/curricula/${id}`, { fullName: "Web und Mobile" }, admin)).json.fullName, "Web und Mobile");
    assert.equal((await call("patch", `/curriculum-blocks/${backend}`, { title: "Backend und REST" }, admin)).status, 200);
    const added = await call("post", `/curricula/${id}/competences`, { name: "REST entwickeln", legalId: made.legal }, admin);
    assert.deepEqual(added.json.competences.map((each) => each.name), ["Kubernetes betreiben", "REST entwickeln"]);
    assert.ok(added.undo);
    assert.equal((await call("post", `/curricula/${id}/legal-competences`, { grade: 5, name: "Parallele Systeme" }, admin)).status, 200);
    const needs = await call("put", `/curriculum-blocks/${kubernetes}/needs`, { needs: [backend] }, admin);
    assert.equal(needs.status, 200);
    assert.ok(needs.undo);
    assert.equal((await call("put", `/curriculum-blocks/${backend}/needs`, { needs: [kubernetes] }, admin)).error?.key, "exam.errors.needs.circle");
  });

  test("a line's routes: created empty or as a copy by any teacher, who owns it; renamed, given owners and deleted by its owners; the default line is an admin's", async () => {
    const made = school();
    const id = made.curriculum.id;
    const listed = (await call("get", `/curricula/${id}/lines`)).json;
    assert.deepEqual([listed.lines.map((line) => [line.name, line.owners, line.default, line.may]), listed.defaultLineId], [[["Standard", [], true, false]], made.line]);
    // A copy holds the same competences under their ids, the covers and the ticks, and is its maker's.
    const copy = await call("post", `/curricula/${id}/lines`, { name: "Dent", copyOf: made.line });
    assert.deepEqual([copy.status, copy.json.name, copy.json.owners.map((owner) => owner.username), copy.json.may, copy.json.copiedFrom.name], [200, "Dent", ["tdent"], true, "Standard"]);
    const held = (await call("get", `/lines/${copy.json.id}`)).json;
    assert.deepEqual([held.competences.map((each) => [each.id, each.name, each.blocks]), held.covers], [[[made.competence, "Kubernetes betreiben", [made.blocks.kubernetes]]], { [made.blocks.kubernetes]: [made.competence] }]);
    assert.equal((await call("post", `/curricula/${id}/lines`, { name: "dent" })).error?.key, "exam.errors.lines.nameTaken");
    assert.equal((await call("post", `/curricula/${id}/lines`, { name: "" })).error?.key, "exam.errors.lines.name");
    assert.equal((await call("post", `/curricula/${id}/lines`, { name: "X" }, as(people.student))).status, 403);

    // The owner changes the copy and the line it came from stays as it was.
    const own = { line: copy.json.id };
    const worded = await call("patch", `/competences/${made.competence}`, { name: "Kubernetes und Helm" }, own);
    assert.deepEqual([worded.status, worded.json.competences[0].name], [200, "Kubernetes und Helm"]);
    assert.equal((await call("get", `/lines/${made.line}`)).json.competences[0].name, "Kubernetes betreiben");
    const uncovered = await call("put", `/curricula/${id}/covers`, { blockId: made.blocks.kubernetes, competenceId: made.competence, covered: false }, own);
    assert.deepEqual([uncovered.status, uncovered.json.covered.ticks], [200, 1]);
    // Nothing covers it there any more: a tick is refused and names the page's block.
    const refused = await call("put", `/curricula/${id}/ticks`, { path: pages.k8s, competenceId: made.competence, ticked: true }, own);
    assert.deepEqual([refused.error?.key, refused.error?.blocks?.map((block) => block.title)], ["exam.errors.competences.notCovered", ["Kubernetes"]]);
    assert.equal((await call("post", `/undo/${uncovered.undo}`)).status, 200);
    assert.deepEqual((await call("get", `/lines/${copy.json.id}`)).json.covers, { [made.blocks.kubernetes]: [made.competence] });
    // Another teacher reads it and is refused, with the owners named.
    const foreign = await call("patch", `/competences/${made.competence}`, { name: "Anders" }, { who: people.otherTeacher, line: copy.json.id });
    assert.deepEqual([foreign.status, foreign.error?.key, foreign.error?.owners.map((owner) => owner.username)], [403, "exam.errors.lines.notYours", ["tdent"]]);

    // Name and owners: a second owner changes it too; the last one does not leave, an admin takes every owner away.
    const shared = await call("patch", `/lines/${copy.json.id}`, { name: "Dent und Other", owners: ["tdent", "tother"] });
    assert.deepEqual([shared.json.name, shared.json.owners.map((owner) => owner.username)], ["Dent und Other", ["tdent", "tother"]]);
    assert.equal((await call("patch", `/competences/${made.competence}`, { name: "Kubernetes, Helm" }, { who: people.otherTeacher, line: copy.json.id })).status, 200);
    assert.equal((await call("patch", `/lines/${copy.json.id}`, { owners: [] })).error?.key, "exam.errors.lines.lastOwner");

    // The default line: an admin's, and it cannot be deleted while it is the default or a class follows it.
    assert.equal((await call("put", `/curricula/${id}/default-line`, { lineId: copy.json.id })).status, 403);
    const admin = as(people.admin);
    assert.equal((await call("delete", `/lines/${made.line}`, undefined, admin)).error?.key, "exam.errors.lines.isDefault");
    // A class that chose the line stands in the way of deleting it, and is named.
    const chosen = await call("put", `/classes/${made.a.id}/curriculum/subjects/${id}/line`, { lineId: copy.json.id });
    assert.deepEqual([chosen.json.followed, chosen.json.subjects[0].follows.line.name, chosen.json.subjects[0].follows.chosen], [true, "Dent und Other", true]);
    const followed = await call("delete", `/lines/${copy.json.id}`);
    assert.deepEqual([followed.status, followed.error?.key, followed.error?.classes?.map((each) => each.name)], [409, "exam.errors.lines.followed", ["5ahif"]]);
    assert.equal((await call("put", `/curricula/${id}/default-line`, { lineId: copy.json.id }, admin)).status, 200);
    assert.equal((await call("delete", `/lines/${made.line}`, undefined, admin)).status, 200);
    assert.deepEqual((await call("get", `/curricula/${id}/lines`)).json.lines.map((line) => line.name), ["Dent und Other"]);
  });

  test("the school's standard on the board holds places and no competences; a line's board is changed by its owners, with Undo", async () => {
    const made = school();
    const admin = as(people.admin);
    const board = (await call("get", `/programmes/${made.programme}/board`)).json;
    assert.deepEqual([board.shown.kind, board.line, board.may], ["school", null, { school: false, subjects: [] }]);
    assert.deepEqual(board.lines.map((line) => [line.subject, line.name, line.default]), [["WMC", "Standard", true]]);
    assert.deepEqual([board.subjects[0].competences, board.subjects[0].lineId, board.subjects[0].defaultLineId], [[], null, made.line]);
    assert.deepEqual(board.subjects[0].blocks.map((block) => [block.title, block.grade, block.semester, block.moved]), [["Backend", 4, 1, false], ["Kubernetes", 4, 2, false], ["Threads", 5, 1, false]]);
    const moved = await call("put", `/programmes/${made.programme}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 2 }, admin);
    assert.equal(moved.json.placed, "5 SS");
    assert.deepEqual(moved.json.subjects[0].blocks.map((block) => block.title), ["Backend", "Threads", "Kubernetes"]);
    assert.equal((await call("post", `/undo/${moved.undo}`, undefined, admin)).status, 200);
    assert.equal(getCurriculum(db, made.curriculum.id).blocks.find((block) => block.id === made.blocks.kubernetes).grade, 4);
    assert.equal((await call("put", `/programmes/${made.programme}/blocks/${made.blocks.kubernetes}`, { grade: 5 }, admin)).error?.key, "exam.errors.classCurriculum.place");

    // A teacher's own line on the programme's board: a place, a competence the block covers at once, its wording, what a block covers.
    const mine = (await call("post", `/curricula/${made.curriculum.id}/lines`, { name: "Dent", copyOf: made.line })).json.id;
    const base = `/programmes/${made.programme}/lines/${mine}`;
    const shown = (await call("get", `${base}/board`)).json;
    assert.deepEqual([shown.shown.kind, shown.shown.name, shown.shown.subject, shown.may, shown.subjects[0].mine], ["line", "Dent", "WMC", { school: false, subjects: [made.curriculum.id] }, true]);
    assert.deepEqual(shown.subjects[0].competences.map((each) => [each.label, each.name, each.blocks]), [["4.1.1", "Kubernetes betreiben", [made.blocks.kubernetes]]]);
    const placed = await call("put", `${base}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 1 });
    const brick = placed.json.subjects[0].blocks.find((block) => block.id === made.blocks.kubernetes);
    assert.deepEqual([placed.json.placed, placed.json.cut, brick.grade, brick.semester, brick.school, brick.moved], ["5 WS", undefined, 5, 1, { grade: 4, semester: 2 }, true]);
    assert.equal((await call("post", `/undo/${placed.undo}`)).status, 200);
    assert.equal((await call("get", `${base}/board`)).json.subjects[0].blocks.find((block) => block.id === made.blocks.kubernetes).moved, false);
    const added = await call("post", `${base}/subjects/${made.curriculum.id}/competences`, { name: "REST entwickeln", legalId: made.legal, blockId: made.blocks.backend });
    assert.deepEqual(added.json.subjects[0].competences.map((each) => `${each.label} ${each.name} ${each.blocks}`), [`4.1.1 Kubernetes betreiben ${made.blocks.kubernetes}`, `4.1.2 REST entwickeln ${made.blocks.backend}`]);
    const worded = await call("patch", `${base}/competences/${added.json.added}`, { name: "REST und gRPC" });
    assert.equal(worded.json.subjects[0].competences[1].name, "REST und gRPC");
    const covered = await call("put", `${base}/blocks/${made.blocks.threads}/competences`, { competenceId: added.json.added, covered: true });
    assert.deepEqual(covered.json.subjects[0].competences[1].blocks, [made.blocks.backend, made.blocks.threads]);
    const removed = await call("delete", `${base}/competences/${added.json.added}`);
    assert.equal(removed.json.subjects[0].competences.length, 1);
    assert.ok(removed.undo);
    // None of it reached the line it was copied from, and the default line's classes see nothing of it.
    assert.deepEqual((await call("get", `/programmes/${made.programme}/lines/${made.line}/board`)).json.subjects[0].competences.map((each) => each.name), ["Kubernetes betreiben"]);
    // A line of a curriculum that is no subject of the programme is not on its board.
    const pose = createCurriculum(db, { name: "POSE" });
    const foreign = (await call("post", `/curricula/${pose.id}/lines`, { name: "Dent" })).json.id;
    assert.equal((await call("put", `/programmes/${made.programme}/lines/${foreign}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 1 })).error?.key, "exam.errors.classCurriculum.noSubject");
  });
});

describe("who changes a class's planning (class-curriculum, curriculum-lines)", () => {
  test("a class follows the default line; the first change by who teaches the subject there cuts it loose, with Undo; the way back is told and confirmed", async () => {
    const made = school();
    const base = `/classes/${made.a.id}/curriculum`;
    const first = (await call("get", base)).json;
    assert.deepEqual([first.shown.kind, first.shown.name, first.may, first.subjects[0].mine], ["class", "5ahif", { school: false, subjects: [made.curriculum.id] }, true]);
    assert.deepEqual([first.subjects[0].follows.line.name, first.subjects[0].follows.chosen, first.subjects[0].follows.own], ["Standard", false, false]);
    assert.deepEqual(first.subjects[0].competences.map((each) => each.name), ["Kubernetes betreiben"]);

    // The first change: the class holds a copy of the line as it stood, and the change is made in the copy.
    const moved = await call("put", `${base}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 1 });
    assert.deepEqual([moved.json.placed, moved.json.cut], ["5 WS", { id: made.line, name: "Standard" }]);
    const brick = moved.json.subjects[0].blocks.find((block) => block.id === made.blocks.kubernetes);
    assert.deepEqual([brick.grade, brick.semester, brick.school, brick.moved, brick.by], [5, 1, { grade: 4, semester: 2 }, true, "tdent"]);
    const follows = moved.json.subjects[0].follows;
    assert.deepEqual([follows.own, follows.line.name, follows.line.copiedFrom], [true, null, { id: made.line, name: "Standard", gone: false }]);
    // Undo takes the move and the copy away: the class follows the line again.
    assert.equal((await call("post", `/undo/${moved.undo}`)).status, 200);
    const undone = (await call("get", base)).json.subjects[0];
    assert.deepEqual([undone.follows.own, undone.blocks.find((block) => block.id === made.blocks.kubernetes).moved, db.prepare("SELECT COUNT(*) AS n FROM line WHERE name IS NULL").get().n], [false, false, 0]);
    assert.equal((await call("put", `${base}/blocks/${made.blocks.kubernetes}`, { grade: 3, semester: 1 })).error?.key, "exam.errors.classCurriculum.notTaught");

    // Planned for itself: wording, a competence of its own, what a block covers; the second change cuts nothing.
    const worded = await call("patch", `${base}/competences/${made.competence}`, { name: "Kubernetes und Helm" });
    assert.deepEqual([worded.json.cut, worded.json.subjects[0].competences.map((each) => [each.name, each.changed, each.lineName])], [{ id: made.line, name: "Standard" }, [["Kubernetes und Helm", true, "Kubernetes betreiben"]]]);
    assert.ok(worded.undo);
    const added = await call("post", `${base}/subjects/${made.curriculum.id}/competences`, { name: "Helm Charts schreiben", legalId: made.legal, blockId: made.blocks.kubernetes });
    assert.equal(added.json.cut, undefined);
    assert.deepEqual(added.json.subjects[0].competences.map((each) => `${each.label} ${each.name}${each.own ? " (own)" : ""}`), ["4.1.1 Kubernetes und Helm", "4.1.2 Helm Charts schreiben (own)"]);
    await call("put", `${base}/blocks/${made.blocks.threads}`, { grade: 5, semester: 2 });
    // The line and the other class see nothing of it.
    assert.deepEqual((await call("get", `/lines/${made.line}`)).json.competences.map((each) => each.name), ["Kubernetes betreiben"]);
    assert.deepEqual((await call("get", `/classes/${made.b.id}/curriculum`, undefined, as(people.otherTeacher))).json.subjects[0].competences.map((each) => each.name), ["Kubernetes betreiben"]);

    // The way back: first what is lost, then - confirmed - the class follows the line and its copy is gone.
    const told = await call("put", `${base}/subjects/${made.curriculum.id}/line`, { lineId: made.line });
    assert.deepEqual([told.json.followed, told.json.loses.competences.map((each) => each.name), told.json.loses.places.map((each) => [each.title, each.own, each.line])], [false, ["Helm Charts schreiben"], [["Threads", { grade: 5, semester: 2 }, { grade: 5, semester: 1 }]]]);
    assert.equal(told.json.subjects[0].follows.own, true);
    const back = await call("put", `${base}/subjects/${made.curriculum.id}/line`, { lineId: made.line, confirm: true });
    assert.deepEqual([back.json.followed, back.json.followedLine.name, back.json.subjects[0].follows.own, back.json.subjects[0].follows.chosen], [true, "Standard", false, true]);
    assert.deepEqual(back.json.subjects[0].competences.map((each) => each.name), ["Kubernetes betreiben"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line WHERE name IS NULL").get().n, 0);
    assert.equal((await call("put", `${base}/subjects/${made.curriculum.id}/line`, { lineId: 999 })).error?.key, "exam.errors.lines.none");
  });

  test("refused: a teacher entered in the class without a lesson in the subject, a class the teacher does not see, a subject outside the programme; an admin changes every class", async () => {
    const made = school();
    const base = `/classes/${made.a.id}/curriculum`;
    const other = as(people.otherTeacher);
    // Entered in 5ahif, teaching WMC in 5bhif only: reads the board, changes nothing of it.
    const read = await call("get", base, undefined, other);
    assert.deepEqual([read.status, read.json.may, read.json.subjects[0].mine], [200, { school: false, subjects: [] }, false]);
    const writes = [
      ["put", `${base}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 1 }],
      ["patch", `${base}/competences/${made.competence}`, { name: "Anders" }],
      ["delete", `${base}/competences/${made.competence}`],
      ["post", `${base}/subjects/${made.curriculum.id}/competences`, { name: "Neu", legalId: made.legal }],
      ["put", `${base}/blocks/${made.blocks.backend}/competences`, { competenceId: made.competence, covered: true }],
      ["put", `${base}/subjects/${made.curriculum.id}/line`, { lineId: made.line }],
    ];
    for (const [method, url, body] of writes) {
      const answer = await call(method, url, body, other);
      assert.deepEqual([answer.status, answer.error?.key], [403, "exam.errors.classCurriculum.notYours"], `${method} ${url}`);
    }
    // A class the teacher does not see is not found, read or written.
    const foreign = `/classes/${made.b.id}/curriculum`;
    assert.equal((await call("get", foreign)).status, 404);
    assert.equal((await call("put", `${foreign}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 1 })).status, 404);
    assert.equal(db.prepare("SELECT (SELECT COUNT(*) FROM line_block) + (SELECT COUNT(*) FROM line WHERE name IS NULL) + (SELECT COUNT(*) FROM class_line) AS n").get().n, 0);
    // A block of a curriculum that is no subject of the class's programme.
    const pose = createCurriculum(db, { name: "POSE" });
    const loops = addBlock(db, pose.id, { grade: 5, semester: 1, title: "Loops" }).blocks[0].id;
    assert.equal((await call("put", `${base}/blocks/${loops}`, { grade: 5, semester: 2 })).error?.key, "exam.errors.classCurriculum.noSubject");
    // A class without a programme has no board.
    const kolleg = createClass(db, made.year.id, { name: "kolleg-a" }).id;
    assert.equal((await call("get", `/classes/${kolleg}/curriculum`, undefined, as(people.admin))).error?.key, "exam.errors.classCurriculum.noProgramme");
    // An admin changes the planning of every class.
    const admin = await call("put", `${foreign}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 1 }, as(people.admin));
    assert.equal(admin.status, 200);
    assert.deepEqual(admin.json.may, { school: true, subjects: [made.curriculum.id] });
  });
});

describe("a class's line from a day (line-takeover)", () => {
  // The summer semester of `2026/27`: for `5ahif` the semesters up to 5 WS are over.
  beforeEach(() => mock.timers.enable({ apis: ["Date"], now: new Date("2027-03-10T09:00:00Z") }));
  afterEach(() => mock.timers.reset());

  test("the teacher of the subject compares, changes from a day with Undo, moves the day and takes the change back; earlier semesters are refused", async () => {
    const made = school();
    const base = `/classes/${made.a.id}/curriculum`;
    const subject = `${base}/subjects/${made.curriculum.id}`;
    const maier = (await call("post", `/curricula/${made.curriculum.id}/lines`, { name: "Maier", copyOf: made.line })).json.id;
    const history = async (who) => (await call("get", base, undefined, who)).json.subjects[0].follows.history.map((each) => [each.from, each.until, each.name, each.closed]);

    // The comparison before any change: nothing stored.
    assert.deepEqual((await call("get", `${subject}/comparison`)).json, { change: null });
    const before = await call("get", `${subject}/comparison?line=${maier}&from=2027-03-01`);
    assert.deepEqual([before.status, before.json.change, Object.keys(before.json.counts)], [200, { lineId: maier, name: "Maier", date: "2027-03-01", candidate: true }, ["open", "held", "dropped", "notDone", "legalOpen"]]);
    assert.deepEqual(before.json.blocks.open.map((block) => block.title), ["Backend", "Kubernetes", "Threads"], "taught before the day and not held");
    assert.equal((await call("get", `${subject}/comparison?line=${maier}&from=2027-03-11`)).error?.key, "exam.errors.takeover.future");
    assert.deepEqual(await history(), [[null, null, "Standard", false]]);

    // The change from a day: refused days store nothing; the answer holds the counts and the board, with Undo.
    for (const [from, key] of [["2027-03-11", "exam.errors.takeover.future"], ["10.3.2027", "exam.errors.takeover.day"]]) {
      const refused = await call("put", `${subject}/line`, { lineId: maier, from });
      assert.deepEqual([refused.status, refused.error?.key], [400, key], from);
    }
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_line").get().n, 0);
    const changed = await call("put", `${subject}/line`, { lineId: maier, from: "2027-03-01" });
    const two = [[null, "2027-02-28", "Standard", true], ["2027-03-01", null, "Maier", false]];
    assert.deepEqual([changed.status, changed.json.followed, changed.json.followedLine.name, changed.json.counts.open, changed.json.subjects[0].follows.history.map((each) => [each.from, each.until, each.name, each.closed])], [200, true, "Maier", 3, two]);
    assert.ok(changed.undo);
    assert.equal((await call("get", `${subject}/comparison`)).json.change.candidate, false);
    // The semesters of the earlier line keep its bricks and are refused for every write; the one that runs is today's line's.
    const drawn = changed.json.subjects[0];
    assert.deepEqual([drawn.past.map((block) => [block.title, block.ofLine.name]), drawn.blocks.map((block) => block.title), drawn.open.map((block) => block.title)], [[["Backend", "Standard"], ["Kubernetes", "Standard"], ["Threads", "Standard"]], [], ["Backend", "Kubernetes", "Threads"]]);
    const into = await call("put", `${base}/blocks/${made.blocks.threads}`, { grade: 4, semester: 2 });
    assert.deepEqual([into.status, into.error?.key, into.error?.params?.date !== undefined], [409, "exam.errors.takeover.pastSemester", true]);
    assert.equal((await call("put", `${base}/blocks/${made.blocks.kubernetes}/competences`, { competenceId: made.competence, covered: false })).error?.key, "exam.errors.takeover.pastSemester");
    // A block of today's line is placed for the class in the semester that runs: open from the takeover no more than any other block.
    const placed = await call("put", `${base}/blocks/${made.blocks.threads}`, { grade: 5, semester: 2 });
    assert.deepEqual([placed.status, placed.json.subjects[0].blocks.map((block) => block.title)], [200, ["Threads"]]);
    assert.equal((await call("post", `/undo/${placed.undo}`)).status, 200);

    // Undo of the change, then again; the day is moved, with Undo, within its limits.
    assert.equal((await call("post", `/undo/${changed.undo}`)).status, 200);
    assert.deepEqual([await history(), db.prepare("SELECT COUNT(*) AS n FROM line WHERE name IS NULL").get().n], [[[null, null, "Standard", false]], 0]);
    await call("put", `${subject}/line`, { lineId: maier, from: "2027-03-01" });
    const moved = await call("put", `${subject}/line/from`, { from: "2027-03-08" });
    assert.deepEqual([moved.status, moved.json.from, moved.json.subjects[0].follows.history.map((each) => each.from)], [200, "2027-03-08", [null, "2027-03-08"]]);
    assert.ok(moved.undo);
    assert.equal((await call("put", `${subject}/line/from`, { from: "2027-03-11" })).error?.key, "exam.errors.takeover.future");
    // Taken back: the class follows the earlier line again and its copy is gone; a second time there is no change.
    const back = await call("delete", `${subject}/line/change`);
    assert.deepEqual([back.status, back.json.takenBack, back.json.follows.line.name, back.json.subjects[0].follows.history.length, db.prepare("SELECT COUNT(*) AS n FROM line WHERE name IS NULL").get().n], [200, true, "Standard", 1, 0]);
    assert.deepEqual((({ status, error }) => [status, error?.key])(await call("delete", `${subject}/line/change`)), [409, "exam.errors.takeover.noChange"]);
  });

  test("an admin changes every class; a teacher of another subject reads the comparison and changes nothing; who does not see the class and a student are refused", async () => {
    const made = school();
    const subject = `/classes/${made.a.id}/curriculum/subjects/${made.curriculum.id}`;
    const maier = (await call("post", `/curricula/${made.curriculum.id}/lines`, { name: "Maier", copyOf: made.line })).json.id;
    const writes = [
      ["put", `${subject}/line`, { lineId: maier, from: "2027-03-01" }],
      ["put", `${subject}/line/from`, { from: "2027-03-02" }],
      ["delete", `${subject}/line/change`, undefined],
    ];
    // Entered in 5ahif without a lesson in WMC there: reads, changes nothing.
    const other = as(people.otherTeacher);
    assert.equal((await call("get", `${subject}/comparison?line=${maier}`, undefined, other)).status, 200);
    for (const [method, url, body] of writes) {
      const answer = await call(method, url, body, other);
      assert.deepEqual([answer.status, answer.error?.key], [403, "exam.errors.classCurriculum.notYours"], `${method} ${url}`);
    }
    // A class the teacher does not see is not found; a student is refused everything.
    const foreign = `/classes/${made.b.id}/curriculum/subjects/${made.curriculum.id}`;
    assert.equal((await call("get", `${foreign}/comparison`)).status, 404);
    for (const [method, url, body] of writes) assert.equal((await call(method, url.replace(subject, foreign), body)).status, 404, `${method} ${url} of a class not seen`);
    for (const [method, url, body] of [["get", `${subject}/comparison`, undefined], ...writes]) assert.equal((await call(method, url, body, as(people.student))).status, 403, `${method} ${url} as a student`);
    assert.equal(db.prepare("SELECT (SELECT COUNT(*) FROM class_line) + (SELECT COUNT(*) FROM line WHERE name IS NULL) AS n").get().n, 0, "nothing was written");
    // A subject outside the programme.
    const pose = createCurriculum(db, { name: "POSE" });
    assert.equal((await call("get", `/classes/${made.a.id}/curriculum/subjects/${pose.id}/comparison`)).error?.key, "exam.errors.classCurriculum.noSubject");
    // An admin changes, moves and takes back in every class.
    const admin = as(people.admin);
    const statuses = [];
    for (const [method, url, body] of writes) statuses.push((await call(method, url.replace(subject, foreign), body, admin)).status);
    assert.deepEqual(statuses, [200, 200, 200]);
  });
});

describe("offered blocks and what a line and a class take and leave (subject-blocks)", () => {
  test("every teacher adds, changes and removes an offered block; the school's standard and the way into and out of it are an admin's; a student is refused", async () => {
    const made = school();
    const admin = as(people.admin);
    const other = as(people.otherTeacher);
    const student = as(people.student);
    const blocksUrl = `/curricula/${made.curriculum.id}/blocks`;
    const added = await call("post", blocksUrl, { grade: 4, semester: 1, title: "Podman", offered: true });
    assert.equal(added.status, 200);
    const podman = added.json.blocks.find((block) => block.title === "Podman");
    assert.deepEqual([podman.offered, podman.used], [true, false]);
    assert.equal((await call("post", blocksUrl, { grade: 4, semester: 1, title: "OAuth" })).error?.key, "exam.errors.subjectBlocks.standardNew");
    assert.equal((await call("post", blocksUrl, { grade: 4, semester: 1, title: "Bun", offered: true }, student)).status, 403);
    // Another teacher renames and moves the offer; neither changes a block of the school's standard.
    assert.equal((await call("patch", `/curriculum-blocks/${podman.id}`, { title: "Podman 5" }, other)).status, 200);
    assert.equal((await call("put", `/curriculum-blocks/${podman.id}/move`, { grade: 4, semester: 2 })).status, 200);
    for (const [method, url, body] of [["patch", `/curriculum-blocks/${made.blocks.kubernetes}`, { title: "K8s" }], ["put", `/curriculum-blocks/${made.blocks.kubernetes}/move`, { semester: 1 }], ["delete", `/curriculum-blocks/${made.blocks.kubernetes}`]]) {
      const refused = await call(method, url, body);
      assert.deepEqual([refused.status, refused.error?.key], [403, "exam.errors.subjectBlocks.standard"], `${method} ${url} as a teacher`);
      assert.equal((await call(method, url, body, student)).status, 403, `${method} ${url} as a student`);
    }
    assert.equal((await call("patch", `/curriculum-blocks/${podman.id}`, { title: "Nope" }, student)).status, 403);
    assert.deepEqual(getCurriculum(db, made.curriculum.id).blocks.map((block) => [block.title, block.grade, block.semester, block.offered]), [["Backend", 4, 1, false], ["Kubernetes", 4, 2, false], ["Podman 5", 4, 2, true], ["Threads", 5, 1, false]]);

    // Into the school's standard and out of it: an admin's, out of it with the preview first.
    assert.equal((await call("put", `/curriculum-blocks/${podman.id}/offered`, { offered: false })).status, 403);
    assert.equal((await call("put", `/curriculum-blocks/${made.blocks.backend}/offered`, { offered: true, confirm: true })).status, 403);
    const into = await call("put", `/curriculum-blocks/${podman.id}/offered`, { offered: false }, admin);
    assert.deepEqual([into.status, into.json.changed, into.json.offered], [200, true, false]);
    const asked = await call("put", `/curriculum-blocks/${podman.id}/offered`, { offered: true }, admin);
    assert.deepEqual([asked.json.changed, asked.json.stops.lines.map((line) => [line.name, line.classes.map((klass) => klass.name)])], [false, [["Standard", ["5ahif", "5bhif"]]]]);
    assert.equal(getCurriculum(db, made.curriculum.id).blocks.find((block) => block.id === podman.id).offered, false);
    assert.deepEqual((await call("get", `/curriculum-blocks/${podman.id}/layers`)).json.stops.lines.map((line) => line.name), ["Standard"]);
    assert.equal((await call("get", `/curriculum-blocks/${podman.id}/layers`, undefined, student)).status, 403);
    const out = await call("put", `/curriculum-blocks/${podman.id}/offered`, { offered: true, confirm: true }, admin);
    assert.deepEqual([out.json.changed, out.json.offered], [true, true]);
    // On the school's board an admin drags an offer into a semester: it is a block of the standard there.
    const dragged = await call("put", `/programmes/${made.programme}/blocks/${podman.id}`, { grade: 5, semester: 1 }, admin);
    assert.deepEqual([dragged.json.standard, dragged.json.placed], [true, "5 WS"]);
    assert.deepEqual(dragged.json.subjects[0].blocks.map((block) => block.title), ["Backend", "Kubernetes", "Threads", "Podman 5"]);
    assert.equal((await call("put", `/programmes/${made.programme}/blocks/${podman.id}`, { grade: 5, semester: 1 })).status, 403);
    // A teacher removes an offer with Undo.
    const bun = (await call("post", blocksUrl, { grade: 4, semester: 1, title: "Bun", offered: true }, other)).json.blocks.find((block) => block.title === "Bun");
    const removed = await call("delete", `/curriculum-blocks/${bun.id}`);
    assert.equal(removed.status, 200);
    assert.ok(removed.undo);
    assert.equal((await call("post", `/undo/${removed.undo}`)).status, 200);
    assert.equal(getCurriculum(db, made.curriculum.id).blocks.some((block) => block.id === bun.id && block.offered), true);
  });

  test("a line's owner takes an offer, gives it back and leaves a block out, each with Undo and with what is missing; anybody else and a student are refused", async () => {
    const made = school();
    const admin = as(people.admin);
    const podman = (await call("post", `/curricula/${made.curriculum.id}/blocks`, { grade: 4, semester: 1, title: "Podman", offered: true })).json.blocks.find((block) => block.title === "Podman").id;
    const mine = (await call("post", `/curricula/${made.curriculum.id}/lines`, { name: "Dent", copyOf: made.line })).json.id;
    const base = `/programmes/${made.programme}/lines/${mine}`;
    const wmc = (answer) => answer.json.subjects[0];
    // The tray of the line's board holds the offer; the school's board shows it for reading.
    const shown = await call("get", `${base}/board`);
    assert.deepEqual([wmc(shown).offers.map((block) => [block.title, block.grade, block.semester, block.offered, block.used]), wmc(shown).left, shown.json.states.unused], [[["Podman", 4, 1, true, false]], [], []]);
    assert.deepEqual(wmc(await call("get", `/programmes/${made.programme}/board`)).offers.map((block) => block.title), ["Podman"]);

    // Taken where it is meant for, then in a place of the owner's choice.
    const taken = await call("put", `${base}/blocks/${podman}/use`, { use: true });
    assert.deepEqual([taken.status, taken.json.placed, taken.json.used, taken.json.offered, taken.json.missing, wmc(taken).offers], [200, "4 WS", true, true, [], []]);
    assert.deepEqual(wmc(taken).blocks.map((block) => [block.title, block.offered]), [["Backend", false], ["Podman", true], ["Kubernetes", false], ["Threads", false]]);
    assert.equal((await call("post", `/undo/${taken.undo}`)).status, 200);
    assert.deepEqual(wmc(await call("get", `${base}/board`)).offers.map((block) => block.title), ["Podman"]);
    const placed = await call("put", `${base}/blocks/${podman}/use`, { use: true, grade: 5, semester: 1 });
    assert.deepEqual([placed.json.placed, wmc(placed).blocks.find((block) => block.id === podman).grade], ["5 WS", 5]);
    // A taken offer is not removed, and the refusal names who takes it.
    const kept = await call("delete", `/curriculum-blocks/${podman}`);
    assert.deepEqual([kept.status, kept.error?.key, kept.error?.params?.names], [409, "exam.errors.subjectBlocks.taken", "Dent"]);
    assert.deepEqual((await call("get", `/curriculum-blocks/${podman}/layers`)).json.takes, { lines: [{ id: mine, name: "Dent" }], classes: [] });
    const given = await call("put", `${base}/blocks/${podman}/use`, { use: false });
    assert.deepEqual([given.json.used, wmc(given).offers.map((block) => block.title)], [false, ["Podman"]]);

    // Leaving Kubernetes out: its mark, the competence missing by it, and Undo.
    const left = await call("put", `${base}/blocks/${made.blocks.kubernetes}/use`, { use: false });
    assert.deepEqual([left.json.used, left.json.missing.map((each) => [each.label, each.name, each.blocks.map((block) => [block.title, block.reason])])], [false, [["4.1.1", "Kubernetes betreiben", [["Kubernetes", "left"]]]]]);
    assert.deepEqual([wmc(left).blocks.map((block) => block.title), wmc(left).left.map((block) => [block.title, block.school])], [["Backend", "Threads"], [["Kubernetes", { grade: 4, semester: 2 }]]]);
    assert.deepEqual(wmc(left).competences.map((each) => [each.name, each.missing, each.missingBlocks.map((block) => block.title)]), [["Kubernetes betreiben", true, ["Kubernetes"]]]);
    assert.equal((await call("post", `/undo/${left.undo}`)).status, 200);
    assert.deepEqual(wmc(await call("get", `${base}/board`)).left, []);
    const again = await call("put", `${base}/blocks/${made.blocks.kubernetes}/use`, { use: false });
    const back = await call("put", `${base}/blocks/${made.blocks.kubernetes}/use`, { use: true });
    assert.deepEqual([again.json.used, back.json.used, wmc(back).left], [false, true, []]);
    assert.equal((await call("put", `${base}/blocks/${podman}/use`, {})).error?.key, "exam.errors.subjectBlocks.use");

    // Not the line's owner, a student, and the line without owners: refused; an admin changes every line.
    for (const who of [as(people.otherTeacher), as(people.student)]) assert.equal((await call("put", `${base}/blocks/${podman}/use`, { use: true }, who)).status, 403);
    const standard = `/programmes/${made.programme}/lines/${made.line}`;
    assert.equal((await call("put", `${standard}/blocks/${podman}/use`, { use: true })).status, 403);
    assert.equal((await call("put", `${standard}/blocks/${podman}/use`, { use: true }, admin)).json.used, true);
    assert.equal((await call("get", `${base}/board`)).json.subjects[0].offers.length, 1, "what Standard takes is not Dent's");
  });

  test("the teacher of the subject in a class takes and leaves for the class, which cuts it loose; Undo lets it follow again; a colleague without the subject and a student are refused", async () => {
    const made = school();
    const podman = (await call("post", `/curricula/${made.curriculum.id}/blocks`, { grade: 5, semester: 1, title: "Podman", offered: true })).json.blocks.find((block) => block.title === "Podman").id;
    const base = `/classes/${made.a.id}/curriculum`;
    const wmc = (answer) => answer.json.subjects[0];
    const left = await call("put", `${base}/blocks/${made.blocks.threads}/use`, { use: false });
    assert.deepEqual([left.status, left.json.used, left.json.cut, wmc(left).follows.own, wmc(left).left.map((block) => block.title)], [200, false, { id: made.line, name: "Standard" }, true, ["Threads"]]);
    assert.equal((await call("post", `/undo/${left.undo}`)).status, 200);
    const followed = await call("get", base);
    assert.deepEqual([wmc(followed).follows.own, wmc(followed).follows.line.name, wmc(followed).left], [false, "Standard", []]);
    const taken = await call("put", `${base}/blocks/${podman}/use`, { use: true });
    assert.deepEqual([taken.json.used, taken.json.placed, taken.json.cut?.name, wmc(taken).blocks.some((block) => block.id === podman && block.offered)], [true, "5 WS", "Standard", true]);
    // The other class, which follows Standard, is untouched.
    assert.deepEqual(wmc(await call("get", `/classes/${made.b.id}/curriculum`, undefined, as(people.otherTeacher))).offers.map((block) => block.title), ["Podman"]);
    // Its lesson log names the block the class does not use.
    const own = await call("put", `${base}/blocks/${made.blocks.threads}/use`, { use: false });
    assert.equal(own.json.cut, undefined, "planned for itself already");
    const log = await tool("get_lesson_log", { courseId: made.a.courseId });
    assert.deepEqual(log.unused.map((each) => [each.title, each.reason]), [["Threads", "left"]]);
    assert.equal((await call("put", `${base}/blocks/${podman}/use`, { use: false }, as(people.otherTeacher))).status, 403);
    assert.equal((await call("put", `${base}/blocks/${podman}/use`, { use: false }, as(people.student))).status, 403);
    assert.equal((await call("put", `/classes/${made.b.id}/curriculum/blocks/${podman}/use`, { use: true })).status, 404, "a class the teacher does not see");
  });
});

describe("offers among the pages of a block, and what a line and a class take and leave of them (block-page-offers)", () => {
  /** The pages of `Backend` as an answer tells them: `[name, offered, used, reason]`. */
  const told = (answer, blockId) => answer.json.blocks.find((block) => block.id === blockId).items.map((item) => [item.name, item.offered, item.used, item.reason ?? null]);

  test("every teacher adds an offer and changes what an item is, with Undo; added while the page shows one's own line, that line takes it; a student is refused", async () => {
    const made = school();
    const { backend } = made.blocks;
    const grade = { view: "grade 4" };
    // A colleague's offer: no line uses it. The reads of the curriculum and of a grade carry it.
    const added = await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "page", path: pages.more }], offered: true }, { ...grade, line: made.line });
    assert.deepEqual([added.status, added.json.took, told(added, backend)], [200, undefined, [["REST", false, true, null], ["More", true, false, "notTaken"]]], "Standard is not the teacher's to change, so nobody takes it");
    assert.ok(added.undo);
    assert.deepEqual(told(await call("get", `/curricula/${made.curriculum.id}?grade=4&line=${made.line}`), backend)[1], ["More", true, false, "notTaken"]);
    assert.deepEqual(told(await call("get", `/curricula/${made.curriculum.id}`), backend)[1], ["More", true, false, "notTaken"]);
    assert.equal((await call("post", `/undo/${added.undo}`)).status, 200);
    assert.equal(told(await call("get", `/curricula/${made.curriculum.id}`), backend).length, 1);

    // Added while the page shows the teacher's own line: that line takes it at once, and Undo takes both back.
    const mine = (await call("post", `/curricula/${made.curriculum.id}/lines`, { name: "Dent", copyOf: made.line })).json.id;
    const taken = await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "page", path: pages.more }], offered: true }, { ...grade, line: mine });
    assert.deepEqual([taken.json.took, told(taken, backend)[1]], [{ id: mine, name: "Dent" }, ["More", true, true, null]]);
    assert.deepEqual(told(await call("get", `/curricula/${made.curriculum.id}?line=${made.line}`), backend)[1], ["More", true, false, "notTaken"], "Standard does not use it");
    assert.equal((await call("post", `/undo/${taken.undo}`)).status, 200);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line_item_use").get().n, 0);
    const again = await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "page", path: pages.more }], offered: true }, { ...grade, line: mine });
    const more = again.json.blocks.find((block) => block.id === backend).items[1].id;

    // Into the standard and out of it: every teacher's, with Undo; out of it names who used the page.
    const other = as(people.otherTeacher);
    const into = await call("patch", `/curriculum-items/${more}`, { offered: false }, { ...other, ...grade, line: made.line });
    assert.deepEqual([into.status, into.json.changed, into.json.stops, told(into, backend)[1]], [200, true, { lines: [], classes: [] }, ["More", false, true, null]]);
    const out = await call("patch", `/curriculum-items/${more}`, { offered: true }, { ...other, ...grade, line: made.line });
    assert.deepEqual([out.json.changed, out.json.stops.lines.map((line) => line.name), told(out, backend)[1]], [true, ["Dent", "Standard"], ["More", true, false, "notTaken"]]);
    assert.equal((await call("post", `/undo/${out.undo}`, undefined, other)).status, 200);
    assert.deepEqual(told(await call("get", `/curricula/${made.curriculum.id}?line=${mine}`), backend)[1], ["More", false, true, null]);
    assert.equal((await call("patch", `/curriculum-items/${more}`, { offered: "yes" })).error?.key, "exam.errors.pageOffers.offered");
    assert.equal((await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "text", text: "Recap", offered: true }] })).error?.key, "exam.errors.pageOffers.kind");

    // A student changes nothing.
    const student = as(people.student);
    assert.equal((await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "page", path: pages.more }], offered: true }, student)).status, 403);
    assert.equal((await call("patch", `/curriculum-items/${more}`, { offered: true }, student)).status, 403);
    assert.equal((await call("put", `/curriculum-blocks/${backend}/use`, { items: [{ path: pages.more }], use: false }, { ...student, line: mine })).status, 403);
    assert.deepEqual(told(await call("get", `/curricula/${made.curriculum.id}?line=${mine}`), backend)[1], ["More", false, true, null]);
  });

  test("a line's owner and an admin take and leave pages for the line, all or nothing and with Undo; a teacher who is not an owner is refused with the owners' names", async () => {
    const made = school();
    const { backend } = made.blocks;
    const mine = (await call("post", `/curricula/${made.curriculum.id}/lines`, { name: "Dent", copyOf: made.line })).json.id;
    await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "page", path: pages.more }], offered: true });
    const use = (items, value, options = { line: mine }) => call("put", `/curriculum-blocks/${backend}/use`, { items, use: value }, options);

    const taken = await use([{ path: pages.more }], true);
    assert.deepEqual([taken.status, taken.json.items, told(taken, backend)], [200, [{ path: pages.more, setupId: null, offered: true, used: true, reason: null }], [["REST", false, true, null], ["More", true, true, null]]]);
    assert.equal((await call("post", `/undo/${taken.undo}`)).status, 200);
    const left = await use([{ path: pages.rest }], false);
    assert.deepEqual(told(left, backend), [["REST", false, false, "left"], ["More", true, false, "notTaken"]]);
    const back = await use([{ path: pages.rest }], true);
    assert.deepEqual(told(back, backend)[0], ["REST", false, true, null]);
    // A page of another block: nothing is stored, and the refusal names it.
    const stranger = await use([{ path: pages.more }, { path: pages.k8s }], true);
    assert.deepEqual([stranger.status, stranger.error?.key, stranger.error?.params?.page], [404, "exam.errors.pageOffers.notInBlock", "Kubernetes"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line_item_use").get().n, 0);
    assert.equal((await use([{ path: pages.more }], undefined)).error?.key, "exam.errors.pageOffers.use");

    // Not the owner: refused, naming the owners; without a line the school's standard holds no choice; an admin changes every line.
    const refused = await use([{ path: pages.more }], true, { ...as(people.otherTeacher), line: mine });
    assert.deepEqual([refused.status, refused.error?.key, refused.error?.owners?.map((owner) => owner.username)], [403, "exam.errors.lines.notYours", ["tdent"]]);
    assert.equal((await use([{ path: pages.more }], true, { line: made.line })).status, 403, "Standard has no owner");
    assert.equal((await use([{ path: pages.more }], true, {})).error?.key, "exam.errors.lines.schoolHoldsNone");
    const byAdmin = await use([{ path: pages.more }], true, { ...as(people.admin), line: made.line });
    assert.deepEqual([byAdmin.status, told(byAdmin, backend)[1]], [200, ["More", true, true, null]]);
  });

  test("the teacher of the subject in a class takes and leaves for the class, which cuts it loose; the page opened for the course names the class; a colleague without the subject and a student are refused", async () => {
    const made = school();
    const backend = made.blocks.threads;
    await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "page", path: pages.more }], offered: true });
    // Opened for the course, the page of the grade shows the line the class follows and names the class.
    const opened = await call("get", `/curricula/${made.curriculum.id}?grade=5&course=${made.a.courseId}`);
    assert.deepEqual([opened.json.line.name, opened.json.line.may, opened.json.forClass], ["Standard", false, { id: made.a.id, name: "5ahif", follows: true, may: true }]);
    assert.equal((await call("get", `/curricula/${made.curriculum.id}?grade=5&course=${made.a.courseId}`, undefined, as(people.otherTeacher))).json.forClass.may, false, "entered in the class without a lesson in the subject");
    assert.equal((await call("get", `/curricula/${made.curriculum.id}?grade=5`)).json.forClass, undefined);

    const base = `/classes/${made.a.id}/curriculum/blocks/${backend}/pages`;
    const left = await call("put", base, { items: [{ path: pages.threads }], use: false });
    assert.deepEqual([left.status, left.json.cut, left.json.items], [200, { id: made.line, name: "Standard" }, [{ path: pages.threads, setupId: null, offered: false, used: false, reason: "left" }]]);
    const own = left.json.lineId;
    assert.notEqual(own, made.line);
    assert.deepEqual(told(await call("get", `/curricula/${made.curriculum.id}?line=${own}`), backend), [["Threads", false, false, "left"], ["More", true, false, "notTaken"]]);
    assert.deepEqual(told(await call("get", `/curricula/${made.curriculum.id}?line=${made.line}`), backend)[0], ["Threads", false, true, null], "Standard is unchanged");
    // The lesson log of the class's course carries what it does not use.
    assert.deepEqual((await call("get", `/courses/${made.a.courseId}/plan`)).json.unusedItems.map((item) => [item.path, item.reason]), [[pages.threads, "left"], [pages.more, "notTaken"]]);
    // Opened for the course again, it shows the class's own copy, which the teacher changes as a line.
    const copy = await call("get", `/curricula/${made.curriculum.id}?grade=5&course=${made.a.courseId}`);
    assert.deepEqual([copy.json.line.id, copy.json.line.own, copy.json.line.may, copy.json.forClass.follows], [own, true, true, false]);
    // Undo of the change that cut it loose: the class follows Standard again.
    assert.equal((await call("post", `/undo/${left.undo}`)).status, 200);
    assert.equal((await call("get", `/curricula/${made.curriculum.id}?grade=5&course=${made.a.courseId}`)).json.line.name, "Standard");
    const taken = await call("put", base, { items: [{ path: pages.more }], use: true });
    assert.deepEqual([taken.json.cut?.name, taken.json.items[0].used], ["Standard", true]);
    assert.equal((await call("put", base, { items: [{ path: pages.more }], use: false })).json.cut, undefined, "planned for itself already");

    assert.equal((await call("put", base, { items: [{ path: pages.more }], use: true }, as(people.otherTeacher))).status, 403);
    assert.equal((await call("put", base, { items: [{ path: pages.more }], use: true }, as(people.student))).status, 403);
    assert.equal((await call("put", `/classes/${made.b.id}/curriculum/blocks/${backend}/pages`, { items: [{ path: pages.more }], use: true })).status, 404, "a class the teacher does not see");
    assert.equal((await call("put", `/classes/${made.b.id}/curriculum/blocks/${backend}/pages`, { items: [{ path: pages.more }], use: true }, as(people.admin))).status, 200, "an admin changes every class");
  });
});

describe("offered blocks over MCP (mcp-planning-tools)", () => {
  test("create_block, update_block and delete_block are every teacher's for an offer; `offered` and the standard are an admin's; `use` takes and leaves; the reads tell it", async () => {
    const made = school();
    const id = made.curriculum.id;
    const created = await tool("create_block", { curriculumId: id, title: "Podman", grade: 4, semester: 1 });
    assert.deepEqual(created.block, { id: created.block.id, title: "Podman", grade: 4, semester: 1, offered: true });
    const podman = created.block.id;
    assert.match((await tool("create_block", { curriculumId: id, title: "Bun", grade: 4, semester: 1 }, people.student)).refused, /Forbidden/);
    const renamed = await tool("update_block", { blockId: podman, title: "Podman 5", semester: 2 }, people.otherTeacher);
    assert.deepEqual(renamed.block, { id: podman, title: "Podman 5", grade: 4, semester: 2, offered: true });
    assert.match((await tool("update_block", { blockId: made.blocks.backend, title: "Anders" })).refused, /administration/i);
    assert.match((await tool("update_block", { blockId: podman, offered: false })).refused, /administration/i);
    assert.match((await tool("delete_block", { blockId: made.blocks.backend })).refused, /administration/i);

    // The reads: the curriculum names the offer, the board of a line its tray.
    const read = await tool("get_curriculum", { curriculumId: id });
    assert.deepEqual(read.blocks.map((block) => [block.title, block.offered, block.used]), [["Backend", false, true], ["Kubernetes", false, true], ["Podman 5", true, false], ["Threads", false, true]]);
    assert.deepEqual(read.missing, []);
    const mine = (await tool("create_line", { curriculumId: id, name: "Dent", copyOf: made.line })).id;
    assert.ok(mine, "a line of the teacher's own");
    const taken = await tool("set_line_block", { lineId: mine, blockId: podman, use: true, grade: 5, semester: 1 });
    assert.deepEqual([taken.block.label, taken.block.offered, taken.used, taken.missing, taken.openNeeds], ["5 WS", true, true, [], []]);
    const left = await tool("set_line_block", { lineId: mine, blockId: made.blocks.kubernetes, use: false });
    assert.deepEqual([left.used, left.missing.map((each) => [each.label, each.blocks.map((block) => [block.title, block.reason])])], [false, [["4.1.1", [["Kubernetes", "left"]]]]]);
    const board = await tool("get_class_curriculum", { programmeId: made.programme, lineId: mine, curriculumId: id });
    const wmc = board.subjects.find((subject) => subject.curriculumId === id);
    assert.deepEqual([wmc.blocks.map((block) => block.title), wmc.left.map((block) => block.title), wmc.offers.map((block) => block.title)], [["Backend", "Threads", "Podman 5"], ["Kubernetes"], []]);
    assert.deepEqual(wmc.missing.map((each) => [each.label, each.name]), [["4.1.1", "Kubernetes betreiben"]]);
    const ofLine = await tool("get_curriculum", { curriculumId: id, lineId: mine });
    assert.deepEqual(ofLine.blocks.filter((block) => block.title !== "Backend" && block.title !== "Threads").map((block) => [block.title, block.used, block.left, block.taken, block.place ?? null]), [["Kubernetes", false, true, false, null], ["Podman 5", true, false, true, { grade: 5, semester: 1 }]]);
    assert.deepEqual(ofLine.missing.map((each) => each.label), ["4.1.1"]);
    assert.match((await tool("set_line_block", { lineId: mine, blockId: podman, use: false }, people.otherTeacher)).refused, /owners|Forbidden/i);

    // A taken offer is not deleted; given back it is.
    assert.match((await tool("delete_block", { blockId: podman })).refused, /Dent/);
    await tool("set_line_block", { lineId: mine, blockId: podman, use: false });
    // For a class: the teacher of the subject, and it cuts the class loose.
    const forClass = await tool("set_class_block", { classId: made.a.id, blockId: podman, use: true });
    assert.deepEqual([forClass.used, forClass.cutLoose], [true, { from: { id: made.line, name: "Standard" } }]);
    assert.match((await tool("set_class_block", { classId: made.a.id, blockId: podman, use: false }, people.otherTeacher)).refused, /do not teach/);
    await tool("set_class_block", { classId: made.a.id, blockId: podman, use: false });

    // Out of the standard: the preview, then the confirmation; an admin's alone.
    assert.match((await tool("update_block", { blockId: made.blocks.threads, offered: true, confirm: true })).refused, /administration/i);
    const asked = await tool("update_block", { blockId: made.blocks.threads, offered: true }, people.admin);
    assert.deepEqual([asked.changed, asked.block.offered, asked.stops.lines.map((line) => line.name).sort(), asked.stops.classes.map((klass) => klass.name)], [false, false, ["Dent", "Standard"], ["5ahif"]]);
    const done = await tool("update_block", { blockId: made.blocks.threads, offered: true, confirm: true }, people.admin);
    assert.deepEqual([done.changed, done.block.offered], [true, true]);
    const into = await tool("update_block", { blockId: made.blocks.threads, offered: false }, people.admin);
    assert.deepEqual([into.changed, into.block.offered], [true, false]);
    const gone = await tool("delete_block", { blockId: podman }, people.otherTeacher);
    assert.deepEqual([gone.deleted, gone.title], [podman, "Podman 5"]);
  });

  test("set_curriculum carries `offered`: a teacher adds and removes offers with it and changes nothing of the standard; an admin changes both", async () => {
    const made = school();
    const id = made.curriculum.id;
    const blocksOf = async () => (await tool("get_curriculum", { curriculumId: id })).blocks.map((block) => ({ title: block.title, grade: block.grade, semester: block.semester, offered: block.offered, items: block.items.map((item) => ({ kind: "page", path: item.path })) }));
    const write = async (blocks, who = people.teacher) => tool("set_curriculum", { curriculumId: id, name: "WMC", fullName: "Web- und Mobile-Computing", blocks }, who);
    const added = await write([...(await blocksOf()), { title: "Podman", grade: 4, semester: 1, offered: true, items: [{ kind: "page", path: pages.more }] }]);
    assert.ok(!added.refused, JSON.stringify(added.error?.problems ?? added.error?.cause?.problems ?? added.refused));
    assert.deepEqual((await blocksOf()).map((block) => [block.title, block.offered, block.items.length]), [["Backend", false, 1], ["Podman", true, 1], ["Kubernetes", false, 1], ["Threads", false, 1]]);
    assert.match((await write((await blocksOf()).map((block) => (block.title === "Backend" ? { ...block, offered: true } : block)))).refused ?? "", /administration/i);
    assert.match((await write([...(await blocksOf()), { title: "OAuth", grade: 4, semester: 1, items: [] }])).refused ?? "", /administration/i);
    const removed = await write((await blocksOf()).filter((block) => block.title !== "Podman"));
    assert.ok(!removed.refused, removed.refused);
    assert.deepEqual((await blocksOf()).map((block) => block.title), ["Backend", "Kubernetes", "Threads"]);
    const byAdmin = await write([...(await blocksOf()).map((block) => (block.title === "Threads" ? { ...block, offered: true } : block)), { title: "OAuth", grade: 4, semester: 1, items: [] }], people.admin);
    assert.ok(!byAdmin.refused, byAdmin.refused);
    assert.deepEqual((await blocksOf()).map((block) => [block.title, block.offered]), [["Backend", false], ["OAuth", false], ["Kubernetes", false], ["Threads", true]]);
  });
});

describe("programmes and a class's curriculum over MCP (mcp-planning-tools)", () => {
  test("programmes are read by every teacher and written by an admin alone", async () => {
    const made = school();
    assert.deepEqual((await tool("list_programmes")).programmes.map((each) => [each.name, each.code]), [["Informatik", "hif"]]);
    const read = await tool("get_programme", { programmeId: made.programme });
    assert.deepEqual(read.subjects.map((subject) => [subject.name, subject.lessons]), [["WMC", [0, 0, 0, 3, 3]]]);
    const input = { name: "Elektronik", code: "hel", subjects: [{ curriculumId: made.curriculum.id, lessons: [0, 0, 2, 0, 0] }] };
    assert.match((await tool("set_programme", input)).refused, /Forbidden/);
    assert.match((await tool("delete_programme", { programmeId: made.programme })).refused, /Forbidden/);
    assert.match((await tool("list_programmes", {}, people.student)).refused, /Forbidden/);
    const created = await tool("set_programme", input, people.admin);
    assert.deepEqual([created.name, created.code, created.subjects.length], ["Elektronik", "hel", 1]);
    const again = await tool("set_programme", { ...input, programmeId: created.id, subjects: [{ curriculumId: made.curriculum.id, lessons: [0, 0, 0, 0, 0] }] }, people.admin);
    assert.match(again.refused, /at least one grade|notTaught/);
    assert.ok(!(await tool("delete_programme", { programmeId: created.id }, people.admin)).refused);
    assert.deepEqual((await tool("list_programmes")).programmes.map((each) => each.code), ["hif"]);
  });

  test("a class's curriculum is read and written by who teaches the subject there; semesters are told as `5 WS`; needs are an admin's", async () => {
    const made = school();
    const read = await tool("get_class_curriculum", { classId: made.a.id, curriculumId: made.curriculum.id });
    assert.ok(!read.refused, read.refused);
    const told = JSON.stringify(read);
    assert.match(told, /"4 SS"/);
    assert.doesNotMatch(told, /"4\.2"|"5\.1"(?!\.)/);
    const moved = await tool("set_class_block", { classId: made.a.id, blockId: made.blocks.kubernetes, grade: 5, semester: 1 });
    assert.deepEqual([moved.block.label, moved.block.school.label, moved.block.moved], ["5 WS", "4 SS", true]);
    // The lesson log names the block the class moved in, and where the board is.
    const log = await tool("get_lesson_log", { courseId: made.a.courseId });
    assert.deepEqual(log.movedIn.map((each) => each.blockId), [made.blocks.kubernetes]);
    assert.equal(log.classBoard.classId, made.a.id);
    assert.equal(log.takenIn, undefined);
    // The first write for the class cut it loose from the line it followed; the next one cuts nothing.
    assert.deepEqual(moved.cutLoose, { from: { id: made.line, name: "Standard" } });
    const back = await tool("set_class_block", { classId: made.a.id, blockId: made.blocks.kubernetes, school: true });
    assert.deepEqual([back.block.label, back.block.moved], ["4 SS", false]);
    assert.match((await tool("set_class_block", { classId: made.a.id, blockId: made.blocks.kubernetes, grade: 2, semester: 1 })).refused, /lessons/);

    // The class's competences are written as a whole for the class alone: it is cut loose from its line, which stays.
    const layer = await tool("set_competences", { classId: made.a.id, curriculumId: made.curriculum.id, competences: [{ id: made.competence, name: "Kubernetes und Helm", legalId: made.legal }, { name: "Helm Charts schreiben", legalId: made.legal }] });
    assert.ok(!layer.refused, layer.refused);
    assert.deepEqual([layer.line.class, layer.line.copiedFrom.name, layer.cutLoose, layer.competences.map((each) => [each.label, each.name, each.changed ?? false, each.own ?? false])], ["5ahif", "Standard", false, [["4.1.1", "Kubernetes und Helm", true, false], ["4.1.2", "Helm Charts schreiben", false, true]]]);
    assert.deepEqual(getCurriculum(db, made.curriculum.id, null, { lineId: made.line }).competences.map((each) => each.name), ["Kubernetes betreiben"]);
    // The way back is told first and made with `confirm`.
    const wayBack = await tool("set_class_line", { classId: made.a.id, curriculumId: made.curriculum.id, lineId: made.line });
    assert.deepEqual([wayBack.followed, wayBack.loses.competences.map((each) => each.name)], [false, ["Helm Charts schreiben"]]);
    const followed = await tool("set_class_line", { classId: made.a.id, curriculumId: made.curriculum.id, lineId: made.line, confirm: true });
    assert.deepEqual([followed.followed, followed.line.name], [true, "Standard"]);

    // The colleague without a lesson in the subject, a class the teacher does not see, a student.
    assert.match((await tool("set_class_block", { classId: made.a.id, blockId: made.blocks.kubernetes, grade: 5, semester: 1 }, people.otherTeacher)).refused, /do not teach/);
    assert.match((await tool("set_competences", { classId: made.a.id, curriculumId: made.curriculum.id, competences: [] }, people.otherTeacher)).refused, /do not teach/);
    assert.match((await tool("set_class_line", { classId: made.a.id, curriculumId: made.curriculum.id, lineId: made.line }, people.otherTeacher)).refused, /do not teach/);
    assert.ok((await tool("get_class_curriculum", { classId: made.b.id })).refused);
    assert.ok((await tool("set_class_block", { classId: made.b.id, blockId: made.blocks.kubernetes, grade: 5, semester: 1 })).refused);
    assert.match((await tool("get_class_curriculum", { classId: made.a.id }, people.student)).refused, /Forbidden/);

    assert.match((await tool("set_block_needs", { blockId: made.blocks.kubernetes, needs: [made.blocks.backend] })).refused, /Forbidden/);
    const needs = await tool("set_block_needs", { blockId: made.blocks.kubernetes, needs: [made.blocks.backend] }, people.admin);
    assert.deepEqual(needs.needs.map((each) => each.blockId), [made.blocks.backend]);
    assert.match((await tool("set_block_needs", { blockId: made.blocks.backend, needs: [made.blocks.kubernetes] }, people.admin)).refused, /circle/);
    assert.equal(examTools(db, { periods }).some((each) => each.name === "set_course_blocks"), false);
  });

  test("set_curriculum: a teacher changes the items of an existing curriculum and nothing of its frame; the frame tools are an admin's", async () => {
    const made = school();
    const stored = await tool("get_curriculum", { curriculumId: made.curriculum.id });
    assert.equal(stored.fullName, "Web- und Mobile-Computing");
    const blocksOf = (change = (block) => block) => stored.blocks.map((block) => change({ title: block.title, grade: block.grade, semester: block.semester, items: block.items.map((item) => ({ kind: "page", path: item.path })) }));
    // Items alone: accepted.
    const filled = await tool("set_curriculum", { curriculumId: made.curriculum.id, name: "WMC", fullName: "Web- und Mobile-Computing", blocks: blocksOf((block) => (block.title === "Backend" ? { ...block, items: [...block.items, { kind: "page", path: pages.more }] } : block)) });
    assert.ok(!filled.refused, JSON.stringify(filled.error?.problems ?? filled.error?.cause?.problems ?? filled.refused));
    assert.equal(getCurriculum(db, made.curriculum.id).blocks.find((block) => block.title === "Backend").items.length, 2);
    // Each part of the frame: refused, and nothing written.
    const before = JSON.stringify(getCurriculum(db, made.curriculum.id));
    const refusals = [
      { curriculumId: made.curriculum.id, name: "WMC neu", blocks: blocksOf() },
      { curriculumId: made.curriculum.id, name: "WMC", fullName: "Anders", blocks: blocksOf() },
      { curriculumId: made.curriculum.id, name: "WMC", blocks: blocksOf().slice(1) },
      { curriculumId: made.curriculum.id, name: "WMC", blocks: blocksOf((block) => (block.title === "Backend" ? { ...block, title: "Anders" } : block)) },
      { curriculumId: made.curriculum.id, name: "WMC", blocks: blocksOf((block) => (block.title === "Backend" ? { ...block, semester: 2 } : block)) },
      { name: "POSE", blocks: [] },
    ];
    for (const input of refusals) assert.match((await tool("set_curriculum", input)).refused ?? "", /administration/i, JSON.stringify(input).slice(0, 80));
    assert.equal(JSON.stringify(getCurriculum(db, made.curriculum.id)), before);
    for (const [name, args] of [["set_legal_competences", { curriculumId: made.curriculum.id, legalCompetences: [] }], ["delete_curriculum", { curriculumId: made.curriculum.id }], ["set_default_line", { curriculumId: made.curriculum.id, lineId: made.line }], ["rename_curriculum", { curriculumId: made.curriculum.id, name: "WMC neu" }]]) {
      assert.match((await tool(name, args)).refused ?? "", /Forbidden/, name);
    }
    // The competences of a line are its owners': `Standard` has none, so they are the administration's.
    assert.match((await tool("set_competences", { lineId: made.line, competences: [] })).refused ?? "", /administration/i);
    assert.equal(JSON.stringify(getCurriculum(db, made.curriculum.id)), before);
    // An admin writes the frame.
    const renamed = await tool("set_curriculum", { curriculumId: made.curriculum.id, name: "WMC", fullName: "Web und Mobile", blocks: blocksOf() }, people.admin);
    assert.ok(!renamed.refused, renamed.refused);
    assert.equal(getCurriculum(db, made.curriculum.id).fullName, "Web und Mobile");
  });

  test("the descriptions say whose a write is, and no tool writes a semester as 4.1", () => {
    const tools = new Map(examTools(db, { periods }).map((each) => [each.name, each]));
    for (const name of ["set_programme", "delete_programme", "set_block_needs", "set_legal_competences", "delete_curriculum", "set_default_line", "rename_curriculum", "start_regulation", "update_regulation", "delete_regulation"]) assert.match(tools.get(name).description, /admin/i, name);
    assert.match(tools.get("set_curriculum").description, /admin/i);
    assert.equal(tools.has("set_class_competences"), false);
    for (const name of ["set_class_block", "set_class_line"]) assert.match(tools.get(name).description, /class/i, name);
    for (const name of ["set_competences", "set_line_block", "update_line", "delete_line"]) assert.match(tools.get(name).description, /owner/i, name);
    for (const name of ["set_block_competences", "set_competence_ticks"]) assert.match(tools.get(name).description, /line/i, name);
    for (const name of ["get_class_curriculum", "set_class_block"]) assert.match(tools.get(name).description, /WS|SS/, name);
  });
});

describe("the floor: Coverage of a programme and the tool check_competence_floor (legal-competence-floor)", () => {
  /** The school with the line `Maier`, a copy of `Standard` that holds nothing under a second legal competence `5.1`; `5bhif` is planned for itself. */
  async function floorSchool() {
    const made = school();
    const second = addLegalCompetence(db, made.curriculum.id, { grade: 5, name: "Nebenläufigkeit" });
    const carried = addCompetence(db, made.line, { name: "Threads synchronisieren", legalId: second });
    setCover(db, made.line, made.blocks.threads, carried, true);
    const maier = createLine(db, made.curriculum.id, { name: "Maier", copyOf: made.line }, { username: "tdent" });
    removeCompetence(db, maier, carried);
    followLine(db, cohortOf("5ahif", made.year), made.curriculum.id, maier, {}, { username: "tdent" });
    const own = cutLoose(db, cohortOf("5bhif", made.year), made.curriculum.id, { username: "tother" }).lineId;
    return { ...made, second, maier, own };
  }
  const numbers = (list) => list.map((legal) => legal.number);

  test("every teacher reads the page's data with every line; a class they do not see is told nowhere; a student is refused; nothing is written", async () => {
    const made = await floorSchool();
    const url = `/programmes/${made.programme}/coverage`;
    const before = db.prepare("SELECT (SELECT COUNT(*) FROM line) AS lines, (SELECT COUNT(*) FROM line_competence) AS held, (SELECT COUNT(*) FROM class_line) AS follows").get();
    const read = await call("get", url);
    assert.equal(read.status, 200);
    assert.deepEqual(read.json.programme, { id: made.programme, name: "Informatik", code: "hif" });
    assert.deepEqual(read.json.programmes.map((each) => each.name), ["Informatik"]);
    const [wmc] = read.json.subjects;
    assert.deepEqual([wmc.name, wmc.fullName, wmc.legalCompetences, wmc.hasLine, wmc.lessons], ["WMC", "Web- und Mobile-Computing", 2, true, [0, 0, 0, 3, 3]]);
    assert.deepEqual(
      wmc.lines.map((line) => [line.name, line.default, line.followed, line.classes.map((each) => each.name), numbers(line.withoutCompetence), numbers(line.notCarried)]),
      [
        ["Standard", true, false, [], [], []],
        ["Maier", false, true, ["5ahif"], ["5.1"], []],
      ]
    );
    assert.equal(wmc.lines[1].withoutCompetence[0].outside, false);
    // The teacher sees 5ahif alone: 5bhif, planned for itself, is not listed and not counted.
    assert.deepEqual([wmc.classes, read.json.summary], [[], { subjects: 1, lines: 1, classes: 0, unfollowedLines: 0 }]);
    // The colleague sees both classes, an admin every class.
    for (const who of [people.otherTeacher, people.admin]) {
      const theirs = (await call("get", url, undefined, as(who))).json;
      assert.deepEqual(theirs.subjects[0].classes.map((each) => [each.name, each.lineId, each.copiedFrom.name, numbers(each.withoutCompetence)]), [["5bhif", made.own, "Standard", []]]);
      assert.deepEqual(theirs.summary, { subjects: 1, lines: 1, classes: 0, unfollowedLines: 0 });
    }
    assert.equal((await call("get", url, undefined, as(people.student))).status, 403);
    assert.equal((await call("get", "/programmes/999/coverage")).status, 404);
    for (const method of ["post", "put", "patch", "delete"]) assert.equal((await call(method, url, {})).status, 404, `no ${method} on the page's data`);
    assert.deepEqual(db.prepare("SELECT (SELECT COUNT(*) FROM line) AS lines, (SELECT COUNT(*) FROM line_competence) AS held, (SELECT COUNT(*) FROM class_line) AS follows").get(), before, "nothing was written");
  });

  test("the first page and the board answer the two counts of the line shown", async () => {
    const made = await floorSchool();
    const first = (line) => call("get", `/curricula/${made.curriculum.id}/subject?line=${line}`);
    assert.deepEqual((await first(made.maier)).json.floor, { withoutCompetence: 1, notCarried: 0 });
    assert.deepEqual((await first(made.line)).json.floor, { withoutCompetence: 0, notCarried: 0 });
    assert.deepEqual((await call("get", `/programmes/${made.programme}/lines/${made.maier}/board`)).json.subjects[0].floor, { withoutCompetence: 1, notCarried: 0 });
    assert.deepEqual((await call("get", `/classes/${made.a.id}/curriculum`)).json.subjects[0].floor, { withoutCompetence: 1, notCarried: 0 });
    assert.equal((await call("get", `/programmes/${made.programme}/board`)).json.subjects[0].floor, null, "the school's standard shows no count");
  });

  test("check_competence_floor answers a programme and one curriculum as the page does, is refused for neither, for both and for a student, and changes nothing", async () => {
    const made = await floorSchool();
    const forProgramme = await tool("check_competence_floor", { programmeId: made.programme });
    const { programmes, forecast, ...page } = (await call("get", `/programmes/${made.programme}/coverage`)).json;
    assert.deepEqual(forProgramme, page, "the tool and the page read one derivation");
    assert.equal(programmes.length, 1);
    assert.ok(forecast.classes.length > 0, "the forecast of the classes is the page's, and told by a tool of its own");
    const maier = forProgramme.subjects[0].lines.find((line) => line.name === "Maier");
    assert.deepEqual([numbers(maier.withoutCompetence), maier.notCarried, maier.owners.map((owner) => owner.username), maier.followed], [["5.1"], [], ["tdent"], true]);

    const one = await tool("check_competence_floor", { curriculumId: made.curriculum.id });
    assert.deepEqual([one.id, one.name, one.legalCompetences, one.hasLine, one.lines.map((line) => line.name), one.classes], [made.curriculum.id, "WMC", 2, true, ["Standard", "Maier"], []]);
    assert.equal("summary" in one, false);
    assert.deepEqual((await tool("check_competence_floor", { curriculumId: made.curriculum.id }, people.otherTeacher)).classes.map((each) => each.name), ["5bhif"], "the classes the caller sees");

    // Done: once the line holds a competence under 5.1 that a used block covers, both lists are empty.
    const added = addCompetence(db, made.maier, { name: "Threads absichern", legalId: made.second });
    assert.deepEqual((await tool("check_competence_floor", { curriculumId: made.curriculum.id })).lines[1].notCarried.map((each) => [each.number, each.competences.map((competence) => [competence.label, competence.blocks])]), [["5.1", [["5.1.1", []]]]], "a competence no block covers yet");
    setCover(db, made.maier, made.blocks.threads, added, true);
    const done = (await tool("check_competence_floor", { curriculumId: made.curriculum.id })).lines[1];
    assert.deepEqual([done.withoutCompetence, done.notCarried], [[], []]);

    for (const args of [{}, { programmeId: made.programme, curriculumId: made.curriculum.id }]) {
      const refused = await tool("check_competence_floor", args);
      assert.match(refused.refused, /programmeId.*curriculumId/, "the refusal says what to name");
    }
    assert.ok((await tool("check_competence_floor", { programmeId: made.programme }, people.student)).refused, "a student is refused");
    const described = examTools(db, { periods }).find((each) => each.name === "check_competence_floor");
    assert.deepEqual([described.annotations.readOnlyHint, described.annotations.destructiveHint], [true, false]);
    assert.match(described.description, /at least one competence/);
    assert.match(described.description, /refuses nothing/);
    assert.match(described.description, /says nothing of what a class has held or assessed/);
  });
});

describe("the coverage forecast: the classes on Coverage, one class's route and the tool check_coverage_forecast (coverage-forecast)", () => {
  /** The school with `5.1`, which `Threads` (5 WS) covers, and a lesson plan that holds nothing of it, chosen by `5ahif` with `lessonPlan`. */
  function classesOf({ lessonPlan = true } = {}) {
    const made = school();
    const second = addLegalCompetence(db, made.curriculum.id, { grade: 5, name: "Nebenläufigkeit" });
    setCover(db, made.line, made.blocks.threads, addCompetence(db, made.line, { name: "Threads synchronisieren", legalId: second }), true);
    const plan = createForecast(db, made.curriculum.id, { grade: 5, name: "Mittel" });
    if (lessonPlan) updateCourse(db, made.a.courseId, { curriculumId: made.curriculum.id, forecastId: plan.id });
    return { ...made, second };
  }
  const told = (klass) => klass.subjects.map((subject) => [subject.name, subject.legal.map((legal) => [legal.number, legal.state, (legal.blocks ?? []).map((block) => [block.title, block.reason])])]);
  const falls = [["WMC", [["5.1", "notTaught", [["Threads", "notPlanned"]]]]]];

  test("the page's data and the class's route tell the same, each teacher their classes; a student is refused both; a class out of scope does not exist", async () => {
    const made = classesOf();
    const changes = () => db.prepare("SELECT total_changes() AS n").get().n;
    const before = changes();
    const page = (await call("get", `/programmes/${made.programme}/coverage`)).json.forecast;
    assert.deepEqual(page.classes.map((klass) => klass.name), ["5ahif"], "5bhif is told nowhere");
    assert.deepEqual(told(page.classes[0]), falls);
    assert.deepEqual(page.summary, { classes: 1, courses: 0 });
    const one = await call("get", `/classes/${made.a.id}/coverage-forecast?curriculumId=${made.curriculum.id}`);
    assert.equal(one.status, 200);
    assert.deepEqual(one.json, page.classes[0], "one derivation");
    assert.deepEqual((await call("get", `/classes/${made.a.id}/coverage-forecast`)).json, page.classes[0]);
    // An admin sees both classes; 5bhif chose no lesson plan.
    const all = (await call("get", `/programmes/${made.programme}/coverage`, undefined, as(people.admin))).json.forecast;
    assert.deepEqual([all.classes.map((klass) => klass.name), all.summary], [["5ahif", "5bhif"], { classes: 1, courses: 1 }]);
    assert.deepEqual(told(all.classes[1]), [["WMC", [["5.1", "noForecast", []]]]]);
    assert.equal((await call("get", `/classes/${made.b.id}/coverage-forecast`)).status, 404, "a class the teacher does not see");
    assert.equal((await call("get", `/classes/${made.a.id}/coverage-forecast`, undefined, as(people.student))).status, 403);
    for (const method of ["post", "put", "patch", "delete"]) assert.equal((await call(method, `/classes/${made.a.id}/coverage-forecast`, {})).status, 404, `no ${method}`);
    assert.equal(changes(), before, "nothing was written");
  });

  test("the tool answers a class and a programme as the routes do; a class without a lesson plan names none and is no warning", async () => {
    const made = classesOf();
    assert.deepEqual(await tool("check_coverage_forecast", { programmeId: made.programme }), (await call("get", `/programmes/${made.programme}/coverage`)).json.forecast);
    const one = await tool("check_coverage_forecast", { classId: made.a.id, curriculumId: made.curriculum.id });
    assert.deepEqual(one, (await call("get", `/classes/${made.a.id}/coverage-forecast`)).json);
    assert.deepEqual([one.subjects[0].courses[0].lessonPlan.name, one.subjects[0].legal[0].notAssessed.map((each) => each.label)], ["Mittel", ["5.1.1"]]);
    const other = await tool("check_coverage_forecast", { classId: made.b.id }, people.otherTeacher);
    assert.deepEqual([other.subjects[0].courses[0].lessonPlan, typeof other.subjects[0].courses[0].lessonsLeft, other.subjects[0].counts.notTaught], [null, "number", 0]);
  });

  test("the tool is refused for neither and both, for a curriculum with a programme, for a class of another year, out of scope or unknown, and for a student; its description says what the states mean", async () => {
    const made = classesOf();
    for (const args of [{}, { programmeId: made.programme, classId: made.a.id }]) assert.match((await tool("check_coverage_forecast", args)).refused, /programmeId.*classId/);
    assert.match((await tool("check_coverage_forecast", { programmeId: made.programme, curriculumId: made.curriculum.id })).refused, /classId/);
    const old = createYear(db, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-10" });
    const past = createClass(db, old.id, { name: "4ahif" }).id;
    enterTeacher(db, past, "tdent");
    assert.match((await tool("check_coverage_forecast", { classId: past })).refused, /current, open school year; 4AHIF/);
    const hidden = await tool("check_coverage_forecast", { classId: made.b.id });
    const unknown = await tool("check_coverage_forecast", { classId: 9999 });
    assert.ok(hidden.refused);
    assert.equal(hidden.refused.replace(String(made.b.id), "9999"), unknown.refused, "refused as one that does not exist");
    assert.ok((await tool("check_coverage_forecast", { programmeId: made.programme }, people.student)).refused);
    const described = examTools(db, { periods }).find((each) => each.name === "check_coverage_forecast");
    assert.deepEqual([described.annotations.readOnlyHint, described.annotations.destructiveHint], [true, false]);
    for (const word of ["covered", "toAssess", "noForecast", "notTaught", "noRoom", "over", "notDone", "notPlanned"]) assert.match(described.description, new RegExp(`\`${word}\``), word);
    assert.match(described.description, /end of that school year/);
    assert.match(described.description, /without one nothing is forecast/);
    assert.match(described.description, /differs from check_competence_floor/);
    assert.match(examTools(db, { periods }).find((each) => each.name === "check_competence_floor").description, /check_coverage_forecast/);
  });
});
