/**
 * Fixtures the exam module's checks share. Not a check itself: its name does
 * not end in `.test.js`, so the runner loads it only through an import.
 */

import { saveAnswer, writingView } from "../exam/attempts.js";
import { setCover, setTick } from "../exam/competences.js";
import { createLine, setDefaultLine } from "../exam/lines.js";

/**
 * Enters `username` - by default `tdent`, the teacher the route checks ask as
 * - in the class `classId` (`class-teachers`), straight in the database: a
 * teacher sees only the classes they are entered in, and the route checks are
 * about something else. On a database at a schema before the teachers' list
 * there is nothing to enter, and nothing is.
 */
export function enterTeacher(db, classId, username = "tdent") {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'class_teacher'").get()) return;
  db.prepare("INSERT OR IGNORE INTO class_teacher (class_id, username) VALUES (?, ?)").run(classId, username);
}

/**
 * Makes `lessons` (`{ weekday, period, label? }`) the lessons `username`
 * teaches in the course `courseId`, straight in the database: the checks that
 * need a timetable are about something else. As before lessons had several
 * teachers (course-lesson-teachers D1), it replaces that teacher's place in
 * the configured `periods` only: they are taken off the course's other
 * lessons there, a lesson left without a teacher goes, and colleagues stay
 * where they are. A lesson named with a `label` takes it; without one it
 * keeps the name it has. Nobody need be entered in the class. The rules of
 * entering lessons are checked through `setCourseLessons` itself.
 */
export function enterLessons(db, courseId, username, lessons, periods) {
  const key = username.toLowerCase();
  const configured = new Set(periods.map((period) => period.n));
  const mine = db.prepare("SELECT weekday, period FROM course_lesson_teacher WHERE course_id = ? AND username = ?").all(courseId, key);
  for (const { weekday, period } of mine) {
    if (!configured.has(period)) continue;
    db.prepare("DELETE FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ? AND username = ?").run(courseId, weekday, period, key);
    db.prepare(
      "DELETE FROM course_lesson WHERE course_id = ? AND weekday = ? AND period = ? AND NOT EXISTS (SELECT 1 FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ?)"
    ).run(courseId, weekday, period, courseId, weekday, period);
  }
  for (const { weekday, period, label = null } of lessons) {
    db.prepare("INSERT OR IGNORE INTO course_lesson (course_id, weekday, period, label) VALUES (?, ?, ?, ?)").run(courseId, weekday, period, label || null);
    if (label) db.prepare("UPDATE course_lesson SET label = ? WHERE course_id = ? AND weekday = ? AND period = ?").run(label, courseId, weekday, period);
    db.prepare("INSERT OR IGNORE INTO course_lesson_teacher (course_id, weekday, period, username) VALUES (?, ?, ?, ?)").run(courseId, weekday, period, key);
  }
}

/**
 * Runs `read` while question `n` of the attempt `attemptId` is its current one,
 * whatever is open or closed, and puts the attempt's questions back as they
 * were. An attempt is written one question at a time (`online-test`); the
 * checks that use this are about something else, such as the grade, and want
 * a given question answered.
 */
function atQuestion(db, attemptId, n, read) {
  const before = db.prepare("SELECT position, queue, closed_at FROM attempt_question WHERE attempt_id = ? AND position = ?").get(attemptId, n - 1);
  const place = db.prepare("UPDATE attempt_question SET queue = ?, closed_at = ? WHERE attempt_id = ? AND position = ?");
  if (before) place.run(-1, null, attemptId, before.position);
  try {
    return read();
  } finally {
    if (before) place.run(before.queue, before.closed_at, attemptId, before.position);
  }
}

/** `saveAnswer` for any question `n` of the attempt, not only the current one. */
export function saveAt(db, row, n, tokens, at = undefined) {
  return atQuestion(db, row.id, n, () => saveAnswer(db, row, n, tokens, at));
}

/** Every question of an open attempt, as the writing page would show each while it is the current one: `writingView` with `questions` in place of `question`. */
export function wholeView(db, row, at = undefined) {
  const { question, ...view } = writingView(db, row, at);
  const { n: count } = db.prepare("SELECT COUNT(*) AS n FROM attempt_question WHERE attempt_id = ?").get(row.id);
  return { ...view, questions: Array.from({ length: count }, (_, index) => atQuestion(db, row.id, index + 1, () => writingView(db, row, at).question)) };
}

/**
 * Runs `read` on a database at a schema before the state of an attempt's
 * questions (059-attempt-question-state.sql): the module's code starts and
 * reads an attempt with it, so it is there meanwhile and gone again after, and
 * the migration under test finds the schema it is about.
 */
export function withQuestionState(db, read) {
  if (db.prepare("SELECT 1 FROM pragma_table_info('attempt_question') WHERE name = 'queue'").get()) return read();
  db.exec(`ALTER TABLE attempt_question ADD COLUMN closed_at TEXT;
    ALTER TABLE attempt_question ADD COLUMN deferred INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE attempt_question ADD COLUMN queue INTEGER NOT NULL DEFAULT 0;
    UPDATE attempt_question SET queue = position;
    CREATE TABLE attempt_reopen (id INTEGER PRIMARY KEY, attempt_id INTEGER, test_question_id INTEGER, by TEXT, at TEXT, submitted_before TEXT, score_before INTEGER);`);
  try {
    return read();
  } finally {
    db.exec(`DROP TABLE attempt_reopen;
      ALTER TABLE attempt_question DROP COLUMN queue;
      ALTER TABLE attempt_question DROP COLUMN deferred;
      ALTER TABLE attempt_question DROP COLUMN closed_at;`);
  }
}

/**
 * A line of curriculum `curriculumId`, made its default line: the one a class
 * follows that has chosen none (`curriculum-lines`). Owned by `by.username`
 * when given, by nobody otherwise. Answers its id.
 */
export function defaultLine(db, curriculumId, { name = "Standard", by = null } = {}) {
  const id = createLine(db, curriculumId, { name }, by);
  setDefaultLine(db, curriculumId, id);
  return id;
}

/**
 * Lets every block that holds the page `path` or the online test `setupId`
 * cover `competenceId` in line `lineId`, so it can be ticked there: a tick is
 * accepted only for what one of the item's blocks covers.
 */
export function coverItem(db, lineId, competenceId, { path: corpusPath = null, setupId = null } = {}) {
  const blocks = db
    .prepare("SELECT DISTINCT block_id AS id FROM curriculum_item WHERE (?1 IS NOT NULL AND kind = 'page' AND path = ?1) OR (?2 IS NOT NULL AND setup_id = ?2)")
    .all(corpusPath, setupId);
  for (const block of blocks) setCover(db, lineId, block.id, competenceId, true);
  return blocks.map((block) => block.id);
}

/** Covers the item and ticks `competenceId` on it in line `lineId`. */
export function tickItem(db, lineId, competenceId, item) {
  coverItem(db, lineId, competenceId, item);
  return setTick(db, lineId, { ...item, competenceId, ticked: true });
}
