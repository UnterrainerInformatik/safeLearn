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
import { afterEach, beforeEach, describe, test } from "node:test";

import { refusalStatus } from "../exam/actions.js";
import { createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence } from "../exam/competences.js";
import { addBlock, addItems, createCurriculum, getCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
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
    for (const name of ["set_programme", "delete_programme", "set_block_needs", "set_legal_competences", "delete_curriculum", "set_default_line", "rename_curriculum"]) assert.match(tools.get(name).description, /admin/i, name);
    assert.match(tools.get("set_curriculum").description, /admin/i);
    assert.equal(tools.has("set_class_competences"), false);
    for (const name of ["set_class_block", "set_class_line"]) assert.match(tools.get(name).description, /class/i, name);
    for (const name of ["set_competences", "set_line_block", "update_line", "delete_line"]) assert.match(tools.get(name).description, /owner/i, name);
    for (const name of ["set_block_competences", "set_competence_ticks"]) assert.match(tools.get(name).description, /line/i, name);
    for (const name of ["get_class_curriculum", "set_class_block"]) assert.match(tools.get(name).description, /WS|SS/, name);
  });
});
