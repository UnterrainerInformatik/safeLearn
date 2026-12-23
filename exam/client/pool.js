/**
 * The question pool's element (`question-pool`), for teachers:
 *
 * - `pool`: one sheet that ends at the window's lower edge
 *   (question-pool-one-sheet): a line of tools - a text search, the type
 *   switch, the filters, the number shown, New question and Import questions -
 *   over the category tree, the matching questions, and a preview of one
 *   question in German or English with its correct answers marked - or a
 *   free-text question's model solution - and its usage history. With a
 *   course chosen in the module bar (`data-sl-course`), a click anywhere on a
 *   question's row also chooses it for a test - or unchooses it - and the
 *   chosen rows are coloured. The line at the sheet's foot turns them into a
 *   new test for that course, or adds them to one of its tests that has not
 *   been written yet (`online-test`). A new test is created online or on paper
 *   (`offline-test-questions`); a free-text question has a box only for a test
 *   on paper, since an online test cannot hold it. Opened from a test on
 *   paper's page with `data-sl-test` and `data-sl-group`, the browser chooses
 *   that group's questions instead, starting from the ones it holds
 *   (pool-quickie D7). The switch "All | Chosen (n)" in that line shows the
 *   choice across all categories.
 *   The list has a head per category: its path, how many of its questions are
 *   shown, and "Add all (n)", which chooses them at once - or unchooses them.
 *   Each question takes two lines: its name with marks for its type and its
 *   state, the day the course's class already had it (pool-by-teaching-unit)
 *   and in how many tests it is, then the beginning of its text. Below 1200 px
 *   the preview lies over the list and closes again by its button or Escape;
 *   with a course there, a click on a row only chooses it, and the row's own
 *   button opens the preview (question-pool-and-editor).
 *   It leads into the editor (`question-editor`): "Edit" on the preview, and
 *   "New question" always, in the chosen category if there is one; retired
 *   questions are listed, marked, only when asked for. The tree is also where
 *   categories are maintained and questions moved (`pool-tree.js`).
 * - Questions imported from a file (`question-import`) and not reviewed yet
 *   carry an amber stripe and a badge in their rows, a filter shows only them
 *   (on from the start with `data-sl-unreviewed`, as after an import), and
 *   their preview says where they came from and offers "Mark as reviewed",
 *   which moves on to the next one. "Import questions" leads to the import.
 *
 * The API refuses every session not acting as a teacher; this element only
 * draws what it answers.
 *
 * A question's text and answers are the one place the module draws stored
 * markup rather than text: they are HTML, sanitized on the way in with the
 * renderer's own sanitizer (`exam/pool-import.js`), and their images point at
 * the module's image route only.
 */

import { defineExamElement, ExamApiError, ExamElement, examApi, formField, format, h, linkButton, markRows, t } from "./frame.js";
import { displayClass } from "./classes.js";
import { icon } from "./icons.js";
import { CategoryTree } from "./pool-tree.js";

const typeLabels = {
  multichoiceset: t("exam.pool.type.multichoiceset"),
  multichoice: t("exam.pool.type.multichoice"),
  truefalse: t("exam.pool.type.truefalse"),
  freetext: t("exam.pool.type.freetext"),
};

/** The types' short marks in a list row; the full label is their tooltip. */
const typeShortLabels = {
  multichoiceset: t("exam.pool.typeShort.multichoiceset"),
  multichoice: t("exam.pool.typeShort.multichoice"),
  truefalse: t("exam.pool.typeShort.truefalse"),
  freetext: t("exam.pool.typeShort.freetext"),
};

/** Below this width the preview lies over the list instead of beside it (question-pool-and-editor D2). */
const overlayQuery = "(max-width: 1199.98px)";

/** Whether an online test can hold a question of `type`: a choice question only. */
function onlineType(type) {
  return type !== "freetext";
}

/** The offline kinds' labels, as the offline test's form names them. */
const kindLabels = { test: t("exam.offline.countsAsTest"), shorttest: t("exam.offline.countsAsShortTest") };

/** A date or the day of a timestamp in the reader's format, "–" for none. */
function displayDate(iso) {
  return iso ? format.date(iso) : "–";
}

/** Stored, sanitized markup as a node. */
function storedMarkup(html, className) {
  const container = h("div", { class: className });
  container.innerHTML = html;
  return container;
}

class PoolView extends ExamElement {
  async load() {
    const courseId = this.params.course;
    const targetId = this.params.test;
    const [tree, course, tests, target] = await Promise.all([
      examApi("/pool/categories"),
      courseId ? examApi(`/courses/${courseId}`) : null,
      courseId ? examApi(`/tests?course=${courseId}`) : null,
      targetId ? examApi(`/tests/${targetId}`) : null,
    ]);
    const group = tests?.groups[0] ?? null;
    return {
      tree,
      course,
      // Only an online test not yet written takes questions added here; a test on paper is chosen for by its group.
      tests: group ? group.tests.filter((test) => test.started === 0 && test.kind === "online") : [],
      offlineKinds: group?.offlineKinds ?? [],
      target: target && target.paper ? { test: target, group: this.params.group === "B" ? "B" : "A" } : null,
    };
  }

  render({ tree, course, tests, offlineKinds = [], target = null }) {
    this.course = course;
    this.target = target;
    // A test on paper takes free-text questions; the create form's choice or the target decides.
    this.paperMode = target !== null;
    // Each listed question's type, to unchoose free-text ones when the form switches to online.
    this.types = new Map();
    this.chosen = new Set(target ? target.test.questions.filter((question) => question.group === target.group && question.questionId !== null).map((question) => question.questionId) : []);
    this.categoryId = this.params.category ? Number(this.params.category) : null;
    this.includeRetired = false;
    // The view of only the chosen questions, whatever the filters say (pool-by-teaching-unit design D3).
    this.onlyChosen = false;
    // What the list shows now, in its order: a group per category, `{ questions, button }`.
    this.groups = [];
    this.onlyUnreviewed = this.params.unreviewed === "1";
    // The questions known not to be reviewed, for the assembly's reminder.
    this.unreviewedIds = new Set();
    // After the choice and the reminder's questions: a group's panel counts the ones it holds at once.
    this.assembly = course ? (target ? this.targetPanel(course, target) : this.assemblyPanel(course, tests, offlineKinds)) : null;
    this.query = "";
    // The type switch narrows the list in the browser; "" is all types.
    this.typeFilter = "";
    this.language = "de";
    this.list = h("div", { class: "sl-exam-pool-list" });
    // Below 1200 px the preview is a panel over the list, opened by a question and closed by its button or Escape (design D2).
    this.overlay = window.matchMedia(overlayQuery);
    // Crossing 1200 px: going narrow, an open preview does not suddenly lie
    // over the list; going wide, the preview beside it shows the question
    // clicked last, which over the list only got chosen.
    this.overlay.addEventListener("change", () => {
      if (!this.isConnected) return;
      if (this.overlay.matches) delete this.preview.dataset.open;
      else if (this.clicked != null && this.clicked !== this.shown) this.showQuestion(this.clicked);
    });
    this.previewBody = h("div", { class: "sl-exam-pool-preview-body" }, h("p", { class: "sl-exam-quiet" }, t("exam.pool.choosePrompt")));
    this.preview = h(
      "div",
      {
        class: "sl-exam-pool-preview",
        onKeydown: (event) => {
          if (event.key !== "Escape" || !this.overlay.matches || this.preview.dataset.open !== "true") return;
          event.preventDefault();
          this.closePreview();
        },
      },
      h(
        "button",
        { type: "button", class: "sl-exam-pool-preview-close", title: t("exam.pool.closePreview"), "aria-label": t("exam.pool.closePreview"), onClick: () => this.closePreview() },
        icon("x")
      ),
      this.previewBody
    );

    const search = h("input", {
      type: "search",
      placeholder: t("exam.pool.search"),
      "aria-label": t("exam.pool.search"),
      class: "sl-exam-pool-search",
    });
    let timer;
    search.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        this.query = search.value;
        this.leaveChosenView();
        this.refreshList();
      }, 250);
    });

    this.categoryTree = new CategoryTree({
      tree,
      chosenId: this.categoryId,
      onChoose: (id) => this.chooseCategory(id),
      onChanged: () => this.refreshList(),
      newQuestionAddress: (id) => this.newQuestionAddress(id),
    });
    this.tree = this.categoryTree.element;

    const courseQuery = this.params.course ? `?course=${this.params.course}` : "";
    const importing = linkButton({ label: t("exam.pool.importQuestions"), href: `/exam/pool/import${courseQuery}`, class: "sl-exam-pool-import-link" });
    if (tree.length === 0) {
      // The first category is made in the tree, or comes with an import.
      return h("div", { class: "sl-exam" }, h("p", {}, t("exam.pool.empty")), h("p", { class: "sl-exam-actions" }, importing), this.tree);
    }
    // Always offered: without a chosen category the editor asks for one.
    this.newQuestion = linkButton({ label: t("exam.pool.newQuestion"), href: "/exam/pool/questions/new", class: "sl-exam-pool-new" });
    this.updateNewQuestion();
    const retired = h("input", {
      type: "checkbox",
      class: "sl-exam-pool-retired-box",
      onChange: () => {
        this.includeRetired = retired.checked;
        this.leaveChosenView();
        this.refreshList();
      },
    });
    this.unreviewedBox = h("input", {
      type: "checkbox",
      checked: this.onlyUnreviewed,
      onChange: () => {
        this.onlyUnreviewed = this.unreviewedBox.checked;
        this.leaveChosenView();
        this.refreshList();
      },
    });
    this.unreviewedLabel = h("span", {}, ` ${t("exam.pool.notReviewed")}`);
    this.unreviewedFilter = h("label", { class: "sl-exam-quiet sl-exam-pool-unreviewed-filter", hidden: true }, this.unreviewedBox, this.unreviewedLabel);
    this.total = h("span", { class: "sl-exam-quiet sl-exam-pool-total", role: "status" });
    this.refreshList();
    this.countUnreviewed();
    const pool = h(
      "div",
      {
        class: "sl-exam sl-exam-pool",
        // Ctrl+X on a question's row cuts it for Ctrl+V on a category (design D5).
        onKeydown: (event) => {
          const row = event.target.closest?.("tr[data-question]");
          if (!row || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "x") return;
          event.preventDefault();
          this.categoryTree.cutItem({ kind: "question", id: Number(row.dataset.question), label: row.querySelector(".sl-exam-pool-name")?.textContent ?? "", element: row });
        },
      },
      h(
        "div",
        { class: "sl-exam-pool-tools" },
        search,
        this.typeSwitch(),
        // Filters narrow the list; the switch in the test's line says what the list is about.
        h(
          "div",
          { class: "sl-exam-pool-filters", role: "group", "aria-label": t("exam.pool.filters") },
          h("label", { class: "sl-exam-quiet sl-exam-pool-retired-filter" }, retired, ` ${t("exam.pool.showRetired")}`),
          this.unreviewedFilter
        ),
        this.total,
        h("div", { class: "sl-exam-actions sl-exam-pool-new-actions" }, this.newQuestion, importing)
      ),
      h("div", { class: "sl-exam-pool-body" }, this.tree, this.list, this.preview),
      this.assembly
    );
    this.fitToWindow(pool);
    this.categoryTree.enableDrag(pool);
    return pool;
  }

  /**
   * Keeps the sheet as high as the window leaves below its own top, so the
   * test's line at its foot is in view without scrolling the page
   * (question-pool-one-sheet design D1): `--sl-exam-pool-height`, set when the
   * sheet is drawn and when the window or the module bar changes size. The
   * stylesheet decides the least height, and where the sheet stacks instead.
   */
  fitToWindow(pool) {
    const fit = () => {
      if (!pool.isConnected) return;
      const top = pool.getBoundingClientRect().top + window.scrollY;
      pool.style.setProperty("--sl-exam-pool-height", `${Math.floor(window.innerHeight - top)}px`);
    };
    this.fitting?.abort();
    this.fitting = new AbortController();
    window.addEventListener("resize", fit, { signal: this.fitting.signal });
    // The sheet's own first layout and any change of the bar above it; a height already set is no change.
    const observer = new ResizeObserver(fit);
    this.fitting.signal.addEventListener("abort", () => observer.disconnect());
    observer.observe(pool);
    const bar = document.querySelector(".sl-exam-bar");
    if (bar) observer.observe(bar);
  }

  /** The types as a switch of the marks the rows carry, the full type as tooltip and name (design D5). */
  typeSwitch() {
    const entries = [["", t("exam.pool.viewAll"), t("exam.pool.allTypes")], ...["multichoice", "multichoiceset", "truefalse", "freetext"].map((type) => [type, typeShortLabels[type], typeLabels[type]])];
    const buttons = entries.map(([type, text, label]) =>
      h(
        "button",
        {
          type: "button",
          class: "sl-exam-action",
          "data-type": type,
          title: label,
          "aria-label": label,
          "aria-pressed": String(type === this.typeFilter),
          onClick: () => {
            this.typeFilter = type;
            for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.type === type));
            if (this.leaveChosenView()) this.refreshList();
            else this.drawList();
          },
        },
        text
      )
    );
    return h("div", { class: "sl-exam-switch sl-exam-pool-type", role: "group", "aria-label": t("exam.pool.typeFilter") }, buttons);
  }

  /**
   * The line at the sheet's foot where chosen questions become a test of the
   * bar's course (design D2): a name and "Create test", or one of the course's
   * unwritten tests to add them to - both from the first chosen question. The
   * choice between online and on paper is there from the start where the
   * course has both, since it decides whether free-text questions can be
   * chosen at all.
   */
  assemblyPanel(course, tests, offlineKinds = []) {
    this.count = h("span", { class: "sl-exam-pool-count" });
    this.message = h("p", { class: "sl-exam-message", role: "status" });
    const name = h("input", { type: "text", name: "name", maxlength: "80", required: true });
    // Online or on paper (`offline-test-questions`); on paper only while the course uses tests or short tests.
    const mode = h(
      "select",
      { name: "mode", class: "sl-exam-pool-mode" },
      h("option", { value: "online" }, t("exam.paper.modeOnline")),
      offlineKinds.length > 0 ? h("option", { value: "paper" }, t("exam.paper.modePaper")) : null
    );
    const minutes = h("input", { type: "number", name: "durationMinutes", min: "1", max: "600", value: "15", class: "sl-exam-number" });
    const kind = h("select", { name: "gradebookKind" }, offlineKinds.map((value) => h("option", { value, selected: value === "shorttest" }, kindLabels[value])));
    const paperFields = h(
      "div",
      { class: "sl-exam-pool-paper-fields sl-exam-form", hidden: true },
      formField({ label: t("exam.offline.durationLabel"), field: minutes }),
      formField({ label: t("exam.offline.gradebookKindLabel"), field: kind })
    );
    mode.addEventListener("change", () => {
      this.paperMode = mode.value === "paper";
      // An online test holds no free-text question: those chosen are unchosen.
      if (!this.paperMode) for (const id of [...this.chosen]) if (!onlineType(this.types.get(id))) this.chosen.delete(id);
      this.updateCount();
      this.refreshList();
    });
    const nameField = formField({ label: t("exam.pool.testName"), field: name });
    const createButton = h("button", { type: "submit", class: "sl-exam-action sl-exam-action-primary" }, t("exam.pool.createTest"));
    const create = h(
      "form",
      {
        class: "sl-exam-pool-create sl-exam-form",
        onSubmit: (event) => {
          event.preventDefault();
          if (this.paperMode) {
            this.assemble(() =>
              examApi(`/courses/${course.id}/offline-tests`, {
                method: "POST",
                body: { name: name.value, durationMinutes: Number(minutes.value), gradebookKind: kind.value, questionIds: [...this.chosen] },
              })
            );
          } else {
            this.assemble(() => examApi(`/courses/${course.id}/tests`, { method: "POST", body: { name: name.value, questionIds: [...this.chosen] } }));
          }
        },
      },
      nameField,
      // "online" and "on paper" say what they choose; the label is there for a screen reader.
      formField({ label: t("exam.paper.modeLabel"), field: mode, class: "sl-exam-pool-mode-field" }),
      paperFields,
      createButton
    );
    let add = null;
    if (tests.length > 0) {
      const target = h(
        "select",
        { name: "test" },
        tests.map((test) => h("option", { value: String(test.id) }, test.name))
      );
      add = h(
        "form",
        {
          class: "sl-exam-pool-add",
          onSubmit: (event) => {
            event.preventDefault();
            this.assemble(async () => {
              const test = await examApi(`/tests/${target.value}`);
              // A copy whose pool question was deleted cannot be chosen again.
              const questionIds = test.questions.map((question) => question.questionId).filter((id) => id !== null);
              for (const id of this.chosen) if (!questionIds.includes(id)) questionIds.push(id);
              return examApi(`/tests/${test.id}`, { method: "PUT", body: { questionIds } });
            });
          },
        },
        formField({ label: t("exam.pool.orAddTo"), field: target, beside: h("button", { type: "submit", class: "sl-exam-action" }, t("exam.pool.add")) })
      );
    }
    this.offerTest = (any) => {
      nameField.hidden = !any;
      paperFields.hidden = !any || !this.paperMode;
      createButton.hidden = !any;
      if (add) add.hidden = !any;
      create.hidden = !any && offlineKinds.length === 0;
    };
    const line = h(
      "section",
      { class: "sl-exam-pool-assembly", "aria-label": t("exam.pool.assemble") },
      h("h2", {}, t("exam.pool.testFor", { course: `${displayClass(course.className)} ${course.subject}` })),
      this.viewSwitch(),
      this.count,
      h("div", { class: "sl-exam-pool-forms" }, create, add),
      this.message
    );
    this.updateCount();
    return line;
  }

  /**
   * Where the ticked questions become group `group`'s of a test on paper
   * (pool-quickie design D7): the group's questions are ticked from the start,
   * and saving sets exactly the ticked ones, in the order they were held and
   * then ticked, and opens the test again.
   */
  targetPanel(course, { test, group }) {
    this.count = h("span", { class: "sl-exam-pool-count" });
    this.message = h("p", { class: "sl-exam-message", role: "status" });
    const held = test.questions.filter((question) => question.group === group).map((question) => question.questionId);
    const save = h(
      "form",
      {
        class: "sl-exam-pool-target",
        onSubmit: async (event) => {
          event.preventDefault();
          const questionIds = [...held.filter((id) => this.chosen.has(id)), ...[...this.chosen].filter((id) => !held.includes(id))];
          this.message.textContent = "";
          try {
            await examApi(`/tests/${test.id}`, { method: "PUT", body: { questionIds, group } });
            window.location.assign(`/exam/tests/${test.id}`);
          } catch (error) {
            this.message.textContent = error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.pool.testSaveFailed");
          }
        },
      },
      h("button", { type: "submit", class: "sl-exam-action sl-exam-action-primary" }, t("exam.paper.saveGroup", { group })),
      " ",
      linkButton({ label: t("exam.tests.cancel"), href: `/exam/tests/${test.id}`, class: "sl-exam-pool-target-cancel" })
    );
    const line = h(
      "section",
      { class: "sl-exam-pool-assembly sl-exam-pool-assembly-target", "aria-label": t("exam.pool.assemble"), "data-test": String(test.id), "data-group": group },
      h("h2", {}, t("exam.paper.chooseFor", { group, name: test.name, course: `${displayClass(course.className)} ${course.subject}` })),
      this.viewSwitch(),
      this.count,
      h("div", { class: "sl-exam-pool-forms" }, save),
      this.message
    );
    this.updateCount();
    return line;
  }

  /**
   * The switch "All | Chosen (n)" between all questions and only the chosen
   * ones - a switch, not a filter, since it changes what the list is about
   * (question-pool-and-editor D3).
   */
  viewSwitch() {
    const view = (name) =>
      h("button", {
        type: "button",
        class: "sl-exam-action",
        "data-view": name,
        "aria-pressed": "false",
        onClick: () => {
          const onlyChosen = name === "chosen";
          if (onlyChosen === this.onlyChosen) return;
          this.onlyChosen = onlyChosen;
          this.updateView();
          this.refreshList();
        },
      });
    this.viewButtons = { all: view("all"), chosen: view("chosen") };
    return h("div", { class: "sl-exam-switch sl-exam-pool-view", role: "group", "aria-label": t("exam.pool.view") }, this.viewButtons.all, this.viewButtons.chosen);
  }

  /** The switch as the view stands, with the number chosen. */
  updateView() {
    if (!this.viewButtons) return;
    this.viewButtons.all.textContent = t("exam.pool.viewAll");
    this.viewButtons.chosen.textContent = t("exam.pool.viewChosen", { count: this.chosen.size });
    this.viewButtons.all.setAttribute("aria-pressed", String(!this.onlyChosen));
    this.viewButtons.chosen.setAttribute("aria-pressed", String(this.onlyChosen));
  }

  /** Leaves the view of only the chosen questions; answers whether it was on. */
  leaveChosenView() {
    if (!this.onlyChosen) return false;
    this.onlyChosen = false;
    this.updateView();
    return true;
  }

  /**
   * The questions of `group` its head's "Add all" is about: not retired, as a
   * test never takes those, and ones the test being assembled can hold
   * (pool-by-teaching-unit design D1).
   */
  addable(group) {
    return group.questions.filter((question) => !question.retired && this.tickable(question.type));
  }

  /** Each head's number and direction: how many it adds, or removes once all of them are chosen. */
  updateHeads() {
    for (const group of this.groups) {
      if (!group.button) continue;
      const addable = this.addable(group);
      const missing = addable.filter((question) => !this.chosen.has(question.id)).length;
      const removing = addable.length > 0 && missing === 0;
      group.button.textContent = removing ? t("exam.pool.removeAll", { count: addable.length }) : t("exam.pool.addAll", { count: missing });
      group.button.disabled = addable.length === 0;
    }
  }

  /** Chooses every displayed question of `group` in the order displayed, after those chosen before; unchooses them if all are chosen. */
  toggleGroup(group) {
    const ids = this.addable(group).map((question) => question.id);
    const remove = ids.every((id) => this.chosen.has(id));
    for (const id of ids) {
      if (remove) this.chosen.delete(id);
      else this.chosen.add(id);
    }
    for (const row of this.list.querySelectorAll("tbody tr[data-question]")) this.markChosen(Number(row.dataset.question), row);
    this.updateCount();
  }

  /** Whether the row of a question of `type` can be ticked now: a free-text one only for a test on paper. */
  tickable(type) {
    return onlineType(type) || this.paperMode;
  }

  /** Sends the assembly `request` and opens the test it answers. */
  async assemble(request) {
    if (this.chosen.size === 0) {
      this.message.textContent = t("exam.pool.chooseOne");
      return;
    }
    this.message.textContent = "";
    try {
      const test = await request();
      window.location.assign(`/exam/tests/${test.id}`);
    } catch (error) {
      this.message.textContent =
        error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.pool.testSaveFailed");
    }
  }

  /** Chooses a question for the test, or unchooses it, and colours its row. */
  toggle(id, row) {
    if (this.chosen.has(id)) this.chosen.delete(id);
    else this.chosen.add(id);
    this.markChosen(id, row);
    this.updateCount();
  }

  /** Draws whether the question `id` is chosen in its row. */
  markChosen(id, row) {
    const chosen = this.chosen.has(id);
    row.classList.toggle("is-chosen", chosen);
    row.setAttribute("aria-selected", String(chosen));
    const box = row.querySelector(".sl-exam-pool-box");
    if (box) box.checked = chosen;
  }

  /**
   * Follows the choice: the heads, the switch, which counts it, and the test,
   * offered from the first question. The sentence beside the switch says how
   * to choose while nothing is, and how many chosen ones are not reviewed yet.
   */
  updateCount() {
    this.updateHeads();
    this.updateView();
    if (!this.count) return;
    const n = this.chosen.size;
    this.offerTest?.(n > 0);
    const unreviewed = [...this.chosen].filter((id) => this.unreviewedIds.has(id)).length;
    this.count.textContent =
      n === 0
        ? t("exam.pool.noneChosen")
        : unreviewed === 0
          ? ""
          : n === 1
            ? t("exam.pool.chosenUnreviewedOne", { count: unreviewed, total: n })
            : t("exam.pool.chosenUnreviewed", { count: unreviewed, total: n });
  }

  /** The filter "Not reviewed (n)", shown while any question awaits review or the filter is on. */
  async countUnreviewed() {
    let questions;
    try {
      questions = await examApi("/pool/questions?unreviewed=1");
    } catch (error) {
      console.error("[exam] the unreviewed questions could not be counted:", error);
      return;
    }
    for (const question of questions) this.unreviewedIds.add(question.id);
    this.unreviewedLabel.textContent = ` ${t("exam.pool.notReviewedCount", { count: questions.length })}`;
    this.unreviewedFilter.hidden = questions.length === 0 && !this.onlyUnreviewed;
  }

  /** Follows the tree's choice: the list and New question for the chosen category. */
  chooseCategory(categoryId) {
    this.categoryId = categoryId;
    this.updateNewQuestion();
    this.leaveChosenView();
    this.refreshList();
  }

  /** The editor's address for a new question in category `categoryId` (null: none chosen). */
  newQuestionAddress(categoryId) {
    const query = new URLSearchParams();
    if (categoryId !== null) query.set("category", String(categoryId));
    if (this.params.course) query.set("course", this.params.course);
    const text = query.toString();
    return `/exam/pool/questions/new${text ? `?${text}` : ""}`;
  }

  /** "New question" creates the question in the chosen category, if one is chosen. */
  updateNewQuestion() {
    this.newQuestion.href = this.newQuestionAddress(this.categoryId);
  }

  /** The editor of a question, returning to the browser with its category chosen. */
  editAddress(question) {
    const query = new URLSearchParams();
    if (this.params.course) query.set("course", this.params.course);
    const text = query.toString();
    return `/exam/pool/questions/${question.id}${text ? `?${text}` : ""}`;
  }

  async refreshList() {
    const params = new URLSearchParams();
    const onlyChosen = this.onlyChosen;
    if (this.course) params.set("course", String(this.course.id));
    if (onlyChosen) {
      // Every question, a retired one a group already holds included.
      params.set("retired", "1");
    } else {
      if (this.categoryId !== null) params.set("category", String(this.categoryId));
      if (this.query.trim()) params.set("q", this.query.trim());
      if (this.includeRetired) params.set("retired", "1");
      if (this.onlyUnreviewed) params.set("unreviewed", "1");
    }
    const asked = params.toString();
    const request = {};
    this.request = request;
    let questions;
    try {
      questions = await examApi(`/pool/questions${asked ? `?${asked}` : ""}`);
    } catch (error) {
      console.error("[exam] the pool's questions could not be loaded:", error);
      if (this.request !== request) return;
      this.loaded = null;
      this.groups = [];
      this.total.textContent = "";
      this.list.replaceChildren(h("p", { class: "sl-embed-error" }, t("exam.pool.questionsLoadFailed")));
      return;
    }
    // A slower answer to an older question does not overwrite a newer one.
    if (this.request !== request) return;
    for (const question of questions) {
      if (question.unreviewed) this.unreviewedIds.add(question.id);
      else this.unreviewedIds.delete(question.id);
    }
    // Taken once: a row unchosen in this view stays until the list is loaded again.
    this.loaded = onlyChosen ? questions.filter((question) => this.chosen.has(question.id)) : questions;
    this.drawList();
  }

  /**
   * A row's marks after the name (design D1): its type, short, with the full
   * label as its tooltip; then whether it awaits review, is retired, the
   * class had it - class and day, the full sentence as tooltip - and, while
   * an online test is assembled, that a free-text question goes on paper
   * only. At the line's end, for a question that is in a test, in how many,
   * the latest day as tooltip (question-pool-one-sheet D4). A mark whose
   * tooltip adds a fact takes the focus, so the keyboard reaches the fact too.
   */
  rowMarks(question) {
    const mark = (name, text, title, { className = "", focusable = false, label = null } = {}) =>
      h("span", { class: `sl-exam-pool-mark ${className}`.trim(), "data-mark": name, title, "aria-label": label, tabindex: focusable ? "0" : null }, text);
    const typeLabel = typeLabels[question.type] ?? question.type;
    const classHad = question.usedInClassOn && this.course
      ? { name: displayClass(this.course.className), day: format.dayMonth(question.usedInClassOn), date: displayDate(question.usedInClassOn) }
      : null;
    return [
      mark("type", typeShortLabels[question.type] ?? question.type, typeLabel, { className: "sl-exam-pool-kind", label: typeLabel }),
      question.unreviewed ? mark("unreviewed", t("exam.pool.badge"), t("exam.pool.markUnreviewedTitle"), { className: "sl-exam-pool-badge" }) : null,
      question.retired ? mark("retired", t("exam.pool.retired"), t("exam.pool.markRetiredTitle")) : null,
      classHad
        ? mark("class-had", t("exam.pool.markClassHad", { class: classHad.name, date: classHad.day }), t("exam.pool.markClassHadTitle", { class: classHad.name, date: classHad.date }), {
            className: "sl-exam-pool-used-in-class",
            focusable: true,
          })
        : null,
      this.course && !this.tickable(question.type)
        ? mark("paper-only", t("exam.pool.markPaperOnly"), t("exam.pool.freetextNotOnline"), { className: "sl-exam-pool-not-online", focusable: true })
        : null,
      question.uses > 0
        ? mark("uses", `${question.uses}×`, t("exam.pool.markUses", { count: question.uses, date: displayDate(question.lastUsedOn) }), { className: "sl-exam-pool-uses", focusable: true })
        : null,
    ];
  }

  /**
   * The questions loaded last, narrowed to the type chosen - not in the view
   * of the chosen ones -, as the list's table: a `tbody` per category, in the
   * order of the tree, each under its head (design D3).
   */
  drawList() {
    if (!this.loaded) return;
    const questions = this.typeFilter === "" || this.onlyChosen ? this.loaded : this.loaded.filter((question) => question.type === this.typeFilter);
    this.total.textContent = t("exam.pool.questionCount", { count: questions.length });
    this.groups = [];
    for (const question of questions) {
      this.types.set(question.id, question.type);
      if (this.groups.at(-1)?.categoryId !== question.categoryId) this.groups.push({ categoryId: question.categoryId, path: question.category.de, questions: [], button: null });
      this.groups.at(-1).questions.push(question);
    }
    if (questions.length === 0) {
      this.list.replaceChildren(h("p", { class: "sl-exam-quiet" }, this.onlyChosen ? t("exam.pool.noneChosenShown") : t("exam.pool.noMatch")));
      return;
    }
    const table = h(
      "table",
      { class: "sl-exam-table sl-exam-pool-questions" },
      // The widths, which every browser follows; the head names the columns for a screen reader only.
      h("colgroup", {}, this.course ? h("col", { class: "sl-exam-pool-col-pick" }) : null, h("col", {}), h("col", { class: "sl-exam-pool-col-open" })),
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          [this.course ? t("exam.pool.chosenColumn") : null, t("exam.pool.question"), t("exam.pool.previewColumn")]
            .filter((label) => label !== null)
            .map((label) => h("th", { scope: "col" }, h("span", { class: "sl-exam-visually-hidden" }, label)))
        )
      ),
      this.groups.map((group) => h("tbody", { "data-category": String(group.categoryId) }, this.groupHead(group), group.questions.map((question) => this.questionRow(question))))
    );
    this.updateHeads();
    this.list.replaceChildren(h("div", { class: "sl-exam-scroll sl-exam-pool-scroll" }, markRows(table)));
  }

  /** A category's head in the list: its path, how many of its questions are shown and, while choosing, adding them all. */
  groupHead(group) {
    if (this.course) group.button = h("button", { type: "button", class: "sl-exam-action sl-exam-pool-bulk", onClick: () => this.toggleGroup(group) });
    const above = group.path.slice(0, -1).map((name) => `${name} / `).join("");
    return h(
      "tr",
      { class: "sl-exam-pool-group", "data-unmarked": "" },
      h(
        "th",
        { scope: "rowgroup", colspan: this.course ? "3" : "2" },
        h(
          "div",
          { class: "sl-exam-pool-group-line" },
          // The category itself stays readable where the path is too long: what is above it gives way first.
          h("span", { class: "sl-exam-pool-path", title: group.path.join(" / ") }, above ? h("span", { class: "sl-exam-pool-path-above" }, above) : null, h("span", { class: "sl-exam-pool-path-own" }, group.path.at(-1))),
          h("span", { class: "sl-exam-quiet sl-exam-pool-group-count" }, t("exam.pool.questionCount", { count: group.questions.length })),
          group.button
        )
      )
    );
  }

  /** A question's row: its box while choosing, its two lines, and its own way into the preview. */
  questionRow(question) {
    return h(
      "tr",
      {
        "data-question": String(question.id),
        class:
          [
            this.course && this.chosen.has(question.id) ? "is-chosen" : null,
            question.retired ? "is-retired" : null,
            question.unreviewed ? "is-unreviewed" : null,
          ]
            .filter(Boolean)
            .join(" ") || null,
        "aria-selected": this.course ? String(this.chosen.has(question.id)) : null,
        // Anywhere on the row: with a course in the bar, choosing or
        // unchoosing the question for the test; beside the list the
        // preview follows. Where the preview lies over the list, only
        // the row's own button opens it, so a row chosen for a test
        // only toggles (design D2); without a course there is nothing
        // to choose, and the row opens it too.
        onClick: (event) => {
          const row = event.currentTarget;
          this.clicked = question.id;
          const choosing = this.course && this.tickable(question.type);
          if (!(this.course && this.overlay.matches)) this.showQuestion(question.id, row);
          if (choosing) this.toggle(question.id, row);
        },
      },
      // The row's choice as a box: a click on it reaches the row, which
      // does the choosing, so box and row never disagree (design D6). A
      // free-text question has none, and says why.
      this.course
        ? h(
            "td",
            { class: "sl-exam-pool-pick" },
            this.tickable(question.type)
              ? h("input", { type: "checkbox", class: "sl-exam-pool-box", checked: this.chosen.has(question.id), "aria-label": t("exam.pool.chooseQuestion", { name: question.nameDe }) })
              : null
          )
        : null,
      // Two lines (design D1): the name and its marks, then the excerpt, each cut to its line; the path stands in the head.
      h(
        "td",
        { class: "sl-exam-pool-cell" },
        h("div", { class: "sl-exam-pool-line1" }, h("button", { type: "button", class: "sl-exam-pool-name", title: question.nameDe }, question.nameDe), this.rowMarks(question)),
        h("div", { class: "sl-exam-quiet sl-exam-pool-line2", title: question.excerptDe }, h("span", { class: "sl-exam-pool-excerpt" }, question.excerptDe))
      ),
      // The question's own way into its preview, at every width; it never chooses.
      h(
        "td",
        { class: "sl-exam-pool-open" },
        h(
          "button",
          {
            type: "button",
            class: "sl-exam-pool-open-button",
            title: t("exam.pool.openPreview", { name: question.nameDe }),
            "aria-label": t("exam.pool.openPreview", { name: question.nameDe }),
            onClick: (event) => {
              event.stopPropagation();
              const row = event.currentTarget.closest("tr");
              this.clicked = question.id;
              for (const marked of this.list.querySelectorAll("tr.is-marked")) marked.classList.remove("is-marked");
              row.classList.add("is-marked");
              this.showQuestion(question.id, row);
            },
          },
          icon("eye")
        )
      )
    );
  }

  /**
   * Shows the question `id` in the preview. Where the preview lies over the
   * list it opens, takes the focus to its close button and remembers `row`,
   * to give the focus back when it closes (design D2).
   */
  async showQuestion(id, row = null) {
    this.shown = id;
    if (row) this.previewRow = row;
    let question;
    try {
      question = await examApi(`/pool/questions/${id}`);
    } catch (error) {
      console.error("[exam] the question could not be loaded:", error);
      this.previewBody.replaceChildren(h("p", { class: "sl-embed-error" }, t("exam.pool.questionLoadFailed")));
      this.openPreview();
      return;
    }
    if (this.shown !== id) return;
    this.question = question;
    this.drawPreview();
    this.openPreview();
  }

  /** Opens the preview; over the list, the focus goes to its close button. */
  openPreview() {
    const opening = this.preview.dataset.open !== "true";
    this.preview.dataset.open = "true";
    if (opening && this.overlay.matches) this.preview.querySelector(".sl-exam-pool-preview-close").focus({ preventScroll: true });
  }

  /** Closes the preview over the list and gives the focus back to the row of the question it showed. */
  closePreview() {
    delete this.preview.dataset.open;
    const row = this.previewRow?.isConnected ? this.previewRow : this.list.querySelector(`tr[data-question="${this.shown}"]`);
    row?.querySelector(".sl-exam-pool-open-button")?.focus();
  }

  drawPreview() {
    const question = this.question;
    const de = this.language === "de";
    const switcher = h(
      "div",
      { class: "sl-exam-pool-languages", role: "group", "aria-label": t("exam.pool.language") },
      ["de", "en"].map((language) =>
        h(
          "button",
          {
            type: "button",
            class: "sl-exam-action",
            "aria-pressed": String(this.language === language),
            onClick: () => {
              this.language = language;
              this.drawPreview();
            },
          },
          language === "de" ? "Deutsch" : "English"
        )
      )
    );
    // Tests of classes the teacher does not see are counted, never named (class-bound-teachers D9).
    const elsewhere = question.usesElsewhere ?? 0;
    const usage = [
      question.usage.length === 0
        ? elsewhere === 0
          ? h("p", { class: "sl-exam-quiet" }, t("exam.pool.notUsed"))
          : null
        : h(
            "ul",
            { class: "sl-exam-pool-usage" },
            question.usage.map((use) =>
              h("li", {}, h("span", {}, `${displayClass(use.className)} ${use.subject} (${use.yearName})`), h("span", { class: "sl-exam-pool-usage-day" }, displayDate(use.usedOn)))
            )
          ),
      elsewhere > 0 ? h("p", { class: "sl-exam-quiet sl-exam-pool-usage-elsewhere" }, t("exam.pool.usedElsewhere", { count: elsewhere })) : null,
    ];
    this.previewBody.replaceChildren(
      h(
        "article",
        { class: "sl-exam-pool-question", lang: this.language },
        h("h2", {}, de ? question.nameDe : question.nameEn),
        h(
          "p",
          { class: "sl-exam-quiet" },
          (de ? question.category.de : question.category.en).join(" / "),
          ` · ${typeLabels[question.type] ?? question.type}`,
          question.retired ? ` · ${t("exam.pool.retired")}` : ""
        ),
        question.unreviewed ? this.reviewBanner(question) : null,
        h("div", { class: "sl-exam-pool-question-tools" }, switcher, linkButton({ label: t("exam.pool.edit"), href: this.editAddress(question), class: "sl-exam-pool-edit" })),
        storedMarkup(de ? question.textDe : question.textEn, "sl-exam-pool-text"),
        question.type === "freetext"
          ? h(
              "section",
              { class: "sl-exam-pool-solution", "aria-label": t("exam.pool.modelSolution") },
              h("h3", {}, t("exam.pool.modelSolution")),
              storedMarkup(de ? question.solutionDe : question.solutionEn, "sl-exam-pool-solution-text")
            )
          : h(
              "ol",
              { class: "sl-exam-pool-answers" },
              question.answers.map((answer) =>
                h(
                  "li",
                  { class: answer.correct ? "is-correct" : "" },
                  h("span", { class: "sl-exam-pool-mark", "aria-label": answer.correct ? t("exam.pool.correct") : t("exam.pool.wrong") }, answer.correct ? "✓" : "✗"),
                  storedMarkup(de ? answer.textDe : answer.textEn, "sl-exam-pool-answer")
                )
              )
            ),
        h("section", { class: "sl-exam-pool-uses-section" }, h("h3", {}, t("exam.pool.usedTimes", { count: question.uses })), usage)
      )
    );
  }

  /** Above an imported question not reviewed yet: where it came from, and "Mark as reviewed". */
  reviewBanner(question) {
    const message = h("span", { role: "status" });
    return h(
      "div",
      { class: "sl-exam-pool-review" },
      h(
        "p",
        {},
        question.importedAt ? `${t("exam.pool.importedOn", { date: displayDate(question.importedAt), teacher: question.importedBy })} ` : `${t("exam.pool.imported")} `,
        question.importFileName ? h("code", {}, question.importFileName) : null,
        question.importedAt ? `, ${t("exam.pool.notReviewedYet")}` : t("exam.pool.notReviewedYet")
      ),
      h("button", { type: "button", class: "sl-exam-action sl-exam-action-primary", onClick: () => this.markReviewed(question.id, message) }, t("exam.pool.markReviewed")),
      message
    );
  }

  /**
   * Clears the mark of the question `id`, in its row too, and shows the next
   * question below it in the list that is not reviewed yet - from the top
   * again past the last - so a batch can be read through in order.
   */
  async markReviewed(id, message) {
    try {
      await examApi(`/pool/questions/${id}/reviewed`, { method: "POST" });
    } catch (error) {
      message.textContent = error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.pool.actionFailed");
      return;
    }
    this.unreviewedIds.delete(id);
    this.updateCount();
    const rows = [...this.list.querySelectorAll("tbody tr[data-question]")];
    const row = rows.find((candidate) => candidate.dataset.question === String(id));
    if (row) {
      row.classList.remove("is-unreviewed");
      row.querySelector('[data-mark="unreviewed"]')?.remove();
    }
    this.countUnreviewed();
    const start = row ? rows.indexOf(row) : -1;
    const next = [...rows.slice(start + 1), ...rows.slice(0, Math.max(start, 0))].find((candidate) => candidate.classList.contains("is-unreviewed"));
    if (next) {
      for (const marked of this.list.querySelectorAll("tr.is-marked")) marked.classList.remove("is-marked");
      next.classList.add("is-marked");
      next.scrollIntoView({ block: "nearest" });
      this.showQuestion(Number(next.dataset.question), next);
    } else {
      this.showQuestion(id);
    }
  }
}

defineExamElement("pool", PoolView);
