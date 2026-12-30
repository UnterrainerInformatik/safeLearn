/**
 * The tools of school years, classes, rosters and courses (`mcp-tools`,
 * `mcp-school-year-tools`). Each one over the service its browser route in
 * `routes-classes.js` calls, with that route's rights: classes, their
 * teachers, the year change's class step and closing a year are an admin's
 * (gate `admin`), everything else a teacher's within the classes they see.
 */

import { z } from "zod";

import {
  addToRoster,
  checkedLessons,
  courseLessonCells,
  closeYear,
  createClass,
  createCourse,
  createNextClass,
  createYear,
  currentYear,
  deleteClass,
  deleteCourse,
  deleteYear,
  enterTeacher,
  getClass,
  getCourse,
  inTransaction,
  InvalidInputError,
  listClasses,
  listClassTeachers,
  lessonTeacherChoices,
  listYears,
  nextYearProposal,
  normalizeClassName,
  problemAt,
  refreshNames,
  removeFromRoster,
  removeTeacher,
  renameClass,
  getYear,
  renameYear,
  setCourseLessons,
  updateYearDates,
  setCurrentYear,
  updateCourse,
  weightCategories,
  withMineCells,
} from "../classes.js";
import { calendarEventsOf, calendarOf, checkAccess, datedLessons, eventKinds, fillHolidays, levelEvents, resolveTarget, setEvent, setTimeOff } from "../calendar.js";
import { entryName, eventName, regionName } from "../client/calendar-names.js";
import { viennaLocal } from "../client/periods.js";
import { addDays, regions } from "../holidays.js";
import { i18nOf } from "../../i18n/server.js";
import { columnCounts, readScale } from "../gradebook.js";
import { listTests } from "../tests.js";
import { actsAsAdmin, classScope, identityOf } from "../gate.js";
import { rosterWithParticipations } from "../participants.js";
import { classCandidates, directoryClassNames, findPerson, isKnownTeacher, searchPeople } from "../roster-source.js";
import { resolveStudents } from "../routes-classes.js";
import { destroys, id, platformSchema, reads, withLessonPlanNames, writes } from "./shared.js";
import { platform } from "../submission-platform/index.js";
import { bindCourse, courseBinding, unbindCourse } from "../submissions.js";
import { nextLessonOf } from "../plan.js";

const usernames = (what) => z.array(z.string()).describe(`Usernames of ${what}, as the directory names them.`);
const date = (what) => z.string().describe(`${what}, YYYY-MM-DD.`);
const weights = z
  .record(z.string(), z.number())
  .optional()
  .describe("Whole percentages per category (onlineTests, manualTests, shortTests, presentations, projects, participation, homework), adding up to 100.");

/**
 * The usernames `add` of a roster change resolved against the directory, all
 * or nothing: while the directory is there, each has to be a student it
 * knows; a problem at `add[i]` for each one that is not. While it is not
 * there, an unknown username is taken as it is, as the roster editor takes it.
 */
function rosterAdditions(add, people) {
  if (people) {
    const problems = add.flatMap((username, index) => {
      const key = String(username ?? "").trim().toLowerCase();
      if (isKnownTeacher(people, key)) return [problemAt(`add[${index}]`, "exam.errors.classes.teacherOnRoster", { username: key })];
      if (!findPerson(people, key)) return [problemAt(`add[${index}]`, "exam.errors.classes.notADirectoryStudent", { username: key })];
      return [];
    });
    if (problems.length > 0) {
      const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.classes.rosterRefused", problems.length === 1 ? problems[0].params : { count: problems.length });
      error.problems = problems;
      throw error;
    }
  }
  return resolveStudents(add, people);
}

/** The level a call names: exactly one of `yearId`, `classId`, `courseId`. */
const levelSchema = {
  yearId: id("school year").optional().describe("The school's level of a school year."),
  classId: id("class").optional().describe("A class's level."),
  courseId: id("course").optional().describe("A course's level."),
};

export function schoolYearTools(db, { tool, seen, directory, periods = [] }) {
  const adapter = platform();
  /** The level a call names, with the request's rights (`school-calendar`, design D5); a class the teacher does not see is not found. */
  const calendarLevel = async (req, { yearId, classId, courseId }, write = false) => {
    const resolved = resolveTarget(db, { yearId, classId, courseId });
    checkAccess(resolved, { scope: await classScope(db, req), admin: await actsAsAdmin(req) }, { write });
    return resolved;
  };
  /** Entries as a tool answers them: each with its `name` in the caller's language. */
  const named = async (req, entries) => {
    const { t } = await i18nOf(req);
    return entries.map((entry) => ({ ...entry, name: entryName(entry, t) }));
  };
  /** Events as a tool answers them (`calendar-events`, design D9): level, dates, kind and the name in the caller's language. */
  const namedEvents = async (req, events) => {
    const { t } = await i18nOf(req);
    return events.map((event) => ({ level: event.level, fromDate: event.fromDate, toDate: event.toDate, kind: event.kind, name: eventName(event, t) }));
  };
  // A course with its lessons, each with its period's clock times: an assistant has no other way to learn them.
  const courseWithLessons = (req, courseId) => {
    const { people } = directory();
    const course = getCourse(db, courseId, { periods, people });
    // Each lesson once with its teachers (course-lesson-teachers D8), and whom a lesson may be given.
    const lessons = withMineCells(courseLessonCells(db, courseId, periods, people), identityOf(req)).map(({ weekday, period, ...lesson }) => {
      const { start, end } = periods.find((candidate) => candidate.n === period);
      return { weekday, period, start, end, ...lesson };
    });
    const classTeachers = lessonTeacherChoices(db, course.classId, people);
    // The caller's next lesson with what is planned in it (`lesson-plan`, design D8), as on the course's page.
    const next = nextLessonOf(db, course, identityOf(req), new Date().toISOString(), periods, directory().people);
    // Its running projects named as get_lesson_log names them (project-runs-in-lesson-log D5).
    const nextLesson = next && (({ running = [], ...lesson }) => ({ ...lesson, runningProjects: running.map((item) => ({ name: item.name, dueDate: item.dueDate })) }))(next);
    // The names a reader sees (planning-names-and-tabs D5): the chosen forecast is `lessonPlan`, the curriculum's `lessonPlans`.
    const { forecastId, ...rest } = course;
    return withLessonPlanNames({ ...rest, lessons, classTeachers, nextLesson });
  };
  return [
    // ------------------------------------------------------------ reading
    tool({
      name: "list_years",
      title: "List school years",
      description: "Lists every school year with its dates, whether it is the current one and whether it is closed.",
      inputSchema: {},
      annotations: reads,
      handler: () => ({ years: listYears(db), current: currentYear(db) }),
    }),
    tool({
      name: "list_classes",
      title: "List classes",
      description:
        "Lists the classes of a school year you see (the current one unless `yearId` names another), each with its roster count " +
        "and courses; for an admin also the teachers entered in each.",
      inputSchema: { yearId: id("school year").optional() },
      annotations: reads,
      handler: async ({ yearId }, req) => {
        const year = yearId ?? currentYear(db)?.id ?? null;
        if (year === null) return { year: null, classes: [] };
        return { year, classes: listClasses(db, year, await classScope(db, req), { teachers: await actsAsAdmin(req) }) };
      },
    }),
    tool({
      name: "get_class",
      title: "Get a class",
      description: "Returns a class with its roster (who left, who is a Matura candidate where), its teachers and its courses.",
      inputSchema: { classId: id("class") },
      annotations: reads,
      handler: async ({ classId }, req) => {
        const klass = getClass(db, await seen(req, "class", classId));
        return { ...klass, teachers: listClassTeachers(db, klass.id, directory().people), roster: rosterWithParticipations(db, klass) };
      },
    }),
    tool({
      name: "get_course",
      title: "Get a course",
      description:
        "Returns a course with its subject, language, weights, winter share, grading scale, its tests and its `lessons`: " +
        "when it is taught, every week, each lesson once - `weekday` (1 Monday to 5 Friday), `period` with its `start` and " +
        "`end` in Vienna time, its `teachers` (`username`, `name`), `mine` when you are among them, and `title`, the name it goes by " +
        "(`label`, or else the subject) - and `classTeachers`, the teachers of its class a lesson may be given. " +
        "`grade` is the grade (Schulstufe) the course works on - the leading digit of its class's name, 1 to 9 - or null for a class without one, which works on the whole curriculum. " +
        "`curriculum` is the curriculum it uses (`{ id, name, lessonPlans }`, `lessonPlans` the lesson plans of the course's grade to choose from, `id`, `name` and `grade`; read " +
        "it with get_curriculum, with `grade` for what the course works on, and a lesson plan with get_lesson_plan), `lessonPlan` the lesson plan it chose (`{ id, name, grade }`, " +
        "shown behind its lesson log) or null, `infoPage` the corpus " +
        "page its students see below their lesson log (`path`, `dead`, `classReadable`), and `nextLesson` your next lesson in it " +
        "that takes place, with its `entries` from the lesson log, or the `lessonPlan` entries it shows - null when you teach none in it." +
        (adapter ? ` \`binding\` is the ${adapter.label} classroom it is bound to (\`org\`, \`classroom\`), null when unbound.` : ""),
      inputSchema: { courseId: id("course") },
      annotations: reads,
      handler: async ({ courseId }, req) => {
        const course = await seen(req, "course", courseId);
        const tests = listTests(db, { courseId: course }, await classScope(db, req)).groups[0]?.tests ?? [];
        return {
          ...courseWithLessons(req, course),
          categories: weightCategories,
          columnCounts: columnCounts(db, course),
          scale: readScale(db, course),
          tests: tests.map(({ id: testId, name, kind }) => ({ id: testId, name, kind })),
          ...(adapter ? { binding: courseBinding(db, course) } : {}),
        };
      },
    }),
    tool({
      name: "list_courses",
      title: "List courses",
      description:
        "Lists the courses (class and subject) of a school year whose classes you see - the current year unless `yearId` names " +
        "another - and every school year.",
      inputSchema: { yearId: id("school year").optional() },
      annotations: reads,
      handler: async ({ yearId }, req) => {
        const listed = listTests(db, { yearId: yearId ?? null }, await classScope(db, req));
        return {
          years: listYears(db),
          year: listed.year,
          courses: listed.groups.map(({ tests, offlineKinds, ...course }) => course),
        };
      },
    }),
    tool({
      name: "search_directory",
      title: "Search the directory",
      description:
        "Searches the directory as the class checklist does: with `className` the students the directory lists in that class, " +
        "with `query` (2 characters or more) students by name or username, with neither the class names it knows. `state` " +
        "says whether the directory is available.",
      inputSchema: {
        className: z.string().optional().describe("A class name such as 5AHIF."),
        query: z.string().optional().describe("Part of a name or username."),
      },
      annotations: reads,
      handler: ({ className, query }) => {
        const { people, state } = directory();
        if (className) return { state, ...classCandidates(people, normalizeClassName(className)) };
        if (query) return { state, ...searchPeople(people, query) };
        return { state, ...directoryClassNames(people) };
      },
    }),

    // ------------------------------------------------------------ the calendar
    tool({
      name: "get_calendar",
      title: "Get the school calendar",
      description:
        "Returns the time off of a school year's school level, a class or a course - name exactly one of `yearId`, `classId`, " +
        "`courseId`: every public holiday, school holiday and free day that level sees, each with its `level` (school, class, " +
        "course), `fromDate`, `toDate`, `fromPeriod`/`toPeriod` when it covers only some periods of a single date (null at an " +
        "open end), `kind` (holiday, vacation, free) and `name`. For a class or a course also `lessons`: each dated lesson from " +
        "`from` to `to` (default today and the 27 days after, at most 366 days) with its `date`, `period`, `start` and `end` in " +
        "Vienna time, course, teacher, `title` and `cancelled` with the entry that cancels it in `cancelledBy`. Also `events`: " +
        "the dates that matter for planning but cancel no lesson, each with its `level`, `fromDate`, `toDate`, `kind` " +
        "(matura-written, matura-oral, grade-deadline, other) and `name`. Read it before you propose a date for a test: a " +
        "cancelled lesson is no lesson, and a test after the grade deadline of its semester counts too late.",
      inputSchema: { ...levelSchema, from: date("The first date of the lessons").optional(), to: date("The last date of the lessons").optional() },
      annotations: reads,
      handler: async ({ from, to, ...level }, req) => {
        const resolved = await calendarLevel(req, level);
        const { t } = await i18nOf(req);
        const answer = {
          level: resolved.level,
          year: resolved.year,
          region: resolved.year.region ? { code: resolved.year.region, name: regionName(resolved.year.region, t) } : null,
          entries: await named(req, calendarOf(db, resolved)),
          events: await namedEvents(req, calendarEventsOf(db, resolved)),
        };
        if (resolved.level === "school") return answer;
        const first = from ?? viennaLocal(new Date()).date;
        const last = to ?? addDays(first, 27);
        const lessons = datedLessons(db, resolved, first, last, periods, directory().people).map(({ cancelledBy, ...lesson }) => ({
          ...lesson,
          cancelledBy: cancelledBy ? { ...cancelledBy, name: entryName(cancelledBy, t) } : null,
        }));
        return { ...answer, from: first, to: last, lessons };
      },
    }),
    tool({
      name: "set_time_off",
      title: "Mark time off or clear it",
      description:
        "Marks a range of dates off (`off: true`) or makes it school days again (`off: false`) on one level - exactly one of " +
        "`yearId` (the school's level, admins only), `classId` or `courseId`. `fromPeriod` and `toPeriod` limit it to periods of a " +
        "single date (from period 5 on: `fromPeriod: 5`). What a higher level has off stays off; clearing touches only this level. " +
        "`label` names what is marked, e.g. Ski course. `kind` (holiday, vacation or free; free without it) is for the school's level " +
        "only: an admin enters a school-autonomous day as vacation; a class or a course only takes free. " +
        "The same call twice changes nothing. Returns the level's entries after the call.",
      inputSchema: {
        ...levelSchema,
        from: date("The first date"),
        to: date("The last date").optional(),
        fromPeriod: z.number().int().nullable().optional().describe("The first period, on a single date only."),
        toPeriod: z.number().int().nullable().optional().describe("The last period, on a single date only."),
        off: z.boolean().describe("true marks the range off, false makes it school days again."),
        label: z.string().nullable().optional().describe("The name of what is marked, 60 characters at most."),
        kind: z.enum(["holiday", "vacation", "free"]).optional().describe("The kind of what is marked, free without one; anything but free on the school's level only."),
      },
      annotations: writes,
      handler: async ({ yearId, classId, courseId, ...input }, req) => {
        const resolved = await calendarLevel(req, { yearId, classId, courseId }, true);
        return { level: resolved.level, entries: await named(req, setTimeOff(db, resolved, input, periods)) };
      },
    }),
    tool({
      name: "set_event",
      title: "Mark an event in the calendar or clear it",
      description:
        "Marks a range of whole days with a kind of event (`on: true`) or clears that kind in the range (`on: false`) on one " +
        "level - exactly one of `yearId` (the school's level, admins only), `classId` or `courseId`. Kinds: matura-written, " +
        "matura-oral, grade-deadline (a single date only) and other. An event cancels no lesson and leaves time off and other " +
        "kinds alone; clearing touches only this kind on this level. `label` names it, e.g. Open day; without one it reads as " +
        "its kind. The same call twice changes nothing. Returns the level's events after the call.",
      inputSchema: {
        ...levelSchema,
        from: date("The first date"),
        to: date("The last date").optional(),
        kind: z.enum(eventKinds).describe("The kind of event."),
        on: z.boolean().describe("true marks the range with the kind, false clears the kind in it."),
        label: z.string().nullable().optional().describe("The name of the event, 60 characters at most."),
      },
      annotations: writes,
      handler: async ({ yearId, classId, courseId, ...input }, req) => {
        const resolved = await calendarLevel(req, { yearId, classId, courseId }, true);
        setEvent(db, resolved, input);
        return { level: resolved.level, events: await namedEvents(req, levelEvents(db, resolved)) };
      },
    }),
    tool({
      name: "fill_holidays",
      title: "Fill in a school year's holidays",
      gate: "admin",
      description:
        "Admins only. Sets a school year's federal state - one of " +
        regions.join(", ") +
        " - when `region` is given, and fills in the public holidays and the school holidays the law gives for it (with no federal " +
        "state the public holidays only). What is filled in already stays; nothing is filled in twice. Returns the school's entries.",
      inputSchema: {
        yearId: id("school year"),
        region: z.enum(regions).nullable().optional().describe("The federal state; null for none."),
      },
      annotations: writes,
      handler: async ({ yearId, region }, req) => {
        await calendarLevel(req, { yearId }, true);
        return { level: "school", entries: await named(req, fillHolidays(db, yearId, region)) };
      },
    }),

    // ------------------------------------------------------------ school years
    tool({
      name: "create_year",
      title: "Create a school year",
      description: "Creates a school year, named like 2027/28, with its start, the start of its summer semester and its end.",
      inputSchema: { name: z.string(), startsOn: date("The first day"), summerStartsOn: date("The summer semester's first day"), endsOn: date("The last day") },
      annotations: writes,
      handler: (input) => createYear(db, input),
    }),
    tool({
      name: "update_year",
      title: "Rename a school year or correct its dates",
      description:
        "Renames a school year and/or corrects its dates: the first day (startsOn), the summer semester's first day (summerStartsOn) " +
        "and the last day (endsOn), each YYYY-MM-DD and in that order; what is left out stays. A closed year cannot be changed. " +
        "Everything counted by semester follows the new dates (gradebook columns, sittings, projects, semester grades proposed, lesson logs, lesson plans' dates). " +
        "When gradebook columns, sittings or projects would change their semester, nothing is saved unless confirm is true: the answer " +
        "then says saved: false and how many of each would move - tell the teacher and ask before calling again with confirm. " +
        "A first or last day that would leave a gradebook column, sitting, project, lesson log entry or event outside the year is refused, naming them. " +
        "The school's days off outside the new dates go; the holidays of days the year gains are filled in.",
      inputSchema: {
        yearId: id("school year"),
        name: z.string().optional(),
        startsOn: z.string().optional(),
        summerStartsOn: z.string().optional(),
        endsOn: z.string().optional(),
        confirm: z.boolean().optional(),
      },
      annotations: writes,
      handler: ({ yearId, name, startsOn, summerStartsOn, endsOn, confirm }) => {
        const withDates = [startsOn, summerStartsOn, endsOn].some((value) => value !== undefined);
        if (name === undefined && !withDates) return getYear(db, yearId);
        const dates = withDates ? updateYearDates(db, yearId, { startsOn, summerStartsOn, endsOn }, { confirm: confirm === true }) : null;
        if (dates && !dates.saved) return dates;
        const year = name !== undefined ? renameYear(db, yearId, { name }) : dates.year;
        return dates ? { ...dates, year } : year;
      },
    }),
    tool({
      name: "set_current_year",
      title: "Make a school year the current one",
      description: "Makes a school year the current one: the year every page and list starts with.",
      inputSchema: { yearId: id("school year") },
      annotations: writes,
      handler: ({ yearId }) => setCurrentYear(db, yearId),
    }),
    tool({
      name: "delete_year",
      title: "Delete a school year",
      description: "Deletes a school year without classes that is not the current one. This cannot be undone.",
      inputSchema: { yearId: id("school year") },
      annotations: destroys,
      handler: ({ yearId }) => deleteYear(db, yearId),
    }),
    tool({
      name: "close_year",
      title: "Close a school year",
      gate: "admin",
      description:
        "Admins only. Closes a school year for good once its end date has passed and another year is current: from then on " +
        "nothing in it can be changed by anyone, and it is never opened again. This cannot be undone - ask first.",
      inputSchema: { yearId: id("school year") },
      annotations: destroys,
      handler: ({ yearId }) => closeYear(db, yearId),
    }),

    // ------------------------------------------------------------ classes (admin)
    tool({
      name: "create_class",
      title: "Create a class",
      gate: "admin",
      description: "Admins only. Creates a class in a school year, with the students and teachers given by username.",
      inputSchema: {
        yearId: id("school year"),
        name: z.string().describe("Such as 5AHIF."),
        students: usernames("the students").optional(),
        teachers: usernames("the teachers").optional(),
      },
      annotations: writes,
      handler: ({ yearId, name, students, teachers }) => {
        const { people } = directory();
        return createClass(db, yearId, { name, students: resolveStudents(students ?? [], people), teachers: teachers ?? [], directory: people });
      },
    }),
    tool({
      name: "rename_class",
      title: "Rename a class",
      gate: "admin",
      description: "Admins only. Renames a class.",
      inputSchema: { classId: id("class"), name: z.string() },
      annotations: writes,
      handler: async ({ classId, name }, req) => renameClass(db, await seen(req, "class", classId), { name }),
    }),
    tool({
      name: "delete_class",
      title: "Delete a class",
      gate: "admin",
      description: "Admins only. Deletes a class without courses, with its roster. This cannot be undone.",
      inputSchema: { classId: id("class") },
      annotations: destroys,
      handler: async ({ classId }, req) => deleteClass(db, await seen(req, "class", classId)),
    }),
    tool({
      name: "set_class_teachers",
      title: "Enter or remove a class's teachers",
      gate: "admin",
      description: "Admins only. Enters the directory teachers `add` in a class and removes `remove`, all or nothing; returns the class's teachers.",
      inputSchema: { classId: id("class"), add: usernames("teachers to enter").optional(), remove: usernames("teachers to remove").optional() },
      annotations: writes,
      handler: async ({ classId, add, remove }, req) => {
        const klass = await seen(req, "class", classId);
        const { people } = directory();
        inTransaction(db, () => {
          for (const username of add ?? []) enterTeacher(db, klass, username, people);
          for (const username of remove ?? []) removeTeacher(db, klass, username, people);
        });
        return listClassTeachers(db, klass, people);
      },
    }),
    tool({
      name: "propose_next_classes",
      title: "Propose the next year's classes",
      gate: "admin",
      description:
        "Admins only. For the school year `yearId`, what each class of the year before moves up to: the proposed name, last " +
        "year's roster and teachers, the directory's students of the new class, and the courses that can be copied.",
      inputSchema: { yearId: id("school year") },
      annotations: reads,
      handler: ({ yearId }) => {
        const { people, state } = directory();
        return { state, ...nextYearProposal(db, yearId, people) };
      },
    }),
    tool({
      name: "create_next_class",
      title: "Create a next-year class",
      gate: "admin",
      description:
        "Admins only. Creates a class of the school year `yearId` from the class `from` of the year before, with the students and " +
        "teachers chosen and copies of the courses chosen (subject, language, weights, winter share and grading scale).",
      inputSchema: {
        yearId: id("school year"),
        from: id("previous year's class"),
        students: usernames("the students").optional(),
        teachers: usernames("the teachers").optional(),
        courses: z.array(z.number().int().positive()).optional().describe("Ids of the old class's courses to copy."),
      },
      annotations: writes,
      handler: ({ yearId, from, students, teachers, courses }) => {
        const { people } = directory();
        return createNextClass(db, yearId, {
          from,
          students: resolveStudents(students ?? [], people),
          teachers: teachers ?? [],
          directory: people,
          courseIds: courses ?? [],
        });
      },
    }),

    // ------------------------------------------------------------ rosters
    tool({
      name: "update_roster",
      title: "Change a class's roster",
      description:
        "Adds the directory students `add` to a class's roster and takes `remove` off it, all or nothing: one username that is no " +
        "directory student, is on the roster already or is not on it refuses the whole change. A removed student is kept as " +
        "having left, with everything recorded for them.",
      inputSchema: { classId: id("class"), add: usernames("students to add").optional(), remove: usernames("students to take off").optional() },
      annotations: writes,
      handler: async ({ classId, add, remove }, req) => {
        const klass = await seen(req, "class", classId);
        const students = rosterAdditions(add ?? [], directory().people);
        inTransaction(db, () => {
          for (const student of students) addToRoster(db, klass, student);
          for (const username of remove ?? []) removeFromRoster(db, klass, username);
        });
        return getClass(db, klass);
      },
    }),
    tool({
      name: "refresh_names",
      title: "Refresh a roster's names",
      description: "Takes the names of a class's roster afresh from the directory. Never changes who is on it.",
      inputSchema: { classId: id("class") },
      annotations: writes,
      handler: async ({ classId }, req) => {
        const klass = await seen(req, "class", classId);
        const { people, state } = directory();
        if (!people) return { state, refreshed: 0, roster: getClass(db, klass).roster };
        return { state, refreshed: refreshNames(db, klass, people), roster: getClass(db, klass).roster };
      },
    }),

    // ------------------------------------------------------------ courses
    tool({
      name: "create_course",
      title: "Create a course",
      description:
        "Creates a course in a class: `subject`, `language` (de or en), the config sheet's `weights` and `winterShare` (whole " +
        "percent). A new course starts with the default grading scale 88/75/63/50.",
      inputSchema: {
        classId: id("class"),
        subject: z.string().describe("Such as WMC."),
        language: z.enum(["de", "en"]).optional(),
        weights,
        winterShare: z.number().int().optional().describe("The winter semester's share in the year grade, 0 to 100."),
      },
      annotations: writes,
      handler: async ({ classId, ...input }, req) => {
        const { forecastId, ...course } = createCourse(db, await seen(req, "class", classId), input);
        return withLessonPlanNames(course);
      },
    }),
    tool({
      name: "update_course",
      title: "Change a course",
      description:
        "Changes a course's subject, language, weights, winter share or its lessons; what is left out stays. Proposals " +
        "follow at once. `lessons` is all lessons of this course, whoever teaches them - not only yours: it replaces them, a lesson " +
        "left out is removed, an empty list removes every one. Read them with get_course first and send the whole set. `teachers` " +
        "of a lesson are usernames from `classTeachers` of get_course; without it a lesson keeps its teachers, and a new one gets " +
        "you - refused when you are not entered in the class. `curriculumId` chooses the curriculum the course's lesson " +
        "log is filled from, `infoPage` a corpus page shown to its students below their lesson log; null removes either, and neither " +
        "changes the lesson log. `lessonPlanId` chooses one of the curriculum's lesson plans of the course's grade (list_lesson_plans; one of another grade is refused), shown behind the lesson " +
        "log in its lessons not yet planned, or none with null; it changes no entry. A lesson plan of another curriculum is refused, and " +
        "a new `curriculumId` clears the choice unless `lessonPlanId` names one of the new curriculum's." +
        (adapter
          ? ` \`binding\` binds it to a ${adapter.label} classroom (\`{ org, classroom }\`), checked first: a classroom the instance ` +
            "cannot read is refused naming the field, and the old binding stays. `binding: null` removes it; assignments already " +
            "created keep their classroom and link."
          : ""),
      inputSchema: platformSchema(adapter, {
        courseId: id("course"),
        subject: z.string().optional(),
        language: z.enum(["de", "en"]).optional(),
        weights,
        winterShare: z.number().int().optional(),
        curriculumId: z.number().int().positive().nullable().optional().describe("The curriculum the course uses, from list_curricula; null for none."),
        infoPage: z.string().nullable().optional().describe("The corpus path of the course's info page, e.g. WMC 4/Beurteilung.md; null for none."),
        lessonPlanId: z.number().int().positive().nullable().optional().describe("The lesson plan of the course's curriculum the lesson log shows, from list_lesson_plans; null for none."),
        lessons: z
          .array(
            z.object({
              weekday: z.number().int().describe("1 Monday to 5 Friday."),
              period: z.number().int().describe("The number of one of the school's periods."),
              label: z.string().nullable().optional().describe("What the timetable calls the lesson when not by the course's subject, e.g. POSE; 40 characters at most."),
              teachers: z
                .array(z.string())
                .min(1)
                .optional()
                .describe("Usernames of the lesson's teachers, from classTeachers of get_course; left out, the lesson keeps its teachers, or a new one gets you."),
            })
          )
          .optional()
          .describe("All lessons of this course, whoever teaches them, repeated every week; a lesson left out is removed."),
        ...(adapter
          ? { binding: z.object({ org: z.string().describe("The GitHub org, e.g. 2627-WMC."), classroom: z.string().describe("The classroom's short name, e.g. 4ahif.") }).nullable().optional() }
          : {}),
      }),
      annotations: writes,
      handler: async ({ courseId, binding, lessons, lessonPlanId, ...input }, req) => {
        const course = await seen(req, "course", courseId);
        // Refused lessons change nothing, the binding included.
        if (lessons !== undefined) checkedLessons(lessons, periods, { db, courseId: course, caller: identityOf(req) });
        // The binding first: its check may refuse, and then nothing else changes either.
        if (binding === null) unbindCourse(db, course);
        else if (binding !== undefined) await bindCourse(db, course, binding);
        inTransaction(db, () => {
          updateCourse(db, course, { ...input, forecastId: lessonPlanId });
          if (lessons !== undefined) setCourseLessons(db, course, lessons, periods, { caller: identityOf(req) });
        });
        const updated = courseWithLessons(req, course);
        return adapter ? { ...updated, binding: courseBinding(db, course) } : updated;
      },
    }),
    tool({
      name: "delete_course",
      title: "Delete a course",
      description: "Deletes a course nothing depends on - no gradebook column, result, semester grade or test. This cannot be undone.",
      inputSchema: { courseId: id("course") },
      annotations: destroys,
      handler: async ({ courseId }, req) => deleteCourse(db, await seen(req, "course", courseId)),
    }),
  ];
}
