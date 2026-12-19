/**
 * The curricula's pages (`curriculum`, curriculum-and-lesson-plan design D1,
 * D7): `<sl-exam-curricula>` lists them and creates one, `<sl-exam-curriculum>`
 * edits one - its name, its blocks under the two semesters, and their items:
 * pages of the corpus with their kind and a note, texts and dividers.
 *
 * Every change is saved as it is made; the server answers the curriculum,
 * which is drawn anew with the focus put back where it was. Removing an item
 * or a block offers Undo; deleting the curriculum asks first, naming the
 * courses that use it. Blocks and items are reordered by dragging
 * (`grid-drag.js`) and by Alt with the arrow keys on their handle.
 *
 * An item is a brick in its kind's colour (planning-bricks), grabbed anywhere
 * but its fields, links and buttons; a block's head counts what it holds.
 *
 * A curriculum's page lists its lesson plans (the code's forecasts,
 * several-lesson-plans D5) with the courses that chose each, and creates a
 * new one. A lesson plan's link names the reader's own course when exactly
 * one of them chose it, so its page opens with that course in the bar.
 */

import { button, countedAsSaving, defineExamElement, ExamElement, examApi, focusField, h, menu, pageHelp, refusal, saveOnChange, saveStatus, t, undoNotice } from "./frame.js";
import { enableGridDrag, halfOf, nearestOf } from "./grid-drag.js";
import { pickPages } from "./handout-picker.js";
import { icon } from "./icons.js";
import { barQuery } from "./bar.js";
import { kindBadge } from "./kind-badge.js";

export { kindBadge };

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

/** A page item or entry: its kind, its name as a link, or the dead mark with its stored path. */
export function pageLine(page) {
  if (page.dead) {
    return h(
      "span",
      { class: "sl-exam-page is-dead" },
      h("span", { class: "sl-exam-dead-mark" }, t("exam.curriculum.dead")),
      " ",
      h("code", { class: "sl-exam-dead-path" }, page.path)
    );
  }
  const name = page.href ? h("a", { href: page.href, class: "sl-exam-page-link" }, page.name) : h("span", { class: "sl-exam-page-name" }, page.name);
  return h("span", { class: "sl-exam-page" }, kindBadge(page.materialKind), " ", name);
}

/**
 * A click on a brick that is no drag and hits none of its controls opens its
 * note's field (planning-bricks D7): the way to a note for a pointer, beside
 * Tab for the keyboard.
 */
export function openNoteOnClick(root) {
  root.addEventListener("click", (event) => {
    if (event.target.closest("a, button, input, textarea, select, label")) return;
    const field = event.target.closest(".sl-exam-brick")?.querySelector(".sl-exam-item-note, .sl-exam-plan-note-field");
    if (field && document.activeElement !== field) focusField(field);
  });
}

/** What kind of brick an item or entry is (planning-bricks): a page, a dead page, or a text. */
export function brickOf(entry) {
  if (entry.kind === "text") return "text";
  // A homework's or project's hand-out or due brick (lesson-log-tasks D7): one colour, told apart in words.
  if (entry.kind === "task") return "task";
  return entry.dead ? "dead" : "page";
}

/**
 * A block's head tells what it holds (`curriculum`): the number of pages of
 * each kind, in the kind's colour with its letters, and of texts; an empty
 * block says so.
 */
function blockCounts(block) {
  const kinds = new Map();
  let texts = 0;
  for (const item of block.items) {
    if (item.kind === "text") texts += 1;
    else if (item.kind === "page" && !item.dead && item.materialKind) kinds.set(item.materialKind, (kinds.get(item.materialKind) ?? 0) + 1);
  }
  const parts = [...kinds].map(([kind, count]) => h("span", { class: "sl-exam-block-count" }, `${count} `, kindBadge(kind)));
  if (texts > 0) parts.push(h("span", { class: "sl-exam-block-count is-text" }, t("exam.curriculum.countText", { count: texts })));
  if (block.items.length === 0) parts.push(h("span", { class: "sl-exam-block-count is-empty" }, t("exam.curriculum.blockEmpty")));
  return h("span", { class: "sl-exam-block-counts", role: "group", "aria-label": t("exam.curriculum.blockCounts") }, parts);
}

// ------------------------------------------------------------------ the list

class CurriculaView extends ExamElement {
  async load() {
    return examApi("/curricula");
  }

  render({ curricula }) {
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
    const form = h(
      "form",
      { class: "sl-exam-curricula-create", onSubmit: create },
      h("label", { for: "sl-exam-curricula-new" }, t("exam.curriculum.newName")),
      h("div", { class: "sl-exam-field-line" }, Object.assign(name, { id: "sl-exam-curricula-new" }), button({ label: t("exam.curriculum.create"), kind: "primary", type: "submit" })),
      message
    );
    const help = pageHelp({ id: "curricula", content: [h("p", {}, t("exam.curriculum.listHelp")), ...planningFlow()] });
    if (curricula.length === 0) {
      return h("div", { class: "sl-exam sl-exam-curricula" }, help, h("p", { class: "sl-exam-empty" }, t("exam.curriculum.empty")), form);
    }
    const rows = curricula.map((curriculum) =>
      h(
        "tr",
        { "data-curriculum": String(curriculum.id) },
        h("th", { scope: "row" }, h("a", { href: `/exam/curricula/${curriculum.id}${barQuery()}` }, curriculum.name)),
        h("td", { class: "sl-exam-number" }, String(curriculum.items)),
        h("td", {}, curriculum.courses.length === 0 ? h("span", { class: "sl-exam-quiet" }, t("exam.curriculum.noCourses")) : curriculum.courses.map((course) => `${course.className.toUpperCase()} ${course.subject}`).join(", "))
      )
    );
    return h(
      "div",
      { class: "sl-exam sl-exam-curricula" },
      help,
      h(
        "table",
        { class: "sl-exam-table sl-exam-curricula-table" },
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("exam.curriculum.name")), h("th", { scope: "col" }, t("exam.curriculum.items")), h("th", { scope: "col" }, t("exam.curriculum.courses")))),
        h("tbody", {}, rows)
      ),
      form
    );
  }
}

// ------------------------------------------------------------- one curriculum

class CurriculumView extends ExamElement {
  async load() {
    return examApi(`/curricula/${encodeURIComponent(this.params.curriculum)}`);
  }

  render(data) {
    this.data = data;
    // The lesson plans as the full reading answers them, with the courses in the reader's scope and their own course.
    this.forecasts = data.forecasts ?? [];
    this.root ??= h("div", { class: "sl-exam sl-exam-curriculum" });
    this.status ??= saveStatus();
    this.help ??= pageHelp({ id: "curriculum", content: [h("p", {}, t("exam.curriculum.help")), h("p", {}, t("exam.curriculum.helpKeys")), ...planningFlow()] });
    this.draw();
    if (!this.dragging) {
      this.dragging = true;
      enableGridDrag(this.root, { sourceOf: (element) => this.sourceOf(element), targetAt: (x, y, item) => this.targetAt(x, y, item), drop: (item, element, zone) => this.dropAt(item, element, zone) });
      openNoteOnClick(this.root);
    }
    return this.root;
  }

  /** Takes a curriculum the server answered and draws it, the focus back on `focusKey` or where it was. */
  take(curriculum, focusKey = this.focusKey()) {
    this.data = curriculum;
    this.draw();
    if (focusKey) focusField(this.root.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`));
  }

  /** The `data-focus` key of the focused control, to find it again after a redraw. */
  focusKey() {
    return this.root.contains(document.activeElement) ? document.activeElement.closest("[data-focus]")?.dataset.focus ?? null : null;
  }

  /** Sends a change that answers the curriculum; refusals are told at the page's save status. */
  async change(path, method, body, { focusKey, undoText } = {}) {
    let token = null;
    try {
      const answer = await countedAsSaving(examApi(path, { method, body, onUndo: (given) => (token = given) }));
      this.take(answer, focusKey);
      if (token) undoNotice({ text: undoText, token, onUndone: () => this.reload() });
      return answer;
    } catch (error) {
      this.notice.textContent = refusal(error);
      this.notice.hidden = false;
      return null;
    }
  }

  draw() {
    const { data } = this;
    this.notice = h("p", { class: "sl-exam-message", role: "alert", hidden: true });
    const name = h("input", { type: "text", maxlength: "80", value: data.name, class: "sl-exam-curriculum-name", "data-focus": "name", "aria-label": t("exam.curriculum.name") });
    saveOnChange(name, { save: (value) => examApi(`/curricula/${data.id}`, { method: "PATCH", body: { name: value } }), check: (value) => (value.trim() === "" ? t("exam.curriculum.nameMissing") : null) });
    const used = data.courses.length === 0 ? t("exam.curriculum.usedByNone") : t("exam.curriculum.usedBy", { courses: data.courses.map((course) => `${course.className.toUpperCase()} ${course.subject}`).join(", ") });
    const actions = menu({
      label: t("exam.curriculum.menu"),
      items: () => [
        {
          key: "delete",
          label: t("exam.curriculum.delete"),
          confirm: { question: t("exam.curriculum.deleteQuestion", { count: data.usedBy, name: data.name }), label: t("exam.curriculum.deleteConfirm") },
          action: async () => {
            try {
              await examApi(`/curricula/${data.id}`, { method: "DELETE" });
              window.location.assign(`/exam/curricula${barQuery()}`);
            } catch (error) {
              this.notice.textContent = refusal(error);
              this.notice.hidden = false;
            }
          },
        },
      ],
    });
    const head = h(
      "div",
      { class: "sl-exam-curriculum-head" },
      h("label", { class: "sl-exam-curriculum-name-label" }, t("exam.curriculum.name"), " ", name),
      this.status,
      actions
    );
    const back = h("p", { class: "sl-exam-curriculum-back" }, h("a", { href: `/exam/curricula${barQuery()}` }, t("exam.curriculum.allCurricula")));
    const semesters = [1, 2].map((semester) => this.semester(semester));
    this.root.replaceChildren(back, this.help, head, h("p", { class: "sl-exam-curriculum-used" }, used), this.notice, this.lessonPlans(), ...semesters);
  }

  /**
   * Its lesson plans (`lesson-forecast`): each by name as a link with the
   * courses of the current year that chose it, and a field that creates a
   * new one and opens it.
   */
  lessonPlans() {
    const { data } = this;
    const message = h("p", { class: "sl-exam-message", role: "alert", hidden: true });
    const name = h("input", { type: "text", maxlength: "80", class: "sl-exam-forecast-new-name", "data-focus": "new-forecast", placeholder: t("exam.forecast.newName"), "aria-label": t("exam.forecast.newName") });
    const create = async (event) => {
      event.preventDefault();
      if (name.value.trim() === "") return focusField(name);
      message.hidden = true;
      try {
        const created = await countedAsSaving(examApi(`/curricula/${data.id}/forecasts`, { method: "POST", body: { name: name.value } }));
        window.location.assign(`/exam/forecasts/${created.id}${barQuery()}`);
      } catch (error) {
        message.textContent = refusal(error);
        message.hidden = false;
        focusField(name);
      }
      return null;
    };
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
    return h(
      "section",
      { class: "sl-exam-curriculum-forecasts" },
      h("h2", {}, t("exam.forecast.listHeading")),
      list,
      h("form", { class: "sl-exam-forecast-create", onSubmit: create }, name, button({ label: t("exam.forecast.create"), type: "submit" })),
      message
    );
  }

  semester(semester) {
    const blocks = this.data.blocks.filter((block) => block.semester === semester);
    const title = h("input", { type: "text", maxlength: "80", class: "sl-exam-block-new", "data-focus": `new-block-${semester}`, "aria-label": t("exam.curriculum.newBlock", { semester }) });
    const add = async (event) => {
      event.preventDefault();
      if (title.value.trim() === "") return focusField(title);
      const answer = await this.change(`/curricula/${this.data.id}/blocks`, "POST", { semester, title: title.value }, { focusKey: `new-block-${semester}` });
      if (answer) title.value = "";
    };
    return h(
      "section",
      { class: "sl-exam-semester", "data-semester": String(semester) },
      h("h2", {}, (semester === 1 ? t("exam.curriculum.semester1") : t("exam.curriculum.semester2"))),
      h("div", { class: "sl-exam-blocks", "data-semester": String(semester) }, blocks.length === 0 ? h("p", { class: "sl-exam-quiet sl-exam-blocks-empty" }, t("exam.curriculum.noBlocks")) : blocks.map((block) => this.block(block, blocks))),
      h("form", { class: "sl-exam-block-add", onSubmit: add }, title, button({ label: t("exam.curriculum.addBlock"), type: "submit" }))
    );
  }

  block(block, siblings) {
    const title = h("input", { type: "text", maxlength: "80", value: block.title, class: "sl-exam-block-title", "data-focus": `block-title-${block.id}`, "aria-label": t("exam.curriculum.blockTitle") });
    saveOnChange(title, { save: (value) => examApi(`/curriculum-blocks/${block.id}`, { method: "PATCH", body: { title: value } }), check: (value) => (value.trim() === "" ? t("exam.curriculum.blockTitleMissing") : null) });
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-block-handle", "data-focus": `block-${block.id}`, "data-block-handle": String(block.id), "aria-label": t("exam.curriculum.blockHandle", { title: block.title }), title: t("exam.curriculum.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const at = siblings.indexOf(block) + (event.key === "ArrowUp" ? -1 : 1);
      if (at < 0 || at >= siblings.length) return;
      this.change(`/curriculum-blocks/${block.id}/move`, "PUT", { position: at }, { focusKey: `block-${block.id}` });
    });
    const other = block.semester === 1 ? 2 : 1;
    const actions = menu({
      label: t("exam.curriculum.blockMenu", { title: block.title }),
      items: [
        { key: "semester", label: (other === 1 ? t("exam.curriculum.toSemester1") : t("exam.curriculum.toSemester2")), action: () => this.change(`/curriculum-blocks/${block.id}/move`, "PUT", { semester: other, position: this.data.blocks.filter((each) => each.semester === other).length }, { focusKey: `block-${block.id}` }) },
        { key: "remove", label: t("exam.curriculum.removeBlock"), action: () => this.change(`/curriculum-blocks/${block.id}`, "DELETE", undefined, { undoText: t("exam.curriculum.blockRemoved", { title: block.title }) }) },
      ],
    });
    const items = h("ol", { class: "sl-exam-items", "data-block": String(block.id) }, block.items.map((item) => this.item(item, block)));
    const text = h("input", { type: "text", maxlength: "200", class: "sl-exam-item-new-text", "data-focus": `new-text-${block.id}`, "aria-label": t("exam.curriculum.newText") });
    const addText = async (event) => {
      event.preventDefault();
      if (text.value.trim() === "") return focusField(text);
      const answer = await this.change(`/curriculum-blocks/${block.id}/items`, "POST", { items: [{ kind: "text", text: text.value }] }, { focusKey: `new-text-${block.id}` });
      if (answer) text.value = "";
    };
    const addPages = async () => {
      const paths = await pickPages();
      if (paths.length > 0) await this.change(`/curriculum-blocks/${block.id}/items`, "POST", { items: paths.map((path) => ({ kind: "page", path })) }, { focusKey: `add-pages-${block.id}` });
    };
    return h(
      "section",
      { class: "sl-exam-block", "data-block": String(block.id), "aria-label": block.title },
      h("div", { class: "sl-exam-block-head" }, handle, title, blockCounts(block), actions),
      items,
      h(
        "div",
        { class: "sl-exam-block-add-items" },
        button({ label: t("exam.curriculum.addPages"), class: "sl-exam-add-pages", "data-focus": `add-pages-${block.id}`, action: addPages }),
        h("form", { class: "sl-exam-item-add-text", onSubmit: addText }, text, button({ label: t("exam.curriculum.addText"), type: "submit" })),
        button({ label: t("exam.curriculum.addDivider"), class: "sl-exam-add-divider", "data-focus": `add-divider-${block.id}`, action: () => this.change(`/curriculum-blocks/${block.id}/items`, "POST", { items: [{ kind: "divider" }] }, { focusKey: `add-divider-${block.id}` }) })
      )
    );
  }

  /** The item's label for the handle and the ghost. */
  static itemLabel(item) {
    return item.kind === "page" ? (item.dead ? item.path : item.name) : item.kind === "text" ? item.text : t("exam.curriculum.divider");
  }

  item(item, block) {
    const label = CurriculumView.itemLabel(item);
    const handle = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-drag-handle sl-exam-item-handle", "data-focus": `item-${item.id}`, "data-item-handle": String(item.id), "aria-label": t("exam.curriculum.itemHandle", { label }), title: t("exam.curriculum.handleHint") },
      icon("grip-vertical")
    );
    handle.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      this.stepItem(item, block, event.key === "ArrowUp" ? -1 : 1);
    });
    let body;
    if (item.kind === "page") {
      const note = h("input", { type: "text", maxlength: "200", value: item.note ?? "", class: "sl-exam-item-note", "data-focus": `note-${item.id}`, placeholder: t("exam.curriculum.notePlaceholder"), "aria-label": t("exam.curriculum.note", { label }) });
      saveOnChange(note, { save: (value) => examApi(`/curriculum-items/${item.id}`, { method: "PATCH", body: { note: value } }) });
      body = [pageLine(item), note];
    } else if (item.kind === "text") {
      const text = h("input", { type: "text", maxlength: "200", value: item.text, class: "sl-exam-item-text", "data-focus": `text-${item.id}`, "aria-label": t("exam.curriculum.text") });
      saveOnChange(text, { save: (value) => examApi(`/curriculum-items/${item.id}`, { method: "PATCH", body: { text: value } }), check: (value) => (value.trim() === "" ? t("exam.curriculum.textMissing") : null) });
      body = [text];
    } else {
      body = [h("hr", { class: "sl-exam-divider", "aria-label": t("exam.curriculum.divider") })];
    }
    const remove = h(
      "button",
      { type: "button", class: "sl-exam-icon-button sl-exam-item-remove", "aria-label": t("exam.curriculum.removeItem", { label }), title: t("exam.curriculum.removeItem", { label }), onClick: () => this.change(`/curriculum-items/${item.id}`, "DELETE", undefined, { focusKey: `add-pages-${block.id}`, undoText: t("exam.curriculum.itemRemoved", { label }) }) },
      icon("x")
    );
    const brick = item.kind !== "divider";
    return h(
      "li",
      {
        class: `sl-exam-item sl-exam-item-${item.kind}${item.dead ? " is-dead" : ""}${brick ? " sl-exam-brick" : ""} is-movable`,
        "data-item": String(item.id),
        "data-brick": brick ? brickOf(item) : null,
        "data-kind": brick && !item.dead ? item.materialKind ?? null : null,
      },
      handle,
      h("div", { class: "sl-exam-item-body" }, body),
      remove
    );
  }

  /** Moves `item` one place up or down; past its block's edge into the neighbouring block. */
  stepItem(item, block, step) {
    const blocks = [1, 2].flatMap((semester) => this.data.blocks.filter((each) => each.semester === semester));
    const at = block.items.findIndex((each) => each.id === item.id);
    const target = at + step;
    if (target >= 0 && target < block.items.length) return this.change(`/curriculum-items/${item.id}/move`, "PUT", { position: target }, { focusKey: `item-${item.id}` });
    const neighbour = blocks[blocks.indexOf(block) + step];
    if (!neighbour) return null;
    return this.change(`/curriculum-items/${item.id}/move`, "PUT", { blockId: neighbour.id, position: step < 0 ? neighbour.items.length : 0 }, { focusKey: `item-${item.id}` });
  }

  // ------------------------------------------------------------- dragging

  sourceOf(element) {
    // An item by its grip or anywhere on its brick (planning-bricks D3).
    const itemHandle = element.closest("[data-item-handle]") ?? element.closest(".sl-exam-item")?.querySelector("[data-item-handle]");
    if (itemHandle) {
      const li = itemHandle.closest("li");
      return { kind: "item", id: Number(itemHandle.dataset.itemHandle), element: li, label: li.querySelector(".sl-exam-item-body")?.textContent.trim() || t("exam.curriculum.divider") };
    }
    const blockHandle = element.closest("[data-block-handle]");
    if (blockHandle) {
      const section = blockHandle.closest(".sl-exam-block");
      return { kind: "block", id: Number(blockHandle.dataset.blockHandle), element: section, label: section.getAttribute("aria-label") };
    }
    return null;
  }

  targetAt(x, y, dragged) {
    const under = document.elementFromPoint(x, y);
    if (!under || !this.root.contains(under)) return null;
    if (dragged.kind === "item") {
      const li = under.closest(".sl-exam-item");
      if (li && Number(li.dataset.item) !== dragged.id) return { element: li, zone: halfOf(li, y) };
      // In the gap between two blocks the nearer block counts, so the slot does not close there and open again.
      const blocks = under.closest(".sl-exam-blocks");
      const block = under.closest(".sl-exam-block") ?? (blocks ? nearestOf(blocks.querySelectorAll(":scope > .sl-exam-block"), y)?.element : null);
      if (!block || li) return null;
      const list = block.querySelector(".sl-exam-items");
      const others = [...list.querySelectorAll(":scope > .sl-exam-item")].filter((each) => Number(each.dataset.item) !== dragged.id);
      return nearestOf(others, y) ?? { element: list, zone: "into" };
    }
    const block = under.closest(".sl-exam-block");
    if (block && Number(block.dataset.block) !== dragged.id) return { element: block, zone: halfOf(block, y) };
    const list = under.closest(".sl-exam-semester")?.querySelector(".sl-exam-blocks");
    if (!list || block) return null;
    const others = [...list.querySelectorAll(":scope > .sl-exam-block")].filter((each) => Number(each.dataset.block) !== dragged.id);
    return nearestOf(others, y) ?? { element: list, zone: "into" };
  }

  dropAt(dragged, element, zone) {
    if (dragged.kind === "item") {
      const list = zone === "into" ? element : element.closest(".sl-exam-items");
      const blockId = Number(list.dataset.block);
      const others = [...list.querySelectorAll(":scope > .sl-exam-item")].filter((li) => Number(li.dataset.item) !== dragged.id);
      const position = zone === "into" ? others.length : others.indexOf(element) + (zone === "after" ? 1 : 0);
      return this.change(`/curriculum-items/${dragged.id}/move`, "PUT", { blockId, position }, { focusKey: `item-${dragged.id}` });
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
