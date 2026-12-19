/**
 * Classes and courses (`class-roster`), unit by unit: school years, classes and
 * their rosters, the directory checklist, and courses with their config
 * sheets.
 *
 * No browser, no login, no server: every database lives in a temporary
 * directory created and removed by the check that uses it, and the directory
 * is a list of people built here. The same behaviour against a running
 * instance is `test/exam.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";

import {
  addToRoster,
  ConflictError,
  createClass,
  createCourse,
  copyCourse,
  courseLessonCells,
  courseLessons,
  createYear,
  closeYear,
  currentYear,
  defaultWeights,
  deleteClass,
  deleteCourse,
  deleteYear,
  getClass,
  getCourse,
  InvalidInputError,
  lessonTeacherChoices,
  listClasses,
  NotFoundError,
  refreshNames,
  removeFromRoster,
  removableLessons,
  removeTeacher,
  renameClass,
  renameYear,
  setCourseLesson,
  setCourseLessons,
  setCurrentYear,
  updateCourse,
  withMine,
  withMineCells,
} from "../exam/classes.js";
import { createColumn, setResult, setSemesterGrade } from "../exam/gradebook.js";
import { DatabaseSync } from "node:sqlite";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { parsePeriods } from "../exam/client/periods.js";
import { enterTeacher } from "./exam-fixtures.js";
import { classCandidates, directoryClassNames, isKnownTeacher, searchPeople } from "../exam/roster-source.js";

const temporaryDirs = [];
const openDatabases = [];

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function freshDatabase() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-classes-"));
  temporaryDirs.push(dir);
  const { db } = openDatabase(path.join(dir, "exam.sqlite"));
  openDatabases.push(db);
  return db;
}

const year2026 = { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" };
const year2027 = { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-06-30" };

function person(username, roles, firstName = `Given-${username}`, lastName = `Family-${username}`) {
  return { username, firstName, lastName, roles: Object.fromEntries(roles.map((role) => [role, true])) };
}

/** The roster's usernames, those still attending only unless `all`. */
function usernames(db, classId, all = false) {
  return getClass(db, classId)
    .roster.filter((entry) => all || !entry.leftAt)
    .map((entry) => entry.username)
    .sort();
}

describe("school years", () => {
  test("the first year becomes current, a later one is created in advance and made current explicitly", () => {
    const db = freshDatabase();
    const first = createYear(db, year2026);
    assert.equal(first.current, true);
    const next = createYear(db, year2027);
    assert.equal(next.current, false, "a year created in advance is not current");
    assert.equal(currentYear(db).name, "2026/27");

    setCurrentYear(db, next.id);
    assert.equal(currentYear(db).name, "2027/28");
    const current = db.prepare("SELECT COUNT(*) AS n FROM school_year WHERE is_current = 1").get().n;
    assert.equal(current, 1, "exactly one year is current");
  });

  test("a year is named by its two calendar years and its dates are in order", () => {
    const db = freshDatabase();
    for (const name of ["2026", "2026/28", "26/27", "2026-27", ""]) {
      assert.throws(() => createYear(db, { ...year2026, name }), InvalidInputError, `"${name}" is refused`);
    }
    assert.throws(() => createYear(db, { ...year2026, summerStartsOn: "2026-09-01" }), InvalidInputError);
    assert.throws(() => createYear(db, { ...year2026, endsOn: "2027-02-01" }), InvalidInputError);
    assert.throws(() => createYear(db, { ...year2026, startsOn: "7.9.2026" }), InvalidInputError);
    assert.equal(createYear(db, { ...year2026, name: "2099/00" }).name, "2099/00", "a century turn counts on");
  });

  test("a year exists once", () => {
    const db = freshDatabase();
    createYear(db, year2026);
    assert.throws(() => createYear(db, year2026), ConflictError);
  });

  test("making a year current that does not exist changes nothing", () => {
    const db = freshDatabase();
    createYear(db, year2026);
    assert.throws(() => setCurrentYear(db, 99), NotFoundError);
    assert.equal(currentYear(db).name, "2026/27");
  });
});

describe("rosters", () => {
  test("a 5th-year class with former students: the checklist shows all, the roster holds the ticked", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const directory = [
      ...Array.from({ length: 70 }, (_, i) => person(`s${String(i).padStart(2, "0")}`, ["student", "5ahif"])),
      person("teach", ["teacher", "5ahif"]),
      person("other", ["student", "5bhif"]),
    ];
    const checklist = classCandidates(directory, "5ahif");
    assert.equal(checklist.ready, true);
    assert.equal(checklist.candidates.length, 70, "every member of the unit, and no teacher");
    assert.ok(!checklist.candidates.some((candidate) => candidate.username === "teach"));

    const ticked = checklist.candidates.slice(0, 25);
    const klass = createClass(db, year.id, { name: "5AHIF", students: ticked });
    assert.equal(klass.name, "5ahif", "stored lowercased, the way the directory holds it");
    assert.deepEqual(usernames(db, klass.id), ticked.map((p) => p.username).sort());
    assert.equal(listClasses(db, year.id)[0].students, 25);
  });

  test("a class is created with nobody on it unless someone is ticked", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4bhif" });
    assert.deepEqual(klass.roster, []);
  });

  test("a class exists once per school year, and again in the next", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const next = createYear(db, year2027);
    createClass(db, year.id, { name: "4BHIF" });
    assert.throws(() => createClass(db, year.id, { name: "4bhif" }), ConflictError);
    assert.equal(createClass(db, next.id, { name: "4bhif" }).yearId, next.id);
  });

  test("a class name is letters and digits", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    for (const name of ["", "4 bhif", "<b>", "../x"]) {
      assert.throws(() => createClass(db, year.id, { name }), InvalidInputError, `"${name}" is refused`);
    }
  });

  test("the directory changing later does not change a roster, and a name refresh changes names only", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const directory = [person("anna", ["student", "3ahif"]), person("bert", ["student", "3ahif"])];
    const klass = createClass(db, year.id, { name: "3ahif", students: classCandidates(directory, "3ahif").candidates });

    const later = [
      person("anna", ["student", "3bhif"], "Anna", "Married-Name"),
      person("cleo", ["student", "3ahif"]),
    ];
    assert.equal(refreshNames(db, klass.id, later), 1, "only anna is known to the directory now");
    assert.deepEqual(usernames(db, klass.id), ["anna", "bert"], "cleo is not added, bert is not removed, anna stays");
    const anna = getClass(db, klass.id).roster.find((entry) => entry.username === "anna");
    assert.equal(anna.familyName, "Married-Name");
    const bert = getClass(db, klass.id).roster.find((entry) => entry.username === "bert");
    assert.equal(bert.familyName, "Family-bert", "a person the directory no longer lists keeps their names");
  });

  test("a student changing class mid-year: marked as left in one, on the other from then on", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const a = createClass(db, year.id, { name: "3ahif", students: [{ username: "Dora" }] });
    const b = createClass(db, year.id, { name: "3bhif" });

    removeFromRoster(db, a.id, "dora");
    addToRoster(db, b.id, { username: "dora" });

    const left = getClass(db, a.id).roster;
    assert.equal(left.length, 1, "the entry is kept");
    assert.equal(left[0].username, "dora");
    assert.ok(left[0].leftAt, "and marked as left");
    assert.deepEqual(usernames(db, a.id), []);
    assert.deepEqual(usernames(db, b.id), ["dora"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM student WHERE username = 'dora'").get().n, 1, "one person");
  });

  test("coming back clears the mark, and twice on the roster is refused", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "2ahif", students: [{ username: "emil" }] });
    assert.throws(() => addToRoster(db, klass.id, { username: "EMIL" }), ConflictError);
    removeFromRoster(db, klass.id, "emil");
    assert.throws(() => removeFromRoster(db, klass.id, "emil"), NotFoundError, "only someone attending can leave");
    addToRoster(db, klass.id, { username: "emil" });
    assert.deepEqual(usernames(db, klass.id), ["emil"]);
    assert.equal(getClass(db, klass.id).roster.length, 1);
  });

  test("a username the directory does not know is added as it is", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "1ahif" });
    const roster = addToRoster(db, klass.id, { username: "  NewKid " });
    assert.deepEqual(roster.map((entry) => [entry.username, entry.givenName, entry.familyName]), [["newkid", null, null]]);
    assert.throws(() => addToRoster(db, klass.id, { username: "" }), InvalidInputError);
    assert.throws(() => addToRoster(db, klass.id, { username: "two words" }), InvalidInputError);
  });
});

describe("the directory checklist", () => {
  const directory = [
    person("zoe", ["student", "4bhif"], "Zoë", "Ärger"),
    person("adam", ["student", "4bhif"], "Adam", "Zimmer"),
    person("boss", ["admin", "4bhif"]),
    person("teach", ["teacher", "4ahif"]),
    person("mia", ["student", "5ahif", "htl", "examparticipant"], "Mia", "Berger"),
  ];

  test("offers the class's members by name, never a teacher or admin", () => {
    const { candidates } = classCandidates(directory, "4bhif");
    assert.deepEqual(candidates.map((c) => c.username), ["zoe", "adam"], "Ärger sorts beside A, before Zimmer");
    assert.deepEqual(Object.keys(candidates[0]).sort(), ["familyName", "givenName", "username"], "no roles leave");
    assert.ok(isKnownTeacher(directory, "Teach"));
    assert.ok(isKnownTeacher(directory, "boss"));
    assert.ok(!isKnownTeacher(directory, "zoe"));
    assert.ok(!isKnownTeacher(directory, "nobody"));
  });

  test("lists the role values that name a class", () => {
    assert.deepEqual(directoryClassNames(directory).classes, ["4ahif", "4bhif", "5ahif"]);
  });

  test("searches the whole directory by name or username, without teachers, from two characters", () => {
    assert.deepEqual(searchPeople(directory, "BER").people.map((p) => p.username), ["mia"]);
    assert.deepEqual(searchPeople(directory, "a").people, []);
    assert.deepEqual(searchPeople(directory, "teach").people, []);
  });

  test("says so when the directory holds nothing yet", () => {
    assert.deepEqual(classCandidates(null, "4bhif"), { ready: false });
    assert.deepEqual(directoryClassNames(null), { ready: false });
    assert.deepEqual(searchPeople(null, "zoe"), { ready: false });
  });
});

describe("courses", () => {
  test("a course is class × subject × year, once, however it is capitalized", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4bhif" });
    const course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    assert.equal(course.language, "en");
    assert.equal(course.className, "4bhif");
    assert.equal(course.year.name, "2026/27");
    assert.deepEqual(course.weights, defaultWeights, "a new course starts with equal weights");
    assert.deepEqual(
      course.weights,
      { onlineTests: 20, manualTests: 20, shortTests: 20, presentations: 0, projects: 0, participation: 20, homework: 20 },
      "20 % for each of five categories, presentations and projects at 0 %"
    );
    assert.throws(() => createCourse(db, klass.id, { subject: "WMC" }), ConflictError);
    assert.throws(() => createCourse(db, klass.id, { subject: " wmc " }), ConflictError);
    const other = createClass(db, year.id, { name: "4ahif" });
    assert.equal(createCourse(db, other.id, { subject: "WMC" }).language, "de", "another class has its own");
  });

  test("a course needs a subject and a known language", () => {
    const db = freshDatabase();
    const klass = createClass(db, createYear(db, year2026).id, { name: "4bhif" });
    assert.throws(() => createCourse(db, klass.id, { subject: "  " }), InvalidInputError);
    assert.throws(() => createCourse(db, klass.id, { subject: "WMC", language: "fr" }), InvalidInputError);
    assert.throws(() => createCourse(db, 99, { subject: "WMC" }), NotFoundError);
  });

  test("the config sheet's weights are whole percentages that make 100", () => {
    const db = freshDatabase();
    const klass = createClass(db, createYear(db, year2026).id, { name: "4bhif" });
    const course = createCourse(db, klass.id, { subject: "POSE" });
    const weights = { onlineTests: 40, manualTests: 40, shortTests: 0, presentations: 0, projects: 0, participation: 10, homework: 10 };
    assert.deepEqual(updateCourse(db, course.id, { weights }).weights, weights);
    for (const bad of [
      { ...weights, homework: 11 },
      { ...weights, homework: 9.5, participation: 10.5 },
      { ...weights, homework: -10, participation: 30 },
      { onlineTests: 100 },
      { onlineTests: 40, manualTests: 40, participation: 10, homework: 10 },
      { onlineTests: 40, manualTests: 40, shortTests: 0, participation: 10, homework: 10 },
      { onlineTests: 40, manualTests: 40, shortTests: 0, presentations: 0, participation: 10, homework: 10 },
      { ...weights, shortTests: 10 },
      { ...weights, presentations: 10 },
      { ...weights, bonus: 0 },
      [40, 40, 10, 10],
    ]) {
      assert.throws(() => updateCourse(db, course.id, { weights: bad }), InvalidInputError, JSON.stringify(bad));
    }
    assert.deepEqual(updateCourse(db, course.id, { language: "en" }).weights, weights, "a language change keeps them");
  });
});

describe("a course's lessons", () => {
  const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,5=11:50-12:40,16=21:25-22:10");
  const people = [person("amaier", ["teacher"], "Anna", "Maier"), person("tdent", ["teacher"], "Tina", "Dent")];

  function withCourse() {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4bhif" });
    for (const username of ["amaier", "mhuber"]) enterTeacher(db, klass.id, username);
    const course = createCourse(db, klass.id, { subject: "WMC" });
    // A lesson: [weekday, period, label, teachers]; the caller `amaier` unless `caller` says otherwise.
    const lesson = ([weekday, period, label, teachers]) => ({ weekday, period, label, ...(teachers ? { teachers } : {}) });
    const set = (lessons, { caller = "amaier", configured = periods, courseId = course.id } = {}) => setCourseLessons(db, courseId, lessons.map(lesson), configured, { caller });
    const one = ([weekday, period, label, teachers], { caller = "amaier" } = {}) => setCourseLesson(db, course.id, weekday, period, teachers === null ? null : { label, teachers }, periods, { caller });
    const shown = (configured = periods, courseId = course.id) =>
      courseLessonCells(db, courseId, configured, people).map((cell) => `${cell.weekday}/${cell.period} ${cell.teachers.map((teacher) => teacher.username).join("+")} ${cell.title}`);
    return { db, year, klass, course, set, one, shown };
  }

  test("a course's lessons are replaced as a whole, each once with its teachers, and count as each teacher's own", () => {
    const { db, course, set, shown } = withCourse();
    assert.deepEqual(shown(), [], "a course starts without lessons");
    set([[1, 3], [1, 2, null, ["mhuber", "amaier", "AMaier"]], [2, 5, null, ["mhuber"]]]);
    assert.deepEqual(shown(), ["1/2 amaier+mhuber WMC", "1/3 amaier WMC", "2/5 mhuber WMC"], "two teachers share one lesson; a colleague's is entered for them");
    const flat = courseLessons(db, course.id, periods, people).map((lesson) => `${lesson.weekday}/${lesson.period} ${lesson.username}`);
    assert.deepEqual(flat, ["1/2 amaier", "1/2 mhuber", "1/3 amaier", "2/5 mhuber"], "read per teacher");
    assert.deepEqual(
      withMine(courseLessons(db, course.id, periods, people), "mhuber").filter((lesson) => lesson.mine).map((lesson) => `${lesson.weekday}/${lesson.period}`),
      ["1/2", "2/5"]
    );
    const [first] = withMineCells(courseLessonCells(db, course.id, periods, people), "amaier");
    assert.deepEqual(first, { weekday: 1, period: 2, label: null, title: "WMC", teachers: [{ username: "amaier", name: "Maier Anna" }, { username: "mhuber", name: "mhuber" }], mine: true });
    // Without teachers a stored lesson keeps its own, a new one gets the caller.
    set([[1, 2], [4, 5]]);
    assert.deepEqual(shown(), ["1/2 amaier+mhuber WMC", "4/5 amaier WMC"], "a lesson left out is removed, whoever taught it");
    set([[2, 1]], { caller: "mhuber" });
    assert.deepEqual(shown(), ["2/1 mhuber WMC"]);
    set([]);
    assert.deepEqual(shown(), []);
    assert.equal("lessons" in getCourse(db, course.id), false, "read only where the periods are given");
  });

  test("one lesson is set, changed by a colleague and removed on its own", () => {
    const { db, course, one, shown } = withCourse();
    one([2, 5, null, ["mhuber"]]);
    one([1, 2, "POSE", ["amaier"]]);
    one([2, 5, null, ["amaier", "mhuber"]], { caller: "amaier" });
    assert.deepEqual(shown(), ["1/2 amaier POSE", "2/5 amaier+mhuber WMC"]);
    one([1, 2, null, null]);
    assert.deepEqual(shown(), ["2/5 amaier+mhuber WMC"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_lesson_teacher WHERE course_id = ?").get(course.id).n, 2, "its teachers went with it");
  });

  test("a lesson has one display name for all its teachers, changes the name only, and an empty one is none", () => {
    const { db, course, one, shown } = withCourse();
    one([2, 1, " POSE ", ["amaier", "mhuber"]]);
    one([1, 2, "   ", ["amaier"]]);
    assert.deepEqual(shown(), ["1/2 amaier WMC", "2/1 amaier+mhuber POSE"]);
    one([2, 1, "SYP", ["amaier", "mhuber"]], { caller: "mhuber" });
    assert.deepEqual(shown(), ["1/2 amaier WMC", "2/1 amaier+mhuber SYP"], "no second name");
    one([2, 1, "", ["amaier", "mhuber"]]);
    assert.equal(db.prepare("SELECT label FROM course_lesson WHERE weekday = 2").get().label, null);
    updateCourse(db, course.id, { subject: "WMC2" });
    assert.deepEqual(shown(), ["1/2 amaier WMC2", "2/1 amaier+mhuber WMC2"]);
  });

  test("an admin not entered in the class enters lessons for its teachers, never for themselves", () => {
    const { set, one, shown } = withCourse();
    set([[1, 1, null, ["amaier"]], [1, 5, null, ["amaier", "mhuber"]]], { caller: "boss" });
    assert.deepEqual(shown(), ["1/1 amaier WMC", "1/5 amaier+mhuber WMC"]);
    const teachers = (error) => error instanceof InvalidInputError && error.key === "exam.errors.classes.lessonTeachers";
    const outside = (error) => error instanceof InvalidInputError && error.key === "exam.errors.classes.lessonTeacherNotInClass" && error.params.username === "boss";
    assert.throws(() => set([[1, 1], [3, 3]], { caller: "boss" }), (error) => teachers(error) && error.params.weekday === "3" && error.params.period === "3", "a new lesson without teachers, naming it");
    assert.throws(() => one([3, 3, null, ["boss"]], { caller: "boss" }), outside);
    assert.deepEqual(shown(), ["1/1 amaier WMC", "1/5 amaier+mhuber WMC"], "nothing changed");
  });

  test("a teacher outside the class, an empty list of teachers, a Saturday, an unknown period, a long name and a malformed list are refused, and nothing changes", () => {
    const { db, course, set, one, shown } = withCourse();
    set([[1, 2]]);
    const refused = (key, lessons, configured = periods) =>
      assert.throws(() => setCourseLessons(db, course.id, lessons, configured, { caller: "amaier" }), (error) => error instanceof InvalidInputError && error.key === `exam.errors.classes.${key}`, key);
    refused("lessonTeacherNotInClass", [{ weekday: 1, period: 2, teachers: ["amaier", "tdent"] }]);
    refused("lessonTeachers", [{ weekday: 1, period: 2, teachers: [] }]);
    refused("lessonTeachers", [{ weekday: 1, period: 2, teachers: ["  "] }]);
    refused("lessonTeachers", [{ weekday: 1, period: 2, teachers: "amaier" }]);
    refused("lessonWeekday", [{ weekday: 1, period: 3 }, { weekday: 6, period: 2 }]);
    refused("lessonWeekday", [{ weekday: "1", period: 2 }]);
    refused("lessonWeekday", [null]);
    refused("lessonPeriod", [{ weekday: 1, period: 4 }]);
    refused("lessonPeriod", [{ weekday: 1 }]);
    refused("lessonLabel", [{ weekday: 1, period: 2, label: "x".repeat(41) }]);
    refused("lessonLabel", [{ weekday: 1, period: 2, label: 7 }]);
    refused("lessonList", undefined);
    refused("lessonList", { weekday: 1, period: 2 });
    refused("lessonsWithoutPeriods", [{ weekday: 1, period: 2 }], []);
    assert.throws(() => one([1, 2, null, []]), (error) => error.key === "exam.errors.classes.lessonTeachers");
    assert.deepEqual(shown(), ["1/2 amaier WMC"]);
    set([[1, 2, "x".repeat(40)]]);
    assert.deepEqual(shown([]), [], "without periods none are shown");
  });

  test("a teacher no longer entered in the class stays on a lesson until it changes, and may be kept, not added", () => {
    const { db, klass, course, one, shown } = withCourse();
    // As stored before this change: an admin's lesson in a class they are not entered in.
    db.prepare("INSERT INTO course_lesson (course_id, weekday, period) VALUES (?, 1, 1)").run(course.id);
    db.prepare("INSERT INTO course_lesson_teacher (course_id, weekday, period, username) VALUES (?, 1, 1, 'boss')").run(course.id);
    one([1, 1, "1POSEVS", ["boss"]], { caller: "boss" });
    assert.deepEqual(shown(), ["1/1 boss 1POSEVS"], "saved unchanged");
    assert.throws(() => one([2, 1, null, ["boss"]]), (error) => error.key === "exam.errors.classes.lessonTeacherNotInClass", "not for another lesson");
    one([1, 1, "1POSEVS", ["amaier"]]);
    assert.throws(() => one([1, 1, "1POSEVS", ["amaier", "boss"]]), (error) => error.key === "exam.errors.classes.lessonTeacherNotInClass", "once taken off, gone");
    assert.deepEqual(lessonTeacherChoices(db, klass.id, people), [{ username: "amaier", name: "Maier Anna" }, { username: "mhuber", name: "mhuber" }]);
  });

  test("a lesson in a period no longer configured is left out, survives a change, and is back with its period", () => {
    const { set, shown } = withCourse();
    set([[1, 2], [1, 16]]);
    const without = periods.filter((period) => period.n !== 16);
    assert.deepEqual(shown(without), ["1/2 amaier WMC"]);
    set([[3, 3]], { configured: without });
    assert.deepEqual(shown(), ["1/16 amaier WMC", "3/3 amaier WMC"]);
  });

  test("they go with their course, a copied course has none, and a teacher who leaves the class leaves its lessons", () => {
    const { db, klass, course, set, shown } = withCourse();
    set([[1, 2, "POSE", ["amaier", "mhuber"]], [2, 5, null, ["mhuber"]]]);
    const other = createClass(db, klass.yearId, { name: "4ahif" });
    enterTeacher(db, other.id, "mhuber");
    const elsewhere = createCourse(db, other.id, { subject: "WMC" });
    set([[5, 1]], { caller: "mhuber", courseId: elsewhere.id });
    const next = createYear(db, year2027);
    const copy = copyCourse(db, course.id, createClass(db, next.id, { name: "5bhif" }).id);
    assert.deepEqual(shown(periods, copy.id), []);
    assert.deepEqual(removableLessons(db, klass.id, "mhuber").map((row) => `${row.weekday}/${row.period} ${row.label} ${row.empties}`).sort(), ["1/2 POSE false", "2/5 null true"]);
    removeTeacher(db, klass.id, "mhuber");
    assert.deepEqual(shown(), ["1/2 amaier POSE"], "taken off the shared lesson; the one left without a teacher went");
    assert.deepEqual(shown(periods, elsewhere.id), ["5/1 mhuber WMC"], "another class's stay");
    deleteCourse(db, course.id);
    assert.deepEqual(db.prepare("SELECT username FROM course_lesson_teacher").all().map((row) => row.username), ["mhuber"]);
  });

  test("in a closed year they are shown and refused, and removing a teacher leaves them", () => {
    const { db, year, klass, course, set, one, shown } = withCourse();
    set([[2, 5, null, ["mhuber"]]]);
    setCurrentYear(db, createYear(db, year2027).id);
    closeYear(db, year.id, "2027-08-01");
    const closed = (error) => error instanceof ConflictError && error.key === "exam.errors.years.closed";
    assert.throws(() => set([[1, 2]]), closed);
    assert.throws(() => set([]), closed, "an empty list too");
    assert.throws(() => one([2, 5, null, null]), closed, "one lesson too");
    assert.deepEqual(removeTeacher(db, klass.id, "mhuber").map((entry) => entry.username), ["amaier"], "the teachers' list may still change");
    assert.deepEqual(shown(), ["2/5 mhuber WMC"], "the year's record does not");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_lesson WHERE course_id = ?").get(course.id).n, 1);
  });
});

describe("migration 050: a lesson and its teachers", () => {
  test("lessons stored per teacher become one per cell with all teachers and a merged name, a closed year's included", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-050-"));
    temporaryDirs.push(dir);
    const dbPath = path.join(dir, "at-049.sqlite");
    const old = new DatabaseSync(dbPath);
    openDatabases.push(old);
    old.exec("PRAGMA foreign_keys = ON");
    migrate(old, dbPath, readMigrations().slice(0, 49));
    const closed = createYear(old, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-03" });
    const open = createYear(old, year2026);
    const course = createCourse(old, createClass(old, open.id, { name: "4bhif" }).id, { subject: "WMC" });
    const before = createCourse(old, createClass(old, closed.id, { name: "3bhif" }).id, { subject: "WMC" });
    const row = old.prepare("INSERT INTO course_lesson (course_id, username, weekday, period, label) VALUES (?, ?, ?, ?, ?)");
    row.run(course.id, "mhuber", 2, 1, "SYP");
    row.run(course.id, "amaier", 2, 1, "POSE");
    row.run(course.id, "zorn", 2, 1, "POSE");
    row.run(course.id, "mhuber", 3, 2, "y".repeat(25));
    row.run(course.id, "amaier", 3, 2, "x".repeat(25));
    row.run(course.id, "amaier", 1, 5, null);
    row.run(course.id, "mhuber", 4, 4, null);
    row.run(course.id, "amaier", 4, 4, "DBI");
    row.run(before.id, "amaier", 5, 3, "POSE");
    setCurrentYear(old, open.id);
    closeYear(old, closed.id, "2026-08-01");

    assert.deepEqual(migrate(old, dbPath, readMigrations()), { from: 49, to: readMigrations().length });
    const cells = old.prepare("SELECT * FROM course_lesson ORDER BY course_id, weekday, period").all().map((cell) => [cell.course_id, cell.weekday, cell.period, cell.label]);
    assert.deepEqual(cells, [
      [course.id, 1, 5, null],
      [course.id, 2, 1, "POSE / SYP"],
      [course.id, 3, 2, "x".repeat(25)],
      [course.id, 4, 4, "DBI"],
      [before.id, 5, 3, "POSE"],
    ]);
    const teachers = old.prepare("SELECT course_id, weekday, period, username FROM course_lesson_teacher ORDER BY course_id, weekday, period, username").all().map((t) => `${t.course_id}:${t.weekday}/${t.period} ${t.username}`);
    assert.deepEqual(teachers, [
      `${course.id}:1/5 amaier`,
      `${course.id}:2/1 amaier`,
      `${course.id}:2/1 mhuber`,
      `${course.id}:2/1 zorn`,
      `${course.id}:3/2 amaier`,
      `${course.id}:3/2 mhuber`,
      `${course.id}:4/4 amaier`,
      `${course.id}:4/4 mhuber`,
      `${before.id}:5/3 amaier`,
    ]);
    assert.deepEqual(old.prepare("PRAGMA foreign_key_check").all(), []);
    // The closed year's triggers are back, on both tables.
    assert.throws(() => old.prepare("DELETE FROM course_lesson_teacher WHERE course_id = ?").run(before.id), /school year closed/);
    assert.throws(() => old.prepare("INSERT INTO course_lesson (course_id, weekday, period) VALUES (?, 1, 1)").run(before.id), /school year closed/);
    // A lesson's teachers go with it.
    old.prepare("DELETE FROM course_lesson WHERE course_id = ? AND weekday = 2").run(course.id);
    assert.equal(old.prepare("SELECT COUNT(*) AS n FROM course_lesson_teacher WHERE course_id = ? AND weekday = 2").get().n, 0);
  });
});

describe("renaming and deleting years, classes and courses", () => {
  test("a rename follows the rules of creation, and a duplicate is refused with the stored name kept", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const later = createYear(db, year2027);
    assert.throws(() => renameYear(db, later.id, { name: "2026/27" }), ConflictError);
    assert.throws(() => renameYear(db, later.id, { name: "2027/29" }), InvalidInputError);
    assert.equal(renameYear(db, later.id, { name: "2028/29" }).name, "2028/29");

    const a = createClass(db, year.id, { name: "4ahif" });
    createClass(db, year.id, { name: "4bhif" });
    assert.throws(() => renameClass(db, a.id, { name: "4BHIF" }), ConflictError);
    assert.equal(getClass(db, a.id).name, "4ahif", "kept");
    assert.equal(renameClass(db, a.id, { name: "4CHIF" }).name, "4chif");

    const wmc = createCourse(db, a.id, { subject: "WMx" });
    createCourse(db, a.id, { subject: "POSE" });
    assert.throws(() => updateCourse(db, wmc.id, { subject: "pose" }), ConflictError, "the same subject, however capitalized");
    assert.throws(() => updateCourse(db, wmc.id, { subject: " " }), InvalidInputError);
    const renamed = updateCourse(db, wmc.id, { subject: "WMC" });
    assert.deepEqual([renamed.subject, renamed.language, renamed.weights], ["WMC", "de", defaultWeights], "nothing else changes");
  });

  test("the current year and a year with classes are not deleted; an empty one is", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const later = createYear(db, year2027);
    assert.throws(() => deleteYear(db, year.id), (error) => error instanceof ConflictError && /current/.test(error.message));
    createClass(db, later.id, { name: "1ahif" });
    assert.throws(() => deleteYear(db, later.id), (error) => error instanceof ConflictError && /1 class\b/.test(error.message));
    const empty = createYear(db, { name: "2028/29", startsOn: "2028-09-04", summerStartsOn: "2029-02-12", endsOn: "2029-06-29" });
    deleteYear(db, empty.id);
    assert.throws(() => renameYear(db, empty.id, { name: "2030/31" }), NotFoundError);
  });

  test("a class with courses is not deleted; deleting one removes its roster and keeps its students", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    const course = createCourse(db, klass.id, { subject: "WMC" });
    assert.throws(() => deleteClass(db, klass.id), (error) => error instanceof ConflictError && /1 course\b/.test(error.message));
    deleteCourse(db, course.id);
    deleteClass(db, klass.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM roster_entry WHERE class_id = ?").get(klass.id).n, 0, "the roster went with it");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM student WHERE username IN ('anna', 'ben')").get().n, 2, "the students stay");
    assert.throws(() => getClass(db, klass.id), NotFoundError);
  });

  test("a course with a column, a result, a grade or a test is not deleted, and the refusal counts each", () => {
    const db = freshDatabase();
    const year = createYear(db, year2026);
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }] });
    const blocked = (course, pattern) =>
      assert.throws(() => deleteCourse(db, course.id), (error) => error instanceof ConflictError && pattern.test(error.message), String(pattern));

    const withColumn = createCourse(db, klass.id, { subject: "A" });
    createColumn(db, withColumn.id, { kind: "test", name: "Empty", date: "2026-10-01", maxPoints: 10 });
    blocked(withColumn, /columns 1, results 0, grades 0, tests 0/);

    const withResult = createCourse(db, klass.id, { subject: "B" });
    const column = createColumn(db, withResult.id, { kind: "test", name: "1st", date: "2026-10-01", maxPoints: 10 });
    setResult(db, column.id, "anna", { points: 5 });
    blocked(withResult, /columns 1, results 1/);

    const withGrade = createCourse(db, klass.id, { subject: "C" });
    setSemesterGrade(db, withGrade.id, "anna", "ws", { override: 2 });
    blocked(withGrade, /grades 1/);

    const withTest = createCourse(db, klass.id, { subject: "D" });
    const at = new Date().toISOString();
    db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'T', ?, ?)").run(withTest.id, at, at);
    blocked(withTest, /, tests 1/);

    const empty = createCourse(db, klass.id, { subject: "E" });
    deleteCourse(db, empty.id);
    assert.deepEqual(getClass(db, klass.id).courses.map((c) => c.subject), ["A", "B", "C", "D"]);
  });
});

describe("the classes migration", () => {
  test("the case-insensitive course index and the username index exist", () => {
    const db = freshDatabase();
    const indexes = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((row) => row.name);
    assert.ok(indexes.includes("course_class_subject_nocase"));
    assert.ok(indexes.includes("roster_entry_username"));
  });
});
