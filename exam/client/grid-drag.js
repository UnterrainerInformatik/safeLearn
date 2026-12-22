/**
 * Dragging in a list or over a table's cells with Pointer Events
 * (curriculum-and-lesson-plan design D7), the sibling of `tree-drag.js` with
 * the same shape - `sourceOf`, `targetAt`, `drop` - so a curriculum's blocks
 * and items and a lesson plan's entries, lessons and weeks share it. No
 * HTML5 drag and drop: it behaves alike in Firefox and Chromium and works on
 * a touch screen.
 *
 * - A mouse drag starts after 6 px of movement, a touch after a 300 ms press,
 *   so a plain swipe still scrolls.
 * - A ghost follows the pointer: a copy of the dragged brick, lifted
 *   (planning-bricks D4), or a label with the dragged thing's `label`.
 * - A press on a field, a link, a button or a label never starts a drag,
 *   unless it is a grip (`.sl-exam-drag-handle`) or a button that is a brick
 *   itself (`data-draggable`, assessments-from-planning D9), so a brick can be
 *   grabbed anywhere else on it (planning-bricks D3).
 * - `targetAt(x, y, item)` names the element under the pointer and its zone
 *   (`into`, `before`, `after`) or null; the element is marked
 *   `is-drop-<zone>`, which the styles draw as a highlight or a line.
 * - Near an edge of `scroller` - a table's frame scrolls both ways - and of
 *   the window, the view scrolls by itself, faster the farther in, and the
 *   target is found anew as it scrolls. `scroller` may be a function that
 *   answers the frame, for a page that draws its frame anew. Where heads stay
 *   in place above a list, `topEdge(x)` says where the list begins to show, so
 *   the band lies below them.
 * - Escape cancels; a drop calls `drop(item, element, zone)`.
 *
 * The click a drag ends with is swallowed, so dropping never also chooses.
 */

const MOVE_PX = 6;
const PRESS_MS = 300;
const EDGE_PX = 40;
const MAX_STEP = 20;

/** The step towards an edge band of `low`..`high` for the pointer at `at`: negative before, positive after, 0 outside the bands. */
function stepAt(at, low, high) {
  const depth = at < low + EDGE_PX ? at - (low + EDGE_PX) : at > high - EDGE_PX ? at - (high - EDGE_PX) : 0;
  return Math.sign(depth) * Math.min(MAX_STEP, Math.ceil((Math.abs(depth) / EDGE_PX) * MAX_STEP));
}

/** Scrolls `element` by `dx`, `dy` as far as it can; answers whether it moved. */
function scrollBy(element, dx, dy) {
  const { scrollLeft, scrollTop } = element;
  element.scrollLeft += dx;
  element.scrollTop += dy;
  return element.scrollLeft !== scrollLeft || element.scrollTop !== scrollTop;
}

/**
 * What follows the pointer: a copy of a dragged brick at its own width, its
 * fields and ids taken out, or a label for anything else.
 */
function ghostOf(item, source) {
  const ghost = document.createElement("div");
  ghost.className = "sl-exam-drag-ghost";
  if (!source?.classList?.contains("sl-exam-brick")) {
    ghost.textContent = item.label;
    return ghost;
  }
  const copy = source.cloneNode(true);
  copy.classList.remove("is-dragged", "is-drop-before", "is-drop-after", "is-drop-into");
  copy.removeAttribute("id");
  for (const element of copy.querySelectorAll("[id]")) element.removeAttribute("id");
  for (const field of copy.querySelectorAll("input, textarea, select, button")) field.setAttribute("tabindex", "-1");
  copy.setAttribute("aria-hidden", "true");
  copy.style.width = `${source.getBoundingClientRect().width}px`;
  ghost.classList.add("is-brick");
  ghost.append(copy);
  return ghost;
}

/**
 * Makes what lies under `root` draggable. `sourceOf(element)` answers the
 * thing a press on `element` would drag (any value, with a `label` and
 * optionally the `element` to mark as dragged), or null. `scroller` is the
 * element that scrolls, or a function that answers it, for a view drawn anew.
 */
export function enableGridDrag(root, { sourceOf, targetAt, drop, scroller = null, topEdge = () => 0 }) {
  let pending = null;
  let drag = null;

  const clearMark = () => {
    if (drag?.marked) drag.marked.classList.remove("is-drop-into", "is-drop-before", "is-drop-after");
    if (drag) drag.marked = null;
  };

  /**
   * "After a brick" and "before the next one" are one place: it is always
   * named the second way, so the slot never closes at one brick and opens at
   * the other while the pointer stays in it.
   */
  const canonical = (found) => {
    if (!found || found.zone !== "after" || !found.element.classList.contains("is-movable")) return found;
    let next = found.element.nextElementSibling;
    if (next === drag.source) next = next.nextElementSibling;
    return next?.classList.contains("is-movable") ? { element: next, zone: "before" } : found;
  };

  /**
   * Whether `found` is the dragged brick's own place, right before the brick
   * after it or right after the one before it. The dragged brick still holds
   * that place, so no slot opens there: a second gap beside it would grow the
   * list for one row and shrink it again. Dropped there, nothing moves.
   */
  const ownPlace = (found) =>
    !!found &&
    ((found.zone === "before" && found.element.previousElementSibling === drag.source) ||
      (found.zone === "after" && found.element.nextElementSibling === drag.source && !drag.source.nextElementSibling?.classList.contains("is-movable")));

  /**
   * Finds the target on the layout the reader sees, the open slot included,
   * and moves the mark only when the place changes. The slot moves on once
   * the pointer crosses the middle of the next brick, and that brick then
   * moves away from the pointer into the slot's old place, so the pointer
   * stays on the new side: no jump back. Measured without the slot instead,
   * the place changed while the pointer was still in the slot the reader
   * sees, and the next brick jumped under it.
   */
  const locate = () => {
    const candidate = canonical(targetAt(drag.x, drag.y, drag.item));
    const found = ownPlace(candidate) ? null : candidate;
    const was = drag.target;
    // Over the dragged brick itself - which the slot pushes aside and back - the slot stays where it is.
    if (!found && was && drag.source.contains(document.elementFromPoint(drag.x, drag.y))) return;
    if (found && was && found.element === was.element && found.zone === was.zone) return;
    clearMark();
    drag.target = found;
    if (found) {
      found.element.classList.add(`is-drop-${found.zone}`);
      drag.marked = found.element;
    }
  };

  const autoScroll = () => {
    if (!drag) return;
    let moved = false;
    const frame = typeof scroller === "function" ? scroller() : scroller;
    if (frame?.isConnected) {
      const box = frame.getBoundingClientRect();
      moved = scrollBy(frame, stepAt(drag.x, box.left, box.right), stepAt(drag.y, box.top, box.bottom));
    }
    const page = document.scrollingElement;
    if (!moved && page) moved = scrollBy(page, 0, stepAt(drag.y, topEdge(drag.x), window.innerHeight));
    if (moved) locate();
    drag.frame = requestAnimationFrame(autoScroll);
  };

  const holdStill = (event) => {
    if (drag) event.preventDefault();
  };
  const noMenu = (event) => {
    if (pending || drag) event.preventDefault();
  };

  const placeGhost = () => {
    drag.ghost.style.left = `${drag.x + 12}px`;
    drag.ghost.style.top = `${drag.y + 12}px`;
  };

  const start = () => {
    const { item, x, y, source } = pending;
    clearTimeout(pending.timer);
    pending = null;
    const ghost = ghostOf(item, source);
    ghost.classList.toggle("is-dark", document.querySelector("#markdown-content.dark-mode") !== null);
    document.body.append(ghost);
    source.classList.add("is-dragged");
    drag = { item, x, y, ghost, source, target: null, marked: null, frame: 0 };
    placeGhost();
    locate();
    drag.frame = requestAnimationFrame(autoScroll);
  };

  const stop = () => {
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", stop, true);
    window.removeEventListener("keydown", onKey, true);
    if (pending) clearTimeout(pending.timer);
    pending = null;
    if (drag) {
      cancelAnimationFrame(drag.frame);
      clearMark();
      drag.ghost.remove();
      drag.source.classList.remove("is-dragged");
      drag = null;
    }
  };

  const swallowClick = () => {
    const swallow = (event) => {
      event.stopPropagation();
      event.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
  };

  function onMove(event) {
    if (pending && event.pointerId === pending.pointerId) {
      if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) <= MOVE_PX) return;
      // A touch that moves before its press is long enough is a scroll.
      if (pending.touch) return stop();
      pending.x = event.clientX;
      pending.y = event.clientY;
      start();
      return;
    }
    if (!drag) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    placeGhost();
    locate();
  }

  function onUp(event) {
    if (drag) {
      const { item, target } = drag;
      swallowClick();
      stop();
      if (target) drop(item, target.element, target.zone);
      event.preventDefault();
      return;
    }
    stop();
  }

  function onKey(event) {
    if (event.key === "Escape" && (drag || pending)) {
      event.preventDefault();
      event.stopPropagation();
      stop();
    }
  }

  root.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag || pending) return;
    // A field, a link or a button is used, never dragged; a grip is pressed to drag, and a button that is a brick itself (`data-draggable`) both.
    const control = event.target.closest("input, textarea, select, a, button, label, [contenteditable]");
    if (control && !control.matches(".sl-exam-drag-handle, [data-draggable]")) return;
    const item = sourceOf(event.target);
    if (!item) return;
    const touch = event.pointerType !== "mouse";
    pending = { item, x: event.clientX, y: event.clientY, pointerId: event.pointerId, touch, source: item.element ?? event.target, timer: 0 };
    if (touch) pending.timer = setTimeout(() => pending && start(), PRESS_MS);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", stop, true);
    window.addEventListener("keydown", onKey, true);
  });
  root.addEventListener("touchmove", holdStill, { passive: false });
  root.addEventListener("contextmenu", noMenu);
}

/**
 * The zone of a list item under the pointer at `y`: `before` in its upper
 * half, `after` in its lower one.
 */
export function halfOf(element, y) {
  const box = element.getBoundingClientRect();
  return y < box.top + box.height / 2 ? "before" : "after";
}

/**
 * Where a drag lands for the pointer at `y` over a list but on none of its
 * `items` - in the gap between two of them, or past the first or the last:
 * before or after the nearest item, by its halves. Null without items. So the
 * gap between two bricks never sends the slot to the end of the list and
 * back.
 */
export function nearestOf(items, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const element of items) {
    // One the page hides has no place to land beside.
    if (element.hidden) continue;
    const box = element.getBoundingClientRect();
    const distance = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
    if (distance < bestDistance) {
      best = element;
      bestDistance = distance;
    }
  }
  return best ? { element: best, zone: halfOf(best, y) } : null;
}
