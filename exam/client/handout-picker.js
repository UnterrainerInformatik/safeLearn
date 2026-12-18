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
 */

import { button, examApi, h, openDialog, t } from "./frame.js";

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

const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: "base" });

/**
 * Opens the picker for the course `courseId`. Resolves to the chosen file's
 * path, or null when the dialog is closed without a choice. `warnReadable`
 * false drops the warning for a page the class can read already - a course's
 * info page is meant to be read (`lesson-plan`).
 */
export function pickHandout(courseId, { warnReadable = true, title = t("exam.handouts.pickerTitle") } = {}) {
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
      chosen = file.path;
      dialog.close();
    };
    const fileItem = (file) =>
      h(
        "li",
        { role: "treeitem", class: "sl-exam-picker-file" },
        h(
          "button",
          { type: "button", class: "sl-exam-picker-choose", "data-path": file.path, "data-class-readable": file.classReadable ? "1" : null, onClick: () => choose(file) },
          file.name
        ),
        file.classReadable && warnReadable ? h("span", { class: "sl-exam-picker-readable", title: t("exam.handouts.classReadableShort") }, ` ${t("exam.handouts.classReadableShort")}`) : null
      );
    const folderItem = (name, node, open) =>
      h("li", { role: "treeitem", class: "sl-exam-picker-folder" }, h("details", { open }, h("summary", {}, name), branch(node, open)));
    const branch = (node, open) =>
      h(
        "ul",
        { role: "group" },
        [...node.folders.entries()].sort(([a], [b]) => byName(a, b)).map(([name, child]) => folderItem(name, child, open)),
        [...node.files].sort((a, b) => byName(a.name, b.name)).map(fileItem)
      );
    let files = [];
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const shown = query === "" ? files : files.filter((file) => file.name.toLowerCase().includes(query));
      tree.replaceChildren(shown.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.handouts.noMatch")) : branch(treeOf(shown), query !== ""));
    };
    search.addEventListener("input", draw);
    const dialog = openDialog({
      title,
      class: "sl-exam-picker",
      body: [search, warning, tree],
      actions: button({ label: t("exam.common.cancel"), class: "sl-exam-dialog-cancel", action: () => dialog.close() }),
      onClose: () => resolve(chosen),
    });
    search.focus();
    examApi(`/courses/${courseId}/handout-files`).then(
      (answer) => {
        files = answer.files;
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
 */
export function pickPages({ courseId = null } = {}) {
  return new Promise((resolve) => {
    const ticked = new Set();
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
        dialog.close();
      },
    });
    const count = () => {
      add.textContent = t("exam.curriculum.pickerAdd", { count: ticked.size });
      add.disabled = ticked.size === 0;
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
              count();
            },
          }),
          " ",
          file.name
        )
      );
    const folderItem = (name, node, open) =>
      h("li", { role: "treeitem", class: "sl-exam-picker-folder" }, h("details", { open }, h("summary", {}, name), branch(node, open)));
    const branch = (node, open) =>
      h(
        "ul",
        { role: "group" },
        [...node.folders.entries()].sort(([a], [b]) => byName(a, b)).map(([name, child]) => folderItem(name, child, open)),
        [...node.files].sort((a, b) => byName(a.name, b.name)).map(fileItem)
      );
    let files = [];
    const draw = () => {
      const query = search.value.trim().toLowerCase();
      const shown = query === "" ? files : files.filter((file) => file.name.toLowerCase().includes(query));
      tree.replaceChildren(shown.length === 0 ? h("p", { class: "sl-exam-quiet" }, t("exam.handouts.noMatch")) : branch(treeOf(shown), query !== ""));
    };
    search.addEventListener("input", draw);
    const dialog = openDialog({
      title: t("exam.curriculum.pickerTitle"),
      class: "sl-exam-picker sl-exam-picker-multiple",
      body: [search, tree],
      actions: [button({ label: t("exam.common.cancel"), class: "sl-exam-dialog-cancel", action: () => dialog.close() }), add],
      onClose: () => resolve(answer),
    });
    search.focus();
    examApi(courseId === null ? "/corpus-files" : `/courses/${courseId}/handout-files`).then(
      (list) => {
        files = list.files;
        order = treeOrder(files);
        draw();
      },
      (error) => {
        tree.replaceChildren(h("p", { class: "sl-exam-message" }, error.message));
      }
    );
  });
}
