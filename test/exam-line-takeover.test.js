/**
 * A class's line holds from a day (`line-takeover`), by unit: the step that
 * gives a choice its day (migration 070), the stretches and what stays of one
 * that ended, the correction of the last change, which line a course and a
 * column read, what counts as assessed earlier (`competences`), the
 * comparison of a takeover, and the board of a class stitched from its
 * stretches (`class-curriculum`).
 *
 * No browser, no login, no server, no corpus: a database of the check's own,
 * and a clock of its own - today is 04.10.2027 in every check.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { boardOf, pastColumnOf, refusePastSemester } from "../exam/class-board.js";
import { placesOf, setLineBlock, setLineBlockUse } from "../exam/class-curriculum.js";
import { closeYear, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, checkedCompetences, competencesOf, competencesOfCourse, owed, removeCompetence, setCover, updateCompetence } from "../exam/competences.js";
import { courseScope } from "../exam/course-scope.js";
import { addBlock, createCurriculum } from "../exam/curriculum.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { courseOverview, createColumn, missingAndCoverage, setResult, studentRecord } from "../exam/gradebook.js";
import {
  changeLineFrom,
  classLineOf,
  createLine,
  cutLoose,
  deleteLine,
  effectiveLineId,
  followLine,
  lineIdOfCourse,
  moveLineChange,
  setDefaultLine,
  stretchesOf,
  takeBackLineChange,
  withLineChange,
  withStretchChange,
} from "../exam/lines.js";
import { setProgramme } from "../exam/programmes.js";
import { compareLine } from "../exam/takeover.js";
import { parsePeriods } from "../exam/client/periods.js";
import { enterLessons, enterTeacher } from "./exam-fixtures.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45");
const today = "2027-10-04";
const firstDay = "2027-09-13";
let dir;
let db;

beforeEach(() => {
  mock.timers.enable({ apis: ["Date"], now: Date.parse(`${today}T10:00:00Z`) });
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-takeover-"));
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
  mock.timers.reset();
});

/** What a call throws, as its key with its params, or null. */
function refusal(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return { key: error.key ?? error.message, params: error.params ?? {}, until: error.until, field: error.field };
  }
}

const by = { username: "amaier" };
const admin = { admin: true, username: "tadmin", scope: { all: true, classIds: new Set() } };
const count = (sql, ...params) => db.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get(...params).n;
const pagesOf = (title, n) => Array.from({ length: n }, (_, index) => `WMC/${title} ${index + 1} (PRES).md`);
const titles = (places) => [...places.values()].filter((place) => place.used).map((place) => `${place.title} ${place.grade}/${place.semester}`);

/**
 * The school of the change's scenarios. Today is 04.10.2027, in `2027/28`;
 * `2026/27` has ended and is not closed yet (`close()` closes it).
 *
 * `WMC` holds in the school's standard `Docker` (4 WS, six pages),
 * `Kubernetes` (4 SS, two pages), `JPA` (4 SS, three pages) and `Threads`
 * (5 WS, one page), and offers `Podman`, meant for 4 WS, with six pages.
 *
 * The default line `Standard` holds under the legal competence 4.1 `Container
 * betreiben` (covered by `Docker`) and `Cluster betreiben` (`Kubernetes`),
 * and under 4.2 `Queues einsetzen`, taught in grade 5 (`Threads`). `Maier`
 * is a copy of it that leaves `Docker` out, takes `Podman` in 4 WS and
 * teaches `Kubernetes` in 5 WS. `Gunter` is no copy and holds two competences
 * of its own under 4.1.
 *
 * `4CHIF` of `2026/27` (students a, b and f) held all of `Docker` in October
 * and all of `Kubernetes` in March, and was assessed in `Container betreiben`
 * in May (a, b, f) and in `Queues einsetzen` in June (a, b, f). It is `5CHIF`
 * in `2027/28` with a, b and e, who joined later. `4BHIF` of `2027/28` holds
 * f, who repeats, and g. `4AHIF` of `2027/28` holds h. `tdent` teaches `WMC`
 * in all of them.
 */
function school() {
  const last = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  const year = createYear(db, { name: "2027/28", startsOn: firstDay, summerStartsOn: "2028-02-21", endsOn: "2028-07-07" });
  setCurrentYear(db, year.id);
  const curriculum = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" });
  const id = curriculum.id;
  const add = (grade, semester, title, n, offered = false) => {
    const blockId = addBlock(db, id, { grade, semester, title, offered }).blocks.find((block) => block.title === title).id;
    pagesOf(title, n).forEach((corpusPath, position) => db.prepare("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, ?, 'page', ?)").run(blockId, position, corpusPath));
    return blockId;
  };
  const blocks = { docker: add(4, 1, "Docker", 6), kubernetes: add(4, 2, "Kubernetes", 2), jpa: add(4, 2, "JPA", 3), threads: add(5, 1, "Threads", 1), podman: add(4, 1, "Podman", 6, true) };
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: id, lessons: [0, 0, 0, 3, 3] }] });
  const legal = { one: addLegalCompetence(db, id, { grade: 4, name: "Container" }), two: addLegalCompetence(db, id, { grade: 4, name: "Verteilte Systeme" }) };
  const standard = createLine(db, id, { name: "Standard" }, { username: "gunter" });
  setDefaultLine(db, id, standard);
  const competence = (lineId, name, legalId, blockId, grade = null) => {
    const made = addCompetence(db, lineId, { name, legalId, ...(grade ? { grade } : {}) });
    if (blockId) setCover(db, lineId, blockId, made, true);
    return made;
  };
  const c = {
    container: competence(standard, "Container betreiben", legal.one, blocks.docker),
    cluster: competence(standard, "Cluster betreiben", legal.one, blocks.kubernetes),
    queues: competence(standard, "Queues einsetzen", legal.two, blocks.threads, 5),
  };
  const maier = createLine(db, id, { name: "Maier", copyOf: standard }, by);
  setLineBlockUse(db, maier, blocks.docker, false, { programmeId: programme, username: "amaier" });
  setLineBlockUse(db, maier, blocks.podman, true, { programmeId: programme, username: "amaier" });
  setLineBlock(db, maier, blocks.kubernetes, { grade: 5, semester: 1 }, { programmeId: programme, username: "amaier" });
  const gunter = createLine(db, id, { name: "Gunter" }, { username: "gunter" });
  c.images = competence(gunter, "Images bauen", legal.one, blocks.docker);
  c.registry = competence(gunter, "Registry betreiben", legal.one, blocks.docker);

  const klass = (yearId, name, students) => {
    const classId = createClass(db, yearId, { name, students: students.map((username) => ({ username, name: `Pupil ${username.toUpperCase()}` })) }).id;
    const course = createCourse(db, classId, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: id });
    enterTeacher(db, classId, "tdent");
    enterLessons(db, course.id, "tdent", [{ weekday: 1, period: 1 }], periods);
    return { id: classId, courseId: course.id, course: () => getCourse(db, course.id), cohort: getCourse(db, course.id).cohort };
  };
  const four = klass(last.id, "4chif", ["a", "b", "f"]);
  const five = klass(year.id, "5chif", ["a", "b", "e"]);
  const repeat = klass(year.id, "4bhif", ["f", "g"]);
  const ahif = klass(year.id, "4ahif", ["h"]);
  const hold = (courseId, date, corpusPath) => db.prepare("INSERT INTO plan_entry (course_id, date, period, position, path, held_by, held_at) VALUES (?, ?, 1, 0, ?, 'tdent', ?)").run(courseId, date, corpusPath, `${date}T08:00:00.000Z`);
  pagesOf("Docker", 6).forEach((corpusPath, index) => hold(four.courseId, `2026-10-${String(5 + index).padStart(2, "0")}`, corpusPath));
  pagesOf("Kubernetes", 2).forEach((corpusPath, index) => hold(four.courseId, `2027-03-${String(8 + index).padStart(2, "0")}`, corpusPath));
  const assess = (courseId, date, name, competences, students) => {
    const column = createColumn(db, courseId, { kind: "plusminus", date, name, competences });
    for (const username of students) setResult(db, column.id, username, { mark: "+" });
    return column;
  };
  assess(four.courseId, "2027-05-10", "Container", [c.container], ["a", "b", "f"]);
  assess(four.courseId, "2027-06-07", "Queues", [c.queues], ["a", "b", "f"]);
  const close = () => closeYear(db, last.id, today);
  return { last, year, id, blocks, programme, legal, standard, maier, gunter, c, four, five, repeat, ahif, hold, assess, close };
}

/** The stretches of a class, as `[from, until, name, own, closed]`. */
const stretches = (cohort, curriculumId) => stretchesOf(db, cohort, curriculumId).map((each) => [each.from, each.until, each.name, each.own, each.closed]);

describe("the step that gives a choice of a line its day (migration 070)", () => {
  test("on an updated database every class follows what it followed, from the start; a class may hold several copies, and a line can be closed", () => {
    const old = new DatabaseSync(path.join(dir, "old.sqlite"));
    old.exec("PRAGMA foreign_keys = ON");
    const logged = [];
    const log = mock.method(console, "log", (line) => logged.push(String(line)));
    try {
      migrate(old, path.join(dir, "old.sqlite"), readMigrations().slice(0, 69));
      const insert = (sql, ...params) => Number(old.prepare(sql).run(...params).lastInsertRowid);
      const wmc = insert("INSERT INTO curriculum (name) VALUES ('WMC')");
      const standard = insert("INSERT INTO line (curriculum_id, name) VALUES (?, 'Standard')", wmc);
      const maier = insert("INSERT INTO line (curriculum_id, name) VALUES (?, 'Maier')", wmc);
      old.prepare("UPDATE curriculum SET default_line_id = ? WHERE id = ?").run(standard, wmc);
      const copy = insert("INSERT INTO line (curriculum_id, class_letters, class_entry, copied_from, copied_from_name, cut_at) VALUES (?, 'chif', 2023, ?, 'Standard', '2027-01-01T08:00:00.000Z')", wmc, standard);
      old.prepare("INSERT INTO class_line (letters, entry, curriculum_id, line_id, by, at) VALUES ('ahif', 2023, ?, ?, 'amaier', '2026-09-20T08:00:00.000Z')").run(wmc, maier);
      old.prepare("INSERT INTO class_line (letters, entry, curriculum_id, line_id, at) VALUES ('chif', 2023, ?, ?, '2027-01-01T08:00:00.000Z')").run(wmc, copy);
      const cohorts = [{ letters: "ahif", entry: 2023 }, { letters: "bhif", entry: 2023 }, { letters: "chif", entry: 2023 }];
      const was = cohorts.map((cohort) => effectiveLineId(old, cohort, wmc));
      assert.deepEqual(was, [maier, standard, copy]);
      migrate(old, path.join(dir, "old.sqlite"));
      assert.deepEqual(cohorts.map((cohort) => effectiveLineId(old, cohort, wmc)), was);
      assert.deepEqual(old.prepare("SELECT letters, from_date, line_id, by FROM class_line ORDER BY letters").all().map((row) => ({ ...row })), [
        { letters: "ahif", from_date: "", line_id: maier, by: "amaier" },
        { letters: "chif", from_date: "", line_id: copy, by: null },
      ]);
      assert.ok(logged.some((line) => line.includes("070-line-takeover") && line.includes("2 choice(s)")), "the step reports what it carried over");
      // A second copy of the same class in the same curriculum, closed: what a stretch that ended holds.
      insert("INSERT INTO line (curriculum_id, regulation_id, class_letters, class_entry, cut_at, closed_at) SELECT curriculum_id, id, 'chif', 2023, '2027-01-02T08:00:00.000Z', '2027-01-02T08:00:00.000Z' FROM curriculum_regulation WHERE curriculum_id = ?", wmc);
      // The triggers came along: a line of another class is refused, also for a later day.
      assert.throws(() => old.prepare("INSERT INTO class_line (letters, entry, curriculum_id, from_date, line_id, at) VALUES ('ahif', 2023, ?, '2027-03-01', ?, 'x')").run(wmc, copy), /a line of another curriculum or class/);
      assert.throws(() => old.prepare("INSERT INTO class_line (letters, entry, curriculum_id, from_date, line_id, at) VALUES ('ahif', 2023, ?, 'soon', ?, 'x')").run(wmc, maier), /CHECK/);
    } finally {
      log.mock.restore();
      old.close();
    }
  });
});

describe("a class's line holds from a day (line-takeover)", () => {
  test("from grade 5 on: two stretches, and no lesson, column or tick has changed; the earlier one is a closed copy of the class", () => {
    const s = school();
    const facts = () => [count("plan_entry"), count("assessment"), count("manual_entry"), count("assessment_competence")];
    const before = facts();
    assert.deepEqual(stretches(s.five.cohort, s.id), [[null, null, "Standard", false, false]]);
    const answer = changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    assert.deepEqual([answer.changed, answer.from, answer.line.name], [true, firstDay, "Maier"]);
    assert.deepEqual(stretches(s.five.cohort, s.id), [[null, "2027-09-12", "Standard", false, true], [firstDay, null, "Maier", false, false]]);
    assert.deepEqual(facts(), before);
    const [ended] = stretchesOf(db, s.five.cohort, s.id);
    assert.deepEqual([ended.copiedFrom, ended.closedAt], [{ id: s.standard, name: "Standard", gone: false }, today]);
    // The line by day: yesterday's, today's, and the other classes are untouched.
    assert.deepEqual([effectiveLineId(db, s.five.cohort, s.id, "2027-09-12"), effectiveLineId(db, s.five.cohort, s.id, firstDay), effectiveLineId(db, s.five.cohort, s.id)], [ended.lineId, s.maier, s.maier]);
    assert.equal(effectiveLineId(db, s.repeat.cohort, s.id), s.standard);
    const follows = classLineOf(db, s.five.cohort, s.id);
    assert.deepEqual([follows.line.name, follows.chosen, follows.own, follows.history.length], ["Maier", true, false, 2]);
  });

  test("in the middle of a year, before lessons already held; refused in the future, behind an earlier change, in a closed year, and for the line that holds", () => {
    const s = school();
    s.hold(s.ahif.courseId, "2027-09-28", "WMC/Docker 1 (PRES).md");
    assert.equal(changeLineFrom(db, s.ahif.cohort, s.id, s.maier, "2027-09-20", by).from, "2027-09-20", "a day before a lesson held is accepted");
    assert.deepEqual(refusal(() => changeLineFrom(db, s.ahif.cohort, s.id, s.gunter, "2027-10-05", by)).key, "exam.errors.takeover.future");
    assert.deepEqual([refusal(() => changeLineFrom(db, s.ahif.cohort, s.id, s.gunter, "2027-09-20", by)).key, refusal(() => changeLineFrom(db, s.ahif.cohort, s.id, s.gunter, "2027-09-14", by)).key], ["exam.errors.takeover.behind", "exam.errors.takeover.behind"]);
    assert.equal(refusal(() => changeLineFrom(db, s.ahif.cohort, s.id, s.maier, today, by)).key, "exam.errors.takeover.same");
    assert.equal(refusal(() => changeLineFrom(db, s.ahif.cohort, s.id, s.gunter, "yesterday", by)).key, "exam.errors.takeover.day");
    s.close();
    const closed = refusal(() => changeLineFrom(db, s.five.cohort, s.id, s.maier, "2027-03-01", by));
    assert.deepEqual([closed.key, closed.params.year, closed.field], ["exam.errors.takeover.closedYear", "2026/27", "from"]);
    assert.deepEqual(stretches(s.five.cohort, s.id), [[null, null, "Standard", false, false]], "a refused change changes nothing");
    assert.deepEqual(stretches(s.ahif.cohort, s.id).map(([from]) => from), [null, "2027-09-20"]);
  });

  test("a class planned for itself: no confirmation, its copy stays as its earlier stretch with its own competence and that one's tick", () => {
    const s = school();
    const { lineId: copy } = cutLoose(db, s.five.cohort, s.id, by);
    const kafka = addCompetence(db, copy, { name: "Kafka Streams einsetzen", legalId: s.legal.two });
    const column = s.assess(s.five.courseId, "2027-09-20", "Kafka", [kafka], ["a"]);
    const answer = changeLineFrom(db, s.five.cohort, s.id, s.maier, today, by);
    assert.equal(answer.changed, true);
    assert.deepEqual(stretches(s.five.cohort, s.id), [[null, "2027-10-03", null, true, true], [today, null, "Maier", false, false]]);
    assert.ok(competencesOf(db, s.id, copy).some((each) => each.id === kafka), "the copy still holds it");
    assert.equal(count("assessment_competence WHERE assessment_id = ? AND competence_id = ?", column.id, kafka), 1);
  });
});

describe("a stretch that ended stays as it was (line-takeover)", () => {
  test("later changes of the line, of the default line, and the line's deletion do not reach it; every write into it is refused with the day it ended", () => {
    const s = school();
    // 5chif chose nothing and followed the default line; 4ahif chose Maier.
    followLine(db, s.ahif.cohort, s.id, s.maier, {}, by);
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    changeLineFrom(db, s.ahif.cohort, s.id, s.standard, "2027-09-27", by);
    const ended = stretchesOf(db, s.five.cohort, s.id)[0].lineId;
    const was = titles(placesOf(db, s.id, ended));
    assert.deepEqual(was, ["Docker 4/1", "Kubernetes 4/2", "JPA 4/2", "Threads 5/1"]);
    // An owner of `Standard` moves Docker and rewords a competence; an admin makes `Gunter` the default line.
    setLineBlock(db, s.standard, s.blocks.docker, { grade: 4, semester: 2 }, { programmeId: s.programme });
    updateCompetence(db, s.standard, s.c.container, { name: "Container orchestrieren" });
    setDefaultLine(db, s.id, s.gunter);
    assert.deepEqual(titles(placesOf(db, s.id, ended)), was);
    assert.equal(competencesOf(db, s.id, ended).find((each) => each.id === s.c.container).name, "Container betreiben");
    assert.equal(effectiveLineId(db, s.five.cohort, s.id, "2027-06-01"), ended);

    // A write into the past, by place and by competence.
    const moved = refusal(() => setLineBlock(db, ended, s.blocks.docker, { grade: 5, semester: 1 }, { programmeId: s.programme }));
    assert.deepEqual([moved.key, moved.until], ["exam.errors.takeover.ended", "2027-09-12"]);
    assert.equal(refusal(() => updateCompetence(db, ended, s.c.container, { name: "Anders" })).key, "exam.errors.takeover.ended");
    assert.equal(refusal(() => addCompetence(db, ended, { name: "Neu", legalId: s.legal.one })).key, "exam.errors.takeover.ended");
    assert.equal(refusal(() => removeCompetence(db, ended, s.c.container)).key, "exam.errors.takeover.ended");
    assert.equal(refusal(() => withLineChange(db, { lineId: ended }, () => null)).key, "exam.errors.takeover.ended");

    // `Maier`, which no class follows today and 4ahif followed until 26.09., is deleted: the stretch stays and says that it is gone.
    followLine(db, s.five.cohort, s.id, s.gunter, {}, by);
    assert.deepEqual(deleteLine(db, s.maier), { deleted: s.maier, name: "Maier" });
    const [first] = stretchesOf(db, s.ahif.cohort, s.id);
    assert.deepEqual([first.name, first.copiedFrom, first.until], ["Maier", { id: null, name: "Maier", gone: true }, "2027-09-26"]);
    assert.ok(titles(placesOf(db, s.id, first.lineId)).includes("Podman 4/1"), "with what Maier taught");
    // The whole-stretch choice replaced only today's stretch of 5chif.
    assert.deepEqual(stretches(s.five.cohort, s.id), [[null, "2027-09-12", "Standard", false, true], [firstDay, null, "Gunter", false, false]]);
  });
});

describe("the last change of line can be corrected (line-takeover)", () => {
  test("the wrong day is moved within the limits; Undo of a change and of a move puts the stretches back", () => {
    const s = school();
    const changed = withStretchChange(db, s.five.cohort, s.id, () => changeLineFrom(db, s.five.cohort, s.id, s.maier, "2027-09-20", by));
    const copies = count("line WHERE name IS NULL");
    const moved = withStretchChange(db, s.five.cohort, s.id, () => moveLineChange(db, s.five.cohort, s.id, firstDay, by));
    assert.deepEqual([moved.answer.moved, moved.answer.from, count("line WHERE name IS NULL")], [true, firstDay, copies]);
    assert.deepEqual(stretches(s.five.cohort, s.id), [[null, "2027-09-12", "Standard", false, true], [firstDay, null, "Maier", false, false]]);
    assert.equal(refusal(() => moveLineChange(db, s.five.cohort, s.id, "2027-10-05", by)).key, "exam.errors.takeover.future");
    assert.equal(refusal(() => moveLineChange(db, s.repeat.cohort, s.id, firstDay, by)).key, "exam.errors.takeover.noChange");
    // The change's own Undo is refused once the day was moved; the move's Undo works, then the change's.
    assert.equal(refusal(() => changed.restore()).key, "exam.errors.undo.changed");
    moved.restore();
    assert.deepEqual(stretches(s.five.cohort, s.id).map(([from]) => from), [null, "2027-09-20"]);
    changed.restore();
    assert.deepEqual([stretches(s.five.cohort, s.id), count("line WHERE name IS NULL"), count("class_line")], [[[null, null, "Standard", false, false]], 0, 0]);
  });

  test("taken back: the class follows the line again, as one stretch from the start - the default line without a choice, a chosen line as chosen", () => {
    const s = school();
    followLine(db, s.ahif.cohort, s.id, s.maier, {}, by);
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    changeLineFrom(db, s.ahif.cohort, s.id, s.gunter, "2027-09-20", by);
    const back = takeBackLineChange(db, s.five.cohort, s.id);
    assert.deepEqual([back.takenBack, back.follows.line.name, back.follows.chosen], [true, "Standard", false]);
    assert.deepEqual([stretches(s.five.cohort, s.id), count("class_line WHERE letters = 'chif'")], [[[null, null, "Standard", false, false]], 0]);
    const chosen = takeBackLineChange(db, s.ahif.cohort, s.id);
    assert.deepEqual([chosen.follows.line.name, chosen.follows.chosen, count("line WHERE name IS NULL")], ["Maier", true, 0]);
    assert.equal(refusal(() => takeBackLineChange(db, s.five.cohort, s.id)).key, "exam.errors.takeover.noChange");
  });

  test("taken back after an own change: what goes is named first, and nothing changes until it is confirmed; own planning and a line that is gone come back as the class's copy", () => {
    const s = school();
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    // The class places Kubernetes for itself since the change.
    withLineChange(db, { cohort: s.five.cohort, curriculumId: s.id }, (lineId) => setLineBlock(db, lineId, s.blocks.kubernetes, { grade: 5, semester: 2 }, { programmeId: s.programme }), by);
    const asked = takeBackLineChange(db, s.five.cohort, s.id);
    assert.equal(asked.takenBack, false);
    assert.deepEqual(asked.loses.places.map((each) => [each.title, each.own]), [["Kubernetes", { grade: 5, semester: 2 }]]);
    assert.equal(stretchesOf(db, s.five.cohort, s.id).length, 2, "nothing changed");
    assert.equal(takeBackLineChange(db, s.five.cohort, s.id, { confirm: true }).follows.line.name, "Standard");
    assert.equal(count("line WHERE name IS NULL"), 0);

    // 4ahif was planned for itself before the change: its copy is opened again.
    const { lineId: copy } = cutLoose(db, s.ahif.cohort, s.id, by);
    changeLineFrom(db, s.ahif.cohort, s.id, s.maier, "2027-09-20", by);
    const own = takeBackLineChange(db, s.ahif.cohort, s.id);
    assert.deepEqual([own.follows.own, own.follows.line.id, db.prepare("SELECT closed_at FROM line WHERE id = ?").get(copy).closed_at], [true, copy, null]);

    // 4bhif followed Gunter, changed to Maier, and Gunter was deleted since: it is planned for itself on Gunter as it stood.
    followLine(db, s.repeat.cohort, s.id, s.gunter, {}, by);
    changeLineFrom(db, s.repeat.cohort, s.id, s.maier, "2027-09-20", by);
    deleteLine(db, s.gunter);
    const gone = takeBackLineChange(db, s.repeat.cohort, s.id);
    assert.deepEqual([gone.follows.own, gone.follows.line.copiedFrom, gone.stretches.length], [true, { id: null, name: "Gunter", gone: true }, 1]);
    assert.deepEqual(competencesOf(db, s.id, gone.follows.line.id).map((each) => each.name), ["Images bauen", "Registry betreiben"]);
  });
});

describe("a course and a column read the line of their time (line-takeover)", () => {
  test("last year's course reads `Standard` as it stood, this year's course owes what `Maier` teaches in grade 5", () => {
    const s = school();
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    setLineBlock(db, s.standard, s.blocks.docker, { grade: 5, semester: 2 }, { programmeId: s.programme });
    const ended = stretchesOf(db, s.five.cohort, s.id)[0].lineId;
    assert.deepEqual([lineIdOfCourse(db, s.four.course()), lineIdOfCourse(db, s.five.course())], [ended, s.maier]);
    const block = (course, blockId) => courseScope(db, course).blockIds.has(blockId);
    // The panel of 4chif: Docker and Kubernetes as `Standard` had them; no Podman.
    assert.deepEqual([block(s.four.course(), s.blocks.docker), block(s.four.course(), s.blocks.kubernetes), block(s.four.course(), s.blocks.podman)], [true, true, false]);
    // 5chif: Kubernetes in 5 WS by `Maier`, and Threads.
    assert.deepEqual([block(s.five.course(), s.blocks.kubernetes), block(s.five.course(), s.blocks.threads), block(s.five.course(), s.blocks.docker)], [true, true, false]);
    assert.deepEqual([...owed(db, s.five.course())].sort(), [s.c.cluster, s.c.queues].sort(), "the cluster's block moved into grade 5");
    assert.deepEqual([...owed(db, s.four.course())].sort(), [s.c.container, s.c.cluster].sort());
  });

  test("a change within a year holds for the whole course: a tick for what the new line does not hold stays stored and does not count, and cannot be named any more", () => {
    const s = school();
    // 4ahif under `Standard` until 26.09.: a column of 20.09. is ticked for `Container betreiben`, which `Gunter` does not hold.
    const column = s.assess(s.ahif.courseId, "2027-09-20", "Early", [s.c.container], ["h"]);
    changeLineFrom(db, s.ahif.cohort, s.id, s.gunter, "2027-09-27", by);
    const course = s.ahif.course();
    assert.deepEqual(competencesOfCourse(db, course).map((each) => each.name), ["Images bauen", "Registry betreiben"]);
    assert.equal(count("assessment_competence WHERE assessment_id = ?", column.id), 1, "the tick stays stored");
    const overview = courseOverview(db, course.id, "ws");
    assert.deepEqual(overview.columns.find((each) => each.id === column.id).competences, { inherited: [], own: [] });
    assert.deepEqual(overview.missing.notAssessed.sort(), [s.c.images, s.c.registry].sort());
    assert.equal(refusal(() => checkedCompetences(db, course, [s.c.container])).key, "exam.errors.competences.foreign");
    // The comparison still reads it by the stretch its column's day lies in.
    const legal = compareLine(db, s.ahif.cohort, s.id).legal.find((each) => each.id === s.legal.one);
    assert.deepEqual(legal.had.map((each) => [each.name, each.assessed, each.line]), [["Container betreiben", true, "Standard"], ["Cluster betreiben", false, "Standard"]]);
    assert.deepEqual([legal.expects.map((each) => [each.name, each.state]), legal.covered], [[["Images bauen", "ahead"], ["Registry betreiben", "ahead"]], true]);
  });
});

describe("assessed earlier (competences)", () => {
  /** What the gradebook of a course tells: `[not assessed, assessed earlier, who misses what, who is assessed earlier in what]`. */
  const told = (course) => {
    const { missing } = missingAndCoverage(db, course.id);
    return [missing.notAssessed, missing.assessedEarlier, missing.students, missing.studentsEarlier];
  };

  test("assessed last year: told as assessed earlier with year and class, missed only by who joined later; in a closed year the results still count", () => {
    const s = school();
    const where = { year: "2026/27", class: "4chif" };
    const check = () => {
      const [notAssessed, earlier, students, studentsEarlier] = told(s.five.course());
      // 5chif owes `Queues einsetzen` (grade 5) and, by the default line, nothing of grade 4.
      assert.deepEqual([notAssessed, earlier, students], [[], [{ id: s.c.queues, ...where }], { e: [s.c.queues] }]);
      assert.deepEqual(studentsEarlier, { a: [{ id: s.c.queues, ...where }], b: [{ id: s.c.queues, ...where }] });
    };
    check();
    s.close();
    check();
    assert.equal(missingAndCoverage(db, s.four.courseId).missing, null, "a closed year tells nothing of its own");
    // The coverage counts it and says so: all for the course, none for e.
    const { legalCoverage } = courseOverview(db, s.five.courseId, "ws");
    const two = (list) => list.find((each) => each.id === s.legal.two);
    assert.deepEqual([two(legalCoverage.course).state, two(legalCoverage.course).earlierYear], ["all", [s.c.queues]]);
    assert.deepEqual([two(legalCoverage.students.a).state, two(legalCoverage.students.a).earlierYear, two(legalCoverage.students.e).state], ["all", [s.c.queues], "none"]);
    // The record of a student: the year and the class, and no value of the earlier result.
    const record = studentRecord(db, s.five.courseId, "a").competences.find((each) => each.id === s.c.queues);
    assert.deepEqual([record.state, record.earlier, record.columns], ["assessedEarlier", where, []]);
    assert.equal(studentRecord(db, s.five.courseId, "e").competences.find((each) => each.id === s.c.queues).state, "missing");
    const answer = JSON.stringify(missingAndCoverage(db, s.five.courseId));
    assert.ok(!/"(points|grade|value|mark|note)"/.test(answer), "no value of an earlier result leaves");
  });

  test("once a column of the course assesses it, it is assessed in the course; who has an earlier result is not missing it", () => {
    const s = school();
    s.assess(s.five.courseId, "2027-09-27", "Queues again", [s.c.queues], ["e"]);
    const [notAssessed, earlier, students] = told(s.five.course());
    assert.deepEqual([notAssessed, earlier, students], [[], [], {}], "a and b count by last year, e by this year's column");
  });

  test("a student who repeats brings their assessments along; one student's earlier result opens nothing for the class", () => {
    const s = school();
    // 4bhif assesses `Container betreiben`: g has a result, f was absent - and was assessed in it in 4chif.
    s.assess(s.repeat.courseId, "2027-09-27", "Container", [s.c.container], ["g"]);
    const [notAssessed, earlier, students, studentsEarlier] = told(s.repeat.course());
    assert.deepEqual([students, earlier], [{}, []], "f is not missing it, and nothing is assessed earlier for the class");
    assert.deepEqual(studentsEarlier, { f: [{ id: s.c.container, year: "2026/27", class: "4chif" }] });
    // `Cluster betreiben`: no column of 4bhif, and nobody has an earlier result: not assessed yet, missed by nobody.
    assert.deepEqual(notAssessed, [s.c.cluster]);
    // f alone has an earlier result in `Queues einsetzen`, which 4bhif does not owe: it is not told at all.
    assert.ok(!JSON.stringify([notAssessed, students]).includes(String(s.c.queues)) || s.c.queues === s.c.cluster);
    assert.deepEqual(studentRecord(db, s.repeat.courseId, "f").competences.map((each) => [each.name, each.state]), [["Container betreiben", "assessedEarlier"], ["Cluster betreiben", "open"]]);
  });

  test("the earlier course is read with its own line: a competence a later line words differently counts, one only the earlier line held does not appear", () => {
    const s = school();
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    updateCompetence(db, s.maier, s.c.queues, { name: "Messaging einsetzen" });
    const kept = addCompetence(db, s.maier, { name: "Nur Maier", legalId: s.legal.two, grade: 5 });
    const [notAssessed, earlier, students] = told(s.five.course());
    // `Maier` teaches Kubernetes in 5 WS, so 5chif owes `Cluster betreiben` too.
    assert.deepEqual([notAssessed, earlier.map((each) => each.id), students], [[s.c.cluster, kept], [s.c.queues], { e: [s.c.queues] }]);
  });
});

describe("what a class had is compared with what a line expects (line-takeover)", () => {
  const names = (list) => list.map((each) => `${each.title} ${each.held.done}/${each.held.total}`);

  test("before the change: Podman open, Kubernetes held already, Docker not taught by the line - and nothing has changed", () => {
    const s = school();
    const compared = compareLine(db, s.five.cohort, s.id, { lineId: s.maier, date: firstDay });
    assert.deepEqual(compared.change, { lineId: s.maier, name: "Maier", date: firstDay, candidate: true });
    assert.deepEqual([names(compared.blocks.open), names(compared.blocks.held), names(compared.blocks.dropped)], [["Podman 0/6", "JPA 0/3"], ["Kubernetes 2/2"], ["Docker 6/6"]]);
    assert.deepEqual([compared.blocks.open[0].label, compared.blocks.held[0].label], ["4 WS", "5 WS"]);
    assert.deepEqual(compared.counts, { open: 2, held: 1, dropped: 1, notDone: 0, legalOpen: 0 });
    // The same competences: `Container betreiben` was assessed in May and counts under what `Maier` expects; `Cluster betreiben` is ahead in 5 WS.
    const one = compared.legal.find((each) => each.id === s.legal.one);
    assert.deepEqual(one.had.map((each) => [each.name, each.assessed, each.line]), [["Container betreiben", true, "Standard"], ["Cluster betreiben", false, "Standard"]]);
    assert.deepEqual([one.expects.map((each) => [each.name, each.state]), one.covered], [[["Container betreiben", "assessed"], ["Cluster betreiben", "ahead"]], true]);
    assert.deepEqual([stretches(s.five.cohort, s.id), count("line WHERE name IS NULL")], [[[null, null, "Standard", false, false]], 0]);
    assert.deepEqual(compareLine(db, s.five.cohort, s.id), { change: null }, "a class with one stretch had no change");
  });

  test("other competences under one legal competence: had and assessed on one side, open on the other, and the legal competence is covered", () => {
    const s = school();
    const one = compareLine(db, s.five.cohort, s.id, { lineId: s.gunter, date: firstDay }).legal.find((each) => each.id === s.legal.one);
    assert.deepEqual(one.had.map((each) => [each.name, each.assessed]), [["Container betreiben", true], ["Cluster betreiben", false]]);
    // `Gunter` teaches both in `Docker`, 4 WS, which is over for 5chif on that day.
    assert.deepEqual([one.expects.map((each) => [each.name, each.state]), one.covered], [[["Images bauen", "open"], ["Registry betreiben", "open"]], true]);
    const two = compareLine(db, s.five.cohort, s.id, { lineId: s.gunter, date: firstDay }).legal.find((each) => each.id === s.legal.two);
    assert.deepEqual([two.had.map((each) => each.name), two.expects, two.covered], [["Queues einsetzen"], [], true]);
  });

  test("after the change it is told for the last change; a column after the day does not count as had; what is held since closes what was open", () => {
    const s = school();
    s.assess(s.five.courseId, "2027-09-20", "Cluster", [s.c.cluster], ["a"]);
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    const compared = compareLine(db, s.five.cohort, s.id);
    assert.deepEqual(compared.change, { lineId: s.maier, name: "Maier", date: firstDay, candidate: false });
    assert.deepEqual(compared.legal.find((each) => each.id === s.legal.one).had.map((each) => [each.name, each.assessed]), [["Container betreiben", true], ["Cluster betreiben", false]]);
    assert.deepEqual(names(compared.blocks.open), ["Podman 0/6", "JPA 0/3"]);
    pagesOf("Podman", 6).forEach((corpusPath, index) => s.hold(s.five.courseId, `2027-09-${20 + index}`, corpusPath));
    assert.deepEqual(names(compareLine(db, s.five.cohort, s.id).blocks.open), ["JPA 0/3"]);
    assert.deepEqual(names(compareLine(db, s.five.cohort, s.id, { heldBy: "2027-09-22" }).blocks.open), ["Podman 3/6", "JPA 0/3"]);
  });
});

describe("the board of a class shows each semester by the line that held in it (class-curriculum)", () => {
  const board = (s, klass, date = null) => boardOf(db, { classId: klass.id, date }, admin, { clock: () => `${today}T10:00:00.000Z` }).subjects.find((subject) => subject.curriculumId === s.id);
  const bricks = (list) => list.map((block) => `${block.title} ${block.grade}/${block.semester} ${block.held.done}/${block.held.total}`);

  test("one stretch: no mark, no earlier line at a semester, as before", () => {
    const s = school();
    const wmc = board(s, s.five);
    assert.deepEqual([wmc.past, wmc.pastColumns, wmc.changes, wmc.open, wmc.follows.history.length], [undefined, undefined, undefined, undefined, 1]);
    assert.deepEqual(bricks(wmc.blocks), ["Docker 4/1 6/6", "Kubernetes 4/2 2/2", "JPA 4/2 0/3", "Threads 5/1 0/1"]);
  });

  test("grade 4 stays, the change is marked, what the line teaches before the day stands nowhere and is open, and a block can stand twice", () => {
    const s = school();
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    const wmc = board(s, s.five);
    // Grades 1 to 4 say `Standard`, grade 5 is drawn by `Maier`.
    assert.deepEqual(wmc.pastColumns.map((each) => `${each.grade}/${each.semester} ${each.name} ${each.until}`).slice(-2), ["4/1 Standard 2027-09-12", "4/2 Standard 2027-09-12"]);
    assert.equal(wmc.pastColumns.length, 8);
    assert.deepEqual(bricks(wmc.past), ["Docker 4/1 6/6", "Kubernetes 4/2 2/2", "JPA 4/2 0/3"]);
    assert.ok(wmc.past.every((block) => block.ofLine.name === "Standard" && block.ofLine.until === "2027-09-12"));
    // `Maier` has Kubernetes in 5 WS: it stands twice, and both say held. Podman, 4 WS in `Maier`, is drawn nowhere.
    assert.deepEqual(bricks(wmc.blocks), ["Threads 5/1 0/1", "Kubernetes 5/1 2/2"]);
    assert.deepEqual([wmc.blocks[1].held.state, wmc.past[1].held.state], ["all", "all"]);
    // So is JPA, which `Maier` has in 4 SS as `Standard` had, and of which nothing was held.
    assert.deepEqual(wmc.open, [
      { id: s.blocks.podman, title: "Podman", grade: 4, semester: 1, held: { done: 0, total: 6 } },
      { id: s.blocks.jpa, title: "JPA", grade: 4, semester: 2, held: { done: 0, total: 3 } },
    ]);
    assert.deepEqual(wmc.changes.map((each) => [each.date, each.place.grade, each.place.semester, each.place.share, each.from, each.to]), [[firstDay, 5, 1, 0, "Standard", "Maier"]]);
    // The competences follow: those of grade 4 by `Standard`, and the base's in an earlier semester say so.
    assert.deepEqual(wmc.pastCompetences.map((each) => [each.name, each.ofLine.name, each.assessed]), [["Container betreiben", "Standard", true], ["Cluster betreiben", "Standard", false]]);
    assert.deepEqual(wmc.competences.filter((each) => each.past).map((each) => each.name), ["Container betreiben"]);
    // The assessed filling of an earlier brick counts what the block covered in that line.
    assert.deepEqual(wmc.past[0].assessed, { done: 1, total: 1, state: "all" });
  });

  test("nothing is changed in a semester of an earlier line; placing what is open cuts the class loose and closes the list", () => {
    const s = school();
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by);
    assert.deepEqual(pastColumnOf(db, s.five.cohort, s.id, { grade: 4, semester: 2 }, today), { lineId: stretchesOf(db, s.five.cohort, s.id)[0].lineId, name: "Standard", own: false, until: "2027-09-12", closedAt: today });
    assert.equal(pastColumnOf(db, s.five.cohort, s.id, { grade: 5, semester: 1 }, today), null);
    const into = refusal(() => refusePastSemester(db, s.five.cohort, s.id, { grade: 4, semester: 2 }, today));
    assert.deepEqual([into.key, into.params.name, into.until], ["exam.errors.takeover.pastSemester", "Standard", "2027-09-12"]);
    assert.equal(refusal(() => refusePastSemester(db, s.repeat.cohort, s.id, { grade: 4, semester: 1 }, today)), null, "a class with one stretch has no such semester");
    const placed = withLineChange(db, { cohort: s.five.cohort, curriculumId: s.id }, (lineId) => setLineBlock(db, lineId, s.blocks.podman, { grade: 5, semester: 1 }, { programmeId: s.programme }), by);
    assert.deepEqual(placed.cut, { id: s.maier, name: "Maier" });
    const wmc = board(s, s.five);
    assert.deepEqual([wmc.open.map((block) => block.title), wmc.follows.own, wmc.follows.line.copiedFrom.name], [["JPA"], true, "Maier"]);
    assert.ok(bricks(wmc.blocks).includes("Podman 5/1 0/6"));
    assert.deepEqual(wmc.follows.history.map((each) => [each.from, each.name, each.own]), [[null, "Standard", false], [firstDay, null, true]]);
  });

  test("a change within a semester: the earlier line's blocks begun before the day are shown there too, marked as of that line", () => {
    const s = school();
    // 4ahif under `Standard`: three pages of `Docker`, 4 WS, held in September; `Maier` leaves Docker out.
    pagesOf("Docker", 3).forEach((corpusPath, index) => s.hold(s.ahif.courseId, `2027-09-${14 + index}`, corpusPath));
    changeLineFrom(db, s.ahif.cohort, s.id, s.maier, "2027-09-27", by);
    const wmc = board(s, s.ahif);
    assert.deepEqual(wmc.pastColumns.filter((each) => each.grade >= 4), [], "4 WS runs today and is drawn by `Maier`; the grades before it are `Standard`'s");
    assert.deepEqual(wmc.past.map((block) => [block.title, block.grade, block.semester, block.inChange, block.ofLine.name, block.held.done]), [["Docker", 4, 1, true, "Standard", 3]]);
    assert.ok(bricks(wmc.blocks).includes("Podman 4/1 0/6"));
    assert.deepEqual(wmc.changes.map((each) => [each.date, each.place.grade, each.place.semester, each.from, each.to]), [["2027-09-27", 4, 1, "Standard", "Maier"]]);
    assert.ok(wmc.changes[0].place.share > 0 && wmc.changes[0].place.share < 1);
  });
});

describe("the takeover over MCP (mcp-gradebook-tools, mcp-planning-tools)", () => {
  const teacher = { active: true, aud: ["safelearn-mcp"], exp: Math.floor(Date.parse("2030-01-01") / 1000), preferred_username: "tdent", name: "Teacher Dent", ldap: "CN=Teacher Dent,OU=Teachers,DC=example" };
  const tool = (name, args) => examTools(db, { periods }).find((each) => each.name === name).handler(args, { req: (views) => mcpRequestFor(teacher, views), claims: teacher });

  test("get_gradebook tells what is assessed earlier for the course and per student, without a value; without students the course's part alone", async () => {
    const s = school();
    const where = { year: "2026/27", class: "4chif" };
    const whole = await tool("get_gradebook", { courseId: s.five.courseId });
    assert.deepEqual([whole.missing.notAssessed, whole.missing.assessedEarlier, whole.missing.students], [[], [{ id: s.c.queues, ...where }], { e: [s.c.queues] }]);
    assert.deepEqual(whole.missing.studentsEarlier, { a: [{ id: s.c.queues, ...where }], b: [{ id: s.c.queues, ...where }] });
    assert.deepEqual(whole.legalCoverage.course.find((each) => each.id === s.legal.two).earlierYear, [s.c.queues]);
    // A student who repeats: the year and the class, and nothing of the result.
    s.assess(s.repeat.courseId, "2027-09-27", "Container", [s.c.container], ["g"]);
    assert.deepEqual((await tool("get_gradebook", { courseId: s.repeat.courseId })).missing.studentsEarlier, { f: [{ id: s.c.container, ...where }] });
    const bare = await tool("get_gradebook", { courseId: s.five.courseId, students: false });
    assert.deepEqual([bare.missing.assessedEarlier, "studentsEarlier" in bare.missing, "students" in bare.missing], [[{ id: s.c.queues, ...where }], false, false]);
  });

  test("get_class_curriculum tells the stretches, the earlier line of a block and what is open; a write into an earlier semester is refused", async () => {
    const s = school();
    changeLineFrom(db, s.five.cohort, s.id, s.maier, firstDay, by, { today });
    const subject = (await tool("get_class_curriculum", { classId: s.five.id })).subjects[0];
    assert.deepEqual(subject.follows.history.map((each) => [each.from, each.until, each.name, each.ended, each.copiedAt ?? null]), [[null, "2027-09-12", "Standard", true, today], [firstDay, null, "Maier", false, null]]);
    assert.deepEqual(subject.earlierSemesters.filter((each) => each.grade === 4).map((each) => [each.label, each.line, each.until]), [["4 WS", "Standard", "2027-09-12"], ["4 SS", "Standard", "2027-09-12"]]);
    assert.deepEqual(subject.blocks.filter((block) => block.ofLine).map((block) => [block.title, block.label, block.ofLine.name]), [["Docker", "4 WS", "Standard"], ["Kubernetes", "4 SS", "Standard"], ["JPA", "4 SS", "Standard"]]);
    assert.deepEqual(subject.open.map((block) => [block.title, block.label]), [["Podman", "4 WS"], ["JPA", "4 SS"]]);
    assert.deepEqual(subject.changes.map((each) => each.date), [firstDay]);
    await assert.rejects(tool("set_class_block", { classId: s.five.id, blockId: s.blocks.threads, grade: 4, semester: 2 }), /12\.09\.2027|2027-09-12|September/);
    await assert.rejects(tool("set_block_competences", { classId: s.five.id, blockId: s.blocks.jpa, competences: [] }), /12\.09\.2027|2027-09-12|September/);
    assert.equal(count("line WHERE class_letters IS NOT NULL AND closed_at IS NULL"), 0, "nothing was cut loose");
  });
});
