/**
 * Undo for the removals a teacher can take back (`exam-ui-conventions`,
 * exam-ui-foundation-and-delete-tiers design D11): a student off the roster,
 * a teacher off a class, a question out of a test nobody has begun, a bench
 * off a class's plan.
 *
 * The removal runs as always; what it took with it is read before and kept in
 * memory for a minute, under a random token only its user can use, once. The
 * token travels in the response header `Exam-Undo`, so no answer changes.
 * Nothing outlives a restart: the notice offering Undo stands for seconds.
 *
 * Each `without...` function below runs one removal and answers
 * `{ answer, restore }`. `restore()` puts everything back in one transaction,
 * or refuses with the reason and changes nothing when the data has moved on.
 */

import { randomBytes } from "node:crypto";

import { ConflictError, inTransaction, NotFoundError, publishRosterChange, removeFromRoster, removableLessons, removeTeacher, rosterOf, visibleRecord } from "./classes.js";
import { actsAsAdmin, classScope, identityOf, requireTeacher } from "./gate.js";
import { setTimeOff } from "./calendar.js";
import { refreshClassMakeups } from "./makeups.js";
import { removeBench, checkFree } from "./seating.js";
import { hasCompetences, keptLegalCompetence, pageTickRows, removeLegalCompetence } from "./competences.js";
import { deleteColumn } from "./gradebook.js";
import { followDueOfCourse } from "./plan.js";
import { refuseInUse, removeWork } from "./planned.js";
import { coursePlanned, restoreSetups, setupRows, sweepSetups, testSlideRows } from "./planned-setup.js";
import { windowOnDatesChanged } from "./submission-window.js";
import { hasVersions, isPaper, refreshCopy, refreshUsageDate, testBegun, testStarted, updateTest } from "./tests.js";

export const undoHeader = "Exam-Undo";
const keptMs = 60 * 1000;

const changed = () => new ConflictError("exam.errors.undo.changed");

/** The removals that can be taken back now, by token. `clock` is the checks' own. */
export function createUndoStore({ clock = Date.now } = {}) {
  const entries = new Map();
  const sweep = () => {
    for (const [token, entry] of entries) if (entry.expires <= clock()) entries.delete(token);
  };
  setInterval(sweep, keptMs).unref();
  return {
    /** Keeps `entry` - `{ restore, kind, id, admin }` - for `username` and answers its token. */
    offer(username, entry) {
      sweep();
      const token = randomBytes(24).toString("base64url");
      entries.set(token, { ...entry, username, expires: clock() + keptMs });
      return token;
    },
    /** The entry of `token`, which is used up by it; refused when it is gone, used or somebody else's. */
    take(token, username) {
      sweep();
      const entry = entries.get(token);
      if (!entry || entry.username !== username) throw new NotFoundError("exam.errors.undo.gone");
      entries.delete(token);
      return entry;
    },
  };
}

/**
 * Offers the removal `{ answer, restore }` to be undone by the request's user
 * and answers its `answer`. `kind` and `id` name the record whose class the
 * user has to see when undoing; `admin` asks for an admin.
 */
export function offerUndo(store, req, res, { answer, restore }, { kind, id, admin = false }) {
  if (restore) res.set(undoHeader, store.offer(identityOf(req), { restore, kind, id, admin }));
  return answer;
}

export function registerUndoRoute(router, { db, handle, undo }) {
  router.post(
    "/api/undo/:token",
    requireTeacher,
    handle(async (req, res) => {
      // Asked before the entry is taken, so nothing awaits between taking and restoring.
      const [scope, admin] = [await classScope(db, req), await actsAsAdmin(req)];
      const entry = undo.take(req.params.token, identityOf(req));
      if (entry.admin && !admin) throw new NotFoundError("exam.errors.undo.gone");
      visibleRecord(db, scope, entry.kind, entry.id);
      entry.restore();
      res.json({ undone: true });
    })
  );
}

/** Inserts `row` into `table`; with `freeId`, under its old id unless another row has taken that. Answers the id. */
function putBack(db, table, row, { freeId = false } = {}) {
  const values = { ...row };
  if (freeId && db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(row.id)) delete values.id;
  const columns = Object.keys(values);
  const { lastInsertRowid } = db
    .prepare(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
    .run(...Object.values(values));
  return Number(lastInsertRowid);
}

/** Takes a student off the roster (`removeFromRoster`); undone with the joining date and their place in the make-ups ahead. */
export function withoutStudent(db, classId, username) {
  const key = typeof username === "string" ? username.trim().toLowerCase() : "";
  const rows = () =>
    db
      .prepare(
        `SELECT p.* FROM sitting_participant p JOIN sitting s ON s.id = p.sitting_id JOIN test t ON t.id = s.test_id JOIN course c ON c.id = t.course_id
         WHERE c.class_id = ? AND p.username = ?`
      )
      .all(classId, key);
  const before = rows();
  const answer = removeFromRoster(db, classId, username);
  const entryOf = () => db.prepare("SELECT left_at FROM roster_entry WHERE class_id = ? AND username = ?").get(classId, key);
  const left = entryOf().left_at;
  const kept = new Set(rows().map((row) => row.sitting_id));
  const dropped = before.filter((row) => !kept.has(row.sitting_id));
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        if (entryOf()?.left_at !== left) throw changed();
        db.prepare("UPDATE roster_entry SET left_at = NULL WHERE class_id = ? AND username = ?").run(classId, key);
        refreshClassMakeups(db, classId);
        for (const row of dropped) {
          if (!db.prepare("SELECT 1 FROM sitting WHERE id = ?").get(row.sitting_id)) continue;
          db.prepare("DELETE FROM sitting_participant WHERE sitting_id = ? AND username = ?").run(row.sitting_id, key);
          putBack(db, "sitting_participant", row);
        }
      });
      publishRosterChange({ classId, username: key });
      return rosterOf(db, classId);
    },
  };
}

/** Takes a teacher off a class (`removeTeacher`); undone with their place in the lessons of its courses, and the lessons that went with it. */
export function withoutTeacher(db, classId, username, people) {
  const key = username.trim().toLowerCase();
  const lessons = removableLessons(db, classId, key);
  const answer = removeTeacher(db, classId, username, people);
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        db.prepare("INSERT OR IGNORE INTO class_teacher (class_id, username) VALUES (?, ?)").run(classId, key);
        // A course deleted since is left out, and a lesson entered anew since keeps its name.
        const cell = db.prepare("INSERT OR IGNORE INTO course_lesson (course_id, weekday, period, label) SELECT id, ?, ?, ? FROM course WHERE id = ?");
        const teacher = db.prepare(
          `INSERT OR IGNORE INTO course_lesson_teacher (course_id, weekday, period, username)
           SELECT course_id, weekday, period, ? FROM course_lesson WHERE course_id = ? AND weekday = ? AND period = ?`
        );
        for (const lesson of lessons) {
          cell.run(lesson.weekday, lesson.period, lesson.label, lesson.course_id);
          teacher.run(key, lesson.course_id, lesson.weekday, lesson.period);
        }
      });
    },
  };
}

/** The lesson of a course at `weekday` and `period` with its teachers, or null. */
function lessonCell(db, courseId, weekday, period) {
  const cell = db.prepare("SELECT label FROM course_lesson WHERE course_id = ? AND weekday = ? AND period = ?").get(courseId, weekday, period);
  if (!cell) return null;
  const teachers = db
    .prepare("SELECT username FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ? ORDER BY username")
    .all(courseId, weekday, period)
    .map((row) => row.username);
  return { label: cell.label, teachers };
}

/**
 * Sets or removes one lesson of a course (`change`, which runs
 * `setCourseLesson`, course-lesson-teachers design D6); undone by putting the
 * lesson back as it was, display name and teachers, or removing it when there
 * was none. Refused when the lesson is no longer what the change left behind.
 */
export function withLessonChange(db, courseId, weekday, period, change) {
  const before = lessonCell(db, courseId, weekday, period);
  const answer = change();
  const after = JSON.stringify(lessonCell(db, courseId, weekday, period));
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        if (JSON.stringify(lessonCell(db, courseId, weekday, period)) !== after) throw changed();
        db.prepare("DELETE FROM course_lesson_teacher WHERE course_id = ? AND weekday = ? AND period = ?").run(courseId, weekday, period);
        db.prepare("DELETE FROM course_lesson WHERE course_id = ? AND weekday = ? AND period = ?").run(courseId, weekday, period);
        if (!before) return;
        db.prepare("INSERT INTO course_lesson (course_id, weekday, period, label) VALUES (?, ?, ?, ?)").run(courseId, weekday, period, before.label);
        const teacher = db.prepare("INSERT INTO course_lesson_teacher (course_id, weekday, period, username) VALUES (?, ?, ?, ?)");
        for (const username of before.teachers) teacher.run(courseId, weekday, period, username);
      });
    },
  };
}

/**
 * Removes a bench (`removeBench`); undone with its students, in the class's
 * plan and in the arrangements of the sittings that had their own seats. Who
 * has been seated elsewhere meanwhile keeps the new seat.
 */
export function withoutBench(db, classId, benchId, options) {
  const planOf = () => db.prepare("SELECT created_at FROM seating_plan WHERE class_id = ?").get(classId)?.created_at;
  const plan = planOf();
  const bench = db.prepare("SELECT * FROM seating_bench WHERE id = ? AND class_id = ?").get(benchId, classId);
  const seats = db.prepare("SELECT * FROM seating_seat WHERE bench_id = ?").all(benchId);
  const sittingSeats = db
    .prepare("SELECT s.*, o.created_at AS own FROM sitting_seat s JOIN sitting_seating o ON o.sitting_id = s.sitting_id WHERE s.bench_id = ?")
    .all(benchId);
  const answer = removeBench(db, classId, benchId, options);
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        if (planOf() !== plan) throw changed();
        checkFree(db, classId, bench, null, "exam.errors.undo.placeTaken");
        const id = putBack(db, "seating_bench", bench, { freeId: true });
        for (const seat of seats) {
          const seated = db.prepare("SELECT 1 FROM seating_seat WHERE class_id = ? AND username = ?").get(classId, seat.username);
          if (!seated) putBack(db, "seating_seat", { ...seat, bench_id: id });
        }
        for (const { own, ...seat } of sittingSeats) {
          const now = db.prepare("SELECT created_at FROM sitting_seating WHERE sitting_id = ?").get(seat.sitting_id)?.created_at;
          const seated = db.prepare("SELECT 1 FROM sitting_seat WHERE sitting_id = ? AND username = ?").get(seat.sitting_id, seat.username);
          if (now === own && !seated) putBack(db, "sitting_seat", { ...seat, bench_id: id });
        }
      });
    },
  };
}

/** The rows of time off of exactly the level `resolved` names (`calendar.js`), every column, by id. */
function timeOffRows(db, resolved) {
  if (resolved.level === "course") return db.prepare("SELECT * FROM time_off WHERE course_id = ? ORDER BY id").all(resolved.courseId);
  if (resolved.level === "class") return db.prepare("SELECT * FROM time_off WHERE class_id = ? ORDER BY id").all(resolved.classId);
  return db.prepare("SELECT * FROM time_off WHERE school_year_id = ? AND class_id IS NULL AND course_id IS NULL ORDER BY id").all(resolved.year.id);
}

/**
 * Marks or clears time off on one level (`setTimeOff`, school-calendar design
 * D2); undone by putting back the level's entries as they were, names and
 * kinds included. Refused when the level's entries are no longer what the
 * change left behind.
 */
export function withTimeOff(db, resolved, input, periods) {
  const before = timeOffRows(db, resolved);
  const answer = setTimeOff(db, resolved, input, periods);
  const after = JSON.stringify(timeOffRows(db, resolved));
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        if (JSON.stringify(timeOffRows(db, resolved)) !== after) throw changed();
        for (const row of timeOffRows(db, resolved)) db.prepare("DELETE FROM time_off WHERE id = ?").run(row.id);
        for (const row of before) putBack(db, "time_off", row, { freeId: true });
      });
    },
  };
}

/** The event rows of exactly the level `resolved` names (`calendar.js`), every column, by id. */
function eventRows(db, resolved) {
  if (resolved.level === "course") return db.prepare("SELECT * FROM calendar_event WHERE course_id = ? ORDER BY id").all(resolved.courseId);
  if (resolved.level === "class") return db.prepare("SELECT * FROM calendar_event WHERE class_id = ? ORDER BY id").all(resolved.classId);
  return db.prepare("SELECT * FROM calendar_event WHERE school_year_id = ? AND class_id IS NULL AND course_id IS NULL ORDER BY id").all(resolved.year.id);
}

/**
 * Runs `change` - marking, clearing or removing events of the level
 * `resolved` (calendar-events design D3) - and answers what it answers;
 * undone by putting back the level's events as they were, kinds and names
 * included. Refused when the level's events are no longer what the change
 * left behind.
 */
export function withEventChange(db, resolved, change) {
  const before = eventRows(db, resolved);
  const answer = change();
  const after = JSON.stringify(eventRows(db, resolved));
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        if (JSON.stringify(eventRows(db, resolved)) !== after) throw changed();
        for (const row of eventRows(db, resolved)) db.prepare("DELETE FROM calendar_event WHERE id = ?").run(row.id);
        for (const row of before) putBack(db, "calendar_event", row, { freeId: true });
      });
    },
  };
}

/** A test's copy as it stands: its questions with their answers, every column. */
function copyOf(db, testId) {
  const answers = db.prepare("SELECT * FROM test_answer WHERE test_question_id = ? ORDER BY id");
  return db
    .prepare("SELECT * FROM test_question WHERE test_id = ? ORDER BY id")
    .all(testId)
    .map((row) => ({ row, answers: answers.all(row.id) }));
}

/** The one question `input` takes out of its group of the test, leaving the others in their order; null for any other change. */
function removedQuestion(db, testId, { questionIds, group = "A" }) {
  if (!Array.isArray(questionIds)) return null;
  const held = db
    .prepare("SELECT question_id FROM test_question WHERE test_id = ? AND handout_group = ? AND question_id IS NOT NULL ORDER BY position, id")
    .all(testId, group)
    .map((row) => row.question_id);
  const gone = held.filter((id) => !questionIds.includes(id));
  if (gone.length !== 1 || questionIds.length !== held.length - 1) return null;
  return held.filter((id) => id !== gone[0]).every((id, index) => id === questionIds[index]) ? gone[0] : null;
}

/**
 * Changes a test (`updateTest`). A change that only takes one question out
 * can be undone: the copy with its weights, answer lines and group, its usage
 * records, and the images that went because nothing showed them any more.
 */
export function withoutQuestion(db, testId, input) {
  const questionId = removedQuestion(db, testId, input);
  if (questionId === null) return { answer: updateTest(db, testId, input), restore: null };
  const versionOf = () => db.prepare("SELECT version FROM question WHERE id = ?").get(questionId)?.version;
  const version = versionOf();
  const before = copyOf(db, testId);
  const usage = db.prepare("SELECT * FROM question_usage WHERE test_id = ?").all(testId);
  const links = db.prepare("SELECT * FROM test_image WHERE test_id = ?").all(testId);
  const orphans = db.prepare("SELECT i.* FROM image i JOIN test_image l ON l.image_id = i.id WHERE l.test_id = ? AND i.question_id IS NULL").all(testId);
  const answer = updateTest(db, testId, input);
  const imageThere = db.prepare("SELECT 1 FROM image WHERE id = ?");
  const swept = orphans.filter((image) => !imageThere.get(image.id));
  const after = JSON.stringify(copyOf(db, testId));
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        const test = db.prepare("SELECT * FROM test WHERE id = ?").get(testId);
        if (!test) throw changed();
        if (isPaper(test) ? testBegun(db, testId) : testStarted(db, testId)) throw new ConflictError("exam.errors.undo.begun");
        if (versionOf() === undefined || JSON.stringify(copyOf(db, testId)) !== after) throw changed();
        for (const image of swept) {
          if (imageThere.get(image.id)) throw changed();
          putBack(db, "image", image);
        }
        db.prepare("DELETE FROM test_image WHERE test_id = ?").run(testId);
        db.prepare("DELETE FROM question_usage WHERE test_id = ?").run(testId);
        db.prepare("DELETE FROM test_question WHERE test_id = ?").run(testId);
        const ids = new Map();
        for (const { row, answers } of before) {
          const supersedes = hasVersions(db) && row.supersedes !== null ? { supersedes: ids.get(row.supersedes) ?? null } : {};
          const id = putBack(db, "test_question", { ...row, ...supersedes }, { freeId: true });
          ids.set(row.id, id);
          for (const entry of answers) putBack(db, "test_answer", { ...entry, test_question_id: id }, { freeId: true });
        }
        for (const row of usage) putBack(db, "question_usage", row);
        for (const row of links) putBack(db, "test_image", row);
        refreshUsageDate(db, testId);
        // Saved in the pool meanwhile: a test not yet begun follows it.
        if (versionOf() !== version && !testBegun(db, testId)) {
          refreshCopy(db, testId, db.prepare("SELECT * FROM question WHERE id = ?").get(questionId));
        }
        db.prepare("UPDATE test SET updated_at = ? WHERE id = ?").run(new Date().toISOString(), testId);
      });
    },
  };
}

/** A course's plan rows - entries with their held marks - every column, by id. */
function planRows(db, courseId) {
  return {
    entries: db.prepare("SELECT * FROM plan_entry WHERE course_id = ? ORDER BY id").all(courseId).map((row) => ({ ...row })),
  };
}

/**
 * The dates of a course's homework and projects a plan change may move or
 * create (homework-from-lesson-plan D6, brick-sets-date D5), by id: due date,
 * whether it follows and which due element (homework-due-element-and-matching
 * D5), the handout's path and visible-from day, a project's planned start,
 * and its results and notes.
 */
function taskDates(db, courseId) {
  const follows = db.prepare("SELECT 1 FROM pragma_table_info('assessment') WHERE name = 'due_follows'").get() !== undefined;
  const dueEntry = db.prepare("SELECT 1 FROM pragma_table_info('assessment') WHERE name = 'due_entry_id'").get() !== undefined;
  const notes = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'result_note'").get() !== undefined;
  const handouts = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'homework_handout'").get() !== undefined;
  if (!handouts) return [];
  return db
    .prepare(
      `SELECT a.id, a.kind, a.held_on, ${follows ? "a.due_follows" : "0 AS due_follows"}, ${dueEntry ? "a.due_entry_id" : "NULL AS due_entry_id"}, h.path, h.visible_from, r.planned_start,
         (SELECT COUNT(*) FROM manual_entry m WHERE m.assessment_id = a.id) AS results,
         ${notes ? "(SELECT COUNT(*) FROM result_note n WHERE n.assessment_id = a.id)" : "0"} AS notes
       FROM assessment a LEFT JOIN homework_handout h ON h.assessment_id = a.id
       LEFT JOIN project_run r ON r.assessment_id = a.id
       WHERE a.course_id = ? AND a.kind IN ('homework', 'project') ORDER BY a.id`
    )
    .all(courseId)
    .map((row) => ({ ...row }));
}

/**
 * Every row of the test and the gradebook column `row` (`course_planned`)
 * created, and all rows that refer to them, parents first, as `[{ table, row
 * }]`: what deleting the work takes along (assessments-from-planning D8). The
 * lesson log's rows are kept by `planRows`.
 */
function workRows(db, row) {
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'plan_entry'").all().map((table) => table.name);
  const references = tables.flatMap((table) => db.prepare(`SELECT "table" AS parent, "from" AS child, "to" AS key FROM pragma_foreign_key_list(?)`).all(table).map((reference) => ({ table, ...reference })));
  const found = [];
  const seen = new Set();
  const add = (table, rows) => {
    for (const each of rows) {
      const key = `${table}|${JSON.stringify(each)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ table, row: { ...each } });
    }
  };
  if (row.assessment_id !== null) add("assessment", db.prepare("SELECT * FROM assessment WHERE id = ?").all(row.assessment_id));
  if (row.test_id !== null) add("test", db.prepare("SELECT * FROM test WHERE id = ?").all(row.test_id));
  // `found` grows while it is walked: what refers to a row found is found next.
  for (const parent of found) {
    for (const { table, child, key } of references.filter((reference) => reference.parent === parent.table)) {
      const value = parent.row[key ?? "id"];
      if (value !== null && value !== undefined) add(table, db.prepare(`SELECT * FROM ${table} WHERE ${child} = ?`).all(value));
    }
  }
  return found;
}

/** The planned work of the course as Undo compares it: a confirmation since does not matter. */
const plannedState = (rows) => JSON.stringify(rows.map(({ confirmed_at, no_repository, ...row }) => row));

/**
 * Runs `change()`, a change of the plan of course `courseId` - a removal, a
 * drag, a push or pull, "Reached up to ...", a take-over (curriculum-and-lesson-plan
 * design D5, held-entries D4, homework-from-lesson-plan D6), planned graded
 * work created or taken out (assessments-from-planning D8); undone by putting
 * back the course's plan rows as they were, the homework and project dates it moved, by
 * deleting the graded work it created and putting back what it deleted.
 * Refused when the rows or those tasks' dates are no longer what the change left
 * behind - a created homework with a result, a note or another handout among
 * them -, and, naming it, once somebody worked on other work it created.
 */
export function withPlanChange(db, courseId, change) {
  const before = planRows(db, courseId);
  const datesBefore = taskDates(db, courseId);
  const plannedBefore = coursePlanned(db, courseId);
  const waitedFor = new Set(before.entries.filter((row) => row.awaits && row.setup_id).map((row) => row.setup_id));
  const curriculumId = waitedFor.size > 0 ? db.prepare("SELECT curriculum_id FROM planned_setup WHERE id = ?").get([...waitedFor][0])?.curriculum_id ?? null : null;
  const settings = setupRows(db, curriculumId);
  const works = new Map(plannedBefore.filter((row) => row.state === "created").map((row) => [row.id, workRows(db, row)]));
  const answer = change();
  // Due dates that follow their due lessons follow the changed plan inside the change, so Undo puts them back too (homework-due-element-and-matching D4).
  followDueOfCourse(db, courseId);
  const after = JSON.stringify(planRows(db, courseId));
  const datesAfter = JSON.stringify(taskDates(db, courseId));
  const plannedAfter = coursePlanned(db, courseId);
  if (after === JSON.stringify(before) && datesAfter === JSON.stringify(datesBefore) && plannedState(plannedAfter) === plannedState(plannedBefore)) return { answer, restore: null };
  const sameWork = (a) => (b) => a.state === "created" && b.state === "created" && a.assessment_id === b.assessment_id && a.test_id === b.test_id;
  const createdRows = plannedAfter.filter((row) => row.state === "created" && !plannedBefore.some(sameWork(row)));
  const deletedWork = plannedBefore.filter((row) => row.state === "created" && !plannedAfter.some(sameWork(row))).flatMap((row) => works.get(row.id));
  works.clear();
  const known = new Set(datesBefore.map((row) => row.id));
  // Results and notes matter only for a homework the change created, which Undo deletes.
  const watched = (rows) => JSON.stringify(rows.map(({ results, notes, ...row }) => (known.has(row.id) ? row : { ...row, results, notes })));
  const watchedAfter = watched(JSON.parse(datesAfter));
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        // Restored rows refer to each other: checked when all of them are back.
        db.exec("PRAGMA defer_foreign_keys = ON");
        if (plannedState(coursePlanned(db, courseId)) !== plannedState(plannedAfter)) throw changed();
        // Work somebody began or marked is refused by its name before anything is compared.
        for (const row of createdRows) if (row.kind !== "homework") refuseInUse(db, row);
        if (JSON.stringify(planRows(db, courseId)) !== after || watched(taskDates(db, courseId)) !== watchedAfter) throw changed();
        for (const row of createdRows) if (row.kind !== "homework") removeWork(db, row);
        for (const row of JSON.parse(datesAfter)) {
          // A created project went with `removeWork` above.
          if (!known.has(row.id) && row.kind === "homework") deleteColumn(db, row.id);
        }
        for (const row of datesBefore) {
          db.prepare("UPDATE assessment SET held_on = ? WHERE id = ? AND held_on <> ?").run(row.held_on, row.id, row.held_on);
          if (row.due_follows !== undefined && db.prepare("SELECT 1 FROM pragma_table_info('assessment') WHERE name = 'due_follows'").get()) {
            db.prepare("UPDATE assessment SET due_follows = ? WHERE id = ?").run(row.due_follows, row.id);
          }
          if (row.due_entry_id !== undefined && db.prepare("SELECT 1 FROM pragma_table_info('assessment') WHERE name = 'due_entry_id'").get()) {
            db.prepare("UPDATE assessment SET due_entry_id = ? WHERE id = ?").run(row.due_entry_id, row.id);
          }
          if (row.visible_from !== null) db.prepare("UPDATE homework_handout SET visible_from = ? WHERE assessment_id = ?").run(row.visible_from, row.id);
          if (row.kind === "project") db.prepare("UPDATE project_run SET planned_start = ? WHERE assessment_id = ?").run(row.planned_start, row.id);
          // The restored dates move the assignment's window back with them (submission-window-by-dates D3).
          windowOnDatesChanged(db, row.id);
        }
        db.prepare("DELETE FROM plan_entry WHERE course_id = ?").run(courseId);
        for (const { table, row } of deletedWork) {
          if (row.id !== undefined && db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(row.id)) throw changed();
          // A competence removed since takes its tick with it.
          if (row.competence_id !== undefined && hasCompetences(db) && !db.prepare("SELECT 1 FROM competence WHERE id = ?").get(row.competence_id)) continue;
          putBack(db, table, row);
        }
        restoreSetups(db, { setups: settings.setups.filter((row) => waitedFor.has(row.id)), units: settings.units.filter((row) => waitedFor.has(row.setup_id)), ticks: settings.ticks.filter((row) => waitedFor.has(row.setup_id)) });
        for (const row of before.entries) putBack(db, "plan_entry", row, { freeId: true });
        if (plannedState(plannedAfter) !== plannedState(plannedBefore)) {
          db.prepare("DELETE FROM course_planned WHERE course_id = ?").run(courseId);
          for (const row of plannedBefore) putBack(db, "course_planned", row, { freeId: true });
        }
      });
    },
  };
}

/** A curriculum's blocks and items, every column, by id. */
function curriculumRows(db, curriculumId) {
  const blocks = db.prepare("SELECT * FROM curriculum_block WHERE curriculum_id = ? ORDER BY id").all(curriculumId).map((row) => ({ ...row }));
  const items = db
    .prepare("SELECT i.* FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? ORDER BY i.id")
    .all(curriculumId)
    .map((row) => ({ ...row }));
  return { blocks, items };
}

/** The entries of every forecast of a curriculum that name an item, `{ id, item_id }`: a removed item takes their names with it (046, 048). */
function forecastItemNames(db, curriculumId) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'forecast'").get()) return [];
  return db
    .prepare(
      "SELECT e.id, e.item_id FROM forecast_entry e JOIN forecast_lesson l ON l.id = e.lesson_id JOIN forecast f ON f.id = l.forecast_id WHERE f.curriculum_id = ? AND e.item_id IS NOT NULL ORDER BY e.id"
    )
    .all(curriculumId)
    .map((row) => ({ ...row }));
}

/**
 * What hangs on a curriculum's blocks outside the curriculum (`class-curriculum`,
 * `curriculum-lines`, `subject-blocks`), every column: where lines place
 * them (`line_block`), which lines leave them out (`line_block_left`), what
 * they cover in the lines (`line_block_competence`), and what they need and
 * what needs them (`block_need`). A removed block takes these with it.
 */
function blockLayerRows(db, curriculumId) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'line_block'").get()) return { places: [], left: [], covers: [], needs: [] };
  const all = (sql) => db.prepare(sql).all(curriculumId).map((row) => ({ ...row }));
  const leaves = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'line_block_left'").get() !== undefined;
  return {
    left: leaves ? all("SELECT t.* FROM line_block_left t JOIN curriculum_block b ON b.id = t.block_id WHERE b.curriculum_id = ? ORDER BY t.line_id, t.block_id") : [],
    places: all("SELECT t.* FROM line_block t JOIN curriculum_block b ON b.id = t.block_id WHERE b.curriculum_id = ? ORDER BY t.line_id, t.block_id"),
    covers: all("SELECT t.* FROM line_block_competence t JOIN curriculum_block b ON b.id = t.block_id WHERE b.curriculum_id = ? ORDER BY t.line_id, t.block_id, t.competence_id"),
    needs: all("SELECT DISTINCT n.* FROM block_need n JOIN curriculum_block b ON b.id IN (n.block_id, n.needs_block_id) WHERE b.curriculum_id = ? ORDER BY n.block_id, n.needs_block_id"),
  };
}

/** What the lines take and leave out among the pages of a curriculum's blocks (`line_item_use`, `block-page-offers`), every column. */
function itemUseRows(db, curriculumId) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'line_item_use'").get()) return [];
  return db
    .prepare("SELECT t.* FROM line_item_use t JOIN curriculum_block b ON b.id = t.block_id WHERE b.curriculum_id = ? ORDER BY t.line_id, t.block_id, t.path, t.setup_id")
    .all(curriculumId)
    .map((row) => ({ ...row }));
}

/**
 * Runs `change()`, a removal in curriculum `curriculumId` (design D5); undone
 * by putting back its blocks and items as they were, under their ids, so the
 * plans' ticks by item follow again, and with a removed block where lines
 * placed it, which lines left it out, what it covered in them and what it
 * needed and was needed by. A
 * block that is still there is put right in place, so no line loses its place
 * for it. What the lines take and leave out among the pages
 * (`block-page-offers`) goes back with it: a page made an offer or part of
 * the standard, an offer added and taken at once, an item moved into another
 * block. Refused when the
 * curriculum changed since, or what a line takes and leaves there.
 */
export function withCurriculumChange(db, curriculumId, change) {
  const before = curriculumRows(db, curriculumId);
  const layer = blockLayerRows(db, curriculumId);
  const settings = setupRows(db, curriculumId);
  const names = forecastItemNames(db, curriculumId);
  const ticks = new Set(pageTickRows(db, curriculumId).map((row) => JSON.stringify(row)));
  const slides = new Set(testSlideRows(db, curriculumId));
  const use = itemUseRows(db, curriculumId);
  const answer = change();
  // Competences another page took over from the one an item named before (curriculum-competences D2).
  const copied = pageTickRows(db, curriculumId).filter((row) => !ticks.has(JSON.stringify(row)));
  // And the mark "test required" it took over with them (slide-tests D1).
  const marked = testSlideRows(db, curriculumId).filter((path) => !slides.has(path));
  const after = JSON.stringify(curriculumRows(db, curriculumId));
  const useAfter = JSON.stringify(itemUseRows(db, curriculumId));
  if (after === JSON.stringify(before) && useAfter === JSON.stringify(use)) return { answer, restore: null };
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        if (!db.prepare("SELECT 1 FROM curriculum WHERE id = ?").get(curriculumId)) throw changed();
        if (JSON.stringify(curriculumRows(db, curriculumId)) !== after) throw changed();
        if (JSON.stringify(itemUseRows(db, curriculumId)) !== useAfter) throw changed();
        // Deleting the blocks clears the forecast's names of their items: the names of now and of before go back.
        const current = forecastItemNames(db, curriculumId);
        db.prepare("DELETE FROM curriculum_item WHERE block_id IN (SELECT id FROM curriculum_block WHERE curriculum_id = ?)").run(curriculumId);
        const former = new Set(before.blocks.map((row) => row.id));
        const there = new Set();
        for (const { id } of db.prepare("SELECT id FROM curriculum_block WHERE curriculum_id = ?").all(curriculumId)) {
          if (former.has(id)) there.add(id);
          else db.prepare("DELETE FROM curriculum_block WHERE id = ?").run(id);
        }
        for (const row of before.blocks) {
          if (!there.has(row.id)) {
            putBack(db, "curriculum_block", row);
            continue;
          }
          const columns = Object.keys(row).filter((column) => column !== "id");
          db.prepare(`UPDATE curriculum_block SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE id = ?`).run(...columns.map((column) => row[column]), row.id);
        }
        // Where lines placed a block the removal took away, what it covered there, and what it needed and was needed by, as far as both ends are there again.
        const place = db.prepare("INSERT OR IGNORE INTO line_block (line_id, block_id, grade, semester, by, at) SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM line WHERE id = ?)");
        for (const row of layer.places) if (!there.has(row.block_id)) place.run(row.line_id, row.block_id, row.grade, row.semester, row.by, row.at, row.line_id);
        const leave = layer.left.length > 0 ? db.prepare("INSERT OR IGNORE INTO line_block_left (line_id, block_id, by, at) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM line WHERE id = ?)") : null;
        for (const row of layer.left) if (!there.has(row.block_id)) leave.run(row.line_id, row.block_id, row.by, row.at, row.line_id);
        const cover = db.prepare("INSERT OR IGNORE INTO line_block_competence (line_id, block_id, competence_id) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM line_competence WHERE line_id = ? AND competence_id = ?)");
        for (const row of layer.covers) if (!there.has(row.block_id)) cover.run(row.line_id, row.block_id, row.competence_id, row.line_id, row.competence_id);
        const need = db.prepare("INSERT OR IGNORE INTO block_need (block_id, needs_block_id, by, at) SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM curriculum_block WHERE id = ?) AND EXISTS (SELECT 1 FROM curriculum_block WHERE id = ?)");
        for (const row of layer.needs) need.run(row.block_id, row.needs_block_id, row.by, row.at, row.block_id, row.needs_block_id);
        // The settings of planned graded work the removal took with it (assessments-from-planning D2).
        restoreSetups(db, settings);
        for (const row of before.items) putBack(db, "curriculum_item", row);
        // What the lines took and left out among the pages, as it stood: the rows of now go, those of before come back for the lines that are still there.
        if (use.length > 0 || useAfter !== "[]") {
          db.prepare("DELETE FROM line_item_use WHERE block_id IN (SELECT id FROM curriculum_block WHERE curriculum_id = ?)").run(curriculumId);
          const lineThere = db.prepare("SELECT 1 FROM line WHERE id = ?");
          for (const row of use) if (lineThere.get(row.line_id)) putBack(db, "line_item_use", row);
        }
        const name = db.prepare("UPDATE forecast_entry SET item_id = ? WHERE id = ? AND item_id IS NULL");
        for (const row of [...current, ...names]) name.run(row.item_id, row.id);
        for (const row of copied) db.prepare("DELETE FROM competence_page WHERE line_id = ? AND competence_id = ? AND path = ?").run(row.line_id, row.competence_id, row.path);
        for (const path of marked) db.prepare("DELETE FROM curriculum_test_slide WHERE curriculum_id = ? AND path = ?").run(curriculumId, path);
        // Settings the change gave a page no item names any more, such as another page's copy (planning-page-insights D10).
        sweepSetups(db, curriculumId);
      });
    },
  };
}

/**
 * Removes a legal competence (`removeLegalCompetence`), which leaves its
 * competences without one; undone at its place, with each of them that still
 * exists and has no legal competence linked again (legal-competences L4).
 * Refused when its name is taken since or the list is full.
 */
export function withoutLegalCompetence(db, legalId) {
  const kept = keptLegalCompetence(db, legalId);
  const answer = removeLegalCompetence(db, legalId);
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        if (!kept()) throw changed();
      });
    },
  };
}

/** A forecast - its lessons a week, lessons and entries - every column, by id. */
function forecastRows(db, forecastId) {
  return {
    perWeek: db.prepare("SELECT per_week FROM forecast WHERE id = ?").get(forecastId)?.per_week ?? null,
    lessons: db.prepare("SELECT * FROM forecast_lesson WHERE forecast_id = ? ORDER BY id").all(forecastId).map((row) => ({ ...row })),
    entries: db
      .prepare("SELECT e.* FROM forecast_entry e JOIN forecast_lesson l ON l.id = e.lesson_id WHERE l.forecast_id = ? ORDER BY e.id")
      .all(forecastId)
      .map((row) => ({ ...row })),
  };
}

/**
 * Runs `change()`, a change of forecast `forecastId` - a removal, a drag, a
 * push or pull (lesson-forecast design D5); undone by putting back its
 * lessons and entries as they were, under their ids, so the plans' entries
 * taken over from them name them again. Only this forecast is restored
 * (several-lesson-plans D2). Refused when the forecast changed since.
 */
export function withForecastChange(db, forecastId, change) {
  const before = forecastRows(db, forecastId);
  const settings = setupRows(db, db.prepare("SELECT curriculum_id FROM forecast WHERE id = ?").get(forecastId)?.curriculum_id ?? null);
  const answer = change();
  const after = JSON.stringify(forecastRows(db, forecastId));
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      inTransaction(db, () => {
        if (!db.prepare("SELECT 1 FROM forecast WHERE id = ?").get(forecastId)) throw changed();
        if (JSON.stringify(forecastRows(db, forecastId)) !== after) throw changed();
        db.prepare("DELETE FROM forecast_lesson WHERE forecast_id = ?").run(forecastId);
        db.prepare("UPDATE forecast SET per_week = ? WHERE id = ?").run(before.perWeek, forecastId);
        // The settings of planned graded work the removal took with it (assessments-from-planning D2).
        restoreSetups(db, settings);
        for (const row of before.lessons) putBack(db, "forecast_lesson", row);
        // An item removed since is no longer named.
        const itemThere = db.prepare("SELECT 1 FROM curriculum_item WHERE id = ?");
        for (const row of before.entries) putBack(db, "forecast_entry", { ...row, item_id: row.item_id !== null && itemThere.get(row.item_id) ? row.item_id : null });
      });
    },
  };
}
