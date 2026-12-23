/**
 * The lesson log view of the reader's sidebar (`reader-lesson-guide`): the
 * lessons of one course by their weeks, the line below the top bar that says
 * where the open page stands in them, and the lesson log's pages before and
 * after at the page's end. The page script loads it after the page is shown;
 * a rejection of `startGuide` leaves the reader with the tree.
 *
 * It stands on every page of the reader, so it brings nothing of the module's
 * frame along. Built with `textContent` throughout: names are written by people.
 */

import { entryName } from "./calendar-names.js";
import { guideRows } from "./guide-rows.js";
import { loadI18n } from "./i18n.js";
import { followClock, hasEnded, lessonState, mondayOf, nextLesson, schoolClock } from "./lesson-time.js";

/** How far back "Earlier weeks" goes at a time. */
const earlierDays = 28;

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

/**
 * Fills `pane`, `line` and `pager` for `page`, the corpus path of the open
 * page or null. `choose` is the page script's change of course. Resolves to
 * `{ choose }`, which shows another course and answers whether it did.
 */
export async function startGuide({ pane, line, pager, page, choose }) {
  const holder = pane.querySelector(".sl-guide-weeks");
  const scroller = pane.querySelector(".sl-guide-scroll");
  // What the server rendered: the folder's pages, for a page the chosen course does not name.
  const folderPager = pager ? { children: [...pager.children], hidden: pager.hidden } : null;
  const asked = (course) => ask({ course, ...(page === null ? {} : { page }) });
  const [{ t, format }, first] = await Promise.all([loadI18n(), asked(pane.dataset.course)]);

  let answer;
  let weeks;
  let clock;
  /** The rows shown that are lessons, each with its element. */
  let marked = [];
  let stop = () => {};

  // ------------------------------------------------------------- the view

  const periodText = ([from, to]) => (from === to ? t("exam.plan.periodN", { period: from }) : t("exam.calendar.periodRange", { from, to }));

  function taskText({ role, kind, name }) {
    if (role === "sitting") return t("app.guide.test", { name });
    if (role === "running") return t("app.guide.projectRunning", { name });
    if (kind === "project") return role === "due" ? t("app.guide.projectDue", { name }) : t("app.guide.projectHandout", { name });
    return role === "due" ? t("app.guide.homeworkDue", { name }) : t("app.guide.homeworkHandout", { name });
  }

  const quiet = (text, href = null) => h("div", { class: "sl-guide-quiet" }, href ? h("a", { href }, text) : text);

  function entryRow(entry) {
    const name = entry.kind === "planned" ? t("app.guide.planned", { name: entry.name }) : entry.name;
    const open = entry.href !== null && entry.href !== undefined && page !== null && decodeURIComponent(entry.href) === `/md/${page}`;
    const parts = [entry.number ? h("span", { class: "sl-guide-number" }, entry.number) : null, h("span", { class: "sl-guide-name" }, name), chip(entry.pageKind)];
    const className = `sl-guide-entry${entry.expected ? " is-expected" : ""}`;
    return [
      entry.href ? h("a", { class: className, href: entry.href, "aria-current": open ? "page" : null }, parts) : h("span", { class: className }, parts),
      entry.continuedFrom ? quiet(t("exam.plan.continuedFrom", { text: entry.continuedFrom })) : null,
      entry.reachedTo ? quiet(t("exam.plan.upTo", { text: entry.reachedTo })) : null,
      entry.note ? quiet(entry.note) : null,
    ];
  }

  function lessonRow(row) {
    const state = h("div", { class: "sl-guide-state", hidden: true }, h("span", { class: "sl-guide-today" }, t("app.guide.today")), ` ${periodText(row.periods)}`);
    const over = h("span", { class: "sl-guide-read-out", hidden: true }, ` ${t("exam.plan.over")}`);
    const element = h(
      "li",
      { class: "sl-guide-lesson", "data-date": row.date, "data-period": String(row.period) },
      h("span", { class: "sl-guide-date" }, format.weekdayDay(row.date), over),
      h(
        "div",
        { class: "sl-guide-body" },
        state,
        row.entries.length === 0 && row.tasks.length === 0 ? quiet(t("exam.plan.nothingPlanned")) : row.entries.map(entryRow),
        row.tasks.map((task) => quiet(taskText(task), task.href))
      )
    );
    marked.push({ row, element, state, over });
    return element;
  }

  function offRow(row) {
    const dates = row.from === row.to ? format.weekdayDay(row.from) : `${format.dayMonth(row.from)} – ${format.dayMonth(row.to)}`;
    return h("li", { class: "sl-guide-lesson is-off", "data-date": row.from }, h("span", { class: "sl-guide-date" }, dates), h("div", { class: "sl-guide-body" }, row.reason ? entryName(row.reason, t) : t("exam.plan.cancelled")));
  }

  function weekName({ start, number }, today) {
    const monday = mondayOf(today);
    if (start === monday) return t("exam.plan.thisWeek");
    if (start === addDays(monday, -7)) return t("app.guide.lastWeek");
    if (start === addDays(monday, 7)) return t("app.guide.nextWeek");
    return t("exam.plan.weekNumber", { number });
  }

  function otherCourse() {
    const other = answer.page?.other;
    if (!other) return null;
    const course = courseName(other);
    return h("div", { class: "sl-guide-other" }, h("span", {}, t("app.guide.otherCourse", { course })), h("button", { type: "button", class: "sl-button", onClick: () => choose(other.id) }, t("app.guide.changeTo", { course })));
  }

  function draw() {
    const { date } = clock.current();
    marked = [];
    const drawn = guideRows(weeks).map((week) =>
      h("section", { class: "sl-guide-week", "data-week": week.start }, h("h3", { class: "sl-guide-week-name", tabindex: "-1" }, weekName(week, date)), h("ol", {}, week.rows.map((row) => (row.kind === "off" ? offRow(row) : lessonRow(row)))))
    );
    holder.replaceChildren(
      ...[
        otherCourse(),
        answer.earlier ? h("button", { type: "button", class: "sl-guide-earlier", onClick: showEarlier }, t("app.guide.earlier")) : null,
        ...(drawn.length > 0 ? drawn : [quiet(t("app.guide.noLessons"))]),
      ].filter(Boolean)
    );
    holder.removeAttribute("aria-busy");
    mark(clock.current());
  }

  /** What is over and what is today's, by the school's clock; a new day names the weeks anew. */
  let drawnOn = null;
  function mark(now) {
    if (drawnOn !== now.date) {
      const first = drawnOn === null;
      drawnOn = now.date;
      if (!first) return draw();
    }
    const lessons = marked.map(({ row }) => row);
    const current = lessons.find((row) => lessonState(row, now) === "now") ?? nextLesson(lessons, now);
    for (const { row, element, state, over } of marked) {
      const today = row === current && row.date === now.date;
      const ended = hasEnded(row, now);
      element.classList.toggle("is-today", today);
      element.classList.toggle("is-over", ended);
      state.hidden = !today;
      over.hidden = !ended;
    }
    const word = line?.querySelector(".sl-guide-line-today");
    if (word) word.hidden = answer.page.lesson.date !== now.date;
    return undefined;
  }

  async function showEarlier(event) {
    const button = event.currentTarget;
    const shown = answer;
    button.disabled = true;
    try {
      let { from } = shown;
      let more;
      // A month without a lesson, as in summer, is passed over.
      do {
        const to = addDays(from, -1);
        from = addDays(from, -earlierDays);
        more = await ask({ course: shown.course.id, from, to });
      } while (more.weeks.length === 0 && more.earlier);
      if (answer !== shown) return;
      const below = scroller.scrollHeight - scroller.scrollTop;
      weeks = [...more.weeks, ...weeks];
      answer = { ...shown, from, earlier: more.earlier };
      draw();
      scroller.scrollTop = scroller.scrollHeight - below;
      (holder.querySelector(".sl-guide-earlier") ?? holder.querySelector(".sl-guide-week-name"))?.focus({ preventScroll: true });
    } catch (error) {
      console.warn("[guide] The earlier weeks could not be loaded:", error);
      button.disabled = false;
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
      h("span", { class: "sl-guide-line-lesson" }, h("b", { class: "sl-guide-line-today" }, `${t("app.guide.today")}, `), `${format.weekdayDay(lesson.date)}, ${periodText([lesson.period, lesson.period])}`),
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

  function show(next) {
    stop();
    answer = next;
    ({ weeks } = next);
    clock = schoolClock(next.now);
    drawnOn = null;
    pane.dataset.course = String(next.course.id);
    pane.querySelector(".sl-guide-subject").textContent = next.course.subject;
    pane.querySelector(".sl-guide-class").textContent = next.course.className.toUpperCase();
    const choice = pane.querySelector("select");
    if (choice) choice.value = String(next.course.id);
    drawLine();
    drawPager();
    draw();
    // The open page's lesson, or today's, where the weeks are longer than the pane.
    const row = holder.querySelector('[aria-current="page"]')?.closest(".sl-guide-lesson") ?? holder.querySelector(".is-today");
    const box = row?.getBoundingClientRect();
    const frame = scroller.getBoundingClientRect();
    if (box && (box.top < frame.top || box.bottom > frame.bottom)) scroller.scrollTop += box.top - frame.top - (frame.height - box.height) / 2;
    stop = followClock(clock, () => marked.map(({ row: lesson }) => lesson), mark);
  }

  let generation = 0;
  show(first);
  // A tab that slept shows the time it wakes up in.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") mark(clock.current());
  });

  return {
    async choose(course) {
      const own = ++generation;
      try {
        const next = await asked(course);
        if (own !== generation) return false;
        show(next);
        return true;
      } catch (error) {
        console.warn("[guide] The course's lesson log could not be loaded:", error);
        const choice = pane.querySelector("select");
        if (choice && own === generation) choice.value = String(answer.course.id);
        return false;
      }
    },
  };
}
