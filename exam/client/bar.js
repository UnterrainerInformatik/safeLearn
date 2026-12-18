/**
 * The module bar's client (`exam-navigation`). The bar itself comes with the
 * page (`exam/bar.js`): a path of crumbs, each with the list of its choices,
 * and tabs. This opens and closes the lists - with the pointer and with the
 * keyboard, as a listbox (design D2) -, turns a choice into navigation to the
 * page for it, and opens the creation dialogs, each holding the element that
 * creates the record. The Planning and Misc lists at the bar's right end are
 * opened the same way; their entries lead to the page they name
 * (`data-href`) or open the class's seating plan as a popup (`data-seating`,
 * planning-names-and-tabs D1). The element navigates to the new record once it
 * exists, and that page's bar has it chosen. On a phone the bar is one line
 * that opens the rest (D5).
 *
 * A class or course position with nothing chosen and exactly one choice is
 * chosen at once, as if the teacher had chosen it (class-bound-teachers D7):
 * on a page reached by choosing a year in the bar, and on a page the bar
 * chose this way - not on the module's start page, which shows the teacher's
 * courses itself (exam-breadcrumb-and-start-page D10). A class the teacher
 * chose stays open, even with a single course (teacher-search-and-class-switch
 * D5); so does a page reached any other way - an overview chosen in the path,
 * a tab, a link on a page.
 */

import { button, elementFor, openDialog, t } from "./frame.js";
import { openSeatingPopup } from "./seating.js";

/**
 * Where a choice leads on the page of one of the bar's tabs (`pool`, `tests`,
 * `scale`, `photos`): that page again, for what is now chosen. An emptied
 * position leaves the one to its left chosen.
 */
function samePage(page, position, value, { year, class: klass }) {
  // The gradebook's tab is marked on its sheet too, but a sheet is a course's: no such page per year or class.
  if (!["pool", "tests", "scale", "photos"].includes(page)) return null;
  const named = (key, id) => `/exam/${page}?${key}=${encodeURIComponent(id)}`;
  switch (position) {
    case "year":
      return value ? named("year", value) : `/exam/${page}`;
    case "class":
      return value ? named("class", value) : named("year", year);
    case "course":
      return value ? named("course", value) : named("class", klass);
    default:
      return null;
  }
}

/** Where a choice leads; an emptied position leads to the overview of the one to its left. */
function destination(position, value, { year, class: klass, course, current }) {
  const id = encodeURIComponent(value);
  if (current) {
    const target = samePage(current, position, value, { year, class: klass });
    if (target) return target;
  }
  switch (position) {
    case "year":
      return value ? `/exam/?year=${id}` : "/exam/";
    case "class":
      return value ? `/exam/classes/${id}` : `/exam/?year=${encodeURIComponent(year)}`;
    case "course":
      return value ? `/exam/courses/${id}` : `/exam/classes/${encodeURIComponent(klass)}`;
    case "semester":
      return value ? `/exam/courses/${encodeURIComponent(course)}/gradebook?semester=${id}` : `/exam/courses/${encodeURIComponent(course)}`;
    default:
      return null;
  }
}

/**
 * The query that keeps what the page's bar has chosen - `?course=`, `?class=`
 * or `?year=`, the rightmost with a value - for a link of a page to a page
 * the bar does not name by its route, such as a curriculum's: that page's bar
 * then shows the same choice (planning-names-and-tabs). Empty without a bar.
 */
export function barQuery() {
  const bar = document.querySelector(".sl-exam-bar");
  if (!bar) return "";
  const { course, class: klass, year } = bar.dataset;
  if (course) return `?course=${encodeURIComponent(course)}`;
  if (klass) return `?class=${encodeURIComponent(klass)}`;
  if (year) return `?year=${encodeURIComponent(year)}`;
  return "";
}

/** The element a "New …" entry opens, and the parameters it needs. */
const creators = {
  year: { kind: "year-new", title: () => t("exam.bar.newYear"), params: () => ({}) },
  // Only the class dialog's body scrolls: its lists can outgrow any window, while
  // the year dialog's calendar must stand out over the body's edge.
  class: { kind: "class-new", title: () => t("exam.bar.newClassDialog"), params: (bar) => ({ slYear: bar.dataset.year }), scrolls: true },
  course: { kind: "course-new", title: () => t("exam.bar.newCourseDialog"), params: (bar) => ({ slClass: bar.dataset.class }) },
};

/**
 * Opens the bar's dialog that creates `what` (`year`, `class`, `course`) for
 * what the bar has chosen - also for a page's own "new" button, such as the
 * class page's `+ Course`. Without a bar on the page there is nothing to open.
 */
export function openCreatorOf(what) {
  const bar = document.querySelector(".sl-exam-bar");
  if (bar) openCreator(bar, what);
}

function openCreator(bar, what) {
  const creator = creators[what];
  const name = creator && elementFor(creator.kind);
  if (!name) return;
  const element = document.createElement(name);
  Object.assign(element.dataset, creator.params(bar));
  // Heading, body and action row: the dialog never grows taller than the window,
  // heading and actions stay in view, and only the body scrolls. The creator
  // moves its own create button and message line into the action row.
  const dialog = openDialog({
    title: creator.title(),
    class: "sl-exam-creator",
    scrolls: creator.scrolls,
    body: element,
    actions: button({ label: t("exam.common.cancel"), class: "sl-exam-dialog-cancel", action: () => dialog.close() }),
  });
}

/**
 * Tells the page's styles where the sticky bar ends (`--sl-exam-bar-bottom`),
 * so a column that stays in view can start below it. Up to 700 px the bar
 * scrolls away with the page (design D5): then only the top bar, 50 px, stays.
 */
function publishBottom(bar) {
  const set = () => {
    const sticky = window.getComputedStyle(bar).position === "sticky";
    document.documentElement.style.setProperty("--sl-exam-bar-bottom", `${Math.ceil(50 + (sticky ? bar.offsetHeight : 0))}px`);
  };
  set();
  if (typeof ResizeObserver === "function") new ResizeObserver(set).observe(bar);
  window.addEventListener("resize", set);
}

/**
 * Where a year's or a class's choice leads when it keeps the class of the same
 * name or the course of the same subject (`data-keep-*` on the entry, from
 * `exam/bar.js`): the page shown now, for the kept record - a gradebook in the
 * same semester. Null when it keeps nothing.
 */
function keptDestination(option, { semester, current }) {
  const { keepClass, keepCourse } = option?.dataset ?? {};
  if (keepCourse) {
    const same = current && samePage(current, "course", keepCourse, {});
    if (same) return same;
    if (semester) return destination("semester", semester, { course: keepCourse });
    return destination("course", keepCourse, {});
  }
  if (keepClass) return destination("class", keepClass, { current });
  return null;
}

/**
 * The key under which a page learns that it was reached by choosing a year
 * in the bar, or by the bar choosing a single choice for the teacher: only
 * then does it choose a single choice in turn (class-bound-teachers D7,
 * teacher-search-and-class-switch D5). The module's start page no longer
 * does (exam-breadcrumb-and-start-page D10).
 */
const cascadeKey = "sl-exam-bar-cascade";

/** The address of the page shown, as a destination names it. */
function here() {
  return `${window.location.pathname}${window.location.search}`;
}

/** The address `target` names, as `here()` would read it there. */
function addressOf(target) {
  const url = new URL(target, window.location.href);
  return `${url.pathname}${url.search}`;
}

/** Tells the page at `target` that it may go on choosing for the teacher. */
function cascadeTo(target) {
  try {
    window.sessionStorage.setItem(cascadeKey, addressOf(target));
  } catch {
    // Without session storage only the start page chooses.
  }
}

/** Whether this page was reached by a choice of year, or by the bar's own; asked once. */
function reachedByChoice() {
  try {
    const reached = window.sessionStorage.getItem(cascadeKey) === here();
    window.sessionStorage.removeItem(cascadeKey);
    return reached;
  } catch {
    return false;
  }
}

/**
 * The class or the course position, the first from the left, that has
 * nothing chosen and offers exactly one choice, with that choice; null when
 * there is none. Never the semester position. Only the crumb that names the
 * next level has nothing chosen (design D3); a "New …" entry is no choice.
 */
export function singleChoice(bar) {
  const next = bar.querySelector(".sl-exam-bar-position.sl-exam-bar-next");
  const position = next?.dataset.position;
  if (position !== "class" && position !== "course") return null;
  const choices = [...next.querySelectorAll('[role="option"][data-value]')];
  return choices.length === 1 ? { position, value: choices[0].dataset.value } : null;
}

/**
 * The lists of the bar's path and its Planning and Misc lists (design D2): one open at a time, opened by the
 * crumb's click or by Enter, Space or Down with the chosen entry active, and
 * walked with the arrow keys, Home and End while the focus stays on the crumb
 * (`aria-activedescendant`). Enter chooses the active entry, Escape closes the
 * list and leaves the focus on its crumb, Tab and a click outside close it.
 * `choose` gets the chosen entry.
 */
function connectLists(bar, choose) {
  let open = null;
  const crumbOf = (position) => position.querySelector(".sl-exam-bar-crumb");
  const listOf = (position) => position.querySelector('[role="listbox"]');
  const entries = (position) => [...listOf(position).querySelectorAll('[role="option"]')];
  const activate = (position, entry) => {
    for (const other of entries(position)) other.classList.toggle("is-active", other === entry);
    const crumb = crumbOf(position);
    if (entry) {
      crumb.setAttribute("aria-activedescendant", entry.id);
      entry.scrollIntoView?.({ block: "nearest" });
    } else crumb.removeAttribute("aria-activedescendant");
  };
  const close = ({ focus = false } = {}) => {
    if (!open) return;
    const position = open;
    open = null;
    listOf(position).hidden = true;
    crumbOf(position).setAttribute("aria-expanded", "false");
    activate(position, null);
    if (focus) crumbOf(position).focus();
  };
  const show = (position) => {
    if (open === position) return;
    close();
    open = position;
    listOf(position).hidden = false;
    crumbOf(position).setAttribute("aria-expanded", "true");
    const all = entries(position);
    activate(position, all.find((entry) => entry.getAttribute("aria-selected") === "true") ?? all[0] ?? null);
  };
  const active = () => (open ? listOf(open).querySelector('[role="option"].is-active') : null);
  const move = (step) => {
    const all = entries(open);
    if (all.length === 0) return;
    const index = all.indexOf(active());
    const next = step === "first" ? 0 : step === "last" ? all.length - 1 : Math.min(all.length - 1, Math.max(0, index + step));
    activate(open, all[next]);
  };

  bar.addEventListener("click", (event) => {
    const crumb = event.target.closest(".sl-exam-bar-crumb");
    if (crumb) {
      const position = crumb.closest(".sl-exam-bar-position");
      if (open === position) close();
      else show(position);
      return;
    }
    const entry = event.target.closest('[role="option"]');
    if (entry && open) {
      close();
      choose(entry);
    }
  });
  // Space activates a button on its release: the keydown above has opened or chosen already.
  bar.addEventListener("keyup", (event) => {
    if (event.key === " " && event.target.closest(".sl-exam-bar-crumb")) event.preventDefault();
  });
  bar.addEventListener("mousemove", (event) => {
    const entry = event.target.closest('[role="option"]');
    if (entry && open && entry !== active()) activate(open, entry);
  });
  bar.addEventListener("keydown", (event) => {
    const crumb = event.target.closest(".sl-exam-bar-crumb");
    if (!crumb) return;
    const position = crumb.closest(".sl-exam-bar-position");
    if (open !== position) {
      if (["Enter", " ", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        show(position);
      }
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        move(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        move(-1);
        break;
      case "Home":
        event.preventDefault();
        move("first");
        break;
      case "End":
        event.preventDefault();
        move("last");
        break;
      case "Enter":
      case " ": {
        event.preventDefault();
        const entry = active();
        close({ focus: true });
        if (entry) choose(entry);
        break;
      }
      case "Escape":
        // The list closes, not a dialog behind it.
        event.preventDefault();
        event.stopPropagation();
        close({ focus: true });
        break;
      case "Tab":
        close();
        break;
      default:
    }
  });
  document.addEventListener("click", (event) => {
    if (open && !open.contains(event.target)) close();
  });
  // A page restored from the back-forward cache shows no list still open.
  window.addEventListener("pageshow", () => close());
}

/**
 * Where the entry `entry` of a position's list leads (design D1): the value
 * chosen already leads to the position's overview - the year's start page,
 * the class's page, the course's config sheet, the semester's sheet - even
 * on a tab's page. Any other keeps what it can to its right, or opens the
 * page for it.
 */
function targetOf(entry, dataset) {
  const position = entry.closest(".sl-exam-bar-position").dataset.position;
  const value = entry.dataset.value;
  if (entry.getAttribute("aria-selected") === "true") return destination(position, value, { ...dataset, current: "" });
  return keptDestination(entry, dataset) ?? destination(position, value, dataset);
}

export function connectBar(bar) {
  publishBottom(bar);
  connectLists(bar, (entry) => {
    // An entry of the Planning or Misc list (D1).
    if (entry.dataset.seating) {
      openSeatingPopup(entry.dataset.seating);
      return;
    }
    if (entry.dataset.href) {
      window.location.assign(entry.dataset.href);
      return;
    }
    if (entry.dataset.create) {
      openCreator(bar, entry.dataset.create);
      return;
    }
    const target = targetOf(entry, bar.dataset);
    if (!target) return;
    // A year chosen lets the page it opens choose a single choice to its right; a class or
    // a course chosen, or an overview, is the teacher's last word (D5).
    const position = entry.closest(".sl-exam-bar-position").dataset.position;
    if (position === "year" && entry.getAttribute("aria-selected") !== "true") cascadeTo(target);
    window.location.assign(target);
  });
  // On a phone the bar is one line that opens the rest below it (D5); choosing anything navigates.
  const summary = bar.querySelector(".sl-exam-bar-summary");
  summary?.addEventListener("click", () => {
    const opened = bar.classList.toggle("is-open");
    summary.setAttribute("aria-expanded", String(opened));
  });
  // A position with a single choice is chosen at once, one position after the other,
  // only on a page reached by choosing a year or by the bar's own choice (D10).
  if (!reachedByChoice()) return;
  const single = singleChoice(bar);
  if (!single) return;
  const target = destination(single.position, single.value, bar.dataset);
  // A page that would lead to itself again chooses nothing.
  if (!target || addressOf(target) === here()) return;
  cascadeTo(target);
  window.location.replace(target);
}
