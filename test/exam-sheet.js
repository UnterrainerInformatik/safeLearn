/**
 * The gradebook sheet as the exam module's browser checks drive it
 * (`gradebook-sheet`): a student's grade cell and its popover (override,
 * private note, feedback), a cell's note popover, and the release notice
 * above the sheet. Not a check itself: its name does not end in `.test.js`,
 * so the runner loads it only through an import. Every check that drives
 * these parts of the sheet goes through here, so a change of their markup is
 * followed in one place.
 */

import { click } from "./harness.js";

/** The selector of a student's row in the sheet. */
export const studentRow = (student) => `.sl-exam-sheet tbody tr[data-student="${student}"]`;

/** The selector of a student's grade cell button. */
export const gradeButton = (student) => `${studentRow(student)} button.sl-exam-grade-button`;

/** The selector of a student's open grade popover: the override, the private note and the feedback. */
export const gradePanel = (student) => `.sl-exam-grade-popover[data-grade-of="${student}"]`;

/** The selector of a student's field in a column of the sheet. */
export const resultField = (column, student) => `input.sl-exam-cell[data-assessment="${column.id ?? column}"][data-student="${student}"]`;

/** The selector of a student's cell in a column: a result field's cell, or an online test's. */
export const resultCell = (column, student) =>
  `td[data-column="${column.id ?? column}"]:is([data-student="${student}"], :has(${resultField(column, student)}))`;

/** The selector of a cell's note field: in the popover beside the cell, while it is open. */
export const noteField = (column, student) => `${resultCell(column, student)} .sl-exam-note-popover textarea.sl-exam-note`;

/** The selector of a cell's note mark. */
export const noteMark = (column, student) => `${resultCell(column, student)} > .sl-exam-note-mark`;

/** What a cell's note mark shows: "filled" for a note, "outlined" while it offers one, "none" at rest or without a mark. */
export function noteMarkState(page, column, student) {
  return page.evaluate((selector) => {
    const mark = document.querySelector(selector);
    if (!mark || getComputedStyle(mark).display === "none") return "none";
    return mark.hasAttribute("data-empty") ? "outlined" : "filled";
  }, noteMark(column, student));
}

/** The key hint on the line above the sheet: its text, empty without one, or null where the sheet has no hint. */
export function keyHintText(page) {
  return page.evaluate(() => document.querySelector(".sl-exam-gradebook-actions .sl-exam-key-hint")?.textContent ?? null);
}

/** The selector of an unreleased column's line in the release notice's list. */
export const noticeLine = (column) => `.sl-exam-release-notice[data-column="${column.id ?? column}"]`;

/** Marks a student's row by a click into one of its result cells, the last. */
export async function markRow(page, student) {
  // The last cell with a column: an empty group, such as the exams', ends the row with a cell without one.
  await click(page, `${studentRow(student)} > td:nth-last-child(1 of [data-column])`);
}

/**
 * What a student's grade cell shows: the effective grade, the proposal as
 * its hover names it, whether the override decides, which texts exist, and
 * the hover and accessible name.
 */
export function readGradeCell(page, student) {
  return page.evaluate((selector) => {
    const button = document.querySelector(selector);
    const lines = button.title.split("\n");
    return {
      grade: button.querySelector(".sl-exam-grade-value").textContent.trim(),
      percent: button.querySelector(".sl-exam-grade-percent").textContent.trim(),
      proposal: lines[0].replace(/^[^:]*:\s*/, ""),
      proposalTitle: button.title,
      overridden: !button.querySelector(".sl-exam-overridden").hidden,
      privateNote: button.querySelector(".sl-exam-notes-private").classList.contains("is-filled"),
      feedback: button.querySelector(".sl-exam-notes-feedback").classList.contains("is-filled"),
      title: button.title,
      label: button.getAttribute("aria-label"),
    };
  }, gradeButton(student));
}

/**
 * Opens a student's grade popover - the override, the private note and the
 * feedback - by a click on the grade cell, or by a tap with `{ tap: true }`.
 * Answers the popover's selector. Already open, it stays open.
 */
export async function openGradeCell(page, student, { tap = false } = {}) {
  if (await page.$(gradePanel(student))) return gradePanel(student);
  await page.waitForSelector(gradeButton(student), { timeout: 20000 });
  if (tap) await page.tap(gradeButton(student));
  else await click(page, gradeButton(student));
  await page.waitForSelector(gradePanel(student), { timeout: 10000 });
  return gradePanel(student);
}

/** Closes a student's grade popover by Escape, if it is open. */
export async function closeGradeCell(page, student) {
  if (!(await page.$(gradePanel(student)))) return;
  await page.keyboard.press("Escape");
  await page.waitForFunction((s) => !document.querySelector(s), { timeout: 10000 }, gradePanel(student));
}

/** Sets a student's override in the grade popover - a grade, or "" for none - waits for the save, and closes it. */
export async function setOverride(page, student, grade) {
  const panel = await openGradeCell(page, student);
  const select = `${panel} select.sl-exam-override`;
  await page.select(select, String(grade));
  await page.waitForFunction((s) => !document.querySelector(s)?.classList.contains("is-saving"), { timeout: 10000 }, select);
  await closeGradeCell(page, student);
}

/**
 * Puts the focus into a cell's note field: by the arrow from the cell's
 * result field, or for an online test's cell by a click on the cell. Answers
 * the note field's selector.
 */
export async function openCellNote(page, column, student) {
  const field = resultField(column, student);
  if (await page.$(field)) {
    await page.focus(field);
    await page.keyboard.press("End");
    await page.keyboard.press("ArrowRight");
  } else {
    await click(page, resultCell(column, student));
  }
  await page.waitForFunction((s) => document.activeElement === document.querySelector(s), { timeout: 10000 }, noteField(column, student));
  return noteField(column, student);
}

/** Opens the release notice's list, if it is closed. */
export async function openReleaseList(page) {
  const toggle = ".sl-exam-release-summary-toggle";
  await page.waitForSelector(toggle, { timeout: 20000 });
  if ((await page.$eval(toggle, (button) => button.getAttribute("aria-expanded"))) !== "true") await click(page, toggle);
  await page.waitForSelector(".sl-exam-release-list:not([hidden])", { timeout: 5000 });
}

/** Releases an unreleased column from its line in the notice's list above the sheet. */
export async function releaseFromNotice(page, column) {
  await openReleaseList(page);
  await click(page, `${noticeLine(column)} .sl-exam-release-all`);
}

/** The release notice's one line of counts, or null without one. */
export function releaseSummaryText(page) {
  return page.evaluate(() => document.querySelector(".sl-exam-release-summary-text")?.textContent ?? null);
}
