/**
 * The elements of classes and courses (`class-roster`), all for teachers:
 *
 * - `classes-home`: the classes of one school year, the one the bar chose
 * - `year-new`: a new school year (in the bar's dialog)
 * - `class-new`: a new class, its roster ticked from the directory's checklist
 *   (in the bar's dialog)
 * - `class`: one class's teachers, its roster during the year, and its courses
 * - `course-new`: a new course of a class (in the bar's dialog)
 * - `course`: one course's language and config sheet
 *
 * Every change goes through the API, which decides again on the server; these
 * elements only draw what it answers. What only an admin may do - creating,
 * renaming and deleting a class, the year change's class step, the class's
 * teachers (`class-teachers`) - is offered only while `/me` says admin.
 */

import { button, confirmButton, countedAsSaving, dangerButton, defineExamElement, ExamApiError, ExamElement, examApi, examMe, focusField, formField, format, h, helpSection, helpToggle, linkButton, markRows, menu, readOnlyFor, popover, refusal, saveOnChange, saveStatus, stickyColumns, t, undoableButton, undoNotice } from "./frame.js";
import { barQuery, openCreatorOf } from "./bar.js";
import { bindingSection, rosterSyncState, studentSyncState } from "./submission.js";
import { viennaLocal } from "./periods.js";
import { icon } from "./icons.js";
import { pickHandout } from "./handout-picker.js";
import { brickOf, pageLine } from "./curriculum.js";
import { askReachedUpTo, heldToggle, homeworkNotices, plannedWorkBrick, reachLines, runningLines, taskParts, taskWords } from "./held-controls.js";
import { seatingButton } from "./seating.js";
import { eventLine } from "./event-line.js";
import "./date-input.js";

export const categoryLabels = {
  onlineTests: t("exam.categories.onlineTests"),
  manualTests: t("exam.categories.manualTests"),
  shortTests: t("exam.categories.shortTests"),
  presentations: t("exam.categories.presentations"),
  projects: t("exam.categories.projects"),
  participation: t("exam.categories.participation"),
  homework: t("exam.categories.homework"),
};

const languageLabels = { de: t("exam.classes.languageGerman"), en: t("exam.classes.languageEnglish") };

/** A class name as people write it: `5ahif` → `5AHIF`. */
export function displayClass(name) {
  return name.toUpperCase();
}

/** A person's name for a list, family name first; the username where none is known. */
export function displayPerson(person) {
  const name = [person.familyName, person.givenName].filter(Boolean).join(" ");
  return name || person.username;
}

/** Text as the teacher filter compares it: lowercase, accents taken off (`ö` → `o`). */
function folded(text) {
  return String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Whether `person` matches what was typed into a teacher filter
 * (teacher-search-and-class-switch D1): every whitespace-separated piece of
 * `query` is a substring of their family name, given name or username, case
 * and accents aside, in any order. An empty query matches everyone.
 */
export function matchesPerson(person, query) {
  const haystack = folded([person.familyName, person.givenName, person.username].filter(Boolean).join(" "));
  return folded(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((piece) => haystack.includes(piece));
}

/**
 * A search field that narrows a list of teachers as the admin types (D2):
 * `rows` are `{ person, element }`, each element shown or hidden by `hidden`,
 * never rebuilt, so a ticked box stays ticked while hidden. `showEmpty`
 * false keeps every row hidden until something is typed. `value` is typed
 * in from the start; `onInput` runs after each narrowing with what is typed.
 * Answers the field and the "no teacher matches" line.
 */
function teacherFilter(rows, { showEmpty = true, value = "", onInput = null } = {}) {
  const input = h("input", {
    type: "search",
    class: "sl-exam-teacher-filter",
    placeholder: t("exam.classes.teacherFilterPlaceholder"),
    "aria-label": t("exam.classes.teacherFilterLabel"),
    autocomplete: "off",
  });
  input.value = value;
  const none = h("p", { class: "sl-exam-quiet sl-exam-teacher-none", hidden: true }, t("exam.classes.teacherFilterNone"));
  const refresh = () => {
    const query = input.value.trim();
    let shown = 0;
    for (const { person, element } of rows) {
      const show = (query !== "" || showEmpty) && matchesPerson(person, query);
      element.hidden = !show;
      if (show) shown++;
    }
    none.hidden = !(query !== "" && shown === 0);
    onInput?.(query);
  };
  input.addEventListener("input", refresh);
  refresh();
  return { input, none };
}

/**
 * What marks a course's Matura candidate (`exam-participant-role`): the class
 * that colours the cell or the name, and `text` on hover. `candidateNote`
 * says the same to assistive technology, so the colour is never the only
 * carrier.
 */
export function candidateMark(text = t("exam.participant.candidate")) {
  return { class: "sl-exam-participant", title: text };
}

export function candidateNote(text = t("exam.participant.candidate")) {
  return h("span", { class: "sl-exam-visually-hidden" }, ` (${text})`);
}

/** A person's name as `displayPerson` writes it, coloured and labelled when they are a candidate. */
export function personName(person, candidate = person?.examParticipant === true) {
  return candidate ? h("span", candidateMark(), displayPerson(person), candidateNote()) : displayPerson(person);
}

/** The initials of a person's family and given name, family first as the lists write them; from the username without names. */
export function personInitials(person) {
  const first = (value) => (typeof value === "string" ? [...value.trim()][0] ?? "" : "");
  const initials = `${first(person.familyName)}${first(person.givenName)}`;
  return (initials || (person.username ?? "").slice(0, 2)).toUpperCase();
}

/**
 * The person's photo, or their initials in the same place and size
 * (`student-photos`, design D3). `person.photo` is the version the payload
 * carries for a session holding `student-images`; without it the initials
 * stand there. The image's `alt` is empty, because the name stands right
 * beside it; hovering or focusing the wrapper shows it at its stored size
 * (`enlargePhotos`).
 */
export function personBadge(person) {
  if (typeof person?.photo === "string" && person.photo.length > 0) {
    enlargePhotos();
    return h(
      "span",
      { class: "sl-exam-person-photo", tabindex: "0" },
      h("img", {
        src: `/exam/photos/${encodeURIComponent(person.username)}?v=${encodeURIComponent(person.photo)}`,
        alt: "",
        loading: "lazy",
        decoding: "async",
      })
    );
  }
  // Drawn by CSS from the attribute, so a row's text stays the name alone.
  return h("span", { class: "sl-exam-person-initials", "aria-hidden": "true", "data-initials": personInitials(person ?? {}) });
}

let photoLayer = null;

/**
 * Shows a hovered or focused photo at its stored size, beside its box
 * (`student-photos`, design D3). The enlarged image is one element of its
 * own at the end of the content, placed by the box's position in the
 * viewport and kept inside it. A layer inside the row cannot do this: the
 * sheet's sticky name cells each form a stacking context, so the next row
 * paints over it, and Chrome places a `position: fixed` image without insets
 * at its static position in document coordinates, so it drifts down by
 * however far the page is scrolled. Installed once, on the first photo.
 */
function enlargePhotos() {
  if (photoLayer !== null || typeof document === "undefined") return;
  photoLayer = { image: null, box: null };
  const gap = 6;
  const hide = () => {
    photoLayer.box = null;
    photoLayer.image?.remove();
  };
  const place = () => {
    const { box, image } = photoLayer;
    if (box === null || image === null) return;
    if (!box.isConnected) return hide();
    const anchor = box.getBoundingClientRect();
    const width = image.offsetWidth;
    const height = image.offsetHeight;
    let left = anchor.right + gap;
    if (left + width > window.innerWidth - gap) left = Math.max(gap, anchor.left - gap - width);
    const top = Math.min(Math.max(gap, anchor.top), Math.max(gap, window.innerHeight - gap - height));
    image.style.left = `${Math.round(left)}px`;
    image.style.top = `${Math.round(top)}px`;
  };
  const show = (box) => {
    const source = box.querySelector("img");
    if (source === null) return;
    photoLayer.box = box;
    // A modal dialog lies in the top layer: the image goes inside it, or the dialog would cover it.
    const host = box.closest("dialog") ?? box.closest("#markdown-content") ?? document.body;
    photoLayer.image ??= Object.assign(document.createElement("img"), { className: "sl-exam-photo-enlarged", alt: "" });
    const image = photoLayer.image;
    image.onload = place;
    if (image.src !== source.src) image.src = source.src;
    if (image.parentNode !== host) host.append(image);
    place();
  };
  const boxOf = (event) => (event.target instanceof Element ? event.target.closest(".sl-exam-person-photo") : null);
  document.addEventListener("pointerover", (event) => {
    const box = boxOf(event);
    if (box !== null && box !== photoLayer.box) show(box);
  });
  document.addEventListener("pointerout", (event) => {
    const box = boxOf(event);
    if (box !== null && !box.contains(event.relatedTarget) && document.activeElement !== box) hide();
  });
  document.addEventListener("focusin", (event) => {
    const box = boxOf(event);
    if (box !== null && box.matches(":focus-visible")) show(box);
  });
  document.addEventListener("focusout", (event) => {
    if (boxOf(event) === photoLayer.box) hide();
  });
  window.addEventListener("scroll", place, { capture: true, passive: true });
  window.addEventListener("resize", place, { passive: true });
}

/**
 * A person in a list: the photo or initials, then the name as `personName`
 * writes it, a Matura candidate's marking included. `name` replaces the name
 * where the place draws its own - a link, or a heading's text; `candidate`
 * false leaves the marking to the place, where its cell carries it.
 */
export function personLabel(person, { candidate = person?.examParticipant === true, name = null } = {}) {
  return h("span", { class: "sl-exam-person" }, personBadge(person), h("span", { class: "sl-exam-person-name" }, name ?? personName(person, candidate)));
}

export function displayDate(iso) {
  return iso ? format.date(iso) : "";
}

/** Why an action failed, in a sentence for the teacher. */
function reason(error) {
  return error instanceof ExamApiError && error.status < 500
    ? error.message
    : t("exam.common.tryAgain");
}

/**
 * A line under a form that says what just happened. `report(text)` or
 * `report(text, true)` for a failure; an empty text clears it.
 */
export function messageLine() {
  const line = h("p", { class: "sl-exam-message", role: "status" });
  line.report = (text, failed = false) => {
    line.textContent = text;
    line.classList.toggle("sl-embed-error", failed);
  };
  return line;
}

/**
 * Moves a creator's own create button and message line into the action row of
 * the bar's creation dialog around `element` (`bar-dialog-pinned-actions` D3):
 * buttons in front of Cancel, a message line after it. Without such a dialog
 * (an element mounted on its own) the nodes stay where they are. Nodes moved by
 * an earlier drawing of `element` leave the row first.
 */
export function intoDialogActions(element, ...nodes) {
  const row = element.closest(".sl-exam-creator")?.querySelector(".sl-exam-dialog-actions");
  if (!row) return;
  for (const node of element.movedActions ?? []) node.remove();
  element.movedActions = nodes;
  const cancel = row.querySelector(".sl-exam-dialog-cancel");
  for (const node of nodes) {
    if (node.classList.contains("sl-exam-message")) row.append(node);
    else row.insertBefore(node, cancel);
  }
}

/** Runs `action`, reports its failure on `line`, and keeps `button` disabled meanwhile. */
export async function act(button, line, action) {
  button.disabled = true;
  line.report("");
  try {
    await action();
  } catch (error) {
    line.report(reason(error), true);
  } finally {
    button.disabled = false;
  }
}

/**
 * Rename and Delete in a record's head (`exam-record-maintenance`): Rename
 * opens an inline field with Save and Cancel, Delete asks in a dialog that
 * says what goes: `danger()` is what `dangerButton` describes. A refused name
 * is told right beside the buttons. `rename(name)` and `remove()` send the
 * request, `removed()` goes where the page then belongs - a reload, so the
 * bar shows the new state too.
 */
export function recordActions({ name, label, rename, remove, removed, danger, className = "" }) {
  const line = messageLine();
  const field = h("input", { type: "text", value: name, "aria-label": label, required: true, maxlength: "80" });
  const buttons = h(
    "span",
    { class: "sl-exam-actions" },
    button({ label: t("exam.records.rename"), class: "sl-exam-record-rename", action: () => editing(true) }),
    dangerButton({
      class: "sl-exam-record-delete",
      label: t("exam.records.delete"),
      describe: danger,
      action: remove,
      done: removed,
    })
  );
  const form = h(
    "form",
    {
      class: "sl-exam-actions sl-exam-record-form",
      hidden: true,
      onSubmit: (event) => {
        event.preventDefault();
        act(form.querySelector("button[type=submit]"), line, () => rename(field.value));
      },
      onKeydown: (event) => {
        if (event.key === "Escape") editing(false);
      },
    },
    field,
    button({ label: t("exam.records.save"), kind: "primary", type: "submit" }),
    button({ label: t("exam.records.cancel"), class: "sl-exam-record-cancel", action: () => editing(false) })
  );
  const editing = (on) => {
    form.hidden = !on;
    buttons.hidden = on;
    line.report("");
    if (on) {
      field.value = name;
      field.focus();
      field.select();
    }
  };
  return h("div", { class: `sl-exam-record-actions ${className}` }, buttons, form, line);
}

/**
 * A table in its own sideways-scrolling wrapper, its rows marked on click and
 * its first column - the one naming the row - kept in place.
 */
function conventionalTable(table) {
  for (const row of table.querySelectorAll("tr")) row.firstElementChild?.setAttribute("data-sticky", "0");
  markRows(table);
  stickyColumns(table);
  return h("div", { class: "sl-exam-scroll" }, table);
}

/** What the directory's state means for the teacher, or null when it is ready. */
export function directoryNotice(state) {
  if (state === "unavailable") {
    return t("exam.classes.directoryUnavailable");
  }
  if (state === "loading") {
    return t("exam.classes.directoryLoading");
  }
  return null;
}

/** A suggestion for the school year after `years`' last one, or the one running now. */
function nextYearSuggestion(years) {
  const last = years.at(-1);
  const today = new Date();
  const first = last ? Number(last.name.slice(0, 4)) + 1 : today.getMonth() >= 6 ? today.getFullYear() : today.getFullYear() - 1;
  return {
    name: `${first}/${String((first + 1) % 100).padStart(2, "0")}`,
    startsOn: `${first}-09-01`,
    summerStartsOn: `${first + 1}-02-09`,
    endsOn: `${first + 1}-07-03`,
  };
}

/**
 * A tile of "To check off" (quick-lesson-log D3, D4): the lesson's head as in
 * the next lessons, its entries as bricks - a held toggle on each page and
 * text entry, "Reached up to ..." in its menu, a task brick only shown - and
 * "Mark all as held". Each write goes to the course's own route; then the
 * tile reads its lesson anew and redraws in place, done when no page or text
 * entry is left not held.
 */
function checkTile(lesson) {
  const course = lesson.course.id;
  const base = `/courses/${course}/plan`;
  const key = `${lesson.date}|${lesson.period}`;
  const href = `/exam/courses/${course}/plan?week=${lesson.monday}`;
  let tile = null;
  const refused = () => tile.querySelector(".sl-exam-home-check-refused");
  /** Reads the lesson anew and draws the tile in its place, the focus on `focusKey`. */
  const redraw = async (focusKey = null) => {
    const plan = await examApi(`${base}?from=${lesson.date}&to=${lesson.date}`);
    const fresh = plan.weeks.flatMap((week) => week.lessons).find((each) => each && each.date === lesson.date && each.period === lesson.period);
    if (fresh) lesson = { ...lesson, entries: fresh.entries };
    const next = draw();
    tile.replaceWith(next);
    tile = next;
    // A control that went with the redraw ("Mark all as held" once all are held) hands the focus to the first toggle.
    if (focusKey) focusField(tile.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`) ?? tile.querySelector(".sl-exam-held-toggle"));
  };
  /** Sends a write, then redraws; offers Undo when the server does. */
  const write = async (path, method, body, { focusKey = null, undoText = null } = {}) => {
    let token = null;
    try {
      await countedAsSaving(examApi(`${base}${path}`, { method, body, onUndo: (given) => (token = given) }));
    } catch (error) {
      const line = refused();
      line.textContent = refusal(error);
      line.hidden = false;
      return;
    }
    await redraw(focusKey);
    if (token) undoNotice({ text: undoText, token, onUndone: () => redraw() });
  };
  const entryLine = (entry) => {
    if (entry.kind === "task") {
      return h("li", { class: "sl-exam-plan-entry sl-exam-brick", "data-brick": "task", "data-role": entry.role }, h("div", { class: "sl-exam-plan-entry-body" }, taskWords(entry)));
    }
    // Graded work that waits is never held (assessments-from-planning D3).
    if (entry.kind === "planned") return plannedWorkBrick(entry.planned);
    const label = entry.kind === "page" ? (entry.dead ? entry.path : entry.name) : entry.text;
    // Held and taken back offer Undo, named (planning-quiet-editing D3).
    const toggle = heldToggle(entry, label, () => write(`/entries/${entry.id}/held`, "PUT", { held: !entry.held }, { focusKey: `held-${entry.id}`, undoText: entry.held ? t("exam.plan.heldTakenBack", { label }) : t("exam.plan.heldMarked", { label }) }));
    toggle.dataset.focus = `held-${entry.id}`;
    const reached = { key: "reached", label: t("exam.plan.reachedUpTo"), action: () => askReachedUpTo(label, (text) => write(`/entries/${entry.id}/continue`, "POST", { text }, { focusKey: `held-${entry.id}`, undoText: t("exam.plan.reachedNotice", { label }) })) };
    return h(
      "li",
      { class: `sl-exam-plan-entry sl-exam-brick${entry.held ? " is-held" : ""}`, "data-brick": brickOf(entry), "data-kind": entry.kind === "page" && !entry.dead ? entry.materialKind ?? null : null, "data-entry": String(entry.id) },
      toggle,
      h(
        "div",
        { class: "sl-exam-plan-entry-body" },
        entry.continued ? h("span", { class: "sl-exam-plan-continued" }, "↳ ", t("exam.plan.continued")) : null,
        entry.kind === "page" ? pageLine(entry) : h("span", { class: "sl-exam-plan-text" }, entry.text),
        entry.note ? h("span", { class: "sl-exam-plan-note" }, entry.note) : null,
        reachLines(entry)
      ),
      menu({ label: t("exam.plan.entryMenu", { label }), items: [reached], class: "sl-exam-plan-entry-menu" })
    );
  };
  const draw = () => {
    const open = lesson.entries.some((entry) => entry.kind !== "task" && !entry.held);
    return h(
      "li",
      { class: `sl-exam-home-lesson sl-exam-home-check-tile${open ? "" : " is-done"}`, "data-course": String(course), "data-key": key },
      h(
        "p",
        { class: "sl-exam-home-lesson-head" },
        h("span", { class: "sl-exam-home-when" }, `${t("exam.plan.periodN", { period: lesson.period })}, ${lesson.start}–${lesson.end}`),
        " ",
        h("a", { href, class: "sl-exam-home-lesson-link" }, `${displayClass(lesson.class.name)} · ${lesson.title}`),
        open ? null : [" ", h("span", { class: "sl-exam-home-check-done" }, "✓ ", t("exam.home.check.done"))]
      ),
      h("ul", { class: "sl-exam-plan-entries sl-exam-home-check-entries" }, lesson.entries.map(entryLine)),
      open
        ? h(
            "p",
            { class: "sl-exam-home-check-actions" },
            button({ label: t("exam.plan.markAllHeld"), class: "sl-exam-home-check-all", "data-focus": `all-${key}`, action: () => write("/held", "PUT", { date: lesson.date, period: lesson.period, held: true }, { focusKey: `all-${key}`, undoText: t("exam.plan.allHeldMarked", { where: `${displayClass(lesson.class.name)} · ${lesson.title}` }) }) })
          )
        : null,
      h("p", { class: "sl-exam-message sl-exam-home-check-refused", role: "alert", hidden: true })
    );
  };
  tile = draw();
  return tile;
}

/**
 * A course as a card (`exam-home`, `class-roster`): its title, a few quiet
 * lines of counts, and the links Gradebook and Tests, and Lesson log where
 * `lessonLog` says the course has one.
 */
function courseCard({ course, title, lines, lessonLog = false }) {
  return h(
    "article",
    { class: "sl-exam-course-card", "data-course": String(course.id) },
    h("h3", {}, h("a", { href: `/exam/courses/${course.id}` }, title)),
    h("p", { class: "sl-exam-quiet" }, lines.filter(Boolean).join(" · ")),
    h(
      "p",
      { class: "sl-exam-course-card-links" },
      linkButton({ label: t("exam.bar.grades"), href: `/exam/courses/${course.id}/gradebook`, class: "sl-exam-course-card-gradebook" }),
      " ",
      linkButton({ label: t("exam.bar.tests"), href: `/exam/tests?course=${course.id}`, class: "sl-exam-course-card-tests" }),
      // With periods, the lesson log beside them (quick-lesson-log D6).
      lessonLog ? [" ", linkButton({ label: t("exam.bar.lessonLog"), href: `/exam/courses/${course.id}/plan`, class: "sl-exam-course-card-plan" })] : null
    )
  );
}

// ------------------------------------------------------------------ the home

class ClassesHome extends ExamElement {
  async load() {
    const [{ years, current }, me] = await Promise.all([examApi("/years"), examMe()]);
    const selected = years.find((year) => String(year.id) === this.params.year) ?? current ?? years.at(-1) ?? null;
    const [classes, home] = selected ? await Promise.all([examApi(`/years/${selected.id}/classes`), examApi(`/home?year=${selected.id}`)]) : [[], null];
    // Starting the next year creates classes: an admin's (class-bound-teachers, task 3.3).
    const next = me.admin && selected && !selected.closed ? await examApi(`/years/${selected.id}/next-classes`) : null;
    const retention = selected?.current ? await examApi("/retention") : null;
    return { selected, classes, next, retention, admin: me.admin, home, username: me.username, periods: me.periods ?? [] };
  }

  /**
   * The start page (`exam-home`): what is due now and this week, the
   * teacher's own courses as cards, and below them the school year's
   * administration, folded on the current year (design D9).
   */
  render({ selected, classes, next, retention, admin, home, username, periods }) {
    if (!selected) return this.administration({ selected, classes, next, retention, admin });
    return h(
      "div",
      { class: "sl-exam sl-exam-home" },
      home?.due ? this.dueSection(home) : null,
      home?.due && periods.length > 0 ? this.checkSection() : null,
      home?.due && periods.length > 0 ? this.lessonsSection() : null,
      this.courseCards(home?.courses ?? [], periods),
      this.folded(selected, username, this.administration({ selected, classes, next, retention, admin }))
    );
  }

  /**
   * **Now and this week** (design D8): the running sittings, the ones
   * scheduled up to the end of the seventh day ahead, and per course the
   * results that are not released yet; one line when there is none.
   */
  dueSection({ running, upcoming, unreleased }) {
    const where = (entry) => `${displayClass(entry.class.name)} · ${entry.course.subject}`;
    const items = [
      ...running.map((sitting) =>
        h(
          "li",
          { class: "sl-exam-home-running", "data-sitting": String(sitting.id) },
          h("span", { class: "sl-exam-home-when sl-exam-home-live" }, t("exam.home.runningUntil", { time: format.time(sitting.endsAt) })),
          " ",
          h("a", { href: `/exam/sittings/${sitting.id}/live`, class: "sl-exam-home-test" }, sitting.test.name),
          " ",
          h("span", { class: "sl-exam-quiet" }, where(sitting)),
          sitting.offline ? null : [" ", h("span", { class: "sl-exam-home-counts" }, t("exam.home.runningCounts", { writing: sitting.writing, submitted: sitting.submitted, flagged: sitting.flagged }))],
          " ",
          h("span", { class: "sl-exam-home-links" }, linkButton({ label: t("exam.home.liveView"), href: `/exam/sittings/${sitting.id}/live`, class: "sl-exam-home-live-link" }), " ", linkButton({ label: t("exam.home.classScreen"), href: `/exam/sittings/${sitting.id}/screen`, newWindow: true }))
        )
      ),
      ...upcoming.map((sitting) =>
        h(
          "li",
          { class: "sl-exam-home-upcoming", "data-sitting": String(sitting.id) },
          h("span", { class: "sl-exam-home-when" }, `${format.weekdayDay(sitting.opensAt)} ${format.time(sitting.opensAt)}`),
          " ",
          h("a", { href: `/exam/tests/${sitting.test.id}`, class: "sl-exam-home-test" }, sitting.test.name),
          " ",
          h("span", { class: "sl-exam-quiet" }, where(sitting))
        )
      ),
      ...unreleased.map((entry) =>
        h(
          "li",
          { class: "sl-exam-home-unreleased", "data-course": String(entry.course.id) },
          h("span", { class: "sl-exam-home-when" }, where(entry)),
          " ",
          h(
            "a",
            { href: `/exam/courses/${entry.course.id}/gradebook` },
            t("exam.home.unreleased", { columns: t("exam.home.columns", { count: entry.columns }), results: t("exam.home.results", { count: entry.results }) })
          )
        )
      ),
    ];
    return h(
      "section",
      { class: "sl-exam-home-due" },
      h("h2", {}, t("exam.home.dueHeading")),
      items.length ? h("ul", { class: "sl-exam-home-due-list" }, items) : h("p", { class: "sl-exam-quiet sl-exam-home-quiet" }, t("exam.home.nothingDue"))
    );
  }

  /**
   * **To check off** (quick-lesson-log D1-D4): the teacher's started lessons
   * of the last 14 days with a page or text entry not held, latest first, by
   * day as the next lessons, each a tile on which entries are marked as held
   * and "Reached up to ..." is chosen. A tile redraws alone after a write and
   * stays where it is, checked off, until the page is loaded anew.
   */
  checkSection() {
    const heading = (count = null) => h("h2", {}, t("exam.home.check.heading"), count === null ? null : [" ", h("span", { class: "sl-exam-home-check-count" }, t("exam.home.check.count", { count }))]);
    const section = h("section", { class: "sl-exam-home-check", "aria-busy": "true" }, heading(), h("p", { class: "sl-exam-quiet" }, t("app.embed.loading")));
    (async () => {
      let answer;
      try {
        answer = (await examApi("/home/check")).lessonsToCheck;
      } catch {
        section.replaceChildren(heading(), h("p", { class: "sl-exam-message" }, t("exam.frame.loadFailed")));
        return;
      }
      section.removeAttribute("aria-busy");
      if (!answer) {
        section.remove();
        return;
      }
      const days = new Map();
      for (const lesson of answer.lessons) {
        if (!days.has(lesson.date)) days.set(lesson.date, []);
        days.get(lesson.date).push(lesson);
      }
      const lines = [];
      if (answer.lessons.length === 0) lines.push(h("p", { class: "sl-exam-quiet sl-exam-home-check-nothing" }, t("exam.home.check.nothing")));
      if (answer.older > 0) lines.push(h("p", { class: "sl-exam-quiet sl-exam-home-check-older" }, t("exam.home.check.older", { count: answer.older })));
      section.replaceChildren(
        heading(answer.lessons.length),
        ...lines,
        ...[...days].map(([date, lessons]) =>
          h("div", { class: "sl-exam-home-day", "data-date": date }, h("h3", {}, format.longDate(date)), h("ul", { class: "sl-exam-home-lesson-list" }, lessons.map((lesson) => checkTile(lesson))))
        )
      );
    })();
    return section;
  }

  /**
   * **Your next lessons** (`exam-home`, lesson-forecast design D6): the
   * teacher's lessons of the next seven days that take place, by day, with
   * what is planned in them and the warning about an unprepared one; read
   * after the rest of the page. The heading counts the unprepared lessons.
   */
  lessonsSection() {
    const section = h("section", { class: "sl-exam-home-lessons", "aria-busy": "true" }, h("h2", {}, t("exam.home.lessonsHeading")), h("p", { class: "sl-exam-quiet" }, t("app.embed.loading")));
    const draw = async () => {
      let answer;
      try {
        answer = (await examApi("/home/lessons")).lessonsAhead;
      } catch {
        section.replaceChildren(h("h2", {}, t("exam.home.lessonsHeading")), h("p", { class: "sl-exam-message" }, t("exam.frame.loadFailed")));
        return;
      }
      section.removeAttribute("aria-busy");
      if (!answer) {
        section.remove();
        return;
      }
      const heading = h("h2", {}, t("exam.home.lessonsHeading"), answer.unprepared > 0 ? [" ", h("span", { class: "sl-exam-home-unprepared-count" }, t("exam.home.unpreparedCount", { count: answer.unprepared }))] : null);
      // The events of the seven days (`calendar-events`): under the first of their days, above its lessons; never counted as lessons.
      const events = answer.events ?? [];
      const note = !answer.hasLessons
        ? h("p", { class: "sl-exam-quiet sl-exam-home-no-lessons" }, t("exam.home.noLessonsEntered"), " ", h("a", { href: "#sl-exam-home-courses", class: "sl-exam-home-to-courses" }, t("exam.home.toCourses")))
        : answer.lessons.length === 0
          ? h("p", { class: "sl-exam-quiet sl-exam-home-no-lessons" }, t("exam.home.noLessonsAhead"))
          : null;
      const days = new Map();
      const day = (date) => {
        if (!days.has(date)) days.set(date, { lessons: [], events: [] });
        return days.get(date);
      };
      for (const event of events) day(event.date).events.push(event);
      for (const lesson of answer.lessons) day(lesson.date).lessons.push(lesson);
      const where = (event) => (event.course ? `${displayClass(event.class.name)} · ${event.course.subject}` : event.class ? displayClass(event.class.name) : null);
      // replaceChildren writes a null as the text "null": the note only when there is one.
      section.replaceChildren(
        heading,
        ...(note ? [note] : []),
        ...[...days]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([date, { lessons, events: dayEvents }]) =>
          h(
            "div",
            { class: "sl-exam-home-day", "data-date": date },
            h("h3", {}, format.longDate(date)),
            dayEvents.length > 0 ? h("ul", { class: "sl-exam-home-events" }, dayEvents.map((event) => eventLine(event, { where: where(event) }))) : null,
            lessons.length === 0 ? null : h(
              "ul",
              { class: "sl-exam-home-lesson-list" },
              lessons.map((lesson) => {
                const href = `/exam/courses/${lesson.course.id}/plan?week=${lesson.monday}`;
                return h(
                  "li",
                  { class: `sl-exam-home-lesson${lesson.warning ? " is-unprepared" : ""}`, "data-course": String(lesson.course.id), "data-key": `${lesson.date}|${lesson.period}` },
                  h(
                    "p",
                    { class: "sl-exam-home-lesson-head" },
                    h("span", { class: "sl-exam-home-when" }, `${t("exam.plan.periodN", { period: lesson.period })}, ${lesson.start}–${lesson.end}`),
                    " ",
                    h("a", { href, class: "sl-exam-home-lesson-link" }, `${displayClass(lesson.class.name)} · ${lesson.title}`)
                  ),
                  plannedIn(lesson, {
                    planHref: href,
                    takeOver: async () => {
                      let token = null;
                      const answer = await countedAsSaving(examApi(`/courses/${lesson.course.id}/plan/take-over`, { method: "POST", body: { date: lesson.date, period: lesson.period }, onUndo: (given) => (token = given) }));
                      await draw();
                      if (token) undoNotice({ text: [t("exam.forecast.takenOver"), ...homeworkNotices(answer)].join(" "), token, onUndone: draw });
                    },
                  })
                );
              })
            )
          )
        )
      );
    };
    draw();
    return section;
  }

  /** The courses of the classes the user is entered in, as cards; a note when there is none. */
  courseCards(courses, periods = []) {
    return h(
      "section",
      { class: "sl-exam-home-courses", id: "sl-exam-home-courses" },
      h("h2", {}, t("exam.home.coursesHeading")),
      courses.length
        ? h(
            "div",
            { class: "sl-exam-course-cards" },
            courses.map((course) =>
              courseCard({
                course,
                title: `${displayClass(course.class.name)} · ${course.subject}`,
                lines: [
                  t("exam.home.students", { count: course.students }),
                  course.tests ? t("exam.home.tests", { count: course.tests }) : t("exam.home.noTest"),
                  course.projects ? t("exam.home.projects", { count: course.projects }) : null,
                ],
                lessonLog: periods.length > 0,
              })
            )
          )
        : h("p", { class: "sl-exam-quiet sl-exam-home-no-courses" }, t("exam.home.noCourses"))
    );
  }

  /**
   * The school year's administration in one disclosure (design D9): folded
   * on the current year until the user opens it, which is remembered for
   * them in this browser, as the module's help is; open on any other year.
   */
  folded(selected, username, content) {
    const key = `sl-exam-help:${username}:exam-home-admin`;
    let open = !selected.current;
    if (selected.current) {
      try {
        open = window.localStorage.getItem(key) === "1";
      } catch {
        // Folded then.
      }
    }
    const details = h(
      "details",
      { class: "sl-exam-home-admin", open },
      h(
        "summary",
        {},
        h("span", { class: "sl-exam-home-admin-title" }, t("exam.home.adminTitle", { name: selected.name, start: displayDate(selected.startsOn), end: displayDate(selected.endsOn) })),
        " ",
        h("span", { class: "sl-exam-quiet" }, t("exam.home.adminManage"))
      ),
      content
    );
    if (selected.current) {
      details.addEventListener("toggle", () => {
        try {
          if (details.open) window.localStorage.setItem(key, "1");
          else window.localStorage.removeItem(key);
        } catch {
          // Without storage the state lasts as long as the page.
        }
      });
    }
    return details;
  }

  /** The school year's administration as it was the whole start page: its heading, actions, dates and classes, the next year, closing it and retention. */
  administration({ selected, classes, next, retention, admin }) {
    if (!selected) {
      return h(
        "div",
        { class: "sl-exam" },
        h("p", {}, t("exam.classes.noYear")),
        h("p", {}, button({ label: t("exam.classes.createYear"), kind: "primary", class: "sl-exam-year-create", action: () => openCreatorOf("year") }))
      );
    }
    const line = messageLine();
    const makeCurrent = selected.current || selected.closed
      ? null
      : h("button", {
          type: "button",
          class: "sl-exam-action sl-exam-action-primary",
          onclick: (event) =>
            act(event.target, line, async () => {
              await examApi(`/years/${selected.id}/current`, { method: "POST" });
              window.location.reload();
            }),
        }, t("exam.classes.makeCurrent"));
    const table = classes.length
      ? conventionalTable(
          h(
            "table",
            { class: "sl-exam-table sl-exam-classes" },
            h(
              "thead",
              {},
              h(
                "tr",
                {},
                h("th", {}, t("exam.bar.class")),
                h("th", {}, t("exam.classes.students")),
                h("th", {}, t("exam.classes.courses")),
                admin ? h("th", {}, t("exam.classes.teachers")) : null
              )
            ),
            h(
              "tbody",
              {},
              // For an admin the server lists the classes without teachers first (class-bound-teachers D8).
              classes.map((klass) =>
                h(
                  "tr",
                  { class: admin && klass.teacherCount === 0 ? "sl-exam-no-teachers" : null },
                  h("td", {}, h("a", { href: `/exam/classes/${klass.id}` }, displayClass(klass.name))),
                  h("td", {}, String(klass.students)),
                  h("td", {}, String(klass.courses)),
                  admin
                    ? h(
                        "td",
                        { class: "sl-exam-teacher-count" },
                        klass.teacherCount === 0
                          ? h("span", { class: "sl-exam-no-teachers-mark" }, t("exam.classes.noTeachers"))
                          : t("exam.classes.teacherCount", { count: klass.teacherCount })
                      )
                    : null
                )
              )
            )
          )
        )
      : h("p", {}, t("exam.classes.noClasses"));
    const yearActions = recordActions({
      name: selected.name,
      label: t("exam.records.yearName"),
      danger: () => ({ title: t("exam.danger.yearTitle", { name: selected.name }), note: t("exam.danger.yearNote"), confirm: t("exam.danger.yearConfirm") }),
      className: "sl-exam-year-actions",
      rename: async (name) => {
        await examApi(`/years/${selected.id}`, { method: "PUT", body: { name } });
        window.location.reload();
      },
      remove: () => examApi(`/years/${selected.id}`, { method: "DELETE" }),
      removed: () => window.location.assign("/exam/"),
    });
    return h(
      "div",
      { class: "sl-exam" },
      h("h2", {}, selected.current ? t("exam.classes.currentYearHeading", { name: selected.name }) : t("exam.classes.yearHeading", { name: selected.name }), " ", makeCurrent),
      readOnlyFor(selected, yearActions),
      // The school's calendar of this year (`school-calendar`): holidays and the days off of the school.
      h(
        "p",
        { class: "sl-exam-actions" },
        linkButton({ label: t("exam.calendar.openYear"), href: `/exam/calendar?year=${selected.id}`, class: "sl-exam-year-calendar", "data-sl-reads": "" }),
        // The curricula belong to no year (`curriculum`): reachable from here and from a course.
        linkButton({ label: t("exam.curriculum.open"), href: `/exam/curricula${barQuery()}`, class: "sl-exam-curricula-link", "data-sl-reads": "" })
      ),
      h(
        "p",
        { class: "sl-exam-quiet" },
        t("exam.classes.yearDates", {
          start: displayDate(selected.startsOn),
          end: displayDate(selected.endsOn),
          summer: displayDate(selected.summerStartsOn),
        })
      ),
      selected.closed ? null : this.datesSection(selected),
      line,
      table,
      next ? this.nextSection(next) : null,
      admin ? this.closeSection(selected) : null,
      retention ? this.retentionSection(retention) : null
    );
  }

  /**
   * **Correct the dates** of a year that is not closed (lesson-log-tasks
   * D10): its first day, its summer semester's first day and its last day.
   * When gradebook columns, sittings or projects would change semester, the
   * server saves nothing and says how many; the line names them and the
   * button asks for a second click, which sends the confirmation. A refusal -
   * out of order, records outside the new dates - is told beside it.
   */
  datesSection(year) {
    const line = messageLine();
    const field = (label, name, value) => formField({ label, field: h("sl-date-input", { name, value, required: true, class: `sl-exam-year-${name}` }) });
    const submit = h("button", { type: "submit", class: "sl-exam-action sl-exam-year-dates-save" }, t("exam.years.datesSave"));
    let confirming = null;
    const form = h(
      "form",
      {
        class: "sl-exam-form sl-exam-year-dates-form",
        onsubmit: (event) => {
          event.preventDefault();
          const data = Object.fromEntries(new FormData(form));
          const same = confirming && ["startsOn", "summerStartsOn", "endsOn"].every((name) => confirming[name] === data[name]);
          act(submit, line, async () => {
            const answer = await examApi(`/years/${year.id}/dates`, { method: "PUT", body: { ...data, confirm: Boolean(same) } });
            if (answer.saved) {
              window.location.reload();
              return;
            }
            confirming = data;
            const { columns, sittings, projects } = answer.moves;
            line.report(t("exam.years.datesMoves", { columns, sittings, projects }));
            submit.textContent = t("exam.years.datesConfirm");
            submit.classList.add("sl-exam-action-primary");
          });
        },
        oninput: () => {
          // Changed again: the next click asks the server anew.
          confirming = null;
          submit.textContent = t("exam.years.datesSave");
          submit.classList.remove("sl-exam-action-primary");
        },
      },
      field(t("exam.classes.starts"), "startsOn", year.startsOn),
      field(t("exam.classes.summerFrom"), "summerStartsOn", year.summerStartsOn),
      field(t("exam.classes.ends"), "endsOn", year.endsOn),
      h("p", { class: "sl-exam-actions" }, submit),
      line
    );
    form.addEventListener("change", () => form.dispatchEvent(new Event("input")));
    return h("details", { class: "sl-exam-year-dates" }, h("summary", {}, t("exam.years.datesHeading")), h("p", { class: "sl-exam-quiet" }, t("exam.years.datesHelp")), form);
  }

  /**
   * **Remove leavers' records** (exam-year-change design D4): how many
   * students who left are past the retention period and how many records of
   * each kind would go - counts, never names - and the purge, asked by a
   * dialog. The server deletes only if the counts are still these.
   */
  retentionSection(report) {
    const { records } = report;
    const counts = [
      t("exam.retention.results", { count: records.results }),
      t("exam.retention.notes", { count: records.notes ?? 0 }),
      t("exam.retention.teacherNotes", { count: records.teacherNotes ?? 0 }),
      t("exam.retention.overrides", { count: records.overrides }),
      t("exam.retention.attempts", { count: records.attempts }),
      t("exam.retention.sittings", { count: records.sittings }),
      t("exam.retention.rosterEntries", { count: records.rosterEntries }),
    ];
    const section = h(
      "section",
      { class: "sl-exam-retention" },
      h("h3", {}, t("exam.retention.heading")),
      h("p", { class: "sl-exam-quiet" }, t("exam.retention.explanation", { count: report.years })),
      report.students === 0
        ? h("p", {}, t("exam.retention.nothingDue"))
        : [
            h("p", {}, t("exam.retention.due", { count: report.students })),
            h(
              "ul",
              { class: "sl-exam-retention-counts" },
              counts.map((count) => h("li", {}, count))
            ),
            h(
              "p",
              {},
              dangerButton({
                class: "sl-exam-retention-remove",
                label: t("exam.retention.remove"),
                describe: () => ({
                  title: t("exam.danger.retentionTitle", { count: report.students }),
                  losses: counts,
                  confirm: t("exam.danger.retentionConfirm", { count: report.students }),
                }),
                action: () => examApi("/retention/purge", { method: "POST", body: { expected: report } }),
                done: (removed) =>
                  section.replaceChildren(section.firstChild, h("p", { role: "status", class: "sl-exam-retention-done" }, t("exam.retention.removed", { count: removed.students }))),
              })
            ),
          ]
    );
    return section;
  }

  /**
   * The classes of the year before, each offered one level up
   * (exam-year-change design D6): last year's roster ticked, the directory's
   * other current members of the new class unticked beside it, the courses to
   * copy, and **Create**. Nobody lands on a roster without being ticked.
   */
  nextSection({ state, year, previous, classes }) {
    if (!previous || classes.length === 0) return null;
    const pending = classes.filter((proposal) => proposal.name && proposal.existing === null);
    const notice = directoryNotice(state);
    return h(
      "details",
      { class: "sl-exam-next-year", open: pending.length > 0 },
      h("summary", {}, t("exam.years.nextHeading", { previous: previous.name, count: pending.length })),
      notice ? h("p", { class: "sl-exam-quiet" }, notice) : null,
      h(
        "ul",
        { class: "sl-exam-next-done" },
        classes
          .filter((proposal) => !proposal.name || proposal.existing !== null)
          .map((proposal) =>
            h(
              "li",
              { class: "sl-exam-quiet" },
              proposal.name
                ? [t("exam.years.nextExists", { from: displayClass(proposal.from.name) }), " ", h("a", { href: `/exam/classes/${proposal.existing}` }, displayClass(proposal.name))]
                : t("exam.years.nextNone", { from: displayClass(proposal.from.name) })
            )
          )
      ),
      pending.map((proposal) => this.nextClass(year.id, proposal))
    );
  }

  /** One of last year's classes, ready to be created one level up. */
  nextClass(yearId, proposal) {
    const line = messageLine();
    const box = (person) => h("input", { type: "checkbox", value: person.username, checked: person.lastYear, "aria-label": displayPerson(person) });
    const entry = (person) => {
      const tick = box(person);
      return { person, tick, item: h("li", {}, h("label", {}, tick, " ", displayPerson(person), " ", h("span", { class: "sl-exam-quiet" }, person.username))) };
    };
    const lastYear = proposal.people.filter((person) => person.lastYear).map(entry);
    const newcomers = proposal.people.filter((person) => !person.lastYear).map(entry);
    // Last year's teachers ticked, the directory's other teachers beside them (class-bound-teachers, task 5.5).
    const teachers = proposal.teachers ?? [];
    const lastTeachers = teachers.filter((teacher) => teacher.lastYear).map(entry);
    const otherTeachers = teachers.filter((teacher) => !teacher.lastYear).map(entry);
    // The directory's other teachers narrowed by typing; the list opens with the first letter (D4).
    const otherDetails = h("details", {}, h("summary", {}, t("exam.years.showOtherTeachers")), h("ul", { class: "sl-exam-checklist sl-exam-checklist-long sl-exam-next-other-teachers" }, otherTeachers.map(({ item }) => item)));
    const otherFind = teacherFilter(otherTeachers.map(({ person, item }) => ({ person, element: item })), {
      onInput: (query) => {
        if (query) otherDetails.open = true;
      },
    });
    const courses = proposal.courses.map((course) => ({
      course,
      tick: h("input", { type: "checkbox", value: String(course.id), checked: true, "aria-label": course.subject }),
    }));
    const create = (event) =>
      act(event.target, line, async () => {
        const klass = await examApi(`/years/${yearId}/next-classes`, {
          method: "POST",
          body: {
            from: proposal.from.id,
            students: [...lastYear, ...newcomers].filter(({ tick }) => tick.checked).map(({ tick }) => tick.value),
            teachers: [...lastTeachers, ...otherTeachers].filter(({ tick }) => tick.checked).map(({ tick }) => tick.value),
            courses: courses.filter(({ tick }) => tick.checked).map(({ course }) => course.id),
          },
        });
        window.location.assign(`/exam/classes/${klass.id}`);
      });
    return h(
      "section",
      { class: "sl-exam-next-class", "data-from": proposal.from.name },
      h("h3", {}, t("exam.years.nextClassHeading", { from: displayClass(proposal.from.name), name: displayClass(proposal.name) })),
      h("div", { class: "sl-exam-next-lists" },
        h("div", {},
          h("h4", {}, t("exam.years.lastYearRoster", { from: displayClass(proposal.from.name), count: lastYear.length })),
          lastYear.length ? h("ul", { class: "sl-exam-checklist sl-exam-next-last" }, lastYear.map(({ item }) => item)) : h("p", { class: "sl-exam-quiet" }, t("exam.classes.rosterEmpty"))
        ),
        h("div", {},
          h("h4", {}, t("exam.years.directoryOthers", { name: displayClass(proposal.name), count: newcomers.length })),
          newcomers.length ? h("ul", { class: "sl-exam-checklist sl-exam-next-new" }, newcomers.map(({ item }) => item)) : h("p", { class: "sl-exam-quiet" }, t("exam.years.directoryNoOthers"))
        )
      ),
      h("div", { class: "sl-exam-next-lists sl-exam-next-teachers" },
        h("div", {},
          h("h4", {}, t("exam.years.lastYearTeachers", { from: displayClass(proposal.from.name), count: lastTeachers.length })),
          lastTeachers.length ? h("ul", { class: "sl-exam-checklist sl-exam-next-last-teachers" }, lastTeachers.map(({ item }) => item)) : h("p", { class: "sl-exam-quiet" }, t("exam.classes.noTeachersEntered"))
        ),
        h("div", {},
          h("h4", {}, t("exam.years.otherTeachers", { count: otherTeachers.length })),
          otherTeachers.length
            ? [h("p", {}, otherFind.input), otherDetails, otherFind.none]
            : h("p", { class: "sl-exam-quiet" }, t("exam.years.noOtherTeachers"))
        )
      ),
      courses.length
        ? h("p", { class: "sl-exam-next-courses" }, t("exam.years.coursesToCopy"), " ", courses.map(({ course, tick }) => h("label", {}, tick, " ", `${course.subject} (${languageLabels[course.language]})`, " ")))
        : null,
      h("p", {}, button({ label: t("exam.years.createNext", { name: displayClass(proposal.name) }), kind: "primary", class: "sl-exam-next-create", action: create })),
      line
    );
  }

  /**
   * **Close school year**, once the year's end date has passed and another
   * year is current (exam-year-change design D1), for an admin only
   * (mcp-write-tools D8). Asks in a dialog that says nothing can be changed
   * afterwards.
   */
  closeSection(year) {
    if (year.closed || year.current || year.endsOn >= viennaLocal(new Date().toISOString()).date) return null;
    return h(
      "section",
      { class: "sl-exam-year-close" },
      h("h3", {}, t("exam.years.closeHeading")),
      h("p", { class: "sl-exam-quiet" }, t("exam.years.closeExplanation", { name: year.name })),
      h(
        "p",
        {},
        dangerButton({
          class: "sl-exam-year-close-button",
          label: t("exam.years.close"),
          describe: () => ({
            title: t("exam.danger.closeYearTitle", { name: year.name }),
            losses: [t("exam.danger.closeYearFrozen")],
            confirm: t("exam.danger.closeYearConfirm"),
          }),
          action: () => examApi(`/years/${year.id}/close`, { method: "POST" }),
          done: () => window.location.reload(),
        })
      )
    );
  }
}

// ------------------------------------------------------- a new school year

class YearNew extends ExamElement {
  async load() {
    return (await examApi("/years")).years;
  }

  render(years) {
    const suggestion = nextYearSuggestion(years);
    const line = messageLine();
    // Dates in the reader's format (`locale-formats`); the form sends their ISO values.
    const field = (label, name, type, value) =>
      formField({ label, field: type === "date" ? h("sl-date-input", { name, value, required: true }) : h("input", { name, type, value, required: true }) });
    // The button may stand in the dialog's action row, outside the form: `form` keeps it submitting.
    const submit = h("button", { type: "submit", class: "sl-exam-primary", form: "sl-exam-year-new-form" }, t("exam.classes.createYear"));
    const form = h(
      "form",
      {
        id: "sl-exam-year-new-form",
        class: "sl-exam-form",
        onsubmit: (event) => {
          event.preventDefault();
          const data = Object.fromEntries(new FormData(form));
          act(submit, line, async () => {
            const year = await examApi("/years", { method: "POST", body: data });
            window.location.assign(`/exam/?year=${year.id}`);
          });
        },
      },
      field(t("exam.classes.name"), "name", "text", suggestion.name),
      field(t("exam.classes.starts"), "startsOn", "date", suggestion.startsOn),
      field(t("exam.classes.summerFrom"), "summerStartsOn", "date", suggestion.summerStartsOn),
      field(t("exam.classes.ends"), "endsOn", "date", suggestion.endsOn),
      submit
    );
    const content = h("div", { class: "sl-exam" }, form, line);
    intoDialogActions(this, submit, line);
    return content;
  }
}

// ------------------------------------------------------------- a new class

/**
 * A checklist of people with nobody ticked, plus a way to tick everyone, and
 * the usernames of everyone ticked.
 */
function checklist(people, className = "sl-exam-checklist") {
  const boxes = people.map((person) =>
    h("input", { type: "checkbox", value: person.username, "aria-label": displayPerson(person) })
  );
  const items = people.map((person, index) =>
    h("li", {}, h("label", {}, boxes[index], " ", displayPerson(person), " ", h("span", { class: "sl-exam-quiet" }, person.username)))
  );
  const list = h("ul", { class: className }, items);
  // The rows a teacher filter narrows; hidden boxes keep their tick and count in `ticked()`.
  list.rows = people.map((person, index) => ({ person, element: items[index] }));
  list.ticked = () => boxes.filter((box) => box.checked).map((box) => box.value);
  list.tickAll = (checked) => boxes.forEach((box) => (box.checked = checked));
  list.addPerson = (person) => {
    const box = h("input", { type: "checkbox", value: person.username, checked: true, "aria-label": displayPerson(person) });
    boxes.push(box);
    list.append(h("li", {}, h("label", {}, box, " ", displayPerson(person), " ", h("span", { class: "sl-exam-quiet" }, person.username))));
  };
  list.has = (username) => boxes.some((box) => box.value === username);
  return list;
}

class ClassNew extends ExamElement {
  async load() {
    const yearId = this.params.year;
    const [{ years }, directory, teachers] = await Promise.all([examApi("/years"), examApi("/directory/classes"), examApi("/directory/teachers")]);
    const year = years.find((candidate) => String(candidate.id) === yearId);
    if (!year) throw new ExamApiError(404);
    return { year, directory, teachers };
  }

  render({ year, directory, teachers }) {
    const line = messageLine();
    const notice = directoryNotice(directory.state);
    const names = h("datalist", { id: "sl-exam-class-names" }, (directory.classes ?? []).map((name) => h("option", { value: displayClass(name) })));
    const nameInput = h("input", { name: "name", list: "sl-exam-class-names", required: true });
    const members = h("div", {});
    // The directory's members of a class, 50 and more: a list that scrolls by itself in the dialog.
    const longList = "sl-exam-checklist sl-exam-checklist-long";
    let list = checklist([], longList);
    members.append(list);

    const showMembers = (event) =>
      act(event.target, line, async () => {
        const name = nameInput.value.trim().toLowerCase();
        if (!name) return;
        const answer = await examApi(`/directory/classes/${encodeURIComponent(name)}`);
        const waiting = directoryNotice(answer.state);
        list = checklist(answer.candidates ?? [], longList);
        members.replaceChildren(
          waiting
            ? h("p", { class: "sl-exam-quiet" }, waiting)
            : h("p", {}, t("exam.classes.directoryMembers", { count: answer.candidates.length, name: displayClass(name) })),
          answer.candidates?.length ? h("p", {}, h("button", { type: "button", class: "sl-exam-action", onclick: () => list.tickAll(true) }, t("exam.classes.tickAll")), " ", h("button", { type: "button", class: "sl-exam-action", onclick: () => list.tickAll(false) }, t("exam.classes.untickAll"))) : "",
          list
        );
      });

    // The teachers to enter in the class, nobody ticked (`class-teachers`).
    const teacherList = checklist(teachers.teachers ?? [], "sl-exam-checklist sl-exam-checklist-long sl-exam-class-new-teachers");
    const teacherFind = teacherFilter(teacherList.rows);

    const extra = h("input", { class: "sl-exam-add-username" });
    const addExtra = () => {
      const username = extra.value.trim().toLowerCase();
      if (!username || list.has(username)) return;
      list.addPerson({ username });
      extra.value = "";
    };

    const create = (event) =>
      act(event.target, line, async () => {
        const klass = await examApi(`/years/${year.id}/classes`, {
          method: "POST",
          body: { name: nameInput.value, students: list.ticked(), teachers: teacherList.ticked() },
        });
        window.location.assign(`/exam/classes/${klass.id}`);
      });

    const createButton = h("button", { type: "button", class: "sl-exam-primary", onclick: create }, t("exam.classes.createClass"));
    const content = readOnlyFor(year, h(
      "div",
      { class: "sl-exam" },
      h("p", {}, t("exam.classes.yearSentence", { name: year.name })),
      notice ? h("p", { class: "sl-exam-quiet" }, notice) : null,
      formField({
        label: t("exam.bar.class"),
        hint: t("exam.classes.classExample"),
        field: nameInput,
        beside: [names, h("button", { type: "button", class: "sl-exam-action", onclick: showMembers }, t("exam.classes.showMembers"))],
      }),
      members,
      formField({ label: t("exam.classes.username"), field: extra, beside: h("button", { type: "button", class: "sl-exam-action", onclick: addExtra }, t("exam.classes.addByUsername")) }),
      h("h3", {}, t("exam.classes.teachers")),
      teachers.ready ? [h("p", {}, teacherFind.input), teacherList, teacherFind.none] : h("p", { class: "sl-exam-quiet" }, directoryNotice(teachers.state) ?? t("exam.classes.directoryLoading")),
      createButton,
      line
    ));
    intoDialogActions(this, createButton, line);
    return content;
  }
}

// -------------------------------------------------------------- one class

class ClassView extends ExamElement {
  async load() {
    const [klass, me] = await Promise.all([examApi(`/classes/${encodeURIComponent(this.params.class)}`), examMe()]);
    const [directory, teachers] = await Promise.all([
      examApi(`/directory/classes/${encodeURIComponent(klass.name)}`),
      me.admin ? examApi("/directory/teachers") : null,
    ]);
    return { klass, directory, admin: me.admin, teachers };
  }

  render({ klass, directory, admin, teachers }) {
    const head = recordActions({
      name: displayClass(klass.name),
      label: t("exam.records.className"),
      danger: () => ({
        title: t("exam.danger.classTitle", { name: displayClass(klass.name) }),
        losses: [t("exam.danger.rosterEntries", { count: klass.roster.length })],
        note: t("exam.danger.classNote"),
        confirm: t("exam.danger.classConfirm"),
      }),
      className: "sl-exam-class-actions",
      rename: async (name) => {
        await examApi(`/classes/${klass.id}`, { method: "PUT", body: { name } });
        window.location.reload();
      },
      remove: () => examApi(`/classes/${klass.id}`, { method: "DELETE" }),
      removed: () => window.location.assign(`/exam/?year=${klass.year.id}`),
    });
    this.roster = this.rosterSection(klass);
    // The page names the class in its heading; the line below names the year, the
    // teachers and the seating plan. Then the courses, the roster and adding
    // students (design D11). Renaming and deleting a class are an admin's
    // (`exam-record-maintenance`).
    const courses = this.courseSection(klass);
    const page = readOnlyFor(klass.year, h("div", { class: "sl-exam sl-exam-class-page" }, admin ? head : null, courses, this.roster, this.addSection(klass, directory)));
    // The teachers' list is no record of the year: an admin keeps it in a closed year too (class-bound-teachers D1).
    page.insertBefore(this.headLine(klass), admin ? head : courses);
    if (admin) page.insertBefore(this.teacherSection(klass, admin, teachers), courses);
    return page;
  }

  /** The line under the class's name: its school year, its teachers and its seating plan. */
  headLine(klass) {
    const names = klass.teachers.map((teacher) => displayPerson(teacher)).join(", ");
    return h(
      "p",
      { class: "sl-exam-class-head", "data-sl-reads": "" },
      h("span", { class: "sl-exam-class-name" }, displayClass(klass.name)),
      " · ",
      h("span", {}, klass.year.name),
      " · ",
      h("span", { class: "sl-exam-class-teacher-names" }, names || t("exam.classes.noTeachersEntered")),
      " ",
      // The class's seating plan (`seating-plan`), to edit or to create.
      linkButton({ label: t("exam.seating.openPlan"), href: `/exam/classes/${klass.id}/seating`, class: "sl-exam-class-seating" }),
      " ",
      // The class's calendar (`school-calendar`): its own time off and the school's.
      linkButton({ label: t("exam.calendar.open"), href: `/exam/classes/${klass.id}/calendar`, class: "sl-exam-class-calendar" }),
      // The class's curriculum over all its subjects (`class-curriculum`), for a class of a study programme.
      klass.curriculumBoard ? [" ", linkButton({ label: t("exam.classes.curriculumBoard"), href: klass.curriculumBoard, class: "sl-exam-class-curriculum" })] : null
    );
  }

  /**
   * The teachers entered in the class (`class-teachers`), for everyone who
   * sees it; for an admin with a remove button each and a picker of the
   * directory's other teachers. Outside the closed year's read-only marking.
   */
  teacherSection(klass, admin, directory) {
    const line = messageLine();
    const entered = new Set(klass.teachers.map((teacher) => teacher.username));
    const change = (request) => (event) =>
      act(event.target, line, async () => {
        await request();
        await this.reload();
      });
    const items = klass.teachers.map((teacher) =>
      h(
        "li",
        { "data-username": teacher.username },
        displayPerson(teacher),
        " ",
        h("span", { class: "sl-exam-quiet" }, teacher.username),
        admin
          ? [
              " ",
              undoableButton({
                kind: "danger",
                class: "sl-exam-teacher-remove",
                label: t("exam.classes.remove"),
                done: t("exam.classes.teacherRemoved", { name: displayPerson(teacher) }),
                onUndone: () => this.reload(),
                action: (onUndo, element) =>
                  act(element, line, async () => {
                    await examApi(`/classes/${klass.id}/teachers/${encodeURIComponent(teacher.username)}`, { method: "DELETE", onUndo });
                    await this.reload();
                  }),
              }),
            ]
          : null
      )
    );
    let picker = null;
    if (admin) {
      // The directory's other teachers as matches under a filter field, nothing shown before typing (D3).
      const offered = (directory?.teachers ?? []).filter((teacher) => !entered.has(teacher.username));
      const rows = offered.map((teacher) => ({
        person: teacher,
        element: h(
          "li",
          { "data-username": teacher.username },
          displayPerson(teacher),
          " ",
          h("span", { class: "sl-exam-quiet" }, teacher.username),
          " ",
          button({
            label: t("exam.classes.enterTeacher"),
            class: "sl-exam-teacher-add",
            action: change(() => examApi(`/classes/${klass.id}/teachers`, { method: "POST", body: { username: teacher.username } })),
          })
        ),
      }));
      // What was typed survives the reload after entering a match, so the next one is a click away.
      const filter = teacherFilter(rows, { showEmpty: false, value: this.teacherQuery ?? "", onInput: (query) => (this.teacherQuery = query) });
      picker = directory?.ready
        ? h(
            "div",
            { class: "sl-exam-teacher-picker" },
            h("label", {}, t("exam.classes.teacherPickerLabel"), " ", filter.input),
            h("ul", { class: "sl-exam-checklist sl-exam-teacher-matches" }, rows.map(({ element }) => element)),
            filter.none
          )
        : h("p", { class: "sl-exam-quiet" }, directoryNotice(directory?.state) ?? t("exam.classes.directoryLoading"));
    }
    // An admin's way to enter and remove teachers, folded until opened; it stays open over a reload.
    const details = h(
      "details",
      { class: "sl-exam-class-teachers", "data-sl-reads": "", open: this.teachersOpen === true },
      h("summary", {}, t("exam.classes.manageTeachers")),
      items.length ? h("ul", { class: "sl-exam-teacher-list" }, items) : h("p", { class: "sl-exam-quiet" }, t("exam.classes.noTeachersEntered")),
      picker,
      line
    );
    details.addEventListener("toggle", () => (this.teachersOpen = details.open));
    return details;
  }

  rosterSection(klass) {
    const line = messageLine();
    const attending = klass.roster.filter((entry) => !entry.leftAt);
    const left = klass.roster.filter((entry) => entry.leftAt);
    const remove = (entry) => (onUndo, element) =>
      act(element, line, async () => {
        await examApi(`/classes/${klass.id}/roster/${encodeURIComponent(entry.username)}`, { method: "DELETE", onUndo });
        await this.reload();
      });
    const refresh = (event) =>
      act(event.target, line, async () => {
        const answer = await examApi(`/classes/${klass.id}/names`, { method: "POST" });
        const waiting = directoryNotice(answer.state);
        if (waiting) {
          line.report(waiting);
          return;
        }
        await this.reload();
      });
    // A Matura candidate of any of the class's courses, with those subjects on hover.
    const subjects = new Map(klass.courses.map((course) => [course.subject.toLowerCase(), course.subject]));
    const nameCell = (entry) => {
      if (!entry.examParticipantIn?.length) return h("td", {}, personLabel(entry, { candidate: false }));
      const text = t("exam.participant.candidateIn", { subjects: entry.examParticipantIn.map((subject) => subjects.get(subject) ?? subject).join(", ") });
      return h("td", candidateMark(text), personLabel(entry, { name: h("span", {}, displayPerson(entry), candidateNote(text)) }));
    };
    const rows = (entries, removable) =>
      entries.map((entry) =>
        h(
          "tr",
          { class: entry.leftAt ? "sl-exam-left" : null, "data-username": entry.username },
          nameCell(entry),
          h("td", {}, entry.username),
          h("td", { class: "sl-exam-roster-date" }, entry.leftAt ? t("exam.classes.leftOn", { date: displayDate(entry.leftAt) }) : lateJoiner(entry) ? t("exam.classes.since", { date: displayDate(entry.joinedAt) }) : null),
          h("td", {}, removable
            ? undoableButton({
                // Drawn without colour, red only under the pointer or the focus (design D11).
                class: "sl-exam-roster-remove",
                label: icon("x"),
                "aria-label": t("exam.classes.removeStudent", { name: displayPerson(entry) }),
                title: t("exam.classes.removeStudent", { name: displayPerson(entry) }),
                done: t("exam.classes.studentRemoved", { name: displayPerson(entry) }),
                onUndone: () => this.reload(),
                action: remove(entry),
              })
            : null)
        )
      );
    // A date only for a student who joined after the year began - for the class, once its
    // roster was there: a class set up after the first day of school has its first
    // roster from its own first day.
    const rosterBegan = klass.roster.map((entry) => entry.joinedAt?.slice(0, 10)).filter(Boolean).sort()[0] ?? klass.year.startsOn;
    const began = rosterBegan > klass.year.startsOn ? rosterBegan : klass.year.startsOn;
    const lateJoiner = (entry) => Boolean(entry.joinedAt) && entry.joinedAt.slice(0, 10) > began;
    // Above 1024 px the roster stands in two columns, the first half on the left, so the reading order stays top to bottom.
    const halves = (entries) => {
      const half = Math.ceil(entries.length / 2);
      return h(
        "div",
        { class: "sl-exam-roster-columns" },
        [entries.slice(0, half), entries.slice(half)]
          .filter((part) => part.length > 0)
          .map((part) => conventionalTable(h("table", { class: "sl-exam-table sl-exam-roster" }, h("tbody", {}, rows(part, true)))))
      );
    };
    const section = h(
      "section",
      {},
      h("h2", {}, t("exam.classes.roster", { number: attending.length })),
      attending.length ? halves(attending) : h("p", {}, t("exam.classes.rosterEmpty")),
      left.length ? h("h3", {}, t("exam.classes.leftRoster", { number: left.length })) : null,
      left.length ? conventionalTable(h("table", { class: "sl-exam-table sl-exam-roster" }, h("tbody", {}, rows(left, false)))) : null,
      h("p", {}, h("button", { type: "button", class: "sl-exam-action", onclick: refresh }, t("exam.classes.refreshNames"))),
      line
    );
    this.syncStates(klass, section, line);
    return section;
  }

  /**
   * Each student's state on the submission platform, one cell per course of
   * the class that is bound and synced (`submission-roster`): linked with the
   * login, invited, expired, or not in the classroom, and Remove link for a
   * linked one. Nothing without the roster capability.
   */
  async syncStates(klass, section, line) {
    const states = [];
    for (const course of klass.courses) {
      const state = await rosterSyncState(course.id);
      if (state?.lastRunAt) states.push({ course, state });
    }
    if (states.length === 0) return;
    for (const row of section.querySelectorAll("tr[data-username]")) {
      if (row.classList.contains("sl-exam-left")) continue;
      const username = row.dataset.username;
      for (const { course, state } of states) {
        const entry = state.students?.[username];
        const remove =
          entry?.state === "linked"
            ? confirmButton({
                class: "sl-exam-roster-unlink",
                label: t("exam.submission.roster.unlink"),
                armed: t("exam.submission.roster.unlinkArmed", { login: entry.login }),
                action: (event) =>
                  act(event.target, line, async () => {
                    await examApi(`/courses/${course.id}/submission/roster/links/${encodeURIComponent(username)}`, { method: "DELETE" });
                    this.reload();
                  }),
              })
            : null;
        row.insertBefore(
          h("td", { class: "sl-exam-roster-sync-state", "data-state": entry?.state ?? "unknown" }, `${course.subject}: `, studentSyncState(entry), remove ? " " : null, remove),
          row.lastElementChild
        );
      }
    }
  }

  /**
   * Redraws only the roster after a student was added. Adding a whole class is
   * one click per student, in a row, so the rest of the page stays as the
   * teacher left it: the list of missing members open, the search results in
   * place, the scroll position where it was, and no loading flash between.
   */
  async redrawRoster() {
    const klass = await examApi(`/classes/${encodeURIComponent(this.params.class)}`);
    const roster = this.rosterSection(klass);
    this.roster.replaceWith(roster);
    this.roster = roster;
  }

  addSection(klass, directory) {
    const line = messageLine();
    const onRoster = new Set(klass.roster.filter((entry) => !entry.leftAt).map((entry) => entry.username));
    let section = null;
    let unit = null;
    const add = (username, added = () => {}) => (event) =>
      act(event.target, line, async () => {
        if (!username) return;
        await examApi(`/classes/${klass.id}/roster`, { method: "POST", body: { username } });
        onRoster.add(username);
        added();
        // The person leaves every list of this section that offered them.
        for (const item of section.querySelectorAll("li[data-username]")) {
          if (item.dataset.username === username) item.remove();
        }
        const left = unit.querySelectorAll("li[data-username]").length;
        const summary = unit.querySelector("summary");
        if (summary && left > 0) summary.textContent = t("exam.classes.missingMembers", { count: left, name: displayClass(klass.name) });
        if (summary && left === 0) {
          const done = h("p", { class: "sl-exam-quiet" }, t("exam.classes.everyoneOnRoster", { name: displayClass(klass.name) }));
          unit.replaceWith(done);
          unit = done;
        }
        await this.redrawRoster();
      });
    const personRow = (person) =>
      h("li", { "data-username": person.username }, displayPerson(person), " ", h("span", { class: "sl-exam-quiet" }, person.username), " ", h("button", { type: "button", class: "sl-exam-action", onclick: add(person.username) }, t("exam.classes.add")));

    const notice = directoryNotice(directory.state);
    const missing = (directory.candidates ?? []).filter((person) => !onRoster.has(person.username));
    unit = notice
      ? h("p", { class: "sl-exam-quiet" }, notice)
      : missing.length
        ? h("details", {}, h("summary", {}, t("exam.classes.missingMembers", { count: missing.length, name: displayClass(klass.name) })), h("ul", { class: "sl-exam-checklist" }, missing.map(personRow)))
        : h("p", { class: "sl-exam-quiet" }, t("exam.classes.everyoneOnRoster", { name: displayClass(klass.name) }));

    const results = h("ul", { class: "sl-exam-checklist sl-exam-directory-results" });
    const query = h("input", { type: "search", placeholder: t("exam.classes.searchPlaceholder"), "aria-label": t("exam.classes.searchLabel") });
    const searchButton = h("button", { type: "submit", class: "sl-exam-action" }, t("exam.classes.searchDirectory"));
    // Every search ends in an answer (design D12): the people found who are not on the
    // roster, nobody found, everyone found already there, or the directory's notice.
    const search = () =>
      act(searchButton, line, async () => {
        const answer = await examApi(`/directory/people?q=${encodeURIComponent(query.value)}`);
        const waiting = directoryNotice(answer.state);
        const offered = (answer.people ?? []).filter((person) => !onRoster.has(person.username));
        const quiet = (text) => [h("li", { class: "sl-exam-quiet sl-exam-directory-answer" }, text)];
        results.replaceChildren(
          ...(waiting
            ? quiet(waiting)
            : offered.length
              ? offered.map(personRow)
              : answer.people?.length
                ? quiet(t("exam.classes.everyoneFoundOnRoster"))
                : quiet(t("exam.classes.nobodyFound")))
        );
      });
    // A form, so Enter in the field searches as the button does.
    const searchForm = h(
      "form",
      {
        class: "sl-exam-directory-search",
        onsubmit: (event) => {
          event.preventDefault();
          search();
        },
      },
      query,
      " ",
      searchButton
    );
    const username = h("input", { class: "sl-exam-add-username" });

    section = h(
      "section",
      {},
      h("h2", {}, t("exam.classes.addStudents")),
      unit,
      searchForm,
      results,
      formField({
        label: t("exam.classes.username"),
        field: username,
        beside: h("button", { type: "button", class: "sl-exam-action", onclick: (event) => add(username.value.trim().toLowerCase(), () => (username.value = ""))(event) }, t("exam.classes.addByUsername")),
      }),
      line
    );
    return section;
  }

  /** The class's courses as cards, first on the page (design D11), with `+ Course` at their heading. */
  courseSection(klass) {
    return h(
      "section",
      { class: "sl-exam-class-courses" },
      h("h2", {}, t("exam.classes.courses"), " ", button({ label: t("exam.classes.addCourse"), class: "sl-exam-course-add", action: () => openCreatorOf("course") })),
      klass.courses.length
        ? h(
            "div",
            { class: "sl-exam-course-cards" },
            klass.courses.map((course) =>
              courseCard({
                course,
                title: course.subject,
                lines: [languageLabels[course.language], course.tests ? t("exam.home.tests", { count: course.tests }) : t("exam.home.noTest")],
              })
            )
          )
        : h("p", {}, t("exam.classes.noCourses"))
    );
  }
}

// ------------------------------------------------------------- a new course

class CourseNew extends ExamElement {
  async load() {
    return examApi(`/classes/${encodeURIComponent(this.params.class)}`);
  }

  render(klass) {
    const line = messageLine();
    const subject = h("input", { name: "subject", required: true });
    const language = h("select", { name: "language" }, Object.entries(languageLabels).map(([value, label]) => h("option", { value }, label)));
    const submit = h("button", { type: "submit", class: "sl-exam-primary", form: "sl-exam-course-new-form" }, t("exam.classes.createCourse"));
    const form = h(
      "form",
      {
        id: "sl-exam-course-new-form",
        class: "sl-exam-form",
        onsubmit: (event) => {
          event.preventDefault();
          act(submit, line, async () => {
            const course = await examApi(`/classes/${klass.id}/courses`, {
              method: "POST",
              body: { subject: subject.value, language: language.value },
            });
            window.location.assign(`/exam/courses/${course.id}`);
          });
        },
      },
      h("p", {}, t("exam.classes.classHeading", { name: displayClass(klass.name), year: klass.year.name })),
      formField({ label: t("exam.classes.subject"), hint: t("exam.classes.subjectExample"), field: subject }),
      formField({ label: t("exam.classes.language"), field: language }),
      submit
    );
    const content = readOnlyFor(klass.year, h("div", { class: "sl-exam" }, form, line));
    intoDialogActions(this, submit, line);
    return content;
  }
}

// ------------------------------------------------------------- one course

/**
 * The timetable of a course (`course-timetable`, course-lesson-teachers
 * design D7): a row per period, a column per weekday, in each cell the
 * course's lesson as a tick, whoever teaches it - once ticked with a field for
 * its display name and the choice of its teachers from the class's, the
 * chosen ones readable on the button that opens the choice. Ticking
 * preselects the reader when they are entered in the class. Each cell saves
 * on its own; one without a teacher says so and is not sent. A refused change
 * puts the cell back to what is stored and says why; removing a lesson or
 * changing its teachers offers Undo, which draws the page anew (`reload`).
 * Without periods only the link to the course's calendar.
 */
function timetableSection(course, periods, { username, reload }) {
  // Beside the timetable, the dated lessons and what is cancelled (`school-calendar`); without periods it stands alone.
  const calendar = h("p", {}, linkButton({ label: t("exam.calendar.open"), href: `/exam/courses/${course.id}/calendar`, class: "sl-exam-course-calendar", "data-sl-reads": "" }));
  if (periods.length === 0) return calendar;
  const [short, long] = [format.weekdayNames(), format.weekdayLongNames()].map((names) => names.slice(0, 5));
  const classTeachers = course.classTeachers ?? [];
  const entered = new Set(classTeachers.map((teacher) => teacher.username));
  // "Maier Anna" → "Maier A.": the cell names its teachers briefly; a username stays as it is.
  const brief = (name) => {
    const [family, ...given] = name.split(" ");
    return given.length > 0 ? `${family} ${given[0][0]}.` : name;
  };
  const cell = (weekday, { n }) => {
    const place = { weekday: long[weekday - 1], n };
    let stored = course.lessons.find((lesson) => lesson.weekday === weekday && lesson.period === n) ?? null;
    // The teachers chosen in the cell, by username, and the names known for them.
    let chosen = [];
    const names = new Map(classTeachers.map((teacher) => [teacher.username, teacher.name]));
    const tick = h("input", { type: "checkbox", "aria-label": t("exam.timetable.tick", place) });
    const label = h("input", { type: "text", class: "sl-exam-timetable-label", maxlength: "40", autocomplete: "off", placeholder: course.subject, "aria-label": t("exam.timetable.label", place) });
    const choose = h("button", { type: "button", class: "sl-exam-timetable-teachers", "aria-expanded": "false" });
    const missing = h("span", { class: "sl-exam-timetable-missing", role: "status" });
    let box = null;
    const show = () => {
      const ticked = tick.checked;
      label.hidden = !ticked;
      choose.hidden = !ticked;
      const shown = chosen.map((username) => brief(names.get(username) ?? username)).join(", ");
      choose.textContent = shown || t("exam.timetable.chooseTeachers");
      choose.setAttribute("aria-label", t("exam.timetable.teachers", { ...place, names: choose.textContent }));
      missing.textContent = ticked && chosen.length === 0 ? t("exam.timetable.teacherMissing") : "";
    };
    // The cell as the server stores it, `{ label, teachers }`, or null.
    const asStored = () => (stored ? JSON.stringify({ label: stored.label ?? null, teachers: stored.teachers.map((teacher) => teacher.username).sort() }) : "null");
    const restore = () => {
      box?.close();
      tick.checked = stored !== null;
      label.value = stored?.label ?? "";
      chosen = stored ? stored.teachers.map((teacher) => teacher.username) : [];
      for (const teacher of stored?.teachers ?? []) if (!names.has(teacher.username)) names.set(teacher.username, teacher.name);
      show();
    };
    tick.addEventListener("change", () => {
      if (tick.checked) {
        if (chosen.length === 0 && entered.has(username)) chosen = [username];
      } else {
        box?.close();
        label.value = "";
        chosen = [];
      }
      show();
    });
    const td = h("td", { "data-weekday": String(weekday) }, h("div", { class: "sl-exam-timetable-cell" }, h("label", {}, tick), label, choose, missing));
    const choice = (teacherName, key) => {
      const option = h("input", { type: "checkbox", checked: chosen.includes(key), "data-username": key, "aria-label": t("exam.timetable.teacherFor", { ...place, teacher: teacherName }) });
      option.addEventListener("change", () => {
        chosen = option.checked ? [...chosen, key] : chosen.filter((other) => other !== key);
        show();
      });
      const outside = !entered.has(key) ? h("span", { class: "sl-exam-quiet" }, ` (${t("exam.timetable.notInClass")})`) : null;
      return h("label", { class: "sl-exam-timetable-choice" }, option, " ", teacherName, outside);
    };
    choose.addEventListener("click", () => {
      if (box?.open) return box.close();
      // The class's teachers, and any teacher of the lesson no longer entered there.
      const others = chosen.filter((key) => !entered.has(key)).map((key) => ({ username: key, name: names.get(key) ?? key }));
      const content = h("div", { class: "sl-exam-timetable-choices" }, [...classTeachers, ...others].map((teacher) => choice(teacher.name, teacher.username)));
      box = popover({ anchor: choose, content, label: t("exam.timetable.teachers", { ...place, names: choose.textContent }), returnFocus: choose, class: "sl-exam-timetable-box", onClose: () => choose.setAttribute("aria-expanded", "false") });
      choose.setAttribute("aria-expanded", "true");
      content.querySelector("input")?.focus();
    });
    restore();
    // What the cell would store: nothing new while a ticked lesson has no teacher.
    const value = () => {
      if (!tick.checked) return "null";
      if (chosen.length === 0) return asStored();
      return JSON.stringify({ label: label.value.trim() || null, teachers: [...chosen].sort() });
    };
    // One save per cell: the `change` events of its tick, field and choice reach it.
    saveOnChange(td, {
      value,
      save: async (sent) => {
        const before = asStored();
        const body = JSON.parse(sent);
        let token = null;
        try {
          const path = `/courses/${course.id}/lessons/${weekday}/${n}`;
          const answer = await examApi(path, body === null ? { method: "DELETE", onUndo: (given) => (token = given) } : { method: "PUT", body, onUndo: (given) => (token = given) });
          stored = answer.lessons.find((lesson) => lesson.weekday === weekday && lesson.period === n) ?? null;
        } catch (error) {
          // Unless the teacher has gone on meanwhile; then the next save decides.
          if (value() === sent) restore();
          throw error;
        }
        const teachersOf = (text) => JSON.stringify(JSON.parse(text)?.teachers ?? []);
        const text = body === null ? t("exam.timetable.removed", place) : before !== "null" && teachersOf(before) !== teachersOf(sent) ? t("exam.timetable.teachersChanged", place) : null;
        if (token && text) undoNotice({ text, token, onUndone: reload });
      },
    });
    return td;
  };
  const table = h(
    "table",
    { class: "sl-exam-table sl-exam-timetable" },
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("exam.timetable.lesson")), short.map((name, index) => h("th", { scope: "col", abbr: long[index] }, name)))),
    h(
      "tbody",
      {},
      periods.map((period) =>
        h(
          "tr",
          { "data-period": String(period.n) },
          h("th", { scope: "row" }, h("span", { class: "sl-exam-timetable-number" }, String(period.n)), " ", h("span", { class: "sl-exam-timetable-times" }, `${period.start}–${period.end}`)),
          short.map((_, index) => cell(index + 1, period))
        )
      )
    )
  );
  return h(
    "section",
    { class: "sl-exam-timetable-section" },
    helpSection({ id: "timetable", title: t("exam.timetable.heading"), content: t("exam.timetable.help") }),
    conventionalTable(table),
    calendar
  );
}

/**
 * What is planned in a lesson as the course page and the start page show it
 * (`lesson-plan`, `lesson-forecast`): its entries, else the forecast it
 * shows, marked as such, with "Take over" (lesson-log-tasks D8: no warning),
 * the lesson's homework and project bricks beside either, the projects
 * running in it (project-runs-in-lesson-log D4), which explain why it is not
 * warned about, and the warning about an unprepared lesson with what is
 * missing - in words, not by colour alone. `lesson` carries `entries`,
 * `forecast`, `sittings`, `running` and `warning`;
 * `takeOver` is called for the action.
 */
export function plannedIn(lesson, { planHref, takeOver = null }) {
  const parts = [];
  const material = lesson.entries.filter((entry) => entry.kind !== "task");
  const tasks = lesson.entries.filter((entry) => entry.kind === "task");
  // The same words as the lesson log's bricks (handout-named-bricks D5), on one line.
  const taskLines = tasks.map((task) => {
    const { tag, date, handedOut, title } = taskParts(task);
    return h(
      "li",
      { class: `sl-exam-next-task${task.role === "due" ? " is-due" : ""}` },
      h("span", { class: "sl-exam-plan-tag" }, tag),
      " ",
      task.href ? h("a", { href: task.href }, task.name) : task.name,
      title ? [" ", h("span", { class: "sl-exam-plan-task-title" }, `(${title})`)] : null,
      " ",
      date,
      handedOut ? `, ${handedOut}` : null
    );
  });
  if (material.length > 0) {
    parts.push(h("ul", { class: "sl-exam-next-entries" }, lesson.entries.map((entry) => (entry.kind === "task" ? taskLines[tasks.indexOf(entry)] : entry.kind === "planned" ? plannedWorkBrick(entry.planned) : h("li", {}, entry.kind === "page" ? pageLine(entry) : entry.text, entry.note ? ` – ${entry.note}` : "")))));
  } else if ((lesson.forecast ?? []).length > 0) {
    parts.push(
      h(
        "ul",
        { class: "sl-exam-next-entries is-forecast" },
        lesson.forecast.map((entry) =>
          // A planned homework reads as one (homework-from-lesson-plan D3): its title and due date, no link.
          entry.plannedHomework
            ? h(
                "li",
                { class: "sl-exam-plan-ghost is-planned", "aria-label": t("exam.plan.plannedHandoutWords", { title: entry.plannedHomework.title, date: format.date(entry.plannedHomework.dueDate) }) },
                h("span", { class: "sl-exam-plan-ghost-mark" }, t("exam.plan.plannedHomework")),
                " ",
                entry.plannedHomework.title,
                ", ",
                t("exam.plan.dueOn", { date: format.date(entry.plannedHomework.dueDate) })
              )
            : entry.planned
              ? plannedWorkBrick(entry.planned)
              : h("li", { class: "sl-exam-plan-ghost", "aria-label": t("exam.forecast.ghostName", { label: entry.kind === "page" ? entry.name : entry.text }) }, h("span", { class: "sl-exam-plan-ghost-mark" }, t("exam.forecast.mark")), " ", entry.kind === "page" ? pageLine(entry) : entry.text, entry.note ? ` – ${entry.note}` : "")
        )
      )
    );
    if (taskLines.length > 0) parts.push(h("ul", { class: "sl-exam-next-entries" }, taskLines));
    if (takeOver) {
      const refused = h("span", { class: "sl-exam-message", role: "alert", hidden: true });
      parts.push(
        h(
          "p",
          { class: "sl-exam-next-take-over" },
          button({
            label: t("exam.forecast.takeOver"),
            class: "sl-exam-take-over",
            action: async () => {
              try {
                await takeOver();
              } catch (error) {
                refused.textContent = refusal(error);
                refused.hidden = false;
              }
            },
          }),
          refused
        )
      );
    }
  } else if ((lesson.sittings ?? []).length > 0) {
    parts.push(h("ul", { class: "sl-exam-next-entries" }, lesson.sittings.map((sitting) => h("li", {}, h("span", { class: "sl-exam-plan-tag" }, t("exam.plan.test")), " ", sitting.name)), taskLines));
  } else {
    if (taskLines.length > 0) parts.push(h("ul", { class: "sl-exam-next-entries" }, taskLines));
    if ((lesson.running ?? []).length === 0) parts.push(h("span", { class: "sl-exam-quiet" }, t("exam.plan.nothingPlanned")));
  }
  const running = runningLines(lesson);
  if (running) parts.push(running);
  if (lesson.warning) {
    const reason = { nothing: t("exam.forecast.warnNothing"), "dead-page": t("exam.forecast.warnDeadPage"), "questions-missing": t("exam.planned.warnQuestions", { title: lesson.warningTest ?? "" }) }[lesson.warning];
    parts.push(
      h(
        "p",
        { class: "sl-exam-unprepared", "data-warning": lesson.warning, role: "note" },
        h("span", { class: "sl-exam-unprepared-mark" }, "⚠ ", t("exam.forecast.unprepared")),
        " ",
        reason,
        " ",
        h("a", { href: planHref, class: "sl-exam-unprepared-plan" }, t("exam.forecast.toPlan"))
      )
    );
  }
  return parts;
}

/**
 * The course's lesson plan on its page (`lesson-plan`, `curriculum`): the
 * session's next lesson with what is planned in it, the way to the plan, the
 * curriculum the course uses and its info page for the students.
 */
function planSection(course, curricula, put) {
  const parts = [h("h2", { id: "plan" }, t("exam.plan.title"))];
  const nextHolder = h("div", { class: "sl-exam-next-lesson-holder" });
  const drawNext = (next) => {
    if (!next) {
      nextHolder.replaceChildren();
      return;
    }
    nextHolder.replaceChildren(
      h(
        "div",
        { class: `sl-exam-next-lesson${next.warning ? " is-unprepared" : ""}` },
        h("h3", {}, t("exam.plan.yourNext")),
        h("p", {}, `${format.longDate(next.date)}, ${t("exam.plan.lessonOf", { title: next.title, period: next.period })} `, h("a", { href: `/exam/courses/${course.id}/plan?week=${next.monday}`, class: "sl-exam-next-week" }, t("exam.plan.toWeek"))),
        plannedIn(next, {
          planHref: `/exam/courses/${course.id}/plan?week=${next.monday}`,
          takeOver: async () => {
            let token = null;
            const answer = await countedAsSaving(examApi(`/courses/${course.id}/plan/take-over`, { method: "POST", body: { date: next.date, period: next.period }, onUndo: (given) => (token = given) }));
            const reread = async () => drawNext((await examApi(`/courses/${course.id}`)).nextLesson);
            await reread();
            if (token) undoNotice({ text: [t("exam.forecast.takenOver"), ...homeworkNotices(answer)].join(" "), token, onUndone: reread });
          },
        })
      )
    );
  };
  drawNext(course.nextLesson);
  parts.push(nextHolder);
  parts.push(h("p", { class: "sl-exam-actions" }, linkButton({ label: t("exam.plan.open"), href: `/exam/courses/${course.id}/plan`, class: "sl-exam-course-plan", "data-sl-reads": "" }), linkButton({ label: t("exam.curriculum.open"), href: `/exam/curricula${barQuery()}`, class: "sl-exam-curricula-link", "data-sl-reads": "" })));

  const choice = h(
    "select",
    { class: "sl-exam-course-curriculum", "aria-label": t("exam.plan.curriculum") },
    h("option", { value: "", selected: course.curriculum === null }, t("exam.plan.chooseCurriculumNone")),
    (curricula ?? []).map((curriculum) => h("option", { value: String(curriculum.id), selected: course.curriculum?.id === curriculum.id }, curriculum.name))
  );
  const forecastLine = h("p", { class: "sl-exam-course-forecast" });
  // The grade the course works on (`curriculum-grades`): that of its class, with the way to that grade's page; the whole curriculum without one.
  const gradeLine = h("p", { class: "sl-exam-course-grade" });
  const drawGrade = (current) => {
    gradeLine.hidden = !current.curriculum;
    if (!current.curriculum) return;
    const grade = current.grade ?? null;
    gradeLine.replaceChildren(
      grade === null ? t("exam.grades.courseWhole") : t("exam.grades.courseWorksOn", { grade }),
      " ",
      h("a", { class: "sl-exam-course-curriculum-link", href: `/exam/curricula/${current.curriculum.id}${grade === null ? "" : `/grades/${grade}`}${barQuery()}` }, grade === null ? current.curriculum.name : t("exam.grades.ofCurriculum", { name: current.curriculum.name, grade }))
    );
  };
  // The forecast behind the plan (`lesson-forecast`, several-lesson-plans D5): a choice among the curriculum's, else what is missing.
  const drawForecast = (current) => {
    drawGrade(current);
    if (!current.curriculum) {
      forecastLine.replaceChildren(h("span", { class: "sl-exam-quiet" }, t("exam.forecast.noCurriculum")));
      return;
    }
    if (current.curriculum.forecasts.length === 0) {
      forecastLine.replaceChildren(h("span", { class: "sl-exam-quiet" }, t("exam.forecast.curriculumWithout"), " ", h("a", { href: `/exam/curricula/${current.curriculum.id}${current.grade ? `/grades/${current.grade}` : ""}${barQuery()}` }, t("exam.forecast.toCurriculum"))));
      return;
    }
    const field = h(
      "select",
      { class: "sl-exam-course-forecast-choice", disabled: Boolean(current.year?.closed) },
      h("option", { value: "", selected: current.forecast === null }, t("exam.forecast.none")),
      // A course without a grade chooses among the lesson plans of every grade, each named with its own.
      current.curriculum.forecasts.map((forecast) => h("option", { value: String(forecast.id), selected: current.forecast?.id === forecast.id }, current.grade || !forecast.grade ? forecast.name : t("exam.grades.planOption", { name: forecast.name, grade: forecast.grade })))
    );
    saveOnChange(field, { save: (value) => put({ forecastId: value === "" ? null : Number(value) }) });
    forecastLine.replaceChildren(h("label", {}, t("exam.forecast.choose"), " ", field));
  };
  saveOnChange(choice, { save: (value) => put({ curriculumId: value === "" ? null : Number(value) }), onSaved: (answer) => drawForecast(answer) });
  parts.push(h("p", {}, h("label", {}, t("exam.plan.curriculum"), " ", choice)), gradeLine, forecastLine);
  drawForecast(course);

  const info = h("div", { class: "sl-exam-info-page" });
  const drawInfo = (page) => {
    const line = page === null
      ? [h("span", { class: "sl-exam-quiet" }, t("exam.plan.noInfoPage"))]
      : [
          page.dead ? pageLine({ ...page, dead: true }) : h("a", { href: page.href }, page.path),
          page.dead || page.classReadable ? null : h("p", { class: "sl-exam-message sl-exam-info-unreadable", role: "note" }, t("exam.plan.infoUnreadable")),
        ];
    const choose = button({
      label: (page === null ? t("exam.plan.chooseInfoPage") : t("exam.plan.changeInfoPage")),
      class: "sl-exam-info-choose",
      action: async () => {
        const path = await pickHandout(course.id, { warnReadable: false, title: t("exam.plan.chooseInfoPage") });
        if (path === null) return;
        const answer = await put({ infoPage: path });
        drawInfo(answer.infoPage ?? null);
      },
    });
    const remove = page === null ? null : button({ label: t("exam.plan.removeInfoPage"), class: "sl-exam-info-remove", action: async () => drawInfo((await put({ infoPage: null })).infoPage ?? null) });
    info.replaceChildren(h("h3", {}, t("exam.plan.infoPage")), h("p", { class: "sl-exam-quiet" }, t("exam.plan.infoPageHelp")), h("div", { class: "sl-exam-info-page-line" }, line), h("p", { class: "sl-exam-actions" }, choose, remove));
  };
  drawInfo(course.infoPage ?? null);
  parts.push(info);
  return h("section", { class: "sl-exam-course-plan-section" }, parts);
}

class CourseView extends ExamElement {
  async load() {
    const [course, me, curricula] = await Promise.all([examApi(`/courses/${encodeURIComponent(this.params.course)}`), examMe(), examApi("/curricula").catch(() => ({ curricula: [] }))]);
    this.periods = me.periods ?? [];
    this.username = me.username;
    this.curricula = curricula.curricula;
    return course;
  }

  /**
   * The course's language and config sheet, each saved as it changes. The
   * weights are saved together, and only while they add up to 100 %; until
   * then the sum says what is missing.
   */
  render(course) {
    // The heading names the page; the bar names course, class and year (design D6).
    const put = (body) => examApi(`/courses/${course.id}`, { method: "PUT", body });
    const language = h("select", { "aria-label": t("exam.classes.language") }, Object.entries(languageLabels).map(([value, label]) => h("option", { value, selected: value === course.language }, label)));
    saveOnChange(language, { save: (value) => put({ language: value }) });

    const sum = h("span", {});
    const inputs = Object.fromEntries(
      course.categories.map((category) => [
        category,
        h("input", { type: "number", min: "0", max: "100", step: "1", value: String(course.weights[category]), "aria-label": categoryLabels[category] }),
      ])
    );
    const weights = () => Object.fromEntries(Object.entries(inputs).map(([category, input]) => [category, Number(input.value)]));
    const total = () => Object.values(weights()).reduce((a, b) => a + b, 0);
    const updateSum = () => {
      sum.textContent = total() === 100 ? t("exam.classes.weightsComplete") : t("exam.classes.weightsIncomplete", { sum: total() });
      sum.classList.toggle("sl-embed-error", total() !== 100);
    };
    // A category at 0 % is hidden from the sheet with its columns; the note
    // says how many, so nobody takes them for deleted (design, Risks).
    const hidden = Object.fromEntries(course.categories.map((category) => [category, h("span", { class: "sl-exam-quiet sl-exam-hidden-columns" })]));
    const updateHidden = () => {
      for (const [category, note] of Object.entries(hidden)) {
        const count = course.columnCounts?.[category] ?? 0;
        note.textContent = Number(inputs[category].value) === 0 && count > 0 ? ` ${t("exam.classes.hiddenColumns", { count })}` : "";
      }
    };
    Object.values(inputs).forEach((input) => input.addEventListener("input", updateSum));
    Object.values(inputs).forEach((input) => input.addEventListener("input", updateHidden));
    updateSum();
    updateHidden();
    const sheet = h(
      "table",
      { class: "sl-exam-table sl-exam-config" },
      h("tbody", {}, course.categories.map((category) => h("tr", {}, h("td", {}, categoryLabels[category]), h("td", {}, inputs[category], " %", hidden[category]))))
    );
    // One save for the seven fields: their `change` events reach the table.
    saveOnChange(sheet, {
      value: () => JSON.stringify(weights()),
      check: () => (total() === 100 ? null : t("exam.classes.weightsWrong", { sum: total() })),
      save: () => put({ weights: weights() }),
    });

    const share = h("input", { type: "number", min: "0", max: "100", step: "1", class: "sl-exam-number", value: String(course.winterShare), "aria-label": t("exam.classes.winterShareLabel") });
    saveOnChange(share, {
      check: (value) => (/^\d+$/.test(value) && Number(value) <= 100 ? null : t("exam.classes.wholePercentage")),
      save: (value) => put({ winterShare: Number(value) }),
    });

    // The binding to the submission platform's classroom, while the instance has one (`submission-platform`).
    const submission = h("div", { class: "sl-exam-submission-holder" });
    bindingSection(course)
      .then((section) => section && submission.replaceChildren(section))
      .catch(() => {});

    const help = helpToggle({
      id: "config-sheet",
      title: t("exam.classes.configSheet"),
      content: [h("p", {}, t("exam.classes.configExplanation")), h("p", {}, t("exam.classes.summerCountsRest"))],
    });
    return readOnlyFor(course.year, h(
      "div",
      { class: "sl-exam" },
      h(
        "p",
        { class: "sl-exam-actions" },
        linkButton({ label: t("exam.classes.openGradebook"), href: `/exam/courses/${course.id}/gradebook`, class: "sl-exam-course-gradebook" }),
        // The grading scale and the class's seating plan left the bar for here (planning-names-and-tabs D3).
        linkButton({ label: t("exam.classes.gradingScale"), href: `/exam/scale?course=${course.id}`, class: "sl-exam-course-scale" }),
        // Only reads: open in a closed year as well.
        h("span", { "data-sl-reads": "" }, seatingButton(course.classId)),
        saveStatus()
      ),
      recordActions({
        name: course.subject,
        label: t("exam.classes.subject"),
        danger: () => ({ title: t("exam.danger.courseTitle", { name: course.subject, class: displayClass(course.className) }), note: t("exam.danger.courseNote"), confirm: t("exam.danger.courseConfirm") }),
        className: "sl-exam-course-actions",
        rename: async (subject) => {
          await examApi(`/courses/${course.id}`, { method: "PUT", body: { subject } });
          window.location.reload();
        },
        remove: () => examApi(`/courses/${course.id}`, { method: "DELETE" }),
        removed: () => window.location.assign(`/exam/classes/${course.classId}`),
      }),
      h("p", {}, h("label", {}, t("exam.classes.presentedIn"), " ", language)),
      h("div", { class: "sl-exam-help-head" }, h("h2", {}, t("exam.classes.configSheet")), help.button),
      help.body,
      conventionalTable(sheet),
      h("p", {}, sum),
      h("h2", {}, t("exam.classes.yearGrade")),
      h(
        "p",
        {},
        h("label", {}, t("exam.classes.winterCountsBefore"), " ", share, " ", t("exam.classes.winterCountsAfter"))
      ),
      timetableSection(course, this.periods, { username: this.username, reload: () => this.reload() }),
      planSection(course, this.curricula, put),
      submission
    ));
  }
}

defineExamElement("classes-home", ClassesHome);
defineExamElement("year-new", YearNew);
defineExamElement("class-new", ClassNew);
defineExamElement("class", ClassView);
defineExamElement("course-new", CourseNew);
defineExamElement("course", CourseView);
