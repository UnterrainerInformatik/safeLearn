/**
 * What leads a reader through one of their courses: the tabs of its material at
 * the sidebar's edge, the material view over the tree and the marks in the tree
 * (`reader-topic-tabs`), the line below the top bar that says where the open
 * page stands in the lesson log, and the lesson log's pages before and after at
 * the page's end (`reader-lesson-guide`). The page script loads it after the
 * page is shown; a rejection of `startGuide` leaves the reader with the tree.
 *
 * It stands on every page of the reader, so it brings nothing of the module's
 * frame along. Built with `textContent` throughout: names are written by people.
 */

import { loadI18n } from "./i18n.js";
import { followClock, hasEnded, isoWeek, lessonState, mondayOf, nextLesson, schoolClock } from "./lesson-time.js";

function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith("on")) element.addEventListener(name.slice(2).toLowerCase(), value);
    else element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined));
  return element;
}

function addDays(date, days) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

async function ask(params) {
  const response = await fetch(`/exam/api/my/guide?${new URLSearchParams(params)}`, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`The lesson log answered ${response.status}.`);
  return response.json();
}

const courseName = ({ subject, className }) => `${subject} ${className.toUpperCase()}`;

const chip = (kind) => (kind ? h("span", { class: "sl-kind", "data-kind": kind }, kind) : null);

/** The tone of a tab: its number's among the eight of the course's family (`reader-course-colours`), null without a number. */
const toneOf = ({ number }) => (number === null ? null : String(((number - 1) % 8) + 1));

/** The attribute that gives an element the colour of `tab`: its tone, or the theme's neutral accent. */
const colourOf = (tab) => (toneOf(tab) === null ? { "data-sl-topic": "none" } : { "data-sl-tone": toneOf(tab) });

const sameLesson = (a, b) => a.date === b.date && a.period === b.period;

/**
 * Fills the frame the server rendered in `sidebar`, `line` and `pager` for
 * `page`, the corpus path of the open page or null. From the page script:
 * `choose(course)`, its change of course; `setView(view)`, which shows
 * `material` or `tree`; `setColours({ family, material, tone })`, which gives the
 * page the course's colours (`reader-course-colours`); `remember(open)`, which stores whether the material
 * view is kept open. Resolves to `{ choose, reveal }`: the first shows another
 * course and answers whether it did, the second brings the open page or the
 * current week into view.
 */
export async function startGuide({ sidebar, line, pager, page, choose, setView, setColours, remember }) {
  const rail = sidebar.querySelector(".sl-tabs");
  const folders = sidebar.querySelector(".sl-thumb:not(.sl-tabs)");
  const head = sidebar.querySelector(".sl-guide-head");
  /** The list under the row of a reader with several courses, else null; the page script works it. */
  const courses = sidebar.querySelector(".sl-guide-courses");
  const place = sidebar.querySelector(".sl-guide-place");
  const view = sidebar.querySelector(".sl-material");
  // What the server rendered: the folder's pages, for a page the chosen course does not name.
  const folderPager = pager ? { children: [...pager.children], hidden: pager.hidden } : null;
  const asked = (course) => ask({ course, ...(page === null ? {} : { page }) });
  const [{ t, format }, first] = await Promise.all([loadI18n(), asked(head.dataset.course)]);

  let answer;
  let clock;
  /** Every lesson that names a page of the material, in order. */
  let lessons = [];
  /** The rows of the open tab: each page with its element and its marks. */
  let shown = [];
  let stop = () => {};

  // ------------------------------------------------------------- the tabs

  const tabName = (tab) => (tab.number === null ? t("app.guide.further") : `${tab.number} ${tab.title}`);
  const buttons = () => [...rail.children];
  /** The index of the open tab, or -1: the buttons say it, since the page script closes the view too. */
  const openTab = () => buttons().findIndex((button) => button.getAttribute("aria-expanded") === "true");

  function drawTabs() {
    rail.replaceChildren(
      ...answer.tabs.map((tab, index) => {
        const name = tabName(tab);
        const current = index === answer.current;
        return h(
          "button",
          {
            type: "button",
            class: `sl-thumb-entry sl-tab${current ? " is-current" : ""}`,
            ...colourOf(tab),
            "aria-expanded": "false",
            "aria-controls": "slMaterial",
            "aria-label": current ? t("app.guide.currentTab", { tab: name }) : name,
            title: name,
            onClick: () => (openTab() === index ? close() : open(index, { keep: true })),
          },
          tab.number === null ? null : h("b", {}, String(tab.number)),
          h("span", {}, [...(tab.title ?? name)].slice(0, 5).join("").trim().toLocaleUpperCase())
        );
      })
    );
    rail.hidden = answer.tabs.length === 0;
    if (folders) folders.hidden = !rail.hidden;
  }

  /** Shows the tab at `index` over the tree; `keep` when the reader asked for the view, which is then remembered. */
  function open(index, { keep = false } = {}) {
    drawMaterial(index);
    for (const [at, button] of buttons().entries()) button.setAttribute("aria-expanded", String(at === index));
    setView("material");
    reveal();
    if (keep) remember(true);
  }

  function close() {
    setView("tree");
    remember(false);
  }

  // ----------------------------------------------------- the material view

  function weekName(start, today) {
    const monday = mondayOf(today);
    if (start === monday) return t("exam.plan.thisWeek");
    if (start === addDays(monday, -7)) return t("app.guide.lastWeek");
    if (start === addDays(monday, 7)) return t("app.guide.nextWeek");
    return t("exam.plan.weekNumber", { number: isoWeek(start) });
  }

  function pageRow(entry, position) {
    const isOpen = entry.href !== null && page !== null && decodeURIComponent(entry.href) === `/md/${page}`;
    const parts = [h("span", { class: "sl-material-name" }, entry.name), chip(entry.pageKind)];
    const today = h("span", { class: "sl-guide-today", hidden: true }, t("app.guide.today"));
    const over = h("span", { class: "sl-guide-read-out", hidden: true }, t("exam.plan.over"));
    const element = h(
      "li",
      { class: "sl-material-row", "data-date": entry.lessons[0].date },
      h("span", { class: "sl-material-position" }, String(position)),
      entry.href ? h("a", { class: "sl-material-page", href: entry.href, "aria-current": isOpen ? "page" : null }, parts) : h("span", { class: "sl-material-page" }, parts),
      h("span", { class: "sl-material-when" }, today, entry.expected ? h("span", { class: "sl-material-expected" }, t("exam.planned.mark")) : null, h("span", {}, format.weekdayDay(entry.lessons[0].date)), over)
    );
    shown.push({ entry, element, today, over });
    return element;
  }

  let drawnOn = null;
  function drawMaterial(index) {
    const { date } = clock.current();
    const tab = answer.tabs[index];
    shown = [];
    drawnOn = date;
    const weeks = [];
    for (const [at, entry] of tab.pages.entries()) {
      const start = mondayOf(entry.lessons[0].date);
      if (weeks.at(-1)?.start !== start) weeks.push({ start, rows: [] });
      weeks.at(-1).rows.push(pageRow(entry, at + 1));
    }
    for (const name of ["data-sl-topic", "data-sl-tone"]) view.removeAttribute(name);
    for (const [name, value] of Object.entries(colourOf(tab))) view.setAttribute(name, value);
    view.setAttribute("aria-label", `${t("app.guide.material")}: ${tabName(tab)}`);
    view.replaceChildren(
      h("h2", { class: "sl-material-title" }, tab.number === null ? null : h("b", {}, String(tab.number)), h("span", {}, tab.title ?? tabName(tab))),
      h("div", { class: "sl-material-scroll" }, weeks.map(({ start, rows }) => h("section", { "data-week": start }, h("h3", { class: "sl-material-week" }, weekName(start, date)), h("ol", {}, rows))))
    );
    mark(clock.current());
  }

  /** Brings the open page into view, else the current week or the first after it, else the last one. */
  function reveal() {
    const scroller = view.querySelector(".sl-material-scroll");
    if (!scroller || sidebar.dataset.view !== "material") return;
    const frame = scroller.getBoundingClientRect();
    const row = scroller.querySelector('[aria-current="page"]')?.closest("li");
    if (row) {
      const box = row.getBoundingClientRect();
      if (box.top < frame.top || box.bottom > frame.bottom) scroller.scrollTop += box.top - frame.top - (frame.height - box.height) / 2;
      return;
    }
    const monday = mondayOf(clock.current().date);
    const weeks = [...scroller.querySelectorAll("section")];
    const week = weeks.find((each) => each.dataset.week >= monday) ?? weeks.at(-1);
    if (week) scroller.scrollTop += week.getBoundingClientRect().top - frame.top;
  }

  /** What is over and what is today's, by the school's clock; a new day names the weeks anew. */
  function mark(now) {
    const index = openTab();
    if (index >= 0 && drawnOn !== now.date) {
      const at = view.querySelector(".sl-material-scroll").scrollTop;
      drawMaterial(index);
      view.querySelector(".sl-material-scroll").scrollTop = at;
      return;
    }
    const current = lessons.find((lesson) => lessonState(lesson, now) === "now") ?? nextLesson(lessons, now);
    const isToday = current?.date === now.date;
    for (const { entry, element, today, over } of shown) {
      const here = isToday && entry.lessons.some((lesson) => sameLesson(lesson, current));
      const ended = entry.lessons.every((lesson) => hasEnded(lesson, now));
      element.classList.toggle("is-today", here);
      element.classList.toggle("is-over", ended);
      today.hidden = !here;
      over.hidden = !ended;
    }
    const word = line?.querySelector(".sl-guide-line-today");
    if (word) word.hidden = answer.page.lesson.date !== now.date;
  }

  view.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    const tab = buttons()[openTab()];
    close();
    tab?.focus({ preventScroll: true });
  });

  // -------------------------------------------- the line above the tree

  /** Leads the focus to the open page in the view, where the control pressed is gone. */
  const focusPage = () => (view.querySelector('[aria-current="page"]') ?? head.querySelector("select"))?.focus({ preventScroll: true });

  function offer(other) {
    const course = courseName(other);
    const change = async () => {
      await choose(other.id);
      if (answer.course.id !== other.id) return;
      if (typeof answer.page?.tab === "number") open(answer.page.tab);
      focusPage();
    };
    return h("div", { class: "sl-guide-other" }, h("span", {}, t("app.guide.otherCourse", { course })), h("button", { type: "button", class: "sl-button", onClick: change }, t("app.guide.changeTo", { course })));
  }

  function wayIn({ tab: index, position }) {
    const tab = answer.tabs[index];
    const text = t("app.guide.inMaterial", { tab: tabName(tab), position, date: format.dayMonth(tab.pages[position - 1].lessons[0].date) });
    const enter = () => {
      open(index, { keep: true });
      focusPage();
    };
    return h("button", { type: "button", class: "sl-guide-into", ...colourOf(tab), onClick: enter }, text);
  }

  function drawPlace() {
    const here = answer.page;
    const content = here?.other ? offer(here.other) : typeof here?.tab === "number" ? wayIn(here) : null;
    place.replaceChildren(...(content ? [content] : []));
    place.hidden = content === null;
    place.classList.add("is-filled");
  }

  // ------------------------------------------------------------ the tree

  /** The links of the tree set apart, each with the name it had. */
  const setApart = new Map();
  function markTree() {
    for (const [link, name] of setApart) {
      link.classList.remove("is-material");
      link.closest(".sl-nav-row").classList.remove("is-material");
      if (name === null) link.removeAttribute("aria-label");
      else link.setAttribute("aria-label", name);
    }
    setApart.clear();
    const material = new Set(answer.tabs.flatMap((tab) => tab.pages).flatMap(({ href }) => (href ? [decodeURIComponent(href)] : [])));
    if (material.size === 0) return;
    for (const link of sidebar.querySelectorAll(".sidebar-dirlist .sl-nav-row a[href]")) {
      if (!material.has(decodeURIComponent(link.getAttribute("href")))) continue;
      const name = link.getAttribute("aria-label");
      setApart.set(link, name);
      link.classList.add("is-material");
      link.closest(".sl-nav-row").classList.add("is-material");
      link.setAttribute("aria-label", `${name ?? link.textContent}, ${t("app.guide.inTree")}`);
    }
  }

  // ------------------------------------------------------------- the page

  const nameOf = ({ name, pageKind }) => (pageKind ? `${name} (${pageKind})` : name);

  function drawLine() {
    if (!line) return;
    const place = answer.page?.lesson ? answer.page : null;
    line.hidden = place === null;
    if (place === null) return line.replaceChildren();
    const { lesson, before, after } = place;
    const beside = (link, text) => (link ? h("a", { href: link.href }, text) : null);
    line.replaceChildren(
      h("span", { class: "sl-guide-line-course" }, `${answer.course.subject} · ${answer.course.className.toUpperCase()}`),
      h("span", { class: "sl-guide-line-lesson" }, h("b", { class: "sl-guide-line-today" }, `${t("app.guide.today")}, `), `${format.weekdayDay(lesson.date)}, ${t("exam.plan.periodN", { period: lesson.period })}`),
      ...[
        beside(before, before && t("app.guide.before", { name: nameOf(before) })),
        beside(after, after && t("app.guide.after", { name: nameOf(after) })),
      ].filter(Boolean)
    );
    return undefined;
  }

  function drawPager() {
    if (!pager) return;
    const place = answer.page?.lesson ? answer.page : null;
    if (place === null) {
      pager.replaceChildren(...folderPager.children);
      pager.hidden = folderPager.hidden;
      return;
    }
    const link = (to, side, caption) =>
      to
        ? h("a", { class: `sl-pager-${side}`, rel: side === "before" ? "prev" : "next", href: to.href }, h("small", {}, caption), h("span", { class: "sl-pager-page" }, to.number ? h("span", { class: "sl-pager-number" }, to.number) : null, h("span", { class: "sl-pager-name" }, to.name), chip(to.pageKind)))
        : null;
    const { before, after } = place;
    const links = [
      link(before, "before", before && t("app.pager.beforeInLog", { date: format.weekdayDay(before.date) })),
      link(after, "after", after && t("app.pager.afterInLog", { date: format.weekdayDay(after.date) })),
    ].filter(Boolean);
    pager.replaceChildren(...links);
    pager.hidden = links.length === 0;
  }

  // ------------------------------------------------------------ the course

  /** Shows the course of `next`; with `opened` in the tab of the open page, else of the current lesson, else the first. */
  function show(next, opened) {
    stop();
    answer = next;
    clock = schoolClock(next.now);
    lessons = [];
    for (const lesson of next.tabs.flatMap((tab) => tab.pages).flatMap((each) => each.lessons)) if (!lessons.some((each) => sameLesson(each, lesson))) lessons.push(lesson);
    lessons.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
    shown = [];
    view.removeAttribute("aria-busy");
    head.dataset.course = String(next.course.id);
    head.querySelector(".sl-guide-subject").textContent = next.course.subject;
    head.querySelector(".sl-guide-class").textContent = next.course.className.toUpperCase();
    if (courses) {
      head.setAttribute("aria-label", t("app.guide.course", { course: courseName(next.course) }));
      for (const option of courses.children) option.setAttribute("aria-selected", String(option.dataset.course === head.dataset.course));
    }
    const tab = next.tabs[next.page?.tab ?? -1];
    setColours({ family: next.course.family, material: next.tabs.length > 0, tone: tab ? toneOf(tab) : null });
    drawLine();
    drawPager();
    drawTabs();
    drawPlace();
    markTree();
    if (opened && next.tabs.length > 0) open(next.page?.tab ?? next.current ?? 0);
    else setView("tree");
    mark(clock.current());
    // The line below the top bar follows the day also where the course has no material.
    stop = followClock(clock, () => lessons, mark);
  }

  let generation = 0;
  // The reader may have gone to the tree while the answer was on its way.
  show(first, sidebar.dataset.view === "material");
  // A tab that slept shows the time it wakes up in.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") mark(clock.current());
  });

  return {
    reveal,
    async choose(course) {
      const own = ++generation;
      try {
        const next = await asked(course);
        if (own !== generation) return false;
        show(next, sidebar.dataset.material === "open");
        return true;
      } catch (error) {
        console.warn("[guide] The course's lesson log could not be loaded:", error);
        return false;
      }
    },
  };
}
