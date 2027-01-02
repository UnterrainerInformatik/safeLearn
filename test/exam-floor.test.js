/**
 * The floor "at least one competence per legal competence"
 * (`legal-competence-floor`), unit by unit over `exam/floor.js`: the three
 * states of a legal competence in a line, what a page left out and a mark
 * "not done" do not change, that nothing is refused, the lines and the
 * classes planned for themselves of a curriculum as a session sees them, the
 * subjects of a programme with the summary, and the counts the first page and
 * the board answer.
 *
 * One school serves it, in the school year 2036/37: `WMC` with `Docker` and
 * `Kubernetes` in the school's standard and the offer `Podman`, and the legal
 * competences `4.1`, `5.1`, `5.2` and `5.3`. The default line `Standard`
 * meets the floor. The line `Maier` is a copy that leaves `Docker` out, holds
 * nothing under `5.3`, and under `4.1` two competences: one `Docker` alone
 * covers, one no block covers.
 *
 * No browser, no login, no server: database and corpus are fixtures in
 * temporary directories (`planned-fixtures.js`).
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { boardOf } from "../exam/class-board.js";
import { setLineBlockUse, setLineItemUse } from "../exam/class-curriculum.js";
import { cohortOf, createClass, createCourse, createYear, getCourse, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, competencesOf, removeCompetence, setCover } from "../exam/competences.js";
import { addBlock, addItems, createCurriculum, subjectOf } from "../exam/curriculum.js";
import { renderBar } from "../exam/bar.js";
import { belowFloor, floorCounts, floorOfCurriculum, floorOfLine, floorOfProgramme } from "../exam/floor.js";
import { createLine, cutLoose, effectiveLineId, followLine, setDefaultLine } from "../exam/lines.js";
import { setNotDone } from "../exam/planned-setup.js";
import { setProgramme } from "../exam/programmes.js";
import { enterLessons } from "./exam-fixtures.js";
import { openPlanned, pages, periods, year2036 } from "./planned-fixtures.js";

const by = { username: "amaier" };
const admin = { admin: true, username: "tadmin", scope: { all: true, classIds: null } };
/** A teacher who sees the classes `classIds`. */
const teacher = (username, ...classIds) => ({ admin: false, username, scope: { all: false, classIds: new Set(classIds) } });

let open;
let db;

beforeEach(async () => {
  open = await openPlanned();
  db = open.db;
});

afterEach(() => open.close());

/** The numbers of the legal competences of a list of findings. */
const numbers = (list) => list.map((legal) => legal.number);

function school() {
  const year = createYear(db, year2036);
  setCurrentYear(db, year.id);
  const curriculum = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" });
  const add = (grade, semester, title, { files = [], offered = false } = {}) => {
    const made = addBlock(db, curriculum.id, { grade, semester, title, offered }).blocks.find((block) => block.title === title);
    if (files.length > 0) addItems(db, made.id, { items: files.map((file) => ({ kind: "page", path: file })) });
    return made.id;
  };
  const blocks = {
    docker: add(4, 1, "Docker", { files: [pages.acid] }),
    kubernetes: add(5, 1, "Kubernetes", { files: [pages.cqrs] }),
    podman: add(4, 1, "Podman", { files: [pages.homework, pages.handout], offered: true }),
  };
  const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 3, 3] }] }, by);
  const legal = {
    l41: addLegalCompetence(db, curriculum.id, { grade: 4, name: "Container" }),
    l51: addLegalCompetence(db, curriculum.id, { grade: 5, name: "Cluster" }),
    l52: addLegalCompetence(db, curriculum.id, { grade: 5, name: "Betrieb" }),
    l53: addLegalCompetence(db, curriculum.id, { grade: 5, name: "Sicherheit" }),
  };
  const standard = createLine(db, curriculum.id, { name: "Standard" }, { username: "gunter" });
  setDefaultLine(db, curriculum.id, standard);
  const competence = (name, legalId, ...carriers) => {
    const id = addCompetence(db, standard, { name, legalId });
    for (const blockId of carriers) setCover(db, standard, blockId, id, true);
    return id;
  };
  const c = {
    bauen: competence("Container bauen", legal.l41, blocks.docker),
    images: competence("Images bauen", legal.l41),
    cluster: competence("Cluster betreiben", legal.l51, blocks.kubernetes),
    betrieb: competence("Betrieb planen", legal.l52, blocks.kubernetes),
    sicher: competence("Cluster absichern", legal.l53, blocks.kubernetes),
  };
  const maier = createLine(db, curriculum.id, { name: "Maier", copyOf: standard }, by);
  setLineBlockUse(db, maier, blocks.docker, false, { programmeId: programme, username: "amaier" });
  removeCompetence(db, maier, c.sicher);
  const klass = (name, username) => {
    const made = createClass(db, year.id, { name, students: [{ username: "if150001", name: "Anna Aigner" }] });
    const course = createCourse(db, made.id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: curriculum.id });
    enterLessons(db, course.id, username, [{ weekday: 1, period: 1 }], periods);
    return { id: made.id, cohort: cohortOf(name.toLowerCase(), year), course: () => getCourse(db, course.id) };
  };
  const a = klass("4AHIF", "amaier");
  const b = klass("5CHIF", "bbauer");
  followLine(db, a.cohort, curriculum.id, maier, {}, by);
  return { year, id: curriculum.id, blocks, programme, legal, standard, maier, c, a, b };
}

describe("a line is held to at least one competence per legal competence", () => {
  test("the default line meets the floor; a line holds a legal competence without a competence, and one whose competences no used block covers", () => {
    const s = school();
    const standard = floorOfLine(db, s.id, s.standard);
    assert.deepEqual([standard.withoutCompetence, standard.notCarried], [[], []]);
    assert.equal(belowFloor(standard), false);

    const maier = floorOfLine(db, s.id, s.maier);
    assert.deepEqual(maier.withoutCompetence, [{ id: s.legal.l53, number: "5.3", name: "Sicherheit", grade: 5 }], "whatever `Standard` holds under it");
    assert.deepEqual(numbers(maier.notCarried), ["4.1"]);
    assert.deepEqual(
      maier.notCarried[0].competences.map(({ label, name, blocks }) => [label, name, blocks.map((block) => [block.title, block.reason])]),
      [
        ["4.1.1", "Container bauen", [["Docker", "left"]]],
        ["4.1.2", "Images bauen", []],
      ],
      "one names the block left out, the other is covered by no block yet"
    );
    assert.deepEqual(floorCounts(maier), { withoutCompetence: 1, notCarried: 1 });
    assert.equal(belowFloor(maier), true);
  });

  test("one carried competence is enough, and an offered block not taken is named as such", () => {
    const s = school();
    setCover(db, s.maier, s.blocks.podman, s.c.images, true);
    const offered = floorOfLine(db, s.id, s.maier).notCarried[0].competences.map(({ label, blocks }) => [label, blocks.map((block) => [block.title, block.reason])]);
    assert.deepEqual(offered, [
      ["4.1.1", [["Docker", "left"]]],
      ["4.1.2", [["Podman", "notTaken"]]],
    ]);
    setLineBlockUse(db, s.maier, s.blocks.podman, true, { programmeId: s.programme, username: "amaier" });
    const floor = floorOfLine(db, s.id, s.maier);
    assert.deepEqual([numbers(floor.withoutCompetence), numbers(floor.notCarried)], [["5.3"], []], "`4.1` is met; `4.1.1` stays missing where `subject-blocks` tells it");
    assert.deepEqual(subjectOf(db, s.id, null, { lineId: s.maier }).missing.map((each) => each.label), ["4.1.1"]);
  });

  test("a page left out and a mark `not done, on purpose` change nothing", () => {
    const s = school();
    setCover(db, s.maier, s.blocks.podman, s.c.images, true);
    setLineBlockUse(db, s.maier, s.blocks.podman, true, { programmeId: s.programme, username: "amaier" });
    const before = floorOfLine(db, s.id, s.maier);
    // `Maier` gives back every page of `Podman` but one, and the course of the class that follows it skips that one.
    setLineItemUse(db, s.maier, s.blocks.podman, [{ path: pages.handout }], false, { username: "amaier" });
    setNotDone(db, s.a.course(), { items: [{ path: pages.homework }], done: true }, { username: "amaier" });
    assert.deepEqual(floorOfLine(db, s.id, s.maier), before);
    assert.deepEqual(numbers(before.notCarried), []);
  });

  test("a competence without a legal competence is no finding, and a curriculum without a line holds every legal competence without one", () => {
    const s = school();
    addCompetence(db, s.standard, { name: "Freifach", grade: 4 });
    assert.equal(belowFloor(floorOfLine(db, s.id, s.standard)), false);
    assert.deepEqual(numbers(floorOfLine(db, s.id, null).withoutCompetence), ["4.1", "5.1", "5.2", "5.3"]);
  });

  test("being below the floor refuses nothing: such a line becomes the default line, is copied and followed", () => {
    const s = school();
    setDefaultLine(db, s.id, s.maier);
    const copy = createLine(db, s.id, { name: "Kopie", copyOf: s.maier }, by);
    followLine(db, s.b.cohort, s.id, copy, {}, by);
    const found = floorOfCurriculum(db, s.id, admin);
    assert.deepEqual(found.lines.map((line) => [line.name, line.default, belowFloor(line)]), [["Maier", true, true], ["Kopie", false, true], ["Standard", false, false]]);
    assert.equal(effectiveLineId(db, s.b.cohort, s.id), copy);
  });
});

describe("the lines and the classes planned for themselves of a curriculum", () => {
  test("the default line first, each with owners, the classes that follow it and whether any does; a draft is followed by no class", () => {
    const s = school();
    const draft = createLine(db, s.id, { name: "Entwurf" }, { username: "gunter" });
    const found = floorOfCurriculum(db, s.id, admin);
    assert.deepEqual([found.name, found.fullName, found.legalCompetences, found.hasLine], ["WMC", "Web- und Mobile-Computing", 4, true]);
    assert.deepEqual(
      found.lines.map((line) => [line.name, line.default, line.followed, line.classes.map((each) => each.name), line.owners.map((owner) => owner.username)]),
      [
        ["Standard", true, true, ["5chif"], ["gunter"]],
        ["Entwurf", false, false, [], ["gunter"]],
        ["Maier", false, true, ["4ahif"], ["amaier"]],
      ]
    );
    const entwurf = found.lines.find((line) => line.id === draft);
    assert.deepEqual(numbers(entwurf.withoutCompetence), ["4.1", "5.1", "5.2", "5.3"], "every legal competence, for a line that holds no competence");
    assert.deepEqual(found.classes, []);
  });

  test("a class planned for itself is listed by its class of the current year, with what it was copied from and its own findings", () => {
    const s = school();
    const { lineId } = cutLoose(db, s.b.cohort, s.id, { username: "bbauer" });
    removeCompetence(db, lineId, competencesOf(db, s.id, lineId).find((competence) => competence.name === "Betrieb planen").id);
    const found = floorOfCurriculum(db, s.id, admin);
    assert.deepEqual(
      found.classes.map((each) => [each.classId, each.name, each.lineId, each.copiedFrom.name, numbers(each.withoutCompetence), numbers(each.notCarried)]),
      [[s.b.id, "5chif", lineId, "Standard", ["5.2"], []]]
    );
    assert.deepEqual(found.lines.find((line) => line.name === "Standard").classes, [], "it no longer follows the default line");
    assert.equal(belowFloor(found.lines.find((line) => line.name === "Standard")), false, "the copy's gap is not the line's");
  });

  test("a class the session does not see is told nowhere, and a line stays followed whoever looks", () => {
    const s = school();
    cutLoose(db, s.b.cohort, s.id, { username: "bbauer" });
    const found = floorOfCurriculum(db, s.id, teacher("amaier", s.a.id));
    assert.deepEqual(found.classes, [], "no entry for 5CHIF");
    assert.deepEqual(found.lines.map((line) => [line.name, line.followed, line.classes.map((each) => each.name)]), [["Standard", false, []], ["Maier", true, ["4ahif"]]]);
    const other = floorOfCurriculum(db, s.id, teacher("bbauer", s.b.id));
    assert.deepEqual(other.classes.map((each) => each.name), ["5chif"]);
    assert.deepEqual(other.lines.map((line) => [line.name, line.followed, line.classes]), [["Standard", false, []], ["Maier", true, []]], "followed, though this session sees none of its classes");
  });

  test("a curriculum there is none of is refused", () => {
    assert.throws(() => floorOfCurriculum(db, 999, admin), (error) => error.key === "exam.errors.curriculum.noCurriculum");
  });
});

describe("the subjects of a programme", () => {
  /** `Informatik` with `WMC` as the school has it, `DBI` with two legal competences and no line, `GGP` without a legal competence, and `SYP` whose `1.1` lies in a grade without lessons. */
  function programmeSchool() {
    const s = school();
    const dbi = createCurriculum(db, { name: "DBI", fullName: "Datenbanken" });
    addLegalCompetence(db, dbi.id, { grade: 4, name: "SQL" });
    addLegalCompetence(db, dbi.id, { grade: 5, name: "NoSQL" });
    const ggp = createCurriculum(db, { name: "GGP", fullName: "Geografie" });
    defaultLineFor(ggp.id);
    const syp = createCurriculum(db, { name: "SYP", fullName: "Systemplanung" });
    addLegalCompetence(db, syp.id, { grade: 1, name: "Grundlagen" });
    defaultLineFor(syp.id);
    setProgramme(
      db,
      {
        programmeId: s.programme,
        name: "Informatik",
        code: "hif",
        subjects: [
          { curriculumId: s.id, lessons: [0, 0, 0, 3, 3] },
          { curriculumId: dbi.id, lessons: [0, 0, 2, 2, 2] },
          { curriculumId: ggp.id, lessons: [2, 2, 0, 0, 0] },
          { curriculumId: syp.id, lessons: [0, 0, 2, 2, 2] },
        ],
      },
      by
    );
    return { ...s, dbi: dbi.id, ggp: ggp.id, syp: syp.id };
  }
  const defaultLineFor = (curriculumId) => setDefaultLine(db, curriculumId, createLine(db, curriculumId, { name: "Standard" }, { username: "gunter" }));

  test("the subjects in the programme's order: a line below the floor, a subject without a line, one without a legal competence, and a grade outside the table of lessons", () => {
    const s = programmeSchool();
    const found = floorOfProgramme(db, s.programme, admin);
    assert.deepEqual(found.programme, { id: s.programme, name: "Informatik", code: "hif" });
    assert.deepEqual(found.subjects.map((subject) => [subject.name, subject.legalCompetences, subject.hasLine, subject.lines.length]), [["WMC", 4, true, 2], ["DBI", 2, false, 0], ["GGP", 0, true, 1], ["SYP", 1, true, 1]]);
    const [wmc, , ggp, syp] = found.subjects;
    assert.deepEqual([wmc.curriculumId, wmc.lessons], [s.id, [0, 0, 0, 3, 3]]);
    assert.deepEqual(wmc.lines.map((line) => [line.name, numbers(line.withoutCompetence), numbers(line.notCarried)]), [["Standard", [], []], ["Maier", ["5.3"], ["4.1"]]]);
    assert.equal(wmc.lines[1].withoutCompetence[0].outside, false);
    assert.equal(belowFloor(ggp.lines[0]), false, "nothing to be held to");
    assert.deepEqual(syp.lines[0].withoutCompetence.map(({ number, outside }) => [number, outside]), [["1.1", true]], "grade 1 has no lessons of SYP");
    // SYP's default line is followed by no class: no course uses that curriculum.
    assert.deepEqual(found.summary, { subjects: 1, lines: 1, classes: 0, unfollowedLines: 1 });
  });

  test("lines no class follows are counted apart, and a class planned for itself counts as a class", () => {
    const s = programmeSchool();
    createLine(db, s.id, { name: "Entwurf" }, { username: "gunter" });
    const { lineId } = cutLoose(db, s.b.cohort, s.id, { username: "bbauer" });
    removeCompetence(db, lineId, competencesOf(db, s.id, lineId).find((competence) => competence.name === "Betrieb planen").id);
    assert.deepEqual(floorOfProgramme(db, s.programme, admin).summary, { subjects: 1, lines: 1, classes: 1, unfollowedLines: 2 });
    // A teacher who does not see 5CHIF is counted none for it.
    const seen = floorOfProgramme(db, s.programme, teacher("amaier", s.a.id));
    assert.deepEqual([seen.summary.classes, seen.subjects[0].classes], [0, []]);
  });

  test("a class of another programme planned for itself is on that programme's page alone", () => {
    const s = programmeSchool();
    const other = setProgramme(db, { name: "Elektronik", code: "hel", subjects: [{ curriculumId: s.id, lessons: [0, 0, 0, 2, 2] }] }, by);
    const made = createClass(db, s.year.id, { name: "4AHEL", students: [] });
    const course = createCourse(db, made.id, { subject: "WMC" });
    updateCourse(db, course.id, { curriculumId: s.id });
    cutLoose(db, cohortOf("4ahel", s.year), s.id, by);
    assert.deepEqual(floorOfProgramme(db, s.programme, admin).subjects[0].classes, []);
    assert.deepEqual(floorOfProgramme(db, other, admin).subjects[0].classes.map((each) => each.name), ["4ahel"]);
    assert.deepEqual(floorOfCurriculum(db, s.id, admin).classes.map((each) => each.name), ["4ahel"], "the curriculum alone names every class");
  });

  test("nothing below the floor", () => {
    const s = school();
    setCover(db, s.maier, s.blocks.kubernetes, s.c.bauen, true);
    addCompetence(db, s.maier, { name: "Cluster absichern", legalId: s.legal.l53 });
    setCover(db, s.maier, s.blocks.kubernetes, competencesOf(db, s.id, s.maier).find((competence) => competence.name === "Cluster absichern").id, true);
    const found = floorOfProgramme(db, s.programme, admin);
    assert.deepEqual(found.summary, { subjects: 0, lines: 0, classes: 0, unfollowedLines: 0 });
    assert.deepEqual(found.subjects[0].lines.map((line) => line.name), ["Standard", "Maier"], "each subject still names its lines");
  });

  test("a programme of fourteen subjects with three lines each is derived fast enough to compute at every request", () => {
    const year = createYear(db, year2036);
    setCurrentYear(db, year.id);
    const subjects = [];
    for (let n = 0; n < 14; n += 1) {
      const curriculum = createCurriculum(db, { name: `F${n}`, fullName: `Fach ${n}` });
      const blocks = [1, 2, 3, 4, 5].flatMap((grade) => [1, 2].map((semester) => addBlock(db, curriculum.id, { grade, semester, title: `B${grade}.${semester}` }).blocks.find((block) => block.title === `B${grade}.${semester}`).id));
      const legal = [1, 2, 3, 4, 5].flatMap((grade) => [1, 2, 3, 4].map((place) => addLegalCompetence(db, curriculum.id, { grade, name: `L${grade}.${place}` })));
      const first = createLine(db, curriculum.id, { name: "Standard" }, by);
      setDefaultLine(db, curriculum.id, first);
      legal.forEach((legalId, index) => {
        for (const part of [1, 2]) setCover(db, first, blocks[index % blocks.length], addCompetence(db, first, { name: `K${index}.${part}`, legalId }), true);
      });
      createLine(db, curriculum.id, { name: "Zwei", copyOf: first }, by);
      createLine(db, curriculum.id, { name: "Drei" }, by);
      subjects.push({ curriculumId: curriculum.id, lessons: [2, 2, 2, 2, 2] });
    }
    const programme = setProgramme(db, { name: "Gross", code: "hif", subjects }, by);
    const started = performance.now();
    const found = floorOfProgramme(db, programme, admin);
    const took = performance.now() - started;
    assert.deepEqual(found.summary, { subjects: 0, lines: 0, classes: 0, unfollowedLines: 14 }, "the empty line of each subject, followed by no class; its copy meets the floor");
    assert.equal(found.subjects.length, 14);
    assert.ok(took < 1500, `floorOfProgramme took ${Math.round(took)} ms`);
    console.log(`floorOfProgramme, 14 subjects x 3 lines x 20 legal competences: ${Math.round(took)} ms`);
  });
});

describe("the counts of the first page and of the board", () => {
  test("the first page answers the two counts of the line shown, and none without a line", () => {
    const s = school();
    assert.deepEqual(subjectOf(db, s.id, null, { lineId: s.maier }).floor, { withoutCompetence: 1, notCarried: 1 });
    assert.deepEqual(subjectOf(db, s.id, null, { lineId: s.standard }).floor, { withoutCompetence: 0, notCarried: 0 });
    const bare = createCurriculum(db, { name: "DBI", fullName: "Datenbanken" });
    addLegalCompetence(db, bare.id, { grade: 4, name: "SQL" });
    assert.equal(subjectOf(db, bare.id).floor, null, "a curriculum without a line shows no count");
  });

  test("the board of a line and of a class answers the counts of the layer shown, the school's standard none", () => {
    const s = school();
    const who = admin;
    assert.equal(boardOf(db, { programmeId: s.programme }, who).subjects[0].floor, null);
    assert.deepEqual(boardOf(db, { programmeId: s.programme, lineId: s.maier }, who).subjects[0].floor, { withoutCompetence: 1, notCarried: 1 });
    assert.deepEqual(boardOf(db, { programmeId: s.programme, classId: s.a.id }, who).subjects[0].floor, { withoutCompetence: 1, notCarried: 1 }, "the line 4AHIF follows");
    const { lineId } = cutLoose(db, s.b.cohort, s.id, { username: "bbauer" });
    removeCompetence(db, lineId, competencesOf(db, s.id, lineId).find((competence) => competence.name === "Betrieb planen").id);
    assert.deepEqual(boardOf(db, { programmeId: s.programme, classId: s.b.id }, who).subjects[0].floor, { withoutCompetence: 1, notCarried: 0 }, "the class's own copy");
    // The counts are the ones the page lists for that line and that class.
    const listed = floorOfProgramme(db, s.programme, who).subjects[0];
    assert.deepEqual(floorCounts(listed.lines.find((line) => line.id === s.maier)), { withoutCompetence: 1, notCarried: 1 });
    assert.deepEqual(floorCounts(listed.classes[0]), { withoutCompetence: 1, notCarried: 0 });
  });
});

describe("Coverage in the bar's Planning list (exam-navigation)", () => {
  const t = (key) => key;
  /** The entries of the Planning list as `[name, href, selected]`. */
  const planning = (context, current = null) => {
    const markup = renderBar(db, context, current, t);
    const list = /<ul role="listbox" id="sl-exam-bar-list-planning"[^>]*>(.*?)<\/ul>/s.exec(markup)?.[1] ?? "";
    return [...list.matchAll(/data-entry="([^"]+)" data-href="([^"]+)" aria-selected="(true|false)"/g)].map(([, name, href, selected]) => [name, href.replaceAll("&amp;", "&"), selected === "true"]);
  };
  const entry = (context, current = null) => planning(context, current).find(([name]) => name === "coverage") ?? null;

  test("with a class of a programme chosen it opens that programme's page and keeps the choice; without a class the first programme's", () => {
    const s = school();
    const other = setProgramme(db, { name: "Elektronik", code: "hel", subjects: [{ curriculumId: s.id, lessons: [0, 0, 0, 2, 2] }] }, by);
    const hel = createClass(db, s.year.id, { name: "4AHEL", students: [] });
    assert.deepEqual(entry({ classId: s.a.id }), ["coverage", `/exam/programmes/${s.programme}/coverage?class=${s.a.id}`, false]);
    assert.deepEqual(entry({ classId: hel.id }), ["coverage", `/exam/programmes/${other}/coverage?class=${hel.id}`, false]);
    // `Elektronik` is the first programme by name.
    assert.deepEqual(entry({ yearId: s.year.id }), ["coverage", `/exam/programmes/${other}/coverage?year=${s.year.id}`, false]);
    assert.deepEqual(planning({ yearId: s.year.id }).map(([name]) => name), ["curriculum", "board", "coverage"]);
    // On the page itself the entry and its list are marked.
    assert.deepEqual(entry({ classId: s.a.id }, "coverage"), ["coverage", `/exam/programmes/${s.programme}/coverage?class=${s.a.id}`, true]);
    assert.match(renderBar(db, { classId: s.a.id }, "coverage", t), /data-page="planning"[^>]*aria-current="page"/);
  });

  test("a class without a programme opens the first programme's page; without a programme the entry is left out", () => {
    const year = createYear(db, year2036);
    setCurrentYear(db, year.id);
    assert.deepEqual(planning({ yearId: year.id }).map(([name]) => name), ["curriculum"], "neither Curriculum board nor Coverage");
    const curriculum = createCurriculum(db, { name: "WMC", fullName: "Web- und Mobile-Computing" });
    const programme = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: curriculum.id, lessons: [0, 0, 0, 3, 3] }] }, by);
    const klass = createClass(db, year.id, { name: "4AFOO", students: [] });
    assert.deepEqual(entry({ classId: klass.id }), ["coverage", `/exam/programmes/${programme}/coverage?class=${klass.id}`, false]);
  });
});
