// The time of a dated lesson (planning-bricks D5): past, running, next, the
// next moment a mark changes, and the school's clock carried forward. No
// browser, no server.
import test from "node:test";
import assert from "node:assert/strict";

import { followClock, hasEnded, lessonState, mondayOf, nextBoundary, nextLesson, schoolClock } from "../exam/client/lesson-time.js";

const monday = [
  { date: "2026-12-14", period: 1, start: "08:00", end: "08:50" },
  { date: "2026-12-14", period: 4, start: "10:55", end: "11:45" },
  { date: "2026-12-14", period: 5, start: "11:50", end: "12:40" },
];
const nextMonday = [
  { date: "2026-12-21", period: 1, start: "08:00", end: "08:50" },
  { date: "2026-12-21", period: 4, start: "10:55", end: "11:45", cancelled: true },
];
const all = [...monday, ...nextMonday];

test("on Saturday the week's lessons are past and the next is next Monday's first", () => {
  const now = { date: "2026-12-19", time: "15:00" };
  assert.deepEqual(monday.map((lesson) => lessonState(lesson, now)), ["past", "past", "past"]);
  assert.equal(nextLesson(all, now), nextMonday[0]);
});

test("during period 4: period 1 is past, period 4 runs, period 5 has no state, and nothing is next", () => {
  const now = { date: "2026-12-14", time: "11:10" };
  assert.deepEqual(monday.map((lesson) => lessonState(lesson, now)), ["past", "now", null]);
  assert.equal(nextLesson(all, now), null);
});

test("a lesson is past from its end on, and running from its start on", () => {
  assert.equal(lessonState(monday[0], { date: "2026-12-14", time: "08:50" }), "past");
  assert.equal(lessonState(monday[0], { date: "2026-12-14", time: "08:49" }), "now");
  assert.equal(lessonState(monday[0], { date: "2026-12-14", time: "08:00" }), "now");
  assert.equal(lessonState(monday[0], { date: "2026-12-14", time: "07:59" }), null);
});

test("between two lessons the next is the next one that takes place", () => {
  const now = { date: "2026-12-14", time: "11:46" };
  assert.equal(nextLesson(all, now), monday[2]);
});

test("a cancelled lesson has no state and is never next", () => {
  const cancelled = { ...monday[1], cancelled: true };
  assert.equal(lessonState(cancelled, { date: "2026-12-19", time: "15:00" }), null);
  assert.equal(nextLesson([cancelled, monday[2]], { date: "2026-12-14", time: "09:00" }), monday[2]);
});

test("the next boundary is the next start or end today, else midnight", () => {
  assert.equal(nextBoundary(monday, { date: "2026-12-14", time: "11:10" }), 35 * 60_000, "the end of period 4 at 11:45");
  assert.equal(nextBoundary(monday, { date: "2026-12-14", time: "11:45" }, 30), 5 * 60_000 - 30_000, "the start of period 5, half a minute gone");
  assert.equal(nextBoundary(monday, { date: "2026-12-14", time: "13:00" }), 11 * 60 * 60_000, "midnight");
  assert.equal(nextBoundary(monday, { date: "2026-12-19", time: "23:59" }), 60_000);
});

test("the Monday of a week", () => {
  assert.equal(mondayOf("2026-12-19"), "2026-12-14");
  assert.equal(mondayOf("2026-12-14"), "2026-12-14");
  assert.equal(mondayOf("2026-12-20"), "2026-12-14");
  assert.equal(mondayOf("2027-01-01"), "2026-12-28");
});

test("the school's clock moves on from the server's answer, across midnight, whatever the browser's clock says", () => {
  const clock = schoolClock({ date: "2026-12-14", time: "23:58" }, 1_000_000);
  assert.deepEqual(clock.current(1_000_000), { date: "2026-12-14", time: "23:58", seconds: 0 });
  assert.deepEqual(clock.current(1_000_000 + 90_000), { date: "2026-12-14", time: "23:59", seconds: 30 });
  assert.deepEqual(clock.current(1_000_000 + 3 * 60_000), { date: "2026-12-15", time: "00:01", seconds: 0 });
  assert.deepEqual(clock.current(0), { date: "2026-12-14", time: "23:58", seconds: 0 }, "never before the answer");
});

test("following the clock calls the update at the boundary and stops when asked", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  const clock = schoolClock({ date: "2026-12-14", time: "11:44" }, 0);
  const seen = [];
  const stop = followClock(clock, () => monday, (now) => seen.push(now.time));
  t.mock.timers.tick(59_000);
  assert.deepEqual(seen, [], "not before the minute turns");
  t.mock.timers.tick(2_000);
  assert.deepEqual(seen, ["11:45"]);
  stop();
  t.mock.timers.tick(10 * 60_000);
  assert.deepEqual(seen, ["11:45"], "stopped");
});

test("a lesson has ended once its end has passed, cancelled or not", () => {
  const cancelled = { ...monday[1], cancelled: true };
  assert.equal(hasEnded(cancelled, { date: "2026-12-19", time: "15:00" }), true);
  assert.equal(hasEnded({ ...cancelled, date: "2026-12-21" }, { date: "2026-12-19", time: "15:00" }), false);
  assert.equal(hasEnded({ ...cancelled, date: "2026-12-21" }, { date: "2026-12-21", time: cancelled.end }), true);
});
