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
 */

/** What a brick is, for the keys: an entry, an item or a divider of a list - never a button drawn as a brick. */
export const BRICKS = "li.sl-exam-brick, li.sl-exam-item";

const CONTROLS = "a[href], button, input, select, textarea, [contenteditable]";

/** The controls of `brick` in their order: none of an open popover, of a brick inside it, or disabled. */
export function brickControls(brick) {
  return [...brick.querySelectorAll(CONTROLS)].filter((control) => !control.disabled && !control.closest(".sl-exam-popover") && control.closest(BRICKS) === brick);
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
