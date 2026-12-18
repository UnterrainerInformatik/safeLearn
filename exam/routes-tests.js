/**
 * The routes of the online tests (`online-test`) as teachers use them: the
 * list of a course's or a school year's tests, a test with its snapshot, its
 * sittings, and releasing an attempt to another browser.
 * Every one of them is a teacher's: the API refuses any other session with
 * 403, and the pages are not there for it (`gate.js`). Taking back what
 * students have written - deleting a written test, removing a question from
 * one, deleting an attempt, rescheduling a sitting that has some - is an
 * admin's alone; only discarding a whole test, so it can be written again
 * from the start, and taking over a pool correction of one of its questions
 * as a new version, are a teacher's too.
 *
 * Every route naming a course, a test, a sitting or an attempt asks the
 * request's scope first (`class-teachers`): one of a class the teacher is not
 * entered in is answered as one that does not exist, and the list of tests
 * holds only the classes the teacher sees.
 */

import {
  copyTargets,
  createTest,
  getTest,
  listTests,
  removeWrittenQuestion,
  setAttendance,
  suggestGroups,
  setRelease,
  setTestVariables,
  setVersion,
  takeOverCorrection,
} from "./tests.js";
import { correctShares, deleteAttempt, previewView, releaseAttempt, scoreAttempt } from "./attempts.js";
import { notify } from "./live.js";
import {
  announced,
  createSittingAnnounced,
  deleteSittingAnnounced,
  deleteTestAnnounced,
  discardTestAnnounced,
  endSittingAnnounced,
  extendSittingAnnounced,
  rescheduleSittingAnnounced,
  startSittingAnnounced,
  updateSittingAnnounced,
} from "./actions.js";
import { embedPlaceholder, wrapInPage, wrapInReveal } from "../obsidian.js";
import { i18nOf } from "../i18n/server.js";
import { InvalidInputError, NotFoundError, visibleRecord } from "./classes.js";
import { actsAsAdmin, classScope, identityOf, requireAdmin, requireTeacher, teacherPage } from "./gate.js";
import { contextFromQuery, teacherShell } from "./bar.js";
import { heldDirectory } from "./routes-classes.js";
import { createUndoStore, offerUndo, withoutQuestion } from "./undo.js";
import { copyTestWithAssignment, createOfflineTestWithAssignment, flushAssignments, slugLeftBehind } from "./submissions.js";

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

function escapeText(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/**
 * The board solution's slides (`board-solution`, design D11): a title slide,
 * then one per question in the test's own order and the course's language,
 * the correct answers marked, the share of submitted attempts holding the
 * question that got it right with the counts of correct, wrong and blank ones, and beside
 * each answer how many chose it - numbers, never a name. Without a submitted
 * attempt all of them are left out. The texts are the snapshot's, sanitized when imported.
 */
function solutionSlides(test, shares) {
  const en = test.course.language === "en";
  const text = en ? "textEn" : "textDe";
  const title = `
    <section class="sl-board-title">
      <h1>${escapeText(test.name)}</h1>
      <p>${escapeText(test.course.className.toUpperCase())} ${escapeText(test.course.subject)} · ${escapeText(test.course.yearName)}</p>
      <p>${en ? "Solution" : "Lösung"}${
        shares.submitted > 0 ? ` · ${shares.submitted} ${en ? (shares.submitted === 1 ? "attempt" : "attempts") : shares.submitted === 1 ? "Abgabe" : "Abgaben"}` : ""
      }</p>
    </section>`;
  const slides = test.questions.map((question, index) => {
    const correct = shares.correct.get(question.id) ?? 0;
    // A corrected question's shares are over the attempts that hold its current version (written-test-question-correction D3).
    const held = shares.held.get(question.id) ?? 0;
    const share =
      held > 0
        ? `<p class="sl-board-share">${en ? "Answered correctly" : "Richtig beantwortet"}: ${Math.round((100 * correct) / held)} % · ${correct} ${
            en ? "correct" : "richtig"
          } · ${shares.wrong.get(question.id) ?? 0} ${en ? "wrong" : "falsch"} · ${shares.blank.get(question.id) ?? 0} ${en ? "blank" : "leer"}</p>`
        : "";
    const count = (answer) => (held > 0 ? `<span class="sl-board-count">${shares.chosen.get(answer.id) ?? 0}×</span>` : "");
    const answers = question.answers
      .map(
        (answer) =>
          `<li class="${answer.correct ? "sl-board-correct" : "sl-board-wrong"}"><span class="sl-board-mark" aria-label="${
            answer.correct ? (en ? "correct" : "richtig") : en ? "wrong" : "falsch"
          }">${answer.correct ? "✓" : "✗"}</span><div>${answer[text]}</div>${count(answer)}</li>`
      )
      .join("");
    return `
    <section class="sl-board-question" data-question="${index + 1}">
      <h3>${en ? "Question" : "Frage"} ${index + 1}</h3>
      <div class="sl-board-text">${question[text]}</div>
      <ul class="sl-board-answers">${answers}</ul>
      ${share}
    </section>`;
  });
  return title + slides.join("");
}

export function registerTestRoutes(router, { db, handle, startPage, periods = [], directory = heldDirectory, undo = createUndoStore() }) {
  const api = (method, path, fn) =>
    router[method](
      `/api${path}`,
      requireTeacher,
      handle(async (req, res) => {
        res.json(await fn(req, res));
      })
    );
  // The id of a record of `kind` from the path, refused as missing outside the request's scope.
  const seen = async (req, kind, value) => visibleRecord(db, await classScope(db, req), kind, idParam(value));

  api("get", "/tests", async (req) => listTests(db, contextFromQuery(req.query), await classScope(db, req)));
  api("post", "/courses/:id/tests", async (req) => createTest(db, await seen(req, "course", req.params.id), req.body ?? {}));
  // An offline test (`offline-test`): no questions, a duration, a gradebook category and its handouts.
  // In a course bound to a submission platform with its column's assignment (`submission-platform`).
  api("post", "/courses/:id/offline-tests", async (req) => createOfflineTestWithAssignment(db, await seen(req, "course", req.params.id), { ...(req.body ?? {}), by: identityOf(req) }));
  // With the lessons of the course and its class, which the sitting forms mark (`course-timetable`).
  api("get", "/tests/:id", async (req) =>
    getTest(db, await seen(req, "test", req.params.id), { periods, people: directory().people, username: identityOf(req) })
  );
  // An offline test's new name renames its column's assignment before the answer.
  // Taking one question out can be undone (`undo.js`).
  api("put", "/tests/:id", async (req, res) => {
    const id = await seen(req, "test", req.params.id);
    offerUndo(undo, req, res, withoutQuestion(db, id, req.body ?? {}), { kind: "test", id });
    await flushAssignments(db);
    return getTest(db, id);
  });
  // Copying a test into a course (`test-copy`, copy-test-to-course design D3):
  // the courses it can go to, and the copy. Source and target are both
  // looked up in the request's scope, so a class the teacher is not entered
  // in answers 404 either way.
  api("get", "/tests/:id/copy-targets", async (req) => copyTargets(db, await seen(req, "test", req.params.id), await classScope(db, req)));
  api("post", "/tests/:id/copy", async (req) => {
    const { courseId, name, gradebookKind, assignment } = req.body ?? {};
    const sourceId = await seen(req, "test", req.params.id);
    if (!Number.isInteger(courseId) || courseId < 1) throw new InvalidInputError("exam.errors.tests.copyCourse");
    return copyTestWithAssignment(db, sourceId, await seen(req, "course", String(courseId)), { name, gradebookKind, assignment, by: identityOf(req) });
  });
  // The values of an offline test's handout variables (`exam-handout`), in every state of the test.
  api("put", "/tests/:id/variables", async (req) => setTestVariables(db, await seen(req, "test", req.params.id), req.body?.values));
  // Releasing an offline test's results to its students, and taking the
  // release back (`offline-test`, offline-test-grade-release design D4).
  api("put", "/tests/:id/release", async (req) => setRelease(db, await seen(req, "test", req.params.id), true));
  api("delete", "/tests/:id/release", async (req) => setRelease(db, await seen(req, "test", req.params.id), false));
  // Each write of a sitting tells the students' streams of open tests (`actions.js`).
  // The answer names the slug of the column's assignment that stays on the platform (`submission-platform`).
  api("delete", "/tests/:id", async (req) => {
    const id = await seen(req, "test", req.params.id);
    const slug = slugLeftBehind(db, db.prepare("SELECT assessment_id FROM test WHERE id = ?").get(id)?.assessment_id ?? null);
    return { ...deleteTestAnnounced(db, id, { admin: await actsAsAdmin(req) }), ...(slug ? { assignmentSlug: slug } : {}) };
  });
  api("post", "/tests/:id/sittings", async (req) => createSittingAnnounced(db, await seen(req, "test", req.params.id), req.body ?? {}));
  api("put", "/sittings/:id", async (req) => updateSittingAnnounced(db, await seen(req, "sitting", req.params.id), req.body ?? {}));
  api("delete", "/sittings/:id", async (req) => deleteSittingAnnounced(db, await seen(req, "sitting", req.params.id)));
  // Ending and extending also reach the sitting's live view.
  api("post", "/sittings/:id/end", async (req) => endSittingAnnounced(db, await seen(req, "sitting", req.params.id)));
  // Starting an offline sitting opens its window for everyone on it (exam-offline-sittings design D2).
  api("post", "/sittings/:id/start", async (req) => startSittingAnnounced(db, await seen(req, "sitting", req.params.id)));
  // A row of an offline sitting's attendance table. It reaches the sitting's
  // pages and the student's open tests at once (design D3).
  api("put", "/sittings/:id/participants/:username", async (req) => {
    const sittingId = await seen(req, "sitting", req.params.id);
    const participant = setAttendance(db, sittingId, req.params.username, req.body ?? {});
    notify(sittingId, "attendance", participant.username);
    return participant;
  });
  // The groups suggested from the sitting's seating arrangement
  // (seating-groups-and-sitting-arrangement D5): each changed participant
  // reaches the pages and the student's open tests as a change in the table does.
  api("post", "/sittings/:id/groups/suggest", async (req) => {
    const sittingId = await seen(req, "sitting", req.params.id);
    const suggestion = suggestGroups(db, sittingId);
    for (const participant of suggestion.participants) notify(sittingId, "attendance", participant.username);
    return suggestion;
  });
  // An offline sitting's single extension; an online one extends its start
  // window or its running attempts' writing time (sitting-start-window D4).
  api("post", "/sittings/:id/extend", async (req) => extendSittingAnnounced(db, await seen(req, "sitting", req.params.id), "sitting", req.body ?? {}));
  api("post", "/sittings/:id/extend-start", async (req) => extendSittingAnnounced(db, await seen(req, "sitting", req.params.id), "start", req.body ?? {}));
  api("post", "/sittings/:id/extend-writing", async (req) => extendSittingAnnounced(db, await seen(req, "sitting", req.params.id), "writing", req.body ?? {}));
  // Rescheduling deletes the sitting's attempts - an admin's alone once there
  // are any; an open live view drops their rows.
  api("post", "/sittings/:id/reschedule", async (req) =>
    rescheduleSittingAnnounced(db, await seen(req, "sitting", req.params.id), req.body ?? {}, { admin: await actsAsAdmin(req) })
  );
  // Discarding a test (discard-started-online-test D1, D4; makeup-for-everyone-not-written
  // D4), online or offline, open or over, is a teacher's: every attempt, entered
  // result and sitting goes, the students' pages and the former sittings' live
  // views are told. `attempts` confirms the number of results that go.
  api("post", "/tests/:id/discard", async (req) => discardTestAnnounced(db, await seen(req, "test", req.params.id), req.body ?? {}));
  api("post", "/attempts/:id/release", async (req) => releaseAttempt(db, await seen(req, "attempt", req.params.id)));
  api("get", "/tests/:id/preview", async (req) => previewView(db, await seen(req, "test", req.params.id)));
  // Taking over a pool correction into a written test as a new version, and
  // the treatment and weight of an earlier version afterwards
  // (written-test-question-correction design D6): any teacher of the course.
  // Every attempt is graded again; open live views and the students' result
  // pages are told.
  api("post", "/tests/:id/questions/:testQuestion/correction", async (req) => {
    const { treatment, weight, earlierWeight } = req.body ?? {};
    return announced(takeOverCorrection(db, await seen(req, "test", req.params.id), idParam(req.params.testQuestion), { treatment, weight, earlierWeight }, scoreAttempt));
  });
  api("put", "/tests/:id/questions/:testQuestion/version", async (req) => {
    const { treatment, weight } = req.body ?? {};
    return announced(setVersion(db, await seen(req, "test", req.params.id), idParam(req.params.testQuestion), { treatment, weight }, scoreAttempt));
  });
  const adminApi = (method, path, fn) =>
    router[method](
      `/api${path}`,
      requireAdmin,
      handle(async (req, res) => {
        res.json(await fn(req));
      })
    );
  adminApi("delete", "/tests/:id/questions/:testQuestion", async (req) =>
    announced(removeWrittenQuestion(db, await seen(req, "test", req.params.id), idParam(req.params.testQuestion), scoreAttempt))
  );
  adminApi("delete", "/attempts/:id", async (req) => announced(deleteAttempt(db, await seen(req, "attempt", req.params.id))));

  // The list the bar's "Online tests" button opens: the chosen course's tests,
  // the chosen class's when no course is chosen, or the school year's.
  router.get(
    "/tests",
    teacherPage,
    handle(async (req, res) => {
      const context = contextFromQuery(req.query);
      const params = {};
      if (context.courseId !== null) params.course = String(context.courseId);
      else if (context.classId !== null) params.class = String(context.classId);
      else if (context.yearId !== null) params.year = String(context.yearId);
      res.send(await teacherShell({ db, startPage, req, title: (t) => t("exam.pages.tests"), context, kind: "tests", params, current: "tests" }));
    })
  );

  router.get(
    "/tests/:id",
    teacherPage,
    handle(async (req, res) => {
      const test = getTest(db, await seen(req, "test", req.params.id));
      res.send(
        await teacherShell({
          db,
          startPage,
          req,
          title: test.name,
          context: { courseId: test.course.id },
          kind: "test-detail",
          params: { test: String(test.id) },
          current: "tests",
        })
      );
    })
  );

  // The solution on the board, as a deck in the presentation view. Teachers
  // only; anyone else lands where a path with nothing behind it lands.
  router.get(
    "/tests/:id/solution",
    teacherPage,
    handle(async (req, res) => {
      const test = getTest(db, await seen(req, "test", req.params.id));
      const slides = solutionSlides(test, correctShares(db, test.id));
      const { t } = await i18nOf(req);
      res.send(await wrapInReveal(slides, req, { title: t("exam.pages.solution", { name: test.name }) }));
    })
  );

  // A teacher trying a test as a student would see it, in a window of its
  // own and without the bar. The element saves and submits nothing. The page
  // is served without the chrome (`previewing`), as the element always opens
  // straight into the preview, and hot reload still reloads it.
  router.get(
    "/tests/:id/preview",
    teacherPage,
    handle(async (req, res) => {
      const test = getTest(db, await seen(req, "test", req.params.id));
      const { t } = await i18nOf(req);
      const title = t("exam.pages.tryTest", { name: test.name });
      const body = `
        <h1>${title.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</h1>
        ${embedPlaceholder("test", { test: String(test.id), preview: "1" }, t("app.embed.loading"))}`;
      res.send(await wrapInPage(body, startPage(), req, { title, wide: true, previewing: true }));
    })
  );
}
