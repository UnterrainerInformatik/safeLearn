// Measures the static DOM dumps planning.mjs writes (png/<dir>/d-*.html) in
// Chromium and headless Firefox at 1440 and 390 px: rows, cells, bricks,
// sideways overflow. No login: the pages are static with the real CSS.
// For a grid also (planning-ui-foundations 1.6): whether the grid scrolls in
// a box of its own (`gridScrolls`), whether its frame scrolls sideways
// (`frameSideways`), and how far the column head stands from the frame's
// upper edge after the frame is scrolled down by 600 px (`headGap`, 0 when it
// stays in place).
//
//   node AI/ui-review/shots/measure-planning.mjs planning-before
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const here = import.meta.dirname;
const puppeteer = createRequire(path.resolve(here, "../../../package.json"))("puppeteer");
const dir = path.join(here, "png", process.argv[2] ?? "planning");
const files = fs.readdirSync(dir).filter((file) => file.endsWith(".html")).sort();
const results = {};
for (const browserName of ["chrome", "firefox"]) {
  const browser = await puppeteer.launch(browserName === "firefox" ? { browser: "firefox", executablePath: "/usr/bin/firefox", headless: true } : { headless: true });
  for (const file of files) {
    for (const width of [1440, 390]) {
      const page = await browser.newPage();
      await page.setViewport({ width, height: 900 });
      await page.goto(`file://${path.join(dir, file)}`);
      await new Promise((resolve) => setTimeout(resolve, 300));
      const facts = await page.evaluate(() => {
        const round = (n) => Math.round(n * 10) / 10;
        const avg = (list) => (list.length ? round(list.reduce((a, b) => a + b, 0) / list.length) : null);
        const boxes = (selector) => [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect()).filter((box) => box.width > 0);
        const grid = document.querySelector(".sl-exam-plan-grid");
        const frame = document.querySelector(".sl-exam-plan-scroll");
        const head = grid?.querySelector("thead th");
        let headGap = null;
        if (frame && head && head.getBoundingClientRect().height > 0) {
          frame.scrollTop = 600;
          headGap = round(head.getBoundingClientRect().top - frame.getBoundingClientRect().top - frame.clientTop);
          frame.scrollTop = 0;
        }
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
          gridWidth: grid ? round(grid.getBoundingClientRect().width) : null,
          weekRow: avg(boxes(".sl-exam-plan-week:not(.is-band)").map((box) => box.height)),
          cellWidth: avg(boxes(".sl-exam-plan-cell:not(.is-none)").map((box) => box.width)),
          entry: avg(boxes(".sl-exam-plan-entry, .sl-exam-item").map((box) => box.height)),
          block: avg(boxes(".sl-exam-block").map((box) => box.height)),
          height: round(document.documentElement.scrollHeight),
          bricks: document.querySelectorAll(".sl-exam-brick").length,
          gridScrolls: grid ? grid.scrollWidth > grid.clientWidth + 1 && getComputedStyle(grid).overflowX !== "visible" : null,
          frameSideways: frame ? frame.scrollWidth > frame.clientWidth + 1 : null,
          headGap,
        };
      });
      results[`${file} ${width}`] ??= {};
      results[`${file} ${width}`][browserName] = facts;
      await page.close();
    }
  }
  await browser.close();
}
for (const [key, { chrome, firefox }] of Object.entries(results)) {
  const differs = Object.keys(chrome).filter((name) => typeof chrome[name] === "number" && Math.abs(chrome[name] - firefox[name]) > 1);
  console.log(key.padEnd(36), JSON.stringify(chrome), differs.length ? `FIREFOX DIFFERS: ${differs.map((name) => `${name} ${firefox[name]}`).join(", ")}` : "firefox same");
}
fs.writeFileSync(path.join(dir, "measure.json"), JSON.stringify(results, null, 1));
