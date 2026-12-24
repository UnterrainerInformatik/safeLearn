/**
 * The changes of running sittings, for the teacher's live view (`online-test`,
 * exam-online-tests design D7): an in-process emitter keyed by sitting, fed by
 * the write paths of the attempts and by the sweep. Nothing polls the database
 * for changes; a listener hears of every change as it is written.
 *
 * An event names the participant and what happened - started, saved (with the
 * remaining time only), step (went on to another question), reopened (a
 * teacher opened a closed question again), submitted, away, back, suspicious (a new stretch
 * hidden by timing, out of full screen or with the tick rate down, a replaced
 * property, or full screen not available), refused device, released,
 * bound to the next browser after a release -
 * never an answer. An offline sitting (`offline-test`) has no attempts: its
 * events are the window's and the attendance's.
 */

import { EventEmitter } from "node:events";

import { heldDirectoryPeople } from "../middlewares/directory-service.js";
import { getCourse, lessonTeacherName, NotFoundError, now } from "./classes.js";
import { hasTwoGroups, isPaper, sittingTiming, testVariables } from "./tests.js";
import { handoutsOf } from "./handout.js";
import { browserLabel } from "./user-agent.js";
import { sittingsOfTest, teacherNoteOf, teacherNotesOf } from "./teacher-notes.js";
import { columnEntries, readScale, readTestScale } from "./gradebook.js";
import { gradeFor } from "./grading.js";
// A cycle with `attempts.js` (which calls `notify`); both are only called at run time.
import { reopenedIn, resumedAt, reviewOpen, scoreAttempt, standingOf } from "./attempts.js";

const emitter = new EventEmitter();
// One listener per open live view; a class's teachers are a handful.
emitter.setMaxListeners(0);

/** Tells every live view of `sittingId` that `type` happened to `username`'s attempt. */
export function notify(sittingId, type, username, data = {}) {
  emitter.emit(`sitting:${sittingId}`, { type, username, ...data });
  emitter.emit("tests", { username });
}

/**
 * Tells every live view of each of `sittingIds` that the teacher note of
 * `username` changed (exam-live-teacher-notes D2). Only the live views hear
 * of it: the student's stream of open tests is not told, so nothing on the
 * student's side moves when a note is written.
 */
export function notifyNote(sittingIds, username) {
  for (const sittingId of sittingIds) emitter.emit(`sitting:${sittingId}`, { type: "note", username });
}

/**
 * Tells every live view of each of `sittingIds` that the result of `username`
 * in the test's column changed (offline-live-view-grade D4): a result typed or
 * deleted in the sheet, or a question graded in the correction table. Like a
 * note, only the live views hear of it, never the student's stream of open tests.
 */
export function notifyResult(sittingIds, username) {
  for (const sittingId of sittingIds) emitter.emit(`sitting:${sittingId}`, { type: "result", username });
}

/**
 * `notifyResult` for a result in the gradebook column `columnId`: only for the
 * column of an offline test, whose sittings it tells; any other column has no
 * live view to tell.
 */
export function notifyColumnResult(db, columnId, username) {
  const test = db.prepare("SELECT id FROM test WHERE assessment_id = ?").get(columnId);
  if (test) notifyResult(sittingsOfTest(db, test.id), String(username ?? "").trim().toLowerCase());
}

/**
 * Tells every page of `sittingId` that its seating arrangement changed
 * (seating-groups-and-sitting-arrangement D4), so an open live view or
 * attendance page loads it again. Like a note, it does not reach the
 * student's stream of open tests: no student is shown the arrangement.
 */
export function notifySeating(sittingId) {
  emitter.emit(`sitting:${sittingId}`, { type: "seating", username: null });
}

/**
 * Tells every student's stream of open tests that a sitting was created,
 * changed or deleted - `username` null, since it may concern anyone on it.
 */
export function notifySittings() {
  emitter.emit("tests", { username: null });
}

/**
 * Calls `listener()` whenever the open tests of `username` may have changed:
 * a sitting written, or one of their own attempts. Answers the function that
 * stops it.
 */
export function listenTests(username, listener) {
  const heard = (event) => {
    if (event.username === null || event.username === username) listener();
  };
  emitter.on("tests", heard);
  return () => emitter.off("tests", heard);
}

/** Calls `listener(event)` for every change of `sittingId`; answers the function that stops it. */
export function listen(sittingId, listener) {
  const name = `sitting:${sittingId}`;
  emitter.on(name, listener);
  return () => emitter.off(name, listener);
}

/**
 * One participant as the live view shows them: not started, writing (with the
 * time left) or submitted; how often and how long they left the page; how
 * many requests from another browser were refused; the suspicious signal -
 * the replaced properties, the time hidden by timing and, while writing, the
 * time since the last heartbeat, the time out of full screen, whether full
 * screen was not available, and the time with the tick rate down beside its
 * current share; and which browser the
 * attempt is bound to and which was refused last (exam-live-bound-browser
 * D4) - `boundBrowser` null while the attempt is unbound or there is none,
 * its `full` null for a binding from before browser strings were kept; and
 * the teacher's note on them in this test, null for none; and `retake`, whether
 * they write a make-up again. Once submitted, `score`, `questionCount` and
 * `grade` - the grade the attempt's points give on `scale`, as `resultView`
 * shows it to the student (live-view-and-seating-plan D5) - null before. While
 * writing, `runningScore` and `runningGrade` instead: the points of the saved
 * answers so far, scored by `scoreAttempt` with unanswered questions wrong, and
 * the grade they give on `scale` (live-view-running-grade D2), with
 * `questionCount` filled already; both null otherwise. And
 * while writing, `nowHidden`, `nowOut` and `nowSlow`: whether the latest
 * heartbeat counted its span in that category (D6). While writing also
 * `count`, `closed` and `later`: how many questions the attempt has, how many
 * are closed, and how many wait because they were put off or opened again
 * (exam-one-question-forward D11), null otherwise; and `reopened`, every
 * question a teacher opened again with its time and the teacher, and when the
 * attempt had been submitted before it with which points. `reopenable`: whether
 * a teacher can open a question again - while writing, and once submitted until
 * the attempt's sitting is over (exam-reopen-after-submission D3). Never an
 * answer.
 */
function participantFrom(db, row, attempt, { count: refused, userAgent: refusedAgent }, at, offline = false, teacherNote = null, scale = null, entry = undefined) {
  // An offline sitting's participant is a row of the attendance table (exam-offline-sittings design D8),
  // with their result in the test's column (offline-live-view-grade D1).
  if (offline) {
    return {
      username: row.username,
      givenName: row.given_name,
      familyName: row.family_name,
      present: row.present === 1,
      group: row.handout_group,
      retake: row.retake === 1,
      ...offlineResultOf(entry),
      teacherNote,
    };
  }
  const status = attempt === undefined ? "not started" : attempt.submitted_at !== null ? "submitted" : "writing";
  const awayNow = attempt?.away_since && attempt.submitted_at === null ? Math.max(0, Date.parse(at) - Date.parse(attempt.away_since)) : 0;
  return {
    username: row.username,
    givenName: row.given_name,
    familyName: row.family_name,
    // Marked to write the test again in this make-up (makeup-for-everyone-not-written D5).
    retake: row.retake === 1,
    status,
    attemptId: attempt?.id ?? null,
    startedAt: attempt?.started_at ?? null,
    submittedAt: attempt?.submitted_at ?? null,
    remainingMs: status === "writing" ? Math.max(0, Date.parse(attempt.deadline) - Date.parse(at)) : null,
    away: Boolean(attempt?.away_since) && status === "writing",
    focusCount: attempt?.focus_count ?? 0,
    focusMs: (attempt?.focus_ms ?? 0) + awayNow,
    // The suspicious signal (exam-hidden-page-signals design D3/D6): teachers only, never the student's.
    tampered: attempt?.tamper_detail ? attempt.tamper_detail.split(",") : [],
    hiddenCount: attempt?.hidden_count ?? 0,
    hiddenMs: attempt?.hidden_ms ?? 0,
    silentMs: status === "writing" ? Math.max(0, Date.parse(at) - Date.parse(attempt.beat_at ?? resumedAt(db, attempt.id) ?? attempt.started_at)) : null,
    // Full screen and the tick rate (exam-fullscreen-tick-rate design D7), as teacher-only as the rest.
    fullscreenUnavailable: attempt?.fullscreen_unavailable === 1,
    outCount: attempt?.out_count ?? 0,
    outMs: attempt?.out_ms ?? 0,
    slowCount: attempt?.slow_count ?? 0,
    slowMs: attempt?.slow_ms ?? 0,
    tickShare: attempt?.tick_share === null || attempt?.tick_share === undefined ? null : attempt.tick_share / 1000,
    // What is current right now (D6): the latest beat's category, while writing only.
    nowHidden: status === "writing" && attempt.beat_hidden === 1,
    nowOut: status === "writing" && attempt.beat_out === 1,
    nowSlow: status === "writing" && attempt.beat_slow === 1,
    // The grade after submission (D5): teachers only, stripped from the view for the class.
    ...gradeOf(status === "submitted" ? attempt : null, scale),
    // The grade so far while writing (live-view-running-grade D2): as teacher-only as the grade.
    ...runningGradeOf(db, status === "writing" ? attempt : null, scale),
    // How far they are (exam-one-question-forward D11): teachers only, stripped from the view for the class.
    ...progressOf(db, status === "writing" ? attempt : null),
    reopened: attempt ? reopenedBy(db, attempt) : [],
    reopenable: attempt !== undefined && !reviewOpen(db, attempt, at),
    refused,
    bound: attempt ? attempt.device_hash !== null : null,
    boundBrowser: attempt && attempt.device_hash !== null ? browserLabel(attempt.device_user_agent) : null,
    refusedBrowser: refused > 0 && refusedAgent ? browserLabel(refusedAgent) : null,
    // The teacher's note on them (exam-live-teacher-notes D2): read by nothing that orders, colours or grades.
    teacherNote,
  };
}

/**
 * An offline participant's result as the sheet counts it (offline-live-view-
 * grade D1): `grade`, `value` (the counted fraction), `points` and `maxPoints`,
 * all null without a result; where the factor A:B raised it, also `factor`,
 * `enteredValue` and `resultGroup` - the group whose factor counted, named so
 * as not to stand in for the attendance's `group`.
 */
function offlineResultOf(entry) {
  if (!entry) return { grade: null, value: null, points: null, maxPoints: null };
  return {
    grade: entry.grade ?? null,
    value: entry.value ?? null,
    points: entry.points ?? null,
    maxPoints: entry.maxPoints ?? null,
    ...(entry.factor > 1 ? { resultGroup: entry.group, factor: entry.factor, enteredValue: entry.enteredValue } : {}),
  };
}

/**
 * The entries of the offline test's column, by username: everyone's, or one
 * student's (D1). Empty for a test without a column.
 */
function offlineEntries(db, test, scale, username = null) {
  if (test.assessment_id === null || test.assessment_id === undefined) return new Map();
  return columnEntries(db, test.course_id, test.assessment_id, scale, username);
}

/** `score`, `questionCount` and `grade` of a submitted attempt on `scale`; all null for none or no scale. */
function gradeOf(attempt, scale) {
  if (!attempt || !scale || attempt.score === null || attempt.score === undefined) return { score: null, questionCount: null, grade: null };
  const fraction = attempt.question_count === 0 ? 0 : attempt.score / attempt.question_count;
  return { score: attempt.score, questionCount: attempt.question_count, grade: gradeFor(fraction, scale) };
}

/**
 * `runningScore`, `runningGrade` and `questionCount` of a writing attempt on
 * `scale`; `runningScore` and `runningGrade` null for none or no scale -
 * nothing scored -, `questionCount` left to `gradeOf`.
 */
function runningGradeOf(db, attempt, scale) {
  if (!attempt || !scale) return { runningScore: null, runningGrade: null };
  const runningScore = scoreAttempt(db, attempt.id);
  const fraction = attempt.question_count === 0 ? 0 : runningScore / attempt.question_count;
  return { runningScore, questionCount: attempt.question_count, runningGrade: gradeFor(fraction, scale) };
}

/** `count`, `closed` and `later` of a writing attempt; all null for none. */
function progressOf(db, attempt) {
  if (!attempt) return { count: null, closed: null, later: null };
  const { count, closed, later } = standingOf(db, attempt.id);
  return { count, closed, later };
}

/** What was opened again in an attempt, each with the teacher by name where the directory knows them. */
function reopenedBy(db, attempt) {
  const { language } = getCourse(db, db.prepare("SELECT course_id FROM test WHERE id = ?").get(attempt.test_id).course_id);
  return reopenedIn(db, attempt.id, language).map((entry) => ({ ...entry, by: lessonTeacherName(heldDirectoryPeople(), entry.by) }));
}

function testKind(db, sitting) {
  return db.prepare("SELECT kind FROM test WHERE id = ?").get(sitting.test_id).kind;
}

function sittingRow(db, sittingId) {
  const sitting = db.prepare("SELECT * FROM sitting WHERE id = ?").get(sittingId);
  if (!sitting) throw new NotFoundError("exam.errors.tests.noSitting");
  return sitting;
}

function participantRows(db, sittingId, username = null) {
  // `p.*`, so a database before the retake column (022) still reads.
  const select = `SELECT p.*, s.given_name, s.family_name FROM sitting_participant p JOIN student s ON s.username = p.username
    WHERE p.sitting_id = ?`;
  return username === null
    ? db.prepare(`${select} ORDER BY s.family_name COLLATE NOCASE, s.given_name COLLATE NOCASE, p.username`).all(sittingId)
    : db.prepare(`${select} AND p.username = ?`).all(sittingId, username);
}

const noRefusals = { count: 0, userAgent: null };

/**
 * The refusals of the attempts `where` selects, per username: how many, and
 * the browser string of the latest.
 */
function refusalsOf(db, where, value) {
  const rows = db
    .prepare(
      `SELECT a.username, COUNT(*) AS n,
         (SELECT l.user_agent FROM refused_device l WHERE l.attempt_id = a.id ORDER BY l.at DESC, l.id DESC LIMIT 1) AS latest
       FROM refused_device r JOIN attempt a ON a.id = r.attempt_id ${where} GROUP BY a.id`
    )
    .all(value);
  return new Map(rows.map((row) => [row.username, { count: row.n, userAgent: row.latest }]));
}

/** One participant of a sitting, as `liveSnapshot` lists them; null for somebody who is not one. */
export function liveParticipant(db, sittingId, username, at = now()) {
  const sitting = sittingRow(db, sittingId);
  const [row] = participantRows(db, sittingId, username);
  if (!row) return null;
  const note = teacherNoteOf(db, sitting.test_id, row.username);
  if (testKind(db, sitting) === "offline") {
    const test = db.prepare("SELECT * FROM test WHERE id = ?").get(sitting.test_id);
    const entry = offlineEntries(db, test, readScale(db, test.course_id), row.username).get(row.username);
    return participantFrom(db, row, undefined, noRefusals, at, true, note, null, entry);
  }
  const attempt = db.prepare("SELECT * FROM attempt WHERE test_id = ? AND username = ?").get(sitting.test_id, username);
  const refused = attempt ? refusalsOf(db, "WHERE r.attempt_id = ?", attempt.id).get(username) : undefined;
  return participantFrom(db, row, attempt, refused ?? noRefusals, at, false, note, readTestScale(db, sitting.test_id));
}

/**
 * How long each writing attempt of a sitting has gone without a heartbeat at
 * `at`, per username (exam-hidden-page-signals design D3), and each one's
 * current tick rate (exam-fullscreen-tick-rate D7): what the live stream's
 * periodic `beats` tick carries, since an ordinary heartbeat emits no change.
 * And `now`, per username, the signs current with the latest beat
 * (live-view-and-seating-plan D6): `{ hidden, out, slow }`, with the times
 * of the three categories so far, so the clean share follows each beat. All empty for an
 * offline sitting, which has no attempts.
 */
export function liveSilence(db, sittingId, at = now()) {
  const rows = db
    .prepare("SELECT id, username, beat_at, started_at, tick_share, beat_hidden, beat_out, beat_slow, hidden_ms, out_ms, slow_ms FROM attempt WHERE sitting_id = ? AND submitted_at IS NULL")
    .all(sittingId);
  return {
    silent: Object.fromEntries(rows.map((row) => [row.username, Math.max(0, Date.parse(at) - Date.parse(row.beat_at ?? resumedAt(db, row.id) ?? row.started_at))])),
    // The tick rate changes with every beat without an event of its own (exam-fullscreen-tick-rate D7).
    share: Object.fromEntries(rows.map((row) => [row.username, row.tick_share === null ? null : row.tick_share / 1000])),
    now: Object.fromEntries(rows.map((row) => [row.username, {
        hidden: row.beat_hidden === 1,
        out: row.beat_out === 1,
        slow: row.beat_slow === 1,
        // The times grow with every beat of a running stretch, which emits no change (D1).
        hiddenMs: row.hidden_ms,
        outMs: row.out_ms,
        slowMs: row.slow_ms,
      }])),
  };
}

/**
 * A sitting as its live view shows it: the server's clock, the test, the
 * window, its state, whether its start window is open and when the last
 * participant's time runs out, and every participant. `screen` is the snapshot for the
 * view for the class: it carries no teacher note at all, so not even the
 * projector's developer tools see one (exam-live-teacher-notes D2).
 * `participants: false` builds no participant at all - the list is empty -
 * for a caller that reads only the sitting and the course.
 */
export function liveSnapshot(db, sittingId, at = now(), { screen = false, participants = true } = {}) {
  const sitting = sittingRow(db, sittingId);
  const test = db.prepare("SELECT * FROM test WHERE id = ?").get(sitting.test_id);
  const offline = test.kind === "offline";
  const course = getCourse(db, test.course_id);
  const attempts = new Map(db.prepare("SELECT * FROM attempt WHERE test_id = ?").all(test.id).map((attempt) => [attempt.username, attempt]));
  const refused = refusalsOf(db, "WHERE a.test_id = ?", test.id);
  const notes = screen ? new Map() : teacherNotesOf(db, test.id);
  // No scale for the view for the class: it is shown no grade, so none is computed, nor any attempt scored.
  const scale = screen ? null : readScale(db, course.id);
  // The offline test's results (D1), once for every participant; none for the view for the class (D3).
  const entries = offline && !screen && participants ? offlineEntries(db, test, scale) : new Map();
  return {
    serverTime: at,
    sitting: {
      id: sitting.id,
      opensAt: sitting.opens_at,
      closesAt: sitting.closes_at,
      durationS: sitting.duration_s,
      makeup: sitting.makeup === 1,
      startedAt: sitting.started_at,
      // `state`, `startOpen` and `endsAt` (sitting-start-window design D2):
      // no name, so the view for the class carries them as they are.
      ...sittingTiming(db, sitting, at),
    },
    kind: test.kind,
    // `attempts` counts the test's attempts, every sitting's: the number discarding it confirms.
    // `missingVariables`: the handout variables without a value, which block the start (`exam-handout`).
    test: {
      id: test.id,
      name: test.name,
      kind: test.kind,
      handouts: offline ? handoutsOf(test) : [],
      // A test on paper composed from the pool (`offline-test-questions`) and whether it has two groups.
      paper: offline && isPaper(test),
      twoGroups: offline && hasTwoGroups(db, test),
      missingVariables: offline ? testVariables(db, test, sitting).filter((variable) => variable.missing).map((variable) => variable.name) : [],
      attempts: attempts.size,
    },
    // A closed year's notes are read-only (`school-year-change`); the view disables their fields.
    course: { id: course.id, classId: course.classId, subject: course.subject, language: course.language, className: course.className, yearClosed: course.year.closed === true },
    // Without `participants`, none are built, so nothing is scored (live-view-running-grade D3).
    participants: participants
      ? participantRows(db, sittingId).map((row) =>
          withoutNoteOnScreen(
            participantFrom(db, row, attempts.get(row.username), refused.get(row.username) ?? noRefusals, at, offline, notes.get(row.username) ?? null, scale, entries.get(row.username)),
            screen
          )
        )
      : [],
  };
}

/**
 * A participant for the view for the class: without the teacher note's and the
 * grade's keys (the grade so far's too, and an offline result's -
 * offline-live-view-grade D3), and without how far they are, not just empty.
 */
function withoutNoteOnScreen(participant, screen) {
  if (!screen) return participant;
  const { teacherNote, score, questionCount, grade, runningScore, runningGrade, value, points, maxPoints, factor, enteredValue, resultGroup, count, closed, later, reopened, reopenable, ...rest } = participant;
  return rest;
}
