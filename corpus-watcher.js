/**
 * Watches the corpus and rescans it after changes (`NEXT_AUTOSCAN`).
 *
 * Changes are collected into bursts (`corpus-index`): a scan starts once the
 * corpus has been quiet for `quietMs`, at the latest `maxWaitMs` after the
 * first change of a burst, and never beside another one. Moving many pages at
 * once used to run one full scan per event.
 *
 * chokidar's bookkeeping of a directory can go wrong under such a flood: it
 * stops watching folders and files that exist. So after every scan the watcher
 * is compared with the disk, and on a gap it is set up anew and the corpus
 * scanned once more. A timer runs the same scan and check every `safetyNetMs`
 * for what no event reported.
 *
 * The failures of an automatic rescan end here: nobody awaits a scan an event
 * started, so one that rejects would end the process, and so would an `error`
 * event of the watcher without a listener. Both are logged instead, and the
 * next change scans again.
 */

import fs from "node:fs";
import path from "node:path";

import chokidar from "chokidar";

import { isUnfinishedUpload } from "./obsidian.js";

const DEFAULTS = { quietMs: 500, maxWaitMs: 5000, safetyNetMs: 10 * 60 * 1000 };

/**
 * The paths below `dir` that exist on disk but that `watched` (chokidar's
 * `getWatched()`) does not know: folders without an entry, and entries
 * missing from their folder's list. Unfinished uploads are left out, as the
 * watcher leaves them out.
 */
export function unwatchedPaths(dir, watched) {
  const gaps = [];
  function walk(d) {
    let entries;
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return; // gone while we looked: nothing to watch there
    }
    const known = watched[d];
    if (!known) gaps.push(d);
    for (const entry of entries) {
      if (isUnfinishedUpload(entry.name)) continue;
      const p = path.join(d, entry.name);
      if (known && !known.includes(entry.name)) gaps.push(p);
      if (entry.isDirectory()) walk(p);
    }
  }
  walk(dir);
  return gaps;
}

/**
 * Starts watching `dir`. After a burst of changes below it, `scan` runs and
 * the difference it resolves to is handed to `onDiff`.
 *
 * Returns a handle: `ready` resolves once the first watcher reports ready,
 * `close()` stops watching and the timer, `check()` runs the safety-net scan
 * and comparison at once, and `watcher` is the current chokidar instance
 * (it changes on a repair).
 */
export function watchCorpus(dir, scan, onDiff, options = {}) {
  const { quietMs, maxWaitMs, safetyNetMs } = { ...DEFAULTS, ...options };
  const root = path.resolve(dir);

  let watcher = null;
  let settleReady = () => {};
  let closed = false;

  // The burst being collected.
  let pending = 0;
  let quietTimer = null;
  let capTimer = null;

  // The queue: one scan at a time, one more for whatever arrived meanwhile.
  let running = null;
  let again = false;

  function onEvent(event, changedPath) {
    if (closed) return;
    if (pending === 0) {
      console.log(`[Watcher] Changes detected (first: ${event} ${changedPath}).`);
      capTimer = setTimeout(flush, maxWaitMs);
    }
    pending++;
    clearTimeout(quietTimer);
    quietTimer = setTimeout(flush, quietMs);
  }

  function flush() {
    clearTimeout(quietTimer);
    clearTimeout(capTimer);
    quietTimer = capTimer = null;
    const events = pending;
    pending = 0;
    if (events > 0) request(`${events} change(s)`);
  }

  /** Runs a scan now, or once the running one ends. */
  function request(reason) {
    if (closed) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      let next = reason;
      try {
        do {
          again = false;
          await scanOnce(next);
          next = "changes during the last scan";
        } while (again && !closed);
      } catch (error) {
        console.error("[Watcher] Checking the watcher failed; the next change tries again.", error);
      } finally {
        running = null;
      }
    })();
    return running;
  }

  async function scanOnce(reason, mayRepair = true) {
    try {
      const diff = await scan();
      console.log(
        `[Watcher] Rescanned for ${reason}: ${diff.added.length} added, ${diff.removed.length} removed, ${diff.modified.length} modified.`
      );
      onDiff(diff);
    } catch (error) {
      console.error("[Watcher] The rescan failed; the next change triggers another one.", error);
    }
    if (closed) return;
    const gaps = unwatchedPaths(root, watcher.getWatched());
    if (gaps.length === 0) return;
    if (!mayRepair) {
      console.error(
        `[Watcher] ${gaps.length} path(s) on disk are still not watched after watching anew (first: ${gaps[0]}); the next scan checks again.`
      );
      return;
    }
    console.warn(
      `[Watcher] ${gaps.length} path(s) on disk were not watched (first: ${gaps[0]}); watching the corpus anew.`
    );
    await rearm();
    if (!closed) await scanOnce("watching anew", false);
  }

  function start() {
    const fresh = chokidar.watch(root, {
      ignoreInitial: true,
      persistent: true,
      depth: 99,
      ignored: (filePath) => isUnfinishedUpload(filePath),
    });
    fresh.on("all", onEvent);
    fresh.on("error", (error) => {
      console.error("[Watcher] Watching the corpus reported an error.", error);
    });
    watcher = fresh;
    return new Promise((resolve) => {
      // A watcher closed before it reports ready never does: close() settles it instead.
      settleReady = resolve;
      fresh.once("ready", resolve);
    });
  }

  async function rearm() {
    const old = watcher;
    const ready = start();
    await old.close().catch((error) => console.error("[Watcher] Closing the old watcher failed.", error));
    await ready;
  }

  const ready = start();
  const safetyNet = setInterval(() => request("the safety net"), safetyNetMs);
  safetyNet.unref?.();

  return {
    ready,
    get watcher() {
      return watcher;
    },
    check: () => request("the safety net"),
    async close() {
      closed = true;
      clearInterval(safetyNet);
      clearTimeout(quietTimer);
      clearTimeout(capTimer);
      await watcher.close();
      settleReady();
      await running;
    },
  };
}
