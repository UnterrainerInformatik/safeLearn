/**
 * The line chooser of a curriculum's pages (`curriculum-lines`,
 * curriculum-lines design 8): which line (German Vorlage) the page shows,
 * the curriculum's other lines, and what is done with a line - a new one, a
 * copy, its name and owners, the default line, deleting it.
 *
 * A page shows the competences, what the blocks cover and the ticks of one
 * line. Which one is kept in the page's address (`?line=`) and sent with
 * every request (`setApiLine`), so a write changes the line the page shows.
 * Opened from a course (`?course=` of the bar) the page shows the line that
 * course's class follows, or the class's own copy.
 *
 * Where the curriculum holds more than one regulation (`regulations`) the
 * chooser names the one shown and offers the others, and its lines are those
 * of that regulation. A line in the address fixes the regulation; one without
 * a line is named by `?regulation=`. A line is created in the regulation
 * shown, and one of another regulation can be copied into it.
 *
 * `view` is the page's element: it holds `data` (`line`, `lines`,
 * `defaultLineId`, `regulation`, `regulations`, `otherLines`, `id`, `name`), says with `frame` whether the session acts
 * as an admin, and draws itself anew with `reload()`.
 */

import { announce, button, clearRefusals, examApi, focusField, format, h, menu, openDialog, refusal, refusalNotice, setApiLine, setApiRegulation, t } from "./frame.js";
import { proposedYear, rangeName, rangeShort, startDialog } from "./regulations.js";

/** The query a curriculum's page reads itself with: the line its address names, else the regulation, else the course the bar chose. */
export function lineQuery() {
  const query = new URLSearchParams(location.search);
  const line = query.get("line");
  if (/^[1-9]\d*$/.test(line ?? "")) return { line };
  const regulation = query.get("regulation");
  if (/^[1-9]\d*$/.test(regulation ?? "")) return { regulation };
  // The address names the course before the bar is drawn; the bar names the one it chose from what it remembers.
  const course = /^[1-9]\d*$/.test(query.get("course") ?? "") ? query.get("course") : document.querySelector(".sl-exam-bar")?.dataset.course;
  return course ? { course } : {};
}

/** Takes the line an answer shows as the page's, without one the regulation: every request names it from now on. */
export function keepLine(data) {
  if (!data || !("line" in data)) return;
  setApiLine(data.line?.id ?? null);
  setApiRegulation(data.line || (data.regulations ?? []).length < 2 ? null : data.regulation.id);
  // The regulation an address names stands there only until a line of it is shown.
  if (data.line && new URLSearchParams(location.search).has("regulation")) remember(data.line.id);
}

/** Writes the line shown, or the regulation of none, into the page's address, so a link opens the same. */
function remember(lineId, regulationId = null) {
  const query = new URLSearchParams(location.search);
  if (lineId === null) query.delete("line");
  else query.set("line", String(lineId));
  if (regulationId === null) query.delete("regulation");
  else query.set("regulation", String(regulationId));
  const text = query.toString();
  history.replaceState(history.state, "", `${location.pathname}${text ? `?${text}` : ""}`);
}

/** Shows line `lineId` on the page of `view`. */
export function showLine(view, lineId) {
  setApiLine(lineId);
  setApiRegulation(null);
  remember(lineId);
  return view.reload();
}

/** Shows regulation `regulationId` on the page of `view`: its default line, else its first, else its legal competences without a line. */
function showRegulation(view, regulationId) {
  setApiLine(null);
  setApiRegulation(regulationId);
  remember(null, regulationId);
  return view.reload();
}

/** A line's owners by name, or that it has none. */
export const ownerNames = (line) => (line.owners.length > 0 ? line.owners.map((owner) => owner.name).join(", ") : t("exam.lines.noOwners"));

/** How a line is named where it stands alone: its name, or for a class's copy that the class is planned for itself. */
export const lineTitle = (line) => (line.own ? t("exam.lines.ownOf", { name: (line.className ?? "").toUpperCase() }) : line.name);

/** Who changes the line shown, for a session that does not; null for one that does and for a curriculum without a line. */
export function lineNote(data) {
  const { line } = data;
  if (!line || line.may !== false) return null;
  if (line.own) return t("exam.lines.classChanges", { name: (line.className ?? "").toUpperCase() });
  return line.owners.length > 0 ? t("exam.lines.ownersChange", { name: line.name, owners: ownerNames(line) }) : t("exam.lines.adminChanges", { name: line.name });
}

/** A dialog with one name field; `send(name)` resolves when stored and rejects with the refusal. */
function nameDialog({ title, label, value = "", confirm, send, extra = null }) {
  const name = h("input", { type: "text", maxlength: "80", value, class: "sl-exam-line-name", "data-focus": "line-name", "aria-label": label });
  const message = h("p", { class: "sl-exam-message", role: "alert", hidden: true });
  const run = async () => {
    if (name.value.trim() === "") return focusField(name);
    message.hidden = true;
    try {
      await send(name.value);
      dialog.close();
    } catch (error) {
      message.textContent = refusal(error);
      message.hidden = false;
      focusField(name);
    }
    return null;
  };
  const dialog = openDialog({
    title,
    class: "sl-exam-line-dialog",
    body: h("form", { class: "sl-exam-line-form", onSubmit: (event) => (event.preventDefault(), run()) }, h("label", {}, label, " ", name), extra, message),
    actions: [button({ label: confirm, kind: "primary", "data-focus": "line-confirm", action: run }), button({ label: t("exam.common.cancel"), action: () => dialog.close() })],
  });
  focusField(name);
  name.select();
  return dialog;
}

/**
 * The chooser as a tool of the page's band: the line shown with its owners,
 * the other lines, and the menu of what is done with a line.
 */
export function lineChooser(view) {
  const { data } = view;
  const { line, lines = [], regulation = null, regulations = [], otherLines = [] } = data;
  const several = regulations.length > 1;
  const create = (copyOf = null) =>
    nameDialog({
      title: copyOf ? t("exam.lines.copyTitle", { name: copyOf.name }) : t("exam.lines.newTitle", { curriculum: data.name }),
      label: t("exam.lines.name"),
      confirm: copyOf ? t("exam.lines.copyConfirm") : t("exam.lines.newConfirm"),
      extra: [
        h("p", { class: "sl-exam-quiet" }, copyOf ? t("exam.lines.copyHint", { name: copyOf.name }) : t("exam.lines.newHint")),
        several ? h("p", { class: "sl-exam-quiet", "data-line-regulation": String(regulation.id) }, t("exam.regulations.lineBelongs", { range: rangeName(regulation) })) : null,
      ],
      send: async (name) => {
        const made = await examApi(`/curricula/${data.id}/lines`, { method: "POST", body: { name, ...(copyOf ? { copyOf: copyOf.id } : {}), ...(several ? { regulationId: regulation.id } : {}) } });
        clearRefusals();
        const loose = made.unlinked ?? [];
        announce([t("exam.lines.created", { name: made.name }), loose.length > 0 ? t("exam.regulations.unlinked", { names: loose.map((each) => each.name).join(", ") }) : null].filter(Boolean).join(" "));
        await showLine(view, made.id);
      },
    });
  // A line of another regulation, chosen first, then copied into the one shown.
  const copyOther = () => {
    const pick = h(
      "select",
      { class: "sl-exam-board-select", "data-focus": "other-line" },
      regulations.filter((each) => otherLines.some((other) => other.regulationId === each.id)).map((each) => h("optgroup", { label: rangeName(each) }, otherLines.filter((other) => other.regulationId === each.id).map((other) => h("option", { value: String(other.id) }, other.name))))
    );
    const go = () => {
      const chosen = otherLines.find((other) => other.id === Number(pick.value));
      dialog.close();
      create(chosen);
    };
    const dialog = openDialog({
      title: t("exam.regulations.copyOtherTitle"),
      class: "sl-exam-line-dialog",
      body: h("form", { class: "sl-exam-line-form", onSubmit: (event) => (event.preventDefault(), go()) }, h("label", {}, t("exam.lines.line"), " ", pick), h("p", { class: "sl-exam-quiet" }, t("exam.regulations.copyOtherHint"))),
      actions: [button({ label: t("exam.regulations.next"), kind: "primary", "data-focus": "other-line-next", action: go }), button({ label: t("exam.common.cancel"), action: () => dialog.close() })],
    });
    pick.focus();
  };
  // The regulation shown, by the starting years it holds for; named only where there is more than one.
  const regulationPick = several
    ? h(
        "div",
        { class: "sl-exam-board-tool sl-exam-regulation-tool" },
        h(
          "label",
          { class: "sl-exam-line-pick" },
          h("span", { class: "sl-exam-board-tool-name" }, t("exam.regulations.startedLabel")),
          h("select", { class: "sl-exam-board-select", "data-focus": "regulation", onChange: (event) => showRegulation(view, Number(event.target.value)) }, regulations.map((each) => h("option", { value: String(each.id), selected: each.id === regulation.id }, rangeShort(each))))
        )
      )
    : null;
  if (!line) {
    // A curriculum without a line shows the legal competences and the blocks, and leads to its first line.
    return [
      regulationPick,
      h(
        "div",
        { class: "sl-exam-board-tool sl-exam-line-tool", role: "group", "aria-label": t("exam.lines.line") },
        h("span", { class: "sl-exam-board-tool-name" }, t("exam.lines.line")),
        h("span", { class: "sl-exam-line-none" }, several ? t("exam.regulations.noLineYet") : t("exam.lines.none")),
        button({ label: t("exam.lines.newFirst"), "data-focus": "line-new", "aria-haspopup": "dialog", action: () => create() }),
        otherLines.length > 0 ? button({ label: t("exam.regulations.copyOther"), "data-focus": "line-copy-other", "aria-haspopup": "dialog", action: copyOther }) : null
      ),
    ];
  }
  const select = h(
    "select",
    { class: "sl-exam-board-select sl-exam-line-select", "data-focus": "line", onChange: (event) => showLine(view, Number(event.target.value)) },
    line.own ? h("option", { value: String(line.id), selected: true }, lineTitle(line)) : null,
    lines.map((each) => h("option", { value: String(each.id), selected: each.id === line.id }, each.default ? t("exam.lines.optionDefault", { name: each.name }) : each.name))
  );
  const rename = () => {
    const owners = h("input", { type: "text", class: "sl-exam-line-owners", "data-focus": "line-owners", value: line.owners.map((owner) => owner.username).join(", "), "aria-label": t("exam.lines.owners") });
    nameDialog({
      title: t("exam.lines.editTitle", { name: line.name }),
      label: t("exam.lines.name"),
      value: line.name,
      confirm: t("exam.lines.save"),
      extra: [h("label", {}, t("exam.lines.owners"), " ", owners), h("p", { class: "sl-exam-quiet" }, t("exam.lines.ownersHint"))],
      send: async (name) => {
        const list = owners.value.split(/[,;\s]+/).map((each) => each.trim()).filter(Boolean);
        await examApi(`/lines/${line.id}`, { method: "PATCH", body: { name, owners: list } });
        clearRefusals();
        announce(t("exam.lines.saved", { name: name.trim() }));
        await view.reload();
      },
    });
  };
  const makeDefault = async () => {
    try {
      await examApi(`/curricula/${data.id}/default-line`, { method: "PUT", body: { lineId: line.id } });
      clearRefusals();
      announce(t("exam.lines.defaultSet", { name: line.name }));
      await view.reload();
    } catch (error) {
      refusalNotice(refusal(error));
    }
  };
  const remove = {
    describe: () => ({ title: t("exam.lines.deleteTitle", { name: line.name }), losses: [t("exam.lines.deleteLoss1"), t("exam.lines.deleteLoss2")], confirm: t("exam.lines.deleteConfirm") }),
    action: () => examApi(`/lines/${line.id}`, { method: "DELETE" }),
    done: () => {
      announce(t("exam.lines.deleted", { name: line.name }));
      showLine(view, null);
    },
  };
  const own = !line.own;
  const items = [
    { key: "new", label: t("exam.lines.new"), action: () => create() },
    own ? { key: "copy", label: t("exam.lines.copy", { name: line.name }), action: () => create(line) } : null,
    otherLines.length > 0 ? { key: "copy-other", label: t("exam.regulations.copyOther"), action: copyOther } : null,
    own && line.may ? { key: "edit", label: t("exam.lines.edit"), action: rename } : null,
    own && view.frame && !line.default ? { key: "default", label: t("exam.lines.makeDefault"), action: makeDefault } : null,
    // The default line and a line a class follows cannot go: the refusal names the classes.
    own && line.may && !line.default ? { key: "delete", label: t("exam.lines.delete"), danger: remove } : null,
    // A regulation for this curriculum alone; for a whole programme it is started on the page Regulations.
    view.frame && view.startsRegulations
      ? {
          key: "regulation",
          label: t("exam.regulations.start"),
          action: () =>
            startDialog({
              subjects: [{ curriculumId: data.id, name: data.name }],
              year: proposedYear(regulations.map((each) => each.from)),
              done: (answer) => showRegulation(view, answer.created.regulations[0].id),
            }),
        }
      : null,
  ].filter(Boolean);
  const told = line.own
    ? line.copiedFrom?.name
      ? t("exam.lines.ownSince", { date: line.cutAt ? format.date(line.cutAt) : "", line: line.copiedFrom.name })
      : t("exam.lines.ownSinceNoLine", { date: line.cutAt ? format.date(line.cutAt) : "" })
    : `${ownerNames(line)}${line.default ? ` · ${t("exam.lines.default")}` : ""}`;
  return [
    regulationPick,
    h(
      "div",
      { class: "sl-exam-board-tool sl-exam-line-tool", role: "group", "aria-label": t("exam.lines.line") },
      h("label", { class: "sl-exam-line-pick" }, h("span", { class: "sl-exam-board-tool-name" }, t("exam.lines.line")), select),
      h("span", { class: "sl-exam-line-owners-told", "data-line-owners": "" }, told),
      menu({ label: t("exam.lines.menu"), items, class: "sl-exam-line-menu" })
    ),
  ];
}
