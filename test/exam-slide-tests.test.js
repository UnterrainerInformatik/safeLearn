/**
 * Test slides (`slide-tests`, design D1 to D9), unit by unit: the mark of a
 * presentation and what it survives, the question set, the hint, what a held
 * slide offers by the course's weights, the test in the next lesson, its
 * competences, Undo, and that every reader of what a course created keeps a
 * slide a slide.
 */

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { defaultWeights, updateCourse } from "../exam/classes.js";
import { resolveTarget, setTimeOff } from "../exam/calendar.js";
import { addCompetence, assessedBy, competencesOf, setTick } from "../exam/competences.js";
import { defaultLine, tickItem } from "./exam-fixtures.js";
import { addBlock, addItems, createCurriculum, getCurriculum, openCompetences, removeItem, setCurriculum, setTestRequired, updateItem } from "../exam/curriculum.js";
import { getForecast } from "../exam/forecast.js";
import { addEntry, createSlideTest, setEntryHeld, sittingMoveTimes, skipPlanned, studentPlan, usePlanPeriods } from "../exam/plan.js";
import "../exam/planned.js";
import { coursePlanned, slideReader, testSlidePaths } from "../exam/planned-setup.js";
import { assesses, openCompetenceIds, stillToAssess, testHintOf } from "../exam/client/slide-groups.js";
import { retireQuestion } from "../exam/pool-edit.js";
import { correctHandout } from "../exam/references.js";
import { deleteTest, getTest } from "../exam/tests.js";
import { withCurriculumChange, withPlanChange } from "../exam/undo.js";
import { at, mondays, openPlanned, pages, periods, plannedSchool, pool } from "./planned-fixtures.js";

const [first, second, third] = mondays;
const morning = at(first);
const page = (path) => ({ kind: "page", path });
const onlineOff = { ...defaultWeights, onlineTests: 0, manualTests: 40 };
const shortOff = { ...defaultWeights, onlineTests: 0, shortTests: 0, manualTests: 60 };
const noTests = { ...defaultWeights, onlineTests: 0, shortTests: 0, manualTests: 0, participation: 60, homework: 40 };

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
    return error.key ?? error.message;
  }
  return null;
};
const vienna = (iso) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Vienna" }).slice(0, 16);
const sittingOf = (testId) => db.prepare("SELECT * FROM sitting WHERE test_id = ?").get(testId);
const counts = () => ["test", "sitting", "assessment", "course_planned"].map((table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
const mark = (curriculum, path, required = true) => setTestRequired(db, curriculum.id, { path, required });
/** A presentation entered in a lesson and held: answers the entry's id. */
function held(school, path, { date = first, period = 1, when = morning } = {}) {
  const entry = addEntry(db, school.course(), periods, { date, period, path });
  setEntryHeld(db, school.course(), periods, entry.id, { held: true }, { username: "amaier", at: when });
  return entry.id;
}
const brick = (school, id, when = morning) => school.plan(when).weeks.flatMap((week) => week.lessons).flatMap((lesson) => lesson?.entries ?? []).find((entry) => entry.id === id);
const press = (school, id, options = {}) => createSlideTest(db, school.course(), periods, id, { at: morning, ...options });

describe("the mark is the curriculum's and the page's", () => {
  test("a marked presentation is a test slide wherever it stands, in no other curriculum, and after the curriculum is read again", () => {
    const { curriculum, block } = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)] });
    const second = addBlock(db, curriculum.id, { grade: 5, semester: 2, title: "Again" }).blocks[1];
    addItems(db, second.id, { items: [page(pages.acid)] });
    const other = createCurriculum(db, { name: "WMC 4" });
    addItems(db, addBlock(db, other.id, { grade: 5, semester: 1, title: "A" }).blocks[0].id, { items: [page(pages.acid)] });
    const answer = mark(curriculum, pages.acid);
    const required = (id) => getCurriculum(db, id).blocks.flatMap((each) => each.items.map((item) => item.testRequired));
    assert.deepEqual(answer.blocks.flatMap((each) => each.items.map((item) => item.testRequired)), [true, false, true]);
    assert.deepEqual([required(curriculum.id), required(other.id)], [[true, false, true], [false]]);
    assert.equal(block.id, getCurriculum(db, curriculum.id).blocks[0].id);
    mark(curriculum, pages.acid, false);
    assert.deepEqual(required(curriculum.id), [false, false, false]);
  });

  test("a page of another kind, a page the curriculum does not hold and a value that is no yes or no are refused", () => {
    const { curriculum } = plannedSchool(db, { items: [page(pages.acid), page(pages.homework)] });
    assert.equal(refusal(() => mark(curriculum, pages.homework)), "exam.errors.slideTests.notPresentation");
    assert.equal(refusal(() => mark(curriculum, pages.cqrs)), "exam.errors.slideTests.noItem");
    assert.equal(refusal(() => mark(curriculum, pages.acid, "yes")), "exam.errors.slideTests.required");
    assert.equal(refusal(() => setTestRequired(db, 999, { path: pages.acid, required: true })), "exam.errors.curriculum.noCurriculum");
    assert.equal(testSlidePaths(db, curriculum.id).size, 0);
    // Only a presentation says whether it requires a test.
    assert.deepEqual(getCurriculum(db, curriculum.id).blocks[0].items.map((item) => "testRequired" in item), [true, false]);
  });

  test("it stays when its item is removed and added again, and when the curriculum is written anew without saying", () => {
    const { curriculum, block, items } = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)] });
    mark(curriculum, pages.acid);
    removeItem(db, items()[0].id);
    addItems(db, block.id, { items: [page(pages.acid)] });
    assert.deepEqual(items().map((item) => [item.name, item.testRequired]), [["CQRS", false], ["ACID, BASE and Event Sourcing", true]]);
    const written = setCurriculum(db, { curriculumId: curriculum.id, name: "WMC 5", blocks: [{ grade: 5, semester: 1, title: "New", items: [page(pages.cqrs), page(pages.acid)] }] });
    assert.deepEqual(written.blocks[0].items.map((item) => item.testRequired), [false, true]);
  });

  test("set_curriculum takes the mark: said it is written, true on another kind is refused at its item", () => {
    const { curriculum, items } = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)] });
    mark(curriculum, pages.acid);
    const write = (list) => setCurriculum(db, { curriculumId: curriculum.id, name: "WMC 5", blocks: [{ grade: 5, semester: 1, title: "A", items: list }] });
    write([{ ...page(pages.acid), testRequired: false }, { ...page(pages.cqrs), testRequired: true }, { ...page(pages.homework), testRequired: false }]);
    assert.deepEqual(items().map((item) => item.testRequired), [false, true, undefined]);
    let problems = [];
    try {
      write([page(pages.acid), { ...page(pages.homework), testRequired: true }]);
    } catch (error) {
      problems = error.problems.map((problem) => [problem.field, problem.key]);
    }
    assert.deepEqual(problems, [["blocks[0].items[1]", "exam.errors.slideTests.notPresentation"]]);
    assert.deepEqual(items().map((item) => item.testRequired), [false, true, undefined], "nothing is stored of a refused curriculum");
  });

  test("an item that names another presentation takes the mark along, and Undo of that change takes it back", () => {
    const { curriculum, items } = plannedSchool(db, { items: [page(pages.acid)] });
    mark(curriculum, pages.acid);
    const { restore } = withCurriculumChange(db, curriculum.id, () => updateItem(db, items()[0].id, { path: pages.cqrs }));
    assert.deepEqual([items()[0].path, items()[0].testRequired, [...testSlidePaths(db, curriculum.id)]], [pages.cqrs, true, [pages.acid, pages.cqrs]]);
    restore();
    assert.deepEqual([items()[0].path, [...testSlidePaths(db, curriculum.id)]], [pages.acid, [pages.acid]]);
    // A page of another kind in its place is no test slide.
    updateItem(db, items()[0].id, { path: pages.handout });
    assert.deepEqual([...testSlidePaths(db, curriculum.id)], [pages.acid]);
  });

  test("it follows a corrected path", async () => {
    const { curriculum, items } = plannedSchool(db, { items: [page(pages.acid)] });
    mark(curriculum, pages.acid);
    const to = pages.acid.replace("(01) Architecture", "(02) Services");
    open.remove(pages.acid);
    open.write(to, "# Page\n\nWork.\n");
    await open.rescan();
    correctHandout(db, { all: true }, { kind: "curriculum", id: curriculum.id, from: pages.acid, to });
    assert.deepEqual([items()[0].path, items()[0].testRequired, [...testSlidePaths(db, curriculum.id)]], [to, true, [to]]);
  });

  test("it goes with its curriculum", () => {
    const { curriculum } = plannedSchool(db, { items: [page(pages.acid)] });
    mark(curriculum, pages.acid);
    db.prepare("DELETE FROM curriculum WHERE id = ?").run(curriculum.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM curriculum_test_slide").get().n, 0);
  });
});

describe("a slide's question set is derived from the pool", () => {
  test("six questions, one retired: five; the category is named, a slide without one says where it would be", () => {
    const { questions } = pool(db, 6);
    const { curriculum, items } = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs), page(pages.handout)] });
    retireQuestion(db, questions[0]);
    const [acid, cqrs, handout] = items();
    assert.deepEqual([acid.questions, acid.category.path.en, cqrs.questions, handout.questions], [5, ["WMC 5", "Architecture", "(01) ACID, BASE and Event Sourcing"], 0, undefined]);
    assert.equal(cqrs.expectedCategory, "WMC 5 / (01) Architecture / (02) CQRS");
    assert.deepEqual(slideReader(db, curriculum.id)(pages.acid).questionIds, questions.slice(1));
    assert.equal(slideReader(db, curriculum.id)(pages.homework), null);
    assert.equal(slideReader(db, null)(pages.acid), null);
  });

  test("a test slide whose category is missing or empty is counted, each page once", () => {
    pool(db, 6);
    const { curriculum, block } = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)] });
    addItems(db, block.id, { items: [page(pages.cqrs)] });
    assert.equal(mark(curriculum, pages.acid).testSlidesWithoutQuestions, 0);
    assert.equal(mark(curriculum, pages.cqrs).testSlidesWithoutQuestions, 1);
    db.prepare("DELETE FROM question_category WHERE name_en = '(02) CQRS'").run();
    const [, cqrs] = getCurriculum(db, curriculum.id).blocks[0].items;
    assert.deepEqual([cqrs.category, cqrs.questions], [null, 0]);
  });

  test("a lesson plan's presentation entries carry the same", () => {
    pool(db, 6);
    const { curriculum, lp } = plannedSchool(db, { items: [page(pages.acid), page(pages.homework)], lessons: [[0, 1, "Text"]] });
    mark(curriculum, pages.acid);
    const entries = getForecast(db, lp, { planned: true }).semesters[0].lessons[0].entries;
    assert.deepEqual(entries.map((entry) => [entry.testRequired, entry.questions]), [[true, 6], [undefined, undefined], [undefined, undefined]]);
    assert.equal(getForecast(db, lp).semesters[0].lessons[0].entries[0].testRequired, undefined, "only where planned work is asked for");
  });
});

describe("the hint names what a test here would assess", () => {
  /** `WMC 5` with the presentations ACID and CQRS, a homework and three competences; answers their ids. */
  function ticked() {
    const school = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs), page(pages.homework)] });
    const line = defaultLine(db, school.curriculum.id);
    for (const name of ["Explain", "Design", "Secure"]) addCompetence(db, line, { grade: 5, name });
    const ids = competencesOf(db, school.curriculum.id, line).map((competence) => competence.id);
    const tick = (path, index, on = true) => (on ? tickItem(db, line, ids[index], { path }) : setTick(db, line, { path, competenceId: ids[index], ticked: false }));
    return { ...school, line, ids, tick };
  }

  test("a presentation that carries a competence nothing assesses hints at it; one covered by a homework does not", () => {
    const { ids, tick, items } = ticked();
    tick(pages.acid, 0);
    tick(pages.acid, 1);
    tick(pages.cqrs, 1);
    tick(pages.cqrs, 2);
    tick(pages.homework, 2);
    assert.deepEqual(items().map((item) => item.testHint), [[ids[0], ids[1]], [ids[1]], undefined]);
  });

  test("a test slide carries no hint and closes its competences for the others", () => {
    const { curriculum, line, ids, tick, items } = ticked();
    tick(pages.acid, 0);
    tick(pages.acid, 1);
    tick(pages.cqrs, 1);
    mark(curriculum, pages.acid);
    assert.deepEqual(items().map((item) => item.testHint), [undefined, [], undefined]);
    const all = items();
    assert.deepEqual([...openCompetences(competencesOf(db, curriculum.id, line), all)], [ids[2]]);
  });

  test("without competences nothing hints", () => {
    const { items } = plannedSchool(db, { items: [page(pages.acid)] });
    assert.equal("testHint" in items()[0], false);
  });
});

describe("what a held presentation offers follows the course's weights", () => {
  test("online tests weighed: a slide with questions offers an online test once it is held, a test slide or not", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)] });
    mark(school.curriculum, pages.cqrs);
    const entry = addEntry(db, school.course(), periods, { date: first, period: 1, path: pages.acid });
    assert.deepEqual([brick(school, entry.id).slide.offer, brick(school, entry.id).slide.testRequired], [null, false], "not held yet");
    setEntryHeld(db, school.course(), periods, entry.id, { held: true }, { username: "amaier", at: morning });
    assert.equal(brick(school, entry.id).slide.offer, "onlinetest");
    // A test slide without a question set is an error here and offers nothing.
    const empty = brick(school, held(school, pages.cqrs, { period: 4 }));
    assert.deepEqual([empty.slide.testRequired, empty.slide.error, empty.slide.offer, empty.slide.unweighed], [true, true, null, false]);
    assert.deepEqual(counts(), [0, 0, 0, 0], "holding creates nothing");
  });

  test("online tests at 0 %: an ordinary slide offers nothing, a test slide a short test, without short tests a test", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)], weights: onlineOff });
    mark(school.curriculum, pages.cqrs);
    const ordinary = brick(school, held(school, pages.acid));
    const slide = brick(school, held(school, pages.cqrs, { period: 4 }));
    assert.deepEqual([ordinary.slide.offer, slide.slide.offer, slide.slide.error], [null, "shorttest", false], "no questions is no error where no online test is weighed");
    updateCourse(db, school.course().id, { weights: shortOff });
    assert.equal(brick(school, held(school, pages.cqrs, { period: 5 })).slide.offer, "test");
  });

  test("no test weighed: the test slide says so and the button is refused", () => {
    const school = plannedSchool(db, { items: [page(pages.acid)], weights: noTests });
    mark(school.curriculum, pages.acid);
    const id = held(school, pages.acid);
    assert.deepEqual([brick(school, id).slide.offer, brick(school, id).slide.unweighed], [null, true]);
    assert.equal(refusal(() => press(school, id)), "exam.errors.slideTests.noWeight");
  });

  test("a closed year, a page outside the curriculum and a student are offered nothing", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid)] });
    mark(school.curriculum, pages.acid);
    const id = held(school, pages.acid);
    const outside = brick(school, held(school, pages.cqrs, { period: 4 }));
    assert.equal(outside.slide, undefined);
    const student = studentPlan(school.plan(), { readable: new Set([pages.acid]) });
    assert.equal(JSON.stringify(student).includes("slide"), false);
    assert.equal(JSON.stringify(student).includes("testRequired"), false);
    db.prepare("UPDATE school_year SET closed_at = ? WHERE id = ?").run(morning, school.year.id);
    assert.equal(brick(school, id).slide.offer, null);
    assert.equal(refusal(() => press(school, id)), "exam.errors.years.closed");
  });
});

describe("the test in the next lesson", () => {
  test("an online test named by the slide, with its question set, open 5 minutes after the next lesson's start with 10 minutes to write", () => {
    const { questions } = pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid)] });
    const id = held(school, pages.acid);
    const { slideTest } = press(school, id);
    assert.deepEqual([slideTest.kind, slideTest.name, slideTest.date, slideTest.period, vienna(slideTest.opensAt)], ["onlinetest", "ACID, BASE and Event Sourcing", first, 4, `${first} 11:00`]);
    const sitting = sittingOf(slideTest.id);
    assert.deepEqual([vienna(sitting.opens_at), vienna(sitting.closes_at), sitting.duration_s], [`${first} 11:00`, `${first} 11:10`, 600]);
    assert.deepEqual(db.prepare("SELECT question_id FROM test_question WHERE test_id = ? ORDER BY position").all(slideTest.id).map((row) => row.question_id), questions);
    assert.deepEqual(coursePlanned(db, school.course().id).map((row) => [row.path, row.state, row.kind, row.test_id]), [[pages.acid, "created", "onlinetest", slideTest.id]]);
    // Its brick stands in that lesson, the slide names its test and offers none again.
    const lesson = school.lesson(first, 4);
    assert.deepEqual(lesson.sittings.map((each) => [each.name, each.itemPath, each.slidePath, each.movable]), [["ACID, BASE and Event Sourcing", null, pages.acid, true]]);
    const slide = brick(school, id).slide;
    assert.deepEqual([slide.offer, slide.test.id, slide.test.name, slide.test.kind], [null, slideTest.id, "ACID, BASE and Event Sourcing", "onlinetest"]);
    assert.equal(refusal(() => press(school, id)), "exam.errors.slideTests.exists");
  });

  test("its brick is moved like any test's: dropped on a lesson of the week after, the sitting opens 5 minutes after that lesson's start", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid)] });
    const { slideTest } = press(school, held(school, pages.acid));
    const sitting = sittingOf(slideTest.id);
    const moved = sittingMoveTimes(db, school.course(), periods, sitting.id, { date: second, period: 1 }, { at: morning });
    assert.deepEqual([vienna(moved.opensAt), vienna(moved.closesAt)], [`${second} 08:05`, `${second} 08:15`]);
  });

  test("the lesson after a cancelled one, and a lesson whose test time is over is passed", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)] });
    setTimeOff(db, resolveTarget(db, { courseId: school.course().id }), { from: second, off: true, label: "Trip" }, periods);
    const id = held(school, pages.acid, { period: 5 });
    assert.equal(press(school, id).slideTest.date, third);
    // Held in period 1 and pressed at 11:20: period 4's start window closed at 11:10, period 5 is next.
    const school2 = held(school, pages.acid, { period: 1 });
    deleteTest(db, coursePlanned(db, school.course().id)[0].test_id);
    const { slideTest } = press(school, school2, { at: at(first, "11:20") });
    assert.deepEqual([slideTest.date, slideTest.period], [first, 5]);
  });

  test("no lesson left in the year, an entry that is not held, a slide without questions and a page that is none are refused", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs), page(pages.handout)] });
    const plain = addEntry(db, school.course(), periods, { date: first, period: 1, path: pages.acid });
    assert.equal(refusal(() => press(school, plain.id)), "exam.errors.slideTests.notHeld");
    assert.equal(refusal(() => press(school, held(school, pages.cqrs))), "exam.errors.slideTests.noQuestions");
    assert.equal(refusal(() => press(school, held(school, pages.handout))), "exam.errors.slideTests.notSlide");
    const text = addEntry(db, school.course(), periods, { date: first, period: 1, text: "Text" });
    assert.equal(refusal(() => press(school, text.id)), "exam.errors.slideTests.notSlide");
    const last = "2037-07-06";
    const late = held(school, pages.acid, { date: last, period: 5, when: at(last, "13:00") });
    assert.equal(refusal(() => press(school, late, { at: at(last, "13:00") })), "exam.errors.slideTests.noLesson");
    assert.deepEqual(counts(), [0, 0, 0, 0]);
  });

  test("online tests at 0 %: a short test without a handout, 10 minutes after the start for 20 minutes, not started; an ordinary slide is refused", () => {
    const school = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)], weights: onlineOff });
    mark(school.curriculum, pages.acid);
    const id = held(school, pages.acid);
    assert.equal(refusal(() => press(school, held(school, pages.cqrs))), "exam.errors.slideTests.notRequired");
    const { slideTest } = press(school, id);
    const made = db.prepare("SELECT t.*, a.kind AS column_kind FROM test t JOIN assessment a ON a.id = t.assessment_id WHERE t.id = ?").get(slideTest.id);
    const sitting = sittingOf(slideTest.id);
    assert.deepEqual([slideTest.kind, made.name, made.kind, made.column_kind, made.handout_a, made.handout_b], ["shorttest", "ACID, BASE and Event Sourcing", "offline", "shorttest", null, null]);
    assert.deepEqual([vienna(sitting.opens_at), vienna(sitting.closes_at), sitting.started_at], [`${first} 11:05`, `${first} 11:25`, null]);
    // Nothing is missing on it for want of a handout, and it can be taken away.
    const shown = school.lesson(first, 4).sittings[0];
    assert.deepEqual([shown.readiness.open.map((point) => point.key), shown.removable, shown.itemPath, shown.slidePath], [[], true, null, pages.acid]);
  });

  test("without short tests a test from the lesson's start to the end of the lessons that follow directly", () => {
    const school = plannedSchool(db, { items: [page(pages.acid)], weights: shortOff });
    mark(school.curriculum, pages.acid);
    const { slideTest } = press(school, held(school, pages.acid));
    const sitting = sittingOf(slideTest.id);
    assert.deepEqual([slideTest.kind, vienna(sitting.opens_at), vienna(sitting.closes_at), getTest(db, slideTest.id).name], ["test", `${first} 10:55`, `${first} 12:40`, "ACID, BASE and Event Sourcing"]);
  });

  test("the test assesses the competences of the slide, and of nothing else its questions touch", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)] });
    const line = defaultLine(db, school.curriculum.id);
    for (const name of ["Explain", "Design"]) addCompetence(db, line, { grade: 5, name });
    const ids = competencesOf(db, school.curriculum.id, line).map((competence) => competence.id);
    tickItem(db, line, ids[0], { path: pages.acid });
    tickItem(db, line, ids[1], { path: pages.cqrs });
    const { slideTest } = press(school, held(school, pages.acid));
    const column = assessedBy(db, school.course()).get(`test-${slideTest.id}`);
    assert.deepEqual([column.inherited, column.own], [[ids[0]], []]);
    // The offline one by its gradebook column.
    deleteTest(db, slideTest.id);
    updateCourse(db, school.course().id, { weights: onlineOff });
    mark(school.curriculum, pages.acid);
    const short = press(school, held(school, pages.acid, { period: 4 })).slideTest;
    const offline = assessedBy(db, school.course()).get(String(db.prepare("SELECT assessment_id FROM test WHERE id = ?").get(short.id).assessment_id));
    assert.deepEqual([offline.inherited, offline.own], [[ids[0]], []]);
  });
});

describe("taking the test away frees the slide", () => {
  test("Undo deletes the test and its sitting, and the slide offers the button again", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid)] });
    const id = held(school, pages.acid);
    const { restore, answer } = withPlanChange(db, school.course().id, () => press(school, id));
    assert.deepEqual(counts(), [1, 1, 0, 1]);
    assert.equal(answer.slideTest.name, "ACID, BASE and Event Sourcing");
    restore();
    assert.deepEqual(counts(), [0, 0, 0, 0]);
    assert.equal(brick(school, id).slide.offer, "onlinetest");
  });

  test("Undo of an offline test without a handout works, and is refused once it has another handout", () => {
    const school = plannedSchool(db, { items: [page(pages.acid)], weights: onlineOff });
    mark(school.curriculum, pages.acid);
    const id = held(school, pages.acid);
    const once = withPlanChange(db, school.course().id, () => press(school, id));
    once.restore();
    assert.deepEqual(counts(), [0, 0, 0, 0]);
    const again = withPlanChange(db, school.course().id, () => press(school, id));
    db.prepare("UPDATE test SET handout_a = ? WHERE id = ?").run(pages.shorttest, again.answer.slideTest.id);
    assert.equal(refusal(() => again.restore()), "exam.errors.plan.plannedInUse");
  });

  test("deleting the test and \"Not in this class\" free the slide without skipping it", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid)] });
    const id = held(school, pages.acid);
    deleteTest(db, press(school, id).slideTest.id);
    assert.deepEqual([counts(), brick(school, id).slide.offer], [[0, 0, 0, 0], "onlinetest"]);
    press(school, id);
    const answer = skipPlanned(db, school.course(), periods, { path: pages.acid });
    assert.deepEqual([answer.deleted, counts(), brick(school, id).slide.offer], ["ACID, BASE and Event Sourcing", [0, 0, 0, 0], "onlinetest"]);
    assert.equal(refusal(() => skipPlanned(db, school.course(), periods, { path: pages.acid })), "exam.errors.planned.noItem", "a presentation without a test is no planned item");
  });
});

describe("a slide stays a slide", () => {
  test("the lesson log shows the mark where the lesson plan shows through, and the test's lesson does not hold the presentation", () => {
    pool(db, 6);
    const school = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs)], lessons: [[0], [1]] });
    mark(school.curriculum, pages.acid);
    const shown = (period) => school.lesson(first, period).forecast.map((entry) => [entry.name, entry.slide.testRequired, entry.slide.offer, entry.planned ?? null]);
    assert.deepEqual([shown(1), shown(4)], [[["ACID, BASE and Event Sourcing", true, null, null]], [["CQRS", false, null, null]]]);
    press(school, held(school, pages.acid));
    const holders = school.plan().weeks.flatMap((week) => week.lessons).filter((lesson) => lesson && [...lesson.entries, ...lesson.sittings].some((each) => (each.itemPath ?? each.path) === pages.acid));
    assert.deepEqual(holders.map((lesson) => lesson.period), [1]);
  });
});

// What the curriculum's page computes itself (D10), over plain items: no database.
describe("still to assess: the presentations grouped by the open competences they share", () => {
  const competences = [1, 2, 3, 4, 5].map((id) => ({ id }));
  const slide = (id, path, ticks, more = {}) => ({ id, kind: "page", path, name: path, competences: ticks, testRequired: false, questions: 3, ...more });
  const blocksOf = (...items) => [{ id: 1, title: "A", items: items.slice(0, 2) }, { id: 2, title: "B", items: items.slice(2) }];
  const shape = (answer) => answer.groups.map((group) => `${group.competences.join(",")}: ${group.slides.map((each) => `${each.item.path}[${each.open.join(",")}]@${each.block.title}`).join(" ")}`);

  test("graded work and test slides close competences, an online test those of its presentations too", () => {
    const items = [slide(1, "a", [1]), { id: 2, kind: "page", competences: [2], graded: true }, { id: 3, kind: "onlinetest", graded: true, competences: [], derivedCompetences: [3] }, slide(4, "d", [4], { testRequired: true })];
    assert.deepEqual(items.map(assesses), [false, true, true, true]);
    const open = openCompetenceIds(competences, items);
    assert.deepEqual([...open], [1, 5]);
    assert.deepEqual([testHintOf(items[0], open), testHintOf(items[3], open), testHintOf(items[1], open)], [[1], [], []]);
  });

  test("slides that share an open competence stand in one group, also joined through a third; each page once, in the curriculum's order", () => {
    const blocks = blocksOf(slide(1, "a", [1, 2]), slide(2, "b", [4]), slide(3, "c", [2, 3]), slide(4, "d", [3]), slide(5, "a", [1, 2]), { id: 6, kind: "page", path: "hw", competences: [5], graded: true });
    const answer = stillToAssess(competences, blocks);
    assert.deepEqual(answer.open, [1, 2, 3, 4]);
    assert.deepEqual(shape(answer), ["1,2,3: a[1,2]@A c[2,3]@B d[3]@B", "4: b[4]@A"]);
    assert.deepEqual([answer.questionless, answer.loose], [[], []]);
  });

  test("marking one slide closes its competences: the rest of its group is drawn anew, a slide with nothing open leaves the list", () => {
    const blocks = blocksOf(slide(1, "a", [1, 2], { testRequired: true }), slide(2, "b", [4]), slide(3, "c", [2, 3]), slide(4, "d", [1]));
    assert.deepEqual(shape(stillToAssess(competences, blocks)), ["4: b[4]@A", "3: c[3]@B"]);
  });

  test("test slides without questions are listed once each, and open competences no presentation carries are named", () => {
    const blocks = blocksOf(slide(1, "a", [1], { testRequired: true, questions: 0 }), slide(2, "a", [1], { testRequired: true, questions: 0 }), slide(3, "c", [2]), { id: 4, kind: "text", text: "x" });
    const answer = stillToAssess(competences, blocks);
    assert.deepEqual(answer.questionless.map((each) => `${each.item.id}@${each.block.title}`), ["1@A"]);
    assert.deepEqual(answer.loose, [3, 4, 5]);
    assert.deepEqual(stillToAssess([], blocks).groups, []);
  });
});
