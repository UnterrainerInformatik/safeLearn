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
import { InvalidInputError, NotFoundError, visibleRecord } from "./classes.js";
import { classScope, requireTeacher, teacherPage } from "./gate.js";
import { teacherShell } from "./bar.js";
import { copyProjectWithAssignment } from "./submissions.js";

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

  api("get", "/projects/:id", async (req) => getProject(db, await project(req)));
  // The handouts: one added at the end, one's file replaced, one removed, one moved to another place.
  api("post", "/projects/:id/handouts", async (req) => addProjectHandout(db, await project(req), req.body?.path));
  api("put", "/projects/:id/handouts/:position", async (req) => replaceProjectHandout(db, await project(req), positionParam(req.params.position), req.body?.path));
  api("delete", "/projects/:id/handouts/:position", async (req) => removeProjectHandout(db, await project(req), positionParam(req.params.position)));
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
  // Copying into a course (design D10): the courses it can go to, and the
  // copy. Source and target are both looked up in the request's scope.
  api("get", "/projects/:id/copy-targets", async (req) => projectCopyTargets(db, await project(req), await classScope(db, req)));
  api("post", "/projects/:id/copy", async (req) => {
    const { courseId, name, date, assignment } = req.body ?? {};
    const sourceId = await project(req);
    if (!Number.isInteger(courseId) || courseId < 1) throw new InvalidInputError("exam.errors.tests.copyCourse");
    const target = visibleRecord(db, await classScope(db, req), "course", courseId);
    // A copy into a bound course gets its own assignment, on by default (`submission-platform`).
    return copyProjectWithAssignment(db, sourceId, target, { name, date, assignment });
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
