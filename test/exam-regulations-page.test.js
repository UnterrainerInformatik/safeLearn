/**
 * Regulations side by side (`regulations`), in the browser: the page of a
 * programme with the table of lessons and the subjects' regulations, what an
 * admin starts, corrects and deletes there and what a teacher reads; the
 * regulation in the band of a curriculum's first page with the chooser of
 * lines; the starting years on the board of the school's standard; the sheet
 * of a class whose line belongs to another regulation; Coverage with a
 * regulation apart; both themes and a phone's width.
 *
 * In a process of its own against a database of its own, as `exam.test.js`.
 * The school is entered straight into that database; what holds for whom is
 * checked without a browser (`exam-regulations.test.js`).
 */

import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";

import { applicationUrl, click, eventually, keepEvidenceOnFailure, openPage, reauthenticate, setPreferences, sharedSession, shutdown, useExamModule } from "./harness.js";
import { cohortOf, createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, setCover } from "../exam/competences.js";
import { addBlock, createCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { createLine, followLine, setDefaultLine } from "../exam/lines.js";
import { setProgramme } from "../exam/programmes.js";
import { enterTeacher } from "./exam-fixtures.js";

const run = useExamModule();
keepEvidenceOnFailure(import.meta.filename, { beforeEach, afterEach });

/** The school year that holds today. */
const now = new Date();
const start = now.getUTCMonth() >= 8 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
/** The year the classes of grade 2 started in: what is started from it on holds for them and not for those of grade 4. */
const fresh = start - 1;

describe("the page Regulations and what follows from it (regulations)", () => {
  let teacher;
  let admin;
  let student;
  let made;
  const shots = process.env.SAFELEARN_TEST_SHOTS;
  /** With `SAFELEARN_TEST_SHOTS`: a picture, and the page's markup beside it, which another browser can lay out with the real stylesheets. */
  const shot = async (page, name) => {
    if (!shots) return;
    await page.screenshot({ path: path.join(shots, `regulations-${name}.png`), fullPage: true });
    await writeFile(path.join(shots, `regulations-${name}.html`), await page.content());
  };
  const text = (page, selector) => page.$eval(selector, (element) => element.innerText.replace(/\s+/g, " ").trim());
  const options = (page, selector) => page.$$eval(`${selector} option`, (list) => list.map((option) => option.textContent.trim()));
  const url = () => `/exam/programmes/${made.programme}/regulations`;
  const row = (id) => `.sl-exam-regulations-table tr[data-row="${id}"]`;
  const cells = (page, id) => page.$$eval(`${row(id)} > td`, (list) => list.map((cell) => [cell.dataset.from, cell.dataset.state]));
  /** Writes `value` into the year field of the open dialog. */
  const enterYear = async (page, value) => {
    await page.$eval('dialog [data-focus="regulation-year"]', (field, year) => ((field.value = year), field.dispatchEvent(new Event("input", { bubbles: true }))), String(value));
  };
  const menuItem = async (page, holder, label) => {
    await click(page, `${holder} .sl-exam-regulation-menu`);
    const item = await eventually(async () => {
      for (const each of await page.$$(".sl-exam-menu-item")) if ((await each.evaluate((element) => element.innerText.trim())).startsWith(label)) return each;
      return null;
    }, Boolean);
    assert.ok(item, `the menu offers ${label}`);
    await item.click();
  };

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    admin = await sharedSession("admin");
    for (const session of [student, teacher, admin]) await reauthenticate(session).catch(() => {});
    await setPreferences(teacher, {});
    await setPreferences(admin, {});
    const username = teacher.username.toLowerCase();
    const { db } = openDatabase(run.databasePath);
    try {
      const year = createYear(db, { name: `${start}/${String((start + 1) % 100).padStart(2, "0")}`, startsOn: `${start}-09-01`, summerStartsOn: `${start + 1}-02-15`, endsOn: `${start + 1}-08-31` });
      setCurrentYear(db, year.id);
      const curriculum = (name, fullName) => createCurriculum(db, { name, fullName }).id;
      const wmc = curriculum("RWMC", "Web and Mobile Computing");
      const dbi = curriculum("RDBI", "Databases");
      const block = addBlock(db, wmc, { grade: 2, semester: 1, title: "Docker" }).blocks.find((each) => each.title === "Docker").id;
      const legal = [addLegalCompetence(db, wmc, { grade: 2, name: "Containers" }), addLegalCompetence(db, wmc, { grade: 4, name: "Clusters" })];
      addLegalCompetence(db, dbi, { grade: 4, name: "SQL" });
      const standard = createLine(db, wmc, { name: "Standard" }, null);
      setDefaultLine(db, wmc, standard);
      setCover(db, standard, block, addCompetence(db, standard, { name: "Build containers", legalId: legal[0] }), true);
      const programme = setProgramme(db, { name: "Regulation Test", code: "hrt", subjects: [{ curriculumId: wmc, lessons: [0, 2, 0, 3, 3] }, { curriculumId: dbi, lessons: [0, 0, 2, 2, 0] }] });
      setProgramme(db, { name: "Sharing Test", code: "hrs", subjects: [{ curriculumId: wmc, lessons: [0, 2, 0, 2, 2] }] });
      const klass = (name) => {
        const id = createClass(db, year.id, { name, students: [{ username: "regulation-pupil" }] }).id;
        enterTeacher(db, id, username);
        const course = createCourse(db, id, { subject: "RWMC" });
        updateCourse(db, course.id, { curriculumId: wmc });
        return { id, cohort: cohortOf(name.toLowerCase(), year), courseId: course.id };
      };
      const classes = { second: klass("2XHRT"), chose: klass("2YHRT"), fourth: klass("4XHRT") };
      followLine(db, classes.chose.cohort, wmc, standard, {}, { username });
      made = { wmc, dbi, block, legal, standard, programme, ...classes };
    } finally {
      db.close();
    }
  });

  after(async () => {
    await shutdown();
  });

  test("one regulation: the page lists the table and each subject once; no page names a regulation or offers starting years", async () => {
    const page = admin.page;
    await openPage(page, url(), ".sl-exam-regulations-table");
    assert.equal(await text(page, "#markdown-content h1"), "Regulations");
    assert.deepEqual([await cells(page, "table"), await cells(page, made.wmc), await cells(page, made.dbi)], [[["", "there"]], [["", "there"]], [["", "there"]]]);
    assert.equal(await page.$(".sl-exam-regulation-note"), null);
    assert.equal(await page.$(`${row(made.wmc)} .sl-exam-regulation-range`), null);
    assert.equal(await page.$(".sl-exam-regulation-menu"), null, "the first ones are not changed here");
    await shot(page, "one");
    await openPage(page, `/exam/curricula/${made.wmc}`, '[data-focus="line"]');
    assert.equal(await page.$('[data-focus="regulation"]'), null);
    await openPage(page, `/exam/programmes/${made.programme}`, ".sl-exam-board-grid");
    assert.equal(await page.$('[data-focus="from"]'), null);
    assert.ok(await page.$("[data-to-regulations]"), "the board leads to the page");
    await openPage(page, "/exam/curricula", "[data-to-regulations]");
  });

  test("an admin starts the package: year, table and a subject, then what it would do, and only then it is stored; a forgotten subject says so", async () => {
    const page = admin.page;
    await openPage(page, url(), '[data-focus="regulation-start"]');
    await click(page, '[data-focus="regulation-start"]');
    await page.waitForSelector("dialog[open] .sl-exam-regulation-fields");
    await shot(page, "dialog");
    await enterYear(page, fresh);
    await click(page, `dialog [data-subject-tick="${made.wmc}"]`);
    await click(page, 'dialog [data-focus="regulation-next"]');
    await page.waitForSelector("dialog .sl-exam-regulation-plan");
    const plan = await text(page, "dialog .sl-exam-regulation-plan");
    assert.match(plan, new RegExp(`Table of lessons of Regulation Test from ${fresh} on: a copy of the newest with 2 subjects`));
    assert.match(plan, new RegExp(`RWMC from ${fresh} on: a copy of 2 legal competences\\. ?Holds for the classes of Sharing Test too`));
    assert.match(plan, /RWMC: 2XHRT chose no line/);
    assert.match(plan, /RWMC: 2YHRT keeps the line Standard/);
    await shot(page, "plan");
    // Back to the fields, which are as they were, and nothing is stored yet.
    await click(page, 'dialog [data-focus="regulation-back"]');
    assert.equal(await page.$eval(`dialog [data-subject-tick="${made.wmc}"]`, (tick) => tick.checked), true);
    assert.deepEqual(await cells(page, made.wmc), [["", "there"]]);
    await click(page, 'dialog [data-focus="regulation-next"]');
    await page.waitForSelector('dialog [data-focus="regulation-confirm"]:not([hidden])');
    await click(page, 'dialog [data-focus="regulation-confirm"]');
    await page.waitForSelector(`${row(made.wmc)} > td[data-from="${fresh}"][data-state="there"]`);
    assert.equal(await page.$("dialog[open]"), null);
    assert.deepEqual([await cells(page, "table"), await cells(page, made.dbi)], [[["", "there"], [String(fresh), "there"]], [["", "there"], [String(fresh), "none"]]]);
    assert.equal(await text(page, `${row(made.dbi)} [data-note="differs"]`), `no regulation from ${fresh} on as the table of lessons has`);
    assert.equal(await text(page, `${row(made.dbi)} > td[data-state="none"]`), `no regulation from ${fresh} on`);
    assert.match(await text(page, `${row(made.wmc)} > td[data-from="${fresh}"]`), new RegExp(`Classes that started from ${fresh} on 2 legal competences no line yet`));
    assert.match(await text(page, `${row("table")} > td[data-from="${fresh}"]`), /The same as the one before\./);
    await shot(page, "two");
    // A year that is not later is refused in the dialog, in words.
    await click(page, '[data-focus="regulation-start"]');
    await page.waitForSelector("dialog[open] .sl-exam-regulation-fields");
    await enterYear(page, fresh - 1);
    await click(page, 'dialog [data-focus="regulation-next"]');
    await page.waitForFunction(() => document.querySelector("dialog .sl-exam-message")?.hidden === false);
    assert.match(await text(page, "dialog .sl-exam-message"), /is not after the newest starting year of: Regulation Test/);
    await page.keyboard.press("Escape");
  });

  test("a teacher reads the same page without a control that changes anything; a student is refused", async () => {
    await openPage(teacher.page, url(), ".sl-exam-regulations-table");
    assert.deepEqual(await cells(teacher.page, made.wmc), [["", "there"], [String(fresh), "there"]]);
    assert.deepEqual(await teacher.page.$$eval(".sl-exam-regulations button, .sl-exam-regulations input, .sl-exam-regulations select", (list) => list.map((control) => control.dataset.focus ?? control.tagName)), ["programme"]);
    const status = await student.page.evaluate(async (address) => (await fetch(address, { credentials: "include", redirect: "manual" })).status, `${applicationUrl}/exam/api/programmes/${made.programme}/regulations`);
    assert.equal(status, 403);
  });

  test("the first page: the band names the regulation shown and offers the other; one without a line offers to copy a line into it", async () => {
    const page = admin.page;
    await openPage(page, `/exam/curricula/${made.wmc}?line=${made.standard}`, '[data-focus="regulation"]');
    assert.deepEqual(await options(page, '[data-focus="regulation"]'), [`up to ${fresh - 1}`, `from ${fresh} on`]);
    assert.equal(await page.$eval('[data-focus="regulation"]', (select) => select.selectedOptions[0].textContent.trim()), `up to ${fresh - 1}`);
    await page.select('[data-focus="regulation"]', await page.$eval('[data-focus="regulation"] option:last-child', (option) => option.value));
    await page.waitForSelector('[data-focus="line-copy-other"]');
    assert.match(page.url(), /[?&]regulation=\d+/);
    assert.match(await text(page, ".sl-exam-line-tool"), /This regulation has no line yet/);
    await shot(page, "subject-bare");
    await click(page, '[data-focus="line-copy-other"]');
    await page.waitForSelector('dialog [data-focus="other-line"]');
    await click(page, 'dialog [data-focus="other-line-next"]');
    await page.waitForSelector('dialog [data-focus="line-name"]');
    assert.match(await text(page, "dialog [data-line-regulation]"), new RegExp(`Classes that started from ${fresh} on`));
    await page.$eval('dialog [data-focus="line-name"]', (field) => (field.value = "Fresh"));
    await click(page, 'dialog [data-focus="line-confirm"]');
    await page.waitForSelector('[data-focus="line"]');
    assert.deepEqual(await options(page, '[data-focus="line"]'), ["Fresh"]);
    assert.match(page.url(), /[?&]line=\d+/);
    assert.doesNotMatch(page.url(), /regulation=/);
    // Reloaded, the address opens the same regulation by its line.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-focus="regulation"]');
    assert.equal(await page.$eval('[data-focus="regulation"]', (select) => select.selectedOptions[0].textContent.trim()), `from ${fresh} on`);
    await shot(page, "subject");
  });

  test("the board: the school's standard offers the starting years, and the address carries the choice; a class is named with its year and reads its own regulation's lines", async () => {
    const page = admin.page;
    await openPage(page, `/exam/programmes/${made.programme}`, '[data-focus="from"]');
    assert.deepEqual(await options(page, '[data-focus="from"]'), [`up to ${fresh - 1}`, `from ${fresh} on`]);
    await page.select('[data-focus="from"]', String(fresh - 1));
    assert.ok(await eventually(async () => page.url().includes(`from=${fresh - 1}`), true), "the address carries the choice");
    await shot(page, "board");
    await openPage(page, `/exam/classes/${made.chose.id}/curriculum?subject=${made.wmc}`, "[data-other-regulation]");
    assert.equal(await text(page, "#markdown-content h1"), `Curriculum of 2YHRT (started ${fresh})`);
    assert.equal(await page.$('[data-focus="from"]'), null);
    assert.match(await text(page, "[data-other-regulation]"), new RegExp(`belongs to the regulation for “Classes that started up to ${fresh - 1}”, while “Classes that started from ${fresh} on” holds for 2YHRT`));
    assert.deepEqual((await options(page, '[data-focus="follow-line"]')).map((name) => name.replace(/ \(.*/, "")), ["Standard", "Fresh"], "the line it keeps, and those of its own regulation");
    await shot(page, "class");
    await openPage(page, `/exam/classes/${made.second.id}/curriculum?subject=${made.wmc}`, "[data-follows]");
    assert.match(await text(page, "[data-follows]"), /no default line yet/);
    await openPage(page, `/exam/classes/${made.fourth.id}/curriculum?subject=${made.wmc}`, "[data-follows]");
    assert.match(await text(page, "[data-follows]"), /default line Standard/);
  });

  test("Coverage tells the regulations of a subject apart, the newest first", async () => {
    const page = admin.page;
    await openPage(page, `/exam/programmes/${made.programme}/coverage`, ".sl-exam-floor-regulation");
    const heads = await page.$$eval(`.sl-exam-floor-subject[data-subject="${made.wmc}"] .sl-exam-floor-regulation-head`, (list) => list.map((head) => head.innerText.replace(/\s+/g, " ").trim()));
    assert.deepEqual(heads, [`Classes that started from ${fresh} on 2 legal competences`, `Classes that started up to ${fresh - 1} 2 legal competences`]);
    assert.equal(await page.$(`.sl-exam-floor-subject[data-subject="${made.dbi}"] .sl-exam-floor-regulation`), null);
    await shot(page, "coverage");
  });

  test("a starting year is corrected after its classes are named; a regulation with a line is not deleted, a table is after a confirmation", async () => {
    const page = admin.page;
    await openPage(page, url(), ".sl-exam-regulation-menu");
    await menuItem(page, `${row(made.wmc)} > td[data-from="${fresh}"]`, "Delete");
    assert.ok(await eventually(() => page.evaluate(() => document.body.innerText.includes("these still belong to it: Fresh")), true), "the refusal names the line");
    await menuItem(page, `${row("table")} > td[data-from="${fresh}"]`, "Change the starting year");
    await page.waitForSelector("dialog .sl-exam-regulation-fields");
    await enterYear(page, fresh + 1);
    await page.keyboard.press("Enter");
    await page.waitForSelector("dialog .sl-exam-regulation-plan");
    assert.match(await text(page, "dialog .sl-exam-regulation-plan"), /Another one then holds for: 2XHRT, 2YHRT/);
    await click(page, 'dialog [data-focus="regulation-confirm"]');
    await page.waitForSelector(`${row("table")} > td[data-from="${fresh + 1}"][data-state="there"]`);
    assert.equal(await text(page, `${row(made.wmc)} [data-note="differs"]`), `newest regulation from ${fresh} on, newest table of lessons from ${fresh + 1} on`);
    await shot(page, "three");
    await menuItem(page, `${row("table")} > td[data-from="${fresh + 1}"]`, "Delete");
    await page.waitForSelector(".sl-exam-danger-confirm");
    assert.match(await text(page, ".sl-exam-danger"), /The table of lessons with 2 subjects/);
    // A double click's second half confirms nothing.
    await new Promise((resolve) => setTimeout(resolve, 500));
    await click(page, ".sl-exam-danger-confirm");
    const left = [["", "there"], [String(fresh), "none"]];
    assert.deepEqual(await eventually(() => cells(page, "table"), left), left);
  });

  test("both themes and a phone: every text is readable on its ground, a row is a block with its years named, nothing is wider than the screen", async () => {
    const page = admin.page;
    const before = page.viewport();
    const setDark = async (dark) => {
      await page.evaluate((on) => document.querySelectorAll("body, #markdown-content").forEach((element) => element.classList.toggle("dark-mode", on)), dark);
      await new Promise((resolve) => setTimeout(resolve, 600));
    };
    /** The texts with less than 4.5:1 to their ground, and the weight of a subject's note: the same in both themes. */
    const faint = () =>
      page.evaluate(() => {
        const channels = (colour) => colour.match(/[\d.]+/g).map(Number);
        const light = (colour) => {
          const [r, g, b] = channels(colour).map((value) => (value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const ground = (element) => {
          for (let each = element; each; each = each.parentElement) {
            const colour = getComputedStyle(each).backgroundColor;
            if (channels(colour).length === 3 || channels(colour)[3] === 1) return colour;
          }
          return getComputedStyle(document.body).backgroundColor;
        };
        const parts = [".sl-exam-regulations-what", '[data-focus="regulation-start"]', ".sl-exam-regulation-range", ".sl-exam-regulation-note", ".sl-exam-regulation-full-name", ".sl-exam-regulation-lessons > summary", ".sl-exam-regulation-cell a", ".sl-exam-regulation-menu"];
        return parts.flatMap((selector) => {
          const found = [...document.querySelectorAll(selector)];
          if (found.length === 0) return [`${selector}: missing`];
          return found.flatMap((element) => {
            const [ink, back] = [light(getComputedStyle(element).color), light(ground(element))];
            const ratio = (Math.max(ink, back) + 0.05) / (Math.min(ink, back) + 0.05);
            return [...(ratio >= 4.5 ? [] : [`${selector}: ${ratio.toFixed(2)}`]), ...(selector.endsWith("note") && getComputedStyle(element).fontWeight !== "400" ? [`${selector}: bold`] : [])];
          });
        });
      });
    try {
      await openPage(page, url(), ".sl-exam-regulations-table");
      assert.deepEqual(await faint(), [], "light");
      await setDark(true);
      await shot(page, "dark");
      assert.deepEqual(await faint(), [], "dark");
      await setDark(false);
      await page.setViewport({ width: 390, height: 844 });
      await openPage(page, url(), ".sl-exam-regulations-table");
      const narrow = () =>
        page.evaluate(() => ({
          page: document.documentElement.scrollWidth <= window.innerWidth,
          cells: [...document.querySelectorAll(".sl-exam-regulation-cell")].every((cell) => cell.getBoundingClientRect().right <= window.innerWidth && getComputedStyle(cell, "::before").content.length > 2),
        }));
      assert.deepEqual(await eventually(narrow, { page: true, cells: true }), { page: true, cells: true });
      await shot(page, "phone");
      // The dialog fits as well, and the keyboard alone fills and closes it.
      await page.focus('[data-focus="regulation-start"]');
      await page.keyboard.press("Enter");
      await page.waitForSelector("dialog[open] .sl-exam-regulation-fields");
      assert.equal(await page.evaluate(() => document.activeElement.dataset.focus), "regulation-year");
      assert.equal(await page.$eval("dialog[open]", (dialog) => dialog.getBoundingClientRect().right <= window.innerWidth && dialog.scrollWidth <= dialog.clientWidth), true, "the dialog fits");
      await shot(page, "phone-dialog");
      await page.keyboard.press("Escape");
      assert.equal(await eventually(() => page.evaluate(() => document.activeElement?.dataset.focus ?? null), "regulation-start"), "regulation-start", "the focus returns");
    } finally {
      await page.setViewport(before);
    }
  });
});
