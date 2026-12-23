/**
 * The rows of the reader's lesson log view (`reader-lesson-guide`) from the
 * weeks the server answers: school holidays as one row, a day off once, and a
 * lesson nothing is planned in only where its day shows nothing else. No DOM.
 */

const nameKey = (reason) => `${reason.kind}|${reason.code ?? ""}|${reason.label ?? ""}`;

/** Whether a lesson that takes place has something to show. */
const holds = (lesson) => lesson.entries.length > 0 || lesson.tasks.length > 0;

/**
 * The school holidays among the cancelled lessons `run`, which follow each
 * other without one that takes place: `{ reason, from, to }` each. A break cut
 * in two by a public holiday has one name and is one.
 */
function breaksOf(run) {
  const breaks = new Map();
  for (const { reason } of run) {
    if (reason?.kind !== "vacation") continue;
    const key = nameKey(reason);
    const same = breaks.get(key);
    if (!same) breaks.set(key, { reason, from: reason.fromDate, to: reason.toDate });
    else {
      if (reason.fromDate < same.from) same.from = reason.fromDate;
      if (reason.toDate > same.to) same.to = reason.toDate;
    }
  }
  return [...breaks.values()].filter(({ from, to }) => from < to);
}

/** The lessons of one day that take place, those with nothing in them joined to the one beside them. */
function joined(lessons) {
  if (!lessons.some(holds)) return lessons.slice(0, 1).map((lesson) => ({ ...lesson, periods: [lesson.period, lesson.period] }));
  const rows = lessons.filter(holds).map((lesson) => ({ ...lesson, periods: [lesson.period, lesson.period] }));
  for (const lesson of lessons.filter((each) => !holds(each))) {
    const before = rows.find((row) => row.periods[1] === lesson.period - 1);
    const after = rows.find((row) => row.periods[0] === lesson.period + 1);
    if (before) {
      before.end = lesson.end;
      before.periods[1] = lesson.period;
    } else if (after) {
      after.start = lesson.start;
      after.periods[0] = lesson.period;
    }
  }
  return rows;
}

/**
 * `[{ start, number, rows }]` of `weeks`; a row is `{ kind: "off", reason,
 * from, to }` or `{ kind: "lesson", periods, ...lesson }`, `periods` the first
 * and the last the row stands for. A break stands in the week of its first
 * lesson, and a week left without a row is left out.
 */
export function guideRows(weeks) {
  const lessons = weeks.flatMap((week) => week.lessons);
  const breakOf = new Map();
  for (let index = 0; index < lessons.length; index += 1) {
    if (lessons[index].takesPlace) continue;
    let end = index;
    while (end < lessons.length && !lessons[end].takesPlace) end += 1;
    const run = lessons.slice(index, end);
    const breaks = breaksOf(run);
    for (const lesson of run) breakOf.set(lesson, breaks.find(({ from, to }) => lesson.date >= from && lesson.date <= to) ?? null);
    index = end;
  }
  const shown = new Set();
  return weeks
    .map(({ start, number, lessons: inWeek }) => {
      const rows = [];
      for (const date of new Set(inWeek.map((lesson) => lesson.date))) {
        const day = inWeek.filter((lesson) => lesson.date === date);
        for (const lesson of day.filter((each) => !each.takesPlace)) {
          const held = breakOf.get(lesson);
          const key = held ?? `${date}|${lesson.reason ? nameKey(lesson.reason) : ""}`;
          if (shown.has(key)) continue;
          shown.add(key);
          rows.push({ kind: "off", reason: lesson.reason, from: date, to: date, ...held });
        }
        rows.push(...joined(day.filter((each) => each.takesPlace)).map((lesson) => ({ kind: "lesson", ...lesson })));
      }
      return { start, number, rows };
    })
    .filter((week) => week.rows.length > 0);
}
