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
 * `lessonsAhead` answers the section "Your next lessons" (`lesson-forecast`
 * design D6) on its own, as the page loads it after the rest; `lessonsToCheck`
 * the section "To check off" (quick-lesson-log D1) likewise.
 *
 * The first three cover the classes the request sees (`classScope`, an admin
 * every class) and only the current school year; the courses only the classes
 * the user is entered in, an admin's included. Read synchronously, like every
 * other module read; bounded by the classes in scope.
 */

import { currentYear, getCourse, getYear, scopeSql, viennaToday } from "./classes.js";
import { releaseKinds } from "./gradebook.js";
import { liveSnapshot } from "./live.js";
import { runningUntil, sittingState } from "./tests.js";
import { nextDate, viennaInstant, viennaLocal } from "./client/periods.js";
import { checkOffWindow, hasPlans, lessonsStillToCheck, mondayOf, planOf, questionlessTest, unprepared } from "./plan.js";
import { addDays } from "./holidays.js";
import { hasEvents } from "./calendar.js";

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

/**
 * The events (`calendar-events`, design D8) from `from` to `to` that the
 * teacher `key` sees in the year `yearId`: the school's, those of the classes
 * they are entered in, and those of `courseIds`. Each once, under `date`, the
 * first of its days within the window, with its class or course; in order of
 * date.
 */
function eventsAhead(db, yearId, key, courseIds, from, to) {
  if (!hasEvents(db)) return [];
  const rows = db
    .prepare(
      `SELECT e.*, c.name AS class_name, k.subject AS course_subject, kc.id AS course_class_id, kc.name AS course_class_name
       FROM calendar_event e
       LEFT JOIN class c ON c.id = e.class_id
       LEFT JOIN course k ON k.id = e.course_id
       LEFT JOIN class kc ON kc.id = k.class_id
       WHERE e.school_year_id = ? AND e.from_date <= ? AND e.to_date >= ?
         AND ((e.class_id IS NULL AND e.course_id IS NULL)
           OR e.class_id IN (SELECT class_id FROM class_teacher WHERE username = ?)
           OR e.course_id IN (${courseIds.map(() => "?").join(", ") || "NULL"}))`
    )
    .all(yearId, to, from, key, ...courseIds);
  const order = ["matura-written", "matura-oral", "grade-deadline", "other"];
  return rows
    .map((row) => ({
      id: row.id,
      level: row.course_id !== null ? "course" : row.class_id !== null ? "class" : "school",
      kind: row.kind,
      label: row.label,
      fromDate: row.from_date,
      toDate: row.to_date,
      date: row.from_date < from ? from : row.from_date,
      class: row.class_id !== null ? { id: row.class_id, name: row.class_name } : row.course_id !== null ? { id: row.course_class_id, name: row.course_class_name } : null,
      course: row.course_id !== null ? { id: row.course_id, subject: row.course_subject } : null,
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || order.indexOf(a.kind) - order.indexOf(b.kind) || a.id - b.id);
}

/** The ids of the courses of the year `yearId` in which `key` teaches a lesson in a configured period. */
function teachingCourseIds(db, yearId, key, periods) {
  const configured = periods.map((period) => period.n);
  return db
    .prepare(
      `SELECT DISTINCT l.course_id AS id FROM course_lesson_teacher l JOIN course k ON k.id = l.course_id JOIN class c ON c.id = k.class_id
       WHERE c.school_year_id = ? AND l.username = ? AND l.period IN (${configured.map(() => "?").join(", ")})`
    )
    .all(yearId, key, ...configured)
    .map((row) => row.id);
}

/**
 * The teacher's own dated lessons of the current school year that start from
 * `at` to the end of the seventh day ahead and take place, earliest first,
 * each with what is planned in it as the plan shows it - entries, the
 * forecast, sittings - and `warning`, the reason it is unprepared, with
 * `warningTest`, the online test without questions it names
 * (lesson-forecast design D6). One plan reading per course the teacher has
 * lessons in, for those days only. `events` are the events of those days the
 * teacher sees (`eventsAhead`); they never count as lessons. Null without
 * periods or a current year; `{ hasLessons: false }` for a teacher who
 * entered no lesson.
 */
export function lessonsAhead(db, { username, at = new Date().toISOString(), periods = [], people = null } = {}) {
  if (periods.length === 0 || !username || !hasPlans(db)) return null;
  const year = currentYear(db);
  if (!year) return null;
  const key = username.toLowerCase();
  const courseIds = teachingCourseIds(db, year.id, key, periods);
  const local = viennaLocal(at);
  const last = addDays(local.date, 7);
  const events = eventsAhead(db, year.id, key, courseIds, local.date, last);
  if (courseIds.length === 0) return { hasLessons: false, lessons: [], unprepared: 0, events };
  const lessons = [];
  for (const id of courseIds) {
    const course = getCourse(db, id);
    const plan = planOf(db, course, periods, { from: local.date, to: last, people, at });
    for (const week of plan.weeks) {
      for (const lesson of week.lessons) {
        if (!lesson || lesson.cancelled || lesson.date < local.date || lesson.date > last) continue;
        if (lesson.date === local.date && lesson.start < local.time) continue;
        if (!lesson.teachers.some((teacher) => teacher.username === key)) continue;
        lessons.push({
          date: lesson.date,
          period: lesson.period,
          start: lesson.start,
          end: lesson.end,
          title: lesson.title,
          monday: mondayOf(lesson.date),
          course: { id: course.id, subject: course.subject },
          class: { id: course.classId, name: course.className },
          entries: lesson.entries,
          forecast: lesson.forecast ?? [],
          sittings: lesson.sittings.map((sitting) => ({ id: sitting.id, name: sitting.name, href: sitting.href })),
          running: lesson.running ?? [],
          warning: unprepared(lesson),
          warningTest: questionlessTest(lesson),
        });
      }
    }
  }
  lessons.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.class.name.localeCompare(b.class.name));
  return { hasLessons: true, lessons, unprepared: lessons.filter((lesson) => lesson.warning).length, events };
}

/**
 * The section "To check off" (quick-lesson-log D1, D2): the teacher's own
 * lessons of the current year in the last `checkOffDays` days, today
 * included, that take place, have started and hold a page or text entry not
 * held, latest first, each with its entries as the plan gives them; and
 * `older`, how many such lessons lie before that window (counted, not
 * listed). Null without periods, a current year, or a lesson the teacher
 * entered.
 */
export function lessonsToCheck(db, { username, at = new Date().toISOString(), periods = [], people = null } = {}) {
  if (periods.length === 0 || !username || !hasPlans(db)) return null;
  const year = currentYear(db);
  if (!year) return null;
  const key = username.toLowerCase();
  const courseIds = teachingCourseIds(db, year.id, key, periods);
  if (courseIds.length === 0) return null;
  const window = checkOffWindow(viennaLocal(at));
  const lessons = [];
  let older = 0;
  for (const id of courseIds) {
    const course = getCourse(db, id);
    for (const lesson of lessonsStillToCheck(db, course, periods, key, { ...window, people, at })) {
      lessons.push({
        date: lesson.date,
        period: lesson.period,
        start: lesson.start,
        end: lesson.end,
        title: lesson.title,
        monday: mondayOf(lesson.date),
        course: { id: course.id, subject: course.subject },
        class: { id: course.classId, name: course.className },
        entries: lesson.entries,
      });
    }
    older += lessonsStillToCheck(db, course, periods, key, { from: course.year.startsOn, to: addDays(window.from, -1), people, at }).length;
  }
  lessons.sort((a, b) => b.date.localeCompare(a.date) || b.start.localeCompare(a.start) || a.class.name.localeCompare(b.class.name));
  return { lessons, older };
}
