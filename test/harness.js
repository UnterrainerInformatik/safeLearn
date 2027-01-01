/**
 * Browser verification harness for SafeLearn.
 *
 * Brings the application up from the working tree (or adopts an instance that is
 * already listening), drives a real browser through the Keycloak OIDC flow for a
 * named role and hands back a page that is displaying authenticated application
 * content.
 *
 * Everything here is a plain async function. No test-framework type crosses this
 * boundary, so the runner above it can be replaced without touching the harness.
 *
 * Configuration comes from the environment; the defaults are the public demo
 * values published in README.md. Nothing here is a secret and nothing new is
 * introduced by this file.
 */

import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

import puppeteer from "puppeteer";

const projectRoot = path.resolve(import.meta.dirname, "..");
const runtimeDir = path.join(import.meta.dirname, ".runtime");
const profileDir = path.join(runtimeDir, `browser-profile-${process.pid}`);

// 8093, not the development default 8080, so a run never meets a dev server of another project there; the demo client accepts it.
let port = process.env.SAFELEARN_TEST_PORT || process.env.NEXT_PUBLIC_PORT || "8093";

/**
 * Base URL of the application under test. A `let`, because `useExamModule()`
 * moves a run to the instance with the module; importers see the change.
 */
export let applicationUrl = (
  process.env.SAFELEARN_TEST_SERVER_URL || `http://localhost:${port}`
).replace(/\/$/, "");

/**
 * The instance configuration of this run. By default the instance runs without
 * the exam module, and `EXAM_MODULE` is passed as empty so a developer's `.env`
 * cannot switch it on underneath the existing checks (dotenv never overrides a
 * variable that is already set). `useExamModule()` replaces it.
 */
let instance = { env: { EXAM_MODULE: "" }, adopt: true, examDir: null };

/** The realm the login form is expected to belong to. */
const realm = process.env.SAFELEARN_TEST_REALM || "safeLearn";

/** Identity provider the flow is expected to pass through. */
const identityProviderUrl = process.env.SAFELEARN_TEST_IDP_URL || "https://auth.unterrainer.info/";

/**
 * The path a session is opened on. It is protected, so requesting it starts the
 * OIDC flow.
 */
const entryPath = process.env.SAFELEARN_TEST_ENTRY_PATH || "/test";

/**
 * The page a fresh session is put on once the flow has completed. It is
 * addressed by path on purpose: where the flow lands on its own depends on
 * `lastVisitedUrl`, which is a preference of the shared demo account and
 * therefore not ours to rely on.
 */
export const contentPath = process.env.SAFELEARN_TEST_CONTENT_PATH || "/md/test-md-file.md";

const startupTimeoutMs = Number(process.env.SAFELEARN_TEST_STARTUP_TIMEOUT_MS || 120000);
const navigationTimeoutMs = Number(process.env.SAFELEARN_TEST_NAVIGATION_TIMEOUT_MS || 45000);
const headed = ["1", "true", "yes"].includes(String(process.env.SAFELEARN_TEST_HEADED).toLowerCase());

const accounts = {
  student: {
    username: process.env.SAFELEARN_TEST_STUDENT_USER || "student",
    password: process.env.SAFELEARN_TEST_STUDENT_PASSWORD || "student",
  },
  teacher: {
    username: process.env.SAFELEARN_TEST_TEACHER_USER || "teacher",
    password: process.env.SAFELEARN_TEST_TEACHER_PASSWORD || "teacher",
  },
  admin: {
    username: process.env.SAFELEARN_TEST_ADMIN_USER || "admin",
    password: process.env.SAFELEARN_TEST_ADMIN_PASSWORD || "admin",
  },
};

/** The roles every run of the content suite logs in as, once each. */
export const knownRoles = Object.keys(accounts);

/**
 * Accounts beside those: logged in only by the check that asks for one, so
 * they are not among `knownRoles`. `photoTeacher` is a teacher holding
 * `student-images` without `admin`, for the photo import's own-classes side
 * (`photo-import-without-admin`, docs-development.md).
 */
const extraAccounts = {
  photoTeacher: {
    username: process.env.SAFELEARN_TEST_PHOTO_TEACHER_USER || "phototeacher",
    password: process.env.SAFELEARN_TEST_PHOTO_TEACHER_PASSWORD || "phototeacher",
  },
};
const accountOf = (role) => accounts[role] ?? extraAccounts[role] ?? null;
const everyRole = () => [...knownRoles, ...Object.keys(extraAccounts)].join(", ");

/**
 * The hosts a page opened for a content check may talk to: the application
 * itself and the identity provider. Everything else is refused, so a check
 * cannot start depending on a content delivery network, a font service or a
 * diagram service by accident — and so `hostsContactedWhile` reports a request
 * to one of them whether or not it would have been answered.
 */
let reachableHosts = new Set([
  new URL(applicationUrl).host,
  new URL(identityProviderUrl).host,
]);

/**
 * What a host contacted by a page is to this run. A check reads this instead of
 * comparing host names, which are configuration and differ per deployment.
 */
export const hostKinds = Object.freeze({
  application: "application",
  identityProvider: "identity provider",
  external: "external",
});

/** Which of the three a host is. */
function hostKind(host) {
  if (host === new URL(applicationUrl).host) return hostKinds.application;
  if (host === new URL(identityProviderUrl).host) return hostKinds.identityProvider;
  return hostKinds.external;
}

/**
 * The preference block every content check starts from. It is stated in full
 * rather than inherited, because `POST /userattributes` serializes the whole
 * request body into one Keycloak attribute: a partial write erases the keys it
 * omits.
 *
 * `st: "h"` keeps `/` on the start page: a student with a course would land on
 * its lesson log. A check of a reader who never chose passes `st: undefined`,
 * and then `sl` decides about the shared account's `lastVisitedUrl`.
 * `vt: 1` is the teacher view; `vt == 0` is what downgrades a teacher to a
 * student.
 *
 * `tf`/`ntf` are the reader's two font choices by name and `t`/`nt` the
 * positions they used to be stored as. Both are stated, and they agree: 2 and 1
 * were Inter in the two directories on the day the enumeration order was
 * captured. A check that wants the migration path instead passes `tf: undefined`
 * and leaves the number to speak for itself.
 *
 * `tf` is deliberately not the typeface the deployment nominates for prose.
 * Every check downstream of this baseline reads a font off a page and means by
 * it "the one the reader chose"; if the baseline named the nominated face, a
 * page that had fallen back and a page that had honoured the choice would look
 * identical, and none of them could tell the two apart. Inter is a real choice
 * here precisely because Open Sans is the default.
 */
export const preferenceBaseline = Object.freeze({
  fs: 18,
  tf: "Inter",
  ntf: "Inter",
  t: 2,
  nt: 1,
  s: 1.6,
  // The colour scheme: 0 light, 1 dark, 2 the device's; and the theme's name.
  dm: 0,
  th: "tabellenbuch",
  sl: 0,
  st: "h",
  vt: 1,
  va: 0,
  ve: 0,
  // The interface language and format (`ui-language`), at their defaults: the
  // accounts are shared, so a check that switches either writes it back with
  // the rest of the block, and every other check finds the defaults.
  lang: "en",
  loc: "de-AT",
  // The material view closed (`reader-topic-tabs`) and no course chosen
  // (`reader-lesson-guide`): the tree, as a reader without a course has it.
  sv: "t",
  gc: 0,
});

/**
 * The views the same Markdown source is served in, how each is addressed, and
 * what shows it.
 *
 * All three are served `<body style="display: none">` and stay that way until
 * something clears it. `shownBy` names that something: the two page views wait
 * for the session's preferences and are shown by `revealPage()` in
 * `obsidian-page.js`; a deck loads none of that and is shown by the script at
 * the end of its own body, once Reveal reports ready. The name is for the
 * failure `render()` raises when a view is never shown — the fact it waits on is
 * the same for all three, the owner that writes it is not.
 */
const views = {
  page: {
    query: null,
    root: "#markdown-content",
    shownBy: "revealPage() in obsidian-page.js, when the session's preferences arrive",
  },
  presentation: {
    query: "reveal=true",
    root: "#revealContent",
    shownBy: "the deck's own reveal script, when Reveal reports ready",
  },
  document: {
    query: "document=true",
    root: "#markdown-content",
    shownBy: "revealPage() in obsidian-page.js, when the session's preferences arrive",
  },
};

// ################### Application lifecycle ###################

/** `null`, or `{ adopted, child, output }` for the instance under test. */
let server = null;
let browser = null;
const openContexts = new Set();

/** Role -> promise of the session shared by every check that asks for it. */
const sharedSessions = new Map();

/** How many complete OIDC flows this process has walked. */
let logins = 0;

/**
 * The number of real logins this run has performed. Every one of them is a
 * round-trip against a public identity provider shared with other people, so
 * the count is asserted rather than assumed.
 */
export function loginCount() {
  return logins;
}

/**
 * Asks the configured port for a response. Any answer counts, including a
 * redirect: `app.listen` only runs once the initial `scanFiles` has resolved, so
 * a socket that answers at all is a meaningful readiness signal.
 */
async function answers(timeoutMs) {
  try {
    await fetch(`${applicationUrl}${entryPath}`, {
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Makes sure the application is reachable. Adopts an instance that is already
 * listening, otherwise starts one from the working tree.
 */
async function ensureServer() {
  if (server) return server;

  if (await answers(3000)) {
    if (!instance.adopt) {
      throw new Error(
        `Something already answers on ${applicationUrl}. The exam-module checks need an instance of ` +
          `their own, started with a database created for this run, and never adopt one. Stop ` +
          `whatever listens there, or point SAFELEARN_TEST_EXAM_PORT at a free port the realm accepts ` +
          `as a redirect.`
      );
    }
    server = { adopted: true, child: null, output: [] };
    return server;
  }

  await waitForFreePort(Number(port));

  const output = [];
  // `node app.js`, not `npm start`: nodemon would restart the server on any file
  // touched during a run and leaves a process tree that is awkward to kill.
  const child = spawn(process.execPath, ["app.js"], {
    cwd: projectRoot,
    env: {
      ...process.env,
      NEXT_PUBLIC_PORT: String(port),
      NEXT_PUBLIC_SERVER_URL: applicationUrl,
      ...instance.env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => output.push(chunk.toString()));
  child.stderr.on("data", (chunk) => output.push(chunk.toString()));

  let exit = null;
  child.once("exit", (code, signal) => {
    exit = { code, signal };
  });

  server = { adopted: false, child, output };

  const deadline = Date.now() + startupTimeoutMs;
  while (Date.now() < deadline && !exit) {
    if (await answers(3000)) return server;
    await delay(250);
  }

  await stopServer();
  const ended = exit ? ` It exited with code ${exit.code}, signal ${exit.signal}.` : "";
  throw new Error(
    `SafeLearn did not answer on ${applicationUrl} within ${startupTimeoutMs} ms.${ended}\n` +
      `--- application output ---\n${output.join("") || "(none)"}\n--- end of application output ---`
  );
}

/**
 * Whether the instance under test is still the one this run started: its
 * process has not exited. Sessions are held in that process's memory, so a
 * restart - by a supervisor, or by a run that started it again - would discard
 * every one of them, and answering again afterwards proves nothing. An adopted
 * instance is not this run's process, so for it the question can only be
 * whether it still answers.
 */
export async function applicationStillRunning() {
  if (!server) return false;
  if (!server.adopted) {
    return server.child.exitCode === null && server.child.signalCode === null;
  }
  return answers(3000);
}

/**
 * Restarts the instance this run started, keeping its exam database: the
 * process ends and a new one starts against the same directory. Every
 * session held in the old process's memory is gone; `reauthenticate` brings a
 * session back through the identity provider's single sign-on, without a new
 * login. `env`, if given, is merged into the instance's environment from this
 * start on.
 */
export async function restartApplication({ env } = {}) {
  if (!server || server.adopted) throw new Error("Only an instance this run started can be restarted.");
  if (env) instance.env = { ...instance.env, ...env };
  await stopServer({ keepExamDir: true });
  await ensureServer();
}

/**
 * Takes `session` through the application's login flow again after a
 * restart. The identity provider still knows the browser, so no form is
 * filled in and no login is counted.
 */
export async function reauthenticate(session) {
  await session.page.goto(`${applicationUrl}${contentPath}`, { waitUntil: "domcontentloaded" });
  const identity = await readIdentity(session.page);
  if (identity?.username !== accountOf(session.role).username) {
    throw new Error(`The ${session.role} session did not come back after the restart (it is ${identity?.username ?? "nobody"}).`);
  }
}

/** Stops the application, but only if this run is the one that started it. */
async function stopServer({ keepExamDir = false } = {}) {
  const running = server;
  server = null;
  if (running && !running.adopted) {
    const child = running.child;
    if (child && child.exitCode === null && child.signalCode === null) {
      const ended = new Promise((resolve) => child.once("exit", resolve));
      child.kill("SIGTERM");
      const hard = setTimeout(() => child.kill("SIGKILL"), 5000);
      await ended;
      clearTimeout(hard);
    }
  }
  if (!keepExamDir) removeExamDir();
}

// ################### The exam-module instance ###################

/**
 * Moves this run to an instance with the exam module switched on, against a
 * database in a directory created for this run alone and removed when the run
 * ends - by success, failure or interruption (`browser-verification`). Called
 * once, before the first session; the checks then address `applicationUrl` as
 * usual.
 *
 * The instance listens on a port of its own (`SAFELEARN_TEST_EXAM_PORT`,
 * default 8089, one the demo realm accepts as a redirect and the WYSIWYG
 * container, on 8081, does not occupy), and is never
 * adopted: an instance this run did not start holds a database this run did
 * not create.
 */
export function useExamModule({ env = {} } = {}) {
  if (server || browser) {
    throw new Error("useExamModule() has to be called before the first session of a run.");
  }
  port = process.env.SAFELEARN_TEST_EXAM_PORT || "8089";
  applicationUrl = `http://localhost:${port}`;
  reachableHosts = new Set([new URL(applicationUrl).host, new URL(identityProviderUrl).host]);
  const examDir = mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-run-"));
  instance = {
    // No school periods unless a check restarts with them, and the default
    // retention period, whatever the shell running the suite has set.
    env: { EXAM_MODULE: "on", EXAM_DB_PATH: path.join(examDir, "exam.sqlite"), SCHOOL_PERIODS: "", EXAM_RETENTION_YEARS: "", ...env },
    adopt: false,
    examDir,
  };
  return { databasePath: instance.env.EXAM_DB_PATH, directory: examDir };
}

/** Removes this run's exam database directory. Synchronous, so `exit` can call it. */
function removeExamDir() {
  if (!instance.examDir) return;
  try {
    rmSync(instance.examDir, { recursive: true, force: true });
  } catch {
    // Already gone, or the next run's mkdtemp picks another name anyway.
  }
  instance.examDir = null;
}

/** What the instance this run started has printed so far. */
export function applicationOutput() {
  return server ? server.output.join("") : "";
}

// ################### Instances without an identity provider ###################

/**
 * The port instances without an identity provider listen on
 * (`SAFELEARN_TEST_ANONYMOUS_PORT`, default 8092). Nothing redirects to it, so
 * the realm needs no entry for it; it only has to stay clear of 8093, the
 * WYSIWYG container's 8081 and the exam-module instance's 8089, and of 8090,
 * where `tools/test-run.mjs` moves the exam-module instances of the shared
 * lane. One such instance runs at a time.
 */
const anonymousPort = Number(process.env.SAFELEARN_TEST_ANONYMOUS_PORT || 8092);

/** The instance `startAnonymous` started and has not stopped yet, or null. */
let anonymousServer = null;

/**
 * The environment an instance without an identity provider is started with:
 * whatever the caller names over a baseline that a developer's shell or `.env`
 * cannot change underneath the checks. Every variable this change reads is
 * passed explicitly - as empty where it is meant to be absent - because dotenv
 * never overrides a variable that is already set, not even an empty one. No
 * `SESSION_SECRET` either, since such an instance has to start without one.
 */
function anonymousEnvironment(port, env) {
  return {
    ...process.env,
    NEXT_PUBLIC_PORT: String(port),
    NEXT_PUBLIC_SERVER_URL: `http://localhost:${port}`,
    AUTH: "none",
    READER_ROLES: "",
    EXAM_MODULE: "",
    SESSION_SECRET: "",
    ...env,
  };
}

/** Spawns `app.js` from the working tree. */
function spawnApplication({ cwd = projectRoot, env }) {
  const output = [];
  const child = spawn(process.execPath, [path.join(projectRoot, "app.js")], {
    cwd,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => output.push(chunk.toString()));
  child.stderr.on("data", (chunk) => output.push(chunk.toString()));
  const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  return { child, output, exited };
}

/** How long a start waits for its port to be released, by the instance before it or anything else. */
const portFreeTimeoutMs = 15000;

/** Whether nothing listens on `port`: a listen on it succeeds (and is closed again at once). */
function portIsFree(port) {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(false));
    probe.listen({ port, host: "0.0.0.0", exclusive: true }, () => probe.close(() => resolve(true)));
  });
}

/**
 * Waits until nothing listens on `port`, for up to `portFreeTimeoutMs`: an
 * instance that was just stopped, or one a killed run left behind, may hold
 * it a moment longer. Fails naming the port instead of letting the next start
 * die with EADDRINUSE in its own output.
 */
async function waitForFreePort(port) {
  const deadline = Date.now() + portFreeTimeoutMs;
  while (!(await portIsFree(port))) {
    if (Date.now() >= deadline) {
      throw new Error(
        `Port ${port} is still taken after ${portFreeTimeoutMs} ms, without answering HTTP. Something else listens there ` +
          `(see \`ss -ltnp | grep :${port}\`), possibly an instance a killed test run left behind, or another run on this machine.`
      );
    }
    await delay(250);
  }
}

/** Whether `url` answers at all, a redirect included. */
async function answersAt(url, timeoutMs) {
  try {
    await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
    return true;
  } catch {
    return false;
  }
}

/** Ends a spawned instance, by SIGTERM and after five seconds by SIGKILL. */
async function stopSpawned(spawned) {
  const { child, exited } = spawned;
  if (child.exitCode === null && child.signalCode === null) {
    child.kill("SIGTERM");
    const hard = setTimeout(() => child.kill("SIGKILL"), 5000);
    await exited;
    clearTimeout(hard);
  }
}

/**
 * Starts an instance from the working tree without an identity provider
 * (`AUTH=none`), whose readers hold `readerRoles` (a list, or the raw
 * `READER_ROLES` string), and hands back a reader: a browser page in a context
 * of its own that has opened the start page directly, without any login.
 *
 * The answer is `{ url, reader(), output(), stop() }`. `reader()` opens one more
 * reader in a fresh browser context, holding no cookie for the instance, so a
 * check can compare two browsers. Each reader is shaped like a session -
 * `{ role, page, context, baseUrl, close }` - so `render` and `setPreferences`
 * take it as they take a session.
 *
 * Fails, with the instance's output, when it does not answer within the
 * startup timeout or the start page shows anything but application content.
 */
export async function startAnonymous({ readerRoles = [], env = {} } = {}) {
  if (anonymousServer) {
    throw new Error("An instance without an identity provider is already running; stop it first.");
  }
  const url = `http://localhost:${anonymousPort}`;
  if (await answersAt(url, 3000)) {
    throw new Error(
      `Something already answers on ${url}. Stop it, or point SAFELEARN_TEST_ANONYMOUS_PORT at a free port.`
    );
  }
  await waitForFreePort(anonymousPort);
  const roles = Array.isArray(readerRoles) ? readerRoles.join(",") : String(readerRoles);
  const spawned = spawnApplication({ env: anonymousEnvironment(anonymousPort, { READER_ROLES: roles, ...env }) });
  anonymousServer = spawned;

  let exit = null;
  spawned.exited.then((result) => (exit = result));
  const deadline = Date.now() + startupTimeoutMs;
  let ready = false;
  while (Date.now() < deadline && !exit) {
    if (await answersAt(`${url}/`, 3000)) {
      ready = true;
      break;
    }
    await delay(250);
  }
  if (!ready) {
    await stopSpawned(spawned);
    anonymousServer = null;
    const ended = exit ? ` It exited with code ${exit.code}, signal ${exit.signal}.` : "";
    throw new Error(
      `SafeLearn without an identity provider did not answer on ${url} within ${startupTimeoutMs} ms.${ended}\n` +
        `--- application output ---\n${spawned.output.join("") || "(none)"}\n--- end of application output ---`
    );
  }

  const label = roles.length > 0 ? `reader holding ${roles}` : "reader without roles";
  const reader = async () => {
    const running = await ensureBrowser();
    const context = await running.createBrowserContext();
    openContexts.add(context);
    const page = await context.newPage();
    trackPage(page, "reader");
    page.setDefaultNavigationTimeout(navigationTimeoutMs);
    page.setDefaultTimeout(navigationTimeoutMs);
    await page.goto(`${url}/`, { waitUntil: "domcontentloaded" });
    const landed = new URL(page.url());
    if (landed.origin !== url) {
      await closeSession(context);
      throw new Error(`The start page of ${url} sent the ${label} to ${page.url()}, which is not the instance.`);
    }
    try {
      await page.waitForSelector("#markdown-content", { timeout: navigationTimeoutMs });
    } catch {
      await closeSession(context);
      throw new Error(
        `The start page of ${url} showed the ${label} no application content. The page ended up at ${page.url()}.`
      );
    }
    return { role: label, page, context, baseUrl: url, close: () => closeSession(context) };
  };

  return {
    url,
    reader,
    output: () => spawned.output.join(""),
    async stop() {
      await stopSpawned(spawned);
      if (anonymousServer === spawned) anonymousServer = null;
    },
  };
}

/**
 * Starts `app.js` with `env` (merged over the baseline of `startAnonymous`, so
 * pass `AUTH` explicitly) in `cwd`, and resolves once the process has ended on
 * its own with a non-zero exit code, to everything it printed. Fails when it is
 * still running after the startup timeout or ever answers HTTP: a refused start
 * that serves anything is no refusal.
 */
export async function expectRefusedStart(env, { cwd = projectRoot } = {}) {
  const url = `http://localhost:${anonymousPort}`;
  if (await answersAt(url, 3000)) {
    throw new Error(`Something already answers on ${url}; a refused start could not be told from it.`);
  }
  await waitForFreePort(anonymousPort);
  const spawned = spawnApplication({ cwd, env: anonymousEnvironment(anonymousPort, env) });
  let exit = null;
  spawned.exited.then((result) => (exit = result));
  const deadline = Date.now() + startupTimeoutMs;
  while (Date.now() < deadline && !exit) {
    if (await answersAt(url, 1000)) {
      await stopSpawned(spawned);
      throw new Error(
        `SafeLearn started with ${JSON.stringify(env)} answered on ${url}, and it should have refused to start.\n` +
          `--- application output ---\n${spawned.output.join("")}\n--- end of application output ---`
      );
    }
    await delay(250);
  }
  if (!exit) {
    await stopSpawned(spawned);
    throw new Error(`SafeLearn started with ${JSON.stringify(env)} neither served nor ended within ${startupTimeoutMs} ms.`);
  }
  if (exit.code === 0 || exit.code === null) {
    throw new Error(
      `SafeLearn started with ${JSON.stringify(env)} ended with code ${exit.code}, signal ${exit.signal}, ` +
        `rather than refusing with a non-zero exit code.`
    );
  }
  return spawned.output.join("");
}

// ################### Browser ###################

async function ensureBrowser() {
  if (browser) return browser;
  await rm(profileDir, { recursive: true, force: true });
  await mkdir(runtimeDir, { recursive: true });
  browser = await puppeteer.launch({
    headless: !headed,
    userDataDir: profileDir,
    defaultViewport: { width: 1400, height: 900 },
  });
  // Every page of the run is tracked, including one a check opens itself with
  // `context.newPage()`, so a failure leaves evidence of it too. Pages the
  // harness opens are tracked right where it opens them, before their first
  // navigation; this listener catches the rest.
  browser.on("targetcreated", async (target) => {
    if (target.type() !== "page") return;
    const page = await target.page().catch(() => null);
    if (page) trackPage(page);
  });
  return browser;
}

// ################### Console errors and failure evidence ###################

/** Page -> `{ label, errors }` for every page of this run that is still open. */
const trackedPages = new Map();

/**
 * Starts collecting what `page` logs as an error: `console.error` calls and
 * uncaught exceptions. `label` names the page in the evidence of a failed
 * check — the role of its session, as a rule. Safe to call more than once; a
 * later call with a label only renames the page.
 *
 * Exported so the harness's own check can attach it to a page of its own.
 */
export function trackPage(page, label) {
  const known = trackedPages.get(page);
  if (known) {
    if (label) known.label = label;
    return known;
  }
  const entry = { label: label ?? null, errors: [] };
  trackedPages.set(page, entry);
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    // A failed load says only "Failed to load resource"; the address is in its location.
    const text = message.text();
    const where = text.startsWith("Failed to load resource") ? message.location()?.url : null;
    entry.errors.push(where ? `${text} (${where})` : text);
  });
  page.on("pageerror", (error) => entry.errors.push(`uncaught: ${error?.message ?? String(error)}`));
  page.once("close", () => trackedPages.delete(page));
  return entry;
}

/**
 * The errors `page` has logged since the current check started (see
 * `forgetConsoleErrors`), in the order it logged them.
 */
export function consoleErrors(page) {
  return [...(trackedPages.get(page)?.errors ?? [])];
}

/** Starts the console-error record of every tracked page afresh; called before each check. */
export function forgetConsoleErrors() {
  for (const entry of trackedPages.values()) entry.errors.length = 0;
}

/** Where a failed check's evidence goes. Listed in `.gitignore`. */
export const evidenceDir = path.join(import.meta.dirname, ".evidence");

/** A test name as a directory name: lowercase words joined by dashes, bounded in length. */
function slug(name) {
  const words = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return words.slice(0, 120).replace(/-+$/, "") || "unnamed";
}

/** `work()`, or `null` once `ms` have passed or it fails: evidence never holds up a run. */
async function bounded(work, ms = 10_000) {
  let timer;
  try {
    return await Promise.race([
      work().catch(() => null),
      new Promise((resolve) => (timer = setTimeout(() => resolve(null), ms))),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Writes the evidence of one failed check into `directory`: per tracked page,
 * its URL, a full-page screenshot, its document and the console errors it
 * logged during the check. Returns the number of pages written.
 *
 * No cookie and no storage is read: the tokens of a session live in its
 * server-side session and in cookies, never in the document.
 */
export async function writeEvidence(directory, { error } = {}) {
  await mkdir(directory, { recursive: true });
  const used = new Map();
  let written = 0;
  for (const [page, entry] of [...trackedPages]) {
    if (page.isClosed()) continue;
    const base = entry.label ?? "page";
    const seen = used.get(base) ?? 0;
    used.set(base, seen + 1);
    const name = seen === 0 ? base : `${base}-${seen + 1}`;
    const file = (suffix) => path.join(directory, `${name}-${suffix}`);
    await writeFile(file("url.txt"), `${page.url()}\n`);
    await bounded(() => page.screenshot({ path: file("screenshot.png"), fullPage: true }));
    const dom = await bounded(() => page.evaluate(() => document.documentElement.outerHTML));
    await writeFile(file("dom.html"), dom ?? "(the document could not be read)\n");
    await writeFile(file("console.txt"), entry.errors.length > 0 ? `${entry.errors.join("\n")}\n` : "(no console errors)\n");
    written++;
  }
  if (error) {
    // The runner wraps the check's own error (ERR_TEST_FAILURE); the stack that
    // names the line of the check is in its causes.
    const chain = [];
    for (let link = error; link && chain.length < 5; link = link.cause) chain.push(link.stack ?? link.message ?? String(link));
    await writeFile(path.join(directory, "failure.txt"), `${chain.join("\n--- caused by ---\n")}\n`);
  }
  return written;
}

/**
 * Registers, for the test file `testFile` (pass `import.meta.filename`), the
 * hooks that keep evidence of a failed browser check: before each check the
 * console-error record starts afresh, and after a check that failed — by an
 * assertion, a timeout or an error — `writeEvidence` writes into
 * `test/.evidence/<file>/<test-name>/`, and the check's output names that
 * directory in one line.
 *
 * The file's evidence directory is emptied when this is called, at the start
 * of the file's run, so what lies there belongs to its last run, and a run
 * that passes leaves it empty.
 *
 * The runner's `beforeEach` and `afterEach` are handed in rather than
 * imported, so the harness stays free of the test framework; `afterEach`'s
 * context is read for `passed`, `error`, `fullName` and `diagnostic`, which
 * `node:test` provides.
 */
export function keepEvidenceOnFailure(testFile, { beforeEach, afterEach }) {
  const fileDir = path.join(evidenceDir, path.basename(testFile).replace(/\.test\.js$|\.js$/, ""));
  rmSync(fileDir, { recursive: true, force: true });
  beforeEach(() => forgetConsoleErrors());
  afterEach(async (context) => {
    if (context.passed !== false) return;
    const directory = path.join(fileDir, slug(context.fullName ?? context.name));
    const pages = await writeEvidence(directory, { error: context.error });
    context.diagnostic(`evidence of ${pages} page(s): ${path.relative(projectRoot, directory)}/`);
  });
}

async function closeBrowser() {
  const running = browser;
  browser = null;
  openContexts.clear();
  if (!running) return;
  await running.close().catch(() => {});
  await rm(profileDir, { recursive: true, force: true }).catch(() => {});
}

// ################### Authentication ###################

/**
 * Builds the failure an unfinished login raises. The role and the URL the flow
 * stopped at are the two pieces of information that tell a wrong password apart
 * from an unregistered redirect URI.
 */
async function loginFailure(page, role, reason) {
  const stoppedAt = page.url();
  let screenshot = null;
  try {
    await mkdir(runtimeDir, { recursive: true });
    screenshot = path.join(runtimeDir, `failure-${role}-${process.pid}.png`);
    await page.screenshot({ path: screenshot });
  } catch {
    screenshot = null;
  }
  const shot = screenshot ? ` A screenshot is at ${path.relative(projectRoot, screenshot)}.` : "";
  return new Error(
    `Verification as "${role}" failed: ${reason}. The flow stopped at ${stoppedAt}.${shot}`
  );
}

/**
 * Reads who the session belongs to, from inside the page and with its own
 * cookies. Only the username is carried back out — the endpoint also returns
 * tokens, which have no business in a test process.
 */
async function readIdentity(page) {
  return page.evaluate(async (url) => {
    try {
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) return null;
      const user = await response.json();
      return { username: user.preferred_username ?? null, name: user.name ?? null };
    } catch {
      return null;
    }
  }, `${applicationUrl}/userattributes`);
}

/**
 * Walks the OIDC flow and leaves the page on authenticated application content.
 * Success is asserted positively: the flow fails by redirecting, not by
 * throwing, so "no exception was raised" proves nothing.
 */
async function logIn(page, role, account) {
  await page.goto(`${applicationUrl}${entryPath}`, { waitUntil: "domcontentloaded" });

  // Addressed by form semantics, not by the ids of the realm's current theme.
  const form = await page.$('form:has(input[type="password"])');
  const usernameField = form && (await form.$('input[name="username"], input[autocomplete="username"]'));
  const passwordField = form && (await form.$('input[type="password"]'));
  if (!form || !usernameField || !passwordField) {
    throw await loginFailure(page, role, "login form not recognized");
  }

  const action = await form.evaluate((element) => element.action);
  if (!action.includes(`/realms/${realm}/`)) {
    throw await loginFailure(
      page,
      role,
      `login form does not belong to realm "${realm}" (it posts to ${action})`
    );
  }

  await usernameField.type(account.username);
  await passwordField.type(account.password);
  const submit = await form.$('[type="submit"]');
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    submit ? click(page, 'form:has(input[type="password"]) [type="submit"]') : form.evaluate((element) => element.submit()),
  ]);

  if (new URL(page.url()).origin !== new URL(applicationUrl).origin) {
    const provider = new URL(identityProviderUrl).host;
    throw await loginFailure(
      page,
      role,
      new URL(page.url()).host === provider
        ? "the flow never left the identity provider"
        : "the flow did not return to the application"
    );
  }
  if (await page.$('input[type="password"]')) {
    throw await loginFailure(page, role, "the flow ended back on a login form");
  }

  // Address the content by path rather than trusting where the flow landed:
  // `/` resolves to the shared account's `lastVisitedUrl` when it is configured
  // to, and that is a preference no check may depend on.
  await page.goto(`${applicationUrl}${contentPath}`, { waitUntil: "domcontentloaded" });
  if (!(await page.$("#markdown-content"))) {
    throw await loginFailure(page, role, "the application did not render its page shell");
  }

  const identity = await readIdentity(page);
  if (!identity?.username) {
    throw await loginFailure(page, role, "the application does not consider the session authenticated");
  }
  if (identity.username !== account.username) {
    throw await loginFailure(
      page,
      role,
      `the session belongs to "${identity.username}" instead of "${account.username}"`
    );
  }
  return identity;
}

// ################### Sessions ###################

/**
 * Paths of the application a session's page is currently made to hang on, by
 * page. Filled by `whileUnanswered`, read by the interception below.
 */
const unanswered = new WeakMap();

/** Per page, the pathnames `holdRequests` holds, each with the requests held so far. */
const held = new WeakMap();

/**
 * Runs `load` with every request the session makes to `pathname` left open —
 * neither answered nor refused — and releases it afterwards.
 *
 * Hanging rather than refusing, because the two are not the same situation for
 * this application: a refused `/userattributes` rejects the fetch in
 * `getUserAttributes`, whose `catch` reloads the page, so the page would never
 * sit still long enough to show what it does while it waits. A request that
 * never answers is the case a bounded wait exists for.
 *
 * Only a session that intercepts requests can do this — `sharedSession` does,
 * `openSession` does not.
 */
export async function whileUnanswered(session, pathname, load) {
  const paths = unanswered.get(session.page);
  if (!paths) {
    throw new Error(
      `The ${session.role} session does not intercept its requests, so ${pathname} cannot be ` +
        `left unanswered. Use sharedSession("${session.role}").`
    );
  }
  paths.add(pathname);
  try {
    return await load();
  } finally {
    paths.delete(pathname);
  }
}

/**
 * Holds every GET the session makes to `pathname` from now on, unanswered,
 * until `release()` lets the held ones go on to the server and stops holding.
 * `count()` says how many are held. For what a page shows while its data is
 * on the way, such as an undo notice waiting for the redraw. Only a session
 * that intercepts requests can do this, as with `whileUnanswered`.
 */
export function holdRequests(session, pathname) {
  const paths = held.get(session.page);
  if (!paths) {
    throw new Error(`The ${session.role} session does not intercept its requests, so ${pathname} cannot be held. Use sharedSession("${session.role}").`);
  }
  const requests = [];
  paths.set(pathname, requests);
  return {
    count: () => requests.length,
    release: () => {
      if (paths.get(pathname) === requests) paths.delete(pathname);
      for (const request of requests.splice(0)) request.continue().catch(() => {});
    },
  };
}

/**
 * Refuses every request to a host that is neither the application nor the
 * identity provider, and records which hosts were turned away so a check can
 * report on them.
 *
 * The application's own hot-reload stream is refused too. It is an endless
 * server-sent-events response, and a page that opens one holds a connection for
 * as long as it lives. A check walks dozens of pages through one browser page,
 * so those connections pile up against the browser's per-host connection limit
 * until navigations start queueing behind them for tens of seconds. The script
 * that opens the stream is still in the markup and can still be asserted; only
 * the stream itself is refused.
 */
async function refuseForeignHosts(page, refused) {
  await page.setRequestInterception(true);
  unanswered.set(page, new Set());
  held.set(page, new Map());
  page.on("request", (request) => {
    const resume = () => request.continue().catch(() => {});
    const address = request.url();
    if (/^(data|blob|about|chrome-extension):/i.test(address)) {
      resume();
      return;
    }
    let parsed;
    try {
      parsed = new URL(address);
    } catch {
      resume();
      return;
    }
    if (parsed.host === new URL(applicationUrl).host && parsed.pathname === "/hot-reload") {
      request.abort("blockedbyclient").catch(() => {});
      return;
    }
    // Neither continued nor aborted: the request stays open for as long as
    // `whileUnanswered` holds the path, which is what a request that never
    // answers looks like from inside the page.
    if (unanswered.get(page)?.has(parsed.pathname)) return;
    const holding = request.method() === "GET" ? held.get(page)?.get(parsed.pathname) : undefined;
    if (holding) {
      holding.push(request);
      return;
    }
    if (reachableHosts.has(parsed.host)) {
      resume();
      return;
    }
    refused.add(parsed.host);
    request.abort("blockedbyclient").catch(() => {});
  });
}

/**
 * Opens one session: its own browser context, a completed OIDC flow, and a page
 * on authenticated application content.
 */
async function newSession(role, { confineToKnownHosts = false } = {}) {
  const account = accountOf(role);
  if (!account) {
    throw new Error(`Unknown role "${role}". Known roles: ${everyRole()}.`);
  }

  await ensureServer();
  const running = await ensureBrowser();
  const context = await running.createBrowserContext();
  openContexts.add(context);

  const page = await context.newPage();
  trackPage(page, role);
  page.setDefaultNavigationTimeout(navigationTimeoutMs);
  page.setDefaultTimeout(navigationTimeoutMs);

  const refusedHosts = new Set();
  if (confineToKnownHosts) await refuseForeignHosts(page, refusedHosts);

  try {
    logins++;
    const identity = await logIn(page, role, account);
    return {
      role,
      username: identity.username,
      page,
      context,
      refusedHosts,
      close: () => closeSession(context),
    };
  } catch (error) {
    await closeSession(context);
    throw error;
  }
}

/**
 * Hands back a browser page that has completed the Keycloak login for `role` and
 * is displaying authenticated application content. Starts the application if
 * nothing is listening yet, and throws if the flow ends anywhere else.
 *
 * Each role gets its own browser context, so sessions in one run share neither
 * cookies nor storage and the order they are opened in does not matter. The
 * session belongs to the caller, who closes it.
 */
export async function openSession(role) {
  return newSession(role);
}

/**
 * Hands back the one session this run uses for `role`, logging in on first use.
 * Released by `shutdown()`, never by the caller: the point of sharing it is that
 * the number of logins follows from the roles the checks need rather than from
 * how many files the checks live in. It starts with the baseline preferences,
 * whatever the account held before.
 *
 * Pages of a shared session only reach the application and the identity
 * provider. Everything a corpus page addresses elsewhere is asserted as the
 * address that was emitted.
 */
export async function sharedSession(role) {
  if (!accountOf(role)) {
    throw new Error(`Unknown role "${role}". Known roles: ${everyRole()}.`);
  }
  let pending = sharedSessions.get(role);
  if (!pending) {
    pending = newSession(role, { confineToKnownHosts: true }).then(async (session) => {
      // A new account starts in the student view, a used one wherever it was left.
      await setPreferences(session, {});
      return {
        ...session,
        close() {
          throw new Error(
            `The shared ${role} session is released by shutdown(), not by a check. ` +
              `Use openSession("${role}") if a check needs a session of its own.`
          );
        },
      };
    });
    // A failed login must not be remembered as "the" session for this role.
    pending.catch(() => sharedSessions.delete(role));
    sharedSessions.set(role, pending);
  }
  return pending;
}

/**
 * The roles a shared session has been opened for in this run, in the order they
 * were first asked for. A run of selected content modules uses only some roles,
 * so its login count is asserted against these rather than against every role.
 */
export function sharedRoles() {
  return [...sharedSessions.keys()];
}

/**
 * Asks the application who it thinks the session belongs to, right now. Useful
 * for proving that two sessions in one run really are two sessions.
 */
export async function currentUser(session) {
  const identity = await readIdentity(session.page);
  return identity?.username ?? null;
}

/**
 * The bearer access token backing `session`, read from inside the page with
 * its own cookies, the same way `readIdentity` reads a username.
 *
 * `readIdentity` deliberately keeps tokens out of test code — until now no
 * check needed one. The directory-search check does: it exercises a route
 * that accepts a bearer token instead of a session cookie, and the only token
 * this harness can hand it is the one already sitting in the session it just
 * completed a real Authorization Code flow for. This is scoped to that one
 * need; every other check stays on `readIdentity`.
 */
export async function accessToken(session) {
  return session.page.evaluate(async (url) => {
    try {
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) return null;
      const user = await response.json();
      return typeof user.accessToken === "string" ? user.accessToken : null;
    } catch {
      return null;
    }
  }, `${applicationUrl}/userattributes`);
}

/**
 * The display name Keycloak issued for `session`'s account — `req.user.name`,
 * read the same way `readIdentity` reads a username. Needed because the
 * account's username and its display name are not the same string on this
 * realm (`student` logs in as `student`, but is named "Stu Dent"), so a
 * directory-search-by-name check needs the name, not the credential.
 */
export async function displayName(session) {
  const identity = await readIdentity(session.page);
  return identity?.name ?? null;
}

/** Releases a session. Safe to call more than once. */
async function closeSession(context) {
  if (!openContexts.delete(context)) return;
  await context.close().catch(() => {});
}

/**
 * Ends the run: closes every context and the browser, and stops the application
 * if this run started it. An adopted instance is left alone.
 */
export async function shutdown() {
  sharedSessions.clear();
  for (const context of [...openContexts]) await closeSession(context);
  await closeBrowser();
  await stopServer();
  if (anonymousServer) {
    await stopSpawned(anonymousServer);
    anonymousServer = null;
  }
}

// ################### Roles ###################

/**
 * The Keycloak client whose roles count as this application's roles. Read from
 * `keycloak.json` in the working directory, the same file `utils.js` reads. A
 * deployment that keeps its configuration elsewhere falls back to the client the
 * token was issued to.
 */
function configuredResource() {
  try {
    return JSON.parse(readFileSync("keycloak.json", "utf8")).resource ?? null;
  } catch {
    return null;
  }
}

/**
 * The roles a session actually carries, so a check can derive what it is allowed
 * to see instead of hardcoding the group memberships of an account nobody here
 * owns.
 *
 * The set holds the client roles, the LDAP groups the application resolved
 * (already renamed `teachers` -> `teacher` and `students` -> `student` by
 * `getLdapGroups`), and the account's own display name — the three things a
 * `@@@` directive can address. Values are trimmed and lowercased, the way
 * `utils.js` normalizes the roles it compares them against.
 *
 * `GET /userattributes` answers with the whole user, tokens included. Only the
 * role set crosses back out of the page.
 */
export async function roles(session) {
  const answer = await session.page.evaluate(
    async (url, configuredResourceName) => {
      try {
        const response = await fetch(url, { credentials: "include" });
        if (!response.ok) return { error: `the application answered ${response.status}` };
        const user = await response.json();
        const token = user?.accessTokenDecoded ?? {};
        const resource = configuredResourceName || token.azp || null;
        const clientRoles = resource ? token.resource_access?.[resource]?.roles ?? [] : [];
        let calculated = {};
        try {
          calculated = JSON.parse(user?.rolesCalculated ?? "{}") ?? {};
        } catch {
          calculated = {};
        }
        return {
          clientRoles: Array.isArray(clientRoles) ? clientRoles : [],
          groups: Object.keys(calculated).filter((group) => calculated[group]),
          name: typeof user?.name === "string" ? user.name : null,
        };
      } catch (error) {
        return { error: String(error) };
      }
    },
    `${applicationUrl}/userattributes`,
    configuredResource()
  );

  if (!answer || answer.error) {
    throw new Error(
      `Could not read the roles of the ${session.role} session: ${answer?.error ?? "no answer"}.`
    );
  }

  const carried = new Set();
  const add = (value) => {
    if (typeof value !== "string") return;
    const normalized = value.trim().toLowerCase();
    if (normalized) carried.add(normalized);
  };
  answer.clientRoles.forEach(add);
  answer.groups.forEach(add);
  add(answer.name);
  return carried;
}

/**
 * How often this session has made the application fetch its account from the
 * identity provider, counted by `fetchAccount` in
 * `middlewares/keycloak-middleware.js`.
 *
 * Read before and after something the session does, the difference is the number
 * of lookups that thing cost. The count lives on the session rather than on one
 * request because it has to be readable from a second request: those lookups
 * happen between the application and Keycloak, where the browser cannot see
 * them.
 *
 * `GET /userattributes` performs none itself, so asking does not change the
 * answer.
 */
export async function accountLookups(session) {
  const counted = await session.page.evaluate(async (url) => {
    try {
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) return { error: `the application answered ${response.status}` };
      const user = await response.json();
      return { count: user?.accountLookups ?? 0 };
    } catch (error) {
      return { error: String(error) };
    }
  }, `${applicationUrl}/userattributes`);

  if (!counted || counted.error) {
    throw new Error(
      `Could not read the lookup count of the ${session.role} session: ${counted?.error ?? "no answer"}.`
    );
  }
  return counted.count;
}

// ################### Preferences ###################

/**
 * The preference block the application is rendering this session with: the
 * account's, for a session, and the browser's cookie, for a reader of an
 * instance without an identity provider.
 */
export async function effectivePreferences(session) {
  return session.page.evaluate(async (url) => {
    try {
      const response = await fetch(url, { credentials: "include" });
      if (!response.ok) return null;
      const user = await response.json();
      const raw = user?.accessTokenDecoded?.config;
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }, `${session.baseUrl ?? applicationUrl}/userattributes`);
}

/**
 * Puts the session's preferences into a known state and proves they arrived.
 *
 * `values` is merged over `preferenceBaseline` and the complete block is
 * written, because the application stores it as one attribute. Nothing is
 * restored afterwards: the accounts are shared and two runs cannot take turns,
 * so the contract is that every check writes what it depends on.
 */
export async function setPreferences(session, values = {}) {
  const unknown = Object.keys(values).filter((key) => !(key in preferenceBaseline));
  if (unknown.length > 0) {
    throw new Error(
      `Unknown preference${unknown.length > 1 ? "s" : ""} ${unknown.join(", ")}. ` +
        `The application knows ${Object.keys(preferenceBaseline).join(", ")}.`
    );
  }
  const wanted = { ...preferenceBaseline, ...values };

  const written = await session.page.evaluate(
    async (url, block) => {
      try {
        const response = await fetch(url, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(block),
        });
        if (!response.ok) return { error: `the application answered ${response.status}` };
        const result = await response.json().catch(() => null);
        if (result && result.success === false) {
          return { error: "the identity provider refused the write" };
        }
        return { ok: true };
      } catch (error) {
        return { error: String(error) };
      }
    },
    `${session.baseUrl ?? applicationUrl}/userattributes`,
    wanted
  );
  if (written?.error) {
    throw new Error(
      `Could not set the preferences of the ${session.role} session: ${written.error}.`
    );
  }

  // Reload so the page in hand is the one the new block rendered, then confirm
  // against the block the application is actually reading.
  await session.page.reload({ waitUntil: "domcontentloaded" });

  // A preference is a number or a name. Numbers are compared as numbers, because
  // the page may hand back "18" for 18; anything else is compared as it stands.
  // Not `Number(a) !== Number(b)` for both: `Number("Inter")` is NaN, and NaN
  // matches nothing, so a font stored by name would never be seen to arrive.
  const differs = (got, wantedValue) => {
    if (typeof wantedValue === "number") return Number(got) !== wantedValue;
    return String(got) !== String(wantedValue);
  };

  let effective = null;
  let mismatch = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    effective = await effectivePreferences(session);
    mismatch = Object.entries(wanted).find(([key, value]) => differs(effective?.[key], value));
    if (!mismatch) return wanted;
    await delay(250);
  }

  const [key, value] = mismatch;
  const inEffect = effective && key in effective ? effective[key] : "nothing";
  throw new Error(
    `Preference "${key}" of the ${session.role} session was set to ${value}, ` +
      `but the application renders with ${inEffect}. The page it would render is not the page this check means.`
  );
}

// ################### Rendered pages ###################

/** Percent-encodes each segment, the way the application encodes its own links. */
function encodeSegments(rawPath) {
  return rawPath.split("/").map(encodeURIComponent).join("/");
}

/**
 * Navigates the session to `pagePath` in `view` and returns once the application
 * has shown it.
 *
 * Shown, and not merely rendered: every view is served hidden, and a hidden
 * element has no box, so until its owner clears that a check can neither click
 * an element of the page, type into one, nor measure one. The content appears in
 * the DOM well before that happens, so a caller handed the page at that point
 * races the owner — and a check that clicks then passes or fails according to
 * which of the two answered first. The wait is here so that no caller repeats
 * it, and so that no caller can forget to.
 *
 * Every view is waited on, each through its own owner — `views[view].shownBy`
 * names it. What is observed is the one fact all of them write, the body no
 * longer being hidden, rather than the value any one of them writes: whether the
 * page is shown is this function's question, and which value said so is
 * `presentation.js`'s.
 *
 * The wait is bounded by `navigationTimeoutMs`, nine times the bound the
 * application puts on its own hidden period. Both owners show their view when
 * that bound expires, even without what they were waiting for, so a page that is
 * going to be shown at all is shown long before this gives up.
 *
 * Fails — rather than returning an empty result a check could mistake for an
 * empty page — when the application redirects somewhere else instead, when the
 * view's content never appears, or when it appears and is never shown.
 */
export async function render(session, pagePath, { view = "page" } = {}) {
  const requested = views[view];
  if (!requested) {
    throw new Error(
      `Unknown view "${view}". The application serves ${Object.keys(views).join(", ")}.`
    );
  }

  const address =
    `${session.baseUrl ?? applicationUrl}${encodeSegments(pagePath)}` +
    (requested.query ? `?${requested.query}` : "");
  await session.page.goto(address, { waitUntil: "domcontentloaded" });

  const landedOn = session.page.url();
  let landedPath;
  try {
    landedPath = decodeURIComponent(new URL(landedOn).pathname);
  } catch {
    landedPath = new URL(landedOn).pathname;
  }
  if (landedPath !== pagePath) {
    throw new Error(
      `${pagePath} as a ${view} did not render for the ${session.role} session: ` +
        `the application sent it to ${landedOn} instead.`
    );
  }

  try {
    await session.page.waitForSelector(requested.root, { timeout: navigationTimeoutMs });
  } catch {
    throw new Error(
      `${pagePath} as a ${view} never showed its content for the ${session.role} session: ` +
        `${requested.root} did not appear. The page ended up at ${session.page.url()}.`
    );
  }

  try {
    await session.page.waitForFunction(() => document.body.style.display !== "none", {
      timeout: navigationTimeoutMs,
    });
  } catch {
    throw new Error(
      `${pagePath} as a ${view} rendered but was never shown for the ${session.role} session: ` +
        `${requested.root} appeared, but the body stayed hidden for ${navigationTimeoutMs} ms. ` +
        `This view is shown by ${requested.shownBy}. ` +
        `Every element on it measures zero by zero until then, so a check would find them ` +
        `unclickable. The page ended up at ${session.page.url()}.`
    );
  }

  const text = await session.page.$eval(requested.root, (element) => element.textContent);
  return { page: session.page, text, url: session.page.url(), view, path: pagePath };
}

/** How long `openPage` waits for its page to show what the check needs, unless told otherwise. */
export const openTimeoutMs = 20_000;

/**
 * Navigates `target` — a session, or a page — to `pagePath` (a path of the
 * application, or a full address) and returns once `readySelector` is shown:
 * visible, with a box, and holding still over two frames.
 *
 * This is the one way a browser check navigates. `page.goto` resolves when the
 * document has loaded, and `waitForSelector` without `visible` when an element
 * is in the DOM; the client script fills or reveals the page after both, so a
 * check that reads or clicks then races it. Waiting here, for what the check
 * is about to use, ends that race in one place.
 *
 * `readySelector` names what the check reads or acts on first, or the root the
 * page draws into when the check asserts that something is absent.
 * `timeout` bounds the wait for it, `openTimeoutMs` by default. Fails naming the
 * path, the selector and the URL the page ended up at, not with the timeout of
 * a later click. Returns the navigation's response, as `page.goto` does.
 */
export async function openPage(target, pagePath, readySelector, { timeout = openTimeoutMs } = {}) {
  const page = target.page ?? target;
  const address = /^[a-z]+:/i.test(pagePath) ? pagePath : `${target.baseUrl ?? applicationUrl}${pagePath}`;
  let response;
  try {
    response = await page.goto(address, { waitUntil: "domcontentloaded" });
  } catch (error) {
    throw new Error(`could not open ${pagePath}: ${error.message}`, { cause: error });
  }
  const started = Date.now();
  try {
    await page.waitForSelector(readySelector, { visible: true, timeout });
  } catch (error) {
    const present = await page.$(readySelector).then((handle) => handle !== null, () => false);
    throw new Error(
      `${pagePath} never showed ${readySelector} within ${timeout} ms ` +
        `(${present ? "it is in the document but not visible" : "it is not in the document"}); ` +
        `the page ended up at ${page.url()}`,
      { cause: error }
    );
  }
  await whenStill(
    page,
    (selector) => {
      const box = document.querySelector(selector)?.getBoundingClientRect();
      return box ? [box.x, box.y, box.width, box.height] : null;
    },
    { args: [readySelector], timeout: Math.max(500, timeout - (Date.now() - started)) }
  );
  return response;
}

/** How long `click` waits for its element to become actionable, unless told otherwise. */
export const clickTimeoutMs = 10_000;

/**
 * Clicks the element `selector` names in `target` — a page or a frame — once it
 * can be clicked: attached, visible, enabled and no longer moving.
 *
 * This is the one way a browser check clicks. `page.click(selector)` resolves
 * the selector once and clicks that node; when the client script redraws the
 * bar or table right after loading, that node has just been replaced or has no
 * box yet, and the check fails with "Node is detached" or "not clickable" —
 * or passes, depending on who was faster. The Locator below re-resolves the
 * selector until an element is ready and holds still over two frames, so the
 * click lands on the element as it is after the redraw.
 *
 * `options` are Puppeteer's click options (`count`, `button`, `offset`, …)
 * plus `timeout`, bounded by `clickTimeoutMs` by default; `stable: false` skips
 * the stability wait for an element that animates continuously (say why at the
 * call site). Fails naming the selector and the URL, not with a bare timeout.
 *
 * A click that starts a navigation is written as before:
 * `Promise.all([page.waitForNavigation(…), click(page, selector)])`.
 */
export async function click(target, selector, { timeout = clickTimeoutMs, stable = true, ...options } = {}) {
  let locator = target.locator(selector).setTimeout(timeout);
  if (!stable) locator = locator.setWaitForStableBoundingBox(false);
  try {
    await uncover(target, selector, timeout);
    await reveal(target, selector);
    await locator.click(options);
  } catch (error) {
    const state = await bounded(() => actionability(target, selector), 3000);
    throw new Error(
      `could not click ${selector} within ${timeout} ms on ${target.url()}: ${error.message}` +
        (state ? `\nwhat the element looked like then: ${JSON.stringify(state)}` : ""),
      { cause: error }
    );
  }
}

/**
 * Chooses the course `id` in the sidebar the way a reader with several does
 * (`reader-course-switch`): opens the list under the row that names the course
 * and clicks its entry. Does not wait for the course's material.
 */
export async function chooseCourse(target, id) {
  await click(target, "button.sl-guide-head");
  await click(target, `#slGuideCourses [data-course="${id}"]`);
}

/**
 * Adds item `id` of the curriculum's panel beside a lesson log or a lesson
 * plan to the chosen lesson: its list unfolded, then "Add to the chosen
 * lesson" (assessments-from-planning D9).
 */
export async function addFromPanel(target, id) {
  const item = `.sl-exam-plan-panel-add[data-item="${id}"]`;
  await target.waitForSelector(item, { timeout: clickTimeoutMs });
  if ((await target.$eval(item, (button) => button.getAttribute("aria-expanded"))) !== "true") await click(target, item);
  await click(target, `[data-panel-item="${id}"] .sl-exam-plan-uses-add`);
}

/**
 * How long a check waits between the click that asks and the one that answers:
 * longer than the module's 400 ms, within which a click counts as the second
 * half of a double click (exam-ui-foundation-and-delete-tiers design D9).
 */
export const confirmPauseMs = 450;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Confirms an action of the second tier, which asks by a second click on the
 * same button. `between(label)` runs while the button is armed, with the label
 * it then bears - for what one click alone must not have done.
 */
export async function confirmByClick(target, selector, { between, ...options } = {}) {
  await click(target, selector, options);
  await between?.(await target.$eval(selector, (button) => button.textContent));
  await pause(confirmPauseMs);
  await click(target, selector, options);
}

/**
 * Opens the dialog of an action of the third tier and answers what it says:
 * its title, the lines naming what is lost, the note, the confirming button's
 * label, and the label of the button that holds the focus.
 */
export async function openDangerDialog(target, selector, options = {}) {
  await click(target, selector, options);
  await target.waitForSelector("dialog.sl-exam-danger[open]", { timeout: clickTimeoutMs });
  return target.$eval("dialog.sl-exam-danger[open]", (dialog) => ({
    title: dialog.querySelector(".sl-exam-dialog-title").textContent,
    losses: [...dialog.querySelectorAll(".sl-exam-danger-losses li")].map((line) => line.textContent),
    note: dialog.querySelector(".sl-exam-danger-note").textContent,
    confirm: dialog.querySelector(".sl-exam-danger-confirm").textContent,
    focused: document.activeElement?.textContent ?? null,
  }));
}

/** Confirms an action of the third tier in its dialog; `between(said)` runs while the dialog is open. */
export async function confirmInDialog(target, selector, { between, ...options } = {}) {
  const said = await openDangerDialog(target, selector, options);
  await between?.(said);
  await pause(confirmPauseMs);
  await click(target, "dialog.sl-exam-danger[open] .sl-exam-danger-confirm");
}

let undoMarks = 0;

/**
 * Chooses Undo in the notice whose Undo button `selector` names, and waits
 * until that notice is gone. The notice stays until the page shows the
 * restored state (exam-ui-conventions), so the next step works on the redrawn
 * page, not on elements about to be replaced. It waits for that one notice
 * element to be detached, not for fewer notices: a later action may add one.
 */
export async function undoAndWait(target, selector, { timeout = clickTimeoutMs } = {}) {
  await target.waitForSelector(selector, { timeout });
  const mark = `undo-${++undoMarks}`;
  const marked = await target.$eval(
    selector,
    (undo, value) => {
      const notice = undo.closest(".sl-exam-undo-notice");
      if (!notice) return false;
      notice.dataset.checkUndo = value;
      return true;
    },
    mark
  );
  if (!marked) throw new Error(`${selector} is no Undo inside a notice on ${target.url()}`);
  const notice = `.sl-exam-undo-notice[data-check-undo="${mark}"]`;
  await click(target, `${notice} .sl-exam-undo`, { timeout });
  try {
    await target.waitForFunction((gone) => !document.querySelector(gone), { timeout }, notice);
  } catch (error) {
    const said = await bounded(() => target.$eval(notice, (element) => element.textContent), 3000);
    throw new Error(`the undo notice did not go within ${timeout} ms on ${target.url()}${said ? `; it says: ${said}` : ""}`, { cause: error });
  }
}

/** The reason the field `selector` shows for a value that was refused, or null: the text tied to it, as assistive technology reads it. */
export async function refusalAt(target, selector) {
  return target.$eval(selector, (field) => {
    const described = (field.getAttribute("aria-describedby") ?? "").split(/\s+/).map((id) => document.getElementById(id));
    return described.find((element) => element?.matches(".sl-exam-reason"))?.textContent ?? null;
  });
}

/**
 * Scrolls an element out from under whatever lies on top of its centre. The
 * locator counts an element inside the viewport as visible, also one scrolled
 * under a sticky bar, table head or leading column, and its click then lands on
 * that instead. Where an element ends up depends on how the page wraps, so no
 * test can know it beforehand. An element that is not covered is left alone.
 */
async function uncover(target, selector, timeout) {
  await target.waitForSelector(selector, { timeout });
  await bounded(
    () =>
      target.evaluate((selector) => {
        const element = document.querySelector(selector);
        const box = element?.getBoundingClientRect();
        if (!box?.width || !box.height) return;
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        if (top && !element.contains(top) && !top.contains(element)) {
          element.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        }
      }, selector),
    3000
  );
}

/**
 * Points at what holds the element `selector` names when the element is hidden
 * (by `visibility` or `opacity`) until its holder is pointed at - a brick's or a lesson's
 * tools (planning-quiet-editing D2) -, as a reader does before clicking it: the
 * pointer goes to the nearest ancestor that is shown. Nothing for an element
 * that is shown, or not there.
 */
async function reveal(target, selector) {
  const point = await bounded(
    () =>
      target.evaluate((selector) => {
        const element = document.querySelector(selector);
        const hidden = (node) => {
          const style = getComputedStyle(node);
          return style.visibility === "hidden" || style.opacity === "0";
        };
        // The outermost hidden one of the element and its ancestors: the pointer goes to what holds that.
        let outer = null;
        for (let node = element; node instanceof Element; node = node.parentElement) if (hidden(node)) outer = node;
        const holder = outer?.parentElement;
        if (!holder) return null;
        const box = holder.getBoundingClientRect();
        if (box.top < 0 || box.bottom > innerHeight) holder.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        const shown = holder.getBoundingClientRect();
        return { x: shown.x + shown.width / 2, y: shown.y + Math.min(shown.height / 2, 10) };
      }, selector),
    3000
  );
  const mouse = typeof target.mouse === "object" ? target.mouse : target.page?.().mouse;
  if (point && mouse) await mouse.move(point.x, point.y);
}

/**
 * Why an element may not have been clickable, read without changing the page:
 * how many elements match, the first one's box over two frames, whether it is
 * enabled, what lies on top of its centre, and the viewport and scroll
 * position. Goes into the failure of `click`, so a timeout can be told apart
 * into "never there", "never held still" and "covered".
 */
function actionability(target, selector) {
  return target.evaluate(async (selector) => {
    const matches = document.querySelectorAll(selector);
    const element = matches[0];
    if (!element) return { matches: 0 };
    const rect = () => {
      const box = element.getBoundingClientRect();
      return [Math.round(box.x), Math.round(box.y), Math.round(box.width), Math.round(box.height)];
    };
    const first = rect();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const second = rect();
    const [x, y, width, height] = second;
    const top = document.elementFromPoint(x + width / 2, y + height / 2);
    const describe = (node) =>
      node ? `${node.localName}${node.id ? `#${node.id}` : ""}${node.classList.length ? `.${[...node.classList].join(".")}` : ""}` : null;
    return {
      matches: matches.length,
      connected: element.isConnected,
      box: first,
      boxOneFrameLater: second,
      visible: element.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? null,
      disabled: element.disabled ?? null,
      onTop: top === element || element.contains(top) ? "itself" : describe(top),
      viewport: [window.innerWidth, window.innerHeight],
      scroll: [Math.round(window.scrollX), Math.round(window.scrollY)],
      fullscreen: describe(document.fullscreenElement),
    };
  }, selector);
}

/**
 * Reads `read()` until `accept` holds for it, at most `timeout` ms, and returns
 * the last value read — whether it was accepted or not.
 *
 * For an assertion on a state the page reaches asynchronously (after a request,
 * a toggle, a redraw): wait, then assert. The caller asserts on the returned
 * value as before, so a state that never arrives still fails with the check's
 * own message naming what it saw, not with a bare timeout. `accept` is a
 * predicate, or a value the read must deep-equal.
 */
export async function eventually(read, accept, { timeout = 10_000, interval = 50 } = {}) {
  const accepted = typeof accept === "function" ? accept : (value) => isDeepStrictEqual(value, accept);
  const deadline = Date.now() + timeout;
  for (;;) {
    const value = await read();
    if (accepted(value) || Date.now() >= deadline) return value;
    await delay(interval);
  }
}

/**
 * Waits until `measure` — a function run in the page, returning a JSON value —
 * returns the same over `frames` consecutive animation frames, at most
 * `timeout` ms. Returns silently either way; the caller measures and asserts.
 *
 * For a measurement right after a change of layout (a scroll, a resize, a
 * redraw), which otherwise reads whichever frame it happens to land in.
 * `args` are passed to `measure`, as to `evaluate`.
 */
export async function whenStill(target, measure, { frames = 2, timeout = 5000, args = [] } = {}) {
  const deadline = Date.now() + timeout;
  const afterFrames = (count) =>
    target.evaluate(
      (count) =>
        new Promise((resolve) => {
          const step = () => (--count <= 0 ? resolve() : requestAnimationFrame(step));
          requestAnimationFrame(step);
        }),
      count
    );
  let last = JSON.stringify(await target.evaluate(measure, ...args));
  while (Date.now() < deadline) {
    await afterFrames(frames);
    const now = JSON.stringify(await target.evaluate(measure, ...args));
    if (now === last) return;
    last = now;
  }
}

/**
 * Every reference the rendered document makes to this application, requested
 * with the session's own cookies.
 *
 * Redirects are followed rather than refused, because that is how a reference
 * that falls through `express.static` to the catch-all shows itself: it answers
 * 200 with the start page instead of the file that was asked for.
 */
export async function sameOriginReferences(page) {
  return page.evaluate((origin) => {
    const collected = new Map();
    for (const element of document.querySelectorAll("[href], [src]")) {
      const raw = element.getAttribute("href") ?? element.getAttribute("src");
      if (!raw || raw.startsWith("#") || /^(data|blob|javascript|mailto|tel):/i.test(raw)) {
        continue;
      }
      let resolved;
      try {
        resolved = new URL(raw, document.baseURI);
      } catch {
        continue;
      }
      if (resolved.origin !== origin) continue;
      resolved.hash = "";
      const key = resolved.href;
      if (collected.has(key)) continue;
      collected.set(key, {
        reference: raw,
        address: key,
        element: element.tagName.toLowerCase(),
        rel: element.getAttribute("rel") ?? null,
      });
    }

    return Promise.all(
      [...collected.values()].map(async (entry) => {
        try {
          const response = await fetch(entry.address, { credentials: "include" });
          return {
            ...entry,
            status: response.status,
            contentType: response.headers.get("content-type"),
            servedFrom: response.url,
            redirected: response.redirected,
          };
        } catch (error) {
          return { ...entry, status: null, contentType: null, servedFrom: null, redirected: false, error: String(error) };
        }
      })
    );
  }, new URL(applicationUrl).origin);
}

/**
 * The hosts the browser contacted while `load` ran, each with the addresses that
 * caused it and what the host is to this run (`hostKinds`).
 *
 * Read off the browser's requests, not off the document: a stylesheet pulls a
 * further host in with an `@import` or a `url()` without any element naming it,
 * and `sameOriginReferences` — which walks `href`/`src` and drops everything
 * cross-origin — cannot see that. A check that wants to prove a view is
 * self-contained has to ask what was requested.
 *
 * A request is recorded when it is issued, so a host appears whether the answer
 * arrived, failed or was refused. That is what lets a check fail on a third
 * party without the third party being reachable — and pages of a shared session
 * refuse every host but the two above, so it is the only way such a host can be
 * reported at all.
 *
 * `load` is usually a `render(...)`, which returns once the view's content is
 * there. A stylesheet's own requests can trail that moment, so recording
 * continues until nothing new has been requested for `quietMs`, and at most
 * until `timeoutMs` after `load` returned.
 */
export async function hostsContactedWhile(session, load, { quietMs = 500, timeoutMs = 5000 } = {}) {
  const contacted = new Map();
  let lastRequestAt = Date.now();

  const record = (request) => {
    const address = request.url();
    if (/^(data|blob|about|chrome-extension|javascript):/i.test(address)) return;
    let host;
    try {
      host = new URL(address).host;
    } catch {
      return;
    }
    if (!host) return;
    lastRequestAt = Date.now();
    const entry = contacted.get(host) ?? { host, kind: hostKind(host), addresses: new Set() };
    entry.addresses.add(address);
    contacted.set(host, entry);
  };

  session.page.on("request", record);
  try {
    await load();
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline && Date.now() - lastRequestAt < quietMs) {
      await delay(50);
    }
  } finally {
    session.page.off("request", record);
  }

  return [...contacted.values()]
    .map((entry) => ({ ...entry, addresses: [...entry.addresses].sort() }))
    .sort((one, other) => one.host.localeCompare(other.host));
}

// ################### Teardown on interruption ###################

/**
 * Last resort, and synchronous: an interrupted run must not leave a browser or
 * an application process behind. Puppeteer installs its own signal handlers and
 * may end the process before an async teardown gets a turn, so the work that
 * must not be skipped happens on `exit`.
 */
function killChildren() {
  const child = server && !server.adopted ? server.child : null;
  if (child && child.exitCode === null && child.signalCode === null) {
    try {
      child.kill("SIGKILL");
    } catch {
      // The process is already gone.
    }
  }
  const anonymousChild = anonymousServer?.child;
  if (anonymousChild && anonymousChild.exitCode === null && anonymousChild.signalCode === null) {
    try {
      anonymousChild.kill("SIGKILL");
    } catch {
      // The process is already gone.
    }
  }
  const browserProcess = browser?.process();
  if (browserProcess && browserProcess.exitCode === null) {
    try {
      browserProcess.kill("SIGKILL");
    } catch {
      // The process is already gone.
    }
  }
  removeExamDir();
}

process.once("exit", killChildren);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.once(signal, () => {
    killChildren();
    process.exit(signal === "SIGINT" ? 130 : 1);
  });
}
