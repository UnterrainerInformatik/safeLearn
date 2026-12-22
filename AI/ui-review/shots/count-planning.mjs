// Counts on the static DOM dumps planning.mjs writes (png/<dir>/d-*.html), at
// 1440 px in Chromium (planning-quiet-editing 1.1, 9.4): the buttons of each
// page, how many of them are shown at rest (visible, not hidden by CSS), and
// the text entries cut off - a text entry's field or text whose content is
// wider or higher than its box.
//
//   node AI/ui-review/shots/count-planning.mjs quiet-before
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const here = import.meta.dirname;
const puppeteer = createRequire(path.resolve(here, "../../../package.json"))("puppeteer");
const dir = path.join(here, "png", process.argv[2] ?? "planning");
const files = fs.readdirSync(dir).filter((file) => /^d-.*\.html$/.test(file) && !file.includes("dark")).sort();
const browser = await puppeteer.launch({ headless: true });
const results = {};
for (const file of files) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`file://${path.join(dir, file)}`);
  await new Promise((resolve) => setTimeout(resolve, 300));
  results[file] = await page.evaluate(() => {
    const root = document.querySelector(".sl-exam-plan, .sl-exam-curriculum") ?? document.body;
    const buttons = [...root.querySelectorAll("button")];
    const seen = (element) => {
      // Opacity is not inherited: tools are hidden through their holder, so every ancestor counts.
      const box = element.getBoundingClientRect();
      if (getComputedStyle(element).visibility === "hidden" || box.width === 0 || box.height === 0) return false;
      for (let each = element; each && each !== root.parentElement; each = each.parentElement) if (Number(getComputedStyle(each).opacity) === 0) return false;
      return true;
    };
    const texts = [...root.querySelectorAll(".sl-exam-plan-text-field, .sl-exam-plan-entry .sl-exam-quiet-text, .sl-exam-item-text, .sl-exam-item .sl-exam-quiet-text")];
    const cut = texts.filter((element) => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 2);
    return {
      buttons: buttons.length,
      shownAtRest: buttons.filter(seen).length,
      fields: root.querySelectorAll("input:not([type=checkbox]), textarea, select").length,
      textEntries: texts.length,
      cutOff: cut.length,
      cutOffTexts: cut.map((element) => element.value ?? element.textContent).slice(0, 40),
    };
  });
  await page.close();
}
await browser.close();
for (const [file, facts] of Object.entries(results)) console.log(file.padEnd(28), JSON.stringify(facts));
fs.writeFileSync(path.join(dir, "count.json"), JSON.stringify(results, null, 1));
