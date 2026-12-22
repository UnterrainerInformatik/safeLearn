/**
 * Graded work where it is planned (`planned-assessments`,
 * assessments-from-planning D6): the icon that tells whether a homework,
 * test or project is ready or still to configure, and the one dialog it
 * opens on a curriculum's, a lesson plan's and the lesson log's page.
 *
 * `openPlannedSettings` changes what a planned item brings along for every
 * class, `openPlannedWork` what a course has created, through the routes of
 * the gradebook, the tests and the projects. Both list on top what is still
 * open, each point leading to the field that settles it. Every field saves
 * as it changes; `onSaved` lets the page follow, and the open points are
 * drawn from the server's answer.
 */

import { act, messageLine } from "./classes.js";
import { button, countedAsSaving, examApi, format, formField, h, lang, linkButton, openDialog, refusal, saveOnChange, saveStatus, t } from "./frame.js";
import { pickHandout } from "./handout-picker.js";
import { icon } from "./icons.js";
import { viennaInstant, viennaLocal } from "./periods.js";
import { plannedKindName, waitText } from "./planned-words.js";
import { minutesFor } from "./question-time.js";
import { assignmentPanel, courseSubmission } from "./submission.js";

/** The page kind (`material-names`) of a type of graded work. */
const pageKind = Object.freeze({ homework: "HW", shorttest: "STST", test: "MTST", project: "PROJ" });

/** The types with a duration. */
const timed = ["shorttest", "test", "onlinetest"];

/** What is still open, in words. */
function pointText({ key, params }) {
  const texts = {
    "file-missing": () => t("exam.planned.pointFileMissing"),
    "file-empty": () => t("exam.planned.pointFileEmpty"),
    variables: () => t("exam.planned.pointVariables", { names: params.names }),
    duration: () => (params.minutes === undefined ? t("exam.planned.pointDuration") : t("exam.planned.pointDurationOf", { minutes: params.minutes })),
    "units-missing": () => t("exam.planned.pointUnits"),
    "questions-missing": () => t("exam.planned.pointQuestions"),
    "questions-many": () => t("exam.planned.pointQuestionsMany", { count: params.count, minutes: params.minutes, fitting: params.fitting }),
    due: () => t("exam.planned.pointDue", { date: format.date(params.date) }),
    groups: () => t("exam.planned.pointGroups"),
    repository: () => t("exam.planned.pointRepository"),
    "repository-failed": () => t("exam.planned.pointRepositoryFailed"),
  };
  return texts[key]?.() ?? key;
}

/** The field of the dialog that settles an open point, by its `data-planned-field`. */
const fieldOf = Object.freeze({
  "file-missing": "file",
  "file-empty": "file",
  variables: "variables",
  duration: "duration",
  "units-missing": "units",
  "questions-missing": "units",
  "questions-many": "questions",
  due: "due",
  groups: "groups",
  repository: "repository",
  "repository-failed": "repository",
});

/**
 * The icon of graded work (`planning-bricks`): a tick in a circle for ready, a
 * triangle for still to configure - two shapes, the same ink -, named by the
 * title and the state, opening the dialog.
 */
export function plannedIcon({ title, readiness, focusKey, open }) {
  const name = readiness.ready ? t("exam.planned.iconReady", { title }) : t("exam.planned.iconOpen", { title });
  return h(
    "button",
    { type: "button", class: "sl-exam-icon-button sl-exam-planned-icon", "data-ready": readiness.ready ? "1" : "0", "data-focus": focusKey, "aria-haspopup": "dialog", "aria-label": name, title: name, onClick: open },
    icon(readiness.ready ? "circle-check" : "triangle-alert")
  );
}

/** The list of what is still open, drawn anew by `draw(readiness)`; a point with a field leads there. */
function pointsList(root) {
  const holder = h("div", { class: "sl-exam-planned-points", role: "status" });
  const lead = (key) => {
    const field = root().querySelector(`[data-planned-field="${fieldOf[key]}"]`);
    const control = field?.matches("input, button, a") ? field : field?.querySelector("input:not([disabled]), select:not([disabled]), button:not([disabled]), a[href]");
    (control ?? field)?.scrollIntoView({ block: "nearest" });
    control?.focus();
  };
  const draw = (readiness, waiting = null) => {
    const points = (readiness?.open ?? []).filter((point) => point.key !== waiting?.key);
    holder.replaceChildren(
      ...[
        waiting ? h("p", { class: "sl-exam-planned-waiting", "data-point": waiting.key }, icon("triangle-alert"), " ", waitText(waiting)) : null,
        points.length > 0
          ? h(
              "ul",
              {},
              points.map((point) =>
                h("li", { "data-point": point.key }, icon("triangle-alert"), " ", h("button", { type: "button", class: "sl-exam-planned-point", onClick: () => lead(point.key) }, pointText(point)))
              )
            )
          : null,
        !waiting && points.length === 0 ? h("p", { class: "sl-exam-planned-ready" }, icon("circle-check"), " ", t("exam.planned.ready")) : null,
      ].filter(Boolean)
    );
  };
  return { holder, draw };
}

/** A whole number typed into a field, or null when it is empty; NaN otherwise. */
const wholeNumber = (text) => (text.trim() === "" ? null : /^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

/** A field for whole minutes or days from 1 to `max`, empty allowed when `emptiable`, saved by `save(number)`. */
function numberField({ name, value, max, emptiable = true, placeholder = null, save, onSaved }) {
  const field = h("input", { type: "text", inputmode: "numeric", class: "sl-exam-number", name, value: value === null || value === undefined ? "" : String(value), placeholder });
  return saveOnChange(field, {
    check: (text) => {
      const number = wholeNumber(text);
      return (number === null && emptiable) || (Number.isInteger(number) && number >= 1 && number <= max) ? null : t("exam.planned.numberRange", { max });
    },
    save: (text) => save(wholeNumber(text)),
    onSaved,
  });
}

/** A page's path with "Change file ...". */
function fileRow({ path, resolves = true, href = null, choose }) {
  const shown = h("code", { class: resolves ? "sl-exam-handout-path" : "sl-exam-handout-path is-broken" }, path ?? "");
  return h(
    "div",
    { class: "sl-exam-field sl-exam-planned-file", "data-planned-field": "file" },
    h("span", { class: "sl-exam-planned-label" }, t("exam.planned.file")),
    h("p", {}, href && resolves ? h("a", { href }, shown) : shown, " ", choose ? button({ label: t("exam.planned.changeFile"), class: "sl-exam-planned-change-file", action: choose }) : null)
  );
}

const pathText = (unit) => (unit.path[lang] ?? unit.path.en).join(" / ");

/** The pool's categories in the tree's order, `{ id, path: { de, en }, questions }`. */
function flatCategories(nodes, above = { de: [], en: [] }) {
  return nodes.flatMap((node) => {
    const path = { de: [...above.de, node.nameDe], en: [...above.en, node.nameEn] };
    return [{ categoryId: node.id, path, questions: node.total }, ...flatCategories(node.children, path)];
  });
}

/**
 * The units of an online test: a tick per unit, the chosen ones first, then
 * those the curriculum's presentations suggest - the block `blockId`'s before
 * the others -, and a choice among all of the pool. Nothing is chosen without
 * the teacher. `save(categoryIds)` is told each change.
 */
export function unitsField({ curriculumId, chosen, blockId = null, save }) {
  const holder = h("fieldset", { class: "sl-exam-planned-units", "data-planned-field": "units" });
  let units = [...chosen];
  let offered = [];
  let all = [];
  const isChosen = (unit) => units.some((each) => each.categoryId === unit.categoryId);
  const set = async (next, focus) => {
    const before = units;
    units = next;
    draw(focus);
    try {
      await save(units.map((unit) => unit.categoryId), units);
      message.hidden = true;
    } catch (error) {
      units = before;
      draw(focus);
      message.textContent = refusal(error);
      message.hidden = false;
    }
  };
  const message = h("p", { class: "sl-exam-message", role: "alert", hidden: true });
  const row = (unit, suggested) =>
    h(
      "li",
      {},
      h(
        "label",
        {},
        h("input", { type: "checkbox", "data-category": String(unit.categoryId), checked: isChosen(unit), onChange: (event) => set(event.target.checked ? [...units, unit] : units.filter((each) => each.categoryId !== unit.categoryId), unit.categoryId) }),
        " ",
        h("span", { class: "sl-exam-planned-unit-path" }, pathText(unit)),
        " ",
        h("span", { class: "sl-exam-quiet" }, t("exam.planned.unitQuestions", { count: unit.questions }), suggested ? ` · ${t("exam.planned.unitProposed")}` : "")
      )
    );
  // What was shown stays shown: a unit unticked is ticked again where it stood.
  const shown = [...chosen];
  const draw = (focus = null) => {
    const proposed = offered.filter((unit) => !shown.some((each) => each.categoryId === unit.categoryId));
    const listed = [...shown, ...proposed];
    const rest = all.filter((unit) => !listed.some((each) => each.categoryId === unit.categoryId));
    const more = h(
      "select",
      { class: "sl-exam-planned-more-units", "aria-label": t("exam.planned.moreUnits") },
      h("option", { value: "" }, t("exam.planned.moreUnits")),
      rest.map((unit) => h("option", { value: String(unit.categoryId) }, `${pathText(unit)} (${unit.questions})`))
    );
    more.addEventListener("change", () => {
      const unit = rest.find((each) => String(each.categoryId) === more.value);
      if (!unit) return;
      shown.push(unit);
      set([...units, unit], unit.categoryId);
    });
    holder.replaceChildren(
      h("legend", {}, t("exam.planned.units")),
      h("p", { class: "sl-exam-field-hint" }, t("exam.planned.unitsHint")),
      ...(listed.length > 0 ? [h("ul", {}, listed.map((unit) => row(unit, !isChosen(unit) && offered.some((each) => each.categoryId === unit.categoryId))))] : []),
      ...(rest.length > 0 ? [h("p", {}, more)] : []),
      message
    );
    if (focus !== null) holder.querySelector(`[data-category="${focus}"]`)?.focus();
  };
  draw();
  examApi(`/curricula/${curriculumId}/proposed-units`).then(
    ({ units: found }) => {
      const near = found.filter((unit) => unit.blockId === blockId);
      const seen = new Set();
      offered = [...near, ...found.filter((unit) => unit.blockId !== blockId)].filter((unit) => !seen.has(unit.categoryId) && seen.add(unit.categoryId));
      draw(focused());
    },
    () => {}
  );
  examApi("/pool/categories").then(
    (tree) => {
      all = flatCategories(Array.isArray(tree) ? tree : tree.categories ?? []);
      draw(focused());
    },
    () => {}
  );
  const focused = () => (holder.contains(document.activeElement) ? document.activeElement.dataset.category ?? null : null);
  return holder;
}

/** Asks for one graded page, the item's own type first; resolves to its path or null. */
export function pickPlannedPage(kind = null) {
  return pickHandout(null, { warnReadable: false, title: t("exam.planned.pickTitle"), kinds: Object.values(pageKind), first: kind === null ? null : pageKind[kind] });
}

/**
 * The dialog of a planned item: what it brings along for every class. `item`
 * is `{ kind, path, setupId, title, href, setup, readiness, waiting }`;
 * `actions` are the page's own buttons (`{ label, action(state), ... }`), each
 * closing the dialog first and told the item as it stands now; `onSaved` is told after each stored change.
 */
export function openPlannedSettings({ curriculumId, item, blockId = null, actions = [], onSaved = () => {}, onClose = () => {} }) {
  const state = { ...item };
  const own = () => (state.setupId ? { setupId: state.setupId } : { path: state.path });
  const put = async (body) => {
    const answer = await countedAsSaving(examApi(`/curricula/${curriculumId}/planned`, { method: "PUT", body: { ...own(), ...body } }));
    if (body.newPath) state.path = body.newPath;
    Object.assign(state, { kind: answer.graded, setup: answer.setup, readiness: answer.readiness });
    if (state.waiting && ["file-missing", "units-missing", "questions-missing"].includes(state.waiting.key) && !answer.readiness.open.some((point) => point.key === state.waiting.key)) state.waiting = null;
    points.draw(state.readiness, state.waiting);
    onSaved(answer);
    return answer;
  };
  const line = messageLine();
  const content = h("div", { class: "sl-exam-planned-fields" });
  const points = pointsList(() => content);
  const draw = () => {
    const { kind, setup } = state;
    const fields = [];
    if (kind === "onlinetest") {
      const title = h("input", { type: "text", maxlength: "200", name: "title", value: state.title ?? "" });
      saveOnChange(title, {
        check: (value) => (value.trim() === "" ? t("exam.planned.titleMissing") : null),
        save: (value) => put({ title: value }),
        onSaved: (answer) => {
          state.title = answer.setup.title;
          dialog.rename(state.title);
        },
      });
      fields.push(formField({ label: t("exam.planned.title"), field: title }), unitsField({ curriculumId, chosen: setup.units, blockId, save: (categoryIds) => put({ categoryIds }) }));
    } else {
      const choose = async () => {
        const path = await pickPlannedPage(kind);
        if (path === null || path === state.path) return;
        line.report("");
        try {
          await put({ newPath: path });
          state.href = null;
          state.title = titleOfPath(path);
          dialog.rename(state.title);
          draw();
          content.querySelector(".sl-exam-planned-change-file")?.focus();
        } catch (error) {
          line.report(refusal(error), true);
        }
      };
      fields.push(fileRow({ path: state.path, resolves: !state.readiness.open.some((point) => point.key === "file-missing"), href: state.href, choose }));
      const template = h("input", { type: "text", maxlength: "200", name: "template", value: setup.template ?? "" });
      saveOnChange(template, { save: (value) => put({ template: value.trim() === "" ? null : value.trim() }) });
      fields.push(formField({ label: t("exam.planned.template"), hint: t("exam.planned.templateHint"), field: template }));
    }
    if (timed.includes(kind)) {
      const standard = { shorttest: "20", onlinetest: "10" }[kind] ?? null;
      const duration = numberField({ name: "durationMinutes", value: setup.durationMinutes, max: 600, placeholder: standard, save: (durationMinutes) => put({ durationMinutes }) });
      const hint = kind === "test" ? t("exam.planned.durationHintTest") : t("exam.planned.durationHint", { minutes: standard });
      fields.push(h("div", { "data-planned-field": "duration" }, formField({ label: t("exam.planned.duration"), hint, field: duration })));
    }
    if (kind === "project") {
      const length = numberField({ name: "lengthDays", value: setup.lengthDays, max: 366, placeholder: "28", save: (lengthDays) => put({ lengthDays }) });
      fields.push(formField({ label: t("exam.planned.length"), hint: t("exam.planned.lengthHint"), field: length }));
    }
    content.replaceChildren(...fields);
    points.draw(state.readiness, state.waiting);
  };
  const dialog = openDialog({
    title: state.title,
    class: "sl-exam-planned-dialog",
    body: [h("p", { class: "sl-exam-quiet sl-exam-planned-scope" }, `${plannedKindName(state.kind)} · ${t("exam.planned.forEveryClass")}`), points.holder, content, line],
    actions: [saveStatus(), ...actions.map(({ action, ...props }) => button({ ...props, action: () => (dialog.close(), action(state)) })), button({ label: t("exam.planned.close"), class: "sl-exam-planned-close", action: () => dialog.close() })],
    onClose,
  });
  draw();
  return dialog;
}

/** A page's title from its path: its name without place and kind, until the page is drawn with the server's. */
function titleOfPath(path) {
  return path.split("/").at(-1).replace(/\.md$/, "").replace(/^\(\d+\)\s*/, "").replace(/\s*\([A-Z]+\)$/, "");
}

/**
 * The dialog of graded work a course has created: this class only. `work` is
 * its brick's `{ kind, id, title, plannedId, removable, readiness }` - `id`
 * the gradebook column's or the test's -, `find()` reads the brick again after
 * a change, `template` is what its planned item names, `remove` the page's
 * "Not in this class" and `confirm(body)` stores "That is right".
 */
export async function openPlannedWork({ course, year, work, template = null, find, onSaved, remove = null, confirm = null, onClose = () => {} }) {
  const { kind, id } = work;
  const isTest = timed.includes(kind);
  let current = work;
  let record;
  let handout = null;
  let column = null;
  // The course's classroom on the submission platform, for its repository; none, and it is not asked for.
  const submission = kind === "onlinetest" ? null : await courseSubmission(course.id).catch(() => null);
  const read = async () => {
    if (isTest) record = await examApi(`/tests/${id}`);
    else if (kind === "project") {
      [record, column] = await Promise.all([examApi(`/projects/${id}`), examApi(`/assessments/${id}`)]);
    } else {
      [handout, column] = await Promise.all([examApi(`/columns/${id}/handout`), examApi(`/assessments/${id}`)]);
      record = column;
    }
  };
  await read();

  const line = messageLine();
  const content = h("div", { class: "sl-exam-planned-fields" });
  const points = pointsList(() => content);
  const settle = h("div", { class: "sl-exam-planned-settle" });
  /** After a stored change: the page's brick anew, the open points from it. */
  const saved = async () => {
    await onSaved();
    current = find() ?? current;
    drawPoints();
  };
  const send = (path, body, method = "PUT") => countedAsSaving(examApi(path, { method, body }));
  /** A change that draws the fields anew, its refusal said in the dialog. */
  const redrawing = async (change, focus = null) => {
    line.report("");
    try {
      await change();
      await read();
      draw();
      if (focus) content.querySelector(focus)?.focus();
      await saved();
    } catch (error) {
      line.report(refusal(error), true);
    }
  };
  const confirmed = (body = {}) => redrawing(() => confirm(body));

  const drawPoints = () => {
    points.draw(current.readiness);
    const open = (current.readiness?.open ?? []).map((point) => point.key);
    const many = current.readiness?.open.find((point) => point.key === "questions-many");
    settle.replaceChildren(
      ...[
        many ? button({ label: t("exam.planned.takeFitting", { minutes: many.params.fitting }), class: "sl-exam-planned-take-fitting", action: () => redrawing(() => putSitting({ durationMinutes: many.params.fitting })) }) : null,
        many && confirm ? button({ label: t("exam.planned.keepAll"), class: "sl-exam-planned-keep-all", action: () => confirmed() }) : null,
        confirm && open.some((key) => ["duration", "due", "groups"].includes(key)) ? button({ label: t("exam.planned.confirm"), kind: "primary", class: "sl-exam-planned-confirm", action: () => confirmed() }) : null,
      ].filter(Boolean)
    );
  };

  const firstSitting = () => record.sittings.find((sitting) => !sitting.makeup) ?? null;
  /** The first sitting changed: a new start keeps how long an online test may be begun. */
  const putSitting = async ({ opensAt = null, durationMinutes = null }) => {
    const sitting = firstSitting();
    const opens = opensAt ?? sitting.opensAt;
    const closesAt = new Date(Date.parse(opens) + Date.parse(sitting.closesAt) - Date.parse(sitting.opensAt)).toISOString();
    const answer = await send(`/sittings/${sitting.id}`, { opensAt: opens, durationMinutes: durationMinutes ?? Math.round(sitting.durationS / 60), ...(kind === "onlinetest" ? { closesAt } : {}) });
    Object.assign(sitting, { opensAt: answer.opensAt, closesAt: answer.closesAt, durationS: answer.durationS });
    // A test's duration set here is the confirmed one.
    if (durationMinutes !== null && confirm && current.readiness?.open.some((point) => point.key === "duration")) await confirm({});
    return answer;
  };

  const nameField = () => {
    const follows = !isTest && column.nameFromHandout === true;
    const name = h("input", { type: "text", name: "name", value: follows ? "" : record.name, placeholder: follows ? record.name : null });
    saveOnChange(name, {
      save: (value) => send(isTest ? `/tests/${id}` : `/assessments/${id}`, { name: value }),
      onSaved: (answer) => {
        dialog.rename(answer.name);
        if (!isTest) name.placeholder = answer.nameFromHandout ? answer.name : "";
        saved();
      },
    });
    return formField({ label: t("exam.gradebook.name"), hint: isTest && kind === "onlinetest" ? null : t("exam.gradebook.nameFromHandoutHint"), field: name });
  };

  const dateField = ({ name, label, value, save, required = true, placeholder = null, hint = null, onStored = () => {} }) => {
    const field = h("sl-date-input", { name, required, emptiable: !required, min: year.startsOn, max: year.endsOn, value: value ?? "", placeholder });
    saveOnChange(field, { check: (text) => (text || !required ? null : t("exam.gradebook.dateMissing")), save, onSaved: (answer) => (onStored(answer), saved()) });
    return formField({ label, hint, field });
  };

  const handoutPart = () => {
    const change = (put) => async () => {
      const path = await pickHandout(course.id);
      if (path !== null) await redrawing(() => put(path), ".sl-exam-planned-change-file");
    };
    if (kind === "homework") return [fileRow({ path: handout.path, resolves: handout.resolves, href: handout.resolves ? `/exam/homework/${id}/handout/preview` : null, choose: change((path) => send(`/columns/${id}/handout`, { path })) })];
    if (kind === "project") {
      return record.handouts.map((each) =>
        fileRow({ path: each.path, resolves: each.resolves, choose: change((path) => send(`/projects/${id}/handouts/${each.position}`, { path })) })
      );
    }
    const [first] = record.handouts;
    return [fileRow({ path: first?.path ?? null, resolves: first ? first.resolves !== false : true, choose: change((path) => send(`/tests/${id}`, { handoutA: path })) })];
  };

  /** The handout's variables a teacher fills in; the module's own are not asked for. */
  const variablesPart = () => {
    const variables = ((kind === "homework" ? handout.variables : record.variables) ?? []).filter((variable) => !variable.auto);
    if (variables.length === 0) return null;
    const route = { homework: `/columns/${id}/handout`, project: `/projects/${id}/variables` }[kind] ?? `/tests/${id}/variables`;
    return h(
      "div",
      { "data-planned-field": "variables" },
      variables.map((variable) => {
        const field = h("input", { type: "text", maxlength: "500", name: `variable-${variable.name}`, value: variable.value ?? "" });
        saveOnChange(field, { save: (value) => send(route, kind === "homework" ? { variables: { [variable.name]: value } } : { values: { [variable.name]: value } }), onSaved: () => saved() });
        return formField({ label: t("exam.planned.variable", { name: variable.name }), field });
      })
    );
  };

  /** The gradebook of the semester a homework is due in (work-name-opens-dialog D5). */
  const gradebookHref = () => `/exam/courses/${course.id}/gradebook?semester=${column.date < year.summerStartsOn ? "ws" : "ss"}`;
  /** A homework's due date stored: its link leads to that date's semester. */
  const dueNow = (date) => {
    column.date = date;
    content.querySelector(".sl-exam-planned-page")?.setAttribute("href", gradebookHref());
  };

  const whenPart = () => {
    if (kind === "homework") {
      return [
        handout.path === null ? null : dateField({ name: "visibleFrom", label: t("exam.planned.handoutDay"), value: handout.visibleFrom, save: (value) => send(`/columns/${id}/handout`, { visibleFrom: value }), onStored: (answer) => dueNow(answer.columnDate) }),
        h("div", { "data-planned-field": "due" }, dateField({ name: "due", label: t("exam.projects.dueDate"), value: column.dueFollows ? "" : column.date, required: handout.path === null, placeholder: column.dueFollows ? format.date(column.date) : null, hint: handout.path === null ? null : t("exam.gradebook.dueFollowsHint"), save: (value) => send(`/assessments/${id}`, { date: value }), onStored: (answer) => dueNow(answer.date) })),
      ];
    }
    if (kind === "project") {
      return [
        record.state === undefined || record.state === "notStarted" ? dateField({ name: "plannedStart", label: t("exam.planned.projectStart"), value: record.plannedStart ?? "", required: false, save: (value) => send(`/projects/${id}/planned-start`, { date: value || null }) }) : null,
        h("div", { "data-planned-field": "due" }, dateField({ name: "due", label: t("exam.projects.dueDate"), value: record.date, save: (value) => send(`/assessments/${id}`, { date: value }) })),
      ];
    }
    const sitting = firstSitting();
    if (!sitting) return [h("p", { class: "sl-exam-quiet" }, t("exam.planned.noSitting"))];
    const local = viennaLocal(sitting.opensAt);
    const start = h("sl-date-input", { name: "start", time: true, required: true, min: year.startsOn, max: year.endsOn, value: `${local.date}T${local.time}` });
    saveOnChange(start, {
      check: (value) => (value ? null : t("exam.gradebook.dateMissing")),
      save: (value) => {
        const [date, time] = value.split("T");
        return putSitting({ opensAt: viennaInstant(date, time).toISOString() });
      },
      onSaved: () => saved(),
    });
    const duration = numberField({ name: "durationMinutes", value: Math.round(sitting.durationS / 60), max: 600, emptiable: false, save: (durationMinutes) => putSitting({ durationMinutes }), onSaved: () => saved() });
    return [
      formField({ label: t("exam.planned.start"), field: start }),
      h("div", { "data-planned-field": "duration" }, formField({ label: t("exam.planned.duration"), hint: kind === "onlinetest" ? t("exam.planned.durationFits", { count: record.questions.length, minutes: minutesFor(record.questions.length) }) : null, field: duration })),
    ];
  };

  /** An online test's questions, each taken out by its button while the test has not begun; the last one stays. */
  const questionsPart = () => {
    const fixed = record.begun || record.questions.length < 2;
    return h(
      "div",
      { class: "sl-exam-planned-questions", "data-planned-field": "questions" },
      h("h4", {}, t("exam.planned.questions", { count: record.questions.length })),
      h(
        "ul",
        {},
        record.questions.map((question, index) => {
          const name = record.course.language === "en" ? question.nameEn : question.nameDe;
          const ids = record.questions.filter((each) => each !== question && each.questionId !== null).map((each) => each.questionId);
          return h(
            "li",
            { "data-question": String(question.questionId) },
            h("span", {}, name),
            fixed
              ? null
              : h(
                  "button",
                  {
                    type: "button",
                    class: "sl-exam-icon-button sl-exam-planned-remove-question",
                    "aria-label": t("exam.planned.removeQuestion", { name }),
                    title: t("exam.planned.removeQuestion", { name }),
                    onClick: () => redrawing(() => send(`/tests/${id}`, { questionIds: ids }), `li:nth-child(${Math.max(1, Math.min(index + 1, ids.length))}) .sl-exam-planned-remove-question`),
                  },
                  icon("x")
                )
          );
        })
      )
    );
  };

  const repositoryPart = () => {
    if (kind === "onlinetest") return null;
    const assignment = kind === "homework" ? column.assignment : record.assignment;
    // Nothing to create in a course without a classroom: the panel would only refuse.
    if (!assignment && !submission?.binding) return null;
    const project = kind === "project" ? { teams: Boolean(submission?.platform?.teams), handouts: record.handouts } : null;
    const panel = assignmentPanel({ assessmentId: isTest ? record.assessmentId : id, assignment, template, project, onChange: () => redrawing(async () => {}) });
    if (!panel) return null;
    const none = confirm && current.readiness?.open.some((point) => point.key === "repository") ? h("p", {}, button({ label: t("exam.planned.noRepository"), class: "sl-exam-planned-no-repository", action: () => confirmed({ noRepository: true }) })) : null;
    return h("div", { "data-planned-field": "repository" }, panel, none);
  };

  const draw = () => {
    const page = isTest ? { label: t("exam.planned.openTest"), href: `/exam/tests/${id}` } : kind === "project" ? { label: t("exam.planned.openProject"), href: `/exam/projects/${id}` } : { label: t("exam.planned.openGradebook"), href: gradebookHref() };
    content.replaceChildren(
      ...[
        nameField(),
        ...whenPart(),
        ...(kind === "onlinetest" ? [questionsPart()] : handoutPart()),
        kind === "onlinetest" ? null : variablesPart(),
        repositoryPart(),
        h("p", { "data-planned-field": "groups" }, linkButton({ ...page, class: "sl-exam-planned-page" })),
      ].filter(Boolean)
    );
    drawPoints();
  };

  const askRemove = () => {
    const ask = openDialog({
      title: t("exam.planned.removeTitle"),
      class: "sl-exam-planned-remove-dialog",
      body: h("p", {}, t("exam.planned.removeQuestionAsk", { name: record.name })),
      actions: [
        button({ label: t("exam.planned.removeConfirm"), kind: "danger", class: "sl-exam-planned-remove-confirm", action: () => (ask.close(), dialog.close(), remove()) }),
        button({ label: t("exam.common.cancel"), action: () => ask.close() }),
      ],
    });
  };
  const dialog = openDialog({
    title: record.name,
    class: "sl-exam-planned-dialog",
    body: [h("p", { class: "sl-exam-quiet sl-exam-planned-scope" }, `${plannedKindName(kind)} · ${t("exam.planned.thisClass", { class: String(course.className ?? "").toUpperCase() })}`), points.holder, settle, content, line],
    actions: [saveStatus(), remove && work.removable ? button({ label: t("exam.planned.notInClass"), class: "sl-exam-planned-skip", action: askRemove }) : null, button({ label: t("exam.planned.close"), class: "sl-exam-planned-close", action: () => dialog.close() })],
    onClose,
  });
  draw();
  return dialog;
}

/**
 * The dialog that adds an online test to a curriculum's block: its title and
 * its units, the block's presentations' proposed. `add(body)` stores it.
 */
export function openNewOnlineTest({ curriculumId, blockId, title: block, add }) {
  const title = h("input", { type: "text", maxlength: "200", name: "title", required: true });
  let categoryIds = [];
  const line = messageLine();
  const form = h(
    "form",
    {
      id: "sl-exam-planned-new-form",
      onSubmit: (event) => {
        event.preventDefault();
        act(submit, line, async () => {
          await add({ kind: "onlinetest", title: title.value.trim(), categoryIds });
          dialog.close();
        });
      },
    },
    formField({ label: t("exam.planned.title"), field: title }),
    unitsField({
      curriculumId,
      chosen: [],
      blockId,
      save: async (ids) => {
        categoryIds = ids;
      },
    }),
    line
  );
  const submit = button({ label: t("exam.planned.addOnlineTest"), kind: "primary", type: "submit", form: "sl-exam-planned-new-form", class: "sl-exam-planned-add" });
  const dialog = openDialog({
    title: t("exam.planned.newOnlineTest", { title: block }),
    class: "sl-exam-planned-dialog",
    body: form,
    actions: [submit, button({ label: t("exam.common.cancel"), action: () => dialog.close() })],
  });
  title.focus();
  return dialog;
}
