/**
 * Regulations and tables of lessons by starting year (`regulations`): an old
 * and a new one side by side, and which holds for a class.
 *
 * What is checked: the step to migration 073 on a database filled at the
 * schema before it; the regulation and the table a starting year names;
 * starting them in one step, correcting a year and deleting; the same subject
 * read by everything that reads it - board, first page, Coverage, a class's
 * line, the copy of a line, the comparison of a takeover, the coverage
 * forecast, the gradebook - with two regulations and two tables; the routes
 * with who may do what; and the MCP tools.
 *
 * No browser, no login, no server: the routes run in this process over a
 * database and a corpus of the check's own (`plan-routes.js`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import { refusalStatus } from "../exam/actions.js";
import { boardOf } from "../exam/class-board.js";
import { lessonsIn } from "../exam/class-curriculum.js";
import { createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, competencesOf, legalCompetencesOf, setCover, setLegalCompetences, updateLegalCompetence } from "../exam/competences.js";
import { forecastOfClass } from "../exam/coverage-forecast.js";
import { addBlock, addItems, createCurriculum, getCurriculum, subjectOf } from "../exam/curriculum.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { floorOfCurriculum, floorOfProgramme } from "../exam/floor.js";
import { createColumn, setResult } from "../exam/gradebook.js";
import { changeLineFrom, classLineOf, createLine, effectiveLine, followLine, linesOf, setDefaultLine, unlinkedByCopy } from "../exam/lines.js";
import { getProgramme, setProgramme } from "../exam/programmes.js";
import { deleteRegulation, planStart, rangesOf, regulationFor, regulationsOf, regulationsOfProgramme, setStartingYear, startRegulations, tableFor, tablesOf } from "../exam/regulations.js";
import { compareLine } from "../exam/takeover.js";
import { parsePeriods } from "../exam/client/periods.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { scanFiles } from "../obsidian.js";
import { defaultLine, enterLessons, enterTeacher } from "./exam-fixtures.js";
import { people, planRoutes } from "./plan-routes.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45");
const pages = ["WMC/(01) REST (PRES).md", "WMC/(02) Kubernetes (PRES).md", "WMC/(03) Threads (PRES).md"];
const admin = { admin: true, username: "tadmin", scope: { all: true, classIds: new Set() } };
const as = (who) => ({ who });
let corpus;
let dir;
let db;
let call;

beforeEach(async () => {
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-regulations-corpus-"));
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-regulations-"));
  for (const file of pages) {
    fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
    fs.writeFileSync(path.join(corpus, file), "# Page\n");
  }
  await scanFiles("md/", corpus);
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
  const routes = planRoutes(db, periods);
  call = async (...args) => {
    const answer = await routes.call(...args);
    return answer.error ? { ...answer, status: refusalStatus(answer.error) ?? answer.status } : answer;
  };
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(corpus, { recursive: true, force: true });
});

/** The tool `name` as `who` calls it over MCP; a refusal comes back as `{ refused }` with its message. */
async function tool(name, args = {}, who = people.admin) {
  const found = examTools(db, { periods }).find((each) => each.name === name);
  assert.ok(found, `there is a tool ${name}`);
  try {
    return await found.handler(args, { req: (views) => mcpRequestFor(who, views), claims: who });
  } catch (error) {
    return { refused: error.message };
  }
}

/** The key a call is refused with, or null. */
function keyOf(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return error.key ?? error.message;
  }
}

/**
 * In 2026/27 `WMC` (4 and 5) and `DBI` (4) of `Informatik` (`hif`), and `WMC`
 * of `Medientechnik` (`hit`) as well. `WMC` names `4.1 Sichere Apps` and `4.2
 * Verteilte Systeme`, its default line `Standard` holds `Kubernetes
 * betreiben` under `4.2`, covered by `Kubernetes`. `4AHIF` started in 2023,
 * `5AHIF` in 2022.
 */
function school() {
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const wmc = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" }).id;
  const dbi = createCurriculum(db, { name: "DBI" }).id;
  const block = (grade, semester, title, file) => {
    const id = addBlock(db, wmc, { grade, semester, title }).blocks.find((each) => each.title === title).id;
    addItems(db, id, { items: [{ kind: "page", path: file }] });
    return id;
  };
  const blocks = { backend: block(4, 1, "Backend", pages[0]), kubernetes: block(4, 2, "Kubernetes", pages[1]), threads: block(5, 1, "Threads", pages[2]) };
  const legal = { apps: addLegalCompetence(db, wmc, { grade: 4, name: "Sichere Apps" }), systems: addLegalCompetence(db, wmc, { grade: 4, name: "Verteilte Systeme" }) };
  const standard = defaultLine(db, wmc);
  const competence = addCompetence(db, standard, { name: "Kubernetes betreiben", legalId: legal.systems });
  const apps = addCompetence(db, standard, { name: "Apps absichern", legalId: legal.apps });
  setCover(db, standard, blocks.kubernetes, competence, true);
  setCover(db, standard, blocks.backend, apps, true);
  const hif = setProgramme(db, { name: "Informatik", code: "hif", source: "BGBl. 1", subjects: [{ curriculumId: wmc, lessons: [0, 0, 0, 3, 3] }, { curriculumId: dbi, lessons: [0, 0, 0, 2, 0] }] });
  const hit = setProgramme(db, { name: "Medientechnik", code: "hit", subjects: [{ curriculumId: wmc, lessons: [0, 0, 0, 2, 2] }] });
  const klass = (name, entry) => {
    const id = createClass(db, year.id, { name, students: [{ username: "anna" }] }).id;
    const course = createCourse(db, id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: wmc });
    enterTeacher(db, id, "tdent");
    enterLessons(db, course.id, "tdent", [{ weekday: entry - 2021, period: 1 }], periods);
    return { id, courseId: course.id, cohort: { letters: name.slice(1), entry } };
  };
  return { year, wmc, dbi, blocks, legal, standard, competence, apps, hif, hit, four: klass("4ahif", 2023), five: klass("5ahif", 2022) };
}

/** `school()` with a regulation of `WMC` and a table of `Informatik` from 2023 on. */
function two() {
  const made = school();
  const started = startRegulations(db, { year: 2023, programmeId: made.hif, table: true, curriculumIds: [made.wmc] }, { username: "tadmin", via: "page" });
  const regulation = started.created.regulations[0].id;
  const [apps, systems] = legalCompetencesOf(db, regulation).map((each) => each.id);
  return { ...made, started, first: regulationFor(db, made.wmc, 2022).id, second: regulation, table: started.created.tableId, copied: { apps, systems } };
}

const names = (list) => list.map((each) => each.name);
const years = (list) => list.map(({ from, until }) => [from, until]);

describe("the step to regulations (migration 073)", () => {
  test("every curriculum and programme holds one from the start, with everything it held; ids, lines, ticks and choices stay", () => {
    const file = path.join(dir, "old.sqlite");
    const old = new DatabaseSync(file);
    const logged = [];
    const log = mock.method(console, "log", (line) => logged.push(String(line)));
    try {
      old.exec("PRAGMA foreign_keys = ON");
      migrate(old, file, readMigrations().slice(0, 72));
      old.exec(`
        INSERT INTO curriculum (id, name) VALUES (1, 'WMC'), (2, 'DBI');
        INSERT INTO legal_competence (id, curriculum_id, position, name, grade, semester, taught_grade, taught_semester) VALUES (100001, 1, 0, 'A', 4, 1, NULL, NULL), (100002, 1, 1, 'B', 4, 2, 5, 1);
        INSERT INTO line (id, curriculum_id, name) VALUES (1, 1, 'Standard'), (2, 1, 'Maier');
        UPDATE curriculum SET default_line_id = 1 WHERE id = 1;
        INSERT INTO competence (id, curriculum_id) VALUES (1, 1);
        INSERT INTO line_competence (line_id, competence_id, position, name, legal_id) VALUES (1, 1, 0, 'a', 100002), (2, 1, 0, 'b', 100002);
        INSERT INTO class_line (letters, entry, curriculum_id, line_id, at) VALUES ('ahif', 2023, 1, 2, 'x');
        INSERT INTO programme (id, name, code, source) VALUES (1, 'Informatik', 'hif', 'BGBl. 1');
        INSERT INTO programme_subject (programme_id, curriculum_id, position, lessons_4) VALUES (1, 1, 0, 3), (1, 2, 1, 2);`);
      const rows = (sql) => old.prepare(sql).all().map((row) => ({ ...row }));
      const held = () => ({
        legal: rows("SELECT id, curriculum_id, position, name, grade, semester, taught_grade, taught_semester FROM legal_competence ORDER BY id"),
        competences: rows("SELECT * FROM line_competence ORDER BY line_id"),
        choices: rows("SELECT letters, entry, curriculum_id, line_id FROM class_line"),
        lines: rows("SELECT id, curriculum_id, name FROM line ORDER BY id"),
      });
      const before = held();
      assert.deepEqual(migrate(old, file), { from: 72, to: readMigrations().length });
      assert.deepEqual(held(), before);
      assert.deepEqual([1, 2].map((id) => regulationsOf(old, id).map(({ from, until, defaultLineId }) => [from, until, defaultLineId])), [[[null, null, 1]], [[null, null, null]]]);
      const [regulation] = regulationsOf(old, 1);
      assert.deepEqual(rows("SELECT DISTINCT regulation_id AS id FROM legal_competence"), [{ id: regulation.id }]);
      assert.deepEqual(rows("SELECT DISTINCT regulation_id AS id FROM line"), [{ id: regulation.id }]);
      assert.deepEqual(tablesOf(old, 1).map(({ from, until, source }) => [from, until, source]), [[null, null, "BGBl. 1"]]);
      assert.deepEqual(getProgramme(old, 1).subjects.map((subject) => [subject.name, subject.lessons]), [["WMC", [0, 0, 0, 3, 0]], ["DBI", [0, 0, 0, 2, 0]]]);
      assert.deepEqual([rows("PRAGMA foreign_key_check"), rows("PRAGMA integrity_check")], [[], [{ integrity_check: "ok" }]]);
      assert.ok(logged.some((line) => line.includes("073-two-regulations")), "the step reports what it carried over");
    } finally {
      log.mock.restore();
      old.close();
    }
  });

  test("the database refuses a line, a legal competence or a default line of another regulation", () => {
    const made = two();
    assert.throws(() => db.prepare("UPDATE line SET regulation_id = ? WHERE id = ?").run(made.second, made.standard), /regulation/);
    assert.throws(() => db.prepare("UPDATE line_competence SET legal_id = ? WHERE competence_id = ?").run(made.copied.apps, made.competence), /another regulation/);
    assert.throws(() => db.prepare("UPDATE curriculum_regulation SET default_line_id = ? WHERE id = ?").run(made.standard, made.second), /regulation/);
    assert.throws(() => db.prepare("INSERT INTO curriculum_regulation (curriculum_id, from_year) VALUES (?, 2023)").run(made.wmc), /UNIQUE/);
  });
});

describe("which one holds", () => {
  test("a new curriculum and a new programme hold one from the start; the year a class started in names it", () => {
    const made = school();
    assert.deepEqual([years(regulationsOf(db, made.wmc)), years(tablesOf(db, made.hif))], [[[null, null]], [[null, null]]]);
    startRegulations(db, { year: 2023, curriculumIds: [made.wmc] });
    startRegulations(db, { year: 2028, programmeId: made.hif, table: true, curriculumIds: [made.wmc] });
    assert.deepEqual(years(regulationsOf(db, made.wmc)), [[null, 2022], [2023, 2027], [2028, null]]);
    assert.deepEqual([2015, 2022, 2023, 2027, 2028, 2050].map((entry) => regulationFor(db, made.wmc, entry).from), [null, null, 2023, 2023, 2028, 2028]);
    assert.deepEqual([2027, 2028].map((entry) => tableFor(db, made.hif, entry).from), [null, 2028]);
    assert.deepEqual(years(rangesOf(db, made.hif)), [[null, 2022], [2023, 2027], [2028, null]]);
  });

  test("a class that follows no line of its own choice follows its regulation's default line, or none until there is one", () => {
    const made = two();
    assert.deepEqual([effectiveLine(db, made.five.cohort, made.wmc)?.name, effectiveLine(db, made.four.cohort, made.wmc)], ["Standard", null]);
    const line = createLine(db, made.wmc, { name: "Standard 2023", regulationId: made.second }, { username: "tdent" });
    setDefaultLine(db, made.wmc, line, { regulationId: made.second });
    assert.deepEqual([effectiveLine(db, made.five.cohort, made.wmc).name, effectiveLine(db, made.four.cohort, made.wmc).name], ["Standard", "Standard 2023"]);
  });
});

describe("starting, correcting and deleting", () => {
  test("one step copies the table and the legal competences, names who it concerns first, and changes nothing else", () => {
    const made = school();
    const untouched = () => ["line", "line_competence", "curriculum_block", "competence", "class_line", "legal_competence", "programme_subject"].map((table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
    const input = { year: 2023, programmeId: made.hif, table: true, curriculumIds: [made.wmc, made.dbi] };
    const before = untouched();
    const plan = planStart(db, input);
    assert.deepEqual(untouched(), before, "the plan stores nothing");
    assert.equal(regulationsOf(db, made.wmc).length, 1);
    assert.equal(plan.table.subjects, 2);
    assert.deepEqual(plan.curricula.map((each) => [each.name, each.there, each.legalCompetences, names(each.programmes), names(each.withoutLine), each.keepLine]), [["WMC", false, 2, ["Medientechnik"], ["4ahif"], []], ["DBI", false, 0, [], ["4ahif"], []]]);
    assert.deepEqual(names(plan.classes), ["4ahif"]);
    const { created, ...told } = startRegulations(db, input);
    assert.deepEqual(told, plan, "what is told is what is done");
    assert.deepEqual(untouched(), [before[0], before[1], before[2], before[3], before[4], before[5] + 2, before[6] + 2]);
    const [wmc] = created.regulations;
    const copies = legalCompetencesOf(db, wmc.id);
    assert.deepEqual(copies.map((each) => [each.number, each.name]), [["4.1", "Sichere Apps"], ["4.2", "Verteilte Systeme"]]);
    assert.equal(db.prepare("SELECT origin_id FROM legal_competence WHERE id = ?").get(copies[0].id).origin_id, made.legal.apps);
    // An amendment in one leaves the other.
    updateLegalCompetence(db, made.legal.apps, { name: "Sichere Systeme" });
    assert.deepEqual(names(legalCompetencesOf(db, wmc.id)), ["Sichere Apps", "Verteilte Systeme"]);
  });

  test("the next programme finds a shared subject there already; a year that is not later, no subject and a year out of bounds are refused, and nothing is created", () => {
    const made = two();
    const again = startRegulations(db, { year: 2023, programmeId: made.hit, table: true, curriculumIds: [made.wmc] });
    assert.deepEqual([again.curricula[0].there, again.created.regulations, again.created.tableId !== null], [true, [], true]);
    const count = () => db.prepare("SELECT (SELECT COUNT(*) FROM curriculum_regulation) + (SELECT COUNT(*) FROM programme_table) AS n").get().n;
    const before = count();
    for (const [input, key] of [
      [{ year: 2022, curriculumIds: [made.dbi, made.wmc] }, "notLater"],
      [{ year: 2022, programmeId: made.hif, table: true }, "notLater"],
      [{ year: 2030, curriculumIds: [] }, "nothing"],
      [{ year: 1999, curriculumIds: [made.wmc] }, "year"],
      [{ year: "2030", curriculumIds: [made.wmc] }, "year"],
    ]) assert.equal(keyOf(() => startRegulations(db, input)), `exam.errors.regulations.${key}`);
    assert.equal(count(), before);
  });

  test("a class that chose a line before keeps it, and is told that it belongs to another regulation", () => {
    const made = school();
    followLine(db, made.four.cohort, made.wmc, made.standard, { username: "tdent" });
    const { curricula } = startRegulations(db, { year: 2023, curriculumIds: [made.wmc] });
    assert.deepEqual(curricula[0].keepLine, [{ classId: made.four.id, name: "4ahif", line: "Standard" }]);
    const follows = classLineOf(db, made.four.cohort, made.wmc);
    assert.equal(follows.line.name, "Standard");
    assert.deepEqual([follows.otherRegulation.line.until, follows.otherRegulation.class.from], [2022, 2023]);
    assert.equal(classLineOf(db, made.five.cohort, made.wmc).otherRegulation, undefined);
    // Another class of the year cannot choose it any more, from a day neither.
    const other = { letters: "bhif", entry: 2023 };
    assert.equal(keyOf(() => followLine(db, other, made.wmc, made.standard, { username: "tdent" })), "exam.errors.lines.otherRegulation");
    assert.equal(keyOf(() => changeLineFrom(db, other, made.wmc, made.standard, "2026-10-01", { username: "tdent" })), "exam.errors.lines.otherRegulation");
  });

  test("a starting year moves between its neighbours; a regulation goes while no line belongs to it, a first one never", () => {
    const made = two();
    const address = { regulationId: made.second };
    const told = setStartingYear(db, address, 2024);
    assert.deepEqual([told.changed, names(told.classes), regulationFor(db, made.wmc, 2023).id], [false, ["4ahif"], made.second]);
    setStartingYear(db, address, 2024, { confirm: true });
    assert.equal(regulationFor(db, made.wmc, 2023).id, made.first);
    const third = startRegulations(db, { year: 2028, curriculumIds: [made.wmc] }).created.regulations[0].id;
    assert.equal(keyOf(() => setStartingYear(db, address, 2028, { confirm: true })), "exam.errors.regulations.between");
    assert.equal(keyOf(() => setStartingYear(db, { regulationId: made.first }, 2020, { confirm: true })), "exam.errors.regulations.first");
    assert.equal(keyOf(() => deleteRegulation(db, { regulationId: made.first }, { confirm: true })), "exam.errors.regulations.first");
    assert.equal(keyOf(() => deleteRegulation(db, { tableId: tablesOf(db, made.hif)[0].id }, { confirm: true })), "exam.errors.regulations.first");

    createLine(db, made.wmc, { name: "Neu", regulationId: made.second }, { username: "tdent" });
    let refused;
    try { deleteRegulation(db, address, { confirm: true }); } catch (error) { refused = error; }
    assert.deepEqual([refused.key, names(refused.lines)], ["exam.errors.regulations.hasLines", ["Neu"]]);
    assert.deepEqual([deleteRegulation(db, { regulationId: third }).deleted, regulationsOf(db, made.wmc).length], [false, 3]);
    assert.equal(deleteRegulation(db, { regulationId: third }, { confirm: true }).count, 2);
    assert.deepEqual(years(regulationsOf(db, made.wmc)), [[null, 2023], [2024, null]]);
    assert.equal(deleteRegulation(db, { tableId: made.table }, { confirm: true }).count, 2);
    assert.deepEqual(years(tablesOf(db, made.hif)), [[null, null]]);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  });
});

describe("two regulations and two tables, read by everything that reads the subject", () => {
  test("the table of the class's year, the blocks' grades and the page Regulations with what changed", () => {
    const made = two();
    setProgramme(db, { programmeId: made.hif, tableId: made.table, name: "Informatik", code: "hif", subjects: [{ curriculumId: made.wmc, lessons: [0, 2, 0, 3, 3] }] });
    assert.deepEqual([2022, 2023].map((entry) => getProgramme(db, made.hif, null, { entry }).subjects.map((each) => [each.name, each.lessons])), [[["WMC", [0, 0, 0, 3, 3]], ["DBI", [0, 0, 0, 2, 0]]], [["WMC", [0, 2, 0, 3, 3]]]]);
    assert.deepEqual(names(getProgramme(db, made.hif).subjects), ["WMC", "DBI"], "a subject that left stays one of the programme");
    assert.deepEqual([{ from: null, until: 2022 }, { from: 2023, until: null }].map((range) => lessonsIn(db, made.hif, made.wmc, range)[1]), [0, 2]);
    const page = regulationsOfProgramme(db, made.hif);
    assert.deepEqual(page.tables[1].changes, { came: [], left: [{ curriculumId: made.dbi, name: "DBI" }], lessons: [{ curriculumId: made.wmc, name: "WMC", before: [0, 0, 0, 3, 3], after: [0, 2, 0, 3, 3] }] });
    assert.deepEqual(page.subjects.map((each) => [each.name, each.current, each.differs, each.regulations.map((one) => [one.from, one.legalCompetences, one.defaultLine?.name ?? null])]), [
      ["WMC", true, false, [[null, 2, "Standard"], [2023, 2, null]]],
      ["DBI", false, true, [[null, 0, null]]],
    ]);
  });

  test("the board of each class, and the ranges of the school's standard and of a line", () => {
    const made = two();
    updateLegalCompetence(db, made.copied.systems, { name: "Cloud" });
    const legalOf = (board) => names(board.subjects.find((each) => each.curriculumId === made.wmc).legalCompetences);
    const four = boardOf(db, { programmeId: null, classId: made.four.id }, admin);
    const five = boardOf(db, { programmeId: null, classId: made.five.id }, admin);
    assert.deepEqual([legalOf(four), legalOf(five)], [["Sichere Apps", "Cloud"], ["Sichere Apps", "Verteilte Systeme"]]);
    assert.deepEqual([four.ranges, four.range, four.subjects[0].regulation.from], [[], null, 2023]);
    assert.deepEqual([names(four.subjects[0].lines), names(five.subjects[0].lines)], [[], ["Standard"]]);
    const now = boardOf(db, { programmeId: made.hif }, admin);
    assert.deepEqual([years(now.ranges), now.range, legalOf(now)], [[[null, 2022], [2023, null]], { from: 2023, until: null }, ["Sichere Apps", "Cloud"]]);
    const before = boardOf(db, { programmeId: made.hif, from: 2020 }, admin);
    assert.deepEqual([before.range.until, legalOf(before)], [2022, ["Sichere Apps", "Verteilte Systeme"]]);
    const line = boardOf(db, { programmeId: made.hif, lineId: made.standard, from: 2023 }, admin);
    assert.deepEqual([line.ranges, line.subjects[0].regulation.id], [[], made.first], "a line is shown where it holds");
  });

  test("the first page and a grade's page show one regulation: of the line, the one asked for, or that of a course's class", () => {
    const made = two();
    const old = subjectOf(db, made.wmc, null, { lineId: made.standard });
    assert.deepEqual([old.regulation.id, old.legalCompetences.map((each) => each.id)], [made.first, [made.legal.apps, made.legal.systems]]);
    const bare = subjectOf(db, made.wmc, null, { regulationId: made.second });
    assert.deepEqual([bare.line, bare.lines, bare.regulation.id, bare.legalCompetences.map((each) => each.id), names(bare.otherLines)], [null, [], made.second, [made.copied.apps, made.copied.systems], ["Standard"]]);
    assert.deepEqual(getCurriculum(db, made.wmc, null, { regulationId: made.second, grade: 4 }).regulation.id, made.second);
    assert.equal(subjectOf(db, made.wmc, null, { cohort: made.five.cohort }).regulation.id, made.first);
    assert.equal(subjectOf(db, made.wmc, null, { cohort: made.four.cohort }).regulation.id, made.second);
    assert.deepEqual(names(subjectOf(db, made.dbi, null, {}).regulations.map((each) => ({ name: each.from }))), [null]);
  });

  test("a copy into the other regulation finds each legal competence's counterpart, and names what has none", () => {
    const made = two();
    setLegalCompetences(db, made.wmc, [{ id: made.copied.systems, name: "Cloud", grade: 4 }], { username: "tadmin" }, { regulationId: made.second });
    const copy = createLine(db, made.wmc, { name: "Neu", copyOf: made.standard, regulationId: made.second }, { username: "tdent" });
    assert.deepEqual(competencesOf(db, made.wmc, copy).map((each) => [each.id, each.legalId]).sort(), [[made.competence, made.copied.systems], [made.apps, null]].sort());
    assert.deepEqual(unlinkedByCopy(db, copy).map((each) => each.id), [made.apps]);
    assert.deepEqual(names(legalCompetencesOf(db, made.first)), ["Sichere Apps", "Verteilte Systeme"]);
    assert.equal(keyOf(() => createLine(db, made.wmc, { name: "Ohne" }, { username: "tdent" })), "exam.errors.regulations.which", "with several the regulation is named");
    assert.equal(linesOf(db, made.wmc, made.second).length, 1);
  });

  test("Coverage tells each regulation apart, the newest first, and one without a line", () => {
    const made = two();
    const told = floorOfCurriculum(db, made.wmc, admin);
    assert.deepEqual(told.regulations.map((each) => [each.from, each.legalCompetences, each.hasLine]), [[2023, 2, false], [null, 2, true]]);
    const copy = createLine(db, made.wmc, { name: "Neu", regulationId: made.second }, { username: "tdent" });
    const line = floorOfCurriculum(db, made.wmc, admin).lines.find((each) => each.id === copy);
    assert.deepEqual([line.regulationId, line.withoutCompetence.map((each) => each.id)], [made.second, [made.copied.apps, made.copied.systems]]);
    setProgramme(db, { programmeId: made.hif, tableId: made.table, name: "Informatik", code: "hif", subjects: [{ curriculumId: made.wmc, lessons: [0, 0, 0, 0, 3] }] });
    const wmc = floorOfProgramme(db, made.hif, admin).subjects.find((each) => each.curriculumId === made.wmc);
    assert.deepEqual(wmc.lines.find((each) => each.id === copy).withoutCompetence.map((each) => each.outside), [true, true], "grade 4 is outside the table of its years");
  });

  test("what was assessed under the old regulation counts for its counterpart in the takeover and the forecast; without one it stands apart", () => {
    const made = school();
    followLine(db, made.four.cohort, made.wmc, made.standard, { username: "tdent" });
    for (const competence of [made.competence, made.apps]) {
      const column = createColumn(db, made.four.courseId, { kind: "plusminus", date: "2026-10-05", name: `Test ${competence}`, competences: [competence] });
      setResult(db, column.id, "anna", { mark: "+" });
    }
    const second = startRegulations(db, { year: 2023, curriculumIds: [made.wmc] }).created.regulations[0].id;
    const [apps, systems] = legalCompetencesOf(db, second);
    // The copy of 4.2 is reworded and comes first; 4.1 has none there any more.
    setLegalCompetences(db, made.wmc, [{ id: systems.id, name: "Cloud", grade: 4 }], { username: "tadmin" }, { regulationId: second });
    assert.ok(!legalCompetencesOf(db, second).some((each) => each.id === apps.id));
    const fresh = createLine(db, made.wmc, { name: "Neu", regulationId: second }, { username: "tdent" });
    setCover(db, fresh, made.blocks.kubernetes, addCompetence(db, fresh, { name: "Container betreiben", legalId: systems.id }), true);
    changeLineFrom(db, made.four.cohort, made.wmc, fresh, "2026-11-02", { username: "tdent" }, { today: "2026-11-02" });
    const compared = compareLine(db, made.four.cohort, made.wmc, { today: "2026-11-02" });
    assert.deepEqual(compared.legal.map((each) => [each.id, each.covered, names(each.had), names(each.expects)]), [[systems.id, true, ["Kubernetes betreiben"], ["Container betreiben"]]]);
    assert.deepEqual(names(compared.other.had), ["Apps absichern"]);
    const [told] = forecastOfClass(db, made.four.id, { curriculumId: made.wmc, periods, at: new Date("2026-11-02T08:00:00Z") }).subjects;
    assert.deepEqual(told.legal.map((each) => [each.id, each.name, each.state]), [[systems.id, "Cloud", "covered"]], "told by the regulation of its line");
  });
});

describe("the routes", () => {
  test("every teacher reads the page's data, an admin alone changes, a student is refused; without confirm nothing is stored", async () => {
    const made = school();
    const url = `/programmes/${made.hif}/regulations`;
    assert.deepEqual([(await call("get", url)).json.admin, (await call("get", url, undefined, as(people.admin))).json.admin, (await call("get", url, undefined, as(people.student))).status], [false, true, 403]);
    const body = { year: 2023, programmeId: made.hif, table: true, curriculumIds: [made.wmc] };
    for (const who of [people.teacher, people.student]) assert.equal((await call("post", "/regulations", { ...body, confirm: true }, as(who))).status, 403);
    assert.equal((await call("post", "/regulations", body, as(people.admin))).json.started, false);
    assert.equal(regulationsOf(db, made.wmc).length, 1);
    const { created } = (await call("post", "/regulations", { ...body, confirm: true }, as(people.admin))).json;
    const regulation = created.regulations[0].id;
    for (const path of [`/regulations/${regulation}`, `/programme-tables/${created.tableId}`]) {
      for (const method of ["patch", "delete"]) assert.equal((await call(method, path, { year: 2024, confirm: true })).status, 403, `${method} ${path} as a teacher`);
      assert.equal((await call("patch", path, { year: 2024 }, as(people.admin))).json.changed, false);
      assert.equal((await call("patch", path, { year: 2024, confirm: true }, as(people.admin))).json.changed, true);
    }
    assert.deepEqual((await call("get", `/programmes/${made.hif}/board?from=2020`)).json.range, { from: null, until: 2023 });
    // The page shows the regulation asked for, and adds a legal competence to it.
    assert.equal((await call("get", `/curricula/${made.wmc}/subject?regulation=${regulation}`)).json.regulation.id, regulation);
    const line = (await call("post", `/curricula/${made.wmc}/lines`, { name: "Neu", copyOf: made.standard, regulationId: regulation })).json;
    assert.deepEqual([line.regulationId, line.unlinked], [regulation, []]);
    assert.equal((await call("delete", `/regulations/${regulation}`, { confirm: false }, as(people.admin))).status, 409);
    assert.equal((await call("delete", `/programme-tables/${created.tableId}`, { confirm: true }, as(people.admin))).json.deleted, true);
  });
});

describe("the MCP tools", () => {
  test("an admin starts, corrects and deletes after confirming; a write names its regulation once there are several", async () => {
    const made = school();
    const input = { year: 2023, programmeId: made.hif, table: true, curriculumIds: [made.wmc] };
    assert.match((await tool("start_regulation", input, people.teacher)).refused, /admin|Forbidden/i);
    const plan = await tool("start_regulation", input);
    assert.ok(!plan.refused, plan.refused);
    assert.equal(regulationsOf(db, made.wmc).length, 1, "the plan stores nothing");
    await tool("start_regulation", { ...input, confirm: true });
    const regulation = regulationsOf(db, made.wmc)[1].id;
    const told = await tool("get_programme", { programmeId: made.hif }, people.teacher);
    assert.equal(told.tables.length, 2);
    assert.match((await tool("set_legal_competences", { curriculumId: made.wmc, legalCompetences: [] })).refused, new RegExp(String(regulation)));
    const kept = legalCompetencesOf(db, regulation).map(({ id, name, grade }) => ({ id, name, grade }));
    const changed = await tool("set_legal_competences", { curriculumId: made.wmc, regulationId: regulation, legalCompetences: [...kept, { name: "Neu", grade: 5 }] });
    assert.ok(!changed.refused, changed.refused);
    assert.deepEqual([legalCompetencesOf(db, regulation).length, legalCompetencesOf(db, regulationFor(db, made.wmc, 2022).id).length], [3, 2]);
    assert.match((await tool("create_line", { curriculumId: made.wmc, name: "X" }, people.teacher)).refused, /regulationId/);
    assert.ok(!(await tool("update_regulation", { regulationId: regulation, year: 2024, confirm: true })).refused);
    assert.equal(regulationFor(db, made.wmc, 2023).from, null);
    assert.ok(!(await tool("delete_regulation", { regulationId: regulation, confirm: true })).refused);
    assert.equal(regulationsOf(db, made.wmc).length, 1);
  });
});
