/**
 * The lines of a curriculum (`curriculum-lines`): a curriculum holds lines,
 * a class follows one, a class that is planned for itself holds a copy, and
 * who may change a line - over `exam/lines.js` alone. And the step that
 * carries over what was stored before lines (migration 068), on a database
 * filled at the schema before it.
 *
 * No browser, no login, no server, no corpus: a database of the check's own.
 * That a student is refused every line is a matter of the routes
 * (`exam-board-routes.test.js`).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, mock, test } from "node:test";

import { placesOf, setLineBlock } from "../exam/class-curriculum.js";
import { createClass, createCourse, createYear, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, competencesOf, coversOf, removeCompetence, ticksOf, updateCompetence } from "../exam/competences.js";
import { addBlock, createCurriculum, moveBlock } from "../exam/curriculum.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import {
  classLineOf,
  createLine,
  cutLoose,
  defaultLineId,
  deleteLine,
  effectiveLine,
  effectiveLineId,
  followersOf,
  followLine,
  getLine,
  linesOf,
  mayChangeClass,
  mayChangeLine,
  ownersOf,
  proposedLines,
  requireLineChange,
  setDefaultLine,
  updateLine,
  withLineChange,
} from "../exam/lines.js";
import { setProgramme } from "../exam/programmes.js";
import { regulationFor } from "../exam/regulations.js";
import { parsePeriods } from "../exam/client/periods.js";
import { defaultLine, enterLessons, enterTeacher, tickItem } from "./exam-fixtures.js";

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45");
const pages = { rest: "WMC/(01) REST (PRES).md", k8s: "WMC/(02) Kubernetes (PRES).md", threads: "WMC/(03) Threads (PRES).md" };
let dir;
let db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-lines-"));
  db = openDatabase(path.join(dir, "exam.sqlite")).db;
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

/** What a call throws, or null. */
function refusal(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}

const by = (username) => ({ username });
/** A teacher who sees the classes `classIds`. */
const teacher = (username, ...classIds) => ({ admin: false, username, scope: { all: false, classIds: new Set(classIds) } });
const admin = { admin: true, username: "tadmin", scope: { all: true, classIds: new Set() } };
/** What a class follows (`classLineOf`) without its history of stretches, which `exam-line-takeover.test.js` checks. */
const followsOf = (database, cohort, curriculumId) => {
  const { history, ...told } = classLineOf(database, cohort, curriculumId);
  return told;
};
const count = (sql, ...params) => db.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get(...params).n;

/**
 * `WMC` with `Backend` (4 WS), `Kubernetes` (4 SS) and `Threads` (5 WS), each
 * with a page, in the programme `Informatik` (`hif`) with lessons in the
 * grades 4 and 5, and no line yet. In 2026/27 `tdent` teaches WMC in `5ahif`
 * and `tother` in `5bhif`; `amaier` teaches `AM` in `5ahif` and nothing else.
 */
function school() {
  const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
  setCurrentYear(db, year.id);
  const curriculum = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" });
  const add = (grade, semester, title, corpusPath) => {
    const id = addBlock(db, curriculum.id, { grade, semester, title }).blocks.find((block) => block.title === title).id;
    db.prepare("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, 0, 'page', ?)").run(id, corpusPath);
    return id;
  };
  const blocks = { backend: add(4, 1, "Backend", pages.rest), kubernetes: add(4, 2, "Kubernetes", pages.k8s), threads: add(5, 1, "Threads", pages.threads) };
  const legal = addLegalCompetence(db, curriculum.id, { grade: 4, name: "Verteilte Systeme" });
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 3, 3] }] });
  const klass = (name, username) => {
    const id = createClass(db, year.id, { name }).id;
    const course = createCourse(db, id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: curriculum.id });
    enterTeacher(db, id, username);
    enterLessons(db, course.id, username, [{ weekday: 1, period: 1 }], periods);
    return { id, courseId: course.id, cohort: { letters: name.slice(1), entry: 2022 } };
  };
  const a = klass("5ahif", "tdent");
  const b = klass("5bhif", "tother");
  const am = createCourse(db, a.id, { subject: "AM" });
  enterTeacher(db, a.id, "amaier");
  enterLessons(db, am.id, "amaier", [{ weekday: 2, period: 1 }], periods);
  return { year, curriculum, id: curriculum.id, blocks, legal, programme, a, b };
}

/**
 * `school()` with the default line `Standard`, owned by nobody: it holds
 * `Kubernetes betreiben`, which `Kubernetes` covers and whose page carries
 * it, and teaches `Threads` in 4 SS.
 */
function withStandard() {
  const made = school();
  const line = defaultLine(db, made.id);
  const competence = addCompetence(db, line, { name: "Kubernetes betreiben", legalId: made.legal });
  tickItem(db, line, competence, { path: pages.k8s });
  setLineBlock(db, line, made.blocks.threads, { grade: 4, semester: 2 }, { username: "tadmin" });
  return { ...made, line, competence };
}

/** What a line holds, in one value: names of its competences, what its blocks cover, its page ticks and its places. */
function heldOf(curriculumId, lineId) {
  const competences = competencesOf(db, curriculumId, lineId);
  return {
    competences: competences.map((each) => [each.id, each.label, each.name]),
    covers: Object.fromEntries(coversOf(db, lineId)),
    ticks: Object.fromEntries(ticksOf(db, curriculumId, lineId, competences).pages),
    places: [...placesOf(db, curriculumId, lineId).values()].filter((place) => place.moved).map((place) => [place.title, place.grade, place.semester]),
  };
}

describe("a curriculum holds lines", () => {
  test("a first line: its maker owns it, it holds nothing, and it is no default by itself", () => {
    const made = school();
    assert.deepEqual([linesOf(db, made.id), defaultLineId(db, made.id), effectiveLine(db, made.a.cohort, made.id)], [[], null, null]);
    const id = createLine(db, made.id, { name: "Gunter" }, by("Gunter"));
    assert.deepEqual(linesOf(db, made.id), [{ id, curriculumId: made.id, regulationId: regulationFor(db, made.id).id, name: "Gunter", owners: ["gunter"], default: false, copiedFrom: null }]);
    assert.deepEqual(heldOf(made.id, id), { competences: [], covers: {}, ticks: {}, places: [] });
    // No class follows it until it is chosen or made the default.
    assert.deepEqual([defaultLineId(db, made.id), effectiveLineId(db, made.a.cohort, made.id), followersOf(db, id)], [null, null, []]);
    assert.equal(refusal(() => createLine(db, 999, { name: "X" }, by("gunter")))?.key, "exam.errors.curriculum.noCurriculum");
  });

  test("a copy for a new colleague: the places, the competences under their ids, the links and the ticks, owned by its maker; neither changes the other afterwards", () => {
    const made = withStandard();
    const copy = createLine(db, made.id, { name: "Dent", copyOf: made.line }, by("tdent"));
    assert.deepEqual(getLine(db, copy), { id: copy, curriculumId: made.id, regulationId: regulationFor(db, made.id).id, name: "Dent", owners: ["tdent"], default: false, copiedFrom: { id: made.line, name: "Standard" } });
    const held = heldOf(made.id, made.line);
    assert.deepEqual(held, {
      competences: [[made.competence, "4.1.1", "Kubernetes betreiben"]],
      covers: { [made.blocks.kubernetes]: [made.competence] },
      ticks: { [pages.k8s]: [made.competence] },
      places: [["Threads", 4, 2]],
    });
    assert.deepEqual(heldOf(made.id, copy), held);
    // The copy is changed: the line it came from stays as it was, and the other way round.
    updateCompetence(db, copy, made.competence, { name: "Kubernetes und Helm" });
    setLineBlock(db, copy, made.blocks.threads, null);
    const own = addCompetence(db, copy, { name: "Helm Charts schreiben", legalId: made.legal });
    assert.deepEqual(heldOf(made.id, made.line), held);
    addCompetence(db, made.line, { name: "REST entwickeln", legalId: made.legal });
    assert.deepEqual(heldOf(made.id, copy).competences, [[made.competence, "4.1.1", "Kubernetes und Helm"], [own, "4.1.2", "Helm Charts schreiben"]]);
    assert.deepEqual(heldOf(made.id, copy).places, []);
    // A copy of a line of another curriculum, and of a class's copy, is none.
    const pose = createCurriculum(db, { name: "POSE" });
    assert.equal(refusal(() => createLine(db, pose.id, { name: "X", copyOf: made.line }, by("tdent")))?.key, "exam.errors.lines.none");
    const classCopy = cutLoose(db, made.a.cohort, made.id).lineId;
    assert.equal(refusal(() => createLine(db, made.id, { name: "X", copyOf: classCopy }, by("tdent")))?.key, "exam.errors.lines.none");
  });

  test("a name that is taken in the curriculum is refused, whatever its case; another curriculum may use it", () => {
    const made = withStandard();
    for (const name of ["Standard", "standard", " STANDARD "]) assert.equal(refusal(() => createLine(db, made.id, { name }, by("tdent")))?.key, "exam.errors.lines.nameTaken", name);
    for (const name of ["", "   ", "x".repeat(81), undefined, 7]) assert.equal(refusal(() => createLine(db, made.id, { name }, by("tdent")))?.key, "exam.errors.lines.name", String(name));
    assert.equal(count("line"), 1);
    const dent = createLine(db, made.id, { name: "Dent" }, by("tdent"));
    const renamed = refusal(() => updateLine(db, dent, { name: "standard" }));
    assert.deepEqual([renamed?.key, renamed?.problems.map((problem) => problem.field)], ["exam.errors.lines.nameTaken", ["name"]]);
    assert.equal(updateLine(db, dent, { name: "dent" }).name, "dent", "its own name in another case");
    const pose = createCurriculum(db, { name: "POSE" });
    assert.ok(createLine(db, pose.id, { name: "Standard" }, by("tdent")));
  });

  test("deleting: refused for the default line and for a line a class chose, naming the classes; afterwards it goes with what only it held", () => {
    const made = withStandard();
    assert.equal(refusal(() => deleteLine(db, made.line))?.key, "exam.errors.lines.isDefault");
    const dent = createLine(db, made.id, { name: "Dent", copyOf: made.line }, by("tdent"));
    const only = addCompetence(db, dent, { name: "Helm Charts schreiben", legalId: made.legal });
    assert.deepEqual(followLine(db, made.a.cohort, made.id, dent).followed, true);
    const followed = refusal(() => deleteLine(db, dent));
    assert.deepEqual([followed?.key, followed?.params.classes, followed?.classes], ["exam.errors.lines.followed", "5ahif", [{ classId: made.a.id, name: "5ahif" }]]);
    assert.equal(count("line WHERE id = ?", dent), 1);
    // The class follows another line: nothing stands in the way.
    followLine(db, made.a.cohort, made.id, made.line);
    assert.deepEqual(deleteLine(db, dent), { deleted: dent, name: "Dent" });
    assert.deepEqual(linesOf(db, made.id).map((line) => line.name), ["Standard"]);
    assert.deepEqual([count("competence WHERE id = ?", only), count("competence WHERE id = ?", made.competence), count("line_competence WHERE line_id = ?", dent)], [0, 1, 0]);
    assert.equal(refusal(() => deleteLine(db, dent))?.key, "exam.errors.lines.none");
  });

  test("the default line: a class that has chosen none follows it; a chosen line goes before it; without either a class follows none", () => {
    const made = school();
    const standard = createLine(db, made.id, { name: "Standard" });
    const dent = createLine(db, made.id, { name: "Dent" }, by("tdent"));
    assert.deepEqual(followsOf(db, made.a.cohort, made.id), { line: null, chosen: false, own: false });
    assert.deepEqual(setDefaultLine(db, made.id, standard), { curriculumId: made.id, defaultLineId: standard });
    assert.deepEqual([getLine(db, standard).default, getLine(db, dent).default], [true, false]);
    assert.deepEqual([effectiveLineId(db, made.a.cohort, made.id), effectiveLineId(db, made.b.cohort, made.id), effectiveLineId(db, null, made.id)], [standard, standard, standard]);
    assert.deepEqual(followersOf(db, standard).map((each) => each.name), ["5ahif", "5bhif"]);
    // Chosen for one class.
    followLine(db, made.a.cohort, made.id, dent, {}, by("tdent"));
    const follows = classLineOf(db, made.a.cohort, made.id);
    assert.deepEqual([follows.line.name, follows.chosen, follows.own, effectiveLineId(db, made.b.cohort, made.id)], ["Dent", true, false, standard]);
    assert.deepEqual([followersOf(db, standard).map((each) => each.name), followersOf(db, dent).map((each) => each.name)], [["5bhif"], ["5ahif"]]);
    // No default any more: the class that chose keeps its line, the other follows none.
    setDefaultLine(db, made.id, null);
    assert.deepEqual([effectiveLineId(db, made.a.cohort, made.id), effectiveLine(db, made.b.cohort, made.id)], [dent, null]);
    // Only a teachers' line of the curriculum itself.
    const pose = createCurriculum(db, { name: "POSE" });
    const foreign = createLine(db, pose.id, { name: "Standard" });
    assert.equal(refusal(() => setDefaultLine(db, made.id, foreign))?.key, "exam.errors.lines.none");
    assert.equal(refusal(() => setDefaultLine(db, made.id, cutLoose(db, made.b.cohort, made.id).lineId))?.key, "exam.errors.lines.none");
    assert.equal(defaultLineId(db, made.id), null);
  });
});

describe("a class follows a line", () => {
  test("chosen: the class reads the line's competences, links, ticks and places, and what the line changes reaches it", () => {
    const made = withStandard();
    const dent = createLine(db, made.id, { name: "Dent" }, by("tdent"));
    const own = addCompetence(db, dent, { name: "REST entwickeln", legalId: made.legal });
    const answer = followLine(db, made.a.cohort, made.id, dent, {}, by("tdent"));
    assert.deepEqual([answer.followed, answer.line.name, answer.lost], [true, "Dent", undefined]);
    const shown = () => heldOf(made.id, effectiveLineId(db, made.a.cohort, made.id));
    assert.deepEqual(shown(), { competences: [[own, "4.1.1", "REST entwickeln"]], covers: {}, ticks: {}, places: [] });
    // The line changes: the class that follows it is taught the change, the other class is not.
    tickItem(db, dent, own, { path: pages.rest });
    setLineBlock(db, dent, made.blocks.kubernetes, { grade: 5, semester: 1 }, { username: "tdent" });
    updateCompetence(db, dent, own, { name: "REST und gRPC" });
    assert.deepEqual(shown(), { competences: [[own, "4.1.1", "REST und gRPC"]], covers: { [made.blocks.backend]: [own] }, ticks: { [pages.rest]: [own] }, places: [["Kubernetes", 5, 1]] });
    assert.deepEqual(heldOf(made.id, effectiveLineId(db, made.b.cohort, made.id)).competences, [[made.competence, "4.1.1", "Kubernetes betreiben"]]);
    // A line of another curriculum, a class's copy and a line that is not there are not followed.
    const pose = createCurriculum(db, { name: "POSE" });
    assert.equal(refusal(() => followLine(db, made.a.cohort, made.id, createLine(db, pose.id, { name: "Dent" })))?.key, "exam.errors.lines.none");
    assert.equal(refusal(() => followLine(db, made.a.cohort, made.id, cutLoose(db, made.b.cohort, made.id).lineId))?.key, "exam.errors.lines.none");
    assert.equal(refusal(() => followLine(db, made.a.cohort, made.id, 999))?.key, "exam.errors.lines.none");
    assert.equal(effectiveLineId(db, made.a.cohort, made.id), dent);
  });

  test("a change of teacher: the lines of the teachers the timetable names for the subject are proposed, and none is chosen by it", () => {
    const made = withStandard();
    const dent = createLine(db, made.id, { name: "Dent" }, by("tdent"));
    const other = createLine(db, made.id, { name: "Other" }, by("tother"));
    const proposed = (klass) => proposedLines(db, klass.cohort, made.id).map((line) => line.name);
    assert.deepEqual([proposed(made.a), proposed(made.b)], [["Dent"], ["Other"]]);
    followLine(db, made.a.cohort, made.id, dent);
    // The timetable of 5ahif now names the colleague in WMC.
    db.prepare("UPDATE course_lesson_teacher SET username = 'tother' WHERE course_id = ?").run(made.a.courseId);
    assert.deepEqual(proposed(made.a), ["Other"]);
    assert.equal(effectiveLineId(db, made.a.cohort, made.id), dent, "the class keeps the line it follows");
    // A line of both is proposed once; a class without a class in the current year is proposed none.
    updateLine(db, other, { owners: ["tother", "tdent"] });
    assert.deepEqual([proposed(made.a), proposed(made.b)], [["Other"], ["Other"]]);
    assert.deepEqual(proposedLines(db, { letters: "zhif", entry: 2022 }, made.id), []);
  });

  test("nothing chosen and no default: the class is taught where the school places the blocks and owes no competence", () => {
    const made = school();
    createLine(db, made.id, { name: "Dent" }, by("tdent"));
    const line = effectiveLineId(db, made.a.cohort, made.id);
    assert.equal(line, null);
    assert.deepEqual(competencesOf(db, made.id, line), []);
    assert.deepEqual([...placesOf(db, made.id, line).values()].map((place) => [place.title, place.grade, place.semester, place.moved]), [["Backend", 4, 1, false], ["Kubernetes", 4, 2, false], ["Threads", 5, 1, false]]);
  });
});

describe("a class that is planned for itself holds a copy", () => {
  /** Places `Kubernetes` in 5 WS for 5ahif alone, as its teacher. */
  const firstMove = (made) => withLineChange(db, { cohort: made.a.cohort, curriculumId: made.id }, (lineId) => setLineBlock(db, lineId, made.blocks.kubernetes, { grade: 5, semester: 1 }, { username: "tdent" }), by("tdent"));

  test("the first move cuts the class loose: it holds a copy of the line as it stood, the move is made there, and the line and the other class stay", () => {
    const made = withStandard();
    const before = heldOf(made.id, made.line);
    const moved = firstMove(made);
    assert.deepEqual([moved.cut, moved.answer.grade, moved.answer.semester, typeof moved.restore], [{ id: made.line, name: "Standard" }, 5, 1, "function"]);
    const follows = classLineOf(db, made.a.cohort, made.id);
    assert.deepEqual([follows.own, follows.chosen, follows.line.id, follows.line.name, follows.line.owners, follows.line.cohort, follows.line.copiedFrom], [true, true, moved.lineId, null, [], made.a.cohort, { id: made.line, name: "Standard", gone: false }]);
    assert.match(follows.line.cutAt, /^\d{4}-\d\d-\d\d$/);
    assert.deepEqual(heldOf(made.id, moved.lineId), { ...before, places: [["Kubernetes", 5, 1], ["Threads", 4, 2]] });
    assert.deepEqual(heldOf(made.id, made.line), before);
    assert.equal(effectiveLineId(db, made.b.cohort, made.id), made.line);
    // A class's copy is no line of the curriculum's list.
    assert.deepEqual(linesOf(db, made.id).map((line) => line.name), ["Standard"]);
    // The next change is made in the same copy and cuts nothing.
    const next = withLineChange(db, { cohort: made.a.cohort, curriculumId: made.id }, (lineId) => updateCompetence(db, lineId, made.competence, { name: "Kubernetes und Helm" }), by("tdent"));
    assert.deepEqual([next.cut, next.lineId, count("line WHERE name IS NULL")], [null, moved.lineId, 1]);
  });

  test("the line changes afterwards: nothing of it reaches the class planned for itself", () => {
    const made = withStandard();
    const moved = firstMove(made);
    const own = heldOf(made.id, moved.lineId);
    const added = addCompetence(db, made.line, { name: "REST entwickeln", legalId: made.legal });
    tickItem(db, made.line, added, { path: pages.rest });
    updateCompetence(db, made.line, made.competence, { name: "Kubernetes sicher betreiben" });
    setLineBlock(db, made.line, made.blocks.backend, { grade: 5, semester: 2 }, { username: "tadmin" });
    assert.deepEqual(heldOf(made.id, moved.lineId), own);
    assert.equal(heldOf(made.id, effectiveLineId(db, made.b.cohort, made.id)).competences.length, 2, "the class that follows is taught the change");
  });

  test("a change that is refused leaves the class following; one that changes nothing in a copy offers no Undo", () => {
    const made = withStandard();
    const refused = refusal(() => withLineChange(db, { cohort: made.a.cohort, curriculumId: made.id }, (lineId) => setLineBlock(db, lineId, made.blocks.kubernetes, { grade: 9, semester: 3 }), by("tdent")));
    assert.equal(refused?.key, "exam.errors.classCurriculum.place");
    assert.deepEqual([classLineOf(db, made.a.cohort, made.id).own, count("line WHERE name IS NULL"), count("class_line")], [false, 0, 0]);
    const moved = firstMove(made);
    const same = withLineChange(db, { lineId: moved.lineId }, (lineId) => setLineBlock(db, lineId, made.blocks.kubernetes, { grade: 5, semester: 1 }, { username: "tdent", at: db.prepare("SELECT at FROM line_block WHERE line_id = ? AND block_id = ?").get(lineId, made.blocks.kubernetes).at }));
    assert.equal(same.restore, null);
  });

  test("Undo of the change that cut the class loose: the copy is gone and the class follows what it followed, the default line or the one chosen", () => {
    const made = withStandard();
    const moved = firstMove(made);
    moved.restore();
    assert.deepEqual([followsOf(db, made.a.cohort, made.id), count("line WHERE name IS NULL"), count("class_line")], [{ line: getLine(db, made.line), chosen: false, own: false }, 0, 0]);
    assert.deepEqual(heldOf(made.id, effectiveLineId(db, made.a.cohort, made.id)).places, [["Threads", 4, 2]]);
    // Chosen before the cut: chosen again after the Undo.
    const dent = createLine(db, made.id, { name: "Dent", copyOf: made.line }, by("tdent"));
    followLine(db, made.a.cohort, made.id, dent, {}, by("tdent"));
    const again = firstMove(made);
    assert.deepEqual(again.cut, { id: dent, name: "Dent" });
    again.restore();
    const follows = classLineOf(db, made.a.cohort, made.id);
    assert.deepEqual([follows.line.id, follows.chosen, follows.own, count("line WHERE name IS NULL")], [dent, true, false, 0]);
    // Changed again since: the Undo is refused and the copy stays.
    const third = firstMove(made);
    setLineBlock(db, third.lineId, made.blocks.backend, { grade: 5, semester: 2 }, { username: "tdent" });
    assert.equal(refusal(() => third.restore())?.key, "exam.errors.undo.changed");
    assert.equal(classLineOf(db, made.a.cohort, made.id).own, true);
  });

  test("Undo of a later change in the copy puts back a removed competence under its id, with its links and ticks", () => {
    const made = withStandard();
    const moved = firstMove(made);
    const before = heldOf(made.id, moved.lineId);
    const removed = withLineChange(db, { cohort: made.a.cohort, curriculumId: made.id }, (lineId) => removeCompetence(db, lineId, made.competence), by("tdent"));
    assert.deepEqual([removed.cut, heldOf(made.id, moved.lineId).competences, heldOf(made.id, moved.lineId).ticks], [null, [], {}]);
    assert.equal(heldOf(made.id, made.line).competences.length, 1, "the line still holds it");
    removed.restore();
    assert.deepEqual(heldOf(made.id, moved.lineId), before);
    assert.equal(classLineOf(db, made.a.cohort, made.id).own, true, "the class stays planned for itself");
  });

  test("back to the line: first what the class loses is told and nothing changes; confirmed, the copy goes and the class follows", () => {
    const made = withStandard();
    const moved = firstMove(made);
    const own = addCompetence(db, moved.lineId, { name: "Kafka Streams einsetzen", legalId: made.legal });
    updateCompetence(db, moved.lineId, made.competence, { name: "Kubernetes und Helm" });
    const column = Number(db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (?, 'plusminus', 'Kafka', '2026-10-01', 'x')").run(made.a.courseId).lastInsertRowid);
    for (const id of [own, made.competence]) db.prepare("INSERT INTO assessment_competence (assessment_id, competence_id) VALUES (?, ?)").run(column, id);
    const state = () => JSON.stringify([heldOf(made.id, moved.lineId), db.prepare("SELECT * FROM class_line").all(), count("assessment_competence")]);
    const before = state();

    const told = followLine(db, made.a.cohort, made.id, made.line, {}, by("tdent"));
    assert.deepEqual(told, {
      followed: false,
      line: getLine(db, made.line),
      // The competence only the class holds, with the tick on its column; a wording of its own is no loss of a competence.
      loses: { competences: [{ id: own, name: "Kafka Streams einsetzen", ticks: 1 }], places: [{ blockId: made.blocks.kubernetes, title: "Kubernetes", own: { grade: 5, semester: 1 }, line: { grade: 4, semester: 2 } }], blocks: [], pages: [] },
    });
    assert.equal(state(), before);
    for (const confirm of [false, "yes", 1]) assert.equal(followLine(db, made.a.cohort, made.id, made.line, { confirm }).followed, false, `confirm ${confirm}`);
    assert.equal(state(), before);

    const back = followLine(db, made.a.cohort, made.id, made.line, { confirm: true }, by("tdent"));
    assert.deepEqual([back.followed, back.line.name, back.lost], [true, "Standard", told.loses]);
    const follows = classLineOf(db, made.a.cohort, made.id);
    assert.deepEqual([follows.line.id, follows.chosen, follows.own, count("line WHERE name IS NULL")], [made.line, true, false, 0]);
    assert.deepEqual(heldOf(made.id, effectiveLineId(db, made.a.cohort, made.id)).competences, [[made.competence, "4.1.1", "Kubernetes betreiben"]]);
    // The column stays; the tick of the competence no line holds any more went with it, the other one counts as before.
    assert.deepEqual(db.prepare("SELECT competence_id FROM assessment_competence WHERE assessment_id = ?").all(column).map((row) => row.competence_id), [made.competence]);
    assert.equal(count("competence WHERE id = ?", own), 0);
  });

  test("back to another line than the one it was copied from: the places are compared with that line's", () => {
    const made = withStandard();
    const moved = firstMove(made);
    const dent = createLine(db, made.id, { name: "Dent" }, by("tdent"));
    setLineBlock(db, dent, made.blocks.kubernetes, { grade: 5, semester: 1 }, { username: "tdent" });
    const told = followLine(db, made.a.cohort, made.id, dent);
    // The copy has Threads in 4 SS from Standard, the other line where the school has it; Kubernetes stands in the same place in both.
    assert.deepEqual([told.loses.competences, told.loses.places], [[], [{ blockId: made.blocks.threads, title: "Threads", own: { grade: 4, semester: 2 }, line: { grade: 5, semester: 1 } }]]);
    assert.equal(effectiveLineId(db, made.a.cohort, made.id), moved.lineId);
  });

  test("the line is gone: the copy stays as it is and says so by the name the line had", () => {
    const made = withStandard();
    const dent = createLine(db, made.id, { name: "Dent", copyOf: made.line }, by("tdent"));
    followLine(db, made.a.cohort, made.id, dent);
    const moved = firstMove(made);
    const held = heldOf(made.id, moved.lineId);
    // Renamed first: the copy names it by what it is called now.
    updateLine(db, dent, { name: "Dent alt" });
    assert.deepEqual(getLine(db, moved.lineId).copiedFrom, { id: dent, name: "Dent alt", gone: false });
    deleteLine(db, dent);
    assert.deepEqual(getLine(db, moved.lineId).copiedFrom, { id: null, name: "Dent alt", gone: true });
    assert.deepEqual([heldOf(made.id, moved.lineId), classLineOf(db, made.a.cohort, made.id).own], [held, true]);
    // A class that followed none is cut loose onto an empty copy of nothing.
    const pose = createCurriculum(db, { name: "POSE" });
    const empty = cutLoose(db, made.b.cohort, pose.id, by("tother"));
    assert.deepEqual([empty.cut, empty.from, getLine(db, empty.lineId).copiedFrom, cutLoose(db, made.b.cohort, pose.id)], [true, null, null, { lineId: empty.lineId, cut: false, from: null }]);
  });

  test("the school moves a block: a line and a copy that left it alone follow, and a place that becomes the school's is no departure", () => {
    const made = withStandard();
    const moved = firstMove(made);
    moveBlock(db, made.blocks.backend, { grade: 5, semester: 2 });
    for (const line of [made.line, moved.lineId]) assert.deepEqual([...placesOf(db, made.id, line).values()].find((place) => place.title === "Backend").grade, 5);
    assert.deepEqual(heldOf(made.id, moved.lineId).places, [["Kubernetes", 5, 1], ["Threads", 4, 2]]);
  });
});

describe("who may change a line", () => {
  test("an owner and an admin change it; anybody else is refused, and the refusal names the owners", () => {
    const made = withStandard();
    const dent = createLine(db, made.id, { name: "Dent", copyOf: made.line }, by("tdent"));
    const owner = teacher("tdent", made.a.id);
    const other = teacher("tother", made.a.id, made.b.id);
    assert.deepEqual([mayChangeLine(db, owner, getLine(db, dent)), mayChangeLine(db, teacher("TDent"), getLine(db, dent)), mayChangeLine(db, other, getLine(db, dent)), mayChangeLine(db, admin, getLine(db, dent))], [true, true, false, true]);
    assert.equal(requireLineChange(db, owner, getLine(db, dent)), undefined);
    const refused = refusal(() => requireLineChange(db, other, getLine(db, dent)));
    assert.deepEqual([refused?.key, refused?.owners.map((each) => each.username), refused?.constructor.name], ["exam.errors.lines.notYours", ["tdent"], "ForbiddenError"]);
    assert.equal(refused.params.owners, refused.owners.map((each) => each.name).join(", "));
    // A line without an owner is the administration's alone.
    assert.deepEqual([mayChangeLine(db, owner, getLine(db, made.line)), mayChangeLine(db, admin, getLine(db, made.line))], [false, true]);
    const nobody = refusal(() => requireLineChange(db, owner, getLine(db, made.line)));
    assert.deepEqual([nobody?.key, nobody?.owners], ["exam.errors.lines.adminOnly", []]);
    // By the row as well as by the view, and never without a line or a name.
    assert.equal(mayChangeLine(db, owner, db.prepare("SELECT * FROM line WHERE id = ?").get(dent)), true);
    assert.deepEqual([mayChangeLine(db, owner, null), mayChangeLine(db, { admin: false, username: null, scope: { all: false, classIds: new Set() } }, getLine(db, dent))], [false, false]);
  });

  test("owners: several change the line, they are replaced as a whole, the last one does not leave, and an admin takes every one away", () => {
    const made = school();
    const dent = createLine(db, made.id, { name: "Dent" }, by("tdent"));
    const shared = updateLine(db, dent, { owners: ["TOther", "tdent", "tother"] });
    assert.deepEqual([shared.owners, shared.name, ownersOf(db, dent)], [["tdent", "tother"], "Dent", ["tdent", "tother"]]);
    assert.equal(mayChangeLine(db, teacher("tother"), getLine(db, dent)), true);
    assert.deepEqual(updateLine(db, dent, { owners: ["tother"] }).owners, ["tother"]);
    assert.equal(mayChangeLine(db, teacher("tdent"), getLine(db, dent)), false);
    const last = refusal(() => updateLine(db, dent, { owners: [] }));
    assert.deepEqual([last?.key, last?.constructor.name, last?.problems.map((problem) => problem.field), ownersOf(db, dent)], ["exam.errors.lines.lastOwner", "ConflictError", ["owners"], ["tother"]]);
    for (const owners of ["tdent", [""], ["two words"], [7]]) assert.equal(refusal(() => updateLine(db, dent, { owners }))?.key, "exam.errors.lines.owners", JSON.stringify(owners));
    // Name and owners in one call: both refused, both named, nothing written.
    const both = refusal(() => updateLine(db, dent, { name: "", owners: [] }));
    assert.deepEqual([both?.problems.map((problem) => problem.key), getLine(db, dent).name], [["exam.errors.lines.name", "exam.errors.lines.lastOwner"], "Dent"]);
    assert.deepEqual(updateLine(db, dent, { owners: [] }, { admin: true }).owners, []);
    assert.equal(mayChangeLine(db, teacher("tother"), getLine(db, dent)), false);
    // A class's copy has neither a name nor owners to change.
    assert.equal(refusal(() => updateLine(db, cutLoose(db, made.a.cohort, made.id).lineId, { name: "X" }))?.key, "exam.errors.lines.none");
  });

  test("a class's planning is changed by who sees the class and teaches the subject there: not by a colleague of the class without the subject, not by the line's owner", () => {
    const made = withStandard();
    const dent = teacher("tdent", made.a.id);
    const maier = teacher("amaier", made.a.id);
    const other = teacher("tother", made.b.id);
    const may = (who, klass = made.a) => mayChangeClass(db, who, klass.cohort, made.id);
    assert.deepEqual([may(dent), may(maier), may(other), may(admin), may(other, made.b), may(dent, made.b)], [true, false, false, true, true, false]);
    // Entered in the subject's lessons but not seeing the class: no.
    assert.equal(may(teacher("tdent")), false);
    // The class's own copy follows the same rule.
    const copy = getLine(db, cutLoose(db, made.a.cohort, made.id, by("tdent")).lineId);
    assert.deepEqual([mayChangeLine(db, dent, copy), mayChangeLine(db, maier, copy), mayChangeLine(db, other, copy), mayChangeLine(db, admin, copy)], [true, false, false, true]);
    const refused = refusal(() => requireLineChange(db, maier, copy));
    assert.deepEqual([refused?.key, refused?.owners], ["exam.errors.classCurriculum.notYours", undefined]);
    // The timetable names the colleague in WMC from now on: the rights follow it.
    db.prepare("UPDATE course_lesson_teacher SET username = 'amaier' WHERE course_id = ?").run(made.a.courseId);
    assert.deepEqual([may(dent), may(maier), mayChangeLine(db, maier, copy)], [false, true, true]);
    // A class over the years without a class in the current year is nobody's but an admin's.
    assert.deepEqual([mayChangeClass(db, dent, { letters: "zhif", entry: 2022 }, made.id), mayChangeClass(db, admin, { letters: "zhif", entry: 2022 }, made.id)], [false, true]);
  });
});

describe("what was stored before lines is carried over (migration 068)", () => {
  /**
   * A database at the schema before lines, filled in the old tables:
   *
   * `WMC` with the legal competence `Systeme` of grade 5 and four competences
   * under it: `Container bauen` ticked on Docker's page, `Cluster betreiben`
   * ticked on Kubernetes' page and on the online test `Quiz` of Docker,
   * `Logs lesen` ticked on Kubernetes' page, `Nichts getickt` ticked nowhere;
   * the block `Leer` carries nothing. `5chif` holds a layer of its own: it
   * teaches `Kubernetes` in 5 WS, words `Container bauen` differently, struck
   * `Logs lesen` and holds `Kafka Streams einsetzen`, ticked on one column.
   * `5ahif` holds nothing of its own. `DBI` has no competences, and `5chif`
   * teaches its block `SQL` in 5 WS.
   */
  function before() {
    const dbPath = path.join(dir, "old.sqlite");
    const old = new DatabaseSync(dbPath);
    old.exec("PRAGMA foreign_keys = ON");
    migrate(old, dbPath, readMigrations().slice(0, 67));
    const insert = (sql, ...params) => Number(old.prepare(sql).run(...params).lastInsertRowid);
    const year = insert("INSERT INTO school_year (name, starts_on, summer_starts_on, ends_on, is_current) VALUES ('2026/27', '2026-09-14', '2027-02-22', '2027-07-09', 1)");
    const wmc = insert("INSERT INTO curriculum (name) VALUES ('WMC')");
    const dbi = insert("INSERT INTO curriculum (name) VALUES ('DBI')");
    const block = (curriculum, grade, semester, position, title) => insert("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, ?, ?, ?, ?)", curriculum, grade, semester, position, title);
    const blocks = { docker: block(wmc, 5, 1, 0, "Docker"), kubernetes: block(wmc, 5, 2, 0, "Kubernetes"), leer: block(wmc, 5, 2, 1, "Leer"), sql: block(dbi, 4, 1, 0, "SQL") };
    const paths = { docker: "WMC/(01) Docker (PRES).md", kubernetes: "WMC/(02) Kubernetes (PRES).md" };
    insert("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, 0, 'page', ?)", blocks.docker, paths.docker);
    insert("INSERT INTO curriculum_item (block_id, position, kind, path) VALUES (?, 0, 'page', ?)", blocks.kubernetes, paths.kubernetes);
    const quiz = insert("INSERT INTO planned_setup (curriculum_id, kind, title) VALUES (?, 'onlinetest', 'Quiz')", wmc);
    insert("INSERT INTO curriculum_item (block_id, position, kind, text, setup_id) VALUES (?, 1, 'text', 'Quiz', ?)", blocks.docker, quiz);
    const legal = insert("INSERT INTO legal_competence (curriculum_id, position, name, grade) VALUES (?, 0, 'Systeme', 5)", wmc);
    const competence = (position, name, more = {}) =>
      insert(
        "INSERT INTO competence (curriculum_id, position, name, description, semester, legal_id, class_letters, class_entry) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        wmc,
        position,
        name,
        more.description ?? "",
        more.semester ?? 1,
        legal,
        more.letters ?? null,
        more.entry ?? null
      );
    const c = { container: competence(0, "Container bauen", { description: "Images und Layer" }), cluster: competence(1, "Cluster betreiben", { semester: 2 }), logs: competence(2, "Logs lesen"), none: competence(3, "Nichts getickt") };
    const page = (id, corpusPath) => insert("INSERT INTO competence_page (competence_id, curriculum_id, path) VALUES (?, ?, ?)", id, wmc, corpusPath);
    page(c.container, paths.docker);
    page(c.cluster, paths.kubernetes);
    page(c.logs, paths.kubernetes);
    insert("INSERT INTO competence_setup (competence_id, setup_id) VALUES (?, ?)", c.cluster, quiz);
    // The classes of 2026/27: 5chif entered in 2022.
    const klass = (name) => {
      const id = insert("INSERT INTO class (school_year_id, name) VALUES (?, ?)", year, name);
      return { id, course: insert("INSERT INTO course (class_id, subject, curriculum_id) VALUES (?, 'WMC', ?)", id, wmc) };
    };
    const chif = klass("5chif");
    const ahif = klass("5ahif");
    insert("INSERT INTO class_block (letters, entry, block_id, grade, semester, by, at) VALUES ('chif', 2022, ?, 5, 1, 'tdent', '2026-10-01T08:00:00.000Z')", blocks.kubernetes);
    insert("INSERT INTO class_block (letters, entry, block_id, grade, semester, by, at) VALUES ('chif', 2022, ?, 5, 1, 'tdent', '2026-10-02T08:00:00.000Z')", blocks.sql);
    insert("INSERT INTO class_competence (letters, entry, competence_id, name, at) VALUES ('chif', 2022, ?, 'Container und Images bauen', 'x')", c.container);
    insert("INSERT INTO class_competence (letters, entry, competence_id, struck, at) VALUES ('chif', 2022, ?, 1, 'x')", c.logs);
    c.kafka = competence(0, "Kafka Streams einsetzen", { letters: "chif", entry: 2022 });
    const column = insert("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (?, 'plusminus', 'Kafka', '2026-10-01', 'x')", chif.course);
    for (const id of [c.kafka, c.cluster, c.logs]) insert("INSERT INTO assessment_competence (assessment_id, competence_id) VALUES (?, ?)", column, id);
    const gradebook = JSON.stringify(old.prepare("SELECT * FROM assessment_competence ORDER BY assessment_id, competence_id").all());
    old.close();
    return { dbPath, wmc, dbi, blocks, paths, quiz, legal, c, chif, ahif, column, gradebook };
  }

  /** Opens the fixture with migration 068 applied; answers the database and what the step logged. */
  function carriedOver(made) {
    const logged = [];
    const log = mock.method(console, "log", (line) => logged.push(String(line)));
    try {
      const carried = new DatabaseSync(made.dbPath);
      carried.exec("PRAGMA foreign_keys = ON");
      assert.deepEqual(migrate(carried, made.dbPath, readMigrations().slice(0, 68)), { from: 67, to: 68 });
      return { carried, reports: logged.filter((line) => line.includes("068-curriculum-lines")) };
    } finally {
      log.mock.restore();
    }
  }

  let made;
  let carried;
  let reports;

  beforeEach(() => {
    made = before();
    ({ carried, reports } = carriedOver(made));
  });

  afterEach(() => carried.close());

  const held = (lineId, curriculumId = made.wmc) => {
    const competences = competencesOf(carried, curriculumId, lineId);
    return {
      competences: competences.map((each) => `${each.label} ${each.name}`),
      covers: Object.fromEntries(coversOf(carried, lineId)),
      pages: Object.fromEntries(ticksOf(carried, curriculumId, lineId, competences).pages),
      setups: carried.prepare("SELECT setup_id, competence_id FROM competence_setup WHERE line_id = ? ORDER BY competence_id").all(lineId).map((row) => [row.setup_id, row.competence_id]),
      places: [...placesOf(carried, curriculumId, lineId).values()].filter((place) => place.moved).map((place) => [place.title, place.grade, place.semester, place.by]),
    };
  };

  test("a curriculum with competences gets the line `Standard` as its default, without owners: every competence under its label, each block covering what was ticked on its pages and tests, every tick kept", () => {
    const lines = linesOf(carried, made.wmc);
    assert.deepEqual(lines.map((line) => [line.name, line.owners, line.default, line.copiedFrom]), [["Standard", [], true, null]]);
    const standard = lines[0].id;
    assert.equal(defaultLineId(carried, made.wmc), standard);
    const { c, blocks, paths } = made;
    assert.deepEqual(held(standard), {
      competences: ["5.1.1 Container bauen", "5.1.2 Cluster betreiben", "5.1.3 Logs lesen", "5.1.4 Nichts getickt"],
      // Docker: its page's tick and the own tick of its online test. Kubernetes: its page's two. Leer: nothing.
      covers: { [blocks.docker]: [c.container, c.cluster], [blocks.kubernetes]: [c.cluster, c.logs] },
      pages: { [paths.docker]: [c.container], [paths.kubernetes]: [c.cluster, c.logs] },
      setups: [[made.quiz, c.cluster]],
      places: [],
    });
    // Name, description, semester, legal competence and order as they were.
    const rows = carried.prepare("SELECT competence_id, position, name, description, semester, grade, legal_id FROM line_competence WHERE line_id = ? ORDER BY position").all(standard).map((row) => ({ ...row }));
    assert.deepEqual(rows.slice(0, 2), [
      { competence_id: c.container, position: 0, name: "Container bauen", description: "Images und Layer", semester: 1, grade: null, legal_id: made.legal },
      { competence_id: c.cluster, position: 1, name: "Cluster betreiben", description: "", semester: 2, grade: null, legal_id: made.legal },
    ]);
    // A class that held nothing of its own follows it.
    const follows = classLineOf(carried, { letters: "ahif", entry: 2022 }, made.wmc);
    assert.deepEqual([follows.line.id, follows.chosen, follows.own], [standard, false, false]);
  });

  test("a class that had departed is planned for itself on a copy of `Standard`: its places and wordings, without what it struck, with its own competence and that one's tick", () => {
    const { c, blocks, paths } = made;
    const standard = defaultLineId(carried, made.wmc);
    const cohort = { letters: "chif", entry: 2022 };
    const follows = classLineOf(carried, cohort, made.wmc);
    assert.deepEqual([follows.own, follows.chosen, follows.line.name, follows.line.cohort, follows.line.copiedFrom], [true, true, null, cohort, { id: standard, name: "Standard", gone: false }]);
    assert.match(follows.line.cutAt, /^\d{4}-\d\d-\d\d$/, "cut loose on the day the instance took the change in");
    const copy = follows.line.id;
    assert.deepEqual(carried.prepare("SELECT letters, entry, curriculum_id, line_id FROM class_line WHERE curriculum_id = ?").all(made.wmc).map((row) => ({ ...row })), [{ letters: "chif", entry: 2022, curriculum_id: made.wmc, line_id: copy }]);
    const own = held(copy);
    // The struck one is gone with its link and tick; the own one stands among them under its id.
    assert.deepEqual(own.competences.filter((each) => !each.endsWith("Kafka Streams einsetzen")).map((each) => each.replace(/^\S+ /, "")), ["Container und Images bauen", "Cluster betreiben", "Nichts getickt"]);
    assert.ok(own.competences.some((each) => each.endsWith("Kafka Streams einsetzen")));
    assert.equal(new Set(own.competences.map((each) => each.split(" ")[0])).size, 4, "every label once");
    assert.deepEqual([own.covers, own.pages, own.setups, own.places], [
      { [blocks.docker]: [c.container, c.cluster], [blocks.kubernetes]: [c.cluster] },
      { [paths.docker]: [c.container], [paths.kubernetes]: [c.cluster] },
      [[made.quiz, c.cluster]],
      [["Kubernetes", 5, 1, "tdent"]],
    ]);
    assert.deepEqual(carried.prepare("SELECT competence_id FROM line_competence WHERE line_id = ? ORDER BY competence_id").all(copy).map((row) => row.competence_id), [c.container, c.cluster, c.none, c.kafka]);
    // The wording is the class's alone, and the own competence is no competence of `Standard`.
    assert.equal(carried.prepare("SELECT name FROM line_competence WHERE line_id = ? AND competence_id = ?").get(standard, c.container).name, "Container bauen");
    assert.equal(carried.prepare("SELECT COUNT(*) AS n FROM line_competence WHERE line_id = ? AND competence_id = ?").get(standard, c.kafka).n, 0);
    // No tick of a gradebook column changed: also the one for what the class struck stays stored.
    assert.equal(JSON.stringify(carried.prepare("SELECT * FROM assessment_competence ORDER BY assessment_id, competence_id").all()), made.gradebook);
  });

  test("a curriculum without competences gets no line, and a class's place in it is carried into a copy of nothing all the same", () => {
    assert.deepEqual([linesOf(carried, made.dbi), defaultLineId(carried, made.dbi)], [[], null]);
    const follows = classLineOf(carried, { letters: "chif", entry: 2022 }, made.dbi);
    assert.deepEqual([follows.own, follows.line.copiedFrom, held(follows.line.id, made.dbi)], [true, null, { competences: [], covers: {}, pages: {}, setups: [], places: [["SQL", 5, 1, "tdent"]] }]);
    assert.deepEqual(followsOf(carried, { letters: "ahif", entry: 2022 }, made.dbi), { line: null, chosen: false, own: false });
  });

  test("the old tables and columns are gone, every reference holds, and the step reports what it did", () => {
    const tables = new Set(carried.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name));
    for (const table of ["class_block", "class_competence"]) assert.ok(!tables.has(table), `${table} is gone`);
    for (const table of ["line", "line_owner", "line_block", "line_competence", "line_block_competence", "class_line"]) assert.ok(tables.has(table), `${table} is there`);
    assert.deepEqual(carried.prepare("PRAGMA table_info(competence)").all().map((column) => column.name), ["id", "curriculum_id"]);
    assert.deepEqual(carried.prepare("PRAGMA foreign_key_check").all(), []);
    assert.deepEqual({ ...carried.prepare("SELECT (SELECT COUNT(*) FROM line WHERE name IS NOT NULL) AS lines, (SELECT COUNT(*) FROM line WHERE name IS NULL) AS copies, (SELECT COUNT(*) FROM competence) AS competences").get() }, { lines: 1, copies: 2, competences: 5 });
    assert.equal(reports.length, 4);
    assert.match(reports[0], /1 line\(s\) `Standard` created/);
    // Docker covers two, Kubernetes two.
    assert.match(reports[1], /4 link\(s\) from a block to a competence/);
    // 5chif in WMC and in DBI.
    assert.match(reports[2], /2 class\(es\) planned for themselves/);
    assert.match(reports[3], /online test\(s\) in a curriculum with competences.*WMC \/ Quiz/);
    // The module opens the database as it is now and finds nothing left to do.
    carried.close();
    carried = openDatabase(made.dbPath).db;
    assert.equal(carried.prepare("PRAGMA user_version").get().user_version, readMigrations().length);
  });
});
