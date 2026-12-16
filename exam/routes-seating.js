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
 *
 * A sitting's arrangement (seating-groups-and-sitting-arrangement D4) lives
 * under `/sittings/:id/seating`, behind the sitting's visibility: read it,
 * place or swap a student, unseat one, and go back to the class's plan. No
 * bench is changed there. Every write tells the sitting's pages (`notifySeating`).
 */

import { NotFoundError, visibleRecord } from "./classes.js";
import { classScope, holdsStudentImages, requireTeacher, teacherPage } from "./gate.js";
import { withPhotoVersions } from "./photos.js";
import { teacherShell } from "./bar.js";
import { notifySeating } from "./live.js";
import {
  addBench,
  createSeatingPlan,
  deleteSeatingPlan,
  moveBench,
  placeInSitting,
  placeStudent,
  resetSittingArrangement,
  seatingPlan,
  sittingArrangement,
  unseatInSitting,
  unseatStudent,
} from "./seating.js";
import { createUndoStore, offerUndo, withoutBench } from "./undo.js";

/** A record id from the path; anything but a positive integer names nothing. */
function idParam(value) {
  const id = typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
  if (id === null) throw new NotFoundError("exam.errors.noSuchRecord");
  return id;
}

export function registerSeatingRoutes(router, { db, handle, startPage, undo = createUndoStore() }) {
  const seen = async (req, value) => visibleRecord(db, await classScope(db, req), "class", idParam(value));
  // Photo versions only for a session holding the role.
  const options = async (req) => ((await holdsStudentImages(req)) ? { decorate: (people) => withPhotoVersions(db, people), photos: true } : {});
  const api = (method, path, fn) =>
    router[method](
      `/api/classes/:id/seating${path}`,
      requireTeacher,
      handle(async (req, res) => {
        const classId = await seen(req, req.params.id);
        res.json(await fn(classId, req, await options(req), res));
      })
    );

  api("get", "", (classId, req, opts) => seatingPlan(db, classId, opts));
  api("post", "", (classId, req, opts) => createSeatingPlan(db, classId, opts));
  api("delete", "", (classId) => deleteSeatingPlan(db, classId));
  api("post", "/benches", (classId, req, opts) => addBench(db, classId, req.body, opts));
  api("put", "/benches/:bench", (classId, req, opts) => moveBench(db, classId, idParam(req.params.bench), req.body, opts));
  // Can be undone (`undo.js`).
  api("delete", "/benches/:bench", (classId, req, opts, res) =>
    offerUndo(undo, req, res, withoutBench(db, classId, idParam(req.params.bench), opts), { kind: "class", id: classId })
  );
  api("put", "/seats/:username", (classId, req, opts) => placeStudent(db, classId, req.params.username, req.body ?? {}, opts));
  api("delete", "/seats/:username", (classId, req, opts) => unseatStudent(db, classId, req.params.username, opts));

  // A sitting's arrangement: only students move, and each write reaches the sitting's open pages.
  const sitting = (method, path, fn, { write = true } = {}) =>
    router[method](
      `/api/sittings/:id/seating${path}`,
      requireTeacher,
      handle(async (req, res) => {
        const sittingId = visibleRecord(db, await classScope(db, req), "sitting", idParam(req.params.id));
        const answer = fn(sittingId, req, await options(req));
        if (write) notifySeating(sittingId);
        res.json(answer);
      })
    );
  sitting("get", "", (sittingId, req, opts) => sittingArrangement(db, sittingId, opts), { write: false });
  sitting("delete", "", (sittingId, req, opts) => resetSittingArrangement(db, sittingId, opts));
  sitting("put", "/seats/:username", (sittingId, req, opts) => placeInSitting(db, sittingId, req.params.username, req.body ?? {}, opts));
  sitting("delete", "/seats/:username", (sittingId, req, opts) => unseatInSitting(db, sittingId, req.params.username, opts));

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
