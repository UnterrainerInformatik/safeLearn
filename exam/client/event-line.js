/**
 * An event named in a list (`calendar-events`, design D8): its kind's mark,
 * its name, where it comes from when that is said, and its dates. The start
 * page's "Your next lessons" and a week's Info in the lesson log share it.
 */

import { format, h, t } from "./frame.js";
import { eventKindName, eventMark, eventName } from "./calendar-names.js";

/** "3.5.2027" or "3.5.2027 – 7.5.2027". */
export function eventDates(event) {
  return event.fromDate === event.toDate ? format.date(event.fromDate) : `${format.date(event.fromDate)} – ${format.date(event.toDate)}`;
}

/**
 * The event as one line: `where` - a class or course, or null - after the
 * name, the dates last. A named event says its kind, too, for a screen reader
 * and a tooltip.
 */
export function eventLine(event, { where = null, tag = "li" } = {}) {
  const name = eventName(event, t);
  const kind = eventKindName(event.kind, t);
  return h(
    tag,
    { class: "sl-exam-event-line", "data-event-kind": event.kind, title: event.label ? kind : null },
    eventMark(event.kind),
    h("span", { class: "sl-exam-event-name" }, event.label ? h("span", { class: "sl-exam-visually-hidden" }, `${kind}: `) : null, name),
    where ? h("span", { class: "sl-exam-quiet sl-exam-event-where" }, where) : null,
    h("span", { class: "sl-exam-quiet sl-exam-event-dates" }, eventDates(event))
  );
}
