/**
 * The handouts of offline tests (`exam-handout`, exam-offline-sittings design
 * D5-D7): a corpus Markdown file a test names by its path, which resolves or
 * shows in red, the corpus list the teacher's picker is built from, who may be
 * served a handout right now, and which attachments that makes servable.
 *
 * "Who may see the handout now" is answered from the database at every
 * request - open, participant, present, group, resolving path - so a change of
 * attendance, group or window needs no invalidation. The rendering itself is
 * `app.js`'s `renderHandout`, handed to the module at start-up.
 */

import fs from "node:fs";

import {
  resolveDirectiveEntries,
  handoutReferencesVisibly,
  handoutVariables,
  mdFilesDir,
  mdFilesDirStructure,
  normalizeCorpusPath,
  parseFirstLineForPermissions,
  resolveInlineBlocks,
  splitFrontmatter,
  stripComments,
} from "../obsidian.js";
import { handoutViews, normalizeRole } from "../permission-context.js";
import { parsePageName } from "../material-names.js";
import { InvalidInputError, now } from "./classes.js";
import { everyProjectHandoutPath, servableProjectPaths } from "./projects.js";
import { everyHomeworkHandoutPath, servableHomeworkPaths } from "./homework.js";

/** The handout groups, in the order the attendance table offers them. */
export const handoutGroups = Object.freeze(["A", "B"]);

/**
 * A handout's corpus path as the test stores it: relative to `md/`,
 * normalized, a Markdown file. Anything else is refused.
 */
export function handoutPath(value) {
  const normalized = typeof value === "string" ? normalizeCorpusPath(value.trim().replace(/^md\//, "")) : null;
  if (normalized === null || !normalized.toLowerCase().endsWith(".md")) throw new InvalidInputError("exam.errors.handouts.path");
  return normalized;
}

/** Whether a Markdown file of the corpus exists at `corpusPath` right now. */
export function handoutResolves(corpusPath) {
  return typeof corpusPath === "string" && Object.hasOwn(mdFilesDir, corpusPath);
}

/**
 * Whether the file holds an inline block, at any nesting level, whose directive
 * names `#variant-private` or `#optional`: the check behind the solution button
 * (design D3). Blocks are found by the one block grammar
 * (`permission-block-grammar`), so `` `@@@ #variant-private` ``
 * mentioned in running text or shown in a code block is no solution. The
 * whole-file directive is set aside, as the handout rendering sets it aside.
 */
export function hasSolution(corpusPath) {
  if (!handoutResolves(corpusPath)) return false;
  let raw;
  try {
    raw = fs.readFileSync(mdFilesDirStructure[corpusPath].absolutePath, "utf8");
  } catch {
    return false;
  }
  const { body } = splitFrontmatter(raw, mdFilesDirStructure[corpusPath].absolutePath);
  const firstLine = body.split("\n", 1)[0].replace(/\r$/, "");
  const { blocks } = resolveInlineBlocks(stripComments(body), {
    fileDirective: parseFirstLineForPermissions(firstLine) !== null,
  });
  return blocks.some(({ entries }) => entries.some(({ role }) => role === "#variant-private" || role === "#optional"));
}

/**
 * The names of the variables `%%var NAME%%` in the handout at `corpusPath`
 * (`exam-handout`, offline-handout-variables design D4), in the order they
 * first appear, each once, read again at every call; none for a path that does
 * not resolve or cannot be read. The text is read as `renderHandout` fills it:
 * without frontmatter and without a whole-file directive.
 */
export function variableNamesOf(corpusPath) {
  if (!handoutResolves(corpusPath)) return [];
  let raw;
  try {
    raw = fs.readFileSync(mdFilesDirStructure[corpusPath].absolutePath, "utf8");
  } catch {
    return [];
  }
  let body = splitFrontmatter(raw, mdFilesDirStructure[corpusPath].absolutePath).body;
  if (parseFirstLineForPermissions(body.split("\n", 1)[0].replace(/\r$/, "")) !== null) {
    body = body.split("\n").slice(1).join("\n");
  }
  return [...new Set(handoutVariables(body))];
}

/**
 * The names of the variables in the handouts of a test row: the union over
 * the handouts that resolve, A before B, each once (`variableNamesOf`).
 */
export function handoutVariableNames(test) {
  return [...new Set([...variableNamesOf(test.handout_a), ...variableNamesOf(test.handout_b)])];
}

/**
 * The handouts of a test row, A first: each with its path, whether it
 * resolves, whether it has a solution and the names of its own variables (a
 * print is of one handout, print-offline-handout design D3).
 */
export function handoutsOf(test) {
  return [
    ["A", test.handout_a],
    ["B", test.handout_b],
  ]
    .filter(([, corpusPath]) => corpusPath !== null && corpusPath !== undefined)
    .map(([group, corpusPath]) => ({ group, path: corpusPath, resolves: handoutResolves(corpusPath), hasSolution: hasSolution(corpusPath), variables: variableNamesOf(corpusPath) }));
}

/**
 * Whether a student of the class `className` can read the file under its own
 * whole-file directive: no directive, or one naming the class, `student` or
 * `students` with an open window. A warning for the picker, not a guarantee -
 * a person's own name and other roles are not looked at.
 */
function readableByClass(permissions, className) {
  if (permissions === null || permissions === undefined) return true;
  const readers = new Set([normalizeRole(className), "student", "students"]);
  return resolveDirectiveEntries(permissions).active.some((role) => readers.has(normalizeRole(role)));
}

/**
 * Whether a student of `className` can read the corpus file at `corpusPath`
 * under its own directive (`readableByClass`); false for a path that does not
 * resolve. The warning a project's handouts carry (`project-handout`).
 */
export function readableByClassAt(corpusPath, className) {
  return handoutResolves(corpusPath) && readableByClass(mdFilesDirStructure[corpusPath].permissions, className);
}

/**
 * Every Markdown file of the corpus for the teacher's picker: its path, its
 * folder and name, and whether the class can read it already. The tree and
 * the search are built on the client. Without a class - a curriculum's
 * picker - the flag is left out.
 */
export function corpusFiles(className = null) {
  return Object.values(mdFilesDirStructure).map((file) => ({
    path: file.path,
    folder: file.folders,
    name: file.fileName,
    ...pickerName(file.fileName),
    ...(className === null ? {} : { classReadable: readableByClass(file.permissions, className) }),
  }));
}

/**
 * A file's kind and the label the pickers show beside it (`corpus-picker`,
 * picker-kind-tags D1): the file name without `.md` and without its kind's
 * suffix, its position kept. `title` is the page's name without position and
 * kind: what a name that follows the handout takes, for a form's placeholder
 * (offline-test-named-by-handout D4). Read by `material-names`, so the
 * client parses nothing.
 */
export function pickerName(fileName) {
  const parsed = parsePageName(fileName);
  const label = parsed.kind === null ? fileName.replace(/\.md$/, "") : parsed.positionText === null ? parsed.name : `(${parsed.positionText}) ${parsed.name}`;
  return { materialKind: parsed.kind, label, title: parsed.name };
}

/** The path a participant in `group` is served, of a test with these handouts, or null. */
function pathFor(row, group) {
  if (row.handout_a === null) return null;
  return group === "B" && row.handout_b !== null ? row.handout_b : row.handout_a;
}

const servableSelect = `SELECT s.id AS sittingId, t.id AS testId, t.name, t.handout_a, t.handout_b, p.handout_group
  FROM sitting_participant p
  JOIN sitting s ON s.id = p.sitting_id
  JOIN test t ON t.id = s.test_id
  WHERE p.username = ? AND t.kind = 'offline' AND s.started_at IS NOT NULL
    AND s.opens_at <= ? AND ? < s.closes_at AND p.present = 1`;

/**
 * The handout `username` may be served in sitting `sittingId` at `at`, as
 * `{ path, group, testId, name, closesAt }`, or null: the sitting is an
 * offline sitting, started and open, they take part in it, are marked
 * present, and the path of their group resolves. The one authorization of
 * the student's handout route (design D6).
 */
export function servableHandout(db, username, sittingId, at = now()) {
  if (typeof username !== "string") return null;
  const row = db.prepare(`${servableSelect} AND s.id = ?`).get(username, at, at, sittingId);
  if (!row) return null;
  const corpusPath = pathFor(row, row.handout_group);
  if (!handoutResolves(corpusPath)) return null;
  return { path: corpusPath, group: row.handout_b === null ? "A" : row.handout_group, testId: row.testId, name: row.name };
}

/**
 * Every handout path `username` may be served right now: across their open
 * offline sittings, the handouts of their groups in their courses'
 * running projects (`project-handout`), and their courses' served homework
 * handouts (`homework-handout`).
 */
function servableHandoutPaths(db, username, at = now()) {
  const paths = db
    .prepare(servableSelect)
    .all(username, at, at)
    .map((row) => pathFor(row, row.handout_group))
    .filter(handoutResolves);
  return [...new Set([...paths, ...servableProjectPaths(db, username, at), ...servableHomeworkPaths(db, username, at)])];
}

/** Every handout path any test, project or homework names that resolves: what a teacher's previews and decks show. */
function everyHandoutPath(db) {
  const paths = db
    .prepare("SELECT handout_a AS path FROM test WHERE handout_a IS NOT NULL UNION SELECT handout_b FROM test WHERE handout_b IS NOT NULL")
    .all()
    .map((row) => row.path)
    .filter(handoutResolves);
  return [...new Set([...paths, ...everyProjectHandoutPath(db), ...everyHomeworkHandoutPath(db)])];
}

/**
 * The attachment gate's question to the module (design D7): whether a handout
 * open to this session references `attachment` in a place it may see, under
 * the views the handout rendering fixes. A participant's are the handouts
 * `servableHandout` would answer them right now, without the private variant
 * and the optional blocks; a teacher's are every handout of a test, with both, as the
 * solution pages show them. Nothing is kept: the next request asks again.
 */
export async function handoutAttachmentCheck(db, req, attachment, { username, teacher }) {
  if (typeof username !== "string") return false;
  const paths = teacher ? everyHandoutPath(db) : servableHandoutPaths(db, username);
  if (paths.length === 0) return false;
  req[handoutViews] = { variantPrivate: teacher, optional: teacher };
  try {
    // One after the other: the views sit on the request they decide.
    for (const corpusPath of paths) {
      if (await handoutReferencesVisibly(req, corpusPath, attachment)) return true;
    }
    return false;
  } finally {
    delete req[handoutViews];
  }
}
