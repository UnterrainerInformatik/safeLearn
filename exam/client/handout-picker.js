/**
 * The dialog a teacher chooses an offline test's handout in (`exam-handout`,
 * exam-offline-sittings design D5): the tree of the corpus's Markdown files,
 * with a search field above it that narrows the tree to the files whose name
 * contains the typed text, in any letter case, and the folders that lead to
 * them. A file the course's class can read already is marked, and choosing it
 * asks once more with that warning - it is not refused.
 *
 * The list comes from the module's API as it stands; the tree and the search
 * are built here.
 *
 * `pickPages` is the same tree for a curriculum and a lesson plan
 * (curriculum-and-lesson-plan design D7): several pages are ticked and come
 * back in the tree's order, and being readable by a class is no warning there.
 * There a folder is ticked as a whole, and so is everything a search shows
 * (planning-page-insights D11).
 *
 * Both show each file's kind as a coloured tag before its label, and open the
 * tree at the folder last chosen from in any picker of this browser, else at
 * `TOPICS` when the corpus has it (`corpus-picker`, picker-kind-tags D3, D4).
 */

import { button, examApi, h, openDialog, t } from "./frame.js";
import { kindBadge } from "./kind-badge.js";

/** Where the folder last chosen from is remembered, for every picker of this browser. */
const folderKey = "safelearn.picker.folder";

function rememberedFolder() {
  try {
    return window.localStorage.getItem(folderKey);
  } catch {
    return null;
  }
}

/** Remembers `folder`; a browser that refuses (private mode, quota) simply remembers nothing. */
function rememberFolder(folder) {
  try {
    window.localStorage.setItem(folderKey, folder);
  } catch {
    // Nothing remembered; the next picker opens at TOPICS or closed.
  }
}

/**
 * The folders a picker over `files` opens with: every folder down to the one
 * remembered while some file still lies in it, else `TOPICS` at the top when
 * the corpus has it, else none.
 */
function openPathsFor(files) {
  const exists = (path) => files.some((file) => file.folder === path || file.folder.startsWith(`${path}/`));
  const remembered = rememberedFolder();
  const target = remembered !== null && (remembered === "" || exists(remembered)) ? remembered : exists("TOPICS") ? "TOPICS" : "";
  const open = new Set();
  const parts = target === "" ? [] : target.split("/");
  for (let index = 1; index <= parts.length; index += 1) open.add(parts.slice(0, index).join("/"));
  return open;
}

/** A file's row content: its kind's tag and its label (the name without `.md` and the kind's suffix). */
function fileLabel(file) {
  const label = h("span", { class: "sl-exam-picker-label" }, file.label ?? file.name);
  const badge = kindBadge(file.materialKind);
  return badge ? [badge, label] : [label];
}

/**
 * The tree of `node` under the folder path `prefix`: a folder is open while a
 * search is typed (`all`) or when `openPaths` holds its path. `folderBox(name,
 * node)` answers what stands before a folder, beside its `details` and not in
 * its `summary`, where a click could also open it.
 */
function branchOf(node, { fileItem, openPaths, all, folderBox = null, prefix = "" }) {
  return h(
    "ul",
    { role: "group" },
    [...node.folders.entries()]
      .sort(([a], [b]) => byName(a, b))
      .map(([name, child]) => {
        const path = prefix === "" ? name : `${prefix}/${name}`;
        return h("li", { role: "treeitem", class: "sl-exam-picker-folder" }, folderBox?.(name, child) ?? null, h("details", { open: all || openPaths.has(path) }, h("summary", {}, name), branchOf(child, { fileItem, openPaths, all, folderBox, prefix: path })));
      }),
    [...node.files].sort((a, b) => byName(a.name, b.name)).map(fileItem)
  );
}

/** The files as a tree of folders: `{ folders: Map<name, node>, files: [] }`. */
function treeOf(files) {
  const root = { folders: new Map(), files: [] };
  for (const file of files) {
    let node = root;
    for (const part of file.folder === "" ? [] : file.folder.split("/")) {
      if (!node.folders.has(part)) node.folders.set(part, { folders: new Map(), files: [] });
      node = node.folders.get(part);
    }
    node.files.push(file);
  }
  return root;
}

/** Every file below `node`, its subfolders' included. */
const filesBelow = (node) => [...node.files, ...[...node.folders.values()].flatMap(filesBelow)];

const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" });

/**
 * Opens the picker for the course `courseId`. Resolves to the chosen file's
 * path, or null when the dialog is closed without a choice. `warnReadable`
 * false drops the warning for a page the class can read already - a course's
 * info page is meant to be read (`lesson-plan`). With `detail` it resolves to
 * `{ path, title }` instead of the path: `title` is the page's name without
 * position and kind, what a name that follows the handout takes. Without a
 * course (null) it lists the whole corpus; `kinds` keeps the pages of these
 * kinds only, `first` those of one until the others are asked for
 * (assessments-from-planning D6).
 */
export function pickHandout(courseId, { warnReadable = true, title = t("exam.handouts.pickerTitle"), detail = false, kinds = null, first = null } = {}) {
  return new Promise((resolve) => {
    let chosen = null;
    const search = h("input", { type: "search", class: "sl-exam-picker-search", placeholder: t("exam.handouts.searchPlaceholder"), "aria-label": t("exam.handouts.searchLabel") });
    const tree = h("div", { class: "sl-exam-picker-tree", role: "tree" }, h("p", { class: "sl-exam-quiet" }, t("app.embed.loading")));
    const warning = h("p", { class: "sl-exam-message sl-exam-picker-warning", role: "status" });
    let pending = null;
    const choose = (file) => {
      // A file the class can read already is set only on a second click, after the warning.
      if (warnReadable && file.classReadable && pending !== file.path) {
        pending = file.path;
        warning.textContent = t("exam.handouts.classReadable", { path: file.path });
        return;
      }
      chosen = detail ? { path: file.path, title: file.title ?? null } : file.path;
      rememberFolder(file.folder);
      dialog.close();
    };
    const fileItem = (file) =>
      h(
        "li",
        { role: "treeitem", class: "sl-exam-picker-file" },
        h(
          "button",
          { type: "button", class: "sl-exam-picker-choose", "data-path": file.path, "data-class-readable": file.classReadable ? "1" : null, onClick: () => choose(file) },
          fileLabel(file)
        ),
        file.classReadable && warnReadable ? h("span", { class: "sl-exam-picker-readable", title: t("exam.handouts.classReadableShort") }, ` ${t("exam.handouts.classReadableShort")}`) : null
      );
    let files = [];
    let openPaths = new Set();
    const others = first === null ? null : h("input", { type: "checkbox", class: "sl-exam-picker-others" });
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const offered = first === null || others.checked ? files : files.filter((file) => file.materialKind === first);
      const shown = query === "" ? offered : offered.filter((file) => file.name.toLowerCase().includes(query));
      tree.replaceChildren(shown.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.handouts.noMatch")) : branchOf(treeOf(shown), { fileItem, openPaths, all: query !== "" }));
    };
    search.addEventListener("input", draw);
    others?.addEventListener("change", draw);
    const dialog = openDialog({
      title,
      class: "sl-exam-picker",
      body: [search, others ? h("p", {}, h("label", {}, others, " ", t("exam.planned.otherKinds"))) : null, warning, tree],
      actions: button({ label: t("exam.common.cancel"), class: "sl-exam-dialog-cancel", action: () => dialog.close() }),
      onClose: () => resolve(chosen),
    });
    search.focus();
    examApi(courseId === null ? "/corpus-files" : `/courses/${courseId}/handout-files`).then(
      (answer) => {
        files = kinds === null ? answer.files : answer.files.filter((file) => kinds.includes(file.materialKind));
        openPaths = openPathsFor(files);
        draw();
      },
      (error) => {
        tree.replaceChildren(h("p", { class: "sl-exam-message" }, error.message));
      }
    );
  });
}

/** The files in the order the tree shows them: a folder's folders first, then its files, each by name. */
function treeOrder(files) {
  const order = [];
  const walk = (node) => {
    for (const [, child] of [...node.folders.entries()].sort(([a], [b]) => byName(a, b))) walk(child);
    for (const file of [...node.files].sort((a, b) => byName(a.name, b.name))) order.push(file.path);
  };
  walk(treeOf(files));
  return order;
}

/**
 * Opens the picker to tick several pages: the list of `/corpus-files`, or of
 * the course `courseId`'s when given. Resolves to the ticked paths in the
 * tree's order, an empty list when the dialog is closed without adding.
 * `inUse`, a map from path to the titles of the blocks that hold it, comes
 * from the curriculum's page: such a page says so and is ticked only by
 * itself, never with its folder or a search.
 */
export function pickPages({ courseId = null, inUse = new Map() } = {}) {
  return new Promise((resolve) => {
    const ticked = new Set();
    // The folders' check boxes of the tree as drawn, each with the paths it ticks.
    let boxes = [];
    let answer = [];
    let order = [];
    const search = h("input", { type: "search", class: "sl-exam-picker-search", placeholder: t("exam.handouts.searchPlaceholder"), "aria-label": t("exam.handouts.searchLabel") });
    const tree = h("div", { class: "sl-exam-picker-tree", role: "tree", "aria-multiselectable": "true" }, h("p", { class: "sl-exam-quiet" }, t("app.embed.loading")));
    const add = button({
      label: t("exam.curriculum.pickerAdd", { count: 0 }),
      kind: "primary",
      class: "sl-exam-picker-add",
      disabled: true,
      action: () => {
        answer = order.filter((path) => ticked.has(path));
        // The folder of the last page added, in the tree's order.
        const last = files.find((file) => file.path === answer[answer.length - 1]);
        if (last) rememberFolder(last.folder);
        dialog.close();
      },
    });
    const told = h("p", { class: "sl-exam-picker-count" });
    const leftOut = h("p", { class: "sl-exam-quiet sl-exam-picker-left-out", role: "status" });
    const all = button({ label: "", class: "sl-exam-picker-all", hidden: true, action: () => {
      tickAll(shown, true);
      search.focus();
    } });
    const tickable = (list) => list.filter((file) => !inUse.has(file.path)).map((file) => file.path);
    /** What follows from the ticks: the counts, each folder's state and the offer of a search - the tree itself stays as it is. */
    const count = () => {
      add.textContent = t("exam.curriculum.pickerAdd", { count: ticked.size });
      add.disabled = ticked.size === 0;
      told.textContent = t("exam.curriculum.pickerTicked", { count: ticked.size });
      for (const { box, paths } of boxes) {
        const on = paths.filter((path) => ticked.has(path)).length;
        box.checked = paths.length > 0 && on === paths.length;
        box.indeterminate = on > 0 && on < paths.length;
      }
      const offered = search.value.trim() === "" ? [] : tickable(shown);
      all.hidden = offered.every((path) => ticked.has(path));
      all.textContent = t("exam.curriculum.pickerAll", { count: offered.length });
    };
    /** Ticks or unticks every page of `list` the curriculum does not hold, and says how many it left out. */
    const tickAll = (list, on) => {
      const paths = new Set(tickable(list));
      for (const path of paths) {
        if (on) ticked.add(path);
        else ticked.delete(path);
      }
      for (const input of tree.querySelectorAll("input[data-path]")) {
        if (!paths.has(input.dataset.path)) continue;
        input.checked = on;
        input.closest("li").setAttribute("aria-selected", on ? "true" : "false");
      }
      const left = list.length - paths.size;
      leftOut.textContent = on && left > 0 ? t("exam.curriculum.pickerLeftOut", { count: left }) : "";
      count();
    };
    const folderBox = (name, node) => {
      const below = filesBelow(node);
      const paths = tickable(below);
      const label = t("exam.curriculum.pickerFolder", { name });
      const box = h("input", { type: "checkbox", "aria-label": label, title: label, disabled: paths.length === 0, onChange: () => tickAll(below, box.checked) });
      boxes.push({ box, paths });
      return h("label", { class: "sl-exam-picker-folder-tick" }, box);
    };
    const fileItem = (file) =>
      h(
        "li",
        { role: "treeitem", class: "sl-exam-picker-file", "aria-selected": ticked.has(file.path) ? "true" : "false" },
        h(
          "label",
          { class: "sl-exam-picker-tick" },
          h("input", {
            type: "checkbox",
            "data-path": file.path,
            checked: ticked.has(file.path),
            onChange: (event) => {
              if (event.target.checked) ticked.add(file.path);
              else ticked.delete(file.path);
              event.target.closest("li").setAttribute("aria-selected", event.target.checked ? "true" : "false");
              leftOut.textContent = "";
              count();
            },
          }),
          fileLabel(file),
          inUse.has(file.path) ? h("span", { class: "sl-exam-picker-in-use" }, " ", t("exam.curriculum.pickerInUse", { blocks: inUse.get(file.path).join(", ") })) : null
        )
      );
    let files = [];
    let shown = [];
    let openPaths = new Set();
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      shown = query === "" ? files : files.filter((file) => file.name.toLowerCase().includes(query));
      boxes = [];
      leftOut.textContent = "";
      tree.replaceChildren(shown.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.handouts.noMatch")) : branchOf(treeOf(shown), { fileItem, openPaths, all: query !== "", folderBox }));
      count();
    };
    search.addEventListener("input", draw);
    const dialog = openDialog({
      title: t("exam.curriculum.pickerTitle"),
      class: "sl-exam-picker sl-exam-picker-multiple",
      body: [search, h("div", { class: "sl-exam-picker-ticks" }, told, all), leftOut, tree],
      actions: [button({ label: t("exam.common.cancel"), class: "sl-exam-dialog-cancel", action: () => dialog.close() }), add],
      onClose: () => resolve(answer),
    });
    search.focus();
    examApi(courseId === null ? "/corpus-files" : `/courses/${courseId}/handout-files`).then(
      (list) => {
        files = list.files;
        order = treeOrder(files);
        openPaths = openPathsFor(files);
        draw();
      },
      (error) => {
        tree.replaceChildren(h("p", { class: "sl-exam-message" }, error.message));
      }
    );
  });
}
