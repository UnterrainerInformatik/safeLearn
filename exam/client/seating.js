/**
 * The seating plan of a class (`seating-plan`, live-view-and-seating-plan
 * design D9/D10):
 *
 * - `SeatingGrid`: the grid of 12 × 9 cells as the teacher sees the room
 *   (seating-groups-and-sitting-arrangement D0): the teacher's wall, marked
 *   "Teacher", below it, so row `y` 0 - the row at that wall - is the bottom
 *   row, drawn at CSS grid row `height - y`, and the plan's left is the
 *   teacher's left. The benches of two seats, and beside the grid the list of
 *   students without a seat. Read-only, or editable: benches and students are
 *   dragged with pointer events, so mouse, pen and touch work alike; with
 *   `benches: false` only students move (a sitting's arrangement, D6). A drop
 *   sends exactly one operation; the grid is drawn anew from the plan the
 *   server answers. `decorate` adds to every person's card - the live view
 *   and the attendance page put their figures and controls there - and
 *   `side` replaces the list beside the grid. Where benches move - the
 *   editor of an open year - the whole room is drawn with its empty cells,
 *   so a bench can be placed anywhere. Everywhere else - the popup, a closed
 *   year's plan, the live view - only the smallest rectangle holding every
 *   bench is drawn (seating-read-view-crop D1/D2): rows and columns at the
 *   edge without a bench are left out, those between benches stay, drawn
 *   at a third of their size when no bench stands in them
 *   (seating-narrow-empty-lanes): an aisle or a free row is a narrow strip
 *   without a seat. A full-size lane keeps the full grid's column width and
 *   row height, so a seat has the same size, and the wall below the grid is
 *   as wide as it is. A plan without a bench there shows a note instead of
 *   grid and wall. The live view draws its seats at 80 % of their former
 *   size (`--sl-seating-scale` in `css/exam.css`).
 * - `seating`: the editable plan's page, with the photo switch for a session
 *   holding `student-images`, creating and deleting the plan, and adding and
 *   removing benches. A closed year's plan is shown read-only.
 * - `openSeatingPopup` / `seatingButton`: the plan - or a sitting's
 *   arrangement, from a sitting's page (D8) - read-only in a `<dialog>`
 *   with a search field that highlights the students whose name matches
 *   what is typed, the way the teacher search matches (`matchesPerson`).
 *   Esc or a click outside closes it.
 *
 * The editor's photo choice is kept in the browser (`sl-exam-seating-photos`);
 * the read-only plans show the photos whenever the session may see them.
 */

import { button, confirmButton, defineExamElement, ExamApiError, ExamElement, examApi, h, linkButton, t } from "./frame.js";
import { displayClass, displayPerson, matchesPerson, personLabel } from "./classes.js";

const photoKey = "sl-exam-seating-photos";
/** Pixels a pointer has to move before a press becomes a drag. */
const dragThreshold = 5;
/**
 * The size of an empty row or column between benches, as a share of a full
 * one, where benches do not move (seating-narrow-empty-lanes D6): tune here.
 */
const narrowLane = 1 / 3;

/** Whether this browser shows the plan with photos; off until switched on. */
export function photosChosen() {
  try {
    return window.localStorage.getItem(photoKey) === "1";
  } catch {
    return false;
  }
}

function choosePhotos(on) {
  try {
    window.localStorage.setItem(photoKey, on ? "1" : "0");
  } catch {
    // Without storage the choice lasts as long as the page.
  }
}

/** The path of a class's plan in the API. */
function planPath(classId, rest = "") {
  return `/classes/${encodeURIComponent(classId)}/seating${rest}`;
}

/** The text of a refusal as the server gave it, or the general one. */
function reasonOf(error) {
  return error instanceof ExamApiError && error.status < 500 ? error.message : t("exam.frame.saveFailed");
}

/** Whether a bench at `x`, `y` would lie on the grid without covering another bench than `except`. */
function freeFor(plan, x, y, except = null) {
  if (x < 0 || y < 0 || x > plan.width - 2 || y > plan.height - 1) return false;
  return !plan.benches.some((bench) => bench.id !== except && bench.y === y && Math.abs(bench.x - x) < 2);
}

/** The first free place for a new bench, from the teacher's wall, left to right; null when there is none. */
function firstFree(plan) {
  for (let y = 0; y < plan.height; y++) for (let x = 0; x <= plan.width - 2; x++) if (freeFor(plan, x, y)) return { x, y };
  return null;
}

export class SeatingGrid {
  /**
   * `editable` turns dragging on and calls `onMove(operation)` on a drop,
   * where `operation` is `{ kind: "bench", benchId, x, y }`, `{ kind: "seat",
   * username, benchId, side }` or `{ kind: "unseat", username }`;
   * `onRemoveBench(benchId)` removes one. `photos` shows the photos.
   * `decorate(card, person)` adds to each card; `side(plan)` answers the
   * persons to list beside the grid, with `sideTitle`. `live` gives every
   * card the room for the live view's figures from the start, so no card
   * grows or shrinks while a test is written. `benches: false` keeps the
   * benches where they are - no grip, no bench drag, no remove - while the
   * students still move: a sitting's arrangement (D6).
   */
  constructor({ editable = false, benches = true, photos = false, live = false, decorate = null, side = null, sideTitle = null, onMove = null, onRemoveBench = null } = {}) {
    Object.assign(this, { editable, photos, decorate, side, sideTitle, onMove, onRemoveBench });
    this.movesBenches = editable && benches;
    this.cards = new Map();
    this.grid = h("div", { class: "sl-exam-seating-grid" });
    this.empty = h("p", { class: "sl-exam-quiet sl-exam-seating-no-benches", hidden: true }, t("exam.seating.noBenches"));
    // The grid and the wall in one frame, so the wall is as wide as the (cut) grid (D4).
    this.frame = h("div", { class: "sl-exam-seating-frame" }, this.grid, h("div", { class: "sl-exam-seating-front" }, t("exam.seating.front")));
    this.sideList = h("ul", { class: "sl-exam-seating-unseated" });
    this.sideHeading = h("h3", { class: "sl-exam-seating-side-heading" });
    this.sideBox = h("div", { class: "sl-exam-seating-side", "data-drop": "unseat" }, this.sideHeading, this.sideList);
    this.element = h(
      "div",
      { class: "sl-exam-seating", "data-editable": editable ? "1" : "0", "data-benches": this.movesBenches ? "1" : "0", "data-live": live ? "1" : "0" },
      // The teacher's wall below the grid (D0).
      h("div", { class: "sl-exam-seating-room" }, this.frame, this.empty),
      this.sideBox
    );
    if (editable) this.element.addEventListener("pointerdown", (event) => this.press(event));
  }

  /** Draws `plan` anew; the query typed into a search stays applied. */
  draw(plan) {
    this.plan = plan;
    this.cards.clear();
    this.element.dataset.photos = this.photos ? "1" : "0";
    const box = (this.box = this.boxOf(plan));
    const noBenches = box === null;
    this.frame.hidden = noBenches;
    this.empty.hidden = !noBenches;
    const lanes = noBenches ? { columns: [], rows: [] } : this.lanesOf(plan, box);
    const columns = lanes.columns.length;
    const rows = lanes.rows.length;
    // A narrow column counts as `narrowLane` of a full one, in the frame's width as in the grid's tracks (D2/D3).
    const share = lanes.columns.reduce((sum, narrow) => sum + (narrow ? narrowLane : 1), 0);
    this.frame.style.setProperty("--sl-seating-columns", String(columns));
    this.frame.style.setProperty("--sl-seating-share", String(share));
    this.frame.style.setProperty("--sl-seating-full-columns", String(plan.width));
    this.grid.style.setProperty("--sl-seating-rows", String(rows));
    this.grid.style.gridTemplateColumns = lanes.columns.map((narrow) => `minmax(0, ${narrow ? narrowLane : 1}fr)`).join(" ");
    // `rows` runs from the wall up; the grid draws the wall's row at the bottom (D0).
    this.grid.style.gridTemplateRows = [...lanes.rows]
      .reverse()
      .map((narrow) => (narrow ? `calc(var(--sl-seating-cell-h) * ${narrowLane})` : "var(--sl-seating-cell-h)"))
      .join(" ");
    const cells = [];
    if (this.editable && !noBenches) {
      for (let y = box.minY; y <= box.maxY; y++) {
        // A narrow strip holds no seat, so it gets no dashed cells either (D4).
        if (lanes.rows[y - box.minY]) continue;
        for (let x = box.minX; x <= box.maxX; x++) {
          if (lanes.columns[x - box.minX]) continue;
          cells.push(h("div", { class: "sl-exam-seating-cell", "data-cell": `${x},${y}`, style: `grid-column: ${x - box.minX + 1}; grid-row: ${box.maxY - y + 1}` }));
        }
      }
    }
    const benches = plan.benches.map((bench) => this.benchElement(bench));
    this.grid.replaceChildren(...cells, ...benches);
    this.sideKey = null;
    this.redecorate();
    this.highlight(this.query ?? "");
  }

  /**
   * The cells drawn (D2): the whole room where benches move, otherwise the
   * smallest rectangle holding every bench - a bench covers `x` and `x + 1`.
   * Null when benches do not move and there is none.
   */
  boxOf(plan) {
    if (this.movesBenches) return { minX: 0, maxX: plan.width - 1, minY: 0, maxY: plan.height - 1 };
    if (plan.benches.length === 0) return null;
    const xs = plan.benches.map((bench) => bench.x);
    const ys = plan.benches.map((bench) => bench.y);
    return { minX: Math.min(...xs), maxX: Math.max(...xs) + 1, minY: Math.min(...ys), maxY: Math.max(...ys) };
  }

  /**
   * Which lanes of `box` are narrow (seating-narrow-empty-lanes D1): where
   * benches do not move, a column no bench covers and a row without a bench.
   * Benches count, not students, so the plan keeps its shape while students
   * move. The box's edge lanes always hold a bench, so only inner ones can
   * be narrow. `columns[i]` is column `minX + i`, `rows[i]` is row `minY + i`.
   */
  lanesOf(plan, box) {
    const columns = Array.from({ length: box.maxX - box.minX + 1 }, (_, i) => !this.movesBenches && !plan.benches.some((bench) => bench.x === box.minX + i || bench.x + 1 === box.minX + i));
    const rows = Array.from({ length: box.maxY - box.minY + 1 }, (_, i) => !this.movesBenches && !plan.benches.some((bench) => bench.y === box.minY + i));
    return { columns, rows };
  }

  benchElement(bench) {
    const seats = bench.seats.map((person, side) =>
      h(
        "div",
        { class: "sl-exam-seat", "data-seat": "", "data-bench": String(bench.id), "data-side": String(side), "data-taken": person ? "1" : "0" },
        person ? this.card(person) : h("span", { class: "sl-exam-quiet sl-exam-seat-free" }, t("exam.seating.free"))
      )
    );
    const remove =
      this.movesBenches && this.onRemoveBench
        ? confirmButton({
            class: "sl-exam-seating-remove-bench",
            label: "×",
            "aria-label": t("exam.seating.removeBench"),
            title: t("exam.seating.removeBench"),
            armed: t("exam.seating.removeBenchArmed"),
            action: () => this.onRemoveBench(bench.id),
          })
        : null;
    return h(
      "div",
      {
        class: "sl-exam-bench",
        "data-bench-id": String(bench.id),
        "data-x": String(bench.x),
        "data-y": String(bench.y),
        // Row `y` 0 is at the wall, the bottom row (D0); with the whole room this is `height - y`.
        style: `grid-column: ${bench.x - this.box.minX + 1} / span 2; grid-row: ${this.box.maxY - bench.y + 1}`,
      },
      // The grip the bench is dragged by: with both seats taken, the cards cover the rest of it.
      this.movesBenches ? h("span", { class: "sl-exam-bench-grip", title: t("exam.seating.dragBench"), "aria-hidden": "true" }, "⠿") : null,
      seats,
      remove
    );
  }

  /** A person's card: the name always, the photo or initials above it with photos on. */
  card(person) {
    const card = h(
      "div",
      { class: "sl-exam-seat-card", "data-username": person.username },
      this.photos ? personLabel(person, { candidate: false }) : h("span", { class: "sl-exam-person-name" }, displayPerson(person)),
      h("div", { class: "sl-exam-seat-figures" })
    );
    card.person = person;
    this.cards.set(person.username, card);
    return card;
  }

  /** Decorates every card again and draws the list beside the grid: the live view calls it on every change. */
  redecorate() {
    if (!this.plan) return;
    const listed = this.side ? this.side(this.plan) : this.plan.unseated;
    // The list is drawn anew only when who is on it changed, so a hovered card keeps its tooltip.
    const key = listed.map((person) => person.username).join("\n");
    if (key !== this.sideKey || !this.sideList.isConnected || this.sideList.childElementCount === 0) {
      this.sideKey = key;
      for (const [username, card] of this.cards) if (!card.closest(".sl-exam-bench")) this.cards.delete(username);
      this.sideHeading.textContent = this.sideTitle ?? t("exam.seating.unseated");
      this.sideList.replaceChildren(
        ...(listed.length === 0
          ? [h("li", { class: "sl-exam-quiet sl-exam-seating-none" }, this.side ? t("exam.seating.noneOffPlan") : t("exam.seating.everyoneSeated"))]
          : listed.map((person) => h("li", {}, this.card(person))))
      );
    } else {
      // Same people: the cards stay, with what is known of them now.
      for (const person of listed) {
        const card = this.cards.get(person.username);
        if (card) card.person = person;
      }
    }
    if (this.decorate) for (const card of this.cards.values()) this.decorate(card, card.person);
  }

  /** Highlights every card whose person matches all typed parts, and dims the others; an empty query clears it. */
  highlight(query) {
    this.query = query;
    const typed = query.trim() !== "";
    let found = 0;
    for (const card of this.cards.values()) {
      if (!typed) {
        delete card.dataset.match;
        continue;
      }
      const match = matchesPerson(card.person, query);
      card.dataset.match = match ? "1" : "0";
      if (match) found++;
    }
    return found;
  }

  // ------------------------------------------------------------ dragging

  /** A press on a card or a bench: it becomes a drag once the pointer moves far enough. */
  press(event) {
    if (event.button !== 0 || this.plan?.yearClosed) return;
    // A control on a card - the attendance page's presence and group - is pressed, never dragged (D6).
    if (event.target.closest("button, input, label, select, textarea")) return;
    // The grip, or a free seat or the edge of a bench, takes the bench; a card takes its student.
    const grip = this.movesBenches ? event.target.closest(".sl-exam-bench-grip") : null;
    const card = grip ? null : event.target.closest(".sl-exam-seat-card");
    const bench = card || !this.movesBenches ? null : event.target.closest(".sl-exam-bench");
    const source = card ?? bench;
    if (!source || !this.element.contains(source)) return;
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY };
    const rect = source.getBoundingClientRect();
    const drag = {
      source,
      kind: card ? "person" : "bench",
      offset: { x: start.x - rect.left, y: start.y - rect.top },
      size: { width: rect.width, height: rect.height },
      ghost: null,
      target: null,
    };
    const move = (moved) => {
      if (!drag.ghost) {
        if (Math.hypot(moved.clientX - start.x, moved.clientY - start.y) < dragThreshold) return;
        this.begin(drag, rect);
      }
      drag.ghost.style.left = `${moved.clientX - drag.offset.x}px`;
      drag.ghost.style.top = `${moved.clientY - drag.offset.y}px`;
      this.aim(drag, moved.clientX, moved.clientY);
    };
    const end = (ended, drop) => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", cancel);
      document.removeEventListener("keydown", escape);
      if (!drag.ghost) return;
      drag.ghost.remove();
      source.classList.remove("is-dragging");
      this.clearAim();
      if (drop && drag.target) this.drop(drag);
    };
    const up = (ended) => end(ended, true);
    const cancel = (ended) => end(ended, false);
    const escape = (pressed) => {
      if (pressed.key === "Escape") end(pressed, false);
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", cancel);
    document.addEventListener("keydown", escape);
  }

  begin(drag, rect) {
    drag.ghost = drag.source.cloneNode(true);
    drag.ghost.classList.add("sl-exam-seating-ghost");
    drag.ghost.style.width = `${rect.width}px`;
    drag.ghost.style.height = `${rect.height}px`;
    drag.source.classList.add("is-dragging");
    this.element.append(drag.ghost);
  }

  clearAim() {
    for (const marked of this.element.querySelectorAll("[data-aim]")) delete marked.dataset.aim;
  }

  /** What the pointer is over now, marked: two free cells for a bench, a seat or the list for a person. */
  aim(drag, clientX, clientY) {
    this.clearAim();
    drag.target = null;
    if (drag.kind === "bench") {
      // Where the bench is shown under the pointer: its left edge picks the column, its middle the row,
      // so it lands where it is seen, wherever it was taken.
      const box = this.grid.getBoundingClientRect();
      const left = clientX - drag.offset.x;
      const middle = clientY - drag.offset.y + drag.size.height / 2;
      const x = Math.round(((left - box.left) / box.width) * this.plan.width);
      // Screen rows count from the top; row `y` 0 is the bottom one (D0).
      const y = this.plan.height - 1 - Math.floor(((middle - box.top) / box.height) * this.plan.height);
      if (y < 0 || y >= this.plan.height || x < 0 || x > this.plan.width - 2) return;
      const benchId = Number(drag.source.dataset.benchId);
      const free = freeFor(this.plan, x, y, benchId);
      for (const dx of [0, 1]) {
        const cell = this.grid.querySelector(`[data-cell="${x + dx},${y}"]`);
        if (cell) cell.dataset.aim = free ? "ok" : "no";
      }
      if (free) drag.target = { kind: "bench", benchId, x, y };
      return;
    }
    const under = document.elementFromPoint(clientX, clientY);
    const seat = under?.closest?.(".sl-exam-seat");
    const username = drag.source.dataset.username;
    if (seat && this.element.contains(seat)) {
      seat.dataset.aim = "ok";
      drag.target = { kind: "seat", username, benchId: Number(seat.dataset.bench), side: Number(seat.dataset.side) };
      return;
    }
    const list = under?.closest?.("[data-drop=unseat]");
    if (list && this.element.contains(list) && drag.source.closest(".sl-exam-bench")) {
      list.dataset.aim = "ok";
      drag.target = { kind: "unseat", username };
    }
  }

  drop(drag) {
    const target = drag.target;
    if (target.kind === "bench") {
      const bench = this.plan.benches.find((candidate) => candidate.id === target.benchId);
      if (bench && bench.x === target.x && bench.y === target.y) return;
    }
    if (target.kind === "seat") {
      const seat = drag.source.closest(".sl-exam-seat");
      if (seat && Number(seat.dataset.bench) === target.benchId && Number(seat.dataset.side) === target.side) return;
    }
    this.onMove?.(target);
  }
}

/**
 * Sends one operation of `classId`'s plan and answers the plan the server
 * holds afterwards. A refusal or failure answers the plan as the server
 * holds it, with `refused` set to the reason.
 */
async function send(classId, operation) {
  const request = {
    bench: () => examApi(planPath(classId, `/benches/${operation.benchId}`), { method: "PUT", body: { x: operation.x, y: operation.y } }),
    seat: () => examApi(planPath(classId, `/seats/${encodeURIComponent(operation.username)}`), { method: "PUT", body: { benchId: operation.benchId, side: operation.side } }),
    unseat: () => examApi(planPath(classId, `/seats/${encodeURIComponent(operation.username)}`), { method: "DELETE" }),
    add: () => examApi(planPath(classId, "/benches"), { method: "POST", body: { x: operation.x, y: operation.y } }),
    remove: () => examApi(planPath(classId, `/benches/${operation.benchId}`), { method: "DELETE" }),
  }[operation.kind];
  try {
    return { plan: await request() };
  } catch (error) {
    const refused = reasonOf(error);
    try {
      return { plan: await examApi(planPath(classId)), refused };
    } catch {
      return { plan: null, refused };
    }
  }
}

/** The switch between names and photos, for a plan whose persons carry photo versions. */
function photoSwitch(plan, onChange) {
  if (!plan?.photos) return null;
  const box = h("input", { type: "checkbox", class: "sl-exam-seating-photos", checked: photosChosen() });
  box.addEventListener("change", () => {
    choosePhotos(box.checked);
    onChange(box.checked);
  });
  return h("label", { class: "sl-exam-seating-photo-switch" }, box, ` ${t("exam.seating.photos")}`);
}

/**
 * The editable seating plan of a class (`/exam/classes/:id/seating`): every
 * drop is saved at once, a refusal says why and shows the plan as the server
 * holds it.
 */
class SeatingPlanView extends ExamElement {
  async load() {
    return examApi(planPath(this.params.class));
  }

  render(plan) {
    this.message = h("p", { class: "sl-exam-message sl-exam-seating-message", role: "status" });
    this.content = h("div", { class: "sl-exam sl-exam-seating-page" });
    this.drawPlan(plan);
    return this.content;
  }

  drawPlan(plan) {
    this.plan = plan;
    if (plan === null) {
      this.content.replaceChildren(
        h("p", { class: "sl-exam-quiet sl-exam-seating-empty" }, t("exam.seating.none")),
        h("p", {}, button({ label: t("exam.seating.create"), kind: "primary", class: "sl-exam-seating-create", action: () => this.create() })),
        this.message
      );
      return;
    }
    const closed = plan.yearClosed === true;
    this.grid = new SeatingGrid({
      editable: !closed,
      photos: plan.photos && photosChosen(),
      onMove: (operation) => this.apply(operation),
      onRemoveBench: (benchId) => this.apply({ kind: "remove", benchId }),
    });
    this.grid.draw(plan);
    const actions = closed
      ? null
      : h(
          "p",
          { class: "sl-exam-actions sl-exam-seating-actions" },
          button({ label: t("exam.seating.addBench"), class: "sl-exam-seating-add-bench", action: () => this.addBench() }),
          confirmButton({ class: "sl-exam-seating-delete", label: t("exam.seating.delete"), armed: t("exam.seating.deleteArmed"), action: () => this.remove() })
        );
    this.content.replaceChildren(
      h("p", { class: "sl-exam-quiet" }, closed ? t("exam.seating.closed") : t("exam.seating.dragHint")),
      h(
        "p",
        { class: "sl-exam-actions" },
        photoSwitch(plan, (on) => {
          this.grid.photos = on;
          this.grid.draw(this.plan);
        })
      ),
      actions,
      this.message,
      this.grid.element
    );
  }

  async apply(operation) {
    this.message.textContent = "";
    const { plan, refused } = await send(this.params.class, operation);
    if (plan) {
      this.plan = plan;
      this.grid.draw(plan);
    }
    if (refused) this.message.textContent = t("exam.seating.notSaved", { reason: refused });
  }

  addBench() {
    const free = firstFree(this.plan);
    if (!free) {
      this.message.textContent = t("exam.seating.noRoom");
      return;
    }
    return this.apply({ kind: "add", ...free });
  }

  async create() {
    this.message.textContent = "";
    try {
      this.drawPlan(await examApi(planPath(this.params.class), { method: "POST" }));
    } catch (error) {
      this.message.textContent = reasonOf(error);
    }
  }

  async remove() {
    this.message.textContent = "";
    try {
      await examApi(planPath(this.params.class), { method: "DELETE" });
      this.drawPlan(null);
    } catch (error) {
      this.message.textContent = reasonOf(error);
    }
  }
}

defineExamElement("seating", SeatingPlanView);

/**
 * Opens `classId`'s plan read-only in a popup over the page (D10): a search
 * field with the focus highlights the matching students; Esc or a click
 * outside closes it. A link leads to the editable plan; a class without a
 * plan is offered one. Given `sittingId`, the popup shows that sitting's
 * arrangement instead (seating-groups-and-sitting-arrangement D8); the link
 * still leads to the class's plan.
 */
export async function openSeatingPopup(classId, { sittingId = null } = {}) {
  const shownPath = sittingId === null ? planPath(classId) : `/sittings/${encodeURIComponent(sittingId)}/seating`;
  const search = h("input", {
    type: "search",
    class: "sl-exam-seating-search",
    placeholder: t("exam.seating.searchPlaceholder"),
    "aria-label": t("exam.seating.search"),
    autocomplete: "off",
  });
  const found = h("span", { class: "sl-exam-quiet sl-exam-seating-found", role: "status" });
  const body = h("div", { class: "sl-exam-seating-popup-body" }, h("span", { class: "sl-embed-status" }, t("app.embed.loading")));
  const heading = h("h3", {}, t("exam.seating.button"));
  const dialog = h(
    "dialog",
    { class: "sl-exam-dialog sl-exam sl-exam-seating-popup", "aria-label": t("exam.seating.button") },
    heading,
    h("p", { class: "sl-exam-actions" }, search, found),
    body,
    h(
      "p",
      { class: "sl-exam-actions" },
      linkButton({ label: t("exam.seating.edit"), href: `/exam/classes/${encodeURIComponent(classId)}/seating`, class: "sl-exam-seating-edit" }),
      button({ label: t("exam.seating.close"), class: "sl-exam-seating-close", action: () => dialog.close() })
    )
  );
  dialog.addEventListener("close", () => dialog.remove());
  // A click on the backdrop lands on the dialog itself, outside its box.
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
  // Inside the content, where the module's styles apply, as the bar's dialogs are.
  (document.querySelector("#markdown-content") ?? document.body).append(dialog);
  dialog.showModal();
  search.focus();

  let grid = null;
  const show = (plan) => {
    if (plan === null) {
      grid = null;
      search.hidden = true;
      body.replaceChildren(
        h("p", { class: "sl-exam-quiet sl-exam-seating-empty" }, t("exam.seating.none")),
        h(
          "p",
          {},
          button({
            label: t("exam.seating.create"),
            kind: "primary",
            class: "sl-exam-seating-create",
            action: async () => {
              try {
                const created = await examApi(planPath(classId), { method: "POST" });
                show(sittingId === null ? created : await examApi(shownPath));
              } catch (error) {
                body.append(h("p", { class: "sl-exam-message" }, reasonOf(error)));
              }
            },
          })
        )
      );
      return;
    }
    search.hidden = false;
    heading.textContent = t("exam.seating.popupTitle", { class: displayClass(plan.className) });
    // Read-only, so with photos whenever the session may see them; the switch is the editor's.
    grid = new SeatingGrid({ photos: plan.photos === true });
    grid.draw(plan);
    body.replaceChildren(grid.element);
    narrow();
    search.focus();
  };
  const narrow = () => {
    if (!grid) return;
    const query = search.value;
    const count = grid.highlight(query);
    found.textContent = query.trim() === "" ? "" : t("exam.seating.found", { count });
  };
  search.addEventListener("input", narrow);
  // A search field takes Esc to empty itself; here Esc closes the popup, as everywhere else in it.
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    dialog.close();
  });
  try {
    show(await examApi(shownPath));
  } catch (error) {
    body.replaceChildren(h("p", { class: "sl-exam-message" }, error instanceof ExamApiError && error.status === 404 ? t("exam.frame.notFound") : t("exam.frame.loadFailed")));
  }
  return dialog;
}

/** The "Seating plan" button that opens `classId`'s popup; on a sitting's page, with its `sittingId`, the sitting's arrangement. */
export function seatingButton(classId, options) {
  return button({ label: t("exam.seating.button"), class: "sl-exam-seating-button", action: () => openSeatingPopup(classId, options) });
}
