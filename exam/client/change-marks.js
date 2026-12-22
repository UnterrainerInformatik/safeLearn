/**
 * What was added or changed in a planning record since the teacher's last
 * visit (`planning-change-marks`, planning-page-insights D3, D4), for the
 * pages of a curriculum, a lesson plan and a lesson log.
 *
 * `new ChangeMarks({ kind, id, view })` reports the visit with its first
 * `read()` and reads the marks anew with every later one. The view asks it for
 * the word of a brick (`mark`), the brick's description (`describe`) and the
 * line above the record (`line`), and calls `settle()` after each drawing. The
 * marks are an aid: when they cannot be read, the page shows none.
 *
 * Narrowed to what is marked, the rows and blocks without a mark are hidden,
 * those shown when the narrowing began stay, so nothing goes from under the
 * hand of whoever edits it. It is a state of the open page, never stored.
 *
 * The view has `root`, `redraw()`, and `changesShown(on)`, called after the
 * narrowing began or ended, and `changesSeen()`, which focuses what stays.
 */

import { announce, button, examApi, format, h, refusal, refusalNotice, t } from "./frame.js";

export class ChangeMarks {
  constructor({ kind, id, view }) {
    this.record = { kind, id: Number(id) };
    this.view = view;
    this.since = null;
    this.byId = new Map();
    /** The entries the page is narrowed to, or null while it shows everything. */
    this.narrowed = null;
    this.opened = false;
    // After every other listener: Escape is ours only when no field, menu, notice or brick used it.
    window.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || event.defaultPrevented || !this.narrowed || !this.view.root?.isConnected) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, dialog, .sl-exam-popover")) return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      this.narrow(false);
    });
  }

  /** Reports the visit once per page load, then only reads the marks. */
  async read() {
    const { kind, id } = this.record;
    const first = !this.opened;
    this.opened = true;
    try {
      this.take(first ? await examApi("/planning-visits", { method: "POST", body: { kind, id } }) : await examApi(`/planning-visits/${kind}/${id}`));
      if (first && this.count > 0) announce(this.words());
    } catch (error) {
      console.error("[exam] What changed since the last visit could not be read:", error);
    }
  }

  take({ since, marks }) {
    this.since = since;
    this.byId = new Map(marks.map((mark) => [mark.id, mark]));
    if (this.count === 0) this.narrowed = null;
  }

  get count() {
    return this.byId.size;
  }

  has(entry) {
    return this.byId.has(entry.id);
  }

  /** Whether `entry` keeps its row or block in the narrowed page. */
  keeps(entry) {
    return this.has(entry) || this.narrowed?.has(entry.id) === true;
  }

  /** By whom and when, and that an assistant wrote it: the mark's title. */
  told(mark) {
    const params = { name: mark.by, time: format.dateTime(mark.at) };
    if (mark.via === "mcp") return mark.word === "new" ? t("exam.changes.addedByAssistant", params) : t("exam.changes.changedByAssistant", params);
    return mark.word === "new" ? t("exam.changes.addedBy", params) : t("exam.changes.changedBy", params);
  }

  /** The word on an entry's brick, or null. What it tells shows in words while the brick is focused by key. */
  mark(entry) {
    const mark = this.byId.get(entry.id);
    if (!mark) return null;
    const told = this.told(mark);
    return h(
      "span",
      { class: "sl-exam-change", "data-change": String(entry.id) },
      h("span", { class: "sl-exam-change-mark", "data-word": mark.word, title: told }, mark.word === "new" ? t("exam.changes.new") : t("exam.changes.changed")),
      h("span", { class: "sl-exam-change-told", "aria-hidden": "true" }, told),
      " "
    );
  }

  /** `other`, the description a brick or field has anyway, with what its mark tells before it. */
  describe(entry, other = null) {
    const mark = this.byId.get(entry.id);
    return [mark ? this.told(mark) : null, other].filter(Boolean).join(" ") || null;
  }

  /** The teacher wrote `entry` in a field of the page: its mark goes at once, without a drawing. */
  edited(entry) {
    const mark = this.byId.get(entry.id);
    if (!mark) return;
    const told = this.told(mark);
    this.byId.delete(entry.id);
    for (const word of this.view.root.querySelectorAll(`[data-change="${entry.id}"]`)) word.remove();
    for (const described of this.view.root.querySelectorAll(`[data-entry="${entry.id}"], [data-item="${entry.id}"], [data-focus="week-note-${entry.id}"]`)) {
      const rest = (described.getAttribute("aria-description") ?? "").replace(told, "").trim();
      if (rest) described.setAttribute("aria-description", rest);
      else described.removeAttribute("aria-description");
    }
    const line = this.view.root.querySelector(".sl-exam-changes");
    if (this.count > 0) return line?.replaceWith(this.line());
    line?.remove();
    if (this.narrowed) this.narrow(false);
    return null;
  }

  /** How many were added or changed since the visit's date, with its time when that was today. */
  words() {
    const today = format.date(new Date().toISOString()) === format.date(this.since);
    return t("exam.changes.count", { count: this.count, since: today ? format.dateTime(this.since) : format.dayMonth(this.since) });
  }

  /** The line above the record, or null without a mark. */
  line() {
    if (this.count === 0) return null;
    const on = this.narrowed !== null;
    return h(
      "div",
      { class: "sl-exam-changes" },
      h("p", {}, h("strong", {}, this.words()), on ? [" ", t("exam.changes.shown")] : null),
      button({ label: on ? t("exam.changes.all") : t("exam.changes.only"), class: "sl-exam-changes-only", "data-focus": "changes-only", action: () => this.narrow(!on) }),
      button({ label: t("exam.changes.seen"), class: "sl-exam-changes-seen", "data-focus": "changes-seen", action: () => this.seen() })
    );
  }

  /** Shows only what is marked, or everything again. */
  narrow(on) {
    if (on === (this.narrowed !== null)) return;
    this.narrowed = on ? new Set(this.byId.keys()) : null;
    this.view.redraw();
    this.view.changesShown(on);
    this.view.root.querySelector('[data-focus="changes-only"]')?.focus({ preventScroll: true });
    announce(on ? t("exam.changes.shownTold", { count: this.count }) : t("exam.changes.allTold"));
  }

  /** "Mark all as seen", for this teacher; nothing in the record changes. */
  async seen() {
    const { kind, id } = this.record;
    try {
      this.take(await examApi(`/planning-visits/${kind}/${id}/seen`, { method: "POST" }));
    } catch (error) {
      refusalNotice(refusal(error));
      return;
    }
    this.view.redraw();
    this.view.changesSeen();
    announce(t("exam.changes.seenTold"));
  }

  /**
   * After a drawing: narrowed, hides each of `parts` whose `entries` keep
   * none, and each of `groups` left without a shown part.
   */
  settle(parts, groups = []) {
    if (!this.narrowed) return;
    for (const { element, entries } of parts) element.hidden = !entries.some((entry) => this.keeps(entry));
    for (const { element, within } of groups) element.hidden = !within.some((part) => !part.hidden);
  }
}
