/**
 * What the pages show of competences (`competences`, curriculum-competences
 * design D6), shared by the curriculum's page, the gradebook's sheet and a
 * student's record:
 *
 * - `withTip`: what an element says on mouse-over, focus and tap - a
 *   competence's name, semester and description, or who misses which;
 * - `competenceBoxes`: a group of boxes, one per competence;
 * - `CompetenceTicks`: the boxes beside a curriculum's items, one column per
 *   competence, with their head, the counts of the blocks, the keys and - where
 *   the page is too narrow - the chip with the same boxes in a popover;
 * - `CompetenceList`: the curriculum's section that lists and edits them.
 *
 * Who is missing what is the server's answer everywhere, never computed here.
 */

import { announce, clearRefusals, countedAsSaving, examApi, focusField, h, popover, refusal, refusalNotice, saveOnChange, t } from "./frame.js";
import { quietText } from "./brick-keys.js";
import { icon } from "./icons.js";

/** A tick column's width in pixels, the control's height of the module, and the gap before the first. */
const COLUMN = 32;
const GAP = 8;
/** What a brick keeps beside the columns, so its title stays readable; below it the chips stand in for them (D6). */
const BRICK = 320;
/** How long the description stays after the pointer left, so it can be moved onto it. */
const LEAVE_MS = 120;

export const semesterName = (semester) => (semester === 1 ? t("exam.curriculum.semester1") : semester === 2 ? t("exam.curriculum.semester2") : t("exam.competences.year"));
/** `2 Design`: how a competence is named wherever its number alone would not tell. */
export const competenceName = (competence) => t("exam.competences.named", { number: competence.number, name: competence.name });

/** The id of the text that describes a competence to assistive technology (`competenceTexts`). */
const textId = (id) => `sl-exam-competence-text-${id}`;

/** What describes a competence in words alone: its semester, its text, and what more there is to say. */
const describedWords = (competence, more = null) => [`${semesterName(competence.semester)}.`, competence.description, more].filter(Boolean).join(" ");

/** The descriptions as hidden text, for `aria-describedby`; the visible one is drawn on demand. */
export function competenceTexts(competences, extra = () => null) {
  return h(
    "div",
    { class: "sl-exam-competence-texts", hidden: true },
    competences.map((each) => h("p", { id: textId(each.id) }, describedWords(each, extra(each))))
  );
}

/**
 * Gives `element` a description shown on mouse-over, on focus and by a tap:
 * `content()` answers what it holds, or null for nothing. One is open at a
 * time in the document; it goes when the pointer or the focus moves on and by
 * Escape, which leaves the focus where it is.
 */
export function withTip(element, content) {
  element.dataset.slTip = "";
  element.slTip = content;
  return element;
}

/** A competence's description as a tip: its name, its semester, its text and, with `more`, a warning in words. */
export const competenceTip = (competence, more = () => null) => () => {
  const words = more();
  return [
    h("strong", {}, competenceName(competence)),
    h("span", { class: "sl-exam-tip-quiet" }, semesterName(competence.semester)),
    competence.description ? h("p", {}, competence.description) : null,
    words ? h("p", { class: "sl-exam-tip-more" }, icon("triangle-alert"), " ", words) : null,
  ];
};

/** The tip that is open, `{ anchor, element }`, and the timer that closes it. */
let shown = null;
let timer = null;
let tapped = false;

export function hideTip() {
  clearTimeout(timer);
  shown?.element.remove();
  shown = null;
}

const leaveTip = () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    // Kept while its anchor holds the focus.
    if (shown && !shown.anchor.contains(document.activeElement)) hideTip();
  }, LEAVE_MS);
};

function showTip(anchor) {
  clearTimeout(timer);
  if (shown?.anchor === anchor) return;
  hideTip();
  const content = anchor.slTip?.();
  if (!content) return;
  const element = h("div", { class: "sl-exam sl-exam-tip", role: "tooltip" }, content);
  element.addEventListener("pointerenter", () => clearTimeout(timer));
  element.addEventListener("pointerleave", leaveTip);
  // A modal dialog lies above the page, and so must what is told in it.
  (anchor.closest("dialog") ?? document.querySelector("#markdown-content") ?? document.body).append(element);
  const own = element.getBoundingClientRect();
  // In a group of boxes it stands beside the group: below its line it would lie on the next box.
  const group = anchor.closest(".sl-exam-competence-boxes");
  const at = (group ?? anchor).getBoundingClientRect();
  const side = !group ? null : at.right + 8 + own.width <= window.innerWidth - 8 ? at.right + 8 : at.left - own.width - 8 >= 8 ? at.left - own.width - 8 : null;
  if (side !== null) {
    element.style.left = `${Math.round(side)}px`;
    element.style.top = `${Math.round(Math.max(8, Math.min(anchor.getBoundingClientRect().top, window.innerHeight - own.height - 8)))}px`;
    shown = { anchor, element };
    return;
  }
  const below = at.bottom + 4;
  const top = below + own.height > window.innerHeight - 8 && at.top - own.height - 4 > 0 ? at.top - own.height - 4 : below;
  element.style.left = `${Math.round(Math.max(8, Math.min(at.left, window.innerWidth - own.width - 8)))}px`;
  element.style.top = `${Math.round(top)}px`;
  shown = { anchor, element };
}

const tipAnchor = (target) => (target instanceof Element ? target.closest("[data-sl-tip]") : null);
document.addEventListener("pointerover", (event) => {
  const anchor = event.pointerType === "touch" ? null : tipAnchor(event.target);
  if (anchor) showTip(anchor);
});
document.addEventListener("pointerout", (event) => {
  const anchor = event.pointerType === "touch" ? null : tipAnchor(event.target);
  if (anchor && !anchor.contains(event.relatedTarget)) leaveTip();
});
document.addEventListener("focusin", (event) => {
  const anchor = tipAnchor(event.target);
  if (anchor) showTip(anchor);
});
document.addEventListener("focusout", (event) => {
  if (shown?.anchor.contains(event.target) && !shown.anchor.contains(event.relatedTarget)) hideTip();
});
// A tap opens it and a second one closes it; the focus a tap may bring has shown it already.
document.addEventListener(
  "pointerdown",
  (event) => {
    tapped = event.pointerType === "touch" && shown !== null && shown.anchor === tipAnchor(event.target);
    if (shown && event.target instanceof Node && !shown.element.contains(event.target) && !shown.anchor.contains(event.target)) hideTip();
  },
  true
);
document.addEventListener("click", (event) => {
  const anchor = tipAnchor(event.target);
  if (!anchor) return;
  if (tapped) hideTip();
  else if (anchor.isConnected) showTip(anchor);
  tapped = false;
});
document.addEventListener(
  "keydown",
  (event) => {
    if (event.key !== "Escape" || !shown) return;
    hideTip();
    // A text field open on the name closes by its own Escape.
    if (event.target instanceof Element && event.target.matches("input:not([type='checkbox']), textarea, select")) return;
    event.preventDefault();
    event.stopPropagation();
  },
  true
);
window.addEventListener("scroll", () => shown && !shown.anchor.contains(document.activeElement) && hideTip(), { passive: true });

/**
 * A group of boxes, one per competence of `competences`, for a column's
 * dialog, an exam cell's popover and a brick's chip. `state(competence)`
 * answers `{ checked, locked, words }`: a locked one is shown ticked and
 * cannot be changed, `words` say why. `change(competence, checked, box)` is
 * told of a change.
 */
export function competenceBoxes({ competences, state, change = () => {}, legend, disabled = false, focusKey = null }) {
  boxGroups += 1;
  const group = `sl-exam-competence-boxes-${boxGroups}`;
  return h(
    "fieldset",
    { class: "sl-exam-competence-boxes" },
    h("legend", {}, legend),
    competences.map((competence) => {
      const { checked, locked = false, words = null } = state(competence);
      const id = `${group}-${competence.id}`;
      const box = h("input", { type: "checkbox", value: String(competence.id), checked: checked || locked, disabled: disabled || locked, "aria-describedby": id, "data-locked": locked ? "" : null, "data-focus": focusKey ? `${focusKey}-${competence.id}` : null });
      if (!locked) box.addEventListener("change", () => change(competence, box.checked, box));
      return [
        withTip(h("label", {}, box, " ", h("span", {}, competenceName(competence), words ? h("span", { class: "sl-exam-quiet" }, ` ${words}`) : null)), competenceTip(competence)),
        h("span", { id, hidden: true }, describedWords(competence)),
      ];
    })
  );
}

/** Counts the groups of boxes drawn, for ids of their own. */
let boxGroups = 0;

// ------------------------------------------------------ the boxes at the bricks

/** Whether the columns fit beside bricks in `width` pixels (D6): computed, so many competences switch to the chips on a wide window too. */
export const columnsFit = (width, count) => width >= BRICK + GAP + count * COLUMN;

/** What an item can carry a tick on: a page by its path, an online test by its setup. */
const carries = (item) => item.kind === "page" || item.kind === "onlinetest";
const derivedOf = (item) => item.derivedCompetences ?? [];
const hasIt = (item, id) => item.competences?.includes(id) || derivedOf(item).includes(id);

/**
 * The ticks of the curriculum's page `view` (a `CurriculumView`): what each
 * part draws, and the one place a tick is changed. A tick is shown at once
 * and sent in turn; the server's answer then settles every box, so the same
 * page elsewhere and an online test's derived ticks follow without a redraw.
 */
export class CompetenceTicks {
  constructor(view) {
    this.view = view;
    /** The box that is the page's one stop for the Tab key: `item-competence`. */
    this.stop = null;
    this.waiting = 0;
    this.queue = Promise.resolve();
    this.columns = true;
  }

  get all() {
    return this.view.data.competences ?? [];
  }

  get items() {
    return this.view.data.blocks.flatMap((block) => block.items);
  }

  /** Follows the width of the page: the columns beside the bricks, or the chips. */
  watch(root) {
    new ResizeObserver(() => {
      const width = root.querySelector(".sl-exam-blocks")?.clientWidth ?? 0;
      if (width === 0 || this.all.length === 0) return;
      // A block's own edge and padding lie on both sides of its bricks.
      const columns = columnsFit(width - 26, this.all.length);
      if (columns === this.columns) return;
      this.columns = columns;
      this.view.redraw();
    }).observe(root);
    root.addEventListener("keydown", (event) => this.keys(event));
    root.addEventListener("focusin", (event) => {
      const box = event.target instanceof Element ? event.target.closest(".sl-exam-tick") : null;
      if (box) this.settleStop(box);
    });
    root.addEventListener("click", (event) => {
      const derived = event.target instanceof Element ? event.target.closest(".sl-exam-tick.is-derived") : null;
      if (derived) announce(t("exam.competences.derivedHint"));
    });
  }

  /** Whether a rule stands before column `index`: where the semester changes. */
  rule(index) {
    return index > 0 && this.all[index].semester !== this.all[index - 1].semester ? " has-rule" : "";
  }

  /** Whether graded work of the curriculum carries the competence (`planned-assessments`). */
  graded(competence) {
    return this.items.some((item) => item.graded && hasIt(item, competence.id));
  }

  /** What is told of a competence no graded work carries. */
  ungradedWords(competence) {
    return this.graded(competence) ? null : t("exam.competences.ungraded");
  }

  /** The one head of the columns, in view while the page scrolls; null without columns. */
  head() {
    if (this.all.length === 0 || !this.columns) return null;
    const head = h(
      "div",
      { class: "sl-exam-ticks-head", role: "group", "aria-label": t("exam.competences.heading") },
      h("span", { class: "sl-exam-ticks-head-words", "aria-hidden": "true" }, t("exam.competences.heading")),
      h(
        "div",
        { class: "sl-exam-ticks" },
        this.all.map((competence, index) =>
          withTip(h(
            "button",
            { type: "button", class: `sl-exam-ticks-number${this.rule(index)}`, tabindex: index === 0 ? "0" : "-1", "data-focus": `tick-head-${competence.id}`, "aria-label": competenceName(competence), "data-competence": String(competence.id), "aria-describedby": textId(competence.id) },
            String(competence.number),
            h("span", { class: "sl-exam-ticks-ungraded", hidden: this.graded(competence) }, icon("triangle-alert"))
          ), competenceTip(competence, () => this.ungradedWords(competence)))
        )
      )
    );
    // One stop, its numbers reached by the arrow keys.
    head.addEventListener("keydown", (event) => {
      const numbers = [...head.querySelectorAll(".sl-exam-ticks-number")];
      const at = numbers.indexOf(event.target);
      const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: numbers.length - 1 }[event.key];
      if (at < 0 || next === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      if (!numbers[next]) return;
      numbers.forEach((number, index) => (number.tabIndex = index === next ? 0 : -1));
      numbers[next].focus();
    });
    return head;
  }

  /** A block's counts, one per column: how many of its items carry the competence, nothing where none does. */
  counts(block) {
    if (this.all.length === 0 || !this.columns) return null;
    return h(
      "div",
      { class: "sl-exam-ticks sl-exam-ticks-counts", "data-counts": String(block.id), role: "group", "aria-label": t("exam.competences.inBlock", { title: block.title }) },
      this.all.map((competence, index) => h("span", { class: `sl-exam-ticks-count${this.rule(index)}`, "data-count": String(competence.id) }, this.count(block, competence)))
    );
  }

  count(block, competence) {
    const count = block.items.filter((item) => hasIt(item, competence.id)).length;
    if (count === 0) return [];
    return [h("span", { "aria-hidden": "true" }, String(count)), h("span", { class: "sl-exam-visually-hidden" }, t("exam.competences.countOf", { competence: competenceName(competence), count }))];
  }

  /** What stands at an item: its row of boxes, or the chip where the columns do not fit; null for a text and a divider. */
  row(item, label) {
    if (this.all.length === 0 || !carries(item) || !this.columns) return null;
    return h("div", { class: "sl-exam-ticks", "data-ticks": String(item.id) }, this.all.map((competence, index) => this.box(item, competence, label, this.rule(index))));
  }

  box(item, competence, label, rule = "") {
    const key = `${item.id}-${competence.id}`;
    const derived = derivedOf(item).includes(competence.id);
    const name = derived ? t("exam.competences.boxDerived", { competence: competenceName(competence), item: label }) : t("exam.competences.box", { competence: competenceName(competence), item: label });
    const shared = { "data-tick": key, "data-label": label, "data-focus": `tick-${key}`, tabindex: "-1", "aria-label": name };
    if (derived) {
      return h("span", { class: `sl-exam-tick-cell${rule}` }, h("span", { ...shared, class: "sl-exam-tick is-derived", role: "checkbox", "aria-checked": "true", "aria-disabled": "true", title: t("exam.competences.derivedHint") }));
    }
    const box = h("input", { ...shared, type: "checkbox", class: "sl-exam-tick", checked: item.competences.includes(competence.id) });
    box.addEventListener("change", () => this.change(item, competence, box.checked));
    return h("label", { class: `sl-exam-tick-cell${rule}` }, box);
  }

  chip(item, label) {
    if (this.all.length === 0 || !carries(item) || this.columns) return null;
    const chip = h(
      "button",
      { type: "button", class: "sl-exam-tick-chip", "data-chip": String(item.id), "data-focus": `tick-chip-${item.id}`, "aria-haspopup": "true", "aria-expanded": "false", "aria-label": this.chipName(item, label), "data-label": label },
      this.chipText(item)
    );
    chip.addEventListener("click", () => {
      if (this.open?.open && this.open.item === item.id) return this.open.close();
      const content = competenceBoxes({
        competences: this.all,
        legend: t("exam.competences.of", { item: label }),
        focusKey: `tick-chip-${item.id}`,
        state: (competence) => ({ checked: item.competences.includes(competence.id), locked: derivedOf(item).includes(competence.id), words: derivedOf(item).includes(competence.id) ? t("exam.competences.derived") : null }),
        change: (competence, checked) => this.change(item, competence, checked),
      });
      this.open = popover({ anchor: chip, host: chip.closest("li"), content, label: t("exam.competences.of", { item: label }), returnFocus: chip, leave: true, onClose: () => chip.setAttribute("aria-expanded", "false") });
      this.open.item = item.id;
      chip.setAttribute("aria-expanded", "true");
      focusField(content.querySelector("input:not(:disabled)"));
      return null;
    });
    return chip;
  }

  chipText(item) {
    return t("exam.competences.chip", { count: this.all.filter((competence) => hasIt(item, competence.id)).length });
  }

  chipName(item, label) {
    return t("exam.competences.chipOf", { text: this.chipText(item), item: label });
  }

  /** Ticks or unticks `competence` at `item` and wherever the same page stands; a refusal puts the boxes back. */
  change(item, competence, ticked) {
    const same = (each) => (item.kind === "page" ? each.kind === "page" && each.path === item.path : each.id === item.id);
    const set = (on) => {
      for (const each of this.items.filter(same)) each.competences = on ? [...new Set([...each.competences, competence.id])] : each.competences.filter((id) => id !== competence.id);
      this.settle();
    };
    set(ticked);
    this.waiting += 1;
    const body = { ...(item.kind === "page" ? { path: item.path } : { setupId: item.setupId }), competenceId: competence.id, ticked };
    const send = async () => {
      let answer = null;
      try {
        answer = await examApi(`/curricula/${this.view.data.id}/ticks`, { method: "PUT", body });
        clearRefusals();
      } catch (error) {
        set(!ticked);
        refusalNotice(refusal(error));
      }
      this.waiting -= 1;
      // Settled once nothing is on its way any more, so an answer never undoes a later tick.
      if (answer && this.waiting === 0) this.take(answer);
    };
    this.queue = this.queue.then(send);
    countedAsSaving(this.queue);
  }

  /** The ticks as the server answered them, put into the page's data. */
  take(answer) {
    const now = new Map(answer.blocks.flatMap((block) => block.items).map((item) => [item.id, item]));
    for (const item of this.items) {
      const stored = now.get(item.id);
      if (!stored || !carries(item)) continue;
      item.competences = stored.competences ?? [];
      if (stored.derivedCompetences) item.derivedCompetences = stored.derivedCompetences;
    }
    this.settle();
  }

  /** Brings every box, count, chip and mark on the page to the data, without drawing the page anew. */
  settle() {
    const root = this.view.root;
    const items = new Map(this.items.map((item) => [String(item.id), item]));
    for (const row of root.querySelectorAll(".sl-exam-ticks[data-ticks]")) {
      const item = items.get(row.dataset.ticks);
      if (!item) continue;
      this.all.forEach((competence, index) => {
        const old = row.children[index]?.querySelector(".sl-exam-tick");
        if (!old) return;
        if (old.classList.contains("is-derived") === derivedOf(item).includes(competence.id)) {
          if (old.matches("input")) old.checked = item.competences.includes(competence.id);
          return;
        }
        // A tick became derived or a teacher's own again: another shape in its place, the focus kept.
        const cell = this.box(item, competence, old.dataset.label, this.rule(index));
        const next = cell.querySelector(".sl-exam-tick");
        next.tabIndex = old.tabIndex;
        const focused = old === document.activeElement;
        row.children[index].replaceWith(cell);
        if (focused) next.focus({ preventScroll: true });
      });
    }
    for (const block of this.view.data.blocks) {
      const counts = root.querySelector(`[data-counts="${block.id}"]`);
      if (counts) this.all.forEach((competence, index) => counts.children[index].replaceChildren(...this.count(block, competence)));
    }
    for (const chip of root.querySelectorAll("[data-chip]")) {
      const item = items.get(chip.dataset.chip);
      if (!item) continue;
      chip.textContent = this.chipText(item);
      chip.setAttribute("aria-label", this.chipName(item, chip.dataset.label));
    }
    for (const number of root.querySelectorAll(".sl-exam-ticks-number")) {
      const competence = this.all.find((each) => each.id === Number(number.dataset.competence));
      if (!competence) continue;
      number.querySelector(".sl-exam-ticks-ungraded").hidden = this.graded(competence);
    }
    this.settleTexts();
  }

  settleTexts() {
    this.view.root.querySelector(".sl-exam-competence-texts")?.replaceWith(competenceTexts(this.all, (competence) => this.ungradedWords(competence)));
  }

  // ------------------------------------------------------------- the keys

  /** The rows of boxes the reader sees, in the page's order. */
  rows() {
    return [...this.view.root.querySelectorAll(".sl-exam-ticks[data-ticks]")].filter((row) => row.getClientRects().length > 0).map((row) => [...row.querySelectorAll(".sl-exam-tick")]);
  }

  /** Makes `box`, else the one that was it, else the first the reader sees, the page's one stop among the boxes. */
  settleStop(box = null) {
    if (box) this.stop = box.dataset.tick;
    const boxes = this.rows().flat();
    const stop = boxes.find((each) => each.dataset.tick === this.stop) ?? boxes[0];
    for (const each of this.view.root.querySelectorAll('.sl-exam-tick[tabindex="0"]')) if (each !== stop) each.tabIndex = -1;
    if (stop) stop.tabIndex = 0;
  }

  keys(event) {
    const box = event.target instanceof Element ? event.target.closest(".sl-exam-tick") : null;
    if (!box || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      if (event.key === " " && box.classList.contains("is-derived")) {
        event.preventDefault();
        announce(t("exam.competences.derivedHint"));
      }
      return;
    }
    event.preventDefault();
    const rows = this.rows();
    const row = rows.findIndex((each) => each.includes(box));
    const column = rows[row]?.indexOf(box) ?? -1;
    if (column < 0) return;
    const next = {
      ArrowUp: rows[row - 1]?.[column],
      ArrowDown: rows[row + 1]?.[column],
      ArrowLeft: rows[row][column - 1],
      ArrowRight: rows[row][column + 1],
      Home: rows[row][0],
      End: rows[row].at(-1),
    }[event.key];
    next?.focus();
    next?.scrollIntoView({ block: "nearest" });
  }
}

// ----------------------------------------------------- the curriculum's section

/** The curriculum's section that lists its competences and changes them, over the page `view`. */
export class CompetenceList {
  constructor(view) {
    this.view = view;
  }

  get foldKey() {
    return `sl-exam-competences-folded-${this.view.data.id}`;
  }

  get folded() {
    try {
      return window.localStorage.getItem(this.foldKey) === "1";
    } catch {
      return this.foldedNow === true;
    }
  }

  set folded(on) {
    this.foldedNow = on;
    try {
      if (on) window.localStorage.setItem(this.foldKey, "1");
      else window.localStorage.removeItem(this.foldKey);
    } catch {
      // Not remembered; it still folds now.
    }
  }

  section() {
    const { view } = this;
    const all = view.data.competences ?? [];
    const folded = all.length > 0 && this.folded;
    const contents = "sl-exam-competences-contents";
    const toggle = h(
      "button",
      {
        type: "button",
        class: "sl-exam-icon-button sl-exam-block-fold",
        "data-focus": "fold-competences",
        "aria-expanded": folded ? "false" : "true",
        "aria-controls": contents,
        "aria-label": t("exam.curriculum.blockContents", { title: t("exam.competences.heading") }),
        title: folded ? t("exam.curriculum.unfold") : t("exam.curriculum.fold"),
        onClick: () => {
          this.folded = !folded;
          view.take(view.data, "fold-competences");
        },
      },
      icon(folded ? "chevron-right" : "chevron-down")
    );
    return h(
      "section",
      { class: "sl-exam-competences" },
      h("div", { class: "sl-exam-competences-head" }, all.length > 0 ? toggle : null, h("h2", {}, all.length > 0 ? t("exam.competences.headingCount", { count: all.length }) : t("exam.competences.heading"))),
      h(
        "div",
        { id: contents, hidden: folded },
        all.length === 0 ? h("p", { class: "sl-exam-competences-empty" }, t("exam.competences.empty")) : h("ol", { class: "sl-exam-competence-list" }, all.map((competence, index) => this.row(competence, index, all))),
        h("div", { class: "sl-exam-block-add" }, this.addRow())
      )
    );
  }

  row(competence, index, all) {
    const { view } = this;
    const name = competenceName(competence);
    const url = `/competences/${competence.id}`;
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle", "data-focus": `competence-${competence.id}`, "data-competence-handle": String(competence.id), "aria-label": t("exam.curriculum.itemHandle", { label: name }), title: t("exam.curriculum.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const position = index + (event.key === "ArrowUp" ? -1 : 1);
      if (position < 0 || position >= all.length) return announce(t("exam.curriculum.cannotMove", { label: competence.name }));
      view.change(`${url}/move`, "PUT", { position }, { focusKey: `competence-${competence.id}`, told: () => t("exam.competences.movedTo", { name: competence.name, position: position + 1, count: all.length }) });
    });
    const title = quietText({
      value: competence.name,
      focusKey: `competence-name-${competence.id}`,
      open: view.open,
      brick: false,
      commit: "leave",
      name: t("exam.competences.nameNamed", { name: competence.name }),
      field: () => h("input", { type: "text", maxlength: "80", value: competence.name, class: "sl-exam-competence-name-field", "data-focus": `competence-name-${competence.id}`, "aria-label": t("exam.competences.nameOf", { name: competence.name }) }),
      onCommit: async (value) => {
        try {
          const answer = await countedAsSaving(examApi(url, { method: "PATCH", body: { name: value } }));
          // Drawn anew once the field has closed, so every number and box carries the new name.
          setTimeout(() => view.take(answer));
          return null;
        } catch (error) {
          return refusal(error);
        }
      },
    });
    const semester = h(
      "select",
      { class: "sl-exam-competence-semester", "data-focus": `competence-semester-${competence.id}`, "aria-label": t("exam.competences.semesterOf", { name: competence.name }) },
      [1, 2, null].map((each) => h("option", { value: String(each ?? ""), selected: each === competence.semester }, semesterName(each)))
    );
    semester.addEventListener("change", async () => {
      const answer = await view.change(url, "PATCH", { semester: semester.value === "" ? null : Number(semester.value) }, { focusKey: `competence-semester-${competence.id}` });
      if (!answer) semester.value = String(competence.semester ?? "");
    });
    const describe = h(
      "button",
      { type: "button", class: "sl-exam-action sl-exam-quiet-action sl-exam-competence-describe", "data-focus": `competence-text-${competence.id}`, "aria-haspopup": "true", "aria-label": t("exam.competences.descriptionOf", { name: competence.name }), onClick: () => this.describe(competence, describe) },
      competence.description ? t("exam.competences.description") : t("exam.competences.addDescription")
    );
    const heir = all[index + 1] ?? all[index - 1] ?? null;
    const label = t("exam.curriculum.removeItem", { label: name });
    const remove = h(
      "button",
      {
        type: "button",
        class: "sl-exam-icon-button sl-exam-competence-remove",
        "data-focus": `competence-remove-${competence.id}`,
        "aria-label": label,
        title: label,
        onClick: () => view.change(url, "DELETE", undefined, { focusKey: heir ? `competence-${heir.id}` : "new-competence", undoText: (answer) => t("exam.competences.removed", { name: competence.name, count: answer.ticks }) }),
      },
      icon("x")
    );
    return h(
      "li",
      { class: "sl-exam-competence is-movable", "data-competence-row": String(competence.id) },
      handle,
      h("span", { class: "sl-exam-competence-number", "aria-hidden": "true" }, String(competence.number)),
      withTip(h("span", { class: "sl-exam-competence-name" }, describedName(title, competence)), competenceTip(competence, () => view.ticks.ungradedWords(competence))),
      semester,
      h("span", { class: "sl-exam-competence-describe-holder" }, describe),
      remove
    );
  }

  /** The description in its field at the row, saved as it changes. */
  describe(competence, anchor) {
    const { view } = this;
    if (this.open?.open && this.open.of === competence.id) return this.open.close();
    const field = h("textarea", { rows: "4", maxlength: "1000", class: "sl-exam-competence-text", "aria-label": t("exam.competences.descriptionOf", { name: competence.name }) }, competence.description);
    let latest = null;
    const drawn = () => {
      if (latest && !this.open?.open) view.take(latest);
    };
    saveOnChange(field, {
      save: (value) => examApi(`/competences/${competence.id}`, { method: "PATCH", body: { description: value } }),
      onSaved: (answer) => {
        latest = answer;
        setTimeout(drawn);
      },
    });
    hideTip();
    this.open = popover({ anchor, content: field, label: t("exam.competences.descriptionOf", { name: competence.name }), returnFocus: anchor, class: "sl-exam-competence-popover", leave: true, onClose: () => setTimeout(drawn) });
    this.open.of = competence.id;
    focusField(field);
    return null;
  }

  /** The quiet row at the list's foot; a refused name is told beside its field, which keeps it. */
  addRow() {
    const { view } = this;
    return view.footField({
      fieldKey: "new-competence-field",
      buttonKey: "new-competence",
      label: t("exam.competences.newName"),
      buttonLabel: t("exam.competences.add"),
      buttonName: t("exam.competences.add"),
      maxlength: 80,
      store: async (name, focusKey, field) => {
        const form = field.closest("form");
        form.querySelector(".sl-exam-field-message")?.remove();
        field.removeAttribute("aria-invalid");
        try {
          const answer = await countedAsSaving(examApi(`/curricula/${view.data.id}/competences`, { method: "POST", body: { name } }));
          clearRefusals();
          field.value = "";
          field.countUnsent?.();
          view.take(answer, focusKey ?? undefined);
        } catch (error) {
          view.open.add("new-competence-field");
          field.setAttribute("aria-invalid", "true");
          form.append(h("span", { class: "sl-exam-field-message", role: "alert" }, refusal(error)));
        }
      },
    });
  }
}

/** The name's holder, its button described by the competence's text. */
function describedName(holder, competence) {
  holder.querySelector("button")?.setAttribute("aria-describedby", textId(competence.id));
  return holder;
}

// --------------------------------------------------- who is missing what

/** "1 Explain, 2 Design": the competences of `ids` by number and name, in the curriculum's order. */
export const namesOf = (competences, ids) => competences.filter((competence) => ids.includes(competence.id)).map(competenceName).join(", ");

/** What a column assesses, as ids: from the curriculum and its own. */
export const assessedIds = (column) => [...new Set([...(column.competences?.inherited ?? []), ...(column.competences?.own ?? [])])];

/**
 * The mark at a student who misses an assessment (`gradebook-sheet`): a sign
 * with the number of competences, which name themselves on mouse-over and
 * focus. `show(ids)` brings it to what the server answers; hidden for none.
 */
export function missingMark(competences) {
  let missing = [];
  const count = h("span", { "aria-hidden": "true" });
  const mark = withTip(h("button", { type: "button", class: "sl-exam-missing-mark", "data-sl-reads": "", hidden: true }, icon("triangle-alert"), count), () => [
    h("strong", {}, t("exam.competences.missingSentence")),
    h("ul", {}, competences.filter((competence) => missing.includes(competence.id)).map((competence) => h("li", {}, competenceName(competence)))),
  ]);
  mark.show = (ids = []) => {
    missing = ids;
    mark.hidden = ids.length === 0;
    count.textContent = String(ids.length);
    mark.setAttribute("aria-label", t("exam.competences.missingCount", { count: ids.length, names: namesOf(competences, ids) }));
  };
  return mark;
}

/** The line that says how many competences the course has not assessed yet and names them on demand; `show(ids)` as above. */
export function notAssessedLine(competences) {
  const text = h("span", {});
  const list = h("ul", { class: "sl-exam-not-assessed-list", hidden: true });
  const toggle = h(
    "button",
    {
      type: "button",
      class: "sl-exam-not-assessed-toggle",
      "aria-expanded": "false",
      "data-sl-reads": "",
      onClick: () => {
        list.hidden = !list.hidden;
        toggle.setAttribute("aria-expanded", String(!list.hidden));
      },
    },
    text
  );
  const line = h("div", { class: "sl-exam-not-assessed", hidden: true }, toggle, list);
  line.show = (ids = []) => {
    line.hidden = ids.length === 0;
    text.textContent = t("exam.competences.notAssessed", { count: ids.length });
    list.replaceChildren(...competences.filter((competence) => ids.includes(competence.id)).map((competence) => h("li", {}, competenceName(competence))));
  };
  return line;
}

/** A student's competences on their record, for teachers: each with its state in words (`gradebook-sheet`). */
export function recordSection(competences) {
  const missing = competences.filter((competence) => competence.state === "missing").map((competence) => competence.id);
  const state = (competence) =>
    competence.state === "assessed"
      ? h("td", {}, t("exam.competences.stateAssessed", { columns: competence.columns.join(", ") }))
      : competence.state === "missing"
        ? h("td", { class: "sl-exam-competence-missing" }, icon("triangle-alert"), " ", h("strong", {}, t("exam.competences.stateMissing")), " ", t("exam.competences.stateMissingIn", { columns: competence.columns.join(", ") }))
        : h("td", { class: "sl-exam-quiet" }, t("exam.competences.stateOpen"));
  return h(
    "section",
    { class: "sl-exam-record-competences" },
    h("h2", {}, t("exam.competences.heading")),
    h("p", {}, missing.length > 0 ? `${t("exam.competences.missingSentence")} ${namesOf(competences, missing)}.` : t("exam.competences.missingNone")),
    h(
      "table",
      { class: "sl-exam-table" },
      h(
        "tbody",
        {},
        competences.map((competence) =>
          h("tr", { "data-competence-state": competence.state }, h("th", { scope: "row" }, competenceName(competence), competence.description ? h("span", { class: "sl-exam-record-competence-text" }, competence.description) : null), state(competence))
        )
      )
    )
  );
}
