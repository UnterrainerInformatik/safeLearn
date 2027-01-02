/**
 * The module's bar (`exam-navigation`): a path of school year, class, course
 * and semester, from left to right, on every teacher page of the module, each
 * position a list of its choices, and at its right end the tabs to the
 * gradebook, the exams and the questions, followed by two lists drawn like
 * tabs: Planning (curriculum, lesson plan, lesson log) and Misc (seating plan
 * as a popup, calendar, photo import) (planning-names-and-tabs D1, D2).
 *
 * Names: the reader sees "Lesson plan" for what the code and the routes call
 * the forecast (`/exam/forecasts/:id`), and "Lesson log" for what
 * they call a course's plan (`/exam/courses/:id/plan`).
 *
 * Built here, in the page shell, from the database - synchronously, like
 * every other module read - so it is part of the page as it is first shown and
 * costs no request of its own (design.md, D7). It is only ever built inside a
 * `teacherPage` route, so a student, or a teacher in student view, never
 * receives it. `client/bar.js` opens the lists, turns a choice into
 * navigation and opens the creation dialogs.
 */

import { currentYear, getClass, gradeOfClass, getCourse, getYear, listClasses, listCourses, listYears, programmeOfClass, visibleRecord } from "./classes.js";
import { listProgrammes } from "./programmes.js";
import { semesterToday } from "./gradebook.js";
import { semesters } from "./grading.js";
import { embedPlaceholder, wrapInPage } from "../obsidian.js";
import { i18nOf } from "../i18n/server.js";
import { actsAsAdmin, classScope, holdsStudentImages } from "./gate.js";

function semesterLabels(t) {
  return { ws: t("exam.bar.winterSemester"), ss: t("exam.bar.wholeYear") };
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * What the bar shows for a page that names `context` - any of `yearId`,
 * `classId`, `courseId` and `semester`. A position names what is given or
 * follows from the positions to its right (a course's class and year); the
 * current school year is chosen when nothing else is. Positions to the right
 * of what the page names stay empty.
 *
 * `scope` is the request's (`classScope`): the class position offers only the
 * classes it sees, and a page naming a class or a course outside it is not
 * found, as one naming a record there is none of (`class-teachers`).
 */
export function barState(db, { yearId = null, classId = null, courseId = null, semester = null } = {}, scope = null) {
  const course = courseId === null ? null : getCourse(db, visibleRecord(db, scope, "course", courseId));
  const klass = course ? getClass(db, course.classId) : classId === null ? null : getClass(db, visibleRecord(db, scope, "class", classId));
  const years = listYears(db);
  const year = klass ? klass.year : yearId !== null ? getYear(db, yearId) : (currentYear(db) ?? years.at(-1) ?? null);
  return {
    years,
    year,
    classes: year ? listClasses(db, year.id, scope) : [],
    klass,
    courses: klass ? listCourses(db, klass.id) : [],
    course,
    semester: course && semester !== null && semesters.includes(semester) ? semester : null,
  };
}

/** The `data-keep-*` attributes of a choice: what of the positions to its right it keeps. */
function keptAttributes(keep = {}) {
  return Object.entries(keep)
    .filter(([, id]) => id !== null && id !== undefined)
    .map(([key, id]) => ` data-keep-${key}="${escapeHtml(id)}"`)
    .join("");
}

const sameName = (a, b) => a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;

/**
 * What a choice of class `classId` keeps of the positions to its right: the
 * course of the same subject as the one chosen now, if the class has one.
 */
function keptInClass(db, classId, course) {
  if (!course) return {};
  const match = listCourses(db, classId).find((candidate) => sameName(candidate.subject, course.subject));
  return { course: match?.id ?? null };
}

/**
 * What a choice of year `yearId` keeps: the class of the same name as the one
 * chosen now and, in it, the course of the same subject.
 */
function keptInYear(db, yearId, klass, course, scope) {
  if (!klass) return {};
  const match = listClasses(db, yearId, scope).find((candidate) => sameName(candidate.name, klass.name));
  return match ? { class: match.id, ...keptInClass(db, match.id, course) } : {};
}

/**
 * One position of the path (design D1): a crumb button that opens the list
 * of its choices, the chosen one marked, and - where creating is offered - a
 * last entry that creates a new one and names where. A crumb without a value
 * names the level to choose next ("Choose a class", D3). A year's or a class's
 * choice names, as `data-keep-class` and `data-keep-course`, what of the
 * positions to its right it keeps: the class of the same name, the course of
 * the same subject. `client/bar.js` opens the list and turns a choice into
 * navigation.
 */
function position({ name, label, text, choices, chosen, create }) {
  const list = `sl-exam-bar-list-${name}`;
  const options = choices.map((choice) => {
    const selected = choice.value === chosen;
    return `<li role="option" id="sl-exam-bar-${name}-${escapeHtml(choice.value)}" data-value="${escapeHtml(choice.value)}" aria-selected="${selected}"${keptAttributes(choice.keep)}>${escapeHtml(choice.label)}</li>`;
  });
  if (create) {
    options.push(`<li role="option" id="sl-exam-bar-${name}-new" class="sl-exam-bar-new" data-create="${name}" aria-selected="false">${escapeHtml(create)}</li>`);
  }
  const next = chosen === null;
  return `<li class="sl-exam-bar-position${next ? " sl-exam-bar-next" : ""}" data-position="${name}">
      <button type="button" class="sl-exam-bar-crumb" data-position="${name}" aria-haspopup="listbox" aria-expanded="false" aria-controls="${list}"
        aria-label="${escapeHtml(next ? text : `${label}: ${text}`)}">${escapeHtml(text)}</button>
      <ul role="listbox" id="${list}" class="sl-exam-bar-list" aria-label="${escapeHtml(label)}" tabindex="-1" hidden>${options.join("")}</ul>
    </li>`;
}

/**
 * The query that keeps what the bar has chosen when one of its tabs leads
 * to another page: the rightmost position with a value names the others.
 */
function contextQuery({ year, klass, course }) {
  if (course) return `?course=${course.id}`;
  if (klass) return `?class=${klass.id}`;
  if (year) return `?year=${year.id}`;
  return "";
}

/** A tab at the bar's right end, marked while its page is the one shown (design D4). */
function tab({ name, label, href, current }) {
  return `<a class="sl-exam-bar-page" data-page="${name}" href="${escapeHtml(href)}"${current === name ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a>`;
}

/**
 * One of the bar's lists drawn like a tab (planning-names-and-tabs D1): a
 * button that opens a listbox as a position's crumb does, so `client/bar.js`
 * opens, walks and closes it the same way. An entry carries its target in
 * `data-href`, or `data-seating` for the seating plan's popup. The entry of
 * the page shown is selected and the button marked as the current page.
 * Without entries nothing is drawn.
 */
function menu({ name, label, entries, current }) {
  if (entries.length === 0) return "";
  const list = `sl-exam-bar-list-${name}`;
  const marked = entries.some((entry) => entry.pages?.includes(current));
  const options = entries.map((entry) => {
    const selected = Boolean(entry.pages?.includes(current));
    const target = entry.href ? ` data-href="${escapeHtml(entry.href)}"` : ` data-seating="${escapeHtml(entry.seating)}"`;
    return `<li role="option" id="sl-exam-bar-${name}-${entry.name}" data-entry="${entry.name}"${target} aria-selected="${selected}">${escapeHtml(entry.label)}</li>`;
  });
  return `<div class="sl-exam-bar-position sl-exam-bar-menu" data-position="${name}">
      <button type="button" class="sl-exam-bar-crumb sl-exam-bar-page" data-position="${name}" data-page="${name}" aria-haspopup="listbox" aria-expanded="false" aria-controls="${list}"${marked ? ' aria-current="page"' : ""}>${escapeHtml(label)}</button>
      <ul role="listbox" id="${list}" class="sl-exam-bar-list" aria-label="${escapeHtml(label)}" tabindex="-1" hidden>${options.join("")}</ul>
    </div>`;
}

/**
 * The school's periods per instance, keyed by its database: the Lesson log
 * is only offered where the course's plan has periods (`lesson-plan`).
 * Set by the module's router (`exam/index.js`).
 */
const barSettings = new WeakMap();

export function configureBar(db, { periods = [] } = {}) {
  barSettings.set(db, { periods });
}

function hasPeriods(db) {
  return (barSettings.get(db)?.periods ?? []).length > 0;
}

/**
 * The entries of the Planning list (planning-names-and-tabs D2): the course's
 * curriculum, the lesson plan it chose (left out while it chose none,
 * several-lesson-plans D5), the course's lesson log and the board of the
 * class's curriculum or of the school's standard, and Coverage of that
 * programme (`legal-competence-floor`); the list of curricula
 * where no course with a curriculum is chosen. `pages` are the `current`
 * names that mark an entry.
 */
function planningEntries(db, { year, klass, course }, t) {
  const keep = course ? `?course=${course.id}` : klass ? `?class=${klass.id}` : year ? `?year=${year.id}` : "";
  const curriculumId = course?.curriculumId ?? null;
  const forecastId = course?.forecast?.id ?? null;
  const grade = curriculumId && klass ? gradeOfClass(klass.name) : null;
  // The board (`class-curriculum`): the chosen class's curriculum where the class has a study programme, the school's
  // standard of the first programme otherwise; left out while the school has entered no programme.
  const first = listProgrammes(db)[0] ?? null;
  const board = klass && programmeOfClass(db, klass.name) ? `/exam/classes/${klass.id}/curriculum` : first ? `/exam/programmes/${first.id}` : null;
  // Coverage (`legal-competence-floor`): what is below the floor in the chosen class's programme, else in the first one; left out without a programme.
  const programme = (klass && programmeOfClass(db, klass.name)) || first;
  const coverage = programme ? `/exam/programmes/${programme.id}/coverage${keep}` : null;
  return [
    {
      name: "curriculum",
      label: t("exam.bar.curriculum"),
      // A course works on the grade of its class (`curriculum-grades`): its curriculum opens on that grade's page, on the first page without one.
      href: curriculumId ? `/exam/curricula/${curriculumId}${grade === null ? "" : `/grades/${grade}`}${keep}` : `/exam/curricula${keep}`,
      pages: ["curriculum"],
    },
    forecastId && { name: "lesson-plan", label: t("exam.bar.lessonPlan"), href: `/exam/forecasts/${forecastId}${keep}`, pages: ["forecast"] },
    course && hasPeriods(db) && { name: "lesson-log", label: t("exam.bar.lessonLog"), href: `/exam/courses/${course.id}/plan`, pages: ["plan"] },
    board && { name: "board", label: t("exam.bar.board"), href: board, pages: ["board"] },
    coverage && { name: "coverage", label: t("exam.bar.coverage"), href: coverage, pages: ["coverage"] },
  ].filter(Boolean);
}

/** The entries of the Misc list (D2): the class's seating plan, the year's calendar, the photo import. */
function miscEntries({ year, klass, course }, t, { photos, query }) {
  const keep = course ? `&course=${course.id}` : klass ? `&class=${klass.id}` : "";
  return [
    klass && { name: "seating", label: t("exam.bar.seating"), seating: String(klass.id) },
    year && { name: "calendar", label: t("exam.bar.calendar"), href: `/exam/calendar?year=${year.id}${keep}`, pages: ["calendar"] },
    photos && { name: "photos", label: t("exam.bar.photos"), href: `/exam/photos${query}`, pages: ["photos"] },
  ].filter(Boolean);
}

/**
 * The bar's markup for `context`, as `barState` resolves it (`exam-navigation`).
 * On its left the path, school year › class › course › semester, up to the
 * last position with a value and one crumb more that names the next level -
 * left out when its list would offer nothing (design D3). On its right the
 * tabs to the module's pages (D4). In front, for a phone, one line with the
 * path in short form and the page shown, which opens the rest (D5).
 *
 * `current` names the page shown when it is one of the tabs (`gradebook`,
 * `tests`, `pool`) or an entry of the lists (`curriculum`, `forecast`,
 * `plan`, `board`, `coverage`, `calendar`, `photos`); the choices on `pool`, `tests`, `scale` and
 * `photos` stay on that page. `page` is the page's own name, shown on the
 * phone's line when no tab or entry is current. `t`
 * speaks the reader's language. `photos` offers the photo import, to a
 * session `requirePhotoImport` lets through: a teacher holding
 * `student-images` (photo-import-without-admin D1).
 * `scope` is the request's class scope, and `admin` whether it acts as an
 * admin, the only one offered a new class (class-bound-teachers, task 5.2).
 */
export function renderBar(db, context, current, t, { photos = false, scope = null, admin = false, page = null } = {}) {
  const { years, year, classes, klass, courses, course, semester } = barState(db, context, scope);
  const shownSemester = semester ?? (course ? semesterToday(course.year) : null);
  const query = contextQuery({ year, klass, course });
  const labels = semesterLabels(t);
  const positions = [
    {
      name: "year",
      label: t("exam.bar.year"),
      text: year ? year.name : t("exam.bar.chooseYear"),
      choices: years.map((candidate) => ({
        value: String(candidate.id),
        label: candidate.current ? t("exam.bar.currentYear", { name: candidate.name }) : candidate.name,
        keep: keptInYear(db, candidate.id, klass, course, scope),
      })),
      chosen: year ? String(year.id) : null,
      create: t("exam.bar.newYear"),
    },
    year && {
      name: "class",
      label: t("exam.bar.class"),
      text: klass ? klass.name.toUpperCase() : t("exam.bar.chooseClass"),
      choices: classes.map((candidate) => ({ value: String(candidate.id), label: candidate.name.toUpperCase(), keep: keptInClass(db, candidate.id, course) })),
      chosen: klass ? String(klass.id) : null,
      // Creating a class is an admin's (class-bound-teachers).
      create: admin ? t("exam.bar.newClassIn", { year: year.name }) : null,
    },
    klass && {
      name: "course",
      label: t("exam.bar.course"),
      text: course ? course.subject : t("exam.bar.chooseCourse"),
      choices: courses.map((candidate) => ({ value: String(candidate.id), label: candidate.subject })),
      chosen: course ? String(course.id) : null,
      create: t("exam.bar.newCourseIn", { className: klass.name.toUpperCase() }),
    },
    course && {
      name: "semester",
      label: t("exam.bar.semester"),
      text: semester ? labels[semester] : t("exam.bar.chooseSemester"),
      choices: semesters.map((value) => ({ value, label: labels[value] })),
      chosen: semester,
      create: null,
    },
  ]
    .filter(Boolean)
    // Positions after the first one without a value are not shown, nor is that one when it offers nothing.
    .filter((entry, index, all) => all.slice(0, index).every((left) => left.chosen !== null))
    .filter((entry) => entry.chosen !== null || entry.choices.length > 0 || entry.create);
  const path = positions
    .map((entry, index) => `${index > 0 ? '<li class="sl-exam-bar-sep" aria-hidden="true">›</li>' : ""}${position(entry)}`)
    .join("");

  const tabs = [
    course && { name: "gradebook", label: t("exam.bar.grades"), href: `/exam/courses/${course.id}/gradebook?semester=${shownSemester}` },
    { name: "tests", label: t("exam.bar.tests"), href: `/exam/tests${query}` },
    { name: "pool", label: t("exam.bar.pool"), href: `/exam/pool${query}` },
  ].filter(Boolean);
  const planning = planningEntries(db, { year, klass, course }, t);
  const misc = miscEntries({ year, klass, course }, t, { photos, query });
  const tabMarkup = [
    ...tabs.map((entry) => tab({ ...entry, current })),
    menu({ name: "planning", label: t("exam.bar.planning"), entries: planning, current }),
    menu({ name: "misc", label: t("exam.bar.misc"), entries: misc, current }),
  ].join("");

  // The phone's line: class · course · semester in short form, or the year alone, and the page shown.
  const shortSemester = { ws: t("exam.bar.winterShort"), ss: t("exam.bar.wholeYearShort") };
  const summary = [klass?.name.toUpperCase(), course?.subject, semester ? shortSemester[semester] : null].filter(Boolean).join(" · ") || year?.name || "";
  const currentTab = tabs.find((entry) => entry.name === current) ?? [...planning, ...misc].find((entry) => entry.pages?.includes(current));
  const summaryPage = currentTab?.label ?? page ?? "";
  return `<nav class="sl-exam-bar" aria-label="${escapeHtml(t("app.topbar.examModule"))}"
      data-year="${year?.id ?? ""}" data-class="${klass?.id ?? ""}" data-course="${course?.id ?? ""}" data-semester="${semester ?? ""}" data-current="${current ?? ""}">
    <button type="button" class="sl-exam-bar-summary" aria-expanded="false" aria-controls="sl-exam-bar-body"
      aria-label="${escapeHtml(t("exam.bar.summaryLabel", { path: [summary, summaryPage].filter(Boolean).join(" – ") }))}"><span class="sl-exam-bar-summary-path">${escapeHtml(summary)}</span>${summaryPage ? `<span class="sl-exam-bar-summary-page">${escapeHtml(summaryPage)}</span>` : ""}</button>
    <div class="sl-exam-bar-body" id="sl-exam-bar-body">
      <ol class="sl-exam-bar-path">${path}</ol>
      <div class="sl-exam-bar-pages">${tabMarkup}</div>
    </div>
  </nav>`;
}

/**
 * The record a page is about, as the bar has it chosen: class and course
 * ("4AHIF WMC"), the class alone ("4AHIF"), or null. The browser's title
 * names it first (design D6).
 */
export function barRecord(db, context, scope) {
  const { klass, course } = barState(db, context, scope);
  if (!klass) return null;
  return course ? `${klass.name.toUpperCase()} ${course.subject}` : klass.name.toUpperCase();
}

/** The top bar's path to a teacher's page of the module: its start page. */
export const moduleCrumbs = (t) => [{ label: t("app.topbar.examModule"), href: "/exam/" }];

/** The top bar's path to a student's page of the module: their overview. */
export const myCrumbs = (t) => [{ label: t("exam.my.title"), href: "/exam/my" }];

/**
 * A teacher page of the module: the bar for `context`, the heading and one
 * element, in the instance's frame at the whole width, with the corpus's
 * sidebar folded (page-navigation, design D7). Only for routes behind
 * `teacherPage`. `current` marks the bar's tab of this page, if it has one.
 * `title` is the page's own name ("Gradebook"), or a function of the reader's
 * `t` returning it: the heading names the page only, and the browser's title
 * puts the record the bar has chosen before it ("4AHIF WMC – Gradebook",
 * design D6).
 */
export async function teacherShell({ db, startPage, req, title, context, kind, params, current = null }) {
  const { t } = await i18nOf(req);
  const heading = typeof title === "function" ? title(t) : title;
  // The shell is a teacher's already (`teacherPage`), so the role alone decides about the photo import.
  const [images, admin, scope] = await Promise.all([holdsStudentImages(req), actsAsAdmin(req), classScope(db, req)]);
  const record = barRecord(db, context, scope);
  const body = `
    ${renderBar(db, context, current, t, { photos: images, scope, admin, page: heading })}
    <h1>${escapeHtml(heading)}</h1>
    ${embedPlaceholder(kind, params, t("app.embed.loading"))}`;
  // The module's own start page needs no way to itself.
  const atHome = req.path === "/";
  return wrapInPage(body, startPage(), req, { title: record ? `${record} – ${heading}` : heading, wide: true, sidebarFolded: true, crumbs: atHome ? [] : moduleCrumbs(t) });
}

/**
 * The bar's context named by a page's query - `course`, `class` or `year`, an
 * id each - for the pages the bar's buttons open. An id that is not one names
 * nothing; a record there is none of, or one outside the request's scope, is
 * refused by `barState`.
 */
export function contextFromQuery(query) {
  const id = (value) => (typeof value === "string" && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null);
  return { yearId: id(query.year), classId: id(query.class), courseId: id(query.course) };
}
