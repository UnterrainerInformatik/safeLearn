/**
 * Planned graded work in a course (`planned-assessments`,
 * assessments-from-planning design D3-D5, D7, D8), unit by unit: what each
 * type is created with, what the lesson log then shows of the lesson plan,
 * waiting and "Create now", "Not in this class" and back, Undo and what it
 * refuses, what is still open on work created, and its repository.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { addToRoster, defaultWeights, updateCourse } from "../exam/classes.js";
import { setTimeOff, resolveTarget } from "../exam/calendar.js";
import { setPlanned } from "../exam/curriculum.js";
import { setResult } from "../exam/gradebook.js";
import { addEntry, backToForecast, continueEntry, createFromPanel, createWaiting, markLessonHeld, movePlan, planOf, removeEntry, setEntryHeld, setLessonPlan, shiftPlan, skipPlanned, stillToCheck, studentPlan, takeOver, unprepared, updateEntry, usePlanPeriods } from "../exam/plan.js";
import { confirmPlanned } from "../exam/planned.js";
import { coursePlanned } from "../exam/planned-setup.js";
import { getProject } from "../exam/projects.js";
import { startPlannedAssignments } from "../exam/submissions.js";
import { setPlatform } from "../exam/submission-platform/index.js";
import { getTest, startSitting, updateTest } from "../exam/tests.js";
import { withPlanChange } from "../exam/undo.js";
import { addQuestions, at, mondays, openPlanned, pages, periods, plannedSchool, pool } from "./planned-fixtures.js";

const [first, second, third] = mondays;
const morning = at(first);
const allUsed = { ...defaultWeights, participation: 0, projects: 20 };
const page = (path) => ({ kind: "page", path });

let open;
let db;
beforeEach(async () => {
  usePlanPeriods(periods);
  open = await openPlanned();
  db = open.db;
});
afterEach(() => {
  setPlatform(null);
  usePlanPeriods([]);
  open.close();
});

const refusal = (fn) => {
  try {
    fn();
  } catch (error) {
    return [error.key ?? error.message, error.params ?? {}];
  }
  return [null, {}];
};
const keyOf = (fn) => refusal(fn)[0];
const openKeys = (item) => item?.readiness?.open.map((point) => point.key);
/** What a lesson holds and shows, by words: entries, then the lesson plan in brackets, then sittings. */
const words = (lesson) =>
  [
    ...lesson.entries.map((entry) => (entry.kind === "task" ? `${entry.role}:${entry.name}` : entry.kind === "planned" ? `waits:${entry.title}` : entry.text ?? entry.name)),
    ...(lesson.forecast ?? []).map((entry) => `[${entry.planned ? `${entry.planned.kind}:${entry.planned.title}` : entry.text ?? entry.name}]`),
    ...lesson.sittings.map((sitting) => `sitting:${sitting.name}`),
  ].join(" ");
const vienna = (iso) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Vienna" }).slice(0, 16);
const sittingOf = (testId) => db.prepare("SELECT * FROM sitting WHERE test_id = ?").get(testId);
const counts = () => ["test", "sitting", "assessment", "course_planned"].map((table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
const take = (school, date, period, options = {}) => takeOver(db, school.course(), periods, { date, period }, { at: morning, ...options });
const drop = (school, index, date, period, options = {}) => createFromPanel(db, school.course(), periods, { date, period, itemId: school.items()[index].id, ...options }, { at: morning });

describe("each type is created with its defaults", () => {
  test("a short test: 10 minutes after the lesson's start, 20 minutes, its page as handout, named by it", () => {
    const school = plannedSchool(db, { items: [page(pages.shorttest)], lessons: [[0, "Rest"]] });
    const answer = take(school, first, 1);
    assert.deepEqual([answer.homework, answer.waiting, answer.created.map((item) => [item.kind, item.name, item.date])], [[], [], [["shorttest", "Quickie CDI", first]]]);
    const made = getTest(db, answer.created[0].id);
    assert.equal(db.prepare("SELECT handout_a FROM test WHERE id = ?").get(made.id).handout_a, pages.shorttest);
    const sitting = sittingOf(made.id);
    assert.deepEqual([vienna(sitting.opens_at), vienna(sitting.closes_at), sitting.started_at], [`${first} 08:10`, `${first} 08:30`, null]);
    assert.equal(db.prepare("SELECT kind FROM assessment").get().kind, "shorttest");
    assert.equal(words(school.lesson(first, 1)), "Rest sitting:Quickie CDI");
  });

  test("a test lasts to the end of the lessons that follow directly; a cancelled one ends them; a set duration wins", () => {
    const school = plannedSchool(db, { items: [page(pages.test)], lessons: [["L1"], [0]] });
    const [made] = take(school, first, 4).created;
    assert.deepEqual([vienna(sittingOf(made.id).opens_at), vienna(sittingOf(made.id).closes_at)], [`${first} 10:55`, `${first} 12:40`]);
    const sitting = school.lesson(first, 4).sittings[0];
    assert.deepEqual([sitting.readiness.open[0], openKeys(sitting)], [{ key: "duration", params: { minutes: 105 } }, ["duration"]]);
    assert.equal(school.lesson(first, 5).sittings[0].name, "Test 1");

    skipPlanned(db, school.course(), periods, { path: pages.test });
    const [single] = drop(school, 0, first, 1).created;
    assert.equal(vienna(sittingOf(single.id).closes_at), `${first} 08:50`, "period 2 is not the course's");
    skipPlanned(db, school.course(), periods, { path: pages.test });
    setPlanned(db, school.curriculum.id, { path: pages.test, durationMinutes: 45 });
    const [set] = drop(school, 0, first, 4).created;
    assert.equal(vienna(sittingOf(set.id).closes_at), `${first} 11:40`);
    assert.deepEqual(openKeys(school.lesson(first, 4).sittings[0]), []);
  });

  test("an online test: all usable questions, open 5 minutes after the start for 10, 10 minutes to write", () => {
    const { acid, questions } = pool(db, 6);
    const school = plannedSchool(db, { items: [{ kind: "onlinetest", title: "ACID and BASE", categoryIds: [acid] }], lessons: [["L1"], [0]] });
    const [made] = take(school, first, 4).created;
    assert.deepEqual(db.prepare("SELECT question_id AS id FROM test_question WHERE test_id = ? ORDER BY position").all(made.id).map((row) => row.id), questions);
    const sitting = sittingOf(made.id);
    assert.deepEqual([made.name, vienna(sitting.opens_at), vienna(sitting.closes_at), sitting.duration_s], ["ACID and BASE", `${first} 11:00`, `${first} 11:10`, 600]);
    assert.deepEqual(openKeys(school.lesson(first, 4).sittings[0]), []);
  });

  test("a project: planned for the lesson's day, due 28 days later or its length, at most at the year's end, not started", () => {
    const school = plannedSchool(db, { items: [page(pages.project)], lessons: [[0]], weights: allUsed });
    const [made] = take(school, first, 1).created;
    const project = getProject(db, made.id);
    assert.deepEqual([made.kind, made.name, made.dueDate], ["project", "Web Shop", "2036-10-13"]);
    assert.deepEqual([project.date, db.prepare("SELECT planned_start, first_started_at FROM project_run").get()].map((value) => JSON.stringify(value)), ['"2036-10-13"', JSON.stringify({ planned_start: first, first_started_at: null })]);
    const [handout] = school.lesson(first, 1).entries;
    assert.deepEqual([handout.role, openKeys(handout), handout.itemPath], ["handout", ["due", "groups"], pages.project]);
    skipPlanned(db, school.course(), periods, { path: pages.project });
    setPlanned(db, school.curriculum.id, { path: pages.project, lengthDays: 366 });
    assert.equal(drop(school, 0, second, 1).created[0].dueDate, "2037-07-10");
  });

  test("a homework as before, and it is remembered as created", () => {
    const school = plannedSchool(db, { items: [page(pages.homework)], lessons: [[0]] });
    const answer = take(school, first, 1);
    assert.deepEqual([answer.homework.map((item) => [item.name, item.dueDate]), answer.created], [[["CDI", second]], []]);
    assert.deepEqual(coursePlanned(db, school.course().id).map((row) => [row.kind, row.state, row.path, row.assessment_id]), [["homework", "created", pages.homework, answer.homework[0].id]]);
  });

  test("dropped between two entries, a homework's brick stands exactly there", () => {
    const school = plannedSchool(db, { items: [page(pages.homework)] });
    for (const text of ["A", "B"]) addEntry(db, school.course(), periods, { date: first, period: 1, text });
    drop(school, 0, first, 1, { position: 1 });
    assert.equal(words(school.lesson(first, 1)), "A handout:CDI B");
  });

  test("an item the course has already: its page becomes an entry, an online test is refused", () => {
    const { acid } = pool(db);
    const school = plannedSchool(db, { items: [page(pages.shorttest), { kind: "onlinetest", title: "ACID", categoryIds: [acid] }] });
    drop(school, 0, first, 1);
    drop(school, 1, first, 4);
    const again = drop(school, 0, second, 1);
    assert.deepEqual([again.entry.kind, again.created], ["page", []]);
    assert.deepEqual(refusal(() => drop(school, 1, second, 4)), ["exam.errors.plan.plannedAlready", { title: "ACID" }]);
  });
});

describe("the lesson plan around created work", () => {
  test("a short test leaves its lesson to the rest; a test over the whole lesson takes it", () => {
    const school = plannedSchool(db, { items: [page(pages.shorttest), page(pages.test)], lessons: [["A"], ["B"], ["C"]] });
    drop(school, 0, first, 1);
    assert.equal(words(school.lesson(first, 1)), "[A] sitting:Quickie CDI");
    assert.equal(unprepared(school.lesson(first, 1)), null);
    drop(school, 1, first, 4);
    assert.deepEqual([1, 4, 5].map((period) => words(school.lesson(first, period))), ["[A] sitting:Quickie CDI", "sitting:Test 1", "sitting:Test 1"]);
    assert.equal(words(school.lesson(second, 1)), "[B]");
  });

  test("taken over, dropped or matched by its handout, an item is not shown again and counts as reached", () => {
    const { acid } = pool(db);
    const school = plannedSchool(db, { items: [page(pages.shorttest), { kind: "onlinetest", title: "ACID", categoryIds: [acid] }, page(pages.project)], lessons: [[0, "A"], [1, "B"], [2, "C"], ["D"]], weights: allUsed });
    take(school, first, 1);
    assert.equal(school.plan().deviation.reached, 1);
    // The online test alone, from the panel: its lesson still shows the rest of it.
    drop(school, 1, first, 5);
    assert.equal(words(school.lesson(first, 4)), "[B]");
    assert.equal(words(school.lesson(first, 5)), "[project:Web Shop] [C] sitting:ACID");
  });

  test("a log from before that holds the pages of tests and projects as entries reaches as far as it did", () => {
    const school = plannedSchool(db, { items: [page(pages.shorttest), page(pages.project)], lessons: [["A"], [0], [1], ["D"]] });
    for (const [period, path] of [[1, pages.shorttest], [4, pages.project]]) addEntry(db, school.course(), periods, { date: first, period, path });
    assert.equal(school.plan().deviation.reached, 3);
    assert.equal(words(school.lesson(first, 5)), "[D]");
  });

  test("pushing moves the entries and leaves the sitting", () => {
    const school = plannedSchool(db, { items: [page(pages.shorttest)], lessons: [[0, "A"]] });
    take(school, first, 1);
    shiftPlan(db, school.course(), periods, { from: { date: first, period: 1 }, direction: "push", scope: "all" });
    assert.equal(words(school.lesson(first, 1)), "sitting:Quickie CDI");
    assert.equal(words(school.lesson(first, 4)), "A");
  });
});

describe("what cannot be created yet waits", () => {
  const waitReasons = (school) => school.lesson(first, 1).entries.filter((entry) => entry.kind === "planned").map((entry) => entry.waiting?.key ?? null);

  test("without questions: the brick says so, the lesson is unprepared, and Create now makes the test once there are some", () => {
    const { cqrs } = pool(db);
    const school = plannedSchool(db, { items: [{ kind: "onlinetest", title: "JPA Queries", categoryIds: [cqrs] }], lessons: [["A", 0]] });
    assert.equal(unprepared(school.lesson(first, 1)), "questions-missing", "shown by the lesson plan already");
    const answer = take(school, first, 1);
    assert.deepEqual([answer.created, answer.waiting.map((item) => [item.title, item.reason.key])], [[], [["JPA Queries", "questions-missing"]]]);
    const lesson = school.lesson(first, 1);
    assert.deepEqual([words(lesson), waitReasons(school), unprepared(lesson)], ["A waits:JPA Queries", ["questions-missing"], "questions-missing"]);
    const id = lesson.entries[1].id;
    assert.deepEqual(refusal(() => createWaiting(db, school.course(), periods, id, { at: morning })), ["exam.errors.plan.waitQuestions", { title: "JPA Queries" }]);
    addQuestions(db, cqrs, 2);
    assert.deepEqual([waitReasons(school), unprepared(school.lesson(first, 1))], [[null], null]);
    const made = createWaiting(db, school.course(), periods, id, { at: morning });
    assert.deepEqual([made.created.length, words(school.lesson(first, 1))], [1, "A sitting:JPA Queries"]);
    assert.equal(school.plan().deviation.reached, 1);
  });

  test("for each other reason", async () => {
    const { acid } = pool(db);
    const online = { kind: "onlinetest", title: "ACID" };
    const school = plannedSchool(db, { items: [online, page(pages.shorttest), page(pages.homework), page(pages.project)], roster: [] });
    const reasonOf = (index) => drop(school, index, first, 1).waiting[0]?.reason.key;
    assert.equal(reasonOf(0), "units-missing");
    assert.equal(reasonOf(1), "roster");
    assert.equal(reasonOf(3), "category", "projects count for nothing in this course");
    updateCourse(db, school.course().id, { weights: { ...defaultWeights, homework: 0, participation: 40 } });
    assert.equal(reasonOf(2), "category");
    assert.deepEqual(waitReasons(school), ["units-missing", "roster", "category", "category"]);
    open.remove(pages.shorttest);
    await open.rescan();
    assert.equal(waitReasons(school)[1], "file-missing");
    assert.deepEqual(refusal(() => drop(school, 0, second, 1)), ["exam.errors.plan.plannedWaits", { title: "ACID", date: first }]);
    setPlanned(db, school.curriculum.id, { setupId: school.items()[0].setupId, categoryIds: [acid] });
    addToRoster(db, school.klass.id, { username: "if150002", name: "Ben Bauer" });
    assert.equal(waitReasons(school)[0], null);
  });

  test("a lesson that is over: a drop of a test is refused, a take-over lets it wait, and so is a cancelled one", () => {
    const school = plannedSchool(db, { items: [page(pages.shorttest), page(pages.homework)], lessons: [[0]] });
    const afternoon = at(first, "14:00");
    const dropAt = (index, date, period) => createFromPanel(db, school.course(), periods, { date, period, itemId: school.items()[index].id }, { at: afternoon });
    assert.equal(keyOf(() => dropAt(0, first, 1)), "exam.errors.plan.plannedOver");
    assert.equal(takeOver(db, school.course(), periods, { date: first, period: 1 }, { at: afternoon }).waiting[0].reason.key, "over");
    setTimeOff(db, resolveTarget(db, { courseId: school.course().id }), { from: second, off: true, label: "Trip" }, periods);
    assert.equal(keyOf(() => dropAt(1, second, 1)), "exam.errors.plan.cancelledTarget");
  });

  test("it moves as an entry, is never held, takes no note, and is not still to check off", () => {
    const { cqrs } = pool(db);
    const school = plannedSchool(db, { items: [{ kind: "onlinetest", title: "JPA", categoryIds: [cqrs] }] });
    drop(school, 0, first, 1);
    const [brick] = school.lesson(first, 1).entries;
    const who = { username: "amaier", at: at(first, "15:00") };
    assert.equal(keyOf(() => setEntryHeld(db, school.course(), periods, brick.id, { held: true }, who)), "exam.errors.plan.waitingEntry");
    assert.equal(keyOf(() => updateEntry(db, school.course(), periods, brick.id, { text: "x" })), "exam.errors.plan.waitingEntry");
    assert.equal(keyOf(() => continueEntry(db, school.course(), periods, brick.id, {}, who)), "exam.errors.plan.waitingEntry");
    assert.deepEqual(markLessonHeld(db, school.course(), periods, { date: first, period: 1 }, who).marked, []);
    assert.equal(stillToCheck(school.lesson(first, 1), "amaier", { date: first, time: "15:00" }), false);
    movePlan(db, school.course(), periods, { kind: "entry", from: { id: brick.id }, to: { date: second, period: 4 } }, { at: morning });
    assert.equal(words(school.lesson(second, 4)), "waits:JPA");
    const { restore } = withPlanChange(db, school.course().id, () => removeEntry(db, school.course(), periods, brick.id));
    assert.equal(words(school.lesson(second, 4)), "");
    restore();
    assert.equal(words(school.lesson(second, 4)), "waits:JPA");
  });

  test("a student sees it as planned: its type and title, no reason, no link", () => {
    const { cqrs } = pool(db);
    const school = plannedSchool(db, { items: [{ kind: "onlinetest", title: "JPA", categoryIds: [cqrs] }, page(pages.shorttest)], lessons: [["A", 1]] });
    drop(school, 0, first, 4);
    const lessons = studentPlan(school.plan(), { readable: new Set(Object.values(pages)) }).weeks[0].lessons;
    assert.deepEqual(lessons[1].entries, [{ kind: "planned", planned: { kind: "onlinetest", title: "JPA" }, note: null, text: null, continued: false, reachedTo: null, continuedFrom: null }]);
    const ghost = lessons[0].forecast[1];
    assert.deepEqual([ghost.planned, ghost.href], [{ kind: "shorttest", title: "Quickie CDI" }, null]);
    assert.doesNotMatch(JSON.stringify(lessons), /readiness|setup|waiting|plannedId/);
  });

  test("going back to the lesson plan takes it out, and the lesson plan shows it again", () => {
    const { cqrs } = pool(db);
    const school = plannedSchool(db, { items: [{ kind: "onlinetest", title: "JPA", categoryIds: [cqrs] }], lessons: [[0]] });
    take(school, first, 1);
    backToForecast(db, school.course(), periods, { date: first, period: 1 });
    assert.equal(words(school.lesson(first, 1)), "[onlinetest:JPA]");
  });
});

describe("Not in this class", () => {
  test("a planned item is gone from this course only, and dragging it in brings it back", () => {
    const school = plannedSchool(db, { items: [page(pages.shorttest)], lessons: [[0, "A"], ["B"]] });
    const { restore, answer } = withPlanChange(db, school.course().id, () => skipPlanned(db, school.course(), periods, { path: pages.shorttest }));
    assert.deepEqual([answer.deleted, words(school.lesson(first, 1))], [null, "[A]"]);
    restore();
    assert.equal(words(school.lesson(first, 1)), "[shorttest:Quickie CDI] [A]");
    skipPlanned(db, school.course(), periods, { path: pages.shorttest });
    drop(school, 0, second, 1);
    assert.deepEqual(coursePlanned(db, school.course().id).map((row) => row.state), ["created"]);
    assert.equal(keyOf(() => skipPlanned(db, school.course(), periods, { path: pages.handout })), "exam.errors.planned.noItem");
  });

  test("created work is deleted while nobody worked on it, and Undo puts every row of it back", () => {
    const { acid } = pool(db);
    const school = plannedSchool(db, { items: [{ kind: "onlinetest", title: "ACID", categoryIds: [acid] }, page(pages.project), page(pages.homework)], lessons: [[0, 1, 2]], weights: allUsed });
    take(school, first, 1);
    const tables = ["test", "sitting", "test_question", "assessment", "project_run", "project_handout", "homework_handout", "course_planned", "plan_entry"];
    const everything = () => JSON.stringify(tables.map((table) => db.prepare(`SELECT * FROM ${table} ORDER BY 1`).all()));
    const before = everything();
    for (const item of [{ setupId: school.items()[0].setupId }, { path: pages.project }, { path: pages.homework }]) {
      const { answer, restore } = withPlanChange(db, school.course().id, () => skipPlanned(db, school.course(), periods, item));
      assert.ok(answer.deleted);
      assert.notEqual(everything(), before);
      restore();
      assert.equal(everything(), before, JSON.stringify(item));
    }
  });

  test("refused, naming the work, once somebody worked on it", () => {
    const school = plannedSchool(db, { items: [page(pages.shorttest)] });
    const [made] = drop(school, 0, first, 1).created;
    assert.equal(school.lesson(first, 1).sittings[0].removable, true);
    db.prepare("UPDATE sitting SET started_at = ? WHERE test_id = ?").run(morning, made.id);
    assert.deepEqual(refusal(() => skipPlanned(db, school.course(), periods, { path: pages.shorttest })), ["exam.errors.plan.plannedInUse", { name: "Quickie CDI" }]);
  });
});

describe("Undo of a take-over", () => {
  test("takes the created work away again and leaves nothing", () => {
    const { acid } = pool(db);
    const school = plannedSchool(db, { items: [page(pages.shorttest), page(pages.project), page(pages.homework), { kind: "onlinetest", title: "ACID", categoryIds: [acid] }], lessons: [["A", 0, 1, 2, 3]], weights: allUsed });
    const shown = words(school.lesson(first, 1));
    const { restore } = withPlanChange(db, school.course().id, () => take(school, first, 1));
    assert.deepEqual(counts(), [2, 2, 3, 4]);
    restore();
    assert.deepEqual([counts(), words(school.lesson(first, 1))], [[0, 0, 0, 0], shown]);
  });

  test("refused with the reason for a result, another handout and a started project, and nothing changes", () => {
    const school = plannedSchool(db, { items: [page(pages.shorttest), page(pages.project), page(pages.test)], lessons: [[0], [1], [2]], weights: allUsed });
    const undoAfter = (period, change) => {
      const { answer, restore } = withPlanChange(db, school.course().id, () => take(school, first, period));
      change(answer.created[0]);
      const before = counts();
      const reason = refusal(restore);
      assert.deepEqual(counts(), before);
      return reason;
    };
    assert.deepEqual(undoAfter(1, (made) => setResult(db, db.prepare("SELECT assessment_id AS id FROM test WHERE id = ?").get(made.id).id, "if150001", { percent: 50 })), ["exam.errors.plan.plannedInUse", { name: "Quickie CDI" }]);
    // Neither the short test nor a project's brick closes the lesson: the next lesson of the plan stands in it each time.
    assert.deepEqual(undoAfter(1, (made) => db.prepare("UPDATE project_run SET first_started_at = ?1, started_at = ?1 WHERE assessment_id = ?2").run(morning, made.id)), ["exam.errors.plan.plannedInUse", { name: "Web Shop" }]);
    assert.equal(undoAfter(1, (made) => updateTest(db, made.id, { handoutB: pages.handout }))[0], "exam.errors.plan.plannedInUse");
  });

  test("a confirmation since does not stand in its way", () => {
    const school = plannedSchool(db, { items: [page(pages.test)], lessons: [[0]] });
    const { restore } = withPlanChange(db, school.course().id, () => take(school, first, 1));
    confirmPlanned(db, school.course(), coursePlanned(db, school.course().id)[0].id);
    restore();
    assert.deepEqual(counts(), [0, 0, 0, 0]);
  });
});

describe("what is open on created work", () => {
  test("too many questions until some are taken out, there is more time, or all are kept", () => {
    const { acid, questions } = pool(db, 8);
    const school = plannedSchool(db, { items: [{ kind: "onlinetest", title: "ACID", categoryIds: [acid] }] });
    const [made] = drop(school, 0, first, 1).created;
    const sitting = () => school.lesson(first, 1).sittings[0];
    assert.deepEqual(sitting().readiness.open, [{ key: "questions-many", params: { count: 8, minutes: 10, fitting: 12 } }]);
    updateTest(db, made.id, { questionIds: questions.slice(0, 6) });
    assert.equal(sitting().readiness.ready, true);
    updateTest(db, made.id, { questionIds: questions });
    assert.equal(confirmPlanned(db, school.course(), sitting().plannedId).readiness.ready, true);
    assert.equal(sitting().readiness.ready, true);
  });

  test("a test's duration and a project's due date and groups until they are confirmed", () => {
    const school = plannedSchool(db, { items: [page(pages.test), page(pages.project)], weights: allUsed });
    drop(school, 0, first, 4);
    drop(school, 1, first, 1);
    const of = () => [school.lesson(first, 4).sittings[0], school.lesson(first, 1).entries[0]];
    assert.deepEqual(of().map(openKeys), [["duration"], ["due", "groups"]]);
    for (const work of of()) confirmPlanned(db, school.course(), work.plannedId);
    assert.deepEqual(of().map(openKeys), [[], []]);
    assert.equal(keyOf(() => confirmPlanned(db, school.course(), 999)), "exam.errors.plan.plannedGone");
  });

  test("a page emptied or gone, and a variable without a value", async () => {
    open.write(pages.shorttest, "# Quickie\n\nUse %%var SERVER%%.\n");
    const school = plannedSchool(db, { items: [page(pages.shorttest)] });
    drop(school, 0, first, 1);
    const sitting = () => school.lesson(first, 1).sittings[0];
    assert.deepEqual(sitting().readiness.open.filter((point) => point.key === "variables").map((point) => point.params.names), ["SERVER"]);
    open.write(pages.shorttest, "# Quickie\n");
    assert.deepEqual(openKeys(sitting()), ["file-empty"]);
    open.remove(pages.shorttest);
    await open.rescan();
    assert.deepEqual(openKeys(sitting()), ["file-missing"]);
  });
});

describe("the repository of created work", () => {
  test("a homework always, with its item's template; a short test with a template or the link; a project after its kind; an online test never", async () => {
    const { acid } = pool(db);
    open.write(pages.test, "# Test\n\n%%var REPO_LINK%%\n");
    const sent = [];
    setPlatform({ id: "fake", label: "Fake", capabilities: new Set(), upsertAssignment: async (_binding, spec) => (sent.push([spec.name, spec.template]), { slug: spec.slug ?? "s", acceptLink: "https://example.org/s", created: true }) });
    const school = plannedSchool(db, { items: [page(pages.homework), page(pages.shorttest), page(pages.test), page(pages.project), { kind: "onlinetest", title: "ACID", categoryIds: [acid] }], lessons: [[0, 1, "A"], [2, "B"], [3, 4]], weights: allUsed });
    db.prepare("INSERT INTO course_platform (course_id, platform, binding, updated_at) VALUES (?, 'fake', '{}', 'x')").run(school.course().id);
    setPlanned(db, school.curriculum.id, { path: pages.homework, template: "org/cdi" });
    const made = [];
    take(school, first, 1, { made });
    take(school, first, 4, { made });
    take(school, second, 1, { made });
    assert.deepEqual(made.map((item) => item.kind), ["homework", "shorttest", "test", "project", "onlinetest"]);
    await startPlannedAssignments(db, made, { by: "amaier" });
    assert.deepEqual(sent.map((each) => each[1]), ["org/cdi", null]);
    const kinds = db.prepare("SELECT a.kind FROM submission_assignment s JOIN assessment a ON a.id = s.assessment_id ORDER BY s.id").all().map((row) => row.kind);
    assert.deepEqual(kinds, ["homework", "test"]);
    const project = () => school.lesson(second, 1).entries.find((entry) => entry.role === "handout");
    assert.ok(openKeys(project()).includes("repository"));
    confirmPlanned(db, school.course(), project().plannedId, { noRepository: true });
    assert.ok(!openKeys(project()).includes("repository"));
  });
});

describe("a lesson log written as a whole", () => {
  test("a lesson plan entry named creates every type; a waiting brick named stays, one not named goes", () => {
    const { cqrs } = pool(db);
    const school = plannedSchool(db, { items: [page(pages.shorttest), { kind: "onlinetest", title: "JPA", categoryIds: [cqrs] }], lessons: [[0, 1]] });
    const [shorttest, online] = school.lesson(first, 1).forecast.map((entry) => entry.forecastEntryId);
    const write = (date, entries) => setLessonPlan(db, school.course(), periods, { lessons: [{ date, period: 1, entries }] }, { username: "amaier", at: morning });
    const answer = write(first, [{ lessonPlanEntryId: shorttest }, { text: "A" }, { lessonPlanEntryId: online }]);
    assert.deepEqual([answer.created.length, answer.waiting.map((item) => item.title), words(school.lesson(first, 1))], [1, ["JPA"], "A waits:JPA sitting:Quickie CDI"]);
    assert.equal(keyOf(() => write(first, [{ lessonPlanEntryId: shorttest }])), "exam.errors.plan.handedOut");
    const waiting = school.lesson(first, 1).entries[1].id;
    write(second, [{ waitingEntryId: waiting }, { text: "B" }]);
    assert.deepEqual([words(school.lesson(first, 1)), words(school.lesson(second, 1))], ["A sitting:Quickie CDI", "waits:JPA B"]);
    // Named again by its lesson plan entry, now with questions, it is created and the brick goes.
    addQuestions(db, cqrs, 1);
    assert.equal(write(third, [{ lessonPlanEntryId: online }]).created[0].name, "JPA");
    assert.equal(words(school.lesson(second, 1)), "B");
    assert.equal(keyOf(() => write(second, [{ waitingEntryId: waiting }])), "exam.errors.plan.notWaiting");
  });
});
