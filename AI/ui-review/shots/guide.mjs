// What leads a reader through a course: the tabs and the material view, the
// tree's marks and the line into the material (`reader-topic-tabs`), the line on
// a page and the page's end (`reader-lesson-guide`), as the seeded student.
// Chromium with the real session; the same pages as files once more in Firefox.
//
//   node AI/ui-review/shots/driver.mjs guide.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer";
import { setTimeOff, resolveTarget } from "../../../exam/calendar.js";
import { parsePeriods, viennaLocal, weekdayOf } from "../../../exam/client/periods.js";
import { openDatabase } from "../../../exam/db.js";
import { createColumn } from "../../../exam/gradebook.js";
import { enterLessons } from "../../../test/exam-fixtures.js";
import { schoolPeriods } from "./seed.mjs";
import { sleep } from "./lib.mjs";

const folder = "reader-tests/(03) Layout";
export const page = `${folder}/(02) Wide things (PRES).md`;
const second = "navigation-tests/(02) Second";
const others = [`${second}/(01) Basics (PRES).md`, `${second}/(02) Queries (PRES).md`, `${second}/(03) Panache (TECH).md`, `${second}/(04) Graded (PRES).md`, `${second}/Notes (EXE).md`, `${second}/Notes.md`];
const planned = ["navigation-tests/(10) Tenth/(01) Basics (PRES).md", "test-presentation.md"];
export const sizes = { d: { width: 1440, height: 900 }, t: { width: 820, height: 1000 }, m: { width: 390, height: 844, isMobile: true, hasTouch: true } };

export function seedGuide({ run, ids, teacher }) {
  const { db } = openDatabase(run.databasePath);
  try {
    const today = viennaLocal(new Date().toISOString()).date;
    const day = (offset) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
    const periods = parsePeriods(schoolPeriods);
    const { wmc, pos } = ids.courses;
    // A lesson late today, so it is still ahead, and one every other day around it.
    const weekdays = [...new Set([0, 1, 5, 6].map((offset) => weekdayOf(day(offset))))].filter((weekday) => weekday <= 6);
    enterLessons(db, wmc, teacher, weekdays.map((weekday) => ({ weekday, period: 16 })), periods);
    enterLessons(db, pos, teacher, [{ weekday: weekdayOf(day(1)), period: 5 }], periods);
    db.prepare("DELETE FROM time_off WHERE class_id IS NULL AND course_id IS NULL").run();
    const off = (from, to, kind, label) => setTimeOff(db, resolveTarget(db, { yearId: ids.year.id }), { from, to, off: true, kind, label }, { scope: { all: true }, admin: true });
    off(day(5), day(12), "vacation", "Weihnachtsferien");
    off(day(-2), day(-2), "free", "Exkursion");
    const put = db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text) VALUES (?, ?, ?, ?, ?, ?)");
    const entry = (course, offset, period, position, what) => put.run(course, day(offset), period, position, what.endsWith(".md") ? what : null, what.endsWith(".md") ? null : what);
    entry(wmc, -7, 16, 0, "Wiederholung für den Test");
    entry(wmc, -6, 16, 0, "navigation-tests/(02) Second/(06) Podman - Containers, Compose and Podman Desktop (PRES).md");
    entry(wmc, -1, 16, 0, "navigation-tests/(02) Second/(03) Panache (EXE).md");
    entry(wmc, 0, 16, 0, page);
    entry(wmc, 0, 16, 1, "test-fileperms-teachers.md");
    entry(wmc, 0, 16, 2, "navigation-tests/(02) Second/(02) Queries (EXE).md");
    // A page for each of eight blocks, so every colour has a tab, and one of no block.
    others.forEach((path, index) => entry(wmc, -6, 16, index + 1, path));
    entry(wmc, -6, 16, others.length + 1, "navigation-tests/References.md");
    const curriculum = db.prepare("INSERT INTO curriculum (name) VALUES ('Shots') RETURNING id").get().id;
    const blocks = [["Web", [`${second}/(06) Podman - Containers, Compose and Podman Desktop (PRES).md`, `${second}/(03) Panache (EXE).md`]], ["JPA und Datenbanken", [page, "test-fileperms-teachers.md", `${second}/(02) Queries (EXE).md`, `${folder}/(03) Exercise (EXE).md`, ...planned]], ...others.map((path, index) => [`Block ${index + 3}`, [path]])];
    blocks.forEach(([title, paths], position) => {
      const block = db.prepare("INSERT INTO curriculum_block (curriculum_id, semester, position, title) VALUES (?, 1, ?, ?) RETURNING id").get(curriculum, position, title).id;
      paths.forEach((path, at) => db.prepare("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, ?, 'page', ?)").run(block, at, path));
    });
    const forecast = db.prepare("INSERT INTO forecast (curriculum_id, name, per_week) VALUES (?, 'Shots', 3) RETURNING id").get(curriculum).id;
    for (const semester of [1, 2]) {
      planned.forEach((path, position) => {
        const lesson = db.prepare("INSERT INTO forecast_lesson (forecast_id, semester, position) VALUES (?, ?, ?) RETURNING id").get(forecast, semester, position).id;
        db.prepare("INSERT INTO forecast_entry (lesson_id, position, path) VALUES (?, 0, ?)").run(lesson, path);
      });
    }
    db.prepare("UPDATE course SET curriculum_id = ?, forecast_id = ? WHERE id = ?").run(curriculum, forecast, wmc);
    entry(wmc, 1, 16, 0, `${folder}/(03) Exercise (EXE).md`);
    entry(pos, 1, 5, 0, "reader-tests/(05) Other/(01) Other.md");
    const homework = createColumn(db, wmc, { kind: "homework", name: "Gartenplan", date: day(1) });
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, ?)").run(homework.id, "navigation-tests/(02) Second/(03) Panache (HW).md", day(-1));
  } finally {
    db.close();
  }
}

/** Writes the page in `tab` as it stands into `file`, a page of its own for Firefox; answers the file. */
export async function frozenPage(tab, file) {
  const html = await tab.evaluate(() => {
    const css = (sheet) => [...sheet.cssRules].map((rule) => (rule.styleSheet ? css(rule.styleSheet) : rule.cssText)).join("\n");
    const text = [...document.styleSheets].map((sheet) => { try { return css(sheet); } catch { return ""; } }).join("\n");
    const copy = document.documentElement.cloneNode(true);
    for (const gone of copy.querySelectorAll("script, link, style, base")) gone.remove();
    copy.querySelector("head").innerHTML = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="${location.origin}/">`;
    const style = document.createElement("style");
    style.textContent = text;
    copy.querySelector("head").append(style);
    return `<!DOCTYPE html>${copy.outerHTML}`;
  });
  fs.writeFileSync(file, html);
  return file;
}

export default async function (ctx) {
  const { student, harness, log } = ctx;
  const out = path.join(ctx.out, "guide-built");
  fs.mkdirSync(out, { recursive: true });
  seedGuide({ ...ctx, teacher: ctx.teacher.username.toLowerCase() });
  const tab = student.page;
  const open = async (route) => {
    await harness.openPage(tab, `/md/${route}`, "#markdown-content");
    await tab.waitForFunction(() => !document.querySelector(".sl-guide-place:not(.is-filled)"), { timeout: 15000 });
    await sleep(200);
  };
  const measure = () => ({ window: innerWidth, page: document.documentElement.scrollWidth, line: document.querySelector("#slGuideLine")?.getBoundingClientRect().height, wide: [...document.querySelectorAll(".sl-tabs, .sl-guide-head *, .sl-guide-place *, .sl-material, .sl-material *, #slGuideLine *, .sl-pager *")].filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 1 && getComputedStyle(el).display !== "inline" && !el.matches(".sl-guide-line > *, .sl-guide-choice")).map((el) => el.className) });
  /** Keeps the page as it stands as a file of its own, for Firefox. */
  const files = [];
  const keep = async (name) => {
    files.push([name, await frozenPage(tab, path.join(out, `${name}.html`))]);
  };
  const messages = [];
  for (const [scheme, dm] of [["light", 0], ["dark", 1]]) {
    await harness.setPreferences(student, { dm, sv: "l", gc: ctx.ids.courses.wmc, lang: "de" });
    for (const [size, viewport] of Object.entries(sizes)) {
      const at = `${size}-${scheme}`;
      const shoot = (name) => tab.screenshot({ path: path.join(out, `${at}-${name}.png`) });
      await tab.setViewport(viewport);
      await open(page);
      messages.push(`${at} ${JSON.stringify(await tab.evaluate(measure))}`);
      await shoot("page");
      if (size === "d") {
        await keep(`view-${scheme}`);
        // The sidebar once per tab, so every colour is seen under text and chips.
        const bar = { x: 0, y: 0, width: 380, height: 620 };
        const count = await tab.$$eval(".sl-tab", (tabs) => tabs.length);
        for (let index = 1; index <= count; index += 1) {
          if (await tab.$(`.sl-tab:nth-child(${index})[aria-expanded="false"]`)) await tab.click(`.sl-tab:nth-child(${index})`);
          await tab.screenshot({ path: path.join(out, `${at}-tab${index}.png`), clip: bar });
        }
        await tab.click(`.sl-tab:nth-child(${count})`);
        await sleep(200);
        await shoot("tree");
        await keep(`tree-${scheme}`);
        await harness.setPreferences(student, { dm, sv: "l", gc: ctx.ids.courses.wmc, lang: "de" });
      } else {
        await tab.evaluate(() => toggleSidebar());
        await sleep(400);
        await shoot("drawer");
        await tab.evaluate(() => setDrawer(false));
      }
      await tab.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await sleep(200);
      await shoot("end");
    }
  }
  await tab.setViewport(sizes.d);
  await harness.setPreferences(student, { sv: "l", gc: ctx.ids.courses.wmc, lang: "de" });
  await open("reader-tests/(05) Other/(01) Other.md");
  await tab.screenshot({ path: path.join(out, "d-light-other.png") });
  const firefox = await puppeteer.launch({ browser: "firefox", executablePath: "/usr/bin/firefox", headless: true });
  try {
    const fox = await firefox.newPage();
    for (const [name, file] of files) {
      for (const [size, { width, height }] of Object.entries(sizes)) {
        await fox.setViewport({ width, height });
        await fox.goto(pathToFileURL(file).href);
        await sleep(300);
        messages.push(`firefox ${size}-${name} ${JSON.stringify(await fox.evaluate(measure))}`);
        await fox.screenshot({ path: path.join(out, `ff-${size}-${name}.png`) });
        // A drawer in the file is closed; opened by hand here.
        if (size !== "d") {
          await fox.evaluate(() => document.querySelector("#sidebar").classList.add("width-reveal"));
          await sleep(300);
          messages.push(`firefox ${size}-${name} drawer ${JSON.stringify(await fox.evaluate(measure))}`);
        }
        await fox.screenshot({ path: path.join(out, `ff-${size}-${name}-drawer.png`) });
      }
    }
  } finally {
    await firefox.close();
  }
  await harness.setPreferences(student, {});
  for (const message of messages) log(message);
  log("guide shots in", out);
}
