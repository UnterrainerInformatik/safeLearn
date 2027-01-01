/**
 * What a course did earlier (`course-done-earlier`), without a browser: pages
 * and online tests of a curriculum marked for one course, by item and by
 * block, with Undo and the refusals; the lesson plan passing them over; no
 * graded work and no test asked of them; competences covered earlier in the
 * missing assessments and the coverage; the year's rules; what students see.
 *
 * A temporary database and corpus; the school of `planned-fixtures.js`, its
 * curriculum with a second block `Kubernetes`.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { closeYear, createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, competencesOf, coverageOf, coveredEarlier, missingFrom } from "../exam/competences.js";
import { defaultLine, tickItem } from "./exam-fixtures.js";
import { addBlock, addItems, createCurriculum, getCurriculum, setTestRequired } from "../exam/curriculum.js";
import { layForecast, setForecast } from "../exam/forecast.js";
import { createColumn, missingAndCoverage, setResult, studentRecord } from "../exam/gradebook.js";
import { guideTabs } from "../exam/guide.js";
import { addEntry, setEntryHeld, studentPlan, takeOver, usePlanPeriods } from "../exam/plan.js";
import "../exam/planned.js";
import { doneEarlier, doneEarlierRows, doneEarlierView, rememberPlanned, setDoneEarlier, withDoneEarlierChange } from "../exam/planned-setup.js";
import { correctHandout } from "../exam/references.js";
import { at, mondays, openPlanned, pages, periods, plannedSchool, pool } from "./planned-fixtures.js";

const [first, second] = mondays;
const morning = at(first);
const page = (path) => ({ kind: "page", path });
const k8s = {
  pods: "TOPICS/WMC 5/(02) Kubernetes/(01) Pods (PRES).md",
  deployments: "TOPICS/WMC 5/(02) Kubernetes/(02) Deployments (HW).md",
  helm: "TOPICS/WMC 5/(02) Kubernetes/(04) Helm (PRES).md",
  test2: "TOPICS/WMC 5/(02) Kubernetes/(03) Test 2 (MTST).md",
};

let open;
let db;
beforeEach(async () => {
  usePlanPeriods(periods);
  open = await openPlanned();
  db = open.db;
  for (const file of Object.values(k8s)) open.write(file, "# Page\n\nSome work to do.\n");
  await open.rescan();
});
afterEach(() => {
  usePlanPeriods([]);
  open.close();
});

const refusal = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};

/**
 * `WMC 5` with the block `Architecture` (ACID, CQRS, the homework CDI) and the
 * block `Kubernetes`: Pods, the homework Deployments, Helm, the text `Recap`
 * and - with `online` - the online test `Kubernetes quiz`. `lessons` as in
 * `plannedSchool`, a page by its path.
 */
function school({ lessons = [], online = false, more = [] } = {}) {
  const made = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs), page(pages.homework)] });
  const units = online ? [pool(db, 3).acid] : [];
  const block = addBlock(db, made.curriculum.id, { grade: 5, semester: 1, title: "Kubernetes" }).blocks.find((each) => each.title === "Kubernetes");
  addItems(db, block.id, { items: [page(k8s.pods), page(k8s.deployments), page(k8s.helm), { kind: "text", text: "Recap" }, ...(online ? [{ kind: "onlinetest", title: "Kubernetes quiz", categoryIds: units }] : []), ...more] });
  const entry = (each) => (typeof each === "string" && each.endsWith(".md") ? { path: each } : typeof each === "string" ? { text: each } : each);
  if (lessons.length > 0) setForecast(db, { forecastId: made.lp }, { firstSemester: lessons.map((entries) => ({ entries: entries.map(entry) })), secondSemester: [] });
  const mark = (input, options = {}) => setDoneEarlier(db, made.course(), input, { username: "amaier", at: morning, ...options });
  const shown = (date, period) => (made.lesson(date, period).forecast ?? []).map((each) => each.name ?? each.text ?? each.planned?.title);
  return { ...made, kubernetes: block, mark, shown };
}

describe("a course marks parts of its curriculum as done earlier", () => {
  test("a block: every page and online test it holds, for this course alone; its texts are not stored", () => {
    const made = school({ online: true });
    const other = createCourse(db, createClass(db, made.year.id, { name: "5BHIF" }).id, { subject: "WMC" });
    updateCourse(db, other.id, { curriculumId: made.curriculum.id });
    const answer = made.mark({ blockId: made.kubernetes.id, done: true });
    assert.deepEqual(answer.pages, [k8s.pods, k8s.deployments, k8s.helm]);
    assert.deepEqual(answer.onlineTests.map((each) => each.title), ["Kubernetes quiz"]);
    assert.deepEqual(doneEarlierRows(db, made.course().id).map((row) => [row.by, row.at, row.path === null]), [["amaier", morning, false], ["amaier", morning, false], ["amaier", morning, false], ["amaier", morning, true]]);
    assert.deepEqual(made.plan().doneEarlier, answer, "the lesson log says it");
    assert.deepEqual(doneEarlierView(db, { id: other.id, curriculumId: made.curriculum.id }), { pages: [], onlineTests: [] }, "another course of the same curriculum");
    // The curriculum is as it was.
    assert.equal(JSON.stringify(getCurriculum(db, made.curriculum.id)).includes("doneEarlier"), false);
  });

  test("one page, in every item that names it; marked twice it is marked once; taken away again", () => {
    const made = school({ more: [page(k8s.pods)] });
    assert.deepEqual(made.mark({ items: [{ path: k8s.pods }], done: true }).pages, [k8s.pods]);
    made.mark({ items: [{ path: k8s.pods }], done: true });
    assert.equal(doneEarlierRows(db, made.course().id).length, 1);
    const marked = doneEarlier(db, made.course().id);
    assert.deepEqual([marked.is({ path: k8s.pods }), marked.is({ path: k8s.helm }), marked.is({ kind: "due", dueOf: k8s.pods })], [true, false, true]);
    assert.deepEqual(made.mark({ items: [{ path: k8s.pods }], done: false }), { pages: [], onlineTests: [] });
  });

  test("Undo puts every item back as it was, and is refused once the marks changed again", () => {
    const made = school();
    made.mark({ items: [{ path: k8s.helm }], done: true });
    const { restore } = withDoneEarlierChange(db, made.course().id, () => made.mark({ blockId: made.kubernetes.id, done: true }));
    assert.equal(doneEarlierRows(db, made.course().id).length, 3);
    restore();
    assert.deepEqual(doneEarlierView(db, made.course()).pages, [k8s.helm]);
    assert.equal(withDoneEarlierChange(db, made.course().id, () => made.mark({ items: [{ path: k8s.helm }], done: true })).restore, null, "nothing changed, nothing to undo");
    const again = withDoneEarlierChange(db, made.course().id, () => made.mark({ blockId: made.kubernetes.id, done: false }));
    made.mark({ items: [{ path: k8s.pods }], done: true });
    assert.equal(refusal(again.restore), "exam.errors.undo.changed");
  });

  test("refused: what is no page or online test of the curriculum, neither or both of block and items, no yes or no, a foreign block, a course without a curriculum", () => {
    const made = school();
    const foreign = addBlock(db, createCurriculum(db, { name: "Other" }).id, { grade: 5, semester: 1, title: "X" }).blocks[0];
    assert.equal(refusal(() => made.mark({ items: [{ path: pages.test }], done: true })), "exam.errors.doneEarlier.noItem");
    assert.equal(refusal(() => made.mark({ items: [{ setupId: 999 }], done: true })), "exam.errors.doneEarlier.noItem");
    assert.equal(refusal(() => made.mark({ items: [{ path: k8s.pods }, { path: "nowhere.md" }], done: true })), "exam.errors.doneEarlier.noItem");
    assert.equal(refusal(() => made.mark({ done: true })), "exam.errors.doneEarlier.what");
    assert.equal(refusal(() => made.mark({ blockId: made.kubernetes.id, items: [{ path: k8s.pods }], done: true })), "exam.errors.doneEarlier.what");
    assert.equal(refusal(() => made.mark({ items: [], done: true })), "exam.errors.doneEarlier.what");
    assert.equal(refusal(() => made.mark({ blockId: made.kubernetes.id })), "exam.errors.doneEarlier.done");
    assert.equal(refusal(() => made.mark({ blockId: foreign.id, done: true })), "exam.errors.doneEarlier.noBlock");
    assert.equal(doneEarlierRows(db, made.course().id).length, 0, "all or nothing");
    const bare = createCourse(db, made.klass.id, { subject: "POSE" });
    assert.equal(refusal(() => setDoneEarlier(db, { id: bare.id, year: { closed: false }, curriculumId: null }, { items: [{ path: k8s.pods }], done: true })), "exam.errors.doneEarlier.noCurriculum");
  });

  test("graded work the course created already is refused by its name, alone and in its block; taking the mark away always works", () => {
    const made = school();
    rememberPlanned(db, made.course().id, { path: k8s.deployments, state: "created", kind: "homework" });
    assert.equal(refusal(() => made.mark({ items: [{ path: k8s.deployments }], done: true })), "exam.errors.doneEarlier.created");
    assert.equal(refusal(() => made.mark({ blockId: made.kubernetes.id, done: true })), "exam.errors.doneEarlier.created");
    assert.equal(doneEarlierRows(db, made.course().id).length, 0);
    assert.deepEqual(made.mark({ items: [{ path: k8s.pods }], done: true }).pages, [k8s.pods]);
    made.mark({ blockId: made.kubernetes.id, done: false });
    assert.equal(doneEarlierRows(db, made.course().id).length, 0);
  });
});

describe("the year's rules", () => {
  test("fixed in a closed year; another curriculum clears the marks; a corrected path is followed; they go with the course", async () => {
    const made = school();
    made.mark({ blockId: made.kubernetes.id, done: true });
    // A corrected path: the mark follows the page.
    const moved = "TOPICS/WMC 5/(03) Cluster/(01) Pods (PRES).md";
    open.write(moved, "# Page\n");
    open.remove(k8s.pods);
    await open.rescan();
    correctHandout(db, { all: true }, { kind: "curriculum", id: made.curriculum.id, from: k8s.pods, to: moved });
    assert.deepEqual(doneEarlierView(db, made.course()).pages, [moved, k8s.deployments, k8s.helm]);
    // Another curriculum: what was done earlier of the old one says nothing of it.
    const other = createCurriculum(db, { name: "WMC 6" });
    updateCourse(db, made.course().id, { curriculumId: other.id });
    assert.equal(doneEarlierRows(db, made.course().id).length, 0);
    updateCourse(db, made.course().id, { curriculumId: made.curriculum.id });
    made.mark({ items: [{ path: k8s.helm }], done: true });
    setCurrentYear(db, createYear(db, { name: "2037/38", startsOn: "2037-09-14", summerStartsOn: "2038-02-22", endsOn: "2038-07-09" }).id);
    closeYear(db, made.year.id, "2037-08-01");
    assert.equal(refusal(() => made.mark({ items: [{ path: k8s.helm }], done: false })), "exam.errors.years.closed");
    assert.throws(() => db.prepare("DELETE FROM course_done_earlier").run(), /school year closed/);
    assert.throws(() => db.prepare("INSERT INTO course_done_earlier (course_id, path, at) VALUES (?, 'x.md', 'x')").run(made.course().id), /school year closed/);
    assert.throws(() => db.prepare("UPDATE course_done_earlier SET at = 'y'").run(), /school year closed/);
  });

  test("a course of the same curriculum, such as next year's, starts with nothing marked", () => {
    const made = school();
    made.mark({ blockId: made.kubernetes.id, done: true });
    const next = createCourse(db, createClass(db, made.year.id, { name: "5CHIF" }).id, { subject: "WMC" });
    updateCourse(db, next.id, { curriculumId: made.curriculum.id, forecastId: made.lp });
    assert.equal(doneEarlierRows(db, next.id).length, 0);
    db.prepare("DELETE FROM course WHERE id = ?").run(next.id);
    assert.equal(doneEarlierRows(db, made.course().id).length, 3);
  });
});

describe("what is done earlier is not planned again", () => {
  const forecast = (lessons) => ({ semesters: [{ semester: 1, lessons: lessons.map((entries, index) => ({ number: index + 1, entries: entries.map((entry, at) => ({ id: index * 10 + at + 1, ...entry })) })) }] });
  const p = (path) => ({ kind: "page", path });
  const text = (value) => ({ kind: "text", text: value });

  test("laid: a lesson of nothing else but texts takes no open lesson and counts neither as reached nor as upcoming or unfit; a mixed lesson shows the rest", () => {
    const earlier = (entry) => ["k1", "k2"].includes(entry.path);
    const plan = forecast([[p("a")], [p("k1")], [p("k2"), text("Recap")], [p("k1"), p("b")], [p("c")], [text("alone")]]);
    const [laid] = layForecast(plan, [], { 1: ["L1", "L2", "L3"] }, { earlier });
    assert.deepEqual([...laid.shown].map(([key, lesson]) => [key, lesson.entries.map((entry) => entry.path ?? entry.text)]), [["L1", ["a"]], ["L2", ["b"]], ["L3", ["c"]]]);
    assert.deepEqual([laid.reached, laid.upcoming, laid.unfit], [0, 4, 1]);
    // Reached counts the lessons the lesson plan still plans; a page done earlier taught again does not reach its lesson.
    const [taught] = layForecast(plan, [{ path: "a", forecastEntryId: null }, { path: "k2", forecastEntryId: null }, { path: "b", forecastEntryId: null }], { 1: ["L1"] }, { earlier });
    assert.deepEqual([taught.reached, taught.upcoming, [...taught.shown.values()].map((lesson) => lesson.entries.map((entry) => entry.path))], [2, 2, [["c"]]]);
    // Without a mark it is as before.
    assert.deepEqual(layForecast(plan, [], { 1: ["L1", "L2"] })[0].upcoming, 6);
  });

  test("six lessons of Kubernetes between Architecture and the rest: the open lesson after Architecture shows what follows", () => {
    const made = school({ lessons: [[pages.acid], [k8s.pods], [k8s.pods, "Recap"], [k8s.helm], [k8s.helm, pages.cqrs], ["Outlook"]] });
    assert.deepEqual([made.shown(first, 1), made.shown(first, 4), made.shown(first, 5)], [["ACID, BASE and Event Sourcing"], ["Pods"], ["Pods", "Recap"]]);
    const before = made.plan().deviation.semesters[0];
    made.mark({ blockId: made.kubernetes.id, done: true });
    assert.deepEqual([made.shown(first, 1), made.shown(first, 4), made.shown(first, 5), made.shown(second, 1)], [["ACID, BASE and Event Sourcing"], ["CQRS"], ["Outlook"], []]);
    const after = made.plan().deviation.semesters[0];
    assert.deepEqual([before.upcoming, after.upcoming, after.unfit], [6, 3, 0]);
  });

  test("a planned homework done earlier is not shown and taking over its lesson creates none; a test slide done earlier asks for no test", () => {
    pool(db, 3);
    const made = school({ lessons: [[k8s.deployments, pages.cqrs], [pages.acid]] });
    setTestRequired(db, made.curriculum.id, { path: pages.acid, required: true });
    assert.deepEqual(made.lesson(first, 1).forecast.map((entry) => entry.planned?.kind ?? null), ["homework", null]);
    assert.equal(made.lesson(first, 4).forecast[0].slide.testRequired, true);
    made.mark({ items: [{ path: k8s.deployments }, { path: pages.acid }], done: true });
    assert.deepEqual(made.shown(first, 1), ["CQRS"]);
    takeOver(db, made.course(), periods, { date: first, period: 1 }, { at: morning });
    assert.deepEqual(made.lesson(first, 1).entries.map((entry) => entry.name), ["CQRS"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n, 0);
    // The slide: a page done earlier dragged into a lesson is an entry like any other, without the mark that asks for a test.
    const entry = addEntry(db, made.course(), periods, { date: first, period: 5, path: pages.acid });
    setEntryHeld(db, made.course(), periods, entry.id, { held: true }, { username: "amaier", at: morning });
    const brick = made.lesson(first, 5).entries.find((each) => each.id === entry.id);
    assert.deepEqual([brick.held, brick.slide.testRequired, brick.slide.error], [true, false, false]);
    assert.deepEqual(doneEarlierView(db, made.course()).pages, [pages.acid, k8s.deployments], "its mark stays until taken away");
  });

  test("students see the lesson plan without it and no word of the mark; the guide leaves the block out", () => {
    const made = school({ lessons: [[pages.acid], [k8s.pods], [k8s.helm, "Recap"], [pages.cqrs]] });
    made.mark({ blockId: made.kubernetes.id, done: true });
    const all = new Set([...Object.values(pages), ...Object.values(k8s)]);
    const theirs = studentPlan(made.plan(), { readable: all, sources: true });
    assert.equal(JSON.stringify(theirs).includes("doneEarlier"), false);
    const names = theirs.weeks.flatMap((week) => week.lessons).flatMap((lesson) => lesson?.forecast ?? []).map((entry) => entry.name ?? entry.text);
    assert.deepEqual(names, ["ACID, BASE and Event Sourcing", "CQRS"]);
    const { tabs } = guideTabs(db, made.course(), theirs);
    assert.deepEqual(tabs.map((tab) => tab.title), ["Architecture"]);
  });
});

describe("a competence can be covered earlier in a course", () => {
  /** Three competences of the default line under one legal competence: 1.1 on ACID, 1.2 on Pods and Helm, 1.3 on Pods, each covered by its page's block; answers their ids as `c`. */
  function ticked(options = {}) {
    const made = school(options);
    const legal = addLegalCompetence(db, made.curriculum.id, { grade: 5, name: "Systems", description: "Students can build systems." });
    const line = defaultLine(db, made.curriculum.id);
    for (const name of ["Explain", "Orchestrate", "Deploy"]) addCompetence(db, line, { grade: 5, name, legalId: legal });
    const c = competencesOf(db, made.curriculum.id, line).map((competence) => competence.id);
    const tick = (path, index) => tickItem(db, line, c[index], { path });
    tick(pages.acid, 0);
    tick(k8s.pods, 1);
    tick(k8s.helm, 1);
    tick(k8s.pods, 2);
    const covered = () => [...coveredEarlier(db, made.course())].sort((a, b) => a - b);
    return { ...made, legal, line, c, tick, covered };
  }

  test("carried by pages done earlier alone it is covered earlier; nothing marked, a page marked in part, and another class's course: not", () => {
    const made = ticked();
    assert.deepEqual(made.covered(), []);
    made.mark({ items: [{ path: k8s.pods }], done: true });
    assert.deepEqual(made.covered(), [made.c[1], made.c[2]], "a page done earlier that carries it is enough");
    const other = createCourse(db, createClass(db, made.year.id, { name: "5BHIF" }).id, { subject: "WMC" });
    updateCourse(db, other.id, { curriculumId: made.curriculum.id });
    assert.deepEqual([...coveredEarlier(db, { id: other.id, curriculumId: made.curriculum.id })], []);
    const found = missingAndCoverage(db, made.course().id);
    assert.deepEqual([found.missing.notAssessed, found.missing.coveredEarlier, found.missing.students], [[made.c[0]], [made.c[1], made.c[2]], {}]);
    assert.deepEqual(found.legalCoverage.course, [{ id: made.legal, state: "some", assessed: [made.c[1], made.c[2]], open: [made.c[0]], earlier: [made.c[1], made.c[2]] }]);
    const theirs = missingAndCoverage(db, other.id);
    assert.deepEqual([theirs.missing.notAssessed, theirs.missing.coveredEarlier, theirs.legalCoverage.course[0].state], [made.c, [], "none"]);
  });

  test("also carried by graded work, an online test or a test slide that is not done earlier, it is not covered earlier", () => {
    const made = ticked({ online: true, more: [page(k8s.test2)] });
    made.mark({ items: [{ path: k8s.pods }, { path: k8s.helm }], done: true });
    assert.deepEqual(made.covered(), [made.c[1], made.c[2]]);
    made.tick(k8s.test2, 2);
    assert.deepEqual(made.covered(), [made.c[1]], "Test 2 assesses 1.3 this year");
    made.mark({ items: [{ path: k8s.test2 }], done: true });
    assert.deepEqual(made.covered(), [made.c[1], made.c[2]], "done earlier itself, it covers");
    // A test slide of this year, and an online test whose own tick names it.
    made.tick(pages.cqrs, 1);
    setTestRequired(db, made.curriculum.id, { path: pages.cqrs, required: true });
    assert.deepEqual(made.covered(), [made.c[2]]);
    const quiz = made.items().length && getCurriculum(db, made.curriculum.id).blocks[1].items.find((item) => item.kind === "onlinetest");
    tickItem(db, made.line, made.c[2], { setupId: quiz.setupId });
    assert.deepEqual(made.covered(), []);
    // Done earlier itself, the online test covers its own tick and what it derives from its unit's presentation.
    made.mark({ items: [{ setupId: quiz.setupId }], done: true });
    assert.deepEqual(made.covered(), [made.c[0], made.c[2]]);
  });

  test("the gradebook: told as covered earlier, nobody misses it, the legal competence counts it; once a column assesses it, the ordinary rules hold", () => {
    const made = ticked();
    made.mark({ blockId: made.kubernetes.id, done: true });
    const record = () => studentRecord(db, made.course().id, "if150001");
    assert.deepEqual(record().competences.map((competence) => competence.state), ["open", "earlier", "earlier"]);
    assert.deepEqual([record().legalCompetences[0].coverage, record().legalCompetences[0].earlier], ["some", [made.c[1], made.c[2]]]);
    // A column that assesses 1.1 and 1.2 with a result of a classmate's: 1.2 is assessed in the course, and this student misses it.
    db.prepare("INSERT INTO student (username) VALUES ('if150002')").run();
    db.prepare("INSERT INTO roster_entry (class_id, username, joined_at) VALUES (?, 'if150002', 'x')").run(made.klass.id);
    const column = createColumn(db, made.course().id, { kind: "plusminus", date: "2036-10-01", competences: [made.c[0], made.c[1]] });
    setResult(db, column.id, "if150002", { grade: 2 });
    const found = missingAndCoverage(db, made.course().id);
    assert.deepEqual([found.missing.notAssessed, found.missing.coveredEarlier, found.missing.students], [[], [made.c[2]], { if150001: [made.c[0], made.c[1]] }]);
    assert.deepEqual(found.legalCoverage.course[0], { id: made.legal, state: "all", assessed: made.c, open: [], earlier: [made.c[2]] });
    assert.deepEqual(record().competences.map((competence) => competence.state), ["missing", "missing", "earlier"]);
    assert.equal(record().legalCompetences[0].coverage, "some");
  });

  test("missingFrom and coverageOf, over plain values", () => {
    const competences = [{ id: 1, legalId: 9 }, { id: 2, legalId: 9 }, { id: 3, legalId: null }];
    const columns = new Map([["7", { inherited: [1], own: [] }]]);
    const plain = missingFrom({ competences, columns, results: [], usernames: ["a"] });
    assert.deepEqual([plain.notAssessed, plain.coveredEarlier], [[1, 2, 3], []]);
    const earlier = missingFrom({ competences, columns, results: [{ columnId: 7, username: "b", exam: false, own: null }], usernames: ["a", "b"], earlier: new Set([1, 2]) });
    assert.deepEqual([earlier.notAssessed, earlier.coveredEarlier, [...earlier.students]], [[3], [2], [["a", [1]]]]);
    // An exam's result opens nothing: the competence stays covered earlier.
    const exam = missingFrom({ competences, columns, results: [{ columnId: 7, username: "a", exam: true, own: [2] }], usernames: ["a"], earlier: new Set([2]) });
    assert.deepEqual([exam.notAssessed, exam.coveredEarlier], [[1, 3], [2]]);
    assert.deepEqual(coverageOf({ legalCompetences: [{ id: 9 }], competences, assessed: new Set([1]), earlier: new Set([2]) }), [{ id: 9, state: "all", assessed: [1, 2], open: [], earlier: [2] }]);
    assert.deepEqual(coverageOf({ legalCompetences: [{ id: 9 }], competences, assessed: new Set([1]) }), [{ id: 9, state: "some", assessed: [1], open: [2] }]);
  });
});
