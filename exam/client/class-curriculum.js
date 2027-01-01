/**
 * The board of a study programme (`class-curriculum`): every subject of the
 * programme as a row, the ten semesters of the grades 1 to 5 as columns, each
 * block a brick in the semester it is taught in - for the school's standard,
 * for one line (`curriculum-lines`, German Vorlage) of one of its subjects,
 * or for one class over its school years.
 *
 * Three layers show on the board of a line and of a class: what the
 * regulation names (in the sheet), the school's standard, and the line or the
 * class. A class reads each subject in the line it follows there, or in its
 * own copy once it is planned for itself. A block that stands elsewhere than
 * the school has it stands in that place and says where the school has it; a
 * marker stands in the school's place, and one curved arrow leads from the
 * one to the other, whoever moved the block. The school's standard holds no
 * competences: they belong to lines.
 *
 * A brick moves to another semester of its subject's row by dragging
 * (`grid-drag.js`) and with Alt and the left or right arrow, one column at a
 * time; every move is saved as it is made, announced and offered to be taken
 * back. A brick is a button that chooses its block, so the keys are its own
 * and not those of `brick-keys.js`, whose bricks are list entries with a grip.
 *
 * A subject's row ends in its tray (`subject-blocks`, German Angebote): the
 * offered blocks the layer shown does not take, and the way to offer a block.
 * A line and a class take an offered block by dragging it into a semester, by
 * Alt and an arrow key and in its sheet, and give it back the same ways; a
 * block of the school's standard is left out in its sheet, and then a mark in
 * the school's place names it.
 *
 * The sheet beside the board shows what needs agreeing, or the chosen block
 * or subject. What is shown and chosen is kept in the page's address.
 */

import { announce, button, clearRefusals, defineExamElement, examApi, ExamElement, format, h, refusal, refusalNotice, t, undoNotice } from "./frame.js";
import "./date-input.js";
import { enableGridDrag } from "./grid-drag.js";
import { icon } from "./icons.js";
import { barQuery } from "./bar.js";

const GRADES = [1, 2, 3, 4, 5];
const COLUMNS = GRADES.flatMap((grade) => [1, 2].map((semester) => ({ grade, semester })));
const columnOf = ({ grade, semester }) => (grade - 1) * 2 + (semester - 1);
const SVG = "http://www.w3.org/2000/svg";

/** A grade and semester as the page writes them: `4 SS`, never `4.2`. */
const place = ({ grade, semester }) => `${grade} ${semester === 1 ? t("exam.board.ws") : t("exam.board.ss")}`;

const svg = (name, attributes = {}) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};

class ClassCurriculumView extends ExamElement {
  // ------------------------------------------------------------------ data

  get classId() {
    return this.shownClass ?? null;
  }

  get lineId() {
    return this.classId ? null : (this.shownLine ?? null);
  }

  /** The path of the board's writes: the class's, the line's on its programme's board, or the programme's for the school's standard. */
  get base() {
    if (this.classId) return `/classes/${this.classId}/curriculum`;
    return this.lineId ? `/programmes/${this.programmeId}/lines/${this.lineId}` : `/programmes/${this.programmeId}`;
  }

  /** The path the board is read from. */
  get boardPath() {
    return this.classId ? `${this.base}${this.dateQuery}` : `${this.base}/board`;
  }

  /** The query a request carries: the key date, while it is not today. */
  get dateQuery() {
    return this.classId && this.date ? `?date=${this.date}` : "";
  }

  async load() {
    const query = new URLSearchParams(location.search);
    this.programmeId ??= Number(this.params.programme);
    this.shownClass ??= this.params.class ? Number(this.params.class) : null;
    this.shownLine ??= this.params.line ? Number(this.params.line) : null;
    if (this.state === undefined) {
      const id = (name) => (/^[1-9]\d*$/.test(query.get(name) ?? "") ? Number(query.get(name)) : null);
      this.state = { block: id("block"), subject: id("subject"), legal: id("legal"), fill: query.get("fill") === "assessed" ? "assessed" : "held", editing: null, back: null, offering: null, tray: null, out: null };
      this.date = /^\d{4}-\d{2}-\d{2}$/.test(query.get("date") ?? "") ? query.get("date") : null;
    }
    try {
      return await examApi(this.boardPath);
    } catch (error) {
      // A line that is gone, or none of this programme's subjects: the school's standard instead.
      if (!this.lineId) throw error;
      this.shownLine = null;
      return examApi(this.boardPath);
    }
  }

  render(data) {
    this.take(data);
    this.root ??= h("div", { class: "sl-exam sl-exam-board-page" });
    if (!this.wired) {
      this.wired = true;
      enableGridDrag(this.root, {
        sourceOf: (element) => this.sourceOf(element),
        targetAt: (x, y, item) => this.targetAt(x, y, item),
        drop: (item, element) => (element.dataset.tray ? this.giveBack(item.block) : this.drop(item.block, COLUMNS[Number(element.dataset.column)])),
        scroller: () => this.root.querySelector(".sl-exam-board-scroll"),
      });
      this.root.addEventListener("keydown", (event) => this.onKey(event));
      window.addEventListener("resize", () => this.overlay());
    }
    this.draw();
    return this.root;
  }

  /** Takes a board the server answered and indexes it. */
  take(data) {
    this.data = data;
    this.blocks = new Map();
    this.competences = new Map();
    for (const subject of data.subjects) {
      // Also the blocks the layer does not use: those it leaves out and the offers it does not take.
      for (const block of [...subject.blocks, ...(subject.left ?? []), ...(subject.offers ?? [])]) this.blocks.set(block.id, { ...block, subject });
      for (const competence of subject.competences) this.competences.set(competence.id, { ...competence, subject });
    }
    const { state } = this;
    if (state.block !== null && !this.blocks.has(state.block)) state.block = null;
    if (state.subject !== null && !data.subjects.some((subject) => subject.curriculumId === state.subject)) state.subject = null;
    if (state.block !== null) state.subject = null;
  }

  get school() {
    return this.data.shown.kind === "school";
  }

  get line() {
    return this.data.shown.kind === "line";
  }

  get klass() {
    return this.data.shown.kind === "class";
  }

  /** The name of whose layer is shown, as a sentence names it. */
  get who() {
    if (this.school) return t("exam.board.theSchool");
    return this.line ? t("exam.board.theLine", { name: this.data.shown.name }) : t("exam.board.theClass", { name: this.className });
  }

  get className() {
    return this.klass ? this.data.shown.name.toUpperCase() : null;
  }

  /** The name of the layer shown beside the school's: the line's or the class's; null on the school's standard. */
  get layerName() {
    return this.line ? this.data.shown.name : this.className;
  }

  /** Whether the session moves the blocks of `subject` in the layer shown. */
  can(subject) {
    return this.school ? this.data.may.school : subject.mine;
  }

  /** Whether the session changes the competences of `subject` in the layer shown; the school's standard holds none. */
  canCompetences(subject) {
    return !this.school && subject.mine;
  }

  /** The names of a line's owners, or that it has none. */
  ownersOf(line) {
    return line.owners.length > 0 ? line.owners.map((owner) => owner.name).join(", ") : t("exam.board.noOwners");
  }

  /** Who changes `line`, for a session that does not: its owners by name, or the administration for a line without owners. */
  lineWho(line) {
    return line.owners.length > 0 ? t("exam.board.ownersChange", { name: line.name, owners: this.ownersOf(line) }) : t("exam.board.ownerless", { name: line.name });
  }

  /** The address of the board of line `lineId` in this programme, keeping the bar's choice. */
  lineHref(lineId) {
    const query = new URLSearchParams(barQuery().slice(1));
    query.set("line", String(lineId));
    return `/exam/programmes/${this.data.programme.id}?${query}`;
  }

  needsOf(block) {
    return this.data.needs.filter((need) => need.blockId === block.id).map((need) => this.blocks.get(need.needsId) ?? this.outsideBlock(need.needsId));
  }

  neededBy(block) {
    return this.data.needs.filter((need) => need.needsId === block.id).map((need) => this.blocks.get(need.blockId) ?? this.outsideBlock(need.blockId));
  }

  /** A block of a need that is no subject's of this programme: named, and standing nowhere on the board. */
  outsideBlock(id) {
    const found = this.data.outside.find((each) => each.id === id);
    return { id, title: found?.title ?? "", subject: { name: found?.name ?? "" }, absent: true };
  }

  /** Where `block` stands to a block it needs: `before` what it needs, in the `same` semester, `unused` when the layer does not teach what it needs, or `ok`. */
  relation(block, needed) {
    if (needed.absent || block.absent || block.used === false) return "ok";
    if (needed.used === false) return "unused";
    const gap = columnOf(needed) - columnOf(block);
    return gap > 0 ? "before" : gap === 0 ? "same" : "ok";
  }

  isBefore(block) {
    return this.data.states.before.some((need) => need.blockId === block.id);
  }

  /** Whether `block`, which the layer uses, needs a block the layer does not use. */
  needsUnused(block) {
    return (this.data.states.unused ?? []).some((need) => need.blockId === block.id);
  }

  /** The semesters of `subject`'s row that hold lessons, in order. */
  usable(subject) {
    return COLUMNS.filter((column) => (subject.lessons[column.grade - 1] ?? 0) > 0);
  }

  /** How a block the layer does not use is named where a place would stand. */
  unusedWord(block) {
    return block.offered ? t("exam.board.offer") : t("exam.board.leftOut");
  }

  // ------------------------------------------------------------- the address

  /** Writes what is shown and chosen into the page's address, so a link opens the same view. */
  remember() {
    const query = new URLSearchParams(location.search);
    const set = (name, value) => (value === null || value === undefined ? query.delete(name) : query.set(name, String(value)));
    set("block", this.state.block);
    set("subject", this.state.subject);
    set("legal", this.state.subject !== null ? this.state.legal : null);
    set("line", this.lineId);
    set("date", this.classId ? this.date : null);
    set("fill", this.state.fill === "assessed" && this.classId ? "assessed" : null);
    const text = query.toString();
    history.replaceState(history.state, "", `${location.pathname}${text ? `?${text}` : ""}`);
  }

  choose(next, focus = null) {
    this.state = { ...this.state, block: null, subject: null, legal: null, editing: null, back: null, offering: null, out: null, ...next };
    this.draw();
    if (focus) this.root.querySelector(focus)?.focus({ preventScroll: true });
  }

  // ----------------------------------------------------------------- writes

  /** Sends a write, takes the board it answers and draws it; a refusal is told and the page stays. */
  async write(path, method, body, { done = null, focus = null } = {}) {
    let token = null;
    try {
      const answer = await examApi(`${path}${this.dateQuery}`, { method, body, onUndo: (given) => (token = given) });
      clearRefusals();
      this.take(answer);
      this.draw();
      if (focus) this.root.querySelector(focus)?.focus({ preventScroll: true });
      const said = typeof done === "function" ? done(answer) : done;
      // The first change for a class that followed a line cuts it loose: told with the line's name, and taken back by the same Undo.
      const text = said && answer.cut ? `${answer.cut.name ? t("exam.board.cutLoose", { name: this.className, line: answer.cut.name }) : t("exam.board.cutLooseNoLine", { name: this.className })} ${said}` : said;
      if (token && text) undoNotice({ text, token, onUndone: () => this.refresh() });
      else if (text) announce(text);
      return answer;
    } catch (error) {
      refusalNotice(refusal(error));
      this.draw();
      return null;
    }
  }

  /** Reads the board anew, keeping what is chosen and where the board is scrolled. */
  async refresh() {
    try {
      this.take(await examApi(this.boardPath));
      this.draw();
    } catch (error) {
      refusalNotice(refusal(error));
    }
  }

  /** Moves `block` to `to` in the layer shown; a place that cannot take it changes nothing. */
  move(block, to) {
    if (!to || !this.can(block.subject) || (block.subject.lessons[to.grade - 1] ?? 0) === 0 || columnOf(to) === columnOf(block)) return null;
    const done = () =>
      this.school
        ? t("exam.board.movedSchool", { title: block.title, place: place(to) })
        : this.line
          ? t("exam.board.movedLine", { title: block.title, name: this.layerName, place: place(to) })
          : t("exam.board.movedClass", { title: block.title, name: this.className, place: place(to) });
    this.state = { ...this.state, block: block.id, subject: null, legal: null };
    return this.write(`${this.base}/blocks/${block.id}`, "PUT", { grade: to.grade, semester: to.semester }, { done, focus: `[data-block="${block.id}"]` });
  }

  /** A block dropped on a semester: an offer from the tray is taken there, any other block moved. */
  drop(block, to) {
    return block.used === false ? this.takeOffer(block, to) : this.move(block, to);
  }

  /** What an answer says is missing by a change, as a sentence; empty when nothing is. */
  missingBy(answer) {
    const missing = answer.missing ?? [];
    return missing.length === 0 ? "" : ` ${t("exam.board.missingBy", { count: missing.length, labels: missing.map((each) => each.label).join(", ") })}`;
  }

  /** Writes whether the layer shown uses `block`; `to` places an offered block that is taken. */
  use(block, use, to, done) {
    this.state = { ...this.state, block: block.id, subject: null, legal: null, out: null };
    return this.write(`${this.base}/blocks/${block.id}/use`, "PUT", { use, ...(to ? { grade: to.grade, semester: to.semester } : {}) }, { done, focus: `[data-block="${block.id}"]` });
  }

  /** Takes the offered `block` into `to`, or where it is meant for. On the school's board an admin makes it a block of the standard there. */
  takeOffer(block, to = null) {
    if (!block.offered || !this.can(block.subject)) return null;
    const at = to ?? { grade: block.grade, semester: block.semester };
    if ((block.subject.lessons[at.grade - 1] ?? 0) === 0) return announce(t("exam.board.notTaughtThere", { subject: block.subject.name, place: place(at) }));
    if (this.school) return this.intoStandard(block, at);
    return this.use(block, true, to, () => t("exam.board.taken", { title: block.title, name: this.layerName, place: place(at) }));
  }

  giveBack(block) {
    if (this.school || !block.offered || block.used === false || !this.can(block.subject)) return null;
    return this.use(block, false, null, (answer) => `${t("exam.board.givenBack", { title: block.title, name: this.layerName })}${this.missingBy(answer)}`);
  }

  leaveOut(block) {
    return this.use(block, false, null, (answer) => `${t("exam.board.leftOutDone", { title: block.title, name: this.layerName })}${this.missingBy(answer)}`);
  }

  teachAgain(block) {
    return this.use(block, true, null, () => t("exam.board.taughtAgain", { title: block.title, name: this.layerName, place: place(this.blocks.get(block.id) ?? block) }));
  }

  /** For an admin on the school's board: the offered `block` becomes one of the school's standard in `at`. */
  intoStandard(block, at) {
    this.state = { ...this.state, block: block.id, subject: null, legal: null, out: null };
    return this.write(`${this.base}/blocks/${block.id}`, "PUT", { grade: at.grade, semester: at.semester }, { done: () => t("exam.board.intoStandardDone", { title: block.title, place: place(at) }), focus: `[data-block="${block.id}"]` });
  }

  /** For an admin: asks who would stop teaching `block` once it is offered, and shows that in its sheet; with `confirm` it is done. */
  async outOfStandard(block, confirm = false) {
    try {
      if (!confirm) {
        const { stops } = await examApi(`/curriculum-blocks/${block.id}/layers`);
        clearRefusals();
        this.state.out = { block: block.id, stops };
        this.draw();
        this.root.querySelector('[data-focus="out-confirm"]')?.focus({ preventScroll: true });
        return;
      }
      await examApi(`/curriculum-blocks/${block.id}/offered`, { method: "PUT", body: { offered: true, confirm: true } });
      clearRefusals();
      this.state.out = null;
      await this.refresh();
      this.root.querySelector(`[data-block="${block.id}"]`)?.focus({ preventScroll: true });
      announce(t("exam.board.outOfStandardDone", { title: block.title }));
    } catch (error) {
      refusalNotice(refusal(error));
    }
  }

  /** Adds an offered block to `subject`, meant for `to`: every teacher's, and for everybody. */
  async offerBlock(subject, title, to) {
    const text = title.trim();
    if (text === "" || !to) return;
    try {
      await examApi(`/curricula/${subject.curriculumId}/blocks`, { method: "POST", body: { title: text, grade: to.grade, semester: to.semester, offered: true } });
      clearRefusals();
      this.state.offering = null;
      this.state.tray = subject.curriculumId;
      await this.refresh();
      this.root.querySelector(`[data-offer-add="${subject.curriculumId}"]`)?.focus({ preventScroll: true });
      announce(t("exam.board.offerAdded", { title: text, subject: subject.name, place: place(to) }));
    } catch (error) {
      refusalNotice(refusal(error));
    }
  }

  backToSchool(block) {
    return this.write(`${this.base}/blocks/${block.id}`, "PUT", { school: true }, { done: () => t("exam.board.backDone", { title: block.title, place: place(block.school) }), focus: `[data-block="${block.id}"]` });
  }

  renameCompetence(competence, name) {
    const text = name.trim();
    this.state.editing = null;
    if (text === "" || text === competence.name) return this.draw();
    return this.write(`${this.base}/competences/${competence.id}`, "PATCH", { name: text }, { done: this.line ? t("exam.board.competenceSavedLine", { name: this.layerName }) : t("exam.board.competenceChanged", { name: this.className }) });
  }

  /** Removes a competence from the layer shown; the announcement says how many ticks went with it. */
  removeCompetence(competence) {
    const done = (answer) => `${this.line ? t("exam.board.competenceRemovedLine", { name: competence.name, line: this.layerName }) : t("exam.board.competenceRemovedClass", { name: competence.name, class: this.className })}${answer.ticks > 0 ? ` ${t("exam.board.ticksGone", { count: answer.ticks })}` : ""}`;
    return this.write(`${this.base}/competences/${competence.id}`, "DELETE", undefined, { done });
  }

  /** Adds a competence to the layer shown under `legal`; with `block` that block covers it at once. */
  addCompetence(subject, legal, name, block = null) {
    const text = name.trim();
    if (text === "") return null;
    const done = this.line ? t("exam.board.competenceAddedLine", { name: this.layerName }) : t("exam.board.competenceAdded", { name: this.className });
    return this.write(`${this.base}/subjects/${subject.curriculumId}/competences`, "POST", { name: text, legalId: legal.id, ...(block ? { blockId: block.id } : {}) }, { done, focus: block ? '[data-focus="cover-new"]' : `[data-add-to="${legal.id}"]` });
  }

  /** Lets `block` cover `competence` in the layer shown, or with `covered` false no more. */
  setCover(block, competence, covered) {
    const told = { label: competence.label, title: block.title };
    const done = (answer) => (covered ? t("exam.board.covered", told) : `${t("exam.board.uncovered", told)}${answer.covered?.ticks > 0 ? ` ${t("exam.board.ticksGone", { count: answer.covered.ticks })}` : ""}`);
    return this.write(`${this.base}/blocks/${block.id}/competences`, "PUT", { competenceId: competence.id, covered }, { done, focus: '[data-focus="cover-add"]' });
  }

  /**
   * Lets the class follow line `lineId` in `subject`. A class planned for
   * itself is told first what it loses (`state.back`), and follows only once
   * that is confirmed.
   */
  async follow(subject, lineId, confirm = false) {
    const line = subject.lines.find((each) => each.id === lineId);
    // A confirmed way back takes its question off the sheet before the answer is drawn; a refusal keeps it.
    const asked = this.state.back;
    if (confirm) this.state.back = null;
    const answer = await this.write(`${this.base}/subjects/${subject.curriculumId}/line`, "PUT", { lineId, confirm }, { focus: '[data-focus="follow-line"]', done: (given) => (given.followed ? t("exam.board.followsNow", { name: this.className, subject: subject.name, line: line?.name ?? "" }) : null) });
    if (!answer) {
      if (confirm) {
        this.state.back = asked;
        this.draw();
      }
      return;
    }
    if (answer.followed) return;
    this.state.back = { subject: subject.curriculumId, lineId, loses: answer.loses };
    this.draw();
    this.root.querySelector('[data-focus="back-confirm"]')?.focus({ preventScroll: true });
  }

  /** Creates a copy of `line` under `name` and opens its board. */
  async copyLine(line, name) {
    const text = name.trim();
    if (text === "") return;
    try {
      const made = await examApi(`/curricula/${line.curriculumId}/lines`, { method: "POST", body: { name: text, copyOf: line.id } });
      clearRefusals();
      location.href = this.lineHref(made.id);
    } catch (error) {
      refusalNotice(refusal(error));
    }
  }

  async setNeeds(block, ids) {
    let token = null;
    try {
      await examApi(`/curriculum-blocks/${block.id}/needs`, { method: "PUT", body: { needs: ids }, onUndo: (given) => (token = given) });
      clearRefusals();
      await this.refresh();
      if (token) undoNotice({ text: t("exam.board.needsSaved", { title: block.title }), token, onUndone: () => this.refresh() });
    } catch (error) {
      refusalNotice(refusal(error));
    }
  }

  // ------------------------------------------------------------ drag and keys

  sourceOf(element) {
    const brick = element.closest?.(".sl-exam-board-brick[data-draggable]");
    const block = brick ? this.blocks.get(Number(brick.dataset.block)) : null;
    return block ? { label: block.title, element: brick, block } : null;
  }

  targetAt(x, y, item) {
    for (const cell of this.root.querySelectorAll(".is-slot")) cell.classList.remove("is-slot");
    const under = document.elementFromPoint(x, y);
    // The tray takes back an offered block the layer took.
    const tray = under?.closest?.(".sl-exam-board-tray");
    if (tray) return !this.school && item.block.offered && item.block.used !== false && Number(tray.dataset.subject) === item.block.subject.curriculumId ? { element: tray, zone: "into" } : null;
    const cell = under?.closest?.(".sl-exam-board-cell[data-column]");
    if (!cell || Number(cell.dataset.subject) !== item.block.subject.curriculumId || cell.classList.contains("is-off")) return null;
    return { element: cell, zone: "into" };
  }

  onKey(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (event.key === "Escape" && !target.matches("input, textarea") && (this.state.block !== null || this.state.subject !== null)) {
      event.preventDefault();
      const back = this.state.block !== null ? `[data-block="${this.state.block}"]` : `[data-subject-head="${this.state.subject}"]`;
      this.choose({}, back);
      return;
    }
    const brick = target.closest(".sl-exam-board-brick");
    if (!brick || !event.altKey || event.ctrlKey || event.metaKey || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const id = Number(brick.dataset.block);
    const step = event.key === "ArrowRight" ? 1 : -1;
    // One step after the other: a second press waits for the first to be saved, and starts from where that left the block.
    this.steps = (this.steps ?? Promise.resolve()).then(() => this.step(id, step));
  }

  /** Moves block `id` one semester on (`step` 1) or back (-1) from where it stands now. */
  step(id, step) {
    const block = this.blocks.get(id);
    if (!block) return null;
    if (!this.can(block.subject)) return announce(this.whoCan(block.subject));
    // From the tray an offer goes into the row's last semester (left) or its first (right); on the school's board that is the sheet's.
    if (block.used === false) {
      if (this.school) return announce(t("exam.board.intoStandardHow", { title: block.title }));
      const usable = this.usable(block.subject);
      return usable.length > 0 ? this.takeOffer(block, step < 0 ? usable.at(-1) : usable[0]) : announce(t("exam.board.noFurther", { title: block.title }));
    }
    const to = COLUMNS[columnOf(block) + step];
    if (!to || (block.subject.lessons[to.grade - 1] ?? 0) === 0) {
      // Past the row's first and last semester stands the tray, for a block the layer took.
      if (block.offered && !this.school) return this.giveBack(block);
      return announce(t("exam.board.noFurther", { title: block.title }));
    }
    return this.move(block, to);
  }

  /** Who changes the layer shown for `subject`, for a session that does not. */
  whoCan(subject) {
    if (this.school) return t("exam.board.adminChanges");
    if (this.line) return subject.curriculumId === this.data.shown.curriculumId ? this.lineWho(this.data.shown) : t("exam.board.otherSubjectOfLine", { subject: subject.name, line: this.layerName });
    return t("exam.board.teacherChanges", { subject: subject.name, name: this.className });
  }

  // ------------------------------------------------------------------- draw

  draw() {
    const scroll = this.root.querySelector(".sl-exam-board-scroll");
    const at = scroll ? [scroll.scrollLeft, scroll.scrollTop] : null;
    const { data } = this;
    const heading = this.school
      ? t("exam.board.headingSchool", { programme: data.programme.name })
      : this.line
        ? t("exam.board.headingLine", { subject: data.shown.subject, name: data.shown.name, owners: this.ownersOf(data.shown) })
        : t("exam.board.headingClass", { name: this.className });
    const title = this.closest("#markdown-content, main, body")?.querySelector("h1");
    if (title) title.textContent = heading;
    const grid = this.grid();
    this.root.replaceChildren(
      this.tools(),
      h("div", { class: "sl-exam-board-body" }, h("div", { class: "sl-exam-board-scroll", tabindex: "-1", onClick: (event) => this.onBoardClick(event) }, grid), this.sheet())
    );
    const fresh = this.root.querySelector(".sl-exam-board-scroll");
    if (at) [fresh.scrollLeft, fresh.scrollTop] = at;
    this.remember();
    requestAnimationFrame(() => this.overlay());
  }

  /** A click on the empty board takes the choice of a block back. */
  onBoardClick(event) {
    if (this.state.block === null || event.target.closest("button, a, input, textarea")) return;
    this.choose({});
  }

  tools() {
    const { data } = this;
    const programmes = h(
      "select",
      { class: "sl-exam-board-select", "data-focus": "programme", onChange: (event) => (location.href = `/exam/programmes/${event.target.value}${barQuery()}`) },
      data.programmes.map((programme) => h("option", { value: String(programme.id), selected: programme.id === data.programme.id }, programme.name))
    );
    const shownClass = this.klass && !data.classes.some((klass) => klass.id === data.shown.classId) ? [{ id: data.shown.classId, name: data.shown.name }] : [];
    const classes = [...shownClass, ...data.classes];
    const go = (value) => {
      if (value === "school") location.href = `/exam/programmes/${data.programme.id}${barQuery()}`;
      else if (value.startsWith("line-")) location.href = this.lineHref(value.slice(5));
      else location.href = `/exam/classes/${value.slice(6)}/curriculum`;
    };
    // The school's standard, then the lines of the programme's subjects, each named with its subject, then the classes.
    const layers = h(
      "select",
      { class: "sl-exam-board-select", "data-focus": "layer", onChange: (event) => go(event.target.value) },
      h("option", { value: "school", selected: this.school }, t("exam.board.schoolStandard")),
      data.lines.length > 0
        ? h(
            "optgroup",
            { label: t("exam.board.lines") },
            data.lines.map((line) => h("option", { value: `line-${line.id}`, selected: this.line && line.id === data.shown.lineId }, t("exam.board.lineOption", { subject: line.subject, name: line.name })))
          )
        : null,
      classes.length > 0 ? h("optgroup", { label: t("exam.board.classes") }, classes.map((klass) => h("option", { value: `class-${klass.id}`, selected: this.klass && klass.id === data.shown.classId }, klass.name.toUpperCase()))) : null
    );
    const held = this.klass ? data.shown.years.filter((year) => year.yearId !== null) : [];
    const first = held[0]?.startsOn ?? data.today;
    const last = held.at(-1)?.endsOn ?? data.today;
    const day = (date) => Math.round(Date.parse(`${date}T00:00:00Z`) / 864e5);
    const iso = (days) => new Date(days * 864e5).toISOString().slice(0, 10);
    const setDate = (date) => {
      const next = date === data.today ? null : date;
      if (next === this.date) return;
      this.date = next;
      clearTimeout(this.dateTimer);
      this.dateTimer = setTimeout(() => this.refresh(), 150);
    };
    const date = h("sl-date-input", { class: "sl-exam-board-date", value: data.date ?? data.today, min: first, max: last > data.today ? last : data.today, required: true, "data-focus": "date", onChange: (event) => event.target === date && date.value && setDate(date.value) });
    if (!this.klass) date.setAttribute("disabled", "");
    const range = h("input", {
      type: "range",
      class: "sl-exam-board-range",
      disabled: !this.klass || held.length === 0,
      min: String(day(first)),
      max: String(day(last)),
      value: String(Math.min(day(last), Math.max(day(first), day(data.date ?? data.today)))),
      "aria-label": t("exam.board.keyDateSlide"),
      "data-focus": "range",
      onInput: (event) => {
        date.value = iso(Number(event.target.value));
        setDate(date.value);
      },
    });
    const fill = (mode, label) =>
      h("button", { type: "button", class: "sl-exam-action", disabled: !this.klass, "aria-pressed": String(this.state.fill === mode), "data-focus": `fill-${mode}`, onClick: () => this.choose({ ...this.pick(), fill: mode }, `[data-focus="fill-${mode}"]`) }, label);
    return h(
      "div",
      { class: "sl-exam-toolbar sl-exam-board-tools" },
      h("label", { class: "sl-exam-board-tool" }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.programme")), programmes),
      h("label", { class: "sl-exam-board-tool" }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.curriculumOf")), layers),
      h(
        "div",
        { class: "sl-exam-board-tool", role: "group", "aria-label": t("exam.board.keyDate") },
        h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.keyDate")),
        date,
        range,
        button({ label: t("exam.board.today"), disabled: !this.klass || (data.date ?? data.today) === data.today, "data-focus": "today", action: () => ((this.date = null), this.refresh()) })
      ),
      h("div", { class: "sl-exam-board-tool", role: "group", "aria-label": t("exam.board.fillShows") }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.fillShows")), h("div", { class: "sl-exam-switch sl-exam-board-fill" }, fill("held", t("exam.board.held")), fill("assessed", t("exam.board.assessed")))),
      this.klass ? null : h("p", { class: "sl-exam-quiet sl-exam-board-no-calendar" }, this.line ? t("exam.board.noCalendarLine") : t("exam.board.noCalendar"))
    );
  }

  /** What is chosen, to keep over a change of the view. */
  pick() {
    return { block: this.state.block, subject: this.state.subject, legal: this.state.legal };
  }

  grid() {
    const { data, state } = this;
    const chosen = state.block !== null ? this.blocks.get(state.block) : null;
    const related = new Set(chosen ? [...this.needsOf(chosen), ...this.neededBy(chosen)].map((block) => block.id) : []);
    const grid = h("div", { class: `sl-exam-board-grid${chosen ? " has-choice" : ""}`, role: "group", "aria-label": t("exam.board.gridName") });
    let row = 1;
    const put = (element, column) => {
      element.style.gridRow = String(row);
      element.style.gridColumn = String(column + 2);
      grid.append(element);
      return element;
    };
    put(h("div", { class: "sl-exam-board-corner" }), -1);
    COLUMNS.forEach((column, index) => {
      const year = this.klass ? data.shown.years.find((each) => each.grade === column.grade) : null;
      const runs = this.klass && data.shown.today && columnOf(data.shown.today) === index;
      put(
        h(
          "div",
          { class: `sl-exam-board-semester${column.semester === 1 ? " is-first" : ""}${runs ? " is-running" : ""}`, "data-column": String(index) },
          h("strong", {}, place(column)),
          h("small", {}, year ? year.name : column.semester === 1 ? t("exam.board.winter") : t("exam.board.summer")),
          runs ? h("small", { class: "sl-exam-board-runs" }, t("exam.board.runs")) : null
        ),
        index
      );
    });
    put(h("div", { class: "sl-exam-board-semester sl-exam-board-tray-head is-first" }, h("strong", {}, t("exam.board.tray")), h("small", {}, this.school ? t("exam.board.trayHintSchool") : t("exam.board.trayHint", { name: this.layerName }))), COLUMNS.length);
    for (const subject of data.subjects) {
      row += 1;
      const pressed = state.subject === subject.curriculumId;
      put(
        h(
          "button",
          {
            type: "button",
            class: "sl-exam-board-subject",
            "aria-pressed": String(pressed),
            "data-subject-head": String(subject.curriculumId),
            "data-family": subject.family ?? "none",
            title: subject.fullName || subject.name,
            onClick: (event) => {
              event.stopPropagation();
              this.choose(pressed ? {} : { subject: subject.curriculumId }, `[data-subject-head="${subject.curriculumId}"]`);
            },
          },
          h("span", { class: "sl-exam-board-tile" }, subject.name),
          h("small", {}, subject.fullName, subject.mine && !this.data.may.school ? h("span", { class: "sl-exam-board-mine" }, this.line ? t("exam.board.yourLine") : t("exam.board.yourSubject")) : null)
        ),
        -1
      );
      COLUMNS.forEach((column, index) => {
        const off = (subject.lessons[column.grade - 1] ?? 0) === 0;
        const cell = put(h("div", { class: `sl-exam-board-cell${column.semester === 1 ? " is-first" : ""}${off ? " is-off" : ""}`, "data-subject": String(subject.curriculumId), "data-column": String(index), "data-family": subject.family ?? "none" }), index);
        const here = subject.blocks.filter((block) => block.grade <= 5 && columnOf(block) === index);
        if (off && here.length === 0) cell.append(h("span", { class: "sl-exam-visually-hidden" }, t("exam.board.notTaught")));
        for (const block of here) cell.append(this.brick(this.blocks.get(block.id), chosen, related));
        // The school's place of a block the layer shown has elsewhere: one marker, whoever moved it - the line or the class.
        // A block the layer leaves out: a mark in the school's place, and no arrow.
        for (const block of subject.left ?? []) {
          if (block.school.grade <= 5 && columnOf(block.school) === index) cell.append(this.leftMark(this.blocks.get(block.id), chosen));
        }
        for (const block of subject.blocks) {
          if (block.moved && columnOf(block.school) === index) cell.append(h("div", { class: "sl-exam-board-marker", "data-marker": String(block.id) }, t("exam.board.marker", { title: block.title, name: this.layerName, place: place(block) })));
        }
      });
      // The tray ends the row; on a narrow screen it stands in a row of its own below it (`--sl-exam-board-tray-row`).
      const tray = put(this.tray(subject, chosen, related), COLUMNS.length);
      row += 1;
      tray.style.setProperty("--sl-exam-board-tray-row", String(row));
      if (pressed) {
        row += 1;
        this.competenceRow(subject, put);
      }
    }
    if (data.line) grid.append(h("div", { class: "sl-exam-board-line" }, h("span", {}, format.date(data.date))));
    const links = svg("svg", { class: "sl-exam-board-links", "aria-hidden": "true" });
    grid.append(links);
    return grid;
  }

  /** The mark of a block the layer leaves out, in the school's place: it names the block and opens its sheet. */
  leftMark(block, chosen) {
    const isChosen = chosen?.id === block.id;
    return h(
      "button",
      {
        type: "button",
        class: `sl-exam-board-marker is-left${isChosen ? " is-chosen" : ""}`,
        "data-block": String(block.id),
        "data-left": String(block.id),
        "aria-pressed": String(isChosen),
        onClick: (event) => {
          event.stopPropagation();
          this.choose(isChosen ? {} : { block: block.id }, `[data-block="${block.id}"]`);
        },
      },
      icon("circle-slash"),
      " ",
      t("exam.board.leftMark", { title: block.title })
    );
  }

  /** The tray of `subject`: the offered blocks the layer shown does not take, folded to their number when they are many, and the way to offer one. */
  tray(subject, chosen, related) {
    const id = subject.curriculumId;
    const offers = (subject.offers ?? []).map((block) => this.blocks.get(block.id));
    const cell = h("div", { class: "sl-exam-board-cell sl-exam-board-tray is-first", "data-tray": String(id), "data-subject": String(id), "data-family": subject.family ?? "none", role: "group", "aria-label": t("exam.board.trayOf", { subject: subject.name }) });
    cell.append(h("span", { class: "sl-exam-board-tray-name", "aria-hidden": "true" }, t("exam.board.tray")));
    const folded = offers.length > 3 && this.state.tray !== id && !offers.some((block) => block.id === chosen?.id);
    if (offers.length > 3) {
      cell.append(
        h(
          "button",
          { type: "button", class: "sl-exam-quiet-action sl-exam-board-tray-fold", "aria-expanded": String(!folded), "data-tray-fold": String(id), onClick: (event) => (event.stopPropagation(), (this.state.tray = folded ? id : null), this.draw(), this.root.querySelector(`[data-tray-fold="${id}"]`)?.focus({ preventScroll: true })) },
          icon(folded ? "chevron-right" : "chevron-down"),
          " ",
          t("exam.board.trayCount", { count: offers.length })
        )
      );
    }
    if (!folded) for (const block of offers) cell.append(this.brick(block, chosen, related));
    if (this.state.offering === id) {
      const usable = this.usable(subject);
      const field = h("input", { type: "text", maxlength: "80", class: "sl-exam-board-offer-title", placeholder: t("exam.board.offerTitle"), "aria-label": t("exam.board.offerTitleOf", { subject: subject.name }), "data-offer-title": String(id) });
      const where = h("select", { class: "sl-exam-board-select", "aria-label": t("exam.board.offerPlace") }, usable.map((column) => h("option", { value: String(columnOf(column)) }, place(column))));
      const close = () => ((this.state.offering = null), this.draw(), this.root.querySelector(`[data-offer-add="${id}"]`)?.focus({ preventScroll: true }));
      const send = () => this.offerBlock(subject, field.value, COLUMNS[Number(where.value)]);
      const form = h("div", { class: "sl-exam-board-offer-form", role: "group", "aria-label": t("exam.board.offerBlockOf", { subject: subject.name }) }, field, where, h("div", { class: "sl-exam-board-offer-actions" }, button({ label: t("exam.board.offerDo"), class: "sl-exam-board-add", action: send }), button({ label: t("exam.board.offerCancel"), class: "sl-exam-quiet-action", action: close })));
      form.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && event.target === field) {
          event.preventDefault();
          send();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      });
      form.addEventListener("click", (event) => event.stopPropagation());
      cell.append(form);
    } else {
      const name = t("exam.board.offerBlockOf", { subject: subject.name });
      cell.append(
        h(
          "button",
          { type: "button", class: "sl-exam-quiet-action sl-exam-board-offer-add", "data-offer-add": String(id), "aria-label": name, title: name, onClick: (event) => (event.stopPropagation(), (this.state.offering = id), this.draw(), this.root.querySelector(`[data-offer-title="${id}"]`)?.focus({ preventScroll: true })) },
          icon("plus"),
          " ",
          t("exam.board.offerBlock")
        )
      );
    }
    return cell;
  }

  brick(block, chosen, related) {
    const { subject } = block;
    const can = this.can(subject);
    const offer = block.used === false;
    const marks = [];
    let tick = null;
    let share = 0;
    // An offer in the tray says in words what it is and the semester it is meant for.
    // The tray's head says "Offers"; a brick in it says it once more for a screen reader and shows the semester alone.
    if (offer) marks.push(h("span", { class: "sl-exam-board-offer-word" }, h("span", { class: "sl-exam-visually-hidden" }, `${t("exam.offers.tag")} `), t("exam.board.offerAt", { place: place(block) })));
    // A taken offer: one word on the brick, the sentence for a screen reader and on mouse-over.
    else if (block.offered) marks.push(h("span", { class: "sl-exam-board-offer-word", title: t("exam.board.notStandard") }, t("exam.offers.tag"), h("span", { class: "sl-exam-visually-hidden" }, `, ${t("exam.board.notStandard")}`)));
    if (!this.school && !offer) {
      const told = !this.klass ? null : this.state.fill === "held" ? block.held : block.assessed;
      if (told && told.total > 0) {
        share = Math.round((100 * told.done) / told.total);
        if (told.state === "all") tick = this.state.fill === "held" ? t("exam.board.held") : t("exam.board.assessed");
        else if (this.state.fill === "held" && told.state === "open") marks.push(h("span", { class: "is-late" }, t("exam.board.open", { done: told.done, total: told.total })));
        else if (this.state.fill === "held" && told.state === "some") marks.push(h("span", {}, `${told.done}/${told.total}`));
        else if (this.state.fill === "assessed" && told.state === "open") marks.push(h("span", { class: "is-late" }, t("exam.board.notAssessed")));
      }
      if (block.moved) marks.push(h("span", { class: "sl-exam-board-departs" }, t("exam.board.schoolAt", { place: place(block.school) })));
    }
    if (block.outside) marks.push(h("span", { class: "is-late" }, t("exam.board.outside")));
    if (this.isBefore(block)) marks.push(h("span", { class: "is-bad" }, icon("triangle-alert"), " ", t("exam.board.beforeNeed")));
    if (this.needsUnused(block)) marks.push(h("span", { class: "is-bad" }, icon("triangle-alert"), " ", t("exam.board.needUnused")));
    const isChosen = chosen?.id === block.id;
    const legal = new Set(block.competences.map((id) => this.competences.get(id)?.legalId).filter((id) => id !== null && id !== undefined));
    return h(
      "button",
      {
        type: "button",
        class: `sl-exam-board-brick${offer ? " is-offer" : ""}${isChosen ? " is-chosen" : ""}${related.has(block.id) ? " is-related" : ""}${can ? "" : " is-fixed"}`,
        "data-block": String(block.id),
        "data-draggable": can ? "" : null,
        "data-competences": block.competences.join(" "),
        "data-legal": [...legal].join(" "),
        style: `--sl-exam-board-share: ${share}%`,
        "aria-pressed": String(isChosen),
        "aria-keyshortcuts": can ? "Alt+ArrowLeft Alt+ArrowRight" : null,
        "aria-label": offer ? t("exam.board.offerName", { subject: subject.name, title: block.title, place: place(block) }) : t("exam.board.brickName", { subject: subject.name, title: block.title, place: place(block) }),
        onClick: (event) => {
          event.stopPropagation();
          this.choose(isChosen ? {} : { block: block.id }, `[data-block="${block.id}"]`);
        },
      },
      h("span", { class: "sl-exam-board-brick-title" }, tick ? h("span", { class: "sl-exam-board-done", title: tick }, icon("circle-check"), h("span", { class: "sl-exam-visually-hidden" }, `${tick}: `)) : null, block.title),
      marks.length > 0 ? h("span", { class: "sl-exam-board-brick-marks" }, marks) : null
    );
  }

  /** What marks a competence of a class planned for itself against the line its copy was made from, in words; null otherwise. */
  markOf(competence) {
    if (!this.klass) return null;
    const from = this.data.subjects.find((subject) => subject.curriculumId === competence.subject?.curriculumId)?.follows?.line?.copiedFrom?.name ?? null;
    if (competence.own) return t("exam.board.markOwn", { name: this.className });
    if (competence.changed) return from ? t("exam.board.markChanged", { line: from }) : t("exam.board.markChangedNoLine");
    return null;
  }

  /** The row of the chosen subject's competences, each in the semester of the block that covers it. */
  competenceRow(subject, put) {
    const can = this.canCompetences(subject);
    if (this.school) {
      // The school's standard holds no competences: they belong to lines, and the default line is the one to read.
      const standard = subject.lines.find((line) => line.id === subject.defaultLineId) ?? null;
      put(h("div", { class: "sl-exam-board-competences-head" }, h("strong", {}, t("exam.board.competences")), h("small", {}, t("exam.board.competencesInLinesShort"))), -1);
      const note = put(h("div", { class: "sl-exam-board-cell sl-exam-board-competence-cell sl-exam-board-competences-none" }), 0);
      note.style.gridColumn = "2 / -1";
      note.append(h("p", { class: "sl-exam-quiet" }, t("exam.board.competencesInLines"), " ", standard ? h("a", { href: this.lineHref(standard.id) }, t("exam.board.openDefaultLine", { name: standard.name })) : subject.lines.length > 0 ? t("exam.board.noDefaultLine") : t("exam.board.noLines")));
      return;
    }
    const foreign = this.line && subject.curriculumId !== this.data.shown.curriculumId;
    put(h("div", { class: "sl-exam-board-competences-head" }, h("strong", {}, t("exam.board.competences")), h("small", {}, foreign ? t("exam.board.competencesOtherSubject") : can ? t("exam.board.competencesEdit") : t("exam.board.competencesRead"))), -1);
    COLUMNS.forEach((column, index) => {
      const off = (subject.lessons[column.grade - 1] ?? 0) === 0;
      const cell = put(h("div", { class: `sl-exam-board-cell sl-exam-board-competence-cell${column.semester === 1 ? " is-first" : ""}${off ? " is-off" : ""}` }), index);
      for (const competence of subject.competences) {
        if (competence.place.grade > 5 || columnOf(competence.place) !== index) continue;
        const mark = this.markOf(this.competences.get(competence.id));
        if (can && this.state.editing === competence.id) {
          let closed = false;
          const close = (save) => {
            if (closed) return;
            closed = true;
            if (save) this.renameCompetence(competence, field.value);
            else {
              this.state.editing = null;
              this.draw();
              this.root.querySelector(`[data-competence="${competence.id}"]`)?.focus({ preventScroll: true });
            }
          };
          const field = h("textarea", {
            class: "sl-exam-board-competence-field",
            rows: "3",
            maxlength: "80",
            "data-competence-field": String(competence.id),
            "aria-label": t("exam.board.competenceName", { label: competence.label }),
            onBlur: () => close(true),
            onKeydown: (event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                close(true);
              } else if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                close(false);
              }
            },
          });
          field.value = competence.name;
          cell.append(field);
          continue;
        }
        cell.append(
          h(
            can ? "button" : "div",
            {
              ...(can ? { type: "button", title: t("exam.board.change") } : {}),
              class: `sl-exam-board-competence${competence.missing ? " is-missing" : ""}`,
              "data-competence": String(competence.id),
              "data-legal-of": String(competence.legalId ?? ""),
              onClick: can
                ? (event) => {
                    event.stopPropagation();
                    this.state.editing = competence.id;
                    this.draw();
                    const field = this.root.querySelector(`[data-competence-field="${competence.id}"]`);
                    field?.focus({ preventScroll: true });
                    field?.select();
                  }
                : null,
            },
            h("b", {}, competence.label),
            " ",
            competence.name,
            mark ? [" ", h("span", { class: "sl-exam-board-mark" }, mark)] : null,
            competence.missing ? [" ", h("span", { class: "sl-exam-board-mark is-missing", title: this.missingWhy(competence) }, icon("triangle-alert"), " ", t("exam.board.missing"))] : null
          )
        );
      }
    });
  }

  /** Why a competence is missing in the layer shown: the blocks that cover it there and are not used. */
  missingWhy(competence) {
    return t("exam.board.missingWhy", { blocks: (competence.missingBlocks ?? []).map((block) => `${block.title} (${block.reason === "left" ? t("exam.board.leftOut") : t("exam.board.notTaken")})`).join(", ") });
  }

  /** Places the key date's line and draws the arrows: every departure's, and the needs of the chosen block. */
  overlay() {
    const grid = this.root?.querySelector(".sl-exam-board-grid");
    if (!grid) return;
    const frame = grid.getBoundingClientRect();
    const line = grid.querySelector(".sl-exam-board-line");
    if (line && this.data.line) {
      const head = grid.querySelector(`.sl-exam-board-semester[data-column="${columnOf(this.data.line)}"]`).getBoundingClientRect();
      line.style.left = `${head.left - frame.left + this.data.line.share * head.width - 1}px`;
    }
    const links = grid.querySelector(".sl-exam-board-links");
    links.replaceChildren();
    const box = (element) => {
      const r = element.getBoundingClientRect();
      return { w: r.width, h: r.height, cx: r.left - frame.left + r.width / 2, cy: r.top - frame.top + r.height / 2 };
    };
    const edge = (r, tx, ty) => {
      const dx = tx - r.cx;
      const dy = ty - r.cy;
      if (!dx && !dy) return [r.cx, r.cy];
      const reach = Math.min(dx ? (r.w / 2 + 3) / Math.abs(dx) : Infinity, dy ? (r.h / 2 + 3) / Math.abs(dy) : Infinity);
      return [r.cx + dx * reach, r.cy + dy * reach];
    };
    const head = (x, y, angle, kind) => {
      const point = (back, off) => `${x - back * Math.cos(angle) + off * Math.sin(angle)},${y - back * Math.sin(angle) - off * Math.cos(angle)}`;
      return svg("polygon", { points: `${x},${y} ${point(10, 4.5)} ${point(10, -4.5)}`, class: `sl-exam-board-head ${kind}` });
    };
    const brickOf = (id) => grid.querySelector(`.sl-exam-board-brick[data-block="${id}"]`);
    // A departure: one curved arrow from the school's place to where the layer shown has the block.
    for (const marker of grid.querySelectorAll(".sl-exam-board-marker")) {
      const brick = brickOf(marker.dataset.marker);
      if (!brick) continue;
      const from = box(marker);
      const to = box(brick);
      const dx = to.cx - from.cx;
      const dy = to.cy - from.cy;
      const length = Math.hypot(dx, dy) || 1;
      const bow = Math.min(46, Math.max(22, length * 0.3));
      const cx = (from.cx + to.cx) / 2 + (dy / length) * bow;
      const cy = (from.cy + to.cy) / 2 - (dx / length) * bow - bow * 0.4;
      const [x1, y1] = edge(from, cx, cy);
      const [x2, y2] = edge(to, cx, cy);
      links.append(svg("path", { d: `M${x1},${y1} Q${cx},${cy} ${x2},${y2}`, class: "sl-exam-board-departure" }), head(x2, y2, Math.atan2(y2 - cy, x2 - cx), "is-departure"));
    }
    const chosen = this.state.block !== null ? this.blocks.get(this.state.block) : null;
    if (!chosen) return;
    const link = (needed, block) => {
      const a = brickOf(needed.id);
      const z = brickOf(block.id);
      if (!a || !z) return;
      const from = box(a);
      const to = box(z);
      const bad = this.relation(block, needed) !== "ok" && this.relation(block, needed) !== "same";
      const [x1, y1] = edge(from, to.cx, to.cy);
      const [x2, y2] = edge(to, from.cx, from.cy);
      links.append(svg("line", { x1, y1, x2, y2, class: `sl-exam-board-need${bad ? " is-bad" : ""}` }), head(x2, y2, Math.atan2(y2 - y1, x2 - x1), bad ? "is-bad" : "is-need"));
    };
    for (const needed of this.needsOf(chosen)) link(needed, chosen);
    for (const block of this.neededBy(chosen)) link(chosen, block);
  }

  // ------------------------------------------------------------- the sheet

  sheet() {
    const { state, data } = this;
    const chosen = state.block !== null ? this.blocks.get(state.block) : null;
    const subject = state.subject !== null ? data.subjects.find((each) => each.curriculumId === state.subject) : null;
    const content = chosen ? this.blockSheet(chosen) : subject ? this.subjectSheet(subject) : this.agreeSheet();
    return h("aside", { class: "sl-exam-board-sheet", "aria-label": t("exam.board.sheetName") }, content);
  }

  tile(subject) {
    return h("span", { class: "sl-exam-board-tile", "data-family": subject.family ?? "none" }, subject.name);
  }

  /** An entry that names a block and chooses it. */
  pickBlock(block, note = null, bad = false) {
    if (block.absent) return h("li", {}, h("span", { class: "sl-exam-board-pick is-absent" }, this.tile(block.subject), h("span", {}, block.title), h("span", { class: "sl-exam-board-where" }, t("exam.board.otherProgramme"))));
    return h(
      "li",
      {},
      h("button", { type: "button", class: "sl-exam-board-pick", "data-pick": String(block.id), onClick: () => this.choose({ block: block.id }, `[data-block="${block.id}"]`) }, this.tile(block.subject), h("span", {}, block.title), h("span", { class: "sl-exam-board-where" }, block.used === false ? this.unusedWord(block) : place(block))),
      note ? h("div", { class: `sl-exam-board-note${bad ? " is-bad" : ""}` }, bad ? [icon("triangle-alert"), " "] : null, note) : null
    );
  }

  listOf(heading, entries, empty) {
    return [h("h3", {}, `${heading} (${entries.length})`), entries.length === 0 ? h("p", { class: "sl-exam-quiet" }, empty) : h("ul", { class: "sl-exam-board-list" }, entries)];
  }

  /** What the session may change here, in a sentence. */
  rights() {
    const { may, subjects, shown } = this.data;
    if (this.school) return may.school ? t("exam.board.rightsSchoolAdmin") : t("exam.board.adminChanges");
    if (this.line) return may.subjects.length > 0 ? t("exam.board.rightsLine", { name: shown.name, subject: shown.subject }) : this.lineWho(shown);
    if (may.school) return t("exam.board.rightsClassAdmin", { name: this.className });
    const mine = subjects.filter((subject) => subject.mine).map((subject) => subject.name);
    return mine.length > 0 ? t("exam.board.rightsClassTeacher", { name: this.className, subjects: mine.join(", ") }) : t("exam.board.rightsClassNone", { name: this.className });
  }

  /** For a session that may not change the line shown: a name and a button that copy it into a line of its own. */
  copyOffer() {
    const { shown, may } = this.data;
    if (!this.line || may.subjects.length > 0) return null;
    const field = h("input", { type: "text", maxlength: "80", placeholder: t("exam.board.copyLineName"), "aria-label": t("exam.board.copyLineName"), "data-focus": "copy-line-name" });
    const send = () => this.copyLine({ id: shown.lineId, curriculumId: shown.curriculumId }, field.value);
    field.addEventListener("keydown", (event) => event.key === "Enter" && (event.preventDefault(), send()));
    return h("div", { class: "sl-exam-board-copy" }, h("p", { class: "sl-exam-quiet" }, t("exam.board.copyLineHint", { name: shown.name })), h("div", { class: "sl-exam-board-comp is-editing" }, field, button({ label: t("exam.board.copyLine"), class: "sl-exam-board-add", "data-focus": "copy-line", action: send })));
  }

  agreeSheet() {
    const { data } = this;
    const needEntry = (need, bad) => {
      const block = this.blocks.get(need.blockId);
      const needed = this.blocks.get(need.needsId);
      if (!block || !needed) return null;
      const told = { subject: needed.subject.name, title: needed.title, place: place(needed) };
      return this.pickBlock(block, bad ? t("exam.board.needsLater", told) : t("exam.board.needsSame", told), bad);
    };
    const all = [...this.blocks.values()];
    const moved = all.filter((block) => block.moved && block.used !== false);
    const taken = this.school ? [] : all.filter((block) => block.offered && block.used !== false);
    const left = all.filter((block) => !block.offered && block.used === false);
    const unusedEntry = (need) => {
      const block = this.blocks.get(need.blockId);
      const needed = this.blocks.get(need.needsId);
      if (!block || !needed) return null;
      return this.pickBlock(block, need.reason === "left" ? t("exam.board.needsLeft", { subject: needed.subject.name, title: needed.title, name: this.layerName }) : t("exam.board.needsNotTaken", { subject: needed.subject.name, title: needed.title, name: this.layerName }), true);
    };
    const unused = (data.states.unused ?? []).map(unusedEntry).filter(Boolean);
    return [
      h("h2", {}, t("exam.board.agree")),
      h("p", { class: "sl-exam-quiet" }, this.rights()),
      this.copyOffer(),
      this.listOf(t("exam.board.beforeNeeds"), data.states.before.map((need) => needEntry(need, true)).filter(Boolean), t("exam.board.beforeNeedsNone")),
      this.listOf(t("exam.board.sameSemester"), data.states.same.map((need) => needEntry(need, false)).filter(Boolean), t("exam.board.sameSemesterNone")),
      unused.length > 0 ? this.listOf(t("exam.board.unusedNeeds"), unused, "") : null,
      this.school
        ? null
        : this.listOf(
            t("exam.board.departures", { name: this.layerName }),
            [
              ...moved.map((block) => this.pickBlock(block, t("exam.board.departureBoth", { school: place(block.school), name: this.layerName, place: place(block) }))),
              ...taken.map((block) => this.pickBlock(block, t("exam.board.departureTaken", { name: this.layerName }))),
              ...left.map((block) => this.pickBlock(block, t("exam.board.departureLeft", { name: this.layerName, school: place(block.school) }))),
            ],
            t("exam.board.departuresNone", { name: this.layerName })
          ),
    ];
  }

  /** Whether a block's school place is brought forward or moved back against the regulation, in words; null when it is where the regulation names it or carries nothing. */
  shiftOf(block) {
    const required = block.competences.map((id) => this.competences.get(id)).filter((competence) => competence && competence.requiredGrade !== null);
    if (required.length === 0) return null;
    const forward = required.filter((competence) => block.school.grade < competence.requiredGrade).length;
    const back = required.filter((competence) => block.school.grade > competence.requiredGrade).length;
    if (forward === 0 && back === 0) return t("exam.board.asRegulation");
    if (forward === required.length) return t("exam.board.forward");
    if (back === required.length) return t("exam.board.back");
    return forward > 0 && back > 0 ? t("exam.board.partlyBoth") : forward > 0 ? t("exam.board.partlyForward") : t("exam.board.partlyBack");
  }

  legalPlace(legal) {
    return legal.semester === null || legal.semester === undefined ? t("exam.board.gradeWhole", { grade: legal.grade }) : place(legal);
  }

  blockSheet(block) {
    const { subject } = block;
    const can = this.can(subject);
    const canCover = this.canCompetences(subject);
    const carried = block.competences.map((id) => this.competences.get(id)).filter(Boolean);
    const legalIds = [...new Set(carried.map((competence) => competence.legalId))];
    const legal = subject.legalCompetences.filter((each) => legalIds.includes(each.id));
    const facts = [];
    const fact = (name, ...value) => facts.push(h("dt", {}, name), h("dd", {}, value));
    fact(t("exam.board.subject"), this.tile(subject), " ", subject.fullName);
    fact(t("exam.board.layerLaw"), legal.length === 0 ? t("exam.board.noLegal") : legal.map((each) => `${each.number} (${this.legalPlace(each)})`).join(", "));
    const shift = this.shiftOf(block);
    const unused = block.used === false;
    const act = (label, focus, action) => [" ", button({ label, class: "sl-exam-quiet-action", "data-focus": focus, action })];
    // In the school's standard or offered; for an offered block the school names no place, only what it is meant for.
    if (block.offered) fact(t("exam.board.layerSchool"), t("exam.board.isOffered", { place: place(block.school) }));
    else fact(t("exam.board.layerSchool"), place(block.school), shift ? `, ${shift}` : null);
    if (!this.school) {
      if (unused && block.offered) fact(this.layerName, t("exam.board.notTaken"), can ? act(t("exam.board.take"), "take", () => this.takeOffer(block)) : null);
      else if (unused) fact(this.layerName, t("exam.board.leftOut"), can ? act(t("exam.board.teachAgain"), "teach-again", () => this.teachAgain(block)) : null);
      else if (block.offered) fact(this.layerName, place(block), `, ${t("exam.board.takenWord")}`, can ? act(t("exam.board.giveBack"), "give-back", () => this.giveBack(block)) : null);
      else
        fact(
          this.layerName,
          place(block),
          block.moved ? `, ${t("exam.board.departs")}` : `, ${t("exam.board.follows")}`,
          block.moved && can ? act(t("exam.board.backToSchool"), "back-to-school", () => this.backToSchool(block)) : null,
          can ? act(t("exam.board.leaveOut"), "leave-out", () => this.leaveOut(block)) : null
        );
    }
    if (this.klass && !unused) {
      const held = block.held;
      fact(t("exam.board.heldBy"), held.total === 0 ? t("exam.board.nothingToHold") : t("exam.board.heldOf", { done: held.done, total: held.total }), held.state === "open" ? `, ${t("exam.board.stateOpen")}` : null);
      fact(t("exam.board.assessedBy"), block.assessed === null ? t("exam.board.noCompetences") : t("exam.board.assessedOf", { done: block.assessed.done, total: block.assessed.total }));
    }
    if (block.outside) fact(t("exam.board.tableOfLessons"), t("exam.board.outsideLong", { grade: block.grade }));
    const needs = this.needsOf(block);
    const neededBy = this.neededBy(block);
    const relationWord = { before: t("exam.board.relationLater"), same: t("exam.board.relationSame"), ok: t("exam.board.relationEarlier"), unused: t("exam.board.relationUnused", { name: this.layerName }) };
    const isBad = (relation) => relation === "before" || relation === "unused";
    const byWord = { before: t("exam.board.relationBeforeThis"), same: t("exam.board.relationSame"), ok: t("exam.board.relationAfterThis"), unused: t("exam.board.relationNeedsThis") };
    const removeNeed = (needed) =>
      this.data.may.school
        ? h("button", { type: "button", class: "sl-exam-icon-button", "aria-label": t("exam.board.removeNeed", { title: needed.title }), title: t("exam.board.removeNeed", { title: needed.title }), onClick: () => this.setNeeds(block, needs.filter((each) => each.id !== needed.id).map((each) => each.id)) }, icon("x"))
        : null;
    const needEntries = needs.map((needed) => {
      const entry = this.pickBlock(needed, unused ? null : relationWord[this.relation(block, needed)], isBad(this.relation(block, needed)));
      const remove = removeNeed(needed);
      if (remove) entry.firstChild.after(remove);
      entry.classList.add("sl-exam-board-need-entry");
      return entry;
    });
    const byLegal = [...legal, ...(carried.some((competence) => competence.legalId === null) ? [null] : [])];
    return [
      h("h2", {}, block.title),
      h("dl", { class: "sl-exam-board-facts" }, facts),
      h("p", { class: "sl-exam-quiet" }, !can ? this.whoCan(subject) : unused ? (this.school ? t("exam.board.howToStandard") : block.offered ? t("exam.board.howToTake") : t("exam.board.howToTeachAgain")) : t("exam.board.howToMove")),
      this.standardTools(block),
      h("p", {}, h("a", { href: `/exam/curricula/${subject.curriculumId}/grades/${block.school.grade}${barQuery()}` }, t("exam.board.openBlock", { grade: block.school.grade }))),
      this.listOf(t("exam.board.needs"), needEntries, t("exam.board.needsNone")),
      this.data.may.school ? this.needSearch(block, needs) : null,
      this.listOf(
        t("exam.board.neededBy"),
        neededBy.map((other) => this.pickBlock(other, other.used === false ? null : byWord[this.relation(other, block)], isBad(this.relation(other, block)))),
        t("exam.board.neededByNone")
      ),
      h("h3", {}, `${t("exam.board.competences")} (${carried.length})`),
      this.school ? this.inLines(subject) : null,
      this.school ? null : carried.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.board.carriesNone")) : h("ul", { class: "sl-exam-board-legal-list" }, byLegal.map((each) => this.legalItem(subject, each, { only: new Set(block.competences), open: true, add: false, block }))),
      canCover ? this.coverTools(block, subject) : null,
    ];
  }

  /**
   * For an admin on the school's board: an offered block into the school's
   * standard, and a block of the standard out of it - that one names first
   * the lines and classes that would stop teaching it (`state.out`).
   */
  standardTools(block) {
    if (!this.school || !this.data.may.school) return null;
    if (block.offered) return h("p", {}, button({ label: t("exam.board.intoStandard"), "data-focus": "into-standard", action: () => this.intoStandard(block, block.school) }), " ", h("span", { class: "sl-exam-quiet" }, t("exam.board.intoStandardHint", { place: place(block.school) })));
    const out = this.state.out?.block === block.id ? this.state.out : null;
    if (!out) return h("p", {}, button({ label: t("exam.board.outOfStandard"), class: "sl-exam-quiet-action", "data-focus": "out-of-standard", action: () => this.outOfStandard(block) }));
    const { lines, classes } = out.stops;
    const entries = [
      ...lines.map((line) => h("li", {}, t("exam.board.outLine", { name: line.name }), line.classes.length > 0 ? ` ${t("exam.board.outLineClasses", { classes: line.classes.map((klass) => klass.name.toUpperCase()).join(", ") })}` : null)),
      ...classes.map((klass) => h("li", {}, t("exam.board.outClass", { name: klass.name.toUpperCase() }))),
    ];
    return h(
      "div",
      { class: "sl-exam-board-back", role: "group", "aria-label": t("exam.board.outTitle", { title: block.title }) },
      h("p", {}, h("strong", {}, t("exam.board.outTitle", { title: block.title }))),
      entries.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.board.outStopsNone")) : [h("p", {}, t("exam.board.outStops")), h("ul", { class: "sl-exam-board-list" }, entries)],
      h("p", { class: "sl-exam-quiet" }, t("exam.board.outKeeps")),
      h("p", { class: "sl-exam-quiet" }, t("exam.frame.cannotBeUndone")),
      h(
        "div",
        { class: "sl-exam-board-back-actions" },
        button({ label: t("exam.board.outConfirm"), "data-focus": "out-confirm", action: () => this.outOfStandard(block, true) }),
        button({ label: t("exam.common.cancel"), class: "sl-exam-quiet-action", "data-focus": "out-cancel", action: () => this.choose({ block: block.id }, '[data-focus="out-of-standard"]') })
      )
    );
  }

  /** In a subject's sheet: the competences of the layer shown that no block it uses covers, each with the blocks that would. */
  missingList(subject) {
    const missing = subject.missing ?? [];
    if (this.school || missing.length === 0) return null;
    return [
      h("h3", {}, `${t("exam.board.missingHeading")} (${missing.length})`),
      h("p", { class: "sl-exam-quiet" }, t("exam.board.missingHint", { name: this.layerName })),
      h(
        "ul",
        { class: "sl-exam-board-legal-list sl-exam-board-missing" },
        missing.map((each) =>
          h(
            "li",
            { "data-missing": String(each.id) },
            h("div", { class: "sl-exam-board-comp" }, h("span", { class: "sl-exam-board-label" }, each.label), h("span", { class: "sl-exam-board-comp-text" }, each.name)),
            h("ul", { class: "sl-exam-board-list" }, each.blocks.map((block) => this.blocks.get(block.id)).filter(Boolean).map((block) => this.pickBlock(block)))
          )
        )
      ),
    ];
  }

  /** On the school's standard: that competences belong to lines, with the way to the default line's board. */
  inLines(subject) {
    const standard = subject.lines.find((line) => line.id === subject.defaultLineId) ?? null;
    return h("p", { class: "sl-exam-quiet" }, t("exam.board.competencesInLines"), " ", standard ? h("a", { href: this.lineHref(standard.id) }, t("exam.board.openDefaultLine", { name: standard.name })) : subject.lines.length > 0 ? t("exam.board.noDefaultLine") : t("exam.board.noLines"));
  }

  /** The means to add to what `block` covers: one of the layer's competences it does not cover yet, or a new one. */
  coverTools(block, subject) {
    const covered = new Set(block.competences);
    const free = subject.competences.filter((competence) => !covered.has(competence.id));
    const pick = h(
      "select",
      { class: "sl-exam-board-select", "data-focus": "cover-add", "aria-label": t("exam.board.coverAdd", { title: block.title }), disabled: free.length === 0, onChange: (event) => event.target.value && this.setCover(block, this.competences.get(Number(event.target.value)), true) },
      h("option", { value: "" }, free.length === 0 ? t("exam.board.coverAddNone") : t("exam.board.coverAddChoose")),
      free.map((competence) => h("option", { value: String(competence.id) }, `${competence.label} ${competence.name}`))
    );
    const legal = h(
      "select",
      { class: "sl-exam-board-select", "data-focus": "cover-new-legal", "aria-label": t("exam.board.coverNewLegal") },
      subject.legalCompetences.map((each) => h("option", { value: String(each.id) }, `${each.number} ${each.name}`))
    );
    const field = h("input", { type: "text", maxlength: "80", placeholder: t("exam.board.addCompetencePlaceholder"), "aria-label": t("exam.board.coverNew", { title: block.title }), "data-focus": "cover-new" });
    const send = () => this.addCompetence(subject, { id: Number(legal.value) }, field.value, block);
    field.addEventListener("keydown", (event) => event.key === "Enter" && (event.preventDefault(), send()));
    return h(
      "div",
      { class: "sl-exam-board-cover" },
      h("label", { class: "sl-exam-board-cover-row" }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.coverAdd", { title: block.title })), pick),
      subject.legalCompetences.length > 0
        ? h("div", { class: "sl-exam-board-cover-row", role: "group", "aria-label": t("exam.board.coverNew", { title: block.title }) }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.coverNew", { title: block.title })), legal, h("div", { class: "sl-exam-board-comp is-editing" }, field, button({ label: [icon("plus"), " ", t("exam.board.add")], class: "sl-exam-board-add", action: send })))
        : null
    );
  }

  /** For an admin: a search over the blocks of the programme's subjects that adds a need. */
  needSearch(block, needs) {
    const results = h("ul", { class: "sl-exam-board-list sl-exam-board-search-results" });
    const taken = new Set([block.id, ...needs.map((each) => each.id)]);
    const field = h("input", {
      type: "search",
      class: "sl-exam-board-search",
      placeholder: t("exam.board.addNeedPlaceholder"),
      "aria-label": t("exam.board.addNeed"),
      "data-focus": "need-search",
      onInput: () => {
        const words = field.value.trim().toLowerCase();
        const found = words === "" ? [] : [...this.blocks.values()].filter((other) => !taken.has(other.id) && `${other.subject.name} ${other.title}`.toLowerCase().includes(words)).slice(0, 8);
        results.replaceChildren(
          ...found.map((other) =>
            h(
              "li",
              {},
              h("button", { type: "button", class: "sl-exam-board-pick", onClick: () => this.setNeeds(block, [...needs.map((each) => each.id), other.id]) }, this.tile(other.subject), h("span", {}, other.title), h("span", { class: "sl-exam-board-where" }, place(other)))
            )
          ),
          ...(words !== "" && found.length === 0 ? [h("li", { class: "sl-exam-quiet" }, t("exam.board.addNeedNone"))] : [])
        );
      },
    });
    return h("div", { class: "sl-exam-board-add-need" }, h("label", {}, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.addNeed")), field), results);
  }

  /** The grades the blocks stand in, for a layer: `4.` or `4.–5.`. */
  gradesOf(blocks, layer) {
    if (blocks.length === 0) return t("exam.board.noBlock");
    const grades = blocks.map((block) => (layer === "school" ? block.school.grade : block.grade));
    const low = Math.min(...grades);
    const high = Math.max(...grades);
    return low === high ? `${low}.` : `${low}.–${high}.`;
  }

  /** A legal competence's state by the key date, as a word and its tone. */
  stateOf(blocks) {
    if (blocks.length === 0) return [t("exam.board.noBlock"), "none"];
    const assessed = blocks.filter((block) => block.assessed !== null);
    if (assessed.length > 0 && assessed.every((block) => block.assessed.state === "all")) return [t("exam.board.assessed"), "done"];
    if (blocks.some((block) => block.held.state === "open")) return [t("exam.board.stateOpen"), "late"];
    if (blocks.every((block) => block.held.state === "all" || block.held.state === "empty")) return [t("exam.board.stateHeld"), "done"];
    if (blocks.some((block) => block.held.done > 0)) return [t("exam.board.stateBegun"), "none"];
    return [t("exam.board.stateComing"), "none"];
  }

  /**
   * A legal competence in the sheet with its competences; `legal` null is
   * the group of those without one. `only` narrows to a block's; `open` shows
   * the competences at once; `add` offers a new one.
   */
  legalItem(subject, legal, { only = null, open = null, add = true, block = null } = {}) {
    const can = this.canCompetences(subject);
    const legalId = legal?.id ?? null;
    const isOpen = open ?? this.state.legal === legalId;
    const competences = subject.competences.filter((competence) => competence.legalId === legalId && (!only || only.has(competence.id)));
    const carriers = [...new Set(subject.competences.filter((competence) => competence.legalId === legalId).flatMap((competence) => competence.blocks))].map((id) => this.blocks.get(id)).filter(Boolean);
    const rows = competences.map((competence) => {
      const mark = this.markOf(this.competences.get(competence.id));
      const label = h("span", { class: "sl-exam-board-label" }, competence.label);
      const markTag = mark ? h("span", { class: "sl-exam-board-mark", title: competence.changed && competence.lineName ? t("exam.board.lineWording", { name: competence.lineName }) : null }, mark) : null;
      const row = { class: "sl-exam-board-comp", "data-comp": String(competence.id) };
      if (!(isOpen && can)) return h("div", row, label, h("span", { class: "sl-exam-board-comp-text" }, competence.name), markTag);
      const field = h("input", { type: "text", maxlength: "80", value: competence.name, "aria-label": t("exam.board.competenceName", { label: competence.label }), onChange: () => this.renameCompetence(competence, field.value) });
      // In a block's sheet a competence is taken out of what the block covers; it stays in the line. In a subject's sheet it is removed from the layer.
      const removeName = block
        ? t("exam.board.uncover", { label: competence.label, title: block.title })
        : this.line
          ? t("exam.board.removeCompetence", { name: competence.name })
          : t("exam.board.strikeCompetence", { name: competence.name, class: this.className });
      const remove = h("button", { type: "button", class: "sl-exam-icon-button", "aria-label": removeName, title: removeName, "data-remove-comp": String(competence.id), onClick: () => (block ? this.setCover(block, competence, false) : this.removeCompetence(competence)) }, icon("x"));
      return h("div", { ...row, class: `${row.class} is-editing` }, label, field, markTag, remove);
    });
    let adder = null;
    if (isOpen && can && add && legal) {
      const field = h("input", { type: "text", maxlength: "80", placeholder: t("exam.board.addCompetencePlaceholder"), "aria-label": t("exam.board.addCompetence", { number: legal.number }), "data-add-to": String(legal.id) });
      const send = () => this.addCompetence(subject, legal, field.value);
      field.addEventListener("keydown", (event) => event.key === "Enter" && (event.preventDefault(), send()));
      adder = h("div", { class: "sl-exam-board-comp is-editing" }, h("span", { class: "sl-exam-board-label" }), field, button({ label: [icon("plus"), " ", t("exam.board.add")], class: "sl-exam-board-add", action: send }));
    }
    const [word, tone] = this.klass ? this.stateOf(carriers) : ["", "none"];
    const head = legal
      ? [h("span", { class: "sl-exam-board-label" }, legal.number), " ", legal.name, word ? [" ", h("span", { class: `sl-exam-board-state is-${tone}` }, word)] : null]
      : t("exam.board.withoutLegal");
    const layers = legal
      ? h(
          "div",
          { class: "sl-exam-board-layers" },
          h("span", {}, h("b", {}, t("exam.board.layerLaw")), " ", this.legalPlace(legal)),
          h("span", {}, h("b", {}, t("exam.board.layerSchool")), " ", this.gradesOf(carriers, "school")),
          this.school ? null : h("span", {}, h("b", {}, this.layerName), " ", this.gradesOf(carriers, "class"), carriers.some((block) => block.moved) ? `, ${t("exam.board.departs")}` : null)
        )
      : null;
    const toggle = (focus) => this.choose({ subject: subject.curriculumId, legal: isOpen ? null : legalId }, focus);
    const editName = legal ? t("exam.board.editCompetences", { number: legal.number }) : t("exam.board.editCompetencesWithout");
    const item = h(
      "li",
      { "data-legal-item": String(legalId ?? "") },
      only
        ? h("div", { class: "sl-exam-board-legal is-plain" }, head)
        : h(
            "div",
            { class: "sl-exam-board-legal-head" },
            h("button", { type: "button", class: "sl-exam-board-legal", "aria-expanded": String(isOpen), "data-legal-toggle": String(legalId ?? ""), onClick: () => toggle(`[data-legal-toggle="${legalId ?? ""}"]`) }, icon(isOpen ? "chevron-down" : "chevron-right"), " ", head),
            can ? h("button", { type: "button", class: "sl-exam-icon-button sl-exam-board-legal-edit", "aria-pressed": String(isOpen), "aria-label": editName, title: editName, "data-legal-edit": String(legalId ?? ""), onClick: () => toggle(`[data-legal-edit="${legalId ?? ""}"]`) }, icon("pencil")) : null
          ),
      only ? null : layers,
      h("div", { class: "sl-exam-board-comps" }, rows, adder),
      isOpen && !only ? h("div", { class: "sl-exam-board-carriers" }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.carriedBy")), carriers.length === 0 ? h("span", { class: "sl-exam-quiet" }, ` ${t("exam.board.noBlock")}`) : h("ul", { class: "sl-exam-board-list" }, carriers.map((block) => this.pickBlock(block)))) : null
    );
    return this.highlights(item, legalId);
  }

  /** While the pointer or the focus stands on a legal competence or on one of its competences, the bricks that carry it are marked. */
  highlights(item, legalId) {
    const clear = () => {
      for (const element of this.root.querySelectorAll(".is-highlighted")) element.classList.remove("is-highlighted");
    };
    const show = (event) => {
      clear();
      const id = event.target.closest?.("[data-comp]")?.dataset.comp ?? null;
      const bricks = id ? `.sl-exam-board-brick[data-competences~="${id}"]` : `.sl-exam-board-brick[data-legal~="${legalId}"]`;
      const row = id ? `[data-competence="${id}"]` : `[data-legal-of="${legalId}"]`;
      if (!id && legalId === null) return;
      for (const element of this.root.querySelectorAll(`${bricks}, ${row}`)) element.classList.add("is-highlighted");
    };
    item.addEventListener("mouseover", show);
    item.addEventListener("focusin", show);
    item.addEventListener("mouseleave", clear);
    item.addEventListener("focusout", clear);
    return item;
  }

  /**
   * For a class: the line it follows in `subject`, or that it is planned for
   * itself, since when and copied from which line; and, for a session that
   * may change the subject there, the choice of a line with the proposed
   * first, and the way back with its confirmation.
   */
  followSheet(subject) {
    const { follows, proposed, lines } = subject;
    const told = follows.own
      ? follows.line.copiedFrom?.name
        ? t("exam.board.ownSince", { date: format.date(follows.line.cutAt), line: follows.line.copiedFrom.name })
        : t("exam.board.ownSinceNoLine", { date: format.date(follows.line.cutAt) })
      : follows.line === null
        ? t("exam.board.followsNone")
        : follows.chosen
          ? t("exam.board.followsLine", { line: follows.line.name, owners: this.ownersOf(follows.line) })
          : t("exam.board.followsDefault", { line: follows.line.name, owners: this.ownersOf(follows.line) });
    const parts = [h("h3", {}, t("exam.board.line")), h("p", { "data-follows": follows.own ? "own" : String(follows.line?.id ?? "") }, told, follows.own && follows.line.copiedFrom?.gone ? ` ${t("exam.board.lineGone")}` : null)];
    if (!subject.mine || lines.length === 0) return parts;
    const back = this.state.back?.subject === subject.curriculumId ? this.state.back : null;
    if (back) {
      const line = lines.find((each) => each.id === back.lineId);
      const { competences, places } = back.loses;
      const blocks = back.loses.blocks ?? [];
      const blockLoss = ({ offered, own, title }) => {
        if (offered) return own ? t("exam.board.backBlockTaken", { title }) : t("exam.board.backBlockNotTaken", { title });
        return own ? t("exam.board.backBlockTaught", { title }) : t("exam.board.backBlockLeft", { title });
      };
      parts.push(
        h(
          "div",
          { class: "sl-exam-board-back", role: "group", "aria-label": t("exam.board.backTitle", { line: line.name }) },
          h("p", {}, h("strong", {}, t("exam.board.backTitle", { line: line.name }))),
          h("p", {}, t("exam.board.backLoses", { name: this.className })),
          competences.length === 0 && places.length === 0 && blocks.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.board.backLosesNothing")) : null,
          competences.length > 0 ? h("ul", { class: "sl-exam-board-list" }, competences.map((each) => h("li", {}, t("exam.board.backCompetence", { name: each.name }), each.ticks > 0 ? ` ${t("exam.board.ticksGone", { count: each.ticks })}` : null))) : null,
          places.length > 0 ? h("ul", { class: "sl-exam-board-list" }, places.map((each) => h("li", {}, t("exam.board.backPlace", { title: each.title, own: place(each.own), line: place(each.line) })))) : null,
          blocks.length > 0 ? h("ul", { class: "sl-exam-board-list" }, blocks.map((each) => h("li", {}, blockLoss(each)))) : null,
          h("p", { class: "sl-exam-quiet" }, t("exam.frame.cannotBeUndone")),
          h(
            "div",
            { class: "sl-exam-board-back-actions" },
            button({ label: t("exam.board.backConfirm", { line: line.name }), "data-focus": "back-confirm", action: () => this.follow(subject, back.lineId, true) }),
            button({ label: t("exam.board.backCancel"), class: "sl-exam-quiet-action", "data-focus": "back-cancel", action: () => this.choose({ subject: subject.curriculumId, legal: this.state.legal }, '[data-focus="follow-line"]') })
          )
        )
      );
      return parts;
    }
    // The lines of the teachers the timetable names stand first.
    const first = new Set(proposed.map((line) => line.id));
    const option = (line) => h("option", { value: String(line.id), selected: !follows.own && follows.line?.id === line.id }, `${line.name} (${this.ownersOf(line)})`);
    const rest = lines.filter((line) => !first.has(line.id));
    const pick = h(
      "select",
      { class: "sl-exam-board-select", "data-focus": "follow-line", "aria-label": follows.own ? t("exam.board.backToLine") : t("exam.board.chooseLine") },
      follows.own || follows.line === null ? h("option", { value: "" }, t("exam.board.chooseLineNone")) : null,
      proposed.length > 0 ? h("optgroup", { label: t("exam.board.proposedLines") }, proposed.map(option)) : null,
      rest.length > 0 ? (proposed.length > 0 ? h("optgroup", { label: t("exam.board.otherLines") }, rest.map(option)) : rest.map(option)) : null
    );
    const send = () => pick.value && (follows.own || Number(pick.value) !== follows.line?.id) && this.follow(subject, Number(pick.value));
    parts.push(h("div", { class: "sl-exam-board-follow" }, h("label", { class: "sl-exam-board-cover-row" }, h("span", { class: "sl-exam-board-tool-name" }, follows.own ? t("exam.board.backToLine") : t("exam.board.chooseLine")), pick), button({ label: follows.own ? t("exam.board.backToLineDo") : t("exam.board.chooseLineDo"), "data-focus": "follow-do", action: send })));
    if (!follows.own) parts.push(h("p", { class: "sl-exam-quiet" }, t("exam.board.cutLooseHint", { name: this.className })));
    return parts;
  }

  subjectSheet(subject) {
    const taught = GRADES.filter((grade) => (subject.lessons[grade - 1] ?? 0) > 0);
    const without = subject.competences.some((competence) => competence.legalId === null);
    const can = this.canCompetences(subject);
    const ofLine = this.line && subject.curriculumId === this.data.shown.curriculumId;
    return [
      h("h2", {}, this.tile(subject), " ", subject.fullName || subject.name),
      this.klass ? this.followSheet(subject) : null,
      ofLine ? [h("h3", {}, t("exam.board.line")), h("p", {}, t("exam.board.lineOwners", { name: this.layerName, owners: this.ownersOf(this.data.shown) }), this.data.shown.default ? ` ${t("exam.board.lineIsDefault")}` : null), this.copyOffer()] : null,
      h(
        "dl",
        { class: "sl-exam-board-facts" },
        h("dt", {}, t("exam.board.taughtIn")),
        h("dd", {}, taught.map((grade) => t("exam.board.gradeLessons", { grade, lessons: subject.lessons[grade - 1] })).join(", "))
      ),
      this.school ? this.inLines(subject) : h("p", { class: "sl-exam-quiet" }, can ? t("exam.board.subjectEdit", { who: this.who }) : this.whoCan(subject)),
      h("p", {}, h("a", { href: `/exam/curricula/${subject.curriculumId}${barQuery()}` }, t("exam.board.openCurriculum", { name: subject.name }))),
      this.missingList(subject),
      h("h3", {}, `${t("exam.board.legalCompetences")} (${subject.legalCompetences.length})`),
      subject.legalCompetences.length === 0 && !without
        ? h("p", { class: "sl-exam-quiet" }, t("exam.board.legalNone"))
        : h("ul", { class: "sl-exam-board-legal-list" }, subject.legalCompetences.map((legal) => this.legalItem(subject, legal)), without ? this.legalItem(subject, null) : null),
      h("p", { class: "sl-exam-quiet" }, t("exam.board.legalElsewhere")),
    ];
  }
}

defineExamElement("class-curriculum", ClassCurriculumView);
