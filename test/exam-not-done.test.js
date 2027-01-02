/**
 * What a course does not do, on purpose (`course-not-done`), without a
 * browser: the step that adds the mark to a database (migration 072) with
 * its triggers; who sets it and what is refused; one mark per page with one
 * Undo; and one school run through every reader of the two marks of a
 * course - the lesson plan that shows through, graded work, test slides,
 * the students' plan, the board of a class, the comparison of a takeover
 * and what is covered earlier.
 *
 * The school: `WMC` with `Docker` in 4 WS (two pages of the standard, of
 * which the line `Maier` leaves `Images` out, and the offer `Docker
 * Lernstrecke`), `Kubernetes` in 4 SS with six pages - two of them homework,
 * `Complex Deployment` a test slide - and `Security`. `4AHIF` and `4BHIF`
 * follow `Maier` and chose one lesson plan; the line `Gunter` uses every
 * page. The teacher `tdent` teaches `WMC` in `4BHIF`, `tother` in `4AHIF`.
 *
 * No browser, no login, no server: database and corpus are fixtures in
 * temporary directories (`planned-fixtures.js`), the routes run in this
 * process (`plan-routes.js`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, test } from "node:test";

import { refusalStatus } from "../exam/actions.js";
import { boardOf, heldUntil } from "../exam/class-board.js";
import { setLineItemUse } from "../exam/class-curriculum.js";
import { closeYear, cohortOf, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, coveredEarlier } from "../exam/competences.js";
import { courseScope } from "../exam/course-scope.js";
import { addBlock, addItems, createCurriculum, getCurriculum, setTestRequired } from "../exam/curriculum.js";
import { migrate, readMigrations } from "../exam/db.js";
import { createForecast, layForecast, setForecast } from "../exam/forecast.js";
import { missingAndCoverage } from "../exam/gradebook.js";
import { createLine, effectiveLineId, followLine } from "../exam/lines.js";
import { addEntry, createFromPanel, planOf, setEntryHeld, studentPlan, takeOver, usePlanPeriods } from "../exam/plan.js";
import "../exam/planned.js";
import { doneEarlierView, hasNotDone, notDone, notDoneRows, notDoneView, passedOver, rememberPlanned, setDoneEarlier, setNotDone, withMarksChange } from "../exam/planned-setup.js";
import { setProgramme } from "../exam/programmes.js";
import { correctHandout } from "../exam/references.js";
import { compareLine } from "../exam/takeover.js";
import { enterLessons, enterTeacher, tickItem } from "./exam-fixtures.js";
import { people, planRoutes } from "./plan-routes.js";
import { at, mondays, openPlanned, periods, pool, year2036 } from "./planned-fixtures.js";

const [first, second] = mondays;
const morning = at(first);
const docker = {
  intro: "TOPICS/WMC 4/(02) Docker/(01) Docker Intro (PRES).md",
  images: "TOPICS/WMC 4/(02) Docker/(03) Images (PRES).md",
  lernstrecke: "TOPICS/WMC 4/(02) Docker/(08) Docker Lernstrecke (TECH).md",
};
const k8s = {
  pods: "TOPICS/WMC 4/(03) Kubernetes/(01) Pods (PRES).md",
  homework: "TOPICS/WMC 4/(03) Kubernetes/(02) Deployments (HW).md",
  helm: "TOPICS/WMC 4/(03) Kubernetes/(04) Helm (PRES).md",
  deployments: "TOPICS/WMC 4/(03) Kubernetes/(05) Deployments (PRES).md",
  complex: "TOPICS/WMC 4/(03) Kubernetes/(06) Complex Deployment (PRES).md",
  exercise: "TOPICS/WMC 4/(03) Kubernetes/(07) Helm Übung (HW).md",
};
const security = { oidc: "TOPICS/WMC 4/(04) Security/(01) OIDC (PRES).md" };
const page = (corpusPath) => ({ kind: "page", path: corpusPath });
const admin = { admin: true, username: "admin", scope: { all: true, classIds: new Set() } };

let open;
let db;

beforeEach(async () => {
  usePlanPeriods(periods);
  open = await openPlanned();
  db = open.db;
  for (const file of [...Object.values(docker), ...Object.values(k8s), ...Object.values(security)]) open.write(file, "# Page\n\nSome work to do.\n");
  await open.rescan();
});

afterEach(() => {
  usePlanPeriods([]);
  open.close();
});

/** The refusal `run` throws: its key and its parameters, or null. */
function refusal(run) {
  try {
    run();
  } catch (error) {
    return { key: error.key ?? error.message, params: error.params };
  }
  return null;
}
const keyOf = (run) => refusal(run)?.key ?? null;

/** The school of the file's head, in 2036/37. `lessons` are the lessons of the lesson plan both classes chose, each a list of paths and texts. */
function school({ lessons = [] } = {}) {
  const year = createYear(db, year2036);
  setCurrentYear(db, year.id);
  const curriculum = createCurriculum(db, { name: "WMC" });
  const add = (semester, title, files) => {
    const id = addBlock(db, curriculum.id, { grade: 4, semester, title }).blocks.find((block) => block.title === title).id;
    addItems(db, id, { items: files.map(page) });
    return id;
  };
  const blocks = { docker: add(1, "Docker", [docker.intro, docker.images]), kubernetes: add(2, "Kubernetes", Object.values(k8s)), security: add(2, "Security", Object.values(security)) };
  addItems(db, blocks.docker, { items: [page(docker.lernstrecke)], offered: true });
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 3, 3] }] }, { username: "amaier" });
  const legal = addLegalCompetence(db, curriculum.id, { grade: 4, name: "Container" });
  const gunter = createLine(db, curriculum.id, { name: "Gunter" }, { username: "gunter" });
  const maier = createLine(db, curriculum.id, { name: "Maier", copyOf: gunter }, { username: "amaier" });
  setLineItemUse(db, maier, blocks.docker, [{ path: docker.images }], false, { username: "amaier" });
  const lp = createForecast(db, curriculum.id, { grade: 4, name: "WMC 4" }).id;
  const entry = (each) => (each.endsWith(".md") ? { path: each } : { text: each });
  if (lessons.length > 0) setForecast(db, { forecastId: lp }, { firstSemester: lessons.map((entries) => ({ entries: entries.map(entry) })), secondSemester: [] });
  const klass = (name, teacher) => {
    const made = createClass(db, year.id, { name, students: [{ username: "if150001", name: "Anna Aigner" }] });
    const created = createCourse(db, made.id, { subject: "WMC" });
    enterTeacher(db, made.id, teacher);
    enterLessons(db, created.id, teacher, [1, 4, 5].map((period) => ({ weekday: 1, period })), periods);
    updateCourse(db, created.id, { curriculumId: curriculum.id, forecastId: lp });
    const course = () => getCourse(db, created.id);
    const plan = (when = morning) => planOf(db, course(), periods, { at: when });
    const lesson = (date, period) => plan().weeks.flatMap((week) => week.lessons).find((candidate) => candidate?.date === date && candidate.period === period);
    const shown = (date, period) => (lesson(date, period).forecast ?? []).map((each) => each.name ?? each.text ?? each.planned?.title);
    const cohort = cohortOf(name.toLowerCase(), year);
    followLine(db, cohort, curriculum.id, maier, {}, { username: "amaier" });
    const skip = (files, done = true) => setNotDone(db, course(), { items: files.map((file) => ({ path: file })), done }, { username: teacher, at: morning });
    const earlier = (files, done = true) => setDoneEarlier(db, course(), { items: files.map((file) => ({ path: file })), done }, { username: teacher, at: morning });
    /** Holds `file` as held in the lesson of the first Monday's `period`. */
    const hold = (file, period = 5) => {
      const made = addEntry(db, course(), periods, { date: first, period, path: file });
      setEntryHeld(db, course(), periods, made.id, { held: true }, { username: teacher, at: morning });
      return made;
    };
    return { id: made.id, courseId: created.id, cohort, course, plan, lesson, shown, skip, earlier, hold };
  };
  const a = klass("4AHIF", "tother");
  const b = klass("4BHIF", "tdent");
  const itemOf = (file) => getCurriculum(db, curriculum.id).blocks.flatMap((block) => block.items).find((item) => item.path === file);
  const clock = () => "2037-03-10T10:00:00.000Z";
  /** The brick of `Kubernetes` on the board of a class by a day: what is held of it, and what is not done. */
  const brick = (of, date = "2037-03-10", block = blocks.kubernetes) => {
    const found = boardOf(db, { classId: of.id, date }, admin, { clock }).subjects.find((subject) => subject.curriculumId === curriculum.id).blocks.find((each) => each.id === block);
    return { held: found.held, notDone: found.notDone };
  };
  return { year, id: curriculum.id, blocks, programme, legal, gunter, maier, lp, a, b, itemOf, brick };
}

describe("the step that adds the mark of a course (migration 072)", () => {
  /** A database at the schema before, with a course of a curriculum and a page done earlier in it. */
  function before() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-not-done-"));
    const dbPath = path.join(dir, "old.sqlite");
    const old = new DatabaseSync(dbPath);
    old.exec("PRAGMA foreign_keys = ON");
    migrate(old, dbPath, readMigrations().slice(0, 71));
    const insert = (sql, ...params) => Number(old.prepare(sql).run(...params).lastInsertRowid);
    const year = insert("INSERT INTO school_year (name, starts_on, summer_starts_on, ends_on, is_current) VALUES ('2036/37', '2036-09-15', '2037-02-23', '2037-07-10', 1)");
    const klass = insert("INSERT INTO class (school_year_id, name) VALUES (?, '4bhif')", year);
    const wmc = insert("INSERT INTO curriculum (name) VALUES ('WMC')");
    const other = insert("INSERT INTO curriculum (name) VALUES ('DBI')");
    const block = insert("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, 4, 2, 0, 'Kubernetes')", wmc);
    for (const [position, file] of [k8s.pods, k8s.complex].entries()) insert("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, ?, 'page', ?)", block, position, file);
    const course = insert("INSERT INTO course (class_id, subject, curriculum_id) VALUES (?, 'WMC', ?)", klass, wmc);
    insert("INSERT INTO course_done_earlier (course_id, path, at) VALUES (?, ?, 'x')", course, k8s.pods);
    return { old, dbPath, ids: { year, klass, wmc, other, block, course }, close: () => (old.close(), fs.rmSync(dir, { recursive: true, force: true })) };
  }

  test("an updated database holds no row and answers what is held and what is done earlier as before", () => {
    const { old, dbPath, ids, close } = before();
    try {
      assert.equal(hasNotDone(old), false);
      const courses = [{ id: ids.course, year: { name: "2036/37" } }];
      const was = heldUntil(old, courses, "2037-03-10");
      assert.deepEqual([[...was.paths], [...was.notDone.paths]], [[k8s.pods], []], "before the step nothing is not done");
      const earlierWas = JSON.stringify(old.prepare("SELECT * FROM course_done_earlier").all());
      migrate(old, dbPath);
      assert.equal(hasNotDone(old), true);
      assert.equal(old.prepare("SELECT COUNT(*) AS n FROM course_not_done").get().n, 0, "it writes no row");
      assert.equal(JSON.stringify(old.prepare("SELECT * FROM course_done_earlier").all()), earlierWas);
      const now = heldUntil(old, courses, "2037-03-10");
      assert.deepEqual([[...now.paths], [...now.setups], [...now.notDone.paths], [...now.notDone.setups]], [[k8s.pods], [], [], []]);
      assert.deepEqual([notDone(old, ids.course).any, passedOver(old, ids.course).is({ path: k8s.pods }), passedOver(old, ids.course).is({ path: k8s.complex })], [false, true, false]);
    } finally {
      close();
    }
  });

  test("the table takes a page or an online test, each once per course; a closed year refuses, and another curriculum clears", () => {
    const { old, dbPath, ids, close } = before();
    try {
      migrate(old, dbPath);
      const mark = (file, setup = null) => old.prepare("INSERT INTO course_not_done (course_id, path, setup_id, at) VALUES (?, ?, ?, 'x')").run(ids.course, file, setup);
      mark(k8s.complex);
      mark(null, 7);
      assert.throws(() => mark(k8s.complex), /UNIQUE/);
      assert.throws(() => mark(null, 7), /UNIQUE/);
      assert.throws(() => mark(null, null), /CHECK/);
      assert.throws(() => mark(k8s.pods, 7), /CHECK/);
      assert.throws(() => mark(""), /CHECK/);
      // Another curriculum: what was not done of the old one says nothing of it. What is done earlier goes the same way (065).
      old.prepare("UPDATE course SET curriculum_id = ? WHERE id = ?").run(ids.other, ids.course);
      assert.equal(old.prepare("SELECT COUNT(*) AS n FROM course_not_done").get().n, 0);
      mark(k8s.complex);
      // A closed year: fixed.
      old.prepare("UPDATE school_year SET closed_at = '2037-08-01T00:00:00.000Z' WHERE id = ?").run(ids.year);
      assert.throws(() => mark(k8s.helm), /school year closed/);
      assert.throws(() => old.prepare("UPDATE course_not_done SET at = 'y'").run(), /school year closed/);
      assert.throws(() => old.prepare("DELETE FROM course_not_done").run(), /school year closed/);
      assert.equal(old.prepare("SELECT COUNT(*) AS n FROM course_not_done").get().n, 1);
    } finally {
      close();
    }
  });
});

describe("a course marks a page as not done, on purpose (course-not-done)", () => {
  test("the slower class leaves a deepening out: for this course alone, by its author, and the class goes on following its line", () => {
    const s = school();
    assert.deepEqual(s.b.skip([k8s.complex]), { pages: [k8s.complex], onlineTests: [] });
    assert.deepEqual(notDoneRows(db, s.b.courseId).map((row) => [row.path, row.by, row.at]), [[k8s.complex, "tdent", morning]]);
    assert.deepEqual(s.b.plan().notDone, { pages: [k8s.complex], onlineTests: [] }, "the lesson log says it");
    assert.deepEqual([s.a.plan().notDone, notDoneRows(db, s.a.courseId)], [{ pages: [], onlineTests: [] }, []], "the other class on the same line is unchanged");
    assert.equal(effectiveLineId(db, s.b.cohort, s.id), s.maier, "4BHIF follows Maier as before");
    assert.equal(JSON.stringify(getCurriculum(db, s.id)).includes("notDone"), false, "the curriculum knows nothing of it");
    // The line changes afterwards: its owner takes an offer of Docker, and both classes count it.
    const counts = (of) => courseScope(db, of.course()).paths.has(docker.lernstrecke);
    assert.deepEqual([counts(s.a), counts(s.b)], [false, false]);
    setLineItemUse(db, s.maier, s.blocks.docker, [{ path: docker.lernstrecke }], true, { username: "amaier" });
    assert.deepEqual([counts(s.a), counts(s.b)], [true, true], "a later change of the line reaches the class that marked");
    // Marked twice it is marked once; the same page in a second item shares the mark; taken away again.
    addItems(db, s.blocks.security, { items: [page(k8s.complex)] });
    s.b.skip([k8s.complex]);
    assert.equal(notDoneRows(db, s.b.courseId).length, 1);
    assert.deepEqual(s.b.skip([k8s.complex], false), { pages: [], onlineTests: [] });
  });

  test("one mark at a time: marking as not done takes done earlier away and the other way round, and one Undo takes both steps back", () => {
    const s = school();
    s.b.earlier([k8s.helm, k8s.pods]);
    const change = withMarksChange(db, s.b.courseId, () => s.b.skip([k8s.helm]));
    assert.deepEqual([notDoneView(db, s.b.course()).pages, doneEarlierView(db, s.b.course()).pages], [[k8s.helm], [k8s.pods]], "not done, and no longer done earlier");
    change.restore();
    assert.deepEqual([notDoneView(db, s.b.course()).pages, doneEarlierView(db, s.b.course()).pages], [[], [k8s.pods, k8s.helm]], "Undo makes it done earlier again");
    // The other way round.
    s.b.skip([k8s.complex, k8s.deployments]);
    const back = withMarksChange(db, s.b.courseId, () => s.b.earlier([k8s.complex]));
    assert.deepEqual([notDoneView(db, s.b.course()).pages, doneEarlierView(db, s.b.course()).pages], [[k8s.deployments], [k8s.pods, k8s.helm, k8s.complex]]);
    back.restore();
    assert.deepEqual([notDoneView(db, s.b.course()).pages, doneEarlierView(db, s.b.course()).pages], [[k8s.deployments, k8s.complex], [k8s.pods, k8s.helm]]);
    // A whole block done earlier takes the mark from its pages, too.
    setDoneEarlier(db, s.b.course(), { blockId: s.blocks.kubernetes, done: true }, { username: "tdent" });
    assert.deepEqual(notDoneView(db, s.b.course()).pages, []);
    // Nothing changed: nothing to undo; changed again since: refused.
    assert.equal(withMarksChange(db, s.b.courseId, () => s.b.earlier([k8s.pods])).restore, null);
    const again = withMarksChange(db, s.b.courseId, () => s.b.skip([k8s.pods]));
    s.b.earlier([k8s.pods]);
    assert.equal(keyOf(again.restore), "exam.errors.undo.changed");
  });

  test("refused, all or nothing: graded work created already, a page the line leaves out, an offer it does not take, what is no page of the course's blocks, a block, no yes or no", async () => {
    const s = school();
    rememberPlanned(db, s.b.courseId, { path: k8s.homework, state: "created", kind: "homework" });
    assert.deepEqual(refusal(() => s.b.skip([k8s.pods, k8s.homework])), { key: "exam.errors.notDone.created", params: { title: "Deployments" } }, "it says that the homework exists");
    assert.deepEqual(refusal(() => s.b.skip([k8s.pods, docker.images])), { key: "exam.errors.pageOffers.left", params: { page: "Images", title: "Docker" } }, "the line does not use the page");
    assert.deepEqual(refusal(() => s.b.skip([docker.lernstrecke])), { key: "exam.errors.pageOffers.notTaken", params: { page: "Docker Lernstrecke", title: "Docker" } });
    assert.equal(keyOf(() => s.b.skip(["nowhere.md"])), "exam.errors.notDone.noItem");
    assert.equal(keyOf(() => setNotDone(db, s.b.course(), { items: [{ setupId: 999 }], done: true })), "exam.errors.notDone.noItem");
    assert.equal(keyOf(() => setNotDone(db, s.b.course(), { items: [], done: true })), "exam.errors.notDone.what");
    assert.equal(keyOf(() => setNotDone(db, s.b.course(), { blockId: s.blocks.kubernetes, done: true })), "exam.errors.notDone.what", "it takes no block");
    assert.equal(keyOf(() => setNotDone(db, s.b.course(), { items: [{ path: k8s.pods }] })), "exam.errors.notDone.done");
    assert.equal(notDoneRows(db, s.b.courseId).length, 0, "all or nothing");
    // A block the course is not shown: a page of another grade.
    const later = addBlock(db, s.id, { grade: 5, semester: 1, title: "Cloud" }).blocks.find((block) => block.title === "Cloud").id;
    open.write("TOPICS/WMC 5/(01) Cloud/(01) Cloud (PRES).md", "# Page\n");
    await open.rescan();
    addItems(db, later, { items: [page("TOPICS/WMC 5/(01) Cloud/(01) Cloud (PRES).md")] });
    assert.equal(keyOf(() => s.b.skip(["TOPICS/WMC 5/(01) Cloud/(01) Cloud (PRES).md"])), "exam.errors.notDone.noItem");
    // A course without a curriculum.
    const bare = createCourse(db, s.b.id, { subject: "POSE" });
    assert.equal(keyOf(() => setNotDone(db, { id: bare.id, year: { closed: false }, curriculumId: null }, { items: [{ path: k8s.pods }], done: true })), "exam.errors.notDone.noCurriculum");
    // A mark from before the line left the page out can still be taken away.
    s.b.skip([docker.intro]);
    setLineItemUse(db, s.maier, s.blocks.docker, [{ path: docker.intro }], false, { username: "amaier" });
    assert.deepEqual(s.b.skip([docker.intro], false), { pages: [], onlineTests: [] });
  });

  test("a closed year fixes the marks; another curriculum clears them; a corrected path is followed; next year's course starts with none", async () => {
    const s = school();
    s.b.skip([k8s.complex, k8s.pods]);
    // A corrected path: the mark follows the page.
    const moved = "TOPICS/WMC 4/(05) Cluster/(06) Complex Deployment (PRES).md";
    open.write(moved, "# Page\n");
    open.remove(k8s.complex);
    await open.rescan();
    correctHandout(db, { all: true }, { kind: "curriculum", id: s.id, from: k8s.complex, to: moved });
    assert.deepEqual(notDoneView(db, s.b.course()).pages.toSorted(), [k8s.pods, moved].toSorted());
    // A course of the same curriculum, such as next year's, starts with nothing marked.
    const next = createCourse(db, createClass(db, s.year.id, { name: "4CHIF" }).id, { subject: "WMC" });
    updateCourse(db, next.id, { curriculumId: s.id, forecastId: s.lp });
    assert.equal(notDoneRows(db, next.id).length, 0);
    // Another curriculum: what was not done of the old one says nothing of it.
    const other = createCurriculum(db, { name: "WMC neu" });
    updateCourse(db, s.b.courseId, { curriculumId: other.id });
    assert.equal(notDoneRows(db, s.b.courseId).length, 0);
    updateCourse(db, s.b.courseId, { curriculumId: s.id, forecastId: s.lp });
    s.b.skip([k8s.helm]);
    // A closed year: neither set nor taken away.
    setCurrentYear(db, createYear(db, { name: "2037/38", startsOn: "2037-09-14", summerStartsOn: "2038-02-22", endsOn: "2038-07-09" }).id);
    closeYear(db, s.year.id, "2037-08-01");
    assert.equal(keyOf(() => s.b.skip([k8s.helm], false)), "exam.errors.years.closed");
    assert.equal(keyOf(() => s.b.skip([k8s.pods])), "exam.errors.years.closed");
    assert.deepEqual(notDoneRows(db, s.b.courseId).map((row) => row.path), [k8s.helm]);
  });

  test("the route: the course's teacher marks and takes it back with Undo; another teacher and a student are refused; the students' read carries nothing of it", async () => {
    const s = school({ lessons: [[k8s.deployments], [k8s.complex]] });
    const routes = planRoutes(db, periods);
    const call = async (...args) => {
      const answer = await routes.call(...args);
      return answer.error ? { ...answer, status: refusalStatus(answer.error) ?? answer.status } : answer;
    };
    const body = { items: [{ path: k8s.complex }], done: true };
    assert.equal((await call("put", `/courses/${s.b.courseId}/plan/not-done`, body, { who: people.student })).status, 403);
    assert.equal((await call("put", `/courses/${s.b.courseId}/plan/not-done`, body, { who: people.otherTeacher })).status, 404, "the teacher of the other class does not see this course");
    assert.equal(notDoneRows(db, s.b.courseId).length, 0);
    s.b.earlier([k8s.complex]);
    const marked = await call("put", `/courses/${s.b.courseId}/plan/not-done`, body);
    assert.deepEqual([marked.status, marked.json.notDone, marked.json.doneEarlier], [200, { pages: [k8s.complex], onlineTests: [] }, { pages: [], onlineTests: [] }]);
    assert.equal(notDoneRows(db, s.b.courseId)[0].by, "tdent");
    assert.ok(marked.undo, "with Undo");
    // The lesson log's read carries it; the students' read does not.
    const read = await call("get", `/courses/${s.b.courseId}/plan`);
    assert.deepEqual(read.json.notDone, { pages: [k8s.complex], onlineTests: [] });
    const theirs = studentPlan(s.b.plan(), { readable: new Set(Object.values(k8s)), sources: true });
    assert.equal(/notDone|not-done|takenOffers/.test(JSON.stringify(theirs)), false);
    assert.equal((await call("post", `/undo/${marked.undo}`)).status, 200);
    assert.deepEqual([notDoneView(db, s.b.course()).pages, doneEarlierView(db, s.b.course()).pages], [[], [k8s.complex]], "one Undo puts both marks back");
    // Refusals come back with their reason.
    const refused = await call("put", `/courses/${s.b.courseId}/plan/not-done`, { items: [{ path: docker.images }], done: true });
    assert.deepEqual([refused.status, refused.error.key], [409, "exam.errors.pageOffers.left"]);
  });
});

describe("what is not done on purpose is not planned (course-not-done)", () => {
  test("laid: the lesson plan passes over what the course passes over, whichever of the two marks says so", () => {
    const forecast = { semesters: [{ semester: 1, lessons: [["a"], ["k1"], ["k2"], ["b"]].map((paths, index) => ({ number: index + 1, entries: paths.map((each, at) => ({ id: index * 10 + at + 1, kind: "page", path: each })) })) }] };
    const s = school();
    db.prepare("INSERT INTO course_done_earlier (course_id, path, at) VALUES (?, 'k1', 'x')").run(s.b.courseId);
    db.prepare("INSERT INTO course_not_done (course_id, path, at) VALUES (?, 'k2', 'x')").run(s.b.courseId);
    const [laid] = layForecast(forecast, [], { 1: ["L1", "L2", "L3"] }, { earlier: passedOver(db, s.b.courseId).is });
    assert.deepEqual([...laid.shown].map(([key, lesson]) => [key, lesson.entries.map((entry) => entry.path)]), [["L1", ["a"]], ["L2", ["b"]]]);
    assert.deepEqual([laid.upcoming, laid.unfit], [2, 0]);
    assert.deepEqual([passedOver(db, s.b.courseId).is({ kind: "due", dueOf: "k2" }), notDone(db, s.b.courseId).is({ path: "k1" })], [true, false]);
  });

  test("the lesson plan moves up in the class that marked, and not in the other; a student sees it without the lessons and without a word why", () => {
    const s = school({ lessons: [[k8s.deployments], [k8s.complex], [k8s.complex, "Recap"], [security.oidc], [k8s.exercise, k8s.pods]] });
    const lessons = (of) => [of.shown(first, 1), of.shown(first, 4), of.shown(first, 5), of.shown(second, 1)];
    assert.deepEqual(lessons(s.b), lessons(s.a));
    const before = s.b.plan().deviation.semesters[0];
    s.b.skip([k8s.complex]);
    assert.deepEqual(lessons(s.a), [["Deployments"], ["Complex Deployment"], ["Complex Deployment", "Recap"], ["OIDC"]], "4AHIF shows Complex Deployment after Deployments");
    assert.deepEqual(lessons(s.b).slice(0, 2), [["Deployments"], ["OIDC"]], "4BHIF shows the first lesson of Security there");
    const after = s.b.plan().deviation.semesters[0];
    assert.deepEqual([before.upcoming, after.upcoming, after.unfit], [5, 3, 0], "the two lessons take no open lesson and count as none that does not fit");
    // A student of 4BHIF.
    const theirs = studentPlan(s.b.plan(), { readable: new Set([...Object.values(k8s), ...Object.values(security)]), sources: true });
    const names = theirs.weeks.flatMap((week) => week.lessons).flatMap((lesson) => lesson?.forecast ?? []).map((entry) => entry.name ?? entry.text ?? entry.planned?.title);
    assert.equal(names.includes("Complex Deployment"), false);
    assert.deepEqual(names.slice(0, 2), ["Deployments", "OIDC"]);
    assert.equal(JSON.stringify(theirs).includes("notDone"), false);
  });

  test("a planned homework not done: taking over its lesson creates none, and creating it by hand is refused with words of its own", () => {
    const s = school({ lessons: [[k8s.exercise, k8s.pods]] });
    assert.deepEqual(s.b.lesson(first, 1).forecast.map((entry) => entry.planned?.kind ?? null), ["homework", null]);
    s.b.skip([k8s.exercise]);
    assert.deepEqual(s.b.shown(first, 1), ["Pods"]);
    takeOver(db, s.b.course(), periods, { date: first, period: 1 }, { at: morning });
    assert.deepEqual(s.b.lesson(first, 1).entries.map((entry) => entry.name), ["Pods"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n, 0);
    assert.deepEqual(refusal(() => createFromPanel(db, s.b.course(), periods, { date: first, period: 4, itemId: s.itemOf(k8s.exercise).id }, { at: morning })), { key: "exam.errors.notDone.graded", params: { title: "Helm Übung" } });
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n, 0);
    // In the other class the homework is planned as before, and can be created.
    assert.deepEqual(s.a.lesson(first, 1).forecast.map((entry) => entry.planned?.kind ?? null), ["homework", null]);
    const made = createFromPanel(db, s.a.course(), periods, { date: first, period: 4, itemId: s.itemOf(k8s.exercise).id }, { at: morning });
    assert.ok(made.homework.length + made.created.length + made.waiting.length > 0, JSON.stringify(made));
    // Taken away, it is planned again.
    s.b.skip([k8s.exercise], false);
    assert.equal(keyOf(() => createFromPanel(db, s.b.course(), periods, { date: first, period: 4, itemId: s.itemOf(k8s.exercise).id }, { at: morning })), null);
  });

  test("a test slide not done asks for no test in that class and for one in the other; taught all the same, the page is an entry that is held, and its mark stays", () => {
    const s = school({ lessons: [[k8s.complex]] });
    pool(db, 3);
    setTestRequired(db, s.id, { path: k8s.complex, required: true });
    assert.equal(s.b.lesson(first, 1).forecast[0].slide.testRequired, true);
    s.b.skip([k8s.complex]);
    assert.deepEqual(s.b.shown(first, 1), []);
    assert.equal(s.a.lesson(first, 1).forecast[0].slide.testRequired, true, "4AHIF is asked for the test");
    const entry = s.b.hold(k8s.complex);
    const found = s.b.lesson(first, 5).entries.find((each) => each.id === entry.id);
    assert.deepEqual([found.held, found.slide.testRequired, found.slide.error], [true, false, false], "an entry like any other, and no test is asked of it");
    assert.deepEqual(notDoneView(db, s.b.course()).pages, [k8s.complex], "the mark stays until taken away");
  });
});

describe("not done on purpose does not say that the class had it (course-not-done, class-curriculum, line-takeover)", () => {
  const five = [k8s.pods, k8s.homework, k8s.helm, k8s.deployments, k8s.exercise];

  test("a deepening not done on purpose: the brick says held, and the block names the page with its school year", () => {
    const s = school();
    s.b.earlier(five.slice(0, 4));
    s.b.hold(k8s.exercise);
    const over = "2037-07-12";
    assert.deepEqual([s.brick(s.b), s.brick(s.b, over).held], [{ held: { done: 5, total: 6, state: "some" }, notDone: [] }, { done: 5, total: 6, state: "open" }], "five of six, and open once the semester is over");
    s.b.skip([k8s.complex]);
    assert.equal(s.brick(s.b, over).held.state, "all", "no longer open");
    assert.deepEqual(s.brick(s.b), { held: { done: 5, total: 5, state: "all" }, notDone: [{ path: k8s.complex, setupId: null, title: "Complex Deployment", year: "2036/37" }] });
    assert.deepEqual(s.brick(s.a), { held: { done: 0, total: 6, state: "none" }, notDone: [] }, "the other class on the same line counts six");
    // Before the first lesson of the year nothing is held, and the page is named all the same: the key date is not applied to the mark.
    assert.deepEqual(s.brick(s.b, "2036-09-14").notDone.map((each) => each.title), ["Complex Deployment"]);
  });

  test("held all the same: a lesson that holds the page wins over the mark, and the brick counts six pages", () => {
    const s = school();
    s.b.earlier(five);
    s.b.skip([k8s.complex]);
    assert.deepEqual(s.brick(s.b).held, { done: 5, total: 5, state: "all" });
    s.b.hold(k8s.complex);
    assert.deepEqual(s.brick(s.b), { held: { done: 6, total: 6, state: "all" }, notDone: [] });
    // By a day before that lesson it is not held yet: out again on both sides, and named.
    assert.deepEqual(s.brick(s.b, "2036-09-14"), { held: { done: 5, total: 5, state: "all" }, notDone: [{ path: k8s.complex, setupId: null, title: "Complex Deployment", year: "2036/37" }] });
  });

  test("against done earlier: the class that did it earlier counts it as held, the class that does not do it counts it on neither side; a block with nothing left has no filling", () => {
    const s = school();
    s.a.earlier([k8s.pods]);
    s.b.skip([k8s.pods]);
    assert.deepEqual(s.brick(s.a), { held: { done: 1, total: 6, state: "some" }, notDone: [] });
    assert.deepEqual(s.brick(s.b), { held: { done: 0, total: 5, state: "none" }, notDone: [{ path: k8s.pods, setupId: null, title: "Pods", year: "2036/37" }] });
    // Every page of Security not done: no filling and no word, as a block of which the line uses no page.
    s.b.skip([security.oidc]);
    assert.deepEqual(s.brick(s.b, "2037-03-10", s.blocks.security).held, { done: 0, total: 0, state: "empty" });
  });

  test("the comparison of a takeover: the block is not open, and the page is told as not done on purpose with its school year", () => {
    const s = school();
    s.b.earlier(five);
    const day = "2037-09-14";
    const names = (list) => list.map((each) => `${each.title} ${each.held.done}/${each.held.total}`);
    const compare = () => compareLine(db, s.b.cohort, s.id, { lineId: s.gunter, date: day, today: day });
    assert.deepEqual([names(compare().blocks.open).filter((name) => name.startsWith("Kubernetes")), compare().blocks.notDone, compare().counts.notDone], [["Kubernetes 5/6"], [], 0]);
    s.b.skip([k8s.complex]);
    const told = compare();
    assert.deepEqual(names(told.blocks.open).filter((name) => name.startsWith("Kubernetes")), [], "Kubernetes is not among the open blocks");
    assert.deepEqual(told.blocks.notDone, [{ id: s.blocks.kubernetes, title: "Kubernetes", grade: 4, semester: 2, label: "4 SS", items: [{ path: k8s.complex, setupId: null, title: "Complex Deployment", year: "2036/37" }] }]);
    assert.equal(told.counts.notDone, 1);
    assert.equal(told.blocks.held.some((each) => each.id === s.blocks.kubernetes), false, "and it is not told as held already: its semester is over");
    // Held in a lesson all the same: nothing is named, and the block counts six.
    s.b.hold(k8s.complex);
    assert.deepEqual([compare().blocks.notDone, compare().counts.notDone], [[], 0]);
  });

  test("nothing is covered: the gradebook tells the competence as before, and a test slide on a page not done does not stand in the way of another page done earlier", () => {
    const s = school();
    const competence = addCompetence(db, s.maier, { grade: 4, name: "Deployments planen", legalId: s.legal });
    tickItem(db, s.maier, competence, { path: k8s.complex });
    tickItem(db, s.maier, competence, { path: k8s.deployments });
    const told = () => {
      const found = missingAndCoverage(db, s.b.courseId);
      return [found.missing.notAssessed, found.missing.coveredEarlier, found.legalCoverage.course.map((each) => each.state)];
    };
    const was = told();
    assert.deepEqual(was, [[competence], [], ["none"]]);
    s.b.skip([k8s.complex]);
    assert.deepEqual(told(), was, "never covered earlier because of the mark");
    assert.deepEqual([...coveredEarlier(db, s.b.course())], []);
    // The other page that carries it done earlier, Complex Deployment a test slide: not done, it is not in the way.
    s.b.skip([k8s.complex], false);
    pool(db, 3);
    setTestRequired(db, s.id, { path: k8s.complex, required: true });
    s.b.earlier([k8s.deployments]);
    assert.deepEqual([...coveredEarlier(db, s.b.course())], [], "a test slide of this year assesses it");
    s.b.skip([k8s.complex]);
    assert.deepEqual([...coveredEarlier(db, s.b.course())], [competence], "covered through Deployments, done earlier");
    assert.deepEqual([...coveredEarlier(db, s.a.course())], [], "the other class is told nothing of it");
  });

  test("an offer the line takes is told to the lesson log as one; a page of the standard is not", () => {
    const s = school();
    assert.deepEqual(s.b.plan().takenOffers, []);
    setLineItemUse(db, s.maier, s.blocks.docker, [{ path: docker.lernstrecke }], true, { username: "amaier" });
    assert.deepEqual(s.b.plan().takenOffers, [{ blockId: s.blocks.docker, path: docker.lernstrecke, setupId: null }]);
    assert.deepEqual(s.b.plan().unusedItems.map((item) => item.path), [docker.images], "and it is none of what the line does not use");
  });
});
