/**
 * A course's lesson plan (`lesson-plan`, curriculum-and-lesson-plan design
 * D2-D8): `<sl-exam-plan>` for teachers and `<sl-exam-my-plan>` for students,
 * one grid of the school year's weeks (rows) and the course's weekly lessons
 * (columns), with Info per week. The students' grid, and a teacher's of a
 * closed year, only read.
 *
 * A teacher fills the lessons from the curriculum beside the grid - an item is
 * dragged to its place in a lesson, a click unfolds the lessons that hold it
 * and offers "Add to the chosen lesson" (assessments-from-planning D9) - or in
 * the cell from the corpus picker and as text. Entries,
 * lessons and weeks are moved by dragging (`grid-drag.js`) and by Alt with
 * the arrow keys on their handle; each move is one intent the server computes
 * (design D4) and offers Undo. The lesson's menu pushes and pulls everything
 * from it on that is not held and marks all its entries as held; an entry's
 * marks it as held and offers "Reached up to ..." (held-entries D4, D5).
 *
 * After every change the plan is asked anew and drawn with the scroll and the
 * focus where they were.
 *
 * What a lesson holds is shown as bricks with their kind's tag, grabbed
 * anywhere but their controls; the running lesson is marked as now, otherwise
 * the next one, by the school's clock from the answer, kept current while the
 * page is open (planning-bricks).
 *
 * The current week stands open, its lessons side by side with their day and
 * time; every other week is a slim row. The whole year stays on the page, so
 * a lesson can be dragged to any week, and the month bar above it leads there.
 *
 * On a teacher's page what was added or changed since their last visit is
 * marked (`change-marks.js`, planning-page-insights D4).
 */

import { fallingOut, fallsOutWords } from "./coverage-forecast.js";
import { announce, button, clearRefusals, countedAsSaving, dangerButton, defineExamElement, ExamElement, examApi, examMe, focusField, format, h, keepUnsent, linkButton, menu, openDanger, openDialog, pageHelp, popover, refusal, refusalNotice, saveOnChange, saveStatus, t, undoNotice } from "./frame.js";
import { enableGridDrag, halfOf, nearestOf } from "./grid-drag.js";
import { BRICKS, brickKeys, controlName, nameHeading, quietText, settleBricks, storeOnLeave } from "./brick-keys.js";
import { pickPages } from "./handout-picker.js";
import { icon } from "./icons.js";
import { kindName, namedKinds } from "./kind-badge.js";
import { brickOf, kindBadge, openNoteOnClick, pageLine, planningFlow } from "./curriculum.js";
import { followClock, hasEnded, lessonState, mondayOf, nextLesson, schoolClock } from "./lesson-time.js";
import { ChangeMarks } from "./change-marks.js";
import { countedRows, datedRows, fitOf, openingLesson } from "./plan-rows.js";
import { barQuery } from "./bar.js";
import { askReachedUpTo, heldMark, heldToggle, homeworkNotices, plannedTaskBrick, plannedWorkBrick, reachLines, runningLines, taskWords, workName } from "./held-controls.js";
import { openPlannedSettings, openPlannedWork, plannedIcon } from "./planned.js";
import { plannedKindName, waitText } from "./planned-words.js";
import { slideMark } from "./slides.js";
import { entryName } from "./calendar-names.js";
import { eventLine } from "./event-line.js";
import { viennaInstant } from "./periods.js";

/** The name of the time off that cancels a lesson: its own name, the holiday's, or its kind's (`school-calendar`). */
const offName = (by) => (by ? entryName(by, t) : null) || t("exam.plan.cancelled");

const keyOf = (date, period) => `${date}|${period}`;

/** What names a page (`path`) or an online test (`setupId`) among what a line does not use (`block-page-offers`). */
const unusedKey = (item) => (item.path ? `p|${item.path}` : `s|${item.setupId}`);

/**
 * The days a past lesson counts its entries not checked off, today included
 * (planning-quiet-editing D4): the server's `checkOffDays` in `exam/plan.js`,
 * which the plan's answer does not carry. A unit check keeps the two equal.
 */
const CHECK_OFF_DAYS = 14;

/** `date` (YYYY-MM-DD) moved by `days`. */
function addDays(date, days) {
  const at = new Date(`${date}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}
/** Where the panel's folding is remembered for `username` (lesson-plan). */
const panelKey = (username) => `sl-exam-plan-panel:${username}`;

/** A lesson that a click or a shift may fill: it takes place (held-entries D2). Its held entries stay in it. */
const isSlot = (lesson) => lesson && !lesson.cancelled;

/** Whether a lesson holds an entry that moves with the plan: one that is not held, a task brick included. */
const holdsMoving = (lesson) => lesson.entries.some((entry) => !entry.held);

/** A column's teachers, by name where the directory knows them. */
const teacherNames = (column) => column.teachers.map((teacher) => teacher.name ?? teacher.username).filter(Boolean).join(", ");

/**
 * How a view scrolls under a drag (`enableGridDrag`): a grid too wide for the
 * page in its own frame, every other with the page, from below the heads that
 * stay in place - for a pointer over the grid, not over the curriculum beside it.
 */
const dragView = (view) => ({
  // A lesson plan's grid always scrolls in its own frame, beside its sheet; a lesson log's only while it is wide.
  scroller: () => (view.ownFrame || view.scroller?.querySelector(":scope > .is-wide") ? view.scroller : null),
  topEdge: (x) => {
    const grid = view.scroller?.getBoundingClientRect();
    if (!grid || x < grid.left || x > grid.right) return 0;
    // On a phone the columns' heads are left out: the months' bar is the lowest of the heads.
    const head = view.scroller.querySelector("thead");
    return Math.max(0, head?.offsetHeight ? head.getBoundingClientRect().bottom : view.stickyEdge ?? 0);
  },
});

/** The month a week belongs to, that of its Thursday within the school year, as `YYYY-MM`: the week of 31 August opens September. */
const monthOf = (monday, year) => [[addDays(monday, 3), year.startsOn].sort()[1], year.endsOn].sort()[0].slice(0, 7);

/** The year or years the `weeks` of a semester lie in, within the school year: "2026/27", "2027". */
function yearsOf(weeks, year) {
  const [first, last] = [[weeks[0].monday, year.startsOn].sort()[1], [addDays(weeks.at(-1).monday, 4), year.endsOn].sort()[0]].map((date) => date.slice(0, 4));
  return first === last ? first : `${first}/${last.slice(2)}`;
}

/** The lesson's name for assistive technology: date, lesson, and whether it is cancelled. */
function lessonName(lesson, column) {
  const parts = [format.longDate(lesson.date), t("exam.plan.lessonOf", { title: column.title, period: column.period })];
  if (lesson.cancelled) parts.push(t("exam.plan.cancelledBy", { label: offName(lesson.cancelledBy) }));
  return parts.join(", ");
}

/** A week whose every lesson is cancelled and none holds content: one band with the time off's name. */
function bandOf(week) {
  const lessons = week.lessons.filter(Boolean);
  if (lessons.length === 0 || !lessons.every((lesson) => lesson.cancelled && lesson.entries.length === 0)) return null;
  return offName(lessons[0].cancelledBy);
}

/**
 * A test's sitting in a cell (a brick of its own colour) or in Info (with its
 * time): its name, linked where the payload links it. A brick that may be
 * moved (`movable`, lesson-log-tasks D5) is picked up like an entry. `mark` is
 * its icon for a teacher, `uses` the curriculum's items it is of, `open` what
 * a click on its name does (`workName`).
 */
function sittingLine(sitting, withTime = false, movable = false, { mark = null, uses = null, open = null } = {}) {
  const name = workName(sitting, { open });
  const time = withTime && sitting.opensAt ? ` ${format.weekdayDay(sitting.opensAt)} ${format.time(sitting.opensAt)}` : "";
  return h(
    "li",
    { class: `sl-exam-plan-sitting${withTime ? "" : " sl-exam-brick"}${movable && !withTime ? " is-movable" : ""}`, "data-brick": withTime ? null : "sitting", "data-sitting": movable && !withTime ? String(sitting.id) : null, "data-uses": uses },
    mark,
    h("span", { class: "sl-exam-plan-tag" }, t("exam.plan.test")),
    " ",
    name,
    time
  );
}

/** Whether an entry is planned content: a page or a text, not a task brick (lesson-log-tasks D3). */
const isMaterial = (entry) => entry.kind !== "task";

/** Whether an entry can be marked as held: a page or a text, not graded work that waits (assessments-from-planning D3). */
const isHoldable = (entry) => isMaterial(entry) && entry.kind !== "planned";

/** What an entry is called on its brick and in the names of its controls: a page's name, a dead page's path, a text, a task's name. */
const titleOf = (entry) => (entry.kind === "page" ? (entry.dead ? entry.path : entry.name) : entry.kind === "task" ? entry.name : entry.kind === "due" || entry.kind === "planned" ? entry.title : entry.text);

/** A page's kind for the names of its controls; none for a text or a dead page. */
const kindOf = (entry) => (entry.kind === "page" && !entry.dead ? entry.materialKind ?? null : null);

/** Whether `element` is seen whole: below the heads that stay in place, inside the window and, where the grid of `view` has one, its own frame. */
function inView(element, view) {
  const box = element.getBoundingClientRect();
  const { scroller, topEdge } = dragView(view);
  const frame = scroller()?.getBoundingClientRect() ?? { left: 0, bottom: window.innerHeight, right: window.innerWidth };
  return box.top >= topEdge(box.left) - 1 && box.bottom <= Math.min(frame.bottom, window.innerHeight) + 1 && box.left >= frame.left - 1 && box.right <= frame.right + 1;
}

/** The browser's clock as the school's, for a page without an answer that carries it. */
function browserNow() {
  const at = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return { date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`, time: `${pad(at.getHours())}:${pad(at.getMinutes())}` };
}

/**
 * The roles of a table whose rows are laid out as grids (the open week, the
 * slim rows, a phone's blocks): a browser drops a table's own semantics once
 * its parts are no longer displayed as a table, so they are said outright.
 */
function withTableRoles(table) {
  table.setAttribute("role", "table");
  for (const group of table.querySelectorAll("thead, tbody")) group.setAttribute("role", "rowgroup");
  for (const row of table.querySelectorAll("tr")) row.setAttribute("role", "row");
  for (const cell of table.querySelectorAll("td")) cell.setAttribute("role", "cell");
  for (const head of table.querySelectorAll("th")) head.setAttribute("role", head.scope === "col" ? "columnheader" : "rowheader");
  return table;
}

/** How a grid of `count` lessons a week is laid out. */
function layGrid(table, count) {
  table.style.setProperty("--plan-columns", String(count));
  return withTableRoles(table);
}

/** The least width of a lesson's column and of the weeks' (css/exam.css, `--plan-week-column`), in rem. */
const LESSON_REM = 9;
const WEEK_REM = 10.5;
const FORECAST_WEEK_REM = 7.25;

/**
 * Lets the grid in `scroller` scroll sideways in a frame of its own while its
 * lessons have too little room beside each other, and with the page
 * otherwise. Followed while the room changes: a narrower window, the
 * curriculum folded away. The next call takes the place of the last.
 */
function fitGrid(view, scroller) {
  const table = scroller.querySelector(".sl-exam-plan-grid");
  const fit = () => {
    // Not on the page yet: there is no room to measure.
    if (scroller.offsetWidth === 0) return;
    const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
    const weeks = table.classList.contains("sl-exam-forecast-grid") ? FORECAST_WEEK_REM : WEEK_REM;
    const least = (weeks + LESSON_REM * Number(table.style.getPropertyValue("--plan-columns"))) * rem;
    // The frame's outer width: its scroll bar must not decide whether it is one.
    table.classList.toggle("is-wide", scroller.offsetWidth < Math.floor(least));
  };
  view.widthObserver?.disconnect();
  view.widthObserver = new ResizeObserver(fit);
  view.widthObserver.observe(scroller);
  view.fitGrid = fit;
  fit();
}

/** A week's row as `past`, `current`, `future` or without time (null). */
function markWeek(row, state) {
  for (const each of ["past", "current", "future"]) row.classList.toggle(`is-${each}`, state === each);
}

/** The words of a lesson's time state, for its mark and its name: past, now, next, or none. */
const timeWords = (state) => (state === "past" ? t("exam.plan.past") : state === "now" ? t("exam.plan.now") : state === "next" ? t("exam.plan.nextLesson") : null);

/**
 * A brick's grip, menu and remove button in one chip at its top-right
 * (planning-quiet-editing D2): laid over the brick, shown by CSS only while
 * the pointer is on the brick or the focus in it, never taking room.
 */
function brickTools(...tools) {
  return h("span", { class: "sl-exam-brick-tools" }, tools);
}

/**
 * Where an entry dragged over `cell` lands (planning-bricks D4): before or
 * after the brick under the pointer, or the one nearest to it when the
 * pointer is elsewhere in the cell, or into the cell when it holds none.
 */
function entryTarget(cell, under, y, dragged) {
  const li = under.closest(".sl-exam-plan-entry");
  if (li && Number(li.dataset.entry) !== dragged.id) return { element: li, zone: halfOf(li, y) };
  if (li) return null;
  const others = [...cell.querySelectorAll(".sl-exam-plan-entry")].filter((each) => Number(each.dataset.entry) !== dragged.id);
  return nearestOf(others, y) ?? { element: cell, zone: "into" };
}

/**
 * Bricks that belong together highlighted together, with `is-partner`, while
 * the pointer is on one of them or the focus is in it: a task's two bricks -
 * in a lesson or in a week's Info - when both are shown (handout-named-bricks
 * D6), and an item of the curriculum's panel with every brick of it, or, from
 * a lesson of its unfolded list, its bricks in that lesson alone
 * (assessments-from-planning D9). A brick names its items in `data-uses`, what
 * lights them up names one in `data-shows`. Delegated from the plan's root,
 * so a redraw needs nothing; nothing is highlighted while a brick is dragged.
 */
function coupleBricks(root) {
  let shown = null;
  const clear = () => {
    for (const brick of root.querySelectorAll(".is-partner")) brick.classList.remove("is-partner");
    shown = null;
  };
  const partnersOf = (source) => {
    if (source.dataset.shows === undefined) {
      const bricks = [...root.querySelectorAll(`[data-task-id="${CSS.escape(source.dataset.taskId)}"]`)];
      return bricks.length > 1 ? bricks : [];
    }
    const cell = source.dataset.showsIn ? `.sl-exam-plan-cell[data-key="${CSS.escape(source.dataset.showsIn)}"] ` : "";
    const bricks = [...root.querySelectorAll(`${cell}[data-uses~="${CSS.escape(source.dataset.shows)}"]`)];
    return cell ? bricks : [...bricks, ...source.querySelectorAll(".sl-exam-plan-panel-add")];
  };
  const show = (source) => {
    if (source === shown) return;
    clear();
    if (!source || root.querySelector(".is-dragged")) return;
    shown = source;
    for (const each of partnersOf(source)) each.classList.add("is-partner");
  };
  const sourceOf = (target) => (target instanceof Element ? target.closest("[data-shows], [data-task-id]") : null);
  root.addEventListener("pointerover", (event) => show(sourceOf(event.target)));
  root.addEventListener("pointerout", (event) => {
    if (sourceOf(event.relatedTarget) !== shown) show(sourceOf(event.relatedTarget));
  });
  root.addEventListener("focusin", (event) => show(sourceOf(event.target)));
  root.addEventListener("focusout", (event) => {
    if (sourceOf(event.relatedTarget) !== shown) show(sourceOf(event.relatedTarget));
  });
  // A drag starts with the pointer down on a brick: the outlines go.
  root.addEventListener("pointerdown", clear);
  // A press that ends as a click lights them up again; what the click drew anew has the focus.
  root.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.isConnected) show(sourceOf(event.target));
  });
}

class PlanView extends ExamElement {
  /** Whether this is the students' read-only element. */
  get student() {
    return false;
  }

  async load() {
    const id = encodeURIComponent(this.params.course);
    const [plan, me] = await Promise.all([examApi(this.student ? (this.params.preview ? `/courses/${id}/plan/student-view` : `/my/courses/${id}/plan`) : `/courses/${id}/plan`), examMe()]);
    this.me = me;
    let curriculum = null;
    let curricula = null;
    if (!this.student && plan.canWrite) {
      this.marks ??= new ChangeMarks({ kind: "course", id: plan.course.id, view: this });
      const read = this.marks.read();
      if (plan.curriculum) curriculum = await examApi(`/curricula/${plan.curriculum.id}`).catch(() => null);
      else curricula = (await examApi("/curricula")).curricula;
      await read;
    }
    return { plan, curriculum, curricula };
  }

  render({ plan, curriculum, curricula }) {
    this.plan = plan;
    this.curriculum = curriculum;
    this.curricula = curricula;
    this.writable = !this.student && plan.canWrite === true;
    this.continuable = new Set(plan.continuable ?? []);
    this.lessons = new Map();
    for (const week of plan.weeks) for (const lesson of week.lessons) if (lesson) this.lessons.set(keyOf(lesson.date, lesson.period), lesson);
    this.order = [...this.lessons.values()].sort((a, b) => a.date.localeCompare(b.date) || a.period - b.period);
    // Opened without a week named, at the oldest lesson still to check off, chosen (quick-lesson-log D5).
    const named = new URLSearchParams(window.location.search).get("week");
    const openAt = !this.scrolled && !named && plan.openAt ? keyOf(plan.openAt.date, plan.openAt.period) : null;
    if (openAt && this.writable && this.lessons.has(openAt)) this.chosen = openAt;
    // Never none while the grid has a lesson that takes place (planning-ui-foundations D7).
    if (!this.chosen || !this.lessons.has(this.chosen)) this.chosen = this.firstEmptyFrom(plan.today) ?? this.takingPlaceFrom(plan.today);
    this.root ??= h("div", { class: `sl-exam sl-exam-plan${this.student ? " is-student" : ""}` });
    // The texts open as fields, by focus key, drawn open again by a redraw (planning-quiet-editing D1).
    this.open ??= new Set();
    this.status ??= this.writable ? saveStatus() : null;
    this.startClock(plan.now ?? { date: plan.today, time: "00:00" });
    this.redraw();
    this.readOutlook();
    if (!this.coupled) {
      this.coupled = true;
      coupleBricks(this.root);
    }
    if (this.writable && !this.dragging) {
      this.dragging = true;
      enableGridDrag(this.root, { sourceOf: (element) => this.sourceOf(element), targetAt: (x, y, item) => this.targetAt(x, y, item), drop: (item, element, zone) => this.dropAt(item, element, zone), ...dragView(this) });
      openNoteOnClick(this.root);
      brickKeys(this.root, { vertical: (event, brick) => this.brickUpDown(event, brick) });
    }
    if (!this.scrolled) {
      this.scrolled = true;
      // The week a link names (`?week=`, the course page's next lesson), else that of the lesson still to check off, else the current one.
      const week = named ?? (openAt ? plan.openAt.monday : "");
      // Measured first: a grid that gets a frame of its own scrolls there and not with the page.
      requestAnimationFrame(() => {
        this.fitGrid?.();
        const row = this.root.querySelector(`.sl-exam-plan-week[data-monday="${CSS.escape(week)}"]`) ?? this.root.querySelector(".sl-exam-plan-week.is-current");
        this.showWeek(row, { block: "center" });
        if (this.writable && !plan.year?.closed) this.focusOpening(row);
      });
    }
    return this.root;
  }

  /** Draws the page anew, with what was typed and not sent kept in its fields (planning-ui-foundations D5). */
  redraw() {
    keepUnsent(this.root, () => this.draw());
  }

  /**
   * The focus where the lesson log opens (planning-ui-foundations D7): the
   * chosen lesson when it lies in the week opened at, else that week's first
   * lesson that takes place, else its head - without scrolling and without
   * changing the choice.
   */
  focusOpening(row) {
    if (!row) return;
    const target =
      row.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(this.chosen ?? "")}"]`) ??
      [...row.querySelectorAll(".sl-exam-plan-cell[data-key]")].find((cell) => isSlot(this.lessons.get(cell.dataset.key))) ??
      row.querySelector(".sl-exam-plan-week-cell");
    if (!target) return;
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------- the clock

  /** Takes the school's clock from an answer and follows it while the page is open (planning-bricks D5). */
  startClock(now) {
    // The same answer drawn again keeps the clock that has run on since it came.
    if (this.clockFrom !== now) this.clock = schoolClock(now);
    this.clockFrom = now;
    this.stopClock ??= followClock(
      { current: () => this.clock.current() },
      () => this.timedLessons(),
      (current) => this.applyTime(current)
    );
  }

  disconnectedCallback() {
    this.stopClock?.();
    this.stopClock = null;
    this.stopScroll?.();
    this.stopScroll = null;
    this.widthObserver?.disconnect();
    this.widthObserver = null;
  }

  /** The dated lessons the marks follow, in order: `{ date, start, end, cancelled }`. */
  timedLessons() {
    return this.order ?? [];
  }

  /** The dated lesson a cell's `key` stands for, or null. */
  timeOf(key) {
    return this.lessons.get(key) ?? null;
  }

  /**
   * Marks every dated lesson by the clock (planning-bricks D5, D9): past, the
   * running one or else the next (in words), and the rest as future; a
   * cancelled lesson is past or future on its grey ground, never running or
   * next. In place: classes and the words beside them change, nothing is drawn
   * anew, so the focus and what is typed stay. Past is told by "over" beside
   * the times of the open week and, for assistive technology, in every cell's
   * name.
   */
  applyTime(now = this.clock.current()) {
    this.now = now;
    const lessons = this.timedLessons();
    const anchor = lessons.find((lesson) => lessonState(lesson, now) === "now") ?? nextLesson(lessons, now);
    // The window of the lessons still to check off (planning-quiet-editing D4), moving at midnight with the clock.
    const windowFrom = addDays(now.date, 1 - CHECK_OFF_DAYS);
    for (const cell of this.root.querySelectorAll(".sl-exam-plan-cell[data-key]")) {
      const timed = this.timeOf(cell.dataset.key);
      const state = !timed ? null : timed.cancelled ? (hasEnded(timed, now) ? "past" : "future") : timed === anchor ? (lessonState(timed, now) === "now" ? "now" : "next") : lessonState(timed, now) ?? "future";
      for (const each of ["past", "now", "next", "future"]) cell.classList.toggle(`is-${each}`, state === each);
      const head = cell.querySelector(".sl-exam-plan-cell-head");
      head?.querySelector(".sl-exam-plan-time-mark")?.remove();
      head?.querySelector(".sl-exam-plan-unchecked")?.remove();
      const words = timeWords(state);
      if (words && head && state !== "past") this.placeTimeMark(head, h("span", { class: `sl-exam-plan-mark sl-exam-plan-time-mark sl-exam-plan-${state}-mark` }, words));
      const over = cell.querySelector(".sl-exam-plan-over");
      if (over) over.hidden = state !== "past";
      const open = state === "past" && timed && !timed.cancelled && timed.date >= windowFrom ? this.uncheckedIn(cell.dataset.key) : 0;
      const counted = open > 0 ? t("exam.plan.unchecked", { count: open }) : null;
      if (counted && head) this.placeTimeMark(head, h("span", { class: "sl-exam-plan-mark sl-exam-plan-unchecked" }, counted));
      if (cell.dataset.name) cell.setAttribute("aria-label", [cell.dataset.name, words, counted].filter(Boolean).join(", "));
    }
    this.applyWeeks(now, anchor);
  }

  /** How many page and text entries of the lesson `key` are not held: counted only on a teacher's page that may change it. */
  uncheckedIn(key) {
    if (this.student || !this.writable || !this.plan) return 0;
    return (this.lessons.get(key)?.entries ?? []).filter((entry) => isHoldable(entry) && !entry.held).length;
  }

  /** A lesson's time mark and count follow its tools and, on a lesson plan, its number and date. */
  placeTimeMark(head, mark) {
    const before = [...head.querySelectorAll(":scope > :is(.sl-exam-plan-cell-tools, .sl-exam-forecast-number, .sl-exam-forecast-date, .sl-exam-plan-cancelled-mark, .sl-exam-plan-time-mark)")].at(-1);
    if (before) before.after(mark);
    else head.prepend(mark);
  }

  /** Each week's row as over, current (where the page opens) or to come: its date column and a whole-week band take the time's colour. */
  applyWeeks(now, anchor) {
    const monday = mondayOf(now.date);
    for (const row of this.root.querySelectorAll(".sl-exam-plan-week[data-monday]")) {
      const state = row.dataset.monday < monday ? "past" : row.dataset.monday === monday ? "current" : "future";
      markWeek(row, state);
      const words = row.querySelector(".sl-exam-plan-this-week");
      if (words) words.hidden = state !== "current";
      this.placeNextJump(row, state === "current" && anchor && mondayOf(anchor.date) !== monday ? anchor : null);
    }
  }

  /** In the head of the open week: the next lesson when it lies in a later week, leading there; nothing without `lesson`. */
  placeNextJump(row, lesson) {
    const there = row.querySelector(".sl-exam-plan-next-jump");
    const label = lesson ? `${t("exam.plan.nextLesson")}: ${format.weekdayDay(lesson.date)}, ${lesson.start}` : null;
    // Unchanged it stays, and with it the focus it may hold.
    if ((there?.textContent ?? null) === label) return;
    there?.remove();
    if (!lesson) return;
    const target = () => this.root.querySelector(`.sl-exam-plan-week[data-monday="${CSS.escape(mondayOf(lesson.date))}"]`);
    row.querySelector(".sl-exam-plan-week-cell")?.append(h("button", { type: "button", class: "sl-exam-plan-next-jump", "data-focus": "next-jump", onClick: () => this.showWeek(target(), { smooth: true, block: "center" }) }, label));
    // Drawn after the grid's stops were set: a stop only while the chosen lesson is in its week.
    this.settleStops();
  }

  // ----------------------------------------------------------- the months

  /** Where the page is left to the weeks: below the top bar, the module bar and this page's own sticky head. */
  get stickyEdge() {
    return this.monthBar ? this.monthBar.getBoundingClientRect().bottom : 0;
  }

  /** The teachers' names when every lesson has the same ones, said once above the weeks; null when they differ. */
  sharedTeachers() {
    const names = new Set(this.plan.columns.map(teacherNames));
    return names.size === 1 ? [...names][0] || null : null;
  }

  // ------------------------------------------------ what changed (planning-page-insights D4)

  /** Narrowed to what changed, only the weeks that hold a mark - in a lesson or a note -, and the semesters that hold such a week. */
  settleChanges() {
    if (!this.marks?.narrowed) return;
    const notes = new Map((this.plan?.weeks ?? []).map((week) => [week.monday, week.notes ?? []]));
    const parts = [...this.scroller.querySelectorAll(".sl-exam-plan-week, .sl-exam-forecast-add-row, .sl-exam-forecast-beyond")].map((element) => ({
      element,
      entries: [...[...element.querySelectorAll(".sl-exam-plan-cell[data-key]")].flatMap((cell) => this.lessons.get(cell.dataset.key)?.entries ?? []), ...(notes.get(element.dataset.monday) ?? [])],
    }));
    const semesters = [...this.scroller.querySelectorAll(".sl-exam-plan-semester")].map((element) => ({ element, within: [...element.parentElement.querySelectorAll(".sl-exam-plan-week")] }));
    this.marks.settle(parts, semesters);
  }

  /** The narrowing began: the choice on the first marked lesson, and the entries without a lesson unfolded when one of them is marked. It ended: back to the chosen lesson's week. */
  changesShown(on) {
    if (on) {
      const first = this.order.find((lesson) => lesson.entries.some((entry) => this.marks.has(entry)));
      if (first && isSlot(first)) this.choose(keyOf(first.date, first.period), false);
      if (!this.orphansOpen && this.plan?.orphans?.some((entry) => this.marks.has(entry))) this.root.querySelector(".sl-exam-plan-orphans-count")?.click();
      if (this.scroller) this.scroller.scrollTop = 0;
      return;
    }
    this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(this.chosen ?? "")}"]`)?.scrollIntoView({ block: "center" });
  }

  changesSeen() {
    this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(this.chosen ?? "")}"]`)?.focus();
  }

  /** The row an action leads to, shown: a way to a week that the narrowing hides ends it. */
  widenFor(find) {
    if (this.marks?.narrowed && find()?.closest("tr")?.hidden) this.marks.narrow(false);
    return find();
  }

  /** Brings a week's row into view: near the middle on opening, below the sticky head when asked for. */
  showWeek(row, { smooth = false, block = "start" } = {}) {
    if (!row) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A week taller than the page has room for starts at its head.
    if (row.offsetHeight > window.innerHeight * 0.55) block = "start";
    row.scrollIntoView({ block, behavior: smooth && !calm ? "smooth" : "auto" });
  }

  /**
   * The head above the weeks: the class and its year, and the bar that stays
   * in view - the year's months, each leading to its first week, and the way
   * back to the current week - and, where they never scroll away with the
   * months, to each semester and to the current week (planning-page-insights
   * D7). What is in view is marked while the page scrolls.
   */
  yearHead() {
    const { plan } = this;
    const months = new Map();
    for (const week of plan.weeks) {
      const month = monthOf(week.monday, plan.year);
      if (!months.has(month)) months.set(month, week.monday);
    }
    const rowOf = (monday) => this.root.querySelector(`.sl-exam-plan-week[data-monday="${CSS.escape(monday)}"]`);
    const today = mondayOf(this.clock.current().date);
    const inYear = plan.weeks.some((week) => week.monday === today);
    const head = h("h2", { class: "sl-exam-plan-class" }, plan.course.className.toUpperCase(), " ", h("span", {}, [plan.year.name, this.sharedTeachers()].filter(Boolean).join(", ")));
    const back = inYear ? button({ label: t("exam.plan.thisWeek"), class: "sl-exam-plan-to-today", "data-focus": "to-today", action: () => this.showWeek(this.widenFor(() => this.root.querySelector(".sl-exam-plan-scroll .sl-exam-plan-week.is-current")), { smooth: true, block: "center" }) }) : null;
    // Short on a phone, by its whole name for assistive technology.
    const semesters = [
      { semester: 1, name: t("exam.plan.semester1"), short: t("exam.plan.semester1Short") },
      { semester: 2, name: t("exam.plan.semester2"), short: t("exam.plan.semester2Short") },
    ]
      .filter(({ semester }) => plan.weeks.some((week) => week.semester === semester))
      .map(({ semester, name, short }) =>
        h(
          "button",
          { type: "button", class: "sl-exam-plan-month sl-exam-plan-to-semester", "data-semester": String(semester), "data-focus": `to-semester-${semester}`, "aria-label": name, onClick: () => this.showWeek(this.widenFor(() => this.root.querySelector(`.sl-exam-plan-semester[data-semester="${semester}"]`)), { smooth: true }) },
          h("span", { class: "sl-exam-plan-to-semester-long" }, name),
          h("span", { class: "sl-exam-plan-to-semester-short" }, short)
        )
      );
    this.jumps = h("div", { class: "sl-exam-plan-jumps" }, semesters, back);
    this.monthBar = h(
      "nav",
      { class: "sl-exam-plan-months", "aria-label": t("exam.plan.months") },
      [...months].map(([month, monday]) =>
        h("button", { type: "button", class: "sl-exam-plan-month", "data-month": month, "data-focus": `month-${month}`, "aria-label": format.monthYear(`${month}-01`), onClick: () => this.showWeek(this.widenFor(() => rowOf(monday)), { smooth: true }) }, format.monthShort(`${month}-01`))
      )
    );
    return [head, h("div", { class: "sl-exam-plan-bar" }, this.monthBar, this.jumps)];
  }

  /**
   * Marks the month and the semester of the first week in view, keeps that
   * month in view where the months scroll sideways, and marks "This week"
   * while the current week is in view.
   */
  markMonth() {
    const bar = this.monthBar;
    if (!bar?.isConnected) return;
    const head = this.scroller?.querySelector("thead");
    const edge = Math.max(this.stickyEdge, head?.offsetHeight ? head.getBoundingClientRect().bottom : 0) + 20;
    const rows = [...this.root.querySelectorAll(".sl-exam-plan-week[data-monday]:not([hidden])")];
    const shown = (rows.find((row) => row.getBoundingClientRect().bottom > edge) ?? rows.at(-1))?.dataset.monday;
    const month = shown ? monthOf(shown, this.plan.year) : null;
    for (const each of bar.children) {
      const on = each.dataset.month === month;
      if (on === (each.getAttribute("aria-current") === "true")) continue;
      if (!on) each.removeAttribute("aria-current");
      else {
        each.setAttribute("aria-current", "true");
        if (bar.scrollWidth > bar.clientWidth) bar.scrollLeft = each.offsetLeft - (bar.clientWidth - each.offsetWidth) / 2;
      }
    }
    const semester = this.plan.weeks.find((week) => week.monday === shown)?.semester;
    const current = this.root.querySelector(".sl-exam-plan-scroll .sl-exam-plan-week.is-current")?.getBoundingClientRect();
    const seen = Boolean(current) && current.top < window.innerHeight - 20 && current.bottom > edge;
    for (const each of this.jumps?.children ?? []) {
      const on = each.dataset.semester ? Number(each.dataset.semester) === semester : seen;
      if (on) each.setAttribute("aria-current", "true");
      else each.removeAttribute("aria-current");
    }
  }

  /** Follows the scrolling for the month in view, and the module bar's height for where the sticky head stands. */
  followScroll() {
    if (this.stopScroll) return;
    let waiting = false;
    const mark = () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        const bar = document.querySelector(".sl-exam-bar");
        this.root.style.setProperty("--plan-bar", `${bar && getComputedStyle(bar).position === "sticky" ? Math.round(bar.getBoundingClientRect().height) : 0}px`);
        // One line high or, with names and teachers, three: what comes into view stops below them.
        const head = this.scroller?.querySelector("thead")?.offsetHeight;
        if (head) this.root.style.setProperty("--plan-head", `${head + 8}px`);
        this.markMonth();
      });
    };
    // Captured, since a wide grid scrolls in its own frame and that scroll does not bubble.
    window.addEventListener("scroll", mark, { passive: true, capture: true });
    window.addEventListener("resize", mark);
    this.stopScroll = () => {
      window.removeEventListener("scroll", mark, { capture: true });
      window.removeEventListener("resize", mark);
    };
    mark();
  }

  // ----------------------------------------------------------- the legend

  /**
   * Every look of the lesson log this reader's page can show
   * (planning-page-insights D7), `[sample, words]`: real trays and bricks,
   * drawn by the grid's own classes and functions, so a look that changes
   * changes here too. The students' page shows no choice, no held entry and
   * no count; the lesson plan's looks only where the course uses one.
   */
  legendRows() {
    const { plan, student } = this;
    const [name, homework, project] = [t("exam.plan.legendPage"), t("exam.plan.legendHomework"), t("exam.plan.legendProject")];
    const today = this.clock.current().date;
    const due = addDays(today, 7);
    const list = (classes, ...bricks) => h("ul", { class: classes }, bricks);
    const day = h("p", { class: "sl-exam-plan-cell-when" }, h("span", { class: "sl-exam-plan-cell-day" }, format.weekdayDay(today)));
    const tray = (classes, ...content) =>
      withTableRoles(h("table", { class: "sl-exam-plan-grid" }, h("tbody", {}, h("tr", { class: "sl-exam-plan-week" }, h("td", { class: `sl-exam-plan-cell ${classes}` }, h("div", { class: "sl-exam-plan-cell-head" }, day.cloneNode(true), content))))));
    // A teacher's brick holds its words in a body beside its controls, a student's holds them itself.
    const body = (...content) => (student ? content : h("div", { class: "sl-exam-plan-entry-body" }, content));
    const page = (classes, ...content) => h("li", { class: `sl-exam-plan-entry sl-exam-brick ${classes}`, "data-brick": "page", "data-kind": "PRES" }, content);
    const task = (role) => h("li", { class: `sl-exam-plan-entry sl-exam-brick sl-exam-plan-task${role === "due" ? " is-due" : ""}`, "data-brick": "task", "data-role": role }, h("div", { class: "sl-exam-plan-entry-body" }, taskWords({ role, taskKind: "homework", name: homework, dueDate: due, handoutDay: today })));
    const usesPlan = student ? this.order.some((lesson) => lesson.forecast?.length > 0 || lesson.plannedDue?.length > 0) : Boolean(plan.forecast);
    return [
      [tray("is-next", h("span", { class: "sl-exam-plan-mark sl-exam-plan-next-mark" }, t("exam.plan.nextLesson"))), t("exam.plan.legendNext")],
      [tray("is-past", h("span", { class: "sl-exam-plan-over" }, t("exam.plan.over"))), t("exam.plan.legendPast")],
      [tray("is-cancelled", h("span", { class: "sl-exam-plan-mark sl-exam-plan-cancelled-mark" }, t("exam.plan.cancelled"))), t("exam.plan.legendCancelled")],
      student ? null : [tray("is-chosen"), t("exam.plan.legendChosen")],
      student ? null : [list("sl-exam-plan-entries", page("is-held has-held-toggle", heldToggle({ held: true }, name, () => {}), body(pageLine({ materialKind: "PRES", name })))), t("exam.plan.legendHeld")],
      student ? null : [h("span", { class: "sl-exam-plan-mark sl-exam-plan-unchecked" }, t("exam.plan.unchecked", { count: 2 })), t("exam.plan.legendUnchecked")],
      [list("sl-exam-plan-entries", page("", body(pageLine({ materialKind: "PRES", name }), reachLines({ reachedTo: t("exam.plan.legendReached") }))), page("is-continued", body(h("span", { class: "sl-exam-plan-continued" }, "↳ ", t("exam.plan.continued")), pageLine({ materialKind: "PRES", name }), reachLines({ continuedFrom: t("exam.plan.legendReached") })))), t("exam.plan.legendContinued")],
      usesPlan ? [list("sl-exam-plan-ghosts", h("li", { class: "sl-exam-plan-ghost sl-exam-brick", "data-brick": "ghost", "data-kind": "PRES" }, h("span", { class: "sl-exam-plan-ghost-mark" }, t("exam.forecast.mark")), " ", pageLine({ materialKind: "PRES", name }))), t("exam.plan.legendForecast")] : null,
      usesPlan ? [list("sl-exam-plan-ghosts", plannedTaskBrick({ title: homework, dueDate: due }, "handout")), t("exam.plan.legendPlanned")] : null,
      [list("sl-exam-plan-entries", task("handout"), task("due")), t("exam.plan.legendTasks")],
      [runningLines({ running: [{ name: project, dueDate: due }] }), t("exam.plan.legendRunning")],
      [list("sl-exam-plan-sittings", sittingLine({ name: t("exam.plan.legendTest") })), t("exam.plan.legendSitting")],
      ...namedKinds.map((kind) => [list("sl-exam-plan-entries", h("li", { class: "sl-exam-plan-entry sl-exam-brick", "data-brick": "page", "data-kind": kind }, kindBadge(kind))), kindName(kind)]),
    ].filter(Boolean);
  }

  /** Where the legend is drawn once it is unfolded: its samples are no part of the grid, and not on the page while folded. */
  legendHolder() {
    this.legend = h("div", { class: "sl-exam-plan-legend" });
    return this.legend;
  }

  drawLegend() {
    if (!this.legend || this.legend.childElementCount > 0) return;
    this.legend.append(
      this.student ? "" : h("h3", {}, t("exam.plan.legend")),
      // The samples are for the eye: never a stop, never an action.
      h("ul", { class: "sl-exam-plan-legend-list" }, this.legendRows().map(([sample, words]) => h("li", {}, h("div", { class: "sl-exam-plan-legend-sample", inert: true, "aria-hidden": "true" }, sample), h("span", { class: "sl-exam-plan-legend-words" }, words))))
    );
  }

  /** The students' legend: one line above the grid that unfolds, its state kept in this browser. */
  studentLegend() {
    const key = "sl-exam-plan-legend";
    let open = false;
    try {
      open = window.localStorage.getItem(key) === "1";
    } catch {
      // Folded away then.
    }
    const details = h("details", { class: "sl-exam-plan-legend-line", open }, h("summary", { "data-focus": "legend" }, t("exam.plan.legend")), this.legendHolder());
    if (open) this.drawLegend();
    details.addEventListener("toggle", () => {
      if (details.open) this.drawLegend();
      try {
        if (details.open) window.localStorage.setItem(key, "1");
        else window.localStorage.removeItem(key);
      } catch {
        // Without storage the state lasts as long as the page.
      }
    });
    return details;
  }

  // ----------------------------------------------------------- the choice

  /** The first lesson from `date` on that takes place and holds nothing but task bricks. */
  firstEmptyFrom(date) {
    const found = this.order.find((lesson) => lesson.date >= date && isSlot(lesson) && !lesson.entries.some(isMaterial));
    return found ? keyOf(found.date, found.period) : null;
  }

  /** The next lesson from `date` on that takes place, else the last one that does: the choice when every lesson ahead is filled. */
  takingPlaceFrom(date) {
    const taking = this.order.filter(isSlot);
    const found = taking.find((lesson) => lesson.date >= date) ?? taking.at(-1);
    return found ? keyOf(found.date, found.period) : null;
  }

  /** The next empty lesson after the one of `key`. */
  nextEmptyAfter(key) {
    const at = this.order.findIndex((lesson) => keyOf(lesson.date, lesson.period) === key);
    const found = this.order.slice(at + 1).find((lesson) => isSlot(lesson) && !lesson.entries.some(isMaterial));
    return found ? keyOf(found.date, found.period) : null;
  }

  choose(key, focus = true) {
    this.chosen = key;
    for (const cell of this.root.querySelectorAll(".sl-exam-plan-cell[data-key]")) {
      const on = cell.dataset.key === key;
      cell.classList.toggle("is-chosen", on);
      cell.tabIndex = on ? 0 : -1;
      cell.querySelector(".sl-exam-plan-chosen-mark")?.remove();
      if (on) cell.prepend(h("span", { class: "sl-exam-visually-hidden sl-exam-plan-chosen-mark" }, t("exam.plan.chosen")));
    }
    this.drawCellTools();
    this.settleStops();
    if (focus) this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(key)}"]`)?.focus();
  }

  /**
   * The grid's stops of the Tab key (planning-ui-foundations D7): the chosen
   * lesson, its tools, its bricks and the tools of its week; the bricks'
   * controls are reached from their brick. Every other lesson's and week's
   * are reached by moving the choice there.
   */
  settleStops() {
    const grid = this.writable ? this.root.querySelector(".sl-exam-plan-scroll > .sl-exam-plan-grid") : null;
    if (!grid) return;
    const chosen = this.chosen ? grid.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(this.chosen)}"]`) : null;
    const row = chosen?.closest("tr") ?? null;
    const ours = (element) => {
      const cell = element.closest(".sl-exam-plan-cell");
      return cell ? cell === chosen : element.closest("tr") === row || element.closest(".sl-exam-forecast-add-row") !== null;
    };
    settleBricks(grid, ours);
    for (const control of grid.querySelectorAll("tbody :is(a[href], button, input, select, textarea)")) {
      if (control.closest(BRICKS) || control.closest(".sl-exam-popover")) continue;
      control.tabIndex = ours(control) ? 0 : -1;
    }
  }

  /** Up and down on a brick of a lesson: to the brick above or below it, from the first back to the lesson. */
  brickUpDown(event, brick) {
    const cell = brick.closest(".sl-exam-plan-cell");
    if (!cell) return false;
    const bricks = [...cell.querySelectorAll(BRICKS)].filter((each) => each.hasAttribute("tabindex"));
    const at = bricks.indexOf(brick);
    const next = event.key === "ArrowUp" ? (at === 0 ? cell : bricks[at - 1]) : bricks[at + 1];
    next?.focus();
    return true;
  }

  // ----------------------------------------------------------- changes

  /** The `data-focus` key of the focused control. */
  focusKey() {
    return this.root.contains(document.activeElement) ? document.activeElement.closest("[data-focus]")?.dataset.focus ?? null : null;
  }

  /** Where the changes of this grid are sent: the course's routes. */
  get base() {
    return `/courses/${this.plan.course.id}`;
  }

  /** The route of an entry, below `base`. */
  entryPath(entry) {
    return `/plan/entries/${entry.id}`;
  }

  /** Moves an entry to `position` of `lesson`, which may be its own. */
  moveEntry(entry, lesson, position, options = {}) {
    return this.change("/plan/move", "PUT", { kind: "entry", from: { id: entry.id }, to: { date: lesson.date, period: lesson.period, position } }, options);
  }

  /** Sends a change, asks the plan anew and draws it with focus and scroll kept; offers Undo when the server does. `focusKey` may be read from the answer. */
  async change(path, method, body, { undoText = null, focusKey = this.focusKey(), after = null, told = null } = {}) {
    let token = null;
    const scroll = this.scrollState();
    try {
      const answer = await countedAsSaving(examApi(`${this.base}${path}`, { method, body, onUndo: (given) => (token = given) }));
      clearRefusals();
      after?.(answer);
      await this.refresh(typeof focusKey === "function" ? focusKey(answer) : focusKey, scroll);
      // A move by keyboard says where it went (planning-ui-foundations D9).
      if (told) announce(told);
      if (token) undoNotice({ text: [(typeof undoText === "function" ? undoText(answer) : undoText) ?? t("exam.plan.changed"), ...homeworkNotices(answer)].join(" "), token, onUndone: () => this.refresh(null, this.scrollState()) });
      return answer;
    } catch (error) {
      this.tell(refusal(error));
      return null;
    }
  }

  /** Where the grid and the page are scrolled to, to keep them there across a redraw. */
  scrollState() {
    return { left: this.scroller?.scrollLeft ?? 0, top: this.scroller?.scrollTop ?? 0, panel: this.root?.querySelector(".sl-exam-plan-panel")?.scrollTop ?? 0, page: window.scrollY };
  }

  /** The grid, the panel and the page where `scroll` (`scrollState`) says they were, after a drawing. */
  scrollBack(scroll) {
    if (scroll && this.scroller) {
      this.scroller.scrollLeft = scroll.left;
      this.scroller.scrollTop = scroll.top;
    }
    const panel = scroll?.panel ? this.root.querySelector(".sl-exam-plan-panel") : null;
    if (panel) panel.scrollTop = scroll.panel;
    if (scroll) window.scrollTo({ top: scroll.page });
  }

  async refresh(focusKey, scroll) {
    const data = await this.load();
    this.render(data);
    this.scrollBack(scroll);
    // Whoever types in a field again by now stays there: the answer may come between two letters.
    const typing = document.activeElement;
    if (this.root.contains(typing) && typing.matches("input[data-focus], textarea[data-focus]") && typing.value !== typing.defaultValue) return;
    if (focusKey) focusField(this.root.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`));
  }

  /** A refusal, in the notice layer at the window's lower edge (planning-ui-foundations D3). */
  tell(text) {
    refusalNotice(text);
  }

  // ------------------------------------------------------------- drawing

  draw() {
    const { plan } = this;
    const parts = [];
    if (!this.student) {
      parts.push(pageHelp({ id: "plan", content: [h("p", {}, t("exam.plan.help")), h("p", {}, t("exam.slides.helpLog")), h("p", {}, t("exam.doneEarlier.help")), h("p", {}, t("exam.notDone.help")), h("p", {}, t("exam.plan.helpKeys")), this.legendHolder(), ...planningFlow()], onShow: () => this.drawLegend() }), this.toolbar());
    }
    if (!plan.hasPeriods) {
      parts.push(h("p", { class: "sl-exam-empty" }, t("exam.plan.noPeriods")), this.orphansOpen ? this.orphansList() : null);
      this.root.replaceChildren(...parts.filter(Boolean));
      return;
    }
    if (plan.columns.length === 0) {
      parts.push(
        h("p", { class: "sl-exam-empty" }, (this.student ? t("exam.plan.noLessonsStudent") : t("exam.plan.noLessons"))),
        this.student ? null : h("p", {}, h("a", { href: `/exam/courses/${plan.course.id}#timetable` }, t("exam.plan.enterLessons")))
      );
    }
    if (this.student && this.order.some((lesson) => lesson.forecast?.length > 0)) parts.push(h("p", { class: "sl-exam-plan-forecast-explained", role: "note" }, h("span", { class: "sl-exam-plan-ghost-mark" }, t("exam.forecast.mark")), " ", t("exam.forecast.explained")));
    if (this.student && plan.columns.length > 0) parts.push(this.studentLegend());
    if (plan.columns.length > 0) {
      this.scroller = h("div", { class: "sl-exam-plan-scroll sl-exam-scroll" }, this.table());
      const panel = this.writable ? this.panel() : null;
      parts.push(this.marks?.line() ?? null, ...this.yearHead());
      parts.push(h("div", { class: `sl-exam-plan-layout${panel ? " has-panel" : ""}${this.folded ? " is-folded" : ""}` }, panel, this.scroller));
    }
    // Below the weeks and always in reach: from there an entry is dragged into the week in view.
    if (this.orphansOpen) parts.push(this.orphansList());
    this.root.replaceChildren(...parts.filter(Boolean));
    if (this.writable) this.drawCellTools();
    this.settleStops();
    this.settleChanges();
    this.applyTime();
    if (plan.columns.length > 0) {
      fitGrid(this, this.scroller);
      this.followScroll();
    }
  }

  /**
   * The lesson log's one row of head (planning-quiet-editing D6): the way
   * back to the course, the lesson plan's choice, the deviation in short,
   * the counts of cancelled lessons with content and of entries without a
   * lesson, the closed year, the students' view and the save status. A
   * notice with nothing to say is left out.
   */
  toolbar() {
    const { plan } = this;
    this.outlookOpen?.close();
    const items = [
      h("a", { href: `/exam/courses/${plan.course.id}`, class: "sl-exam-plan-back" }, t("exam.plan.backToCourse", { subject: plan.course.subject, className: plan.course.className.toUpperCase() })),
      ...this.forecastBar(),
      (this.outlookHolder = h("span", { class: "sl-exam-plan-outlook" }, this.outlookNotice())),
      this.cancelledCount(),
      this.orphansCount(),
      plan.year.closed ? h("span", { class: "sl-exam-closed-note", role: "note" }, t("exam.frame.yearClosed", { name: plan.year.name })) : null,
      linkButton({ label: t("exam.plan.studentView"), href: `/exam/courses/${plan.course.id}/plan/student-view`, title: t("exam.plan.studentViewTitle"), class: "sl-exam-plan-student-view sl-exam-quiet-action" }),
      this.status ? h("span", { class: "sl-exam-toolbar-end sl-exam-plan-status" }, this.status) : null,
    ];
    return h("div", { class: "sl-exam-toolbar sl-exam-plan-toolbar" }, items.filter(Boolean));
  }

  /**
   * Reads what the class is not taught any more (`coverage-forecast`) after
   * every drawing of a plan the server answered, for the notice in the row of
   * head; the last one stays while it is read, and stays when reading it
   * fails: the notice informs, and the lesson log does not wait for it.
   */
  async readOutlook() {
    const { plan } = this;
    if (this.student || !plan.curriculum || !plan.hasPeriods) return;
    const asked = (this.outlookAsked = (this.outlookAsked ?? 0) + 1);
    const answer = await examApi(`/classes/${plan.course.classId}/coverage-forecast?curriculumId=${plan.curriculum.id}`).catch(() => null);
    if (answer === null || asked !== this.outlookAsked) return;
    const before = this.outlook;
    this.outlook = answer.subjects[0] ?? null;
    if (JSON.stringify(before ?? null) === JSON.stringify(this.outlook)) return;
    const focused = this.outlookHolder.contains(document.activeElement);
    this.outlookOpen?.close();
    this.outlookHolder.replaceChildren(this.outlookNotice() ?? "");
    if (focused) this.outlookHolder.querySelector("button")?.focus({ preventScroll: true });
    // A change that pushed something out is told to whoever does not see the row.
    const count = this.outlook?.counts.notTaught ?? 0;
    if (before !== undefined && count > (before?.counts.notTaught ?? 0)) announce(fallsOutWords(count));
  }

  /** In the row: how many legal competences are not taught any more, opening their names and reasons in a box beside it. Null without one. */
  outlookNotice() {
    const count = this.outlook?.counts.notTaught ?? 0;
    if (count === 0) return null;
    const { classBoard, course, curriculum } = this.plan;
    const words = fallsOutWords(count);
    const toggle = h(
      "button",
      {
        type: "button",
        class: "sl-exam-action sl-exam-plan-outlook-count",
        "data-focus": "outlook",
        "aria-expanded": "false",
        title: words,
        "aria-description": words,
        onClick: () => {
          if (this.outlookOpen?.open) return this.outlookOpen.close();
          const query = new URLSearchParams(barQuery().slice(1));
          query.set("subject", String(curriculum.id));
          const board = classBoard && this.outlook.onBoard ? h("p", {}, h("a", { href: `${classBoard.href}?${query}` }, t("exam.outlook.toBoard", { name: course.className.toUpperCase() }))) : null;
          toggle.setAttribute("aria-expanded", "true");
          this.outlookOpen = popover({
            anchor: toggle,
            host: toggle.parentElement,
            content: [fallingOut(this.outlook), board],
            label: words,
            class: "sl-exam-plan-outlook-box",
            returnFocus: toggle,
            leave: true,
            onClose: () => toggle.setAttribute("aria-expanded", "false"),
          });
        },
      },
      t("exam.outlook.notTaughtShort", { count })
    );
    return toggle;
  }

  /** In the row: how many cancelled lessons hold content, as the jump to the first. */
  cancelledCount() {
    const holding = this.order.filter((lesson) => lesson.cancelled && lesson.entries.length > 0);
    if (holding.length === 0) return null;
    const first = holding[0];
    return button({
      label: t("exam.plan.cancelledContent", { count: holding.length }),
      class: "sl-exam-plan-cancelled-count",
      title: t("exam.plan.toFirstCancelled"),
      action: () => {
        const cell = this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(keyOf(first.date, first.period))}"]`);
        cell?.scrollIntoView({ block: "center" });
        cell?.focus();
      },
    });
  }

  /** In the row: how many entries have no lesson, unfolding their list at the window's lower edge. */
  orphansCount() {
    const count = this.plan.orphans?.length ?? 0;
    if (count === 0) return null;
    return h(
      "button",
      {
        type: "button",
        class: "sl-exam-action sl-exam-plan-orphans-count",
        "data-focus": "orphans-count",
        "aria-expanded": this.orphansOpen ? "true" : "false",
        "aria-controls": "sl-exam-plan-orphans",
        // Unfolded in place, at the window's lower edge: the grid keeps where it is scrolled to.
        onClick: (event) => {
          const toggle = event.currentTarget;
          this.orphansOpen = !this.orphansOpen;
          toggle.setAttribute("aria-expanded", this.orphansOpen ? "true" : "false");
          this.root.querySelector(".sl-exam-plan-orphans")?.remove();
          if (this.orphansOpen) this.root.append(this.orphansList() ?? "");
        },
      },
      t("exam.plan.orphansCount", { count })
    );
  }

  /** Unfolded from its count in the row, below the weeks and at the window's lower edge while they scroll: the entries on a date and period that is no lesson of the course any more. */
  orphansList() {
    const { orphans } = this.plan;
    if (!orphans || orphans.length === 0) return null;
    return h(
      "section",
      { class: "sl-exam-plan-orphans", id: "sl-exam-plan-orphans", "aria-label": t("exam.plan.orphans") },
      h("h2", {}, t("exam.plan.orphans")),
      h(
        "ul",
        { class: "sl-exam-plan-orphan-list" },
        orphans.map((entry) =>
          h(
            "li",
            {
              class: `sl-exam-plan-orphan sl-exam-brick${this.writable ? " is-movable" : ""}`,
              "data-entry": String(entry.id),
              "data-brick": brickOf(entry),
              "data-role": entry.kind === "task" ? entry.role : null,
              "aria-description": this.marks?.describe(entry) ?? null,
              "data-kind": entry.kind === "page" && !entry.dead ? entry.materialKind ?? null : null,
            },
            h("span", { class: "sl-exam-plan-orphan-when" }, `${format.weekdayDay(entry.date)}, ${t("exam.plan.periodN", { period: entry.period })}`),
            " ",
            entry.kind === "page" ? pageLine(entry, this.marks?.mark(entry)) : entry.kind === "task" ? taskWords(entry, { open: this.nameOpener(entry, `orphan-${entry.id}`) }) : [this.marks?.mark(entry), h("span", {}, titleOf(entry))],
            this.writable
              ? brickTools(
                  this.entryHandle(entry.kind === "task" || entry.kind === "planned" ? { ...entry, kind: "text", text: titleOf(entry) } : entry),
                  // A task brick is never removed by hand (lesson-log-tasks): dragged back into a lesson only.
                  entry.kind !== "task"
                    ? h(
                        "button",
                        { type: "button", class: "sl-exam-icon-button sl-exam-plan-remove", "aria-label": t("exam.plan.removeEntryOf", { label: this.entryName(entry, entry) }), title: t("exam.plan.removeEntryOf", { label: this.entryName(entry, entry) }), onClick: () => this.change(`/plan/entries/${entry.id}`, "DELETE", undefined, { undoText: t("exam.plan.entryRemoved") }) },
                        icon("x")
                      )
                    : null
                )
              : null
          )
        )
      ),
      // Last, so no entry starts its drag in the band at the window's edge that scrolls the page.
      h("p", { class: "sl-exam-quiet" }, t("exam.plan.orphansHelp"))
    );
  }

  table() {
    const { plan } = this;
    const weekdays = format.weekdayLongNames();
    // One subject on the whole site: a lesson is told by its day and period. Its name stands out only where it says more.
    const alike = this.sharedTeachers() !== null;
    const named = plan.columns.some((column) => column.title !== plan.course.subject);
    const head = h(
      "tr",
      {},
      h("th", { scope: "col", class: "sl-exam-plan-week-head" }, t("exam.plan.week")),
      plan.columns.map((column) =>
        h(
          "th",
          { scope: "col", class: "sl-exam-plan-column-head", "data-column": column.key },
          h("span", { class: "sl-exam-plan-column-when" }, `${weekdays[column.weekday - 1]}, ${t("exam.plan.periodN", { period: column.period })}`),
          h("span", { class: `sl-exam-plan-column-title${named ? "" : " sl-exam-visually-hidden"}` }, column.title),
          h("span", { class: `sl-exam-plan-column-teachers${alike ? " sl-exam-visually-hidden" : ""}` }, teacherNames(column))
        )
      ),
      h("th", { scope: "col", class: "sl-exam-plan-info-head" }, t("exam.plan.info"))
    );
    const groups = [];
    let semester = null;
    // The current week by the school's clock; applyTime keeps it current.
    const currentMonday = mondayOf(this.clock.current().date);
    for (const week of plan.weeks) {
      if (week.semester !== semester) {
        semester = week.semester;
        groups.push(this.semesterGroup(semester, plan.columns.length + 2, { years: yearsOf(plan.weeks.filter((each) => each.semester === week.semester), plan.year) }));
      }
      groups.at(-1).append(this.weekRow(week, week.monday === currentMonday));
    }
    const table = h("table", { class: "sl-exam-plan-grid", "aria-label": t("exam.plan.gridLabel", { subject: plan.course.subject }) }, h("thead", {}, head), groups);
    layGrid(table, plan.columns.length);
    table.addEventListener("keydown", (event) => this.keys(event));
    table.addEventListener("click", (event) => {
      if (!this.writable || event.target.closest("button, a, input, textarea, select, label")) return;
      const cell = event.target.closest(".sl-exam-plan-cell");
      if (cell && this.lessons.has(cell.dataset.key)) this.choose(cell.dataset.key, false);
    });
    return table;
  }

  /**
   * A semester's group of rows (planning-ui-foundations D12): its own `tbody`,
   * named by the semester's heading in its first row, with the `years` it
   * lies in and `beside` after it.
   */
  semesterGroup(semester, columns, { years = null, beside = null } = {}) {
    const id = `${this.localName}-semester-${semester}`;
    const name = semester === 1 ? t("exam.plan.semester1") : t("exam.plan.semester2");
    return h("tbody", { "aria-labelledby": id }, h("tr", { class: "sl-exam-plan-semester", "data-semester": String(semester) }, h("th", { scope: "rowgroup", colspan: String(columns) }, h("h2", { id, class: "sl-exam-plan-semester-heading" }, name, years ? h("span", { class: "sl-exam-plan-semester-years" }, ` ${years}`) : null), beside)));
  }

  /** Where a lesson stands, for the names of its controls and its bricks': its date and period. */
  whereOf(lesson) {
    return `${format.weekdayDay(lesson.date)}, ${t("exam.plan.periodN", { period: lesson.period })}`;
  }

  /** The accessible name of an entry's controls: its title, its kind and its lesson (planning-ui-foundations D8). */
  entryName(entry, lesson) {
    return controlName(t, { title: titleOf(entry), kind: kindOf(entry), where: lesson ? this.whereOf(lesson) : null });
  }

  weekRow(week, current) {
    const { plan } = this;
    const band = bandOf(week);
    const label = t("exam.plan.weekOf", { date: format.weekdayDay(week.monday), number: week.number });
    const head = h(
      "th",
      { scope: "row", class: "sl-exam-plan-week-cell" },
      this.writable ? this.weekHandle(week) : null,
      h("span", { class: "sl-exam-plan-week-date" }, format.weekdayDay(week.monday), h("span", { class: "sl-exam-plan-week-to" }, ` – ${format.dayMonth(addDays(week.monday, 4))}`)),
      h("span", { class: "sl-exam-plan-week-number" }, t("exam.plan.weekNumber", { number: week.number })),
      h("span", { class: "sl-exam-plan-this-week", hidden: !current }, t("exam.plan.thisWeek"))
    );
    const cells = band
      ? [h("td", { colspan: String(plan.columns.length), class: "sl-exam-plan-band" }, h("span", { class: "sl-exam-plan-band-label" }, band))]
      : week.lessons.map((lesson, index) => this.cell(lesson, plan.columns[index]));
    return h("tr", { class: `sl-exam-plan-week${current ? " is-current" : ""}${band ? " is-band" : ""}`, "data-monday": week.monday, "data-label": label, "aria-label": label }, head, cells, this.info(week));
  }

  cell(lesson, column) {
    if (!lesson) return h("td", { class: "sl-exam-plan-cell is-none" });
    const key = keyOf(lesson.date, lesson.period);
    const chosen = this.writable && this.chosen === key;
    // Past, now and next are the clock's (applyTime), not drawn here.
    const classes = ["sl-exam-plan-cell", lesson.cancelled ? "is-cancelled" : null, chosen ? "is-chosen" : null, lesson.cancelled && lesson.entries.length > 0 ? "has-cancelled-content" : null];
    const marks = [];
    if (lesson.cancelled) marks.push(h("span", { class: "sl-exam-plan-mark sl-exam-plan-cancelled-mark" }, offName(lesson.cancelledBy)));
    // The lesson's own tools in a chip at the head's start (planning-quiet-editing D2, D5), told apart from a brick's.
    const tools = this.writable && !lesson.cancelled ? h("span", { class: "sl-exam-plan-cell-tools" }, isSlot(lesson) ? this.lessonHandle(lesson, column) : null, this.lessonMenu(lesson, column)) : null;
    const cancelledTools = this.writable && lesson.cancelled && lesson.entries.length > 0 ? h("span", { class: "sl-exam-plan-cell-tools" }, this.lessonMenu(lesson, column)) : null;
    // "Mark all as held" (planning-quiet-editing D3): shown by CSS while the lesson is past or runs.
    const markAll = this.writable && this.offersMarkAll(lesson)
      ? button({ label: t("exam.plan.markAllHeld"), class: "sl-exam-plan-mark-all", "data-focus": `mark-all-${key}`, "aria-label": t("exam.plan.markAllHeldIn", { where: this.whereOf(lesson) }), action: () => this.markAllHeld(lesson) })
      : null;
    // An empty lesson that takes place says, while pointed at or focused, that it can be chosen and filled.
    const fillHint = this.writable && isSlot(lesson) && !lesson.entries.some(isMaterial) ? h("span", { class: "sl-exam-plan-fill-hint", "aria-hidden": "true" }, t("exam.plan.fillHint")) : null;
    const entries = h("ol", { class: "sl-exam-plan-entries" }, lesson.entries.map((entry, index) => this.entry(entry, lesson, index)));
    // A due element its homework follows shows as that homework's own due brick, not as forecast.
    const shownForecast = (lesson.forecast ?? []).filter((entry) => !(entry.kind === "due" && entry.taskId));
    const ghosts = !lesson.entries.some(isMaterial) && shownForecast.length > 0 ? this.ghosts(lesson) : null;
    if (ghosts) classes.push("has-forecast");
    return h(
      "td",
      {
        class: classes.filter(Boolean).join(" "),
        "data-key": key,
        "data-date": lesson.date,
        "data-period": String(lesson.period),
        "data-focus": `cell-${key}`,
        tabindex: this.writable ? (chosen ? "0" : "-1") : null,
        "data-name": lessonName(lesson, column),
        "aria-label": lessonName(lesson, column),
      },
      chosen ? h("span", { class: "sl-exam-visually-hidden sl-exam-plan-chosen-mark" }, t("exam.plan.chosen")) : null,
      // The lesson's own day in every week, with its time in the open week and on a phone, there with its period too (planning-page-insights D7); the cell's name says it already.
      h(
        "div",
        { class: "sl-exam-plan-cell-head" },
        tools ?? cancelledTools,
        marks,
        markAll,
        h(
          "p",
          { class: "sl-exam-plan-cell-when", "aria-hidden": "true" },
          column.title === this.plan.course.subject ? null : h("span", { class: "sl-exam-plan-cell-title" }, column.title),
          h("span", { class: "sl-exam-plan-cell-day" }, format.weekdayDay(lesson.date), h("span", { class: "sl-exam-plan-cell-period" }, `, ${t("exam.plan.periodN", { period: lesson.period })}`)),
          h("span", { class: "sl-exam-plan-cell-time" }, `${lesson.start}–${lesson.end}`),
          h("span", { class: "sl-exam-plan-over", hidden: true }, t("exam.plan.over"))
        )
      ),
      lesson.cancelled && lesson.entries.length > 0 ? h("p", { class: "sl-exam-plan-cancelled-content" }, t("exam.plan.cancelledContentHere")) : null,
      entries,
      ghosts,
      // A planned homework's due brick (homework-from-lesson-plan D3): after the content, never an entry.
      (lesson.plannedDue?.length ?? 0) > 0 ? h("ul", { class: "sl-exam-plan-ghosts sl-exam-plan-planned-due" }, lesson.plannedDue.map((item) => plannedTaskBrick(item, "due"))) : null,
      // A project running here (project-runs-in-lesson-log D4): after the content, never an entry.
      runningLines(lesson, { open: (project) => this.nameOpener({ ...project, taskKind: "project", role: "running" }, key) }),
      lesson.sittings.length > 0 ? h("ul", { class: "sl-exam-plan-sittings" }, lesson.sittings.map((sitting) => sittingLine(sitting, false, this.writable && sitting.movable === true, { mark: this.workIcon(sitting, lesson), uses: this.usedItems(sitting), open: this.nameOpener(sitting, key) }))) : null,
      h("div", { class: "sl-exam-plan-cell-add" }),
      fillHint
    );
  }

  /** Whether a lesson offers "Mark all as held": it takes place, on a day not after today, and holds a page or text not held. */
  offersMarkAll(lesson) {
    return Boolean(this.plan) && !lesson.cancelled && lesson.date <= this.plan.today && lesson.entries.some((entry) => isHoldable(entry) && !entry.held);
  }

  /** Every page and text entry of `lesson` held at once, with Undo; the focus to the lesson, as the button goes. */
  markAllHeld(lesson) {
    const key = keyOf(lesson.date, lesson.period);
    return this.change("/plan/held", "PUT", { date: lesson.date, period: lesson.period, held: true }, { focusKey: `cell-${key}`, undoText: t("exam.plan.allHeldMarked", { where: this.whereOf(lesson) }) });
  }

  entry(entry, lesson, index) {
    if (entry.kind === "task") return this.taskEntry(entry, lesson, index);
    if (entry.kind === "due") return this.dueElement(entry, lesson, index);
    if (entry.kind === "planned") return this.waitingEntry(entry, lesson, index);
    const label = entry.kind === "page" ? (entry.dead ? entry.path : entry.name) : entry.text;
    const continued = entry.continued ? h("span", { class: "sl-exam-plan-continued" }, "↳ ", t("exam.plan.continued")) : null;
    const brick = { "data-brick": brickOf(entry), "data-kind": entry.kind === "page" && !entry.dead ? entry.materialKind ?? null : null, "data-uses": this.usedItems(entry) };
    if (!this.writable) {
      return h(
        "li",
        { class: `sl-exam-plan-entry sl-exam-brick${entry.continued ? " is-continued" : ""}${entry.held ? " is-held" : ""}`, ...brick },
        heldMark(entry),
        continued,
        entry.kind === "page" ? pageLine(entry, slideMark(this.slideOf(entry))) : h("span", { class: "sl-exam-plan-text" }, entry.text),
        this.unusedBlockLine(entry),
        this.homeworkLine(entry, lesson),
        entry.note ? h("span", { class: "sl-exam-plan-note" }, entry.note) : null,
        reachLines(entry)
      );
    }
    let body;
    const mark = this.marks.mark(entry);
    const name = this.entryName(entry, lesson);
    if (entry.kind === "onlinetest") {
      // An online test of a lesson plan is renamed in its settings, for every place it stands (assessments-from-planning D2).
      body = [h("span", { class: "sl-exam-plan-tag" }, plannedKindName("onlinetest")), " ", mark, h("span", { class: "sl-exam-plan-task-name" }, entry.text), this.unusedBlockLine(entry)];
    } else if (entry.kind === "page") {
      const note = h("input", { type: "text", maxlength: "200", value: entry.note ?? "", class: "sl-exam-plan-note-field", "data-focus": `note-${entry.id}`, placeholder: t("exam.curriculum.notePlaceholder"), "aria-label": t("exam.plan.noteOf", { label: name }) });
      saveOnChange(note, { save: (value) => examApi(`${this.base}${this.entryPath(entry)}`, { method: "PATCH", body: { note: value } }), onSaved: (answer, value) => ((entry.note = value), this.marks.edited(entry)) });
      // An empty note offered in words in the chosen lesson (planning-quiet-editing D8), on the line the note's field takes; a click on it is a click on the brick.
      body = [pageLine(entry, [mark, slideMark(this.slideOf(entry))]), this.unusedBlockLine(entry), this.homeworkLine(entry, lesson), this.slideLine(entry, name), note, entry.note ? null : h("span", { class: "sl-exam-note-offer", "aria-hidden": "true" }, t("exam.plan.addNote"))];
    } else {
      // A text shown as text, a field when worked on (planning-quiet-editing D1).
      const text = quietText({
        value: entry.text,
        focusKey: `text-${entry.id}`,
        open: this.open,
        field: () => {
          const field = h("textarea", { rows: "1", maxlength: "200", class: "sl-exam-plan-text-field", "data-focus": `text-${entry.id}`, "aria-label": t("exam.plan.textOf", { label: name }) }, entry.text);
          return saveOnChange(field, { save: (value) => examApi(`${this.base}${this.entryPath(entry)}`, { method: "PATCH", body: { text: value } }), check: (value) => (value.trim() === "" ? t("exam.curriculum.textMissing") : null), onSaved: (answer, value) => ((entry.text = value), this.marks.edited(entry)) });
        },
      });
      // The mark and the text on one line (planning-page-insights D4).
      body = [mark ? h("div", {}, mark, text) : text];
    }
    const key = keyOf(lesson.date, lesson.period);
    // A lesson plan's entries (ForecastView) are never held: there is no plan with a today.
    const heldable = Boolean(this.plan) && (entry.held || (!lesson.cancelled && lesson.date <= this.plan.today));
    // Held is a check box on the brick (planning-quiet-editing D3), its first control.
    const toggle = heldable ? heldToggle(entry, name, () => this.change(`${this.entryPath(entry)}/held`, "PUT", { held: !entry.held }, { focusKey: `held-${entry.id}`, undoText: entry.held ? t("exam.plan.heldTakenBack", { label: titleOf(entry) }) : t("exam.plan.heldMarked", { label: titleOf(entry) }) })) : null;
    if (toggle) toggle.dataset.focus = `held-${entry.id}`;
    const items = [
      { key: "up", label: t("exam.plan.entryUp"), hidden: index === 0, action: () => this.moveEntry(entry, lesson, index - 1, { focusKey: `entry-${entry.id}` }) },
      { key: "down", label: t("exam.plan.entryDown"), hidden: index === lesson.entries.length - 1, action: () => this.moveEntry(entry, lesson, index + 1, { focusKey: `entry-${entry.id}` }) },
      { key: "reached", label: t("exam.plan.reachedUpTo"), hidden: lesson.cancelled || !this.continuable.has(key), action: () => this.reachedUpTo(entry, label) },
      // A lesson plan's planned homework gets its due element here (homework-due-element-and-matching D1).
      { key: "set-due", label: t("exam.forecast.setDue"), hidden: !this.homeworkPlace(entry), reason: this.setDueReason(entry), action: () => this.setDue(entry, lesson) },
      { key: "remove", label: t("exam.plan.removeEntry"), action: () => this.change(this.entryPath(entry), "DELETE", undefined, { focusKey: `cell-${key}`, undoText: t("exam.plan.entryRemoved") }) },
    ];
    return h(
      "li",
      {
        class: `sl-exam-plan-entry sl-exam-brick is-movable${entry.continued ? " is-continued" : ""}${entry.held ? " is-held" : ""}${toggle ? " has-held-toggle" : ""}`,
        "data-entry": String(entry.id),
        "data-focus": `brick-${entry.id}`,
        "aria-description": this.marks.describe(entry, entry.kind === "text" ? t("exam.planning.changeHint") : null),
        ...brick,
      },
      toggle,
      h("div", { class: "sl-exam-plan-entry-body" }, this.settingsIcon(entry, `planned-${entry.id}`), continued, body, this.reachFields(entry, name)),
      brickTools(this.entryHandle(entry, lesson), menu({ label: t("exam.plan.entryMenu", { label: name }), items, class: "sl-exam-plan-entry-menu", single: true, target: name }))
    );
  }

  // ------------------------------------------------------------ test slides

  /**
   * What `entry` - a brick, what shows through of the lesson plan, or an item
   * of the panel - is as a slide (slide-tests D7), or null: a lesson log's
   * brick by what the server said of it for this course, anything else by the
   * curriculum's item of its page, in a lesson log with the course's test of
   * it and whether missing questions count there. A student's plan knows none.
   */
  slideOf(entry) {
    if (entry.kind !== "page" || this.student) return null;
    if (entry.slide) return entry.slide;
    const item = (this.curriculum?.blocks ?? []).flatMap((block) => block.items).find((each) => each.kind === "page" && each.path === entry.path && each.testRequired !== undefined);
    if (!item) return null;
    const { online = true, tests = {} } = this.plan?.slides ?? {};
    return { testRequired: item.testRequired, questions: item.questions, category: item.category, expectedCategory: item.expectedCategory, error: item.testRequired && item.questions === 0 && online, test: tests[item.path] ?? null };
  }

  /**
   * What a presentation's brick of a lesson log says below its name (D4, D6):
   * the course's test of the slide, or on a held one the button that creates
   * it in the next lesson, or that the course weighs no test.
   */
  slideLine(entry, name) {
    const slide = this.plan ? entry.slide : null;
    if (!slide) return null;
    if (slide.test) return h("span", { class: "sl-exam-slide-line", "data-slide-test": String(slide.test.id) }, `${plannedKindName(slide.test.kind)}: `, h("a", { href: slide.test.href }, slide.test.name));
    if (slide.offer) {
      const label = slide.offer === "shorttest" ? t("exam.slides.offerShortTest") : t("exam.slides.offerTest");
      const created = (answer) => t("exam.slides.created", { kind: plannedKindName(answer.slideTest.kind), name: answer.slideTest.name, when: format.dateTime(answer.slideTest.opensAt) });
      return button({ label, class: "sl-exam-slide-create", "data-focus": `slide-test-${entry.id}`, "aria-label": t("exam.slides.offerOf", { offer: label, title: name }), action: () => this.change(`${this.entryPath(entry)}/slide-test`, "POST", undefined, { focusKey: `brick-${entry.id}`, undoText: created }) });
    }
    if (entry.held && slide.unweighed) return h("span", { class: "sl-exam-slide-line sl-exam-planned-why" }, t("exam.slides.unweighed"));
    return null;
  }

  /** Where the homework of `entry`'s page is planned in a lesson plan (`ForecastView`); never in a lesson log. */
  homeworkPlace() {
    return null;
  }

  /** Why "Set due ..." cannot be chosen on `entry`, or null. */
  setDueReason() {
    return null;
  }

  /** The line of a lesson plan's homework brick: when it is due, or where it is handed out. */
  homeworkLine() {
    return null;
  }

  /**
   * A planned homework's due element in a lesson plan
   * (homework-due-element-and-matching D1): "Due: <title>" in the colour of a
   * task's due brick, never a page; moved by its grip and removed like an
   * entry, never noted.
   */
  dueElement(entry, lesson, index) {
    const label = t("exam.forecast.dueElement", { title: entry.title });
    const line = h("span", { class: "sl-exam-plan-task-line" }, h("span", { class: "sl-exam-plan-tag" }, t("exam.forecast.dueTag")), " ", this.marks?.mark(entry), h("span", { class: "sl-exam-plan-task-name" }, entry.title));
    const classes = "sl-exam-plan-entry sl-exam-brick sl-exam-plan-task sl-exam-plan-due-element is-due";
    const brick = { "data-brick": "due-element", "data-due-of": entry.dueOf, "aria-label": label, "aria-description": this.marks?.describe(entry) ?? null };
    if (!this.writable) return h("li", { class: classes, ...brick }, h("div", { class: "sl-exam-plan-entry-body" }, line));
    const key = keyOf(lesson.date, lesson.period);
    const items = [
      { key: "up", label: t("exam.plan.entryUp"), hidden: index === 0, action: () => this.moveEntry(entry, lesson, index - 1, { focusKey: `entry-${entry.id}` }) },
      { key: "down", label: t("exam.plan.entryDown"), hidden: index === lesson.entries.length - 1, action: () => this.moveEntry(entry, lesson, index + 1, { focusKey: `entry-${entry.id}` }) },
      { key: "remove", label: t("exam.plan.removeEntry"), action: () => this.change(this.entryPath(entry), "DELETE", undefined, { focusKey: `cell-${key}`, undoText: t("exam.plan.entryRemoved") }) },
    ];
    const name = controlName(t, { title: label, where: this.whereOf(lesson) });
    return h(
      "li",
      { class: `${classes} is-movable`, "data-entry": String(entry.id), "data-focus": `brick-${entry.id}`, ...brick },
      h("div", { class: "sl-exam-plan-entry-body" }, line),
      brickTools(this.entryHandle({ ...entry, kind: "text", text: label }, lesson), menu({ label: t("exam.plan.entryMenu", { label: name }), items, class: "sl-exam-plan-entry-menu", single: true, target: name }))
    );
  }

  /**
   * An entry's "up to" and "from" as fields that save as they change, only
   * where set (held-entries D6): they come from "Reached up to ..." or MCP,
   * and emptied they go.
   */
  reachFields(entry, label) {
    const field = (name, value, prefix, accessibleName) => {
      if (!value) return null;
      const input = h("input", { type: "text", maxlength: "100", value, class: `sl-exam-plan-reach-field sl-exam-plan-${name === "reachedTo" ? "reached-to" : "continued-from"}-field`, "data-focus": `${name}-${entry.id}`, "aria-label": accessibleName });
      saveOnChange(input, { save: (text) => examApi(`${this.base}${this.entryPath(entry)}`, { method: "PATCH", body: { [name]: text } }), onSaved: () => this.marks.edited(entry) });
      return h("span", { class: "sl-exam-plan-reach" }, h("span", { class: "sl-exam-plan-reach-label", "aria-hidden": "true" }, prefix), input);
    };
    return [
      field("reachedTo", entry.reachedTo, t("exam.plan.upToLabel"), t("exam.plan.upToOf", { label })),
      field("continuedFrom", entry.continuedFrom, t("exam.plan.continuedFromLabel"), t("exam.plan.continuedFromOf", { label })),
    ];
  }

  /**
   * "Reached up to ..." (held-entries D4): asked in the page for how far the
   * class got, optional; confirmed, the entry continues in its teacher's next
   * lesson, with Undo.
   */
  reachedUpTo(entry, label) {
    askReachedUpTo(label, (text) => this.change(`${this.entryPath(entry)}/continue`, "POST", { text }, { focusKey: `entry-${entry.id}`, undoText: t("exam.plan.reachedNotice", { label }) }));
  }

  /**
   * A homework's or project's brick (lesson-log-tasks): moved like an entry -
   * by its grip, anywhere on it, Alt with the arrows, up and down in its
   * lesson -, never removed, noted or continued. Its name opens its dialog
   * while there is one, else its link is followed.
   */
  taskEntry(entry, lesson, index) {
    const classes = `sl-exam-plan-entry sl-exam-brick sl-exam-plan-task${entry.role === "due" ? " is-due" : ""}`;
    const brick = { "data-brick": "task", "data-role": entry.role, "data-task-id": entry.taskId === undefined ? null : String(entry.taskId), "data-uses": this.usedItems(entry) };
    if (!this.writable) return h("li", { class: classes, ...brick }, h("div", { class: "sl-exam-plan-entry-body" }, taskWords(entry)));
    const label = entry.role === "due" ? t("exam.plan.dueBrickName", { name: entry.name }) : t("exam.plan.handoutBrickName", { name: entry.name });
    // Alone, an action is a button with its arrow: its words would cover the name, whose click opens the dialog.
    const items = [
      { key: "up", icon: "arrow-up", label: t("exam.plan.entryUp"), hidden: index === 0, action: () => this.moveEntry(entry, lesson, index - 1, { focusKey: `entry-${entry.id}` }) },
      { key: "down", icon: "arrow-down", label: t("exam.plan.entryDown"), hidden: index === lesson.entries.length - 1, action: () => this.moveEntry(entry, lesson, index + 1, { focusKey: `entry-${entry.id}` }) },
    ];
    const name = controlName(t, { title: label, where: this.whereOf(lesson) });
    return h(
      "li",
      { class: `${classes} is-movable`, "data-entry": String(entry.id), "data-focus": `brick-${entry.id}`, ...brick },
      h("div", { class: "sl-exam-plan-entry-body" }, this.workIcon(entry, lesson), taskWords(entry, { open: this.nameOpener(entry, keyOf(lesson.date, lesson.period)) })),
      brickTools(this.entryHandle({ ...entry, kind: "text", text: label }, lesson), items.every((item) => item.hidden) ? null : menu({ label: t("exam.plan.entryMenu", { label: name }), items, class: "sl-exam-plan-entry-menu", single: true, target: name }))
    );
  }

  /**
   * The forecast this open lesson shows (`lesson-forecast`, design D3): pale
   * and marked as forecast in words, never dragged. A teacher who changes a
   * page's note takes the lesson over first (D4).
   */
  ghosts(lesson) {
    return h(
      "ul",
      { class: "sl-exam-plan-ghosts" },
      lesson.forecast.map((entry) => {
        // A due element is the planned due brick; once its homework follows it, that homework's own due brick stands for it (homework-due-element-and-matching D2).
        if (entry.kind === "due") return entry.taskId ? null : plannedTaskBrick({ title: entry.title, dueDate: entry.dueDate, forecastEntryId: entry.forecastEntryId }, "due");
        // A planned homework shows as its hand-out brick (homework-from-lesson-plan D3); taking the lesson over creates it.
        if (entry.plannedHomework) return this.plannedHandout(entry);
        // Every other planned graded work likewise (assessments-from-planning D3).
        if (entry.planned) return this.plannedGhost(entry, plannedWorkBrick(entry.planned, { forecastEntryId: entry.forecastEntryId }));
        const label = entry.kind === "page" ? (entry.dead ? entry.path : entry.name) : entry.text;
        let note = entry.note ? h("span", { class: "sl-exam-plan-note" }, entry.note) : null;
        if (this.writable && entry.kind === "page") {
          note = h("input", { type: "text", maxlength: "200", value: entry.note ?? "", class: "sl-exam-plan-note-field sl-exam-plan-ghost-note", "data-focus": `ghost-note-${entry.forecastEntryId}`, placeholder: t("exam.curriculum.notePlaceholder"), "aria-label": t("exam.forecast.ghostNoteOf", { label: controlName(t, { title: label, kind: kindOf(entry), where: this.whereOf(lesson) }) }) });
          note.addEventListener("change", () => this.takeOverWithNote(lesson, entry, note.value));
        }
        return h(
          "li",
          {
            class: "sl-exam-plan-ghost sl-exam-brick",
            "data-brick": "ghost",
            "data-kind": entry.kind === "page" && !entry.dead ? entry.materialKind ?? null : null,
            "data-forecast-entry": String(entry.forecastEntryId),
            "data-uses": this.usedItems(entry),
            "aria-label": t("exam.forecast.ghostName", { label }),
          },
          h("span", { class: "sl-exam-plan-ghost-mark" }, t("exam.forecast.mark")),
          " ",
          entry.kind === "page" ? pageLine(entry, slideMark(this.slideOf(entry))) : h("span", { class: "sl-exam-plan-text" }, entry.text),
          note ? [" ", note] : null,
          this.otherBlockLine(entry)
        );
      })
    );
  }

  /**
   * What an entry of the lesson plan says when its item belongs to a block
   * the course's class teaches in another grade (`curriculum-grades`,
   * `class-curriculum`): the block and that grade in words, and for the
   * teacher the way to the class's board, where a block is moved. Until then
   * the entry is a page like any other and creates no graded work.
   */
  otherBlockLine(entry) {
    const block = entry.otherBlock;
    if (!block || this.student) return null;
    // A block the class does not use at all (`subject-blocks`) says that, not a grade.
    if (block.used === false) return this.unusedBlockLine({ unusedBlock: block });
    // A page the class's line does not use in a block the class teaches (`block-page-offers`) says that, and leads to where it is taken.
    if (block.unusedItem) {
      return h(
        "span",
        { class: "sl-exam-plan-other-block is-unused-item", "data-unused": block.reason === "left" ? "left" : "notTaken" },
        h("span", { class: "sl-exam-plan-other-block-words" }, block.reason === "left" ? t("exam.pageOffers.panelEntryLeft", { title: block.title }) : t("exam.pageOffers.panelEntryNotTaken", { title: block.title })),
        this.gradePageLink()
      );
    }
    return h(
      "span",
      { class: "sl-exam-plan-other-block" },
      h("span", { class: "sl-exam-plan-other-block-words" }, t("exam.moved.entryOf", { title: block.title, grade: block.grade })),
      this.boardLink(block.id)
    );
  }

  /**
   * What an entry says when its page or online test belongs to a block the
   * course's class does not use (`subject-blocks`): the block, and that the
   * class leaves it out or does not take the offer; for the teacher the way
   * to the class's board, where that is changed. Null for a student.
   */
  unusedBlockLine(entry) {
    const block = entry.unusedBlock;
    if (!block || this.student) return null;
    return h(
      "span",
      { class: "sl-exam-plan-other-block is-unused" },
      h("span", { class: "sl-exam-plan-other-block-words" }, block.reason === "left" ? t("exam.offers.entryLeft", { title: block.title }) : t("exam.offers.entryNotTaken", { title: block.title })),
      this.boardLink(block.id)
    );
  }

  /** The link to the board of the course's class, with `blockId` chosen there; null for a class without a study programme and for a student. */
  boardLink(blockId = null) {
    const board = this.plan?.classBoard;
    if (!board || this.student || !this.writable) return null;
    return h("a", { class: "sl-exam-plan-board-link", href: `${board.href}${blockId === null ? "" : `?block=${blockId}`}` }, t("exam.moved.board"));
  }

  /**
   * A planned homework's hand-out brick, with "Belongs to an existing homework
   * ..." for a teacher while the course has a homework column without a
   * handout (homework-due-element-and-matching D6).
   */
  plannedHandout(entry) {
    const brick = plannedTaskBrick({ ...entry.plannedHomework, forecastEntryId: entry.forecastEntryId }, "handout");
    const items = this.plan?.homeworkWithoutHandout > 0 ? [{ key: "match", label: t("exam.plan.matchHomework"), action: () => this.matchHomework(entry.plannedHomework) }] : [];
    return this.plannedGhost(entry, brick, items);
  }

  /**
   * What a teacher's lesson log adds to the brick of planned graded work
   * (assessments-from-planning D6, D7): its icon with the settings, and a menu
   * with "Not in this class" after `items`.
   */
  plannedGhost(entry, brick, items = []) {
    const uses = this.usedItems(entry);
    if (uses) brick.dataset.uses = uses;
    if (!this.writable) return brick;
    const item = this.plannedItem(entry);
    const mark = this.settingsIcon(item, `planned-ghost-${entry.forecastEntryId}`, [this.skipAction()]);
    if (mark) brick.prepend(mark, " ");
    brick.append(" ", menu({ label: t("exam.plan.plannedMenu", { title: item.title }), items: [...items, { key: "skip", label: t("exam.planned.notInClass"), action: () => this.skipPlanned(item) }], class: "sl-exam-plan-planned-menu" }));
    return brick;
  }

  // --------------------------------------------------------- graded work

  /** A ghost's or a waiting brick's planned item as its dialog takes it. */
  plannedItem(entry) {
    const { kind, title, setup, readiness } = entry.planned;
    return { graded: kind, kind, title, setup, readiness, path: entry.path ?? null, setupId: entry.setupId ?? null, href: entry.dead ? null : entry.href ?? null, waiting: entry.waiting ?? null };
  }

  /**
   * The icon of a planned item - on the panel, in a lesson plan or not created
   * yet in the lesson log - with the dialog of its settings, which hold for
   * every class; null for any other entry and for a reader.
   */
  settingsIcon(item, focusKey, actions = []) {
    if (!this.writable || !item?.graded || !item.readiness) return null;
    const title = item.title ?? item.name ?? item.text ?? item.path;
    const readiness = item.waiting ? { ...item.readiness, ready: false } : item.readiness;
    const kind = item.graded;
    return plannedIcon({
      title,
      readiness,
      focusKey,
      open: () =>
        openPlannedSettings({
          curriculumId: this.curriculum?.id ?? this.plan.curriculum.id,
          item: { kind, path: item.path ?? null, setupId: item.setupId ?? null, title, href: item.href ?? null, setup: item.setup, readiness: item.readiness, waiting: item.waiting ?? null },
          blockId: this.curriculum?.blocks.find((block) => block.items.some((each) => each.id === (item.itemId ?? item.id)))?.id ?? null,
          actions,
          onSaved: () => this.refresh(null, this.scrollState()),
          onClose: () => this.focusIcon(focusKey),
        }),
    });
  }

  /** The focus back on an icon the page may have drawn anew while its dialog was open. */
  focusIcon(focusKey) {
    this.root.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
  }

  /** The brick of the created work `kind`, `id` as the page shows it now. */
  workNow(kind, id) {
    const weeks = this.plan.weeks.flatMap((week) => [...(week.tasks ?? []), ...(week.sittings ?? [])]);
    const all = [...this.order.flatMap((lesson) => [...lesson.entries, ...lesson.sittings]), ...(this.plan.orphans ?? []), ...weeks];
    return all.find((each) => each.graded === kind && each.readiness && (each.taskId ?? each.testId) === id) ?? null;
  }

  /**
   * The dialog of created graded work for this class, opened by its icon or
   * its name (work-name-opens-dialog D2); `focusKey` is what opened it, which
   * gets the focus back. One dialog for a double click.
   */
  async openWork(brick, focusKey) {
    if (this.openingWork) return;
    this.openingWork = true;
    const { graded: kind, plannedId = null } = brick;
    const id = brick.taskId ?? brick.testId;
    // The test of a slide is taken away by the slide's path (slide-tests D8).
    const item = { path: brick.itemPath ?? brick.slidePath ?? null, setupId: brick.setupId ?? null, title: brick.name };
    const planned = this.curriculum?.blocks.flatMap((block) => block.items).find((each) => each.setup && (item.setupId ? each.setupId === item.setupId : each.path === item.path));
    let closed = false;
    try {
      await openPlannedWork({
        course: this.plan.course,
        year: this.plan.year,
        work: { kind, id, title: brick.name, plannedId, removable: brick.removable === true, readiness: brick.readiness },
        template: planned?.setup.template ?? null,
        find: () => this.workNow(kind, id),
        onSaved: async () => {
          await this.refresh(null, this.scrollState());
          // Closed before the page was drawn anew: the focus went with the old name or icon.
          if (closed && document.activeElement === document.body) this.focusWork(focusKey, kind, id);
        },
        remove: plannedId === null ? null : () => this.skipPlanned(item),
        confirm: plannedId === null ? null : (body) => countedAsSaving(examApi(`${this.base}/plan/planned/confirm`, { method: "PUT", body: { plannedId, ...body } })),
        onClose: () => {
          closed = true;
          this.focusWork(focusKey, kind, id);
        },
      });
    } catch (error) {
      this.tell(refusal(error));
    } finally {
      this.openingWork = false;
    }
  }

  /**
   * The focus back on the name or icon that opened a dialog. When a date
   * changed there moved the brick, on the same name (or icon) where it stands
   * now, else on another name of the work, else on its icon
   * (work-name-opens-dialog D4).
   */
  focusWork(focusKey, kind, id) {
    const starts = (prefix) => this.root.querySelector(`[data-focus^="${CSS.escape(prefix)}"]`);
    const samePlace = focusKey.slice(0, focusKey.lastIndexOf("@") + 1);
    const target = this.root.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`) ?? starts(samePlace) ?? starts(`name-${kind}-${id}-`) ?? starts(`work-${kind}-${id}@`);
    target?.focus({ preventScroll: true });
  }

  /**
   * What a click on the name of created graded work does, for `workName`, or
   * null when it has no dialog and the link is followed. A task's brick, line
   * or Info uses what the task's one brick with the icon carries
   * (`workNow`); a sitting only its own, since another sitting of the test
   * may still be open to change. Looked up again at the click. Ctrl, Cmd,
   * Shift and Alt keep the browser's own way with a link. `place` tells the
   * names of the same work apart.
   */
  nameOpener(brick, place) {
    if (!this.writable) return null;
    const isTask = brick.taskId !== undefined;
    const kind = isTask ? brick.taskKind : brick.graded;
    const id = isTask ? brick.taskId : brick.testId;
    if (!isTask && !brick.readiness) return null;
    if (!this.workNow(kind, id)) return null;
    const focusKey = `name-${kind}-${id}-${isTask ? brick.role : `sitting-${brick.id}`}@${place}`;
    const onClick = (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const now = this.workNow(kind, id);
      if (!now) return;
      event.preventDefault();
      this.openWork(now, focusKey);
    };
    return { focusKey, onClick };
  }

  /** The icon of graded work this course has created, on its task's or its sitting's brick, with the dialog for this class. */
  workIcon(brick, lesson = null) {
    if (!this.writable || !brick.graded || !brick.readiness) return null;
    // A test over two lessons has its icon in both: each its own focus.
    const focusKey = `work-${brick.graded}-${brick.taskId ?? brick.testId}@${lesson ? keyOf(lesson.date, lesson.period) : ""}`;
    return plannedIcon({ title: brick.name, readiness: brick.readiness, focusKey, open: () => this.openWork(brick, focusKey) });
  }

  /** "Not in this class" as an action of the dialog. */
  skipAction() {
    return { label: t("exam.planned.notInClass"), class: "sl-exam-planned-skip", action: (item) => this.skipPlanned(item) };
  }

  /** Takes a planned item out of this course, with Undo; the lesson plan and the other courses keep it (D7). */
  skipPlanned({ path, setupId, title }) {
    return this.change("/plan/planned/skip", "PUT", setupId ? { setupId } : { path }, { undoText: t("exam.planned.skipped", { title }) });
  }

  /**
   * Graded work that waits in its lesson (assessments-from-planning D3): what
   * it is, why it waits and "Create now", moved like an entry, never held or
   * noted. A reader sees that it is planned.
   */
  waitingEntry(entry, lesson, index) {
    const kind = plannedKindName(entry.planned.kind);
    const title = entry.planned.title;
    const classes = `sl-exam-plan-entry sl-exam-brick is-planned is-waiting ${entry.planned.kind === "homework" || entry.planned.kind === "project" ? "sl-exam-plan-task" : "sl-exam-plan-sitting"}`;
    const brick = { "data-brick": "planned", "data-graded": entry.planned.kind, "data-uses": this.usedItems(entry), "aria-description": this.marks?.describe(entry) ?? null };
    const line = [h("span", { class: "sl-exam-plan-ghost-mark" }, t("exam.planned.mark")), " ", h("span", { class: "sl-exam-plan-task-line" }, h("span", { class: "sl-exam-plan-tag" }, kind), " ", this.marks?.mark(entry), h("span", { class: "sl-exam-plan-task-name" }, title))];
    if (!this.writable) return h("li", { class: classes, ...brick, "aria-label": t("exam.planned.brickName", { kind, title }) }, line);
    const name = this.entryName(entry, lesson);
    const item = this.plannedItem(entry);
    const create = () => this.change(`/plan/planned/${entry.id}/create`, "POST", undefined, { focusKey: `cell-${keyOf(lesson.date, lesson.period)}` });
    const createAction = { label: t("exam.planned.createNow"), kind: "primary", class: "sl-exam-planned-create", action: create };
    const items = [
      { key: "up", label: t("exam.plan.entryUp"), hidden: index === 0, action: () => this.moveEntry(entry, lesson, index - 1, { focusKey: `entry-${entry.id}` }) },
      { key: "down", label: t("exam.plan.entryDown"), hidden: index === lesson.entries.length - 1, action: () => this.moveEntry(entry, lesson, index + 1, { focusKey: `entry-${entry.id}` }) },
      { key: "skip", label: t("exam.planned.notInClass"), action: () => this.skipPlanned(item) },
    ];
    return h(
      "li",
      { class: `${classes} is-movable`, "data-entry": String(entry.id), "data-focus": `brick-${entry.id}`, ...brick },
      h(
        "div",
        { class: "sl-exam-plan-entry-body" },
        this.settingsIcon(item, `planned-${entry.id}`, [createAction, this.skipAction()]),
        h("span", {}, line),
        h("span", { class: "sl-exam-planned-why" }, waitText(entry.waiting)),
        button({ label: t("exam.planned.createNow"), class: "sl-exam-planned-create", "data-focus": `create-${entry.id}`, "aria-label": t("exam.planned.createNowOf", { title: name }), action: create })
      ),
      brickTools(this.entryHandle({ ...entry, kind: "text", text: title }, lesson), menu({ label: t("exam.plan.entryMenu", { label: name }), items, class: "sl-exam-plan-entry-menu", single: true, target: name }))
    );
  }

  /**
   * The dialog of "Belongs to an existing homework ...": the course's homework
   * columns without a handout, those whose name matches the page's title
   * first and marked, each with its name and due date. Choosing one gives it
   * the page as its handout, with Undo.
   */
  async matchHomework(planned) {
    let columns;
    try {
      ({ columns } = await examApi(`${this.base}/plan/homework-without-handout?path=${encodeURIComponent(planned.path)}`));
    } catch (error) {
      this.tell(refusal(error));
      return;
    }
    const dialog = openDialog({
      title: t("exam.plan.matchTitle", { title: planned.title }),
      class: "sl-exam-plan-match-dialog",
      body: [
        h("p", {}, t("exam.plan.matchHint", { title: planned.title })),
        h(
          "ul",
          { class: "sl-exam-plan-match-list" },
          columns.map((column) =>
            h(
              "li",
              { class: `sl-exam-plan-match-item${column.matches ? " is-match" : ""}`, "data-column": String(column.columnId) },
              button({
                label: column.name,
                class: "sl-exam-plan-match-choose",
                action: () => {
                  dialog.close();
                  this.change("/plan/match-homework", "POST", { path: planned.path, columnId: column.columnId }, { undoText: t("exam.plan.matchDone", { name: column.name, title: planned.title }) });
                },
              }),
              " ",
              h("span", { class: "sl-exam-plan-match-date" }, t("exam.plan.dueOn", { date: format.date(column.dueDate) })),
              column.matches ? [" ", h("span", { class: "sl-exam-plan-match-mark" }, t("exam.plan.matchSameName"))] : null
            )
          )
        ),
      ],
      actions: [button({ label: t("exam.common.cancel"), action: () => dialog.close() })],
    });
  }

  /** Takes over the forecast of `lesson` - with `upTo`, of every lesson up to it - and offers Undo. */
  takeOver(lesson, upTo = false) {
    return this.change("/plan/take-over", "POST", { date: lesson.date, period: lesson.period, upTo }, { focusKey: `cell-${keyOf(lesson.date, lesson.period)}`, undoText: upTo ? t("exam.forecast.takenOverUpTo") : t("exam.forecast.takenOver") });
  }

  /** A note typed into a forecast entry: the lesson is taken over, then the note is saved on the entry that came of it (D4). */
  async takeOverWithNote(lesson, ghost, value) {
    let token = null;
    try {
      const answer = await countedAsSaving(examApi(`${this.base}/plan/take-over`, { method: "POST", body: { date: lesson.date, period: lesson.period }, onUndo: (given) => (token = given) }));
      const made = answer.entries.find((entry) => entry.forecastEntryId === ghost.forecastEntryId);
      if (made && value.trim() !== (ghost.note ?? "")) await countedAsSaving(examApi(`${this.base}/plan/entries/${made.id}`, { method: "PATCH", body: { note: value } }));
      await this.refresh(made ? `note-${made.id}` : null, this.scrollState());
      if (token) undoNotice({ text: [t("exam.forecast.takenOver"), ...homeworkNotices(answer)].join(" "), token, onUndone: () => this.refresh(null, this.scrollState()) });
    } catch (error) {
      this.tell(refusal(error));
    }
  }

  /** "Back to the forecast from here": asks the server how many entries go, confirms with that number, then removes them with Undo. */
  async backToForecast(lesson) {
    const at = { date: lesson.date, period: lesson.period };
    let count;
    try {
      ({ count } = await examApi(`${this.base}/plan/back-to-forecast?count=1`, { method: "POST", body: at }));
    } catch (error) {
      this.tell(refusal(error));
      return;
    }
    if (count === 0) {
      this.tell(t("exam.forecast.backNothing"));
      return;
    }
    const dialog = openDialog({
      title: t("exam.forecast.backTitle"),
      class: "sl-exam-plan-back-dialog",
      body: h("p", {}, t("exam.forecast.backQuestion", { count, date: format.longDate(lesson.date) })),
      actions: [
        button({ label: t("exam.forecast.backConfirm", { count }), kind: "danger", class: "sl-exam-plan-back-confirm", action: () => (dialog.close(), this.change("/plan/back-to-forecast", "POST", at, { undoText: t("exam.forecast.backDone", { count }) })) }),
        button({ label: t("exam.common.cancel"), action: () => dialog.close() }),
      ],
    });
  }

  /**
   * In the row: the lesson plan the course chose, as a choice among its
   * curriculum's while it has some and as what is missing otherwise, and how
   * far the class is from it, in short, the whole sentence as its title and
   * description (lesson-forecast, several-lesson-plans D5,
   * planning-quiet-editing D6).
   */
  forecastBar() {
    const { plan } = this;
    const parts = [];
    if (!plan.curriculum) {
      parts.push(h("span", { class: "sl-exam-quiet sl-exam-plan-forecast-missing" }, t("exam.forecast.noCurriculum")));
    } else if (plan.curriculum.forecasts.length === 0) {
      parts.push(h("span", { class: "sl-exam-quiet sl-exam-plan-forecast-missing" }, t("exam.forecast.curriculumWithout"), " ", h("a", { href: `/exam/curricula/${plan.curriculum.id}${plan.grade ? `/grades/${plan.grade}` : ""}${barQuery()}` }, t("exam.forecast.toCurriculum"))));
    } else {
      const field = h(
        "select",
        { class: "sl-exam-plan-forecast-choice", "data-focus": "forecast-choice", disabled: !this.writable },
        h("option", { value: "", selected: plan.forecast === null }, t("exam.forecast.none")),
        plan.curriculum.forecasts.map((forecast) => h("option", { value: String(forecast.id), selected: plan.forecast?.id === forecast.id }, forecast.name))
      );
      const before = field.value;
      field.addEventListener("change", async () => {
        try {
          await countedAsSaving(examApi(this.base, { method: "PUT", body: { forecastId: field.value === "" ? null : Number(field.value) } }));
          await this.refresh("forecast-choice", this.scrollState());
        } catch (error) {
          field.value = before;
          this.tell(refusal(error));
        }
      });
      parts.push(
        h(
          "span",
          { class: "sl-exam-plan-forecast-line" },
          h("label", { class: "sl-exam-plan-forecast-toggle" }, t("exam.forecast.choose"), " ", field),
          plan.forecast ? [" ", h("a", { href: `/exam/forecasts/${plan.forecast.id}${barQuery()}`, class: "sl-exam-plan-forecast-link" }, t("exam.forecast.open"))] : null
        )
      );
    }
    const deviation = plan.deviation;
    if (deviation) {
      const where = deviation.behind > 0 ? t("exam.forecast.behind", { count: deviation.behind }) : deviation.behind < 0 ? t("exam.forecast.ahead", { count: -deviation.behind }) : t("exam.forecast.onCourse");
      const short = deviation.behind > 0 ? t("exam.forecast.behindShort", { count: deviation.behind }) : deviation.behind < 0 ? t("exam.forecast.aheadShort", { count: -deviation.behind }) : t("exam.forecast.onCourseShort");
      const whole = t("exam.forecast.deviation", { where, tookPlace: deviation.tookPlace, reached: deviation.reached, semester: deviation.semester });
      parts.push(h("span", { class: `sl-exam-plan-deviation${deviation.behind > 0 ? " is-behind" : ""}`, role: "status", title: whole, "aria-description": whole }, short));
      if (deviation.unfit > 0) {
        const unfit = t("exam.forecast.unfit", { count: deviation.unfit });
        parts.push(h("span", { class: "sl-exam-plan-unfit", role: "note", title: unfit, "aria-description": unfit }, h("span", { class: "sl-exam-plan-unfit-mark", "aria-hidden": "true" }, "⚠ "), t("exam.forecast.unfitShort", { count: deviation.unfit })));
      }
    }
    return parts;
  }

  entryHandle(entry, lesson = null) {
    // An orphan names the date and period it was left on.
    const name = this.entryName(entry, lesson ?? (entry.date ? entry : null));
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-plan-entry-handle", "data-entry-handle": String(entry.id), "data-focus": `entry-${entry.id}`, "aria-label": t("exam.plan.entryHandle", { label: name }), title: t("exam.plan.handleHint") },
      icon("grip-vertical")
    );
    if (lesson) handle.addEventListener("keydown", (event) => this.moveByKey(event, { kind: "entry", id: entry.id, lesson }));
    return handle;
  }

  lessonHandle(lesson, column) {
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-plan-lesson-handle", "data-lesson-handle": keyOf(lesson.date, lesson.period), "data-focus": `lesson-${keyOf(lesson.date, lesson.period)}`, "aria-label": t("exam.plan.lessonHandle", { name: lessonName(lesson, column) }), title: t("exam.plan.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => this.moveByKey(event, { kind: "lesson", lesson }));
    return handle;
  }

  weekHandle(week) {
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-plan-week-handle", "data-week-handle": week.monday, "data-focus": `week-${week.monday}`, "aria-label": t("exam.plan.weekHandle", { date: format.date(week.monday) }), title: t("exam.plan.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => this.moveByKey(event, { kind: "week", monday: week.monday }));
    return handle;
  }

  /**
   * The lesson's menu (planning-quiet-editing D5), grouped: moving - push
   * from here and pull back from here, each asking for its reach -, held -
   * every entry at once -, and the lesson plan - taking over, going back. A
   * lesson that offers one action shows it as a button.
   */
  lessonMenu(lesson, column) {
    const from = { date: lesson.date, period: lesson.period };
    const shift = (direction, scope) => () => this.change("/plan/shift", "PUT", { from, direction, scope }, { undoText: direction === "push" ? t("exam.plan.pushed") : t("exam.plan.pulled") });
    const reach = (direction) => [
      { key: `${direction}-column`, label: t("exam.plan.reachColumn"), action: shift(direction, "column") },
      { key: `${direction}-all`, label: t("exam.plan.reachAll"), action: shift(direction, "all") },
    ];
    // Pulling back fills a lesson that holds no entry that moves; held entries stay first (held-entries D2).
    const empty = !holdsMoving(lesson);
    const fromForecast = !lesson.entries.some(isMaterial) && lesson.forecast?.length > 0;
    const items = [
      { group: t("exam.plan.groupMoving") },
      { key: "push", label: t("exam.plan.push"), ask: t("exam.plan.pushReach"), choices: reach("push") },
      { key: "pull", label: t("exam.plan.pull"), ask: t("exam.plan.pullReach"), hidden: !empty || lesson.cancelled, choices: reach("pull") },
      { group: t("exam.plan.groupHeld") },
      // Every page and text entry held at once (held-entries D5), while one is not.
      { key: "held", label: t("exam.plan.markAllHeld"), hidden: !this.offersMarkAll(lesson), action: () => this.markAllHeld(lesson) },
      { group: t("exam.plan.groupLessonPlan") },
      // The forecast (lesson-forecast D4): taken over here or up to here, or the plan back to it from here on.
      { key: "take-over", label: t("exam.forecast.takeOver"), hidden: !fromForecast, action: () => this.takeOver(lesson) },
      { key: "take-over-up-to", label: t("exam.forecast.takeOverUpTo"), hidden: !fromForecast, action: () => this.takeOver(lesson, true) },
      { key: "back-to-forecast", label: t("exam.forecast.back"), hidden: !this.plan.usesForecast || lesson.cancelled, action: () => this.backToForecast(lesson) },
    ];
    const name = lessonName(lesson, column);
    return menu({ label: t("exam.plan.lessonMenu", { name }), items, class: "sl-exam-plan-lesson-menu", single: true, target: name, icon: "chevron-down" });
  }

  info(week) {
    const parts = [];
    // The week's events first (`calendar-events`, design D8); no link to the calendar.
    for (const event of week.events ?? []) parts.push(eventLine(event));
    // A task whose brick found no lesson (lesson-log-tasks): handed out or due, with its date.
    for (const item of week.tasks ?? []) {
      parts.push(
        h(
          "li",
          { class: `sl-exam-plan-homework sl-exam-plan-task-info${item.role === "due" ? " is-due" : ""}`, "data-task-id": item.taskId === undefined ? null : String(item.taskId), "data-uses": this.usedItems(item) },
          item.role === "handout" ? [h("span", { class: "sl-exam-plan-tag" }, t("exam.plan.handedOut")), " ", format.date(item.date), " · "] : null,
          this.workIcon(item),
          taskWords(item, { open: this.nameOpener(item, `info-${week.monday}`) })
        )
      );
    }
    // A planned homework due in a week without a lesson for it (homework-from-lesson-plan D3).
    for (const item of week.plannedDue ?? []) parts.push(plannedTaskBrick(item, "due"));
    for (const sitting of week.sittings ?? []) parts.push(sittingLine(sitting, true, false, { mark: this.workIcon(sitting), uses: this.usedItems(sitting), open: this.nameOpener(sitting, `info-${week.monday}`) }));
    const date = format.date(week.monday);
    const notes = (week.notes ?? []).map((note) => {
      if (!this.writable) return h("li", { class: "sl-exam-plan-week-note" }, note.text);
      const field = h("input", { type: "text", maxlength: "200", value: note.text, class: "sl-exam-plan-week-note-field", "data-focus": `week-note-${note.id}`, "aria-label": t("exam.plan.weekNote", { date }), "aria-description": this.marks.describe(note) });
      saveOnChange(field, { save: (value) => examApi(`/courses/${this.plan.course.id}/plan/entries/${note.id}`, { method: "PATCH", body: { text: value } }), check: (value) => (value.trim() === "" ? t("exam.curriculum.textMissing") : null), onSaved: () => this.marks.edited(note) });
      const removeName = t("exam.plan.removeWeekNote", { text: note.text, date });
      return h(
        "li",
        { class: "sl-exam-plan-week-note" },
        this.marks.mark(note),
        field,
        h("button", { type: "button", class: "sl-exam-icon-button sl-exam-plan-remove", "aria-label": removeName, title: removeName, onClick: () => this.change(`/plan/entries/${note.id}`, "DELETE", undefined, { focusKey: `week-note-new-${week.monday}`, undoText: t("exam.plan.weekNoteRemoved") }) }, icon("x"))
      );
    });
    let add = null;
    if (this.writable) {
      const field = h("input", { type: "text", maxlength: "200", class: "sl-exam-plan-week-note-new", "data-focus": `week-note-new-${week.monday}`, "aria-label": t("exam.plan.addWeekNote", { date }), placeholder: t("exam.plan.weekNotePlaceholder") });
      // Stored on Enter and on leaving the field (planning-ui-foundations D6).
      add = storeOnLeave(h("form", { class: "sl-exam-plan-week-note-add" }, field), field, (text, focusKey, clear) => this.change("/plan/notes", "POST", { monday: week.monday, text }, { focusKey, after: clear }));
    }
    return h("td", { class: "sl-exam-plan-info", "data-label": t("exam.plan.alsoThisWeek") }, parts.length > 0 ? h("ul", { class: "sl-exam-plan-derived" }, parts) : null, notes.length > 0 ? h("ul", { class: "sl-exam-plan-notes" }, notes) : null, add);
  }

  /** The chosen cell's own tools: a page from the picker and a text. */
  drawCellTools() {
    for (const holder of this.root.querySelectorAll(".sl-exam-plan-cell-add")) holder.replaceChildren();
    const lesson = this.chosen && this.lessons.get(this.chosen);
    if (!lesson || lesson.cancelled) return;
    const holder = this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(this.chosen)}"] .sl-exam-plan-cell-add`);
    if (!holder) return;
    const at = { date: lesson.date, period: lesson.period };
    const text = h("input", { type: "text", maxlength: "200", class: "sl-exam-plan-new-text", "data-focus": `new-text-${this.chosen}`, "aria-label": t("exam.plan.newTextIn", { where: this.whereOf(lesson) }), placeholder: t("exam.plan.newText") });
    holder.replaceChildren(
      button({
        label: t("exam.plan.addPages"),
        class: "sl-exam-plan-add-pages",
        "data-focus": `add-pages-${this.chosen}`,
        action: async () => {
          const paths = await pickPages({ courseId: this.plan.course.id });
          for (const [index, path] of paths.entries()) {
            const last = index === paths.length - 1;
            if (!last) {
              try {
                await countedAsSaving(examApi(`/courses/${this.plan.course.id}/plan/entries`, { method: "POST", body: { ...at, path } }));
              } catch (error) {
                this.tell(refusal(error));
                return;
              }
            } else await this.change("/plan/entries", "POST", { ...at, path }, { focusKey: `add-pages-${keyOf(at.date, at.period)}` });
          }
        },
      }),
      storeOnLeave(h("form", { class: "sl-exam-plan-add-text" }, text), text, (value, focusKey, clear) => this.change("/plan/entries", "POST", { ...at, text: value }, { focusKey, after: clear }))
    );
  }

  // ----------------------------------------------------------- the panel

  /**
   * Whether the curriculum's panel starts folded (planning-quiet-editing D9):
   * always at a phone's width; else as the teacher last left it ("1" folded,
   * "0" open), remembered for good; without that, as `foldedByDefault` says.
   */
  get folded() {
    // Folded or opened on this page: so it stays, a phone's width included.
    if (this.panelChoice) return this.panelChoice === "1";
    if (window.matchMedia?.("(max-width: 700px)").matches) return true;
    let stored = null;
    try {
      stored = window.localStorage.getItem(panelKey(this.me?.username));
    } catch {
      // Not remembered: the default then.
    }
    if (stored === "1") return true;
    if (stored === "0") return false;
    return this.foldedByDefault;
  }

  /** Beside the lesson log the panel starts folded when no lesson from today on that takes place is empty. */
  get foldedByDefault() {
    return this.firstEmptyFrom(this.plan.today) === null;
  }

  panel() {
    const folded = this.folded;
    const toggle = h(
      "button",
      {
        type: "button",
        class: "sl-exam-plan-panel-toggle",
        "aria-expanded": folded ? "false" : "true",
        "aria-controls": "sl-exam-plan-panel-body",
        onClick: () => {
          this.panelChoice = folded ? "0" : "1";
          try {
            window.localStorage.setItem(panelKey(this.me?.username), this.panelChoice);
          } catch {
            // Not remembered; it still folds now.
          }
          this.redraw();
        },
      },
      // The arrow points where the panel goes: it stands at the right of a lesson plan, at the left of a lesson log.
      icon(folded === this.ownFrame ? "chevron-left" : "chevron-right"),
      " ",
      t("exam.plan.curriculum")
    );
    const body = h("div", { class: "sl-exam-plan-panel-body", id: "sl-exam-plan-panel-body", hidden: folded }, this.curriculum ? this.curriculumList() : this.curriculumChoice());
    // A heading of its own, so its semesters (h3) and blocks (h4) follow in order (planning-ui-foundations D12).
    return h("aside", { class: "sl-exam-plan-panel", "aria-label": t("exam.plan.curriculum") }, h("h2", { class: "sl-exam-plan-panel-heading" }, toggle), body);
  }

  /**
   * The ids of the curriculum's items the brick of `entry` is of: the item it
   * was made from and those of the same page or online test - graded work's by
   * the item it was created from, else by its handout.
   */
  itemsOf(entry) {
    const path = entry.itemPath ?? entry.path ?? entry.handoutPath ?? null;
    const items = (this.curriculum?.blocks ?? []).flatMap((block) => block.items);
    return items.filter((item) => item.kind !== "divider" && (item.id === entry.itemId || (item.kind === "page" && path !== null && item.path === path) || (item.setupId && item.setupId === entry.setupId))).map((item) => item.id);
  }

  /** The items of `entry` as its brick's `data-uses`, or null for none. */
  usedItems(entry) {
    return this.itemsOf(entry).join(" ") || null;
  }

  /**
   * The lessons that hold each item, in order of date and period
   * (assessments-from-planning D9): a lesson holds it with an entry made from
   * it or of its page, with the hand-out brick of a task and with the first
   * lesson of a test created from it. What only shows through from the lesson plan is not held.
   */
  usesOf() {
    const uses = new Map();
    const tests = new Set();
    for (const lesson of this.order) {
      const sittings = lesson.sittings.filter((sitting) => !sitting.makeup && !tests.has(sitting.testId));
      for (const sitting of sittings) tests.add(sitting.testId);
      const here = new Set([...lesson.entries.filter((entry) => entry.kind !== "due" && entry.role !== "due"), ...sittings].flatMap((entry) => this.itemsOf(entry)));
      for (const id of here) uses.set(id, [...(uses.get(id) ?? []), lesson]);
    }
    return uses;
  }

  /**
   * The items of `block` no lesson holds yet: those the panel does not tick,
   * no divider (planning-page-insights D8), and nothing the course did
   * earlier - the texts of a block done earlier as a whole included
   * (course-done-earlier D2) - and nothing it does not do on purpose
   * (`course-not-done`).
   */
  unplannedIn(block) {
    const whole = this.earlierIn(block).state === "all";
    return block.items.filter((item) => item.kind !== "divider" && !this.uses.has(item.id) && !this.isEarlier(item) && !this.isNotDone(item) && !(whole && item.kind === "text") && !this.unusedOf(item, block));
  }

  // ------------------------------------------- what the line does not use (`block-page-offers`)

  /**
   * Why `item` of `block` does not count for this panel, or null for one that
   * counts: `notTaken` for an offer the course's line does not take, `left`
   * for a page of the standard it leaves out. Read from the lesson log's
   * `unusedItems`, which follow the line of the course's class - the
   * curriculum's own `used` speaks of its default line, which need not be
   * that one. Such an item stays in its block and can be placed; it is not
   * told as not planned yet and is no part of "done earlier as a whole".
   */
  unusedOf(item, block) {
    if (item.kind !== "page" && item.kind !== "onlinetest") return null;
    if (this.unusedFor !== this.plan) {
      this.unusedFor = this.plan;
      // By block and page; the server names a page that no block of the course uses once, under its first block, so the page alone answers for the others.
      this.unusedByKey = new Map();
      for (const each of this.plan?.unusedItems ?? []) {
        const reason = each.reason === "left" ? "left" : "notTaken";
        this.unusedByKey.set(`${each.blockId}|${unusedKey(each)}`, reason);
        if (!this.unusedByKey.has(unusedKey(each))) this.unusedByKey.set(unusedKey(each), reason);
      }
    }
    return this.unusedByKey.get(`${block.id}|${unusedKey(item)}`) ?? this.unusedByKey.get(unusedKey(item)) ?? null;
  }

  /** The words for `reason` (`unusedOf`), those of the class's board: "Angebot, nicht genommen", "weggelassen", and "Angebot" beside a lesson plan. */
  unusedWords(reason) {
    if (reason === "left") return t("exam.board.leftOut");
    return reason === "offer" ? t("exam.board.offer") : `${t("exam.board.offer")}, ${t("exam.board.notTaken")}`;
  }

  /**
   * Whether `item` of `block` is an offer the course's line takes
   * (`block-page-offers`, "An offer the line takes is named where it is
   * planned"): read from the lesson log's `takenOffers`, which follow the
   * line of the course's class. It counts as any page and is named as an
   * offer in words; a page of the standard is not.
   */
  offerTaken(item, block) {
    if (item.kind !== "page" && item.kind !== "onlinetest") return false;
    // A lesson plan's page has no lesson log (`plan` is undefined there): no line, so no offer is named.
    if (!this.offerKeys || this.offersFor !== this.plan) {
      this.offersFor = this.plan;
      this.offerKeys = new Set((this.plan?.takenOffers ?? []).map((each) => `${each.blockId}|${unusedKey(each)}`));
    }
    return this.offerKeys.has(`${block.id}|${unusedKey(item)}`);
  }

  /** The items of the blocks shown that do not count (`unusedOf`). */
  get unusedShown() {
    return this.shownBlocks.flatMap((block) => block.items.filter((item) => this.unusedOf(item, block)));
  }

  /**
   * The way to the page of the grade, where a line takes an offer and leaves
   * a page out: opened with the course in the bar, that page shows the line
   * of the course's class. The panel itself has no control for it - a click
   * in one class's lesson log would cut the class loose from its line
   * (block-page-offers D7). Null for a student and without a curriculum.
   */
  gradePageLink() {
    if (this.student || !this.curriculum) return null;
    const grade = this.panelGrade;
    return h("a", { class: "sl-exam-plan-board-link sl-exam-plan-grade-link", href: this.curriculumHref }, grade === null ? t("exam.pageOffers.panelToCurriculum") : t("exam.pageOffers.panelToGrade", { grade }));
  }

  /** One quiet line under the panel's head while a block shown holds what does not count: what that means, and where it is changed. */
  unusedHint() {
    if (this.unusedShown.length === 0) return null;
    return h("p", { class: "sl-exam-quiet sl-exam-plan-panel-hint sl-exam-plan-unused-hint" }, t("exam.pageOffers.panelHint"), " ", this.gradePageLink());
  }

  // ---------------------------------------------------------- done earlier

  /** Whether a lesson log's panel offers "Done earlier": the teacher's page of an open year. */
  get marksEarlier() {
    return Boolean(this.plan?.doneEarlier) && this.writable && !this.plan.year?.closed;
  }

  /** Whether the course did the page or online test of `item` earlier (course-done-earlier D1); never a text or a divider. */
  isEarlier(item) {
    const marked = this.plan?.doneEarlier;
    if (!marked) return false;
    if (item.kind === "page") return marked.pages.includes(item.path);
    return item.kind === "onlinetest" && marked.onlineTests.some((each) => each.setupId === item.setupId);
  }

  /**
   * What of `block` is done earlier (D2): `{ items, done, state }`, its pages and online tests, how many of them are marked, and `all`, `some` or `none`.
   * Only what the course's line uses is asked (`block-page-offers`): an offer not taken keeps no block from being done as a whole.
   */
  earlierIn(block) {
    // Nor what the course does not do on purpose (`course-not-done`): a block is done earlier as a whole by what is left, and with nothing left it is not.
    const items = block.items.filter((item) => (item.kind === "page" || item.kind === "onlinetest") && !this.unusedOf(item, block) && !this.isNotDone(item));
    const done = items.filter((item) => this.isEarlier(item)).length;
    return { items, done, state: done === 0 ? "none" : done === items.length ? "all" : "some" };
  }

  /** Marks `items` - pages and online tests - or the whole of `block` as done earlier, or takes the mark away; told with Undo. */
  setEarlier({ items = null, block = null, done, label, focusKey }) {
    const body = block ? { blockId: block.id, done } : { items: items.map((item) => (item.kind === "page" ? { path: item.path } : { setupId: item.setupId })), done };
    return this.change("/plan/done-earlier", "PUT", body, { focusKey, undoText: done ? t("exam.doneEarlier.marked", { label }) : t("exam.doneEarlier.unmarked", { label }) });
  }

  /** "Done earlier" as a box: ticked while it holds, half-ticked for some of a block, its name saying of what. */
  earlierToggle({ pressed, some = false, name, focus, action }) {
    const box = h("input", { type: "checkbox", "data-focus": focus, "aria-label": t("exam.doneEarlier.actionOf", { label: name }), checked: pressed, indeterminate: some });
    box.addEventListener("change", action);
    return h("label", { class: "sl-exam-earlier-toggle" }, box, h("span", {}, t("exam.doneEarlier.action")));
  }

  // ------------------------------------------- not done, on purpose (`course-not-done`)

  /** Whether the course does not do the page or online test of `item`, on purpose; never a text or a divider. */
  isNotDone(item) {
    const marked = this.plan?.notDone;
    if (!marked) return false;
    if (item.kind === "page") return marked.pages.includes(item.path);
    return item.kind === "onlinetest" && marked.onlineTests.some((each) => each.setupId === item.setupId);
  }

  /** Marks `item` - a page or an online test - as not done on purpose, or takes the mark away; told with Undo. The server takes "done earlier" away from it in the same step, and one Undo puts both back. */
  setNotDone({ item, done, label, focusKey }) {
    const body = { items: [item.kind === "page" ? { path: item.path } : { setupId: item.setupId }], done };
    return this.change("/plan/not-done", "PUT", body, { focusKey, undoText: done ? t("exam.notDone.marked", { label }) : t("exam.notDone.unmarked", { label }) });
  }

  /** "Not done, on purpose" as a box beside "Done earlier", its name saying of what. */
  notDoneToggle({ pressed, name, focus, action }) {
    const box = h("input", { type: "checkbox", "data-focus": focus, "aria-label": t("exam.notDone.actionOf", { label: name }), checked: pressed });
    box.addEventListener("change", action);
    return h("label", { class: "sl-exam-earlier-toggle sl-exam-not-done-toggle" }, box, h("span", {}, t("exam.notDone.action")));
  }

  /** What a block's head says of what was done earlier, with the toggle that marks all of it; null where nothing is marked and nothing can be. */
  earlierHead(block) {
    const { items, done, state } = this.earlierIn(block);
    if (items.length === 0 || (state === "none" && !this.marksEarlier)) return null;
    const some = state === "some" ? h("span", { class: "sl-exam-plan-earlier-some" }, t("exam.doneEarlier.blockSome", { done, count: items.length })) : null;
    if (!this.marksEarlier) return state === "all" ? h("span", { class: "sl-exam-plan-earlier" }, icon("history"), t("exam.doneEarlier.item")) : some;
    const focus = `panel-earlier-block-${block.id}`;
    return h("span", { class: "sl-exam-plan-earlier-head", "data-earlier-state": state }, some, this.earlierToggle({ pressed: state === "all", some: state === "some", name: block.title, focus, action: () => this.setEarlier({ block, done: state !== "all", label: block.title, focusKey: focus }) }));
  }

  // ------------------------------------------------- grades (`curriculum-grades`)

  /** The grade whose blocks the panel lists: the course's, or null for the whole curriculum. */
  get panelGrade() {
    return this.plan?.grade ?? null;
  }

  /** The blocks of another grade the course's class teaches in this one (`class-curriculum`), by id, each with where the school has it. */
  get movedIn() {
    return new Map((this.plan?.movedIn ?? []).map((each) => [each.blockId, each]));
  }

  /** The blocks of this grade the class teaches somewhere else, by id, each with the class's place. */
  get movedAway() {
    return new Map((this.plan?.moved ?? []).map((each) => [each.blockId, each]));
  }

  /** Where the course's class teaches `block`: its own place when it departs, else the school's. */
  placeOf(block) {
    const own = this.movedIn.get(block.id) ?? this.movedAway.get(block.id);
    return own ? { grade: own.grade, semester: own.semester } : { grade: block.grade, semester: block.semester };
  }

  /** The blocks the course's class does not use (`subject-blocks`): those it leaves out and the offers it does not take, by id with the `reason`. */
  get unusedBlocks() {
    return new Map((this.plan?.unused ?? []).map((each) => [each.blockId, each]));
  }

  /** The blocks the panel lists and counts: those the class uses and teaches in its grade; all it uses without a grade. */
  get shownBlocks() {
    const grade = this.panelGrade;
    const unused = this.unusedBlocks;
    const blocks = (this.curriculum?.blocks ?? []).filter((block) => !unused.has(block.id));
    if (grade === null) return blocks;
    return blocks.filter((block) => this.placeOf(block).grade === grade);
  }

  /** The blocks of the other grades that the class uses, which the panel shows on demand. */
  get otherBlocks() {
    const shown = new Set(this.shownBlocks);
    const unused = this.unusedBlocks;
    return (this.curriculum?.blocks ?? []).filter((block) => !shown.has(block) && !unused.has(block.id));
  }

  /**
   * The blocks of the panel's grade that the class does not use, opened on
   * demand and for reading: each by its title with why it is not taught, and
   * the way to the class's board, where it is taken or taught again. Its
   * items are none of the course's and count for nothing here.
   */
  unusedSection() {
    const grade = this.panelGrade;
    const unused = this.unusedBlocks;
    const blocks = (this.curriculum?.blocks ?? []).filter((block) => unused.has(block.id) && (grade === null || block.grade === grade));
    if (blocks.length === 0 || this.student) return null;
    const open = this.unusedOpen === true;
    const id = "sl-exam-plan-unused-blocks";
    const toggle = h(
      "button",
      {
        type: "button",
        class: "sl-exam-plan-other-toggle",
        "data-focus": "panel-unused-blocks",
        "aria-expanded": open ? "true" : "false",
        "aria-controls": id,
        onClick: () => {
          this.unusedOpen = !open;
          const scroll = this.scrollState();
          this.redraw();
          this.scrollBack(scroll);
          this.root.querySelector('[data-focus="panel-unused-blocks"]')?.focus({ preventScroll: true });
        },
      },
      icon(open ? "chevron-down" : "chevron-right"),
      " ",
      t("exam.offers.panelUnused", { count: blocks.length })
    );
    const body = open
      ? h(
          "div",
          { id, class: "sl-exam-plan-other-body" },
          h("p", { class: "sl-exam-quiet sl-exam-plan-panel-hint" }, t("exam.offers.panelUnusedHint"), " ", this.boardLink()),
          blocks.map((block) =>
            h(
              "div",
              { class: "sl-exam-plan-panel-block is-other-grade is-unused", "data-block": String(block.id) },
              h(
                "div",
                { class: "sl-exam-plan-panel-block-head" },
                h("h4", {}, block.title),
                h("span", { class: "sl-exam-plan-unplanned-in" }, unused.get(block.id).reason === "left" ? t("exam.board.leftOut") : `${t("exam.board.offer")}, ${t("exam.board.notTaken")}`),
                this.boardLink(block.id)
              )
            )
          )
        )
      : null;
    return h("section", { class: "sl-exam-plan-other-grades sl-exam-plan-unused-blocks" }, toggle, body);
  }

  /** What a block the class moved says in its head: where the school has it, and the way to the class's board. */
  movedHead(block) {
    const moved = this.movedIn.get(block.id) ?? this.movedAway.get(block.id);
    if (!moved) return null;
    const school = `${moved.school.grade} ${moved.school.semester === 1 ? t("exam.board.ws") : t("exam.board.ss")}`;
    return h("span", { class: "sl-exam-plan-taken" }, h("span", { class: "sl-exam-plan-taken-words" }, t("exam.moved.schoolAt", { place: school })), this.boardLink(block.id));
  }

  /**
   * The curriculum's other grades, opened on demand: their blocks by the
   * grade the class teaches them in. In a lesson log they are for reading -
   * a block is moved into this grade on the class's board -; beside a lesson
   * plan their items are bricks to drag, as an entry may name an item of any
   * grade. Null where the panel shows the whole curriculum.
   */
  otherGrades() {
    const others = this.otherBlocks;
    if (this.panelGrade === null || others.length === 0) return null;
    const open = this.othersOpen === true;
    const id = "sl-exam-plan-other-grades";
    const toggle = h(
      "button",
      {
        type: "button",
        class: "sl-exam-plan-other-toggle",
        "data-focus": "panel-other-grades",
        "aria-expanded": open ? "true" : "false",
        "aria-controls": id,
        onClick: () => {
          this.othersOpen = !open;
          const scroll = this.scrollState();
          this.redraw();
          this.scrollBack(scroll);
          this.root.querySelector('[data-focus="panel-other-grades"]')?.focus({ preventScroll: true });
        },
      },
      icon(open ? "chevron-down" : "chevron-right"),
      " ",
      t("exam.moved.otherGrades", { count: others.length })
    );
    const grades = [...new Set(others.map((block) => this.placeOf(block).grade))].sort((a, b) => a - b);
    const board = this.boardLink();
    const body = open
      ? h(
          "div",
          { id, class: "sl-exam-plan-other-body" },
          board ? h("p", { class: "sl-exam-quiet sl-exam-plan-panel-hint" }, t("exam.moved.hint"), " ", board) : null,
          grades.map((grade) =>
            h(
              "section",
              { class: "sl-exam-plan-other-grade", "data-grade": String(grade) },
              h("h3", {}, t("exam.grades.grade", { grade })),
              others.filter((block) => this.placeOf(block).grade === grade).map((block) => this.otherBlock(block))
            )
          )
        )
      : null;
    return h("section", { class: "sl-exam-plan-other-grades" }, toggle, body);
  }

  /** A block of another grade in the panel. */
  otherBlock(block) {
    const items = block.items.filter((item) => item.kind !== "divider");
    const where = this.placeOf(block).semester === 1 ? t("exam.plan.semester1") : t("exam.plan.semester2");
    return h(
      "div",
      { class: "sl-exam-plan-panel-block is-other-grade", "data-block": String(block.id) },
      h(
        "div",
        { class: "sl-exam-plan-panel-block-head" },
        h("h4", {}, block.title),
        h("span", { class: "sl-exam-plan-unplanned-in" }, `${where}, ${t("exam.subject.blockItems", { count: items.length })}`),
        this.movedHead(block)
      ),
      // Beside a lesson plan the items are planned from here; in a lesson log they are, once the class teaches the block in this grade.
      this.plansOtherGrades ? h("ul", { class: "sl-exam-plan-panel-items" }, block.items.map((item) => (item.kind === "divider" ? h("li", { class: "sl-exam-plan-panel-divider" }, h("hr", { "aria-label": t("exam.curriculum.divider") })) : this.panelItem(item, block)))) : null
    );
  }

  /** Whether the items of another grade's block can be planned from the panel: beside a lesson plan, not in a lesson log. */
  get plansOtherGrades() {
    return false;
  }

  /** The page of the curriculum this panel works on: the grade's, or the first page without one. */
  get curriculumHref() {
    const grade = this.panelGrade;
    return `/exam/curricula/${this.curriculum.id}${grade === null ? "" : `/grades/${grade}`}${barQuery()}`;
  }

  /**
   * The curriculum's items under their blocks, with how many are not planned
   * yet in all and per block. Narrowed to those (`this.unplannedOnly`), planned
   * items, dividers and what is left empty by them are not drawn; with
   * everything planned there is nothing to narrow to.
   */
  curriculumList() {
    this.uses = this.usesOf();
    const shown = this.shownBlocks;
    const missing = shown.reduce((sum, block) => sum + this.unplannedIn(block).length, 0);
    if (missing === 0) this.unplannedOnly = false;
    const narrowed = this.unplannedOnly === true;
    const semesters = [1, 2].map((semester) => {
      const blocks = shown.filter((block) => this.placeOf(block).semester === semester && (!narrowed || this.unplannedIn(block).length > 0));
      if (blocks.length === 0) return null;
      return h(
        "section",
        { class: "sl-exam-plan-panel-semester" },
        h("h3", {}, (semester === 1 ? t("exam.plan.semester1") : t("exam.plan.semester2"))),
        blocks.map((block) =>
          h(
            "div",
            { class: `sl-exam-plan-panel-block${this.movedIn.has(block.id) ? " is-moved-in" : ""}`, "data-block": String(block.id) },
            h("div", { class: "sl-exam-plan-panel-block-head" }, h("h4", {}, block.title), this.unplannedIn(block).length > 0 ? h("span", { class: "sl-exam-plan-unplanned-in" }, t("exam.plan.unplannedIn", { count: this.unplannedIn(block).length })) : null, this.movedHead(block), this.earlierHead(block)),
            h("ul", { class: "sl-exam-plan-panel-items" }, (narrowed ? this.unplannedIn(block) : block.items).map((item) => (item.kind === "divider" ? h("li", { class: "sl-exam-plan-panel-divider" }, h("hr", { "aria-label": t("exam.curriculum.divider") })) : this.panelItem(item, block))))
          )
        )
      );
    });
    const grade = this.panelGrade;
    return [
      h("p", { class: "sl-exam-plan-panel-name" }, h("a", { href: this.curriculumHref }, this.curriculum.name), grade === null ? null : [" ", h("span", { class: "sl-exam-plan-panel-grade" }, t("exam.grades.grade", { grade }))]),
      h("p", { class: "sl-exam-quiet sl-exam-plan-panel-hint" }, t("exam.plan.panelHint")),
      this.unusedHint(),
      this.unplannedLine(missing, narrowed),
      semesters.filter(Boolean),
      this.otherGrades(),
      this.unusedSection(),
    ];
  }

  /** How many items are not planned yet, with "Show only these"; or that everything is. Null for a curriculum without an item. */
  unplannedLine(missing, narrowed) {
    // "Everything is planned" speaks of what counts: a panel that holds nothing but offers not taken says nothing.
    if (missing === 0) return this.shownBlocks.some((block) => block.items.some((item) => item.kind !== "divider" && !this.unusedOf(item, block))) ? h("p", { class: "sl-exam-plan-unplanned is-complete" }, t("exam.plan.allPlanned")) : null;
    const narrow = () => {
      this.unplannedOnly = !narrowed;
      const scroll = this.scrollState();
      this.redraw();
      this.scrollBack(scroll);
      this.root.querySelector('[data-focus="panel-unplanned"]')?.focus({ preventScroll: true });
    };
    return h(
      "div",
      { class: "sl-exam-plan-unplanned" },
      h("p", {}, h("strong", {}, t("exam.plan.unplanned", { count: missing })), narrowed ? [" ", t("exam.plan.unplannedShown")] : null),
      button({ label: narrowed ? t("exam.plan.unplannedAll") : t("exam.plan.unplannedOnly"), class: "sl-exam-plan-unplanned-toggle", "data-focus": "panel-unplanned", action: narrow })
    );
  }

  /**
   * What takes the focus once `item` is planned, asked before the change is
   * sent: narrowed, the item leaves the panel, so the next one that stays, or
   * the one before it; null where the item stays or none is left.
   */
  focusAfterPlanning(item) {
    if (!this.unplannedOnly || !item) return null;
    const left = this.shownBlocks.toSorted((a, b) => a.semester - b.semester).flatMap((block) => this.unplannedIn(block));
    const at = left.findIndex((each) => each.id === item.id);
    if (at < 0) return null;
    // Another item of the same page or online test is planned with it.
    const stays = (each) => each.id !== item.id && !(item.path && each.path === item.path) && !(item.setupId && each.setupId === item.setupId);
    const next = left.slice(at + 1).find(stays) ?? left.slice(0, at).findLast(stays);
    return next ? `panel-item-${next.id}` : null;
  }

  /**
   * An item of the panel (assessments-from-planning D9): a brick to drag into
   * a lesson, whose click unfolds the lessons that hold it.
   */
  panelItem(item, block) {
    const uses = this.uses.get(item.id) ?? [];
    const count = uses.length;
    const label = item.kind === "page" ? (item.dead ? item.path : item.name) : item.text;
    const name = controlName(t, { title: label, kind: kindOf(item), where: block.title });
    const open = this.unfolded === item.id;
    const list = `sl-exam-plan-uses-${item.id}`;
    const mark = this.settingsIcon(item, `panel-planned-${item.id}`);
    // Done earlier (course-done-earlier D2): said in words beside the name; a text follows its block.
    const earlier = this.isEarlier(item) || (item.kind === "text" && this.earlierIn(block).state === "all");
    // Not used by the course's line (`block-page-offers`): set apart and said in words, still a brick to drag.
    const unused = this.unusedOf(item, block);
    // An offer the line takes (`block-page-offers`): it counts and looks as any page, and says in words that it is the optional part.
    const offer = !unused && this.offerTaken(item, block);
    // Not done on purpose in this course (`course-not-done`): in its place, set apart, in words of its own.
    const notDone = this.isNotDone(item);
    const said = [t("exam.plan.itemUses", { label: name, count }), unused ? this.unusedWords(unused) : null, offer ? this.unusedWords("offer") : null, earlier ? t("exam.doneEarlier.item") : null, notDone ? t("exam.notDone.item") : null].filter(Boolean).join(", ");
    const li = h(
      "li",
      { class: `sl-exam-plan-panel-item${mark ? " has-planned-icon" : ""}${count > 0 ? " is-ticked" : ""}${earlier ? " is-earlier" : ""}${unused ? " is-unused" : ""}${notDone ? " is-not-done" : ""}${item.dead ? " is-dead" : ""}`, "data-panel-item": String(item.id), "data-shows": String(item.id), "data-earlier": earlier ? "true" : null, "data-unused": unused, "data-not-done": notDone ? "true" : null, "data-offer": offer ? "true" : null },
      h(
        "button",
        {
          type: "button",
          class: "sl-exam-plan-panel-add sl-exam-brick",
          "data-brick": brickOf(item),
          "data-kind": item.kind === "page" && !item.dead ? item.materialKind ?? null : null,
          "data-item": String(item.id),
          "data-focus": `panel-item-${item.id}`,
          // A dead page is not planned anew; where it stands is still told.
          "data-draggable": item.dead ? null : "true",
          "aria-label": said,
          "aria-expanded": open ? "true" : "false",
          "aria-controls": open ? list : null,
          onClick: () => this.unfold(open ? null : item.id),
        },
        h("span", { class: "sl-exam-plan-tick", "aria-hidden": "true" }, count > 0 ? "✓" : ""),
        item.kind === "page" ? [kindBadge(item.materialKind), " ", slideMark(this.slideOf(item))] : item.kind === "onlinetest" ? [h("span", { class: "sl-exam-plan-tag" }, plannedKindName("onlinetest")), " "] : null,
        h("span", { class: "sl-exam-plan-panel-label" }, label),
        item.note ? h("span", { class: "sl-exam-plan-panel-note" }, ` – ${item.note}`) : null,
        count > 0 ? h("span", { class: "sl-exam-plan-count" }, t("exam.plan.plannedIn", { count })) : null,
        unused ? h("span", { class: "sl-exam-plan-unused-words" }, this.unusedWords(unused)) : null,
        offer ? h("span", { class: "sl-exam-plan-unused-words sl-exam-plan-offer-word" }, this.unusedWords("offer")) : null,
        earlier ? h("span", { class: "sl-exam-plan-earlier" }, icon("history"), t("exam.doneEarlier.item")) : null,
        notDone ? h("span", { class: "sl-exam-plan-earlier sl-exam-plan-not-done" }, icon("circle-slash"), t("exam.notDone.item")) : null
      ),
      mark,
      open ? this.usesList(item, name, uses, list, label) : null
    );
    li.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || this.unfolded !== item.id) return;
      event.preventDefault();
      event.stopPropagation();
      this.unfold(null);
    });
    return li;
  }

  /** What a click on an item unfolds: "Add to the chosen lesson", then the lessons that hold it, each leading there. */
  usesList(item, name, uses, id, label = name) {
    // What the line does not use needs no "Done earlier"; a mark it carries from before can still be taken away.
    const block = this.curriculum.blocks.find((each) => each.items.includes(item));
    const unused = Boolean(block && this.unusedOf(item, block));
    const markable = this.marksEarlier && (item.kind === "page" || item.kind === "onlinetest") && (this.isEarlier(item) || !unused);
    // The second mark sits with the first (`course-not-done`, design 6): ticking one unticks the other, which the server does.
    const skippable = this.marksEarlier && Boolean(this.plan?.notDone) && (item.kind === "page" || item.kind === "onlinetest") && (this.isNotDone(item) || !unused);
    const focus = `panel-earlier-${item.id}`;
    const skipFocus = `panel-not-done-${item.id}`;
    const marks = [
      markable ? this.earlierToggle({ pressed: this.isEarlier(item), name, focus, action: () => this.setEarlier({ items: [item], done: !this.isEarlier(item), label, focusKey: focus }) }) : null,
      skippable ? this.notDoneToggle({ pressed: this.isNotDone(item), name, focus: skipFocus, action: () => this.setNotDone({ item, done: !this.isNotDone(item), label, focusKey: skipFocus }) }) : null,
    ].filter(Boolean);
    return h(
      "div",
      { class: "sl-exam-plan-uses", id },
      button({ label: t("exam.plan.addToChosen"), class: "sl-exam-plan-uses-add", "data-focus": `panel-add-${item.id}`, "aria-label": t("exam.plan.addToChosenOf", { label: name }), disabled: item.dead, action: () => this.addItem(item) }),
      marks.length > 0 ? h("div", { class: "sl-exam-plan-marks", role: "group", "aria-label": t("exam.notDone.marksOf", { label: name }) }, marks) : null,
      uses.length === 0
        ? h("p", { class: "sl-exam-quiet sl-exam-plan-uses-none" }, t("exam.plan.notUsedYet"))
        : h(
            "ul",
            { class: "sl-exam-plan-uses-lessons" },
            uses.map((lesson) => {
              const key = keyOf(lesson.date, lesson.period);
              const where = this.useName(lesson);
              return h("li", {}, h("button", { type: "button", class: "sl-exam-plan-use", "data-shows": String(item.id), "data-shows-in": key, "data-focus": `panel-use-${item.id}-${key}`, "aria-label": t("exam.plan.showUse", { label: name, where }), onClick: () => this.showUse(key) }, where));
            })
          )
    );
  }

  /** A lesson in an item's list: its weekday, date and period. */
  useName(lesson) {
    return this.whereOf(lesson);
  }

  /** Unfolds the lessons of item `id`, or none, in place: the panel and the grid keep their scroll, the focus is on the item. */
  unfold(id) {
    const before = this.unfolded ?? null;
    this.unfolded = id;
    for (const each of new Set([before, id])) {
      const li = each === null ? null : this.root.querySelector(`[data-panel-item="${each}"]`);
      const block = this.curriculum.blocks.find((candidate) => candidate.items.some((item) => item.id === each));
      if (li && block) li.replaceWith(this.panelItem(block.items.find((item) => item.id === each), block));
    }
    this.root.querySelector(`[data-focus="panel-item-${id ?? before}"]`)?.focus({ preventScroll: true });
  }

  /** The way to a lesson that holds an item: scrolled to and chosen, the focus still in the list, which keeps its brick highlighted. */
  showUse(key) {
    this.widenFor(() => this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(key)}"]`));
    this.choose(key, false);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  }

  curriculumChoice() {
    const curricula = this.curricula ?? [];
    if (curricula.length === 0) return [h("p", {}, t("exam.plan.noCurricula")), h("p", {}, h("a", { href: `/exam/curricula${barQuery()}` }, t("exam.plan.toCurricula")))];
    const select = h("select", { class: "sl-exam-plan-curriculum-choice", "aria-label": t("exam.plan.chooseCurriculum") }, h("option", { value: "" }, t("exam.plan.chooseCurriculumNone")), curricula.map((curriculum) => h("option", { value: String(curriculum.id) }, curriculum.name)));
    select.addEventListener("change", async () => {
      if (select.value === "") return;
      try {
        await countedAsSaving(examApi(`/courses/${this.plan.course.id}`, { method: "PUT", body: { curriculumId: Number(select.value) } }));
        await this.refresh(null, this.scrollState());
      } catch (error) {
        this.tell(refusal(error));
      }
    });
    return [h("p", {}, t("exam.plan.noCurriculum")), h("label", {}, t("exam.plan.chooseCurriculum"), " ", select)];
  }

  /**
   * Whether placing `item` creates graded work: a homework, a test, an online
   * test - but not one the course's line does not use (`block-page-offers`),
   * which is placed as an entry like any page and creates nothing; the
   * server refuses graded work from it.
   */
  createsGraded(item) {
    if (!item?.graded) return false;
    // Nor one the course does not do on purpose (`course-not-done`): taught all the same, it is an entry like any other.
    if (this.isNotDone(item)) return false;
    const block = this.curriculum.blocks.find((each) => each.items.includes(item));
    return !(block && this.unusedOf(item, block));
  }

  /** "Add to the chosen lesson": the item as its last entry, and the choice on to the next empty lesson. */
  async addItem(item) {
    const lesson = this.chosen && this.lessons.get(this.chosen);
    if (!lesson || !isSlot(lesson)) {
      this.tell(t("exam.plan.chooseFirst"));
      return;
    }
    const at = this.chosen;
    const focusKey = this.focusAfterPlanning(item) ?? `panel-add-${item.id}`;
    const answer = await this.change(this.createsGraded(item) ? "/plan/planned" : "/plan/entries", "POST", { date: lesson.date, period: lesson.period, itemId: item.id }, { focusKey });
    const next = answer ? this.nextEmptyAfter(at) : null;
    // Narrowed to what changed, the choice stays where a hidden lesson would be next.
    if (next && !this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(next)}"]`)?.closest("tr").hidden) this.choose(next, false);
  }

  /**
   * An item dropped at `position` of the lesson `key`: added there, the lesson
   * chosen, the focus on the new brick. Graded work is created at once
   * (assessments-from-planning D3), or waits there and says why.
   */
  dropItem(id, key, position) {
    const lesson = this.lessons.get(key);
    const item = this.curriculum.blocks.flatMap((block) => block.items).find((each) => each.id === id);
    const beside = this.focusAfterPlanning(item);
    if (this.createsGraded(item)) return this.change("/plan/planned", "POST", { date: lesson.date, period: lesson.period, itemId: id, position }, { focusKey: (answer) => beside ?? (answer.entry ? `brick-${answer.entry.id}` : `cell-${key}`), after: () => (this.chosen = key) });
    return this.change("/plan/entries", "POST", { date: lesson.date, period: lesson.period, itemId: id, position }, { focusKey: (answer) => beside ?? `brick-${answer.id}`, after: () => (this.chosen = key) });
  }

  // ------------------------------------------------------------- the keys

  /** The arrow keys on the chosen cell move the choice; Enter opens its first control. */
  keys(event) {
    if (!this.writable) return;
    const cell = event.target;
    if (!(cell instanceof HTMLElement) || !cell.classList.contains("sl-exam-plan-cell") || event.altKey || event.ctrlKey || event.metaKey) return;
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    const target = this.neighbour(cell.dataset.key, step);
    if (target) this.choose(target);
  }

  /** The key of the lesson next to `key` by `[rows, columns]`, skipping weeks without that lesson. */
  neighbour(key, [rows, columns]) {
    const here = this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(key)}"]`);
    if (!here) return null;
    const row = here.closest("tr");
    if (columns !== 0) {
      // A lesson plan's row parted by time off is still one row of lessons.
      const parts = row.dataset.week ? [...this.root.querySelectorAll(`.sl-exam-plan-week[data-week="${CSS.escape(row.dataset.week)}"]:not([hidden])`)] : [row];
      const inRow = parts.flatMap((part) => [...part.querySelectorAll(".sl-exam-plan-cell[data-key]")]);
      return inRow[inRow.indexOf(here) + columns]?.dataset.key ?? null;
    }
    const index = [...row.children].indexOf(here);
    // Rows hidden while only what changed is shown are passed over.
    const rowsAll = [...this.root.querySelectorAll(".sl-exam-plan-scroll .sl-exam-plan-week:not([hidden])")];
    for (let at = rowsAll.indexOf(row) + rows; at >= 0 && at < rowsAll.length; at += rows) {
      const candidate = rowsAll[at].children[index];
      if (candidate?.dataset.key) return candidate.dataset.key;
    }
    return null;
  }

  /** The words for a move by keyboard that has nowhere to go: no earlier or later lesson, or week. */
  static nowhere(step, week = false) {
    const later = step[0] > 0 || step[1] > 0;
    return week ? (later ? t("exam.plan.noLaterWeek") : t("exam.plan.noEarlierWeek")) : later ? t("exam.plan.noLaterLesson") : t("exam.plan.noEarlierLesson");
  }

  /**
   * Alt with an arrow key on a handle, or on an entry's brick (`brick-keys.js`):
   * the move to the neighbouring lesson or week, announced with where it went,
   * or that there is nowhere to go (planning-ui-foundations D9). The focus
   * stays on what was moved: its brick when the move began there.
   */
  moveByKey(event, what) {
    if (!event.altKey) return;
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    if (what.kind === "week") {
      if (step[0] === 0) return;
      const weeks = [...this.root.querySelectorAll(".sl-exam-plan-scroll .sl-exam-plan-week[data-monday]:not([hidden])")].map((row) => row.dataset.monday);
      const to = weeks[weeks.indexOf(what.monday) + step[0]];
      if (!to) return announce(PlanView.nowhere(step, true));
      this.change("/plan/move", "PUT", { kind: "week", from: { monday: what.monday }, to: { monday: to } }, { focusKey: `week-${to}`, undoText: t("exam.plan.weekMoved"), told: t("exam.plan.weekMovedTo", { date: format.date(to) }) });
      return;
    }
    // The neighbouring lesson that takes place: for an entry and a lesson alike, a cancelled one is passed over.
    let key = keyOf(what.lesson.date, what.lesson.period);
    for (;;) {
      key = this.neighbour(key, step);
      if (!key) return announce(PlanView.nowhere(step));
      const lesson = this.lessons.get(key);
      if (what.kind === "entry" ? !lesson.cancelled : isSlot(lesson)) break;
    }
    const target = this.lessons.get(key);
    const where = this.whereOf(target);
    if (what.kind === "entry") {
      const entry = what.lesson.entries.find((each) => each.id === what.id);
      this.change("/plan/move", "PUT", { kind: "entry", from: { id: what.id }, to: { date: target.date, period: target.period } }, { focusKey: event.fromBrick ? `brick-${what.id}` : `entry-${what.id}`, undoText: t("exam.plan.entryMoved"), told: t("exam.plan.entryMovedTo", { label: entry ? titleOf(entry) : "", where }) });
    } else {
      this.change("/plan/move", "PUT", { kind: "lesson", from: { date: what.lesson.date, period: what.lesson.period }, to: { date: target.date, period: target.period } }, { focusKey: `lesson-${key}`, undoText: t("exam.plan.lessonMoved"), told: t("exam.plan.lessonMovedTo", { where }) });
    }
  }

  // ------------------------------------------------------------- dragging

  sourceOf(element) {
    // An item of the curriculum's panel, copied into a lesson (assessments-from-planning D9).
    const item = element.closest(".sl-exam-plan-panel-add[data-draggable]");
    if (item) return { kind: "item", id: null, itemId: Number(item.dataset.item), element: item, label: item.textContent.trim().slice(0, 60) };
    // A test's sitting that may be moved, anywhere on its brick (lesson-log-tasks D5).
    const sitting = element.closest(".sl-exam-plan-sitting.is-movable[data-sitting]");
    if (sitting) return { kind: "sitting", id: Number(sitting.dataset.sitting), element: sitting, label: sitting.textContent.trim().slice(0, 60) };
    // An entry by its grip or anywhere on its brick (planning-bricks D3); a lesson and a week by their grips only.
    const entry = element.closest("[data-entry-handle]") ?? element.closest(".sl-exam-plan-entry.is-movable, .sl-exam-plan-orphan.is-movable")?.querySelector("[data-entry-handle]");
    if (entry) {
      const holder = entry.closest(".sl-exam-plan-entry, .sl-exam-plan-orphan");
      return { kind: "entry", id: Number(entry.dataset.entryHandle), element: holder, label: holder.textContent.trim().slice(0, 60) };
    }
    const lesson = element.closest("[data-lesson-handle]");
    if (lesson) return { kind: "lesson", key: lesson.dataset.lessonHandle, element: lesson.closest("td"), label: lesson.getAttribute("aria-label") };
    const week = element.closest("[data-week-handle]");
    if (week) return { kind: "week", monday: week.dataset.weekHandle, element: week.closest("tr"), label: week.getAttribute("aria-label") };
    return null;
  }

  targetAt(x, y, dragged) {
    const under = document.elementFromPoint(x, y);
    if (!under || !this.root.contains(under)) return null;
    if (dragged.kind === "week") {
      const row = under.closest(".sl-exam-plan-week");
      return row && row.dataset.monday !== dragged.monday ? { element: row, zone: "into" } : null;
    }
    const cell = under.closest(".sl-exam-plan-cell[data-key]");
    if (!cell) return null;
    const lesson = this.lessons.get(cell.dataset.key);
    if (dragged.kind === "lesson") return isSlot(lesson) && cell.dataset.key !== dragged.key ? { element: cell, zone: "into" } : null;
    if (lesson.cancelled) return null;
    if (dragged.kind === "sitting") return this.sittingMove(dragged.id, lesson) ? { element: cell, zone: "into" } : null;
    return entryTarget(cell, under, y, dragged);
  }

  /**
   * Where the sitting `id` would run when dropped on `lesson` (lesson-log-tasks
   * D5): as far after the lesson's start as it opens after the start of the
   * first lesson it overlaps now, its window as long as before. Null for its
   * own first lesson and where the window would close before now; the server
   * decides again.
   */
  sittingMove(id, lesson) {
    const first = this.order.find((each) => each.sittings.some((sitting) => sitting.id === id));
    if (!first || (first.date === lesson.date && first.period === lesson.period)) return null;
    const sitting = first.sittings.find((each) => each.id === id);
    const offset = Date.parse(sitting.opensAt) - viennaInstant(first.date, first.start).getTime();
    const opens = viennaInstant(lesson.date, lesson.start).getTime() + offset;
    const closes = opens + (Date.parse(sitting.closesAt) - Date.parse(sitting.opensAt));
    if (closes <= Date.now()) return null;
    return { sitting, opensAt: new Date(opens).toISOString() };
  }

  /** The sitting dropped on `lesson`: asked in the page, naming the test and its new day and time, then moved with Undo. */
  confirmSittingMove(id, lesson) {
    const move = this.sittingMove(id, lesson);
    if (!move) return null;
    const question = t("exam.plan.moveTestQuestion", { test: move.sitting.name, weekday: format.weekdayNames()[(new Date(`${lesson.date}T12:00:00Z`).getUTCDay() + 6) % 7], date: format.date(lesson.date), time: format.time(move.opensAt) });
    const dialog = openDialog({
      title: t("exam.plan.moveTestTitle"),
      class: "sl-exam-plan-move-test-dialog",
      body: h("p", {}, question),
      actions: [
        button({
          label: t("exam.plan.moveTestConfirm"),
          kind: "primary",
          class: "sl-exam-plan-move-test-confirm",
          action: () => (dialog.close(), this.change(`/plan/sittings/${id}/move`, "POST", { date: lesson.date, period: lesson.period }, { focusKey: `cell-${keyOf(lesson.date, lesson.period)}`, undoText: t("exam.plan.testMoved", { test: move.sitting.name }) })),
        }),
        button({ label: t("exam.common.cancel"), class: "sl-exam-plan-move-test-cancel", action: () => dialog.close() }),
      ],
    });
    return null;
  }

  dropAt(dragged, element, zone) {
    if (dragged.kind === "week") return this.change("/plan/move", "PUT", { kind: "week", from: { monday: dragged.monday }, to: { monday: element.dataset.monday } }, { undoText: t("exam.plan.weekMoved") });
    if (dragged.kind === "lesson") {
      const [date, period] = dragged.key.split("|");
      return this.change("/plan/move", "PUT", { kind: "lesson", from: { date, period: Number(period) }, to: { date: element.dataset.date, period: Number(element.dataset.period) } }, { undoText: t("exam.plan.lessonMoved") });
    }
    if (dragged.kind === "sitting") return this.confirmSittingMove(dragged.id, this.lessons.get(element.dataset.key));
    const cell = element.closest(".sl-exam-plan-cell");
    const others = [...cell.querySelectorAll(".sl-exam-plan-entry")].filter((li) => Number(li.dataset.entry) !== dragged.id);
    const position = zone === "into" ? others.length : others.indexOf(element) + (zone === "after" ? 1 : 0);
    if (dragged.kind === "item") return this.dropItem(dragged.itemId, cell.dataset.key, position);
    return this.change("/plan/move", "PUT", { kind: "entry", from: { id: dragged.id }, to: { date: cell.dataset.date, period: Number(cell.dataset.period), position } }, { focusKey: `entry-${dragged.id}`, undoText: t("exam.plan.entryMoved") });
  }
}

/** The students' grid: the same, read-only, fed by `/my/courses/:id/plan`; with `preview`, a teacher's preview of it fed by `/courses/:id/plan/student-view`. */
class MyPlanView extends PlanView {
  get student() {
    return true;
  }
}

/** Where the page of a lesson plan leaves what it copied for the copy's page, which reads it once (planning-page-insights D6). */
const copiedKey = "sl-exam-forecast-copied";

/** What was just copied into lesson plan `id`: `{ copy, from: { id, name }, course }`, or null. Read once: a reload finds nothing. */
function takeCopied(id) {
  try {
    const left = JSON.parse(sessionStorage.getItem(copiedKey));
    sessionStorage.removeItem(copiedKey);
    return left?.copy === id ? left : null;
  } catch {
    return null;
  }
}

/** A course as the page names it. */
const courseName = (course) => `${course.className.toUpperCase()} ${course.subject}`;

/** The days from `from` to `to` in short, a single one with its weekday. */
const spanOf = (from, to) => (from === to ? format.weekdayDay(from) : t("exam.forecast.span", { from: format.dayMonth(from), to: format.dayMonth(to) }));

/**
 * A forecast of a curriculum (`lesson-forecast`, design D5), shown as a
 * "Lesson plan": the plan's grid over a row of numbered lessons per semester,
 * laid out in the calendar weeks of a course while its dates are shown and in
 * teaching weeks of its lessons a week otherwise (`plan-rows.js`) - no
 * cancelled lessons, no held entries, no Info. The curriculum beside it, filling, the entry
 * editor, dragging and the keys are the plan's; a push appends a lesson, a
 * pull removes the last. Its head names it and its curriculum, and renames,
 * copies and deletes it (several-lesson-plans D5).
 */
class ForecastView extends PlanView {
  async load() {
    const [forecast, me] = await Promise.all([examApi(`/forecasts/${encodeURIComponent(this.params.forecast)}`), examMe()]);
    const barCourse = document.querySelector(".sl-exam-bar")?.dataset.course;
    this.marks ??= new ChangeMarks({ kind: "forecast", id: forecast.id, view: this });
    const [curriculum, course, dates] = await Promise.all([
      examApi(`/curricula/${forecast.curriculum.id}`),
      // The bar's course, for the copy's offer to choose it there (D5).
      barCourse ? examApi(`/courses/${encodeURIComponent(barCourse)}`).catch(() => null) : null,
      // Its lessons of this year, for the dates (planning-bricks D6); none when it may not be read. Asked once per course:
      // a change to the plan redates the lessons from the same list.
      barCourse ? (this.datesFor === barCourse ? this.datesAnswer : examApi(`/courses/${encodeURIComponent(barCourse)}/lesson-dates`).catch(() => null)) : null,
      this.marks.read(),
    ]);
    this.datesFor = barCourse;
    this.me = me;
    return { forecast, curriculum, course, dates };
  }

  get base() {
    return "";
  }

  /** The panel beside a lesson plan lists the blocks of the plan's grade (`lesson-forecast`). */
  get panelGrade() {
    return this.forecast?.grade ?? null;
  }

  /** An entry may name an item of any grade: the other grades' items are bricks to drag. */
  get plansOtherGrades() {
    return true;
  }

  /**
   * A lesson plan belongs to no line and counts the pages and online tests
   * that are part of the standard (`block-page-offers`): an offer is shown as
   * one, set apart, is not told as not planned, and can be placed all the same.
   */
  unusedOf(item) {
    return (item.kind === "page" || item.kind === "onlinetest") && item.offered === true ? "offer" : null;
  }

  /** Beside a lesson plan the line says that offers do not count; nothing is taken or left out for a lesson plan. */
  unusedHint() {
    return this.unusedShown.length === 0 ? null : h("p", { class: "sl-exam-quiet sl-exam-plan-panel-hint sl-exam-plan-unused-hint" }, t("exam.pageOffers.panelPlanHint"));
  }

  entryPath(entry) {
    return `/forecast-entries/${entry.id}`;
  }

  moveEntry(entry, lesson, position, options = {}) {
    return this.change(`/forecasts/${this.forecast.id}/move`, "PUT", { kind: "entry", from: { id: entry.id }, to: { lessonId: lesson.id, position } }, options);
  }

  render({ forecast, curriculum, course = this.barCourse, dates = this.datesAnswer }) {
    this.forecast = forecast;
    this.curriculum = curriculum;
    this.barCourse = course;
    // A course's dates count only for this plan's curriculum in an open year with lessons (lesson-forecast).
    this.datesAnswer = dates;
    this.dates = dates && dates.curriculumId === forecast.curriculum.id && !dates.year.closed && dates.semesters.some((semester) => semester.lessons.length > 0) ? dates : null;
    if (this.copied === undefined) this.copied = takeCopied(forecast.id);
    this.writable = true;
    this.continuable = new Set();
    this.lessons = new Map();
    for (const { semester, lessons } of forecast.semesters) {
      for (const lesson of lessons) {
        // A lesson of the forecast as the grid's code reads a lesson: `date` and `period` only make its key.
        this.lessons.set(keyOf(`s${semester}`, lesson.id), { ...lesson, semester, date: `s${semester}`, period: lesson.id, cancelled: false, sittings: [] });
      }
    }
    this.order = [...this.lessons.values()];
    this.homeworkPlaces = this.placesOfHomework();
    // Lesson n of a semester on the n-th lesson of the course that takes place in it, laid anew at every draw (D6).
    this.dated = new Map();
    if (this.dates) {
      for (const semester of [1, 2]) {
        const list = this.dates.semesters.find((each) => each.semester === semester)?.lessons ?? [];
        this.order.filter((lesson) => lesson.semester === semester).forEach((lesson, index) => {
          if (list[index]) this.dated.set(keyOf(lesson.date, lesson.period), list[index]);
        });
      }
    }
    if (!this.chosen || !this.lessons.has(this.chosen)) this.chosen = this.firstEmptyFrom();
    this.root ??= h("div", { class: "sl-exam sl-exam-plan sl-exam-forecast sl-exam-board-page" });
    // The colour family of the curriculum's subject, kept over answers that do not name it.
    this.family = forecast.curriculum.family ?? this.family ?? "none";
    this.open ??= new Set();
    this.status ??= saveStatus();
    this.startClock(this.dates?.now ?? (this.browserNow ??= browserNow()));
    this.redraw();
    if (!this.dragging) {
      this.dragging = true;
      enableGridDrag(this.root, { sourceOf: (element) => this.sourceOf(element), targetAt: (x, y, item) => this.targetAt(x, y, item), drop: (item, element, zone) => this.dropAt(item, element, zone), ...dragView(this) });
      openNoteOnClick(this.root);
      brickKeys(this.root, { vertical: (event, brick) => this.brickUpDown(event, brick) });
      coupleBricks(this.root);
    }
    if (!this.scrolled) {
      this.scrolled = true;
      requestAnimationFrame(() => {
        this.fitGrid?.();
        this.openingCell()?.scrollIntoView({ block: "center" });
        if (this.copied) announce(this.copiedText(this.copied).join(" "));
        // The focus on the chosen lesson when it is in view, else on the first lesson in view (planning-ui-foundations D7).
        const cells = [...this.root.querySelectorAll(".sl-exam-plan-cell[data-key]")];
        const chosen = cells.find((cell) => cell.dataset.key === this.chosen);
        const target = chosen && inView(chosen, this) ? chosen : cells.find((cell) => inView(cell, this));
        target?.focus({ preventScroll: true });
      });
    }
    return this.root;
  }

  timedLessons() {
    return [...(this.dated?.values() ?? [])];
  }

  /** The lesson the page opens at by the course's dates (planning-page-insights D5), or null: then it opens at its top. */
  openingCell() {
    if (!this.dates) return null;
    const lesson = openingLesson(this.timedLessons(), this.dates.now, { endsOn: this.dates.year.endsOn });
    const key = [...this.dated].find(([, dated]) => dated === lesson)?.[0];
    return key ? this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(key)}"]`) : null;
  }

  /** The grid scrolls in a frame of its own under its heads, the curriculum in a sheet beside it, as on the board (`class-curriculum`). */
  get ownFrame() {
    return true;
  }

  /** A lesson plan's panel starts open (planning-quiet-editing D9). */
  get foldedByDefault() {
    return false;
  }

  timeOf(key) {
    return this.dated?.get(key) ?? null;
  }

  /** A course's time off between two lessons, on the lesson log's grey band: its days and its name. */
  offRow(off, columns) {
    const days = spanOf(off.from, off.to);
    const name = [offName(off), ...(off.periods ?? []).map((period) => t("exam.plan.periodN", { period }))].join(", ");
    return h(
      "tr",
      { class: "sl-exam-plan-week is-band sl-exam-forecast-off", "aria-label": `${name}, ${days}` },
      h("th", { scope: "row", class: "sl-exam-plan-week-cell" }, h("span", { class: "sl-exam-plan-week-number" }, days)),
      h("td", { colspan: String(columns), class: "sl-exam-plan-band" }, h("span", { class: "sl-exam-plan-band-label" }, name))
    );
  }

  /**
   * The lessons dated in the current week, kept as the place the page opens
   * at; each row's date column as over, current or to come by the weeks its
   * lessons are dated in, the row of the current week saying so. An undated
   * row has no time.
   */
  applyWeeks(now, anchor) {
    const monday = mondayOf(now.date);
    for (const cell of this.root.querySelectorAll(".sl-exam-plan-cell[data-key]")) {
      const timed = this.timeOf(cell.dataset.key);
      cell.classList.toggle("is-this-week", Boolean(timed) && mondayOf(timed.date) === monday);
    }
    for (const row of this.root.querySelectorAll(".sl-exam-plan-week[data-week]")) {
      const dated = [...row.querySelectorAll(".sl-exam-plan-cell[data-key]")].map((cell) => this.timeOf(cell.dataset.key)).filter(Boolean);
      markWeek(row, dated.length === 0 ? null : dated.includes(anchor) ? "current" : dated.every((lesson) => hasEnded(lesson, now)) ? "past" : "future");
      const words = row.querySelector(".sl-exam-plan-this-week");
      if (words) words.hidden = !dated.some((lesson) => mondayOf(lesson.date) === monday);
    }
  }

  /**
   * The lesson chosen when the page opens: the first without entries; when
   * every lesson holds one, the lesson that runs now or comes next by the
   * bar's course's dates, else the first lesson (planning-ui-foundations D7).
   */
  firstEmptyFrom() {
    const found = this.order.find((lesson) => lesson.entries.length === 0) ?? this.nowOrNext() ?? this.order[0];
    return found ? keyOf(found.date, found.period) : null;
  }

  /** The lesson whose date runs now or comes next, among the dated ones; null without dates. */
  nowOrNext() {
    if (!this.dates || this.dated.size === 0) return null;
    const dated = [...this.dated.values()];
    const anchor = dated.find((lesson) => lessonState(lesson, this.dates.now) === "now") ?? nextLesson(dated, this.dates.now);
    const key = [...this.dated].find(([, lesson]) => lesson === anchor)?.[0];
    return key ? this.lessons.get(key) : null;
  }

  /** The next lesson of the same semester without entries, or null. */
  nextEmptyAfter(key) {
    const at = this.order.findIndex((lesson) => keyOf(lesson.date, lesson.period) === key);
    const semester = this.order[at]?.semester;
    const found = this.order.slice(at + 1).find((lesson) => lesson.semester === semester && lesson.entries.length === 0);
    return found ? keyOf(found.date, found.period) : null;
  }

  /**
   * Each homework page (kind HW) of the lesson plan by its path, read once per
   * drawing (planning-anchors-checked D4): `{ entryId, lesson, due }`, its
   * first entry - the planned homework - with its lesson, and the lesson of its
   * due element, null without one.
   */
  placesOfHomework() {
    const places = new Map();
    const dues = new Map();
    for (const lesson of this.order) {
      for (const entry of lesson.entries) {
        if (entry.kind === "due") dues.set(entry.dueOf, lesson);
        else if (entry.kind === "page" && entry.materialKind === "HW" && !places.has(entry.path)) places.set(entry.path, { entryId: entry.id, lesson, due: null });
      }
    }
    for (const [path, place] of places) place.due = dues.get(path) ?? null;
    return places;
  }

  homeworkPlace(entry) {
    return entry.kind === "page" ? this.homeworkPlaces.get(entry.path) ?? null : null;
  }

  setDueReason(entry) {
    const place = this.homeworkPlace(entry);
    return place && place.entryId !== entry.id ? t("exam.forecast.setDueElsewhere", { where: this.lessonLabel(place.lesson) }) : null;
  }

  /**
   * When the planned homework is due, for who may change the plan a button that
   * opens "Set due ..."; on a later entry of its page where it is handed out
   * (planning-anchors-checked D4).
   */
  homeworkLine(entry, lesson) {
    const place = this.homeworkPlace(entry);
    if (!place) return null;
    if (place.entryId !== entry.id) {
      const { number, semester } = place.lesson;
      return h("span", { class: "sl-exam-forecast-homework-line" }, semester === lesson.semester ? t("exam.forecast.handedOutIn", { number }) : t("exam.forecast.handedOutInFirst", { number }));
    }
    const words = place.due ? t("exam.forecast.dueInLesson", { number: place.due.number }) : t("exam.forecast.dueAfterWeek");
    if (!this.writable) return h("span", { class: "sl-exam-forecast-homework-line" }, words);
    return h(
      "button",
      { type: "button", class: "sl-exam-forecast-homework-line", "data-focus": `due-line-${entry.id}`, "aria-haspopup": "dialog", "aria-label": t("exam.frame.actionOn", { action: words, target: this.entryName(entry, lesson) }), title: t("exam.forecast.setDue"), onClick: () => this.setDue(entry, lesson) },
      words
    );
  }

  /**
   * "Set due ...": asks for a later lesson of the planned homework's semester
   * and puts its due element there, or moves the one it has
   * (homework-due-element-and-matching D1). The server refuses what does not fit.
   */
  setDue(entry, lesson) {
    const existing = this.order.flatMap((each) => each.entries.map((item) => ({ item, lesson: each }))).find(({ item }) => item.kind === "due" && item.dueOf === entry.path);
    const later = this.order.filter((each) => each.semester === lesson.semester && each.number > lesson.number);
    if (later.length === 0) {
      this.tell(t("exam.forecast.setDueNoLesson"));
      return;
    }
    const choice = h(
      "select",
      { class: "sl-exam-forecast-due-lesson", "data-focus": "due-lesson", "aria-label": t("exam.forecast.setDueLesson") },
      later.map((each) => {
        const dated = this.dated.get(keyOf(each.date, each.period));
        const when = dated ? ` - ${format.weekdayDay(dated.date)}` : "";
        return h("option", { value: String(each.id), selected: existing ? existing.lesson.id === each.id : each.number === Math.min(lesson.number + this.forecast.perWeek * 2, later.at(-1).number) }, `${this.lessonLabel(each)}${when}`);
      })
    );
    const save = () => {
      dialog.close();
      const lessonId = Number(choice.value);
      if (existing) this.change(`/forecasts/${this.forecast.id}/move`, "PUT", { kind: "entry", from: { id: existing.item.id }, to: { lessonId } }, { focusKey: `entry-${existing.item.id}`, undoText: t("exam.plan.entryMoved") });
      else this.change(`/forecast-lessons/${lessonId}/entries`, "POST", { dueOf: entry.path });
    };
    const dialog = openDialog({
      title: t("exam.forecast.setDueTitle", { title: entry.name }),
      class: "sl-exam-forecast-due-dialog",
      body: h("label", { class: "sl-exam-forecast-due-field" }, t("exam.forecast.setDueLesson"), " ", choice),
      actions: [button({ label: t("exam.forecast.setDueConfirm"), kind: "primary", class: "sl-exam-forecast-due-confirm", action: save }), button({ label: t("exam.common.cancel"), action: () => dialog.close() })],
    });
  }

  /** On a lesson plan a lesson stands by its semester and number. */
  whereOf(lesson) {
    return this.lessonLabel(lesson);
  }

  /** The forecast's lesson for assistive technology: its semester and number. */
  lessonLabel(lesson) {
    return t("exam.forecast.lessonName", { semester: lesson.semester === 1 ? t("exam.plan.semester1") : t("exam.plan.semester2"), number: lesson.number });
  }

  /** In an item's list a lesson also says its date where dates are shown. */
  useName(lesson) {
    const dated = this.dated.get(keyOf(lesson.date, lesson.period));
    return dated ? `${this.lessonLabel(lesson)}, ${format.weekdayDay(dated.date)}` : this.lessonLabel(lesson);
  }

  /** The courses that chose this forecast, as its curriculum's reading names them: `{ names, count }`. */
  choosers() {
    const listed = (this.curriculum.forecasts ?? []).find((each) => each.id === this.forecast.id);
    const names = (listed?.courses ?? []).map((course) => `${course.className.toUpperCase()} ${course.subject}`);
    return { names, count: Math.max(listed?.count ?? 0, names.length) };
  }

  /**
   * The page's heading is the lesson plan's name (planning-quiet-editing D6),
   * renamed in place with Undo; written anew only when the name is no longer
   * the one shown, and never while it is being typed.
   */
  drawHeading() {
    const { forecast } = this;
    if (this.headingName === forecast.name && this.heading?.isConnected) return;
    if (this.open.has("forecast-name") && this.heading?.isConnected) return;
    this.headingName = forecast.name;
    this.heading = nameHeading({
      name: forecast.name,
      focusKey: "forecast-name",
      open: this.open,
      label: t("exam.forecast.name"),
      check: (value) => (value.trim() === "" ? t("exam.forecast.nameMissing") : null),
      save: (value) => countedAsSaving(examApi(`/forecasts/${forecast.id}`, { method: "PUT", body: { name: value } })),
      // Nothing else on the page shows the name: Copy and Delete read it when chosen, and the grid keeps its place.
      renamed: (value) => {
        this.forecast = { ...this.forecast, name: value };
        this.headingName = value;
      },
    });
  }

  /**
   * The page's one row of head (planning-quiet-editing D6): its curriculum as
   * a link, the lessons a week, whose dates the lessons show, Copy and Delete,
   * and the save status.
   */
  toolbar() {
    const { forecast } = this;
    const perWeek = h("input", { type: "number", min: "1", max: "10", step: "1", value: String(forecast.perWeek), class: "sl-exam-forecast-per-week", "data-focus": "per-week", "aria-label": t("exam.forecast.perWeek"), "aria-describedby": this.dates ? "sl-exam-forecast-per-week-unused" : null });
    saveOnChange(perWeek, {
      save: (value) => examApi(`/forecasts/${forecast.id}`, { method: "PUT", body: { perWeek: Number(value) } }),
      check: (value) => (/^([1-9]|10)$/.test(value.trim()) ? null : t("exam.forecast.perWeekRange")),
      onSaved: () => this.refresh("per-week", this.scrollState()),
    });
    // The band above the grid, as the board has it: the subject and its curriculum, the plan's settings, who uses it.
    return h(
      "div",
      { class: "sl-exam-toolbar sl-exam-board-tools sl-exam-forecast-toolbar" },
      h(
        "div",
        { class: "sl-exam-board-tool" },
        h("span", { class: "sl-exam-board-tile", "data-family": this.family }, forecast.curriculum.name),
        h("a", { href: this.curriculumHref, class: "sl-exam-forecast-curriculum" }, t("exam.forecast.curriculumLink", { name: forecast.curriculum.name })),
        forecast.grade ? h("span", { class: "sl-exam-forecast-grade" }, t("exam.grades.grade", { grade: forecast.grade })) : null
      ),
      h(
        "div",
        { class: "sl-exam-board-tool" },
        h("label", { class: "sl-exam-forecast-per-week-label" }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.forecast.perWeek")), " ", perWeek),
        // The rows are then the course's weeks (planning-page-insights D5).
        this.dates ? h("span", { id: "sl-exam-forecast-per-week-unused", class: "sl-exam-quiet sl-exam-forecast-per-week-unused" }, t("exam.forecast.perWeekUnused")) : null
      ),
      this.datesLine(),
      button({ label: t("exam.forecast.copy"), class: "sl-exam-forecast-copy", "aria-haspopup": "dialog", action: () => this.openCopy() }),
      button({ label: t("exam.forecast.delete"), kind: "danger", class: "sl-exam-forecast-delete", "aria-haspopup": "dialog", action: () => this.openDelete() }),
      h("span", { class: "sl-exam-toolbar-end sl-exam-plan-status" }, this.status),
      this.usersLine(),
      this.marks.line()
    );
  }

  /** Copy (D5): a new name, prefilled; "Use for" the bar's course when it chose this forecast in an open year. Opens the copy. */
  openCopy() {
    const { forecast, barCourse } = this;
    const offer = barCourse && barCourse.forecast?.id === forecast.id && !barCourse.year?.closed ? barCourse : null;
    const name = h("input", { type: "text", maxlength: "80", value: t("exam.forecast.copyName", { name: forecast.name }), class: "sl-exam-forecast-copy-name", "aria-label": t("exam.forecast.copyNameLabel") });
    const use = offer ? h("input", { type: "checkbox", class: "sl-exam-forecast-copy-use", checked: true }) : null;
    const message = h("p", { class: "sl-exam-message", role: "alert", hidden: true });
    const copy = async () => {
      if (name.value.trim() === "") return focusField(name);
      message.hidden = true;
      try {
        const body = { name: name.value, from: forecast.id, ...(use?.checked ? { course: offer.id } : {}) };
        const made = await countedAsSaving(examApi(`/curricula/${forecast.curriculum.id}/forecasts`, { method: "POST", body }));
        dialog.close();
        try {
          sessionStorage.setItem(copiedKey, JSON.stringify({ copy: made.id, from: { id: forecast.id, name: forecast.name }, course: use?.checked ? courseName(offer) : null }));
        } catch {
          // Without the browser's storage the copy opens without its notice.
        }
        window.location.assign(`/exam/forecasts/${made.id}${barQuery()}`);
      } catch (error) {
        message.textContent = refusal(error);
        message.hidden = false;
        focusField(name);
      }
      return null;
    };
    const form = h(
      "form",
      { class: "sl-exam-forecast-copy-form", onSubmit: (event) => (event.preventDefault(), copy()) },
      h("label", {}, t("exam.forecast.copyNameLabel"), " ", name),
      use ? h("label", { class: "sl-exam-forecast-copy-use-label" }, use, " ", t("exam.forecast.useFor", { className: offer.className.toUpperCase(), subject: offer.subject })) : null,
      message
    );
    const dialog = openDialog({
      title: t("exam.forecast.copyTitle", { name: forecast.name }),
      class: "sl-exam-forecast-copy-dialog",
      body: form,
      actions: [button({ label: t("exam.forecast.copyConfirm"), kind: "primary", class: "sl-exam-forecast-copy-confirm", action: copy }), button({ label: t("exam.common.cancel"), action: () => dialog.close() })],
    });
    focusField(name);
  }

  /**
   * Delete (D5), in the module's danger dialog (planning-ui-foundations D10):
   * the lessons and the courses that chose it as what is lost, the focus on
   * Cancel. Those courses choose none afterwards. Leads to the curriculum.
   */
  openDelete() {
    const { forecast } = this;
    const lessons = this.order.length;
    openDanger({
      describe: () => {
        const { names, count } = this.choosers();
        const courses = count === 0 ? null : names.length === count ? t("exam.forecast.deleteCourses", { count, courses: names.join(", ") }) : names.length > 0 ? t("exam.forecast.deleteCoursesSome", { count, courses: names.join(", "), others: count - names.length }) : t("exam.forecast.deleteCoursesCount", { count });
        return {
          title: t("exam.forecast.deleteTitle", { name: forecast.name }),
          losses: [t("exam.forecast.deleteLessons", { count: lessons }), courses],
          note: count === 0 ? null : t("exam.forecast.deleteNote", { count }),
          confirm: t("exam.forecast.deleteConfirm"),
        };
      },
      action: () => countedAsSaving(examApi(`/forecasts/${forecast.id}`, { method: "DELETE" })),
      done: () => window.location.assign(this.curriculumHref),
    });
  }

  draw() {
    const { forecast } = this;
    this.drawHeading();
    const empty = forecast.semesters.every((semester) => semester.lessons.length === 0);
    const parts = [
      pageHelp({ id: "forecast", content: [h("p", {}, t("exam.forecast.help")), h("p", {}, t("exam.slides.helpPlan")), h("p", {}, t("exam.forecast.helpDates")), h("p", {}, t("exam.plan.helpKeys")), ...planningFlow()] }),
      this.copiedNotice(),
      this.toolbar(),
    ];
    const at = this.scroller?.isConnected ? [this.scroller.scrollLeft, this.scroller.scrollTop] : null;
    // The empty plan's notice is the page's empty state, where the grid's lessons would be.
    const first = empty ? h("div", { class: "sl-exam-forecast-empty" }, h("p", {}, t("exam.forecast.empty")), h("p", { class: "sl-exam-quiet" }, t("exam.forecast.derive"))) : null;
    this.scroller = h("div", { class: "sl-exam-plan-scroll sl-exam-scroll sl-exam-board-scroll", tabindex: "-1" }, first, this.table());
    // The grid first, the curriculum in the sheet at its side: the order of the board.
    parts.push(h("div", { class: `sl-exam-plan-layout has-panel sl-exam-board-body sl-exam-forecast-body${this.folded ? " is-folded" : ""}`, "data-family": this.family }, this.scroller, this.panel()));
    this.root.replaceChildren(...parts.filter(Boolean));
    if (at) [this.scroller.scrollLeft, this.scroller.scrollTop] = at;
    this.drawCellTools();
    this.settleStops();
    this.settleChanges();
    this.applyTime();
    fitGrid(this, this.scroller);
    this.followScroll();
  }

  /** The words of the notice after a copy: that this is the copy, and who uses it. */
  copiedText({ from, course }) {
    return [t("exam.forecast.copiedFrom", { name: from.name }), course ? t("exam.forecast.copiedUsedBy", { course }) : t("exam.forecast.copiedUnused")];
  }

  /** "This is the copy of ..." (planning-page-insights D6), once after copying and until it is closed; announced when the page opens. */
  copiedNotice() {
    if (!this.copied) return null;
    const { from } = this.copied;
    const [, use] = this.copiedText(this.copied);
    const [before, after] = t("exam.forecast.copiedFrom", { name: "\u0000" }).split("\u0000");
    return h(
      "div",
      { class: "sl-exam-forecast-copied", role: "note" },
      h("p", {}, before, h("a", { href: `/exam/forecasts/${from.id}${barQuery()}` }, from.name), after, " ", use),
      h(
        "button",
        {
          type: "button",
          class: "sl-exam-icon-button sl-exam-forecast-copied-close",
          "aria-label": t("exam.forecast.copiedClose"),
          title: t("exam.forecast.copiedClose"),
          onClick: () => {
            this.copied = null;
            this.root.querySelector(".sl-exam-forecast-copied")?.remove();
            this.root.querySelector(".sl-exam-forecast-copy")?.focus();
          },
        },
        icon("x")
      )
    );
  }

  /**
   * Who uses the lesson plan (planning-page-insights D6): the courses that
   * chose it as links that show their dates here and put them into the bar,
   * the one shown marked; those of classes the reader does not see by their
   * number; and that the bar's course, whose dates are shown, uses another one.
   */
  usersLine() {
    const { courses, count } = this.forecast.users;
    const shown = this.dates?.course ?? null;
    const others = count - courses.length;
    const links = courses.map((course) => {
      const on = shown?.id === course.id;
      const name = course.current ? courseName(course) : t("exam.forecast.userInYear", { course: courseName(course), year: course.yearName });
      return h("a", { href: `/exam/forecasts/${this.forecast.id}?course=${course.id}`, class: "sl-exam-forecast-user", "data-course": String(course.id), "aria-current": on ? "true" : null, title: on ? null : t("exam.forecast.userShow", { course: name }) }, name, on ? h("span", { class: "sl-exam-visually-hidden" }, ` ${t("exam.forecast.userShown")}`) : null);
    });
    const more = others === 0 ? null : courses.length > 0 ? t("exam.forecast.usersMore", { count: others }) : t("exam.forecast.usersHidden", { count: others });
    const listed = [...links, more].filter(Boolean).flatMap((part, index) => (index === 0 ? [part] : [", ", part]));
    return h(
      "p",
      { class: "sl-exam-forecast-users" },
      count === 0 ? t("exam.forecast.usersNone") : [t("exam.forecast.users"), " ", listed],
      shown && !courses.some((course) => course.id === shown.id) ? h("span", { class: "sl-exam-forecast-not-user", role: "note" }, " ", t("exam.forecast.notUser", { course: courseName(shown) })) : null
    );
  }

  /** Whether a semester's lessons fit the year (planning-page-insights D5): in words, too many as a warning; without dates only how many are planned. */
  fitLine(planned, semester) {
    const parts = [planned === 0 ? t("exam.forecast.fitNone") : t("exam.forecast.fitPlanned", { count: planned })];
    let over = null;
    if (this.dates) {
      const fit = fitOf(planned, this.dates.semesters.find((each) => each.semester === semester)?.lessons.length ?? 0);
      parts.push(t("exam.forecast.fitTakePlace", { count: fit.takePlace }));
      if (fit.over > 0) over = h("strong", { class: "sl-exam-forecast-fit-over" }, t("exam.forecast.fitOver", { count: fit.over }));
      else parts.push(fit.open > 0 ? t("exam.forecast.fitOpen", { count: fit.open }) : t("exam.forecast.fitExact"));
    }
    return h("p", { class: "sl-exam-forecast-fit", "data-semester": String(semester) }, parts.join(", "), over ? ", " : null, over);
  }

  /** Whose dates the lessons show, in short - the whole sentence as its title and description - or how to see them (lesson-forecast). */
  datesLine() {
    if (!this.dates) return h("span", { class: "sl-exam-forecast-dates is-none", role: "note", title: t("exam.forecast.datesNone"), "aria-description": t("exam.forecast.datesNone") }, t("exam.forecast.datesNoneShort"));
    const { course } = this.dates;
    const name = `${course.className.toUpperCase()} ${course.subject}`;
    return h("span", { class: "sl-exam-forecast-dates", role: "note", title: t("exam.forecast.datesOf", { course: name }), "aria-description": t("exam.forecast.datesOf", { course: name }) }, t("exam.forecast.datesShort", { course: name }));
  }

  table() {
    const { forecast, dates } = this;
    const columns = dates ? Math.max(1, dates.columns.length) : forecast.perWeek;
    const weekdays = format.weekdayLongNames();
    const heads = dates
      ? dates.columns.map((column) => h("span", { class: "sl-exam-plan-column-when" }, `${weekdays[column.weekday - 1]}, ${t("exam.plan.periodN", { period: column.period })}`))
      : Array.from({ length: columns }, (_, index) => h("span", { class: "sl-exam-plan-column-title" }, t("exam.forecast.lessonOfWeek", { number: index + 1 })));
    const head = h(
      "tr",
      {},
      h("th", { scope: "col", class: "sl-exam-plan-week-head" }, t("exam.forecast.week")),
      heads.map((words) => h("th", { scope: "col", class: "sl-exam-plan-column-head" }, words))
    );
    const body = [];
    for (const { semester, lessons } of forecast.semesters) {
      const group = this.semesterGroup(semester, columns + 1, { beside: this.fitLine(lessons.length, semester) });
      body.push(group);
      const own = this.order.filter((lesson) => lesson.semester === semester);
      const year = dates?.semesters.find((each) => each.semester === semester);
      const rows = dates ? datedRows({ count: own.length, lessons: year?.lessons ?? [], columns: dates.columns, off: year?.off ?? [] }) : countedRows({ count: own.length, perWeek: columns });
      let beyond = false;
      for (const row of rows) {
        if (row.kind === "off") {
          group.append(this.offRow(row.off, columns));
          continue;
        }
        if (row.kind === "beyond" && !beyond) {
          beyond = true;
          group.append(h("tr", { class: "sl-exam-forecast-beyond" }, h("td", { colspan: String(columns + 1) }, t("exam.forecast.beyond"))));
        }
        group.append(this.lessonRow(row, own, semester, year?.lessons ?? []));
      }
      group.append(
        h(
          "tr",
          { class: "sl-exam-forecast-add-row" },
          h(
            "td",
            { colspan: String(columns + 1) },
            button({
              label: lessons.length === 0 ? t("exam.forecast.addFirst") : t("exam.forecast.addLesson"),
              class: "sl-exam-forecast-add-lesson",
              "data-semester": String(semester),
              "data-focus": `add-lesson-${semester}`,
              action: () => this.addLesson(semester),
            })
          )
        )
      );
    }
    const table = h("table", { class: "sl-exam-plan-grid sl-exam-forecast-grid", "aria-label": t("exam.forecast.gridLabel", { name: forecast.name }) }, h("thead", {}, head), body);
    layGrid(table, columns);
    table.addEventListener("keydown", (event) => this.keys(event));
    table.addEventListener("click", (event) => {
      if (event.target.closest("button, a, input, textarea, select, label")) return;
      const cell = event.target.closest(".sl-exam-plan-cell");
      if (cell && this.lessons.has(cell.dataset.key)) this.choose(cell.dataset.key, false);
    });
    return table;
  }

  /**
   * A row of `plan-rows.js` with its lessons, `own` those of the semester: a
   * course's week by its Monday and number, a part of a week that time off
   * cuts with the days it spans, a teaching week by its number, or lessons
   * the course has no date for. `data-week` is the same for a week's parts.
   */
  lessonRow({ kind, monday, number, cells, parted }, own, semester, datesOf) {
    const week = { class: "sl-exam-plan-week-date" };
    const quiet = { class: "sl-exam-plan-week-number" };
    const lessonCells = cells.map((index) => (index === null ? h("td", { class: "sl-exam-plan-cell is-none" }) : this.cell(own[index])));
    if (kind === "beyond") {
      return h("tr", { class: "sl-exam-plan-week is-beyond", "aria-label": t("exam.forecast.beyond") }, h("th", { scope: "row", class: "sl-exam-plan-week-cell" }, h("span", quiet, t("exam.forecast.beyondShort"))), lessonCells);
    }
    if (monday === undefined) {
      const label = t("exam.forecast.weekN", { number });
      return h("tr", { class: "sl-exam-plan-week", "data-week": `${semester}-${number}`, "aria-label": label }, h("th", { scope: "row", class: "sl-exam-plan-week-cell" }, h("span", week, label)), lessonCells);
    }
    const dated = cells.filter((index) => index !== null).map((index) => datesOf[index]);
    const label = t("exam.plan.weekOf", { date: format.weekdayDay(monday), number: dated[0].week });
    const span = parted ? spanOf(dated[0].date, dated.at(-1).date) : null;
    return h(
      "tr",
      { class: "sl-exam-plan-week", "data-week": `${semester}-${monday}`, "aria-label": span ? `${label}, ${span}` : label },
      h(
        "th",
        { scope: "row", class: "sl-exam-plan-week-cell" },
        h("span", week, format.weekdayDay(monday)),
        h("span", quiet, t("exam.plan.weekNumber", { number: dated[0].week })),
        span ? h("span", { class: "sl-exam-plan-week-number sl-exam-forecast-week-span" }, span) : null,
        h("span", { class: "sl-exam-plan-this-week", hidden: true }, t("exam.plan.thisWeek"))
      ),
      lessonCells
    );
  }

  cell(lesson) {
    const key = keyOf(lesson.date, lesson.period);
    const chosen = this.chosen === key;
    const dated = this.dated.get(key);
    const when = dated ? `${format.weekdayDay(dated.date)}, ${t("exam.plan.periodN", { period: dated.period })}` : null;
    const label = when ? `${this.lessonLabel(lesson)}, ${when}` : this.lessonLabel(lesson);
    const date = this.dates ? h("span", { class: `sl-exam-forecast-date${dated ? "" : " is-none"}` }, when ?? t("exam.forecast.noLessonLeft")) : null;
    return h(
      "td",
      {
        class: `sl-exam-plan-cell sl-exam-forecast-cell${chosen ? " is-chosen" : ""}${this.dates && !dated ? " is-undated" : ""}`,
        "data-key": key,
        "data-lesson": String(lesson.id),
        "data-number": String(lesson.number),
        "data-focus": `cell-${key}`,
        tabindex: chosen ? "0" : "-1",
        "data-name": label,
        "aria-label": label,
      },
      chosen ? h("span", { class: "sl-exam-visually-hidden sl-exam-plan-chosen-mark" }, t("exam.plan.chosen")) : null,
      h(
        "div",
        { class: "sl-exam-plan-cell-head" },
        h("span", { class: "sl-exam-plan-cell-tools" }, this.lessonHandle(lesson), this.lessonMenu(lesson)),
        h("span", { class: "sl-exam-forecast-number", "aria-hidden": "true" }, t("exam.forecast.number", { number: lesson.number })),
        date
      ),
      h("ol", { class: "sl-exam-plan-entries" }, lesson.entries.map((entry, index) => this.entry(entry, lesson, index))),
      h("div", { class: "sl-exam-plan-cell-add" }),
      lesson.entries.length === 0 ? h("span", { class: "sl-exam-plan-fill-hint", "aria-hidden": "true" }, t("exam.plan.fillHint")) : null
    );
  }

  lessonHandle(lesson) {
    const key = keyOf(lesson.date, lesson.period);
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-plan-lesson-handle", "data-lesson-handle": key, "data-focus": `lesson-${key}`, "aria-label": t("exam.plan.lessonHandle", { name: this.lessonLabel(lesson) }), title: t("exam.plan.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => this.moveByKey(event, { kind: "lesson", lesson }));
    return handle;
  }

  /**
   * A lesson plan's lesson menu (planning-quiet-editing D5): push and pull
   * back from here at once - a lesson plan has no columns -, and removing an
   * empty lesson. The last lesson of a semester, empty, moves nothing: it
   * only offers to be removed, as a button.
   */
  lessonMenu(lesson) {
    const id = this.forecast.id;
    const shift = (direction) => () => this.change(`/forecasts/${id}/shift`, "PUT", { from: { lessonId: lesson.id }, direction }, { undoText: direction === "push" ? t("exam.forecast.pushed") : t("exam.forecast.pulled") });
    const empty = lesson.entries.length === 0;
    const last = this.order.filter((each) => each.semester === lesson.semester).at(-1) === lesson;
    const items = [
      { group: t("exam.plan.groupMoving") },
      { key: "push", label: t("exam.forecast.push"), hidden: empty && last, action: shift("push") },
      { key: "pull", label: t("exam.forecast.pull"), hidden: !empty || last, action: shift("pull") },
      { group: t("exam.forecast.groupLesson") },
      { key: "remove-lesson", label: t("exam.forecast.removeLesson"), hidden: !empty, action: () => this.removeLesson(lesson) },
    ];
    const name = this.lessonLabel(lesson);
    return menu({ label: t("exam.plan.lessonMenu", { name }), items, class: "sl-exam-plan-lesson-menu", single: true, target: name, icon: "chevron-down" });
  }

  /**
   * Removes an empty lesson with Undo. When it was the chosen one, the choice
   * and the focus go to the lesson that takes its place, or to the one before
   * it (planning-ui-foundations D7).
   */
  removeLesson(lesson) {
    const key = keyOf(lesson.date, lesson.period);
    const same = this.order.filter((each) => each.semester === lesson.semester);
    const at = same.indexOf(this.lessons.get(key));
    const heir = same[at + 1] ?? same[at - 1] ?? null;
    const heirKey = this.chosen === key && heir ? keyOf(heir.date, heir.period) : null;
    return this.change(`/forecast-lessons/${lesson.id}`, "DELETE", undefined, {
      undoText: t("exam.forecast.lessonRemoved"),
      focusKey: heirKey ? `cell-${heirKey}` : undefined,
      after: () => {
        if (heirKey) this.chosen = heirKey;
      },
    });
  }

  /** Adds a lesson at the end of `semester` and chooses it. */
  async addLesson(semester) {
    let added = null;
    await this.change(`/forecasts/${this.forecast.id}/lessons`, "POST", { semester }, { focusKey: null, after: (answer) => (added = answer.lessonId) });
    if (added !== null) this.choose(keyOf(`s${semester}`, added));
  }

  drawCellTools() {
    for (const holder of this.root.querySelectorAll(".sl-exam-plan-cell-add")) holder.replaceChildren();
    const lesson = this.chosen && this.lessons.get(this.chosen);
    if (!lesson) return;
    const holder = this.root.querySelector(`.sl-exam-plan-cell[data-key="${CSS.escape(this.chosen)}"] .sl-exam-plan-cell-add`);
    if (!holder) return;
    const route = `/forecast-lessons/${lesson.id}/entries`;
    const text = h("input", { type: "text", maxlength: "200", class: "sl-exam-plan-new-text", "data-focus": `new-text-${this.chosen}`, "aria-label": t("exam.plan.newTextIn", { where: this.whereOf(lesson) }), placeholder: t("exam.plan.newText") });
    holder.replaceChildren(
      button({
        label: t("exam.plan.addPages"),
        class: "sl-exam-plan-add-pages",
        "data-focus": `add-pages-${this.chosen}`,
        action: async () => {
          const paths = await pickPages();
          for (const [index, path] of paths.entries()) {
            if (index < paths.length - 1) {
              try {
                await countedAsSaving(examApi(route, { method: "POST", body: { path } }));
              } catch (error) {
                this.tell(refusal(error));
                return;
              }
            } else await this.change(route, "POST", { path }, { focusKey: `add-pages-${this.chosen}` });
          }
        },
      }),
      storeOnLeave(h("form", { class: "sl-exam-plan-add-text" }, text), text, (value, focusKey, clear) => this.change(route, "POST", { text: value }, { focusKey, after: clear }))
    );
  }

  /** An item of the curriculum into the chosen lesson; the choice moves on to the next empty lesson, or to a new one at the semester's end. */
  async addItem(item) {
    const lesson = this.chosen && this.lessons.get(this.chosen);
    if (!lesson) {
      this.tell(t("exam.forecast.chooseFirst"));
      return;
    }
    const at = this.chosen;
    const focusKey = this.focusAfterPlanning(item) ?? `panel-add-${item.id}`;
    const answer = await this.change(`/forecast-lessons/${lesson.id}/entries`, "POST", { itemId: item.id }, { focusKey });
    if (!answer) return;
    const next = this.nextEmptyAfter(at);
    if (next) {
      this.choose(next, false);
      return;
    }
    let added = null;
    await this.change(`/forecasts/${this.forecast.id}/lessons`, "POST", { semester: lesson.semester }, { focusKey, after: (made) => (added = made.lessonId) });
    if (added !== null) this.choose(keyOf(`s${lesson.semester}`, added), false);
  }

  dropItem(id, key, position) {
    const beside = this.focusAfterPlanning(this.curriculum.blocks.flatMap((block) => block.items).find((each) => each.id === id));
    return this.change(`/forecast-lessons/${this.lessons.get(key).id}/entries`, "POST", { itemId: id, position }, { focusKey: (answer) => beside ?? `brick-${answer.id}`, after: () => (this.chosen = key) });
  }

  moveByKey(event, what) {
    if (!event.altKey) return;
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const key = this.neighbour(keyOf(what.lesson.date, what.lesson.period), step);
    const target = key && this.lessons.get(key);
    if (!target || (what.kind !== "entry" && target.semester !== what.lesson.semester)) return announce(PlanView.nowhere(step));
    const where = this.lessonLabel(target);
    if (what.kind === "entry") {
      const entry = what.lesson.entries.find((each) => each.id === what.id);
      this.change(`/forecasts/${this.forecast.id}/move`, "PUT", { kind: "entry", from: { id: what.id }, to: { lessonId: target.id } }, { focusKey: event.fromBrick ? `brick-${what.id}` : `entry-${what.id}`, undoText: t("exam.plan.entryMoved"), told: t("exam.plan.entryMovedTo", { label: entry ? titleOf(entry) : "", where }) });
    } else {
      this.change(`/forecasts/${this.forecast.id}/move`, "PUT", { kind: "lesson", from: { lessonId: what.lesson.id }, to: { lessonId: target.id } }, { focusKey: `lesson-${key}`, undoText: t("exam.plan.lessonMoved"), told: t("exam.forecast.lessonMovedTo", { where }) });
    }
  }

  sourceOf(element) {
    return element.closest("[data-week-handle]") ? null : super.sourceOf(element);
  }

  targetAt(x, y, dragged) {
    const under = document.elementFromPoint(x, y);
    if (!under || !this.root.contains(under)) return null;
    const cell = under.closest(".sl-exam-plan-cell[data-key]");
    if (!cell) return null;
    const lesson = this.lessons.get(cell.dataset.key);
    if (dragged.kind === "lesson") return cell.dataset.key !== dragged.key && lesson.semester === this.lessons.get(dragged.key)?.semester ? { element: cell, zone: "into" } : null;
    return entryTarget(cell, under, y, dragged);
  }

  dropAt(dragged, element, zone) {
    const move = `/forecasts/${this.forecast.id}/move`;
    if (dragged.kind === "lesson") {
      return this.change(move, "PUT", { kind: "lesson", from: { lessonId: this.lessons.get(dragged.key).id }, to: { lessonId: Number(element.dataset.lesson) } }, { undoText: t("exam.plan.lessonMoved") });
    }
    const cell = element.closest(".sl-exam-plan-cell");
    const others = [...cell.querySelectorAll(".sl-exam-plan-entry")].filter((li) => Number(li.dataset.entry) !== dragged.id);
    const position = zone === "into" ? others.length : others.indexOf(element) + (zone === "after" ? 1 : 0);
    if (dragged.kind === "item") return this.dropItem(dragged.itemId, cell.dataset.key, position);
    return this.change(move, "PUT", { kind: "entry", from: { id: dragged.id }, to: { lessonId: Number(cell.dataset.lesson), position } }, { focusKey: `entry-${dragged.id}`, undoText: t("exam.plan.entryMoved") });
  }
}

defineExamElement("plan", PlanView);
defineExamElement("my-plan", MyPlanView);
defineExamElement("forecast", ForecastView);
