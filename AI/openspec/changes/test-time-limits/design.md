## Context

`tools/test-run.mjs` decides which files run and in which lanes (`stages`, pure and checked by `test/test-run.test.js`) and starts one `node --test --test-reporter=spec --test-concurrency=N …files` per lane (`runLane`). The first lane prints straight to the terminal, the others are buffered and printed once they are over. Nothing limits time: not a test, not a hook, not a file, not a lane.

Measured on Node 24.15 (2026-12-18, fixture files in the scratchpad):

| Hang | `--test-timeout` alone | with `--test-force-exit` |
|---|---|---|
| `afterEach` waiting on a promise that holds an interval | test fails "timed out", but the file's process never ends — lane hangs | test fails, file ends, exit 1 in ~4 s |
| `after` doing the same | file fails, process never ends | file fails, exit 1 in ~3 s |
| test that times out while its timer is pending | test fails, process lives on until the timer | exit 1 in ~4 s |
| open handle after passing tests | lane hangs, the other files' output too | exit 0 at once |
| top-level `await` that never settles (while loading) | no limit applies | no limit applies — hangs |
| async cleanup in `after` (1.5 s) | awaited | still awaited |

`--test-timeout` applies to every test and every hook, not to a `describe` as a whole (a suite of 6 s passed with a limit of 3 s). After SIGTERM, `node --test` prints nothing that names the file it was waiting for. A custom reporter receives `test:summary` with `data.file` for every file that finished, and nothing for one that hangs while loading; its destination file is written as events arrive.

Longest single test of the browser lanes in the last targeted run: 31 s (`exam.test.js`, a writing row's sign); the harness waits up to 45 s for a navigation (`SAFELEARN_TEST_NAVIGATION_TIMEOUT_MS`) and 10 s for a click. Unit files take seconds.

## Goals / Non-Goals

**Goals:**
- Every hang ends as a failure that names the test, the hook or at least the file, in minutes, and the run goes on.
- The limits are part of `stages`' pure output, so the existing unit check covers them.

**Non-Goals:**
- Limits for `node --test` started by hand, or for `npm run test:obsidian` (its own command, outside the runner).
- Finding leaked handles. `--test-force-exit` ends a file with open handles silently; reporting them is a separate matter.
- Shortening or changing any check, the harness or its waits.

## Decisions

### D1 — Limit per test and hook, per lane

`stages` gives every lane a `timeout`: 120 000 ms for `unit`, 300 000 ms for the three browser lanes. `runLane` passes `--test-timeout=<timeout>` when it is above 0. Five minutes is about ten times the longest check and six times the harness's longest wait, so a check that is merely slow under load still passes and a harness time-out still reports first. Two minutes for unit files, which take seconds, keeps a unit hang short without risk.

*Alternative:* one limit for all lanes — either too long for the unit stage, which blocks the browser lanes while it waits, or too short for a browser check under load. *Alternative:* `{ timeout }` in each test file — has to be remembered in every new file, and a missing one is the hang again.

### D2 — `--test-force-exit` on every lane

Without it, a time-out ends the check but not the file, as long as the check left a handle open — and a hanging check by its nature has left one open. Cleanup in `after` hooks is still awaited (measured), so the harness still closes its browsers and servers. The price is that a file leaking a handle no longer shows as a hang; that was never a check, only a symptom.

### D3 — A lane without progress is stopped; a progress reporter names the files

A hang outside any test (while a file loads) is reached by no Node flag. `runLane` adds a second reporter, `tools/test-progress.mjs`, beside `spec`:

```
--test-reporter=spec --test-reporter-destination=stdout
--test-reporter=./tools/test-progress.mjs --test-reporter-destination=<tmp>/<lane>.progress
```

The reporter writes one line per `test:complete` (`progress`), and for the `test:complete` of a file's own wrapping test (nesting 0, named after the file) `done <file> pass|fail`. *Measured during apply:* `test:pass`, `test:fail` and `test:summary` reach a reporter in file order — a file behind one that hangs while loading delivers none of them, so reading those would have named every later file as unfinished; `test:complete` arrives as each test ends. The runner checks the file's size every 5 s; if it has not grown for the stall limit, the lane is stopped, and the lane's files without a `done` line are reported as unfinished. Because the spec reporter drops what it held back for the finished files when it is stopped, a second line counts how they ended:

```
  ✖ browser: stopped after 10 min without a check ending; unfinished: test/exam-plan.test.js
    finished before the stop: 12 passed, 0 failed
```

D4's detached process group no longer receives the terminal's Ctrl-C, so the runner forwards SIGINT/SIGTERM to the running lanes' groups and starts no further stage.

The stall limit defaults to 600 000 ms, twice the browser limit per check, so a check or hook that hangs always fails by D1 first, with its name, and the stall only catches what D1 cannot. A file under `os.tmpdir()` (one directory per run, removed at the end) rather than an extra stdio pipe, so it works the same on Windows.

*Alternative:* a total limit per lane — the exam lane alone takes 12 to 13 minutes and grows with every change; a total limit would either be loose or break as the suite grows. Progress is what a hang lacks. *Alternative:* parsing the spec output for progress — it is ordered by file and held back while another file runs, which is exactly how the original hang went unseen.

### D4 — Stopping a lane takes its whole process tree

The lane is spawned `detached` on POSIX and stopped by signalling its process group (SIGTERM, then SIGKILL after 10 s), so the per-file processes and the Chromium instances the harness started go with it. On Windows `taskkill /pid <pid> /T /F`. A stopped lane resolves with code 1; its buffered output is printed as for any lane, then the line of D3.

### D5 — Two variables, `0` switches off

`SAFELEARN_TEST_TIMEOUT_MS` replaces the limit per check of every lane, `SAFELEARN_TEST_STALL_MS` the stall limit; `0` switches the respective limit off (no `--test-timeout`, no watch). Read in `stages` from its `env` option, which `test/test-run.test.js` already passes, so the overrides are checked like the defaults. A value that is not a non-negative integer stops the runner before anything starts, with the variable's name. `npm run test:headed` does not set them: its checks stay identical (`browser-verification`); someone stepping through a debugger sets them to `0`.

### D6 — Checking it with fixtures that hang

`test/test-run.test.js` gains checks that start the real `runLane` on fixture files under `test/fixtures/test-run/` (not `*.test.js` at the top of `test/`, so `testFiles` and the coverage check never pick them up): a hanging `afterEach`, a hanging top-level `await`, a test that leaves an interval open, and a passing file beside each. With limits of 2 s and a stall of 4 s each fixture lane ends in under 15 s, with the expected failure and, for the top-level hang, the file named as unfinished, the passing file's results printed. `runLane` is exported for this; the fixtures use no harness.

## Risks / Trade-offs

- [A slow but healthy check hits 5 minutes on a loaded machine] → ten times the longest measured; the variable raises it for one run; the failure names the check, so it is found at once.
- [`--test-force-exit` hides a leaked handle] → accepted (Non-Goals); before, a leak was only visible as a hang.
- [Killing the process group misses a process that left it (`setsid`)] → the harness does not do that; a leftover browser is the state of today after Ctrl-C.
- [The progress file grows with every check] → one short line per check, a few hundred KB for the full run, removed at the end.

## Migration Plan

None beyond merging; nothing in the application or the deployment changes. Rollback: revert the runner.
