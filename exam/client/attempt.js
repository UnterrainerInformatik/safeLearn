/**
 * Writing an online test (`online-test`), the student's element:
 *
 * - `test`: the tests open for the reader right now - the one `test:` names,
 *   or all of them when the block names none - each to start or continue; the
 *   writing page of the attempt; and after submission the points and the
 *   grade, nothing more
 *
 * An attempt is written one question at a time and only forward
 * (exam-one-question-forward D5/D6): the server sends the current question
 * alone, "Next" closes it and brings the following one, "Later" puts it off
 * once, and "Next" on the last open question reads "Submit" and submits. The
 * page keeps no earlier question and writes no history entry.
 *
 * Every change of an answer is saved at once. The countdown runs from the
 * time the server says is left, refreshed by every save, so the reader's
 * clock never matters; at zero the page asks the server, which has submitted
 * the attempt. The page reports leaving it and coming back (the focus log),
 * and sends a heartbeat that tells the server, independently of the
 * browser's visibility and focus properties, whether the page was shown, and
 * whether those properties were replaced. A teacher sees both; neither ever
 * changes the grade.
 *
 * An attempt is written in full screen (exam-fullscreen-tick-rate design
 * D1/D2): the only way to start one is the button that requests full screen,
 * a resumed attempt shows its questions behind "Continue in full screen", and
 * a page that left full screen shows a bar with the way back, which never
 * covers the questions. A browser that refuses full screen still writes; the
 * server flags it. The heartbeat also carries the timer ticks and whether the
 * page was out of full screen. Once the attempt is submitted - by the student
 * or by the server at the deadline - the page leaves full screen by itself
 * and shows the result (exam-fullscreen-chrome D4). A teacher's try ends the
 * same way at its last question's Submit or its deadline, with a closing page in
 * place of the result (exam-preview-chrome D4).
 *
 * While the attempt is open the page around it offers no way off it: the
 * element announces writing (`sl-exam-writing`), the module's client sets
 * `sl-writing` on <html>, which hides the sidebar, the burger, the top bar's
 * buttons and the settings menu, and makes the hot-reload client skip its
 * reloads (exam-fullscreen-chrome D1-D3). A preview announces itself as one,
 * so the client sets `sl-previewing` instead: the same chrome is hidden, but
 * hot reload still reloads the page (exam-preview-chrome D1/D2).
 *
 * The controls - buttons, countdown, messages - are in the reader's own
 * language; questions and answers stay in the course's language and are
 * marked with it (`ui-language`, design.md, D7).
 *
 * An offline sitting open for the reader (`offline-test`) is listed among
 * them with its time left and, when the test has a handout, the link to the
 * reader's handout - nothing to start, nothing written here. It goes when its
 * window closes, as the stream says.
 *
 * - `handout-watch`: on a handout's page, replaces the handout with a notice
 *   the moment its sitting leaves the reader's open tests (exam-offline-
 *   sittings design D6) - a courtesy, the server refuses the next request
 *   anyway; on a project's handout it asks once a minute whether the
 *   project still runs for the reader (`project-handout`)
 *
 * With `preview: 1` a teacher tries the test as a student would see it, on
 * the test's own preview page: shuffled, in the course's language, with the
 * first sitting's countdown - but nothing is saved, the focus is not
 * reported, and nothing is submitted: the page walks through the questions by
 * itself in the same order of steps (`tryOf`), and Submit and the deadline only end the
 * preview, with a button to start it again (exam-preview-chrome D4/D5).
 *
 * Answers are identified by the tokens the server gave this attempt; the page
 * never learns which answer is correct. A question's text and answers are
 * stored markup, sanitized when the pool was imported.
 */

import { announce, CALM_MS, defineExamElement, ExamApiError, ExamElement, examApi, h, t } from "./frame.js";
import { displayClass } from "./classes.js";

/** How often a project's handout asks whether it still runs for the reader (project-handouts design D5). */
const projectPollMs = 60 * 1000;

/** How often the writing page sends its heartbeat (exam-hidden-page-signals design D2). */
const beatMs = 5000;

/**
 * The extra beat at a change of full screen is only sent this long after the
 * previous one (exam-fullscreen-tick-rate D2): above the server's 1 s minimum
 * gap, with room for the network, so the server never drops a beat whose
 * frames the page has already counted. A closer change is merged into the
 * next span.
 */
const changeBeatGapMs = 1500;

/** The timer the tick rate is counted with (exam-fullscreen-tick-rate D3): four ticks a second at full rate. */
const tickMs = 250;

/** Whether this browser offers element full screen at all (not on an iPhone). */
function fullscreenOffered() {
  return typeof document.documentElement.requestFullscreen === "function" && document.fullscreenEnabled !== false;
}

/**
 * Puts the page into full screen, from the click that asked for it; true
 * when the page is in full screen afterwards, false when the browser has no
 * element full screen or refused it.
 */
async function enterFullscreen() {
  if (document.fullscreenElement) return true;
  if (!fullscreenOffered()) return false;
  try {
    await document.documentElement.requestFullscreen();
    return document.fullscreenElement !== null;
  } catch {
    return false;
  }
}

/**
 * Leaves full screen once an attempt has been submitted (exam-fullscreen-chrome
 * D4). Called after `stop()`, so the `fullscreenchange` that follows sends no
 * beat and shows no bar. A page not in full screen stays as it is; a refusal
 * changes nothing worth reporting. Needs no user gesture, so the deadline path
 * works without a click.
 */
function leaveFullscreen() {
  if (!document.fullscreenElement || typeof document.exitFullscreen !== "function") return;
  document.exitFullscreen().catch(() => {});
}

const nativeCode = /\{\s*\[native code\]\s*\}\s*$/;

/**
 * The check whether `document.visibilityState`, `document.hidden` and
 * `document.hasFocus` are still the browser's own (exam-hidden-page-signals
 * design D1). The untouched references come from a hidden, same-origin
 * `about:blank` frame that stays for the whole attempt: its `Document`
 * prototype's getter and function, and its `Function.prototype.toString`,
 * which a patch made in this page alone does not reach. A property is
 * replaced when `document` has an own property of its name, when this page's
 * prototype holds something that is not native code, or when the untouched
 * reference answers differently. The names found are kept until the attempt
 * ends; the server merges them anyway.
 */
function pageIntegrity() {
  const holder = document.createElement("iframe");
  holder.hidden = true;
  holder.tabIndex = -1;
  holder.setAttribute("aria-hidden", "true");
  holder.className = "sl-exam-attempt-reference";
  document.body.append(holder);
  const realm = holder.contentWindow;
  const found = new Set();
  if (!realm) return { check() {}, hidden: () => document.visibilityState === "hidden", tampered: () => [], remove: () => holder.remove() };
  const describe = realm.Object.getOwnPropertyDescriptor;
  const toString = realm.Function.prototype.toString;
  const untouched = realm.Document.prototype;
  const reference = {
    visibilityState: describe(untouched, "visibilityState")?.get,
    hidden: describe(untouched, "hidden")?.get,
    hasFocus: describe(untouched, "hasFocus")?.value,
  };
  const native = (fn) => {
    try {
      return typeof fn === "function" && nativeCode.test(toString.call(fn));
    } catch {
      return false;
    }
  };
  const ownOf = (name) => {
    const own = describe(Document.prototype, name);
    return name === "hasFocus" ? own?.value : own?.get;
  };
  const read = {
    visibilityState: () => [reference.visibilityState.call(document), document.visibilityState],
    hidden: () => [reference.hidden.call(document), document.hidden],
    hasFocus: () => [reference.hasFocus.call(document), document.hasFocus()],
  };
  return {
    check() {
      for (const name of Object.keys(reference)) {
        if (found.has(name) || typeof reference[name] !== "function") continue;
        let replaced = describe(document, name) !== undefined || !native(ownOf(name));
        if (!replaced) {
          try {
            const [truth, claim] = read[name]();
            replaced = truth !== claim;
          } catch {
            // A reference that cannot be asked proves nothing.
          }
        }
        if (replaced) found.add(name);
      }
    },
    hidden() {
      try {
        return reference.visibilityState.call(document) === "hidden";
      } catch {
        return false;
      }
    },
    tampered: () => [...found],
    remove: () => holder.remove(),
  };
}

/** "12:05" or "1:02:05" for a number of milliseconds left. */
function clock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

/** Stored, sanitized markup as a node. */
function storedMarkup(html, className) {
  const container = h("div", { class: className });
  container.innerHTML = html;
  return container;
}

/** Why the server refused, in a sentence for the student. */
function refusal(error) {
  return error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.frame.saveFailed");
}

/** What each mark of the progress display is called (exam-one-question-forward D5). */
const stateNames = {
  closed: () => t("exam.attempt.stateClosed"),
  current: () => t("exam.attempt.stateCurrent"),
  waiting: () => t("exam.attempt.stateWaiting"),
  open: () => t("exam.attempt.stateOpen"),
};

/** How long the page waits before it asks again how the attempt stands, when the server was not reached. */
const retryMs = 3000;

/** From this many questions on the marks are drawn smaller. */
const manyMarks = 25;

/** One mark of the progress display; without a name it is decoration beside a text that says the same. */
function progressMark(state, { tag = "li", named = true } = {}) {
  const name = named ? stateNames[state]() : null;
  return h(tag, { class: "sl-exam-attempt-mark", "data-state": state, title: name, "aria-hidden": named ? null : "true" }, named ? h("span", { class: "sl-exam-visually-hidden" }, name) : null);
}

/**
 * A teacher's try over the questions of `previewView`, kept in memory
 * (exam-one-question-forward D10): the queue the server runs for an attempt.
 * `view()` answers what the server's writing page would, `step()` the view
 * after a step, or null once the last question is closed.
 */
function tryOf(questions) {
  const rows = questions.map((question, index) => ({ question, queue: index, closed: false, deferred: false, chosen: [] }));
  const open = () => rows.filter((row) => !row.closed).sort((a, b) => a.queue - b.queue);
  const view = () => {
    const [current, ...others] = open();
    const progress = rows.map((row) => (row === current ? "current" : row.closed ? "closed" : row.deferred ? "waiting" : "open"));
    return {
      count: rows.length,
      closed: progress.filter((state) => state === "closed").length,
      later: progress.filter((state) => state === "waiting").length,
      progress,
      last: others.length === 0,
      question: { ...current.question, chosen: current.chosen, cameAgain: current.deferred ? "deferred" : null, canDefer: others.length > 0 && !current.deferred },
    };
  };
  return {
    view,
    step({ tokens, later }) {
      const [current] = open();
      current.chosen = tokens;
      if (later) Object.assign(current, { deferred: true, queue: Math.max(...rows.map((row) => row.queue)) + 1 });
      else current.closed = true;
      return open().length === 0 ? null : view();
    },
  };
}

/** What makes a list of open tests another list: its tests, their windows, and an offline sitting's handout. */
function openKey(tests) {
  return JSON.stringify(tests.map((test) => [test.testId, test.closesAt, test.sittingId ?? null, test.handout ?? null, ...runningKey(test)]));
}

/** The attempt running at a test of the list, and whether a question opened again waits in it. */
function runningKey(test) {
  return [test.attempt?.attemptId ?? null, test.attempt?.reopened ?? null];
}

/** How long a stream the browser gave up on waits before it is tried again. */
const streamRetryMs = 30000;

class WriteTest extends ExamElement {
  disconnectedCallback() {
    this.stop?.();
    clearInterval(this.offlineTicker);
    this.closeStream();
    this.announce(false);
  }

  /**
   * Tells the page whether a test is being written (`sl-exam-writing`), and
   * whether it is a teacher's preview: the module's client hides the chrome
   * for both, but only a real attempt holds back hot reload and hides the
   * student's results meanwhile. `results` says that they changed.
   */
  announce(writing, { results = false } = {}) {
    window.dispatchEvent(new CustomEvent("sl-exam-writing", { detail: { writing, preview: this.preview === true, results } }));
  }

  /**
   * While the list of open tests is shown, the server's stream of it
   * (`/api/my/events`) redraws it the moment a test opens, closes or is
   * written elsewhere, and tells the top bar's Exams button - which it keeps
   * doing while a test is written, without redrawing the writing page.
   */
  watch() {
    if (this.source) return;
    const source = new EventSource("/exam/api/my/events");
    this.source = source;
    source.addEventListener("tests", (event) => {
      const { tests } = JSON.parse(event.data);
      window.dispatchEvent(new CustomEvent("sl-exam-open-tests", { detail: { count: tests.length } }));
      if (this.writingAttempt) this.checkAttempt();
      if (this.resultOf && tests.some((test) => test.attempt?.attemptId === this.resultOf)) this.checkResult(tests);
      if (!this.listing) return;
      const shown = this.params.test === undefined ? tests : tests.filter((test) => String(test.testId) === this.params.test);
      if (openKey(shown) === this.shownKey) return;
      // An attempt that runs again took its result away, one that ended brought it (exam-reopen-after-submission D1).
      const running = JSON.stringify(shown.map(runningKey));
      const changed = running !== this.shownRunning;
      this.show(this.openTests(shown));
      if (changed) this.announce(false, { results: true });
    });
    source.addEventListener("renew", () => {
      this.closeStream();
      this.watch();
    });
    source.addEventListener("refused", () => this.closeStream());
    source.addEventListener("error", () => {
      if (this.source !== source || source.readyState !== EventSource.CLOSED) return;
      this.closeStream();
      this.retry = setTimeout(() => this.isConnected && this.watch(), streamRetryMs);
    });
  }

  closeStream() {
    clearTimeout(this.retry);
    this.source?.close();
    this.source = null;
  }

  /**
   * While an attempt is written, a change of the open tests may be its test
   * discarded (discard-started-online-test D5): the page asks for its own
   * attempt, and one that is gone ends the writing page.
   */
  async checkAttempt() {
    const attempt = this.writingAttempt;
    try {
      await examApi(`/attempts/${attempt}`);
    } catch (error) {
      if (error instanceof ExamApiError && error.status === 404 && this.writingAttempt === attempt) this.discarded();
    }
  }

  /**
   * The stream names the attempt whose result is shown among the open tests:
   * a teacher opened a question of it again, or the event is from before the
   * submission. The server knows; the list takes the result's place only when
   * the attempt runs again (exam-reopen-after-submission D5).
   */
  async checkResult(tests) {
    const attempt = this.resultOf;
    try {
      const answer = await examApi(`/attempts/${attempt}`);
      if (answer.submitted || this.resultOf !== attempt) return;
      this.show(this.openTests(this.params.test === undefined ? tests : tests.filter((test) => String(test.testId) === this.params.test)));
      this.announce(false, { results: true });
    } catch (error) {
      if (this.resultOf === attempt && this.isConnected) this.message.textContent = refusal(error);
    }
  }

  /** The attempt is gone: every report stops, full screen is left, and the student is told why. */
  discarded() {
    this.writingAttempt = null;
    this.stop?.();
    this.show(
      h("div", { class: "sl-exam sl-exam-attempt sl-exam-attempt-discarded" }, h("p", { role: "status" }, h("strong", {}, t("exam.attempt.discarded"))))
    );
    this.announce(false);
    leaveFullscreen();
  }

  async load() {
    const test = this.params.test;
    // A block names its test by the id the test's page shows; anything else names none.
    if (test !== undefined && !/^[1-9]\d{0,9}$/.test(test)) throw new ExamApiError(404);
    const me = await examApi("/me");
    if (this.params.preview === "1" && me.teacher && test) return { writing: await examApi(`/tests/${test}/preview`) };
    if (me.teacher) return { teacher: true };
    const { tests } = await examApi(`/my/tests${test ? `?test=${test}` : ""}`);
    // A running attempt is resumed at once, as a reload of its page expects.
    const running = tests.find((candidate) => candidate.attempt !== null);
    if (running) return { writing: await examApi(`/tests/${running.testId}/attempt`, { method: "POST" }) };
    return { tests };
  }

  render(data) {
    if (data.teacher) {
      return h(
        "div",
        { class: "sl-exam sl-exam-attempt" },
        h("p", { class: "sl-exam-quiet" }, t("exam.attempt.teacherHint"), " ", h("a", { href: "/exam/tests" }, t("exam.attempt.onlineTests")))
      );
    }
    if (data.writing) return this.writingPage(data.writing);
    return this.openTests(data.tests);
  }

  openTests(tests) {
    this.listing = true;
    this.resultOf = null;
    this.announce(false);
    this.shownKey = openKey(tests);
    this.shownRunning = JSON.stringify(tests.map(runningKey));
    this.watch();
    clearInterval(this.offlineTicker);
    if (tests.length === 0) {
      return h("div", { class: "sl-exam sl-exam-attempt" }, h("p", { class: "sl-exam-quiet" }, t("exam.attempt.noneOpen")));
    }
    this.message = h("p", { class: "sl-exam-message", role: "status" });
    const offline = tests.filter((test) => test.kind === "offline");
    if (offline.length > 0) {
      const received = performance.now();
      const tick = () => {
        for (const test of offline) {
          const left = this.querySelector(`.sl-exam-offline-left[data-sitting="${test.sittingId}"]`);
          if (left) left.textContent = clock(test.remainingMs - (performance.now() - received));
        }
      };
      this.offlineTicker = setInterval(tick, 1000);
      queueMicrotask(tick);
    }
    return h(
      "div",
      { class: "sl-exam sl-exam-attempt" },
      tests.map((test) =>
        test.kind === "offline" ? this.offlineEntry(test) : h(
          "section",
          { class: "sl-exam-attempt-open", "data-test": String(test.testId) },
          h("h3", {}, test.name),
          h(
            "p",
            { class: "sl-exam-quiet" },
            // The minutes from the start say nothing about an attempt that runs already.
            test.attempt
              ? `${test.subject} – ${displayClass(test.className)}`
              : t("exam.attempt.openDetails", { subject: test.subject, className: displayClass(test.className), count: Math.round(test.durationS / 60) })
          ),
          h("p", { class: "sl-exam-attempt-fullscreen-notice", role: "note" }, t("exam.attempt.fullscreenNotice")),
          h("p", { class: "sl-exam-attempt-fullscreen-notice sl-exam-attempt-one-by-one", role: "note" }, t("exam.attempt.oneByOne")),
          test.attempt?.reopened ? h("p", { class: "sl-exam-attempt-reopened", role: "status" }, t("exam.attempt.openReopened")) : null,
          h(
            "button",
            { type: "button", class: "sl-exam-primary sl-exam-attempt-start", onClick: () => this.start(test.testId) },
            test.attempt ? t("exam.attempt.continueFullscreen") : t("exam.attempt.startFullscreen")
          )
        )
      ),
      this.message
    );
  }

  /**
   * An open offline sitting: its name and course, the time left by the
   * server's clock, and the reader's handout if the test has one.
   */
  offlineEntry(test) {
    return h(
      "section",
      { class: "sl-exam-attempt-open sl-exam-attempt-offline", "data-test": String(test.testId), "data-sitting": String(test.sittingId) },
      h("h3", {}, test.name),
      h(
        "p",
        { class: "sl-exam-quiet" },
        t("exam.attempt.offlineDetails", { subject: test.subject, className: displayClass(test.className) }),
        " ",
        t("exam.attempt.timeLeft"),
        " ",
        h("span", { class: "sl-exam-countdown sl-exam-offline-left", "data-sitting": String(test.sittingId) }, clock(test.remainingMs))
      ),
      test.handout
        ? h("a", { class: "sl-exam-primary sl-exam-handout-link", href: `/exam/my/sittings/${test.sittingId}/handout` }, t("exam.attempt.openHandout"))
        : h("p", { class: "sl-exam-quiet" }, t("exam.attempt.offlineNoHandout"))
    );
  }

  /**
   * The only way into an attempt (exam-fullscreen-tick-rate D1): full screen
   * first, from this click, then the start - which says whether full screen
   * was granted, and goes ahead either way.
   */
  async start(testId) {
    const fullscreen = await enterFullscreen();
    try {
      this.show(this.writingPage(await examApi(`/tests/${testId}/attempt`, { method: "POST", body: { fullscreen } }), { gate: false, refused: !fullscreen }));
    } catch (error) {
      this.message.textContent = refusal(error);
    }
  }

  // ------------------------------------------------------------ writing

  /**
   * The writing page. `gate` puts "Continue in full screen" in front of the
   * question, as after a reload; the countdown runs above it meanwhile. The
   * teacher's try always starts behind the gate, with the student's start
   * button. `refused` says full screen was refused at the start.
   */
  writingPage(writing, { gate = !document.fullscreenElement, refused = false } = {}) {
    this.listing = false;
    this.resultOf = null;
    if (writing.submitted) return this.resultPage(writing);
    this.stop?.();
    this.finishing = false;
    this.preview = writing.preview === true;
    this.trial = this.preview ? tryOf(writing.questions) : null;
    this.language = writing.language;
    this.attempt = writing.attempt;
    // A real attempt listens to the stream of open tests, also when resumed by a reload.
    this.writingAttempt = this.preview ? null : writing.attempt;
    if (!this.preview) this.watch();
    this.announce(true);
    this.status = h("p", { class: "sl-exam-message", role: "status" });
    this.countdown = h("span", { class: "sl-exam-countdown", "aria-live": "off" });
    this.where = h("strong", {});
    this.forLater = h("span", { class: "sl-exam-attempt-later" });
    this.progress = h("ol", { class: "sl-exam-attempt-progress", "aria-label": t("exam.attempt.progress") });
    this.reopenedNotice = h("p", { class: "sl-exam-attempt-reopened", role: "status" });
    this.questionPlace = h("div", {});
    this.saveState = h("span", { class: "sl-exam-attempt-state", role: "status" });
    this.laterButton = h("button", { type: "button", class: "sl-exam-action sl-exam-attempt-defer", onClick: () => this.step({ later: true }) }, t("exam.attempt.later"));
    this.nextButton = h("button", { type: "button", class: "sl-exam-primary sl-exam-attempt-next", "aria-live": "polite", onClick: () => this.next() });
    this.drawView(this.trial ? this.trial.view() : writing);
    // The way back to full screen, above the questions and never over them (exam-fullscreen-tick-rate D2).
    const back = h("button", { type: "button", class: "sl-exam-primary sl-exam-attempt-back", onClick: () => this.backToFullscreen() }, t("exam.attempt.backToFullscreen"));
    this.fullscreenBar = h("div", { class: "sl-exam-attempt-fullscreen-bar", hidden: true }, back);
    const body = h(
      "div",
      { class: "sl-exam-attempt-body", hidden: gate },
      this.reopenedNotice,
      this.questionPlace,
      h("div", { class: "sl-exam-attempt-steps" }, this.laterButton, this.saveState, this.nextButton),
      this.status
    );
    this.gated = gate;
    const gateView = gate ? this.fullscreenGate(body, { reopened: this.view.question.cameAgain === "reopened" }) : null;
    this.showFullscreenBar();
    if (writing.remainingMs !== null) this.track(writing.remainingMs);
    if (!this.preview) this.watchFocus({ refused });
    else this.watchPreview();
    const notice = this.preview
      ? h(
          "p",
          { class: "sl-exam-attempt-preview", role: "note" },
          t("exam.attempt.previewNotice")
        )
      : null;
    return h(
      "div",
      { class: "sl-exam sl-exam-attempt sl-exam-writing", "data-language": writing.language, "data-preview": this.preview ? "1" : null },
      notice,
      h(
        "div",
        { class: "sl-exam-attempt-head" },
        h(
          "div",
          { class: "sl-exam-attempt-line" },
          h("strong", {}, writing.name),
          h("span", {}, writing.remainingMs === null ? t("exam.attempt.noTimeLimit") : [t("exam.attempt.timeLeft"), " ", this.countdown])
        ),
        h("p", { class: "sl-exam-attempt-where" }, this.where, this.forLater),
        this.progress
      ),
      gateView,
      this.fullscreenBar,
      body
    );
  }

  /**
   * "Continue in full screen" in front of the questions (exam-fullscreen-
   * tick-rate D1): the questions are built behind it and shown on the click,
   * in full screen if the browser grants it and anyway if it does not. The
   * teacher's try reads like the student's start.
   */
  fullscreenGate(body, { reopened = false } = {}) {
    const label = this.preview ? t("exam.attempt.startFullscreen") : t("exam.attempt.continueFullscreen");
    const gate = h(
      "div",
      { class: "sl-exam-attempt-gate" },
      reopened ? h("p", { class: "sl-exam-attempt-reopened", role: "note" }, t("exam.attempt.openReopened")) : null,
      h("p", { class: "sl-exam-attempt-fullscreen-notice", role: "note" }, t("exam.attempt.fullscreenNotice")),
      this.preview ? h("p", { class: "sl-exam-attempt-fullscreen-notice sl-exam-attempt-one-by-one", role: "note" }, t("exam.attempt.oneByOne")) : null,
      h(
        "button",
        {
          type: "button",
          class: "sl-exam-primary sl-exam-attempt-continue",
          onClick: async () => {
            const granted = await enterFullscreen();
            if (!granted) this.fullscreenRefused?.();
            this.gated = false;
            gate.remove();
            body.hidden = false;
            this.showFullscreenBar();
          },
        },
        label
      )
    );
    return gate;
  }

  /** Shows the bar while the page is out of full screen, once the questions are shown, where full screen exists at all. */
  showFullscreenBar() {
    if (!this.fullscreenBar) return;
    this.fullscreenBar.hidden = Boolean(document.fullscreenElement) || this.gated || !fullscreenOffered();
  }

  async backToFullscreen() {
    if (!(await enterFullscreen())) this.fullscreenRefused?.();
    this.showFullscreenBar();
  }

  /** The teacher's try: the countdown and the full-screen bar, nothing reported. */
  watchPreview() {
    const onFullscreen = () => this.showFullscreenBar();
    document.addEventListener("fullscreenchange", onFullscreen);
    this.stop = () => {
      clearInterval(this.timer);
      this.timer = null;
      document.removeEventListener("fullscreenchange", onFullscreen);
      this.stop = null;
    };
  }

  // ------------------------------------------------- one question at a time

  /**
   * Shows where the attempt stands and its current question, as the server
   * (or the try) answered them, in place of the question before.
   */
  drawView(view) {
    this.view = view;
    this.drawStanding();
    this.reopenedNotice.textContent = "";
    this.saveState.textContent = "";
    delete this.saveState.dataset.state;
    this.questionPlace.replaceChildren(this.questionField(view.question));
    this.laterButton.hidden = !view.question.canDefer;
    this.disarm();
    // The second half of a double click lands on the new question's buttons and presses nothing.
    this.shownAt = performance.now();
  }

  /** The counts and the progress display of `this.view`. */
  drawStanding() {
    const { count, closed, later, progress } = this.view;
    this.where.textContent = t("exam.attempt.questionOf", { n: closed + 1, count });
    this.forLater.replaceChildren(...(later > 0 ? [progressMark("waiting", { tag: "span", named: false }), t("exam.attempt.forLater", { k: later })] : []));
    this.progress.classList.toggle("is-many", progress.length >= manyMarks);
    this.progress.replaceChildren(...progress.map((state) => progressMark(state)));
  }

  /** One question: its number in the reader's language, its text and answers in the course's. */
  questionField(question) {
    const multiple = question.type === "multichoiceset";
    this.inputs = question.answers.map((answer) =>
      h("input", {
        type: multiple ? "checkbox" : "radio",
        name: `q-${this.attempt}-${question.n}`,
        value: answer.token,
        checked: question.chosen.includes(answer.token),
      })
    );
    const inputs = this.inputs;
    const again = { deferred: () => t("exam.attempt.cameDeferred"), reopened: () => t("exam.attempt.cameReopened") }[question.cameAgain];
    const field = h(
      "fieldset",
      { class: "sl-exam-attempt-question", "data-n": String(question.n), "data-came-again": question.cameAgain, tabindex: "-1" },
      h("legend", { class: "sl-exam-visually-hidden" }, this.where.textContent),
      again ? h("p", { class: "sl-exam-attempt-again" }, progressMark("waiting", { tag: "span", named: false }), again()) : null,
      h(
        "div",
        { class: "sl-exam-attempt-content", lang: this.language },
        storedMarkup(question.text, "sl-exam-pool-text"),
        h(
          "ul",
          { class: "sl-exam-attempt-answers" },
          question.answers.map((answer, index) => h("li", {}, h("label", {}, inputs[index], storedMarkup(answer.text, "sl-exam-pool-answer"))))
        )
      )
    );
    const save = this.saver(question.n, field);
    field.addEventListener("change", () => {
      this.disarm();
      save(this.chosen());
    });
    return field;
  }

  /** The tokens of the answers chosen for the question shown. */
  chosen() {
    return this.inputs.filter((input) => input.checked).map((input) => input.value);
  }

  /** The button's plain word: "Submit" on the last open question, else "Next". */
  disarm() {
    delete this.nextButton.dataset.armed;
    this.nextButton.textContent = this.view.last ? t("exam.attempt.submit") : t("exam.attempt.next");
  }

  /**
   * "Next" or "Submit" (exam-one-question-forward D6): goes on at once with an
   * answer chosen; without one the first press asks in the button.
   */
  next() {
    if (this.chosen().length === 0) {
      if (this.nextButton.dataset.armed !== "1") {
        if (performance.now() - this.shownAt < CALM_MS) return;
        this.nextButton.dataset.armed = "1";
        this.armedAt = performance.now();
        this.nextButton.textContent = this.view.last ? t("exam.attempt.submitUnanswered") : t("exam.attempt.nextUnanswered");
        return;
      }
      // A double click only asks; the answer to the question is a press of its own.
      if (performance.now() - this.armedAt < CALM_MS) return;
    }
    this.step({ later: false });
  }

  /** Locks or frees the question and its buttons. */
  lock(locked) {
    for (const control of this.querySelectorAll(".sl-exam-writing input, .sl-exam-writing button")) control.disabled = locked;
  }

  /**
   * One step forward (exam-one-question-forward D3): sends the answer of the
   * question shown with it, and shows what the server answers - the question
   * it stands at now, or the result. A step the server refuses leads to the
   * question the attempt is at.
   */
  async step({ later }) {
    if (this.stepping || this.finishing || performance.now() - this.shownAt < CALM_MS) return;
    const tokens = this.chosen();
    if (this.trial) {
      const view = this.trial.step({ tokens, later });
      if (view === null) this.endPreview("submitted");
      else this.showNext(view);
      return;
    }
    const pressed = later ? this.laterButton : this.nextButton;
    const { count, closed } = this.view;
    this.stepping = true;
    this.lock(true);
    try {
      const answer = await examApi(`/attempts/${this.attempt}/next`, { method: "POST", body: { n: this.view.question.n, tokens, later } });
      if (this.writingAttempt === null) return;
      if (answer.submitted) {
        this.showResult(answer);
        return;
      }
      this.track(answer.remainingMs);
      this.showNext(answer);
      // Fewer closed than this step leaves: a teacher opened one again since the last heartbeat.
      if (answer.count === count && answer.closed < closed + (later ? 0 : 1) && answer.question.cameAgain !== "reopened") this.tellReopened();
      this.lock(false);
    } catch (error) {
      if (this.writingAttempt === null) return;
      this.lock(false);
      pressed.focus();
      this.status.textContent = refusal(error);
      if (error instanceof ExamApiError && error.status < 500) this.finish();
    } finally {
      this.stepping = false;
    }
  }

  /** Shows the question after a step from its top, with the focus on it, and says where the student stands. */
  showNext(view) {
    this.status.textContent = "";
    this.drawView(view);
    window.scrollTo({ top: 0 });
    this.questionPlace.firstElementChild.focus({ preventScroll: true });
    announce([this.where.textContent, view.later > 0 ? t("exam.attempt.forLater", { k: view.later }) : null].filter(Boolean).join(", "));
  }

  tellReopened() {
    this.reopenedNotice.textContent = t("exam.attempt.reopened");
  }

  /**
   * A heartbeat's answer (exam-one-question-forward D9): the counts, the
   * progress display and the buttons follow, and the page says once that a
   * question was opened again. An answer to a beat from before a step is old.
   */
  followBeat(answer, shown) {
    if (this.writingAttempt === null || this.finishing) return;
    if (answer.submitted) {
      this.finish();
      return;
    }
    if (this.stepping || this.view !== shown || answer.progress === undefined) return;
    const reopened = answer.count === shown.count && answer.closed < shown.closed;
    const { count, closed, later, progress, last, canDefer } = answer;
    this.follow({ count, closed, later, progress, last, question: { ...shown.question, canDefer } });
    if (reopened) this.tellReopened();
  }

  /** Takes over how the attempt stands; the question shown stays while it is still the current one. */
  follow(view) {
    const identity = ({ question }) => JSON.stringify([question.n, question.answers.map((answer) => answer.token)]);
    if (identity(view) !== identity(this.view)) {
      this.showNext(view);
      return;
    }
    const changed = view.last !== this.view.last;
    this.view = view;
    this.drawStanding();
    this.laterButton.hidden = !view.question.canDefer;
    if (changed) this.disarm();
  }

  /**
   * Saves a question's answers as they change: one request at a time, and
   * only the latest choice waits behind it, so a slow answer never overwrites
   * a newer one. Once another question is shown nothing more is sent: the step
   * carried the last choice.
   */
  saver(n, field) {
    let inFlight = false;
    let queued = null;
    const shown = () => field.isConnected && !this.stepping;
    const tell = (text, state) => {
      if (!shown()) return;
      this.saveState.textContent = text;
      this.saveState.dataset.state = state;
    };
    const send = async (tokens) => {
      if (this.preview) {
        tell(t("exam.attempt.notSavedPreview"), "preview");
        return;
      }
      inFlight = true;
      tell(t("exam.attempt.saving"), "saving");
      try {
        const saved = await examApi(`/attempts/${this.attempt}/questions/${n}`, { method: "PUT", body: { tokens } });
        if (shown()) this.track(saved.remainingMs);
        if (queued === null) tell(t("exam.attempt.saved"), "saved");
      } catch (error) {
        if (!shown()) return;
        tell(refusal(error), "refused");
        if (error instanceof ExamApiError && error.status === 409) this.finish();
        // A save refused because the attempt is gone: its test was discarded.
        if (error instanceof ExamApiError && error.status === 404) this.checkAttempt();
      } finally {
        inFlight = false;
        const next = queued;
        queued = null;
        if (next !== null && shown()) send(next);
      }
    };
    return (tokens) => {
      if (inFlight) queued = tokens;
      else send(tokens);
    };
  }

  /** Runs the countdown towards `remainingMs` from now, as the server last said. */
  track(remainingMs) {
    this.endsAt = performance.now() + remainingMs;
    if (this.timer) return;
    const tick = () => {
      const left = this.endsAt - performance.now();
      this.countdown.textContent = clock(left);
      if (left <= 0) this.finish();
    };
    tick();
    this.timer = setInterval(tick, 500);
  }

  /**
   * Reports leaving the page and coming back; a beacon when the page goes
   * away. Beside it the heartbeat (exam-hidden-page-signals design D1/D2,
   * exam-fullscreen-tick-rate D2/D3): every few seconds the animation frames
   * drawn and the timer ticks run since the last beat, the page's visibility
   * as an untouched reference reads it, whether the focus log reported an
   * absence meanwhile, whether the page was out of full screen at any moment
   * of the span, whether a request for full screen was refused, and the
   * visibility and focus properties found replaced. A change of full screen
   * sends a beat at once with the state from before it, so the spans follow
   * the changes. The server judges; the student sees nothing but the bar.
   */
  watchFocus({ refused = false } = {}) {
    let away = document.visibilityState === "hidden";
    // Whether the focus log reported an absence since the last beat.
    let reportedAway = away;
    const report = (state) => {
      if ((state === "away") === away) return;
      away = state === "away";
      if (away) reportedAway = true;
      examApi(`/attempts/${this.attempt}/focus`, { method: "POST", body: { state } }).catch(() => {});
    };
    const onVisibility = () => report(document.visibilityState === "hidden" ? "away" : "back");
    const onBlur = () => report("away");
    const onFocus = () => report("back");
    const onHide = () => {
      if (away) return;
      away = true;
      reportedAway = true;
      navigator.sendBeacon(`/exam/api/attempts/${this.attempt}/focus`, new Blob([JSON.stringify({ state: "away" })], { type: "application/json" }));
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onHide);

    const integrity = pageIntegrity();
    integrity.check();
    let frames = 0;
    let frame = 0;
    const count = () => {
      frames += 1;
      frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    let ticks = 0;
    const ticker = setInterval(() => {
      ticks += 1;
    }, tickMs);
    const inFullscreen = () => Boolean(document.fullscreenElement);
    // Out of full screen at any moment of the current span; a reload reaches the gate out of it.
    let out = !inFullscreen();
    // A request for full screen was refused: at the start, at the gate or from the bar.
    let noFullscreen = refused;
    this.fullscreenRefused = () => {
      noFullscreen = true;
    };
    let lastBeat = performance.now();
    let heartbeat = null;
    const beat = () => {
      clearTimeout(heartbeat);
      integrity.check();
      const body = { frames, ticks, hidden: integrity.hidden(), reportedAway: reportedAway || away, out, noFullscreen, tampered: integrity.tampered() };
      frames = 0;
      ticks = 0;
      reportedAway = away;
      out = !inFullscreen();
      lastBeat = performance.now();
      const shown = this.view;
      examApi(`/attempts/${this.attempt}/beat`, { method: "POST", body })
        .then((answer) => this.followBeat(answer, shown))
        .catch(() => {});
      heartbeat = setTimeout(beat, beatMs);
    };
    heartbeat = setTimeout(beat, beatMs);
    const onFullscreen = () => {
      this.showFullscreenBar();
      // The span so far ends with the state it had; a change too close to the last beat goes into the next span.
      if (performance.now() - lastBeat >= changeBeatGapMs) beat();
      else out = out || !inFullscreen();
    };
    document.addEventListener("fullscreenchange", onFullscreen);

    this.stop = () => {
      clearInterval(this.timer);
      this.timer = null;
      clearTimeout(heartbeat);
      clearInterval(ticker);
      cancelAnimationFrame(frame);
      integrity.remove();
      document.removeEventListener("fullscreenchange", onFullscreen);
      this.fullscreenRefused = null;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onHide);
      this.stop = null;
    };
  }

  /** The attempt is submitted: every report stops, the points and the grade are shown, and full screen is left. */
  showResult(result) {
    this.stop?.();
    this.show(this.resultPage(result));
    leaveFullscreen();
  }

  /**
   * The time is up, or the server refused a write: the question is locked, and
   * the server - which submits at the deadline - is asked how things stand:
   * the result, or the question the attempt is at.
   */
  async finish() {
    if (this.finishing) return;
    this.finishing = true;
    this.lock(true);
    if (this.preview) {
      this.endPreview("timeUp");
      return;
    }
    try {
      const answer = await examApi(`/attempts/${this.attempt}`);
      if (this.writingAttempt === null) return;
      if (answer.submitted) {
        this.showResult(answer);
        return;
      }
      // The server's clock is a little behind: it says how long is left.
      this.finishing = false;
      this.lock(false);
      this.endsAt = performance.now() + answer.remainingMs;
      this.follow(answer);
    } catch (error) {
      if (this.writingAttempt === null) return;
      if (error instanceof ExamApiError && error.status === 404) {
        this.discarded();
        return;
      }
      this.status.textContent = refusal(error);
      // Not reached: asked again shortly, so the page is not left locked.
      setTimeout(() => {
        if (this.writingAttempt === null) return;
        this.finishing = false;
        this.finish();
      }, retryMs);
    }
  }

  /**
   * Ends a teacher's try at its last question's Submit (`submitted`) or its deadline
   * (`timeUp`), as a submission ends an attempt (exam-preview-chrome D4):
   * stop, show the closing page, show the chrome again, leave full screen.
   * Nothing is sent to the server.
   */
  endPreview(reason) {
    this.stop?.();
    this.show(this.previewEndedPage(reason));
    this.announce(false);
    leaveFullscreen();
    this.finishing = false;
  }

  /**
   * The closing page of a teacher's try: why it ended, and the way to start
   * it again (exam-preview-chrome D5). Starting again fetches a freshly
   * shuffled preview and always puts it behind the gate - right after ending,
   * `exitFullscreen()` may not have resolved yet.
   */
  previewEndedPage(reason) {
    const message = h("p", { class: "sl-exam-message", role: "status" });
    const restart = h("button", { type: "button", class: "sl-exam-primary sl-exam-attempt-restart" }, t("exam.attempt.restartPreview"));
    restart.addEventListener("click", async () => {
      restart.disabled = true;
      message.textContent = "";
      try {
        const writing = await examApi(`/tests/${this.params.test}/preview`);
        this.show(this.writingPage(writing, { gate: true }));
      } catch (error) {
        message.textContent = refusal(error);
        restart.disabled = false;
      }
    });
    return h(
      "div",
      { class: "sl-exam sl-exam-attempt sl-exam-attempt-preview-ended" },
      h("p", { role: "note" }, h("strong", {}, reason === "timeUp" ? t("exam.attempt.timeIsUpPreview") : t("exam.attempt.previewEnded"))),
      h("p", {}, restart),
      message
    );
  }

  /** The result, with the stream of open tests kept: a teacher may open a question again (exam-reopen-after-submission D5). */
  resultPage(result) {
    this.resultOf = this.attempt ?? null;
    this.writingAttempt = null;
    this.watch();
    this.announce(false);
    this.message = h("p", { class: "sl-exam-message", role: "status" });
    return h(
      "div",
      { class: "sl-exam sl-exam-attempt sl-exam-attempt-result" },
      h("p", {}, h("strong", {}, t("exam.attempt.submitted"), " ")),
      h("p", {}, t("exam.attempt.result", { score: result.score, count: result.questionCount, grade: result.grade })),
      this.message
    );
  }
}

defineExamElement("test", WriteTest);

/**
 * Watches the handout page's sitting over the reader's stream of open tests,
 * and replaces the handout with a notice once the sitting is no longer
 * among them: the window closed, the sitting ended, or the reader was
 * marked absent. A change of group reloads the page, which then shows the
 * other handout or none.
 */
class HandoutWatch extends ExamElement {
  disconnectedCallback() {
    clearTimeout(this.retry);
    clearInterval(this.poll);
    this.source?.close();
  }

  async load() {
    return null;
  }

  render() {
    if (this.params.project) this.watchProject();
    else this.watch();
    return "";
  }

  /**
   * A project's handout (`project-handout`, project-handouts design D5): asks
   * the student's running projects once a minute, and replaces the handout
   * with the notice once the project no longer runs for them, or reloads it
   * when their group changed. A courtesy; the next request is refused anyway.
   */
  watchProject() {
    const project = Number(this.params.project);
    let group = null;
    const check = async () => {
      let projects;
      try {
        ({ projects } = await examApi("/my/projects"));
      } catch {
        return;
      }
      const running = projects.find((candidate) => candidate.id === project && candidate.available);
      if (!running) {
        clearInterval(this.poll);
        this.closed(`.sl-exam-handout[data-project="${project}"]`, t("exam.projects.handoutClosed"));
        return;
      }
      if (group !== null && running.group !== group) window.location.reload();
      group = running.group;
    };
    check();
    this.poll = setInterval(() => this.isConnected && check(), projectPollMs);
  }

  watch() {
    const sitting = Number(this.params.sitting);
    const source = new EventSource("/exam/api/my/events");
    this.source = source;
    let group = null;
    source.addEventListener("tests", (event) => {
      const { tests } = JSON.parse(event.data);
      window.dispatchEvent(new CustomEvent("sl-exam-open-tests", { detail: { count: tests.length } }));
      const open = tests.find((test) => test.kind === "offline" && test.sittingId === sitting);
      if (!open) {
        this.closed();
        return;
      }
      if (group !== null && open.handout !== group) window.location.reload();
      group = open.handout;
    });
    source.addEventListener("renew", () => {
      source.close();
      this.watch();
    });
    source.addEventListener("refused", () => source.close());
    source.addEventListener("error", () => {
      if (source.readyState !== EventSource.CLOSED) return;
      this.retry = setTimeout(() => this.isConnected && this.watch(), streamRetryMs);
    });
  }

  closed(selector = `.sl-exam-handout[data-sitting="${this.params.sitting}"]`, text = t("exam.attempt.handoutClosed")) {
    this.source?.close();
    const handout = document.querySelector(selector);
    if (handout) handout.replaceChildren(h("p", { class: "sl-exam-handout-closed", role: "status" }, text));
  }
}

defineExamElement("handout-watch", HandoutWatch);
