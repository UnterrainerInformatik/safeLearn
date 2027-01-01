/**
 * A test's page and the live view of its sittings as the exam module's
 * browser checks drive them (`online-test`, `offline-test`,
 * `exam-record-maintenance`): the test's menu and renaming, a sitting's row,
 * a participant's row with its menu, details and note, the extensions, the
 * order of the rows, and writing an attempt question by question. Not a check itself: its name does not end in
 * `.test.js`, so the runner loads it only through an import. Every check that
 * drives these parts goes through here, so a change of their markup is
 * followed in one place.
 */

import { applicationUrl, click, confirmPauseMs } from "./harness.js";

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------- test page

/** The classes of the test page's menu items, by the item's name. */
const testItems = { rename: "sl-exam-test-rename", copy: "sl-exam-test-copy", discard: "sl-exam-test-discard", delete: "sl-exam-test-delete" };

/** The "⋯" of a test's page. */
const testMenuButton = ".sl-exam-test-menu";

/** Opens the menu behind `button` unless it is open; answers false when there is no such button. */
async function openMenu(page, button) {
  const handle = await page.waitForSelector(button, { timeout: 20000 }).catch(() => null);
  if (!handle) return false;
  if ((await page.$eval(button, (element) => element.getAttribute("aria-expanded"))) !== "true") await click(page, button);
  await page.waitForSelector(`${button}[aria-expanded="true"]`, { timeout: 5000 });
  return true;
}

/** Closes an open menu by Escape from inside it, as a keyboard would. */
async function closeMenu(page, button) {
  if (!(await page.$(`${button}[aria-expanded="true"]`))) return;
  await page.focus(`${button}`);
  await page.keyboard.press("Escape");
  await page.waitForSelector(`${button}[aria-expanded="false"]`, { timeout: 5000 });
}

/**
 * The selector of one of the actions a test's page holds in its menu:
 * `rename`, `copy`, `discard` or `delete`. With `open` the menu is opened
 * first, so the item can be clicked or a dialog helper can click it. An
 * unwritten test's Delete asks inside the menu: the same selector then names
 * the button that confirms it, so clicking it twice deletes.
 */
export async function testMenuItem(page, item, { open = true } = {}) {
  const selector = `.sl-exam-menu .${testItems[item]}`;
  if (open) {
    await openMenu(page, testMenuButton);
    await page.waitForSelector(selector, { timeout: 20000 });
  }
  return selector;
}

/** Chooses `item` from the test page's menu. Answers the item's selector. */
export async function testMenu(page, item) {
  const selector = await testMenuItem(page, item);
  await click(page, selector);
  return selector;
}

/** Whether the test page's menu offers `item`; the menu is closed again. */
export async function testMenuOffers(page, item) {
  if (!(await page.$(testMenuButton))) return false;
  await openMenu(page, testMenuButton);
  const offered = Boolean(await page.$(`.sl-exam-menu .${testItems[item]}`));
  await closeMenu(page, testMenuButton);
  return offered;
}

/** Renames the test through its menu and waits for the page's title to follow. */
export async function renameTest(page, name) {
  await testMenu(page, "rename");
  const field = ".sl-exam-test-rename-form input[name=name]";
  await page.waitForSelector(field, { timeout: 20000 });
  await page.$eval(field, (input) => (input.value = ""));
  await page.type(field, name);
  await click(page, ".sl-exam-test-rename-save");
  await page.waitForFunction((name) => document.querySelector("#markdown-content h1")?.textContent.startsWith(name), { timeout: 10000 }, name);
}

/** The selector of a sitting's row on its test's page, which carries its `data-state`; any sitting's without one. */
export function sittingRow(sitting = null) {
  return sitting === null ? ".sl-exam-test-sittings tr[data-sitting]" : `.sl-exam-test-sittings tr[data-sitting="${sitting.id ?? sitting}"]`;
}

/** The selector of the message line of a sitting, in the row below it, where what is done to it is answered. */
export function sittingMessage(sitting) {
  return `.sl-exam-test-sittings tr[data-message-for="${sitting.id ?? sitting}"] .sl-exam-sitting-message`;
}

/** Opens the form for a make-up sitting on a test's page: from the make-up row, or the button below the table without one. */
export async function planMakeup(page) {
  const row = ".sl-exam-sitting-makeup-row .sl-exam-sitting-plan-makeup";
  if (await page.$(row)) await click(page, row);
  else await click(page, ".sl-exam-sitting-form .sl-exam-sitting-makeup");
  await page.waitForSelector(".sl-exam-sitting-form form", { timeout: 10000 });
}

/** The period field `name` (`period`, `fromPeriod`, `toPeriod`) of the open sitting form. */
const periodField = (name) => `.sl-exam-sitting-form sl-period-input[name=${name}]`;

/** Picks period `n` in the field `name` of the open sitting form, from its list. */
export async function choosePeriod(page, name, n) {
  await click(page, `${periodField(name)} .sl-exam-period-toggle`);
  await click(page, `${periodField(name)} .sl-exam-period-row[data-period="${n}"]`);
}

/** What the period field `name` shows: "2 · 08:55–09:45". */
export async function periodOf(page, name) {
  return page.$eval(`${periodField(name)} .sl-exam-period-value`, (value) => value.textContent);
}

/** The rows the list of the period field `name` offers, opened for it and closed again. */
export async function periodRows(page, name) {
  await click(page, `${periodField(name)} .sl-exam-period-toggle`);
  const rows = await page.$$eval(`${periodField(name)} .sl-exam-period-row`, (rows) =>
    rows.map((row) => ({
      n: Number(row.dataset.period),
      times: row.querySelector(".sl-exam-period-times").textContent,
      lesson: row.querySelector(".sl-exam-lesson-title")?.textContent ?? null,
      mark: row.querySelector("[data-mark]")?.dataset.mark ?? null,
      others: [...row.querySelectorAll(".sl-exam-period-other")].map((other) => other.textContent),
      chosen: row.getAttribute("aria-selected") === "true",
    }))
  );
  await page.keyboard.press("Escape");
  return rows;
}

// -------------------------------------------------------------- live view

/** The selector of a participant's row in the live view or the attendance table. */
export const liveRow = (student) => `sl-exam-live tbody tr[data-username="${student}"]`;

/** The "⋯" of a participant's row. */
const liveMenuButton = (student) => `${liveRow(student)} .sl-exam-live-menu`;

/** The classes of a participant's menu items in the live view, by the item's name. */
const liveItems = { details: "sl-exam-live-details-item", reopen: "sl-exam-live-reopen", release: "sl-exam-live-release", note: "sl-exam-live-note-item", delete: "sl-exam-live-delete" };

/**
 * The selector of one of the items of a participant's menu in the live view:
 * `details`, `reopen` (Open a question again), `release` (Unbind browser), `note` or `delete` (Delete attempt,
 * an admin's). With `open` the row's menu is opened first.
 */
export async function liveMenuItem(page, student, item, { open = true } = {}) {
  const selector = `${liveRow(student)} .sl-exam-menu .${liveItems[item]}`;
  if (open) {
    await openMenu(page, liveMenuButton(student));
    await page.waitForSelector(selector, { timeout: 20000 });
  }
  return selector;
}

/** The selector of a button in a participant's row, for holding the mouse on one: its menu's. */
export const liveRowButton = (student) => liveMenuButton(student);

/** Chooses `item` from a participant's menu in the live view. Answers the item's selector. */
export async function liveMenu(page, student, item) {
  const selector = await liveMenuItem(page, student, item);
  await click(page, selector);
  return selector;
}

/** Whether a participant's menu offers `item`; the menu is closed again. */
export async function liveMenuOffers(page, student, item) {
  if (!(await page.$(liveMenuButton(student)))) return false;
  await openMenu(page, liveMenuButton(student));
  const offered = Boolean(await page.$(`${liveRow(student)} .sl-exam-menu .${liveItems[item]}`));
  await closeMenu(page, liveMenuButton(student));
  return offered;
}

/** The selector of a participant's details row. */
const detailsRow = (student) => `sl-exam-live tbody tr.sl-exam-live-details[data-details-for="${student}"]`;

/**
 * Opens a participant's details and answers the selector of the row that
 * holds every figure: the focus log, the suspicious signs, the tick rate and
 * the bound and refused browsers with their full strings.
 */
export async function liveDetails(page, student) {
  await page.waitForSelector(liveRow(student), { timeout: 20000 });
  if (!(await page.$(detailsRow(student)))) await liveMenu(page, student, "details");
  await page.waitForSelector(detailsRow(student), { timeout: 10000 });
  return detailsRow(student);
}

/** Closes a participant's details again. */
export async function closeLiveDetails(page, student) {
  if (!(await page.$(detailsRow(student)))) return;
  await liveMenu(page, student, "details");
  await page.waitForFunction((selector) => !document.querySelector(selector), { timeout: 10000 }, detailsRow(student));
}

/** Whether a participant's details are shown. */
export async function liveDetailsShown(page, student) {
  return Boolean(await page.$(detailsRow(student)));
}

/** A participant's focus log as the details show it: "left 2×, 4 min 12 s". */
export async function liveFocusLog(page, student) {
  const details = await liveDetails(page, student);
  const text = await page.$eval(`${details} .sl-exam-live-left-page`, (element) => element.textContent);
  await closeLiveDetails(page, student);
  return text;
}

/** The note mark of a participant's row in the live view of an online sitting. */
export const liveNoteMark = (student) => `${liveRow(student)} .sl-exam-live-note-mark`;

/**
 * The selector of a participant's note field, with the field shown: in the
 * live view in the popover the row's note mark opens, in the attendance
 * table in the row.
 */
export async function openLiveNote(page, student) {
  await page.waitForSelector(liveRow(student), { timeout: 20000 });
  if (!(await page.$(liveNoteMark(student)))) {
    const field = `${liveRow(student)} textarea.sl-exam-live-note`;
    await page.waitForSelector(field, { timeout: 20000 });
    return field;
  }
  const field = `${liveRow(student)} .sl-exam-live-note-popover textarea.sl-exam-live-note`;
  if (!(await page.$(field))) await click(page, liveNoteMark(student));
  await page.waitForSelector(field, { timeout: 10000 });
  return field;
}

/**
 * Writes `text` as a participant's note - a line break as Enter -, leaves the
 * field and waits until it is saved. Answers the field's selector.
 */
export async function liveNote(page, student, text, { replace = true } = {}) {
  const field = await openLiveNote(page, student);
  const handle = await page.$(field);
  if (replace) await handle.evaluate((element) => element.select());
  else await handle.evaluate((element) => element.setSelectionRange(element.value.length, element.value.length));
  await handle.focus();
  const lines = text.split("\n");
  for (const [index, line] of lines.entries()) {
    if (index > 0) await page.keyboard.press("Enter");
    if (line) await page.keyboard.type(line);
    else if (index === 0 && replace) await page.keyboard.press("Backspace");
  }
  // Leaving the field closes its popover; the field itself is kept and saves.
  await handle.evaluate((element) => element.blur());
  await page.waitForFunction((element) => element.classList.contains("is-saved"), { timeout: 10000 }, handle);
  return field;
}

/**
 * The note a participant's row shows: in the live view the note on its
 * filled mark - "" for an empty one -, in the attendance table the field's value.
 */
export async function liveNoteShown(page, student) {
  if (await page.$(liveNoteMark(student))) {
    return page.$eval(liveNoteMark(student), (mark) => (mark.getAttribute("aria-pressed") === "true" ? mark.title : ""));
  }
  return page.$eval(await openLiveNote(page, student), (element) => element.value);
}

/** The selector of an extension's "+5 min" button: `start`, `writing` or `offline`. */
export function extensionButton(kind) {
  return { start: ".sl-exam-live-extend-start", writing: ".sl-exam-live-extend-writing", offline: ".sl-exam-live-extend" }[kind];
}

/**
 * Extends the sitting in the live view: `kind` is `start`, `writing` or
 * `offline`. Five minutes is the button itself, another amount goes through
 * "Other…" and its minutes field.
 */
export async function extend(page, kind, minutes = 5) {
  const button = extensionButton(kind);
  if (minutes === 5) {
    await click(page, button);
    return;
  }
  if (!(await page.$(".sl-exam-live-extend-other[aria-expanded='true']"))) await click(page, ".sl-exam-live-extend-other");
  await page.$eval(".sl-exam-live-extend-minutes", (input, minutes) => (input.value = String(minutes)), minutes);
  await click(page, `${button}-by`);
}

/** The usernames of the live view's rows as they are ordered, those filtered away included. */
export function liveOrder(page) {
  return page.$$eval("sl-exam-live tbody tr[data-username]", (rows) => rows.map((row) => row.dataset.username));
}

/** The filter chips of the live view: their names and labels, and the chosen one. */
export function liveFilters(page) {
  return page.$$eval("sl-exam-live .sl-exam-live-filter", (chips) => chips.map((chip) => ({ filter: chip.dataset.filter, label: chip.textContent, pressed: chip.getAttribute("aria-pressed") === "true" })));
}

/** Chooses a filter chip of the live view: `all`, `flagged`, `writing`, `not started` or `submitted`. */
export async function chooseLiveFilter(page, filter) {
  await click(page, `sl-exam-live .sl-exam-live-filter[data-filter="${filter}"]`);
  await page.waitForSelector(`sl-exam-live .sl-exam-live-filter[data-filter="${filter}"][aria-pressed="true"]`, { timeout: 5000 });
}

// --------------------------------------------------- writing an attempt

/**
 * A request from inside the page, carrying the session's cookies. `body`, if
 * given, is sent as JSON; `headers` are sent beside the ones of every request
 * (`Exam-Line`, the line a curriculum's page shows).
 */
export async function fetchAs(session, reference, { method = "GET", body, headers: more = {} } = {}) {
  return session.page.evaluate(async (address, method, body, more) => {
    const headers = { Accept: "application/json", ...more };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(address, {
      method,
      credentials: "include",
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // Not JSON - a page.
    }
    return { status: response.status, servedFrom: new URL(response.url).pathname, redirected: response.redirected, json };
  }, `${applicationUrl}${reference}`, method, body, more);
}

/**
 * Writes the session's attempt `attempt` to its end through the API, one
 * question at a time as the page does (`online-test`): `pick(question)`
 * answers the tokens to send for the question it stands at, by default those
 * already saved. Answers the last response: the result.
 */
export async function writeThrough(session, attempt, pick = (question) => question.chosen) {
  let answer = await fetchAs(session, `/exam/api/attempts/${attempt}`);
  while (answer.status === 200 && !answer.json.submitted) {
    const { question } = answer.json;
    answer = await fetchAs(session, `/exam/api/attempts/${attempt}/next`, { method: "POST", body: { n: question.n, tokens: pick(question), later: false } });
  }
  return answer;
}

/** The writing page's button that goes on: "Next", or "Submit" at the last open question. */
export const nextButton = ".sl-exam-attempt-next";

/** What the writing page shows: the question's number, its answers' texts, those chosen, and the standing around it. */
export const shownQuestion = (page) =>
  page.evaluate(() => {
    const field = document.querySelector(".sl-exam-attempt-question");
    const labels = [...field.querySelectorAll(".sl-exam-attempt-answers label")];
    const later = document.querySelector(".sl-exam-attempt-defer");
    return {
      n: Number(field.dataset.n),
      answers: labels.map((label) => label.textContent.trim()),
      chosen: labels.filter((label) => label.querySelector("input").checked).map((label) => label.textContent.trim()),
      where: document.querySelector(".sl-exam-attempt-where strong").textContent,
      forLater: document.querySelector(".sl-exam-attempt-later").textContent,
      marks: [...document.querySelectorAll(".sl-exam-attempt-progress > li")].map((mark) => mark.dataset.state),
      cameAgain: field.dataset.cameAgain ?? null,
      later: later.hidden ? null : later.textContent,
      next: document.querySelector(".sl-exam-attempt-next").textContent,
    };
  });

/** Chooses those of `texts` that are answers of the question shown, waits until they are saved, and answers them. */
export async function answerShown(page, texts) {
  const { answers, chosen } = await shownQuestion(page);
  const wanted = answers.filter((text) => texts.includes(text) && !chosen.includes(text));
  for (const text of wanted) {
    await page.evaluate((wantedText) => [...document.querySelectorAll(".sl-exam-attempt-answers label")].find((label) => label.textContent.trim() === wantedText).querySelector("input").click(), text);
    await page.waitForFunction(() => ["saved", "preview"].includes(document.querySelector(".sl-exam-attempt-state").dataset.state), { timeout: 10000 });
  }
  return wanted;
}

/** Presses `button` of the writing page once and waits for what follows: another question, or the end of the attempt or the try. */
export async function stepOn(page, button = nextButton) {
  await pause(confirmPauseMs);
  const field = await page.$(".sl-exam-attempt-question");
  await click(page, button);
  await page.waitForFunction((before) => !before.isConnected, { timeout: 10000 }, field);
}

/** Goes on from the question shown without an answer: the first press only asks. */
export async function stepUnanswered(page) {
  await pause(confirmPauseMs);
  await click(page, nextButton);
  await page.waitForSelector(`${nextButton}[data-armed="1"]`, { timeout: 5000 });
  await stepOn(page);
}

/** Writes the page's attempt from the question shown to its end, choosing `texts` wherever they are answers. */
export async function writeOn(page, texts) {
  while (await page.$(".sl-exam-attempt-question")) {
    await answerShown(page, texts);
    if ((await shownQuestion(page)).chosen.length > 0) await stepOn(page);
    else await stepUnanswered(page);
  }
}
