/**
 * The module bar as the exam module's browser checks drive it
 * (`exam-navigation`): read what it shows, choose in a position's list, and
 * create through a list's "New …" entry. Not a check itself: its name does not
 * end in `.test.js`, so the runner loads it only through an import. Every
 * check that chooses in the bar goes through here, so a change of the bar's
 * markup is followed in one place.
 */

import { click } from "./harness.js";

/**
 * The bar's positions as the page shows them: per position (`year`, `class`,
 * `course`, `semester`) the crumb's text, the chosen entry's text or null,
 * the choices offered and the "New …" entry's text or null. Only the
 * positions the path shows are there.
 */
export function readBar(page) {
  return page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll(".sl-exam-bar .sl-exam-bar-position")].map((position) => {
        const entries = [...position.querySelectorAll('[role="option"]')];
        const chosen = entries.find((entry) => entry.getAttribute("aria-selected") === "true");
        return [
          position.dataset.position,
          {
            crumb: position.querySelector(".sl-exam-bar-crumb").textContent.trim(),
            chosen: chosen ? chosen.textContent.trim() : null,
            offered: entries.filter((entry) => entry.dataset.value !== undefined).map((entry) => entry.textContent.trim()),
            create: entries.find((entry) => entry.dataset.create)?.textContent.trim() ?? null,
          },
        ];
      })
    )
  );
}

/** The path as it reads: "2026/27 › 4BHIF › WMC › Winter semester". */
export function barPath(page) {
  return page.evaluate(() => {
    const path = document.querySelector(".sl-exam-bar .sl-exam-bar-path");
    const parts = [...path.querySelectorAll(":scope > li")].map((item) =>
      item.classList.contains("sl-exam-bar-sep") ? "›" : item.querySelector(".sl-exam-bar-crumb").textContent.trim()
    );
    return parts.join(" ");
  });
}

/** The bar's tabs: per page its link (null for a button) and whether it is marked as the current one. */
export function barTabs(page) {
  return page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll(".sl-exam-bar .sl-exam-bar-page[data-page]")].map((tab) => [
        tab.dataset.page,
        { href: tab.getAttribute("href"), current: tab.getAttribute("aria-current") },
      ])
    )
  );
}

/** Opens the bar's line on a phone, where the path is folded behind it. */
async function unfold(page) {
  const folded = await page.evaluate(() => {
    const summary = document.querySelector(".sl-exam-bar .sl-exam-bar-summary");
    return Boolean(summary && summary.offsetParent !== null && !summary.closest(".sl-exam-bar").classList.contains("is-open"));
  });
  if (folded) await click(page, ".sl-exam-bar .sl-exam-bar-summary");
}

/** Opens the list of `position` with a click on its crumb. */
export async function openInBar(page, position) {
  await unfold(page);
  const list = `.sl-exam-bar .sl-exam-bar-position[data-position="${position}"] [role="listbox"]`;
  const open = await page.$eval(list, (element) => !element.hidden).catch(() => false);
  if (!open) await click(page, `.sl-exam-bar .sl-exam-bar-crumb[data-position="${position}"]`);
  await page.waitForSelector(`${list}:not([hidden])`, { visible: true, timeout: 10000 });
}

/**
 * Chooses in the list of `position` the entry whose text is `choice`, or -
 * with `{ value }` - the one with that id. Waits for the page the choice
 * opens unless `navigate` is false.
 */
export async function chooseInBar(page, position, choice, { navigate = true } = {}) {
  await openInBar(page, position);
  const selector = await page.evaluate(
    (name, wanted) => {
      const entries = [...document.querySelectorAll(`.sl-exam-bar .sl-exam-bar-position[data-position="${name}"] [role="option"][data-value]`)];
      const entry = entries.find((candidate) => (typeof wanted === "object" ? candidate.dataset.value === String(wanted.value) : candidate.textContent.trim() === wanted));
      return entry ? `#${CSS.escape(entry.id)}` : null;
    },
    position,
    choice
  );
  if (!selector) throw new Error(`The bar's ${position} list offers no ${JSON.stringify(choice)}.`);
  if (!navigate) {
    await click(page, selector);
    return;
  }
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), click(page, selector)]);
}

/** Chooses the "New …" entry of the list of `what` (`year`, `class`, `course`), which opens its dialog. */
export async function createInBar(page, what) {
  await openInBar(page, what);
  await click(page, `.sl-exam-bar .sl-exam-bar-position[data-position="${what}"] [role="option"][data-create="${what}"]`);
}
