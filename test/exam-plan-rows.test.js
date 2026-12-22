// A lesson plan's rows (planning-page-insights D5): calendar weeks with a
// course's dates, teaching weeks without; the fit into the year; the lesson
// the page opens at. No browser, no server.
import test from "node:test";
import assert from "node:assert/strict";

import { countedRows, datedRows, fitOf, openingLesson } from "../exam/client/plan-rows.js";

const lesson = (date, period = 1) => ({ date, period, weekday: ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1, start: "08:00", end: "08:50" });
/** A row in short: a week as its Monday and cells, time off as its label, lessons beyond as their cells. */
const short = (row) => (row.kind === "off" ? row.off.label : row.kind === "beyond" ? ["beyond", ...row.cells] : [row.monday, ...row.cells]);

test("the Christmas break stands between two weeks, each lesson in its weekday's column", () => {
  const rows = datedRows({
    count: 2,
    lessons: [lesson("2026-12-23"), lesson("2027-01-07")],
    columns: [{ weekday: 3, period: 1 }, { weekday: 4, period: 1 }],
    off: [{ after: 1, label: "Christmas" }],
  });
  assert.deepEqual(rows.map(short), [["2026-12-21", 0, null], "Christmas", ["2027-01-04", null, 1]]);
  assert.ok(rows.filter((row) => row.kind === "week").every((row) => !row.parted));
});

test("a day off within a week parts it into two rows of the same Monday", () => {
  const rows = datedRows({
    count: 3,
    lessons: [lesson("2026-10-26"), lesson("2026-10-30"), lesson("2026-11-02")],
    columns: [{ weekday: 1, period: 1 }, { weekday: 3, period: 1 }, { weekday: 5, period: 1 }],
    off: [{ after: 1, label: "Conference" }],
  });
  assert.deepEqual(rows.map(short), [["2026-10-26", 0, null, null], "Conference", ["2026-10-26", null, null, 1], ["2026-11-02", 2, null, null]]);
  assert.deepEqual(rows.map((row) => row.parted), [true, undefined, true, false]);
});

test("four lessons a week stand in one row of four columns, and the fifth begins the next week", () => {
  const week = (monday, thursday) => [lesson(monday, 1), lesson(monday, 2), lesson(thursday, 3), lesson(thursday, 4)];
  const rows = datedRows({
    count: 5,
    lessons: [...week("2026-09-14", "2026-09-17"), ...week("2026-09-21", "2026-09-24")],
    columns: [{ weekday: 1, period: 1 }, { weekday: 1, period: 2 }, { weekday: 4, period: 3 }, { weekday: 4, period: 4 }],
  });
  assert.deepEqual(rows.map(short), [["2026-09-14", 0, 1, 2, 3], ["2026-09-21", 4, null, null, null]]);
});

test("a week without a planned lesson has no row, and time off beyond the plan's end none either", () => {
  const rows = datedRows({
    count: 2,
    lessons: [lesson("2026-09-14"), lesson("2026-09-28"), lesson("2026-10-05"), lesson("2026-10-12")],
    columns: [{ weekday: 1, period: 1 }],
    off: [{ after: 3, label: "Later" }],
  });
  assert.deepEqual(rows.map(short), [["2026-09-14", 0], ["2026-09-28", 1]]);
});

test("lessons beyond the course's last follow in rows as wide as the course's, after the time off that ends the semester", () => {
  const rows = datedRows({
    count: 5,
    lessons: [lesson("2027-02-01", 1), lesson("2027-02-01", 2)],
    columns: [{ weekday: 1, period: 1 }, { weekday: 1, period: 2 }],
    off: [{ after: 2, label: "Semester break" }],
  });
  assert.deepEqual(rows.map(short), [["2027-02-01", 0, 1], "Semester break", ["beyond", 2, 3], ["beyond", 4, null]]);
});

test("a semester without lessons has no rows, with and without dates", () => {
  assert.deepEqual(datedRows({ count: 0, lessons: [lesson("2026-09-14")], columns: [{ weekday: 1, period: 1 }], off: [{ after: 0, label: "Before" }] }), []);
  assert.deepEqual(countedRows({ count: 0, perWeek: 3 }), []);
});

test("a semester in which the course has no lesson at all: every planned lesson is beyond", () => {
  assert.deepEqual(datedRows({ count: 2, lessons: [], columns: [{ weekday: 1, period: 1 }] }).map(short), [["beyond", 0], ["beyond", 1]]);
});

test("without dates the lessons stand in teaching weeks of the plan's lessons a week", () => {
  assert.deepEqual(countedRows({ count: 5, perWeek: 3 }), [
    { kind: "week", number: 1, cells: [0, 1, 2] },
    { kind: "week", number: 2, cells: [3, 4, null] },
  ]);
  assert.equal(countedRows({ count: 54, perWeek: 2 }).length, 27);
});

test("the fit: lessons left open, exactly, too many", () => {
  assert.deepEqual(fitOf(30, 58), { planned: 30, takePlace: 58, open: 28, over: 0 });
  assert.deepEqual(fitOf(54, 54), { planned: 54, takePlace: 54, open: 0, over: 0 });
  assert.deepEqual(fitOf(60, 54), { planned: 60, takePlace: 54, open: 0, over: 6 });
});

test("the page opens at this week's first lesson, else the next, else the last, and at its top after the year", () => {
  const lessons = [lesson("2026-12-14", 1), lesson("2026-12-14", 4), lesson("2026-12-21", 1), lesson("2027-01-11", 1), lesson("2027-05-20", 1)];
  const at = (date, time = "15:00") => openingLesson(lessons, { date, time }, { endsOn: "2027-07-09" })?.date ?? null;
  assert.equal(openingLesson(lessons, { date: "2026-12-19", time: "15:00" }), lessons[0], "Saturday: the week's first, though it is past");
  assert.equal(at("2026-12-30"), "2027-01-11", "in the holidays the next one");
  assert.equal(at("2027-06-10"), "2027-05-20", "after the plan's last lesson that one");
  assert.equal(at("2026-09-01"), "2026-12-14", "before the school year the first");
  assert.equal(at("2027-07-10"), null, "after the school year none");
  assert.equal(openingLesson([], { date: "2026-12-19", time: "15:00" }), null);
});
