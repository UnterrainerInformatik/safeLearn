/**
 * The board of a study programme and of a class (`class-curriculum`), in the
 * browser: the grid of subjects and semesters, a block moved by dragging and
 * by keyboard with its announcement and Undo, a class's departure with its
 * marker and arrow, a line's board with its owners and the copy offered to
 * anybody else, the line a class follows and the way back to one, what a
 * block covers, what a block needs, the tray of offered blocks with taking,
 * giving back and leaving out (`subject-blocks`), the key date with both fillings, the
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

import { applicationUrl, click, eventually, keepEvidenceOnFailure, openPage, reauthenticate, setPreferences, sharedSession, shutdown, undoAndWait, useExamModule } from "./harness.js";
import { setBlockNeeds, setLineBlock, setLineBlockUse, setLineItemUse } from "../exam/class-curriculum.js";
import { createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence } from "../exam/competences.js";
import { addBlock, addItems, createCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { parsePeriods } from "../exam/client/periods.js";
import { createColumn, deleteColumn, setResult } from "../exam/gradebook.js";
import { createLine } from "../exam/lines.js";
import { setNotDone } from "../exam/planned-setup.js";
import { setProgramme } from "../exam/programmes.js";
import { scanFiles } from "../obsidian.js";
import { defaultLine, enterLessons, enterTeacher, tickItem } from "./exam-fixtures.js";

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
  /** With `SAFELEARN_TEST_SHOTS`: a picture, and the page's markup beside it, which another browser can lay out with the real stylesheets. */
  const shot = async (page, name) => {
    if (!shots) return;
    await page.screenshot({ path: path.join(shots, `board-${name}.png`), fullPage: true });
    await writeFile(path.join(shots, `board-${name}.html`), await page.content());
  };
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
  /** The entries of the switch between the school's standard, the lines and the classes, by their group; the chosen one with a star. */
  const layers = (page) =>
    page.$eval('[data-focus="layer"]', (select) =>
      Object.fromEntries([
        ["", [...select.children].filter((child) => child.tagName === "OPTION").map((option) => `${option.innerText}${option.selected ? "*" : ""}`)],
        ...[...select.querySelectorAll("optgroup")].map((group) => [group.label, [...group.querySelectorAll("option")].map((option) => `${option.innerText}${option.selected ? "*" : ""}`).sort()]),
      ])
    );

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
      // The default line `Standard`, owned by nobody: each competence is covered by the block of its page and ticked there.
      const standard = defaultLine(db, wmc.id);
      const competence = (legalId, name, corpusPath) => {
        const id = addCompetence(db, standard, { name, legalId });
        tickItem(db, standard, id, { path: corpusPath });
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
      // A colleague's line, a copy of `Standard` that teaches Kubernetes a semester later.
      const colleague = createLine(db, wmc.id, { name: "Colleague", copyOf: standard }, { username: "board-colleague" });
      setLineBlock(db, colleague, wmc.blocks.Kubernetes, { grade: 5, semester: 1 }, { programmeId: programme, username: "board-colleague" });
      made = { wmc, pose, programme, legal, competences, klass: klassNow, standard, colleague };
    } finally {
      db.close();
    }
  });

  // Each check starts from the same lines: the default line `Standard` without owners, the colleague's line, and a fresh
  // copy of `Standard` that is the teacher's; no class has chosen a line or is planned for itself.
  beforeEach(() => {
    const { db } = openDatabase(run.databasePath);
    try {
      db.exec("DELETE FROM class_line; DELETE FROM line WHERE name IS NULL OR name NOT IN ('Standard', 'Colleague')");
      made.mine = createLine(db, made.wmc.id, { name: "Mine", copyOf: made.standard }, { username: teacher.username.toLowerCase() });
    } finally {
      db.close();
    }
  });

  after(async () => {
    await shutdown();
  });

  test("the school's standard: the grid, a block moved by keyboard with its announcement and Undo, a need added and what stands before it; no calendar; no competences, and the way to the default line", async () => {
    const page = admin.page;
    const { wmc, pose, programme } = made;
    await openPage(page, `/exam/programmes/${programme}`, ".sl-exam-board-brick");
    assert.equal(await page.$eval("#markdown-content h1", (heading) => heading.innerText.trim()), "Board Test: the school's standard");
    assert.deepEqual(await page.$$eval(".sl-exam-board-semester[data-column] strong", (heads) => heads.map((head) => head.innerText)), ["1 WS", "1 SS", "2 WS", "2 SS", "3 WS", "3 SS", "4 WS", "4 SS", "5 WS", "5 SS"]);
    assert.deepEqual(await page.$$eval(".sl-exam-board-subject", (heads) => heads.map((head) => head.innerText.replace(/\s+/g, " ").trim())), ["BPOSE Programming", "BWMC Web and Mobile Computing"]);
    assert.deepEqual(await bricks(page, wmc.id), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);
    // The grades the table of lessons names no lessons for are set apart, and said to a screen reader.
    assert.equal(await page.$$eval(`.sl-exam-board-cell[data-subject="${wmc.id}"].is-off`, (cells) => cells.length), 6);
    assert.equal(await page.$eval(`${cell(wmc.id, 1, 1)} .sl-exam-visually-hidden`, (text) => text.innerText), "not taught");
    // No calendar: the key date and the filling are off, and the page says why.
    assert.equal(await page.$eval(".sl-exam-board-range", (range) => range.disabled), true);
    assert.deepEqual(await page.$$eval(".sl-exam-board-fill button", (buttons) => buttons.map((button) => button.disabled)), [true, true]);
    assert.match(await page.$eval(".sl-exam-board-no-calendar", (note) => note.innerText), /The school's standard has no calendar/);
    assert.equal(await page.$(".sl-exam-board-line"), null);
    assert.match(await sheetText(page), /To agree[^]*You change the school's standard[^]*Before what it needs \(0\)[^]*In the same semester \(0\)/);
    // The switch: the school's standard, the lines of the programme's subjects named with their subject, the classes.
    assert.deepEqual(await layers(page), { "": ["The school's standard*"], Lines: ["BWMC: Colleague", "BWMC: Mine", "BWMC: Standard"], Classes: ["5XHBT"] });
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
    // What a block covers belongs to a line: the school's sheet says so and offers no means to add.
    assert.match(await sheetText(page), /The school's standard holds no competences; they belong to the lines\.\s*Open the default line Standard/);
    assert.equal(await page.$('[data-focus="cover-add"]'), null);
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

    // A subject chosen on the school's standard: its row shows no competence and no field, says that they belong to lines and leads to the default line's board.
    await openPage(page, `/exam/programmes/${programme}?subject=${wmc.id}`, ".sl-exam-board-competences-none");
    assert.equal(await page.$(".sl-exam-board-competence"), null);
    assert.equal(await page.$("[data-legal-edit]"), null, "no pencil: the school's standard holds no competences");
    assert.match(await page.$eval(".sl-exam-board-competences-none", (note) => note.innerText.replace(/\s+/g, " ")), /The school's standard holds no competences; they belong to the lines\. Open the default line Standard/);
    assert.match(await page.$eval(".sl-exam-board-competences-none a", (link) => link.getAttribute("href")), new RegExp(`^/exam/programmes/${programme}\\?(.*&)?line=${made.standard}\\b`));
    await click(page, ".sl-exam-board-competences-none a");
    await page.waitForFunction(() => /line Standard/.test(document.querySelector("#markdown-content h1")?.innerText ?? ""), { timeout: 20000 });
    await page.waitForSelector(".sl-exam-board-brick", { timeout: 20000 });
    // An admin changes every line: the line without owners is the administration's.
    assert.equal(await page.$eval("#markdown-content h1", (heading) => heading.innerText.trim()), "BWMC: line Standard (nobody)");
    assert.equal(await page.$$eval(`.sl-exam-board-cell[data-subject="${wmc.id}"] .sl-exam-board-brick[data-draggable]`, (list) => list.length), 4);
    assert.equal(await page.$$eval(`.sl-exam-board-cell[data-subject="${pose.id}"] .sl-exam-board-brick[data-draggable]`, (list) => list.length), 0, "another subject stands as the school has it");
  });

  test("a line's board as its owner: the heading, the address, no calendar, a block moved with marker, arrow and Undo; competences in the row and the sheet; what a block covers", async () => {
    const page = teacher.page;
    const { wmc, pose, programme, competences, legal, mine, standard } = made;
    await openPage(page, `/exam/programmes/${programme}?line=${mine}`, ".sl-exam-board-brick");
    assert.match(await page.$eval("#markdown-content h1", (heading) => heading.innerText.trim()), /^BWMC: line Mine \(.+\)$/);
    assert.match(page.url(), new RegExp(`[?&]line=${mine}\\b`));
    assert.equal((await layers(page)).Lines.find((each) => each.endsWith("*")), "BWMC: Mine*");
    // A line has no calendar: no key date, no date line, no filling.
    assert.equal(await page.$eval(".sl-exam-board-range", (range) => range.disabled), true);
    assert.deepEqual(await page.$$eval(".sl-exam-board-fill button", (buttons) => buttons.map((button) => button.disabled)), [true, true]);
    assert.match(await page.$eval(".sl-exam-board-no-calendar", (note) => note.innerText), /A line has no calendar/);
    assert.equal(await page.$(".sl-exam-board-line"), null);
    assert.equal(await page.$(".sl-exam-board-done"), null);
    // The row of the line's subject says whose it is; every other row stands as the school has it, for reading.
    assert.match(await page.$eval(`[data-subject-head="${wmc.id}"]`, (head) => head.innerText), /your line/);
    assert.doesNotMatch(await page.$eval(`[data-subject-head="${pose.id}"]`, (head) => head.innerText), /your/);
    assert.equal(await page.$$eval(`.sl-exam-board-cell[data-subject="${wmc.id}"] .sl-exam-board-brick[data-draggable]`, (list) => list.length), 4);
    assert.equal(await page.$$eval(`.sl-exam-board-cell[data-subject="${pose.id}"] .sl-exam-board-brick[data-draggable]`, (list) => list.length), 0);
    assert.match(await sheetText(page), /You change the line Mine of BWMC[^]*Departures of Mine \(0\)/);
    assert.equal(await page.$('[data-focus="copy-line"]'), null, "no copy is offered to an owner");

    // By keyboard: the line's place, a marker in the school's, one arrow, announced with the line's name, Undo.
    await page.focus(brick(wmc.blocks.Kubernetes));
    await altArrow(page, "ArrowRight");
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 5 WS")), ["Backend 4 WS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"]);
    assert.match(await eventually(() => announced(page), (text) => /Kubernetes stands in 5 WS in the line Mine now/.test(text)), /Kubernetes stands in 5 WS in the line Mine now/);
    assert.equal(await eventually(() => focusedBlock(page), String(wmc.blocks.Kubernetes)), String(wmc.blocks.Kubernetes));
    assert.match(await page.$eval(brick(wmc.blocks.Kubernetes), (element) => element.innerText), /School: 4 SS/);
    assert.equal(await page.$eval(`${cell(wmc.id, 4, 2)} .sl-exam-board-marker`, (marker) => marker.innerText.trim()), "Kubernetes: the school here, Mine in 5 WS");
    await page.waitForSelector(".sl-exam-board-links .sl-exam-board-departure", { timeout: 10000 });
    assert.equal(await page.$$eval(".sl-exam-board-links .sl-exam-board-departure", (arrows) => arrows.length), 1);
    assert.match(await sheetText(page), /Kubernetes[^]*School\s+4 SS[^]*Mine\s+5 WS, departs[^]*Back to the standard/);
    await shot(page, "line-departure");
    // The school's standard and the line it was copied from stay.
    const placeOf = async (address) => (await api(teacher, address)).json.subjects.find((each) => each.curriculumId === wmc.id).blocks.filter((block) => block.title === "Kubernetes").map((block) => [block.grade, block.semester]);
    assert.deepEqual(await placeOf(`/programmes/${programme}/board`), [[4, 2]]);
    assert.deepEqual(await placeOf(`/programmes/${programme}/lines/${standard}/board`), [[4, 2]]);
    assert.deepEqual(await placeOf(`/programmes/${programme}/lines/${mine}/board`), [[5, 1]]);
    await undo(page);
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 4 SS")), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);
    assert.equal(await page.$(".sl-exam-board-marker"), null);
    // Dragged as well; a brick of another subject does not move and says why.
    await drag(page, brick(wmc.blocks.Kubernetes), cell(wmc.id, 5, 2));
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 5 SS")), ["Backend 4 WS", "Architecture 5 WS", "Queues 5 SS", "Kubernetes 5 SS"]);
    assert.equal((await api(teacher, `/programmes/${programme}/lines/${mine}/blocks/${wmc.blocks.Kubernetes}`, { method: "PUT", body: { school: true } })).status, 200);
    await page.focus(brick(pose.blocks.Threads));
    await altArrow(page, "ArrowRight");
    assert.match(await eventually(() => announced(page), (text) => /is a line of another subject/.test(text)), /Mine is a line of another subject; BPOSE is shown as the school has it/);
    assert.deepEqual(await bricks(page, pose.id), ["Loops 1 WS", "Threads 5 WS"]);

    // The subject chosen: the line's competences in the row, one field at a time; the sheet names the line and its owners.
    const row = () => page.$$eval(".sl-exam-board-competence", (list) => list.map((each) => each.innerText.replace(/\s+/g, " ").trim()));
    await openPage(page, `/exam/programmes/${programme}?line=${mine}&subject=${wmc.id}`, ".sl-exam-board-competence");
    assert.deepEqual(await row(), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    assert.match(await sheetText(page), /Web and Mobile Computing[^]*Line[^]*Mine\. Owners: .+\.[^]*Competences of the regulation \(2\)/);
    await click(page, `[data-competence="${competences.rest}"]`);
    await page.waitForSelector(`[data-competence-field="${competences.rest}"]`, { timeout: 10000 });
    assert.equal(await page.$$eval("[data-competence-field]", (fields) => fields.length), 1, "one field, every other competence is still text");
    await page.keyboard.type("Develop REST services");
    await page.keyboard.press("Enter");
    assert.deepEqual(await eventually(row, (list) => /services/.test(list.join())), ["4.1.1 Develop REST services", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    assert.match(await eventually(() => announced(page), (text) => /Competence saved in Mine/.test(text)), /Competence saved in Mine/);
    assert.equal(await page.$(".sl-exam-board-mark"), null, "a line has no marks of a class");
    assert.deepEqual((await api(teacher, `/lines/${standard}`)).json.competences.map((each) => each.name), ["Develop REST", "Run Kubernetes", "Explain CQRS"], "the line it was copied from keeps its wording");
    // In the sheet: the pencil opens a legal competence; one is added to the line and stands, covered by no block, in the first semester of its grade.
    await click(page, `[data-legal-edit="${legal}"]`);
    await page.waitForSelector(`[data-add-to="${legal}"]`, { timeout: 10000 });
    assert.equal(await page.$eval(`[data-legal-edit="${legal}"]`, (button) => `${button.title} ${button.getAttribute("aria-pressed")}`), "Edit the competences of 5.1 true");
    await page.type(`[data-add-to="${legal}"]`, "Use Kafka Streams");
    await page.keyboard.press("Enter");
    assert.deepEqual(await eventually(row, (list) => list.length === 4), ["4.1.1 Develop REST services", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS", "5.1.2 Use Kafka Streams"]);
    const kafka = (await api(teacher, `/lines/${mine}`)).json.competences.find((each) => each.name === "Use Kafka Streams");
    assert.deepEqual(kafka.blocks, []);
    assert.equal(await page.$eval(`[data-competence="${kafka.id}"]`, (element) => getComputedStyle(element.closest(".sl-exam-board-cell")).gridColumnStart), "10");

    // A block chosen: what it covers in the line, one of the line's competences added, taken away again, a new one covered at once.
    await click(page, brick(wmc.blocks.Backend));
    await page.waitForSelector('[data-focus="cover-add"]', { timeout: 10000 });
    const covered = () => page.$$eval(".sl-exam-board-sheet [data-comp] .sl-exam-board-label", (labels) => labels.map((label) => label.innerText.trim()));
    assert.deepEqual(await covered(), ["4.1.1"]);
    assert.deepEqual(await page.$$eval('[data-focus="cover-add"] option', (options) => options.map((option) => option.innerText)), ["Add a competence …", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS", "5.1.2 Use Kafka Streams"]);
    await page.select('[data-focus="cover-add"]', String(kafka.id));
    assert.deepEqual(await eventually(covered, (list) => list.length === 2), ["4.1.1", "5.1.2"]);
    assert.match(await eventually(() => announced(page), (text) => /Backend now covers 5\.1\.2/.test(text)), /Backend now covers 5\.1\.2/);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.focus ?? null), "cover-add");
    assert.match(await sheetText(page), /Competences \(2\)[^]*4\.1 Distributed systems[^]*5\.1 Parallel systems/);
    await shot(page, "line-block-sheet");
    await click(page, `.sl-exam-board-sheet [data-remove-comp="${kafka.id}"]`);
    assert.deepEqual(await eventually(covered, (list) => list.length === 1), ["4.1.1"]);
    assert.match(await eventually(() => announced(page), (text) => /Backend no longer covers 5\.1\.2/.test(text)), /Backend no longer covers 5\.1\.2/);
    assert.ok((await api(teacher, `/lines/${mine}`)).json.competences.some((each) => each.id === kafka.id), "taken out of what the block covers, it stays in the line");
    await page.type('[data-focus="cover-new"]', "Secure REST");
    await page.keyboard.press("Enter");
    assert.deepEqual(await eventually(covered, (list) => list.length === 2), ["4.1.1", "4.1.3"]);
    const held = (await api(teacher, `/lines/${mine}`)).json;
    assert.deepEqual(held.competences.find((each) => each.name === "Secure REST").blocks, [wmc.blocks.Backend]);
    assert.equal((await api(teacher, `/lines/${standard}`)).json.competences.length, 3);
    // Removed from the line in the subject's sheet: announced with the ticks that went.
    await openPage(page, `/exam/programmes/${programme}?line=${mine}&subject=${wmc.id}&legal=${legal}`, `[data-remove-comp="${competences.cqrs}"]`);
    await click(page, `[data-remove-comp="${competences.cqrs}"]`);
    assert.deepEqual(await eventually(row, (list) => list.length === 4 && !/CQRS/.test(list.join())), ["4.1.1 Develop REST services", "4.1.3 Secure REST", "4.1.2 Run Kubernetes", "5.1.1 Use Kafka Streams"]);
    assert.match(await eventually(() => announced(page), (text) => /removed from Mine/.test(text)), /Competence .Explain CQRS. removed from Mine\. 1 tick went with it\./);
    await undo(page);
    assert.deepEqual(await eventually(row, (list) => list.length === 5), ["4.1.1 Develop REST services", "4.1.3 Secure REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS", "5.1.2 Use Kafka Streams"]);
  });

  test("a colleague's line: no brick moves, the sheet names the owners and offers a copy, which is the session's own; a student has no board", async () => {
    const page = teacher.page;
    const { wmc, programme, colleague, competences } = made;
    await openPage(page, `/exam/programmes/${programme}?line=${colleague}`, ".sl-exam-board-brick");
    assert.equal(await page.$eval("#markdown-content h1", (heading) => heading.innerText.trim()), "BWMC: line Colleague (board-colleague)");
    // The line's own place shows as a class's does: the words, the marker, one arrow.
    assert.deepEqual(await bricks(page, wmc.id), ["Backend 4 WS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"]);
    assert.equal(await page.$eval(`${cell(wmc.id, 4, 2)} .sl-exam-board-marker`, (marker) => marker.innerText.trim()), "Kubernetes: the school here, Colleague in 5 WS");
    assert.equal(await page.$$eval(".sl-exam-board-brick[data-draggable]", (list) => list.length), 0);
    assert.doesNotMatch(await page.$eval(`[data-subject-head="${wmc.id}"]`, (head) => head.innerText), /your line/);
    assert.match(await sheetText(page), /The line Colleague is changed by its owners: board-colleague\.[^]*To plan in your own way, copy Colleague/);
    await page.focus(brick(wmc.blocks.Backend));
    await altArrow(page, "ArrowRight");
    assert.match(await eventually(() => announced(page), (text) => /changed by its owners/.test(text)), /board-colleague/);
    assert.deepEqual(await bricks(page, wmc.id), ["Backend 4 WS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"]);
    const refused = await api(teacher, `/programmes/${programme}/lines/${colleague}/blocks/${wmc.blocks.Backend}`, { method: "PUT", body: { grade: 4, semester: 2 } });
    assert.deepEqual([refused.status, refused.json.owners.map((owner) => owner.username)], [403, ["board-colleague"]]);
    // Its competences are text in the row and in the sheet, with no pencil.
    await click(page, `[data-subject-head="${wmc.id}"]`);
    await page.waitForSelector(".sl-exam-board-competence", { timeout: 10000 });
    assert.equal(await page.$eval(`[data-competence="${competences.rest}"]`, (element) => element.tagName), "DIV");
    assert.equal(await page.$("[data-legal-edit]"), null);
    assert.match(await page.$eval(".sl-exam-board-competences-head", (head) => head.innerText), /read only/);
    await shot(page, "line-foreign");
    // The copy: named, created, and opened as the session's own line with everything the line held.
    await page.type('[data-focus="copy-line-name"]', "Copy of Colleague");
    await click(page, '[data-focus="copy-line"]');
    await page.waitForFunction(() => /line Copy of Colleague/.test(document.querySelector("#markdown-content h1")?.innerText ?? ""), { timeout: 20000 });
    await page.waitForSelector(".sl-exam-board-brick[data-draggable]", { timeout: 20000 });
    assert.match(await page.$eval(`[data-subject-head="${wmc.id}"]`, (head) => head.innerText), /your line/);
    assert.deepEqual(await bricks(page, wmc.id), ["Backend 4 WS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"]);
    assert.match(await sheetText(page), /You change the line Copy of Colleague of BWMC/);
    // A name that is taken is told, and the page stays.
    await openPage(page, `/exam/programmes/${programme}?line=${colleague}`, '[data-focus="copy-line-name"]');
    await page.type('[data-focus="copy-line-name"]', "Mine");
    await click(page, '[data-focus="copy-line"]');
    await page.waitForFunction(() => /already has a line named Mine/.test(document.body.innerText), { timeout: 10000 });
    assert.match(page.url(), new RegExp(`line=${colleague}\\b`));
    // A student has no board of a line.
    assert.equal((await api(student, `/programmes/${programme}/lines/${colleague}/board`)).status, 403);
    assert.equal((await api(student, `/curricula/${wmc.id}/lines`)).status, 403);
  });

  test("a class's board as its teacher: the own subject dragged cuts the class loose, with marker, arrow and Undo; back to the standard; the colleague's subject for reading", async () => {
    const page = teacher.page;
    const { wmc, pose, klass } = made;
    const follows = async () => (await api(teacher, `/classes/${klass.id}/curriculum`)).json.subjects.find((each) => each.curriculumId === wmc.id).follows;
    await openPage(page, `/exam/classes/${klass.id}/curriculum`, ".sl-exam-board-brick");
    assert.equal(await page.$eval("#markdown-content h1", (heading) => heading.innerText.trim()), "Curriculum of 5XHBT");
    assert.match(await page.$eval(`[data-subject-head="${wmc.id}"]`, (head) => head.innerText), /your subject/);
    assert.doesNotMatch(await page.$eval(`[data-subject-head="${pose.id}"]`, (head) => head.innerText), /your subject/);
    assert.match(await sheetText(page), /You change for 5XHBT: BWMC\. Everything else is for reading/);
    // The column heads name the class's school years; the one of today says so.
    assert.deepEqual(await page.$$eval(".sl-exam-board-semester[data-column]", (heads) => heads.slice(6).map((head) => head.innerText.replace(/\s+/g, " ").trim())).then((heads) => heads.map((head) => head.replace(/ running$/, ""))), [
      `4 WS ${yearOf(start - 1).name.slice(2)}`,
      `4 SS ${yearOf(start - 1).name.slice(2)}`,
      `5 WS ${yearOf(start).name.slice(2)}`,
      `5 SS ${yearOf(start).name.slice(2)}`,
    ]);
    assert.equal(await page.$$eval(".sl-exam-board-semester.is-running", (heads) => heads.length), 1);
    assert.deepEqual([(await follows()).own, (await follows()).line.name], [false, "Standard"]);

    // Dragged into 5 WS: the class is planned for itself from now on, which the page says with the line's name; the brick
    // says where the school has it, a marker stands there, an arrow leads over.
    await drag(page, brick(wmc.blocks.Kubernetes), cell(wmc.id, 5, 1));
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 5 WS")), ["Backend 4 WS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"]);
    assert.match(await page.$eval(brick(wmc.blocks.Kubernetes), (element) => element.innerText), /School: 4 SS/);
    assert.equal(await page.$eval(`${cell(wmc.id, 4, 2)} .sl-exam-board-marker`, (marker) => marker.innerText.trim()), "Kubernetes: the school here, 5XHBT in 5 WS");
    await page.waitForSelector(".sl-exam-board-links .sl-exam-board-departure", { timeout: 10000 });
    assert.match(
      await eventually(() => announced(page), (text) => /Kubernetes now stands in 5 WS for 5XHBT/.test(text)),
      /5XHBT now plans this subject for itself: a copy of the line Standard\. The line stays as it is\. Kubernetes now stands in 5 WS for 5XHBT/
    );
    assert.equal(await eventually(() => focusedBlock(page), String(wmc.blocks.Kubernetes)), String(wmc.blocks.Kubernetes));
    assert.match(await sheetText(page), /Kubernetes[^]*School\s+4 SS[^]*5XHBT\s+5 WS, departs[^]*Back to the standard/);
    assert.deepEqual([(await follows()).own, (await follows()).line.copiedFrom.name], [true, "Standard"]);
    await shot(page, "class-departure");
    // The page as it stands, for a look in another browser (`SAFELEARN_TEST_SHOTS`): its styles read from the repository.
    if (shots) await writeFile(path.join(shots, "board-class.html"), (await page.content()).replace(/<script\b[^]*?<\/script>/g, "").replace(/(href|src)="\/(?!\/)/g, `$1="file://${path.join(import.meta.dirname, "..")}/`));
    // The school's standard, the line and the lesson log follow: the first two unchanged, the third with the block moved in.
    const placeOf = async (address) => (await api(teacher, address)).json.subjects.find((each) => each.curriculumId === wmc.id).blocks.filter((block) => block.title === "Kubernetes").map((block) => [block.grade, block.semester]);
    assert.deepEqual(await placeOf(`/programmes/${made.programme}/board`), [[4, 2]]);
    assert.deepEqual(await placeOf(`/programmes/${made.programme}/lines/${made.standard}/board`), [[4, 2]]);
    const plan = (await api(teacher, `/courses/${klass.courseId}/plan`)).json;
    assert.deepEqual(plan.movedIn.map((each) => [each.title, each.school]), [["Kubernetes", { grade: 4, semester: 2 }]]);
    assert.equal(plan.classBoard.href, `/exam/classes/${klass.id}/curriculum`);
    // Undo takes the move and the copy back: the class follows the line again.
    await undo(page);
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 4 SS")), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);
    assert.equal(await page.$(".sl-exam-board-marker"), null);
    assert.deepEqual([(await follows()).own, (await follows()).line.name], [false, "Standard"]);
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
    assert.equal(await page.$('[data-focus="cover-add"]'), null, "what a colleague's block covers is not the session's");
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
    // An admin changes the planning of every class.
    await openPage(admin.page, `/exam/classes/${klass.id}/curriculum`, ".sl-exam-board-brick");
    assert.equal(await admin.page.$$eval(".sl-exam-board-brick[data-draggable]", (list) => list.length), 6);
    assert.match(await sheetText(admin.page), /You change the curriculum of 5XHBT in every subject/);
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

    // Assessed, by what the blocks cover in the line the class follows: Backend's competence was assessed last year, Kubernetes' never.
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

  test("a class's competences and its line: the row edited in place cuts the class loose and is marked; a competence of its own, one removed; the line chosen with the proposed first; the way back told and confirmed; highlighting", async () => {
    const page = teacher.page;
    const { wmc, klass, competences, legal, standard, mine, colleague } = made;
    await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${wmc.id}`, ".sl-exam-board-competence");
    const row = () => page.$$eval(".sl-exam-board-competence", (list) => list.map((each) => each.innerText.replace(/\s+/g, " ").trim()));
    const followsText = () => page.$eval("[data-follows]", (told) => `${told.dataset.follows}: ${told.innerText.replace(/\s+/g, " ").trim()}`);
    assert.deepEqual(await row(), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    assert.equal(await page.$eval(`[data-subject-head="${wmc.id}"]`, (head) => head.getAttribute("aria-pressed")), "true");
    assert.match(await sheetText(page), /Web and Mobile Computing[^]*Lessons a week[^]*grade 4: 3, grade 5: 3[^]*Competences of the regulation \(2\)[^]*4\.1 Distributed systems[^]*5\.1 Parallel systems/);
    // Each competence stands in the semester of the block that covers it.
    assert.equal(await page.$eval(`[data-competence="${competences.k8s}"]`, (element) => getComputedStyle(element.closest(".sl-exam-board-cell")).gridColumnStart), "9");
    // The sheet first says which line the class follows, and offers the lines: those of the class's teachers first.
    assert.equal(await followsText(), `${standard}: Follows the default line Standard (nobody).`);
    assert.deepEqual(await page.$$eval('[data-focus="follow-line"] optgroup', (groups) => groups.map((group) => [group.label, [...group.querySelectorAll("option")].map((option) => `${option.innerText.replace(/ \(.*\)$/, "")}${option.selected ? "*" : ""}`)])), [
      ["Of the teachers of this class", ["Mine"]],
      ["Other lines", ["Colleague", "Standard*"]],
    ]);
    assert.match(await sheetText(page), /The first change made here gives 5XHBT its own planning, a copy of the line/);

    // A click opens one field; Escape keeps the wording, Enter stores the class's own - the first change, which cuts the class loose.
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
    assert.deepEqual(await eventually(row, (list) => /event sourcing/.test(list.join())), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS and event sourcing differs from Standard"]);
    assert.match(
      await eventually(() => announced(page), (text) => /Wording changed for 5XHBT/.test(text)),
      /5XHBT now plans this subject for itself: a copy of the line Standard\. The line stays as it is\. Wording changed for 5XHBT/
    );
    assert.equal((await api(teacher, `/lines/${standard}`)).json.competences.find((each) => each.id === competences.cqrs).name, "Explain CQRS", "the line keeps its wording");
    assert.match(await followsText(), /^own: Own planning since .+, copied from Standard\.$/);
    // The mark names the line and stays inside its competence.
    assert.ok(await page.$eval(`[data-competence="${competences.cqrs}"]`, (element) => element.querySelector(".sl-exam-board-mark").getBoundingClientRect().right <= element.getBoundingClientRect().right + 0.5), "the mark stays inside its competence");
    assert.equal(await page.$eval('[data-focus="follow-line"]', (select) => select.getAttribute("aria-label")), "Back to a line");

    // In the sheet: the pencil at the legal competence opens it; a competence of the class's own; one removed from the class's planning.
    assert.equal(await page.$eval(`[data-legal-edit="${legal}"]`, (button) => `${button.title} ${button.getAttribute("aria-pressed")}`), "Edit the competences of 5.1 false");
    await click(page, `[data-legal-edit="${legal}"]`);
    await page.waitForSelector(`[data-comp="${competences.cqrs}"] input`, { timeout: 10000 });
    assert.equal(await page.$eval(`[data-legal-edit="${legal}"]`, (button) => button.getAttribute("aria-pressed")), "true");
    assert.equal(await page.$eval(`[data-legal-toggle="${legal}"]`, (button) => button.getAttribute("aria-expanded")), "true");
    assert.match(page.url(), new RegExp(`legal=${legal}\\b`));
    assert.match(await page.$eval(`[data-legal-item="${legal}"]`, (item) => item.innerText), /Regulation\s+5 WS[^]*School\s+5\.[^]*5XHBT\s+5\.[^]*Carried by[^]*Architecture/);
    assert.equal(await page.$eval(`[data-comp="${competences.cqrs}"] .sl-exam-board-mark`, (mark) => `${mark.innerText}|${mark.title}`), "differs from Standard|In the line: Explain CQRS");
    await page.type(`[data-add-to="${legal}"]`, "Use Kafka Streams");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => /5XHBT only/.test(document.querySelector(".sl-exam-board-sheet")?.innerText ?? ""), { timeout: 10000 });
    assert.match(await page.$eval(`[data-legal-item="${legal}"] .sl-exam-board-comps`, (list) => list.innerText.replace(/\s+/g, " ")), /5\.1\.2[^]*5XHBT only/);
    await shot(page, "class-competences");
    await click(page, `[data-remove-comp="${competences.cqrs}"]`);
    assert.deepEqual(await eventually(row, (list) => !/CQRS/.test(list.join()) && list.length === 3), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Use Kafka Streams 5XHBT only"]);
    assert.match(await eventually(() => announced(page), (text) => /removed from the planning of 5XHBT/.test(text)), /removed from the planning of 5XHBT\. 1 tick went with it\./);
    // Nothing of the class's shows in the line, and the school's standard holds no competence at all.
    assert.deepEqual((await api(teacher, `/lines/${standard}`)).json.competences.map((each) => each.name), ["Develop REST", "Run Kubernetes", "Explain CQRS"]);
    assert.deepEqual((await api(teacher, `/programmes/${made.programme}/board`)).json.subjects.find((each) => each.curriculumId === wmc.id).competences, []);

    // The way back to a line: first what the class loses, by name; kept when cancelled; confirmed, the class follows and its copy is gone.
    await page.select('[data-focus="follow-line"]', String(standard));
    await click(page, '[data-focus="when-whole"]');
    await click(page, '[data-focus="follow-do"]');
    await page.waitForSelector(".sl-exam-board-back", { timeout: 10000 });
    assert.match(await page.$eval(".sl-exam-board-back", (group) => group.innerText.replace(/\s+/g, " ")), /Back to the line Standard\?[^]*5XHBT gives up its own planning[^]*Competence .Use Kafka Streams., which the line does not hold\.[^]*This cannot be undone\./);
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.focus ?? null), "back-confirm");
    await shot(page, "class-way-back");
    await click(page, '[data-focus="back-cancel"]');
    await page.waitForFunction(() => document.querySelector(".sl-exam-board-back") === null, { timeout: 10000 });
    assert.match(await followsText(), /^own: /);
    await page.select('[data-focus="follow-line"]', String(standard));
    await click(page, '[data-focus="when-whole"]');
    await click(page, '[data-focus="follow-do"]');
    await page.waitForSelector('[data-focus="back-confirm"]', { timeout: 10000 });
    await click(page, '[data-focus="back-confirm"]');
    assert.deepEqual(await eventually(row, (list) => /CQRS/.test(list.join())), ["4.1.1 Develop REST", "4.1.2 Run Kubernetes", "5.1.1 Explain CQRS"]);
    assert.equal(await followsText(), `${standard}: Follows the line Standard (nobody).`);
    assert.equal(await page.$(".sl-exam-board-back"), null, "the question is gone once it is answered");
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.focus ?? null), "follow-line");
    assert.match(await eventually(() => announced(page), (text) => /now follows/.test(text)), /5XHBT now follows the line Standard in BWMC/);
    assert.equal(await page.$(".sl-exam-board-mark"), null);

    // Another line chosen: at once, and the board shows where that line teaches its blocks, with one arrow.
    await page.select('[data-focus="follow-line"]', String(colleague));
    await click(page, '[data-focus="when-whole"]');
    await click(page, '[data-focus="follow-do"]');
    assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 5 WS")), ["Backend 4 WS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"]);
    assert.match(await followsText(), new RegExp(`^${colleague}: Follows the line Colleague \\(board-colleague\\)\\.$`));
    assert.match(await page.$eval(brick(wmc.blocks.Kubernetes), (element) => element.innerText), /School: 4 SS/);
    assert.equal(await page.$eval(`${cell(wmc.id, 4, 2)} .sl-exam-board-marker`, (marker) => marker.innerText.trim()), "Kubernetes: the school here, 5XHBT in 5 WS");
    await page.waitForSelector(".sl-exam-board-links .sl-exam-board-departure", { timeout: 10000 });
    assert.equal(await page.$$eval(".sl-exam-board-links .sl-exam-board-departure", (arrows) => arrows.length), 1);
    assert.equal((await api(teacher, `/classes/${klass.id}/curriculum/subjects/${wmc.id}/line`, { method: "PUT", body: { lineId: mine } })).json.followed, true);

    // Pointing at a legal competence marks the bricks that carry it.
    await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${wmc.id}`, `[data-legal-toggle="${legal}"]`);
    await page.hover(`[data-legal-toggle="${legal}"]`);
    assert.deepEqual(await eventually(() => page.$$eval(".sl-exam-board-brick.is-highlighted", (list) => list.map((each) => each.querySelector(".sl-exam-board-brick-title").lastChild.textContent.trim())), (list) => list.length > 0), ["Architecture"]);
    // Escape on the board gives the subject up.
    await page.focus(`[data-subject-head="${wmc.id}"]`);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => document.querySelector(".sl-exam-board-competence") === null, { timeout: 10000 });
    assert.doesNotMatch(page.url(), /subject=/);
  });

  test("offered blocks: the tray, an offer taken by dragging, by keyboard and in the sheet and given back, a block left out with its mark and what is missing, an offer added from the board; not allowed on a colleague's line; an admin takes a block out of the standard after the preview; a phone", async () => {
    const page = teacher.page;
    const { wmc, programme, mine, colleague } = made;
    const before = page.viewport();
    let offers;
    {
      const { db } = openDatabase(run.databasePath);
      try {
        const add = (title, semester) => addBlock(db, wmc.id, { grade: 4, semester, title, offered: true }).blocks.find((block) => block.title === title).id;
        offers = { Podman: add("Podman", 1), Flutter: add("Flutter", 2) };
        // The teacher's line takes Podman where it is meant for.
        setLineBlockUse(db, mine, offers.Podman, true, { programmeId: programme, username: teacher.username.toLowerCase() });
      } finally {
        db.close();
      }
    }
    const tray = `.sl-exam-board-tray[data-subject="${wmc.id}"]`;
    const inTray = (on = page) => on.$$eval(`${tray} .sl-exam-board-brick`, (list) => list.map((each) => each.innerText.replace(/\s+/g, " ").trim()));
    const taught = async (on = page) => (await bricks(on, wmc.id)).filter((each) => !each.includes("NaN"));
    /** Opens a brick's sheet. A redraw that follows a saved change may replace the brick under the pointer: then once more. */
    const open = async (selector, on = page) => {
      await click(on, selector);
      if (await on.waitForSelector(`${selector}.is-chosen`, { timeout: 2500 }).catch(() => null)) return;
      await click(on, selector);
      await on.waitForSelector(`${selector}.is-chosen`, { timeout: 10000 });
    };
    try {
      await openPage(page, `/exam/programmes/${programme}?line=${mine}`, ".sl-exam-board-brick");
      // The tray ends the row: the offer the line does not take, told apart in words and by a dashed outline; the taken one stands in its semester and says so.
      assert.equal(await page.$eval(".sl-exam-board-tray-head strong", (head) => head.innerText.trim()), "Offers");
      assert.deepEqual(await inTray(), ["Flutter Offer for 4 SS"]);
      assert.equal(await page.$eval(`${tray} ${brick(offers.Flutter)}`, (element) => getComputedStyle(element).borderTopStyle), "dashed");
      assert.ok((await taught()).includes("Podman 4 WS"));
      assert.match(await page.$eval(brick(offers.Podman), (element) => element.innerText), /not in the school's standard/);
      assert.ok(await page.evaluate((selector) => document.querySelector(selector).getBoundingClientRect().left >= document.querySelector('.sl-exam-board-semester[data-column="9"]').getBoundingClientRect().right - 1, tray), "the tray stands after the last semester");
      await shot(page, "offers-tray");

      // Taken by dragging into a semester, with Undo.
      await drag(page, `${tray} ${brick(offers.Flutter)}`, cell(wmc.id, 5, 2));
      assert.ok((await eventually(() => taught(), (list) => list.includes("Flutter 5 SS"))).includes("Flutter 5 SS"));
      assert.deepEqual(await inTray(), []);
      assert.match(await eventually(() => announced(page), (text) => /Mine takes .Flutter. in 5 SS/.test(text)), /Mine takes .Flutter. in 5 SS/);
      await undo(page);
      assert.deepEqual(await eventually(() => inTray(), (list) => list.length === 1), ["Flutter Offer for 4 SS"]);
      // By keyboard: from the tray into the row's last semester, and past it back into the tray.
      await page.focus(`${tray} ${brick(offers.Flutter)}`);
      await altArrow(page, "ArrowLeft");
      assert.ok((await eventually(() => taught(), (list) => list.includes("Flutter 5 SS"))).includes("Flutter 5 SS"));
      assert.equal(await eventually(() => focusedBlock(page), String(offers.Flutter)), String(offers.Flutter));
      await altArrow(page, "ArrowRight");
      assert.deepEqual(await eventually(() => inTray(), (list) => list.length === 1), ["Flutter Offer for 4 SS"]);
      assert.match(await eventually(() => announced(page), (text) => /Mine gave .Flutter. back/.test(text)), /Mine gave .Flutter. back/);
      // Dragged back into the tray as well.
      await altArrow(page, "ArrowLeft");
      await eventually(() => taught(), (list) => list.includes("Flutter 5 SS"));
      await drag(page, brick(offers.Flutter), tray);
      assert.deepEqual(await eventually(() => inTray(), (list) => list.length === 1), ["Flutter Offer for 4 SS"]);
      // In the sheet: what the block is, and "Take", which places it where it is meant for; then "Give back".
      await open(`${tray} ${brick(offers.Flutter)}`);
      assert.match(await sheetText(page), /Flutter[^]*Offer, not in the school's standard; meant for 4 SS[^]*Mine\s+not taken/);
      await click(page, '[data-focus="take"]');
      assert.ok((await eventually(() => taught(), (list) => list.includes("Flutter 4 SS"))).includes("Flutter 4 SS"));
      assert.match(await sheetText(page), /Mine\s+4 SS, taken/);
      await click(page, '[data-focus="give-back"]');
      assert.deepEqual(await eventually(() => inTray(), (list) => list.length === 1), ["Flutter Offer for 4 SS"]);

      // Every change left its notice with Undo at the foot of the page: a fresh page for what follows.
      await openPage(page, `/exam/programmes/${programme}?line=${mine}`, ".sl-exam-board-brick");
      // Leaving Kubernetes out: a mark in the school's place and no arrow, the competence missing by it announced and marked.
      await open(brick(wmc.blocks.Kubernetes));
      assert.match(await sheetText(page), /School\s+4 SS/);
      await click(page, '[data-focus="leave-out"]');
      const mark = `${cell(wmc.id, 4, 2)} .sl-exam-board-marker.is-left`;
      await page.waitForSelector(mark, { timeout: 10000 });
      assert.equal(await page.$eval(mark, (element) => element.innerText.trim()), "Kubernetes, left out");
      assert.equal((await taught()).some((each) => each.startsWith("Kubernetes")), false);
      assert.equal(await page.$$eval(".sl-exam-board-links .sl-exam-board-departure", (arrows) => arrows.length), 0);
      assert.match(await eventually(() => announced(page), (text) => /leaves .Kubernetes. out/.test(text)), /Mine leaves .Kubernetes. out\. Competence 4\.1\.2 is missing by that/);
      assert.match(await sheetText(page), /Mine\s+left out[^]*Teach again/);
      await click(page, `[data-subject-head="${wmc.id}"]`);
      await page.waitForSelector(".sl-exam-board-competence.is-missing", { timeout: 10000 });
      assert.match(await page.$eval(".sl-exam-board-competence.is-missing", (element) => element.innerText), /Run Kubernetes[^]*missing/);
      assert.match(await sheetText(page), /Missing competences \(1\)[^]*Run Kubernetes[^]*Kubernetes[^]*left out/);
      await shot(page, "offers-left-out");
      // The mark opens the block's sheet, where it is taught again; Undo of leaving out works the same way.
      await click(page, mark);
      await click(page, '[data-focus="teach-again"]');
      assert.ok((await eventually(() => taught(), (list) => list.includes("Kubernetes 4 SS"))).includes("Kubernetes 4 SS"));
      assert.equal(await page.$(mark), null);
      // Undo of leaving out brings the block back as well.
      await openPage(page, `/exam/programmes/${programme}?line=${mine}`, ".sl-exam-board-brick");
      await open(brick(wmc.blocks.Backend));
      await click(page, '[data-focus="leave-out"]');
      await page.waitForSelector(`${cell(wmc.id, 4, 1)} .sl-exam-board-marker.is-left`, { timeout: 10000 });
      await undoAndWait(page, ".sl-exam-undo-notices .sl-exam-undo");
      assert.ok((await eventually(() => taught(), (list) => list.includes("Backend 4 WS"))).includes("Backend 4 WS"));
      assert.equal(await page.$(".sl-exam-board-marker.is-left"), null);

      // "Offer a block" in the tray: a title and a semester of the subject.
      await click(page, `[data-offer-add="${wmc.id}"]`);
      await page.waitForSelector(`[data-offer-title="${wmc.id}"]`, { timeout: 10000 });
      assert.deepEqual(await page.$$eval(`${tray} .sl-exam-board-offer-form option`, (options) => options.map((option) => option.innerText)), ["4 WS", "4 SS", "5 WS", "5 SS"], "the semesters the subject is taught in");
      await page.select(`${tray} .sl-exam-board-offer-form select`, "7");
      await page.type(`[data-offer-title="${wmc.id}"]`, "Bun");
      await page.keyboard.press("Enter");
      assert.deepEqual(await eventually(() => inTray(), (list) => list.length === 2), ["Flutter Offer for 4 SS", "Bun Offer for 4 SS"]);
      assert.match(await eventually(() => announced(page), (text) => /Bun/.test(text)), /.Bun. is now an offer in BWMC, meant for 4 SS/);

      // A narrow screen: the tray stands below the subject's row, and the page does not scroll sideways.
      await page.setViewport({ width: 390, height: 844 });
      await openPage(page, `/exam/programmes/${programme}?line=${mine}`, ".sl-exam-board-brick");
      const narrow = await page.evaluate((selector) => {
        const trayBox = document.querySelector(selector).getBoundingClientRect();
        const head = document.querySelector(`[data-subject-head="${document.querySelector(selector).dataset.subject}"]`).getBoundingClientRect();
        return { below: trayBox.top >= head.bottom - 1, named: getComputedStyle(document.querySelector(`${selector} .sl-exam-board-tray-name`)).display !== "none", noHead: getComputedStyle(document.querySelector(".sl-exam-board-tray-head")).display === "none", fits: document.documentElement.scrollWidth <= window.innerWidth + 1 };
      }, tray);
      assert.deepEqual(narrow, { below: true, named: true, noHead: true, fits: true });
      await shot(page, "offers-phone");
      await page.setViewport(before);

      // A colleague's line: the tray is for reading - no brick is dragged out of it, the sheet offers neither "Take" nor "Leave out" - and the way to offer a block is there.
      await openPage(page, `/exam/programmes/${programme}?line=${colleague}`, ".sl-exam-board-brick");
      assert.equal((await inTray()).length, 3, "Podman, Flutter and Bun: the colleague's line takes none");
      assert.equal(await page.$$eval(`${tray} .sl-exam-board-brick[data-draggable]`, (list) => list.length), 0);
      await open(`${tray} ${brick(offers.Flutter)}`);
      assert.equal(await page.$('[data-focus="take"]'), null);
      await open(brick(wmc.blocks.Backend));
      assert.equal(await page.$('[data-focus="leave-out"]'), null);
      assert.ok(await page.$(`[data-offer-add="${wmc.id}"]`));
      await page.focus(`${tray} ${brick(offers.Flutter)}`);
      await altArrow(page, "ArrowLeft");
      assert.equal((await inTray()).length, 3);

      // The school's standard as an admin: every offer in the tray; a block out of the standard names who stops teaching it first, and nothing changes until it is confirmed.
      const school = admin.page;
      await openPage(school, `/exam/programmes/${programme}`, ".sl-exam-board-brick");
      assert.deepEqual(await inTray(school), ["Podman Offer for 4 WS", "Flutter Offer for 4 SS", "Bun Offer for 4 SS"]);
      await open(brick(wmc.blocks.Kubernetes), school);
      await click(school, '[data-focus="out-of-standard"]');
      await school.waitForSelector('[data-focus="out-confirm"]', { timeout: 10000 });
      assert.match(await sheetText(school), /Take .Kubernetes. out of the school's standard\?[^]*stop teaching the block until they take it:[^]*Line Mine\s+Line Standard \(followed by: 5XHBT\)[^]*Take out of the school's standard\s+Cancel/);
      assert.ok((await taught(school)).includes("Kubernetes 4 SS"), "nothing changed yet");
      await click(school, '[data-focus="out-confirm"]');
      assert.ok((await eventually(() => inTray(school), (list) => list.length === 4)).includes("Kubernetes Offer for 4 SS"));
      // The block stays chosen: its sheet is open, and the tray, which folds above three offers, shows it. Back into the standard there.
      await school.waitForSelector(`${tray} ${brick(wmc.blocks.Kubernetes)}.is-chosen`, { timeout: 10000 });
      assert.match(await school.$eval(`[data-tray-fold="${wmc.id}"]`, (fold) => `${fold.getAttribute("aria-expanded")} ${fold.innerText.replace(/\s+/g, " ").trim()}`), /^true 4 offers$/);
      await click(school, '[data-focus="into-standard"]');
      assert.ok((await eventually(() => taught(school), (list) => list.includes("Kubernetes 4 SS"))).includes("Kubernetes 4 SS"));
      // An offer dragged into a semester becomes a block of the standard there.
      const bun = (await api(admin, `/programmes/${programme}/board`)).json.subjects.find((each) => each.curriculumId === wmc.id).offers.find((block) => block.title === "Bun").id;
      await drag(school, `${tray} ${brick(bun)}`, cell(wmc.id, 5, 2));
      assert.ok((await eventually(() => taught(school), (list) => list.includes("Bun 5 SS"))).includes("Bun 5 SS"));
      assert.deepEqual(await inTray(school), ["Podman Offer for 4 WS", "Flutter Offer for 4 SS"]);
    } finally {
      await page.setViewport(before).catch(() => {});
      const { db } = openDatabase(run.databasePath);
      try {
        // The subject as the other checks know it: no offer, every block in the standard, nothing left out.
        db.prepare("UPDATE curriculum_block SET offered = 0 WHERE curriculum_id = ? AND title IN ('Backend', 'Kubernetes', 'Architecture', 'Queues')").run(wmc.id);
        db.prepare("DELETE FROM curriculum_block WHERE curriculum_id = ? AND title NOT IN ('Backend', 'Kubernetes', 'Architecture', 'Queues')").run(wmc.id);
        db.exec("DELETE FROM line_block_left");
      } finally {
        db.close();
      }
    }
  });

  test("a class's line from a day: compared before it is chosen, changed with Undo; earlier semesters named and refused; the mark, what is open and placing it; the last change taken back; read-only for a colleague; a phone and both themes", async () => {
    const page = teacher.page;
    const { wmc, pose, klass, mine } = made;
    const before = page.viewport();
    const history = () => page.$$eval(".sl-exam-board-history li", (list) => list.map((each) => each.innerText.replace(/\s+/g, " ").trim()));
    const refused = () => page.$$eval(".sl-exam-refusal-notice[role=alert] .sl-exam-undo-text", (list) => list.map((each) => each.innerText.trim()).join(" | "));
    try {
      await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${wmc.id}`, '[data-focus="follow-do"]');
      // One stretch: no history, no mark, no earlier semester, nothing open.
      assert.deepEqual([await history(), await page.$(".sl-exam-board-change"), await page.$(".sl-exam-board-cell.is-earlier"), await page.$(".sl-exam-board-open-count")], [[], null, null, null]);
      // The class has held lessons: the page proposes "from" with today, and compares as soon as another line is picked.
      assert.deepEqual(await page.$$eval(".sl-exam-board-when input[type=radio]", (list) => list.map((each) => [each.value, each.checked])), [["whole", false], ["from", true]]);
      assert.equal(await page.$eval('[data-focus="change-day"]', (field) => field.value), today);
      await page.select('[data-focus="follow-line"]', String(mine));
      await page.waitForSelector('[data-comparison="candidate"] [data-compared="open"]', { timeout: 10000 });
      const compared = await page.$eval('[data-comparison="candidate"]', (box) => box.innerText.replace(/\s+/g, " "));
      assert.match(compared, /Comparison: Mine from .+ Open \(1\)[^]*Kubernetes 4 SS · 0\/1 held[^]*Held already \(1\)[^]*Architecture 5 WS · 1\/1 held mark as done earlier in the lesson log of BWMC[^]*Legal competences compared/);
      assert.match(await page.$eval('[data-comparison="candidate"] [data-done-earlier]', (link) => link.getAttribute("href")), new RegExp(`^/exam/courses/${klass.courseId}/plan`));
      assert.match(await page.$eval("[data-when-hint]", (hint) => hint.innerText), /Nothing is lost by it/);
      assert.match(await page.$eval('[data-focus="follow-do"]', (button) => button.innerText), /^Follow the line Mine from /);
      assert.equal((await api(teacher, `/classes/${klass.id}/curriculum`)).json.subjects.find((each) => each.curriculumId === wmc.id).follows.history.length, 1, "nothing has changed yet");
      await shot(page, "takeover-compared");

      // Confirmed: announced with Undo, two stretches, grade 4 named by its line, the mark at today, Kubernetes open.
      await page.waitForFunction(() => document.querySelector('[data-focus="follow-do"]')?.disabled === false, { timeout: 10000 });
      await click(page, '[data-focus="follow-do"]');
      assert.match(await eventually(() => announced(page), (text) => /follows the line Mine/.test(text)), /5XHBT follows the line Mine in BWMC from .+\. 1 block is open from the takeover\./);
      assert.deepEqual((await eventually(history, (list) => list.length === 2)).map((each) => each.replace(/\d[\d./-]+\d/g, "D")), ["since D: Mine", "until D: Standard, as it stood on D"]);
      assert.deepEqual(await page.$$eval(`.sl-exam-board-cell[data-subject="${wmc.id}"].is-earlier [data-earlier-line]`, (list) => list.map((each) => each.firstChild.textContent)), ["Standard", "Standard"]);
      assert.deepEqual(await page.$$eval(`.sl-exam-board-cell[data-subject="${wmc.id}"] [data-earlier-block]`, (list) => list.map((each) => `${each.querySelector(".sl-exam-board-brick-title").lastChild.textContent.trim()} ${each.closest("[data-column]").dataset.column}`)), ["Backend 6", "Kubernetes 7"]);
      assert.deepEqual(await page.$$eval(`.sl-exam-board-cell[data-subject="${wmc.id}"] .sl-exam-board-brick[data-block]`, (list) => list.map((each) => each.querySelector(".sl-exam-board-brick-title").lastChild.textContent.trim())), ["Architecture", "Queues"]);
      assert.match(await page.$eval(`${cell(wmc.id, 5, 1)} .sl-exam-board-change`, (mark) => mark.getAttribute("aria-label")), /: changed from Standard to Mine$/);
      assert.equal(await page.$eval(`[data-subject-head="${wmc.id}"] .sl-exam-board-open-count`, (count) => count.innerText.trim()), "1 block open from the takeover");
      assert.match(await page.$eval(".sl-exam-board-open", (list) => list.innerText.replace(/\s+/g, " ")), /Kubernetes 4 SS · 0\/1 held/);
      await page.waitForSelector('[data-comparison="last"] [data-compared="open"]', { timeout: 10000 });
      assert.match(await page.$eval('[data-comparison="last"]', (box) => box.innerText.replace(/\s+/g, " ")), /^Takeover on .+: Mine Open \(1\)/);
      // The mark stays inside its cell, and the flag covers no brick.
      assert.ok(await page.$eval(`${cell(wmc.id, 5, 1)}`, (cellElement) => {
        const frame = cellElement.getBoundingClientRect();
        const flag = cellElement.querySelector(".sl-exam-board-change").getBoundingClientRect();
        const brickTop = Math.min(...[...cellElement.querySelectorAll(".sl-exam-board-brick")].map((each) => each.getBoundingClientRect().top));
        return flag.left >= frame.left - 0.5 && flag.right <= frame.right + 0.5 && flag.bottom <= brickTop + 0.5;
      }), "the flag of the change stands in its cell above the bricks");
      assert.ok(await page.$$eval("[data-earlier-block]", (list) => list.every((each) => each.getBoundingClientRect().right <= each.closest(".sl-exam-board-cell").getBoundingClientRect().right + 0.5)), "a brick of an earlier line stays inside its cell");
      await shot(page, "takeover-board");

      // Nothing moves into a semester of the earlier line: by keyboard and by dragging, and the page says why.
      await page.focus(brick(wmc.blocks.Architecture));
      await altArrow(page, "ArrowLeft");
      assert.match(await eventually(refused, (text) => text.length > 0), /until .+, 5XHBT followed the line Standard in BWMC, and this semester stays as it was/);
      await page.$$eval(".sl-exam-refusal-close", (list) => list.forEach((each) => each.click()));
      await drag(page, brick(wmc.blocks.Architecture), cell(wmc.id, 4, 2));
      assert.match(await eventually(refused, (text) => text.length > 0), /5XHBT followed the line Standard/);
      await page.$$eval(".sl-exam-refusal-close", (list) => list.forEach((each) => each.click()));
      assert.deepEqual(await bricks(page, wmc.id), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Queues 5 SS"]);
      assert.equal(await page.$(`[data-earlier-block="${wmc.blocks.Backend}"][data-draggable]`), null, "a brick of the earlier line is no drag source");

      // Placing what is open: a change of the class's own, and nothing is open any more; Undo brings it back.
      await click(page, `[data-open-place="${wmc.blocks.Kubernetes}"]`);
      assert.deepEqual(await eventually(() => bricks(page, wmc.id), (list) => list.includes("Kubernetes 5 WS")), ["Backend 4 WS", "Kubernetes 4 SS", "Architecture 5 WS", "Kubernetes 5 WS", "Queues 5 SS"], "the block stands twice: where the class was to be taught it, and where it is placed now");
      assert.match(await eventually(() => announced(page), (text) => /Kubernetes is now in 5 WS|plans this subject for itself/.test(text)), /5XHBT now plans this subject for itself: a copy of the line Mine/);
      assert.equal(await page.$(".sl-exam-board-open-count"), null);
      // Several notices stand on the page by now: the one of this change is taken back.
      const undoOf = (words) => page.evaluate((text) => [...document.querySelectorAll(".sl-exam-undo-notice")].filter((notice) => notice.textContent.includes(text)).at(-1).querySelector(".sl-exam-undo").click(), words);
      await undoOf("Kubernetes");
      await page.waitForSelector(".sl-exam-board-open-count", { timeout: 10000 });

      // A phone and both themes: nothing wider than the screen, every new text readable on its ground.
      const setDark = (dark) => page.evaluate((on) => document.querySelectorAll("body, #markdown-content").forEach((element) => element.classList.toggle("dark-mode", on)), dark);
      const faint = (selectors) =>
        page.evaluate((list) => {
          const channels = (colour) => colour.match(/[\d.]+/g).map(Number);
          const light = (colour) => {
            const [r, g, b] = channels(colour).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const ground = (element) => {
            for (let each = element; each; each = each.parentElement) {
              const colour = getComputedStyle(each).backgroundColor;
              if (channels(colour).length === 3 || channels(colour)[3] === 1) return colour;
            }
            return getComputedStyle(document.body).backgroundColor;
          };
          return list.flatMap((selector) => {
            const found = [...document.querySelectorAll(selector)];
            if (found.length === 0) return [`${selector}: missing`];
            return found.flatMap((element) => {
              const [text, back] = [light(getComputedStyle(element).color), light(ground(element))];
              const ratio = (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
              return ratio >= 4.5 ? [] : [`${selector}: ${ratio.toFixed(2)}`];
            });
          });
        }, selectors);
      const parts = ["[data-earlier-line]", "[data-earlier-block] .sl-exam-board-brick-title", ".sl-exam-board-change", ".sl-exam-board-open-count", ".sl-exam-board-history li", ".sl-exam-board-comparison h4", ".sl-exam-board-comparison li", ".sl-exam-board-compared-words span", ".sl-exam-board-when label", ".sl-exam-board-open li"];
      await page.setViewport({ width: 390, height: 844 });
      await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${wmc.id}`, '[data-comparison="last"] [data-compared="open"]');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && [...document.querySelectorAll(".sl-exam-board-sheet *")].every((element) => element.getBoundingClientRect().right <= window.innerWidth + 1)), "nothing wider than the screen");
      assert.deepEqual(await faint(parts), []);
      await shot(page, "takeover-phone");
      await setDark(true);
      await new Promise((resolve) => setTimeout(resolve, 600));
      assert.deepEqual(await faint(parts), []);
      await shot(page, "takeover-phone-dark");
      await setDark(false);
      await page.setViewport(before);

      // The last change is taken back after its question: one stretch again, and the class follows what it followed.
      await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${wmc.id}`, '[data-focus="take-back"]');
      assert.ok(await page.$('[data-focus="move-day-do"]'), "the day of the last change can be moved");
      await click(page, '[data-focus="take-back"]');
      await page.waitForSelector("[data-take-back]", { timeout: 10000 });
      assert.match(await page.$eval("[data-take-back]", (group) => group.innerText.replace(/\s+/g, " ")), /Take back the change of .+\?[^]*holds until today again: Standard\.[^]*This cannot be undone\./);
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.focus ?? null), "take-back-confirm");
      await click(page, '[data-focus="take-back-confirm"]');
      assert.match(await eventually(() => announced(page), (text) => /Change taken back/.test(text)), /Change taken back: in BWMC, Standard holds for 5XHBT again\./);
      assert.deepEqual([await history(), await page.$(".sl-exam-board-change"), await page.$(".sl-exam-board-cell.is-earlier")], [[], null, null]);
      assert.equal(await page.$eval("[data-follows]", (told) => told.innerText.trim()), "Follows the default line Standard (nobody).");

      // Undo of a change with a day puts the one stretch back.
      await page.select('[data-focus="follow-line"]', String(mine));
      await page.waitForFunction(() => document.querySelector('[data-focus="follow-do"]')?.disabled === false && document.querySelector('[data-comparison="candidate"] h4') !== null, { timeout: 10000 });
      await click(page, '[data-focus="follow-do"]');
      await eventually(history, (list) => list.length === 2);
      await undoOf("follows the line Mine");
      assert.deepEqual(await eventually(history, (list) => list.length === 0), []);

      // A colleague's subject: the history and the comparison of the last change to read, no control, and who can change it.
      const made2 = await api(admin, `/curricula/${pose.id}/lines`, { method: "POST", body: { name: "Pose line" } });
      assert.equal(made2.status, 200);
      const other = await api(admin, `/curricula/${pose.id}/lines`, { method: "POST", body: { name: "Pose other" } });
      assert.equal((await api(admin, `/classes/${klass.id}/curriculum/subjects/${pose.id}/line`, { method: "PUT", body: { lineId: made2.json.id } })).status, 200);
      assert.equal((await api(admin, `/classes/${klass.id}/curriculum/subjects/${pose.id}/line`, { method: "PUT", body: { lineId: other.json.id, from: today } })).status, 200);
      await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${pose.id}`, ".sl-exam-board-history");
      assert.deepEqual((await history()).map((each) => each.replace(/\d[\d./-]+\d/g, "D")), ["since D: Pose other", "until D: Pose line, as it stood on D"]);
      await page.waitForSelector('[data-comparison="last"] h4', { timeout: 10000 });
      assert.deepEqual([await page.$('[data-focus="follow-do"]'), await page.$('[data-focus="take-back"]'), await page.$('[data-focus="move-day-do"]'), await page.$(".sl-exam-board-when")], [null, null, null, null]);
      assert.match(await sheetText(page), /Who teaches BPOSE in 5XHBT changes it for that class\./);
      assert.equal((await api(teacher, `/classes/${klass.id}/curriculum/subjects/${pose.id}/line/change`, { method: "DELETE" })).status, 403);
    } finally {
      await page.setViewport(before);
    }
  });

  test("the gradebook tells what the class was assessed in last year as assessed earlier, with the school year and the class (competences)", async () => {
    const page = teacher.page;
    const { klass, competences } = made;
    // Last year's course assessed `Explain CQRS`, which this year's course owes and assesses in no column.
    const { db } = openDatabase(run.databasePath);
    let column;
    try {
      const last = db.prepare("SELECT c.id FROM course c JOIN class k ON k.id = c.class_id WHERE k.name = '4xhbt' COLLATE NOCASE").get().id;
      column = createColumn(db, last, { kind: "plusminus", date: `${start}-03-02`, name: "CQRS", competences: [competences.cqrs] });
      setResult(db, column.id, "board-pupil", { mark: "+" });
    } finally {
      db.close();
    }
    try {
      await openPage(page, `/exam/courses/${klass.courseId}/gradebook`, ".sl-exam-not-assessed-toggle");
      assert.match(await page.$eval(".sl-exam-not-assessed button", (button) => button.textContent), /1 assessed earlier/);
      assert.equal(await page.$eval(".sl-exam-not-assessed", (line) => line.dataset.assessedEarlier), "1");
      await click(page, ".sl-exam-not-assessed-toggle");
      const told = await page.$eval("[data-assessed-earlier]", (list) => list.innerText.replace(/\s+/g, " ").trim());
      assert.match(told, new RegExp(`Explain CQRS – ${start - 1}/${String(start % 100).padStart(2, "0")}, 4XHBT`));
      assert.doesNotMatch(told, /\+|points|grade/i, "no value of the earlier result");
      assert.equal(await page.$$eval(".sl-exam-missing-mark:not([hidden])", (marks) => marks.length), 0, "nobody is missing what they were assessed in earlier");
    } finally {
      const again = openDatabase(run.databasePath).db;
      try {
        deleteColumn(again, column.id);
      } finally {
        again.close();
      }
    }
  });

  test("offers among the pages of a block: an offer nobody took counts nowhere - on the board, in the lesson log's panel, which words it and leads to the page of the grade; there the line's owner takes and leaves with Undo, the class's teacher after the step that cuts the class loose, and a colleague's line is read (block-page-offers)", async () => {
    const page = teacher.page;
    const { wmc, klass, mine, colleague, standard } = made;
    const block = wmc.blocks.Architecture;
    const offer = `${folder}/(03) Panache (TECH).md`;
    const second = `${folder}/(04) Graded (PRES).md`;
    const inDatabase = (work) => {
      const { db } = openDatabase(run.databasePath);
      try {
        return work(db);
      } finally {
        db.close();
      }
    };
    const itemsBefore = inDatabase((db) => db.prepare("SELECT id FROM curriculum_item WHERE block_id = ?").all(block).map((row) => row.id));
    // Architecture holds the page the class held; a second page of the standard and a colleague's offer are added.
    const ids = inDatabase((db) => {
      addItems(db, block, { items: [{ kind: "page", path: second }] });
      const after = addItems(db, block, { items: [{ kind: "page", path: offer }], offered: true });
      const items = after.blocks.find((each) => each.id === block).items;
      return { second: items.find((item) => item.path === second).id, offer: items.find((item) => item.path === offer).id };
    });
    const held = async () => (await api(teacher, `/classes/${klass.id}/curriculum`)).json.subjects.find((subject) => subject.curriculumId === wmc.id).blocks.find((each) => each.id === block).held;
    const unused = async () => (await api(teacher, `/courses/${klass.courseId}/plan`)).json.unusedItems.map((item) => [item.path, item.reason]);
    const item = (id) => `.sl-exam-item[data-item="${id}"]`;
    const use = (id) => page.$eval(item(id), (li) => [li.classList.contains("is-offer"), li.classList.contains("is-unused"), li.querySelector(".sl-exam-page-use")?.dataset.use ?? null, li.querySelector(".sl-exam-page-use-words")?.innerText.trim() ?? null]);
    const notice = () => page.$$eval(".sl-exam-undo-notice .sl-exam-undo-text", (texts) => texts.map((text) => text.innerText.trim()).join(" | "));
    const counts = () => page.$eval(`[data-block="${block}"]`, (element) => [...element.querySelectorAll(".sl-exam-block-count.is-not-taken, .sl-exam-block-count.is-left")].map((count) => count.innerText.trim()));
    try {
      // The board: the offer is no part of what the class is to hold.
      assert.deepEqual(await held(), { done: 1, total: 2, state: "some" });
      assert.deepEqual(await unused(), [[offer, "notTaken"]]);

      // The lesson log's panel: in its block, set apart and worded, not counted, and the way to the page of the grade.
      const panelBlock = `.sl-exam-plan-panel-block[data-block="${block}"]`;
      await openPage(page, `/exam/courses/${klass.courseId}/plan`, `${panelBlock} .sl-exam-plan-panel-item.is-unused`);
      assert.deepEqual(await page.$$eval(`${panelBlock} .sl-exam-plan-panel-item`, (list) => list.map((each) => [each.dataset.unused ?? null, each.querySelector(".sl-exam-plan-unused-words")?.innerText.trim() ?? null])), [[null, null], [null, null], ["notTaken", "Offer, not taken"]]);
      assert.match(await page.$eval(`${panelBlock} .sl-exam-plan-panel-item.is-unused .sl-exam-plan-panel-add`, (button) => button.getAttribute("aria-label")), /Offer, not taken/);
      // The block's number counts what the line uses and no lesson holds: the offer is not among it.
      const open = await page.$$eval(`${panelBlock} .sl-exam-plan-panel-item`, (list) => list.filter((each) => !each.classList.contains("is-ticked")).map((each) => each.classList.contains("is-unused")));
      assert.equal(open.at(-1), true, "the offer stands in no lesson");
      assert.equal(Number.parseInt(await page.$eval(`${panelBlock} .sl-exam-plan-unplanned-in`, (element) => element.innerText), 10), open.filter((unusedItem) => !unusedItem).length);
      assert.match(await page.$eval(".sl-exam-plan-unused-hint", (hint) => hint.innerText), /do not count as open/);
      assert.match(await page.$eval(".sl-exam-plan-unused-hint .sl-exam-plan-grade-link", (link) => link.getAttribute("href")), new RegExp(`^/exam/curricula/${wmc.id}/grades/5\\b`));
      await shot(page, "page-offers-panel");

      // The page of the grade for the line's owner: the offer is named, taken in place and given back by Undo; a page left out in the menu.
      await openPage(page, `/exam/curricula/${wmc.id}/grades/5?line=${mine}`, item(ids.offer));
      assert.deepEqual(await use(ids.offer), [true, true, "notTaken", "Mine does not take it"]);
      assert.deepEqual(await counts(), ["1 offer not taken"]);
      const take = `${item(ids.offer)} .sl-exam-page-use-action[data-use-action="take"]`;
      assert.match(await page.$eval(take, (button) => `${button.innerText.trim()} / ${button.getAttribute("aria-label")}`), /^Take \/ Take .*Panache/);
      await shot(page, "page-offers-grade");
      await click(page, take);
      assert.deepEqual(await eventually(() => use(ids.offer), (told) => told[2] === "used"), [true, false, "used", "Mine takes it"]);
      assert.match(await eventually(notice, (text) => /takes/.test(text)), /Mine takes .*Panache/);
      assert.deepEqual(await counts(), []);
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.focus ?? null), `item-brick-${ids.offer}`);
      await undoAndWait(page, ".sl-exam-undo-notice .sl-exam-undo");
      assert.deepEqual(await eventually(() => use(ids.offer), (told) => told[2] === "notTaken"), [true, true, "notTaken", "Mine does not take it"]);
      await openPage(page, `/exam/curricula/${wmc.id}/grades/5?line=${mine}`, item(ids.second));
      await click(page, `${item(ids.second)} .sl-exam-item-menu`);
      await click(page, '.sl-exam-menu-item[data-item="leave-out"]');
      assert.deepEqual(await eventually(() => use(ids.second), (told) => told[2] === "left"), [false, true, "left", "Mine leaves it out"]);
      assert.match(await eventually(notice, (text) => /leaves/.test(text)), /Mine leaves .*Graded.* out/);
      assert.deepEqual(await counts(), ["1 offer not taken", "1 left out"]);
      // The class follows Standard, not Mine: nothing of it reached the class.
      assert.deepEqual([await held(), await unused()], [{ done: 1, total: 2, state: "some" }, [[offer, "notTaken"]]]);
      await click(page, `${item(ids.second)} .sl-exam-page-use-action[data-use-action="use-again"]`);
      assert.deepEqual(await eventually(() => use(ids.second), (told) => told[2] === null), [false, false, null, null]);

      // A colleague's line: each page says whether the line uses it, and nothing takes or leaves.
      await openPage(page, `/exam/curricula/${wmc.id}/grades/5?line=${colleague}`, item(ids.offer));
      assert.deepEqual(await use(ids.offer), [true, true, "notTaken", "Colleague does not take it"]);
      assert.equal(await page.$$eval(".sl-exam-page-use-action", (buttons) => buttons.length), 0);
      await click(page, `${item(ids.offer)} .sl-exam-item-menu`);
      await page.waitForSelector('.sl-exam-menu-item[data-item="into-standard"]', { timeout: 10000 });
      assert.deepEqual(await page.$$eval(".sl-exam-menu-item[data-item]", (entries) => entries.map((entry) => entry.dataset.item).filter((name) => ["take", "give-back", "leave-out", "use-again"].includes(name))), []);
      await page.keyboard.press("Escape");

      // Opened for the course: the class follows Standard, which is not the teacher's. Taking says first that the class is planned for itself.
      await openPage(page, `/exam/curricula/${wmc.id}/grades/5?course=${klass.courseId}`, item(ids.offer));
      assert.deepEqual(await use(ids.offer), [true, true, "notTaken", "Standard does not take it"]);
      await click(page, take);
      await page.waitForSelector("dialog.sl-exam-page-use-dialog[open] .sl-exam-page-use-cut", { timeout: 10000 });
      assert.match(await page.$eval(".sl-exam-page-use-cut", (text) => text.innerText), /gives 5XHBT its own planning/i);
      await click(page, ".sl-exam-page-use-dialog .sl-exam-dialog-cancel");
      assert.deepEqual(await unused(), [[offer, "notTaken"]], "nothing changes before the teacher agrees");
      assert.equal(inDatabase((db) => db.prepare("SELECT COUNT(*) AS n FROM class_line").get().n), 0);
      await click(page, take);
      await click(page, ".sl-exam-page-use-dialog .sl-exam-page-use-confirm");
      assert.match(await eventually(notice, (text) => /plans this subject for itself/.test(text), { timeout: 15000 }), /5XHBT now plans this subject for itself: a copy of the line Standard[^]*takes .*Panache/i);
      assert.deepEqual(await eventually(() => use(ids.offer).catch(() => []), (told) => told[2] === "used", { timeout: 15000 }), [true, false, "used", "5XHBT takes it"]);
      assert.match(page.url(), /[?&]line=\d+/);
      // The offer counts for the class now: on the board and in its lesson log.
      assert.deepEqual([await held(), await unused()], [{ done: 1, total: 3, state: "some" }, []]);
      await shot(page, "page-offers-class");
      await undoAndWait(page, ".sl-exam-undo-notice .sl-exam-undo");
      assert.deepEqual(await eventually(unused, (list) => list.length === 1), [[offer, "notTaken"]]);
      assert.equal(inDatabase((db) => db.prepare("SELECT COUNT(*) AS n FROM class_line").get().n), 0, "the class follows Standard again");

      // The school's standard is not the teacher's line either; the default line is shown without a course, and only words stand there.
      await openPage(page, `/exam/curricula/${wmc.id}/grades/5?line=${standard}`, item(ids.offer));
      assert.equal(await page.$$eval(".sl-exam-page-use-action", (buttons) => buttons.length), 0);
    } finally {
      inDatabase((db) => {
        db.prepare(`DELETE FROM line_item_use WHERE block_id = ?`).run(block);
        db.prepare(`DELETE FROM curriculum_item WHERE block_id = ? AND id NOT IN (${itemsBefore.join(",") || 0})`).run(block);
      });
    }
  });

  test("not done on purpose: beside Done earlier on an unfolded item, by keyboard, in words and with Undo, one mark at a time and none on a block's head; an offer the line takes says so; the brick says held and its sheet names the page; the comparison lists it (course-not-done, block-page-offers)", async () => {
    const page = teacher.page;
    const { wmc, klass, mine, standard } = made;
    const block = wmc.blocks.Architecture;
    const offer = `${folder}/(03) Panache (TECH).md`;
    const second = `${folder}/(04) Graded (PRES).md`;
    const inDatabase = (work) => {
      const { db } = openDatabase(run.databasePath);
      try {
        return work(db);
      } finally {
        db.close();
      }
    };
    const itemsBefore = inDatabase((db) => db.prepare("SELECT id FROM curriculum_item WHERE block_id = ?").all(block).map((row) => row.id));
    // Architecture: the page the class held, a second page of the standard, and an offer that the class's line takes.
    const ids = inDatabase((db) => {
      addItems(db, block, { items: [{ kind: "page", path: second }] });
      const after = addItems(db, block, { items: [{ kind: "page", path: offer }], offered: true });
      setLineItemUse(db, standard, block, [{ path: offer }], true, { username: "board-colleague" });
      const items = after.blocks.find((each) => each.id === block).items;
      return { second: items.find((item) => item.path === second).id, offer: items.find((item) => item.path === offer).id };
    });
    const plan = async () => (await api(teacher, `/courses/${klass.courseId}/plan`)).json;
    const marks = async () => {
      const read = await plan();
      return [read.notDone.pages, read.doneEarlier.pages];
    };
    const ofBlock = async () => (await api(teacher, `/classes/${klass.id}/curriculum`)).json.subjects.find((subject) => subject.curriculumId === wmc.id).blocks.find((each) => each.id === block);
    const panelBlock = `.sl-exam-plan-panel-block[data-block="${block}"]`;
    const panelItem = (id) => `.sl-exam-plan-panel-item[data-panel-item="${id}"]`;
    const unplanned = () => page.$eval(`${panelBlock} .sl-exam-plan-unplanned-in`, (element) => Number.parseInt(element.innerText, 10)).catch(() => 0);
    const notice = () => page.$$eval(".sl-exam-undo-notice .sl-exam-undo-text", (texts) => texts.map((text) => text.innerText.trim()).join(" | "));
    const year = yearOf(start).name;
    const before = page.viewport();
    try {
      // An offer the line takes: named where it is planned, and counted as any page; a page of the standard says nothing.
      await openPage(page, `/exam/courses/${klass.courseId}/plan`, `${panelBlock} ${panelItem(ids.offer)}`);
      assert.deepEqual((await plan()).takenOffers, [{ blockId: block, path: offer, setupId: null }]);
      const told = await page.$$eval(`${panelBlock} .sl-exam-plan-panel-item`, (list) => list.map((each) => [each.dataset.offer ?? null, each.dataset.unused ?? null, each.querySelector(".sl-exam-plan-offer-word")?.innerText.trim() ?? null]));
      assert.deepEqual(told, [[null, null, null], [null, null, null], ["true", null, "Offer"]]);
      assert.match(await page.$eval(`${panelItem(ids.offer)} .sl-exam-plan-panel-add`, (button) => button.getAttribute("aria-label")), /, Offer$/);
      assert.doesNotMatch(await page.$eval(`${panelItem(ids.second)} .sl-exam-plan-panel-add`, (button) => button.getAttribute("aria-label")), /Offer/);
      const open = await unplanned();
      assert.ok(open >= 2, "the second page and the offer are not planned yet");

      // Unfolded: the two marks side by side, each with a name that names the page; none on the block's head.
      await click(page, `[data-focus="panel-item-${ids.second}"]`);
      const skip = `[data-focus="panel-not-done-${ids.second}"]`;
      const earlier = `[data-focus="panel-earlier-${ids.second}"]`;
      await page.waitForSelector(skip, { timeout: 10000 });
      assert.deepEqual(await page.$eval(`${panelItem(ids.second)} .sl-exam-plan-marks`, (group) => [group.getAttribute("role"), [...group.querySelectorAll("label")].map((label) => label.innerText.trim())]), ["group", ["Done earlier", "Not done, on purpose"]]);
      assert.match(await page.$eval(skip, (box) => `${box.checked} ${box.getAttribute("aria-label")}`), /^false Not done, on purpose: .*Graded/);
      assert.equal(await page.$(`${panelBlock} .sl-exam-plan-panel-block-head .sl-exam-not-done-toggle`), null);

      // By keyboard: marked, said in words, announced with Undo, the focus still on the box.
      await page.focus(skip);
      await page.keyboard.press("Space");
      assert.match(await eventually(notice, (text) => /not done/.test(text)), /Graded marked as not done on purpose\./);
      await page.waitForFunction((selector) => document.querySelector(selector)?.checked === true, { timeout: 10000 }, skip);
      assert.deepEqual(await marks(), [[second], []]);
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.focus), `panel-not-done-${ids.second}`);
      const drawn = await page.$eval(panelItem(ids.second), (item) => ({ notDone: item.dataset.notDone, words: item.querySelector(".sl-exam-plan-not-done")?.innerText.trim(), icon: Boolean(item.querySelector(".sl-exam-plan-not-done svg")), name: item.querySelector(".sl-exam-plan-panel-add").getAttribute("aria-label"), border: getComputedStyle(item.querySelector(".sl-exam-plan-panel-add")).borderTopStyle }));
      assert.deepEqual([drawn.notDone, drawn.words, drawn.icon, drawn.border], ["true", "not done on purpose", true, "dashed"]);
      assert.match(drawn.name, /, not done on purpose$/);
      assert.equal(await unplanned(), open - 1, "it no longer counts as not planned yet");
      await shot(page, "not-done-panel");

      // One mark at a time: done earlier takes it away, and one Undo puts both back.
      await click(page, earlier);
      await page.waitForFunction((a, b) => document.querySelector(a)?.checked === true && document.querySelector(b)?.checked === false, { timeout: 10000 }, earlier, skip);
      assert.deepEqual(await marks(), [[], [second]]);
      assert.equal(await page.$eval(`${panelItem(ids.second)} .sl-exam-plan-earlier:not(.sl-exam-plan-not-done)`, (words) => words.innerText.trim()), "done earlier");
      await undoAndWait(page, ".sl-exam-undo-notice:last-child .sl-exam-undo");
      assert.deepEqual(await eventually(marks, ([notDone]) => notDone.length === 1), [[second], []]);

      // A phone's width and the dark scheme: the two boxes and the words stay inside the panel.
      await page.setViewport({ width: 390, height: 800 });
      await openPage(page, `/exam/courses/${klass.courseId}/plan`, ".sl-exam-plan");
      if (await page.$eval(".sl-exam-plan-panel-toggle", (toggle) => toggle.getAttribute("aria-expanded")).catch(() => "true") === "false") await click(page, ".sl-exam-plan-panel-toggle");
      await page.waitForSelector(`[data-focus="panel-item-${ids.second}"]`, { timeout: 10000, visible: true });
      await click(page, `[data-focus="panel-item-${ids.second}"]`);
      await page.waitForSelector(skip, { timeout: 10000 });
      const fits = await page.$eval(panelItem(ids.second), (item) => {
        const panel = item.closest(".sl-exam-plan-panel").getBoundingClientRect();
        return [...item.querySelectorAll(".sl-exam-plan-marks label, .sl-exam-plan-not-done")].every((each) => each.getBoundingClientRect().right <= panel.right + 1 && each.getBoundingClientRect().left >= panel.left - 1);
      });
      assert.equal(fits, true, "nothing of the marks leaves the panel at 390 px");
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, "the page is no wider than the screen");
      await shot(page, "not-done-panel-phone");
      await page.setViewport(before);

      // The board: the line gives the offer back; the class held the first page and does not do the second - the brick says held, the sheet names the page.
      inDatabase((db) => setLineItemUse(db, standard, block, [{ path: offer }], false, { username: "board-colleague" }));
      const found = await ofBlock();
      assert.deepEqual([found.held, found.notDone], [{ done: 1, total: 1, state: "all" }, [{ path: second, setupId: null, title: "Graded", year }]]);
      await openPage(page, `/exam/classes/${klass.id}/curriculum?block=${block}`, ".sl-exam-board-sheet [data-not-done]");
      assert.match(await page.$eval(brick(block), (element) => element.innerText), /held/i);
      assert.equal(await page.$eval(".sl-exam-board-sheet [data-not-done]", (words) => words.innerText.trim()), `1 page: Graded (${year})`);
      assert.match(await sheetText(page), /Held\s*1 of 1[^]*Not done, on purpose\s*1 page: Graded/);
      await shot(page, "not-done-sheet");

      // The comparison of a takeover: last year's course left the page of Kubernetes out, so Kubernetes is not open and the page is listed.
      inDatabase((db) => {
        const last = db.prepare("SELECT c.id FROM course c JOIN class k ON k.id = c.class_id WHERE k.name = '4xhbt' COLLATE NOCASE").get().id;
        setNotDone(db, getCourse(db, last), { items: [{ path: pages.queries }], done: true }, { username: "board-colleague" });
      });
      await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${wmc.id}`, '[data-focus="follow-do"]');
      await page.select('[data-focus="follow-line"]', String(mine));
      await page.waitForSelector('[data-comparison="candidate"] [data-compared="notDone"]', { timeout: 10000 });
      const compared = await page.$eval('[data-comparison="candidate"]', (box) => box.innerText.replace(/\s+/g, " "));
      assert.match(compared, new RegExp(`Not done, on purpose \\(2\\)[^]*Kubernetes 4 SS · Queries \\(${yearOf(start - 1).name}\\) Architecture 5 WS · Graded \\(${year}\\)`));
      assert.doesNotMatch(compared, /Open \(\d+\)/, "it makes no block open");
      await shot(page, "not-done-compared");
    } finally {
      await page.setViewport(before).catch(() => {});
      inDatabase((db) => {
        db.exec("DELETE FROM course_not_done; DELETE FROM course_done_earlier");
        db.prepare("DELETE FROM line_item_use WHERE block_id = ?").run(block);
        db.prepare(`DELETE FROM curriculum_item WHERE block_id = ? AND id NOT IN (${itemsBefore.join(",") || 0})`).run(block);
      });
    }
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

      // What came with the lines, at a phone's width and in both themes: every text readable on its ground, nothing wider than the screen.
      const narrow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && [...document.querySelectorAll(".sl-exam-board-sheet *")].every((element) => element.getBoundingClientRect().right <= window.innerWidth + 1));
      const faint = (selectors) =>
        page.evaluate((list) => {
          const channels = (colour) => colour.match(/[\d.]+/g).map(Number);
          const light = (colour) => {
            const [r, g, b] = channels(colour).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const ground = (element) => {
            for (let each = element; each; each = each.parentElement) {
              const colour = getComputedStyle(each).backgroundColor;
              if (channels(colour).length === 3 || channels(colour)[3] === 1) return colour;
            }
            return getComputedStyle(document.body).backgroundColor;
          };
          return list.flatMap((selector) => {
            const found = [...document.querySelectorAll(selector)];
            if (found.length === 0) return [`${selector}: missing`];
            return found.flatMap((element) => {
              const [text, back] = [light(getComputedStyle(element).color), light(ground(element))];
              const ratio = (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
              return ratio >= 4.5 ? [] : [`${selector}: ${ratio.toFixed(2)}`];
            });
          });
        }, selectors);
      const settle = () => new Promise((resolve) => setTimeout(resolve, 600));
      // A colleague's line with the copy offered.
      const lineParts = [".sl-exam-board-no-calendar", ".sl-exam-board-copy p", ".sl-exam-board-copy input", ".sl-exam-board-copy button", ".sl-exam-board-competences-head", "div.sl-exam-board-competence", ".sl-exam-board-sheet h3", ".sl-exam-board-marker"];
      await openPage(page, `/exam/programmes/${made.programme}?line=${made.colleague}&subject=${wmc.id}`, '[data-focus="copy-line"]');
      assert.ok(await narrow(), "a line's board: nothing wider than the screen");
      assert.deepEqual(await faint(lineParts), []);
      await shot(page, "line-phone");
      await setDark(true);
      await settle();
      assert.deepEqual(await faint(lineParts), []);
      await shot(page, "line-phone-dark");
      await setDark(false);
      // A class planned for itself, its own competence marked, asked whether it goes back to the line.
      assert.equal((await api(teacher, `/classes/${klass.id}/curriculum/blocks/${wmc.blocks.Kubernetes}`, { method: "PUT", body: { grade: 5, semester: 1 } })).status, 200);
      assert.equal((await api(teacher, `/classes/${klass.id}/curriculum/subjects/${wmc.id}/competences`, { method: "POST", body: { name: "Use Kafka Streams", legalId: made.legal } })).status, 200);
      const backParts = ["[data-follows]", ".sl-exam-board-back p", ".sl-exam-board-back li", ".sl-exam-board-back button", ".sl-exam-board-mark", ".sl-exam-board-competence"];
      await openPage(page, `/exam/classes/${klass.id}/curriculum?subject=${wmc.id}`, '[data-focus="follow-do"]');
      assert.ok(await narrow(), "the choice of a line: nothing wider than the screen");
      assert.deepEqual(await faint(["[data-follows]", ".sl-exam-board-follow select", ".sl-exam-board-follow button", ".sl-exam-board-tool-name"]), []);
      await page.select('[data-focus="follow-line"]', String(made.standard));
      await click(page, '[data-focus="when-whole"]');
      await click(page, '[data-focus="follow-do"]');
      await page.waitForSelector(".sl-exam-board-back", { timeout: 10000 });
      assert.match(await page.$eval(".sl-exam-board-back", (group) => group.innerText.replace(/\s+/g, " ")), /Kubernetes: now in 5 WS, in the line in 4 SS\./);
      assert.ok(await narrow(), "the way back: nothing wider than the screen");
      assert.deepEqual(await faint(backParts), []);
      await page.$eval(".sl-exam-board-back", (group) => group.scrollIntoView({ block: "center" }));
      await shot(page, "class-way-back-phone");
      await setDark(true);
      await settle();
      assert.deepEqual(await faint(backParts), []);
      await shot(page, "class-way-back-phone-dark");
      await setDark(false);
      await page.setViewport(before);
      // The owner's line with a block's sheet, dark.
      const coverParts = [".sl-exam-board-cover select", ".sl-exam-board-cover input", ".sl-exam-board-tool-name", ".sl-exam-board-sheet [data-comp]", ".sl-exam-board-mine"];
      await openPage(page, `/exam/programmes/${made.programme}?line=${made.mine}&block=${wmc.blocks.Backend}`, '[data-focus="cover-add"]');
      assert.deepEqual(await faint(coverParts), []);
      await setDark(true);
      await settle();
      assert.deepEqual(await faint(coverParts), []);
      await shot(page, "line-block-sheet-dark");
      await setDark(false);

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
      assert.deepEqual(await layers(page), { "": ["The school's standard"], Lines: ["BWMC: Colleague", "BWMC: Mine", "BWMC: Standard"], Classes: ["5XHBT*"] });
      await page.select('[data-focus="layer"]', "school");
      await page.waitForFunction(() => /school's standard/.test(document.querySelector("#markdown-content h1")?.innerText ?? ""), { timeout: 20000 });
      // And on to a line, which the address names.
      await page.waitForSelector('[data-focus="layer"]', { timeout: 20000 });
      await page.select('[data-focus="layer"]', `line-${made.mine}`);
      await page.waitForFunction(() => /line Mine/.test(document.querySelector("#markdown-content h1")?.innerText ?? ""), { timeout: 20000 });
      assert.match(page.url(), new RegExp(`/exam/programmes/${made.programme}\\?(.*&)?line=${made.mine}\\b`));
    } finally {
      await page.setViewport(before);
    }
  });
});
