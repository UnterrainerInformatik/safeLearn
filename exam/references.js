/**
 * The stored handout paths that no longer name a page (`corpus-references`,
 * nav-name-parser-and-references design D8, D9): of offline tests, projects
 * and homework, and the pages of curricula, lesson plans and courses' info
 * pages (curriculum-and-lesson-plan design D10). A renamed or moved file leaves them behind; nothing here
 * follows a rename by itself. The References page lists them, and the teacher
 * applies one of the pages carrying the same file name.
 */

import path from "node:path";

import { mdFilesMap } from "../obsidian.js";
import { ConflictError, getCourse, inTransaction, InvalidInputError, NotFoundError, scopeSql, visibleRecord } from "./classes.js";
import { hasItemUse } from "./class-curriculum.js";
import { hasCompetences } from "./competences.js";
import { semesterOf } from "./grading.js";
import { handoutResolves } from "./handout.js";
import { followHandout } from "./handout-title.js";
import { hasDoneEarlier, hasNotDone, hasPlanned, hasTestSlides } from "./planned-setup.js";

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

/**
 * The places that hold one path in several rows (design D10), listed once
 * per record and path with the number of rows: `rows` selects `{ id, path,
 * count, courseId }` - `courseId` null for a curriculum, which belongs to no
 * class -, `record` is the kind `visibleRecord` scopes the id by, `update`
 * writes the new path into every row of the record that holds the old one,
 * `follow` into what is kept by that path beside them, uncounted.
 */
const groupedPlaces = Object.freeze({
  // A curriculum's items and the entries of all its forecasts together (lesson-forecast design D8): one line, one correction.
  curriculum: {
    record: "curriculum",
    rows: `SELECT u.id, u.path, COUNT(*) AS count, NULL AS courseId, c.name
           FROM (SELECT b.curriculum_id AS id, i.path FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE i.kind = 'page'
                 UNION ALL
                 SELECT f.curriculum_id AS id, e.path FROM forecast_entry e JOIN forecast_lesson l ON l.id = e.lesson_id JOIN forecast f ON f.id = l.forecast_id WHERE e.path IS NOT NULL) u
           JOIN curriculum c ON c.id = u.id GROUP BY u.id, u.path`,
    update: [
      `UPDATE curriculum_item SET path = ? WHERE kind = 'page' AND path = ?
       AND block_id IN (SELECT id FROM curriculum_block WHERE curriculum_id = ?)`,
      `UPDATE forecast_entry SET path = ? WHERE path = ?
       AND lesson_id IN (SELECT l.id FROM forecast_lesson l JOIN forecast f ON f.id = l.forecast_id WHERE f.curriculum_id = ?)`,
    ],
    // The settings of planned graded work and what its open courses did with it go with the page, unless the page has its own already (assessments-from-planning D2).
    follow: [
      "UPDATE OR IGNORE planned_setup SET path = ? WHERE path = ? AND curriculum_id = ?",
      `UPDATE OR IGNORE course_planned SET path = ? WHERE path = ? AND course_id IN
         (SELECT k.id FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.curriculum_id = ? AND y.closed_at IS NULL)`,
    ],
    // And what its open courses did earlier (course-done-earlier D1).
    earlier: `UPDATE OR IGNORE course_done_earlier SET path = ? WHERE path = ? AND course_id IN
         (SELECT k.id FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.curriculum_id = ? AND y.closed_at IS NULL)`,
    // And what its open courses do not do on purpose (`course-not-done`).
    notDone: `UPDATE OR IGNORE course_not_done SET path = ? WHERE path = ? AND course_id IN
         (SELECT k.id FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.curriculum_id = ? AND y.closed_at IS NULL)`,
    // Its competences go with it, too (curriculum-competences D2); one the page has already stays once.
    ticks: "UPDATE OR IGNORE competence_page SET path = ? WHERE path = ? AND curriculum_id = ?",
    // And so does the mark "test required" of a presentation (slide-tests D1).
    slides: "UPDATE OR IGNORE curriculum_test_slide SET path = ? WHERE path = ? AND curriculum_id = ?",
    // And what a line takes and leaves out of the page in its blocks (`block-page-offers`, design 2).
    use: "UPDATE OR IGNORE line_item_use SET path = ? WHERE path = ? AND block_id IN (SELECT id FROM curriculum_block WHERE curriculum_id = ?)",
    href: (row) => `/exam/curricula/${row.id}`,
  },
  plan: {
    record: "course",
    rows: "SELECT course_id AS id, path, COUNT(*) AS count, course_id AS courseId FROM plan_entry WHERE path IS NOT NULL GROUP BY course_id, path",
    update: "UPDATE plan_entry SET path = ? WHERE path = ? AND course_id = ?",
    follow: ["UPDATE OR IGNORE course_planned SET path = ? WHERE path = ? AND course_id = ?"],
    href: (row) => `/exam/courses/${row.id}/plan`,
  },
  "course-info": {
    record: "course",
    rows: "SELECT id, info_page AS path, 1 AS count, id AS courseId FROM course WHERE info_page IS NOT NULL",
    update: "UPDATE course SET info_page = ? WHERE info_page = ? AND id = ?",
    href: (row) => `/exam/courses/${row.id}`,
  },
});

/** Whether the schema has the curricula and plans yet (045). */
const hasGroupedPlaces = (db) => db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'plan_entry'").get() !== undefined;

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
  if (!hasGroupedPlaces(db)) return found;
  for (const [kind, place] of Object.entries(groupedPlaces)) {
    // A curriculum is every teacher's; a plan and an info page of an open year only, in the scope's classes.
    const sql =
      kind === "curriculum"
        ? `SELECT * FROM (${place.rows}) ORDER BY id, path`
        : `SELECT p.* FROM (${place.rows}) p JOIN course k ON k.id = p.courseId JOIN class c ON c.id = k.class_id
           JOIN school_year y ON y.id = c.school_year_id WHERE y.closed_at IS NULL${filter.sql} ORDER BY p.id, p.path`;
    const rows = kind === "curriculum" ? db.prepare(sql).all() : db.prepare(sql).all(...filter.params);
    for (const row of rows) {
      if (handoutResolves(row.path)) continue;
      const course = row.courseId === null ? null : getCourse(db, row.courseId);
      found.push({
        kind,
        id: row.id,
        part: null,
        label: null,
        count: row.count,
        name: course ? course.subject : row.name,
        className: course ? course.className : null,
        subject: course ? course.subject : null,
        year: course ? course.year.name : null,
        path: row.path,
        href: place.href(row),
        editable: true,
        candidates: pagesOfTheSameName(row.path),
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
  if (typeof kind === "string" && Object.hasOwn(groupedPlaces, kind)) return correctGroup(db, scope, { kind, id, from, to });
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
  // The file name stays, so a name that follows the handout keeps its title; followed anyway, as every handout write is.
  // A test's name follows by its column (offline-test-named-by-handout D2).
  const followed = kind === "test" ? db.prepare("SELECT assessment_id FROM test WHERE id = ?").get(id)?.assessment_id ?? null : id;
  if (followed !== null) followHandout(db, followed);
  console.log(`[exam] Handout of ${kind} ${id}${part === null ? "" : ` (${part})`} corrected: ${from} -> ${to}`);
  return { kind, id, part, path: to };
}

/**
 * Stores the page `to` in place of `from` in every row of one curriculum (the
 * entries of all its forecasts included), one
 * course's plan or one course's info page that holds it (design D10), in one
 * statement, changing no note and no order. Refused as `correctHandout` is.
 */
function correctGroup(db, scope, { kind, id, from, to }) {
  const place = groupedPlaces[kind];
  if (!Number.isInteger(id) || !hasGroupedPlaces(db)) throw new NotFoundError("exam.errors.noSuchRecord");
  visibleRecord(db, scope, place.record, id);
  if (place.record === "course" && getCourse(db, id).year.closed) throw new ConflictError("exam.errors.years.closed");
  const row = db.prepare(`SELECT * FROM (${place.rows}) WHERE id = ? AND path = ?`).get(id, String(from ?? ""));
  if (!row || handoutResolves(row.path)) throw new ConflictError("exam.errors.references.changed", { path: String(from ?? "") });
  if (!handoutResolves(to)) throw new ConflictError("exam.errors.references.gone", { path: String(to ?? "") });
  if (!pagesOfTheSameName(row.path).includes(to)) throw new InvalidInputError("exam.errors.references.otherFile", { path: to });
  const statements = Array.isArray(place.update) ? place.update : [place.update];
  const changed = inTransaction(db, () => {
    const count = statements.reduce((sum, sql) => sum + db.prepare(sql).run(to, from, id).changes, 0);
    if (hasPlanned(db)) for (const sql of place.follow ?? []) db.prepare(sql).run(to, from, id);
    if (place.ticks && hasCompetences(db)) db.prepare(place.ticks).run(to, from, id);
    if (place.slides && hasTestSlides(db)) db.prepare(place.slides).run(to, from, id);
    if (place.earlier && hasDoneEarlier(db)) db.prepare(place.earlier).run(to, from, id);
    if (place.notDone && hasNotDone(db)) db.prepare(place.notDone).run(to, from, id);
    if (place.use && hasItemUse(db)) db.prepare(place.use).run(to, from, id);
    return count;
  });
  console.log(`[exam] ${changed} path(s) of ${kind} ${id} corrected: ${from} -> ${to}`);
  return { kind, id, part: null, path: to, count: Number(changed) };
}
