Source: AI/open-proposals.md — **Zeitlimit pro Testdatei** (category "Tests")

## Why

On 2026-12-18 `npm test` hung for over an hour in the unit stage without anyone noticing: an `afterEach` of `test/corpus-watcher.test.js` waited for a `close()` that never returned. The runner starts `node --test` without any time limit, the spec output is ordered by file, so the output of every other file of the stage stood still too, and the browser lanes never started. A hanging check has to end as a failure with its name, within minutes, instead of blocking the run.

## What Changes

- **A limit per check and per hook.** Every lane the runner starts runs with a time limit for each single test and each hook (`before`, `afterEach`, …): 2 minutes in the unit lane, 5 minutes in the browser lanes — well above the longest check measured (31 s) and the harness's own waits (45 s navigation, 10 s click), so their more telling messages still come first. Measured 2026-12-18 on Node 24: `--test-timeout` limits hooks as well as tests, but not a suite as a whole.
- **A file whose check timed out ends.** After a time-out, an open handle (the interval, socket or watcher the hanging check was waiting on) kept the file's process alive for ever, and with it the lane. The lanes run with `--test-force-exit`: once a file's tests are over, its process ends whatever is still open. Asynchronous cleanup in `after` hooks is still awaited (measured).
- **A lane that makes no progress is stopped and names its files.** What no limit per test reaches — a hang while a file is loading, outside any test — the runner catches itself: a lane in which no test has ended for 10 minutes is stopped, counts as failed, and the runner names the files of that lane that had not finished. `node --test` names nothing once it is stopped (measured), so the runner follows the progress through a small reporter of its own beside the spec output.
- **Adjustable, and switchable off for debugging.** `SAFELEARN_TEST_TIMEOUT_MS` sets the limit per check for every lane, `SAFELEARN_TEST_STALL_MS` the lane's limit without progress; `0` switches either off, for a session with a debugger or a paused headed browser. `npm run test:headed` keeps the limits, so its checks stay identical.
- **Only through the runner.** `node --test test/x.test.js` by hand stays as it is; `docs-testing.md` says so.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `browser-verification`: the requirement "Verification is a single documented command" gains that no check, hook or file can hold up a run started by the documented commands: a hang ends as a named failure within a bounded time, and the run goes on to its other files and lanes.

## Impact

- `tools/test-run.mjs`: the per-lane limits and `--test-force-exit` in the `node --test` call, the lane's progress watch, the report of the unfinished files; the limits as part of the pure `stages` output so `test/test-run.test.js` checks them.
- `tools/test-progress.mjs` (new): a `node --test` reporter that writes one line per finished test and per finished file, read by the runner.
- `test/test-run.test.js`: the limits per lane and their overrides; a hanging hook, a hanging import and an open handle in fixture files, each ending as a named failure in seconds with small limits.
- `docs-testing.md`: the limits, the two variables, switching them off, and that `node --test` by hand has none.
- `AI/architecture.md`: the runner's limits and the progress reporter.
- No new dependency; no change to the application, the harness or any check.
