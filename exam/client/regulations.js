/**
 * The page Regulations of a study programme (`regulations`, German
 * Verordnungen): the programme's tables of lessons and every subject's
 * regulations side by side, and the dialog that starts a new one.
 *
 * The page is a table: one row for the table of lessons, one per subject, one
 * column per starting year. A subject without a regulation from a year has a
 * cell there that says so, and a subject whose newest year is another than the
 * table's says it under its name; both are notes and no fault. On a narrow
 * screen each row is a block of its own, its cells named by their years.
 *
 * Every teacher reads the page. An admin starts a regulation from the band,
 * corrects a starting year and deletes one from the menu in its cell. Each of
 * the three asks the server first what it would do, shows that, and only then
 * stores it; starting is one step for the table and any number of subjects.
 *
 * `rangeName` names a regulation by the starting years it holds for, wherever
 * a page has to tell two of them apart (`line-chooser.js`, `floor.js`,
 * `class-curriculum.js`).
 */

import { barQuery } from "./bar.js";
import { announce, button, clearRefusals, defineExamElement, examApi, ExamElement, focusField, h, menu, openDanger, openDialog, refusal, refusalNotice, t } from "./frame.js";

/** The starting years a regulation or a table of lessons holds for, as a name: "Classes that started up to 2027". */
export function rangeName({ from, until }) {
  if (from === null && until === null) return t("exam.regulations.rangeAll");
  if (from === null) return t("exam.regulations.rangeUntil", { until });
  if (until === null) return t("exam.regulations.rangeFrom", { from });
  return from === until ? t("exam.regulations.rangeOne", { from }) : t("exam.regulations.rangeBetween", { from, until });
}

/** The same beside a label that says "classes that started": "up to 2027". */
export function rangeShort({ from, until }) {
  if (from === null && until === null) return t("exam.regulations.shortAll");
  if (from === null) return t("exam.regulations.shortUntil", { until });
  if (until === null) return t("exam.regulations.shortFrom", { from });
  return from === until ? String(from) : t("exam.regulations.shortBetween", { from, until });
}

/** An address with `query` and what the bar has chosen. */
function withBar(path, query = {}) {
  const all = new URLSearchParams(query);
  for (const [key, value] of new URLSearchParams(barQuery().slice(1))) if (!all.has(key)) all.set(key, value);
  const text = all.toString();
  return `${path}${text ? `?${text}` : ""}`;
}

/** The page Regulations of programme `programmeId`, keeping the bar's choice. */
export const regulationsHref = (programmeId) => withBar(`/exam/programmes/${programmeId}/regulations`);

/** The classes of an answer by name. */
const classNames = (classes) => classes.map((klass) => klass.name.toUpperCase()).join(", ");

// ------------------------------------------------------------- the dialogs

/** A field for a starting year. */
const yearField = (value) => h("input", { type: "number", min: "2000", max: "2100", step: "1", value: String(value), class: "sl-exam-regulation-year", "data-focus": "regulation-year" });

/** What `plan`, the answer of the first request, would create and for whom it changes something. */
function planTold(plan) {
  const made = [
    plan.table ? h("li", { "data-plan": "table" }, h("strong", {}, t("exam.regulations.planTable", { name: plan.programme.name, year: plan.year })), " ", t("exam.regulations.planTableCopy", { count: plan.table.subjects })) : null,
    plan.curricula.map((each) =>
      h(
        "li",
        { "data-plan": String(each.id) },
        h("strong", {}, t("exam.regulations.planRegulation", { name: each.name, year: plan.year })),
        " ",
        each.there ? t("exam.regulations.planThere") : t("exam.regulations.planCopy", { count: each.legalCompetences }),
        each.programmes.length > 0 && !each.there ? h("span", { class: "sl-exam-regulation-aside" }, t("exam.regulations.planShared", { programmes: each.programmes.map((programme) => programme.name).join(", ") })) : null
      )
    ),
  ];
  const lines = plan.curricula.flatMap((each) => [
    each.withoutLine.length > 0 ? h("li", { "data-without-line": String(each.id) }, t("exam.regulations.planWithoutLine", { classes: classNames(each.withoutLine), subject: each.name })) : null,
    ...each.keepLine.map((klass) => h("li", { "data-keep-line": String(each.id) }, klass.line === null ? t("exam.regulations.planKeepOwn", { class: klass.name.toUpperCase(), subject: each.name }) : t("exam.regulations.planKeepLine", { class: klass.name.toUpperCase(), subject: each.name, line: klass.line }))),
  ]);
  return h(
    "div",
    { class: "sl-exam-regulation-plan", tabindex: "-1" },
    h("h4", {}, t("exam.regulations.planHeading")),
    h("ul", {}, made),
    h("h4", {}, t("exam.regulations.planClasses")),
    plan.classes.length === 0 ? h("p", {}, t("exam.regulations.planNoClasses", { year: plan.year })) : [h("p", {}, t("exam.regulations.planClassList", { classes: classNames(plan.classes) })), lines.some(Boolean) ? h("ul", {}, lines) : null],
    plan.curricula.some((each) => !each.there) ? h("p", { class: "sl-exam-quiet" }, t("exam.regulations.planNoLines")) : null
  );
}

/**
 * A dialog of two steps: the fields, then what the server says it would do,
 * with a way back. `ask(confirm)` sends the fields and rejects with a refusal,
 * `told(answer)` draws the second step, and `done(answer)` follows once the
 * change is stored and the dialog has closed.
 */
function twoSteps({ title, fields, focus, ask, told, confirmLabel, done }) {
  const message = h("p", { class: "sl-exam-message", role: "alert", hidden: true });
  const body = h("div", { class: "sl-exam-regulation-form" });
  const cancel = button({ label: t("exam.common.cancel"), class: "sl-exam-dialog-cancel", action: () => dialog.close() });
  const back = button({ label: t("exam.regulations.back"), "data-focus": "regulation-back", action: () => first() });
  const next = button({ label: t("exam.regulations.next"), kind: "primary", "data-focus": "regulation-next", action: () => run(false) });
  const confirm = button({ label: confirmLabel, kind: "primary", "data-focus": "regulation-confirm", action: () => run(true) });
  const buttons = [next, confirm, back, cancel];
  const step = (content, shown) => {
    body.replaceChildren(content, message);
    message.hidden = true;
    for (const each of [next, confirm, back]) each.hidden = !shown.includes(each);
  };
  const form = h("form", { class: "sl-exam-regulation-fields", onSubmit: (event) => (event.preventDefault(), run(false)) }, fields);
  const first = () => {
    step(form, [next]);
    focusField(focus);
  };
  const run = async (stored) => {
    for (const each of buttons) each.disabled = true;
    try {
      const answer = await ask(stored);
      if (stored) {
        dialog.close();
        clearRefusals();
        await done(answer);
        return;
      }
      const content = told(answer);
      step(content, [confirm, back]);
      content.focus();
    } catch (error) {
      message.textContent = refusal(error);
      message.hidden = false;
    } finally {
      for (const each of buttons) each.disabled = false;
    }
  };
  const dialog = openDialog({ title, class: "sl-exam-regulation-dialog", scrolls: true, body, actions: buttons });
  first();
  return dialog;
}

/**
 * Starts a regulation: for `programme` (`{ id, name }`) its table of lessons
 * and any of `subjects` (`[{ curriculumId, name, fullName }]`), or without a
 * programme for the one subject given. `year` is proposed, `done(answer)`
 * follows once it is stored.
 */
export function startDialog({ programme = null, subjects, year, done }) {
  const from = yearField(year);
  const table = programme ? h("input", { type: "checkbox", checked: true, "data-focus": "regulation-table" }) : null;
  const ticks = subjects.map((subject) => h("input", { type: "checkbox", value: String(subject.curriculumId), checked: programme === null, "data-subject-tick": String(subject.curriculumId) }));
  const all = button({
    label: t("exam.regulations.allSubjects"),
    "data-focus": "regulation-all",
    action: () => {
      const on = ticks.some((tick) => !tick.checked);
      for (const tick of ticks) tick.checked = on;
    },
  });
  const fields = [
    h("label", { class: "sl-exam-regulation-year-field" }, h("span", {}, t("exam.regulations.year")), from),
    h("p", { class: "sl-exam-quiet" }, t("exam.regulations.yearHint")),
    programme
      ? [
          h("label", { class: "sl-exam-regulation-tick" }, table, h("span", {}, t("exam.regulations.tableOf", { name: programme.name }))),
          h(
            "fieldset",
            { class: "sl-exam-regulation-subjects" },
            h("legend", {}, t("exam.regulations.subjectsLegend")),
            h("div", { class: "sl-exam-regulation-ticks" }, subjects.map((subject, index) => h("label", { class: "sl-exam-regulation-tick", title: subject.fullName || null }, ticks[index], h("span", {}, subject.name)))),
            all
          ),
        ]
      : null,
  ];
  return twoSteps({
    title: programme ? t("exam.regulations.startTitle", { name: programme.name }) : t("exam.regulations.startTitle", { name: subjects[0].name }),
    fields,
    focus: from,
    confirmLabel: t("exam.regulations.startConfirm"),
    ask: (confirm) =>
      examApi("/regulations", {
        method: "POST",
        body: { year: Number(from.value), programmeId: programme?.id ?? null, table: table?.checked === true, curriculumIds: ticks.filter((tick) => tick.checked).map((tick) => Number(tick.value)), confirm },
      }),
    told: planTold,
    done: async (answer) => {
      announce(t("exam.regulations.started", { year: answer.year }));
      await done(answer);
    },
  });
}

/** The year a new regulation is proposed from: the one after the newest starting year, and not before the coming autumn. */
export const proposedYear = (starts) => Math.max(new Date().getFullYear() + (new Date().getMonth() >= 8 ? 1 : 0), ...starts.filter((from) => from !== null).map((from) => from + 1));

// ---------------------------------------------------------------- the page

class RegulationsView extends ExamElement {
  async load() {
    return examApi(`/programmes/${encodeURIComponent(this.params.programme)}/regulations`);
  }

  render(data) {
    this.data = data;
    this.years = [...new Set([...data.tables, ...data.subjects.flatMap((subject) => subject.regulations)].map((each) => each.from))].sort((a, b) => (a ?? 0) - (b ?? 0));
    const programmes = h(
      "select",
      { class: "sl-exam-board-select", "data-focus": "programme", onChange: (event) => (location.href = regulationsHref(event.target.value)) },
      data.programmes.map((programme) => h("option", { value: String(programme.id), selected: programme.id === data.programme.id }, programme.name))
    );
    const tools = h(
      "div",
      { class: "sl-exam-toolbar sl-exam-board-tools sl-exam-floor-tools" },
      h("label", { class: "sl-exam-board-tool" }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.board.programme")), programmes),
      h("a", { class: "sl-exam-floor-to-board", href: withBar(`/exam/programmes/${data.programme.id}`) }, t("exam.floor.toBoard", { name: data.programme.name })),
      data.admin ? button({ label: t("exam.regulations.start"), kind: "primary", class: "sl-exam-toolbar-end", "data-focus": "regulation-start", "aria-haspopup": "dialog", action: () => this.start() }) : null
    );
    return h(
      "div",
      { class: "sl-exam sl-exam-regulations sl-exam-board-page" },
      tools,
      h(
        "div",
        { class: "sl-exam-regulations-body" },
        h("p", { class: "sl-exam-regulations-what" }, t("exam.regulations.what")),
        data.admin ? null : h("p", { class: "sl-exam-regulations-what" }, t("exam.regulations.adminChanges")),
        h("div", { class: "sl-exam-regulations-scroll" }, this.table())
      )
    );
  }

  start() {
    const { programme, subjects, tables } = this.data;
    const current = subjects.filter((subject) => subject.current);
    return startDialog({ programme, subjects: current, year: proposedYear([tables.at(-1).from]), done: () => this.reload() });
  }

  /** What a column is headed with: the year its regulations start with, or that they hold from the start. */
  yearName(from) {
    return from === null ? t("exam.regulations.columnFirst") : t("exam.regulations.columnFrom", { from });
  }

  table() {
    const { tables, subjects } = this.data;
    const cell = (from, content, state) => h("td", { class: `sl-exam-regulation-cell${state === "none" ? " is-none" : ""}`, "data-from": String(from ?? ""), "data-state": state, "data-label": this.yearName(from) }, state === "none" ? h("span", { class: "sl-exam-regulation-note" }, content) : content);
    return h(
      "table",
      { class: "sl-exam-table sl-exam-regulations-table" },
      h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("exam.regulations.columnWhat")), this.years.map((from) => h("th", { scope: "col", "data-from": String(from ?? "") }, this.yearName(from))))),
      h(
        "tbody",
        {},
        h(
          "tr",
          { class: "is-lessons", "data-row": "table" },
          h("th", { scope: "row" }, h("span", { class: "sl-exam-regulation-name" }, t("exam.regulations.table"))),
          this.years.map((from) => {
            const table = tables.find((each) => each.from === from);
            return table ? cell(from, this.tableCell(table), "there") : cell(from, t("exam.regulations.noTable", { from }), "none");
          })
        ),
        subjects.map((subject) =>
          h(
            "tr",
            { "data-row": String(subject.curriculumId) },
            h(
              "th",
              { scope: "row" },
              h("span", { class: "sl-exam-board-tile", "data-family": subject.family ?? "none" }, subject.name),
              subject.fullName ? [" ", h("span", { class: "sl-exam-regulation-full-name" }, subject.fullName)] : null,
              subject.current ? null : h("span", { class: "sl-exam-regulation-note", "data-note": "left" }, t("exam.regulations.notCurrent")),
              subject.differs ? h("span", { class: "sl-exam-regulation-note", "data-note": "differs" }, this.differsWords(subject)) : null
            ),
            this.years.map((from) => {
              const regulation = subject.regulations.find((each) => each.from === from);
              return regulation ? cell(from, this.regulationCell(subject, regulation), "there") : cell(from, t("exam.regulations.noRegulation", { from }), "none");
            })
          )
        )
      )
    );
  }

  /** That a subject's newest starting year is another than the table's, in words. */
  differsWords(subject) {
    const table = this.data.tables.at(-1).from;
    const own = subject.regulations.at(-1).from;
    if (own === null) return t("exam.regulations.differsNone", { year: table });
    if (table === null) return t("exam.regulations.differsNoTable", { year: own });
    return t("exam.regulations.differsBoth", { own, table });
  }

  /** What an admin does with one that has a starting year; the first has none and stays. */
  changes(one, name) {
    if (!this.data.admin || one.from === null) return null;
    const path = one.subjects ? `/programme-tables/${one.id}` : `/regulations/${one.id}`;
    return menu({
      label: t("exam.regulations.menuOf", { name, year: one.from }),
      class: "sl-exam-regulation-menu",
      items: [
        { key: "year", label: t("exam.regulations.changeYear"), action: () => this.changeYear(one, name, path) },
        { key: "delete", label: t("exam.regulations.delete"), action: () => this.remove(one, name, path) },
      ],
    });
  }

  head(one, name) {
    return h("div", { class: "sl-exam-regulation-head" }, h("span", { class: "sl-exam-regulation-range" }, rangeName(one)), this.changes(one, name));
  }

  /** A table of lessons: the lessons a week per grade, unfolded per subject, and what it changes. */
  tableCell(table) {
    const grades = [0, 1, 2, 3, 4];
    const sum = (index) => table.subjects.reduce((all, subject) => all + (subject.lessons[index] ?? 0), 0);
    const { programme } = this.data;
    return [
      this.data.tables.length > 1 ? this.head(table, t("exam.regulations.tableOf", { name: programme.name })) : null,
      h("p", {}, h("a", { href: withBar(`/exam/programmes/${programme.id}`, this.years.length > 1 ? { from: String(table.from ?? this.years[1] - 1) } : {}), "data-table": String(table.id) }, t("exam.regulations.openBoard"))),
      table.changes ? this.changesOf(table) : null,
      h(
        "details",
        { class: "sl-exam-regulation-lessons", "data-lessons": String(table.id) },
        h("summary", {}, t("exam.regulations.lessonsOf", { count: table.subjects.length })),
        h(
          "table",
          { class: "sl-exam-table" },
          h("caption", { class: "sl-exam-visually-hidden" }, t("exam.regulations.lessonsCaption")),
          h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("exam.regulations.subject")), grades.map((index) => h("th", { scope: "col", class: "sl-exam-number" }, `${index + 1}.`)))),
          h(
            "tbody",
            {},
            table.subjects.map((subject) => h("tr", {}, h("th", { scope: "row" }, subject.name), grades.map((index) => h("td", { class: "sl-exam-number" }, (subject.lessons[index] ?? 0) === 0 ? "–" : String(subject.lessons[index]))))),
            h("tr", { class: "is-sum" }, h("th", { scope: "row" }, t("exam.regulations.sum")), grades.map((index) => h("td", { class: "sl-exam-number" }, String(sum(index)))))
          )
        )
      ),
    ];
  }

  /** What a table changes against the one before it, a sentence per subject. */
  changesOf(table) {
    const { came, left, lessons } = table.changes;
    const grades = ({ before, after }) =>
      [0, 1, 2, 3, 4]
        .filter((index) => (before[index] ?? 0) !== (after[index] ?? 0))
        .map((index) => t("exam.regulations.changedGrade", { grade: index + 1, before: before[index] ?? 0, after: after[index] ?? 0 }))
        .join(", ");
    const items = [
      ...came.map((subject) => h("li", { "data-came": String(subject.curriculumId) }, t("exam.regulations.came", { name: subject.name }))),
      ...left.map((subject) => h("li", { "data-left": String(subject.curriculumId) }, t("exam.regulations.left", { name: subject.name }))),
      ...lessons.map((subject) => h("li", { "data-changed": String(subject.curriculumId) }, t("exam.regulations.changedLessons", { name: subject.name, grades: grades(subject) }))),
    ];
    return items.length === 0 ? h("p", { class: "sl-exam-quiet", "data-changes": "none" }, t("exam.regulations.changesNone")) : h("div", { class: "sl-exam-regulation-changes", "data-changes": "" }, h("p", {}, t("exam.regulations.changes")), h("ul", {}, items));
  }

  regulationCell(subject, regulation) {
    const several = subject.regulations.length > 1;
    const line = regulation.defaultLine;
    const href = withBar(`/exam/curricula/${subject.curriculumId}`, several ? { regulation: String(regulation.id) } : {});
    return [
      several ? this.head(regulation, subject.name) : null,
      h("p", {}, h("a", { href, "data-regulation": String(regulation.id) }, t("exam.legalCompetences.count", { count: regulation.legalCompetences }))),
      h("p", { class: "sl-exam-quiet", "data-default-line": String(line?.id ?? "") }, line ? t("exam.regulations.defaultLine", { name: line.name }) : regulation.lines > 0 ? t("exam.regulations.noDefaultLine") : t("exam.regulations.noLine")),
    ];
  }

  changeYear(one, name, path) {
    const from = yearField(one.from);
    return twoSteps({
      title: t("exam.regulations.changeTitle", { name, year: one.from }),
      fields: [h("label", { class: "sl-exam-regulation-year-field" }, h("span", {}, t("exam.regulations.year")), from)],
      focus: from,
      confirmLabel: t("exam.regulations.changeConfirm"),
      ask: (confirm) => examApi(path, { method: "PATCH", body: { year: Number(from.value), confirm } }),
      told: (answer) => h("div", { class: "sl-exam-regulation-plan", tabindex: "-1" }, h("p", {}, t("exam.regulations.changeTold", { from: answer.from, year: answer.year })), h("p", {}, answer.classes.length === 0 ? t("exam.regulations.changeNoClasses") : t("exam.regulations.changeClasses", { classes: classNames(answer.classes) }))),
      done: async (answer) => {
        announce(t("exam.regulations.changed", { name, year: answer.year }));
        await this.reload();
      },
    });
  }

  /** Asks what would go, which refuses a regulation a line belongs to, then asks for the confirmation. */
  async remove(one, name, path) {
    try {
      const told = await examApi(path, { method: "DELETE", body: { confirm: false } });
      clearRefusals();
      openDanger({
        describe: () => ({
          title: t("exam.regulations.deleteTitle", { name, year: one.from }),
          losses: [told.kind === "table" ? t("exam.regulations.deleteLossSubjects", { count: told.count }) : t("exam.regulations.deleteLossLegal", { count: told.count })],
          note: told.classes.length === 0 ? t("exam.regulations.deleteNoClasses") : t("exam.regulations.deleteClasses", { classes: classNames(told.classes) }),
          confirm: t("exam.regulations.deleteConfirm"),
        }),
        action: () => examApi(path, { method: "DELETE", body: { confirm: true } }),
        done: () => {
          announce(t("exam.regulations.deleted", { name, year: one.from }));
          this.reload();
        },
      });
    } catch (error) {
      refusalNotice(refusal(error));
    }
  }
}

defineExamElement("regulations", RegulationsView);
