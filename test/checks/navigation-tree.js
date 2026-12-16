/**
 * The rows of the navigation tree (`page-navigation`): one row per unit with
 * its kinds as links, folders with the number of their pages, long names, the
 * line naming the folder being read, and the two panes of the sidebar.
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
    assert.equal(forTeacher.count, 13, "pages in a subfolder count, and the teachers' page does for a teacher");
    assert.equal(all.count, 16);

    await open(student, deck);
    const forStudent = await folderOf(student, second);
    assert.equal(forStudent.count, 12, "the teachers' page does not count for a student");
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

  test("the line over the tree names the folder being read, and a click leads back to its row", async () => {
    await teacher.page.setViewport({ width: 1440, height: 420 });
    try {
      await open(teacher, deck);
      assert.equal(await folderLine(teacher), null, "nothing is scrolled out yet");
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

  for (const [what, viewport] of [
    ["1440px", { width: 1440, height: 600 }],
    ["390px", { width: 390, height: 600, isMobile: true, hasTouch: true }],
  ]) {
    test(`at ${what} the Content list stays in view below the tree and scrolls on its own`, async () => {
      await teacher.page.setViewport(viewport);
      try {
        await open(teacher, manyHeadings);
        if (viewport.isMobile) {
          await teacher.page.evaluate(() => toggleSidebar());
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
        const measured = await teacher.page.evaluate(() => {
          const sidebar = document.querySelector("#sidebar").getBoundingClientRect();
          const tree = document.querySelector(".sl-tree-scroll");
          const pane = document.querySelector(".sl-content-pane");
          const list = pane.querySelector(".sidebar-anchors");
          const natural = pane.getBoundingClientRect().height;
          for (let i = 0; i < 80; i++) list.append(document.createElement("br"), `heading ${i}`);
          tree.scrollTop = 40;
          list.scrollTop = 100;
          const box = pane.getBoundingClientRect();
          return {
            natural,
            sidebar: sidebar.height,
            grown: box.height,
            inView: box.bottom <= sidebar.bottom + 1 && box.top >= tree.getBoundingClientRect().bottom - 1,
            treeScroll: tree.scrollTop,
            listScroll: list.scrollTop,
            treeLonger: tree.scrollHeight > tree.clientHeight,
            column: document.querySelector("#sidebar").scrollTop,
          };
        });
        assert.ok(measured.treeLonger, "the tree should be longer than its pane here");
        assert.ok(measured.natural <= measured.sidebar * 0.4 + 1);
        assert.ok(Math.abs(measured.grown - measured.sidebar * 0.4) <= 1, `a long list takes 40 % of ${measured.sidebar}px, but is ${measured.grown}px high`);
        assert.ok(measured.inView, "the Content list is below the tree and in view");
        assert.deepEqual([measured.treeScroll, measured.listScroll, measured.column], [40, 100, 0], "each part keeps its own place");
      } finally {
        await teacher.page.setViewport(desktop);
      }
    });
  }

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
