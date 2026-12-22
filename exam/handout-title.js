/**
 * The title of a homework's, project's or offline test's handout, and the
 * name that follows it (`gradebook-sheet`, handout-named-bricks design D1,
 * D2; `offline-test`, offline-test-named-by-handout design D1, D2).
 *
 * A homework or project added or renamed with an empty name carries
 * `assessment.name_from_handout = 1`; its `name` is then the handout's title,
 * rewritten by `followHandout` after every write of a handout path. The name
 * stays the one stored name every reader shows (gradebook, students' grade
 * view, submission platform, MCP, lesson log).
 *
 * An offline test that is not on paper follows the same way, by the flag of
 * its column: its title is that of its handouts A and B as a project's, and
 * `followHandout` writes it to the column and to `test.name` alike.
 */

import path from "node:path";

import { parsePageName } from "../material-names.js";

/** The longest a column's name may be (`assessment.name`). */
const maxName = 100;

/** The longest a test's name may be (`test.name`); a following test's column is cut to it too, so the two cannot differ. */
export const maxTestName = 80;

/** The kinds of column an offline test has. */
const testKinds = Object.freeze(["test", "shorttest"]);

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

/**
 * The offline test the column `row` belongs to when its name can follow its
 * handouts: one that is not on paper (`offline-test-questions`). Null for
 * every other column.
 */
function followingTest(db, row) {
  if (!testKinds.includes(row.kind)) return null;
  if (!db.prepare("SELECT 1 FROM pragma_table_info('test') WHERE name = 'assessment_id'").get()) return null;
  const test = db.prepare("SELECT * FROM test WHERE assessment_id = ? AND kind = 'offline'").get(row.id);
  return test && test.paper !== 1 ? test : null;
}

/** The title of an offline test's handouts A and B, cut to a test's name; null without a handout. */
export function testHandoutTitle(handoutA, handoutB = null) {
  const title = projectHandoutTitle([handoutA, handoutB]);
  return title === null ? null : [...title].slice(0, maxTestName).join("");
}

/**
 * The current handout title of the homework, project or offline test's
 * column `row` (`{ id, kind }`), or null.
 */
export function handoutTitleOf(db, row) {
  const test = followingTest(db, row);
  if (test) return testHandoutTitle(test.handout_a, test.handout_b);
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
 * Renames the homework, the project or the offline test of the column
 * `assessmentId` after its handout when its name follows it (design D2). An
 * offline test takes the name too. Without a handout the name keeps its last
 * title. Answers whether a name changed.
 */
export function followHandout(db, assessmentId) {
  if (!hasFlag(db)) return false;
  const row = db.prepare("SELECT id, kind, name, name_from_handout FROM assessment WHERE id = ?").get(assessmentId);
  if (!row || row.name_from_handout !== 1) return false;
  const title = handoutTitleOf(db, row);
  if (title === null) return false;
  const name = asColumnName(title);
  const test = followingTest(db, row);
  if (name === row.name && (!test || test.name === name)) return false;
  db.prepare("UPDATE assessment SET name = ? WHERE id = ?").run(name, row.id);
  if (test) db.prepare("UPDATE test SET name = ? WHERE id = ?").run(name, test.id);
  return true;
}
