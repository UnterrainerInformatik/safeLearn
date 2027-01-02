/**
 * The curricula's pages (`curriculum`, curriculum-and-lesson-plan design D1,
 * D7): `<sl-exam-curricula>` lists them and creates one, `<sl-exam-curriculum>`
 * edits one - its name, its blocks under the two semesters, and their items:
 * pages of the corpus with their kind and a note, texts and dividers.
 *
 * Every change is saved as it is made; the server answers the curriculum,
 * which is drawn anew with the focus put back where it was and what was typed
 * and not sent kept. Removing an item or a block offers Undo, and the focus
 * stays in the list; deleting the curriculum asks in the danger dialog,
 * naming its lesson plans and the courses that use it. Blocks and items are
 * reordered by dragging (`grid-drag.js`) and by Alt with the arrow keys on
 * their handle or on the item, and a move by key is announced. A refusal
 * stands in the notice layer at the window's lower edge.
 *
 * An item is a brick in its kind's colour (planning-bricks), grabbed anywhere
 * but its fields, links and buttons; a block's head counts what it holds.
 *
 * A curriculum's page lists its lesson plans (the code's forecasts,
 * several-lesson-plans D5) with the courses that chose each, and creates a
 * new one. A lesson plan's link names the reader's own course when exactly
 * one of them chose it, so its page opens with that course in the bar.
 *
 * Pages that are gone are counted in their block's head and above the
 * semesters, and another page is chosen on the brick; blocks fold to their
 * head, remembered in this browser; a curriculum without a block opens with
 * its first step (planning-page-insights D10). What was added or changed since
 * the reader's last visit is marked (`change-marks.js`).
 *
 * The page of a grade is built as the board is (`class-curriculum`): a band
 * with the page's settings, the two semesters side by side as columns that
 * scroll under their heads, and a sheet at the side. A brick names the
 * competences ticked on it; its mark opens their boxes in the sheet
 * (`competences.js`). With nothing chosen the sheet shows the grade's
 * competences with what is missing for each, the lesson plans and what is
 * still to assess. The competences themselves are changed on the subject's
 * first page (`subject.js`).
 *
 * A page and an online test stand in their block as part of the standard or
 * as an offer (`block-page-offers`). With a line shown, each says in words
 * whether that line uses it; who may change the line - or, on a page opened
 * for a course, the teacher of the subject in that class - takes an offer,
 * gives it back, leaves a page of the standard out and uses it again there.
 * Every teacher adds an offer and changes what an item is. A block's head,
 * the hints and "Still to assess" count what the line shown uses.
 *
 * The frame of a curriculum - its names, its blocks, its competences and
 * that it exists - is an admin's (`curriculum`, class-curriculum design 6).
 * Every answer says with `frame` whether the session may change it; without
 * it the pages show the frame as text, draw none of its controls and say who
 * changes it. Items, notes, ticks, online tests, test slides and lesson plans
 * stay every teacher's.
 */

import { announce, button, clearRefusals, countedAsSaving, dangerButton, openDanger, defineExamElement, ExamElement, examApi, setApiView, focusField, h, keepUnsent, menu, openDialog, pageHelp, refusal, refusalNotice, saveOnChange, saveStatus, t, undoNotice } from "./frame.js";
import { keepLine, lineChooser, lineNote, lineQuery, showLine } from "./line-chooser.js";
import { enableGridDrag, halfOf, nearestOf } from "./grid-drag.js";
import { brickKeys, controlName, nameHeading, quietText, settleBricks, storeOnLeave } from "./brick-keys.js";
import { pickHandout, pickPages } from "./handout-picker.js";
import { openNewOnlineTest, openPlannedSettings, plannedIcon } from "./planned.js";
import { plannedKindName } from "./planned-words.js";
import { icon } from "./icons.js";
import { barQuery } from "./bar.js";
import { regulationsHref } from "./regulations.js";
import { CompetenceList, competenceName, competenceTexts, competenceTip, CompetenceTicks, gradeName, groupsOf, hideTip, legalName, textId, withLegal, withTip } from "./competences.js";
import { kindBadge } from "./kind-badge.js";
import { isUsed, openCompetenceIds, stillToAssess, testHintOf } from "./slide-groups.js";
import { slideMark, slideWords } from "./slides.js";
import { ChangeMarks } from "./change-marks.js";

export { kindBadge };

/** Whether an item names a page that no longer exists. */
const isGone = (item) => item.kind === "page" && item.dead === true;

/**
 * The way from curriculum to lesson plan to lesson log, and why there are
 * three: the same explanation in the help of every planning page, so a
 * reader meets it wherever they start.
 */
export function planningFlow() {
  const step = (name, text) => h("li", {}, h("strong", {}, name), " – ", text);
  return [
    h("p", {}, t("exam.curriculum.flowIntro")),
    h(
      "ol",
      { class: "sl-exam-planning-flow" },
      step(t("exam.curriculum.flowCurriculumName"), t("exam.curriculum.flowCurriculum")),
      step(t("exam.curriculum.flowLessonPlanName"), t("exam.curriculum.flowLessonPlan")),
      step(t("exam.curriculum.flowLessonLogName"), t("exam.curriculum.flowLessonLog"))
    ),
    h("p", {}, t("exam.curriculum.flowWhy")),
  ];
}

/** A page item or entry: its kind, its name as a link, or the dead mark with its stored path; `mark` stands after either. */
export function pageLine(page, mark = null) {
  if (page.dead) {
    return h(
      "span",
      { class: "sl-exam-page is-dead" },
      h("span", { class: "sl-exam-dead-mark" }, t("exam.curriculum.dead")),
      " ",
      mark,
      h("code", { class: "sl-exam-dead-path" }, page.path)
    );
  }
  const name = page.href ? h("a", { href: page.href, class: "sl-exam-page-link" }, page.name) : h("span", { class: "sl-exam-page-name" }, page.name);
  return h("span", { class: "sl-exam-page" }, kindBadge(page.materialKind), " ", mark, name);
}

/**
 * A click on a brick that is no drag and hits none of its controls opens its
 * text shown as text (planning-quiet-editing D1), else its note's field
 * (planning-bricks D7): the way to them for a pointer, beside Enter and F2 for
 * the keyboard. The swallowed click that ends a drag opens nothing.
 */
export function openNoteOnClick(root) {
  root.addEventListener("click", (event) => {
    if (event.target.closest("a, button, input, textarea, select, label, .sl-exam-ticks")) return;
    const brick = event.target.closest(".sl-exam-brick");
    const quiet = brick?.querySelector("[data-quiet]");
    if (quiet?.openQuiet && quiet.closest(".sl-exam-brick") === brick) {
      quiet.openQuiet();
      return;
    }
    const field = brick?.querySelector(".sl-exam-item-note, .sl-exam-plan-note-field");
    if (field && document.activeElement !== field) focusField(field);
  });
}

/** What kind of brick an item or entry is (planning-bricks): a page, a dead page, or a text. */
export function brickOf(entry) {
  if (entry.kind === "text") return "text";
  // An online test (assessments-from-planning D2), in the colour of a test's sitting.
  if (entry.kind === "onlinetest" || entry.kind === "planned") return entry.kind;
  // A homework's or project's hand-out or due brick (lesson-log-tasks D7): one colour, told apart in words.
  if (entry.kind === "task") return "task";
  return entry.dead ? "dead" : "page";
}

/**
 * A block's head tells what it holds (`curriculum`): the number of pages of
 * each kind, in the kind's colour with its letters, of texts and, set apart,
 * of pages that are gone; an empty block says so.
 *
 * The pages and online tests counted are those the line shown uses
 * (`block-page-offers`): with a line (`withLine`) the head says beside them
 * how many offers that line does not take and how many pages it leaves out;
 * without one it counts the standard and says how many offers the block holds.
 */
function blockCounts(block, withLine = false) {
  const kinds = new Map();
  let texts = 0;
  const tests = block.items.filter((item) => item.kind === "onlinetest" && isUsed(item)).length;
  for (const item of block.items) {
    if (item.kind === "text") texts += 1;
    else if (item.kind === "page" && !item.dead && item.materialKind && isUsed(item)) kinds.set(item.materialKind, (kinds.get(item.materialKind) ?? 0) + 1);
  }
  const parts = [...kinds].map(([kind, count]) => h("span", { class: "sl-exam-block-count" }, `${count} `, kindBadge(kind)));
  if (tests > 0) parts.push(h("span", { class: "sl-exam-block-count is-online-test" }, t("exam.planned.countOnlineTests", { count: tests })));
  if (texts > 0) parts.push(h("span", { class: "sl-exam-block-count is-text" }, t("exam.curriculum.countText", { count: texts })));
  const unused = (reason) => block.items.filter((item) => !isUsed(item) && item.reason === reason).length;
  const offers = unused("notTaken");
  const left = unused("left");
  if (offers > 0) parts.push(h("span", { class: "sl-exam-block-count is-not-taken" }, withLine ? t("exam.pageOffers.countNotTaken", { count: offers }) : t("exam.pageOffers.countOffers", { count: offers })));
  if (left > 0) parts.push(h("span", { class: "sl-exam-block-count is-left" }, t("exam.pageOffers.countLeft", { count: left })));
  const gone = block.items.filter(isGone).length;
  if (gone > 0) parts.push(h("span", { class: "sl-exam-block-count is-gone" }, t("exam.curriculum.goneIn", { count: gone })));
  if (block.items.length === 0) parts.push(h("span", { class: "sl-exam-block-count is-empty" }, t("exam.curriculum.blockEmpty")));
  return h("span", { class: "sl-exam-block-counts", role: "group", "aria-label": t("exam.curriculum.blockCounts") }, parts);
}

/** The line that says who changes the frame, for a session that does not (`curriculum`). */
export const frameNote = (text) => h("p", { class: "sl-exam-frame-note" }, text);

/** The page of a study programme, where its curricula stand side by side (`class-curriculum`); `subject` chooses one of them there. */
export function programmeHref(programmeId, subject = null) {
  const bar = barQuery();
  return subject === null ? `/exam/programmes/${programmeId}${bar}` : `/exam/programmes/${programmeId}?subject=${encodeURIComponent(subject)}${bar.replace(/^\?/, "&")}`;
}

/** The page of one grade of a curriculum (`curriculum-grades`). */
export const gradeHref = (curriculumId, grade) => `/exam/curricula/${curriculumId}/grades/${grade}${barQuery()}`;

/** A curriculum's grades as links to their pages, "4, 5" spoken as "Grade 4", "Grade 5"; `current` is the one shown, no link. */
export function gradeLinks(curriculumId, grades, current = null) {
  return h(
    "span",
    { class: "sl-exam-grade-links" },
    grades.map((grade) =>
      grade === current
        ? h("span", { class: "sl-exam-grade-link is-current", "aria-current": "page", "aria-label": gradeName(grade) }, String(grade))
        : h("a", { class: "sl-exam-grade-link", href: gradeHref(curriculumId, grade), "aria-label": gradeName(grade), title: gradeName(grade) }, String(grade))
    )
  );
}

// ------------------------------------------------------------------ the list

class CurriculaView extends ExamElement {
  async load() {
    return examApi("/curricula");
  }

  render({ curricula, frame = false, programmes = [] }) {
    const name = h("input", { type: "text", maxlength: "80", required: true, class: "sl-exam-curricula-name", "aria-label": t("exam.curriculum.newName") });
    const message = h("p", { class: "sl-exam-message", role: "alert", hidden: true });
    const create = async (event) => {
      event.preventDefault();
      message.hidden = true;
      try {
        const created = await examApi("/curricula", { method: "POST", body: { name: name.value } });
        window.location.assign(`/exam/curricula/${created.id}${barQuery()}`);
      } catch (error) {
        message.textContent = refusal(error);
        message.hidden = false;
        name.focus();
      }
    };
    // Creating a curriculum is a write to the frame: without it the page says who creates one.
    const form = frame
      ? h(
          "form",
          { class: "sl-exam-curricula-create", onSubmit: create },
          h("label", { for: "sl-exam-curricula-new" }, t("exam.curriculum.newName")),
          h("div", { class: "sl-exam-field-line" }, Object.assign(name, { id: "sl-exam-curricula-new" }), button({ label: t("exam.curriculum.create"), kind: "primary", type: "submit" })),
          message
        )
      : frameNote(t("exam.curriculum.frameNoteList"));
    // The study programmes, each leading to the page that shows its curricula side by side; nothing without one.
    const boards =
      programmes.length === 0
        ? null
        : h(
            "p",
            { class: "sl-exam-curricula-programmes" },
            h("span", { class: "sl-exam-quiet" }, t("exam.curriculum.programmes")),
            programmes.map((programme) => [" ", h("a", { href: programmeHref(programme.id), "data-programme": String(programme.id) }, programme.name)]),
            " · ",
            h("a", { href: regulationsHref(programmes[0].id), "data-to-regulations": "" }, t("exam.pages.regulations"))
          );
    const help = pageHelp({ id: "curricula", content: [h("p", {}, t("exam.curriculum.listHelp")), ...planningFlow()] });
    if (curricula.length === 0) {
      return h("div", { class: "sl-exam sl-exam-curricula" }, help, boards, h("p", { class: "sl-exam-empty" }, frame ? t("exam.curriculum.empty") : t("exam.curriculum.emptyRead")), form);
    }
    const rows = curricula.map((curriculum) =>
      h(
        "tr",
        { "data-curriculum": String(curriculum.id) },
        h("th", { scope: "row" }, h("a", { href: `/exam/curricula/${curriculum.id}${barQuery()}` }, curriculum.name), curriculum.fullName ? [" ", h("span", { class: "sl-exam-curricula-full-name" }, curriculum.fullName)] : null),
        h("td", { class: "sl-exam-curricula-grades" }, (curriculum.grades ?? []).length === 0 ? h("span", { class: "sl-exam-quiet" }, t("exam.grades.none")) : gradeLinks(curriculum.id, curriculum.grades)),
        h("td", { class: "sl-exam-number" }, String(curriculum.items), curriculum.gone > 0 ? [" ", h("span", { class: "sl-exam-curricula-gone" }, t("exam.curriculum.gonePages", { count: curriculum.gone }))] : null),
        h("td", { class: "sl-exam-number sl-exam-curricula-plans" }, String(curriculum.lessonPlans)),
        h("td", {}, curriculum.courses.length === 0 ? h("span", { class: "sl-exam-quiet" }, t("exam.curriculum.noCourses")) : curriculum.courses.map((course) => `${course.className.toUpperCase()} ${course.subject}`).join(", "))
      )
    );
    return h(
      "div",
      { class: "sl-exam sl-exam-curricula" },
      help,
      boards,
      h(
        "table",
        { class: "sl-exam-table sl-exam-curricula-table" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("exam.curriculum.name")), h("th", { scope: "col" }, t("exam.grades.heading")), h("th", { scope: "col" }, t("exam.curriculum.items")), h("th", { scope: "col" }, t("exam.curriculum.lessonPlans")), h("th", { scope: "col" }, t("exam.curriculum.courses")))),
        h("tbody", {}, rows)
      ),
      form
    );
  }
}

// ------------------------------------------------------------- one curriculum

/** The page of one grade of a curriculum (`curriculum-grades`): its blocks with their items, its lesson plans, the competences taught in it. */
export class CurriculumView extends ExamElement {
  async load() {
    this.marks ??= new ChangeMarks({ kind: "curriculum", id: this.params.curriculum, view: this });
    // The marks first: what is written between the two is marked by the next reading.
    await this.marks.read();
    // Every answer of a write comes back as this page shows the curriculum: one grade of it.
    setApiView(`grade ${this.params.grade}`);
    const query = new URLSearchParams({ grade: this.params.grade, ...lineQuery() });
    const data = await examApi(`/curricula/${encodeURIComponent(this.params.curriculum)}?${query}`);
    // Every request from now on names the line the page shows (`curriculum-lines`).
    keepLine(data);
    return data;
  }

  /** The page of another grade, for the names in the list of competences. */
  gradeHref(grade) {
    return gradeHref(this.data.id, grade);
  }

  /**
   * Remembers from an answer whether the session may change the frame
   * (`curriculum`): the frame's controls are drawn from it. An answer that
   * does not say keeps what the last one said; before any, nobody may.
   */
  keepFrame(answer) {
    if (typeof answer?.frame === "boolean") this.frame = answer.frame;
    this.frame ??= false;
  }

  /** Whether the session changes `block`: the school's standard is the frame's, an offered block every teacher's (`subject-blocks`). */
  mayBlock(block) {
    return this.frame || block.offered === true;
  }

  /** The line shown as a sentence names it: its name, or the class of an own copy; null without a line. */
  lineName() {
    const { line } = this.data;
    return !line ? null : line.own ? (line.className ?? "").toUpperCase() : line.name;
  }

  /**
   * What is said of `block` beyond its title (`subject-blocks`): that it is
   * offered, and whether the line shown takes it and where; for a block of
   * the school's standard that the line leaves it out. Null for a block the
   * line teaches as the school has it.
   */
  useWord(block) {
    const name = this.lineName();
    if (block.offered) {
      if (!name) return t("exam.offers.tag");
      if (!block.taken) return t("exam.offers.notTakenBy", { name });
      const at = block.place ?? block;
      return t("exam.offers.takenBy", { name, place: `${at.grade} ${at.semester === 1 ? t("exam.board.ws") : t("exam.board.ss")}` });
    }
    return block.left && name ? t("exam.offers.leftBy", { name }) : null;
  }

  /**
   * For a session that may change the frame: makes the offered `block` one
   * of the school's standard, or a block of the standard an offered one. The
   * second names first the lines and classes that would stop teaching it and
   * asks (`openDanger`).
   */
  async setOffered(block, offered) {
    const send = (confirm) => countedAsSaving(examApi(`/curriculum-blocks/${block.id}/offered`, { method: "PUT", body: { offered, confirm } }));
    const done = async (text) => {
      clearRefusals();
      await this.reload();
      announce(text);
    };
    try {
      if (!offered) {
        await send(false);
        return await done(t("exam.offers.intoStandardDone", { title: block.title }));
      }
      const { stops } = await examApi(`/curriculum-blocks/${block.id}/layers`);
      const losses = [
        ...stops.lines.map((line) => (line.classes.length > 0 ? t("exam.offers.stopsLineClasses", { name: line.name, classes: line.classes.map((klass) => klass.name.toUpperCase()).join(", ") }) : t("exam.offers.stopsLine", { name: line.name }))),
        ...stops.classes.map((klass) => t("exam.offers.stopsClass", { name: klass.name.toUpperCase() })),
      ];
      openDanger({
        describe: () => ({ title: t("exam.offers.outTitle", { title: block.title }), losses, note: losses.length > 0 ? t("exam.offers.outNote") : t("exam.offers.outNoteNone"), confirm: t("exam.offers.outConfirm") }),
        action: () => send(true),
        done: () => done(t("exam.offers.outOfStandardDone", { title: block.title })),
      });
    } catch (error) {
      refusalNotice(refusal(error));
    }
  }

  // ------------------------------------------ pages a line uses (`block-page-offers`)

  /**
   * For whom a page is taken and left out here: the line shown when the
   * session may change it, else the class of the course the page was opened
   * for when the session may change that class's planning of the subject -
   * which cuts a class that still follows the line loose. Null for anyone
   * else and without a line: the school's standard takes and leaves nothing.
   */
  useTarget() {
    const { line } = this.data;
    if (!line) return null;
    if (line.may === true) return { klass: null, name: this.lineName() };
    const klass = this.forClass;
    return klass?.may === true ? { klass, name: (klass.name ?? "").toUpperCase() } : null;
  }

  /** The word of the one change of use an item offers: an offer is taken and given back, a page of the standard left out and used again. */
  static useAction(item) {
    if (item.offered) return isUsed(item) ? { key: "give-back", label: t("exam.board.giveBack") } : { key: "take", label: t("exam.board.take") };
    return isUsed(item) ? { key: "leave-out", label: t("exam.board.leaveOut") } : { key: "use-again", label: t("exam.pageOffers.useAgain") };
  }

  /**
   * What a page or an online test says of itself beyond its name, where its
   * ticks stand: that it is an offer, and with a line shown, in words,
   * whether that line takes it or leaves it out. What the line does not use
   * offers the way back beside the words, for who may change it. Nothing for
   * a page of the standard the line uses.
   */
  useWords(item, block) {
    const name = this.lineName();
    const used = isUsed(item);
    const words = !name ? null : item.offered ? (used ? t("exam.pageOffers.takenBy", { name }) : t("exam.pageOffers.notTakenBy", { name })) : used ? null : item.kind === "onlinetest" ? t("exam.pageOffers.leftByTest", { name }) : t("exam.pageOffers.leftBy", { name });
    if (!item.offered && !words) return null;
    const action = used || !this.useTarget() ? null : CurriculumView.useAction(item);
    return h(
      "span",
      { class: "sl-exam-page-use", "data-use": used ? "used" : item.reason ?? "unused" },
      item.offered ? h("span", { class: "sl-exam-page-offer" }, t("exam.offers.tag")) : null,
      words ? h("span", { class: "sl-exam-page-use-words" }, words) : null,
      action ? button({ label: action.label, class: "sl-exam-quiet-action sl-exam-page-use-action", "data-focus": `page-use-${item.id}`, "data-use-action": action.key, "aria-label": t("exam.frame.actionOn", { action: action.label, target: CurriculumView.itemLabel(item) }), action: () => this.setUse(item, block, true) }) : null
    );
  }

  /**
   * What is done with a page or an online test beyond moving and removing
   * it, in the menu among its tools: the change of its use for who may make
   * it, and for every teacher making it an offer or part of the standard.
   */
  itemMenu(item, block, name) {
    if (item.kind !== "page" && item.kind !== "onlinetest") return null;
    const action = this.useTarget() ? CurriculumView.useAction(item) : null;
    return menu({
      label: t("exam.pageOffers.menu", { label: name }),
      class: "sl-exam-item-menu",
      items: [
        action ? { key: action.key, label: action.label, action: () => this.setUse(item, block, !isUsed(item)) } : null,
        item.offered ? { key: "into-standard", label: t("exam.pageOffers.intoStandard"), action: () => this.setItemOffered(item, block, false) } : { key: "make-offer", label: t("exam.pageOffers.makeOffer"), action: () => this.setItemOffered(item, block, true) },
      ],
    });
  }

  /**
   * Lets the line shown use `item` of `block` or no more (`use`), with Undo.
   * For the class of the page's course it is that class's own change: while
   * the class still follows the line the page says first that it is planned
   * for itself from then on and changes nothing until the teacher agrees;
   * afterwards the page shows the class's copy and says so again.
   */
  async setUse(item, block, use) {
    const target = this.useTarget();
    if (!target) return null;
    const title = CurriculumView.itemLabel(item);
    const action = CurriculumView.useAction(item);
    const told = { name: target.name, title };
    const said = item.offered ? (use ? t("exam.pageOffers.taken", told) : t("exam.board.givenBack", told)) : use ? t("exam.pageOffers.usedAgain", told) : t("exam.board.leftOutDone", told);
    const items = [item.kind === "onlinetest" ? { setupId: item.setupId } : { path: item.path }];
    const focusKey = `item-brick-${item.id}`;
    const { klass } = target;
    if (!klass) return this.change(`/curriculum-blocks/${block.id}/use`, "PUT", { items, use }, { focusKey, undoText: said });
    const send = async () => {
      let token = null;
      try {
        const answer = await countedAsSaving(examApi(`/classes/${klass.id}/curriculum/blocks/${block.id}/pages`, { method: "PUT", body: { items, use }, onUndo: (given) => (token = given) }));
        clearRefusals();
        // The choice is the class's copy's now: the page shows it, as the line chooser would.
        await showLine(this, answer.lineId);
        focusField(this.root.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`));
        const text = answer.cut ? `${answer.cut.name ? t("exam.board.cutLoose", { name: target.name, line: answer.cut.name }) : t("exam.board.cutLooseNoLine", { name: target.name })} ${said}` : said;
        // Taken back, the class follows its line again and the copy is gone: the page shows what the course's class follows.
        if (token) undoNotice({ text, token, onUndone: () => (answer.cut ? showLine(this, null) : this.reload()) });
        else announce(text);
      } catch (error) {
        refusalNotice(refusal(error));
      }
    };
    if (!klass.follows) return send();
    const dialog = openDialog({
      title: t("exam.frame.actionOn", { action: action.label, target: title }),
      class: "sl-exam-page-use-dialog",
      body: h("p", { class: "sl-exam-page-use-cut" }, t("exam.board.cutLooseHint", { name: target.name })),
      actions: [
        button({ label: action.label, kind: "primary", class: "sl-exam-page-use-confirm", action: () => (dialog.close(), send()) }),
        button({ label: t("exam.common.cancel"), class: "sl-exam-dialog-cancel", action: () => dialog.close() }),
      ],
    });
    return null;
  }

  /**
   * Makes the page of `item` an offer in `block`, or part of the standard
   * there: every teacher's, at once and with Undo. Out of the standard the
   * notice names the lines and the classes planned for themselves that used
   * it until then.
   */
  setItemOffered(item, block, offered) {
    const told = { title: CurriculumView.itemLabel(item), block: block.title };
    return this.change(`/curriculum-items/${item.id}`, "PATCH", { offered }, {
      focusKey: `item-brick-${item.id}`,
      undoText: (answer) => {
        if (!offered) return t("exam.pageOffers.intoStandardDone", told);
        const names = [...(answer.stops?.lines ?? []).map((line) => t("exam.pageOffers.stopLine", { name: line.name })), ...(answer.stops?.classes ?? []).map((klass) => t("exam.pageOffers.stopClass", { name: (klass.name ?? "").toUpperCase() }))];
        return names.length > 0 ? `${t("exam.pageOffers.madeOffer", told)} ${t("exam.pageOffers.stopped", { names: names.join(", ") })}` : t("exam.pageOffers.madeOffer", told);
      },
    });
  }

  /** What is said once `count` offers were added to `block`: that they stand there, and the line that took them in the same step. */
  offersAdded(answer, count, block) {
    const added = t("exam.pageOffers.added", { count, block: block.title });
    return answer.took ? `${added} ${t("exam.pageOffers.took", { count, name: answer.took.name ?? this.lineName() })}` : added;
  }

  render(data) {
    this.data = data;
    this.keepFrame(data);
    // The class of the course the page was opened for (`block-page-offers`): only the reading names it, so it is kept over the answers of the writes.
    this.forClass = data.forClass ?? null;
    withLegal(data.competences, data.legalCompetences);
    // The lesson plans as the full reading answers them, with the courses in the reader's scope and their own course.
    this.forecasts = data.forecasts ?? [];
    this.root ??= h("div", { class: "sl-exam sl-exam-curriculum sl-exam-grade-page sl-exam-board-page" });
    // The subject's colour family, kept over answers that do not name it.
    this.family = data.family ?? this.family ?? "none";
    // The boxes of an item stand in the sheet at the side, its ticks as marks on its brick.
    this.sheetTicks = true;
    this.chosenItem ??= null;
    this.status ??= saveStatus();
    // The texts open as fields and the feet's fields opened, by focus key (planning-quiet-editing D1, D7).
    this.open ??= new Set();
    this.folded ??= this.storedFolds();
    this.ticks ??= new CompetenceTicks(this);
    this.competences ??= new CompetenceList(this);
    // A curriculum without a block opens with its first step, once (planning-page-insights D10).
    if (this.leadsOn === undefined) {
      this.leadsOn = this.frame && data.blocks.length === 0;
      if (this.leadsOn) {
        this.open.add("new-block-field-1");
        requestAnimationFrame(() => focusField(this.root.querySelector('[data-focus="new-block-field-1"]')));
      }
    }
    this.draw();
    if (!this.dragging) {
      this.dragging = true;
      enableGridDrag(this.root, { sourceOf: (element) => this.sourceOf(element), targetAt: (x, y, item) => this.targetAt(x, y, item), drop: (item, element, zone) => this.dropAt(item, element, zone) });
      openNoteOnClick(this.root);
      // Before the bricks' keys: in a box the arrow keys go from box to box.
      this.ticks.watch(this.root);
      brickKeys(this.root);
      // The menu key, or Shift+F10, on a brick or a control in it opens the item's menu (`block-page-offers`): it stands behind the note's field, where the arrow keys stay in the field.
      this.root.addEventListener("keydown", (event) => {
        if (!(event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) || event.defaultPrevented || !(event.target instanceof Element) || event.target.closest(".sl-exam-popover, dialog")) return;
        const trigger = event.target.closest(".sl-exam-item")?.querySelector(".sl-exam-item-menu");
        if (!trigger) return;
        event.preventDefault();
        trigger.click();
      });
      this.root.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || event.defaultPrevented || this.chosenItem === null || !(event.target instanceof Element) || event.target.matches("input[type=text], textarea, select")) return;
        if (!event.target.closest(".sl-exam-grade-sheet, .sl-exam-tick-chip")) return;
        event.preventDefault();
        this.chooseItem(null);
      });
    }
    return this.root;
  }

  /**
   * Takes a curriculum the server answered and draws it, the focus back on
   * `focusKey` or where it was, and what was typed and not sent kept in its
   * fields (planning-ui-foundations D5). A folded block the focus leads into
   * unfolds (planning-page-insights D10).
   */
  take(curriculum, focusKey = this.focusKey()) {
    this.data = curriculum;
    this.keepFrame(curriculum);
    // Each competence with its legal competence, for the groups, the tips and the names (legal-competences L7).
    withLegal(curriculum.competences, curriculum.legalCompetences);
    const led = /^(?:item-brick|item|note|text|planned|another-page)-(\d+)$/.exec(focusKey ?? "");
    const block = led && curriculum.blocks.find((each) => each.items.some((item) => item.id === Number(led[1])));
    if (block) this.fold([block.id], false);
    keepUnsent(this.root, () => this.draw());
    if (focusKey) focusField(this.root.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`));
  }

  /** The `data-focus` key of the focused control, to find it again after a redraw. */
  focusKey() {
    return this.root.contains(document.activeElement) ? document.activeElement.closest("[data-focus]")?.dataset.focus ?? null : null;
  }

  /**
   * Sends a change that answers the curriculum. A refusal is told in the
   * notice layer (planning-ui-foundations D3), a success takes it away.
   * `clear`, a field for something new, is emptied before the redraw, so
   * what it sent is not kept as unsent. `focusAfter(answer)` may name where
   * the focus goes once drawn, `told(answer)` what is announced; `undoText`
   * may be a function of the answer.
   */
  async change(path, method, body, { focusKey, undoText, clear = null, focusAfter = null, told = null } = {}) {
    let token = null;
    try {
      const answer = await countedAsSaving(examApi(path, { method, body, onUndo: (given) => (token = given) }));
      clearRefusals();
      if (this.marks.count > 0) await this.marks.read();
      if (clear) {
        clear.value = "";
        clear.countUnsent?.();
      }
      this.take(answer, focusAfter?.(answer) ?? focusKey);
      if (told) announce(told(answer));
      if (token) undoNotice({ text: typeof undoText === "function" ? undoText(answer) : undoText, token, onUndone: () => this.reload() });
      return answer;
    } catch (error) {
      refusalNotice(refusal(error));
      return null;
    }
  }

  draw() {
    const { data } = this;
    this.drawHeading();
    const scroll = this.root.querySelector(".sl-exam-grade-frame");
    const at = scroll ? [scroll.scrollLeft, scroll.scrollTop] : null;
    const used = data.courses.length === 0 ? t("exam.curriculum.usedByNone") : t("exam.curriculum.usedBy", { courses: data.courses.map((course) => `${course.className.toUpperCase()} ${course.subject}`).join(", ") });
    // What nothing assesses yet, once for every brick drawn (slide-tests D3).
    this.openNow = openCompetenceIds(data.competences ?? [], data.blocks.flatMap((block) => block.items));
    if (this.chosenItem !== null && !data.blocks.some((block) => block.items.some((item) => item.id === this.chosenItem))) this.chosenItem = null;
    // The band above the columns, as the board has it (`class-curriculum`): the subject, the ways on, and what is said of the whole page.
    const toolbar = h(
      "div",
      { class: "sl-exam-toolbar sl-exam-board-tools sl-exam-curriculum-toolbar" },
      h("div", { class: "sl-exam-board-tool sl-exam-subject-tool-name" }, h("span", { class: "sl-exam-board-tile", "data-family": this.family }, data.name), this.fullNameLine()),
      h("a", { href: `/exam/curricula/${data.id}${barQuery()}`, class: "sl-exam-curriculum-back" }, t("exam.grades.allGrades", { name: data.name })),
      this.gradeNav(),
      // The line whose competences, covers and ticks the page shows.
      lineChooser(this),
      h("span", { class: "sl-exam-curriculum-used" }, used),
      button({ label: t("exam.forecast.createDialog"), class: "sl-exam-forecast-new", "data-focus": "new-forecast", "aria-haspopup": "dialog", action: () => this.newLessonPlan() }),
      h("span", { class: "sl-exam-toolbar-end sl-exam-curriculum-status" }, this.status),
      this.frameLine(),
      lineNote(data) ? frameNote(lineNote(data)) : null,
      this.goneLine(),
      this.marks.line()
    );
    // Before the bricks are drawn: whether they carry the marks or the columns.
    this.ticks.fit();
    const semesters = [1, 2].map((semester) => this.semester(semester));
    // The first step is a block, which an admin adds; anyone else reads who changes the frame in the band.
    const first = this.frame && data.blocks.length === 0 ? h("div", { class: "sl-exam-curriculum-first" }, h("p", {}, t("exam.curriculum.firstStep")), h("p", { class: "sl-exam-quiet" }, t("exam.curriculum.firstStepAssistant"))) : null;
    hideTip();
    this.root.classList.remove("has-ticks");
    const body = h(
      "div",
      { class: "sl-exam-board-body sl-exam-grade-body" },
      h("div", { class: "sl-exam-board-scroll sl-exam-grade-frame", tabindex: "-1" }, first, h("div", { class: "sl-exam-grade-columns", "data-family": this.family }, semesters)),
      this.sheet()
    );
    this.root.replaceChildren(...[this.help, toolbar, body, competenceTexts(data.competences ?? [], (competence) => this.ticks.gapWords(competence), data.legalCompetences ?? [])].filter(Boolean));
    const fresh = this.root.querySelector(".sl-exam-grade-frame");
    if (at && fresh) [fresh.scrollLeft, fresh.scrollTop] = at;
    // Every item one stop of the Tab key; its grip, fields, link and button are reached from it (planning-ui-foundations D7).
    settleBricks(this.root);
    this.settleChanges();
    this.settleChosen();
  }

  // ------------------------------------------------------------ the sheet

  /** The item whose boxes the sheet shows, with its block; null while none is chosen. */
  chosen() {
    for (const block of this.data.blocks) {
      const item = block.items.find((each) => each.id === this.chosenItem);
      if (item) return { item, block };
    }
    return null;
  }

  /** Chooses the item whose competences the sheet shows, or none; the focus goes to its first box, or back to its chip. */
  chooseItem(id) {
    const before = this.chosenItem;
    this.chosenItem = id;
    this.root.querySelector(".sl-exam-grade-sheet")?.replaceWith(this.sheet());
    this.settleChosen();
    if (id !== null) focusField(this.root.querySelector(".sl-exam-grade-sheet .sl-exam-competence-boxes input:not(:disabled)") ?? this.root.querySelector('[data-focus="sheet-close"]'));
    else if (before !== null) this.root.querySelector(`[data-focus="tick-chip-${before}"]`)?.focus({ preventScroll: true });
  }

  /** Leads from an item's sheet to what its block covers: the block unfolds and the focus goes to its covers. */
  toCovers(block) {
    this.fold([block.id], false);
    this.chooseItem(null);
    this.redraw();
    const covers = this.root.querySelector(`[data-covers="${block.id}"]`);
    covers?.scrollIntoView({ block: "nearest" });
    (covers?.querySelector("select, button") ?? covers)?.focus({ preventScroll: true });
  }

  /** Lets `block` cover `competence` in the line shown, or with `covered` false no more; the answer is the page anew. */
  setCover(block, competence, covered) {
    const told = { label: competence.label, title: block.title };
    return this.change(`/curricula/${this.data.id}/covers`, "PUT", { blockId: block.id, competenceId: competence.id, covered }, {
      focusKey: `covers-add-${block.id}`,
      undoText: (answer) => (covered ? t("exam.grades.covered", told) : `${t("exam.grades.uncovered", told)}${answer.covered?.ticks > 0 ? ` ${t("exam.grades.coverTicksGone", { count: answer.covered.ticks })}` : ""}`),
    });
  }

  /**
   * What `block` covers in the line shown (`curriculum-lines`): the labels of
   * its competences, each with its name on mouse-over and focus, and for a
   * session that may change the line the means to take one away and to add
   * one of the line's competences. Null for a curriculum without a line.
   */
  coversLine(block) {
    const { data } = this;
    if (!data.line) return null;
    const may = data.line.may === true;
    const all = data.lineCompetences ?? data.competences ?? [];
    const known = new Map((data.competences ?? []).map((competence) => [competence.id, competence]));
    const covered = (block.covers ?? []).map((id) => known.get(id) ?? all.find((each) => each.id === id)).filter(Boolean);
    const free = all.filter((competence) => !(block.covers ?? []).includes(competence.id));
    const chips = covered.map((competence) => {
      const label = withTip(h("span", { class: "sl-exam-cover-label", tabindex: "0", "aria-describedby": known.has(competence.id) ? textId(competence.id) : null }, competence.label), known.has(competence.id) ? competenceTip(competence, () => this.ticks.gaps(competence)) : () => [h("strong", {}, `${competence.label} ${competence.name}`)]);
      const gone = t("exam.grades.uncover", { label: competence.label, title: block.title });
      return h("li", { class: "sl-exam-cover", "data-cover": String(competence.id) }, label, may ? h("button", { type: "button", class: "sl-exam-icon-button sl-exam-cover-remove", "data-focus": `cover-remove-${block.id}-${competence.id}`, "aria-label": gone, title: gone, onClick: () => this.setCover(block, competence, false) }, icon("x")) : null);
    });
    const add = !may
      ? null
      : h(
          "select",
          { class: "sl-exam-cover-add", "data-focus": `covers-add-${block.id}`, "aria-label": t("exam.grades.coverAdd", { title: block.title }), disabled: free.length === 0, onChange: (event) => event.target.value && this.setCover(block, all.find((each) => each.id === Number(event.target.value)), true) },
          h("option", { value: "" }, free.length === 0 ? t("exam.grades.coverAddNone") : t("exam.grades.coverAddChoose")),
          free.map((competence) => h("option", { value: String(competence.id) }, `${competence.label} ${competence.name}`))
        );
    return h(
      "div",
      { class: "sl-exam-block-covers", "data-covers": String(block.id), role: "group", "aria-label": t("exam.grades.coversOf", { title: block.title }) },
      h("span", { class: "sl-exam-block-covers-name" }, t("exam.grades.covers")),
      covered.length === 0 ? h("span", { class: "sl-exam-quiet sl-exam-block-covers-none" }, t("exam.grades.coversNone")) : h("ul", { class: "sl-exam-covers" }, chips),
      add
    );
  }

  /** Marks the chosen item's brick and its chip. */
  settleChosen() {
    for (const brick of this.root.querySelectorAll(".sl-exam-item.is-chosen")) brick.classList.remove("is-chosen");
    for (const chip of this.root.querySelectorAll(".sl-exam-tick-chip[aria-pressed]")) chip.setAttribute("aria-pressed", String(Number(chip.dataset.chip) === this.chosenItem));
    if (this.chosenItem !== null) this.root.querySelector(`.sl-exam-item[data-item="${this.chosenItem}"]`)?.classList.add("is-chosen");
  }

  /** After a tick: the overview's signs follow, the chosen item's boxes stay as they are. */
  settleSheet() {
    if (this.chosenItem === null) this.root.querySelector(".sl-exam-grade-sheet")?.replaceWith(this.sheet());
  }

  /**
   * The sheet beside the columns: the boxes of the chosen item, or the grade
   * at a glance - its competences under their legal competences with what is
   * missing for each, the lesson plans, and what is still to assess. A
   * competence pointed at or focused there marks the bricks that carry it.
   */
  sheet() {
    const { data } = this;
    const found = this.chosen();
    if (found) {
      const { item, block } = found;
      const label = CurriculumView.itemLabel(item);
      const name = controlName(t, { title: label, kind: item.kind === "page" && !item.dead ? item.materialKind ?? null : null, where: block.title });
      return h(
        "aside",
        { class: "sl-exam-board-sheet sl-exam-grade-sheet has-choice", "aria-label": t("exam.grades.sheetName") },
        h(
          "div",
          { class: "sl-exam-subject-sheet-head" },
          h("h2", {}, label),
          h("button", { type: "button", class: "sl-exam-icon-button sl-exam-subject-sheet-close", "data-focus": "sheet-close", "aria-label": t("exam.subject.sheetClose"), title: t("exam.subject.sheetClose"), onClick: () => this.chooseItem(null) }, icon("x"))
        ),
        h("p", { class: "sl-exam-quiet sl-exam-subject-sheet-where" }, [item.kind === "page" && !item.dead ? item.materialKind : null, block.title].filter(Boolean).join(" · ")),
        // Only what the item's blocks cover in the line shown can be ticked; while they cover nothing the sheet says so and leads to the block.
        this.ticks.offered(item).length === 0
          ? h("div", { class: "sl-exam-grade-sheet-uncovered" }, h("p", {}, t("exam.grades.sheetCoversNothing", { title: block.title })), data.line?.may === true ? h("button", { type: "button", class: "sl-exam-action", "data-focus": "to-block-covers", onClick: () => this.toCovers(block) }, t("exam.grades.sheetToBlock", { title: block.title })) : null)
          : this.ticks.boxes(item, name),
        data.line?.may === false && lineNote(data) ? h("p", { class: "sl-exam-quiet sl-exam-grade-sheet-owners" }, lineNote(data)) : null,
        h("p", { class: "sl-exam-quiet sl-exam-grade-sheet-note" }, item.kind === "page" ? t("exam.grades.sheetSamePage") : null)
      );
    }
    const competences = data.competences ?? [];
    const mark = (id, on) => {
      for (const block of data.blocks) for (const item of block.items) if (item.competences?.includes(id) || item.derivedCompetences?.includes(id)) this.root.querySelector(`.sl-exam-item[data-item="${item.id}"]`)?.classList.toggle("is-highlighted", on);
    };
    const line = (competence) => {
      const entry = withTip(
        h("span", { class: "sl-exam-grade-sheet-competence", tabindex: "0", "data-competence": String(competence.id), "aria-describedby": textId(competence.id) }, h("span", { class: "sl-exam-board-label" }, competence.label ?? String(competence.number)), h("span", { class: "sl-exam-board-comp-text" }, competence.name), this.ticks.otherGrade(competence), this.ticks.drawGap(h("span", { class: "sl-exam-ticks-gap" }), competence)),
        competenceTip(competence, () => this.ticks.gaps(competence))
      );
      for (const [event, on] of [["mouseenter", true], ["mouseleave", false], ["focus", true], ["blur", false]]) entry.addEventListener(event, () => mark(competence.id, on));
      return h("li", { class: "sl-exam-board-comp" }, entry);
    };
    const groups = groupsOf(competences);
    const list =
      competences.length === 0
        ? h("p", { class: "sl-exam-quiet sl-exam-competences-empty" }, t("exam.competences.empty"))
        : groups
          ? groups.map((group) => h("section", { class: "sl-exam-grade-sheet-group" }, h("h3", {}, group.legal ? legalName(group.legal) : t("exam.legalCompetences.without")), h("ul", { class: "sl-exam-board-comps" }, group.competences.map(line))))
          : h("ul", { class: "sl-exam-board-comps" }, competences.map(line));
    return h(
      "aside",
      { class: "sl-exam-board-sheet sl-exam-grade-sheet", "aria-label": t("exam.grades.sheetName") },
      h("h2", {}, this.competences.heading()),
      h("p", { class: "sl-exam-quiet" }, t("exam.grades.sheetHint"), " ", h("a", { href: `/exam/curricula/${data.id}${barQuery()}`, class: "sl-exam-grade-sheet-edit" }, this.frame || data.line?.may === true ? t("exam.grades.sheetEdit") : t("exam.grades.sheetOpen"))),
      list,
      this.lessonPlans(),
      this.assessSection()
    );
  }

  // ------------------------------------------------ what changed (planning-page-insights D4)

  /** The grade shown, named, and the way to the curriculum's other grades. */
  gradeNav() {
    const { data } = this;
    const grades = [...new Set([...(data.grades ?? []), data.grade])].sort((a, b) => a - b);
    return h("nav", { class: "sl-exam-grade-nav", "aria-label": t("exam.grades.heading") }, h("strong", { class: "sl-exam-grade-nav-name" }, gradeName(data.grade)), grades.length > 1 ? gradeLinks(data.id, grades, data.grade) : null);
  }

  /** Draws the page anew as it is, with what was typed and not sent kept. */
  redraw() {
    keepUnsent(this.root, () => this.draw());
  }

  /** Narrowed to what changed, only the blocks that hold a mark, and the semesters that hold such a block. */
  settleChanges() {
    const parts = this.data.blocks.map((block) => ({ element: this.root.querySelector(`.sl-exam-block[data-block="${block.id}"]`), entries: block.items }));
    this.marks.settle(parts, [...this.root.querySelectorAll(".sl-exam-semester")].map((element) => ({ element, within: [...element.querySelectorAll(".sl-exam-block")] })));
  }

  /** A folded block with a mark stands open while the page is narrowed; what is folded in this browser stays as it is. */
  changesShown() {
    this.refolded = null;
  }

  changesSeen() {
    this.root.querySelector(".sl-exam-fold-all, .sl-exam-curriculum-back")?.focus({ preventScroll: true });
  }

  /** Whether a block shows only its head: folded, and not opened by the narrowing. */
  isFolded(block) {
    return this.folded.has(block.id) && !(this.marks.narrowed && !this.refolded?.has(block.id) && block.items.some((item) => this.marks.keeps(item)));
  }

  /** The line that says who changes the frame of this curriculum; null for a session that does. */
  frameLine() {
    return this.frame ? null : frameNote(t("exam.curriculum.frameNote"));
  }

  /**
   * The curriculum's full name below its name (`curriculum`): a field saved
   * as it changes for a session that may change the frame, the text for
   * anyone else, and nothing while it is empty.
   */
  fullNameLine() {
    const { data } = this;
    if (!this.frame) return data.fullName ? h("p", { class: "sl-exam-curriculum-full-name" }, data.fullName) : null;
    const field = h("input", { type: "text", maxlength: "120", value: data.fullName ?? "", class: "sl-exam-curriculum-full-name-field", "data-focus": "full-name", placeholder: t("exam.curriculum.fullNamePlaceholder") });
    // Without a redraw: the answer is the whole curriculum, and the field holds what it stored.
    saveOnChange(field, { save: (value) => examApi(`/curricula/${data.id}`, { method: "PATCH", body: { fullName: value } }), onSaved: (answer, value) => (this.data.fullName = value.trim()) });
    return h("label", { class: "sl-exam-curriculum-full-name" }, h("span", {}, t("exam.curriculum.fullName")), " ", field);
  }

  /** The page's heading is the curriculum's name, renamed in place with Undo (planning-quiet-editing D6); text alone for a session that may not change the frame. */
  drawHeading() {
    const { data } = this;
    if (this.headingName === data.name && this.headingFrame === this.frame && this.heading?.isConnected) return;
    if (this.open.has("name") && this.heading?.isConnected) return;
    this.headingName = data.name;
    this.headingFrame = this.frame;
    this.heading = !this.frame ? this.plainHeading() : nameHeading({
      name: data.name,
      focusKey: "name",
      open: this.open,
      label: t("exam.curriculum.name"),
      check: (value) => (value.trim() === "" ? t("exam.curriculum.nameMissing") : null),
      save: (value) => countedAsSaving(examApi(`/curricula/${data.id}`, { method: "PATCH", body: { name: value } })),
      renamed: (value) => {
        this.data = { ...this.data, name: value };
        this.headingName = value;
      },
    });
    // The grade the page shows, in the heading behind the name.
    if (data.grade) this.heading?.append(" ", h("span", { class: "sl-exam-heading-grade" }, gradeName(data.grade)));
    // The page's "?" behind the name.
    this.help = pageHelp({ id: "curriculum", content: [h("p", {}, t("exam.curriculum.help")), h("p", {}, t("exam.slides.helpCurriculum")), h("p", {}, t("exam.curriculum.helpKeys")), h("p", {}, t("exam.pageOffers.help")), ...planningFlow()] });
  }

  /** The page's heading with the curriculum's name as text. */
  plainHeading() {
    const heading = document.querySelector("#markdown-content h1");
    heading?.replaceChildren(h("span", { class: "sl-exam-heading-name" }, this.data.name));
    return heading;
  }

  /**
   * "New lesson plan…" (planning-quiet-editing D6): a small dialog asks for
   * the name, creates the lesson plan and opens it; a refusal is told in it.
   */
  newLessonPlan() {
    const { data } = this;
    const name = h("input", { type: "text", maxlength: "80", class: "sl-exam-forecast-new-name", "aria-label": t("exam.forecast.newName") });
    const message = h("p", { class: "sl-exam-message", role: "alert", hidden: true });
    const create = async () => {
      if (name.value.trim() === "") return focusField(name);
      message.hidden = true;
      try {
        const created = await countedAsSaving(examApi(`/curricula/${data.id}/forecasts`, { method: "POST", body: { name: name.value, grade: data.grade } }));
        dialog.close();
        window.location.assign(`/exam/forecasts/${created.id}${barQuery()}`);
      } catch (error) {
        message.textContent = refusal(error);
        message.hidden = false;
        focusField(name);
      }
      return null;
    };
    const dialog = openDialog({
      title: t("exam.forecast.create"),
      class: "sl-exam-forecast-new-dialog",
      body: h("form", { class: "sl-exam-forecast-create", onSubmit: (event) => (event.preventDefault(), create()) }, h("label", {}, t("exam.forecast.newName"), " ", name), message),
      actions: [button({ label: t("exam.forecast.createConfirm"), kind: "primary", class: "sl-exam-forecast-create-confirm", action: create }), button({ label: t("exam.common.cancel"), action: () => dialog.close() })],
    });
    focusField(name);
  }

  /**
   * Deleting the curriculum, in the danger dialog (planning-ui-foundations
   * D10): its blocks and items, its lesson plans by name and the courses that
   * use it - by class and subject as far as the reader sees them, by their
   * number otherwise - as what is lost.
   */
  deleteDanger() {
    const data = this.data;
    return {
      describe: () => {
        // A block's items, or their number where the page holds its blocks by title alone.
        const items = data.blocks.reduce((sum, block) => sum + (Array.isArray(block.items) ? block.items.filter((item) => item.kind !== "divider").length : block.items), 0);
        const plans = (data.forecasts ?? []).map((forecast) => forecast.name);
        const named = data.courses.map((course) => `${course.className.toUpperCase()} ${course.subject}`);
        const count = Math.max(data.usedBy ?? 0, named.length);
        const courses = count === 0 ? null : named.length === count ? t("exam.curriculum.deleteCourses", { count, courses: named.join(", ") }) : named.length > 0 ? t("exam.curriculum.deleteCoursesSome", { count, courses: named.join(", "), others: count - named.length }) : t("exam.curriculum.deleteCoursesCount", { count });
        const competences = (data.competences ?? []).length;
        const legal = (data.legalCompetences ?? []).length;
        return {
          title: t("exam.curriculum.deleteTitle", { name: data.name }),
          losses: [t("exam.curriculum.deleteBlocks", { blocks: data.blocks.length, items }), plans.length > 0 ? t("exam.curriculum.deletePlans", { count: plans.length, names: plans.join(", ") }) : null, legal > 0 ? t("exam.legalCompetences.deleteLoss", { count: legal }) : null, competences > 0 ? t("exam.competences.deleteLoss", { count: competences }) : null, courses],
          note: count > 0 ? t("exam.curriculum.deleteNote", { count }) : null,
          confirm: t("exam.curriculum.deleteConfirm"),
        };
      },
      action: () => countedAsSaving(examApi(`/curricula/${data.id}`, { method: "DELETE" })),
      done: () => window.location.assign(`/exam/curricula${barQuery()}`),
    };
  }

  /**
   * Its lesson plans (`lesson-forecast`): each by name as a link with the
   * courses of the current year that chose it. A new one is made from the
   * page's row (planning-quiet-editing D6).
   */
  lessonPlans() {
    const courses = (forecast) =>
      forecast.courses.length === 0
        ? h("span", { class: "sl-exam-quiet" }, t("exam.forecast.chosenByNone"))
        : forecast.courses.map((course) => `${course.className.toUpperCase()} ${course.subject}`).join(", ");
    const list =
      this.forecasts.length === 0
        ? h("p", { class: "sl-exam-quiet sl-exam-forecasts-empty" }, t("exam.forecast.noneYet"))
        : h(
            "ul",
            { class: "sl-exam-forecast-list" },
            this.forecasts.map((forecast) =>
              h(
                "li",
                { "data-forecast": String(forecast.id) },
                h("a", { href: `/exam/forecasts/${forecast.id}${forecast.own ? `?course=${forecast.own}` : barQuery()}`, class: "sl-exam-forecast-link" }, forecast.name),
                h("span", { class: "sl-exam-forecast-courses" }, courses(forecast))
              )
            )
          );
    return h("section", { class: "sl-exam-curriculum-forecasts" }, h("h2", {}, t("exam.forecast.listHeading")), list);
  }

  /**
   * A foot's field opened on demand (planning-quiet-editing D7): the button
   * `buttonKey` until chosen, then the field `fieldKey` in its place with the
   * focus in it. Enter stores and keeps it open, empty; leaving it stores
   * text that is not only whitespace and closes it; Escape closes it without
   * storing, the focus back on the button. `store(text, focusKey, field)`
   * sends it.
   */
  footField({ fieldKey, buttonKey, label, buttonLabel, buttonName, maxlength, store, quiet = true }) {
    if (!this.open.has(fieldKey)) {
      return button({
        label: buttonLabel,
        class: `sl-exam-foot-open${quiet ? " sl-exam-quiet-action" : ""}`,
        "data-focus": buttonKey,
        "aria-label": buttonName,
        action: () => {
          this.open.add(fieldKey);
          this.take(this.data, fieldKey);
        },
      });
    }
    const field = h("input", { type: "text", maxlength: String(maxlength), class: "sl-exam-foot-field", "data-focus": fieldKey, "aria-label": label });
    const close = (focusBack) => {
      this.open.delete(fieldKey);
      this.take(this.data, focusBack ? buttonKey : this.focusKey());
    };
    const form = storeOnLeave(h("form", { class: "sl-exam-foot-form" }, field), field, (text, focusKey) => {
      // Left for another control: the field closes with the store.
      if (focusKey !== fieldKey) this.open.delete(fieldKey);
      return store(text, focusKey, field);
    });
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      field.value = "";
      field.countUnsent?.();
      close(true);
    });
    field.addEventListener("focusout", () => {
      // Left empty: it closes, storing nothing; a redraw that draws it again is no leaving.
      if (keepUnsent.drawing || field.value.trim() !== "" || !document.hasFocus()) return;
      setTimeout(() => {
        if (field.isConnected && document.activeElement !== field && this.open.has(fieldKey)) close(false);
      });
    });
    return form;
  }

  // --------------------------------------------- gone pages, folded blocks

  /**
   * How many pages are gone, with the way to the first and to the page that
   * repairs a moved one everywhere, and how many test slides have no question
   * set, with the way to the first (slide-tests); null without either.
   */
  goneLine() {
    const items = this.data.blocks.flatMap((block) => block.items);
    const gone = items.filter(isGone);
    // A test slide the line shown does not use asks for no test there (`block-page-offers`).
    const slides = items.filter(isUsed);
    const empty = slides.filter((item, index) => item.testRequired && item.questions === 0 && slides.findIndex((each) => each.path === item.path) === index);
    if (gone.length === 0 && empty.length === 0) return null;
    return h(
      "p",
      { class: "sl-exam-curriculum-gone" },
      gone.length > 0
        ? [
            h("strong", {}, t("exam.curriculum.goneLine", { count: gone.length })),
            button({ label: t("exam.curriculum.goneFirst"), class: "sl-exam-curriculum-gone-first", "data-focus": "gone-first", action: () => this.take(this.data, `item-brick-${gone[0].id}`) }),
            h("a", { href: "/admin/references" }, t("exam.curriculum.goneReferences")),
          ]
        : null,
      empty.length > 0
        ? [
            h("strong", { class: "sl-exam-curriculum-questionless" }, t("exam.slides.questionlessLine", { count: empty.length })),
            button({ label: t("exam.curriculum.goneFirst"), class: "sl-exam-curriculum-questionless-first", "data-focus": "questionless-first", action: () => this.take(this.data, `item-brick-${empty[0].id}`) }),
          ]
        : null
    );
  }

  // ------------------------------------------------------------ test slides

  /** Marks the presentation `item` as a test slide or takes the mark away, wherever its page stands (slide-tests D1). */
  setTestRequired(item, required, focusKey, focusAfter = null) {
    return this.change(`/curricula/${this.data.id}/test-slide`, "PUT", { path: item.path, required }, { focusKey, focusAfter, told: () => (required ? t("exam.slides.marked", { title: item.name }) : t("exam.slides.unmarked", { title: item.name })) });
  }

  /** The labels of the competences `ids`, as the page names them. */
  labelsOf(ids) {
    const all = this.data.competences ?? [];
    return ids.map((id) => all.find((competence) => competence.id === id)?.label).filter(Boolean).join(", ");
  }

  /**
   * What a presentation's brick says of its test (D7): the mark of a test
   * slide, or the hint that a test here would assess what nothing assesses
   * yet, which makes it one; nothing otherwise.
   */
  slideSign(item, name) {
    if (item.testRequired) return slideMark(item, { words: true });
    const ids = testHintOf(item, this.openNow ?? new Set());
    if (ids.length === 0) return null;
    const labels = this.labelsOf(ids);
    return h(
      "button",
      { type: "button", class: "sl-exam-slide-hint", "data-focus": `slide-hint-${item.id}`, "aria-label": t("exam.slides.hintOf", { labels, item: name }), title: t("exam.slides.hintTitle", { labels }), onClick: () => this.setTestRequired(item, true, `item-brick-${item.id}`) },
      icon("clipboard-plus"),
      h("span", {}, t("exam.slides.hint", { labels }))
    );
  }

  /** The place of a presentation's mark or hint on its brick, drawn anew as ticks change. */
  slideSlot(item, name) {
    if (item.kind !== "page" || item.testRequired === undefined) return null;
    return h("span", { class: "sl-exam-slide-slot", "data-slide-slot": String(item.id), "data-label": name }, this.slideSign(item, name));
  }

  /** "Test required" among a presentation's tools: pressed for a test slide. */
  slideToggle(item, name) {
    if (item.kind !== "page" || item.testRequired === undefined) return null;
    const words = item.testRequired ? t("exam.slides.toggleOff") : t("exam.slides.toggleOn");
    return h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-slide-toggle", "data-focus": `slide-toggle-${item.id}`, "aria-pressed": item.testRequired ? "true" : "false", "aria-label": t("exam.slides.toggle", { label: name }), title: words, onClick: () => this.setTestRequired(item, !item.testRequired, `slide-toggle-${item.id}`) },
      icon("clipboard-list")
    );
  }

  /** Whether the section "Still to assess" is folded in this browser. */
  get assessFolded() {
    try {
      return window.localStorage.getItem(`sl-exam-curriculum-assess-${this.data.id}`) === "1";
    } catch {
      return false;
    }
  }

  foldAssess(on) {
    this.assessFoldedNow = on;
    try {
      if (on) window.localStorage.setItem(`sl-exam-curriculum-assess-${this.data.id}`, "1");
      else window.localStorage.removeItem(`sl-exam-curriculum-assess-${this.data.id}`);
    } catch {
      // Not remembered; it still folds now.
    }
    this.settleSlides("assess-toggle");
  }

  /**
   * "Still to assess" (D10), below the semesters while the curriculum holds
   * competences: the presentations that carry a competence nothing assesses,
   * in groups of those that share one, each with the box that makes it a test
   * slide; below them the test slides without a question set. Its heading
   * counts the open competences, folded too.
   */
  assessSection() {
    const competences = this.data.competences ?? [];
    if (competences.length === 0) return null;
    const { open, groups, questionless, loose } = stillToAssess(competences, this.data.blocks);
    const named = (ids) => competences.filter((competence) => ids.includes(competence.id));
    const lead = (item) => this.take(this.data, `item-brick-${item.id}`);
    const nameOf = (item) => h("button", { type: "button", class: "sl-exam-assess-name", "data-focus": `assess-name-${item.id}`, onClick: () => lead(item) }, item.name);
    const done = open.length === 0 && questionless.length === 0;
    const folded = !done && (this.assessFoldedNow ?? this.assessFolded);
    const count = open.length > 0 ? t("exam.slides.openCount", { count: open.length }) : done ? t("exam.slides.allAssessed") : t("exam.slides.questionlessLine", { count: questionless.length });
    const heading = done
      ? h("h2", { class: "sl-exam-assess-heading" }, t("exam.slides.heading"), h("span", { class: "sl-exam-assess-count is-done" }, icon("circle-check"), count))
      : h(
          "h2",
          { class: "sl-exam-assess-heading" },
          h(
            "button",
            { type: "button", class: "sl-exam-assess-toggle", "data-focus": "assess-toggle", "aria-expanded": folded ? "false" : "true", "aria-controls": "sl-exam-assess-body", onClick: () => this.foldAssess(!folded) },
            icon(folded ? "chevron-right" : "chevron-down"),
            t("exam.slides.heading")
          ),
          h("span", { class: "sl-exam-assess-count" }, count)
        );
    const slideRow = ({ item, block, open: ids }) => {
      const box = h("input", { type: "checkbox", "data-focus": `assess-box-${item.id}`, "aria-describedby": `sl-exam-assess-about-${item.id}` });
      box.addEventListener("change", () => this.setTestRequired(item, true, `assess-box-${item.id}`, this.assessFocusAfter(item)));
      return h(
        "li",
        { class: "sl-exam-assess-slide", "data-assess-slide": String(item.id) },
        h("label", { class: "sl-exam-assess-box" }, box, h("span", {}, t("exam.slides.required"))),
        nameOf(item),
        h(
          "span",
          { class: "sl-exam-assess-about", id: `sl-exam-assess-about-${item.id}` },
          h("span", { class: "sl-exam-assess-block" }, block.title),
          h("span", { class: "sl-exam-assess-open" }, t("exam.slides.opens", { labels: this.labelsOf(ids) })),
          h("span", { class: `sl-exam-assess-questions${item.questions === 0 ? " is-none" : ""}` }, item.questions === 0 ? [icon("triangle-alert"), t("exam.slides.questionsNone")] : t("exam.slides.questions", { count: item.questions }))
        )
      );
    };
    const body = done
      ? null
      : h(
          "div",
          { class: "sl-exam-assess-body", id: "sl-exam-assess-body", hidden: folded },
          groups.length > 0 ? h("p", { class: "sl-exam-quiet sl-exam-assess-help" }, t("exam.slides.assessHelp")) : null,
          groups.map((group) =>
            h(
              "div",
              { class: "sl-exam-assess-group", role: "group", "aria-label": named(group.competences).map(competenceName).join(", ") },
              h("p", { class: "sl-exam-assess-group-name", "aria-hidden": "true" }, named(group.competences).map((competence) => h("span", {}, competenceName(competence)))),
              h("ul", { class: "sl-exam-assess-slides" }, group.slides.map(slideRow))
            )
          ),
          loose.length > 0 ? h("p", { class: "sl-exam-assess-loose" }, t("exam.slides.loose", { count: loose.length }), " ", named(loose).map(competenceName).join(", ")) : null,
          questionless.length > 0
            ? h(
                "div",
                { class: "sl-exam-assess-questionless" },
                h("h3", {}, t("exam.slides.questionlessHeading")),
                h(
                  "ul",
                  { class: "sl-exam-assess-slides" },
                  questionless.map(({ item, block }) =>
                    h("li", { class: "sl-exam-assess-slide is-questionless", "data-assess-questionless": String(item.id) }, h("span", { class: "sl-exam-slide-mark", "data-slide": "error", "aria-hidden": "true" }, icon("clipboard-x")), nameOf(item), h("span", { class: "sl-exam-assess-about" }, h("span", { class: "sl-exam-assess-block" }, block.title), h("span", {}, slideWords(item).more)))
                  )
                )
              )
            : null
        );
    return h("section", { class: "sl-exam-assess", "aria-label": t("exam.slides.heading") }, heading, body);
  }

  /** Where the focus goes once the box of `item` made it a test slide, by the curriculum answered: the box that takes its place in the list, the last one, else the section's heading. */
  assessFocusAfter(item) {
    const listed = (curriculum) => stillToAssess(curriculum.competences ?? [], curriculum.blocks).groups.flatMap((group) => group.slides.map((slide) => slide.item.id));
    const at = listed(this.data).indexOf(item.id);
    return (answer) => {
      const left = listed(answer);
      const next = left[at] ?? left.at(-1);
      return next === undefined ? "assess-toggle" : `assess-box-${next}`;
    };
  }

  /** Brings the marks and hints of the presentations and the section "Still to assess" to the data, without drawing the page anew; `focusKey` takes the focus. */
  settleSlides(focusKey = null) {
    const all = this.data.blocks.flatMap((block) => block.items);
    this.openNow = openCompetenceIds(this.data.competences ?? [], all);
    const items = new Map(all.map((item) => [String(item.id), item]));
    for (const slot of this.root.querySelectorAll("[data-slide-slot]")) {
      const item = items.get(slot.dataset.slideSlot);
      if (!item) continue;
      const focused = slot.contains(document.activeElement);
      slot.replaceChildren(...[this.slideSign(item, slot.dataset.label)].filter(Boolean));
      if (focused) (slot.querySelector("button") ?? slot.closest("[data-focus]"))?.focus({ preventScroll: true });
    }
    const old = this.root.querySelector(".sl-exam-assess");
    const inside = old?.contains(document.activeElement) ? document.activeElement.dataset.focus ?? null : null;
    const next = this.assessSection();
    if (old && next) old.replaceWith(next);
    else if (old) old.remove();
    const key = focusKey ?? inside;
    if (key) (this.root.querySelector(`[data-focus="${CSS.escape(key)}"]`) ?? this.root.querySelector("[data-focus='assess-toggle']"))?.focus({ preventScroll: true });
    // The line above the semesters counts the test slides without questions.
    const line = this.root.querySelector(".sl-exam-curriculum-gone");
    const now = this.goneLine();
    if (line && now) line.replaceWith(now);
    else if (line) line.remove();
  }

  /** "Choose another page" for a dead item: this item only, with Undo, the focus back on its brick. */
  async anotherPage(item, label) {
    const path = await pickHandout(null, { warnReadable: false, title: t("exam.curriculum.anotherPageTitle", { path: item.path }) });
    if (path === null) return this.root.querySelector(`[data-focus="another-page-${item.id}"]`)?.focus({ preventScroll: true });
    return this.change(`/curriculum-items/${item.id}`, "PATCH", { path }, { focusKey: `item-brick-${item.id}`, undoText: t("exam.curriculum.pageReplaced", { label }) });
  }

  get foldKey() {
    return `sl-exam-curriculum-folded-${this.data.id}`;
  }

  /** The blocks folded in this browser, as far as they still exist. */
  storedFolds() {
    try {
      const ids = JSON.parse(window.localStorage.getItem(this.foldKey) ?? "[]");
      return new Set(this.data.blocks.map((block) => block.id).filter((id) => ids.includes(id)));
    } catch {
      return new Set();
    }
  }

  /** Folds (`on`) or unfolds the blocks `ids`, remembered in this browser; the caller draws. */
  fold(ids, on) {
    const known = new Set(this.data.blocks.map((block) => block.id));
    for (const id of ids) {
      if (on) {
        this.folded.add(id);
        // Folded by hand while the page is narrowed: then it stays so.
        (this.refolded ??= new Set()).add(id);
      } else this.folded.delete(id);
    }
    for (const id of this.folded) if (!known.has(id)) this.folded.delete(id);
    try {
      if (this.folded.size > 0) window.localStorage.setItem(this.foldKey, JSON.stringify([...this.folded]));
      else window.localStorage.removeItem(this.foldKey);
    } catch {
      // Not remembered; it still folds now.
    }
  }

  semester(semester) {
    const every = this.data.blocks.filter((block) => block.semester === semester);
    // The school's standard, and set apart below it the offered blocks (`subject-blocks`), filled like any block.
    const blocks = every.filter((block) => !block.offered);
    const offers = every.filter((block) => block.offered);
    // An offered block is every teacher's to add.
    const offer = this.footField({
      fieldKey: `new-offer-field-${semester}`,
      buttonKey: `new-offer-${semester}`,
      label: t("exam.offers.newOffer", { semester }),
      buttonLabel: t("exam.offers.add"),
      buttonName: t("exam.offers.addTo", { semester }),
      maxlength: 80,
      store: (title, focusKey, field) => this.change(`/curricula/${this.data.id}/blocks`, "POST", { grade: this.data.grade, semester, title, offered: true }, { focusKey, clear: field }),
    });
    // One quiet row at the semester's foot, its field on demand (planning-quiet-editing D7); adding a block is a write to the frame.
    const add = !this.frame ? null : this.footField({
      fieldKey: `new-block-field-${semester}`,
      buttonKey: `new-block-${semester}`,
      label: t("exam.curriculum.newBlock", { semester }),
      buttonLabel: t("exam.curriculum.addBlock"),
      buttonName: t("exam.curriculum.addBlockTo", { semester }),
      maxlength: 80,
      store: (title, focusKey, field) => {
        const first = this.data.blocks.length === 0;
        // The first block leads on to its pages, unless a field is typed in by then.
        const focusAfter = (answer) => {
          const typing = document.activeElement;
          if (!first || answer.blocks.length === 0 || (typing !== field && typing?.matches("input, textarea"))) return null;
          this.open.delete(`new-block-field-${semester}`);
          return `add-pages-${answer.blocks[0].id}`;
        };
        return this.change(`/curricula/${this.data.id}/blocks`, "POST", { grade: this.data.grade, semester, title }, { focusKey, clear: field, focusAfter });
      },
    });
    const allFolded = every.length > 0 && every.every((block) => this.isFolded(block));
    const foldAll =
      every.length === 0
        ? null
        : button({
            label: allFolded ? t("exam.curriculum.unfoldAll") : t("exam.curriculum.foldAll"),
            class: "sl-exam-quiet-action sl-exam-fold-all",
            "data-focus": `fold-all-${semester}`,
            "aria-label": allFolded ? t("exam.curriculum.unfoldAllOf", { semester }) : t("exam.curriculum.foldAllOf", { semester }),
            action: () => {
              this.fold(every.map((block) => block.id), !allFolded);
              this.take(this.data, `fold-all-${semester}`);
            },
          });
    return h(
      "section",
      { class: "sl-exam-semester", "data-semester": String(semester) },
      // The board's head of a semester: `4 WS` above its name.
      h("div", { class: "sl-exam-semester-head" }, h("div", { class: "sl-exam-semester-place" }, h("strong", {}, `${this.data.grade} ${semester === 1 ? t("exam.board.ws") : t("exam.board.ss")}`), h("h2", {}, (semester === 1 ? t("exam.curriculum.semester1") : t("exam.curriculum.semester2")))), foldAll),
      h("div", { class: "sl-exam-blocks", "data-semester": String(semester) }, blocks.length === 0 ? h("p", { class: "sl-exam-quiet sl-exam-blocks-empty" }, t("exam.curriculum.noBlocks")) : blocks.map((block) => this.block(block, blocks))),
      add ? h("div", { class: "sl-exam-block-add" }, add) : null,
      h(
        "div",
        { class: "sl-exam-offers", role: "group", "aria-label": t("exam.offers.headingOf", { semester }) },
        h("div", { class: "sl-exam-offers-head" }, h("h3", {}, t("exam.offers.heading")), h("span", { class: "sl-exam-quiet" }, t("exam.offers.hint"))),
        offers.length === 0 ? null : h("div", { class: "sl-exam-blocks is-offers", "data-semester": String(semester), "data-offered": "" }, offers.map((block) => this.block(block, offers))),
        h("div", { class: "sl-exam-block-add" }, offer)
      )
    );
  }

  /**
   * A block: its head and its items. Its title, its place and that it exists
   * are the frame: a session that may not change it reads the title as text
   * and gets no grip and no menu; what the block holds stays to be changed.
   */
  block(block, siblings) {
    // A block of the school's standard is the frame's; an offered block is every teacher's (`subject-blocks`).
    const frame = this.mayBlock(block);
    const use = this.useWord(block);
    // The title as text, a field when worked on (planning-quiet-editing D1).
    const title = !frame ? h("span", { class: "sl-exam-block-title" }, block.title) : quietText({
      value: block.title,
      focusKey: `block-title-${block.id}`,
      open: this.open,
      brick: false,
      class: "sl-exam-block-title",
      name: t("exam.curriculum.blockTitleNamed", { title: block.title }),
      field: () => {
        const field = h("textarea", { rows: "1", maxlength: "80", class: "sl-exam-block-title-field", "data-focus": `block-title-${block.id}`, "aria-label": t("exam.curriculum.blockTitleOf", { title: block.title }) }, block.title);
        return saveOnChange(field, { save: (value) => examApi(`/curriculum-blocks/${block.id}`, { method: "PATCH", body: { title: value } }), check: (value) => (value.trim() === "" ? t("exam.curriculum.blockTitleMissing") : null), onSaved: (answer, value) => (block.title = value) });
      },
    });
    const handle = !frame ? null : h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-block-handle", "data-focus": `block-${block.id}`, "data-block-handle": String(block.id), "aria-label": t("exam.curriculum.blockHandle", { title: block.title }), title: t("exam.curriculum.handleHint") },
      icon("grip-vertical")
    );
    const semesterName = block.semester === 1 ? t("exam.curriculum.semester1") : t("exam.curriculum.semester2");
    handle?.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const at = siblings.indexOf(block) + (event.key === "ArrowUp" ? -1 : 1);
      if (at < 0 || at >= siblings.length) return announce(t("exam.curriculum.cannotMove", { label: block.title }));
      this.change(`/curriculum-blocks/${block.id}/move`, "PUT", { position: at }, { focusKey: `block-${block.id}`, told: () => t("exam.curriculum.blockMovedTo", { title: block.title, position: at + 1, count: siblings.length, semester: semesterName }) });
    });
    const other = block.semester === 1 ? 2 : 1;
    const actions = !frame ? null : menu({
      label: t("exam.curriculum.blockMenu", { title: block.title }),
      single: true,
      target: block.title,
      items: [
        { key: "semester", label: (other === 1 ? t("exam.curriculum.toSemester1") : t("exam.curriculum.toSemester2")), action: () => this.change(`/curriculum-blocks/${block.id}/move`, "PUT", { semester: other, position: this.data.blocks.filter((each) => each.semester === other && Boolean(each.offered) === Boolean(block.offered)).length }, { focusKey: `block-${block.id}` }) },
        // Into the school's standard and out of it: the frame's.
        ...(this.frame ? [{ key: "offered", label: block.offered ? t("exam.offers.intoStandard") : t("exam.offers.outOfStandard"), action: () => this.setOffered(block, !block.offered) }] : []),
        { key: "remove", label: t("exam.curriculum.removeBlock"), action: () => this.removeBlock(block, siblings) },
      ],
    });
    const folded = this.isFolded(block);
    const contents = `sl-exam-block-contents-${block.id}`;
    const toggle = h(
      "button",
      {
        type: "button",
        class: "sl-exam-icon-button sl-exam-block-fold",
        "data-focus": `fold-${block.id}`,
        "aria-expanded": folded ? "false" : "true",
        "aria-controls": contents,
        "aria-label": t("exam.curriculum.blockContents", { title: block.title }),
        title: folded ? t("exam.curriculum.unfold") : t("exam.curriculum.fold"),
        onClick: () => {
          this.fold([block.id], !folded);
          this.take(this.data, `fold-${block.id}`);
        },
      },
      icon(folded ? "chevron-right" : "chevron-down")
    );
    // Folded, its items stay in the document, hidden: a drop counts its position as before.
    const items = h("ol", { class: "sl-exam-items", "data-block": String(block.id), id: contents, hidden: folded }, block.items.map((item) => this.item(item, block)));
    // As part of the standard, or with `offered` as offers (`block-page-offers`), which the line shown takes at once when the session may change it.
    const addPages = async (offered = false) => {
      const inUse = new Map();
      for (const each of this.data.blocks) for (const item of each.items) if (item.kind === "page") inUse.set(item.path, [...new Set([...(inUse.get(item.path) ?? []), each.title])]);
      const paths = await pickPages({ inUse });
      if (paths.length === 0) return;
      const items = paths.map((path) => ({ kind: "page", path }));
      if (!offered) await this.change(`/curriculum-blocks/${block.id}/items`, "POST", { items }, { focusKey: `add-pages-${block.id}` });
      else await this.change(`/curriculum-blocks/${block.id}/items`, "POST", { items, offered: true }, { focusKey: `add-offer-${block.id}`, undoText: (answer) => this.offersAdded(answer, paths.length, block) });
    };
    // One quiet button for the rarer way in: it asks what is added as an offer, pages or an online test.
    const addOffer = menu({
      label: t("exam.pageOffers.addTo", { title: block.title }),
      single: true,
      target: block.title,
      class: "sl-exam-quiet-action sl-exam-add-offer",
      items: [
        {
          key: "add-offer",
          label: t("exam.pageOffers.add"),
          choices: [
            { key: "offer-pages", label: t("exam.curriculum.addPages"), action: () => addPages(true) },
            { key: "offer-online-test", label: t("exam.planned.addOnlineTest"), action: () => this.addOnlineTest(block, true) },
          ],
        },
      ],
    });
    addOffer.querySelector("button").dataset.focus = `add-offer-${block.id}`;
    // The block's foot in one quiet row, "Add pages" its one emphasised action, the text's field on demand (planning-quiet-editing D7).
    const addText = this.footField({
      fieldKey: `new-text-field-${block.id}`,
      buttonKey: `add-text-${block.id}`,
      label: t("exam.curriculum.newTextIn", { title: block.title }),
      buttonLabel: t("exam.curriculum.addText"),
      buttonName: t("exam.curriculum.addTextTo", { title: block.title }),
      maxlength: 200,
      store: (text, focusKey, field) => this.change(`/curriculum-blocks/${block.id}/items`, "POST", { items: [{ kind: "text", text }] }, { focusKey, clear: field }),
    });
    return h(
      "section",
      { class: `sl-exam-block${folded ? " is-folded" : ""}`, "data-block": String(block.id), "aria-label": block.title },
      h("div", { class: "sl-exam-block-head" }, handle, toggle, title, use ? h("span", { class: "sl-exam-offer-use" }, use) : null, blockCounts(block, Boolean(this.data.line)), actions, this.ticks.counts(block)),
      // What the block covers in the line shown: only that can be ticked on its pages and online tests.
      folded ? null : this.coversLine(block),
      items,
      h(
        "div",
        { class: "sl-exam-block-add-items", hidden: folded },
        button({ label: t("exam.curriculum.addPages"), kind: "primary", class: "sl-exam-add-pages is-small", "data-focus": `add-pages-${block.id}`, "aria-label": t("exam.curriculum.addPagesTo", { title: block.title }), action: addPages }),
        addText,
        button({ label: t("exam.planned.addOnlineTest"), class: "sl-exam-add-online-test sl-exam-quiet-action", "data-focus": `add-online-test-${block.id}`, "aria-label": t("exam.planned.addOnlineTestTo", { title: block.title }), action: () => this.addOnlineTest(block) }),
        addOffer,
        button({ label: t("exam.curriculum.addDivider"), class: "sl-exam-add-divider sl-exam-quiet-action", "data-focus": `add-divider-${block.id}`, "aria-label": t("exam.curriculum.addDividerTo", { title: block.title }), action: () => this.change(`/curriculum-blocks/${block.id}/items`, "POST", { items: [{ kind: "divider" }] }, { focusKey: `add-divider-${block.id}` }) })
      )
    );
  }

  /** The item's label for the handle and the ghost. */
  static itemLabel(item) {
    return item.kind === "page" ? (item.dead ? item.path : item.name) : item.kind === "text" || item.kind === "onlinetest" ? item.text : t("exam.curriculum.divider");
  }

  item(item, block) {
    const label = CurriculumView.itemLabel(item);
    // The name of its controls: its title, its kind and its block (planning-ui-foundations D8).
    const name = controlName(t, { title: label, kind: item.kind === "page" && !item.dead ? item.materialKind ?? null : null, where: block.title });
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-item-handle", "data-focus": `item-${item.id}`, "data-item-handle": String(item.id), "aria-label": t("exam.curriculum.itemHandle", { label: name }), title: t("exam.curriculum.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      this.stepItem(item, block, event.key === "ArrowUp" ? -1 : 1, event.fromBrick ? `item-brick-${item.id}` : `item-${item.id}`);
    });
    const mark = this.marks.mark(item);
    let body;
    if (item.kind === "page") {
      const note = h("input", { type: "text", maxlength: "200", value: item.note ?? "", class: "sl-exam-item-note", "data-focus": `note-${item.id}`, placeholder: t("exam.curriculum.notePlaceholder"), "aria-label": t("exam.curriculum.note", { label: name }) });
      saveOnChange(note, { save: (value) => examApi(`/curriculum-items/${item.id}`, { method: "PATCH", body: { note: value } }), onSaved: (answer, value) => ((item.note = value), this.marks.edited(item)) });
      const another = item.dead ? button({ label: t("exam.curriculum.anotherPage"), class: "sl-exam-item-another", "data-focus": `another-page-${item.id}`, "aria-label": t("exam.curriculum.anotherPageFor", { label: name }), "aria-haspopup": "dialog", action: () => this.anotherPage(item, label) }) : null;
      // The number of competences before the note: a note that opens on mouse-over must not push it from under the pointer.
      body = [pageLine(item, [mark, this.slideSlot(item, name)]), another, this.useWords(item, block), this.ticks.chip(item, name), note];
    } else if (item.kind === "text") {
      // A text item reads as text, in full, a field when worked on (planning-quiet-editing D1).
      body = [
        mark,
        quietText({
          value: item.text,
          focusKey: `text-${item.id}`,
          open: this.open,
          class: "sl-exam-item-text",
          field: () => {
            const text = h("textarea", { rows: "1", maxlength: "200", class: "sl-exam-item-text-field", "data-focus": `text-${item.id}`, "aria-label": t("exam.curriculum.textOf", { label: name }) }, item.text);
            return saveOnChange(text, { save: (value) => examApi(`/curriculum-items/${item.id}`, { method: "PATCH", body: { text: value } }), check: (value) => (value.trim() === "" ? t("exam.curriculum.textMissing") : null), onSaved: (answer, value) => ((item.text = value), this.marks.edited(item)) });
          },
        }),
      ];
    } else if (item.kind === "onlinetest") {
      // Renamed in its settings, for every place it stands (assessments-from-planning D2).
      body = [h("span", { class: "sl-exam-plan-tag" }, plannedKindName("onlinetest")), mark, h("span", { class: "sl-exam-item-text" }, item.text), this.useWords(item, block), this.ticks.chip(item, name)];
    } else {
      body = [h("hr", { class: "sl-exam-divider", "aria-label": t("exam.curriculum.divider") })];
    }
    // After removing it the focus goes to the item after it, or before it, or to the block's "Add pages" (planning-ui-foundations).
    const at = block.items.indexOf(item);
    const heir = block.items[at + 1] ?? block.items[at - 1] ?? null;
    const remove = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-item-remove", "aria-label": t("exam.curriculum.removeItem", { label: name }), title: t("exam.curriculum.removeItem", { label: name }), onClick: () => this.change(`/curriculum-items/${item.id}`, "DELETE", undefined, { focusKey: heir ? `item-brick-${heir.id}` : `add-pages-${block.id}`, undoText: t("exam.curriculum.itemRemoved", { label }) }) },
      icon("x")
    );
    const brick = item.kind !== "divider";
    return h(
      "li",
      {
        // What the line shown does not use is set apart, and says which it is in words (`useWords`).
        class: `sl-exam-item sl-exam-item-${item.kind}${item.dead ? " is-dead" : ""}${brick ? " sl-exam-brick" : ""}${item.offered ? " is-offer" : ""}${isUsed(item) ? "" : " is-unused"} is-movable`,
        "data-item": String(item.id),
        "data-focus": `item-brick-${item.id}`,
        "aria-label": item.kind === "divider" ? controlName(t, { title: label, where: block.title }) : null,
        "aria-description": this.marks.describe(item, item.kind === "text" ? t("exam.planning.changeHint") : null),
        "data-brick": brick ? brickOf(item) : null,
        "data-kind": brick && !item.dead ? item.materialKind ?? null : null,
      },
      h("div", { class: "sl-exam-item-body" }, this.settingsIcon(item, block), body),
      // Its grip and remove button in one chip, shown on the brick pointed at or focused (planning-quiet-editing D2).
      h("span", { class: "sl-exam-brick-tools" }, handle, this.slideToggle(item, name), this.itemMenu(item, block, name), remove),
      this.ticks.row(item, name)
    );
  }

  /** The icon of graded work with the dialog of its settings, which hold for every class (assessments-from-planning D6); null for any other item. */
  settingsIcon(item, block) {
    if (!item.graded || !item.readiness) return null;
    const title = CurriculumView.itemLabel(item);
    const focusKey = `planned-${item.id}`;
    return plannedIcon({
      title,
      readiness: item.readiness,
      focusKey,
      open: () =>
        openPlannedSettings({
          curriculumId: this.data.id,
          item: { kind: item.graded, path: item.path ?? null, setupId: item.setupId ?? null, title, href: item.dead ? null : item.href ?? null, setup: item.setup, readiness: item.readiness },
          blockId: block.id,
          onSaved: async () => this.take(await examApi(`/curricula/${this.data.id}`), null),
          onClose: () => this.root.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true }),
        }),
    });
  }

  /**
   * "Add an online test": its title and its units, proposed from the block's
   * presentations; stored as the block's last item - with `offered` as an
   * offer (`block-page-offers`), told with Undo and with the line that took it.
   */
  addOnlineTest(block, offered = false) {
    openNewOnlineTest({
      curriculumId: this.data.id,
      blockId: block.id,
      title: block.title,
      // A refusal is the dialog's to tell, so the request is sent here and not through `change`.
      add: async (item) => {
        if (!offered) return this.take(await countedAsSaving(examApi(`/curriculum-blocks/${block.id}/items`, { method: "POST", body: { items: [item] } })), `add-online-test-${block.id}`);
        let token = null;
        const answer = await countedAsSaving(examApi(`/curriculum-blocks/${block.id}/items`, { method: "POST", body: { items: [item], offered: true }, onUndo: (given) => (token = given) }));
        clearRefusals();
        this.take(answer, `add-offer-${block.id}`);
        const text = this.offersAdded(answer, 1, block);
        if (token) undoNotice({ text, token, onUndone: () => this.reload() });
        else announce(text);
        return null;
      },
    });
  }

  /**
   * Moves `item` one place up or down; past its block's edge into the
   * neighbouring block. Announced with its new place among its block's items,
   * or that it can go no further (planning-ui-foundations D9). The focus
   * stays on `focusKey`, its grip's or its brick's.
   */
  stepItem(item, block, step, focusKey = `item-${item.id}`) {
    const label = CurriculumView.itemLabel(item);
    const told = (answer) => {
      const now = answer.blocks.find((each) => each.items.some((one) => one.id === item.id));
      if (!now) return "";
      return t("exam.curriculum.itemMovedTo", { label, position: now.items.findIndex((one) => one.id === item.id) + 1, count: now.items.length, block: now.title });
    };
    const blocks = [1, 2].flatMap((semester) => this.data.blocks.filter((each) => each.semester === semester));
    const at = block.items.findIndex((each) => each.id === item.id);
    const target = at + step;
    if (target >= 0 && target < block.items.length) return this.change(`/curriculum-items/${item.id}/move`, "PUT", { position: target }, { focusKey, told });
    const neighbour = blocks[blocks.indexOf(block) + step];
    if (!neighbour) {
      announce(t("exam.curriculum.cannotMove", { label }));
      return null;
    }
    return this.change(`/curriculum-items/${item.id}/move`, "PUT", { blockId: neighbour.id, position: step < 0 ? neighbour.items.length : 0 }, { focusKey, told });
  }

  /** Removes a block with Undo; the focus goes to the block after it, or before it, or to the semester's field for a new block. */
  removeBlock(block, siblings) {
    const at = siblings.indexOf(block);
    const heir = siblings[at + 1] ?? siblings[at - 1] ?? null;
    return this.change(`/curriculum-blocks/${block.id}`, "DELETE", undefined, { focusKey: heir ? `block-${heir.id}` : `${block.offered ? "new-offer" : "new-block"}-${block.semester}`, undoText: t("exam.curriculum.blockRemoved", { title: block.title }) });
  }

  // ------------------------------------------------------------- dragging

  sourceOf(element) {
    // The boxes' columns are no part of what a brick is grabbed by (curriculum-competences D6).
    if (element.closest(".sl-exam-ticks")) return null;
    // A legal competence by its grip: it moves with its competences.
    const legal = element.closest("[data-legal-handle]");
    if (legal) {
      const row = legal.closest("li");
      return { kind: "legal", id: Number(legal.dataset.legalHandle), element: row, label: row.querySelector(".sl-exam-legal-name").textContent.trim() };
    }
    const competence = element.closest("[data-competence-handle]");
    if (competence) {
      const row = competence.closest("li");
      return { kind: "competence", id: Number(competence.dataset.competenceHandle), element: row, label: row.querySelector(".sl-exam-competence-name").textContent.trim() };
    }
    // An item by its grip or anywhere on its brick (planning-bricks D3).
    const itemHandle = element.closest("[data-item-handle]") ?? element.closest(".sl-exam-item")?.querySelector("[data-item-handle]");
    if (itemHandle) {
      const li = itemHandle.closest("li");
      return { kind: "item", id: Number(itemHandle.dataset.itemHandle), element: li, label: li.querySelector(".sl-exam-item-body")?.textContent.trim() || t("exam.curriculum.divider") };
    }
    const blockHandle = element.closest("[data-block-handle]");
    if (blockHandle) {
      const section = blockHandle.closest(".sl-exam-block");
      return { kind: "block", id: Number(blockHandle.dataset.blockHandle), element: section, label: section.getAttribute("aria-label"), offered: section.closest(".sl-exam-blocks")?.dataset.offered !== undefined };
    }
    return null;
  }

  targetAt(x, y, dragged) {
    const under = document.elementFromPoint(x, y);
    if (!under || !this.root.contains(under)) return null;
    if (dragged.kind === "legal") {
      const rows = [...(under.closest(".sl-exam-legal-list")?.querySelectorAll(":scope > li[data-legal-row]") ?? [])].filter((row) => Number(row.dataset.legalRow) !== dragged.id);
      return nearestOf(rows, y) ?? null;
    }
    if (dragged.kind === "competence") {
      // Within the group under the pointer, a group without competences takes it as its first, and between two groups the nearer one counts.
      const groups = [...this.root.querySelectorAll(".sl-exam-competences .sl-exam-competence-list")];
      const group = under.closest(".sl-exam-legal")?.querySelector(".sl-exam-competence-list") ?? under.closest(".sl-exam-competence-list") ?? (under.closest(".sl-exam-competences") ? nearestOf(groups, y)?.element : null);
      if (!group) return null;
      const rows = [...group.querySelectorAll(":scope > li")].filter((row) => Number(row.dataset.competenceRow) !== dragged.id);
      return nearestOf(rows, y) ?? { element: group.closest(".sl-exam-legal")?.querySelector(".sl-exam-legal-row") ?? group, zone: "into" };
    }
    if (dragged.kind === "item") {
      const li = under.closest(".sl-exam-item");
      if (li && Number(li.dataset.item) !== dragged.id) return { element: li, zone: halfOf(li, y) };
      // In the gap between two blocks the nearer block counts, so the slot does not close there and open again.
      const blocks = under.closest(".sl-exam-blocks");
      const block = under.closest(".sl-exam-block") ?? (blocks ? nearestOf(blocks.querySelectorAll(":scope > .sl-exam-block"), y)?.element : null);
      if (!block || li) return null;
      // A folded block takes the item at its end, on its head.
      if (block.classList.contains("is-folded")) return { element: block.querySelector(".sl-exam-block-head"), zone: "into" };
      const list = block.querySelector(".sl-exam-items");
      const others = [...list.querySelectorAll(":scope > .sl-exam-item")].filter((each) => Number(each.dataset.item) !== dragged.id);
      return nearestOf(others, y) ?? { element: list, zone: "into" };
    }
    // A block moves among its like: the school's standard and the offered blocks each keep their own order.
    const block = under.closest(".sl-exam-block");
    if (block && Number(block.dataset.block) !== dragged.id) return (block.closest(".sl-exam-blocks")?.dataset.offered !== undefined) === Boolean(dragged.offered) ? { element: block, zone: halfOf(block, y) } : null;
    const list = under.closest(".sl-exam-semester")?.querySelector(dragged.offered ? ".sl-exam-blocks.is-offers" : ".sl-exam-blocks:not(.is-offers)");
    if (!list || block) return null;
    const others = [...list.querySelectorAll(":scope > .sl-exam-block")].filter((each) => Number(each.dataset.block) !== dragged.id);
    return nearestOf(others, y) ?? { element: list, zone: "into" };
  }

  dropAt(dragged, element, zone) {
    if (dragged.kind === "legal") {
      const rows = [...element.parentElement.querySelectorAll(":scope > li[data-legal-row]")].filter((row) => Number(row.dataset.legalRow) !== dragged.id);
      return this.change(`/legal-competences/${dragged.id}/move`, "PUT", { position: rows.indexOf(element) + (zone === "after" ? 1 : 0) }, { focusKey: `legal-${dragged.id}` });
    }
    if (dragged.kind === "competence") {
      // The list it lands in names its legal competence; the flat list and the last group name none.
      const list = zone === "into" ? element.closest(".sl-exam-legal")?.querySelector(".sl-exam-competence-list") ?? element : element.parentElement;
      const rows = [...list.children].filter((row) => Number(row.dataset.competenceRow) !== dragged.id);
      const legalId = list.dataset.legal === "" ? null : Number(list.dataset.legal);
      return this.change(`/competences/${dragged.id}/move`, "PUT", { legalId, position: zone === "into" ? 0 : rows.indexOf(element) + (zone === "after" ? 1 : 0) }, { focusKey: `competence-${dragged.id}` });
    }
    if (dragged.kind === "item") {
      const folded = element.closest(".sl-exam-block")?.classList.contains("is-folded") === true;
      const list = folded ? element.closest(".sl-exam-block").querySelector(".sl-exam-items") : zone === "into" ? element : element.closest(".sl-exam-items");
      const blockId = Number(list.dataset.block);
      const others = [...list.querySelectorAll(":scope > .sl-exam-item")].filter((li) => Number(li.dataset.item) !== dragged.id);
      const position = zone === "into" ? others.length : others.indexOf(element) + (zone === "after" ? 1 : 0);
      return this.change(`/curriculum-items/${dragged.id}/move`, "PUT", { blockId, position }, { focusKey: folded ? (this.frame ? `block-${blockId}` : `fold-${blockId}`) : `item-${dragged.id}` });
    }
    const list = zone === "into" ? element : element.closest(".sl-exam-blocks");
    const semester = Number(list.dataset.semester);
    const others = [...list.querySelectorAll(":scope > .sl-exam-block")].filter((section) => Number(section.dataset.block) !== dragged.id);
    const position = zone === "into" ? others.length : others.indexOf(element) + (zone === "after" ? 1 : 0);
    return this.change(`/curriculum-blocks/${dragged.id}/move`, "PUT", { semester, position }, { focusKey: `block-${dragged.id}` });
  }
}

defineExamElement("curricula", CurriculaView);
defineExamElement("curriculum", CurriculumView);
