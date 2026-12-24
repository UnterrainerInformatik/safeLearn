/**
 * The colour family of a subject (`reader-course-colours`), against a database
 * of its own: who gets which, and that it stays.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, test } from "node:test";

import { createClass, createCourse, createYear, deleteCourse, updateCourse } from "../exam/classes.js";
import { migrate, openDatabase, readMigrations } from "../exam/db.js";
import { colourFamilies, giveSubjectColours, subjectFamilies } from "../exam/subject-colours.js";

const years = [
  { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" },
  { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-21", endsOn: "2028-07-07" },
];

let dir;
let db;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-colours-"));
  ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
});
afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const classIn = (year, name, on = db) => createClass(on, year.id, { name });
const familyOf = (subject, on = db) => subjectFamilies(on)(subject);
const rows = (on = db) => on.prepare("SELECT subject, family FROM subject_colour ORDER BY rowid").all().map((row) => [row.subject, row.family]);

describe("the family of a subject", () => {
  test("is one in two classes and two years, however the name is written; WMC is orange, POS and POSE are blue", () => {
    const [year, next] = years.map((each) => createYear(db, each));
    createCourse(db, classIn(year, "3ahif").id, { subject: "wmc " });
    const fourth = classIn(year, "4ahif").id;
    createCourse(db, fourth, { subject: "WMC" });
    createCourse(db, fourth, { subject: "POS" });
    createCourse(db, fourth, { subject: "Pose" });
    createCourse(db, classIn(next, "4ahif").id, { subject: "Wmc" });
    assert.deepEqual(rows(), [["wmc", "orange"], ["pos", "blue"], ["pose", "blue"]]);
    assert.deepEqual(["WMC", " wmc", "POS", "POSE", "NVS"].map((subject) => familyOf(subject)), ["orange", "orange", "blue", "blue", null]);
    createCourse(db, fourth, { subject: "ÖKO" });
    createCourse(db, classIn(next, "5ahif").id, { subject: "öko" });
    assert.equal(rows().length, 4, "also beyond the letters SQLite folds");
  });

  test("the least used in order: six subjects have six, the seventh the first again", () => {
    const klass = classIn(createYear(db, years[0]), "4ahif").id;
    for (const subject of ["A", "B", "C", "D", "E", "F"]) createCourse(db, klass, { subject });
    assert.deepEqual(rows().map(([, family]) => family), colourFamilies);
    createCourse(db, klass, { subject: "NVS" });
    createCourse(db, klass, { subject: "POS" });
    createCourse(db, klass, { subject: "DBI" });
    assert.deepEqual(rows().slice(6), [["nvs", "orange"], ["pos", "blue"], ["dbi", "green"]]);
  });

  test("stays when its last course goes, and when a course is renamed the new name gets one", () => {
    const klass = classIn(createYear(db, years[0]), "4ahif").id;
    const { id } = createCourse(db, klass, { subject: "NVS" });
    deleteCourse(db, id);
    const other = createCourse(db, klass, { subject: "SYP" });
    assert.deepEqual(rows(), [["nvs", "orange"], ["syp", "blue"]]);
    updateCourse(db, other.id, { subject: "Syp" });
    updateCourse(db, other.id, { subject: "Sypro" });
    assert.deepEqual(rows(), [["nvs", "orange"], ["syp", "blue"], ["sypro", "green"]]);
    const before = rows();
    giveSubjectColours(db);
    assert.deepEqual(rows(), before, "called again it changes nothing");
  });

  test("the courses there are before the migration: preferences first, then the most taught, then by name", () => {
    const dbPath = path.join(dir, "old.sqlite");
    const old = new DatabaseSync(dbPath);
    migrate(old, dbPath, readMigrations().slice(0, 57));
    const year = createYear(old, years[0]);
    const [a, b] = ["4ahif", "4bhif"].map((name) => classIn(year, name, old).id);
    for (const [klass, subject] of [[a, "NVS"], [a, "DBI"], [a, "SYP"], [b, "syp"], [b, "WMC"]]) createCourse(old, klass, { subject });
    old.close();
    const { db: opened } = openDatabase(dbPath);
    try {
      assert.deepEqual(rows(opened), [["wmc", "orange"], ["syp", "blue"], ["dbi", "green"], ["nvs", "violet"]]);
    } finally {
      opened.close();
    }
  });
});
