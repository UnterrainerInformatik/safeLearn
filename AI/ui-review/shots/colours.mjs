// The colour families of the subjects (`reader-course-colours`): each with eight
// tabs, the open view and a page on a dark and on a light tone, and the tree with
// neutral folders, in both schemes and three widths, Chromium and Firefox.
// A page is loaded once per width and scheme; the families change on `<html>`,
// as the page script changes them.
//
//   node AI/ui-review/shots/driver.mjs colours.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer";
import { colourFamilies } from "../../../exam/subject-colours.js";
import { frozenPage, page, seedGuide, sizes } from "./guide.mjs";
import { sleep } from "./lib.mjs";

/** In the page: another family, and which part is shown - the view of a tab or the tree. */
const dress = (family) => {
  document.documentElement.dataset.slCourse = family;
};
/** What is wider than its place, and the contrast nobody can compute from the files: text on what lies under it. */
const measure = () => ({ page: document.documentElement.scrollWidth - innerWidth, wide: [...document.querySelectorAll(".sl-tabs, .sl-material, .sl-guide-head")].filter((el) => el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1).map((el) => el.className) });

export default async function (ctx) {
  const { student, harness, log } = ctx;
  const out = path.join(ctx.out, "colours");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  seedGuide({ ...ctx, teacher: ctx.teacher.username.toLowerCase() });
  const tab = student.page;
  const files = [];
  const messages = [];
  const shootFamilies = async (target, name) => {
    for (const family of colourFamilies) {
      await target.evaluate(dress, family);
      await sleep(40);
      await target.screenshot({ path: path.join(out, `${name}-${family}.png`) });
    }
    messages.push(`${name} ${JSON.stringify(await target.evaluate(measure))}`);
  };
  // The page of tab 2, a light tone, and one of tab 1, a dark one.
  const tones = { light: page, dark: "navigation-tests/(02) Second/(03) Panache (EXE).md" };
  for (const [scheme, dm] of [["light", 0], ["dark", 1]]) {
    for (const [size, viewport] of Object.entries(sizes)) {
      await tab.setViewport(viewport);
      for (const [tone, route] of [...Object.entries(tones), ["tree", page]]) {
        await harness.setPreferences(student, { dm, sv: tone === "tree" ? "t" : "l", gc: ctx.ids.courses.wmc, lang: "de" });
        await harness.openPage(tab, `/md/${route}`, "#markdown-content");
        await tab.waitForFunction(() => !document.querySelector(".sl-guide-place:not(.is-filled)"), { timeout: 15000 });
        const name = `${scheme}-${size}-${tone}`;
        if (size !== "d") {
          await shootFamilies(tab, `${name}-page`);
          await tab.evaluate(() => toggleSidebar());
          await sleep(350);
        }
        await shootFamilies(tab, name);
        files.push([name, size, await frozenPage(tab, path.join(out, `${name}.html`))]);
        if (size !== "d") await tab.evaluate(() => setDrawer(false));
      }
    }
  }
  await harness.setPreferences(student, {});
  const firefox = await puppeteer.launch({ browser: "firefox", executablePath: "/usr/bin/firefox", headless: true });
  try {
    const fox = await firefox.newPage();
    for (const [name, size, file] of files) {
      const { width, height } = sizes[size];
      await fox.setViewport({ width, height });
      await fox.goto(pathToFileURL(file).href);
      await sleep(150);
      await shootFamilies(fox, `ff-${name}`);
    }
  } finally {
    await firefox.close();
  }
  for (const message of messages) log(message);
  log("colour shots in", out);
}
