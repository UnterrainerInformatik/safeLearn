/**
 * The stored handout paths that no longer name a page (`corpus-references`,
 * nav-name-parser-and-references design D8, D9): of offline tests, projects
 * and homework. A renamed or moved file leaves them behind; nothing here
 * follows a rename by itself. The References page lists them, and the teacher
 * applies one of the pages carrying the same file name.
 */

import path from "node:path";

import { mdFilesMap } from "../obsidian.js";
import { ConflictError, getCourse, InvalidInputError, NotFoundError, scopeSql, visibleRecord } from "./classes.js";
import { semesterOf } from "./grading.js";
import { handoutResolves } from "./handout.js";

/**
 * Every place a handout path is stored, by the kind the page and the route
 * name it with: `rows` selects `{ id, part, name, path, courseId, date }`,
 * `record` is the kind `visibleRecord` scopes the id by, `update` writes the
 * path and nothing else. `part` tells the handouts of one record apart: the
 * test's group, or the id of the project's handout row.
 */
const places = Object.freeze({
  test: {
    record: "test",
    rows: `SELECT t.id, g.part, t.name, CASE g.part WHEN 'A' THEN t.handout_a ELSE t.handout_b END AS path, t.course_id AS courseId, NULL AS date
           FROM test t JOIN (SELECT 'A' AS part UNION ALL SELECT 'B') g`,
    update: { A: "UPDATE test SET handout_a = ? WHERE id = ?", B: "UPDATE test SET handout_b = ? WHERE id = ?" },
    href: (row) => `/exam/tests/${row.id}`,
  },
  project: {
    record: "assessment",
    rows: `SELECT a.id, h.id AS part, a.name, h.path, a.course_id AS courseId, a.held_on AS date, h.position
           FROM project_handout h JOIN assessment a ON a.id = h.assessment_id`,
    update: "UPDATE project_handout SET path = ? WHERE assessment_id = ? AND id = ?",
    href: (row) => `/exam/projects/${row.id}`,
  },
  homework: {
    record: "assessment",
    rows: `SELECT a.id, NULL AS part, a.name, h.path, a.course_id AS courseId, a.held_on AS date
           FROM homework_handout h JOIN assessment a ON a.id = h.assessment_id`,
    update: "UPDATE homework_handout SET path = ? WHERE assessment_id = ?",
    // A homework's handout is chosen in its column's dialog, on the sheet of its semester.
    href: (row, course) => `/exam/courses/${course.id}/gradebook?semester=${semesterOf(row.date, course.year)}`,
  },
});

/** The pages whose file name is the one of `corpusPath`, by their full path. */
function pagesOfTheSameName(corpusPath) {
  const name = path.posix.basename(corpusPath, ".md");
  return Object.hasOwn(mdFilesMap, name) ? [...mdFilesMap[name]].sort() : [];
}

/**
 * The stored handout paths that name no page, of the records `scope` sees:
 * `[{ kind, id, part, label, name, className, subject, year, path, href,
 * editable, candidates }]`. `label` tells the handouts of one record apart for
 * a reader: the test's group or the handout's position, null for a homework.
 * `editable` is false in a closed school year, where nothing can be written,
 * and there are no candidates then.
 */
export function unresolvedHandouts(db, scope) {
  const filter = scopeSql(scope, "k.class_id");
  const found = [];
  for (const [kind, place] of Object.entries(places)) {
    const rows = db
      .prepare(`SELECT p.* FROM (${place.rows}) p JOIN course k ON k.id = p.courseId WHERE p.path IS NOT NULL${filter.sql} ORDER BY p.id, p.part`)
      .all(...filter.params);
    for (const row of rows) {
      if (handoutResolves(row.path)) continue;
      const course = getCourse(db, row.courseId);
      const editable = !course.year.closed;
      found.push({
        kind,
        id: row.id,
        part: row.part,
        label: kind === "project" ? String(row.position) : row.part,
        name: row.name,
        className: course.className,
        subject: course.subject,
        year: course.year.name,
        path: row.path,
        href: place.href(row, course),
        editable,
        candidates: editable ? pagesOfTheSameName(row.path) : [],
      });
    }
  }
  return found;
}

/**
 * Stores the page `to` in place of the stored path `from` of one handout, and
 * changes nothing else of the record. Allowed in every state of a test: it
 * follows the file the teacher chose and chooses no other material, which is
 * why `to` has to carry the same file name. Refused when the scope does not
 * see the record, its year is closed, the stored path is no longer `from` or
 * resolves again, or `to` is no page.
 */
export function correctHandout(db, scope, { kind, id, part = null, from, to } = {}) {
  const place = typeof kind === "string" && Object.hasOwn(places, kind) ? places[kind] : null;
  if (!place || !Number.isInteger(id)) throw new NotFoundError("exam.errors.noSuchRecord");
  visibleRecord(db, scope, place.record, id);
  const row = db.prepare(`SELECT * FROM (${place.rows}) WHERE id = ? AND part IS ?`).get(id, part);
  if (!row || row.path === null) throw new NotFoundError("exam.errors.noSuchRecord");
  if (getCourse(db, row.courseId).year.closed) throw new ConflictError("exam.errors.years.closed");
  if (row.path !== from || handoutResolves(row.path)) throw new ConflictError("exam.errors.references.changed", { path: row.path });
  if (!handoutResolves(to)) throw new ConflictError("exam.errors.references.gone", { path: String(to ?? "") });
  if (!pagesOfTheSameName(row.path).includes(to)) throw new InvalidInputError("exam.errors.references.otherFile", { path: to });
  if (kind === "test") db.prepare(place.update[part]).run(to, id);
  else if (kind === "project") db.prepare(place.update).run(to, id, part);
  else db.prepare(place.update).run(to, id);
  console.log(`[exam] Handout of ${kind} ${id}${part === null ? "" : ` (${part})`} corrected: ${from} -> ${to}`);
  return { kind, id, part, path: to };
}
