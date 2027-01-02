/**
 * The lesson plan of a course (`lesson-plan`, curriculum-and-lesson-plan
 * design D2-D4, D8): entries stored on a date and a period, laid onto the
 * course's dated lessons (`datedLessons`, `school-calendar` D8) at every read.
 *
 * - `planOf` is the one read model: columns, weeks with their lessons, notes,
 *   homework and sittings, entries without a lesson, and the next lesson.
 *   The teacher's grid and MCP read it as it is; `studentPlan` copies the
 *   fields a student may see into a new object.
 * - The writes check the dated lesson, the open year and the periods; the
 *   class scope is the caller's (routes, MCP tools).
 * - Moves and shifts send an intent; the arithmetic is `plan-moves.js`, the
 *   sequences are built here from the stored plan, so a stale page never
 *   writes a stale layout.
 *
 * No entry is ever removed by anything but its own removal: a cancelled
 * lesson keeps its entries, and an entry whose lesson is unticked or whose
 * period is no longer configured is an orphan until it is put back.
 *
 * Held is a mark of a page or text entry (held-entries design D1): a held
 * entry stays in its lesson when lessons, weeks and shifts move the plan,
 * the entries that are not held move around it.
 */

import { asRefusal, ConflictError, courseLessons, getCourse, inTransaction, InvalidInputError, NotFoundError, now, problemAt, programmeOfClass, rosterOf, validDate, viennaToday } from "./classes.js";
import { calendarEventsOf, datedLessons, resolveTarget } from "./calendar.js";
import { checkedNote, checkedPage, checkedText, pageView } from "./curriculum.js";
import { pageTitle } from "./class-curriculum.js";
import { courseScope, movedInOf, movedOf, unusedOf } from "./course-scope.js";
import { addDays } from "./holidays.js";
import { entryCategory, semesterOf } from "./grading.js";
import { viennaInstant, viennaLocal, weekdayOf } from "./client/periods.js";
import { homeworkHandoutTitle, projectHandoutTitle, testHandoutTitle, titleMatches } from "./handout-title.js";
import { handoutDayOf, taskDates } from "./handout-day.js";
import { changedIndices, pull, push, rotate } from "./plan-moves.js";
import { coursesChoosing, dueElements, getForecast, hasForecasts, layForecast, lineageOf, plannedAssessments } from "./forecast.js";
import { coursePlanned, coursePlannedOf, doneEarlierView, forgetPlanned, gradedHandoutPaths, hasPlanned, isPresentation, notDone, notDoneView, passedOver, plannedFields, plannedKindOf, rememberPlanned, setupRow, slideFields, slideReader, sweepSetups, testLike } from "./planned-setup.js";
import { dueAfterDays, hasDueEntry, hasDueFollows, setHomeworkHandout, setHomeworkVisibleFrom } from "./homework.js";
import { setProjectPlannedStart } from "./projects.js";
import { windowOnDatesChanged, windowOnRedate } from "./submission-window.js";


/** Whether the database holds plans yet (migration 045). */
export function hasPlans(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'plan_entry'").get());
}

/** The Monday of the week `date` lies in. */
export function mondayOf(date) {
  return addDays(date, 1 - weekdayOf(date));
}

/** The ISO week number of `date`. */
export function isoWeek(date) {
  const thursday = addDays(date, 4 - weekdayOf(date));
  const firstOfYear = `${thursday.slice(0, 4)}-01-01`;
  return Math.floor((Date.parse(`${thursday}T00:00:00Z`) - Date.parse(`${firstOfYear}T00:00:00Z`)) / 86400000 / 7) + 1;
}

const keyOf = (date, period) => `${date}|${period}`;
const byLesson = (a, b) => a.date.localeCompare(b.date) || a.period - b.period;

// ------------------------------------------------------------------ the model

/**
 * A stored entry as the plan shows it. A task row (lesson-log-tasks D4) shows
 * its task from `tasks`, the course's homework and projects by id, with the
 * task's current due date; null for a task row whose task is not known. A row
 * that `awaits` is planned graded work not created yet
 * (assessments-from-planning D3): `{ kind: "planned", awaits, title, path,
 * setupId }`, never held.
 */
function entryView(row, tasks = null, course = null) {
  if (row.task_id !== null && row.task_id !== undefined) {
    const task = tasks?.get(row.task_id);
    if (!task) return null;
    return {
      id: row.id,
      kind: "task",
      role: row.task_role,
      taskId: task.id,
      taskKind: task.kind,
      name: task.name,
      dueDate: task.dueDate,
      handoutDay: task.handoutDay,
      // The title of its handout, which the brick shows below a name that differs (handout-named-bricks D4).
      handoutTitle: task.handoutTitle,
      // Its handout's page, a project's group 1's; null without (homework-from-lesson-plan D7).
      handoutPath: task.handoutPath ?? null,
      href: course ? taskHref(course, task) : null,
      note: null,
      text: null,
      continued: false,
      held: false,
      reachedTo: null,
      continuedFrom: null,
    };
  }
  if (isWaiting(row)) {
    return {
      id: row.id,
      kind: "planned",
      awaits: row.awaits,
      title: row.path !== null ? plannedTitle(row.awaits, row.path) : row.text,
      path: row.path,
      setupId: row.setup_id ?? null,
      itemId: row.item_id ?? null,
      forecastEntryId: row.forecast_entry_id ?? null,
      note: null,
      text: null,
      continued: false,
      held: false,
      reachedTo: null,
      continuedFrom: null,
    };
  }
  const page = row.path !== null;
  return {
    id: row.id,
    kind: page ? "page" : "text",
    ...(page ? pageView(row.path) : {}),
    note: page ? row.text : null,
    text: page ? null : row.text,
    itemId: row.item_id ?? null,
    continued: row.continued === 1,
    forecastEntryId: row.forecast_entry_id ?? null,
    held: isHeld(row),
    reachedTo: row.reached_to ?? null,
    continuedFrom: row.continued_from ?? null,
  };
}

/**
 * The dated lessons of `course` from `from` to `to`, one per date and
 * period - teachers of the same weekday and period in one - with whether
 * each takes place and the entry of time off that cancels it.
 */
function collapsedLessons(db, course, periods, from, to, people) {
  if (periods.length === 0 || to < from) return [];
  const resolved = resolveTarget(db, { courseId: course.id });
  const lessons = new Map();
  for (const lesson of datedLessons(db, resolved, from, to, periods, people)) {
    const key = keyOf(lesson.date, lesson.period);
    let held = lessons.get(key);
    if (!held) {
      held = {
        key,
        date: lesson.date,
        period: lesson.period,
        weekday: weekdayOf(lesson.date),
        start: lesson.start,
        end: lesson.end,
        cancelled: lesson.cancelled,
        cancelledBy: lesson.cancelledBy,
        teachers: [],
        titles: [],
      };
      lessons.set(key, held);
    }
    held.teachers.push({ username: lesson.username, name: lesson.name });
    if (!held.titles.includes(lesson.title)) held.titles.push(lesson.title);
  }
  return [...lessons.values()].sort(byLesson);
}

/**
 * Everything the moves and writes work on, for the whole school year: the
 * dated lessons by key with their entries' rows, the stored rows by id, and
 * the week notes by Monday.
 */
function loadPlan(db, course, periods, people = null) {
  const lessons = collapsedLessons(db, course, periods, course.year.startsOn, course.year.endsOn, people);
  const byKey = new Map(lessons.map((lesson) => [lesson.key, { ...lesson, rows: [] }]));
  const rows = db.prepare("SELECT * FROM plan_entry WHERE course_id = ? ORDER BY date, period, position, id").all(course.id);
  const notes = new Map();
  const orphans = [];
  for (const row of rows) {
    if (row.period === null) {
      if (!notes.has(row.date)) notes.set(row.date, []);
      notes.get(row.date).push(row);
      continue;
    }
    const lesson = byKey.get(keyOf(row.date, row.period));
    if (lesson) lesson.rows.push(row);
    else orphans.push(row);
  }
  return { lessons: [...byKey.values()], byKey, rows: new Map(rows.map((row) => [row.id, row])), notes, orphans };
}

/** Whether a stored row is material, not a task brick (lesson-log-tasks D3). */
const isMaterial = (row) => row.task_id === null || row.task_id === undefined;

/** Whether a stored row is held (held-entries D1): only a page or text entry ever is. */
const isHeld = (row) => row.held_by !== null && row.held_by !== undefined;

/** Whether a stored row is planned graded work that waits for its creation (assessments-from-planning D3). */
const isWaiting = (row) => row.awaits !== null && row.awaits !== undefined;

/** The title planned graded work of `kind` with the page `path` has, as the work created from it is named. */
function plannedTitle(kind, path) {
  if (kind === "homework") return homeworkHandoutTitle(path);
  return kind === "project" ? projectHandoutTitle([path]) : testHandoutTitle(path);
}

/** Whether a lesson is a slot: it takes place (held-entries D2). Its held entries stay in it when the plan moves. */
const isSlot = (lesson) => !lesson.cancelled;

/** The columns of a course: each weekday and period somebody teaches, with its name and teachers. */
function columnsOf(db, course, periods, people) {
  const columns = new Map();
  for (const lesson of courseLessons(db, course.id, periods, people)) {
    const key = `${lesson.weekday}-${lesson.period}`;
    let column = columns.get(key);
    if (!column) {
      const period = periods.find((candidate) => candidate.n === lesson.period);
      column = { key, weekday: lesson.weekday, period: lesson.period, start: period.start, end: period.end, titles: [], teachers: [] };
      columns.set(key, column);
    }
    if (!column.titles.includes(lesson.title)) column.titles.push(lesson.title);
    column.teachers.push({ username: lesson.username, name: lesson.name });
  }
  return [...columns.values()]
    .sort((a, b) => a.weekday - b.weekday || a.period - b.period)
    .map(({ titles, ...column }) => ({ ...column, title: titles.join(" / ") }));
}

/**
 * The sittings of the course's tests, with the test's name and their window in
 * Vienna time. `itemPath` or `setupId` is the planned item the test is of
 * (assessments-from-planning D9), `busyUntil` when its writing time is over:
 * an online test's window only lets students start. A test created from a
 * presentation names it as `slidePath`, never as `itemPath`: the slide is no
 * handout, and the test's lesson does not hold the presentation (slide-tests D4).
 */
function sittingsOf(db, courseId, at = now()) {
  const created = new Map(coursePlanned(db, courseId).filter((row) => row.test_id !== null).map((row) => [row.test_id, row]));
  return db
    .prepare(
      `SELECT s.id, s.opens_at, s.closes_at, s.duration_s, s.makeup, s.started_at, t.id AS test_id, t.name, t.kind, t.handout_a,
         (SELECT COUNT(*) FROM attempt a WHERE a.sitting_id = s.id) AS attempts
       FROM sitting s JOIN test t ON t.id = s.test_id WHERE t.course_id = ? ORDER BY s.opens_at, s.id`
    )
    .all(courseId)
    .map((row) => {
      const open = viennaLocal(row.opens_at);
      const close = viennaLocal(row.closes_at);
      return {
        id: row.id,
        testId: row.test_id,
        name: row.name,
        testKind: row.kind,
        makeup: row.makeup === 1,
        opensAt: row.opens_at,
        closesAt: row.closes_at,
        from: `${open.date}T${open.time}`,
        to: `${close.date}T${close.time}`,
        busyUntil: row.kind === "offline" ? row.closes_at : new Date(Date.parse(row.closes_at) + (row.duration_s ?? 0) * 1000).toISOString(),
        date: open.date,
        href: `/exam/tests/${row.test_id}`,
        itemPath: (isPresentation(created.get(row.test_id)?.path) ? null : created.get(row.test_id)?.path) ?? row.handout_a ?? null,
        ...(isPresentation(created.get(row.test_id)?.path) ? { slidePath: created.get(row.test_id).path } : {}),
        setupId: created.get(row.test_id)?.setup_id ?? null,
        // Whether its brick may be dragged onto another lesson (lesson-log-tasks D5): not opened, not started, no attempt.
        movable: row.attempts === 0 && (row.kind === "offline" ? row.started_at === null : row.opens_at > at),
      };
    });
}

/**
 * The course's homework and projects (lesson-log-tasks D2), by id: `{ id,
 * kind, name, dueDate, handoutDay, handoutTitle, endedAt }`. The due date is the gradebook date; the
 * hand-out day of a homework is its handout's visible-from day while it has a
 * handout file, of a project the Vienna day of its first start, before that
 * its planned start, otherwise null. The handout's title is a homework's
 * handout page's name, a project's its group handouts' (handout-named-bricks
 * D2, D4), null without a handout.
 */
export function tasksOfCourse(db, courseId) {
  const rows = db
    .prepare(
      `SELECT a.id, a.kind, a.name, a.held_on, h.path AS handout_path,
         CASE WHEN h.path IS NOT NULL THEN h.visible_from END AS handout_from,
         r.first_started_at, r.planned_start, r.ended_at
       FROM assessment a
       LEFT JOIN homework_handout h ON h.assessment_id = a.id AND a.kind = 'homework'
       LEFT JOIN project_run r ON r.assessment_id = a.id AND a.kind = 'project'
       WHERE a.course_id = ? AND a.kind IN ('homework', 'project') ORDER BY a.held_on, a.id`
    )
    .all(courseId);
  const projectPaths = new Map();
  for (const handout of db
    .prepare("SELECT h.assessment_id AS id, h.path FROM project_handout h JOIN assessment a ON a.id = h.assessment_id WHERE a.course_id = ? ORDER BY h.assessment_id, h.position")
    .all(courseId)) {
    if (!projectPaths.has(handout.id)) projectPaths.set(handout.id, []);
    projectPaths.get(handout.id).push(handout.path);
  }
  return new Map(
    rows.map((row) => {
      const handoutDay = handoutDayOf(row.kind, { handoutPath: row.handout_path, visibleFrom: row.handout_from, firstStartedAt: row.first_started_at, plannedStart: row.planned_start });
      // The Vienna day a project was ended on, null while it runs, before its start and after a restart (project-runs-in-lesson-log D2).
      const endedAt = row.kind === "project" && row.ended_at ? viennaLocal(row.ended_at).date : null;
      const handoutTitle = row.kind === "homework" ? homeworkHandoutTitle(row.handout_path) : projectHandoutTitle(projectPaths.get(row.id) ?? []);
      // Every handout page of the task, and the one a brick names: a homework's, a project's group 1's (homework-from-lesson-plan D7).
      const handoutPaths = row.kind === "homework" ? (row.handout_path ? [row.handout_path] : []) : projectPaths.get(row.id) ?? [];
      return [row.id, { id: row.id, kind: row.kind, name: row.name, dueDate: row.held_on, handoutDay, handoutTitle, endedAt, handoutPath: handoutPaths[0] ?? null, handoutPaths }];
    })
  );
}

/** Where a teacher opens a task: a homework's column on the gradebook of its semester, a project's page. */
function taskHref(course, task) {
  return task.kind === "project" ? `/exam/projects/${task.id}` : `/exam/courses/${course.id}/gradebook?semester=${semesterOf(task.dueDate, course.year)}`;
}

/** The date a task's brick of `role` is placed from, or null when it has none. */
const taskDate = (task, role) => (role === "handout" ? task.handoutDay : task.dueDate);

/**
 * The lesson a task's brick of `role` belongs on (lesson-log-tasks D2): the
 * first lesson that takes place on or after the hand-out day, the last that
 * takes place on or before the due date, of the course's school year;
 * cancelled ones do not count. Undefined when there is none, also
 * for a date outside the year.
 */
function computedLesson(lessons, year, role, date) {
  if (!date || date < year.startsOn || date > year.endsOn) return undefined;
  if (role === "handout") return lessons.find((lesson) => !lesson.cancelled && lesson.date >= date);
  return lessons.findLast((lesson) => !lesson.cancelled && lesson.date <= date);
}

/** The periods the module runs with, for the writers of task dates that do not carry them (`reconcileCourseTasks`). */
let modulePeriods = [];

/** Tells the plan the school's periods, once at the module's start. */
export function usePlanPeriods(periods) {
  modulePeriods = Array.isArray(periods) ? periods : [];
}

/**
 * Keeps the task bricks of `course` as its tasks' dates ask (lesson-log-tasks
 * D2): a brick whose task or date is gone goes; a brick whose anchor is not
 * its task's date any more is placed anew, as the last entry of its computed
 * lesson; a task without a brick gets one when it finds a lesson. A brick
 * moved by hand keeps its anchor and stays. Nothing is written when nothing
 * differs, and nothing at all in a closed year or without periods. Answers
 * whether it wrote.
 */
export function reconcileTasks(db, course, periods) {
  if (course.year.closed || periods.length === 0 || !hasPlans(db)) return false;
  const tasks = tasksOfCourse(db, course.id);
  const rows = db.prepare("SELECT id, date, period, task_id, task_role, task_anchor FROM plan_entry WHERE course_id = ? AND task_id IS NOT NULL").all(course.id);
  const stored = new Map(rows.map((row) => [`${row.task_id}|${row.task_role}`, row]));
  const wanted = new Map();
  for (const task of tasks.values()) {
    for (const role of ["handout", "due"]) {
      const date = taskDate(task, role);
      if (date) wanted.set(`${task.id}|${role}`, { task, role, date });
    }
  }
  const removals = rows.filter((row) => wanted.get(`${row.task_id}|${row.task_role}`)?.date !== row.task_anchor);
  const pending = [...wanted.values()].filter(({ task, role, date }) => stored.get(`${task.id}|${role}`)?.task_anchor !== date);
  if (removals.length === 0 && pending.length === 0) return false;
  const lessons = collapsedLessons(db, course, periods, course.year.startsOn, course.year.endsOn, null);
  const placements = pending.map((want) => ({ ...want, lesson: computedLesson(lessons, course.year, want.role, want.date) })).filter((want) => want.lesson);
  if (removals.length === 0 && placements.length === 0) return false;
  writing(db, () => {
    const touched = new Map();
    const remove = db.prepare("DELETE FROM plan_entry WHERE id = ?");
    for (const row of removals) {
      remove.run(row.id);
      touched.set(keyOf(row.date, row.period), { date: row.date, period: row.period });
    }
    const idsOf = (date, period) => db.prepare("SELECT id FROM plan_entry WHERE course_id = ? AND date = ? AND period = ? ORDER BY position, id").all(course.id, date, period).map((row) => row.id);
    for (const { date, period } of touched.values()) placeEntries(db, idsOf(date, period), date, period);
    const insert = db.prepare("INSERT INTO plan_entry (course_id, date, period, position, task_id, task_role, task_anchor) VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const { task, role, date, lesson } of placements) {
      insert.run(course.id, lesson.date, lesson.period, idsOf(lesson.date, lesson.period).length, task.id, role, date);
    }
  });
  return true;
}

/**
 * `reconcileTasks` for the course `courseId` with the module's periods, for
 * the writers of task dates (gradebook columns, homework handouts, projects):
 * the plan's reads reconcile anyway, this keeps Undo snapshots and answers in
 * step. Does nothing without periods or plans.
 */
export function reconcileCourseTasks(db, courseId) {
  if (modulePeriods.length === 0 || !hasPlans(db) || !Number.isInteger(courseId)) return false;
  let course;
  try {
    course = getCourse(db, courseId);
  } catch (error) {
    if (error instanceof NotFoundError) return false;
    throw error;
  }
  return reconcileTasks(db, course, modulePeriods);
}

/**
 * Lets the due dates of `course`'s homework follow their due lessons
 * (homework-due-element-and-matching D4): every homework that follows a due
 * element is due on the date of the open lesson that element is laid onto
 * now. A date that differs is written, with the assignment's window following
 * (`windowOnRedate`); a homework whose due element lands on no dated lesson -
 * removed, another lesson plan chosen, beyond the year - stops following it
 * and keeps its date, following its hand-out day + 7 days from then on. A due
 * date that lies before today stays. Nothing in a closed year or without
 * periods. The caller places the bricks (`reconcileTasks`). Answers the
 * homework changed, `{ id, name, dueDate }`.
 */
export function followDueLessons(db, course, periods, { at = now() } = {}) {
  if (course.year.closed || periods.length === 0 || !course.forecast || !hasPlans(db) || !hasForecasts(db) || !hasDueEntry(db)) return [];
  const following = followingHomework(db, course.id);
  if (following.size === 0) return [];
  const today = viennaToday(at);
  const layout = forecastLayout(db, course, loadPlan(db, course, periods), sittingsOf(db, course.id, at), today);
  const changed = [];
  writing(db, () => {
    for (const [lineage, homework] of following) {
      if (homework.heldOn < today) continue;
      const landed = layout?.dueAt.get(lineage);
      if (!landed) {
        db.prepare("UPDATE assessment SET due_entry_id = NULL WHERE id = ?").run(homework.id);
        continue;
      }
      if (landed.date === homework.heldOn) continue;
      db.prepare("UPDATE assessment SET held_on = ? WHERE id = ?").run(landed.date, homework.id);
      windowOnRedate(db, homework.id, homework.heldOn, today);
      changed.push({ id: homework.id, name: homework.name, dueDate: landed.date });
    }
  });
  return changed;
}

/**
 * `followDueLessons` and `reconcileTasks` for the course `courseId` with the
 * module's periods, for a change of its plan (`withPlanChange`) or of a
 * homework's date (homework-due-element-and-matching D4). Answers the
 * homework whose due date changed.
 */
export function followDueOfCourse(db, courseId, { at = now() } = {}) {
  if (modulePeriods.length === 0 || !hasPlans(db) || !Number.isInteger(courseId)) return [];
  let course;
  try {
    course = getCourse(db, courseId);
  } catch (error) {
    if (error instanceof NotFoundError) return [];
    throw error;
  }
  const changed = followDueLessons(db, course, modulePeriods, { at });
  if (changed.length > 0) reconcileTasks(db, course, modulePeriods);
  return changed;
}

/**
 * `followDueOfCourse` for every course of an open year that chose forecast
 * `forecastId`, after a change of that lesson plan (homework-due-element-and-matching D4).
 */
export function followDueOfForecast(db, forecastId, { at = now() } = {}) {
  if (!hasDueEntry(db) || !Number.isInteger(forecastId)) return [];
  return coursesChoosing(db, forecastId).flatMap((course) => followDueOfCourse(db, course.id, { at }));
}

/** The course of a gradebook column, homework or project `assessmentId`, or null. */
export function courseOfTask(db, assessmentId) {
  return db.prepare("SELECT course_id FROM assessment WHERE id = ?").get(assessmentId)?.course_id ?? null;
}

/** Whether a sitting's window overlaps a lesson's clock times on its date. */
const overlaps = (sitting, lesson) => sitting.from < `${lesson.date}T${lesson.end}` && `${lesson.date}T${lesson.start}` < sitting.to;

/**
 * Whether a sitting takes a lesson (assessments-from-planning D4): it covers
 * half of it or more, its writing time included. A short test leaves room for
 * what else the lesson holds.
 */
function takes(sitting, lesson) {
  if (!overlaps(sitting, lesson)) return false;
  const [start, end] = [viennaInstant(lesson.date, lesson.start), viennaInstant(lesson.date, lesson.end)].map((instant) => new Date(instant).getTime());
  return (Math.min(Date.parse(sitting.busyUntil), end) - Math.max(Date.parse(sitting.opensAt), start)) * 2 >= end - start;
}

/** The semester a date of `year` lies in. */
const semesterOfDate = (date, year) => (date >= year.summerStartsOn ? 2 : 1);

/** How many days after its hand-out lesson a planned homework is due (homework-from-lesson-plan D3, D5). */
const plannedDueDays = 7;

/**
 * The homework of course `courseId` whose due date follows a due element of
 * the lesson plan (homework-due-element-and-matching D3): `due_follows = 1`
 * and `due_entry_id` set. A map from the due element's lineage key to `{ id,
 * name, heldOn }`.
 */
function followingHomework(db, courseId) {
  if (!hasDueEntry(db)) return new Map();
  return new Map(
    db
      .prepare("SELECT id, name, held_on, due_entry_id FROM assessment WHERE course_id = ? AND kind = 'homework' AND due_follows = 1 AND due_entry_id IS NOT NULL ORDER BY id")
      .all(courseId)
      .map((row) => [row.due_entry_id, { id: row.id, name: row.name, heldOn: row.held_on }])
  );
}

/**
 * The forecast laid onto the plan `model` (lesson-forecast design D2, D3), or
 * null for a course that chose none (several-lesson-plans D2):
 * `{ forecast, semesters, shown, plannedDue, dueAt, following }`, `shown`
 * mapping an open lesson's key to `{ semester, lesson }`, the forecast lesson
 * it shows. A lesson is open from `today` on when it takes place, holds no
 * entry, held or not, and no sitting of the course covers half of it
 * (`takes`). The plan's entries taken over count by their lineage, task bricks
 * taken over too; the handouts of the course's graded work and what it created
 * or took out leave their planned graded work out (homework-from-lesson-plan
 * D2, assessments-from-planning D4).
 *
 * Planned graded work shown carries `plannedKind`, its type, a planned
 * homework besides `plannedHomework: { path, title, dueDate }`.
 * With a due element laid onto an open lesson it is due on that lesson's date
 * and the due element shown there is its planned due brick, `{ kind: "due",
 * dueOf, title, dueDate }` (homework-due-element-and-matching D2); else it is
 * due 7 days after its open lesson, and `plannedDue` lists its planned due
 * bricks `{ key, monday, path, title, dueDate, forecastEntryId }`, `key` the
 * lesson that shows it, null for the Info of the due date's week (D3). A due
 * element followed by a homework carries `taskId`; one whose planned homework
 * is not shown and that no homework follows is left out. `dueAt` maps a due
 * element's lineage key to `{ key, date }`, where it lands; `following` is
 * `followingHomework`.
 */
function forecastLayout(db, course, model, sittings, today) {
  if (!course.forecast || !hasForecasts(db)) return null;
  const forecast = getForecast(db, course.forecast.id);
  const open = { 1: [], 2: [] };
  for (const lesson of model.lessons) {
    if (lesson.date < today || lesson.cancelled || lesson.rows.some(isMaterial)) continue;
    if (sittings.some((sitting) => takes(sitting, lesson))) continue;
    open[semesterOfDate(lesson.date, course.year)].push(lesson.key);
  }
  const planEntries = [...model.rows.values()]
    .filter((row) => row.period !== null && (isMaterial(row) || (row.forecast_entry_id ?? null) !== null))
    .map((row) => ({ path: isMaterial(row) ? row.path : null, forecastEntryId: row.forecast_entry_id ?? null }));
  const following = followingHomework(db, course.id);
  const done = coursePlanned(db, course.id);
  const waiting = [...model.rows.values()].filter(isWaiting);
  const semesters = layForecast(forecast, planEntries, open, {
    handouts: new Set([...gradedHandoutPaths(db, course.id), ...[...done, ...waiting].map((row) => row.path).filter((path) => path !== null)]),
    setups: new Set([...done, ...waiting].map((row) => row.setup_id).filter((id) => id !== null)),
    created: done.filter((row) => row.state === "created" && row.lineage !== null).map((row) => row.lineage),
    followed: new Set(following.keys()),
    // What the course did earlier is not planned again (course-done-earlier D3), and neither is what it does not do on purpose (`course-not-done`, design 3).
    earlier: passedOver(db, course.id).is,
    // Graded work is created only from what the course is shown (`curriculum-grades`): an entry of another grade's block shows through as any entry.
    otherBlock: courseScope(db, course).otherBlock,
  });
  const byKey = new Map(model.lessons.map((lesson) => [lesson.key, lesson]));
  // Where each due element lands and which planned homework are shown, before either is drawn (D2).
  const dueAt = new Map();
  const dueOfPath = new Map();
  const plannedPaths = new Set();
  for (const laid of semesters) {
    for (const [key, lesson] of laid.shown) {
      for (const entry of lesson.entries) {
        if (entry.planned === "homework") plannedPaths.add(entry.path);
        if (entry.kind !== "due" || dueAt.has(lineageOf(entry))) continue;
        const landed = { key, date: byKey.get(key).date, lineage: lineageOf(entry) };
        dueAt.set(landed.lineage, landed);
        if (!dueOfPath.has(entry.dueOf)) dueOfPath.set(entry.dueOf, landed);
      }
    }
  }
  const shown = new Map();
  const plannedDue = [];
  for (const laid of semesters) {
    for (const [key, lesson] of laid.shown) {
      const date = byKey.get(key).date;
      const entries = lesson.entries.flatMap(({ planned, ...entry }) => {
        if (entry.kind === "due") {
          const follower = following.get(lineageOf(entry));
          if (!follower && !plannedPaths.has(entry.dueOf)) return [];
          return [{ ...entry, dueDate: date, ...(follower ? { taskId: follower.id } : {}) }];
        }
        if (!planned) return [entry];
        if (planned !== "homework") return [{ ...entry, plannedKind: planned }];
        const due = dueOfPath.get(entry.path);
        const plannedHomework = { path: entry.path, title: homeworkHandoutTitle(entry.path), dueDate: due ? due.date : addDays(date, plannedDueDays) };
        if (!due) {
          const at = computedLesson(model.lessons, course.year, "due", plannedHomework.dueDate);
          plannedDue.push({ key: at?.key ?? null, monday: mondayOf(plannedHomework.dueDate), ...plannedHomework, forecastEntryId: entry.id });
        }
        return [{ ...entry, plannedKind: planned, plannedHomework }];
      });
      shown.set(key, { semester: laid.semester, lesson: { ...lesson, entries } });
    }
  }
  return { forecast, semesters, shown, plannedDue, dueAt, dueOfPath, following };
}

/** An empty set of pages and online tests, as `comingOf` answers them. */
const noItems = () => ({ paths: new Set(), setups: new Set() });

/**
 * What the coming lessons of `course` hold, and what of its matter finds no
 * lesson any more (`coverage-forecast`, design 2): `{ planned, noRoom, over,
 * lessonsLeft }`, by the lesson log's own laying-out (`forecastLayout`), so
 * there is no second opinion on which lesson is open. `planned`, `over` and
 * both of `noRoom` are `{ paths, setups }`, pages and online tests as sets:
 *
 * - `planned`: what a lesson of today or later that takes place holds as an
 *   entry - a page, planned graded work that waits, the handout of a homework
 *   or project -, what an open lesson shows from the lesson plan, and what a
 *   test was created from of which a sitting is still to come;
 * - `noRoom`: per semester (`1`, `2`) what the lessons of the lesson plan
 *   hold that find no open lesson, and the entries of today or later whose
 *   lesson is cancelled or gone;
 * - `over`: past entries not marked as held, and what the lessons of the
 *   lesson plan hold that the class is past;
 * - `lessonsLeft`: how many lessons take place from today to the end of the
 *   school year, today's included; null without configured periods, when
 *   nothing else is answered either.
 *
 * It writes nothing: unlike `planOf` it lets no due date follow and places no
 * task brick.
 */
export function comingOf(db, course, periods, { at = now() } = {}) {
  const coming = { planned: noItems(), noRoom: { 1: noItems(), 2: noItems() }, over: noItems(), lessonsLeft: null };
  if (periods.length === 0 || !hasPlans(db)) return coming;
  const today = viennaToday(at);
  const model = loadPlan(db, course, periods);
  const sittings = sittingsOf(db, course.id, at);
  const layout = forecastLayout(db, course, model, sittings, today);
  const tasks = tasksOfCourse(db, course.id);
  const add = (to, { path = null, setupId = null }) => {
    if (path !== null) to.paths.add(path);
    else if (setupId !== null) to.setups.add(setupId);
  };
  const addRow = (to, row) => {
    if (isMaterial(row)) add(to, { path: row.path, setupId: row.setup_id ?? null });
    else for (const path of tasks.get(row.task_id)?.handoutPaths ?? []) add(to, { path });
  };
  const roomless = (date) => coming.noRoom[semesterOfDate(date, course.year)];
  coming.lessonsLeft = 0;
  for (const lesson of model.lessons) {
    const ahead = lesson.date >= today;
    if (ahead && !lesson.cancelled) coming.lessonsLeft += 1;
    for (const row of lesson.rows) {
      if (ahead) addRow(lesson.cancelled ? roomless(lesson.date) : coming.planned, row);
      else if (!isHeld(row)) addRow(coming.over, row);
    }
  }
  for (const row of model.orphans) {
    if (row.date >= today) addRow(roomless(row.date), row);
    else if (!isHeld(row)) addRow(coming.over, row);
  }
  for (const sitting of sittings) if (sitting.opensAt > at) add(coming.planned, sitting.setupId !== null ? { setupId: sitting.setupId } : { path: sitting.itemPath });
  // A due element names its homework's page and holds nothing of it.
  const addEntries = (to, entries) => {
    for (const entry of entries) if (entry.kind !== "due") add(to, entry);
  };
  for (const { lesson } of layout?.shown.values() ?? []) addEntries(coming.planned, lesson.entries);
  for (const laid of layout?.semesters ?? []) {
    for (const lesson of laid.unfitLessons) addEntries(coming.noRoom[laid.semester], lesson.entries);
    addEntries(coming.over, laid.leftBehind);
  }
  return coming;
}

/**
 * A forecast entry as a lesson of the plan shows it: apart from its entries,
 * named by `forecastEntryId`. Planned graded work carries `planned: { kind,
 * title, setup, readiness }` (assessments-from-planning D5).
 */
function ghostView(db, course, entry) {
  const { id, plannedKind, ...rest } = entry;
  return { forecastEntryId: id, ...rest, ...(plannedKind ? { planned: plannedOf(db, course, { kind: plannedKind, path: entry.path ?? null, setupId: entry.setupId ?? null, title: entry.title ?? null }) } : {}) };
}

/** What a planned item not created yet shows in the lesson log of `course`: its type, title, settings and what is open. */
function plannedOf(db, course, { kind, path, setupId, title }) {
  const { setup = null, readiness = null } = plannedFields(db, course.curriculum?.id ?? null, { path, setupId });
  return { kind, title: path !== null ? plannedTitle(kind, path) : setup?.title ?? title, setup, readiness };
}

/** A planned due brick as a lesson or a week's Info shows it (homework-from-lesson-plan D3). */
const plannedDueView = (item) => ({ forecastEntryId: item.forecastEntryId, path: item.path, title: item.title, dueDate: item.dueDate });

/**
 * How far the class is from the forecast in the current semester (D2): the
 * lessons that took place before today against the forecast lesson reached,
 * `behind` their difference (negative when ahead), and `unfit`, the forecast
 * lessons with entries that find no open lesson. `semesters` tells `reached`,
 * `upcoming` and `unfit` of both.
 */
function deviationOf(layout, model, year, today) {
  const semester = today >= year.summerStartsOn ? 2 : 1;
  const tookPlace = model.lessons.filter((lesson) => semesterOfDate(lesson.date, year) === semester && lesson.date < today && !lesson.cancelled).length;
  const current = layout.semesters.find((laid) => laid.semester === semester);
  return {
    semester,
    tookPlace,
    reached: current.reached,
    behind: tookPlace - current.reached,
    unfit: current.unfit,
    semesters: layout.semesters.map(({ semester: number, reached, upcoming, unfit }) => ({ semester: number, reached, upcoming, unfit })),
  };
}

/**
 * Where each project runs (project-runs-in-lesson-log D1, D2): a map from a
 * lesson's key to `[{ taskId, name, dueDate, href }]`. A project runs in the
 * lessons that take place strictly after the lesson holding its hand-out
 * brick and strictly before the lesson holding its due brick, as they are
 * stored, in the order of `model.lessons`. A brick without a lesson (in the
 * Info of a week) bounds by its date instead: lessons on or after the
 * hand-out day, on or before the due date. A project without a hand-out
 * brick runs nowhere; an ended one runs up to its ended day. Homework never
 * runs.
 */
function runningOf(model, tasks, course) {
  const placedAt = new Map();
  model.lessons.forEach((lesson, index) => {
    for (const row of lesson.rows) if (!isMaterial(row)) placedAt.set(`${row.task_id}|${row.task_role}`, index);
  });
  const running = new Map();
  for (const task of tasks.values()) {
    if (task.kind !== "project") continue;
    const handoutAt = placedAt.get(`${task.id}|handout`);
    if (handoutAt === undefined && !task.handoutDay) continue;
    const dueAt = placedAt.get(`${task.id}|due`);
    const item = { taskId: task.id, name: task.name, dueDate: task.dueDate, handoutDay: task.handoutDay, handoutTitle: task.handoutTitle, href: taskHref(course, task) };
    model.lessons.forEach((lesson, index) => {
      if (lesson.cancelled) return;
      if (handoutAt !== undefined ? index <= handoutAt : lesson.date < task.handoutDay) return;
      if (dueAt !== undefined ? index >= dueAt : task.dueDate && lesson.date > task.dueDate) return;
      if (task.endedAt && lesson.date > task.endedAt) return;
      if (!running.has(lesson.key)) running.set(lesson.key, []);
      running.get(lesson.key).push(item);
    });
  }
  return running;
}

/** The course's homework and projects by each of their handout pages (homework-from-lesson-plan D7). */
function handoutOwners(tasks) {
  const owners = new Map();
  for (const task of tasks.values()) {
    for (const path of task.handoutPaths ?? []) if (!owners.has(path)) owners.set(path, { taskId: task.id, kind: task.kind, name: task.name });
  }
  return owners;
}

/** A page entry whose page is a handout of a homework or project of the course says so (`coveredByTask`). */
function withCoveringTask(view, owners) {
  if (!view || view.kind !== "page" || !owners.has(view.path)) return view;
  return { ...view, coveredByTask: owners.get(view.path) };
}

/**
 * Whether a lesson of the plan is unprepared (lesson-forecast design D6,
 * lesson-log-tasks D8, project-runs-in-lesson-log D3): it takes place, no
 * sitting covers half of it, and it holds an entry whose page no longer
 * exists, or neither an entry nor forecast entries nor a project; or it holds
 * or shows an online test without usable questions, whatever else it holds
 * (`questionlessTest`, assessments-from-planning). Answers null or the reason:
 * `questions-missing`, `nothing` or `dead-page`. A text entry is enough, and so are the
 * forecast entries it shows, a project running in it and a project's brick;
 * a homework's bricks are not. The window of seven days is the caller's.
 */
export function unprepared(lesson) {
  if (!lesson || lesson.cancelled) return null;
  if (questionlessTest(lesson) !== null) return "questions-missing";
  if ((lesson.sittings ?? []).some((sitting) => sitting.takes !== false)) return null;
  if (lesson.entries.some((entry) => entry.kind === "page" && entry.dead)) return "dead-page";
  if (lesson.entries.some((entry) => entry.kind !== "task" || entry.taskKind === "project")) return null;
  if ((lesson.running?.length ?? 0) > 0) return null;
  // A due element is a homework's brick, not content (homework-due-element-and-matching D2).
  return (lesson.forecast ?? []).some((entry) => entry.kind !== "due") ? null : "nothing";
}

/** The title of the first online test a lesson holds or shows whose units have no usable question or are not named, or null. */
export function questionlessTest(lesson) {
  const planned = [...(lesson?.entries ?? []).filter((entry) => entry.kind === "planned"), ...(lesson?.forecast ?? []).filter((entry) => entry.planned)].map((entry) => entry.planned);
  return planned.find((item) => item?.kind === "onlinetest" && item.readiness?.open.some((point) => point.key === "questions-missing" || point.key === "units-missing"))?.title ?? null;
}

/** The `course_planned` rows of the tests a course created from presentations (slide-tests D4), by the slide's path. */
function slideTestRows(db, courseId) {
  return new Map(coursePlanned(db, courseId).filter((row) => row.state === "created" && row.test_id !== null && isPresentation(row.path)).map((row) => [row.path, row]));
}

/**
 * The presentations of the curriculum of `course` as the lesson log reads
 * them (slide-tests D4 to D7). `read(path)` is the slide as `slideReader`
 * gives it, null for a page that is no presentation or that the course is
 * not shown: one the curriculum does not hold, or holds only in a block of
 * another grade the course does not take in (`courseScope`). `of(path, { held })` is what a brick carries, or null:
 * whether the slide requires a test, the size of its question set and its
 * category, `error` for a test slide without a question set in a course that
 * weighs online tests, `test` the test the course created from it, `offer`
 * the kind of test a held slide offers - `onlinetest`, `shorttest` or `test` -
 * or null, and `unweighed` for a test slide in a course that weighs none of
 * the three.
 */
function slidesOf(db, course) {
  const curriculumId = course.curriculum?.id ?? null;
  const reader = slideReader(db, curriculumId);
  const held = courseScope(db, course).paths;
  const read = (corpusPath) => (held.has(corpusPath) ? reader(corpusPath) : null);
  const tests = slideTestRows(db, course.id);
  const uses = (category) => course.categoriesInUse.includes(category);
  const online = uses("onlineTests");
  const offline = uses(entryCategory.shorttest) ? "shorttest" : uses(entryCategory.test) ? "test" : null;
  const nameOf = db.prepare("SELECT name FROM test WHERE id = ?");
  const earlier = passedOver(db, course.id).paths;
  const of = (corpusPath, { held: isHeldNow = false } = {}) => {
    const found = read(corpusPath);
    if (!found) return null;
    const row = tests.get(corpusPath) ?? null;
    // A test slide done earlier asks for no test here (course-done-earlier D3), and neither does one not done on purpose (`course-not-done`).
    const slide = earlier.has(corpusPath) && !row ? { ...found, testRequired: false } : found;
    const test = row ? { id: row.test_id, kind: row.kind, name: nameOf.get(row.test_id)?.name ?? "", href: `/exam/tests/${row.test_id}` } : null;
    const kind = online ? (slide.questions > 0 ? "onlinetest" : null) : slide.testRequired ? offline : null;
    return {
      ...slideFields(slide),
      error: slide.testRequired && slide.questions === 0 && online,
      test,
      offer: isHeldNow && !test && !course.year.closed ? kind : null,
      unweighed: slide.testRequired && !test && !online && offline === null,
    };
  };
  // For the panel beside the grid, which shows the curriculum's items: whether missing questions count here, and the tests by their slide.
  const summary = { online, tests: Object.fromEntries([...tests.keys()].map((corpusPath) => [corpusPath, of(corpusPath)?.test]).filter(([, test]) => test)) };
  return { read, of, tests, summary };
}

/** A page entry's or a forecast entry's view with what `slides` (`slidesOf`) read of its presentation, as `slide`. */
function withSlide(view, slides, { offers = true } = {}) {
  const slide = view?.kind === "page" ? slides.of(view.path, { held: offers && view.held === true }) : null;
  return slide ? { ...view, slide } : view;
}

/**
 * What the readers of the lesson log see of the graded work of `course`
 * (assessments-from-planning D5, D9), added to its bricks: which planned item
 * a task or a sitting is of, `plannedId` its `course_planned`, `removable`
 * while "Not in this class" is offered, and `readiness` while there is
 * something to configure - not for a make-up, a sitting that opened, a
 * homework past its due date, an ended project or a closed year. A waiting
 * brick says why it waits.
 */
function gradedWork(db, course, model, tasks, today, at) {
  const rows = coursePlanned(db, course.id).filter((row) => row.state === "created");
  const byColumn = new Map(rows.filter((row) => row.assessment_id !== null).map((row) => [row.assessment_id, row]));
  const byTest = new Map(rows.filter((row) => row.test_id !== null).map((row) => [row.test_id, row]));
  const open = !course.year.closed && hasPlanned(db) && plannedWork !== null;
  const columnOf = open ? db.prepare("SELECT t.assessment_id AS id, a.kind FROM test t LEFT JOIN assessment a ON a.id = t.assessment_id WHERE t.id = ?") : null;
  const work = (item, row) => ({
    ...(row ? { plannedId: row.id, removable: !plannedWork.inUse(db, row) } : {}),
    graded: item.kind,
    readiness: plannedWork.readiness(db, course, item, row ?? null),
  });
  const taskWork = new Map();
  const ofTask = (view) => {
    const row = byColumn.get(view.taskId);
    const known = { ...view, itemPath: row?.path ?? view.handoutPath ?? null };
    const task = tasks.get(view.taskId);
    // One icon per task: at its hand-out brick, at the due brick only while it has no hand-out day.
    if (!open || !task || (view.role === "due" && task.handoutDay) || task.endedAt || (task.kind === "homework" && task.dueDate < today)) return known;
    if (!taskWork.has(task.id)) taskWork.set(task.id, work({ kind: task.kind, columnId: task.id }, row));
    return { ...known, ...taskWork.get(task.id) };
  };
  const ofWaiting = (view, lesson) => {
    const planned = plannedOf(db, course, { kind: view.awaits, path: view.path, setupId: view.setupId, title: view.title });
    const waiting = open && lesson ? plannedWork.reason(db, course, lesson, blockOf(model, lesson), waitingItem(view)) : null;
    return { ...view, title: planned.title ?? view.title, planned, waiting };
  };
  return {
    entry: (view, lesson = null) => (view?.kind === "task" ? ofTask(view) : view?.kind === "planned" ? ofWaiting(view, lesson) : view),
    sitting(view) {
      if (!open || view.makeup || !view.movable || view.closesAt <= at) return view;
      const column = columnOf.get(view.testId);
      const kind = view.testKind === "offline" ? column?.kind : "onlinetest";
      return kind ? { ...view, ...work({ kind, columnId: column?.id ?? null, testId: view.testId }, byTest.get(view.testId)) } : view;
    },
  };
}

/**
 * The plan of a course (design D3): `{ course, year, hasPeriods, today,
 * columns, weeks, orphans, next, curriculum, infoPage }`. A week is `{
 * monday, number, semester, notes, events, tasks, sittings, lessons }` -
 * `tasks` the homework and projects whose brick of a role found no lesson
 * (lesson-log-tasks D3), `events` those the course sees that touch the week
 * (`calendar-events`, design D8) - with `lessons` one per column, null where that column has no
 * dated lesson that week. A lesson is `{ date, period, start, end, title,
 * teachers, cancelled, cancelledBy, entries, sittings, running }`; an entry tells
 * `held`, `reachedTo` and `continuedFrom` (held-entries D7), and a presentation
 * of the course's curriculum its `slide` (`slidesOf`, slide-tests). `from` and
 * `to` limit the weeks and lessons answered; `at` is now.
 */
export function planOf(db, course, periods, { from = null, to = null, people = null, at = now() } = {}) {
  const local = viennaLocal(at);
  const today = local.date;
  const year = course.year;
  const base = {
    // The grade the course works on, or null, and where its class departs from the school in it (`curriculum-grades`,
    // `class-curriculum`): the blocks of another grade the class teaches in this one, and the blocks of this grade it
    // teaches in another grade or semester. `classBoard` names the class's board, where blocks are moved, or is null
    // for a class without a study programme.
    grade: course.grade ?? null,
    movedIn: movedInOf(db, course),
    moved: movedOf(db, course),
    // The blocks of the curriculum the class does not use (`subject-blocks`): one of the school's standard its line leaves out (`left`), an offered one it
    // does not take (`notTaken`). The panel does not list them among the blocks of the course, and nothing of them counts as not planned yet.
    unused: unusedOf(db, course),
    // The pages and online tests of the course's blocks its line does not use (`block-page-offers`): an offer it does not take (`notTaken`), a page of
    // the standard it leaves out (`left`). The panel shows them in their blocks, set apart and named, and counts none of them as not planned yet.
    unusedItems: courseScope(db, course).unusedItems,
    // The offers of the course's blocks its line takes (`block-page-offers`): they count as any page, and the panel and MCP name them as offers.
    takenOffers: courseScope(db, course).takenOffers,
    classBoard: programmeOfClass(db, course.className) ? { classId: course.classId, href: `/exam/classes/${course.classId}/curriculum` } : null,
    course: { id: course.id, subject: course.subject, classId: course.classId, className: course.className },
    year: { id: year.id, name: year.name, startsOn: year.startsOn, summerStartsOn: year.summerStartsOn, endsOn: year.endsOn, closed: year.closed },
    hasPeriods: periods.length > 0,
    today,
    curriculum: course.curriculum ?? null,
    infoPage: course.infoPage ?? null,
    usesForecast: course.forecast !== null && course.forecast !== undefined,
    forecast: course.forecast ?? null,
    // The school's clock when this was answered, by which the page marks past lessons and the running one (planning-bricks D5).
    now: { date: local.date, time: local.time },
  };
  if (periods.length === 0) return { ...base, columns: [], weeks: [], orphans: [], next: null, deviation: null };
  const first = from && from > year.startsOn ? from : year.startsOn;
  const last = to && to < year.endsOn ? to : year.endsOn;
  // Every reading lets due dates follow their due lessons, then keeps the task bricks (homework-due-element-and-matching D4, lesson-log-tasks D2).
  followDueLessons(db, course, periods, { at });
  reconcileTasks(db, course, periods);
  const columns = columnsOf(db, course, periods, people);
  const model = loadPlan(db, course, periods, people);
  const tasks = tasksOfCourse(db, course.id);
  const graded = gradedWork(db, course, model, tasks, today, at);
  const slides = slidesOf(db, course);
  const sittings = sittingsOf(db, course.id, at).map(graded.sitting);
  const placedTasks = new Set([...model.rows.values()].filter((row) => !isMaterial(row)).map((row) => `${row.task_id}|${row.task_role}`));
  // The tasks without a brick, for the Info of the week of their date: no lesson was left for them.
  const unplaced = [...tasks.values()].flatMap((task) =>
    ["handout", "due"]
      .filter((role) => taskDate(task, role) && !placedTasks.has(`${task.id}|${role}`))
      .map((role) => ({ taskId: task.id, role, taskKind: task.kind, name: task.name, date: taskDate(task, role), dueDate: task.dueDate, handoutDay: task.handoutDay, handoutTitle: task.handoutTitle, href: taskHref(course, task) }))
      // Their icon too (assessments-from-planning D5): what `graded` adds to a task's brick.
      .map((item) => {
        const { kind, ...view } = graded.entry({ ...item, kind: "task", handoutPath: task.handoutPath ?? null });
        return view;
      })
  );
  const events = calendarEventsOf(db, { courseId: course.id }).map((event) => ({ level: event.level, kind: event.kind, label: event.label, fromDate: event.fromDate, toDate: event.toDate }));
  const layout = forecastLayout(db, course, model, sittings, today);
  const running = runningOf(model, tasks, course);
  const owners = handoutOwners(tasks);
  const plannedDueAt = new Map();
  for (const item of layout?.plannedDue ?? []) {
    if (item.key === null) continue;
    if (!plannedDueAt.has(item.key)) plannedDueAt.set(item.key, []);
    plannedDueAt.get(item.key).push(item);
  }
  const titleOf = (lesson) => lesson.titles.join(" / ");
  const placed = new Set();
  // A page or an online test of a block the class does not use says so in its lesson (`subject-blocks`): `unusedBlock`, `{ id, title, reason }`.
  const scope = courseScope(db, course);
  const withUnusedBlock = (view) => {
    if (!view || scope.unused.size === 0 || (view.kind !== "page" && view.kind !== "planned")) return view;
    const block = scope.otherBlock({ path: view.path ?? null, setupId: view.setupId ?? null });
    return block?.used === false ? { ...view, unusedBlock: { id: block.id, title: block.title, reason: block.reason } } : view;
  };
  const lessonView = (lesson) => {
    const here = sittings.filter((sitting) => overlaps(sitting, lesson)).map((sitting) => ({ ...sitting, takes: takes(sitting, lesson) }));
    for (const sitting of here) placed.add(sitting.id);
    const ghost = layout?.shown.get(lesson.key);
    return {
      date: lesson.date,
      period: lesson.period,
      start: lesson.start,
      end: lesson.end,
      title: titleOf(lesson),
      teachers: lesson.teachers,
      cancelled: lesson.cancelled,
      cancelledBy: lesson.cancelledBy,
      entries: lesson.rows.map((row) => withUnusedBlock(withSlide(graded.entry(withCoveringTask(entryView(row, tasks, course), owners), lesson), slides))).filter(Boolean),
      sittings: here,
      // The projects running in this lesson (project-runs-in-lesson-log D1): never among `entries`.
      running: running.get(lesson.key) ?? [],
      // The forecast this open lesson shows (lesson-forecast D3): never among `entries`.
      ...(ghost ? { forecast: ghost.lesson.entries.map((entry) => withSlide(ghostView(db, course, entry), slides)), forecastLesson: { semester: ghost.semester, number: ghost.lesson.number } } : {}),
      // The planned due bricks this lesson shows (homework-from-lesson-plan D3): never among `entries`.
      ...(plannedDueAt.has(lesson.key) ? { plannedDue: plannedDueAt.get(lesson.key).map(plannedDueView) } : {}),
    };
  };
  // Every lesson is looked at for the sittings, also those outside the range asked for.
  const views = new Map(model.lessons.map((lesson) => [lesson.key, lessonView(lesson)]));
  const weeks = [];
  for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, 7)) {
    const sunday = addDays(monday, 6);
    const inWeek = (date) => date >= monday && date <= sunday;
    weeks.push({
      monday,
      number: isoWeek(monday),
      semester: sunday >= year.summerStartsOn ? 2 : 1,
      notes: (model.notes.get(monday) ?? []).map((row) => ({ id: row.id, text: row.text })),
      events: events.filter((event) => event.fromDate <= sunday && event.toDate >= monday),
      tasks: unplaced.filter((item) => inWeek(item.date)),
      // The planned due bricks without a lesson, in the Info of their due date's week (homework-from-lesson-plan D3).
      plannedDue: (layout?.plannedDue ?? []).filter((item) => item.key === null && item.monday === monday).map(plannedDueView),
      sittings: sittings.filter((sitting) => !placed.has(sitting.id) && inWeek(sitting.date)),
      lessons: columns.map((column) => {
        const date = addDays(monday, column.weekday - 1);
        if (date < first || date > last) return null;
        return views.get(keyOf(date, column.period)) ?? null;
      }),
    });
  }
  const nextLesson = model.lessons.find((lesson) => !lesson.cancelled && (lesson.date > today || (lesson.date === today && lesson.end > local.time)));
  return {
    ...base,
    columns,
    weeks,
    orphans: model.orphans.map((row) => ({ row, view: withSlide(graded.entry(entryView(row, tasks, course)), slides, { offers: false }) })).filter(({ view }) => view).map(({ row, view }) => ({ date: row.date, period: row.period, ...view })),
    next: nextLesson ? { date: nextLesson.date, period: nextLesson.period } : null,
    deviation: layout ? deviationOf(layout, model, year, today) : null,
    slides: slides.summary,
    doneEarlier: doneEarlierView(db, course),
    // What the course does not do on purpose (`course-not-done`): planned as what is done earlier, and never told as held or covered.
    notDone: notDoneView(db, course),
  };
}

/**
 * The lessons of a course that take place in its school year, per semester and
 * in order, for a lesson plan's page to date its lessons by (`lesson-forecast`,
 * planning-bricks D6): `{ course, curriculumId, year, now, columns: [{ weekday,
 * period }], semesters: [{ semester, lessons: [{ date, week, weekday, period,
 * start, end }], off }] }`, `columns` the course's weekly lessons as the lesson
 * log's grid has them and `week` the ISO week number (planning-page-insights D5).
 * Cancelled lessons are left out, so the n-th lesson of a semester is the n-th
 * that takes place; what cancels them is `off`, by its place (`addOff`). `at` is now.
 */
export function lessonDatesOf(db, course, periods, { people = null, at = now() } = {}) {
  const local = viennaLocal(at);
  const year = course.year;
  const semesters = [1, 2].map((semester) => ({ semester, lessons: [], off: [] }));
  for (const lesson of collapsedLessons(db, course, periods, year.startsOn, year.endsOn, people)) {
    const held = semesters[semesterOfDate(lesson.date, year) - 1];
    if (lesson.cancelled) {
      addOff(held.off, held.lessons.length, lesson);
      continue;
    }
    held.lessons.push({ date: lesson.date, week: isoWeek(lesson.date), weekday: lesson.weekday, period: lesson.period, start: lesson.start, end: lesson.end });
  }
  return {
    course: { id: course.id, subject: course.subject, className: course.className },
    curriculumId: course.curriculum?.id ?? null,
    year: { id: year.id, name: year.name, endsOn: year.endsOn, closed: year.closed },
    now: { date: local.date, time: local.time },
    columns: columnsOf(db, course, periods, people).map(({ weekday, period }) => ({ weekday, period })),
    semesters: semesters.map((each) => ({ ...each, off: withoutContained(each.off) })),
  };
}

/**
 * Notes the time off that cancels `lesson` in `off`, after `after` lessons that
 * take place: `{ after, level, kind, code, label, from, to, periods }`. The
 * lessons one name cancels between the same two lessons are one: a break cut in
 * two by a public holiday spans both parts. `periods` lists the periods when
 * the time off covers only some of the day, whose dates are then the lessons';
 * null for whole days.
 */
function addOff(off, after, lesson) {
  const by = lesson.cancelledBy;
  const partial = by.fromPeriod !== null || by.toPeriod !== null;
  const from = partial ? lesson.date : by.fromDate;
  const to = partial ? lesson.date : by.toDate;
  const same = off.find((each) => each.after === after && each.kind === by.kind && each.code === by.code && each.label === by.label && (each.periods !== null) === partial && (!partial || each.from === lesson.date));
  if (!same) {
    off.push({ after, level: by.level, kind: by.kind, code: by.code, label: by.label, from, to, periods: partial ? [lesson.period] : null });
    return;
  }
  if (from < same.from) same.from = from;
  if (to > same.to) same.to = to;
  if (partial) same.periods.push(lesson.period);
}

/** `off` without what lies inside a longer time off at the same place: Christmas Day within the Christmas break. */
function withoutContained(off) {
  const days = (each) => Date.parse(each.to) - Date.parse(each.from);
  return off.filter((each) => !off.some((other) => other.after === each.after && other.periods === null && other.from <= each.from && other.to >= each.to && days(other) > days(each)));
}

/**
 * The plan as a student may see it (design D3): a new object of named fields
 * only, never the teacher's with fields taken out. `viewer` is `{ readable,
 * handoutLinks, makeups }`: the paths the student may read now (the corpus's
 * own permission check), the link of each task's handout by the task's id -
 * a homework's while it is served, a project's group handout while it runs
 * (lesson-log-tasks D4) -, and the ids of the make-ups they are entered in.
 * A due brick is never a link. With `sources` a page also carries `source`, its
 * `{ path, itemId }`: for what the module derives from this plan, never for an
 * answer (`reader-topic-tabs`, design D2).
 */
export function studentPlan(plan, viewer) {
  const readable = viewer.readable ?? new Set();
  const makeups = viewer.makeups ?? new Set();
  const links = viewer.handoutLinks ?? new Map();
  const sourceOf = (item) => (viewer.sources && item.kind === "page" ? { source: { path: item.path, itemId: item.itemId ?? null } } : {});
  const sittingView = (sitting) => ({ name: sitting.name, opensAt: sitting.opensAt, closesAt: sitting.closesAt });
  const visibleSittings = (list) => list.filter((sitting) => !sitting.makeup || makeups.has(sitting.id)).map(sittingView);
  // The handout's title only while the student is served the handout (handout-named-bricks D4).
  const titleFor = (item) => (links.get(item.taskId) ? item.handoutTitle ?? null : null);
  const taskView = (item) => ({
    kind: "task",
    role: item.role,
    // The key that couples a task's two bricks (handout-named-bricks D6); the id is in the handout's link already.
    taskId: item.taskId,
    taskKind: item.taskKind,
    name: item.name,
    dueDate: item.dueDate,
    handoutDay: item.handoutDay ?? null,
    handoutTitle: titleFor(item),
    href: item.role === "handout" ? links.get(item.taskId) ?? null : null,
    note: null,
    text: null,
    continued: false,
    reachedTo: null,
    continuedFrom: null,
  });
  // Never whether an entry is held (held-entries D7): its "up to" and "from" only.
  // Planned graded work that waits is planned for a student, without why or how to go on (assessments-from-planning).
  const plannedView = ({ kind, title }) => ({ kind, title });
  const entry = (item) => item.kind === "task" ? taskView(item) : item.kind === "planned" ? { kind: "planned", planned: plannedView({ kind: item.awaits, title: item.title }), note: null, text: null, continued: false, reachedTo: null, continuedFrom: null } : ({
    kind: item.kind,
    name: item.kind === "page" ? item.name : null,
    materialKind: item.kind === "page" ? item.materialKind : null,
    note: item.note,
    text: item.text,
    dead: item.kind === "page" ? item.dead : false,
    href: item.kind === "page" && !item.dead && readable.has(item.path) ? item.href : null,
    continued: item.continued,
    reachedTo: item.reachedTo ?? null,
    continuedFrom: item.continuedFrom ?? null,
    ...sourceOf(item),
  });
  // A due element is drawn as the planned due brick (homework-due-element-and-matching D2): its title and date only.
  const ghost = (item) => item.kind === "due" ? { kind: "due", title: item.title, dueDate: item.dueDate } : ({
    kind: item.kind,
    name: item.kind === "page" ? item.name : null,
    materialKind: item.kind === "page" ? item.materialKind : null,
    note: item.note,
    text: item.text,
    dead: item.kind === "page" ? item.dead : false,
    // Planned graded work is never a link (homework-from-lesson-plan D3).
    href: item.kind === "page" && !item.dead && !item.planned && !item.plannedHomework && readable.has(item.path) ? item.href : null,
    ...(item.planned ? { planned: plannedView(item.planned) } : {}),
    ...(item.plannedHomework ? { plannedHomework: { title: item.plannedHomework.title, dueDate: item.plannedHomework.dueDate } } : {}),
    ...sourceOf(item),
  });
  const plannedDue = (item) => ({ title: item.title, dueDate: item.dueDate });
  const cancelledBy = (by) => (by ? { level: by.level, kind: by.kind, code: by.code, label: by.label } : null);
  return {
    readOnly: true,
    course: { id: plan.course.id, subject: plan.course.subject, className: plan.course.className },
    year: { name: plan.year.name, startsOn: plan.year.startsOn, summerStartsOn: plan.year.summerStartsOn, endsOn: plan.year.endsOn, closed: plan.year.closed },
    hasPeriods: plan.hasPeriods,
    today: plan.today,
    now: plan.now,
    columns: plan.columns.map((column) => ({ key: column.key, weekday: column.weekday, period: column.period, start: column.start, end: column.end, title: column.title, teachers: column.teachers.map((teacher) => ({ name: teacher.name })) })),
    weeks: plan.weeks.map((week) => ({
      monday: week.monday,
      number: week.number,
      semester: week.semester,
      notes: week.notes.map((note) => ({ text: note.text })),
      // The events the course sees (`calendar-events`): what students see of the calendar, nothing else.
      events: (week.events ?? []).map((event) => ({ kind: event.kind, label: event.label, fromDate: event.fromDate, toDate: event.toDate })),
      tasks: week.tasks.map((item) => ({
        role: item.role,
        taskId: item.taskId,
        taskKind: item.taskKind,
        name: item.name,
        date: item.date,
        dueDate: item.dueDate,
        handoutDay: item.handoutDay ?? null,
        handoutTitle: titleFor(item),
        href: item.role === "handout" ? links.get(item.taskId) ?? null : null,
      })),
      sittings: visibleSittings(week.sittings),
      plannedDue: (week.plannedDue ?? []).map(plannedDue),
      lessons: week.lessons.map((lesson) =>
        lesson === null
          ? null
          : {
              date: lesson.date,
              period: lesson.period,
              start: lesson.start,
              end: lesson.end,
              title: lesson.title,
              teachers: lesson.teachers.map((teacher) => ({ name: teacher.name })),
              cancelled: lesson.cancelled,
              cancelledBy: cancelledBy(lesson.cancelledBy),
              entries: lesson.entries.map(entry),
              sittings: visibleSittings(lesson.sittings),
              // A due element a homework follows is shown by that homework's own due brick.
              forecast: (lesson.forecast ?? []).filter((item) => !(item.kind === "due" && item.taskId)).map(ghost),
              plannedDue: (lesson.plannedDue ?? []).map(plannedDue),
              // A running project links to the student's group handout while it runs (project-runs-in-lesson-log D4).
              running: (lesson.running ?? []).map((item) => ({ name: item.name, dueDate: item.dueDate, href: links.get(item.taskId) ?? null })),
            }
      ),
    })),
    next: plan.next,
  };
}

/**
 * The tasks whose hand-out link a plan needs - task bricks, placed or in Info,
 * and running projects: `{ taskId, taskKind }`, once per task. A due brick
 * never links, but shows its handout's title only while the student is
 * served the handout (handout-named-bricks D4).
 */
export function handoutTasksOfPlan(plan) {
  const found = new Map();
  for (const week of plan.weeks) {
    for (const item of week.tasks) found.set(item.taskId, { taskId: item.taskId, taskKind: item.taskKind });
    for (const lesson of week.lessons) {
      for (const item of lesson?.entries ?? []) if (item.kind === "task") found.set(item.taskId, { taskId: item.taskId, taskKind: item.taskKind });
      for (const item of lesson?.running ?? []) found.set(item.taskId, { taskId: item.taskId, taskKind: "project" });
    }
  }
  return [...found.values()];
}

/** Every page path a plan names, for the viewer's permission check. */
export function pagesOfPlan(plan) {
  const paths = new Set();
  for (const week of plan.weeks) {
    for (const lesson of week.lessons) {
      for (const item of [...(lesson?.entries ?? []), ...(lesson?.forecast ?? [])]) if (item.kind === "page" && !item.dead) paths.add(item.path);
    }
  }
  return paths;
}

/**
 * The first dated lesson of `username` in `course` from `at` on that takes
 * place, with its entries (design D8), or null: none without periods, for a
 * teacher without a lesson in the course, and past the year's last lesson.
 * With the forecast it carries the forecast entries it shows, and `warning`,
 * the reason it is unprepared, when it starts within the next seven days in
 * an open year (lesson-forecast D6).
 */
export function nextLessonOf(db, course, username, at, periods, people = null) {
  if (periods.length === 0 || !hasPlans(db)) return null;
  const local = viennaLocal(at);
  const from = local.date > course.year.startsOn ? local.date : course.year.startsOn;
  if (from > course.year.endsOn) return null;
  if (!courseLessons(db, course.id, periods).some((lesson) => lesson.username === username)) return null;
  const resolved = resolveTarget(db, { courseId: course.id });
  const lesson = datedLessons(db, resolved, from, course.year.endsOn, periods, people).find(
    (candidate) => candidate.username === username && !candidate.cancelled && (candidate.date > local.date || candidate.end > local.time)
  );
  if (!lesson) return null;
  const view = planOf(db, course, periods, { from: lesson.date, to: lesson.date, people, at })
    .weeks.flatMap((week) => week.lessons)
    .find((candidate) => candidate && candidate.date === lesson.date && candidate.period === lesson.period);
  const soon = lesson.date <= addDays(local.date, 7);
  return {
    date: lesson.date,
    period: lesson.period,
    start: lesson.start,
    end: lesson.end,
    title: lesson.title,
    monday: mondayOf(lesson.date),
    entries: view?.entries ?? [],
    forecast: view?.forecast ?? [],
    sittings: view?.sittings ?? [],
    running: view?.running ?? [],
    warning: soon && !course.year.closed && view ? unprepared(view) : null,
    // The online test a warning about missing questions names (assessments-from-planning).
    warningTest: soon && !course.year.closed && view ? questionlessTest(view) : null,
  };
}

/** How many days back, today included, lessons are still to check off (quick-lesson-log D2). */
export const checkOffDays = 14;

/**
 * Whether the lesson view `lesson` is still to check off for the teacher
 * `key` at the Vienna clock `local` (quick-lesson-log D1): it takes place, it
 * has started, `key` teaches it, and it holds a page or text entry not held.
 */
export function stillToCheck(lesson, key, local) {
  if (!lesson || lesson.cancelled) return false;
  if (lesson.date > local.date || (lesson.date === local.date && lesson.start > local.time)) return false;
  if (!lesson.teachers.some((teacher) => teacher.username === key)) return false;
  return lesson.entries.some((entry) => entry.kind !== "task" && entry.kind !== "planned" && !entry.held);
}

/** The window of `checkOffDays` ending today at `local`: `{ from, to }`. */
export function checkOffWindow(local) {
  return { from: addDays(local.date, 1 - checkOffDays), to: local.date };
}

/**
 * The lesson views of `course` from `from` to `to` still to check off for
 * `key` (`stillToCheck`), in the plan's order (oldest first). Empty when the
 * range lies before the year or is empty.
 */
export function lessonsStillToCheck(db, course, periods, key, { from, to, people = null, at = now() } = {}) {
  if (periods.length === 0 || !hasPlans(db) || to < from || to < course.year.startsOn || from > course.year.endsOn) return [];
  const local = viennaLocal(at);
  const plan = planOf(db, course, periods, { from, to, people, at });
  const found = [];
  for (const week of plan.weeks) for (const lesson of week.lessons) if (lesson && stillToCheck(lesson, key, local)) found.push(lesson);
  return found.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/**
 * Where the teacher's lesson log opens (quick-lesson-log D5): the oldest
 * lesson of the last `checkOffDays` days still to check off for `username`,
 * as `{ date, period, monday }`, or null - also without periods and in a
 * closed year.
 */
export function openAtOf(db, course, periods, username, { people = null, at = now() } = {}) {
  if (!username || course.year.closed) return null;
  const window = checkOffWindow(viennaLocal(at));
  const [oldest] = lessonsStillToCheck(db, course, periods, username.toLowerCase(), { ...window, people, at });
  return oldest ? { date: oldest.date, period: oldest.period, monday: mondayOf(oldest.date) } : null;
}

// ------------------------------------------------------------------ writes

/** Refuses a write without periods or in a closed year. */
function checkWritable(course, periods) {
  if (periods.length === 0) throw new InvalidInputError("exam.errors.plan.noPeriods");
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
}

/** The dated lesson of `course` on `date`, period `period`, or a refusal naming them. */
function lessonOf(model, date, period) {
  const lesson = typeof date === "string" && Number.isInteger(period) ? model.byKey.get(keyOf(date, period)) : undefined;
  if (!lesson) throw new InvalidInputError("exam.errors.plan.noLesson", { date: String(date ?? ""), period: String(period ?? "") });
  return lesson;
}

/** Runs `fn` in one transaction, a closed year's refusal as the module answers it. */
function writing(db, fn) {
  try {
    return inTransaction(db, fn);
  } catch (error) {
    throw asRefusal(error);
  }
}

/** Writes the ids of `ids` as the entries of one lesson (or week), in that order. */
function placeEntries(db, ids, date, period) {
  const update = db.prepare("UPDATE plan_entry SET date = ?, period = ?, position = ? WHERE id = ?");
  ids.forEach((id, position) => update.run(date, period, position, id));
}

/** An entry as stored from what a call sends: `{ path, text, itemId }`, from a curriculum item when `itemId` is given. */
function checkedEntry(db, input) {
  if (input?.itemId !== undefined && input.itemId !== null) {
    const item = Number.isInteger(input.itemId) ? db.prepare("SELECT * FROM curriculum_item WHERE id = ?").get(input.itemId) : null;
    if (!item) throw new NotFoundError("exam.errors.curriculum.noItem");
    if (item.kind === "divider") throw new InvalidInputError("exam.errors.plan.entry");
    return { path: item.path, text: item.text, itemId: item.id };
  }
  if (input?.path !== undefined && input.path !== null) {
    return { path: checkedPage(input.path, "exam.errors.plan.path"), text: checkedNote(input.note, "exam.errors.plan.note"), itemId: null };
  }
  if (input?.text !== undefined) return { path: null, text: checkedText(input.text, "exam.errors.plan.text"), itemId: null };
  throw new InvalidInputError("exam.errors.plan.entry");
}

/**
 * Adds an entry to the dated lesson `date`, `period` at `position` (the end
 * without one): a page with a note, a text, or a curriculum item's page or
 * text. Answers the entry.
 */
export function addEntry(db, course, periods, { date, period, position, ...input } = {}) {
  checkWritable(course, periods);
  const model = loadPlan(db, course, periods);
  const lesson = lessonOf(model, date, period);
  const entry = checkedEntry(db, input);
  return writing(db, () => {
    const ids = lesson.rows.map((row) => row.id);
    const at = position === undefined || position === null ? ids.length : Math.max(0, Math.min(ids.length, Number(position) || 0));
    const id = Number(
      db
        .prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, item_id, continued) VALUES (?, ?, ?, ?, ?, ?, ?, 0)")
        .run(course.id, lesson.date, lesson.period, ids.length, entry.path, entry.text, entry.itemId).lastInsertRowid
    );
    ids.splice(at, 0, id);
    placeEntries(db, ids, lesson.date, lesson.period);
    return entryView(db.prepare("SELECT * FROM plan_entry WHERE id = ?").get(id));
  });
}

/** Adds a note to the week whose Monday is `monday`. Answers it. */
export function addWeekNote(db, course, periods, { monday, text } = {}) {
  checkWritable(course, periods);
  validDate(monday, "exam.errors.plan.week");
  if (weekdayOf(monday) !== 1 || addDays(monday, 6) < course.year.startsOn || monday > course.year.endsOn) throw new InvalidInputError("exam.errors.plan.week");
  const value = checkedText(text, "exam.errors.plan.text");
  return writing(db, () => {
    const position = db.prepare("SELECT COUNT(*) AS n FROM plan_entry WHERE course_id = ? AND date = ? AND period IS NULL").get(course.id, monday).n;
    const id = Number(db.prepare("INSERT INTO plan_entry (course_id, date, period, position, text) VALUES (?, ?, NULL, ?, ?)").run(course.id, monday, position, value).lastInsertRowid);
    return { id, text: value };
  });
}

/** The stored entry `id` of `course`, or not found. */
function entryRow(db, course, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM plan_entry WHERE id = ? AND course_id = ?").get(id, course.id) : null;
  if (!row) throw new NotFoundError("exam.errors.plan.noEntry");
  return row;
}

/** Refuses what a task brick does not take (lesson-log-tasks): removal, a note, "Reached up to ...". */
function refuseTask(row) {
  if (!isMaterial(row)) throw new InvalidInputError("exam.errors.plan.taskEntry");
}

/** Refuses what planned graded work that waits does not take (assessments-from-planning D3): a note, "Reached up to ...", held. */
function refuseWaiting(row) {
  if (isWaiting(row)) throw new InvalidInputError("exam.errors.plan.waitingEntry");
}

/**
 * An entry's "up to" or "from" (held-entries D4, D6) as stored: trimmed, 1 to
 * 100 characters, null for none (`null`, empty or only spaces).
 */
export function checkedReach(value, key = "exam.errors.plan.reachText") {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new InvalidInputError(key);
  const text = value.replace(/\p{Cc}+/gu, " ").trim();
  if ([...text].length > 100) throw new InvalidInputError(key);
  return text || null;
}

/**
 * Changes an entry's note (a page) or text (a text or a week's note), and of
 * a page or text entry its "up to" (`reachedTo`) and "from" (`continuedFrom`),
 * each only when sent (held-entries D6). Answers it.
 */
export function updateEntry(db, course, periods, id, { note, text, reachedTo, continuedFrom } = {}) {
  checkWritable(course, periods);
  const row = entryRow(db, course, id);
  refuseTask(row);
  refuseWaiting(row);
  const changes = [];
  if (note !== undefined || text !== undefined || (reachedTo === undefined && continuedFrom === undefined)) {
    changes.push(["text", row.path !== null ? checkedNote(note ?? text, "exam.errors.plan.note") : checkedText(text ?? note, "exam.errors.plan.text")]);
  }
  if (reachedTo !== undefined || continuedFrom !== undefined) {
    if (row.period === null) throw new InvalidInputError("exam.errors.plan.entry");
    if (reachedTo !== undefined) changes.push(["reached_to", checkedReach(reachedTo)]);
    if (continuedFrom !== undefined) changes.push(["continued_from", checkedReach(continuedFrom)]);
  }
  writing(db, () => {
    for (const [column, value] of changes) db.prepare(`UPDATE plan_entry SET ${column} = ? WHERE id = ?`).run(value, id);
  });
  const updated = db.prepare("SELECT * FROM plan_entry WHERE id = ?").get(id);
  return row.period === null ? { id, text: updated.text } : entryView(updated);
}

/** Removes an entry or a week's note; the others of its lesson close up. */
export function removeEntry(db, course, periods, id) {
  checkWritable(course, periods);
  const row = entryRow(db, course, id);
  refuseTask(row);
  writing(db, () => {
    db.prepare("DELETE FROM plan_entry WHERE id = ?").run(id);
    const rest = db
      .prepare(`SELECT id FROM plan_entry WHERE course_id = ? AND date = ? AND period IS ? ORDER BY position, id`)
      .all(course.id, row.date, row.period)
      .map((other) => other.id);
    placeEntries(db, rest, row.date, row.period);
    sweepOf(db, [row]);
  });
  return { removed: id };
}

/** The task bricks of course `courseId` as stored now, by id. */
function taskRowsOf(db, courseId) {
  return new Map(
    db
      .prepare("SELECT id, date, period, task_id, task_role, task_anchor FROM plan_entry WHERE course_id = ? AND task_id IS NOT NULL")
      .all(courseId)
      .map((row) => [row.id, { ...row }])
  );
}

/**
 * The dates of the course's homework and projects as a move's answer names
 * them (brick-sets-date D6), by id: `{ id, kind, name, visibleFrom, dueDate }`,
 * `visibleFrom` a homework's hand-out day, a project's planned start, null
 * without one.
 */
function namedDatesOf(db, courseId) {
  return new Map(
    db
      .prepare(
        `SELECT a.id, a.kind, a.name, a.held_on,
           CASE WHEN a.kind = 'project' THEN r.planned_start WHEN h.path IS NOT NULL THEN h.visible_from END AS visible_from
         FROM assessment a
         LEFT JOIN homework_handout h ON h.assessment_id = a.id AND a.kind = 'homework'
         LEFT JOIN project_run r ON r.assessment_id = a.id AND a.kind = 'project'
         WHERE a.course_id = ? AND a.kind IN ('homework', 'project') ORDER BY a.held_on, a.id`
      )
      .all(courseId)
      .map((row) => [row.id, { id: row.id, kind: row.kind, name: row.name, visibleFrom: row.visible_from ?? null, dueDate: row.held_on }])
  );
}

/** What `followMovedBricks` compares with: the task bricks and the tasks' dates before a move. */
const beforeMove = (db, courseId) => ({ rows: taskRowsOf(db, courseId), dates: namedDatesOf(db, courseId) });

const earliest = (a, b) => (a < b ? a : b);

/**
 * The lesson a homework or project due on `heldOn` is handed out in when its
 * due date moved onto or before its hand-out day (planning-anchors-checked
 * D2): of `lessons`, those that take place `today` or later, the last one at
 * least `dueAfterDays` before `heldOn`, else the first after that and before
 * `heldOn`; null when there is none.
 */
function handoutLessonBefore(lessons, heldOn, today) {
  const open = lessons.filter((lesson) => isSlot(lesson) && lesson.date >= today && lesson.date < heldOn);
  const wanted = addDays(heldOn, -dueAfterDays);
  return open.findLast((lesson) => lesson.date <= wanted) ?? open[0] ?? null;
}

/**
 * What moving task bricks does to their tasks' dates (lesson-log-tasks,
 * brick-sets-date D1-D4), inside the move's transaction: `before` is
 * `beforeMove` before it. A brick moved onto a lesson of another date, `at`'s
 * day or later, sets its task's date to that lesson's: a hand-out brick the
 * hand-out day while the task is not handed out yet, a due brick the due date
 * unless its project has ended. A brick moved within its date sets none, but
 * its task's hand-out day is still checked against the hand-out brick's lesson
 * (planning-anchors-checked D1). Each task is settled once, both bricks
 * together (`settleTask`). With `pinDue` - a drag, or a lesson written over
 * MCP - a homework's due brick moved to another lesson, whatever its date,
 * stops its due date from following. Due dates that follow a due lesson follow
 * the moved plan first (`followDueLessons`). Answers the tasks whose dates
 * changed, as `namedDatesOf` names them.
 */
function followMovedBricks(db, course, periods, before, { at, pinDue = false }) {
  const today = viennaToday(at);
  const moves = new Map();
  for (const row of taskRowsOf(db, course.id).values()) {
    const old = before.rows.get(row.id);
    if (!old || (old.date === row.date && old.period === row.period)) continue;
    if (pinDue && row.task_role === "due" && hasDueFollows(db)) db.prepare("UPDATE assessment SET due_follows = 0 WHERE id = ? AND kind = 'homework'").run(row.task_id);
    if (row.date < today) continue;
    if (!moves.has(row.task_id)) moves.set(row.task_id, {});
    const bricks = moves.get(row.task_id);
    if (row.task_role === "handout") Object.assign(bricks, { handout: row, sameDay: row.date === old.date });
    else if (row.date !== old.date) bricks.due = row;
  }
  followDueLessons(db, course, periods, { at });
  let dated = null;
  const lessons = () => (dated ??= collapsedLessons(db, course, periods, course.year.startsOn, course.year.endsOn, null));
  for (const [id, bricks] of moves) settleTask(db, course, id, bricks, { at, today, lessons });
  reconcileTasks(db, course, periods);
  return [...namedDatesOf(db, course.id).values()].filter((task) => {
    const old = before.dates.get(task.id);
    return old !== undefined && (old.visibleFrom !== task.visibleFrom || old.dueDate !== task.dueDate);
  });
}

/**
 * Settles the dates of task `id` after a move of its bricks (brick-sets-date
 * D1-D4, planning-anchors-checked D1-D3): `handout` the moved hand-out brick,
 * `sameDay` when it stayed within its date, `due` the due brick moved onto
 * another date; neither when the due brick moved within its date. The hand-out
 * day of a task not handed out yet is the date of the lesson its hand-out
 * brick stands in, unless that lies before `today`. It stays before the due
 * date: a moved hand-out brick on or behind the due date takes that along by
 * `dueAfterDays`, within the school year and also when both bricks were moved;
 * otherwise the hand-out goes to a lesson before the due date
 * (`handoutLessonBefore`, of `lessons()`). Where neither is possible the move
 * is refused. A due brick on the very day its task was handed out moves alone.
 */
function settleTask(db, course, id, { handout = null, sameDay = false, due = null }, { at, today, lessons }) {
  const stored = taskDates(db, id);
  if (stored.ended) return;
  const homework = stored.kind === "homework";
  const handedOut = homework ? stored.from !== null && stored.from <= today : Boolean(db.prepare("SELECT first_started_at FROM project_run WHERE assessment_id = ?").get(id)?.first_started_at);
  const planned = stored.from !== null && !handedOut;
  const handing = handout !== null && planned;
  // The hand-out brick, moved or not, whose lesson's date is the hand-out day.
  let brick = null;
  if (handing) brick = handout;
  else if (planned) {
    const stands = db.prepare("SELECT id, date, period FROM plan_entry WHERE course_id = ? AND task_id = ? AND task_role = 'handout'").get(course.id, id);
    if (stands && stands.date >= today && (stands.date === stored.from || lessons().some((lesson) => lesson.date === stands.date && lesson.period === stands.period))) brick = stands;
  }
  if (due === null && brick === null) return;
  const row = db.prepare(`SELECT name, ${hasDueFollows(db) ? "due_follows" : "0 AS due_follows"}, ${hasDueEntry(db) ? "due_entry_id" : "NULL AS due_entry_id"} FROM assessment WHERE id = ?`).get(id);
  const { endsOn } = course.year;
  const follows = homework && row.due_follows === 1;
  const followsLesson = follows && row.due_entry_id !== null;
  let from = brick?.date ?? stored.from;
  let heldOn = stored.heldOn;
  let pin = false;
  // A day only repaired never outweighs a moved due brick (planning-anchors-checked D1).
  if (follows && !followsLesson && from !== stored.from && ((handing && !sameDay) || due === null)) {
    // It keeps following: 7 days after the new hand-out day, as `followDue` would write it.
    if (addDays(from, dueAfterDays) <= endsOn) heldOn = addDays(from, dueAfterDays);
  } else if (due !== null && !followsLesson) {
    heldOn = due.date;
    // A push that moves the due brick alone sets the date by hand, or the next `followDue` would undo it.
    pin = follows;
  }
  let alone = false;
  let leavesLesson = false;
  let rehanded = false;
  if (from !== null && from >= heldOn) {
    if (handing) {
      heldOn = earliest(addDays(from, dueAfterDays), endsOn);
      // It follows its hand-out day from now on, or the next read would put the due lesson's date back.
      leavesLesson = followsLesson;
    } else if (handedOut) {
      alone = true;
    } else {
      const lesson = handoutLessonBefore(lessons(), heldOn, today);
      if (!lesson) throw new InvalidInputError("exam.errors.plan.noHandoutLesson", { name: row.name, date: heldOn });
      from = lesson.date;
      rehanded = true;
    }
    if (!alone && from >= heldOn) throw new InvalidInputError("exam.errors.plan.datesCross", { name: row.name });
  }
  if (alone && !followsLesson) return;
  if (due === null && from === stored.from && heldOn === stored.heldOn) return;
  if (pin) db.prepare("UPDATE assessment SET due_follows = 0 WHERE id = ?").run(id);
  if (leavesLesson) db.prepare("UPDATE assessment SET due_entry_id = NULL WHERE id = ?").run(id);
  // The anchors before the dates (D3), so that a brick stays where it was put; a brick whose date is another than its lesson's is placed anew.
  if (rehanded) removeBrick(db, course, id, "handout");
  else if (brick !== null) db.prepare("UPDATE plan_entry SET task_anchor = ? WHERE id = ?").run(brick.date, brick.id);
  if (due !== null && heldOn === due.date) db.prepare("UPDATE plan_entry SET task_anchor = ? WHERE id = ?").run(due.date, due.id);
  else if (due !== null) removeBrick(db, course, id, "due");
  if (heldOn !== stored.heldOn) db.prepare("UPDATE assessment SET held_on = ? WHERE id = ?").run(heldOn, id);
  if (from !== stored.from) {
    if (homework) setHomeworkVisibleFrom(db, id, from, at);
    else setProjectPlannedStart(db, id, from);
  }
  windowOnRedate(db, id, stored.heldOn, today);
}

/** Takes the brick of `role` of task `id` out of its lesson, the others closing up; `reconcileTasks` places it anew by its date. */
function removeBrick(db, course, id, role) {
  const row = db.prepare("SELECT id, date, period FROM plan_entry WHERE course_id = ? AND task_id = ? AND task_role = ?").get(course.id, id, role);
  if (!row) return;
  db.prepare("DELETE FROM plan_entry WHERE id = ?").run(row.id);
  placeEntries(db, rowIdsOf(db, course.id, row.date, row.period), row.date, row.period);
}

/** The slots of `model` in one column (`weekday`, `period`) or of all columns, in their order. */
function sequenceOf(model, column = null) {
  return model.lessons.filter((lesson) => isSlot(lesson) && (column === null || (lesson.weekday === column.weekday && lesson.period === column.period)));
}

/**
 * Applies new contents to a sequence (held-entries D2, D3): a lesson whose
 * content changed holds its held entries first, in their order, then what
 * arrived. Answers the lessons whose content changed.
 */
function applyContents(db, sequence, before, after) {
  const changed = changedIndices(before, after);
  for (const index of changed) {
    const lesson = sequence[index];
    placeEntries(db, [...lesson.rows.filter(isHeld).map((row) => row.id), ...after[index]], lesson.date, lesson.period);
  }
  return changed.map((index) => ({ date: sequence[index].date, period: sequence[index].period }));
}

/** The content of each lesson of a sequence for `plan-moves.js`: its entries that are not held, task bricks included. */
const contentsOf = (sequence) => sequence.map((lesson) => lesson.rows.filter((row) => !isHeld(row)).map((row) => row.id));

/**
 * Moves by an intent (design D4): `entry` (`from: { id }`, `to: { date,
 * period, position }`), `lesson` (`from`, `to`: `{ date, period }`) or
 * `week` (`from`, `to`: `{ monday }`). One transaction; answers the lessons
 * whose content changed. An entry moved into a lesson after today (`at`) is
 * no longer held (held-entries D5).
 */
export function movePlan(db, course, periods, { kind, from, to } = {}, { at: clock = now(), moved = [] } = {}) {
  checkWritable(course, periods);
  const model = loadPlan(db, course, periods);
  const bricks = beforeMove(db, course.id);
  // The homework and projects whose dates the move changed go into `moved` (brick-sets-date D6).
  const follow = (pinDue) => moved.push(...followMovedBricks(db, course, periods, bricks, { at: clock, pinDue }));
  if (kind === "entry") {
    const row = entryRow(db, course, from?.id);
    if (row.period === null) throw new InvalidInputError("exam.errors.plan.entry");
    const target = lessonOf(model, to?.date, to?.period);
    if (target.cancelled) throw new InvalidInputError("exam.errors.plan.cancelledTarget");
    return writing(db, () => {
      const sourceIds = db.prepare("SELECT id FROM plan_entry WHERE course_id = ? AND date = ? AND period = ? AND id <> ? ORDER BY position, id").all(course.id, row.date, row.period, row.id).map((other) => other.id);
      const same = row.date === target.date && row.period === target.period;
      const targetIds = same ? sourceIds : target.rows.map((other) => other.id);
      const at = Number.isInteger(to?.position) ? Math.max(0, Math.min(targetIds.length, to.position)) : targetIds.length;
      targetIds.splice(at, 0, row.id);
      if (!same) placeEntries(db, sourceIds, row.date, row.period);
      placeEntries(db, targetIds, target.date, target.period);
      if (target.date > viennaToday(clock) && isHeld(row)) db.prepare("UPDATE plan_entry SET held_by = NULL, held_at = NULL WHERE id = ?").run(row.id);
      follow(true);
      const changed = [{ date: target.date, period: target.period }];
      if (!same) changed.unshift({ date: row.date, period: row.period });
      return changed;
    });
  }
  if (kind === "lesson") {
    const source = lessonOf(model, from?.date, from?.period);
    const target = lessonOf(model, to?.date, to?.period);
    if (!isSlot(source) || !isSlot(target)) throw new InvalidInputError("exam.errors.plan.notASlot");
    const sameColumn = source.weekday === target.weekday && source.period === target.period;
    const sequence = sequenceOf(model, sameColumn ? source : null);
    const before = contentsOf(sequence);
    const after = rotate(before, sequence.indexOf(source), sequence.indexOf(target));
    return writing(db, () => {
      const changed = applyContents(db, sequence, before, after);
      follow(false);
      return changed;
    });
  }
  if (kind === "week") {
    const [fromMonday, toMonday] = [from?.monday, to?.monday];
    validDate(fromMonday, "exam.errors.plan.week");
    validDate(toMonday, "exam.errors.plan.week");
    if (weekdayOf(fromMonday) !== 1 || weekdayOf(toMonday) !== 1) throw new InvalidInputError("exam.errors.plan.week");
    const columns = columnsOf(db, course, periods, null);
    return writing(db, () => {
      const changed = columns.flatMap((column) => {
        const sequence = sequenceOf(model, column);
        const at = (monday) => sequence.findIndex((lesson) => mondayOf(lesson.date) === monday);
        const [a, b] = [at(fromMonday), at(toMonday)];
        if (a < 0 || b < 0) return [];
        const before = contentsOf(sequence);
        return applyContents(db, sequence, before, rotate(before, a, b));
      });
      follow(false);
      return changed;
    });
  }
  throw new InvalidInputError("exam.errors.plan.moveKind");
}

/**
 * Pushes or pulls back from a lesson on (`direction` `push` or `pull`) in
 * its column or across all columns (`scope` `column` or `all`). Only entries
 * that are not held move; pulling back needs a lesson without such entries
 * (held-entries D2). A cancelled lesson that holds entries that are not held
 * may be pushed from: it gives them on as a source only. One transaction;
 * answers the lessons whose content changed.
 */
export function shiftPlan(db, course, periods, { from, direction, scope = "column" } = {}, { at = now(), moved = [] } = {}) {
  checkWritable(course, periods);
  if (!["push", "pull"].includes(direction)) throw new InvalidInputError("exam.errors.plan.direction");
  if (!["column", "all"].includes(scope)) throw new InvalidInputError("exam.errors.plan.scope");
  const model = loadPlan(db, course, periods);
  const start = lessonOf(model, from?.date, from?.period);
  const slots = sequenceOf(model, scope === "column" ? start : null);
  let sequence;
  if (isSlot(start)) {
    sequence = slots.slice(slots.indexOf(start));
  } else if (direction === "push" && start.cancelled && start.rows.some((row) => !isHeld(row))) {
    sequence = [start, ...slots.filter((lesson) => byLesson(lesson, start) > 0)];
  } else {
    throw new InvalidInputError("exam.errors.plan.notASlot");
  }
  const before = contentsOf(sequence);
  const after = direction === "push" ? push(before, 0) : pull(before, 0);
  const bricks = beforeMove(db, course.id);
  return writing(db, () => {
    const changed = applyContents(db, sequence, before, after);
    // A push or pull carries the tasks' dates along; it pins a following due date only where the due brick moves alone (brick-sets-date D2).
    moved.push(...followMovedBricks(db, course, periods, bricks, { at, pinDue: false }));
    return changed;
  });
}

/**
 * What creates the homework of a planned homework (homework-from-lesson-plan
 * D4): `gradebook.js` hands it over when it loads, because importing the
 * gradebook here would close an import cycle through `classes.js`.
 */
let plannedHomeworkMaker = null;

/** Takes the function that creates a planned homework's column (`createPlannedHomework` of `gradebook.js`). */
export function usePlannedHomeworkMaker(maker) {
  plannedHomeworkMaker = maker;
}

/**
 * Creates the homework of the planned homework with the page `path` in `lesson`
 * (homework-from-lesson-plan D4) through the gradebook, with its hand-out
 * brick at `position` of the lesson, remembered as taken over from the
 * lesson plan entry `lineage`, null for one dropped from the panel.
 * `due` is where its due element lands, `{ date, lineage }`, or null: the
 * homework is then due on that date and follows that element
 * (homework-due-element-and-matching D5), else 7 days after the lesson.
 * Inside the caller's transaction. Answers `{ id, rowId, name, dueDate }`.
 */
function createPlannedHomework(db, course, lesson, path, position, lineage, due = null) {
  if (!plannedHomeworkMaker) throw new Error("exam: the gradebook is not loaded");
  const dueDate = due?.date && due.date > lesson.date ? due.date : addDays(lesson.date, plannedDueDays);
  return plannedHomeworkMaker(db, course, lesson, { path, lineage, position, dueDate, dueEntryLineage: due?.lineage ?? null });
}

/**
 * What creates the other planned graded work (assessments-from-planning D3),
 * handed over by `planned.js` when it loads, for the same import cycle:
 * `{ reason, create, readiness, inUse, remove, window, ofSlide }`.
 */
let plannedWork = null;

/** Takes the functions of `planned.js`. */
export function usePlannedWork(functions) {
  plannedWork = functions;
}

/** The planned item a waiting brick's view names. */
const waitingItem = (view) => ({ kind: view.awaits, path: view.path, setupId: view.setupId, title: view.title, itemId: view.itemId });

/** The course's lessons of the day from `lesson` on that follow each other directly, cancelled ones ending them (assessments-from-planning D3). */
function blockOf(model, lesson) {
  const block = [lesson];
  for (;;) {
    const next = model.byKey.get(keyOf(lesson.date, block.at(-1).period + 1));
    if (!next || next.cancelled) return block;
    block.push(next);
  }
}

/** The settings of online tests the removed `rows` named go once nothing names them any more. */
function sweepOf(db, rows) {
  for (const id of new Set(rows.map((row) => row.setup_id).filter((setupId) => setupId !== null && setupId !== undefined))) {
    const setup = setupRow(db, id);
    if (setup) sweepSetups(db, setup.curriculum_id);
  }
}

/** The bricks of course `courseId` that wait for the planned `item`. */
function waitingRows(db, courseId, { path = null, setupId = null }) {
  return db.prepare("SELECT * FROM plan_entry WHERE course_id = ? AND awaits IS NOT NULL").all(courseId).filter((row) => (setupId !== null ? row.setup_id === setupId : row.path === path));
}

/**
 * Creates the planned `item` (`{ kind, path, setupId, title, itemId }`) in
 * `lesson` at `position`, or, when it cannot be created yet, puts a brick
 * there that waits for it (assessments-from-planning D3). A brick of the same
 * item that waited goes, and the course remembers what it created. `lineage`
 * is the lesson plan entry it is taken over from, `due` a homework's due
 * element. Inside the caller's transaction. Answers `{ rowId, made, waiting }`:
 * the brick's id, null for a test, which stands there as its sitting; what was
 * created, `{ kind, id, columnId, testId, name, date, dueDate, template, path }`, or what
 * waits, `{ kind, title, date, period, reason }`.
 */
function createOrWait(db, course, model, lesson, item, position, { lineage = null, due = null, at }) {
  if (!plannedWork) throw new Error("exam: planned.js is not loaded");
  for (const row of waitingRows(db, course.id, item)) db.prepare("DELETE FROM plan_entry WHERE id = ?").run(row.id);
  forgetPlanned(db, course.id, item);
  const reason = plannedWork.reason(db, course, lesson, blockOf(model, lesson), item, at);
  if (reason) {
    const page = item.path !== null;
    const { lastInsertRowid } = db
      .prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, item_id, continued, forecast_entry_id, setup_id, awaits) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)")
      .run(course.id, lesson.date, lesson.period, position, page ? item.path : null, page ? null : item.title, item.itemId ?? null, lineage, item.setupId ?? null, item.kind);
    return { rowId: Number(lastInsertRowid), made: null, waiting: { kind: item.kind, title: page ? plannedTitle(item.kind, item.path) : item.title, date: lesson.date, period: lesson.period, reason } };
  }
  const homework = item.kind === "homework";
  const made = homework ? createPlannedHomework(db, course, lesson, item.path, position, lineage, due) : plannedWork.create(db, course, lesson, blockOf(model, lesson), item, position, lineage);
  const columnId = homework ? made.id : made.columnId;
  const testId = homework ? null : made.testId;
  rememberPlanned(db, course.id, { path: item.path, setupId: item.setupId ?? null, state: "created", kind: item.kind, assessmentId: columnId, testId, lineage });
  return { rowId: made.rowId, made: { kind: item.kind, id: made.id, columnId, testId, name: made.name, date: lesson.date, dueDate: made.dueDate, template: plannedTemplate(db, course, item), path: item.path }, waiting: null };
}

/** The template repository the planned `item` brings along, or null. */
function plannedTemplate(db, course, item) {
  return item.path === null ? null : plannedFields(db, course.curriculum?.id ?? null, { path: item.path }).setup?.template ?? null;
}

/** The planned item a forecast entry shown or named is. */
const itemOfEntry = (entry, kind) => ({ kind, path: entry.path ?? null, setupId: entry.setupId ?? null, title: entry.title ?? null, itemId: entry.itemId ?? null });

/** What a change created, as its answer names it: the homework by themselves, as before, then the other work and what waits. */
function createdAnswer(db, results) {
  const made = results.map((result) => result.made).filter(Boolean);
  const dueOf = (item) => db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(item.id)?.held_on ?? item.dueDate;
  return {
    homework: made.filter((item) => item.kind === "homework").map((item) => ({ id: item.id, name: item.name, dueDate: dueOf(item) })),
    created: made.filter((item) => item.kind !== "homework").map((item) => ({ kind: item.kind, id: item.id, name: item.name, date: item.date, ...(item.kind === "project" ? { dueDate: dueOf(item) } : {}) })),
    waiting: results.map((result) => result.waiting).filter(Boolean),
  };
}

/**
 * Takes over the due element `lineage` of homework `homeworkId` into `lesson`
 * (homework-due-element-and-matching D5): the homework is due on the lesson's
 * date and no longer follows, its due brick stands in the lesson, anchored on
 * that date and remembered as taken over from the element, so that it covers
 * it. Inside the caller's transaction. Answers the due brick's row id.
 */
function takeOverDue(db, course, lesson, homeworkId, lineage, position) {
  const before = db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(homeworkId).held_on;
  db.prepare("UPDATE assessment SET held_on = ?, due_follows = 0 WHERE id = ?").run(lesson.date, homeworkId);
  windowOnRedate(db, homeworkId, before);
  const brick = db.prepare("SELECT id, date, period FROM plan_entry WHERE task_id = ? AND task_role = 'due'").get(homeworkId);
  if (!brick) {
    return Number(
      db
        .prepare("INSERT INTO plan_entry (course_id, date, period, position, task_id, task_role, task_anchor, forecast_entry_id) VALUES (?, ?, ?, ?, ?, 'due', ?, ?)")
        .run(course.id, lesson.date, lesson.period, position, homeworkId, lesson.date, lineage).lastInsertRowid
    );
  }
  db.prepare("UPDATE plan_entry SET date = ?, period = ?, position = ?, task_anchor = ?, forecast_entry_id = ? WHERE id = ?").run(lesson.date, lesson.period, position, lesson.date, lineage, brick.id);
  if (brick.date !== lesson.date || brick.period !== lesson.period) {
    placeEntries(db, rowIdsOf(db, course.id, brick.date, brick.period).filter((id) => id !== brick.id), brick.date, brick.period);
  }
  return brick.id;
}

/** The homework of course `courseId` that follows the due element `lineage`, or that was made to, its id or null. */
function homeworkOfDue(db, courseId, lineage) {
  if (!hasDueEntry(db)) return null;
  return db.prepare("SELECT id FROM assessment WHERE course_id = ? AND kind = 'homework' AND due_follows = 1 AND due_entry_id = ? ORDER BY id").get(courseId, lineage)?.id ?? null;
}

/** The ids of the rows of lesson `date`, `period` of course `courseId` as stored now, in order. */
function rowIdsOf(db, courseId, date, period) {
  return db.prepare("SELECT id FROM plan_entry WHERE course_id = ? AND date = ? AND period = ? ORDER BY position, id").all(courseId, date, period).map((row) => row.id);
}

/**
 * Takes over the forecast (lesson-forecast design D4): the forecast entries
 * the lesson `date`, `period` shows - with `upTo`, of every lesson that shows
 * some up to and including it - become entries of the plan, in their order
 * and with their notes, each naming the item it came from and the lineage key
 * of the forecast entry (several-lesson-plans D4): the original it was copied
 * from, else the entry itself. A planned homework becomes a homework of the
 * course with its hand-out brick in its place (homework-from-lesson-plan D4).
 * Laid out anew here, so a stale page takes over what the lesson shows now.
 * Refused when that lesson shows no forecast entry. Answers `{ changed,
 * entries, homework }`: the lessons that changed, the new entries `{ id,
 * forecastEntryId, date, period }`, `forecastEntryId` the id of the shown
 * entry it came from, and the homework created, `{ id, name, dueDate }`. The
 * other planned graded work becomes real too (assessments-from-planning D3):
 * `created`, `{ kind, id, name, date }`, and `waiting` what cannot be created
 * yet. The caller creates their assignments after the commit; `made` collects
 * what it needs for that.
 */
export function takeOver(db, course, periods, { date, period, upTo = false } = {}, { at = now(), made = [] } = {}) {
  checkWritable(course, periods);
  const model = loadPlan(db, course, periods);
  const target = lessonOf(model, date, period);
  const layout = forecastLayout(db, course, model, sittingsOf(db, course.id), viennaToday(at));
  const shown = layout?.shown.get(target.key);
  // A due element is taken only with its homework (homework-due-element-and-matching D5): one before it is no reason to take a lesson.
  const takeable = (entries, earlier = new Set()) => entries.filter((entry) => entry.kind !== "due" || entry.taskId || earlier.has(entry.dueOf));
  const plannedUpTo = new Set();
  const lessons =
    upTo === true
      ? model.lessons.filter((lesson) => {
          if (byLesson(lesson, target) > 0) return false;
          const entries = layout.shown.get(lesson.key)?.lesson.entries ?? [];
          const keep = takeable(entries, plannedUpTo).length > 0;
          for (const entry of entries) if (entry.plannedHomework) plannedUpTo.add(entry.path);
          return keep;
        })
      : [target];
  if (!shown || takeable(shown.lesson.entries, plannedUpTo).length === 0 || lessons.length === 0) throw new InvalidInputError("exam.errors.plan.noForecast");
  return writing(db, () => {
    const insert = db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, item_id, continued, forecast_entry_id) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)");
    const entries = [];
    const results = [];
    const fixed = [];
    for (const lesson of lessons) {
      const ids = [];
      layout.shown.get(lesson.key).lesson.entries.forEach((entry, position) => {
        if (entry.kind === "due") {
          const homeworkId = entry.taskId ?? homeworkOfDue(db, course.id, lineageOf(entry));
          if (!homeworkId) return;
          ids.push(takeOverDue(db, course, lesson, homeworkId, lineageOf(entry), position));
          fixed.push(homeworkId);
          return;
        }
        if (entry.plannedKind) {
          const result = createOrWait(db, course, model, lesson, itemOfEntry(entry, entry.plannedKind), position, { lineage: lineageOf(entry), due: layout.dueOfPath.get(entry.path) ?? null, at });
          if (result.rowId !== null) ids.push(result.rowId);
          results.push(result);
          return;
        }
        const { lastInsertRowid } = insert.run(course.id, lesson.date, lesson.period, position, entry.kind === "page" ? entry.path : null, entry.kind === "page" ? entry.note : entry.text, entry.itemId, lineageOf(entry));
        ids.push(Number(lastInsertRowid));
        entries.push({ id: Number(lastInsertRowid), forecastEntryId: entry.id, date: lesson.date, period: lesson.period });
      });
      // An open lesson holds task bricks at most: they follow the entries taken over, the due bricks just placed too.
      const taken = new Set(ids);
      placeEntries(db, [...ids, ...rowIdsOf(db, course.id, lesson.date, lesson.period).filter((id) => !taken.has(id))], lesson.date, lesson.period);
    }
    // The new homework's due bricks, placed with the plan's periods (lesson-log-tasks D2); a due date follows the lessons taken over.
    followDueLessons(db, course, periods, { at });
    if (results.length > 0 || fixed.length > 0) reconcileTasks(db, course, periods);
    made.push(...results.map((result) => result.made).filter(Boolean));
    const dueFixed = fixed.map((id) => db.prepare("SELECT id, name, held_on FROM assessment WHERE id = ?").get(id)).map((row) => ({ id: row.id, name: row.name, dueDate: row.held_on }));
    return { changed: lessons.map((lesson) => ({ date: lesson.date, period: lesson.period })), entries, ...createdAnswer(db, results), ...(dueFixed.length > 0 ? { dueFixed } : {}) };
  });
}

/** Puts the brick `rowId` at `position` among the bricks lesson `date`, `period` holds now. */
function placeAt(db, courseId, rowId, date, period, position) {
  const others = rowIdsOf(db, courseId, date, period).filter((id) => id !== rowId);
  others.splice(Math.max(0, Math.min(others.length, position)), 0, rowId);
  placeEntries(db, others, date, period);
}

/** What a creation outside a take-over leaves to do: the bricks of new tasks, the due dates that follow, the work collected. Answers what it created. */
function afterCreation(db, course, periods, results, { at, made }) {
  followDueLessons(db, course, periods, { at });
  reconcileTasks(db, course, periods);
  made.push(...results.map((result) => result.made).filter(Boolean));
  return createdAnswer(db, results);
}

/** Refuses to place `item` in `lesson`: cancelled, or - a test - over already, where it could never be created (assessments-from-planning D3). */
function refusePlace(db, course, model, lesson, item, at) {
  if (lesson.cancelled) throw new InvalidInputError("exam.errors.plan.cancelledTarget");
  if (testLike.includes(item.kind) && plannedWork.reason(db, course, lesson, blockOf(model, lesson), item, at)?.key === "over") throw new ConflictError("exam.errors.plan.plannedOver");
}

/**
 * Creates planned graded work dropped from the panel (assessments-from-planning
 * D9, D10): the item `itemId` of the course's curriculum in the lesson
 * `date`, `period` at `position`, the end without one. A page whose work the
 * course has already becomes an entry as any page; an online test it has, and
 * work that waits in a lesson, are refused. A skip of the item ends. Answers
 * `{ entry, homework, created, waiting }`, `entry` the page entry or null.
 */
export function createFromPanel(db, course, periods, { date, period, position, itemId } = {}, { at = now(), made = [] } = {}) {
  checkWritable(course, periods);
  const model = loadPlan(db, course, periods);
  const lesson = lessonOf(model, date, period);
  const row = Number.isInteger(itemId) ? db.prepare("SELECT i.* FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE i.id = ? AND b.curriculum_id = ?").get(itemId, course.curriculum?.id ?? null) : null;
  const kind = row ? (row.setup_id ? "onlinetest" : plannedKindOf(row.path)) : null;
  if (!kind) throw new NotFoundError("exam.errors.curriculum.noItem");
  // Graded work is created only from items the course is shown (`curriculum-grades`): a block its class teaches in another grade is moved on the class's board first.
  const scope = courseScope(db, course);
  if (!scope.itemIds.has(row.id)) {
    const block = scope.places.get(row.block_id);
    // A block the class does not use gives no graded work (`subject-blocks`): the line or the class takes it or teaches it again first.
    if (block && !block.used) throw new ConflictError("exam.errors.subjectBlocks.notUsed", { title: block.title });
    if (!scope.blockIds.has(row.block_id)) throw new ConflictError("exam.errors.classCurriculum.otherGrade", { title: block.title, grade: block.grade });
    // A page or an online test the course's line does not use gives no graded work either (`block-page-offers`): the line or the class takes it, or uses it again, first.
    const unused = scope.otherBlock({ path: row.path, setupId: row.setup_id ?? null });
    if (unused?.unusedItem) throw new ConflictError(unused.reason === "left" ? "exam.errors.pageOffers.left" : "exam.errors.pageOffers.notTaken", { page: pageTitle(db, { path: row.path, setupId: row.setup_id ?? null }), title: unused.title });
  }
  const item = { kind, path: row.path, setupId: row.setup_id ?? null, title: row.text, itemId: row.id };
  // What the course does not do on purpose gives no graded work (`course-not-done`): the mark is taken away first, or the page is placed as an entry like any other.
  if (notDone(db, course.id).is(item)) throw new ConflictError("exam.errors.notDone.graded", { title: pageTitle(db, item) });
  const place = Number.isInteger(position) ? position : lesson.rows.length;
  const has = coursePlannedOf(db, course.id, item)?.state === "created" || (item.path !== null && gradedHandoutPaths(db, course.id).has(item.path));
  if (has && item.path !== null) {
    if (lesson.cancelled) throw new InvalidInputError("exam.errors.plan.cancelledTarget");
    return { entry: addEntry(db, course, periods, { date, period, position: place, itemId }), homework: [], created: [], waiting: [] };
  }
  if (has) throw new ConflictError("exam.errors.plan.plannedAlready", { title: item.title });
  const [waits] = waitingRows(db, course.id, item);
  if (waits) throw new ConflictError("exam.errors.plan.plannedWaits", { title: item.path !== null ? plannedTitle(kind, item.path) : item.title, date: waits.date });
  refusePlace(db, course, model, lesson, item, at);
  return writing(db, () => {
    const result = createOrWait(db, course, model, lesson, item, place, { at });
    if (result.rowId !== null) placeAt(db, course.id, result.rowId, lesson.date, lesson.period, place);
    return { entry: null, ...afterCreation(db, course, periods, [result], { at, made }) };
  });
}

/** Why "Create now" is refused, by the open point `plannedWork.reason` answers. */
const waitErrors = Object.freeze({
  over: "exam.errors.plan.plannedOver",
  category: "exam.errors.plan.waitCategory",
  roster: "exam.errors.plan.waitRoster",
  "file-missing": "exam.errors.plan.waitFile",
  "units-missing": "exam.errors.plan.waitUnits",
  "questions-missing": "exam.errors.plan.waitQuestions",
});

/**
 * "Create now" (assessments-from-planning D3): the planned graded work the
 * brick `id` waits for is created in its lesson, in the brick's place, and the
 * brick goes. Refused with the reason while it still cannot be. Answers as
 * `createFromPanel`.
 */
export function createWaiting(db, course, periods, id, { at = now(), made = [] } = {}) {
  checkWritable(course, periods);
  const row = entryRow(db, course, id);
  if (!isWaiting(row)) throw new InvalidInputError("exam.errors.plan.notWaiting");
  const model = loadPlan(db, course, periods);
  const lesson = lessonOf(model, row.date, row.period);
  if (lesson.cancelled) throw new InvalidInputError("exam.errors.plan.cancelledTarget");
  const item = { kind: row.awaits, path: row.path, setupId: row.setup_id ?? null, title: row.text, itemId: row.item_id };
  const reason = plannedWork.reason(db, course, lesson, blockOf(model, lesson), item, at);
  const title = item.path !== null ? plannedTitle(item.kind, item.path) : item.title;
  if (reason) throw new ConflictError(waitErrors[reason.key], { title });
  const due = item.kind === "homework" ? forecastLayout(db, course, model, sittingsOf(db, course.id, at), viennaToday(at))?.dueOfPath.get(item.path) ?? null : null;
  return writing(db, () => {
    const result = createOrWait(db, course, model, lesson, item, row.position, { lineage: row.forecast_entry_id ?? null, due, at });
    if (result.rowId !== null) placeAt(db, course.id, result.rowId, lesson.date, lesson.period, row.position);
    else placeEntries(db, rowIdsOf(db, course.id, lesson.date, lesson.period), lesson.date, lesson.period);
    return { entry: null, ...afterCreation(db, course, periods, [result], { at, made }) };
  });
}

/**
 * "Not in this class" (assessments-from-planning D7): the planned item of the
 * course's curriculum with the page `path` or the online test `setupId` is
 * taken out of this course. A brick that waits for it goes, work created from
 * it is deleted while nobody worked on it - refused, naming it, once somebody
 * did. Answers `{ skipped, deleted }`, `deleted` the name of the work that
 * went or null. For the test a course created from a presentation only the
 * test goes.
 */
export function skipPlanned(db, course, periods, { path = null, setupId = null } = {}) {
  checkWritable(course, periods);
  // The test of a slide is taken away, and the slide offers it again: a presentation is never skipped (slide-tests D8).
  const ofSlide = setupId === null ? slideTestRows(db, course.id).get(path) ?? null : null;
  if (ofSlide) {
    return writing(db, () => {
      const deleted = plannedWork.remove(db, ofSlide);
      forgetPlanned(db, course.id, { path });
      return { skipped: { path, kind: ofSlide.kind }, deleted };
    });
  }
  const setup = setupId === null ? null : setupRow(db, setupId);
  const kind = setupId === null ? plannedKindOf(path) : setup && setup.curriculum_id === course.curriculum?.id ? "onlinetest" : null;
  if (!kind || !hasPlanned(db)) throw new NotFoundError("exam.errors.planned.noItem");
  const item = setupId === null ? { path } : { setupId };
  const row = coursePlannedOf(db, course.id, item);
  return writing(db, () => {
    let deleted = null;
    if (row?.state === "created") deleted = plannedWork.remove(db, row);
    for (const waiting of waitingRows(db, course.id, item)) {
      db.prepare("DELETE FROM plan_entry WHERE id = ?").run(waiting.id);
      placeEntries(db, rowIdsOf(db, course.id, waiting.date, waiting.period), waiting.date, waiting.period);
    }
    rememberPlanned(db, course.id, { ...item, state: "skipped", kind });
    reconcileTasks(db, course, periods);
    return { skipped: { ...item, kind }, deleted };
  });
}

/** The longest name a test takes (`planned.js`). */
const maxTestName = 80;

/**
 * "Test in the next lesson" (slide-tests D4 to D6): creates the test of the
 * presentation the held entry `id` names, in the first lesson of the course
 * after the entry's that takes place and in which the test's time is not over
 * at `at`. A course that weighs online tests gets an online test with every
 * question of the slide's question set, open 5 minutes after the lesson's
 * start with 10 minutes to write; any other course, for a test slide only, a
 * short test - or, weighing none, a test - without a handout, not started.
 * Named by the slide's title, remembered by the slide's path, so the test
 * assesses the slide's competences and the slide offers none again while it
 * exists. Refused, with the reason, for an entry that is not held, a slide
 * the course has a test of, one that offers none, and without such a lesson.
 * Answers `{ slideTest: { kind, id, name, date, period, opensAt } }`.
 */
export function createSlideTest(db, course, periods, id, { at = now(), made = [] } = {}) {
  checkWritable(course, periods);
  if (!plannedWork) throw new Error("exam: planned.js is not loaded");
  const row = entryRow(db, course, id);
  const slides = slidesOf(db, course);
  const page = isMaterial(row) && !isWaiting(row) && row.path !== null && row.period !== null;
  const slide = page ? slides.of(row.path, { held: true }) : null;
  if (!slide) throw new InvalidInputError("exam.errors.slideTests.notSlide");
  if (!isHeld(row)) throw new ConflictError("exam.errors.slideTests.notHeld");
  if (slide.test) throw new ConflictError("exam.errors.slideTests.exists", { name: slide.test.name });
  if (slide.unweighed) throw new ConflictError("exam.errors.slideTests.noWeight");
  if (!slide.offer) throw new ConflictError(slide.questions === 0 && course.categoriesInUse.includes("onlineTests") ? "exam.errors.slideTests.noQuestions" : "exam.errors.slideTests.notRequired", { category: slide.expectedCategory });
  const kind = slide.offer;
  const title = [...pageView(row.path).name].slice(0, maxTestName).join("").trim();
  if (!rosterOf(db, course.classId).some((entry) => entry.leftAt === null)) throw new ConflictError("exam.errors.plan.waitRoster", { title });
  const model = loadPlan(db, course, periods);
  const from = model.byKey.get(keyOf(row.date, row.period));
  if (!from) throw new InvalidInputError("exam.errors.plan.entry");
  const lesson = model.lessons.find((each) => byLesson(each, from) > 0 && !each.cancelled && plannedWork.window(kind, each, blockOf(model, each), null).closesAt > at);
  if (!lesson) throw new ConflictError("exam.errors.slideTests.noLesson");
  return writing(db, () => {
    const work = plannedWork.ofSlide(db, course, lesson, blockOf(model, lesson), { kind, title, questionIds: slides.read(row.path).questionIds });
    rememberPlanned(db, course.id, { path: row.path, state: "created", kind, assessmentId: work.columnId, testId: work.testId });
    made.push({ kind, id: work.testId, columnId: work.columnId, testId: work.testId, name: work.name, date: lesson.date, dueDate: null, template: null, path: row.path });
    return { slideTest: { kind, id: work.testId, name: work.name, date: lesson.date, period: lesson.period, opensAt: work.opensAt } };
  });
}

/**
 * "Back to the forecast from here" (D4, held-entries D2): removes the plan's
 * entries that are not held from every lesson from `date`, `period` to the
 * end of the year, so that the forecast shows there again where a lesson is
 * left without entries; held entries, task bricks and the weeks' notes stay.
 * The lesson has to take place. With `count` nothing is removed and the
 * answer is `{ count }`, for the confirmation; else `{ count, changed }`.
 */
export function backToForecast(db, course, periods, { date, period, count = false } = {}) {
  checkWritable(course, periods);
  if (!course.forecast) throw new InvalidInputError("exam.errors.plan.forecastOff");
  const model = loadPlan(db, course, periods);
  const start = lessonOf(model, date, period);
  if (!isSlot(start)) throw new InvalidInputError("exam.errors.plan.notASlot");
  // Task bricks and held entries stay where they stand (lesson-log-tasks D3, held-entries D2).
  const goes = (row) => isMaterial(row) && !isHeld(row);
  const lessons = model.lessons.filter((lesson) => byLesson(lesson, start) >= 0 && lesson.rows.some(goes));
  const total = lessons.reduce((sum, lesson) => sum + lesson.rows.filter(goes).length, 0);
  if (count) return { count: total };
  return writing(db, () => {
    const remove = db.prepare("DELETE FROM plan_entry WHERE id = ?");
    for (const lesson of lessons) {
      for (const row of lesson.rows.filter(goes)) remove.run(row.id);
      placeEntries(db, lesson.rows.filter((row) => !goes(row)).map((row) => row.id), lesson.date, lesson.period);
    }
    sweepOf(db, lessons.flatMap((lesson) => lesson.rows.filter(goes)));
    return { count: total, changed: lessons.map((lesson) => ({ date: lesson.date, period: lesson.period })) };
  });
}

/**
 * Where the sitting `sittingId` of `course` goes when its brick is dropped on
 * the lesson `date`, `period` (lesson-log-tasks D5): its start window opens
 * as far after the target lesson's start as it opened after the start of the
 * first lesson it overlaps now, and keeps its length. Answers `{ sittingId,
 * testName, opensAt, closesAt, former: { opensAt, closesAt } }`; the caller
 * writes it through the rules of changing a sitting. Refused (`409`) for a
 * sitting that may not be moved, one in no lesson, and a target that is no
 * lesson, is cancelled, or would close the window in the past.
 */
export function sittingMoveTimes(db, course, periods, sittingId, { date, period } = {}, { at = now() } = {}) {
  checkWritable(course, periods);
  const sitting = sittingsOf(db, course.id, at).find((candidate) => candidate.id === sittingId);
  if (!sitting) throw new NotFoundError("exam.errors.plan.noSitting");
  if (!sitting.movable) throw new ConflictError("exam.errors.plan.sittingFixed");
  const model = loadPlan(db, course, periods);
  const first = model.lessons.find((lesson) => overlaps(sitting, lesson));
  if (!first) throw new ConflictError("exam.errors.plan.sittingInNoLesson");
  const target = lessonOf(model, date, period);
  if (target.cancelled) throw new InvalidInputError("exam.errors.plan.cancelledTarget");
  const offset = Date.parse(sitting.opensAt) - viennaInstant(first.date, first.start).getTime();
  const length = Date.parse(sitting.closesAt) - Date.parse(sitting.opensAt);
  const opens = viennaInstant(target.date, target.start).getTime() + offset;
  const closesAt = new Date(opens + length).toISOString();
  if (closesAt <= at) throw new ConflictError("exam.errors.plan.sittingPast");
  return { sittingId, testName: sitting.name, opensAt: new Date(opens).toISOString(), closesAt, former: { opensAt: sitting.opensAt, closesAt: sitting.closesAt } };
}

/** Refuses to hold an entry of `lesson` (held-entries D5): a cancelled lesson, or one after `today`. */
function refuseHeldIn(lesson, today) {
  if (lesson.cancelled) throw new InvalidInputError("exam.errors.plan.heldCancelled");
  if (lesson.date > today) throw new InvalidInputError("exam.errors.plan.heldFuture");
}

/**
 * Marks the page or text entry `id` as held, or takes the mark back
 * (held-entries D5). Holding is refused for a task brick, an entry without a
 * lesson, and an entry of a cancelled lesson or one after today; taking the
 * mark back always works. Answers the entry.
 */
export function setEntryHeld(db, course, periods, id, { held } = {}, { username, at = now() } = {}) {
  checkWritable(course, periods);
  if (typeof held !== "boolean") throw new InvalidInputError("exam.errors.plan.held");
  const row = entryRow(db, course, id);
  if (!isMaterial(row)) throw new InvalidInputError("exam.errors.plan.heldTask");
  refuseWaiting(row);
  if (row.period === null) throw new InvalidInputError("exam.errors.plan.entry");
  if (held) {
    const lesson = lessonOf(loadPlan(db, course, periods), row.date, row.period);
    refuseHeldIn(lesson, viennaToday(at));
    if (!isHeld(row)) writing(db, () => db.prepare("UPDATE plan_entry SET held_by = ?, held_at = ? WHERE id = ?").run(username, at, id));
  } else {
    writing(db, () => db.prepare("UPDATE plan_entry SET held_by = NULL, held_at = NULL WHERE id = ?").run(id));
  }
  return entryView(db.prepare("SELECT * FROM plan_entry WHERE id = ?").get(id));
}

/**
 * "Mark all as held" of a lesson (held-entries D5): every page and text
 * entry of the dated lesson `date`, `period` that is not held yet becomes
 * held, task bricks never. Refused for a cancelled lesson and one after
 * today. `held` may be left out or `true`; taking marks back is per entry.
 * Answers the lesson and the ids it marked.
 */
export function markLessonHeld(db, course, periods, { date, period, held = true } = {}, { username, at = now() } = {}) {
  checkWritable(course, periods);
  if (held !== true) throw new InvalidInputError("exam.errors.plan.held");
  const lesson = lessonOf(loadPlan(db, course, periods), date, period);
  refuseHeldIn(lesson, viennaToday(at));
  const ids = lesson.rows.filter((row) => isMaterial(row) && !isWaiting(row) && !isHeld(row)).map((row) => row.id);
  writing(db, () => {
    const mark = db.prepare("UPDATE plan_entry SET held_by = ?, held_at = ? WHERE id = ?");
    for (const id of ids) mark.run(username, at, id);
  });
  return { date: lesson.date, period: lesson.period, marked: ids };
}

/**
 * "Reached up to ..." on an entry (held-entries D4): its continuation - the
 * same page or text, marked continued, without a note, with `text` as its
 * "from" - goes into the next lesson that takes place and is taught by a
 * teacher of the entry's lesson, after that lesson's held entries; the entry
 * gets `text` as its "up to" and, when its lesson is not after today, is
 * held. `text` is optional (trimmed, up to 100 characters, empty for none).
 * Refused for a task brick, a cancelled lesson, and when no such lesson
 * follows. The caller makes it one undoable change. Answers the lesson the
 * continuation went to.
 */
export function continueEntry(db, course, periods, id, { text } = {}, { username = null, at = now() } = {}) {
  checkWritable(course, periods);
  const row = entryRow(db, course, id);
  refuseTask(row);
  refuseWaiting(row);
  const reach = checkedReach(text);
  const model = loadPlan(db, course, periods);
  const lesson = model.byKey.get(keyOf(row.date, row.period));
  if (!lesson || lesson.cancelled) throw new InvalidInputError("exam.errors.plan.notASlot");
  const target = nextTaughtBy(model, lesson);
  if (!target) throw new InvalidInputError("exam.errors.plan.noNextLesson");
  const hold = lesson.date <= viennaToday(at) && !isHeld(row) && username;
  return writing(db, () => {
    const newId = Number(
      db
        .prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, item_id, continued, continued_from) VALUES (?, ?, ?, 0, ?, ?, ?, 1, ?)")
        .run(course.id, target.date, target.period, row.path, row.path === null ? row.text : null, row.item_id, reach).lastInsertRowid
    );
    const held = target.rows.filter(isHeld).map((other) => other.id);
    const others = target.rows.filter((other) => !isHeld(other)).map((other) => other.id);
    placeEntries(db, [...held, newId, ...others], target.date, target.period);
    db.prepare("UPDATE plan_entry SET reached_to = ? WHERE id = ?").run(reach, id);
    if (hold) db.prepare("UPDATE plan_entry SET held_by = ?, held_at = ? WHERE id = ?").run(username, at, id);
    return { date: target.date, period: target.period };
  });
}

/** The next slot after `lesson` taught by one of its teachers, or undefined. */
function nextTaughtBy(model, lesson) {
  const teachers = new Set(lesson.teachers.map((teacher) => teacher.username));
  return model.lessons.find((other) => byLesson(other, lesson) > 0 && isSlot(other) && other.teachers.some((teacher) => teachers.has(teacher.username)));
}

/** Whether "Reached up to ..." can be offered on the entries of lesson `date`, `period`: a later slot of one of its teachers. */
export function continuableLessons(db, course, periods) {
  if (periods.length === 0) return new Set();
  const model = loadPlan(db, course, periods);
  return new Set(model.lessons.filter((lesson) => !lesson.cancelled && nextTaughtBy(model, lesson)).map((lesson) => lesson.key));
}

/**
 * Writes lessons and weeks as MCP sends them (`set_lesson_log`, design D9,
 * held-entries D8): each named lesson's entries replaced by the list - a page
 * or text entry with whether it is held, a continuation, and its "up to" and
 * "from" - each named week's notes replaced. An entry that names planned
 * graded work of the lesson plan creates it, `{ waitingEntryId }` keeps a
 * brick that waits (assessments-from-planning D11). A lesson carries no held mark:
 * `held` on a lesson is refused. All or nothing: every refused
 * part is a problem at its field. A cancelled lesson is accepted and named
 * in the answer `{ lessons, weeks, cancelled }`.
 */
export function setLessonPlan(db, course, periods, { lessons = [], weeks = [] } = {}, { username, at = now(), made = [] } = {}) {
  checkWritable(course, periods);
  reconcileTasks(db, course, periods);
  const model = loadPlan(db, course, periods);
  const tasks = tasksOfCourse(db, course.id);
  const taskRows = new Map([...model.rows.values()].filter((row) => !isMaterial(row)).map((row) => [`${row.task_id}|${row.task_role}`, row]));
  const namedTasks = new Set();
  const today = viennaToday(at);
  const problems = [];
  const attempt = (field, fn) => {
    try {
      return fn();
    } catch (error) {
      if (!(error instanceof InvalidInputError || error instanceof NotFoundError)) throw error;
      problems.push(problemAt(field, error.key, error.params));
      return null;
    }
  };
  // The entries of the course's lesson plan by id, which an entry may name as taken over (homework-from-lesson-plan D7).
  const forecast = course.forecast && hasForecasts(db) ? getForecast(db, course.forecast.id) : null;
  const forecastEntries = new Map((forecast?.semesters ?? []).flatMap((semester) => semester.lessons.flatMap((lesson) => lesson.entries)).map((entry) => [entry.id, entry]));
  const planned = forecast ? plannedAssessments(forecast) : new Map();
  const scope = courseScope(db, course);
  const handedOut = gradedHandoutPaths(db, course.id);
  const doneNow = coursePlanned(db, course.id).filter((row) => row.state === "created");
  const namedSources = new Set();
  const keptWaiting = new Set();
  const sourceEntry = (input) => {
    const entry = Number.isInteger(input.lessonPlanEntryId) ? forecastEntries.get(input.lessonPlanEntryId) : undefined;
    if (!entry) throw new InvalidInputError("exam.errors.plan.lessonPlanEntry", { id: String(input.lessonPlanEntryId) });
    if (namedSources.has(entry.id)) throw new InvalidInputError("exam.errors.plan.lessonPlanEntryTwice", { id: String(entry.id) });
    namedSources.add(entry.id);
    // A due element is taken over with its homework only (homework-due-element-and-matching D5); checked once every lesson is read.
    if (entry.kind === "due") return { entry, due: true };
    // Graded work is created only from what the course is shown (`curriculum-grades`).
    if (!planned.has(entry.id) || scope.otherBlock(entry)) return { entry, planned: false };
    if (input.path !== undefined && input.path !== null && input.path !== entry.path) throw new InvalidInputError("exam.errors.plan.lessonPlanEntryPath", { id: String(entry.id) });
    const done = doneNow.find((row) => (entry.kind === "onlinetest" ? row.setup_id === entry.setupId : row.path === entry.path));
    if (done || (entry.kind === "page" && handedOut.has(entry.path))) {
      const work = done
        ? db.prepare(done.test_id !== null ? "SELECT name FROM test WHERE id = ?" : "SELECT name FROM assessment WHERE id = ?").get(done.test_id ?? done.assessment_id)
        : db.prepare("SELECT a.name FROM assessment a JOIN homework_handout h ON h.assessment_id = a.id WHERE a.course_id = ? AND h.path = ? ORDER BY a.id").get(course.id, entry.path);
      throw new InvalidInputError("exam.errors.plan.handedOut", { name: work?.name ?? entry.title ?? entry.path });
    }
    return { entry, planned: true };
  };
  const dueNamed = [];
  const following = followingHomework(db, course.id);
  const dues = forecast ? dueElements(forecast) : new Map();
  if (!Array.isArray(lessons)) problems.push(problemAt("lessons", "exam.errors.plan.entry"));
  if (!Array.isArray(weeks)) problems.push(problemAt("weeks", "exam.errors.plan.week"));
  const plannedLessons = (Array.isArray(lessons) ? lessons : []).map((input, index) => {
    const lesson = attempt(`lessons[${index}]`, () => lessonOf(model, input?.date, input?.period));
    const entries = Array.isArray(input?.entries)
      ? input.entries.map((entry, at) => {
          const field = `lessons[${index}].entries[${at}]`;
          if (entry?.task !== undefined) {
            // A task brick, named as read (lesson-log-tasks D4): it moves here, it is never made or removed.
            const row = taskRows.get(`${entry.task}|${entry.role}`);
            if (!row) {
              problems.push(problemAt(field, "exam.errors.plan.noTask", { task: String(entry.task), role: String(entry.role ?? "") }));
              return null;
            }
            if (namedTasks.has(row.id)) {
              problems.push(problemAt(field, "exam.errors.plan.taskTwice", { name: tasks.get(row.task_id)?.name ?? String(row.task_id) }));
              return null;
            }
            if (entry.held === true) problems.push(problemAt(`${field}.held`, "exam.errors.plan.heldTask"));
            for (const name of ["reachedTo", "continuedFrom"]) {
              if (entry[name] !== undefined && entry[name] !== null) problems.push(problemAt(`${field}.${name}`, "exam.errors.plan.taskEntry"));
            }
            namedTasks.add(row.id);
            return { taskRowId: row.id };
          }
          if (entry?.waitingEntryId !== undefined && entry?.waitingEntryId !== null) {
            // A brick that waits, named as read: it stays, here or in another lesson (assessments-from-planning D11).
            const row = model.rows.get(entry.waitingEntryId);
            if (!row || !isWaiting(row) || keptWaiting.has(row.id)) {
              problems.push(problemAt(`${field}.waitingEntryId`, "exam.errors.plan.notWaiting"));
              return null;
            }
            if (entry.held === true) problems.push(problemAt(`${field}.held`, "exam.errors.plan.waitingEntry"));
            keptWaiting.add(row.id);
            return { taskRowId: row.id };
          }
          // Taken over from an entry of the course's lesson plan (homework-from-lesson-plan D7).
          const named = entry?.lessonPlanEntryId !== undefined && entry?.lessonPlanEntryId !== null;
          const source = named ? attempt(`${field}.lessonPlanEntryId`, () => sourceEntry(entry)) : null;
          // A refused lesson plan entry is named once, as such.
          if (named && !source) return null;
          if (source?.planned || source?.due) {
            if (entry.held === true) problems.push(problemAt(`${field}.held`, "exam.errors.plan.heldTask"));
            for (const name of ["reachedTo", "continuedFrom", "continued"]) {
              if (entry[name] !== undefined && entry[name] !== null && entry[name] !== false) problems.push(problemAt(`${field}.${name}`, "exam.errors.plan.taskEntry"));
            }
            if (source.due) {
              dueNamed.push({ field, entry: source.entry });
              return { due: source.entry };
            }
            return { planned: source.entry };
          }
          const given = entry?.path !== undefined || entry?.text !== undefined || entry?.itemId !== undefined;
          const fromSource = source && !given ? (source.entry.kind === "page" ? { path: source.entry.path, note: entry?.note ?? source.entry.note } : { text: source.entry.text }) : entry;
          const checked = attempt(field, () => checkedEntry(db, fromSource));
          if (entry?.held !== undefined && typeof entry.held !== "boolean") problems.push(problemAt(`${field}.held`, "exam.errors.plan.held"));
          if (lesson && entry?.held === true) attempt(`${field}.held`, () => refuseHeldIn(lesson, today));
          const reachedTo = attempt(`${field}.reachedTo`, () => checkedReach(entry?.reachedTo));
          const continuedFrom = attempt(`${field}.continuedFrom`, () => checkedReach(entry?.continuedFrom));
          return checked && { ...checked, continued: entry?.continued === true, held: entry?.held === true, reachedTo, continuedFrom, lineage: source ? lineageOf(source.entry) : null };
        })
      : (problems.push(problemAt(`lessons[${index}].entries`, "exam.errors.plan.entry")), []);
    // Held is a mark of an entry now (held-entries D8): a lesson's `held` points there.
    if (input?.held !== undefined) problems.push(problemAt(`lessons[${index}].held`, "exam.errors.plan.lessonHeld"));
    return { lesson, entries };
  });
  // A due element needs its homework: one that follows it, or its planned homework named in this call (homework-due-element-and-matching D5).
  const plannedNamed = new Set(plannedLessons.flatMap(({ entries }) => entries.filter((entry) => entry?.planned).map((entry) => entry.planned.path)));
  for (const { field, entry } of dueNamed) {
    const homework = following.get(lineageOf(entry));
    if (homework) {
      const row = taskRows.get(`${homework.id}|due`);
      if (row) namedTasks.add(row.id);
    } else if (!plannedNamed.has(entry.dueOf)) {
      problems.push(problemAt(`${field}.lessonPlanEntryId`, "exam.errors.plan.dueWithoutHomework", { name: entry.title ?? entry.dueOf }));
    }
  }
  // A task brick that stood in a lesson the call names has to be in one of them again.
  plannedLessons.forEach(({ lesson }, index) => {
    for (const row of lesson?.rows ?? []) {
      if (!isMaterial(row) && !namedTasks.has(row.id)) {
        problems.push(problemAt(`lessons[${index}].entries`, "exam.errors.plan.taskLeftOut", { name: tasks.get(row.task_id)?.name ?? String(row.task_id), role: row.task_role }));
      }
    }
  });
  const plannedWeeks = (Array.isArray(weeks) ? weeks : []).map((input, index) => {
    const monday = attempt(`weeks[${index}].monday`, () => {
      validDate(input?.monday, "exam.errors.plan.week");
      if (weekdayOf(input.monday) !== 1 || addDays(input.monday, 6) < course.year.startsOn || input.monday > course.year.endsOn) throw new InvalidInputError("exam.errors.plan.week");
      return input.monday;
    });
    const notes = Array.isArray(input?.notes)
      ? input.notes.map((note, at) => attempt(`weeks[${index}].notes[${at}]`, () => checkedText(note, "exam.errors.plan.text")))
      : (problems.push(problemAt(`weeks[${index}].notes`, "exam.errors.plan.text")), []);
    return { monday, notes };
  });
  if (problems.length > 0) {
    const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.plan.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
    error.problems = problems;
    throw error;
  }
  const bricks = beforeMove(db, course.id);
  const results = [];
  const moved = writing(db, () => {
    const insert = db.prepare(
      "INSERT INTO plan_entry (course_id, date, period, position, path, text, item_id, continued, held_by, held_at, reached_to, continued_from, forecast_entry_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const moveTask = db.prepare("UPDATE plan_entry SET date = ?, period = ?, position = ? WHERE id = ?");
    const plannedHere = [];
    const dueHere = [];
    for (const { lesson, entries } of plannedLessons) {
      const gone = lesson.rows.filter((row) => isMaterial(row) && !keptWaiting.has(row.id));
      for (const row of gone) db.prepare("DELETE FROM plan_entry WHERE id = ?").run(row.id);
      sweepOf(db, gone);
      entries.forEach((entry, position) => {
        if (entry.taskRowId) moveTask.run(lesson.date, lesson.period, position, entry.taskRowId);
        else if (entry.due) dueHere.push({ lesson, entry: entry.due, position });
        else if (entry.planned) plannedHere.push({ lesson, entry: entry.planned, position });
        else {
          insert.run(course.id, lesson.date, lesson.period, position, entry.path, entry.text, entry.itemId, entry.continued ? 1 : 0, entry.held ? username : null, entry.held ? at : null, entry.reachedTo, entry.continuedFrom, entry.lineage);
        }
      });
    }
    // Planned graded work named is taken over as on the page, once every lesson is written (homework-from-lesson-plan D4, D7, assessments-from-planning D11).
    for (const { lesson, entry, position } of plannedHere) {
      // It follows its due element, which `followDueLessons` below lays out (homework-due-element-and-matching D5).
      const due = dues.get(entry.path);
      const result = createOrWait(db, course, model, lesson, itemOfEntry(entry, planned.get(entry.id)), position, { lineage: lineageOf(entry), due: due ? { date: null, lineage: lineageOf(due) } : null, at });
      if (result.rowId !== null) placeAt(db, course.id, result.rowId, lesson.date, lesson.period, position);
      results.push(result);
    }
    // A due element named takes its homework's due brick into its lesson and fixes the date (D5).
    for (const { lesson, entry, position } of dueHere) {
      const homeworkId = homeworkOfDue(db, course.id, lineageOf(entry));
      if (!homeworkId) continue;
      const rowId = takeOverDue(db, course, lesson, homeworkId, lineageOf(entry), position);
      const others = rowIdsOf(db, course.id, lesson.date, lesson.period).filter((id) => id !== rowId);
      others.splice(position, 0, rowId);
      placeEntries(db, others, lesson.date, lesson.period);
    }
    if (results.length > 0 || dueHere.length > 0) reconcileTasks(db, course, periods);
    for (const { monday, notes } of plannedWeeks) {
      db.prepare("DELETE FROM plan_entry WHERE course_id = ? AND date = ? AND period IS NULL").run(course.id, monday);
      notes.forEach((text, position) => insert.run(course.id, monday, null, position, null, text, null, 0, null, null, null, null));
    }
    // A task brick named in another lesson moves with the effects of a drag; the other due dates follow their due lessons (brick-sets-date D1, homework-due-element-and-matching D4).
    return followMovedBricks(db, course, periods, bricks, { at, pinDue: true });
  });
  made.push(...results.map((result) => result.made).filter(Boolean));
  return {
    ...createdAnswer(db, results),
    moved,
    lessons: plannedLessons.map(({ lesson }) => ({ date: lesson.date, period: lesson.period })),
    weeks: plannedWeeks.map(({ monday }) => monday),
    cancelled: plannedLessons.filter(({ lesson }) => lesson.cancelled).map(({ lesson }) => ({ date: lesson.date, period: lesson.period })),
  };
}

// ------------------------------------------------------------------ matching

/**
 * The homework columns of `course` without a handout file
 * (homework-due-element-and-matching D6): `[{ columnId, name, dueDate,
 * matches }]` in order of their due dates, those whose name matches the
 * title of the page `path` (`titleMatches`) first.
 */
export function homeworkWithoutHandout(db, course, { path = null } = {}) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'homework_handout'").get()) return [];
  const title = path ? homeworkHandoutTitle(path) : null;
  const columns = db
    .prepare(
      `SELECT a.id, a.name, a.held_on FROM assessment a LEFT JOIN homework_handout h ON h.assessment_id = a.id
       WHERE a.course_id = ? AND a.kind = 'homework' AND h.path IS NULL ORDER BY a.held_on, a.id`
    )
    .all(course.id)
    .map((row) => ({ columnId: row.id, name: row.name, dueDate: row.held_on, matches: title !== null && titleMatches(row.name, title) }));
  return [...columns.filter((column) => column.matches), ...columns.filter((column) => !column.matches)];
}

/** The planned homework the lesson log of `course` shows now, by path (homework-from-lesson-plan D3). */
function shownPlannedPaths(db, course, periods, at) {
  const layout = forecastLayout(db, course, loadPlan(db, course, periods), sittingsOf(db, course.id, at), viennaToday(at));
  return new Set([...(layout?.shown.values() ?? [])].flatMap(({ lesson }) => lesson.entries.filter((entry) => entry.plannedHomework).map((entry) => entry.plannedHomework.path)));
}

/**
 * "Belongs to an existing homework ..." (homework-due-element-and-matching
 * D6): gives the homework column `columnId` of `course`, which has no handout
 * file, the page `path` of a planned homework the lesson log shows. Its name
 * follows only when it followed already, its due date stays, and so does its
 * visible-from day when it had one. The planned homework is then no longer
 * shown. Refused for a column of another course or not a homework, one with a
 * handout, a closed year, and a path that is no planned homework shown.
 * Answers `{ answer: { columnId, name, path, dueDate }, restore }`; `restore`
 * takes the page off again while it is still the column's handout.
 */
export function matchHomework(db, course, periods, { path, columnId } = {}, { at = now() } = {}) {
  checkWritable(course, periods);
  const column = Number.isInteger(columnId) ? db.prepare("SELECT id, course_id, kind, name FROM assessment WHERE id = ?").get(columnId) : undefined;
  if (!column || column.course_id !== course.id || column.kind !== "homework") throw new NotFoundError("exam.errors.gradebook.noColumn", { id: String(columnId ?? "") });
  const before = db.prepare("SELECT path, visible_from FROM homework_handout WHERE assessment_id = ?").get(columnId);
  if (before?.path) throw new ConflictError("exam.errors.plan.matchHasHandout", { name: column.name });
  if (typeof path !== "string" || !shownPlannedPaths(db, course, periods, at).has(path)) throw new InvalidInputError("exam.errors.plan.notPlannedHomework", { path: String(path ?? "") });
  writing(db, () => setHomeworkHandout(db, columnId, path, at));
  const after = db.prepare("SELECT name, held_on FROM assessment WHERE id = ?").get(columnId);
  return {
    answer: { columnId, name: after.name, path, dueDate: after.held_on },
    restore() {
      writing(db, () => {
        const current = db.prepare("SELECT path FROM homework_handout WHERE assessment_id = ?").get(columnId);
        if (current?.path !== path) throw new ConflictError("exam.errors.undo.changed");
        if (before) db.prepare("UPDATE homework_handout SET path = NULL WHERE assessment_id = ?").run(columnId);
        else db.prepare("DELETE FROM homework_handout WHERE assessment_id = ?").run(columnId);
        db.prepare("UPDATE assessment SET name = ? WHERE id = ?").run(column.name, columnId);
        // Without its handout the homework has no hand-out day again (submission-window-by-dates D3).
        windowOnDatesChanged(db, columnId);
        reconcileTasks(db, course, periods);
      });
    },
  };
}
