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
import { addCompetence, addLegalCompetence, setTick } from "../exam/competences.js";
import { addBlock, addItems, createCurriculum, getCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { setProgramme } from "../exam/programmes.js";
import { parsePeriods } from "../exam/client/periods.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { scanFiles } from "../obsidian.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";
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
 * with a page and a competence, in the programme `Informatik` (`hif`) with
 * lessons in the grades 4 and 5. The teacher sees `5ahif` and teaches WMC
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
  const competence = addCompetence(db, curriculum.id, { name: "Kubernetes betreiben", legalId: legal });
  setTick(db, curriculum.id, { path: pages.k8s, competenceId: competence, ticked: true });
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
  return { year, curriculum, blocks, legal, competence, programme, a, b };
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

describe("who changes the frame of a curriculum (curriculum, competences)", () => {
  test("a teacher fills a block and ticks, and is refused each frame write; an admin is not", async () => {
    const made = school();
    const { backend, kubernetes } = made.blocks;
    const id = made.curriculum.id;
    // What a teacher does: items and ticks.
    const filled = await call("post", `/curriculum-blocks/${backend}/items`, { items: [{ kind: "page", path: pages.more }] });
    assert.equal(filled.status, 200);
    assert.equal(filled.json.frame, false);
    const item = filled.json.blocks.find((block) => block.id === backend).items.at(-1);
    assert.equal((await call("patch", `/curriculum-items/${item.id}`, { note: "In pairs" })).status, 200);
    assert.equal((await call("put", `/curricula/${id}/ticks`, { path: pages.more, competenceId: made.competence, ticked: true })).status, 200);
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
      ["post", `/curricula/${id}/competences`, { name: "Neu", legalId: made.legal }],
      ["patch", `/competences/${made.competence}`, { name: "Anders" }],
      ["put", `/competences/${made.competence}/move`, { legalId: made.legal, position: 0 }],
      ["delete", `/competences/${made.competence}`],
      ["post", `/curricula/${id}/legal-competences`, { grade: 5, name: "Neu" }],
      ["patch", `/legal-competences/${made.legal}`, { name: "Anders" }],
      ["delete", `/legal-competences/${made.legal}`],
      ["put", `/programmes/${made.programme}/blocks/${backend}`, { grade: 5, semester: 1 }],
      ["put", `/curriculum-blocks/${kubernetes}/needs`, { needs: [backend] }],
      ["post", `/programmes/${made.programme}/subjects/${id}/competences`, { name: "Neu", legalId: made.legal }],
      ["patch", `/programmes/${made.programme}/competences/${made.competence}`, { name: "Anders" }],
      ["delete", `/programmes/${made.programme}/competences/${made.competence}`],
    ];
    const before = JSON.stringify(getCurriculum(db, id));
    for (const [method, url, body] of frame) assert.equal((await call(method, url, body)).status, 403, `${method} ${url} as a teacher`);
    assert.equal(JSON.stringify(getCurriculum(db, id)), before);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM block_need").get().n, 0);

    // An admin is refused none of them.
    const admin = as(people.admin);
    assert.equal((await call("get", `/curricula/${id}`, undefined, admin)).json.frame, true);
    assert.equal((await call("patch", `/curricula/${id}`, { fullName: "Web und Mobile" }, admin)).json.fullName, "Web und Mobile");
    assert.equal((await call("patch", `/curriculum-blocks/${backend}`, { title: "Backend und REST" }, admin)).status, 200);
    assert.equal((await call("post", `/curricula/${id}/competences`, { name: "REST entwickeln", legalId: made.legal }, admin)).status, 200);
    assert.equal((await call("post", `/curricula/${id}/legal-competences`, { grade: 5, name: "Parallele Systeme" }, admin)).status, 200);
    const needs = await call("put", `/curriculum-blocks/${kubernetes}/needs`, { needs: [backend] }, admin);
    assert.equal(needs.status, 200);
    assert.ok(needs.undo);
    assert.equal((await call("put", `/curriculum-blocks/${backend}/needs`, { needs: [kubernetes] }, admin)).error?.key, "exam.errors.needs.circle");
  });

  test("the school's standard on the board: an admin moves a block with Undo, and adds, words and removes a competence", async () => {
    const made = school();
    const admin = as(people.admin);
    const board = (await call("get", `/programmes/${made.programme}/board`)).json;
    assert.deepEqual([board.shown.kind, board.line, board.may], ["school", null, { school: false, subjects: [] }]);
    assert.deepEqual(board.subjects[0].blocks.map((block) => [block.title, block.grade, block.semester, block.moved]), [["Backend", 4, 1, false], ["Kubernetes", 4, 2, false], ["Threads", 5, 1, false]]);
    const moved = await call("put", `/programmes/${made.programme}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 2 }, admin);
    assert.equal(moved.json.placed, "5 SS");
    assert.deepEqual(moved.json.subjects[0].blocks.map((block) => block.title), ["Backend", "Threads", "Kubernetes"]);
    assert.equal((await call("post", `/undo/${moved.undo}`, undefined, admin)).status, 200);
    assert.equal(getCurriculum(db, made.curriculum.id).blocks.find((block) => block.id === made.blocks.kubernetes).grade, 4);
    assert.equal((await call("put", `/programmes/${made.programme}/blocks/${made.blocks.kubernetes}`, { grade: 5 }, admin)).error?.key, "exam.errors.classCurriculum.place");

    const added = await call("post", `/programmes/${made.programme}/subjects/${made.curriculum.id}/competences`, { name: "REST entwickeln", legalId: made.legal }, admin);
    assert.deepEqual(added.json.subjects[0].competences.map((each) => `${each.label} ${each.name}`), ["4.1.1 Kubernetes betreiben", "4.1.2 REST entwickeln"]);
    const worded = await call("patch", `/programmes/${made.programme}/competences/${added.json.added}`, { name: "REST und gRPC" }, admin);
    assert.equal(worded.json.subjects[0].competences[1].name, "REST und gRPC");
    const removed = await call("delete", `/programmes/${made.programme}/competences/${added.json.added}`, undefined, admin);
    assert.equal(removed.json.subjects[0].competences.length, 1);
    assert.ok(removed.undo);
  });
});

describe("who changes a class's layer (class-curriculum)", () => {
  test("the teacher the timetable names in the subject places a block, with Undo, and words, strikes and adds competences; the answer is the class's board", async () => {
    const made = school();
    const base = `/classes/${made.a.id}/curriculum`;
    const first = (await call("get", base)).json;
    assert.deepEqual([first.shown.kind, first.shown.name, first.may, first.subjects[0].mine], ["class", "5ahif", { school: false, subjects: [made.curriculum.id] }, true]);
    const moved = await call("put", `${base}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 1 });
    assert.equal(moved.json.placed, "5 WS");
    const brick = moved.json.subjects[0].blocks.find((block) => block.id === made.blocks.kubernetes);
    assert.deepEqual([brick.grade, brick.semester, brick.school, brick.moved, brick.by], [5, 1, { grade: 4, semester: 2 }, true, "tdent"]);
    // The lesson log's data names it as moved in, with the way to the board.
    assert.equal((await call("post", `/undo/${moved.undo}`)).status, 200);
    assert.equal((await call("get", base)).json.subjects[0].blocks.find((block) => block.id === made.blocks.kubernetes).moved, false);
    assert.equal((await call("put", `${base}/blocks/${made.blocks.kubernetes}`, { grade: 3, semester: 1 })).error?.key, "exam.errors.classCurriculum.notTaught");
    await call("put", `${base}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 2 });
    const back = await call("put", `${base}/blocks/${made.blocks.kubernetes}`, { school: true });
    assert.equal(back.json.placed, "4 SS");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM class_block").get().n, 0);

    const worded = await call("patch", `${base}/competences/${made.competence}`, { name: "Kubernetes und Helm" });
    assert.deepEqual(worded.json.subjects[0].competences.map((each) => [each.name, each.changed, each.schoolName]), [["Kubernetes und Helm", true, "Kubernetes betreiben"]]);
    assert.ok(worded.undo);
    const struck = await call("delete", `${base}/competences/${made.competence}`);
    assert.equal(struck.json.subjects[0].competences[0].struck, true);
    const returned = await call("patch", `${base}/competences/${made.competence}`, { school: true });
    assert.deepEqual(Object.keys(returned.json.subjects[0].competences[0]).filter((key) => ["changed", "struck", "own"].includes(key)), []);
    const added = await call("post", `${base}/subjects/${made.curriculum.id}/competences`, { name: "Helm Charts schreiben", legalId: made.legal });
    assert.deepEqual(added.json.subjects[0].competences.map((each) => `${each.label} ${each.name}${each.own ? " (own)" : ""}`), ["4.1.1 Kubernetes betreiben", "4.1.2 Helm Charts schreiben (own)"]);
    assert.equal((await call("patch", `${base}/competences/${added.json.added}`, { name: "Helm Charts" })).json.subjects[0].competences[1].name, "Helm Charts");
    // Nothing of it shows for the school or for another class.
    assert.equal((await call("get", `/programmes/${made.programme}/board`)).json.subjects[0].competences.length, 1);
    assert.equal((await call("get", `/classes/${made.b.id}/curriculum`, undefined, as(people.otherTeacher))).json.subjects[0].competences.length, 1);
    assert.equal((await call("delete", `${base}/competences/${added.json.added}`)).json.subjects[0].competences.length, 1);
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
    ];
    for (const [method, url, body] of writes) {
      const answer = await call(method, url, body, other);
      assert.deepEqual([answer.status, answer.error?.key], [403, "exam.errors.classCurriculum.notYours"], `${method} ${url}`);
    }
    // A class the teacher does not see is not found, read or written.
    const foreign = `/classes/${made.b.id}/curriculum`;
    assert.equal((await call("get", foreign)).status, 404);
    assert.equal((await call("put", `${foreign}/blocks/${made.blocks.kubernetes}`, { grade: 5, semester: 1 })).status, 404);
    assert.equal(db.prepare("SELECT (SELECT COUNT(*) FROM class_block) + (SELECT COUNT(*) FROM class_competence) + (SELECT COUNT(*) FROM competence WHERE class_letters IS NOT NULL) AS n").get().n, 0);
    // A block of a curriculum that is no subject of the class's programme.
    const pose = createCurriculum(db, { name: "POSE" });
    const loops = addBlock(db, pose.id, { grade: 5, semester: 1, title: "Loops" }).blocks[0].id;
    assert.equal((await call("put", `${base}/blocks/${loops}`, { grade: 5, semester: 2 })).error?.key, "exam.errors.classCurriculum.noSubject");
    // A class without a programme has no board.
    const kolleg = createClass(db, made.year.id, { name: "kolleg-a" }).id;
    assert.equal((await call("get", `/classes/${kolleg}/curriculum`, undefined, as(people.admin))).error?.key, "exam.errors.classCurriculum.noProgramme");
    // An admin changes the layer of every class.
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
    const back = await tool("set_class_block", { classId: made.a.id, blockId: made.blocks.kubernetes, school: true });
    assert.deepEqual([back.block.label, back.block.moved], ["4 SS", false]);
    assert.match((await tool("set_class_block", { classId: made.a.id, blockId: made.blocks.kubernetes, grade: 2, semester: 1 })).refused, /lessons/);

    const layer = await tool("set_class_competences", { classId: made.a.id, curriculumId: made.curriculum.id, changed: [{ id: made.competence, name: "Kubernetes und Helm" }], own: [{ name: "Helm Charts schreiben", legalId: made.legal }] });
    assert.deepEqual([layer.changed.map((each) => each.name), layer.struck, layer.own.map((each) => each.label)], [["Kubernetes und Helm"], [], ["4.1.2"]]);
    assert.equal(getCurriculum(db, made.curriculum.id).competences.length, 1);

    // The colleague without a lesson in the subject, a class the teacher does not see, a student.
    assert.match((await tool("set_class_block", { classId: made.a.id, blockId: made.blocks.kubernetes, grade: 5, semester: 1 }, people.otherTeacher)).refused, /do not teach/);
    assert.match((await tool("set_class_competences", { classId: made.a.id, curriculumId: made.curriculum.id, struck: [made.competence] }, people.otherTeacher)).refused, /do not teach/);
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
    for (const [name, args] of [["set_competences", { curriculumId: made.curriculum.id, competences: [] }], ["set_legal_competences", { curriculumId: made.curriculum.id, legalCompetences: [] }], ["delete_curriculum", { curriculumId: made.curriculum.id }]]) {
      assert.match((await tool(name, args)).refused ?? "", /Forbidden/, name);
    }
    assert.equal(JSON.stringify(getCurriculum(db, made.curriculum.id)), before);
    // An admin writes the frame.
    const renamed = await tool("set_curriculum", { curriculumId: made.curriculum.id, name: "WMC", fullName: "Web und Mobile", blocks: blocksOf() }, people.admin);
    assert.ok(!renamed.refused, renamed.refused);
    assert.equal(getCurriculum(db, made.curriculum.id).fullName, "Web und Mobile");
  });

  test("the descriptions say whose a write is, and no tool writes a semester as 4.1", () => {
    const tools = new Map(examTools(db, { periods }).map((each) => [each.name, each]));
    for (const name of ["set_programme", "delete_programme", "set_block_needs", "set_competences", "set_legal_competences", "delete_curriculum"]) assert.match(tools.get(name).description, /admin/i, name);
    assert.match(tools.get("set_curriculum").description, /admin/i);
    for (const name of ["set_class_block", "set_class_competences"]) assert.match(tools.get(name).description, /class/i, name);
    for (const name of ["get_class_curriculum", "set_class_block"]) assert.match(tools.get(name).description, /WS|SS/, name);
  });
});
