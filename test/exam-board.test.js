/**
 * The board of a study programme and of a class (`class-curriculum`), in the
 * browser: the grid of subjects and semesters, a block moved by dragging and
 * by keyboard with its announcement and Undo, a class's departure with its
 * marker and arrow, what a block needs, the key date with both fillings, the
 * competences edited in the row and in the sheet, the sheet's three states
 * kept in the address, who may change what, both themes and a phone's width.
 *
 * In a process of its own against a database of its own, as `exam.test.js`.
 * The school is entered straight into that database (`class-curriculum.js`,
 * `programmes.js`): how it is entered is checked without a browser
 * (`exam-class-curriculum.test.js`, `exam-board-routes.test.js`).
 */

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";

import { applicationUrl, click, eventually, keepEvidenceOnFailure, openPage, reauthenticate, setPreferences, sharedSession, shutdown, useExamModule } from "./harness.js";
import { setBlockNeeds } from "../exam/class-curriculum.js";
import { createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, setTick } from "../exam/competences.js";
import { addBlock, addItems, createCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { parsePeriods } from "../exam/client/periods.js";
import { createColumn, setResult } from "../exam/gradebook.js";
import { setProgramme } from "../exam/programmes.js";
import { scanFiles } from "../obsidian.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";

const schoolPeriods = "1=08:00-08:50,2=08:55-09:45";
// With the school's periods, so a course's lesson log shows its plan and the blocks beside it.
const run = useExamModule({ env: { SCHOOL_PERIODS: schoolPeriods } });
keepEvidenceOnFailure(import.meta.filename, { beforeEach, afterEach });

const periods = parsePeriods(schoolPeriods);
const folder = "navigation-tests/(02) Second";
const pages = { basics: `${folder}/(01) Basics (PRES).md`, queries: `${folder}/(02) Queries (PRES).md`, panache: `${folder}/(03) Panache (EXE).md`, info: "test-md-file.md" };

/** The school year that holds today, and the one before it: the class of the board is in grade 5 now and was in grade 4. */
const now = new Date();
const start = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
const yearOf = (from) => ({ name: `${from}/${String((from + 1) % 100).padStart(2, "0")}`, startsOn: `${from}-09-01`, summerStartsOn: `${from + 1}-02-15`, endsOn: `${from + 1}-08-31` });
const today = now.toISOString().slice(0, 10);

/** Asks the API as `session`: `{ status, json }`. */
async function api(session, address, { method = "GET", body } = {}) {
  return session.page.evaluate(
    async (url, method, body) => {
      const response = await fetch(url, { method, credentials: "include", headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const text = await response.text();
      return { status: response.status, json: text ? JSON.parse(text) : null };
    },
    `${applicationUrl}/exam/api${address}`,
    method,
    body
  );
}

describe("the board of a study programme and of a class (class-curriculum)", () => {
  let teacher;
  let admin;
  let student;
  let made;
  const shots = process.env.SAFELEARN_TEST_SHOTS;
  const shot = async (page, name) => (shots ? page.screenshot({ path: path.join(shots, `board-${name}.png`), fullPage: true }) : null);
  const focusedBlock = (page) => page.evaluate(() => document.activeElement?.closest("[data-block]")?.dataset.block ?? null);
  const announced = (page) => page.evaluate(() => [...document.querySelectorAll('[aria-live="polite"], [role="status"]')].map((live) => live.textContent.trim()).filter(Boolean).join(" | "));
  /** Where each brick of a subject stands: `["Backend 4 WS", …]` by column. */
  const bricks = (page, subject) =>
    page.$$eval(`.sl-exam-board-cell[data-subject="${subject}"]`, (cells) =>
      cells.flatMap((cell) => [...cell.querySelectorAll(".sl-exam-board-brick")].map((brick) => `${brick.querySelector(".sl-exam-board-brick-title").lastChild.textContent.trim()} ${Math.floor(Number(cell.dataset.column) / 2) + 1} ${Number(cell.dataset.column) % 2 === 0 ? "WS" : "SS"}`))
    );
  const brick = (id) => `.sl-exam-board-brick[data-block="${id}"]`;
  const cell = (subject, grade, semester) => `.sl-exam-board-cell[data-subject="${subject}"][data-column="${(grade - 1) * 2 + semester - 1}"]`;
  const altArrow = async (page, key) => {
    await page.keyboard.down("Alt");
    await page.keyboard.press(key);
    await page.keyboard.up("Alt");
  };
  const drag = async (page, from, to) => {
    const centre = async (selector) => {
      const box = await (await page.waitForSelector(selector, { timeout: 10000 })).boundingBox();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    await page.$eval(from, (element) => element.scrollIntoView({ block: "nearest", inline: "nearest" }));
    const [a, z] = [await centre(from), await centre(to)];
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x + 10, a.y + 10, { steps: 3 });
    await page.waitForSelector(".sl-exam-drag-ghost", { timeout: 5000 });
    await page.mouse.move(z.x, z.y, { steps: 8 });
    await page.mouse.up();
  };
  const undo = async (page) => {
    await page.waitForSelector(".sl-exam-undo-notices .sl-exam-undo", { timeout: 10000 });
    await click(page, ".sl-exam-undo-notices .sl-exam-undo");
  };
  const sheetText = (page) => page.$eval(".sl-exam-board-sheet", (sheet) => sheet.innerText);

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    admin = await sharedSession("admin");
    for (const session of [student, teacher, admin]) await reauthenticate(session).catch(() => {});
    await setPreferences(teacher, {});
    await setPreferences(admin, {});
    const username = teacher.username.toLowerCase();
    // The fixture writes through the module's functions in this process, which check a page against the corpus they scanned.
    await scanFiles("md/", path.join(import.meta.dirname, "..", "md"));
    const { db } = openDatabase(run.databasePath);
    try {
      const before = createYear(db, yearOf(start - 1));
      const current = createYear(db, yearOf(start));
      setCurrentYear(db, current.id);
      const subject = (name, fullName, plan) => {
        const curriculum = createCurriculum(db, { name, fullName });
        const blocks = {};
        for (const [title, grade, semester, corpusPath] of plan) {
          const id = addBlock(db, curriculum.id, { grade, semester, title }).blocks.find((block) => block.title === title).id;
          if (corpusPath) addItems(db, id, { items: [{ kind: "page", path: corpusPath }] });
          blocks[title] = id;
        }
        return { id: curriculum.id, blocks };
      };
      const wmc = subject("BWMC", "Web and Mobile Computing", [["Backend", 4, 1, pages.basics], ["Kubernetes", 4, 2, pages.queries], ["Architecture", 5, 1, pages.panache], ["Queues", 5, 2, null]]);
      const pose = subject("BPOSE", "Programming", [["Loops", 1, 1, null], ["Threads", 5, 1, pages.info]]);
      const legal = addLegalCompetence(db, wmc.id, { grade: 5, name: "Parallel systems" });
      const legal4 = addLegalCompetence(db, wmc.id, { grade: 4, name: "Distributed systems" });
      const competence = (legalId, name, corpusPath) => {
        const id = addCompetence(db, wmc.id, { name, legalId });
        setTick(db, wmc.id, { path: corpusPath, competenceId: id, ticked: true });
        return id;
      };
      const competences = { rest: competence(legal4, "Develop REST", pages.basics), k8s: competence(legal4, "Run Kubernetes", pages.queries), cqrs: competence(legal, "Explain CQRS", pages.panache) };
      const programme = setProgramme(db, { name: "Board Test", code: "hbt", source: "Annex 1", subjects: [{ curriculumId: pose.id, lessons: [4, 4, 4, 4, 4] }, { curriculumId: wmc.id, lessons: [0, 0, 0, 3, 3] }] });
      setBlockNeeds(db, wmc.blocks.Queues, [wmc.blocks.Architecture]);
      const klass = (yearId, name, withPose) => {
        const id = createClass(db, yearId, { name, students: [{ username: "board-pupil", name: "Board Pupil" }] }).id;
        enterTeacher(db, id, username);
        const course = createCourse(db, id, { subject: "BWMC" });
        updateCourse(db, course.id, { curriculumId: wmc.id });
        enterLessons(db, course.id, username, [{ weekday: 1, period: 1 }], periods);
        if (withPose) {
          // Programming is a colleague's subject: the teacher is entered in the class, and in no lesson of it.
          const other = createCourse(db, id, { subject: "BPOSE" });
          updateCourse(db, other.id, { curriculumId: pose.id });
          enterLessons(db, other.id, "board-colleague", [{ weekday: 2, period: 1 }], periods);
        }
        return { id, courseId: course.id };
      };
      const last = klass(before.id, "4XHBT", false);
      const klassNow = klass(current.id, "5XHBT", true);
      // What the class held and assessed last year, and this year up to today.
      const hold = (courseId, date, corpusPath) => db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, held_by, held_at) VALUES (?, ?, 1, 0, ?, ?, ?)").run(courseId, date, corpusPath, username, `${date}T08:00:00.000Z`);
      hold(last.courseId, `${start - 1}-10-05`, pages.basics);
      const column = createColumn(db, last.courseId, { kind: "plusminus", date: `${start - 1}-11-03`, competences: [competences.rest] });
      setResult(db, column.id, "board-pupil", { mark: "+" });
      hold(klassNow.courseId, `${start}-09-02`, pages.panache);
      made = { wmc, pose, programme, legal, competences, klass: klassNow };
    } finally {
      db.close();
    }
  });

  // Each check starts from the school's standard: what an earlier one left in the class's layer is gone.
  beforeEach(() => {
    const { db } = openDatabase(run.databasePath);
    try {
      db.exec("DELETE FROM class_block; DELETE FROM class_competence; DELETE FROM competence WHERE class_letters IS NOT NULL");
    } finally {
      db.close();
    }
  });

  after(async () => {
    await shutdown();
  });

  test("the school's standard: the grid, a block moved by keyboard with its announcement and Undo, a need added and what stands before it; no calendar", async () => {
    const page = admin.page;
    const { wmc, pose, programme } = made;
    await openPage(page, `/exam/programmes/${programme}`, ".sl-exam-board-brick");
    assert.equal(await page.$eval("#markdown-content h1", (heading) => heading.innerText.trim()), "Board Test: the school's standard");
    assert.deepEqual(await page.$$eval(".sl-exam-board-semester strong", (heads) => heads.map((head) => head.innerText)), ["1 WS", "1 SS", "2 WS", "2 SS", "3 WS", "3 SS", "4 WS", "4 SS", "5 WS", "5 SS"]);
    assert.deepEqual(await page.$$eval(".sl-exam-board-subject", (heads) => heads.map((head) => head.innerText.replace(/\s+/g, " ").trim())), ["BPOSE Programming", "BWMC Web and Mobile Computing"]);
    assert.deepEqual(await bricks(page, wmc.id), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);
    // The grades the table of lessons names no lessons for are set apart, and said to a screen reader.
    assert.equal(await page.$$eval(`.sl-exam-board-cell[data-subject="${wmc.id}"].is-off`, (cells) => cells.length), 6);
    assert.equal(await page.$eval(`${cell(wmc.id, 1, 1)} .sl-exam-visually-hidden`, (text) => text.innerText), "not taught");
    // No calendar: the key date and the filling are off, and the page says why.
    assert.equal(await page.$eval(".sl-exam-board-range", (range) => range.disabled), true);
    assert.deepEqual(await page.$$eval(".sl-exam-board-fill button", (buttons) => buttons.map((button) => button.disabled)), [true, true]);
    assert.match(await page.$eval(".sl-exam-board-no-calendar", (note) => note.innerText), /no calendar/);
    assert.equal(await page.$(".sl-exam-board-line"), null);
    assert.match(await sheetText(page), /To agree[^]*You change the school's standard[^]*Before what it needs \(0\)[^]*In the same semester \(0\)/);
    await shot(page, "school");

    // Alt and the arrows move a brick one semester; the move is announced, the focus stays, Undo takes it back.
    await page.focus(brick(wmc.blocks.Kubernetes));
    await altArrow(page, "ArrowRight");
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 5 WS")), ["Backend 4 WS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"]);
    assert.match(await eventually(() => announced(page), (text) => /Kubernetes now stands in 5 WS in the school's standard/.test(text)), /Kubernetes now stands in 5 WS in the school's standard/);
    assert.equal(await eventually(() => focusedBlock(page), String(wmc.blocks.Kubernetes)), String(wmc.blocks.Kubernetes));
    assert.equal(await page.$(".sl-exam-board-marker"), null, "the school's standard has no departures");
    await undo(page);
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 4 SS")), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);
    // A grade without lessons takes no block: the brick stays, and the page says so.
    await page.focus(brick(wmc.blocks.Backend));
    await altArrow(page, "ArrowLeft");
    assert.match(await eventually(() => announced(page), (text) => /Backend cannot go further here/.test(text)), /no lessons there/);
    assert.deepEqual(await bricks(page, wmc.id), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);

    // A block chosen: its sheet, its needs as lines, and the choice in the address.
    await click(page, brick(wmc.blocks.Queues));
    await page.waitForFunction(() => /Needs \(1\)/.test(document.querySelector(".sl-exam-board-sheet")?.innerText ?? ""), { timeout: 10000 });
    assert.match(page.url(), new RegExp(`[?&]block=${wmc.blocks.Queues}\\b`));
    assert.match(await sheetText(page), /Queues[^]*School\s+5 SS[^]*Needs \(1\)[^]*Architecture[^]*stands before it[^]*Needed by \(0\)/);
    assert.equal(await page.$$eval(".sl-exam-board-links .sl-exam-board-need", (lines) => lines.length), 1);
    assert.equal(await page.$eval(brick(wmc.blocks.Architecture), (element) => element.classList.contains("is-related")), true);
    // An admin adds a need by searching: Threads of the other subject, which stands in the same semester as nothing here.
    await page.type('[data-focus="need-search"]', "thre");
    await click(page, ".sl-exam-board-search-results .sl-exam-board-pick");
    await page.waitForFunction(() => /Needs \(2\)/.test(document.querySelector(".sl-exam-board-sheet")?.innerText ?? ""), { timeout: 10000 });
    assert.equal(await page.$$eval(".sl-exam-board-links .sl-exam-board-need", (lines) => lines.length), 2);
    // Queues moved before what it needs: the sign on the brick, the dashed line, the list of what is to agree.
    await page.focus(brick(wmc.blocks.Queues));
    await altArrow(page, "ArrowLeft");
    await altArrow(page, "ArrowLeft");
    await eventually(() => bricks(page, wmc.id), (list) => list.includes("Queues 4 SS"));
    assert.match(await page.$eval(brick(wmc.blocks.Queues), (element) => element.innerText), /before what it needs/);
    assert.equal(await page.$$eval(".sl-exam-board-links .sl-exam-board-need.is-bad", (lines) => lines.length), 2);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => /To agree/.test(document.querySelector(".sl-exam-board-sheet")?.innerText ?? ""), { timeout: 10000 });
    assert.match(await sheetText(page), /Before what it needs \(2\)[^]*Queues[^]*needs BWMC Architecture, which only stands in 5 WS/);
    assert.doesNotMatch(page.url(), /block=/);
    // Back where it stood, and the need of the other subject removed again.
    const back = await api(admin, `/programmes/${programme}/blocks/${wmc.blocks.Queues}`, { method: "PUT", body: { grade: 5, semester: 2 } });
    assert.equal(back.status, 200);
    assert.equal((await api(admin, `/curriculum-blocks/${wmc.blocks.Queues}/needs`, { method: "PUT", body: { needs: [wmc.blocks.Architecture] } })).status, 200);

    // The school's competences are an admin's to word on the board: the row's field stores the school's own text, with no mark of a class.
    const { competences } = made;
    const row = () => page.$$eval(".sl-exam-board-competence", (list) => list.map((each) => each.innerText.replace(/\s+/g, " ").trim()));
    const reword = async (text) => {
      await click(page, `[data-competence="${competences.rest}"]`);
      await page.waitForSelector(`[data-competence-field="${competences.rest}"]`, { timeout: 10000 });
      await page.$eval(`[data-competence-field="${competences.rest}"]`, (field) => field.select());
      await page.keyboard.type(text);
      await page.keyboard.press("Enter");
    };
    await openPage(page, `/exam/programmes/${programme}?subject=${wmc.id}`, ".sl-exam-board-competence");
    assert.deepEqual(await row(), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    await reword("Develop REST services");
    assert.deepEqual(await eventually(row, (list) => list.length === 3 && /services/.test(list.join())), ["4.1.1 Develop REST services", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    assert.equal((await api(admin, `/curricula/${wmc.id}/subject`)).json.competences.find((each) => each.id === competences.rest).name, "Develop REST services");
    await reword("Develop REST");
    assert.deepEqual(await eventually(row, (list) => list.length === 3 && !/services/.test(list.join())), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
  });

  test("a class's board as its teacher: the own subject dragged with marker, arrow and Undo, back to the standard; the colleague's subject for reading", async () => {
    const page = teacher.page;
    const { wmc, pose, klass } = made;
    await openPage(page, `/exam/classes/${klass.id}/curriculum`, ".sl-exam-board-brick");
    assert.equal(await page.$eval("#markdown-content h1", (heading) => heading.innerText.trim()), "Curriculum of 5XHBT");
    assert.match(await page.$eval(`[data-subject-head="${wmc.id}"]`, (head) => head.innerText), /your subject/);
    assert.doesNotMatch(await page.$eval(`[data-subject-head="${pose.id}"]`, (head) => head.innerText), /your subject/);
    assert.match(await sheetText(page), /You change for 5XHBT: BWMC\. Everything else is for reading/);
    // The column heads name the class's school years; the one of today says so.
    assert.deepEqual(await page.$$eval(".sl-exam-board-semester", (heads) => heads.slice(6).map((head) => head.innerText.replace(/\s+/g, " ").trim())).then((heads) => heads.map((head) => head.replace(/ running$/, ""))), [
      `4 WS ${yearOf(start - 1).name.slice(2)}`,
      `4 SS ${yearOf(start - 1).name.slice(2)}`,
      `5 WS ${yearOf(start).name.slice(2)}`,
      `5 SS ${yearOf(start).name.slice(2)}`,
    ]);
    assert.equal(await page.$$eval(".sl-exam-board-semester.is-running", (heads) => heads.length), 1);

    // Dragged into 5 WS: the brick says where the school has it, a marker stands there, an arrow leads over.
    await drag(page, brick(wmc.blocks.Kubernetes), cell(wmc.id, 5, 1));
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 5 WS")), ["Backend 4 WS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"]);
    assert.match(await page.$eval(brick(wmc.blocks.Kubernetes), (element) => element.innerText), /School: 4 SS/);
    assert.equal(await page.$eval(`${cell(wmc.id, 4, 2)} .sl-exam-board-marker`, (marker) => marker.innerText.trim()), "Kubernetes: the school here, 5XHBT in 5 WS");
    await page.waitForSelector(".sl-exam-board-links .sl-exam-board-departure", { timeout: 10000 });
    assert.match(await eventually(() => announced(page), (text) => /Kubernetes now stands in 5 WS for 5XHBT/.test(text)), /Kubernetes now stands in 5 WS for 5XHBT/);
    assert.equal(await eventually(() => focusedBlock(page), String(wmc.blocks.Kubernetes)), String(wmc.blocks.Kubernetes));
    assert.match(await sheetText(page), /Kubernetes[^]*School\s+4 SS[^]*5XHBT\s+5 WS, departs[^]*Back to the standard/);
    await shot(page, "class-departure");
    // The page as it stands, for a look in another browser (`SAFELEARN_TEST_SHOTS`): its styles read from the repository.
    if (shots) await writeFile(path.join(shots, "board-class.html"), (await page.content()).replace(/<script\b[^]*?<\/script>/g, "").replace(/(href|src)="\/(?!\/)/g, `$1="file://${path.join(import.meta.dirname, "..")}/`));
    // The school's standard and the lesson log follow: the first unchanged, the second with the block moved in.
    const school = await api(teacher, `/programmes/${made.programme}/board`);
    assert.equal(school.status, 200, JSON.stringify(school.json).slice(0, 300));
    assert.deepEqual(school.json.subjects.find((each) => each.curriculumId === wmc.id).blocks.filter((block) => block.title === "Kubernetes").map((block) => [block.grade, block.semester]), [[4, 2]], JSON.stringify(Object.keys(school.json)));
    const plan = (await api(teacher, `/courses/${klass.courseId}/plan`)).json;
    assert.deepEqual(plan.movedIn.map((each) => [each.title, each.school]), [["Kubernetes", { grade: 4, semester: 2 }]]);
    assert.equal(plan.classBoard.href, `/exam/classes/${klass.id}/curriculum`);
    await undo(page);
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 4 SS")), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);
    assert.equal(await page.$(".sl-exam-board-marker"), null);
    // By keyboard, then back with the sheet's button.
    await page.focus(brick(wmc.blocks.Kubernetes));
    await altArrow(page, "ArrowRight");
    await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 5 WS"));
    await click(page, '[data-focus="back-to-school"]');
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 4 SS")), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);
    assert.match(await eventually(() => announced(page), (text) => /Kubernetes is back where the school has the block: in 4 SS/.test(text)), /4 SS/);
    // A cell of another subject and a grade without lessons take nothing.
    await drag(page, brick(wmc.blocks.Kubernetes), cell(pose.id, 5, 2));
    await drag(page, brick(wmc.blocks.Kubernetes), cell(wmc.id, 3, 2));
    assert.deepEqual(await bricks(page, wmc.id), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);

    // The colleague's subject: no brick is draggable, the keys change nothing and say who does, the API refuses.
    assert.equal(await page.$$eval(`.sl-exam-board-cell[data-subject="${pose.id}"] .sl-exam-board-brick[data-draggable]`, (list) => list.length), 0);
    assert.equal(await page.$$eval(`.sl-exam-board-cell[data-subject="${wmc.id}"] .sl-exam-board-brick[data-draggable]`, (list) => list.length), 4);
    await page.focus(brick(pose.blocks.Threads));
    await altArrow(page, "ArrowRight");
    assert.match(await eventually(() => announced(page), (text) => /Who teaches BPOSE in 5XHBT changes it/.test(text)), /BPOSE/);
    assert.deepEqual(await bricks(page, pose.id), ["Loops 1 WS", "Threads 5 WS"]);
    assert.equal((await api(teacher, `/classes/${klass.id}/curriculum/blocks/${pose.blocks.Threads}`, { method: "PUT", body: { grade: 5, semester: 2 } })).status, 403);
    await click(page, brick(pose.blocks.Threads));
    await page.waitForFunction(() => /Threads/.test(document.querySelector(".sl-exam-board-sheet h2")?.innerText ?? ""), { timeout: 10000 });
    assert.match(await sheetText(page), /Who teaches BPOSE in 5XHBT changes it/);
    assert.equal(await page.$('[data-focus="need-search"]'), null, "needs are an admin's");
    // The school's standard is every teacher's to read, and nobody's but an admin's to change.
    await openPage(page, `/exam/programmes/${made.programme}`, ".sl-exam-board-brick");
    assert.equal(await page.$$eval(".sl-exam-board-brick[data-draggable]", (list) => list.length), 0);
    assert.match(await sheetText(page), /The administration changes the school's standard/);
    // The lesson log of the course: the block moved in says where the school has it and leads to the board.
    assert.equal((await api(teacher, `/classes/${klass.id}/curriculum/blocks/${wmc.blocks.Kubernetes}`, { method: "PUT", body: { grade: 5, semester: 1 } })).status, 200);
    const movedIn = `.sl-exam-plan-panel-block.is-moved-in[data-block="${wmc.blocks.Kubernetes}"]`;
    await openPage(page, `/exam/courses/${klass.courseId}/plan`, movedIn);
    assert.match(await page.$eval(movedIn, (block) => block.innerText), /Kubernetes[^]*School: 4 SS/);
    assert.equal(await page.$eval(".sl-exam-plan-board-link", (link) => link.getAttribute("href").replace(/\?.*/, "")), `/exam/classes/${klass.id}/curriculum`);
    // A student has no board.
    assert.equal((await api(student, `/classes/${klass.id}/curriculum`)).status, 403);
    assert.equal((await api(student, `/programmes/${made.programme}/board`)).status, 403);
  });

  test("the key date: the line, held and assessed by the day, a block left open, an earlier day and back to today", async () => {
    const page = teacher.page;
    const { wmc, klass } = made;
    await openPage(page, `/exam/classes/${klass.id}/curriculum`, ".sl-exam-board-line");
    const done = (id) => page.$eval(brick(id), (element) => element.querySelector(".sl-exam-board-done")?.title ?? null);
    const marks = (id) => page.$eval(brick(id), (element) => element.querySelector(".sl-exam-board-brick-marks")?.innerText.replace(/\s+/g, " ").trim() ?? "");
    // Today: Backend was held last year, Kubernetes was not and its semester is over, Architecture is held this year.
    assert.equal(await page.$eval(".sl-exam-board-date", (field) => field.value), today);
    assert.equal(await done(wmc.blocks.Backend), "held");
    assert.equal(await marks(wmc.blocks.Kubernetes), "open 0/1");
    assert.equal(await done(wmc.blocks.Architecture), "held");
    assert.deepEqual(await page.$$eval(".sl-exam-board-fill button", (buttons) => buttons.map((button) => `${button.innerText}:${button.getAttribute("aria-pressed")}`)), ["held:true", "assessed:false"]);
    assert.equal(await page.$eval('[data-focus="today"]', (button) => button.disabled), true);
    // The line stands inside the column of the semester that runs.
    const inside = await page.evaluate(() => {
      const line = document.querySelector(".sl-exam-board-line").getBoundingClientRect();
      const head = document.querySelector(".sl-exam-board-semester.is-running").getBoundingClientRect();
      return line.left >= head.left - 2 && line.left <= head.right + 2;
    });
    assert.ok(inside, "the key date's line stands in the running semester");
    await shot(page, "class-held");

    // Assessed: Backend's competence was assessed last year, Kubernetes' never.
    await click(page, '[data-focus="fill-assessed"]');
    await page.waitForFunction(() => document.querySelector('[data-focus="fill-assessed"]')?.getAttribute("aria-pressed") === "true", { timeout: 10000 });
    assert.match(page.url(), /[?&]fill=assessed\b/);
    assert.equal(await done(wmc.blocks.Backend), "assessed");
    assert.equal(await marks(wmc.blocks.Kubernetes), "not assessed");
    assert.equal(await done(wmc.blocks.Architecture), null);
    await shot(page, "class-assessed");
    await click(page, '[data-focus="fill-held"]');

    // A day in the first weeks of grade 4: nothing held yet, nothing open; the address keeps the day, Today returns.
    await openPage(page, `/exam/classes/${klass.id}/curriculum?date=${start - 1}-09-20`, ".sl-exam-board-line");
    assert.equal(await page.$eval(".sl-exam-board-date", (field) => field.value), `${start - 1}-09-20`);
    assert.equal(await done(wmc.blocks.Backend), null);
    assert.equal(await marks(wmc.blocks.Kubernetes), "");
    await click(page, '[data-focus="today"]');
    await page.waitForFunction((id) => document.querySelector(`.sl-exam-board-brick[data-block="${id}"] .sl-exam-board-done`) !== null, { timeout: 10000 }, wmc.blocks.Backend);
    assert.doesNotMatch(page.url(), /date=/);
  });

  test("competences: the row of a chosen subject edited in place, the sheet's wording, strike, own competence and the way back; highlighting", async () => {
    const page = teacher.page;
    const { wmc, klass, competences, legal } = made;
    await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${wmc.id}`, ".sl-exam-board-competence");
    const row = () => page.$$eval(".sl-exam-board-competence", (list) => list.map((each) => each.innerText.replace(/\s+/g, " ").trim()));
    assert.deepEqual(await row(), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    assert.equal(await page.$eval(`[data-subject-head="${wmc.id}"]`, (head) => head.getAttribute("aria-pressed")), "true");
    assert.match(await sheetText(page), /Web and Mobile Computing[^]*Lessons a week[^]*grade 4: 3, grade 5: 3[^]*Competences of the regulation \(2\)[^]*4\.1 Distributed systems[^]*5\.1 Parallel systems/);
    // Each competence stands in the semester of the block that carries it.
    assert.equal(await page.$eval(`[data-competence="${competences.k8s}"]`, (element) => getComputedStyle(element.closest(".sl-exam-board-cell")).gridColumnStart), "9");

    // A click opens one field; Escape keeps the wording, Enter stores the class's own.
    await click(page, `[data-competence="${competences.cqrs}"]`);
    await page.waitForSelector(`[data-competence-field="${competences.cqrs}"]`, { timeout: 10000 });
    await page.keyboard.type(" and more");
    await page.keyboard.press("Escape");
    assert.deepEqual(await eventually(row, (list) => list.length === 3), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    assert.match(page.url(), new RegExp(`subject=${wmc.id}`), "Escape in the field leaves the subject chosen");
    await click(page, `[data-competence="${competences.cqrs}"]`);
    await page.waitForSelector(`[data-competence-field="${competences.cqrs}"]`, { timeout: 10000 });
    await page.keyboard.type("Explain CQRS and event sourcing");
    await page.keyboard.press("Enter");
    assert.deepEqual(await eventually(row, (list) => /event sourcing/.test(list.join())), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS and event sourcing changed in 5XHBT"]);
    assert.match(await eventually(() => announced(page), (text) => /Wording changed for 5XHBT/.test(text)), /The school's standard stays/);
    assert.equal((await api(teacher, `/curricula/${wmc.id}/subject`)).json.competences.find((each) => each.id === competences.cqrs).name, "Explain CQRS");

    // In the sheet: the legal competence opened, the way back to the school's wording, a strike, a competence of the class's own.
    // The pencil at the legal competence opens it, as its row does.
    assert.equal(await page.$eval(`[data-legal-edit="${legal}"]`, (button) => `${button.title} ${button.getAttribute("aria-pressed")}`), "Edit the competences of 5.1 false");
    await click(page, `[data-legal-edit="${legal}"]`);
    await page.waitForSelector(`[data-comp="${competences.cqrs}"] input`, { timeout: 10000 });
    assert.equal(await page.$eval(`[data-legal-edit="${legal}"]`, (button) => button.getAttribute("aria-pressed")), "true");
    assert.equal(await page.$eval(`[data-legal-toggle="${legal}"]`, (button) => button.getAttribute("aria-expanded")), "true");
    assert.match(page.url(), new RegExp(`legal=${legal}\\b`));
    assert.match(await page.$eval(`[data-legal-item="${legal}"]`, (item) => item.innerText), /Regulation\s+5 WS[^]*School\s+5\.[^]*5XHBT\s+5\.[^]*Carried by[^]*Architecture/);
    await click(page, `[data-comp="${competences.cqrs}"] button[title^="Back to the school's wording"]`);
    assert.deepEqual(await eventually(row, (list) => !/changed/.test(list.join())), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    await page.type(`[data-add-to="${legal}"]`, "Use Kafka Streams");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => /5XHBT only/.test(document.querySelector(".sl-exam-board-sheet")?.innerText ?? ""), { timeout: 10000 });
    assert.match(await page.$eval(`[data-legal-item="${legal}"] .sl-exam-board-comps`, (list) => list.innerText.replace(/\s+/g, " ")), /5\.1\.2[^]*5XHBT only/);
    await click(page, `[data-comp="${competences.cqrs}"] button[title^="Strike competence"]`);
    await page.waitForFunction(() => /struck in 5XHBT/.test(document.querySelector(".sl-exam-board-sheet")?.innerText ?? ""), { timeout: 10000 });
    // Struck: out of the row, kept in the sheet with its label, the own one's label unchanged.
    assert.deepEqual(await row(), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.2 Use Kafka Streams 5XHBT only"]);
    await shot(page, "class-competences");
    await click(page, `[data-comp="${competences.cqrs}"] button[title^="Take"]`);
    assert.deepEqual(await eventually(row, (list) => list.length === 4), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS", "5.1.2 Use Kafka Streams 5XHBT only"]);
    // Nothing of the class's shows in the school's standard.
    assert.deepEqual((await api(teacher, `/programmes/${made.programme}/board`)).json.subjects.find((each) => each.curriculumId === wmc.id).competences.map((each) => each.name), ["Develop REST", "Run Kubernetes", "Explain CQRS"]);

    // Pointing at a legal competence marks the bricks that carry it.
    await page.hover(`[data-legal-toggle="${legal}"]`);
    assert.deepEqual(await eventually(() => page.$$eval(".sl-exam-board-brick.is-highlighted", (list) => list.map((each) => each.querySelector(".sl-exam-board-brick-title").lastChild.textContent.trim())), (list) => list.length > 0), ["Architecture"]);
    // The own competence removed again; Escape on the board gives the subject up.
    const own = (await api(teacher, `/classes/${klass.id}/curriculum`)).json.subjects.find((each) => each.curriculumId === wmc.id).competences.find((each) => each.own);
    assert.equal((await api(teacher, `/classes/${klass.id}/curriculum/competences/${own.id}`, { method: "DELETE" })).status, 200);
    await page.focus(`[data-subject-head="${wmc.id}"]`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector(".sl-exam-board-competence") === null, { timeout: 10000 });
    assert.doesNotMatch(page.url(), /subject=/);
  });

  test("both themes and a phone: readable bricks and tiles, the sheet below the board, nothing wider than the screen; the links that lead here", async () => {
    const page = teacher.page;
    const { wmc, klass } = made;
    const before = page.viewport();
    try {
      await openPage(page, `/exam/classes/${klass.id}/curriculum?block=${wmc.blocks.Queues}`, ".sl-exam-board-brick.is-chosen");
      const setDark = (dark) => page.evaluate((on) => document.querySelectorAll("body, #markdown-content").forEach((element) => element.classList.toggle("dark-mode", on)), dark);
      const tones = () =>
        page.evaluate(() => {
          const brightness = (colour) => {
            const [r, g, b] = colour.match(/[\d.]+/g).map(Number);
            return (r * 299 + g * 587 + b * 114) / 1000;
          };
          const ground = (element) => {
            for (let each = element; each; each = each.parentElement) {
              const colour = getComputedStyle(each).backgroundColor;
              if (!/rgba\(.*, 0\)$|transparent/.test(colour)) return colour;
            }
            return "rgb(255, 255, 255)";
          };
          return [".sl-exam-board-semester", ".sl-exam-board-subject small", ".sl-exam-board-sheet h2", ".sl-exam-board-cell.is-off"].map((selector) => {
            const element = document.querySelector(selector);
            return [brightness(ground(element)) < 128, brightness(getComputedStyle(element).color) >= 128];
          });
        });
      assert.deepEqual(await tones(), [[false, false], [false, false], [false, false], [false, false]], "light: dark text on light grounds");
      // The subject's name stands in white on its family's colour in both themes.
      const tile = () => page.$eval(".sl-exam-board-subject .sl-exam-board-tile", (element) => [getComputedStyle(element).color, getComputedStyle(element).backgroundColor !== "rgba(0, 0, 0, 0)"]);
      assert.deepEqual(await tile(), ["rgb(255, 255, 255)", true]);
      await setDark(true);
      assert.deepEqual(await tones(), [[true, true], [true, true], [true, true], [true, true]], "dark: light text on dark grounds");
      assert.deepEqual(await tile(), ["rgb(255, 255, 255)", true]);
      // The buttons fade to the theme's colours: the picture is taken once they have.
      if (shots) await new Promise((resolve) => setTimeout(resolve, 600));
      await shot(page, "class-dark");
      await setDark(false);
      // The head and the subject column stay in place while the board scrolls.
      const stuck = await page.evaluate(() => {
        const scroll = document.querySelector(".sl-exam-board-scroll");
        scroll.scrollLeft = 200;
        const frame = scroll.getBoundingClientRect();
        const head = document.querySelector(".sl-exam-board-subject").getBoundingClientRect();
        return Math.abs(head.left - frame.left) <= 2;
      });
      assert.ok(stuck, "the subject column stays at the left edge");

      await page.setViewport({ width: 390, height: 844 });
      await openPage(page, `/exam/classes/${klass.id}/curriculum`, ".sl-exam-board-brick");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "no sideways scrolling of the page");
      const below = await page.evaluate(() => document.querySelector(".sl-exam-board-sheet").getBoundingClientRect().top >= document.querySelector(".sl-exam-board-scroll").getBoundingClientRect().bottom - 1);
      assert.ok(below, "the sheet stands below the board");
      assert.ok(await page.evaluate(() => document.querySelector(".sl-exam-board-scroll").scrollWidth > document.querySelector(".sl-exam-board-scroll").clientWidth), "the board scrolls in its own frame");
      await shot(page, "class-phone");
      await page.setViewport(before);

      // The links: a class's page, a curriculum's first page, the list of curricula.
      await openPage(page, `/exam/classes/${klass.id}`, ".sl-exam-class-curriculum");
      assert.equal(await page.$eval(".sl-exam-class-curriculum", (link) => link.getAttribute("href").replace(/\?.*/, "")), `/exam/classes/${klass.id}/curriculum`);
      await openPage(page, `/exam/curricula/${wmc.id}`, ".sl-exam-subject-programmes a");
      assert.match(await page.$eval(".sl-exam-subject-programmes a", (link) => link.getAttribute("href")), new RegExp(`^/exam/programmes/${made.programme}\\?subject=${wmc.id}`));
      await openPage(page, "/exam/curricula", ".sl-exam-curricula-programmes a");
      assert.equal(await page.$eval(".sl-exam-curricula-programmes a", (link) => link.getAttribute("href").replace(/\?.*/, "")), `/exam/programmes/${made.programme}`);
      // The Planning list of the bar leads to the board from every page: to the chosen class's, to the school's standard without one.
      const boardEntry = () => page.$eval('[data-entry="board"]', (entry) => `${entry.textContent.trim()} ${entry.dataset.href}`).catch(() => null);
      await openPage(page, `/exam/classes/${klass.id}`, ".sl-exam-class-curriculum");
      assert.equal(await boardEntry(), `Curriculum board /exam/classes/${klass.id}/curriculum`);
      await openPage(page, "/exam/curricula", ".sl-exam-curricula-programmes a");
      assert.equal(await boardEntry(), `Curriculum board /exam/programmes/${made.programme}`);
      // The switch above the board leads from the class to the school's standard.
      await openPage(page, `/exam/classes/${klass.id}/curriculum`, '[data-focus="layer"]');
      assert.deepEqual(await page.$$eval('[data-focus="layer"] option', (options) => options.map((option) => `${option.innerText}${option.selected ? "*" : ""}`)), ["The school's standard", "5XHBT*"]);
      await page.select('[data-focus="layer"]', "school");
      await page.waitForFunction(() => /school's standard/.test(document.querySelector("#markdown-content h1")?.innerText ?? ""), { timeout: 20000 });
    } finally {
      await page.setViewport(before);
    }
  });
});
