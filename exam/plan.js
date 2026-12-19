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
 */

import { asRefusal, ConflictError, courseLessons, inTransaction, InvalidInputError, NotFoundError, now, problemAt, validDate, viennaToday } from "./classes.js";
import { calendarEventsOf, datedLessons, resolveTarget } from "./calendar.js";
import { checkedNote, checkedPage, checkedText, pageView } from "./curriculum.js";
import { addDays } from "./holidays.js";
import { semesterOf } from "./grading.js";
import { viennaLocal, weekdayOf } from "./client/periods.js";
import { changedIndices, pull, push, rotate } from "./plan-moves.js";
import { getForecast, hasForecasts, layForecast, lineageOf } from "./forecast.js";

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

/** A stored entry as the plan shows it. */
function entryView(row) {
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
 * dated lessons by key with their entries' rows and held mark, the stored
 * rows by id, and the week notes by Monday.
 */
function loadPlan(db, course, periods, people = null) {
  const lessons = collapsedLessons(db, course, periods, course.year.startsOn, course.year.endsOn, people);
  const byKey = new Map(lessons.map((lesson) => [lesson.key, { ...lesson, rows: [], held: null }]));
  const rows = db.prepare("SELECT * FROM plan_entry WHERE course_id = ? ORDER BY date, period, position, id").all(course.id);
  const held = db.prepare("SELECT * FROM plan_held WHERE course_id = ?").all(course.id);
  for (const mark of held) {
    const lesson = byKey.get(keyOf(mark.date, mark.period));
    if (lesson) lesson.held = { username: mark.username, at: mark.marked_at };
  }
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

/** Whether a lesson is a slot: it takes place and was not held (design D4). */
const isSlot = (lesson) => !lesson.cancelled && !lesson.held;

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

/** The sittings of the course's tests, with the test's name and their window in Vienna time. */
function sittingsOf(db, courseId) {
  return db
    .prepare(
      `SELECT s.id, s.opens_at, s.closes_at, s.makeup, t.id AS test_id, t.name, t.kind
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
        date: open.date,
        href: `/exam/tests/${row.test_id}`,
      };
    });
}

/** The course's homework: `{ id, name, dueDate, handoutFrom }`, `handoutFrom` only with a handout. */
function homeworkOfCourse(db, courseId) {
  const withHandout = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'homework_handout'").get());
  const sql = withHandout
    ? `SELECT a.id, a.name, a.held_on, CASE WHEN h.path IS NOT NULL THEN h.visible_from END AS handout_from
       FROM assessment a LEFT JOIN homework_handout h ON h.assessment_id = a.id WHERE a.course_id = ? AND a.kind = 'homework' ORDER BY a.held_on, a.id`
    : "SELECT a.id, a.name, a.held_on, NULL AS handout_from FROM assessment a WHERE a.course_id = ? AND a.kind = 'homework' ORDER BY a.held_on, a.id";
  return db.prepare(sql).all(courseId).map((row) => ({ id: row.id, name: row.name, dueDate: row.held_on, handoutFrom: row.handout_from ?? null }));
}

/** Whether a sitting's window overlaps a lesson's clock times on its date. */
const overlaps = (sitting, lesson) => sitting.from < `${lesson.date}T${lesson.end}` && `${lesson.date}T${lesson.start}` < sitting.to;

/** The semester a date of `year` lies in. */
const semesterOfDate = (date, year) => (date >= year.summerStartsOn ? 2 : 1);

/**
 * The forecast laid onto the plan `model` (lesson-forecast design D2, D3), or
 * null for a course that chose none (several-lesson-plans D2):
 * `{ forecast, semesters, shown }`, `shown` mapping an open lesson's key to
 * `{ semester, lesson }`, the forecast lesson it shows. A lesson is open from
 * `today` on when it takes place, was not held, holds no entry and no sitting
 * of the course overlaps it.
 */
function forecastLayout(db, course, model, sittings, today) {
  if (!course.forecast || !hasForecasts(db)) return null;
  const forecast = getForecast(db, course.forecast.id);
  const open = { 1: [], 2: [] };
  for (const lesson of model.lessons) {
    if (lesson.date < today || lesson.cancelled || lesson.held || lesson.rows.length > 0) continue;
    if (sittings.some((sitting) => overlaps(sitting, lesson))) continue;
    open[semesterOfDate(lesson.date, course.year)].push(lesson.key);
  }
  const planEntries = [...model.rows.values()].filter((row) => row.period !== null).map((row) => ({ path: row.path, forecastEntryId: row.forecast_entry_id ?? null }));
  const semesters = layForecast(forecast, planEntries, open);
  const shown = new Map();
  for (const laid of semesters) for (const [key, lesson] of laid.shown) shown.set(key, { semester: laid.semester, lesson });
  return { forecast, semesters, shown };
}

/** A forecast entry as a lesson of the plan shows it: apart from its entries, named by `forecastEntryId`. */
function ghostView(entry) {
  const { id, ...rest } = entry;
  return { forecastEntryId: id, ...rest };
}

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
 * Whether a lesson of the plan is unprepared (lesson-forecast design D6): it
 * takes place, was not held, no sitting overlaps it, and it holds no entry or
 * an entry whose page no longer exists. Answers null or the reason: `nothing`,
 * `forecast-only` (no entry, but the forecast shows something there) or
 * `dead-page`. A text entry is enough; forecast entries are not. The window
 * of seven days is the caller's.
 */
export function unprepared(lesson) {
  if (!lesson || lesson.cancelled || lesson.held || (lesson.sittings?.length ?? 0) > 0) return null;
  if (lesson.entries.some((entry) => entry.kind === "page" && entry.dead)) return "dead-page";
  if (lesson.entries.length > 0) return null;
  return (lesson.forecast?.length ?? 0) > 0 ? "forecast-only" : "nothing";
}

/**
 * The plan of a course (design D3): `{ course, year, hasPeriods, today,
 * columns, weeks, orphans, next, curriculum, infoPage }`. A week is `{
 * monday, number, semester, notes, events, homework: { handedOut, due },
 * sittings, lessons }` - `events` those the course sees that touch the week
 * (`calendar-events`, design D8) - with `lessons` one per column, null where that column has no
 * dated lesson that week. A lesson is `{ date, period, start, end, title,
 * teachers, cancelled, cancelledBy, held, entries, sittings }`. `from` and
 * `to` limit the weeks and lessons answered; `at` is now.
 */
export function planOf(db, course, periods, { from = null, to = null, people = null, at = now() } = {}) {
  const local = viennaLocal(at);
  const today = local.date;
  const year = course.year;
  const base = {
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
  const columns = columnsOf(db, course, periods, people);
  const model = loadPlan(db, course, periods, people);
  const sittings = sittingsOf(db, course.id);
  const homework = homeworkOfCourse(db, course.id);
  const events = calendarEventsOf(db, { courseId: course.id }).map((event) => ({ level: event.level, kind: event.kind, label: event.label, fromDate: event.fromDate, toDate: event.toDate }));
  const layout = forecastLayout(db, course, model, sittings, today);
  const titleOf = (lesson) => lesson.titles.join(" / ");
  const placed = new Set();
  const lessonView = (lesson) => {
    const here = sittings.filter((sitting) => overlaps(sitting, lesson));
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
      held: lesson.held !== null,
      entries: lesson.rows.map(entryView),
      sittings: here,
      // The forecast this open lesson shows (lesson-forecast D3): never among `entries`.
      ...(ghost ? { forecast: ghost.lesson.entries.map(ghostView), forecastLesson: { semester: ghost.semester, number: ghost.lesson.number } } : {}),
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
      homework: {
        handedOut: homework.filter((item) => item.handoutFrom !== null && inWeek(item.handoutFrom)).map((item) => ({ ...item, href: homeworkHref(course, item) })),
        due: homework.filter((item) => inWeek(item.dueDate)).map((item) => ({ ...item, href: homeworkHref(course, item) })),
      },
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
    orphans: model.orphans.map((row) => ({ date: row.date, period: row.period, ...entryView(row) })),
    next: nextLesson ? { date: nextLesson.date, period: nextLesson.period } : null,
    deviation: layout ? deviationOf(layout, model, year, today) : null,
  };
}

/**
 * The lessons of a course that take place in its school year, per semester and
 * in order, for a lesson plan's page to date its lessons by (`lesson-forecast`,
 * planning-bricks D6): `{ course, curriculumId, year, now, semesters: [{
 * semester, lessons: [{ date, weekday, period, start, end }] }] }`. Cancelled
 * lessons are left out, so the n-th lesson of a semester is the n-th that
 * takes place. `at` is now.
 */
export function lessonDatesOf(db, course, periods, { people = null, at = now() } = {}) {
  const local = viennaLocal(at);
  const year = course.year;
  const semesters = [1, 2].map((semester) => ({ semester, lessons: [] }));
  for (const lesson of collapsedLessons(db, course, periods, year.startsOn, year.endsOn, people)) {
    if (lesson.cancelled) continue;
    semesters[semesterOfDate(lesson.date, year) - 1].lessons.push({ date: lesson.date, weekday: lesson.weekday, period: lesson.period, start: lesson.start, end: lesson.end });
  }
  return {
    course: { id: course.id, subject: course.subject, className: course.className },
    curriculumId: course.curriculum?.id ?? null,
    year: { id: year.id, name: year.name, closed: year.closed },
    now: { date: local.date, time: local.time },
    semesters,
  };
}

/** Where a teacher opens a homework: its column on the gradebook of its semester. */
function homeworkHref(course, item) {
  return `/exam/courses/${course.id}/gradebook?semester=${semesterOf(item.dueDate, course.year)}`;
}

/**
 * The plan as a student may see it (design D3): a new object of named fields
 * only, never the teacher's with fields taken out. `viewer` is `{ readable,
 * handoutLinks, makeups }`: the paths the student may read now (the corpus's
 * own permission check), the link to each homework's handout while it is
 * served, and the ids of the make-ups they are entered in.
 */
export function studentPlan(plan, viewer) {
  const readable = viewer.readable ?? new Set();
  const makeups = viewer.makeups ?? new Set();
  const links = viewer.handoutLinks ?? new Map();
  const sittingView = (sitting) => ({ name: sitting.name, opensAt: sitting.opensAt, closesAt: sitting.closesAt });
  const visibleSittings = (list) => list.filter((sitting) => !sitting.makeup || makeups.has(sitting.id)).map(sittingView);
  const entry = (item) => ({
    kind: item.kind,
    name: item.kind === "page" ? item.name : null,
    materialKind: item.kind === "page" ? item.materialKind : null,
    note: item.note,
    text: item.text,
    dead: item.kind === "page" ? item.dead : false,
    href: item.kind === "page" && !item.dead && readable.has(item.path) ? item.href : null,
    continued: item.continued,
  });
  const ghost = (item) => ({
    kind: item.kind,
    name: item.kind === "page" ? item.name : null,
    materialKind: item.kind === "page" ? item.materialKind : null,
    note: item.note,
    text: item.text,
    dead: item.kind === "page" ? item.dead : false,
    href: item.kind === "page" && !item.dead && readable.has(item.path) ? item.href : null,
  });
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
      homework: {
        handedOut: week.homework.handedOut.map((item) => ({ name: item.name, dueDate: item.dueDate, href: links.get(item.id) ?? null })),
        due: week.homework.due.map((item) => ({ name: item.name, dueDate: item.dueDate })),
      },
      sittings: visibleSittings(week.sittings),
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
              held: lesson.held,
              entries: lesson.entries.map(entry),
              sittings: visibleSittings(lesson.sittings),
              forecast: (lesson.forecast ?? []).map(ghost),
            }
      ),
    })),
    next: plan.next,
  };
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
    warning: soon && !course.year.closed && view ? unprepared(view) : null,
  };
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

/** Changes an entry's note (a page) or text (a text or a week's note). Answers it. */
export function updateEntry(db, course, periods, id, { note, text } = {}) {
  checkWritable(course, periods);
  const row = entryRow(db, course, id);
  const value = row.path !== null ? checkedNote(note ?? text, "exam.errors.plan.note") : checkedText(text ?? note, "exam.errors.plan.text");
  writing(db, () => db.prepare("UPDATE plan_entry SET text = ? WHERE id = ?").run(value, id));
  const updated = db.prepare("SELECT * FROM plan_entry WHERE id = ?").get(id);
  return row.period === null ? { id, text: updated.text } : entryView(updated);
}

/** Removes an entry or a week's note; the others of its lesson close up. */
export function removeEntry(db, course, periods, id) {
  checkWritable(course, periods);
  const row = entryRow(db, course, id);
  writing(db, () => {
    db.prepare("DELETE FROM plan_entry WHERE id = ?").run(id);
    const rest = db
      .prepare(`SELECT id FROM plan_entry WHERE course_id = ? AND date = ? AND period IS ? ORDER BY position, id`)
      .all(course.id, row.date, row.period)
      .map((other) => other.id);
    placeEntries(db, rest, row.date, row.period);
  });
  return { removed: id };
}

/** The slots of `model` in one column (`weekday`, `period`) or of all columns, in their order. */
function sequenceOf(model, column = null) {
  return model.lessons.filter((lesson) => isSlot(lesson) && (column === null || (lesson.weekday === column.weekday && lesson.period === column.period)));
}

/** Applies new contents to a sequence; answers the lessons whose content changed. */
function applyContents(db, sequence, before, after) {
  const changed = changedIndices(before, after);
  for (const index of changed) placeEntries(db, after[index], sequence[index].date, sequence[index].period);
  return changed.map((index) => ({ date: sequence[index].date, period: sequence[index].period }));
}

const contentsOf = (sequence) => sequence.map((lesson) => lesson.rows.map((row) => row.id));

/**
 * Moves by an intent (design D4): `entry` (`from: { id }`, `to: { date,
 * period, position }`), `lesson` (`from`, `to`: `{ date, period }`) or
 * `week` (`from`, `to`: `{ monday }`). One transaction; answers the lessons
 * whose content changed.
 */
export function movePlan(db, course, periods, { kind, from, to } = {}) {
  checkWritable(course, periods);
  const model = loadPlan(db, course, periods);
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
    return writing(db, () => applyContents(db, sequence, before, after));
  }
  if (kind === "week") {
    const [fromMonday, toMonday] = [from?.monday, to?.monday];
    validDate(fromMonday, "exam.errors.plan.week");
    validDate(toMonday, "exam.errors.plan.week");
    if (weekdayOf(fromMonday) !== 1 || weekdayOf(toMonday) !== 1) throw new InvalidInputError("exam.errors.plan.week");
    const columns = columnsOf(db, course, periods, null);
    return writing(db, () =>
      columns.flatMap((column) => {
        const sequence = sequenceOf(model, column);
        const at = (monday) => sequence.findIndex((lesson) => mondayOf(lesson.date) === monday);
        const [a, b] = [at(fromMonday), at(toMonday)];
        if (a < 0 || b < 0) return [];
        const before = contentsOf(sequence);
        return applyContents(db, sequence, before, rotate(before, a, b));
      })
    );
  }
  throw new InvalidInputError("exam.errors.plan.moveKind");
}

/**
 * Pushes or pulls back from a lesson on (`direction` `push` or `pull`) in
 * its column or across all columns (`scope` `column` or `all`). A cancelled
 * lesson that holds entries may be pushed from: it gives its entries on as
 * a source only. One transaction; answers the lessons whose content changed.
 */
export function shiftPlan(db, course, periods, { from, direction, scope = "column" } = {}) {
  checkWritable(course, periods);
  if (!["push", "pull"].includes(direction)) throw new InvalidInputError("exam.errors.plan.direction");
  if (!["column", "all"].includes(scope)) throw new InvalidInputError("exam.errors.plan.scope");
  const model = loadPlan(db, course, periods);
  const start = lessonOf(model, from?.date, from?.period);
  const slots = sequenceOf(model, scope === "column" ? start : null);
  let sequence;
  if (isSlot(start)) {
    sequence = slots.slice(slots.indexOf(start));
  } else if (direction === "push" && start.cancelled && start.rows.length > 0) {
    sequence = [start, ...slots.filter((lesson) => byLesson(lesson, start) > 0)];
  } else {
    throw new InvalidInputError("exam.errors.plan.notASlot");
  }
  const before = contentsOf(sequence);
  const after = direction === "push" ? push(before, 0) : pull(before, 0);
  return writing(db, () => applyContents(db, sequence, before, after));
}

/**
 * Takes over the forecast (lesson-forecast design D4): the forecast entries
 * the lesson `date`, `period` shows - with `upTo`, of every lesson that shows
 * some up to and including it - become entries of the plan, in their order
 * and with their notes, each naming the item it came from and the lineage key
 * of the forecast entry (several-lesson-plans D4): the original it was copied
 * from, else the entry itself.
 * Laid out anew here, so a stale page takes over what the lesson shows now.
 * Refused when that lesson shows no forecast entry. Answers `{ changed,
 * entries }`: the lessons that changed and the new entries `{ id,
 * forecastEntryId, date, period }`, `forecastEntryId` the id of the shown
 * entry it came from.
 */
export function takeOver(db, course, periods, { date, period, upTo = false } = {}, { at = now() } = {}) {
  checkWritable(course, periods);
  const model = loadPlan(db, course, periods);
  const target = lessonOf(model, date, period);
  const layout = forecastLayout(db, course, model, sittingsOf(db, course.id), viennaToday(at));
  const shown = layout?.shown.get(target.key);
  if (!shown || shown.lesson.entries.length === 0) throw new InvalidInputError("exam.errors.plan.noForecast");
  const lessons = upTo === true ? model.lessons.filter((lesson) => byLesson(lesson, target) <= 0 && (layout.shown.get(lesson.key)?.lesson.entries.length ?? 0) > 0) : [target];
  return writing(db, () => {
    const insert = db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, item_id, continued, forecast_entry_id) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)");
    const entries = [];
    for (const lesson of lessons) {
      layout.shown.get(lesson.key).lesson.entries.forEach((entry, position) => {
        const { lastInsertRowid } = insert.run(course.id, lesson.date, lesson.period, position, entry.kind === "page" ? entry.path : null, entry.kind === "page" ? entry.note : entry.text, entry.itemId, lineageOf(entry));
        entries.push({ id: Number(lastInsertRowid), forecastEntryId: entry.id, date: lesson.date, period: lesson.period });
      });
    }
    return { changed: lessons.map((lesson) => ({ date: lesson.date, period: lesson.period })), entries };
  });
}

/**
 * "Back to the forecast from here" (D4): removes the plan's entries of every
 * lesson from `date`, `period` to the end of the year that was not held, so
 * that the forecast shows there again; held lessons and the weeks' notes
 * stay. The lesson has to take place and not be held. With `count` nothing
 * is removed and the answer is `{ count }`, for the confirmation; else `{
 * count, changed }`.
 */
export function backToForecast(db, course, periods, { date, period, count = false } = {}) {
  checkWritable(course, periods);
  if (!course.forecast) throw new InvalidInputError("exam.errors.plan.forecastOff");
  const model = loadPlan(db, course, periods);
  const start = lessonOf(model, date, period);
  if (!isSlot(start)) throw new InvalidInputError("exam.errors.plan.notASlot");
  const lessons = model.lessons.filter((lesson) => byLesson(lesson, start) >= 0 && !lesson.held && lesson.rows.length > 0);
  const total = lessons.reduce((sum, lesson) => sum + lesson.rows.length, 0);
  if (count) return { count: total };
  return writing(db, () => {
    const remove = db.prepare("DELETE FROM plan_entry WHERE course_id = ? AND date = ? AND period = ?");
    for (const lesson of lessons) remove.run(course.id, lesson.date, lesson.period);
    return { count: total, changed: lessons.map((lesson) => ({ date: lesson.date, period: lesson.period })) };
  });
}

/** Marks a dated lesson that takes place, on a date not after today, as held, or takes the mark back. */
export function setHeld(db, course, periods, { date, period, held }, { username, at = now() } = {}) {
  checkWritable(course, periods);
  if (typeof held !== "boolean") throw new InvalidInputError("exam.errors.plan.held");
  const lesson = lessonOf(loadPlan(db, course, periods), date, period);
  if (held) {
    if (lesson.cancelled) throw new InvalidInputError("exam.errors.plan.heldCancelled");
    if (lesson.date > viennaToday(at)) throw new InvalidInputError("exam.errors.plan.heldFuture");
  }
  writing(db, () => {
    if (held) {
      db.prepare("INSERT OR IGNORE INTO plan_held (course_id, date, period, username, marked_at) VALUES (?, ?, ?, ?, ?)").run(course.id, lesson.date, lesson.period, username, at);
    } else {
      db.prepare("DELETE FROM plan_held WHERE course_id = ? AND date = ? AND period = ?").run(course.id, lesson.date, lesson.period);
    }
  });
  return { date: lesson.date, period: lesson.period, held };
}

/**
 * "Not finished" on an entry (design D4): its continuation - the same page
 * or text, marked continued, without a note - as the first entry of the next
 * slot taught by a teacher of the entry's lesson. Refused when there is
 * none. Answers the lesson it went to.
 */
export function continueEntry(db, course, periods, id) {
  checkWritable(course, periods);
  const row = entryRow(db, course, id);
  const model = loadPlan(db, course, periods);
  const lesson = model.byKey.get(keyOf(row.date, row.period));
  if (!lesson || lesson.cancelled) throw new InvalidInputError("exam.errors.plan.notASlot");
  const target = nextTaughtBy(model, lesson);
  if (!target) throw new InvalidInputError("exam.errors.plan.noNextLesson");
  return writing(db, () => {
    const newId = Number(
      db
        .prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, item_id, continued) VALUES (?, ?, ?, 0, ?, ?, ?, 1)")
        .run(course.id, target.date, target.period, row.path, row.path === null ? row.text : null, row.item_id).lastInsertRowid
    );
    placeEntries(db, [newId, ...target.rows.map((other) => other.id)], target.date, target.period);
    return { date: target.date, period: target.period };
  });
}

/** The next slot after `lesson` taught by one of its teachers, or undefined. */
function nextTaughtBy(model, lesson) {
  const teachers = new Set(lesson.teachers.map((teacher) => teacher.username));
  return model.lessons.find((other) => byLesson(other, lesson) > 0 && isSlot(other) && other.teachers.some((teacher) => teachers.has(teacher.username)));
}

/** Whether "Not finished" can be offered on the entries of lesson `date`, `period`: a later slot of one of its teachers. */
export function continuableLessons(db, course, periods) {
  if (periods.length === 0) return new Set();
  const model = loadPlan(db, course, periods);
  return new Set(model.lessons.filter((lesson) => !lesson.cancelled && nextTaughtBy(model, lesson)).map((lesson) => lesson.key));
}

/**
 * Writes lessons and weeks as MCP sends them (`set_lesson_log`, design D9):
 * each named lesson's entries replaced by the list, its held mark set when
 * given, each named week's notes replaced. All or nothing: every refused
 * part is a problem at its field. A cancelled lesson is accepted and named
 * in the answer `{ lessons, weeks, cancelled }`.
 */
export function setLessonPlan(db, course, periods, { lessons = [], weeks = [] } = {}, { username, at = now() } = {}) {
  checkWritable(course, periods);
  const model = loadPlan(db, course, periods);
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
  if (!Array.isArray(lessons)) problems.push(problemAt("lessons", "exam.errors.plan.entry"));
  if (!Array.isArray(weeks)) problems.push(problemAt("weeks", "exam.errors.plan.week"));
  const plannedLessons = (Array.isArray(lessons) ? lessons : []).map((input, index) => {
    const lesson = attempt(`lessons[${index}]`, () => lessonOf(model, input?.date, input?.period));
    const entries = Array.isArray(input?.entries)
      ? input.entries.map((entry, at) => {
          const checked = attempt(`lessons[${index}].entries[${at}]`, () => checkedEntry(db, entry));
          return checked && { ...checked, continued: entry?.continued === true };
        })
      : (problems.push(problemAt(`lessons[${index}].entries`, "exam.errors.plan.entry")), []);
    if (lesson && input?.held === true) {
      if (lesson.cancelled) problems.push(problemAt(`lessons[${index}].held`, "exam.errors.plan.heldCancelled"));
      else if (lesson.date > today) problems.push(problemAt(`lessons[${index}].held`, "exam.errors.plan.heldFuture"));
    }
    if (input?.held !== undefined && typeof input.held !== "boolean") problems.push(problemAt(`lessons[${index}].held`, "exam.errors.plan.held"));
    return { lesson, entries, held: input?.held };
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
  writing(db, () => {
    const insert = db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, text, item_id, continued) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
    for (const { lesson, entries, held } of plannedLessons) {
      db.prepare("DELETE FROM plan_entry WHERE course_id = ? AND date = ? AND period = ?").run(course.id, lesson.date, lesson.period);
      entries.forEach((entry, position) => insert.run(course.id, lesson.date, lesson.period, position, entry.path, entry.text, entry.itemId, entry.continued ? 1 : 0));
      if (held === true) db.prepare("INSERT OR IGNORE INTO plan_held (course_id, date, period, username, marked_at) VALUES (?, ?, ?, ?, ?)").run(course.id, lesson.date, lesson.period, username, at);
      if (held === false) db.prepare("DELETE FROM plan_held WHERE course_id = ? AND date = ? AND period = ?").run(course.id, lesson.date, lesson.period);
    }
    for (const { monday, notes } of plannedWeeks) {
      db.prepare("DELETE FROM plan_entry WHERE course_id = ? AND date = ? AND period IS NULL").run(course.id, monday);
      notes.forEach((text, position) => insert.run(course.id, monday, null, position, null, text, null, 0));
    }
  });
  return {
    lessons: plannedLessons.map(({ lesson }) => ({ date: lesson.date, period: lesson.period })),
    weeks: plannedWeeks.map(({ monday }) => monday),
    cancelled: plannedLessons.filter(({ lesson }) => lesson.cancelled).map(({ lesson }) => ({ date: lesson.date, period: lesson.period })),
  };
}
