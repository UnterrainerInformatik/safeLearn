#!/usr/bin/env node
/**
 * Runs the verification: all of it, one of the two groups, or the checks that
 * guard the files a change touched.
 *
 *   node tools/test-run.mjs --all              the full run, `npm test`
 *   node tools/test-run.mjs --group unit       every test file that needs no server and no browser
 *   node tools/test-run.mjs --group browser    every test file that uses the server harness
 *   node tools/test-run.mjs [--dry-run] [--] [paths…]
 *                                              the checks test/coverage-map.json names for the
 *                                              changed files (or for the paths given)
 *
 * This tool only decides which files to start and which of them side by side,
 * and its decisions — `classify`, `stages` and `plan` — are pure exported
 * functions that `test/test-run.test.js` checks against fixed inputs.
 *
 * It lives in `tools/` rather than `test/` so that `test/coverage.test.js`
 * does not count it as a check.
 */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const defaultRoot = path.resolve(import.meta.dirname, "..");

/** The environment variable `test/content.test.js` reads its module selection from. */
export const checksVariable = "SAFELEARN_TEST_CHECKS";

/** The content suite, which runs a selection of its modules when `checksVariable` is set. */
export const contentSuite = "test/content.test.js";

const harnessImport = /\bfrom\s+["']\.\/harness\.js["']/;
const moduleKey = /^test\/checks\/([^/]+)\.js$/;
const testFileKey = /^test\/[^/]+\.test\.js$/;

/** Every file the full run picks up: what `test/*.test.js` matches, sorted. */
export function testFiles(root = defaultRoot) {
  return readdirSync(path.join(root, "test"))
    .filter((entry) => entry.endsWith(".test.js"))
    .sort()
    .map((entry) => `test/${entry}`);
}

/**
 * Splits the full run into the two groups. A test file belongs to the browser
 * group if it imports the server harness `./harness.js`; every other file is a
 * unit file. Computed from the files every time, so a new file lands in a group
 * without anyone assigning it.
 */
export function classify(root = defaultRoot) {
  const unit = [];
  const browser = [];
  for (const file of testFiles(root)) {
    const source = readFileSync(path.join(root, file), "utf8");
    (harnessImport.test(source) ? browser : unit).push(file);
  }
  return { unit, browser };
}

/**
 * Turns a list of changed paths (repository-relative, forward slashes) into a
 * plan: the test files to run, the content modules to select (`"all"` for the
 * whole content suite), the paths no check guards, and why each file runs.
 *
 * A path selects a check key if it is the key itself, one of its `guards`, or
 * one of its `corpus` files. A check file that is not in the map yet still
 * selects itself.
 */
export function plan(changedPaths, map) {
  const checks = map?.checks ?? {};
  const reasons = new Map();
  const note = (key, why) => {
    if (!reasons.has(key)) reasons.set(key, []);
    if (!reasons.get(key).includes(why)) reasons.get(key).push(why);
  };

  const modules = new Set();
  let wholeContent = false;
  const files = new Set();
  const unguarded = [];

  const select = (key, changed) => {
    const asModule = key.match(moduleKey);
    if (asModule) {
      // Rule 1: a module key selects that content module.
      modules.add(asModule[1]);
      note(key, changed);
    } else if (key === contentSuite) {
      // Rule 2: a module file selects itself only, even though the content
      // suite lists it among its guards.
      if (moduleKey.test(changed) && changed !== key) return false;
      wholeContent = true;
      note(key, changed);
    } else {
      // Rule 3: any other key is a test file to run.
      files.add(key);
      note(key, changed);
    }
    return true;
  };

  for (const changed of [...new Set(changedPaths)]) {
    let selected = false;
    for (const [key, entry] of Object.entries(checks)) {
      const hit = changed === key || (entry.guards ?? []).includes(changed) || (entry.corpus ?? []).includes(changed);
      if (hit && select(key, changed)) selected = true;
    }
    // A changed check file runs itself, mapped yet or not.
    if (!selected && !(changed in checks) && (moduleKey.test(changed) || testFileKey.test(changed))) {
      selected = select(changed, changed);
    }
    // Rule 5: report what nothing guards.
    if (!selected) unguarded.push(changed);
  }

  // Rule 4: the content suite runs whole, or with the selected modules.
  if (wholeContent || modules.size > 0) files.add(contentSuite);
  const content = wholeContent ? "all" : [...modules].sort();
  if (wholeContent) {
    for (const key of [...reasons.keys()]) {
      if (moduleKey.test(key)) {
        for (const why of reasons.get(key)) note(contentSuite, why);
        reasons.delete(key);
      }
    }
  } else if (modules.size > 0) {
    const via = [];
    for (const key of [...reasons.keys()]) {
      if (moduleKey.test(key)) {
        via.push(`${key.match(moduleKey)[1]} ← ${reasons.get(key).join(", ")}`);
        reasons.delete(key);
      }
    }
    reasons.set(contentSuite, via);
  }

  return {
    files: [...files].sort(),
    modules: files.has(contentSuite) ? content : [],
    unguarded,
    reasons: Object.fromEntries([...reasons.entries()].sort(([a], [b]) => a.localeCompare(b))),
  };
}

function git(root, args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.error || result.status !== 0) return null;
  return result.stdout.split("\n").map((line) => line.trim()).filter(Boolean);
}

/**
 * The changed paths and where they came from: the paths given explicitly, else
 * the working tree against `HEAD` plus untracked files, else the last commit.
 * Returns `{ paths: null }` when there is nothing to compare against.
 */
export function changedPaths(root = defaultRoot, explicit = []) {
  if (explicit.length > 0) {
    const paths = explicit.map((given) => {
      const relative = path.relative(root, path.resolve(process.cwd(), given));
      return relative.split(path.sep).join("/");
    });
    return { source: "the paths given", paths };
  }
  const tracked = git(root, ["diff", "--name-only", "HEAD"]);
  const untracked = git(root, ["ls-files", "--others", "--exclude-standard"]);
  if (tracked === null || untracked === null) {
    return { source: "git (not available here)", paths: null };
  }
  const working = [...new Set([...tracked, ...untracked])];
  if (working.length > 0) return { source: "the working tree against HEAD, untracked files included", paths: working };
  const last = git(root, ["diff", "--name-only", "HEAD~1", "HEAD"]);
  if (last === null) return { source: "the last commit (HEAD~1 does not exist)", paths: null };
  return { source: "the last commit (HEAD~1..HEAD), the working tree is clean", paths: last };
}

/** The browser file that needs neither Keycloak nor the port of the others, so it can run beside them. */
export const standalone = "test/anonymous.test.js";

/** How many unit files run at once. Each is a process of its own, with files and ports of its own. */
const unitWorkers = Math.max(1, Math.min(4, availableParallelism() - 1));

/** The longest browser file. It logs in as the second set of demo accounts, so it can run beside the others. */
export const examSuite = "test/exam.test.js";

/**
 * The second set of demo accounts (same passwords, same roles in the
 * application): preferences live at the account, so two runs at once need two.
 */
export const secondAccounts = {
  SAFELEARN_TEST_STUDENT_USER: "student2",
  SAFELEARN_TEST_TEACHER_USER: "teacher2",
  SAFELEARN_TEST_ADMIN_USER: "admin2",
  SAFELEARN_TEST_PHOTO_TEACHER_USER: "phototeacher2",
};

/**
 * The ports of the lanes beside `examSuite`, which keeps the default 8089: the
 * other files with the module move to 8090, which the realm accepts as well,
 * and `standalone`, which no realm redirects to, makes room for them.
 */
const sharedPorts = { SAFELEARN_TEST_EXAM_PORT: "8090" };
const standalonePorts = { SAFELEARN_TEST_ANONYMOUS_PORT: "8091" };

/**
 * The time limits of a lane, in milliseconds. `timeout` limits every single
 * test and hook (`--test-timeout`), `stall` the time a lane may go without any
 * test ending before it is stopped. Both lie well above the harness's longest
 * wait (45 s for a navigation), so its own message comes first.
 */
export const limits = {
  unit: { timeout: 120_000, stall: 600_000 },
  browser: { timeout: 300_000, stall: 600_000 },
};

/** The variables that replace the limits for every lane; `0` switches a limit off. */
export const timeoutVariable = "SAFELEARN_TEST_TIMEOUT_MS";
export const stallVariable = "SAFELEARN_TEST_STALL_MS";

/**
 * The overrides the environment sets, `{ timeout?, stall? }`. Throws, naming
 * the variable, for a value that is not a non-negative integer; an empty value
 * counts as unset.
 */
export function limitOverrides(env = process.env) {
  const overrides = {};
  for (const [key, name] of [["timeout", timeoutVariable], ["stall", stallVariable]]) {
    const value = env[name];
    if (value === undefined || value === "") continue;
    if (!/^\d+$/.test(value)) {
      throw new Error(`${name} must be a whole number of milliseconds, 0 or more (0 switches the limit off), not "${value}"`);
    }
    overrides[key] = Number(value);
  }
  return overrides;
}

/** Whether the environment names accounts, a realm or ports of its own, which then count for every file. */
const ownSetup = (env) =>
  [...Object.keys(secondAccounts), "SAFELEARN_TEST_EXAM_PORT", "SAFELEARN_TEST_ANONYMOUS_PORT", "SAFELEARN_TEST_IDP_URL", "SAFELEARN_TEST_REALM", "SAFELEARN_TEST_SERVER_URL"].some((name) => env[name]);

/**
 * What runs when: a list of stages, one after the other, each a list of lanes
 * that run side by side. The unit files come first, several at once. Then the
 * browser files, in up to three lanes of one file at a time: `examSuite` with
 * the second accounts, the others, which share the first ones, and
 * `standalone`. With accounts or ports set by hand there is only that one set,
 * so `examSuite` joins the others.
 *
 * Every lane carries its time limits (`limits`, or the overrides the
 * environment sets for every lane); an invalid override throws.
 */
export function stages(files, groups, { workers = unitWorkers, env = process.env } = {}) {
  const unit = files.filter((file) => groups.unit.includes(file));
  const browser = files.filter((file) => !unit.includes(file));
  const own = ownSetup(env);
  const exam = own ? [] : browser.filter((file) => file === examSuite);
  const alone = browser.filter((file) => file === standalone);
  const shared = browser.filter((file) => !exam.includes(file) && !alone.includes(file));
  const overrides = limitOverrides(env);
  const unitLimits = { ...limits.unit, ...overrides };
  const browserLimits = { ...limits.browser, ...overrides };
  return [
    [{ name: "unit", files: unit, concurrency: workers, ...unitLimits }],
    [
      { name: "exam module in the browser", files: exam, concurrency: 1, env: secondAccounts, ...browserLimits },
      { name: "browser", files: shared, concurrency: 1, env: own ? {} : sharedPorts, ...browserLimits },
      { name: "browser without an identity provider", files: alone, concurrency: 1, env: own ? {} : standalonePorts, ...browserLimits },
    ],
  ]
    .map((lanes) => lanes.filter((lane) => lane.files.length > 0))
    .filter((lanes) => lanes.length > 0);
}

/** The reporter that writes a lane's progress, beside the spec output. */
const progressReporter = pathToFileURL(path.join(import.meta.dirname, "test-progress.mjs")).href;

/** How long a stopped lane gets between SIGTERM and SIGKILL. */
const killGrace = 10_000;

/** The lanes running right now, so an interrupt of the runner reaches their process groups. */
const running = new Set();

/** Signals a lane's whole process tree: the per-file processes and the browsers they started. */
function signalTree(child, signal) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(-child.pid, signal);
  } catch {
    // The group is gone already.
  }
}

const duration = (ms) => (ms >= 60_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 1000)} s`);

/**
 * Runs one lane and resolves to its exit code. A `quiet` one is buffered; once
 * it is over, `lane.output` holds what it printed and `lane.print()` writes it.
 *
 * The lane runs with `--test-timeout=<lane.timeout>` (unless 0) and
 * `--test-force-exit`. Beside the spec output, `tools/test-progress.mjs` writes
 * to a file in `directory`; when that file has not grown for `lane.stall` ms
 * (unless 0), the lane's process tree is stopped, the lane resolves with 1,
 * `lane.stopped` names its unfinished files and the output ends with a line
 * saying so. Without a `directory`, the lane uses a temporary one of its own.
 * Aborting `signal` stops the lane's process tree as well.
 */
export async function runLane(root, lane, env, quiet, { directory, signal } = {}) {
  const own = directory === undefined;
  const dir = own ? mkdtempSync(path.join(tmpdir(), "safelearn-lane-")) : directory;
  const progressFile = path.join(dir, `${lane.name.replace(/[^a-z0-9]+/gi, "-")}-${process.hrtime.bigint()}.progress`);
  writeFileSync(progressFile, "");
  try {
    return await new Promise((resolve) => {
      const args = [
        "--test",
        "--test-force-exit",
        ...(lane.timeout > 0 ? [`--test-timeout=${lane.timeout}`] : []),
        "--test-reporter=spec",
        "--test-reporter-destination=stdout",
        `--test-reporter=${progressReporter}`,
        `--test-reporter-destination=${progressFile}`,
        `--test-concurrency=${lane.concurrency}`,
        ...lane.files,
      ];
      const child = spawn(process.execPath, args, {
        cwd: root,
        stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit",
        detached: process.platform !== "win32",
        // NODE_TEST_CONTEXT would make a lane started from within a check report to that check's runner.
        env: Object.fromEntries(
          Object.entries({ ...process.env, ...env, ...lane.env, NODE_TEST_CONTEXT: undefined }).filter(([, value]) => value !== undefined)
        ),
      });
      running.add(child);
      const output = [];
      for (const stream of quiet ? [child.stdout, child.stderr] : []) stream.on("data", (chunk) => output.push(chunk));

      let watch = null;
      let kill = null;
      if (lane.stall > 0) {
        let size = 0;
        let moved = Date.now();
        watch = setInterval(() => {
          let now = size;
          try {
            now = statSync(progressFile).size;
          } catch {
            // Not written yet.
          }
          if (now > size) {
            size = now;
            moved = Date.now();
          } else if (Date.now() - moved >= lane.stall) {
            clearInterval(watch);
            watch = null;
            const done = new Map(
              readFileSync(progressFile, "utf8")
                .split("\n")
                .filter((line) => line.startsWith("done "))
                .map((line) => {
                  const cut = line.lastIndexOf(" ");
                  return [line.slice("done ".length, cut), line.slice(cut + 1)];
                })
            );
            lane.stopped = {
              after: lane.stall,
              unfinished: lane.files.filter((file) => !done.has(file)),
              passed: lane.files.filter((file) => done.get(file) === "pass"),
              failed: lane.files.filter((file) => done.get(file) === "fail"),
            };
            signalTree(child, "SIGTERM");
            kill = setTimeout(() => signalTree(child, "SIGKILL"), killGrace);
          }
        }, Math.min(5000, Math.max(250, Math.floor(lane.stall / 4))));
      }

      const abort = () => signalTree(child, "SIGTERM");
      signal?.addEventListener("abort", abort, { once: true });

      const finish = (code) => {
        if (watch) clearInterval(watch);
        if (kill) clearTimeout(kill);
        signal?.removeEventListener("abort", abort);
        running.delete(child);
        // node --test drops the output it held back for files behind the
        // hanging one, so say how the finished ones ended.
        const stopped = lane.stopped;
        const stopLine = stopped
          ? `\n  ✖ ${lane.name}: stopped after ${duration(stopped.after)} without a check ending; unfinished: ${stopped.unfinished.join(", ") || "none"}\n` +
            `    finished before the stop: ${stopped.passed.length} passed, ${stopped.failed.length} failed${stopped.failed.length ? ` (${stopped.failed.join(", ")})` : ""}\n`
          : "";
        lane.output = (quiet ? Buffer.concat(output).toString() : "") + stopLine;
        lane.print = () => lane.output && process.stdout.write(lane.output);
        resolve(lane.stopped ? 1 : code ?? 1);
      };
      child.once("error", (error) => {
        console.error(`could not start node --test: ${error.message}`);
        finish(1);
      });
      child.once("close", finish);
    });
  } finally {
    if (own) rmSync(dir, { recursive: true, force: true });
  }
}

/** Runs `files` in their stages, every stage whatever the one before said, and returns 0 if all were green. */
async function runFiles(root, files, env = {}) {
  const results = [];
  const directory = mkdtempSync(path.join(tmpdir(), "safelearn-test-run-"));
  // The lanes run in process groups of their own, which a Ctrl-C in the
  // terminal no longer reaches: hand it on, and start no further stage.
  let interrupted = null;
  const interrupt = (signal) => {
    interrupted = signal;
    for (const child of running) signalTree(child, signal);
  };
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  try {
    for (const lanes of stages(files, classify(root))) {
      if (interrupted) break;
      const started = Date.now();
      const codes = await Promise.all(
        lanes.map(async (lane, index) => {
          const code = await runLane(root, lane, env, index > 0, { directory });
          const stopped = lane.stopped ? ", stopped without progress" : "";
          results.push(`  ${code === 0 ? "✔" : "✖"} ${lane.name}: ${lane.files.length} file(s), ${Math.round((Date.now() - started) / 1000)} s${stopped}`);
          return code;
        })
      );
      for (const lane of lanes) lane.print?.();
      if (codes.some((code) => code !== 0)) process.exitCode = 1;
    }
  } finally {
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
    rmSync(directory, { recursive: true, force: true });
  }
  console.log(`\n${results.join("\n")}`);
  if (interrupted) {
    console.log(`interrupted (${interrupted}).`);
    return 130;
  }
  return process.exitCode ?? 0;
}

function describePlan(source, planned, dryRun) {
  const lines = [`changed files taken from ${source}.`];
  if (planned.files.length === 0) {
    lines.push("no changed file is guarded by any check — nothing to run.");
  } else {
    lines.push(dryRun ? "would run:" : "running:");
    for (const file of planned.files) {
      let label = file;
      if (file === contentSuite) {
        label += planned.modules === "all" ? " (every module)" : ` (${checksVariable}=${planned.modules.join(",")})`;
      }
      lines.push(`  - ${label}`);
      for (const why of planned.reasons[file] ?? []) lines.push(`      because of ${why}`);
    }
  }
  if (planned.unguarded.length > 0) {
    lines.push("guarded by no check:");
    for (const file of planned.unguarded) lines.push(`  - ${file}`);
  }
  return lines.join("\n");
}

async function main(argv) {
  const root = defaultRoot;
  try {
    limitOverrides(process.env);
  } catch (error) {
    console.error(error.message);
    return 2;
  }
  const args = [...argv];
  let dryRun = false;
  let group = null;
  const explicit = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--") {
      explicit.push(...args.slice(index + 1));
      break;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--all") {
      group = "all";
    } else if (arg === "--group") {
      group = args[++index];
    } else if (arg.startsWith("--group=")) {
      group = arg.slice("--group=".length);
    } else if (arg.startsWith("--")) {
      console.error(`unknown option ${arg}`);
      return 2;
    } else {
      explicit.push(arg);
    }
  }

  if (group !== null) {
    const groups = { ...classify(root), all: testFiles(root) };
    if (!(group in groups)) {
      console.error(`unknown group "${group}". Known groups: ${Object.keys(groups).join(", ")}.`);
      return 2;
    }
    const files = groups[group];
    if (dryRun) {
      console.log(`the ${group} group:\n${files.map((file) => `  - ${file}`).join("\n")}`);
      return 0;
    }
    return runFiles(root, files, { [checksVariable]: undefined });
  }

  const { source, paths } = changedPaths(root, explicit);
  if (paths === null) {
    console.log(`nothing to compare against: ${source}. Nothing to run.`);
    return 0;
  }
  const map = JSON.parse(readFileSync(path.join(root, "test", "coverage-map.json"), "utf8"));
  const planned = plan(paths, map);

  // A deleted check cannot run; say so rather than let node --test fail on it.
  const gone = planned.files.filter((file) => !existsSync(path.join(root, file)));
  planned.files = planned.files.filter((file) => !gone.includes(file));
  if (Array.isArray(planned.modules)) {
    const missing = planned.modules.filter((name) => !existsSync(path.join(root, "test", "checks", `${name}.js`)));
    gone.push(...missing.map((name) => `test/checks/${name}.js`));
    planned.modules = planned.modules.filter((name) => !missing.includes(name));
    if (planned.modules.length === 0) planned.files = planned.files.filter((file) => file !== contentSuite);
  }

  console.log(describePlan(source, planned, dryRun));
  if (gone.length > 0) console.log(`deleted, so not run: ${gone.join(", ")}`);
  if (dryRun || planned.files.length === 0) return 0;

  // The whole content suite runs with the variable removed, even if the shell set it.
  const env = {
    [checksVariable]: Array.isArray(planned.modules) && planned.files.includes(contentSuite)
      ? planned.modules.join(",")
      : undefined,
  };
  console.log("");
  return runFiles(root, planned.files, env);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
