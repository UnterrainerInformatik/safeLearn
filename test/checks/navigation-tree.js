/**
 * The rows of the navigation tree (`page-navigation`): one row per unit with
 * its kinds as links, folders with the number of their pages, long names, the
 * line naming the folder being read, and the Content list beside the text.
 *
 * Reads the folder `md/navigation-tests/`, which exists for this file and for
 * `test/checks/references.js`.
 *
 * This is a module, not a test file: `test/content.test.js` imports it.
 */

import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";

import { click, eventually, render, setPreferences, sharedSession } from "../harness.js";

const root = "navigation-tests";
const second = `${root}/(02) Second`;
const deck = `/md/${second}/(02) Queries (PRES).md`;
const exercise = `/md/${second}/(02) Queries (EXE).md`;
const manyHeadings = "/md/test-content-list.md";
const modulePage = "/admin/attachments";
const desktop = { width: 1440, height: 850 };

/** Opens a page and waits until the folders around it have slid open. */
async function open(session, pagePath) {
  await render(session, pagePath);
  await new Promise((resolve) => setTimeout(resolve, 500));
}

/** The folder at `folderPath`: its name, its count, its subfolders and its rows, as shown. */
const folderOf = (session, folderPath) =>
  session.page.evaluate((wanted) => {
    const folder = [...document.querySelectorAll(".sidebar-dirlist .folder")].find((candidate) => candidate.dataset.path === wanted);
    if (!folder) return null;
    const contents = folder.querySelector(":scope > .folder-files");
    const link = (a) => ({ text: a.textContent, to: decodeURIComponent(a.getAttribute("href")), marked: a.classList.contains("highlight") });
    return {
      name: folder.querySelector(":scope > .folder-name > .sl-nav-name").textContent,
      count: Number(folder.querySelector(":scope > .folder-name > .sl-nav-count").textContent),
      subfolders: [...contents.querySelectorAll(":scope > .folder")].map((child) => child.dataset.path.split("/").pop()),
      rows: [...contents.querySelectorAll(":scope > .sl-nav-row")].map((row) => ({
        position: row.querySelector(".sl-nav-position")?.textContent ?? "",
        name: link(row.querySelector(".sl-nav-name")),
        kinds: [...row.querySelectorAll(".sl-nav-kind")].map(link),
        text: row.textContent,
      })),
    };
  }, folderPath);

const rowNamed = (folder, name) => folder.rows.find((row) => row.name.text === name);
const kindsOf = (row) => row.kinds.map((kind) => kind.text);

/** The folder line: its text, or null while it is not shown. */
const folderLine = (session) =>
  session.page.evaluate(() => {
    const line = document.querySelector(".sl-folder-line");
    return line.hidden ? null : line.textContent;
  });

describe("the rows of the navigation tree", () => {
  let teacher;
  let student;

  before(async () => {
    teacher = await sharedSession("teacher");
    student = await sharedSession("student");
    await setPreferences(teacher);
    await setPreferences(student);
    await teacher.page.setViewport(desktop);
  });

  after(async () => {
    await teacher?.page.setViewport({ width: 1280, height: 900 });
  });

  test("a unit is one row with its position, its name and its kinds, the open page marked on its kind", async () => {
    await open(teacher, exercise);
    const row = rowNamed(await folderOf(teacher, second), "Queries");
    assert.deepEqual(row, {
      position: "02",
      name: { text: "Queries", to: deck, marked: false },
      kinds: [
        { text: "PRES", to: deck, marked: false },
        { text: "EXE", to: exercise, marked: true },
      ],
      text: "02QueriesPRESEXE",
    });

    await open(teacher, deck);
    const onMain = rowNamed(await folderOf(teacher, second), "Queries");
    assert.ok(onMain.name.marked && onMain.kinds[0].marked && !onMain.kinds[1].marked, "the main page is marked on the name and on PRES");

    const navigated = teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" });
    await click(teacher.page, '.sl-nav-kind[aria-label="Queries (EXE)"]');
    await navigated;
    assert.equal(decodeURIComponent(new URL(teacher.page.url()).pathname), exercise, "the kind link opens its page");
  });

  test("kinds keep their order, a page without a kind stands in for PRES, and an unknown parenthesis stays in the name", async () => {
    await open(teacher, deck);
    const folder = await folderOf(teacher, second);
    assert.deepEqual(folder.rows.map((row) => [row.position, row.name.text, kindsOf(row).join(" ")]), [
      ["01", "Basics", "PRES"],
      ["02", "Queries", "PRES EXE"],
      ["03", "Panache", "TECH EXE HW"],
      ["04", "Graded", "PRES MTST"],
      ["05", "REST (Gruppe A)", "STST"],
      ["06", "Podman - Containers, Compose and Podman Desktop", "PRES"],
      ["07", "Shop", "PROJ"],
      ["", "Notes", "PRES EXE"],
    ]);
    assert.ok(rowNamed(folder, "Panache").name.to.endsWith("(TECH).md"), "without a presentation the first kind is the main page");
    assert.ok(rowNamed(folder, "Notes").name.to.endsWith("/Notes.md"), "the page without a kind is the main page");
    const plain = (await folderOf(teacher, `${root}/Android`)).rows;
    assert.deepEqual(plain.map((row) => row.text), ["Overview"], "a page without position and kind shows its name and nothing else");
  });

  test("a folder shows its name without its position and the number of pages the reader may see, and positions order as numbers", async () => {
    await open(teacher, deck);
    const all = await folderOf(teacher, root);
    assert.deepEqual(all.subfolders, ["(02) Second", "(10) Tenth", "Android"]);
    const forTeacher = await folderOf(teacher, second);
    assert.equal(forTeacher.name, "Second");
    assert.equal(forTeacher.count, 14, "pages in a subfolder count, and the teachers' page does for a teacher");
    assert.equal(all.count, 17);

    await open(student, deck);
    const forStudent = await folderOf(student, second);
    assert.equal(forStudent.count, 13, "the teachers' page does not count for a student");
    assert.deepEqual(kindsOf(rowNamed(forStudent, "Graded")), ["PRES"], "a student gets no link to a kind they may not see");
  });

  for (const [what, viewport, sidebarWidth] of [
    ["a 250px sidebar", { width: 1100, height: 850 }, 250],
    ["a 360px sidebar", desktop, 360],
    ["a phone", { width: 390, height: 844, isMobile: true, hasTouch: true }, null],
  ]) {
    test(`on ${what} a long name wraps below its own first letter, uncut, with its kinds at the right`, async () => {
      await teacher.page.setViewport(viewport);
      try {
        await open(teacher, deck);
        if (sidebarWidth === null) {
          await teacher.page.evaluate(() => toggleSidebar());
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
        const measured = await teacher.page.evaluate(() => {
          const pane = document.querySelector(".sl-tree-scroll");
          const row = [...document.querySelectorAll(".sl-nav-row")].find((candidate) => candidate.textContent.includes("Podman"));
          const name = row.querySelector(".sl-nav-name");
          const range = document.createRange();
          range.selectNodeContents(name);
          const kind = row.querySelector(".sl-nav-kind").getBoundingClientRect();
          return {
            sidebar: parseFloat(getComputedStyle(document.querySelector("#sidebar")).width),
            lines: [...range.getClientRects()].map((box) => ({ left: box.left, right: box.right, top: box.top })),
            position: row.querySelector(".sl-nav-position").getBoundingClientRect().left,
            kind: { left: kind.left, right: kind.right },
            paneRight: pane.getBoundingClientRect().right,
            sideways: pane.scrollWidth - pane.clientWidth,
            clipped: getComputedStyle(name).textOverflow === "ellipsis",
          };
        });
        if (sidebarWidth !== null) assert.equal(measured.sidebar, sidebarWidth);
        assert.ok(measured.lines.length > 1, "the name should need several lines here");
        for (const line of measured.lines) {
          assert.ok(Math.abs(line.left - measured.lines[0].left) < 1, "every line starts where the name starts");
          assert.ok(line.left > measured.position, "no line starts left of the row's position");
          assert.ok(line.right <= measured.kind.left + 1, "the name leaves the kinds their room");
        }
        assert.ok(!measured.clipped);
        assert.equal(measured.sideways, 0, "nothing in the tree is cut off at the right");
        assert.ok(measured.paneRight - measured.kind.right < 30, "the kinds stand at the right");
      } finally {
        await teacher.page.setViewport(desktop);
      }
    });
  }

  test("on a coarse pointer every kind link is at least 40 by 32 px, and none overlaps another", async () => {
    await teacher.page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    try {
      await open(teacher, deck);
      await teacher.page.evaluate(() => toggleSidebar());
      await new Promise((resolve) => setTimeout(resolve, 500));
      const { coarse, boxes } = await teacher.page.evaluate((folderPath) => ({
        coarse: matchMedia("(pointer: coarse)").matches,
        boxes: [
          ...[...document.querySelectorAll(".sidebar-dirlist .folder")]
            .find((folder) => folder.dataset.path === folderPath)
            .querySelectorAll(":scope > .folder-files > .sl-nav-row .sl-nav-kind"),
        ].map((kind) => kind.getBoundingClientRect().toJSON()),
      }), second);
      assert.ok(coarse, "the emulated phone should report a coarse pointer");
      assert.ok(boxes.length > 8);
      for (const box of boxes) assert.ok(box.width >= 40 && box.height >= 32, `a kind link is ${box.width} by ${box.height} px`);
      boxes.forEach((a, index) => {
        for (const b of boxes.slice(index + 1)) {
          const apart = a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
          assert.ok(apart, `two kind links overlap: ${JSON.stringify([a, b])}`);
        }
      });
    } finally {
      await teacher.page.setViewport(desktop);
    }
  });

  for (const [what, viewport] of [
    ["a low window", { width: 1440, height: 300 }],
    ["a phone", { width: 390, height: 440, isMobile: true, hasTouch: true }],
  ]) {
    test(`in ${what} the tree is scrolled to the open page`, async () => {
      await teacher.page.setViewport(viewport);
      try {
        for (const page of [manyHeadings, deck]) {
          await open(teacher, page);
          if (viewport.isMobile) {
            await teacher.page.evaluate(() => toggleSidebar());
            await new Promise((resolve) => setTimeout(resolve, 600));
          }
          const { scrolled, row, pane } = await teacher.page.evaluate(() => {
            const pane = document.querySelector(".sl-tree-scroll");
            const row = pane.querySelector('[aria-current="page"]').closest(".sl-nav-row");
            return { scrolled: pane.scrollTop, row: row.getBoundingClientRect().toJSON(), pane: pane.getBoundingClientRect().toJSON() };
          });
          assert.ok(row.height > 0 && row.top >= pane.top - 1 && row.bottom <= pane.bottom + 1, `the row of ${page} should be in view: ${JSON.stringify({ row, pane })}`);
          if (page === manyHeadings) assert.ok(scrolled > 0, "the row lies below the first view");
        }
      } finally {
        await teacher.page.setViewport(desktop);
      }
    });
  }

  test("a tree whose open page is in view without scrolling stays at its top", async () => {
    await teacher.page.setViewport({ width: 1440, height: 1400 });
    try {
      await open(teacher, deck);
      assert.equal(await teacher.page.$eval(".sl-tree-scroll", (pane) => pane.scrollTop), 0);
    } finally {
      await teacher.page.setViewport(desktop);
    }
  });

  test("a long path leaves the top bar on one line with every button in it, and on a phone the teacher switch is in the settings menu", async () => {
    const long = `/md/${second}/(06) Podman - Containers, Compose and Podman Desktop (PRES).md`;
    const shown = (selector) => teacher.page.$eval(selector, (element) => getComputedStyle(element).display !== "none");
    try {
      for (const [width, phone] of [[320, true], [390, true], [900, false], [1440, false]]) {
        await teacher.page.setViewport({ width, height: 844, isMobile: phone, hasTouch: phone });
        await open(teacher, long);
        const { bar, buttons, title, cut } = await teacher.page.evaluate(() => {
          const name = document.querySelector(".topbar-title-name");
          return {
            bar: document.querySelector("#topbar").getBoundingClientRect().toJSON(),
            buttons: [...document.querySelectorAll(".topbar-burger, #topbar .sl-button")].filter((button) => button.checkVisibility()).map((button) => {
              const box = button.getBoundingClientRect();
              const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
              return { ...box.toJSON(), reached: button.contains(hit) };
            }),
            title: document.querySelector(".topbar-title").title,
            cut: name.scrollWidth > name.clientWidth,
          };
        });
        assert.ok(buttons.length >= 3);
        for (const button of buttons) {
          assert.ok(button.top >= 0 && button.bottom <= bar.bottom && button.right <= width, `at ${width}px a button leaves the bar: ${JSON.stringify(button)}`);
          assert.ok(button.reached, `at ${width}px a button is covered`);
          assert.equal(button.top, buttons[0].top, `at ${width}px the buttons stand on one line`);
        }
        assert.equal(title, long.slice("/md/".length), "the tooltip names the whole path");
        assert.equal(cut, phone, `at ${width}px only the folders give way`);
        assert.equal(await shown(".sl-teacher-switch-bar"), !phone);
        assert.equal(await shown(".sl-teacher-switch-menu"), phone);
      }
      await teacher.page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      await open(teacher, long);
      // Closed, the menu leaves nothing at the edge to see or to hit, in either
      // position of the switch: its knob stands out over the menu's padding.
      const leftAtTheEdge = () =>
        teacher.page.evaluate(() => {
          const menu = document.querySelector("#topdown-menu");
          const box = menu.getBoundingClientRect();
          const found = new Set();
          for (let y = box.top; y < Math.min(box.bottom, innerHeight); y += 2) {
            for (let x = innerWidth - 12; x < innerWidth; x += 1) {
              const hit = document.elementFromPoint(x, y);
              if (hit && menu.contains(hit)) found.add(hit.className || hit.id || hit.tagName);
            }
          }
          return [...found];
        });
      for (const checked of [true, false]) {
        await teacher.page.$eval("#studentTeacherMenuFs", (box, value) => (box.checked = value), checked);
        await new Promise((resolve) => setTimeout(resolve, 400)); // the knob's slide
        assert.deepEqual(await leftAtTheEdge(), [], `the closed menu, the switch ${checked ? "on" : "off"}`);
      }
      await click(teacher.page, ".topdown-menu-chevron");
      await teacher.page.waitForFunction(() => document.querySelector("#topdown-menu").getBoundingClientRect().right <= innerWidth);
      await click(teacher.page, ".sl-menu-close");
      await teacher.page.waitForFunction(() => getComputedStyle(document.querySelector("#topdown-menu")).visibility === "hidden");
      assert.deepEqual(await leftAtTheEdge(), [], "closed again");
      await teacher.page.$eval("#studentTeacherMenuFs", (box) => (box.checked = true));
      await click(teacher.page, ".topdown-menu-chevron");
      const navigated = teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" });
      await click(teacher.page, ".sl-teacher-switch-menu .flipswitch-label");
      await navigated;
      assert.equal(await teacher.page.$(".sl-menu-admin"), null, "the switch leads to the student view");
    } finally {
      await setPreferences(teacher);
      await teacher.page.setViewport(desktop);
    }
  });

  test("pointing at a name marks the kind it opens, and pointing at that kind marks the name", async () => {
    await open(teacher, exercise);
    const marked = () =>
      teacher.page.evaluate(() => {
        const row = document.querySelector('[aria-label="Queries (EXE)"]').closest(".sl-nav-row");
        return [...row.querySelectorAll("a")].filter((a) => getComputedStyle(a).textDecorationLine === "underline").map((a) => a.textContent);
      });
    const pointAt = async (text) => {
      const target = await teacher.page.evaluateHandle((wanted) => {
        const row = document.querySelector('[aria-label="Queries (EXE)"]').closest(".sl-nav-row");
        return [...row.querySelectorAll("a")].find((a) => a.textContent === wanted);
      }, text);
      await target.hover();
    };
    await teacher.page.mouse.move(900, 400);
    assert.deepEqual(await marked(), []);
    for (const [text, expected] of [["Queries", ["Queries", "PRES"]], ["PRES", ["Queries", "PRES"]], ["EXE", ["EXE"]]]) {
      await pointAt(text);
      assert.deepEqual(await marked(), expected, `pointing at ${text}`);
    }
    await teacher.page.mouse.move(900, 400);
  });

  test("a kind has the colour of what it is for, readable on a light page and a dark one, also while it is open", async () => {
    const luminance = (color) => {
      const [r, g, b] = color.match(/\d+/g).map((part) => {
        const value = Number(part) / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const seen = [];
    for (const dm of [0, 1]) {
      await setPreferences(teacher, { dm });
      await open(teacher, deck);
      const kinds = await teacher.page.$$eval(".sl-nav-kind", (links) =>
        links.map((a) => ({ kind: a.textContent, background: getComputedStyle(a).backgroundColor, text: getComputedStyle(a).color }))
      );
      for (const { kind, background, text } of kinds) {
        const [light, dark] = [luminance(background), luminance(text)].sort((a, b) => b - a);
        const contrast = (light + 0.05) / (dark + 0.05);
        assert.ok(contrast >= 4.5, `${kind} has a contrast of ${contrast.toFixed(2)}`);
      }
      seen.push(Object.fromEntries(kinds.map(({ kind, background }) => [kind, background])));
      for (const kind of new Set(kinds.map((entry) => entry.kind))) {
        assert.equal(new Set(kinds.filter((entry) => entry.kind === kind).map((entry) => entry.background)).size, 1, `${kind} has one colour`);
      }
    }
    await setPreferences(teacher);
    const [colours] = seen;
    assert.deepEqual(seen[1], colours, "the dark page keeps the colours");
    assert.equal(new Set([colours.TECH, colours.PRES, colours.EXE, colours.HW]).size, 4);
    assert.deepEqual([colours.MTST, colours.STST], [colours.HW, colours.HW], "every other kind has the one remaining colour");
  });

  test("the line over the tree names the folder being read, and a click leads back to its row", async () => {
    await teacher.page.setViewport({ width: 1440, height: 420 });
    try {
      await open(teacher, deck);
      await teacher.page.evaluate(() => (document.querySelector(".sl-tree-scroll").scrollTop = 0));
      assert.equal(await eventually(() => folderLine(teacher), (text) => text === null), null, "nothing is scrolled out");
      const scrollTo = (name) =>
        teacher.page.evaluate((wanted) => {
          const pane = document.querySelector(".sl-tree-scroll");
          const row = [...document.querySelectorAll(".sl-nav-row")].find((candidate) => candidate.querySelector(".sl-nav-name").textContent === wanted);
          pane.scrollTop += row.getBoundingClientRect().top - pane.getBoundingClientRect().top;
        }, name);
      await scrollTo("Panache");
      assert.equal(await eventually(() => folderLine(teacher), (text) => text !== null), `${root} › Second`);

      await click(teacher.page, ".sl-folder-line");
      await eventually(() => folderLine(teacher), (text) => text === null);
      assert.equal(await folderLine(teacher), null, "the line disappears");
      const visible = await teacher.page.evaluate((folderPath) => {
        const pane = document.querySelector(".sl-tree-scroll").getBoundingClientRect();
        const folder = [...document.querySelectorAll(".sidebar-dirlist .folder")].find((candidate) => candidate.dataset.path === folderPath);
        const row = folder.querySelector(":scope > .folder-name").getBoundingClientRect();
        return row.top >= pane.top - 1 && row.bottom <= pane.bottom;
      }, second);
      assert.ok(visible, "the folder's row is in view");

      await scrollTo("test-chapter-10");
      await new Promise((resolve) => setTimeout(resolve, 200));
      assert.equal(await folderLine(teacher), null, "a page of the top folder is in no folder to name");
    } finally {
      await teacher.page.setViewport(desktop);
    }
  });

  test("sidebar controls expose their state and support keyboard dismissal", async () => {
    await open(teacher, deck);
    const shown = await teacher.page.evaluate(() => ({
      burger: {
        tag: document.querySelector(".topbar-burger")?.tagName,
        controls: document.querySelector(".topbar-burger")?.getAttribute("aria-controls"),
        expanded: document.querySelector(".topbar-burger")?.getAttribute("aria-expanded"),
      },
      site: {
        tag: document.querySelector(".sidebar-title-dirlist")?.tagName,
        controls: document.querySelector(".sidebar-title-dirlist")?.getAttribute("aria-controls"),
        expanded: document.querySelector(".sidebar-title-dirlist")?.getAttribute("aria-expanded"),
      },
      home: {
        icon: Boolean(document.querySelector(".topbar-crumb-home a svg")),
        named: Boolean(document.querySelector(".topbar-crumb-home a")?.getAttribute("aria-label")),
        inSidebar: [...document.querySelectorAll("#sidebar > .sidebar-menu a")].length > 0,
      },
      folders: [...document.querySelectorAll(".folder-name")].map((button) => ({
        tag: button.tagName,
        controls: button.getAttribute("aria-controls"),
        expanded: button.getAttribute("aria-expanded"),
        target: Boolean(document.getElementById(button.getAttribute("aria-controls"))),
        inert: document.getElementById(button.getAttribute("aria-controls"))?.inert,
      })),
      resize: {
        role: document.querySelector(".sl-sidebar-resize")?.getAttribute("role"),
        tabindex: document.querySelector(".sl-sidebar-resize")?.getAttribute("tabindex"),
      },
    }));
    assert.deepEqual(shown.burger, { tag: "BUTTON", controls: "sidebar", expanded: "true" });
    assert.equal(shown.site.tag, "BUTTON");
    assert.equal(shown.site.controls, "sidebar-dirlist");
    assert.equal(shown.site.expanded, "true");
    assert.deepEqual(shown.home, { icon: true, named: true, inSidebar: false }, "Home stands in the top bar's path, not in the sidebar");
    assert.ok(shown.folders.length > 0);
    assert.ok(shown.folders.every((folder) => folder.tag === "BUTTON" && folder.target));
    assert.ok(shown.folders.some((folder) => folder.expanded === "false" && folder.inert));
    assert.deepEqual(shown.resize, { role: "separator", tabindex: "0" });

    const collapsedFolder = await teacher.page.$eval(".folder-name[aria-expanded='false']", (button) => button.getAttribute("aria-controls"));
    const canFocusCollapsedItem = await teacher.page.evaluate((id) => {
      const link = document.getElementById(id).querySelector("a");
      link?.focus();
      return document.activeElement === link;
    }, collapsedFolder);
    assert.equal(canFocusCollapsedItem, false, "items in a collapsed folder must be skipped by keyboard focus");
    await teacher.page.$eval(`.folder-name[aria-controls="${collapsedFolder}"]`, (button) => button.click());
    assert.equal(await teacher.page.$eval(`#${collapsedFolder}`, (list) => list.inert), false);
    await teacher.page.$eval(`.folder-name[aria-controls="${collapsedFolder}"]`, (button) => button.click());
    assert.equal(await teacher.page.$eval(`#${collapsedFolder}`, (list) => list.inert), true);

    await teacher.page.$eval(".sl-sidebar-resize", (handle) => {
      handle.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, clientX: 360 }));
    });
    assert.equal(await teacher.page.evaluate(() => document.documentElement.classList.contains("sl-sidebar-resizing")), true);
    assert.equal(await teacher.page.evaluate(() => getComputedStyle(document.querySelector(".sidebar-title-dirlist")).userSelect), "none");
    await teacher.page.evaluate(() => document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true })));
    assert.equal(await teacher.page.evaluate(() => document.documentElement.classList.contains("sl-sidebar-resizing")), false);

    await teacher.page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await open(teacher, deck);
    await teacher.page.evaluate(() => toggleSidebar());
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(await teacher.page.$eval(".topbar-burger", (button) => button.getAttribute("aria-expanded")), "true");
    await teacher.page.keyboard.press("Escape");
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal(await teacher.page.$eval(".topbar-burger", (button) => button.getAttribute("aria-expanded")), "false");
    assert.equal(await teacher.page.evaluate(() => document.activeElement?.classList.contains("topbar-burger")), true);

    await teacher.page.evaluate(() => toggleSidebar());
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.match(await teacher.page.$eval("#sidebar", (sidebar) => getComputedStyle(sidebar).backgroundColor), /^rgb\(/, "the drawer is opaque");
    await teacher.page.setViewport(desktop);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const desktopAfterSwitch = await teacher.page.evaluate(() => {
      const sidebar = document.querySelector("#sidebar");
      return {
        width: sidebar.getBoundingClientRect().width,
        maxWidth: sidebar.style.maxWidth,
        widthReveal: sidebar.classList.contains("width-reveal"),
        expanded: document.querySelector(".topbar-burger")?.getAttribute("aria-expanded"),
      };
    });
    assert.ok(desktopAfterSwitch.width > 0, "the sidebar should remain visible after switching to desktop");
    assert.equal(desktopAfterSwitch.maxWidth, "");
    assert.equal(desktopAfterSwitch.widthReveal, false);
    assert.equal(desktopAfterSwitch.expanded, "true");
  });

  test("at 1440px the Content list stands at the right of the text and scrolls on its own", async () => {
    await teacher.page.setViewport({ width: 1440, height: 600 });
    try {
      await open(teacher, manyHeadings);
      const measured = await teacher.page.evaluate(() => {
        const pane = document.querySelector(".sl-content-pane");
        const list = pane.querySelector(".sidebar-anchors");
        for (let i = 0; i < 80; i++) list.append(Object.assign(document.createElement("a"), { textContent: `heading ${i}` }));
        list.scrollTop = 100;
        const box = pane.getBoundingClientRect();
        const content = document.querySelector("#markdown-content");
        const text = content.getBoundingClientRect().right - parseFloat(getComputedStyle(content).paddingRight);
        return {
          besideText: box.left >= text - 1,
          atRight: Math.round(document.documentElement.clientWidth - box.right),
          top: box.top,
          inView: box.bottom <= innerHeight + 1,
          listScroll: list.scrollTop,
          page: scrollY,
          sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          button: getComputedStyle(document.querySelector(".sl-content-button")).display,
          inSidebar: document.querySelector("#sidebar .sl-content-pane") !== null,
        };
      });
      assert.deepEqual(measured, { besideText: true, atRight: 0, top: 50, inView: true, listScroll: 100, page: 0, sideways: 0, button: "none", inSidebar: false });
    } finally {
      await teacher.page.setViewport(desktop);
    }
  });

  test("at 390px the top bar's Content button opens the list, and an entry, a click elsewhere and Escape close it", async () => {
    await teacher.page.setViewport({ width: 390, height: 600, isMobile: true, hasTouch: true });
    try {
      await open(teacher, manyHeadings);
      const shown = () =>
        teacher.page.evaluate(() => [
          getComputedStyle(document.querySelector(".sl-content-pane")).display !== "none",
          document.querySelector(".sl-content-button").getAttribute("aria-expanded"),
        ]);
      assert.deepEqual(await shown(), [false, "false"]);
      await click(teacher.page, ".sl-content-button");
      assert.deepEqual(await shown(), [true, "true"]);
      const box = await teacher.page.$eval(".sl-content-pane", (pane) => pane.getBoundingClientRect().toJSON());
      assert.ok(box.left >= 0 && box.right <= 390 && box.top >= 50 && box.bottom <= 600, `the panel is in the window: ${JSON.stringify(box)}`);
      await teacher.page.keyboard.press("Escape");
      assert.deepEqual(await shown(), [false, "false"]);
      await click(teacher.page, ".sl-content-button");
      await click(teacher.page, ".sidebar-anchors a:nth-of-type(2)");
      assert.deepEqual(await shown(), [false, "false"], "an entry leads to its heading and closes the panel");
      await click(teacher.page, ".sl-content-button");
      await click(teacher.page, ".topbar-title-name");
      assert.deepEqual(await shown(), [false, "false"], "a click elsewhere closes it");
    } finally {
      await teacher.page.setViewport(desktop);
    }
  });

  // ---- The thumb index and the page's number ----

  const layout = "/md/reader-tests/(03) Layout/(02) Wide things (PRES).md";

  /** The thumb index as shown, or null: each entry's number, name, and whether it is the open one. */
  const thumbIndex = (session) =>
    session.page.evaluate(() => {
      const index = document.querySelector(".sl-thumb");
      if (!index) return null;
      return [...index.querySelectorAll("button")].map((entry) => ({
        number: entry.querySelector("b").textContent,
        short: entry.querySelector("span").textContent,
        name: entry.getAttribute("aria-label"),
        open: entry.getAttribute("aria-current") === "true",
        height: entry.getBoundingClientRect().height,
        colour: getComputedStyle(entry).backgroundColor,
      }));
    });

  test("the thumb index shows the numbered folders beside the open one, the open one set apart", async () => {
    await open(teacher, deck);
    const entries = await thumbIndex(teacher);
    assert.deepEqual(entries.map(({ number, short, name, open }) => [number, short, name, open]), [["02", "SECON", "02 Second", true], ["10", "TENTH", "10 Tenth", false]], "Android has no number and no entry");
    assert.ok(entries[0].height > entries[1].height, "the open one is larger");
    assert.equal(entries[0].colour, entries[1].colour, "the colours repeat after eight");
    const accent = await teacher.page.$eval("#markdown-content .sl-page-number", (number) => getComputedStyle(number).backgroundColor);
    assert.equal(accent, entries[0].colour, "the page's accents have the folder's colour");

    await open(teacher, manyHeadings);
    assert.equal(await thumbIndex(teacher), null, "a page in no numbered folder has no index");
  });

  test("a folder all of whose pages are hidden has no entry in the thumb index", async () => {
    await open(teacher, layout);
    assert.deepEqual((await thumbIndex(teacher)).map((entry) => entry.number), ["03", "04", "05"]);
    await open(student, layout);
    assert.deepEqual((await thumbIndex(student)).map((entry) => entry.number), ["03", "05"]);
  });

  test("an entry of the thumb index opens its folder in the tree and leaves the page", async () => {
    await open(teacher, layout);
    const address = teacher.page.url();
    await click(teacher.page, '.sl-thumb-entry[data-path$="(05) Other"]');
    const { opened, inView } = await teacher.page.evaluate(() => {
      const head = document.querySelector('.folder[data-path$="(05) Other"] > .folder-name');
      const pane = document.querySelector(".sl-tree-scroll").getBoundingClientRect();
      const box = head.getBoundingClientRect();
      return { opened: head.getAttribute("aria-expanded"), inView: box.top >= pane.top - 1 && box.bottom <= pane.bottom + 1 };
    });
    assert.deepEqual([opened, inView, teacher.page.url()], ["true", true, address]);

    // The chosen folder's head looks like the open topic's, in its own colour; one chosen after it takes its place.
    const heads = () =>
      teacher.page.evaluate(() =>
        [...document.querySelectorAll(".sidebar-dirlist .folder[data-sl-topic]")].map((folder) => {
          const head = folder.querySelector(":scope > .folder-name");
          const entry = document.querySelector(`.sl-thumb-entry[data-path="${CSS.escape(folder.dataset.path)}"]`);
          return [head.querySelector(".sl-nav-topic").textContent, head.getBoundingClientRect().height >= 60, getComputedStyle(head).backgroundColor === getComputedStyle(entry).backgroundColor];
        })
      );
    assert.deepEqual(await heads(), [["03", true, true], ["05", true, true]]);
    await click(teacher.page, '.sl-thumb-entry[data-path$="(04) Teachers"]');
    assert.deepEqual(await heads(), [["03", true, true], ["04", true, true]]);
    await click(teacher.page, '.sl-thumb-entry[data-path$="(03) Layout"]');
    assert.deepEqual(await heads(), [["03", true, true]], "back at the open topic, which keeps its head");
  });

  test("a page of a numbered unit in a numbered folder carries its number, another none", async () => {
    const numbers = () =>
      teacher.page.evaluate(() => ({
        bar: document.querySelector("#topbar .topbar-number")?.textContent ?? null,
        head: document.querySelector("#markdown-content .sl-page-number")?.textContent ?? null,
        kind: document.querySelector("#markdown-content .sl-page-head .sl-kind")?.textContent ?? null,
      }));
    await open(teacher, exercise);
    assert.deepEqual(await numbers(), { bar: "2.02", head: "2.02", kind: "EXE" });
    for (const page of [`/md/${second}/Notes.md`, `/md/${root}/Android/Overview.md`, manyHeadings]) {
      await open(teacher, page);
      assert.deepEqual(await numbers(), { bar: null, head: null, kind: null }, page);
    }
  });

  test("every button of the top bar has a name and a tooltip, and all have one look", async () => {
    for (const session of [teacher, student]) {
      await session.page.setViewport({ width: 1100, height: 850 });
      await open(session, deck);
      const buttons = await session.page.$$eval(".topbar-burger, .topbar-menu > .sl-button", (all) =>
        all.map((button) => ({ name: button.getAttribute("aria-label"), title: button.title, look: [getComputedStyle(button).backgroundColor, getComputedStyle(button).color, getComputedStyle(button).borderTopColor].join(" ") }))
      );
      assert.ok(buttons.length >= 4);
      assert.deepEqual(buttons.filter(({ name, title }) => !name || !title), []);
      assert.equal(new Set(buttons.map(({ look }) => look)).size, 1, JSON.stringify(buttons));
      await session.page.setViewport(desktop);
    }
  });

  // ---- The sidebar as a drawer ----

  test("at 820px the drawer dims the page and holds it, and a tap beside it closes it and follows no link", async () => {
    await teacher.page.setViewport({ width: 820, height: 900, isMobile: true, hasTouch: true });
    try {
      await open(teacher, layout);
      const address = teacher.page.url();
      const state = () =>
        teacher.page.evaluate(() => ({
          open: document.querySelector("#sidebar").classList.contains("width-reveal"),
          dimmed: getComputedStyle(document.querySelector(".sl-scrim")).display !== "none",
          inert: ["#markdown-content", "#topbar"].map((selector) => document.querySelector(selector).inert),
          focus: document.activeElement.id || document.activeElement.className,
        }));
      await click(teacher.page, ".topbar-burger");
      await new Promise((resolve) => setTimeout(resolve, 400));
      assert.deepEqual(await state(), { open: true, dimmed: true, inert: [true, true], focus: "searchField" });
      const box = await teacher.page.$eval("#sidebar", (sidebar) => sidebar.getBoundingClientRect().toJSON());
      assert.deepEqual([box.left, box.top, box.bottom], [0, 0, 900], "from the left edge over the whole height");

      await teacher.page.mouse.move(700, 500);
      await teacher.page.mouse.wheel({ deltaY: 400 });
      await new Promise((resolve) => setTimeout(resolve, 300));
      assert.equal(await teacher.page.evaluate(() => scrollY), 0, "the page behind does not scroll");

      // On the page's first link, wherever the page has one beside the drawer.
      await teacher.page.touchscreen.tap(700, 25);
      const closed = await eventually(state, (now) => !now.open);
      assert.deepEqual([closed.open, closed.dimmed, closed.inert], [false, false, [false, false]]);
      assert.match(closed.focus, /topbar-burger/);
      assert.equal(teacher.page.url(), address);
      assert.equal(await teacher.page.$eval("#topdown-menu", (menu) => menu.classList.contains("width-reveal")), false, "the tap reached no button");

      await click(teacher.page, ".topbar-burger");
      const navigated = teacher.page.waitForNavigation({ waitUntil: "domcontentloaded" });
      await click(teacher.page, '.sl-nav-kind[aria-label="Exercise (EXE)"]');
      await navigated;
      assert.equal(await teacher.page.$eval("#sidebar", (sidebar) => sidebar.classList.contains("width-reveal")), false, "following a link leaves no drawer");
    } finally {
      await teacher.page.setViewport(desktop);
    }
  });

  test("a page's end names the pages before and after it in the tree's order, and without the exam module the sidebar has no tabs of a course", async () => {
    const pager = async (page) => {
      await open(teacher, page);
      return teacher.page.evaluate(() => ({
        links: ["before", "after"].map((side) => document.querySelector(`.sl-pager .sl-pager-${side}`)).map((a) => (a ? [decodeURIComponent(a.getAttribute("href")), a.querySelector("small").textContent] : null)),
        guide: document.querySelectorAll(".sl-tabs, .sl-guide-head, .sl-guide-courses, .sl-material, #slGuideLine, html[data-sl-course], html[data-sl-material], html[data-sl-folder-topic]").length,
      }));
    };
    const folder = await (async () => {
      await open(teacher, deck);
      return folderOf(teacher, second);
    })();
    const inOrder = folder.rows.flatMap((row) => (row.kinds.length > 0 ? row.kinds : [row.name]).map(({ to }) => to));
    const at = inOrder.indexOf(deck);
    const { links, guide } = await pager(deck);
    assert.deepEqual(links.map((link) => link?.[0]), [inOrder[at - 1], inOrder[at + 1]]);
    assert.deepEqual(links.map((link) => link[1]), ["before in the folder Second", "next in the folder Second"]);
    assert.equal(guide, 0);
    assert.equal((await pager(inOrder[0])).links[0], null);
    assert.equal((await pager(inOrder.at(-1))).links[1], null);
    assert.equal(await teacher.page.evaluate(async (url) => new DOMParser().parseFromString(await (await fetch(url)).text(), "text/html").querySelectorAll(".sl-pager").length, modulePage), 0, "no page of the corpus, no pages beside it");
  });

  test("on a page without a Content list the tree takes the whole height", async () => {
    await open(teacher, modulePage);
    const { gap, pane } = await teacher.page.evaluate(() => ({
      gap: document.querySelector("#sidebar").getBoundingClientRect().bottom - document.querySelector(".sl-tree-scroll").getBoundingClientRect().bottom,
      pane: document.querySelector(".sl-content-pane"),
    }));
    assert.equal(pane, null);
    assert.ok(Math.abs(gap) <= 1, `the tree ends ${gap}px above the sidebar's end`);
  });
});
