## Context

`corpus-watcher.js` wraps chokidar 4.0.3 and runs `scanFiles` for every event. A replay of the 2026-12-16 move (188 renames into new topic folders, real share copy, real `scanFiles`, script in the session scratchpad) showed 380–412 scans and 16 files of `POSE 3/(02) Java` missing from `getWatched()` afterwards. The `unlinkDir` for existing folders seen on htl.dev did not reproduce locally, but its likely source is the same: chokidar re-reads a directory after a change and removes every child it knew before and does not see in the new listing (`_handleRead` → `_remove`, which closes the child's watches). With hundreds of events and a scan blocking the event loop after each, those listings and the bookkeeping race each other.

## Goals / Non-Goals

**Goals:** one scan per burst of changes; a watcher that lost part of the corpus is noticed and repaired without a restart; a change no event reported is picked up within minutes.

**Non-Goals:** fixing or replacing chokidar; a faster scan; polling mode.

## Decisions

**D1 - Changes are collected before a scan.** A scan starts 500 ms after the last event, and at the latest 5 s after the first event of a burst. One scan runs at a time; events during a scan mark the burst as dirty and lead to exactly one more scan after it. The scan's difference is handed on as today.
*Alternative:* a throttle (at most one scan per n seconds). Rejected: it still scans mid-move and needs a trailing scan anyway.

**D2 - After each scan the watcher is checked against the disk.** The check walks the corpus (skipping unfinished uploads, as the watcher does) and compares every directory and its entries with `getWatched()`. If anything on disk is unknown to the watcher, the watcher is closed and a new one created with the same options, and once it is ready the corpus is scanned once more. The walk costs a few milliseconds for 87 folders and 978 files.
*Alternative:* re-add only the lost folder with `add()`. Rejected: chokidar keeps internal state per path (closers, throttles), and re-adding into a watcher whose state is already wrong is the case we cannot test; a new watcher is the state we know.
*Alternative:* react only to `unlinkDir` of an existing folder. Rejected: the missing file watches come without such an event.

**D3 - A safety net every ten minutes.** A timer runs the scan and the check of D2 every ten minutes, through the same queue as D1, so it never runs beside an event-driven scan. The timer does not keep the process alive. A scan without changes costs ~80 ms.

**D4 - One log line per burst, not per event.** At the start of a burst: `[Watcher] Changes detected (first: <path>)`; per scan: the number of events it covers and the counts of added, removed and modified pages; a repair: `[Watcher] <n> paths on disk were not watched; watching the corpus anew`. The full lists of a difference are no longer logged.

**D5 - `watchCorpus` returns a handle, not the chokidar watcher.** `{ ready, close(), check() }` plus the current chokidar instance for tests, since the instance changes on a repair. `app.js` ignores the return value today. Intervals are options with the defaults above, so the test can shorten them.

## Risks / Trade-offs

- [A change reaches readers ~0.5 s later] → Acceptable; the reload is broadcast by SSE anyway.
- [A burst that never ends would delay the scan forever] → The 5 s cap of D1.
- [A repair that keeps finding gaps loops] → A repair is done at most once per scan; a check after the repair's own scan that still finds gaps is logged and left for the next burst or the safety net.
- [Events lost while the new watcher starts] → The scan after the repair reads the disk, so nothing is missed in the index; only its watch state is new.
