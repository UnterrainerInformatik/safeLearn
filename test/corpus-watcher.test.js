/**
 * The watcher behind `NEXT_AUTOSCAN` (`corpus-index`), on a temporary folder.
 *
 * Unit-level: the scan is a stand-in that records its calls, so what is checked
 * is which changes run one, how many, and that no failure leaves the watcher.
 * A failure that did would be an unhandled rejection, which fails the running
 * test. The burst intervals are shortened; the rules are the same.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { afterEach, beforeEach, mock, test } from "node:test";

import { unwatchedPaths, watchCorpus } from "../corpus-watcher.js";

const QUIET = 60;
const MAX_WAIT = 600;

let folder;
let handle;
let logged;
let scan;
let diffs;
let events;

const write = (name, text = "text") => writeFileSync(path.join(folder, name), text);

/** Waits until `condition` holds, and fails with `what` when it never does. */
async function until(condition, what, ms = 5000) {
  const deadline = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > deadline) assert.fail(`never happened: ${what}`);
    await delay(20);
  }
}

/** Waits until no scan has started for a while. */
async function settled() {
  let count;
  do {
    count = scan.mock.callCount();
    await delay(QUIET * 5);
  } while (count !== scan.mock.callCount());
}

/** Follows the events of whichever chokidar instance is current. */
function follow(watcher) {
  watcher.on("all", (event, p) => events.push(`${event} ${p}`));
}

beforeEach(async () => {
  logged = [];
  diffs = [];
  events = [];
  for (const method of ["log", "error", "warn"]) {
    mock.method(console, method, (...args) => logged.push(args.map(String).join(" ")));
  }
  folder = mkdtempSync(path.join(os.tmpdir(), "safelearn-watcher-"));
  scan = mock.fn(async () => ({ added: [], removed: [], modified: [] }));
  handle = watchCorpus(folder, () => scan(), (diff) => diffs.push(diff), {
    quietMs: QUIET,
    maxWaitMs: MAX_WAIT,
  });
  await handle.ready;
  follow(handle.watcher);
});

afterEach(async () => {
  await handle.close();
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
  assert.doesNotThrow(() => handle.watcher.emit("error", new Error("EIO on a path")));
  assert.ok(logged.some((line) => line.includes("EIO on a path")));
});

test("an unfinished upload runs no scan, its final name does", async () => {
  const unfinished = "notes.md.ocTransferId123456.part";
  write(unfinished);
  // A second file proves the watcher was reporting by then.
  write("archive.part");
  await until(() => events.some((e) => e.endsWith("archive.part")), "an ordinary .part file was detected");
  await settled();
  assert.ok(!events.some((e) => e.includes("ocTransferId")));
  assert.equal(scan.mock.callCount(), 1);

  renameSync(path.join(folder, unfinished), path.join(folder, "notes.md"));
  await until(() => events.some((e) => e.endsWith("notes.md")), "the finished file was detected");
  await settled();
  assert.ok(!events.some((e) => e.includes("ocTransferId")));
  assert.equal(scan.mock.callCount(), 2);
});

test("many changes at once run few scans", async () => {
  for (let i = 0; i < 50; i++) {
    mkdirSync(path.join(folder, `topic ${i % 5}`), { recursive: true });
    write(path.join(`topic ${i % 5}`, `page ${i}.md`));
  }
  await until(() => scan.mock.callCount() > 0, "a scan ran");
  await settled();
  assert.ok(events.length >= 50, `the watcher reported ${events.length} events`);
  assert.ok(scan.mock.callCount() <= 2, `${scan.mock.callCount()} scans for one burst`);
  assert.equal(logged.filter((line) => line.startsWith("[Watcher] Changes detected")).length, scan.mock.callCount());
});

test("a burst that does not end is scanned after the longest wait", async () => {
  const started = Date.now();
  let i = 0;
  while (scan.mock.callCount() === 0 && Date.now() - started < MAX_WAIT * 3) {
    write(`page ${i++}.md`);
    await delay(QUIET / 3);
  }
  // More than one is fine: a file written during the scan can look unwatched, which scans once more.
  assert.ok(scan.mock.callCount() >= 1, "a scan ran while changes still came in");
});

test("a change during a scan runs exactly one more scan", async () => {
  let release;
  scan.mock.mockImplementation(async () => {
    if (scan.mock.callCount() === 0) await new Promise((resolve) => (release = resolve));
    return { added: [], removed: [], modified: [] };
  });
  write("a.md");
  await until(() => release, "the first scan started");
  write("b.md");
  write("c.md");
  await delay(QUIET * 4);
  assert.equal(scan.mock.callCount(), 1, "no second scan beside the first");
  release();
  await settled();
  assert.equal(scan.mock.callCount(), 2);
});

test("a folder the watcher dropped is watched anew, and changes in it scan again", async () => {
  const topic = path.join(folder, "(02) Java");
  mkdirSync(topic);
  write(path.join("(02) Java", "a.md"));
  await until(() => scan.mock.callCount() > 0, "the new folder was scanned");
  await settled();
  assert.deepEqual(unwatchedPaths(folder, handle.watcher.getWatched()), []);

  // What chokidar did on htl.dev: it stops watching a folder that exists.
  const before = handle.watcher;
  before._remove(folder, "(02) Java", true);
  assert.ok(unwatchedPaths(folder, before.getWatched()).includes(topic));

  const scans = scan.mock.callCount();
  await handle.check();
  assert.notEqual(handle.watcher, before, "the watcher was set up anew");
  assert.deepEqual(unwatchedPaths(folder, handle.watcher.getWatched()), []);
  assert.ok(logged.some((line) => line.includes("were not watched")));
  assert.equal(scan.mock.callCount(), scans + 2, "the check's scan and one after watching anew");

  follow(handle.watcher);
  write(path.join("(02) Java", "b.md"));
  await until(() => scan.mock.callCount() > scans + 2, "a change in the folder scanned again");
});

test("closing while the watcher is set up anew ends", async () => {
  mkdirSync(path.join(folder, "(02) Java"));
  write(path.join("(02) Java", "a.md"));
  await until(() => scan.mock.callCount() > 0, "the new folder was scanned");
  await settled();
  const before = handle.watcher;
  before._remove(folder, "(02) Java", true);

  const checking = handle.check();
  // Close the moment the new watcher exists, before it can report ready.
  while (handle.watcher === before) await new Promise((resolve) => setImmediate(resolve));
  let timer;
  const outcome = await Promise.race([
    Promise.all([handle.close(), checking]).then(() => "closed"),
    new Promise((resolve) => (timer = setTimeout(() => resolve("still waiting"), 3000))),
  ]);
  clearTimeout(timer);
  assert.equal(outcome, "closed");
});

test("the safety net scans without any change", async () => {
  await handle.close();
  handle = watchCorpus(folder, () => scan(), (diff) => diffs.push(diff), {
    quietMs: QUIET,
    maxWaitMs: MAX_WAIT,
    safetyNetMs: 150,
  });
  await handle.ready;
  await until(() => scan.mock.callCount() >= 2, "the safety net scanned twice", 2000);
  assert.ok(logged.some((line) => line.includes("for the safety net")));
});
