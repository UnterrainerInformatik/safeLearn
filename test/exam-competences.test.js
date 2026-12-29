/**
 * Competences (`competences`, curriculum-competences design D1 to D5, D8),
 * unit by unit: a curriculum's list with its refusals and Undo, the ticks of
 * pages and online tests and what follows a page, what a column assesses,
 * who is missing what, writing over MCP as a whole, and the migration with
 * the third kind of exam.
 *
 * No browser, no login, no server: database and corpus are fixtures in
 * temporary directories (`planned-fixtures.js`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, test } from "node:test";

import { closeYear, createYear, currentYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import {
  addCompetence,
  assessedBy,
  competenceLimit,
  competencesOf,
  moveCompetence,
  removeCompetence,
  setCompetences,
  setTick,
  setTicks,
  tickCounts,
  ticksOf,
  updateCompetence,
} from "../exam/competences.js";
import { addBlock, addItems, createCurriculum, deleteCurriculum, getCurriculum, listCurricula, moveItem, removeItem, setCurriculum, setPlanned, updateItem } from "../exam/curriculum.js";
import { migrate, readMigrations } from "../exam/db.js";
import { applyResults, courseOverview, createColumn, deleteColumn, deleteResult, getColumn, missingIn, resultsOf, setColumnRelease, setOnlineCompetences, setResult, studentRecord, updateColumn } from "../exam/gradebook.js";
import { gradebookView } from "../exam/actions.js";
import { lessonGuideCourses } from "../exam/guide.js";
import { setHomeworkHandout } from "../exam/homework.js";
import { createFromPanel, studentPlan, usePlanPeriods } from "../exam/plan.js";
import { openVisit, recorded, visitOf } from "../exam/planning-marks.js";
import { correctHandout } from "../exam/references.js";
import { withCurriculumChange, withoutCompetence } from "../exam/undo.js";
import { addQuestions, at, mondays, openPlanned, pages, periods, plannedSchool, pool } from "./planned-fixtures.js";

const everyClass = { all: true, classIds: null };
const page = (corpusPath) => ({ kind: "page", path: corpusPath });
const ten = Array.from({ length: 10 }, (_, index) => `if1500${String(index + 1).padStart(2, "0")}`);
const weights = { onlineTests: 10, manualTests: 20, shortTests: 10, presentations: 10, projects: 20, participation: 10, homework: 20 };

let open;
let db;
beforeEach(async () => {
  usePlanPeriods(periods);
  open = await openPlanned();
  db = open.db;
});
afterEach(() => {
  usePlanPeriods([]);
  open.close();
});

const refusal = (fn) => {
  try {
    fn();
  } catch (error) {
    if (!error.key) throw error;
    return [error.key, error.params ?? {}];
  }
  return [null, {}];
};
const keyOf = (fn) => refusal(fn)[0];
const problemsOf = (fn) => {
  try {
    fn();
  } catch (error) {
    if (!error.key) throw error;
    return error.problems.map((problem) => [problem.field, problem.key]);
  }
  return [];
};

/** The school with a curriculum of four competences: two in the first semester, two in the second. Answers its fixture with `c`, their ids. */
function school(options = {}) {
  const made = plannedSchool(db, {
    items: [page(pages.acid), page(pages.cqrs), page(pages.homework), page(pages.shorttest), page(pages.test), page(pages.project), { kind: "text", text: "Revision" }, { kind: "divider" }],
    weights,
    ...options,
  });
  const c = ["Explain", "Design", "Secure", "Synchronize"].map((name, index) => addCompetence(db, made.curriculum.id, { name, semester: index < 2 ? 1 : 2, description: `Students can ${name.toLowerCase()}.` }));
  const tick = (corpusPath, ...ids) => ids.forEach((competenceId) => setTick(db, made.curriculum.id, { path: corpusPath, competenceId, ticked: true }));
  return { ...made, c, tick };
}
const numbers = (curriculumId, ids) => ids.map((id) => competencesOf(db, curriculumId).find((competence) => competence.id === id).number);
/** What a column assesses, as numbers: `[inherited, own]`. */
const assessed = (made, key) => {
  const column = assessedBy(db, made.course()).get(String(key));
  return column === undefined ? null : [numbers(made.curriculum.id, column.inherited), numbers(made.curriculum.id, column.own)];
};
/** Who is missing what, as numbers: `[students, not assessed]`. */
const missing = (made) => {
  const found = missingIn(db, made.course().id);
  if (found === null) return null;
  return [Object.fromEntries(Object.entries(found.students).map(([username, ids]) => [username, numbers(made.curriculum.id, ids)])), numbers(made.curriculum.id, found.notAssessed)];
};
/** Closes the school year, the next one being current. */
const endYear = () => {
  const { id } = currentYear(db);
  setCurrentYear(db, createYear(db, { name: "2037/38", startsOn: "2037-09-14", summerStartsOn: "2038-02-22", endsOn: "2038-07-09" }).id);
  closeYear(db, id, "2037-08-01");
};
const itemOf = (made, corpusPath) => made.items().find((item) => item.path === corpusPath);

describe("a curriculum's competences", () => {
  test("four competences in order, each with its number, semester and description; the whole year is neither", () => {
    const { curriculum } = school();
    assert.deepEqual(
      competencesOf(db, curriculum.id).map(({ number, name, description, semester }) => [number, name, description, semester]),
      [
        [1, "Explain", "Students can explain.", 1],
        [2, "Design", "Students can design.", 1],
        [3, "Secure", "Students can secure.", 2],
        [4, "Synchronize", "Students can synchronize.", 2],
      ]
    );
    addCompetence(db, curriculum.id, { name: "Simple programs", semester: null });
    assert.deepEqual([competencesOf(db, curriculum.id)[4].semester, competencesOf(db, curriculum.id)[4].description], [null, ""]);
    assert.equal(listCurricula(db).find((each) => each.id === curriculum.id).competences, 5);
    assert.equal(getCurriculum(db, curriculum.id).competences.length, 5);
  });

  test("refused: no name, a long one, one taken in any case, a long description, an unknown semester, a twenty-fifth", () => {
    const { curriculum, c } = school();
    const add = (input) => keyOf(() => addCompetence(db, curriculum.id, input));
    assert.equal(add({ name: "  " }), "exam.errors.competences.name");
    assert.equal(add({ name: "x".repeat(81) }), "exam.errors.competences.name");
    assert.equal(add({ name: "explain" }), "exam.errors.competences.nameTaken");
    addCompetence(db, curriculum.id, { name: "Überprüfen" });
    assert.equal(add({ name: "überprüfen" }), "exam.errors.competences.nameTaken", "an umlaut too");
    assert.equal(add({ name: "ok", description: "x".repeat(1001) }), "exam.errors.competences.description");
    assert.equal(add({ name: "ok", semester: 3 }), "exam.errors.competences.semester");
    assert.equal(keyOf(() => updateCompetence(db, c[1], { name: "EXPLAIN" })), "exam.errors.competences.nameTaken");
    updateCompetence(db, c[0], { name: "EXPLAIN" });
    assert.equal(competencesOf(db, curriculum.id)[0].name, "EXPLAIN", "its own name in another case is free");
    for (let count = 5; count < competenceLimit; count += 1) addCompetence(db, curriculum.id, { name: `more ${count}`, description: "x".repeat(1000) });
    assert.equal(add({ name: "one too many" }), "exam.errors.competences.limit");
    assert.equal(competencesOf(db, curriculum.id).length, 24);
  });

  test("two curricula share none; a deleted course and a closed year leave them, the curriculum's deletion takes them", () => {
    const made = school();
    const other = createCurriculum(db, { name: "WMC 4" });
    addCompetence(db, other.id, { name: "Explain" });
    updateCompetence(db, made.c[0], { name: "Something else" });
    assert.equal(competencesOf(db, other.id)[0].name, "Explain");
    const column = createColumn(db, made.course().id, { kind: "plusminus", date: "2036-10-01", competences: [made.c[0]] });
    setResult(db, column.id, "if150001", { grade: 2 });
    const exam = createColumn(db, made.course().id, { kind: "teacherexam", date: "2036-10-02" });
    setResult(db, exam.id, "if150001", { grade: 2, competences: [made.c[1]] });
    endYear();
    assert.equal(competencesOf(db, made.curriculum.id).length, 4);
    assert.throws(() => db.prepare("DELETE FROM assessment_competence").run(), /school year closed/, "a closed year keeps its ticks");
    assert.throws(() => db.prepare("INSERT INTO assessment_competence VALUES (?, ?)").run(column.id, made.c[1]), /school year closed/);
    deleteCurriculum(db, made.curriculum.id);
    for (const table of ["assessment_competence", "result_competence"]) assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, `a closed year does not keep a curriculum: ${table}`);
    assert.equal(competencesOf(db, made.curriculum.id).length, 0);
    assert.equal(competencesOf(db, other.id).length, 1);
  });

  test("moved, renamed, given another semester; its author is kept", () => {
    const { curriculum, c } = school();
    const names = () => competencesOf(db, curriculum.id).map((each) => each.name);
    moveCompetence(db, c[3], { position: 0 });
    assert.deepEqual(names(), ["Synchronize", "Explain", "Design", "Secure"]);
    moveCompetence(db, c[3], { position: 3 });
    assert.deepEqual(names(), ["Explain", "Design", "Secure", "Synchronize"]);
    assert.equal(keyOf(() => moveCompetence(db, c[3], { position: 4 })), "exam.errors.curriculum.position");
    updateCompetence(db, c[1], { semester: null, description: "Now\r\nwith two lines" }, { username: "amaier", via: "mcp" });
    assert.deepEqual({ ...db.prepare("SELECT semester, description, written_by, written_via FROM competence WHERE id = ?").get(c[1]) }, { semester: null, description: "Now\nwith two lines", written_by: "amaier", written_via: "mcp" });
    assert.equal(keyOf(() => updateCompetence(db, 999, { name: "x" })), "exam.errors.competences.none");
  });

  test("removing takes every tick, counted; Undo brings the competence back at its place with all of them", () => {
    const made = school();
    const { curriculum, c, tick } = made;
    tick(pages.acid, c[1]);
    tick(pages.homework, c[1], c[2]);
    const course = made.course();
    const exam = createColumn(db, course.id, { kind: "requestexam", date: "2036-10-02", competences: [c[1]] });
    setResult(db, exam.id, "if150001", { grade: 3, competences: [c[1], c[2]] });
    assert.deepEqual(tickCounts(db, curriculum.id), { [c[0]]: 0, [c[1]]: 4, [c[2]]: 2, [c[3]]: 0 });
    const { answer, restore } = withoutCompetence(db, c[1]);
    assert.deepEqual(answer, { removed: c[1], name: "Design", ticks: 4 });
    assert.deepEqual(competencesOf(db, curriculum.id).map((each) => [each.number, each.name]), [[1, "Explain"], [2, "Secure"], [3, "Synchronize"]]);
    assert.deepEqual(itemOf(made, pages.acid).competences, []);
    restore();
    assert.deepEqual(competencesOf(db, curriculum.id).map((each) => each.id), c);
    assert.equal(tickCounts(db, curriculum.id)[c[1]], 4);
    assert.deepEqual(courseOverview(db, course.id, "ws").students[0].results[exam.id].competences, [c[1], c[2]]);

    const again = withoutCompetence(db, c[1]);
    deleteColumn(db, exam.id);
    addCompetence(db, curriculum.id, { name: "design" });
    assert.equal(keyOf(again.restore), "exam.errors.undo.changed", "its name is taken");
    removeCompetence(db, competencesOf(db, curriculum.id).at(-1).id);
    again.restore();
    assert.equal(tickCounts(db, curriculum.id)[c[1]], 2, "what the column held is gone with it");
  });
});

describe("ticks of a curriculum's pages", () => {
  test("several on one page, the same page twice, none on a text or a divider, none in another curriculum", () => {
    const made = school();
    const { curriculum, c, tick, block } = made;
    tick(pages.acid, c[1], c[0]);
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[0], c[1]], "in the competences' order");
    addBlock(db, curriculum.id, { semester: 2, title: "Repetition" });
    addItems(db, getCurriculum(db, curriculum.id).blocks[1].id, { items: [page(pages.homework)] });
    tick(pages.homework, c[2]);
    assert.deepEqual(getCurriculum(db, curriculum.id).blocks.map((each) => each.items.find((item) => item.path === pages.homework).competences), [[c[2]], [c[2]]]);
    const [text, divider] = made.items().slice(6);
    assert.deepEqual([text.competences, divider.competences], [undefined, undefined]);
    assert.equal(keyOf(() => setTick(db, curriculum.id, { path: "Revision", competenceId: c[0], ticked: true })), "exam.errors.competences.noItem");
    assert.equal(keyOf(() => setTick(db, curriculum.id, { competenceId: c[0], ticked: true })), "exam.errors.competences.noItem");
    assert.equal(keyOf(() => setTick(db, curriculum.id, { path: pages.handout, competenceId: c[0], ticked: true })), "exam.errors.competences.noItem", "a page that is no item");
    const other = createCurriculum(db, { name: "WMC 4" });
    const foreign = addCompetence(db, other.id, { name: "Explain" });
    assert.equal(keyOf(() => setTick(db, curriculum.id, { path: pages.acid, competenceId: foreign, ticked: true })), "exam.errors.competences.foreign");
    addBlock(db, other.id, { semester: 1, title: "A" });
    addItems(db, getCurriculum(db, other.id).blocks[0].id, { items: [page(pages.acid)] });
    assert.deepEqual(getCurriculum(db, other.id).blocks[0].items[0].competences, []);
    setTick(db, curriculum.id, { path: pages.acid, competenceId: c[0], ticked: false });
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[1]]);
    assert.ok(block);
  });

  test("they stay when the item is moved, removed and added again, and when the curriculum is written anew", () => {
    const made = school();
    const { curriculum, c, tick, block } = made;
    tick(pages.acid, c[1]);
    moveItem(db, itemOf(made, pages.acid).id, { position: 3 });
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[1]]);
    removeItem(db, itemOf(made, pages.acid).id);
    addItems(db, block.id, { items: [page(pages.acid)] });
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[1]]);
    const written = setCurriculum(db, { curriculumId: curriculum.id, name: "WMC 5", blocks: [{ semester: 2, title: "New", items: [page(pages.cqrs), page(pages.acid)] }] });
    assert.deepEqual([written.competences.length, written.blocks[0].items.map((item) => item.competences)], [4, [[], [c[1]]]]);
  });

  test("they follow a corrected path; another page takes them over only without its own; Undo takes the copy back", async () => {
    const made = school();
    const { curriculum, c, tick } = made;
    tick(pages.acid, c[0]);
    const moved = pages.acid.replace("(01) Architecture", "(07) Design");
    open.remove(pages.acid);
    open.write(moved, "# Page\n");
    await open.rescan();
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[0]], "a dead page keeps them");
    correctHandout(db, everyClass, { kind: "curriculum", id: curriculum.id, from: pages.acid, to: moved });
    assert.deepEqual(itemOf(made, moved).competences, [c[0]]);

    const item = itemOf(made, moved).id;
    const { restore } = withCurriculumChange(db, curriculum.id, () => updateItem(db, item, { path: pages.handout }));
    assert.deepEqual(itemOf(made, pages.handout).competences, [c[0]]);
    restore();
    assert.deepEqual([itemOf(made, moved).competences, ticksOf(db, curriculum.id).pages.has(pages.handout)], [[c[0]], false]);
    tick(pages.cqrs, c[3]);
    removeItem(db, itemOf(made, pages.cqrs).id);
    updateItem(db, item, { path: pages.cqrs });
    assert.deepEqual(itemOf(made, pages.cqrs).competences, [c[3]], "the page's own stand");
    // A planned item given another file in its dialog.
    tick(pages.homework, c[2]);
    open.write("TOPICS/WMC 5/(01) Architecture/(09) CDI again (HW).md", "# Page\n\nText\n");
    await open.rescan();
    setPlanned(db, curriculum.id, { path: pages.homework, newPath: "TOPICS/WMC 5/(01) Architecture/(09) CDI again (HW).md" });
    assert.deepEqual(itemOf(made, "TOPICS/WMC 5/(01) Architecture/(09) CDI again (HW).md").competences, [c[2]]);
  });

  test("a tick somebody else set marks the page as changed, and nothing else", () => {
    const made = school();
    const record = { kind: "curriculum", id: made.curriculum.id };
    openVisit(db, "amaier", record);
    db.prepare("UPDATE planning_visit SET since = '2000-01-01T00:00:00Z'").run();
    recorded(db, record, { username: "bhuber", via: "mcp" }, () => made.tick(pages.cqrs, made.c[0]));
    assert.deepEqual(visitOf(db, "amaier", record).marks.map(({ id, word, by }) => [id, word, by]), [[itemOf(made, pages.cqrs).id, "changed", "bhuber"]]);
  });
});

describe("an online test's competences", () => {
  test("derived from the presentations and technology sheets of its units, a topic's included, beside its own", async () => {
    const units = pool(db);
    const made = school({ items: [page(pages.acid), page(pages.cqrs), { kind: "onlinetest", title: "ACID", categoryIds: [units.acid] }, { kind: "onlinetest", title: "All", categoryIds: [units.topic] }] });
    const { curriculum, c, tick } = made;
    const of = (title) => {
      const item = made.items().find((each) => each.title === title);
      return [numbers(curriculum.id, item.derivedCompetences), numbers(curriculum.id, item.competences)];
    };
    const setupId = made.items()[2].setupId;
    tick(pages.acid, c[0], c[1]);
    tick(pages.cqrs, c[0], c[2]);
    assert.deepEqual([of("ACID"), of("All")], [[[1, 2], []], [[1, 2, 3], []]]);
    setTick(db, curriculum.id, { setupId, competenceId: c[3], ticked: true });
    assert.deepEqual(of("ACID"), [[1, 2], [4]]);
    setTick(db, curriculum.id, { setupId, competenceId: c[3], ticked: false });
    setTick(db, curriculum.id, { path: pages.acid, competenceId: c[1], ticked: false });
    assert.deepEqual(of("ACID"), [[1], []], "it follows the presentation");
    setPlanned(db, curriculum.id, { setupId, categoryIds: [units.cqrs] });
    assert.deepEqual(of("ACID"), [[1, 3], []], "and its units");
    // A technology sheet of the same unit teaches it too; an exercise does not.
    const beside = (kind) => pages.cqrs.replace("(PRES)", `(${kind})`);
    for (const kind of ["TECH", "EXE"]) open.write(beside(kind), "# Page\n");
    await open.rescan();
    addItems(db, getCurriculum(db, curriculum.id).blocks[0].id, { items: [page(beside("TECH")), page(beside("EXE"))] });
    tick(beside("TECH"), c[1]);
    tick(beside("EXE"), c[3]);
    assert.deepEqual(of("ACID"), [[1, 2, 3], []], "and the unit's technology sheet");
    setTick(db, curriculum.id, { path: beside("TECH"), competenceId: c[1], ticked: false });
    // Its own tick goes with the item and comes back with Undo.
    setTick(db, curriculum.id, { setupId, competenceId: c[3], ticked: true });
    const { restore } = withCurriculumChange(db, curriculum.id, () => removeItem(db, made.items()[2].id));
    restore();
    assert.deepEqual(of("ACID"), [[1, 3], [4]]);
  });
});

/** An online test of the course put together by hand, held, with submitted attempts of `usernames`. Answers its id. */
function heldOnlineTest(courseId, questions, usernames) {
  const testId = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'By hand', 'x', 'x')").run(courseId).lastInsertRowid);
  const insert = db.prepare("INSERT INTO test_question (test_id, question_id, position, type, name_de, name_en, text_de, text_en) VALUES (?, ?, ?, 'multichoice', 'x', 'x', 'x', 'x')");
  questions.forEach((id, index) => insert.run(testId, id, index));
  const sitting = Number(db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, created_at) VALUES (?, '2036-10-01T08:00:00Z', '2036-10-01T09:00:00Z', 600, 'x')").run(testId).lastInsertRowid);
  const attempt = db.prepare("INSERT INTO attempt (test_id, sitting_id, username, started_at, deadline, submitted_at, score, question_count) VALUES (?, ?, ?, 'x', 'x', ?, 1, 2)");
  for (const username of usernames) attempt.run(testId, sitting, username, "2036-10-01T08:10:00Z");
  return testId;
}

describe("what a gradebook column assesses", () => {
  test("a planned item's page, a homework's handout chosen by hand, an own tick, a tick added later", () => {
    const made = school();
    const { c, tick } = made;
    const course = made.course();
    tick(pages.homework, c[1], c[2]);
    tick(pages.shorttest, c[0]);
    createFromPanel(db, course, periods, { date: mondays[0], period: 1, itemId: itemOf(made, pages.homework).id }, { at: at(mondays[0]) });
    createFromPanel(db, course, periods, { date: mondays[1], period: 1, itemId: itemOf(made, pages.shorttest).id }, { at: at(mondays[0]) });
    const columns = courseOverview(db, course.id, "ws").columns;
    const homework = columns.find((column) => column.kind === "homework");
    const quickie = columns.find((column) => column.kind === "shorttest");
    assert.deepEqual([assessed(made, homework.id), assessed(made, quickie.id)], [[[2, 3], []], [[1], []]]);
    assert.deepEqual(homework.competences, { inherited: [c[1], c[2]], own: [] }, "the sheet carries it");
    tick(pages.homework, c[3]);
    assert.deepEqual(assessed(made, homework.id), [[2, 3, 4], []], "a later tick counts");

    const byHand = createColumn(db, course.id, { kind: "homework", date: "2036-11-01" });
    assert.deepEqual(assessed(made, byHand.id), [[], []]);
    setHomeworkHandout(db, byHand.id, pages.homework);
    assert.deepEqual(getColumn(db, byHand.id).competences, { inherited: [c[1], c[2], c[3]], own: [] });
    const round = createColumn(db, course.id, { kind: "plusminus", date: "2036-11-02" });
    updateColumn(db, round.id, { competences: [c[3], c[3]] });
    assert.deepEqual(assessed(made, round.id), [[], [4]]);
    updateColumn(db, round.id, { name: "Round" });
    assert.deepEqual(assessed(made, round.id), [[], [4]], "a change that names none leaves them");
    updateColumn(db, round.id, { competences: [] });
    assert.deepEqual(assessed(made, round.id), [[], []]);
  });

  test("an online test: the planned one's, by hand its questions' presentations, and own ticks", () => {
    const units = pool(db);
    const made = school({ items: [page(pages.acid), page(pages.cqrs), { kind: "onlinetest", title: "Quiz", categoryIds: [units.acid] }] });
    const { c, tick, curriculum } = made;
    const course = made.course();
    tick(pages.acid, c[0]);
    tick(pages.cqrs, c[1]);
    setTick(db, curriculum.id, { setupId: made.items()[2].setupId, competenceId: c[2], ticked: true });
    createFromPanel(db, course, periods, { date: mondays[1], period: 1, itemId: made.items()[2].id }, { at: at(mondays[0]) });
    const planned = db.prepare("SELECT test_id FROM course_planned WHERE course_id = ?").get(course.id).test_id;
    assert.deepEqual(assessed(made, `test-${planned}`), [[1, 3], []]);
    const deeper = addQuestions(db, units.cqrs, 1);
    const byHand = heldOnlineTest(course.id, deeper, []);
    assert.deepEqual(assessed(made, `test-${byHand}`), [[2], []]);
    assert.deepEqual(setOnlineCompetences(db, byHand, [c[3]]).competences, { inherited: [c[1]], own: [c[3]] });
    assert.deepEqual(courseOverview(db, course.id, "ws").columns.find((column) => column.testId === byHand).competences, { inherited: [c[1]], own: [c[3]] });
  });

  test("nothing: a project's mark column, a course without a curriculum; another curriculum's stay silent", () => {
    const made = school();
    const { c, tick, curriculum } = made;
    const course = made.course();
    tick(pages.project, c[0]);
    const project = createColumn(db, course.id, { kind: "project", date: "2036-12-01" });
    const mark = createColumn(db, course.id, { kind: "projectmark", date: "2036-11-20", projectId: project.id });
    assert.equal(assessed(made, mark.id), null);
    assert.equal(keyOf(() => updateColumn(db, mark.id, { competences: [c[0]] })), "exam.errors.competences.noMark");
    const round = createColumn(db, course.id, { kind: "plusminus", date: "2036-11-02", competences: [c[3]] });
    const other = createCurriculum(db, { name: "WMC 4" });
    const foreign = addCompetence(db, other.id, { name: "Explain" });
    assert.equal(keyOf(() => updateColumn(db, round.id, { competences: [foreign] })), "exam.errors.competences.foreign");
    updateCourse(db, course.id, { curriculumId: other.id });
    assert.deepEqual(assessedBy(db, getCourse(db, course.id)).get(String(round.id)), { inherited: [], own: [] });
    updateColumn(db, round.id, { competences: [foreign] });
    updateCourse(db, course.id, { curriculumId: curriculum.id });
    assert.deepEqual(assessed(made, round.id), [[], [4]], "back with the curriculum, its own tick is there again");
    updateCourse(db, course.id, { curriculumId: null });
    assert.equal(assessedBy(db, getCourse(db, course.id)).size, 0);
    assert.equal(getColumn(db, round.id).competences, undefined);
    assert.equal(courseOverview(db, course.id, "ws").missing, undefined);
  });

  test("an exam assesses what is ticked on it, and a result's own apply to its student", () => {
    const made = school({ roster: ten });
    const { c } = made;
    const course = made.course();
    const exam = createColumn(db, course.id, { kind: "teacherexam", date: "2036-11-02", competences: [c[0]] });
    assert.deepEqual([exam.kind, exam.mode, exam.categories.length, assessed(made, exam.id)], ["teacherexam", "counts", 7, [[], [1]]]);
    const [a, b] = ten;
    const cell = (username) => courseOverview(db, course.id, "ws").students.find((row) => row.username === username).results[exam.id];
    setResult(db, exam.id, a, { grade: 3 });
    setResult(db, exam.id, b, { grade: 2, competences: [c[2], c[1]] });
    assert.deepEqual([cell(a).competences, cell(b).competences, cell(b).own], [undefined, [c[1], c[2]], false]);
    setResult(db, exam.id, b, { grade: 1 });
    assert.deepEqual(cell(b).competences, [c[1], c[2]], "a new grade leaves them");
    setResult(db, exam.id, a, { grade: 3, competences: [] });
    assert.deepEqual(cell(a).competences, [], "an own empty list is not following the column");
    assert.deepEqual(studentRecord(db, course.id, a).competences.map((each) => each.state), ["open", "open", "open", "open"]);
    setResult(db, exam.id, a, { grade: 3, followColumn: true });
    setResult(db, exam.id, b, { grade: 1, followColumn: true });
    assert.deepEqual([cell(a).competences, cell(b).competences], [undefined, undefined]);
    assert.equal(keyOf(() => setResult(db, exam.id, a, { grade: 3, followColumn: true, competences: [c[0]] })), "exam.errors.gradebook.examFollowColumn");
    const round = createColumn(db, course.id, { kind: "plusminus", date: "2036-11-03" });
    assert.equal(keyOf(() => setResult(db, round.id, a, { grade: 3, competences: [c[0]] })), "exam.errors.gradebook.examOnly");

    const { plan } = applyResults(db, exam.id, [{ username: b, grade: 2, competences: [c[3]] }], { dryRun: true });
    assert.deepEqual([plan[0].before.competences, plan[0].after.competences, cell(b).competences], [undefined, [c[3]], undefined], "checked, not written");
    assert.deepEqual(problemsOf(() => applyResults(db, exam.id, [{ username: b, grade: 2, competences: [999] }])), [["results[0].competences", "exam.errors.competences.foreign"]]);
    assert.deepEqual(problemsOf(() => applyResults(db, round.id, [{ username: b, grade: 2, competences: [c[0]] }])), [["results[0].competences", "exam.errors.gradebook.examOnly"]]);
  });
});

describe("who is missing an assessment", () => {
  /** Nine of ten students with a result in a test that assesses 1 and 2; the third was absent. */
  const absent = () => {
    const made = school({ roster: ten });
    const course = made.course();
    const column = createColumn(db, course.id, { kind: "test", date: "2036-10-10", name: "1st test", maxPoints: 24, competences: [made.c[0], made.c[1]] });
    ten.forEach((username, index) => index !== 2 && setResult(db, column.id, username, { points: 3 + index }));
    return { ...made, column, absent: ten[2] };
  };

  test("the absent student misses both, a bad result counts, what nothing assessed yet is told for the course", () => {
    const made = absent();
    assert.deepEqual(missing(made), [{ [made.absent]: [1, 2] }, [3, 4]]);
    const { competences } = studentRecord(db, made.course().id, made.absent);
    assert.deepEqual(competences.map(({ number, state, columns }) => [number, state, columns]), [[1, "missing", ["1st test"]], [2, "missing", ["1st test"]], [3, "open", []], [4, "open", []]]);
    assert.deepEqual(studentRecord(db, made.course().id, ten[0]).competences[0].columns, ["1st test"]);
    assert.deepEqual(courseOverview(db, made.course().id, "ss").missing.students, { [made.absent]: [made.c[0], made.c[1]] }, "the same in either semester");
    setResult(db, made.column.id, made.absent, { points: 0 });
    assert.deepEqual(missing(made), [{}, [3, 4]]);
    deleteResult(db, made.column.id, made.absent);
    assert.deepEqual(missing(made)[0], { [made.absent]: [1, 2] });
  });

  test("an oral exam closes the gap and opens none; its own list decides", () => {
    const made = absent();
    const { c } = made;
    const exam = createColumn(db, made.course().id, { kind: "teacherexam", date: "2036-12-01", competences: [c[0], c[1]] });
    setResult(db, exam.id, made.absent, { grade: 5 });
    assert.deepEqual(missing(made), [{}, [3, 4]]);
    setResult(db, exam.id, made.absent, { grade: 5, competences: [c[1], c[2]] });
    assert.deepEqual(missing(made), [{ [made.absent]: [1] }, [3, 4]], "competence 3 is no classmate's gap");
    assert.deepEqual(studentRecord(db, made.course().id, made.absent).competences.map((each) => each.state), ["missing", "assessed", "assessed", "open"]);
  });

  test("unreleased counts, a weight of 0 counts, a category not in use does not; an online test only once submitted", () => {
    const made = absent();
    const { c } = made;
    const course = made.course();
    assert.equal(getColumn(db, made.column.id).released, false);
    const quickie = createColumn(db, course.id, { kind: "shorttest", date: "2036-10-11", weight: 0, competences: [c[2]] });
    setResult(db, quickie.id, ten[0], { percent: 10 });
    assert.deepEqual(missing(made)[1], [4]);
    updateCourse(db, course.id, { weights: { ...weights, shortTests: 0, manualTests: 30 } });
    assert.deepEqual(missing(made)[1], [3, 4], "its column is not on the sheet");
    const online = heldOnlineTest(course.id, [], ten.slice(0, 9));
    setOnlineCompetences(db, online, [c[3]]);
    assert.deepEqual(missing(made)[0][ten[9]], [4]);
    db.prepare("INSERT INTO attempt (test_id, sitting_id, username, started_at, deadline, question_count) SELECT test_id, sitting_id, ?, 'x', 'x', 2 FROM attempt LIMIT 1").run(ten[9]);
    assert.deepEqual(missing(made)[0][ten[9]], [4], "begun is not submitted");
    db.prepare("UPDATE attempt SET submitted_at = 'x', score = 0 WHERE username = ?").run(ten[9]);
    assert.equal(missing(made)[0][ten[9]], undefined);
  });

  test("a closed year, a course without a curriculum and a curriculum without competences tell nothing", () => {
    const made = absent();
    const courseId = made.course().id;
    const bare = createCurriculum(db, { name: "Bare" });
    updateCourse(db, courseId, { curriculumId: bare.id });
    assert.equal(missingIn(db, courseId), null);
    updateCourse(db, courseId, { curriculumId: null });
    assert.equal(missingIn(db, courseId), null);
    updateCourse(db, courseId, { curriculumId: made.curriculum.id });
    assert.ok(gradebookView(db, courseId, "ws", { students: false }).missing.notAssessed.length === 2);
    assert.equal(gradebookView(db, courseId, "ws", { students: false }).missing.students, undefined, "no student in the answer without students");
    endYear();
    assert.equal(missingIn(db, courseId), null);
    const overview = courseOverview(db, courseId, "ws");
    assert.deepEqual([overview.missing, overview.columns[0].competences.own.length], [undefined, 2], "the columns still say what they assess");
    assert.ok(!Object.keys(studentRecord(db, courseId, ten[0])).includes("competences"));
  });

  test("a student is told nothing: not in their results, their lesson log or the guide", () => {
    const made = absent();
    setColumnRelease(db, made.column.id, true);
    const exam = createColumn(db, made.course().id, { kind: "teacherexam", date: "2036-09-20", name: "Oral" });
    setResult(db, exam.id, ten[0], { grade: 2, competences: [made.c[2]] });
    made.tick(pages.acid, made.c[0]);
    const now = at(mondays[1]);
    const told = JSON.stringify([
      resultsOf(db, ten[0], { today: "2036-12-01" }),
      studentPlan(made.plan(now), { mayRead: () => true }),
      lessonGuideCourses(db, ten[0], periods, now),
    ]);
    assert.match(told, /Oral/, "the results are there");
    assert.doesNotMatch(told, /ompetence|Synchronize|Students can/);
  });

  test("30 students in 40 columns: who is missing what within a few milliseconds of the sheet", () => {
    const roster = Array.from({ length: 30 }, (_, index) => `s${index}`);
    const made = school({ roster });
    const courseId = made.course().id;
    const stamp = db.prepare("INSERT INTO manual_entry (assessment_id, username, value, points, grade, created_at, updated_at) VALUES (?, ?, 0.5, NULL, NULL, 'x', 'x')");
    for (let index = 0; index < 40; index += 1) {
      const { id } = createColumn(db, courseId, { kind: "homework", date: "2036-10-10", name: `H${index}`, competences: [made.c[index % 4]] });
      roster.forEach((username, at) => at !== index % 30 && stamp.run(id, username));
    }
    const time = (fn) => {
      fn();
      const start = performance.now();
      for (let round = 0; round < 5; round += 1) fn();
      return (performance.now() - start) / 5;
    };
    const spent = time(() => missingIn(db, courseId));
    assert.deepEqual(missing(made), [{}, []]);
    console.log(`missingIn: ${spent.toFixed(1)} ms for 30 students and 40 columns`);
    assert.ok(spent < 250, `${spent} ms`);
  });
});

describe("written as a whole", () => {
  test("ids keep their ticks, a name may be swapped, one left out goes with its ticks; all or nothing", () => {
    const made = school();
    const { curriculum, c, tick } = made;
    tick(pages.acid, c[1], c[2]);
    tick(pages.homework, c[1]);
    const kept = competencesOf(db, curriculum.id);
    const list = [kept[1], { ...kept[0], name: "Secure" }, { ...kept[2], name: "Explain" }].map(({ id, name, description, semester }) => ({ id, name, description, semester }));
    const answer = setCompetences(db, curriculum.id, [...list, { name: "New", semester: null }], { username: "amaier", via: "mcp" });
    assert.deepEqual(answer, { removed: [{ removed: c[3], name: "Synchronize", ticks: 0 }] });
    assert.deepEqual(competencesOf(db, curriculum.id).map(({ id, name }) => [id, name]).slice(0, 3), [[c[1], "Design"], [c[0], "Secure"], [c[2], "Explain"]]);
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[1], c[2]]);
    assert.deepEqual(setCompetences(db, curriculum.id, [{ id: c[2], name: "Explain" }]).removed.map(({ name, ticks }) => [name, ticks]), [["Design", 2], ["Secure", 0], ["New", 0]]);
    assert.deepEqual(competencesOf(db, curriculum.id).map(({ description, semester }) => [description, semester]), [["Students can secure.", 2]], "what is left out of an entry stays");

    const other = createCurriculum(db, { name: "WMC 4" });
    const foreign = addCompetence(db, other.id, { name: "Explain" });
    const bad = [{ id: foreign, name: "a", semester: 1 }, { name: "", semester: 1 }, { name: "A", semester: 1 }, { name: "b", semester: 7, description: "x".repeat(1001) }];
    assert.deepEqual(problemsOf(() => setCompetences(db, curriculum.id, bad)), [
      ["competences[0].id", "exam.errors.competences.foreign"],
      ["competences[1].name", "exam.errors.competences.name"],
      ["competences[2].name", "exam.errors.competences.nameTaken"],
      ["competences[3].description", "exam.errors.competences.description"],
      ["competences[3].semester", "exam.errors.competences.semester"],
    ]);
    assert.deepEqual(problemsOf(() => setCompetences(db, curriculum.id, Array.from({ length: 25 }, (_, index) => ({ name: `n${index}`, semester: 1 })))), [["competences", "exam.errors.competences.limit"]]);
    assert.equal(competencesOf(db, curriculum.id).length, 1);
  });

  test("the ticks of several items at once, an online test by its title; one refused, none stored", () => {
    const made = school({ items: [page(pages.acid), page(pages.cqrs), page(pages.homework), { kind: "onlinetest", title: "Quiz" }] });
    const { curriculum, c, tick } = made;
    tick(pages.acid, c[0]);
    tick(pages.homework, c[3]);
    setTicks(db, curriculum.id, [{ path: pages.acid, competences: [c[1], c[2]] }, { title: "quiz", competences: [c[0]] }]);
    assert.deepEqual(made.items().map((item) => item.competences), [[c[1], c[2]], [], [c[3]], [c[0]]]);
    const bad = [{ path: pages.cqrs, competences: [c[0]] }, { path: "no/such.md", competences: [] }, { title: "None", competences: [999] }];
    assert.deepEqual(problemsOf(() => setTicks(db, curriculum.id, bad)), [
      ["ticks[1].path", "exam.errors.competences.noItemNamed"],
      ["ticks[2].title", "exam.errors.competences.noItemNamed"],
      ["ticks[2].competences", "exam.errors.competences.foreign"],
    ]);
    assert.deepEqual(itemOf(made, pages.cqrs).competences, []);
  });
});

describe("the migration to 062", () => {
  test("keeps every column, result, note, cover and planned row, in a closed year too, and admits the third exam", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-062-"));
    const dbPath = path.join(dir, "exam.sqlite");
    const old = new DatabaseSync(dbPath);
    try {
      old.exec("PRAGMA foreign_keys = ON");
      migrate(old, dbPath, readMigrations().slice(0, 61));
      old.exec(`
        INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES (1, '2025/26', '2025-09-08', '2026-02-16', '2026-07-03', 0), (2, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
        INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '3bhif'), (2, 2, '4bhif');
        INSERT INTO student (username) VALUES ('anna');
        INSERT INTO roster_entry (class_id, username, joined_at) VALUES (1, 'anna', 'x'), (2, 'anna', 'x');
        INSERT INTO course (id, class_id, subject, weights) VALUES (1, 1, 'WMC', '{"manualTests":100}'), (2, 2, 'WMC', '{"manualTests":100}');
        INSERT INTO assessment (id, course_id, kind, name, held_on, max_points, created_at, project_id, released_at, weight, exam_mode) VALUES
          (3, 1, 'test', 'old', '2026-03-04', 24, 'x', NULL, 'y', 150, NULL), (4, 1, 'requestexam', 'old exam', '2026-03-05', NULL, 'x', NULL, NULL, 100, 'replaces'),
          (6, 2, 'project', 'Webshop', '2026-11-20', NULL, 'x', NULL, NULL, 100, NULL), (7, 2, 'projectmark', 'check', '2026-11-10', NULL, 'x', 6, NULL, 100, NULL),
          (8, 2, 'determinationexam', 'exam', '2026-11-21', NULL, 'x', NULL, NULL, 90, 'counts');
        INSERT INTO manual_entry (id, assessment_id, username, value, points, grade, created_at, updated_at, exam_mode) VALUES
          (10, 3, 'anna', 0.5, 12, NULL, 'x', 'x', NULL), (11, 4, 'anna', 0.7, NULL, 3, 'x', 'x', 'counts'), (12, 7, 'anna', 1, NULL, NULL, 'x', 'x', NULL), (13, 8, 'anna', 1, NULL, 1, 'x', 'x', NULL);
        INSERT INTO assessment_cover VALUES (4, 'homework'), (8, 'manualTests');
        INSERT INTO result_cover VALUES (11, 'projects');
        INSERT INTO result_note (assessment_id, username, text, created_at, updated_at) VALUES (3, 'anna', 'kept', 'x', 'x');
        INSERT INTO course_planned (id, course_id, path, state, kind, assessment_id) VALUES (5, 2, 'a (PROJ).md', 'created', 'project', 6);
        UPDATE school_year SET closed_at = '2026-07-10T00:00:00Z' WHERE id = 1;`);
      const rows = (sql) => old.prepare(sql).all().map((row) => ({ ...row }));
      const tables = ["assessment", "manual_entry", "assessment_cover", "result_cover", "result_note", "course_planned"];
      const read = () => Object.fromEntries(tables.map((table) => [table, rows(`SELECT * FROM ${table} ORDER BY 1, 2`)]));
      const schema = () => rows("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT IN ('assessment', 'manual_entry') AND name NOT LIKE '%competence%' ORDER BY type, name");
      const before = { ...read(), schema: schema() };
      assert.deepEqual(migrate(old, dbPath), { from: 61, to: readMigrations().length });
      const after = read();
      assert.deepEqual({ ...after, manual_entry: after.manual_entry.map(({ own_competences: own, ...row }) => (assert.equal(own, 0), row)) }, Object.fromEntries(tables.map((table) => [table, before[table]])));
      assert.deepEqual(schema(), before.schema, "every other table, index and trigger is word for word what it was");
      assert.deepEqual(rows("PRAGMA foreign_key_check"), []);
      assert.equal(old.prepare("PRAGMA legacy_alter_table").get().legacy_alter_table, 0);
      assert.throws(() => old.exec("UPDATE assessment SET name = 'x' WHERE id = 3"), /school year closed/);
      old.exec("INSERT INTO assessment (course_id, kind, name, held_on, created_at, exam_mode) VALUES (2, 'teacherexam', 'x', '2026-12-01', 'x', 'counts')");
      assert.throws(() => old.exec("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (2, 'teacherexam', 'x', '2026-12-01', 'x')"), /CHECK/, "an exam needs its mode");
      assert.throws(() => old.exec("UPDATE assessment SET exam_mode = 'counts' WHERE id = 6"), /CHECK/);
    } finally {
      old.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the third kind of exam", () => {
  test("an oral exam required by the teacher computes like one on request, in both modes", () => {
    const made = school({ roster: ten });
    const courseId = made.course().id;
    const manual = createColumn(db, courseId, { kind: "test", date: "2036-10-10" });
    const proposal = (kind, mode) => {
      const exam = createColumn(db, courseId, { kind, date: "2036-10-12", mode, categories: ["manualTests"] });
      setResult(db, manual.id, ten[0], { percent: 60 });
      setResult(db, exam.id, ten[0], { grade: 4 });
      const { categories, proposal: found } = studentRecord(db, courseId, ten[0]).semesters.ws;
      deleteColumn(db, exam.id);
      return [Math.round(categories.manualTests.fraction * 1e4) / 1e4, found.grade];
    };
    assert.deepEqual(proposal("teacherexam", "counts"), [0.5825, 4]);
    for (const mode of ["counts", "replaces"]) assert.deepEqual(proposal("teacherexam", mode), proposal("requestexam", mode));
  });
});
