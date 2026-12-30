/**
 * One curriculum per subject over all its grades (`curriculum-grades`,
 * subject-curriculum design), unit by unit: the migration that gives every
 * row its grade and merges the curricula named alike but for a trailing
 * digit, the blocks by grade, the grade a competence is taught in, what a
 * course of a grade is shown and owes, and the blocks it takes in.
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

import { closeYear, createClass, createCourse, createYear, getCourse, gradeOfClass, renameClass, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, competencesOf, legalCompetencesOf, owed, removeLegalCompetence, setCompetences, setLegalCompetences, setTick, updateCompetence, updateLegalCompetence } from "../exam/competences.js";
import { courseScope, setCourseBlocks, takenInOf, withCourseBlocksChange } from "../exam/course-scope.js";
import { addBlock, addItems, createCurriculum, getCurriculum, listCurricula, moveBlock, removeBlock, setCurriculum, subjectOf } from "../exam/curriculum.js";
import { migrate, readMigrations } from "../exam/db.js";
import { copyForecast, createForecast, getForecast, listForecasts, setForecast, updateForecast } from "../exam/forecast.js";
import { createColumn, missingAndCoverage, setResult } from "../exam/gradebook.js";
import { addEntry, createFromPanel, takeOver, usePlanPeriods } from "../exam/plan.js";
import "../exam/planned.js";
import { setDoneEarlier } from "../exam/planned-setup.js";
import { withCurriculumChange } from "../exam/undo.js";
import { at, mondays, openPlanned, pages, periods, plannedSchool } from "./planned-fixtures.js";

/** A database at schema 65 in a temporary directory, filled by `fill`, then migrated: `run(check)` gives `check` the database and a row reader. */
function migrated(fill, check) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-066-"));
  const dbPath = path.join(dir, "exam.sqlite");
  const old = new DatabaseSync(dbPath);
  try {
    old.exec("PRAGMA foreign_keys = ON");
    migrate(old, dbPath, readMigrations().slice(0, 65));
    old.exec(fill);
    const rows = (sql) => old.prepare(sql).all().map((row) => ({ ...row }));
    const before = check.before?.(rows);
    assert.deepEqual(migrate(old, dbPath), { from: 65, to: readMigrations().length });
    check.after(rows, before, old);
    assert.deepEqual(rows("PRAGMA foreign_key_check"), []);
  } finally {
    old.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const school = `
  INSERT INTO school_year (id, name, starts_on, summer_starts_on, ends_on, is_current) VALUES
    (1, '2025/26', '2025-09-08', '2026-02-16', '2026-07-03', 0), (2, '2026/27', '2026-09-07', '2027-02-15', '2027-07-02', 1);
  INSERT INTO class (id, school_year_id, name) VALUES (1, 1, '4ahif'), (2, 2, '4bhif'), (3, 2, '5ahif'), (4, 2, '3chif'), (5, 2, 'kolleg-a');`;

describe("the migration to 066", () => {
  test("two curricula that differ in the trailing digit become one, every row under its id", () => {
    migrated(
      `${school}
      INSERT INTO curriculum (id, name) VALUES (1, 'WMC 4'), (2, 'WMC 5');
      INSERT INTO course (id, class_id, subject, weights, curriculum_id, forecast_id) VALUES
        (1, 1, 'WMC', '{}', 2, NULL), (2, 2, 'WMC', '{}', 1, 1), (3, 3, 'WMC', '{}', 2, 2);
      INSERT INTO curriculum_block (id, curriculum_id, semester, position, title) VALUES
        (1, 1, 1, 0, 'JPA'), (2, 1, 2, 0, 'OAuth'), (3, 2, 1, 0, 'Kubernetes'), (4, 2, 1, 1, 'LLMs');
      INSERT INTO planned_setup (id, curriculum_id, kind, path, title, duration_min) VALUES
        (1, 1, 'page', 'a (MTST).md', NULL, 50), (2, 2, 'page', 'a (MTST).md', NULL, 100), (3, 2, 'page', 'b (HW).md', NULL, NULL),
        (4, 1, 'onlinetest', NULL, 'Quiz', NULL), (5, 2, 'onlinetest', NULL, 'quiz', NULL), (6, 2, 'onlinetest', NULL, 'Pods', NULL);
      INSERT INTO curriculum_item (id, block_id, position, kind, path, text, setup_id) VALUES
        (1, 1, 0, 'page', 'a (MTST).md', NULL, NULL), (2, 1, 1, 'text', NULL, 'Quiz', 4), (3, 3, 0, 'page', 'a (MTST).md', 'again', NULL),
        (4, 3, 1, 'text', NULL, 'quiz', 5), (5, 4, 0, 'page', 'b (HW).md', NULL, NULL), (6, 4, 1, 'text', NULL, 'Pods', 6), (7, 3, 2, 'page', 'p (PRES).md', NULL, NULL);
      INSERT INTO legal_competence (id, curriculum_id, position, name, semester) VALUES
        (100001, 1, 0, 'Verteilte Systeme', 1), (100002, 1, 1, 'Sichere Apps', 2), (100003, 2, 0, 'verteilte systeme', 1), (100004, 2, 1, 'Betrieb', NULL);
      INSERT INTO competence (id, curriculum_id, position, name, semester, legal_id) VALUES
        (1, 1, 0, 'REST', 1, 100001), (2, 1, 1, 'OIDC', 2, 100002), (3, 1, 2, 'Teamarbeit', NULL, NULL),
        (4, 2, 0, 'rest', 1, 100003), (5, 2, 1, 'Kubernetes', 1, 100004), (6, 2, 2, 'Teamarbeit', NULL, NULL);
      INSERT INTO competence_page (competence_id, curriculum_id, path) VALUES (1, 1, 'a (MTST).md'), (4, 2, 'a (MTST).md'), (5, 2, 'p (PRES).md');
      INSERT INTO competence_setup (competence_id, setup_id) VALUES (2, 4), (5, 5), (5, 6);
      INSERT INTO curriculum_test_slide (curriculum_id, path) VALUES (1, 'p (PRES).md'), (2, 'p (PRES).md'), (2, 'q (PRES).md');
      INSERT INTO forecast (id, curriculum_id, name) VALUES (1, 1, 'Plan'), (2, 2, 'plan'), (3, 2, 'Maier');
      INSERT INTO forecast_lesson (id, forecast_id, semester, position) VALUES (1, 1, 1, 0), (2, 2, 1, 0);
      INSERT INTO forecast_entry (id, lesson_id, position, path, text, item_id, setup_id) VALUES
        (1, 1, 0, 'a (MTST).md', NULL, 1, NULL), (2, 2, 0, NULL, 'quiz', 4, 5), (3, 2, 1, 'p (PRES).md', NULL, 7, NULL);
      INSERT INTO plan_entry (id, course_id, date, period, position, path, text, item_id, setup_id, awaits) VALUES
        (1, 3, '2026-09-14', 1, 0, 'p (PRES).md', NULL, 7, NULL, NULL), (2, 3, '2026-09-14', 1, 1, NULL, 'quiz', 4, 5, 'onlinetest');
      INSERT INTO course_done_earlier (id, course_id, path, setup_id, by, at) VALUES (1, 3, 'b (HW).md', NULL, 'gerald', 'x'), (2, 3, NULL, 6, 'gerald', 'x');
      UPDATE school_year SET closed_at = '2026-07-10T00:00:00Z' WHERE id = 1;`,
      {
        before: (rows) => ({
          items: rows("SELECT id, block_id, position, kind, path, setup_id FROM curriculum_item ORDER BY id"),
          competences: rows("SELECT id, description, semester, legal_id FROM competence ORDER BY id"),
          ticks: rows("SELECT competence_id, path FROM competence_page ORDER BY 1, 2"),
          entries: rows("SELECT id, lesson_id, position, path, item_id, setup_id FROM forecast_entry ORDER BY id"),
          plan: rows("SELECT id, course_id, date, period, position, path, item_id, setup_id, awaits FROM plan_entry ORDER BY id"),
          earlier: rows("SELECT * FROM course_done_earlier ORDER BY id"),
        }),
        after(rows, before) {
          assert.deepEqual(rows("SELECT id, name FROM curriculum"), [{ id: 1, name: "WMC" }]);
          assert.deepEqual(rows("SELECT id, curriculum_id, forecast_id FROM course ORDER BY id"), [
            { id: 1, curriculum_id: 1, forecast_id: null },
            { id: 2, curriculum_id: 1, forecast_id: 1 },
            { id: 3, curriculum_id: 1, forecast_id: 2 },
          ], "the courses follow, the one of the closed year too");
          assert.deepEqual(rows("SELECT id, curriculum_id, grade, semester, position, title FROM curriculum_block ORDER BY id"), [
            { id: 1, curriculum_id: 1, grade: 4, semester: 1, position: 0, title: "JPA" },
            { id: 2, curriculum_id: 1, grade: 4, semester: 2, position: 0, title: "OAuth" },
            { id: 3, curriculum_id: 1, grade: 5, semester: 1, position: 0, title: "Kubernetes" },
            { id: 4, curriculum_id: 1, grade: 5, semester: 1, position: 1, title: "LLMs" },
          ]);
          assert.deepEqual(rows("SELECT id, block_id, position, kind, path, setup_id FROM curriculum_item ORDER BY id"), before.items);
          assert.deepEqual(rows("SELECT id, description, semester, legal_id FROM competence ORDER BY id"), before.competences);
          assert.deepEqual(rows("SELECT competence_id, path FROM competence_page ORDER BY 1, 2"), before.ticks);
          assert.deepEqual(rows("SELECT DISTINCT curriculum_id FROM competence_page"), [{ curriculum_id: 1 }]);
          assert.deepEqual(rows("SELECT id, lesson_id, position, path, item_id, setup_id FROM forecast_entry ORDER BY id"), before.entries);
          assert.deepEqual(rows("SELECT id, course_id, date, period, position, path, item_id, setup_id, awaits FROM plan_entry ORDER BY id"), before.plan);
          assert.deepEqual(rows("SELECT * FROM course_done_earlier ORDER BY id"), before.earlier, "what a course did earlier stays");

          // The names that would be there twice: the higher grade says its grade.
          assert.deepEqual(rows("SELECT id, name, grade, taught_grade, taught_semester, position FROM legal_competence ORDER BY position"), [
            { id: 100001, name: "Verteilte Systeme", grade: 4, taught_grade: null, taught_semester: null, position: 0 },
            { id: 100002, name: "Sichere Apps", grade: 4, taught_grade: null, taught_semester: null, position: 1 },
            { id: 100003, name: "verteilte systeme (5)", grade: 5, taught_grade: null, taught_semester: null, position: 2 },
            { id: 100004, name: "Betrieb", grade: 5, taught_grade: null, taught_semester: null, position: 3 },
          ]);
          assert.deepEqual(rows("SELECT id, name, grade, position FROM competence ORDER BY position"), [
            { id: 1, name: "REST", grade: null, position: 0 },
            { id: 2, name: "OIDC", grade: null, position: 1 },
            { id: 4, name: "rest (5)", grade: null, position: 2 },
            { id: 5, name: "Kubernetes", grade: null, position: 3 },
            { id: 3, name: "Teamarbeit", grade: 4, position: 4 },
            { id: 6, name: "Teamarbeit (5)", grade: 5, position: 5 },
          ]);
          assert.deepEqual(rows("SELECT id, name, grade, curriculum_id FROM forecast ORDER BY id"), [
            { id: 1, name: "Plan", grade: 4, curriculum_id: 1 },
            { id: 2, name: "plan (5)", grade: 5, curriculum_id: 1 },
            { id: 3, name: "Maier", grade: 5, curriculum_id: 1 },
          ]);

          // One page's settings in both: those of the lower grade stand. An online test of the higher grade is renamed wherever it stands.
          assert.deepEqual(rows("SELECT id, curriculum_id, path, title, duration_min FROM planned_setup ORDER BY id"), [
            { id: 1, curriculum_id: 1, path: "a (MTST).md", title: null, duration_min: 50 },
            { id: 3, curriculum_id: 1, path: "b (HW).md", title: null, duration_min: null },
            { id: 4, curriculum_id: 1, path: null, title: "Quiz", duration_min: null },
            { id: 5, curriculum_id: 1, path: null, title: "quiz (5)", duration_min: null },
            { id: 6, curriculum_id: 1, path: null, title: "Pods", duration_min: null },
          ]);
          assert.deepEqual(rows("SELECT id, text FROM curriculum_item WHERE setup_id IS NOT NULL ORDER BY id"), [{ id: 2, text: "Quiz" }, { id: 4, text: "quiz (5)" }, { id: 6, text: "Pods" }]);
          assert.deepEqual(rows("SELECT text FROM forecast_entry WHERE id = 2"), [{ text: "quiz (5)" }]);
          assert.deepEqual(rows("SELECT text FROM plan_entry WHERE id = 2"), [{ text: "quiz (5)" }]);
          assert.deepEqual(rows("SELECT competence_id, setup_id FROM competence_setup ORDER BY 1, 2"), [{ competence_id: 2, setup_id: 4 }, { competence_id: 5, setup_id: 5 }, { competence_id: 5, setup_id: 6 }]);
          assert.deepEqual(rows("SELECT curriculum_id, path FROM curriculum_test_slide ORDER BY path"), [{ curriculum_id: 1, path: "p (PRES).md" }, { curriculum_id: 1, path: "q (PRES).md" }]);
        },
      }
    );
  });

  test("a single curriculum loses its digit, a name that is taken stays, and a name without a digit takes the grade of its classes", () => {
    migrated(
      `${school}
      INSERT INTO curriculum (id, name) VALUES (1, 'POSE 3'), (2, 'DDP'), (3, 'DDP 3'), (4, 'SYP'), (5, 'Mathe 10'), (6, 'NVS'), (7, 'INSY4'), (8, 'insy5');
      INSERT INTO course (id, class_id, subject, weights, curriculum_id) VALUES
        (1, 4, 'POSE', '{}', 1), (2, 3, 'SYP', '{}', 4), (3, 2, 'NVS', '{}', 6), (4, 3, 'NVS', '{}', 6), (5, 5, 'DDP', '{}', 2), (6, 5, 'SYP', '{}', 4);
      INSERT INTO curriculum_block (id, curriculum_id, semester, position, title) VALUES
        (1, 1, 1, 0, 'a'), (2, 2, 1, 0, 'b'), (3, 3, 1, 0, 'c'), (4, 4, 1, 0, 'd'), (5, 5, 1, 0, 'e'), (6, 6, 1, 0, 'f'), (7, 7, 1, 0, 'g'), (8, 8, 1, 0, 'h');
      INSERT INTO legal_competence (id, curriculum_id, position, name, semester) VALUES (100001, 4, 0, 'L', 1);
      INSERT INTO competence (id, curriculum_id, position, name, semester, legal_id) VALUES (1, 4, 0, 'with', 1, 100001), (2, 4, 1, 'without', 1, NULL);
      INSERT INTO forecast (id, curriculum_id, name) VALUES (1, 4, 'Plan');`,
      {
        after(rows, _before, db) {
          assert.deepEqual(rows("SELECT id, name FROM curriculum ORDER BY id"), [
            { id: 1, name: "POSE" },
            { id: 2, name: "DDP" },
            { id: 3, name: "DDP 3" },
            { id: 4, name: "SYP" },
            { id: 5, name: "Mathe 10" },
            { id: 6, name: "NVS" },
            { id: 7, name: "INSY" },
          ]);
          assert.deepEqual(rows("SELECT id, curriculum_id, grade FROM curriculum_block ORDER BY id"), [
            { id: 1, curriculum_id: 1, grade: 3 },
            // No digit and only a class without one: grade 1.
            { id: 2, curriculum_id: 2, grade: 1 },
            { id: 3, curriculum_id: 3, grade: 3 },
            // No digit: the grade of its classes, the one without a digit aside.
            { id: 4, curriculum_id: 4, grade: 5 },
            { id: 5, curriculum_id: 5, grade: 1 },
            // The classes do not agree.
            { id: 6, curriculum_id: 6, grade: 1 },
            { id: 7, curriculum_id: 7, grade: 4 },
            { id: 8, curriculum_id: 7, grade: 5 },
          ]);
          assert.deepEqual(rows("SELECT id, grade FROM competence ORDER BY id"), [{ id: 1, grade: null }, { id: 2, grade: 5 }]);
          assert.deepEqual(rows("SELECT grade FROM legal_competence"), [{ grade: 5 }]);
          assert.deepEqual(rows("SELECT grade FROM forecast"), [{ grade: 5 }]);

          // No row without its grade from here on.
          assert.throws(() => db.exec("INSERT INTO curriculum_block (curriculum_id, semester, position, title) VALUES (1, 1, 1, 'x')"), /block without a grade/);
          assert.throws(() => db.exec("UPDATE curriculum_block SET grade = NULL WHERE id = 1"), /block without a grade/);
          assert.throws(() => db.exec("INSERT INTO legal_competence (curriculum_id, position, name) VALUES (1, 0, 'x')"), /legal competence without a grade/);
          assert.throws(() => db.exec("INSERT INTO forecast (curriculum_id, name) VALUES (1, 'x')"), /lesson plan without a grade/);
          assert.throws(() => db.exec("INSERT INTO competence (curriculum_id, position, name) VALUES (1, 0, 'x')"), /competence without a grade/);
          assert.throws(() => db.exec("UPDATE competence SET grade = NULL WHERE id = 2"), /competence without a grade/);
          // A legal competence that goes leaves the grade it was taught in.
          db.exec("UPDATE legal_competence SET taught_grade = 4 WHERE id = 100001; DELETE FROM legal_competence WHERE id = 100001");
          assert.deepEqual(rows("SELECT id, legal_id, grade FROM competence ORDER BY id"), [{ id: 1, legal_id: null, grade: 4 }, { id: 2, legal_id: null, grade: 5 }]);
        },
      }
    );
  });

  test("what a course takes in is fixed in a closed year, goes with its block and is cleared with another curriculum", () => {
    migrated(
      `${school}
      INSERT INTO curriculum (id, name) VALUES (1, 'WMC'), (2, 'POSE');
      INSERT INTO course (id, class_id, subject, weights, curriculum_id) VALUES (1, 1, 'WMC', '{}', 1), (2, 3, 'WMC', '{}', 1);
      INSERT INTO curriculum_block (id, curriculum_id, semester, position, title) VALUES (1, 1, 1, 0, 'Kubernetes'), (2, 1, 1, 1, 'LLMs');`,
      {
        after(rows, _before, db) {
          db.exec("INSERT INTO course_block (course_id, block_id, by, at) VALUES (1, 1, 'gerald', 'x'), (1, 2, 'gerald', 'x'), (2, 1, 'gerald', 'x'), (2, 2, 'gerald', 'x')");
          db.exec("UPDATE school_year SET closed_at = '2026-07-10T00:00:00Z' WHERE id = 1");
          assert.throws(() => db.exec("INSERT INTO course_block (course_id, block_id, at) VALUES (1, 1, 'y')"), /school year closed|UNIQUE/);
          assert.throws(() => db.exec("DELETE FROM course_block WHERE course_id = 1 AND block_id = 1"), /school year closed/);
          assert.throws(() => db.exec("UPDATE course_block SET by = 'x' WHERE course_id = 1"), /school year closed/);
          db.exec("DELETE FROM curriculum_block WHERE id = 2");
          assert.deepEqual(rows("SELECT course_id, block_id FROM course_block ORDER BY 1, 2"), [{ course_id: 1, block_id: 1 }, { course_id: 2, block_id: 1 }], "a block that goes takes its rows, a closed year's too");
          db.exec("UPDATE course SET curriculum_id = 2 WHERE id = 2");
          assert.deepEqual(rows("SELECT course_id, block_id FROM course_block ORDER BY 1, 2"), [{ course_id: 1, block_id: 1 }]);
        },
      }
    );
  });
});

// ------------------------------------------------- the subject over its grades

const [first] = mondays;
const morning = at(first);
const page = (file) => ({ kind: "page", path: file });
const k8s = {
  pods: "TOPICS/WMC 4/(02) Kubernetes/(01) Pods (PRES).md",
  deployments: "TOPICS/WMC 4/(02) Kubernetes/(02) Deployments (HW).md",
  helm: "TOPICS/WMC 4/(02) Kubernetes/(04) Helm (PRES).md",
  jpa: "TOPICS/WMC 4/(01) JPA/(01) Entities (PRES).md",
};
const keyOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.key ?? error.message;
  }
  return null;
};

describe("one curriculum over the grades of its subject", () => {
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

  /**
   * `WMC` of `5AHIF` (`plannedSchool`): the grade 5 block `Architecture` (ACID,
   * CQRS, the homework CDI), and in grade 4 `JPA` in the first semester and
   * `Kubernetes` (Pods, the homework Deployments, Helm) in the second. The
   * regulation names `Persistence` for grade 4 and `Distributed systems`,
   * `Security` for grade 5; `c` are the competences `4.1.1`, `5.1.1`, `5.1.2`
   * and `5.1.3`, the last ticked on the pages of `Kubernetes`. `courseOf`
   * gives another class a course that uses the curriculum.
   */
  function subject({ lessons = [] } = {}) {
    const made = plannedSchool(db, { items: [page(pages.acid), page(pages.cqrs), page(pages.homework)], lessons });
    const id = made.curriculum.id;
    const add = (grade, semester, title, items) => {
      const block = addBlock(db, id, { grade, semester, title }).blocks.find((each) => each.title === title);
      addItems(db, block.id, { items });
      return block;
    };
    const kubernetes = add(4, 2, "Kubernetes", [page(k8s.pods), page(k8s.deployments), page(k8s.helm)]);
    const jpa = add(4, 1, "JPA", [page(k8s.jpa)]);
    const l = {
      persistence: addLegalCompetence(db, id, { grade: 4, name: "Persistence" }),
      distributed: addLegalCompetence(db, id, { grade: 5, name: "Distributed systems" }),
      security: addLegalCompetence(db, id, { grade: 5, name: "Security", semester: 2 }),
    };
    const c = {
      jpa: addCompetence(db, id, { name: "Map entities", legalId: l.persistence }),
      acid: addCompetence(db, id, { name: "Explain ACID", legalId: l.distributed }),
      cqrs: addCompetence(db, id, { name: "Design CQRS", legalId: l.distributed }),
      k8s: addCompetence(db, id, { name: "Run on Kubernetes", legalId: l.distributed }),
    };
    const tick = (file, competenceId) => setTick(db, id, { path: file, competenceId, ticked: true });
    tick(k8s.pods, c.k8s);
    tick(k8s.helm, c.k8s);
    tick(pages.acid, c.acid);
    tick(k8s.jpa, c.jpa);
    const courseOf = (className, year = made.year) => {
      const created = createCourse(db, createClass(db, year.id, { name: className }).id, { subject: "WMC" });
      updateCourse(db, created.id, { curriculumId: id });
      return () => getCourse(db, created.id);
    };
    const labels = () => Object.fromEntries(competencesOf(db, id).map((each) => [each.id, each]));
    const outline = (curriculum = getCurriculum(db, id)) => curriculum.blocks.map((block) => `${block.grade}.${block.semester} ${block.title}`);
    return { ...made, id, kubernetes, jpa, l, c, tick, courseOf, labels, outline };
  }

  describe("blocks by grade", () => {
    test("each block is listed under its grade and semester; a block without a grade is refused, added or written as a whole", () => {
      const made = subject();
      assert.deepEqual(made.outline(), ["4.1 JPA", "4.2 Kubernetes", "5.1 Architecture"]);
      assert.deepEqual(getCurriculum(db, made.id).grades, [4, 5]);
      assert.deepEqual(listCurricula(db).find((each) => each.id === made.id).grades, [4, 5]);
      for (const grade of [undefined, null, 0, 10, "4", 4.5]) assert.equal(keyOf(() => addBlock(db, made.id, { grade, semester: 1, title: "x" })), "exam.errors.curriculum.grade", String(grade));
      const whole = { curriculumId: made.id, name: "WMC", blocks: [{ semester: 1, title: "No grade", items: [] }] };
      assert.equal(keyOf(() => setCurriculum(db, whole)), "exam.errors.curriculum.grade");
      assert.deepEqual(made.outline(), ["4.1 JPA", "4.2 Kubernetes", "5.1 Architecture"], "nothing is written");
      // A grade may hold nothing: grade 2 and 9 beside 4 and 5.
      addBlock(db, made.id, { grade: 9, semester: 2, title: "Matura" });
      addBlock(db, made.id, { grade: 2, semester: 1, title: "Basics" });
      assert.deepEqual(made.outline(), ["2.1 Basics", "4.1 JPA", "4.2 Kubernetes", "5.1 Architecture", "9.2 Matura"]);
    });

    test("a block moved to another grade holds its items and ticks, and the lesson plans and lesson logs that name its items still name them", () => {
      const made = subject();
      const pods = getCurriculum(db, made.id).blocks.find((block) => block.id === made.kubernetes.id).items[0];
      setForecast(db, { forecastId: made.lp }, { firstSemester: [{ entries: [{ itemId: pods.id }] }], secondSemester: [] });
      const logged = addEntry(db, made.course(), periods, { date: first, period: 4, itemId: pods.id });
      const moved = moveBlock(db, made.kubernetes.id, { grade: 5, semester: 1, position: 0 });
      assert.deepEqual(made.outline(moved), ["4.1 JPA", "5.1 Kubernetes", "5.1 Architecture"]);
      const block = moved.blocks.find((each) => each.id === made.kubernetes.id);
      assert.deepEqual(block.items.map((item) => [item.id, item.path, item.competences]), [[pods.id, k8s.pods, [made.c.k8s]], [pods.id + 1, k8s.deployments, []], [pods.id + 2, k8s.helm, [made.c.k8s]]]);
      assert.equal(getForecast(db, made.lp).semesters[0].lessons[0].entries[0].itemId, pods.id);
      assert.equal(db.prepare("SELECT item_id FROM plan_entry WHERE id = ?").get(logged.id).item_id, pods.id);
      // Back by position alone within its semester, and to grade 4 again: the places it left close up.
      moveBlock(db, made.kubernetes.id, { position: 1 });
      assert.deepEqual(made.outline(), ["4.1 JPA", "5.1 Architecture", "5.1 Kubernetes"]);
      moveBlock(db, made.kubernetes.id, { grade: 4, semester: 1, position: 0 });
      assert.deepEqual(made.outline(), ["4.1 Kubernetes", "4.1 JPA", "5.1 Architecture"]);
      assert.deepEqual(db.prepare("SELECT grade, semester, position FROM curriculum_block WHERE curriculum_id = ? ORDER BY grade, semester, position").all(made.id).map((row) => Object.values(row).join("")), ["410", "411", "510"]);
    });

    test("written as a whole, a block keeps its id under its title, so a course keeps what it took in; one left out goes", () => {
      const made = subject();
      setCourseBlocks(db, made.course(), { takeIn: [made.kubernetes.id] }, { username: "amaier", at: morning });
      const written = setCurriculum(db, {
        curriculumId: made.id,
        name: "WMC",
        blocks: [
          { grade: 5, semester: 1, title: "Architecture", items: [page(pages.acid)] },
          { grade: 4, semester: 1, title: "kubernetes", items: [page(k8s.pods)] },
          { grade: 3, semester: 2, title: "New", items: [] },
        ],
      });
      assert.deepEqual(made.outline(written), ["3.2 New", "4.1 kubernetes", "5.1 Architecture"]);
      assert.equal(written.blocks[1].id, made.kubernetes.id);
      assert.deepEqual(takenInOf(db, made.course()).map((each) => [each.blockId, each.grade, each.title, each.by]), [[made.kubernetes.id, 4, "kubernetes", "amaier"]]);
      assert.equal(db.prepare("SELECT 1 FROM curriculum_block WHERE id = ?").get(made.jpa.id), undefined);
    });
  });

  describe("the grade a competence is taught in", () => {
    test("a competence follows its legal competence; assigned to another grade it is brought forward or moved back, and its label stays", () => {
      const made = subject();
      const view = (id) => (({ label, grade, taughtGrade, requiredGrade, shift }) => [label, grade, taughtGrade, requiredGrade, shift])(made.labels()[id]);
      assert.deepEqual(legalCompetencesOf(db, made.id).map((each) => [each.number, each.grade, each.semester, each.taughtGrade, each.taughtSemester]), [["4.1", 4, 1, null, null], ["5.1", 5, 1, null, null], ["5.2", 5, 2, null, null]]);
      assert.deepEqual(view(made.c.k8s), ["5.1.3", null, 5, 5, null]);
      updateCompetence(db, made.c.k8s, { grade: 4 });
      assert.deepEqual(view(made.c.k8s), ["5.1.3", 4, 4, 5, "forward"]);
      updateCompetence(db, made.c.jpa, { grade: 5 });
      assert.deepEqual(view(made.c.jpa), ["4.1.1", 5, 5, 4, "back"]);
      // Assigned to the grade its legal competence is taught in, it follows again; null takes the assignment back.
      updateCompetence(db, made.c.jpa, { grade: 4 });
      assert.deepEqual(view(made.c.jpa), ["4.1.1", null, 4, 4, null]);
      updateCompetence(db, made.c.k8s, { grade: null });
      assert.deepEqual(view(made.c.k8s), ["5.1.3", null, 5, 5, null]);
      assert.equal(keyOf(() => updateCompetence(db, made.c.k8s, { grade: 10 })), "exam.errors.curriculum.grade");
    });

    test("a legal competence assigned to another grade takes its competences along, but not one with a grade of its own; taken back they follow the regulation", () => {
      const made = subject();
      updateCompetence(db, made.c.cqrs, { grade: 3 });
      updateLegalCompetence(db, made.l.distributed, { taughtGrade: 4, taughtSemester: 2 });
      const legal = () => legalCompetencesOf(db, made.id).find((each) => each.id === made.l.distributed);
      assert.deepEqual([legal().number, legal().grade, legal().semester, legal().taughtGrade, legal().taughtSemester], ["5.1", 5, 1, 4, 2]);
      const taught = () => [made.c.acid, made.c.cqrs, made.c.k8s].map((id) => [made.labels()[id].label, made.labels()[id].taughtGrade, made.labels()[id].shift]);
      assert.deepEqual(taught(), [["5.1.1", 4, "forward"], ["5.1.2", 3, "forward"], ["5.1.3", 4, "forward"]]);
      // Where the regulation names it is no assignment.
      updateLegalCompetence(db, made.l.distributed, { taughtGrade: 5, taughtSemester: 1 });
      assert.deepEqual([legal().taughtGrade, legal().taughtSemester], [null, null]);
      assert.deepEqual(taught(), [["5.1.1", 5, null], ["5.1.2", 3, "forward"], ["5.1.3", 5, null]]);
      // The same grade in the other semester is one.
      updateLegalCompetence(db, made.l.distributed, { taughtGrade: 5, taughtSemester: 2 });
      assert.deepEqual([legal().taughtGrade, legal().taughtSemester], [5, 2]);
      updateLegalCompetence(db, made.l.distributed, { taughtGrade: null });
      assert.deepEqual([legal().taughtGrade, legal().taughtSemester], [null, null]);
    });

    test("the regulation's grade is needed, and a competence without a legal competence needs one; a legal competence that goes leaves its grade", () => {
      const made = subject();
      assert.equal(keyOf(() => addLegalCompetence(db, made.id, { name: "No grade" })), "exam.errors.legalCompetences.gradeNeeded");
      assert.equal(keyOf(() => addCompetence(db, made.id, { name: "Free" })), "exam.errors.competences.gradeNeeded");
      const free = addCompetence(db, made.id, { name: "Teamwork", grade: 4 });
      assert.deepEqual([made.labels()[free].label, made.labels()[free].taughtGrade, made.labels()[free].requiredGrade, made.labels()[free].shift], ["4.–.1", 4, null, null]);
      assert.equal(keyOf(() => updateCompetence(db, free, { grade: null })), "exam.errors.competences.gradeNeeded");
      updateLegalCompetence(db, made.l.distributed, { taughtGrade: 4 });
      removeLegalCompetence(db, made.l.distributed);
      assert.deepEqual([made.c.acid, made.c.cqrs, made.c.k8s].map((id) => [made.labels()[id].label, made.labels()[id].grade]), [["4.–.1", 4], ["4.–.2", 4], ["4.–.3", 4]], "they stay in the grade they were taught in");
      assert.deepEqual(legalCompetencesOf(db, made.id).map((each) => each.number), ["4.1", "5.1"], "numbered within their grade");
    });

    test("at most 24 legal competences in a grade of the regulation, and 24 competences taught in a grade, each grade for itself", () => {
      const made = subject();
      const more = (grade, count) => Array.from({ length: count }, (_, index) => ({ name: `L${grade}-${index}`, grade }));
      const kept = legalCompetencesOf(db, made.id).map(({ id, name }) => ({ id, name }));
      setLegalCompetences(db, made.id, [...kept, ...more(4, 23), ...more(5, 22), ...more(1, 24)]);
      assert.deepEqual([1, 4, 5].map((grade) => legalCompetencesOf(db, made.id).filter((each) => each.grade === grade).length), [24, 24, 24]);
      assert.equal(legalCompetencesOf(db, made.id).at(-1).number, "5.24");
      assert.equal(keyOf(() => addLegalCompetence(db, made.id, { name: "One more", grade: 4 })), "exam.errors.legalCompetences.limit");
      assert.ok(addLegalCompetence(db, made.id, { name: "Another grade", grade: 2 }));
      // Competences count where they are taught: 24 in grade 5, then one more only in another grade.
      const fill = competencesOf(db, made.id).map(({ id, name }) => ({ id, name }));
      setCompetences(db, made.id, [...fill, ...Array.from({ length: 21 }, (_, index) => ({ name: `C${index}`, legalId: made.l.distributed }))]);
      assert.equal(competencesOf(db, made.id).filter((each) => each.taughtGrade === 5).length, 24);
      assert.equal(keyOf(() => addCompetence(db, made.id, { name: "Too many", legalId: made.l.distributed })), "exam.errors.competences.limit");
      assert.equal(keyOf(() => updateCompetence(db, made.c.jpa, { grade: 5 })), "exam.errors.competences.limit");
      const elsewhere = addCompetence(db, made.id, { name: "Brought forward", legalId: made.l.distributed, grade: 4 });
      assert.deepEqual([made.labels()[elsewhere].label, made.labels()[elsewhere].taughtGrade], ["5.1.25", 4]);
    });
  });

  describe("the first page tells where the school departs from the regulation", () => {
    test("brought forward, nothing carries it, carried only by another grade's block, and a legal competence without a competence", () => {
      const made = subject();
      const read = () => subjectOf(db, made.id);
      const toldOf = (grade) => read().told.find((each) => each.grade === grade);
      const legalOf = (grade, id) => toldOf(grade).legal.find((each) => each.id === id);
      assert.deepEqual(read().grades, [4, 5]);
      assert.deepEqual(read().blocks.map((block) => [block.grade, block.semester, block.title, block.items]), [[4, 1, "JPA", 1], [4, 2, "Kubernetes", 3], [5, 1, "Architecture", 3]]);
      assert.equal(read().blocks.some((block) => Array.isArray(block.items)), false, "the blocks by title alone");
      // 5.1.3 is taught in grade 5 by the regulation and ticked on pages of the grade 4 block alone.
      assert.deepEqual(legalOf(5, made.l.distributed), {
        id: made.l.distributed,
        here: [made.c.acid, made.c.cqrs, made.c.k8s],
        forward: [],
        back: [],
        none: false,
        uncarried: [made.c.cqrs],
        elsewhere: [{ id: made.c.k8s, block: { id: made.kubernetes.id, title: "Kubernetes", grade: 4 } }],
      });
      assert.deepEqual(legalOf(5, made.l.security), { id: made.l.security, here: [], forward: [], back: [], none: true, uncarried: [], elsewhere: [] });
      assert.deepEqual([toldOf(4).fromOther, toldOf(5).fromOther], [[], []]);
      // Assigned to grade 4: grade 5 tells that it is taught in grade 4, grade 4 lists it as required in grade 5.
      updateCompetence(db, made.c.k8s, { grade: 4 });
      const forward = legalOf(5, made.l.distributed);
      assert.deepEqual([forward.here, forward.forward, forward.elsewhere], [[made.c.acid, made.c.cqrs], [{ id: made.c.k8s, grade: 4 }], []]);
      assert.deepEqual(toldOf(4).fromOther, [{ id: made.c.k8s, grade: 5 }]);
      updateCompetence(db, made.c.jpa, { grade: 5 });
      assert.deepEqual(legalOf(4, made.l.persistence).back, [{ id: made.c.jpa, grade: 5 }]);
      assert.deepEqual(legalOf(4, made.l.persistence).elsewhere, [{ id: made.c.jpa, block: { id: made.jpa.id, title: "JPA", grade: 4 } }]);
      // Nothing of it is stored.
      assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE '%told%' OR name LIKE '%shift%'").all(), []);
    });

    test("a new subject holds nothing, and its courses are named with their grade", () => {
      const made = subject();
      const empty = createCurriculum(db, { name: "POSE" });
      assert.deepEqual((({ grades, legalCompetences, competences, blocks, told }) => [grades, legalCompetences, competences, blocks, told])(subjectOf(db, empty.id)), [[], [], [], [], []]);
      made.courseOf("4ahif");
      made.courseOf("kolleg-a");
      assert.deepEqual(subjectOf(db, made.id).courses.map((course) => [course.className, course.grade]), [["4ahif", 4], ["5ahif", 5], ["kolleg-a", null]]);
    });
  });

  describe("the page of one grade", () => {
    test("grade 4 shows its blocks, its lesson plans and the competences taught in it, and none of grade 5", () => {
      const made = subject();
      updateCompetence(db, made.c.k8s, { grade: 4 });
      createForecast(db, made.id, { name: "WMC 4", grade: 4 });
      const four = getCurriculum(db, made.id, null, { grade: 4 });
      assert.deepEqual([four.grade, four.grades, made.outline(four), four.forecasts.map((each) => [each.name, each.grade])], [4, [4, 5], ["4.1 JPA", "4.2 Kubernetes"], [["WMC 4", 4]]]);
      assert.deepEqual(four.competences.map((each) => [each.label, each.taughtGrade, each.shift]), [["4.1.1", 4, null], ["5.1.3", 4, "forward"]]);
      assert.deepEqual(four.legalCompetences.map((each) => each.number), ["4.1", "5.1"]);
      const five = getCurriculum(db, made.id, null, { grade: 5 });
      assert.deepEqual([made.outline(five), five.forecasts.map((each) => each.name), five.competences.map((each) => each.label)], [["5.1 Architecture"], ["WMC 5"], ["5.1.1", "5.1.2"]]);
      assert.equal(keyOf(() => getCurriculum(db, made.id, null, { grade: 0 })), "exam.errors.curriculum.grade");
    });

    test("a competence of another grade ticked here has its column, told by the grade it is taught in", () => {
      const made = subject();
      const four = getCurriculum(db, made.id, null, { grade: 4 });
      assert.deepEqual(four.competences.map((each) => [each.label, each.taughtGrade]), [["4.1.1", 4], ["5.1.3", 5]]);
      assert.deepEqual(four.blocks[1].items.map((item) => item.competences), [[made.c.k8s], [], [made.c.k8s]]);
    });
  });

  describe("a course works on the grade of its class", () => {
    test("the grade is the leading digit of the class's name, read at each request and stored nowhere", () => {
      assert.deepEqual(["5ahif", "4BHIF", "1a", "9x", "kolleg-a", "0ahif", "AHIF5", "", "10a"].map(gradeOfClass), [5, 4, 1, 9, null, null, null, null, 1]);
      const made = subject();
      const four = made.courseOf("4ahif");
      assert.deepEqual([made.course().grade, four().grade, made.courseOf("kolleg-a")().grade], [5, 4, null]);
      renameClass(db, four().classId, { name: "5chif" });
      assert.equal(four().grade, 5, "from the next reading on");
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('course') WHERE name = 'grade'").get().n + db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('class') WHERE name = 'grade'").get().n, 0);
    });

    test("a course of grade 4 is shown the blocks of grade 4 and owes what is taught there; one without a grade the whole curriculum", () => {
      const made = subject();
      const four = made.courseOf("4ahif");
      const whole = made.courseOf("kolleg-a");
      const blocksOf = (course) => [...courseScope(db, course).blockIds].sort((a, b) => a - b);
      assert.deepEqual([blocksOf(four()), blocksOf(made.course()), blocksOf(whole())], [[made.kubernetes.id, made.jpa.id], [made.block.id], [made.block.id, made.kubernetes.id, made.jpa.id]]);
      assert.deepEqual([courseScope(db, four()).whole, courseScope(db, whole()).whole], [false, true]);
      const owes = (course) => [...owed(db, course)].sort((a, b) => a - b);
      assert.deepEqual([owes(four()), owes(made.course()), owes(whole())], [[made.c.jpa], [made.c.acid, made.c.cqrs, made.c.k8s], [made.c.jpa, made.c.acid, made.c.cqrs, made.c.k8s]]);
      // Brought forward: grade 4 owes it, grade 5 does not.
      updateCompetence(db, made.c.k8s, { grade: 4 });
      assert.deepEqual([owes(four()), owes(made.course())], [[made.c.jpa, made.c.k8s], [made.c.acid, made.c.cqrs]]);
      // The lesson plans to choose from are those of the course's grade.
      const plan4 = createForecast(db, made.id, { name: "WMC 4", grade: 4 });
      assert.deepEqual([four().curriculum.forecasts, made.course().curriculum.forecasts.map((each) => each.name), whole().curriculum.forecasts.map((each) => each.name)], [[{ id: plan4.id, name: "WMC 4", grade: 4 }], ["WMC 5"], ["WMC 4", "WMC 5"]]);
    });

    test("the gradebook tells nothing as open for a competence of another grade, and the coverage of what the course owes", () => {
      const made = subject();
      const four = made.courseOf("4ahif");
      const told = (course) => missingAndCoverage(db, course.id);
      assert.deepEqual(told(made.course()).missing.notAssessed, [made.c.acid, made.c.cqrs, made.c.k8s]);
      assert.deepEqual(told(made.course()).legalCoverage.course.map((each) => [each.id, each.state]), [[made.l.distributed, "none"], [made.l.security, "empty"]]);
      assert.deepEqual([told(four()).missing.notAssessed, told(four()).legalCoverage.course.map((each) => [each.id, each.state])], [[made.c.jpa], [[made.l.persistence, "none"]]]);
      updateCompetence(db, made.c.k8s, { grade: 4 });
      assert.deepEqual([told(made.course()).missing.notAssessed, told(four()).missing.notAssessed], [[made.c.acid, made.c.cqrs], [made.c.jpa, made.c.k8s]]);
      // A column of grade 5 that names it all the same tells nothing as open; once it holds a result, the competence is assessed.
      const column = createColumn(db, made.course().id, { kind: "homework", name: "K8s", date: first, competences: [made.c.k8s] });
      assert.deepEqual(told(made.course()).missing.notAssessed, [made.c.acid, made.c.cqrs]);
      assert.deepEqual(told(made.course()).legalCoverage.course.find((each) => each.id === made.l.distributed).assessed, []);
      setResult(db, column.id, "if150001", { percent: 80 });
      assert.deepEqual(told(made.course()).missing.notAssessed, [made.c.acid, made.c.cqrs]);
      assert.deepEqual(told(made.course()).legalCoverage.course.find((each) => each.id === made.l.distributed).assessed, [made.c.k8s]);
    });
  });

  describe("a course takes in blocks of another grade", () => {
    test("Kubernetes in grade 5 this year: shown with the blocks of grade 5, owed, for this course alone; given back, with Undo", () => {
      const made = subject();
      const other = made.courseOf("5bhif");
      const taken = setCourseBlocks(db, made.course(), { takeIn: [made.kubernetes.id] }, { username: "amaier", at: morning });
      assert.deepEqual(taken, [{ blockId: made.kubernetes.id, grade: 4, semester: 2, title: "Kubernetes", by: "amaier", at: morning }]);
      assert.deepEqual([made.plan().grade, made.plan().takenIn], [5, taken], "the lesson log names it");
      const scope = courseScope(db, made.course());
      assert.deepEqual([[...scope.blockIds].sort((a, b) => a - b), [...scope.takenIn], [...scope.takenPaths].sort()], [[made.block.id, made.kubernetes.id], [made.kubernetes.id], [k8s.pods, k8s.deployments, k8s.helm].sort()]);
      assert.deepEqual([...owed(db, made.course())].sort((a, b) => a - b), [made.c.acid, made.c.cqrs, made.c.k8s]);
      // Owed by the tick on the block taken in, also once it is taught in grade 4.
      updateCompetence(db, made.c.k8s, { grade: 4 });
      assert.deepEqual([[...owed(db, made.course())].includes(made.c.k8s), [...owed(db, other())].includes(made.c.k8s)], [true, false]);
      assert.deepEqual([takenInOf(db, other()), [...courseScope(db, other()).blockIds]], [[], [made.block.id]], "5BHIF takes in nothing");
      assert.deepEqual(getCurriculum(db, made.id).blocks.map((block) => [block.title, block.grade]), [["JPA", 4], ["Kubernetes", 4], ["Architecture", 5]], "the curriculum is as it was");
      // Done earlier works for a block taken in as for any block the course is shown, and not before.
      assert.equal(keyOf(() => setDoneEarlier(db, other(), { blockId: made.kubernetes.id, done: true }, { username: "amaier" })), "exam.errors.doneEarlier.noBlock");
      assert.deepEqual(setDoneEarlier(db, made.course(), { items: [{ path: k8s.helm }], done: true }, { username: "amaier" }).pages, [k8s.helm]);
      // Given back: the entries of the lesson log stay; Undo takes it in again.
      const logged = addEntry(db, made.course(), periods, { date: first, period: 4, path: k8s.pods });
      const { answer, restore } = withCourseBlocksChange(db, made.course().id, () => setCourseBlocks(db, made.course(), { giveBack: [made.kubernetes.id] }));
      assert.deepEqual([answer, takenInOf(db, made.course())], [[], []]);
      assert.ok(db.prepare("SELECT 1 FROM plan_entry WHERE id = ?").get(logged.id));
      restore();
      assert.deepEqual(takenInOf(db, made.course()), taken);
      assert.equal(withCourseBlocksChange(db, made.course().id, () => setCourseBlocks(db, made.course(), { takeIn: [made.kubernetes.id] })).restore, null, "taken in twice changes nothing");
    });

    test("refused: a block of the course's own grade, of another curriculum, an unknown one, nothing named, a course without a grade or a curriculum, a closed year", () => {
      const made = subject();
      const take = (course, input) => keyOf(() => setCourseBlocks(db, course, input));
      const foreign = addBlock(db, createCurriculum(db, { name: "POSE" }).id, { grade: 4, semester: 1, title: "X" }).blocks[0];
      assert.equal(take(made.course(), { takeIn: [made.block.id] }), "exam.errors.courseBlocks.ownGrade");
      assert.equal(take(made.course(), { takeIn: [foreign.id] }), "exam.errors.courseBlocks.noBlock");
      assert.equal(take(made.course(), { takeIn: [made.kubernetes.id, 9999] }), "exam.errors.courseBlocks.noBlock");
      assert.equal(take(made.course(), {}), "exam.errors.courseBlocks.what");
      assert.equal(take(made.course(), { takeIn: [made.jpa.id], giveBack: [made.jpa.id] }), "exam.errors.courseBlocks.what");
      assert.equal(take(made.courseOf("kolleg-a")(), { takeIn: [made.kubernetes.id] }), "exam.errors.courseBlocks.noGrade");
      const bare = createCourse(db, made.klass.id, { subject: "POSE" });
      assert.equal(take(getCourse(db, bare.id), { takeIn: [made.kubernetes.id] }), "exam.errors.courseBlocks.noCurriculum");
      assert.deepEqual(takenInOf(db, made.course()), [], "all or nothing");
    });

    test("what a course takes in is cleared with another curriculum, fixed in a closed year, and comes back with a block that Undo puts back", () => {
      const made = subject();
      const other = made.courseOf("5bhif");
      for (const course of [made.course(), other()]) setCourseBlocks(db, course, { takeIn: [made.kubernetes.id, made.jpa.id] }, { username: "amaier", at: morning });
      // Removing a block takes it from the courses; Undo puts both back, and leaves the other block's rows alone.
      const { restore } = withCurriculumChange(db, made.id, () => removeBlock(db, made.kubernetes.id));
      assert.deepEqual(takenInOf(db, made.course()).map((each) => each.title), ["JPA"]);
      restore();
      assert.deepEqual([takenInOf(db, made.course()), takenInOf(db, other())].map((list) => list.map((each) => [each.title, each.by, each.at])), [[["JPA", "amaier", morning], ["Kubernetes", "amaier", morning]], [["JPA", "amaier", morning], ["Kubernetes", "amaier", morning]]]);
      // A block moved into the course's own grade is one of its own.
      moveBlock(db, made.jpa.id, { grade: 5 });
      assert.deepEqual(takenInOf(db, made.course()).map((each) => each.title), ["Kubernetes"]);
      // Another curriculum: what was taken in of the old one says nothing of it.
      updateCourse(db, other().id, { curriculumId: createCurriculum(db, { name: "POSE" }).id });
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM course_block WHERE course_id = ?").get(other().id).n, 0);
      // A closed year.
      const next = createYear(db, { name: "2037/38", startsOn: "2037-09-14", summerStartsOn: "2038-02-22", endsOn: "2038-07-09" });
      setCurrentYear(db, next.id);
      closeYear(db, made.year.id, "2037-08-01T08:00:00.000Z");
      assert.equal(keyOf(() => setCourseBlocks(db, made.course(), { giveBack: [made.kubernetes.id] })), "exam.errors.years.closed");
      assert.deepEqual(takenInOf(db, made.course()).map((each) => each.title), ["Kubernetes"]);
    });
  });

  describe("lesson plans by grade", () => {
    test("a lesson plan belongs to a grade: given on creating, kept by a copy, listed, and changeable only while no course uses it", () => {
      const made = subject();
      assert.equal(keyOf(() => createForecast(db, made.id, { name: "No grade" })), "exam.errors.forecast.grade");
      assert.equal(keyOf(() => setForecast(db, { curriculumId: made.id, name: "No grade" }, { firstSemester: [], secondSemester: [] })), "exam.errors.forecast.grade");
      const four = createForecast(db, made.id, { name: "WMC 4", grade: 4 });
      const copy = copyForecast(db, four.id, { name: "WMC 4 – Maier" });
      assert.deepEqual([four.grade, copy.grade], [4, 4]);
      assert.deepEqual(listForecasts(db, made.id).map((each) => [each.name, each.grade]), [["WMC 4", 4], ["WMC 4 – Maier", 4], ["WMC 5", 5]]);
      assert.equal(updateForecast(db, copy.id, { grade: 3 }).grade, 3);
      assert.equal(setForecast(db, { forecastId: copy.id, grade: 4 }, { firstSemester: [], secondSemester: [] }).grade, 4);
      // WMC 5 is used by 5AHIF.
      assert.equal(keyOf(() => updateForecast(db, made.lp, { grade: 4 })), "exam.errors.forecast.gradeInUse");
      assert.equal(keyOf(() => setForecast(db, { forecastId: made.lp, grade: 4 }, { firstSemester: [], secondSemester: [] })), "exam.errors.forecast.gradeInUse");
      assert.equal(setForecast(db, { forecastId: made.lp, grade: 5 }, { firstSemester: [], secondSemester: [] }).grade, 5, "its own grade is no change");
      assert.equal(getForecast(db, made.lp).grade, 5);
    });

    test("a course chooses among the lesson plans of its grade: one of another grade is refused, a course without a grade takes any", () => {
      const made = subject();
      const four = createForecast(db, made.id, { name: "WMC 4", grade: 4 });
      assert.equal(keyOf(() => updateCourse(db, made.course().id, { forecastId: four.id })), "exam.errors.forecast.otherGrade");
      assert.equal(made.course().forecast.id, made.lp);
      const fourth = made.courseOf("4ahif");
      assert.deepEqual(updateCourse(db, fourth().id, { forecastId: four.id }).forecast, { id: four.id, name: "WMC 4", grade: 4 });
      assert.equal(keyOf(() => updateCourse(db, fourth().id, { forecastId: made.lp })), "exam.errors.forecast.otherGrade");
      const whole = made.courseOf("kolleg-a");
      assert.equal(updateCourse(db, whole().id, { forecastId: made.lp }).forecast.id, made.lp);
    });

    test("an entry of another grade's block shows through as any entry and creates no graded work until the course takes the block in", () => {
      const made = subject({ lessons: [[{ path: k8s.deployments }], [{ path: k8s.pods }]] });
      const shown = (period) => made.lesson(first, period).forecast;
      const other = { id: made.kubernetes.id, grade: 4, title: "Kubernetes" };
      assert.deepEqual(shown(1).map((entry) => [entry.path, entry.planned ?? null, entry.otherBlock]), [[k8s.deployments, null, other]]);
      assert.deepEqual(shown(4).map((entry) => [entry.path, entry.otherBlock, entry.slide ?? null]), [[k8s.pods, other, null]], "no test is asked of a slide the course is not shown");
      const item = getCurriculum(db, made.id).blocks.find((block) => block.id === made.kubernetes.id).items[1];
      assert.equal(keyOf(() => createFromPanel(db, made.course(), periods, { date: first, period: 5, itemId: item.id }, { at: morning })), "exam.errors.courseBlocks.notTaken");
      const plain = takeOver(db, made.course(), periods, { date: first, period: 1 }, { at: morning });
      assert.deepEqual([plain.entries.length, plain.homework ?? [], plain.created ?? []], [1, [], []], "taken over as a page");
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment WHERE course_id = ?").get(made.course().id).n, 0);
      // Taken in, the homework of the block is planned graded work like any other.
      setCourseBlocks(db, made.course(), { takeIn: [made.kubernetes.id] }, { username: "amaier" });
      assert.equal(shown(4)[0].otherBlock, undefined);
      assert.ok(shown(4)[0].slide, "the slide is read");
      const dropped = createFromPanel(db, made.course(), periods, { date: first, period: 5, itemId: item.id }, { at: morning });
      assert.equal(dropped.homework.length + dropped.created.length, 1);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment WHERE course_id = ?").get(made.course().id).n, 1);
    });
  });
});
