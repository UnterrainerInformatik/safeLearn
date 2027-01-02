/**
 * The first page of a curriculum (`curriculum-grades`, "The curriculum's
 * first page plans the subject over its grades"): one subject over all its
 * grades, built as the board of a class's curriculum is (`class-curriculum`):
 * a band with the page's settings, below it a grid with one column for each
 * semester of each grade - a row for what the regulation names, a row for
 * the competences where the school teaches them, a row for the blocks by
 * title alone - and a sheet at the side. The sheet tells where the school
 * departs from the regulation and lists the lesson plans; a legal competence
 * or a competence chosen in the grid opens there with its fields.
 *
 * A block is a brick without content here: it is added, renamed, moved and
 * removed, and leads to the page of its grade, where it is filled. The
 * offered blocks (`subject-blocks`) stand in a row of their own below the
 * school's standard, under the semester they are meant for; every teacher
 * adds, renames, moves and removes them, and each says whether the line
 * shown takes it. It moves
 * by dragging and with Alt and the arrow keys, up and down within its
 * semester and left and right to the neighbouring one; every move by
 * keyboard is announced (`planning-bricks`).
 *
 * On a narrow screen the table shows one grade at a time, chosen above it.
 *
 * All of this is the frame of the curriculum (`curriculum`): a session that
 * may not change it (`frame` of the answer) reads the page - blocks, legal
 * competences and competences as text, without the controls that add,
 * rename, move or remove them - and is told who changes it. The page also
 * leads to each study programme that holds the curriculum as a subject.
 */

import { announce, dangerButton, defineExamElement, examApi, h, pageHelp, saveOnChange, saveStatus, setApiView, t } from "./frame.js";
import { keepLine, lineChooser, lineNote, lineQuery } from "./line-chooser.js";
import { enableGridDrag, halfOf, nearestOf } from "./grid-drag.js";
import { brickKeys, quietText, settleBricks } from "./brick-keys.js";
import { icon } from "./icons.js";
import { barQuery } from "./bar.js";
import { CompetenceList, competenceName, competenceTexts, gradeName, hideTip, legalName, legalTextId, legalTip, competenceTip, textId, semesterName, shiftFrom, withLegal, withTip } from "./competences.js";
import { floorCountLine } from "./floor.js";
import { CurriculumView, frameNote, gradeHref, gradeLinks, openNoteOnClick, planningFlow, programmeHref } from "./curriculum.js";

const SEMESTERS = [1, 2];

class SubjectView extends CurriculumView {
  async load() {
    // Every answer of a write comes back as this page shows the curriculum.
    setApiView("subject");
    // Nothing is marked as changed here; the grades' pages do that.
    this.marks ??= { count: 0, read: async () => {} };
    const query = new URLSearchParams(lineQuery()).toString();
    const data = await examApi(`/curricula/${encodeURIComponent(this.params.curriculum)}/subject${query ? `?${query}` : ""}`);
    // Every request from now on names the line the page shows (`curriculum-lines`).
    keepLine(data);
    return data;
  }

  render(data) {
    this.data = data;
    this.keepFrame(data);
    withLegal(data.competences, data.legalCompetences);
    this.root ??= h("div", { class: "sl-exam sl-exam-curriculum sl-exam-subject sl-exam-board-page" });
    // The subject's colour family, kept over answers that do not name it.
    this.family = data.family ?? this.family ?? "none";
    this.status ??= saveStatus();
    this.open ??= new Set();
    // Grades added on the page that hold nothing yet.
    this.added ??= new Set();
    this.competences ??= new CompetenceList(this);
    // The tips of the competences name what is missing on the grades' pages only.
    this.ticks ??= { gaps: () => [] };
    this.draw();
    if (!this.dragging) {
      this.dragging = true;
      enableGridDrag(this.root, { sourceOf: (element) => this.sourceOf(element), targetAt: (x, y, item) => this.targetAt(x, y, item), drop: (item, element, zone) => this.dropAt(item, element, zone), scroller: () => this.root.querySelector(".sl-exam-subject-frame") });
      this.root.addEventListener("keydown", (event) => this.onKey(event));
      openNoteOnClick(this.root);
      brickKeys(this.root);
    }
    return this.root;
  }

  /** This page's line menu also starts a regulation for the curriculum (`regulations`). */
  get startsRegulations() {
    return true;
  }

  /** The grades the page shows: those that hold something and those added here, in order. */
  shownGrades() {
    return [...new Set([...(this.data.grades ?? []), ...this.added])].sort((a, b) => a - b);
  }

  /** The grade a narrow screen shows, and the one a competence without a legal competence is added to in a flat list. */
  get addGrade() {
    const grades = this.shownGrades();
    return grades.includes(this.current) ? this.current : grades[0] ?? null;
  }

  drawHeading() {
    super.drawHeading();
    this.help = pageHelp({ id: "subject", content: [h("p", {}, t("exam.subject.help")), h("p", {}, t("exam.subject.helpKeys")), ...planningFlow()] });
  }

  draw() {
    const { data } = this;
    this.drawHeading();
    const grades = this.shownGrades();
    const scroll = this.root.querySelector(".sl-exam-subject-frame");
    const at = scroll ? [scroll.scrollLeft, scroll.scrollTop] : null;
    this.settleChoice();
    const used = data.courses.length === 0 ? t("exam.curriculum.usedByNone") : t("exam.curriculum.usedBy", { courses: data.courses.map((course) => `${course.className.toUpperCase()} ${course.subject}`).join(", ") });
    // The band above the grid, as the board has it: the subject, the ways on and what is said of the whole curriculum.
    const toolbar = h(
      "div",
      { class: "sl-exam-toolbar sl-exam-board-tools sl-exam-curriculum-toolbar" },
      h("div", { class: "sl-exam-board-tool sl-exam-subject-tool-name" }, h("span", { class: "sl-exam-board-tile", "data-family": this.family }, data.name), this.fullNameLine()),
      h("a", { href: `/exam/curricula${barQuery()}`, class: "sl-exam-curriculum-back" }, t("exam.curriculum.allCurricula")),
      grades.length > 0 ? h("nav", { class: "sl-exam-board-tool sl-exam-grade-nav", "aria-label": t("exam.grades.heading") }, h("span", { class: "sl-exam-board-tool-name sl-exam-grade-nav-name" }, t("exam.grades.pages")), gradeLinks(data.id, grades)) : null,
      grades.length > 0 && this.frame ? this.gradeAdder(false) : null,
      this.programmeLinks(),
      // The line whose competences the page shows, the other lines, and what is done with a line.
      lineChooser(this),
      // What is below the floor in the line shown, with the ways to Coverage (`legal-competence-floor`); nothing at zero and without a line.
      floorCountLine(data.line ? data.floor : null, data.programmes ?? []),
      h("span", { class: "sl-exam-curriculum-used" }, used),
      // Deleting the curriculum is a write to the frame.
      this.frame ? dangerButton({ label: t("exam.curriculum.delete"), class: "sl-exam-curriculum-delete", ...this.deleteDanger() }) : null,
      h("span", { class: "sl-exam-toolbar-end sl-exam-curriculum-status" }, this.status),
      this.frameLine(),
      lineNote(data) ? frameNote(lineNote(data)) : null
    );
    // A subject that holds nothing yet says so and leads on to its legal competences (`exam-ui-conventions`).
    const first =
      grades.length === 0
        ? this.frame
          ? h("div", { class: "sl-exam-curriculum-first sl-exam-subject-first" }, h("p", {}, t("exam.subject.empty")), h("p", {}, this.gradeAdder(true)), h("p", { class: "sl-exam-quiet" }, t("exam.curriculum.firstStepAssistant")))
          : h("div", { class: "sl-exam-curriculum-first sl-exam-subject-first" }, h("p", {}, t("exam.subject.emptyRead")))
        : null;
    hideTip();
    const body = grades.length > 0 ? h("div", { class: "sl-exam-board-body sl-exam-subject-body" }, this.plan(grades), this.sheet()) : null;
    this.root.classList.toggle("is-empty", grades.length === 0);
    this.root.replaceChildren(...[this.help, toolbar, first, body, competenceTexts(data.competences ?? [], () => null, data.legalCompetences ?? [])].filter(Boolean));
    const fresh = this.root.querySelector(".sl-exam-subject-frame");
    if (at && fresh) [fresh.scrollLeft, fresh.scrollTop] = at;
    settleBricks(this.root);
  }

  // ------------------------------------------------------------ the sheet

  /**
   * What the sheet shows: nothing chosen, a legal competence (`{ legal }`) or
   * the competences without one that a grade teaches (`{ grade }`). A choice
   * whose legal competence is gone, or whose grade holds none any more, is
   * dropped; a focus key of a row of the list chooses the group that holds it,
   * so a change made in the sheet finds its row again.
   */
  settleChoice() {
    const { data } = this;
    // An address that names a legal competence opens it, once: Coverage leads here that way (`legal-competence-floor`).
    if (this.chosen === undefined) {
      const asked = new URLSearchParams(location.search).get("legal");
      this.chosen = /^[1-9]\d*$/.test(asked ?? "") ? { legal: Number(asked) } : null;
    }
    if (this.chosen?.legal !== undefined && !data.legalCompetences.some((legal) => legal.id === this.chosen.legal)) this.chosen = null;
    if (this.chosen?.grade !== undefined && !data.competences.some((competence) => competence.legalId === null && competence.taughtGrade === this.chosen.grade)) this.chosen = null;
  }

  /** Chooses what the sheet shows and draws; the focus goes to `focusKey`. */
  choose(chosen, focusKey = null) {
    this.chosen = chosen;
    this.take(this.data, focusKey ?? undefined);
  }

  /** The group that holds `competence`: its legal competence, or those without one of its grade. */
  groupOf(competence) {
    return competence.legalId !== null && competence.legalId !== undefined ? { legal: competence.legalId } : { grade: competence.taughtGrade };
  }

  /** The card the sheet was opened from, for the focus once it closes; its legal competence's card when that one is gone. */
  backKey() {
    const from = this.chosenFrom ?? null;
    if (from && this.root.querySelector(`[data-focus="${from}"]`)) return from;
    return this.chosen?.legal !== undefined ? `legal-pick-${this.chosen.legal}` : null;
  }

  isChosen(group) {
    return this.chosen !== null && this.chosen.legal === group.legal && this.chosen.grade === group.grade;
  }

  /** A change that moved a competence into another group takes the sheet along, so its row is still there. */
  take(curriculum, focusKey = this.focusKey()) {
    const moved = /^competence(?!-pick)(?:-[a-z]+)*-(\d+)$/.exec(focusKey ?? "");
    const competence = moved && this.chosen ? (curriculum.competences ?? []).find((each) => each.id === Number(moved[1])) : null;
    if (competence) this.chosen = this.groupOf(competence);
    // The first competence of a grade that had neither level: its group opens in the sheet, where the field for the next one stands.
    const added = /^new-competence-field-g(\d+)$/.exec(focusKey ?? "");
    if (added && (curriculum.competences ?? []).some((each) => each.legalId === null && each.taughtGrade === Number(added[1]))) this.chosen = { grade: Number(added[1]) };
    super.take(curriculum, focusKey);
  }

  onKey(event) {
    if (event.key !== "Escape" || this.chosen === null || event.defaultPrevented) return;
    if (!(event.target instanceof Element) || event.target.matches("input, textarea, select") || !event.target.closest(".sl-exam-subject-sheet, .sl-exam-subject-table")) return;
    event.preventDefault();
    this.choose(null, this.backKey());
  }

  sheet() {
    const { data, chosen } = this;
    const close = () =>
      h(
        "button",
        { type: "button", class: "sl-exam-icon-button sl-exam-subject-sheet-close", "data-focus": "sheet-close", "aria-label": t("exam.subject.sheetClose"), title: t("exam.subject.sheetClose"), onClick: () => this.choose(null, this.backKey()) },
        icon("x")
      );
    let content;
    if (chosen?.legal !== undefined) {
      const legal = data.legalCompetences.find((each) => each.id === chosen.legal);
      const ofGrade = data.legalCompetences.filter((each) => each.grade === legal.grade);
      content = [
        h("div", { class: "sl-exam-subject-sheet-head" }, h("h2", {}, t("exam.subject.sheetLegal")), close()),
        h("p", { class: "sl-exam-quiet sl-exam-subject-sheet-where" }, t("exam.grades.regulationOf", { grade: legal.grade })),
        h("section", { class: "sl-exam-competences" }, h("ol", { class: "sl-exam-legal-list", "data-grade": String(legal.grade) }, this.competences.group(legal, ofGrade.indexOf(legal), ofGrade))),
      ];
    } else if (chosen?.grade !== undefined) {
      const members = data.competences.filter((competence) => competence.legalId === null && competence.taughtGrade === chosen.grade);
      content = [
        h("div", { class: "sl-exam-subject-sheet-head" }, h("h2", {}, t("exam.subject.sheetUnlinked")), close()),
        h("p", { class: "sl-exam-quiet sl-exam-subject-sheet-where" }, gradeName(chosen.grade)),
        h("section", { class: "sl-exam-competences" }, h("ol", { class: "sl-exam-legal-list", "data-grade": String(chosen.grade) }, this.competences.unlinkedGroup(members, chosen.grade, this.competences.mayLine))),
      ];
    } else {
      const counts = [t("exam.legalCompetences.count", { count: data.legalCompetences.length }), t("exam.competences.chip", { count: data.competences.length })].join(", ");
      content = [
        h("h2", {}, t("exam.subject.sheetHeading")),
        h("p", { class: "sl-exam-subject-sheet-counts" }, counts),
        h("p", { class: "sl-exam-quiet" }, this.frame || this.competences.mayLine ? t("exam.subject.sheetHint") : t("exam.subject.sheetHintRead")),
        this.told(),
        this.lessonPlansByGrade(),
      ];
    }
    return h("aside", { class: `sl-exam-board-sheet sl-exam-subject-sheet${chosen ? " has-choice" : ""}`, "aria-label": t("exam.subject.sheetName") }, content);
  }

  /** The study programmes that hold this curriculum as a subject, each a link to its page with this subject chosen (`class-curriculum`); null without one. */
  programmeLinks() {
    const programmes = this.data.programmes ?? [];
    if (programmes.length === 0) return null;
    return h(
      "p",
      { class: "sl-exam-board-tool sl-exam-subject-programmes" },
      programmes.map((programme, index) => [index > 0 ? " · " : null, h("a", { href: programmeHref(programme.id, this.data.id), "data-programme": String(programme.id) }, t("exam.subject.inProgramme", { name: programme.name }))])
    );
  }

  /**
   * The way to add a grade: a field of the grades the page does not show yet.
   * The grade appears with the row that adds its first legal competence open,
   * the focus in it; it stays while the page is open and from then on once it
   * holds something.
   */
  gradeAdder(first) {
    const shown = new Set(this.shownGrades());
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((grade) => !shown.has(grade));
    if (free.length === 0) return null;
    const label = first ? t("exam.subject.firstGrade") : t("exam.subject.addGrade");
    const field = h(
      "select",
      { class: "sl-exam-subject-grade-adder", "data-focus": "add-grade", "aria-label": label },
      h("option", { value: "", selected: true }, first ? t("exam.subject.chooseGrade") : t("exam.subject.addGrade")),
      free.map((grade) => h("option", { value: String(grade) }, gradeName(grade)))
    );
    field.addEventListener("change", () => {
      if (field.value === "") return;
      const grade = Number(field.value);
      this.added.add(grade);
      this.current = grade;
      this.open.add(`new-legal-field-g${grade}`);
      this.take(this.data, `new-legal-field-g${grade}`);
      announce(t("exam.subject.gradeAdded", { grade }));
    });
    return first ? h("label", { class: "sl-exam-subject-first-grade" }, h("span", {}, label), " ", field) : field;
  }

  // ------------------------------------------------------------ the table

  /** The columns: one for each semester of each grade shown. */
  columns(grades = this.shownGrades()) {
    return grades.flatMap((grade) => SEMESTERS.map((semester) => ({ grade, semester })));
  }

  /** A grade and semester as the board writes them: `4 SS`, never `4.2`. */
  static placeShort({ grade, semester }) {
    return `${grade} ${semester === 1 ? t("exam.board.ws") : t("exam.board.ss")}`;
  }

  /** "Grade 4, second semester". */
  static placeName({ grade, semester }) {
    return t("exam.subject.place", { grade, semester: semesterName(semester) });
  }

  plan(grades) {
    const { data } = this;
    const current = this.addGrade;
    const columns = this.columns(grades);
    const other = (grade) => (grade === current ? "" : " is-other-grade");
    // On a narrow screen one grade at a time: its buttons stand above the table and are hidden where all grades fit.
    const tabs =
      grades.length > 1
        ? h(
            "div",
            { class: "sl-exam-subject-tabs", role: "group", "aria-label": t("exam.subject.showGrade") },
            grades.map((grade) =>
              h(
                "button",
                {
                  type: "button",
                  class: "sl-exam-action sl-exam-subject-tab",
                  "data-focus": `show-grade-${grade}`,
                  "aria-pressed": grade === current ? "true" : "false",
                  onClick: () => {
                    this.current = grade;
                    this.take(this.data, `show-grade-${grade}`);
                  },
                },
                gradeName(grade)
              )
            )
          )
        : null;
    const cell = (place, content, kind) => h("td", { class: `sl-exam-subject-cell is-${kind}${other(place.grade)}`, "data-grade": String(place.grade), "data-semester": String(place.semester) }, content);
    // A legal competence or a competence of the whole year stands in the first semester's column and says so.
    const semesterOf = (semester) => semester ?? 1;
    // What a grade is given anew stands at the foot of its first semester: a legal competence, and a competence of its own while it has neither.
    // A legal competence is added by who may change the frame, a competence by who may change the line shown.
    const adds = (place, may, ...rows) => (may && place.semester === 1 ? h("div", { class: "sl-exam-block-add sl-exam-subject-add" }, rows) : null);
    const regulation = (place) => {
      const members = data.legalCompetences.filter((legal) => legal.grade === place.grade && semesterOf(legal.semester) === place.semester);
      return [members.length === 0 ? null : h("ul", { class: "sl-exam-subject-list" }, members.map((legal) => this.legalLine(legal))), adds(place, this.frame, this.competences.addLegalRow(place.grade))];
    };
    const bare = (grade) => data.legalCompetences.every((legal) => legal.grade !== grade) && data.competences.every((competence) => competence.legalId !== null || competence.taughtGrade !== grade);
    const taught = (place) => {
      const members = data.competences.filter((competence) => competence.taughtGrade === place.grade && semesterOf(competence.semester) === place.semester);
      return [members.length === 0 ? null : h("ul", { class: "sl-exam-subject-list" }, members.map((competence) => this.competenceLine(competence))), bare(place.grade) ? adds(place, this.competences.mayLine, this.competences.addRow(null, place.grade)) : null];
    };
    const row = (key, name, hint, draw, kind) =>
      h("tr", { class: `sl-exam-subject-row is-${kind}`, "data-row": key }, h("th", { scope: "row", class: "sl-exam-subject-row-name" }, h("span", {}, name), h("span", { class: "sl-exam-subject-row-hint" }, hint)), columns.map((place) => cell(place, draw(place), kind)));
    const table = h(
      "table",
      { class: "sl-exam-table sl-exam-subject-table", "data-family": this.family },
      h("colgroup", {}, h("col", { class: "sl-exam-subject-col-name" }), columns.map(() => h("col", { class: "sl-exam-subject-col" }))),
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          h("td", { class: "sl-exam-subject-corner", rowspan: "2" }),
          grades.map((grade) => h("th", { scope: "colgroup", colspan: "2", class: `sl-exam-subject-grade${other(grade)}`, "data-grade": String(grade) }, h("a", { href: gradeHref(data.id, grade), title: t("exam.subject.openGrade", { grade }) }, gradeName(grade))))
        ),
        h("tr", {}, columns.map((place) => h("th", { scope: "col", class: `sl-exam-subject-semester${other(place.grade)}`, "data-grade": String(place.grade), "data-semester": String(place.semester), "aria-label": SubjectView.placeName(place) }, h("strong", {}, SubjectView.placeShort(place)), h("small", {}, place.semester === 1 ? t("exam.board.winter") : t("exam.board.summer")))))
      ),
      h(
        "tbody",
        {},
        row("regulation", t("exam.subject.rowRegulation"), t("exam.subject.rowRegulationHint"), regulation, "regulation"),
        row("taught", t("exam.subject.rowTaught"), t("exam.subject.rowTaughtHint"), taught, "taught"),
        row("blocks", t("exam.subject.rowBlocks"), t("exam.subject.rowBlocksHint"), (place) => this.blocksOf(place), "blocks"),
        row("offers", t("exam.subject.rowOffers"), t("exam.subject.rowOffersHint"), (place) => this.blocksOf(place, true), "offers")
      )
    );
    table.style.setProperty("--sl-exam-subject-columns", String(columns.length));
    return h("section", { class: "sl-exam-subject-plan", "aria-label": t("exam.subject.planHeading") }, tabs, h("div", { class: "sl-exam-board-scroll sl-exam-subject-frame", tabindex: "-1" }, table));
  }

  /** A legal competence where the regulation names it: its number and name, that it is of the whole year, where the school teaches it when that is elsewhere, and that it has no competence. */
  legalLine(legal) {
    const none = this.data.competences.every((competence) => competence.legalId !== legal.id);
    return h(
      "li",
      { class: `sl-exam-subject-legal${none ? " is-gap" : ""}${this.isChosen({ legal: legal.id }) ? " is-chosen" : ""}`, "data-legal": String(legal.id) },
      withTip(this.pick({ legal: legal.id }, `legal-pick-${legal.id}`, `legal-${legal.id}`, [h("span", { class: "sl-exam-competence-number" }, String(legal.number)), " ", legal.name], legalTextId(legal.id)), legalTip(legal)),
      legal.semester === null ? h("span", { class: "sl-exam-subject-more" }, t("exam.competences.year")) : null,
      legal.taughtGrade ? h("span", { class: "sl-exam-subject-more sl-exam-shift" }, t("exam.grades.taughtInSemester", { grade: legal.taughtGrade, semester: semesterName(legal.taughtSemester) })) : null,
      none ? h("span", { class: "sl-exam-subject-more sl-exam-legal-gap" }, icon("triangle-alert"), " ", t("exam.legalCompetences.gap")) : null
    );
  }

  /**
   * The name of a legal competence or a competence in the grid: a button that
   * opens its group in the sheet, the focus on its row there (`rowKey`), and
   * closes the sheet again when its group is the one shown.
   */
  pick(group, focusKey, rowKey, content, described) {
    const pressed = this.isChosen(group);
    // For a session that may not change the frame the row is text: the focus stays on the name.
    const to = this.frame ? rowKey : focusKey;
    return h("button", { type: "button", class: "sl-exam-subject-name", "data-focus": focusKey, "aria-pressed": String(pressed), "aria-describedby": described, onClick: () => (pressed ? this.choose(null, focusKey) : ((this.chosenFrom = focusKey), this.choose(group, to))) }, content);
  }

  /** A competence where the school teaches it: its label and name, that it is of the whole year, and that it is brought forward or taught later, with the regulation's grade. */
  competenceLine(competence) {
    return h(
      "li",
      { class: `sl-exam-subject-competence${competence.shift ? " is-shifted" : ""}${this.isChosen(this.groupOf(competence)) ? " is-chosen" : ""}`, "data-competence": String(competence.id) },
      withTip(this.pick(this.groupOf(competence), `competence-pick-${competence.id}`, `competence-${competence.id}`, [h("span", { class: "sl-exam-competence-number" }, competence.label), " ", competence.name], textId(competence.id)), competenceTip(competence)),
      competence.semester === null ? h("span", { class: "sl-exam-subject-more" }, t("exam.competences.year")) : null,
      competence.shift ? h("span", { class: "sl-exam-subject-more sl-exam-shift" }, shiftFrom(competence.shift, competence.requiredGrade)) : null
    );
  }

  // ------------------------------------------------------------ the blocks

  /** The blocks of the school's standard in a semester of a grade, or with `offered` the offered blocks meant for it. */
  blocksIn({ grade, semester }, offered = false) {
    return this.data.blocks.filter((block) => block.grade === grade && block.semester === semester && Boolean(block.offered) === offered);
  }

  /** The blocks of one semester of a grade as bricks, and the quiet row that adds one; with `offered` the offered blocks meant for it. */
  blocksOf(place, offered = false) {
    if (offered) return this.offersOf(place);
    const blocks = this.blocksIn(place);
    const key = `${place.grade}-${place.semester}`;
    // Adding a block is a write to the frame.
    const add = !this.frame ? null : this.footField({
      fieldKey: `new-block-field-${key}`,
      buttonKey: `new-block-${key}`,
      label: t("exam.subject.newBlock", { place: SubjectView.placeName(place) }),
      buttonLabel: t("exam.curriculum.addBlock"),
      buttonName: t("exam.subject.addBlockTo", { place: SubjectView.placeName(place) }),
      maxlength: 80,
      store: (title, focusKey, field) => this.change(`/curricula/${this.data.id}/blocks`, "POST", { ...place, title }, { focusKey, clear: field }),
    });
    return [
      h("ol", { class: "sl-exam-subject-blocks", "data-grade": String(place.grade), "data-semester": String(place.semester), "aria-label": t("exam.subject.blocksOf", { place: SubjectView.placeName(place) }) }, blocks.map((block) => this.brick(block, blocks))),
      add ? h("div", { class: "sl-exam-block-add sl-exam-subject-block-add" }, add) : null,
    ];
  }

  /** The offered blocks meant for one semester of a grade, and the row that offers one: every teacher's. */
  offersOf(place) {
    const blocks = this.blocksIn(place, true);
    const key = `${place.grade}-${place.semester}`;
    const add = this.footField({
      fieldKey: `new-offer-field-${key}`,
      buttonKey: `new-offer-${key}`,
      label: t("exam.subject.newOffer", { place: SubjectView.placeName(place) }),
      buttonLabel: t("exam.offers.add"),
      buttonName: t("exam.subject.addOfferTo", { place: SubjectView.placeName(place) }),
      maxlength: 80,
      store: (title, focusKey, field) => this.change(`/curricula/${this.data.id}/blocks`, "POST", { ...place, title, offered: true }, { focusKey, clear: field }),
    });
    return [
      h("ol", { class: "sl-exam-subject-blocks is-offers", "data-grade": String(place.grade), "data-semester": String(place.semester), "data-offered": "", "aria-label": t("exam.subject.offersOf", { place: SubjectView.placeName(place) }) }, blocks.map((block) => this.brick(block, blocks))),
      h("div", { class: "sl-exam-block-add sl-exam-subject-block-add" }, add),
    ];
  }

  /** What is announced once a block stands where the server put it. */
  movedWords(block, answer) {
    const now = answer.blocks.find((each) => each.id === block.id);
    if (!now) return "";
    const siblings = answer.blocks.filter((each) => each.grade === now.grade && each.semester === now.semester && Boolean(each.offered) === Boolean(now.offered));
    return t("exam.subject.blockMovedTo", { title: block.title, place: SubjectView.placeName(now), position: siblings.indexOf(now) + 1, count: siblings.length });
  }

  /** A block as a brick: its grip, its title, the way to its grade's page and its remove button; for a session that may not change the frame its title as text and the way alone. */
  brick(block, siblings) {
    // The block leads to the page of its grade, where it is filled.
    const fill = h("a", { class: "sl-exam-subject-block-open", href: `${gradeHref(this.data.id, block.grade)}#block-${block.id}`, "data-focus": `block-open-${block.id}`, "aria-label": t("exam.subject.openBlock", { title: block.title, grade: block.grade, count: block.items }) }, block.items === 0 ? t("exam.curriculum.blockEmpty") : t("exam.subject.blockItems", { count: block.items }));
    // Offered, and what the line shown does with the block: in words.
    const use = this.useWord(block);
    const useLine = use ? h("span", { class: "sl-exam-subject-more sl-exam-offer-use" }, use) : null;
    const kind = `sl-exam-brick sl-exam-subject-block${block.offered ? " is-offer" : ""}${block.left ? " is-left" : ""}`;
    const offered = block.offered ? "" : null;
    if (!this.mayBlock(block)) return h("li", { class: kind, "data-block": String(block.id), "data-brick": "block", "data-offered": offered, "aria-label": block.title }, h("span", { class: "sl-exam-block-title" }, block.title), useLine, fill);
    const url = `/curriculum-blocks/${block.id}`;
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-block-handle", "data-focus": `block-${block.id}`, "data-block-handle": String(block.id), "aria-label": t("exam.curriculum.blockHandle", { title: block.title }), title: t("exam.subject.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const options = { focusKey: `block-${block.id}`, told: (answer) => this.movedWords(block, answer) };
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const at = siblings.indexOf(block) + (event.key === "ArrowUp" ? -1 : 1);
        if (at < 0 || at >= siblings.length) return announce(t("exam.curriculum.cannotMove", { label: block.title }));
        return this.change(`${url}/move`, "PUT", { position: at }, options);
      }
      // To the neighbouring column, at its end: the second semester of grade 4 lies left of the first of grade 5.
      const columns = this.columns();
      const target = columns[columns.findIndex((place) => place.grade === block.grade && place.semester === block.semester) + (event.key === "ArrowLeft" ? -1 : 1)];
      if (!target) return announce(t("exam.curriculum.cannotMove", { label: block.title }));
      this.current = target.grade;
      return this.change(`${url}/move`, "PUT", { ...target, position: this.blocksIn(target, Boolean(block.offered)).length }, options);
    });
    const title = quietText({
      value: block.title,
      focusKey: `block-title-${block.id}`,
      open: this.open,
      brick: false,
      class: "sl-exam-block-title",
      name: t("exam.curriculum.blockTitleNamed", { title: block.title }),
      field: () => {
        const field = h("textarea", { rows: "1", maxlength: "80", class: "sl-exam-block-title-field", "data-focus": `block-title-${block.id}`, "aria-label": t("exam.curriculum.blockTitleOf", { title: block.title }) }, block.title);
        return saveOnChange(field, { save: (value) => examApi(url, { method: "PATCH", body: { title: value } }), check: (value) => (value.trim() === "" ? t("exam.curriculum.blockTitleMissing") : null), onSaved: (answer, value) => (block.title = value) });
      },
    });
    const heir = siblings[siblings.indexOf(block) + 1] ?? siblings[siblings.indexOf(block) - 1] ?? null;
    const removeLabel = t("exam.curriculum.removeItem", { label: block.title });
    const actions = h(
      "button",
      {
        type: "button",
        class: "sl-exam-icon-button sl-exam-subject-block-remove",
        "data-focus": `block-remove-${block.id}`,
        "aria-label": removeLabel,
        title: removeLabel,
        onClick: () => this.change(url, "DELETE", undefined, { focusKey: heir ? `block-${heir.id}` : `${block.offered ? "new-offer" : "new-block"}-${block.grade}-${block.semester}`, undoText: t("exam.curriculum.blockRemoved", { title: block.title }) }),
      },
      icon("x")
    );
    // Into the school's standard and out of it: the frame's, by a button of the brick.
    const standardLabel = block.offered ? t("exam.offers.intoStandardOf", { title: block.title }) : t("exam.offers.outOfStandardOf", { title: block.title });
    const standard = !this.frame
      ? null
      : h("button", { type: "button", class: "sl-exam-icon-button sl-exam-subject-block-remove sl-exam-subject-block-standard", "data-focus": `block-standard-${block.id}`, "aria-label": standardLabel, title: standardLabel, "aria-haspopup": block.offered ? null : "dialog", onClick: () => this.setOffered(block, !block.offered) }, icon(block.offered ? "arrow-up" : "arrow-down"));
    return h("li", { class: `${kind} is-movable`, "data-block": String(block.id), "data-brick": "block", "data-offered": offered, "aria-label": block.title }, handle, title, useLine, fill, standard, actions);
  }

  // ------------------------------------------------------------- dragging

  sourceOf(element) {
    // A block of the school's standard is moved by a session that may change the frame alone, an offered block by every teacher.
    const found = element.closest(".sl-exam-subject-block");
    const brick = found && (this.frame || found.dataset.offered !== undefined) ? found : null;
    if (brick) return { kind: "block", id: Number(brick.dataset.block), element: brick, label: brick.getAttribute("aria-label"), offered: brick.dataset.offered !== undefined };
    return super.sourceOf(element);
  }

  targetAt(x, y, dragged) {
    if (dragged.kind !== "block") return super.targetAt(x, y, dragged);
    const under = document.elementFromPoint(x, y);
    if (!under || !this.root.contains(under)) return null;
    const brick = under.closest(".sl-exam-subject-block");
    // A block moves among its like: within the school's standard, or within the row of offered blocks.
    if (brick) return Number(brick.dataset.block) === dragged.id || (brick.dataset.offered !== undefined) !== Boolean(dragged.offered) ? null : { element: brick, zone: halfOf(brick, y) };
    const list = under.closest(dragged.offered ? ".sl-exam-subject-cell.is-offers" : ".sl-exam-subject-cell.is-blocks")?.querySelector(".sl-exam-subject-blocks");
    if (!list) return null;
    const others = [...list.querySelectorAll(":scope > .sl-exam-subject-block")].filter((each) => Number(each.dataset.block) !== dragged.id);
    return nearestOf(others, y) ?? { element: list, zone: "into" };
  }

  dropAt(dragged, element, zone) {
    if (dragged.kind !== "block") return super.dropAt(dragged, element, zone);
    const list = zone === "into" ? element : element.closest(".sl-exam-subject-blocks");
    const others = [...list.querySelectorAll(":scope > .sl-exam-subject-block")].filter((each) => Number(each.dataset.block) !== dragged.id);
    const position = zone === "into" ? others.length : others.indexOf(element) + (zone === "after" ? 1 : 0);
    this.current = Number(list.dataset.grade);
    return this.change(`/curriculum-blocks/${dragged.id}/move`, "PUT", { grade: Number(list.dataset.grade), semester: Number(list.dataset.semester), position }, { focusKey: `block-${dragged.id}` });
  }

  // ------------------------------- where the school departs from the regulation

  /**
   * What each grade tells (`curriculum-grades`, "The first page tells where
   * the school departs from the regulation"), in sentences: for each legal
   * competence the regulation names for the grade which competences are
   * brought forward and which are taught later, that it has none, which no
   * page and no online test carries and which only a block of another grade
   * carries; and the competences taught in the grade that the regulation
   * names for another. A sign stands before what is missing, the words say it.
   */
  told() {
    const { data } = this;
    if ((data.told ?? []).length === 0 || data.legalCompetences.length + data.competences.length === 0) return null;
    const competence = (id) => data.competences.find((each) => each.id === id);
    const legalOf = (id) => data.legalCompetences.find((each) => each.id === id);
    const named = (id) => h("strong", {}, competenceName(competence(id)));
    const line = (kind, gap, ...words) => h("li", { class: `sl-exam-subject-told-line${gap ? " is-gap" : ""}`, "data-told": kind }, gap ? [icon("triangle-alert"), " "] : null, words);
    /** A sentence of the catalogue, written with `NAME` for its name, with `name` in bold there. */
    const NAME = "\u0000";
    const sentence = (text, name) => {
      const [before, after = ""] = text.split(NAME);
      return [before, name, after];
    };
    const grades = data.told.map((entry) => {
      const lines = entry.legal.flatMap((each) => [
        ...each.forward.map(({ id, grade }) => line("forward", false, sentence(t("exam.subject.toldForward", { grade, name: NAME }), named(id)))),
        ...each.back.map(({ id, grade }) => line("back", false, sentence(t("exam.subject.toldBack", { grade, name: NAME }), named(id)))),
        ...(each.none ? [line("none", true, sentence(t("exam.subject.toldNone", { name: NAME }), h("strong", {}, legalName(legalOf(each.id)))))] : []),
        ...each.uncarried.map((id) => line("uncarried", true, sentence(t("exam.subject.toldUncarried", { name: NAME }), named(id)))),
        // Covered only by blocks the line shown leaves out or does not take (`subject-blocks`): each named with why.
        ...(each.missing ?? []).map(({ id, blocks }) =>
          line("missing", true, sentence(t("exam.subject.toldMissing", { name: NAME, line: this.lineName() ?? "", blocks: blocks.map((block) => (block.reason === "left" ? t("exam.subject.toldMissingLeft", { title: block.title }) : t("exam.subject.toldMissingNotTaken", { title: block.title }))).join(", ") }), named(id)))
        ),
        ...each.elsewhere.map(({ id, block }) => line("elsewhere", true, sentence(t("exam.subject.toldElsewhere", { block: block.title, grade: block.grade, name: NAME }), named(id)))),
      ]);
      const fromOther = entry.fromOther.map(({ id, grade }) => line("from-other", false, sentence(t("exam.subject.toldFromOther", { grade, name: NAME }), named(id))));
      const all = [...lines, ...fromOther];
      return h(
        "section",
        { class: "sl-exam-subject-told-grade", "data-grade": String(entry.grade) },
        h("h3", {}, gradeName(entry.grade)),
        all.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.subject.toldNothing")) : h("ul", { class: "sl-exam-subject-told-list" }, all)
      );
    });
    return h("section", { class: "sl-exam-subject-told" }, h("h2", {}, t("exam.subject.toldHeading")), grades);
  }

  /** The curriculum's lesson plans, each with its grade; a new one is made on its grade's page. */
  lessonPlansByGrade() {
    const forecasts = this.data.forecasts ?? [];
    if (forecasts.length === 0) return null;
    return h(
      "section",
      { class: "sl-exam-curriculum-forecasts" },
      h("h2", {}, t("exam.forecast.listHeading")),
      h(
        "ul",
        { class: "sl-exam-forecast-list" },
        forecasts.map((forecast) =>
          h(
            "li",
            { "data-forecast": String(forecast.id) },
            h("a", { href: `/exam/forecasts/${forecast.id}${barQuery()}`, class: "sl-exam-forecast-link" }, forecast.name),
            h("span", { class: "sl-exam-forecast-grade" }, gradeName(forecast.grade)),
            h("span", { class: "sl-exam-forecast-courses" }, forecast.courses.length === 0 ? h("span", { class: "sl-exam-quiet" }, t("exam.forecast.chosenByNone")) : forecast.courses.map((course) => `${course.className.toUpperCase()} ${course.subject}`).join(", "))
          )
        )
      )
    );
  }
}

defineExamElement("subject", SubjectView);
