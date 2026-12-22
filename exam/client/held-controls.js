/**
 * The held controls shared by the lesson log and the start page's "To check
 * off" (quick-lesson-log D3): a held entry's ✓, its "up to" and "from" as
 * text, a task brick's words, a running project's line, the one-tap held toggle of a tile, and the
 * "Reached up to ..." dialog.
 * Each page sends the writes itself; these only draw and ask.
 */

import { button, format, h, openDialog, t } from "./frame.js";
import { plannedKindName, waitText } from "./planned-words.js";

/** A held entry's ✓ (held-entries D5): the sign for the eye, the word for assistive technology. */
export function heldMark(entry) {
  if (!entry.held) return null;
  return h("span", { class: "sl-exam-plan-entry-held", title: t("exam.plan.held") }, h("span", { "aria-hidden": "true" }, "✓"), h("span", { class: "sl-exam-visually-hidden" }, t("exam.plan.held")));
}

/** An entry's "up to" and "from" as text (held-entries D6), for a reader who may not change them. */
export function reachLines(entry) {
  return [
    entry.reachedTo ? h("span", { class: "sl-exam-plan-reach sl-exam-plan-reached-to" }, t("exam.plan.upTo", { text: entry.reachedTo })) : null,
    entry.continuedFrom ? h("span", { class: "sl-exam-plan-reach sl-exam-plan-continued-from" }, t("exam.plan.continuedFrom", { text: entry.continuedFrom })) : null,
  ];
}

/**
 * The words of a homework's or a project's brick (lesson-log-tasks,
 * handout-named-bricks D5), shared by the lesson log's bricks and the next
 * lesson's lines so both read alike: `tag` (its kind, or that it is due),
 * `date` (a hand-out brick's due date, a due brick's date), `handedOut` (a
 * due brick's hand-out day, null without one) and `title` (the handout's
 * title where it differs from the name, else null).
 */
export function taskParts(task) {
  const tag = task.role === "due" ? t("exam.plan.due") : task.taskKind === "project" ? t("exam.plan.project") : t("exam.plan.homework");
  const date = task.role === "due" ? format.date(task.dueDate) : t("exam.plan.dueOn", { date: format.date(task.dueDate) });
  const handedOut = task.role === "due" && task.handoutDay ? t("exam.plan.handedOutOn", { date: format.date(task.handoutDay) }) : null;
  const title = task.handoutTitle && task.handoutTitle.trim() !== String(task.name ?? "").trim() ? task.handoutTitle : null;
  return { tag, date, handedOut, title };
}

/**
 * A text with dates such as "01.12.2026" or "01/12/2026", with a place to
 * break before each year (planning-ui-foundations D2): in a lesson of 8rem
 * the date stands as "01.12." over "2026" instead of holding the column wide.
 * The text itself does not change.
 */
export function breakableDates(text) {
  return String(text)
    .split(/(?<=\d[./])(?=\d{4}\b)/)
    .flatMap((part, index) => (index === 0 ? [part] : [h("wbr"), part]));
}

/**
 * The name of created graded work, a link where it has a page. `open`, `{
 * focusKey, onClick }` from the teacher's lesson log, lets a plain click open
 * its dialog instead (work-name-opens-dialog D1, D3); without it the link is
 * only followed.
 */
export function workName({ name, href }, { open = null, class: className = null } = {}) {
  if (!href) return h("span", { class: className }, name);
  return h("a", { href, class: className, ...(open ? { "data-focus": open.focusKey, "aria-haspopup": "dialog", onClick: open.onClick } : {}) }, name);
}

/**
 * What a homework's or a project's brick reads (lesson-log-tasks): a
 * hand-out brick its kind, its name and its due date, a due brick that it is
 * due, its name, the date and when it was handed out; both the handout's
 * title below a name that differs - in words, the colour only groups them.
 * `open` is what a click on the name does (`workName`).
 */
export function taskWords(task, { open = null } = {}) {
  const { tag, date, handedOut, title } = taskParts(task);
  const name = workName(task, { open, class: "sl-exam-plan-task-name" });
  // The tag and the name on one line, as a page's kind and name; the title and the dates below it, as a note.
  return [
    h("span", { class: "sl-exam-plan-task-line" }, h("span", { class: "sl-exam-plan-tag" }, tag), " ", name),
    title ? [" ", h("span", { class: "sl-exam-plan-task-title" }, title)] : null,
    " ",
    h("span", { class: "sl-exam-plan-task-date" }, breakableDates(date)),
    handedOut ? [" ", h("span", { class: "sl-exam-plan-task-handed-out" }, breakableDates(handedOut))] : null,
  ];
}

/** A homework or project whose dates a move changed, with its new dates (brick-sets-date D6): `visibleFrom` is a project's planned start, null without one. */
function datesMovedText({ kind, name, visibleFrom, dueDate }) {
  const due = format.date(dueDate);
  if (!visibleFrom) return t("exam.plan.dueMoved", { name, due });
  return kind === "project" ? t("exam.plan.projectDatesMoved", { name, start: format.date(visibleFrom), due }) : t("exam.plan.datesMoved", { name, handout: format.date(visibleFrom), due });
}

/**
 * What a change of the plan did to graded work, for its notice: the homework,
 * tests and projects it created, with their dates, and what waits and why
 * (assessments-from-planning D3), and those whose dates a move changed
 * (brick-sets-date D6).
 */
export function homeworkNotices(answer) {
  const notices = [];
  for (const item of answer?.homework ?? []) notices.push(t("exam.forecast.homeworkCreated", { name: item.name, date: format.date(item.dueDate) }));
  for (const item of answer?.created ?? []) notices.push(t("exam.planned.createdNotice", { kind: plannedKindName(item.kind), name: item.name, date: format.date(item.date) }));
  for (const item of answer?.waiting ?? []) notices.push(t("exam.planned.waitingNotice", { kind: plannedKindName(item.kind), name: item.title, reason: waitText(item.reason) }));
  for (const item of answer?.moved ?? []) notices.push(datesMovedText(item));
  return notices;
}

/**
 * A planned homework's brick (homework-from-lesson-plan D3): the hand-out
 * brick a lesson plan's homework page shows in an open lesson, or its planned
 * due brick - in the look of a task brick, pale and dashed as the forecast,
 * marked as planned in words, the handout's title and the due date. Never
 * dragged, never a link. `item` is `{ title, dueDate, forecastEntryId? }`.
 */
export function plannedTaskBrick(item, role) {
  const words = role === "due" ? t("exam.plan.plannedDueWords", { title: item.title, date: format.date(item.dueDate) }) : t("exam.plan.plannedHandoutWords", { title: item.title, date: format.date(item.dueDate) });
  return h(
    "li",
    {
      class: `sl-exam-plan-ghost sl-exam-plan-task sl-exam-brick is-planned${role === "due" ? " is-due" : ""}`,
      "data-brick": "planned",
      "data-role": role,
      "data-forecast-entry": item.forecastEntryId === undefined ? null : String(item.forecastEntryId),
      "aria-label": words,
    },
    h("span", { class: "sl-exam-plan-ghost-mark" }, t("exam.plan.plannedHomework")),
    " ",
    h("span", { class: "sl-exam-plan-task-line" }, h("span", { class: "sl-exam-plan-tag" }, role === "due" ? t("exam.plan.due") : t("exam.plan.homework")), " ", h("span", { class: "sl-exam-plan-task-name" }, item.title)),
    " ",
    h("span", { class: "sl-exam-plan-task-date" }, breakableDates(role === "due" ? format.date(item.dueDate) : t("exam.plan.dueOn", { date: format.date(item.dueDate) })))
  );
}

/**
 * The projects running in a lesson (project-runs-in-lesson-log D4), after its
 * entries and forecast: one compact line each - "Project running", its name
 * (a link where `href` is set) and its due date in words -, no entry, never
 * dragged. Null when none runs. `open(project)` answers what a click on a
 * project's name does (`workName`).
 */
export function runningLines(lesson, { open = () => null } = {}) {
  const running = lesson?.running ?? [];
  if (running.length === 0) return null;
  return h(
    "ul",
    { class: "sl-exam-plan-running" },
    running.map((project) => {
      const name = workName(project, { open: open(project), class: "sl-exam-plan-task-name" });
      return h(
        "li",
        { class: "sl-exam-plan-running-item sl-exam-brick", "data-brick": "running" },
        h("span", { class: "sl-exam-plan-tag" }, t("exam.plan.projectRunning")),
        " ",
        name,
        " ",
        h("span", { class: "sl-exam-plan-task-date" }, breakableDates(t("exam.plan.dueOn", { date: format.date(project.dueDate) })))
      );
    })
  );
}

/**
 * The held toggle of a page or text brick on a tile (quick-lesson-log D3):
 * one tap marks the entry as held or takes the mark back. A box, ✓ when held;
 * its name says what the tap does, `aria-pressed` what is.
 */
export function heldToggle(entry, label, action) {
  const name = entry.held ? t("exam.home.check.takeBack", { label }) : t("exam.home.check.markHeld", { label });
  return h(
    "button",
    { type: "button", class: `sl-exam-held-toggle${entry.held ? " is-held" : ""}`, "aria-pressed": entry.held ? "true" : "false", "aria-label": name, title: name, onClick: action },
    h("span", { "aria-hidden": "true" }, entry.held ? "✓" : "")
  );
}

/**
 * "Reached up to ..." (held-entries D4): asks in the page how far the class
 * got, optional; `confirm(text)` sends it once confirmed.
 */
export function askReachedUpTo(label, confirm) {
  const field = h("input", { type: "text", maxlength: "100", class: "sl-exam-plan-reached-field", "data-focus": "reached-field", placeholder: t("exam.plan.reachedPlaceholder") });
  const done = () => {
    dialog.close();
    return confirm(field.value);
  };
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      done();
    }
  });
  const dialog = openDialog({
    title: t("exam.plan.reachedTitle", { label }),
    class: "sl-exam-plan-reached-dialog",
    body: [h("label", { class: "sl-exam-field" }, h("span", {}, t("exam.plan.reachedQuestion")), field), h("p", { class: "sl-exam-quiet" }, t("exam.plan.reachedHint"))],
    actions: [
      button({ label: t("exam.plan.reachedConfirm"), kind: "primary", class: "sl-exam-plan-reached-confirm", action: done }),
      button({ label: t("exam.common.cancel"), class: "sl-exam-plan-reached-cancel", action: () => dialog.close() }),
    ],
  });
  field.focus();
}

/**
 * Planned graded work other than a homework (assessments-from-planning D6): a
 * short test, test, project or online test the lesson plan has here, not
 * created yet - its type and its title, never a link.
 */
export function plannedWorkBrick({ kind, title }, { forecastEntryId = null } = {}) {
  const name = plannedKindName(kind);
  return h(
    "li",
    {
      class: `sl-exam-plan-ghost ${kind === "project" ? "sl-exam-plan-task" : "sl-exam-plan-sitting"} sl-exam-brick is-planned`,
      "data-brick": "planned",
      "data-graded": kind,
      "data-forecast-entry": forecastEntryId === null ? null : String(forecastEntryId),
      "aria-label": t("exam.planned.brickName", { kind: name, title }),
    },
    h("span", { class: "sl-exam-plan-ghost-mark" }, t("exam.planned.mark")),
    " ",
    h("span", { class: "sl-exam-plan-task-line" }, h("span", { class: "sl-exam-plan-tag" }, name), " ", h("span", { class: "sl-exam-plan-task-name" }, title))
  );
}
