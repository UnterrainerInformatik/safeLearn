## 1. Watcher

- [x] 1.1 Collect events into bursts: 500 ms quiet, 5 s cap, one scan at a time, one follow-up scan for events during a scan (D1)
- [x] 1.2 Compare the watcher with the disk after each scan and set it up anew on a gap, at most once per scan (D2)
- [x] 1.3 Safety-net timer every ten minutes through the same queue, unref'd (D3)
- [x] 1.4 One log line per burst, per scan and per repair (D4)
- [x] 1.5 Return the handle `{ ready, close(), check(), watcher }` and adjust `app.js` (D5)

## 2. Verification

- [x] 2.1 Unit tests: a burst of 50 files runs at most two scans; a change during a scan runs exactly one more; a folder dropped from the watcher is noticed and changes in it trigger a scan again; the safety net scans without an event; the existing four tests still hold
- [x] 2.2 Replay the 2026-12-16 move on a copy of the share with the new watcher: count the scans and check that nothing on disk is unwatched afterwards
- [x] 2.3 Full `npm test` once at the end
