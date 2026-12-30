/**
 * The lesson log as the reader's guide (`reader-lesson-guide`,
 * `reader-topic-tabs`), unit by unit: whose courses lead whom, the material by
 * the blocks of the curriculum against the students' plan it is cut from,
 * where a page stands in it, and what a request may be told.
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
import { closeYear, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { parsePeriods, viennaInstant } from "../exam/client/periods.js";
import { setCurriculum } from "../exam/curriculum.js";
import { openDatabase } from "../exam/db.js";
import { setForecast } from "../exam/forecast.js";
import { createColumn } from "../exam/gradebook.js";
import { lessonGuideCourses } from "../exam/guide.js";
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
  http: "POSE/(07) HTTP/(01) Basics (PRES).md",
  kube: "WMC/(06) k8s/(01) Kubernetes (PRES).md",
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

/** Gives `course` a curriculum of `blocks` (`[title, semester, items]`), an item a path or a text, and with `lessons` a lesson plan of it (paths per lesson). */
function teachFrom(course, blocks, lessons = null) {
  const item = (value) => (value.endsWith(".md") ? { kind: "page", path: value, note: "Secret note" } : { kind: "text", text: value });
  const curriculum = setCurriculum(db, { name: `Curriculum of ${course.id}`, blocks: blocks.map(([title, semester, items]) => ({ title, grade: 4, semester, items: items.map(item) })) });
  updateCourse(db, course.id, { curriculumId: curriculum.id });
  if (lessons) {
    const plan = setForecast(db, { curriculumId: curriculum.id, name: "Plan", grade: 4 }, { lessonsPerWeek: 2, firstSemester: lessons.map((paths) => ({ entries: paths.map((path) => ({ path })) })), secondSemester: [] });
    updateCourse(db, course.id, { forecastId: plan.id });
  }
  return curriculum;
}
const itemIn = (curriculum, title, path) => curriculum.blocks.find((block) => block.title === title).items.find((item) => item.path === path).id;
const putItem = (course, date, period, itemId) => addEntry(db, course, periods, { date, period, itemId });

const guide = (course, query = {}, options = { who: people.student }) => call("get", `/my/guide?${new URLSearchParams({ course: String(course.id), ...query })}`, undefined, options);
const names = (list) => list.map((course) => `${course.subject} ${course.className}`);

describe("the courses that lead a reader", () => {
  test("a student's by the roster and a teacher's by the lessons they teach, only with a plan, the nearest lesson first", () => {
    const { wmc, pos, other } = school();
    assert.deepEqual(lessonGuideCourses(db, "anna", periods), [{ id: wmc.id, subject: "WMC", className: "4ahif", curriculum: false, family: "orange" }], "POS has no plan yet");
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

  test("each course says whether it teaches from a curriculum", () => {
    const { wmc, pos } = school();
    put(pos, "2026-12-18", 2, "x");
    teachFrom(wmc, [["Web", 1, [pages.queries]]]);
    assert.deepEqual(lessonGuideCourses(db, "anna", periods).map((course) => [course.subject, course.curriculum]), [["WMC", true], ["POS", false]]);
    db.prepare("DELETE FROM curriculum").run();
    assert.deepEqual(lessonGuideCourses(db, "anna", periods).map((course) => course.curriculum), [false, false], "one deleted since is none");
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

describe("the material by the blocks of the curriculum", () => {
  /** The tabs as `[number, title, [name kind first date, ...]]`, a planned page with a `?`. */
  const outline = ({ tabs }) => tabs.map((tab) => [tab.number, tab.title, tab.pages.map((page) => `${page.name} ${page.pageKind} ${page.lessons[0].date.slice(5)}${page.expected ? "?" : ""}`)]);

  test("blocks 1 and 3 are tabs 1 and 2; a block of two folders; what is in no block stands last without a number", async () => {
    const { wmc } = school();
    put(wmc, "2026-12-03", 1, pages.http);
    put(wmc, "2026-12-03", 1, pages.tools);
    teachFrom(wmc, [
      ["Web", 1, [pages.queries, pages.http]],
      ["Containers", 1, [pages.kube]],
      ["JPA", 1, [pages.panache, pages.exercise, pages.hidden]],
      ["Repetition", 2, []],
    ]);
    const { json } = await guide(wmc);
    assert.deepEqual(outline(json), [
      [1, "Web", ["Basics PRES 12-03", "Queries PRES 12-10"]],
      [2, "JPA", ["Panache PRES 12-15", "Solutions TECH 12-17", "Panache EXE 12-17"]],
      [null, null, ["Tools null 12-03", "Garden EXE 01-12"]],
    ]);
    assert.equal(json.current, 1, "today's third period names a page of JPA");
    assert.deepEqual(json.tabs[1].pages.map(({ href, number, expected }) => [href, number, expected]), [
      ["/md/WMC/(04)%20JPA/(05)%20Panache%20(PRES).md", "4.05", false],
      [null, null, false],
      ["/md/WMC/(04)%20JPA/(05)%20Panache%20(EXE).md", "4.05", false],
    ]);
    mock.timers.setTime(at("2026-12-15", "10:50").getTime());
    assert.equal((await guide(wmc)).json.current, 1, "Thursday's pages are of JPA too");
    mock.timers.setTime(at("2026-12-18", "10:00").getTime());
    assert.equal((await guide(wmc)).json.current, 2, "the next lesson with a page, past those with texts alone");
    mock.timers.setTime(at("2027-02-10", "10:00").getTime());
    assert.equal((await guide(wmc)).json.current, null);
  });

  test("the first semester's blocks come before the second's, and a block without a number is last", async () => {
    const { wmc } = school();
    teachFrom(wmc, [["Later", 2, [pages.queries]], ["Sooner", 1, [pages.panache]]]);
    assert.deepEqual(outline((await guide(wmc)).json).map(([number, title]) => [number, title]), [[1, "Sooner"], [2, "Later"], [null, null]]);
  });

  test("a page in two blocks follows its item; by hand, or from another curriculum's item, the first block that holds it", async () => {
    const { wmc, pos } = school();
    const blocks = [["Web", 1, [pages.http, pages.kube]], ["Repetition", 1, [pages.http, pages.kube]]];
    const own = teachFrom(wmc, blocks);
    const foreign = teachFrom(pos, blocks);
    db.prepare("DELETE FROM plan_entry WHERE course_id = ?").run(wmc.id);
    putItem(wmc, "2026-12-10", 1, itemIn(own, "Repetition", pages.http));
    putItem(wmc, "2026-12-15", 3, itemIn(foreign, "Repetition", pages.kube));
    assert.deepEqual(outline((await guide(wmc)).json), [[1, "Web", ["Kubernetes PRES 12-15"]], [2, "Repetition", ["Basics PRES 12-10"]]]);
    db.prepare("DELETE FROM plan_entry WHERE course_id = ?").run(wmc.id);
    put(wmc, "2026-12-10", 1, pages.http);
    assert.deepEqual(outline((await guide(wmc)).json), [[1, "Web", ["Basics PRES 12-10"]]]);
  });

  test("a page of two lessons stands once, at the first, and names both; a cancelled lesson names nothing", async () => {
    const { year, wmc } = school();
    put(wmc, "2026-12-17", 1, pages.queries);
    teachFrom(wmc, [["JPA", 1, [pages.queries, pages.panache]]]);
    const jpa = (await guide(wmc)).json.tabs[0];
    assert.deepEqual(jpa.pages.map((page) => [page.name, page.lessons.map((lesson) => lesson.date)]), [["Queries", ["2026-12-10", "2026-12-17"]], ["Panache", ["2026-12-15"]]]);
    assert.deepEqual(jpa.pages[1].lessons, [{ date: "2026-12-15", period: 3, start: "10:00", end: "10:50" }]);
    setTimeOff(db, resolveTarget(db, { yearId: year.id }), { from: "2026-12-15", to: "2026-12-15", off: true, kind: "free", label: "Trip" }, { scope: { all: true }, admin: true });
    assert.deepEqual((await guide(wmc)).json.tabs[0].pages.map((page) => page.name), ["Queries"]);
  });

  test("what only the lesson plan names comes after the lesson log's, in its order, and gives a block its tab", async () => {
    const { wmc } = school();
    teachFrom(wmc, [["JPA", 1, [pages.queries, pages.panache, pages.http]], ["Kubernetes", 1, [pages.kube]]], [[pages.queries], [pages.http], [pages.kube]]);
    const { json } = await guide(wmc);
    const [jpa, kubernetes] = json.tabs;
    assert.deepEqual(jpa.pages.map((page) => [page.name, page.expected]), [["Queries", false], ["Panache", false], ["Basics", true]]);
    assert.deepEqual([kubernetes.number, kubernetes.title, kubernetes.pages.map((page) => page.expected)], [2, "Kubernetes", [true]]);
    assert.ok(kubernetes.pages[0].lessons[0].date > jpa.pages[2].lessons[0].date);
    assert.ok(jpa.pages[2].lessons[0].date > "2026-12-15", "an open lesson ahead");
  });

  test("a course without a curriculum has no tab and still knows the page's place; with one the page names its tab and its number there", async () => {
    const { wmc } = school();
    const before = (await guide(wmc, { page: pages.exercise })).json;
    assert.deepEqual([before.tabs, before.current, before.page.tab, before.page.position], [[], null, null, null]);
    assert.equal(before.page.lesson.date, "2026-12-17");
    teachFrom(wmc, [["Web", 1, [pages.queries]], ["JPA", 1, [pages.panache, pages.exercise]]]);
    const after = (await guide(wmc, { page: pages.exercise })).json;
    assert.deepEqual([after.page.tab, after.page.position, after.page.lesson.date], [1, 2, "2026-12-17"]);
    assert.deepEqual((({ tab, position }) => [tab, position])((await guide(wmc, { page: pages.tools })).json.page), [null, null]);
  });

  test("a student is told the titles of the blocks with a shown page, and beyond them nothing the students' plan does not show", async () => {
    const { wmc } = school();
    const homework = createColumn(db, wmc.id, { kind: "homework", name: "HW 2", date: "2027-01-12" });
    db.prepare("INSERT INTO homework_handout (assessment_id, path, visible_from) VALUES (?, ?, '2026-12-15')").run(homework.id, pages.exercise);
    markLessonHeld(db, wmc, periods, { date: "2026-12-10", period: 1 }, { username: "tdent" });
    teachFrom(wmc, [["JPA", 1, [pages.queries, pages.tools, "Quiz on JPA"]], ["Secret block", 1, [pages.kube]], ["Late block", 2, ["Only a text"]]], [[pages.queries], [pages.http]]);
    const { json } = await guide(wmc, { page: pages.queries });
    const text = JSON.stringify(json);
    for (const hidden of ["Secret", "Late block", "Kubernetes", "Tools", "Quiz", "Only a text", "Curriculum of", "semester", "itemId", "source", "path", "held", "HW 2", "Repetition"]) {
      assert.ok(!text.includes(hidden), `the answer holds ${hidden}`);
    }
    assert.deepEqual([...new Set(json.tabs.flatMap((tab) => tab.pages).flatMap((page) => Object.keys(page)))].sort(), ["expected", "href", "lessons", "name", "number", "pageKind"]);

    // Against the plan's own fields: every page, link and date is one of the students' plan.
    const plan = (await call("get", `/my/courses/${wmc.id}/plan`, undefined, { who: people.student })).json;
    assert.ok(!/itemId|source/.test(JSON.stringify(plan)), "nor does the plan's own answer carry where a page comes from");
    const seen = new Set(
      plan.weeks.flatMap((week) => week.lessons).filter((lesson) => lesson && !lesson.cancelled).flatMap((lesson) => [...lesson.entries, ...lesson.forecast].filter((entry) => entry.kind === "page").map((entry) => [entry.name, entry.materialKind, entry.href, lesson.date, lesson.period].join("|")))
    );
    const told = new Set(json.tabs.flatMap((tab) => tab.pages).flatMap((page) => page.lessons.map((lesson) => [page.name, page.pageKind, page.href, lesson.date, lesson.period].join("|"))));
    assert.deepEqual([...told].sort(), [...seen].sort());
  });

  test("a teacher's links follow their own right to read, and are not told held either", async () => {
    const { wmc } = school();
    markLessonHeld(db, wmc, periods, { date: "2026-12-10", period: 1 }, { username: "tdent" });
    teachFrom(wmc, [["JPA", 1, [pages.hidden]]]);
    const { json } = await guide(wmc, {}, { who: people.teacher });
    assert.equal(json.tabs[0].pages[0].href, "/md/WMC/(04)%20JPA/(02)%20Solutions%20(TECH).md");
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
    assert.deepEqual(await placeOf(wmc, pages.tools), { lesson: null, before: null, after: null, other: { id: pos.id, subject: "POS", className: "4ahif", curriculum: false, family: "blue" }, tab: null, position: null });
    db.prepare("DELETE FROM plan_entry WHERE course_id = ?").run(pos.id);
    assert.equal((await placeOf(wmc, pages.tools)).other, null);
    assert.equal(await placeOf(wmc, pages.hidden), null);
    assert.equal(await placeOf(wmc, "constructor"), null);
  });
});
