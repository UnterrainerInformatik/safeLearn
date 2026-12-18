/**
 * The routes of the school calendar (`school-calendar`, design D5): the
 * three pages - a school year's, a class's and a course's - and their API.
 * Every one is a teacher's; a student and a teacher in student view are
 * refused (`gate.js`).
 *
 * Rights follow the level a call names: the school's level is read by every
 * teacher and changed by an admin; a class's or course's is read and changed
 * by whoever sees the class, and answered as not found for anyone else.
 */

import { actsAsAdmin, classScope, identityOf, requireTeacher, teacherPage } from "./gate.js";
import {
  calendarEvent,
  calendarEventsOf,
  calendarOf,
  checkAccess,
  checkedKind,
  checkedLabel,
  deleteEvent,
  fillHolidays,
  levelEntries,
  renameEvent,
  resolveTarget,
  setEvent,
  setTimeOffKind,
  renameTimeOff,
  timeOffEntry,
} from "./calendar.js";
import { courseLessons, currentYear, InvalidInputError, listCourses, NotFoundError, withMine } from "./classes.js";
import { regions } from "./holidays.js";
import { contextFromQuery, teacherShell } from "./bar.js";
import { createUndoStore, offerUndo, withEventChange, withTimeOff } from "./undo.js";
import { heldDirectory } from "./routes-classes.js";

/** A record id; anything but a positive integer names nothing. */
function idOf(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

/** The level a query names (`year`, `class` or `course`); the current year without any. */
function targetOf(db, query) {
  if (query.course !== undefined) return { courseId: idOf(query.course) };
  if (query.class !== undefined) return { classId: idOf(query.class) };
  if (query.year !== undefined) return { yearId: idOf(query.year) };
  const year = currentYear(db);
  if (!year) throw new NotFoundError("exam.errors.classes.noYear", { id: "" });
  return { yearId: year.id };
}

/**
 * Registers the calendar's routes. `periods` are the school's; `undo` the
 * module's one store; `directory` names the lessons' teachers.
 */
export function registerCalendarRoutes(router, { db, handle, startPage, periods = [], undo = createUndoStore(), directory = heldDirectory }) {
  const api = (method, path, fn) =>
    router[method](
      `/api${path}`,
      requireTeacher,
      handle(async (req, res) => {
        res.json(await fn(req, res));
      })
    );
  /** What a level's Undo checks: the year (an admin's) or the class or course. */
  const undoKind = (resolved) =>
    resolved.level === "school" ? { kind: "year", id: resolved.year.id, admin: true } : { kind: resolved.level, id: resolved.level === "class" ? resolved.classId : resolved.courseId };
  const access = async (req) => ({ scope: await classScope(db, req), admin: await actsAsAdmin(req) });

  /** The level a request names, refused as not found when its class is not the session's. */
  const level = async (req, target, { write = false } = {}) => {
    const resolved = resolveTarget(db, target);
    checkAccess(resolved, await access(req), { write });
    return resolved;
  };

  /**
   * What the page of a level draws: the level with its year, class and
   * course, the path of levels above it, whether the session may change it,
   * the time off it sees, and the lessons of its class or course for the week
   * view, each with its course.
   */
  const view = async (req, resolved) => {
    const { admin } = await access(req);
    const people = directory().people;
    const courses = resolved.level === "class" ? listCourses(db, resolved.classId) : resolved.level === "course" ? [resolved.course] : [];
    const lessons = courses.flatMap((course) =>
      withMine(courseLessons(db, course.id, periods, people), identityOf(req)).map((lesson) => ({ ...lesson, courseId: course.id, subject: course.subject }))
    );
    const className = resolved.level === "class" ? resolved.className : resolved.level === "course" ? resolved.course.className : null;
    const school = levelEntries(db, resolveTarget(db, { yearId: resolved.year.id }));
    return {
      level: resolved.level,
      year: resolved.year,
      classId: resolved.classId,
      className,
      courseId: resolved.courseId,
      subject: resolved.course?.subject ?? null,
      courses: courses.map((course) => ({ id: course.id, subject: course.subject })),
      canWrite: !resolved.year.closed && (resolved.level !== "school" || admin),
      admin,
      regions,
      filled: school.some((entry) => entry.code !== null),
      entries: calendarOf(db, resolved),
      events: calendarEventsOf(db, resolved),
      lessons,
    };
  };

  api("get", "/calendar", async (req) => view(req, await level(req, targetOf(db, req.query))));

  // The one write (design D2): a level, a range of dates, optional period
  // bounds on a single date, `off`, a name and a kind (the school's level
  // only; free without one). Answers the page's view.
  api("put", "/calendar", async (req, res) => {
    const resolved = await level(req, targetOf(db, req.query), { write: true });
    const input = req.body ?? {};
    offerUndo(undo, req, res, withTimeOff(db, resolved, input, periods), undoKind(resolved));
    return view(req, resolveTarget(db, targetOf(db, req.query)));
  });

  // Events (calendar-events design D3): a level, a range of whole days, a
  // kind, `on` and a name. Marks or clears that kind in the range on the
  // level, with Undo. Answers the page's view.
  api("put", "/calendar/events", async (req, res) => {
    const resolved = await level(req, targetOf(db, req.query), { write: true });
    const input = req.body ?? {};
    offerUndo(undo, req, res, withEventChange(db, resolved, () => setEvent(db, resolved, input)), undoKind(resolved));
    return view(req, resolveTarget(db, targetOf(db, req.query)));
  });

  // An event's name, saved as it changes (`exam-ui-conventions`).
  api("patch", "/calendar/events/:id", async (req) => {
    const id = idOf(req.params.id);
    const { resolved } = calendarEvent(db, id);
    checkAccess(resolved, await access(req), { write: true });
    const body = req.body ?? {};
    if (!("label" in body) || (typeof body.label !== "string" && body.label !== null)) throw new InvalidInputError("exam.errors.calendar.label");
    return renameEvent(db, id, body.label);
  });

  // Removing an event, with Undo. Answers its level's events.
  api("delete", "/calendar/events/:id", async (req, res) => {
    const id = idOf(req.params.id);
    const { resolved } = calendarEvent(db, id);
    checkAccess(resolved, await access(req), { write: true });
    return offerUndo(undo, req, res, withEventChange(db, resolved, () => deleteEvent(db, id)), undoKind(resolved));
  });

  // An entry's name and/or kind, saved as they change (`exam-ui-conventions`).
  // Both are checked before either is stored, so a refused kind stores no name.
  api("patch", "/time-off/:id", async (req) => {
    const id = idOf(req.params.id);
    const { resolved } = timeOffEntry(db, id);
    checkAccess(resolved, await access(req), { write: true });
    const body = req.body ?? {};
    const hasLabel = "label" in body;
    const hasKind = "kind" in body;
    if (!hasLabel && !hasKind) throw new InvalidInputError("exam.errors.calendar.label");
    if (hasLabel) {
      if (typeof body.label !== "string" && body.label !== null) throw new InvalidInputError("exam.errors.calendar.label");
      checkedLabel(body.label);
    }
    if (hasKind) {
      if (body.kind === null) throw new InvalidInputError("exam.errors.calendar.kind");
      checkedKind(body.kind, resolved);
    }
    let entry;
    if (hasLabel) entry = renameTimeOff(db, id, body.label);
    if (hasKind) entry = setTimeOffKind(db, id, body.kind);
    return entry;
  });

  // The federal state and filling in the holidays: an admin's (design D3).
  api("post", "/years/:id/holidays", async (req) => {
    const resolved = await level(req, { yearId: idOf(req.params.id) }, { write: true });
    const region = req.body && "region" in req.body ? req.body.region : undefined;
    fillHolidays(db, resolved.year.id, region);
    return view(req, resolveTarget(db, { yearId: resolved.year.id }));
  });

  // ------------------------------------------------------------------- pages

  const page = (path, element) =>
    router.get(
      path,
      teacherPage,
      handle(async (req, res) => {
        const { params, context } = await element(req);
        res.send(await teacherShell({ db, startPage, req, title: (t) => t("exam.pages.calendar"), context, kind: "calendar", params, current: "calendar" }));
      })
    );

  // The year's calendar. The bar's Misc list adds the class or course it has
  // chosen, which the bar keeps and the calendar does not narrow to
  // (planning-names-and-tabs D2); one outside the session's scope is refused.
  page("/calendar", async (req) => {
    const resolved = await level(req, targetOf(db, { year: req.query.year }));
    const kept = contextFromQuery(req.query);
    if (kept.courseId !== null || kept.classId !== null) {
      const named = await level(req, kept.courseId !== null ? { courseId: kept.courseId } : { classId: kept.classId });
      if (named.year.id === resolved.year.id) return { params: { year: String(resolved.year.id) }, context: { courseId: kept.courseId, classId: kept.classId } };
    }
    return { params: { year: String(resolved.year.id) }, context: { yearId: resolved.year.id } };
  });
  page("/classes/:id/calendar", async (req) => {
    const resolved = await level(req, { classId: idOf(req.params.id) });
    return { params: { class: String(resolved.classId) }, context: { classId: resolved.classId } };
  });
  page("/courses/:id/calendar", async (req) => {
    const resolved = await level(req, { courseId: idOf(req.params.id) });
    return { params: { course: String(resolved.courseId) }, context: { courseId: resolved.courseId } };
  });
}
