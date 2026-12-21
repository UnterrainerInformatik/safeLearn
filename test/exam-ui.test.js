/**
 * The exam module's shared interface (`exam-ui-conventions`,
 * exam-ui-foundation-and-delete-tiers): the three tiers of deleting, undo, one
 * style for fields, tables and dialogs in both themes, target sizes, the
 * reason of a refusal at its field, the save status and the folded help.
 *
 * In a process of its own against a database of its own, as `exam.test.js`;
 * here the pages are looked at across the module, there feature by feature.
 */

import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";

import {
  applicationUrl,
  click,
  confirmByClick,
  confirmInDialog,
  confirmPauseMs,
  holdRequests,
  keepEvidenceOnFailure,
  openDangerDialog,
  openPage,
  reauthenticate,
  setPreferences,
  sharedSession,
  shutdown,
  undoAndWait,
  useExamModule,
} from "./harness.js";
import { openDatabase } from "../exam/db.js";
import { enterTeacher } from "./exam-fixtures.js";
import { createInBar } from "./exam-bar.js";
import { sittingRow } from "./exam-live.js";

const run = useExamModule();
keepEvidenceOnFailure(import.meta.filename, { beforeEach, afterEach });

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hours = (count) => new Date(Date.now() + count * 3600000).toISOString();

/** Asks the API as `session` and answers its JSON; another status than `expected` fails. */
async function api(session, path, { method = "GET", body, expected = 200 } = {}) {
  const { status, text } = await session.page.evaluate(
    async (address, method, body) => {
      const response = await fetch(address, {
        method,
        credentials: "include",
        headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: response.status, text: await response.text() };
    },
    `${applicationUrl}/exam/api${path}`,
    method,
    body
  );
  assert.equal(status, expected, `${method} ${path}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const year = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const weights = { onlineTests: 30, manualTests: 30, shortTests: 0, presentations: 0, projects: 10, participation: 15, homework: 15 };

describe("the module's shared interface", () => {
  let teacher;
  let student;
  let admin;
  let page;
  let klass;
  let course;
  let questions;
  /** The browser's own dialogs, of which the module uses none. */
  const dialogs = [];
  const onDialog = (dialog) => {
    dialogs.push(`${dialog.type()}: ${dialog.message()}`);
    dialog.dismiss().catch(() => {});
  };

  const testOf = (name, count = 3) => api(teacher, `/courses/${course.id}/tests`, { method: "POST", body: { name, questionIds: questions.slice(0, count) } });
  const sittingOf = (testId, opens = 24, closes = 25) =>
    api(teacher, `/tests/${testId}/sittings`, { method: "POST", body: { opensAt: hours(opens), closesAt: hours(closes), durationMinutes: 15 } });
  const columnOf = (body) => api(teacher, `/courses/${course.id}/assessments`, { method: "POST", body: { kind: "test", date: "2026-10-20", maxPoints: 48, ...body } });
  const putResult = (column, body) => api(teacher, `/assessments/${column.id}/results/ui-pupil`, { method: "PUT", body });
  const putNote = (column, text) => api(teacher, `/courses/${course.id}/notes/${column.id}/ui-pupil`, { method: "PUT", body: { text } });
  const sheet = () => api(teacher, `/courses/${course.id}/gradebook?semester=ws`);

  before(async () => {
    student = await sharedSession("student");
    teacher = await sharedSession("teacher");
    admin = await sharedSession("admin");
    for (const session of [student, teacher, admin]) await reauthenticate(session).catch(() => {});
    await setPreferences(teacher, {});
    page = teacher.page;
    page.on("dialog", onDialog);

    const created = await api(admin, "/years", { method: "POST", body: year });
    klass = await api(admin, `/years/${created.id}/classes`, { method: "POST", body: { name: "9XUI", students: [student.username, "ui-pupil"] } });
    // A second class and a second course: the only one would be opened at once (`exam-navigation`).
    const second = await api(admin, `/years/${created.id}/classes`, { method: "POST", body: { name: "9XUJ", students: [] } });
    const { db } = openDatabase(run.databasePath);
    try {
      for (const { id } of [klass, second]) enterTeacher(db, id, teacher.username.toLowerCase());
    } finally {
      db.close();
    }
    course = await api(teacher, `/classes/${klass.id}/courses`, { method: "POST", body: { subject: "UI", language: "en", weights } });
    await api(teacher, `/classes/${klass.id}/courses`, { method: "POST", body: { subject: "UJ", language: "en" } });
    const category = await api(teacher, "/pool/categories", { method: "POST", body: { parentId: null, nameDe: "Oberfläche", nameEn: "Interface" } });
    questions = [];
    for (const name of ["First", "Second", "Third"]) {
      const { question } = await api(teacher, "/pool/questions", {
        method: "POST",
        body: {
          categoryId: category.id,
          type: "multichoice",
          nameDe: name,
          nameEn: name,
          textDe: `<p>${name}: was ist richtig?</p>`,
          textEn: `<p>${name}: what is right?</p>`,
          answers: [
            { textDe: "<p>das</p>", textEn: "<p>this</p>", correct: true },
            { textDe: "<p>jenes</p>", textEn: "<p>that</p>", correct: false },
          ],
        },
      });
      questions.push(question.id);
    }
  });

  afterEach(() => {
    assert.deepEqual(dialogs.splice(0), [], "the browser's own dialog never opens");
  });

  after(async () => {
    page?.off("dialog", onDialog);
    await shutdown();
  });

  // ---------------------------------------------------------------- tiers

  test("a double click and a held Enter delete no sitting; a second click later does", async () => {
    const { id } = await testOf("Second click");
    const sitting = await sittingOf(id);
    const button = `${sittingRow(sitting.id)} .sl-exam-sitting-delete`;
    const label = () => page.$eval(button, (element) => element.textContent);
    const sittings = async () => (await api(teacher, `/tests/${id}`)).sittings.length;

    await openPage(page, `/exam/tests/${id}`, button);
    await click(page, button, { count: 2 });
    await pause(300);
    assert.equal(await label(), "Click again to delete this sitting", "a double click only arms it");
    assert.equal(await sittings(), 1);

    await page.keyboard.press("Escape");
    assert.equal(await label(), "Delete");
    // A held key: the browser repeats its keydown, and each one would click.
    await page.focus(button);
    for (let repeat = 0; repeat < 15; repeat += 1) {
      await page.keyboard.down("Enter");
      await pause(60);
    }
    await page.keyboard.up("Enter");
    await pause(300);
    assert.equal(await sittings(), 1, "a held Enter deletes nothing");

    await page.keyboard.press("Escape");
    await confirmByClick(page, button);
    await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, button);
    assert.equal(await sittings(), 0);
  });

  test("a column with a result and a note is deleted in a dialog that names both and starts on Cancel", async () => {
    const column = await columnOf({ name: "Written work" });
    await putResult(column, { points: 20 });
    await putNote(column, "Task 3 is missing.");
    const exists = async () => (await sheet()).columns.some((entry) => entry.id === column.id);
    const edit = `th[data-column="${column.id}"] .sl-exam-column-edit`;
    const remove = "dialog[open] .sl-exam-delete-column";

    await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, edit);
    await click(page, edit);
    const said = await openDangerDialog(page, remove, { count: 2 });
    assert.deepEqual(said, {
      title: "Delete the column “Written work”?",
      losses: ["1 result", "1 note"],
      note: "This cannot be undone.",
      confirm: "Delete 1 result",
      focused: "Cancel",
    });
    assert.equal(await exists(), true, "the double click that opened the dialog confirmed nothing");

    // Escape cancels, and the focus is back where it was.
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".sl-exam-danger"), { timeout: 5000 });
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains("sl-exam-delete-column")), true, "the focus is back on Delete");

    // A held Enter on Delete opens the dialog and does not run on into it.
    for (let repeat = 0; repeat < 15; repeat += 1) {
      await page.keyboard.down("Enter");
      await pause(60);
    }
    await page.keyboard.up("Enter");
    assert.equal(await exists(), true, "a held Enter deletes nothing");
    if (await page.$(".sl-exam-danger[open]")) {
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".sl-exam-danger"), { timeout: 5000 });
    }

    // What the dialog names has changed meanwhile: refused there, with the new numbers.
    await api(teacher, `/assessments/${column.id}/results/${student.username.toLowerCase()}`, { method: "PUT", body: { points: 30 } });
    await confirmInDialog(page, remove);
    await page.waitForFunction(() => document.querySelector(".sl-exam-danger .sl-exam-danger-refusal")?.textContent, { timeout: 10000 });
    assert.equal(await exists(), true);
    assert.deepEqual(await page.$$eval(".sl-exam-danger-losses li", (lines) => lines.map((line) => line.textContent)), ["2 results", "1 note"], "the dialog shows what it would delete now");
    await pause(confirmPauseMs);
    await click(page, ".sl-exam-danger-confirm");
    await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, `th[data-column="${column.id}"]`);
    assert.equal(await exists(), false);
  });

  test("a column without results asks by a second click, not in a dialog", async () => {
    const column = await columnOf({ name: "Nothing yet" });
    const edit = `th[data-column="${column.id}"] .sl-exam-column-edit`;
    await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, edit);
    await click(page, edit);
    await confirmByClick(page, "dialog[open] .sl-exam-delete-column", {
      between: async (label) => {
        assert.match(label, /^Click again/);
        assert.equal(await page.$(".sl-exam-danger"), null, "no dialog asks");
      },
    });
    await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, `th[data-column="${column.id}"]`);
  });

  // ----------------------------------------------------------------- undo

  test("a question removed from a test comes back in its place with its weight", async () => {
    const { id } = await testOf("Undo a question");
    const held = async () => (await api(teacher, `/tests/${id}`)).questions.map((question) => [question.questionId, question.weight]);
    const second = (await api(teacher, `/tests/${id}`)).questions[1];
    const entry = `.sl-exam-test-questions > li[data-question="${second.id}"]`;
    await openPage(page, `/exam/tests/${id}`, `${entry} .sl-exam-test-remove`);
    await page.$eval(`${entry} input[type=number]`, (input) => {
      input.value = "3";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.waitForFunction(() => document.querySelector(".sl-exam-save-status")?.dataset.state === "saved", { timeout: 10000 });
    const before = await held();
    assert.deepEqual(before[1], [questions[1], 3]);

    await click(page, `${entry} .sl-exam-test-remove`);
    await page.waitForSelector(".sl-exam-undo-notice", { timeout: 10000 });
    assert.equal(await page.$eval(".sl-exam-undo-text", (text) => text.textContent), "Question “Second” removed");
    assert.equal(await page.evaluate(() => document.querySelector(".sl-exam-undo-notice").contains(document.activeElement)), false, "the notice does not take the focus");
    assert.equal(await page.$eval(".sl-exam-undo-notices", (list) => list.getAttribute("aria-live")), "polite");
    assert.equal((await held()).length, 2, "one click removed it");

    // Under the pointer the notice outlasts its eight seconds.
    await page.hover(".sl-exam-undo-notice .sl-exam-undo-text");
    await pause(9500);
    await undoAndWait(page, ".sl-exam-undo-notice .sl-exam-undo");
    await page.waitForFunction(() => document.querySelectorAll(".sl-exam-test-questions > li").length === 3, { timeout: 10000 });
    assert.deepEqual(await held(), before);
    assert.equal(await page.$(".sl-exam-undo-notice"), null, "and the notice is gone");
  });

  test("the undo notice goes only once the page shows the restored state", async () => {
    const { id } = await testOf("Undo waits for the page");
    const entries = ".sl-exam-test-questions > li";
    await openPage(page, `/exam/tests/${id}`, `${entries}:nth-child(2) .sl-exam-test-remove`);
    await click(page, `${entries}:nth-child(2) .sl-exam-test-remove`);
    await page.waitForSelector(".sl-exam-undo-notice .sl-exam-undo", { timeout: 10000 });
    await page.waitForFunction((selector) => document.querySelectorAll(selector).length === 2, { timeout: 10000 }, entries);

    // The page's redraw after Undo reads the test anew: held, the page is not restored yet.
    const redraw = holdRequests(teacher, `/exam/api/tests/${id}`);
    try {
      await click(page, ".sl-exam-undo-notice .sl-exam-undo");
      for (const end = Date.now() + 10000; redraw.count() === 0; await pause(50)) {
        if (Date.now() > end) throw new Error("the page did not read the test anew after Undo");
      }
      // Asked from another session: the teacher's own page would hold this request, too.
      assert.equal((await api(admin, `/tests/${id}`)).questions.length, 3, "the undo itself is done");
      await pause(500);
      assert.deepEqual(
        await page.evaluate(() => [...document.querySelectorAll(".sl-exam-undo-notice")].map((notice) => notice.querySelector(".sl-exam-undo")?.disabled ?? null)),
        [true],
        "while the page waits, the notice stays, its Undo no longer acting"
      );
      assert.notEqual(await page.$$eval(entries, (items) => items.length), 3, "and the page does not show the restored test yet");
    } finally {
      redraw.release();
    }
    await page.waitForFunction(() => !document.querySelector(".sl-exam-undo-notice"), { timeout: 10000 });
    assert.equal(await page.$$eval(entries, (items) => items.length), 3, "once the notice is gone, the page shows the restored test");
  });

  test("undo is refused with the reason once the test has begun", async () => {
    const { id } = await testOf("Begun meanwhile");
    await openPage(page, `/exam/tests/${id}`, ".sl-exam-test-remove");
    await click(page, ".sl-exam-test-questions > li:nth-child(2) .sl-exam-test-remove");
    await page.waitForSelector(".sl-exam-undo-notice .sl-exam-undo", { timeout: 10000 });
    await page.hover(".sl-exam-undo-notice .sl-exam-undo-text");
    await sittingOf(id, -0.01, 1);
    const { attempt } = await api(student, `/tests/${id}/attempt`, { method: "POST" });
    try {
      await click(page, ".sl-exam-undo-notice .sl-exam-undo");
      await page.waitForFunction(() => document.querySelector(".sl-exam-undo-notice") && !document.querySelector(".sl-exam-undo-notice .sl-exam-undo"), { timeout: 10000 });
      const said = await page.$eval(".sl-exam-undo-text", (text) => text.textContent);
      assert.ok(said.length > 0 && !/removed$/.test(said), `the reason is told: ${said}`);
      assert.equal((await api(teacher, `/tests/${id}`)).questions.length, 2, "the test stays as it is");
    } finally {
      await api(student, `/attempts/${attempt}/submit`, { method: "POST" });
    }
  });

  test("a bench and a class's teacher come back, too", async () => {
    const path = `/classes/${klass.id}/seating`;
    await openPage(page, `/exam/classes/${klass.id}/seating`, ".sl-exam-seating-create");
    await click(page, ".sl-exam-seating-create");
    await page.waitForSelector(".sl-exam-seating-remove-bench", { timeout: 10000 });
    const benches = async () => (await api(teacher, path)).benches.map(({ x, y, seats }) => ({ x, y, seats })).sort((a, b) => a.y - b.y || a.x - b.x);
    const before = await benches();
    await page.hover(".sl-exam-bench");
    await page.$eval(".sl-exam-seating-remove-bench", (button) => button.click());
    await page.waitForSelector(".sl-exam-undo-notice .sl-exam-undo", { timeout: 10000 });
    assert.equal((await benches()).length, before.length - 1);
    await undoAndWait(page, ".sl-exam-undo-notice .sl-exam-undo");
    await page.waitForFunction((count) => document.querySelectorAll(".sl-exam-bench").length === count, { timeout: 10000 }, before.length);
    assert.deepEqual(await benches(), before);

    const remove = ".sl-exam-teacher-remove";
    // The teachers' list is folded for an admin until opened; it stays open over the redraws.
    await openPage(admin.page, `/exam/classes/${klass.id}`, ".sl-exam-class-teachers > summary");
    await click(admin.page, ".sl-exam-class-teachers > summary");
    await admin.page.waitForSelector(remove, { visible: true, timeout: 10000 });
    const teachers = async () => (await api(admin, `/classes/${klass.id}`)).teachers.map((entry) => entry.username);
    const entered = await teachers();
    await click(admin.page, remove);
    await admin.page.waitForSelector(".sl-exam-undo-notice .sl-exam-undo", { timeout: 10000 });
    assert.equal((await teachers()).length, entered.length - 1);
    await undoAndWait(admin.page, ".sl-exam-undo-notice .sl-exam-undo");
    await admin.page.waitForSelector(remove, { timeout: 10000 });
    await page.waitForFunction(() => true);
    assert.deepEqual(await teachers(), entered);
  });

  // --------------------------------------------------------------- saving

  test("a refused value stays, with its reason as text at the field and in the page's save status", async () => {
    const column = await columnOf({ name: "Refused", maxPoints: 48 });
    await putResult(column, { points: 12 });
    const cell = `[data-column="${column.id}"] input.sl-exam-cell, input.sl-exam-cell[data-column="${column.id}"]`;
    await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, `th[data-column="${column.id}"]`);
    // The cells of the collapsed column open with its head.
    if (!(await page.$(cell))) await click(page, `th[data-column="${column.id}"] button`);
    const status = () => page.$eval(".sl-exam-save-status", (element) => [element.dataset.state, element.querySelector(".sl-exam-save-text").textContent]);
    assert.deepEqual(await status(), ["saved", "Everything is saved"]);

    const field = await page.evaluateHandle(() => [...document.querySelectorAll("input.sl-exam-cell")].find((input) => input.value === "12"));
    assert.ok(field.asElement(), "the result's field is there");
    const rowHeight = () => field.evaluate((input) => Math.round(input.closest("tr").getBoundingClientRect().height));
    await field.focus(); // The active column shows its notes, which are higher.
    const height = await rowHeight();
    const enter = async (value) => {
      await field.focus();
      await field.evaluate((input) => input.select());
      await page.keyboard.type(value);
      await page.keyboard.press("Enter");
    };
    await enter("99");
    await page.waitForFunction(() => document.querySelector(".sl-exam-save-status").dataset.state === "refused", { timeout: 10000 });
    assert.deepEqual(await status(), ["refused", "1 field is not saved"]);
    // The way there: the status leads to the field, which shows its reason.
    await click(page, ".sl-exam-save-first");
    assert.equal(await field.evaluate((input) => document.activeElement === input), true, "the status leads to the refused field");
    const shown = await field.evaluate((input) => {
      const reason = document.getElementById(input.getAttribute("aria-describedby")?.split(" ").at(-1));
      return { value: input.value, invalid: input.getAttribute("aria-invalid"), reason: reason?.textContent ?? null, visible: reason?.checkVisibility() ?? false };
    });
    assert.equal(shown.value, "99", "the field keeps what was typed");
    assert.equal(shown.invalid, "true");
    assert.match(shown.reason, /48/);
    assert.equal(shown.visible, true, "as text, not only as a tooltip");
    assert.equal(await rowHeight(), height, "the rows keep their height");

    await enter("40");
    await page.waitForFunction(() => document.querySelector(".sl-exam-save-status").dataset.state === "saved", { timeout: 10000 });
    assert.equal(await field.evaluate((input) => input.getAttribute("aria-invalid")), null, "corrected, the reason is gone");
    await api(teacher, `/assessments/${column.id}`, { method: "DELETE" });
  });

  // ----------------------------------------------------------------- help

  test("an explanation is folded away at first, and stays open over a reload once opened", async () => {
    const path = `/exam/courses/${course.id}/gradebook?semester=ws`;
    const button = '.sl-exam-help[data-help="gradebook"]';
    const open = () => page.$eval(button, (element) => [element.getAttribute("aria-expanded"), !document.getElementById(element.getAttribute("aria-controls")).hidden]);
    await openPage(page, path, button);
    await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("sl-exam-help")).forEach((key) => localStorage.removeItem(key)));
    await openPage(page, path, button);
    assert.deepEqual(await open(), ["false", false], "folded at first");
    assert.ok(await page.$eval(button, (element) => element.getAttribute("aria-label")?.length > 0), "the control has a name");
    await click(page, button);
    assert.deepEqual(await open(), ["true", true]);
    await openPage(page, path, button);
    assert.deepEqual(await open(), ["true", true], "remembered after a reload");
    await click(page, button);
    await openPage(page, path, button);
    assert.deepEqual(await open(), ["false", false], "and folded again");
  });

  // ---------------------------------------------------------------- forms

  test("a form marks a missing field only after it was left, and gives its example below the field", async () => {
    await openPage(admin.page, "/exam/", '.sl-exam-bar .sl-exam-bar-crumb[data-position="class"]');
    await createInBar(admin.page, "class");
    const name = 'dialog[open] input[name="name"]';
    await admin.page.waitForSelector(name, { visible: true, timeout: 10000 });
    const seen = await admin.page.$eval(name, (input) => {
      const field = input.closest(".sl-exam-field");
      return {
        value: input.value,
        placeholder: input.getAttribute("placeholder"),
        hint: field.querySelector(".sl-exam-field-hint").textContent,
        label: field.querySelector("label").htmlFor === input.id,
        marked: input.getAttribute("aria-invalid"),
        message: field.querySelector(".sl-exam-field-message").hidden,
        height: input.getBoundingClientRect().height,
        button: input.closest("dialog").querySelector(".sl-exam-dialog-actions button").getBoundingClientRect().height,
      };
    });
    assert.equal(seen.value, "");
    assert.equal(seen.placeholder, null, "no example inside the empty field");
    assert.match(seen.hint, /5AHIF/);
    assert.equal(seen.label, true, "a label above it");
    assert.deepEqual([seen.marked, seen.message], [null, true], "a fresh form marks nothing as missing");
    assert.ok(seen.height >= seen.button, `the field (${seen.height}) is at least as high as the button (${seen.button})`);
    await admin.page.focus(name);
    await admin.page.keyboard.press("Tab");
    const left = await admin.page.$eval(name, (input) => [input.getAttribute("aria-invalid"), input.closest(".sl-exam-field").querySelector(".sl-exam-field-message").textContent.length > 0]);
    assert.deepEqual(left, ["true", true], "left empty, it is marked with the reason at the field");
    await admin.page.keyboard.press("Escape");
  });

  // ---------------------------------------------------------------- style

  /**
   * What on the page breaks the shared style: a field, table or dialog drawn
   * as the browser draws it, a field too bright or too faint for the theme, a
   * control below 24 × 24 px or one without a name.
   */
  const audit = (dark) =>
    page.evaluate((dark) => {
      const found = [];
      const about = (element) => `${element.localName}${[...element.classList].map((name) => `.${name}`).join("")}${element.name ? `[name=${element.name}]` : ""}`;
      const rgb = (colour) => {
        const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
        return [...context.getImageData(0, 0, 1, 1).data];
      };
      const luminance = (colour) => {
        const [r, g, b] = rgb(colour).slice(0, 3).map((part) => (part / 255 <= 0.03928 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const root = document.querySelector("#markdown-content");
      const shown = [...root.querySelectorAll(":is(.sl-embed, .sl-exam, .sl-exam-bar) *")].filter((element) => element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !element.closest(".sl-exam-handout, .sl-exam-question-text, [inert]"));
      for (const element of shown) {
        const style = getComputedStyle(element);
        if (element.matches("input:not([type=checkbox], [type=radio], [type=range], [type=file], [type=hidden]), select, textarea")) {
          if (/inset|outset/.test(style.borderStyle) || parseFloat(style.borderRadius) === 0) found.push(`default border: ${about(element)} (${style.border})`);
          const back = luminance(style.backgroundColor);
          const ink = luminance(style.color);
          if (dark && rgb(style.backgroundColor)[3] > 0 && back > 0.2) found.push(`bright in dark mode: ${about(element)} (${style.backgroundColor})`);
          const contrast = (Math.max(back, ink) + 0.05) / (Math.min(back, ink) + 0.05);
          if (!element.disabled && contrast < 4.5) found.push(`contrast ${contrast.toFixed(1)}: ${about(element)}`);
        }
        if (element.matches("table th, table td") && !element.closest(".sl-date-input-popup")) {
          if (parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderLeftWidth) > 0 && parseFloat(style.borderRightWidth) > 0) found.push(`grid in a table: ${about(element)}`);
          if (element.matches("thead th") && parseInt(style.fontWeight, 10) < 600) found.push(`head not bold: ${about(element)}`);
          if (element.matches("th") && ["rgb(208, 208, 208)", "rgb(80, 80, 80)"].includes(style.backgroundColor)) found.push(`head of a content table: ${about(element)}`);
        }
        if (element.matches("button, input, select, textarea, a[href], [role=button], summary")) {
          // A link within a text is exempt; so is a box whose label is the target.
          if (element.matches("a[href]") && style.display === "inline") continue;
          const target = (element.matches("[type=checkbox], [type=radio]") && element.closest("label")) || element;
          const box = target.getBoundingClientRect();
          const grown = getComputedStyle(element, "::after");
          const width = Math.max(box.width, grown.content !== "none" ? parseFloat(grown.width) || 0 : 0);
          const height = Math.max(box.height, grown.content !== "none" ? parseFloat(grown.height) || 0 : 0);
          if (Math.round(width) < 24 || Math.round(height) < 24) found.push(`${Math.round(width)} × ${Math.round(height)} px: ${about(element)}`);
          const name = element.getAttribute("aria-label") || element.getAttribute("aria-labelledby") || element.textContent.trim() || (element.labels?.length ?? 0) > 0 || element.title;
          if (!name) found.push(`no name: ${about(element)}`);
        }
      }
      return [...new Set(found)];
    }, dark);

  const setDark = (dark) =>
    page.evaluate((on) => {
      for (const element of document.querySelectorAll("body, #markdown-content")) element.classList.toggle("dark-mode", on);
    }, dark);

  test("every page draws its fields and tables itself, in both themes, with targets of 24 px and a name on each", async () => {
    const draft = await testOf("Style, draft");
    const planned = await testOf("Style, planned");
    const sitting = await sittingOf(planned.id);
    const paper = await api(teacher, `/courses/${course.id}/offline-tests`, { method: "POST", body: { name: "Style, offline", durationMinutes: 50, gradebookKind: "test" } });
    const started = await api(teacher, `/tests/${paper.id}/sittings`, { method: "POST", body: { opensAt: hours(1) } });
    const project = await columnOf({ kind: "project", name: "Style, project", maxPoints: undefined });
    const column = await columnOf({ name: "Style, column" });
    await putResult(column, { points: 33 });
    await putNote(column, "Well done.");
    const seating = `/classes/${klass.id}/seating`;
    if (!(await api(teacher, seating))) await api(teacher, seating, { method: "POST" });
    const pages = {
      overview: ["/exam/", ".sl-exam-bar"],
      class: [`/exam/classes/${klass.id}`, ".sl-exam-roster"],
      seating: [`/exam/classes/${klass.id}/seating`, ".sl-exam-seating"],
      course: [`/exam/courses/${course.id}`, ".sl-exam-config"],
      gradebook: [`/exam/courses/${course.id}/gradebook?semester=ws`, "sl-exam-gradebook table"],
      student: [`/exam/courses/${course.id}/students/ui-pupil`, "sl-exam-gradebook-student .sl-exam-save-status"],
      scale: [`/exam/scale?course=${course.id}`, ".sl-exam-scale"],
      tests: [`/exam/tests?course=${course.id}`, ".sl-exam-table"],
      draft: [`/exam/tests/${draft.id}`, ".sl-exam-test-questions"],
      planned: [`/exam/tests/${planned.id}`, ".sl-exam-test-sittings"],
      offline: [`/exam/tests/${paper.id}`, ".sl-exam-save-status"],
      project: [`/exam/projects/${project.id}`, ".sl-exam-save-status"],
      live: [`/exam/sittings/${sitting.id}/live`, "sl-exam-live table"],
      seats: [`/exam/sittings/${sitting.id}/live`, ".sl-exam-live-modes [data-mode=plan]", ".sl-exam-live-modes [data-mode=plan]"],
      // The live view opens as it was last left, here as the plan: back to the list first.
      attendance: [`/exam/sittings/${started.id}/live`, ".sl-exam-live-modes [data-mode=list]", ".sl-exam-live-modes [data-mode=list]"],
      attendanceSeats: [`/exam/sittings/${started.id}/live`, ".sl-exam-live-modes [data-mode=plan]", ".sl-exam-live-modes [data-mode=plan]"],
      pool: [`/exam/pool?course=${course.id}`, ".sl-exam-pool-questions"],
      question: [`/exam/pool/questions/${questions[0]}`, ".sl-exam-editor-row"],
      import: ["/exam/pool/import", ".sl-exam-import"],
    };
    const found = {};
    for (const [name, [path, ready, press]] of Object.entries(pages)) {
      await openPage(page, path, ready);
      if (press) await click(page, press);
      for (const dark of [false, true]) {
        await setDark(dark);
        const broken = await audit(dark);
        if (broken.length > 0) found[`${name}, ${dark ? "dark" : "light"}`] = broken;
      }
    }
    assert.deepEqual(found, {});
  });

  test("a dialog has its title, its content and its actions at the lower right, in both themes", async () => {
    await openPage(page, `/exam/courses/${course.id}/gradebook?semester=ws`, ".sl-exam-add");
    await click(page, ".sl-exam-add");
    await page.waitForSelector("dialog[open] form", { timeout: 10000 });
    for (const dark of [false, true]) {
      await setDark(dark);
      const seen = await page.$eval("dialog[open]", (dialog) => {
        const style = getComputedStyle(dialog);
        const box = dialog.getBoundingClientRect();
        const actions = dialog.querySelector(".sl-exam-dialog-actions");
        const last = actions.lastElementChild.getBoundingClientRect();
        const title = dialog.querySelector(".sl-exam-dialog-title");
        return {
          first: dialog.contains(title) && title.getBoundingClientRect().top - box.top < 40,
          right: box.right - last.right < 40,
          bottom: box.bottom - last.bottom < 40,
          ownBorder: style.borderTopWidth === "1px" && parseFloat(style.borderRadius) > 0,
          background: style.backgroundColor,
        };
      });
      assert.deepEqual({ ...seen, background: null }, { first: true, right: true, bottom: true, ownBorder: true, background: null });
      assert.equal(seen.background === "rgb(255, 255, 255)", !dark, `${dark ? "dark" : "light"}: ${seen.background}`);
      assert.deepEqual(await audit(dark), [], `the dialog's fields, ${dark ? "dark" : "light"}`);
    }
    await page.keyboard.press("Escape");
  });

  test("a button that leads to another page looks like one that acts", async () => {
    const { id } = await testOf("Link and button");
    await openPage(page, `/exam/tests/${id}`, "a.sl-exam-action");
    for (const dark of [false, true]) {
      await setDark(dark);
      const [link, button] = await page.evaluate(() => {
        const plain = (element) => element.checkVisibility() && !element.closest(".sl-exam-bar") && element.className.split(/\s+/).every((name) => !/primary|danger|icon|bar-page/.test(name)) && !element.querySelector("svg");
        return ["a.sl-exam-action", "button.sl-exam-action"].map((selector) => {
          const found = [...document.querySelectorAll(`#markdown-content ${selector}`)].find(plain);
          const style = getComputedStyle(found);
          return [style.color, style.backgroundColor, style.borderTopColor, style.borderRadius, style.textDecorationLine, style.fontSize, style.height];
        });
      });
      assert.deepEqual(link, button, dark ? "dark" : "light");
    }
  });
});
