/**
 * The online tests' elements for teachers (`online-test`):
 *
 * - `tests`: the tests of the course the bar chose, or of every course of its
 *   school year, grouped by class and course
 * - `test-detail`: one test - its sittings, scheduling, changing and deleting
 *   them before they open, rescheduling one that is over, its snapshot in the course's language with the
 *   correct answers marked, renaming, and while nobody has written it,
 *   removing questions and deleting it; once written, taking over a question
 *   corrected in the pool as a new version, with the earlier versions'
 *   treatment and weight (written-test-question-correction)
 *
 * An offline test (`offline-test`, `exam-handout`) is listed beside them by
 * its kind, and its page shows its duration, its gradebook category, its
 * handouts - a path that no longer resolves in red - chosen in the picker,
 * their preview and solution page, the values of their variables - a name
 * without one in red - and its sittings, which are planned and
 * started from their attendance page.
 *
 * A test on paper (`offline-test-questions`) is an offline test composed
 * from pool questions instead of handouts: its page shows each group's
 * questions with their order, weight and answer lines, the print buttons of
 * each group's sheet and solution, and the correction table, in which each
 * question of each present student gets a grade from 1 to 5. Every
 * question of an online test carries a weight too (pool-quickie design D1).
 *
 * A snapshot's texts are stored markup, sanitized when the pool was imported,
 * as in the pool's preview.
 *
 * The API refuses every session not acting as a teacher; these elements only
 * draw what it answers.
 */

import { parseTime } from "../../i18n/format.js";
import {
  button,
  confirmButton,
  dangerButton,
  defineExamElement,
  ExamApiError,
  ExamElement,
  examApi,
  examMe,
  formField,
  format,
  gridArrowKeys,
  h,
  helpSection,
  linkButton,
  markRows,
  menu,
  pageHelp,
  popover,
  readOnlyFor,
  refusal,
  saveOnChange,
  saveStatus,
  t,
  undoableButton,
} from "./frame.js";
import { icon } from "./icons.js";
import { displayClass, messageLine, personLabel, personName } from "./classes.js";
import { releaseLine } from "./release.js";
import { openCreatorOf } from "./bar.js";
import { dayTimetable, defaultLength, defaultOffset, defaultPeriods, defaultStart, lessonsOn, matchPlan, matchStart, matchWindow, nextWeekday, periodTimes, planFor, startWindowFor, viennaInstant, viennaLocal } from "./periods.js";
import { minutesFor } from "./question-time.js";
import { entryName } from "./calendar-names.js";
import { withEvents } from "./event-marks.js";
import { deadlineHint, deadlineNote } from "./deadline-hint.js";
import { lessonMark, lessonText, periodPopup } from "./period-input.js";
import { pickHandout } from "./handout-picker.js";
import { testState, testTiming } from "./test-timing.js";
import { timingTone } from "./row-tone.js";
import { openEvaluation } from "./evaluation.js";
import { assignmentOption, assignmentPanel, copyAssignmentOption, courseSubmission, deleteNote } from "./submission.js";

const stateLabels = {
  scheduled: () => t("exam.tests.stateScheduled"),
  open: () => t("exam.tests.stateOpen"),
  over: () => t("exam.tests.stateOver"),
};

/** The headers of the table of a test's sittings (test-page-and-live-view D3), one literal key each. */
function sittingColumns() {
  return {
    when: t("exam.tests.sittingColumns.when"),
    duration: t("exam.tests.sittingColumns.duration"),
    who: t("exam.tests.sittingColumns.who"),
    state: t("exam.tests.sittingColumns.state"),
    actions: t("exam.tests.sittingColumns.actions"),
  };
}

/** The word of each state a test's title marks (`testState`). */
const testStateLabels = {
  draft: () => t("exam.tests.stateDraft"),
  planned: () => t("exam.tests.statePlanned"),
  running: () => t("exam.tests.stateRunning"),
  written: () => t("exam.tests.stateWritten"),
};

/** A timestamp as a teacher in Vienna reads it, in the reader's format. */
export function displayTime(iso) {
  return format.dateTime(iso);
}

/**
 * "lessons 3–4", or "lesson 3" ("3.–4. EH", "3. EH"), with the clock times as
 * its tooltip. Every period the module shows is drawn here, so none lacks its
 * times (`school-periods`, design.md, D6).
 */
export function periodLabel(periods, from, to = from) {
  return h(
    "span",
    { class: "sl-exam-periods", title: periodTimes(periods, from, to) },
    from === to ? t("exam.periods.lesson", { n: from }) : t("exam.periods.lessons", { from, to })
  );
}

/**
 * The print buttons of one resolving handout (print-offline-handout design
 * D4): Print and, where it has a solution, Print solution, each opening the
 * printed document in a new tab. `base` is the page the routes hang off
 * (`/exam/tests/1` or `/exam/sittings/4`), `missing` the handout's variables
 * without a value: while there is one, both are disabled and the names are
 * shown beside them in red. The server refuses such a print too.
 */
export function handoutPrintControls(base, handout, missing) {
  const blocked = missing.length > 0;
  const control = (solution) => {
    const label = solution ? t("exam.offline.printSolution") : t("exam.offline.printHandout");
    const className = solution ? "sl-exam-handout-print-solution" : "sl-exam-handout-print";
    return blocked
      ? button({ label, class: className, disabled: true, title: `${t("exam.offline.printBlocked")} ${missing.join(", ")}` })
      : linkButton({ label, href: `${base}/handouts/${handout.group}/${solution ? "solution/" : ""}print`, newWindow: true, class: className });
  };
  return h(
    "span",
    { class: "sl-exam-handout-prints", "data-group": handout.group },
    control(false),
    handout.hasSolution ? [" ", control(true)] : null,
    blocked
      ? h(
          "span",
          { class: "sl-exam-message sl-exam-handout-print-blocked" },
          ` ${t("exam.offline.printBlocked")} `,
          missing.flatMap((name, index) => [index ? ", " : null, h("code", { class: "sl-exam-variable-name is-missing", "data-variable": name }, name)])
        )
      : null
  );
}

/**
 * The print buttons of one group's sheet of a test on paper
 * (`offline-test-questions`): the sheet and its solution, each in a new tab.
 * `base` is the test's or the sitting's page path, whose date the print
 * carries.
 */
export function sheetPrintControls(base, group) {
  const control = (solution) =>
    linkButton({
      label: solution ? t("exam.paper.printSolution") : t("exam.paper.printSheet"),
      href: `${base}/sheets/${group}/${solution ? "solution/" : ""}print`,
      newWindow: true,
      class: solution ? "sl-exam-sheet-print-solution" : "sl-exam-sheet-print",
    });
  return h("span", { class: "sl-exam-sheet-prints", "data-group": group }, control(false), " ", control(true));
}

/** The variables of `handout` that `variables` - a test's, `{ name, value }` - hold no value for. */
function printMissing(handout, variables) {
  const without = new Set((variables ?? []).filter((variable) => variable.value === null).map((variable) => variable.name));
  return (handout.variables ?? []).filter((name) => without.has(name));
}

/**
 * A sitting's window as an element: the day and its periods when it lies on
 * period boundaries, otherwise its clock times, the end without its date when
 * it closes on the day it opens.
 */
export function displayWindow({ opensAt, closesAt }, periods = []) {
  const match = matchWindow(periods, opensAt, closesAt);
  if (match) return h("span", { class: "sl-exam-window" }, `${format.weekdayDay(opensAt)} · `, periodLabel(periods, match.from, match.to));
  const sameDay = viennaLocal(opensAt).date === viennaLocal(closesAt).date;
  return h("span", { class: "sl-exam-window" }, `${displayTime(opensAt)} – ${sameDay ? format.time(closesAt) : displayTime(closesAt)}`);
}

/**
 * The start window of an online sitting as an element (sitting-start-window
 * design D6): its day, the period it opens in when there is one, and the word
 * for the start with its clock times - `Di. 20.10. · 4. EH · Start
 * 11:00–11:10`. One that closes on another date shows both in full.
 */
export function displayStartWindow({ opensAt, closesAt }, periods = []) {
  if (viennaLocal(opensAt).date !== viennaLocal(closesAt).date) {
    return h("span", { class: "sl-exam-window sl-exam-start-window" }, t("exam.periods.start", { from: displayTime(opensAt), to: displayTime(closesAt) }));
  }
  const match = matchStart(periods, opensAt, closesAt);
  return h(
    "span",
    { class: "sl-exam-window sl-exam-start-window" },
    `${format.weekdayDay(opensAt)} · `,
    match ? [periodLabel(periods, match.n), " · "] : null,
    t("exam.periods.start", { from: format.time(opensAt), to: format.time(closesAt) })
  );
}

/**
 * A planned offline sitting, not yet started, as an element
 * (offline-sitting-periods design D5): its day, its start and end lesson when
 * the plan lies on them as the form reads it, the word for planned with its
 * clock times, and its duration - `Mo. 30.11. · 4.–6. EH · geplant
 * 10:55–13:35 · 160 Min`.
 */
export function displayPlan({ opensAt, durationS }, periods = []) {
  const minutes = Math.round(durationS / 60);
  const closesAt = new Date(Date.parse(opensAt) + durationS * 1000).toISOString();
  const match = matchPlan(periods, opensAt, minutes);
  const sameDay = viennaLocal(opensAt).date === viennaLocal(closesAt).date;
  return h(
    "span",
    { class: "sl-exam-window sl-exam-plan" },
    `${format.weekdayDay(opensAt)} · `,
    match ? [periodLabel(periods, match.from, match.to), " · "] : null,
    t("exam.periods.planned", { from: format.time(opensAt), to: sameDay ? format.time(closesAt) : displayTime(closesAt) }),
    ` · ${t("exam.periods.plannedMinutes", { minutes })}`
  );
}

/** An offline sitting's window: its plan until it is started, then the shared window it runs in. */
export function displayOfflineWindow(sitting, periods) {
  return sitting.startedAt ? displayWindow(sitting, periods) : displayPlan(sitting, periods);
}

/** A sitting's window as its kind shows it: an online sitting's start window, an offline one's plan or shared window. */
export function displaySittingWindow(sitting, periods, offline) {
  return offline ? displayOfflineWindow(sitting, periods) : displayStartWindow(sitting, periods);
}

/** "HH:MM" as minutes after midnight. */
function minutesOfTime(time) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

/** The whole minutes from `opensAt` to `closesAt`. */
function minutesBetween(opensAt, closesAt) {
  return Math.round((Date.parse(closesAt) - Date.parse(opensAt)) / 60000);
}

/** A duration field of an offline sitting, whole minutes from 1 to 600. */
function planDurationField(minutes) {
  return h("input", { type: "number", name: "durationMinutes", min: "1", max: "600", step: "1", required: true, class: "sl-exam-number", value: String(minutes) });
}

/** True when `minutes` is a duration an offline sitting can have. */
function validDuration(minutes) {
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= 600;
}

/**
 * The buttons of a sitting: its live view, in every state, and while it has
 * not ended the view for the class, which opens in a window of its own for the
 * projector.
 */
function sittingLinks(sitting, offline = false) {
  return [
    offline && !sitting.startedAt ? [" ", startButton(sitting)] : null,
    " ",
    linkButton({ label: offline ? t("exam.offline.attendanceLink") : t("exam.tests.liveViewLink"), href: `/exam/sittings/${sitting.id}/live`, class: "sl-exam-live-link" }),
    sitting.state === "over"
      ? null
      : [" ", linkButton({ label: t("exam.tests.classScreenLink"), href: `/exam/sittings/${sitting.id}/screen`, newWindow: true, class: "sl-exam-screen-link" })],
  ];
}

/**
 * Starts a planned offline sitting from the test lists, as the live view's
 * Start does: its window runs from now for the test's duration. The page is
 * loaded again to show it started; a refusal (a handout that does not
 * resolve, a variable without a value) is told beside the button.
 */
function startButton(sitting) {
  const message = h("span", { class: "sl-exam-message sl-exam-sitting-start-message", role: "status" });
  const start = button({
    label: t("exam.offline.start"),
    kind: "primary",
    class: "sl-exam-sitting-start",
    action: async () => {
      message.textContent = "";
      start.disabled = true;
      try {
        await examApi(`/sittings/${sitting.id}/start`, { method: "POST" });
        window.location.reload();
      } catch (error) {
        start.disabled = false;
        message.textContent = ` ${refusal(error)}`;
      }
    },
  });
  return [start, message];
}

const timingLabels = {
  open: () => t("exam.tests.timingOpen"),
  done: () => t("exam.tests.timingDone"),
  soon: () => t("exam.tests.timingSoon"),
  later: () => t("exam.tests.timingLater"),
};

/** The legend of the list's row colours. */
function timingLegend() {
  return h(
    "p",
    { class: "sl-exam-quiet sl-exam-legend" },
    ["open", "soon", "later", "done"].map((timing) =>
      h("span", { class: "sl-exam-legend-item", "data-timing": timing, "data-tone": timingTone[timing] }, timingLabels[timing]())
    )
  );
}

/** A list of tests, one group per course. */
class TestList extends ExamElement {
  async load() {
    const { course, class: klass, year } = this.params;
    const query = course ? `?course=${course}` : klass ? `?class=${klass}` : year ? `?year=${year}` : "";
    const [list, me] = await Promise.all([examApi(`/tests${query}`), examMe()]);
    this.periods = me.periods ?? [];
    return list;
  }

  render(list) {
    if (list.groups.length === 0) {
      return h(
        "div",
        { class: "sl-exam" },
        h(
          "p",
          {},
          list.class
            ? t("exam.tests.classWithoutCourse", { name: displayClass(list.class.name) })
            : list.year
              ? t("exam.tests.yearWithoutCourse", { year: list.year.name })
              : t("exam.tests.noYear")
        ),
        list.year ? null : h("p", {}, button({ label: t("exam.classes.createYear"), kind: "primary", class: "sl-exam-year-create", action: () => openCreatorOf("year") }))
      );
    }
    this.year = list.year;
    return h(
      "div",
      { class: "sl-exam sl-exam-tests" },
      list.groups.some((group) => group.tests.length > 0) ? timingLegend() : null,
      list.groups.map((group) => this.group(group, list.scope === "course"))
    );
  }

  /**
   * A course's projects (`project-handout`, project-handouts design D7): each
   * with its date, state and number of handouts, linking to its page, and
   * "New project" while the course weighs projects above 0 %.
   */
  projects(group) {
    if (!group.projectsInUse && group.projects.length === 0) return null;
    const form = h("div", { class: "sl-exam-project-new-form" });
    const open = () => form.replaceChildren(projectForm(group.courseId, this.year, () => form.replaceChildren(), group.events ?? []));
    return h(
      "div",
      { class: "sl-exam-tests-projects", "data-course": String(group.courseId) },
      h("h3", {}, t("exam.projects.listHeading")),
      group.projectsInUse ? h("p", { class: "sl-exam-actions" }, button({ label: t("exam.projects.newProject"), class: "sl-exam-tests-new-project", action: open })) : null,
      form,
      group.projects.length === 0
        ? h("p", { class: "sl-exam-quiet" }, t("exam.projects.noProjectYet"))
        : h(
            "ul",
            { class: "sl-exam-tests-project-list" },
            group.projects.map((project) =>
              h(
                "li",
                { "data-project": String(project.id), "data-state": project.state },
                h("a", { href: `/exam/projects/${project.id}` }, project.name),
                ` · ${t("exam.projects.dueLabel", { date: format.date(project.date) })} · ${projectStateShort(project.state)} · ${t("exam.projects.handoutCount", { count: project.handouts })}`
              )
            )
          )
    );
  }

  group(group, single) {
    const title = `${displayClass(group.className)} ${group.subject}`;
    // A new test is assembled in the pool, with this course chosen in the bar.
    const newTest = linkButton({ label: t("exam.tests.newTest"), href: `/exam/pool?course=${group.courseId}`, kind: "primary", class: "sl-exam-tests-new" });
    const offlineForm = h("div", { class: "sl-exam-offline-new-form" });
    // Only while the course uses manual or short tests (gradebook-presentations-projects design D4).
    const newOffline =
      group.offlineKinds.length === 0
        ? null
        : button({ label: t("exam.offline.newTest"), class: "sl-exam-tests-new-offline", action: () => offlineForm.replaceChildren(offlineTestForm(group.courseId, group.offlineKinds, () => offlineForm.replaceChildren())) });
    // A course without a test is one line among the others (test-page-and-live-view D11); its projects follow as before.
    if (group.tests.length === 0 && !single) {
      return h(
        "section",
        { class: "sl-exam-tests-course is-empty", "data-course": String(group.courseId) },
        h(
          "div",
          { class: "sl-exam-tests-course-empty" },
          h("a", { class: "sl-exam-tests-course-name", href: `/exam/tests?course=${group.courseId}` }, title),
          " ",
          h("span", { class: "sl-exam-quiet" }, t("exam.tests.noTestYet")),
          " ",
          h("span", { class: "sl-exam-actions" }, newTest, newOffline ? [" ", newOffline] : null)
        ),
        offlineForm,
        this.projects(group)
      );
    }
    return h(
      "section",
      { class: "sl-exam-tests-course", "data-course": String(group.courseId) },
      single ? null : h("h2", {}, h("a", { href: `/exam/tests?course=${group.courseId}` }, title)),
      h("p", { class: "sl-exam-actions" }, newTest, newOffline ? [" ", newOffline] : null),
      offlineForm,
      group.tests.length === 0
        ? h("p", { class: "sl-exam-quiet" }, t("exam.tests.noTestYet"))
        : markRows(
            h(
              "table",
              { class: "sl-exam-table" },
              h("thead", {}, h("tr", {}, h("th", {}, t("exam.tests.columnTest")), h("th", {}, t("exam.tests.columnQuestions")), h("th", {}, t("exam.tests.columnSittings")), h("th", {}, t("exam.tests.columnSubmitted")))),
              h(
                "tbody",
                {},
                group.tests.map((test) => {
                  const timing = testTiming(test);
                  return h(
                    "tr",
                    { "data-test": String(test.id), "data-kind": test.kind, "data-timing": timing, "data-tone": timingTone[timing], title: timingLabels[timing]() },
                    h(
                      "td",
                      {},
                      h("a", { href: `/exam/tests/${test.id}` }, test.name),
                      test.kind === "offline" ? [" ", kindMarker(), handoutPaths(test.handouts)] : null
                    ),
                    test.kind === "offline" && !test.paper
                      ? h("td", { class: "sl-exam-quiet" }, "–")
                      : test.questions === 0
                        ? h("td", { class: "sl-embed-error", title: t("exam.tests.noQuestions") }, "0")
                        : h("td", {}, String(test.questions)),
                    h(
                      "td",
                      {},
                      test.sittings.length === 0
                        ? h("span", { class: "sl-exam-quiet" }, t("exam.tests.noneYet"))
                        : h(
                            "ul",
                            { class: "sl-exam-tests-sittings" },
                            test.sittings.map((sitting) =>
                              h(
                                "li",
                                { "data-state": sitting.state },
                                sitting.makeup ? `${t("exam.tests.makeupPrefix")} ` : null,
                                displaySittingWindow(sitting, this.periods, test.kind === "offline"),
                                ` · ${offlineState(test.kind, sitting)}`,
                                sittingLinks(sitting, test.kind === "offline")
                              )
                            )
                          )
                    ),
                    h("td", {}, test.kind === "offline" ? "–" : String(test.submitted))
                  );
                })
              )
            )
          ),
      this.projects(group)
    );
  }
}

defineExamElement("tests", TestList);

/**
 * The form that creates a project for a course from its list of tests
 * (`project-handout`): a name and a due date in the school year, sent to the
 * gradebook's column route, so it is a project of the sheet like any other.
 * Its page opens after.
 */
function projectForm(courseId, year, close, events = []) {
  const name = h("input", { type: "text", name: "name", maxlength: "100", required: true, class: "sl-exam-project-new-name" });
  const date = h("sl-date-input", { name: "date", required: true, min: year?.startsOn ?? "", max: year?.endsOn ?? "", class: "sl-exam-project-new-date" });
  // The events the course sees, marked in the grid, and the hint after the grade deadline (`calendar-events`).
  date.marks = withEvents(null, events, t);
  const message = h("p", { class: "sl-exam-message", role: "status" });
  return h(
    "form",
    {
      class: "sl-exam-project-new",
      onSubmit: async (event) => {
        event.preventDefault();
        try {
          const column = await examApi(`/courses/${courseId}/assessments`, { method: "POST", body: { kind: "project", name: name.value, date: date.value } });
          window.location.assign(`/exam/projects/${column.id}`);
        } catch (error) {
          message.textContent = refusal(error);
        }
      },
    },
    h("h3", {}, t("exam.projects.newProject")),
    formField({ label: t("exam.projects.nameLabel"), field: name }),
    formField({ label: t("exam.projects.dueDate"), field: date, beside: year ? deadlineHint(date, events, year) : null }),
    h("p", {}, h("button", { type: "submit", class: "sl-exam-primary" }, t("exam.projects.create")), " ", h("button", { type: "button", class: "sl-exam-action", onClick: close }, t("exam.tests.cancel"))),
    message
  );
}

/** A project's state in a list, without its time (`project-handout`). */
export function projectStateShort(state) {
  return state === "running" ? t("exam.projects.stateRunning") : state === "ended" ? t("exam.projects.stateEnded") : t("exam.projects.stateNotStarted");
}

/** The marker of an offline test in a list. */
function kindMarker() {
  return h("span", { class: "sl-exam-kind-offline", title: t("exam.offline.kindNote") }, t("exam.offline.kind"));
}

/** A sitting's state as a list shows it; an offline one not yet started is "not started". */
function offlineState(kind, sitting) {
  return kind === "offline" && !sitting.startedAt ? t("exam.offline.notStarted") : stateLabels[sitting.state]();
}

/** A test's handout paths, each in red when no file is there any more. */
function handoutPaths(handouts = []) {
  if (handouts.length === 0) return null;
  return h(
    "span",
    { class: "sl-exam-handout-paths" },
    handouts.map((handout) => [
      " ",
      h(
        "code",
        {
          class: handout.resolves ? "sl-exam-handout-path" : "sl-exam-handout-path is-broken",
          "data-group": handout.group,
          title: handout.resolves ? null : t("exam.offline.handoutBroken"),
        },
        `${handout.group}: ${handout.path}`
      ),
    ])
  );
}

/**
 * The form that creates an offline test for a course: its name or the
 * handout it takes its name from, its duration and whether it counts as a
 * test or a short test, of the `kinds` the course uses. With a handout
 * chosen the name may stay empty: the field shows the handout's title, and
 * the test follows its handouts (`offline-test`, offline-test-named-by-handout
 * D4). The server decides the stored name. Its page opens after.
 */
function offlineTestForm(courseId, kinds, close) {
  const name = h("input", { type: "text", name: "name", maxlength: "80" });
  // The handout chosen as handout A, `{ path, title }`, or null.
  let handout = null;
  const handoutLine = h("div", { class: "sl-exam-field sl-exam-offline-new-handout" });
  const choose = async () => {
    const picked = await pickHandout(courseId, { detail: true });
    if (picked === null) return;
    handout = picked;
    sync();
  };
  /** The handout line, the name's placeholder, and whether the form can be sent: a name or a handout is needed. */
  function sync() {
    name.placeholder = handout?.title ?? "";
    name.setCustomValidity(name.value.trim() === "" && handout === null ? t("exam.offline.nameOrHandout") : "");
    handoutLine.replaceChildren(
      handout === null
        ? button({ label: t("exam.offline.chooseHandout"), class: "sl-exam-handout-add", action: choose })
        : h(
            "div",
            { class: "sl-exam-field-line" },
            h("strong", {}, t("exam.offline.handoutLabel", { group: "A" })),
            h("code", { class: "sl-exam-handout-path" }, handout.path),
            button({ label: t("exam.offline.changeHandout"), class: "sl-exam-handout-change", action: choose }),
            button({
              label: t("exam.offline.removeHandout"),
              class: "sl-exam-handout-remove",
              action: () => {
                handout = null;
                sync();
              },
            })
          )
    );
    name.judge?.();
  }
  // Before `formField` adds its own listener, so the field is judged by what holds now.
  name.addEventListener("input", sync);
  const minutes = h("input", { type: "number", name: "durationMinutes", min: "1", max: "600", required: true, value: "50", class: "sl-exam-number" });
  const labels = { test: t("exam.offline.countsAsTest"), shorttest: t("exam.offline.countsAsShortTest") };
  const kind = h("select", { name: "gradebookKind" }, kinds.map((value) => h("option", { value }, labels[value])));
  const message = h("p", { class: "sl-exam-message", role: "status" });
  // In a course bound to the submission platform: its column's assignment, ticked (`submission-platform`).
  let option = assignmentOption(null);
  const optionHolder = h("div", { class: "sl-exam-submission-option-holder" });
  courseSubmission(courseId)
    .then((submission) => {
      option = assignmentOption(submission);
      optionHolder.replaceChildren(...option.nodes.filter(Boolean));
    })
    .catch(() => {});
  const nameField = formField({ label: t("exam.tests.nameLabel"), hint: t("exam.offline.nameFollowsHint"), field: name });
  sync();
  return h(
    "form",
    {
      class: "sl-exam-offline-new",
      onSubmit: async (event) => {
        event.preventDefault();
        try {
          const test = await examApi(`/courses/${courseId}/offline-tests`, {
            method: "POST",
            body: {
              // An empty name is left out: the test then follows its handout.
              ...(name.value.trim() === "" ? {} : { name: name.value }),
              ...(handout === null ? {} : { handoutA: handout.path }),
              durationMinutes: Number(minutes.value),
              gradebookKind: kind.value,
              ...option.body(),
            },
          });
          window.location.assign(`/exam/tests/${test.id}`);
        } catch (error) {
          message.textContent = refusal(error);
        }
      },
    },
    h("h3", {}, t("exam.offline.newTest")),
    nameField,
    handoutLine,
    formField({ label: t("exam.offline.durationLabel"), field: minutes }),
    formField({ label: t("exam.offline.gradebookKindLabel"), field: kind }),
    optionHolder,
    h("p", {}, h("button", { type: "submit", class: "sl-exam-primary" }, t("exam.offline.create")), " ", h("button", { type: "button", class: "sl-exam-action", onClick: close }, t("exam.tests.cancel"))),
    message
  );
}

/** Stored, sanitized markup as a node. */
function storedMarkup(html, className) {
  const container = h("div", { class: className });
  container.innerHTML = html;
  return container;
}

/** Where a copy's page learns which questions were left out (copy-test-to-course design D2). */
const leftOutKey = "sl-exam-copy-left-out";

/** The course the bar has chosen on this page, or null. */
function barCourse() {
  const value = document.querySelector('.sl-exam-bar select[data-position="course"]')?.value;
  return value ? Number(value) : null;
}

/**
 * The form that copies `test` into a course (`test-copy`, design D4): the
 * target among `targets.years` - preset to the bar's course when it is
 * another one, otherwise to the test's own -, the new name, and for an
 * offline test the gradebook category of those the target uses, preset to
 * the test's. The copy's page opens after, naming what was left out once.
 */
function copyForm(test, targets, close) {
  const courses = new Map();
  for (const year of targets.years) for (const klass of year.classes) for (const course of klass.courses) courses.set(course.id, course);
  const message = h("p", { class: "sl-exam-message", role: "status" });
  if (courses.size === 0) {
    return h("div", { class: "sl-exam-test-copy-form" }, h("p", {}, t("exam.tests.copyNoTargets")), h("p", {}, button({ label: t("exam.tests.cancel"), action: close })));
  }
  const target = h(
    "select",
    { name: "courseId", class: "sl-exam-test-copy-target" },
    targets.years.map((year) =>
      year.classes.map((klass) =>
        h(
          "optgroup",
          { label: `${year.name} · ${displayClass(klass.name)}` },
          klass.courses.map((course) => h("option", { value: String(course.id) }, `${displayClass(klass.name)} ${course.subject}`))
        )
      )
    )
  );
  const chosen = barCourse();
  const preset = chosen !== null && chosen !== test.course.id && courses.has(chosen) ? chosen : courses.has(test.course.id) ? test.course.id : null;
  if (preset !== null) target.value = String(preset);
  const name = h("input", { type: "text", name: "name", value: test.name, maxlength: "80", required: true, class: "sl-exam-test-copy-name" });
  const offline = test.kind === "offline";
  const labels = { test: t("exam.offline.countsAsTest"), shorttest: t("exam.offline.countsAsShortTest") };
  const kind = h("select", { name: "gradebookKind", class: "sl-exam-test-copy-kind" });
  const kindNote = h("span", { class: "sl-exam-message" });
  const submit = h("button", { type: "submit", class: "sl-exam-primary" }, t("exam.tests.copySubmit"));
  // The categories follow the target: only those it uses, the test's own when it is one of them.
  const drawKinds = () => {
    if (!offline) return;
    const kinds = courses.get(Number(target.value))?.offlineKinds ?? [];
    const previous = kind.value || test.gradebookKind;
    kind.replaceChildren(...kinds.map((value) => h("option", { value }, labels[value])));
    if (kinds.includes(previous)) kind.value = previous;
    kind.hidden = kinds.length === 0;
    kindNote.textContent = kinds.length === 0 ? t("exam.errors.tests.copyNoCategory") : "";
    submit.disabled = kinds.length === 0;
  };
  target.addEventListener("change", drawKinds);
  drawKinds();
  // An offline copy into a bound course gets its own assignment, ticked (`submission-platform`).
  const option = offline ? copyAssignmentOption() : null;
  if (option) {
    target.addEventListener("change", () => option.target(Number(target.value)));
    option.target(Number(target.value));
  }
  return h(
    "form",
    {
      class: "sl-exam-test-copy-form",
      onSubmit: async (event) => {
        event.preventDefault();
        const body = { courseId: Number(target.value), name: name.value };
        if (offline) Object.assign(body, { gradebookKind: kind.value }, option.body());
        try {
          const copy = await examApi(`/tests/${test.id}/copy`, { method: "POST", body });
          try {
            if (copy.leftOut?.length > 0) window.sessionStorage.setItem(leftOutKey, JSON.stringify({ test: copy.id, leftOut: copy.leftOut }));
          } catch {
            // Without session storage the copy's page names nothing.
          }
          // The copy's page has its course chosen in the bar.
          window.location.assign(`/exam/tests/${copy.id}`);
        } catch (error) {
          message.textContent = refusal(error);
        }
      },
    },
    h("h3", {}, t("exam.tests.copyHeading")),
    formField({ label: t("exam.tests.copyTarget"), field: target }),
    formField({ label: t("exam.tests.nameLabel"), field: name }),
    offline ? formField({ label: t("exam.offline.gradebookKindLabel"), field: kind, beside: kindNote }) : null,
    option ? option.nodes : null,
    h("p", {}, submit, " ", h("button", { type: "button", class: "sl-exam-action", onClick: close }, t("exam.tests.cancel"))),
    message
  );
}

/** The questions left out of the copy just made, shown once on its page (copy-test-to-course design D2). */
function leftOutNotice(test) {
  let stored = null;
  try {
    stored = JSON.parse(window.sessionStorage.getItem(leftOutKey) ?? "null");
    if (stored?.test === test.id) window.sessionStorage.removeItem(leftOutKey);
  } catch {
    return null;
  }
  if (stored?.test !== test.id || !Array.isArray(stored.leftOut) || stored.leftOut.length === 0) return null;
  const reasons = { deleted: t("exam.tests.copyReasonDeleted"), retired: t("exam.tests.copyReasonRetired"), freetext: t("exam.tests.copyReasonFreetext") };
  return h(
    "div",
    { class: "sl-exam-test-copy-left-out", role: "status" },
    h("p", {}, t("exam.tests.copyLeftOut", { count: stored.leftOut.length })),
    h("ul", {}, stored.leftOut.map((entry) => h("li", {}, `${entry.name} – ${reasons[entry.reason] ?? entry.reason}`)))
  );
}

/** What discarding a test asks first, here and in the live view: `count` results go, the test stays. */
export function discardDanger(name, count) {
  return {
    title: t("exam.danger.discardTitle", { name }),
    losses: [count > 0 ? t("exam.danger.results", { count }) : null],
    note: t("exam.danger.discardNote"),
    confirm: count > 0 ? t("exam.danger.resultsConfirm", { count }) : t("exam.live.discard"),
  };
}

/** A snapshot row's answers in their order, the correct ones marked. */
function answerList(answers, en) {
  return h(
    "ol",
    { class: "sl-exam-pool-answers" },
    answers.map((answer) =>
      h(
        "li",
        { class: answer.correct ? "is-correct" : "" },
        h("span", { class: "sl-exam-pool-mark", "aria-label": answer.correct ? t("exam.tests.correct") : t("exam.tests.wrong") }, answer.correct ? "✓" : "✗"),
        storedMarkup(en ? answer.textEn : answer.textDe, "sl-exam-pool-answer")
      )
    )
  );
}

/** The labels of an earlier version's treatments (written-test-question-correction design D3). */
const treatmentLabels = {
  graded: () => t("exam.tests.correction.graded"),
  corrected: () => t("exam.tests.correction.corrected"),
  credited: () => t("exam.tests.correction.credited"),
};

/** A weight field from `min` to 10, as the page's other weight fields. */
function weightField(name, value, min, label) {
  return h("input", { type: "number", min: String(min), max: "10", step: "1", class: "sl-exam-number sl-exam-question-weight-field", name, value: String(value), "aria-label": label });
}

/**
 * The form that takes over a pool correction of the written test's
 * `question` (written-test-question-correction design D2-D4): how the
 * earlier version counts - "by the corrected solution" offered only when the
 * pool question has the same type and number of answers -, the earlier and
 * the new version's weight, and how many attempts are graded again. When no
 * attempt holds the question, the correction simply replaces it.
 */
function correctionForm(test, question, done, close) {
  const message = h("p", { class: "sl-exam-message", role: "status" });
  const held = question.attempts ?? 0;
  const replaces = held === 0;
  const radios = Object.keys(treatmentLabels).map((value) => {
    const disabled = value === "corrected" && !question.poolMatches;
    return h(
      "label",
      { class: `sl-exam-test-correction-treatment${disabled ? " is-disabled" : ""}` },
      h("input", { type: "radio", name: "treatment", value, checked: value === "graded", disabled }),
      " ",
      treatmentLabels[value](),
      disabled ? h("span", { class: "sl-exam-quiet" }, ` (${t("exam.tests.correction.noMatch")})`) : null
    );
  });
  const earlier = weightField("earlierWeight", question.weight, 0, t("exam.tests.correction.earlierWeight"));
  const current = weightField("weight", question.weight, 1, t("exam.tests.correction.newWeight"));
  return h(
    "form",
    {
      class: "sl-exam-test-correction-form",
      onSubmit: async (event) => {
        event.preventDefault();
        const body = { weight: Number(current.value) };
        if (!replaces) {
          body.treatment = radios.map((label) => label.querySelector("input")).find((input) => input.checked)?.value ?? "graded";
          body.earlierWeight = Number(earlier.value);
        }
        try {
          done(await examApi(`/tests/${test.id}/questions/${question.id}/correction`, { method: "POST", body }));
        } catch (error) {
          message.textContent = refusal(error);
        }
      },
    },
    h("h4", {}, t("exam.tests.correction.heading")),
    h("p", {}, replaces ? t("exam.tests.correction.replaces") : t("exam.tests.correction.newVersion")),
    replaces
      ? null
      : [
          h("fieldset", {}, h("legend", {}, t("exam.tests.correction.treatmentLegend", { count: held })), radios.map((radio) => h("p", {}, radio))),
          formField({ label: t("exam.tests.correction.earlierWeight"), field: earlier }),
        ],
    formField({ label: t("exam.tests.correction.newWeight"), field: current }),
    replaces ? null : h("p", { class: "sl-exam-quiet sl-exam-test-correction-regraded" }, t("exam.tests.correction.regraded", { count: held })),
    h("p", {}, h("button", { type: "submit", class: "sl-exam-primary" }, t("exam.tests.correction.submit")), " ", h("button", { type: "button", class: "sl-exam-action", onClick: close }, t("exam.tests.cancel"))),
    message
  );
}

/**
 * What the date field of a sitting form marks (`course-timetable`, design
 * D6): each day of the course's school year on whose weekday the course has a
 * lesson, `own` when the reader teaches one then, with the lessons by name.
 * A day whose every lesson the course's `timeOff` cancels is `off`, named by
 * the entry (`school-calendar`, design D9); a day that keeps a lesson keeps
 * its mark, the cancelled ones named in its title. Null for a course without
 * lessons.
 */
function lessonDays(lessons, { startsOn, endsOn }, timeOff = []) {
  if (lessons.length === 0) return null;
  return (iso) => {
    const held = iso < startsOn || iso > endsOn ? [] : lessonsOn(lessons, iso, timeOff);
    if (held.length === 0) return null;
    const kept = held.filter((lesson) => !lesson.cancelled);
    if (kept.length === 0) return { tone: "off", title: t("exam.timetable.offNamed", { name: entryName(held[0].cancelled, t) }) };
    const byName = new Map();
    for (const lesson of kept) {
      const name = lessonText(lesson);
      byName.set(name, [...(byName.get(name) ?? []), lesson.n]);
    }
    const cancelled = [...new Map(held.filter((lesson) => lesson.cancelled).map((lesson) => [lesson.n, lesson.cancelled]))];
    return {
      tone: kept.some((lesson) => lesson.mine) ? "own" : "other",
      title: [
        ...[...byName].map(([subject, numbers]) => t("exam.timetable.dayTitle", { subject, list: numbers.join(", "), count: numbers.length })),
        ...cancelled.map(([n, entry]) => t("exam.timetable.lessonCancelled", { n, name: entryName(entry, t) })),
      ].join(" · "),
    };
  };
}

/** One test for its teacher. */
class TestDetail extends ExamElement {
  async load() {
    const [test, me] = await Promise.all([examApi(`/tests/${this.params.test}`), examMe()]);
    this.periods = me.periods ?? [];
    this.admin = me.admin === true;
    // Kept from here: the answers of later saves, which the page is redrawn from, carry no lessons (`course-timetable`).
    this.lessons = test.course.lessons ?? [];
    this.classLessons = test.course.classLessons ?? [];
    // The time off the course sees and that of the class's other courses (`school-calendar`).
    this.timeOff = test.course.timeOff ?? [];
    this.otherTimeOff = test.course.otherTimeOff ?? [];
    // The events the course sees and its year's semesters, for the date picker and the grade-deadline hint (`calendar-events`).
    this.events = test.course.events ?? [];
    this.semesters = { startsOn: test.course.startsOn, summerStartsOn: test.course.summerStartsOn, endsOn: test.course.endsOn };
    const klass = await examApi(`/classes/${test.course.classId}`);
    this.roster = klass.roster.filter((entry) => !entry.leftAt);
    return test;
  }

  /**
   * The names of `usernames`, comma-separated, a Matura candidate of the
   * test's course marked (`exam-participant-role`); a username off the roster
   * as it is.
   */
  participantNames(usernames) {
    const subject = this.test.course.subject.toLowerCase();
    const entries = new Map(this.roster.map((entry) => [entry.username, entry]));
    return usernames.flatMap((username, index) => {
      const entry = entries.get(username);
      return [index ? ", " : null, entry ? personName(entry, entry.examParticipantIn?.includes(subject) === true) : username];
    });
  }

  /** A sitting's participants for its summary, the retakes among them marked (makeup-for-everyone-not-written D5). */
  sittingParticipants(sitting) {
    const names = sitting.makeup || sitting.participants.length < this.roster.length ? this.participantNames(sitting.participants) : t("exam.tests.wholeClassLower");
    const retakes = sitting.retakes ?? [];
    return retakes.length === 0 ? names : [names, h("span", { class: "sl-exam-quiet sl-exam-sitting-retake-list" }, ` · ${t("exam.tests.retakeMarker")}: `, this.participantNames(retakes))];
  }

  /**
   * What a make-up's form shows instead of a choice of participants
   * (makeup-for-everyone-not-written design D5): the students who have
   * written, each with a box that marks them to write the test again, ticked
   * for the current retakes of `sitting`. Answers the element - null when
   * nobody has written - and a reader of the ticked usernames.
   */
  retakeChoice(test, sitting) {
    const ticked = new Set(sitting?.retakes ?? []);
    const written = test.written ?? [];
    const element =
      written.length === 0
        ? null
        : h(
            "div",
            { class: "sl-exam-sitting-retakes" },
            // Those who have not written are in the make-up anyway; only the retakes are ticked here.
            h("p", { class: "sl-exam-quiet sl-exam-makeup-automatic" }, t("exam.tests.makeupAutomatic")),
            h("p", {}, t("exam.tests.writtenHeading")),
            h(
              "ul",
              { class: "sl-exam-sitting-people" },
              written.map((username) =>
                h("li", {}, h("label", {}, h("input", { type: "checkbox", name: "retake", value: username, checked: ticked.has(username) }), " ", this.participantNames([username])))
              )
            )
          );
    return { element, retakes: () => (element ? [...element.querySelectorAll("input[name=retake]:checked")].map((input) => input.value) : []) };
  }

  /**
   * The test's state as its title marks it (test-page-and-live-view D2): the
   * word - draft, planned, running, written - in a mark beside the page's
   * name, in the row colours of the list of tests. Written into the page's
   * own heading, as `pageHelp` writes its "?" there.
   */
  markTitle(test) {
    const heading = document.querySelector("#markdown-content h1");
    if (!heading) return;
    const state = testState(test);
    const tone = state === "running" ? "bad" : state === "written" ? "good" : timingTone[testTiming(test)];
    heading.querySelector(".sl-exam-state")?.remove();
    const mark = h("span", { class: "sl-exam-state", "data-state": state, "data-tone": tone }, testStateLabels[state]());
    const help = heading.querySelector(".sl-exam-help");
    if (help) help.before(mark, " ");
    else heading.append(" ", mark);
  }

  /**
   * The head of a test's page (test-page-and-live-view D2): the state mark at
   * the title, one line `meta`, one line of `actions` ending in the menu of
   * the rarer and the dangerous actions, and below it the place where Copy to
   * a course opens its form. Explanations are the actions' tooltips.
   */
  recordHead(test, { meta, actions }) {
    this.markTitle(test);
    this.copySlot = h("div", { class: "sl-exam-test-copy-slot", "data-sl-reads": "" });
    this.testMenu = this.headMenu(test);
    return h(
      "div",
      { class: "sl-exam-record-head" },
      h("p", { class: "sl-exam-quiet sl-exam-test-head" }, meta),
      h("div", { class: "sl-exam-actions sl-exam-test-actions" }, actions, this.testMenu),
      this.copySlot
    );
  }

  /**
   * The head's menu: Rename, Copy to a course, Discard test… while the server
   * would discard it now (makeup-for-everyone-not-written design D4), and
   * Delete test… while the teacher may delete it - asked inside the menu for
   * an unwritten test, in the dialog that names the attempts for a written
   * one, which only an admin deletes. A closed year offers Copy alone; the
   * menu itself only shows something there, so it stays open to a click.
   */
  headMenu(test) {
    const closed = test.course.yearClosed === true;
    const holder = menu({
      label: t("exam.tests.menu"),
      class: "sl-exam-test-menu",
      items: () => [
        { key: "rename", label: t("exam.tests.renameItem"), class: "sl-exam-test-rename", hidden: closed, action: () => this.openRename(test, holder) },
        { key: "copy", label: t("exam.tests.copyItem"), class: "sl-exam-test-copy", action: () => this.openCopy(test) },
        {
          key: "discard",
          label: t("exam.tests.discardItem"),
          class: "sl-exam-test-discard",
          hidden: closed || !test.discard?.allowed,
          danger: {
            describe: () => discardDanger(test.name, test.discard.results),
            action: () => examApi(`/tests/${test.id}/discard`, { method: "POST", body: { attempts: test.discard.results } }),
            done: () => this.reload(),
            onRefused: async (error) => {
              if (error instanceof ExamApiError && error.status === 409) test.discard = (await examApi(`/tests/${test.id}`)).discard;
            },
          },
        },
        this.deleteItem(test, closed),
      ],
    });
    holder.dataset.slReads = "";
    return holder;
  }

  /**
   * Rename, in a small form beside the menu: the name and Save; a refusal is
   * told inside it. An offline test with a handout, not on paper, may be saved
   * with an empty name and then follows its handouts; one that follows opens
   * with the field empty and its name as the placeholder
   * (offline-test-named-by-handout D5).
   */
  openRename(test, holder) {
    const canFollow = test.kind === "offline" && !test.paper && test.handouts.length > 0;
    const follows = canFollow && test.nameFromHandout === true;
    const name = h("input", {
      type: "text",
      name: "name",
      value: follows ? "" : test.name,
      placeholder: follows ? test.name : null,
      maxlength: "80",
      required: canFollow ? null : true,
      class: "sl-exam-test-rename-name",
    });
    const message = h("p", { class: "sl-exam-message", role: "status" });
    let open = null;
    const form = h(
      "form",
      {
        class: "sl-exam-test-rename-form",
        onSubmit: async (event) => {
          event.preventDefault();
          message.textContent = "";
          if (await this.change({ name: name.value }, { renamed: true, message })) {
            open.close();
            this.testMenu?.trigger.focus();
          }
        },
      },
      formField({ label: t("exam.tests.nameLabel"), hint: canFollow ? t("exam.offline.nameFollowsHint") : null, field: name }),
      h(
        "p",
        { class: "sl-exam-actions" },
        h("button", { type: "submit", class: "sl-exam-action sl-exam-action-primary sl-exam-test-rename-save" }, t("exam.tests.save")),
        button({ label: t("exam.tests.cancel"), action: () => {
          open.close();
          holder.trigger.focus();
        } })
      ),
      message
    );
    open = popover({ anchor: holder.trigger, host: holder, content: form, label: t("exam.tests.renameItem"), class: "sl-exam-rename-popover", returnFocus: holder.trigger });
    name.focus();
    name.select();
  }

  /**
   * Copy to a course (`test-copy`, copy-test-to-course design D4), in every
   * state of the test and in a closed year too: its form opens right below
   * the head with the courses the server offers.
   */
  async openCopy(test) {
    try {
      const targets = await examApi(`/tests/${test.id}/copy-targets`);
      this.copySlot.replaceChildren(copyForm(test, targets, () => this.copySlot.replaceChildren()));
    } catch (error) {
      this.copySlot.replaceChildren(h("p", { class: "sl-exam-message", role: "status" }, refusal(error)));
    }
    this.copySlot.scrollIntoView({ block: "nearest" });
    this.copySlot.querySelector("select, input")?.focus({ preventScroll: true });
  }

  /** The page's heading takes a new name; the state mark follows with the page drawn again. */
  retitle(test) {
    const heading = document.querySelector("#markdown-content h1");
    if (!heading) return;
    const help = heading.querySelector(".sl-exam-help");
    heading.replaceChildren(test.name, ...(help ? [" ", help] : []));
  }

  render(test) {
    this.test = test;
    this.message = h("p", { class: "sl-exam-message", role: "status" });
    this.sittingLines = new Map();
    if (test.kind === "offline") return this.renderOffline(test);
    const course = test.course;
    const en = course.language === "en";
    return readOnlyFor({ name: course.yearName, closed: course.yearClosed }, h(
      "div",
      { class: "sl-exam sl-exam-test" },
      this.recordHead(test, {
        meta: [
          h("a", { href: `/exam/tests?course=${course.id}` }, `${displayClass(course.className)} ${course.subject}`),
          ` (${course.yearName}) · ${en ? t("exam.classes.languageEnglish") : t("exam.classes.languageGerman")} · ${t("exam.tests.questionCount", { count: test.questions.length })} · `,
          h("span", { class: "sl-exam-test-total-weight" }, t("exam.paper.totalWeight", { weight: test.totalWeight?.A ?? test.questions.length })),
          " · ",
          test.started ? t("exam.tests.writtenBy", { started: test.attempts.started, submitted: test.attempts.submitted }) : t("exam.tests.notWrittenYet"),
        ],
        // Preview and the solution only open a page, in a closed year too; their notes are their tooltips.
        actions: [
          linkButton({ label: t("exam.tests.tryAsStudent"), href: `/exam/tests/${test.id}/preview`, newWindow: true, title: t("exam.tests.tryAsStudentNote"), class: "sl-exam-test-preview sl-exam-explained" }),
          linkButton({ label: t("exam.tests.boardSolution"), href: `/exam/tests/${test.id}/solution`, newWindow: true, title: t("exam.tests.boardSolutionNote"), class: "sl-exam-test-solution sl-exam-explained" }),
          test.started || course.yearClosed ? null : linkButton({ label: t("exam.tests.addFromPool"), href: `/exam/pool?course=${course.id}`, class: "sl-exam-test-add" }),
          this.evaluationAction(test),
        ],
      }),
      // Weights and an earlier version's treatment are saved as they change.
      !course.yearClosed && test.questions.some((question) => !test.started || question.versions?.length > 0) ? h("p", {}, saveStatus()) : null,
      leftOutNotice(test),
      this.message,
      this.sittingsSection(test),
      h("h2", {}, t("exam.tests.questionsHeading")),
      test.started
        ? h(
            "p",
            { class: "sl-exam-quiet" },
            this.admin
              ? t("exam.tests.writtenAdminNote")
              : t("exam.tests.writtenNote")
          )
        : null,
      test.questions.length === 0 ? h("p", { class: "sl-exam-test-empty", role: "status" }, t("exam.tests.noQuestions")) : null,
      // Attempts that hold an earlier version have a total of their own (written-test-question-correction).
      test.questions.some((question) => question.versions?.length > 0) ? h("p", { class: "sl-exam-quiet sl-exam-test-own-total" }, t("exam.tests.correction.ownTotal")) : null,
      h(
        "ol",
        { class: "sl-exam-test-questions" },
        test.questions.map((question) =>
          h(
            "li",
            { "data-question": String(question.id), lang: course.language },
            h("h3", {}, en ? question.nameEn : question.nameDe),
            this.correctionMark(test, question),
            // A version added by a correction keeps its weight open until an attempt holds it.
            this.weightControl(test, question, test.started && !(question.versions?.length > 0 && question.attempts === 0)),
            question.versions?.length > 0 ? h("p", { class: "sl-exam-quiet sl-exam-test-version-held" }, t("exam.tests.correction.currentHeld", { count: question.attempts })) : null,
            storedMarkup(en ? question.textEn : question.textDe, "sl-exam-pool-text"),
            answerList(question.answers, en),
            this.earlierVersions(test, question),
            test.questions.length === 1
              ? null
              : !test.started
                ? this.removeButton(test, question, {
                    // A copy whose pool question was deleted has no id left to choose it by.
                    questionIds: test.questions.map((candidate) => candidate.questionId).filter((id) => id !== question.questionId && id !== null),
                  })
                : this.admin
                  ? // An admin's removal from a written test, by the snapshot row - its pool question may be gone.
                    dangerButton({
                      class: "sl-exam-test-remove sl-exam-admin",
                      label: t("exam.tests.removeQuestion"),
                      describe: () => ({
                        title: t("exam.danger.questionTitle", { name: en ? question.nameEn : question.nameDe }),
                        losses: [t("exam.danger.questionScores", { count: test.attempts.submitted })],
                        confirm: t("exam.danger.questionConfirm"),
                      }),
                      action: () => examApi(`/tests/${test.id}/questions/${question.id}`, { method: "DELETE" }),
                      done: (changed) => this.show(this.render(changed)),
                    })
                  : null
          )
        )
      )
    ));
  }

  /**
   * The test's sittings with their windows, durations, participants and
   * states, and the form that schedules one - the first for the whole class or
   * chosen students, every later one a make-up for everybody who has not
   * written, with the first one's duration. A sitting that has not opened can be changed or
   * deleted; one that is over can be rescheduled - with attempts by an admin
   * only, since they are deleted.
   */
  sittingsSection(test) {
    const table =
      test.sittings.length === 0
        ? h("p", { class: "sl-exam-quiet" }, t("exam.tests.noSittingYet"))
        : this.sittingsTable(
            test.sittings.map((sitting) => ({
              sitting,
              state: sitting.state,
              when: displayStartWindow(sitting, this.periods),
              who: this.sittingParticipants(sitting),
              stateText: [stateLabels[sitting.state](), sitting.state === "over" ? ` · ${t("exam.tests.submittedCount", { count: sitting.attempts })}` : null],
              actions: [
                sittingLinks(sitting),
                sitting.state === "scheduled"
                  ? [
                      " ",
                      h("button", { type: "button", class: "sl-exam-action sl-exam-sitting-edit", onClick: () => this.editSitting(test, sitting) }, t("exam.tests.change")),
                      " ",
                      confirmButton({
                        class: "sl-exam-sitting-delete",
                        label: t("exam.tests.delete"),
                        armed: t("exam.tests.deleteSittingArmed"),
                        action: () => this.deleteSitting(sitting),
                      }),
                    ]
                  : null,
                sitting.state === "over" && (sitting.attempts === 0 || this.admin)
                  ? [
                      " ",
                      h(
                        "button",
                        {
                          type: "button",
                          class: sitting.attempts === 0 ? "sl-exam-action sl-exam-sitting-reschedule" : "sl-exam-action sl-exam-sitting-reschedule sl-exam-admin",
                          onClick: () => this.editSitting(test, sitting, true),
                        },
                        t("exam.tests.reschedule")
                      ),
                    ]
                  : null,
              ],
            })),
            this.makeupRow(test)
          );
    this.sittingForm = h("div", { class: "sl-exam-sitting-form" });
    this.drawSittingForm(test, null);
    return h("section", { class: "sl-exam-test-sittings-section" }, h("h2", {}, t("exam.tests.sittingsHeading")), table, this.sittingForm);
  }

  /**
   * The sittings as a table (test-page-and-live-view D3): when, duration,
   * who, state and actions, one row per sitting with its `data-sitting` and
   * `data-state`, and below each a row across all columns for what is
   * answered about it, hidden while empty. `extra` is a last row, the
   * make-up's, or null.
   */
  sittingsTable(rows, extra = null) {
    const columns = sittingColumns();
    return h(
      "table",
      { class: "sl-exam-table sl-exam-test-sittings" },
      h("thead", {}, h("tr", {}, Object.entries(columns).map(([column, label]) => h("th", { scope: "col", class: `sl-exam-sitting-${column}-head` }, label)))),
      h(
        "tbody",
        {},
        rows.flatMap(({ sitting, state, when, who, stateText, actions }) => [
          h(
            "tr",
            { "data-sitting": String(sitting.id), "data-state": state },
            h(
              "td",
              { class: "sl-exam-sitting-when" },
              h("strong", { class: "sl-exam-sitting-kind" }, sitting.makeup ? t("exam.tests.makeupLabel") : t("exam.tests.sittingLabel")),
              " ",
              when,
              // After the grade deadline of its semester (`calendar-events`): a hint, nothing refused.
              sitting.opensAt ? deadlineNote(this.events, this.semesters, viennaLocal(sitting.opensAt).date) : null
            ),
            h("td", { class: "sl-exam-sitting-duration" }, t("exam.offline.minutes", { minutes: Math.round(sitting.durationS / 60) })),
            h("td", { class: "sl-exam-sitting-who" }, who),
            h("td", { class: "sl-exam-sitting-state" }, stateText),
            // The actions keep their classes; an armed Delete grows to the right on its own line of the cell.
            h("td", { class: "sl-exam-sitting-actions-cell" }, h("span", { class: "sl-exam-sitting-actions" }, actions))
          ),
          this.messageRow(sitting, Object.keys(columns).length),
        ]),
        extra
      )
    );
  }

  /** The row below a sitting where what is done to it is answered; hidden while it says nothing. */
  messageRow(sitting, span) {
    const line = this.sittingLine(sitting);
    const row = h("tr", { class: "sl-exam-sitting-message-row", "data-message-for": String(sitting.id) }, h("td", { colspan: String(span) }, line));
    const show = () => {
      row.hidden = line.textContent.trim() === "";
    };
    new MutationObserver(show).observe(line, { childList: true, characterData: true, subtree: true });
    show();
    return row;
  }

  /**
   * Who has not written an online test and is in no make-up planned yet
   * (test-page-and-live-view D3): the roster less those who have written and
   * less the participants of a make-up that is not over. Empty until the
   * first sitting is over.
   */
  missingWriters(test) {
    const first = test.sittings.find((sitting) => !sitting.makeup) ?? null;
    if (first?.state !== "over") return [];
    const written = new Set(test.written ?? []);
    const planned = new Set(test.sittings.filter((sitting) => sitting.makeup && sitting.state !== "over").flatMap((sitting) => sitting.participants));
    return this.roster.map((entry) => entry.username).filter((username) => !written.has(username) && !planned.has(username));
  }

  /**
   * The make-up row: "Make-up for n students", their names and "Plan
   * make-up", while the first sitting is over, someone has not written and
   * no make-up is planned that is not over. Null otherwise; the form's own
   * button then stays below the table, for retakes.
   */
  makeupRow(test) {
    const missing = this.missingWriters(test);
    const planned = test.sittings.some((sitting) => sitting.makeup && sitting.state !== "over");
    this.makeupOffered = missing.length > 0 && !planned && test.questions.length > 0 && !test.course.yearClosed;
    if (!this.makeupOffered) return null;
    return h(
      "tr",
      { class: "sl-exam-sitting-makeup-row" },
      h(
        "td",
        { colspan: "4" },
        h("strong", {}, t("exam.tests.makeupFor", { count: missing.length })),
        " ",
        h("span", { class: "sl-exam-quiet sl-exam-sitting-missing" }, this.participantNames(missing))
      ),
      h(
        "td",
        { class: "sl-exam-sitting-actions-cell" },
        button({
          label: t("exam.tests.planMakeup"),
          kind: "primary",
          class: "sl-exam-sitting-plan-makeup",
          action: () => {
            this.drawSittingForm(test, null, false, true);
            this.sittingForm.scrollIntoView({ block: "nearest" });
            this.sittingForm.querySelector("input, select")?.focus({ preventScroll: true });
          },
        })
      )
    );
  }

  /**
   * The choice of a first sitting's participants: the whole class, or the
   * students ticked. A make-up has none (makeup-for-everyone-not-written D5).
   */
  participantChoice(sitting, makeup) {
    const chosen = new Set(sitting ? sitting.participants : []);
    const whole = h("input", { type: "checkbox", name: "whole", checked: !makeup && (sitting === null || sitting.participants.length === this.roster.length) });
    const people = h(
      "ul",
      { class: "sl-exam-sitting-people" },
      this.roster.map((entry) =>
        h("li", {}, h("label", {}, h("input", { type: "checkbox", name: "participant", value: entry.username, checked: chosen.has(entry.username) }), " ", this.participantNames([entry.username])))
      )
    );
    const showPeople = () => {
      people.hidden = whole.checked;
    };
    whole.addEventListener("change", showPeople);
    showPeople();
    return { whole, people };
  }

  /** The periods on `date` with what the test's class has in each (`dayTimetable`). */
  dayRows(date) {
    return dayTimetable(this.periods, this.lessons, this.classLessons, date, this.timeOff, this.otherTimeOff);
  }

  /**
   * The date field of a sitting form, the days with a lesson of the course
   * marked and the events the course sees (`calendar-events`); its
   * `deadlineHint` goes beside it.
   */
  sittingDate(value) {
    const date = h("sl-date-input", { name: "date", required: true, value });
    date.marks = withEvents(lessonDays(this.lessons, this.test.course, this.timeOff), this.events, t);
    date.deadlineHint = deadlineHint(date, this.events, this.semesters);
    return date;
  }

  /**
   * A period field of a sitting form on `date`, and - for the one that says
   * when the sitting starts - the note beside it: the course's lesson then,
   * or that there is none, while the course has lessons at all.
   * `follow()` draws both anew for the fields as they stand.
   */
  periodField(name, value, date) {
    const field = h("sl-period-input", { name });
    const note = h("span", { class: "sl-exam-sitting-lesson", "aria-live": "polite" });
    const follow = () => {
      const rows = this.dayRows(date.value || viennaLocal(new Date()).date);
      field.rows = rows;
      const row = rows.find((candidate) => String(candidate.n) === field.value);
      const lesson = row?.course;
      const none = () => h("span", { class: "sl-exam-quiet" }, t("exam.timetable.noLesson", { subject: this.test.course.subject }));
      // A lesson the calendar cancels is no lesson to write in (`school-calendar`, design D9).
      const cancelled = () => h("span", { class: "sl-exam-sitting-cancelled" }, t("exam.timetable.lessonCancelled", { n: row.n, name: entryName(row.off ?? lesson.cancelled, t) }));
      const off = () => h("span", { class: "sl-exam-quiet" }, t("exam.timetable.offNamed", { name: entryName(row.off, t) }));
      note.replaceChildren(
        date.value === "" || this.lessons.length === 0 ? "" : lesson?.cancelled ? cancelled() : lesson ? lessonMark(lesson) : row?.off ? off() : none()
      );
    };
    field.value = String(value);
    follow();
    return { field, note, follow };
  }

  /**
   * The button beside a start time that offers the day's periods (design D7);
   * choosing one writes its start into `time` as if typed. Null without
   * periods.
   */
  periodPicker(time, date) {
    if (this.periods.length === 0) return null;
    const label = t("exam.timetable.pick");
    const toggle = h("button", { type: "button", class: "sl-exam-icon-button", "aria-label": label, title: label }, icon("list"));
    const host = h("span", { class: "sl-exam-period-picker" }, toggle);
    periodPopup(host, toggle, {
      rows: () => this.dayRows(date.value || viennaLocal(new Date()).date),
      chosen: () => {
        const at = parseTime(time.value);
        return this.periods.find((period) => period.start <= at && at < period.end)?.n ?? null;
      },
      choose: (row) => {
        time.value = row.start;
        time.dispatchEvent(new Event("input", { bubbles: true }));
      },
    });
    return host;
  }

  /**
   * The form for a new sitting, for changing `sitting`, or for rescheduling it
   * once it is over. Its window is one state that two editors read and write:
   * date and periods when the school's periods are configured, clock times
   * otherwise or when the teacher switches to them (`school-periods`,
   * design.md, D7). Rescheduling proposes the next weekday with the sitting's
   * periods - or its clock times - and changes nothing but the window.
   * A new make-up is seldom needed: its form waits behind a button until
   * `openMakeup`.
   */
  drawSittingForm(test, sitting, reschedule = false, openMakeup = false) {
    if (reschedule) {
      this.rescheduleForm(sitting);
      return;
    }
    const first = test.sittings.find((candidate) => !candidate.makeup) ?? null;
    const makeup = sitting ? sitting.makeup : first !== null;
    // A test without questions cannot be scheduled; the server refuses it too.
    const empty = test.questions.length === 0;
    if (!sitting && makeup && !openMakeup) {
      // The make-up row above offers it already; the button stays for retakes when there is none.
      this.sittingForm.replaceChildren(
        this.makeupOffered ? "" : h("p", {}, h("button", { type: "button", class: "sl-exam-action sl-exam-sitting-makeup", disabled: empty, onClick: () => this.drawSittingForm(test, null, false, true) }, t("exam.tests.scheduleMakeup")))
      );
      return;
    }
    const periods = this.periods;
    let windowState;
    if (sitting) {
      windowState = { opensAt: sitting.opensAt, closesAt: sitting.closesAt };
    } else if (periods.length > 0) {
      const proposed = defaultStart(periods, new Date(), this.lessons, this.timeOff);
      windowState = startWindowFor(periods, proposed.date, proposed.n, proposed.offset, proposed.length);
    } else {
      const start = new Date(Date.now() + 60 * 60 * 1000);
      start.setMinutes(0, 0, 0);
      windowState = { opensAt: start.toISOString(), closesAt: new Date(start.getTime() + defaultLength * 60 * 1000).toISOString() };
    }
    // What the questions take, proposed for the first sitting and offered for a planned one (assessments-from-planning D12).
    const fitting = makeup || empty ? null : minutesFor(test.questions.length);
    const duration = h("input", {
      type: "number",
      name: "durationMinutes",
      min: "1",
      max: "600",
      required: true,
      class: "sl-exam-number",
      value: String(sitting || first ? Math.round((sitting ?? first).durationS / 60) : fitting ?? 15),
      disabled: makeup || (sitting !== null && test.sittings.some((candidate) => candidate.makeup)),
    });
    const windowEditor = this.windowEditor(windowState, () => Number(duration.value));
    duration.addEventListener("input", () => windowEditor.refresh());
    const proposal = h("span", { class: "sl-exam-quiet sl-exam-duration-proposal" });
    if (fitting !== null) {
      const count = test.questions.length;
      const take = () => {
        duration.value = String(fitting);
        windowEditor.refresh();
        proposal.replaceChildren(t("exam.tests.durationProposed", { count, minutes: fitting }));
        duration.focus();
      };
      if (!sitting) proposal.append(t("exam.tests.durationProposed", { count, minutes: fitting }));
      else if (!duration.disabled && Number(duration.value) !== fitting) proposal.append(t("exam.tests.durationOffered", { count, minutes: fitting }), " ", button({ label: t("exam.planned.takeFitting", { minutes: fitting }), class: "sl-exam-take-duration", action: take }));
    }
    const { whole, people } = this.participantChoice(sitting, makeup);
    const retakes = makeup ? this.retakeChoice(test, sitting) : null;
    const message = h("p", { class: "sl-exam-message", role: "status" });
    const form = h(
      "form",
      {
        onSubmit: async (event) => {
          event.preventDefault();
          const body = {
            ...windowEditor.current(),
            durationMinutes: Number(duration.value),
            // A make-up's participants are never chosen, only its retakes (makeup-for-everyone-not-written D2).
            ...(makeup ? { retakes: retakes.retakes() } : { participants: whole.checked ? null : [...people.querySelectorAll("input:checked")].map((input) => input.value) }),
          };
          try {
            await examApi(sitting ? `/sittings/${sitting.id}` : `/tests/${test.id}/sittings`, { method: sitting ? "PUT" : "POST", body });
            this.reload();
          } catch (error) {
            // A refused change is told at its sitting, a refused new one at the form.
            (sitting ? this.sittingLine(sitting) : message).textContent = refusal(error);
          }
        },
      },
      makeup
        ? helpSection({ id: "makeup", title: sitting ? t("exam.tests.changeSitting") : t("exam.tests.scheduleMakeup"), content: t("exam.tests.makeupExplanation"), level: "h3" })
        : h("h3", {}, sitting ? t("exam.tests.changeSitting") : t("exam.tests.scheduleSitting")),
      windowEditor.element,
      formField({ label: t("exam.tests.minutesPerAttemptLabel"), field: duration, beside: proposal.hasChildNodes() ? proposal : null }),
      makeup ? retakes.element : [h("label", {}, whole, ` ${t("exam.tests.wholeClass")}`), people],
      h("p", {}, h("button", { type: "submit", class: "sl-exam-primary", disabled: !sitting && empty, title: !sitting && empty ? t("exam.tests.noQuestions") : null }, sitting ? t("exam.tests.save") : t("exam.tests.schedule")), sitting || makeup ? [" ", h("button", { type: "button", class: "sl-exam-action", onClick: () => this.drawSittingForm(test, null) }, t("exam.tests.cancel"))] : null),
      message
    );
    this.sittingForm.replaceChildren(form);
  }

  /**
   * The form that reschedules `sitting`, which is over: the window proposed on
   * the next weekday, the minutes per attempt and the participants shown but
   * not changed. When attempts go, saving asks first and names how many.
   */
  rescheduleForm(sitting) {
    const windowEditor = this.windowEditor(this.proposedWindow(sitting, nextWeekday(viennaLocal(new Date()).date)), () => Math.round(sitting.durationS / 60));
    const send = () => examApi(`/sittings/${sitting.id}/reschedule`, { method: "POST", body: { ...windowEditor.current(), attempts: sitting.attempts } });
    const save = async () => {
      try {
        await send();
        this.reload();
      } catch (error) {
        this.sittingLine(sitting).textContent = refusal(error);
      }
    };
    const submit =
      sitting.attempts === 0
        ? h("button", { type: "submit", class: "sl-exam-primary sl-exam-reschedule-save" }, t("exam.tests.save"))
        : dangerButton({
            class: "sl-exam-reschedule-save sl-exam-admin",
            label: t("exam.tests.save"),
            describe: () => ({
              title: t("exam.danger.rescheduleTitle"),
              losses: [t("exam.danger.attempts", { count: sitting.attempts })],
              confirm: t("exam.danger.attemptsConfirm", { count: sitting.attempts }),
            }),
            action: send,
            done: () => this.reload(),
          });
    const form = h(
      "form",
      {
        class: "sl-exam-reschedule",
        onSubmit: (event) => {
          event.preventDefault();
          // With attempts only the button's dialog saves; Enter in a field does not.
          if (sitting.attempts === 0) save();
        },
      },
      h("h3", {}, t("exam.tests.rescheduleSitting")),
      windowEditor.element,
      h(
        "dl",
        { class: "sl-exam-reschedule-kept" },
        h("dt", {}, t("exam.tests.minutesPerAttemptLabel")),
        h("dd", {}, String(Math.round(sitting.durationS / 60))),
        h("dt", {}, t("exam.tests.participants")),
        h("dd", {}, this.participantNames(sitting.participants))
      ),
      h("p", { class: "sl-exam-quiet" }, t("exam.tests.rescheduleNote")),
      h("p", {}, submit, " ", h("button", { type: "button", class: "sl-exam-action", onClick: () => this.drawSittingForm(this.test, null) }, t("exam.tests.cancel")))
    );
    this.sittingForm.replaceChildren(form);
  }

  /**
   * The start window `sitting` is proposed again with on `date` (design D5):
   * the same period, minutes after its start and length when it opened within
   * a period, otherwise the same clock time and length.
   */
  proposedWindow(sitting, date) {
    const periods = this.periods;
    const match = matchStart(periods, sitting.opensAt, sitting.closesAt);
    if (match) {
      try {
        return startWindowFor(periods, date, match.n, match.offset, match.length);
      } catch {
        // A start window that would cross midnight there: the clock time below.
      }
    }
    const opens = viennaInstant(date, viennaLocal(sitting.opensAt).time);
    const length = Date.parse(sitting.closesAt) - Date.parse(sitting.opensAt);
    return { opensAt: opens.toISOString(), closesAt: new Date(opens.getTime() + length).toISOString() };
  }

  /**
   * The start window of a sitting form, starting from `initial`: the periods
   * editor with its switch to clock times when the school's periods are
   * configured, the clock editor otherwise (`school-periods`). Below them the
   * start window as it stands and the time the last attempt ends at the
   * latest, from the minutes `duration()` answers. `current()` answers the
   * start window, `refresh()` draws that line again.
   */
  windowEditor(initial, duration) {
    const periods = this.periods;
    let windowState = { ...initial };
    const summary = h("p", { class: "sl-exam-quiet sl-exam-sitting-summary" });
    const refresh = () => {
      const minutes = duration();
      const latest = Number.isInteger(minutes) && minutes > 0 ? new Date(Date.parse(windowState.closesAt) + minutes * 60000).toISOString() : null;
      summary.replaceChildren(
        displayStartWindow(windowState, periods),
        latest ? h("span", { class: "sl-exam-sitting-latest" }, ` · ${t("exam.tests.latestEnd", { time: viennaLocal(latest).date === viennaLocal(windowState.closesAt).date ? format.time(latest) : displayTime(latest) })}`) : ""
      );
    };
    const changed = (next) => {
      windowState = next;
      refresh();
    };
    if (periods.length === 0) {
      const element = h("div", { class: "sl-exam-sitting-window" }, ...this.clockEditor(windowState, changed), summary);
      return { element, current: () => windowState, refresh };
    }
    let byPeriods = matchStart(periods, windowState.opensAt, windowState.closesAt) !== null;
    const element = h("div", { class: "sl-exam-sitting-window" });
    const draw = () => {
      const toggle = h(
        "button",
        {
          type: "button",
          class: "sl-exam-sitting-mode",
          onClick: () => {
            if (!byPeriods && matchStart(periods, windowState.opensAt, windowState.closesAt) === null) {
              // A start window outside every period keeps its date and length
              // and gets the period a new sitting would, 5 minutes in.
              const date = viennaLocal(windowState.opensAt).date;
              const length = Math.round((Date.parse(windowState.closesAt) - Date.parse(windowState.opensAt)) / 60000);
              const proposed = defaultStart(periods, new Date(), this.lessons, this.timeOff);
              try {
                windowState = startWindowFor(periods, date, proposed.n, defaultOffset, length);
              } catch {
                windowState = startWindowFor(periods, date, proposed.n, defaultOffset, defaultLength);
              }
            }
            byPeriods = !byPeriods;
            draw();
          },
        },
        byPeriods ? t("exam.tests.exactTimesInstead") : t("exam.tests.lessonsInstead")
      );
      element.replaceChildren(...(byPeriods ? this.periodsEditor(windowState, changed) : this.clockEditor(windowState, changed)), summary, h("p", {}, toggle));
      refresh();
    };
    draw();
    return { element, current: () => windowState, refresh };
  }

  /** The field of a start window's length in whole minutes, 1 to 600. */
  lengthField(minutes) {
    return h("input", { type: "number", name: "lengthMinutes", min: "1", max: "600", step: "1", required: true, class: "sl-exam-number", value: String(minutes) });
  }

  /**
   * The clock-time editor: the date the sitting is written on, the time its
   * start window opens and its length in minutes, in Vienna time and the
   * reader's format - a start window never runs across midnight. Hands the
   * start window to `changed` whenever the fields hold a valid one; a time it
   * cannot read, or a length past midnight, marks its field invalid, so the
   * form does not submit.
   */
  clockEditor(windowState, changed) {
    const date = this.sittingDate(viennaLocal(windowState.opensAt).date);
    const opens = h("input", {
      type: "text",
      name: "opensTime",
      required: true,
      inputmode: "numeric",
      autocomplete: "off",
      size: "5",
      class: "sl-exam-time",
      value: viennaLocal(windowState.opensAt).time,
    });
    const length = this.lengthField(Math.round((Date.parse(windowState.closesAt) - Date.parse(windowState.opensAt)) / 60000));
    const update = () => {
      const from = parseTime(opens.value);
      opens.setCustomValidity(from === null ? t("exam.dateInput.unreadableTime") : "");
      length.setCustomValidity("");
      const minutes = Number(length.value);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || from === null || !Number.isInteger(minutes) || minutes < 1 || minutes > 600) return;
      const opensAt = viennaInstant(date.value, from);
      const closesAt = new Date(opensAt.getTime() + minutes * 60000);
      if (viennaLocal(closesAt).date !== date.value) {
        length.setCustomValidity(t("exam.tests.startWindowMidnight"));
        length.judge(true);
        return;
      }
      length.judge();
      changed({ opensAt: opensAt.toISOString(), closesAt: closesAt.toISOString() });
    };
    date.addEventListener("change", update);
    for (const field of [opens, length]) {
      field.addEventListener("input", update);
      field.addEventListener("change", update);
    }
    return [
      formField({ label: t("exam.tests.date"), field: date, beside: date.deadlineHint }),
      formField({ label: t("exam.tests.startTime"), hint: t("exam.dateInput.timePattern"), field: opens, beside: this.periodPicker(opens, date) }),
      formField({ label: t("exam.tests.startWindowLength"), field: length }),
    ];
  }

  /**
   * The periods editor (design D5): a date, one period picked from the day's
   * timetable (`course-timetable`), the minutes after the period's start the
   * start window opens, from 0 up to the period's length, and its length.
   * Hands every new start window to `changed`.
   */
  periodsEditor(windowState, changed) {
    const periods = this.periods;
    const current = matchStart(periods, windowState.opensAt, windowState.closesAt);
    const date = this.sittingDate(current.date);
    const { field: period, note, follow } = this.periodField("period", current.n, date);
    const offset = h("input", { type: "number", name: "offsetMinutes", min: "0", step: "1", required: true, class: "sl-exam-number", value: String(current.offset) });
    const length = this.lengthField(current.length);
    const periodLength = (n) => {
      const chosen = periods.find((candidate) => candidate.n === n);
      const [start, end] = [chosen.start, chosen.end].map((time) => time.split(":").map(Number)).map(([hour, minute]) => hour * 60 + minute);
      return end - start;
    };
    const update = () => {
      const n = Number(period.value);
      offset.max = String(periodLength(n) - 1);
      follow();
      length.setCustomValidity("");
      const [minutesIn, minutes] = [Number(offset.value), Number(length.value)];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || !offset.checkValidity() || !Number.isInteger(minutes) || minutes < 1 || minutes > 600) return;
      try {
        changed(startWindowFor(periods, date.value, n, minutesIn, minutes));
        length.judge();
      } catch {
        length.setCustomValidity(t("exam.tests.startWindowMidnight"));
        length.judge(true);
      }
    };
    for (const input of [date, period]) input.addEventListener("change", update);
    for (const input of [offset, length]) {
      input.addEventListener("input", update);
      input.addEventListener("change", update);
    }
    offset.max = String(periodLength(current.n) - 1);
    return [
      formField({ label: t("exam.tests.date"), field: date, beside: date.deadlineHint }),
      formField({ label: t("exam.tests.lessonLabel"), field: period, beside: note }),
      formField({ label: t("exam.tests.offsetMinutes"), field: offset }),
      formField({ label: t("exam.tests.startWindowLength"), field: length }),
    ];
  }

  editSitting(test, sitting, reschedule = false) {
    this.drawSittingForm(test, sitting, reschedule);
    this.sittingForm.scrollIntoView({ block: "nearest" });
  }

  async deleteSitting(sitting) {
    try {
      await examApi(`/sittings/${sitting.id}`, { method: "DELETE" });
      this.reload();
    } catch (error) {
      this.sittingLine(sitting).textContent = refusal(error);
    }
  }

  /** The message line of one sitting, where what is done to it is answered. */
  sittingLine(sitting) {
    if (!this.sittingLines.has(sitting.id)) this.sittingLines.set(sitting.id, h("p", { class: "sl-exam-message sl-exam-sitting-message", role: "status" }));
    return this.sittingLines.get(sitting.id);
  }

  /** Takes `question` out of a test nobody has written, at once and with Undo; `body` is the test's questions without it. */
  removeButton(test, question, body) {
    return undoableButton({
      class: "sl-exam-test-remove",
      label: t("exam.tests.removeQuestion"),
      done: t("exam.tests.questionRemoved", { name: test.course.language === "en" ? question.nameEn : question.nameDe }),
      onUndone: () => this.reload(),
      action: (onUndo) => this.change(body, { onUndo }),
    });
  }

  /** Sends a change of the test and draws what the server answers. A new name is a new page title. */
  /**
   * Saves `body` to the test and draws the page again. A refusal is told in
   * `message` - the page's message line unless the caller has its own, as
   * Rename's popover. Answers whether it was saved.
   */
  async change(body, { renamed = false, onUndo, message = this.message } = {}) {
    try {
      const test = await examApi(`/tests/${this.test.id}`, { method: "PUT", body, onUndo });
      // A handout chosen, changed or removed renames a test that follows its handouts.
      if (renamed || test.name !== this.test.name) this.retitle(test);
      this.show(this.render(test));
      return true;
    } catch (error) {
      message.textContent = refusal(error);
      return false;
    }
  }

  /**
   * Delete test… in the head's menu (test-page-and-live-view D1): an
   * unwritten test is deleted once confirmed inside the menu; a written one
   * only an admin deletes, after the dialog that names its attempts. Not
   * offered to a teacher once the test is written, nor in a closed year.
   */
  deleteItem(test, closed) {
    const send = () => examApi(`/tests/${test.id}`, { method: "DELETE" });
    const gone = () => window.location.assign(`/exam/tests?course=${test.course.id}`);
    const base = { key: "delete", label: t("exam.tests.deleteItem"), hidden: closed || (test.started && !this.admin) };
    if (test.started) {
      return {
        ...base,
        class: "sl-exam-test-delete sl-exam-admin",
        danger: {
          describe: () => {
            const count = test.attempts.started;
            return {
              title: t("exam.danger.testTitle", { name: test.name }),
              losses: [count > 0 ? t("exam.danger.attempts", { count }) : null, t("exam.danger.sittings", { count: test.sittings.length })],
              note: deleteNote(test.assignment),
              confirm: count > 0 ? t("exam.danger.attemptsConfirm", { count }) : t("exam.tests.deleteTest"),
            };
          },
          action: send,
          done: gone,
        },
      };
    }
    return {
      ...base,
      class: "sl-exam-test-delete",
      confirm: { question: [t("exam.tests.deleteTestQuestion"), deleteNote(test.assignment)].filter(Boolean).join(" "), label: t("exam.tests.deleteTest") },
      action: async () => {
        try {
          await send();
          gone();
        } catch (error) {
          this.message.textContent = refusal(error);
        }
      },
    };
  }
}

Object.assign(TestDetail.prototype, {
  /**
   * An offline test's page: its course, duration and gradebook category, the
   * name and duration form, its handouts and its sittings. No questions.
   */
  /**
   * The button that opens the test's evaluation for its class, the same popup
   * as the sheet's column header opens; none while the test has no column in
   * the sheet (`test-evaluation`, design D5).
   */
  evaluationAction(test) {
    if (test.column === null || test.column === undefined) return null;
    // Only shows, so it opens in a closed year too.
    return button({ label: t("exam.evaluation.open"), class: "sl-exam-test-evaluation", "data-sl-reads": "", action: () => openEvaluation(test.course.id, test.column) });
  },

  /**
   * A question's weight (pool-quickie design D1): a field from 1 to 10 saved
   * as it changes, or the weight as text once `locked`. Each save redraws the
   * total weight.
   */
  weightControl(test, question, locked) {
    if (locked) return h("p", { class: "sl-exam-quiet sl-exam-question-weight", "data-weight": String(question.weight) }, t("exam.paper.weightShown", { weight: question.weight }));
    const field = h("input", {
      type: "number",
      min: "1",
      max: "10",
      step: "1",
      class: "sl-exam-number sl-exam-question-weight-field",
      name: `weight-${question.id}`,
      value: String(question.weight),
      "aria-label": t("exam.paper.weightLabel"),
    });
    saveOnChange(field, {
      check: (value) => (/^(10|[1-9])$/.test(value.trim()) ? null : t("exam.errors.tests.weight")),
      save: (value) => examApi(`/tests/${test.id}/questions/${question.id}`, { method: "PUT", body: { weight: Number(value) } }),
      onSaved: (answer) => this.drawTotals(answer),
    });
    return h("p", { class: "sl-exam-question-weight" }, h("label", {}, `${t("exam.paper.weightLabel")} `, field));
  },

  /**
   * The mark of a written test's question whose pool question was corrected
   * since (written-test-question-correction): the note and the button that
   * opens the take-over form beneath it. Nothing for any other question.
   */
  correctionMark(test, question) {
    if (!question.changedInPool) return null;
    const slot = h("div", { class: "sl-exam-test-correction-slot" });
    const open = () =>
      slot.replaceChildren(
        correctionForm(
          test,
          question,
          (answer) => this.show(this.render(answer)),
          () => slot.replaceChildren()
        )
      );
    return h(
      "div",
      { class: "sl-exam-test-changed" },
      h("p", { class: "sl-exam-test-changed-note", role: "note" }, t("exam.tests.correction.changed"), " ", button({ label: t("exam.tests.correction.takeOver"), class: "sl-exam-test-take-over", action: open })),
      slot
    );
  },

  /**
   * The earlier versions of a corrected question, newest first, beneath its
   * current one (written-test-question-correction): each with its text and
   * answers, how many attempts hold it, and its treatment and weight - both
   * saved as they change, each change grading those attempts again. A
   * treatment "by the corrected solution" the current version no longer
   * matches is shown as falling back to "as graded".
   */
  earlierVersions(test, question) {
    const versions = question.versions ?? [];
    if (versions.length === 0) return null;
    const en = test.course.language === "en";
    return h(
      "div",
      { class: "sl-exam-test-versions" },
      versions.map((version) => {
        const treatment = h(
          "select",
          { name: `treatment-${version.id}`, class: "sl-exam-test-version-treatment", "aria-label": t("exam.tests.correction.treatmentLabel") },
          Object.keys(treatmentLabels).map((value) =>
            h("option", { value, selected: value === version.treatment, disabled: value === "corrected" && !version.matches && version.treatment !== "corrected" }, treatmentLabels[value]())
          )
        );
        const weight = weightField(`version-weight-${version.id}`, version.weight, 0, t("exam.tests.correction.versionWeight"));
        const fallback = h("p", { class: "sl-exam-message sl-exam-test-version-fallback", hidden: version.effectiveTreatment === version.treatment }, t("exam.tests.correction.fallback"));
        const saved = (answer) => {
          this.drawTotals(answer);
          const now = answer.questions.flatMap((q) => q.versions ?? []).find((v) => v.id === version.id);
          if (now) fallback.hidden = now.effectiveTreatment === now.treatment;
        };
        saveOnChange(treatment, {
          save: (value) => examApi(`/tests/${test.id}/questions/${version.id}/version`, { method: "PUT", body: { treatment: value } }),
          onSaved: saved,
        });
        saveOnChange(weight, {
          check: (value) => (/^(10|[0-9])$/.test(value.trim()) ? null : t("exam.errors.tests.correction.earlierWeight")),
          save: (value) => examApi(`/tests/${test.id}/questions/${version.id}/version`, { method: "PUT", body: { weight: Number(value) } }),
          onSaved: saved,
        });
        return h(
          "section",
          { class: "sl-exam-test-version", "data-version": String(version.id) },
          h("h4", {}, t("exam.tests.correction.earlierHeading"), h("span", { class: "sl-exam-quiet" }, ` · ${t("exam.tests.correction.versionHeld", { count: version.attempts })}`)),
          h(
            "p",
            { class: "sl-exam-test-version-settings" },
            h("label", {}, `${t("exam.tests.correction.treatmentLabel")} `, treatment),
            " ",
            h("label", {}, `${t("exam.tests.correction.versionWeight")} `, weight)
          ),
          fallback,
          storedMarkup(en ? version.textEn : version.textDe, "sl-exam-pool-text"),
          answerList(version.answers, en)
        );
      })
    );
  },

  /** Writes the total weights `test` answers into the page's total fields. */
  drawTotals(test) {
    this.test.totalWeight = test.totalWeight;
    this.test.questions = test.questions;
    for (const total of this.querySelectorAll("[data-total-group]")) {
      total.textContent = t("exam.paper.totalWeight", { weight: test.totalWeight[total.dataset.totalGroup] });
    }
    const online = this.querySelector(".sl-exam-test-total-weight");
    if (online) online.textContent = t("exam.paper.totalWeight", { weight: test.totalWeight.A });
  },

  /**
   * A test on paper's questions (`offline-test-questions`): per group its
   * questions in their order - changeable until the first sitting starts -
   * with weight and, for a free-text question, its answer lines, the group's
   * total weight, the print buttons of its sheet and solution, and the way to
   * choose its questions in the browser. Group B is offered once group A
   * holds questions.
   */
  paperSection(test) {
    const groups = test.twoGroups ? ["A", "B"] : ["A"];
    const choose = (group) =>
      linkButton({
        label: t("exam.paper.chooseQuestions", { group }),
        href: `/exam/pool?course=${test.course.id}&test=${test.id}&group=${group}`,
        class: "sl-exam-paper-choose",
        "data-group": group,
      });
    const en = test.course.language === "en";
    const section = (group) => {
      const questions = test.questions.filter((question) => question.group === group);
      const ids = questions.map((question) => question.questionId);
      const move = (index, step) => {
        const order = [...ids];
        [order[index], order[index + step]] = [order[index + step], order[index]];
        this.change({ questionIds: order.filter((id) => id !== null), group });
      };
      return h(
        "section",
        { class: "sl-exam-paper-group", "data-group": group },
        // One group needs no heading of its own below the section's (test-page-and-live-view D4).
        test.twoGroups ? h("h3", {}, t("exam.paper.groupHeading", { group })) : null,
        h(
          "p",
          { class: "sl-exam-quiet sl-exam-paper-group-head" },
          t("exam.tests.questionCount", { count: questions.length }),
          " · ",
          h("span", { "data-total-group": group }, t("exam.paper.totalWeight", { weight: test.totalWeight[group] })),
          " · ",
          sheetPrintControls(`/exam/tests/${test.id}`, group)
        ),
        questions.length === 0
          ? h("p", { class: "sl-exam-test-empty", role: "status" }, t("exam.paper.noQuestions"))
          : h(
              "ol",
              { class: "sl-exam-test-questions sl-exam-paper-questions" },
              questions.map((question, index) =>
                h(
                  "li",
                  { "data-question": String(question.id), "data-type": question.type, lang: test.course.language },
                  h("h4", {}, en ? question.nameEn : question.nameDe, question.type === "freetext" ? h("span", { class: "sl-exam-quiet" }, ` · ${t("exam.paper.freetext")}`) : null),
                  h(
                    "p",
                    { class: "sl-exam-actions sl-exam-paper-settings" },
                    this.weightControl(test, question, false),
                    question.type === "freetext" ? this.linesControl(test, question) : null,
                    test.begun
                      ? null
                      : [
                          index > 0 ? button({ label: icon("arrow-up"), class: "sl-exam-paper-up", title: t("exam.paper.moveUp"), "aria-label": t("exam.paper.moveUp"), action: () => move(index, -1) }) : null,
                          index < questions.length - 1
                            ? button({ label: icon("arrow-down"), class: "sl-exam-paper-down", title: t("exam.paper.moveDown"), "aria-label": t("exam.paper.moveDown"), action: () => move(index, 1) })
                            : null,
                          question.questionId === null
                            ? null
                            : this.removeButton(test, question, { questionIds: ids.filter((id) => id !== null && id !== question.questionId), group }),
                        ]
                  ),
                  storedMarkup(en ? question.textEn : question.textDe, "sl-exam-pool-text")
                )
              )
            ),
        test.begun ? null : h("p", {}, choose(group))
      );
    };
    const addB = !test.begun && !test.twoGroups && test.questions.length > 0 ? h("p", {}, choose("B")) : null;
    return h(
      "section",
      { class: "sl-exam-test-paper" },
      h("h2", {}, t("exam.paper.questionsHeading")),
      h("p", { class: "sl-exam-quiet" }, test.begun ? t("exam.paper.fixedNote") : t("exam.paper.followsNote")),
      groups.map(section),
      addB
    );
  },

  /** A free-text question's answer lines on the sheet, from 1 to 40, saved as they change. */
  linesControl(test, question) {
    const field = h("input", {
      type: "number",
      min: "1",
      max: "40",
      step: "1",
      class: "sl-exam-number sl-exam-question-lines-field",
      name: `lines-${question.id}`,
      value: String(question.answerLines),
      "aria-label": t("exam.paper.linesLabel"),
    });
    saveOnChange(field, {
      check: (value) => (/^\d{1,2}$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= 40 ? null : t("exam.errors.tests.answerLines")),
      save: (value) => examApi(`/tests/${test.id}/questions/${question.id}`, { method: "PUT", body: { answerLines: Number(value) } }),
    });
    return h("label", { class: "sl-exam-question-lines" }, ` ${t("exam.paper.linesLabel")} `, field);
  },

  /**
   * The correction table of a test on paper (pool-quickie design D8): loaded
   * on its own, one table per group with a row per present student of that
   * group and a grade field per question, saved as it changes, with the
   * sheet's arrow keys; each row shows its result once complete, and beside
   * it the result the factor A:B makes of it.
   */
  correctionSection(test) {
    const holder = h("div", { class: "sl-exam-correction-body" }, h("p", { class: "sl-exam-quiet" }, "…"));
    const section = h(
      "section",
      { class: "sl-exam-test-correction", id: "correction" },
      helpSection({ id: "correction", title: t("exam.paper.correctionHeading"), content: t("exam.paper.correctionNote") }),
      this.releaseSection(test, "sl-exam-correction-release"),
      holder
    );
    examApi(`/tests/${test.id}/grades`)
      .then((table) => holder.replaceChildren(this.correctionTables(test, table)))
      .catch((error) => holder.replaceChildren(h("p", { class: "sl-exam-message" }, refusal(error))));
    return section;
  },

  correctionTables(test, table) {
    if (table.rows.length === 0) return h("p", { class: "sl-exam-quiet sl-exam-correction-empty" }, t("exam.paper.noRows"));
    const groups = table.twoGroups ? ["A", "B"] : ["A"];
    const raised = table.factor.a > 1 || table.factor.b > 1;
    const percentText = (value) => (value === null || value === undefined ? "" : format.percent(value, 1));
    let rowIndex = 0;
    const draw = (group) => {
      const questions = table.questions[group];
      const rows = table.rows.filter((row) => row.group === group);
      if (rows.length === 0) return null;
      const body = h(
        "tbody",
        {},
        rows.map((row) => {
          const r = rowIndex++;
          const result = h("td", { class: "sl-exam-correction-result", "data-result": row.username });
          const showResult = (answer) => {
            // replaceChildren, unlike h(), turns null into the text "null".
            result.replaceChildren(
              ...[
                answer.value === null ? h("span", { class: "sl-exam-quiet" }, "–") : percentText(answer.value),
                raised && answer.counted !== null && answer.counted !== answer.value ? h("span", { class: "sl-exam-quiet sl-exam-correction-counted" }, ` → ${percentText(answer.counted)}`) : null,
              ].filter(Boolean)
            );
          };
          showResult(row);
          return h(
            "tr",
            { "data-username": row.username, "data-group": group },
            h("th", { scope: "row" }, personLabel(row)),
            questions.map((question, c) => {
              const field = h("input", {
                type: "text",
                inputmode: "numeric",
                maxlength: "1",
                size: "2",
                class: "sl-exam-cell sl-exam-grade-cell",
                "data-row": String(r),
                "data-col": String(c),
                "data-question": String(question.id),
                value: row.grades[question.id] === undefined ? "" : String(row.grades[question.id]),
                "aria-label": `${personName(row)}: ${t("exam.paper.sheetQuestion", { n: question.n })}`,
              });
              saveOnChange(field, {
                check: (value) => (value.trim() === "" || /^[1-5]$/.test(value.trim()) ? null : t("exam.errors.paper.gradeRange")),
                save: (value) =>
                  examApi(`/tests/${test.id}/grades/${question.id}/${encodeURIComponent(row.username)}`, {
                    method: "PUT",
                    body: { grade: value.trim() === "" ? null : Number(value.trim()) },
                  }),
                onSaved: (answer) => showResult(answer),
              });
              return h("td", {}, field);
            }),
            result
          );
        })
      );
      return h(
        "div",
        { class: "sl-exam-correction-group", "data-group": group },
        table.twoGroups ? h("h3", {}, t("exam.paper.groupHeading", { group })) : null,
        gridArrowKeys(
          markRows(
            h(
              "table",
              { class: "sl-exam-table sl-exam-correction-table" },
              h(
                "thead",
                {},
                h(
                  "tr",
                  {},
                  h("th", {}, t("exam.live.columnStudent")),
                  questions.map((question) => h("th", { title: question.name, "data-question": String(question.id) }, t("exam.paper.columnQuestion", { n: question.n, weight: question.weight }))),
                  h("th", {}, t("exam.paper.columnResult"))
                )
              ),
              body
            )
          )
        )
      );
    };
    return h(
      "div",
      {},
      raised ? h("p", { class: "sl-exam-quiet sl-exam-correction-factor" }, t("exam.paper.factorNote", { a: format.fixed(table.factor.a, 2), b: format.fixed(table.factor.b, 2) })) : null,
      groups.map(draw)
    );
  },

  renderOffline(test) {
    const course = test.course;
    return readOnlyFor({ name: course.yearName, closed: course.yearClosed }, h(
      "div",
      { class: "sl-exam sl-exam-test sl-exam-test-offline" },
      this.recordHead(test, {
        meta: [
          h("a", { href: `/exam/tests?course=${course.id}` }, `${displayClass(course.className)} ${course.subject}`),
          ` (${course.yearName}) · `,
          kindMarker(),
          ` · ${t("exam.offline.minutes", { minutes: Math.round(test.durationS / 60) })} · ${
            test.gradebookKind === "shorttest" ? t("exam.offline.countsAsShortTest") : t("exam.offline.countsAsTest")
          }`,
        ],
        actions: [test.column === null ? null : this.evaluationAction(test), this.durationForm(test)],
      }),
      this.releaseSection(test, "sl-exam-test-release"),
      pageHelp({ id: test.paper ? "test-paper" : "test-offline", content: test.paper ? t("exam.paper.explanation") : t("exam.offline.explanation") }),
      course.yearClosed ? null : h("p", {}, saveStatus()),
      leftOutNotice(test),
      this.message,
      test.paper ? this.paperSection(test) : this.handoutsSection(test),
      test.paper ? null : this.variablesSection(test),
      // The column's assignment on the submission platform; a new state redraws the variables, REPO_LINK among them.
      assignmentPanel({
        assessmentId: test.assessmentId,
        assignment: test.assignment,
        readOnly: course.yearClosed,
        onChange: () => this.reload(),
      }),
      this.offlineSittingsSection(test),
      test.paper ? this.correctionSection(test) : null
    ));
  },

  /**
   * The release of the test's results to its students (offline-test-grade-release
   * D6): its state and "Release all" or "Take back release". The test's page
   * shows it below the name, the correction table above its tables; after
   * either the page draws itself again from the test the server answers.
   */
  releaseSection(test, className) {
    const line = messageLine();
    return h(
      "div",
      { class: `sl-exam-release-line ${className}` },
      releaseLine({
        testId: test.id,
        released: test.released,
        releasedAt: test.releasedAt,
        line,
        open: !test.course.yearClosed,
        done: (changed) => this.show(this.render(changed)),
      }),
      line
    );
  },

  /**
   * The duration, a field of the head's actions while no sitting has started
   * (the server refuses it after); the name is changed through Rename.
   */
  durationForm(test) {
    if (test.course.yearClosed || test.sittings.some((sitting) => sitting.startedAt)) return null;
    const minutes = h("input", { type: "number", name: "durationMinutes", min: "1", max: "600", required: true, class: "sl-exam-number", value: String(Math.round(test.durationS / 60)) });
    return h(
      "form",
      {
        class: "sl-exam-test-duration",
        onSubmit: (event) => {
          event.preventDefault();
          if (Number(minutes.value) * 60 !== test.durationS) this.change({ durationMinutes: Number(minutes.value) });
        },
      },
      h("label", {}, `${t("exam.offline.durationLabel")} `, minutes),
      " ",
      h("button", { type: "submit", class: "sl-exam-action sl-exam-test-duration-save" }, t("exam.tests.save"))
    );
  },

  /**
   * The handouts: each path - in red when no file is there any more - with
   * Change, Remove, Preview and, for a file with answers, Solution, then their
   * print buttons; then a button to choose A, or B beside a set A.
   */
  handoutsSection(test) {
    // Redrawn when a variable's value changes, so a print follows the fields.
    this.printSlots = new Map();
    const choose = async (group) => {
      const path = await pickHandout(test.course.id);
      if (path !== null) this.change({ [`handout${group}`]: path });
    };
    const rows = test.handouts.map((handout) =>
      h(
        "li",
        { "data-group": handout.group, class: handout.resolves ? null : "is-broken" },
        h("strong", {}, `${t("exam.offline.handoutLabel", { group: handout.group })} `),
        h("code", { class: handout.resolves ? "sl-exam-handout-path" : "sl-exam-handout-path is-broken", title: handout.resolves ? null : t("exam.offline.handoutBroken") }, handout.path),
        handout.resolves ? null : h("span", { class: "sl-exam-message" }, ` ${t("exam.offline.handoutBroken")}`),
        " ",
        button({ label: t("exam.offline.changeHandout"), class: "sl-exam-handout-change", action: () => choose(handout.group) }),
        " ",
        button({ label: t("exam.offline.removeHandout"), class: "sl-exam-handout-remove", action: () => this.change({ [`handout${handout.group}`]: null }) }),
        handout.resolves
          ? [
              " ",
              linkButton({ label: t("exam.offline.previewHandout"), href: `/exam/tests/${test.id}/handouts/${handout.group}/preview`, newWindow: true, class: "sl-exam-handout-preview" }),
              handout.hasSolution
                ? [" ", linkButton({ label: t("exam.offline.solutionHandout"), href: `/exam/tests/${test.id}/handouts/${handout.group}/solution`, newWindow: true, class: "sl-exam-handout-solution" })]
                : null,
              " ",
              this.printSlot(test, handout),
            ]
          : null
      )
    );
    const next = test.handouts.length === 0 ? "A" : test.handouts.length === 1 ? "B" : null;
    return h(
      "section",
      { class: "sl-exam-test-handouts" },
      helpSection({ id: "handouts", title: t("exam.offline.handoutsHeading"), content: t("exam.offline.handoutNote") }),
      rows.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.offline.noHandout")) : h("ul", { class: "sl-exam-handouts" }, rows),
      next ? h("p", {}, button({ label: t("exam.offline.addHandout", { group: next }), class: "sl-exam-handout-add", "data-group": next, action: () => choose(next) })) : null
    );
  },

  /** The place of a handout's print buttons, drawn from the test's variables now. */
  printSlot(test, handout) {
    const slot = h("span", {});
    this.printSlots.set(handout.group, { slot, handout });
    this.drawPrints(test);
    return slot;
  },

  /** Draws every handout's print buttons again from `test.variables`. */
  drawPrints(test) {
    for (const { slot, handout } of this.printSlots.values()) {
      slot.replaceChildren(handoutPrintControls(`/exam/tests/${test.id}`, handout, printMissing(handout, test.variables)));
    }
  },

  /**
   * The handouts' variables `%%var NAME%%` (`exam-handout`): a field per name,
   * in the order the handouts use them, saved when it changes, at any time -
   * during the window too. `CLASS` and `DATE` are filled by the module and
   * shown read-only. A name without a value is in red, and blocks the start.
   */
  variablesSection(test) {
    const variables = test.variables ?? [];
    const rows = variables.map((variable) => {
      const name = h(
        "code",
        { class: variable.missing ? "sl-exam-variable-name is-missing" : "sl-exam-variable-name", title: variable.missing ? t("exam.offline.variableMissing") : null },
        variable.name
      );
      if (variable.auto) {
        return h(
          "li",
          { "data-variable": variable.name, "data-auto": "1" },
          name,
          " ",
          h("span", { class: "sl-exam-variable-auto" }, variable.value ?? t("exam.offline.variableNoDate")),
          " ",
          h("span", { class: "sl-exam-quiet" }, variable.name === "CLASS" ? t("exam.offline.variableClassNote") : variable.name === "REPO_LINK" ? t("exam.submission.variableRepoLinkNote") : t("exam.offline.variableDateNote"))
        );
      }
      const input = h("input", {
        type: "text",
        class: "sl-exam-variable-value",
        name: `variable-${variable.name}`,
        maxlength: "500",
        value: variable.value ?? "",
        "aria-label": variable.name,
      });
      saveOnChange(input, {
        save: (value) => examApi(`/tests/${test.id}/variables`, { method: "PUT", body: { values: { [variable.name]: value } } }),
        onSaved: (answer, value) => {
          if (Array.isArray(answer.variables)) {
            test.variables = answer.variables;
            this.drawPrints(test);
          }
          const now = (answer.variables ?? []).find((candidate) => candidate.name === variable.name);
          const missing = !now || now.missing;
          name.classList.toggle("is-missing", missing);
          name.title = missing ? t("exam.offline.variableMissing") : "";
          // The value as it was stored, unless another has been typed since.
          if (now && now.value !== null && input.value === value) {
            input.value = now.value;
            input.markSaved(now.value);
          }
        },
      });
      return h("li", { "data-variable": variable.name }, h("label", {}, name, " ", input));
    });
    return h(
      "section",
      { class: "sl-exam-test-variables" },
      helpSection({ id: "test-variables", title: t("exam.offline.variablesHeading"), content: t("exam.offline.variablesNote") }),
      rows.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.offline.noVariables")) : h("ul", { class: "sl-exam-variables" }, rows)
    );
  },

  /**
   * The sittings of an offline test: planned, started or over, with their
   * participants and who was absent, the attendance page and the class's
   * view; a sitting not yet started can be changed or deleted. The form
   * plans the first sitting for the class or a make-up for everybody not
   * present before, the retakes ticked among those who were.
   */
  offlineSittingsSection(test) {
    // No make-up row: an offline make-up stays offered, never required.
    this.makeupOffered = false;
    const table =
      test.sittings.length === 0
        ? h("p", { class: "sl-exam-quiet" }, t("exam.tests.noSittingYet"))
        : this.sittingsTable(
            test.sittings.map((sitting) => ({
              sitting,
              state: sitting.startedAt ? sitting.state : "planned",
              when: displayOfflineWindow(sitting, this.periods),
              who: [
                this.sittingParticipants(sitting),
                sitting.absent.length > 0 ? h("span", { class: "sl-exam-quiet sl-exam-sitting-absent" }, ` · ${t("exam.offline.absentList")} `, this.participantNames(sitting.absent)) : null,
              ],
              stateText: offlineState("offline", sitting),
              actions: [
                sittingLinks(sitting, true),
                sitting.startedAt
                  ? null
                  : [" ", h("button", { type: "button", class: "sl-exam-action sl-exam-sitting-edit", onClick: () => this.drawOfflineForm(test, sitting) }, t("exam.tests.change"))],
                // Planned, or in an emergency once over; never while it runs.
                sitting.startedAt && sitting.state === "open"
                  ? null
                  : [" ", confirmButton({ class: "sl-exam-sitting-delete", label: t("exam.tests.delete"), armed: t("exam.tests.deleteSittingArmed"), action: () => this.deleteSitting(sitting) })],
              ],
            }))
          );
    this.sittingForm = h("div", { class: "sl-exam-sitting-form" });
    this.drawOfflineForm(test, null);
    return h("section", { class: "sl-exam-test-sittings-section" }, h("h2", {}, t("exam.tests.sittingsHeading")), table, this.sittingForm);
  },

  /**
   * The form planning a new offline sitting, a make-up, or changing `sitting`
   * before its start (offline-sitting-periods design D3): a plan
   * `{ opensAt, durationMinutes }` that the lessons editor and the clock
   * editor read and write. A first sitting proposes the test's duration, a
   * make-up the first sitting's and lists the earlier sittings' durations.
   */
  drawOfflineForm(test, sitting, openMakeup = false) {
    const first = test.sittings.find((candidate) => !candidate.makeup) ?? null;
    const makeup = sitting ? sitting.makeup : first !== null;
    if (!sitting && makeup && !openMakeup) {
      this.sittingForm.replaceChildren(h("p", {}, h("button", { type: "button", class: "sl-exam-action sl-exam-sitting-makeup", onClick: () => this.drawOfflineForm(test, null, true) }, t("exam.tests.scheduleMakeup"))));
      return;
    }
    const proposedMinutes = Math.round((sitting ? sitting.durationS : makeup ? first.durationS : test.durationS) / 60);
    const planEditor = this.planEditor(sitting, proposedMinutes);
    const earlier = makeup ? test.sittings.slice(0, sitting ? test.sittings.findIndex((candidate) => candidate.id === sitting.id) : test.sittings.length) : [];
    const { whole, people } = this.participantChoice(sitting, makeup);
    const retakes = makeup ? this.retakeChoice(test, sitting) : null;
    const message = h("p", { class: "sl-exam-message", role: "status" });
    const form = h(
      "form",
      {
        onSubmit: async (event) => {
          event.preventDefault();
          const plan = planEditor.current();
          const body = makeup
            ? { ...plan, retakes: retakes.retakes() }
            : { ...plan, participants: whole.checked ? null : [...people.querySelectorAll("input:checked")].map((input) => input.value) };
          try {
            await examApi(sitting ? `/sittings/${sitting.id}` : `/tests/${test.id}/sittings`, { method: sitting ? "PUT" : "POST", body });
            this.reload();
          } catch (error) {
            (sitting ? this.sittingLine(sitting) : message).textContent = refusal(error);
          }
        },
      },
      makeup
        ? helpSection({ id: "makeup-offline", title: sitting ? t("exam.tests.changeSitting") : t("exam.tests.scheduleMakeup"), content: t("exam.offline.makeupExplanation"), level: "h3" })
        : h("h3", {}, sitting ? t("exam.tests.changeSitting") : t("exam.offline.planSitting")),
      earlier.length > 0
        ? h(
            "p",
            { class: "sl-exam-earlier-durations" },
            t("exam.offline.earlierDurations", {
              list: earlier
                .map((candidate) => (candidate.makeup ? t("exam.offline.earlierMakeup", { minutes: Math.round(candidate.durationS / 60) }) : t("exam.offline.earlierSitting", { minutes: Math.round(candidate.durationS / 60) })))
                .join(", "),
            })
          )
        : null,
      planEditor.element,
      h("p", { class: "sl-exam-quiet" }, t("exam.offline.startNote")),
      makeup ? retakes.element : [h("label", {}, whole, ` ${t("exam.tests.wholeClass")}`), people],
      h(
        "p",
        {},
        h("button", { type: "submit", class: "sl-exam-primary" }, sitting ? t("exam.tests.save") : t("exam.offline.plan")),
        sitting || makeup ? [" ", h("button", { type: "button", class: "sl-exam-action", onClick: () => this.drawOfflineForm(test, null) }, t("exam.tests.cancel"))] : null
      ),
      message
    );
    this.sittingForm.replaceChildren(form);
  },

  /**
   * The plan of an offline sitting (offline-sitting-periods design D3): the
   * lessons editor with its switch to clock times when the school's periods
   * are configured, the clock editor otherwise; below them the plan as it
   * will be listed. A planned `sitting` opens with its lessons when its plan
   * matches them, otherwise with its clock times; a new one with the lesson
   * running now or next - the reader's next one of the course once they
   * entered any -, 0 minutes and `proposedMinutes`. `current()`
   * answers `{ opensAt, durationMinutes }`.
   */
  planEditor(sitting, proposedMinutes) {
    const periods = this.periods;
    const proposal = (date) => {
      const proposed = defaultPeriods(periods, new Date(), this.lessons, this.timeOff);
      return { date: date ?? proposed.date, from: proposed.from, offset: 0, to: proposed.from };
    };
    let lessons = null;
    let plan;
    if (sitting) {
      plan = { opensAt: sitting.opensAt, durationMinutes: proposedMinutes };
      lessons = matchPlan(periods, plan.opensAt, plan.durationMinutes);
    } else if (periods.length > 0) {
      lessons = proposal();
      plan = { opensAt: planFor(periods, lessons.date, lessons.from, 0, lessons.to).opensAt, durationMinutes: proposedMinutes };
    } else {
      plan = { opensAt: new Date(Math.ceil(Date.now() / 3600000) * 3600000).toISOString(), durationMinutes: proposedMinutes };
    }
    const summary = h("p", { class: "sl-exam-quiet sl-exam-sitting-summary" });
    const refresh = () => summary.replaceChildren(displayPlan({ opensAt: plan.opensAt, durationS: plan.durationMinutes * 60 }, periods));
    const changed = (next, nextLessons = null) => {
      plan = next;
      lessons = nextLessons;
      refresh();
    };
    const element = h("div", { class: "sl-exam-sitting-window sl-exam-plan-editor" });
    if (periods.length === 0) {
      element.replaceChildren(...this.planClockEditor(plan, changed), summary);
      refresh();
      return { element, current: () => plan };
    }
    let byLessons = lessons !== null;
    const draw = () => {
      const toggle = h(
        "button",
        {
          type: "button",
          class: "sl-exam-sitting-mode",
          onClick: () => {
            if (!byLessons) {
              // Back to lessons: the plan's own when it lies on them, the
              // lessons last chosen while the plan has not moved since, or
              // the lesson a new sitting would, keeping date and duration.
              const kept = lessons && planFor(periods, lessons.date, lessons.from, lessons.offset, lessons.to).opensAt === plan.opensAt ? lessons : null;
              lessons = matchPlan(periods, plan.opensAt, plan.durationMinutes) ?? kept ?? proposal(viennaLocal(plan.opensAt).date);
              plan = { opensAt: planFor(periods, lessons.date, lessons.from, lessons.offset, lessons.to).opensAt, durationMinutes: plan.durationMinutes };
            }
            byLessons = !byLessons;
            draw();
          },
        },
        byLessons ? t("exam.tests.exactTimesInstead") : t("exam.tests.lessonsInstead")
      );
      element.replaceChildren(...(byLessons ? this.planLessonsEditor(lessons, plan.durationMinutes, changed) : this.planClockEditor(plan, changed)), summary, h("p", {}, toggle));
      refresh();
    };
    draw();
    return { element, current: () => plan };
  },

  /**
   * The lessons editor of an offline plan: a date, a start lesson, the
   * minutes after its start, an end lesson from the start lesson on - both
   * picked from the day's timetable - and the duration. A change
   * of a lesson or the minutes sets the duration to the end lesson's end
   * minus the planned start; the date and a typed duration leave the rest.
   * Hands the plan, with the lessons it was chosen by, to `changed`.
   */
  planLessonsEditor(initial, durationMinutes, changed) {
    const periods = this.periods;
    const date = this.sittingDate(initial.date);
    const { field: from, note, follow: followFrom } = this.periodField("fromPeriod", initial.from, date);
    const offset = h("input", { type: "number", name: "offsetMinutes", min: "0", step: "1", required: true, class: "sl-exam-number", value: String(initial.offset) });
    const { field: to, follow: followTo } = this.periodField("toPeriod", initial.to, date);
    const duration = planDurationField(durationMinutes);
    const periodLength = (n) => {
      const chosen = periods.find((candidate) => candidate.n === n);
      return minutesOfTime(chosen.end) - minutesOfTime(chosen.start);
    };
    const fields = () => ({ date: date.value, from: Number(from.value), offset: Number(offset.value), to: Number(to.value) });
    const decorate = () => {
      offset.max = String(periodLength(Number(from.value)) - 1);
      to.min = Number(from.value);
      followFrom();
      followTo();
    };
    // Hands the plan on from the fields as they stand.
    const emit = () => {
      duration.setCustomValidity("");
      const chosen = fields();
      const minutes = Number(duration.value);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(chosen.date) || !offset.checkValidity() || !validDuration(minutes)) return;
      let opensAt;
      try {
        opensAt = planFor(periods, chosen.date, chosen.from, chosen.offset, chosen.to).opensAt;
      } catch {
        return;
      }
      if (viennaLocal(Date.parse(opensAt) + minutes * 60000).date !== chosen.date) {
        duration.setCustomValidity(t("exam.offline.endNotAfterStart"));
        duration.judge(true);
        return;
      }
      duration.judge();
      changed({ opensAt, durationMinutes: minutes }, chosen);
    };
    // A lesson or the minutes changed: the duration follows the end lesson.
    const recompute = () => {
      const n = Number(from.value);
      to.value = String(Math.max(Number(to.value), n));
      decorate();
      const chosen = fields();
      if (/^\d{4}-\d{2}-\d{2}$/.test(chosen.date) && offset.checkValidity()) {
        try {
          const window = planFor(periods, chosen.date, chosen.from, chosen.offset, chosen.to);
          duration.value = String(minutesBetween(window.opensAt, window.closesAt));
        } catch {
          // An offset past the lesson: the field is invalid already.
        }
      }
      emit();
    };
    for (const field of [from, to]) field.addEventListener("change", recompute);
    offset.addEventListener("input", recompute);
    offset.addEventListener("change", recompute);
    date.addEventListener("change", () => {
      decorate();
      emit();
    });
    duration.addEventListener("input", emit);
    duration.addEventListener("change", emit);
    decorate();
    return [
      formField({ label: t("exam.tests.date"), field: date, beside: date.deadlineHint }),
      formField({ label: t("exam.offline.startLesson"), field: from, beside: note }),
      formField({ label: t("exam.tests.offsetMinutes"), field: offset }),
      formField({ label: t("exam.offline.endLesson"), field: to }),
      formField({ label: t("exam.offline.durationField"), hint: t("exam.offline.durationNote"), field: duration }),
    ];
  },

  /**
   * The clock editor of an offline plan: a date, the planned start and end,
   * and the duration, in Vienna time and the reader's format. A change of the
   * start or the end sets the duration - a later start keeps the end -, a
   * typed duration moves the end. An end not after the start, or one past
   * midnight, marks its field invalid, so the form does not submit.
   */
  planClockEditor(initial, changed) {
    const local = viennaLocal(initial.opensAt);
    const closes = viennaLocal(Date.parse(initial.opensAt) + initial.durationMinutes * 60000);
    const timeField = (name, value) =>
      h("input", { type: "text", name, required: true, inputmode: "numeric", autocomplete: "off", size: "5", class: "sl-exam-time", value });
    const date = this.sittingDate(local.date);
    const opens = timeField("opensTime", local.time);
    const ends = timeField("endsTime", closes.date === local.date ? closes.time : "");
    const duration = planDurationField(initial.durationMinutes);
    const readable = (field) => {
      const parsed = parseTime(field.value);
      field.setCustomValidity(parsed === null ? t("exam.dateInput.unreadableTime") : "");
      return parsed;
    };
    const emit = (opensTime, minutes) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value)) return;
      changed({ opensAt: viennaInstant(date.value, opensTime).toISOString(), durationMinutes: minutes });
    };
    // The start, the end or the date changed: the duration follows them.
    const fromTimes = () => {
      const [start, end] = [readable(opens), readable(ends)];
      duration.setCustomValidity("");
      ends.judge();
      if (start === null || end === null) return;
      const minutes = minutesOfTime(end) - minutesOfTime(start);
      if (minutes < 1) {
        ends.setCustomValidity(t("exam.offline.endNotAfterStart"));
        ends.judge(true);
        return;
      }
      duration.value = String(minutes);
      duration.judge();
      if (!validDuration(minutes)) return;
      emit(start, minutes);
    };
    // A typed duration moves the end.
    const fromDuration = () => {
      const start = readable(opens);
      const minutes = Number(duration.value);
      duration.setCustomValidity("");
      if (start === null || !validDuration(minutes)) return;
      const end = minutesOfTime(start) + minutes;
      if (end >= 24 * 60) {
        duration.setCustomValidity(t("exam.offline.endNotAfterStart"));
        duration.judge(true);
        return;
      }
      ends.value = `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
      readable(ends);
      ends.judge();
      emit(start, minutes);
    };
    date.addEventListener("change", fromTimes);
    for (const field of [opens, ends]) {
      field.addEventListener("input", fromTimes);
      field.addEventListener("change", fromTimes);
    }
    duration.addEventListener("input", fromDuration);
    duration.addEventListener("change", fromDuration);
    return [
      formField({ label: t("exam.tests.date"), field: date, beside: date.deadlineHint }),
      formField({ label: t("exam.offline.plannedStart"), hint: t("exam.dateInput.timePattern"), field: opens, beside: this.periodPicker(opens, date) }),
      formField({ label: t("exam.offline.plannedEnd"), hint: t("exam.dateInput.timePattern"), field: ends }),
      formField({ label: t("exam.offline.durationField"), field: duration }),
    ];
  },
});

defineExamElement("test-detail", TestDetail);
