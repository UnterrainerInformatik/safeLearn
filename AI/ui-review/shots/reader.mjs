// The reader in the states of the mock (.impeccable/mocks/reader/): the material,
// the drawer, a search, the settings menu, the module's frame. Chromium with the
// real session; the same page as a file, its
// styles written into it, once more in Firefox, where the wide table is measured as well.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer";
import { settle, sleep } from "./lib.mjs";

const page = "/md/reader-tests/(03) Layout/(02) Wide things (PRES).md";
const sizes = { d: { width: 1440, height: 900 }, t: { width: 820, height: 1000 }, m: { width: 390, height: 844, isMobile: true, hasTouch: true } };

export default async function (ctx) {
  const out = path.join(ctx.out, "reader-built");
  fs.mkdirSync(out, { recursive: true });
  const only = process.env.SHOTS?.split(",");
  const { teacher, harness, log } = ctx;
  const browserPage = teacher.page;
  const shoot = async (name) => {
    await sleep(350);
    await browserPage.screenshot({ path: path.join(out, `${name}.png`) });
  };
  for (const [scheme, dm] of [["light", 0], ["dark", 1]]) {
    await harness.setPreferences(teacher, { dm, fs: 18 });
    for (const [size, viewport] of Object.entries(sizes)) {
      const at = `${size}-${scheme}`;
      const want = (state) => !only || only.includes(`${at}-${state}`) || only.includes(state);
      await browserPage.setViewport(viewport);
      const open = async (route = page) => {
        await harness.openPage(browserPage, route, "body");
        await settle(browserPage, 100);
      };
      if (want("top") || want("low") || want("drawer") || want("search") || want("settings")) await open();
      if (want("top")) await shoot(`${at}-top`);
      if (want("low")) {
        await browserPage.evaluate(() => window.scrollTo(0, document.querySelectorAll("#markdown-content h2")[1].getBoundingClientRect().top - 70));
        await shoot(`${at}-low`);
        await browserPage.evaluate(() => window.scrollTo(0, 0));
      }
      if (size !== "d" && (want("drawer") || want("search"))) await browserPage.evaluate(() => toggleSidebar());
      if (size !== "d" && want("drawer")) await shoot(`${at}-drawer`);
      if (!want("search")) await browserPage.evaluate(() => setDrawer(false));
      if (want("search")) {
        await browserPage.focus("#searchField");
        await browserPage.keyboard.type("layout");
        await sleep(900);
        await shoot(`${at}-search`);
        await open();
      }
      if (want("settings")) {
        await browserPage.evaluate(() => toggleTopdownMenu(true));
        await shoot(`${at}-settings`);
        await browserPage.evaluate(() => (document.querySelector("#topdown-menu").scrollTop = 9999));
        await shoot(`${at}-settings-end`);
      }
      if (want("gradebook")) {
        await open(`/exam/courses/${ctx.ids.courses.wmc}/gradebook`);
        await shoot(`${at}-gradebook`);
      }
      if (want("my")) {
        await open("/exam/my");
        await shoot(`${at}-my`);
      }
    }
  }
  if (!only || only.includes("firefox")) {
    const files = [];
    await browserPage.setViewport(sizes.d);
    for (const [scheme, dm] of [["light", 0], ["dark", 1]]) {
      await harness.setPreferences(teacher, { dm, fs: 18 });
      await harness.openPage(browserPage, page, "body");
      await settle(browserPage, 100);
      const html = await browserPage.evaluate(() => {
        const css = (sheet) => [...sheet.cssRules].map((rule) => (rule.styleSheet ? css(rule.styleSheet) : rule.cssText)).join("\n");
        const text = [...document.styleSheets].map((sheet) => { try { return css(sheet); } catch { return ""; } }).join("\n");
        const copy = document.documentElement.cloneNode(true);
        for (const gone of copy.querySelectorAll("script, link, style, base")) gone.remove();
        const style = document.createElement("style");
        style.textContent = text;
        copy.querySelector("head").innerHTML = `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="${location.origin}/">`;
        copy.querySelector("head").append(style);
        return `<!DOCTYPE html>${copy.outerHTML}`;
      });
      const file = path.join(out, `page-${scheme}.html`);
      fs.writeFileSync(file, html);
      files.push([scheme, file]);
    }
    const firefox = await puppeteer.launch({ browser: "firefox", executablePath: "/usr/bin/firefox", headless: true });
    try {
      const tab = await firefox.newPage();
      for (const [scheme, file] of files) {
        for (const [size, { width, height }] of Object.entries(sizes)) {
          await tab.setViewport({ width, height });
          await tab.goto(pathToFileURL(file).href);
          await sleep(300);
          const measured = await tab.evaluate(() => {
            const table = document.querySelector("#markdown-content table");
            const box = table.getBoundingClientRect();
            const text = document.querySelector("#markdown-content > p").getBoundingClientRect();
            return { window: innerWidth, page: document.documentElement.scrollWidth, table: [box.left, box.right], text: [text.left, text.right], inside: [table.clientWidth, table.scrollWidth], columns: [...table.querySelectorAll("th")].map((th) => Math.round(th.getBoundingClientRect().width)) };
          });
          log(`firefox ${size}-${scheme}`, JSON.stringify(measured));
          const shot = (name) => tab.screenshot({ path: path.join(out, `ff-${size}-${scheme}-${name}.png`) });
          await shot("top");
          await tab.evaluate(() => window.scrollTo(0, document.querySelectorAll("#markdown-content h2")[1].getBoundingClientRect().top - 70));
          await shot("low");
          await tab.evaluate(() => { window.scrollTo(0, 0); document.querySelector("#topdown-menu").classList.add("width-reveal"); });
          await sleep(300);
          await shot("settings");
          if (size !== "d") {
            await tab.evaluate(() => { document.querySelector("#topdown-menu").classList.remove("width-reveal"); document.querySelector("#sidebar").classList.add("width-reveal"); document.documentElement.classList.add("sl-drawer-open"); });
            await sleep(400);
            await shot("drawer");
          }
        }
      }
    } finally {
      await firefox.close();
    }
  }
  await harness.setPreferences(teacher, {});
  log("reader shots in", out);
}
