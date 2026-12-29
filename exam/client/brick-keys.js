/**
 * One keyboard model for the bricks of the planning pages
 * (planning-ui-foundations D7, D8), shared by the curriculum, the lesson plan
 * and the lesson log:
 *
 * - a brick is one stop of the Tab key, its grip, menu, remove button, links
 *   and fields never are (`settleBricks`); a grid makes only the chosen
 *   lesson's bricks stops;
 * - on the brick the left and right arrow keys move the focus through the
 *   brick and its controls in their order, Enter or F2 puts it into the first
 *   field, and Escape in a control puts it back on the brick; inside a field
 *   the arrow keys keep moving the cursor;
 * - Alt with an arrow key on the brick does what it does on its grip: the
 *   event is handed to the grip, marked with the brick (`fromBrick`), so the
 *   page keeps the focus on the brick after the move;
 * - up and down on a brick are the page's (`vertical`).
 *
 * The pointer reaches every control as before.
 *
 * A text that is changed only now and then - a lesson's text entry, a
 * curriculum's text item and block title, a page's heading - is shown as
 * text and turned into a field when it is worked on (`quietText`,
 * planning-quiet-editing D1).
 */

import { announce, button, h, keepUnsent, refusal, t, unsentField } from "./frame.js";

/** Whether the pointer is pressed: a field left by a press stores once the click it makes is handled. */
let pressed = false;
document.addEventListener("pointerdown", () => (pressed = true), true);
document.addEventListener("pointerup", () => setTimeout(() => (pressed = false)), true);

/**
 * The field for a new note of a week or a new text of a lesson
 * (planning-ui-foundations D6): what is typed is stored on Enter and when the
 * focus leaves the field, through `store(text, focusKey, clear)`, never twice
 * at once and never only whitespace; Escape empties it. Enter keeps the
 * field's own focus key; leaving passes the key of where the focus went, and
 * a press waits for its click, so a click on another lesson chooses it before
 * the page is drawn anew. `clear()` empties the field once the store is done,
 * before the redraw; a refusal leaves the text. Until stored, the field
 * counts as not saved (`unsentField`).
 */
export function storeOnLeave(form, field, store) {
  unsentField(field);
  let running = false;
  const clear = () => {
    field.value = "";
    field.countUnsent();
  };
  const run = async (focusKey) => {
    if (running || field.value.trim() === "") return;
    running = true;
    try {
      await store(field.value, focusKey, clear);
    } finally {
      running = false;
    }
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    run(field.dataset.focus);
  });
  field.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || field.value === "") return;
    event.preventDefault();
    event.stopPropagation();
    clear();
  });
  field.addEventListener("focusout", (event) => {
    // Taken away by a redraw that puts it back with its text (keepUnsent), not left.
    if (field.value.trim() === "" || keepUnsent.drawing) return;
    const to = event.relatedTarget instanceof Element ? event.relatedTarget.closest("[data-focus]")?.dataset.focus ?? null : null;
    const later = () => setTimeout(() => run(to));
    if (!pressed) return later();
    const clicked = () => {
      clearTimeout(timer);
      window.removeEventListener("click", clicked, true);
      later();
    };
    // A press that makes no click (a drag, a scroll bar) stores all the same.
    const timer = setTimeout(clicked, 1500);
    window.addEventListener("click", clicked, true);
    return null;
  });
  return form;
}

/** What a brick is, for the keys: an entry, an item or a divider of a list - never a button drawn as a brick. */
export const BRICKS = "li.sl-exam-brick, li.sl-exam-item";

const CONTROLS = "a[href], button, input, select, textarea, [contenteditable]";

/** The controls of `brick` in their order: none of an open popover, of its competences' boxes - a stop of their own (curriculum-competences D6) -, of a brick inside it, or disabled. */
export function brickControls(brick) {
  return [...brick.querySelectorAll(CONTROLS)].filter((control) => !control.disabled && !control.closest(".sl-exam-popover, .sl-exam-ticks") && control.closest(BRICKS) === brick);
}

/**
 * Sets the stops of the Tab key for the bricks under `container`: a brick is
 * one when `stop(brick)` says so, its controls never.
 */
export function settleBricks(container, stop = () => true) {
  for (const brick of container.querySelectorAll(BRICKS)) {
    brick.tabIndex = stop(brick) ? 0 : -1;
    for (const control of brickControls(brick)) control.tabIndex = -1;
  }
}

/** Whether `element` takes the arrow keys for its own cursor. */
const ownsArrows = (element) => element.matches("input:not([type='checkbox'], [type='radio']), textarea, select, [contenteditable]");

/**
 * The brick's keys under `root`, delegated: a redraw needs nothing.
 * `vertical(event, brick)` answers whether it moved the focus for up or down
 * on the brick.
 */
export function brickKeys(root, { vertical = null } = {}) {
  root.addEventListener("keydown", (event) => {
    const target = event.target;
    if (!(target instanceof Element) || event.defaultPrevented || target.closest(".sl-exam-popover, dialog")) return;
    const brick = target.closest(BRICKS);
    if (!brick || !root.contains(brick) || !brick.hasAttribute("tabindex")) return;
    const onBrick = target === brick;
    if (event.key === "Escape") {
      if (onBrick) return;
      event.preventDefault();
      event.stopPropagation();
      brick.focus();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    const arrow = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key);
    if (event.altKey) {
      const grip = brick.querySelector(".sl-exam-drag-handle");
      if (!onBrick || !arrow || !grip) return;
      event.preventDefault();
      event.stopPropagation();
      const forwarded = new KeyboardEvent("keydown", { key: event.key, altKey: true, bubbles: true, cancelable: true });
      forwarded.fromBrick = brick;
      grip.dispatchEvent(forwarded);
      return;
    }
    const controls = brickControls(brick);
    if (onBrick && (event.key === "Enter" || event.key === "F2")) {
      // A text shown as text opens before any field (planning-quiet-editing D1).
      const quiet = brick.querySelector("[data-quiet]");
      if (quiet?.openQuiet && quiet.closest(BRICKS) === brick) {
        event.preventDefault();
        event.stopPropagation();
        quiet.openQuiet();
        return;
      }
      const field = controls.find((control) => control.matches("input:not([type='checkbox'], [type='radio']), textarea"));
      if (!field) return;
      event.preventDefault();
      event.stopPropagation();
      field.focus();
      return;
    }
    if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && !ownsArrows(target)) {
      const order = [brick, ...controls];
      const next = order[order.indexOf(target) + (event.key === "ArrowRight" ? 1 : -1)];
      event.preventDefault();
      event.stopPropagation();
      next?.focus();
      return;
    }
    if (onBrick && (event.key === "ArrowUp" || event.key === "ArrowDown") && vertical?.(event, brick)) {
      event.preventDefault();
      event.stopPropagation();
    }
  });
}

/**
 * The accessible name of what a control acts on (planning-ui-foundations D8):
 * the entry's or item's title, its kind's letters when it is a page, and
 * where it stands - a lesson's date and period, a lesson plan's semester and
 * number, a curriculum's block - so no two controls on a page share a name.
 * `t` is the reader's texts.
 */
export function controlName(t, { title, kind = null, where = null }) {
  const named = kind ? t("exam.planning.nameWithKind", { title, kind }) : title;
  return where ? t("exam.planning.nameWhere", { name: named, where }) : named;
}

/**
 * A text that is shown as text and becomes a field when it is worked on
 * (planning-quiet-editing D1). At rest it is a wrapping `span.sl-exam-quiet-text`
 * inside a brick - the brick stays the one stop, and Enter or F2 on it or a
 * click on it opens the text (`brickKeys`, `openNoteOnClick`) - and a
 * `button.sl-exam-quiet-text` outside one, named with the text, which a
 * click, Enter or F2 opens. Opened, the field from `field()` stands in its
 * place with the focus in it; a `textarea` grows with its text and Enter
 * makes no new line in it.
 *
 * - `commit: "change"`: the field saves as it changes (`saveOnChange`, set
 *   up by `field()`); Enter, Escape and the focus leaving it turn it back into
 *   the text it saved - Enter and Escape with the focus back on the brick or
 *   the button. A refused value keeps the field open with its reason.
 * - `commit: "leave"`: `onCommit(value)` stores once, on Enter or when the
 *   focus leaves a changed field; it answers null, or the reason it was
 *   refused, which is told beside the field and keeps it open. Escape puts the
 *   old text back without storing and calls `onCancel()`.
 *
 * `open` is the view's set of open focus keys: a redraw draws an open text as
 * its field, and `keepUnsent` puts back what was typed and the cursor.
 * `name` is the text's accessible name where it is not the text itself.
 * Answers the holder, `span[data-quiet]`, whose `openQuiet()` opens it.
 */
export function quietText({ value, focusKey, field, commit = "change", onCommit = null, onCancel = null, open = null, brick = true, name = null, class: className = null }) {
  let shown = value ?? "";
  let current = null;
  let message = null;
  const holder = h("span", { class: ["sl-exam-quiet-holder", className].filter(Boolean).join(" "), "data-quiet": focusKey });
  const hint = t("exam.planning.changeHint");
  const rest = () => {
    if (brick) return h("span", { class: "sl-exam-quiet-text" }, shown);
    const button = h("button", { type: "button", class: "sl-exam-quiet-text", "data-focus": focusKey, "aria-label": name ?? null, "aria-description": hint, title: hint, onClick: () => openQuiet() }, shown);
    button.addEventListener("keydown", (event) => {
      if (event.key !== "F2") return;
      event.preventDefault();
      openQuiet();
    });
    return button;
  };
  const tell = (reason) => {
    message?.remove();
    message = null;
    if (!current) return;
    current.removeAttribute("aria-invalid");
    current.removeAttribute("aria-describedby");
    if (!reason) return;
    message = h("span", { class: "sl-exam-quiet-message sl-exam-field-message", id: `${focusKey}-message`, role: "alert" }, reason);
    current.setAttribute("aria-invalid", "true");
    current.setAttribute("aria-describedby", message.id);
    current.after(message);
  };
  const close = (focusBack) => {
    if (!current) return;
    const field = current;
    current = null;
    tell(null);
    open?.delete(focusKey);
    const text = rest();
    field.replaceWith(text);
    if (!focusBack) return;
    const target = brick ? holder.closest(BRICKS) : text;
    target?.focus({ preventScroll: true });
  };
  /** Waits for the field's save in flight, then closes it unless it was refused. */
  const settle = (focusBack) => {
    const field = current;
    if (!field) return;
    field.saveNow?.();
    const done = () => {
      if (current !== field || field.classList.contains("is-refused")) return;
      shown = field.value;
      close(focusBack);
    };
    if (!field.classList.contains("is-saving")) return done();
    const watch = new MutationObserver(() => {
      if (field.classList.contains("is-saving")) return;
      watch.disconnect();
      done();
    });
    watch.observe(field, { attributes: true, attributeFilter: ["class"] });
    return null;
  };
  const store = async (focusBack) => {
    const field = current;
    if (!field) return;
    if (field.value === shown) return close(focusBack);
    const reason = await onCommit?.(field.value);
    if (current !== field) return;
    if (reason) {
      tell(reason);
      return;
    }
    shown = field.value;
    close(focusBack);
  };
  const grow = (field) => {
    if (field.localName !== "textarea") return;
    field.rows = 1;
    const fit = () => {
      if (CSS.supports?.("field-sizing", "content")) return;
      field.style.height = "auto";
      field.style.height = `${field.scrollHeight}px`;
    };
    field.addEventListener("input", fit);
    requestAnimationFrame(fit);
  };
  const make = () => {
    const made = field();
    made.classList.add("sl-exam-quiet-field");
    made.dataset.focus ??= focusKey;
    grow(made);
    made.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        if (commit === "leave") store(true);
        else settle(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (commit === "leave") {
          made.value = shown;
          onCancel?.();
          close(true);
        } else settle(true);
      }
    });
    made.addEventListener("focusout", () => {
      // Taken away by a redraw that draws it again (keepUnsent), or the window left: not left by the user.
      if (keepUnsent.drawing || !document.hasFocus()) return;
      setTimeout(() => {
        if (current !== made || made === document.activeElement) return;
        if (commit === "leave") store(false);
        else settle(false);
      });
    });
    return made;
  };
  function openQuiet() {
    if (current) {
      current.focus();
      return;
    }
    const before = holder.firstChild;
    const width = before?.getBoundingClientRect?.().width ?? 0;
    current = make();
    if (!brick && width > 0) current.style.minWidth = `${Math.ceil(width)}px`;
    open?.add(focusKey);
    if (before) before.replaceWith(current);
    else holder.append(current);
    current.focus({ preventScroll: true });
    const end = current.value.length;
    try {
      current.setSelectionRange(end, end);
    } catch {
      // A field without a cursor.
    }
  }
  holder.openQuiet = openQuiet;
  holder.closeQuiet = () => close(false);
  /** Shows `text` as what is saved: a field that is open keeps what is typed. */
  holder.setQuiet = (text) => {
    shown = text ?? "";
    if (!current) holder.firstChild?.replaceWith(rest());
  };
  if (open?.has(focusKey)) {
    current = make();
    holder.append(current);
  } else holder.append(rest());
  return holder;
}

/**
 * A record's name as the page's heading (planning-quiet-editing D6): the
 * curriculum's and the lesson plan's. It is written into the module page's
 * `h1` (or, without one, into `fallback`) as a quiet text that a click, Enter
 * or F2 turns into a field. Enter or leaving it stores the name through
 * `save(name)`, once; Escape keeps the old one. A refusal - `check(name)`'s
 * or the server's - is told beside the field, which stays open. A stored
 * name is confirmed beside the heading, "Renamed.", with Undo, which sends
 * the old name by the same `save` and says so; that stays until the next
 * rename or the page is left. `renamed(name)` tells the view its new name,
 * after a rename and after its Undo.
 */
export function nameHeading({ name, focusKey, open, label, maxlength = 80, check = () => null, save, renamed = () => {}, fallback = null }) {
  const heading = document.querySelector("#markdown-content h1") ?? fallback;
  if (!heading) return null;
  let current = name;
  const done = (from, to) => {
    document.querySelector(".sl-exam-rename-done")?.remove();
    const note = h(
      "span",
      { class: "sl-exam-rename-done", role: "status" },
      h("span", { class: "sl-exam-rename-done-text" }, t("exam.planning.renamed")),
      " ",
      button({
        label: t("exam.frame.undo"),
        class: "sl-exam-rename-undo",
        "aria-label": t("exam.planning.renameUndo", { name: from }),
        action: async () => {
          try {
            await save(from);
          } catch (error) {
            announce(refusal(error));
            return;
          }
          note.remove();
          current = from;
          holder.setQuiet(from);
          renamed(from);
          announce(t("exam.planning.renameUndone", { name: from }));
        },
      })
    );
    heading.after(note);
    current = to;
    renamed(to);
  };
  const holder = quietText({
    value: name,
    focusKey,
    open,
    brick: false,
    commit: "leave",
    class: "sl-exam-heading-name",
    field: () => h("input", { type: "text", maxlength: String(maxlength), value: current, class: "sl-exam-heading-field", "data-focus": focusKey, "aria-label": label }),
    onCommit: async (value) => {
      const reason = check(value);
      if (reason) return reason;
      try {
        await save(value);
      } catch (error) {
        return refusal(error);
      }
      done(current, value);
      return null;
    },
  });
  heading.replaceChildren(holder);
  return heading;
}
