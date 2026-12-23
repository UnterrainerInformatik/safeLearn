// The documentation images that show the reader (docs-images/), from the
// instances the test harness starts: node AI/ui-review/shots/docs-reader.mjs [name of one image]
import puppeteer from "puppeteer";
import * as h from "../../../test/harness.js";

const wide = { width: 1280, height: 800 };
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function shoot(session, name, route, { viewport = wide, preferences = {}, before = null } = {}) {
  if (process.argv[2] && process.argv[2] !== name) return;
  await session.page.setViewport(viewport);
  await h.setPreferences(session, { fs: 18, ...preferences });
  await h.render(session, route);
  if (before) await before(session.page);
  await pause(900);
  await session.page.screenshot({ path: `docs-images/${name}.png`, captureBeyondViewport: false });
  console.log(name);
}
const menu = (page) => page.evaluate(() => toggleTopdownMenu(true));
const to = (text) => (page) =>
  page.evaluate((text) => {
    const heading = [...document.querySelectorAll("#markdown-content :is(h1, h2, h3)")].find((one) => one.textContent.trim() === text);
    window.scrollTo(0, heading.getBoundingClientRect().top + scrollY - 80);
  }, text);
const unit = "/md/navigation-tests/(02) Second/(02) Queries (PRES).md";
const things = "/md/reader-tests/(03) Layout/(02) Wide things (PRES).md";

async function accounts() {
  const teacher = await h.sharedSession("teacher");
  const student = await h.sharedSession("student");
  await shoot(teacher, "reader-settings", "/md/test-lernstrecke.md", { before: menu });
  await shoot(teacher, "tier2-admin-menu", "/md/test-lernstrecke.md", { viewport: { width: 1280, height: 960 }, before: menu });
  await shoot(teacher, "tier2-teacher-view", "/md/test-perms.md", { preferences: { vt: 1 } });
  await shoot(student, "tier2-student-view", "/md/test-perms.md");
  await shoot(student, "reader-dark", things, { preferences: { dm: 1 } });
  await shoot(student, "reader-mobile", things, { viewport: { width: 390, height: 844, isMobile: true, hasTouch: true } });
  await shoot(student, "reader-search", unit, {
    before: async (page) => {
      await page.focus("#searchField");
      await page.keyboard.type("Permission");
      await page.waitForSelector(".sl-search-result");
    },
  });
  for (const session of [teacher, student]) await h.setPreferences(session);
}
async function anonymous(name, options, route, before) {
  const instance = await h.startAnonymous(options);
  try {
    const reader = await instance.reader();
    await shoot(reader, name, route, { preferences: options.readerRoles ? { vt: 1 } : {}, before });
  } finally {
    await instance.stop();
  }
}
// In Firefox: a screenshot of Chromium's PDF viewer is empty.
async function pdf(name) {
  if (process.argv[2] && process.argv[2] !== name) return;
  const instance = await h.startAnonymous({});
  const firefox = await puppeteer.launch({ browser: "firefox", executablePath: "/usr/bin/firefox", headless: true });
  try {
    const page = await firefox.newPage();
    await page.setViewport(wide);
    await page.goto(`${instance.url}/md/test-pdf-embed.md`);
    await pause(1000);
    await to("Embedded")(page);
    await pause(3000);
    await page.screenshot({ path: `docs-images/${name}.png` });
    console.log(name);
  } finally {
    await firefox.close();
    await instance.stop();
  }
}
try {
  await pdf("reader-pdf-embed");
  await accounts();
  await anonymous("tier1-page", {}, things);
  await anonymous("tier1-teacher-roles", { readerRoles: ["teacher"] }, "/md/test-perms.md");
} finally {
  await h.shutdown();
}
