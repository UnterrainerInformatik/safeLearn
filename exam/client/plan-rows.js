/**
 * How a lesson plan's semester is laid out in rows (`lesson-forecast`,
 * planning-page-insights design D5): with a course's dates in the calendar
 * weeks its lessons fall in, each in the column of its weekday and period,
 * without them in teaching weeks of the plan's lessons a week. Also whether
 * the plan fits the year, and the lesson the page opens at. No DOM.
 */

import { lessonState, mondayOf, nextLesson } from "./lesson-time.js";

/**
 * The rows of a semester of `count` planned lessons on the course's `lessons`
 * that take place (`{ date, weekday, period }`, in order), in `columns`
 * (`{ weekday, period }`), with `off` the time off between them (`after` so
 * many lessons):
 *
 *   { kind: "week", monday, cells, parted }  a cell per column: a lesson's
 *                                            index, or null; `parted` when time
 *                                            off cuts the week in several rows
 *   { kind: "off", off }                     time off, before what follows it
 *   { kind: "beyond", cells }                lessons the course has no date for
 *
 * A week without a planned lesson has no row, and time off that lies later
 * than the first place after the last planned lesson is left out.
 */
export function datedRows({ count, lessons, columns, off = [] }) {
  const width = Math.max(1, columns.length);
  const columnOf = (lesson) => columns.findIndex((column) => column.weekday === lesson.weekday && column.period === lesson.period);
  const rows = [];
  const dated = Math.min(count, lessons.length);
  let row = null;
  for (let index = 0; index < dated; index += 1) {
    const cut = off.filter((each) => each.after === index);
    rows.push(...cut.map((each) => ({ kind: "off", off: each })));
    const monday = mondayOf(lessons[index].date);
    if (!row || row.monday !== monday || cut.length > 0) {
      const parted = row?.monday === monday;
      if (parted) row.parted = true;
      row = { kind: "week", monday, cells: Array(width).fill(null), parted };
      rows.push(row);
    }
    row.cells[columnOf(lessons[index])] = index;
  }
  // What follows the last dated lesson, such as the semester break.
  if (count > 0) rows.push(...off.filter((each) => each.after === dated).map((each) => ({ kind: "off", off: each })));
  for (let start = dated; start < count; start += width) {
    rows.push({ kind: "beyond", cells: Array.from({ length: width }, (_, column) => (start + column < count ? start + column : null)) });
  }
  return rows;
}

/** The rows of a semester without dates: `{ kind: "week", number, cells }`, `perWeek` lessons a row, the last one filled up with null. */
export function countedRows({ count, perWeek }) {
  return Array.from({ length: Math.ceil(count / perWeek) }, (_, week) => ({
    kind: "week",
    number: week + 1,
    cells: Array.from({ length: perWeek }, (_, column) => (week * perWeek + column < count ? week * perWeek + column : null)),
  }));
}

/** Whether `planned` lessons fit the `takePlace` the course has: how many of these stay `open`, or by how many the plan is `over`. */
export function fitOf(planned, takePlace) {
  return { planned, takePlace, open: Math.max(0, takePlace - planned), over: Math.max(0, planned - takePlace) };
}

/**
 * The lesson of `lessons` (the plan's dated ones, across the semesters, in
 * order) to open the page at by the school's clock `now`: the first of the
 * current week, else the one that runs or comes next, else the last. Null
 * without a dated lesson and once the school year is over (`endsOn`): the page
 * then opens at its top.
 */
export function openingLesson(lessons, now, { endsOn = null } = {}) {
  if (lessons.length === 0 || (endsOn && now.date > endsOn)) return null;
  const monday = mondayOf(now.date);
  return (
    lessons.find((lesson) => mondayOf(lesson.date) === monday) ??
    lessons.find((lesson) => lessonState(lesson, now) === "now") ??
    nextLesson(lessons, now) ??
    lessons.at(-1)
  );
}
