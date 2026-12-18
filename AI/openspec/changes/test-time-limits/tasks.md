## 1. Limits in the plan

- [x] 1.1 `tools/test-run.mjs`: `stages` gives every lane `timeout` (unit 120 000 ms, the three browser lanes 300 000 ms) and `stall` (600 000 ms); `SAFELEARN_TEST_TIMEOUT_MS` and `SAFELEARN_TEST_STALL_MS` from its `env` option replace them for every lane, `0` switches off (D1, D5)
- [x] 1.2 `main` refuses a value of either variable that is not a non-negative integer before anything starts, naming the variable
- [x] 1.3 `test/test-run.test.js`: the defaults per lane, both overrides, `0`, and the refusal of an invalid value, as data

## 2. Running a lane under its limits

- [x] 2.1 `tools/test-progress.mjs` (new): a `node --test` reporter writing `progress` per `test:complete` and `done <file> pass|fail` per a file's own `test:complete`, repository-relative paths (D3; `test:pass`/`test:summary` arrive in file order, measured during apply)
- [x] 2.2 `runLane`: `--test-timeout` when the lane's `timeout` is above 0, `--test-force-exit` always, the spec reporter to stdout and the progress reporter to a file in a per-run directory under `os.tmpdir()` (D1, D2, D3)
- [x] 2.3 The watch: every 5 s the progress file's size; no growth for `stall` → stop the lane's process tree (POSIX: `detached` and the process group, SIGTERM then SIGKILL after 10 s; Windows: `taskkill /T /F`), resolve with 1 (D4)
- [x] 2.4 The report: a stopped lane's buffered output as usual, then `✖ <lane>: stopped after <n> min without a check ending; unfinished: <files>` from the files without `done`, followed by `finished before the stop: <n> passed, <m> failed (<files>)`; the lane's line in the summary marked as stopped; the per-run directory removed at the end, also after a stop
- [x] 2.5 Export `runLane` for the checks of 3.2

## 3. Checks with hanging fixtures

- [x] 3.1 Fixtures under `test/fixtures/test-run/` (not picked up by `testFiles`): a hanging `afterEach` holding an interval, a hanging top-level `await`, a test that times out with a timer pending, a passing file
- [x] 3.2 `test/test-run.test.js`: each hanging fixture beside the passing one through `runLane` with a 2 s limit and a 4 s stall — ends in under 15 s with code 1, the test's name in the output as timed out (Node reports a timed-out `afterEach` on its test, not by the hook's name), the top-level hang named as the only unfinished file, the passing file's result printed (for the load hang: counted in the stop line, since `node --test` drops its held-back output); with both limits `0` the `afterEach` fixture is still running after 6 s (then stopped by the check itself)
- [x] 3.3 Async cleanup in an `after` hook of a passing fixture still completes under `--test-force-exit` (it writes a marker the check reads)
- [x] 3.4 `test/coverage-map.json`: `tools/test-progress.mjs` guarded by `test/test-run.test.js`; the coverage check still passes

## 4. Documentation

- [x] 4.1 `docs-testing.md`: the two limits and their defaults, the variables, `0` for a debugger, that `test:headed` keeps them, that `node --test` by hand and `test:obsidian` run without them, and what the line of a stopped lane means
- [x] 4.2 `AI/architecture.md`: the runner's limits, the progress reporter and the stop of a lane

## 5. Verification

- [x] 5.1 Run `test/test-run.test.js` and the unit group; a targeted browser run (`node tools/test-run.mjs -- tools/test-run.mjs`) to see the browser lanes finish under the limits as before
- [x] 5.2 Ask Gerald before the full `npm test` at the end; its durations per lane are compared with the last run to confirm no healthy check came near a limit
