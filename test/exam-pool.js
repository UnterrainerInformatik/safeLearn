/**
 * The question pool's list and preview as the exam module's browser checks
 * read and drive them (`question-pool`): a row's name, marks and second line,
 * the switch between all and only the chosen questions, and opening and
 * closing a question's preview. Not a check itself: its name does not end in
 * `.test.js`, so the runner loads it only through an import. Every check that
 * reads a row's marks or uses the switch goes through here, so a change of
 * their markup is followed in one place.
 */

import { click } from "./harness.js";

/** The list's rows. */
const rows = ".sl-exam-pool-questions tbody tr[data-question]";

/**
 * Every listed question, in the list's order: its id, its name, its type mark
 * and its other marks - each `{ text, title }`, or null where the row has
 * none - and its second line with the category path (null where the row
 * shows none) and the excerpt.
 */
export function poolRows(page) {
  return page.$$eval(rows, (trs) =>
    trs.map((tr) => {
      const mark = (name) => {
        const element = tr.querySelector(`.sl-exam-pool-line1 [data-mark="${name}"]`);
        return element ? { text: element.textContent, title: element.getAttribute("title") } : null;
      };
      const line2 = tr.querySelector(".sl-exam-pool-line2");
      return {
        id: Number(tr.dataset.question),
        name: tr.querySelector(".sl-exam-pool-name").textContent,
        type: mark("type"),
        marks: { unreviewed: mark("unreviewed"), retired: mark("retired"), classHad: mark("class-had"), paperOnly: mark("paper-only") },
        path: line2?.querySelector(".sl-exam-pool-path")?.textContent ?? null,
        excerpt: line2?.querySelector(".sl-exam-pool-excerpt")?.textContent ?? null,
        line2: line2?.textContent ?? null,
      };
    })
  );
}

/** One listed question's row as `poolRows` reads it, or null when it is not listed. */
export async function poolRow(page, id) {
  return (await poolRows(page)).find((row) => row.id === id) ?? null;
}

/** The switch's buttons, by view. */
const viewButton = (view) => `.sl-exam-pool-view button[data-view="${view}"]`;

/**
 * The view of the list while questions are chosen: `"all"` or `"chosen"`.
 * With `view` it switches to it first. Answers the view the switch stands on,
 * or null while there is no switch (no course chosen).
 */
export async function poolView(page, view = null) {
  if (view !== null) {
    await click(page, viewButton(view));
    await page.waitForSelector(`${viewButton(view)}[aria-pressed="true"]`, { timeout: 5000 });
  }
  return page.evaluate(() => document.querySelector('.sl-exam-pool-view button[aria-pressed="true"]')?.dataset.view ?? null);
}

/** The switch's label for the chosen ones, with its count, or null without a switch. */
export function poolViewLabel(page) {
  return page.evaluate((selector) => document.querySelector(selector)?.textContent ?? null, viewButton("chosen"));
}

/** The preview's panel. */
export const poolPreview = ".sl-exam-pool-preview";

/**
 * Opens the preview of the listed question named `name` by its row's own
 * button, and waits until the preview shows it. Answers the selector of its row.
 */
export async function openPreview(page, name) {
  const id = await page.$$eval(rows, (trs, wanted) => trs.find((tr) => tr.querySelector(".sl-exam-pool-name").textContent === wanted)?.dataset.question ?? null, name);
  if (id === null) throw new Error(`no listed question is named ${name}`);
  const row = `.sl-exam-pool-questions tr[data-question="${id}"]`;
  await click(page, `${row} .sl-exam-pool-open-button`);
  await page.waitForFunction(
    (selector, wanted) => {
      const preview = document.querySelector(selector);
      return preview && !preview.hidden && preview.querySelector(".sl-exam-pool-question h2")?.textContent === wanted;
    },
    { timeout: 10000 },
    poolPreview,
    name
  );
  return row;
}

/** Closes the preview by its close button, or by Escape with `{ key: true }`, and waits until it is gone. */
export async function closePreview(page, { key = false } = {}) {
  if (key) {
    await page.focus(".sl-exam-pool-preview-close");
    await page.keyboard.press("Escape");
  } else {
    await click(page, ".sl-exam-pool-preview-close");
  }
  await page.waitForFunction((selector) => document.querySelector(selector)?.dataset.open !== "true", { timeout: 5000 }, poolPreview);
}
