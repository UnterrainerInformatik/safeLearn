/**
 * The routes a student writes an online test through (`online-test`): the
 * tests open for them, starting or resuming an attempt, saving an answer,
 * going on to the next question - which submits after the last -, the focus log and the heartbeat - and, once the sitting is
 * over, the student's review of what they wrote (`exam-attempt-review`).
 *
 * Every write is the asker's own: the routes take no username, and an attempt
 * of somebody else is answered like one that does not exist. A session acting
 * as a teacher is refused; a teacher in student view passes the gate but is on
 * no roster, so no test is ever open for them.
 *
 * An attempt is bound to the browser that started it by the `httpOnly` cookie
 * `sl-attempt-<id>` (design D6), not to the express session, which lives in
 * memory and does not survive a restart.
 */

import { myCrumbs } from "./bar.js";
import { checkDevice, keptUserAgent, nextOpenTestsChange, openTestsOf, ownAttempt, recordBeat, recordFocus, resultView, saveAnswer, standingOf, startAttempt, studentReview, takeStep, writingView } from "./attempts.js";
import { NotFoundError, viennaToday } from "./classes.js";
import { runningProjectsOf } from "./projects.js";
import { homeworkOf } from "./homework.js";
import { myPlanCourses } from "./routes-plan.js";
import { actsAsTeacher, identityOf, requireStudent, sessionNow } from "./gate.js";
import { listenTests } from "./live.js";
import { openEventStream } from "../event-stream.js";
import { embedPlaceholder, wrapInPage } from "../obsidian.js";
import { i18nOf } from "../i18n/server.js";

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.attempts.noSuchRecord");
  return id;
}

function escapeHtml(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

const cookieName = (attemptId) => `sl-attempt-${attemptId}`;

/** The value of the cookie `name` the request carries, or null. */
function readCookie(req, name) {
  for (const part of String(req.headers.cookie ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index > 0 && part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Hands the browser the secret its attempt is bound to, kept a day past the deadline. */
function bindBrowser(req, res, attemptId, secret, deadline) {
  res.cookie(cookieName(attemptId), secret, {
    httpOnly: true,
    sameSite: "strict",
    secure: req.secure,
    path: "/exam/",
    maxAge: Math.max(0, Date.parse(deadline) - Date.now()) + 24 * 60 * 60 * 1000,
  });
}

/** Answers 403 to a request that carries no identity; lets every other one through. */
function requireIdentity(req, res, next) {
  if (identityOf(req)) next();
  else res.status(403).json({ error: "Forbidden" });
}

const heartbeatMs = 25000;

export function registerAttemptRoutes(router, { db, handle, startPage, periods = [] }) {
  /**
   * The asker's attempt from the path, finalized if due, and - while it is
   * open - checked against the browser's cookie. A browser the attempt binds
   * to anew gets its cookie here.
   */
  const attemptOf = (req, res) => {
    const row = ownAttempt(db, idParam(req.params.id), identityOf(req));
    const { bound } = checkDevice(db, row, readCookie(req, cookieName(row.id)), undefined, { userAgent: keptUserAgent(req.get("User-Agent")) });
    if (bound) bindBrowser(req, res, row.id, bound, row.deadline);
    return row;
  };

  // The tests open for the asker right now - all of them, or the one `?test=`
  // names. A teacher is on no roster and finds none.
  router.get(
    "/api/my/tests",
    requireIdentity,
    handle(async (req, res) => {
      const testId = req.query.test === undefined ? null : idParam(String(req.query.test));
      res.json({ tests: openTestsOf(db, identityOf(req), { testId }) });
    })
  );

  // The same list as a stream, so a student's page shows a test the moment it
  // opens: sent at once, then again whenever it changes - a sitting written
  // by a teacher, an attempt of the asker's, or a window opening or closing,
  // for which a timer waits. Like the live view's stream it re-checks the
  // session before each event and with each heartbeat; it never carries
  // anything the list itself does not.
  router.get(
    "/api/my/events",
    requireIdentity,
    handle(async (req, res) => {
      const username = identityOf(req);
      let stop = () => {};
      let heartbeat = null;
      let timer = null;
      const stream = openEventStream(req, res, {
        headers: { "X-Accel-Buffering": "no" },
        onClose: () => {
          stop();
          clearInterval(heartbeat);
          clearTimeout(timer);
        },
      });
      // What a change is: another set of tests, or one started or ended -
      // never the time left of a running attempt, which every save moves.
      let sent = null;
      const push = () => {
        const tests = openTestsOf(db, username);
        const key = JSON.stringify(tests.map((test) => [test.testId, test.closesAt, test.attempt?.attemptId ?? null, test.attempt?.reopened ?? null, test.sittingId ?? null, test.handout ?? null]));
        if (key !== sent) {
          sent = key;
          stream.send("tests", { tests });
        }
        clearTimeout(timer);
        const next = nextOpenTestsChange(db, username);
        // Capped, so a timer never overflows; past the cap it simply runs again.
        if (next !== null) timer = setTimeout(() => checked(push), Math.min(Math.max(0, Date.parse(next) - Date.now()) + 250, 2 ** 31 - 1));
      };
      let queue = Promise.resolve();
      const checked = (deliver) => {
        queue = queue.then(async () => {
          if (stream.closed) return;
          const now = await sessionNow(req);
          if (now !== "ok") {
            stream.send(now, {});
            stream.close();
            return;
          }
          try {
            deliver();
          } catch (error) {
            console.error(`[exam] the open-tests stream of ${username} failed:`, error);
            stream.close();
          }
        });
      };
      checked(push);
      stop = listenTests(username, () => checked(push));
      heartbeat = setInterval(() => checked(() => stream.comment("heartbeat")), heartbeatMs);
    })
  );

  // Opening a test starts the attempt, or resumes the one there is.
  router.post(
    "/api/tests/:id/attempt",
    requireStudent,
    handle(async (req, res) => {
      // Whether the page got full screen (exam-fullscreen-tick-rate D1); a page from before it sends no body.
      const started = startAttempt(db, identityOf(req), idParam(req.params.id), undefined, {
        userAgent: keptUserAgent(req.get("User-Agent")),
        fullscreen: req.body?.fullscreen ?? true,
      });
      if (started.created) {
        const row = ownAttempt(db, started.attemptId, identityOf(req));
        bindBrowser(req, res, row.id, started.secret, row.deadline);
        res.json(writingView(db, row));
        return;
      }
      req.params.id = String(started.attemptId);
      const row = attemptOf(req, res);
      res.json(row.submitted_at === null ? writingView(db, row) : resultView(db, row));
    })
  );

  router.get(
    "/api/attempts/:id",
    requireStudent,
    handle(async (req, res) => {
      const row = attemptOf(req, res);
      res.json(row.submitted_at === null ? writingView(db, row) : resultView(db, row));
    })
  );

  router.put(
    "/api/attempts/:id/questions/:n",
    requireStudent,
    handle(async (req, res) => {
      const row = attemptOf(req, res);
      res.json(saveAnswer(db, row, idParam(req.params.n), req.body?.tokens));
    })
  );

  // One step forward: closes the current question or puts it off, and submits
  // after the last open one (exam-one-question-forward D3). There is no other
  // way for a student to submit.
  router.post(
    "/api/attempts/:id/next",
    requireStudent,
    handle(async (req, res) => {
      res.json(takeStep(db, attemptOf(req, res), req.body ?? {}));
    })
  );

  // The review of the asker's own submitted attempt, once its sitting is over
  // (exam-attempt-review design D3). The one response that carries correct
  // flags to a student. No device check: a review may be read on any browser.
  router.get(
    "/api/attempts/:id/review",
    requireStudent,
    handle(async (req, res) => {
      res.json(studentReview(db, idParam(req.params.id), identityOf(req)));
    })
  );

  // Also the target of `navigator.sendBeacon` when the page is left.
  router.post(
    "/api/attempts/:id/focus",
    requireStudent,
    handle(async (req, res) => {
      res.json(recordFocus(db, attemptOf(req, res), req.body?.state));
    })
  );

  // The writing page's heartbeat: frames drawn, timer ticks, visibility, full
  // screen and replaced properties (exam-hidden-page-signals design D5,
  // exam-fullscreen-tick-rate D2/D3). Guarded like the focus log. Its answer
  // says where the attempt stands, so the page learns of a question a teacher
  // opened again (exam-one-question-forward D9), or that it is submitted.
  router.post(
    "/api/attempts/:id/beat",
    requireStudent,
    handle(async (req, res) => {
      const row = attemptOf(req, res);
      const { recorded } = recordBeat(db, row, req.body);
      res.json(row.submitted_at === null ? { recorded, ...standingOf(db, row.id) } : { recorded, submitted: true });
    })
  );

  // The student's page of the module: the tests open for them right now above
  // their results, one page behind the top bar's Exams button; no bar. The
  // same elements a page's bare `safelearn-test` and `safelearn-results`
  // blocks show. While the student writes, the results are hidden: the test
  // element says when (`sl-exam-writing`), and a reload during an attempt is
  // rendered hidden from the start, so the results never flash up.
  router.get(
    "/my",
    (req, res, next) => (identityOf(req) ? next() : next("router")),
    handle(async (req, res) => {
      const { t } = await i18nOf(req);
      const title = t("exam.my.title");
      const loading = t("app.embed.loading");
      const writing = !(await actsAsTeacher(req)) && openTestsOf(db, identityOf(req)).some((test) => test.attempt !== null);
      const body = `
        <h1>${escapeHtml(title)}</h1>
        <h2>${escapeHtml(t("exam.my.openTests"))}</h2>
        ${embedPlaceholder("test", {}, loading)}
        ${plansSection(identityOf(req), await i18nOf(req), writing)}
        ${homeworkSection(identityOf(req), await i18nOf(req), writing)}
        ${projectsSection(identityOf(req), await i18nOf(req), writing)}
        <section class="sl-exam-my-results"${writing ? " hidden" : ""}>
          <h2>${escapeHtml(t("exam.my.results"))}</h2>
          ${embedPlaceholder("results", { page: "1" }, loading)}
        </section>`;
      res.send(await wrapInPage(body, startPage(), req, { title, wide: true, margins: true, writing }));
    })
  );

  /**
   * The lesson plans of the student's courses (`lesson-plan`): a link per
   * course of their classes that has lessons, to the plan's page. Nothing
   * without one; hidden like the results while a test is written.
   */
  const plansSection = (username, { t }, writing) => {
    const courses = myPlanCourses(db, username, periods);
    if (courses.length === 0) return "";
    const items = courses
      .map((course) => `<li data-course="${course.id}"><a class="sl-exam-my-plan-link" href="/exam/my/courses/${course.id}/plan">${escapeHtml(t("exam.plan.myLink", { subject: course.subject, className: course.className.toUpperCase() }))}</a></li>`)
      .join("");
    return `
        <section class="sl-exam-my-plans"${writing ? " hidden" : ""}>
          <h2>${escapeHtml(t("exam.plan.myHeading"))}</h2>
          <ul class="sl-exam-my-plan-list">${items}</ul>
        </section>`;
  };

  /**
   * The homework of the student's courses (`exam-navigation`,
   * `homework-handout`, `submission-platform`), after the open tests: each
   * not yet due with an assignment or a visible handout, with course, name,
   * due date, the link to its handout while it is served and the link to
   * accept its assignment while it has one, earliest first. Below, collapsed,
   * the earlier homework whose handout is still served, the latest first.
   * Nothing while both are empty; hidden like the results while a test is
   * written. It does not mark the Exams button.
   */
  const homeworkSection = (username, { t, format }, writing) => {
    const { open, earlier } = homeworkOf(db, username, viennaToday());
    if (open.length === 0 && earlier.length === 0) return "";
    const item = (entry) => {
      const links = [];
      if (entry.handoutLink) links.push(`<a class="sl-exam-my-homework-handout" href="${escapeHtml(entry.handoutLink)}">${escapeHtml(t("exam.homework.handout.myOpen"))}</a>`);
      if (entry.acceptLink) {
        links.push(`<a class="sl-exam-my-homework-link" href="${escapeHtml(entry.acceptLink)}" target="_blank" rel="noopener">${escapeHtml(t("exam.submission.myAccept"))}</a>`);
      }
      const due = escapeHtml(t("exam.submission.myDue", { date: format.date(entry.dueDate) }));
      return `<li data-homework="${entry.id}"><strong>${escapeHtml(entry.name)}</strong> <span class="sl-exam-quiet">(${escapeHtml(entry.subject)})</span> · ${due}${links.map((link) => ` · ${link}`).join("")}</li>`;
    };
    const current = open.length > 0 ? `<ul class="sl-exam-my-homework-list">${open.map(item).join("")}</ul>` : "";
    const past =
      earlier.length > 0
        ? `<details class="sl-exam-my-homework-earlier"><summary>${escapeHtml(t("exam.homework.handout.myEarlier", { count: earlier.length }))}</summary><ul class="sl-exam-my-homework-list">${earlier.map(item).join("")}</ul></details>`
        : "";
    return `
        <section class="sl-exam-my-homework"${writing ? " hidden" : ""}>
          <h2>${escapeHtml(t("exam.submission.myHeading"))}</h2>
          ${current}
          ${past}
        </section>`;
  };

  // The homework of the asker's courses, as the page lists them. A teacher is on no roster and finds none.
  router.get(
    "/api/my/homework",
    requireIdentity,
    handle(async (req, res) => {
      res.json(homeworkOf(db, identityOf(req), viennaToday()));
    })
  );

  /**
   * The running projects of the student's courses (`project-handout`,
   * `exam-navigation`), between the open tests and the results: each with
   * its name, its due date, the student's group and the link to their
   * handout - or, while that handout does not resolve, a note that it is not
   * available. Nothing while none runs; hidden like the results while a test
   * is written.
   */
  const projectsSection = (username, { t, format }, writing) => {
    const projects = runningProjectsOf(db, username);
    if (projects.length === 0) return "";
    const items = projects
      .map((project) => {
        const facts = `${t("exam.projects.myDue", { date: format.date(project.dueDate) })} · ${t("exam.projects.groupLabel", { group: project.group })}`;
        const link = project.available
          ? `<a class="sl-exam-my-project-link" href="/exam/my/projects/${project.id}/handout">${escapeHtml(t("exam.projects.myOpenHandout"))}</a>`
          : `<span class="sl-exam-quiet">${escapeHtml(t("exam.projects.myUnavailable"))}</span>`;
        return `<li data-project="${project.id}"><strong>${escapeHtml(project.name)}</strong> <span class="sl-exam-quiet">(${escapeHtml(project.subject)})</span> · ${escapeHtml(facts)} · ${link}</li>`;
      })
      .join("");
    return `
        <section class="sl-exam-my-projects"${writing ? " hidden" : ""}>
          <h2>${escapeHtml(t("exam.projects.myHeading"))}</h2>
          <ul class="sl-exam-my-project-list">${items}</ul>
        </section>`;
  };

  // The running projects of the asker's courses, as the page lists them. A teacher is on no roster and finds none.
  router.get(
    "/api/my/projects",
    requireIdentity,
    handle(async (req, res) => {
      res.json({ projects: runningProjectsOf(db, identityOf(req)) });
    })
  );

  // The review of one of the student's attempts, opened from their results:
  // like `/my`, no bar, and the way back to it in the top bar's path. The element asks the review
  // route, which decides whether the asker may see it.
  router.get(
    "/my/attempts/:id",
    (req, res, next) => (identityOf(req) ? next() : next("router")),
    handle(async (req, res) => {
      const { t } = await i18nOf(req);
      const title = t("exam.review.title");
      const body = `
        <h1>${escapeHtml(title)}</h1>
        ${embedPlaceholder("attempt-review", { attempt: String(idParam(req.params.id)) }, t("app.embed.loading"))}`;
      res.send(await wrapInPage(body, startPage(), req, { title, wide: true, margins: true, crumbs: myCrumbs(t) }));
    })
  );

  // The two pages it replaced, for links and bookmarks that still name them.
  router.get("/my/tests", (req, res, next) => (identityOf(req) ? res.redirect("/exam/my") : next("router")));
}
