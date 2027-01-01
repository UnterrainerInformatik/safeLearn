/**
 * The routes of students' photos (`student-photos`, design D2, D4, D7): the
 * photo itself, for a session holding `student-images` and nobody else, and
 * the import page with its API - matching, storing and the summary - for a
 * session that holds the role and acts as a teacher, and the deletions for
 * one that also acts as an admin. Every refusal is a 403 before a byte of a
 * photo is read or written; the page is not there for anyone else at all
 * (`gate.js`).
 *
 * Whose photo a session is served and imports is one answer, `photoStudents`
 * (class-bound-teachers D4, photo-import-without-admin D2): a session that is
 * no admin receives and imports a photo only of a student on the roster of a
 * class it sees - a roster entry marked as left counts. The photo route
 * answers a 404 for anybody else, as for a student without a photo; the
 * matching leaves them out, and storing for one of them is refused with 403.
 */

import express from "express";

import { ForbiddenError, InvalidInputError } from "./classes.js";
import { actsAsAdmin, identityOf, isPhotoStudent, photoImportPage, photoStudents, requirePhotoAdmin, requirePhotoImport, requireStudentImages } from "./gate.js";
import { contextFromQuery, teacherShell } from "./bar.js";
import { deletePhotos, matchPhotos, photoLimitBytes, photoSummary, photoUsername, readPhoto, storePhoto } from "./photos.js";
import { isKnownTeacher, findPerson } from "./roster-source.js";
import { directoryServiceConfigured, heldDirectoryPeople } from "../middlewares/directory-service.js";
import { i18nOf } from "../i18n/server.js";

/**
 * What the directory holds now: whether this instance has one, and its people,
 * null while it holds none. The checks pass a directory of their own.
 */
function heldDirectory() {
  const configured = directoryServiceConfigured();
  return { configured, people: configured ? heldDirectoryPeople() : null };
}

/**
 * The upload's body as raw bytes, whatever type it is declared as - the
 * header decides - and on this route only. Larger than a photo may be is
 * refused with the limit named.
 */
function rawPhoto(req, res, next) {
  express.raw({ type: () => true, limit: photoLimitBytes })(req, res, (error) => {
    if (error?.type === "entity.too.large") {
      i18nOf(req)
        .then(({ t }) => res.status(413).json({ error: t("exam.errors.photos.tooLarge", { kb: photoLimitBytes / 1024 }) }))
        .catch(next);
      return;
    }
    next(error);
  });
}

export function registerPhotoRoutes(router, { db, handle, startPage, directory = heldDirectory }) {
  const directoryPeople = () => directory().people;
  // An API route behind `gate`: the import's behind `requirePhotoImport`, the deletion behind `requirePhotoAdmin`.
  const api = (gate, method, path, ...middleware) => (fn) =>
    router[method](
      `/api${path}`,
      gate,
      ...middleware,
      handle(async (req, res) => {
        res.json(await fn(req));
      })
    );

  // The photo, at a URL carrying its version (`?v=`), so the browser keeps it
  // until it is replaced and no shared cache ever stores it.
  router.get(
    "/photos/:username",
    requireStudentImages,
    handle(async (req, res) => {
      const students = await photoStudents(db, req);
      const photo = isPhotoStudent(students, photoUsername(req.params.username)) ? readPhoto(db, req.params.username) : null;
      if (!photo) {
        res.status(404).set("Cache-Control", "private, no-store").end();
        return;
      }
      res.set({
        "Content-Type": photo.mime,
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
      });
      res.send(photo.image);
    })
  );

  // `mayDelete` says whether the page draws the deletions; the delete route's own gate is the protection.
  api(requirePhotoImport, "get", "/photos/summary")(async (req) => {
    const { configured, people } = directory();
    const [students, admin] = await Promise.all([photoStudents(db, req), actsAsAdmin(req)]);
    return { directory: configured ? (people ? "ready" : "loading") : "unavailable", ...photoSummary(db, people, students), mayDelete: admin };
  });
  api(requirePhotoImport, "post", "/photos/match")(async (req) => matchPhotos(directoryPeople(), req.body?.entries, await photoStudents(db, req)));
  // One confirmed photo. Only a student the directory holds gets one, so
  // neither a teacher nor a username nobody has can be given a photo; and
  // only a student the session imports for - the page never asks for another
  // after the matching, so that is a forged call and a 403.
  api(requirePhotoImport, "put", "/photos/:username", rawPhoto)(async (req) => {
    const username = photoUsername(req.params.username);
    if (username !== null && !isPhotoStudent(await photoStudents(db, req), username)) throw new ForbiddenError("Forbidden");
    const people = directoryPeople();
    if (username === null || !people || !findPerson(people, username) || isKnownTeacher(people, username)) {
      throw new InvalidInputError("exam.errors.photos.noStudent", { username: username ?? "" });
    }
    return storePhoto(db, username, Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0), identityOf(req));
  });
  api(requirePhotoAdmin, "post", "/photos/delete")((req) => {
    const { scope, className, expected } = req.body ?? {};
    return deletePhotos(db, directoryPeople(), { scope, className, expected });
  });

  router.get(
    "/photos",
    photoImportPage,
    handle(async (req, res) => {
      // The bar's choice comes along in the query, as on the pool: choosing a
      // class keeps the import open, with the class chosen.
      const context = contextFromQuery(req.query);
      res.send(await teacherShell({ db, startPage, req, title: (t) => t("exam.pages.photos"), context, kind: "photos", params: {}, current: "photos" }));
    })
  );
}
