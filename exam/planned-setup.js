/**
 * The planned graded work of a curriculum (`planned-assessments`,
 * assessments-from-planning design D1, D2, D5): which pages are graded work,
 * the settings a planned item carries for every class, the units and usable
 * questions of an online test, and what of it is still open before a course
 * is involved.
 *
 * Settings are kept by curriculum and page (`planned_setup`), not by item, so
 * the same page has the same settings wherever it stands; an online test has
 * no page and is found by its title. No row means defaults. What a course
 * does with a planned item is `planned.js`'s.
 */

import fs from "node:fs";
import path from "node:path";

import { mdFilesDirStructure, parseFirstLineForPermissions, splitFrontmatter, stripComments } from "../obsidian.js";
import { parseFolderName, parsePageName } from "../material-names.js";
import { minutesFor } from "./client/question-time.js";
import { ConflictError, InvalidInputError, NotFoundError } from "./classes.js";
import { handoutResolves } from "./handout.js";
import { titleMatches } from "./handout-title.js";

/** The page kinds (`material-names`) that are graded work, and the type each one becomes. */
const kindOfPage = Object.freeze({ HW: "homework", STST: "shorttest", MTST: "test", PROJ: "project" });

/** The types of planned graded work, the online test - which has no page - last. */
export const plannedKinds = Object.freeze([...Object.values(kindOfPage), "onlinetest"]);

/** The types that are a test with a sitting. */
export const testLike = Object.freeze(["shorttest", "test", "onlinetest"]);

/** What a type takes when its item names no duration or length: minutes, days for a project; a test lasts to the end of its lessons. */
export const plannedDefaults = Object.freeze({ shorttest: 20, onlinetest: 10, project: 28 });

/** The type of graded work the page `corpusPath` is by its kind, or null for any other page. */
export function plannedKindOf(corpusPath) {
  if (typeof corpusPath !== "string" || corpusPath === "") return null;
  return kindOfPage[parsePageName(path.posix.basename(corpusPath)).kind] ?? null;
}

/** Whether the database knows planned graded work yet (migration 056). */
export function hasPlanned(db) {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'planned_setup'").get() !== undefined;
}

// ------------------------------------------------------------------ the file

const contents = new Map();

/**
 * Whether the page `corpusPath` holds anything to work on (D5): `missing`,
 * `empty` - nothing besides front matter, directives, headings and comments -
 * or `filled`. Remembered by the file's modification time, since a lesson log
 * is read often.
 */
export function pageContent(corpusPath) {
  if (!handoutResolves(corpusPath)) return "missing";
  const file = mdFilesDirStructure[corpusPath].absolutePath;
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return "missing";
  }
  const known = contents.get(file);
  if (known && known.mtimeMs === stat.mtimeMs && known.size === stat.size) return known.state;
  let body = splitFrontmatter(fs.readFileSync(file, "utf8"), file).body;
  if (parseFirstLineForPermissions(body.split("\n", 1)[0].replace(/\r$/, "")) !== null) body = body.split("\n").slice(1).join("\n");
  const text = stripComments(body)
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")
    .some((line) => line.trim() !== "" && !/^\s*(#{1,6}(\s|$)|@@@)/.test(line));
  const state = text ? "filled" : "empty";
  contents.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, state });
  return state;
}

// ------------------------------------------------------------- the questions

/** Every category in the tree's order from top to bottom: `[{ id, parentId, position, names: { de, en }, path: { de, en } }]`. */
function categoriesInOrder(db) {
  const rows = db.prepare("SELECT id, parent_id AS parentId, name_de AS de, name_en AS en FROM question_category ORDER BY position, id").all();
  const childrenOf = new Map();
  for (const row of rows) {
    if (!childrenOf.has(row.parentId)) childrenOf.set(row.parentId, []);
    childrenOf.get(row.parentId).push(row);
  }
  const found = [];
  const walk = (parentId, above) => {
    for (const row of childrenOf.get(parentId) ?? []) {
      const category = { id: row.id, parentId, names: { de: row.de, en: row.en }, path: { de: [...above.de, row.de], en: [...above.en, row.en] }, ancestors: [...above.ancestors, row.id] };
      found.push(category);
      walk(row.id, { de: category.path.de, en: category.path.en, ancestors: category.ancestors });
    }
  };
  walk(null, { de: [], en: [], ancestors: [] });
  return found;
}

/**
 * The usable questions of the categories `categoryIds` and those below them:
 * neither retired nor free text, each once, in the order of categories and
 * questions. Answers their ids.
 */
export function usableQuestions(db, categoryIds) {
  const chosen = new Set(categoryIds);
  if (chosen.size === 0) return [];
  const questions = db.prepare("SELECT id FROM question WHERE category_id = ? AND retired = 0 AND type <> 'freetext' ORDER BY position, id");
  return categoriesInOrder(db)
    .filter((category) => category.ancestors.some((id) => chosen.has(id)))
    .flatMap((category) => questions.all(category.id).map((row) => row.id));
}

/** The units of an online test as read: `[{ categoryId, path: { de, en }, questions }]` in the pool's order. */
function unitsOf(db, setupId) {
  const chosen = new Set(db.prepare("SELECT category_id FROM planned_setup_category WHERE setup_id = ?").all(setupId).map((row) => row.category_id));
  if (chosen.size === 0) return [];
  return categoriesInOrder(db)
    .filter((category) => chosen.has(category.id))
    .map((category) => ({ categoryId: category.id, path: category.path, questions: usableQuestions(db, [category.id]).length }));
}

/** The ids of the units of setup `setupId`. */
export function unitIds(db, setupId) {
  return db.prepare("SELECT category_id FROM planned_setup_category WHERE setup_id = ? ORDER BY category_id").all(setupId).map((row) => row.category_id);
}

/** Whether a folder and a category carry the same name, position aside. */
const sameFolder = (folder, names) => [names.de, names.en].some((name) => titleMatches(parseFolderName(name).name, parseFolderName(folder).name));

/** Whether a presentation and a category are the same unit: the same number, or without one on either side the same title. */
function sameUnit(page, names) {
  return [names.de, names.en].some((name) => {
    const unit = parseFolderName(name);
    return unit.position !== null && page.position !== null ? unit.position === page.position : titleMatches(unit.name, page.name);
  });
}

/**
 * The presentations of curriculum `curriculumId` - or its pages of other
 * `kinds` - with their category of the
 * question pool: the one whose place matches the page's year, topic folder
 * and unit number (D6). A page without one is left out, and one `wanted`
 * refuses by its path. Answers `{ categories, units }`, `categories` the
 * pool's in order and `units` `[{ blockId, itemId, path, title, category }]`
 * in the curriculum's order.
 */
export function presentationUnits(db, curriculumId, wanted = () => true, kinds = ["PRES"]) {
  const pages = db
    .prepare(
      `SELECT i.id, i.block_id, i.path FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id
       WHERE b.curriculum_id = ? AND i.kind = 'page' ORDER BY b.semester, b.position, i.position, i.id`
    )
    .all(curriculumId)
    .filter((row) => wanted(row.path))
    .map((row) => ({ ...row, page: parsePageName(path.posix.basename(row.path)), folders: row.path.split("/").slice(0, -1) }))
    .filter((row) => kinds.includes(row.page.kind) && row.folders.length >= 2);
  if (pages.length === 0) return { categories: [], units: [] };
  const categories = categoriesInOrder(db);
  const byId = new Map(categories.map((category) => [category.id, category]));
  const units = pages.flatMap((row) => {
    const [year, topic] = row.folders.slice(-2);
    const category = categories.find((each) => {
      if (each.ancestors.length < 3) return false;
      const [yearId, topicId] = each.ancestors.slice(-3);
      return sameFolder(year, byId.get(yearId).names) && sameFolder(topic, byId.get(topicId).names) && sameUnit(row.page, each.names);
    });
    return category ? [{ blockId: row.block_id, itemId: row.id, path: row.path, title: row.page.name, category }] : [];
  });
  return { categories, units };
}

/**
 * The categories proposed as units of an online test (D6), from the
 * curriculum's presentations: `[{ blockId, itemId, title, categoryId, path,
 * questions }]` in the curriculum's order; nothing is stored.
 */
export function proposedUnits(db, curriculumId) {
  return presentationUnits(db, curriculumId).units.map(({ blockId, itemId, title, category }) => ({
    blockId,
    itemId,
    title,
    categoryId: category.id,
    path: category.path,
    questions: usableQuestions(db, [category.id]).length,
  }));
}

// ------------------------------------------------------------ the settings

/** The stored settings of the page `corpusPath` in curriculum `curriculumId`, or null for defaults. */
export function setupOfPage(db, curriculumId, corpusPath) {
  if (curriculumId === null || curriculumId === undefined || !hasPlanned(db)) return null;
  return db.prepare("SELECT * FROM planned_setup WHERE curriculum_id = ? AND path = ?").get(curriculumId, corpusPath) ?? null;
}

/** The settings row `id`, or null. */
export function setupRow(db, id) {
  if (id === null || id === undefined || !hasPlanned(db)) return null;
  return db.prepare("SELECT * FROM planned_setup WHERE id = ?").get(id) ?? null;
}

/** An online test's title: trimmed, control characters as spaces, 1 to 200 characters. */
export function checkedTestTitle(value, key = "exam.errors.planned.title") {
  const text = typeof value === "string" ? value.replace(/\p{Cc}+/gu, " ").trim() : "";
  if (text === "" || [...text].length > 200) throw new InvalidInputError(key);
  return text;
}

/** A template as typed: trimmed, at most 200 characters, null for none. Whether it exists is the platform's to say. */
function checkedTemplate(value) {
  if (value === null) return null;
  if (typeof value !== "string" || value.trim().length > 200) throw new InvalidInputError("exam.errors.submission.templateFormat");
  return value.trim() || null;
}

/** A whole number from 1 to `max`, or null for the default; refused with `key` otherwise. */
function checkedNumber(value, max, key) {
  if (value === null || value === "") return null;
  if (!Number.isInteger(value) || value < 1 || value > max) throw new InvalidInputError(key);
  return value;
}

/** The categories `value` names, each once; refused when one is unknown. */
export function checkedUnits(db, value) {
  if (!Array.isArray(value) || !value.every((id) => Number.isInteger(id) && id > 0)) throw new InvalidInputError("exam.errors.planned.units");
  const known = db.prepare("SELECT 1 FROM question_category WHERE id = ?");
  const missing = value.find((id) => !known.get(id));
  if (missing !== undefined) throw new InvalidInputError("exam.errors.planned.noUnit", { id: String(missing) });
  return [...new Set(value)];
}

/** What of `input` changes settings of `kind`, checked: the columns to write, and `units` when sent. */
export function checkedSettings(db, kind, input = {}) {
  const columns = {};
  if (input.template !== undefined) {
    if (kind === "onlinetest" && input.template !== null) throw new InvalidInputError("exam.errors.planned.noTemplate");
    columns.template = checkedTemplate(input.template);
  }
  if (input.durationMinutes !== undefined) {
    if (!testLike.includes(kind) && input.durationMinutes !== null) throw new InvalidInputError("exam.errors.planned.noDuration");
    columns.duration_min = checkedNumber(input.durationMinutes, 600, "exam.errors.tests.durationMinutes");
  }
  if (input.lengthDays !== undefined) {
    if (kind !== "project" && input.lengthDays !== null) throw new InvalidInputError("exam.errors.planned.noLength");
    columns.length_days = checkedNumber(input.lengthDays, 366, "exam.errors.planned.length");
  }
  if (input.categoryIds !== undefined && kind !== "onlinetest") throw new InvalidInputError("exam.errors.planned.unitsOnlyOnline");
  return { columns, units: input.categoryIds === undefined ? null : checkedUnits(db, input.categoryIds) };
}

/** Writes checked settings into the row `id`. Inside the caller's transaction. */
function writeSettings(db, id, { columns, units }) {
  for (const [column, value] of Object.entries(columns)) db.prepare(`UPDATE planned_setup SET ${column} = ? WHERE id = ?`).run(value, id);
  if (units === null) return;
  db.prepare("DELETE FROM planned_setup_category WHERE setup_id = ?").run(id);
  const add = db.prepare("INSERT INTO planned_setup_category (setup_id, category_id) VALUES (?, ?)");
  for (const categoryId of units) add.run(id, categoryId);
}

/**
 * The online test `title` of curriculum `curriculumId`, found whatever its
 * capitalization or made anew; `settings` (`checkedSettings`) are written when
 * given. Inside the caller's transaction. Answers its id.
 */
export function onlineTestSetup(db, curriculumId, title, settings = null) {
  const found = db.prepare("SELECT id, title FROM planned_setup WHERE curriculum_id = ? AND kind = 'onlinetest' AND title = ?").get(curriculumId, title);
  const id = found ? found.id : Number(db.prepare("INSERT INTO planned_setup (curriculum_id, kind, title) VALUES (?, 'onlinetest', ?)").run(curriculumId, title).lastInsertRowid);
  if (found && found.title !== title) renameTest(db, id, title);
  if (settings) writeSettings(db, id, settings);
  return id;
}

/** Whether an item of curriculum `curriculumId` is the online test `title` already. */
export function onlineTestInUse(db, curriculumId, title) {
  return (
    db
      .prepare(
        `SELECT 1 FROM planned_setup s JOIN curriculum_item i ON i.setup_id = s.id JOIN curriculum_block b ON b.id = i.block_id AND b.curriculum_id = s.curriculum_id
         WHERE s.curriculum_id = ? AND s.kind = 'onlinetest' AND s.title = ?`
      )
      .get(curriculumId, title) !== undefined
  );
}

/** Gives the online test `id` the title `title` wherever it stands: its settings, items, lesson plan entries and waiting bricks of open years. */
function renameTest(db, id, title) {
  db.prepare("UPDATE planned_setup SET title = ? WHERE id = ?").run(title, id);
  for (const table of ["curriculum_item", "forecast_entry"]) db.prepare(`UPDATE ${table} SET text = ? WHERE setup_id = ?`).run(title, id);
  db.prepare(
    `UPDATE plan_entry SET text = ? WHERE setup_id = ? AND awaits IS NOT NULL AND course_id IN
       (SELECT k.id FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE y.closed_at IS NULL)`
  ).run(title, id);
}

/** Changes the title of the online test `id` of its curriculum; refused when another one has it. */
export function renameOnlineTest(db, id, value) {
  const setup = setupRow(db, id);
  if (!setup || setup.kind !== "onlinetest") throw new NotFoundError("exam.errors.planned.noItem");
  const title = checkedTestTitle(value);
  if (db.prepare("SELECT 1 FROM planned_setup WHERE curriculum_id = ? AND title = ? AND id <> ?").get(setup.curriculum_id, title, id)) {
    throw new ConflictError("exam.errors.planned.titleTaken", { title });
  }
  renameTest(db, id, title);
}

/** Whether the page `corpusPath` stands in curriculum `curriculumId`: in a block or in one of its lesson plans. */
function holdsPage(db, curriculumId, corpusPath) {
  return (
    db
      .prepare(
        `SELECT 1 FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id WHERE b.curriculum_id = ? AND i.path = ?
         UNION ALL SELECT 1 FROM forecast_entry e JOIN forecast_lesson l ON l.id = e.lesson_id JOIN forecast f ON f.id = l.forecast_id WHERE f.curriculum_id = ? AND e.path = ? LIMIT 1`
      )
      .get(curriculumId, corpusPath, curriculumId, corpusPath) !== undefined
  );
}

/**
 * Gives a planned item another file (D6): `newPath` takes the place of
 * `corpusPath` in the whole curriculum - its items, its lesson plans' entries,
 * its settings and what the open courses that use it did with it or let wait.
 * Settings the new type does not have go. Graded work created already keeps
 * its own handout. Refused for a page that is no graded work, one the
 * curriculum holds already, and while a due element hangs on a homework that
 * would be none any more.
 */
function changePage(db, curriculumId, corpusPath, newPath) {
  const kind = plannedKindOf(newPath);
  if (!kind || !handoutResolves(newPath)) throw new InvalidInputError("exam.errors.planned.page");
  if (holdsPage(db, curriculumId, newPath)) throw new ConflictError("exam.errors.planned.pageTaken", { path: newPath });
  const lessons = "SELECT l.id FROM forecast_lesson l JOIN forecast f ON f.id = l.forecast_id WHERE f.curriculum_id = ?";
  if (kind !== "homework" && db.prepare(`SELECT 1 FROM forecast_entry WHERE role = 'due' AND path = ? AND lesson_id IN (${lessons})`).get(corpusPath, curriculumId)) {
    throw new ConflictError("exam.errors.planned.pageDue");
  }
  const courses = "SELECT k.id FROM course k JOIN class c ON c.id = k.class_id JOIN school_year y ON y.id = c.school_year_id WHERE k.curriculum_id = ? AND y.closed_at IS NULL";
  db.prepare("UPDATE curriculum_item SET path = ? WHERE kind = 'page' AND path = ? AND block_id IN (SELECT id FROM curriculum_block WHERE curriculum_id = ?)").run(newPath, corpusPath, curriculumId);
  db.prepare(`UPDATE forecast_entry SET path = ? WHERE path = ? AND lesson_id IN (${lessons})`).run(newPath, corpusPath, curriculumId);
  db.prepare(`UPDATE plan_entry SET path = ?, awaits = ? WHERE path = ? AND awaits IS NOT NULL AND course_id IN (${courses})`).run(newPath, kind, corpusPath, curriculumId);
  db.prepare(`UPDATE OR IGNORE course_planned SET path = ? WHERE path = ? AND course_id IN (${courses})`).run(newPath, corpusPath, curriculumId);
  // A setup of the new page without an item is a leftover: this item's settings stand.
  db.prepare("DELETE FROM planned_setup WHERE curriculum_id = ? AND path = ?").run(curriculumId, newPath);
  db.prepare("UPDATE planned_setup SET path = ? WHERE curriculum_id = ? AND path = ?").run(newPath, curriculumId, corpusPath);
  if (!testLike.includes(kind)) db.prepare("UPDATE planned_setup SET duration_min = NULL WHERE curriculum_id = ? AND path = ?").run(curriculumId, newPath);
  if (kind !== "project") db.prepare("UPDATE planned_setup SET length_days = NULL WHERE curriculum_id = ? AND path = ?").run(curriculumId, newPath);
}

/**
 * One item of curriculum `curriculumId` names the page `newPath` instead of
 * `corpusPath` (planning-page-insights D10): the settings stay with
 * `corpusPath` for every other place that names it, and `newPath` gets a copy
 * when it is graded work of the same type without settings here. Inside the
 * caller's transaction, before the item is written.
 */
export function copySetup(db, curriculumId, corpusPath, newPath) {
  const kind = plannedKindOf(newPath);
  const setup = setupOfPage(db, curriculumId, corpusPath);
  if (!setup || kind === null || kind !== plannedKindOf(corpusPath) || setupOfPage(db, curriculumId, newPath)) return;
  db.prepare("INSERT INTO planned_setup (curriculum_id, kind, path, template, duration_min, length_days) VALUES (?, 'page', ?, ?, ?, ?)").run(curriculumId, newPath, setup.template, setup.duration_min, setup.length_days);
}

/**
 * Changes the settings of one planned item of curriculum `curriculumId`
 * (D10), named by its page `path` or, for an online test, its `setupId`:
 * `template`, `durationMinutes`, `lengthDays`, `title` and `categoryIds`, each
 * only when sent. Work created already stays as it is. Inside the caller's
 * transaction. Answers the item's settings as `setupView` reads them.
 */
export function changeSetup(db, curriculumId, { path: corpusPath, setupId, title, newPath, ...input } = {}) {
  if (setupId !== undefined && setupId !== null) {
    const row = Number.isInteger(setupId) ? setupRow(db, setupId) : null;
    if (!row || row.curriculum_id !== curriculumId || row.kind !== "onlinetest") throw new NotFoundError("exam.errors.planned.noItem");
    const settings = checkedSettings(db, "onlinetest", input);
    if (title !== undefined) renameOnlineTest(db, setupId, title);
    writeSettings(db, setupId, settings);
    return setupView(db, { setupId });
  }
  const kind = plannedKindOf(corpusPath);
  if (!kind || !holdsPage(db, curriculumId, corpusPath)) throw new NotFoundError("exam.errors.planned.noItem");
  if (newPath !== undefined && newPath !== corpusPath) {
    changePage(db, curriculumId, corpusPath, newPath);
    return changeSetup(db, curriculumId, { path: newPath, title, ...input });
  }
  if (title !== undefined) throw new InvalidInputError("exam.errors.planned.titleOnlyOnline");
  const settings = checkedSettings(db, kind, input);
  db.prepare("INSERT INTO planned_setup (curriculum_id, kind, path) VALUES (?, 'page', ?) ON CONFLICT (curriculum_id, path) DO NOTHING").run(curriculumId, corpusPath);
  writeSettings(db, setupOfPage(db, curriculumId, corpusPath).id, settings);
  return setupView(db, { curriculumId, path: corpusPath });
}

/**
 * Deletes the settings of curriculum `curriculumId` no item and no lesson
 * plan entry names any more, by page or as an online test; one a brick still
 * waits with in an open course stays until that brick goes. Called after
 * every change that removes items or entries, inside its transaction.
 */
export function sweepSetups(db, curriculumId) {
  if (!hasPlanned(db)) return;
  db.prepare(
    `DELETE FROM planned_setup WHERE curriculum_id = ?1
       AND NOT EXISTS (SELECT 1 FROM curriculum_item i JOIN curriculum_block b ON b.id = i.block_id
                       WHERE b.curriculum_id = ?1 AND (i.setup_id = planned_setup.id OR i.path = planned_setup.path))
       AND NOT EXISTS (SELECT 1 FROM forecast_entry e JOIN forecast_lesson l ON l.id = e.lesson_id JOIN forecast f ON f.id = l.forecast_id
                       WHERE f.curriculum_id = ?1 AND (e.setup_id = planned_setup.id OR e.path = planned_setup.path))
       AND NOT EXISTS (SELECT 1 FROM plan_entry p WHERE p.awaits IS NOT NULL AND p.setup_id = planned_setup.id)`
  ).run(curriculumId);
}

/** Whether online tests can carry competences yet (migration 062). */
const hasTicks = (db) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'competence_setup'").get() !== undefined;

/** The curriculum's settings with their units and own competences, every column, for Undo. */
export function setupRows(db, curriculumId) {
  if (!hasPlanned(db)) return { setups: [], units: [], ticks: [] };
  return {
    // The online tests' own competences go with their settings (curriculum-competences D2).
    ticks: hasTicks(db)
      ? db
          .prepare("SELECT t.* FROM competence_setup t JOIN planned_setup s ON s.id = t.setup_id WHERE s.curriculum_id = ? ORDER BY t.setup_id, t.competence_id")
          .all(curriculumId)
          .map((row) => ({ ...row }))
      : [],
    setups: db.prepare("SELECT * FROM planned_setup WHERE curriculum_id = ? ORDER BY id").all(curriculumId).map((row) => ({ ...row })),
    units: db
      .prepare("SELECT c.* FROM planned_setup_category c JOIN planned_setup s ON s.id = c.setup_id WHERE s.curriculum_id = ? ORDER BY c.setup_id, c.category_id")
      .all(curriculumId)
      .map((row) => ({ ...row })),
  };
}

/** Puts back the settings `before` (`setupRows`) a removal swept; what is there now stays as it is. Inside the caller's transaction. */
export function restoreSetups(db, before) {
  const back = new Set();
  for (const row of before.setups) {
    if (setupRow(db, row.id)) continue;
    // The page or the title has settings of its own again: those stand.
    const taken = db.prepare("SELECT 1 FROM planned_setup WHERE curriculum_id = ? AND (path = ? OR title = ?)").get(row.curriculum_id, row.path, row.title);
    if (taken) continue;
    const columns = Object.keys(row);
    db.prepare(`INSERT INTO planned_setup (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`).run(...Object.values(row));
    back.add(row.id);
  }
  const known = db.prepare("SELECT 1 FROM question_category WHERE id = ?");
  for (const row of before.units) {
    if (back.has(row.setup_id) && known.get(row.category_id)) db.prepare("INSERT INTO planned_setup_category (setup_id, category_id) VALUES (?, ?)").run(row.setup_id, row.category_id);
  }
  for (const row of before.ticks ?? []) {
    if (back.has(row.setup_id) && db.prepare("SELECT 1 FROM competence WHERE id = ?").get(row.competence_id)) {
      db.prepare("INSERT INTO competence_setup (competence_id, setup_id) VALUES (?, ?)").run(row.competence_id, row.setup_id);
    }
  }
}

// ------------------------------------------------------------------ reading

/**
 * The settings of a planned item as every page reads them, by its page
 * (`curriculumId`, `path`) or its `setupId`: `{ template, durationMinutes,
 * lengthDays }`, null for a default, and for an online test `setupId`, its
 * `title` and `units`.
 */
export function setupView(db, { curriculumId = null, path: corpusPath = null, setupId = null }) {
  const row = setupId !== null ? setupRow(db, setupId) : setupOfPage(db, curriculumId, corpusPath);
  const settings = { template: row?.template ?? null, durationMinutes: row?.duration_min ?? null, lengthDays: row?.length_days ?? null };
  if (setupId === null) return settings;
  return { setupId, title: row?.title ?? null, ...settings, units: row ? unitsOf(db, setupId) : [] };
}

/** The open point "too many questions" for `questions` in `minutes`, or none (D5). */
export function questionsMany(questions, minutes) {
  const fitting = minutesFor(questions);
  return fitting > minutes ? [{ key: "questions-many", params: { count: questions, minutes, fitting } }] : [];
}

/** The open points of the page `corpusPath`: missing, or without anything to work on. */
export function pagePoints(corpusPath) {
  const state = pageContent(corpusPath);
  return state === "filled" ? [] : [{ key: `file-${state}`, params: { path: corpusPath } }];
}

/** `{ ready, open }` of a list of open points. */
export const readinessFrom = (open) => ({ ready: open.length === 0, open });

/**
 * What is open on a planned item before a course is involved (D5):
 * `{ ready, open: [{ key, params }] }`, from its type, page and `setup`
 * (`setupView`). Never stored.
 */
export function plannedReadiness({ kind, path: corpusPath = null, setup }) {
  if (kind !== "onlinetest") {
    const duration = kind === "test" && setup.durationMinutes === null ? [{ key: "duration", params: {} }] : [];
    return readinessFrom([...pagePoints(corpusPath), ...duration]);
  }
  if (setup.units.length === 0) return readinessFrom([{ key: "units-missing", params: {} }]);
  const questions = setup.usable ?? 0;
  if (questions === 0) return readinessFrom([{ key: "questions-missing", params: { units: setup.units.map((unit) => unit.path.en.join(" / ")).join(", ") } }]);
  return readinessFrom(questionsMany(questions, setup.durationMinutes ?? plannedDefaults.onlinetest));
}

/**
 * A planned item as an item of the curriculum, an entry of a lesson plan and
 * a brick of a lesson log carry it: `{ graded, setup, readiness }`, or
 * nothing for any other page. `setupId` names an online test.
 */
export function plannedFields(db, curriculumId, { path: corpusPath = null, setupId = null }) {
  const kind = setupId !== null ? "onlinetest" : plannedKindOf(corpusPath);
  if (!kind || !hasPlanned(db)) return {};
  const setup = setupView(db, { curriculumId, path: corpusPath, setupId });
  // Two units may share questions: they count once.
  if (kind === "onlinetest") setup.usable = usableQuestions(db, setup.units.map((unit) => unit.categoryId)).length;
  return { graded: kind, setup, readiness: plannedReadiness({ kind, path: corpusPath, setup }) };
}

// ------------------------------------------------------- what a course did

/**
 * What course `courseId` did with the planned items (D2, D7): its
 * `course_planned` rows, `created` or `skipped`. A row of work deleted since
 * is gone with it.
 */
export function coursePlanned(db, courseId) {
  if (!hasPlanned(db)) return [];
  return db.prepare("SELECT * FROM course_planned WHERE course_id = ? ORDER BY id").all(courseId).map((row) => ({ ...row }));
}

/** The row of course `courseId` for a page or an online test, or null. */
export function coursePlannedOf(db, courseId, { path: corpusPath = null, setupId = null }) {
  return coursePlanned(db, courseId).find((row) => (setupId !== null ? row.setup_id === setupId : row.path === corpusPath)) ?? null;
}

/** Writes down that the course created or skipped a planned item, in place of what stood there. Inside the caller's transaction. Answers the row's id. */
export function rememberPlanned(db, courseId, { path: corpusPath = null, setupId = null, state, kind, assessmentId = null, testId = null, lineage = null }) {
  if (!hasPlanned(db)) return null;
  forgetPlanned(db, courseId, { path: corpusPath, setupId });
  return Number(
    db
      .prepare("INSERT INTO course_planned (course_id, path, setup_id, state, kind, assessment_id, test_id, lineage) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(courseId, setupId === null ? corpusPath : null, setupId, state, kind, assessmentId, testId, lineage).lastInsertRowid
  );
}

/** Forgets what the course did with a planned item. Inside the caller's transaction. */
export function forgetPlanned(db, courseId, { path: corpusPath = null, setupId = null }) {
  if (!hasPlanned(db)) return;
  if (setupId !== null) db.prepare("DELETE FROM course_planned WHERE course_id = ? AND setup_id = ?").run(courseId, setupId);
  else db.prepare("DELETE FROM course_planned WHERE course_id = ? AND path = ?").run(courseId, corpusPath);
}

/** The handout paths of every homework, offline test and project of course `courseId` (D4). */
export function gradedHandoutPaths(db, courseId) {
  const has = (table) => db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !== undefined;
  const read = (sql) => db.prepare(sql).all(courseId).map((row) => row.path);
  return new Set([
    ...(has("homework_handout") ? read("SELECT h.path FROM homework_handout h JOIN assessment a ON a.id = h.assessment_id WHERE a.course_id = ? AND a.kind = 'homework' AND h.path IS NOT NULL") : []),
    ...(has("project_handout") ? read("SELECT h.path FROM project_handout h JOIN assessment a ON a.id = h.assessment_id WHERE a.course_id = ?") : []),
    ...["handout_a", "handout_b"].flatMap((column) => read(`SELECT ${column} AS path FROM test WHERE course_id = ? AND kind = 'offline' AND ${column} IS NOT NULL`)),
  ]);
}
