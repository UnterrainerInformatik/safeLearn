/**
 * What a teacher's action does beyond its service call: the writes of a
 * sitting tell the students' streams and the live views, a gradebook and a
 * live snapshot mark the Matura candidates. Shared by the browser routes and
 * the MCP tools (`mcp-tools`, design D4), so both paths have the same effects
 * by construction.
 */

import { createSitting, deleteSitting, deleteTest, discardTest, endSitting, extendSitting, extendStartWindow, extendWritingTime, rescheduleSitting, startSitting, updateSitting } from "./tests.js";
import { liveSnapshot, notify, notifyColumnResult, notifySittings } from "./live.js";
import { columnsWithCompetences, courseOverview, readScale, semesterToday } from "./gradebook.js";
import { ConflictError, ForbiddenError, getCourse, InvalidInputError, NotFoundError } from "./classes.js";
import { QuestionProblemsError } from "./pool-edit.js";
import { semesters } from "./grading.js";
import { flagParticipant, participantHolders, participantSetup } from "./participants.js";
import { withPhotoVersions } from "./photos.js";
import { courseEvents } from "./calendar.js";

/** `answer` after telling the students' streams of open tests that a sitting changed. */
export function announced(answer) {
  notifySittings();
  return answer;
}

/** `sitting` after telling its live view that its window changed, and the students' streams. */
export function announcedLive(sitting) {
  notify(sitting.id, "window", null);
  return announced(sitting);
}

/** Schedules a sitting of the test `testId` (`createSitting`) and tells the students' streams. */
export function createSittingAnnounced(db, testId, input = {}) {
  return announced(createSitting(db, testId, input));
}

/** Starts an offline sitting (`startSitting`), its window opening for everyone on it. */
export function startSittingAnnounced(db, sittingId) {
  return announcedLive(startSitting(db, sittingId));
}

/** Ends an open sitting now (`endSitting`). */
export function endSittingAnnounced(db, sittingId) {
  return announcedLive(endSitting(db, sittingId));
}

/** Changes a sitting's times, duration or participants (`updateSitting`) and tells the students' streams. */
export function updateSittingAnnounced(db, sittingId, input = {}) {
  return announced(updateSitting(db, sittingId, input));
}

/** Deletes a sitting (`deleteSitting`) and tells the students' streams. */
export function deleteSittingAnnounced(db, sittingId) {
  return announced(deleteSitting(db, sittingId));
}

/** Deletes a test (`deleteTest`), a written one only for an admin, and tells the students' streams. */
export function deleteTestAnnounced(db, testId, { admin = false } = {}) {
  return announced(deleteTest(db, testId, { admin }));
}

/**
 * Sets an online sitting that is over again (`rescheduleSitting`), deleting
 * its attempts - an admin's alone once there are any. An open live view
 * drops their rows; the students' streams are told.
 */
export function rescheduleSittingAnnounced(db, sittingId, input = {}, { admin = false } = {}) {
  const { deleted, ...sitting } = rescheduleSitting(db, sittingId, input, { admin });
  for (const username of deleted) notify(sitting.id, "deleted", username);
  return announcedLive(sitting);
}

/**
 * Discards a test with its attempts, entered results and sittings
 * (`discardTest`), `input.attempts` confirming how many results go. The former
 * sittings' live views and the students' streams are told.
 */
export function discardTestAnnounced(db, testId, input = {}) {
  const { discardedSittingId, discardedSittingIds, ...test } = discardTest(db, testId, input);
  for (const sittingId of discardedSittingIds) notify(sittingId, "discarded", null, { testId: test.id });
  return announced(test);
}

/** How a sitting is extended: an offline sitting's window, an online one's start window, or its running attempts' writing time. */
export const extensionKinds = Object.freeze({
  sitting: extendSitting,
  start: extendStartWindow,
  writing: extendWritingTime,
});

/** Extends a sitting by `input.minutes` in the way `kind` names (`extensionKinds`). */
export function extendSittingAnnounced(db, sittingId, kind, input = {}) {
  const extend = extensionKinds[kind];
  if (!extend) throw new InvalidInputError("exam.errors.tests.extendMinutes");
  return announcedLive(extend(db, sittingId, input));
}

/**
 * Runs `write`, which changes results of the column `columnId`, and once it
 * has returned - its transaction committed - tells the test's open live views
 * of each student of `usernames` (offline-live-view-grade D4). The sheet's
 * single field and a batch of results (mcp-write-tools D6) both go through it.
 */
export function setResultsAnnounced(db, columnId, usernames, write) {
  const answer = write();
  for (const username of usernames) notifyColumnResult(db, columnId, username);
  return answer;
}

/** The semester a request asks for, or the one running now in the course's year. */
export function semesterParam(value, course) {
  if (value === undefined || value === null || value === "") return semesterToday(course.year);
  if (!semesters.includes(value)) throw new InvalidInputError("exam.errors.gradebook.semester", { semesters: semesters.join(" or ") });
  return value;
}

/**
 * A course's gradebook for `semester` as its sheet shows it, the Matura
 * candidates marked (exam-participant-role D5); each row with its photo's
 * version only with `photos` (student-photos D2). With `students: false` only
 * the course, the semester, its scale, its columns and the events
 * (homework-due-element-and-matching D7): no row, no result, no note, no
 * feedback; of the competences only the curriculum's, the columns' and those
 * not assessed in the course yet.
 */
export function gradebookView(db, courseId, semester, { photos = false, students = true } = {}) {
  if (students === false) {
    const course = getCourse(db, courseId);
    const chosen = semesterParam(semester, course);
    return { course, semester: chosen, scale: readScale(db, courseId), ...columnsWithCompetences(db, course, chosen), events: courseEvents(db, courseId) };
  }
  const overview = courseOverview(db, courseId, semesterParam(semester, getCourse(db, courseId)));
  const holders = participantHolders(overview.course);
  const withPhotos = (rows) => (photos ? withPhotoVersions(db, rows) : rows);
  return {
    ...overview,
    participants: participantSetup(overview.course),
    students: withPhotos(overview.students.map((row) => flagParticipant(row, holders))),
    left: withPhotos(overview.left.map((row) => flagParticipant(row, holders))),
    // The events the course sees, for the date pickers and the grade-deadline hint (`calendar-events`).
    events: courseEvents(db, courseId),
  };
}

/**
 * A snapshot with the course's Matura candidates marked (exam-participant-role
 * D5), and with each participant's photo version when `photos` says the
 * session holds `student-images` (student-photos D2). The class's screen
 * shows no names, so it gets no photos either.
 */
export function markedSnapshot(db, sittingId, at, options = {}, photos = false) {
  const snapshot = liveSnapshot(db, sittingId, at, options);
  const holders = participantHolders(snapshot.course);
  const participants = snapshot.participants.map((participant) => flagParticipant(participant, holders));
  return { ...snapshot, participants: photos && !options.screen ? withPhotoVersions(db, participants) : participants };
}

/** The status a refusal of the module's own is answered with, or null for a failure. */
export function refusalStatus(error) {
  if (error instanceof QuestionProblemsError) return 422;
  if (error instanceof InvalidInputError) return 400;
  if (error instanceof ForbiddenError) return 403;
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConflictError) return 409;
  return null;
}
