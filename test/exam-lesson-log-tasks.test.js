/**
 * The hand-out and due bricks of homework and projects in a course's lesson
 * log (`lesson-log-tasks`), unit by unit: where they are placed, how they
 * follow their dates and stay when moved by hand, what they are not (material,
 * removable), how a test's sitting is moved by its brick, how a school year's
 * dates are corrected, and how MCP reads and writes the bricks.
 *
 * No browser, no login, no server: the database and the corpus are fixtures
 * in temporary directories.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

import { closeYear, createClass, createCourse, createYear, getCourse, getYear, setCurrentYear, updateYearDates } from "../exam/classes.js";
import { enterLessons } from "./exam-fixtures.js";
import { resolveTarget, setEvent, setTimeOff } from "../exam/calendar.js";
import { openDatabase } from "../exam/db.js";
import { createColumn, deleteColumn, getColumn, updateColumn } from "../exam/gradebook.js";
import { setHomeworkHandout, setHomeworkVisibleFrom } from "../exam/homework.js";
import { setProjectPlannedStart } from "../exam/projects.js";
import { createOfflineTest, createSitting, updateSitting } from "../exam/tests.js";
import { parsePeriods, viennaInstant } from "../exam/client/periods.js";
import {
  addEntry,
  continueEntry,
  handoutTasksOfPlan,
  lessonDatesOf,
  movePlan,
  nextLessonOf,
  planOf,
  reconcileTasks,
  removeEntry,
  markLessonHeld,
  setEntryHeld,
  setLessonPlan,
  shiftPlan,
  sittingMoveTimes,
  studentPlan,
  unprepared,
  updateEntry,
  usePlanPeriods,
} from "../exam/plan.js";
import { scanFiles } from "../obsidian.js";
import { withPlanChange } from "../exam/undo.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30,8=14:35-15:25");
const year2026 = { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" };
const handoutPage = "WMC 4/CDI/(01) CDI 1 (EXE).md";
const at = (date, time = "12:00") => new Date(viennaInstant(date, time)).toISOString();

let corpus;
let dir;
let db;

beforeEach(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-tasks-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-tasks-"));
  fs.mkdirSync(path.dirname(path.join(corpus, handoutPage)), { recursive: true });
  fs.writeFileSync(path.join(corpus, handoutPage), "# CDI 1\n");
  await scanFiles("md/", corpus);
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
  // The writers of task dates reconcile with the module's periods.
  usePlanPeriods(periods);
});

afterEach(() => {
  usePlanPeriods([]);
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(corpus, { recursive: true, force: true });
});

const keyOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};

/** 2026/27 with 4BHIF and WMC: Monday periods 1 and 5 (`amaier`), 4 (`mhuber`); a roster of two. */
function school() {
  const year = createYear(db, year2026);
  const klass = createClass(db, year.id, { name: "4BHIF", students: [{ username: "anna" }, { username: "ben" }] });
  const created = createCourse(db, klass.id, { subject: "WMC", weights: { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 } });
  enterLessons(db, created.id, "amaier", [{ weekday: 1, period: 1 }, { weekday: 1, period: 5 }], periods);
  enterLessons(db, created.id, "mhuber", [{ weekday: 1, period: 4 }], periods);
  const course = () => getCourse(db, created.id);
  return { year, klass, course };
}

/** The homework `CDI 1` due on `due`, with its handout visible from `from` (none without). */
function homework(course, { due = "2026-11-09", from = "2026-10-05", name = "CDI 1" } = {}) {
  const column = createColumn(db, course().id, { kind: "homework", name, date: due });
  if (from) {
    setHomeworkHandout(db, column.id, handoutPage, at(from));
    setHomeworkVisibleFrom(db, column.id, from);
  }
  return column;
}

/** Where the bricks of task `id` stand: `{ handout: "date|period", due: ... }`, from the stored rows. */
function bricks(id) {
  const rows = db.prepare("SELECT date, period, task_role FROM plan_entry WHERE task_id = ?").all(id);
  return Object.fromEntries(rows.map((row) => [row.task_role, `${row.date}|${row.period}`]));
}

/** The entries of a lesson as the plan reads them, `kind:role name` or the text. */
function shown(course, date, period) {
  const plan = planOf(db, course(), periods, { at: at("2026-09-20") });
  const lesson = plan.weeks.flatMap((week) => week.lessons).find((each) => each && each.date === date && each.period === period);
  return lesson.entries.map((entry) => (entry.kind === "task" ? `${entry.role} ${entry.name}` : entry.text ?? entry.name));
}

const taskRow = (id, role) => db.prepare("SELECT * FROM plan_entry WHERE task_id = ? AND task_role = ?").get(id, role);

describe("a homework places a hand-out and a due brick", () => {
  test("handed out on Monday, due on Monday: the first and the last lesson of those days, as last entries", () => {
    const { course } = school();
    setLessonPlan(db, course(), periods, { lessons: [{ date: "2026-10-05", period: 1, entries: [{ text: "Intro" }] }] });
    const column = homework(course);
    assert.deepEqual(bricks(column.id), { handout: "2026-10-05|1", due: "2026-11-09|5" });
    assert.deepEqual(shown(course, "2026-10-05", 1), ["Intro", "handout CDI 1"]);
    assert.deepEqual(shown(course, "2026-11-09", 5), ["due CDI 1"]);
  });

  test("days without a lesson: the next lesson for the hand-out, the one before for the due date", () => {
    const { course } = school();
    const column = homework(course, { from: "2026-10-07", due: "2026-11-13" });
    assert.deepEqual(bricks(column.id), { handout: "2026-10-12|1", due: "2026-11-09|5" });
  });

  test("a cancelled lesson is passed over, a lesson with held entries takes the brick after them", () => {
    const { year, course } = school();
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2026-10-05", fromPeriod: 1, toPeriod: 1, off: true, label: "Conference" }, periods);
    const column = homework(course);
    assert.equal(bricks(column.id).handout, "2026-10-05|4");
    const entry = addEntry(db, course(), periods, { date: "2026-10-12", period: 1, text: "Held" });
    markLessonHeld(db, course(), periods, { date: "2026-10-12", period: 1 }, { username: "amaier", at: at("2026-10-12") });
    setHomeworkVisibleFrom(db, column.id, "2026-10-12");
    assert.equal(bricks(column.id).handout, "2026-10-12|1", "a lesson with held entries takes a brick");
    const rows = db.prepare("SELECT id, held_by FROM plan_entry WHERE date = '2026-10-12' AND period = 1 ORDER BY position").all();
    assert.deepEqual(rows.map((row) => [row.id === entry.id, row.held_by]), [[true, "amaier"], [false, null]], "after the held entry, not held itself");
  });

  test("a held page stays when its lesson is pushed from, the brick moves on with what is not held", () => {
    const { course } = school();
    const column = homework(course, { from: "2026-10-05", due: "2026-11-09" });
    const entry = addEntry(db, course(), periods, { date: "2026-10-05", period: 1, text: "Page" });
    setEntryHeld(db, course(), periods, entry.id, { held: true }, { username: "amaier", at: at("2026-10-05") });
    assert.equal(keyOf(() => setEntryHeld(db, course(), periods, db.prepare("SELECT id FROM plan_entry WHERE task_id = ? AND task_role = 'handout'").get(column.id).id, { held: true }, { username: "amaier", at: at("2026-10-05") })), "exam.errors.plan.heldTask");
    shiftPlan(db, course(), periods, { from: { date: "2026-10-05", period: 1 }, direction: "push" });
    assert.equal(db.prepare("SELECT date || '|' || period AS at FROM plan_entry WHERE id = ?").get(entry.id).at, "2026-10-05|1");
    assert.equal(bricks(column.id).handout, "2026-10-12|1");
  });

  test("no lesson left in the year: named in the week's Info instead", () => {
    const { course } = school();
    const column = homework(course, { from: "2027-07-06", due: "2027-07-09" });
    const plan = planOf(db, course(), periods);
    assert.equal(bricks(column.id).handout, undefined);
    const week = plan.weeks.find((each) => each.monday === "2027-07-05");
    assert.deepEqual(week.tasks.map((item) => [item.role, item.name, item.date, item.dueDate]), [["handout", "CDI 1", "2027-07-06", "2027-07-09"]]);
    assert.equal(bricks(column.id).due, "2027-07-05|5", "the due brick still finds the Monday before");
  });

  test("without a handout: a due brick only; the handout removed takes the hand-out brick, the due brick stays where it was moved", () => {
    const { course } = school();
    const bare = homework(course, { from: null, name: "HÜ 3", due: "2026-12-07" });
    assert.deepEqual(bricks(bare.id), { due: "2026-12-07|5" });
    const column = homework(course);
    movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(column.id, "due").id }, to: { date: "2026-11-16", period: 4 } });
    setHomeworkHandout(db, column.id, null);
    assert.deepEqual(bricks(column.id), { due: "2026-11-16|4" });
  });

  test("a lesson entered later places a brick that had none", () => {
    const { course } = school();
    enterLessons(db, course().id, "amaier", [], periods);
    enterLessons(db, course().id, "mhuber", [], periods);
    const column = homework(course);
    assert.deepEqual(bricks(column.id), {});
    enterLessons(db, course().id, "amaier", [{ weekday: 1, period: 2 }], periods);
    planOf(db, course(), periods);
    assert.deepEqual(bricks(column.id), { handout: "2026-10-05|2", due: "2026-11-09|2" });
  });

  test("a project: its planned start, then its first start; its gradebook date", () => {
    const { course } = school();
    const project = createColumn(db, course().id, { kind: "project", name: "Web Shop", date: "2027-01-20" });
    assert.deepEqual(bricks(project.id), { due: "2027-01-18|5" });
    setProjectPlannedStart(db, project.id, "2026-12-14");
    assert.equal(bricks(project.id).handout, "2026-12-14|1");
    db.prepare("UPDATE project_run SET started_at = ?, first_started_at = ? WHERE assessment_id = ?").run(at("2026-12-15", "09:00"), at("2026-12-15", "09:00"), project.id);
    const plan = planOf(db, course(), periods);
    assert.equal(bricks(project.id).handout, "2026-12-21|1", "the first lesson on or after the start");
    const brick = plan.weeks.find((week) => week.monday === "2026-12-21").lessons[0].entries[0];
    assert.deepEqual([brick.taskKind, brick.role, brick.name, brick.dueDate, brick.href], ["project", "handout", "Web Shop", "2027-01-20", `/exam/projects/${project.id}`]);
  });
});

describe("a brick follows its dates and keeps a hand move otherwise", () => {
  test("moved onto a past lesson it stays and shows the real due date; a new due date puts it back, the other brick untouched", () => {
    const { course } = school();
    const column = homework(course);
    movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(column.id, "due").id }, to: { date: "2026-11-16", period: 4 } });
    assert.deepEqual(shown(course, "2026-11-16", 4), ["due CDI 1"]);
    assert.equal(getColumn(db, column.id).date ?? getColumn(db, column.id).heldOn ?? db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(column.id).held_on, "2026-11-09");
    planOf(db, course(), periods);
    assert.equal(bricks(column.id).due, "2026-11-16|4", "a read does not undo the hand move");
    updateColumn(db, column.id, { date: "2026-11-23" });
    assert.deepEqual(bricks(column.id), { handout: "2026-10-05|1", due: "2026-11-23|5" });
    const due = planOf(db, course(), periods).weeks.find((week) => week.monday === "2026-11-23").lessons[2].entries[0];
    assert.equal(due.dueDate, "2026-11-23");
  });

  test("a push carries a brick along with its lesson's entries; time off added later does not move it", () => {
    const { year, course } = school();
    const column = homework(course);
    shiftPlan(db, course(), periods, { from: { date: "2026-10-05", period: 1 }, direction: "push", scope: "column" });
    assert.equal(bricks(column.id).handout, "2026-10-12|1");
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2026-10-12", off: true, label: "Sports day" }, periods);
    planOf(db, course(), periods);
    assert.equal(bricks(column.id).handout, "2026-10-12|1");
  });

  test("deleting the column takes both bricks", () => {
    const { course } = school();
    const column = homework(course);
    deleteColumn(db, column.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM plan_entry WHERE task_id IS NOT NULL").get().n, 0);
  });

  test("nothing is written when nothing differs", () => {
    const { course } = school();
    homework(course);
    assert.equal(reconcileTasks(db, course(), periods), false);
  });

  test("a closed year keeps its bricks as they stand", () => {
    const { year, course } = school();
    const column = homework(course);
    db.prepare("UPDATE plan_entry SET task_anchor = '2026-10-06' WHERE task_id = ? AND task_role = 'handout'").run(column.id);
    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" }).id);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(reconcileTasks(db, course(), periods), false);
    planOf(db, course(), periods);
    assert.equal(taskRow(column.id, "handout").task_anchor, "2026-10-06");
  });
});

describe("moving a hand-out brick moves its hand-out day, and a following due date (homework-from-lesson-plan D6)", () => {
  const friday = at("2026-12-18");
  /** First Backend 3: its handout visible from Monday 2027-01-11, due 2027-01-18 and following. */
  function following(course) {
    const column = homework(course, { due: "2027-01-18", from: "2027-01-11", name: "First Backend 3" });
    updateColumn(db, column.id, { date: "" });
    return column.id;
  }
  const dates = (id) => db.prepare("SELECT a.held_on, a.due_follows, h.visible_from FROM assessment a JOIN homework_handout h ON h.assessment_id = a.id WHERE a.id = ?").get(id);

  test("handing out a week later: hand-out day, due date and due brick follow; Undo puts both dates and bricks back", () => {
    const { course } = school();
    const id = following(course);
    assert.deepEqual(bricks(id), { handout: "2027-01-11|1", due: "2027-01-18|5" });
    const moved = [];
    const { restore } = withPlanChange(db, course().id, () => movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(id, "handout").id }, to: { date: "2027-01-18", period: 1 } }, { at: friday, moved }));
    assert.deepEqual({ ...dates(id) }, { held_on: "2027-01-25", due_follows: 1, visible_from: "2027-01-18" });
    assert.deepEqual(bricks(id), { handout: "2027-01-18|1", due: "2027-01-25|5" });
    assert.deepEqual(moved, [{ id, kind: "homework", name: "First Backend 3", visibleFrom: "2027-01-18", dueDate: "2027-01-25" }]);
    restore();
    assert.deepEqual({ ...dates(id) }, { held_on: "2027-01-18", due_follows: 1, visible_from: "2027-01-11" });
    assert.deepEqual(bricks(id), { handout: "2027-01-11|1", due: "2027-01-18|5" });
  });

  test("a due date set by hand stays; dragging the due brick within its day pins it", () => {
    const { course } = school();
    const id = following(course);
    movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(id, "due").id }, to: { date: "2027-01-18", period: 4 } }, { at: friday });
    assert.deepEqual({ ...dates(id) }, { held_on: "2027-01-18", due_follows: 0, visible_from: "2027-01-11" });
    updateColumn(db, id, { date: "2027-02-01" });
    movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(id, "handout").id }, to: { date: "2027-01-18", period: 1 } }, { at: friday });
    assert.deepEqual({ ...dates(id) }, { held_on: "2027-02-01", due_follows: 0, visible_from: "2027-01-18" });
  });

  test("a handout the students already have, and a lesson in the past: the brick moves, the day stays", () => {
    const { course } = school();
    const column = homework(course);
    movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(column.id, "handout").id }, to: { date: "2026-10-12", period: 1 } }, { at: at("2026-10-08") });
    assert.equal(bricks(column.id).handout, "2026-10-12|1");
    assert.equal(dates(column.id).visible_from, "2026-10-05");
    const id = following(course);
    movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(id, "handout").id }, to: { date: "2026-12-14", period: 1 } }, { at: friday });
    assert.deepEqual([bricks(id).handout, dates(id).visible_from], ["2026-12-14|1", "2027-01-11"]);
  });

  test("a push carries the hand-out day along, the due date 7 days later; over MCP a due brick named elsewhere pins", () => {
    const { course } = school();
    const id = following(course);
    const moved = [];
    shiftPlan(db, course(), periods, { from: { date: "2027-01-11", period: 1 }, direction: "push", scope: "column" }, { at: friday, moved });
    assert.deepEqual([bricks(id).handout, dates(id).visible_from, dates(id).held_on], ["2027-01-18|1", "2027-01-18", "2027-01-25"]);
    assert.equal(moved.length, 1);
    const answer = setLessonPlan(db, course(), periods, {
      lessons: [
        { date: "2027-01-25", period: 5, entries: [] },
        { date: "2027-01-25", period: 4, entries: [{ task: id, role: "due" }] },
      ],
    }, { username: "amaier", at: friday });
    assert.deepEqual([answer.moved, dates(id).due_follows, dates(id).held_on], [[], 0, "2027-01-25"]);
  });

});

describe("a moved brick sets its task's date (brick-sets-date)", () => {
  const today = at("2026-12-22");
  const datesOf = (id) => {
    const row = db
      .prepare("SELECT a.held_on, a.due_follows, h.visible_from, r.planned_start FROM assessment a LEFT JOIN homework_handout h ON h.assessment_id = a.id LEFT JOIN project_run r ON r.assessment_id = a.id WHERE a.id = ?")
      .get(id);
    return [row.visible_from ?? row.planned_start, row.held_on, row.due_follows];
  };
  const drag = (course, id, role, date, period = 1, options = {}) => movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(id, role).id }, to: { date, period } }, { at: today, ...options });
  const push = (course, date, period, options = {}) => shiftPlan(db, course(), periods, { from: { date, period }, direction: "push", ...options }, { at: today });
  /** A read of the lesson log changes neither a date nor a brick. */
  const settled = (course, id) => {
    const before = [datesOf(id), bricks(id)];
    planOf(db, course(), periods, { at: today });
    planOf(db, course(), periods, { at: today });
    assert.deepEqual([datesOf(id), bricks(id)], before, "a second read changes nothing");
  };
  const refused = (course, id, fn, key = "exam.errors.plan.datesCross") => {
    const before = [datesOf(id), bricks(id)];
    assert.equal(keyOf(fn), key);
    assert.deepEqual([datesOf(id), bricks(id)], before, "nothing stored");
  };
  const noLesson = "exam.errors.plan.noHandoutLesson";
  const off = (year, from, to = from) => setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from, to, off: true, label: "Off" }, periods);

  test("a due brick of a homework handed out sets the due date; Undo puts it back, and is refused after a later change", () => {
    const { course } = school();
    const { id } = homework(course, { from: "2026-12-14", due: "2027-01-11" });
    const moved = [];
    const change = () => withPlanChange(db, course().id, () => drag(course, id, "due", "2027-01-18", 4, { moved }));
    const { restore } = change();
    assert.deepEqual([datesOf(id), bricks(id).due], [["2026-12-14", "2027-01-18", 0], "2027-01-18|4"]);
    assert.deepEqual(moved, [{ id, kind: "homework", name: "CDI 1", visibleFrom: "2026-12-14", dueDate: "2027-01-18" }]);
    settled(course, id);
    restore();
    assert.deepEqual([datesOf(id), bricks(id).due], [["2026-12-14", "2027-01-11", 0], "2027-01-11|5"]);
    const again = change();
    updateColumn(db, id, { date: "2027-01-25" });
    assert.throws(() => again.restore());
    assert.equal(datesOf(id)[1], "2027-01-25");
  });

  test("a homework without a handout: its due date, and no hand-out day named", () => {
    const { course } = school();
    const { id } = homework(course, { from: null, due: "2027-01-11" });
    const moved = [];
    drag(course, id, "due", "2027-01-25", 1, { moved });
    assert.deepEqual(moved, [{ id, kind: "homework", name: "CDI 1", visibleFrom: null, dueDate: "2027-01-25" }]);
  });

  test("a hand-out brick behind a due date set by hand takes it along by 7 days, still set by hand; Undo", () => {
    const { course } = school();
    const { id } = homework(course, { from: "2027-01-11", due: "2027-01-18" });
    const { restore } = withPlanChange(db, course().id, () => drag(course, id, "handout", "2027-01-25"));
    assert.deepEqual([datesOf(id), bricks(id)], [["2027-01-25", "2027-02-01", 0], { handout: "2027-01-25|1", due: "2027-02-01|5" }]);
    settled(course, id);
    restore();
    assert.deepEqual([datesOf(id), bricks(id)], [["2027-01-11", "2027-01-18", 0], { handout: "2027-01-11|1", due: "2027-01-18|5" }]);
    drag(course, id, "handout", "2027-01-18");
    assert.deepEqual(datesOf(id), ["2027-01-18", "2027-01-25", 0], "onto the due date itself too");
  });

  test("a due brick before the hand-out day takes the hand-out to the lesson a week before, not before today", () => {
    const { course } = school();
    const { id } = homework(course, { from: "2027-01-18", due: "2027-01-25" });
    drag(course, id, "due", "2027-01-18", 4);
    assert.deepEqual([datesOf(id), bricks(id)], [["2027-01-11", "2027-01-18", 0], { handout: "2027-01-11|1", due: "2027-01-18|4" }]);
    settled(course, id);
    refused(course, id, () => drag(course, id, "due", "2027-01-11", 5, { at: at("2027-01-08") }), noLesson);
    enterLessons(db, course().id, "mhuber", [{ weekday: 1, period: 4 }, { weekday: 5, period: 2 }], periods);
    drag(course, id, "due", "2027-01-11", 5, { at: at("2027-01-08", "07:00") });
    assert.deepEqual([datesOf(id), bricks(id).handout], [["2027-01-08", "2027-01-11", 0], "2027-01-08|2"], "a lesson of today counts, the first after 2027-01-04");
    setHomeworkVisibleFrom(db, id, "2027-01-18");
    updateColumn(db, id, { date: "2027-01-25" });
    refused(course, id, () => drag(course, id, "due", "2027-01-11", 1, { at: at("2027-01-11", "07:00") }), noLesson);
  });

  for (const kind of ["homework", "project"]) {
    /** A task of `kind` not handed out yet. */
    const planned = (course, from, due) => (kind === "homework" ? homework(course, { from, due }) : webShop(course, { start: from, due, started: false }));
    /** Its hand-out day set off its brick, as before planning-anchors-checked: the brick stays where it stands. */
    const drift = (id, day) => {
      if (kind === "homework") db.prepare("UPDATE homework_handout SET visible_from = ? WHERE assessment_id = ?").run(day, id);
      else db.prepare("UPDATE project_run SET planned_start = ? WHERE assessment_id = ?").run(day, id);
      db.prepare("UPDATE plan_entry SET task_anchor = ? WHERE task_id = ? AND task_role = 'handout'").run(day, id);
    };

    test(`${kind}: no lesson left before the due date refuses a drag, a push and a written lesson, storing nothing`, () => {
      const { year, course } = school();
      off(year, "2026-12-22", "2027-01-10");
      const { id } = planned(course, "2027-01-11", "2027-01-18");
      if (kind === "homework") updateColumn(db, id, { date: "" });
      const row = JSON.stringify(taskRow(id, "due"));
      refused(course, id, () => drag(course, id, "due", "2027-01-11", 4), noLesson);
      refused(course, id, () => setLessonPlan(db, course(), periods, { lessons: [{ date: "2027-01-18", period: 5, entries: [] }, { date: "2027-01-11", period: 5, entries: [{ task: id, role: "due" }] }] }, { username: "amaier", at: today }), noLesson);
      assert.equal(JSON.stringify(taskRow(id, "due")), row, "anchor and place as before");
      try {
        drag(course, id, "due", "2027-01-11", 4);
      } catch (error) {
        assert.deepEqual(error.params, { name: kind === "homework" ? "CDI 1" : "Web Shop", date: "2027-01-11" });
      }
      // Pulled along column 5 onto 2027-01-11, the same.
      refused(course, id, () => shiftPlan(db, course(), periods, { from: { date: "2027-01-11", period: 5 }, direction: "pull" }, { at: today }), noLesson);
    });

    test(`${kind}: a cancelled lesson a week before is passed over; Undo puts day, date and bricks back`, () => {
      const { year, course } = school();
      off(year, "2027-01-25");
      const { id } = planned(course, "2027-02-01", "2027-02-08");
      const before = [datesOf(id), bricks(id)];
      const { restore } = withPlanChange(db, course().id, () => drag(course, id, "due", "2027-02-01", 4));
      assert.deepEqual([datesOf(id).slice(0, 2), bricks(id)], [["2027-01-18", "2027-02-01"], { handout: "2027-01-18|1", due: "2027-02-01|4" }]);
      settled(course, id);
      restore();
      assert.deepEqual([datesOf(id), bricks(id)], before);
    });

    test(`${kind}: a hand-out day off its brick is repaired by a move of either brick, the due date set by hand stays; Undo`, () => {
      const { course } = school();
      const { id } = planned(course, "2027-01-11", "2027-01-18");
      drift(id, "2027-01-04");
      const moved = [];
      const { restore } = withPlanChange(db, course().id, () => drag(course, id, "due", "2027-01-25", 1, { moved }));
      assert.deepEqual([datesOf(id).slice(0, 2), bricks(id)], [["2027-01-11", "2027-01-25"], { handout: "2027-01-11|1", due: "2027-01-25|1" }]);
      assert.deepEqual(moved.map((item) => [item.visibleFrom, item.dueDate]), [["2027-01-11", "2027-01-25"]]);
      settled(course, id);
      restore();
      assert.deepEqual([datesOf(id).slice(0, 2), bricks(id)], [["2027-01-04", "2027-01-18"], { handout: "2027-01-11|1", due: "2027-01-18|5" }]);
      drag(course, id, "handout", "2027-01-11", 4);
      assert.deepEqual([datesOf(id).slice(0, 2), bricks(id).handout], [["2027-01-11", "2027-01-18"], "2027-01-11|4"], "the hand-out brick within its date");
      drift(id, "2027-01-04");
      drag(course, id, "due", "2027-01-18", 4);
      assert.deepEqual([datesOf(id).slice(0, 2), bricks(id).due], [["2027-01-11", "2027-01-18"], "2027-01-18|4"], "the due brick within its date");
      drift(id, "2027-01-04");
      push(course, "2027-01-18", 4);
      assert.deepEqual(datesOf(id).slice(0, 2), ["2027-01-11", "2027-01-25"], "a push of the due brick");
    });
  }

  test("a hand-out brick on a past lesson repairs nothing; the crossing hand-out leaves it for a lesson to come", () => {
    const { course } = school();
    const { id } = homework(course, { from: "2027-01-18", due: "2027-01-25" });
    drag(course, id, "handout", "2026-12-14");
    drag(course, id, "due", "2027-02-01");
    assert.deepEqual([datesOf(id), bricks(id).handout], [["2027-01-18", "2027-02-01", 0], "2026-12-14|1"]);
    drag(course, id, "due", "2027-01-18", 5);
    assert.deepEqual([datesOf(id), bricks(id).handout], [["2027-01-11", "2027-01-18", 0], "2027-01-11|1"]);
  });

  test("a push that nudges both bricks: a repaired day does not outweigh the moved due brick, a following date follows a repaired day", () => {
    const { course } = school();
    const { id } = homework(course, { from: "2027-01-11", due: "2027-01-18" });
    updateColumn(db, id, { date: "" });
    const drift = () => {
      db.prepare("UPDATE homework_handout SET visible_from = '2027-01-10' WHERE assessment_id = ?").run(id);
      db.prepare("UPDATE plan_entry SET task_anchor = '2027-01-10' WHERE task_id = ? AND task_role = 'handout'").run(id);
    };
    drift();
    push(course, "2027-01-11", 1, { scope: "all" });
    assert.deepEqual(datesOf(id), ["2027-01-11", "2027-01-25", 0], "the due brick's lesson, pinned");
    settled(course, id);
    updateColumn(db, id, { date: "" });
    drift();
    db.prepare("UPDATE assessment SET held_on = '2027-01-17' WHERE id = ?").run(id);
    drag(course, id, "handout", "2027-01-11", 5);
    assert.deepEqual(datesOf(id), ["2027-01-11", "2027-01-18", 1]);
  });

  test("moved alone: onto a past lesson, onto the day it was handed out, an ended project's bricks", () => {
    const { course } = school();
    const { id } = homework(course, { from: "2026-12-07", due: "2027-01-11" });
    drag(course, id, "due", "2026-12-14");
    assert.deepEqual([datesOf(id)[1], bricks(id).due], ["2027-01-11", "2026-12-14|1"]);
    drag(course, id, "due", "2026-12-21", 5, { at: at("2026-12-21", "07:00") });
    setHomeworkVisibleFrom(db, id, "2026-12-21");
    updateColumn(db, id, { date: "2027-01-18" });
    drag(course, id, "due", "2026-12-21", 5, { at: at("2026-12-21", "07:00") });
    assert.deepEqual([datesOf(id).slice(0, 2), bricks(id).due], [["2026-12-21", "2027-01-18"], "2026-12-21|5"]);
    const project = webShop(course);
    db.prepare("UPDATE project_run SET ended_at = ? WHERE assessment_id = ?").run(at("2026-12-21"), project.id);
    drag(course, project.id, "due", "2027-01-25");
    drag(course, project.id, "handout", "2027-01-11");
    assert.deepEqual([datesOf(project.id).slice(0, 2), bricks(project.id)], [["2026-12-14", "2027-01-18"], { handout: "2027-01-11|1", due: "2027-01-25|1" }]);
  });

  test("a project: its planned start until its first start, its due date while it runs; Undo", () => {
    const { course } = school();
    const planned = webShop(course, { start: "2027-01-11", due: "2027-01-25", started: false });
    const moved = [];
    drag(course, planned.id, "handout", "2027-01-18", 1, { moved });
    assert.deepEqual(moved, [{ id: planned.id, kind: "project", name: "Web Shop", visibleFrom: "2027-01-18", dueDate: "2027-01-25" }]);
    assert.equal(bricks(planned.id).handout, "2027-01-18|1");
    const { restore } = withPlanChange(db, course().id, () => drag(course, planned.id, "handout", "2027-02-01"));
    assert.deepEqual(datesOf(planned.id).slice(0, 2), ["2027-02-01", "2027-02-08"]);
    restore();
    assert.deepEqual([datesOf(planned.id).slice(0, 2), bricks(planned.id)], [["2027-01-18", "2027-01-25"], { handout: "2027-01-18|1", due: "2027-01-25|5" }]);
    const again = withPlanChange(db, course().id, () => drag(course, planned.id, "handout", "2027-02-01"));
    setProjectPlannedStart(db, planned.id, "2027-02-02");
    assert.throws(() => again.restore());
    const running = webShop(course, { name: "AlpinNetz", due: "2027-01-11" });
    drag(course, running.id, "handout", "2027-01-11", 1);
    assert.deepEqual(datesOf(running.id).slice(0, 2), ["2026-12-14", "2027-01-11"], "started: the hand-out brick moves alone");
    drag(course, running.id, "due", "2027-01-25", 4);
    assert.deepEqual([datesOf(running.id)[1], bricks(running.id).due], ["2027-01-25", "2027-01-25|4"]);
    settled(course, running.id);
  });

  test("a push of the due brick alone moves the deadline and pins a following one; Undo follows again", () => {
    const { course } = school();
    const { id } = homework(course, { from: "2026-12-14", due: "2026-12-21" });
    updateColumn(db, id, { date: "" });
    assert.deepEqual(datesOf(id), ["2026-12-14", "2026-12-21", 1]);
    const early = { at: at("2026-12-18") };
    const { restore } = withPlanChange(db, course().id, () => shiftPlan(db, course(), periods, { from: { date: "2026-12-21", period: 5 }, direction: "push" }, early));
    assert.deepEqual([datesOf(id), bricks(id).due], [["2026-12-14", "2027-01-11", 0], "2027-01-11|5"]);
    settled(course, id);
    restore();
    assert.deepEqual([datesOf(id), bricks(id).due], [["2026-12-14", "2026-12-21", 1], "2026-12-21|5"]);
  });

  test("both bricks moved at once: a following due date stays 7 days behind, one set by hand goes to its lesson", () => {
    const { course } = school();
    const { id } = homework(course, { from: "2027-01-11", due: "2027-01-18" });
    updateColumn(db, id, { date: "" });
    push(course, "2027-01-11", 1, { scope: "all" });
    assert.equal(datesOf(id)[0], "2027-01-11", "to the next period of the same day");
    assert.deepEqual(datesOf(id).slice(1), ["2027-01-25", 0], "the due brick alone changed its date");
    updateColumn(db, id, { date: "" });
    movePlan(db, course(), periods, { kind: "week", from: { monday: "2027-01-11" }, to: { monday: "2027-01-18" } }, { at: today });
    assert.deepEqual([datesOf(id), bricks(id).handout], [["2027-01-18", "2027-01-25", 1], "2027-01-18|4"]);
    assert.equal(bricks(id).due, "2027-01-25|5", "placed by its date, not left where the rotation put it");
    settled(course, id);
    // Over MCP both named, the due brick before the hand-out brick: the hand-out day wins.
    setLessonPlan(db, course(), periods, {
      lessons: [
        { date: "2027-01-18", period: 4, entries: [{ task: id, role: "due" }] },
        { date: "2027-01-25", period: 5, entries: [{ task: id, role: "handout" }] },
      ],
    }, { username: "amaier", at: today });
    assert.deepEqual([datesOf(id), bricks(id)], [["2027-01-25", "2027-02-01", 0], { handout: "2027-01-25|5", due: "2027-02-01|5" }]);
  });

  test("at the end of the school year: kept within it, and refused where the dates would still cross", () => {
    const { year, course } = school();
    const { id } = homework(course, { from: "2027-06-14", due: "2027-06-28" });
    drag(course, id, "handout", "2027-07-05");
    assert.deepEqual(datesOf(id).slice(0, 2), ["2027-07-05", "2027-07-09"]);
    setHomeworkVisibleFrom(db, id, "2027-06-14");
    updateColumn(db, id, { date: "2027-06-28" });
    updateYearDates(db, year.id, { ...year2026, endsOn: "2027-07-05" });
    refused(course, id, () => drag(course, id, "handout", "2027-07-05"));
  });
});

describe("a brick is no material and takes no hand", () => {
  test("only a due brick: the lesson is unprepared; the brick cannot be removed, noted or continued", () => {
    const { course } = school();
    const column = homework(course, { from: null, due: "2026-12-21" });
    const next = nextLessonOf(db, course(), "amaier", at("2026-12-18"), periods);
    assert.deepEqual([next.date, next.period, next.entries.map((entry) => entry.kind)], ["2026-12-21", 1, []]);
    const fifth = planOf(db, course(), periods, { at: at("2026-12-18") }).weeks.find((week) => week.monday === "2026-12-21").lessons[2];
    assert.deepEqual(fifth.entries.map((entry) => entry.role), ["due"]);
    const id = taskRow(column.id, "due").id;
    assert.equal(keyOf(() => removeEntry(db, course(), periods, id)), "exam.errors.plan.taskEntry");
    assert.equal(keyOf(() => updateEntry(db, course(), periods, id, { note: "x" })), "exam.errors.plan.taskEntry");
    assert.equal(keyOf(() => continueEntry(db, course(), periods, id)), "exam.errors.plan.taskEntry");
    const due = nextLessonOf(db, course(), "amaier", at("2026-12-21", "10:00"), periods);
    assert.deepEqual([due.period, due.warning, due.entries.map((entry) => entry.role)], [5, "nothing", ["due"]]);
  });
});

/** The project `Web Shop` due 2027-01-18, started on Monday 2026-12-14 before period 1 (planned that day without `started`). */
function webShop(course, { name = "Web Shop", due = "2027-01-18", start = "2026-12-14", started = true } = {}) {
  const project = createColumn(db, course().id, { kind: "project", name, date: due });
  setProjectPlannedStart(db, project.id, start);
  if (started) db.prepare("UPDATE project_run SET started_at = ?, first_started_at = ? WHERE assessment_id = ?").run(at(start, "07:00"), at(start, "07:00"), project.id);
  return project;
}

/** Every lesson of the year in which a project runs, as `date|period: names`. */
function runs(course) {
  const plan = planOf(db, course(), periods, { at: at("2026-12-18") });
  return plan.weeks
    .flatMap((week) => week.lessons)
    .filter((lesson) => lesson && lesson.running.length > 0)
    .map((lesson) => `${lesson.date}|${lesson.period}: ${lesson.running.map((item) => item.name).join(", ")}`);
}

const between = [
  "2026-12-14|4: Web Shop",
  "2026-12-14|5: Web Shop",
  "2026-12-21|1: Web Shop",
  "2026-12-21|4: Web Shop",
  "2026-12-21|5: Web Shop",
  "2027-01-11|1: Web Shop",
  "2027-01-11|4: Web Shop",
  "2027-01-11|5: Web Shop",
  "2027-01-18|1: Web Shop",
  "2027-01-18|4: Web Shop",
];

describe("a project is shown in every lesson of its run (project-runs-in-lesson-log)", () => {
  test("the lessons between the bricks, not the holidays, not the bricks' own; due date and link; content alongside", () => {
    const { course } = school();
    const project = webShop(course);
    assert.deepEqual(bricks(project.id), { handout: "2026-12-14|1", due: "2027-01-18|5" });
    assert.deepEqual(runs(course), between, "the Christmas break shows nothing");
    addEntry(db, course(), periods, { date: "2027-01-11", period: 1, text: "Testing" });
    const lesson = planOf(db, course(), periods).weeks.find((week) => week.monday === "2027-01-11").lessons[0];
    assert.deepEqual(lesson.entries.map((entry) => entry.text), ["Testing"]);
    assert.deepEqual(lesson.running, [{ taskId: project.id, name: "Web Shop", dueDate: "2027-01-18", handoutDay: "2026-12-14", handoutTitle: null, href: `/exam/projects/${project.id}` }]);
  });

  test("a moved due brick ends the run before its lesson, and sets the due date", () => {
    const { course } = school();
    const project = webShop(course);
    movePlan(db, course(), periods, { kind: "entry", from: { id: taskRow(project.id, "due").id }, to: { date: "2027-01-11", period: 1 } }, { at: at("2026-12-18") });
    assert.deepEqual(runs(course), between.slice(0, 5));
    const due = planOf(db, course(), periods).weeks.find((week) => week.monday === "2027-01-11").lessons[0].entries[0];
    assert.equal(due.dueDate, "2027-01-11");
  });

  test("ended early: up to its ended day; started again: the whole run", () => {
    const { course } = school();
    const project = webShop(course);
    db.prepare("UPDATE project_run SET ended_at = ? WHERE assessment_id = ?").run(at("2026-12-21", "09:00"), project.id);
    assert.deepEqual(runs(course), between.slice(0, 5));
    db.prepare("UPDATE project_run SET ended_at = NULL, started_at = ? WHERE assessment_id = ?").run(at("2027-01-10"), project.id);
    assert.deepEqual(runs(course), between);
  });

  test("planned and not started: from its planned brick; without a hand-out brick: nowhere; homework never; several projects each", () => {
    const { course } = school();
    const planned = webShop(course, { started: false });
    assert.deepEqual(runs(course), between, "a planned start runs from its brick");
    setProjectPlannedStart(db, planned.id, null);
    assert.equal(bricks(planned.id).handout, undefined);
    assert.deepEqual(runs(course), [], "no hand-out brick");
    homework(course, { from: "2026-10-05", due: "2026-11-09" });
    assert.deepEqual(runs(course), [], "a homework runs nowhere");
    webShop(course);
    webShop(course, { name: "Chat", start: "2027-01-11", due: "2027-01-25" });
    assert.deepEqual(runs(course).filter((line) => line.startsWith("2027-01-1")), [
      "2027-01-11|1: Web Shop",
      "2027-01-11|4: Web Shop, Chat",
      "2027-01-11|5: Web Shop, Chat",
      "2027-01-18|1: Web Shop, Chat",
      "2027-01-18|4: Web Shop, Chat",
      "2027-01-18|5: Chat",
    ]);
  });

  test("the students' projection: the group's handout while it runs, otherwise no link; a week without the hand-out brick asks for the link", () => {
    const { course } = school();
    const project = webShop(course);
    const week = planOf(db, course(), periods, { from: "2026-12-21", to: "2026-12-27" });
    assert.deepEqual(handoutTasksOfPlan(week), [{ taskId: project.id, taskKind: "project" }]);
    const link = `/exam/my/projects/${project.id}/handout`;
    const linked = studentPlan(week, { readable: new Set(), handoutLinks: new Map([[project.id, link]]) });
    assert.deepEqual(linked.weeks[0].lessons[0].running, [{ name: "Web Shop", dueDate: "2027-01-18", href: link }]);
    const unlinked = studentPlan(week, { readable: new Set() });
    assert.deepEqual(unlinked.weeks[0].lessons[0].running, [{ name: "Web Shop", dueDate: "2027-01-18", href: null }]);
  });
});

describe("a task brick carries its hand-out day and its handout's title (handout-named-bricks)", () => {
  test("the teacher's bricks, Info and next lesson: hand-out day and title, also when the name differs", () => {
    const { course } = school();
    const column = homework(course, { name: "HÜ 3" });
    const plan = planOf(db, course(), periods, { at: at("2026-09-20") });
    const entries = plan.weeks.flatMap((week) => week.lessons).flatMap((lesson) => lesson?.entries ?? []).filter((entry) => entry.taskId === column.id);
    assert.deepEqual(
      entries.map((entry) => [entry.role, entry.name, entry.handoutDay, entry.handoutTitle]),
      [
        ["handout", "HÜ 3", "2026-10-05", "CDI 1"],
        ["due", "HÜ 3", "2026-10-05", "CDI 1"],
      ]
    );
    const next = nextLessonOf(db, course(), "amaier", at("2026-11-09", "11:00"), periods);
    assert.deepEqual(next.entries.map((entry) => [entry.role, entry.handoutDay, entry.handoutTitle]), [["due", "2026-10-05", "CDI 1"]]);
    const without = homework(course, { name: "HÜ 4", from: null, due: "2026-11-16" });
    const due = planOf(db, course(), periods, { at: at("2026-09-20") }).weeks.flatMap((week) => week.lessons).flatMap((lesson) => lesson?.entries ?? []).find((entry) => entry.taskId === without.id);
    assert.deepEqual([due.role, due.handoutDay, due.handoutTitle], ["due", null, null]);
  });

  test("the students' bricks: the task's id and hand-out day; the title only while the handout is served", () => {
    const { course } = school();
    const column = homework(course, { name: "HÜ 3" });
    const plan = planOf(db, course(), periods, { at: at("2026-09-20") });
    const tasks = (view) => view.weeks.flatMap((week) => week.lessons).flatMap((lesson) => lesson?.entries ?? []).filter((entry) => entry.kind === "task");
    assert.deepEqual(handoutTasksOfPlan(planOf(db, course(), periods, { from: "2026-11-09", to: "2026-11-15" })), [{ taskId: column.id, taskKind: "homework" }], "a due brick alone asks for the link");
    const unserved = tasks(studentPlan(plan, { readable: new Set() }));
    assert.deepEqual(
      unserved.map((entry) => [entry.role, entry.taskId, entry.handoutDay, entry.handoutTitle, entry.href]),
      [
        ["handout", column.id, "2026-10-05", null, null],
        ["due", column.id, "2026-10-05", null, null],
      ]
    );
    const link = `/exam/my/homework/${column.id}/handout`;
    const served = tasks(studentPlan(plan, { readable: new Set(), handoutLinks: new Map([[column.id, link]]) }));
    assert.deepEqual(
      served.map((entry) => [entry.role, entry.handoutTitle, entry.href]),
      [
        ["handout", "CDI 1", link],
        ["due", "CDI 1", null],
      ]
    );
  });
});

describe("a lesson in which a project runs is prepared (project-runs-in-lesson-log)", () => {
  test("a project runs; only a project's due brick; a dead page still warns; a homework's due brick still warns", () => {
    const { course } = school();
    webShop(course);
    const friday = at("2026-12-18");
    const next = nextLessonOf(db, course(), "amaier", friday, periods);
    assert.deepEqual([next.date, next.period, next.entries, next.running.map((item) => item.name), next.warning], ["2026-12-21", 1, [], ["Web Shop"], null]);
    const dueOnly = nextLessonOf(db, course(), "amaier", at("2027-01-18", "11:00"), periods);
    assert.deepEqual([dueOnly.period, dueOnly.entries.map((entry) => entry.role), dueOnly.running, dueOnly.warning], [5, ["due"], [], null]);
    db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path) VALUES (?, '2026-12-21', 1, 0, 'WMC 4/Gone/(01) Gone (PRES).md')").run(course().id);
    assert.equal(nextLessonOf(db, course(), "amaier", friday, periods).warning, "dead-page");
    // The predicate alone.
    assert.equal(unprepared({ entries: [], sittings: [], running: [{ name: "Web Shop" }] }), null);
    assert.equal(unprepared({ entries: [{ kind: "task", role: "due", taskKind: "project" }], sittings: [], running: [] }), null);
    assert.equal(unprepared({ entries: [{ kind: "task", role: "due", taskKind: "homework" }], sittings: [], running: [] }), "nothing");
  });
});

describe("a test's sitting is moved by its brick", () => {
  /** An offline test of WMC with one sitting on Monday 2027-03-01 from 11:00, five minutes into period 4, for 90 minutes. */
  function offline(course) {
    const test = createOfflineTest(db, course().id, { name: "Quarkus REST Basics", durationMinutes: 90, gradebookKind: "test" });
    const sitting = createSitting(db, test.id, { opensAt: at("2027-03-01", "11:00") });
    return { test, sitting };
  }
  const sittingRow = (id) => db.prepare("SELECT * FROM sitting WHERE id = ?").get(id);

  test("the offset from the lesson's start and the length stay; the column follows; the former times put it back", () => {
    const { course } = school();
    const { test, sitting } = offline(course);
    const lesson = planOf(db, course(), periods).weeks.find((week) => week.monday === "2027-03-01").lessons[1];
    assert.deepEqual([lesson.period, lesson.sittings.map((each) => [each.id, each.movable])], [4, [[sitting.id, true]]]);
    const move = sittingMoveTimes(db, course(), periods, sitting.id, { date: "2027-03-08", period: 1 });
    assert.deepEqual([move.opensAt, move.closesAt], [at("2027-03-08", "08:05"), at("2027-03-08", "09:35")]);
    updateSitting(db, sitting.id, { opensAt: move.opensAt, closesAt: move.closesAt });
    assert.deepEqual([sittingRow(sitting.id).opens_at, sittingRow(sitting.id).duration_s], [at("2027-03-08", "08:05"), 5400]);
    const column = db.prepare("SELECT a.held_on FROM assessment a JOIN test t ON t.assessment_id = a.id WHERE t.id = ?").get(test.id);
    assert.equal(column.held_on, "2027-03-08", "the gradebook date follows the earliest sitting");
    updateSitting(db, sitting.id, move.former);
    assert.equal(sittingRow(sitting.id).opens_at, at("2027-03-01", "11:00"));
  });

  test("refused for a started sitting, onto a cancelled lesson and where the window would close in the past", () => {
    const { year, course } = school();
    const { sitting } = offline(course);
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2027-03-15", off: true, label: "Ski course" }, periods);
    assert.equal(keyOf(() => sittingMoveTimes(db, course(), periods, sitting.id, { date: "2027-03-15", period: 1 })), "exam.errors.plan.cancelledTarget");
    assert.equal(keyOf(() => sittingMoveTimes(db, course(), periods, sitting.id, { date: "2026-09-14", period: 1 })), "exam.errors.plan.sittingPast");
    db.prepare("UPDATE sitting SET started_at = ? WHERE id = ?").run(new Date().toISOString(), sitting.id);
    assert.equal(planOf(db, course(), periods).weeks.flatMap((week) => week.lessons).flatMap((each) => each?.sittings ?? []).find((each) => each.id === sitting.id)?.movable ?? false, false);
    assert.equal(keyOf(() => sittingMoveTimes(db, course(), periods, sitting.id, { date: "2027-03-08", period: 1 })), "exam.errors.plan.sittingFixed");
  });
});

describe("MCP writes the bricks as named", () => {
  test("left out refused and named, moved to another named lesson, an unknown one refused; the due date stays", () => {
    const { course } = school();
    const column = homework(course);
    const left = (() => {
      try {
        setLessonPlan(db, course(), periods, { lessons: [{ date: "2026-11-09", period: 5, entries: [{ text: "Review" }] }] });
      } catch (error) {
        return error.problems.map((problem) => [problem.key, problem.params.name]);
      }
      return null;
    })();
    assert.deepEqual(left, [["exam.errors.plan.taskLeftOut", "CDI 1"]]);
    assert.equal(bricks(column.id).due, "2026-11-09|5");
    setLessonPlan(db, course(), periods, {
      lessons: [
        { date: "2026-11-09", period: 5, entries: [{ text: "Review" }] },
        { date: "2026-11-16", period: 4, entries: [{ text: "Check" }, { task: column.id, role: "due" }] },
      ],
    });
    assert.deepEqual([bricks(column.id).due, shown(course, "2026-11-16", 4)], ["2026-11-16|4", ["Check", "due CDI 1"]]);
    assert.equal(db.prepare("SELECT held_on FROM assessment WHERE id = ?").get(column.id).held_on, "2026-11-09");
    assert.equal(keyOf(() => setLessonPlan(db, course(), periods, { lessons: [{ date: "2026-11-23", period: 1, entries: [{ task: 9999, role: "due" }] }] })), "exam.errors.plan.noTask");
  });
});

describe("a school year's dates are corrected", () => {
  const year2026feb = { name: "2026/27", startsOn: "2026-09-01", summerStartsOn: "2027-02-06", endsOn: "2027-07-03" };

  test("the summer semester's first day: one column moves, unconfirmed nothing is saved, confirmed the semesters follow", () => {
    const year = createYear(db, year2026feb);
    const klass = createClass(db, year.id, { name: "5AHIF" });
    const course = createCourse(db, klass.id, { subject: "WMC" });
    enterLessons(db, course.id, "amaier", [{ weekday: 1, period: 1 }], periods);
    createColumn(db, course.id, { kind: "homework", name: "HÜ 5", date: "2027-02-10" });
    const asked = updateYearDates(db, year.id, { summerStartsOn: "2027-02-22" });
    assert.deepEqual([asked.saved, asked.moves], [false, { columns: 1, sittings: 0, projects: 0 }]);
    assert.equal(getYear(db, year.id).summerStartsOn, "2027-02-06");
    const saved = updateYearDates(db, year.id, { summerStartsOn: "2027-02-22" }, { confirm: true });
    assert.deepEqual([saved.saved, saved.year.summerStartsOn], [true, "2027-02-22"]);
    const plan = planOf(db, getCourse(db, course.id), periods);
    assert.equal(plan.weeks.find((week) => week.monday === "2027-02-15").semester, 1);
    assert.equal(plan.weeks.find((week) => week.monday === "2027-02-22").semester, 2);
    const dates = lessonDatesOf(db, getCourse(db, course.id), periods);
    assert.equal(dates.semesters[0].lessons.at(-1).date, "2027-02-15");
    // Nothing between the old and the new first day: saved at once.
    assert.equal(updateYearDates(db, year.id, { summerStartsOn: "2027-02-23" }).saved, true);
  });

  test("an end before a sitting, out of order and a closed year are refused; the school's time off outside goes", () => {
    const year = createYear(db, year2026feb);
    const klass = createClass(db, year.id, { name: "5AHIF", students: [{ username: "anna" }] });
    const course = createCourse(db, klass.id, { subject: "WMC" });
    const test = createOfflineTest(db, course.id, { name: "LT", durationMinutes: 50, gradebookKind: "test" });
    createSitting(db, test.id, { opensAt: at("2027-06-25", "08:00") });
    let refused = null;
    try {
      updateYearDates(db, year.id, { endsOn: "2027-06-20" });
    } catch (error) {
      refused = [error.key, error.outside.sittings, error.outside.latest];
    }
    // The offline test's column moved to its sitting's day: it lies outside too.
    assert.deepEqual(refused, ["exam.errors.years.datesLeaveRecords", 1, "2027-06-25"]);
    assert.equal(getYear(db, year.id).endsOn, "2027-07-03");
    assert.equal(keyOf(() => updateYearDates(db, year.id, { summerStartsOn: "2027-07-10" })), "exam.errors.classes.yearOrder");
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2026-09-01", to: "2026-09-02", off: true, label: "Start" }, periods);
    setEvent(db, resolveTarget(db, { yearId: year.id }), { kind: "other", from: "2026-09-01", to: "2026-09-01", label: "School", on: true });
    assert.equal(updateYearDates(db, year.id, { startsOn: "2026-09-02" }).saved, true, "a school's event does not block");
    const off = db.prepare("SELECT from_date, to_date FROM time_off WHERE school_year_id = ? AND label = 'Start'").all(year.id);
    assert.deepEqual(off.map((row) => [row.from_date, row.to_date]), [["2026-09-02", "2026-09-02"]]);
    setCurrentYear(db, createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" }).id);
    closeYear(db, year.id, "2027-08-01");
    assert.equal(keyOf(() => updateYearDates(db, year.id, { summerStartsOn: "2027-02-22" })), "exam.errors.years.closed");
  });
});
