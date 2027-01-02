/**
 * Competences (`competences`, curriculum-competences design D1 to D5, D8),
 * unit by unit: a line's list with its refusals and Undo, the ticks of pages
 * and online tests and what follows a page, what a block covers, what a
 * column assesses, who is missing what, writing over MCP as a whole, and the
 * migration with the third kind of exam.
 *
 * Competences belong to a line of a curriculum (`curriculum-lines`): the
 * fixture's curriculum gets the line `Standard` as its default line, which
 * its class follows, and its block covers every competence there unless a
 * test says otherwise.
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
  addLegalCompetence,
  assessedBy,
  competenceLimit,
  competencesOf,
  competencesOfCourse,
  coverageOf,
  legalCompetenceLimit,
  legalCompetencesOf,
  moveCompetence,
  moveLegalCompetence,
  removeCompetence,
  removeLegalCompetence,
  setBlockCompetences,
  setCompetences,
  setCover,
  setLegalCompetences,
  setTick,
  setTicks,
  tickCounts,
  ticksOf,
  updateCompetence,
  updateLegalCompetence,
} from "../exam/competences.js";
import { addBlock, addItems, createCurriculum, deleteCurriculum, getCurriculum, listCurricula, moveItem, removeItem, setCurriculum, setPlanned, updateItem } from "../exam/curriculum.js";
import { migrate, readMigrations } from "../exam/db.js";
import { applyResults, courseOverview, createColumn, deleteColumn, deleteResult, getColumn, missingAndCoverage, missingIn, resultsOf, setColumnRelease, setOnlineCompetences, setResult, studentRecord, updateColumn } from "../exam/gradebook.js";
import { gradebookView } from "../exam/actions.js";
import { lessonGuideCourses } from "../exam/guide.js";
import { setHomeworkHandout } from "../exam/homework.js";
import { createFromPanel, studentPlan, usePlanPeriods } from "../exam/plan.js";
import { openVisit, recorded, visitOf } from "../exam/planning-marks.js";
import { correctHandout } from "../exam/references.js";
import { createLine, cutLoose, defaultLineId, followLine, setDefaultLine, withLineChange } from "../exam/lines.js";
import { withCurriculumChange, withoutLegalCompetence } from "../exam/undo.js";
import { regulationFor } from "../exam/regulations.js";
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

/** The competences of a curriculum's default line. */
const held = (curriculumId) => competencesOf(db, curriculumId, defaultLineId(db, curriculumId));
/** Gives curriculum `curriculumId` the line `name` as its default line; answers the line's id. */
function lined(curriculumId, name = "Standard") {
  const line = createLine(db, curriculumId, { name });
  setDefaultLine(db, curriculumId, line);
  return line;
}

/**
 * The school with a curriculum whose default line `Standard` holds four
 * competences: two in the first semester, two in the second. Its block covers
 * all four there. Answers its fixture with `line`, the line's id, and `c`,
 * their ids.
 */
function school(options = {}) {
  const made = plannedSchool(db, {
    items: [page(pages.acid), page(pages.cqrs), page(pages.homework), page(pages.shorttest), page(pages.test), page(pages.project), { kind: "text", text: "Revision" }, { kind: "divider" }],
    weights,
    ...options,
  });
  const line = lined(made.curriculum.id);
  const c = ["Explain", "Design", "Secure", "Synchronize"].map((name, index) => addCompetence(db, line, { grade: 5, name, semester: index < 2 ? 1 : 2, description: `Students can ${name.toLowerCase()}.` }));
  setBlockCompetences(db, line, made.block.id, c);
  const tick = (corpusPath, ...ids) => ids.forEach((competenceId) => setTick(db, line, { path: corpusPath, competenceId, ticked: true }));
  return { ...made, line, c, tick };
}
const numbers = (curriculumId, ids) => ids.map((id) => held(curriculumId).find((competence) => competence.id === id).number);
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
    const { curriculum, line } = school();
    assert.deepEqual(
      held(curriculum.id).map(({ number, name, description, semester }) => [number, name, description, semester]),
      [
        [1, "Explain", "Students can explain.", 1],
        [2, "Design", "Students can design.", 1],
        [3, "Secure", "Students can secure.", 2],
        [4, "Synchronize", "Students can synchronize.", 2],
      ]
    );
    addCompetence(db, line, { grade: 5, name: "Simple programs", semester: null });
    assert.deepEqual([held(curriculum.id)[4].semester, held(curriculum.id)[4].description], [null, ""]);
    assert.equal(listCurricula(db).find((each) => each.id === curriculum.id).competences, 5);
    assert.equal(getCurriculum(db, curriculum.id).competences.length, 5);
  });

  test("refused: no name, a long one, one taken in any case, a long description, an unknown semester, a twenty-fifth", () => {
    const { curriculum, c, line } = school();
    const add = (input) => keyOf(() => addCompetence(db, line, { grade: 5, ...input }));
    assert.equal(add({ name: "  " }), "exam.errors.competences.name");
    assert.equal(add({ name: "x".repeat(81) }), "exam.errors.competences.name");
    assert.equal(add({ name: "explain" }), "exam.errors.competences.nameTaken");
    addCompetence(db, line, { grade: 5, name: "Überprüfen" });
    assert.equal(add({ name: "überprüfen" }), "exam.errors.competences.nameTaken", "an umlaut too");
    assert.equal(add({ name: "ok", description: "x".repeat(1001) }), "exam.errors.competences.description");
    assert.equal(add({ name: "ok", semester: 3 }), "exam.errors.competences.semester");
    assert.equal(keyOf(() => updateCompetence(db, line, c[1], { name: "EXPLAIN" })), "exam.errors.competences.nameTaken");
    updateCompetence(db, line, c[0], { name: "EXPLAIN" });
    assert.equal(held(curriculum.id)[0].name, "EXPLAIN", "its own name in another case is free");
    for (let count = 5; count < competenceLimit; count += 1) addCompetence(db, line, { grade: 5, name: `more ${count}`, description: "x".repeat(1000) });
    assert.equal(add({ name: "one too many" }), "exam.errors.competences.limit");
    assert.equal(held(curriculum.id).length, 24);
  });

  test("two curricula share none; a deleted course and a closed year leave them, the curriculum's deletion takes them", () => {
    const made = school();
    const other = createCurriculum(db, { name: "WMC 4" });
    addCompetence(db, lined(other.id), { grade: 5, name: "Explain" });
    updateCompetence(db, made.line, made.c[0], { name: "Something else" });
    assert.equal(held(other.id)[0].name, "Explain");
    const column = createColumn(db, made.course().id, { kind: "plusminus", date: "2036-10-01", competences: [made.c[0]] });
    setResult(db, column.id, "if150001", { grade: 2 });
    const exam = createColumn(db, made.course().id, { kind: "teacherexam", date: "2036-10-02" });
    setResult(db, exam.id, "if150001", { grade: 2, competences: [made.c[1]] });
    endYear();
    assert.equal(held(made.curriculum.id).length, 4);
    assert.throws(() => db.prepare("DELETE FROM assessment_competence").run(), /school year closed/, "a closed year keeps its ticks");
    assert.throws(() => db.prepare("INSERT INTO assessment_competence VALUES (?, ?)").run(column.id, made.c[1]), /school year closed/);
    deleteCurriculum(db, made.curriculum.id);
    for (const table of ["assessment_competence", "result_competence"]) assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, `a closed year does not keep a curriculum: ${table}`);
    assert.equal(held(made.curriculum.id).length, 0);
    assert.equal(held(other.id).length, 1);
  });

  test("moved, renamed, given another semester; its author is kept", () => {
    const { curriculum, c, line } = school();
    const names = () => held(curriculum.id).map((each) => each.name);
    moveCompetence(db, line, c[3], { position: 0 });
    assert.deepEqual(names(), ["Synchronize", "Explain", "Design", "Secure"]);
    moveCompetence(db, line, c[3], { position: 3 });
    assert.deepEqual(names(), ["Explain", "Design", "Secure", "Synchronize"]);
    assert.equal(keyOf(() => moveCompetence(db, line, c[3], { position: 4 })), "exam.errors.curriculum.position");
    updateCompetence(db, line, c[1], { semester: null, description: "Now\r\nwith two lines" }, { username: "amaier", via: "mcp" });
    assert.deepEqual({ ...db.prepare("SELECT semester, description, written_by, written_via FROM line_competence WHERE line_id = ? AND competence_id = ?").get(line, c[1]) }, { semester: null, description: "Now\nwith two lines", written_by: "amaier", written_via: "mcp" });
    assert.equal(keyOf(() => updateCompetence(db, line, 999, { name: "x" })), "exam.errors.competences.none");
  });

  test("removing takes every tick, counted; Undo brings the competence back at its place with all of them", () => {
    const made = school();
    const { curriculum, c, tick, line } = made;
    tick(pages.acid, c[1]);
    tick(pages.homework, c[1], c[2]);
    const course = made.course();
    const exam = createColumn(db, course.id, { kind: "requestexam", date: "2036-10-02", competences: [c[1]] });
    setResult(db, exam.id, "if150001", { grade: 3, competences: [c[1], c[2]] });
    assert.deepEqual(tickCounts(db, curriculum.id, line), { [c[0]]: 0, [c[1]]: 4, [c[2]]: 2, [c[3]]: 0 });
    const { answer, restore } = withLineChange(db, { lineId: line }, () => removeCompetence(db, line, c[1]));
    assert.deepEqual(answer, { removed: c[1], name: "Design", ticks: 4, pageTicks: 2, columnTicks: 2 });
    assert.deepEqual(held(curriculum.id).map((each) => [each.number, each.name]), [[1, "Explain"], [2, "Secure"], [3, "Synchronize"]]);
    assert.deepEqual(itemOf(made, pages.acid).competences, []);
    restore();
    assert.deepEqual(held(curriculum.id).map((each) => each.id), c);
    assert.equal(tickCounts(db, curriculum.id, line)[c[1]], 4);
    assert.deepEqual(courseOverview(db, course.id, "ws").students[0].results[exam.id].competences, [c[1], c[2]]);

    const again = withLineChange(db, { lineId: line }, () => removeCompetence(db, line, c[1]));
    deleteColumn(db, exam.id);
    addCompetence(db, line, { grade: 5, name: "design" });
    assert.equal(keyOf(again.restore), "exam.errors.undo.changed", "its name is taken");
    removeCompetence(db, line, held(curriculum.id).at(-1).id);
    again.restore();
    assert.equal(tickCounts(db, curriculum.id, line)[c[1]], 2, "what the column held is gone with it");
  });
});

describe("the competences of a line", () => {
  test("each line its own list: alike names are two competences, a copy holds the same under their ids and words them apart, the school's standard holds none", () => {
    const { curriculum, c, line } = school();
    const gunter = createLine(db, curriculum.id, { name: "Gunter" }, { username: "gunter" });
    assert.deepEqual(competencesOf(db, curriculum.id, gunter), [], "a new line starts empty");
    const kafka = [line, gunter].map((id) => addCompetence(db, id, { grade: 5, name: "Kafka" }));
    assert.notEqual(kafka[0], kafka[1], "two lines name alike: two competences");
    assert.deepEqual(competencesOf(db, curriculum.id, gunter).map((each) => [each.label, each.name]), [["5.–.1", "Kafka"]]);

    const copy = createLine(db, curriculum.id, { name: "Maier", copyOf: line }, { username: "amaier" });
    assert.deepEqual(competencesOf(db, curriculum.id, copy).map((each) => each.id), held(curriculum.id).map((each) => each.id));
    updateCompetence(db, copy, c[0], { name: "Explain in depth", semester: 2 });
    moveCompetence(db, copy, c[3], { position: 0 });
    removeCompetence(db, copy, kafka[0]);
    assert.deepEqual(competencesOf(db, curriculum.id, copy).map((each) => [each.name, each.semester]), [["Synchronize", 2], ["Explain in depth", 2], ["Design", 1], ["Secure", 2]]);
    assert.deepEqual(held(curriculum.id).map((each) => [each.name, each.semester]), [["Explain", 1], ["Design", 1], ["Secure", 2], ["Synchronize", 2], ["Kafka", 1]], "the line it was copied from is as it was");
    addCompetence(db, copy, { grade: 5, name: "Only Maier" });
    assert.equal(held(curriculum.id).length, 5);

    // The school's standard holds none; a write that names no line is refused, and so is one for a competence the line does not hold.
    assert.deepEqual([competencesOf(db, curriculum.id), competencesOf(db, curriculum.id, null)], [[], []]);
    assert.equal(keyOf(() => addCompetence(db, null, { grade: 5, name: "For the school" })), "exam.errors.lines.none");
    assert.equal(keyOf(() => setCompetences(db, undefined, [])), "exam.errors.lines.none");
    assert.equal(keyOf(() => updateCompetence(db, gunter, c[0], { name: "x" })), "exam.errors.competences.none");
    assert.equal(keyOf(() => removeCompetence(db, gunter, c[0])), "exam.errors.competences.none");
    assert.deepEqual(problemsOf(() => setCompetences(db, gunter, [{ id: c[0], name: "Explain" }])), [["competences[0].id", "exam.errors.competences.foreign"]]);
    // Read with the line: the default line where none is named.
    assert.equal(listCurricula(db).find((each) => each.id === curriculum.id).competences, 5);
    assert.deepEqual(getCurriculum(db, curriculum.id).competences.map((each) => each.id), held(curriculum.id).map((each) => each.id));
    assert.deepEqual(getCurriculum(db, curriculum.id, null, { lineId: gunter }).competences.map((each) => each.name), ["Kafka"]);
    // The limit counts within a line.
    for (let count = 5; count < competenceLimit; count += 1) addCompetence(db, line, { grade: 5, name: `more ${count}` });
    assert.equal(keyOf(() => addCompetence(db, line, { grade: 5, name: "one too many" })), "exam.errors.competences.limit");
    addCompetence(db, gunter, { grade: 5, name: "one more for Gunter" });
  });

  test("removed from one line its ticks on pages go there alone; the ticks of columns and results go with the last line that holds it", () => {
    const made = school();
    const { curriculum, c, tick, line } = made;
    tick(pages.acid, c[1]);
    const column = createColumn(db, made.course().id, { kind: "plusminus", date: "2036-10-01", competences: [c[1]] });
    const copy = createLine(db, curriculum.id, { name: "Maier", copyOf: line });
    assert.deepEqual(ticksOf(db, curriculum.id, copy).pages.get(pages.acid), [c[1]], "a copy takes the ticks along");
    assert.deepEqual([tickCounts(db, curriculum.id, line)[c[1]], tickCounts(db, curriculum.id, copy)[c[1]]], [1, 1], "the column's tick goes with neither while the other holds it");
    const columnTicks = () => db.prepare("SELECT COUNT(*) AS n FROM assessment_competence WHERE assessment_id = ?").get(column.id).n;

    assert.deepEqual(removeCompetence(db, line, c[1]), { removed: c[1], name: "Design", ticks: 1, pageTicks: 1, columnTicks: 0 });
    assert.deepEqual(itemOf(made, pages.acid).competences, []);
    assert.deepEqual(ticksOf(db, curriculum.id, copy).pages.get(pages.acid), [c[1]], "the other line's tick stays");
    assert.equal(columnTicks(), 1);
    assert.deepEqual(assessedBy(db, made.course()).get(String(column.id)), { inherited: [], own: [] }, "stored, but the class's line does not hold it");
    assert.equal(tickCounts(db, curriculum.id, copy)[c[1]], 2);

    assert.deepEqual(removeCompetence(db, copy, c[1]), { removed: c[1], name: "Design", ticks: 2, pageTicks: 1, columnTicks: 1 });
    assert.equal(columnTicks(), 0);
    assert.equal(db.prepare("SELECT 1 FROM competence WHERE id = ?").get(c[1]), undefined, "no line holds it: it is none");
  });
});

describe("what a block covers in a line", () => {
  test("a tick needs a block of the page that covers the competence; the refusal names the page's blocks; another line carries nothing", () => {
    const made = school();
    const { curriculum, c, tick, line, block } = made;
    const maier = createLine(db, curriculum.id, { name: "Maier", copyOf: line });
    assert.deepEqual(setBlockCompetences(db, line, block.id, [c[1], c[0]]), { blockId: block.id, competences: [c[0], c[1]], ticks: 0 });
    tick(pages.acid, c[0], c[1]);
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[0], c[1]]);
    const [key, params] = refusal(() => setTick(db, line, { path: pages.acid, competenceId: c[2], ticked: true }));
    assert.deepEqual([key, params.blocks, params.competence], ["exam.errors.competences.notCovered", "Architecture", "Secure"]);
    try {
      setTick(db, line, { path: pages.acid, competenceId: c[2], ticked: true });
    } catch (error) {
      assert.deepEqual(error.blocks, [{ id: block.id, title: "Architecture" }]);
    }
    assert.deepEqual(problemsOf(() => setTicks(db, line, [{ path: pages.acid, competences: [c[0], c[3]] }, { path: pages.cqrs, competences: [c[1]] }])), [["ticks[0].competences", "exam.errors.competences.notCovered"]]);
    assert.deepEqual([itemOf(made, pages.acid).competences, itemOf(made, pages.cqrs).competences], [[c[0], c[1]], []], "all or nothing");
    setTick(db, line, { path: pages.acid, competenceId: c[2], ticked: false });
    // What the page shows: its ticks, and what can be ticked on it.
    const shown = getCurriculum(db, curriculum.id).blocks[0];
    assert.deepEqual([shown.covers, shown.items[0].coverable], [[c[0], c[1]], [c[0], c[1]]]);

    // `Maier` holds the same competences and covers all four, and has ticked none of them.
    assert.equal(ticksOf(db, curriculum.id, maier).pages.has(pages.acid), false);
    const theirs = getCurriculum(db, curriculum.id, null, { lineId: maier }).blocks[0];
    assert.deepEqual([theirs.covers, theirs.items[0].competences], [c, []]);
    setTick(db, maier, { path: pages.acid, competenceId: c[2], ticked: true });
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[0], c[1]], "a tick of one line is none of the other");

    // Refused: a competence the line does not hold, a block of another curriculum, no list.
    const gunter = createLine(db, curriculum.id, { name: "Gunter" });
    const kafka = addCompetence(db, gunter, { grade: 5, name: "Kafka" });
    assert.equal(keyOf(() => setBlockCompetences(db, line, block.id, [c[0], kafka])), "exam.errors.competences.foreign");
    assert.equal(keyOf(() => setCover(db, line, block.id, kafka, true)), "exam.errors.competences.foreign");
    assert.equal(keyOf(() => setTick(db, line, { path: pages.acid, competenceId: kafka, ticked: true })), "exam.errors.competences.foreign");
    const other = createCurriculum(db, { name: "WMC 4" });
    const foreign = addBlock(db, other.id, { grade: 4, semester: 1, title: "A" }).blocks[0];
    assert.equal(keyOf(() => setBlockCompetences(db, line, foreign.id, [])), "exam.errors.curriculum.noBlock");
    assert.equal(keyOf(() => setBlockCompetences(db, line, block.id, c[0])), "exam.errors.competences.ids");
    assert.equal(keyOf(() => setCover(db, line, block.id, c[0], "yes")), "exam.errors.competences.ticked");
    assert.deepEqual(getCurriculum(db, curriculum.id).blocks[0].covers, [c[0], c[1]], "nothing of it was stored");
  });

  test("a link that goes takes its ticks on the block's pages and online tests, unless another block of the page covers it too", () => {
    const made = school({ items: [page(pages.acid), page(pages.cqrs), { kind: "onlinetest", title: "Quiz" }] });
    const { curriculum, c, tick, line, block } = made;
    tick(pages.acid, c[0], c[1]);
    tick(pages.cqrs, c[1]);
    setTick(db, line, { setupId: made.items()[2].setupId, competenceId: c[1], ticked: true });
    const repetition = addBlock(db, curriculum.id, { grade: 5, semester: 2, title: "Repetition" }).blocks.find((each) => each.title === "Repetition");
    addItems(db, repetition.id, { items: [page(pages.acid)] });
    assert.deepEqual(refusal(() => setTick(db, line, { path: pages.acid, competenceId: c[0], ticked: true }))[0], null, "one block that covers it is enough");
    setCover(db, line, repetition.id, c[1], true);
    // The page of both blocks keeps its tick while `Repetition` covers it; the page and the test of `Architecture` alone lose theirs.
    assert.deepEqual(setCover(db, line, block.id, c[1], false), { blockId: block.id, competences: [c[0], c[2], c[3]], ticks: 2 });
    assert.deepEqual(made.items().map((item) => item.competences), [[c[0], c[1]], [], []]);
    assert.deepEqual(setCover(db, line, repetition.id, c[1], false), { blockId: repetition.id, competences: [], ticks: 1 });
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[0]]);
    assert.equal(refusal(() => setTick(db, line, { path: pages.acid, competenceId: c[1], ticked: true }))[1].blocks, "Architecture, Repetition");
    // Undo puts the link and its ticks back.
    const { answer, restore } = withLineChange(db, { lineId: line }, () => setBlockCompetences(db, line, block.id, []));
    assert.deepEqual([answer.competences, answer.ticks, itemOf(made, pages.acid).competences], [[], 1, []]);
    restore();
    assert.deepEqual([getCurriculum(db, curriculum.id).blocks[0].covers, itemOf(made, pages.acid).competences], [[c[0], c[2], c[3]], [c[0]]]);
  });
});

describe("the line a course's class follows", () => {
  test("the default line, a line chosen for the class, its own copy, and none: then the course owes nothing", () => {
    const made = school({ roster: ten });
    const { curriculum, c, tick, line } = made;
    const { cohort } = made.course();
    tick(pages.homework, c[0]);
    const column = createColumn(db, made.course().id, { kind: "plusminus", date: "2036-10-01", competences: [c[3]] });
    const homework = createColumn(db, made.course().id, { kind: "homework", date: "2036-10-02" });
    setHomeworkHandout(db, homework.id, pages.homework);
    const of = (id) => assessedBy(db, made.course()).get(String(id));
    assert.deepEqual([competencesOfCourse(db, made.course()).map((each) => each.id), of(column.id), of(homework.id)], [c, { inherited: [], own: [c[3]] }, { inherited: [c[0]], own: [] }]);

    // `Gunter` holds neither the fourth nor a tick on the homework's page.
    const gunter = createLine(db, curriculum.id, { name: "Gunter", copyOf: line }, { username: "gunter" });
    removeCompetence(db, gunter, c[3]);
    setTicks(db, gunter, [{ path: pages.homework, competences: [c[1]] }]);
    assert.equal(followLine(db, cohort, curriculum.id, gunter).followed, true);
    assert.deepEqual([competencesOfCourse(db, made.course()).map((each) => each.id), of(column.id), of(homework.id)], [c.slice(0, 3), { inherited: [], own: [] }, { inherited: [c[1]], own: [] }]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment_competence WHERE assessment_id = ?").get(column.id).n, 1, "the tick stays stored");
    assert.deepEqual(missingIn(db, made.course().id).notAssessed, c.slice(0, 3), "what the line does not hold is not owed");
    followLine(db, cohort, curriculum.id, line);
    assert.deepEqual([of(column.id), of(homework.id)], [{ inherited: [], own: [c[3]] }, { inherited: [c[0]], own: [] }], "it counts again once the class follows a line that holds it");

    // Planned for itself: the class's copy, which words a competence for the class alone.
    const loose = cutLoose(db, cohort, curriculum.id, { username: "amaier" });
    assert.deepEqual([loose.cut, loose.from], [true, { id: line, name: "Standard" }]);
    updateCompetence(db, loose.lineId, c[0], { name: "Explain to 5AHIF" });
    assert.deepEqual([courseOverview(db, made.course().id, "ws").competences[0].name, held(curriculum.id)[0].name], ["Explain to 5AHIF", "Explain"]);
    assert.deepEqual(competencesOf(db, curriculum.id, loose.lineId)[0], { ...competencesOf(db, curriculum.id, loose.lineId)[0], changed: true, lineName: "Explain" });
    assert.deepEqual(of(homework.id), { inherited: [c[0]], own: [] }, "the copy took the line's ticks along");

    // Back to a line, and then none at all: no default line and none chosen.
    assert.equal(followLine(db, cohort, curriculum.id, line).followed, false, "the copy would go: asked first");
    assert.equal(followLine(db, cohort, curriculum.id, line, { confirm: true }).followed, true);
    db.prepare("DELETE FROM class_line").run();
    setDefaultLine(db, curriculum.id, null);
    assert.deepEqual(competencesOfCourse(db, made.course()), []);
    assert.equal(missingIn(db, made.course().id), null);
    assert.equal(courseOverview(db, made.course().id, "ws").missing, undefined);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment_competence WHERE assessment_id = ?").get(column.id).n, 1);
  });

  test("an online test derives from the ticks of the line: two lines, two answers, and the column follows the class's", () => {
    const units = pool(db);
    const made = school({ items: [page(pages.acid), { kind: "onlinetest", title: "ACID", categoryIds: [units.acid] }] });
    const { curriculum, c, tick, line } = made;
    const maier = createLine(db, curriculum.id, { name: "Maier", copyOf: line });
    tick(pages.acid, c[0], c[1]);
    setTick(db, maier, { path: pages.acid, competenceId: c[0], ticked: true });
    const derived = (lineId) => getCurriculum(db, curriculum.id, null, { lineId }).blocks[0].items[1].derivedCompetences;
    assert.deepEqual([derived(line), derived(maier)], [[c[0], c[1]], [c[0]]]);
    const course = made.course();
    createFromPanel(db, course, periods, { date: mondays[1], period: 1, itemId: made.items()[1].id }, { at: at(mondays[0]) });
    const planned = db.prepare("SELECT test_id FROM course_planned WHERE course_id = ?").get(course.id).test_id;
    const inherited = () => assessedBy(db, made.course()).get(`test-${planned}`).inherited;
    assert.deepEqual(inherited(), [c[0], c[1]]);
    followLine(db, course.cohort, curriculum.id, maier);
    assert.deepEqual(inherited(), [c[0]]);
  });
});

describe("ticks of a curriculum's pages", () => {
  test("several on one page, the same page twice, none on a text or a divider, none in another curriculum", () => {
    const made = school();
    const { curriculum, c, tick, block, line } = made;
    tick(pages.acid, c[1], c[0]);
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[0], c[1]], "in the competences' order");
    addBlock(db, curriculum.id, { grade: 5, semester: 2, title: "Repetition" });
    addItems(db, getCurriculum(db, curriculum.id).blocks[1].id, { items: [page(pages.homework)] });
    tick(pages.homework, c[2]);
    assert.deepEqual(getCurriculum(db, curriculum.id).blocks.map((each) => each.items.find((item) => item.path === pages.homework).competences), [[c[2]], [c[2]]]);
    const [text, divider] = made.items().slice(6);
    assert.deepEqual([text.competences, divider.competences], [undefined, undefined]);
    assert.equal(keyOf(() => setTick(db, line, { path: "Revision", competenceId: c[0], ticked: true })), "exam.errors.competences.noItem");
    assert.equal(keyOf(() => setTick(db, line, { competenceId: c[0], ticked: true })), "exam.errors.competences.noItem");
    assert.equal(keyOf(() => setTick(db, line, { path: pages.handout, competenceId: c[0], ticked: true })), "exam.errors.competences.noItem", "a page that is no item");
    const other = createCurriculum(db, { name: "WMC 4" });
    const foreign = addCompetence(db, lined(other.id), { grade: 5, name: "Explain" });
    assert.equal(keyOf(() => setTick(db, line, { path: pages.acid, competenceId: foreign, ticked: true })), "exam.errors.competences.foreign");
    addBlock(db, other.id, { grade: 5, semester: 1, title: "A" });
    addItems(db, getCurriculum(db, other.id).blocks[0].id, { items: [page(pages.acid)] });
    assert.deepEqual(getCurriculum(db, other.id).blocks[0].items[0].competences, []);
    setTick(db, line, { path: pages.acid, competenceId: c[0], ticked: false });
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[1]]);
    assert.ok(block);
  });

  test("they stay when the item is moved, removed and added again, and when the curriculum is written anew", () => {
    const made = school();
    const { curriculum, c, tick, block, line } = made;
    tick(pages.acid, c[1]);
    moveItem(db, itemOf(made, pages.acid).id, { position: 3 });
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[1]]);
    removeItem(db, itemOf(made, pages.acid).id);
    addItems(db, block.id, { items: [page(pages.acid)] });
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[1]]);
    const written = setCurriculum(db, { curriculumId: curriculum.id, name: "WMC 5", blocks: [{ grade: 5, semester: 2, title: "New", items: [page(pages.cqrs), page(pages.acid)] }] });
    assert.deepEqual([written.competences.length, written.blocks[0].items.map((item) => item.competences)], [4, [[], [c[1]]]]);
  });

  test("they follow a corrected path; another page takes them over only without its own; Undo takes the copy back", async () => {
    const made = school();
    const { curriculum, c, tick, line } = made;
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
    assert.deepEqual([itemOf(made, moved).competences, ticksOf(db, curriculum.id, line).pages.has(pages.handout)], [[c[0]], false]);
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
    const { curriculum, c, tick, line } = made;
    const of = (title) => {
      const item = made.items().find((each) => each.title === title);
      return [numbers(curriculum.id, item.derivedCompetences), numbers(curriculum.id, item.competences)];
    };
    const setupId = made.items()[2].setupId;
    tick(pages.acid, c[0], c[1]);
    tick(pages.cqrs, c[0], c[2]);
    assert.deepEqual([of("ACID"), of("All")], [[[1, 2], []], [[1, 2, 3], []]]);
    setTick(db, line, { setupId, competenceId: c[3], ticked: true });
    assert.deepEqual(of("ACID"), [[1, 2], [4]]);
    setTick(db, line, { setupId, competenceId: c[3], ticked: false });
    setTick(db, line, { path: pages.acid, competenceId: c[1], ticked: false });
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
    setTick(db, line, { path: beside("TECH"), competenceId: c[1], ticked: false });
    // Its own tick goes with the item and comes back with Undo.
    setTick(db, line, { setupId, competenceId: c[3], ticked: true });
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
    const { c, tick, line } = made;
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
    const { c, tick, curriculum, line } = made;
    const course = made.course();
    tick(pages.acid, c[0]);
    tick(pages.cqrs, c[1]);
    setTick(db, line, { setupId: made.items()[2].setupId, competenceId: c[2], ticked: true });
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
    const { c, tick, curriculum, line } = made;
    const course = made.course();
    tick(pages.project, c[0]);
    const project = createColumn(db, course.id, { kind: "project", date: "2036-12-01" });
    const mark = createColumn(db, course.id, { kind: "projectmark", date: "2036-11-20", projectId: project.id });
    assert.equal(assessed(made, mark.id), null);
    assert.equal(keyOf(() => updateColumn(db, mark.id, { competences: [c[0]] })), "exam.errors.competences.noMark");
    const round = createColumn(db, course.id, { kind: "plusminus", date: "2036-11-02", competences: [c[3]] });
    const other = createCurriculum(db, { name: "WMC 4" });
    const foreign = addCompetence(db, lined(other.id), { grade: 5, name: "Explain" });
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
    const { c, line } = made;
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
    const { c, line } = made;
    const exam = createColumn(db, made.course().id, { kind: "teacherexam", date: "2036-12-01", competences: [c[0], c[1]] });
    setResult(db, exam.id, made.absent, { grade: 5 });
    assert.deepEqual(missing(made), [{}, [3, 4]]);
    setResult(db, exam.id, made.absent, { grade: 5, competences: [c[1], c[2]] });
    assert.deepEqual(missing(made), [{ [made.absent]: [1] }, [3, 4]], "competence 3 is no classmate's gap");
    assert.deepEqual(studentRecord(db, made.course().id, made.absent).competences.map((each) => each.state), ["missing", "assessed", "assessed", "open"]);
  });

  test("unreleased counts, a weight of 0 counts, a category not in use does not; an online test only once submitted", () => {
    const made = absent();
    const { c, line } = made;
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
    const { curriculum, c, tick, line } = made;
    tick(pages.acid, c[1], c[2]);
    tick(pages.homework, c[1]);
    const kept = held(curriculum.id);
    const list = [kept[1], { ...kept[0], name: "Secure" }, { ...kept[2], name: "Explain" }].map(({ id, name, description, semester }) => ({ id, name, description, semester }));
    const answer = setCompetences(db, line, [...list, { name: "New", semester: null, grade: 5 }], { username: "amaier", via: "mcp" });
    assert.deepEqual(answer, { removed: [{ removed: c[3], name: "Synchronize", ticks: 0, pageTicks: 0, columnTicks: 0 }] });
    assert.deepEqual(held(curriculum.id).map(({ id, name }) => [id, name]).slice(0, 3), [[c[1], "Design"], [c[0], "Secure"], [c[2], "Explain"]]);
    assert.deepEqual(itemOf(made, pages.acid).competences, [c[1], c[2]]);
    assert.deepEqual(setCompetences(db, line, [{ id: c[2], name: "Explain" }]).removed.map(({ name, ticks }) => [name, ticks]), [["Design", 2], ["Secure", 0], ["New", 0]]);
    assert.deepEqual(held(curriculum.id).map(({ description, semester }) => [description, semester]), [["Students can secure.", 2]], "what is left out of an entry stays");

    const other = createCurriculum(db, { name: "WMC 4" });
    const foreign = addCompetence(db, lined(other.id), { grade: 5, name: "Explain" });
    const bad = [{ id: foreign, name: "a", semester: 1 }, { name: "", semester: 1, grade: 5 }, { name: "A", semester: 1, grade: 5 }, { name: "b", semester: 7, grade: 5, description: "x".repeat(1001) }];
    assert.deepEqual(problemsOf(() => setCompetences(db, line, bad)), [
      ["competences[0].id", "exam.errors.competences.foreign"],
      ["competences[1].name", "exam.errors.competences.name"],
      ["competences[2].name", "exam.errors.competences.nameTaken"],
      ["competences[3].description", "exam.errors.competences.description"],
      ["competences[3].semester", "exam.errors.competences.semester"],
    ]);
    assert.deepEqual(problemsOf(() => setCompetences(db, line, Array.from({ length: 25 }, (_, index) => ({ name: `n${index}`, semester: 1, grade: 5 })))), [["competences[24]", "exam.errors.competences.limit"]]);
    assert.equal(held(curriculum.id).length, 1);
  });

  test("the ticks of several items at once, an online test by its title; one refused, none stored", () => {
    const made = school({ items: [page(pages.acid), page(pages.cqrs), page(pages.homework), { kind: "onlinetest", title: "Quiz" }] });
    const { curriculum, c, tick, line } = made;
    tick(pages.acid, c[0]);
    tick(pages.homework, c[3]);
    setTicks(db, line, [{ path: pages.acid, competences: [c[1], c[2]] }, { title: "quiz", competences: [c[0]] }]);
    assert.deepEqual(made.items().map((item) => item.competences), [[c[1], c[2]], [], [c[3]], [c[0]]]);
    const bad = [{ path: pages.cqrs, competences: [c[0]] }, { path: "no/such.md", competences: [] }, { title: "None", competences: [999] }];
    assert.deepEqual(problemsOf(() => setTicks(db, line, bad)), [
      ["ticks[1].path", "exam.errors.competences.noItemNamed"],
      ["ticks[2].title", "exam.errors.competences.noItemNamed"],
      ["ticks[2].competences", "exam.errors.competences.foreign"],
    ]);
    assert.deepEqual(itemOf(made, pages.cqrs).competences, []);
  });
});

describe("legal competences", () => {
  const sentence = "Die Schülerinnen und Schüler können verteilte Systeme entwickeln und testen.";
  const source = "Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021, 7. Semester";
  /** WMC 4 as the spec tells it: two legal competences, four competences under the first and one under the second. Answers `l`, `c` and `labels()`. */
  const wmc4 = (options = {}) => {
    const made = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs), page(pages.homework), page(pages.test)], weights, ...options });
    const { id } = made.curriculum;
    const line = lined(id);
    const l = [
      addLegalCompetence(db, id, { grade: 5, name: "Verteilte Systeme entwickeln und testen", description: sentence, subjectMatter: "REST, JPA, Docker", source }),
      addLegalCompetence(db, id, { grade: 5, name: "Sichere mobile Applikationen", semester: 2 }),
    ];
    const c = ["Backend und REST entwickeln", "Datenanbindung mit JPA", "Deployment mit Docker und Kubernetes", "Testen und Analysieren"].map((name) => addCompetence(db, line, { grade: 5, name, legalId: l[0] }));
    c.push(addCompetence(db, line, { grade: 5, name: "Authentifizierung mit OIDC", legalId: l[1] }));
    setBlockCompetences(db, line, made.block.id, c);
    const labels = () => held(id).map((each) => [each.label, each.name]);
    const labelOf = (competenceId) => held(id).find((each) => each.id === competenceId).label;
    const tick = (corpusPath, ...ids) => ids.forEach((competenceId) => setTick(db, line, { path: corpusPath, competenceId, ticked: true }));
    return { ...made, line, l, c, labels, labelOf, tick };
  };
  /** The stored positions are the shown order, so a query that sorts by position alone agrees (L2). */
  const positionsAgree = (curriculumId) =>
    assert.deepEqual(db.prepare("SELECT competence_id AS id FROM line_competence WHERE line_id = ? ORDER BY position, competence_id").all(defaultLineId(db, curriculumId)).map((row) => row.id), held(curriculumId).map((each) => each.id));

  test("the regulation's sentence, Lehrstoff, source and semester; numbered by their place; five competences labelled 1.1 to 2.1", () => {
    const made = wmc4();
    assert.deepEqual(legalCompetencesOf(db, regulationFor(db, made.curriculum.id).id), [
      { id: made.l[0], number: "5.1", grade: 5, semester: 1, taughtGrade: null, taughtSemester: null, name: "Verteilte Systeme entwickeln und testen", description: sentence, subjectMatter: "REST, JPA, Docker", source },
      { id: made.l[1], number: "5.2", grade: 5, semester: 2, taughtGrade: null, taughtSemester: null, name: "Sichere mobile Applikationen", description: "", subjectMatter: "", source: "" },
    ]);
    assert.deepEqual(made.labels().map(([label]) => label), ["5.1.1", "5.1.2", "5.1.3", "5.1.4", "5.2.1"]);
    assert.deepEqual(held(made.curriculum.id).map((each) => [each.number, each.legalId]), [[1, made.l[0]], [2, made.l[0]], [3, made.l[0]], [4, made.l[0]], [5, made.l[1]]]);
    assert.deepEqual(getCurriculum(db, made.curriculum.id).legalCompetences.map((each) => each.number), ["5.1", "5.2"]);
    const listed = listCurricula(db, everyClass).find((each) => each.id === made.curriculum.id);
    assert.deepEqual([listed.legalCompetences, listed.competences], [2, 5]);
    assert.ok(made.l.every((id) => id > 100000), "an id of a legal competence is never one of a competence");
  });

  test("refused: no name, a long one, one taken in any case, long texts, an unknown semester, a twenty-fifth", () => {
    const { curriculum, line } = wmc4();
    const add = (input) => keyOf(() => addLegalCompetence(db, curriculum.id, { grade: 5, ...input }));
    assert.equal(add({ name: "  " }), "exam.errors.legalCompetences.name");
    assert.equal(add({ name: "x".repeat(81) }), "exam.errors.legalCompetences.name");
    assert.equal(add({ name: "sichere MOBILE applikationen" }), "exam.errors.legalCompetences.nameTaken");
    assert.equal(add({ name: "a", description: "x".repeat(1001) }), "exam.errors.legalCompetences.description");
    assert.equal(add({ name: "a", subjectMatter: "x".repeat(1001) }), "exam.errors.legalCompetences.subjectMatter");
    assert.equal(add({ name: "a", source: "x".repeat(301) }), "exam.errors.legalCompetences.source");
    assert.equal(add({ name: "a", semester: 3 }), "exam.errors.competences.semester");
    assert.equal(legalCompetencesOf(db, regulationFor(db, curriculum.id).id).length, 2, "nothing was added");
    addLegalCompetence(db, curriculum.id, { grade: 5, name: "Backend und REST entwickeln", source: "x".repeat(300), semester: null });
    for (let index = 3; index < legalCompetenceLimit; index += 1) addLegalCompetence(db, curriculum.id, { grade: 5, name: `L${index}` });
    assert.equal(add({ name: "one more" }), "exam.errors.legalCompetences.limit");
    assert.equal(keyOf(() => updateLegalCompetence(db, 7, { name: "x" })), "exam.errors.legalCompetences.none");
  });

  test("a legal competence of another curriculum is refused, by the module and by the database; a semester of its own", () => {
    const made = wmc4();
    const other = createCurriculum(db, { name: "WMC 5 other" });
    const foreign = addLegalCompetence(db, other.id, { grade: 5, name: "Verteilte Systeme entwickeln und testen" });
    assert.equal(keyOf(() => addCompetence(db, made.line, { grade: 5, name: "x", legalId: foreign })), "exam.errors.legalCompetences.foreign");
    assert.equal(keyOf(() => updateCompetence(db, made.line, made.c[0], { legalId: foreign })), "exam.errors.legalCompetences.foreign");
    assert.equal(keyOf(() => moveCompetence(db, made.line, made.c[0], { legalId: foreign, position: 0 })), "exam.errors.legalCompetences.foreign");
    assert.equal(keyOf(() => updateCompetence(db, made.line, made.c[0], { legalId: made.c[1] })), "exam.errors.legalCompetences.foreign", "a competence's id is no legal competence");
    assert.equal(made.labelOf(made.c[0]), "5.1.1", "it stays where it was");
    assert.throws(() => db.prepare("UPDATE line_competence SET legal_id = ? WHERE competence_id = ?").run(foreign, made.c[0]), /another regulation/);
    const bare = Number(db.prepare("INSERT INTO competence (curriculum_id) VALUES (?)").run(made.curriculum.id).lastInsertRowid);
    assert.throws(() => db.prepare("INSERT INTO line_competence (line_id, competence_id, position, name, legal_id) VALUES (?, ?, 9, 'y', ?)").run(made.line, bare, foreign), /another regulation/);
    db.prepare("DELETE FROM competence WHERE id = ?").run(bare);
    // Legal competence 1 is the first semester's; one of its competences is the second's.
    updateCompetence(db, made.line, made.c[3], { semester: 2 });
    assert.deepEqual([legalCompetencesOf(db, regulationFor(db, made.curriculum.id).id)[0].semester, held(made.curriculum.id)[3].semester], [1, 2]);
    // A tick names a competence: the id of a legal competence is none.
    assert.equal(keyOf(() => setTick(db, made.line, { path: pages.acid, competenceId: made.l[0], ticked: true })), "exam.errors.competences.foreign");
    assert.deepEqual(problemsOf(() => setTicks(db, made.line, [{ path: pages.acid, competences: [made.l[0]] }])), [["ticks[0].competences", "exam.errors.competences.foreign"]]);
    assert.equal(keyOf(() => createColumn(db, made.course().id, { kind: "test", date: "2036-10-10", competences: [made.l[1]] })), "exam.errors.competences.foreign");
  });

  test("labels: a school-autonomous subject counts alone, one without a legal competence beside others stands last as –.1", () => {
    const plain = createCurriculum(db, { name: "DDP 3" });
    const plainLine = lined(plain.id);
    addCompetence(db, plainLine, { grade: 5, name: "Daten modellieren" });
    addCompetence(db, plainLine, { grade: 5, name: "Dashboards bauen" });
    assert.deepEqual(held(plain.id).map((each) => [each.label, each.legalId]), [["5.–.1", null], ["5.–.2", null]]);
    assert.deepEqual(getCurriculum(db, plain.id).legalCompetences, []);

    const made = wmc4();
    const team = addCompetence(db, made.line, { grade: 5, name: "Teamarbeit" });
    assert.deepEqual(made.labels().at(-1), ["5.–.1", "Teamarbeit"]);
    addCompetence(db, made.line, { grade: 5, name: "Late", legalId: made.l[0] });
    assert.deepEqual(made.labels().map(([label]) => label), ["5.1.1", "5.1.2", "5.1.3", "5.1.4", "5.1.5", "5.2.1", "5.–.1"], "added to its group, before the later groups");
    assert.equal(made.labelOf(team), "5.–.1");
    positionsAgree(made.curriculum.id);
    // The first legal competence of a flat list puts the others last, labelled so.
    const legal = addLegalCompetence(db, plain.id, { grade: 5, name: "Daten" });
    assert.deepEqual(held(plain.id).map((each) => each.label), ["5.–.1", "5.–.2"]);
    addCompetence(db, plainLine, { grade: 5, name: "Abfragen", legalId: legal });
    assert.deepEqual(held(plain.id).map((each) => [each.label, each.name]), [["5.1.1", "Abfragen"], ["5.–.1", "Daten modellieren"], ["5.–.2", "Dashboards bauen"]]);
    positionsAgree(plain.id);
  });

  test("moving keeps every tick: into another group, within a group, by a changed legal competence, and a legal competence with its group", () => {
    const made = wmc4();
    const { curriculum, c, l, tick, line } = made;
    tick(pages.acid, c[3]);
    tick(pages.homework, c[3], c[0]);
    const column = createColumn(db, made.course().id, { kind: "plusminus", date: "2036-10-02", competences: [c[3]] });
    const ticks = () => tickCounts(db, curriculum.id, line)[c[3]];
    assert.equal(ticks(), 3);

    updateCompetence(db, line, c[3], { legalId: l[1] });
    assert.equal(made.labelOf(c[3]), "5.2.2", "appended to the new group");
    moveCompetence(db, line, c[3], { legalId: l[0], position: 1 });
    assert.deepEqual(made.labels().map(([label, name]) => `${label} ${name.split(" ")[0]}`), ["5.1.1 Backend", "5.1.2 Testen", "5.1.3 Datenanbindung", "5.1.4 Deployment", "5.2.1 Authentifizierung"]);
    moveCompetence(db, line, c[3], { position: 3 });
    assert.equal(made.labelOf(c[3]), "5.1.4", "within its own group when no group is named");
    moveCompetence(db, line, c[3], { legalId: null, position: 0 });
    assert.deepEqual([made.labelOf(c[3]), held(curriculum.id).at(-1).id], ["5.–.1", c[3]]);
    assert.equal(keyOf(() => moveCompetence(db, line, c[3], { legalId: l[1], position: 2 })), "exam.errors.curriculum.position");
    moveCompetence(db, line, c[3], { legalId: l[1], position: 0 });
    assert.deepEqual([made.labelOf(c[3]), made.labelOf(c[4])], ["5.2.1", "5.2.2"]);
    assert.equal(ticks(), 3);
    assert.deepEqual(assessedBy(db, made.course()).get(String(column.id)).own, [c[3]]);
    positionsAgree(curriculum.id);

    moveLegalCompetence(db, l[1], { position: 0 });
    assert.deepEqual(legalCompetencesOf(db, regulationFor(db, curriculum.id).id).map((each) => [each.number, each.id]), [["5.1", l[1]], ["5.2", l[0]]]);
    assert.deepEqual(held(curriculum.id).map((each) => [each.label, each.id]), [["5.1.1", c[3]], ["5.1.2", c[4]], ["5.2.1", c[0]], ["5.2.2", c[1]], ["5.2.3", c[2]]]);
    assert.deepEqual(itemOf(made, pages.homework).competences, [c[3], c[0]], "a page's ticks come in the shown order");
    positionsAgree(curriculum.id);
    assert.equal(keyOf(() => moveLegalCompetence(db, l[1], { position: 2 })), "exam.errors.curriculum.position");
    assert.equal(ticks(), 3);
  });

  test("removing only unlinks: the competences and their ticks stay; Undo links them again, but not one linked elsewhere meanwhile", () => {
    const made = wmc4();
    const { curriculum, c, l, tick, line } = made;
    for (const id of c.slice(0, 4)) tick(pages.acid, id);
    tick(pages.homework, c[0], c[1]);
    const before = tickCounts(db, curriculum.id, line);
    const { answer, restore } = withoutLegalCompetence(db, l[0]);
    assert.deepEqual(answer, { removed: l[0], name: "Verteilte Systeme entwickeln und testen", competences: c.slice(0, 4).map((id, index) => ({ lineId: line, id, name: made.labels()[index + 1][1] })) });
    assert.deepEqual(made.labels().map(([label]) => label), ["5.1.1", "5.–.1", "5.–.2", "5.–.3", "5.–.4"]);
    assert.deepEqual(legalCompetencesOf(db, regulationFor(db, curriculum.id).id).map((each) => [each.number, each.id]), [["5.1", l[1]]], "the former second is the first");
    assert.deepEqual(tickCounts(db, curriculum.id, line), before);
    positionsAgree(curriculum.id);

    restore();
    assert.deepEqual(legalCompetencesOf(db, regulationFor(db, curriculum.id).id).map((each) => each.id), l);
    assert.deepEqual(held(curriculum.id).map((each) => [each.label, each.id]), [["5.1.1", c[0]], ["5.1.2", c[1]], ["5.1.3", c[2]], ["5.1.4", c[3]], ["5.2.1", c[4]]]);
    assert.deepEqual(legalCompetencesOf(db, regulationFor(db, curriculum.id).id)[0].description, sentence);

    // One of the four is linked elsewhere before the removal is undone, and one is removed.
    const again = withoutLegalCompetence(db, l[0]);
    updateCompetence(db, line, c[1], { legalId: l[1] });
    removeCompetence(db, line, c[2]);
    again.restore();
    assert.deepEqual(held(curriculum.id).map((each) => [each.label, each.id]), [["5.1.1", c[0]], ["5.1.2", c[3]], ["5.2.1", c[4]], ["5.2.2", c[1]]]);
    assert.deepEqual(tickCounts(db, curriculum.id, line)[c[1]], before[c[1]]);

    // Its name taken meanwhile: refused, like every Undo.
    const third = withoutLegalCompetence(db, l[0]);
    addLegalCompetence(db, curriculum.id, { grade: 5, name: "verteilte systeme entwickeln und testen" });
    assert.equal(keyOf(third.restore), "exam.errors.undo.changed");

    // A removed competence comes back with its legal competence, or without when that one went meanwhile.
    const gone = withLineChange(db, { lineId: line }, () => removeCompetence(db, line, c[4]));
    gone.restore();
    assert.deepEqual(made.labelOf(c[4]), "5.1.1");
    // One with a grade of its own, whose legal competence went meanwhile, comes back without it; one that followed its legal competence's grade cannot.
    const solo = addLegalCompetence(db, curriculum.id, { grade: 5, name: "Allein" });
    const own = addCompetence(db, line, { name: "Mit eigener Schulstufe", legalId: solo, grade: 4 });
    const lost = withLineChange(db, { lineId: line }, () => removeCompetence(db, line, own));
    removeLegalCompetence(db, solo);
    lost.restore();
    assert.deepEqual([held(curriculum.id).find((each) => each.id === own).legalId, held(curriculum.id).find((each) => each.id === own).taughtGrade], [null, 4]);
    const other = addLegalCompetence(db, curriculum.id, { grade: 5, name: "Noch eine" });
    const follows = addCompetence(db, line, { name: "Folgt", legalId: other });
    const stuck = withLineChange(db, { lineId: line }, () => removeCompetence(db, line, follows));
    removeLegalCompetence(db, other);
    assert.equal(keyOf(stuck.restore), "exam.errors.undo.changed");
    // The curriculum takes both levels with it.
    deleteCurriculum(db, curriculum.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM legal_competence WHERE curriculum_id = ?").get(curriculum.id).n, 0);
  });

  test("written as a whole: ids keep their competences, a name may be swapped, one left out only unlinks; all or nothing", () => {
    const made = wmc4();
    const { curriculum, c, l, line } = made;
    const names = legalCompetencesOf(db, regulationFor(db, curriculum.id).id).map((each) => each.name);
    // Completing the texts keeps every link; a text left out stays.
    assert.deepEqual(setLegalCompetences(db, curriculum.id, [{ id: l[0], name: names[0], subjectMatter: "Lehrstoff 1" }, { id: l[1], name: names[1], source, semester: null }], { username: "t", via: "mcp" }), { removed: [] });
    assert.deepEqual(legalCompetencesOf(db, regulationFor(db, curriculum.id).id).map((each) => [each.description, each.subjectMatter, each.source, each.semester]), [[sentence, "Lehrstoff 1", source, 1], ["", "", source, null]]);
    assert.deepEqual(made.labels().map(([label]) => label), ["5.1.1", "5.1.2", "5.1.3", "5.1.4", "5.2.1"]);
    assert.equal(db.prepare("SELECT written_via FROM legal_competence WHERE id = ?").get(l[0]).written_via, "mcp");
    // Swapped names and order, and a new one.
    setLegalCompetences(db, curriculum.id, [{ id: l[1], name: names[0] }, { id: l[0], name: names[1] }, { name: "Neu", grade: 5 }]);
    assert.deepEqual(legalCompetencesOf(db, regulationFor(db, curriculum.id).id).map((each) => [each.number, each.id, each.name]).slice(0, 2), [["5.1", l[1], names[0]], ["5.2", l[0], names[1]]]);
    assert.deepEqual(made.labelOf(c[4]), "5.1.1");
    positionsAgree(curriculum.id);
    // Refused as a whole.
    const other = addLegalCompetence(db, createCurriculum(db, { name: "other" }).id, { grade: 5, name: "x" });
    const bad = [{ id: l[0], name: "" }, { id: other, name: "a", semester: 3 }, { name: "A", grade: 5, source: "x".repeat(301) }, { id: l[1], name: "b" }, { id: l[1], name: "B" }];
    assert.deepEqual(problemsOf(() => setLegalCompetences(db, curriculum.id, bad)), [
      ["legalCompetences[0].name", "exam.errors.legalCompetences.name"],
      ["legalCompetences[1].id", "exam.errors.legalCompetences.foreign"],
      ["legalCompetences[1].semester", "exam.errors.competences.semester"],
      ["legalCompetences[2].name", "exam.errors.legalCompetences.nameTaken"],
      ["legalCompetences[2].source", "exam.errors.legalCompetences.source"],
      ["legalCompetences[4].id", "exam.errors.legalCompetences.twice"],
      ["legalCompetences[4].name", "exam.errors.legalCompetences.nameTaken"],
    ]);
    assert.deepEqual(problemsOf(() => setLegalCompetences(db, curriculum.id, Array.from({ length: 25 }, (_, index) => ({ name: `n${index}`, grade: 5 })))), [["legalCompetences[24].grade", "exam.errors.legalCompetences.limit"]]);
    assert.equal(legalCompetencesOf(db, regulationFor(db, curriculum.id).id).length, 3, "nothing was stored");
    // One left out: removed, its competences named, none of them gone.
    const { removed } = setLegalCompetences(db, curriculum.id, [{ id: l[1], name: names[0] }]);
    assert.deepEqual(removed.map((each) => [each.removed, each.competences.map((competence) => competence.id)]).sort((a, b) => a[0] - b[0])[0], [l[0], c.slice(0, 4)]);
    assert.deepEqual(made.labels().map(([label]) => label), ["5.1.1", "5.–.1", "5.–.2", "5.–.3", "5.–.4"]);
  });

  test("the competences written as a whole: legalId left out keeps, null unlinks, a foreign one refuses all; an old call does what it did", () => {
    const made = wmc4();
    const { curriculum, c, l, line } = made;
    const entries = () => held(curriculum.id).map(({ id, name }) => ({ id, name }));
    // An old call: no legalId anywhere, the order within the groups follows it.
    const old = entries();
    setCompetences(db, line, [old[4], old[1], old[0], old[2], old[3]]);
    assert.deepEqual(held(curriculum.id).map((each) => [each.label, each.id]), [["5.1.1", c[1]], ["5.1.2", c[0]], ["5.1.3", c[2]], ["5.1.4", c[3]], ["5.2.1", c[4]]]);
    // Splitting legal competence 2: the existing one keeps its ticks, two are new; one is unlinked; a new one without legalId has none.
    setTick(db, line, { path: pages.acid, competenceId: c[4], ticked: true });
    const now = entries();
    setCompetences(db, line, [...now.slice(0, 3), { ...now[3], legalId: null }, { ...now[4], legalId: l[1] }, { name: "Token", legalId: l[1] }, { name: "Rollen", legalId: l[1] }, { name: "Frei", grade: 5 }]);
    assert.deepEqual(made.labels(), [
      ["5.1.1", "Datenanbindung mit JPA"],
      ["5.1.2", "Backend und REST entwickeln"],
      ["5.1.3", "Deployment mit Docker und Kubernetes"],
      ["5.2.1", "Authentifizierung mit OIDC"],
      ["5.2.2", "Token"],
      ["5.2.3", "Rollen"],
      ["5.–.1", "Testen und Analysieren"],
      ["5.–.2", "Frei"],
    ]);
    assert.equal(tickCounts(db, curriculum.id, line)[c[4]], 1);
    positionsAgree(curriculum.id);
    // A legal competence of another curriculum: nothing is stored, the entry is named.
    const other = addLegalCompetence(db, createCurriculum(db, { name: "other" }).id, { grade: 5, name: "x" });
    const before = made.labels();
    assert.deepEqual(problemsOf(() => setCompetences(db, line, [{ name: "Erste", legalId: l[0] }, { name: "Zweite", legalId: other }])), [["competences[1].legalId", "exam.errors.legalCompetences.foreign"]]);
    assert.deepEqual(made.labels(), before);
  });

  /** A test that assesses 1.1 and 1.2 for nine of ten, and a homework that assesses 1.3 for everybody. */
  const assessedSchool = () => {
    const made = wmc4({ roster: ten });
    const gap = addLegalCompetence(db, made.curriculum.id, { grade: 5, name: "Ohne Kompetenz" });
    const course = made.course();
    const column = createColumn(db, course.id, { kind: "test", date: "2036-10-10", name: "1st test", maxPoints: 24, competences: [made.c[0], made.c[1]] });
    ten.forEach((username, index) => index !== 2 && setResult(db, column.id, username, { points: 3 + index }));
    const homework = createColumn(db, course.id, { kind: "homework", date: "2036-10-12", name: "CDI", competences: [made.c[2]] });
    for (const username of ten) setResult(db, homework.id, username, { percent: 80 });
    return { ...made, gap, column, homework, absent: ten[2], course };
  };
  const states = (coverage) => coverage.map((each) => each.state);

  test("coverage: all, some, none and empty, from a set of assessed competences alone", () => {
    const legalCompetences = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
    const competences = [{ id: 10, legalId: 1 }, { id: 11, legalId: 1 }, { id: 12, legalId: 2 }, { id: 13, legalId: 2 }, { id: 14, legalId: 3 }, { id: 15, legalId: null }];
    assert.deepEqual(coverageOf({ legalCompetences, competences, assessed: new Set([10, 11, 12, 15]) }), [
      { id: 1, state: "all", assessed: [10, 11], open: [] },
      { id: 2, state: "some", assessed: [12], open: [13] },
      { id: 3, state: "none", assessed: [], open: [14] },
      { id: 4, state: "empty", assessed: [], open: [] },
    ]);
  });

  test("coverage for the course and for each student; the warning stays per competence; the record lists both levels", () => {
    const made = assessedSchool();
    const { c, l, gap, course, line } = made;
    const overview = courseOverview(db, course.id, "ws");
    assert.deepEqual(overview.legalCompetences.map((each) => each.id), [l[0], l[1], gap]);
    assert.deepEqual(overview.legalCoverage.course, [
      { id: l[0], state: "some", assessed: [c[0], c[1], c[2]], open: [c[3]] },
      { id: l[1], state: "none", assessed: [], open: [c[4]] },
      { id: gap, state: "empty", assessed: [], open: [] },
    ]);
    assert.deepEqual(Object.keys(overview.legalCoverage.students), ten);
    assert.deepEqual(overview.legalCoverage.students[made.absent][0], { id: l[0], state: "some", assessed: [c[2]], open: [c[0], c[1], c[3]] });
    assert.deepEqual(states(overview.legalCoverage.students[ten[0]]), ["some", "none", "empty"]);
    assert.deepEqual(overview.missing.students, { [made.absent]: [c[0], c[1]] }, "what is missing counts competences, as before");
    assert.deepEqual(courseOverview(db, course.id, "ss").legalCoverage, overview.legalCoverage, "the same in either semester");
    assert.deepEqual(missingAndCoverage(db, course.id), { missing: overview.missing, legalCoverage: { course: overview.legalCoverage.course } });
    const view = gradebookView(db, course.id, "ws", { students: false });
    assert.deepEqual([view.legalCoverage, view.legalCompetences.length, view.missing], [{ course: overview.legalCoverage.course }, 3, { notAssessed: [c[3], c[4]], coveredEarlier: [], assessedEarlier: [] }]);

    const record = studentRecord(db, course.id, made.absent);
    assert.deepEqual(record.legalCompetences.map((each) => [each.number, each.name, each.coverage]), [["5.1", "Verteilte Systeme entwickeln und testen", "some"], ["5.2", "Sichere mobile Applikationen", "none"], ["5.3", "Ohne Kompetenz", "empty"]]);
    assert.deepEqual(record.competences.map((each) => [each.label, each.legalId, each.state, each.columns]), [
      ["5.1.1", l[0], "missing", ["1st test"]],
      ["5.1.2", l[0], "missing", ["1st test"]],
      ["5.1.3", l[0], "assessed", ["CDI"]],
      ["5.1.4", l[0], "open", []],
      ["5.2.1", l[1], "open", []],
    ]);

    // All four assessed in the course; the absent student has no result in the only column that assesses 1.4.
    const last = createColumn(db, course.id, { kind: "plusminus", date: "2036-10-14", competences: [c[3]] });
    ten.forEach((username) => username !== made.absent && setResult(db, last.id, username, { grade: 2 }));
    setResult(db, made.column.id, made.absent, { points: 5 });
    const after = courseOverview(db, course.id, "ws");
    assert.equal(after.legalCoverage.course[0].state, "all");
    assert.deepEqual([after.legalCoverage.students[made.absent][0].state, after.missing.students], ["some", { [made.absent]: [c[3]] }]);
    assert.equal(after.legalCoverage.students[ten[0]][0].state, "all");
    assert.ok(!JSON.stringify(after.legalCoverage).match(/percent|grade|fraction/), "no grade and no percentage");
  });

  test("no coverage: a closed year and a course without a curriculum; a student is told nothing", () => {
    const made = assessedSchool();
    const { course, line } = made;
    // The student's own views name neither level.
    setColumnRelease(db, made.column.id, true);
    made.tick(pages.acid, made.c[0]);
    const now = at(mondays[1]);
    const own = JSON.stringify([resultsOf(db, ten[0], { today: "2036-12-01" }), studentPlan(made.plan(now), { mayRead: () => true }), lessonGuideCourses(db, ten[0], periods, now)]);
    assert.match(own, /1st test/, "the results are there");
    assert.doesNotMatch(own, /ompetence|Verteilte Systeme|Datenanbindung|Ohne Kompetenz|overage/);

    updateCourse(db, course.id, { curriculumId: null });
    assert.deepEqual(missingAndCoverage(db, course.id), { missing: null });
    updateCourse(db, course.id, { curriculumId: made.curriculum.id });
    endYear();
    const closed = courseOverview(db, course.id, "ws");
    assert.deepEqual([closed.legalCoverage, closed.missing, closed.legalCompetences.length], [undefined, undefined, 3], "a closed year still names what its columns assessed, under their legal competences");
    assert.deepEqual(missingAndCoverage(db, course.id), { missing: null });
    assert.deepEqual(studentRecord(db, course.id, made.absent).legalCompetences, undefined);
  });
});

describe("a curriculum without legal competences", () => {
  test("tells no legal level and no coverage, and labels its competences by their place", () => {
    const plain = school({ roster: ten });
    const flat = courseOverview(db, plain.course().id, "ws");
    assert.deepEqual([flat.legalCompetences, flat.legalCoverage, flat.competences.map((each) => each.label)], [undefined, undefined, ["5.–.1", "5.–.2", "5.–.3", "5.–.4"]]);
    assert.equal(studentRecord(db, plain.course().id, ten[0]).legalCompetences, undefined);
    assert.deepEqual(Object.keys(missingAndCoverage(db, plain.course().id)), ["missing"]);
  });
});

describe("the migration to 063", () => {
  test("every competence keeps its id and every tick, and gets a legal competence of its name, description and semester", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-063-"));
    const dbPath = path.join(dir, "exam.sqlite");
    const old = new DatabaseSync(dbPath);
    try {
      old.exec("PRAGMA foreign_keys = ON");
      migrate(old, dbPath, readMigrations().slice(0, 62));
      old.exec(`
        INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES (2, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
        INSERT INTO class (id, school_year_id, name) VALUES (2, 2, '4bhif');
        INSERT INTO student (username) VALUES ('anna');
        INSERT INTO roster_entry (class_id, username, joined_at) VALUES (2, 'anna', 'x');
        INSERT INTO curriculum (id, name) VALUES (1, 'WMC 4'), (2, 'POSE 5'), (3, 'empty');
        INSERT INTO course (id, class_id, subject, weights, curriculum_id) VALUES (2, 2, 'WMC', '{"manualTests":100}', 1);
        INSERT INTO competence (id, curriculum_id, position, name, description, semester, written_at, written_by, written_via) VALUES
          (3, 1, 1, 'Verteilte Systeme', 'Satz 2', 2, 'w', 'gerald', 'mcp'), (5, 1, 0, 'Sichere Apps', 'Satz 1', 1, NULL, NULL, NULL),
          (8, 2, 0, 'verteilte systeme', '', NULL, 'w', 'gerald', 'page');
        INSERT INTO competence_page (competence_id, curriculum_id, path) VALUES (3, 1, 'WMC 4/a (PRES).md'), (5, 1, 'WMC 4/a (PRES).md'), (8, 2, 'WMC 5/b (PRES).md');
        INSERT INTO planned_setup (id, curriculum_id, kind, title) VALUES (4, 1, 'onlinetest', 'Quiz');
        INSERT INTO competence_setup (competence_id, setup_id) VALUES (5, 4);
        INSERT INTO assessment (id, course_id, kind, name, held_on, created_at, exam_mode) VALUES (6, 2, 'plusminus', 'p', '2026-11-20', 'x', NULL), (7, 2, 'requestexam', 'e', '2026-11-21', 'x', 'counts');
        INSERT INTO assessment_competence (assessment_id, competence_id) VALUES (6, 3), (7, 5);
        INSERT INTO test (id, course_id, name, created_at, updated_at) VALUES (9, 2, 'Online', 'x', 'x');
        INSERT INTO test_competence (test_id, competence_id) VALUES (9, 3);
        INSERT INTO manual_entry (id, assessment_id, username, value, grade, created_at, updated_at, exam_mode, own_competences) VALUES (13, 7, 'anna', 1, 1, 'x', 'x', NULL, 1);
        INSERT INTO result_competence (result_id, competence_id) VALUES (13, 3);`);
      const rows = (sql) => old.prepare(sql).all().map((row) => ({ ...row }));
      const gradebook = ["assessment_competence", "test_competence", "result_competence"];
      const read = (tables) => Object.fromEntries(tables.map((table) => [table, rows(`SELECT * FROM ${table} ORDER BY 1, 2`)]));
      const before = read(["competence", "competence_page", "competence_setup", ...gradebook]);
      assert.deepEqual(migrate(old, dbPath), { from: 62, to: readMigrations().length });
      // Since 068 a competence is its id and its curriculum; what it says stands in the line `Standard`, the default line of its curriculum.
      const lines = rows("SELECT id, curriculum_id, name FROM line ORDER BY id");
      assert.deepEqual(lines.map(({ curriculum_id: curriculumId, name }) => [curriculumId, name]), [[1, "Standard"], [2, "Standard"]], "none for a curriculum without competences");
      assert.deepEqual(rows("SELECT default_line_id FROM curriculum_regulation ORDER BY curriculum_id").map((row) => row.default_line_id), [lines[0].id, lines[1].id, null]);
      const lineOf = (curriculumId) => lines.find((line) => line.curriculum_id === curriculumId).id;
      assert.deepEqual(rows("SELECT * FROM competence ORDER BY id"), before.competence.map(({ id, curriculum_id: curriculumId }) => ({ id, curriculum_id: curriculumId })), "every id stays");
      assert.deepEqual(
        rows("SELECT competence_id AS id, line_id, position, name, description, semester, grade, written_at, written_by, written_via FROM line_competence ORDER BY competence_id").map(({ line_id: lineId, grade, ...row }) => (assert.equal(grade, null, "it follows its legal competence (066)"), { ...row, curriculum_id: lines.find((line) => line.id === lineId).curriculum_id })),
        before.competence.map(({ id, position, name, description, semester, written_at: at, written_by: by, written_via: via, curriculum_id: curriculumId }) => ({ id, position, name, description, semester, written_at: at, written_by: by, written_via: via, curriculum_id: curriculumId })),
        "no competence changed but in its legal competence"
      );
      assert.ok(rows("SELECT legal_id FROM line_competence").every((row) => row.legal_id > 100000));
      assert.deepEqual(read(gradebook), Object.fromEntries(gradebook.map((table) => [table, before[table]])), "no tick of the gradebook is touched");
      assert.deepEqual(rows("SELECT line_id, competence_id, curriculum_id, path FROM competence_page ORDER BY competence_id, path"), before.competence_page.map((row) => ({ line_id: lineOf(row.curriculum_id), ...row })), "every tick of a page, in `Standard`");
      assert.deepEqual(rows("SELECT line_id, competence_id, setup_id FROM competence_setup"), before.competence_setup.map((row) => ({ line_id: lineOf(1), ...row })));
      assert.deepEqual(
        rows("SELECT c.competence_id AS id, l.curriculum_id, l.position, l.name, l.description, l.subject_matter, l.source, l.semester, l.written_by, l.written_via FROM line_competence c JOIN legal_competence l ON l.id = c.legal_id ORDER BY c.competence_id"),
        [
          { id: 3, curriculum_id: 1, position: 1, name: "Verteilte Systeme", description: "Satz 2", subject_matter: "", source: "", semester: 2, written_by: "gerald", written_via: "mcp" },
          { id: 5, curriculum_id: 1, position: 0, name: "Sichere Apps", description: "Satz 1", subject_matter: "", source: "", semester: 1, written_by: null, written_via: null },
          { id: 8, curriculum_id: 2, position: 0, name: "verteilte systeme", description: "", subject_matter: "", source: "", semester: null, written_by: "gerald", written_via: "page" },
        ]
      );
      assert.equal(rows("SELECT * FROM legal_competence").length, 3, "one for each, none for a curriculum without competences");
      assert.deepEqual(rows("PRAGMA foreign_key_check"), []);
      assert.deepEqual(competencesOf(old, 1, lineOf(1)).map((each) => [each.label, each.id, each.name]), [["4.1.1", 5, "Sichere Apps"], ["4.2.1", 3, "Verteilte Systeme"]]);
      assert.deepEqual(competencesOf(old, 1), [], "the school's standard holds none");
      assert.deepEqual(legalCompetencesOf(old, regulationFor(old, 1).id).map((each) => [each.number, each.name, each.description]), [["4.1", "Sichere Apps", "Satz 1"], ["4.2", "Verteilte Systeme", "Satz 2"]]);
      // A legal competence that goes by another path leaves its competence, which keeps the grade it was taught in, and the curriculum takes both.
      old.exec("DELETE FROM legal_competence WHERE curriculum_id = 2");
      assert.deepEqual(rows("SELECT competence_id AS id, legal_id, grade FROM line_competence WHERE line_id = " + lineOf(2)), [{ id: 8, legal_id: null, grade: 5 }]);
      assert.deepEqual(rows("SELECT competence_id, curriculum_id, path FROM competence_page ORDER BY competence_id, path"), before.competence_page);
    } finally {
      old.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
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
      const schema = () => rows("SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND name NOT IN ('assessment', 'manual_entry') AND name NOT LIKE '%competence%' AND name NOT LIKE 'curriculum_test_slide%' AND name NOT LIKE 'course_done_earlier%' AND name NOT LIKE 'course_not_done%' AND name NOT LIKE 'course_block%' AND name NOT LIKE 'curriculum_block%' AND name NOT LIKE 'forecast_grade%' AND name <> 'forecast' AND name NOT LIKE 'programme%' AND name NOT LIKE 'class_block%' AND name NOT LIKE 'block_need%' AND name <> 'curriculum' AND name NOT LIKE 'line%' AND name NOT LIKE 'class_line%' AND name NOT LIKE 'curriculum_default_line%' AND name NOT LIKE '%regulation%' AND name NOT LIKE 'curriculum_item%' ORDER BY type, name");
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
