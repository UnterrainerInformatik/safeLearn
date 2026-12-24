/**
 * The teacher's live view of a sitting (`online-test`):
 *
 * - `live`: at the top, in two lines, whether the sitting is live, its
 *   window with the time until it opens or closes, its latest end and the
 *   server's time in Vienna; then the test, the course and the duration; then
 *   the extensions and End now (test-page-and-live-view D5/D6). One line per
 *   participant (D7): not started, writing with the time left, or submitted;
 *   the clean share of their attempt - the part counted in none of the four
 *   signs - as a bar; one short mark of their signs (left the page, the
 *   suspicious signal, the tick rate down, refused browsers) with all of
 *   them on mouse-over; their grade; the browser the attempt is bound to;
 *   the mark of the teacher's note on them (exam-live-teacher-notes D3); and
 *   a menu with Details - every figure in place below the row -, Open a
 *   question again (exam-one-question-forward D8), Unbind browser, Note and
 *   an admin's Delete attempt. Flagged participants stand
 *   on top, and filter chips with the counts show one group alone (D9).
 *   Every header, legend entry and figure explains itself on mouse-over, and
 *   a writing row is tinted red while a sign is current (live-view-and-
 *   seating-plan D3/D6). Up to 700 px the rows are cards (D10).
 *   With a seating plan for the class the same figures can be shown seat by
 *   seat instead of the list (D10). The plan is the sitting's arrangement
 *   (seating-groups-and-sitting-arrangement D6): students are dragged there
 *   for this sitting only, the benches stay, and a sitting with its own seats
 *   says so and can go back to the class's plan. Every page of the sitting
 *   loads it again on a `seating` change.
 *
 * For an offline sitting (`offline-test`) the table is the attendance table
 * instead: per participant present or absent and, with two handouts, group A
 * or B, each change saved as it is made; above it Start, until the sitting is
 * started, and Extend and End while it is open (exam-offline-sittings D8),
 * and the same teacher's note at the end of each row. With a seating plan
 * for the class the same switch shows the sitting's arrangement, each seat
 * with the row's controls for presence and group (D7), and with two groups
 * the groups can be suggested from the seats in one go (D5).
 *
 * The teacher's note belongs to the student and the test, so every sitting
 * of the test shows the same one. It is saved as it changes, like a field of
 * the sheet, and reaches the other open live views as a `note` change. In
 * the live view it opens in a popover from the row's note mark (D8). A row's
 * note cell and menu cell are kept across redraws - the rest of the row is
 * drawn anew around them - so a field being typed in keeps its focus and its
 * text, and while a note is being written the rows do not move. A change from
 * outside does not overwrite a field that has the focus; it shows once the
 * field is left. In a closed year the field is disabled. The note counts in
 * nothing: no order, status, colour or stripe reads it.
 *
 * With `screen: 1` it is the view for the class, on its own page
 * (`/exam/sittings/<id>/screen`) for a projector: whether the sitting is
 * live, its window, the time until it opens or closes and the server's time,
 * large enough to read from the back of the room, and how many are writing
 * and have submitted - no name, no list, nothing to click, and no note: its
 * snapshot comes without them.
 *
 * Changes arrive over the sitting's own event stream as they happen. When the
 * stream fails three times in a row the view fetches snapshots every 5 s and
 * tries the stream again every minute, so it keeps updating without a reload.
 * The view for the class holds no stream at all and only fetches snapshots
 * every 5 s: it is idle by design, and a fetch that waits for a connection is
 * only delayed, never stuck. A failed snapshot is said in its connection line,
 * and the next one is fetched as usual; an ended session reloads the page into
 * the login, as on every module page. A session that stops acting as a
 * teacher - the student view switched on - is told so, and the view stops.
 */

import { button, confirmButton, countedAsSaving, dangerButton, defineExamElement, ExamApiError, ExamElement, examApi, examMe, format, formField, h, helpToggle, linkButton, menu, openDialog, popover, refusal, saveOnChange, saveStatus, t } from "./frame.js";
import { icon } from "./icons.js";
import { candidateMark, candidateNote, displayClass, displayPerson, personLabel } from "./classes.js";
import { displayOfflineWindow, displayStartWindow, handoutPrintControls, sheetPrintControls } from "./tests.js";
import { gradeTone, setTone } from "./row-tone.js";
import { seatingButton, SeatingGrid } from "./seating.js";

const stateLabels = {
  scheduled: () => t("exam.live.stateScheduled"),
  open: () => t("exam.live.stateOpen"),
  over: () => t("exam.live.stateOver"),
};

const statusLabels = {
  "not started": () => t("exam.live.statusNotStarted"),
  writing: () => t("exam.live.statusWriting"),
  submitted: () => t("exam.live.statusSubmitted"),
};

/** A browser's short label as the participant snapshot names it (`boundBrowser`, `refusedBrowser`); "Other browser" when the server recognized none. */
function browserLabel(browser) {
  return browser.short ?? (browser.os ? `${t("exam.live.otherBrowser")} · ${browser.os}` : t("exam.live.otherBrowser"));
}

/**
 * A browser in a row: the short label, with the full string on mouse-over.
 * With `full` - in a participant's details - the full string follows in
 * place, for touch and keyboard (test-page-and-live-view D7). No dialog.
 */
function browserCell(browser, { full = false } = {}) {
  return h(
    "span",
    { class: "sl-exam-live-ua" },
    h("span", { class: "sl-exam-live-ua-short", title: browser.full }, browserLabel(browser)),
    full && browser.full ? [" ", h("small", { class: "sl-exam-live-ua-full" }, browser.full)] : null
  );
}

/** "12:05" for a number of milliseconds. */
function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** "left 3×, 47 s", "left 2×, 4 min 12 s" from a minute on, or nothing for somebody who stayed. */
function focusText(participant, awayMs) {
  if (participant.focusCount === 0) return t("exam.live.neverLeft");
  const total = Math.round(awayMs / 1000);
  const [count, minutes, seconds] = [participant.focusCount, Math.floor(total / 60), total % 60];
  const left =
    minutes === 0
      ? t("exam.live.leftPage", { count, seconds })
      : seconds === 0
        ? t("exam.live.leftPageWholeMinutes", { count, minutes })
        : t("exam.live.leftPageMinutes", { count, minutes, seconds });
  return participant.away ? `${left} ${t("exam.live.awayNow")}` : left;
}

/** "47 s", "4 min 12 s" from a minute on, "4 min" on the minute: a stretch written like the time away. */
function duration(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const [minutes, seconds] = [Math.floor(total / 60), total % 60];
  if (minutes === 0) return t("exam.live.durationSeconds", { seconds });
  return seconds === 0 ? t("exam.live.durationWholeMinutes", { minutes }) : t("exam.live.durationMinutes", { minutes, seconds });
}

/** A writing attempt without a heartbeat for longer than this is shown as such (exam-hidden-page-signals design D3). */
const silentWarnMs = 20000;

/** The row colour of a question in the dialog that opens one again, by how its answer stands. */
const reopenTones = { right: "good", wrong: "bad", blank: "warn" };

/**
 * Flags a participant's row with the amber stripe while a suspicious sign
 * was recorded or its tick rate was down (exam-fullscreen-tick-rate D7), as
 * its sign cell carries them; clears it otherwise. The row carries no
 * tooltip of its own: its sign mark lists every sign (live-view-and-seating-
 * plan D4). Nothing to do before the cells are in a row, nor for the details
 * row (`row()` calls it once they are).
 */
function flagRow(tr) {
  const sign = tr?.querySelector(":scope > .sl-exam-live-sign");
  if (!sign) return;
  if (sign.dataset.suspicious === "1" || sign.dataset.down === "1") tr.dataset.flag = "warn";
  else delete tr.dataset.flag;
}

/**
 * Whether a sign was ever recorded for `participant`, as the amber stripe
 * shows it: a suspicious sign - manipulated, hidden, out of full screen,
 * full screen not available, or without a heartbeat for `silentMs` too long -
 * or the tick rate down.
 */
function hadSign(participant, silentMs) {
  return (
    participant.tampered?.length > 0 ||
    participant.hiddenCount > 0 ||
    participant.outCount > 0 ||
    participant.fullscreenUnavailable === true ||
    (silentMs !== null && silentMs > silentWarnMs) ||
    (participant.slowCount ?? 0) > 0
  );
}

/** Whether a sign is current right now for a writing participant (D6): away, hidden, out of full screen or tick rate down. */
export function signNow(participant) {
  return participant.status === "writing" && Boolean(participant.away || participant.nowHidden || participant.nowOut || participant.nowSlow);
}

/** Tints `element` red while a sign is current for `participant` (D6), and clears it once none is. */
export function flagNow(element, participant) {
  if (!element) return;
  if (signNow(participant)) element.dataset.now = "1";
  else delete element.dataset.now;
}

/**
 * Gives `element` its explanation on mouse-over (D3): the `title`, and the
 * class that marks it as explained. `text` may be several lines.
 */
export function explained(element, text) {
  element.title = text;
  element.classList.add("sl-exam-explained");
  return element;
}

/** The explanations on mouse-over (D3), one literal key each, so the catalog check sees every one. */
const explanations = {
  student: () => t("exam.live.explain.student"),
  status: () => t("exam.live.explain.status"),
  grade: () => t("exam.live.explain.grade"),
  gradeRunning: () => t("exam.live.explain.gradeRunning"),
  timeLeft: () => t("exam.live.explain.timeLeft"),
  clean: () => t("exam.live.explain.clean"),
  suspicious: () => t("exam.live.explain.suspicious"),
  tickRate: () => t("exam.live.explain.tickRate"),
  boundBrowser: () => t("exam.live.explain.boundBrowser"),
  otherBrowsers: () => t("exam.live.explain.otherBrowsers"),
  sign: () => t("exam.live.explain.sign"),
  browser: () => t("exam.live.explain.browser"),
  refused: () => t("exam.live.explain.refused"),
  filter: () => t("exam.live.explain.filter"),
  legendFlagged: () => t("exam.live.explain.legendFlagged"),
  actions: () => t("exam.live.explain.actions"),
  note: () => t("exam.live.explain.note"),
  share: () => t("exam.live.explain.share"),
  focusLog: () => t("exam.live.explain.focusLog"),
  tampered: () => t("exam.live.explain.tampered"),
  hidden: () => t("exam.live.explain.hidden"),
  out: () => t("exam.live.explain.out"),
  unavailable: () => t("exam.live.explain.unavailable"),
  silent: () => t("exam.live.explain.silent"),
  tickShare: () => t("exam.live.explain.tickShare"),
  tickDown: () => t("exam.live.explain.tickDown"),
  legendSubmitted: () => t("exam.live.explain.legendSubmitted"),
  legendSuspicious: () => t("exam.live.explain.legendSuspicious"),
  legendNow: () => t("exam.live.explain.legendNow"),
  later: () => t("exam.live.explain.later"),
  reopened: () => t("exam.live.explain.reopened"),
  seat: () => t("exam.live.explain.seat"),
};

/** The explanation of `key` under `exam.live.explain`. */
function explain(key) {
  return explanations[key]();
}

/** The note column's head, with who sees a note. */
function noteHead() {
  return [t("exam.live.columnNote"), h("span", { class: "sl-exam-quiet sl-exam-live-note-hint" }, t("exam.live.noteHint"))];
}

/** A column header with its explanation. */
function headerCell(label, key) {
  return explained(h("th", {}, label), explain(key));
}

/**
 * "14.5 / 18": the points of a submitted attempt out of its total, one decimal
 * at most; "so far: 8 / 18" for a writing one's grade so far
 * (live-view-running-grade D4).
 */
export function gradePoints(participant) {
  const points = (value) => format.number(value, 1);
  if (isRunningGrade(participant)) return t("exam.live.gradePointsRunning", { score: points(participant.runningScore), total: points(participant.questionCount) });
  return t("exam.live.gradePoints", { score: points(participant.score), total: points(participant.questionCount) });
}

/** Whether `participant` shows a grade so far rather than a final one: writing, with one sent. */
function isRunningGrade(participant) {
  return (participant.grade === null || participant.grade === undefined) && participant.runningGrade !== null && participant.runningGrade !== undefined;
}

/** The grade a participant's cell or seat shows - the final one, else the grade so far -, null for none. */
function shownGrade(participant) {
  if (participant.grade !== null && participant.grade !== undefined) return participant.grade;
  return isRunningGrade(participant) ? participant.runningGrade : null;
}
/**
 * An offline participant's result as the sheet shows it on hover
 * (offline-live-view-grade D5): "18/24 · 75 %", the percentage for a result
 * without points, and "18/24 · ×1,20 (group B) → 90 %" where the factor A:B
 * raised it; null without a result.
 */
export function offlineResultText(participant) {
  if (participant.value === null || participant.value === undefined) return null;
  const entered = participant.enteredValue ?? participant.value;
  const percent = format.percent(entered, 1);
  const points =
    participant.maxPoints !== null && participant.maxPoints !== undefined && participant.points !== null && participant.points !== undefined
      ? `${format.number(participant.points, 2)}/${format.number(participant.maxPoints, 2)} · ${percent}`
      : percent;
  if (!(participant.factor > 1)) return points;
  return t("exam.gradebook.raisedResult", { entered: points, factor: format.fixed(participant.factor), group: participant.resultGroup, counted: format.percent(participant.value, 1) });
}

/**
 * An offline participant's grade line for a tooltip: "Grade 2 (18/24 · 75 %)",
 * or "Grade –" without one.
 */
function offlineGradeLine(participant) {
  const grade = participant.grade ?? null;
  if (grade === null) return `${t("exam.live.columnGrade")} –`;
  const result = offlineResultText(participant);
  return `${t("exam.live.columnGrade")} ${grade}${result ? ` (${result})` : ""}`;
}

/**
 * Frames `element` by an offline participant's grade (offline-live-view-grade
 * D6): `data-grade-tone` the grade's own tone, `grade-1` to `grade-5`, none without a grade.
 */
function frameByGrade(element, participant) {
  const tone = gradeTone(participant.grade ?? null);
  if (tone) element.dataset.gradeTone = tone;
  else delete element.dataset.gradeTone;
  return element;
}

/** The colour of a clean share: above 98 % good, from 70 % a warning, below that bad. */
export function focusLevel(share) {
  if (share > 0.98) return "good";
  if (share >= 0.7) return "warn";
  return "bad";
}

const modeKey = "sl-exam-live-mode";

/** The live view's mode as this browser last chose it: `list` or `plan`. */
function chosenMode() {
  try {
    return window.localStorage.getItem(modeKey) === "plan" ? "plan" : "list";
  } catch {
    return "list";
  }
}

function chooseMode(mode) {
  try {
    window.localStorage.setItem(modeKey, mode);
  } catch {
    // Without storage the choice lasts as long as the page.
  }
}

/** "1:02:05" or "12:05" for a stretch of time. */
function span(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

const pollMs = 5000;
const streamRetryMs = 60000;
const resortMs = 10000;

/**
 * The participants are always ordered by what needs the teacher
 * (test-page-and-live-view D9): flagged first, then the others who write,
 * then those not started, those submitted last; within each by the clean
 * share, lowest first; and then by name, as the server sends them.
 */
const statusRank = { writing: 1, "not started": 2, submitted: 3 };

/** The filters above the table, each with what it shows (D9); All first. */
const filters = ["all", "flagged", "writing", "not started", "submitted"];
const filterLabels = {
  all: () => t("exam.live.filter.all"),
  flagged: () => t("exam.live.filter.flagged"),
  writing: () => t("exam.live.filter.writing"),
  "not started": () => t("exam.live.filter.notStarted"),
  submitted: () => t("exam.live.filter.submitted"),
};

/** The short word of each sign in the sign column, one literal key each, so the catalog check sees every one. */
const signLabels = {
  away: (count) => t("exam.live.sign.away", { count }),
  tampered: () => t("exam.live.sign.tampered"),
  hidden: (count) => t("exam.live.sign.hidden", { count }),
  out: (count) => t("exam.live.sign.out", { count }),
  unavailable: () => t("exam.live.sign.unavailable"),
  silent: () => t("exam.live.sign.silent"),
  tickDown: (count) => t("exam.live.sign.tickDown", { count }),
  refused: (count) => t("exam.live.sign.refused", { count }),
};

/** The "Retake" marker of a make-up's row whose student writes the test again (makeup-for-everyone-not-written D5). */
function retakeMark(participant) {
  return participant.retake ? [" ", h("span", { class: "sl-exam-retake-mark" }, t("exam.tests.retakeMarker"))] : null;
}

class LiveView extends ExamElement {
  disconnectedCallback() {
    this.stopAll();
  }

  /** The snapshot's path: the view for the class asks for the one without notes. */
  snapshotPath() {
    return `/sittings/${this.params.sitting}/live${this.params.screen === "1" ? "?screen=1" : ""}`;
  }

  async load() {
    const [snapshot, me] = await Promise.all([examApi(this.snapshotPath()), examMe()]);
    this.periods = me.periods ?? [];
    this.admin = me.admin === true;
    return snapshot;
  }

  render(snapshot) {
    this.rows = new Map();
    // One note cell per participant, kept for as long as the view is (exam-live-teacher-notes D3).
    this.notes = new Map();
    this.yearClosed = snapshot.course.yearClosed === true;
    this.testId = snapshot.test.id;
    this.testName = snapshot.test.name;
    this.sitting = snapshot.sitting;
    this.offline = snapshot.kind === "offline";
    this.handouts = snapshot.test.handouts ?? [];
    // A test on paper prints its sheets instead of handouts; two groups by two handouts or group B's questions.
    this.paper = snapshot.test.paper === true;
    this.twoGroups = snapshot.test.twoGroups ?? this.handouts.length > 1;
    this.missingVariables = snapshot.test.missingVariables ?? [];
    this.badge = h("span", { class: "sl-exam-live-badge" });
    this.state = h("span", { class: "sl-exam-quiet sl-exam-live-state", role: "status" });
    // The window is drawn only when it changes, the time beside it every
    // second, so a period's tooltip stays put under the cursor.
    this.windowShown = h("span", {});
    this.windowKey = null;
    this.remainingText = h("span", {});
    // An online sitting's start window names itself ("Start 11:00–11:10"); an
    // offline one's shared window is labelled. Below it, an online sitting's
    // latest end (sitting-start-window design D6).
    this.windowLine = h("span", { class: "sl-exam-live-window" }, this.offline ? `${t("exam.live.window")} ` : null, this.windowShown, this.remainingText);
    this.endsLine = this.offline ? null : h("span", { class: "sl-exam-live-ends" });
    this.serverClock = h("span", { class: "sl-exam-live-clock" });
    this.message = h("p", { class: "sl-exam-message", role: "status" });
    this.windowActions = this.windowControls(snapshot.sitting);
    this.screenLink = linkButton({ label: t("exam.live.classScreenLink"), href: `/exam/sittings/${snapshot.sitting.id}/screen`, newWindow: true, class: "sl-exam-live-screen-link" });
    // The kept cells of each row - its note mark and its menu - by username (D7/D8).
    this.menus = new Map();
    // The one details row open, and whose (D7); the chosen filter, never stored (D9).
    this.detailsFor = null;
    this.detailsRow = null;
    this.filter = "all";
    this.body = h("tbody", {});
    // A sort held back while the mouse was on a button follows once it leaves.
    this.body.addEventListener("pointerout", (event) => {
      if (this.sortHeld && event.target.closest?.("button")) setTimeout(() => this.sort());
    });
    // And one held back while a note field had the focus, once it is left.
    this.body.addEventListener("focusout", (event) => {
      if (this.sortHeld && event.target.classList?.contains("sl-exam-live-note")) setTimeout(() => this.sort());
    });
    // Escape in the open details closes them and goes back to the row's menu.
    this.body.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || !this.detailsRow?.contains(event.target)) return;
      event.preventDefault();
      const username = this.detailsFor;
      this.closeDetails();
      this.menus.get(username)?.holder.trigger.focus();
    });
    this.summary = h("p", { class: "sl-exam-live-summary" });
    this.draw(snapshot);
    if (this.params.screen === "1") this.pollOnly();
    else if (!this.streaming) this.connect();
    if (!this.ticker) this.ticker = setInterval(() => this.tick(), 1000);
    // Shares and times away drift between changes; the order follows them
    // now and then, not every second, so a row stays put under the cursor.
    if (!this.resorter) this.resorter = setInterval(() => this.sort(), resortMs);
    const { sitting, test, course } = snapshot;
    // Two lines above the actions (test-page-and-live-view D5): the state, the
    // window, the latest end and the server's time; then the test, the course
    // and the duration, with the save status at the right. End now stands
    // apart at the end of the actions.
    const head = h(
      "div",
      { class: "sl-exam-live-head" },
      h(
        "p",
        { class: "sl-exam-live-line" },
        this.badge,
        " ",
        this.state,
        " ",
        this.windowLine,
        this.endsLine ? [h("span", { class: "sl-exam-quiet", "aria-hidden": "true" }, " · "), this.endsLine] : null,
        " ",
        h("small", { class: "sl-exam-quiet sl-exam-live-time" }, `${t("exam.live.serverTime")} `, this.serverClock)
      ),
      h(
        "p",
        { class: "sl-exam-quiet sl-exam-live-line sl-exam-live-about" },
        h(
          "span",
          {},
          h("a", { href: `/exam/tests/${test.id}` }, test.name),
          ` · ${displayClass(course.className)} ${course.subject} · ${sitting.makeup ? `${t("exam.live.makeupSitting")} · ` : ""}${
            this.offline ? t("exam.offline.minutes", { minutes: Math.round(sitting.durationS / 60) }) : t("exam.tests.minutesPerAttempt", { minutes: Math.round(sitting.durationS / 60) })
          }`
        ),
        // The notes, and an attendance, are saved as they change.
        this.yearClosed || this.params.screen === "1" ? null : h("span", { class: "sl-exam-live-saving" }, saveStatus())
      ),
      h(
        "div",
        { class: "sl-exam-actions sl-exam-live-actions" },
        this.windowActions,
        this.screenLink,
        this.offline ? this.startControl(snapshot.sitting) : null,
        this.endControl
      ),
      this.otherAmount,
      this.windowMessage,
      this.offline ? this.handoutLine() : null
    );
    if (this.params.screen === "1") return this.screenView(snapshot);
    if (this.offline) return this.attendanceView(head, snapshot);
    // The legend behind its "?" on the line of the filter chips, the switch between list and plan at its right (D9).
    const legend = helpToggle({
      id: "live-legend",
      title: t("exam.live.legendTitle"),
      content: h(
        "p",
        { class: "sl-exam-quiet sl-exam-legend sl-exam-live-legend" },
        explained(h("span", { class: "sl-exam-legend-item", "data-tone": "good" }, t("exam.live.legendSubmitted")), explain("legendSubmitted")),
        explained(h("span", { class: "sl-exam-legend-item", "data-now": "1" }, t("exam.live.legendNow")), explain("legendNow")),
        explained(h("span", { class: "sl-exam-legend-item", "data-flag": "warn" }, t("exam.live.legendSuspicious")), explain("legendSuspicious")),
        explained(h("span", { class: "sl-exam-legend-item sl-exam-live-legend-flagged" }, t("exam.live.legendFlagged")), explain("legendFlagged"))
      ),
    });
    this.chips = h("span", { class: "sl-exam-switch sl-exam-live-filters", role: "group", "aria-label": t("exam.live.filterLabel") });
    this.shownCount = h("span", { class: "sl-exam-quiet sl-exam-live-shown", role: "status" });
    const view = h(
      "div",
      { class: "sl-exam sl-exam-live" },
      head,
      h("div", { class: "sl-exam-live-chip-line" }, this.chips, legend.button, this.shownCount, this.modeSwitch(snapshot)),
      legend.body,
      (this.table = h(
        "table",
        { class: "sl-exam-table sl-exam-live-table" },
        h(
          "thead",
          {},
          h(
            "tr",
            {},
            headerCell(t("exam.live.columnStudent"), "student"),
            headerCell(t("exam.live.columnStatus"), "status"),
            headerCell(t("exam.live.columnTimeLeft"), "timeLeft"),
            headerCell(t("exam.live.columnClean"), "clean"),
            headerCell(t("exam.live.columnSign"), "sign"),
            headerCell(t("exam.live.columnGrade"), "grade"),
            headerCell(t("exam.live.columnBrowser"), "browser"),
            explained(h("th", { class: "sl-exam-live-note-head" }, h("span", { class: "sl-exam-visually-hidden" }, t("exam.live.columnNote"))), `${t("exam.live.noteHint")}\n${explain("note")}`),
            explained(h("th", { class: "sl-exam-live-menu-head" }, h("span", { class: "sl-exam-visually-hidden" }, t("exam.live.columnMenu"))), explain("actions"))
          )
        ),
        this.body
      )),
      this.planArea,
      this.message
    );
    this.tick();
    return view;
  }

  /**
   * The switch between the list and the seating plan, and the "Seating
   * plan" button for the class of the sitting's course (D10). The switch
   * shows only once the class's plan is loaded; a class without one keeps
   * the list, and its button offers to create one.
   */
  modeSwitch(snapshot) {
    const classId = snapshot.course.classId;
    this.planArea = h("div", { class: "sl-exam-live-plan", hidden: true });
    // The suggestion of groups, filled once the arrangement is known (D5).
    this.suggestSlot = h("span", { class: "sl-exam-actions sl-exam-suggest-slot" });
    const choice = (mode, label) =>
      h("button", { type: "button", class: "sl-exam-action sl-exam-live-mode", "data-mode": mode, "aria-pressed": "false", onClick: () => this.showMode(mode) }, label);
    this.modeButtons = h("span", { class: "sl-exam-actions sl-exam-live-modes", hidden: true }, choice("list", t("exam.live.modeList")), choice("plan", t("exam.live.modePlan")));
    if (classId) this.loadPlan();
    return h(
      "p",
      { class: "sl-exam-actions sl-exam-live-mode-line" },
      this.modeButtons,
      classId ? seatingButton(classId, { sittingId: this.sitting.id }) : null,
      this.suggestSlot
    );
  }

  /** The path of this sitting's arrangement in the API. */
  arrangementPath(rest = "") {
    return `/sittings/${this.sitting.id}/seating${rest}`;
  }

  /**
   * Loads the sitting's arrangement (D6) and draws it: once with a new grid,
   * afterwards - on a `seating` change, or after a move - into the same one.
   */
  async loadPlan() {
    let plan = null;
    try {
      plan = await examApi(this.arrangementPath());
    } catch {
      plan = null;
    }
    this.showArrangement(plan);
  }

  showArrangement(plan) {
    this.plan = plan;
    if (!plan) {
      this.planGrid = null;
      this.planArea.replaceChildren();
      this.modeButtons.hidden = true;
      this.suggestSlot.replaceChildren();
      this.showMode("list", false);
      return;
    }
    const editable = plan.yearClosed !== true;
    if (!this.planGrid || this.planGrid.editable !== editable) {
      this.planGrid = new SeatingGrid({
        editable,
        benches: false,
        photos: plan.photos === true,
        live: true,
        decorate: (card, person) => (this.offline ? this.decorateAttendanceSeat(card, person) : this.decorateSeat(card, person)),
        side: () => this.offPlan(),
        sideTitle: t("exam.live.offPlan"),
        onMove: (operation) => this.moveSeat(operation),
      });
    }
    this.planGrid.draw(plan);
    this.planArea.replaceChildren(this.arrangementHead(plan), this.planGrid.element);
    this.suggestSlot.replaceChildren(...(this.offline && this.twoGroups && !this.yearClosed ? [this.suggestButton()] : []));
    this.modeButtons.hidden = false;
    this.showMode(this.mode === "plan" ? "plan" : chosenMode(), false);
  }

  /**
   * Above the arrangement: what dragging does here, and while the sitting has
   * seats of its own the marker that says so, with "Back to the class's plan".
   */
  arrangementHead(plan) {
    const closed = plan.yearClosed === true;
    return h(
      "div",
      { class: "sl-exam-seating-sitting-head" },
      h("p", { class: "sl-exam-quiet sl-exam-seating-sitting-hint" }, closed ? t("exam.seating.closed") : t("exam.seating.sitting.hint")),
      plan.own
        ? h(
            "p",
            { class: "sl-exam-actions" },
            explained(h("span", { class: "sl-exam-seating-own" }, t("exam.seating.sitting.own")), t("exam.seating.sitting.ownExplain")),
            closed
              ? null
              : explained(
                  confirmButton({
                    class: "sl-exam-seating-reset",
                    kind: "default",
                    label: t("exam.seating.sitting.reset"),
                    armed: t("exam.seating.sitting.resetArmed"),
                    action: () => this.resetArrangement(),
                  }),
                  t("exam.seating.sitting.resetExplain")
                )
          )
        : null
    );
  }

  /** Saves one drop on the arrangement at once; a refusal says so and shows what the server holds (D6). */
  async moveSeat(operation) {
    this.message.textContent = "";
    const seat = this.arrangementPath(`/seats/${encodeURIComponent(operation.username)}`);
    try {
      const plan =
        operation.kind === "seat"
          ? await examApi(seat, { method: "PUT", body: { benchId: operation.benchId, side: operation.side } })
          : await examApi(seat, { method: "DELETE" });
      this.showArrangement(plan);
    } catch (error) {
      this.message.textContent = t("exam.seating.notSaved", { reason: refusal(error) });
      await this.loadPlan();
    }
  }

  async resetArrangement() {
    this.message.textContent = "";
    try {
      this.showArrangement(await examApi(this.arrangementPath(), { method: "DELETE" }));
    } catch (error) {
      this.message.textContent = refusal(error);
    }
  }

  /**
   * "Suggest groups from the seating plan" (D5): a second click applies it,
   * since it overwrites groups. The changed rows and seats follow the
   * answer, and the message line says how many went where.
   */
  suggestButton() {
    return explained(
      confirmButton({
        class: "sl-exam-suggest-groups",
        kind: "default",
        label: t("exam.offline.suggestGroups"),
        armed: t("exam.offline.suggestGroupsArmed"),
        action: () => this.suggestGroups(),
      }),
      t("exam.offline.suggestGroupsExplain")
    );
  }

  async suggestGroups() {
    this.message.textContent = "";
    try {
      const answer = await examApi(`/sittings/${this.sitting.id}/groups/suggest`, { method: "POST" });
      for (const changed of answer.participants) this.update({ ...this.participants.get(changed.username), ...changed });
      this.message.textContent = t("exam.offline.suggestGroupsResult", { a: answer.a, b: answer.b, kept: answer.kept });
    } catch (error) {
      this.message.textContent = refusal(error);
    }
  }

  /** Shows the list or the plan; `remember` keeps the choice in the browser. */
  showMode(mode, remember = true) {
    const plan = mode === "plan" && Boolean(this.planGrid);
    if (remember) chooseMode(mode);
    this.mode = plan ? "plan" : "list";
    this.dataset.view = this.mode;
    if (this.table) this.table.hidden = plan;
    if (this.planArea) this.planArea.hidden = !plan;
    for (const choice of this.modeButtons?.querySelectorAll("[data-mode]") ?? []) choice.setAttribute("aria-pressed", String(choice.dataset.mode === this.mode));
    this.drawPlan();
  }

  /** The participants on no seat of the plan, in the list's order: listed beside it. */
  offPlan() {
    const seated = new Set(this.plan.benches.flatMap((bench) => bench.seats.filter(Boolean).map((person) => person.username)));
    return [...(this.participants?.values() ?? [])].filter((participant) => !seated.has(participant.username));
  }

  /** Brings the seats up to date with the participants, while the plan is shown. */
  drawPlan() {
    if (this.mode !== "plan" || !this.planGrid || this.planArea?.hidden) return;
    this.planGrid.redecorate();
  }

  /**
   * One seat in the live view (D10): status by colour, the clean-share bar
   * while writing or after submission, the grade once submitted, the amber
   * mark for a sign ever recorded and the red tint for one current now -
   * from the same figures as the row. A student of the plan who is no
   * participant is dimmed without figures.
   */
  decorateSeat(card, person) {
    const participant = this.participants?.get(person.username);
    const figures = card.querySelector(".sl-exam-seat-figures");
    if (!participant) {
      card.dataset.status = "absent";
      setTone(card, null);
      delete card.dataset.flag;
      delete card.dataset.now;
      explained(card, t("exam.live.notParticipant"));
      figures.replaceChildren();
      return;
    }
    card.dataset.status = participant.status;
    setTone(card, participant.status === "submitted" ? "good" : null);
    if (hadSign(participant, this.silentFor(participant))) card.dataset.flag = "warn";
    else delete card.dataset.flag;
    flagNow(card, participant);
    const lines = [`${displayPerson(participant)}: ${statusLabels[participant.status]()}`];
    const parts = [];
    if (participant.startedAt !== null) {
      const share = h("span", { class: "sl-exam-seat-share" });
      share.append(...this.shareBar(share, participant));
      lines.push(share.title.split("\n")[0]);
      share.removeAttribute("title");
      parts.push(share);
    }
    const grade = shownGrade(participant);
    if (grade !== null) {
      // The grade so far is set apart as in the list (live-view-running-grade D4); the seat is sized for a grade from the start.
      const running = isRunningGrade(participant);
      parts.push(h("span", { class: running ? "sl-exam-seat-grade sl-exam-live-grade-running" : "sl-exam-seat-grade", "data-grade": String(grade) }, `${t("exam.live.columnGrade")} ${grade}`));
      lines.push(`${t("exam.live.columnGrade")} ${grade} (${gradePoints(participant)})${running ? `\n${explain("gradeRunning")}` : ""}`);
    }
    if (signNow(participant)) lines.push(t("exam.live.legendNow"));
    explained(card, `${lines.join("\n")}\n\n${explain("seat")}`);
    figures.replaceChildren(...parts);
  }

  /**
   * One seat on the attendance page (D7): the row's controls for presence
   * and, with two groups, A and B; the card dimmed while absent and coloured
   * by its group. The controls are built anew only when what they show
   * changed, so a press is never lost to a redraw. A student of the plan who
   * is no participant is dimmed without controls.
   */
  decorateAttendanceSeat(card, person) {
    const participant = this.participants?.get(person.username);
    const figures = card.querySelector(".sl-exam-seat-figures");
    if (!participant) {
      if (card.dataset.status === "absent") return;
      card.dataset.status = "absent";
      delete card.dataset.present;
      delete card.dataset.group;
      delete card.dataset.shown;
      explained(card, t("exam.live.notParticipant"));
      figures.replaceChildren();
      return;
    }
    // The grade and its result are part of what the seat shows (offline-live-view-grade D5): a new one redraws it.
    const shown = `${participant.present}|${this.twoGroups ? participant.group : ""}|${participant.grade ?? ""}|${offlineResultText(participant) ?? ""}`;
    if (card.dataset.shown === shown) return;
    card.dataset.shown = shown;
    delete card.dataset.status;
    card.dataset.present = participant.present ? "1" : "0";
    if (this.twoGroups) card.dataset.group = participant.group;
    else delete card.dataset.group;
    frameByGrade(card, participant);
    const state = [participant.present ? t("exam.offline.present") : t("exam.offline.absent"), this.twoGroups ? t("exam.offline.seatGroup", { group: participant.group }) : null];
    explained(
      card,
      `${displayPerson(participant)}: ${state.filter(Boolean).join(", ")}\n${offlineGradeLine(participant)}\n\n${t("exam.offline.explain.seat")}\n${t("exam.offline.explain.gradeFrame")}`
    );
    const { present, groups } = this.attendanceControls(participant);
    // The grade's line is there without a grade too, kept empty, so a grade appearing changes nothing of the seat's size.
    const grade = participant.grade ?? null;
    const gradeSpan = h("span", { class: "sl-exam-seat-grade", "data-grade": grade === null ? null : String(grade) }, grade === null ? "" : `${t("exam.live.columnGrade")} ${grade}`);
    // replaceChildren turns null into the text "null": without two groups the seat gets only the presence control.
    figures.replaceChildren(...[h("label", { class: "sl-exam-seat-present" }, present), groups ? h("span", { class: "sl-exam-seat-groups" }, ...groups) : null, gradeSpan].filter(Boolean));
  }

  /** Whether a note is being written: a note field in the table has the focus, or a note's popover is open (D8). */
  noteFocused() {
    const active = document.activeElement;
    if (active && this.body?.contains(active) && active.classList.contains("sl-exam-live-note")) return true;
    return [...(this.notes?.values() ?? [])].some((note) => note.popover?.open);
  }

  /**
   * Puts the rows in order, moving them rather than drawing them
   * anew. Not while the mouse is on a button in the table: the button would
   * move away under the click. Nor while a note field has the focus: moving
   * its row would take the focus from it, and the field would jump away
   * while it is typed in.
   */
  sort() {
    // The attendance table keeps the server's order by name: it is walked row by row.
    if (!this.participants || !this.body || this.params.screen === "1" || this.offline) return;
    this.sortHeld = Boolean(this.body.querySelector("button:hover")) || this.noteFocused();
    if (this.sortHeld) return;
    const ordered = [...this.participants.values()]
      .map((participant) => ({ participant, rank: this.rank(participant), key: this.orderKey(participant) }))
      // Not started all share `Infinity`, which compares as equal only by `===`.
      .sort((a, b) => a.rank - b.rank || (a.key === b.key ? 0 : a.key - b.key) || this.order.get(a.participant.username) - this.order.get(b.participant.username))
      .map(({ participant }) => this.rows.get(participant.username))
      .filter(Boolean)
      // The open details move with their row (D7).
      .flatMap((row) => (this.detailsRow && row.dataset.username === this.detailsFor ? [row, this.detailsRow] : [row]));
    if (ordered.some((row, index) => this.body.children[index] !== row)) this.body.append(...ordered);
  }

  /** The projector's view: the same state, clock and counts, large, and no names. */
  screenView(snapshot) {
    const { test, course } = snapshot;
    this.bigRemaining = h("div", { class: "sl-exam-screen-remaining" });
    this.bigLabel = h("div", { class: "sl-exam-screen-label" });
    const view = h(
      "div",
      { class: "sl-exam sl-exam-screen" },
      h("p", { class: "sl-exam-screen-test" }, test.name, h("span", { class: "sl-exam-quiet" }, ` · ${displayClass(course.className)} ${course.subject}`)),
      h("p", { class: "sl-exam-screen-state" }, this.badge),
      this.bigLabel,
      this.bigRemaining,
      h("p", { class: "sl-exam-screen-window" }, this.windowLine),
      this.endsLine ? h("p", { class: "sl-exam-screen-ends" }, this.endsLine) : null,
      h("div", { class: "sl-exam-screen-clock-label" }, t("exam.live.time")),
      h("div", { class: "sl-exam-screen-clock" }, this.serverClock),
      // An offline sitting's screen shows no counts: nothing that tells presence or groups.
      this.offline ? null : h("div", { class: "sl-exam-screen-summary" }, this.summary),
      h("p", { class: "sl-exam-quiet sl-exam-screen-connection" }, this.state)
    );
    this.tick();
    return view;
  }

  /** The server's time now, from the offset of the last answer that carried it. */
  serverNow() {
    return Date.now() + (this.offset ?? 0);
  }

  /** Takes the server's clock from an answer: its time minus the browser's. */
  syncClock(serverTime) {
    if (serverTime) this.offset = Date.parse(serverTime) - Date.now();
  }

  /**
   * Whether the sitting is live, and how long until it opens or closes, by the
   * server's clock. An online sitting stays live after its start window for as
   * long as an attempt runs (sitting-start-window design D2): until `endsAt`,
   * the latest end the server last told, which the view asks for again once
   * the start window has closed.
   */
  drawWindow() {
    if (!this.sitting || !this.badge) return;
    const now = this.serverNow();
    const opens = Date.parse(this.sitting.opensAt);
    const closes = Date.parse(this.sitting.closesAt);
    const ends = this.sitting.endsAt ? Date.parse(this.sitting.endsAt) : null;
    // An offline sitting opens when it is started, never by the clock.
    const notStarted = this.offline && !this.sitting.startedAt;
    const startOpen = !this.offline && opens <= now && now < closes;
    const state = notStarted ? "scheduled" : now < opens ? "scheduled" : now < closes ? "open" : !this.offline && ends !== null && now < ends ? "open" : "over";
    // The latest end the server told during the start window is the planned
    // one; once the start window closed, it tells the running attempts' own.
    if (!this.offline && this.sitting.startOpen && now >= closes && this.endsPolled !== this.sitting.closesAt) {
      this.endsPolled = this.sitting.closesAt;
      this.poll();
    }
    this.dataset.sitting = state;
    this.dataset.startOpen = String(startOpen);
    this.badge.textContent = notStarted ? t("exam.offline.notStarted") : stateLabels[state]();
    this.badge.dataset.state = state;
    if (this.startButton) this.startButton.hidden = !notStarted;
    const remaining = notStarted
      ? t("exam.offline.planned")
      : state === "scheduled"
        ? t("exam.live.opensIn", { time: span(opens - now) })
        : this.offline
          ? state === "open"
            ? t("exam.live.closesIn", { time: span(closes - now) })
            : t("exam.live.closedAgo", { time: span(now - closes) })
          : startOpen
            ? t("exam.live.startClosesIn", { time: span(closes - now) })
            : t("exam.live.startClosed");
    if (this.endsLine) {
      this.endsLine.textContent = state === "over" ? t("exam.live.endsOver") : ends !== null ? t("exam.live.endsAt", { time: format.time(new Date(ends)) }) : "";
    }
    this.serverClock.textContent = format.clock(new Date(now));
    if (this.windowActions) this.windowActions.hidden = state !== "open";
    if (this.endControl) this.endControl.hidden = state !== "open";
    if (this.otherAmount && state !== "open") this.otherAmount.hidden = true;
    for (const control of this.extendStart ?? []) control.hidden = !startOpen;
    const writing = [...(this.participants?.values() ?? [])].some((participant) => participant.status === "writing");
    for (const control of this.extendWriting ?? []) control.hidden = state !== "open" || !writing;
    // The board has nothing to show once the sitting is over.
    if (this.screenLink) this.screenLink.hidden = state === "over";
    const key = `${this.sitting.opensAt} ${this.sitting.closesAt} ${this.sitting.durationS} ${this.sitting.startedAt}`;
    if (key !== this.windowKey) {
      this.windowKey = key;
      // A planned offline sitting shows its plan, a started one its shared window.
      this.windowShown.replaceChildren(this.offline ? displayOfflineWindow(this.sitting, this.periods) : displayStartWindow(this.sitting, this.periods));
    }
    if (this.bigRemaining) {
      if (notStarted) {
        this.bigLabel.textContent = t("exam.offline.notStartedYet");
        this.bigRemaining.textContent = "–";
        return;
      }
      if (!this.offline && state === "open") {
        this.bigLabel.textContent = startOpen ? t("exam.live.bigStartClosesIn") : t("exam.live.bigEndsIn");
        this.bigRemaining.textContent = span(startOpen ? closes - now : (ends ?? now) - now);
        return;
      }
      this.bigLabel.textContent = state === "scheduled" ? t("exam.live.bigOpensIn") : state === "open" ? t("exam.live.bigClosesIn") : t("exam.live.bigClosed");
      this.bigRemaining.textContent = state === "over" ? "–" : span(state === "scheduled" ? opens - now : closes - now);
      return;
    }
    this.remainingText.textContent = ` · ${remaining}`;
  }

  /**
   * End now and the extensions, while the sitting is open
   * (`exam-record-maintenance`): ending asks in a dialog that names how many
   * running attempts it submits. An offline sitting has one "+5 min", which
   * moves its shared window's end; an online one has "+5 min start window"
   * while that is open, and "+5 min writing time" for every running attempt
   * while anyone writes (sitting-start-window design D4). Another amount goes
   * into one minutes field behind "Other…", beside the same buttons with that
   * amount (test-page-and-live-view D6). Each is told beside them. Answers
   * the extensions; End now is `this.endControl`, apart at the end of the line.
   */
  windowControls(sitting) {
    this.windowMessage = h("p", { class: "sl-exam-message sl-exam-live-window-message", role: "status" });
    const send = async (path, minutes) => {
      this.windowMessage.textContent = "";
      try {
        await examApi(`/sittings/${sitting.id}/${path}`, { method: "POST", body: { minutes } });
        await this.poll();
      } catch (error) {
        this.windowMessage.textContent = refusal(error);
      }
    };
    const amount = h("input", { type: "number", min: "1", max: "120", step: "1", value: "10", class: "sl-exam-number sl-exam-live-extend-minutes" });
    // Each extension twice: "+5 min …" in the line, and the same with the amount of the field behind "Other…".
    const extension = ({ path, label, other, className }) => [
      button({ label, class: className, action: () => send(path, 5) }),
      button({ label: other, class: `${className}-by`, action: () => send(path, Number(amount.value)) }),
    ];
    let quick;
    let byAmount;
    if (this.offline) {
      const [five, by] = extension({ path: "extend", label: t("exam.live.extendFive"), other: t("exam.live.extendBy"), className: "sl-exam-live-extend" });
      this.extendAny = [five, by];
      quick = [five];
      byAmount = [by];
    } else {
      this.extendStart = extension({ path: "extend-start", label: t("exam.live.extendStartFive"), other: t("exam.live.extendStartBy"), className: "sl-exam-live-extend-start" });
      this.extendWriting = extension({ path: "extend-writing", label: t("exam.live.extendWritingFive"), other: t("exam.live.extendWritingBy"), className: "sl-exam-live-extend-writing" });
      for (const control of [...this.extendStart, ...this.extendWriting]) control.hidden = true;
      quick = [this.extendStart[0], this.extendWriting[0]];
      byAmount = [this.extendStart[1], this.extendWriting[1]];
    }
    this.otherAmount = h(
      "div",
      { class: "sl-exam-actions sl-exam-live-extend-other-panel", hidden: true },
      formField({ label: t("exam.live.extendOtherLabel"), field: amount, beside: h("span", { class: "sl-exam-unit" }, t("exam.live.minutesUnit")) }),
      byAmount
    );
    const other = h(
      "button",
      {
        type: "button",
        class: "sl-exam-action sl-exam-live-extend-other",
        "aria-expanded": "false",
        onClick: () => {
          const open = this.otherAmount.hidden;
          this.otherAmount.hidden = !open;
          other.setAttribute("aria-expanded", String(open));
          if (open) amount.focus();
        },
      },
      t("exam.live.extendOther")
    );
    this.endControl = dangerButton({
      class: "sl-exam-live-end",
      label: t("exam.live.endNow"),
      describe: () => {
        const count = [...(this.participants?.values() ?? [])].filter((participant) => participant.status === "writing").length;
        return {
          title: t("exam.danger.endTitle"),
          losses: [!this.offline && count > 0 ? t("exam.danger.endRunning", { count }) : null],
          note: this.offline ? t("exam.danger.endOffline") : null,
          confirm: t("exam.danger.endConfirm"),
        };
      },
      action: () => examApi(`/sittings/${sitting.id}/end`, { method: "POST" }),
      done: () => this.poll(),
    });
    this.endControl.hidden = true;
    return h("span", { class: "sl-exam-actions sl-exam-live-window-actions", hidden: true }, quick, other);
  }

  /** The test was discarded: the sitting is gone, so the view stops and leads back to the test. */
  discarded() {
    if (this.dataset.mode === "discarded") return;
    this.stopAll();
    this.dataset.mode = "discarded";
    this.show(
      h(
        "div",
        { class: "sl-exam sl-exam-live" },
        h("p", { class: "sl-exam-message sl-exam-live-discarded", role: "status" }, t("exam.live.discarded")),
        h("p", {}, h("a", { class: "sl-exam-live-back", href: `/exam/tests/${this.testId}` }, this.testName ?? String(this.testId)))
      )
    );
  }

  /**
   * Start, for an offline sitting not yet started: its window opens now for
   * the test's duration. Disabled, with the reason beside it, while a handout
   * does not resolve or a handout variable has no value - the server refuses
   * it too.
   */
  startControl(sitting) {
    const broken = this.handouts.find((handout) => !handout.resolves);
    const missing = this.missingVariables.join(", ");
    const blocked = broken
      ? t("exam.offline.startBlocked", { group: broken.group, path: broken.path })
      : missing
        ? t("exam.errors.tests.handoutVariablesMissing", { names: missing })
        : null;
    this.startButton = button({
      label: t("exam.offline.start"),
      kind: "primary",
      class: "sl-exam-live-start",
      disabled: blocked !== null,
      title: blocked,
      hidden: Boolean(sitting.startedAt),
      action: async () => {
        this.windowMessage.textContent = "";
        try {
          await examApi(`/sittings/${sitting.id}/start`, { method: "POST" });
          await this.poll();
        } catch (error) {
          this.windowMessage.textContent = refusal(error);
        }
      },
    });
    return [
      this.startButton,
      blocked ? h("span", { class: "sl-exam-message sl-exam-live-start-blocked", role: "status" }, ` ${blocked}`) : null,
    ];
  }

  /**
   * The test's handouts, a path that does not resolve in red and each that
   * resolves with its print buttons, dated with this sitting
   * (print-offline-handout design D4); then the variables without a value in red.
   */
  handoutLine() {
    if (this.paper) {
      return h(
        "p",
        { class: "sl-exam-quiet sl-exam-live-handouts sl-exam-live-sheets" },
        (this.twoGroups ? ["A", "B"] : ["A"]).flatMap((group, index) => [
          index ? " · " : null,
          `${t("exam.paper.sheetLabel", { group })} `,
          sheetPrintControls(`/exam/sittings/${this.sitting.id}`, group),
        ])
      );
    }
    if (this.handouts.length === 0) return h("p", { class: "sl-exam-quiet sl-exam-live-handouts" }, t("exam.offline.noHandout"));
    return h(
      "p",
      { class: "sl-exam-quiet sl-exam-live-handouts" },
      this.handouts.flatMap((handout, index) => [
        index ? " · " : null,
        `${t("exam.offline.handoutLabel", { group: handout.group })} `,
        h("code", { class: handout.resolves ? "sl-exam-handout-path" : "sl-exam-handout-path is-broken", "data-group": handout.group }, handout.path),
        handout.resolves
          ? [
              " ",
              handoutPrintControls(
                `/exam/sittings/${this.sitting.id}`,
                handout,
                this.missingVariables.filter((name) => (handout.variables ?? []).includes(name))
              ),
            ]
          : null,
      ]),
      this.missingVariables.length > 0
        ? [
            h("br", {}),
            h(
              "span",
              { class: "sl-exam-live-missing-variables" },
              `${t("exam.offline.variablesMissing")} `,
              this.missingVariables.flatMap((name, index) => [index ? ", " : null, h("code", { class: "sl-exam-variable-name is-missing", "data-variable": name }, name)])
            ),
          ]
        : null
    );
  }

  /**
   * The teacher's page of an offline sitting: the attendance table under the
   * controls, or the sitting's arrangement with the same controls on every
   * seat (D7), by the same switch as the live view.
   */
  attendanceView(head, snapshot) {
    const groups = this.twoGroups;
    const view = h(
      "div",
      { class: "sl-exam sl-exam-live sl-exam-attendance" },
      head,
      this.summary,
      this.modeSwitch(snapshot),
      (this.table = h(
        "table",
        { class: "sl-exam-table sl-exam-attendance-table" },
        h(
          "thead",
          {},
          h(
            "tr",
            {},
            h("th", {}, t("exam.live.columnStudent")),
            h("th", {}, t("exam.offline.columnPresent")),
            groups ? h("th", {}, t("exam.offline.columnGroup")) : null,
            // The grade the sheet counts (offline-live-view-grade D5), teachers only.
            explained(h("th", {}, t("exam.live.columnGrade")), t("exam.offline.explain.grade")),
            h("th", {}, noteHead())
          )
        ),
        this.body
      )),
      this.planArea,
      this.message
    );
    this.tick();
    return view;
  }

  /**
   * The controls of a participant's presence and, with two groups, group:
   * the checkbox and the A/B buttons, shared by the row and the seat (D7).
   * Each change is saved at once and redraws both from the answer.
   */
  attendanceControls(participant) {
    const username = participant.username;
    const save = async (body) => {
      this.message.textContent = "";
      try {
        const saved = await countedAsSaving(examApi(`/sittings/${this.sitting.id}/participants/${encodeURIComponent(username)}`, { method: "PUT", body }));
        // Merged into what is known of them now, so a note written meanwhile stays.
        this.update({ ...this.participants.get(username), ...saved });
      } catch (error) {
        this.message.textContent = refusal(error);
        this.update(this.participants.get(username) ?? participant);
      }
    };
    const present = h("input", {
      type: "checkbox",
      class: "sl-exam-attendance-present",
      checked: participant.present,
      "aria-label": t("exam.offline.presentLabel", { name: displayPerson(participant) }),
      onChange: (event) => save({ present: event.target.checked }),
    });
    const groupButton = (group) =>
      h(
        "button",
        {
          type: "button",
          class: "sl-exam-action sl-exam-attendance-group",
          "data-group": group,
          "aria-pressed": String(participant.group === group),
          onClick: () => (participant.group === group ? null : save({ group })),
        },
        group
      );
    return { present, groups: this.twoGroups ? [groupButton("A"), groupButton("B")] : null };
  }

  /** One row of the attendance table: present or absent, and the group when there are two handouts. */
  attendanceRow(participant) {
    const username = participant.username;
    const { present, groups } = this.attendanceControls(participant);
    const tr = h(
      "tr",
      { "data-username": username, "data-present": participant.present ? "1" : "0", "data-group": this.twoGroups ? participant.group : null },
      this.attendanceNameCell(participant),
      h("td", {}, h("label", {}, present, " ", participant.present ? t("exam.offline.present") : t("exam.offline.absent"))),
      groups ? h("td", { class: "sl-exam-actions" }, ...groups) : null,
      this.offlineGradeCell(participant),
      this.noteCell(participant)
    );
    this.rows.set(username, tr);
    return tr;
  }

  /**
   * The name cell of the attendance table, framed by the grade (offline-live-
   * view-grade D6), with the grade and what the frame means on hover.
   */
  attendanceNameCell(participant) {
    const cell = frameByGrade(this.nameCell(participant), participant);
    return explained(cell, `${displayPerson(participant)}: ${offlineGradeLine(participant)}\n${t("exam.offline.explain.gradeFrame")}`);
  }

  /**
   * An offline participant's grade in the attendance table (D5): the grade
   * the sheet counts, its result in the tooltip as the sheet's hover gives
   * it, "–" without one.
   */
  offlineGradeCell(participant) {
    const cell = h("td", { class: "sl-exam-live-grade" });
    const grade = participant.grade ?? null;
    if (grade === null) {
      cell.append("–");
      return explained(cell, t("exam.offline.explain.grade"));
    }
    cell.dataset.grade = String(grade);
    cell.append(String(grade));
    const result = offlineResultText(participant);
    return explained(cell, `${result ? `${result}\n` : ""}${t("exam.offline.explain.grade")}`);
  }

  /**
   * A participant's name cell: the photo or initials before the name
   * (`student-photos`), a Matura candidate of the course standing out
   * (`exam-participant-role`), and a retake marked.
   */
  nameCell(participant) {
    const name = [personLabel(participant, { candidate: false, name: [displayPerson(participant), participant.examParticipant ? candidateNote() : null] }), retakeMark(participant)];
    return participant.examParticipant ? h("td", candidateMark(), name) : h("td", {}, name);
  }

  /** Draws a whole snapshot. */
  draw(snapshot) {
    this.syncClock(snapshot.serverTime);
    this.sitting = snapshot.sitting;
    this.testAttempts = snapshot.test.attempts ?? 0;
    this.received = performance.now();
    this.participants = new Map(snapshot.participants.map((participant) => [participant.username, { ...participant, at: performance.now() }]));
    this.order = new Map(snapshot.participants.map((participant, index) => [participant.username, index]));
    const rows = snapshot.participants.map((participant) => this.place(participant.username));
    // Details of somebody no longer listed close.
    if (this.detailsFor !== null && !this.participants.has(this.detailsFor)) this.closeDetails();
    if (this.noteFocused()) {
      // Every row stays where it is; only those gone and those new change.
      for (const row of [...this.body.children]) if (!rows.includes(row) && row !== this.detailsRow) row.remove();
      for (const row of rows) if (!row.isConnected) this.body.append(row);
    } else this.body.replaceChildren(...rows.flatMap((row) => (this.detailsRow && row.dataset.username === this.detailsFor ? [row, this.detailsRow] : [row])));
    this.sort();
    this.summarize();
    this.drawPlan();
  }

  /**
   * One participant's row, drawn from what is known of them now, on one line
   * (test-page-and-live-view D7): student, status, time left, the clean
   * share, the mark of their signs, grade, the bound browser, the note mark
   * and the row's menu. Every other figure is in their details.
   */
  row(username) {
    const participant = this.participants.get(username);
    if (this.offline) return this.attendanceRow(participant);
    const tr = h(
      "tr",
      { "data-username": username, "data-status": participant.status },
      // A Matura candidate of the course stands out (`exam-participant-role`); the class's screen shows no names at all.
      this.nameCell(participant),
      this.statusCell(participant),
      explained(h("td", { class: "sl-exam-live-left" }, participant.remainingMs === null ? "" : clock(participant.remainingMs)), explain("timeLeft")),
      this.focusCell(participant),
      this.signCell(participant),
      this.gradeCell(participant),
      this.boundCell(participant),
      this.noteCell(participant),
      this.menuCell(participant)
    );
    // A submitted row is green; the sign cell was filled before the row existed, so its flag follows here.
    setTone(tr, participant.status === "submitted" ? "good" : null);
    flagRow(tr);
    flagNow(tr, participant);
    tr.hidden = !this.passesFilter(participant);
    this.rows.set(username, tr);
    return tr;
  }

  /**
   * The status, and while writing how many of the test's questions they have
   * closed: "writing 4/12" (exam-one-question-forward D11); a card shows the
   * figure alone.
   */
  statusCell(participant) {
    const label = statusLabels[participant.status]();
    if (participant.closed === null || participant.closed === undefined) return explained(h("td", { class: "sl-exam-live-status" }, label), explain("status"));
    const figures = { closed: participant.closed, count: participant.count };
    return explained(
      h("td", { class: "sl-exam-live-status" }, h("span", { class: "sl-exam-live-status-word" }, `${label} `), h("span", { class: "sl-exam-live-progress" }, t("exam.live.progress", figures))),
      `${t("exam.live.progressTitle", figures)}\n${explain("status")}`
    );
  }

  /**
   * The row of `username` drawn from what is known of them now, and kept as
   * the row of record. A row already on the page is drawn anew around its
   * kept cells - the note's and the menu's, the last two - so a popover open
   * from them never leaves the page and keeps its focus (exam-live-teacher-
   * notes D3, test-page-and-live-view D8): its attributes and every other
   * cell are replaced in place. Its open details follow.
   */
  place(username) {
    const old = this.rows.get(username);
    const fresh = this.row(username);
    const slots = [...fresh.querySelectorAll(":scope > [data-keep]")];
    if (old && slots.length > 0) {
      this.rows.set(username, old);
      const kept = [...old.children].filter((cell) => cell.matches("[data-kept]"));
      for (const name of old.getAttributeNames()) if (!fresh.hasAttribute(name)) old.removeAttribute(name);
      for (const name of fresh.getAttributeNames()) old.setAttribute(name, fresh.getAttribute(name));
      for (const cell of [...old.children]) if (!kept.includes(cell)) cell.remove();
      for (const slot of slots) slot.remove();
      if (kept.length > 0) kept[0].before(...fresh.children);
      else old.append(...fresh.children);
      this.refreshDetails(username);
      return old;
    }
    this.refreshDetails(username);
    return fresh;
  }

  /**
   * The cell with the teacher's note on `participant` (exam-live-teacher-notes
   * D3): a field that takes line breaks, saved as it changes with the marks
   * of the sheet's fields, disabled in a closed year. Made once per
   * participant and kept; drawing it again takes the note the server sent -
   * into the field only while it is not being typed in. Nothing on the view
   * for the class.
   *
   * In the attendance table of an offline sitting the field stands in the
   * row. In the live view of an online sitting the row holds a mark instead,
   * filled while a note exists and with the note on mouse-over; the mark, or
   * Note in the row's menu, opens the field in a popover at the row
   * (test-page-and-live-view D8). While the cell is on the page a placeholder
   * stands in for it, and `place` keeps the cell.
   */
  noteCell(participant) {
    if (this.params.screen === "1") return null;
    const username = participant.username;
    let note = this.notes.get(username);
    if (!note) {
      const field = h("textarea", {
        class: "sl-exam-live-note",
        rows: this.offline ? "2" : "4",
        maxlength: "4000",
        "aria-label": t("exam.live.noteFor", { name: displayPerson(participant) }),
      });
      note = { field, stored: null, popover: null };
      if (this.offline) note.cell = h("td", { class: "sl-exam-live-note-cell", "data-kept": "" }, field);
      else {
        note.mark = h(
          "button",
          {
            type: "button",
            class: "sl-exam-icon-button sl-exam-live-note-mark",
            "aria-label": t("exam.live.noteFor", { name: displayPerson(participant) }),
            onClick: () => this.openNote(username),
          },
          icon("message-square")
        );
        note.cell = h("td", { class: "sl-exam-live-note-cell", "data-kept": "" }, note.mark);
      }
      // While it is typed in, saving or refused, the field holds what the teacher wrote.
      note.busy = () => document.activeElement === field || field.classList.contains("is-saving") || field.classList.contains("is-refused");
      note.show = () => {
        field.value = note.stored ?? "";
        field.markSaved(field.value);
      };
      saveOnChange(field, {
        save: (text) => examApi(`/tests/${this.testId}/teacher-notes/${encodeURIComponent(username)}`, { method: "PUT", body: { text } }),
        onSaved: (answer) => {
          note.stored = answer?.teacherNote ?? null;
          this.markNote(note);
          if (document.activeElement !== field) note.show();
        },
      });
      // Left without a change: it takes the note as the server has it now.
      // After the field's own `change`, which may come after the blur and
      // starts the save of what was typed.
      field.addEventListener("blur", () =>
        setTimeout(() => {
          if (!note.busy()) note.show();
        })
      );
      this.notes.set(username, note);
    }
    note.stored = participant.teacherNote ?? null;
    note.field.disabled = this.yearClosed;
    this.markNote(note);
    if (!note.busy()) note.show();
    if (!note.cell.isConnected) return note.cell;
    return h("td", { "data-keep": "note" });
  }

  /** The note mark follows the stored note: filled with the note as its tooltip, empty without one. */
  markNote(note) {
    note.cell.dataset.noted = note.stored === null ? "0" : "1";
    if (!note.mark) return;
    note.mark.setAttribute("aria-pressed", String(note.stored !== null));
    note.mark.title = note.stored ?? t("exam.live.noNote");
  }

  /**
   * Opens the note on `username` in a popover at their row's mark: the
   * field, saved as it changes. Escape puts the focus back on the mark, a
   * click outside closes it, and while it is open the rows stay where they
   * are; closing it lets them follow.
   */
  openNote(username) {
    const note = this.notes.get(username);
    if (!note?.mark) return;
    if (note.popover?.open) {
      note.popover.close();
      return;
    }
    note.popover = popover({
      anchor: note.mark,
      host: note.cell,
      content: [h("p", { class: "sl-exam-quiet sl-exam-live-note-hint" }, t("exam.live.noteHint")), note.field],
      label: note.field.getAttribute("aria-label"),
      class: "sl-exam-live-note-popover",
      returnFocus: note.mark,
      leave: true,
      onClose: () => {
        note.popover = null;
        setTimeout(() => this.sort());
      },
    });
    note.field.focus();
  }

  /**
   * The row's menu (D7): Details, Unbind browser while the attempt is open,
   * Note, and for an admin Delete attempt with today's dialog. Its items are
   * read from what is known of the participant when it opens. Kept like the
   * note's cell, so it stays open while the row is drawn anew.
   */
  menuCell(participant) {
    if (this.params.screen === "1") return null;
    const username = participant.username;
    let entry = this.menus.get(username);
    if (!entry) {
      const holder = menu({
        label: t("exam.live.menuFor", { name: displayPerson(participant) }),
        class: "sl-exam-live-menu",
        items: () => this.rowItems(username),
      });
      entry = { holder, cell: h("td", { class: "sl-exam-live-menu-cell", "data-kept": "" }, holder) };
      this.menus.set(username, entry);
    }
    if (!entry.cell.isConnected) return entry.cell;
    return h("td", { "data-keep": "menu" });
  }

  /** The items of the menu of `username`'s row, as they stand now. */
  rowItems(username) {
    const participant = this.participants.get(username);
    const open = participant.attemptId !== null;
    return [
      {
        key: "details",
        label: this.detailsFor === username ? t("exam.live.hideDetails") : t("exam.live.details"),
        class: "sl-exam-live-details-item",
        action: () => this.toggleDetails(username),
      },
      {
        key: "reopen",
        label: t("exam.live.reopen"),
        class: "sl-exam-live-reopen",
        hidden: !open,
        // Once the sitting is over the reviews show the right answers (exam-reopen-after-submission D3).
        reason: participant.status === "submitted" && (!participant.reopenable || this.dataset.sitting === "over") ? t("exam.live.reopenOver") : null,
        action: () => this.openReopen(participant),
      },
      {
        key: "release",
        label: t("exam.live.release"),
        class: "sl-exam-live-release",
        hidden: !(participant.status === "writing" && open),
        action: () => this.release(participant),
      },
      { key: "note", label: t("exam.live.noteItem"), class: "sl-exam-live-note-item", action: () => this.openNote(username) },
      {
        key: "delete",
        label: t("exam.live.deleteAttempt"),
        class: "sl-exam-live-delete sl-exam-admin",
        hidden: !(this.admin && open),
        danger: {
          describe: () => ({ title: t("exam.danger.attemptTitle", { name: displayPerson(participant) }), losses: [t("exam.danger.attemptLoss")], confirm: t("exam.danger.attemptConfirm") }),
          action: () => examApi(`/attempts/${participant.attemptId}`, { method: "DELETE" }),
          // An admin's correction: the participant counts as not started again.
          done: () => {
            this.message.textContent = t("exam.live.attemptDeleted", { name: displayPerson(participant) });
          },
        },
      },
    ];
  }

  /**
   * The browser an open attempt is bound to, shortened: its label, "unknown"
   * for a binding from before browser strings were kept, and after an unbind
   * that the attempt waits for the next browser - replaced by that browser's
   * label as soon as the change arrives. Nothing once there is no open
   * attempt. The full string is in the details.
   */
  boundCell(participant, { full = false, element = "td" } = {}) {
    const cell = explained(h(element, { class: "sl-exam-live-bound" }), explain(full ? "boundBrowser" : "browser"));
    if (participant.status !== "writing") cell.append("–");
    else if (participant.bound === false) {
      cell.dataset.bound = "waiting";
      cell.append(h("span", { class: "sl-exam-quiet" }, t("exam.live.boundWaiting")));
    } else if (!participant.boundBrowser?.full) {
      cell.dataset.bound = "unknown";
      cell.append(h("span", { class: "sl-exam-quiet" }, t("exam.live.boundUnknown")));
    } else {
      cell.dataset.bound = "known";
      cell.append(browserCell(participant.boundBrowser, { full }));
    }
    return cell;
  }

  /** The requests refused from another browser, with the browser refused last in full: a figure of the details. */
  refusedFigure(participant) {
    return explained(
      h(
        "span",
        { class: "sl-exam-live-refused" },
        participant.refused === 0
          ? t("exam.live.refusedNone")
          : participant.bound === false
            ? t("exam.live.refusedReleased", { count: participant.refused })
            : t("exam.live.refused", { count: participant.refused }),
        participant.refused > 0 && participant.refusedBrowser ? [" · ", browserCell(participant.refusedBrowser, { full: true })] : null
      ),
      explain("otherBrowsers")
    );
  }

  /**
   * The clean share of the attempt so far - or of the whole attempt once
   * submitted - as a bar and a percentage, with how often and how long the
   * page was left (D1). Nothing for somebody who has not started.
   */
  focusCell(participant) {
    const cell = h("td", { class: "sl-exam-live-focus" });
    this.fillFocus(cell, participant);
    return cell;
  }

  /**
   * What is known of a participant's attempt now (D1): the time away by the
   * focus log, counted on while they are away; the time in any of the four
   * signs, which the server counts in at most one each; the clean share,
   * kept within [0, 1] against the rounding of the spans; and the clean
   * time. Nothing before they start.
   */
  cleanFigures(participant) {
    if (participant.startedAt === null) return null;
    const sinceReceived = performance.now() - participant.at;
    const awayMs = participant.focusMs + (participant.away ? sinceReceived : 0);
    const suspectMs = awayMs + (participant.hiddenMs ?? 0) + (participant.outMs ?? 0) + (participant.slowMs ?? 0);
    const end = participant.submittedAt ? Date.parse(participant.submittedAt) : this.serverNow();
    const elapsed = Math.max(0, end - Date.parse(participant.startedAt));
    const share = elapsed <= 0 ? 1 : Math.min(1, Math.max(0, 1 - suspectMs / elapsed));
    return { awayMs, suspectMs, share, elapsed, cleanMs: Math.max(0, elapsed - suspectMs) };
  }

  /** The bar of a clean share with its percentage, and the cell's level and tooltip (D1/D3). */
  shareBar(element, participant) {
    const { share, cleanMs, elapsed } = this.cleanFigures(participant);
    const percent = format.fixedPercent(Math.floor(share * 1000) / 1000, 1);
    element.dataset.level = focusLevel(share);
    explained(element, `${t("exam.live.cleanOf", { percent, clean: span(cleanMs), elapsed: span(elapsed) })}\n${explain("share")}`);
    return [
      h(
        "span",
        { class: "sl-exam-live-bar", role: "meter", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(share * 100)), "aria-label": t("exam.live.cleanShare", { percent }) },
        h("span", { class: "sl-exam-live-bar-fill", style: `width: ${share * 100}%` })
      ),
      " ",
      h("span", { class: "sl-exam-live-share" }, percent),
    ];
  }

  /**
   * The clean share in one line, the bar and its percentage (D7); how often
   * and how long the page was left stands in its tooltip and in the details.
   */
  fillFocus(cell, participant) {
    if (!cell) return;
    if (participant.startedAt === null) {
      delete cell.dataset.level;
      cell.removeAttribute("title");
      cell.replaceChildren("–");
      return;
    }
    const { awayMs } = this.cleanFigures(participant);
    cell.replaceChildren(...this.shareBar(cell, participant));
    cell.title = `${cell.title}\n${focusText(participant, awayMs)}`;
  }

  /** The focus log as the details show it: how often and how long the page was left, explained. */
  fillFocusLog(element, participant) {
    if (!element) return;
    const figures = this.cleanFigures(participant);
    element.textContent = figures === null ? "–" : focusText(participant, figures.awayMs);
  }

  /**
   * Every sign of `participant` (D7): left the page, a manipulated browser,
   * hidden by timing, out of full screen, full screen not available, without
   * a heartbeat, the tick rate down, and requests refused from another
   * browser - each `{ key, text, detail, now, ms }`, in the order the sign
   * mark takes them: a current one first, then the one with the most time,
   * then the others in this order.
   */
  signs(participant) {
    const signs = [];
    const figures = this.cleanFigures(participant);
    if (participant.focusCount > 0 && figures) {
      signs.push({ key: "away", explain: "focusLog", text: signLabels.away(participant.focusCount), detail: focusText(participant, figures.awayMs), now: Boolean(participant.away), ms: figures.awayMs });
    }
    if (participant.tampered?.length > 0) {
      signs.push({ key: "tampered", explain: "tampered", text: signLabels.tampered(), detail: t("exam.live.browserManipulated", { names: participant.tampered.join(", ") }), now: false, ms: 0 });
    }
    if (participant.hiddenCount > 0) {
      signs.push({ key: "hidden", explain: "hidden", text: signLabels.hidden(participant.hiddenCount), detail: t("exam.live.hiddenByTiming", { count: participant.hiddenCount, time: duration(participant.hiddenMs) }), now: Boolean(participant.nowHidden), ms: participant.hiddenMs ?? 0 });
    }
    if (participant.outCount > 0) {
      signs.push({ key: "out", explain: "out", text: signLabels.out(participant.outCount), detail: t("exam.live.outOfFullscreen", { count: participant.outCount, time: duration(participant.outMs) }), now: Boolean(participant.nowOut), ms: participant.outMs ?? 0 });
    }
    const silent = this.silentFor(participant);
    if (silent !== null && silent > silentWarnMs) {
      signs.push({ key: "silent", explain: "silent", text: signLabels.silent(), detail: t("exam.live.noHeartbeat", { time: duration(silent) }), now: true, ms: silent });
    }
    if ((participant.slowCount ?? 0) > 0) {
      signs.push({ key: "tickDown", explain: "tickDown", text: signLabels.tickDown(participant.slowCount), detail: t("exam.live.tickRateDown", { count: participant.slowCount, time: duration(participant.slowMs) }), now: Boolean(participant.nowSlow), ms: participant.slowMs ?? 0 });
    }
    if (participant.fullscreenUnavailable) {
      signs.push({ key: "unavailable", explain: "unavailable", text: signLabels.unavailable(), detail: t("exam.live.fullscreenUnavailable"), now: false, ms: 0 });
    }
    if (participant.refused > 0) {
      signs.push({ key: "refused", explain: "refused", text: signLabels.refused(participant.refused), detail: t("exam.live.refused", { count: participant.refused }), now: false, ms: 0 });
    }
    // A sign counts as current only while they write.
    const writing = participant.status === "writing";
    return signs
      .map((sign, index) => ({ ...sign, now: writing && sign.now, index }))
      .sort((a, b) => Number(b.now) - Number(a.now) || b.ms - a.ms || a.index - b.index);
  }

  /**
   * The sign column (D7): one short mark - the first of the participant's
   * signs - and "+n" for the others, every sign with its figures and its
   * explanation in the tooltip. Carries `data-suspicious` and `data-down`,
   * which the amber stripe reads.
   */
  signCell(participant) {
    const cell = h("td", { class: "sl-exam-live-sign" });
    this.fillSign(cell, participant);
    return cell;
  }

  fillSign(cell, participant) {
    if (!cell) return;
    const signs = this.signs(participant);
    const suspicious = signs.some((sign) => ["tampered", "hidden", "out", "unavailable", "silent"].includes(sign.key));
    cell.dataset.suspicious = suspicious ? "1" : "0";
    cell.dataset.down = (participant.slowCount ?? 0) > 0 ? "1" : "0";
    if (signs.length === 0) {
      cell.removeAttribute("title");
      cell.classList.remove("sl-exam-explained");
      delete cell.dataset.sign;
      cell.replaceChildren("–");
    } else {
      const [first, ...rest] = signs;
      cell.dataset.sign = first.key;
      cell.replaceChildren(
        h("span", { class: "sl-exam-live-sign-mark", "data-now": first.now ? "1" : null }, first.text),
        ...(rest.length > 0 ? [" ", h("span", { class: "sl-exam-quiet sl-exam-live-sign-more" }, t("exam.live.signMore", { count: rest.length }))] : [])
      );
      explained(cell, signs.map((sign) => `${sign.detail} - ${explain(sign.explain)}`).join("\n"));
    }
    flagRow(cell.closest("tr"));
  }

  /**
   * The grade of a submitted participant, with the points in its tooltip (D5);
   * while writing, the grade so far, muted and italic with its own
   * explanation (live-view-running-grade D4); "–" before starting.
   */
  gradeCell(participant) {
    const cell = h("td", { class: "sl-exam-live-grade" });
    const grade = shownGrade(participant);
    if (grade === null) {
      cell.append("–");
      return explained(cell, explain("grade"));
    }
    cell.dataset.grade = String(grade);
    cell.append(String(grade));
    if (isRunningGrade(participant)) {
      cell.classList.add("sl-exam-live-grade-running");
      cell.dataset.running = "";
      return explained(cell, `${gradePoints(participant)}\n${explain("gradeRunning")}`);
    }
    return explained(cell, `${gradePoints(participant)}\n${explain("grade")}`);
  }

  /** How long a writing attempt has gone without a heartbeat now; null once it is not writing. */
  silentFor(participant) {
    if (participant.status !== "writing" || participant.silentMs === null || participant.silentMs === undefined) return null;
    return participant.silentMs + (performance.now() - (participant.silentAt ?? participant.at));
  }

  /**
   * The stream's tick: the time without a heartbeat per writing attempt,
   * counted on from now, and its current tick rate (exam-fullscreen-tick-rate
   * D7), which changes with every beat without an event of its own.
   */
  silence({ serverTime, silent, share = {}, now = {} }) {
    this.syncClock(serverTime);
    for (const [username, silentMs] of Object.entries(silent)) {
      const participant = this.participants?.get(username);
      if (!participant || participant.status !== "writing") continue;
      Object.assign(participant, { silentMs, silentAt: performance.now() });
      if (username in share) participant.tickShare = share[username];
      // The signs current with the latest beat, and the times so far (D1/D6).
      const current = now[username];
      if (current) {
        Object.assign(participant, { nowHidden: current.hidden, nowOut: current.out, nowSlow: current.slow });
        for (const key of ["hiddenMs", "outMs", "slowMs"]) if (typeof current[key] === "number") participant[key] = current[key];
      }
      const row = this.rows.get(username);
      this.fillSign(row?.querySelector(":scope > .sl-exam-live-sign"), participant);
      this.fillFocus(row?.querySelector(":scope > .sl-exam-live-focus"), participant);
      flagNow(row, participant);
      if (this.detailsFor === username) this.fillDetails(participant);
    }
    this.drawPlan();
  }

  /**
   * Whether `participant` is flagged (D9): writing, and a sign is current,
   * their row carries the amber stripe - a sign was recorded or the tick
   * rate was down - or their clean share's bar is not green.
   */
  flagged(participant) {
    if (participant.status !== "writing") return false;
    if (signNow(participant) || hadSign(participant, this.silentFor(participant))) return true;
    const figures = this.cleanFigures(participant);
    return figures !== null && focusLevel(figures.share) !== "good";
  }

  /** Where `participant` stands in the order (D9): flagged 0, writing 1, not started 2, submitted 3. */
  rank(participant) {
    return this.flagged(participant) ? 0 : statusRank[participant.status];
  }

  /** Whether `participant` is shown under the chosen filter; a flagged participant counts under Writing too. */
  passesFilter(participant) {
    if (this.offline || this.filter === "all") return true;
    if (this.filter === "flagged") return this.flagged(participant);
    return participant.status === this.filter;
  }

  // ------------------------------------------------------------ the details

  /**
   * Opens the details of `username` below their row, or closes them when
   * they are open (D7): one details row at a time.
   */
  toggleDetails(username) {
    if (this.detailsFor === username) {
      this.closeDetails();
      return;
    }
    this.closeDetails();
    const row = this.rows.get(username);
    if (!row) return;
    this.detailsFor = username;
    this.detailsParts = {
      later: explained(h("span", { class: "sl-exam-live-detail-later" }), explain("later")),
      reopened: explained(h("span", { class: "sl-exam-live-detail-reopened" }), explain("reopened")),
      focus: explained(h("span", { class: "sl-exam-live-left-page" }), explain("focusLog")),
      suspicious: h("span", { class: "sl-exam-live-suspicious" }),
      tick: h("span", { class: "sl-exam-live-tick" }),
      bound: h("span", { class: "sl-exam-live-detail-bound" }),
      refused: h("span", { class: "sl-exam-live-detail-refused" }),
    };
    const item = (label, value) => h("div", { class: "sl-exam-live-detail" }, h("span", { class: "sl-exam-live-detail-label" }, label), " ", value);
    const parts = this.detailsParts;
    this.detailsRow = h(
      "tr",
      { class: "sl-exam-live-details", "data-details-for": username },
      h(
        "td",
        { colspan: String(row.children.length), tabindex: "-1" },
        (parts.laterItem = item(t("exam.live.detailLater"), parts.later)),
        (parts.reopenedItem = item(t("exam.live.detailReopened"), parts.reopened)),
        item(t("exam.live.detailFocus"), parts.focus),
        item(t("exam.live.columnSuspicious"), parts.suspicious),
        item(t("exam.live.columnTickRate"), parts.tick),
        item(t("exam.live.columnBoundBrowser"), parts.bound),
        item(t("exam.live.columnOtherBrowsers"), parts.refused)
      )
    );
    row.after(this.detailsRow);
    row.dataset.details = "open";
    this.fillDetails(this.participants.get(username));
    this.detailsRow.firstElementChild.focus({ preventScroll: true });
  }

  closeDetails() {
    if (this.detailsFor === null) return;
    delete this.rows.get(this.detailsFor)?.dataset.details;
    this.detailsRow?.remove();
    this.detailsRow = null;
    this.detailsFor = null;
    this.detailsParts = null;
  }

  /**
   * Fills the open details with every figure of `participant`, each with its
   * explanation: the focus log, the suspicious signs, the tick rate, and the
   * bound and refused browsers with their full strings.
   */
  fillDetails(participant) {
    const parts = this.detailsParts;
    if (!parts || !participant || participant.username !== this.detailsFor) return;
    // How many wait while writing; what was opened again stays after the submission (exam-one-question-forward D11).
    parts.laterItem.hidden = participant.later === null || participant.later === undefined;
    parts.later.textContent = parts.laterItem.hidden ? "" : t("exam.live.laterCount", { count: participant.later });
    const reopened = participant.reopened ?? [];
    parts.reopenedItem.hidden = reopened.length === 0;
    parts.reopened.replaceChildren(
      ...reopened.map((entry) =>
        h(
          "span",
          { class: "sl-exam-live-reopened-entry" },
          t("exam.live.reopenedEntry", { question: entry.text, time: format.time(entry.at), teacher: entry.by }),
          // What the attempt had before it ran again (exam-reopen-after-submission D4).
          entry.submittedAt ? [" · ", t("exam.live.reopenedAfter", { time: format.time(entry.submittedAt), score: entry.score, count: participant.questionCount })] : null
        )
      )
    );
    this.fillFocusLog(parts.focus, participant);
    this.fillSuspicious(parts.suspicious, participant);
    this.fillTick(parts.tick, participant);
    parts.bound.replaceChildren(this.boundCell(participant, { full: true, element: "span" }));
    parts.refused.replaceChildren(this.refusedFigure(participant));
  }

  /** After a row is drawn anew: its open details follow, or close when it is hidden. */
  refreshDetails(username) {
    if (this.detailsFor !== username) return;
    const row = this.rows.get(username);
    const participant = this.participants.get(username);
    if (!row || row.hidden || !participant) {
      this.closeDetails();
      return;
    }
    row.dataset.details = "open";
    this.fillDetails(participant);
  }

  /**
   * The key a participant is ordered by within their status (D2): the clean
   * share, lowest first; `Infinity` for not started, who then go by name.
   */
  orderKey(participant) {
    return this.cleanFigures(participant)?.share ?? Infinity;
  }

  /**
   * The tick rate of the writing page (exam-fullscreen-tick-rate D7): while
   * writing its current share of the student's own rate; once it was down the
   * red "Tickrate Down!" with how often and how long, and while writing the
   * share below it. After the attempt only the figures. Nothing before the
   * start or while the share is not known yet.
   */

  fillTick(cell, participant) {
    if (!cell) return;
    const down = (participant.slowCount ?? 0) > 0;
    const writing = participant.status === "writing";
    const share = writing && participant.tickShare !== null && participant.tickShare !== undefined
      ? h("span", { class: "sl-exam-live-tick-share sl-exam-explained", title: explain("tickShare") }, format.percent(participant.tickShare, 0))
      : null;
    const warning = down
      ? h("span", { class: "sl-exam-live-tickdown sl-exam-explained", title: explain("tickDown") }, t("exam.live.tickRateDown", { count: participant.slowCount, time: duration(participant.slowMs) }))
      : null;
    cell.dataset.down = down ? "1" : "0";
    const parts = [warning, warning && share ? " · " : null, share].filter(Boolean);
    cell.replaceChildren(...(parts.length > 0 ? parts : ["–"]));
  }

  fillSuspicious(cell, participant) {
    if (!cell) return;
    const signs = [];
    if (participant.tampered?.length > 0) {
      signs.push(h("span", { class: "sl-exam-live-tampered sl-exam-explained", title: explain("tampered") }, t("exam.live.browserManipulated", { names: participant.tampered.join(", ") })));
    }
    if (participant.hiddenCount > 0) {
      signs.push(h("span", { class: "sl-exam-live-hidden sl-exam-explained", title: explain("hidden") }, t("exam.live.hiddenByTiming", { count: participant.hiddenCount, time: duration(participant.hiddenMs) })));
    }
    if (participant.outCount > 0) {
      signs.push(h("span", { class: "sl-exam-live-out sl-exam-explained", title: explain("out") }, t("exam.live.outOfFullscreen", { count: participant.outCount, time: duration(participant.outMs) })));
    }
    if (participant.fullscreenUnavailable) {
      signs.push(h("span", { class: "sl-exam-live-unavailable sl-exam-explained", title: explain("unavailable") }, t("exam.live.fullscreenUnavailable")));
    }
    const silent = this.silentFor(participant);
    if (silent !== null && silent > silentWarnMs) {
      signs.push(h("span", { class: "sl-exam-live-silent sl-exam-explained", title: explain("silent") }, t("exam.live.noHeartbeat", { time: duration(silent) })));
    }
    cell.dataset.suspicious = signs.length > 0 ? "1" : "0";
    cell.replaceChildren(...(signs.length === 0 ? ["–"] : signs.flatMap((sign, index) => (index === 0 ? [sign] : [" · ", sign]))));
  }

  /** Puts a changed participant in place of their row. */
  update(participant) {
    if (!participant) return;
    this.participants.set(participant.username, { ...participant, at: performance.now() });
    const old = this.rows.get(participant.username);
    const row = this.place(participant.username);
    if (!this.order.has(participant.username)) this.order.set(participant.username, this.order.size);
    if (old && old !== row) old.replaceWith(row);
    if (!row.isConnected) this.body.append(row);
    this.sort();
    this.summarize();
    this.drawPlan();
  }

  summarize() {
    if (this.offline) {
      const present = [...this.participants.values()].filter((participant) => participant.present).length;
      this.summary.textContent = t("exam.offline.summary", { present, absent: this.participants.size - present });
      return;
    }
    const counts = { all: this.participants.size, flagged: 0, "not started": 0, writing: 0, submitted: 0 };
    for (const participant of this.participants.values()) {
      counts[participant.status] += 1;
      if (this.flagged(participant)) counts.flagged += 1;
    }
    // The class's screen shows the counts in words, no list to filter.
    this.summary.textContent = t("exam.live.summary", { writing: counts.writing, submitted: counts.submitted, notStarted: counts["not started"] });
    if (!this.chips) return;
    this.drawChips(counts);
  }

  /**
   * The filter chips (D9): All, Flagged, Writing, Not started and Submitted,
   * each with its count. A chip already there is changed in place, so it
   * keeps the focus while the counts follow. While a filter other than All is
   * chosen, the line says how many of how many it shows.
   */
  drawChips(counts) {
    if (this.chips.children.length !== filters.length) {
      this.chips.replaceChildren(
        ...filters.map((filter) =>
          explained(
            h("button", { type: "button", class: "sl-exam-action sl-exam-live-filter", "data-filter": filter, "aria-pressed": "false", onClick: () => this.chooseFilter(filter) }),
            explain("filter")
          )
        )
      );
    }
    for (const chip of this.chips.children) {
      const filter = chip.dataset.filter;
      chip.textContent = `${filterLabels[filter]()} ${counts[filter]}`;
      chip.setAttribute("aria-pressed", String(filter === this.filter));
    }
    const shown = [...this.participants.values()].filter((participant) => this.passesFilter(participant)).length;
    this.shownCount.textContent = this.filter === "all" ? "" : t("exam.live.shownOf", { shown, total: counts.all });
  }

  /** Shows only the participants of `filter`; the open details of a row now hidden close. Not stored. */
  chooseFilter(filter) {
    this.filter = filter;
    this.applyFilter();
    this.summarize();
  }

  /** Hides the rows the chosen filter does not show, and their details. */
  applyFilter() {
    if (!this.participants) return;
    for (const participant of this.participants.values()) {
      const row = this.rows.get(participant.username);
      if (row) row.hidden = !this.passesFilter(participant);
    }
    if (this.detailsFor !== null && this.rows.get(this.detailsFor)?.hidden) this.closeDetails();
  }

  /** Counts the time left down between changes. */
  tick() {
    this.drawWindow();
    for (const participant of this.participants?.values() ?? []) {
      const row = this.rows.get(participant.username);
      if (!row || participant.status !== "writing") continue;
      const cell = row.querySelector(":scope > .sl-exam-live-left");
      if (cell && participant.remainingMs !== null) cell.textContent = clock(participant.remainingMs - (performance.now() - participant.at));
      this.fillFocus(row.querySelector(":scope > .sl-exam-live-focus"), participant);
      this.fillSign(row.querySelector(":scope > .sl-exam-live-sign"), participant);
      if (this.detailsFor === participant.username) this.fillDetails(participant);
    }
    // Who is flagged follows the figures: the chips' counts, and the rows the Flagged filter shows.
    if (this.chips && !this.offline && this.params.screen !== "1") {
      if (this.filter === "flagged") this.applyFilter();
      this.summarize();
    }
    this.drawPlan();
  }

  /**
   * The dialog that opens a closed question again for one participant
   * (exam-one-question-forward D8): their closed questions, the last closed
   * first - all of them once submitted -, each with its title, how its answer
   * stands on a ground of the same meaning (exam-reopen-after-submission D7),
   * and its own button. The row follows by the stream.
   */
  async openReopen(participant) {
    const path = `/sittings/${this.params.sitting}/participants/${encodeURIComponent(participant.username)}`;
    const name = displayPerson(participant);
    let questions;
    let submitted;
    try {
      ({ questions, submitted } = await examApi(`${path}/closed`));
    } catch (error) {
      this.message.textContent = refusal(error);
      return;
    }
    const message = h("p", { class: "sl-exam-message", role: "status" });
    const openAgain = async (question, pressed) => {
      pressed.disabled = true;
      try {
        await examApi(`${path}/reopen`, { method: "POST", body: { question: question.question } });
        dialog.close();
        this.message.textContent = t("exam.live.reopenDone", { name });
      } catch (error) {
        pressed.disabled = false;
        message.textContent = refusal(error);
      }
    };
    const entry = (question, index) => {
      const { right, wrong, missing } = question;
      const stand =
        right + wrong === 0
          ? [t("exam.live.reopenUnanswered")]
          : [right > 0 ? t("exam.live.reopenRight", { count: right }) : null, wrong > 0 ? t("exam.live.reopenWrong", { count: wrong }) : null, missing > 0 ? t("exam.live.reopenMissing", { count: missing }) : null];
      const facts = [...stand, !question.finished ? t("exam.live.reopenUnfinished") : index === 0 ? t("exam.live.reopenLast") : null];
      const opener = button({ label: t("exam.live.reopenOpen"), class: "sl-exam-live-reopen-open", "aria-label": t("exam.live.reopenOpenFor", { question: question.name }), action: () => openAgain(question, opener) });
      return h(
        "li",
        { "data-question": String(question.question), "data-tone": reopenTones[question.state] },
        h("div", { class: "sl-exam-live-reopen-question" }, h("strong", { class: "sl-exam-live-reopen-name" }, question.name), question.text === question.name ? null : h("span", { class: "sl-exam-live-reopen-text" }, question.text), h("small", { class: "sl-exam-quiet" }, facts.filter(Boolean).join(" · "))),
        opener
      );
    };
    const dialog = openDialog({
      title: t("exam.live.reopenTitle", { name }),
      class: "sl-exam-live-reopen-dialog",
      body:
        questions.length === 0
          ? h("p", {}, t("exam.live.reopenNone"))
          : [h("p", { class: "sl-exam-live-reopen-hint" }, submitted ? t("exam.live.reopenHintSubmitted") : t("exam.live.reopenHint")), h("ul", { class: "sl-exam-live-reopen-list" }, questions.map(entry))],
      actions: [message, button({ label: t("exam.common.cancel"), class: "sl-exam-dialog-cancel", action: () => dialog.close() })],
    });
  }

  async release(participant) {
    try {
      await examApi(`/attempts/${participant.attemptId}/release`, { method: "POST" });
      this.message.textContent = t("exam.live.released", { name: displayPerson(participant) });
    } catch (error) {
      this.message.textContent = error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.live.releaseFailed");
    }
  }

  // ------------------------------------------------------------ the stream

  /**
   * A page left for another is kept by the browser's back/forward cache with
   * its connections open; enough of them use up the six a browser allows per
   * host over HTTP/1.1, and the next page does not load. So the stream closes
   * when the page is hidden that way and opens again when it is shown.
   */
  watchPage() {
    if (this.watchingPage) return;
    this.watchingPage = true;
    window.addEventListener("pagehide", () => {
      this.resume = this.streaming || Boolean(this.poller);
      this.closeStream();
      this.stopPolling();
    });
    window.addEventListener("pageshow", (event) => {
      if (event.persisted && this.resume) this.connect();
    });
  }

  connect() {
    this.watchPage();
    this.closeStream();
    const source = new EventSource(`/exam/api/sittings/${this.params.sitting}/events`);
    this.source = source;
    this.streaming = true;
    source.addEventListener("open", () => {
      this.failures = 0;
      this.stopPolling();
    });
    // Streaming once the stream's first snapshot is drawn: it replaces every
    // row the first load drew.
    source.addEventListener("snapshot", (event) => {
      this.draw(JSON.parse(event.data));
      this.dataset.mode = "stream";
      this.state.textContent = t("exam.live.streaming");
    });
    source.addEventListener("change", (event) => {
      const change = JSON.parse(event.data);
      this.syncClock(change.serverTime);
      if (change.sitting) this.sitting = change.sitting;
      // The sitting's arrangement changed on another page (D4): only the plan is loaded again.
      if (change.type === "seating") {
        if (this.planArea) this.loadPlan();
        return;
      }
      // The window itself changed (ended, extended, writing time added): every deadline may have moved.
      if (change.participant) this.update(change.participant);
      else this.poll();
    });
    // How long each writing attempt has gone without a heartbeat, every few seconds.
    source.addEventListener("beats", (event) => this.silence(JSON.parse(event.data)));
    source.addEventListener("renew", () => this.connect());
    source.addEventListener("refused", () => this.studentView());
    source.addEventListener("discarded", () => this.discarded());
    source.addEventListener("error", () => {
      if (this.source !== source) return;
      this.failures = (this.failures ?? 0) + 1;
      if (this.failures >= 3 || source.readyState === EventSource.CLOSED) this.fallBack();
    });
  }

  /** Snapshots every 5 s, and the stream tried again every minute. */
  fallBack() {
    this.closeStream();
    this.dataset.mode = "polling";
    this.state.textContent = t("exam.live.polling");
    if (!this.poller) {
      this.poller = setInterval(() => this.poll(), pollMs);
      this.poll();
    }
    clearTimeout(this.retry);
    this.retry = setTimeout(() => {
      this.failures = 0;
      this.connect();
    }, streamRetryMs);
  }

  /**
   * The view for the class: snapshots every 5 s, and never a stream. It says
   * nothing about how it updates (live-view-running-grade D6): the line stays
   * empty until an update fails.
   */
  pollOnly() {
    this.dataset.mode = "polling";
    this.state.textContent = "";
    if (!this.poller) this.poller = setInterval(() => this.poll(), pollMs);
  }

  async poll() {
    try {
      this.draw(await examApi(this.snapshotPath()));
      if (this.dataset.mode === "waiting") this.pollOnly();
    } catch (error) {
      if (error instanceof ExamApiError && error.status === 403) this.studentView();
      // The sitting is gone: its test was discarded, and the stream ended before it could say so.
      else if (error instanceof ExamApiError && error.status === 404) this.discarded();
      // Only the view for the class says so: the live view has its stream to
      // fall back on. A 401 has already sent the page into the login.
      else if (this.params.screen === "1" && error.status !== 401) {
        this.dataset.mode = "waiting";
        this.state.textContent = t("exam.live.waitingForConnection");
      }
    }
  }

  /** The session no longer acts as a teacher: the view stops and says why. */
  studentView() {
    this.stopAll();
    this.dataset.mode = "refused";
    this.state.textContent = t("exam.live.studentView");
    this.body.replaceChildren();
  }

  closeStream() {
    if (this.source) this.source.close();
    this.source = null;
    this.streaming = false;
  }

  stopPolling() {
    clearInterval(this.poller);
    this.poller = null;
    clearTimeout(this.retry);
  }

  stopAll() {
    this.closeStream();
    this.stopPolling();
    clearInterval(this.ticker);
    this.ticker = null;
    clearInterval(this.resorter);
    this.resorter = null;
  }
}

defineExamElement("live", LiveView);
