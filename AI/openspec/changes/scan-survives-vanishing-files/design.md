## Context

See proposal.md for the motivation. The code as it stands:

- `scanFiles` (`obsidian.js`) walks the corpus twice and then reads. `snapshotDir` collects modification times, `scanFilesInternal` fills the link and attachment maps, and a `Promise.all` over `readCorpusFile` reads new and changed files.
- `snapshotDir` has no error handling. `scanFilesInternal` catches per entry, so a vanished subfolder is already harmless there. One rejected read rejects the whole `Promise.all`.
- The watcher in `app.js` awaits `scanFiles` in an async listener without a `catch`, so the rejection is unhandled and ends the process. It also has no `error` listener, and an `EventEmitter` throws on an `error` event nobody listens to.
- The snapshot is stored synchronously before the first `await`. Scans started in quick succession therefore each report their own difference, not the same one twice.

## Goals / Non-Goals

**Goals:**
- Every way a file can vanish between two steps of a scan ends in the same state.
- The races are tested deterministically, without timing.

**Non-Goals:**
- Merging or serializing overlapping scans. The watcher still starts one scan per event.
- A process-wide `unhandledRejection` handler. It would hide faults elsewhere.
- Other sync tools' temp files. Only Nextcloud's server-side pattern was observed.
- Changing the startup scan when the corpus root is missing. It still fails as it does today.

## Decisions

### D1: Failures are handled per entry, inside the scan

`snapshotDir` guards each entry the way `scanFilesInternal` already does, and each read in the `Promise.all` catches its own failure and yields nothing for that file. Listing the corpus root is not guarded: it happens before any state is reset, so a failure there leaves the last index untouched and reaches the caller.

*Alternative:* only catch in the watcher. The process would survive, but the failure comes after the maps were reset, so the navigation tree would stay empty until the next change.

### D2: Every read failure leaves the file out, not only `ENOENT`

A file that fails with `EACCES` or `EIO` would otherwise still empty the tree for everyone. Leaving a file out fails closed: it is not listed, and an attachment only it references counts as unreferenced. `ENOENT` is logged as one plain line, anything else with its reason.

### D3: The snapshot is corrected after the reads

The snapshot is still stored before the first `await` (see Context). After the reads, every path in this scan's snapshot without an index entry is removed from the snapshot, from `mdFilesDir` and `mdFilesMap`, and from `added` and `modified`; if the previous snapshot held it, it joins `removed`. This one step also covers a file that vanished between the two walks. Because the snapshot no longer holds the file, its return is reported as added.

*Alternative:* compute the difference after the reads. Overlapping scans would then compare against the same older snapshot and broadcast the same reload repeatedly.

### D4: The watcher becomes a module

`corpus-watcher.js` exports a function that takes the folder, the scan and a callback for the difference, and returns the chokidar watcher. It owns the `catch` around the scan, the `error` listener and the ignore rule. `app.js` keeps the `NEXT_AUTOSCAN` switch and the decision between a full and a per-file reload.

*Alternative:* keep it inline. It could then only be tested by starting the whole application on the real `md/` folder.

### D5: One predicate for unfinished uploads

A single exported function tests the file name against `/\.ocTransferId\d+\.part$/`. The watcher passes it to chokidar's `ignored`, and both walks skip what it matches. Ignoring only `*.part` would be shorter but would hide legitimate attachments.

## Risks / Trade-offs

- [A move deletes and creates files, so a scan in the middle sees neither] → The creation triggers its own scan, which indexes the file.
- [Overlapping scans can finish out of order, and an older one then overwrites the newer index until the next change] → Exists today and is not made worse. Page requests read the file from disk, so it affects only what is listed.
- [A permanently unreadable file is easy to overlook, since startup no longer fails on it] → Every scan logs its path and reason.
