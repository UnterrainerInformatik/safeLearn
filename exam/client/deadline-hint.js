/**
 * The hint at a date after the grade deadline (`calendar-events`, design D7):
 * the grade deadline's mark and words naming its date, never colour alone,
 * never refusing anything. Computed whenever it is drawn; nothing is stored.
 */

import { format, h, t } from "./frame.js";
import { eventMark } from "./calendar-names.js";
import { afterGradeDeadline } from "./event-marks.js";

/** The hint's text for `iso`, or null when it lies on or before its semester's deadline. */
export function deadlineText(events, year, iso) {
  const deadline = afterGradeDeadline(events, year, iso);
  return deadline === null ? null : t("exam.calendar.events.afterDeadline", { date: format.date(deadline) });
}

/** The hint as a line, for a sitting on the test's page; null when there is none. */
export function deadlineNote(events, year, iso) {
  const text = deadlineText(events, year, iso);
  return text === null ? null : h("span", { class: "sl-exam-deadline-hint", role: "note" }, eventMark("grade-deadline"), text);
}

/**
 * The hint beside the date field `field` (an `<sl-date-input>`), following it
 * as it changes; empty while the date is on or before the deadline. For
 * `formField`'s `beside`.
 */
export function deadlineHint(field, events, year) {
  const hint = h("span", { class: "sl-exam-deadline-hint", "aria-live": "polite" });
  const follow = () => {
    const iso = (field.value ?? "").slice(0, 10);
    const text = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? deadlineText(events, year, iso) : null;
    hint.replaceChildren(...(text === null ? [] : [eventMark("grade-deadline"), text]));
  };
  field.addEventListener("change", follow);
  follow();
  return hint;
}
