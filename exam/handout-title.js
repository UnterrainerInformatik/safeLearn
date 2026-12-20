/**
 * The title of a homework's or project's handout, and the column name that
 * follows it (`gradebook-sheet`, handout-named-bricks design D1, D2).
 *
 * A homework or project added or renamed with an empty name carries
 * `assessment.name_from_handout = 1`; its `name` is then the handout's title,
 * rewritten by `followHandout` after every write of a handout path. The name
 * stays the one stored name every reader shows (gradebook, students' grade
 * view, submission platform, MCP, lesson log).
 */

import path from "node:path";

import { parsePageName } from "../material-names.js";

/** The longest a column's name may be (`assessment.name`). */
const maxName = 100;

/** Separators a shared word prefix does not end in. */
const trailing = /[\s\-–—:/_,]+$/u;

/** A page's name by its path, as material names read it (`material-names`): without position and kind. */
function pageName(corpusPath) {
  return parsePageName(path.posix.basename(String(corpusPath))).name;
}

/** The title of a homework's handout `corpusPath`: its page's name; null without a handout. */
export function homeworkHandoutTitle(corpusPath) {
  if (corpusPath === null || corpusPath === undefined || corpusPath === "") return null;
  return pageName(corpusPath) || null;
}

/**
 * The title of a project's handouts `paths`, in group order: with two or
 * more, the leading whole words all their names share, without a trailing
 * separator; with nothing shared, or one handout, group 1's name. Null
 * without handouts.
 */
export function projectHandoutTitle(paths) {
  const names = (paths ?? []).filter((each) => each !== null && each !== undefined && each !== "").map(pageName);
  if (names.length === 0) return null;
  if (names.length === 1) return names[0] || null;
  const words = names.map((name) => name.split(/\s+/u).filter(Boolean));
  const shared = [];
  for (let index = 0; index < words[0].length; index++) {
    const word = words[0][index];
    if (!words.every((each) => each[index] === word)) break;
    shared.push(word);
  }
  const common = shared.join(" ").replace(trailing, "");
  return common || names[0] || null;
}

/**
 * A name as matching compares it (homework-due-element-and-matching D6): read
 * as a page name (`material-names`) without position and kind, lower case,
 * every run of spaces and punctuation dropped.
 */
function matchKey(text) {
  const name = parsePageName(String(text ?? "").trim()).name || String(text ?? "");
  return name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Whether a column's `name` matches a page's `title`, ignoring case, spaces and punctuation, position and kind. */
export function titleMatches(name, title) {
  const [left, right] = [matchKey(name), matchKey(title)];
  return left !== "" && left === right;
}

/** Whether the database knows names that follow the handout yet (migration 052). */
export function hasFlag(db) {
  return db.prepare("SELECT 1 FROM pragma_table_info('assessment') WHERE name = 'name_from_handout'").get() !== undefined;
}

/** The current handout title of the homework or project `row` (`{ id, kind }`), or null. */
export function handoutTitleOf(db, row) {
  if (row.kind === "homework") {
    const handout = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'homework_handout'").get()
      ? db.prepare("SELECT path FROM homework_handout WHERE assessment_id = ?").get(row.id)
      : null;
    return homeworkHandoutTitle(handout?.path ?? null);
  }
  if (row.kind === "project") {
    const tables = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'project_handout'").get();
    const paths = tables ? db.prepare("SELECT path FROM project_handout WHERE assessment_id = ? ORDER BY position").all(row.id).map((each) => each.path) : [];
    return projectHandoutTitle(paths);
  }
  return null;
}

/** A title cut to the column's limit, by characters. */
export function asColumnName(title) {
  return [...title].slice(0, maxName).join("");
}

/**
 * Renames the homework or project `assessmentId` after its handout when its
 * name follows it (design D2). Without a handout the name keeps its last
 * title. Answers whether the name changed.
 */
export function followHandout(db, assessmentId) {
  if (!hasFlag(db)) return false;
  const row = db.prepare("SELECT id, kind, name, name_from_handout FROM assessment WHERE id = ?").get(assessmentId);
  if (!row || row.name_from_handout !== 1) return false;
  const title = handoutTitleOf(db, row);
  if (title === null) return false;
  const name = asColumnName(title);
  if (name === row.name) return false;
  db.prepare("UPDATE assessment SET name = ? WHERE id = ?").run(name, row.id);
  return true;
}
