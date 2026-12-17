Source: AI/open-proposals.md ("Der Watcher verliert Ordner, wenn viele Dateien auf einmal umziehen")

## Why

On 2026-12-16 the move of 188 pages into topic folders on htl.dev left the watcher deaf in parts of the corpus: chokidar 4.0.3 reported `unlinkDir` for six folders that exist and stopped watching them, and in two more folders watches for some files were missing. The index stayed right, since every scan reads the disk, but a later change in such a folder triggers no rescan until something changes elsewhere or the container restarts. The same move ran a full scan per event: over 400 scans and 66,000 log lines in one minute.

Replaying that move on a copy of the share with the real watcher and scan reproduces both: 380–412 scans, and 16 pages of `POSE 3/(02) Java` that the watcher afterwards does not know. chokidar's own bookkeeping of a directory goes wrong under a flood of events, so the application cannot rely on it staying complete.

## What Changes

- Changes are collected: a rescan starts once the corpus has been quiet for a moment, or after a few seconds of continuous change, and never two at once. A change during a scan leads to exactly one more scan after it.
- After every rescan the watcher is checked against the disk. If a folder or file on disk is not watched, the watcher is set up anew and the corpus scanned once more.
- Every ten minutes the same check and a rescan run on their own, as a safety net for what no event reported.
- The log says one line per burst of changes and one per scan, not one per event.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `corpus-index`: automatic rescanning collects changes, repairs a watcher that lost part of the corpus, and has a periodic safety net.

## Impact

- `corpus-watcher.js` (rewritten), `app.js` (call site), `test/corpus-watcher.test.js`.
- No new dependency; chokidar stays at 4.0.3.
- A change in the corpus reaches readers about half a second later than today.
