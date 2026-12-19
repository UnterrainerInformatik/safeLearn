/**
 * The school calendar's storage (`school-calendar`, design D1-D4, D8), unit
 * by unit: time off on three levels and the lessons it cancels, marking and
 * clearing only the level they are made on, the range arithmetic, filling in
 * the holidays (by day, so a block cleared in part comes back), the kind of
 * a mark on the school's level, a new year taking the federal state, cascade
 * with class and course, the closed year, the rights a caller checks, and the
 * dated lessons.
 *
 * No browser, no login, no server: every database lives in a temporary
 * directory created and removed by the check that uses it.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, test } from "node:test";

import {
  calendarEventsOf,
  calendarOf,
  checkAccess,
  deleteEvent,
  levelEvents,
  mergeEvents,
  renameEvent,
  setEvent,
  datedLessons,
  fillHolidays,
  levelEntries,
  mergeTouching,
  missingHolidayRuns,
  renameTimeOff,
  resolveTarget,
  setTimeOff,
  setTimeOffKind,
  subtract,
} from "../exam/calendar.js";
import { closeYear, ConflictError, copyCourse, createClass, createCourse, createYear, deleteClass, deleteCourse, ForbiddenError, getYear, InvalidInputError, NotFoundError } from "../exam/classes.js";
import { enterLessons } from "./exam-fixtures.js";
import { openDatabase } from "../exam/db.js";
import { init } from "../exam/index.js";
import { parsePeriods } from "../exam/client/periods.js";
import { gradeDeadline, withEvents } from "../exam/client/event-marks.js";
import express from "express";

const temporaryDirs = [];
const openDatabases = [];

afterEach(() => {
  for (const db of openDatabases.splice(0)) db.close();
  for (const dir of temporaryDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function freshDatabase() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-calendar-"));
  temporaryDirs.push(dir);
  const { db } = openDatabase(path.join(dir, "exam.sqlite"));
  openDatabases.push(db);
  return db;
}

const periods = parsePeriods("1=08:00-08:50,2=08:55-09:45,3=10:00-10:50,4=10:55-11:45,5=11:50-12:40,6=12:45-13:35,7=13:40-14:30,8=14:35-15:25");
const year2026 = { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" };

/** A year 2026/27 with 4BHIF (WMC, DBI) and 4AHIF (WMC). */
function school() {
  const db = freshDatabase();
  const year = createYear(db, year2026);
  const bhif = createClass(db, year.id, { name: "4BHIF" });
  const ahif = createClass(db, year.id, { name: "4AHIF" });
  const wmc = createCourse(db, bhif.id, { subject: "WMC" });
  const dbi = createCourse(db, bhif.id, { subject: "DBI" });
  const other = createCourse(db, ahif.id, { subject: "WMC" });
  const at = (target) => resolveTarget(db, target);
  return { db, year, bhif, ahif, wmc, dbi, other, at, schoolLevel: at({ yearId: year.id }) };
}

/** `entries` as `"from..to p<from>-<to> kind code label"`, for readable diffs. */
const lines = (entries) => entries.map((e) => `${e.fromDate}..${e.toDate}${e.fromPeriod === null && e.toPeriod === null ? "" : ` p${e.fromPeriod ?? ""}-${e.toPeriod ?? ""}`} ${e.kind} ${e.code ?? "-"} ${e.label ?? "-"}`);

const cancelled = (lessons, date) => lessons.filter((lesson) => lesson.date === date).map((lesson) => `${lesson.subject} ${lesson.period} ${lesson.cancelled ? "cancelled" : "held"}`);

describe("time off is held for the school, a class or a course", () => {
  test("a public holiday cancels a lesson", () => {
    const { db, year, wmc, at } = school();
    fillHolidays(db, year.id, "upper-austria");
    enterLessons(db, wmc.id, "amaier", [{ weekday: 1, period: 2 }], periods);
    const lessons = datedLessons(db, at({ courseId: wmc.id }), "2026-10-26", "2026-11-09", periods);
    assert.deepEqual(cancelled(lessons, "2026-10-26"), ["WMC 2 cancelled"]);
    assert.equal(lessons.find((lesson) => lesson.date === "2026-10-26").cancelledBy.code, "national-day");
    assert.deepEqual(cancelled(lessons, "2026-11-09"), ["WMC 2 held"]);
  });

  test("a class is away", () => {
    const { db, wmc, dbi, other, bhif, ahif, at } = school();
    for (const course of [wmc, dbi, other]) enterLessons(db, course.id, "amaier", [{ weekday: 3, period: course === dbi ? 4 : 2 }], periods);
    setTimeOff(db, at({ classId: bhif.id }), { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" }, periods);
    assert.deepEqual(cancelled(datedLessons(db, at({ classId: bhif.id }), "2027-03-01", "2027-03-05", periods), "2027-03-03"), ["WMC 2 cancelled", "DBI 4 cancelled"]);
    assert.deepEqual(cancelled(datedLessons(db, at({ classId: ahif.id }), "2027-03-01", "2027-03-05", periods), "2027-03-03"), ["WMC 2 held"]);
  });

  test("a conference", () => {
    const { db, wmc, schoolLevel, at } = school();
    enterLessons(db, wmc.id, "amaier", [{ weekday: 2, period: 2 }, { weekday: 2, period: 6 }], periods);
    setTimeOff(db, schoolLevel, { from: "2027-01-12", fromPeriod: 5, toPeriod: 8, off: true, label: "Conference" }, periods);
    assert.deepEqual(cancelled(datedLessons(db, at({ courseId: wmc.id }), "2027-01-12", "2027-01-12", periods), "2027-01-12"), ["WMC 2 held", "WMC 6 cancelled"]);
    // Up to the last period is stored as an open bound.
    assert.deepEqual(lines(levelEntries(db, schoolLevel)).filter((line) => line.includes("Conference")), ["2027-01-12..2027-01-12 p5- free - Conference"]);
  });

  test("one lesson of one course", () => {
    const { db, wmc, dbi, bhif, at } = school();
    enterLessons(db, wmc.id, "amaier", [{ weekday: 1, period: 2 }], periods);
    enterLessons(db, dbi.id, "mhuber", [{ weekday: 1, period: 2 }], periods);
    setTimeOff(db, at({ courseId: wmc.id }), { from: "2027-01-11", fromPeriod: 2, toPeriod: 2, off: true }, periods);
    assert.deepEqual(cancelled(datedLessons(db, at({ classId: bhif.id }), "2027-01-11", "2027-01-11", periods), "2027-01-11"), ["DBI 2 held", "WMC 2 cancelled"]);
  });

  test("outside the school year: refused, nothing stored", () => {
    const { db, schoolLevel } = school();
    const before = levelEntries(db, schoolLevel);
    assert.throws(() => setTimeOff(db, schoolLevel, { from: "2027-07-05", to: "2027-07-16", off: true }, periods), (error) => error instanceof InvalidInputError && error.key === "exam.errors.calendar.outsideYear");
    assert.deepEqual(levelEntries(db, schoolLevel), before);
  });

  test("periods without configured periods, periods across two days, and the other refusals", () => {
    const { db, schoolLevel } = school();
    const refused = (input, key, list = periods) => assert.throws(() => setTimeOff(db, schoolLevel, { off: true, ...input }, list), (error) => error.key === key);
    refused({ from: "2027-01-12", fromPeriod: 5, toPeriod: 8 }, "exam.errors.calendar.noPeriods", []);
    refused({ from: "2027-01-12", to: "2027-01-13", fromPeriod: 5, toPeriod: 8 }, "exam.errors.calendar.periodsSingleDate");
    refused({ from: "2027-01-12", fromPeriod: 9 }, "exam.errors.calendar.unknownPeriod");
    refused({ from: "2027-01-12", fromPeriod: 6, toPeriod: 5 }, "exam.errors.calendar.periodOrder");
    refused({ from: "2027-01-13", to: "2027-01-12" }, "exam.errors.calendar.dateOrder");
    refused({ from: "12.01.2027" }, "exam.errors.calendar.dateFormat");
    refused({ from: "2027-01-12", label: "x".repeat(61) }, "exam.errors.calendar.label");
    assert.throws(() => setTimeOff(db, schoolLevel, { from: "2027-01-12" }, periods), (error) => error.key === "exam.errors.calendar.off");
    // Whole days work without periods.
    setTimeOff(db, schoolLevel, { from: "2027-01-12", off: true }, []);
  });
});

describe("marking and clearing change only the level they are made on", () => {
  test("marking a week, then clearing a day out of it", () => {
    const { db, bhif, at } = school();
    const klass = at({ classId: bhif.id });
    assert.deepEqual(lines(setTimeOff(db, klass, { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" }, periods)), ["2027-03-01..2027-03-05 free - Ski course"]);
    assert.deepEqual(lines(setTimeOff(db, klass, { from: "2027-03-03", off: false }, periods)), ["2027-03-01..2027-03-02 free - Ski course", "2027-03-04..2027-03-05 free - Ski course"]);
  });

  test("clearing one period of a day off", () => {
    const { db, schoolLevel } = school();
    setTimeOff(db, schoolLevel, { from: "2027-05-07", off: true }, periods);
    const after = setTimeOff(db, schoolLevel, { from: "2027-05-07", fromPeriod: 1, toPeriod: 1, off: false }, periods);
    assert.deepEqual(lines(after).filter((line) => line.startsWith("2027-05-07")), ["2027-05-07..2027-05-07 p2- free - -"]);
  });

  test("two days in a row become one entry, across the weekend", () => {
    const { db, schoolLevel } = school();
    setTimeOff(db, schoolLevel, { from: "2027-05-07", off: true }, periods);
    const after = setTimeOff(db, schoolLevel, { from: "2027-05-10", off: true }, periods);
    assert.deepEqual(lines(after).filter((line) => line.includes(" free ")), ["2027-05-07..2027-05-10 free - -"]);
  });

  test("a class cannot undo the school's day off", () => {
    const { db, bhif, schoolLevel, at } = school();
    setTimeOff(db, schoolLevel, { from: "2026-12-07", off: true }, periods);
    assert.deepEqual(setTimeOff(db, at({ classId: bhif.id }), { from: "2026-12-07", off: false }, periods), []);
    assert.ok(calendarOf(db, { classId: bhif.id }).some((entry) => entry.level === "school" && entry.fromDate === "2026-12-07"));
  });

  test("marking across a public holiday leaves the school's entry alone", () => {
    const { db, bhif, schoolLevel, at } = school();
    const before = levelEntries(db, schoolLevel);
    assert.deepEqual(lines(setTimeOff(db, at({ classId: bhif.id }), { from: "2026-10-19", to: "2026-10-30", off: true }, periods)), ["2026-10-19..2026-10-30 free - -"]);
    assert.deepEqual(levelEntries(db, schoolLevel), before);
  });

  test("marking twice and clearing nothing change nothing", () => {
    const { db, bhif, at } = school();
    const klass = at({ classId: bhif.id });
    const once = setTimeOff(db, klass, { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" }, periods);
    assert.deepEqual(setTimeOff(db, klass, { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" }, periods), once, "the same entry, with its id");
    assert.deepEqual(setTimeOff(db, klass, { from: "2027-04-01", off: false }, periods), once);
  });

  test("the pieces of a clearing keep kind, code and name", () => {
    const { db, year, schoolLevel } = school();
    const christmas = levelEntries(db, schoolLevel).find((entry) => entry.code === "christmas-break");
    renameTimeOff(db, christmas.id, "Christmas");
    const after = setTimeOff(db, schoolLevel, { from: "2026-12-31", off: false }, periods).filter((entry) => entry.code === "christmas-break");
    assert.deepEqual(lines(after), ["2026-12-24..2026-12-30 vacation christmas-break Christmas", "2027-01-01..2027-01-06 vacation christmas-break Christmas"]);
    assert.equal(getYear(db, year.id).region, null);
  });

  test("a week that is partly a holiday comes back with its kinds once marked and cleared", () => {
    const { db, year, schoolLevel } = school();
    fillHolidays(db, year.id, "upper-austria");
    const after = setTimeOff(db, schoolLevel, { from: "2026-10-26", to: "2026-10-30", off: false }, periods);
    assert.ok(!after.some((entry) => entry.fromDate <= "2026-10-30" && entry.toDate >= "2026-10-26"));
    assert.ok(after.some((entry) => entry.code === "autumn-break" && entry.fromDate === "2026-10-31"), "Saturday stays");
  });
});

describe("the kind of time off", () => {
  test("a school-autonomous day as school holidays, on the school's level", () => {
    const { db, schoolLevel, wmc, at } = school();
    enterLessons(db, wmc.id, "amaier", [{ weekday: 5, period: 2 }], periods);
    setTimeOff(db, schoolLevel, { from: "2027-05-07", off: true, kind: "vacation", label: "Schulautonomer Tag" }, periods);
    const day = levelEntries(db, schoolLevel).filter((entry) => entry.fromDate === "2027-05-07");
    assert.deepEqual(lines(day), ["2027-05-07..2027-05-07 vacation - Schulautonomer Tag"]);
    assert.deepEqual(cancelled(datedLessons(db, at({ courseId: wmc.id }), "2027-05-07", "2027-05-07", periods), "2027-05-07"), ["WMC 2 cancelled"]);
  });

  test("without a kind a mark is free; an unknown kind is refused", () => {
    const { db, schoolLevel } = school();
    setTimeOff(db, schoolLevel, { from: "2027-05-07", off: true }, periods);
    assert.equal(levelEntries(db, schoolLevel).find((entry) => entry.fromDate === "2027-05-07").kind, "free");
    assert.throws(() => setTimeOff(db, schoolLevel, { from: "2027-05-10", off: true, kind: "weekend" }, periods), (error) => error.key === "exam.errors.calendar.kind");
    assert.ok(!levelEntries(db, schoolLevel).some((entry) => entry.fromDate === "2027-05-10"));
  });

  test("changing the kind afterwards keeps the dates, the name and the code", () => {
    const { db, schoolLevel } = school();
    setTimeOff(db, schoolLevel, { from: "2027-05-07", off: true, label: "Schulautonomer Tag" }, periods);
    const entry = levelEntries(db, schoolLevel).find((candidate) => candidate.fromDate === "2027-05-07");
    const changed = setTimeOffKind(db, entry.id, "vacation");
    assert.deepEqual(lines([changed]), ["2027-05-07..2027-05-07 vacation - Schulautonomer Tag"]);
    const christmas = levelEntries(db, schoolLevel).find((candidate) => candidate.code === "christmas-break");
    assert.deepEqual(lines([setTimeOffKind(db, christmas.id, "free")]), ["2026-12-24..2027-01-06 free christmas-break -"]);
    assert.throws(() => setTimeOffKind(db, entry.id, "weekend"), (error) => error.key === "exam.errors.calendar.kind");
    assert.throws(() => setTimeOffKind(db, entry.id, null), (error) => error.key === "exam.errors.calendar.kind");
  });

  test("below the school only free: marking and changing refused, nothing stored", () => {
    const { db, bhif, wmc, at } = school();
    const classLevel = at({ classId: bhif.id });
    assert.throws(() => setTimeOff(db, classLevel, { from: "2027-03-01", off: true, kind: "vacation" }, periods), (error) => error instanceof InvalidInputError && error.key === "exam.errors.calendar.kindBelowSchool");
    assert.throws(() => setTimeOff(db, at({ courseId: wmc.id }), { from: "2027-03-01", off: true, kind: "holiday" }, periods), (error) => error.key === "exam.errors.calendar.kindBelowSchool");
    assert.deepEqual(levelEntries(db, classLevel), []);
    setTimeOff(db, classLevel, { from: "2027-03-01", off: true, kind: "free", label: "Ski course" }, periods);
    const entry = levelEntries(db, classLevel)[0];
    assert.throws(() => setTimeOffKind(db, entry.id, "vacation"), (error) => error.key === "exam.errors.calendar.kindBelowSchool");
    assert.equal(levelEntries(db, classLevel)[0].kind, "free");
  });
});

describe("the arithmetic", () => {
  const entry = { fromDate: "2027-03-01", toDate: "2027-03-05", fromPeriod: null, toPeriod: null, kind: "vacation", code: "x", label: "L" };

  test("a day out of a range: the days before and after", () => {
    assert.deepEqual(lines(subtract(entry, { fromDate: "2027-03-03", toDate: "2027-03-03", fromPeriod: null, toPeriod: null }, periods)), [
      "2027-03-01..2027-03-02 vacation x L",
      "2027-03-04..2027-03-05 vacation x L",
    ]);
  });

  test("periods out of a range: four pieces", () => {
    assert.deepEqual(lines(subtract(entry, { fromDate: "2027-03-03", toDate: "2027-03-03", fromPeriod: 3, toPeriod: 4 }, periods)), [
      "2027-03-01..2027-03-02 vacation x L",
      "2027-03-03..2027-03-03 p-2 vacation x L",
      "2027-03-03..2027-03-03 p5- vacation x L",
      "2027-03-04..2027-03-05 vacation x L",
    ]);
  });

  test("periods that do not overlap leave the entry as it is", () => {
    const day = { ...entry, fromDate: "2027-03-03", toDate: "2027-03-03", fromPeriod: 5, toPeriod: null };
    assert.deepEqual(subtract(day, { fromDate: "2027-03-03", toDate: "2027-03-03", fromPeriod: 1, toPeriod: 2 }, periods), [day]);
  });

  test("merging: touching across a weekend, not across a weekday, not with another name", () => {
    const friday = { ...entry, fromDate: "2027-03-05", toDate: "2027-03-05" };
    const monday = { ...entry, fromDate: "2027-03-08", toDate: "2027-03-08" };
    const tuesday = { ...entry, fromDate: "2027-03-09", toDate: "2027-03-09", label: "M" };
    const thursday = { ...entry, fromDate: "2027-03-11", toDate: "2027-03-11" };
    assert.deepEqual(lines(mergeTouching([friday, monday, tuesday, thursday])), [
      "2027-03-05..2027-03-08 vacation x L",
      "2027-03-09..2027-03-09 vacation x M",
      "2027-03-11..2027-03-11 vacation x L",
    ]);
  });
});

describe("the holidays filled in", () => {
  test("a new year is filled with the nationwide holidays, the federal state adds its own", () => {
    const { db, year, schoolLevel } = school();
    const codes = () => levelEntries(db, schoolLevel).map((entry) => entry.code);
    assert.ok(codes().includes("christmas-break"));
    assert.ok(!codes().includes("semester-break"));
    fillHolidays(db, year.id, "upper-austria");
    assert.equal(getYear(db, year.id).region, "upper-austria");
    assert.ok(codes().includes("semester-break") && codes().includes("patron-saint"));
  });

  test("filling in again: the cleared autumn break comes back, a name stays, nothing twice", () => {
    const { db, year, schoolLevel } = school();
    fillHolidays(db, year.id, "upper-austria");
    setTimeOff(db, schoolLevel, { from: "2026-10-27", to: "2026-10-31", off: false }, periods);
    const christmas = levelEntries(db, schoolLevel).find((entry) => entry.code === "christmas-break");
    renameTimeOff(db, christmas.id, "Christmas");
    const after = fillHolidays(db, year.id);
    assert.ok(after.some((entry) => entry.code === "autumn-break"));
    assert.equal(after.find((entry) => entry.code === "christmas-break").label, "Christmas");
    const codes = after.map((entry) => entry.code);
    assert.equal(new Set(codes).size, codes.length);
  });

  test("a block cleared in part comes back whole, with its name, as one entry", () => {
    const { db, year, schoolLevel } = school();
    const christmas = levelEntries(db, schoolLevel).find((entry) => entry.code === "christmas-break");
    renameTimeOff(db, christmas.id, "Christmas");
    setTimeOff(db, schoolLevel, { from: "2026-12-28", to: "2027-01-03", off: false }, periods);
    assert.equal(levelEntries(db, schoolLevel).filter((entry) => entry.code === "christmas-break").length, 2);
    fillHolidays(db, year.id);
    const pieces = levelEntries(db, schoolLevel).filter((entry) => entry.code === "christmas-break");
    assert.deepEqual(lines(pieces), ["2026-12-24..2027-01-06 vacation christmas-break Christmas"]);
  });

  test("filling in keeps what the admin entered: a day in part, a free day, other names", () => {
    const { db, year, schoolLevel } = school();
    setTimeOff(db, schoolLevel, { from: "2026-10-30", off: false }, periods);
    setTimeOff(db, schoolLevel, { from: "2026-10-30", fromPeriod: 1, toPeriod: 4, off: true, label: "Sports day" }, periods);
    setTimeOff(db, schoolLevel, { from: "2026-12-28", off: true, label: "Inventory" }, periods);
    fillHolidays(db, year.id);
    const within = (from, to) => lines(levelEntries(db, schoolLevel).filter((entry) => entry.toDate >= from && entry.fromDate <= to));
    assert.deepEqual(within("2026-10-27", "2026-10-31"), [
      "2026-10-27..2026-10-29 vacation autumn-break -",
      "2026-10-30..2026-10-30 p-4 free - Sports day",
      "2026-10-31..2026-10-31 vacation autumn-break -",
    ]);
    assert.deepEqual(within("2026-12-28", "2026-12-28"), ["2026-12-28..2026-12-28 free - Inventory"], "the day marked free stays free");
  });

  test("restored days of a block whose pieces disagree in name stay unnamed", () => {
    const { db, year, schoolLevel } = school();
    setTimeOff(db, schoolLevel, { from: "2026-12-28", to: "2027-01-03", off: false }, periods);
    const [first, second] = levelEntries(db, schoolLevel).filter((entry) => entry.code === "christmas-break");
    renameTimeOff(db, first.id, "Christmas");
    renameTimeOff(db, second.id, "Twelfth Night");
    fillHolidays(db, year.id);
    assert.deepEqual(lines(levelEntries(db, schoolLevel).filter((entry) => entry.code === "christmas-break")), [
      "2026-12-24..2026-12-27 vacation christmas-break Christmas",
      "2026-12-28..2027-01-03 vacation christmas-break -",
      "2027-01-04..2027-01-06 vacation christmas-break Twelfth Night",
    ]);
  });

  test("filling in a complete year changes nothing, ids included", () => {
    const { db, year, schoolLevel } = school();
    fillHolidays(db, year.id, "upper-austria");
    const christmas = levelEntries(db, schoolLevel).find((entry) => entry.code === "christmas-break");
    renameTimeOff(db, christmas.id, "Christmas");
    const before = JSON.stringify(levelEntries(db, schoolLevel));
    fillHolidays(db, year.id);
    assert.equal(JSON.stringify(levelEntries(db, schoolLevel)), before);
  });

  test("the runs: only days nobody holds, a whole block when its code is gone", () => {
    const computed = [{ fromDate: "2026-10-27", toDate: "2026-10-31", kind: "vacation", code: "autumn-break" }];
    const piece = (fromDate, toDate, extra = {}) => ({ fromDate, toDate, fromPeriod: null, toPeriod: null, kind: "vacation", code: "autumn-break", label: null, ...extra });
    assert.deepEqual(lines(missingHolidayRuns([], computed)), ["2026-10-27..2026-10-31 vacation autumn-break -"]);
    assert.deepEqual(lines(missingHolidayRuns([piece("2026-10-28", "2026-10-28", { label: "Autumn" }), piece("2026-10-30", "2026-10-30", { kind: "free", code: null, label: "x", toPeriod: 2 })], computed)), [
      "2026-10-27..2026-10-27 vacation autumn-break Autumn",
      "2026-10-29..2026-10-29 vacation autumn-break Autumn",
      "2026-10-31..2026-10-31 vacation autumn-break Autumn",
    ]);
    assert.deepEqual(missingHolidayRuns([piece("2026-10-27", "2026-10-31")], computed), []);
  });

  test("an unknown federal state is refused", () => {
    const { db, year } = school();
    assert.throws(() => fillHolidays(db, year.id, "bavaria"), (error) => error.key === "exam.errors.calendar.region");
  });

  test("a new year after one with a federal state takes it and is filled", () => {
    const { db, year } = school();
    fillHolidays(db, year.id, "upper-austria");
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-28", endsOn: "2028-07-07" });
    assert.equal(next.region, "upper-austria");
    const semester = levelEntries(db, resolveTarget(db, { yearId: next.id })).find((entry) => entry.code === "semester-break");
    assert.deepEqual([semester.fromDate, semester.toDate], ["2028-02-21", "2028-02-26"]);
  });
});

describe("class, course and the year", () => {
  test("deleting a course or a class removes its time off", () => {
    const { db, year, at } = school();
    const klass = createClass(db, year.id, { name: "1AHIF" });
    const course = createCourse(db, klass.id, { subject: "POS" });
    setTimeOff(db, at({ classId: klass.id }), { from: "2027-03-01", off: true }, periods);
    setTimeOff(db, at({ courseId: course.id }), { from: "2027-03-02", off: true }, periods);
    deleteCourse(db, course.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM time_off WHERE course_id = ?").get(course.id).n, 0);
    deleteClass(db, klass.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM time_off WHERE class_id = ?").get(klass.id).n, 0);
  });

  test("a closed year is shown and refuses every change", () => {
    const db = freshDatabase();
    createYear(db, year2026);
    const old = createYear(db, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-10" });
    const level = resolveTarget(db, { yearId: old.id });
    const held = levelEntries(db, level);
    closeYear(db, old.id, "2026-12-18");
    const closed = resolveTarget(db, { yearId: old.id });
    assert.deepEqual(calendarOf(db, closed), held);
    assert.throws(() => setTimeOff(db, closed, { from: "2026-01-12", off: true }, periods), ConflictError);
    assert.throws(() => renameTimeOff(db, held[0].id, "x"), ConflictError);
    assert.throws(() => fillHolidays(db, old.id, "vienna"), ConflictError);
  });

  test("a course of the next year copies no time off", () => {
    const { db, wmc, at } = school();
    setTimeOff(db, at({ courseId: wmc.id }), { from: "2027-03-02", off: true }, periods);
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-28", endsOn: "2028-07-07" });
    const klass = createClass(db, next.id, { name: "5BHIF" });
    const copy = copyCourse(db, wmc.id, klass.id);
    assert.deepEqual(levelEntries(db, at({ courseId: copy.id })), []);
    assert.deepEqual(levelEntries(db, at({ classId: klass.id })), []);
  });
});

/** `events` as `"from..to kind label"`, for readable diffs. */
const eventLines = (events) => events.map((e) => `${e.fromDate}..${e.toDate} ${e.kind} ${e.label ?? "-"}`);

describe("events (calendar-events)", () => {
  test("the written Matura for a class: its courses see it, its lessons stay", () => {
    const { db, bhif, wmc, at } = school();
    enterLessons(db, wmc.id, "amaier", [{ weekday: 1, period: 2 }], periods);
    setEvent(db, at({ classId: bhif.id }), { from: "2027-05-03", to: "2027-05-07", kind: "matura-written", on: true });
    assert.deepEqual(eventLines(calendarEventsOf(db, { courseId: wmc.id })), ["2027-05-03..2027-05-07 matura-written -"]);
    assert.equal(calendarEventsOf(db, { courseId: wmc.id })[0].level, "class");
    const lessons = datedLessons(db, at({ courseId: wmc.id }), "2027-05-03", "2027-05-03", periods);
    assert.deepEqual(cancelled(lessons, "2027-05-03"), ["WMC 2 held"]);
  });

  test("the school's grade deadline is seen by every class and course; a class sees its courses'", () => {
    const { db, bhif, ahif, wmc, dbi, other, schoolLevel, at } = school();
    setEvent(db, schoolLevel, { from: "2027-06-25", kind: "grade-deadline", on: true });
    setEvent(db, at({ courseId: dbi.id }), { from: "2027-04-20", kind: "other", on: true, label: "Company visit" });
    for (const target of [{ classId: bhif.id }, { classId: ahif.id }, { courseId: wmc.id }, { courseId: other.id }]) {
      assert.ok(calendarEventsOf(db, target).some((event) => event.kind === "grade-deadline" && event.level === "school"));
    }
    assert.deepEqual(eventLines(calendarEventsOf(db, { classId: bhif.id })), ["2027-04-20..2027-04-20 other Company visit", "2027-06-25..2027-06-25 grade-deadline -"]);
    assert.deepEqual(eventLines(calendarEventsOf(db, { courseId: wmc.id })), ["2027-06-25..2027-06-25 grade-deadline -"], "not a sibling course's");
  });

  test("refusals: a grade deadline over two days, outside the year, periods, an unknown kind, a long name", () => {
    const { db, bhif, schoolLevel, at } = school();
    const level = at({ classId: bhif.id });
    const refused = (input, key) => assert.throws(() => setEvent(db, level, { on: true, ...input }), (error) => error.key === key);
    refused({ from: "2027-06-24", to: "2027-06-25", kind: "grade-deadline" }, "exam.errors.calendar.gradeDeadlineSingleDay");
    refused({ from: "2027-07-08", to: "2027-07-12", kind: "other" }, "exam.errors.calendar.outsideYear");
    refused({ from: "2027-05-03", fromPeriod: 2, kind: "other" }, "exam.errors.calendar.eventWholeDays");
    refused({ from: "2027-05-03", kind: "holiday" }, "exam.errors.calendar.eventKind");
    refused({ from: "2027-05-03", kind: "other", label: "x".repeat(61) }, "exam.errors.calendar.label");
    assert.throws(() => setEvent(db, level, { from: "2027-05-03", kind: "other" }), (error) => error.key === "exam.errors.calendar.eventOn");
    assert.deepEqual(levelEvents(db, level), []);
    assert.deepEqual(levelEvents(db, schoolLevel), []);
    assert.throws(
      () => db.prepare("INSERT INTO calendar_event (school_year_id, from_date, to_date, kind) VALUES (?, '2027-06-24', '2027-06-25', 'grade-deadline')").run(schoolLevel.year.id),
      /CHECK/
    );
  });

  test("an event on a day off: the day stays off and holds the event", () => {
    const { db, schoolLevel } = school();
    setTimeOff(db, schoolLevel, { from: "2027-05-27", off: true, kind: "holiday" }, periods);
    setEvent(db, schoolLevel, { from: "2027-05-27", kind: "other", on: true, label: "Open day" });
    assert.ok(calendarOf(db, schoolLevel).some((entry) => entry.fromDate === "2027-05-27"));
    assert.deepEqual(eventLines(levelEvents(db, schoolLevel)), ["2027-05-27..2027-05-27 other Open day"]);
  });

  test("two kinds on one day; clearing one day out of a range keeps the rest with its name", () => {
    const { db, bhif, at } = school();
    const level = at({ classId: bhif.id });
    setEvent(db, level, { from: "2027-05-03", to: "2027-05-07", kind: "matura-written", on: true, label: "Schriftlich" });
    setEvent(db, level, { from: "2027-05-03", kind: "matura-oral", on: true });
    assert.deepEqual(eventLines(levelEvents(db, level)), ["2027-05-03..2027-05-07 matura-written Schriftlich", "2027-05-03..2027-05-03 matura-oral -"]);
    setEvent(db, level, { from: "2027-05-05", kind: "matura-written", on: false });
    assert.deepEqual(eventLines(levelEvents(db, level)), [
      "2027-05-03..2027-05-04 matura-written Schriftlich",
      "2027-05-03..2027-05-03 matura-oral -",
      "2027-05-06..2027-05-07 matura-written Schriftlich",
    ]);
  });

  test("merging across a weekend, not across a weekday, not with another name; grade deadlines never", () => {
    const { db, bhif, schoolLevel, at } = school();
    const level = at({ classId: bhif.id });
    setEvent(db, level, { from: "2027-04-30", kind: "other", on: true, label: "Trip" });
    setEvent(db, level, { from: "2027-05-03", kind: "other", on: true, label: "Trip" });
    assert.deepEqual(eventLines(levelEvents(db, level)), ["2027-04-30..2027-05-03 other Trip"]);
    setEvent(db, level, { from: "2027-05-05", kind: "other", on: true, label: "Trip" });
    setEvent(db, level, { from: "2027-05-06", kind: "other", on: true, label: "Visit" });
    assert.equal(levelEvents(db, level).length, 3);
    setEvent(db, schoolLevel, { from: "2027-02-05", kind: "grade-deadline", on: true });
    setEvent(db, schoolLevel, { from: "2027-02-08", kind: "grade-deadline", on: true });
    assert.equal(levelEvents(db, schoolLevel).length, 2);
    assert.deepEqual(
      eventLines(mergeEvents([{ fromDate: "2027-02-05", toDate: "2027-02-05", kind: "grade-deadline", label: null }, { fromDate: "2027-02-05", toDate: "2027-02-05", kind: "grade-deadline", label: null }])),
      ["2027-02-05..2027-02-05 grade-deadline -"]
    );
  });

  test("marking twice and clearing nothing change nothing, ids included", () => {
    const { db, bhif, at } = school();
    const level = at({ classId: bhif.id });
    const first = setEvent(db, level, { from: "2027-05-03", to: "2027-05-07", kind: "matura-written", on: true });
    assert.deepEqual(setEvent(db, level, { from: "2027-05-03", to: "2027-05-07", kind: "matura-written", on: true }), first);
    assert.deepEqual(setEvent(db, level, { from: "2027-06-01", kind: "matura-oral", on: false }), first);
  });

  test("naming, renaming and removing an event", () => {
    const { db, ahif, at } = school();
    const level = at({ classId: ahif.id });
    const [event] = setEvent(db, level, { from: "2027-04-20", kind: "other", on: true });
    assert.equal(event.label, null);
    assert.equal(renameEvent(db, event.id, "Company visit").label, "Company visit");
    assert.equal(renameEvent(db, event.id, "   ").label, null);
    assert.deepEqual(deleteEvent(db, event.id), []);
    assert.throws(() => renameEvent(db, event.id, "x"), NotFoundError);
  });

  test("deleting a class or a course removes its events; the next year copies none", () => {
    const { db, year, wmc, at } = school();
    const klass = createClass(db, year.id, { name: "1AHIF" });
    const course = createCourse(db, klass.id, { subject: "POS" });
    setEvent(db, at({ classId: klass.id }), { from: "2027-03-01", kind: "other", on: true });
    setEvent(db, at({ courseId: course.id }), { from: "2027-03-02", kind: "other", on: true });
    deleteCourse(db, course.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM calendar_event WHERE course_id = ?").get(course.id).n, 0);
    deleteClass(db, klass.id);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM calendar_event WHERE class_id = ?").get(klass.id).n, 0);

    setEvent(db, at({ courseId: wmc.id }), { from: "2027-03-02", kind: "other", on: true });
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-13", summerStartsOn: "2028-02-28", endsOn: "2028-07-07" });
    const nextClass = createClass(db, next.id, { name: "5BHIF" });
    const copy = copyCourse(db, wmc.id, nextClass.id);
    assert.deepEqual(levelEvents(db, at({ courseId: copy.id })), []);
    assert.deepEqual(levelEvents(db, at({ yearId: next.id })), []);
  });

  test("a closed year shows its events and refuses every change", () => {
    const db = freshDatabase();
    createYear(db, year2026);
    const old = createYear(db, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-16", endsOn: "2026-07-10" });
    const [event] = setEvent(db, resolveTarget(db, { yearId: old.id }), { from: "2026-06-26", kind: "grade-deadline", on: true });
    closeYear(db, old.id, "2026-12-18");
    const closed = resolveTarget(db, { yearId: old.id });
    assert.deepEqual(eventLines(calendarEventsOf(db, closed)), ["2026-06-26..2026-06-26 grade-deadline -"]);
    assert.throws(() => setEvent(db, closed, { from: "2026-06-19", kind: "other", on: true }), ConflictError);
    assert.throws(() => renameEvent(db, event.id, "x"), ConflictError);
    assert.throws(() => deleteEvent(db, event.id), ConflictError);
  });

  test("the grade deadline of a date's semester: the earliest wins, winter's does not reach into summer", () => {
    const year = { startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" };
    const events = [
      { fromDate: "2027-06-25", toDate: "2027-06-25", kind: "grade-deadline", level: "school" },
      { fromDate: "2027-04-30", toDate: "2027-04-30", kind: "grade-deadline", level: "class" },
      { fromDate: "2027-02-05", toDate: "2027-02-05", kind: "grade-deadline", level: "school" },
      { fromDate: "2027-05-03", toDate: "2027-05-07", kind: "matura-written", level: "class" },
    ];
    assert.equal(gradeDeadline(events, year, "2027-05-10"), "2027-04-30");
    assert.equal(gradeDeadline(events, year, "2027-03-01"), "2027-04-30");
    assert.equal(gradeDeadline(events, year, "2026-12-01"), "2027-02-05");
    assert.equal(gradeDeadline(events.slice(0, 1), year, "2027-01-10"), null, "no deadline in winter");
    assert.equal(gradeDeadline([], year, "2027-06-29"), null);
  });

  test("a date picker's mark carries the events of its day beside the lesson's tone", () => {
    const t = (key) => ({ "exam.calendar.events.kinds.maturaWritten": "Matura written", "exam.calendar.events.kinds.gradeDeadline": "Grade deadline" })[key] ?? key;
    const events = [
      { fromDate: "2027-05-03", toDate: "2027-05-07", kind: "matura-written", label: null },
      { fromDate: "2027-06-25", toDate: "2027-06-25", kind: "grade-deadline", label: null },
    ];
    const marks = withEvents((iso) => (iso === "2027-05-03" ? { tone: "own", title: "WMC 2" } : null), events, t);
    assert.deepEqual(marks("2027-05-03"), { tone: "own", title: "WMC 2 · Matura written", events: [{ kind: "matura-written", name: "Matura written" }] });
    assert.deepEqual(marks("2027-06-25"), { tone: null, title: "Grade deadline", events: [{ kind: "grade-deadline", name: "Grade deadline" }] });
    assert.equal(marks("2027-06-24"), null);
    assert.equal(withEvents(null, [], t), null);
  });
});

let servedForEvents;
let servedSchoolForEvents;

describe("the routes", () => {
  /** The module's router on a port of its own, asked as `X-As` with the roles of `X-Role`, with SCHOOL_PERIODS set. */
  async function served(s) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-calendar-routes-"));
    temporaryDirs.push(dir);
    const saved = { path: process.env.EXAM_DB_PATH, periods: process.env.SCHOOL_PERIODS, fetch: global.fetch };
    process.env.EXAM_DB_PATH = s.dbPath;
    process.env.SCHOOL_PERIODS = periods.map((p) => `${p.n}=${p.start}-${p.end}`).join(",");
    const started = await init({ startPage: () => "/index.html", renderHandout: async () => "", directory: () => ({ people: null, state: "unavailable" }) });
    assert.equal(started.active, true, started.reason);
    global.fetch = async (url, options) =>
      String(url).startsWith("http://127.0.0.1") ? saved.fetch(url, options) : { ok: true, json: async () => ({ attributes: { config: [JSON.stringify({ vt: 1 })] } }) };
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      const username = req.get("X-As");
      req.user = {
        name: username,
        preferred_username: username,
        accessToken: "access-token",
        accessTokenDecoded: { preferred_username: username, exp: Date.now() / 1000 + 3600 },
        keycloakConfig: { "auth-server-url": "https://identity.example/", realm: "demo", resource: "safelearn" },
        rolesCalculated: JSON.stringify(Object.fromEntries(req.get("X-Role").split(",").map((role) => [role, true]))),
      };
      req.session = {};
      next();
    });
    app.use("/exam", started.router);
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const ask = async (method, route, { as = "amaier", role = "teacher", body } = {}) => {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/exam/api${route}`, {
        method,
        headers: { "X-As": as, "X-Role": role, "Content-Type": "application/json" },
        body: body && JSON.stringify(body),
      });
      return { status: response.status, token: response.headers.get("Exam-Undo"), body: await response.json() };
    };
    const close = () => {
      server.close();
      global.fetch = saved.fetch;
      for (const [name, value] of [["EXAM_DB_PATH", saved.path], ["SCHOOL_PERIODS", saved.periods]]) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    };
    return { ask, close };
  }

  /** `school()` on a database file the router opens as well. */
  function servedSchool() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-exam-calendar-db-"));
    temporaryDirs.push(dir);
    const dbPath = path.join(dir, "exam.sqlite");
    const { db } = openDatabase(dbPath);
    openDatabases.push(db);
    const year = createYear(db, year2026);
    const bhif = createClass(db, year.id, { name: "4BHIF" });
    const wmc = createCourse(db, bhif.id, { subject: "WMC" });
    db.prepare("INSERT INTO class_teacher (class_id, username) VALUES (?, 'amaier')").run(bhif.id);
    return { db, dbPath, year, bhif, wmc };
  }
  servedForEvents = served;
  servedSchoolForEvents = servedSchool;

  test("the rights of every route for a teacher of the class, a teacher outside it, an admin and a student", async () => {
    const s = servedSchool();
    const { ask, close } = await served(s);
    try {
      const week = { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" };
      // Reading: every teacher reads the school's; the class only who sees it; a student nothing.
      assert.equal((await ask("GET", `/calendar?year=${s.year.id}`, { as: "tdent" })).status, 200);
      assert.equal((await ask("GET", `/calendar?class=${s.bhif.id}`, { as: "tdent" })).status, 404);
      assert.equal((await ask("GET", `/calendar?course=${s.wmc.id}`, { as: "tdent" })).status, 404);
      assert.equal((await ask("GET", `/calendar?class=${s.bhif.id}`, { as: "kstudent", role: "student" })).status, 403);
      const read = await ask("GET", `/calendar?class=${s.bhif.id}`);
      assert.equal(read.status, 200);
      assert.equal(read.body.canWrite, true);
      assert.ok(read.body.entries.some((entry) => entry.code === "christmas-break" && entry.level === "school"));
      // Writing the school's level: an admin only.
      assert.equal((await ask("PUT", `/calendar?year=${s.year.id}`, { body: week })).status, 403);
      assert.equal((await ask("GET", `/calendar?year=${s.year.id}`)).body.canWrite, false);
      assert.equal((await ask("PUT", `/calendar?year=${s.year.id}`, { as: "root", role: "teacher,admin", body: { from: "2026-12-07", off: true } })).status, 200);
      assert.equal((await ask("POST", `/years/${s.year.id}/holidays`, { body: { region: "upper-austria" } })).status, 403);
      const filled = await ask("POST", `/years/${s.year.id}/holidays`, { as: "root", role: "teacher,admin", body: { region: "upper-austria" } });
      assert.equal(filled.status, 200);
      assert.equal(filled.body.year.region, "upper-austria");
      // A class's level: the class's teacher and an admin; nobody else.
      assert.equal((await ask("PUT", `/calendar?class=${s.bhif.id}`, { as: "tdent", body: week })).status, 404);
      assert.equal((await ask("PUT", `/calendar?class=${s.bhif.id}`, { as: "kstudent", role: "student", body: week })).status, 403);
      const marked = await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: week });
      assert.equal(marked.status, 200);
      const entry = marked.body.entries.find((candidate) => candidate.level === "class");
      assert.equal(entry.label, "Ski course");
      // The name: the class's teachers.
      assert.equal((await ask("PATCH", `/time-off/${entry.id}`, { as: "tdent", body: { label: "x" } })).status, 404);
      assert.equal((await ask("PATCH", `/time-off/${entry.id}`, { body: { label: "Skikurs" } })).body.label, "Skikurs");
      // The kind: the school's level only, by marking and by PATCH.
      const autonomous = await ask("PUT", `/calendar?year=${s.year.id}`, { as: "root", role: "teacher,admin", body: { from: "2027-05-07", off: true, kind: "vacation", label: "Schulautonomer Tag" } });
      assert.equal(autonomous.status, 200);
      const day = autonomous.body.entries.find((candidate) => candidate.fromDate === "2027-05-07");
      assert.equal(day.kind, "vacation");
      assert.equal((await ask("PUT", `/calendar?year=${s.year.id}`, { body: { from: "2027-05-10", off: true, kind: "vacation" } })).status, 403, "a teacher who is no admin");
      assert.equal((await ask("PATCH", `/time-off/${day.id}`, { body: { kind: "holiday" } })).status, 403, "a teacher who is no admin");
      const patched = await ask("PATCH", `/time-off/${day.id}`, { as: "root", role: "teacher,admin", body: { kind: "holiday" } });
      assert.deepEqual([patched.status, patched.body.kind, patched.body.label, patched.body.fromDate], [200, "holiday", "Schulautonomer Tag", "2027-05-07"]);
      const both = await ask("PATCH", `/time-off/${day.id}`, { as: "root", role: "teacher,admin", body: { kind: "vacation", label: "SA" } });
      assert.deepEqual([both.body.kind, both.body.label], ["vacation", "SA"]);
      assert.equal((await ask("PATCH", `/time-off/${day.id}`, { as: "root", role: "teacher,admin", body: {} })).status, 400, "neither a name nor a kind");
      const classKind = await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: { from: "2027-03-08", off: true, kind: "vacation" } });
      assert.equal(classKind.status, 400);
      assert.ok(!classKind.token);
      const belowPatch = await ask("PATCH", `/time-off/${entry.id}`, { body: { kind: "vacation", label: "not stored" } });
      assert.equal(belowPatch.status, 400);
      assert.equal(levelEntries(s.db, resolveTarget(s.db, { classId: s.bhif.id }))[0].label, "Skikurs", "a refused kind stores no name");
      // Refusals answer 400 with the reason.
      const outside = await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: { from: "2027-07-05", to: "2027-07-16", off: true } });
      assert.equal(outside.status, 400);
      assert.match(outside.body.error, /2026\/27/);
    } finally {
      close();
    }
  });

  test("Undo after marking, after clearing, and refused after a second change", async () => {
    const s = servedSchool();
    const { ask, close } = await served(s);
    const classEntries = () => levelEntries(s.db, resolveTarget(s.db, { classId: s.bhif.id })).map((e) => `${e.fromDate}..${e.toDate} ${e.label ?? "-"}`);
    try {
      const marked = await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" } });
      assert.ok(marked.token);
      assert.deepEqual((await ask("POST", `/undo/${marked.token}`)).body, { undone: true });
      assert.deepEqual(classEntries(), []);

      await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: { from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" } });
      const cleared = await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: { from: "2027-03-01", to: "2027-03-05", off: false } });
      assert.deepEqual(classEntries(), []);
      assert.equal((await ask("POST", `/undo/${cleared.token}`)).status, 200);
      assert.deepEqual(classEntries(), ["2027-03-01..2027-03-05 Ski course"], "the week back with its name");

      const again = await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: { from: "2027-03-03", off: false } });
      await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: { from: "2027-03-10", off: true } });
      assert.equal((await ask("POST", `/undo/${again.token}`)).status, 409, "the level moved on");
      assert.equal((await ask("PUT", `/calendar?class=${s.bhif.id}`, { body: { from: "2027-03-10", off: true } })).token, null, "nothing changed, nothing to take back");

      // Undo of a mark with a kind brings back what was there, kinds included.
      const schoolLines = () => levelEntries(s.db, resolveTarget(s.db, { yearId: s.year.id })).filter((e) => e.fromDate <= "2026-12-08" && e.toDate >= "2026-12-08").map((e) => `${e.kind} ${e.code ?? "-"} ${e.label ?? "-"}`);
      const beforeKind = schoolLines();
      assert.deepEqual(beforeKind, ["holiday immaculate-conception -"]);
      const overHoliday = await ask("PUT", `/calendar?year=${s.year.id}`, { as: "root", role: "teacher,admin", body: { from: "2026-12-08", off: true, kind: "vacation", label: "Bridge" } });
      assert.deepEqual(schoolLines(), ["vacation - Bridge"]);
      assert.equal((await ask("POST", `/undo/${overHoliday.token}`, { as: "root", role: "teacher,admin" })).status, 200);
      assert.deepEqual(schoolLines(), beforeKind);

      // The school's level is undone by an admin only.
      const day = await ask("PUT", `/calendar?year=${s.year.id}`, { as: "root", role: "teacher,admin", body: { from: "2026-12-07", off: true } });
      assert.equal((await ask("POST", `/undo/${day.token}`, { as: "root", role: "teacher,admin" })).status, 200);
    } finally {
      close();
    }
  });
});

describe("the event routes (calendar-events)", () => {
  test("the rights of every event route, the same as for time off, and Undo after marking and after removing", async () => {
    const s = servedSchoolForEvents();
    const { ask, close } = await servedForEvents(s);
    const classEvents = () => levelEvents(s.db, resolveTarget(s.db, { classId: s.bhif.id })).map((e) => `${e.fromDate}..${e.toDate} ${e.kind} ${e.label ?? "-"}`);
    try {
      const matura = { from: "2027-05-03", to: "2027-05-07", kind: "matura-written", on: true };
      // The school's level: an admin's, for events as for time off.
      const deadline = { from: "2027-06-25", kind: "grade-deadline", on: true };
      assert.equal((await ask("PUT", `/calendar/events?year=${s.year.id}`, { body: deadline })).status, 403);
      assert.equal((await ask("PUT", `/calendar?year=${s.year.id}`, { body: { from: "2027-06-25", off: true } })).status, 403);
      const set = await ask("PUT", `/calendar/events?year=${s.year.id}`, { as: "root", role: "teacher,admin", body: deadline });
      assert.equal(set.status, 200);
      assert.deepEqual(set.body.events.map((e) => [e.level, e.kind, e.fromDate]), [["school", "grade-deadline", "2027-06-25"]]);
      assert.equal((await ask("PUT", `/calendar/events?year=${s.year.id}`, { as: "root", role: "teacher,admin", body: { ...deadline, from: "2027-06-24", to: "2027-06-25" } })).status, 400);
      // A class's level: its teacher; not found for another teacher; refused for a student.
      assert.equal((await ask("PUT", `/calendar/events?class=${s.bhif.id}`, { as: "tdent", body: matura })).status, 404);
      assert.equal((await ask("PUT", `/calendar/events?class=${s.bhif.id}`, { as: "kstudent", role: "student", body: matura })).status, 403);
      assert.equal((await ask("PUT", `/calendar/events?course=${s.wmc.id}`, { as: "tdent", body: matura })).status, 404);
      const marked = await ask("PUT", `/calendar/events?class=${s.bhif.id}`, { body: matura });
      assert.equal(marked.status, 200);
      assert.ok(marked.token, "marking offers Undo");
      assert.deepEqual(marked.body.events.map((e) => e.level).sort(), ["class", "school"], "the class's view holds its own and the school's");
      assert.equal((await ask("POST", `/undo/${marked.token}`)).status, 200);
      assert.deepEqual(classEvents(), []);
      // The name and Remove, with Undo bringing the event back with its name.
      const again = await ask("PUT", `/calendar/events?class=${s.bhif.id}`, { body: matura });
      const event = again.body.events.find((e) => e.level === "class");
      assert.equal((await ask("PATCH", `/calendar/events/${event.id}`, { as: "tdent", body: { label: "x" } })).status, 404);
      assert.equal((await ask("PATCH", `/calendar/events/${event.id}`, { body: { label: "Schriftliche Reife" } })).body.label, "Schriftliche Reife");
      assert.equal((await ask("DELETE", `/calendar/events/${event.id}`, { as: "tdent" })).status, 404);
      const removed = await ask("DELETE", `/calendar/events/${event.id}`);
      assert.equal(removed.status, 200);
      assert.deepEqual(classEvents(), []);
      assert.equal((await ask("POST", `/undo/${removed.token}`)).status, 200);
      assert.deepEqual(classEvents(), ["2027-05-03..2027-05-07 matura-written Schriftliche Reife"]);
      // A student reads no calendar.
      assert.equal((await ask("GET", `/calendar?class=${s.bhif.id}`, { as: "kstudent", role: "student" })).status, 403);
      // The course's payloads carry what the course sees.
      const course = await ask("GET", `/courses/${s.wmc.id}`);
      assert.deepEqual(course.body.events.map((e) => e.kind).sort(), ["grade-deadline", "matura-written"]);
    } finally {
      close();
    }
  });
});

describe("rights and the dated lessons", () => {
  test("the school's level is written by an admin only, a class by whoever sees it", () => {
    const { bhif, schoolLevel, at } = school();
    const teacher = { scope: { all: false, classIds: new Set([bhif.id]) }, admin: false };
    const outsider = { scope: { all: false, classIds: new Set() }, admin: false };
    checkAccess(schoolLevel, teacher);
    assert.throws(() => checkAccess(schoolLevel, teacher, { write: true }), ForbiddenError);
    checkAccess(schoolLevel, { scope: { all: true }, admin: true }, { write: true });
    checkAccess(at({ classId: bhif.id }), teacher, { write: true });
    assert.throws(() => checkAccess(at({ classId: bhif.id }), outsider), NotFoundError);
  });

  test("the next lesson after the holidays", () => {
    const { db, year, wmc, at } = school();
    fillHolidays(db, year.id, "upper-austria");
    enterLessons(db, wmc.id, "amaier", [{ weekday: 1, period: 2 }], periods);
    const lessons = datedLessons(db, at({ courseId: wmc.id }), "2026-12-21", "2027-01-15", periods);
    assert.deepEqual(
      lessons.map((lesson) => `${lesson.date} ${lesson.cancelled ? lesson.cancelledBy.code : "held"}`),
      ["2026-12-21 held", "2026-12-28 christmas-break", "2027-01-04 christmas-break", "2027-01-11 held"]
    );
    assert.deepEqual([lessons[0].start, lessons[0].end, lessons[0].username], ["08:55", "09:45", "amaier"]);
  });

  test("at most 366 days, nothing without periods or for the school", () => {
    const { db, wmc, schoolLevel, at } = school();
    assert.throws(() => datedLessons(db, at({ courseId: wmc.id }), "2026-09-14", "2027-09-15", periods), (error) => error.key === "exam.errors.calendar.rangeTooLong");
    assert.deepEqual(datedLessons(db, at({ courseId: wmc.id }), "2026-09-14", "2026-09-20", []), []);
    assert.deepEqual(datedLessons(db, schoolLevel, "2026-09-14", "2026-09-20", periods), []);
  });

  test("a target names exactly one level", () => {
    const { db, year, bhif } = school();
    assert.throws(() => resolveTarget(db, { yearId: year.id, classId: bhif.id }), (error) => error.key === "exam.errors.calendar.oneLevel");
    assert.throws(() => resolveTarget(db, { classId: 99999 }), NotFoundError);
  });
});
