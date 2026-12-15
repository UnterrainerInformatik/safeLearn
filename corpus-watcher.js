/**
 * Watches the corpus and rescans it on every change (`NEXT_AUTOSCAN`).
 *
 * The failures of an automatic rescan end here (`corpus-index`): nobody awaits
 * a scan an event started, so one that rejects would end the process, and so
 * would an `error` event of the watcher without a listener. Both are logged
 * instead, and the next change scans again.
 */

import chokidar from "chokidar";

import { isUnfinishedUpload } from "./obsidian.js";

/**
 * Starts watching `dir`. Each change below it runs `scan`, and the difference
 * the scan resolves to is handed to `onDiff`. Returns the chokidar watcher.
 */
export function watchCorpus(dir, scan, onDiff) {
  const watcher = chokidar.watch(dir, {
    ignoreInitial: true,
    persistent: true,
    depth: 99,
    ignored: (filePath) => isUnfinishedUpload(filePath),
  });
  watcher.on("all", async (event, pathChanged) => {
    console.log(`[Watcher] Detected ${event} in ${pathChanged}. Triggering scanFiles...`);
    try {
      const diff = await scan();
      console.log("File changes:", diff);
      onDiff(diff);
    } catch (error) {
      console.error("[Watcher] The rescan failed; the next change triggers another one.", error);
    }
  });
  watcher.on("error", (error) => {
    console.error("[Watcher] Watching the corpus reported an error.", error);
  });
  return watcher;
}
