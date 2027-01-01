/**
 * The lesson log as the reader's guide (`reader-lesson-guide`,
 * `reader-topic-tabs`): which courses a user is led by, the material of one
 * course by the blocks of its curriculum, and where an open page stands in it.
 *
 * Material and places are cut from the students' plan (`studentPlan`), whose
 * fields are all a student may see. Read beside it are only the titles of the
 * blocks that hold one of its pages.
 */

import { courseScope } from "./course-scope.js";
import { datedLessons, resolveTarget } from "./calendar.js";
import { now } from "./classes.js";
import { viennaLocal } from "./client/periods.js";
import { addDays } from "./holidays.js";
import { hasPlans } from "./plan.js";
import { subjectFamilies } from "./subject-colours.js";
import { pagePlace } from "../obsidian.js";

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
 * `[{ id, subject, className, curriculum, family }]`, the one whose next lesson
 * comes first at the front, `curriculum` whether the course teaches from one,
 * `family` the colours of its subject (`reader-course-colours`). A student's are those of the classes whose roster holds them, a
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
  const familyOf = subjectFamilies(db);
  const courses = db
    .prepare(
      `SELECT k.id, k.subject, c.name AS className, EXISTS (SELECT 1 FROM curriculum u WHERE u.id = k.curriculum_id) AS curriculum
       FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id
       WHERE y.closed_at IS NULL
         AND k.id IN (
           SELECT o.id FROM roster_entry r JOIN course o ON o.class_id = r.class_id WHERE r.username = ? AND r.left_at IS NULL
           ${taught})
         AND EXISTS (SELECT 1 FROM course_lesson l WHERE l.course_id = k.id AND l.${inPeriods})
         AND (k.forecast_id IS NOT NULL OR EXISTS (SELECT 1 FROM plan_entry e WHERE e.course_id = k.id AND e.${inPeriods}))
       ORDER BY c.name COLLATE NOCASE, k.subject COLLATE NOCASE, k.id`
    )
    .all(key, ...(asStudent ? [] : [key, ...configured]), ...configured, ...configured)
    .map((row) => ({ ...row, curriculum: row.curriculum === 1, family: familyOf(row.subject) }));
  if (courses.length < 2) return courses;
  const next = new Map(courses.map((course) => [course.id, rememberedNextLesson(db, course.id, periods, at)]));
  return courses.sort((a, b) => next.get(a.id).localeCompare(next.get(b.id)));
}

// ------------------------------------------------------------------ the span

/** The corpus path of a link to a page, or null for a link to something else. */
const corpusPathOf = (href) => (href?.startsWith("/md/") ? decodeURIComponent(href.slice("/md/".length)) : null);

/**
 * A page an entry names, as the sidebar shows it. `expected` marks what comes
 * from the lesson plan and is no entry yet; `source` is what its block is found
 * by (`reader-topic-tabs`, design D2) and never leaves the module.
 */
function pageOf(item, expected) {
  return { href: item.href, number: item.href ? pagePlace(corpusPathOf(item.href)).number : null, name: item.name, pageKind: item.materialKind, expected, source: item.source };
}

/** Whether an entry of a students' plan is a page to read: planned graded work is none yet. */
const isPage = (item) => item.kind === "page" && !item.planned && !item.plannedHomework;

/**
 * The lessons of a students' plan that take place, in order, each with the
 * pages it names: its entries, then what its lesson plan shows through.
 */
export function guideLessons(plan) {
  return plan.weeks
    .flatMap((week) => week.lessons.filter((lesson) => lesson && !lesson.cancelled))
    .map((lesson) => ({
      date: lesson.date,
      period: lesson.period,
      start: lesson.start,
      end: lesson.end,
      pages: [...lesson.entries.filter(isPage).map((item) => pageOf(item, false)), ...lesson.forecast.filter(isPage).map((item) => pageOf(item, true))],
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/** Whether `lesson` is not over at `now`, the school's clock. */
const isAhead = (lesson, now) => lesson.date > now.date || (lesson.date === now.date && lesson.end > now.time);

// ------------------------------------------------------------------ the tabs

/**
 * How the pages of a course find their block of the curriculum `curriculumId`:
 * `{ blocks: [{ id, title }], blockOf(source) }`, the blocks in the
 * curriculum's order. An item leads to its block; an entry written by hand, or
 * from an item this curriculum does not hold, to the first block with its page.
 * The blocks `unused`, a set of ids, are none here: a block the course's class
 * does not use is not told to its students (`subject-blocks`), and a page of
 * it stands with the pages of no block.
 */
function blocksOf(db, curriculumId, unused = new Set()) {
  const blocks = db.prepare("SELECT id, title FROM curriculum_block WHERE curriculum_id = ? ORDER BY grade, semester, position, id").all(curriculumId).filter((block) => !unused.has(block.id));
  const byItem = new Map();
  const byPath = new Map();
  const items = db.prepare("SELECT i.id, i.path, i.block_id FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? ORDER BY b.grade, b.semester, b.position, b.id, i.position, i.id");
  for (const { id, path, block_id: block } of items.all(curriculumId)) {
    if (unused.has(block)) continue;
    byItem.set(id, block);
    if (path !== null && !byPath.has(path)) byPath.set(path, block);
  }
  return { blocks, blockOf: ({ itemId, path }) => byItem.get(itemId) ?? byPath.get(path) ?? null };
}

/**
 * The material of `course` by the blocks of its curriculum
 * (`reader-topic-tabs`, design D1 to D4), cut from its students' plan `plan`:
 * `{ tabs, current, place }`. A tab is `{ number, title, pages }`, numbered
 * without gaps in the curriculum's order; the last, with neither, holds the
 * pages of no block. A page stands once, at the first lesson that names it,
 * those of the lesson log before those only the lesson plan names. `current`
 * is the index of the tab with the first page of the lesson that runs or comes
 * next, `place` where the corpus path `page` stands, `{ tab, position }`; each
 * null without one. No tab for a course without a curriculum.
 */
export function guideTabs(db, course, plan, page = null) {
  if (!course.curriculum) return { tabs: [], current: null, place: null };
  const lessons = guideLessons(plan);
  const { blocks, blockOf } = blocksOf(db, course.curriculum.id, courseScope(db, course).unused);
  const material = new Map();
  for (const expected of [false, true]) {
    for (const { pages, ...lesson } of lessons) {
      for (const { source, ...shown } of pages.filter((each) => each.expected === expected)) {
        if (!material.has(source.path)) material.set(source.path, { block: blockOf(source), page: { ...shown, lessons: [] } });
        const named = material.get(source.path).page.lessons;
        if (!named.some((each) => each.date === lesson.date && each.period === lesson.period)) named.push(lesson);
      }
    }
  }
  const held = [...material].map(([path, { block, page: shown }]) => ({ path, block, page: shown }));
  const numbered = blocks.filter((block) => held.some((each) => each.block === block.id)).map((block, index) => ({ id: block.id, number: index + 1, title: block.title }));
  const all = [...numbered, ...(held.some((each) => each.block === null) ? [{ id: null, number: null, title: null }] : [])];
  const tabOf = (path) => all.findIndex((tab) => tab.id === material.get(path)?.block);
  const inTab = (tab) => held.filter((each) => each.block === tab.id);
  const next = lessons.find((lesson) => lesson.pages.length > 0 && isAhead(lesson, plan.now));
  const at = page !== null && material.has(page) ? tabOf(page) : null;
  return {
    tabs: all.map((tab) => ({ number: tab.number, title: tab.title, pages: inTab(tab).map((each) => each.page) })),
    current: next ? tabOf(next.pages[0].source.path) : null,
    place: at === null ? null : { tab: at, position: inTab(all[at]).findIndex((each) => each.path === page) + 1 },
  };
}

// ------------------------------------------------------------------ the page

/**
 * Where the page `page` (a corpus path) stands in `plan`: `{ lesson, before,
 * after }`, or null when no entry names it. The lesson is the first that names
 * it and is not over, or the last one; before and after are the nearest other
 * pages around it that the reader may read, each with its lesson's date.
 */
export function placeInPlan(plan, page) {
  const pages = guideLessons(plan).flatMap((lesson) => lesson.pages.filter((entry) => entry.href).map((entry) => ({ lesson, entry, path: corpusPathOf(entry.href) })));
  const naming = pages.filter((each) => each.path === page);
  if (naming.length === 0) return null;
  const here = naming.find(({ lesson }) => isAhead(lesson, plan.now)) ?? naming.at(-1);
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
