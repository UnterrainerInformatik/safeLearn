/**
 * `<sl-exam-calendar>`, the school calendar's page (`school-calendar`,
 * design D5-D7): one view for a school year, a class and a course. Above it
 * the path of levels; then the switch for marking with the choice of what to
 * mark, the year view or the week view, a legend, the level's time off and
 * the level's events (`calendar-events`) with their names.
 *
 * The level of the page is the one that is changed. Every change is one call
 * of the server's write - `PUT /exam/api/calendar` for time off (design D2),
 * `PUT /exam/api/calendar/events` for an event (calendar-events D3) - with
 * `off` or `on` decided here from what the page shows; the answer is the
 * page's view, drawn anew, and the notice offers Undo.
 */

import {
  button,
  countedAsSaving,
  defineExamElement,
  ExamElement,
  examApi,
  examMe,
  format,
  h,
  pageHelp,
  popover,
  readOnlyFor,
  refusal,
  saveOnChange,
  saveStatus,
  t,
  undoableButton,
  undoNotice,
} from "./frame.js";
import { entryName, eventKindName, eventKinds, eventMark, eventName, kindName, regionName } from "./calendar-names.js";
import { offAt, weekdayOf } from "./periods.js";

const rank = { school: 1, class: 2, course: 3 };

/** The date `days` after the ISO date `date`. */
function addDays(date, days) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** The Monday of the week `date` lies in. */
function mondayOf(date) {
  return addDays(date, 1 - weekdayOf(date));
}

/** The ISO week number of `date`. */
export function isoWeek(date) {
  const thursday = addDays(date, 4 - weekdayOf(date));
  const firstOfYear = `${thursday.slice(0, 4)}-01-01`;
  return Math.floor((Date.parse(`${thursday}T00:00:00Z`) - Date.parse(`${firstOfYear}T00:00:00Z`)) / (7 * 86400000)) + 1;
}

/** The last day of the month `date` lies in. */
function monthEnd(date) {
  const [year, month] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

const whole = (entry) => entry.fromPeriod === null && entry.toPeriod === null;

/** The days from `from` to `to`, both ISO, in order. */
function daysBetween(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Where the switch is remembered for `username` (design D6). */
const switchKey = (username) => `sl-exam-calendar-marking:${username}`;

class CalendarView extends ExamElement {
  async load() {
    const { year, class: klass, course } = this.params;
    this.query = course ? `course=${encodeURIComponent(course)}` : klass ? `class=${encodeURIComponent(klass)}` : `year=${encodeURIComponent(year ?? "")}`;
    const [data, me] = await Promise.all([examApi(`/calendar?${this.query}`), examMe()]);
    this.periods = me.periods ?? [];
    this.username = me.username;
    try {
      this.marking = window.localStorage.getItem(switchKey(me.username)) === "1";
    } catch {
      this.marking = false;
    }
    this.view ??= "year";
    // The kind to mark with (calendar-refill-and-kinds D3): free whenever the page opens, never remembered.
    this.markKind ??= "free";
    return data;
  }

  render(data) {
    this.data = data;
    this.root = h("div", { class: "sl-exam sl-exam-calendar" });
    this.helpBody ??= pageHelp({ id: "calendar", content: [h("p", {}, t("exam.calendar.help")), h("p", {}, t("exam.calendar.helpMarking")), h("p", {}, t("exam.calendar.helpEvents"))] });
    this.draw();
    return this.root;
  }

  // ------------------------------------------------------------- the state

  get level() {
    return this.data.level;
  }

  get year() {
    return this.data.year;
  }

  /** The kind of time off a mark is made with: the chosen one on the school's level, free below. */
  get kindToMark() {
    return this.level === "school" ? this.markKind : "free";
  }

  /** The kind of event chosen as what to mark (calendar-events D5), or null while time off is chosen. */
  get eventToMark() {
    return eventKinds.includes(this.markKind) ? this.markKind : null;
  }

  /** The events of `kind` on `date`: `{ own, above }` - of this level, and the nearest of a level above. */
  eventInfo(date, kind) {
    const covering = (this.data.events ?? []).filter((event) => event.kind === kind && event.fromDate <= date && event.toDate >= date);
    const own = covering.find((event) => this.own(event)) ?? null;
    const above = covering.filter((event) => this.above(event)).sort((a, b) => rank[b.level] - rank[a.level])[0] ?? null;
    return { own, above };
  }

  /** Every event on `date` the page shows: this level's, those above and those of a class's courses. */
  eventsOn(date) {
    return (this.data.events ?? []).filter((event) => event.fromDate <= date && event.toDate >= date);
  }

  /** An event as a tooltip says it: "Kind: name (level)", the name left out while it is the kind's. */
  describeEvent(event) {
    const kind = eventKindName(event.kind, t);
    const name = event.label ? t("exam.calendar.events.named", { kind, name: event.label }) : kind;
    return t("exam.calendar.events.described", { event: name, level: this.levelName(event) });
  }

  /** The semester boundary `date` is (`start`, `summer`, `end`), or null (design D4). */
  semesterEdge(date) {
    if (date === this.year.startsOn) return "start";
    if (date === this.year.summerStartsOn) return "summer";
    if (date === this.year.endsOn) return "end";
    return null;
  }

  /** What a boundary is called: "Beginn des Sommersemesters" and so on. */
  semesterText(edge) {
    if (edge === "start") return t("exam.calendar.semester.start");
    if (edge === "summer") return t("exam.calendar.semester.summer");
    if (edge === "end") return t("exam.calendar.semester.end");
    return null;
  }

  /** Whether the switch is on and the page's level may be changed. */
  get marks() {
    return this.data.canWrite && this.marking;
  }

  inYear(date) {
    return date >= this.year.startsOn && date <= this.year.endsOn;
  }

  own(entry) {
    return entry.level === this.level;
  }

  above(entry) {
    return rank[entry.level] < rank[this.level];
  }

  /** The entries that decide a cell's or a day's state: this level's and those above, not a class's courses'. */
  get seen() {
    return this.data.entries.filter((entry) => rank[entry.level] <= rank[this.level]);
  }

  /** How `date` is off: `{ own, above, partial }` - whole-day entries of this level and above, and entries of some periods or of a course below. */
  dayInfo(date) {
    const covering = this.data.entries.filter((entry) => entry.fromDate <= date && entry.toDate >= date);
    const own = covering.find((entry) => this.own(entry) && whole(entry)) ?? null;
    const above = covering.filter((entry) => this.above(entry) && whole(entry)).sort((a, b) => rank[b.level] - rank[a.level])[0] ?? null;
    const partial = covering.filter((entry) => !whole(entry) || rank[entry.level] > rank[this.level]);
    return { own, above, partial };
  }

  /** "the school", "class 4BHIF", "course WMC". */
  levelName(entry) {
    if (entry.level === "school") return t("exam.calendar.levels.school");
    if (entry.level === "class") return t("exam.calendar.levels.class", { name: (this.data.className ?? "").toUpperCase() });
    const course = this.data.courses.find((candidate) => candidate.id === entry.courseId);
    return t("exam.calendar.levels.course", { name: course?.subject ?? this.data.subject ?? "" });
  }

  /** "periods 5 to 8" for an entry of some periods, "" for a whole day. */
  periodsText(entry) {
    if (whole(entry) || this.periods.length === 0) return "";
    const from = entry.fromPeriod ?? this.periods[0].n;
    const to = entry.toPeriod ?? this.periods[this.periods.length - 1].n;
    return from === to ? t("exam.calendar.period", { n: from }) : t("exam.calendar.periodRange", { from, to });
  }

  /** An entry as a tooltip says it: its name, its level, its periods. */
  describe(entry) {
    return [entryName(entry, t), this.levelName(entry), this.periodsText(entry)].filter(Boolean).join(", ");
  }

  say(text) {
    if (this.message) this.message.textContent = text;
  }

  // --------------------------------------------------------------- drawing

  draw() {
    this.message = h("p", { class: "sl-exam-calendar-message", role: "status", "aria-live": "polite" });
    this.viewHolder = h("div", { class: "sl-exam-calendar-view" });
    this.drawView();
    const content = h(
      "div",
      {},
      this.helpBody,
      this.pathLine(),
      this.toolbar(),
      this.message,
      this.level === "school" && !this.data.filled ? this.emptyState() : null,
      this.viewHolder,
      this.legend(),
      this.entryList(),
      this.eventList(),
      this.level === "school" && this.data.filled && this.data.admin ? h("section", { class: "sl-exam-calendar-region" }, this.regionForm()) : null
    );
    this.root.replaceChildren(readOnlyFor(this.year, content));
  }

  drawView() {
    this.viewHolder.replaceChildren(this.view === "week" && this.periods.length > 0 ? this.weekView() : this.yearView());
  }

  /** "2026/27 · 4BHIF · WMC", each level above the page's a link to its calendar. */
  pathLine() {
    const steps = [{ level: "school", text: this.year.name, href: `/exam/calendar?year=${this.year.id}` }];
    if (this.data.classId !== null) steps.push({ level: "class", text: (this.data.className ?? "").toUpperCase(), href: `/exam/classes/${this.data.classId}/calendar` });
    if (this.data.courseId !== null) steps.push({ level: "course", text: this.data.subject, href: `/exam/courses/${this.data.courseId}/calendar` });
    const parts = steps.map((step) => (step.level === this.level ? h("span", { "aria-current": "page" }, step.text) : h("a", { href: step.href }, step.text)));
    return h("nav", { class: "sl-exam-calendar-path", "aria-label": t("exam.calendar.path") }, parts.flatMap((part, index) => (index === 0 ? [part] : [" · ", part])));
  }

  toolbar() {
    const toggle = this.data.canWrite
      ? h(
          "button",
          {
            type: "button",
            class: "sl-exam-action sl-exam-calendar-switch",
            "aria-pressed": String(this.marking),
            onClick: () => {
              this.marking = !this.marking;
              try {
                if (this.marking) window.localStorage.setItem(switchKey(this.username), "1");
                else window.localStorage.removeItem(switchKey(this.username));
              } catch {
                // Without storage it lasts as long as the page.
              }
              this.draw();
              this.root.querySelector(".sl-exam-calendar-switch")?.focus();
            },
          },
          t("exam.calendar.mark")
        )
      : null;
    return h("p", { class: "sl-exam-actions sl-exam-calendar-toolbar" }, toggle, this.marks ? this.kindChoice() : null, saveStatus());
  }

  /**
   * What every mark is made with (calendar-events D5): one pressed button,
   * grouped as time off - free, and on the school's level school holidays and
   * public holidays (calendar-refill-and-kinds D3) - and the four kinds of
   * event. Free whenever the page opens.
   */
  kindChoice() {
    const choice = (kind, className, text, mark = null) =>
      h(
        "button",
        {
          type: "button",
          class: `sl-exam-action ${className}`,
          "data-kind": kind,
          "aria-pressed": String(this.markKind === kind),
          onClick: (event) => {
            this.markKind = kind;
            for (const other of this.root.querySelectorAll(".sl-exam-calendar-kinds [data-kind]")) other.setAttribute("aria-pressed", String(other.dataset.kind === kind));
            // The week view's heads and cells act on the choice.
            if (this.view === "week") this.drawView();
          },
        },
        mark,
        text
      );
    const timeOff = this.level === "school" ? ["free", "vacation", "holiday"] : ["free"];
    return h(
      "span",
      { class: "sl-exam-calendar-kinds", role: "group", "aria-label": t("exam.calendar.events.whatToMark") },
      t("exam.calendar.events.whatToMark"),
      " ",
      h("span", { class: "sl-exam-calendar-kind-group", role: "group", "aria-label": t("exam.calendar.events.timeOffGroup") }, timeOff.map((kind) => choice(kind, "sl-exam-calendar-kind", kindName(kind, t)))),
      " ",
      h(
        "span",
        { class: "sl-exam-calendar-kind-group", role: "group", "aria-label": t("exam.calendar.events.eventsGroup") },
        eventKinds.map((kind) => choice(kind, "sl-exam-calendar-event-kind", eventKindName(kind, t), eventMark(kind)))
      )
    );
  }

  /** A year without filled-in holidays (design D3): the federal state and "Fill in holidays" for an admin. */
  emptyState() {
    return h(
      "div",
      { class: "sl-exam-calendar-empty" },
      h("p", {}, t("exam.calendar.empty")),
      this.data.admin && !this.year.closed ? this.regionForm() : h("p", { class: "sl-exam-quiet" }, t("exam.calendar.emptyAdmin"))
    );
  }

  regionForm() {
    const select = h(
      "select",
      { class: "sl-exam-calendar-region-select" },
      h("option", { value: "" }, t("exam.calendar.noRegion")),
      this.data.regions.map((region) => h("option", { value: region, selected: region === this.year.region }, regionName(region, t)))
    );
    const fill = button({
      label: t("exam.calendar.fill"),
      kind: this.data.filled ? "default" : "primary",
      class: "sl-exam-calendar-fill",
      action: async () => {
        fill.disabled = true;
        try {
          this.data = await countedAsSaving(examApi(`/years/${this.year.id}/holidays`, { method: "POST", body: { region: select.value || null } }));
          this.draw();
          this.say(t("exam.calendar.filled"));
        } catch (error) {
          fill.disabled = false;
          this.say(refusal(error));
        }
      },
    });
    return h("p", { class: "sl-exam-calendar-region-form" }, h("label", {}, t("exam.calendar.region"), " ", select), " ", fill);
  }

  legend() {
    const item = (className, text) => h("li", {}, h("span", { class: `sl-exam-calendar-swatch ${className}`, "aria-hidden": "true" }), text);
    return h(
      "ul",
      { class: "sl-exam-calendar-legend", "aria-label": t("exam.calendar.legend") },
      item("is-off kind-holiday", kindName("holiday", t)),
      item("is-off kind-vacation", kindName("vacation", t)),
      item("is-off kind-free", kindName("free", t)),
      this.level === "school" ? null : item("is-off kind-vacation is-above", t("exam.calendar.fromAbove")),
      this.periods.length > 0 ? item("is-partial", t("exam.calendar.inPart")) : null,
      item("is-semester-edge", t("exam.calendar.semesterEdge")),
      eventKinds.map((kind) => h("li", { "data-event-kind": kind }, eventMark(kind), eventKindName(kind, t)))
    );
  }

  // ------------------------------------------------------------- the year

  yearView() {
    const months = [];
    for (let first = `${this.year.startsOn.slice(0, 8)}01`; first <= this.year.endsOn; first = addDays(monthEnd(first), 1)) months.push(first);
    if (!this.focused || !this.inYear(this.focused)) {
      const today = new Date().toISOString().slice(0, 10);
      this.focused = this.inYear(today) ? today : this.year.startsOn;
    }
    const grid = h("div", { class: "sl-exam-calendar-months" }, months.map((first) => this.month(first)));
    grid.addEventListener("keydown", (event) => this.yearKey(event));
    // A drag ends wherever the pointer is let go: the day under it, by its place.
    grid.addEventListener("pointerdown", (event) => {
      const day = event.target.closest("[data-day]");
      this.dragFrom = day && !day.classList.contains("is-outside") ? day.dataset.day : null;
    });
    grid.addEventListener("pointerup", (event) => {
      const from = this.dragFrom;
      this.dragFrom = null;
      const under = document.elementFromPoint(event.clientX, event.clientY)?.closest?.("[data-day]");
      if (!from || !under || under.dataset.day === from || under.classList.contains("is-outside") || !this.marks) return;
      this.swallowClick();
      this.rangeAct(from, under.dataset.day);
    });
    // The day the focus is on is the one the keys move from, however it got there.
    grid.addEventListener("focusin", (event) => {
      const focused = event.target.closest?.("[data-day]");
      if (focused) this.focused = focused.dataset.day;
    });
    return grid;
  }

  month(first) {
    const last = monthEnd(first);
    const title = format.monthYear(first);
    const head = this.marks
      ? h("button", { type: "button", class: "sl-exam-calendar-month-name", onClick: () => this.spanAct(first < this.year.startsOn ? this.year.startsOn : first, last > this.year.endsOn ? this.year.endsOn : last) }, title)
      : h("span", { class: "sl-exam-calendar-month-name" }, title);
    const rows = [];
    for (let monday = mondayOf(first); monday <= last; monday = addDays(monday, 7)) {
      const week = isoWeek(monday);
      const number = h(
        "button",
        {
          type: "button",
          class: "sl-exam-calendar-week",
          "data-week": monday,
          "data-sl-reads": "",
          "aria-label": this.marks ? t("exam.calendar.markWeek", { n: week }) : t("exam.calendar.openWeek", { n: week }),
          title: this.marks ? t("exam.calendar.markWeek", { n: week }) : t("exam.calendar.openWeek", { n: week }),
          onClick: () => this.weekAct(monday),
        },
        String(week)
      );
      rows.push(
        h(
          "tr",
          {},
          h("th", { scope: "row" }, number),
          daysBetween(monday, addDays(monday, 6)).map((date) => (date < first || date > last ? h("td", {}) : h("td", {}, this.dayButton(date))))
        )
      );
    }
    return h(
      "section",
      { class: "sl-exam-calendar-month" },
      h("h3", {}, head),
      h(
        "table",
        { class: "sl-exam-calendar-grid" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col", class: "sl-exam-calendar-week-head" }, t("exam.calendar.weekShort")), format.weekdayNames().map((name) => h("th", { scope: "col" }, name)))),
        h("tbody", {}, rows)
      )
    );
  }

  dayButton(date) {
    const info = this.dayInfo(date);
    const shown = info.own ?? info.above;
    const classes = ["sl-exam-calendar-day"];
    const notes = [];
    if (!this.inYear(date)) {
      classes.push("is-outside");
      notes.push(t("exam.calendar.outside"));
    }
    if (weekdayOf(date) > 5) classes.push("is-weekend");
    const edge = this.semesterEdge(date);
    if (edge) {
      classes.push("is-semester-edge");
      notes.push(this.semesterText(edge));
    }
    if (shown) {
      classes.push("is-off", `kind-${shown.kind}`);
      if (!info.own) classes.push("is-above");
      notes.push(this.describe(shown));
    }
    if (info.partial.length > 0) {
      classes.push("is-partial");
      for (const entry of info.partial) notes.push(this.describe(entry));
    }
    // Events: a mark per kind in the day's corner, over the time-off pattern (calendar-events D4).
    const events = this.eventsOn(date);
    for (const event of events) notes.push(this.describeEvent(event));
    const kindsOn = eventKinds.filter((kind) => events.some((event) => event.kind === kind));
    if (kindsOn.includes("grade-deadline")) classes.push("has-grade-deadline");
    const label = [format.longDate(date), ...notes].join(", ");
    return h(
      "button",
      {
        type: "button",
        class: classes.join(" "),
        "data-day": date,
        "data-semester": edge,
        "data-sl-reads": "",
        tabindex: date === this.focused ? "0" : "-1",
        "aria-label": label,
        title: notes.length > 0 ? notes.join("\n") : null,
        "aria-disabled": this.inYear(date) ? null : "true",
        onClick: () => {
          if (this.suppressClick) return;
          this.focused = date;
          this.anchor = null;
          this.dayAct(date);
        },
      },
      String(Number(date.slice(8, 10))),
      kindsOn.length > 0 ? h("span", { class: "sl-exam-calendar-day-events", "data-events": kindsOn.join(" ") }, kindsOn.map((kind) => eventMark(kind))) : null
    );
  }

  /** Arrow keys, Shift with them for a range, Space and Enter as a click (design D6). */
  yearKey(event) {
    const day = event.target.closest?.("[data-day]");
    if (!day) return;
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (event.key in steps) {
      event.preventDefault();
      const target = addDays(this.focused, steps[event.key]);
      if (!this.inYear(target)) return;
      if (event.shiftKey) this.anchor ??= this.focused;
      else this.anchor = null;
      this.focusDay(target);
      return;
    }
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      const anchor = this.anchor;
      this.anchor = null;
      if (anchor && anchor !== this.focused) {
        if (this.marks) this.rangeAct(anchor, this.focused);
      } else {
        this.dayAct(this.focused);
      }
    }
  }

  /** Moves the roving focus to `date` and shows the range Shift is extending. */
  focusDay(date) {
    this.focused = date;
    const [from, to] = this.anchor ? [this.anchor, date].sort() : [date, date];
    for (const button of this.viewHolder.querySelectorAll("[data-day]")) {
      button.tabIndex = button.dataset.day === date ? 0 : -1;
      button.classList.toggle("is-in-range", this.anchor !== null && this.anchor !== undefined && button.dataset.day >= from && button.dataset.day <= to);
    }
    this.viewHolder.querySelector(`[data-day="${date}"]`)?.focus();
  }

  // -------------------------------------------------------------- the week

  weekView() {
    const monday = this.week;
    const days = daysBetween(monday, addDays(monday, 4));
    const first = mondayOf(this.year.startsOn);
    const last = mondayOf(this.year.endsOn);
    const nav = h(
      "p",
      { class: "sl-exam-actions sl-exam-calendar-week-nav" },
      button({ label: t("exam.calendar.previousWeek"), class: "sl-exam-calendar-previous", "data-sl-reads": "", disabled: monday <= first, action: () => this.openWeek(addDays(monday, -7)) }),
      button({ label: t("exam.calendar.nextWeek"), class: "sl-exam-calendar-next", "data-sl-reads": "", disabled: monday >= last, action: () => this.openWeek(addDays(monday, 7)) }),
      button({ label: t("exam.calendar.backToYear"), class: "sl-exam-calendar-back", "data-sl-reads": "", action: () => this.openYear(monday) })
    );
    const heading = h("h3", { class: "sl-exam-calendar-week-title" }, t("exam.calendar.weekTitle", { n: isoWeek(monday), from: format.date(days[0]), to: format.date(days[4]) }));
    const head = days.map((date) => {
      const text = format.weekdayDay(date);
      const info = this.dayInfo(date);
      const note = info.own ?? info.above;
      const edge = this.semesterEdge(date);
      const edgeText = this.semesterText(edge);
      const events = this.eventsOn(date);
      const content = [
        text,
        edgeText ? h("span", { class: "sl-exam-calendar-head-note sl-exam-calendar-semester-note", "data-semester": edge }, edgeText) : null,
        note ? h("span", { class: "sl-exam-calendar-head-note" }, entryName(note, t)) : null,
        events.map((event) => h("span", { class: "sl-exam-calendar-head-note sl-exam-calendar-head-event", "data-event-kind": event.kind }, eventMark(event.kind), eventName(event, t))),
      ];
      return h(
        "th",
        { scope: "col", class: note ? `is-off kind-${note.kind}${info.own ? "" : " is-above"}` : null },
        this.marks && this.inYear(date)
          ? h("button", { type: "button", class: "sl-exam-calendar-day-head", "data-head": date, "aria-label": [format.longDate(date), edgeText, note ? this.describe(note) : null, ...events.map((event) => this.describeEvent(event))].filter(Boolean).join(", "), onClick: () => this.dayAct(date) }, content)
          : content
      );
    });
    const table = h(
      "table",
      { class: "sl-exam-table sl-exam-calendar-week-grid" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("exam.timetable.lesson")), head)),
      h(
        "tbody",
        {},
        this.periods.map((period) =>
          h(
            "tr",
            { "data-period": String(period.n) },
            h("th", { scope: "row" }, h("span", { class: "sl-exam-timetable-number" }, String(period.n)), " ", h("span", { class: "sl-exam-timetable-times" }, `${period.start}–${period.end}`)),
            days.map((date) => h("td", {}, this.cell(date, period)))
          )
        )
      )
    );
    table.addEventListener("pointerdown", (event) => {
      const cell = event.target.closest("[data-cell]");
      this.dragCell = cell ? { date: cell.dataset.date, n: Number(cell.dataset.period) } : null;
    });
    table.addEventListener("pointerup", (event) => {
      const from = this.dragCell;
      this.dragCell = null;
      const under = document.elementFromPoint(event.clientX, event.clientY)?.closest?.("[data-cell]");
      if (!from || !under || !this.marks || under.dataset.date !== from.date || Number(under.dataset.period) === from.n) return;
      this.swallowClick();
      this.periodsAct(from.date, from.n, Number(under.dataset.period));
    });
    return h("div", { class: "sl-exam-calendar-week-view" }, heading, nav, h("div", { class: "sl-exam-scroll" }, table));
  }

  /** The lessons in period `n` of `date`, one per course: `{ courseId, title, names, cancelled }`. */
  lessonsAt(date, n) {
    const weekday = weekdayOf(date);
    const byCourse = new Map();
    for (const lesson of this.data.lessons) {
      if (lesson.weekday !== weekday || lesson.period !== n) continue;
      if (!byCourse.has(lesson.courseId)) {
        const view = this.data.entries.filter((entry) => entry.level !== "course" || entry.courseId === lesson.courseId);
        byCourse.set(lesson.courseId, { courseId: lesson.courseId, title: lesson.title, names: [], cancelled: offAt(view, date, n) });
      }
      byCourse.get(lesson.courseId).names.push(lesson.name);
    }
    return [...byCourse.values()];
  }

  cell(date, period) {
    const lessons = this.lessonsAt(date, period.n);
    const off = offAt(this.seen, date, period.n);
    const markable = this.inYear(date) && (this.level !== "course" || lessons.length > 0) && !this.eventToMark;
    const lines = lessons.map((lesson) =>
      h(
        "span",
        { class: lesson.cancelled ? "sl-exam-calendar-lesson is-cancelled" : "sl-exam-calendar-lesson" },
        lesson.title,
        lesson.names.length ? h("span", { class: "sl-exam-quiet" }, ` ${lesson.names.join(", ")}`) : null,
        // The space outside the mark, which is not struck through: an inline block drops a leading one.
        lesson.cancelled ? [" ", h("span", { class: "sl-exam-calendar-cancelled" }, t("exam.calendar.cancelledShort"))] : null
      )
    );
    const label = [
      format.longDate(date),
      t("exam.calendar.period", { n: period.n }),
      ...lessons.map((lesson) => (lesson.cancelled ? t("exam.calendar.lessonCancelled", { title: lesson.title, name: entryName(lesson.cancelled, t) }) : lesson.title)),
      off ? this.describe(off) : null,
    ]
      .filter(Boolean)
      .join(", ");
    return h(
      "button",
      {
        type: "button",
        class: ["sl-exam-calendar-cell", off ? `is-off kind-${off.kind}` : null, off && !this.own(off) ? "is-above" : null].filter(Boolean).join(" "),
        "data-cell": `${date}:${period.n}`,
        "data-date": date,
        "data-period": String(period.n),
        "aria-label": label,
        title: off ? this.describe(off) : null,
        "aria-disabled": this.marks && !markable ? "true" : null,
        onClick: () => {
          if (this.suppressClick) return;
          if (markable) this.periodsAct(date, period.n, period.n);
        },
      },
      lines,
      off ? h("span", { class: "sl-exam-calendar-off-note" }, entryName(off, t)) : null
    );
  }

  /**
   * A drag ends in a click on what was pressed, if anywhere: that click is not
   * a second gesture. It follows the release in the same turn, so the mark is
   * gone after it.
   */
  swallowClick() {
    this.suppressClick = true;
    setTimeout(() => (this.suppressClick = false));
  }

  openWeek(date) {
    if (this.periods.length === 0) return;
    this.view = "week";
    this.week = mondayOf(date);
    this.drawView();
    this.viewHolder.querySelector(".sl-exam-calendar-back")?.focus();
  }

  openYear(date) {
    this.view = "year";
    this.focused = this.inYear(date) ? date : this.focused;
    this.drawView();
    this.viewHolder.querySelector(`[data-day="${this.focused}"]`)?.focus();
  }

  // ------------------------------------------------------------- the gestures

  /** A click on a day (design D6): with the switch off it opens the week. */
  dayAct(date) {
    if (!this.marks) {
      this.openWeek(date);
      return;
    }
    if (!this.inYear(date)) return;
    if (this.eventToMark) {
      this.eventAct(date, date, date);
      return;
    }
    const info = this.dayInfo(date);
    if (info.own) this.change({ from: date, to: date, off: false });
    else if (info.above) this.say(t("exam.calendar.offAbove", { level: this.levelName(info.above) }));
    else this.change({ from: date, to: date, off: true });
  }

  /** A drag or a Shift range from `start` to `end`: what a click would do to `start`, for the whole range. */
  rangeAct(start, end) {
    const [from, to] = [start, end].sort();
    const range = { from: from < this.year.startsOn ? this.year.startsOn : from, to: to > this.year.endsOn ? this.year.endsOn : to };
    if (this.eventToMark) {
      this.eventAct(start, range.from, range.to);
      return;
    }
    const info = this.dayInfo(start);
    if (info.own) this.change({ ...range, off: false });
    else if (info.above) this.say(t("exam.calendar.offAbove", { level: this.levelName(info.above) }));
    else this.change({ ...range, off: true });
  }

  /** A week's number: Monday to Friday; with the switch off it opens the week. */
  weekAct(monday) {
    if (!this.marks) {
      this.openWeek(monday);
      return;
    }
    const from = monday < this.year.startsOn ? this.year.startsOn : monday;
    const friday = addDays(monday, 4);
    this.spanAct(from, friday > this.year.endsOn ? this.year.endsOn : friday);
  }

  /** A week or a month: marked, unless every Monday to Friday in it is off already; then cleared on this level. */
  spanAct(from, to) {
    if (to < from) return;
    const weekdays = daysBetween(from, to).filter((date) => weekdayOf(date) <= 5);
    if (this.eventToMark) {
      if (this.eventToMark === "grade-deadline" && from !== to) {
        this.say(t("exam.calendar.events.singleDay"));
        return;
      }
      const allMarked = weekdays.length > 0 && weekdays.every((date) => {
        const info = this.eventInfo(date, this.eventToMark);
        return info.own || info.above;
      });
      this.changeEvent({ from, to, kind: this.eventToMark, on: !allMarked });
      return;
    }
    const allOff = weekdays.length > 0 && weekdays.every((date) => {
      const info = this.dayInfo(date);
      return info.own || info.above;
    });
    this.change({ from, to, off: !allOff });
  }

  /** A cell, or a drag down a day's column: those periods of `date`, as a click on the first one means. */
  periodsAct(date, first, last) {
    if (!this.marks || this.eventToMark) return;
    const [fromPeriod, toPeriod] = [first, last].sort((a, b) => a - b);
    const ownEntry = offAt(this.data.entries.filter((entry) => this.own(entry)), date, first);
    const aboveEntry = offAt(this.data.entries.filter((entry) => this.above(entry)), date, first);
    if (ownEntry) this.change({ from: date, to: date, fromPeriod, toPeriod, off: false });
    else if (aboveEntry) this.say(t("exam.calendar.offAbove", { level: this.levelName(aboveEntry) }));
    else this.change({ from: date, to: date, fromPeriod, toPeriod, off: true });
  }

  /**
   * A click, drag or Shift range with an event chosen (calendar-events D5):
   * what a click would do to `start` for the range `from`..`to` - clear the
   * kind where this level holds it on `start`, say so where only a level
   * above does, mark it otherwise. A grade deadline is a single day.
   */
  eventAct(start, from, to) {
    const kind = this.eventToMark;
    if (kind === "grade-deadline" && from !== to) {
      this.say(t("exam.calendar.events.singleDay"));
      return;
    }
    const info = this.eventInfo(start, kind);
    if (info.own) this.changeEvent({ from, to, kind, on: false });
    else if (info.above) this.say(t("exam.calendar.events.markedAbove", { kind: eventKindName(kind, t), level: this.levelName(info.above) }));
    else this.changeEvent({ from, to, kind, on: true });
  }

  /** One call of the events' write, as `change` makes one of time off's. */
  async changeEvent(body) {
    let token = null;
    this.say("");
    try {
      this.data = await countedAsSaving(examApi(`/calendar/events?${this.query}`, { method: "PUT", body, onUndo: (given) => (token = given) }));
    } catch (error) {
      this.say(refusal(error));
      return;
    }
    this.redrawKeepingFocus();
    if (token) undoNotice({ text: body.on ? t("exam.calendar.events.marked") : t("exam.calendar.events.cleared"), token, onUndone: () => this.reload() });
    if (body.on) this.offerEventName(body);
  }

  /** The page drawn anew, the focus where it was: the day, the week's number, the cell, the head. */
  redrawKeepingFocus() {
    const focus = document.activeElement?.dataset ?? {};
    this.draw();
    const again =
      (focus.day && this.viewHolder.querySelector(`[data-day="${focus.day}"]`)) ||
      (focus.cell && this.viewHolder.querySelector(`[data-cell="${focus.cell}"]`)) ||
      (focus.head && this.viewHolder.querySelector(`[data-head="${focus.head}"]`));
    again?.focus();
  }

  /** The field for an event's name at the range just marked, as `offerName` for time off. */
  offerEventName(body) {
    const event = (this.data.events ?? []).find((candidate) => this.own(candidate) && candidate.kind === body.kind && candidate.fromDate <= body.from && candidate.toDate >= body.to);
    const anchor = this.viewHolder.querySelector(`[data-day="${body.from}"]`) ?? this.viewHolder.querySelector(`[data-head="${body.from}"]`);
    if (!event || !anchor) return;
    this.nameBox(anchor, event.label, eventKindName(event.kind, t), (value) => examApi(`/calendar/events/${event.id}`, { method: "PATCH", body: { label: value } }), (answer) => {
      const stored = this.data.events.find((candidate) => candidate.id === answer.id);
      if (stored) stored.label = answer.label;
      this.refreshNames();
    });
  }

  /** A small field for a name at `anchor`; saved as it changes, gone with Enter or the next click. */
  nameBox(anchor, value, placeholder, save, onSaved) {
    const field = h("input", { type: "text", class: "sl-exam-calendar-name", maxlength: "60", autocomplete: "off", value: value ?? "", placeholder, "aria-label": t("exam.calendar.name") });
    saveOnChange(field, { save, onSaved });
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        field.saveNow();
        box.close();
        anchor.focus();
      }
    });
    const box = popover({ anchor, content: h("label", { class: "sl-exam-calendar-name-label" }, t("exam.calendar.name"), " ", field), label: t("exam.calendar.name"), returnFocus: anchor, class: "sl-exam-calendar-name-box" });
    field.focus();
  }

  /**
   * One call of the server's write; the page drawn anew from its answer, the
   * notice offering Undo, and after marking the field for the name at the
   * marked range.
   */
  async change(given) {
    // Every mark carries the kind chosen beside the switch (design D3); free below the school.
    const body = given.off ? { ...given, kind: this.kindToMark } : given;
    let token = null;
    this.say("");
    try {
      this.data = await countedAsSaving(examApi(`/calendar?${this.query}`, { method: "PUT", body, onUndo: (given) => (token = given) }));
    } catch (error) {
      this.say(refusal(error));
      return;
    }
    // The focus stays where it was: the day, the week's number, the cell.
    this.redrawKeepingFocus();
    if (token) undoNotice({ text: body.off ? t("exam.calendar.marked") : t("exam.calendar.cleared"), token, onUndone: () => this.reload() });
    if (body.off) this.offerName(body);
  }

  /** A small field for the name, at the range just marked; saved as it changes, gone with the next click. */
  offerName(body) {
    const entry = this.data.entries.find(
      (candidate) => this.own(candidate) && candidate.kind === body.kind && candidate.fromDate <= body.from && candidate.toDate >= body.to && (body.fromPeriod === undefined || !whole(candidate) || candidate.fromDate === candidate.toDate)
    );
    const anchor =
      this.viewHolder.querySelector(body.fromPeriod !== undefined ? `[data-cell="${body.from}:${body.fromPeriod}"]` : `[data-day="${body.from}"]`) ??
      this.viewHolder.querySelector(`[data-head="${body.from}"]`);
    if (!entry || !anchor) return;
    this.nameBox(anchor, entry.label, t("exam.calendar.namePlaceholder"), (value) => examApi(`/time-off/${entry.id}`, { method: "PATCH", body: { label: value } }), (answer) => {
      const stored = this.data.entries.find((candidate) => candidate.id === answer.id);
      if (stored) stored.label = answer.label;
      this.refreshNames();
    });
  }

  /** After a name was saved: the view's tooltips and the list's fields follow, the focus stays. */
  refreshNames() {
    const focus = document.activeElement;
    if (this.viewHolder.contains(focus) || !this.root.contains(focus)) {
      const kept = focus?.dataset ?? {};
      this.drawView();
      (kept.day && this.viewHolder.querySelector(`[data-day="${kept.day}"]`))?.focus?.();
    } else {
      this.drawView();
    }
  }

  // ------------------------------------------------------------ the entries

  entryList() {
    const own = this.data.entries.filter((entry) => this.own(entry));
    const heading = h("h2", {}, t("exam.calendar.entries"));
    if (own.length === 0) return h("section", { class: "sl-exam-calendar-entries" }, heading, h("p", { class: "sl-exam-quiet" }, t("exam.calendar.noEntries")));
    const rows = own.map((entry) => {
      const dates = entry.fromDate === entry.toDate ? format.date(entry.fromDate) : `${format.date(entry.fromDate)} – ${format.date(entry.toDate)}`;
      const field = h("input", {
        type: "text",
        class: "sl-exam-calendar-entry-name",
        maxlength: "60",
        autocomplete: "off",
        value: entry.label ?? "",
        placeholder: entry.code ? entryName({ ...entry, label: null }, t) : t("exam.calendar.namePlaceholder"),
        "aria-label": t("exam.calendar.nameOf", { dates }),
      });
      saveOnChange(field, {
        save: (value) => examApi(`/time-off/${entry.id}`, { method: "PATCH", body: { label: value } }),
        onSaved: (answer) => {
          entry.label = answer.label;
          this.drawView();
        },
      });
      // The kind: a field on the school's level for an admin in an open year, text elsewhere (design D3).
      let kindCell;
      if (this.level === "school" && this.data.admin && !this.year.closed) {
        const select = h(
          "select",
          { class: "sl-exam-calendar-entry-kind", "aria-label": t("exam.calendar.kindOf", { dates }) },
          ["free", "vacation", "holiday"].map((kind) => h("option", { value: kind, selected: kind === entry.kind }, kindName(kind, t)))
        );
        saveOnChange(select, {
          save: (value) => examApi(`/time-off/${entry.id}`, { method: "PATCH", body: { kind: value } }),
          onSaved: (answer) => {
            entry.kind = answer.kind;
            this.drawView();
          },
        });
        kindCell = select;
      } else {
        kindCell = kindName(entry.kind, t);
      }
      const remove = undoableButton({
        label: t("exam.calendar.remove"),
        class: "sl-exam-calendar-remove",
        "aria-label": t("exam.calendar.removeOf", { dates }),
        done: t("exam.calendar.removed"),
        action: async (onUndo) => {
          const body = { from: entry.fromDate, to: entry.toDate, off: false, ...(whole(entry) ? {} : { fromPeriod: entry.fromPeriod, toPeriod: entry.toPeriod }) };
          try {
            this.data = await countedAsSaving(examApi(`/calendar?${this.query}`, { method: "PUT", body, onUndo }));
          } catch (error) {
            this.say(refusal(error));
            return;
          }
          this.draw();
        },
        onUndone: () => this.reload(),
      });
      return h("tr", { "data-entry": String(entry.id) }, h("td", {}, dates), h("td", {}, this.periodsText(entry)), h("td", {}, kindCell), h("td", {}, field), h("td", {}, remove));
    });
    return h(
      "section",
      { class: "sl-exam-calendar-entries" },
      heading,
      h(
        "table",
        { class: "sl-exam-table sl-exam-calendar-entry-table" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("exam.calendar.dates")), h("th", { scope: "col" }, t("exam.calendar.periods")), h("th", { scope: "col" }, t("exam.calendar.kind")), h("th", { scope: "col" }, t("exam.calendar.name")), h("th", { scope: "col" }, h("span", { class: "sl-exam-visually-hidden" }, t("exam.calendar.remove"))))),
        h("tbody", {}, rows)
      )
    );
  }

  // ------------------------------------------------------------- the events

  /**
   * The events of the page's level (calendar-events): dates, kind, the name
   * as a field saved as it changes, and Remove with Undo; text only for whoever
   * may not change the level and in a closed year.
   */
  eventList() {
    const own = (this.data.events ?? []).filter((event) => this.own(event));
    const heading = h("h2", {}, t("exam.calendar.events.heading"));
    if (own.length === 0) return h("section", { class: "sl-exam-calendar-events" }, heading, h("p", { class: "sl-exam-quiet" }, t("exam.calendar.events.none")));
    const writable = this.data.canWrite;
    const rows = own.map((event) => {
      const dates = event.fromDate === event.toDate ? format.date(event.fromDate) : `${format.date(event.fromDate)} – ${format.date(event.toDate)}`;
      let nameCell = event.label ?? "";
      let removeCell = null;
      if (writable) {
        nameCell = h("input", {
          type: "text",
          class: "sl-exam-calendar-event-name",
          maxlength: "60",
          autocomplete: "off",
          value: event.label ?? "",
          placeholder: eventKindName(event.kind, t),
          "aria-label": t("exam.calendar.nameOf", { dates }),
        });
        saveOnChange(nameCell, {
          save: (value) => examApi(`/calendar/events/${event.id}`, { method: "PATCH", body: { label: value } }),
          onSaved: (answer) => {
            event.label = answer.label;
            this.drawView();
          },
        });
        removeCell = undoableButton({
          label: t("exam.calendar.remove"),
          class: "sl-exam-calendar-event-remove",
          "aria-label": t("exam.calendar.removeOf", { dates }),
          done: t("exam.calendar.events.removed"),
          action: async (onUndo) => {
            try {
              await countedAsSaving(examApi(`/calendar/events/${event.id}`, { method: "DELETE", onUndo }));
            } catch (error) {
              this.say(refusal(error));
              return;
            }
            this.data.events = this.data.events.filter((candidate) => candidate.id !== event.id);
            this.draw();
          },
          onUndone: () => this.reload(),
        });
      }
      return h(
        "tr",
        { "data-event": String(event.id), "data-event-kind": event.kind },
        h("td", {}, dates),
        h("td", {}, eventMark(event.kind), " ", eventKindName(event.kind, t)),
        h("td", {}, nameCell),
        writable ? h("td", {}, removeCell) : null
      );
    });
    return h(
      "section",
      { class: "sl-exam-calendar-events" },
      heading,
      h(
        "table",
        { class: "sl-exam-table sl-exam-calendar-event-table" },
        h(
          "thead",
          {},
          h(
            "tr",
            {},
            h("th", { scope: "col" }, t("exam.calendar.dates")),
            h("th", { scope: "col" }, t("exam.calendar.kind")),
            h("th", { scope: "col" }, t("exam.calendar.name")),
            writable ? h("th", { scope: "col" }, h("span", { class: "sl-exam-visually-hidden" }, t("exam.calendar.remove"))) : null
          )
        ),
        h("tbody", {}, rows)
      )
    );
  }
}

defineExamElement("calendar", CalendarView);
