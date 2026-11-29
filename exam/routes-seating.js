/**
 * The routes of a class's seating plan (`seating-plan`,
 * live-view-and-seating-plan design D8): the plan, its benches and its seats
 * under `/classes/:id/seating`, and the editable plan's page. Every one is a
 * teacher's and asks the request's class scope first, so a class the session
 * does not see is answered as one that does not exist (`class-teachers`).
 *
 * Each change answers the whole plan, with photo versions for a session that
 * holds `student-images` (`student-photos`) and none otherwise. A closed
 * year's plan is read, never written: its triggers refuse, answered 409.
 */

import { NotFoundError, visibleRecord } from "./classes.js";
import { classScope, holdsStudentImages, requireTeacher, teacherPage } from "./gate.js";
import { withPhotoVersions } from "./photos.js";
import { teacherShell } from "./bar.js";
import {
  addBench,
  createSeatingPlan,
  deleteSeatingPlan,
  moveBench,
  placeStudent,
  removeBench,
  seatingPlan,
  unseatStudent,
} from "./seating.js";

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

export function registerSeatingRoutes(router, { db, handle, startPage }) {
  const seen = async (req, value) => visibleRecord(db, await classScope(db, req), "class", idParam(value));
  // Photo versions only for a session holding the role.
  const options = async (req) => ((await holdsStudentImages(req)) ? { decorate: (people) => withPhotoVersions(db, people), photos: true } : {});
  const api = (method, path, fn) =>
    router[method](
      `/api/classes/:id/seating${path}`,
      requireTeacher,
      handle(async (req, res) => {
        const classId = await seen(req, req.params.id);
        res.json(await fn(classId, req, await options(req)));
      })
    );

  api("get", "", (classId, req, opts) => seatingPlan(db, classId, opts));
  api("post", "", (classId, req, opts) => createSeatingPlan(db, classId, opts));
  api("delete", "", (classId) => deleteSeatingPlan(db, classId));
  api("post", "/benches", (classId, req, opts) => addBench(db, classId, req.body, opts));
  api("put", "/benches/:bench", (classId, req, opts) => moveBench(db, classId, idParam(req.params.bench), req.body, opts));
  api("delete", "/benches/:bench", (classId, req, opts) => removeBench(db, classId, idParam(req.params.bench), opts));
  api("put", "/seats/:username", (classId, req, opts) => placeStudent(db, classId, req.params.username, req.body ?? {}, opts));
  api("delete", "/seats/:username", (classId, req, opts) => unseatStudent(db, classId, req.params.username, opts));

  // The editable plan, in the module's frame with the class chosen in the bar.
  router.get(
    "/classes/:id/seating",
    teacherPage,
    handle(async (req, res) => {
      const classId = await seen(req, req.params.id);
      res.send(
        await teacherShell({
          db,
          startPage,
          req,
          title: (t) => t("exam.pages.seating"),
          context: { classId },
          kind: "seating",
          params: { class: String(classId) },
        })
      );
    })
  );
}
