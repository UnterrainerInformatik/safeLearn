/**
 * The exam module (`exam-foundation`). `app.js` imports this file dynamically,
 * and only when `EXAM_MODULE=on`; nothing else in the repository imports from
 * `exam/`. Removing the module means removing this directory, that import and
 * the compose variable.
 *
 * `init()` resolves to one of
 *
 *   { active: true, router, embedHandlers, clientScript, dbPath }
 *   { active: false, reason }
 *
 * and never rejects for a reason it can name: a database that cannot be opened,
 * a failed migration, a read-only data directory or a malformed
 * `SCHOOL_PERIODS` or `EXAM_RETENTION_YEARS` disable the module, and the
 * reader keeps serving.
 */

import { usePlanPeriods } from "./plan.js";
import express from "express";
import path from "node:path";

import { embedPlaceholder } from "../obsidian.js";
import { scheduleDailyBackups } from "./backup.js";
import { databasePath, openDatabase } from "./db.js";
import { SessionEndedError } from "../middlewares/keycloak-middleware.js";
import { actsAsAdmin, actsAsTeacher, classScope, identityOf, teacherPage } from "./gate.js";
import { configureBar, teacherShell } from "./bar.js";
import { asRefusal, listYears, readableMessage } from "./classes.js";
import { refusalStatus } from "./actions.js";
import { examTools } from "./mcp-tools/index.js";
import { createPhotoImports, photoUploadHandler } from "./photo-imports.js";
import { heldDirectory } from "./routes-classes.js";
import { registerClassRoutes } from "./routes-classes.js";
import { registerCalendarRoutes } from "./routes-calendar.js";
import { registerBoardRoutes } from "./routes-board.js";
import { registerPlanRoutes } from "./routes-plan.js";
import { registerGradebookRoutes } from "./routes-gradebook.js";
import { registerPoolRoutes } from "./routes-pool.js";
import { registerPoolEditRoutes } from "./routes-pool-edit.js";
import { registerPoolImportRoutes } from "./routes-pool-import.js";
import { purgeUploads } from "./pool-edit.js";
import { registerTestRoutes } from "./routes-tests.js";
import { registerAttemptRoutes } from "./routes-attempts.js";
import { registerLiveRoutes } from "./routes-live.js";
import { registerHandoutRoutes } from "./routes-handout.js";
import { registerProjectRoutes } from "./routes-projects.js";
import { registerPaperRoutes } from "./routes-paper.js";
import { registerPhotoRoutes } from "./routes-photos.js";
import { registerReferenceRoutes } from "./routes-references.js";
import { unresolvedHandouts } from "./references.js";
import { registerSeatingRoutes } from "./routes-seating.js";
import { localizeAssignments, registerSubmissionRoutes } from "./routes-submission.js";
import { configurePlatform, platform } from "./submission-platform/index.js";
import { flushAssignments, scheduleWindowSweep } from "./submissions.js";
import { rosterPlatform, startRosterAutoSync } from "./roster-sync.js";
import { handoutAttachmentCheck } from "./handout.js";
import { lessonGuideCourses } from "./guide.js";
import { openTestsOf, scheduleSweep } from "./attempts.js";
import { parsePeriods } from "./client/periods.js";
import { parseRetentionYears } from "./retention.js";
import { createUndoStore, registerUndoRoute } from "./undo.js";
import { i18nOf } from "../i18n/server.js";

const clientDir = path.join(import.meta.dirname, "client");
const clientScript = "/exam/assets/exam-client.js";
/** What fills the reader's lesson log view (`reader-lesson-guide`); loaded by the page script. */
const guideScript = "/exam/assets/guide.js";

/**
 * Express 4 does not see a rejected promise, so every async handler goes
 * through this: a throw becomes `next(error)` and ends at the module's own
 * error handler below.
 */
const handle = (fn) => (req, res, next) => {
  Promise.resolve()
    .then(() => fn(req, res, next))
    .catch(next);
};

/**
 * What each kind of block renders to while the module is active. Elements a
 * student may see render for everyone; teacher-only ones render nothing for a
 * session not acting as a teacher - a teacher in student view included - so
 * such a page makes no request for them (`exam-embedding`).
 */
function buildEmbedHandlers() {
  const placeholder = async (kind, params, req) => embedPlaceholder(kind, params, (await i18nOf(req)).t("app.embed.loading"));
  const forEveryone = (kind) => async (params, req) => placeholder(kind, params, req);
  const forTeachers = (kind) => async (params, req) => ((await actsAsTeacher(req)) ? placeholder(kind, params, req) : "");
  return {
    test: forEveryone("test"),
    results: forEveryone("results"),
    gradebook: forTeachers("gradebook"),
    live: forTeachers("live"),
  };
}

function buildRouter(db, startPage, periods, retentionYears, renderHandout, renderPage, directory) {
  const router = express.Router();
  // The bar offers the Lesson log only where the school has periods.
  configureBar(db, { periods });

  // The module's client: its directory and nothing beside it. Mounted here, so
  // it exists only while the module is active.
  router.use("/assets", express.static(clientDir));

  // Who the module takes this session for. The client's first question, and
  // the one place a session can see the student-view downgrade from outside.
  // It carries the school's periods too, so no element asks a second time,
  // and the reader's language and format (`ui-language`).
  router.get(
    "/api/me",
    handle(async (req, res) => {
      const username = identityOf(req);
      if (!username) {
        res.status(403).json({ error: "Forbidden" });
        return;
      }
      const { lang, loc } = await i18nOf(req);
      const teacher = await actsAsTeacher(req);
      // The submission platform's name, for a teacher's controls, whether it syncs rosters and closes assignments; absent without one (`submission-platform`).
      const adapter = platform();
      const submission = teacher && adapter ? { submission: { id: adapter.id, label: adapter.label, ...(adapter.capabilities?.has("roster") ? { roster: true } : {}), ...(adapter.capabilities?.has("close") ? { close: true } : {}), ...(adapter.capabilities?.has("teams") ? { teams: true } : {}) } } : {};
      res.json({ username, teacher, admin: await actsAsAdmin(req), periods, lang, loc, ...submission });
    })
  );

  // With a submission platform (`submission-platform`, design D6): an assignment's
  // reason in the reader's language wherever an answer carries one, and after
  // every write the module answers, the updates of the columns it renamed or
  // redated go out to the platform.
  if (platform()) {
    router.use("/api", (req, res, next) => {
      if (req.method !== "GET") {
        res.on("finish", () => flushAssignments(db).catch((error) => console.error(`[exam] Updating assignments failed: ${error.message}`)));
      }
      const json = res.json.bind(res);
      res.json = (body) => {
        i18nOf(req)
          .then((i18n) => json(localizeAssignments(body, i18n)))
          .catch(() => json(body));
        return res;
      };
      next();
    });
  }

  // `directory` is the checks' own, for the routes that ask the directory; the held one otherwise.
  const held = directory ? { directory } : {};
  // What can be taken back for a minute (`undo.js`), one store for every route that offers it.
  const undo = createUndoStore();
  registerUndoRoute(router, { db, handle, undo });
  registerClassRoutes(router, { db, handle, startPage, retentionYears, periods, undo, ...held });
  registerCalendarRoutes(router, { db, handle, startPage, periods, undo, ...held });
  registerPlanRoutes(router, { db, handle, startPage, periods, undo, renderPage, renderHandout, ...held });
  registerBoardRoutes(router, { db, handle, startPage, periods, undo, ...held });
  registerGradebookRoutes(router, { db, handle, startPage });
  registerPoolRoutes(router, { db, handle, startPage });
  registerPoolEditRoutes(router, { db, handle, startPage });
  registerPoolImportRoutes(router, { db, handle, startPage });
  registerTestRoutes(router, { db, handle, startPage, periods, undo, ...held });
  registerAttemptRoutes(router, { db, handle, startPage, periods });
  registerLiveRoutes(router, { db, handle, startPage });
  registerHandoutRoutes(router, { db, handle, startPage, renderHandout });
  registerProjectRoutes(router, { db, handle, startPage });
  registerPaperRoutes(router, { db, handle });
  registerPhotoRoutes(router, { db, handle, startPage, ...held });
  registerSeatingRoutes(router, { db, handle, startPage, undo });
  registerSubmissionRoutes(router, { db, handle });
  registerReferenceRoutes(router, { db, handle });

  // The module's home page, for teachers: the classes of one school year -
  // the current one unless `?year=` names another - which the bar chooses.
  router.get(
    "/",
    teacherPage,
    handle(async (req, res) => {
      const yearId = typeof req.query.year === "string" && /^[1-9]\d{0,9}$/.test(req.query.year) ? Number(req.query.year) : null;
      const year = yearId === null ? null : (listYears(db).find((candidate) => candidate.id === yearId) ?? null);
      const params = year ? { year: String(year.id) } : {};
      res.send(
        await teacherShell({
          db,
          startPage,
          req,
          title: (t) => t("exam.pages.home"),
          context: { yearId: year?.id ?? null },
          kind: "classes-home",
          params,
        })
      );
    })
  );

  // The end of every module request that fails. That request alone is answered
  // with a server error; the process and every other session carry on.
  router.use((thrown, req, res, next) => {
    // A write the database refused because its school year is closed is a
    // refusal like any other (exam-year-change design D2).
    const error = asRefusal(thrown);
    // A session that ended meanwhile is answered by app.js's handler, the way
    // checkAuthenticated answers a request without one.
    if (error instanceof SessionEndedError) {
      next(error);
      return;
    }
    // A refusal the module names is an answer, not a failure. A page about a
    // record there is none of lands where a path with nothing behind it lands.
    const status = refusalStatus(error);
    if (status === 404 && !req.path.startsWith("/api/")) {
      next();
      return;
    }
    if (status !== null) {
      // In the reader's language (`ui-language`); a question the editor
      // cannot save names every problem at its field.
      i18nOf(req)
        .then((i18n) => {
          const answer = { error: readableMessage(error, i18n) };
          if (error.problems) answer.problems = error.problems.map((problem) => ({ ...problem, message: readableMessage(problem, i18n) }));
          // Who can instead, and what stands in the way, for the page to name (`curriculum-lines`).
          for (const field of ["owners", "classes", "blocks"]) if (Array.isArray(error[field])) answer[field] = error[field];
          res.status(status).json(answer);
        })
        .catch(next);
      return;
    }
    console.error(`[exam] ${req.method} ${req.originalUrl} failed:`, error);
    if (res.headersSent) {
      res.end();
      return;
    }
    i18nOf(req)
      .then(({ t }) => res.status(500).json({ error: t("exam.errors.failed") }))
      .catch(() => res.status(500).json({ error: "The exam module could not answer this request." }));
  });

  return router;
}

/**
 * `startPage` is `app.js`'s own resolver, for the page frame's "Home" link;
 * `renderHandout` its rendering of a corpus file as an exam handout
 * (`exam-handout`), `renderPage` its rendering of a corpus page under the
 * page's own permissions (a course's info page, `lesson-plan`). `directory`, for the checks only, stands in for what the
 * directory service holds: a function answering `{ people, state }`.
 */
export async function init({ startPage, renderHandout, renderPage = async () => null, directory = null }) {
  // The school's periods, checked before anything is opened: a value nobody
  // can read would otherwise fall back to clock times unnoticed.
  let periods;
  let retentionYears;
  try {
    periods = parsePeriods(process.env.SCHOOL_PERIODS);
    // How long a leaver's records are kept (exam-year-change design D5).
    retentionYears = parseRetentionYears(process.env.EXAM_RETENTION_YEARS);
  } catch (error) {
    return { active: false, reason: error.message };
  }
  // The writers of task dates keep the lesson log's task bricks with these (lesson-log-tasks D2).
  usePlanPeriods(periods);
  // The submission platform, read once (`submission-platform`, design D4); none without its variables.
  const adapter = configurePlatform(process.env);
  if (adapter) console.log(`[exam] Submission platform: ${adapter.label}.`);
  const dbPath = databasePath();
  let opened;
  try {
    opened = openDatabase(dbPath);
  } catch (error) {
    return { active: false, reason: `the database ${dbPath} could not be opened: ${error.message}` };
  }
  const { db, migrated } = opened;
  if (migrated.from !== migrated.to) {
    console.log(`[exam] Migrated ${dbPath} from schema version ${migrated.from} to ${migrated.to}.`);
  }
  // Images uploaded into the editor and never saved are dropped after a day:
  // now, and with every daily backup.
  const purge = () => {
    const purged = purgeUploads(db);
    if (purged > 0) console.log(`[exam] Purged ${purged} unsaved image upload${purged === 1 ? "" : "s"}.`);
  };
  try {
    purge();
  } catch (error) {
    console.error(`[exam] Purging unsaved image uploads failed: ${error.message}`);
  }
  scheduleDailyBackups(db, dbPath, { alsoDaily: purge });
  // A class's roster change syncs its synced courses with the platform (`submission-roster`, design D6).
  if (rosterPlatform()) startRosterAutoSync(db);
  // Assignments of homework and offline tests whose date passed - also while
  // the server was down - close now, and from then on every 10 minutes (`submission-close`, design D6).
  scheduleWindowSweep(db);
  // Attempts whose deadline passed while nobody asked - the page closed, the
  // server down - are submitted now, and from then on every 30 s.
  scheduleSweep(db);
  // Photo imports started over MCP, held in memory until confirmed (mcp-write-tools D9);
  // expired ones are dropped every minute.
  const photoImports = createPhotoImports();
  setInterval(() => photoImports.sweep(), 60 * 1000).unref();
  return {
    active: true,
    router: buildRouter(db, startPage, periods, retentionYears, renderHandout, renderPage, directory),
    embedHandlers: buildEmbedHandlers(),
    clientScript,
    guideScript,
    // Whether the session has a test open for it right now, for the colour of
    // the top bar's Exams button.
    hasOpenTests: (req) => {
      const username = identityOf(req);
      return username !== null && openTestsOf(db, username).length > 0;
    },
    // The courses whose lesson log the reader's sidebar offers this session (`reader-lesson-guide`).
    lessonGuideCourses: (req) => lessonGuideCourses(db, identityOf(req), periods),
    // Those of them the session is a student of, for the top bar's button and the root (`reader-lesson-log-entry`).
    studentCourses: (req) => lessonGuideCourses(db, identityOf(req), periods, undefined, { asStudent: true }),
    // The stored handout paths that name no page, of the classes the request
    // sees (`corpus-references`), for the administration page and its MCP tool.
    unresolvedHandouts: async (req) => unresolvedHandouts(db, await classScope(db, req)),
    // Whether a handout this session is served right now references an
    // attachment (`attachment-access`, exam-offline-sittings design D7).
    // The module's MCP tools (`mcp-tools`), for the endpoint to offer when it is on.
    mcpTools: examTools(db, { photoImports, periods, ...(directory ? { directory } : {}) }),
    // The one-time upload of a photo import's export file, for `app.js` to
    // mount ahead of every browser session: its token alone authorizes it.
    photoUpload: photoUploadHandler({ db, store: photoImports, directory: directory ?? heldDirectory }),
    handoutAttachmentCheck: async (req, attachment) =>
      handoutAttachmentCheck(db, req, attachment, { username: identityOf(req), teacher: await actsAsTeacher(req) }),
    dbPath,
  };
}
