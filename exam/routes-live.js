/**
 * The teacher's live view of a sitting (`online-test`, exam-online-tests
 * design D7): a snapshot to fetch, and an event stream of its own that pushes
 * every change as it is written. Both are a teacher's alone; the stream is
 * separate from `/hot-reload`, which answers without authentication and never
 * carries exam data.
 *
 * The stream re-checks the session before each event and with each heartbeat:
 * still there, still acting as a teacher after the student-view downgrade. A
 * check that fails sends `refused` and ends the stream; a session whose token
 * is about to expire gets `renew`, and the client reconnects through an
 * ordinary request, which renews it.
 *
 * A teacher's note on a participant (exam-live-teacher-notes D2) is written
 * through a route of its own under the test, since it belongs to the test and
 * not to one sitting, and reaches every open live view of the test as a
 * `note` change. The snapshot for the view for the class (`?screen=1`)
 * carries no note.
 *
 * A sitting of a class the teacher is not entered in is answered as one that
 * does not exist (`class-teachers`), its stream included, which checks when it
 * opens. Removing the teacher from the class, or deleting the class, closes
 * their open streams of it (class-bound-teachers D5); the view reconnects and
 * is not found.
 */

import { getSitting } from "./tests.js";
import { closedQuestions, reopenQuestion } from "./attempts.js";
import { listen, liveParticipant, liveSilence, liveSnapshot, notifyNote } from "./live.js";
import { markedSnapshot } from "./actions.js";
import { setTeacherNote, sittingsOfTest } from "./teacher-notes.js";
import { flagParticipant, participantHolders } from "./participants.js";
import { classOfRecord, NotFoundError, onClassAccessChange, visibleRecord } from "./classes.js";
import { actsAsAdmin, classScope, holdsStudentImages, identityOf, requireTeacher, sessionNow, teacherPage } from "./gate.js";
import { withPhotoVersions } from "./photos.js";
import { teacherShell } from "./bar.js";
import { openEventStream } from "../event-stream.js";
import { embedPlaceholder } from "../obsidian.js";
import { i18nOf } from "../i18n/server.js";

function escapeHtml(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

const heartbeatMs = 25000;
// How often the stream tells the view how long each writing attempt has gone
// without a heartbeat (exam-hidden-page-signals design D3/D5).
const silenceMs = 5000;

export function registerLiveRoutes(router, { db, handle, startPage }) {
  // The id of a record of `kind` from the path, refused as missing outside the request's scope.
  const seen = async (req, kind, value) => visibleRecord(db, await classScope(db, req), kind, idParam(value));

  router.get(
    "/api/sittings/:id/live",
    requireTeacher,
    handle(async (req, res) => {
      res.json(markedSnapshot(db, await seen(req, "sitting", req.params.id), undefined, { screen: req.query.screen === "1" }, await holdsStudentImages(req)));
    })
  );

  // The teacher's note on a participant: `{ text }`, empty or white space
  // removes it. Answers `{ username, teacherNote }` as stored.
  router.put(
    "/api/tests/:testId/teacher-notes/:username",
    requireTeacher,
    handle(async (req, res) => {
      const testId = await seen(req, "test", req.params.testId);
      const stored = setTeacherNote(db, testId, req.params.username, req.body?.text ?? null);
      notifyNote(sittingsOfTest(db, testId), stored.username);
      res.json(stored);
    })
  );

  // The questions a writing participant has closed, and opening one of them
  // again for them alone (exam-one-question-forward D8): `{ question }` as the
  // list names it. A submitted attempt runs again by it, until its sitting is
  // over (exam-reopen-after-submission D3).
  router.get(
    "/api/sittings/:id/participants/:username/closed",
    requireTeacher,
    handle(async (req, res) => {
      res.json(closedQuestions(db, await seen(req, "sitting", req.params.id), req.params.username));
    })
  );

  router.post(
    "/api/sittings/:id/participants/:username/reopen",
    requireTeacher,
    handle(async (req, res) => {
      res.json(reopenQuestion(db, await seen(req, "sitting", req.params.id), req.params.username, req.body?.question, identityOf(req)));
    })
  );

  router.get(
    "/api/sittings/:id/events",
    requireTeacher,
    handle(async (req, res) => {
      const sittingId = await seen(req, "sitting", req.params.id);
      // Decided once for the stream; a stream that lost the teacher's session ends below anyway.
      const photos = await holdsStudentImages(req);
      const snapshot = markedSnapshot(db, sittingId, undefined, {}, photos);
      // The class the stream is about, and whether an admin opened it, who sees every class.
      const classId = classOfRecord(db, "sitting", sittingId);
      const admin = await actsAsAdmin(req);
      const username = identityOf(req);
      let stop = () => {};
      let stopAccess = () => {};
      let heartbeat = null;
      let silence = null;
      const stream = openEventStream(req, res, {
        // A proxy that buffers would hold the events back (task 6.4).
        headers: { "X-Accel-Buffering": "no" },
        onClose: () => {
          stop();
          stopAccess();
          clearInterval(heartbeat);
          clearInterval(silence);
        },
      });
      stream.send("snapshot", snapshot);
      // The teacher was removed from the class, or the class was deleted: the
      // stream ends at once, as for a session that no longer acts as a teacher.
      stopAccess = onClassAccessChange((change) => {
        if (stream.closed || admin || change.classId !== classId) return;
        if (change.username !== null && change.username !== username) return;
        stream.send("refused", { reason: "The session no longer sees this class." });
        stream.close();
      });

      // One check at a time, in the order the changes happened.
      let queue = Promise.resolve();
      const checked = (deliver) => {
        queue = queue.then(async () => {
          if (stream.closed) return;
          const now = await sessionNow(req, { teacher: true });
          if (now === "refused") {
            stream.send("refused", { reason: "The session no longer acts as a teacher." });
            stream.close();
            return;
          }
          if (now === "renew") {
            stream.send("renew", {});
            stream.close();
            return;
          }
          try {
            deliver();
          } catch (error) {
            // The sitting is gone - its test was discarded meanwhile: the stream has nothing left to tell.
            if (!(error instanceof NotFoundError)) throw error;
            stream.close();
          }
        });
      };
      stop = listen(sittingId, (event) =>
        checked(() => {
          // The test was discarded (discard-started-online-test D4): the sitting
          // is gone, so the view is told once and the stream ends.
          if (event.type === "discarded") {
            stream.send("discarded", { testId: event.testId });
            stream.close();
            return;
          }
          const at = new Date().toISOString();
          // Only the sitting and the course: building every participant would score every writing attempt (live-view-running-grade D3).
          const snapshot = liveSnapshot(db, sittingId, at, { participants: false });
          const flagged = (participant) => flagParticipant(participant, participantHolders(snapshot.course));
          const shown = (participant) => (photos ? withPhotoVersions(db, [participant])[0] : participant);
          stream.send("change", {
            type: event.type,
            serverTime: at,
            sitting: snapshot.sitting,
            // A change of the window itself (ended, extended) concerns no one participant.
            participant:
              event.username === null
                ? null
                : shown(flagged(liveParticipant(db, sittingId, event.username, at))),
          });
        })
      );
      heartbeat = setInterval(() => checked(() => stream.comment("heartbeat")), heartbeatMs);
      // An ordinary heartbeat emits no change, so the view learns here that they still arrive.
      silence = setInterval(
        () =>
          checked(() => {
            const at = new Date().toISOString();
            const { silent, share, now: current } = liveSilence(db, sittingId, at);
            if (Object.keys(silent).length > 0) stream.send("beats", { serverTime: at, silent, share, now: current });
          }),
        silenceMs
      );
    })
  );

  router.get(
    "/sittings/:id/live",
    teacherPage,
    handle(async (req, res) => {
      const sitting = getSitting(db, await seen(req, "sitting", req.params.id));
      res.send(
        await teacherShell({
          db,
          startPage,
          req,
          title: (t) => t("exam.pages.live", { name: sitting.testName }),
          context: { courseId: sitting.courseId },
          kind: "live",
          params: { sitting: String(sitting.id) },
          current: "tests",
        })
      );
    })
  );

  // The view for the class, to put on a projector from the teacher's own
  // session: a page of its own with no top bar, no navigation and no bar,
  // showing the sitting's state, window, time left and clock large, and how
  // many are writing - never a name.
  router.get(
    "/sittings/:id/screen",
    teacherPage,
    handle(async (req, res) => {
      const sitting = getSitting(db, await seen(req, "sitting", req.params.id));
      const title = escapeHtml(sitting.testName);
      const { t, lang, loc } = await i18nOf(req);
      res.send(`<!DOCTYPE html>
<html lang="${lang}" data-sl-locale="${loc}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="/css/main.css">
  <link rel="shortcut icon" href="/assets/favicon.ico" type="image/x-icon" />
  <title>${title}</title>
</head>
<body class="sl-exam-screen-page">
  <div id="markdown-content" class="sl-exam-screen-content">
    ${embedPlaceholder("live", { sitting: String(sitting.id), screen: "1" }, t("app.embed.loading"))}
  </div>
  <script type="module" src="/exam/assets/exam-client.js"></script>
</body>
</html>`);
    })
  );
}
