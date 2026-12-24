/**
 * The lesson log as the reader's guide (`reader-lesson-guide`, design D1, D2,
 * D5), unit by unit: whose courses lead whom, the span the sidebar shows
 * against the students' plan it is cut from, where a page stands in it, what a
 * request may be told, and the rows of the view.
 *
 * No browser, no login, no server: the database and the corpus are fixtures in
 * temporary directories, the route runs in this process (`plan-routes.js`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import { setTimeOff, resolveTarget } from "../exam/calendar.js";
import { closeYear, createClass, createCourse, createYear, getCourse, setCurrentYear } from "../exam/classes.js";
import { guideRows } from "../exam/client/guide-rows.js";
import { parsePeriods, viennaInstant } from "../exam/client/periods.js";
import { openDatabase } from "../exam/db.js";
import { createColumn } from "../exam/gradebook.js";
import { guideLessons, lessonGuideCourses } from "../exam/guide.js";
import { addEntry, markLessonHeld } from "../exam/plan.js";
import { scanFiles } from "../obsidian.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";
import { people, planRoutes } from "./plan-routes.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45");
const pages = {
  queries: "WMC/(04) JPA/(01) Queries (PRES).md",
  hidden: "WMC/(04) JPA/(02) Solutions (TECH).md",
  panache: "WMC/(04) JPA/(05) Panache (PRES).md",
  exercise: "WMC/(04) JPA/(05) Panache (EXE).md",
  rest: "WMC/(05) REST/(01) Garden (EXE).md",
  tools: "contacts/Tools.md",
};
const at = (date, time) => new Date(viennaInstant(date, time));
let corpus;
let dir;
let db;
let call;

beforeEach(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-guide-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-guide-"));
  for (const file of Object.values(pages)) {
    fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
    fs.writeFileSync(path.join(corpus, file), file === pages.hidden ? "@@@ teacher\n# Page\n" : "# Page\n");
  }
  await scanFiles("md/", corpus);
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
  ({ call } = planRoutes(db, periods));
  // Tuesday, before the third period.
  mock.timers.enable({ apis: ["Date"], now: at("2026-12-15", "09:50") });
});

afterEach(() => {
  mock.timers.reset();
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(corpus, { recursive: true, force: true });
});

/** A class of 2026/27 with `students`, taught by `tdent`. */
function classOf(year, name, students = []) {
  const klass = createClass(db, year.id, { name, students: students.map((username) => ({ username })) });
  enterTeacher(db, klass.id);
  return klass;
}

function courseOf(klass, subject, lessons, teacher = "tdent") {
  const { id } = createCourse(db, klass.id, { subject });
  enterLessons(db, id, teacher, lessons, periods);
  return getCourse(db, id);
}

const put = (course, date, period, value) => addEntry(db, course, periods, { date, period, ...(value.endsWith(".md") ? { path: value } : { text: value }) });

/** `4ahif` with WMC (Tuesday 3, Thursday 1) and POS (Friday 2), and `4bhif` with a WMC of its own. */
function school() {
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const klass = classOf(year, "4ahif", ["anna"]);
  const wmc = courseOf(klass, "WMC", [{ weekday: 2, period: 3 }, { weekday: 4, period: 1 }]);
  const pos = courseOf(klass, "POS", [{ weekday: 5, period: 2 }]);
  const other = courseOf(classOf(year, "4bhif"), "WMC", [{ weekday: 1, period: 1 }]);
  const off = (from, to, kind, label) => setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from, to, off: true, kind, label }, { scope: { all: true }, admin: true });
  off("2026-12-08", "2026-12-08", "free", "Conception");
  off("2026-12-24", "2027-01-06", "vacation", "Christmas holidays");
  put(wmc, "2026-12-10", 1, pages.queries);
  put(wmc, "2026-12-15", 3, pages.panache);
  put(wmc, "2026-12-17", 1, "Repetition");
  put(wmc, "2026-12-17", 1, pages.hidden);
  put(wmc, "2026-12-17", 1, pages.exercise);
  put(wmc, "2027-01-12", 3, pages.rest);
  put(wmc, "2027-01-21", 1, "A");
  put(wmc, "2027-01-26", 3, "B");
  put(wmc, "2027-01-28", 1, "C");
  put(wmc, "2027-02-02", 3, "D");
  return { year, klass, wmc, pos, other };
}

const guide = (course, query = {}, options = { who: people.student }) => call("get", `/my/guide?${new URLSearchParams({ course: String(course.id), ...query })}`, undefined, options);
const names = (list) => list.map((course) => `${course.subject} ${course.className}`);

describe("the courses that lead a reader", () => {
  test("a student's by the roster and a teacher's by the lessons they teach, only with a plan, the nearest lesson first", () => {
    const { wmc, pos, other } = school();
    assert.deepEqual(lessonGuideCourses(db, "anna", periods), [{ id: wmc.id, subject: "WMC", className: "4ahif" }], "POS has no plan yet");
    put(pos, "2026-12-18", 2, "x");
    put(other, "2026-12-21", 1, "x");
    assert.deepEqual(names(lessonGuideCourses(db, "Anna", periods)), ["WMC 4ahif", "POS 4ahif"], "Tuesday's before Friday's");
    assert.deepEqual(names(lessonGuideCourses(db, "tdent", periods)), ["WMC 4ahif", "POS 4ahif", "WMC 4bhif"]);
    const late = at("2026-12-17", "09:00").toISOString();
    assert.deepEqual(names(lessonGuideCourses(db, "anna", periods, late)), ["POS 4ahif", "WMC 4ahif"], "Thursday's lesson is over");
    // In the holidays, further ahead than two weeks.
    assert.deepEqual(names(lessonGuideCourses(db, "anna", periods, at("2026-12-23", "09:00").toISOString())), ["WMC 4ahif", "POS 4ahif"], "7 January before the 8th");
    for (const username of ["nobody", "tother", "", null]) assert.deepEqual(lessonGuideCourses(db, username, periods), []);
    assert.deepEqual(lessonGuideCourses(db, "anna", []), [], "without the school's periods");
  });

  test("as a student, only the courses of the rosters that hold them", () => {
    const { year, klass, wmc, pos, other } = school();
    put(other, "2026-12-21", 1, "x");
    const asStudent = (username) => lessonGuideCourses(db, username, periods, undefined, { asStudent: true });
    assert.deepEqual(names(asStudent("Anna")), ["WMC 4ahif"], "POS has neither an entry nor a lesson plan");
    put(pos, "2026-12-18", 2, "x");
    assert.deepEqual(names(asStudent("anna")), ["WMC 4ahif", "POS 4ahif"], "the nearest lesson first");
    assert.deepEqual(asStudent("tdent"), [], "a teacher on no roster");
    db.prepare("INSERT OR IGNORE INTO student (username) VALUES ('tdent')").run();
    db.prepare("INSERT INTO roster_entry (class_id, username, joined_at) VALUES (?, 'tdent', '2026-09-14')").run(klass.id);
    assert.deepEqual(names(asStudent("tdent")), ["WMC 4ahif", "POS 4ahif"], "a teacher on a roster, without the other class they teach");
    assert.equal(lessonGuideCourses(db, "tdent", periods).length, 3);
    db.prepare("DELETE FROM plan_entry WHERE course_id = ?").run(wmc.id);
    assert.deepEqual(names(asStudent("anna")), ["POS 4ahif"]);
    db.prepare("UPDATE school_year SET closed_at = '2027-07-12' WHERE id = ?").run(year.id);
    assert.deepEqual(asStudent("anna"), [], "a closed year");
  });

  test("a student who left the class and a closed year give none", async () => {
    const { year, klass, wmc } = school();
    db.prepare("UPDATE roster_entry SET left_at = '2026-12-01' WHERE class_id = ?").run(klass.id);
    assert.deepEqual(lessonGuideCourses(db, "anna", periods), []);
    db.prepare("UPDATE roster_entry SET left_at = NULL").run();
    assert.equal((await guide(wmc)).status, 200);
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" });
    setCurrentYear(db, next.id);
    mock.timers.setTime(at("2027-07-12", "09:00").getTime());
    closeYear(db, year.id);
    assert.deepEqual(lessonGuideCourses(db, "anna", periods), []);
    assert.deepEqual(lessonGuideCourses(db, "tdent", periods), []);
    assert.equal((await guide(wmc)).error?.key, "exam.errors.classes.noCourse");
  });
});

describe("the span the sidebar shows", () => {
  test("last week, this week and up to the fourth lesson with an entry, cut from the students' plan", async () => {
    const { wmc } = school();
    const homework = createColumn(db, wmc.id, { kind: "homework", name: "HW 2", date: "2027-01-12" });
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2026-12-15')").run(homework.id, pages.exercise);
    markLessonHeld(db, wmc, periods, { date: "2026-12-10", period: 1 }, { username: "tdent" });
    const { json } = await guide(wmc);
    const shown = json.weeks.flatMap((week) => week.lessons);
    assert.deepEqual([shown[0].date, shown.at(-1).date], ["2026-12-08", "2027-01-28"], "B is the third, C the fourth lesson after this week with an entry");
    assert.equal(json.earlier, true);
    assert.deepEqual(json.weeks.slice(0, 2).map((week) => week.start), ["2026-12-07", "2026-12-14"]);

    const plan = (await call("get", `/my/courses/${wmc.id}/plan`, undefined, { who: people.student })).json;
    const same = guideLessons(plan).filter((lesson) => lesson.date >= "2026-12-08" && lesson.date <= "2027-01-28");
    assert.deepEqual(shown, JSON.parse(JSON.stringify(same)));
    // And against the plan's own fields, not only through the same function.
    const raw = plan.weeks.flatMap((week) => week.lessons).filter((lesson) => lesson && lesson.date >= "2026-12-08" && lesson.date <= "2027-01-28");
    assert.deepEqual(shown.map((lesson) => [lesson.date, lesson.takesPlace]), raw.map((lesson) => [lesson.date, !lesson.cancelled]));
    const entries = (lessons, name) => lessons.flatMap((lesson) => lesson.entries.filter((entry) => entry.kind !== "task").map((entry) => [entry.kind, name(entry), entry.href ?? null]));
    assert.deepEqual(entries(shown, (entry) => entry.name), entries(raw, (entry) => entry.name ?? entry.text));
    assert.ok(!/held/i.test(JSON.stringify(json)), "nothing says what was held");

    const lesson = (date) => shown.find((each) => each.date === date);
    assert.deepEqual([lesson("2026-12-08").takesPlace, lesson("2026-12-08").reason.label], [false, "Conception"]);
    assert.deepEqual(lesson("2026-12-15").tasks.map(({ role, name, href }) => [role, name, href]), [["handout", "HW 2", `/exam/my/homework/${homework.id}/handout`]]);
    assert.deepEqual(lesson("2027-01-12").tasks.map(({ role, name, href }) => [role, name, href]), [["due", "HW 2", null]]);
    assert.deepEqual(lesson("2026-12-17").entries.map(({ kind, name, number, pageKind, href }) => [kind, name, number, pageKind, href]), [
      ["text", "Repetition", undefined, undefined, undefined],
      ["page", "Solutions", null, "TECH", null],
      ["page", "Panache", "4.05", "EXE", "/md/WMC/(04)%20JPA/(05)%20Panache%20(EXE).md"],
    ]);
  });

  test("a span asked for by its dates, and none before the first lesson", async () => {
    const { wmc } = school();
    const { json } = await guide(wmc, { from: "2026-11-09", to: "2026-12-06" });
    assert.deepEqual(json.weeks.map((week) => week.start), ["2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"]);
    assert.equal(json.earlier, true);
    assert.equal((await guide(wmc, { from: "2026-09-14", to: "2026-09-20" })).json.earlier, false);
  });

  test("a teacher's links follow their own right to read, and are not told held either", async () => {
    const { wmc } = school();
    markLessonHeld(db, wmc, periods, { date: "2026-12-10", period: 1 }, { username: "tdent" });
    const { json } = await guide(wmc, {}, { who: people.teacher });
    const hidden = json.weeks.flatMap((week) => week.lessons).flatMap((lesson) => lesson.entries).find((entry) => entry.name === "Solutions");
    assert.equal(hidden.href, "/md/WMC/(04)%20JPA/(02)%20Solutions%20(TECH).md");
    assert.ok(!/held/i.test(JSON.stringify(json)));
  });

  test("another class's course is one that does not exist, and without a session nothing is told", async () => {
    const { other } = school();
    put(other, "2026-12-21", 1, "x");
    const refused = await guide(other);
    const missing = await guide({ id: 9999 });
    assert.deepEqual([refused.status, refused.error.key], [missing.status, missing.error.key]);
    assert.equal(refused.error.key, "exam.errors.classes.noCourse");
    assert.equal((await guide(other, {}, { who: {} })).status, 403);
  });
});

describe("where a page stands", () => {
  const placeOf = async (course, page, who = people.student) => (await guide(course, { page }, { who })).json.page;

  test("its lesson, and the nearest pages the reader may read before and after", async () => {
    const { wmc } = school();
    const place = await placeOf(wmc, pages.panache);
    assert.deepEqual(place.lesson, { date: "2026-12-15", period: 3, start: "10:00", end: "10:50" });
    assert.deepEqual([place.before.name, place.before.pageKind, place.before.number, place.before.date], ["Queries", "PRES", "4.01", "2026-12-10"]);
    assert.deepEqual([place.after.name, place.after.pageKind, place.after.date], ["Panache", "EXE", "2026-12-17"], "a text and a hidden page are passed over");
    assert.equal((await placeOf(wmc, pages.panache, people.teacher)).after.name, "Solutions");
    assert.equal((await placeOf(wmc, pages.queries)).before, null);
    assert.equal((await placeOf(wmc, pages.rest)).after, null);
  });

  test("of several lessons the first that is not over, else the last; its own page is never before or after it", async () => {
    const { wmc } = school();
    put(wmc, "2026-12-03", 1, pages.panache);
    put(wmc, "2026-12-17", 1, pages.panache);
    assert.equal((await placeOf(wmc, pages.panache)).lesson.date, "2026-12-15");
    mock.timers.setTime(at("2026-12-15", "10:50").getTime());
    const later = await placeOf(wmc, pages.panache);
    assert.deepEqual([later.lesson.date, later.before.name, later.after.name], ["2026-12-17", "Panache", "Garden"]);
    assert.equal(later.before.pageKind, "EXE");
    mock.timers.setTime(at("2027-01-05", "10:00").getTime());
    assert.equal((await placeOf(wmc, pages.panache)).lesson.date, "2026-12-17");
  });

  test("a page of another course names that course, one of none says so, and a hidden one tells nothing", async () => {
    const { wmc, pos } = school();
    put(pos, "2026-12-18", 2, pages.tools);
    assert.deepEqual(await placeOf(wmc, pages.tools), { lesson: null, before: null, after: null, other: { id: pos.id, subject: "POS", className: "4ahif" } });
    db.prepare("DELETE FROM plan_entry WHERE course_id = ?").run(pos.id);
    assert.equal((await placeOf(wmc, pages.tools)).other, null);
    assert.equal(await placeOf(wmc, pages.hidden), null);
    assert.equal(await placeOf(wmc, "constructor"), null);
  });
});

describe("the rows of the view", () => {
  const lesson = (date, period, over = {}) => ({ date, period, start: `0${7 + period}:00`, end: `0${7 + period}:50`, takesPlace: true, reason: null, entries: [], tasks: [], ...over });
  const off = (date, period, reason) => lesson(date, period, { takesPlace: false, reason });
  const part = (fromDate, toDate) => ({ kind: "vacation", code: "christmas-break", label: null, fromDate, toDate });
  const feast = { kind: "holiday", code: "christmas-day", label: null, fromDate: "2026-12-25", toDate: "2026-12-25" };
  const named = [{ name: "x" }];

  test("a break cut by a public holiday is one row in the week it begins, and its other weeks are gone", () => {
    const weeks = [
      { start: "2026-12-21", number: 52, lessons: [lesson("2026-12-22", 1, { entries: named }), off("2026-12-24", 1, part("2026-12-24", "2026-12-24")), off("2026-12-25", 1, feast)] },
      { start: "2026-12-28", number: 53, lessons: [off("2026-12-29", 1, part("2026-12-26", "2027-01-06")), off("2026-12-31", 1, part("2026-12-26", "2027-01-06"))] },
      { start: "2027-01-11", number: 2, lessons: [lesson("2027-01-12", 1)] },
    ];
    const rows = guideRows(weeks);
    assert.deepEqual(rows.map((week) => week.start), ["2026-12-21", "2027-01-11"]);
    assert.deepEqual(rows[0].rows.map((row) => [row.kind, row.from ?? row.date, row.to ?? null]).at(1), ["off", "2026-12-24", "2027-01-06"]);
    assert.ok(rows[0].rows.length <= 3);
  });

  test("a day off is one row for its lessons, and an empty lesson joins the one beside it", () => {
    const free = { kind: "free", code: null, label: "Trip", fromDate: "2026-12-14", toDate: "2026-12-14" };
    const [week] = guideRows([
      { start: "2026-12-14", number: 51, lessons: [off("2026-12-14", 1, free), off("2026-12-14", 2, free), lesson("2026-12-15", 1, { entries: named }), lesson("2026-12-15", 2), lesson("2026-12-17", 1), lesson("2026-12-17", 2)] },
    ]);
    assert.deepEqual(week.rows.map((row) => [row.kind, row.from ?? row.date, row.periods ?? null, row.end ?? null]), [
      ["off", "2026-12-14", null, null],
      ["lesson", "2026-12-15", [1, 2], "09:50"],
      ["lesson", "2026-12-17", [1, 1], "08:50"],
    ]);
  });
});
