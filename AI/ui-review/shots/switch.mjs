// The row of the course as the switch of it (`reader-course-switch`): closed, its
// list open over the material and over the tree, and in the drawer, with three
// courses, in both schemes, Chromium and Firefox.
//
//   node AI/ui-review/shots/driver.mjs switch.mjs
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer";
import { giveSubjectColours } from "../../../exam/subject-colours.js";
import { parsePeriods } from "../../../exam/client/periods.js";
import { openDatabase } from "../../../exam/db.js";
import { enterLessons } from "../../../test/exam-fixtures.js";
import { frozenPage, page, seedGuide, sizes } from "./guide.mjs";
import { schoolPeriods } from "./seed.mjs";
import { sleep } from "./lib.mjs";

/** A third course of the student's class, with a lesson log. */
function seedThird({ run, ids, teacher }) {
  const { db } = openDatabase(run.databasePath);
  try {
    const { class_id: classId } = db.prepare("SELECT class_id FROM course WHERE id = ?").get(ids.courses.wmc);
    const { id } = db.prepare("INSERT INTO course (class_id, subject) VALUES (?, 'DBI') RETURNING id").get(classId);
    enterLessons(db, id, teacher, [{ weekday: 2, period: 1 }], parsePeriods(schoolPeriods));
    db.prepare("INSERT INTO plan_entry (course_id, date, period, position, text) VALUES (?, ?, 1, 0, 'Einführung')").run(id, new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10));
    giveSubjectColours(db);
  } finally {
    db.close();
  }
}

const measure = () => {
  const box = (selector) => (({ left, top, width, height }) => [left, top, width, height].map(Math.round))(document.querySelector(selector).getBoundingClientRect());
  return { row: box(".sl-guide-head"), list: box("#slGuideCourses"), entries: [...document.querySelectorAll("#slGuideCourses li")].map((li) => Math.round(li.getBoundingClientRect().height)), wide: [...document.querySelectorAll(".sl-guide-head, #slGuideCourses, #slGuideCourses li")].filter((el) => el.scrollWidth > el.clientWidth + 1).length };
};

export default async function (ctx) {
  const { student, harness, log } = ctx;
  const out = path.join(ctx.out, "switch");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const teacher = ctx.teacher.username.toLowerCase();
  seedGuide({ ...ctx, teacher });
  seedThird({ ...ctx, teacher });
  const tab = student.page;
  const files = [];
  const clip = { x: 0, y: 0, width: 390, height: 560 };
  for (const [scheme, dm] of [["light", 0], ["dark", 1]]) {
    for (const size of ["d", "m"]) {
      await tab.setViewport(sizes[size]);
      for (const sv of ["l", "t"]) {
        await harness.setPreferences(student, { dm, sv, gc: ctx.ids.courses.wmc, lang: "de" });
        await harness.openPage(tab, `/md/${page}`, "#markdown-content");
        await tab.waitForFunction(() => !document.querySelector(".sl-guide-place:not(.is-filled)"), { timeout: 15000 });
        if (size === "m") {
          await tab.evaluate(() => toggleSidebar());
          await sleep(400);
        }
        const name = `${scheme}-${size}-${sv === "l" ? "material" : "tree"}`;
        const shoot = async (state) => {
          await tab.screenshot({ path: path.join(out, `${name}-${state}.png`), clip });
          files.push([`${name}-${state}`, size, await frozenPage(tab, path.join(out, `${name}-${state}.html`))]);
        };
        await shoot("closed");
        await tab.focus(".sl-guide-head");
        await tab.keyboard.press("ArrowDown");
        await tab.keyboard.press("ArrowDown");
        await sleep(100);
        await shoot("open");
        log(name, await tab.evaluate(measure));
        await tab.evaluate(() => setDrawer(false));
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
      await sleep(200);
      await fox.screenshot({ path: path.join(out, `ff-${name}.png`), clip });
      if (name.endsWith("open")) log(`ff-${name}`, await fox.evaluate(measure));
    }
  } finally {
    await firefox.close();
  }
  log("switch shots in", out);
}
