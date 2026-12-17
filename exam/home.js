/**
 * What the module's start page shows a teacher (`exam-home`, design D8): what
 * needs them now and this week, and their own courses of a school year.
 *
 * - `running`: every sitting running now, with when it ends at the latest and
 *   how many participants are writing, have submitted and are flagged;
 * - `upcoming`: every sitting scheduled up to the end of the seventh day ahead
 *   (Vienna's calendar), earliest first;
 * - `unreleased`: per course, the release columns that hold results nobody
 *   released yet, with how many results that are;
 * - `courses`: the year's courses in the classes the user is entered in.
 *
 * The first three cover the classes the request sees (`classScope`, an admin
 * every class) and only the current school year; the courses only the classes
 * the user is entered in, an admin's included. Read synchronously, like every
 * other module read; bounded by the classes in scope.
 */

import { currentYear, getYear, scopeSql, viennaToday } from "./classes.js";
import { releaseKinds } from "./gradebook.js";
import { liveSnapshot } from "./live.js";
import { runningUntil, sittingState } from "./tests.js";
import { nextDate, viennaInstant } from "./client/periods.js";

/** How long a writing participant may go without a heartbeat before the live view flags them (`client/live.js`). */
const silentWarnMs = 20000;

/**
 * Whether the live view marks `participant` with its amber stripe: a
 * suspicious sign was recorded - manipulated, hidden, out of full screen, full
 * screen not available, silent for too long - or the tick rate went down. The
 * same rule as `hadSign` in the live view's client.
 */
export function flagged(participant) {
  return (
    participant.tampered?.length > 0 ||
    participant.hiddenCount > 0 ||
    participant.outCount > 0 ||
    participant.fullscreenUnavailable === true ||
    (participant.silentMs ?? 0) > silentWarnMs ||
    (participant.slowCount ?? 0) > 0
  );
}

/** The instant at which the seventh day after `at`'s Vienna date ends. */
export function endOfWeekAhead(at) {
  let date = viennaToday(at);
  for (let day = 0; day < 8; day += 1) date = nextDate(date);
  return viennaInstant(date, "00:00").toISOString();
}

/** The sittings of the courses in scope, with test, course and class, as `sittingState` reads them. */
function sittingsInScope(db, yearId, scope) {
  const filter = scopeSql(scope, "c.id");
  return db
    .prepare(
      `SELECT s.id, s.opens_at, s.closes_at, s.started_at, t.id AS test_id, t.name AS test_name, t.kind AS test_kind,
         k.id AS course_id, k.subject, c.id AS class_id, c.name AS class_name
       FROM sitting s JOIN test t ON t.id = s.test_id JOIN course k ON k.id = t.course_id JOIN class c ON c.id = k.class_id
       WHERE c.school_year_id = ?${filter.sql}
       ORDER BY s.opens_at, c.name, k.subject COLLATE NOCASE, s.id`
    )
    .all(yearId, ...filter.params);
}

function sittingEntry(row) {
  return {
    id: row.id,
    opensAt: row.opens_at,
    closesAt: row.closes_at,
    offline: row.test_kind === "offline",
    test: { id: row.test_id, name: row.test_name },
    course: { id: row.course_id, subject: row.subject },
    class: { id: row.class_id, name: row.class_name },
  };
}

/** The running sittings and the ones scheduled up to the end of the seventh day ahead. */
function sittingsDue(db, yearId, scope, at) {
  const end = endOfWeekAhead(at);
  const running = [];
  const upcoming = [];
  for (const row of sittingsInScope(db, yearId, scope)) {
    const offline = row.test_kind === "offline";
    const until = offline ? null : runningUntil(db, row.id, at);
    const state = sittingState({ offline, startedAt: row.started_at, opensAt: row.opens_at, closesAt: row.closes_at, runningUntil: until }, at);
    if (state === "open") {
      const snapshot = liveSnapshot(db, row.id, at);
      const participants = snapshot.participants;
      running.push({
        ...sittingEntry(row),
        endsAt: snapshot.sitting.endsAt ?? row.closes_at,
        writing: participants.filter((participant) => participant.status === "writing").length,
        submitted: participants.filter((participant) => participant.status === "submitted").length,
        flagged: offline ? 0 : participants.filter(flagged).length,
        present: offline ? participants.filter((participant) => participant.present).length : null,
      });
    } else if (state === "scheduled" && row.opens_at < end) {
      upcoming.push(sittingEntry(row));
    }
  }
  return { running, upcoming };
}

/** Per course in scope, the release columns that hold results and are not released, with their results. */
function unreleasedResults(db, yearId, scope) {
  const filter = scopeSql(scope, "c.id");
  return db
    .prepare(
      `SELECT k.id AS course_id, k.subject, c.id AS class_id, c.name AS class_name,
         COUNT(DISTINCT a.id) AS columns, COUNT(e.id) AS results
       FROM assessment a JOIN manual_entry e ON e.assessment_id = a.id
         JOIN course k ON k.id = a.course_id JOIN class c ON c.id = k.class_id
       WHERE c.school_year_id = ? AND a.released_at IS NULL AND a.kind IN (${releaseKinds.map(() => "?").join(", ")})${filter.sql}
       GROUP BY k.id
       ORDER BY c.name, k.subject COLLATE NOCASE`
    )
    .all(yearId, ...releaseKinds, ...filter.params)
    .map((row) => ({
      course: { id: row.course_id, subject: row.subject },
      class: { id: row.class_id, name: row.class_name },
      columns: row.columns,
      results: row.results,
    }));
}

/** The year's courses in the classes `username` is entered in, ordered by class and subject, with their counts. */
function ownCourses(db, yearId, username) {
  if (!username) return [];
  return db
    .prepare(
      `SELECT k.id, k.subject, k.language, c.id AS class_id, c.name AS class_name,
         (SELECT COUNT(*) FROM roster_entry r WHERE r.class_id = c.id AND r.left_at IS NULL) AS students,
         (SELECT COUNT(*) FROM test t WHERE t.course_id = k.id) AS tests,
         (SELECT COUNT(*) FROM assessment p WHERE p.course_id = k.id AND p.kind = 'project') AS projects
       FROM course k JOIN class c ON c.id = k.class_id
       WHERE c.school_year_id = ? AND c.id IN (SELECT class_id FROM class_teacher WHERE username = ?)
       ORDER BY c.name, k.subject COLLATE NOCASE`
    )
    .all(yearId, username.toLowerCase())
    .map((row) => ({
      id: row.id,
      subject: row.subject,
      language: row.language,
      class: { id: row.class_id, name: row.class_name },
      students: row.students,
      tests: row.tests,
      projects: row.projects,
    }));
}

/**
 * The start page's answer for school year `yearId` (the current one when
 * null). `scope` is the request's class scope, `username` the user's own.
 * `due` is false for any year but the current one: no sitting and no release
 * of another year is due now.
 */
export function homeOverview(db, { yearId = null, scope = null, username = null, at = new Date().toISOString() } = {}) {
  const current = currentYear(db);
  const year = yearId === null ? current : getYear(db, yearId);
  if (!year) return { year: null, due: false, running: [], upcoming: [], unreleased: [], courses: [] };
  const due = current !== null && current.id === year.id;
  const { running, upcoming } = due ? sittingsDue(db, year.id, scope, at) : { running: [], upcoming: [] };
  return {
    year: { id: year.id, name: year.name, current: due },
    due,
    running,
    upcoming,
    unreleased: due ? unreleasedResults(db, year.id, scope) : [],
    courses: ownCourses(db, year.id, username),
  };
}
