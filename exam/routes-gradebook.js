/**
 * The routes of the gradebook (`gradebook`, `gradebook-sheet`). Everything
 * about a course - its sheet, a student's record in it, columns and their
 * results, overrides, the scale - is a
 * teacher's: the API refuses any other session with 403, and the pages are not
 * there for it (`gate.js`). A student has exactly one route of their own,
 * `GET /api/my/results`, which answers about the session's own identity and
 * takes no username, so no request can name somebody else.
 *
 * Every route naming a course or a column asks the request's scope first
 * (`class-teachers`): a course of a class the teacher is not entered in is
 * answered as one that does not exist.
 */

import {
  deleteColumn,
  deleteNote,
  deleteResult,
  evaluateColumn,
  findCourse,
  getColumn,
  missingAndCoverage,
  readScale,
  resultsOf,
  semesterToday,
  setColumnRelease,
  setNote,
  setOnlineCompetences,
  setOnlineWeight,
  setResult,
  setSemesterGrade,
  studentRecord,
  updateColumn,
  updateScale,
} from "./gradebook.js";
import { getCourse, NotFoundError, seesClass, visibleRecord } from "./classes.js";
import { semesters } from "./grading.js";
import { classScope, holdsStudentImages, identityOf, requireTeacher, teacherPage } from "./gate.js";
import { withPhotoVersions } from "./photos.js";
import { teacherShell } from "./bar.js";
import { courseAttempt, reviewView } from "./attempts.js";
import { flagParticipant, participantHolders, setParticipant } from "./participants.js";
import { gradebookView, setResultsAnnounced } from "./actions.js";
import { createColumnWithAssignment, flushAssignments, slugLeftBehind } from "./submissions.js";
import { getHomeworkHandout, updateHomeworkHandout } from "./homework.js";
import { i18nOf } from "../i18n/server.js";

/** A record id from the path or query; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

/** Answers 403 to a request that carries no identity; lets every other one through. */
function requireIdentity(req, res, next) {
  if (identityOf(req)) next();
  else res.status(403).json({ error: "Forbidden" });
}

export function registerGradebookRoutes(router, { db, handle, startPage }) {
  const api = (method, path, fn, gate = requireTeacher) =>
    router[method](
      `/api${path}`,
      gate,
      handle(async (req, res) => {
        res.json(await fn(req));
      })
    );
  // The id of a record of `kind` from the path, refused as missing outside the request's scope.
  const seen = async (req, kind, value) => visibleRecord(db, await classScope(db, req), kind, idParam(value));

  // ------------------------------------------------------------------ scale

  // Each course has its own (mcp-write-tools D5); a course the session does not see is one there is none of.
  api("get", "/courses/:id/scale", async (req) => readScale(db, await seen(req, "course", req.params.id)));
  api("put", "/courses/:id/scale", async (req) => updateScale(db, await seen(req, "course", req.params.id), req.body?.thresholds));

  // ---------------------------------------------------------------- courses

  // A course by the names a page's block gives it: class, subject and,
  // optionally, the school year's name. The current year otherwise.
  // A course the session does not see is answered as one there is not, so an
  // embedded element renders as for a missing course (class-bound-teachers, task 2.5).
  api("get", "/course-lookup", async (req) => {
    const yearName = typeof req.query.year === "string" && req.query.year ? req.query.year : null;
    const course = findCourse(db, { className: req.query.class, subject: req.query.subject, yearName });
    if (!course || !seesClass(await classScope(db, req), course.classId)) throw new NotFoundError("exam.errors.noSuchCourse");
    return course;
  });

  // Both answers mark the course's Matura candidates (exam-participant-role D5).
  // Each row carries its photo's version for a session holding
  // `student-images`, and no such field at all for any other (student-photos D2).
  api("get", "/courses/:id/gradebook", async (req) =>
    gradebookView(db, await seen(req, "course", req.params.id), req.query.semester, { photos: await holdsStudentImages(req) })
  );
  api("get", "/courses/:id/students/:username", async (req) => {
    const record = studentRecord(db, await seen(req, "course", req.params.id), req.params.username);
    const holders = participantHolders(record.course);
    const student = flagParticipant(record.student, holders);
    return {
      ...record,
      student: (await holdsStudentImages(req)) ? withPhotoVersions(db, [student])[0] : student,
      previous: flagParticipant(record.previous, holders),
      next: flagParticipant(record.next, holders),
    };
  });
  // The review of a student's submitted online-test attempt, for grading: open
  // to the teacher as soon as it is submitted (exam-attempt-review design D3).
  api("get", "/courses/:id/students/:username/attempts/:attempt", async (req) =>
    reviewView(db, courseAttempt(db, await seen(req, "course", req.params.id), req.params.username, idParam(req.params.attempt)))
  );
  // Grants or withdraws the course's exam-participant role; the role's name
  // comes from the course, never from the request (exam-participant-role D3).
  api("put", "/courses/:id/participants/:username", async (req) =>
    setParticipant(db, await seen(req, "course", req.params.id), req.params.username, req.body?.held)
  );
  api("put", "/courses/:id/grades/:username/:semester", async (req) =>
    setSemesterGrade(db, await seen(req, "course", req.params.id), req.params.username, req.params.semester, req.body ?? {})
  );

  // ------------------------------------------------- columns and their cells

  // One request per field: a cell is written on its own and answers the
  // student's recomputed row, so writes of a teacher tabbing quickly through a
  // row cannot undo each other (design.md, D3).
  // A homework or project in a course bound to a submission platform gets its assignment with it
  // (`submission-platform`): `assignment` (on by default there) and `template`; a project's
  // `assignmentKind` (`submission-groups`), its group names in the teacher's language.
  api("post", "/courses/:id/assessments", async (req) => {
    const courseId = await seen(req, "course", req.params.id);
    const { lang } = await i18nOf(req);
    return createColumnWithAssignment(db, courseId, { ...(req.body ?? {}), lang, by: identityOf(req) });
  });
  // One column as its dialog shows it, for the lesson log's dialog of graded work (assessments-from-planning D6).
  api("get", "/assessments/:id", async (req) => getColumn(db, await seen(req, "assessment", req.params.id)));
  // A rename or redate goes on to the column's assignment before the answer, which carries its state.
  api("put", "/assessments/:id", async (req) => {
    const id = await seen(req, "assessment", req.params.id);
    updateColumn(db, id, req.body ?? {});
    await flushAssignments(db);
    return getColumn(db, id);
  });
  // Deleting leaves the platform untouched; the answer names the slug that stays there. With
  // `expected` (`{ results, notes }`, what the teacher was told would go) it happens only for exactly that.
  api("delete", "/assessments/:id", async (req) => {
    const id = await seen(req, "assessment", req.params.id);
    const slug = slugLeftBehind(db, id);
    const expected = req.body?.expected ?? null;
    return { ...deleteColumn(db, id, expected && { results: expected.results, notes: expected.notes }), ...(slug ? { assignmentSlug: slug } : {}) };
  });
  // A homework's handout (`homework-handout`, design D4): its path, visible-from date and the values of its
  // variables, each field saved as the dialog changes it. Refused with 400 for a column of another kind and
  // with 409 in a closed year. Answers the handout as the dialog shows it.
  api("get", "/columns/:id/handout", async (req) => getHomeworkHandout(db, await seen(req, "assessment", req.params.id)));
  api("put", "/columns/:id/handout", async (req) => {
    const id = await seen(req, "assessment", req.params.id);
    const body = req.body ?? {};
    const handout = updateHomeworkHandout(db, id, { path: body.path, visibleFrom: body.visibleFrom, variables: body.variables });
    // The column's name as it stands now: one that follows the handout changed with it (handout-named-bricks D7).
    const column = getColumn(db, id);
    // Its due date as it stands now: one that follows the hand-out day moved with it (homework-from-lesson-plan D5).
    return { ...handout, columnName: column.name, nameFromHandout: column.nameFromHandout, columnDate: column.date, dueFollows: column.dueFollows };
  });
  // A test, short test or homework column's release, and taking it back (column-grade-release D3). Answers the column.
  api("put", "/assessments/:id/release", async (req) => setColumnRelease(db, await seen(req, "assessment", req.params.id), true));
  api("delete", "/assessments/:id/release", async (req) => setColumnRelease(db, await seen(req, "assessment", req.params.id), false));
  // An online test's weight within its category, set from the sheet's weight row (column-weight D5b). An
  // offline test's weight is its column's, through `PUT /assessments/:id`. Answers the test's column.
  api("put", "/tests/:id/weight", async (req) => setOnlineWeight(db, await seen(req, "test", req.params.id), req.body?.weight));
  // An online test's column's own competences; any other column's go through `PUT /assessments/:id` (curriculum-competences D4).
  api("put", "/tests/:id/competences", async (req) => setOnlineCompetences(db, await seen(req, "test", req.params.id), req.body?.competences));
  // Who is missing an assessment of which competence, asked again after each saved result or tick (D7); `missing` null when nothing is told; with it the course's coverage of each legal competence.
  api("get", "/courses/:id/missing-competences", async (req) => missingAndCoverage(db, await seen(req, "course", req.params.id)));
  // A result of an offline test's column also reaches its open attendance pages (offline-live-view-grade D4).
  api("put", "/assessments/:id/results/:username", async (req) => {
    const columnId = await seen(req, "assessment", req.params.id);
    return setResultsAnnounced(db, columnId, [req.params.username], () => setResult(db, columnId, req.params.username, req.body ?? {}));
  });
  api("delete", "/assessments/:id/results/:username", async (req) => {
    const columnId = await seen(req, "assessment", req.params.id);
    return setResultsAnnounced(db, columnId, [req.params.username], () => deleteResult(db, columnId, req.params.username));
  });
  // A cell's note, beside its result and written on its own (gradebook-result-notes
  // D2). `:column` is the sheet's column id: a number, or `test-<id>` for an
  // online test. Answers `{ note }`, since a note changes no proposal.
  api("put", "/courses/:id/notes/:column/:username", async (req) =>
    setNote(db, await seen(req, "course", req.params.id), req.params.column, req.params.username, req.body?.text ?? null)
  );
  api("delete", "/courses/:id/notes/:column/:username", async (req) =>
    deleteNote(db, await seen(req, "course", req.params.id), req.params.column, req.params.username)
  );

  // One test column's evaluation for its class (`test-evaluation`, design D2):
  // a teacher's only, like the sheet. `:column` is the sheet's column key.
  api("get", "/courses/:id/columns/:column/evaluation", async (req) => evaluateColumn(db, await seen(req, "course", req.params.id), req.params.column));

  // ---------------------------------------------------- a student's own view

  api(
    "get",
    "/my/results",
    (req) => resultsOf(db, identityOf(req), { yearId: req.query.year ? idParam(String(req.query.year)) : null }),
    requireIdentity
  );

  // ------------------------------------------------------------------ pages

  // A teacher's pages carry the module's bar (`teacherShell`); a student's own
  // results, which every session can open, do not.
  const page = (path, title, element) =>
    router.get(
      path,
      teacherPage,
      handle(async (req, res) => {
        const { kind, params, context, current = null } = await element(req);
        res.send(await teacherShell({ db, startPage, req, title, context, kind, params, current }));
      })
    );

  page("/courses/:id/gradebook", (t) => t("exam.pages.gradebook"), async (req) => {
    const courseId = await seen(req, "course", req.params.id);
    // A page asking for no semester, or for one there is not, shows the one running now.
    const semester = semesters.includes(req.query.semester) ? req.query.semester : semesterToday(getCourse(db, courseId).year);
    return { kind: "gradebook", params: { course: String(courseId), semester, page: "1" }, context: { courseId, semester }, current: "gradebook" };
  });
  page("/courses/:id/students/:username", (t) => t("exam.pages.student"), async (req) => {
    const courseId = await seen(req, "course", req.params.id);
    // The semester the teacher came from, kept on the way to the neighbours and back.
    const semester = semesters.includes(req.query.semester) ? req.query.semester : null;
    return {
      kind: "gradebook-student",
      params: { course: String(courseId), student: String(req.params.username).toLowerCase(), ...(semester ? { semester } : {}) },
      context: semester ? { courseId, semester } : { courseId },
    };
  });
  page("/courses/:id/students/:username/attempts/:attempt", (t) => t("exam.pages.attemptReview"), async (req) => {
    const courseId = await seen(req, "course", req.params.id);
    return {
      kind: "attempt-review",
      params: { course: String(courseId), student: String(req.params.username).toLowerCase(), attempt: String(idParam(req.params.attempt)) },
      context: { courseId },
    };
  });
  // One of the bar's tabs: the scale of the course the bar has chosen, which the browser's title names.
  // Without a course, or with one the session does not see, there is no page (mcp-write-tools D5).
  page("/scale", (t) => t("exam.pages.scale"), async (req) => {
    const courseId = await seen(req, "course", req.query.course);
    return { kind: "scale", params: { course: String(courseId) }, context: { courseId }, current: "scale" };
  });

  // Everyone's own results, a teacher's included - a teacher is on no roster
  // and finds none - now on the student's Exams page (`/exam/my`).
  router.get("/results", (req, res, next) => (identityOf(req) ? res.redirect("/exam/my") : next("router")));
}
