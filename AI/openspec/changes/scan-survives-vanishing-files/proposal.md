Source: AI/open-proposals.md — "Absturz, wenn eine Datei während des Scans verschwindet"

## Why

When a corpus file disappears while a scan is running, the scan fails with `ENOENT`, nothing catches the failure, and the Node process exits. On htl.dev this happened once on 2026-12-14 and four times on 2026-12-15, while folders were being tidied up and moved. Docker restarts the process within seconds, but any larger move in Obsidian can trigger it, and during an online test it would be an outage.

## What Changes

- A scan leaves out a file or folder that disappears, or cannot be read, while the scan runs. It logs the path and completes for the rest of the corpus.
- A file left out this way is treated consistently: it is not listed, not resolved as a link target, and not reported as added or modified. The next scan that can read it picks it up.
- A scan that fails as a whole, for example because the corpus folder itself is unavailable for a moment, no longer ends the process when the file watcher started it. The same holds for an error the watcher itself reports. Both are logged, and the next change triggers a new scan.
- Nextcloud's upload temp files (`*.ocTransferId<digits>.part`) no longer trigger a scan and are no longer indexed as attachments.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `corpus-index`: new requirements for a corpus that changes during a scan, for failures of an automatic rescan, and for unfinished uploads.

## Impact

- `obsidian.js`: `scanFiles` and `scanFilesInternal`.
- `app.js`: the `NEXT_AUTOSCAN` watcher moves into a small module of its own, so that it can be tested against a temporary folder.
- New unit tests; `AI/architecture.md` gets the new module and behavior.
- No new dependency, no configuration change. Reaches htl.dev through the usual merge into secureLectures.
