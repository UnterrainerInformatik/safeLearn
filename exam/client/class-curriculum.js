/**
 * The board of a study programme (`class-curriculum`): every subject of the
 * programme as a row, the ten semesters of the grades 1 to 5 as columns, each
 * block a brick in the semester it is taught in - for the school's standard
 * or for one class over its school years.
 *
 * Three layers show on a class's board: what the regulation names (in the
 * sheet), the school's standard, and the class, which holds only where it
 * departs. A block the class moved stands in the class's place and says
 * where the school has it; a marker stands in the school's place, and a
 * curved arrow leads from the one to the other.
 *
 * A brick moves to another semester of its subject's row by dragging
 * (`grid-drag.js`) and with Alt and the left or right arrow, one column at a
 * time; every move is saved as it is made, announced and offered to be taken
 * back. A brick is a button that chooses its block, so the keys are its own
 * and not those of `brick-keys.js`, whose bricks are list entries with a grip.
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

  /** The path of the board's data and of its writes: the class's, or the programme's for the school's standard. */
  get base() {
    return this.classId ? `/classes/${this.classId}/curriculum` : `/programmes/${this.programmeId}`;
  }

  /** The query a request carries: the key date, while it is not today. */
  get dateQuery() {
    return this.classId && this.date ? `?date=${this.date}` : "";
  }

  async load() {
    const query = new URLSearchParams(location.search);
    this.programmeId ??= Number(this.params.programme);
    this.shownClass ??= this.params.class ? Number(this.params.class) : null;
    if (this.state === undefined) {
      const id = (name) => (/^[1-9]\d*$/.test(query.get(name) ?? "") ? Number(query.get(name)) : null);
      this.state = { block: id("block"), subject: id("subject"), legal: id("legal"), fill: query.get("fill") === "assessed" ? "assessed" : "held", editing: null };
      this.date = /^\d{4}-\d{2}-\d{2}$/.test(query.get("date") ?? "") ? query.get("date") : null;
    }
    return examApi(this.classId ? `${this.base}${this.dateQuery}` : `${this.base}/board`);
  }

  render(data) {
    this.take(data);
    this.root ??= h("div", { class: "sl-exam sl-exam-board-page" });
    if (!this.wired) {
      this.wired = true;
      enableGridDrag(this.root, {
        sourceOf: (element) => this.sourceOf(element),
        targetAt: (x, y, item) => this.targetAt(x, y, item),
        drop: (item, element) => this.move(item.block, COLUMNS[Number(element.dataset.column)]),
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
      for (const block of subject.blocks) this.blocks.set(block.id, { ...block, subject });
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

  /** The name of whose layer is shown, as a sentence names it. */
  get who() {
    return this.school ? t("exam.board.theSchool") : t("exam.board.theClass", { name: this.data.shown.name.toUpperCase() });
  }

  get className() {
    return this.school ? null : this.data.shown.name.toUpperCase();
  }

  /** Whether the session changes the layer shown for `subject`. */
  can(subject) {
    return this.school ? this.data.may.school : subject.mine;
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

  /** Where `block` stands to a block it needs: `before` what it needs, in the `same` semester, or `ok`. */
  relation(block, needed) {
    if (needed.absent || block.absent) return "ok";
    const gap = columnOf(needed) - columnOf(block);
    return gap > 0 ? "before" : gap === 0 ? "same" : "ok";
  }

  isBefore(block) {
    return this.data.states.before.some((need) => need.blockId === block.id);
  }

  // ------------------------------------------------------------- the address

  /** Writes what is shown and chosen into the page's address, so a link opens the same view. */
  remember() {
    const query = new URLSearchParams(location.search);
    const set = (name, value) => (value === null || value === undefined ? query.delete(name) : query.set(name, String(value)));
    set("block", this.state.block);
    set("subject", this.state.subject);
    set("legal", this.state.subject !== null ? this.state.legal : null);
    set("date", this.classId ? this.date : null);
    set("fill", this.state.fill === "assessed" && this.classId ? "assessed" : null);
    const text = query.toString();
    history.replaceState(history.state, "", `${location.pathname}${text ? `?${text}` : ""}`);
  }

  choose(next, focus = null) {
    this.state = { ...this.state, block: null, subject: null, legal: null, editing: null, ...next };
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
      const text = typeof done === "function" ? done(answer) : done;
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
      this.take(await examApi(this.classId ? `${this.base}${this.dateQuery}` : `${this.base}/board`));
      this.draw();
    } catch (error) {
      refusalNotice(refusal(error));
    }
  }

  /** Moves `block` to `to` in the layer shown; a place that cannot take it changes nothing. */
  move(block, to) {
    if (!to || !this.can(block.subject) || (block.subject.lessons[to.grade - 1] ?? 0) === 0 || columnOf(to) === columnOf(block)) return null;
    const done = () => (this.school ? t("exam.board.movedSchool", { title: block.title, place: place(to) }) : t("exam.board.movedClass", { title: block.title, name: this.className, place: place(to) }));
    this.state = { ...this.state, block: block.id, subject: null, legal: null };
    return this.write(`${this.base}/blocks/${block.id}`, "PUT", { grade: to.grade, semester: to.semester }, { done, focus: `[data-block="${block.id}"]` });
  }

  backToSchool(block) {
    return this.write(`${this.base}/blocks/${block.id}`, "PUT", { school: true }, { done: () => t("exam.board.backDone", { title: block.title, place: place(block.school) }), focus: `[data-block="${block.id}"]` });
  }

  renameCompetence(competence, name) {
    const text = name.trim();
    this.state.editing = null;
    if (text === "" || text === competence.name) return this.draw();
    const done = this.school ? t("exam.board.competenceSavedSchool") : competence.own ? t("exam.board.competenceSaved") : t("exam.board.competenceChanged", { name: this.className });
    return this.write(`${this.base}/competences/${competence.id}`, "PATCH", { name: text }, { done });
  }

  removeCompetence(competence) {
    const done = () =>
      this.school ? t("exam.board.competenceRemovedSchool", { name: competence.name }) : competence.own ? t("exam.board.competenceRemovedOwn", { name: competence.name }) : t("exam.board.competenceStruck", { name: this.className });
    return this.write(`${this.base}/competences/${competence.id}`, "DELETE", undefined, { done });
  }

  returnCompetence(competence) {
    return this.write(`${this.base}/competences/${competence.id}`, "PATCH", { school: true }, { done: t("exam.board.competenceReturned") });
  }

  addCompetence(subject, legal, name) {
    const text = name.trim();
    if (text === "") return null;
    return this.write(`${this.base}/subjects/${subject.curriculumId}/competences`, "POST", { name: text, legalId: legal.id }, { done: this.school ? t("exam.board.competenceAddedSchool") : t("exam.board.competenceAdded", { name: this.className }), focus: `[data-add-to="${legal.id}"]` });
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
    const cell = document.elementFromPoint(x, y)?.closest?.(".sl-exam-board-cell[data-column]");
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
    const to = COLUMNS[columnOf(block) + step];
    if (!to || (block.subject.lessons[to.grade - 1] ?? 0) === 0) return announce(t("exam.board.noFurther", { title: block.title }));
    return this.move(block, to);
  }

  /** Who changes the layer shown for `subject`, for a session that does not. */
  whoCan(subject) {
    if (this.school) return t("exam.board.adminChanges");
    return t("exam.board.teacherChanges", { subject: subject.name, name: this.className });
  }

  // ------------------------------------------------------------------- draw

  draw() {
    const scroll = this.root.querySelector(".sl-exam-board-scroll");
    const at = scroll ? [scroll.scrollLeft, scroll.scrollTop] : null;
    const { data } = this;
    const heading = this.school ? t("exam.board.headingSchool", { programme: data.programme.name }) : t("exam.board.headingClass", { name: this.className });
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
    const shownClass = !this.school && !data.classes.some((klass) => klass.id === data.shown.classId) ? [{ id: data.shown.classId, name: data.shown.name }] : [];
    const layers = h(
      "select",
      {
        class: "sl-exam-board-select",
        "data-focus": "layer",
        onChange: (event) => (location.href = event.target.value === "school" ? `/exam/programmes/${data.programme.id}${barQuery()}` : `/exam/classes/${event.target.value}/curriculum`),
      },
      h("option", { value: "school", selected: this.school }, t("exam.board.schoolStandard")),
      [...shownClass, ...data.classes].map((klass) => h("option", { value: String(klass.id), selected: klass.id === data.shown.classId }, klass.name.toUpperCase()))
    );
    const held = this.school ? [] : data.shown.years.filter((year) => year.yearId !== null);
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
    if (this.school) date.setAttribute("disabled", "");
    const range = h("input", {
      type: "range",
      class: "sl-exam-board-range",
      disabled: this.school || held.length === 0,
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
      h("button", { type: "button", class: "sl-exam-action", disabled: this.school, "aria-pressed": String(this.state.fill === mode), "data-focus": `fill-${mode}`, onClick: () => this.choose({ ...this.pick(), fill: mode }, `[data-focus="fill-${mode}"]`) }, label);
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
        button({ label: t("exam.board.today"), disabled: this.school || (data.date ?? data.today) === data.today, "data-focus": "today", action: () => ((this.date = null), this.refresh()) })
      ),
      h("div", { class: "sl-exam-board-tool", role: "group", "aria-label": t("exam.board.fillShows") }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.fillShows")), h("div", { class: "sl-exam-switch sl-exam-board-fill" }, fill("held", t("exam.board.held")), fill("assessed", t("exam.board.assessed")))),
      this.school ? h("p", { class: "sl-exam-quiet sl-exam-board-no-calendar" }, t("exam.board.noCalendar")) : null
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
      const year = this.school ? null : data.shown.years.find((each) => each.grade === column.grade);
      const runs = !this.school && data.shown.today && columnOf(data.shown.today) === index;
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
          h("small", {}, subject.fullName, subject.mine && !this.data.may.school ? h("span", { class: "sl-exam-board-mine" }, t("exam.board.yourSubject")) : null)
        ),
        -1
      );
      COLUMNS.forEach((column, index) => {
        const off = (subject.lessons[column.grade - 1] ?? 0) === 0;
        const cell = put(h("div", { class: `sl-exam-board-cell${column.semester === 1 ? " is-first" : ""}${off ? " is-off" : ""}`, "data-subject": String(subject.curriculumId), "data-column": String(index), "data-family": subject.family ?? "none" }), index);
        const here = subject.blocks.filter((block) => block.grade <= 5 && columnOf(block) === index);
        if (off && here.length === 0) cell.append(h("span", { class: "sl-exam-visually-hidden" }, t("exam.board.notTaught")));
        for (const block of here) cell.append(this.brick(this.blocks.get(block.id), chosen, related));
        // The school's place of a block the class moved away from here.
        for (const block of subject.blocks) {
          if (block.moved && columnOf(block.school) === index) cell.append(h("div", { class: "sl-exam-board-marker", "data-marker": String(block.id) }, t("exam.board.marker", { title: block.title, name: this.className, place: place(block) })));
        }
      });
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

  brick(block, chosen, related) {
    const { subject } = block;
    const can = this.can(subject);
    const marks = [];
    let tick = null;
    let share = 0;
    if (!this.school) {
      const told = this.state.fill === "held" ? block.held : block.assessed;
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
    const isChosen = chosen?.id === block.id;
    const legal = new Set(block.competences.map((id) => this.competences.get(id)?.legalId).filter((id) => id !== null && id !== undefined));
    return h(
      "button",
      {
        type: "button",
        class: `sl-exam-board-brick${isChosen ? " is-chosen" : ""}${related.has(block.id) ? " is-related" : ""}${can ? "" : " is-fixed"}`,
        "data-block": String(block.id),
        "data-draggable": can ? "" : null,
        "data-competences": block.competences.join(" "),
        "data-legal": [...legal].join(" "),
        style: `--sl-exam-board-share: ${share}%`,
        "aria-pressed": String(isChosen),
        "aria-keyshortcuts": can ? "Alt+ArrowLeft Alt+ArrowRight" : null,
        "aria-label": t("exam.board.brickName", { subject: subject.name, title: block.title, place: place(block) }),
        onClick: (event) => {
          event.stopPropagation();
          this.choose(isChosen ? {} : { block: block.id }, `[data-block="${block.id}"]`);
        },
      },
      h("span", { class: "sl-exam-board-brick-title" }, tick ? h("span", { class: "sl-exam-board-done", title: tick }, icon("circle-check"), h("span", { class: "sl-exam-visually-hidden" }, `${tick}: `)) : null, block.title),
      marks.length > 0 ? h("span", { class: "sl-exam-board-brick-marks" }, marks) : null
    );
  }

  /** What marks a competence the class changed or added, in words with the class's name; null for one that is the school's. */
  markOf(competence) {
    if (this.school) return null;
    if (competence.struck) return t("exam.board.markStruck", { name: this.className });
    if (competence.own) return t("exam.board.markOwn", { name: this.className });
    if (competence.changed) return t("exam.board.markChanged", { name: this.className });
    return null;
  }

  /** The row of the chosen subject's competences, each in the semester of the block that carries it. */
  competenceRow(subject, put) {
    const can = this.can(subject);
    put(h("div", { class: "sl-exam-board-competences-head" }, h("strong", {}, t("exam.board.competences")), h("small", {}, can ? t("exam.board.competencesEdit") : t("exam.board.competencesRead"))), -1);
    COLUMNS.forEach((column, index) => {
      const off = (subject.lessons[column.grade - 1] ?? 0) === 0;
      const cell = put(h("div", { class: `sl-exam-board-cell sl-exam-board-competence-cell${column.semester === 1 ? " is-first" : ""}${off ? " is-off" : ""}` }), index);
      for (const competence of subject.competences) {
        if (competence.struck || competence.place.grade > 5 || columnOf(competence.place) !== index) continue;
        const mark = this.markOf(competence);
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
              class: "sl-exam-board-competence",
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
            mark ? [" ", h("span", { class: "sl-exam-board-mark" }, mark)] : null
          )
        );
      }
    });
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
    // A departure: a curved arrow from the school's place to the class's.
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
      const bad = this.relation(block, needed) === "before";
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
      h("button", { type: "button", class: "sl-exam-board-pick", "data-pick": String(block.id), onClick: () => this.choose({ block: block.id }, `[data-block="${block.id}"]`) }, this.tile(block.subject), h("span", {}, block.title), h("span", { class: "sl-exam-board-where" }, place(block))),
      note ? h("div", { class: `sl-exam-board-note${bad ? " is-bad" : ""}` }, bad ? [icon("triangle-alert"), " "] : null, note) : null
    );
  }

  listOf(heading, entries, empty) {
    return [h("h3", {}, `${heading} (${entries.length})`), entries.length === 0 ? h("p", { class: "sl-exam-quiet" }, empty) : h("ul", { class: "sl-exam-board-list" }, entries)];
  }

  /** What the session may change here, in a sentence. */
  rights() {
    const { may, subjects } = this.data;
    if (this.school) return may.school ? t("exam.board.rightsSchoolAdmin") : t("exam.board.adminChanges");
    if (may.school) return t("exam.board.rightsClassAdmin", { name: this.className });
    const mine = subjects.filter((subject) => subject.mine).map((subject) => subject.name);
    return mine.length > 0 ? t("exam.board.rightsClassTeacher", { name: this.className, subjects: mine.join(", ") }) : t("exam.board.rightsClassNone", { name: this.className });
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
    const moved = [...this.blocks.values()].filter((block) => block.moved);
    return [
      h("h2", {}, t("exam.board.agree")),
      h("p", { class: "sl-exam-quiet" }, this.rights()),
      this.listOf(t("exam.board.beforeNeeds"), data.states.before.map((need) => needEntry(need, true)).filter(Boolean), t("exam.board.beforeNeedsNone")),
      this.listOf(t("exam.board.sameSemester"), data.states.same.map((need) => needEntry(need, false)).filter(Boolean), t("exam.board.sameSemesterNone")),
      this.school
        ? null
        : this.listOf(
            t("exam.board.departures", { name: this.className }),
            moved.map((block) => this.pickBlock(block, t("exam.board.departureBoth", { school: place(block.school), name: this.className, place: place(block) }))),
            t("exam.board.departuresNone", { name: this.className })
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
    const carried = block.competences.map((id) => this.competences.get(id)).filter(Boolean);
    const legalIds = [...new Set(carried.map((competence) => competence.legalId))];
    const legal = subject.legalCompetences.filter((each) => legalIds.includes(each.id));
    const facts = [];
    const fact = (name, ...value) => facts.push(h("dt", {}, name), h("dd", {}, value));
    fact(t("exam.board.subject"), this.tile(subject), " ", subject.fullName);
    fact(t("exam.board.layerLaw"), legal.length === 0 ? t("exam.board.noLegal") : legal.map((each) => `${each.number} (${this.legalPlace(each)})`).join(", "));
    const shift = this.shiftOf(block);
    fact(t("exam.board.layerSchool"), place(block.school), shift ? `, ${shift}` : null);
    if (!this.school) {
      fact(
        this.className,
        place(block),
        block.moved ? `, ${t("exam.board.departs")}` : `, ${t("exam.board.follows")}`,
        block.moved && can ? [" ", button({ label: t("exam.board.backToSchool"), class: "sl-exam-quiet-action", "data-focus": "back-to-school", action: () => this.backToSchool(block) })] : null
      );
      const held = block.held;
      fact(t("exam.board.heldBy"), held.total === 0 ? t("exam.board.nothingToHold") : t("exam.board.heldOf", { done: held.done, total: held.total }), held.state === "open" ? `, ${t("exam.board.stateOpen")}` : null);
      fact(t("exam.board.assessedBy"), block.assessed === null ? t("exam.board.noCompetences") : t("exam.board.assessedOf", { done: block.assessed.done, total: block.assessed.total }));
    }
    if (block.outside) fact(t("exam.board.tableOfLessons"), t("exam.board.outsideLong", { grade: block.grade }));
    const needs = this.needsOf(block);
    const neededBy = this.neededBy(block);
    const relationWord = { before: t("exam.board.relationLater"), same: t("exam.board.relationSame"), ok: t("exam.board.relationEarlier") };
    const removeNeed = (needed) =>
      this.data.may.school
        ? h("button", { type: "button", class: "sl-exam-icon-button", "aria-label": t("exam.board.removeNeed", { title: needed.title }), title: t("exam.board.removeNeed", { title: needed.title }), onClick: () => this.setNeeds(block, needs.filter((each) => each.id !== needed.id).map((each) => each.id)) }, icon("x"))
        : null;
    const needEntries = needs.map((needed) => {
      const entry = this.pickBlock(needed, relationWord[this.relation(block, needed)], this.relation(block, needed) === "before");
      const remove = removeNeed(needed);
      if (remove) entry.firstChild.after(remove);
      entry.classList.add("sl-exam-board-need-entry");
      return entry;
    });
    const byLegal = [...legal, ...(carried.some((competence) => competence.legalId === null) ? [null] : [])];
    return [
      h("h2", {}, block.title),
      h("dl", { class: "sl-exam-board-facts" }, facts),
      h("p", { class: "sl-exam-quiet" }, can ? t("exam.board.howToMove") : this.whoCan(subject)),
      h("p", {}, h("a", { href: `/exam/curricula/${subject.curriculumId}/grades/${block.school.grade}${barQuery()}` }, t("exam.board.openBlock", { grade: block.school.grade }))),
      this.listOf(t("exam.board.needs"), needEntries, t("exam.board.needsNone")),
      this.data.may.school ? this.needSearch(block, needs) : null,
      this.listOf(
        t("exam.board.neededBy"),
        neededBy.map((other) => this.pickBlock(other, this.relation(other, block) === "before" ? t("exam.board.relationBeforeThis") : this.relation(other, block) === "same" ? t("exam.board.relationSame") : t("exam.board.relationAfterThis"), this.relation(other, block) === "before")),
        t("exam.board.neededByNone")
      ),
      h("h3", {}, `${t("exam.board.competences")} (${carried.length})`),
      carried.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.board.carriesNone")) : h("ul", { class: "sl-exam-board-legal-list" }, byLegal.map((each) => this.legalItem(subject, each, { only: new Set(block.competences), open: true, add: false }))),
    ];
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
  legalItem(subject, legal, { only = null, open = null, add = true } = {}) {
    const can = this.can(subject);
    const legalId = legal?.id ?? null;
    const isOpen = open ?? this.state.legal === legalId;
    const competences = subject.competences.filter((competence) => competence.legalId === legalId && (!only || only.has(competence.id)));
    const carriers = [...new Set(subject.competences.filter((competence) => competence.legalId === legalId).flatMap((competence) => competence.blocks))].map((id) => this.blocks.get(id)).filter(Boolean);
    const rows = competences.map((competence) => {
      const mark = this.markOf(competence);
      const label = h("span", { class: "sl-exam-board-label" }, competence.label);
      const markTag = mark ? h("span", { class: "sl-exam-board-mark" }, mark) : null;
      const row = { class: `sl-exam-board-comp${competence.struck ? " is-struck" : ""}`, "data-comp": String(competence.id) };
      if (!(isOpen && can)) return h("div", row, label, h("span", { class: "sl-exam-board-comp-text" }, competence.name), markTag);
      const schoolName = { name: competence.schoolName ?? competence.name };
      const backName = competence.struck ? t("exam.board.takeUpAgain", schoolName) : t("exam.board.backToWording", schoolName);
      const back = !this.school && (competence.struck || competence.changed) ? h("button", { type: "button", class: "sl-exam-icon-button", "aria-label": backName, title: backName, onClick: () => this.returnCompetence(competence) }, icon("history")) : null;
      if (competence.struck) return h("div", { ...row, class: `${row.class} is-editing` }, label, h("span", { class: "sl-exam-board-comp-text" }, competence.name), markTag, back);
      const field = h("input", { type: "text", maxlength: "80", value: competence.name, "aria-label": t("exam.board.competenceName", { label: competence.label }), onChange: () => this.renameCompetence(competence, field.value) });
      const removeName = this.school || competence.own ? t("exam.board.removeCompetence", { name: competence.name }) : t("exam.board.strikeCompetence", { name: competence.name, class: this.className });
      const remove = h("button", { type: "button", class: "sl-exam-icon-button", "aria-label": removeName, title: removeName, onClick: () => this.removeCompetence(competence) }, icon("x"));
      return h("div", { ...row, class: `${row.class} is-editing` }, label, field, markTag, back, remove);
    });
    let adder = null;
    if (isOpen && can && add && legal) {
      const field = h("input", { type: "text", maxlength: "80", placeholder: t("exam.board.addCompetencePlaceholder"), "aria-label": t("exam.board.addCompetence", { number: legal.number }), "data-add-to": String(legal.id) });
      const send = () => this.addCompetence(subject, legal, field.value);
      field.addEventListener("keydown", (event) => event.key === "Enter" && (event.preventDefault(), send()));
      adder = h("div", { class: "sl-exam-board-comp is-editing" }, h("span", { class: "sl-exam-board-label" }), field, button({ label: [icon("plus"), " ", t("exam.board.add")], class: "sl-exam-board-add", action: send }));
    }
    const [word, tone] = this.school ? ["", "none"] : this.stateOf(carriers);
    const head = legal
      ? [h("span", { class: "sl-exam-board-label" }, legal.number), " ", legal.name, word ? [" ", h("span", { class: `sl-exam-board-state is-${tone}` }, word)] : null]
      : t("exam.board.withoutLegal");
    const layers = legal
      ? h(
          "div",
          { class: "sl-exam-board-layers" },
          h("span", {}, h("b", {}, t("exam.board.layerLaw")), " ", this.legalPlace(legal)),
          h("span", {}, h("b", {}, t("exam.board.layerSchool")), " ", this.gradesOf(carriers, "school")),
          this.school ? null : h("span", {}, h("b", {}, this.className), " ", this.gradesOf(carriers, "class"), carriers.some((block) => block.moved) ? `, ${t("exam.board.departs")}` : null)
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

  subjectSheet(subject) {
    const taught = GRADES.filter((grade) => (subject.lessons[grade - 1] ?? 0) > 0);
    const without = subject.competences.some((competence) => competence.legalId === null);
    return [
      h("h2", {}, this.tile(subject), " ", subject.fullName || subject.name),
      h(
        "dl",
        { class: "sl-exam-board-facts" },
        h("dt", {}, t("exam.board.taughtIn")),
        h("dd", {}, taught.map((grade) => t("exam.board.gradeLessons", { grade, lessons: subject.lessons[grade - 1] })).join(", "))
      ),
      h("p", { class: "sl-exam-quiet" }, this.can(subject) ? t("exam.board.subjectEdit", { who: this.who }) : this.whoCan(subject)),
      h("p", {}, h("a", { href: `/exam/curricula/${subject.curriculumId}${barQuery()}` }, t("exam.board.openCurriculum", { name: subject.name }))),
      h("h3", {}, `${t("exam.board.legalCompetences")} (${subject.legalCompetences.length})`),
      subject.legalCompetences.length === 0 && !without
        ? h("p", { class: "sl-exam-quiet" }, t("exam.board.legalNone"))
        : h("ul", { class: "sl-exam-board-legal-list" }, subject.legalCompetences.map((legal) => this.legalItem(subject, legal)), without ? this.legalItem(subject, null) : null),
      h("p", { class: "sl-exam-quiet" }, t("exam.board.legalElsewhere")),
    ];
  }
}

defineExamElement("class-curriculum", ClassCurriculumView);
