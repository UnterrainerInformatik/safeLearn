/**
 * Where blocks are taught and what they need (`class-curriculum`,
 * `curriculum-lines`, curriculum-lines design 4, class-curriculum design 3,
 * 7): where a line places a block when that is not where the school does,
 * what a block needs before it can start, and who teaches a subject in a
 * class.
 *
 * Only the departure is stored (`line_block`, migration 068): a line without
 * a row for a block follows the school, a place that is the school's is never
 * written, and the school moving a block onto a line's place takes the row
 * away. A class is taught where the line it follows places a block, or,
 * planned for itself, where its own copy does (`effectiveLine` in
 * `lines.js`); a class's copy is a line like any other here.
 *
 * A block stands in the school's standard or is offered (`subject-blocks`,
 * migration 069). A line takes an offered block by a row of `line_block` -
 * for an offered block the row says "this line teaches it", also in the place
 * the block is meant for - and leaves a block of the school's standard out by
 * a row of `line_block_left`, which keeps the line's own place for the way
 * back.
 *
 * `placesOf` is the one reading of "where does this line teach this block,
 * and does it at all". The board, a course's scope (`course-scope.js`), what
 * a course owes (`competences.js`), the lesson log and the MCP tools all ask
 * it; whoever teaches from it asks `usedPlacesOf`.
 *
 * Who may call is decided by the routes and the MCP tools (`mayChangeLine`
 * in `lines.js`); nothing here asks.
 */

import path from "node:path";

import { parsePageName } from "../material-names.js";
import { classesOfCohort, currentYear, dateParam, inTransaction, InvalidInputError, NotFoundError, now, ConflictError } from "./classes.js";
import { overlaps, subjectsOfTable, tablesOf, yearsOfLine } from "./regulations.js";

/** Whether the database holds the places of lines yet (migration 068). */
export function hasClassLayer(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'line_block'").get() !== undefined;
}

/** Whether the database knows offered blocks and what a line leaves out yet (migration 069). */
export function hasOffered(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'line_block_left'").get() !== undefined;
}

/** Whether the database knows offers among the pages of a block, and what a line uses of them, yet (migration 071). */
export function hasItemUse(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'line_item_use'").get() !== undefined;
}

/** The grades a programme's table of lessons covers, and so the board: 1 to 5. */
export const boardGrades = Object.freeze([1, 2, 3, 4, 5]);

/** A grade and semester as one number that grows along the board's columns. */
export const columnOf = ({ grade, semester }) => grade * 2 + semester;

/** A grade and semester as every answer writes them, `4 SS`: never `4.2`, which is how legal competences are numbered. */
export const semesterLabel = ({ grade, semester }) => `${grade} ${semester === 1 ? "WS" : "SS"}`;

/** The day before the ISO day `date`. */
export const dayBefore = (date) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/**
 * Refuses a write into line `lineId` when it is the closed copy of a stretch
 * of a class that ended (`line-takeover`, "A stretch that ended stays as it
 * was", migration 070): the refusal names the day the stretch ended, in
 * `params.date` and as `until`. Every write that takes a line's id asks it.
 */
export function refuseClosedLine(db, lineId) {
  const line = Number.isInteger(lineId) ? db.prepare("SELECT * FROM line WHERE id = ?").get(lineId) : null;
  if (!line || line.closed_at === null || line.closed_at === undefined) return;
  const next = db
    .prepare(
      `SELECT MIN(n.from_date) AS day FROM class_line r JOIN class_line n ON n.letters = r.letters AND n.entry = r.entry AND n.curriculum_id = r.curriculum_id AND n.from_date > r.from_date
       WHERE r.line_id = ?`
    )
    .get(lineId)?.day;
  const until = next ? dayBefore(next) : line.closed_at.slice(0, 10);
  const error = new ConflictError("exam.errors.takeover.ended", { date: dateParam(until) });
  error.until = until;
  throw error;
}

// ---------------------------------------------------------------- the places

/**
 * Where each block of curriculum `curriculumId` is taught in line `lineId`,
 * or with null for the school, and whether it is: a map from the block's id
 * to `{ id, title, position, grade, semester, school: { grade, semester },
 * moved, by, at, offered, taken, left, used }`, the blocks of the school's
 * standard in their order first within a semester, then the offered ones.
 *
 * `grade` and `semester` are the line's place when it holds one, else the
 * block's own; `school` is the block's own place, for an offered block the
 * one it is meant for. `moved` says that the line teaches a block of the
 * school's standard elsewhere, `by` and `at` who placed it and when.
 * `offered` says that the block stands outside the school's standard, `taken`
 * that the line takes such a block, `left` that it leaves a block of the
 * standard out, and `used` that the layer teaches the block: `offered ? taken
 * : !left`. The school uses its standard and nothing else.
 */
export function placesOf(db, curriculumId, lineId = null) {
  const places = new Map();
  if (curriculumId === null || curriculumId === undefined) return places;
  const ofLine = lineId !== null && lineId !== undefined && hasClassLayer(db);
  const offers = hasOffered(db);
  const own = new Map(
    ofLine
      ? db
          .prepare("SELECT t.block_id, t.grade, t.semester, t.by, t.at FROM line_block t JOIN curriculum_block b ON b.id = t.block_id WHERE b.curriculum_id = ? AND t.line_id = ?")
          .all(curriculumId, lineId)
          .map((row) => [row.block_id, row])
      : []
  );
  const leftOut = new Set(ofLine && offers ? db.prepare("SELECT t.block_id FROM line_block_left t JOIN curriculum_block b ON b.id = t.block_id WHERE b.curriculum_id = ? AND t.line_id = ?").all(curriculumId, lineId).map((row) => row.block_id) : []);
  // A database before migration 066 knows no grade yet: its blocks stand by semester alone.
  const graded = db.prepare("SELECT 1 FROM pragma_table_info('curriculum_block') WHERE name = 'grade'").get() !== undefined;
  for (const block of db.prepare(`SELECT * FROM curriculum_block WHERE curriculum_id = ? ORDER BY ${graded ? "grade, " : ""}semester, ${offers ? "offered, " : ""}position, id`).all(curriculumId)) {
    const departure = own.get(block.id) ?? null;
    const offered = block.offered === 1;
    const taken = offered && departure !== null;
    const left = !offered && leftOut.has(block.id);
    places.set(block.id, {
      id: block.id,
      title: block.title,
      position: block.position,
      grade: departure?.grade ?? block.grade,
      semester: departure?.semester ?? block.semester,
      school: { grade: block.grade, semester: block.semester },
      moved: !offered && departure !== null,
      by: departure?.by ?? null,
      at: departure?.at ?? null,
      offered,
      taken,
      left,
      used: offered ? taken : !left,
    });
  }
  return places;
}

/** The places of the blocks line `lineId` teaches (`placesOf` with `used`), or with null the school: what a class is taught. */
export function usedPlacesOf(db, curriculumId, lineId = null) {
  return new Map([...placesOf(db, curriculumId, lineId)].filter(([, place]) => place.used));
}

function blockRow(db, id) {
  const row = Number.isInteger(id) ? db.prepare("SELECT * FROM curriculum_block WHERE id = ?").get(id) : null;
  if (!row) throw new NotFoundError("exam.errors.curriculum.noBlock");
  return row;
}

/**
 * The weekly lessons programme `programmeId` - null for any - names for
 * curriculum `curriculumId` by grade, `[n1 … n5]`, in those of its tables
 * (`regulations`) that hold for a class that started in `years` (`{ from,
 * until }`, null for no bound): in each grade the most any of them names.
 * Null when the curriculum is a subject of none of them.
 */
export function lessonsIn(db, programmeId, curriculumId, years = { from: null, until: null }) {
  const programmes = programmeId !== null && programmeId !== undefined ? [programmeId] : db.prepare("SELECT id FROM programme ORDER BY id").all().map((row) => row.id);
  const found = programmes
    .flatMap((id) => tablesOf(db, id).filter((table) => overlaps(table, years)))
    .flatMap((table) => subjectsOfTable(db, table.id).filter((subject) => subject.curriculumId === curriculumId));
  return found.length === 0 ? null : boardGrades.map((grade, index) => Math.max(...found.map((subject) => subject.lessons[index])));
}

/**
 * Whether curriculum `curriculumId` is taught in `grade` (`class-curriculum`,
 * "The board shows where a line or a class departs from the school"): by
 * programme `programmeId` when one is named - a class's, or the one a line's
 * board is shown for -, else by any programme that holds the curriculum, in a
 * table that holds for a class of `years` (`lessonsIn`). A curriculum no
 * programme holds is taught in every grade of the board.
 */
function taughtIn(db, curriculumId, grade, programmeId, years) {
  const lessons = lessonsIn(db, programmeId, curriculumId, years);
  if (lessons === null && programmeId !== null && programmeId !== undefined) throw new NotFoundError("exam.errors.curriculum.noBlock");
  return lessons === null || lessons[grade - 1] > 0;
}

/** The line and the block of a write to a line's planning: the line's row, the block's and `years`, the starting years of the line's classes (`yearsOfLine`), refused for a block of another curriculum and for a subject programme `programmeId` does not hold. */
function lineAndBlock(db, lineId, blockId, programmeId) {
  const line = Number.isInteger(lineId) ? db.prepare("SELECT * FROM line WHERE id = ?").get(lineId) : null;
  if (!line) throw new NotFoundError("exam.errors.lines.none");
  refuseClosedLine(db, lineId);
  const block = blockRow(db, blockId);
  if (block.curriculum_id !== line.curriculum_id) throw new NotFoundError("exam.errors.curriculum.noBlock");
  const years = yearsOfLine(db, line);
  if (programmeId !== null && programmeId !== undefined && lessonsIn(db, programmeId, block.curriculum_id, years) === null) throw new NotFoundError("exam.errors.curriculum.noBlock");
  return { line, block, years };
}

/** A grade and semester a line may teach `block` in, as sent: refused outside the board and for a grade without lessons of the subject. */
function checkedPlace(db, block, place, programmeId, years) {
  const { grade, semester } = place ?? {};
  if (!boardGrades.includes(grade) || (semester !== 1 && semester !== 2)) throw new InvalidInputError("exam.errors.classCurriculum.place");
  if (!taughtIn(db, block.curriculum_id, grade, programmeId, years)) throw new InvalidInputError("exam.errors.classCurriculum.notTaught", { title: block.title, grade });
  return { grade, semester };
}

const writePlace = (db, lineId, blockId, { grade, semester }, username, at) =>
  db
    .prepare(
      `INSERT INTO line_block (line_id, block_id, grade, semester, by, at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (line_id, block_id) DO UPDATE SET grade = excluded.grade, semester = excluded.semester, by = excluded.by, at = excluded.at`
    )
    .run(lineId, blockId, grade, semester, username, at);

/**
 * Places block `blockId` in line `lineId` in `place`, `{ grade, semester }`,
 * or with null returns it to the school.
 *
 * For a block of the school's standard null takes the departure back, and so
 * does a place that is the school's: nothing is stored for it. For an offered
 * block (`subject-blocks`) a place takes the block - the line teaches it
 * there from now on, also where the block is meant for -, and null gives it
 * back.
 *
 * Refused for a block of another curriculum than the line's, and for a grade
 * without lessons of the subject (`taughtIn`, by `programmeId` when given).
 * Changes nothing in the block, for the school or for any other line, and
 * nothing of what the block covers in the line. Answers the block's entry of
 * `placesOf`.
 */
export function setLineBlock(db, lineId, blockId, place, { programmeId = null, username = null, at = now() } = {}) {
  const { block, years } = lineAndBlock(db, lineId, blockId, programmeId);
  const gone = () => db.prepare("DELETE FROM line_block WHERE line_id = ? AND block_id = ?").run(lineId, blockId);
  if (place === null || place === undefined) gone();
  else {
    const checked = checkedPlace(db, block, place, programmeId, years);
    if (block.offered !== 1 && checked.grade === block.grade && checked.semester === block.semester) gone();
    else writePlace(db, lineId, blockId, checked, username, at);
  }
  return placesOf(db, block.curriculum_id, lineId).get(blockId);
}

/**
 * Lets line `lineId` use block `blockId` or not (`subject-blocks`, design 2).
 *
 * `use` true takes an offered block, in `place` when given, else where the
 * line holds it already, else where it is meant for; and lets a block of the
 * school's standard that the line left out be taught again, where the line
 * had it. `use` false gives an offered block back, and leaves a block of the
 * school's standard out, keeping a place of its own the line holds for it.
 *
 * Nothing else changes: not the block's items, not what it covers in the
 * line, not a tick. Refused as `setLineBlock` is. Answers the block's entry
 * of `placesOf`.
 */
export function setLineBlockUse(db, lineId, blockId, use, { place = null, programmeId = null, username = null, at = now() } = {}) {
  if (typeof use !== "boolean") throw new InvalidInputError("exam.errors.subjectBlocks.use");
  const { block, years } = lineAndBlock(db, lineId, blockId, programmeId);
  if (!hasOffered(db)) throw new NotFoundError("exam.errors.curriculum.noBlock");
  const sent = place === null || place === undefined ? null : checkedPlace(db, block, place, programmeId, years);
  if (block.offered === 1) {
    if (!use) db.prepare("DELETE FROM line_block WHERE line_id = ? AND block_id = ?").run(lineId, blockId);
    else {
      const held = db.prepare("SELECT grade, semester FROM line_block WHERE line_id = ? AND block_id = ?").get(lineId, blockId);
      if (sent !== null || !held) writePlace(db, lineId, blockId, sent ?? checkedPlace(db, block, { grade: block.grade, semester: block.semester }, programmeId, years), username, at);
    }
  } else {
    if (use) db.prepare("DELETE FROM line_block_left WHERE line_id = ? AND block_id = ?").run(lineId, blockId);
    else db.prepare("INSERT OR IGNORE INTO line_block_left (line_id, block_id, by, at) VALUES (?, ?, ?, ?)").run(lineId, blockId, username, at);
    if (sent !== null) setLineBlock(db, lineId, blockId, sent, { programmeId, username, at });
  }
  return placesOf(db, block.curriculum_id, lineId).get(blockId);
}

// ------------------------------------------------- the pages a line uses

/** A page (`path`) or an online test (`setupId`) as a key within its block. */
const pageKey = (item) => (item.path !== null && item.path !== undefined ? `p ${item.path}` : `s ${item.setupId ?? item.setup_id}`);

/**
 * Which pages and online tests of each block of curriculum `curriculumId`
 * line `lineId` uses, or with null the school (`block-page-offers`, design
 * 4): a map from the block's id to `[{ path, setupId, offered, used, reason
 * }]`, each page and each online test once per block, in the block's order.
 *
 * `offered` says that the page is an offer in that block - standing there
 * twice, only when each of its items is one -, `used` that the layer counts
 * it: `offered ? the line takes it : the line does not leave it out`
 * (`line_item_use`, migration 071). `reason` is null for what is used, `left`
 * for a page of the standard the line leaves out and `notTaken` for an offer
 * it does not take. The school, and so a course whose class follows no line,
 * uses what is part of the standard and nothing else.
 *
 * This is the one reading of "does this line count this page". A course's
 * scope (`course-scope.js`), the board, the comparison of a takeover, the
 * curriculum's pages and the MCP tools all ask it. Text items and dividers
 * are neither and are not listed.
 */
export function itemUseOf(db, curriculumId, lineId = null) {
  const blocks = new Map();
  if (curriculumId === null || curriculumId === undefined) return blocks;
  const known = hasItemUse(db);
  // A database of an older schema (a migration's check stops there): no offers, and before online tests no `setup_id` either.
  const setups = known || db.prepare("SELECT 1 FROM pragma_table_info('curriculum_item') WHERE name = 'setup_id'").get() !== undefined;
  const rows = db
    .prepare(
      `SELECT i.block_id, i.path, ${setups ? "i.setup_id" : "NULL AS setup_id"}, ${known ? "i.offered" : "0 AS offered"} FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id
       WHERE b.curriculum_id = ? AND (i.kind = 'page'${setups ? " OR (i.path IS NULL AND i.setup_id IS NOT NULL)" : ""}) ORDER BY i.position, i.id`
    )
    .all(curriculumId);
  const departs = new Set(
    known && lineId !== null && lineId !== undefined
      ? db
          .prepare("SELECT block_id, path, setup_id FROM line_item_use WHERE line_id = ?")
          .all(lineId)
          .map((row) => `${row.block_id} ${pageKey(row)}`)
      : []
  );
  for (const row of rows) {
    const list = blocks.get(row.block_id) ?? [];
    const found = list.find((each) => each.path === row.path && each.setupId === row.setup_id);
    if (found) found.offered = found.offered && row.offered === 1;
    else list.push({ path: row.path, setupId: row.setup_id, offered: row.offered === 1 });
    blocks.set(row.block_id, list);
  }
  for (const [blockId, list] of blocks) {
    for (const item of list) {
      const departure = departs.has(`${blockId} ${pageKey(item)}`);
      item.used = item.offered ? departure : !departure;
      item.reason = item.used ? null : item.offered ? "notTaken" : "left";
    }
  }
  return blocks;
}

/** What `use` (`itemUseOf`) says of the page or online test `item` (`{ path }` or `{ setupId }`) in block `blockId`, or null for one the block does not hold. */
export function useIn(use, blockId, item) {
  const key = pageKey(item);
  return (use.get(blockId) ?? []).find((each) => pageKey(each) === key) ?? null;
}

/** A page or an online test as a refusal names it: the page's name without its position, an online test's title. */
export function pageTitle(db, item) {
  if (item.path !== null && item.path !== undefined) return parsePageName(path.posix.basename(String(item.path))).name;
  return db.prepare("SELECT title FROM planned_setup WHERE id = ?").get(item.setupId ?? item.setup_id ?? null)?.title ?? String(item.setupId ?? "");
}

const itemsMax = 200;

/**
 * Lets line `lineId` use the pages and online tests `items` of block
 * `blockId` or not (`block-page-offers`, design 2, 6). `items` are `[{ path
 * }]` and `[{ setupId }]`. `use` true takes an offer and uses a page of the
 * standard the line left out again; `use` false gives an offer back and
 * leaves a page of the standard out.
 *
 * All or nothing: a page or an online test the block does not hold is
 * refused and named, in `params.page` and as the list `items`. Refused for a
 * block of another curriculum and for the closed line of a stretch that
 * ended. Nothing else changes: not the item, its note, its ticks or its
 * setup, and nothing of what the block covers in the line. Answers what the
 * line then uses of the items sent, `[{ path, setupId, offered, used, reason
 * }]`.
 */
export function setLineItemUse(db, lineId, blockId, items, use, { username = null, at = now() } = {}) {
  if (typeof use !== "boolean") throw new InvalidInputError("exam.errors.pageOffers.use");
  const { block } = lineAndBlock(db, lineId, blockId, null);
  if (!hasItemUse(db)) throw new NotFoundError("exam.errors.curriculum.noBlock");
  if (!Array.isArray(items) || items.length === 0 || items.length > itemsMax) throw new InvalidInputError("exam.errors.pageOffers.items", { max: itemsMax });
  const sent = items.map((item) => {
    const corpusPath = typeof item?.path === "string" && item.path !== "" ? item.path : null;
    const setupId = corpusPath === null && Number.isInteger(item?.setupId) ? item.setupId : null;
    if (corpusPath === null && setupId === null) throw new InvalidInputError("exam.errors.pageOffers.items", { max: itemsMax });
    return { path: corpusPath, setupId };
  });
  const held = itemUseOf(db, block.curriculum_id, lineId);
  const strangers = sent.filter((item) => useIn(held, blockId, item) === null);
  if (strangers.length > 0) {
    const error = new NotFoundError("exam.errors.pageOffers.notInBlock", { page: strangers.map((item) => pageTitle(db, item)).join(", "), title: block.title });
    error.items = strangers;
    throw error;
  }
  inTransaction(db, () => {
    const take = db.prepare("INSERT OR IGNORE INTO line_item_use (line_id, block_id, path, setup_id, by, at) VALUES (?, ?, ?, ?, ?, ?)");
    const drop = db.prepare("DELETE FROM line_item_use WHERE line_id = ? AND block_id = ? AND path IS ? AND setup_id IS ?");
    for (const item of sent) {
      // A row is the departure: an offer taken, a page of the standard left out.
      if (useIn(held, blockId, item).offered === use) take.run(lineId, blockId, item.path, item.setupId, username, at);
      else drop.run(lineId, blockId, item.path, item.setupId);
    }
  });
  const after = itemUseOf(db, block.curriculum_id, lineId);
  return sent.map((item) => ({ ...useIn(after, blockId, item) }));
}

// ------------------------------------------------------------------ the needs

/** Every need there is, `[{ blockId, needsId }]`, or those of the blocks of `curriculumIds`: a need counts when either end is one of them. */
export function needsOf(db, curriculumIds = null) {
  if (!hasClassLayer(db)) return [];
  const rows = db.prepare("SELECT n.block_id AS blockId, n.needs_block_id AS needsId, a.curriculum_id AS ofBlock, b.curriculum_id AS ofNeeded FROM block_need n JOIN curriculum_block a ON a.id = n.block_id JOIN curriculum_block b ON b.id = n.needs_block_id ORDER BY n.block_id, n.needs_block_id").all();
  const within = curriculumIds === null ? null : new Set(curriculumIds);
  return rows.filter((row) => within === null || within.has(row.ofBlock) || within.has(row.ofNeeded)).map(({ blockId, needsId }) => ({ blockId, needsId }));
}

/**
 * The circle a need of `blockId` for `needsId` would close, as block ids from
 * `blockId` round to itself, or null: a way from `needsId` back to `blockId`
 * along what blocks need.
 */
function circleOf(needs, blockId, needsId) {
  const next = new Map();
  for (const need of needs) next.set(need.blockId, [...(next.get(need.blockId) ?? []), need.needsId]);
  const seen = new Set();
  const walk = (id, path) => {
    if (id === blockId) return path;
    if (seen.has(id)) return null;
    seen.add(id);
    for (const needed of next.get(id) ?? []) {
      const found = walk(needed, [...path, needed]);
      if (found) return found;
    }
    return null;
  };
  return walk(needsId, [blockId, needsId]);
}

/**
 * Replaces the blocks block `blockId` needs by `needsIds`, blocks of any
 * curriculum (`class-curriculum`, "A block names the blocks it needs"). All or
 * nothing: a block that needs itself, one that does not exist, one named
 * twice, and a need that would close a circle are refused, the last with the
 * blocks of the circle, by title in `params.blocks` and by id in `circle`.
 * Needs are the school's and hold for every class. Answers the ids it needs
 * afterwards.
 */
export function setBlockNeeds(db, blockId, needsIds, { username = null, at = now() } = {}) {
  const block = blockRow(db, blockId);
  if (!Array.isArray(needsIds) || needsIds.length > 50 || new Set(needsIds).size !== needsIds.length) throw new InvalidInputError("exam.errors.needs.list");
  for (const id of needsIds) {
    if (id === blockId) throw new InvalidInputError("exam.errors.needs.self", { title: block.title });
    blockRow(db, id);
  }
  // What the others need stays; this block's needs are checked one by one against it and against each other.
  const kept = needsOf(db).filter((need) => need.blockId !== blockId);
  for (const id of needsIds) {
    const circle = circleOf(kept, blockId, id);
    if (circle) {
      const title = db.prepare("SELECT title FROM curriculum_block WHERE id = ?");
      const error = new ConflictError("exam.errors.needs.circle", { blocks: circle.map((each) => title.get(each).title).join(" → ") });
      error.circle = circle;
      throw error;
    }
  }
  db.exec("SAVEPOINT block_needs");
  try {
    // A need that stays keeps who set it.
    const kept = new Map(db.prepare("SELECT needs_block_id, by, at FROM block_need WHERE block_id = ?").all(blockId).map((row) => [row.needs_block_id, row]));
    db.prepare("DELETE FROM block_need WHERE block_id = ?").run(blockId);
    const insert = db.prepare("INSERT INTO block_need (block_id, needs_block_id, by, at) VALUES (?, ?, ?, ?)");
    for (const id of needsIds) insert.run(blockId, id, kept.get(id)?.by ?? username, kept.get(id)?.at ?? at);
    db.exec("RELEASE block_needs");
  } catch (error) {
    db.exec("ROLLBACK TO block_needs");
    db.exec("RELEASE block_needs");
    throw error;
  }
  return [...needsIds];
}

/** What block `blockId` needs, as stored, for Undo. */
export function withBlockNeedsChange(db, blockId, change) {
  const read = () => db.prepare("SELECT needs_block_id FROM block_need WHERE block_id = ? ORDER BY needs_block_id").all(blockId).map((row) => row.needs_block_id);
  const rows = db.prepare("SELECT * FROM block_need WHERE block_id = ?").all(blockId).map((row) => ({ ...row }));
  const before = read();
  const answer = change();
  const after = JSON.stringify(read());
  if (after === JSON.stringify(before)) return { answer, restore: null };
  return {
    answer,
    restore() {
      if (JSON.stringify(read()) !== after) throw new ConflictError("exam.errors.undo.changed");
      const there = db.prepare("SELECT 1 FROM curriculum_block WHERE id = ?");
      setBlockNeeds(db, blockId, before.filter((id) => there.get(id)));
      const stamp = db.prepare("UPDATE block_need SET by = ?, at = ? WHERE block_id = ? AND needs_block_id = ?");
      for (const row of rows) stamp.run(row.by, row.at, row.block_id, row.needs_block_id);
    },
  };
}

/**
 * Where the needs stand for one layer (`class-curriculum`, `subject-blocks`):
 * `places` maps a block's id to its `{ grade, semester }` there - and, where
 * the layer chooses its blocks, `used` (`placesOf`) -, `needs` are `[{
 * blockId, needsId }]`. Answers `{ before, same, unused }`, each a list of
 * `{ blockId, needsId }`: `before` the blocks that stand in an earlier
 * semester than a block they need, `same` those in the same one, `unused`
 * the blocks the layer uses that need a block it does not use, each with
 * `reason`, `left` or `notTaken`. A need of a block the layer does not use is
 * told as none of them, and so is a need with an end `places` does not hold.
 */
export function needStates(places, needs) {
  const before = [];
  const same = [];
  const unused = [];
  for (const need of needs) {
    const block = places.get(need.blockId);
    const needed = places.get(need.needsId);
    if (!block || !needed || block.used === false) continue;
    if (needed.used === false) unused.push({ ...need, reason: needed.offered ? "notTaken" : "left" });
    else if (columnOf(block) < columnOf(needed)) before.push(need);
    else if (columnOf(block) === columnOf(needed)) same.push(need);
  }
  return { before, same, unused };
}

// ------------------------------------------------------- who teaches a subject

/** The class of the current school year that is the class over the years `cohort`: `{ id, name, grade, year }`, or null. */
export function currentClassOf(db, cohort) {
  const year = currentYear(db);
  return (year && classesOfCohort(db, cohort).find((each) => each.year.id === year.id)) ?? null;
}

/**
 * Whether `username` teaches the subject of curriculum `curriculumId` in the
 * class over the years `cohort` (class-curriculum design 7): the timetable of
 * a course that uses the curriculum, in the class of the current school year
 * that is this class, names them in a lesson. Without a timetable nobody
 * does.
 */
export function teachesIn(db, username, cohort, curriculumId) {
  const klass = currentClassOf(db, cohort);
  if (!klass || !username) return false;
  return (
    db
      .prepare("SELECT 1 FROM course k JOIN course_lesson_teacher t ON t.course_id = k.id WHERE k.class_id = ? AND k.curriculum_id = ? AND t.username = ? LIMIT 1")
      .get(klass.id, curriculumId, String(username).toLowerCase()) !== undefined
  );
}
