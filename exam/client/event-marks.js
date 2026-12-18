/**
 * Events in the date pickers and the grade-deadline hint (`calendar-events`,
 * design D6, D7). Free of DOM code and of the page's `t`, which callers pass,
 * so the unit checks and the server can use it as well.
 */

import { eventName } from "./calendar-names.js";

/** The events of `events` that lie on the ISO date `iso`, in the order given. */
export function eventsOn(events, iso) {
  return (events ?? []).filter((event) => event.fromDate <= iso && iso <= event.toDate);
}

/**
 * `marks` - a date picker's function from an ISO date to null or `{ tone,
 * title }`, or none - with the events of each day added (design D6): a day
 * with events answers `{ tone, title, events: [{ kind, name }] }`, the
 * events' names joined into the title after the day's own. Null when there
 * is nothing to mark at all.
 */
export function withEvents(marks, events, t) {
  if (!events || events.length === 0) return marks ?? null;
  return (iso) => {
    const own = marks?.(iso) ?? null;
    const held = eventsOn(events, iso).map((event) => ({ kind: event.kind, name: eventName(event, t) }));
    if (held.length === 0) return own;
    const title = [own?.title, ...held.map((event) => event.name)].filter(Boolean).join(" · ");
    return { tone: own?.tone ?? null, title, events: held };
  };
}

/**
 * The grade deadline for the ISO date `iso` (design D7): the earliest
 * grade-deadline among `events` within the semester of `iso` - winter from
 * the year's first day to the day before `summerStartsOn`, summer from that
 * day to the year's last - or null without one.
 */
export function gradeDeadline(events, year, iso) {
  const { startsOn, summerStartsOn, endsOn } = year ?? {};
  if (!iso || !startsOn || !summerStartsOn || !endsOn) return null;
  const [from, to] = iso < summerStartsOn ? [startsOn, summerStartsOn] : [summerStartsOn, null];
  const within = (date) => date >= from && (to === null ? date <= endsOn : date < to);
  const deadlines = (events ?? []).filter((event) => event.kind === "grade-deadline" && within(event.fromDate)).map((event) => event.fromDate);
  return deadlines.length === 0 ? null : deadlines.sort()[0];
}

/** Whether `iso` lies after the grade deadline of its semester; answers that deadline or null. */
export function afterGradeDeadline(events, year, iso) {
  const deadline = gradeDeadline(events, year, iso);
  return deadline !== null && iso > deadline ? deadline : null;
}
