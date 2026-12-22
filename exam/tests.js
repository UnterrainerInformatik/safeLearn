/**
 * Online tests as teachers manage them (`online-test`): a test assembled from
 * the pool for a course, the snapshot of its questions, the sittings it is
 * written in, and the lists of a course's or a school year's tests.
 *
 * Offline tests (`offline-test`, exam-offline-sittings design D1) are tests of
 * the same table with `kind = 'offline'`: a duration, up to two handouts or
 * pool questions for group A and group B (`offline-test-questions`, never
 * both), and a column of their own in the gradebook. Their sittings open
 * only when a teacher starts them (design D2). Every question of a test
 * carries a weight (pool-quickie design D1) and a group, 'A' for an online
 * test (design D2).
 *
 * A test holds a copy of its questions with both languages, answers and
 * correct flags, and everything that shows or grades it reads only that copy.
 * Until the test begins - its first sitting opens or its first attempt starts
 * - the copy follows the pool: every pool write that changes a question
 * refreshes it (exam-questions-follow-pool design D1). From then on the copy
 * is the snapshot, and editing, retiring or deleting a pool question never
 * changes the test or a grade derived from it. Images are referenced, not
 * copied; `test_image` keeps the database from dropping one a test shows, and
 * an image whose question is gone is removed once no test shows it.
 *
 * Plain SQL over the module's database, synchronous like `DatabaseSync`; who
 * may ask for what is the router's business.
 */

import {
  categoriesInUse,
  ConflictError,
  courseLessons,
  currentYear,
  ForbiddenError,
  getClass,
  getCourse,
  getYear,
  inTransaction,
  InvalidInputError,
  listClasses,
  listCourses,
  listYears,
  NotFoundError,
  now,
  otherClassLessons,
  rosterOf,
  visibleRecord,
  withMine,
} from "./classes.js";
import { viennaLocal } from "./client/periods.js";
import { calendarOf, courseEvents, hasTimeOff } from "./calendar.js";
import { effectiveTreatment, finalizeDue, heldWeight, latestVersion, versionsMatch } from "./attempts.js";
import { entryCategory } from "./grading.js";
import { setColumnRelease } from "./gradebook.js";
import { handoutGroups, handoutPath, handoutResolves, handoutsOf, handoutVariableNames, variableNamesOf } from "./handout.js";
import { followHandout, hasFlag, testHandoutTitle } from "./handout-title.js";
import { handoutVariableName } from "../obsidian.js";
import { activeRoster, refreshMakeups, writtenOf } from "./makeups.js";
import { sittingArrangement } from "./seating.js";
import { courseProjects } from "./projects.js";
import { assignmentView, repoLink, repoLinkVariable } from "./submission-link.js";
import { windowOnRedate } from "./submission-window.js";

/** The calendar date in Vienna of an ISO timestamp, as `YYYY-MM-DD`. */
export function viennaDate(iso) {
  return viennaLocal(iso).date;
}

/** Whether a name given to an offline test is empty: it then follows the test's handouts (`offline-test`). */
function emptyName(name) {
  return name === undefined || name === null || (typeof name === "string" && name.trim() === "");
}

/** Whether the column `assessmentId` of an offline test says that the test's name follows its handouts. */
function nameFollows(db, assessmentId) {
  if (assessmentId === null || assessmentId === undefined || !hasFlag(db)) return false;
  return db.prepare("SELECT name_from_handout FROM assessment WHERE id = ?").get(assessmentId)?.name_from_handout === 1;
}

/** Writes whether the name of the offline test of column `assessmentId` follows its handouts. */
function setNameFollows(db, assessmentId, follows) {
  if (assessmentId === null || assessmentId === undefined || !hasFlag(db)) return;
  db.prepare("UPDATE assessment SET name_from_handout = ? WHERE id = ?").run(follows ? 1 : 0, assessmentId);
}

function normalizeName(name) {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (trimmed.length === 0 || trimmed.length > 80) {
    throw new InvalidInputError("exam.errors.tests.name");
  }
  return trimmed;
}

/** Whether any attempt of the test has started; from then on its questions are fixed. */
export function testStarted(db, testId) {
  return db.prepare("SELECT 1 FROM attempt WHERE test_id = ? LIMIT 1").get(testId) !== undefined;
}

/**
 * Whether a test has begun at `at`: an attempt exists, or one of its sittings
 * has opened. From then on its copy is the snapshot (design D2).
 */
export function testBegun(db, testId, at = now()) {
  return (
    testStarted(db, testId) ||
    db.prepare(`SELECT 1 FROM sitting WHERE test_id = ? AND opens_at <= ? AND ${startedCondition("sitting")} LIMIT 1`).get(testId, at) !== undefined
  );
}

/**
 * The tests not yet begun at `at` that hold the pool question `questionId`,
 * with course and class: the ones a save of the question changes and its
 * deletion takes it out of.
 */
export function pendingTestsWith(db, questionId, at = now()) {
  return db
    .prepare(
      `SELECT t.id, t.name, co.id AS courseId, co.subject, cl.name AS className
       FROM test t
       JOIN course co ON co.id = t.course_id
       JOIN class cl ON cl.id = co.class_id
       WHERE EXISTS (SELECT 1 FROM test_question tq WHERE tq.test_id = t.id AND tq.question_id = ?)
         AND NOT EXISTS (SELECT 1 FROM attempt a WHERE a.test_id = t.id)
         AND NOT EXISTS (SELECT 1 FROM sitting s WHERE s.test_id = t.id AND s.opens_at <= ?${offlineSittings(db) ? ` AND ${startedCondition("s")}` : ""})
       ORDER BY t.created_at, t.id`
    )
    .all(questionId, at);
}

/** Whether the schema has offline sittings, started by a teacher (schema 13); the checks of earlier migrations read through here. */
function offlineSittings(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('sitting') WHERE name = 'started_at'").get() !== undefined;
}

/**
 * The condition every query asking "has this sitting opened" adds (design
 * D2): an online sitting opens by the clock, an offline one only once a
 * teacher started it. `alias` is the sitting's table name in the query.
 */
export function startedCondition(alias) {
  return `(${alias}.started_at IS NOT NULL OR (SELECT kind FROM test WHERE test.id = ${alias}.test_id) = 'online')`;
}

function testRow(db, id) {
  const row = db.prepare("SELECT * FROM test WHERE id = ?").get(id);
  if (!row) throw new NotFoundError("exam.errors.tests.noTest");
  return row;
}

/**
 * The pool questions with `questionIds` for a test, in that order: every one
 * known, for an online test a choice question (`online-test`: an online test
 * holds no free-text question, a test on paper does), not retired - unless it
 * is in `keep`, the ones the test already holds - and none twice. A test
 * without a question is refused, unless `empty` allows it (a group of a test
 * on paper emptied).
 */
function chosenQuestions(db, questionIds, { keep = [], paper = false, empty = false } = {}) {
  if (!Array.isArray(questionIds) || (questionIds.length === 0 && !empty)) {
    throw new InvalidInputError("exam.errors.tests.oneQuestion");
  }
  if (!questionIds.every((id) => Number.isInteger(id) && id > 0)) {
    throw new InvalidInputError("exam.errors.tests.questionIds");
  }
  if (new Set(questionIds).size !== questionIds.length) {
    throw new InvalidInputError("exam.errors.tests.questionOnce");
  }
  const read = db.prepare("SELECT * FROM question WHERE id = ?");
  return questionIds.map((id) => {
    const question = read.get(id);
    if (!question) throw new InvalidInputError("exam.errors.tests.noPoolQuestion", { id });
    if (question.type === "freetext" && !paper) throw new InvalidInputError("exam.errors.tests.freetextOnline", { name: question.name_de });
    if (question.retired === 1 && !keep.includes(id)) throw new InvalidInputError("exam.errors.tests.questionRetired", { name: question.name_de });
    return question;
  });
}

/** The ids of the images the stored `texts` show, by their route. */
function imageRefs(texts) {
  return new Set([...texts.join(" ").matchAll(/\/exam\/api\/images\/(\d+)/g)].map((match) => Number(match[1])));
}

/** Every text of a test's copy, or of one row of it (`testQuestionId`), model solutions included. */
function copyTexts(db, testId, testQuestionId = null) {
  const rows = db
    // Every column: the model solution's are there from schema 23 on.
    .prepare("SELECT * FROM test_question WHERE test_id = ? AND (? IS NULL OR id = ?)")
    .all(testId, testQuestionId, testQuestionId);
  const answers = db.prepare("SELECT text_de, text_en FROM test_answer WHERE test_question_id = ?");
  return rows.flatMap((row) => [
    row.text_de,
    row.text_en,
    row.solution_de ?? "",
    row.solution_en ?? "",
    ...answers.all(row.id).flatMap((answer) => [answer.text_de, answer.text_en]),
  ]);
}

/**
 * Links exactly the images a test's copy shows, every version of a corrected
 * question included. For a test not yet begun, and when a correction is taken
 * over into a written one. Inside a transaction.
 */
function linkImages(db, testId) {
  db.prepare("DELETE FROM test_image WHERE test_id = ?").run(testId);
  const link = db.prepare("INSERT INTO test_image (test_id, image_id) SELECT ?, id FROM image WHERE id = ?");
  for (const imageId of imageRefs(copyTexts(db, testId))) link.run(testId, imageId);
}

/** Removes the images whose question is gone and which no test shows any more. */
export function sweepOrphanImages(db) {
  db.prepare("DELETE FROM image WHERE question_id IS NULL AND NOT EXISTS (SELECT 1 FROM test_image t WHERE t.image_id = image.id)").run();
}

/** Writes the pool's `question` answers into the copy row `testQuestionId`. Inside a transaction. */
function copyAnswers(db, testQuestionId, questionId) {
  const insertAnswer = db.prepare(
    "INSERT INTO test_answer (test_question_id, position, text_de, text_en, correct) VALUES (?, ?, ?, ?, ?)"
  );
  for (const answer of db.prepare("SELECT * FROM answer WHERE question_id = ? ORDER BY position").all(questionId)) {
    insertAnswer.run(testQuestionId, answer.position, answer.text_de, answer.text_en, answer.correct);
  }
}

/**
 * Brings the copy of the pool `question` in a test not yet begun up to the
 * pool, in place: the row keeps its id and position, its answers are
 * replaced, and the test's images are linked again (design D3). Nothing
 * references the copy yet, since the test has no attempt. Inside a
 * transaction.
 *
 * An online test holds no free-text question: the copy of a question that
 * became one while the test had begun - its sittings set again since - keeps
 * the choice question it was (freetext-questions design D3), until the
 * teacher takes it out.
 */
export function refreshCopy(db, testId, question) {
  if (question.type === "freetext" && testRow(db, testId).kind === "online") return;
  // A test on paper may hold the question in both groups: each copy follows.
  for (const row of db.prepare("SELECT id, type FROM test_question WHERE test_id = ? AND question_id = ?").all(testId, question.id)) {
    // The model solution only where the question or its copy is a free-text
    // one, as `snapshot` does; between two choice questions it stays NULL.
    const solution = question.type === "freetext" || row.type === "freetext";
    db.prepare(
      `UPDATE test_question SET type = ?, name_de = ?, name_en = ?, text_de = ?, text_en = ?${solution ? ", solution_de = ?, solution_en = ?" : ""} WHERE id = ?`
    ).run(
      question.type,
      question.name_de,
      question.name_en,
      question.text_de,
      question.text_en,
      ...(solution ? [question.solution_de ?? null, question.solution_en ?? null] : []),
      row.id
    );
    db.prepare("DELETE FROM test_answer WHERE test_question_id = ?").run(row.id);
    copyAnswers(db, row.id, question.id);
  }
  linkImages(db, testId);
  sweepOrphanImages(db);
}

/**
 * Takes the pool question `questionId` out of a test not yet begun, with its
 * usage record. The positions after it keep a gap. Inside a transaction.
 */
export function dropFromTest(db, testId, questionId) {
  db.prepare("DELETE FROM test_question WHERE test_id = ? AND question_id = ?").run(testId, questionId);
  db.prepare("DELETE FROM question_usage WHERE test_id = ? AND question_id = ?").run(testId, questionId);
  settleGroups(db, testId);
  linkImages(db, testId);
}

/**
 * A test on paper whose group A has no question left while group B holds
 * some: group B's questions become group A's (`offline-test-questions`).
 * Inside a transaction.
 */
function settleGroups(db, testId) {
  if (db.prepare("SELECT 1 FROM test_question WHERE test_id = ? AND handout_group = 'A' LIMIT 1").get(testId)) return;
  db.prepare("UPDATE test_question SET handout_group = 'A' WHERE test_id = ? AND handout_group = 'B'").run(testId);
}

/** Whether a test has questions, in either group. */
export function hasQuestions(db, testId) {
  return db.prepare("SELECT 1 FROM test_question WHERE test_id = ? LIMIT 1").get(testId) !== undefined;
}

/**
 * Whether the test row is a test on paper composed from the pool
 * (`offline-test-questions`), also when its last question went from the pool.
 */
export function isPaper(test) {
  return test.paper === 1;
}

/**
 * Whether an offline test row has two groups: two handouts, or questions for
 * group B (`offline-test`). The attendance table and the factor A:B follow it.
 */
export function hasTwoGroups(db, test) {
  if (test.kind !== "offline") return false;
  if (test.handout_b !== null && test.handout_b !== undefined) return true;
  if (!hasWeights(db)) return false;
  return db.prepare("SELECT 1 FROM test_question WHERE test_id = ? AND handout_group = 'B' LIMIT 1").get(test.id) !== undefined;
}

/**
 * Lets a test that is no longer begun - its sittings were set again or
 * deleted - follow the pool again (design D4): every question it holds takes
 * the pool's current version, and a copy whose question has been deleted
 * meanwhile goes. Inside a transaction.
 */
export function followPoolIfNotBegun(db, testId, at = now()) {
  if (testBegun(db, testId, at)) return;
  // No attempt holds an earlier version any more: only the current ones stay, as originals.
  if (hasVersions(db)) {
    db.prepare("UPDATE test_question SET supersedes = NULL WHERE test_id = ? AND supersedes IS NOT NULL").run(testId);
    db.prepare("DELETE FROM test_question WHERE test_id = ? AND superseded = 1").run(testId);
  }
  const read = db.prepare("SELECT * FROM question WHERE id = ?");
  const refreshed = new Set();
  for (const row of db.prepare("SELECT id, question_id FROM test_question WHERE test_id = ?").all(testId)) {
    if (row.question_id === null) db.prepare("DELETE FROM test_question WHERE id = ?").run(row.id);
    else if (!refreshed.has(row.question_id)) {
      refreshed.add(row.question_id);
      refreshCopy(db, testId, read.get(row.question_id));
    }
  }
  settleGroups(db, testId);
  linkImages(db, testId);
  sweepOrphanImages(db);
}

/** Whether the schema has the weight, the group and the answer lines of a test's question (schema 24). */
function hasWeights(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('test_question') WHERE name = 'weight'").get() !== undefined;
}

/** Whether the schema has the versions of a written test's question (schema 40). */
export function hasVersions(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('test_question') WHERE name = 'superseded'").get() !== undefined;
}

/**
 * The SQL condition that keeps a test's current versions only
 * (written-test-question-correction design D1), for the rows of `alias`:
 * empty before schema 40, where every row is current.
 */
export function currentCondition(db, alias = "") {
  return hasVersions(db) ? ` AND ${alias ? `${alias}.` : ""}superseded = 0` : "";
}

/**
 * Copies `questions` into the test as group `group`'s, links their images and
 * records their usage for the test's course. `settings` maps a pool question
 * id to the `{ weight, answer_lines }` it keeps from before; a new one
 * weighs 1 and leaves 6 lines. Called inside a transaction.
 */
function snapshot(db, test, questions, { group = "A", settings = new Map() } = {}) {
  // The model solution is named only for a free-text question, and the
  // weight, group and answer lines only where the schema has them: the checks
  // of earlier migrations assemble tests through here.
  const weights = hasWeights(db);
  const insert = (freetext) =>
    db.prepare(
      `INSERT INTO test_question (test_id, question_id, position, type, name_de, name_en, text_de, text_en${freetext ? ", solution_de, solution_en" : ""}${weights ? ", weight, handout_group, answer_lines" : ""})
       VALUES (?, ?, ?, ?, ?, ?, ?, ?${freetext ? ", ?, ?" : ""}${weights ? ", ?, ?, ?" : ""})`
    );
  const recordUsage = db.prepare("INSERT OR IGNORE INTO question_usage (question_id, test_id, course_id, used_on) VALUES (?, ?, ?, ?)");
  const usedOn = usageDate(db, test.id);
  questions.forEach((question, index) => {
    const freetext = question.type === "freetext";
    const kept = settings.get(question.id) ?? { weight: 1, answer_lines: 6 };
    const columns = [test.id, question.id, index, question.type, question.name_de, question.name_en, question.text_de, question.text_en];
    if (freetext) columns.push(question.solution_de, question.solution_en);
    if (weights) columns.push(kept.weight, group, kept.answer_lines);
    const { lastInsertRowid } = insert(freetext).run(...columns);
    copyAnswers(db, Number(lastInsertRowid), question.id);
    recordUsage.run(question.id, test.id, test.course_id, usedOn);
  });
  linkImages(db, test.id);
}

/**
 * The weight and answer lines each pool question of group `group` of a test
 * holds now, by pool question id: what a new choice of the group's questions
 * keeps.
 */
function settingsOf(db, testId, group) {
  if (!hasWeights(db)) return new Map();
  return new Map(
    db
      .prepare("SELECT question_id, weight, answer_lines FROM test_question WHERE test_id = ? AND handout_group = ? AND question_id IS NOT NULL")
      .all(testId, group)
      .map((row) => [row.question_id, { weight: row.weight, answer_lines: row.answer_lines }])
  );
}

/**
 * Replaces group `group`'s questions of a test not yet begun with a copy of
 * `questions`, in that order, keeping the weight and answer lines of those it
 * held. Usage records of questions no longer in the test go. Inside a
 * transaction.
 */
function replaceGroup(db, test, group, questions) {
  const settings = settingsOf(db, test.id, group);
  if (hasWeights(db)) db.prepare("DELETE FROM test_question WHERE test_id = ? AND handout_group = ?").run(test.id, group);
  else db.prepare("DELETE FROM test_question WHERE test_id = ?").run(test.id);
  db.prepare("DELETE FROM question_usage WHERE test_id = ? AND question_id NOT IN (SELECT question_id FROM test_question WHERE test_id = ? AND question_id IS NOT NULL)").run(
    test.id,
    test.id
  );
  snapshot(db, test, questions, { group, settings });
  settleGroups(db, test.id);
  sweepOrphanImages(db);
}

/**
 * Removes a test's copy, its image links and its usage records, and the
 * images only it still showed. Inside a transaction.
 */
function dropSnapshot(db, testId) {
  db.prepare("DELETE FROM question_usage WHERE test_id = ?").run(testId);
  db.prepare("DELETE FROM test_image WHERE test_id = ?").run(testId);
  db.prepare("DELETE FROM test_question WHERE test_id = ?").run(testId);
  sweepOrphanImages(db);
}

/**
 * The date a test's usage is recorded under: its first sitting's start, in
 * Vienna, or today while it has none.
 */
function usageDate(db, testId) {
  const first = db.prepare("SELECT MIN(opens_at) AS at FROM sitting WHERE test_id = ?").get(testId).at;
  return viennaDate(first ?? now());
}

/** Moves a test's usage records to the date `usageDate` answers now. */
export function refreshUsageDate(db, testId) {
  db.prepare("UPDATE question_usage SET used_on = ? WHERE test_id = ?").run(usageDate(db, testId), testId);
}

/**
 * Creates the test `name` for a course from the pool questions `questionIds`,
 * in that order, with a snapshot of each.
 */
export function createTest(db, courseId, { name, questionIds } = {}) {
  const course = getCourse(db, courseId);
  const trimmed = normalizeName(name);
  const questions = chosenQuestions(db, questionIds);
  return inTransaction(db, () => {
    const test = insertTest(db, course, trimmed);
    snapshot(db, test, questions);
    return getTest(db, test.id);
  });
}

/**
 * Inserts the row of a new test `name` for `course` and answers it: an online
 * test, or with `offline` - `{ durationS, handouts: { a, b }, gradebookKind,
 * paper }` - an offline one with its column in the gradebook, named by the
 * test and dated today until a sitting is planned. What creating a test and
 * copying one share (copy-test-to-course design D1). Inside a transaction.
 */
function insertTest(db, course, name, offline = null) {
  const at = now();
  if (offline === null) {
    const { lastInsertRowid } = db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, ?, ?, ?)").run(course.id, name, at, at);
    return testRow(db, Number(lastInsertRowid));
  }
  const column = db
    .prepare("INSERT INTO assessment (course_id, kind, name, held_on, max_points, created_at) VALUES (?, ?, ?, ?, NULL, ?)")
    .run(course.id, offline.gradebookKind, name, dateInYear(at, course.year), at);
  const { lastInsertRowid } = db
    .prepare(
      `INSERT INTO test (course_id, name, kind, duration_s, handout_a, handout_b, assessment_id, created_at, updated_at)
       VALUES (?, ?, 'offline', ?, ?, ?, ?, ?, ?)`
    )
    .run(course.id, name, offline.durationS, offline.handouts.a, offline.handouts.b, Number(column.lastInsertRowid), at, at);
  if (offline.paper) db.prepare("UPDATE test SET paper = 1 WHERE id = ?").run(Number(lastInsertRowid));
  // `released_at` stays NULL on the column and the test: a new offline test, a copied one included, starts
  // unreleased (column-grade-release D5).
  return testRow(db, Number(lastInsertRowid));
}

/**
 * Refuses a gradebook kind an offline test of `course` cannot count as: one
 * of `test` and `shorttest`, of a category the course uses
 * (gradebook-presentations-projects design D4).
 */
function checkGradebookKind(course, gradebookKind) {
  if (!offlineColumnKinds.includes(gradebookKind)) throw new InvalidInputError("exam.errors.tests.gradebookKind");
  if (!course.categoriesInUse.includes(entryCategory[gradebookKind])) {
    throw new InvalidInputError("exam.errors.gradebook.categoryNotInUse", { category: entryCategory[gradebookKind] });
  }
}

/**
 * Copies the test `sourceId` into the course `targetCourseId` as a new test
 * `name` that has not begun (`test-copy`, copy-test-to-course design D1): per
 * group, the source's pool questions in its order, as the pool holds them
 * now, each with its weight and answer lines; for an offline test also its
 * duration, its handouts and the handout variables a teacher set, and a
 * column of `gradebookKind` in the target course. A question the pool no
 * longer holds, a retired one and, for an online test, a free-text one is
 * left out and named in `leftOut` (`{ name, reason }`, reason `deleted`,
 * `retired` or `freetext`). An emptied group A takes group B's questions.
 * Refused, with nothing written, for a target in a closed school year, and
 * when the source had questions and none is left (design D2, D3). The source
 * does not change.
 */
export function copyTest(db, sourceId, targetCourseId, { name, gradebookKind } = {}) {
  const source = testRow(db, sourceId);
  const course = getCourse(db, targetCourseId);
  if (course.year.closed) throw new ConflictError("exam.errors.years.closed");
  const trimmed = normalizeName(name);
  const offline = source.kind === "offline";
  if (offline) {
    // A course that uses neither category takes no offline test, and the refusal says so.
    if (!offlineColumnKinds.some((kind) => course.categoriesInUse.includes(entryCategory[kind]))) throw new InvalidInputError("exam.errors.tests.copyNoCategory");
    checkGradebookKind(course, gradebookKind);
  }
  const paper = isPaper(source);
  const read = db.prepare("SELECT * FROM question WHERE id = ?");
  const leftOut = new Map();
  const leaveOut = (row, question, reason) => {
    // Once per question, also when a test on paper holds it in both groups.
    const key = row.question_id === null ? `deleted:${row.name_de}` : String(row.question_id);
    if (!leftOut.has(key)) leftOut.set(key, { name: question?.name_de ?? row.name_de, reason });
  };
  // A written test's current versions: the copy follows the pool anyway.
  const rows = db.prepare(
    `SELECT id, question_id, name_de, weight, answer_lines FROM test_question WHERE test_id = ? AND handout_group = ?${currentCondition(db)} ORDER BY position, id`
  );
  const groups = handoutGroups.map((group) => {
    const questions = [];
    const settings = new Map();
    for (const row of rows.all(source.id, group)) {
      const question = row.question_id === null ? undefined : read.get(row.question_id);
      if (!question) leaveOut(row, null, "deleted");
      else if (question.retired === 1) leaveOut(row, question, "retired");
      else if (question.type === "freetext" && !paper) leaveOut(row, question, "freetext");
      else if (!settings.has(question.id)) {
        questions.push(question);
        settings.set(question.id, { weight: row.weight, answer_lines: row.answer_lines });
      }
    }
    return { questions, settings };
  });
  const [a, b] = groups[0].questions.length === 0 ? [groups[1], { questions: [], settings: new Map() }] : groups;
  const names = [...leftOut.values()].map((entry) => entry.name);
  if (a.questions.length === 0 && hasQuestions(db, source.id)) {
    throw new ConflictError("exam.errors.tests.copyNothingLeft", { names: names.join(", ") });
  }
  return inTransaction(db, () => {
    const test = insertTest(
      db,
      course,
      trimmed,
      offline ? { durationS: source.duration_s, handouts: { a: source.handout_a, b: source.handout_b }, gradebookKind, paper } : null
    );
    snapshot(db, test, a.questions, { group: "A", settings: a.settings });
    if (b.questions.length > 0) snapshot(db, test, b.questions, { group: "B", settings: b.settings });
    if (offline) {
      db.prepare("INSERT INTO test_variable (test_id, name, value) SELECT ?, name, value FROM test_variable WHERE test_id = ?").run(test.id, source.id);
      // A copy that keeps the name of a source following its handouts follows too (offline-test-named-by-handout D3).
      if (trimmed === source.name && nameFollows(db, source.assessment_id)) {
        setNameFollows(db, test.assessment_id, true);
        followHandout(db, test.assessment_id);
      }
    }
    return { ...getTest(db, test.id), leftOut: [...leftOut.values()] };
  });
}

/**
 * The courses a test can be copied into (`test-copy`, copy-test-to-course
 * design D3): those of every class `visible` sees, in the school years not
 * closed, newest year first, grouped by year and class. Each course says the
 * categories it uses and the gradebook kinds an offline copy can count as.
 */
export function copyTargets(db, sourceId, visible = null) {
  const source = testRow(db, sourceId);
  const years = listYears(db)
    .filter((year) => !year.closed)
    .reverse()
    .map((year) => ({
      id: year.id,
      name: year.name,
      current: year.current,
      classes: listClasses(db, year.id, visible)
        .map((klass) => ({
          id: klass.id,
          name: klass.name,
          courses: listCourses(db, klass.id).map((course) => {
            const inUse = categoriesInUse(course);
            return {
              id: course.id,
              subject: course.subject,
              language: course.language,
              categoriesInUse: inUse,
              offlineKinds: offlineColumnKinds.filter((gradebookKind) => inUse.includes(entryCategory[gradebookKind])),
            };
          }),
        }))
        .filter((klass) => klass.courses.length > 0),
    }))
    .filter((year) => year.classes.length > 0);
  return { sourceCourseId: source.course_id, kind: source.kind, years };
}

/**
 * Renames a test, or - only while no attempt has started - replaces its
 * questions with a fresh copy of `questionIds`. A retired question the test
 * already holds may stay.
 */
export function updateTest(db, id, input = {}) {
  const test = testRow(db, id);
  if (test.kind === "offline") return updateOfflineTest(db, test, input);
  const { name, questionIds } = input;
  const trimmed = name === undefined ? test.name : normalizeName(name);
  const held = db.prepare("SELECT question_id FROM test_question WHERE test_id = ? AND question_id IS NOT NULL").all(id);
  const keep = held.map((row) => row.question_id);
  const questions = questionIds === undefined ? null : chosenQuestions(db, questionIds, { keep });
  return inTransaction(db, () => {
    if (questions !== null) {
      if (testStarted(db, id)) throw new ConflictError("exam.errors.tests.writtenQuestionsFixed");
      // The questions it keeps keep their weights.
      replaceGroup(db, test, "A", questions);
    }
    db.prepare("UPDATE test SET name = ?, updated_at = ? WHERE id = ?").run(trimmed, now(), id);
    return getTest(db, id);
  });
}

/**
 * Deletes a test with its sittings and usage records, only while no attempt
 * has started - or, for an admin, with every attempt written of it and their
 * answers, which takes its column out of the gradebook.
 */
export function deleteTest(db, id, { admin = false } = {}) {
  const test = testRow(db, id);
  inTransaction(db, () => {
    if (testStarted(db, id) && !admin) throw new ConflictError("exam.errors.tests.writtenCannotDelete");
    // An offline test's column goes with it, but never with a result in it (design D9).
    if (test.assessment_id !== null) {
      if (db.prepare("SELECT 1 FROM manual_entry WHERE assessment_id = ? LIMIT 1").get(test.assessment_id) || gradeCount(db, id) > 0) {
        throw new ConflictError("exam.errors.tests.offlineHasResults");
      }
      db.prepare("UPDATE test SET assessment_id = NULL WHERE id = ?").run(id);
      // Notes alone keep no test alive; they go with its column (gradebook-result-notes D4).
      db.prepare("DELETE FROM result_note WHERE assessment_id = ?").run(test.assessment_id);
      db.prepare("DELETE FROM assessment WHERE id = ?").run(test.assessment_id);
    }
    // An attempt's questions, tokens, answers and refused browsers go with it,
    // and so do the notes in the test's column and the teachers' notes on its
    // participants (exam-live-teacher-notes D1).
    db.prepare("DELETE FROM result_note WHERE test_id = ?").run(id);
    db.prepare("DELETE FROM teacher_note WHERE test_id = ?").run(id);
    db.prepare("DELETE FROM attempt WHERE test_id = ?").run(id);
    dropSnapshot(db, id);
    db.prepare("DELETE FROM sitting WHERE test_id = ?").run(id);
    db.prepare("DELETE FROM test WHERE id = ?").run(id);
  });
  return { deleted: id };
}

/**
 * Every row of the chain of versions the row `testQuestionId` belongs to
 * (written-test-question-correction design D1), the original first and the
 * current version last. A single row before schema 40.
 */
function versionChain(db, testQuestionId) {
  if (!hasVersions(db)) return [testQuestionId];
  const back = db.prepare("SELECT supersedes FROM test_question WHERE id = ?");
  const forward = db.prepare("SELECT id FROM test_question WHERE supersedes = ?");
  let first = testQuestionId;
  for (let row = back.get(first); row && row.supersedes !== null; row = back.get(first)) first = row.supersedes;
  const ids = [first];
  for (let row = forward.get(first); row; row = forward.get(ids.at(-1))) ids.push(row.id);
  return ids;
}

/** How many attempts hold the snapshot row `testQuestionId`. */
function holders(db, testQuestionId) {
  return db.prepare("SELECT COUNT(*) AS n FROM attempt_question WHERE test_question_id = ?").get(testQuestionId).n;
}

/**
 * Sets every attempt of a test again: its total, the weight of the versions
 * it holds, and - once submitted - its score by `rescore`, so the gradebook
 * and the students' results follow. Inside a transaction.
 */
function rescoreAttempts(db, testId, rescore) {
  const store = db.prepare("UPDATE attempt SET question_count = ?, score = CASE WHEN submitted_at IS NULL THEN NULL ELSE ? END WHERE id = ?");
  for (const attempt of db.prepare("SELECT id, submitted_at FROM attempt WHERE test_id = ?").all(testId)) {
    store.run(heldWeight(db, attempt.id), attempt.submitted_at === null ? null : rescore(db, attempt.id), attempt.id);
  }
}

/**
 * An admin's correction of a written test: takes the snapshot row
 * `testQuestionId` - with every other version of it - out of the test and
 * out of every attempt, their answers to it included, closes the gap it
 * leaves in each attempt's order, and scores every submitted attempt again
 * over the questions left, so the gradebook and the students' results follow.
 * The row's pool question may have been deleted meanwhile. The last question
 * cannot go; delete the test.
 */
export function removeWrittenQuestion(db, testId, testQuestionId, rescore) {
  testRow(db, testId);
  return inTransaction(db, () => {
    const question = db.prepare("SELECT id, question_id FROM test_question WHERE test_id = ? AND id = ?").get(testId, testQuestionId);
    if (!question) throw new NotFoundError("exam.errors.tests.questionNotInTest");
    const chain = versionChain(db, question.id);
    const shown = imageRefs(chain.flatMap((id) => copyTexts(db, testId, id)));
    if (db.prepare(`SELECT COUNT(*) AS n FROM test_question WHERE test_id = ?${currentCondition(db)}`).get(testId).n === 1) {
      throw new ConflictError("exam.errors.tests.keepOneQuestion");
    }
    const ids = chain.join(", ");
    const answers = `SELECT id FROM test_answer WHERE test_question_id IN (${ids})`;
    db.prepare(`DELETE FROM response WHERE test_answer_id IN (${answers})`).run();
    db.prepare(`DELETE FROM attempt_token WHERE test_answer_id IN (${answers})`).run();
    const attempts = db.prepare("SELECT id FROM attempt WHERE test_id = ?").all(testId);
    // An attempt holds one version of the question at most.
    const placed = db.prepare(`SELECT position FROM attempt_question WHERE attempt_id = ? AND test_question_id IN (${ids})`);
    const unplace = db.prepare(`DELETE FROM attempt_question WHERE attempt_id = ? AND test_question_id IN (${ids})`);
    // Two steps, so no position is held twice while the later ones move up.
    const lift = db.prepare("UPDATE attempt_question SET position = -position - 1 WHERE attempt_id = ? AND position > ?");
    const settle = db.prepare("UPDATE attempt_question SET position = -position - 2 WHERE attempt_id = ? AND position < 0");
    for (const attempt of attempts) {
      const at = placed.get(attempt.id);
      if (!at) continue;
      unplace.run(attempt.id);
      lift.run(attempt.id, at.position);
      settle.run(attempt.id);
    }
    // One statement: a version's link to the one it superseded goes with both.
    db.prepare(`DELETE FROM test_question WHERE id IN (${ids})`).run();
    db.prepare("DELETE FROM question_usage WHERE test_id = ? AND question_id = ?").run(testId, question.question_id);
    // The images only the removed rows showed; another row's stay linked.
    const stillShown = imageRefs(copyTexts(db, testId));
    const unlink = db.prepare("DELETE FROM test_image WHERE test_id = ? AND image_id = ?");
    for (const imageId of shown) if (!stillShown.has(imageId)) unlink.run(testId, imageId);
    sweepOrphanImages(db);
    // `question_count` is the total weight of the questions left in the attempt (pool-quickie design D1).
    rescoreAttempts(db, testId, rescore);
    db.prepare("UPDATE test SET updated_at = ? WHERE id = ?").run(now(), testId);
    return getTest(db, testId);
  });
}

/** A pool question's or a copy's answers, in their order, as they are compared. */
function answerRows(db, table, column, id) {
  return db.prepare(`SELECT text_de, text_en, correct FROM ${table} WHERE ${column} = ? ORDER BY position, id`).all(id);
}

/**
 * Whether the pool question of the current snapshot row `row` (the whole
 * row) differs from it in what a student sees or what is graded: type,
 * names, texts, answers in their order, correct flags, in both languages
 * (written-test-question-correction design D5). Texts are compared as stored:
 * the snapshot copies them as the pool holds them. An earlier version, a
 * copy whose pool question was deleted and one whose pool question is now a
 * free-text question are never marked.
 */
export function changedInPool(db, row) {
  if (row.question_id === null || row.superseded === 1) return false;
  const question = db.prepare("SELECT * FROM question WHERE id = ?").get(row.question_id);
  if (!question || question.type === "freetext") return false;
  if (["type", "name_de", "name_en", "text_de", "text_en"].some((key) => question[key] !== row[key])) return true;
  const pool = answerRows(db, "answer", "question_id", question.id);
  const copy = answerRows(db, "test_answer", "test_question_id", row.id);
  return pool.length !== copy.length || pool.some((answer, index) => ["text_de", "text_en", "correct"].some((key) => answer[key] !== copy[index][key]));
}

/** Whether the pool question `questionId` can grade the copy row `row` answer for answer: same type, same number of answers. */
function poolMatches(db, row, questionId) {
  const question = db.prepare("SELECT type, (SELECT COUNT(*) FROM answer WHERE question_id = question.id) AS answers FROM question WHERE id = ?").get(questionId);
  const answers = db.prepare("SELECT COUNT(*) AS n FROM test_answer WHERE test_question_id = ?").get(row.id).n;
  return Boolean(question && question.type === row.type && question.answers === answers);
}

/** How an earlier version of a question can count (written-test-question-correction design D3). */
export const treatments = Object.freeze(["graded", "corrected", "credited"]);

function checkTreatment(treatment) {
  if (!treatments.includes(treatment)) throw new InvalidInputError("exam.errors.tests.correction.treatment");
}

function checkEarlierWeight(weight) {
  if (!Number.isInteger(weight) || weight < 0 || weight > 10) throw new InvalidInputError("exam.errors.tests.correction.earlierWeight");
}

/**
 * Takes over the correction of a written online test's question from the
 * pool (written-test-question-correction design D1, D2): the current row
 * `testQuestionId`, marked `changedInPool`, gets a new version as the pool
 * holds it now, in the same place, for every attempt that starts from now
 * on. The earlier row stays for the attempts that hold it, counted by
 * `treatment` (`graded` by default; `corrected` only when the pool question
 * has the same type and number of answers) and weighing `earlierWeight`
 * (0 to 10, its own weight by default). The new version weighs `weight`
 * (1 to 10, the earlier one's by default). When no attempt holds the row, it
 * is replaced in place instead and the test keeps no earlier version. Every
 * attempt is set again by `rescore`, in one transaction. Any teacher of the
 * course may do it; a closed school year refuses it.
 */
export function takeOverCorrection(db, testId, testQuestionId, { treatment = "graded", weight, earlierWeight } = {}, rescore) {
  const test = testRow(db, testId);
  checkTreatment(treatment);
  if (weight !== undefined && (!Number.isInteger(weight) || weight < 1 || weight > 10)) throw new InvalidInputError("exam.errors.tests.weight");
  if (earlierWeight !== undefined) checkEarlierWeight(earlierWeight);
  return inTransaction(db, () => {
    const row = db.prepare("SELECT * FROM test_question WHERE test_id = ? AND id = ?").get(testId, testQuestionId);
    if (!row) throw new NotFoundError("exam.errors.tests.questionNotInTest");
    if (test.kind !== "online" || !testBegun(db, testId) || !changedInPool(db, row)) throw new ConflictError("exam.errors.tests.correction.notChanged");
    if (treatment === "corrected" && !poolMatches(db, row, row.question_id)) throw new ConflictError("exam.errors.tests.correction.noMatch");
    const question = db.prepare("SELECT * FROM question WHERE id = ?").get(row.question_id);
    let current = row.id;
    if (holders(db, row.id) === 0) {
      // Nobody has had it: the row takes the pool's version in place, with its id and link.
      db.prepare("UPDATE test_question SET type = ?, name_de = ?, name_en = ?, text_de = ?, text_en = ?, weight = ? WHERE id = ?").run(
        question.type,
        question.name_de,
        question.name_en,
        question.text_de,
        question.text_en,
        weight ?? row.weight,
        row.id
      );
      db.prepare("DELETE FROM test_answer WHERE test_question_id = ?").run(row.id);
    } else {
      // First the earlier row leaves the current ones, so the new one can take its place.
      db.prepare("UPDATE test_question SET superseded = 1, treatment = ?, weight = ? WHERE id = ?").run(treatment, earlierWeight ?? row.weight, row.id);
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO test_question (test_id, question_id, position, type, name_de, name_en, text_de, text_en, weight, handout_group, answer_lines, supersedes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(testId, question.id, row.position, question.type, question.name_de, question.name_en, question.text_de, question.text_en, weight ?? row.weight, row.handout_group, row.answer_lines, row.id);
      current = Number(lastInsertRowid);
    }
    copyAnswers(db, current, question.id);
    linkImages(db, testId);
    sweepOrphanImages(db);
    rescoreAttempts(db, testId, rescore);
    db.prepare("UPDATE test SET updated_at = ? WHERE id = ?").run(now(), testId);
    return getTest(db, testId);
  });
}

/**
 * Sets the treatment and the weight (0 to 10) of an earlier version
 * `testQuestionId` of a written test's question, either one alone
 * (written-test-question-correction design D3, D4): `corrected` only while it
 * matches the current version. Every attempt is set again by `rescore`. A
 * value refused leaves the stored one.
 */
export function setVersion(db, testId, testQuestionId, { treatment, weight } = {}, rescore) {
  testRow(db, testId);
  if (treatment !== undefined) checkTreatment(treatment);
  if (weight !== undefined) checkEarlierWeight(weight);
  return inTransaction(db, () => {
    const row = hasVersions(db) ? db.prepare("SELECT * FROM test_question WHERE test_id = ? AND id = ?").get(testId, testQuestionId) : undefined;
    if (!row) throw new NotFoundError("exam.errors.tests.questionNotInTest");
    if (row.superseded !== 1) throw new ConflictError("exam.errors.tests.correction.notEarlier");
    if (treatment === "corrected" && !versionsMatch(db, row.id, latestVersion(db, row.id))) throw new ConflictError("exam.errors.tests.correction.noMatch");
    db.prepare("UPDATE test_question SET treatment = ?, weight = ? WHERE id = ?").run(treatment ?? row.treatment, weight ?? row.weight, row.id);
    rescoreAttempts(db, testId, rescore);
    db.prepare("UPDATE test SET updated_at = ? WHERE id = ?").run(now(), testId);
    return getTest(db, testId);
  });
}

/**
 * A test's snapshot: its questions by group, A first, in the teacher's order,
 * each with its weight, its answer lines, its model solution and its answers
 * with correct flags. A written test's question shows its current version
 * (written-test-question-correction): with the number of attempts that hold
 * it, whether its pool question has a correction not yet taken over
 * (`changedInPool`, with `poolMatches` saying whether the corrected solution
 * could grade it), and its earlier versions (`versions`, newest first), each
 * with its treatment, the treatment in force, its weight and its attempts.
 */
export function testQuestions(db, testId) {
  const answers = db.prepare(
    "SELECT id, position, text_de AS textDe, text_en AS textEn, correct FROM test_answer WHERE test_question_id = ? ORDER BY position"
  );
  const weights = hasWeights(db);
  const versions = hasVersions(db);
  // A test not yet begun follows the pool, so nothing in it is marked.
  const marking = versions && testRow(db, testId).kind === "online" && testBegun(db, testId);
  const read = db.prepare("SELECT * FROM test_question WHERE id = ?");
  const view = (question) => ({
    id: question.id,
    questionId: question.question_id,
    position: question.position,
    type: question.type,
    nameDe: question.name_de,
    nameEn: question.name_en,
    textDe: question.text_de,
    textEn: question.text_en,
    solutionDe: question.solution_de ?? null,
    solutionEn: question.solution_en ?? null,
    weight: question.weight ?? 1,
    group: question.handout_group ?? "A",
    answerLines: question.answer_lines ?? 6,
    answers: answers.all(question.id).map((answer) => ({ ...answer, correct: answer.correct === 1 })),
  });
  return db
    .prepare(
      `SELECT * FROM test_question WHERE test_id = ?${currentCondition(db)} ORDER BY ${weights ? "handout_group, " : ""}position`
    )
    .all(testId)
    .map((question) => {
      if (!versions) return view(question);
      const changed = marking && changedInPool(db, question);
      const earlier = [];
      for (let id = question.supersedes; id !== null; ) {
        const row = read.get(id);
        earlier.push({
          ...view(row),
          treatment: row.treatment,
          // `corrected` falls back to `graded` once the current version no longer matches (design D3).
          effectiveTreatment: effectiveTreatment(db, row),
          matches: versionsMatch(db, row.id, question.id),
          attempts: holders(db, row.id),
        });
        id = row.supersedes;
      }
      return {
        ...view(question),
        attempts: holders(db, question.id),
        changedInPool: changed,
        poolMatches: changed ? poolMatches(db, question, question.question_id) : false,
        versions: earlier,
      };
    });
}

/** A group's total weight from `testQuestions`' rows. */
function totalWeights(questions) {
  const totals = { A: 0, B: 0 };
  for (const question of questions) totals[question.group] += question.weight;
  return totals;
}

/**
 * Sets the weight and, for a free-text question of a test on paper, the
 * answer lines of the question `testQuestionId` of test `testId`
 * (pool-quickie design D1, `offline-test-questions`): `weight` a whole number
 * from 1 to 10, `answerLines` from 1 to 40, either one alone. An online
 * test's weights lock with its questions, once an attempt has started; a test
 * on paper's stay changeable after its start, and every result follows on
 * read. A value out of range is refused, and the stored one kept.
 */
export function setQuestionSettings(db, testId, testQuestionId, { weight, answerLines } = {}) {
  const test = testRow(db, testId);
  const question = db.prepare("SELECT * FROM test_question WHERE test_id = ? AND id = ?").get(testId, testQuestionId);
  if (!question) throw new NotFoundError("exam.errors.tests.questionNotInTest");
  if (weight !== undefined && (!Number.isInteger(weight) || weight < 1 || weight > 10)) throw new InvalidInputError("exam.errors.tests.weight");
  if (answerLines !== undefined) {
    if (test.kind !== "offline" || question.type !== "freetext") throw new InvalidInputError("exam.errors.tests.answerLinesFreetext");
    if (!Number.isInteger(answerLines) || answerLines < 1 || answerLines > 40) throw new InvalidInputError("exam.errors.tests.answerLines");
  }
  if (test.kind === "online" && weight !== undefined) {
    // An earlier version's weight is set with its treatment (`setVersion`); a
    // version added by a correction locks once an attempt holds it, any other
    // once the test has been written (written-test-question-correction D4).
    if (question.superseded === 1) throw new ConflictError("exam.errors.tests.weightLocked");
    const locked = question.supersedes !== null && question.supersedes !== undefined ? holders(db, question.id) > 0 : testStarted(db, testId);
    if (locked) throw new ConflictError("exam.errors.tests.weightLocked");
  }
  return inTransaction(db, () => {
    db.prepare("UPDATE test_question SET weight = ?, answer_lines = ? WHERE id = ?").run(weight ?? question.weight, answerLines ?? question.answer_lines, question.id);
    db.prepare("UPDATE test SET updated_at = ? WHERE id = ?").run(now(), testId);
    return getTest(db, testId);
  });
}

/**
 * The state of a sitting at `at`: scheduled, open or over. An offline sitting
 * (`offline: true`) stays scheduled until it is started, whatever its planned
 * time, and is over once its shared window has closed. The window of an online
 * sitting is its start window (sitting-start-window design D2): the sitting is
 * open while the start window is, and after it for as long as an attempt in it
 * still runs - `runningUntil`, the latest deadline of its running attempts,
 * null when none runs.
 */
export function sittingState(sitting, at = now()) {
  if (sitting.offline && !sitting.startedAt) return "scheduled";
  if (at < sitting.opensAt) return "scheduled";
  if (at < sitting.closesAt) return "open";
  if (!sitting.offline && sitting.runningUntil && at < sitting.runningUntil) return "open";
  return "over";
}

/**
 * The latest deadline of the attempts of sitting `sittingId` still running at
 * `at` - not submitted, deadline not passed -, or null when none runs.
 */
export function runningUntil(db, sittingId, at = now()) {
  return db.prepare("SELECT MAX(deadline) AS until FROM attempt WHERE sitting_id = ? AND submitted_at IS NULL AND deadline > ?").get(sittingId, at)?.until ?? null;
}

/**
 * The SQL condition "sitting `alias` is over" for an online sitting, with one
 * `?` for the moment asked about (design D2): its start window has closed and
 * no attempt in it is still running. An attempt past its deadline but not yet
 * finalized counts as not running; the finalizer submits it at its deadline.
 */
export function sittingOverSql(alias) {
  return `EXISTS (SELECT 1 FROM (SELECT ? AS t) q WHERE ${alias}.closes_at <= q.t
    AND NOT EXISTS (SELECT 1 FROM attempt ra WHERE ra.sitting_id = ${alias}.id AND ra.submitted_at IS NULL AND ra.deadline > q.t))`;
}

/** The later of two ISO timestamps, either of which may be null. */
function later(a, b) {
  if (a === null) return b;
  if (b === null) return a;
  return a > b ? a : b;
}

/**
 * How the sitting `row` stands at `at` (design D2): its `state`, whether its
 * start window is open now (`startOpen`), and `endsAt`, the time the last
 * participant's time runs out at the latest - while the start window is open
 * (or still ahead) the later of its end plus the duration and the latest
 * running deadline, after it the latest running deadline, null once over. An
 * offline sitting has no start window; its `endsAt` is its shared window's end
 * while it runs.
 */
function timingOf(db, row, offline, at) {
  const until = offline ? null : runningUntil(db, row.id, at);
  const state = sittingState({ opensAt: row.opens_at, closesAt: row.closes_at, offline, startedAt: row.started_at, runningUntil: until }, at);
  if (offline) return { state, startOpen: false, endsAt: state === "over" ? null : row.closes_at };
  const startOpen = row.opens_at <= at && at < row.closes_at;
  if (state === "over") return { state, startOpen, endsAt: null };
  const planned = new Date(Date.parse(row.closes_at) + row.duration_s * 1000).toISOString();
  return { state, startOpen, endsAt: at < row.closes_at ? later(planned, until) : until };
}

/** How the sitting `row` stands at `at`, its test's kind looked up: `{ state, startOpen, endsAt }`. */
export function sittingTiming(db, row, at = now()) {
  return timingOf(db, row, testRow(db, row.test_id).kind === "offline", at);
}

/**
 * A test's sittings in the order they open, each with its participants, the
 * retakes among them (makeup-for-everyone-not-written design D2) and the
 * number of its attempts.
 */
export function testSittings(db, testId, at = now()) {
  const offline = testRow(db, testId).kind === "offline";
  // Whole rows, so the checks of earlier migrations can still read a sitting
  // through this before the attendance columns exist.
  const participants = db.prepare("SELECT * FROM sitting_participant WHERE sitting_id = ? ORDER BY username");
  const attempts = db.prepare("SELECT COUNT(*) AS n FROM attempt WHERE sitting_id = ?");
  return db
    .prepare("SELECT * FROM sitting WHERE test_id = ? ORDER BY opens_at, id")
    .all(testId)
    .map((sitting) => {
      const rows = participants.all(sitting.id);
      return {
        id: sitting.id,
        opensAt: sitting.opens_at,
        closesAt: sitting.closes_at,
        durationS: sitting.duration_s,
        makeup: sitting.makeup === 1,
        startedAt: sitting.started_at ?? null,
        ...timingOf(db, sitting, offline, at),
        participants: rows.map((row) => row.username),
        retakes: rows.filter((row) => row.retake === 1).map((row) => row.username),
        // Who was marked absent in an offline sitting, as its summary names them.
        absent: offline ? rows.filter((row) => row.present === 0).map((row) => row.username) : [],
        attempts: attempts.get(sitting.id).n,
      };
    });
}

/** How many attempts of a test have started and how many are submitted. */
function attemptCounts(db, testId) {
  return db
    .prepare("SELECT COUNT(*) AS started, COUNT(submitted_at) AS submitted FROM attempt WHERE test_id = ?")
    .get(testId);
}

/**
 * One test as its teacher page shows it: the course, the snapshot with correct
 * flags, the sittings, and whether it has been written. With `timetable` -
 * `{ periods, people, username }` - the course carries its lessons and those
 * of its class's other courses, for the sitting forms (`course-timetable`).
 */
export function getTest(db, id, timetable = null) {
  const row = testRow(db, id);
  const course = getCourse(db, row.course_id);
  const { started, submitted } = attemptCounts(db, id);
  const questions = testQuestions(db, id);
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    ...offlineFields(db, row),
    createdAt: row.created_at,
    course: {
      id: course.id,
      classId: course.classId,
      className: course.className,
      subject: course.subject,
      language: course.language,
      yearName: course.year.name,
      yearClosed: course.year.closed,
      startsOn: course.year.startsOn,
      summerStartsOn: course.year.summerStartsOn,
      endsOn: course.year.endsOn,
      // The events the course sees, for the date pickers and the grade-deadline hint (`calendar-events`).
      events: courseEvents(db, course.id),
      ...(timetable ? lessonsFor(db, course, timetable) : {}),
    },
    // The test's column in its course's sheet, by the sheet's key, or null
    // while it has none (`test-evaluation`, design D2).
    column: sheetColumn(db, row, course),
    started: started > 0,
    attempts: { started, submitted },
    questions,
    // Each group's total weight; group B's is 0 for an online test and a test on paper with one group.
    totalWeight: totalWeights(questions),
    // Whether the test's questions follow the pool still (a test on paper until its first sitting is started).
    // (The checks of earlier migrations read a test before sittings could be started.)
    begun: hasWeights(db) ? testBegun(db, id) : started > 0,
    sittings: testSittings(db, id),
    // Who on the roster has written and is no participant of a make-up
    // unless marked as a retake: the list a make-up's form shows (design D5).
    written: activeRoster(db, row).filter((username) => writtenOf(db, id).has(username)),
    // Whether `discardTest` would go ahead now, and how many results it deletes (design D4).
    discard: discardable(db, row),
    // An offline test's assignment on the submission platform, null without one; absent without a platform.
    ...withAssignment(db, row.kind === "offline" ? row.assessment_id : null),
  };
}

/**
 * The lessons of `course` and of its class's other courses, each saying
 * whether it is `username`'s own; `timeOff`, the time off the course sees
 * (`school-calendar`, design D4), and `otherTimeOff`, that of the class's
 * other courses, for the rows of their lessons.
 */
function lessonsFor(db, course, { periods, people, username }) {
  const classView = hasTimeOff(db) ? calendarOf(db, { classId: course.classId }) : [];
  return {
    lessons: withMine(courseLessons(db, course.id, periods, people), username),
    classLessons: withMine(otherClassLessons(db, course, periods, people), username),
    timeOff: classView.filter((entry) => entry.level !== "course" || entry.courseId === course.id),
    otherTimeOff: classView.filter((entry) => entry.level === "course" && entry.courseId !== course.id),
  };
}

/** `{ assignment }` for the column `assessmentId` while the instance has a platform, else nothing (submission-platform). */
function withAssignment(db, assessmentId) {
  const assignment = assignmentView(db, assessmentId);
  return assignment === undefined ? {} : { assignment };
}

/**
 * A test's column in its course's sheet, by the key the sheet gives it: an
 * online test's `test-<id>` once it has a sitting, an offline test's manual
 * column id. Null while there is none, and while the column's category is not
 * in use (weighted 0 %), since the sheet then hides it.
 */
function sheetColumn(db, row, course) {
  if (row.kind === "offline") {
    const column = row.assessment_id === null || row.assessment_id === undefined ? null : db.prepare("SELECT kind FROM assessment WHERE id = ?").get(row.assessment_id);
    return column && course.categoriesInUse.includes(entryCategory[column.kind]) ? row.assessment_id : null;
  }
  const sat = db.prepare("SELECT 1 FROM sitting WHERE test_id = ? LIMIT 1").get(row.id);
  return sat && course.categoriesInUse.includes("onlineTests") ? `test-${row.id}` : null;
}

/**
 * A course's tests for a list: name, number of questions, sittings and
 * counts. Newest first: a test without a sitting yet on top, the newest
 * created first, then by the start of the first sitting, latest first.
 */
function courseTests(db, courseId) {
  return db
    .prepare(
      `SELECT t.id, t.name, t.kind, t.handout_a, t.handout_b, (SELECT COUNT(*) FROM test_question q WHERE q.test_id = t.id${currentCondition(db, "q")}) AS questions
       FROM test t WHERE t.course_id = ?
       ORDER BY (SELECT MIN(opens_at) FROM sitting s WHERE s.test_id = t.id) IS NOT NULL,
         (SELECT MIN(opens_at) FROM sitting s WHERE s.test_id = t.id) DESC, t.created_at DESC, t.id DESC`
    )
    .all(courseId)
    .map(({ handout_a, handout_b, ...test }) => ({
      ...test,
      // A test on paper composed from the pool lists its number of questions like an online test.
      paper: isPaper(testRow(db, test.id)),
      // Whether an offline test's name follows its handouts (`offline-test`).
      ...(test.kind === "offline" ? { nameFromHandout: nameFollows(db, testRow(db, test.id).assessment_id) } : {}),
      handouts: handoutsOf({ handout_a, handout_b }).map(({ group, path, resolves }) => ({ group, path, resolves })),
      sittings: testSittings(db, test.id).map(({ participants, retakes, absent, ...sitting }) => ({ ...sitting, participants: participants.length, retakes: retakes.length })),
      ...attemptCounts(db, test.id),
    }));
}

/**
 * The courses a test list covers: the one course when `courseId` is given,
 * the courses of the class when `classId` is, otherwise every course of the
 * school year - `yearId`, or the current one.
 */
function coursesInScope(db, { yearId = null, classId = null, courseId = null }, visible = null) {
  if (courseId !== null) {
    const course = getCourse(db, visibleRecord(db, visible, "course", courseId));
    return { scope: "course", year: course.year, courses: [course] };
  }
  if (classId !== null) {
    // A class chosen without a course: that class's courses only.
    const klass = getClass(db, visibleRecord(db, visible, "class", classId));
    return { scope: "class", year: klass.year, klass, courses: klass.courses.map((course) => ({ ...course, className: klass.name })) };
  }
  const year = yearId !== null ? getYear(db, yearId) : currentYear(db);
  if (!year) return { scope: "year", year: null, courses: [] };
  // A school year's: only the classes the session sees (`class-teachers`).
  const courses = listClasses(db, year.id, visible).flatMap((klass) =>
    listCourses(db, klass.id).map((course) => ({ ...course, className: klass.name }))
  );
  return { scope: "year", year, courses };
}

/**
 * The tests of the courses in scope (`coursesInScope`), one group per course
 * in class order: `{ scope, year, groups: [{ courseId, classId, className,
 * subject, language, offlineKinds, tests, projectsInUse, projects }] }`.
 * `offlineKinds` are the gradebook kinds a new offline test of the course can
 * count as: those of the categories it uses; `projects` its gradebook
 * projects with their state and number of handouts (`project-handout`). `visible` is the request's class scope: a course or
 * class outside it is not found, and a year lists only the classes in it.
 */
export function listTests(db, scope = {}, visible = null) {
  const { scope: kind, year, klass, courses } = coursesInScope(db, scope, visible);
  return {
    scope: kind,
    year: year ? { id: year.id, name: year.name, startsOn: year.startsOn, summerStartsOn: year.summerStartsOn, endsOn: year.endsOn } : null,
    class: klass ? { id: klass.id, name: klass.name } : null,
    groups: courses.map((course) => ({
      courseId: course.id,
      classId: course.classId,
      className: course.className,
      subject: course.subject,
      language: course.language,
      offlineKinds: offlineColumnKinds.filter((gradebookKind) => categoriesInUse(course).includes(entryCategory[gradebookKind])),
      tests: courseTests(db, course.id),
      // The course's projects with their handouts (`project-handout`), and whether a new one can be created.
      projectsInUse: categoriesInUse(course).includes("projects"),
      projects: courseProjects(db, course.id),
      // The events the course sees, for the new project's date picker (`calendar-events`).
      events: courseEvents(db, course.id),
    })),
  };
}

// ------------------------------------------------------------------ sittings

/** An instant given by the client, as the ISO string the database stores. */
function instant(value, key) {
  const parsed = typeof value === "string" ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(parsed)) throw new InvalidInputError(key);
  return new Date(parsed).toISOString();
}

function sittingRow(db, id) {
  const row = db.prepare("SELECT * FROM sitting WHERE id = ?").get(id);
  if (!row) throw new NotFoundError("exam.errors.tests.noSitting");
  return row;
}

/** A sitting with its test's course and its participants, as its pages show it. */
export function getSitting(db, id, at = now()) {
  const row = sittingRow(db, id);
  const test = testRow(db, row.test_id);
  const sitting = testSittings(db, row.test_id, at).find((candidate) => candidate.id === id);
  const variables = test.kind === "offline" ? testVariables(db, test, row) : [];
  return { ...sitting, testId: test.id, testName: test.name, courseId: test.course_id, kind: test.kind ?? "online", handouts: test.kind === "offline" ? handoutsOf(test) : [], variables };
}

/**
 * The participants of a sitting: everyone on the course's class roster who has
 * not left, or the `selected` ones among them. Anybody else is refused.
 */
function participantsOf(db, test, selected) {
  const course = getCourse(db, test.course_id);
  const roster = rosterOf(db, course.classId)
    .filter((entry) => entry.leftAt === null)
    .map((entry) => entry.username);
  if (selected === null || selected === undefined) {
    if (roster.length === 0) throw new InvalidInputError("exam.errors.tests.emptyRoster");
    return roster;
  }
  if (!Array.isArray(selected) || selected.length === 0) {
    throw new InvalidInputError("exam.errors.tests.chooseStudent");
  }
  const usernames = [...new Set(selected.map((username) => String(username).trim().toLowerCase()))];
  const strangers = usernames.filter((username) => !roster.includes(username));
  if (strangers.length > 0) throw new InvalidInputError("exam.errors.tests.notOnRoster", { count: strangers.length, names: strangers.join(", ") });
  return usernames;
}

/**
 * A sitting's start window and duration, checked (sitting-start-window design
 * D1): the start window has to close in the future and after it opens, and be
 * at most 600 minutes long; the duration is 1 to 600 minutes and may be longer
 * than the start window, since every attempt runs its full duration from its
 * own start.
 */
function sittingTimes({ opensAt, closesAt, durationMinutes }, at = now()) {
  const opens = instant(opensAt, "exam.errors.tests.startFormat");
  const closes = instant(closesAt, "exam.errors.tests.endFormat");
  if (!(opens < closes)) throw new InvalidInputError("exam.errors.tests.opensBeforeCloses");
  if (closes <= at) throw new InvalidInputError("exam.errors.tests.closesInFuture");
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 600) {
    throw new InvalidInputError("exam.errors.tests.durationMinutes");
  }
  if (Date.parse(closes) - Date.parse(opens) > 600 * 60000) throw new InvalidInputError("exam.errors.tests.startWindowLength");
  return { opens, closes, durationS: durationMinutes * 60 };
}

/** The first sitting of a test, the one its make-ups take their duration from, or null. */
function firstSitting(db, testId) {
  return db.prepare("SELECT * FROM sitting WHERE test_id = ? AND makeup = 0 ORDER BY opens_at, id LIMIT 1").get(testId) ?? null;
}

/**
 * Schedules a sitting of a test. The first one is written by the whole roster
 * of the course's class - or by the `participants` chosen; every later one is
 * a make-up with the first one's duration, for everybody who has not written
 * the test and the `retakes` marked (makeup-for-everyone-not-written design
 * D1, D2), its participants never chosen.
 */
export function createSitting(db, testId, input = {}) {
  const test = testRow(db, testId);
  if (test.kind === "offline") return createOfflineSitting(db, test, input);
  const { opensAt, closesAt, durationMinutes, participants = null } = input;
  if (db.prepare("SELECT 1 FROM test_question WHERE test_id = ? LIMIT 1").get(testId) === undefined) {
    throw new ConflictError("exam.errors.tests.noQuestions");
  }
  const first = firstSitting(db, testId);
  const makeup = first !== null;
  checkParticipantFields(makeup, input);
  const times = sittingTimes({ opensAt, closesAt, durationMinutes: makeup ? first.duration_s / 60 : durationMinutes });
  const usernames = makeup ? [] : participantsOf(db, test, participants);
  const retakes = makeup ? chosenRetakes(db, test, input.retakes) ?? [] : [];
  return inTransaction(db, () => {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, makeup, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(testId, times.opens, times.closes, times.durationS, makeup ? 1 : 0, now());
    const id = Number(lastInsertRowid);
    const take = db.prepare("INSERT INTO sitting_participant (sitting_id, username) VALUES (?, ?)");
    for (const username of usernames) take.run(id, username);
    if (makeup) writeRetakes(db, id, retakes);
    refreshUsageDate(db, testId);
    refreshMakeups(db, testId, now(), { also: makeup ? id : null });
    return getSitting(db, id);
  });
}

/** Refuses a change to a sitting that has opened already. */
function requireNotOpened(row, at = now()) {
  if (row.opens_at <= at) throw new ConflictError("exam.errors.tests.sittingOpened");
}

/**
 * Changes a sitting that has not opened yet: its window, its participants and
 * - for a first sitting without make-ups - its duration.
 */
export function updateSitting(db, id, input = {}) {
  const row = sittingRow(db, id);
  const test = testRow(db, row.test_id);
  if (test.kind === "offline") return updateOfflineSitting(db, row, test, input);
  requireNotOpened(row);
  const makeups = db.prepare("SELECT COUNT(*) AS n FROM sitting WHERE test_id = ? AND makeup = 1").get(row.test_id).n;
  const durationMinutes = input.durationMinutes ?? row.duration_s / 60;
  if (durationMinutes * 60 !== row.duration_s && (row.makeup === 1 || makeups > 0)) {
    throw new ConflictError("exam.errors.tests.makeupDuration");
  }
  const times = sittingTimes({ opensAt: input.opensAt ?? row.opens_at, closesAt: input.closesAt ?? row.closes_at, durationMinutes });
  checkParticipantFields(row.makeup === 1, input);
  const usernames = input.participants === undefined ? null : participantsOf(db, test, input.participants);
  const retakes = row.makeup === 1 ? chosenRetakes(db, test, input.retakes) : undefined;
  return inTransaction(db, () => {
    db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ?, duration_s = ? WHERE id = ?").run(times.opens, times.closes, times.durationS, id);
    if (usernames !== null) {
      db.prepare("DELETE FROM sitting_participant WHERE sitting_id = ?").run(id);
      const take = db.prepare("INSERT INTO sitting_participant (sitting_id, username) VALUES (?, ?)");
      for (const username of usernames) take.run(id, username);
    }
    if (retakes !== undefined) writeRetakes(db, id, retakes);
    refreshUsageDate(db, row.test_id);
    refreshMakeups(db, row.test_id, now(), { also: row.makeup === 1 ? id : null });
    return getSitting(db, id);
  });
}

/**
 * The state of the sitting `row` at `at`, its test's kind and its running
 * attempts taken into account: every state of a stored sitting goes through
 * here, so none forgets the attempts still running (design D2).
 */
function rowState(db, row, at) {
  return sittingTiming(db, row, at).state;
}

/** Refuses anything but a sitting that is open now; an offline one before its start included. */
function requireOpen(db, row, at) {
  if (rowState(db, row, at) !== "open") throw new ConflictError("exam.errors.tests.sittingNotOpen");
}

/**
 * Ends an open sitting now (exam-ui-consistency design D9, sitting-start-window
 * D4): its window closes now - an online sitting's start window only if it is
 * still open, an earlier end of it stays -, and every running attempt is
 * submitted with its saved answers, exactly as at its deadline.
 */
export function endSitting(db, id, at = now()) {
  const row = sittingRow(db, id);
  requireOpen(db, row, at);
  // A window has to end after it opened. An end at the very moment of the
  // opening is refused here rather than left to the schema's check, which would
  // raise from inside the transaction instead of telling the teacher anything.
  if (at <= row.opens_at) throw new ConflictError("exam.errors.tests.sittingEndBeforeOpen");
  inTransaction(db, () => {
    if (at < row.closes_at) db.prepare("UPDATE sitting SET closes_at = ? WHERE id = ?").run(at, id);
    db.prepare("UPDATE attempt SET deadline = ? WHERE sitting_id = ? AND submitted_at IS NULL AND deadline > ?").run(at, id, at);
  });
  finalizeDue(db, at);
  return getSitting(db, id, at);
}

/**
 * Extends a started offline sitting by 5 to 120 minutes: its shared window
 * closes that much later for every participant (`offline-test`). An online
 * sitting is extended by `extendStartWindow` or `extendWritingTime` instead.
 */
export function extendSitting(db, id, { minutes } = {}, at = now()) {
  const row = sittingRow(db, id);
  if (testRow(db, row.test_id).kind !== "offline") throw new ConflictError("exam.errors.tests.extendOnline");
  requireOpen(db, row, at);
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new InvalidInputError("exam.errors.tests.extendMinutes");
  const closes = new Date(Date.parse(row.closes_at) + minutes * 60000).toISOString();
  db.prepare("UPDATE sitting SET closes_at = ? WHERE id = ?").run(closes, id);
  return getSitting(db, id, at);
}

/** The sitting `id` of an online test, or a refusal for an offline one. */
function onlineSittingRow(db, id) {
  const row = sittingRow(db, id);
  if (testRow(db, row.test_id).kind === "offline") throw new ConflictError("exam.errors.tests.extendOffline");
  return row;
}

/**
 * Extends the start window of an online sitting by 5 to 120 minutes, only
 * while it is open (design D4): participants can start that much longer. No
 * running attempt's deadline and not the duration change.
 */
export function extendStartWindow(db, id, { minutes } = {}, at = now()) {
  const row = onlineSittingRow(db, id);
  if (!(row.opens_at <= at && at < row.closes_at)) throw new ConflictError("exam.errors.tests.extendStartClosed");
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new InvalidInputError("exam.errors.tests.extendMinutes");
  const closes = new Date(Date.parse(row.closes_at) + minutes * 60000).toISOString();
  db.prepare("UPDATE sitting SET closes_at = ? WHERE id = ?").run(closes, id);
  return getSitting(db, id, at);
}

/**
 * Extends the writing time of an online sitting by 1 to 120 minutes, only
 * while an attempt in it runs (design D4): the deadline of every attempt
 * running now moves that much later. Submitted attempts, the duration, the
 * start window and attempts started afterwards stay as they are.
 */
export function extendWritingTime(db, id, { minutes } = {}, at = now()) {
  const row = onlineSittingRow(db, id);
  if (row.opens_at > at || runningUntil(db, id, at) === null) throw new ConflictError("exam.errors.tests.extendWritingNone");
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) throw new InvalidInputError("exam.errors.tests.extendWritingMinutes");
  inTransaction(db, () => {
    const running = db.prepare("SELECT id, deadline FROM attempt WHERE sitting_id = ? AND submitted_at IS NULL AND deadline > ?").all(id, at);
    const set = db.prepare("UPDATE attempt SET deadline = ? WHERE id = ?");
    for (const attempt of running) set.run(new Date(Date.parse(attempt.deadline) + minutes * 60000).toISOString(), attempt.id);
  });
  return getSitting(db, id, at);
}

/**
 * Sets a sitting that is over again, in the window `opensAt`-`closesAt`, with
 * its duration and its participants - less those who have left the roster
 * since. Every attempt of the sitting goes with its answers; only an `admin`
 * may delete any, and only as many as `attempts` confirms. Make-ups stay as
 * they are; the usage date and the gradebook column follow the earliest
 * sitting. A test left with no attempt and no opened sitting follows the
 * pool again (`followPoolIfNotBegun`).
 */
export function rescheduleSitting(db, id, { opensAt, closesAt, attempts } = {}, { admin = false } = {}, at = now()) {
  const row = sittingRow(db, id);
  // An offline sitting that is over is followed by a make-up, not set again.
  if (testRow(db, row.test_id).kind === "offline") throw new ConflictError("exam.errors.tests.offlineNoReschedule");
  if (rowState(db, row, at) !== "over") throw new ConflictError("exam.errors.tests.sittingNotOver");
  const written = db.prepare("SELECT COUNT(*) AS n FROM attempt WHERE sitting_id = ?").get(id).n;
  if (written > 0 && !admin) throw new ForbiddenError("Forbidden");
  if (written !== (attempts ?? 0)) throw new ConflictError("exam.errors.tests.attemptsChanged");
  const times = sittingTimes({ opensAt, closesAt, durationMinutes: row.duration_s / 60 }, at);
  const course = getCourse(db, testRow(db, row.test_id).course_id);
  const roster = new Set(rosterOf(db, course.classId).filter((entry) => entry.leftAt === null).map((entry) => entry.username));
  const usernames = db
    .prepare("SELECT username FROM sitting_participant WHERE sitting_id = ? ORDER BY username")
    .all(id)
    .map((participant) => participant.username)
    .filter((username) => roster.has(username));
  if (usernames.length === 0) throw new InvalidInputError("exam.errors.tests.emptyRoster");
  return inTransaction(db, () => {
    const deleted = db.prepare("SELECT username FROM attempt WHERE sitting_id = ? ORDER BY username").all(id).map((attempt) => attempt.username);
    // An attempt's questions, tokens, answers and refused browsers go with it.
    db.prepare("DELETE FROM attempt WHERE sitting_id = ?").run(id);
    db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ? WHERE id = ?").run(times.opens, times.closes, id);
    db.prepare("DELETE FROM sitting_participant WHERE sitting_id = ?").run(id);
    const take = db.prepare("INSERT INTO sitting_participant (sitting_id, username) VALUES (?, ?)");
    for (const username of usernames) take.run(id, username);
    refreshUsageDate(db, row.test_id);
    followPoolIfNotBegun(db, row.test_id, at);
    // Who lost their attempt has not written any more.
    refreshMakeups(db, row.test_id, at);
    return { ...getSitting(db, id), deleted };
  });
}

/**
 * Why `discardTest` refuses the test row `test` at `at`, or null when it
 * would go ahead (makeup-for-everyone-not-written design D4): a closed year;
 * a make-up open or an offline sitting running; nothing opened (online) or
 * started (offline) yet. An open first sitting of an online test does not
 * keep it from going.
 */
function discardRefusal(db, test, at) {
  if (getCourse(db, test.course_id).year.closed) return "exam.errors.years.closed";
  const sittings = db.prepare("SELECT * FROM sitting WHERE test_id = ?").all(test.id);
  const open = sittings.filter((row) => rowState(db, row, at) === "open");
  if (test.kind === "offline") {
    if (open.length > 0) return "exam.errors.tests.discardRunning";
    if (!sittings.some((row) => row.started_at !== null)) return "exam.errors.tests.discardNotStarted";
    return null;
  }
  if (open.some((row) => row.makeup === 1)) return "exam.errors.tests.discardMakeupOpen";
  if (!sittings.some((row) => row.opens_at <= at)) return "exam.errors.tests.discardNotOpened";
  return null;
}

/**
 * How many students have a grade for a question of test `testId`: the results
 * of a test on paper (`offline-test-questions`). 0 before schema 24.
 */
export function gradeCount(db, testId) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'question_grade'").get()) return 0;
  return db
    .prepare("SELECT COUNT(DISTINCT g.username) AS n FROM question_grade g JOIN test_question q ON q.id = g.test_question_id WHERE q.test_id = ?")
    .get(testId).n;
}

/**
 * How many results discarding deletes: an online test's attempts, an offline
 * test's entries in its column, or, for a test with questions, the students
 * graded on it.
 */
function discardCount(db, test) {
  if (test.kind === "offline") {
    if (isPaper(test)) return gradeCount(db, test.id);
    return test.assessment_id === null ? 0 : db.prepare("SELECT COUNT(*) AS n FROM manual_entry WHERE assessment_id = ?").get(test.assessment_id).n;
  }
  return db.prepare("SELECT COUNT(*) AS n FROM attempt WHERE test_id = ?").get(test.id).n;
}

/** What the test page needs for its discard button: `{ allowed, results }`. */
function discardable(db, test, at = now()) {
  return { allowed: discardRefusal(db, test, at) === null, results: discardCount(db, test) };
}

/**
 * Discards a test so that it can be written again from the start
 * (discard-started-online-test design D1-D3, makeup-for-everyone-not-written
 * D4): an online test while its first sitting is open or once it has opened
 * and is over, an offline test once a sitting of it was started and none
 * runs. Every attempt of the test goes with its answers, running or
 * submitted, every sitting goes with it - the make-ups ahead included -, an
 * offline test's results in its column go, and so do the notes in its
 * gradebook column and the teachers' notes on its participants. The test
 * keeps its name, questions, handouts and duration; an online test follows
 * the pool again, an offline one keeps its column and its date. Only as many
 * results as `attempts` confirms may go. Answers the test, the id of the
 * former first sitting and those of all its former sittings, whose live
 * views are told.
 */
export function discardTest(db, id, { attempts } = {}, at = now()) {
  const test = testRow(db, id);
  return inTransaction(db, () => {
    const refusal = discardRefusal(db, test, at);
    if (refusal !== null) throw new ConflictError(refusal);
    if (discardCount(db, test) !== (attempts ?? 0)) throw new ConflictError("exam.errors.tests.attemptsChanged");
    const first = firstSitting(db, id);
    const sittingIds = db.prepare("SELECT id FROM sitting WHERE test_id = ? ORDER BY id").all(id).map((row) => row.id);
    // An attempt's questions, tokens, answers and refused browsers go with it,
    // a sitting's participants with the sitting. The sitting is not ended
    // through `endSitting` first: that would grade attempts only to delete them.
    db.prepare("DELETE FROM result_note WHERE test_id = ?").run(id);
    db.prepare("DELETE FROM teacher_note WHERE test_id = ?").run(id);
    if (test.assessment_id !== null) {
      db.prepare("DELETE FROM result_note WHERE assessment_id = ?").run(test.assessment_id);
      db.prepare("DELETE FROM manual_entry WHERE assessment_id = ?").run(test.assessment_id);
    }
    if (gradeCount(db, id) > 0) {
      db.prepare("DELETE FROM question_grade WHERE test_question_id IN (SELECT id FROM test_question WHERE test_id = ?)").run(id);
    }
    db.prepare("DELETE FROM attempt WHERE test_id = ?").run(id);
    db.prepare("DELETE FROM sitting WHERE test_id = ?").run(id);
    followPoolIfNotBegun(db, id, at);
    refreshUsageDate(db, id);
    return { ...getTest(db, id), discardedSittingId: first?.id ?? null, discardedSittingIds: sittingIds };
  });
}

/**
 * Deletes a sitting that has not opened yet - an offline one also once it is
 * over, never while its window is open. A first sitting goes only after
 * its make-ups. A test left with no attempt and no opened sitting follows the
 * pool again.
 */
export function deleteSitting(db, id) {
  const row = sittingRow(db, id);
  // An offline sitting can go in an emergency also once it is over; never while it runs.
  if (testRow(db, row.test_id).kind === "offline") {
    if (rowState(db, row, now()) === "open") throw new ConflictError("exam.errors.tests.sittingRunning");
  } else requireNotOpened(row);
  if (row.makeup === 0 && db.prepare("SELECT 1 FROM sitting WHERE test_id = ? AND makeup = 1").get(row.test_id)) {
    throw new ConflictError("exam.errors.tests.deleteMakeupsFirst");
  }
  inTransaction(db, () => {
    db.prepare("DELETE FROM sitting WHERE id = ?").run(id);
    refreshUsageDate(db, row.test_id);
    refreshColumnDate(db, row.test_id);
    followPoolIfNotBegun(db, row.test_id);
    // A deleted started offline sitting takes its presence with it.
    refreshMakeups(db, row.test_id);
  });
  return { deleted: id };
}

// ------------------------------------------------------------ offline tests

/** The gradebook categories an offline test can count in (design D9). */
const offlineColumnKinds = Object.freeze(["test", "shorttest"]);

/** An offline test's duration in minutes, checked, as seconds. */
function offlineDuration(durationMinutes) {
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 600) {
    throw new InvalidInputError("exam.errors.tests.durationMinutes");
  }
  return durationMinutes * 60;
}

/** A handout chosen by the teacher: a Markdown file of the corpus that is there now. */
function chosenHandout(value) {
  const corpusPath = handoutPath(value);
  if (!handoutResolves(corpusPath)) throw new InvalidInputError("exam.errors.handouts.notFound", { path: corpusPath });
  return corpusPath;
}

/**
 * The handouts after a change: `handoutA`/`handoutB` as given - undefined
 * keeps one, null removes it. Removing A while B is set makes B the only one;
 * a B without an A is refused.
 */
function nextHandouts(current, { handoutA, handoutB }) {
  let a = handoutA === undefined ? current.a : handoutA === null ? null : chosenHandout(handoutA);
  let b = handoutB === undefined ? current.b : handoutB === null ? null : chosenHandout(handoutB);
  if (a === null && b !== null) {
    if (handoutB !== undefined && handoutB !== null) throw new InvalidInputError("exam.errors.handouts.bWithoutA");
    [a, b] = [b, null];
  }
  return { a, b };
}

/** The date in Vienna of `iso`, kept inside the school year a column has to lie in. */
function dateInYear(iso, year) {
  const date = viennaDate(iso);
  return date < year.startsOn ? year.startsOn : date > year.endsOn ? year.endsOn : date;
}

/** What a test answers beyond the online fields: an offline test's duration, column and handouts. */
function offlineFields(db, row) {
  if (row.kind !== "offline") return { handouts: [], variables: [], twoGroups: false, paper: false, grades: 0 };
  const column = row.assessment_id === null ? null : db.prepare("SELECT * FROM assessment WHERE id = ?").get(row.assessment_id);
  return {
    // A test on paper composed from the pool (`offline-test-questions`), its groups and how many students are graded.
    paper: isPaper(row),
    twoGroups: hasTwoGroups(db, row),
    grades: gradeCount(db, row.id),
    durationS: row.duration_s,
    gradebookKind: column?.kind ?? null,
    assessmentId: row.assessment_id,
    handouts: handoutsOf(row),
    // Whether the test's name follows its handouts: its column's flag (offline-test-named-by-handout D1).
    nameFromHandout: column?.name_from_handout === 1,
    variables: testVariables(db, row),
    // Whether the test's results reach its students, and since when: its column's release (column-grade-release D3).
    // A database before migration 031 has no release on the column and reads as released.
    released: column?.released_at !== null,
    releasedAt: column?.released_at ?? null,
  };
}

/**
 * Releases an offline test's results to its students, or takes the release
 * back (`offline-test`, column-grade-release design D3): the release of its
 * column, by `setColumnRelease`. Always the whole test: every student, both
 * groups, every result entered later. Releasing again keeps the first time;
 * taking back an unreleased test does nothing. Changes no result. Refused for
 * an online test and in a closed school year. `test.released_at` is written
 * in step, so a rollback to code before migration 031 reads the same state;
 * nothing else reads it. Answers the test as `getTest` does.
 */
export function setRelease(db, id, released) {
  const test = testRow(db, id);
  if (test.kind !== "offline" || test.assessment_id === null) throw new ConflictError("exam.errors.tests.releaseOnlyOffline");
  if (getCourse(db, test.course_id).year.closed) throw new ConflictError("exam.errors.years.closed");
  inTransaction(db, () => {
    const column = setColumnRelease(db, test.assessment_id, released);
    db.prepare("UPDATE test SET released_at = ? WHERE id = ?").run(column.releasedAt, id);
  });
  return getTest(db, id);
}

/** The handout variables the module fills itself; a teacher cannot set them (design D4). */
export const autoVariables = Object.freeze(["CLASS", "DATE"]);

/**
 * The variables the module fills for the offline test row `row` (design D4,
 * submission-platform D8): `CLASS` and `DATE`, and `REPO_LINK` while the
 * test's column has an assignment with an accept link.
 */
export function autoVariablesOf(db, row) {
  return repoLink(db, row.assessment_id) === null ? [...autoVariables] : [...autoVariables, repoLinkVariable];
}

/** A Vienna date `YYYY-MM-DD` as a handout writes it: `DD.MM.YYYY`. */
function handoutDate(iso) {
  const [year, month, day] = viennaDate(iso).split("-");
  return `${day}.${month}.${year}`;
}

/**
 * The sitting whose date `DATE` stands for when no participant's sitting is
 * given - the teacher's preview and the solution page (design D5): the first
 * started one, otherwise the first planned one, otherwise none.
 */
function previewSitting(db, testId) {
  return (
    db.prepare("SELECT * FROM sitting WHERE test_id = ? AND started_at IS NOT NULL ORDER BY started_at, id LIMIT 1").get(testId) ??
    db.prepare("SELECT * FROM sitting WHERE test_id = ? ORDER BY opens_at, id LIMIT 1").get(testId) ??
    null
  );
}

/**
 * The date a printed sheet of a test on paper carries, as a handout's `DATE`
 * (pool-quickie design D6): that of `sitting` - started, otherwise planned -
 * or of the preview's sitting without one; null while the test has no
 * sitting.
 */
export function sheetDate(db, testId, sitting = undefined) {
  const dated = sitting === undefined ? previewSitting(db, testId) : sitting;
  return dated ? handoutDate(dated.started_at ?? dated.opens_at) : null;
}

/**
 * The variables of an offline test's handouts as its page shows them
 * (`exam-handout`, design D4): `{ name, value, auto, missing }` for every name
 * the resolving handouts hold now, in their order. `CLASS` is the course's
 * class and `DATE` the date of `sitting` - started, otherwise planned - or of
 * the preview's sitting when none is given; both are never missing. Every
 * other name has its stored value, or none and is missing.
 */
export function testVariables(db, row, sitting = undefined) {
  const names = handoutVariableNames(row);
  if (names.length === 0) return [];
  const stored = new Map(db.prepare("SELECT name, value FROM test_variable WHERE test_id = ?").all(row.id).map((entry) => [entry.name, entry.value]));
  const link = repoLink(db, row.assessment_id);
  return names.map((name) => {
    // As every page shows a class (`displayClass`): stored in lower case, written in capitals.
    if (name === "CLASS") return { name, value: getCourse(db, row.course_id).className.toUpperCase(), auto: true, missing: false };
    // The accept link of the column's assignment while it has one; the teacher's value stays stored (submission-platform D8).
    if (name === repoLinkVariable && link !== null) return { name, value: link, auto: true, missing: false };
    if (name === "DATE") {
      const dated = sitting === undefined ? previewSitting(db, row.id) : sitting;
      return { name, value: dated ? handoutDate(dated.started_at ?? dated.opens_at) : null, auto: true, missing: false };
    }
    const value = stored.get(name) ?? null;
    return { name, value, auto: false, missing: value === null };
  });
}

/**
 * What keeps handout `group` of the offline test row `test` from being printed
 * (print-offline-handout design D3): the names of that handout's own variables
 * without a value, in their order. `DATE` is that of `sitting`, or of the
 * preview's sitting without one, and counts here - unlike `missing` - when
 * there is no sitting at all: paper cannot be corrected. `CLASS` always has a
 * value. A missing value of the other handout does not keep this one back.
 */
export function printBlockers(db, test, group, sitting = undefined) {
  const corpusPath = group === "A" ? test.handout_a : group === "B" ? test.handout_b : null;
  const own = new Set(variableNamesOf(corpusPath));
  return testVariables(db, test, sitting)
    .filter((variable) => own.has(variable.name) && variable.value === null)
    .map((variable) => variable.name);
}

/**
 * The values `renderHandout` fills a handout of test `testId` with: a name to
 * its value, for the names that have one. `DATE` is that of `sittingId` for a
 * participant's handout, and that of the preview's sitting without one
 * (design D5).
 */
export function variablesFor(db, testId, sittingId = null) {
  const row = testRow(db, testId);
  if (row.kind !== "offline") return {};
  const sitting = sittingId === null ? undefined : sittingRow(db, sittingId);
  const values = {};
  for (const { name, value } of testVariables(db, row, sitting)) {
    if (value !== null) values[name] = value;
  }
  return values;
}

/** The longest value a handout variable may have. */
const variableValueMax = 500;

/**
 * Sets the values of an offline test's handout variables (design D3, D4):
 * `values` maps a name to its value, and an empty value removes it. Refused,
 * with nothing written, for `CLASS` and `DATE`, for a name the syntax cannot
 * write, and for a value that is no single line of at most 500 characters or
 * holds `%%` or `@@@`. Allowed in every state of the test, during the window
 * too. Names not given keep their values.
 */
export function setTestVariables(db, id, values) {
  const test = testRow(db, id);
  if (test.kind !== "offline") throw new ConflictError("exam.errors.tests.onlineNoVariables");
  if (values === null || typeof values !== "object" || Array.isArray(values)) throw new InvalidInputError("exam.errors.tests.variableValue");
  const auto = autoVariablesOf(db, test);
  const writes = Object.entries(values).map(([name, value]) => {
    if (auto.includes(name)) throw new InvalidInputError("exam.errors.tests.variableAuto", { name });
    if (!handoutVariableName.test(name)) throw new InvalidInputError("exam.errors.tests.variableName", { name });
    if (value !== null && typeof value !== "string") throw new InvalidInputError("exam.errors.tests.variableValue", { name });
    const text = (value ?? "").trim();
    if (/[\r\n]/.test(text) || text.includes("%%") || text.includes("@@@") || text.length > variableValueMax) {
      throw new InvalidInputError("exam.errors.tests.variableValue", { name });
    }
    return [name, text];
  });
  return inTransaction(db, () => {
    for (const [name, text] of writes) {
      if (text === "") {
        db.prepare("DELETE FROM test_variable WHERE test_id = ? AND name = ?").run(id, name);
      } else {
        db.prepare(
          "INSERT INTO test_variable (test_id, name, value) VALUES (?, ?, ?) ON CONFLICT (test_id, name) DO UPDATE SET value = excluded.value"
        ).run(id, name, text);
      }
    }
    return getTest(db, id);
  });
}

/**
 * Creates the offline test `name` for a course (design D1, D9): a duration in
 * minutes, the gradebook category it counts in - `test` or `shorttest`, of
 * those the course uses - and optionally its handouts, or the pool questions
 * `questionIds` of its group A instead (`offline-test-questions`). Its column
 * is created with it, named by the test and dated today until a sitting is
 * planned. Without a name the test takes its handouts' title and follows
 * them (offline-test-named-by-handout D3); that needs a handout, and a test
 * on paper needs a name.
 */
export function createOfflineTest(db, courseId, { name, durationMinutes, gradebookKind, handoutA = null, handoutB = null, questionIds } = {}) {
  const course = getCourse(db, courseId);
  const follows = emptyName(name);
  if (follows && questionIds !== undefined) throw new InvalidInputError("exam.errors.tests.name");
  if (follows && (emptyName(handoutA) || !hasFlag(db))) throw new InvalidInputError("exam.errors.tests.nameOrHandout");
  const typed = follows ? null : normalizeName(name);
  const durationS = offlineDuration(durationMinutes);
  checkGradebookKind(course, gradebookKind);
  const handouts = nextHandouts({ a: null, b: null }, { handoutA, handoutB });
  const questions = questionIds === undefined ? null : chosenQuestions(db, questionIds, { paper: true });
  if (questions !== null && handouts.a !== null) throw new ConflictError("exam.errors.tests.handoutsOrQuestions");
  const trimmed = typed ?? testHandoutTitle(handouts.a, handouts.b);
  // A handout page whose name is only position and kind gives no title.
  if (trimmed === null) throw new InvalidInputError("exam.errors.tests.name");
  return inTransaction(db, () => {
    const test = insertTest(db, course, trimmed, { durationS, handouts, gradebookKind, paper: questions !== null });
    if (follows) setNameFollows(db, test.assessment_id, true);
    if (questions !== null) snapshot(db, test, questions);
    return getTest(db, test.id);
  });
}

/**
 * Changes an offline test: its name, which renames its column and stops it
 * following its handouts - an empty one makes it follow them again, refused
 * without a handout and on paper (offline-test-named-by-handout D3); its duration,
 * only while none of its sittings has started, which the planned ones take
 * on; its handouts; or the questions `questionIds` of its `group`, A by
 * default, in that order, only while no sitting has started
 * (`offline-test-questions`). A test has handouts or questions, never both.
 * Group A emptied while group B holds questions makes B's questions A's.
 */
function updateOfflineTest(db, test, { name, durationMinutes, handoutA, handoutB, questionIds, group = "A" } = {}) {
  let questions = null;
  if (questionIds !== undefined) {
    if (!handoutGroups.includes(group)) throw new InvalidInputError("exam.errors.tests.handoutGroup");
    if (test.handout_a !== null) throw new ConflictError("exam.errors.tests.handoutsOrQuestions");
    // Questions are for a test created on paper from the pool only.
    if (!isPaper(test)) throw new ConflictError("exam.errors.tests.offlineNoQuestions");
    const keep = db.prepare("SELECT question_id FROM test_question WHERE test_id = ? AND question_id IS NOT NULL").all(test.id).map((row) => row.question_id);
    questions = chosenQuestions(db, questionIds, { keep, paper: true, empty: true });
    if (testBegun(db, test.id)) throw new ConflictError("exam.errors.tests.paperQuestionsFixed");
  }
  if ((handoutA || handoutB) && isPaper(test)) throw new ConflictError("exam.errors.tests.handoutsOrQuestions");
  // A name left out stays as it is; an empty one follows the handouts, a typed one stands.
  const follows = name === undefined ? null : emptyName(name);
  if (follows && isPaper(test)) throw new InvalidInputError("exam.errors.tests.name");
  const trimmed = follows === false ? normalizeName(name) : test.name;
  const durationS = durationMinutes === undefined ? test.duration_s : offlineDuration(durationMinutes);
  if (durationS !== test.duration_s && db.prepare("SELECT 1 FROM sitting WHERE test_id = ? AND started_at IS NOT NULL").get(test.id)) {
    throw new ConflictError("exam.errors.tests.offlineDurationFixed");
  }
  const handouts = nextHandouts({ a: test.handout_a, b: test.handout_b }, { handoutA, handoutB });
  if (follows && (handouts.a === null || test.assessment_id === null || !hasFlag(db))) throw new InvalidInputError("exam.errors.tests.nameOrHandout");
  return inTransaction(db, () => {
    db.prepare("UPDATE test SET name = ?, duration_s = ?, handout_a = ?, handout_b = ?, updated_at = ? WHERE id = ?").run(
      trimmed,
      durationS,
      handouts.a,
      handouts.b,
      now(),
      test.id
    );
    if (test.assessment_id !== null && trimmed !== test.name) {
      db.prepare("UPDATE assessment SET name = ? WHERE id = ?").run(trimmed, test.assessment_id);
    }
    if (follows !== null) setNameFollows(db, test.assessment_id, follows);
    // Every write of a handout path renames a test that follows its handouts.
    if (test.assessment_id !== null) followHandout(db, test.assessment_id);
    if (questions !== null) replaceGroup(db, test, group, questions);
    // The test's duration is only the proposal for a first sitting: sittings
    // already planned keep their own (offline-sitting-periods design D4).
    return getTest(db, test.id);
  });
}

/** Where a planned window opening at `opens` and running `durationS` ends. */
function plannedClose(opens, durationS) {
  return new Date(Date.parse(opens) + durationS * 1000).toISOString();
}

/** A planned offline window: it opens at `opensAt` for the sitting's duration, and has to end in the future. */
function plannedTimes(opensAt, durationS, at = now()) {
  const opens = instant(opensAt, "exam.errors.tests.startFormat");
  const closes = plannedClose(opens, durationS);
  if (closes <= at) throw new InvalidInputError("exam.errors.tests.closesInFuture");
  return { opens, closes };
}

/**
 * Moves an offline test's column to the date of its first sitting: the day it
 * was started, or the day it is planned for while it has not (design D2, D9).
 * Inside a transaction.
 */
function refreshColumnDate(db, testId) {
  const test = testRow(db, testId);
  if (test.assessment_id === null) return;
  const first = firstSitting(db, testId);
  if (first === null) return;
  const date = dateInYear(first.started_at ?? first.opens_at, getCourse(db, test.course_id).year);
  const before = db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(test.assessment_id)?.held_on;
  db.prepare("UPDATE assessment SET held_on = ? WHERE id = ?").run(date, test.assessment_id);
  // An offline test's date moved to today or later opens the assignment the server closed (submission-close).
  windowOnRedate(db, test.assessment_id, before);
}

/** Writes a sitting's participants, keeping the attendance of those who stay. Inside a transaction. */
function writeParticipants(db, sittingId, usernames) {
  const placeholders = usernames.map(() => "?").join(", ");
  db.prepare(`DELETE FROM sitting_participant WHERE sitting_id = ? AND username NOT IN (${placeholders})`).run(sittingId, ...usernames);
  const take = db.prepare("INSERT OR IGNORE INTO sitting_participant (sitting_id, username) VALUES (?, ?)");
  for (const username of usernames) take.run(sittingId, username);
}

// ----------------------------------------------------------------- make-ups

/**
 * The retakes a make-up request names (design D2): every one on the roster,
 * not left, and counted as having written the test; anybody else is refused
 * by name. Undefined keeps the current ones.
 */
function chosenRetakes(db, test, retakes) {
  if (retakes === undefined) return undefined;
  if (!Array.isArray(retakes)) throw new InvalidInputError("exam.errors.tests.retakeList");
  const usernames = [...new Set(retakes.map((username) => String(username).trim().toLowerCase()))];
  const roster = activeRoster(db, test);
  const strangers = usernames.filter((username) => !roster.includes(username));
  if (strangers.length > 0) throw new InvalidInputError("exam.errors.tests.notOnRoster", { count: strangers.length, names: strangers.join(", ") });
  const written = writtenOf(db, test.id);
  const unwritten = usernames.filter((username) => !written.has(username));
  if (unwritten.length > 0) throw new InvalidInputError("exam.errors.tests.retakeNotWritten", { count: unwritten.length, names: unwritten.join(", ") });
  return usernames;
}

/**
 * What a sitting request may say about participants (design D2): a make-up
 * takes no `participants`, only `retakes`; a first sitting takes no `retakes`.
 */
function checkParticipantFields(makeup, input) {
  if (makeup && input.participants !== undefined) throw new InvalidInputError("exam.errors.tests.makeupNoChoice");
  if (!makeup && input.retakes !== undefined) throw new InvalidInputError("exam.errors.tests.retakesOnlyMakeup");
}

/**
 * Marks exactly `usernames` as the retakes of the make-up `sittingId`, adding
 * a row for each one who has none. The others lose the mark;
 * `refreshMakeups`, called next, takes those who have written out. Inside a
 * transaction.
 */
function writeRetakes(db, sittingId, usernames) {
  db.prepare("UPDATE sitting_participant SET retake = 0 WHERE sitting_id = ? AND retake = 1").run(sittingId);
  const take = db.prepare("INSERT OR IGNORE INTO sitting_participant (sitting_id, username) VALUES (?, ?)");
  const mark = db.prepare("UPDATE sitting_participant SET retake = 1 WHERE sitting_id = ? AND username = ?");
  for (const username of usernames) {
    take.run(sittingId, username);
    mark.run(sittingId, username);
  }
}


/**
 * Plans a sitting of an offline test (design D2): its planned start and its
 * participants - the whole roster, or those chosen; every later one is a
 * make-up for everybody not present in a started sitting and the `retakes`
 * marked (makeup-for-everyone-not-written design D1, D2). Its window is
 * planned from the start for its own `durationMinutes` - by default the
 * test's for a first sitting and the first sitting's for a make-up
 * (offline-sitting-periods design D4) - and opens only when a teacher starts
 * it.
 */
function createOfflineSitting(db, test, input = {}) {
  const { opensAt, participants = null } = input;
  const first = firstSitting(db, test.id);
  const makeup = first !== null;
  checkParticipantFields(makeup, input);
  const durationS = input.durationMinutes === undefined ? (makeup ? first.duration_s : test.duration_s) : offlineDuration(input.durationMinutes);
  const times = plannedTimes(opensAt, durationS);
  const usernames = makeup ? [] : participantsOf(db, test, participants);
  const retakes = makeup ? chosenRetakes(db, test, input.retakes) ?? [] : [];
  return inTransaction(db, () => {
    const { lastInsertRowid } = db
      .prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, makeup, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .run(test.id, times.opens, times.closes, durationS, makeup ? 1 : 0, now());
    const id = Number(lastInsertRowid);
    if (makeup) writeRetakes(db, id, retakes);
    else writeParticipants(db, id, usernames);
    refreshColumnDate(db, test.id);
    refreshMakeups(db, test.id, now(), { also: makeup ? id : null });
    return getSitting(db, id);
  });
}

/** Refuses a change to an offline sitting that has been started. */
function requireNotStarted(row) {
  if (row.started_at !== null) throw new ConflictError("exam.errors.tests.sittingStarted");
}

/**
 * Changes the planned start, the duration (`durationMinutes`, kept when
 * missing) and the participants of an offline sitting not yet started.
 */
function updateOfflineSitting(db, row, test, input = {}) {
  requireNotStarted(row);
  const durationS = input.durationMinutes === undefined ? row.duration_s : offlineDuration(input.durationMinutes);
  const times = plannedTimes(input.opensAt ?? row.opens_at, durationS);
  checkParticipantFields(row.makeup === 1, input);
  const usernames = input.participants === undefined ? null : participantsOf(db, test, input.participants);
  const retakes = row.makeup === 1 ? chosenRetakes(db, test, input.retakes) : undefined;
  return inTransaction(db, () => {
    db.prepare("UPDATE sitting SET opens_at = ?, closes_at = ?, duration_s = ? WHERE id = ?").run(times.opens, times.closes, durationS, row.id);
    if (usernames !== null) writeParticipants(db, row.id, usernames);
    if (retakes !== undefined) writeRetakes(db, row.id, retakes);
    refreshColumnDate(db, row.test_id);
    refreshMakeups(db, row.test_id, now(), { also: row.makeup === 1 ? row.id : null });
    return getSitting(db, row.id);
  });
}

/**
 * Starts an offline sitting now (design D2): its window runs from `at` for
 * the sitting's duration, and its column is dated by the day. Refused for an
 * online sitting, for one already started, while a handout of the test
 * does not resolve - the refusal names the handout to choose again - and
 * while a variable of a handout has no value - the refusal names them
 * (`exam-handout`, offline-handout-variables design D6).
 */
export function startSitting(db, id, at = now()) {
  const row = sittingRow(db, id);
  const test = testRow(db, row.test_id);
  if (test.kind !== "offline") throw new ConflictError("exam.errors.tests.onlineNoStart");
  requireNotStarted(row);
  // A test on paper (pool-quickie design D3): its copy is the snapshot from
  // this start on, since it has begun. One whose questions all went from the
  // pool cannot start.
  if (isPaper(test) && !hasQuestions(db, test.id)) throw new ConflictError("exam.errors.tests.noQuestionsToStart");
  const broken = handoutsOf(test).find((handout) => !handout.resolves);
  if (broken) throw new ConflictError("exam.errors.tests.handoutUnresolved", { group: broken.group, path: broken.path });
  const missing = testVariables(db, test, row).filter((variable) => variable.missing).map((variable) => variable.name);
  if (missing.length > 0) throw new ConflictError("exam.errors.tests.handoutVariablesMissing", { names: missing.join(", ") });
  inTransaction(db, () => {
    db.prepare("UPDATE sitting SET started_at = ?, opens_at = ?, closes_at = ? WHERE id = ?").run(at, at, plannedClose(at, row.duration_s), id);
    refreshColumnDate(db, row.test_id);
    // Its participants are fixed now; who is present in it has written for the make-ups ahead.
    refreshMakeups(db, row.test_id, at);
  });
  return getSitting(db, id);
}

/**
 * Marks `username` present or absent in an offline sitting and puts them in
 * handout group A or B (design D3): `present` and `group` as given, either
 * one alone. Allowed before, during and after the window. Refused for
 * somebody who is not a participant, and group B for a test without a second
 * handout.
 */
export function setAttendance(db, sittingId, username, { present, group } = {}) {
  const row = sittingRow(db, sittingId);
  const test = testRow(db, row.test_id);
  if (test.kind !== "offline") throw new ConflictError("exam.errors.tests.onlineNoAttendance");
  const name = String(username ?? "").trim().toLowerCase();
  const participant = db.prepare("SELECT * FROM sitting_participant WHERE sitting_id = ? AND username = ?").get(sittingId, name);
  if (!participant) throw new NotFoundError("exam.errors.tests.notParticipant");
  if (present !== undefined && typeof present !== "boolean") throw new InvalidInputError("exam.errors.tests.presentFlag");
  if (group !== undefined && !handoutGroups.includes(group)) throw new InvalidInputError("exam.errors.tests.handoutGroup");
  if (group === "B" && !hasTwoGroups(db, test)) throw new InvalidInputError("exam.errors.tests.noHandoutB");
  const nextPresent = present === undefined ? participant.present : present ? 1 : 0;
  const nextGroup = group ?? participant.handout_group;
  inTransaction(db, () => {
    db.prepare("UPDATE sitting_participant SET present = ?, handout_group = ? WHERE sitting_id = ? AND username = ?").run(nextPresent, nextGroup, sittingId, name);
    // Present in a started sitting is having written, for the make-ups ahead (makeup-for-everyone-not-written D1).
    refreshMakeups(db, row.test_id);
  });
  return { username: name, present: nextPresent === 1, group: nextGroup };
}

/**
 * Suggests the groups of an offline sitting from its seating arrangement
 * (seating-groups-and-sitting-arrangement D5): every present participant with
 * a seat goes to group A on the left-hand seat of a bench (side 0, the
 * teacher's left seen from the teacher's wall below the plan) and to group B
 * on the right-hand one, whether or not the other seat is taken. Absent
 * participants and those without a seat keep their group. One transaction
 * and one make-up refresh, with the effects of a change in the table.
 * Answers how many sit in A and in B, how many were kept, and the changed
 * participants in the shape `setAttendance` answers.
 */
export function suggestGroups(db, sittingId) {
  const row = sittingRow(db, sittingId);
  const test = testRow(db, row.test_id);
  if (test.kind !== "offline") throw new ConflictError("exam.errors.tests.onlineNoAttendance");
  if (!hasTwoGroups(db, test)) throw new InvalidInputError("exam.errors.tests.noHandoutB");
  return inTransaction(db, () => {
    const arrangement = sittingArrangement(db, sittingId);
    if (!arrangement) throw new ConflictError("exam.errors.seating.noPlan");
    const sideOf = new Map();
    for (const bench of arrangement.benches) bench.seats.forEach((person, side) => person && sideOf.set(person.username, side));
    const participants = db.prepare("SELECT username, present, handout_group FROM sitting_participant WHERE sitting_id = ? ORDER BY username").all(sittingId);
    const update = db.prepare("UPDATE sitting_participant SET handout_group = ? WHERE sitting_id = ? AND username = ?");
    const counts = { a: 0, b: 0, kept: 0 };
    const changed = [];
    for (const participant of participants) {
      const side = sideOf.get(participant.username);
      if (participant.present !== 1 || side === undefined) {
        counts.kept += 1;
        continue;
      }
      const group = side === 0 ? "A" : "B";
      counts[group === "A" ? "a" : "b"] += 1;
      if (group === participant.handout_group) continue;
      update.run(group, sittingId, participant.username);
      changed.push({ username: participant.username, present: true, group });
    }
    // Present in a started sitting is having written; the group counts in the make-ups ahead as one changed in the table.
    refreshMakeups(db, row.test_id);
    return { ...counts, participants: changed };
  });
}

/**
 * The handout group that counts for each participant of a course's offline
 * tests (offline-test-group-factor design D3): their group in the latest
 * sitting of the test that was started and in which they were marked present.
 * Answers a map from `testId/username` to 'A' or 'B'; somebody missing from it
 * counts as group A. A planned sitting is not one anybody was present at yet,
 * so a scheduled make-up changes nothing before it starts. Shared by the
 * gradebook, which raises the results of a group by the test's factor.
 */
export function countingGroups(db, courseId) {
  const rows = db
    .prepare(
      `SELECT test_id, username, handout_group FROM (
         SELECT s.test_id, p.username, p.handout_group,
           ROW_NUMBER() OVER (PARTITION BY s.test_id, p.username ORDER BY s.started_at DESC, s.id DESC) AS latest
         FROM sitting_participant p JOIN sitting s ON s.id = p.sitting_id JOIN test t ON t.id = s.test_id
         WHERE t.course_id = ? AND t.kind = 'offline' AND s.started_at IS NOT NULL AND p.present = 1
       ) WHERE latest = 1`
    )
    .all(courseId);
  return new Map(rows.map((row) => [`${row.test_id}/${row.username}`, row.handout_group]));
}
