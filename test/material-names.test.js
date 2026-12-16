/**
 * How a page's and a folder's name is read (`material-names`): position, name
 * and kind, the order of a folder's entries, and the pages that form one unit.
 *
 * No browser, no login, no server: `material-names.js` is called directly.
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { compareCorpusFiles, compareFolderNames, compareKinds, comparePageNames, groupUnits, parseFolderName, parsePageName } from "../material-names.js";

describe("a page's name", () => {
  for (const [fileName, position, name, kind] of [
    ["(04) State Hoisting (EXE).md", 4, "State Hoisting", "EXE"],
    ["Change Log.md", null, "Change Log", null],
    ["REST (Gruppe A) (STST).md", null, "REST (Gruppe A)", "STST"],
    ["ViewModel (old).md", null, "ViewModel (old)", null],
    ["Learning Route (Test).md", null, "Learning Route (Test)", null],
    ["Trip (WMC LANDH).md", null, "Trip (WMC LANDH)", null],
    ["(01).md", null, "(01)", null],
    ["(PRES).md", null, "(PRES)", null],
    ["(01) (PRES).md", null, "(01) (PRES)", null],
    ["(1234) Year.md", null, "(1234) Year", null],
    ["(01)Tight.md", null, "(01)Tight", null],
    ["Tight(EXE).md", null, "Tight(EXE)", null],
    ["One letter (A).md", null, "One letter (A)", null],
    ["Seven (LETTERS).md", null, "Seven (LETTERS)", null],
    ["JPA (04) Queries (PRES).md", null, "JPA (04) Queries", "PRES"],
    ["(2) Kotlin 2.0 (TECH).md", 2, "Kotlin 2.0", "TECH"],
  ]) {
    test(`${fileName} is ${position ?? "no position"}, "${name}", ${kind ?? "no kind"}`, () => {
      const parsed = parsePageName(fileName);
      assert.deepEqual({ position: parsed.position, name: parsed.name, kind: parsed.kind }, { position, name, kind });
    });
  }

  test("a position keeps its digits as written", () => {
    assert.equal(parsePageName("(04) State Hoisting.md").positionText, "04");
    assert.equal(parsePageName("(4) State Hoisting.md").positionText, "4");
  });
});

describe("a folder's name", () => {
  for (const [folder, position, name] of [
    ["(02) JPA", 2, "JPA"],
    ["diploma-examination (DE)", null, "diploma-examination (DE)"],
    ["(01)", null, "(01)"],
  ]) {
    test(`${folder} is ${position ?? "no position"}, "${name}", and has no kind`, () => {
      const parsed = parseFolderName(folder);
      assert.deepEqual({ position: parsed.position, name: parsed.name, kind: parsed.kind }, { position, name, kind: null });
    });
  }
});

describe("the order of a folder's entries", () => {
  test("positions are numbers", () => {
    assert.deepEqual(["(10) Regular Expressions.md", "(2) Essentials.md", "(1) Foundations.md"].sort(comparePageNames), [
      "(1) Foundations.md",
      "(2) Essentials.md",
      "(10) Regular Expressions.md",
    ]);
  });

  test("equal positions go by name, without regard to case and accents", () => {
    assert.deepEqual(["(02) zebra.md", "(2) Äpfel.md", "(02) birne.md"].sort(comparePageNames), ["(2) Äpfel.md", "(02) birne.md", "(02) zebra.md"]);
  });

  test("entries with a position stand before those without", () => {
    assert.deepEqual(["Android", "(02) JPA", "(01) Quarkus"].sort(compareFolderNames), ["(01) Quarkus", "(02) JPA", "Android"]);
  });

  test("a folder's subfolders stand before its pages, also before one with a position", () => {
    const file = (path) => ({ path, folderArray: path.split("/").slice(0, -1), fileName: path.split("/").pop() });
    const sorted = ["A/(01) First.md", "top.md", "A/Sub/x.md", "A/(01) Sub/y.md"].map(file).sort(compareCorpusFiles);
    assert.deepEqual(sorted.map((entry) => entry.path), ["A/(01) Sub/y.md", "A/Sub/x.md", "A/(01) First.md", "top.md"]);
  });

  test("without positions the order is that of the whole names, as before", () => {
    const names = ["Foo Bar.md", "Foo.md", "foo (EXE).md", "Über.md", "b - c.md", "B (old).md", "a.md", "_x.md"];
    const before = [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    assert.deepEqual([...names].sort(comparePageNames), before);
  });

  test("kinds go PRES, TECH, EXE, then by alphabet", () => {
    assert.deepEqual(["STST", "EXE", "HW", "PRES", "MTST", "TECH"].sort(compareKinds), ["PRES", "TECH", "EXE", "HW", "MTST", "STST"]);
  });
});

describe("units", () => {
  /** The units of a folder holding `names`, each as `position name: KIND=file …`. */
  const units = (...names) =>
    groupUnits([...names].sort(comparePageNames).map((fileName) => ({ fileName }))).map((unit) => ({
      position: unit.positionText,
      name: unit.name,
      pages: unit.pages.map(({ page, kind }) => [kind, page.fileName]),
    }));

  test("a deck and its exercise are one unit, the deck its main page", () => {
    assert.deepEqual(units("(04) State Hoisting (EXE).md", "(04) State Hoisting (PRES).md"), [
      { position: "04", name: "State Hoisting", pages: [["PRES", "(04) State Hoisting (PRES).md"], ["EXE", "(04) State Hoisting (EXE).md"]] },
    ]);
  });

  test("without a presentation the first kind in the order is the main page", () => {
    const [unit, ...rest] = units("(05) Panache (HW).md", "(05) Panache (EXE).md", "(05) Panache (TECH).md");
    assert.equal(rest.length, 0);
    assert.deepEqual(unit.pages.map(([kind]) => kind), ["TECH", "EXE", "HW"]);
  });

  test("a page without a kind takes the PRES place beside one with a kind", () => {
    assert.deepEqual(units("Basics.md", "Basics (EXE).md"), [{ position: null, name: "Basics", pages: [["PRES", "Basics.md"], ["EXE", "Basics (EXE).md"]] }]);
  });

  test("a page without a kind beside a PRES page is a unit of its own, directly after", () => {
    assert.deepEqual(units("Basics.md", "Basics (EXE).md", "Basics (PRES).md", "Zoo.md").map((unit) => unit.pages), [
      [["PRES", "Basics (PRES).md"], ["EXE", "Basics (EXE).md"]],
      [[null, "Basics.md"]],
      [[null, "Zoo.md"]],
    ]);
  });

  test("the same name under another position, or in another case, is another unit", () => {
    assert.equal(units("(01) Basics (PRES).md", "(02) Basics (EXE).md").length, 2);
    assert.equal(units("Basics (PRES).md", "basics (EXE).md").length, 2);
  });

  test("no page is lost when a position is written two ways", () => {
    const found = units("(1) Basics.md", "(01) Basics.md", "(001) Basics (EXE).md");
    assert.equal(found.flatMap((unit) => unit.pages).length, 3);
  });
});
