/**
 * The partial runs, checked against the full run.
 *
 * No browser, no login, no server: this file reads the test files and
 * `test/coverage-map.json` and calls the pure decisions of `tools/test-run.mjs`.
 * It is what keeps `npm run test:unit` and `npm run test:browser` from drifting
 * away from `npm test`, and what pins the planning rules of
 * `npm run test:changed`.
 */

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  classify,
  contentSuite,
  examSuite,
  limits,
  plan,
  runLane,
  secondAccounts,
  stages,
  stallVariable,
  standalone,
  testFiles,
  timeoutVariable,
} from "../tools/test-run.mjs";

const projectRoot = path.resolve(import.meta.dirname, "..");
const map = JSON.parse(readFileSync(path.join(projectRoot, "test", "coverage-map.json"), "utf8"));
const groups = classify(projectRoot);

test("the unit and browser groups together are exactly the full run", () => {
  const full = testFiles(projectRoot);
  assert.deepEqual([...groups.unit, ...groups.browser].sort(), full);
  const overlap = groups.unit.filter((file) => groups.browser.includes(file));
  assert.deepEqual(overlap, [], `these files are in both groups: ${overlap.join(", ")}`);
});

test("the browser group holds the files that use the server harness", () => {
  for (const file of ["test/smoke.test.js", "test/content.test.js", "test/exam.test.js", "test/anonymous.test.js"]) {
    assert.ok(groups.browser.includes(file), `${file} uses the server harness and belongs to the browser group`);
  }
  assert.ok(groups.unit.includes("test/test-run.test.js"), "this file needs no browser and belongs to the unit group");
});

test("no unit file starts a browser", () => {
  for (const file of groups.unit) {
    const source = readFileSync(path.join(projectRoot, file), "utf8");
    assert.ok(
      !/\bfrom\s+["']puppeteer["']|import\(\s*["']puppeteer["']\s*\)/.test(source),
      `${file} imports puppeteer but is classified as a unit file. It reaches the browser some other way ` +
        `than through ./harness.js, so the classification in tools/test-run.mjs misses it.`
    );
  }
});

test("the stages hold every file once: unit files side by side, browser files in lanes that share neither accounts nor a port", () => {
  const full = testFiles(projectRoot);
  const [first, second, ...rest] = stages(full, groups, { workers: 4, env: {} });
  assert.deepEqual(rest, []);
  assert.deepEqual([...first, ...second].flatMap((lane) => lane.files).sort(), full);
  assert.deepEqual(first.map((lane) => [lane.files, lane.concurrency]), [[groups.unit, 4]]);
  assert.deepEqual(second.map((lane) => [lane.files.length, lane.concurrency]), [[1, 1], [groups.browser.length - 2, 1], [1, 1]]);
  assert.deepEqual([second[0].files, second[0].env], [[examSuite], secondAccounts]);
  assert.ok(Object.keys(secondAccounts).every((name) => !(name in second[1].env)), "the others keep the first accounts");
  const ports = second.flatMap((lane) => Object.entries(lane.env).filter(([name]) => name.endsWith("_PORT")).map(([, port]) => port));
  assert.equal(new Set([...ports, "8080", "8089"]).size, ports.length + 2, "no lane uses a port of another");
  assert.deepEqual(second[2].files, [standalone]);
  assert.equal(stages(["test/frontmatter.test.js"], groups).length, 1, "no empty stage");
  // Accounts of one's own are one set: no two lanes may use it at once.
  const own = stages(full, groups, { env: { SAFELEARN_TEST_TEACHER_USER: "somebody" } })[1];
  assert.deepEqual(own.map((lane) => [lane.files.length, lane.env]), [[groups.browser.length - 1, {}], [1, {}]]);
  const source = readFileSync(path.join(projectRoot, standalone), "utf8");
  assert.ok(!/\b(sharedSession|openSession|useExamModule)\b/.test(source), `${standalone} logs in or uses the shared port and may no longer run beside the others`);
});

test("a single content module selects only that module", () => {
  const planned = plan(["test/checks/rendering.js"], map);
  assert.deepEqual(planned.files, [contentSuite]);
  assert.deepEqual(planned.modules, ["rendering"]);
  assert.deepEqual(planned.unguarded, []);
});

test("the server harness selects the whole content suite and every other harness user", () => {
  const planned = plan(["test/harness.js"], map);
  assert.equal(planned.modules, "all");
  for (const file of groups.browser) {
    assert.ok(planned.files.includes(file), `a change to test/harness.js should run ${file}`);
  }
});

test("a corpus file selects the checks that read it", () => {
  const corpus = "md/test-perms.md";
  const readers = Object.entries(map.checks)
    .filter(([, entry]) => entry.corpus.includes(corpus))
    .map(([key]) => key);
  assert.ok(readers.length > 0, `${corpus} should be read by at least one check`);
  const planned = plan([corpus], map);
  for (const reader of readers) {
    const module = reader.match(/^test\/checks\/(.+)\.js$/);
    if (module) assert.ok(planned.modules.includes(module[1]), `${reader} reads ${corpus} and should run`);
    else assert.ok(planned.files.includes(reader), `${reader} reads ${corpus} and should run`);
  }
  assert.notEqual(planned.modules, "all", "a corpus file read by modules selects those modules, not the whole suite");
});

test("a file no check guards is named, and an empty plan runs nothing", () => {
  const planned = plan(["no/such/file.txt"], map);
  assert.deepEqual(planned.files, []);
  assert.deepEqual(planned.modules, []);
  assert.deepEqual(planned.unguarded, ["no/such/file.txt"]);
});

test("a changed test file runs itself, once", () => {
  const planned = plan(["test/frontmatter.test.js", "test/frontmatter.test.js"], map);
  assert.deepEqual(planned.files, ["test/frontmatter.test.js"]);
  assert.deepEqual(planned.unguarded, []);
});

test("a check file not in the record yet still runs itself", () => {
  const empty = { checks: {} };
  assert.deepEqual(plan(["test/brand-new.test.js"], empty).files, ["test/brand-new.test.js"]);
  const module = plan(["test/checks/brand-new.js"], empty);
  assert.deepEqual(module.files, [contentSuite]);
  assert.deepEqual(module.modules, ["brand-new"]);
});

test("every lane carries its time limits, which the environment replaces for all lanes or switches off", () => {
  const full = testFiles(projectRoot);
  const limitsOf = (env) => stages(full, groups, { workers: 4, env }).flat().map((lane) => [lane.name, lane.timeout, lane.stall]);
  assert.deepEqual(
    [limits.unit, limits.browser],
    [{ timeout: 120_000, stall: 600_000 }, { timeout: 300_000, stall: 600_000 }],
    "unit: 2 min per check; browser: 5 min; both: 10 min without progress"
  );
  assert.deepEqual(limitsOf({}), [
    ["unit", 120_000, 600_000],
    ["exam module in the browser", 300_000, 600_000],
    ["browser", 300_000, 600_000],
    ["browser without an identity provider", 300_000, 600_000],
  ]);
  assert.ok(
    limitsOf({}).every(([, timeout, stall]) => timeout > 45_000 && stall > timeout),
    "a limit per check lies above the harness's longest wait, the stall limit above every limit per check"
  );
  assert.ok(limitsOf({ [timeoutVariable]: "9000" }).every(([, timeout, stall]) => timeout === 9000 && stall === 600_000));
  assert.ok(limitsOf({ [stallVariable]: "30000" }).every(([, timeout, stall]) => timeout >= 120_000 && stall === 30_000));
  assert.ok(limitsOf({ [timeoutVariable]: "0", [stallVariable]: "0" }).every(([, timeout, stall]) => timeout === 0 && stall === 0));
  assert.deepEqual(limitsOf({ [timeoutVariable]: "" }), limitsOf({}), "an empty value counts as unset");
  for (const [name, value] of [[timeoutVariable, "5m"], [timeoutVariable, "-1"], [stallVariable, "1.5"], [stallVariable, "ten"]]) {
    assert.throws(() => stages(full, groups, { env: { [name]: value } }), new RegExp(name), `${name}=${value} is refused, naming the variable`);
  }
});

/** Runs fixture files of `test/fixtures/test-run/` as one buffered lane; resolves to its code, output and duration. */
async function fixtureLane(names, { timeout = 2000, stall = 4000, env = {}, signal } = {}) {
  const lane = { name: "fixture", files: names.map((name) => `test/fixtures/test-run/${name}.js`), concurrency: 2, timeout, stall };
  const started = Date.now();
  const code = await runLane(projectRoot, lane, env, true, { signal });
  return { code, output: lane.output, ms: Date.now() - started, lane };
}

test("a hanging afterEach fails its check by name as timed out, and the file beside it still reports", async () => {
  const { code, output, ms } = await fixtureLane(["after-each-hang", "passing"]);
  assert.equal(code, 1);
  assert.ok(ms < 15_000, `the lane took ${ms} ms`);
  assert.match(output, /✖ a check whose afterEach never returns[^\n]*\n[\s\S]*test timed out after 2000ms/);
  assert.match(output, /✔ a check beside the hanging one passes/);
});

test("a check that times out holding a timer ends its file, which does not wait for the timer", async () => {
  const { code, output, ms } = await fixtureLane(["timer-timeout", "passing"]);
  assert.equal(code, 1);
  assert.ok(ms < 15_000, `the lane took ${ms} ms`);
  assert.match(output, /✖ a check that times out holding a timer[^\n]*\n[\s\S]*test timed out after 2000ms/);
  assert.match(output, /✔ a check beside the hanging one passes/);
});

test("a file that never finishes loading stops its lane without progress and is named as unfinished", async () => {
  const { code, output, ms, lane } = await fixtureLane(["load-hang", "passing"]);
  assert.equal(code, 1);
  assert.ok(ms < 15_000, `the lane took ${ms} ms`);
  assert.deepEqual(lane.stopped.unfinished, ["test/fixtures/test-run/load-hang.js"], "only the hanging file is unfinished");
  assert.match(output, /✖ fixture: stopped after 4 s without a check ending; unfinished: test\/fixtures\/test-run\/load-hang\.js\n/);
  assert.match(output, /finished before the stop: 1 passed, 0 failed/, "the file node --test held back is reported as passed");
});

test("with both limits switched off, a hanging afterEach is not stopped", async () => {
  const controller = new AbortController();
  const running = fixtureLane(["after-each-hang"], { timeout: 0, stall: 0, signal: controller.signal });
  const outcome = await Promise.race([running.then(() => "ended"), new Promise((resolve) => setTimeout(resolve, 6000, "still running"))]);
  controller.abort();
  const { lane } = await running;
  assert.equal(outcome, "still running");
  assert.equal(lane.stopped, undefined, "no stall watch ran");
});

test("asynchronous cleanup in an after hook still completes when the file's process is ended", async () => {
  const directory = mkdtempSync(path.join(tmpdir(), "safelearn-cleanup-"));
  try {
    const marker = path.join(directory, "marker");
    const { code, ms } = await fixtureLane(["after-cleanup"], { env: { SAFELEARN_FIXTURE_MARKER: marker } });
    assert.equal(code, 0);
    assert.ok(ms < 15_000, `the lane took ${ms} ms despite the open interval`);
    assert.ok(existsSync(marker) && readFileSync(marker, "utf8") === "cleaned up", "the after hook's cleanup ran to its end");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
