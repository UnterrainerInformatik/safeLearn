/**
 * Curricula (`curriculum`, curriculum-and-lesson-plan design D1, D6): named
 * records outside any school year, each with blocks of the first or second
 * semester, each block an ordered list of items - a corpus page with an
 * optional note, a line of text, or a divider.
 *
 * Every teacher reads and changes every curriculum; who may call is decided
 * by the routes and the MCP tools. Positions are dense integers, rewritten in
 * one transaction per move. A page item's kind (`material-names`) is read from
 * the page's name at every read and never stored; an item whose path names no
 * page is kept and reads as dead.
 *
 * `course.curriculum_id` and `plan_entry.item_id` carry no foreign key
 * (migration 045): deleting a curriculum clears the courses of open years,
 * and an item id that names nothing any more is harmless, as ids are never
 * reused.
 */

import path from "node:path";

import { parsePageName } from "../material-names.js";
import { ConflictError, currentYear, inTransaction, InvalidInputError, NotFoundError, problemAt, scopeSql } from "./classes.js";
import { coursesChoosing, forecastsOfCurriculum, ownCourseChoosing } from "./forecast.js";
import { handoutPath, handoutResolves } from "./handout.js";

export const itemKinds = Object.freeze(["page", "text", "divider"]);

/** Whether the database holds curricula yet (migration 045). */
export function hasCurricula(db) {
  return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'curriculum'").get());
}

/** `{ name, kind }` of a corpus page by its path: its name without position, its kind (`material-names`). */
export function pageNameOf(corpusPath) {
  const parsed = parsePageName(path.posix.basename(String(corpusPath)));
  return { name: parsed.name, kind: parsed.kind };
}

/** The link to a corpus page, as the reader serves it. */
export function pageHref(corpusPath) {
  return `/md/${String(corpusPath).split("/").map(encodeURIComponent).join("/")}`;
}

/** A page as the plan and the curriculum show it: path, name, kind, dead, link. */
export function pageView(corpusPath) {
  const { name, kind } = pageNameOf(corpusPath);
  const dead = !handoutResolves(corpusPath);
  return { path: corpusPath, name, materialKind: kind, dead, href: dead ? null : pageHref(corpusPath) };
}

// ------------------------------------------------------------------ checks

/** A name or title: trimmed, control characters as spaces, 1 to `max` characters; refused with `key` otherwise. */
function checkedLine(value, max, key) {
  if (typeof value !== "string") throw new InvalidInputError(key, { max });
  const text = value.replace(/\p{Cc}+/gu, " ").trim();
  if (text.length === 0 || [...text].length > max) throw new InvalidInputError(key, { max });
  return text;
}

/** An optional note of a page: null when empty, up to 200 characters. */
export function checkedNote(value, key = "exam.errors.curriculum.note") {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new InvalidInputError(key);
  const text = value.replace(/\p{Cc}+/gu, " ").trim();
  if ([...text].length > 200) throw new InvalidInputError(key);
  return text || null;
}

/** A line of text: 1 to 200 characters. */
export function checkedText(value, key = "exam.errors.curriculum.text") {
  return checkedLine(value, 200, key);
}

/** A corpus path that names a page right now, as stored; refused otherwise. */
export function checkedPage(value, key = "exam.errors.curriculum.path") {
  let corpusPath;
  try {
    corpusPath = handoutPath(value);
  } catch {
    throw new InvalidInputError(key, { path: String(value ?? "") });
  }
  if (!handoutResolves(corpusPath)) throw new InvalidInputError(key, { path: corpusPath });
  return corpusPath;
}

const checkedName = (name) => checkedLine(name, 80, "exam.errors.curriculum.name");
const checkedTitle = (title) => checkedLine(title, 80, "exam.errors.curriculum.blockTitle");

function checkedSemester(semester) {
  if (semester !== 1 && semester !== 2) throw new InvalidInputError("exam.errors.curriculum.semester");
  return semester;
}

/** An item as stored: `{ kind, path, text }`, refused as a whole when anything is wrong. */
export function checkedItem(item) {
  const kind = item?.kind;
  if (!itemKinds.includes(kind)) throw new InvalidInputError("exam.errors.curriculum.itemKind");
  if (kind === "page") return { kind, path: checkedPage(item.path), text: checkedNote(item.note ?? item.text) };
  if (kind === "text") return { kind, path: null, text: checkedText(item.text) };
  return { kind, path: null, text: null };
}

function isUniqueViolation(error) {
  return /UNIQUE constraint failed/.test(error?.message ?? "");
}

// ------------------------------------------------------------------ reading

function curriculumRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noCurriculum");
  return row;
}

function blockRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum_block WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noBlock");
  return row;
}

function itemRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum_item WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noItem");
  return row;
}

/** An item as read: a page with its name, kind, note, dead and link; a text; a divider. */
function itemView(row) {
  if (row.kind === "page") return { id: row.id, kind: "page", ...pageView(row.path), note: row.text };
  if (row.kind === "text") return { id: row.id, kind: "text", text: row.text };
  return { id: row.id, kind: "divider" };
}

/** The courses of open years that use curriculum `id`, with class, subject and year; within `scope` when given. */
export function coursesUsing(db, id, scope = null, { currentOnly = false } = {}) {
  const filter = scopeSql(scope, "c.id");
  const year = currentOnly ? currentYear(db) : null;
  if (currentOnly && !year) return [];
  return db
    .prepare(
      `SELECT k.id, k.subject, c.id AS classId, c.name AS className, y.id AS yearId, y.name AS yearName
       FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id
       WHERE k.curriculum_id = ? AND y.closed_at IS NULL${currentOnly ? " AND y.id = ?" : ""}${filter.sql}
       ORDER BY y.starts_on, c.name COLLATE NOCASE, k.subject COLLATE NOCASE`
    )
    .all(id, ...(currentOnly ? [year.id] : []), ...filter.params)
    .map((row) => ({ ...row }));
}

/**
 * The curricula by name, each with the number of its items (dividers not
 * counted) and the courses of the current school year that use it, as far as
 * `scope` sees their classes.
 */
export function listCurricula(db, scope = null) {
  if (!hasCurricula(db)) return [];
  const count = db.prepare("SELECT COUNT(*) AS n FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND i.kind <> 'divider'");
  return db
    .prepare("SELECT * FROM curriculum ORDER BY name COLLATE NOCASE")
    .all()
    .map((row) => ({ id: row.id, name: row.name, items: count.get(row.id).n, courses: coursesUsing(db, row.id, scope, { currentOnly: true }) }));
}

/**
 * One curriculum: its name and its blocks in order - the first semester's,
 * then the second's - each with its items in order. `usedBy` is the number of
 * courses of open years that use it, for the confirmation of deleting it.
 * `forecasts` lists its forecasts by name (several-lesson-plans D3), each
 * with the courses of the current year that chose it as far as `scope` sees
 * them, `count` the courses of open years that chose it, and `own`, the only one of `username`'s own courses that chose it, or
 * null.
 */
export function getCurriculum(db, id, scope = null, { username = null } = {}) {
  const row = curriculumRow(db, id);
  const items = db.prepare("SELECT * FROM curriculum_item WHERE block_id = ? ORDER BY position, id");
  const blocks = db
    .prepare("SELECT * FROM curriculum_block WHERE curriculum_id = ? ORDER BY semester, position, id")
    .all(id)
    .map((block) => ({ id: block.id, semester: block.semester, position: block.position, title: block.title, items: items.all(block.id).map(itemView) }));
  const forecasts = forecastsOfCurriculum(db, id).map((forecast) => ({
    ...forecast,
    courses: coursesChoosing(db, forecast.id, scope, { currentOnly: true }),
    // All courses of open years that chose it, for the confirmation of deleting it.
    count: coursesChoosing(db, forecast.id).length,
    own: ownCourseChoosing(db, forecast.id, username),
  }));
  return { id: row.id, name: row.name, blocks, usedBy: coursesUsing(db, id).length, courses: coursesUsing(db, id, scope, { currentOnly: true }), forecasts };
}

/**
 * The curriculum a course uses as `{ id, name, forecasts }`, or null - also
 * for one deleted since (a closed year's). `forecasts`: its forecasts by
 * name, `{ id, name }`, the choice a course has (`lesson-forecast`).
 */
export function curriculumOfCourse(db, curriculumId) {
  if (curriculumId === null || curriculumId === undefined || !hasCurricula(db)) return null;
  const row = db.prepare("SELECT id, name FROM curriculum WHERE id = ?").get(curriculumId);
  if (!row) return null;
  return { id: row.id, name: row.name, forecasts: forecastsOfCurriculum(db, row.id) };
}

// ------------------------------------------------------------------ writes

/** Renumbers the blocks of a semester densely, in their current order. */
function renumberBlocks(db, curriculumId, semester) {
  const rows = db.prepare("SELECT id FROM curriculum_block WHERE curriculum_id = ? AND semester = ? ORDER BY position, id").all(curriculumId, semester);
  const update = db.prepare("UPDATE curriculum_block SET position = ? WHERE id = ?");
  rows.forEach((row, index) => update.run(index, row.id));
}

/** Renumbers the items of a block densely, in their current order. */
function renumberItems(db, blockId) {
  const rows = db.prepare("SELECT id FROM curriculum_item WHERE block_id = ? ORDER BY position, id").all(blockId);
  const update = db.prepare("UPDATE curriculum_item SET position = ? WHERE id = ?");
  rows.forEach((row, index) => update.run(index, row.id));
}

/** Writes the ids of `ids` at the positions of their order, densely. */
function writeOrder(db, table, ids) {
  const update = db.prepare(`UPDATE ${table} SET position = ? WHERE id = ?`);
  ids.forEach((id, index) => update.run(index, id));
}

/** A position for an insertion into a list of `length`: the end without one, refused outside 0..length. */
function checkedPosition(position, length) {
  if (position === undefined || position === null) return length;
  if (!Number.isInteger(position) || position < 0 || position > length) throw new InvalidInputError("exam.errors.curriculum.position");
  return position;
}

export function createCurriculum(db, { name } = {}) {
  const checked = checkedName(name);
  try {
    const { lastInsertRowid } = db.prepare("INSERT INTO curriculum (name) VALUES (?)").run(checked);
    return getCurriculum(db, Number(lastInsertRowid));
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.curriculum.nameTaken", { name: checked });
    throw error;
  }
}

export function renameCurriculum(db, id, { name } = {}) {
  curriculumRow(db, id);
  const checked = checkedName(name);
  try {
    db.prepare("UPDATE curriculum SET name = ? WHERE id = ?").run(checked, id);
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictError("exam.errors.curriculum.nameTaken", { name: checked });
    throw error;
  }
  return getCurriculum(db, id);
}

/**
 * Deletes a curriculum with its blocks and items. The courses of open years
 * that used it use none afterwards; their plans stay as they are. Answers the
 * courses that used it, as far as `scope` (the asker's classes) sees them.
 */
export function deleteCurriculum(db, id, scope = null) {
  const row = curriculumRow(db, id);
  // Named only as far as the asker sees their classes; the others lose it all the same.
  const courses = coursesUsing(db, id, scope);
  inTransaction(db, () => {
    db.prepare(
      `UPDATE course SET curriculum_id = NULL WHERE curriculum_id = ? AND class_id IN
         (SELECT c.id FROM class c JOIN school_year y ON y.id = c.school_year_id WHERE y.closed_at IS NULL)`
    ).run(id);
    db.prepare("DELETE FROM curriculum WHERE id = ?").run(id);
  });
  return { deleted: id, name: row.name, courses };
}

/** Adds a block to a semester, at `position` (the end without one). Answers the curriculum. */
export function addBlock(db, curriculumId, { semester, title, position } = {}) {
  curriculumRow(db, curriculumId);
  const values = { semester: checkedSemester(semester), title: checkedTitle(title) };
  inTransaction(db, () => {
    const ids = db.prepare("SELECT id FROM curriculum_block WHERE curriculum_id = ? AND semester = ? ORDER BY position, id").all(curriculumId, values.semester).map((row) => row.id);
    const at = checkedPosition(position, ids.length);
    const { lastInsertRowid } = db.prepare("INSERT INTO curriculum_block (curriculum_id, semester, position, title) VALUES (?, ?, ?, ?)").run(curriculumId, values.semester, at, values.title);
    ids.splice(at, 0, Number(lastInsertRowid));
    writeOrder(db, "curriculum_block", ids);
  });
  return getCurriculum(db, curriculumId);
}

/** Renames a block. Answers the curriculum. */
export function renameBlock(db, blockId, { title } = {}) {
  const block = blockRow(db, blockId);
  db.prepare("UPDATE curriculum_block SET title = ? WHERE id = ?").run(checkedTitle(title), blockId);
  return getCurriculum(db, block.curriculum_id);
}

/** Moves a block to `position` of `semester` (its own without one). Answers the curriculum. */
export function moveBlock(db, blockId, { semester, position } = {}) {
  const block = blockRow(db, blockId);
  const target = semester === undefined || semester === null ? block.semester : checkedSemester(semester);
  inTransaction(db, () => {
    const ids = db
      .prepare("SELECT id FROM curriculum_block WHERE curriculum_id = ? AND semester = ? AND id <> ? ORDER BY position, id")
      .all(block.curriculum_id, target, blockId)
      .map((row) => row.id);
    const at = checkedPosition(position, ids.length);
    db.prepare("UPDATE curriculum_block SET semester = ? WHERE id = ?").run(target, blockId);
    ids.splice(at, 0, blockId);
    writeOrder(db, "curriculum_block", ids);
    if (target !== block.semester) renumberBlocks(db, block.curriculum_id, block.semester);
  });
  return getCurriculum(db, block.curriculum_id);
}

/** Removes a block with its items. Answers the curriculum. */
export function removeBlock(db, blockId) {
  const block = blockRow(db, blockId);
  inTransaction(db, () => {
    db.prepare("DELETE FROM curriculum_block WHERE id = ?").run(blockId);
    renumberBlocks(db, block.curriculum_id, block.semester);
  });
  return getCurriculum(db, block.curriculum_id);
}

/**
 * Adds items to a block at `position` (the end without one), in their order:
 * several pages of the picker at once, a text or a divider. All or nothing.
 * Answers the curriculum.
 */
export function addItems(db, blockId, { items, position } = {}) {
  const block = blockRow(db, blockId);
  if (!Array.isArray(items) || items.length === 0) throw new InvalidInputError("exam.errors.curriculum.itemKind");
  const checked = items.map(checkedItem);
  inTransaction(db, () => {
    const ids = db.prepare("SELECT id FROM curriculum_item WHERE block_id = ? ORDER BY position, id").all(blockId).map((row) => row.id);
    const at = checkedPosition(position, ids.length);
    const insert = db.prepare("INSERT INTO curriculum_item (block_id, position, kind, path, text) VALUES (?, ?, ?, ?, ?)");
    const added = checked.map((item) => Number(insert.run(blockId, ids.length, item.kind, item.path, item.text).lastInsertRowid));
    ids.splice(at, 0, ...added);
    writeOrder(db, "curriculum_item", ids);
  });
  return getCurriculum(db, block.curriculum_id);
}

/** Changes the note of a page item or the text of a text item. Answers the curriculum. */
export function updateItem(db, itemId, { note, text } = {}) {
  const item = itemRow(db, itemId);
  if (item.kind === "divider") throw new InvalidInputError("exam.errors.curriculum.itemKind");
  const value = item.kind === "page" ? checkedNote(note ?? text) : checkedText(text ?? note);
  db.prepare("UPDATE curriculum_item SET text = ? WHERE id = ?").run(value, itemId);
  return getCurriculum(db, blockRow(db, item.block_id).curriculum_id);
}

/** Moves an item to `position` of the block `blockId` (its own without one) of the same curriculum. Answers the curriculum. */
export function moveItem(db, itemId, { blockId, position } = {}) {
  const item = itemRow(db, itemId);
  const from = blockRow(db, item.block_id);
  const to = blockId === undefined || blockId === null ? from : blockRow(db, blockId);
  if (to.curriculum_id !== from.curriculum_id) throw new NotFoundError("exam.errors.curriculum.noBlock");
  inTransaction(db, () => {
    const ids = db.prepare("SELECT id FROM curriculum_item WHERE block_id = ? AND id <> ? ORDER BY position, id").all(to.id, itemId).map((row) => row.id);
    const at = checkedPosition(position, ids.length);
    db.prepare("UPDATE curriculum_item SET block_id = ? WHERE id = ?").run(to.id, itemId);
    ids.splice(at, 0, itemId);
    writeOrder(db, "curriculum_item", ids);
    if (to.id !== from.id) renumberItems(db, from.id);
  });
  return getCurriculum(db, from.curriculum_id);
}

/** Removes an item. Answers the curriculum. */
export function removeItem(db, itemId) {
  const item = itemRow(db, itemId);
  inTransaction(db, () => {
    db.prepare("DELETE FROM curriculum_item WHERE id = ?").run(itemId);
    renumberItems(db, item.block_id);
  });
  return getCurriculum(db, blockRow(db, item.block_id).curriculum_id);
}

/** The curriculum id a block or an item belongs to, for Undo. */
export function curriculumOfBlock(db, blockId) {
  return blockRow(db, blockId).curriculum_id;
}
export function curriculumOfItem(db, itemId) {
  return blockRow(db, itemRow(db, itemId).block_id).curriculum_id;
}

/**
 * Writes a curriculum as a whole (`set_curriculum`, design D6): without
 * `curriculumId` a new one, with it that one's name, blocks and items
 * replaced by what is sent. All or nothing: every refused part is collected
 * as a problem at its field, and nothing is stored while there is one. A
 * plan entry made from an item that goes keeps its path, and with it its
 * tick. Answers the curriculum.
 */
export function setCurriculum(db, { curriculumId = null, name, blocks } = {}) {
  if (curriculumId !== null && curriculumId !== undefined) curriculumRow(db, curriculumId);
  const problems = [];
  const attempt = (field, fn) => {
    try {
      return fn();
    } catch (error) {
      if (!(error instanceof InvalidInputError)) throw error;
      problems.push(problemAt(field, error.key, error.params));
      return null;
    }
  };
  const checkedNameValue = attempt("name", () => checkedName(name));
  if (checkedNameValue !== null) {
    const taken = db.prepare("SELECT id FROM curriculum WHERE name = ? COLLATE NOCASE").get(checkedNameValue);
    if (taken && taken.id !== curriculumId) problems.push(problemAt("name", "exam.errors.curriculum.nameTaken", { name: checkedNameValue }));
  }
  if (!Array.isArray(blocks)) problems.push(problemAt("blocks", "exam.errors.curriculum.blocks"));
  const checkedBlocks = (Array.isArray(blocks) ? blocks : []).map((block, b) => ({
    semester: attempt(`blocks[${b}].semester`, () => checkedSemester(block?.semester)),
    title: attempt(`blocks[${b}].title`, () => checkedTitle(block?.title)),
    items: Array.isArray(block?.items)
      ? block.items.map((item, i) => attempt(`blocks[${b}].items[${i}]`, () => checkedItem(item)))
      : (problems.push(problemAt(`blocks[${b}].items`, "exam.errors.curriculum.itemKind")), []),
  }));
  if (problems.length > 0) {
    const error = new InvalidInputError(problems.length === 1 ? problems[0].key : "exam.errors.curriculum.refused", problems.length === 1 ? problems[0].params : { count: problems.length });
    error.problems = problems;
    throw error;
  }
  const id = inTransaction(db, () => {
    let target = curriculumId;
    if (target === null || target === undefined) {
      target = Number(db.prepare("INSERT INTO curriculum (name) VALUES (?)").run(checkedNameValue).lastInsertRowid);
    } else {
      db.prepare("UPDATE curriculum SET name = ? WHERE id = ?").run(checkedNameValue, target);
      db.prepare("DELETE FROM curriculum_block WHERE curriculum_id = ?").run(target);
    }
    const positions = { 1: 0, 2: 0 };
    const insertBlock = db.prepare("INSERT INTO curriculum_block (curriculum_id, semester, position, title) VALUES (?, ?, ?, ?)");
    const insertItem = db.prepare("INSERT INTO curriculum_item (block_id, position, kind, path, text) VALUES (?, ?, ?, ?, ?)");
    for (const block of checkedBlocks) {
      const blockId = Number(insertBlock.run(target, block.semester, positions[block.semester]++, block.title).lastInsertRowid);
      block.items.forEach((item, index) => insertItem.run(blockId, index, item.kind, item.path, item.text));
    }
    return target;
  });
  return getCurriculum(db, id);
}
