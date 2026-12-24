/**
 * The lesson log as the reader's sidebar shows it (`reader-lesson-guide`,
 * design D1, D2, D5): which courses a user is led by, a span of one course's
 * lessons, and where an open page stands in it.
 *
 * Spans and places are cut from the students' plan (`studentPlan`), whose
 * fields are all a student may see; nothing is read beside it, so the sidebar
 * cannot tell more than the students' page of the plan does.
 */

import { datedLessons, resolveTarget } from "./calendar.js";
import { now } from "./classes.js";
import { viennaLocal } from "./client/periods.js";
import { addDays } from "./holidays.js";
import { hasPlans, mondayOf } from "./plan.js";
import { pagePlace } from "../obsidian.js";

/** How many lessons with an entry after the current week the view shows. */
const lessonsAhead = 4;

/** Whether `username` is a student of the class `classId` now. */
export function onRoster(db, username, classId) {
  return Boolean(db.prepare("SELECT 1 FROM roster_entry WHERE class_id = ? AND username = ? AND left_at IS NULL").get(classId, String(username ?? "").toLowerCase()));
}

/** For how long a course's next lesson is remembered, in milliseconds. */
const nextLessonFor = 60_000;

/** What `nextLessonKey` answered, per database and course: `{ at, key }`. */
const nextLessons = new WeakMap();

/**
 * `nextLessonKey`, laid out at most once a minute per course: a page render
 * asks for it, and it only orders the courses, so a change of the timetable or
 * the calendar may show a minute late.
 */
function rememberedNextLesson(db, courseId, periods, at) {
  if (!nextLessons.has(db)) nextLessons.set(db, new Map());
  const known = nextLessons.get(db);
  const time = Date.parse(at);
  const last = known.get(courseId);
  if (last && time >= last.at && time - last.at < nextLessonFor) return last.key;
  const key = nextLessonKey(db, courseId, periods, viennaLocal(at));
  known.set(courseId, { at: time, key });
  return key;
}

/** When the next lesson of the course takes place, as a sortable text; after every other for a course without one. */
function nextLessonKey(db, courseId, periods, local) {
  const none = "9999";
  const resolved = resolveTarget(db, { courseId });
  const { startsOn, endsOn } = resolved.year;
  const first = local.date > startsOn ? local.date : startsOn;
  // Mostly within two weeks; the rest of the year is laid out only behind long holidays.
  const near = addDays(first, 13);
  for (const [from, to] of [[first, near < endsOn ? near : endsOn], [addDays(near, 1), endsOn]]) {
    if (from > to) continue;
    const lesson = datedLessons(db, resolved, from, to, periods).find((each) => !each.cancelled && (each.date > local.date || each.end > local.time));
    if (lesson) return `${lesson.date} ${lesson.start}`;
  }
  return none;
}

/**
 * The courses whose lesson log leads `username` through the material:
 * `[{ id, subject, className }]`, the one whose next lesson comes first at the
 * front. A student's are those of the classes whose roster holds them, a
 * teacher's those they teach a lesson of; both only in school years that are
 * not closed, and only courses with a plan: lessons in configured periods, and
 * an entry in one of them or a chosen lesson plan. `asStudent` leaves out the
 * courses taught, whose students' pages would refuse a teacher
 * (`reader-lesson-log-entry`, design D1). Synchronous, since the reader asks
 * while it renders.
 */
export function lessonGuideCourses(db, username, periods, at = now(), { asStudent = false } = {}) {
  if (!username || periods.length === 0 || !hasPlans(db)) return [];
  const key = username.toLowerCase();
  const configured = periods.map((period) => period.n);
  const inPeriods = `period IN (${configured.map(() => "?").join(", ")})`;
  const taught = asStudent ? "" : `UNION SELECT course_id FROM course_lesson_teacher WHERE username = ? AND ${inPeriods}`;
  const courses = db
    .prepare(
      `SELECT k.id, k.subject, c.name AS className FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id
       WHERE y.closed_at IS NULL
         AND k.id IN (
           SELECT o.id FROM roster_entry r JOIN course o ON o.class_id = r.class_id WHERE r.username = ? AND r.left_at IS NULL
           ${taught})
         AND EXISTS (SELECT 1 FROM course_lesson l WHERE l.course_id = k.id AND l.${inPeriods})
         AND (k.forecast_id IS NOT NULL OR EXISTS (SELECT 1 FROM plan_entry e WHERE e.course_id = k.id AND e.${inPeriods}))
       ORDER BY c.name COLLATE NOCASE, k.subject COLLATE NOCASE, k.id`
    )
    .all(key, ...(asStudent ? [] : [key, ...configured]), ...configured, ...configured)
    .map((row) => ({ ...row }));
  if (courses.length < 2) return courses;
  const next = new Map(courses.map((course) => [course.id, rememberedNextLesson(db, course.id, periods, at)]));
  return courses.sort((a, b) => next.get(a.id).localeCompare(next.get(b.id)));
}

// ------------------------------------------------------------------ the span

/** The corpus path of a link to a page, or null for a link to something else. */
const corpusPathOf = (href) => (href?.startsWith("/md/") ? decodeURIComponent(href.slice("/md/".length)) : null);

/** A page of the plan as a link: its address, number, name and kind. */
const pageLink = (item) => ({ href: item.href, number: pagePlace(corpusPathOf(item.href)).number, name: item.name, pageKind: item.materialKind });

/**
 * One entry of a lesson. `expected` marks what comes from the lesson plan and
 * is no entry yet, as the students' page shows it paler.
 */
function entryView(item, expected = false) {
  const base = { note: item.note ?? null, reachedTo: item.reachedTo ?? null, continuedFrom: item.continuedFrom ?? null, ...(expected ? { expected } : {}) };
  if (item.kind === "page" && !item.planned && !item.plannedHomework) {
    return { kind: "page", ...(item.href ? pageLink(item) : { href: null, number: null, name: item.name, pageKind: item.materialKind }), ...base };
  }
  if (item.kind === "text") return { kind: "text", name: item.text, ...base };
  const planned = item.planned ?? (item.plannedHomework ? { kind: "homework", title: item.plannedHomework.title } : null);
  return planned ? { kind: "planned", name: planned.title, plannedKind: planned.kind, ...base } : null;
}

/** What is handed out, due, written or running in a lesson. */
function tasksOf(lesson) {
  return [
    ...lesson.entries.filter((item) => item.kind === "task").map((item) => ({ role: item.role, kind: item.taskKind, name: item.name, dueDate: item.dueDate, href: item.href })),
    ...lesson.sittings.map((sitting) => ({ role: "sitting", kind: "test", name: sitting.name, dueDate: null, href: null })),
    ...[...lesson.plannedDue, ...lesson.forecast.filter((item) => item.kind === "due")].map((item) => ({ role: "due", kind: "homework", name: item.title, dueDate: item.dueDate, href: null, expected: true })),
    ...lesson.running.map((item) => ({ role: "running", kind: "project", name: item.name, dueDate: item.dueDate, href: item.href })),
  ];
}

function lessonView(lesson) {
  return {
    date: lesson.date,
    period: lesson.period,
    start: lesson.start,
    end: lesson.end,
    takesPlace: !lesson.cancelled,
    reason: lesson.cancelledBy,
    entries: lesson.cancelled ? [] : [...lesson.entries.filter((item) => item.kind !== "task").map((item) => entryView(item)), ...lesson.forecast.map((item) => entryView(item, true))].filter(Boolean),
    tasks: lesson.cancelled ? [] : tasksOf(lesson),
  };
}

/** Every lesson of a students' plan as the sidebar shows it, in order. */
export function guideLessons(plan) {
  return plan.weeks
    .flatMap((week) => week.lessons.filter(Boolean))
    .map(lessonView)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/**
 * The weeks of `plan` (a students' plan) from `from` to `to`; without them the
 * week before the current one, the current one, and what follows up to the
 * fourth lesson that holds an entry, graded work among them: `{ from, earlier, weeks: [{ start, number,
 * lessons }] }`. `earlier` says whether lessons lie before `from`.
 */
export function guideSpan(plan, { from = null, to = null } = {}) {
  const lessons = guideLessons(plan);
  const monday = mondayOf(plan.today);
  const first = from ?? addDays(monday, -7);
  let shown;
  if (to !== null) {
    shown = lessons.filter((lesson) => lesson.date >= first && lesson.date <= to);
  } else {
    const nextMonday = addDays(monday, 7);
    const ahead = lessons.filter((lesson) => lesson.date >= nextMonday);
    const filled = ahead.filter((lesson) => lesson.entries.length > 0 || lesson.tasks.length > 0).slice(0, lessonsAhead);
    shown = [...lessons.filter((lesson) => lesson.date >= first && lesson.date < nextMonday), ...(filled.length > 0 ? ahead.slice(0, ahead.indexOf(filled.at(-1)) + 1) : [])];
  }
  const numbers = new Map(plan.weeks.map((week) => [week.monday, week.number]));
  const weeks = [];
  for (const lesson of shown) {
    const start = mondayOf(lesson.date);
    if (weeks.at(-1)?.start !== start) weeks.push({ start, number: numbers.get(start), lessons: [] });
    weeks.at(-1).lessons.push(lesson);
  }
  return { from: first, earlier: lessons.some((lesson) => lesson.date < first), weeks };
}

// ------------------------------------------------------------------ the page

/**
 * Where the page `page` (a corpus path) stands in `plan`: `{ lesson, before,
 * after }`, or null when no entry names it. The lesson is the first that names
 * it and is not over, or the last one; before and after are the nearest other
 * pages around it that the reader may read, each with its lesson's date.
 */
export function placeInPlan(plan, page) {
  const pages = guideLessons(plan).flatMap((lesson) => lesson.entries.filter((entry) => entry.kind === "page" && entry.href).map((entry) => ({ lesson, entry, path: corpusPathOf(entry.href) })));
  const naming = pages.filter((each) => each.path === page);
  if (naming.length === 0) return null;
  const { date, time } = plan.now;
  const here = naming.find(({ lesson }) => lesson.date > date || (lesson.date === date && lesson.end > time)) ?? naming.at(-1);
  const at = pages.indexOf(here);
  const link = (each) => {
    if (!each) return null;
    const { href, number, name, pageKind } = each.entry;
    return { href, number, name, pageKind, date: each.lesson.date };
  };
  const other = (each) => each.path !== page;
  const { lesson } = here;
  return {
    lesson: { date: lesson.date, period: lesson.period, start: lesson.start, end: lesson.end },
    before: link(pages.slice(0, at).findLast(other)),
    after: link(pages.slice(at + 1).find(other)),
  };
}

/** Whether an entry of the course, or its lesson plan, names `page` at all: spares laying out the plans that do not. */
function mayName(db, courseId, page) {
  return Boolean(
    db.prepare("SELECT 1 FROM plan_entry WHERE course_id = ? AND path = ?").get(courseId, page) ??
      db.prepare("SELECT 1 FROM course k JOIN forecast_lesson l ON l.forecast_id = k.forecast_id JOIN forecast_entry e ON e.lesson_id = l.id WHERE k.id = ? AND e.path = ?").get(courseId, page)
  );
}

/**
 * The answer about the open page: its place in the chosen course's `plan`, or,
 * when that does not name it, `other`: the first other course of the user
 * whose plan does. `planFor` lays out the plan of a course by its id.
 */
export async function guidePage(db, { plan, courses, courseId, page, planFor }) {
  const place = placeInPlan(plan, page);
  if (place) return { ...place, other: null };
  for (const course of courses) {
    if (course.id === courseId || !mayName(db, course.id, page)) continue;
    if (placeInPlan(await planFor(course.id), page)) return { lesson: null, before: null, after: null, other: course };
  }
  return { lesson: null, before: null, after: null, other: null };
}
