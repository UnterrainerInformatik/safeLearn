/**
 * Photo imports started over MCP (`mcp-photo-import`, mcp-write-tools D9):
 * held in memory between the one-time upload of a WebUntis export and the
 * confirmation, never in the database, never in the corpus.
 *
 * `begin` hands out a random token for one upload within 15 minutes, bound
 * to the person who started the import. The upload route (outside every
 * browser session, authorized by the token alone) checks each photo as the
 * import page does (`checkPhoto`), matches the metadata once (`matchPhotos`)
 * and holds the bytes by key. Every answer, of the route and of the tools,
 * gives counts and usernames only - no name, no image. Confirming stores the
 * matched photos and the chosen ambiguous ones in one transaction and drops
 * the import; discarding or expiry drops it without storing anything.
 *
 * The upload has no session, so an import carries its starter's scope
 * (photo-import-without-admin D6): `begin` records whether the starter sees
 * every class, the upload matches within the students the starter imports
 * for, read from the database at that moment, and confirming asks the
 * confirming request's students again.
 */

import { randomBytes } from "node:crypto";
import express from "express";

import { ConflictError, ForbiddenError, inTransaction, InvalidInputError, NotFoundError, readableMessage } from "./classes.js";
import { everyStudent, isPhotoStudent, studentsOfTeacher } from "./gate.js";
import { checkPhoto, matchPhotos, photoUsername, storePhoto } from "./photos.js";
import { i18nOf } from "../i18n/server.js";

/** How long an import waits for its upload, and then for its confirmation. */
export const photoImportTtlMs = 15 * 60 * 1000;

/** The largest export file the upload takes, as express reads it. */
export const photoUploadLimit = "20mb";

/** The export's format (`tools/webuntis-photos.md`, student-photos D5). */
export const exportFormat = Object.freeze({ format: "safelearn-student-photos", version: 1 });

/** The path an import's file is uploaded to. */
export const uploadPath = (token) => `/exam/api/photo-imports/${token}`;

/**
 * A store of photo imports. `now` answers the time in ms; the checks pass
 * their own. Each import is `{ id, token, owner, everyClass, expiresAt,
 * state, held }`: `state` is `waiting` until the upload and `uploaded` after
 * it, `everyClass` whether its starter saw every class when it began.
 */
export function createPhotoImports({ now = () => Date.now() } = {}) {
  const imports = new Map();
  let lastId = 0;

  const expired = (entry) => entry.expiresAt <= now();
  const live = (entry) => (entry && !expired(entry) ? entry : null);

  return {
    /** Starts an import for `owner`, who sees every class or not: its id, its token and when it expires. */
    begin(owner, { everyClass = false } = {}) {
      lastId += 1;
      const entry = { id: lastId, token: randomBytes(32).toString("base64url"), owner, everyClass: everyClass === true, expiresAt: now() + photoImportTtlMs, state: "waiting", held: null };
      imports.set(entry.id, entry);
      return entry;
    },
    /** The import still waiting for its upload under `token`, or null. */
    waitingFor(token) {
      if (typeof token !== "string" || token.length === 0) return null;
      for (const entry of imports.values()) if (entry.token === token && entry.state === "waiting") return live(entry);
      return null;
    },
    /** Holds `held` for the import, which takes no further upload; its time starts anew for the confirmation. */
    hold(entry, held) {
      entry.state = "uploaded";
      entry.held = held;
      entry.expiresAt = now() + photoImportTtlMs;
    },
    /** The import `id` of `owner`, refused as not found for anyone else and once it is gone. */
    of(id, owner) {
      const entry = live(imports.get(id));
      if (!entry || entry.owner !== owner) throw new NotFoundError("exam.errors.photos.noImport", { id });
      return entry;
    },
    /** Drops the import `id`. */
    drop(id) {
      imports.delete(id);
    },
    /** Drops every expired import; answers how many. */
    sweep() {
      let dropped = 0;
      for (const [id, entry] of imports) {
        if (expired(entry)) {
          imports.delete(id);
          dropped += 1;
        }
      }
      return dropped;
    },
    /** How many imports are held, for the checks. */
    get size() {
      return imports.size;
    },
  };
}

/** The bytes of a `data:image/...;base64,` URL, or null. */
function dataUrlBytes(value) {
  const match = typeof value === "string" ? /^data:image\/[a-z.+-]+;base64,([A-Za-z0-9+/=\s]+)$/i.exec(value) : null;
  return match ? Buffer.from(match[1].replace(/\s/g, ""), "base64") : null;
}

/** A class name as the counts group it. */
function className(value) {
  return typeof value === "string" && value.trim() ? value.trim().toUpperCase() : "?";
}

/**
 * Reads an uploaded export into what an import holds: per key the photo's
 * bytes and class, the failed keys, and the matching's verdict within
 * `students` (`photoStudents`). Refused as malformed when the file is not an
 * export of the expected format.
 */
export function readExport(db, people, body, students = everyStudent) {
  if (body === null || typeof body !== "object" || body.format !== exportFormat.format || body.version !== exportFormat.version || !Array.isArray(body.students)) {
    throw new InvalidInputError("exam.errors.photos.exportFormat");
  }
  const photos = new Map();
  const failed = [];
  const entries = [];
  body.students.forEach((student, index) => {
    const key = `s${index + 1}`;
    const klass = className(student?.class);
    try {
      const bytes = dataUrlBytes(student?.image);
      if (!bytes) throw new InvalidInputError("exam.errors.photos.notAnImage");
      checkPhoto(bytes);
      photos.set(key, { bytes, class: klass });
      entries.push({ key, file: null, class: student.class, familyName: student.familyName, givenName: student.givenName });
    } catch (error) {
      if (!(error instanceof InvalidInputError)) throw error;
      failed.push({ key, class: klass });
    }
  });
  const verdict = matchPhotos(people, entries, students);
  return { photos, failed, matched: verdict.matched, ambiguous: verdict.ambiguous, unmatched: verdict.unmatched };
}

/**
 * What an uploaded import may tell: counts per class - matched, ambiguous,
 * unmatched, failed and how many matched ones replace a stored photo - and,
 * for the ambiguous photos only, their key with the candidates' usernames.
 * No name, no image.
 */
export function importReport(db, entry) {
  if (entry.state !== "uploaded") return { importId: entry.id, state: entry.state, expiresAt: new Date(entry.expiresAt).toISOString() };
  const { photos, failed, matched, ambiguous, unmatched } = entry.held;
  const classes = {};
  const count = (klass, field) => {
    classes[klass] ??= { matched: 0, ambiguous: 0, unmatched: 0, failed: 0, replacing: 0 };
    classes[klass][field] += 1;
  };
  const stored = new Set(db.prepare("SELECT username FROM student_photo").all().map((row) => row.username));
  for (const { key, person } of matched) {
    count(photos.get(key).class, "matched");
    if (stored.has(person.username)) count(photos.get(key).class, "replacing");
  }
  for (const { key } of ambiguous) count(photos.get(key).class, "ambiguous");
  for (const { key } of unmatched) count(photos.get(key).class, "unmatched");
  for (const { class: klass } of failed) count(klass, "failed");
  return {
    importId: entry.id,
    state: entry.state,
    expiresAt: new Date(entry.expiresAt).toISOString(),
    classes,
    ambiguous: ambiguous.map(({ key, candidates }) => ({ key, class: photos.get(key).class, candidates: candidates.map((candidate) => candidate.username) })),
  };
}

/**
 * Stores an uploaded import's matched photos and the ambiguous ones with a
 * username chosen from their candidates (`choices`: `[{ key, username }]`),
 * in one transaction, as `importedBy`; then drops the import. Answers how
 * many were stored and how many ambiguous ones were skipped.
 *
 * `students` is whose photo the confirming request imports now: with one
 * photo to be stored outside it - the teacher was taken out of a class since
 * the upload - the confirmation is refused with 403, nothing is stored and
 * the import is left to expire.
 */
export function confirmImport(db, store, entry, choices, importedBy, students = everyStudent) {
  if (entry.state !== "uploaded") throw new ConflictError("exam.errors.photos.notUploaded");
  const { photos, matched, ambiguous, unmatched, failed } = entry.held;
  const chosen = new Map();
  const problems = [];
  (Array.isArray(choices) ? choices : []).forEach((choice, index) => {
    const candidates = ambiguous.find((item) => item.key === choice?.key)?.candidates.map((candidate) => candidate.username) ?? null;
    const username = photoUsername(choice?.username);
    if (candidates === null) problems.push({ index, field: "key" });
    else if (username === null || !candidates.includes(username)) problems.push({ index, field: "username" });
    else chosen.set(choice.key, username);
  });
  if (problems.length > 0) throw new InvalidInputError("exam.errors.photos.choice", { key: String(choices[problems[0].index]?.key ?? "") });
  const writes = [...matched.map(({ key, person }) => [key, person.username]), ...chosen.entries()];
  if (writes.some(([, username]) => !isPhotoStudent(students, username))) throw new ForbiddenError("Forbidden");
  inTransaction(db, () => {
    for (const [key, username] of writes) storePhoto(db, username, photos.get(key).bytes, importedBy);
  });
  store.drop(entry.id);
  return { stored: writes.length, skipped: ambiguous.length - chosen.size, unmatched: unmatched.length, failed: failed.length };
}

/**
 * The upload route's handler (mcp-write-tools D9): `POST <uploadPath(token)>`
 * with the export as JSON of at most `photoUploadLimit`. Mounted by `app.js`
 * ahead of the body parsers and of every browser session, so the token alone
 * authorizes it. A token no waiting import holds - unknown, used or expired -
 * is answered as a path with nothing behind it.
 */
export function photoUploadHandler({ db, store, directory }) {
  const json = express.json({ limit: photoUploadLimit, type: () => true });
  // The refusal in the reader's language, as every other route words its refusals.
  const answer = (req, res, status, key, params = {}) =>
    i18nOf(req)
      .then((i18n) => res.status(status).json({ error: readableMessage({ key, params }, i18n) }))
      .catch(() => res.status(status).json({ error: key }));
  return (req, res) => {
    const entry = store.waitingFor(req.params.token);
    res.set("Cache-Control", "no-store");
    if (!entry) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    json(req, res, (error) => {
      if (error?.type === "entity.too.large") {
        answer(req, res, 413, "exam.errors.photos.exportTooLarge", { limit: photoUploadLimit });
        return;
      }
      if (error) {
        answer(req, res, 400, "exam.errors.photos.exportFormat");
        return;
      }
      // Asked again: another upload may have taken the token meanwhile.
      if (store.waitingFor(req.params.token) !== entry) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      try {
        // Within the students the starter imports for, as the database has them now.
        const students = entry.everyClass ? everyStudent : studentsOfTeacher(db, entry.owner);
        const held = readExport(db, directory().people, req.body, students);
        store.hold(entry, held);
        res.json(importReport(db, entry));
      } catch (thrown) {
        if (thrown instanceof InvalidInputError) answer(req, res, 400, thrown.key ?? "exam.errors.photos.exportFormat", thrown.params ?? {});
        else if (thrown instanceof ConflictError) answer(req, res, 409, thrown.key ?? "exam.errors.photos.directoryNotReady", thrown.params ?? {});
        else {
          console.error("[exam] A photo upload failed:", thrown);
          res.status(500).json({ error: "The upload could not be read." });
        }
      }
    });
  };
}
