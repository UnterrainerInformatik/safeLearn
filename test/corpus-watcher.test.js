/**
 * The watcher behind `NEXT_AUTOSCAN` (`corpus-index`), on a temporary folder.
 *
 * Unit-level: the scan is a stand-in that records its calls, so what is checked
 * is which change runs one and that no failure leaves the watcher. A failure
 * that did would be an unhandled rejection, which fails the running test.
 */

import assert from "node:assert/strict";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { afterEach, beforeEach, mock, test } from "node:test";

import { watchCorpus } from "../corpus-watcher.js";

let folder;
let watcher;
let logged;
let scan;
let diffs;

const write = (name) => writeFileSync(path.join(folder, name), "text");

/** Waits until `condition` holds, and fails with `what` when it never does. */
async function until(condition, what) {
  const deadline = Date.now() + 5000;
  while (!condition()) {
    if (Date.now() > deadline) assert.fail(`never happened: ${what}`);
    await delay(20);
  }
}

const detected = (name) => logged.some((line) => line.startsWith("[Watcher] Detected") && line.includes(name));

beforeEach(async () => {
  logged = [];
  diffs = [];
  for (const method of ["log", "error"]) {
    mock.method(console, method, (...args) => logged.push(args.map(String).join(" ")));
  }
  folder = mkdtempSync(path.join(os.tmpdir(), "safelearn-watcher-"));
  scan = mock.fn(async () => ({ added: [], removed: [], modified: [] }));
  watcher = watchCorpus(folder, () => scan(), (diff) => diffs.push(diff));
  await new Promise((resolve) => watcher.once("ready", resolve));
});

afterEach(async () => {
  await watcher.close();
  mock.restoreAll();
  rmSync(folder, { recursive: true, force: true });
});

test("a change runs a scan and hands over its difference", async () => {
  const difference = { added: ["md/a.md"], removed: [], modified: [] };
  scan.mock.mockImplementation(async () => difference);
  write("a.md");
  await until(() => diffs.length > 0, "the difference was handed over");
  assert.deepEqual(diffs[0], difference);
});

test("a failing scan is logged, and the next change scans again", async () => {
  scan.mock.mockImplementation(async () => {
    throw new Error("the corpus root is away");
  });
  write("a.md");
  await until(() => logged.some((line) => line.includes("the corpus root is away")), "the failure was logged");
  assert.deepEqual(diffs, []);

  scan.mock.mockImplementation(async () => ({ added: ["md/b.md"], removed: [], modified: [] }));
  write("b.md");
  await until(() => diffs.length > 0, "the next change was scanned");
});

test("an error of the watcher is logged and does not throw", () => {
  assert.doesNotThrow(() => watcher.emit("error", new Error("EIO on a path")));
  assert.ok(logged.some((line) => line.includes("EIO on a path")));
});

test("an unfinished upload runs no scan, its final name does", async () => {
  const unfinished = "notes.md.ocTransferId123456.part";
  write(unfinished);
  // A second file proves the watcher was reporting by then.
  write("archive.part");
  await until(() => detected("archive.part"), "an ordinary .part file was detected");
  await delay(200);
  assert.ok(!detected("ocTransferId"));
  assert.equal(scan.mock.callCount(), 1);

  renameSync(path.join(folder, unfinished), path.join(folder, "notes.md"));
  await until(() => detected("notes.md"), "the finished file was detected");
  await delay(200);
  assert.ok(!detected("ocTransferId"));
  assert.equal(scan.mock.callCount(), 2);
});
