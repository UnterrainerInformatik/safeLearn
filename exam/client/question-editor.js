/**
 * The question editor's element (`question-editor`), for teachers:
 *
 * - `question-editor`: one question of the pool, or a new one in the category
 *   the browser had chosen - German and English side by side per row: the
 *   title, the question text, and each answer as a pair with one correct flag
 *   for both. Answers are added and removed here, in no order that matters:
 *   every attempt shuffles them. A true/false
 *   question has its two fixed answers and only says which one is right. A
 *   free-text question has no answers: in their place, its model solution in
 *   both languages side by side. Switching the type hides the answers and
 *   keeps them until the save, which drops them for a free-text question.
 *
 * A refused save says every problem at its field, and all of them above the
 * save button, and keeps the input. A save
 * refused because somebody else saved in between keeps the input too and
 * offers the current version in a new tab. Above the save button, the editor
 * names the tests not yet begun that a save changes as well, and says that
 * written tests keep their version; a save leads back to the pool
 * (exam-questions-follow-pool design D7). Deleting asks once more, naming
 * those tests, and is refused if they changed in between.
 *
 * The API refuses every session not acting as a teacher; this element only
 * draws what it answers.
 */

import { confirmButton, defineExamElement, ExamApiError, ExamElement, examApi, formField, h, linkButton, t } from "./frame.js";
import { icon } from "./icons.js";
import { displayClass } from "./classes.js";
import "./rich-text.js";

export const typeLabels = {
  multichoice: t("exam.editor.type.multichoice"),
  multichoiceset: t("exam.editor.type.multichoiceset"),
  truefalse: t("exam.pool.type.truefalse"),
  freetext: t("exam.pool.type.freetext"),
};

/**
 * The category tree as a flat list of `{ id, label, title }` in the tree's
 * order, depth first: the label is the German path, the title the English
 * one (question-pool-and-editor D6), so a closed select says where a question
 * lives.
 */
export function flatCategories(tree, path = []) {
  return tree.flatMap((node) => {
    const here = [...path, node];
    return [
      { id: node.id, label: here.map((category) => category.nameDe).join(" / "), title: here.map((category) => category.nameEn).join(" / ") },
      ...flatCategories(node.children, here),
    ];
  });
}

/** The pool browser, with the category chosen and the bar's course kept. */
export function poolAddress(categoryId, courseId) {
  const query = new URLSearchParams();
  if (categoryId) query.set("category", String(categoryId));
  if (courseId) query.set("course", String(courseId));
  const text = query.toString();
  return `/exam/pool${text ? `?${text}` : ""}`;
}

function richText(label, html) {
  const field = h("sl-rich-text", { "aria-label": label });
  field.value = html ?? "";
  return field;
}

class QuestionEditor extends ExamElement {
  async load() {
    const { question } = this.params;
    const [tree, stored] = await Promise.all([examApi("/pool/categories"), question ? examApi(`/pool/questions/${question}`) : null]);
    return { tree, stored };
  }

  render({ tree, stored }) {
    this.stored = stored;
    this.categories = flatCategories(tree);
    // A new question without a category from the browser starts with none
    // chosen; the form is not sent until one is.
    const initialCategory = stored ? stored.categoryId : Number(this.params.category) || null;
    this.backAddress = () => poolAddress(Number(this.category.value) || initialCategory, this.params.course);
    if (this.categories.length === 0) {
      return h("div", { class: "sl-exam" }, h("p", {}, `${t("exam.categories.none")} `), linkButton({ label: t("exam.editor.createCategoryFirst"), href: poolAddress(null, this.params.course) }));
    }

    this.type = h(
      "select",
      { name: "type", onChange: () => this.typeChanged() },
      Object.entries(typeLabels).map(([value, label]) => h("option", { value, selected: (stored?.type ?? "multichoice") === value }, label))
    );
    // The chosen category's English path is the select's own tooltip, also while it is closed.
    const categoryTitle = () => {
      this.category.title = this.category.selectedOptions[0]?.title ?? "";
    };
    this.category = h(
      "select",
      { name: "categoryId", required: true, onChange: categoryTitle },
      initialCategory === null ? h("option", { value: "", selected: true }, t("exam.editor.chooseCategory")) : null,
      this.categories.map((category) => h("option", { value: String(category.id), title: category.title, selected: category.id === initialCategory }, category.label))
    );
    categoryTitle();
    this.nameDe = h("input", { type: "text", name: "nameDe", value: stored?.nameDe ?? "", "aria-label": t("exam.editor.germanTitle"), maxlength: "200" });
    this.nameEn = h("input", { type: "text", name: "nameEn", value: stored?.nameEn ?? "", "aria-label": t("exam.editor.englishTitle"), maxlength: "200" });
    this.textDe = richText(t("exam.editor.germanText"), stored?.textDe);
    this.textEn = richText(t("exam.editor.englishText"), stored?.textEn);

    // The answers while the type is a choice with answers of its own; kept
    // when switching to true/false or free text and back.
    this.answers = stored && stored.type !== "truefalse" && stored.type !== "freetext"
      ? stored.answers.map((answer) => this.answerRow(answer))
      : [this.answerRow(), this.answerRow()];
    this.statementTrue = stored?.type === "truefalse" ? stored.answers[0].correct : true;
    this.answerList = h("div", { class: "sl-exam-editor-answers", "data-field": "answers" });
    this.solutionDe = richText(t("exam.editor.germanSolution"), stored?.solutionDe);
    this.solutionEn = richText(t("exam.editor.englishSolution"), stored?.solutionEn);

    this.problemList = h("ul", { class: "sl-exam-editor-problems sl-embed-error", role: "alert" });
    this.message = h("div", { class: "sl-exam-message", role: "status" });
    this.reach = h("div", { class: "sl-exam-editor-reach sl-exam-quiet" });
    this.drawReach();

    const row = (label, de, en, extra = "") =>
      h("div", { class: `sl-exam-editor-row${extra}` }, h("div", { class: "sl-exam-editor-label" }, label), h("div", { class: "sl-exam-editor-de", lang: "de" }, de), h("div", { class: "sl-exam-editor-en", lang: "en" }, en));
    // A free-text question's model solution, in place of the answers.
    this.solutionRow = row(t("exam.pool.modelSolution"), this.solutionDe, this.solutionEn, " sl-exam-editor-solution");

    this.saveButton = h("button", { type: "submit", class: "sl-exam-primary" }, stored ? t("exam.categories.save") : t("exam.editor.createQuestion"));
    const form = h(
      "form",
      {
        class: "sl-exam-editor-form",
        onSubmit: (event) => {
          event.preventDefault();
          this.save();
        },
      },
      this.retiredNotice(),
      h(
        "div",
        { class: "sl-exam-editor-meta" },
        formField({ label: t("exam.editor.typeLabel"), field: this.type }),
        formField({ label: t("exam.import.category"), field: this.category })
      ),
      h("div", { class: "sl-exam-editor-row sl-exam-editor-head" }, h("div"), h("div", {}, "Deutsch"), h("div", {}, "English")),
      row(t("exam.editor.title"), this.nameDe, this.nameEn),
      row(t("exam.pool.question"), this.textDe, this.textEn),
      this.solutionRow,
      this.answerList,
      this.problemList,
      this.reach,
      h(
        "div",
        { class: "sl-exam-editor-actions" },
        this.saveButton,
        linkButton({ label: t("exam.categories.backToPool"), href: this.backAddress(), class: "sl-exam-editor-back", onClick: (event) => (event.currentTarget.href = this.backAddress()) }),
        stored ? this.lifecycleButtons(stored) : null
      ),
      this.message
    );
    this.drawAnswers();
    return h("div", { class: "sl-exam sl-exam-editor" }, form);
  }

  retiredNotice() {
    this.retiredBox = h("p", { class: "sl-exam-editor-retired", hidden: !this.stored?.retired }, t("exam.editor.retiredNotice"));
    return this.retiredBox;
  }

  /** The tests not yet begun that hold the stored question, as a reader names them. */
  pendingNames() {
    // Tests of classes the teacher does not see are counted, never named (class-bound-teachers D9).
    const named = this.stored.pendingTests.map((test) => `${test.name} (${displayClass(test.className)} ${test.subject})`);
    const elsewhere = this.stored.pendingElsewhere ?? 0;
    return [...named, ...(elsewhere > 0 ? [t("exam.editor.otherTests", { count: elsewhere })] : [])].join(", ");
  }

  /** How many tests not yet begun hold the stored question, those the teacher does not see included. */
  pendingCount() {
    return (this.stored?.pendingTests.length ?? 0) + (this.stored?.pendingElsewhere ?? 0);
  }

  /**
   * What a save reaches besides the pool: the tests not yet begun that hold
   * the question, and - when a begun test holds it - that those keep their
   * version. Nothing for a new question.
   */
  drawReach() {
    const stored = this.stored;
    const pending = this.pendingCount();
    const begun = (stored?.usage.length ?? 0) + (stored?.usesElsewhere ?? 0) > pending;
    this.reach.replaceChildren(
      ...[
        pending > 0 ? h("p", { "data-reach": "pending" }, t("exam.editor.pendingTests", { tests: this.pendingNames() })) : null,
        begun ? h("p", { "data-reach": "written" }, t("exam.editor.writtenKeepVersion")) : null,
      ].filter(Boolean)
    );
    this.reach.hidden = pending === 0 && !begun;
  }

  /** The delete button, its confirmation naming the tests the question is taken out of. */
  deleteButton() {
    return confirmButton({
      "data-action": "delete",
      label: t("exam.categories.delete"),
      armed: this.pendingCount() > 0 ? t("exam.editor.deleteArmedTests", { tests: this.pendingNames() }) : t("exam.editor.deleteArmedNoTests"),
      action: () => this.remove(),
    });
  }

  /** Retire or revive, and delete, for a stored question. */
  lifecycleButtons(stored) {
    this.retire = h("button", { type: "button", class: "sl-exam-action", "data-action": "retire", hidden: stored.retired, onClick: () => this.setRetired(true) }, t("exam.editor.retire"));
    this.revive = h("button", { type: "button", class: "sl-exam-action", "data-action": "revive", hidden: !stored.retired, onClick: () => this.setRetired(false) }, t("exam.editor.revive"));
    this.removeButton = this.deleteButton();
    return h("span", { class: "sl-exam-editor-lifecycle" }, this.retire, this.revive, this.removeButton);
  }

  /** One answer pair: the correct flag, the German and the English text, and its tools. */
  answerRow(answer = null) {
    const row = {
      correct: h("input", { type: "checkbox", checked: answer?.correct ?? false }),
      de: richText(t("exam.editor.germanAnswer"), answer?.textDe),
      en: richText(t("exam.editor.englishAnswer"), answer?.textEn),
    };
    return row;
  }

  typeChanged() {
    if (this.type.value === "multichoice") {
      // A single choice keeps at most the first correct flag.
      let seen = false;
      for (const answer of this.answers) {
        if (answer.correct.checked && seen) answer.correct.checked = false;
        if (answer.correct.checked) seen = true;
      }
    }
    this.drawAnswers();
  }

  drawAnswers() {
    // A free-text question shows its model solution in place of the answers.
    const freetext = this.type.value === "freetext";
    this.solutionRow.hidden = !freetext;
    this.answerList.hidden = freetext;
    if (freetext) return;
    if (this.type.value === "truefalse") {
      const choice = (value, label) =>
        h(
          "label",
          {},
          h("input", {
            type: "radio",
            name: "statement",
            value: String(value),
            checked: this.statementTrue === value,
            onChange: () => (this.statementTrue = value),
          }),
          ` ${label}`
        );
      this.answerList.replaceChildren(
        h("div", { class: "sl-exam-editor-label" }, t("exam.editor.answer")),
        h(
          "div",
          { class: "sl-exam-editor-truefalse", role: "radiogroup", "aria-label": t("exam.editor.statementIs") },
          `${t("exam.editor.statementIs")} `,
          choice(true, t("exam.editor.statementTrue")),
          " ",
          choice(false, t("exam.editor.statementFalse"))
        )
      );
      return;
    }
    const single = this.type.value === "multichoice";
    const rows = this.answers.map((answer, index) => {
      answer.correct.type = single ? "radio" : "checkbox";
      answer.correct.name = single ? "correct" : "";
      answer.correct.setAttribute("aria-label", t("exam.editor.answerCorrect", { n: index + 1 }));
      return h(
        "div",
        { class: "sl-exam-editor-row sl-exam-editor-answer", "data-answer": String(index + 1) },
        h(
          "div",
          { class: "sl-exam-editor-label" },
          h("label", {}, answer.correct, ` ${index + 1}`),
          h(
            "button",
            { type: "button", class: "sl-exam-icon-button sl-exam-editor-remove", title: t("exam.editor.remove"), "aria-label": t("exam.editor.removeAnswer", { n: index + 1 }), onClick: () => this.removeAnswer(index) },
            icon("x")
          )
        ),
        h("div", { class: "sl-exam-editor-de", lang: "de" }, answer.de),
        h("div", { class: "sl-exam-editor-en", lang: "en" }, answer.en)
      );
    });
    this.answerList.replaceChildren(
      h("div", { class: "sl-exam-editor-row sl-exam-editor-head" }, h("div", {}, single ? t("exam.editor.correct") : t("exam.editor.correctOnes")), h("div"), h("div")),
      ...rows,
      h("button", { type: "button", class: "sl-exam-action sl-exam-editor-add", onClick: () => this.addAnswer() }, t("exam.editor.addAnswer"))
    );
  }

  addAnswer() {
    this.answers.push(this.answerRow());
    this.drawAnswers();
    this.answers.at(-1).de.focus();
  }

  removeAnswer(index) {
    this.answers.splice(index, 1);
    this.drawAnswers();
  }

  /** The question as the API takes it. */
  input() {
    const type = this.type.value;
    return {
      version: this.stored?.version,
      categoryId: Number(this.category.value),
      type,
      nameDe: this.nameDe.value,
      nameEn: this.nameEn.value,
      textDe: this.textDe.value,
      textEn: this.textEn.value,
      ...(type === "freetext" ? { solutionDe: this.solutionDe.value, solutionEn: this.solutionEn.value } : {}),
      answers:
        type === "freetext"
          ? []
          : type === "truefalse"
          ? [{ correct: this.statementTrue }, { correct: !this.statementTrue }]
          : this.answers.map((answer) => ({ textDe: answer.de.value, textEn: answer.en.value, correct: answer.correct.checked })),
    };
  }

  /** The field a problem names, to mark it. */
  fieldOf(problem) {
    if (problem.answer !== null && problem.answer !== undefined) {
      const answer = this.answers[problem.answer - 1];
      return answer ? (problem.field === "textEn" ? answer.en : answer.de) : null;
    }
    return { nameDe: this.nameDe, nameEn: this.nameEn, textDe: this.textDe, textEn: this.textEn, solutionDe: this.solutionDe, solutionEn: this.solutionEn, type: this.type, categoryId: this.category, answers: this.answerList }[problem.field] ?? null;
  }

  clearProblems() {
    this.problemList.replaceChildren();
    for (const marked of this.querySelectorAll(".is-refused")) {
      marked.classList.remove("is-refused");
      marked.removeAttribute("aria-invalid");
      marked.removeAttribute("aria-describedby");
    }
    for (const reason of this.querySelectorAll(".sl-exam-editor-reason")) reason.remove();
  }

  showProblems(problems) {
    this.problemList.replaceChildren(...problems.map((problem) => h("li", {}, problem.message)));
    problems.forEach((problem, index) => {
      const field = this.fieldOf(problem);
      if (!field) return;
      field.classList.add("is-refused");
      field.setAttribute("aria-invalid", "true");
      const reason = h("div", { class: "sl-exam-reason sl-exam-editor-reason", id: `sl-exam-editor-reason-${index}` }, problem.message);
      field.setAttribute("aria-describedby", [field.getAttribute("aria-describedby"), reason.id].filter(Boolean).join(" "));
      field.after(reason);
    });
  }

  async save() {
    this.clearProblems();
    this.message.replaceChildren();
    this.saveButton.disabled = true;
    try {
      const answer = this.stored
        ? await examApi(`/pool/questions/${this.stored.id}`, { method: "PUT", body: this.input() })
        : await examApi("/pool/questions", { method: "POST", body: this.input() });
      window.location.assign(poolAddress(answer.question.categoryId, this.params.course));
    } catch (error) {
      if (error instanceof ExamApiError && error.status === 422) {
        this.showProblems(error.problems ?? [{ field: null, message: error.message }]);
      } else if (error instanceof ExamApiError && error.status === 409) {
        this.message.replaceChildren(
          h("p", { class: "sl-embed-error" }, error.message),
          h("a", { href: `/exam/pool/questions/${this.stored.id}`, target: "_blank", rel: "noopener", class: "sl-exam-editor-current" }, t("exam.editor.openCurrent"))
        );
      } else {
        this.message.replaceChildren(h("p", { class: "sl-embed-error" }, error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.editor.saveFailed")));
      }
    } finally {
      this.saveButton.disabled = false;
    }
  }

  async setRetired(retired) {
    this.message.replaceChildren();
    try {
      this.stored = await examApi(`/pool/questions/${this.stored.id}/${retired ? "retire" : "revive"}`, { method: "POST" });
      this.retire.hidden = this.stored.retired;
      this.revive.hidden = !this.stored.retired;
      this.retiredBox.hidden = !this.stored.retired;
      this.message.textContent = retired ? t("exam.editor.retired") : t("exam.editor.revived");
    } catch (error) {
      this.message.replaceChildren(h("p", { class: "sl-embed-error" }, error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.pool.actionFailed")));
    }
  }

  /**
   * Deletes the question, confirming as many tests not yet begun as the
   * confirmation named. If they changed meanwhile, the question is read again,
   * so the next confirmation names them as they are; the input stays.
   */
  async remove() {
    this.message.replaceChildren();
    try {
      await examApi(`/pool/questions/${this.stored.id}`, { method: "DELETE", body: { tests: this.pendingCount() } });
      window.location.assign(this.backAddress());
    } catch (error) {
      this.message.replaceChildren(h("p", { class: "sl-embed-error" }, error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.editor.deleteFailed")));
      if (error instanceof ExamApiError && error.status === 409) {
        this.stored = await examApi(`/pool/questions/${this.stored.id}`);
        this.drawReach();
        const button = this.deleteButton();
        this.removeButton.replaceWith(button);
        this.removeButton = button;
      }
    }
  }
}

defineExamElement("question-editor", QuestionEditor);
