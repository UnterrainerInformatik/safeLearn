/**
 * The routes of a project's handouts (`project-handout`, project-handouts
 * design D4, D10): the project page and its data, the handouts, the groups,
 * the variables, the planned start, starting and ending, and copying the
 * project into another course. Creating and deleting a project stay the
 * gradebook's column routes.
 *
 * Every route is a teacher's: the API refuses any other session with 403 -
 * a teacher in student view included -, and the page is not there for it
 * (`gate.js`). Every route naming a project asks the request's scope first
 * (`class-teachers`), so a project of a class the teacher is not entered in
 * is answered as one that does not exist. The handouts' preview, solution
 * page and prints, and the student's handout, are `routes-handout.js`'s.
 */

import {
  addProjectHandout,
  distributeProjectGroups,
  endProject,
  getProject,
  moveProjectHandout,
  projectCopyTargets,
  removeProjectHandout,
  replaceProjectHandout,
  setProjectGroup,
  setProjectGroups,
  setProjectPlannedStart,
  setProjectVariables,
  startProject,
} from "./projects.js";
import { ConflictError, InvalidInputError, NotFoundError, visibleRecord } from "./classes.js";
import { classScope, identityOf, requireTeacher, teacherPage } from "./gate.js";
import { teacherShell } from "./bar.js";
import { copyProjectWithAssignment, courseBinding, createHandoutAssignment, handoutSlugLeftBehind, retryAssignment } from "./submissions.js";
import { keepsTeams, projectKind } from "./submission-link.js";
import { keepsTeamsFor, reconcileOnOpen, retryTeams } from "./group-sync.js";
import { i18nOf } from "../i18n/server.js";

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

/** A handout's position from the path: 1 to 10; anything else names no handout. */
function positionParam(value) {
  if (typeof value !== "string" || !/^([1-9]|10)$/.test(value)) throw new NotFoundError("exam.errors.handouts.none");
  return Number(value);
}

export function registerProjectRoutes(router, { db, handle, startPage }) {
  const api = (method, path, fn) =>
    router[method](
      `/api${path}`,
      requireTeacher,
      handle(async (req, res) => {
        res.json(await fn(req));
      })
    );
  // The project from the path, refused as missing outside the request's scope.
  const project = async (req) => visibleRecord(db, await classScope(db, req), "assessment", idParam(req.params.id));

  // `?open=1`: the page was opened; its group teams are synced first, at most every five minutes (submission-groups D3).
  api("get", "/projects/:id", async (req) => {
    const id = await project(req);
    if (req.query.open === "1") await reconcileOnOpen(db, id);
    return getProject(db, id);
  });
  // The handouts: one added at the end, one's file replaced, one removed, one moved to another place.
  // With one assignment per group, an added handout gets its own assignment unless `assignment` is false, with `template` (submission-groups D7).
  api("post", "/projects/:id/handouts", async (req) => {
    const id = await project(req);
    const answer = addProjectHandout(db, id, req.body?.path);
    const perGroup = keepsTeams() && projectKind(db, id)?.kind === "team_per_group";
    if (!perGroup || req.body?.assignment === false || !courseBinding(db, answer.courseId)) return answer;
    const position = answer.handouts.length;
    await createHandoutAssignment(db, id, position, { template: req.body?.template, by: identityOf(req) });
    return { ...getProject(db, id), classReadable: answer.classReadable, moved: answer.moved };
  });
  api("put", "/projects/:id/handouts/:position", async (req) => replaceProjectHandout(db, await project(req), positionParam(req.params.position), req.body?.path));
  // Removing names the slug of the handout's own assignment, which stays on the platform (submission-groups D2).
  api("delete", "/projects/:id/handouts/:position", async (req) => {
    const id = await project(req);
    const position = positionParam(req.params.position);
    const handout = db.prepare("SELECT id FROM project_handout WHERE assessment_id = ? AND position = ?").get(id, position);
    const slug = handout ? handoutSlugLeftBehind(db, handout.id) : null;
    const answer = removeProjectHandout(db, id, position);
    return slug ? { ...answer, assignmentSlug: slug } : answer;
  });
  api("put", "/projects/:id/handouts/:position/place", async (req) =>
    moveProjectHandout(db, await project(req), positionParam(req.params.position), req.body?.to)
  );
  // The groups: one student's, a list, or every student evenly at random.
  api("put", "/projects/:id/groups/:username", async (req) => setProjectGroup(db, await project(req), req.params.username, req.body?.group));
  api("put", "/projects/:id/groups", async (req) => setProjectGroups(db, await project(req), req.body?.groups));
  api("post", "/projects/:id/groups/distribute", async (req) => distributeProjectGroups(db, await project(req)));
  api("put", "/projects/:id/variables", async (req) => setProjectVariables(db, await project(req), req.body?.values));
  api("put", "/projects/:id/planned-start", async (req) => setProjectPlannedStart(db, await project(req), req.body?.date ?? null));
  api("post", "/projects/:id/start", async (req) => startProject(db, await project(req)));
  api("post", "/projects/:id/end", async (req) => endProject(db, await project(req)));
  // Group assignments (submission-groups), while the platform keeps teams: a handout's missing
  // assignment, and the retry of the project's failed assignments and teams.
  if (keepsTeams()) {
    api("post", "/projects/:id/handouts/:position/assignment", async (req) => {
      const id = await project(req);
      await createHandoutAssignment(db, id, positionParam(req.params.position), { template: req.body?.template, by: identityOf(req) });
      return getProject(db, id);
    });
    api("post", "/projects/:id/teams/retry", async (req) => {
      const id = await project(req);
      if (!keepsTeamsFor(db, id)) throw new ConflictError("exam.errors.submission.none");
      const failed = db.prepare("SELECT 1 FROM submission_assignment WHERE assessment_id = ? AND state IN ('failed', 'stale', 'pending')").get(id);
      if (failed) await retryAssignment(db, id);
      await retryTeams(db, id);
      return getProject(db, id);
    });
  }
  // Copying into a course (design D10): the courses it can go to, and the
  // copy. Source and target are both looked up in the request's scope.
  api("get", "/projects/:id/copy-targets", async (req) => projectCopyTargets(db, await project(req), await classScope(db, req)));
  api("post", "/projects/:id/copy", async (req) => {
    const { courseId, name, date, assignment } = req.body ?? {};
    const sourceId = await project(req);
    if (!Number.isInteger(courseId) || courseId < 1) throw new InvalidInputError("exam.errors.tests.copyCourse");
    const target = visibleRecord(db, await classScope(db, req), "course", courseId);
    // A copy into a bound course gets its own assignment, on by default (`submission-platform`), of the source's kind (`submission-groups`).
    return copyProjectWithAssignment(db, sourceId, target, { name, date, assignment, lang: (await i18nOf(req)).lang, by: identityOf(req) });
  });

  // The project's page, with its course chosen in the bar. A column of
  // another kind lands where a path with nothing behind it lands.
  router.get(
    "/projects/:id",
    teacherPage,
    handle(async (req, res, next) => {
      const id = await project(req);
      const column = db.prepare("SELECT kind, course_id, name FROM assessment WHERE id = ?").get(id);
      if (column?.kind !== "project") {
        next();
        return;
      }
      res.send(
        await teacherShell({
          db,
          startPage,
          req,
          title: column.name,
          context: { courseId: column.course_id },
          kind: "project",
          params: { project: String(id) },
          current: "tests",
        })
      );
    })
  );
}
