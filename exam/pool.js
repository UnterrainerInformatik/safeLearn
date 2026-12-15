/**
 * The question pool as teachers read it (`question-pool`): the category tree,
 * a text search, one question with its correct answers and its usage history,
 * and the images the questions embed. Everything here is a teacher's; the only
 * other reader of an image is a student inside an open attempt containing it,
 * or in the review of such an attempt once its sitting is over, which
 * `studentMaySeeImage` decides.
 *
 * Reads are synchronous, like every other read of the module (design.md, D2).
 * The pool is about a hundred questions, so the search filters in process
 * rather than through an index.
 */

import { NotFoundError, seesClass } from "./classes.js";
import { reviewOpenCondition } from "./attempts.js";
import { pendingTestsWith } from "./tests.js";

const entities = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/** The words of a stored text, without its markup, for searching. */
export function plainText(html) {
  return String(html)
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (entity) => entities[entity])
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The tree, as nested nodes in their stored order: each with both names, its
 * children, and how many questions it holds - `questions` directly, `total`
 * with every category below it. Retired questions are not counted there;
 * `empty` says whether it holds nothing at all, retired questions included,
 * which is when it can be deleted.
 */
export function categoryTree(db) {
  const rows = db
    .prepare(
      `SELECT c.id, c.parent_id AS parentId, c.name_de AS nameDe, c.name_en AS nameEn,
         (SELECT COUNT(*) FROM question q WHERE q.category_id = c.id AND q.retired = 0) AS questions,
         NOT EXISTS (SELECT 1 FROM question q WHERE q.category_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM question_category k WHERE k.parent_id = c.id) AS empty
       FROM question_category c ORDER BY c.position, c.id`
    )
    .all();
  const nodes = new Map(rows.map((row) => [row.id, { ...row, empty: row.empty === 1, children: [] }]));
  const roots = [];
  for (const node of nodes.values()) {
    if (node.parentId === null) roots.push(node);
    else nodes.get(node.parentId)?.children.push(node);
  }
  const total = (node) => (node.total = node.questions + node.children.reduce((sum, child) => sum + total(child), 0));
  roots.forEach(total);
  return roots;
}

/** The ids of `categoryId` and every category below it. */
export function categoryAndBelow(db, categoryId) {
  return new Set(
    db
      .prepare(
        `WITH RECURSIVE below (id) AS (
           SELECT id FROM question_category WHERE id = ?
           UNION ALL SELECT c.id FROM question_category c JOIN below b ON c.parent_id = b.id
         ) SELECT id FROM below`
      )
      .all(categoryId)
      .map((row) => row.id)
  );
}

/** Where an imported question came from; all null for any other. */
const importColumns = "i.imported_at AS importedAt, i.imported_by AS importedBy, i.file_name AS importFileName";

/**
 * Each category's path from the root, in both languages, by id. The map is in
 * the tree's order from top to bottom: a category before its subcategories,
 * and those before its next sibling (pool-by-teaching-unit design D4).
 */
function categoryPaths(db) {
  const rows = db.prepare("SELECT id, parent_id AS parentId, name_de AS nameDe, name_en AS nameEn FROM question_category ORDER BY position, id").all();
  const childrenOf = new Map();
  for (const row of rows) {
    if (!childrenOf.has(row.parentId)) childrenOf.set(row.parentId, []);
    childrenOf.get(row.parentId).push(row);
  }
  const paths = new Map();
  const walk = (parentId, parent) => {
    for (const row of childrenOf.get(parentId) ?? []) {
      const path = { de: [...parent.de, row.nameDe], en: [...parent.en, row.nameEn] };
      paths.set(row.id, path);
      walk(row.id, path);
    }
  };
  walk(null, { de: [], en: [] });
  return paths;
}

/**
 * The questions of a category and everything below it - all of them without
 * `categoryId` - whose name, text or answers contain `query` in either
 * language, ignoring case. Retired questions only with `includeRetired`, and
 * only those not reviewed yet with `onlyUnreviewed`. Each comes with its
 * category's path, how often and when it was last used, so the list can be
 * read while choosing questions for a test, and where it was imported from.
 * They come in the order of the category tree from top to bottom, and within a
 * category in its own order. With `courseId` each also carries
 * `usedInClassOn`: the latest date of a test of any course of that course's
 * class that holds it, or null (pool-by-teaching-unit design D5).
 */
export function listQuestions(db, { categoryId = null, query = "", includeRetired = false, onlyUnreviewed = false, courseId = null } = {}) {
  const inCategory = categoryId === null ? null : categoryAndBelow(db, categoryId);
  if (inCategory !== null && inCategory.size === 0) throw new NotFoundError("exam.errors.pool.noCategory");
  const paths = categoryPaths(db);
  const rank = new Map([...paths.keys()].map((id, index) => [id, index]));
  const needle = String(query ?? "").trim().toLowerCase();
  const answers = new Map();
  for (const row of db.prepare("SELECT question_id AS id, text_de AS de, text_en AS en FROM answer").all()) {
    answers.set(row.id, `${answers.get(row.id) ?? ""} ${row.de} ${row.en}`);
  }
  const usedInClass =
    courseId === null
      ? ""
      : `(SELECT MAX(u.used_on) FROM question_usage u JOIN course k ON k.id = u.course_id
           WHERE u.question_id = q.id AND k.class_id = (SELECT class_id FROM course WHERE id = ?)) AS usedInClassOn,`;
  return db
    .prepare(
      `SELECT q.id, q.category_id AS categoryId, q.type, q.name_de AS nameDe, q.name_en AS nameEn,
         q.text_de AS textDe, q.text_en AS textEn, q.retired, q.unreviewed, ${importColumns}, ${usedInClass}
         (SELECT COUNT(*) FROM answer a WHERE a.question_id = q.id) AS answers,
         (SELECT COUNT(*) FROM question_usage u WHERE u.question_id = q.id) AS uses,
         (SELECT MAX(used_on) FROM question_usage u WHERE u.question_id = q.id) AS lastUsedOn
       FROM question q
       LEFT JOIN question_import i ON i.id = q.import_id
       ORDER BY q.position, q.id`
    )
    .all(...(courseId === null ? [] : [courseId]))
    .sort((a, b) => rank.get(a.categoryId) - rank.get(b.categoryId))
    .filter((row) => includeRetired || row.retired === 0)
    .filter((row) => !onlyUnreviewed || row.unreviewed === 1)
    .filter((row) => inCategory === null || inCategory.has(row.categoryId))
    .filter(
      (row) =>
        needle === "" ||
        plainText(`${row.nameDe} ${row.nameEn} ${row.textDe} ${row.textEn} ${answers.get(row.id) ?? ""}`)
          .toLowerCase()
          .includes(needle)
    )
    .map(({ textDe, textEn, retired, unreviewed, ...row }) => ({
      ...row,
      retired: retired === 1,
      unreviewed: unreviewed === 1,
      category: paths.get(row.categoryId),
      excerptDe: plainText(textDe).slice(0, 160),
      excerptEn: plainText(textEn).slice(0, 160),
    }));
}

/**
 * One question as the preview and the editor show it: both languages, every
 * answer in its original order with its correct flag - or, for a `freetext`
 * question, no answers and its model solution in both languages
 * (`solutionDe`/`solutionEn`, null for a choice question) - the category's path,
 * each test that holds it, planned or written, with course and date, the
 * tests not yet begun that a save changes and a deletion takes it out of
 * (exam-questions-follow-pool design D7), the version a save has to name
 * (exam-question-editor design D7), and for an imported question when, by
 * whom and from which file (exam-question-import design D7).
 */
export function getQuestion(db, id) {
  // Every column of the question, so that the model solution reads as null
  // where the schema has none yet (before migration 023).
  const stored = db
    .prepare(`SELECT q.*, ${importColumns} FROM question q LEFT JOIN question_import i ON i.id = q.import_id WHERE q.id = ?`)
    .get(id);
  if (!stored) throw new NotFoundError("exam.errors.pool.noQuestion");
  const row = {
    id: stored.id,
    categoryId: stored.category_id,
    type: stored.type,
    nameDe: stored.name_de,
    nameEn: stored.name_en,
    textDe: stored.text_de,
    textEn: stored.text_en,
    solutionDe: stored.solution_de ?? null,
    solutionEn: stored.solution_en ?? null,
    retired: stored.retired,
    version: stored.version,
    unreviewed: stored.unreviewed,
    importedAt: stored.importedAt,
    importedBy: stored.importedBy,
    importFileName: stored.importFileName,
  };
  const answers = db
    .prepare("SELECT position, text_de AS textDe, text_en AS textEn, correct FROM answer WHERE question_id = ? ORDER BY position")
    .all(id)
    .map((answer) => ({ ...answer, correct: answer.correct === 1 }));
  const usage = db
    .prepare(
      `SELECT u.test_id AS testId, u.used_on AS usedOn, co.id AS courseId, co.subject,
         cl.id AS classId, cl.name AS className, y.name AS yearName
       FROM question_usage u
       JOIN course co ON co.id = u.course_id
       JOIN class cl ON cl.id = co.class_id
       JOIN school_year y ON y.id = cl.school_year_id
       WHERE u.question_id = ?
       ORDER BY u.used_on, u.test_id`
    )
    .all(id);
  return {
    ...row,
    retired: row.retired === 1,
    unreviewed: row.unreviewed === 1,
    category: categoryPaths(db).get(row.categoryId),
    answers,
    usage,
    uses: usage.length,
    pendingTests: pendingTestsWith(db, id),
  };
}

/**
 * A question as `getQuestion` answers it, for a session that sees only the
 * classes of `scope` (class-bound-teachers D9): its usage and its tests not
 * yet begun list only tests of those classes, and `usesElsewhere` and
 * `pendingElsewhere` count the others, so the edit rules keep their numbers
 * without naming another class. `uses` stays the count of every use. A scope
 * of every class gets the question as it is, with both counts 0.
 */
export function scopedQuestion(db, question, scope) {
  if (!question || !Array.isArray(question.usage)) return question;
  const classOfTest = (testId) => db.prepare("SELECT k.class_id FROM test t JOIN course k ON k.id = t.course_id WHERE t.id = ?").get(testId)?.class_id ?? null;
  const usage = question.usage.filter((use) => seesClass(scope, use.classId));
  const pendingTests = question.pendingTests.filter((test) => seesClass(scope, classOfTest(test.id)));
  return {
    ...question,
    usage,
    usesElsewhere: question.usage.length - usage.length,
    pendingTests,
    pendingElsewhere: question.pendingTests.length - pendingTests.length,
  };
}

/** A stored image with the question it belongs to, or null. */
export function readImage(db, id) {
  return db.prepare("SELECT id, question_id AS questionId, mime, data FROM image WHERE id = ?").get(id) ?? null;
}

/**
 * Whether the student `username` may see the image `imageId`: the test of an
 * attempt they have open right now shows it, or the test of a submitted
 * attempt of theirs whose review is open to them - its sitting is over
 * (exam-attempt-review design D5). Between the two, while a submitted
 * attempt's sitting still runs, the answer is no.
 */
export function studentMaySeeImage(db, username, imageId, at = new Date().toISOString()) {
  return (
    db
      .prepare(
        `SELECT 1 FROM attempt a JOIN test_image ti ON ti.test_id = a.test_id
         WHERE a.username = ? AND ti.image_id = ?
           AND ((a.submitted_at IS NULL AND ? < a.deadline) OR ${reviewOpenCondition("a")}) LIMIT 1`
      )
      .get(username, imageId, at, at) !== undefined
  );
}
