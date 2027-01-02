/**
 * The coverage forecast (`coverage-forecast`) in the browser: the section
 * "Classes this school year" on the page Coverage of a programme, the
 * forecast in a subject's sheet on a class's board, and the notice in the
 * teacher's lesson log that follows every change - what is not taught any
 * more with its reasons, nothing falling out, no lesson plan, open from an
 * earlier year -, who is told it, both themes and a phone's width.
 *
 * In a process of its own against a database of its own, as `exam.test.js`.
 * The derivation is checked without a browser
 * (`exam-coverage-forecast.test.js`), the routes and the MCP tool in
 * `exam-board-routes.test.js`.
 */

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";

import { applicationUrl, click, eventually, keepEvidenceOnFailure, openPage, reauthenticate, setPreferences, sharedSession, shutdown, undoAndWait, useExamModule } from "./harness.js";
import { createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { parsePeriods } from "../exam/client/periods.js";
import { addCompetence, addLegalCompetence, setCover } from "../exam/competences.js";
import { addBlock, addItems, createCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { createForecast, setForecast } from "../exam/forecast.js";
import { createColumn, setResult } from "../exam/gradebook.js";
import { createLine, setDefaultLine } from "../exam/lines.js";
import { setProgramme } from "../exam/programmes.js";
import { scanFiles } from "../obsidian.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";

const schoolPeriods = "1=08:00-08:50,2=08:55-09:45";
const run = useExamModule({ env: { SCHOOL_PERIODS: schoolPeriods } });
keepEvidenceOnFailure(import.meta.filename, { beforeEach, afterEach });

const periods = parsePeriods(schoolPeriods);
const folder = "navigation-tests/(02) Second";
const pages = { docker: `${folder}/(01) Basics (PRES).md`, threads: `${folder}/(02) Queries (PRES).md`, android: `${folder}/(03) Panache (EXE).md`, pods: "test-md-file.md" };

/** The school year that holds today, and the one before it. */
const now = new Date();
const start = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
const yearOf = (from) => ({ name: `${from}/${String((from + 1) % 100).padStart(2, "0")}`, startsOn: `${from}-09-01`, summerStartsOn: `${from + 1}-02-15`, endsOn: `${from + 1}-08-31` });
const today = now.toISOString().slice(0, 10);
/** The first day from `date` on that is a weekday: every course here has a lesson in period 1 of every weekday. */
const weekday = (date, step = 1) => {
  const day = new Date(`${date}T00:00:00Z`);
  while ([0, 6].includes(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + step);
  return day.toISOString().slice(0, 10);
};
const inDays = (count) => new Date(Date.parse(`${today}T00:00:00Z`) + count * 864e5).toISOString().slice(0, 10);

/** Asks `address` of the API as `session` and answers its status. */
const statusOf = (session, address) => session.page.evaluate(async (url) => (await fetch(url, { credentials: "include", headers: { Accept: "application/json" } })).status, `${applicationUrl}/exam/api${address}`);

describe("the coverage forecast on Coverage, on the board and in the lesson log (coverage-forecast)", () => {
  let teacher;
  let admin;
  let student;
  let made;
  const shots = process.env.SAFELEARN_TEST_SHOTS;
  /** With `SAFELEARN_TEST_SHOTS`: a picture, and the page's markup beside it, which another browser can lay out with the real stylesheets. */
  const shot = async (page, name) => {
    if (!shots) return;
    await page.screenshot({ path: path.join(shots, `outlook-${name}.png`), fullPage: true });
    await writeFile(path.join(shots, `outlook-${name}.html`), await page.content());
  };
  const text = (page, selector) => page.$eval(selector, (element) => element.innerText.replace(/\s+/g, " ").trim());
  const texts = (page, selector) => page.$$eval(selector, (list) => list.map((element) => element.innerText.replace(/\s+/g, " ").trim()));
  const klassOf = (klass) => `.sl-exam-outlook-class[data-class="${klass.id}"]`;
  const subjectOf = (klass) => `${klassOf(klass)} .sl-exam-outlook-subject`;
  const bare = (address) => address.replace(/[?&](year|class|course)=\d+/g, "").replace(/^([^?]*)&/, "$1?");
  const coverage = () => `/exam/programmes/${made.programme}/coverage`;
  /** The reasons under what is not taught any more, read inside `root`. */
  const reasons = (page, root) => page.$$eval(`${root} .sl-exam-outlook-falls .sl-exam-outlook-legal > li`, (list) => list.map((item) => [item.firstElementChild.innerText.replace(/\s+/g, " ").trim(), [...item.querySelectorAll(".sl-exam-outlook-why > li")].map((why) => why.innerText.replace(/\s+/g, " ").trim())]));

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
      const last = createYear(db, yearOf(start - 1));
      const year = createYear(db, yearOf(start));
      setCurrentYear(db, year.id);
      const curriculum = createCurriculum(db, { name: "CFOR", fullName: "Forecasting" }).id;
      const block = (grade, semester, title, page) => {
        const id = addBlock(db, curriculum, { grade, semester, title }).blocks.find((each) => each.title === title).id;
        addItems(db, id, { items: [{ kind: "page", path: page }] });
        return id;
      };
      const blocks = { docker: block(4, 1, "Docker", pages.docker), threads: block(4, 1, "Threads", pages.threads), android: block(4, 2, "Android", pages.android), pods: block(5, 1, "Kubernetes", pages.pods) };
      const legal = {
        l41: addLegalCompetence(db, curriculum, { grade: 4, name: "Containers" }),
        l42: addLegalCompetence(db, curriculum, { grade: 4, name: "Concurrency" }),
        l43: addLegalCompetence(db, curriculum, { grade: 4, name: "Mobile" }),
        l51: addLegalCompetence(db, curriculum, { grade: 5, name: "Clusters" }),
      };
      const line = createLine(db, curriculum, { name: "Standard" }, null);
      setDefaultLine(db, curriculum, line);
      const competence = (name, legalId, blockId, grade = null) => {
        const id = addCompetence(db, line, { name, legalId, grade });
        setCover(db, line, blockId, id, true);
        return id;
      };
      const c = { build: competence("Build containers", legal.l41, blocks.docker), images: competence("Build images", legal.l41, blocks.docker), threads: competence("Use threads", legal.l42, blocks.threads), apps: competence("Build apps", legal.l43, blocks.android) };
      competence("Ship apps", legal.l43, blocks.pods, 5);
      competence("Run a cluster", legal.l51, blocks.pods);
      const programme = setProgramme(db, { name: "Forecast Test", code: "hot", source: "Annex 3", subjects: [{ curriculumId: curriculum, lessons: [0, 0, 0, 5, 5] }] });
      const plan = (name, second) => {
        const id = createForecast(db, curriculum, { grade: 4, name }).id;
        setForecast(db, { forecastId: id }, { firstSemester: [], secondSemester: second });
        return id;
      };
      // `Long`: more lessons than the summer has before the one that holds `Android`.
      const long = plan("Long", [...Array.from({ length: 190 }, (_, index) => ({ entries: [{ text: `Lesson ${index + 1}` }] })), { entries: [{ path: pages.android }] }]);
      const short = plan("Short", []);

      const klass = (name, { seen = true, lessonPlan = null, inYear = year, curriculumId = curriculum } = {}) => {
        const id = createClass(db, inYear.id, { name, students: [{ username: "outlook-pupil", name: "Outlook Pupil" }] }).id;
        if (seen) enterTeacher(db, id, username);
        const course = createCourse(db, id, { subject: "CFOR" });
        if (seen) enterLessons(db, course.id, username, [1, 2, 3, 4, 5].map((day) => ({ weekday: day, period: 1 })), periods);
        if (curriculumId !== null) updateCourse(db, course.id, { curriculumId, ...(lessonPlan === null ? {} : { forecastId: lessonPlan }) });
        return { id, courseId: course.id };
      };
      const enter = (each, date, page) => db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path) VALUES (?, ?, 1, (SELECT COUNT(*) FROM plan_entry WHERE course_id = ? AND date = ?), ?)").run(each.courseId, date, each.courseId, date, page);
      const hold = (each, date, page) => db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, held_by, held_at) VALUES (?, ?, 1, (SELECT COUNT(*) FROM plan_entry WHERE course_id = ? AND date = ?), ?, ?, ?)").run(each.courseId, date, each.courseId, date, page, username, `${date}T08:00:00.000Z`);
      const first = weekday(`${start}-09-01`);

      // 4XHOT: Docker held, Threads entered by hand in a coming lesson, Android without room. 4YHOT: no lesson plan. 4ZHOT: nothing falls out. 4WHOT, which the teacher does not see, falls behind. 1XHOT: nothing to forecast.
      const falling = klass("4XHOT", { lessonPlan: long });
      hold(falling, first, pages.docker);
      const coming = weekday(inDays(7));
      enter(falling, coming, pages.threads);
      const blind = klass("4YHOT");
      const calm = klass("4ZHOT", { lessonPlan: short });
      for (const page of [pages.docker, pages.threads, pages.android]) hold(calm, first, page);
      setResult(db, createColumn(db, calm.courseId, { kind: "homework", name: "Containers", date: first, competences: [c.build] }).id, "outlook-pupil", { percent: 80 });
      const hidden = klass("4WHOT", { seen: false, lessonPlan: short });
      const nothing = klass("1XHOT", { curriculumId: null });
      // 5VHOT, last year's 4VHOT: Docker was held then and never assessed, Threads was not.
      const before = klass("4VHOT", { inYear: last });
      hold(before, weekday(`${start - 1}-09-01`), pages.docker);
      const older = klass("5VHOT");
      assert.ok(getCourse(db, older.courseId).curriculumId === curriculum);
      made = { curriculum, programme, legal, line, falling, coming, blind, calm, hidden, nothing, older };
    } finally {
      db.close();
    }
  });

  after(async () => {
    await shutdown();
  });

  test("the AV reads the section: how many classes, the classes by name, what falls out with its reasons, a class without a lesson plan, one in which nothing falls out, one open from last year and one with nothing to forecast", async () => {
    const page = admin.page;
    const { falling, blind, calm, hidden, nothing, older, curriculum, legal } = made;
    await openPage(page, coverage(), ".sl-exam-outlook-summary");
    assert.match(await text(page, ".sl-exam-floor-what"), /told in the section “Classes this school year”/);
    // The plan is sound; the classes are told apart from it.
    assert.match(await text(page, ".sl-exam-floor-summary:not(.sl-exam-outlook-summary)"), /^Nothing is below the floor\.$/);
    assert.equal(await text(page, ".sl-exam-outlook h2"), "Classes this school year");
    assert.equal(await text(page, ".sl-exam-outlook-summary"), "2 classes have a legal competence that is not taught any more. 2 courses without a forecast.");
    assert.ok(
      await page.evaluate(() => {
        const section = document.querySelector(".sl-exam-outlook");
        const after = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        return after(document.querySelector(".sl-exam-floor-summary"), section) && after(section, document.querySelector(".sl-exam-floor-subject"));
      }),
      "between the summary and the subjects"
    );
    assert.deepEqual(await page.$$eval(".sl-exam-outlook-class", (list) => list.map((each) => Number(each.dataset.class))), [nothing, hidden, falling, blind, calm, older].map((each) => each.id));
    assert.equal(await text(page, klassOf(nothing)), "1XHOT: nothing to forecast");
    // What falls out: sign, words, block, reason, and the later grade that covers it too.
    assert.deepEqual(await reasons(page, subjectOf(falling)), [["4.3 Mobile", ["Android: no room left in SS", "Covered later too: Kubernetes (5 WS)"]]]);
    assert.equal(await page.$$eval(".sl-exam-outlook-falls-title", (list) => list.every((title) => title.querySelector("svg") && /not taught any more this year$/.test(title.innerText.trim()))), true);
    assert.deepEqual((await reasons(page, subjectOf(hidden))).map(([name, [why]]) => [name, why]), [["4.1 Containers", "Docker: planned nowhere"], ["4.2 Concurrency", "Threads: planned nowhere"], ["4.3 Mobile", "Android: planned nowhere"]]);
    // The rest is one line that names on demand, by keyboard.
    const going = `${subjectOf(falling)} [data-state="going"]`;
    assert.deepEqual([await page.$eval(going, (details) => details.open), await text(page, `${going} > summary`)], [false, "0 covered · 2 still to assess"]);
    await page.focus(`${going} > summary`);
    await page.keyboard.press("Enter");
    assert.ok(await eventually(() => page.$eval(going, (details) => details.open), true));
    assert.deepEqual(await texts(page, `${going} li`), ["4.1 Containers still to assess Not assessed: 4.1.1 Build containers, 4.1.2 Build images", "4.2 Concurrency still to assess Not assessed: 4.2.1 Use threads"]);
    // No lesson plan: said so, with the lessons left, and no warning.
    assert.match(await text(page, `${subjectOf(blind)} .sl-exam-outlook-course`), /^No forecast, because no lesson plan is chosen\. \d+ lessons? left this school year\.$/);
    assert.equal(await text(page, `${subjectOf(blind)} [data-state="noForecast"] > summary`), "3 open, without a forecast");
    assert.equal(await page.$(`${subjectOf(blind)} .sl-exam-outlook-falls`), null);
    // Nothing falls out: one line with the two numbers.
    assert.equal(await text(page, `${subjectOf(calm)} [data-state="going"] > summary`), "1 covered · 2 still to assess");
    assert.equal(await page.$(`${subjectOf(calm)} .sl-exam-outlook-falls`), null);
    // Open from last year, apart.
    const earlier = `${subjectOf(older)} [data-state="earlier"]`;
    await page.$eval(earlier, (details) => (details.open = true));
    const lastYear = yearOf(start - 1).name;
    assert.equal(await text(page, `${earlier} > summary`), "2 open from earlier years");
    assert.deepEqual(await texts(page, `${earlier} li`), [`4.1 Containers ${lastYear}, taught and not assessed`, `4.2 Concurrency ${lastYear}, not taught`]);
    await shot(page, "coverage");
    // To the board with the subject, to the legal competence there, and to the lesson log.
    const href = (selector) => page.$eval(selector, (link) => link.getAttribute("href")).then(bare);
    assert.equal(await href(`${subjectOf(falling)} .sl-exam-outlook-to-board`), `/exam/classes/${falling.id}/curriculum?subject=${curriculum}`);
    assert.equal(await href(`${subjectOf(falling)} [data-legal="${legal.l43}"] > a`), `/exam/classes/${falling.id}/curriculum?subject=${curriculum}&legal=${legal.l43}`);
    assert.equal(await href(`${subjectOf(falling)} .sl-exam-outlook-to-log`), `/exam/courses/${falling.courseId}/plan`);
    assert.equal(await page.$(".sl-exam-outlook :is(button, input, select, textarea)"), null, "the section changes nothing");
  });

  test("a teacher is told only the classes they see, in the list and in the counts; a student is refused the data", async () => {
    const page = teacher.page;
    const { falling, hidden } = made;
    await openPage(page, coverage(), ".sl-exam-outlook-summary");
    assert.match(await text(page, ".sl-exam-outlook-summary"), /^1 class has a legal competence that is not taught any more\./);
    assert.equal(await page.$(klassOf(hidden)), null);
    assert.doesNotMatch(await text(page, ".sl-exam-floor"), /4WHOT/);
    assert.equal(await statusOf(teacher, `/classes/${hidden.id}/coverage-forecast`), 404);
    assert.equal(await statusOf(student, `/classes/${falling.id}/coverage-forecast`), 403);
  });

  test("the sheet on the class's board: above the legal competences, told by today whatever the key date is, each legal competence opens in it; none for the school's standard and a line", async () => {
    const page = teacher.page;
    const { falling, blind, curriculum, legal, programme, line } = made;
    const sheet = ".sl-exam-board-outlook";
    await openPage(page, `/exam/classes/${falling.id}/curriculum?subject=${curriculum}`, `${sheet} .sl-exam-outlook-falls`);
    assert.deepEqual(await reasons(page, sheet), [["4.3 Mobile", ["Android: no room left in SS", "Covered later too: Kubernetes (5 WS)"]]]);
    assert.match(await text(page, sheet), /^Forecast As of today, whatever the board's key date is\..*0 covered · 2 still to assess/);
    assert.ok(await page.evaluate(() => Boolean(document.querySelector(".sl-exam-board-outlook").compareDocumentPosition(document.querySelector(".sl-exam-board-sheet [data-legal-item]")) & Node.DOCUMENT_POSITION_FOLLOWING)), "above the legal competences");
    await shot(page, "sheet");
    // Another key date: the fillings follow it, the forecast does not.
    const told = await text(page, sheet);
    await openPage(page, `/exam/classes/${falling.id}/curriculum?subject=${curriculum}&date=${start}-09-01`, `${sheet} .sl-exam-outlook-falls`);
    assert.equal(await text(page, sheet), told);
    // A legal competence opens in the sheet and has the focus there.
    await click(page, `${sheet} [data-legal="${legal.l43}"] .sl-exam-outlook-open-legal`);
    assert.ok(await eventually(() => page.$eval(`[data-legal-toggle="${legal.l43}"]`, (toggle) => toggle.getAttribute("aria-expanded") === "true" && toggle === document.activeElement), true));
    assert.deepEqual(await reasons(page, sheet), [["4.3 Mobile", ["Android: no room left in SS", "Covered later too: Kubernetes (5 WS)"]]], "the forecast stays");
    // Without a lesson plan: said so, with what is open.
    await openPage(page, `/exam/classes/${blind.id}/curriculum?subject=${curriculum}`, `${sheet} [data-state="noForecast"]`);
    assert.match(await text(page, sheet), /3 open, without a forecast No forecast, because no lesson plan is chosen\./);
    // The plans of the school and of a line forecast nothing.
    for (const address of [`/exam/programmes/${programme}?subject=${curriculum}`, `/exam/programmes/${programme}?line=${line}&subject=${curriculum}`]) {
      await openPage(page, address, ".sl-exam-board-sheet [data-legal-item]");
      assert.equal(await page.$(sheet), null, address);
    }
  });

  test("the lesson log: a notice only with a warning, its names and reasons in a box that moves nothing, following a change and its Undo without a reload; none for a quiet log, without a lesson plan and in the preview as a student", async () => {
    const page = teacher.page;
    const { falling, calm, blind, coming, curriculum } = made;
    const notice = ".sl-exam-plan-outlook-count";
    const box = ".sl-exam-plan-outlook-box";
    await openPage(page, `/exam/courses/${falling.courseId}/plan`, notice);
    assert.equal(await text(page, notice), "1 legal competence falls out");
    assert.equal(await page.$eval(notice, (button) => button.getAttribute("aria-description")), "1 legal competence is not taught any more this year");
    // By keyboard: opened, left by Escape with the focus back; the grid stays where it is.
    const grid = () => page.$eval(".sl-exam-plan-scroll", (frame) => [Math.round(frame.getBoundingClientRect().top), frame.scrollTop]);
    await page.focus(notice);
    const before = await grid();
    await page.keyboard.press("Enter");
    await page.waitForSelector(box, { visible: true, timeout: 10000 });
    assert.deepEqual(await reasons(page, box), [["4.3 Mobile", ["Android: no room left in SS", "Covered later too: Kubernetes (5 WS)"]]]);
    assert.equal(bare(await page.$eval(`${box} a`, (link) => link.getAttribute("href"))), `/exam/classes/${falling.id}/curriculum?subject=${curriculum}`);
    assert.deepEqual(await grid(), before, "the grid is not moved");
    await shot(page, "log");
    await page.keyboard.press("Escape");
    assert.equal(await page.$(box), null);
    assert.equal(await page.$eval(notice, (button) => button === document.activeElement && button.getAttribute("aria-expanded") === "false"), true);
    // The only coming lesson of Threads loses its entry: a second one falls out, and Undo brings it back.
    const cell = `.sl-exam-plan-cell[data-key="${coming}|1"]`;
    await page.$eval(cell, (element) => element.scrollIntoView({ block: "center" }));
    await click(page, `${cell} .sl-exam-plan-entry-menu`);
    await click(page, '.sl-exam-menu-item[data-item="remove"]');
    assert.equal(await eventually(() => text(page, notice), "2 legal competences fall out"), "2 legal competences fall out");
    await undoAndWait(page, ".sl-exam-undo-notice .sl-exam-undo");
    assert.equal(await eventually(() => text(page, notice), "1 legal competence falls out"), "1 legal competence falls out");
    // Nothing falls out, or nothing is forecast: no notice.
    const asked = () => page.evaluate(() => performance.getEntriesByType("resource").some((entry) => /\/api\/classes\/\d+\/coverage-forecast/.test(entry.name) && entry.responseEnd > 0));
    for (const each of [calm, blind]) {
      await openPage(page, `/exam/courses/${each.courseId}/plan`, ".sl-exam-plan-toolbar");
      // The forecast was read and answered, and says nothing.
      assert.equal(await eventually(asked, true), true);
      await new Promise((resolve) => setTimeout(resolve, 300));
      assert.equal(await page.$(notice), null);
    }
    await openPage(page, `/exam/courses/${falling.courseId}/plan/student-view`, ".sl-exam-plan-scroll");
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.deepEqual([await page.$(".sl-exam-plan-outlook"), await asked()], [null, false], "the preview as a student tells nothing of it and does not ask");
  });

  test("both themes and a phone: every text readable on its ground and nothing wider than the screen", async () => {
    const page = admin.page;
    const before = page.viewport();
    const setDark = (dark) => page.evaluate((on) => document.querySelectorAll("body, #markdown-content").forEach((element) => element.classList.toggle("dark-mode", on)), dark);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 600));
    const faint = () =>
      page.evaluate(() => {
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
        return [...document.querySelectorAll(".sl-exam-outlook :is(h2, h3, p, summary, li, a, strong, .sl-exam-outlook-tag, .sl-exam-outlook-open, .sl-exam-outlook-block)")].flatMap((element) => {
          const [ink, back] = [light(getComputedStyle(element).color), light(ground(element))];
          const ratio = (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05);
          return ratio >= 4.5 ? [] : [`${element.className || element.tagName}: ${ratio.toFixed(2)}`];
        });
      });
    const open = async () => {
      await openPage(page, coverage(), ".sl-exam-outlook-summary");
      await page.$$eval(".sl-exam-outlook details", (list) => list.forEach((details) => (details.open = true)));
    };
    try {
      await open();
      assert.deepEqual(await faint(), [], "light");
      await setDark(true);
      await settle();
      assert.deepEqual(await faint(), [], "dark");
      await shot(page, "coverage-dark");
      await setDark(false);
      await page.setViewport({ width: 390, height: 844 });
      await open();
      const narrow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && [...document.querySelectorAll(".sl-exam-outlook *")].every((element) => element.getBoundingClientRect().right <= window.innerWidth + 1));
      assert.ok(await eventually(narrow, true), "nothing is wider than the screen");
      await shot(page, "phone");
      // The lesson log's box fits a phone too.
      await openPage(page, `/exam/courses/${made.falling.courseId}/plan`, ".sl-exam-plan-outlook-count");
      await click(page, ".sl-exam-plan-outlook-count");
      await page.waitForSelector(".sl-exam-plan-outlook-box", { visible: true, timeout: 10000 });
      assert.ok(await page.$eval(".sl-exam-plan-outlook-box", (box) => box.getBoundingClientRect().left >= 0 && box.getBoundingClientRect().right <= window.innerWidth + 1));
      await shot(page, "log-phone");
    } finally {
      await page.setViewport(before);
    }
  });
});
