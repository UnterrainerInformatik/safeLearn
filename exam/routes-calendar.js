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
import { calendarOf, checkAccess, fillHolidays, levelEntries, renameTimeOff, resolveTarget, timeOffEntry } from "./calendar.js";
import { courseLessons, currentYear, InvalidInputError, listCourses, NotFoundError, withMine } from "./classes.js";
import { regions } from "./holidays.js";
import { teacherShell } from "./bar.js";
import { createUndoStore, offerUndo, withTimeOff } from "./undo.js";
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
      lessons,
    };
  };

  api("get", "/calendar", async (req) => view(req, await level(req, targetOf(db, req.query))));

  // The one write (design D2): a level, a range of dates, optional period
  // bounds on a single date, `off` and a name. Answers the page's view.
  api("put", "/calendar", async (req, res) => {
    const resolved = await level(req, targetOf(db, req.query), { write: true });
    const input = req.body ?? {};
    const kind = resolved.level === "school" ? { kind: "year", id: resolved.year.id, admin: true } : { kind: resolved.level, id: resolved.level === "class" ? resolved.classId : resolved.courseId };
    offerUndo(undo, req, res, withTimeOff(db, resolved, input, periods), kind);
    return view(req, resolveTarget(db, targetOf(db, req.query)));
  });

  // An entry's name, saved as it changes (`exam-ui-conventions`).
  api("patch", "/time-off/:id", async (req) => {
    const { resolved } = timeOffEntry(db, idOf(req.params.id));
    checkAccess(resolved, await access(req), { write: true });
    if (typeof req.body?.label !== "string" && req.body?.label !== null) throw new InvalidInputError("exam.errors.calendar.label");
    return renameTimeOff(db, idOf(req.params.id), req.body.label);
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
        res.send(await teacherShell({ db, startPage, req, title: (t) => t("exam.pages.calendar"), context, kind: "calendar", params }));
      })
    );

  page("/calendar", async (req) => {
    const resolved = await level(req, targetOf(db, { year: req.query.year }));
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
