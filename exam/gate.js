/**
 * Who a request is, as far as the module is concerned, and whether it acts as a
 * teacher (design.md, D5).
 *
 * The teacher question is the one the content asks for `@@@ teacher`:
 * `hasSomeRoles(req, ["teacher"], true)`, with `allowOverride`, so a teacher in
 * student view is a student here too. The role set is rebuilt per request, so
 * switching the view back restores everything without a new login.
 */

import { hasSomeRoles, identityOf } from "../utils.js";
import { getPermissionContext } from "../permission-context.js";

// The identity rule lives beside `hasSomeRoles`, so the admin pages share it
// without depending on this module (teacher-admin-pages, design D1).
export { identityOf };

/** Whether the request acts as a teacher, after the student-view downgrade. */
export function actsAsTeacher(req) {
  return hasSomeRoles(req, ["teacher"], true);
}

/**
 * Whether the request acts as an admin, after the student-view downgrade. An
 * admin passes every role check of the content, so the role itself is asked
 * here: a teacher who is no admin answers false.
 */
export function actsAsAdmin(req) {
  return hasSomeRoles(req, ["admin"], true);
}

/** The client role that lets a session see students' photos (`student-images`). */
export const studentImagesRole = "student-images";

/**
 * Whether the session holds the client role `student-images` (student-photos
 * design D2). Read from the full role set - the merged client roles and
 * directory groups - and not through `hasSomeRoles`, which lets an admin pass
 * every role check: here the role alone decides, an admin without it sees no
 * photo. The student-view downgrade is not applied: every page that shows a
 * photo is a teacher's page, which the downgrade closes already.
 */
export async function holdsStudentImages(req) {
  if (!identityOf(req)) return false;
  const context = await getPermissionContext(req);
  return context.full.roles.has(studentImagesRole);
}

/** The scope of a session that sees every class: an admin's (class-bound-teachers D2). */
export const everyClass = Object.freeze({ all: true, classIds: null });

const scopes = new WeakMap();

/**
 * Which classes the request sees (`class-teachers`, class-bound-teachers D2):
 * `everyClass` for a session acting as an admin, otherwise
 * `{ all: false, classIds }` with the ids of the classes its username is
 * entered in. Resolved once per request and kept on it, so every lookup and
 * every list of the request asks the same answer; the next request asks the
 * database anew, so an entry takes effect without a new login.
 */
export function classScope(db, req) {
  if (!scopes.has(req)) {
    scopes.set(
      req,
      actsAsAdmin(req).then((admin) => {
        if (admin) return everyClass;
        const username = identityOf(req);
        const rows = username ? db.prepare("SELECT class_id FROM class_teacher WHERE username = ?").all(username.toLowerCase()) : [];
        return Object.freeze({ all: false, classIds: new Set(rows.map((row) => row.class_id)) });
      })
    );
  }
  return scopes.get(req);
}

/** The students of a session that sees every class: all of them (photo-import-without-admin D2). */
export const everyStudent = Object.freeze({ all: true, usernames: null });

/**
 * The students on a roster of a class `username` is entered in as a teacher,
 * a roster entry marked as left included, as `{ all: false, usernames }`.
 * Read from the database at the moment of the call.
 */
export function studentsOfTeacher(db, username) {
  const rows =
    typeof username === "string" && username
      ? db
          .prepare("SELECT DISTINCT r.username FROM roster_entry r JOIN class_teacher t ON t.class_id = r.class_id WHERE t.username = ?")
          .all(username.toLowerCase())
      : [];
  return Object.freeze({ all: false, usernames: new Set(rows.map((row) => row.username)) });
}

/**
 * Whose photo the request is served and may import (photo-import-without-admin
 * D2): `everyStudent` for a session that sees every class, otherwise the
 * students on a roster of a class it sees. The photo route, the import's
 * matching, storing and summary and the MCP import all ask this one answer,
 * so seeing and importing cannot drift apart.
 */
export async function photoStudents(db, req) {
  const scope = await classScope(db, req);
  return scope.all ? everyStudent : studentsOfTeacher(db, identityOf(req));
}

/** Whether `username` is among `students` (an answer of `photoStudents`). */
export function isPhotoStudent(students, username) {
  return students.all || (typeof username === "string" && students.usernames.has(username));
}

function refuse(req, res) {
  res.status(403).json({ error: "Forbidden" });
}

/**
 * Lets a request through only when it acts as a teacher. Everything else is
 * refused with 403 and reaches no handler - hiding an element is not the
 * protection, this is.
 */
export function requireTeacher(req, res, next) {
  actsAsTeacher(req)
    .then((teacher) => {
      if (teacher && identityOf(req)) next();
      else refuse(req, res);
    })
    .catch(next);
}

/**
 * Lets a request through only when it acts as a teacher and as an admin: the
 * writes that take back what students have written (`online-test`, admin
 * corrections). Everything else is refused with 403.
 */
export function requireAdmin(req, res, next) {
  Promise.all([actsAsTeacher(req), actsAsAdmin(req)])
    .then(([teacher, admin]) => {
      if (teacher && admin && identityOf(req)) next();
      else refuse(req, res);
    })
    .catch(next);
}

/**
 * Lets a request through only when it holds `student-images`; refused with
 * 403 otherwise, before a byte of a photo is read.
 */
export function requireStudentImages(req, res, next) {
  holdsStudentImages(req)
    .then((holds) => {
      if (holds) next();
      else refuse(req, res);
    })
    .catch(next);
}

/**
 * Lets a request through only when it holds `student-images` and acts as a
 * teacher: the photo import - its summary, matching and storing. Acting as an
 * admin is not asked (photo-import-without-admin D1); whose photo such a
 * session imports is `photoStudents`' answer. 403 otherwise.
 */
export function requirePhotoImport(req, res, next) {
  Promise.all([holdsStudentImages(req), actsAsTeacher(req)])
    .then(([holds, teacher]) => {
      if (holds && teacher && identityOf(req)) next();
      else refuse(req, res);
    })
    .catch(next);
}

/** The import page's gate: anyone but `requirePhotoImport`'s sessions lands where a path with nothing behind it lands. */
export function photoImportPage(req, res, next) {
  Promise.all([holdsStudentImages(req), actsAsTeacher(req)])
    .then(([holds, teacher]) => {
      if (holds && teacher && identityOf(req)) next();
      else next("router");
    })
    .catch(next);
}

/**
 * Lets a request through only when it holds `student-images` and acts as a
 * teacher and an admin: deleting photos, and nothing else. 403 otherwise.
 */
export function requirePhotoAdmin(req, res, next) {
  Promise.all([holdsStudentImages(req), actsAsTeacher(req), actsAsAdmin(req)])
    .then(([holds, teacher, admin]) => {
      if (holds && teacher && admin) next();
      else refuse(req, res);
    })
    .catch(next);
}

/**
 * The gate for a module page rather than an API: a session not acting as a
 * teacher leaves the module's router and lands where a path with nothing
 * behind it lands, so the page is not shown, as for a student, and does not
 * reveal that it exists.
 */
export function teacherPage(req, res, next) {
  actsAsTeacher(req)
    .then((teacher) => {
      if (teacher && identityOf(req)) next();
      else next("router");
    })
    .catch(next);
}

/**
 * Lets a request through only when it does not act as a teacher, so a teacher
 * in student view passes and one in teacher view does not. This is the outer
 * gate only: every student action also checks the course's roster, which no
 * teacher is on, so a downgraded teacher still cannot write a test.
 */
export function requireStudent(req, res, next) {
  actsAsTeacher(req)
    .then((teacher) => {
      if (!teacher && identityOf(req)) next();
      else refuse(req, res);
    })
    .catch(next);
}

/**
 * What the session behind a long-lived request is now: `ok` while it is still
 * there with the same identity - and, with `teacher`, still acts as a teacher
 * after the student-view downgrade - `refused` otherwise, and `renew` when its
 * access token is about to expire. Used by the module's event streams.
 *
 * The session is read from its store as a copy, never through `req.session`,
 * which this request would write back over newer changes when it ends; the
 * permission context is built anew from that copy, so a switch to the
 * student view made by another request counts. Renewing the tokens is left to
 * an ordinary request: the stream asks the client to reconnect instead.
 */
export function sessionNow(req, { teacher = false } = {}) {
  return new Promise((resolve) => {
    if (!req.sessionStore || !req.sessionID) {
      resolve("refused");
      return;
    }
    req.sessionStore.get(req.sessionID, (error, stored) => {
      const user = stored?.passport?.user;
      if (error || !user) {
        resolve("refused");
        return;
      }
      const probe = { user, session: stored };
      if (!identityOf(probe) || identityOf(probe) !== identityOf(req)) {
        resolve("refused");
        return;
      }
      const exp = user.accessTokenDecoded?.exp;
      if (typeof exp !== "number" || exp - Date.now() / 1000 <= 60) {
        resolve("renew");
        return;
      }
      if (!teacher) {
        resolve("ok");
        return;
      }
      actsAsTeacher(probe).then(
        (acting) => resolve(acting ? "ok" : "refused"),
        () => resolve("refused")
      );
    });
  });
}
