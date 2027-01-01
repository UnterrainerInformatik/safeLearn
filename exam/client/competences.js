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
 *
 * Above the competences stand the curriculum's legal competences
 * (legal-competences design L7): the regulation's sentences, a reference
 * only. Wherever competences are listed they stand under theirs, and a
 * competence is shown by the `label` the server computed, never by one built
 * here. A curriculum without legal competences shows the flat list.
 */

import { announce, clearRefusals, countedAsSaving, examApi, focusField, h, popover, refusal, refusalNotice, saveOnChange, t } from "./frame.js";
import { quietText } from "./brick-keys.js";
import { icon } from "./icons.js";

/** A tick column's width in pixels, the control's height of the module, and the gap before the first. */
const COLUMN = 32;
const GAP = 8;
/** What a brick keeps beside the columns, so its title stays readable; below it the chips stand in for them (D6). */
const BRICK = 320;
/** How many hues the lanes of the columns take in turn (`--sl-exam-lane-1` to `-6`, competence-lane-colours D1). */
const LANES = 6;
/** How long the description stays after the pointer left, so it can be moved onto it. */
const LEAVE_MS = 120;

export const semesterName = (semester) => (semester === 1 ? t("exam.curriculum.semester1") : semester === 2 ? t("exam.curriculum.semester2") : t("exam.competences.year"));
/** `1.2 Design`: how a competence is named wherever its label alone would not tell. */
export const competenceName = (competence) => t("exam.competences.named", { number: competence.label ?? competence.number, name: competence.name });
/** `1 Develop distributed systems`: a legal competence by its number and name. */
export const legalName = (legal) => t("exam.competences.named", { number: legal.number, name: legal.name });

/**
 * A competence's name for assistive technology: the label of one without a
 * legal competence carries a dash in place of one (`4.–.1`), which is said in
 * words; its grade is told with its description.
 */
export const spokenName = (competence) =>
  competence.legalId === null && /–/.test(competence.label ?? "") ? t("exam.legalCompetences.unlinkedNamed", { place: competence.label.split("–.").pop(), name: competence.name }) : competenceName(competence);

/** Gives each competence its legal competence as `legal`, or null; answers the competences. */
export function withLegal(competences = [], legalCompetences = []) {
  const known = new Map(legalCompetences.map((legal) => [legal.id, legal]));
  for (const competence of competences) competence.legal = known.get(competence.legalId) ?? null;
  return competences;
}

/**
 * The hue of a competence's lane, 1 to 6, by the place of its legal competence
 * among `legalCompetences`; 0 without one, which stands on the plain page
 * (competence-lane-colours D1, D4).
 */
export function laneOf(competence, legalCompetences = []) {
  const place = legalCompetences.findIndex((legal) => legal.id === competence.legalId);
  return place < 0 ? 0 : (place % LANES) + 1;
}

/** What heads the competences of a legal competence, or those without one. */
const groupName = (legal) => (legal ? legalName(legal) : t("exam.legalCompetences.without"));

/**
 * `competences`, which come in the curriculum's order, as the runs they form:
 * `[{ legal, competences }]`, `legal` null for those without a legal
 * competence. Null when none of them has one: then they are a flat list.
 */
export function groupsOf(competences) {
  if (!competences.some((competence) => competence.legal)) return null;
  const groups = [];
  for (const competence of competences) {
    if (groups.at(-1)?.legal !== competence.legal) groups.push({ legal: competence.legal, competences: [] });
    groups.at(-1).competences.push(competence);
  }
  return groups;
}

/** The competences of `ids` as a list under their legal competences, or a plain one; `more(group)` may add words to a group's heading. */
export function groupedList(competences, ids, more = () => null, after = () => null) {
  const named = competences.filter((competence) => ids.includes(competence.id));
  const items = (list) =>
    h(
      "ul",
      {},
      list.map((competence) => {
        const words = after(competence);
        return h("li", {}, competenceName(competence), words ? h("span", { class: "sl-exam-quiet" }, ` – ${words}`) : null);
      })
    );
  const groups = groupsOf(named);
  if (!groups) return [items(named)];
  return groups.flatMap((group) => {
    const words = more(group);
    return [h("p", { class: "sl-exam-competence-group-name" }, groupName(group.legal), words ? h("span", { class: "sl-exam-quiet" }, ` – ${words}`) : null), items(group.competences)];
  });
}

/**
 * How far a legal competence is covered, in words (`competences`): all, some
 * or none of its competences assessed, or it has none; with `earlier`, how
 * many of those count because the course did them earlier (course-done-earlier D6),
 * and with `earlierYear`, how many count by a result of an earlier school year (`line-takeover`).
 */
export const coverageWords = (state, earlier = 0, earlierYear = 0) => {
  const words =
    state === "all"
      ? t("exam.legalCompetences.coverage.all")
      : state === "some"
        ? t("exam.legalCompetences.coverage.some")
        : state === "none"
          ? t("exam.legalCompetences.coverage.none")
          : t("exam.legalCompetences.coverage.empty");
  return [words, earlier > 0 ? t("exam.legalCompetences.coverage.earlier", { count: earlier }) : null, earlierYear > 0 ? t("exam.legalCompetences.coverage.earlierYear", { count: earlierYear }) : null].filter(Boolean).join(", ");
};

/** "2026/27, 4CHIF": where an earlier school year assessed a competence (`competences`, assessed earlier). Never a value of that result. */
export const earlierWhere = (where) => (where ? t("exam.competences.earlierWhere", { year: where.year, class: String(where.class ?? "").toUpperCase() }) : "");

/** "Grade 4" (`curriculum-grades`). */
export const gradeName = (grade) => t("exam.grades.grade", { grade });

/** "brought forward" or "later", for `forward` and `back`. */
export const shiftWord = (shift) => (shift === "forward" ? t("exam.grades.forward") : t("exam.grades.back"));

/** "brought forward from grade 5", or that it is taught later than in the grade the regulation names. */
export const shiftFrom = (shift, grade) => (shift === "forward" ? t("exam.grades.forwardFrom", { grade }) : t("exam.grades.backFrom", { grade }));

/** Where a competence is taught, in words: its grade, and that it is brought forward or taught later than the regulation names it; null before grades. */
export const taughtWords = (competence) => {
  if (!competence.taughtGrade) return null;
  const taught = t("exam.grades.taughtIn", { grade: competence.taughtGrade });
  return competence.shift ? `${taught}, ${shiftFrom(competence.shift, competence.requiredGrade)}` : taught;
};

/** Where a legal competence stands: the regulation's grade, and the grade the school teaches it in when that is another place. */
const legalPlace = (legal) =>
  [legal.grade ? t("exam.grades.requiredIn", { grade: legal.grade }) : null, legal.taughtGrade ? t("exam.grades.taughtInSemester", { grade: legal.taughtGrade, semester: semesterName(legal.taughtSemester) }) : null].filter(Boolean).join(", ");

/** The id of the text that describes a competence to assistive technology (`competenceTexts`). */
/** The ids of the hidden descriptions `competenceTexts` draws, for `aria-describedby`. */
export const textId = (id) => `sl-exam-competence-text-${id}`;
export const legalTextId = (id) => `sl-exam-legal-text-${id}`;

/** What describes a competence in words alone: its semester, its text, and what more there is to say. */
const describedWords = (competence, more = null) =>
  [`${semesterName(competence.semester)}.`, taughtWords(competence) ? `${taughtWords(competence)}.` : null, competence.legal ? `${t("exam.legalCompetences.of", { name: legalName(competence.legal) })}.` : null, competence.description, more].filter(Boolean).join(" ");

/** A legal competence in words alone: its semester, the regulation's sentence, its subject matter and its source. */
const legalWords = (legal) =>
  [
    `${semesterName(legal.semester)}.`,
    legalPlace(legal) ? `${legalPlace(legal)}.` : null,
    legal.description,
    legal.subjectMatter ? `${t("exam.legalCompetences.subjectMatter")}: ${legal.subjectMatter}` : null,
    legal.source ? `${t("exam.legalCompetences.source")}: ${legal.source}` : null,
  ]
    .filter(Boolean)
    .join(" ");

/** The descriptions as hidden text, for `aria-describedby`; the visible one is drawn on demand. */
export function competenceTexts(competences, extra = () => null, legalCompetences = []) {
  return h(
    "div",
    { class: "sl-exam-competence-texts", hidden: true },
    competences.map((each) => h("p", { id: textId(each.id) }, describedWords(each, extra(each)))),
    legalCompetences.map((each) => h("p", { id: legalTextId(each.id) }, legalWords(each)))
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

/** The sign of what a competence lacks: a circle for learning content, a triangle for graded work, so shape tells them apart beside colour. */
const gapIcon = (kind) => icon(kind === "content" ? "circle-alert" : "triangle-alert");

/** A competence's description as a tip: its name, its semester, its legal competence, its text and, with `gaps`, each sign of what is missing with its words (`CompetenceTicks.gaps`). */
export const competenceTip = (competence, gaps = () => []) => () => {
  return [
    h("strong", {}, competenceName(competence)),
    h("span", { class: "sl-exam-tip-quiet" }, semesterName(competence.semester)),
    taughtWords(competence) ? h("span", { class: "sl-exam-tip-quiet sl-exam-tip-grade" }, taughtWords(competence)) : null,
    competence.legal ? h("span", { class: "sl-exam-tip-quiet" }, t("exam.legalCompetences.of", { name: legalName(competence.legal) })) : null,
    competence.description ? h("p", {}, competence.description) : null,
    ...gaps().map((gap) => h("p", { class: "sl-exam-tip-more", "data-gap": gap.kind }, gapIcon(gap.kind), " ", gap.words)),
  ];
};

/** A legal competence as a tip: its name and semester, the regulation's sentence, its subject matter and its source; an empty text is left out. */
export const legalTip = (legal) => () => [
  h("strong", {}, legalName(legal)),
  h("span", { class: "sl-exam-tip-quiet" }, semesterName(legal.semester)),
  legalPlace(legal) ? h("span", { class: "sl-exam-tip-quiet sl-exam-tip-grade" }, legalPlace(legal)) : null,
  legal.description ? h("p", {}, legal.description) : null,
  legal.subjectMatter ? h("p", {}, h("span", { class: "sl-exam-tip-term" }, `${t("exam.legalCompetences.subjectMatter")}: `), legal.subjectMatter) : null,
  legal.source ? h("p", { class: "sl-exam-tip-source" }, legal.source) : null,
];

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
  // Nothing opens under a pressed button: a description would lie on the place a dragged row is carried to.
  const anchor = event.pointerType === "touch" || event.buttons !== 0 ? null : tipAnchor(event.target);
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
 * dialog, an exam cell's popover and a brick's chip, under the names of their
 * legal competences where there are any. `state(competence)`
 * answers `{ checked, locked, words }`: a locked one is shown ticked and
 * cannot be changed, `words` say why. `change(competence, checked, box)` is
 * told of a change. With `lane(competence)`, the name of each legal competence
 * carries a swatch of its lane's hue (competence-lane-colours D5).
 */
export function competenceBoxes({ competences, state, change = () => {}, legend, disabled = false, focusKey = null, lane = null }) {
  boxGroups += 1;
  const group = `sl-exam-competence-boxes-${boxGroups}`;
  const groups = groupsOf(competences);
  const swatch = (group) => (lane && group.legal ? h("span", { class: "sl-exam-lane-swatch", "data-lane": String(lane(group.competences[0])) }) : null);
  const one = (competence) => {
    const { checked, locked = false, words = null } = state(competence);
    const id = `${group}-${competence.id}`;
    const box = h("input", { type: "checkbox", value: String(competence.id), checked: checked || locked, disabled: disabled || locked, "aria-describedby": id, "data-locked": locked ? "" : null, "data-focus": focusKey ? `${focusKey}-${competence.id}` : null });
    if (!locked) box.addEventListener("change", () => change(competence, box.checked, box));
    return [
      withTip(h("label", {}, box, " ", h("span", {}, competenceName(competence), words ? h("span", { class: "sl-exam-quiet" }, ` ${words}`) : null)), competenceTip(competence)),
      h("span", { id, hidden: true }, describedWords(competence)),
    ];
  };
  return h(
    "fieldset",
    { class: "sl-exam-competence-boxes" },
    h("legend", {}, legend),
    // Under the names of their legal competences, where the curriculum holds any; a legal competence has no box.
    groups ? groups.map((each) => h("div", { class: "sl-exam-competence-boxes-group", role: "group", "aria-label": groupName(each.legal) }, h("span", { class: "sl-exam-competence-boxes-heading", "aria-hidden": "true" }, swatch(each), groupName(each.legal)), each.competences.map(one))) : competences.map(one)
  );
}

/** Counts the groups of boxes drawn, for ids of their own. */
let boxGroups = 0;

// ------------------------------------------------------ the boxes at the bricks

/** Whether the columns fit beside bricks in `width` pixels (D6): computed, so many competences switch to the chips on a wide window too. */
export const columnsFit = (width, count, column = COLUMN) => width >= BRICK + GAP + count * column;
/** What a label keeps free on both sides of its column together. */
const LABEL_ROOM = 6;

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
    /** A column's width in pixels: the control's, or what the widest label needs (legal-competences L7). */
    this.column = COLUMN;
  }

  get all() {
    return this.view.data.competences ?? [];
  }

  get legal() {
    return this.view.data.legalCompetences ?? [];
  }

  get items() {
    return this.view.data.blocks.flatMap((block) => block.items);
  }

  /** Follows the width of the page: the columns beside the bricks, or the chips. */
  watch(root) {
    new ResizeObserver(() => {
      if (this.fit()) this.view.redraw();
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

  /**
   * Fixes a column's width and whether the columns fit, for the labels and
   * the width the page has now; answers whether either changed. Before every
   * drawing too, since a label such as `10.1` arrives without a resize.
   */
  fit() {
    // A page that shows the boxes in its sheet at the side has the chips at every width.
    if (this.view.sheetTicks) {
      const changed = this.columns;
      this.columns = false;
      return changed;
    }
    const width = this.view.root.querySelector(".sl-exam-blocks")?.clientWidth ?? 0;
    if (width === 0 || this.all.length === 0) return false;
    const column = this.measure();
    // A block's own edge and padding lie on both sides of its bricks.
    const columns = columnsFit(width - 26, this.all.length, column);
    if (columns === this.columns && column === this.column) return false;
    this.columns = columns;
    this.column = column;
    return true;
  }

  /**
   * The width every column gets, so the widest label is readable in full: a
   * label such as `12.2` needs more than the 32 pixels of a number. Measured
   * in the head's own type on the page, since it differs between browsers and
   * fonts, and once per set of labels.
   */
  measure() {
    const key = this.all.map((competence) => competence.label).join(" ");
    if (this.measured?.key === key) return this.measured.width;
    const labels = h("div", { class: "sl-exam-ticks" }, this.all.map((competence) => h("span", { class: "sl-exam-ticks-number sl-exam-ticks-probe" }, h("span", { class: "sl-exam-ticks-label" }, competence.label))));
    const probe = h("div", { class: `sl-exam-ticks-head sl-exam-ticks-measure${this.legal.length > 0 ? " has-labels" : ""}`, "aria-hidden": "true" }, labels);
    this.view.root.append(probe);
    const widest = Math.max(0, ...[...probe.querySelectorAll(".sl-exam-ticks-label")].map((label) => label.getBoundingClientRect().width));
    probe.remove();
    // Not on the page yet: nothing to measure, and nothing to remember.
    if (widest === 0) return COLUMN;
    this.measured = { key, width: Math.max(COLUMN, Math.ceil(widest) + LABEL_ROOM) };
    return this.measured.width;
  }

  /** Whether a rule stands before column `index`: where the legal competence changes, or the semester in a curriculum without any. */
  rule(index) {
    if (index === 0) return "";
    const by = this.legal.length > 0 ? "legalId" : "semester";
    return this.all[index][by] !== this.all[index - 1][by] ? " has-rule" : "";
  }

  /** The hue of a competence's lane, 1 to 6, or 0 on the plain page (competence-lane-colours D1). */
  lane(competence) {
    return laneOf(competence, this.legal);
  }

  /**
   * The ground of the columns as one image, a band per run of columns of one
   * hue, as wide as the columns together: a block and the head lay it under
   * their columns, so a lane runs through rows without boxes too (D3).
   * `none` where no competence has a legal competence (D4).
   */
  ground() {
    const lanes = this.all.map((competence) => this.lane(competence));
    if (!this.columns || lanes.every((lane) => lane === 0)) return "none";
    const bands = [];
    lanes.forEach((lane, index) => {
      if (bands.at(-1)?.lane === lane) bands.at(-1).end = index + 1;
      else bands.push({ lane, start: index, end: index + 1 });
    });
    // Each band from its first column's left edge to its last one's right edge, without a blend between two.
    const stops = bands.flatMap(({ lane, start, end }) => {
      const colour = lane === 0 ? "transparent" : `var(--sl-exam-lane-${lane})`;
      return [`${colour} ${start * this.column}px`, `${colour} ${end * this.column}px`];
    });
    return `linear-gradient(to right, ${stops.join(", ")})`;
  }

  /** Whether graded work of the curriculum carries the competence (`planned-assessments`): a test slide counts as graded work and stays learning content (slide-tests D3). */
  graded(competence) {
    return this.items.some((item) => (item.graded || item.testRequired === true) && hasIt(item, competence.id));
  }

  /** Whether learning content of the curriculum carries the competence: a page that is no graded work. */
  taught(competence) {
    return this.items.some((item) => item.kind === "page" && !item.graded && hasIt(item, competence.id));
  }

  /** What the competence lacks, the graver first, as `{ kind, words }`: learning content (`content`), graded work (`graded`). */
  gaps(competence) {
    return [
      this.taught(competence) ? null : { kind: "content", words: t("exam.competences.untaught") },
      this.graded(competence) ? null : { kind: "graded", words: t("exam.competences.ungraded") },
    ].filter(Boolean);
  }

  /** The gaps in words, for assistive technology; null without any. */
  gapWords(competence) {
    return this.gaps(competence).map((gap) => gap.words).join(" ") || null;
  }

  /** Shows the graver gap's sign under a column's label: one sign, the tip names every gap. */
  drawGap(sign, competence) {
    const kind = this.gaps(competence)[0]?.kind ?? null;
    if (sign.childElementCount > 0 && sign.dataset.gap === (kind ?? "")) return sign;
    sign.hidden = kind === null;
    sign.dataset.gap = kind ?? "";
    sign.replaceChildren(gapIcon(kind));
    return sign;
  }

  /** The one head of the columns, in view while the page scrolls; null without columns. */
  head() {
    if (this.all.length === 0 || !this.columns) return null;
    const head = h(
      "div",
      { class: `sl-exam-ticks-head${this.legal.length > 0 ? " has-labels" : ""}`, role: "group", "aria-label": t("exam.competences.heading") },
      h("span", { class: "sl-exam-ticks-head-words", "aria-hidden": "true" }, t("exam.competences.heading")),
      h(
        "div",
        { class: "sl-exam-ticks" },
        this.all.map((competence, index) =>
          withTip(h(
            "button",
            { type: "button", class: `sl-exam-ticks-number${this.rule(index)}`, tabindex: index === 0 ? "0" : "-1", "data-focus": `tick-head-${competence.id}`, "aria-label": spokenName(competence), "data-competence": String(competence.id), "aria-describedby": textId(competence.id) },
            h("span", { class: "sl-exam-ticks-label" }, competence.label),
            this.otherGrade(competence),
            this.drawGap(h("span", { class: "sl-exam-ticks-gap" }), competence)
          ), competenceTip(competence, () => this.gaps(competence)))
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

  /** On the page of one grade, the mark of a column whose competence is taught in another: the grade in short, its words in the tip and the description. */
  otherGrade(competence) {
    const here = this.view.data.grade ?? null;
    if (here === null || !competence.taughtGrade || competence.taughtGrade === here) return null;
    return h("span", { class: "sl-exam-ticks-grade", title: t("exam.grades.taughtIn", { grade: competence.taughtGrade }) }, t("exam.grades.short", { grade: competence.taughtGrade }));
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
    return [h("span", { "aria-hidden": "true" }, String(count)), h("span", { class: "sl-exam-visually-hidden" }, t("exam.competences.countOf", { competence: spokenName(competence), count }))];
  }

  /** What stands at an item: its row of boxes, or the chip where the columns do not fit; null for a text and a divider. */
  row(item, label) {
    if (this.all.length === 0 || !carries(item) || !this.columns) return null;
    // The width at the row itself: a dragged brick's copy lies outside the page and its variables.
    return h("div", { class: "sl-exam-ticks", "data-ticks": String(item.id), style: `--sl-exam-tick-column: ${this.column}px` }, this.all.map((competence, index) => this.box(item, competence, label, this.rule(index))));
  }

  box(item, competence, label, rule = "") {
    const key = `${item.id}-${competence.id}`;
    const derived = derivedOf(item).includes(competence.id);
    const name = derived ? t("exam.competences.boxDerived", { competence: spokenName(competence), item: label }) : t("exam.competences.box", { competence: spokenName(competence), item: label });
    const shared = { "data-tick": key, "data-label": label, "data-focus": `tick-${key}`, tabindex: "-1", "aria-label": name };
    if (derived) {
      return h("span", { class: `sl-exam-tick-cell${rule}` }, h("span", { ...shared, class: "sl-exam-tick is-derived", role: "checkbox", "aria-checked": "true", "aria-disabled": "true", title: t("exam.competences.derivedHint") }));
    }
    // Only a competence one of the item's blocks covers can be ticked, and only by who may change the line shown.
    const offered = !item.coverable || item.coverable.includes(competence.id) || item.competences.includes(competence.id);
    const box = h("input", { ...shared, type: "checkbox", class: "sl-exam-tick", checked: item.competences.includes(competence.id), disabled: !this.may || !offered, title: offered ? null : t("exam.competences.notCovered") });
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
    // In a sheet at the side: the chip chooses its item, and the sheet holds the boxes.
    if (this.view.sheetTicks) {
      chip.removeAttribute("aria-haspopup");
      chip.removeAttribute("aria-expanded");
      chip.setAttribute("aria-pressed", String(this.view.chosenItem === item.id));
      chip.addEventListener("click", () => this.view.chooseItem(this.view.chosenItem === item.id ? null : item.id));
      return chip;
    }
    chip.addEventListener("click", () => {
      if (this.open?.open && this.open.item === item.id) return this.open.close();
      const content = competenceBoxes({
        competences: this.offered(item),
        disabled: !this.may,
        legend: t("exam.competences.of", { item: label }),
        focusKey: `tick-chip-${item.id}`,
        lane: (competence) => this.lane(competence),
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
    // Beside a sheet the chip names what is ticked: `4.1.1 4.2.2`, the first three and how many more beyond four (`4.1.1 4.1.2 4.2.1 +9`), and the number alone while nothing is.
    const ticked = this.view.sheetTicks ? this.all.filter((competence) => hasIt(item, competence.id)) : [];
    if (ticked.length > 0 && ticked.every((competence) => competence.label)) {
      const labels = ticked.map((competence) => competence.label);
      return labels.length <= 4 ? labels.join(" ") : `${labels.slice(0, 3).join(" ")} +${labels.length - 3}`;
    }
    return t("exam.competences.chip", { count: this.all.filter((competence) => hasIt(item, competence.id)).length });
  }

  chipName(item, label) {
    return t("exam.competences.chipOf", { text: t("exam.competences.chip", { count: this.all.filter((competence) => hasIt(item, competence.id)).length }), item: label });
  }

  /** Whether the session may change the ticks: those of the line shown are whoever's may change that line. */
  get may() {
    return this.view.data.line?.may !== false;
  }

  /** The competences that can be ticked on `item`: those its blocks cover in the line shown (`curriculum-lines`), and what it carries. */
  offered(item) {
    const coverable = new Set(item.coverable ?? this.all.map((competence) => competence.id));
    return this.all.filter((competence) => coverable.has(competence.id) || hasIt(item, competence.id));
  }

  /** The boxes of `item` for a sheet at the side: what the chip's popover holds elsewhere. Only what its blocks cover, and not changeable for a session that may not change the line. */
  boxes(item, label) {
    return competenceBoxes({
      competences: this.offered(item),
      disabled: !this.may,
      legend: t("exam.competences.of", { item: label }),
      focusKey: `tick-chip-${item.id}`,
      lane: (competence) => this.lane(competence),
      state: (competence) => ({ checked: item.competences.includes(competence.id), locked: derivedOf(item).includes(competence.id), words: derivedOf(item).includes(competence.id) ? t("exam.competences.derived") : null }),
      change: (competence, checked) => this.change(item, competence, checked),
    });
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
      if (stored.coverable) item.coverable = stored.coverable;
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
      this.drawGap(number.querySelector(".sl-exam-ticks-gap"), competence);
    }
    this.settleTexts();
    // What the page says of its test slides follows every tick (slide-tests D10).
    this.view.settleSlides?.();
    this.view.settleSheet?.();
  }

  settleTexts() {
    this.view.root.querySelector(".sl-exam-competence-texts")?.replaceWith(competenceTexts(this.all, (competence) => this.gapWords(competence), this.legal));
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

/**
 * The curriculum's section that lists its legal competences and its
 * competences and changes them, over the page `view`. The legal competences
 * are the frame of the curriculum (`competences`): a session that may not
 * change it (`view.frame`) reads them as text. The competences are those of
 * the line the page shows (`curriculum-lines`): a session that may not change
 * that line (`view.data.line.may`) reads them as text, with no control that
 * adds, renames, places, moves or removes one.
 */
export class CompetenceList {
  constructor(view) {
    this.view = view;
  }

  /** Whether the session may change the frame; a page that does not say so may. */
  get frame() {
    return this.view.frame !== false;
  }

  /** Whether the session may change the competences of the line shown; without a line there is none to change. */
  get mayLine() {
    return this.view.data.line?.may === true;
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

  get all() {
    return this.view.data.competences ?? [];
  }

  get legal() {
    return this.view.data.legalCompetences ?? [];
  }

  /** The competences of a legal competence, or with null of those without one. */
  of(legal) {
    return this.all.filter((competence) => competence.legalId === (legal?.id ?? null));
  }

  /** The heading: the numbers of both levels, and of the legal competences nothing answers to. */
  heading() {
    const { all, legal } = this;
    if (legal.length === 0) return all.length > 0 ? t("exam.competences.headingCount", { count: all.length }) : t("exam.competences.heading");
    const gaps = legal.filter((each) => this.of(each).length === 0).length;
    const counts = [t("exam.legalCompetences.count", { count: legal.length }), t("exam.competences.chip", { count: all.length }), gaps > 0 ? t("exam.legalCompetences.gaps", { count: gaps }) : null];
    return t("exam.legalCompetences.heading", { counts: counts.filter(Boolean).join(", ") });
  }

  section() {
    const { view, all, legal } = this;
    const any = all.length + legal.length > 0;
    const folded = any && this.folded;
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
    const grades = this.grades();
    // Two levels where the curriculum holds legal competences, under the grade the regulation names; the flat list of competences otherwise.
    const flat = legal.length === 0 && grades.length <= 1 && view.data.grade !== undefined;
    const list = flat
      ? all.length > 0
        ? this.rows(null)
        : h("p", { class: "sl-exam-competences-empty" }, t("exam.competences.empty"))
      : grades.map((grade) => this.gradeGroup(grade, grades.length > 1 || view.data.grade === undefined));
    const foot = flat && (this.frame || this.mayLine) ? h("div", { class: "sl-exam-block-add sl-exam-competences-foot" }, this.mayLine ? this.addRow(null, this.newGrade) : null, this.frame ? this.addLegalRow(this.newGrade) : null) : null;
    return h(
      "section",
      { class: "sl-exam-competences" },
      h("div", { class: "sl-exam-competences-head" }, any ? toggle : null, h("h2", {}, this.heading())),
      h("div", { id: contents, hidden: folded }, list, foot, view.competencesFoot?.() ?? null)
    );
  }

  /** The grade of the page, or the one the first page adds to; without grades (an older answer) none. */
  get newGrade() {
    return this.view.data.grade ?? this.view.addGrade ?? null;
  }

  /** The grades the list is divided into: those the regulation names, those of competences without a legal competence, the page's own and those the page was asked to show. */
  grades() {
    const { view } = this;
    const grades = new Set([...this.legal.map((each) => each.grade), ...this.of(null).map((each) => each.taughtGrade), ...(view.shownGrades?.() ?? []), view.data.grade].filter((grade) => Number.isInteger(grade)));
    return [...grades].sort((a, b) => a - b);
  }

  /** One grade of the regulation: its legal competences with their competences, those without a legal competence taught in it, and the row that adds a legal competence to it. */
  gradeGroup(grade, named) {
    const { view } = this;
    const legal = this.legal.filter((each) => each.grade === grade);
    const unlinked = this.of(null).filter((each) => each.taughtGrade === grade);
    // On the page of a grade, another grade's legal competences are listed for the competences shown here; they are added on that grade's page or on the first page.
    const here = view.data.grade === undefined || view.data.grade === grade;
    const adds = this.frame && here;
    const addsOwn = this.mayLine && here;
    const href = view.gradeHref?.(grade) ?? null;
    return h(
      "section",
      { class: "sl-exam-grade-group", "data-grade": String(grade), "aria-label": t("exam.grades.regulationOf", { grade }) },
      named ? h("h3", { class: "sl-exam-grade-group-name" }, href && view.data.grade !== grade ? h("a", { href }, gradeName(grade)) : gradeName(grade), " ", h("span", { class: "sl-exam-quiet" }, t("exam.grades.byRegulation"))) : null,
      h(
        "ol",
        { class: "sl-exam-legal-list", "data-grade": String(grade) },
        legal.map((each, index) => this.group(each, index, legal)),
        unlinked.length > 0 ? this.unlinkedGroup(unlinked, grade, addsOwn) : null
      ),
      // A grade without a legal competence can begin with a competence of its own, as a curriculum without legal competences does.
      adds || addsOwn ? h("div", { class: "sl-exam-block-add sl-exam-competences-foot" }, addsOwn && legal.length === 0 && unlinked.length === 0 ? this.addRow(null, grade) : null, adds ? this.addLegalRow(grade) : null) : null
    );
  }

  /** The competences of one group as a list that takes dragged ones; `legal` null for those without a legal competence, of `grade` where the list is divided by grade. */
  rows(legal, grade = null) {
    const members = this.of(legal).filter((each) => legal !== null || grade === null || each.taughtGrade === grade);
    return h("ol", { class: "sl-exam-competence-list", "data-legal": String(legal?.id ?? "") }, members.map((competence, index) => this.row(competence, index, members)));
  }

  /** A field that names a grade from 1 to 9; `first` an entry before them, `{ value: "", label }`; `change(grade)` answers whether it was stored. */
  gradeField(value, { focusKey, name, first = null }, change) {
    const field = h(
      "select",
      { class: "sl-exam-competence-semester sl-exam-grade-field", "data-focus": focusKey, "aria-label": name },
      first ? h("option", { value: "", selected: value === null }, first) : null,
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map((grade) => h("option", { value: String(grade), selected: grade === value }, gradeName(grade)))
    );
    field.addEventListener("change", async () => {
      const answer = await change(field.value === "" ? null : Number(field.value));
      if (!answer) field.value = String(value ?? "");
    });
    return field;
  }

  /** A legal competence: its row, its competences below it, and the row that adds one to it. */
  group(legal, index, all = this.legal) {
    const { view } = this;
    const members = this.of(legal);
    const name = legalName(legal);
    // A legal competence nothing answers to yet: a sign and words, in place of the number of its competences.
    const count =
      members.length > 0
        ? h("span", { class: "sl-exam-legal-count" }, t("exam.competences.chip", { count: members.length }))
        : h("span", { class: "sl-exam-legal-count sl-exam-legal-gap" }, icon("triangle-alert"), " ", t("exam.legalCompetences.gap"));
    if (!this.frame) return this.groupRead(legal, members, count);
    const url = `/legal-competences/${legal.id}`;
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle", "data-focus": `legal-${legal.id}`, "data-legal-handle": String(legal.id), "aria-label": t("exam.curriculum.itemHandle", { label: name }), title: t("exam.curriculum.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const position = index + (event.key === "ArrowUp" ? -1 : 1);
      if (position < 0 || position >= all.length) return announce(t("exam.curriculum.cannotMove", { label: legal.name }));
      view.change(`${url}/move`, "PUT", { position }, { focusKey: `legal-${legal.id}`, told: () => t("exam.legalCompetences.movedTo", { name: legal.name, position: position + 1, count: all.length }) });
    });
    const title = quietText({
      value: legal.name,
      focusKey: `legal-name-${legal.id}`,
      open: view.open,
      brick: false,
      commit: "leave",
      name: t("exam.legalCompetences.nameNamed", { name: legal.name }),
      field: () => h("input", { type: "text", maxlength: "80", value: legal.name, class: "sl-exam-competence-name-field", "data-focus": `legal-name-${legal.id}`, "aria-label": t("exam.legalCompetences.nameOf", { name: legal.name }) }),
      onCommit: async (value) => {
        try {
          const answer = await countedAsSaving(examApi(url, { method: "PATCH", body: { name: value } }));
          setTimeout(() => view.take(answer));
          return null;
        } catch (error) {
          return refusal(error);
        }
      },
    });
    title.querySelector("button")?.setAttribute("aria-describedby", legalTextId(legal.id));
    const semester = semesterField(legal.semester, { focusKey: `legal-semester-${legal.id}`, name: t("exam.legalCompetences.semesterOf", { name: legal.name }) }, (value) => view.change(url, "PATCH", { semester: value }, { focusKey: `legal-semester-${legal.id}` }));
    const texts = h(
      "button",
      { type: "button", class: "sl-exam-action sl-exam-quiet-action sl-exam-competence-describe", "data-focus": `legal-text-${legal.id}`, "aria-haspopup": "true", "aria-label": t("exam.legalCompetences.textsOf", { name: legal.name }), onClick: () => this.legalTexts(legal, texts) },
      legal.description || legal.subjectMatter || legal.source ? t("exam.legalCompetences.texts") : t("exam.legalCompetences.addTexts")
    );
    // Where the regulation names it and where the school teaches it (`curriculum-grades`): the second pair says "as the regulation" until it is assigned.
    const places = legal.grade
      ? h(
          "span",
          { class: "sl-exam-legal-places" },
          this.gradeField(legal.grade, { focusKey: `legal-grade-${legal.id}`, name: t("exam.grades.regulationGradeOf", { name: legal.name }) }, (grade) => view.change(url, "PATCH", { grade }, { focusKey: `legal-grade-${legal.id}` })),
          semester,
          h("span", { class: "sl-exam-legal-taught" }, t("exam.grades.taught")),
          this.gradeField(legal.taughtGrade, { focusKey: `legal-taught-${legal.id}`, name: t("exam.grades.taughtGradeOf", { name: legal.name }), first: t("exam.grades.asRegulation") }, (taughtGrade) =>
            view.change(url, "PATCH", taughtGrade === null ? { taughtGrade: null } : { taughtGrade, taughtSemester: legal.taughtSemester ?? legal.semester }, { focusKey: `legal-taught-${legal.id}` })
          ),
          semesterField(legal.taughtGrade ? legal.taughtSemester : legal.semester, { focusKey: `legal-taught-semester-${legal.id}`, name: t("exam.grades.taughtSemesterOf", { name: legal.name }) }, (taughtSemester) =>
            view.change(url, "PATCH", { taughtGrade: legal.taughtGrade ?? legal.grade, taughtSemester }, { focusKey: `legal-taught-semester-${legal.id}` })
          ),
          legal.taughtGrade && legal.taughtGrade !== legal.grade ? h("span", { class: "sl-exam-shift" }, shiftWord(legal.taughtGrade < legal.grade ? "forward" : "back")) : null
        )
      : semester;
    const heir = all[index + 1] ?? all[index - 1] ?? null;
    const label = t("exam.curriculum.removeItem", { label: name });
    const remove = h(
      "button",
      {
        type: "button",
        class: "sl-exam-icon-button sl-exam-competence-remove",
        "data-focus": `legal-remove-${legal.id}`,
        "aria-label": label,
        title: label,
        onClick: () => view.change(url, "DELETE", undefined, { focusKey: heir ? `legal-${heir.id}` : legalKeys(legal.grade, view).buttonKey, undoText: (answer) => t("exam.legalCompetences.removed", { name: legal.name, count: answer.unlinked.length }) }),
      },
      icon("x")
    );
    return h(
      "li",
      { class: `sl-exam-legal is-movable${members.length === 0 ? " is-gap" : ""}`, "data-legal-row": String(legal.id) },
      h(
        "div",
        { class: "sl-exam-legal-row" },
        handle,
        h("span", { class: "sl-exam-competence-number", "aria-hidden": "true" }, String(legal.number)),
        withTip(h("span", { class: "sl-exam-competence-name sl-exam-legal-name" }, title), legalTip(legal)),
        count,
        places,
        h("span", { class: "sl-exam-competence-describe-holder" }, texts),
        remove
      ),
      this.rows(legal),
      this.mayLine ? h("div", { class: "sl-exam-competence-add" }, this.addRow(legal)) : null
    );
  }

  /**
   * A legal competence for a session that may not change the frame: its
   * number and name as text, where the regulation names it and where the
   * school teaches it in words, and its competences below it. Its texts stand
   * in the description shown on mouse-over and focus.
   */
  groupRead(legal, members, count) {
    const place = [semesterName(legal.semester), legalPlace(legal)].filter(Boolean).join(", ");
    return h(
      "li",
      { class: `sl-exam-legal${members.length === 0 ? " is-gap" : ""}`, "data-legal-row": String(legal.id) },
      h(
        "div",
        { class: "sl-exam-legal-row" },
        h("span", { class: "sl-exam-competence-number" }, String(legal.number)),
        withTip(h("span", { class: "sl-exam-competence-name sl-exam-legal-name", tabindex: "0", "aria-describedby": legalTextId(legal.id) }, legal.name), legalTip(legal)),
        count,
        h("span", { class: "sl-exam-legal-places sl-exam-quiet" }, place),
        legal.taughtGrade && legal.taughtGrade !== legal.grade ? h("span", { class: "sl-exam-shift" }, shiftWord(legal.taughtGrade < legal.grade ? "forward" : "back")) : null
      ),
      this.rows(legal),
      // The legal competence is the administration's; its competences in the line shown are whoever's may change that line.
      this.mayLine ? h("div", { class: "sl-exam-competence-add" }, this.addRow(legal)) : null
    );
  }

  /** A competence for a session that may not change the line shown: its label and name as text, its semester and the grade it is taught in in words. */
  rowRead(competence) {
    const { view } = this;
    return h(
      "li",
      { class: "sl-exam-competence", "data-competence-row": String(competence.id) },
      h("span", { class: "sl-exam-competence-number" }, competence.label),
      withTip(h("span", { class: "sl-exam-competence-name", tabindex: "0", "aria-describedby": textId(competence.id) }, competence.name), competenceTip(competence, () => view.ticks.gaps(competence))),
      h("span", { class: "sl-exam-quiet" }, [semesterName(competence.semester), competence.taughtGrade ? t("exam.grades.taughtIn", { grade: competence.taughtGrade }) : null].filter(Boolean).join(", ")),
      competence.shift ? h("span", { class: "sl-exam-shift" }, shiftWord(competence.shift)) : null
    );
  }

  /** The last group: the competences without a legal competence, shown only while there are any. */
  unlinkedGroup(members, grade = null, adds = true) {
    return h(
      "li",
      { class: "sl-exam-legal is-unlinked" },
      h("div", { class: "sl-exam-legal-row" }, h("span", { class: "sl-exam-competence-name sl-exam-legal-name" }, t("exam.legalCompetences.without")), h("span", { class: "sl-exam-legal-count" }, t("exam.competences.chip", { count: members.length }))),
      this.rows(null, grade),
      adds ? h("div", { class: "sl-exam-competence-add" }, this.addRow(null, grade)) : null
    );
  }

  /** What is announced once a competence stands where the server put it: its place in its group, the group named where there are groups. */
  moved(competence, answer) {
    const now = answer.competences.find((each) => each.id === competence.id);
    if (!now) return "";
    const group = answer.competences.filter((each) => each.legalId === now.legalId);
    const place = { name: competence.name, position: group.indexOf(now) + 1, count: group.length };
    if ((answer.legalCompetences ?? []).length === 0) return t("exam.competences.movedTo", place);
    const legal = answer.legalCompetences.find((each) => each.id === now.legalId);
    return t("exam.legalCompetences.movedInto", { ...place, group: groupName(legal ?? null) });
  }

  row(competence, index, members) {
    const { view } = this;
    if (!this.mayLine) return this.rowRead(competence);
    const name = competenceName(competence);
    const url = `/competences/${competence.id}`;
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle", "data-focus": `competence-${competence.id}`, "data-competence-handle": String(competence.id), "aria-label": t("exam.curriculum.itemHandle", { label: spokenName(competence) }), title: t("exam.curriculum.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const step = event.key === "ArrowUp" ? -1 : 1;
      const told = (answer) => this.moved(competence, answer);
      const position = index + step;
      if (position >= 0 && position < members.length) return view.change(`${url}/move`, "PUT", { position }, { focusKey: `competence-${competence.id}`, told });
      // At a group's edge it moves into the neighbouring one; those without a legal competence are the last group.
      const groups = this.legal.length > 0 ? [...this.legal.map((each) => each.id), null] : [null];
      const target = groups[groups.indexOf(competence.legalId) + step];
      if (target === undefined) return announce(t("exam.curriculum.cannotMove", { label: competence.name }));
      // Those without a legal competence are a group of their grade.
      const size = this.all.filter((each) => each.legalId === target && (target !== null || each.taughtGrade === competence.taughtGrade)).length;
      view.change(`${url}/move`, "PUT", { legalId: target, position: step < 0 ? size : 0 }, { focusKey: `competence-${competence.id}`, told });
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
    const semester = semesterField(competence.semester, { focusKey: `competence-semester-${competence.id}`, name: t("exam.competences.semesterOf", { name: competence.name }) }, (value) => view.change(url, "PATCH", { semester: value }, { focusKey: `competence-semester-${competence.id}` }));
    // The grade it is taught in: its legal competence's until it has one of its own; without a legal competence it names one (`curriculum-grades`).
    const taught = competence.taughtGrade
      ? this.gradeField(competence.grade, { focusKey: `competence-grade-${competence.id}`, name: t("exam.grades.taughtGradeOf", { name: competence.name }), first: competence.legal ? t("exam.grades.asLegal", { number: competence.legal.number }) : null }, (grade) =>
          view.change(url, "PATCH", { grade }, { focusKey: `competence-grade-${competence.id}` })
        )
      : null;
    const shift = competence.shift ? h("span", { class: "sl-exam-shift" }, shiftWord(competence.shift)) : null;
    const describe = h(
      "button",
      { type: "button", class: "sl-exam-action sl-exam-quiet-action sl-exam-competence-describe", "data-focus": `competence-text-${competence.id}`, "aria-haspopup": "true", "aria-label": t("exam.competences.descriptionOf", { name: competence.name }), onClick: () => this.describe(competence, describe) },
      competence.description ? t("exam.competences.description") : t("exam.competences.addDescription")
    );
    const heir = members[index + 1] ?? members[index - 1] ?? null;
    const label = t("exam.curriculum.removeItem", { label: name });
    const remove = h(
      "button",
      {
        type: "button",
        class: "sl-exam-icon-button sl-exam-competence-remove",
        "data-focus": `competence-remove-${competence.id}`,
        "aria-label": label,
        title: label,
        onClick: () => view.change(url, "DELETE", undefined, { focusKey: heir ? `competence-${heir.id}` : addKeys(competence.legal, competence.taughtGrade, view).buttonKey, undoText: (answer) => t("exam.competences.removed", { name: competence.name, count: answer.ticks }) }),
      },
      icon("x")
    );
    return h(
      "li",
      { class: "sl-exam-competence is-movable", "data-competence-row": String(competence.id) },
      handle,
      h("span", { class: "sl-exam-competence-number", "aria-hidden": "true" }, competence.label),
      withTip(h("span", { class: "sl-exam-competence-name" }, describedName(title, competence)), competenceTip(competence, () => view.ticks.gaps(competence))),
      semester,
      taught,
      shift,
      h("span", { class: "sl-exam-competence-describe-holder" }, describe),
      remove
    );
  }

  /** Fields in a popover at a row, each saved as it changes; the page is drawn anew once it has closed. */
  fieldsAt(anchor, key, label, fields) {
    const { view } = this;
    if (this.open?.open && this.open.of === key) return this.open.close();
    let latest = null;
    const drawn = () => {
      if (latest && !this.open?.open) view.take(latest);
    };
    for (const { field, save } of fields) {
      saveOnChange(field, {
        save,
        onSaved: (answer) => {
          latest = answer;
          setTimeout(drawn);
        },
      });
    }
    const content = fields.length === 1 ? fields[0].field : h("div", { class: "sl-exam-legal-texts" }, fields.map(({ field, caption }) => h("label", {}, h("span", {}, caption), field)));
    hideTip();
    this.open = popover({ anchor, content, label, returnFocus: anchor, class: "sl-exam-competence-popover", leave: true, onClose: () => setTimeout(drawn) });
    this.open.of = key;
    focusField(fields[0].field);
    return null;
  }

  /** The description in its field at the row, saved as it changes. */
  describe(competence, anchor) {
    const label = t("exam.competences.descriptionOf", { name: competence.name });
    const field = h("textarea", { rows: "4", maxlength: "1000", class: "sl-exam-competence-text", "aria-label": label }, competence.description);
    return this.fieldsAt(anchor, `competence-${competence.id}`, label, [{ field, save: (value) => examApi(`/competences/${competence.id}`, { method: "PATCH", body: { description: value } }) }]);
  }

  /** A legal competence's texts at its row: the regulation's sentence, its subject matter and its source, each saved as it changes. */
  legalTexts(legal, anchor) {
    const save = (name) => (value) => examApi(`/legal-competences/${legal.id}`, { method: "PATCH", body: { [name]: value } });
    const area = (name, value) => h("textarea", { rows: "4", maxlength: "1000", class: "sl-exam-competence-text", "data-legal-field": name }, value);
    return this.fieldsAt(anchor, `legal-${legal.id}`, t("exam.legalCompetences.textsOf", { name: legal.name }), [
      { caption: t("exam.legalCompetences.sentence"), field: area("description", legal.description), save: save("description") },
      { caption: t("exam.legalCompetences.subjectMatter"), field: area("subjectMatter", legal.subjectMatter), save: save("subjectMatter") },
      { caption: t("exam.legalCompetences.source"), field: h("input", { type: "text", maxlength: "300", class: "sl-exam-competence-text", "data-legal-field": "source", value: legal.source }), save: save("source") },
    ]);
  }

  /** A quiet row that adds by name; a refused name is told beside its field, which keeps it. */
  nameRow({ fieldKey, buttonKey, label, buttonLabel, buttonName, path, body }) {
    const { view } = this;
    return view.footField({
      fieldKey,
      buttonKey,
      label,
      buttonLabel,
      buttonName,
      maxlength: 80,
      store: async (name, focusKey, field) => {
        const form = field.closest("form");
        form.querySelector(".sl-exam-field-message")?.remove();
        field.removeAttribute("aria-invalid");
        try {
          const answer = await countedAsSaving(examApi(`/curricula/${view.data.id}/${path}`, { method: "POST", body: { name, ...body } }));
          clearRefusals();
          field.value = "";
          field.countUnsent?.();
          view.take(answer, focusKey ?? undefined);
        } catch (error) {
          view.open.add(fieldKey);
          field.setAttribute("aria-invalid", "true");
          form.append(h("span", { class: "sl-exam-field-message", role: "alert" }, refusal(error)));
        }
      },
    });
  }

  /** The quiet row at a group's foot, which adds a competence to that group; with null to those without a legal competence. */
  addRow(legal, grade = null) {
    return this.nameRow({
      ...addKeys(legal, legal ? null : grade, this.view),
      label: legal ? t("exam.legalCompetences.newNameIn", { name: legalName(legal) }) : t("exam.competences.newName"),
      buttonLabel: t("exam.competences.add"),
      buttonName: legal ? t("exam.legalCompetences.addTo", { name: legalName(legal) }) : t("exam.competences.add"),
      path: "competences",
      body: legal || grade === null ? { legalId: legal?.id ?? null } : { legalId: null, grade },
    });
  }

  /** The quiet row at a grade's foot, which adds a legal competence the regulation names for `grade`. */
  addLegalRow(grade = null) {
    const named = grade !== null && this.view.data.grade !== grade;
    return this.nameRow({
      ...legalKeys(grade, this.view),
      label: named ? t("exam.grades.newLegalIn", { grade }) : t("exam.legalCompetences.newName"),
      buttonLabel: t("exam.legalCompetences.add"),
      buttonName: named ? t("exam.grades.addLegalTo", { grade }) : t("exam.legalCompetences.add"),
      path: "legal-competences",
      body: grade === null ? {} : { grade },
    });
  }
}

/** A focus key's ending for a grade: none on that grade's own page, so its keys stay as they were. */
const gradeEnd = (grade, view) => (grade === null || grade === undefined || view?.data.grade === grade ? "" : `-g${grade}`);

/** The focus keys of the row that adds a legal competence to a grade. */
const legalKeys = (grade, view) => ({ fieldKey: `new-legal-field${gradeEnd(grade, view)}`, buttonKey: `new-legal${gradeEnd(grade, view)}` });

/** The focus keys of the row that adds a competence to a group; those without a legal competence by their grade. */
const addKeys = (legal, grade = null, view = null) => ({
  fieldKey: legal ? `new-competence-field-${legal.id}` : `new-competence-field${gradeEnd(grade, view)}`,
  buttonKey: legal ? `new-competence-${legal.id}` : `new-competence${gradeEnd(grade, view)}`,
});

/** A semester's field: the first, the second or the whole year; `change(value)` answers whether it was stored. */
function semesterField(value, { focusKey, name }, change) {
  const field = h(
    "select",
    { class: "sl-exam-competence-semester", "data-focus": focusKey, "aria-label": name },
    [1, 2, null].map((each) => h("option", { value: String(each ?? ""), selected: each === value }, semesterName(each)))
  );
  field.addEventListener("change", async () => {
    const answer = await change(field.value === "" ? null : Number(field.value));
    if (!answer) field.value = String(value ?? "");
  });
  return field;
}

/** The name's holder, its button described by the competence's text. */
function describedName(holder, competence) {
  holder.querySelector("button")?.setAttribute("aria-describedby", textId(competence.id));
  return holder;
}

// --------------------------------------------------- who is missing what

/** "1.1 Explain, 1.2 Design": the competences of `ids` by label and name, in the curriculum's order. */
export const namesOf = (competences, ids) => competences.filter((competence) => ids.includes(competence.id)).map(competenceName).join(", ");

/** What a column assesses, as ids: from the curriculum and its own. */
export const assessedIds = (column) => [...new Set([...(column.competences?.inherited ?? []), ...(column.competences?.own ?? [])])];

/** The competences of `earlier`, `[{ id, year, class }]`, under their legal competences, each with its school year and class. */
function earlierList(competences, earlier, more) {
  const where = new Map(earlier.map((each) => [each.id, each]));
  return groupedList(competences, [...where.keys()], more, (competence) => earlierWhere(where.get(competence.id)));
}

/**
 * The mark at a student who misses an assessment (`gradebook-sheet`): a sign
 * with the number of competences, which name themselves on mouse-over and
 * focus, each under its legal competence. `show(ids)` brings it to what the
 * server answers; hidden for none.
 */
export function missingMark(competences) {
  let missing = [];
  const count = h("span", { "aria-hidden": "true" });
  let earlier = [];
  const mark = withTip(h("button", { type: "button", class: "sl-exam-missing-mark", "data-sl-reads": "", hidden: true }, icon("triangle-alert"), count), () => [
    h("strong", {}, t("exam.competences.missingSentence")),
    ...groupedList(competences, missing),
    // What the student brings from an earlier school year, with the year and the class, so that nobody looks for it in this sheet.
    ...(earlier.length > 0 ? [h("strong", {}, t("exam.competences.assessedEarlierHeading")), ...earlierList(competences, earlier)] : []),
  ]);
  mark.show = (ids = [], before = []) => {
    missing = ids;
    earlier = before;
    mark.hidden = ids.length === 0;
    count.textContent = String(ids.length);
    mark.setAttribute("aria-label", t("exam.competences.missingCount", { count: ids.length, names: namesOf(competences, ids) }));
  };
  return mark;
}

/**
 * The line that says how many competences the course has not assessed yet and
 * names them on demand, under their legal competences, each with the course's
 * coverage of it in words. `show(ids, coverage, earlier)` as above, `coverage`
 * the server's `[{ id, state, earlier }]` or nothing, `earlier` the ids
 * covered earlier in the course (course-done-earlier D6): counted in the
 * line and listed below the others, under their own words; `assessedEarlier`,
 * `[{ id, year, class }]`, those a column of the class assessed in an earlier
 * school year, listed last with that year and class.
 */
export function notAssessedLine(competences) {
  const text = h("span", {});
  const list = h("div", { class: "sl-exam-not-assessed-list", hidden: true });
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
  line.show = (ids = [], coverage = [], earlier = [], assessedEarlier = []) => {
    const states = new Map(coverage.map((each) => [each.id, each]));
    const words = (group) => {
      const told = group.legal ? states.get(group.legal.id) : null;
      return told ? coverageWords(told.state, told.earlier?.length ?? 0, told.earlierYear?.length ?? 0) : null;
    };
    line.hidden = ids.length === 0 && earlier.length === 0 && assessedEarlier.length === 0;
    line.dataset.earlier = String(earlier.length);
    line.dataset.assessedEarlier = String(assessedEarlier.length);
    text.textContent = [
      ids.length > 0 ? t("exam.competences.notAssessed", { count: ids.length }) : null,
      earlier.length > 0 ? t("exam.competences.coveredEarlier", { count: earlier.length }) : null,
      assessedEarlier.length > 0 ? t("exam.competences.assessedEarlier", { count: assessedEarlier.length }) : null,
    ]
      .filter(Boolean)
      .join(" · ");
    list.replaceChildren(
      ...groupedList(competences, ids, words),
      ...(earlier.length > 0 ? [h("p", { class: "sl-exam-covered-earlier-heading" }, icon("history"), t("exam.competences.coveredEarlierHeading")), h("div", { class: "sl-exam-covered-earlier" }, groupedList(competences, earlier, words))] : []),
      // Assessed in an earlier school year of this class (`line-takeover`): with the year and the class, and no value.
      ...(assessedEarlier.length > 0
        ? [h("p", { class: "sl-exam-covered-earlier-heading" }, icon("history"), t("exam.competences.assessedEarlierHeading")), h("div", { class: "sl-exam-covered-earlier", "data-assessed-earlier": "" }, earlierList(competences, assessedEarlier, words))]
        : [])
    );
  };
  return line;
}

/**
 * A student's competences on their record, for teachers: each with its state
 * in words (`gradebook-sheet`), under its legal competence, which tells the
 * student's coverage of it in words. `legalCompetences` are the server's, each
 * with its `coverage`; without any the competences are a plain list.
 */
export function recordSection(competences, legalCompetences = []) {
  withLegal(competences, legalCompetences);
  const missing = competences.filter((competence) => competence.state === "missing").map((competence) => competence.id);
  const state = (competence) =>
    competence.state === "assessed"
      ? h("td", {}, t("exam.competences.stateAssessed", { columns: competence.columns.join(", ") }))
      : competence.state === "missing"
        ? h("td", { class: "sl-exam-competence-missing" }, icon("triangle-alert"), " ", h("strong", {}, t("exam.competences.stateMissing")), " ", competence.classEarlier ? t("exam.competences.stateMissingEarlier", { where: earlierWhere(competence.classEarlier) }) : t("exam.competences.stateMissingIn", { columns: competence.columns.join(", ") }))
        : competence.state === "earlier"
          ? h("td", { class: "sl-exam-competence-earlier" }, icon("history"), " ", t("exam.competences.stateEarlier"))
          : competence.state === "assessedEarlier"
            ? h("td", { class: "sl-exam-competence-earlier" }, icon("history"), " ", t("exam.competences.stateAssessedEarlier", { where: earlierWhere(competence.earlier) }))
            : h("td", { class: "sl-exam-quiet" }, t("exam.competences.stateOpen"));
  const row = (competence) =>
    h("tr", { "data-competence-state": competence.state }, h("th", { scope: "row" }, competenceName(competence), competence.description ? h("span", { class: "sl-exam-record-competence-text" }, competence.description) : null), state(competence));
  // A legal competence heads its competences with its coverage; it carries no grade and no percentage.
  const heading = (name, words, coverage = null) => h("tr", { class: "sl-exam-record-legal", "data-coverage": coverage }, h("th", { scope: "colgroup" }, name), h("td", {}, words));
  const unlinked = competences.filter((competence) => competence.legalId === null);
  const rows =
    legalCompetences.length === 0
      ? competences.map(row)
      : [
          ...legalCompetences.flatMap((legal) => [heading(legalName(legal), coverageWords(legal.coverage, legal.earlier?.length ?? 0, legal.earlierYear?.length ?? 0), legal.coverage), ...competences.filter((competence) => competence.legalId === legal.id).map(row)]),
          ...(unlinked.length > 0 ? [heading(t("exam.legalCompetences.without"), ""), ...unlinked.map(row)] : []),
        ];
  return h(
    "section",
    { class: "sl-exam-record-competences" },
    h("h2", {}, t("exam.competences.heading")),
    h("p", {}, missing.length > 0 ? `${t("exam.competences.missingSentence")} ${namesOf(competences, missing)}.` : t("exam.competences.missingNone")),
    h("table", { class: "sl-exam-table" }, h("tbody", {}, rows))
  );
}
