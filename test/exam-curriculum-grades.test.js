/**
 * One curriculum per subject over all its grades (`curriculum-grades`,
 * subject-curriculum design), unit by unit: the migration that gives every
 * row its grade and merges the curricula named alike but for a trailing
 * digit, the blocks by grade, the grade a competence is taught in, what a
 * course of a grade is shown and owes, the line of the curriculum the pages
 * show (`curriculum-lines`), and the blocks a class teaches in another grade
 * than the school does (`class-curriculum`): taking a block in for one course
 * is gone, a class over its school years places it in its own planning.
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

import { setLineBlock } from "../exam/class-curriculum.js";
import { closeYear, createClass, createCourse, createYear, getCourse, gradeOfClass, renameClass, setCurrentYear, updateCourse } from "../exam/classes.js";
import { addCompetence, addLegalCompetence, competencesOf, coversOf, legalCompetencesOf, owed, removeLegalCompetence, setCompetences, setCover, setLegalCompetences, setTick, updateCompetence, updateLegalCompetence } from "../exam/competences.js";
import { courseScope, movedInOf, movedOf } from "../exam/course-scope.js";
import { addBlock, addItems, createCurriculum, getCurriculum, listCurricula, moveBlock, removeBlock, setCurriculum, subjectOf } from "../exam/curriculum.js";
import { migrate, readMigrations } from "../exam/db.js";
import { copyForecast, createForecast, getForecast, listForecasts, setForecast, updateForecast } from "../exam/forecast.js";
import { createColumn, missingAndCoverage, setResult } from "../exam/gradebook.js";
import { classLineOf, createLine, setDefaultLine, withLineChange } from "../exam/lines.js";
import { addEntry, createFromPanel, takeOver, usePlanPeriods } from "../exam/plan.js";
import "../exam/planned.js";
import { setDoneEarlier } from "../exam/planned-setup.js";
import { setProgramme } from "../exam/programmes.js";
import { withCurriculumChange } from "../exam/undo.js";
import { regulationFor } from "../exam/regulations.js";
import { at, mondays, openPlanned, pages, periods, plannedSchool } from "./planned-fixtures.js";

/**
 * A database at schema 65 in a temporary directory, filled by `fill`, then
 * migrated to 066: `check` is given a row reader and the database there, as
 * 066 left it - the competences have moved into lines since (068). Then the
 * database is brought to the newest schema, which has to leave no dangling
 * reference.
 */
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
    assert.deepEqual(migrate(old, dbPath, readMigrations().slice(0, 66)), { from: 65, to: 66 });
    check.after(rows, before, old);
    assert.deepEqual(rows("PRAGMA foreign_key_check"), []);
    assert.deepEqual(migrate(old, dbPath), { from: 66, to: readMigrations().length });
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

  test("what a course had taken in (066) becomes a departure of its class over the years (067), and that class is planned for itself from 068 on: the newest year's stands, a block of the class's grade and a class without a grade give none", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-067-"));
    const dbPath = path.join(dir, "exam.sqlite");
    const old = new DatabaseSync(dbPath);
    try {
      old.exec("PRAGMA foreign_keys = ON");
      migrate(old, dbPath, readMigrations().slice(0, 66));
      // 4ahif of 2025/26 and 5ahif of 2026/27 are one class over its years; 4bhif is another, kolleg-a has no grade.
      old.exec(`${school}
        INSERT INTO curriculum (id, name) VALUES (1, 'WMC');
        INSERT INTO course (id, class_id, subject, weights, curriculum_id) VALUES (1, 1, 'WMC', '{}', 1), (2, 3, 'WMC', '{}', 1), (3, 2, 'WMC', '{}', 1), (4, 5, 'WMC', '{}', 1);
        INSERT INTO curriculum_block (id, curriculum_id, grade, semester, position, title) VALUES (1, 1, 3, 1, 0, 'Kubernetes'), (2, 1, 3, 2, 0, 'LLMs'), (3, 1, 3, 2, 1, 'Docker');
        INSERT INTO course_block (course_id, block_id, by, at) VALUES (1, 1, 'gerald', 'a'), (1, 2, 'gerald', 'a'), (2, 1, 'maier', 'b'), (3, 2, 'huber', 'c'), (2, 3, 'maier', 'b'), (4, 1, 'gerald', 'a');
        UPDATE curriculum_block SET grade = 5, semester = 2 WHERE id = 3;
        UPDATE school_year SET closed_at = '2026-07-10T00:00:00Z' WHERE id = 1;`);
      const rows = (sql) => old.prepare(sql).all().map((row) => ({ ...row }));
      assert.deepEqual(migrate(old, dbPath, readMigrations().slice(0, 67)), { from: 66, to: 67 });
      assert.deepEqual(rows("SELECT name FROM sqlite_master WHERE name LIKE 'course_block%'"), [], "the table and its triggers are gone");
      const departures = [
        // Taken in by 4ahif in 2025/26 and by 5ahif in 2026/27: the newest year's stands, in the first semester of its grade.
        { letters: "ahif", entry: 2022, block_id: 1, grade: 5, semester: 1, by: "maier", at: "b" },
        // Only the closed year had taken it in.
        { letters: "ahif", entry: 2022, block_id: 2, grade: 4, semester: 1, by: "gerald", at: "a" },
        { letters: "bhif", entry: 2023, block_id: 2, grade: 4, semester: 1, by: "huber", at: "c" },
      ];
      assert.deepEqual(rows("SELECT letters, entry, block_id, grade, semester, by, at FROM class_block ORDER BY letters, block_id"), departures);
      assert.deepEqual(rows("PRAGMA foreign_key_check"), []);
      // From 068 on each of the two classes holds a copy - of nothing, the curriculum has no line - with its places, and follows it.
      assert.deepEqual(migrate(old, dbPath), { from: 67, to: readMigrations().length });
      assert.deepEqual(rows("SELECT name FROM sqlite_master WHERE name IN ('class_block', 'class_competence')"), []);
      assert.deepEqual(rows("SELECT name, class_letters, class_entry, copied_from, copied_from_name FROM line ORDER BY class_letters"), [
        { name: null, class_letters: "ahif", class_entry: 2022, copied_from: null, copied_from_name: null },
        { name: null, class_letters: "bhif", class_entry: 2023, copied_from: null, copied_from_name: null },
      ]);
      assert.deepEqual(rows("SELECT l.class_letters AS letters, l.class_entry AS entry, t.block_id, t.grade, t.semester, t.by, t.at FROM line_block t JOIN line l ON l.id = t.line_id ORDER BY 1, 3"), departures);
      assert.deepEqual(rows("SELECT k.letters, k.entry, k.curriculum_id FROM class_line k JOIN line l ON l.id = k.line_id AND l.class_letters = k.letters AND l.class_entry = k.entry ORDER BY 1"), [
        { letters: "ahif", entry: 2022, curriculum_id: 1 },
        { letters: "bhif", entry: 2023, curriculum_id: 1 },
      ]);
      assert.deepEqual(rows("SELECT default_line_id FROM curriculum_regulation"), [{ default_line_id: null }]);
      assert.deepEqual(rows("PRAGMA foreign_key_check"), []);
      // A departure belongs to no school year, goes with its block, and goes when the school moves the block onto its place.
      old.exec("UPDATE line_block SET by = 'x' WHERE block_id = 2");
      assert.throws(() => old.exec("INSERT INTO line_block (line_id, block_id, grade, semester, at) SELECT id, 3, 5, 2, 'y' FROM line WHERE class_letters = 'bhif'"), /place that is the school's/);
      old.exec("DELETE FROM curriculum_block WHERE id = 2");
      assert.deepEqual(rows("SELECT l.class_letters AS letters, t.block_id FROM line_block t JOIN line l ON l.id = t.line_id ORDER BY 1, 2"), [{ letters: "ahif", block_id: 1 }]);
      old.exec("UPDATE curriculum_block SET grade = 5, semester = 1 WHERE id = 1");
      assert.deepEqual(rows("SELECT block_id FROM line_block"), []);
    } finally {
      old.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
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
   * and `5.1.3` of the line `Standard`, which `gunter` owns and which is the
   * curriculum's default line: `Kubernetes` covers the last, which is ticked
   * on two of its pages, `Architecture` covers `5.1.1` and `JPA` `4.1.1`.
   * `courseOf` gives another class a course that uses the curriculum. The
   * programme `hif`, which the classes `…hif` belong to, teaches WMC in the
   * grades 4 and 5; `place` places a block for the class of a course over its
   * school years (`class-curriculum`), with null where the school does - the
   * first time that cuts the class loose from the line -, `placing` is the
   * same with its Undo, and `ownOf` is the line the class of a course follows
   * or its own copy.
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
    const line = createLine(db, id, { name: "Standard" }, { username: "gunter" });
    setDefaultLine(db, id, line);
    const c = {
      jpa: addCompetence(db, line, { name: "Map entities", legalId: l.persistence }),
      acid: addCompetence(db, line, { name: "Explain ACID", legalId: l.distributed }),
      cqrs: addCompetence(db, line, { name: "Design CQRS", legalId: l.distributed }),
      k8s: addCompetence(db, line, { name: "Run on Kubernetes", legalId: l.distributed }),
    };
    const cover = (blockId, competenceId, of = line) => setCover(db, of, blockId, competenceId, true);
    cover(kubernetes.id, c.k8s);
    cover(made.block.id, c.acid);
    cover(jpa.id, c.jpa);
    const tick = (file, competenceId, of = line) => setTick(db, of, { path: file, competenceId, ticked: true });
    tick(k8s.pods, c.k8s);
    tick(k8s.helm, c.k8s);
    tick(pages.acid, c.acid);
    tick(k8s.jpa, c.jpa);
    const courseOf = (className, year = made.year) => {
      const created = createCourse(db, createClass(db, year.id, { name: className }).id, { subject: "WMC" });
      updateCourse(db, created.id, { curriculumId: id });
      return () => getCourse(db, created.id);
    };
    const labels = (of = line) => Object.fromEntries(competencesOf(db, id, of).map((each) => [each.id, each]));
    const outline = (curriculum = getCurriculum(db, id)) => curriculum.blocks.map((block) => `${block.grade}.${block.semester} ${block.title}`);
    const programmeId = setProgramme(db, { name: "Informatik", code: "hif", subjects: [{ curriculumId: id, lessons: [0, 0, 0, 2, 2] }] });
    const placing = (course, blockId, to, by = { username: "amaier", at: morning }) => withLineChange(db, { cohort: course.cohort, curriculumId: id }, (lineId) => setLineBlock(db, lineId, blockId, to, { programmeId, ...by }), by);
    const place = (...args) => placing(...args).answer;
    const ownOf = (course) => classLineOf(db, course.cohort, id).line;
    return { ...made, id, line, kubernetes, jpa, l, c, cover, tick, courseOf, labels, outline, programmeId, placing, place, ownOf };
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

    test("written as a whole, a block keeps its id under its title, so a class keeps where it teaches it; one left out goes", () => {
      const made = subject();
      made.place(made.course(), made.kubernetes.id, { grade: 5, semester: 1 });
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
      assert.deepEqual(movedInOf(db, made.course()).map((each) => [each.blockId, each.grade, each.school, each.title, each.by]), [[made.kubernetes.id, 5, { grade: 4, semester: 1 }, "kubernetes", "amaier"]]);
      assert.equal(db.prepare("SELECT 1 FROM curriculum_block WHERE id = ?").get(made.jpa.id), undefined);
    });
  });

  describe("the grade a competence is taught in", () => {
    test("a competence follows its legal competence; assigned to another grade it is brought forward or moved back, and its label stays", () => {
      const made = subject();
      const view = (id) => (({ label, grade, taughtGrade, requiredGrade, shift }) => [label, grade, taughtGrade, requiredGrade, shift])(made.labels()[id]);
      assert.deepEqual(legalCompetencesOf(db, regulationFor(db, made.id).id).map((each) => [each.number, each.grade, each.semester, each.taughtGrade, each.taughtSemester]), [["4.1", 4, 1, null, null], ["5.1", 5, 1, null, null], ["5.2", 5, 2, null, null]]);
      assert.deepEqual(view(made.c.k8s), ["5.1.3", null, 5, 5, null]);
      updateCompetence(db, made.line, made.c.k8s, { grade: 4 });
      assert.deepEqual(view(made.c.k8s), ["5.1.3", 4, 4, 5, "forward"]);
      updateCompetence(db, made.line, made.c.jpa, { grade: 5 });
      assert.deepEqual(view(made.c.jpa), ["4.1.1", 5, 5, 4, "back"]);
      // Assigned to the grade its legal competence is taught in, it follows again; null takes the assignment back.
      updateCompetence(db, made.line, made.c.jpa, { grade: 4 });
      assert.deepEqual(view(made.c.jpa), ["4.1.1", null, 4, 4, null]);
      updateCompetence(db, made.line, made.c.k8s, { grade: null });
      assert.deepEqual(view(made.c.k8s), ["5.1.3", null, 5, 5, null]);
      assert.equal(keyOf(() => updateCompetence(db, made.line, made.c.k8s, { grade: 10 })), "exam.errors.curriculum.grade");
    });

    test("a legal competence assigned to another grade takes its competences along, but not one with a grade of its own; taken back they follow the regulation", () => {
      const made = subject();
      updateCompetence(db, made.line, made.c.cqrs, { grade: 3 });
      updateLegalCompetence(db, made.l.distributed, { taughtGrade: 4, taughtSemester: 2 });
      const legal = () => legalCompetencesOf(db, regulationFor(db, made.id).id).find((each) => each.id === made.l.distributed);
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
      assert.equal(keyOf(() => addCompetence(db, made.line, { name: "Free" })), "exam.errors.competences.gradeNeeded");
      const free = addCompetence(db, made.line, { name: "Teamwork", grade: 4 });
      assert.deepEqual([made.labels()[free].label, made.labels()[free].taughtGrade, made.labels()[free].requiredGrade, made.labels()[free].shift], ["4.–.1", 4, null, null]);
      assert.equal(keyOf(() => updateCompetence(db, made.line, free, { grade: null })), "exam.errors.competences.gradeNeeded");
      updateLegalCompetence(db, made.l.distributed, { taughtGrade: 4 });
      removeLegalCompetence(db, made.l.distributed);
      assert.deepEqual([made.c.acid, made.c.cqrs, made.c.k8s].map((id) => [made.labels()[id].label, made.labels()[id].grade]), [["4.–.1", 4], ["4.–.2", 4], ["4.–.3", 4]], "they stay in the grade they were taught in");
      assert.deepEqual(legalCompetencesOf(db, regulationFor(db, made.id).id).map((each) => each.number), ["4.1", "5.1"], "numbered within their grade");
    });

    test("at most 24 legal competences in a grade of the regulation, and 24 competences taught in a grade, each grade for itself", () => {
      const made = subject();
      const more = (grade, count) => Array.from({ length: count }, (_, index) => ({ name: `L${grade}-${index}`, grade }));
      const kept = legalCompetencesOf(db, regulationFor(db, made.id).id).map(({ id, name }) => ({ id, name }));
      setLegalCompetences(db, made.id, [...kept, ...more(4, 23), ...more(5, 22), ...more(1, 24)]);
      assert.deepEqual([1, 4, 5].map((grade) => legalCompetencesOf(db, regulationFor(db, made.id).id).filter((each) => each.grade === grade).length), [24, 24, 24]);
      assert.equal(legalCompetencesOf(db, regulationFor(db, made.id).id).at(-1).number, "5.24");
      assert.equal(keyOf(() => addLegalCompetence(db, made.id, { name: "One more", grade: 4 })), "exam.errors.legalCompetences.limit");
      assert.ok(addLegalCompetence(db, made.id, { name: "Another grade", grade: 2 }));
      // Competences count where they are taught: 24 in grade 5, then one more only in another grade.
      const fill = competencesOf(db, made.id, made.line).map(({ id, name }) => ({ id, name }));
      setCompetences(db, made.line, [...fill, ...Array.from({ length: 21 }, (_, index) => ({ name: `C${index}`, legalId: made.l.distributed }))]);
      assert.equal(competencesOf(db, made.id, made.line).filter((each) => each.taughtGrade === 5).length, 24);
      assert.equal(keyOf(() => addCompetence(db, made.line, { name: "Too many", legalId: made.l.distributed })), "exam.errors.competences.limit");
      assert.equal(keyOf(() => updateCompetence(db, made.line, made.c.jpa, { grade: 5 })), "exam.errors.competences.limit");
      const elsewhere = addCompetence(db, made.line, { name: "Brought forward", legalId: made.l.distributed, grade: 4 });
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
      // 5.1.3 is taught in grade 5 by the regulation and covered by the grade 4 block alone.
      assert.deepEqual(legalOf(5, made.l.distributed), {
        id: made.l.distributed,
        here: [made.c.acid, made.c.cqrs, made.c.k8s],
        forward: [],
        back: [],
        none: false,
        uncarried: [made.c.cqrs],
        missing: [],
        elsewhere: [{ id: made.c.k8s, block: { id: made.kubernetes.id, title: "Kubernetes", grade: 4 } }],
      });
      assert.deepEqual(legalOf(5, made.l.security), { id: made.l.security, here: [], forward: [], back: [], none: true, uncarried: [], missing: [], elsewhere: [] });
      assert.deepEqual([toldOf(4).fromOther, toldOf(5).fromOther], [[], []]);
      // Assigned to grade 4: grade 5 tells that it is taught in grade 4, grade 4 lists it as required in grade 5.
      updateCompetence(db, made.line, made.c.k8s, { grade: 4 });
      const forward = legalOf(5, made.l.distributed);
      assert.deepEqual([forward.here, forward.forward, forward.elsewhere], [[made.c.acid, made.c.cqrs], [{ id: made.c.k8s, grade: 4 }], []]);
      assert.deepEqual(toldOf(4).fromOther, [{ id: made.c.k8s, grade: 5 }]);
      updateCompetence(db, made.line, made.c.jpa, { grade: 5 });
      assert.deepEqual(legalOf(4, made.l.persistence).back, [{ id: made.c.jpa, grade: 5 }]);
      assert.deepEqual(legalOf(4, made.l.persistence).elsewhere, [{ id: made.c.jpa, block: { id: made.jpa.id, title: "JPA", grade: 4 } }]);
      // Nothing of it is stored.
      assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE '%told%' OR name LIKE '%shift%'").all(), []);
    });

    test("a new subject holds nothing, no line either, and its courses are named with their grade", () => {
      const made = subject();
      const empty = createCurriculum(db, { name: "POSE" });
      assert.deepEqual((({ grades, legalCompetences, competences, blocks, told }) => [grades, legalCompetences, competences, blocks, told])(subjectOf(db, empty.id)), [[], [], [], [], []]);
      assert.deepEqual((({ line, lines, defaultLineId }) => [line, lines, defaultLineId])(subjectOf(db, empty.id)), [null, [], null]);
      // Without a line the legal competences and the blocks are shown, and no competence.
      addLegalCompetence(db, empty.id, { grade: 3, name: "Programmieren" });
      addBlock(db, empty.id, { grade: 3, semester: 1, title: "Java" });
      assert.deepEqual((({ line, legalCompetences, competences, blocks }) => [line, legalCompetences.length, competences, blocks.map((block) => block.title)])(subjectOf(db, empty.id)), [null, 1, [], ["Java"]]);
      assert.equal(keyOf(() => addCompetence(db, null, { name: "Ohne Vorlage", grade: 3 })), "exam.errors.lines.none");
      made.courseOf("4ahif");
      made.courseOf("kolleg-a");
      assert.deepEqual(subjectOf(db, made.id).courses.map((course) => [course.className, course.grade]), [["4ahif", 4], ["5ahif", 5], ["kolleg-a", null]]);
    });
  });

  describe("the page of one grade", () => {
    test("grade 4 shows its blocks, its lesson plans and the competences taught in it, and none of grade 5", () => {
      const made = subject();
      updateCompetence(db, made.line, made.c.k8s, { grade: 4 });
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

  describe("the pages show one line of the curriculum (curriculum-lines)", () => {
    const teacher = (username, classIds = []) => ({ admin: false, username, scope: { all: false, classIds: new Set(classIds) } });

    test("the line asked for; from a course the line its class follows or its own copy; else the default line, else the first by name; with whether the session may change it", () => {
      const made = subject();
      const told = ({ line, lines, defaultLineId }) => [line.name, line.owners.map((owner) => owner.username), line.default, line.may, lines.map((each) => each.name), defaultLineId];
      assert.deepEqual(told(getCurriculum(db, made.id, null, { who: teacher("gunter") })), ["Standard", ["gunter"], true, true, ["Standard"], made.line]);
      assert.equal(getCurriculum(db, made.id).line.may, undefined, "asked without a session, nothing is said about rights");
      const maier = createLine(db, made.id, { name: "Maier", copyOf: made.line }, { username: "amaier" });
      updateCompetence(db, maier, made.c.acid, { name: "ACID erklären" });
      // Asked for: on the first page and on a grade's, the same line with its own wording; the legal competences and the blocks are the school's.
      for (const read of [(options) => subjectOf(db, made.id, null, options), (options) => getCurriculum(db, made.id, null, { grade: 5, ...options })]) {
        const own = read({ lineId: maier, who: teacher("amaier") });
        assert.deepEqual(told(own), ["Maier", ["amaier"], false, true, ["Maier", "Standard"], made.line]);
        assert.deepEqual(own.line.copiedFrom, { id: made.line, name: "Standard" });
        assert.equal(own.competences.find((each) => each.id === made.c.acid).name, "ACID erklären");
        const standard = read({ who: teacher("amaier") });
        assert.deepEqual([standard.line.name, standard.line.may, standard.competences.find((each) => each.id === made.c.acid).name], ["Standard", false, "Explain ACID"]);
        assert.deepEqual([own.legalCompetences, own.blocks.map((block) => block.title)], [standard.legalCompetences, standard.blocks.map((block) => block.title)]);
      }
      // A line of another curriculum asked for is none: the default line is shown.
      const pose = createLine(db, createCurriculum(db, { name: "POSE" }).id, { name: "Standard" }, { username: "gunter" });
      assert.equal(getCurriculum(db, made.id, null, { lineId: pose }).line.id, made.line);
      // From a course: what its class follows - the line chosen, and once the class is planned for itself its copy, named after the class.
      const { cohort } = made.course();
      const mine = teacher("amaier", [made.klass.id]);
      assert.equal(subjectOf(db, made.id, null, { cohort, who: mine }).line.name, "Standard");
      made.place(made.course(), made.kubernetes.id, { grade: 5, semester: 1 });
      const copy = subjectOf(db, made.id, null, { cohort, who: mine }).line;
      assert.deepEqual([copy.id, copy.name, copy.own, copy.className, copy.copiedFrom, copy.may], [made.ownOf(made.course()).id, null, true, "5ahif", { id: made.line, name: "Standard", gone: false }, true]);
      assert.equal(getCurriculum(db, made.id, null, { grade: 5, cohort, who: teacher("bbauer", [made.klass.id]) }).line.may, false, "entered in the class, without a lesson in the subject");
      assert.deepEqual(subjectOf(db, made.id, null, { cohort }).lines.map((each) => each.name), ["Maier", "Standard"], "a class's copy is not among the lines to choose");
      // No default line: the first by name.
      setDefaultLine(db, made.id, null);
      assert.deepEqual([getCurriculum(db, made.id).line.name, getCurriculum(db, made.id).defaultLineId, listCurricula(db).find((each) => each.id === made.id).defaultLine], ["Maier", null, null]);
    });

    test("a block tells what it covers and a page what can be ticked on it; a tick no block of the page covers is refused and names the blocks; a link that goes takes its ticks, in that line alone", () => {
      const made = subject();
      const four = () => getCurriculum(db, made.id, null, { grade: 4 });
      assert.deepEqual(four().blocks.map((block) => [block.title, block.covers]), [["JPA", [made.c.jpa]], ["Kubernetes", [made.c.k8s]]]);
      assert.deepEqual(four().blocks[1].items.map((item) => [item.coverable, item.competences]), [[[made.c.k8s], [made.c.k8s]], [[made.c.k8s], []], [[made.c.k8s], [made.c.k8s]]]);
      // Every competence of the line can be given to a block of this grade to cover, also one taught in another.
      assert.deepEqual(four().lineCompetences.map((each) => each.label), ["4.1.1", "5.1.1", "5.1.2", "5.1.3"]);
      let refusal = null;
      try {
        made.tick(k8s.jpa, made.c.acid);
      } catch (error) {
        refusal = error;
      }
      assert.deepEqual([refusal?.key, refusal?.blocks.map((block) => block.title)], ["exam.errors.competences.notCovered", ["JPA"]]);
      made.cover(made.jpa.id, made.c.acid);
      made.tick(k8s.jpa, made.c.acid);
      assert.deepEqual(four().blocks[0].items.map((item) => [item.coverable, item.competences]), [[[made.c.jpa, made.c.acid], [made.c.jpa, made.c.acid]]]);
      // Another line has its own links and ticks: the copy keeps what the line gives up.
      const maier = createLine(db, made.id, { name: "Maier", copyOf: made.line }, { username: "amaier" });
      assert.deepEqual(setCover(db, made.line, made.kubernetes.id, made.c.k8s, false), { blockId: made.kubernetes.id, competences: [], ticks: 2 });
      assert.deepEqual(four().blocks[1].items.map((item) => [item.coverable, item.competences]), [[[], []], [[], []], [[], []]]);
      assert.deepEqual([coversOf(db, maier).get(made.kubernetes.id), getCurriculum(db, made.id, null, { grade: 4, lineId: maier }).blocks[1].items.map((item) => item.competences)], [[made.c.k8s], [[made.c.k8s], [], [made.c.k8s]]]);
      // A competence the line does not hold cannot be covered in it.
      const own = addCompetence(db, maier, { name: "Helm charts", legalId: made.l.distributed });
      assert.equal(keyOf(() => made.cover(made.kubernetes.id, own)), "exam.errors.competences.foreign");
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
      updateCompetence(db, made.line, made.c.k8s, { grade: 4 });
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
      updateCompetence(db, made.line, made.c.k8s, { grade: 4 });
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

  describe("a class teaches a block of another grade", () => {
    test("Kubernetes in grade 5 for 5AHIF: shown with the blocks of grade 5, owed, for this class alone and over its years; returned to the school's, with Undo", () => {
      const made = subject();
      const other = made.courseOf("5bhif");
      const placed = made.place(made.course(), made.kubernetes.id, { grade: 5, semester: 1 });
      assert.deepEqual([placed.grade, placed.semester, placed.school, placed.moved, placed.by, placed.at], [5, 1, { grade: 4, semester: 2 }, true, "amaier", morning]);
      const movedIn = [{ blockId: made.kubernetes.id, title: "Kubernetes", grade: 5, semester: 1, school: { grade: 4, semester: 2 }, by: "amaier", at: morning }];
      assert.deepEqual([made.plan().grade, made.plan().movedIn, made.plan().moved, made.plan().takenIn], [5, movedIn, [], undefined], "the lesson log names it");
      assert.deepEqual(made.plan().classBoard, { classId: made.klass.id, href: `/exam/classes/${made.klass.id}/curriculum` });
      const scope = courseScope(db, made.course());
      assert.deepEqual([[...scope.blockIds].sort((a, b) => a - b), [...scope.movedIn], [...scope.movedOut], [...scope.movedPaths].sort()], [[made.block.id, made.kubernetes.id], [made.kubernetes.id], [], [k8s.pods, k8s.deployments, k8s.helm].sort()]);
      assert.deepEqual([...owed(db, made.course())].sort((a, b) => a - b), [made.c.acid, made.c.cqrs, made.c.k8s]);
      // The class is planned for itself from its first move on: a copy of the line, which is as it was.
      const own = made.ownOf(made.course());
      assert.deepEqual([own.own, own.copiedFrom.name, made.ownOf(other()).name], [true, "Standard", "Standard"]);
      // Owed by what the block moved in covers, also once the competence is taught in grade 4 - in the line and in the class's planning.
      updateCompetence(db, made.line, made.c.k8s, { grade: 4 });
      updateCompetence(db, own.id, made.c.k8s, { grade: 4 });
      assert.deepEqual([[...owed(db, made.course())].includes(made.c.k8s), [...owed(db, other())].includes(made.c.k8s)], [true, false]);
      assert.deepEqual([movedInOf(db, other()), [...courseScope(db, other()).blockIds]], [[], [made.block.id]], "5BHIF follows the line, which has it where the school does");
      assert.deepEqual(getCurriculum(db, made.id).blocks.map((block) => [block.title, block.grade, block.semester]), [["JPA", 4, 1], ["Kubernetes", 4, 2], ["Architecture", 5, 1]], "the curriculum is as it was");
      // The class is one over its school years: its 4AHIF of the year before is not shown the block, 4AHIF of this year - another class - is.
      const before = createYear(db, { name: "2035/36", startsOn: "2035-09-10", summerStartsOn: "2036-02-18", endsOn: "2036-07-04" });
      const [sameClass, anotherClass] = [made.courseOf("4ahif", before), made.courseOf("4ahif")];
      const earlier = courseScope(db, sameClass());
      assert.deepEqual([[...earlier.blockIds], [...earlier.movedOut]], [[made.jpa.id], [made.kubernetes.id]]);
      assert.deepEqual(movedOf(db, sameClass()), [{ blockId: made.kubernetes.id, title: "Kubernetes", grade: 5, semester: 1, school: { grade: 4, semester: 2 } }]);
      assert.deepEqual([[...courseScope(db, anotherClass()).blockIds].sort((a, b) => a - b), movedOf(db, anotherClass())], [[made.kubernetes.id, made.jpa.id], []]);
      // Done earlier works for a block moved in as for any block the course is shown, and not before.
      assert.equal(keyOf(() => setDoneEarlier(db, other(), { blockId: made.kubernetes.id, done: true }, { username: "amaier" })), "exam.errors.doneEarlier.noBlock");
      assert.deepEqual(setDoneEarlier(db, made.course(), { items: [{ path: k8s.helm }], done: true }, { username: "amaier" }).pages, [k8s.helm]);
      // Returned to the school's: nothing is stored for it, the entries of the lesson log stay; Undo places it again.
      const logged = addEntry(db, made.course(), periods, { date: first, period: 4, path: k8s.pods });
      const { answer, restore, cut } = made.placing(made.course(), made.kubernetes.id, null);
      assert.deepEqual([answer.moved, answer.grade, answer.semester, movedInOf(db, made.course()), db.prepare("SELECT COUNT(*) AS n FROM line_block").get().n, cut], [false, 4, 2, [], 0, null]);
      assert.equal(made.ownOf(made.course()).own, true, "the class stays planned for itself");
      assert.ok(db.prepare("SELECT 1 FROM plan_entry WHERE id = ?").get(logged.id));
      restore();
      assert.deepEqual(movedInOf(db, made.course()), movedIn);
      assert.equal(made.placing(made.course(), made.kubernetes.id, { grade: 5, semester: 1 }, { username: "amaier", at: morning }).restore, null, "placed there twice changes nothing");
    });

    test("the school's own place stores nothing; refused: a block of a curriculum the programme does not teach, an unknown one, no place, a grade the subject has no lessons in, a class without a grade", () => {
      const made = subject();
      const placing = (course, blockId, to) => keyOf(() => made.place(course, blockId, to));
      const departures = () => db.prepare("SELECT COUNT(*) AS n FROM line_block").get().n;
      assert.equal(made.place(made.course(), made.block.id, { grade: 5, semester: 1 }).moved, false);
      assert.equal(departures(), 0, "a place that is the school's is no departure");
      const foreign = addBlock(db, createCurriculum(db, { name: "POSE" }).id, { grade: 4, semester: 1, title: "X" }).blocks[0];
      assert.equal(placing(made.course(), foreign.id, { grade: 5, semester: 1 }), "exam.errors.curriculum.noBlock");
      assert.equal(placing(made.course(), 9999, { grade: 5, semester: 1 }), "exam.errors.curriculum.noBlock");
      for (const to of [{}, { grade: 5 }, { grade: 5, semester: 3 }, { grade: 0, semester: 1 }, { grade: 6, semester: 1 }, { grade: "5", semester: 1 }]) assert.equal(placing(made.course(), made.kubernetes.id, to), "exam.errors.classCurriculum.place", JSON.stringify(to));
      assert.equal(placing(made.course(), made.kubernetes.id, { grade: 3, semester: 1 }), "exam.errors.classCurriculum.notTaught");
      assert.equal(placing(made.courseOf("kolleg-a")(), made.kubernetes.id, { grade: 5, semester: 1 }), "exam.errors.classCurriculum.noProgramme");
      assert.equal(departures(), 0, "a refused place stores nothing");
      assert.deepEqual(movedInOf(db, made.course()), []);
    });

    test("where a class teaches a block goes with the block and comes back with a block that Undo puts back, goes when the school moves the block there, and belongs to no course and no school year", () => {
      const made = subject();
      const other = made.courseOf("5bhif");
      for (const course of [made.course(), other()]) for (const blockId of [made.kubernetes.id, made.jpa.id]) made.place(course, blockId, { grade: 5, semester: 1 });
      // Removing a block takes it from the classes; Undo puts both back, and leaves the other block's rows alone.
      const { restore } = withCurriculumChange(db, made.id, () => removeBlock(db, made.kubernetes.id));
      assert.deepEqual(movedInOf(db, made.course()).map((each) => each.title), ["JPA"]);
      restore();
      assert.deepEqual([movedInOf(db, made.course()), movedInOf(db, other())].map((list) => list.map((each) => [each.title, each.by, each.at])), [[["JPA", "amaier", morning], ["Kubernetes", "amaier", morning]], [["JPA", "amaier", morning], ["Kubernetes", "amaier", morning]]]);
      // A block the school moves onto the class's place is no departure any more.
      moveBlock(db, made.jpa.id, { grade: 5 });
      assert.deepEqual(movedInOf(db, made.course()).map((each) => each.title), ["Kubernetes"]);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line_block WHERE block_id = ?").get(made.jpa.id).n, 0);
      // Another curriculum for the course: it is shown nothing of the old one; what the class holds is the class's and stays.
      updateCourse(db, other().id, { curriculumId: createCurriculum(db, { name: "POSE" }).id });
      assert.deepEqual([movedInOf(db, other()), [...courseScope(db, other()).movedIn]], [[], []]);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM line_block t JOIN line l ON l.id = t.line_id WHERE l.class_letters = 'bhif'").get().n, 1);
      // A closed year: its lesson log still names the block, and the class, which goes on in the next year, still places it.
      const next = createYear(db, { name: "2037/38", startsOn: "2037-09-14", summerStartsOn: "2038-02-22", endsOn: "2038-07-09" });
      setCurrentYear(db, next.id);
      closeYear(db, made.year.id, "2037-08-01T08:00:00.000Z");
      assert.deepEqual(movedInOf(db, made.course()).map((each) => each.title), ["Kubernetes"]);
      assert.equal(made.place(made.course(), made.kubernetes.id, { grade: 5, semester: 2 }).semester, 2, "no school year holds a class's place");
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

    test("an entry of another grade's block shows through as any entry and creates no graded work until the class teaches the block in the course's grade", () => {
      const made = subject({ lessons: [[{ path: k8s.deployments }], [{ path: k8s.pods }]] });
      const shown = (period) => made.lesson(first, period).forecast;
      const other = { id: made.kubernetes.id, grade: 4, title: "Kubernetes" };
      assert.deepEqual(shown(1).map((entry) => [entry.path, entry.planned ?? null, entry.otherBlock]), [[k8s.deployments, null, other]]);
      assert.deepEqual(shown(4).map((entry) => [entry.path, entry.otherBlock, entry.slide ?? null]), [[k8s.pods, other, null]], "no test is asked of a slide the course is not shown");
      const item = getCurriculum(db, made.id).blocks.find((block) => block.id === made.kubernetes.id).items[1];
      assert.equal(keyOf(() => createFromPanel(db, made.course(), periods, { date: first, period: 5, itemId: item.id }, { at: morning })), "exam.errors.classCurriculum.otherGrade");
      const plain = takeOver(db, made.course(), periods, { date: first, period: 1 }, { at: morning });
      assert.deepEqual([plain.entries.length, plain.homework ?? [], plain.created ?? []], [1, [], []], "taken over as a page");
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment WHERE course_id = ?").get(made.course().id).n, 0);
      // Moved into grade 5 by the class, the homework of the block is planned graded work like any other.
      made.place(made.course(), made.kubernetes.id, { grade: 5, semester: 1 });
      assert.equal(shown(4)[0].otherBlock, undefined);
      assert.ok(shown(4)[0].slide, "the slide is read");
      const dropped = createFromPanel(db, made.course(), periods, { date: first, period: 5, itemId: item.id }, { at: morning });
      assert.equal(dropped.homework.length + dropped.created.length, 1);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment WHERE course_id = ?").get(made.course().id).n, 1);
    });
  });
});
