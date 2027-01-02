/**
 * What every element of the exam module's client shares: the API call, the
 * frame an element is drawn in, a small DOM builder, and the registry of
 * element names per kind, and the reader's texts and formats. A module of its
 * own, so the element modules can import it without importing the entry
 * script that mounts them.
 */

import { loadI18n } from "./i18n.js";
import { icon } from "./icons.js";

/**
 * The error an API call rejects with: the status, and the module's own message
 * where it sent one (a refused input, a duplicate), for the element to show -
 * with every problem at its field for a question the editor cannot save.
 */
export class ExamApiError extends Error {
  constructor(status, message, problems = null) {
    super(message ?? t("exam.frame.answeredStatus", { status }));
    this.status = status;
    this.problems = problems;
  }
}

let reloading = false;

/**
 * The error a refused API request rejects with. An empty 401 means the session
 * has ended - expired at the identity provider, or dropped by a restart of the
 * instance. A request made by the page cannot follow the login itself, so the
 * page is loaded anew: that navigation is sent into the login and comes back
 * here (`answerUnauthenticated`). Every module request rejects through this.
 */
export function apiError(status, message, problems = null) {
  if (status === 401) {
    if (!reloading) {
      reloading = true;
      window.location.reload();
    }
    return new ExamApiError(status, t("exam.frame.sessionEnded"));
  }
  return new ExamApiError(status, message, problems);
}

let apiView = null;

/**
 * Says how this page shows a curriculum (`curriculum-grades`): `subject` for
 * its first page, `grade 4` for the page of a grade, null for the whole. Every
 * request carries it (header `Exam-View`), and a write that answers the
 * curriculum answers it as that page shows it.
 */
export function setApiView(view) {
  apiView = view;
}

let apiLine = null;

/**
 * Says which line (`curriculum-lines`) a curriculum's page shows, by its id;
 * null for none. Every request carries it (header `Exam-Line`): a reading
 * answers that line's competences, what its blocks cover and its ticks, and a
 * write changes that line.
 */
export function setApiLine(lineId) {
  apiLine = lineId ?? null;
}

let apiRegulation = null;

/**
 * Says which regulation (`regulations`) a curriculum's page shows while it
 * shows no line, by its id; null for none. Every request carries it (header
 * `Exam-Regulation`). With a line the line's own regulation is meant.
 */
export function setApiRegulation(regulationId) {
  apiRegulation = regulationId ?? null;
}

/**
 * A request to the module's API with the session cookie. `body`, if given, is
 * sent as JSON. Resolves to the answer's JSON; rejects with an `ExamApiError`
 * for any answer that is not a success. `onUndo(token)` is told the token of
 * a removal the server offers to take back (header `Exam-Undo`, `undo.js`).
 */
export async function examApi(path, { method = "GET", body, onUndo = null } = {}) {
  const init = {
    method,
    credentials: "same-origin",
    headers: { Accept: "application/json", ...(apiView ? { "Exam-View": apiView } : {}), ...(apiLine ? { "Exam-Line": String(apiLine) } : {}), ...(apiRegulation ? { "Exam-Regulation": String(apiRegulation) } : {}) },
  };
  if (body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`/exam/api${path}`, init);
  if (!response.ok) {
    let answer = {};
    try {
      answer = await response.json();
    } catch {
      // No message of the module's own.
    }
    throw apiError(response.status, answer?.error, answer?.problems ?? null);
  }
  const undo = response.headers.get("Exam-Undo");
  if (undo) onUndo?.(undo);
  return response.json();
}

let me = null;

/**
 * What `/me` answers - who the module takes this session for, and the
 * school's periods - asked once per page and shared by every element on it.
 */
export function examMe() {
  me ??= examApi("/me").catch((error) => {
    me = null;
    throw error;
  });
  return me;
}

// Asked at once, while the catalogs load; an element asking later joins it.
examMe().catch(() => {});

/**
 * The reader's texts and formats (`ui-language`, `locale-formats`): `t(key,
 * params)` and the formatters of `i18n/format.js`, loaded before any element
 * of this page is drawn.
 */
export const { t, format, lang } = await loadI18n();

/**
 * Builds an element: `h("a", { href: "/x", class: "y" }, "text", child)`.
 * Properties starting with `on` become listeners; text is always set as text,
 * never as markup, so nothing from the database is ever parsed as HTML.
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith("on") && typeof value === "function") {
      element.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === "class") {
      element.className = value;
    } else if (key in element && typeof value !== "string") {
      element[key] = value;
    } else {
      element.setAttribute(key, value === true ? "" : String(value));
    }
  }
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    element.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return element;
}

/**
 * The frame every element is drawn in: a status line while it loads, the
 * element's content once it has it, and a message in place of the content if
 * loading failed. A subclass implements `load()` (returning data) and
 * `render(data)` (returning a node or HTML text); `reload()` draws it anew.
 */
export class ExamElement extends HTMLElement {
  connectedCallback() {
    if (this.started) return;
    this.started = true;
    this.reload();
  }

  reload() {
    this.showStatus(t("app.embed.loading"));
    return Promise.resolve()
      .then(() => this.load())
      .then((data) => this.show(this.render(data)))
      .catch((error) => {
        console.error(`[exam] ${this.localName} could not be loaded:`, error);
        this.showStatus(
          error instanceof ExamApiError && error.status === 404 ? t("exam.frame.notFound") : t("exam.frame.loadFailed"),
          true
        );
      });
  }

  /** The placeholder's `data-sl-*` parameters, without the prefix. */
  get params() {
    const params = {};
    for (const [key, value] of Object.entries(this.dataset)) {
      if (key.startsWith("sl") && key.length > 2) {
        params[key.charAt(2).toLowerCase() + key.slice(3)] = value;
      }
    }
    return params;
  }

  showStatus(text, failed = false) {
    const status = document.createElement("span");
    status.className = failed ? "sl-embed-status sl-embed-error" : "sl-embed-status";
    status.textContent = text;
    this.replaceChildren(status);
  }

  show(content) {
    if (typeof content === "string") {
      this.innerHTML = content;
    } else {
      this.replaceChildren(content);
    }
  }

  async load() {
    throw new Error(`${this.localName} implements no load().`);
  }

  render() {
    return "";
  }
}

/** The element names per kind. */
const elements = new Map();

export function defineExamElement(kind, constructor) {
  const name = `sl-exam-${kind}`;
  if (!customElements.get(name)) customElements.define(name, constructor);
  elements.set(kind, name);
}

/** The element name that draws `kind`, or undefined while none is built. */
export function elementFor(kind) {
  return elements.get(kind);
}

/**
 * `content` read-only when `year` is closed (exam-year-change design D1):
 * every control in it disabled - those inside `data-sl-reads` excepted, which
 * only change what is shown - and a note above it that the year is closed.
 * Links stay. For an open year `content` is answered as it is. The server
 * refuses a change to a closed year anyway; this only says so before a click.
 */
export function readOnlyFor(year, content) {
  if (!year?.closed) return content;
  for (const control of content.querySelectorAll("button, input, select, textarea, sl-date-input, sl-period-input")) {
    if (!control.closest("[data-sl-reads]")) control.disabled = true;
  }
  content.prepend(h("p", { class: "sl-exam-closed-note", role: "note" }, t("exam.frame.yearClosed", { name: year.name })));
  return content;
}

// ------------------------------------------------------------ the buttons
//
// Every action of the module is one of these (`exam-ui-conventions`): one
// look (`.sl-exam-action` in css/exam.css), at most one primary per section,
// and one way of asking before something is destroyed.

/** The classes of a module button of `kind` (`primary`, `default`, `danger`). */
function actionClass(kind, extra) {
  return ["sl-exam-action", kind && kind !== "default" ? `sl-exam-action-${kind}` : null, extra].filter(Boolean).join(" ");
}

/**
 * A button that acts: `button({ label, kind, action })`. `kind` is `primary`,
 * `default` or `danger`; `type` is `submit` for a form's own button. Further
 * properties go to the element as with `h()`.
 */
export function button({ label, kind = "default", action, class: className, type = "button", ...props }) {
  return h("button", { ...props, type, class: actionClass(kind, className), onClick: action }, label);
}

/**
 * A way to another page that is an action, such as Back to the pool or Class
 * screen: an `a` drawn exactly like a button, so middle-click and "open in a
 * new tab" keep working. `newWindow` opens it in a window of its own.
 */
export function linkButton({ label, href, kind = "default", newWindow = false, class: className, ...props }) {
  return h(
    "a",
    { ...props, href, class: actionClass(kind, className), target: newWindow ? "_blank" : undefined, rel: newWindow ? "noopener" : undefined },
    label
  );
}

// Before something is lost, one of three (exam-ui-foundation-and-delete-tiers
// design D8), chosen where the action stands:
//
// - `undoableButton`: it can be taken back, so it acts at once and offers Undo;
// - `confirmButton`: final, but nothing of a student's goes, so it acts on a
//   second click;
// - `dangerButton`: student data goes, so a dialog names what.

/** How long an armed confirmation button waits for its second click. */
const ARMED_MS = 5000;

/** A click counts as a second one only after this long without any: a double click never confirms. */
export const CALM_MS = 400;

/** Keeps a held Enter or Space on `element` from clicking again and again: only the first press counts. */
function ignoreHeldKeys(element) {
  element.addEventListener("keydown", (event) => {
    if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
  });
}

/**
 * A button that acts only on a second click, its label telling what the
 * second one does, for what is final without student data. The second click
 * counts once 400 ms have passed without one; an earlier one starts that wait
 * anew (design D9). The button falls back to its first state when it loses
 * the focus, on Escape, on a click anywhere else, and after five seconds; the
 * armed label is announced (`aria-live`). `armed` may be a function, asked at
 * each first click, for a label that names a count the page keeps current.
 * `kind` defaults to `danger`; `action` gets the second click's event.
 */
export function confirmButton({ class: className, label, armed, action, kind = "danger", ...props }) {
  const element = h("button", { ...props, type: "button", class: actionClass(kind, className), "aria-live": "polite" }, label);
  // A button named by `aria-label` (an icon) is renamed while armed, too.
  const named = element.getAttribute("aria-label");
  let timer;
  let lastClick = 0;
  // The armed label is longer and moves the button: the second press of a
  // double click then lands beside it. A press that soon still belongs to the
  // click that armed it, and disarms nothing.
  const elsewhere = (event) => {
    if (!element.contains(event.target) && performance.now() - lastClick >= CALM_MS) disarm();
  };
  // Escape disarms it wherever the focus is: after such a press it is no longer on the button.
  const escape = (event) => {
    if (event.key === "Escape") disarm();
  };
  const disarm = () => {
    clearTimeout(timer);
    document.removeEventListener("pointerdown", elsewhere, true);
    document.removeEventListener("keydown", escape, true);
    if (element.dataset.armed !== "1") return;
    delete element.dataset.armed;
    element.replaceChildren(label);
    if (named !== null) element.setAttribute("aria-label", named);
  };
  ignoreHeldKeys(element);
  element.addEventListener("click", (event) => {
    const calm = performance.now() - lastClick >= CALM_MS;
    lastClick = performance.now();
    if (element.dataset.armed !== "1") {
      element.dataset.armed = "1";
      const armedLabel = typeof armed === "function" ? armed() : armed;
      element.textContent = armedLabel;
      if (named !== null) element.setAttribute("aria-label", armedLabel);
      timer = setTimeout(disarm, ARMED_MS);
      document.addEventListener("pointerdown", elsewhere, true);
      document.addEventListener("keydown", escape, true);
      return;
    }
    if (!calm) return;
    disarm();
    action(event);
  });
  // Leaving it disarms it, except by the second press of the double click that armed it.
  element.addEventListener("blur", () => {
    if (performance.now() - lastClick >= CALM_MS) disarm();
  });
  element.addEventListener("keydown", (event) => {
    if (event.key === "Escape") disarm();
  });
  element.disarm = disarm;
  return element;
}

/** Where what stands outside the elements goes: inside the content, so it takes the page's dark mode. */
function layer() {
  return document.querySelector("#markdown-content") ?? document.body;
}

/** How long an undo notice stays while nobody is at it. */
const NOTICE_MS = 8000;

/**
 * The list at the page's lower edge that holds the notices - what was done
 * with Undo, and on the planning pages what was refused. Outside the
 * elements, so a redraw leaves it; announced politely.
 */
function noticeList() {
  let list = document.querySelector(".sl-exam-undo-notices");
  if (!list) {
    list = h("div", { class: "sl-exam sl-exam-undo-notices", role: "status", "aria-live": "polite" });
    layer().append(list);
  }
  return list;
}

/** Whether `target` takes text, where Ctrl+Z belongs to what was typed. */
function takesText(target) {
  return target instanceof Element && (target.matches("input, textarea, select") || target.isContentEditable);
}

/** The Undo buttons of the notices that stand, oldest first; the key takes the newest (planning-ui-foundations D4). */
const undoButtons = [];

function undoByKey(event) {
  if (event.key.toLowerCase() !== "z" || event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey)) return;
  if (takesText(event.target) || event.defaultPrevented) return;
  const newest = undoButtons.filter((each) => each.isConnected && !each.disabled).at(-1);
  if (!newest) return;
  event.preventDefault();
  newest.click();
}

/** Keeps the key listening exactly while an Undo button stands. */
function trackUndo(undo, on) {
  const at = undoButtons.indexOf(undo);
  if (on && at < 0) undoButtons.push(undo);
  if (!on && at >= 0) undoButtons.splice(at, 1);
  for (let index = undoButtons.length - 1; index >= 0; index -= 1) if (!undoButtons[index].isConnected) undoButtons.splice(index, 1);
  document.removeEventListener("keydown", undoByKey);
  if (undoButtons.length > 0) document.addEventListener("keydown", undoByKey);
}

/**
 * A refusal on a planning page (planning-ui-foundations D3): in the notice
 * layer, so it is in view wherever the page is scrolled. Announced at once by
 * its own `role="alert"`; marked by an icon and a word, not by colour alone;
 * it stays until its button or Escape closes it, or `clearRefusals()`, which
 * a page calls when its next change succeeds.
 */
export function refusalNotice(text) {
  const close = h(
    "button",
    { type: "button", class: "sl-exam-icon-button sl-exam-refusal-close", "aria-label": t("exam.frame.closeRefusal"), title: t("exam.frame.closeRefusal") },
    icon("x")
  );
  const notice = h(
    "div",
    { class: "sl-exam-undo-notice sl-exam-refusal-notice", role: "alert" },
    h("span", { class: "sl-exam-refusal-mark" }, icon("circle-alert"), " ", h("strong", {}, t("exam.frame.refused"))),
    h("span", { class: "sl-exam-undo-text" }, text),
    close
  );
  const remove = () => {
    const had = notice.contains(document.activeElement);
    notice.remove();
    if (had) document.activeElement?.blur?.();
  };
  close.addEventListener("click", remove);
  notice.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    remove();
  });
  noticeList().append(notice);
  return notice;
}

/** Takes every refusal notice away: the page's last change succeeded. */
export function clearRefusals() {
  for (const notice of document.querySelectorAll(".sl-exam-refusal-notice")) notice.remove();
}

/**
 * Tells assistive technology `text` without taking the focus
 * (planning-ui-foundations D9): a visually hidden, polite status in the notice
 * layer. The same text twice is told twice.
 */
export function announce(text) {
  let region = document.querySelector(".sl-exam-announcer");
  if (!region) {
    region = h("div", { class: "sl-exam-visually-hidden sl-exam-announcer", role: "status", "aria-live": "polite" });
    layer().append(region);
  }
  region.textContent = "";
  requestAnimationFrame(() => (region.textContent = text));
}

/**
 * A button that acts at once, for what can be taken back. `action(onUndo,
 * button)` makes the request, handing `onUndo` to `examApi`; once it is done, a notice
 * says `done` and offers Undo. `onUndone()` draws the page anew after it; the
 * notice waits for the promise it returns before it goes.
 */
export function undoableButton({ action, done, onUndone = () => {}, ...props }) {
  const element = button({
    ...props,
    action: async () => {
      let token = null;
      await action((given) => (token = given), element);
      if (token) undoNotice({ text: typeof done === "function" ? done() : done, token, onUndone });
    },
  });
  ignoreHeldKeys(element);
  return element;
}

/**
 * The notice at the page's lower edge that says what was done and offers Undo
 * (design D12). It stands outside the elements, so a redraw leaves it; it
 * stays for eight seconds, and as long as it has the pointer or the focus.
 * Announced politely, without taking the focus. Several stand above each other.
 * Exported for a change that is no button's, such as a click in the calendar.
 */
export function undoNotice({ text, token, onUndone }) {
  const list = noticeList();
  let timer;
  let held = false;
  let undoing = false;
  const wait = () => {
    clearTimeout(timer);
    if (undoing) return;
    timer = setTimeout(gone, NOTICE_MS);
  };
  const gone = () => {
    notice.remove();
    trackUndo(undo, false);
  };
  const message = h("span", { class: "sl-exam-undo-text" }, text);
  // Ctrl+Z, or Cmd+Z on a Mac, outside a field takes the newest notice's Undo (design D4).
  const undo = button({
    label: t("exam.frame.undo"),
    class: "sl-exam-undo",
    title: t("exam.frame.undoKey"),
    "aria-keyshortcuts": "Control+Z Meta+Z",
    action: async () => {
      undo.disabled = true;
      undoing = true;
      clearTimeout(timer);
      try {
        await examApi(`/undo/${token}`, { method: "POST" });
      } catch (error) {
        undo.remove();
        trackUndo(undo, false);
        message.textContent = refusal(error);
        held = false;
        undoing = false;
        wait();
        return;
      }
      // The notice stays until the page shows the restored state, so a click
      // after it is gone never lands on an element about to be replaced. A
      // failed redraw is the page's own error: the undo itself succeeded.
      try {
        await onUndone?.();
      } finally {
        gone();
      }
    },
  });
  const notice = h("div", { class: "sl-exam-undo-notice" }, message, undo);
  const hold = () => {
    held = true;
    clearTimeout(timer);
  };
  const letGo = () => {
    if (notice.matches(":hover") || notice.contains(document.activeElement)) return;
    if (held) wait();
    held = false;
  };
  notice.addEventListener("pointerenter", hold);
  notice.addEventListener("focusin", hold);
  notice.addEventListener("pointerleave", letGo);
  notice.addEventListener("focusout", () => setTimeout(letGo));
  list.append(notice);
  trackUndo(undo, true);
  wait();
}

/**
 * Opens a dialog of the module (design D3): its title, its body, and its
 * actions at the lower right. Escape closes it; closed, it removes itself and
 * the focus goes back to where it was. `scrolls` lets only the body scroll,
 * for one that can outgrow the window. `onClose` is told that it closed.
 * Returns the `<dialog>`, open and modal.
 */
export function openDialog({ title, body, actions = [], class: className = null, scrolls = false, onClose = () => {}, host = null }) {
  const before = document.activeElement;
  const heading = h("h3", { class: "sl-exam-dialog-title" }, title);
  const content = h("div", { class: scrolls ? "sl-exam-dialog-body is-scrolling" : "sl-exam-dialog-body" }, body);
  const row = h("div", { class: "sl-exam-dialog-actions" }, actions);
  const dialog = h("dialog", { class: ["sl-exam-dialog sl-exam", className].filter(Boolean).join(" "), "aria-label": title }, heading, content, row);
  // A key held since before the dialog opened presses nothing in it.
  ignoreHeldKeys(dialog);
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (before?.isConnected) before.focus();
    onClose();
  });
  dialog.rename = (text) => {
    heading.textContent = text;
    dialog.setAttribute("aria-label", text);
  };
  (host ?? layer()).append(dialog);
  dialog.showModal();
  if (!scrolls && !dialog.matches(".sl-exam-creator")) scrollWhenTooHigh(dialog, content, row);
  return dialog;
}

/**
 * Lets the body of a dialog scroll while the window is too low for all of it,
 * and only then: an unclipped body lets a date's calendar stand out over the
 * dialog's edge.
 */
function scrollWhenTooHigh(dialog, content, row) {
  const fit = () => {
    const at = content.scrollTop;
    content.classList.remove("is-scrolling");
    content.classList.toggle("is-scrolling", row.getBoundingClientRect().bottom > dialog.getBoundingClientRect().bottom);
    content.scrollTop = at;
  };
  const changed = new MutationObserver(fit);
  changed.observe(content, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("resize", fit);
  dialog.addEventListener("close", () => {
    changed.disconnect();
    window.removeEventListener("resize", fit);
  });
  fit();
}

/** Closes `dialog` by a click on the shaded page around it. */
export function closeOnBackdrop(dialog) {
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
  return dialog;
}

/**
 * Asks in a dialog before student data goes (design D10). `describe()` says
 * what would go as the page knows it now: `{ title, losses, note, confirm }`,
 * `losses` a list of sentences with their numbers, `confirm` the red button's
 * label. The focus starts on Cancel. `action()` makes the request; while it
 * runs both buttons wait, its refusal is shown in the dialog, and
 * `onRefused(error)` may bring the page's numbers up to date, which the
 * dialog then shows. `done(answer)` follows once the dialog has closed.
 */
export function openDanger({ describe, action, done = () => {}, onRefused = null }) {
  const opened = performance.now();
  const losses = h("ul", { class: "sl-exam-danger-losses" });
  const note = h("p", { class: "sl-exam-danger-note" });
  const message = h("p", { class: "sl-exam-message sl-exam-danger-refusal", role: "alert" });
  const cancel = button({ label: t("exam.common.cancel"), class: "sl-exam-danger-cancel sl-exam-dialog-cancel", action: () => dialog.close() });
  const draw = () => {
    const now = describe();
    const lines = (now.losses ?? []).filter(Boolean);
    losses.replaceChildren(...lines.map((line) => h("li", {}, line)));
    losses.hidden = lines.length === 0;
    note.textContent = [now.note, t("exam.frame.cannotBeUndone")].filter(Boolean).join(" ");
    confirm.textContent = now.confirm;
    return now;
  };
  let running = false;
  const confirm = button({
    label: "",
    kind: "danger",
    class: "sl-exam-danger-confirm",
    action: async () => {
      // The second half of a double click on the button that opened the dialog.
      if (running || performance.now() - opened < CALM_MS) return;
      running = true;
      confirm.disabled = cancel.disabled = true;
      message.textContent = "";
      try {
        const answer = await action();
        dialog.close();
        done(answer);
      } catch (error) {
        message.textContent = refusal(error);
        await Promise.resolve(onRefused?.(error)).catch(() => {});
        dialog.rename(draw().title);
        confirm.disabled = cancel.disabled = false;
        cancel.focus();
      } finally {
        running = false;
      }
    },
  });
  const { title } = draw();
  const dialog = openDialog({ title, class: "sl-exam-danger", body: [losses, note, message], actions: [cancel, confirm] });
  // The second half of a double click may land in the dialog; the focus stays on Cancel.
  dialog.addEventListener("mousedown", (event) => {
    if (performance.now() - opened < CALM_MS) event.preventDefault();
  });
  // While the request runs, Escape does not hide its answer.
  dialog.addEventListener("cancel", (event) => {
    if (running) event.preventDefault();
  });
  cancel.focus();
  return dialog;
}

/** A button in the danger style that asks by `openDanger` first. */
export function dangerButton({ describe, action, done, onRefused, ...props }) {
  const element = button({ kind: "danger", ...props, "aria-haspopup": "dialog", action: () => openDanger({ describe, action, done, onRefused }) });
  ignoreHeldKeys(element);
  return element;
}

// ------------------------------------------------------------------- forms

let ids = 0;

/** A fresh id for wiring a field to its texts. */
function freshId(name) {
  return `sl-exam-${name}-${++ids}`;
}

/** Adds (`on`) or takes `id` among the texts describing `field`. */
function describedBy(field, id, on) {
  const ids = new Set((field.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean));
  if (on) ids.add(id);
  else ids.delete(id);
  if (ids.size > 0) field.setAttribute("aria-describedby", [...ids].join(" "));
  else field.removeAttribute("aria-describedby");
}

/**
 * A field of a form (design D3): its label above it, a hint below it where it
 * needs one - an example value stands there, never inside the field - and the
 * reason once it is left, or the form sent, with something missing or wrong.
 * `beside` is what stands in the field's line, such as a button.
 */
export function formField({ label, hint = null, field, beside = null, class: className = null }) {
  field.id ||= freshId("field");
  const hintText = hint === null ? null : h("p", { class: "sl-exam-field-hint", id: freshId("hint") }, hint);
  const message = h("p", { class: "sl-exam-field-message", id: freshId("message"), hidden: true });
  if (hintText) describedBy(field, hintText.id, true);
  judgeWhenLeft(field, message);
  return h("div", { class: ["sl-exam-field", className].filter(Boolean).join(" ") }, h("label", { for: field.id }, label), beside === null ? field : h("div", { class: "sl-exam-field-line" }, field, beside), hintText, message);
}

/** Marks `field` once it was left or its form sent, with the reason in `message`. The date input shows its own. */
function judgeWhenLeft(field, message) {
  const own = field.localName === "sl-date-input";
  const judge = () => {
    field.classList.add("was-left");
    if (own || !field.checkValidity) return;
    const wrong = !field.validity.valid;
    message.hidden = !wrong;
    message.textContent = !wrong ? "" : field.validity.valueMissing ? t("exam.frame.required") : field.validationMessage;
    if (wrong) field.setAttribute("aria-invalid", "true");
    else field.removeAttribute("aria-invalid");
    describedBy(field, message.id, wrong);
  };
  // For a field another one makes wrong or right again; `now` marks it though nobody left it.
  field.judge = (now = false) => {
    if (now || field.classList.contains("was-left")) judge();
  };
  field.addEventListener("blur", () => {
    // A dialog that is closing takes the focus from its field; that is no leaving.
    if (field.isConnected) judge();
  });
  field.addEventListener("input", () => field.judge());
  if (own) return;
  field.addEventListener("invalid", (event) => {
    event.preventDefault();
    judge();
    if (field.form?.querySelector(":invalid:not(fieldset)") === field) field.focus();
  });
}

// ------------------------------------------------------------ explanations

/** Which help texts this user has open in this browser; null until `/me` has answered. */
let reader = null;
const helpKey = (id) => `sl-exam-help:${reader}:${id}`;

/**
 * An explanation behind a "?" (design D6): `{ button, body }`, the body
 * folded away at first, its state kept for the user in this browser.
 * `title` names what is explained, for the button; `onShow` is called each
 * time it is unfolded, for what is only drawn then.
 */
export function helpToggle({ id, title, content, onShow = () => {} }) {
  const body = h("div", { class: "sl-exam-help-body", id: freshId("help"), hidden: true }, typeof content === "string" ? h("p", {}, content) : content);
  const toggle = h(
    "button",
    {
      type: "button",
      class: "sl-exam-icon-button sl-exam-help",
      "data-help": id,
      // Only shows something, so it works in a closed year too.
      "data-sl-reads": "",
      "aria-expanded": "false",
      "aria-controls": body.id,
      "aria-label": t("exam.frame.helpFor", { title }),
      title: t("exam.frame.helpFor", { title }),
      onClick: () => {
        show(body.hidden);
        try {
          if (body.hidden) window.localStorage.removeItem(helpKey(id));
          else window.localStorage.setItem(helpKey(id), "1");
        } catch {
          // Without storage the state lasts as long as the page.
        }
      },
    },
    icon("circle-help")
  );
  const show = (open) => {
    body.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) onShow();
  };
  const restore = () => {
    try {
      if (window.localStorage.getItem(helpKey(id)) === "1") show(true);
    } catch {
      // Folded away then.
    }
  };
  if (reader !== null) restore();
  else {
    examMe().then((answer) => {
      reader = answer.username;
      restore();
    }, () => {});
  }
  return { button: toggle, body };
}

/** Puts a page's "?" behind its title and answers the explanation, which the element draws at its top. */
export function pageHelp({ id, content, onShow }) {
  const heading = document.querySelector("#markdown-content h1");
  // The page's name, without a state mark the page writes beside it (test-page-and-live-view D2).
  const named = heading?.cloneNode(true);
  named?.querySelectorAll(".sl-exam-state, .sl-exam-help").forEach((element) => element.remove());
  const title = named?.textContent.trim() ?? "";
  const help = helpToggle({ id, title, content, onShow });
  heading?.querySelector(".sl-exam-help")?.remove();
  heading?.append(" ", help.button);
  return help.body;
}

/** A section's title with its "?" beside it and the explanation below; `level` the heading's element. */
export function helpSection({ id, title, content, level = "h2", class: className = null }) {
  const help = helpToggle({ id, title, content });
  return [h("div", { class: "sl-exam-help-head" }, h(level, { class: className }, title), help.button), help.body];
}

// ------------------------------------------------------- table conventions
//
// What every module table shares (`gradebook-sheet`): a marked row as a
// reading aid, leading columns that stay in place while the table scrolls
// sideways, and fields saved as they change.

/**
 * Marks the row a click or a focus lands in, one row per table: marking
 * another unmarks the first. Client state only - nothing is stored or sent
 * (design.md, D6). Returns the table.
 */
export function markRows(table) {
  const mark = (event) => {
    const row = event.target.closest("tbody tr");
    // A row that is a group's head holds no record to mark (`data-unmarked`).
    if (!row || row.closest("table") !== table || "unmarked" in row.dataset) return;
    for (const marked of table.querySelectorAll("tr.is-marked")) {
      if (marked !== row) marked.classList.remove("is-marked");
    }
    row.classList.add("is-marked");
  };
  table.addEventListener("click", mark);
  table.addEventListener("focusin", mark);
  return table;
}

/**
 * Keeps the cells marked `data-sticky="<n>"` in place when `table` scrolls
 * sideways in its wrapper: each gets `position: sticky` (by its class) and a
 * `left` offset measured from the rendered widths of the sticky columns before
 * it. Fixed widths would cut long names, so the offsets are measured - once
 * the table is drawn, and again whenever its size changes, which is what a new
 * font size or typeface does without a redraw (design.md, D5).
 *
 * The sticky columns' right edge and the header's height go to the wrapper as
 * `--sl-sticky-left` and `--sl-sticky-top`, from which its `scroll-padding`
 * keeps a field reached by the keyboard clear of both (gradebook-dense-sheet
 * D5). Where the CSS lets only the first column stick (up to 700 px, D9), only
 * the columns that do stick are measured.
 */
export function stickyColumns(table) {
  const sticks = (cell) => getComputedStyle(cell).position === "sticky";
  const measure = () => {
    const cells = [...table.querySelectorAll("[data-sticky]")];
    if (cells.length === 0 || !table.isConnected) return;
    for (const cell of cells) cell.classList.add("sl-exam-sticky");
    const first = new Map();
    for (const cell of cells) {
      const index = Number(cell.dataset.sticky);
      if (!first.has(index) && sticks(cell)) first.set(index, cell);
    }
    const indices = [...first.keys()].sort((a, b) => a - b);
    const frame = table.parentElement;
    if (indices.length === 0) {
      frame?.style.setProperty("--sl-sticky-left", "0px");
      return;
    }
    const origin = first.get(indices[0]).getBoundingClientRect().left;
    const offsets = new Map(indices.map((index) => [index, first.get(index).getBoundingClientRect().left - origin]));
    let right = 0;
    for (const cell of cells) {
      const offset = offsets.get(Number(cell.dataset.sticky));
      cell.style.left = offset === undefined ? "" : `${offset}px`;
      if (offset !== undefined && cell.closest("tbody")) right = Math.max(right, offset + cell.getBoundingClientRect().width);
    }
    frame?.style.setProperty("--sl-sticky-left", `${Math.ceil(right)}px`);
  };
  const measureHead = () => {
    if (table.tHead) table.parentElement?.style.setProperty("--sl-sticky-top", `${Math.ceil(table.tHead.getBoundingClientRect().height)}px`);
  };
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      // Measured from the cells' natural places, so the old offsets go first.
      for (const cell of table.querySelectorAll("[data-sticky]")) cell.style.left = "";
      measure();
      measureHead();
    }).observe(table);
    if (table.tHead) new ResizeObserver(measureHead).observe(table.tHead);
  }
  requestAnimationFrame(() => {
    measure();
    measureHead();
  });
  return table;
}

/**
 * Puts the focus on `field` by a script - an arrow key, Enter, the save
 * status's way to a refused field, a popover closing - and scrolls only as
 * far as it takes to show the whole field: `scrollIntoView` with "nearest"
 * honours the scroll frame's `scroll-padding`, so the field is not left under
 * the sticky columns or the sticky header (gradebook-dense-sheet D5).
 */
export function focusField(field) {
  if (!field) return;
  field.focus({ preventScroll: true });
  field.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/**
 * A small box beside `anchor` (gradebook-dense-sheet D2): the sheet's grade
 * popover and a cell's note. Not a modal dialog - there is no focus trap, and
 * Tab goes on from it into the sheet. It is placed absolutely inside `host`
 * (the anchor's table cell by default), so it scrolls with the sheet, stands
 * between that cell and the next in the order of Tab, and takes no room in
 * the table's layout. It stands right of the cell, or left of it where the
 * scroll frame or the screen has no room, and is moved up as far as it takes
 * to stay inside both; so it never widens the sheet.
 *
 * One popover per scroll frame: opening one closes the one open there.
 * Escape closes it and puts the focus on `returnFocus`; a press outside it
 * and its anchor closes it, and so does the focus leaving host and popover
 * while `leave` is set. Every field in it is saved as it closes, as leaving a
 * field would. Answers `{ element, close, place, open }`; closing runs
 * `onClose(byKey)`, `byKey` true for Escape.
 */
export function popover({ anchor, content, onClose = () => {}, returnFocus = null, host = anchor.closest("td, th") ?? anchor.parentElement, label = null, class: className = null, leave = false }) {
  // What clips it: a table's scroll frame, or the grid or the sheet of a page built as the board is, which scroll by themselves.
  const frame = host.closest(".sl-exam-scroll, .sl-exam-board-scroll, .sl-exam-board-sheet") ?? document.body;
  frame.slPopover?.close();
  const element = h("div", { class: className ? `sl-exam-popover ${className}` : "sl-exam-popover", role: "group", "aria-label": label }, content);
  let open = true;
  const place = () => {
    if (!open) return;
    element.style.left = "0px";
    element.style.top = "0px";
    const own = element.getBoundingClientRect();
    const cell = host.getBoundingClientRect();
    const bounds = frame === document.body ? { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight } : frame.getBoundingClientRect();
    const right = Math.min(bounds.right, window.innerWidth) - 4;
    const left = Math.max(bounds.left, 0) + 4;
    const bottom = Math.min(frame === document.body ? window.innerHeight : bounds.top + frame.clientHeight, window.innerHeight) - 4;
    const top = Math.max(bounds.top, 0) + 4;
    // Beside the cell: right of it, else left of it, else where it fits best.
    let x = cell.right + 2;
    if (x + own.width > right) x = cell.left - own.width - 2 >= left ? cell.left - own.width - 2 : Math.max(left, right - own.width);
    let y = cell.top;
    if (y + own.height > bottom) y = Math.max(top, bottom - own.height);
    element.style.left = `${Math.round(x - own.left)}px`;
    element.style.top = `${Math.round(y - own.top)}px`;
  };
  const outside = (event) => {
    if (!element.contains(event.target) && !anchor.contains(event.target)) close();
  };
  const keys = (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
    focusField(returnFocus);
  };
  const left = () =>
    setTimeout(() => {
      if (open && !host.contains(document.activeElement)) close();
    });
  function close(byKey = false) {
    if (!open) return;
    open = false;
    // Every field is saved as leaving it would save it.
    for (const field of element.querySelectorAll("input, select, textarea")) field.saveNow?.();
    element.remove();
    host.classList.remove("has-popover");
    document.removeEventListener("pointerdown", outside, true);
    anchor.removeEventListener("keydown", keys);
    if (leave) host.removeEventListener("focusout", left);
    if (frame.slPopover === api) frame.slPopover = null;
    onClose(byKey);
  }
  host.classList.add("has-popover");
  host.append(element);
  // Escape closes it from inside and from its anchor too: a popover without a
  // field (a closed year's) leaves the focus on the anchor.
  element.addEventListener("keydown", keys);
  anchor.addEventListener("keydown", keys);
  document.addEventListener("pointerdown", outside, true);
  if (leave) host.addEventListener("focusout", left);
  const api = { element, close, place, get open() { return open; } };
  frame.slPopover = api;
  place();
  return api;
}

/**
 * A menu behind a "⋯" button (test-page-and-live-view D1), for the rarer and
 * the dangerous actions of a record or a row. Answers the button in a small
 * holder that the menu's popover is placed beside; the button is at least
 * 24 × 24 px and names the menu by `label`.
 *
 * `items` - or a function answering them, asked each time the menu opens, so
 * they follow the record - are `{ key, label, action, class, title, hidden,
 * danger, confirm, choices }`. Choosing one closes the menu and runs its
 * `action`. A `danger` item asks in the dialog for what destroys student data:
 * `danger` is what `openDanger` takes. A `confirm` item - final, but nothing
 * of a student's goes - asks inside the menu first: `confirm` is `{ question,
 * label }`, and only its button runs the action. Hidden items are left out.
 * An item with a `reason` cannot be chosen: it stands disabled with the reason
 * below its label, still reached by the arrow keys and described by the reason
 * for assistive technology.
 *
 * Planning's menus (planning-quiet-editing D5) add three things:
 *
 * - `{ group: "Moving" }` among the items starts a group: the items after it,
 *   up to the next group, stand in a `role="group"` under a visible heading
 *   that names it and is never focused. A group whose items are all hidden is
 *   left out.
 * - `choices: [{ key, label, action }]` on an item: choosing it replaces the
 *   list with a second menu of the choices, titled by `ask` (else the item's
 *   label). Escape there closes it, puts the focus back on the button and
 *   does nothing.
 * - `single: true`: when exactly one item is shown, the answer is a text
 *   button that does it, showing its label and named with it and `target`;
 *   an item with choices opens its choices from it at once. An item with an
 *   `icon` shows that instead of its label, which stays its name and title.
 *
 * The menu opens with the focus on its first item; the arrow keys, Home and
 * End move between the items, Escape closes it and puts the focus back on the
 * button, and so does choosing an item that opens nothing.
 */
export function menu({ label, items, class: className = null, single = false, target = null, icon: iconName = "ellipsis" }) {
  const listed = () => (typeof items === "function" ? items() : items).filter(Boolean);
  /** The shown items, each with the group it stands in; groups without a shown item left out. */
  const shownGroups = () => {
    const groups = [{ heading: null, items: [] }];
    for (const item of listed()) {
      if (item.group !== undefined && item.label === undefined) groups.push({ heading: item.group, items: [] });
      else if (!item.hidden) groups.at(-1).items.push(item);
    }
    return groups.filter((group) => group.items.length > 0);
  };
  const shown = () => shownGroups().flatMap((group) => group.items);
  const only = single ? shown() : [];
  const oneAction = single && only.length === 1 && !only[0].reason ? only[0] : null;
  const trigger = oneAction
    ? h(
        "button",
        {
          type: "button",
          class: [oneAction.icon ? "sl-exam-icon-button" : "sl-exam-action sl-exam-menu-single", className].filter(Boolean).join(" "),
          "data-item": oneAction.key ?? null,
          "aria-haspopup": oneAction.choices || oneAction.confirm ? "menu" : oneAction.danger ? "dialog" : null,
          "aria-expanded": oneAction.choices || oneAction.confirm ? "false" : null,
          "aria-label": target ? t("exam.frame.actionOn", { action: oneAction.label, target }) : oneAction.label,
          title: oneAction.title ?? (target ? t("exam.frame.actionOn", { action: oneAction.label, target }) : null),
        },
        oneAction.icon ? icon(oneAction.icon) : oneAction.label
      )
    : h(
        "button",
        {
          type: "button",
          class: ["sl-exam-icon-button sl-exam-menu-button", className].filter(Boolean).join(" "),
          "aria-haspopup": "menu",
          "aria-expanded": "false",
          "aria-label": label,
          title: label,
        },
        icon(iconName)
      );
  const holder = h("span", { class: `sl-exam-menu-holder${oneAction ? " is-single" : ""}` }, trigger);
  let current = null;
  let list = null;
  const focusables = (within) => [...within.querySelectorAll("button:not([disabled])")];
  const run = (item) => {
    current?.close();
    // The dialog or form an item opens hands the focus back to the button.
    trigger.focus();
    if (item.danger) openDanger(item.danger);
    else item.action();
  };
  /** The list's second step: an item's choices, or its question. */
  const step = (item) => {
    if (item.choices) {
      const id = freshId("menu-ask");
      list.setAttribute("role", "menu");
      list.setAttribute("aria-labelledby", id);
      list.removeAttribute("aria-label");
      list.replaceChildren(
        h("p", { class: "sl-exam-menu-heading sl-exam-menu-ask", id }, item.ask ?? item.label),
        ...item.choices.map((choice) => h("button", { type: "button", role: "menuitem", tabindex: "-1", class: "sl-exam-menu-item sl-exam-menu-choice", "data-item": choice.key ?? null, onClick: () => run(choice) }, choice.label))
      );
      focusables(list)[0]?.focus();
      current?.place();
      return;
    }
    const yes = button({ label: item.confirm.label, kind: "danger", class: `sl-exam-menu-confirm ${item.class ?? ""}`.trim(), action: () => {
      current?.close();
      trigger.focus();
      item.action();
    } });
    const no = button({ label: t("exam.common.cancel"), class: "sl-exam-menu-cancel", action: () => {
      current?.close();
      trigger.focus();
    } });
    list.removeAttribute("role");
    list.replaceChildren(h("p", { class: "sl-exam-menu-question" }, item.confirm.question), h("p", { class: "sl-exam-actions" }, yes, no));
    yes.focus();
    current?.place();
  };
  const choose = (item) => {
    if (item.confirm || item.choices) return step(item);
    return run(item);
  };
  const itemButton = (item) => {
    if (item.reason) {
      const id = freshId("menu-reason");
      return h(
        "button",
        { type: "button", role: "menuitem", tabindex: "-1", class: ["sl-exam-menu-item is-disabled", item.class].filter(Boolean).join(" "), "data-item": item.key ?? null, "aria-disabled": "true", "aria-label": item.label, "aria-describedby": id },
        h("span", { class: "sl-exam-menu-item-label" }, item.label),
        h("span", { class: "sl-exam-menu-reason", id }, item.reason)
      );
    }
    return h(
      "button",
      {
        type: "button",
        role: "menuitem",
        tabindex: "-1",
        class: ["sl-exam-menu-item", item.danger || item.confirm ? "is-danger" : null, item.class].filter(Boolean).join(" "),
        "data-item": item.key ?? null,
        "aria-haspopup": item.danger ? "dialog" : item.choices ? "menu" : null,
        title: item.title ?? null,
        disabled: item.disabled ?? false,
        onClick: () => choose(item),
      },
      item.label
    );
  };
  const open = (first = null) => {
    list = h("div", { class: "sl-exam-menu", role: "menu", "aria-label": label });
    if (!first) {
      for (const group of shownGroups()) {
        if (group.heading === null) {
          list.append(...group.items.map(itemButton));
          continue;
        }
        const id = freshId("menu-group");
        list.append(h("div", { role: "group", class: "sl-exam-menu-group", "aria-labelledby": id }, h("p", { class: "sl-exam-menu-heading", id, "aria-hidden": "true" }, group.heading), group.items.map(itemButton)));
      }
    }
    list.addEventListener("keydown", (event) => {
      const all = focusables(list);
      const at = all.indexOf(document.activeElement);
      const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[event.key];
      if (next === undefined || all.length === 0) return;
      event.preventDefault();
      all[(next + all.length) % all.length].focus();
    });
    trigger.setAttribute("aria-expanded", "true");
    current = popover({
      anchor: trigger,
      host: holder,
      content: list,
      label,
      class: "sl-exam-menu-popover",
      returnFocus: trigger,
      leave: true,
      onClose: () => {
        trigger.setAttribute("aria-expanded", "false");
        current = null;
        list = null;
      },
    });
    if (first) step(first);
    else focusables(list)[0]?.focus();
  };
  trigger.addEventListener("click", () => {
    if (current?.open) current.close();
    else if (!oneAction) open();
    else if (oneAction.choices || oneAction.confirm) open(oneAction);
    else run(oneAction);
  });
  holder.trigger = trigger;
  holder.close = () => current?.close();
  return holder;
}

/**
 * The sheet's arrow keys for a table of `input.sl-exam-cell` fields marked
 * `data-row` and `data-col` (gradebook-sheet, pool-quickie design D8): up and
 * down - Enter like down - to the nearest field of the same column in the
 * rows above or below, left and right along the row with the cursor at the
 * value's start or end. The focus leaving a field fires its `change`, which
 * saves it. Returns the table.
 */
export function gridArrowKeys(table) {
  table.addEventListener("keydown", (event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement && field.classList.contains("sl-exam-cell"))) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const key = event.key === "Enter" ? "ArrowDown" : event.key;
    const row = Number(field.dataset.row);
    const col = Number(field.dataset.col);
    const { selectionStart: start, selectionEnd: end, value } = field;
    const whole = start === 0 && end === value.length;
    const atEnd = whole || (start === end && end === value.length);
    const atStart = whole || (start === end && start === 0);
    const fields = [...table.querySelectorAll("input.sl-exam-cell")];
    const at = (r, c) => fields.find((candidate) => Number(candidate.dataset.row) === r && Number(candidate.dataset.col) === c) ?? null;
    let next = null;
    if (key === "ArrowDown" || key === "ArrowUp") {
      const step = key === "ArrowUp" ? -1 : 1;
      const rows = [...new Set(fields.map((candidate) => Number(candidate.dataset.row)))].sort((a, b) => a - b);
      const later = step > 0 ? rows.filter((r) => r > row) : rows.filter((r) => r < row).reverse();
      for (const r of later) {
        next = at(r, col);
        if (next) break;
      }
    } else if (key === "ArrowRight" && atEnd) next = at(row, col + 1);
    else if (key === "ArrowLeft" && atStart) next = at(row, col - 1);
    else return;
    event.preventDefault();
    if (!next) {
      if (event.key === "Enter") field.saveNow?.();
      return;
    }
    focusField(next);
    next.select();
  });
  return table;
}

/** Fields with a write in flight, for the leave-page prompt and the save status. */
const saving = new Set();
/** Fields whose value was refused and is not saved. */
const refused = new Set();
/** Fields for something new that hold text not stored yet (`unsentField`). */
const unsent = new Set();

window.addEventListener("beforeunload", (event) => {
  if (saving.size === 0) return;
  event.preventDefault();
  event.returnValue = "";
});

/** The page's save statuses, told of every change of the two sets. */
const statuses = new Set();
/** Watches for refused fields that are redrawn or removed; only while there are any. */
let watcher = null;

function tellStatuses() {
  for (const field of refused) {
    if (field.isConnected) continue;
    refused.delete(field);
    field.clearReason?.();
  }
  for (const field of unsent) if (!field.isConnected) unsent.delete(field);
  if (refused.size + unsent.size > 0 && !watcher) {
    watcher = new MutationObserver(() => {
      if ([...refused, ...unsent].some((field) => !field.isConnected)) tellStatuses();
    });
    watcher.observe(document.body, { childList: true, subtree: true });
  } else if (refused.size + unsent.size === 0) {
    watcher?.disconnect();
    watcher = null;
  }
  for (const status of statuses) {
    if (status.isConnected || !status.drawn) status.draw();
    else statuses.delete(status);
  }
}

/**
 * The page's one save status (design D5): everything saved, a value being
 * saved, or how many are not - then a button that leads to the first of them.
 * Only the change to "not saved" and back is announced; every save would talk
 * over the typing.
 */
export function saveStatus() {
  const shown = h("span", { class: "sl-exam-save-text" });
  const spoken = h("span", { class: "sl-exam-visually-hidden", "aria-live": "polite" });
  const status = h("span", { class: "sl-exam-save-status", "data-state": "saved", "data-sl-reads": "" }, shown, spoken);
  let failed = 0;
  status.draw = () => {
    status.drawn = status.isConnected;
    const count = refused.size + unsent.size;
    const state = count > 0 ? "refused" : saving.size > 0 ? "saving" : "saved";
    const text = count > 0 ? t("exam.frame.notSaved", { count }) : saving.size > 0 ? t("exam.frame.saving") : t("exam.frame.allSaved");
    if (status.dataset.state !== state || shown.textContent !== text) {
      status.dataset.state = state;
      shown.replaceChildren(
        count > 0
          ? button({
              label: text,
              class: "sl-exam-save-first",
              // The press must not take the focus: a refused field that loses it is saved again, which redraws this
              // button before the click is complete.
              onMouseDown: (event) => event.preventDefault(),
              action: () => {
                const first = [...refused, ...unsent].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))[0];
                focusField(first?.matches("table") ? first.querySelector("input, select") : first);
              },
            })
          : text
      );
    }
    if (failed !== count) spoken.textContent = text;
    failed = count;
  };
  statuses.add(status);
  status.draw();
  return status;
}

/**
 * A field for something new - a week's note, a lesson's text, a block's text,
 * a new block - counted as not saved while it holds text that is not stored
 * (planning-ui-foundations D5): the save status never says that everything is
 * saved over it. It counts again with every input, and stops counting once
 * emptied, stored (and so emptied) or removed. Returns the field.
 */
export function unsentField(field) {
  const count = () => {
    const holds = field.isConnected && field.value.trim() !== "";
    if (holds === unsent.has(field)) return;
    if (holds) unsent.add(field);
    else unsent.delete(field);
    tellStatuses();
  };
  field.addEventListener("input", count);
  field.countUnsent = count;
  return field;
}

/**
 * Draws `root` anew by `draw()` and keeps what a teacher typed into its
 * fields and did not send (planning-ui-foundations D5): every `input` and
 * `textarea` with a `data-focus` key whose value differs from the one it was
 * drawn with is written into the field of the same key afterwards. The field
 * that held the focus gets it back with its selection, typed into or not. A
 * field whose key is gone takes its text with it. Answers what `draw()`
 * answers.
 */
export function keepUnsent(root, draw) {
  const kept = new Map();
  let focused = null;
  for (const field of root?.querySelectorAll("input[data-focus], textarea[data-focus]") ?? []) {
    if (field.type === "checkbox" || field.type === "radio") continue;
    const has = field === document.activeElement;
    if (has) focused = { key: field.dataset.focus, start: field.selectionStart, end: field.selectionEnd };
    if (field.value !== field.defaultValue) kept.set(field.dataset.focus, field.value);
  }
  let answer;
  keepUnsent.drawing = true;
  try {
    answer = draw();
  } finally {
    keepUnsent.drawing = false;
  }
  const fieldOf = (key) => root.querySelector(`input[data-focus="${CSS.escape(key)}"], textarea[data-focus="${CSS.escape(key)}"]`);
  for (const [key, value] of kept) {
    const field = fieldOf(key);
    if (!field) continue;
    field.value = value;
    field.countUnsent?.();
  }
  const field = focused && fieldOf(focused.key);
  if (field) {
    field.focus({ preventScroll: true });
    try {
      field.setSelectionRange(focused.start, focused.end);
    } catch {
      // A field without a cursor, such as a number.
    }
  }
  return answer;
}

/** Whether `keepUnsent` is drawing: a field it takes away is not left by the user, and what it holds comes back. */
keepUnsent.drawing = false;

/** `work`, a save no field of `saveOnChange` makes - a choice, a tick -, counted as being saved while it runs. */
export function countedAsSaving(work) {
  const mark = {};
  saving.add(mark);
  tellStatuses();
  const over = () => {
    saving.delete(mark);
    tellStatuses();
  };
  work.then(over, over);
  return work;
}

/**
 * The text at `field` that says why its value was refused (design D4), tied
 * to it by `aria-describedby`: below it in a form; in a table, where it would
 * change the rows' height and be cut off, a small popover over the page,
 * shown when the value is refused and while the field has the focus or the
 * pointer. Answers `{ show(text), clear() }`.
 */
function reasonAt(field) {
  let reason = null;
  let timer;
  const floating = () => field.localName !== "table" && field.closest("table") !== null;
  const place = () => {
    const box = field.getBoundingClientRect();
    const own = reason.getBoundingClientRect();
    const left = Math.max(4, Math.min(box.left, window.innerWidth - own.width - 4));
    const below = box.bottom + 4 + own.height <= window.innerHeight;
    reason.style.left = `${left}px`;
    reason.style.top = `${below ? box.bottom + 4 : Math.max(4, box.top - own.height - 4)}px`;
  };
  const moved = () => {
    if (reason?.matches(":popover-open")) place();
  };
  const open = () => {
    clearTimeout(timer);
    if (!reason?.popover || !reason.isConnected || !field.isConnected) return;
    if (!reason.matches(":popover-open")) reason.showPopover();
    place();
  };
  const fold = () => {
    if (!reason?.popover || field.contains(document.activeElement) || field.matches(":hover")) return;
    if (reason.isConnected && reason.matches(":popover-open")) reason.hidePopover();
  };
  const clear = () => {
    clearTimeout(timer);
    if (!reason) return;
    describedBy(field, reason.id, false);
    reason.remove();
    reason = null;
    for (const [name, listener] of listeners) field.removeEventListener(name, listener);
    window.removeEventListener("scroll", moved, true);
    window.removeEventListener("resize", moved);
  };
  const listeners = [
    ["focusin", open],
    ["pointerenter", open],
    // A turn later: while the event runs, the focus is nowhere yet.
    ["focusout", () => setTimeout(fold)],
    ["pointerleave", () => fold()],
  ];
  return {
    clear,
    show(text) {
      if (reason) {
        reason.textContent = text;
        open();
        return;
      }
      reason = h("div", { class: "sl-exam-reason", id: freshId("reason"), role: "alert" }, text);
      describedBy(field, reason.id, true);
      if (!floating()) {
        field.after(reason);
        return;
      }
      reason.popover = "manual";
      (field.closest("dialog") ?? layer()).append(reason);
      for (const [name, listener] of listeners) field.addEventListener(name, listener);
      window.addEventListener("scroll", moved, true);
      window.addEventListener("resize", moved);
      open();
      // Long enough to read when the field has been left already.
      timer = setTimeout(fold, ARMED_MS);
    },
  };
}

/** Why a save was refused, in a sentence for the teacher. */
export function refusal(error) {
  return error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.frame.saveFailed");
}

/**
 * Saves `field` whenever its value changes - on the `change` event, so a value
 * goes out once it is complete (design.md, D4). `save(value)` sends it and
 * resolves to the server's answer, handed to `onSaved(answer, value)`.
 * `check(value)` may refuse a value at the field before any request, by
 * returning the reason.
 *
 * One request per field is in flight at a time; a value typed meanwhile waits
 * behind it, and only the latest does, so a slow answer never overwrites a
 * newer value. The field shows `is-saving`, briefly `is-saved`, or `is-refused`
 * with the reason as text at it - keeping the typed value, while the stored one
 * stays as it was -, and the page's `saveStatus` follows. `field.saveNow()` saves the current value at once;
 * `field.markSaved(value)` takes a value set from outside - another
 * teacher's, as the server sent it - as the one stored, and clears a refusal.
 */
export function saveOnChange(field, { save, onSaved = () => {}, check = () => null, value = () => field.value }) {
  let inFlight = false;
  let queued;
  let hasQueued = false;
  let savedTimer;
  // The value last sent: the same value again is not sent twice.
  let sent = value();
  const why = reasonAt(field);
  field.clearReason = why.clear;

  const state = (name, reason = null) => {
    field.classList.toggle("is-saving", name === "saving");
    field.classList.toggle("is-saved", name === "saved");
    field.classList.toggle("is-refused", name === "refused");
    if (reason) {
      field.setAttribute("aria-invalid", "true");
      refused.add(field);
      why.show(reason);
    } else {
      field.removeAttribute("aria-invalid");
      refused.delete(field);
      why.clear();
    }
    tellStatuses();
  };

  const send = async (current) => {
    inFlight = true;
    saving.add(field);
    clearTimeout(savedTimer);
    state("saving");
    try {
      const answer = await save(current);
      if (!hasQueued) {
        state("saved");
        savedTimer = setTimeout(() => field.classList.remove("is-saved"), 1500);
      }
      onSaved(answer, current);
    } catch (error) {
      if (!hasQueued) state("refused", refusal(error));
    } finally {
      inFlight = false;
      saving.delete(field);
      tellStatuses();
      if (hasQueued) {
        hasQueued = false;
        send(queued);
      }
    }
  };

  const changed = () => {
    const current = value();
    const reason = check(current);
    if (reason) {
      hasQueued = false;
      state("refused", reason);
      return;
    }
    if (current === sent && !field.classList.contains("is-refused")) {
      hasQueued = false;
      return;
    }
    sent = current;
    if (inFlight) {
      queued = current;
      hasQueued = true;
      return;
    }
    send(current);
  };

  field.addEventListener("change", changed);
  field.saveNow = changed;
  field.markSaved = (stored) => {
    sent = stored;
    hasQueued = false;
    // Only a refusal goes; a fresh "saved" mark stays for its moment.
    if (!inFlight && field.classList.contains("is-refused")) state(null);
  };
  return field;
}
