/**
 * The day as a timetable to pick a period from (`course-timetable`, design
 * D7): `<sl-period-input>`, the period field of the sitting forms, and
 * `periodPopup`, the list it opens, which the clock-time fields open from a
 * button of their own.
 *
 * A row is one period - its number, its clock times, and what the class has
 * then as far as teachers entered it: the course's lesson with its mark
 * (`lessonMark`), the other courses as plain text. A period that is off
 * (`school-calendar`) says so with its entry's name and carries no lesson
 * mark; another course's cancelled lesson is struck through. The rows are what
 * `dayTimetable` in `periods.js` makes of the form's date; this file only
 * draws them.
 *
 * Light DOM like `<sl-date-input>`, so the page's styles and dark mode reach
 * it.
 */

import { entryName } from "./calendar-names.js";
import { placePopup } from "./date-input.js";
import { h, t } from "./frame.js";
import { icon } from "./icons.js";

/** A digit typed this soon after the last one continues its number: "1", "2" is period 12. */
const typingMs = 800;

/** "DBI (Huber Max)": a lesson by its name and its teachers. */
export function lessonText({ title, names }) {
  return names.length > 0 ? `${title} (${names.join(", ")})` : title;
}

/**
 * A lesson of the course as every form names it: a filled dot and the name
 * for the reader's own, a ring and the name with the colleagues' for one only
 * they entered. The shape tells them apart, and words do for a screen reader.
 */
export function lessonMark(lesson) {
  const tone = lesson.mine ? "own" : "other";
  return h(
    "span",
    { class: "sl-exam-lesson", "data-mark": tone },
    h("span", { class: "sl-exam-lesson-dot", "aria-hidden": "true" }),
    h("span", { class: "sl-exam-lesson-title" }, lessonText(lesson)),
    h("span", { class: "sl-exam-visually-hidden" }, ` (${lesson.mine ? t("exam.timetable.own") : t("exam.timetable.ofColleague")})`)
  );
}

/**
 * What a row of the list says of a period: the course's lesson with its mark
 * and the other courses' - or, for a period that is off, the entry's name
 * instead of the mark, and each lesson another course loses struck through.
 */
function periodLessons(row) {
  const other = (lesson) =>
    lesson.cancelled
      ? h("span", { class: "sl-exam-period-other is-cancelled" }, h("s", {}, lessonText(lesson)), " ", t("exam.timetable.cancelledBy", { name: entryName(lesson.cancelled, t) }))
      : h("span", { class: "sl-exam-period-other" }, lessonText(lesson));
  return h(
    "span",
    { class: "sl-exam-period-lessons" },
    row.off ? h("span", { class: "sl-exam-period-off" }, t("exam.timetable.offNamed", { name: entryName(row.off, t) })) : row.course ? lessonMark(row.course) : null,
    row.others.map(other)
  );
}

/** "2 · 08:55–09:45", a period as its field shows it. */
function periodText({ n, start, end }) {
  return `${n} · ${start}–${end}`;
}

/**
 * The list of a day's periods, opened by `toggle` and placed in `host`, the
 * positioned element around it. `rows()` and `chosen()` - a period's number
 * or null - are asked on every opening; `choose(row)` is told the row taken.
 * Closed by a choice, Escape, a second click on `toggle`, and once the focus
 * has left `host`. Answers `{ open, close }`.
 */
export function periodPopup(host, toggle, { rows, chosen, choose }) {
  const list = h("div", { class: "sl-exam-period-list", role: "listbox", "aria-label": t("exam.timetable.list") });
  const popup = h("div", { class: "sl-exam-period-popup", hidden: true }, list);
  host.append(popup);
  toggle.setAttribute("aria-haspopup", "listbox");
  toggle.setAttribute("aria-expanded", "false");

  let shown = [];
  let typed = "";
  let typedAt = 0;
  const options = () => [...list.children];
  const focus = (index) => {
    const all = options();
    const target = all[Math.max(0, Math.min(all.length - 1, index))];
    if (!target) return;
    for (const option of all) option.tabIndex = option === target ? 0 : -1;
    target.focus();
  };
  const close = (returnFocus = false) => {
    if (popup.hidden) return;
    popup.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (returnFocus) toggle.focus();
  };
  const take = (row) => {
    close(true);
    choose(row);
  };
  const open = () => {
    if (toggle.disabled) return;
    shown = rows();
    const current = chosen();
    const start = Math.max(0, shown.findIndex((row) => row.n === current));
    typed = "";
    list.replaceChildren(
      ...shown.map((row) =>
        h(
          "div",
          { class: "sl-exam-period-row", role: "option", tabindex: "-1", "data-period": String(row.n), "aria-selected": String(row.n === current), onClick: () => take(row) },
          h("span", { class: "sl-exam-period-number" }, String(row.n)),
          h("span", { class: "sl-exam-period-times" }, `${row.start}–${row.end}`),
          periodLessons(row)
        )
      )
    );
    popup.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    placePopup(popup, host);
    focus(start);
  };

  toggle.addEventListener("click", () => (popup.hidden ? open() : close(true)));
  toggle.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" || !popup.hidden) return;
    event.preventDefault();
    open();
  });
  list.addEventListener("keydown", (event) => {
    const at = options().indexOf(document.activeElement);
    const steps = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: shown.length - 1 };
    if (event.key in steps) focus(steps[event.key]);
    else if (event.key === "Enter" || event.key === " ") {
      if (shown[at]) take(shown[at]);
    } else if (event.key === "Escape") {
      // Closes the list alone, not a dialog around the form.
      event.stopPropagation();
      close(true);
    } else if (/^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const longer = event.timeStamp - typedAt < typingMs ? typed + event.key : event.key;
      const find = (number) => shown.findIndex((row) => String(row.n) === number);
      typed = find(longer) >= 0 ? longer : event.key;
      typedAt = event.timeStamp;
      if (find(typed) >= 0) focus(find(typed));
    } else {
      return;
    }
    event.preventDefault();
  });
  // Checked a turn later: while the event runs, the focus is nowhere yet.
  host.addEventListener("focusout", () => setTimeout(() => host.contains(document.activeElement) || close()));
  return { open, close };
}

/**
 * The period field of a sitting form: a button showing the chosen period with
 * its clock times, opening the day's list. `value` is the period's number as
 * a string, as a `<select>` gives it; `rows` the day (`dayTimetable`), `min`
 * the first period offered. Form-associated, so `name` takes part in a form;
 * sends `input` and `change` from itself when a row is chosen, never for a
 * value set from outside.
 */
class PeriodInput extends HTMLElement {
  static formAssociated = true;

  constructor() {
    super();
    this.internals = this.attachInternals();
    this.current = "";
    this.day = [];
    this.first = -Infinity;
    this.toggle = null;
  }

  connectedCallback() {
    if (!this.toggle) {
      this.toggle = h("button", { type: "button", class: "sl-exam-action sl-exam-period-toggle" });
      this.append(this.toggle);
      this.popup = periodPopup(this, this.toggle, {
        rows: () => this.day.filter((row) => row.n >= this.first),
        chosen: () => Number(this.current),
        choose: (row) => {
          if (String(row.n) === this.current) return;
          this.value = String(row.n);
          this.dispatchEvent(new Event("input", { bubbles: true }));
          this.dispatchEvent(new Event("change", { bubbles: true }));
        },
      });
      // Its label's click lands on the element, not on the button inside.
      this.addEventListener("click", (event) => event.target === this && this.focus());
    }
    this.draw();
  }

  draw() {
    if (!this.toggle) return;
    const chosen = this.day.find((row) => String(row.n) === this.current);
    const text = chosen ? periodText(chosen) : this.current;
    const label = this.getAttribute("aria-label") ?? this.internals.labels?.[0]?.textContent?.trim() ?? "";
    this.toggle.replaceChildren(h("span", { class: "sl-exam-period-value" }, text), icon("chevron-down"));
    this.toggle.setAttribute("aria-label", label ? `${label}: ${text}` : text);
    this.toggle.disabled = this.disabled;
  }

  get value() {
    return this.current;
  }

  set value(value) {
    this.current = String(value ?? "");
    this.internals.setFormValue(this.current);
    this.draw();
  }

  get rows() {
    return this.day;
  }

  set rows(rows) {
    this.day = rows;
    this.popup?.close();
    this.draw();
  }

  get min() {
    return this.first;
  }

  set min(n) {
    this.first = n;
  }

  get name() {
    return this.getAttribute("name");
  }

  get disabled() {
    return this.hasAttribute("disabled");
  }

  set disabled(value) {
    this.toggleAttribute("disabled", Boolean(value));
    this.popup?.close();
    this.draw();
  }

  get form() {
    return this.internals.form;
  }

  // Always one of the rows, so never invalid; `formField` asks.
  get validity() {
    return this.internals.validity;
  }

  checkValidity() {
    return this.internals.checkValidity();
  }

  focus(options) {
    this.toggle?.focus(options);
  }
}

if (!customElements.get("sl-period-input")) customElements.define("sl-period-input", PeriodInput);
