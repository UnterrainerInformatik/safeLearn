/**
 * The routes of curricula and lesson plans (`curriculum`, `lesson-plan`,
 * curriculum-and-lesson-plan design D5, D7): the curricula's pages and API
 * for every teacher, a course's plan for whoever sees its class, and the
 * students' page of the plan of each of their courses with the course's info
 * page below it.
 *
 * A removal, a drag, a shift and "Not finished" offer Undo (`undo.js`): a
 * curriculum's under the record kind `curriculum`, which every teacher sees,
 * a plan's under its course. Field edits offer none, as elsewhere.
 *
 * A curriculum's forecasts (`lesson-forecast`, lesson-forecast design D5,
 * several-lesson-plans D3) have their page and API by the forecast's id, for
 * every teacher; taking the forecast over and going back to it are writes of
 * the plan (D4). Choosing a forecast for a course along with a copy is a
 * write of that course, in its class's scope.
 */

import {
  addCompetence,
  addLegalCompetence,
  curriculumOfCompetence,
  curriculumOfLegalCompetence,
  moveCompetence,
  removeCompetence,
  setBlockCompetences,
  setCover,
  moveLegalCompetence,
  setTick,
  updateCompetence,
  updateLegalCompetence,
} from "./competences.js";
import { asRefusal, cohortOf, ConflictError, currentYear, ForbiddenError, getCourse, inTransaction, InvalidInputError, NotFoundError, updateCourse, visibleRecord } from "./classes.js";
import { setLineItemUse } from "./class-curriculum.js";
import { effectiveLine, lineRow, mayChangeClass, mayChangeLine, requireLineChange, withLineChange } from "./lines.js";
import { entryOfClass } from "./regulations.js";
import {
  addBlock,
  addItems,
  blockOf,
  createCurriculum,
  curriculumOfBlock,
  curriculumOfItem,
  deleteCurriculum,
  getCurriculum,
  listCurricula,
  moveBlock,
  moveItem,
  removeBlock,
  removeItem,
  renameBlock,
  renameCurriculum,
  requireBlockChange,
  setBlockOffered,
  setItemOffered,
  setPlanned,
  setTestRequired,
  stoppersOf,
  subjectOf,
  takersOf,
  updateItem,
} from "./curriculum.js";
import {
  addEntry,
  createFromPanel,
  createSlideTest,
  createWaiting,
  skipPlanned,
  addWeekNote,
  backToForecast,
  continuableLessons,
  continueEntry,
  movePlan,
  pagesOfPlan,
  lessonDatesOf,
  openAtOf,
  planOf,
  removeEntry,
  markLessonHeld,
  setEntryHeld,
  handoutTasksOfPlan,
  shiftPlan,
  sittingMoveTimes,
  studentPlan,
  followDueOfForecast,
  homeworkWithoutHandout,
  matchHomework,
  takeOver,
  updateEntry,
} from "./plan.js";
import {
  addForecastEntry,
  addForecastLesson,
  copyForecast,
  createForecast,
  deleteForecast,
  forecastOfEntry,
  forecastOfLesson,
  coursesChoosing,
  forecastsOfCurriculum,
  getForecast,
  moveForecast,
  removeForecastEntry,
  removeForecastLesson,
  shiftForecast,
  updateForecast,
  updateForecastEntry,
} from "./forecast.js";
import { actsAsAdmin, actsAsTeacher, classScope, identityOf, requireAdmin, requireTeacher, teacherPage } from "./gate.js";
import { contextFromQuery, moduleCrumbs, myCrumbs, teacherShell } from "./bar.js";
import { corpusFiles, readableByClassAt } from "./handout.js";
import { guidePage, guideTabs, lessonGuideCourses, onRoster } from "./guide.js";
import { getHomeworkHandout, servableHomeworkHandout } from "./homework.js";
import { updateSittingAnnounced } from "./actions.js";
import { servableProjectHandout } from "./projects.js";
import { startPlannedAssignments } from "./submissions.js";
import { notifySittings } from "./live.js";
import { confirmPlanned } from "./planned.js";
import { doneEarlierView, setDoneEarlier, setNotDone, withMarksChange, proposedUnits } from "./planned-setup.js";
import { markSeen, openVisit, recorded, visitOf } from "./planning-marks.js";
import { listProgrammes } from "./programmes.js";
import { createUndoStore, offerUndo, withCurriculumChange, withForecastChange, withoutLegalCompetence, withPlanChange } from "./undo.js";
import { heldDirectory } from "./routes-classes.js";
import { embedPlaceholder, mdFilesDirStructure, resolveFileVisibility, wrapInPage } from "../obsidian.js";
import { i18nOf } from "../i18n/server.js";

/** A record id; anything but a positive integer names nothing. */
function idOf(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

function escapeHtml(text) {
  return String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** An optional `YYYY-MM-DD` of a query, or null. */
const dateQuery = (value) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

/**
 * The course `courseId` for `username` as a student: a course of a class
 * whose roster holds them, in a school year that is not closed; not found
 * otherwise, for a teacher too.
 */
export function studentCourse(db, username, courseId) {
  const row = db
    .prepare(
      `SELECT k.id FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id
       JOIN roster_entry r ON r.class_id = c.id AND r.username = ? AND r.left_at IS NULL
       WHERE k.id = ? AND y.closed_at IS NULL`
    )
    .get(String(username ?? "").toLowerCase(), courseId);
  if (!row) throw new NotFoundError("exam.errors.classes.noCourse", { id: courseId });
  return getCourse(db, row.id);
}

/**
 * The courses of `username`'s classes in open years that have lessons, for
 * the links on `/exam/my`: `{ id, subject, className }`. None without periods.
 */
export function myPlanCourses(db, username, periods) {
  if (periods.length === 0 || !db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'plan_entry'").get()) return [];
  const configured = periods.map((period) => period.n);
  return db
    .prepare(
      `SELECT DISTINCT k.id, k.subject, c.name AS className FROM course k JOIN class c ON c.id = k.class_id
       JOIN school_year y ON y.id = c.school_year_id
       JOIN roster_entry r ON r.class_id = c.id AND r.username = ? AND r.left_at IS NULL
       JOIN course_lesson l ON l.course_id = k.id AND l.period IN (${configured.map(() => "?").join(", ")})
       WHERE y.closed_at IS NULL ORDER BY y.starts_on, c.name COLLATE NOCASE, k.subject COLLATE NOCASE`
    )
    .all(String(username ?? "").toLowerCase(), ...configured)
    .map((row) => ({ ...row }));
}

/** Whether the corpus's own permission check lets this request read the page `corpusPath`. */
async function mayRead(req, corpusPath) {
  const file = Object.hasOwn(mdFilesDirStructure, corpusPath) ? mdFilesDirStructure[corpusPath] : null;
  return file !== null && (await resolveFileVisibility(req, file.permissions)).visible;
}

/** The pages a plan names that this request may read. */
async function readablePages(req, plan) {
  const readable = new Set();
  for (const corpusPath of pagesOfPlan(plan)) if (await mayRead(req, corpusPath)) readable.add(corpusPath);
  return readable;
}

/**
 * The plan of `course` for the reader's sidebar (`reader-lesson-guide`, design
 * D2): a student of its class gets `studentPlanFor`; its teacher the same
 * fields - nothing of held entries -, with the pages linked that the teacher
 * may read, and a served homework's handout linked to the teachers' preview.
 */
async function guidePlanFor(db, req, course, periods, people) {
  if (onRoster(db, identityOf(req), course.classId)) return studentPlanFor(db, req, course, periods, people, { sources: true });
  const plan = planOf(db, course, periods, { people });
  const handoutLinks = new Map();
  if (await actsAsTeacher(req)) {
    for (const { taskId, taskKind } of handoutTasksOfPlan(plan)) {
      if (taskKind === "homework" && getHomeworkHandout(db, taskId).served) handoutLinks.set(taskId, `/exam/homework/${taskId}/handout/preview`);
    }
  }
  return studentPlan(plan, { readable: await readablePages(req, plan), handoutLinks, makeups: new Set(), sources: true });
}

/**
 * The plan of `course` as the student of `req` sees it (design D3): each
 * page linked only when the corpus's own permission check lets this request
 * read it, the homework's handout while it is served to them, their own
 * make-ups. With `sources` for use inside the module only (`studentPlan`).
 */
export async function studentPlanFor(db, req, course, periods, people = null, { sources = false } = {}) {
  const username = identityOf(req);
  const plan = planOf(db, course, periods, { people });
  const readable = await readablePages(req, plan);
  const handoutLinks = new Map();
  for (const { taskId, taskKind } of handoutTasksOfPlan(plan)) {
    if (taskKind === "homework" && servableHomeworkHandout(db, username, taskId)) handoutLinks.set(taskId, `/exam/my/homework/${taskId}/handout`);
    if (taskKind === "project" && servableProjectHandout(db, username, taskId)) handoutLinks.set(taskId, `/exam/my/projects/${taskId}/handout`);
  }
  const makeups = new Set(
    db
      .prepare("SELECT p.sitting_id FROM sitting_participant p JOIN sitting s ON s.id = p.sitting_id WHERE s.makeup = 1 AND p.username = ?")
      .all(username)
      .map((row) => row.sitting_id)
  );
  return studentPlan(plan, { readable, handoutLinks, makeups, sources });
}

/**
 * The plan of `course` as a student of its class sees it, for its teachers'
 * preview: what `studentPlanFor` decides per student, decided for the class.
 * A page is linked when its own whole-file directive admits the class
 * (`readableByClassAt`: the class, `student` or `students` in an open
 * window); a homework's handout while it is served to the course's students,
 * linked to the teachers' preview of it; no make-up, since those belong to
 * single students.
 */
export function studentPreviewFor(db, course, periods, people = null) {
  const plan = planOf(db, course, periods, { people });
  const readable = new Set([...pagesOfPlan(plan)].filter((corpusPath) => readableByClassAt(corpusPath, course.className)));
  const handoutLinks = new Map();
  for (const { taskId, taskKind } of handoutTasksOfPlan(plan)) {
    if (taskKind === "homework" && getHomeworkHandout(db, taskId).served) handoutLinks.set(taskId, `/exam/homework/${taskId}/handout/preview`);
  }
  return studentPlan(plan, { readable, handoutLinks, makeups: new Set() });
}

/**
 * Registers the routes. `periods` are the school's; `undo` the module's one
 * store; `directory` names the lessons' teachers; `renderPage` renders a
 * corpus page for a request under its own permissions, or null (`app.js`).
 */
export function registerPlanRoutes(router, { db, handle, startPage, periods = [], undo = createUndoStore(), directory = heldDirectory, renderPage = async () => null, renderHandout = async () => null }) {
  const people = () => directory().people;
  /**
   * How the asking page shows a curriculum (`curriculum-grades`): its first
   * page (`subject`), the page of one grade (`grade`), or the whole. Told by
   * the header `Exam-View`, `subject` or `grade 4`, which a page sends with
   * every request, and for a reading also by the query `grade`.
   */
  const viewOf = (req) => {
    const header = String(req.headers?.["exam-view"] ?? "");
    const grade = /^grade ([1-9])$/.exec(header)?.[1] ?? (req.method === "GET" && /^[1-9]$/.test(String(req.query?.grade ?? "")) ? req.query.grade : null);
    return { subject: header === "subject", grade: grade === null ? null : Number(grade) };
  };
  /**
   * A write's answer that is a curriculum, as the asking page shows it; every
   * other answer as it is. Read anew within the asker's classes, as the page's
   * own read is: the functions behind the writes answer the curriculum with
   * every course that uses it, and a class the teacher does not see is named
   * to nobody.
   */
  const asViewed = async (req, answer) => {
    if (req.method === "GET" || !answer || typeof answer !== "object" || !Array.isArray(answer.blocks) || !Number.isInteger(answer.id)) return answer;
    const { subject, grade } = viewOf(req);
    const scope = await classScope(db, req);
    const line = await lineShown(req);
    if (subject) return { ...answer, forecasts: undefined, testSlidesWithoutQuestions: undefined, ...subjectOf(db, answer.id, scope, line) };
    return { ...answer, ...getCurriculum(db, answer.id, scope, { grade, ...line }) };
  };
  const whoOf = async (req) => ({ admin: await actsAsAdmin(req), username: identityOf(req), scope: await classScope(db, req) });
  /**
   * The line a request of a curriculum's page names (curriculum-lines design
   * 8): by the header `Exam-Line`, which a page sends with every request, and
   * for a reading also by the query `line`; null for none.
   */
  const lineAsked = (req) => {
    const id = (value) => (/^[1-9]\d{0,9}$/.test(String(value ?? "")) ? Number(value) : null);
    return id(req.headers?.["exam-line"]) ?? (req.method === "GET" ? id(req.query?.line) : null);
  };
  /** The regulation a request of a curriculum's page names (`regulations`), shown without a line: by the header `Exam-Regulation`, for a reading also by the query `regulation`; null for none. */
  const regulationAsked = (req) => {
    const id = (value) => (/^[1-9]\d{0,9}$/.test(String(value ?? "")) ? Number(value) : null);
    return id(req.headers?.["exam-regulation"]) ?? (req.method === "GET" ? id(req.query?.regulation) : null);
  };
  /**
   * The class over the years a reading was opened for: that of the course
   * the query `course` names, which the pages carry on from the bar, as far
   * as the session sees it, as `{ cohort, entry }`: `entry` the year it
   * started in, also for a class without a grade, whose `cohort` is null.
   * The page then shows the line that class follows, or its own copy. Empty
   * while a line or a regulation is named, and for a write.
   */
  const classAsked = async (req) => {
    if (req.method !== "GET" || lineAsked(req) !== null || regulationAsked(req) !== null || !/^[1-9]\d{0,9}$/.test(String(req.query?.course ?? ""))) return { cohort: null, entry: null };
    try {
      const course = getCourse(db, visibleRecord(db, await classScope(db, req), "course", Number(req.query.course)));
      const cohort = course.cohort ?? cohortOf(course.className, course.year);
      return { cohort, entry: entryOfClass(cohort, course.year) };
    } catch {
      return { cohort: null, entry: null };
    }
  };
  /**
   * The class a curriculum's page was opened for (`classAsked`), as the
   * page of a grade needs it to take and leave pages for that class alone
   * (`block-page-offers`): `{ id, name, follows, may }` - `follows` whether
   * the class still follows a line or none, so that a change of its own cuts
   * it loose, `may` whether the session may change its planning of the
   * subject. Null without such a class.
   */
  const classShown = async (req, curriculumId) => {
    const { cohort } = await classAsked(req);
    if (cohort === null) return null;
    const course = getCourse(db, Number(req.query.course));
    const line = effectiveLine(db, cohort, curriculumId);
    return { id: course.classId, name: course.className, follows: !line || line.name !== null, may: mayChangeClass(db, await whoOf(req), cohort, curriculumId) };
  };
  /** What `getCurriculum` and `subjectOf` need to show the line or the regulation the request names, with whether the session may change it and its owners by name. */
  const lineShown = async (req) => ({ lineId: lineAsked(req), ...(await classAsked(req)), regulationId: regulationAsked(req), who: await whoOf(req), people: people() });
  /**
   * The line a write of a curriculum's page changes: the one the request
   * names, a line of curriculum `curriculumId`. Refused without one - the
   * school's standard holds no competences -, and for a session that may not
   * change it, naming its owners.
   */
  const lineToChange = async (req, curriculumId) => {
    const lineId = lineAsked(req);
    if (lineId === null) throw new InvalidInputError("exam.errors.lines.schoolHoldsNone");
    const row = lineRow(db, lineId);
    if (row.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.lines.none");
    requireLineChange(db, await whoOf(req), row, people());
    return row;
  };
  /** A curriculum's answer with `frame`, whether the session may change its frame (`curriculum`): the pages draw the frame's controls from it. */
  const withFrame = async (req, answer) => (answer && typeof answer === "object" && !Array.isArray(answer) && (Array.isArray(answer.blocks) || Array.isArray(answer.curricula)) ? { ...answer, frame: await actsAsAdmin(req) } : answer);
  const api = (method, path, fn, gate = requireTeacher) =>
    router[method](
      `/api${path}`,
      gate,
      handle(async (req, res) => {
        res.json(await withFrame(req, await asViewed(req, await fn(req, res))));
      })
    );
  /**
   * A write to the frame (`curriculum`, class-curriculum design 6): creating
   * and deleting a curriculum, its names, its blocks, the legal competences
   * and their assignment. An admin's alone; any other session is refused
   * before the handler runs. The competences are no part of it: they belong
   * to a line (`lineToChange`).
   */
  const frameApi = (method, path, fn) => api(method, path, fn, requireAdmin);
  /** The course of a plan route, refused as not found outside the request's scope. */
  const courseOf = async (req) => getCourse(db, visibleRecord(db, await classScope(db, req), "course", idOf(req.params.id)));
  // What a write on a page adds or changes is kept with its author (planning-page-insights D2).
  const onPage = (req) => ({ username: identityOf(req), via: "page" });
  const inCurriculum = (req, id, change, options) => recorded(db, { kind: "curriculum", id }, onPage(req), change, options);
  const inForecast = (req, id, change, options) => recorded(db, { kind: "forecast", id }, onPage(req), change, options);
  const inPlan = (req, course, change, options) => recorded(db, { kind: "course", id: course.id }, onPage(req), change, options);
  const write = (fn) => {
    try {
      return fn();
    } catch (error) {
      throw asRefusal(error);
    }
  };

  // ----------------------------------------------------------------- curricula

  // With the study programmes, whose pages show the curricula side by side (`class-curriculum`).
  api("get", "/curricula", async (req) => ({ curricula: listCurricula(db, await classScope(db, req), { insights: true }), programmes: listProgrammes(db).map(({ id, name, code }) => ({ id, name, code })) }));
  frameApi("post", "/curricula", (req) => createCurriculum(db, req.body ?? {}));
  // The whole curriculum, or with `grade` what the page of that grade shows (`curriculum-grades`).
  // Opened for a course, it also names that course's class (`classShown`), for which pages are taken and left out on the page of a grade.
  api("get", "/curricula/:id", async (req) => {
    const id = idOf(req.params.id);
    const answer = getCurriculum(db, id, await classScope(db, req), { username: identityOf(req), grade: viewOf(req).grade, ...(await lineShown(req)) });
    const klass = await classShown(req, id);
    return klass ? { ...answer, forClass: klass } : answer;
  });
  // The curriculum's first page: the subject over its grades, the blocks by title alone.
  api("get", "/curricula/:id/subject", async (req) => subjectOf(db, idOf(req.params.id), await classScope(db, req), await lineShown(req)));
  frameApi("patch", "/curricula/:id", (req) => renameCurriculum(db, idOf(req.params.id), req.body ?? {}));
  // Confirmed on the page with the number of courses that use it; cannot be undone.
  frameApi("delete", "/curricula/:id", async (req) => deleteCurriculum(db, idOf(req.params.id), await classScope(db, req)));
  // A block of the school's standard is the frame's and an admin's; an offered block is every teacher's (`subject-blocks`, design 7).
  /** The id of the block a write changes, refused unless the session may change that block (`requireBlockChange`). */
  const blockToChange = async (req) => {
    const id = idOf(req.params.id);
    requireBlockChange(db, { admin: await actsAsAdmin(req) }, blockOf(db, id));
    return id;
  };
  // `{ grade, semester, title }`, with `offered: true` an offered block, which every teacher adds.
  api("post", "/curricula/:id/blocks", async (req) => {
    const id = idOf(req.params.id);
    const body = req.body ?? {};
    if (body.offered !== true && !(await actsAsAdmin(req))) throw new ForbiddenError("exam.errors.subjectBlocks.standardNew");
    return addBlock(db, id, { ...body, offered: body.offered === true });
  });
  api("patch", "/curriculum-blocks/:id", async (req) => renameBlock(db, await blockToChange(req), req.body ?? {}));
  api("put", "/curriculum-blocks/:id/move", async (req) => moveBlock(db, await blockToChange(req), req.body ?? {}));
  // An offered block that a line or a class takes is refused, with their names.
  api("delete", "/curriculum-blocks/:id", async (req, res) => {
    const id = await blockToChange(req);
    const curriculumId = curriculumOfBlock(db, id);
    return offerUndo(undo, req, res, write(() => withCurriculumChange(db, curriculumId, () => removeBlock(db, id))), { kind: "curriculum", id: curriculumId });
  });
  // Into the school's standard and out of it, `{ offered, confirm }`: out of it answers, without `confirm`, who would stop teaching the block, and changes nothing.
  frameApi("put", "/curriculum-blocks/:id/offered", (req) => {
    const id = idOf(req.params.id);
    return write(() => setBlockOffered(db, id, req.body?.offered, { confirm: req.body?.confirm === true }));
  });
  // Who takes an offered block, and who would stop teaching a block of the school's standard: what a removal and the way out of the standard name first.
  // The lines are every teacher's to read; of the classes a session reads those it sees (class scope), an admin all.
  api("get", "/curriculum-blocks/:id/layers", async (req) => {
    const id = idOf(req.params.id);
    const scope = await classScope(db, req);
    const seen = (classes) => (scope.all ? classes : classes.filter((each) => each.classId !== null && scope.classIds.has(each.classId)));
    const shown = (layers) => ({ lines: layers.lines.map((line) => (line.classes ? { ...line, classes: seen(line.classes) } : line)), classes: seen(layers.classes) });
    return { takes: shown(takersOf(db, id)), stops: shown(stoppersOf(db, id)) };
  });
  // `{ items, position }`, with `offered: true` as offers (`block-page-offers`), which every teacher adds. An offer added while the page shows a line the
  // session may change is taken by that line at once, in the same transaction: the answer says `took`, `{ id, name }` of the line, and Undo takes both back.
  api("post", "/curriculum-blocks/:id/items", async (req, res) => {
    const id = idOf(req.params.id);
    const curriculumId = curriculumOfBlock(db, id);
    const body = req.body ?? {};
    if (body.offered !== true) return inCurriculum(req, curriculumId, () => addItems(db, id, { items: body.items, position: body.position, offered: body.offered }));
    const asked = lineAsked(req);
    const line = asked === null ? null : lineRow(db, asked);
    const takes = line !== null && line.curriculum_id === curriculumId && (line.closed_at ?? null) === null && mayChangeLine(db, await whoOf(req), line);
    const change = () => inCurriculum(req, curriculumId, () => addItems(db, id, { items: body.items, position: body.position, offered: true, takeFor: takes ? line.id : null }, onPage(req)));
    const answer = offerUndo(undo, req, res, write(() => withCurriculumChange(db, curriculumId, change)), { kind: "curriculum", id: curriculumId });
    return takes ? { ...answer, took: { id: line.id, name: line.name } } : answer;
  });
  api("patch", "/curriculum-items/:id", (req, res) => {
    const id = idOf(req.params.id);
    // Another page for this item (planning-page-insights D10) can be undone; a note or a text is typed back.
    const curriculumId = curriculumOfItem(db, id);
    // `{ offered }` makes the item's page an offer in its block or part of the standard there (`block-page-offers`): every teacher's, with Undo; the
    // answer is the curriculum with `stops`, the lines and the classes planned for themselves that used the page until then.
    if (req.body?.offered !== undefined) {
      let told = null;
      const answer = offerUndo(
        undo,
        req,
        res,
        write(() =>
          withCurriculumChange(db, curriculumId, () => {
            told = setItemOffered(db, id, req.body.offered);
            return getCurriculum(db, curriculumId);
          })
        ),
        { kind: "curriculum", id: curriculumId }
      );
      return { ...answer, changed: told.changed, stops: told.stops };
    }
    const change = () => inCurriculum(req, curriculumId, () => updateItem(db, id, req.body ?? {}));
    if (req.body?.path === undefined) return change();
    return offerUndo(undo, req, res, withCurriculumChange(db, curriculumId, change), { kind: "curriculum", id: curriculumId });
  });
  api("put", "/curriculum-items/:id/move", (req) => moveItem(db, idOf(req.params.id), req.body ?? {}));
  api("delete", "/curriculum-items/:id", (req, res) => {
    const id = idOf(req.params.id);
    const curriculumId = curriculumOfItem(db, id);
    return offerUndo(undo, req, res, withCurriculumChange(db, curriculumId, () => removeItem(db, id)), { kind: "curriculum", id: curriculumId });
  });
  // The settings of one planned item, by its page or an online test's id, for every class (assessments-from-planning D10).
  api("put", "/curricula/:id/planned", (req) => {
    const id = idOf(req.params.id);
    return inCurriculum(req, id, () => setPlanned(db, id, req.body ?? {}));
  });
  // The mark "test required" of a presentation, by its path, wherever the page stands (slide-tests D1); answers the curriculum.
  api("put", "/curricula/:id/test-slide", (req) => {
    const id = idOf(req.params.id);
    return inCurriculum(req, id, () => setTestRequired(db, id, req.body ?? {}));
  });
  // The categories the curriculum's presentations suggest as units of an online test; only proposed, never stored.
  api("get", "/curricula/:id/proposed-units", (req) => ({ units: proposedUnits(db, getCurriculum(db, idOf(req.params.id)).id) }));

  // ----------------------------------------------------------- competences

  // The competences of the line the page shows (`curriculum-lines`): changed by whoever may change that line.
  // Each write answers the curriculum as it stands, as its page draws it; the removal also how many ticks went.
  const inLine = async (req, res, curriculumId, change) => {
    const line = await lineToChange(req, curriculumId);
    return offerUndo(undo, req, res, write(() => withLineChange(db, { lineId: line.id }, change, onPage(req))), { kind: "curriculum", id: curriculumId });
  };
  // What the line the page shows uses of a block's pages and online tests, `{ items: [{ path } | { setupId }], use }` (`block-page-offers`): true takes
  // an offer and uses a page left out again, false gives an offer back and leaves a page of the standard out. All or nothing, with Undo; answers the
  // curriculum with `items`, what the line then uses of those sent. A class's own planning is changed on its board's routes.
  api("put", "/curriculum-blocks/:id/use", async (req, res) => {
    const id = idOf(req.params.id);
    const curriculumId = curriculumOfBlock(db, id);
    const items = await inLine(req, res, curriculumId, (lineId) => setLineItemUse(db, lineId, id, req.body?.items, req.body?.use, { username: identityOf(req) }));
    return { ...getCurriculum(db, curriculumId), items };
  });
  api("post", "/curricula/:id/competences", async (req, res) => {
    const id = idOf(req.params.id);
    const added = await inLine(req, res, id, (lineId) => addCompetence(db, lineId, req.body ?? {}, onPage(req)));
    return { added, ...getCurriculum(db, id) };
  });
  api("patch", "/competences/:id", async (req, res) => {
    const id = idOf(req.params.id);
    const curriculumId = curriculumOfCompetence(db, id);
    await inLine(req, res, curriculumId, (lineId) => updateCompetence(db, lineId, id, req.body ?? {}, onPage(req)));
    return getCurriculum(db, curriculumId);
  });
  api("put", "/competences/:id/move", async (req, res) => {
    const id = idOf(req.params.id);
    const curriculumId = curriculumOfCompetence(db, id);
    await inLine(req, res, curriculumId, (lineId) => moveCompetence(db, lineId, id, req.body ?? {}));
    return getCurriculum(db, curriculumId);
  });
  api("delete", "/competences/:id", async (req, res) => {
    const id = idOf(req.params.id);
    const curriculumId = curriculumOfCompetence(db, id);
    return { ...(await inLine(req, res, curriculumId, (lineId) => removeCompetence(db, lineId, id))), ...getCurriculum(db, curriculumId) };
  });
  // What a block covers in the line: `{ blockId, competenceId, covered }` adds or takes one away, `{ blockId, competences }` replaces them all.
  api("put", "/curricula/:id/covers", async (req, res) => {
    const id = idOf(req.params.id);
    const body = req.body ?? {};
    const covered = await inLine(req, res, id, (lineId) => (body.competences !== undefined ? setBlockCompetences(db, lineId, body.blockId, body.competences) : setCover(db, lineId, body.blockId, body.competenceId, body.covered)));
    return { covered, ...getCurriculum(db, id) };
  });
  // The legal competences (legal-competences L1, L4): the same four, and a removal that takes no competence and no tick with it.
  const ofLegal = (id, change) => {
    const curriculumId = curriculumOfLegalCompetence(db, id);
    change();
    return getCurriculum(db, curriculumId);
  };
  frameApi("post", "/curricula/:id/legal-competences", (req) => {
    const id = idOf(req.params.id);
    // Of the regulation the page shows (`regulations`): that of its line, or the one shown without a line.
    const line = lineAsked(req);
    const regulationId = req.body?.regulationId ?? (line !== null ? lineRow(db, line).regulation_id : regulationAsked(req));
    const added = addLegalCompetence(db, id, { ...(req.body ?? {}), regulationId }, onPage(req));
    return { added, ...getCurriculum(db, id) };
  });
  frameApi("patch", "/legal-competences/:id", (req) => {
    const id = idOf(req.params.id);
    return ofLegal(id, () => updateLegalCompetence(db, id, req.body ?? {}, onPage(req)));
  });
  frameApi("put", "/legal-competences/:id/move", (req) => {
    const id = idOf(req.params.id);
    return ofLegal(id, () => moveLegalCompetence(db, id, req.body ?? {}));
  });
  frameApi("delete", "/legal-competences/:id", (req, res) => {
    const id = idOf(req.params.id);
    const curriculumId = curriculumOfLegalCompetence(db, id);
    // `unlinked`: the competences of the line shown that lost it, since `competences` is the line's list.
    const { competences, ...removed } = offerUndo(undo, req, res, withoutLegalCompetence(db, id), { kind: "curriculum", id: curriculumId });
    const shown = getCurriculum(db, curriculumId, null, { lineId: lineAsked(req) }).line?.id ?? null;
    return { ...removed, unlinked: competences.filter((each) => each.lineId === shown).map(({ id: competenceId, name }) => ({ id: competenceId, name })), ...getCurriculum(db, curriculumId) };
  });
  // One tick of a page, by its path, or of an online test itself, by its setup (D2).
  api("put", "/curricula/:id/ticks", async (req) => {
    const id = idOf(req.params.id);
    const line = await lineToChange(req, id);
    inCurriculum(req, id, () => write(() => setTick(db, line.id, req.body ?? {})));
    return getCurriculum(db, id);
  });
  // ------------------------------------------------------------- forecasts

  /**
   * Runs a change of forecast `forecastId` that can be undone. The Undo is
   * kept under the record kind `curriculum` of its curriculum, which every
   * teacher sees, and restores only this forecast.
   */
  const forecastChange = (req, res, forecastId, change) => {
    const answer = offerUndo(undo, req, res, withForecastChange(db, forecastId, change), { kind: "curriculum", id: getForecast(db, forecastId).curriculum.id });
    // The due dates that follow a due element of it follow at once (homework-due-element-and-matching D4).
    followDueOfForecast(db, forecastId);
    return answer;
  };
  // With who uses it (planning-page-insights D6): the courses of open years that chose it as far as the request sees their classes, and how many there are.
  api("get", "/forecasts/:id", async (req) => {
    const forecast = getForecast(db, idOf(req.params.id), { planned: true });
    const current = currentYear(db)?.id ?? null;
    const courses = coursesChoosing(db, forecast.id, await classScope(db, req)).map((course) => ({ ...course, current: course.yearId === current }));
    return { ...forecast, users: { courses, count: coursesChoosing(db, forecast.id).length } };
  });
  api("put", "/forecasts/:id", (req) => updateForecast(db, idOf(req.params.id), req.body ?? {}));
  // Confirmed on the page with the courses that chose it; cannot be undone.
  api("delete", "/forecasts/:id", async (req) => deleteForecast(db, idOf(req.params.id), await classScope(db, req)));
  // `{ name }` creates, `{ name, from }` copies forecast `from`, and `course`
  // with a copy chooses it for that course - in the class's scope, in an open
  // year, all in one transaction.
  api("post", "/curricula/:id/forecasts", async (req) => {
    const curriculumId = idOf(req.params.id);
    const { name, from, course, grade } = req.body ?? {};
    // Every entry of a copy counts as added now.
    const copied = (change) => inForecast(req, null, change, { idOf: (copy) => copy.id });
    if (from === undefined || from === null) return createForecast(db, curriculumId, { name, grade });
    if (!Number.isInteger(from) || getForecast(db, from).curriculum.id !== curriculumId) throw new NotFoundError("exam.errors.forecast.noForecast");
    if (course === undefined || course === null) return copied(() => copyForecast(db, from, { name }));
    const chosen = getCourse(db, visibleRecord(db, await classScope(db, req), "course", Number.isInteger(course) ? course : -1));
    if (chosen.year.closed) throw new ConflictError("exam.errors.years.closed");
    return write(() =>
      inTransaction(db, () => {
        const copy = copied(() => copyForecast(db, from, { name }));
        updateCourse(db, chosen.id, { forecastId: copy.id });
        return { ...copy, chosenFor: chosen.id };
      })
    );
  });
  api("post", "/forecasts/:id/lessons", (req) => addForecastLesson(db, idOf(req.params.id), req.body ?? {}));
  api("put", "/forecasts/:id/move", (req, res) => {
    const id = idOf(req.params.id);
    return forecastChange(req, res, id, () => ({ changed: moveForecast(db, id, req.body ?? {}) }));
  });
  api("put", "/forecasts/:id/shift", (req, res) => {
    const id = idOf(req.params.id);
    return forecastChange(req, res, id, () => ({ changed: shiftForecast(db, id, req.body ?? {}) }));
  });
  api("delete", "/forecast-lessons/:id", (req, res) => {
    const id = idOf(req.params.id);
    return forecastChange(req, res, forecastOfLesson(db, id), () => removeForecastLesson(db, id));
  });
  api("post", "/forecast-lessons/:id/entries", (req) => {
    const lessonId = idOf(req.params.id);
    const entry = inForecast(req, forecastOfLesson(db, lessonId), () => addForecastEntry(db, lessonId, req.body ?? {}));
    followDueOfForecast(db, forecastOfLesson(db, lessonId));
    return entry;
  });
  api("patch", "/forecast-entries/:id", (req) => {
    const id = idOf(req.params.id);
    return inForecast(req, forecastOfEntry(db, id), () => updateForecastEntry(db, id, req.body ?? {}));
  });
  api("delete", "/forecast-entries/:id", (req, res) => {
    const id = idOf(req.params.id);
    return forecastChange(req, res, forecastOfEntry(db, id), () => removeForecastEntry(db, id));
  });

  // The picker's list without a class: a curriculum has none (design D7).
  api("get", "/corpus-files", () => ({ files: corpusFiles(null) }));

  // ---------------------------------------------------------------- the plan

  /**
   * Runs a change that creates or deletes graded work (assessments-from-planning
   * D8, D10): it offers Undo, the students' streams of open tests hear of the
   * sittings, also of an Undo, and the new work's assignments come after the
   * commit. `change(made)` puts what it created into `made`.
   */
  const creating = async (req, res, course, change) => {
    const made = [];
    const { answer, restore } = write(() => withPlanChange(db, course.id, () => inPlan(req, course, () => change(made))));
    const undone = () => {
      restore();
      notifySittings();
    };
    offerUndo(undo, req, res, { answer, restore: restore ? undone : null }, { kind: "course", id: course.id });
    notifySittings();
    await startPlannedAssignments(db, made, { by: identityOf(req) });
    return answer;
  };

  api("get", "/courses/:id/plan", async (req) => {
    const course = await courseOf(req);
    const plan = planOf(db, course, periods, { from: dateQuery(req.query.from), to: dateQuery(req.query.to), people: people() });
    // Where the page opens (quick-lesson-log D5): the oldest of the user's lessons still to check off, null in a closed year.
    const openAt = openAtOf(db, course, periods, identityOf(req), { people: people() });
    // How many homework columns lack a handout: the planned hand-out brick offers to match one while there is some (homework-due-element-and-matching D6).
    const homeworkWithout = course.year.closed ? 0 : homeworkWithoutHandout(db, course).length;
    return { ...plan, canWrite: !course.year.closed && periods.length > 0, username: identityOf(req), continuable: [...continuableLessons(db, course, periods)], openAt, homeworkWithoutHandout: homeworkWithout };
  });
  // A course's lessons that take place, per semester: the dates a lesson plan's page shows (planning-bricks D6).
  api("get", "/courses/:id/lesson-dates", async (req) => lessonDatesOf(db, await courseOf(req), periods, { people: people() }));
  // The students' view of the plan, for the course's teachers (studentPreviewFor).
  api("get", "/courses/:id/plan/student-view", async (req) => studentPreviewFor(db, await courseOf(req), periods, people()));
  api("post", "/courses/:id/plan/entries", async (req) => {
    const course = await courseOf(req);
    return write(() => inPlan(req, course, () => addEntry(db, course, periods, req.body ?? {})));
  });
  api("post", "/courses/:id/plan/notes", async (req) => {
    const course = await courseOf(req);
    return write(() => inPlan(req, course, () => addWeekNote(db, course, periods, req.body ?? {})));
  });
  api("patch", "/courses/:id/plan/entries/:entry", async (req) => {
    const course = await courseOf(req);
    return write(() => inPlan(req, course, () => updateEntry(db, course, periods, idOf(req.params.entry), req.body ?? {})));
  });
  api("delete", "/courses/:id/plan/entries/:entry", async (req, res) => {
    const course = await courseOf(req);
    const id = idOf(req.params.entry);
    return offerUndo(undo, req, res, write(() => withPlanChange(db, course.id, () => removeEntry(db, course, periods, id))), { kind: "course", id: course.id });
  });
  api("post", "/courses/:id/plan/entries/:entry/continue", async (req, res) => {
    const course = await courseOf(req);
    const id = idOf(req.params.entry);
    // "Reached up to ..." (held-entries D4): `{ text }` optional; the continuation, the "up to" and the held mark undo as one.
    const change = () => inPlan(req, course, () => ({ changed: [continueEntry(db, course, periods, id, { text: req.body?.text }, { username: identityOf(req) })] }));
    return offerUndo(undo, req, res, write(() => withPlanChange(db, course.id, change)), { kind: "course", id: course.id });
  });
  api("put", "/courses/:id/plan/move", async (req, res) => {
    const course = await courseOf(req);
    // `moved`: the homework and projects whose dates the move changed (brick-sets-date D6).
    const moved = [];
    return offerUndo(undo, req, res, write(() => withPlanChange(db, course.id, () => ({ changed: movePlan(db, course, periods, req.body ?? {}, { moved }), moved }))), { kind: "course", id: course.id });
  });
  api("put", "/courses/:id/plan/shift", async (req, res) => {
    const course = await courseOf(req);
    const moved = [];
    return offerUndo(undo, req, res, write(() => withPlanChange(db, course.id, () => ({ changed: shiftPlan(db, course, periods, req.body ?? {}, { moved }), moved }))), { kind: "course", id: course.id });
  });
  // The forecast (lesson-forecast D4): taken over for a lesson or up to it, or the plan back to it from a lesson on.
  api("post", "/courses/:id/plan/take-over", async (req, res) => {
    const course = await courseOf(req);
    return creating(req, res, course, (made) => takeOver(db, course, periods, req.body ?? {}, { made }));
  });
  // Planned graded work (assessments-from-planning D10): dropped from the panel, created where it waited, taken out of this course, confirmed.
  api("post", "/courses/:id/plan/planned", async (req, res) => {
    const course = await courseOf(req);
    return creating(req, res, course, (made) => createFromPanel(db, course, periods, req.body ?? {}, { made }));
  });
  api("post", "/courses/:id/plan/planned/:entry/create", async (req, res) => {
    const course = await courseOf(req);
    const id = idOf(req.params.entry);
    return creating(req, res, course, (made) => createWaiting(db, course, periods, id, { made }));
  });
  // "Test in the next lesson" on a held presentation (slide-tests D4): created on this button only, with Undo.
  api("post", "/courses/:id/plan/entries/:entry/slide-test", async (req, res) => {
    const course = await courseOf(req);
    const id = idOf(req.params.entry);
    return creating(req, res, course, (made) => createSlideTest(db, course, periods, id, { made }));
  });
  // "Done earlier" on the panel's items and blocks (course-done-earlier D1, D2): for this course alone, with Undo.
  api("put", "/courses/:id/plan/done-earlier", async (req, res) => {
    const course = await courseOf(req);
    const change = () => ({ doneEarlier: setDoneEarlier(db, course, req.body ?? {}, { username: identityOf(req) }) });
    return offerUndo(undo, req, res, write(() => withMarksChange(db, course.id, change)), { kind: "course", id: course.id });
  });
  // "Not done, on purpose" on the panel's pages and online tests (`course-not-done`): for this course alone, with Undo. One Undo puts both marks back.
  api("put", "/courses/:id/plan/not-done", async (req, res) => {
    const course = await courseOf(req);
    const change = () => ({ notDone: setNotDone(db, course, req.body ?? {}, { username: identityOf(req) }), doneEarlier: doneEarlierView(db, course) });
    return offerUndo(undo, req, res, write(() => withMarksChange(db, course.id, change)), { kind: "course", id: course.id });
  });
  // A block of another grade taken in for this course, or given back (`curriculum-grades`): `{ takeIn, giveBack }`, with Undo.
  api("put", "/courses/:id/plan/planned/skip", async (req, res) => {
    const course = await courseOf(req);
    return creating(req, res, course, () => skipPlanned(db, course, periods, req.body ?? {}));
  });
  api("put", "/courses/:id/plan/planned/confirm", async (req) => {
    const course = await courseOf(req);
    const { plannedId, noRepository } = req.body ?? {};
    return write(() => confirmPlanned(db, course, plannedId, { noRepository }));
  });
  // A planned homework matched to an old homework column without a handout (homework-due-element-and-matching D6).
  api("get", "/courses/:id/plan/homework-without-handout", async (req) => {
    const course = await courseOf(req);
    const path = typeof req.query.path === "string" && req.query.path !== "" ? req.query.path : null;
    return { path, columns: homeworkWithoutHandout(db, course, { path }) };
  });
  api("post", "/courses/:id/plan/match-homework", async (req, res) => {
    const course = await courseOf(req);
    return offerUndo(undo, req, res, write(() => matchHomework(db, course, periods, req.body ?? {})), { kind: "course", id: course.id });
  });
  api("post", "/courses/:id/plan/back-to-forecast", async (req, res) => {
    const course = await courseOf(req);
    // `?count=1` only counts, for the confirmation that names the number.
    if (req.query.count === "1") return write(() => backToForecast(db, course, periods, { ...(req.body ?? {}), count: true }));
    return offerUndo(undo, req, res, write(() => withPlanChange(db, course.id, () => backToForecast(db, course, periods, { ...(req.body ?? {}), count: false }))), { kind: "course", id: course.id });
  });
  // A test's sitting dragged onto another lesson (lesson-log-tasks D5): moved
  // through the rules of changing a sitting, Undo puts back its former times.
  api("post", "/courses/:id/plan/sittings/:sitting/move", async (req, res) => {
    const course = await courseOf(req);
    const sittingId = idOf(req.params.sitting);
    const move = write(() => sittingMoveTimes(db, course, periods, sittingId, req.body ?? {}));
    write(() => updateSittingAnnounced(db, sittingId, { opensAt: move.opensAt, closesAt: move.closesAt }));
    const restore = () => write(() => updateSittingAnnounced(db, sittingId, move.former));
    return offerUndo(undo, req, res, { answer: move, restore }, { kind: "course", id: course.id });
  });
  // Held per entry (held-entries D5), saved as made; the lesson's route marks
  // all its page and text entries. Each offers Undo (planning-quiet-editing
  // D3): the lesson log's rows as they were, who held them and when included.
  api("put", "/courses/:id/plan/entries/:entry/held", async (req, res) => {
    const course = await courseOf(req);
    const change = () => setEntryHeld(db, course, periods, idOf(req.params.entry), req.body ?? {}, { username: identityOf(req) });
    return offerUndo(undo, req, res, write(() => withPlanChange(db, course.id, change)), { kind: "course", id: course.id });
  });
  api("put", "/courses/:id/plan/held", async (req, res) => {
    const course = await courseOf(req);
    const change = () => markLessonHeld(db, course, periods, req.body ?? {}, { username: identityOf(req) });
    return offerUndo(undo, req, res, write(() => withPlanChange(db, course.id, change)), { kind: "course", id: course.id });
  });

  // ---------------------------------------------- what changed since a visit

  /**
   * The record a visit names, with the rights of its page: a course as
   * `courseOf`, a curriculum and a lesson plan for every teacher. Null for the
   * lesson log of a closed year, which keeps no visit and shows no marks.
   */
  const visited = async (req, kind, id) => {
    if (kind === "curriculum") getCurriculum(db, id);
    else if (kind === "forecast") getForecast(db, id);
    else if (kind !== "course") throw new NotFoundError("exam.errors.noSuchRecord");
    else if (getCourse(db, visibleRecord(db, await classScope(db, req), "course", id)).year.closed) return null;
    return { kind, id };
  };
  const visit = (read, kindOf) => async (req) => {
    const { kind, id } = kindOf(req);
    const record = await visited(req, kind, id);
    return record === null ? { since: null, marks: [] } : read(db, identityOf(req), record, { people: people() });
  };
  const inPath = (req) => ({ kind: req.params.kind, id: idOf(req.params.id) });
  // The page says once per load that it was opened; nobody else is told (planning-page-insights D3).
  api("post", "/planning-visits", visit(openVisit, (req) => ({ kind: req.body?.kind, id: idOf(String(req.body?.id ?? "")) })));
  api("get", "/planning-visits/:kind/:id", visit(visitOf, inPath));
  api("post", "/planning-visits/:kind/:id/seen", visit(markSeen, inPath));

  // ------------------------------------------------------------ the student's

  router.get(
    "/api/my/courses/:id/plan",
    (req, res, next) => (identityOf(req) ? next() : res.status(403).json({ error: "Forbidden" })),
    handle(async (req, res) => {
      const course = studentCourse(db, identityOf(req), idOf(req.params.id));
      res.json(await studentPlanFor(db, req, course, periods, people()));
    })
  );

  // One course's material by the blocks of its curriculum for the reader's sidebar (`reader-topic-tabs`, design D1),
  // and where the open page stands in the lesson log (`reader-lesson-guide`, design D2): the user's own courses only, any other answered as one that does not exist.
  router.get(
    "/api/my/guide",
    (req, res, next) => (identityOf(req) ? next() : res.status(403).json({ error: "Forbidden" })),
    handle(async (req, res) => {
      const courses = lessonGuideCourses(db, identityOf(req), periods);
      const id = idOf(req.query.course);
      if (!courses.some((course) => course.id === id)) throw new NotFoundError("exam.errors.classes.noCourse", { id });
      const planFor = (courseId) => guidePlanFor(db, req, getCourse(db, courseId), periods, people());
      const plan = await planFor(id);
      const page = typeof req.query.page === "string" ? req.query.page : null;
      const { tabs, current, place } = guideTabs(db, getCourse(db, id), plan, page);
      const answer = { course: courses.find((course) => course.id === id), courses, now: plan.now, tabs, current };
      // Of a page the reader may not read nothing is told, not even that a plan names it.
      if (page !== null) answer.page = (await mayRead(req, page)) ? { ...(await guidePage(db, { plan, courses, courseId: id, page, planFor })), tab: place?.tab ?? null, position: place?.position ?? null } : null;
      res.json(answer);
    })
  );

  // The students' page of a plan (design D7): like `/my`, no bar, the way
  // back to it in the top bar's path, the grid read-only, and the course's info page below it rendered
  // under its own permissions for the reader - nothing for one it does not admit.
  router.get(
    "/my/courses/:id/plan",
    (req, res, next) => (identityOf(req) ? next() : next("router")),
    handle(async (req, res) => {
      const course = studentCourse(db, identityOf(req), idOf(req.params.id));
      const { t } = await i18nOf(req);
      let info = "";
      if (course.infoPage && !course.infoPage.dead) {
        try {
          const html = await renderPage(course.infoPage.path, req);
          if (html) info = `<section class="sl-exam-plan-info" data-info-page="${escapeHtml(course.infoPage.path)}">${html}</section>`;
        } catch (error) {
          console.error(`[exam] The info page of course ${course.id} could not be rendered: ${error.message}`);
        }
      }
      const title = t("exam.plan.myTitle", { subject: course.subject });
      const body = `
        <h1>${escapeHtml(title)}</h1>
        ${embedPlaceholder("my-plan", { course: String(course.id) }, t("app.embed.loading"))}
        ${info}`;
      res.send(await wrapInPage(body, startPage(), req, { title, wide: true, crumbs: myCrumbs(t) }));
    })
  );

  // The teachers' preview of the students' page: the same page, the grid from
  // studentPreviewFor, and the info page shown when the class may read it,
  // rendered with the views fixed as for a student - the private variant and
  // the optional blocks hidden, as the preview of a test's handout does.
  router.get(
    "/courses/:id/plan/student-view",
    teacherPage,
    handle(async (req, res) => {
      const course = await courseOf(req);
      const { t } = await i18nOf(req);
      let info = "";
      if (course.infoPage && !course.infoPage.dead && readableByClassAt(course.infoPage.path, course.className)) {
        try {
          const html = await renderHandout(course.infoPage.path, req, { variantPrivate: false, optional: false });
          if (html) info = `<section class="sl-exam-plan-info" data-info-page="${escapeHtml(course.infoPage.path)}">${html}</section>`;
        } catch (error) {
          console.error(`[exam] The info page of course ${course.id} could not be rendered: ${error.message}`);
        }
      }
      const title = t("exam.plan.myTitle", { subject: course.subject });
      const body = `
        <p class="sl-exam-plan-preview-note" role="note">${escapeHtml(t("exam.plan.previewNote", { className: course.className.toUpperCase() }))}</p>
        <h1>${escapeHtml(title)}</h1>
        ${embedPlaceholder("my-plan", { course: String(course.id), preview: "1" }, t("app.embed.loading"))}
        ${info}`;
      res.send(await wrapInPage(body, startPage(), req, {
        title,
        wide: true,
        crumbs: [...moduleCrumbs(t), { label: t("exam.plan.title"), href: `/exam/courses/${course.id}/plan` }],
      }));
    })
  );

  // ------------------------------------------------------------------- pages

  const page = (path, title, element) =>
    router.get(
      path,
      teacherPage,
      handle(async (req, res) => {
        const { kind, params, context, current } = await element(req);
        res.send(await teacherShell({ db, startPage, req, title, context, kind, params, current }));
      })
    );
  // A curriculum belongs to no class: its pages keep what the bar had chosen
  // through the query the bar's Planning list adds (planning-names-and-tabs D2).
  page("/curricula", (t) => t("exam.pages.curricula"), async (req) => ({ kind: "curricula", params: {}, context: contextFromQuery(req.query), current: "curriculum" }));
  // A curriculum opens on the subject over its grades; its blocks are filled grade by grade (`curriculum-grades`).
  page("/curricula/:id", (t) => t("exam.pages.curriculum"), async (req) => {
    const id = getCurriculum(db, idOf(req.params.id)).id;
    return { kind: "subject", params: { curriculum: String(id) }, context: contextFromQuery(req.query), current: "curriculum" };
  });
  page("/curricula/:id/grades/:grade", (t) => t("exam.pages.curriculum"), async (req) => {
    const id = getCurriculum(db, idOf(req.params.id)).id;
    if (!/^[1-9]$/.test(req.params.grade)) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
    return { kind: "curriculum", params: { curriculum: String(id), grade: req.params.grade }, context: contextFromQuery(req.query), current: "curriculum" };
  });
  // A forecast, shown to the reader as a "Lesson plan" of its curriculum.
  page("/forecasts/:id", (t) => t("exam.pages.forecast"), async (req) => {
    const id = getForecast(db, idOf(req.params.id)).id;
    return { kind: "forecast", params: { forecast: String(id) }, context: contextFromQuery(req.query), current: "forecast" };
  });
  // The page of a curriculum's single forecast before several-lesson-plans:
  // its only forecast, or the curriculum's page with its list; the query stays.
  router.get(
    "/curricula/:id/forecast",
    teacherPage,
    handle(async (req, res) => {
      const id = getCurriculum(db, idOf(req.params.id)).id;
      const forecasts = forecastsOfCurriculum(db, id);
      const query = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
      res.redirect(forecasts.length === 1 ? `/exam/forecasts/${forecasts[0].id}${query}` : `/exam/curricula/${id}${query}`);
    })
  );
  // A course's plan, shown to the reader as its "Lesson log".
  page("/courses/:id/plan", (t) => t("exam.pages.plan"), async (req) => {
    const course = await courseOf(req);
    return { kind: "plan", params: { course: String(course.id) }, context: { courseId: course.id }, current: "plan" };
  });

}
