/**
 * The colour scheme and the theme (`reader-themes`) and the settings menu
 * (`reader-settings-menu`): what a stored choice shows, that switching neither
 * loads the page nor moves the reading place, and the menu's labels, its place
 * at several sizes and the ways it opens and closes.
 *
 * This is a module, not a test file: `test/content.test.js` imports it.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { click, eventually, render, setPreferences, sharedSession } from "../harness.js";

const long = "/md/reader-tests/(03) Layout/(02) Wide things (PRES).md";
const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844, isMobile: true, hasTouch: true };
const texts = Object.fromEntries(
  ["en", "de"].map((lang) => [lang, JSON.parse(readFileSync(path.resolve(import.meta.dirname, `../../i18n/${lang}.json`), "utf8")).app.menu])
);

/** What the page shows of the scheme and the theme. */
const look = (session) =>
  session.page.evaluate(() => {
    const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number);
    return {
      scheme: document.documentElement.dataset.slScheme,
      theme: document.documentElement.dataset.slTheme,
      dark: r + g + b < 200,
      signal: document.querySelector("#markdown-content").classList.contains("dark-mode"),
    };
  });

/** The settings menu's state and place. */
const menu = (session) =>
  session.page.evaluate(() => {
    const element = document.querySelector("#topdown-menu");
    const button = document.querySelector(".topdown-menu-chevron");
    return {
      open: getComputedStyle(element).visibility === "visible" && element.classList.contains("width-reveal"),
      expanded: button.getAttribute("aria-expanded"),
      onButton: document.activeElement === button,
      box: element.getBoundingClientRect().toJSON(),
    };
  });

async function openMenu(session) {
  await click(session.page, ".topdown-menu-chevron");
  // At its place once the slide is over.
  await eventually(() => session.page.$eval("#topdown-menu", (element) => getComputedStyle(element).opacity), "1");
  await new Promise((resolve) => setTimeout(resolve, 250));
}

describe("the reader's settings", () => {
  let teacher;
  let student;

  before(async () => {
    teacher = await sharedSession("teacher");
    student = await sharedSession("student");
  });

  after(async () => {
    for (const session of [teacher, student]) {
      if (!session) continue;
      await session.page.emulateMediaFeatures([]);
      await session.page.setViewport({ width: 1280, height: 900 });
      await setPreferences(session);
    }
  });

  test("no choice and an unknown theme show Tabellenbuch, and the menu says so", async () => {
    await student.page.setViewport(desktop);
    for (const th of [undefined, "a-theme-nobody-ships"]) {
      await setPreferences(student, { th, dm: 0 });
      await render(student, long);
      assert.deepEqual(await look(student), { scheme: "light", theme: "tabellenbuch", dark: false, signal: false });
      assert.equal(await student.page.$eval("#themeSelect", (select) => select.selectedOptions[0].textContent), "Tabellenbuch");
    }
  });

  test("switching to dark shows at once, loads no page and leaves the reading place", async () => {
    await student.page.setViewport(desktop);
    await setPreferences(student, { dm: 0 });
    await render(student, long);
    const place = () => student.page.$$eval("#markdown-content h2", (all) => Math.round(all.find((h) => h.textContent.includes("Setup")).getBoundingClientRect().top));
    await student.page.evaluate(() => {
      window.stillHere = true;
      [...document.querySelectorAll("#markdown-content h2")].find((h) => h.textContent.includes("Setup")).scrollIntoView();
    });
    const before = await place();
    assert.ok((await student.page.evaluate(() => scrollY)) > 100, "the page is scrolled");
    await openMenu(student);
    const stored = student.page.waitForResponse((response) => response.url().endsWith("/userattributes") && response.request().method() === "POST");
    await click(student.page, '#schemeChoice button[data-value="1"]');
    await stored;
    assert.deepEqual(await look(student), { scheme: "dark", theme: "tabellenbuch", dark: true, signal: true });
    // The old switch reloaded a second later.
    await new Promise((resolve) => setTimeout(resolve, 1300));
    assert.equal(await student.page.evaluate(() => window.stillHere), true, "no page was loaded");
    assert.equal(await place(), before, "the heading is where it was");
    assert.equal(await student.page.$eval("#schemeChoice [aria-pressed='true']", (button) => button.textContent), texts.en.schemeDark);

    const { text } = await render(student, long);
    assert.ok(text.length > 0);
    assert.equal((await look(student)).scheme, "dark", "the choice is stored");
  });

  test("in the dark scheme every button of the top bar has a dark ground and a light sign", async () => {
    await teacher.page.setViewport({ width: 1100, height: 900 });
    await setPreferences(teacher, { dm: 1 });
    await render(teacher, long);
    const buttons = await teacher.page.$$eval(".topbar-burger, .topbar-menu > .sl-button", (all) => {
      const sum = (color) => color.match(/\d+/g).slice(0, 3).map(Number).reduce((a, b) => a + b);
      return all.filter((button) => button.checkVisibility()).map((button) => ({ ground: sum(getComputedStyle(button).backgroundColor), sign: sum(getComputedStyle(button).color) }));
    });
    assert.ok(buttons.length >= 4);
    for (const { ground, sign } of buttons) assert.ok(ground < 200 && sign > 550, `ground ${ground}, sign ${sign}`);
  });

  test("the device's scheme is followed, also when it changes", async () => {
    await student.page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
    try {
      await setPreferences(student, { dm: 2 });
      await render(student, long);
      assert.deepEqual(await look(student), { scheme: "system", theme: "tabellenbuch", dark: true, signal: true });
      await student.page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
      const light = await eventually(() => look(student), (now) => !now.dark && !now.signal);
      assert.deepEqual([light.dark, light.signal], [false, false]);
      await setPreferences(student, { dm: 0 });
      await student.page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
      await render(student, long);
      assert.equal((await look(student)).dark, false, "a reader who chose light stays light on a dark device");
    } finally {
      await student.page.emulateMediaFeatures([]);
    }
  });

  test("every setting has a label, in groups in their order, and a student has no administration", async () => {
    for (const [session, admin] of [[teacher, true], [student, false]]) {
      await session.page.setViewport(desktop);
      await setPreferences(session, { lang: "de" });
      await render(session, long);
      await openMenu(session);
      const shown = await session.page.evaluate(() => {
        const named = (control) =>
          control.textContent.trim() || control.getAttribute("aria-label") || [...(control.labels ?? [])].map((label) => label.textContent.trim()).join("");
        return {
          groups: [...document.querySelectorAll("#topdown-menu .sl-menu-heading")].map((heading) => heading.textContent),
          fonts: ["navFontSelect", "mainFontSelect"].map((id) => document.querySelector(`label[for="${id}"]`).textContent),
          unnamed: [...document.querySelectorAll("#topdown-menu :is(button, select, input)")].filter((control) => !(control.tagName === "SELECT" ? control.labels.length : named(control))).map((control) => control.outerHTML),
          last: document.querySelector("#topdown-menu").lastElementChild.className,
          account: document.querySelector("#topdown-menu").lastElementChild.textContent.replace(/\s+/g, " ").trim(),
          first: document.querySelector("#topdown-menu button").className,
        };
      });
      const de = texts.de;
      assert.deepEqual(shown.groups, [de.appearance, de.font, de.content, de.languageAndFormat, ...(admin ? ["Administration"] : []), de.print]);
      assert.deepEqual(shown.fonts, ["Navigation", "Text"]);
      assert.deepEqual(shown.unnamed, [], "no control is an icon alone");
      assert.equal(shown.last, "sl-menu-account");
      assert.match(shown.account, new RegExp(`^\\S.* ${de.logout}$`), "the reader's name, then the way out");
      assert.ok(!shown.first.includes("accent"));
    }
  });

  test("the switches show what is stored", async () => {
    for (const on of [0, 1]) {
      await setPreferences(teacher, { va: on, ve: on });
      await render(teacher, long);
      assert.deepEqual(await teacher.page.evaluate(() => ["optionalFs", "variantFs"].map((id) => document.getElementById(id).checked)), [on === 1, on === 1]);
    }
  });

  test("the open menu hides the Content list behind it", async () => {
    await student.page.setViewport(desktop);
    await setPreferences(student);
    await render(student, long);
    await openMenu(student);
    const { ground, foreign } = await student.page.evaluate(() => {
      const element = document.querySelector("#topdown-menu");
      const box = element.getBoundingClientRect();
      const foreign = new Set();
      for (let y = box.top + 2; y < box.bottom - 2; y += 12) {
        for (let x = box.left + 2; x < box.right - 2; x += 12) {
          const hit = document.elementFromPoint(x, y);
          if (!element.contains(hit) && !hit.contains(element)) foreign.add(hit.className);
        }
      }
      return { ground: getComputedStyle(element).backgroundColor, foreign: [...foreign] };
    });
    assert.match(ground, /^rgb\(/, "the ground is opaque");
    assert.deepEqual(foreign, []);
  });

  test("the menu closes by its button, Escape, a click beside it and Close, and the focus returns", async () => {
    await student.page.setViewport(desktop);
    await render(student, long);
    const address = student.page.url();
    const ways = {
      "its button": () => click(student.page, ".topdown-menu-chevron"),
      Escape: () => student.page.keyboard.press("Escape"),
      "a click on a link beside it": () => click(student.page, ".sl-search-input ~ *, .topbar-crumb-home a"),
      Close: () => click(student.page, ".sl-menu-close"),
    };
    for (const [way, close] of Object.entries(ways)) {
      await openMenu(student);
      const opened = await menu(student);
      assert.deepEqual([opened.open, opened.expanded], [true, "true"], way);
      await close();
      const closed = await eventually(() => menu(student), (now) => !now.open);
      assert.deepEqual([closed.open, closed.expanded, closed.onButton], [false, "false", true], `closed by ${way}`);
      assert.equal(student.page.url(), address, `${way} followed no link`);
    }
  });

  test("the focus stays within the open menu and its button", async () => {
    await openMenu(student);
    try {
      const stops = await student.page.$$eval("#topdown-menu :is(button, select, input)", (all) => all.filter((one) => one.checkVisibility()).length);
      const outside = [];
      for (let i = 0; i < stops + 3; i++) {
        await student.page.keyboard.press("Tab");
        const within = await student.page.evaluate(() => document.activeElement.closest("#topdown-menu, .topdown-menu-chevron") !== null);
        if (!within) outside.push(i);
      }
      assert.deepEqual(outside, []);
    } finally {
      await student.page.keyboard.press("Escape");
    }
  });

  test("on a phone the menu covers the screen, named and closable at its top, with controls to touch", async () => {
    await teacher.page.setViewport(phone);
    await setPreferences(teacher);
    await render(teacher, long);
    await openMenu(teacher);
    const { box } = await menu(teacher);
    assert.deepEqual([box.left, box.top, box.width, box.height], [0, 0, 390, 844]);
    const shown = await teacher.page.evaluate(() => {
      const element = document.querySelector("#topdown-menu");
      return {
        head: element.querySelector(".sl-menu-head").innerText.split(/\s*\n\s*/),
        low: [...element.querySelectorAll("button, select, .sl-switch, .flipswitch-label")]
          .filter((control) => control.checkVisibility() && control.getBoundingClientRect().height < 40)
          .map((control) => `${control.className || control.textContent}: ${control.getBoundingClientRect().height}`),
        sideways: element.scrollWidth - element.clientWidth,
      };
    });
    assert.deepEqual(shown, { head: [texts.en.title, texts.en.close], low: [], sideways: 0 });
  });

  test("in a low window the menu ends above the lower edge and scrolls within itself", async () => {
    await teacher.page.setViewport({ width: 1440, height: 500 });
    await render(teacher, long);
    await openMenu(teacher);
    const { box } = await menu(teacher);
    const { scrolls, below } = await teacher.page.evaluate(() => {
      const element = document.querySelector("#topdown-menu");
      element.scrollTop = 9999;
      return { scrolls: element.scrollTop > 0, below: document.querySelector(".topdown-menu-chevron").getBoundingClientRect().bottom };
    });
    assert.ok(box.bottom < 500 && box.top >= below && box.right <= 1440, JSON.stringify(box));
    assert.ok(scrolls);
  });
});
