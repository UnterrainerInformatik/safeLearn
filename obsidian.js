import fs from "fs";
import path from "path";
import pako from "pako";
import { JSDOM } from "jsdom";
import katex from "katex";
import markedFootnote from "marked-footnote";
import { hasSomeRoles } from "./utils.js";
import { getPermissionContext } from "./permission-context.js";
import { withoutIdentity } from "./auth-mode.js";
import { actsAsTeacherWithIdentity } from "./admin/gate.js";
import { i18nOf } from "./i18n/server.js";
import { compareCorpusFiles, groupUnits, parseFolderName, parsePageName } from "./material-names.js";
import { createPageSuggester } from "./page-suggestions.js";
import { insideFence, readableText } from "./search-text.js";
import { createFormat } from "./i18n/format.js";
import { languageNames, languages, locales } from "./i18n/t.js";
import { schemes, themes, topicOf } from "./reader-themes.js";
import * as lucideIcons from "lucide-static";
import { lessonLogPage, rememberedCourse, startChoice } from "./start-page.js";
import { isMap, isNode, isScalar, parseDocument } from "yaml";

const internalTags = {
  callout: {
    string: {
      start: "<calloutstart/>",
      end: "<calloutend/>",
    },
    regexp: {
      start: "<calloutstart/>",
      end: "<calloutend/>",
    },
  },
};
const internalSubstitutions = {
  code: {
    string: "@#@##@@--@code@--@@##@#@",
    regexp: /@#@##@@--@code@--@@##@#@/gms,
  },
  fragment_single: {
    string: "<!-- __fragment-marker__ -->"
  },
  side_by_side_start: {
    string: "<!-- __side-by-side-start__ -->"
  },
  side_by_side_separator: {
    string: "<!-- __side-by-side-separator__ -->"
  },
  side_by_side_end: {
    string: "<!-- __side-by-side-end__ -->"
  },
};

const VISIBILITY_POLL_INTERVAL_MS = (() => {
  const raw = Number.parseInt(
    process.env.PERMISSION_VISIBILITY_INTERVAL_MS ?? "5000",
    10
  );
  if (Number.isNaN(raw)) {
    return 5000;
  }
  return Math.max(1000, raw);
})();

const timedPermissionEntries = new Map();
let visibilityInterval = null;
let visibilityChangeCallback = null;

let codeList = [];

export const callouts = {
  note: {
    icon: "Pencil",
    color: "#086ddd",
  },
  abstract: {
    icon: "ClipboardList",
    color: "#00bfbc",
  },
  summary: { link: "abstract" },
  tldr: { link: "abstract" },
  info: {
    icon: "Info",
    color: "#086ddd",
  },
  todo: {
    icon: "CheckCircle2",
    color: "#086ddd",
  },
  tip: {
    icon: "Flame",
    color: "#00bfbc",
  },
  hint: { link: "tip" },
  important: { link: "tip" },
  success: {
    icon: "Check",
    color: "#08b94e",
  },
  done: { link: "success" },
  check: { link: "success" },
  question: {
    icon: "HelpCircle",
    color: "#ec7500",
  },
  help: { link: "question" },
  faq: { link: "question" },
  warning: {
    icon: "AlertTriangle",
    color: "#ec7500",
  },
  caution: { link: "warning" },
  attention: { link: "warning" },
  failure: {
    icon: "X",
    color: "#e93147",
  },
  fail: { link: "failure" },
  missing: { link: "failure" },
  danger: {
    icon: "Zap",
    color: "#e93147",
  },
  error: { link: "danger" },
  bug: {
    icon: "Bug",
    color: "#e93147",
  },
  example: {
    icon: "List",
    color: "#7852ee",
  },
  quote: {
    icon: "Quote",
    color: "#9e9e9e",
  },
  cite: { link: "quote" },
};

// Datastructures to store the file paths.
// Key is the file-name without path (and no extension for the md-file-list).
// Value is an array of the relative paths to all the files with that name anywhere in the file-system.
// If there is only one file with that name, the array will contain only one element.
export let dirPrefix = "";
export const mdFilesMap = {};
export const filesMap = {};
export const mdFilesDir = {};
export let mdFilesDirStructure = {};
export const mainFonts = {};
export const mainFontsArray = [];
export const navFonts = {};
export const navFontsArray = [];

function parseLocalDateTime(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const hasTimezone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
  if (hasTimezone) {
    const zoned = new Date(trimmed);
    return Number.isNaN(zoned.getTime()) ? null : zoned;
  }
  const [datePart, timePart] = trimmed.split(/[T ]/);
  if (!datePart) {
    const fallback = new Date(trimmed);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
  const [year, month, day] = datePart
    .split("-")
    .map((segment) => Number.parseInt(segment, 10));
  if ([year, month, day].some((segment) => Number.isNaN(segment))) {
    return null;
  }
  let hour = 0;
  let minute = 0;
  let second = 0;
  if (timePart) {
    const [h, m, s] = timePart.split(":").map((segment) => {
      if (segment === undefined) return undefined;
      return Number.parseInt(segment, 10);
    });
    if (!Number.isNaN(h)) hour = h;
    if (!Number.isNaN(m)) minute = m;
    if (!Number.isNaN(s)) second = s;
  }
  const localDate = new Date(year, month - 1, day, hour, minute, second);
  return Number.isNaN(localDate.getTime()) ? null : localDate;
}

/**
 * The window of an entry the server could not read, in whole or in any part
 * (fail-closed-fence-entries D1). An entry carrying it is closed at every
 * moment: it admits nobody, and a view marker carrying it can never be
 * satisfied. It used to be read as no window at all, which made a misspelled
 * fortnight permanent; and a window with one readable end kept that end alone,
 * which made it open-ended.
 */
export const INVALID_WINDOW = Object.freeze({ invalid: true });

/**
 * The bracketed part of an entry as `{ start, end }` in milliseconds, either
 * of them null for an open end; null only when no window was written; and
 * `INVALID_WINDOW` when one was written that cannot be read as a time, in
 * whole or in any part.
 */
function parsePermissionWindow(rawWindow) {
  if (rawWindow === undefined || rawWindow === null) {
    return null;
  }
  if (typeof rawWindow !== "string") {
    return INVALID_WINDOW;
  }
  const windowText = rawWindow.trim();
  if (!windowText) {
    return INVALID_WINDOW;
  }
  if (/^to\s+/i.test(windowText)) {
    const endOnly = parseLocalDateTime(windowText.replace(/^to\s+/i, ""));
    if (!endOnly) return INVALID_WINDOW;
    return { start: null, end: endOnly.getTime() };
  }
  const parts = windowText.split(/\s+to\s+/i);
  const start = parseLocalDateTime(parts[0]);
  if (!start) {
    return INVALID_WINDOW;
  }
  if (parts.length === 1) {
    return { start: start.getTime(), end: null };
  }
  const end = parseLocalDateTime(parts.slice(1).join(" to "));
  if (!end) {
    return INVALID_WINDOW;
  }
  return { start: start.getTime(), end: end.getTime() };
}

/**
 * One comma-separated token of a directive as `{ role, window }`, or null for
 * an empty token, which names nobody.
 *
 * A non-empty token is never dropped (fail-closed-fence-entries D1). One that
 * does not match the entry pattern - an empty or unbalanced bracket, text after
 * the window - is kept as a closed entry, naming the text in front of its first
 * bracket: a written role that admits nobody, or a view marker that cannot be
 * satisfied. Dropping it is what let a view marker beside it decide the block
 * alone. Such an entry, and one whose window cannot be read, also carries the
 * token as written in `text`, for the log line that names it.
 */
function parsePermissionEntry(token) {
  if (typeof token !== "string") {
    return null;
  }
  const trimmed = token.trim();
  if (!trimmed) {
    return null;
  }
  const match = trimmed.match(/^(?<role>[^\[\]]+?)(?:\s*\[(?<window>.+)\])?$/);
  const role = match?.groups?.role?.trim().toLowerCase() ?? "";
  if (!match || !role) {
    return {
      role: trimmed.split(/[\[\]]/)[0].trim().toLowerCase(),
      window: INVALID_WINDOW,
      text: trimmed,
    };
  }
  const window = parsePermissionWindow(match.groups.window);
  return window === INVALID_WINDOW ? { role, window, text: trimmed } : { role, window };
}

function parsePermissionEntries(raw) {
  if (typeof raw !== "string") {
    return [];
  }
  return raw
    .split(",")
    .map((token) => parsePermissionEntry(token))
    .filter((entry) => entry !== null);
}

/**
 * The invisible marks an editor may leave in front of a file's first character:
 * a byte-order mark, or a zero-width or direction mark. Dropped before the file's
 * first line is read, so they never hide a frontmatter block or a directive.
 */
const leadingInvisibleMark = /^[\u200B\u200C\u200D\u200E\u200F\uFEFF]/;

/**
 * A corpus file's text split into its frontmatter properties and its body
 * (`frontmatter-properties`). This is the first thing every read of a corpus
 * file does, and the only place that decides what frontmatter is: the page
 * views, the handout, the index, search and the attachment check all call it
 * and then read the whole-file directive from line 1 of `body`, so the line
 * right after the block is the file's first line for all of them alike.
 *
 * Frontmatter opens on the very first line (after a leading invisible mark)
 * with `---` and closes at the first later line that is `---`; trailing blanks
 * and a `\r` line ending do not matter on either. Without both lines the file
 * has no frontmatter, and `body` is the text with only the mark dropped - so a
 * file without frontmatter reads exactly as it always did.
 *
 * `properties` is the block's mapping as an ordered list of `[name, value]`,
 * values as YAML's core schema reads them (a date stays the string written), or
 * null when there is no block or it holds nothing. A block that is not a
 * readable mapping is stripped all the same and yields null; that is logged on
 * the server with `source`, the file's path, and never shown to a reader.
 */
export function splitFrontmatter(text, source = null) {
  const marked = String(text).replace(leadingInvisibleMark, "");
  const opening = marked.match(/^---[ \t]*\r?\n/);
  if (!opening) {
    return { body: marked, properties: null };
  }
  const rest = marked.slice(opening[0].length);
  const closing = rest.match(/^---[ \t]*\r?$/m);
  if (!closing) {
    return { body: marked, properties: null };
  }
  let body = rest.slice(closing.index + closing[0].length);
  if (body.startsWith("\n")) {
    body = body.slice(1);
  }
  return { body, properties: readFrontmatter(rest.slice(0, closing.index), source) };
}

function readFrontmatter(yamlText, source) {
  const unreadable = (why) => {
    console.warn(
      `[frontmatter] Stripped an unreadable frontmatter block from ${source ?? "a corpus file"}: ${String(why).split("\n")[0]}`
    );
    return null;
  };
  let document;
  try {
    document = parseDocument(yamlText, { schema: "core" });
  } catch (error) {
    return unreadable(error.message);
  }
  if (document.errors.length > 0) {
    return unreadable(document.errors[0].message);
  }
  if (document.contents === null) {
    return null;
  }
  if (!isMap(document.contents)) {
    return unreadable("it is not a mapping of property names to values");
  }
  const properties = [];
  for (const pair of document.contents.items) {
    if (!isScalar(pair.key) || pair.key.value === null || typeof pair.key.value === "object") {
      return unreadable("a property name is not a plain name");
    }
    const value = isNode(pair.value) ? pair.value.toJS(document) : pair.value ?? null;
    properties.push([String(pair.key.value), value]);
  }
  return properties.length > 0 ? properties : null;
}

/**
 * The values of `properties` as search text: names left out, one value per
 * line, a list item by item, nested values flattened in order. Empty when there
 * are none.
 */
export function propertyValuesText(properties) {
  const lines = [];
  const add = (value) => {
    if (value === null || value === undefined) return;
    if (Array.isArray(value)) value.forEach(add);
    else if (typeof value === "object") Object.values(value).forEach(add);
    else {
      const text = String(value).trim();
      if (text !== "") lines.push(text);
    }
  };
  for (const [, value] of properties ?? []) add(value);
  return lines.join("\n");
}

export function parseFirstLineForPermissions(line) {
  if (typeof line !== "string") {
    return null;
  }
  const match = line.match(/^\s*@@@\s*(.*)/);
  if (!match) {
    return null;
  }
  const entries = parsePermissionEntries(match[1]);
  return entries.length > 0 ? entries : [];
}

function isPermissionEntryActive(entry, referenceTime = Date.now()) {
  if (!entry) {
    return false;
  }
  if (!entry.window) {
    return true;
  }
  if (entry.window.invalid) {
    return false;
  }
  const { start, end } = entry.window;
  if (start && referenceTime < start) {
    return false;
  }
  if (end && referenceTime > end) {
    return false;
  }
  return true;
}

/**
 * A view marker no session satisfies. A view marker whose entry is closed or
 * unreadable is handed to `hasRoles` as this, so the requirement it states
 * cannot vanish together with its window: `hasRoles` resolves it as an unknown
 * marker, which refuses the block to every session, an admin included.
 */
const UNSATISFIABLE_MARKER = "#!closed";

/**
 * What a directive's entries come to at `referenceDate`
 * (fail-closed-fence-entries D2): `active`, the roles and view markers to hand
 * to `hasSomeRoles`, and `wroteRoles`, whether the directive names any role or
 * person at all, open or not.
 *
 * Both are needed because filtering alone loses the difference between a
 * directive that names no role and one whose roles are all closed. The first is
 * decided by its view markers; the second admits nobody, and used to be decided
 * by its view markers alone - `@@@ 4ahif[closed] #optional` shown to everyone
 * with optional blocks on. A closed view marker is kept as
 * `UNSATISFIABLE_MARKER` for the same reason.
 */
export function resolveDirectiveEntries(permissions, referenceDate = new Date()) {
  if (!Array.isArray(permissions) || permissions.length === 0) {
    return { active: [], wroteRoles: false };
  }
  const referenceTime = referenceDate instanceof Date ? referenceDate.getTime() : referenceDate;
  const active = [];
  let wroteRoles = false;
  for (const entry of permissions) {
    const marker = entry.role.startsWith("#");
    if (!marker) wroteRoles = true;
    if (isPermissionEntryActive(entry, referenceTime)) {
      active.push(entry.role);
    } else if (marker) {
      active.push(UNSATISFIABLE_MARKER);
    }
  }
  return { active, wroteRoles };
}

/**
 * Whether a directive's entries admit this session at `referenceDate`. Every
 * reader of a directive decides through here or through
 * `resolveFileVisibility`, which shares its first step.
 */
async function directiveAdmits(req, entries, referenceDate) {
  const { active, wroteRoles } = resolveDirectiveEntries(entries, referenceDate);
  if (active.length === 0) {
    return false;
  }
  return hasSomeRoles(req, active, true, { wroteRoles });
}

/** Whether no entry naming a role or person is open, though one was written. */
function writtenRolesAllClosed({ active, wroteRoles }) {
  return wroteRoles && !active.some((role) => !role.startsWith("#"));
}

/**
 * Decides whether a session may see content addressed by a whole-file
 * permission directive. This is the one implementation of that rule, and it
 * exists because two callers ask the same question from different sides:
 * getDirectoryListing below builds the navigation tree from the index entries
 * a scan derived, and sanitizeAndParseMarkdown in app.js parses the directive
 * out of the file it just read. When the rule lived in both of them, an edit
 * that reached only one - what a closed time window means, how the roles are
 * tested - let a session see a file in the tree that refuses to open, or hid
 * one it was allowed to read.
 *
 * It takes an already parsed directive rather than a path, because the page
 * handler re-parses the directive from the file it has just read: the index is
 * a snapshot of the last scan, and a page follows the directive as it stands on
 * disk. A null or undefined directive means the file names no roles and every
 * authenticated session may see it.
 *
 * Returns { visible: true } or { visible: false, reason } where reason is
 * "outside-window" when the directive's time windows leave no role active at
 * all, and "role" when the session simply does not hold one of them. The tree
 * ignores the reason; the page turns it into its two messages.
 */
export async function resolveFileVisibility(req, permissions) {
  if (permissions === null || permissions === undefined) {
    return { visible: true };
  }
  // The request's own reference time, not this call's. The navigation tree and
  // the page it links to reach this function from different sides, and a window
  // that closes between the two would otherwise leave them disagreeing about
  // the same file.
  const { referenceDate } = await getPermissionContext(req);
  const resolved = resolveDirectiveEntries(permissions, referenceDate);
  if (resolved.active.length === 0 || writtenRolesAllClosed(resolved)) {
    return { visible: false, reason: "outside-window" };
  }
  if (await hasSomeRoles(req, resolved.active, true, { wroteRoles: resolved.wroteRoles })) {
    return { visible: true };
  }
  return { visible: false, reason: "role" };
}

function hasTimedWindow(entry) {
  // An unreadable window never opens, so nothing is announced for it (D4).
  if (entry?.window?.invalid) return false;
  return Boolean(entry?.window && (entry.window.start || entry.window.end));
}

// ################### The inline block grammar ###################
//
// Where an inline `@@@` block begins and ends (`permission-block-grammar`). The
// companion plugin reads documents by the same rules in `resolveBlocks`, and
// `test/block-grammar.test.js` holds the two to one table. It used to be a
// regular expression that ended a block at the next `@@@` anywhere - in a
// sentence, in inline code, in a code block - and a teacher note mentioning
// `` `@@@ #variant-private` `` paired every later block one step off, which showed a class
// every model solution of a test. A line scanner states the rules one at a time.

/** An opening marker: `@@@` at the start of a line naming something. */
const opensInlineBlock = /^[ \t]*@@@[ \t]*\S/;
/** A closing marker: a line of nothing but `@@@`. */
const closesInlineBlock = /^[ \t]*@@@[ \t]*$/;

/** The fence a line opens, or null: three or more backticks or tildes at its start. */
function fenceOpenedBy(text) {
  const match = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(text);
  if (!match) return null;
  // CommonMark: a backtick fence's info string holds no backtick, so a line
  // like ```` ```a``` ```` is inline code rather than a fence.
  if (match[1][0] === "`" && match[2].includes("`")) return null;
  return { char: match[1][0], length: match[1].length };
}

/** Whether a line closes `fence`: as many of its characters or more, and nothing else. */
function closesFence(text, fence) {
  const match = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(text);
  return match !== null && match[1][0] === fence.char && match[1].length >= fence.length;
}

/**
 * Which lines (by index) stand inside a closed fenced code block, fence lines
 * included. Fences are paired first, and a fence that is never closed protects
 * nothing: CommonMark would let it run to the end, and every `@@@ #variant-private` below
 * it would become code text shown to everyone. The plugin pairs fences by the
 * same rule, so it never reads a marker as code that the server acts on.
 */
function fencedLineIndices(texts, first) {
  const fenced = new Array(texts.length).fill(false);
  let i = first;
  while (i < texts.length) {
    const fence = fenceOpenedBy(texts[i]);
    if (fence === null) {
      i += 1;
      continue;
    }
    let close = -1;
    for (let j = i + 1; j < texts.length; j++) {
      if (closesFence(texts[j], fence)) {
        close = j;
        break;
      }
    }
    if (close === -1) {
      i += 1;
      continue;
    }
    for (let k = i; k <= close; k++) fenced[k] = true;
    i = close + 1;
  }
  return fenced;
}

/**
 * Every inline `@@@` block of `md`, and every closing line that closed nothing.
 *
 * The grammar, in the order it is applied:
 * - lines are split on `\n`; a trailing `\r` is ignored when a line is read, and
 *   kept in every offset, so CRLF output is what it was;
 * - lines inside a closed fenced code block are code and never markers;
 * - a block opens on an opening marker and closes on a later closing marker -
 *   `@@@` anywhere else in a line is text;
 * - an opening marker inside an open block opens a block nested in it, and a
 *   closing marker closes the innermost open block, so blocks pair like
 *   brackets;
 * - a closing marker with no open block closes nothing, and is recorded so it
 *   is not shown either;
 * - a block that is never closed runs to the end of the document, at every
 *   level: when the closing lines run out, every block still open does.
 *
 * With `fileDirective`, the first line is the whole-file directive and no block;
 * most callers split it off before they ask, the index does not.
 *
 * Each block carries `start` (its opening line), `end` (after the closing `@@@`,
 * or the end of the document), `contentStart` and `contentEnd` (its body,
 * without the closing `@@@` but with that line's indentation, as the regular
 * expression it replaces had it), `entries`, `closed`, `depth` (0 for a block
 * no other block encloses), `parent` (the index in `blocks` of the block
 * directly enclosing it, or null), and `fromLine` / `toLine`, counted from 1
 * like the plugin counts them. Blocks are listed by `start`, so a parent always
 * comes before the blocks nested in it.
 */
export function resolveInlineBlocks(md, { fileDirective = false } = {}) {
  const blocks = [];
  const strayClosers = [];
  if (typeof md !== "string" || md.length === 0) {
    return { blocks, strayClosers };
  }

  const lines = [];
  for (let position = 0; ; ) {
    const newline = md.indexOf("\n", position);
    const textEnd = newline === -1 ? md.length : newline;
    lines.push({
      start: position,
      end: newline === -1 ? md.length : newline + 1,
      text: md.slice(position, textEnd).replace(/\r$/, ""),
    });
    if (newline === -1) break;
    position = newline + 1;
  }
  const first = fileDirective ? 1 : 0;
  const fenced = fencedLineIndices(
    lines.map((line) => line.text),
    first
  );

  // The blocks still open, outermost first. Each is given its place in `blocks`
  // when it opens, so a parent's index is known to the blocks nested in it.
  const open = [];
  const close = (contentEnd, end, closed, lastIndex) => {
    const block = blocks[open.pop()];
    block.end = end;
    block.contentEnd = contentEnd;
    block.closed = closed;
    block.toLine = lastIndex + 1;
  };

  for (let i = first; i < lines.length; i++) {
    if (fenced[i]) continue;
    const line = lines[i];
    if (opensInlineBlock.test(line.text)) {
      open.push(blocks.length);
      blocks.push({
        start: line.start,
        end: md.length,
        contentStart: line.end,
        contentEnd: md.length,
        entries: parsePermissionEntries(line.text.replace(/^[ \t]*@@@/, "")),
        closed: false,
        depth: open.length - 1,
        parent: open.length > 1 ? open[open.length - 2] : null,
        fromLine: i + 1,
        toLine: lines.length,
      });
    } else if (closesInlineBlock.test(line.text)) {
      if (open.length === 0) {
        strayClosers.push({ start: line.start, end: line.end, line: i + 1 });
      } else {
        const at = line.start + line.text.indexOf("@@@");
        close(at, at + 3, true, i);
      }
    }
  }
  while (open.length > 0) {
    close(md.length, md.length, false, lines.length - 1);
  }
  return { blocks, strayClosers };
}

/**
 * Every inline `@@@` block of a document, as the file writes it: where the block
 * begins and ends, where its body begins and ends, the entries its directive
 * parses to, whether it was closed, and the line it opens on.
 *
 * What is deliberately absent is any verdict. Who may see a block depends on the
 * session asking and on the moment it asks - `role-resolution` makes that the
 * whole point of resolving it per request - so a conclusion recorded here would
 * be a conclusion recorded for one session and handed to the next. The index
 * stores this shape and nothing more; the decision is taken by
 * `filterForbiddenSegments` when a request actually asks.
 */
function extractInlinePermissionBlocks(markdown, options = {}) {
  return resolveInlineBlocks(markdown, options).blocks.map((block) => ({
    start: block.start,
    end: block.end,
    contentStart: block.contentStart,
    contentEnd: block.contentEnd,
    entries: block.entries,
    closed: block.closed,
    depth: block.depth,
    parent: block.parent,
    line: block.fromLine,
  }));
}

function registerTimedPermissionEntries(fileFullPath, sourceKey, entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) {
    return;
  }
  const now = Date.now();
  entries.forEach((entry, index) => {
    if (!hasTimedWindow(entry)) {
      return;
    }
    const key = `${fileFullPath}::${sourceKey}::${index}`;
    timedPermissionEntries.set(key, {
      file: fileFullPath,
      entry,
      wasActive: isPermissionEntryActive(entry, now),
    });
  });
}

/**
 * The windows the visibility timer watches, rebuilt from the index rather than
 * from the corpus.
 *
 * It used to read every file of the corpus on every scan, which made the
 * carry-forward in `scanFiles` worth nothing: one edit still opened all of them.
 * Now that an index entry carries the parsed directives of a file's blocks, this
 * is a walk over what the scan already holds, and a scan really does read only
 * what changed.
 */
async function rebuildTimedPermissionSchedule(indexEntries = new Map()) {
  timedPermissionEntries.clear();
  for (const [fullPath, entry] of indexEntries) {
    if (entry.permissions !== null && entry.permissions !== undefined) {
      registerTimedPermissionEntries(fullPath, "file", entry.permissions);
    }
    entry.blocks.forEach((block, idx) => {
      registerTimedPermissionEntries(fullPath, `block-${idx}`, block.entries);
    });
  }
  ensureVisibilityTimerState();
}

function ensureVisibilityTimerState() {
  if (timedPermissionEntries.size === 0) {
    if (visibilityInterval) {
      clearInterval(visibilityInterval);
      visibilityInterval = null;
    }
    return;
  }
  if (!visibilityInterval) {
    visibilityInterval = setInterval(runVisibilityChecks, VISIBILITY_POLL_INTERVAL_MS);
  }
}

function runVisibilityChecks() {
  if (timedPermissionEntries.size === 0) {
    return;
  }
  const now = Date.now();
  const filesToReload = new Set();
  for (const entry of timedPermissionEntries.values()) {
    const currentlyActive = isPermissionEntryActive(entry.entry, now);
    if (entry.wasActive !== currentlyActive) {
      entry.wasActive = currentlyActive;
      filesToReload.add(entry.file);
    }
  }
  if (filesToReload.size > 0) {
    // A window opened or closed: every render-time grant may now be wrong.
    grantEpoch += 1;
  }
  if (filesToReload.size > 0 && typeof visibilityChangeCallback === "function") {
    console.log(
      `[TimedPermissions] Visibility changed for: ${Array.from(filesToReload).join(", ")}`
    );
    visibilityChangeCallback(Array.from(filesToReload));
  }
}

export function registerVisibilityChangeCallback(callback) {
  visibilityChangeCallback = typeof callback === "function" ? callback : null;
}

/**
 * Everything the index records about one file, from one read of it.
 *
 * This used to be a stream closed after its first line, because the directive on
 * that line was all the index held. It holds the text and the block boundaries
 * too now, so that a search can decide which files are worth opening without
 * touching the disk - and all three come out of the same read rather than out of
 * three passes over the same file.
 *
 * What the read costs was measured against the production corpus: 279 files,
 * 1.41 MB, 15 ms for the whole of it. A scan pays that once, on the files that
 * actually changed.
 */
async function readCorpusFile(filePath) {
  // Frontmatter first, as at every read of a corpus file: what the index holds
  // is the body, and its directive is the body's first line.
  const raw = await fs.promises.readFile(filePath, "utf8");
  const { body, properties } = splitFrontmatter(raw, filePath);
  // How many lines the frontmatter took, so a block's line is the file's line.
  const bodyLineOffset = raw.endsWith(body) ? raw.slice(0, raw.length - body.length).split("\n").length - 1 : 0;
  // `readline` handed the first line over without its line ending, whichever of
  // the two it was, and `parseFirstLineForPermissions` is held to the same input
  // as before.
  const firstLine = body.split("\n", 1)[0].replace(/\r$/, "");
  const permissions = parseFirstLineForPermissions(firstLine);
  // Then the comments (`obsidian-comments`, design D5): the index keeps its
  // directive line as written and strips what follows it, so no file is proposed
  // for a word only a comment holds and no block inside one is registered.
  const newline = body.indexOf("\n");
  const text =
    permissions === null
      ? stripComments(body)
      : newline === -1
        ? body
        : body.slice(0, newline + 1) + stripComments(body.slice(newline + 1));
  return {
    permissions,
    // The file's line its directive is written on, for the log lines naming it.
    directiveLine: 1 + bodyLineOffset,
    text,
    // The property values, for `candidatePaths` to propose the file by.
    propertyText: propertyValuesText(properties),
    // The directive line stays in `text`, so the resolver is told it is one.
    blocks: extractInlinePermissionBlocks(text, { fileDirective: permissions !== null }).map((block) => ({
      ...block,
      line: block.line + bodyLineOffset,
    })),
    references: extractAttachmentReferences(text),
    noteLinks: extractNoteLinks(text),
    // Its first heading, which often still reads like the file's former name.
    title: /^# +(.+?)\s*$/m.exec(maskCode(text))?.[1] ?? null,
  };
}

function makeSafeForCSS(name) {
  return name.replace(/[^a-z0-9]/g, function (s) {
    var c = s.charCodeAt(0);
    if (c == 32) return "-";
    if (c >= 65 && c <= 90) return "_" + s.toLowerCase();
    return "__" + ("000" + c.toString(16)).slice(-4);
  });
}

/**
 * What each typeface this deployment ships is, where its filename cannot say it.
 *
 * Two facts about a shipped typeface do not follow from the files in its
 * directory. Which generic family it belongs to — a declaration naming it has to
 * end somewhere when the file does not arrive, and ending a serif at `sans-serif`
 * lands the text on the wrong kind of shape. And whether a missing cut is
 * upstream's doing or ours — without that, a family whose italic nobody drew is
 * indistinguishable from one whose italic was simply not shipped.
 *
 * `noItalic` is therefore a statement about the release, not about the
 * directory: it says the upstream project draws no italic for this typeface, so
 * a page setting italic there falls to the browser's slant because that is the
 * only thing there is. Every typeface `scanFonts` finds has a row here, and
 * `test/checks/legibility.js` reads the column to know which absent italic is
 * expected.
 *
 * `cutsFromAnotherBuild` is the other kind of thing a check must not mistake for
 * a mistake: the family's cuts and its regular come from different releases of
 * the typeface, because no one release publishes both. The value says what was
 * accepted in taking them, and `assets/main-fonts/SOURCES.md` says why. It is
 * not a licence to mix releases — it is the one case where mixing was the only
 * way to have a bold at all.
 */
export const typefaces = {
  "EB Garamond": { generic: "serif" },
  FiraCode: { generic: "monospace", noItalic: true },
  Inter: { generic: "sans-serif" },
  Lato: { generic: "sans-serif" },
  Montserrat: { generic: "sans-serif" },
  NotoSans: { generic: "sans-serif" },
  "NotoSans Condensed": { generic: "sans-serif" },
  "Open Sans": { generic: "sans-serif" },
  "OpenDyslexic3-Regular": {
    generic: "sans-serif",
    cutsFromAnotherBuild:
      "OpenDyslexic 0.920, which is the only release still publishing cuts for " +
      "this typeface. Its bold is drawn at OS/2 weight 800 rather than 700, and " +
      "its faces sit on a taller descender and a shorter ascender than the " +
      "regular shipped here (1300/-520 against 1556/-426), so a line of bold " +
      "occupies a different box from the line of prose above it.",
  },
  Oswald: { generic: "sans-serif", noItalic: true },
  "PT Sans Narrow": { generic: "sans-serif", noItalic: true },
  "Ubuntu Mono": { generic: "monospace" },
};

/** The generic family to end a chain naming `typeface` in. */
export function genericOf(typeface) {
  return typefaces[typeface]?.generic || "sans-serif";
}

/**
 * The typefaces a reader who has chosen none reads in, by name.
 *
 * Named rather than numbered, and that is the whole point of them. The default
 * used to live in the page as two positions — index 2 of the main directory and
 * index 1 of the navigation directory, both of which happened to be Inter on
 * the day the order was captured. A position is a fact about how a directory
 * was enumerated and how many files are in it, so a default expressed as one
 * moves whenever the shipped set changes, and it says nothing about why that
 * face was chosen. These say why by saying what.
 *
 * The two are separate nominations because the two are read differently. A
 * paragraph is read across and wants a face drawn for running text, which is
 * Open Sans; the bar, the navigation column and the menu are read at rather
 * than through, and want the tighter spacing and larger x-height of a
 * user-interface face, which is Inter.
 *
 * Each must be a typeface the directory it is nominated for actually offers —
 * `Open Sans` in `assets/main-fonts/`, `Inter` in `assets/nav-fonts/`. Nothing
 * here enforces that: a font directory is content, and a content problem should
 * not stop a deployment from starting. `test/checks/legibility.js` enforces it
 * instead, which is where a mis-nomination should surface.
 */
export const defaultTypefaces = {
  main: "Open Sans",
  nav: "Inter",
};

/**
 * The weights a rendered page can ask for, and therefore the ones a shipped
 * typeface is composed out of: 400 is what prose is set in and 700 is what a
 * heading, a table header and a `strong` resolve to. A file at any other weight
 * is there for a stylesheet that names the family and the weight itself —
 * `css/reveal-theme-moon.css` does, over `Lato-300.ttf` and `Lato-300italic.ttf`
 * — and joining it to the family the page composes would offer the browser a
 * face nothing on the page selects.
 */
const composedWeights = new Set([400, 700]);

/** The key a cut is held under, and the form `getFontImports()` emits it in. */
function cutKey(weight, style) {
  return `${weight}${style}`;
}

/**
 * The font containers this deployment serves, by extension: the `format()` an
 * `@font-face` names them with, and the order a browser should be offered them
 * in — smallest first, so a browser that understands `woff2` never fetches the
 * `.ttf` beside it.
 *
 * Everything shipped today is `.ttf`, and `.otf` arrived with the one family
 * whose cuts exist in no other container. The two web formats are here so that
 * converting the payload — which is worth its own change, and would cut it to
 * roughly a quarter — is a matter of putting files in these directories rather
 * than of teaching this file what they are.
 */
const fontFormats = {
  ".woff2": { format: "woff2", preference: 0 },
  ".woff": { format: "woff", preference: 1 },
  ".otf": { format: "opentype", preference: 2 },
  ".ttf": { format: "truetype", preference: 3 },
};

/**
 * The typeface a file in one of the font directories belongs to, together with
 * the cut it is — or `null` when it is not a font at all.
 *
 * The filename carries the cut, so the emission is derived from the directory
 * rather than declared beside it: a file that is added is emitted, and a file
 * that is missing cannot be claimed. `<Name>.ttf` is the regular, and a cut is
 * the name followed by `-` and its numeric weight, `italic`, or both:
 *
 *   Inter.ttf            → Inter, 400 upright
 *   Inter-700.ttf        → Inter, 700 upright
 *   Inter-italic.ttf     → Inter, 400 italic
 *   Inter-700italic.ttf  → Inter, 700 italic
 *   Lato-300.ttf         → Lato, 300 upright
 *
 * The extension decides the container and nothing else — the same cut may arrive
 * as `.ttf`, `.otf`, `.woff` or `.woff2`, and the ones that do are offered
 * together. A file whose extension is none of those is not a font: the licence
 * text that ships beside one is not, and neither is `SOURCES.md`.
 *
 * `OpenDyslexic3-Regular.ttf` is a typeface and not a cut, and its bold is
 * `OpenDyslexic3-Regular-700.otf`: what marks a cut is the number or the word
 * `italic`, not the hyphen, and the container it arrives in is its own business.
 */
function parseFontFile(file) {
  const extension = path.extname(file).toLowerCase();
  const container = fontFormats[extension];
  if (!container) return null;
  const name = path.basename(file, path.extname(file));
  const cut = /^(.+)-(?:(\d{3})(italic)?|(italic))$/.exec(name);
  if (!cut) return { typeface: name, weight: 400, style: "normal", container };
  return {
    typeface: cut[1],
    weight: cut[2] ? Number(cut[2]) : 400,
    style: cut[3] || cut[4] ? "italic" : "normal",
    container,
  };
}

/**
 * Files the emission composes a family out of, by typeface, in the form
 * `getFontImports()` reads them:
 * `{ "400normal": [{ path, format, preference }, …], … }`.
 *
 * A cut is a list rather than a path because one cut may ship in more than one
 * container, and `@font-face` takes them all in one `src`: the browser walks it
 * and fetches the first it understands. Kept sorted so that walk finds the
 * smallest first.
 *
 * The picker offers a typeface only once its regular has been seen, so a
 * directory holding a bold whose regular is absent offers nothing rather than an
 * entry whose prose has no face. That is also what fills `<array>` below, which
 * is why the array is filled at the end of a scan rather than as files arrive.
 */
function recordFont(registry, typeface, weight, style, container, filePath) {
  if (!composedWeights.has(weight)) return;
  const cuts = registry[typeface] || (registry[typeface] = {});
  const key = cutKey(weight, style);
  const sources = cuts[key] || (cuts[key] = []);
  // A rescan walks the same directory again; the same file is the same source.
  if (sources.some((source) => source.path === filePath)) return;
  sources.push({ path: filePath, ...container });
  sources.sort((a, b) => a.preference - b.preference);
}

/**
 * Fills a font array from the registry that was just scanned: the typefaces that
 * have a regular, by name.
 *
 * Sorted, because a reader's picker should offer the same fonts in the same
 * order on every machine this is deployed to. `fs.readdirSync` answers in
 * whatever order the filesystem keeps the directory in, which differs between an
 * image layer and a working tree and can change when a file is added.
 */
function fillFontArray(registry, array) {
  array.length = 0;
  array.push(
    ...Object.keys(registry)
      .filter((typeface) => registry[typeface][cutKey(400, "normal")])
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  );
}

export async function scanFonts(dir, root = dir) {
  const files = fs.readdirSync(dir);

  for (const file of files) {
    try {
      if (dir && file) {
        // Check if dir and file are not null
        const filePath = path.join(dir, file);
        const isDirectory = fs.statSync(filePath).isDirectory();
        if (isDirectory) {
          const nmods = process.env.NEXT_PUBLIC_IS_APP_FOLDER
            ? "/app/node_modules"
            : "node_modules";
          const slides = process.env.NEXT_PUBLIC_IS_APP_FOLDER
            ? "/app/slides"
            : "slides";
          if (
            filePath.startsWith(".") ||
            filePath.startsWith(nmods) ||
            filePath.startsWith(slides)
          )
            continue;
          scanFonts(filePath, root);
        } else {
          // All other files.
          const fileName = path.basename(file);
          const relativePath = path.relative(root, filePath);
          const p = relativePath.replace(/\\/g, "/");
          const cut = parseFontFile(file);
          if (cut && p.startsWith("main-fonts/")) {
            recordFont(mainFonts, cut.typeface, cut.weight, cut.style, cut.container, "assets/" + p);
          }
          if (cut && p.startsWith("nav-fonts/")) {
            recordFont(navFonts, cut.typeface, cut.weight, cut.style, cut.container, "assets/" + p);
          }
        }
      }
    } catch (err) {
      console.error(`Error reading file while scanning fonts ${file}`, err);
    }
  }

  // The outermost call, once every subdirectory has been walked: the offered
  // order is decided here rather than as files arrive, because it is a property
  // of the whole directory and not of the order it was enumerated in.
  if (dir === root) {
    fillFontArray(mainFonts, mainFontsArray);
    fillFontArray(navFonts, navFontsArray);
  }
}

/**
 * If it's the root dir, dirPrefix should be an empty string.
 */
// Persistent snapshot across scans
let lastFileSnapshot = new Map();

/**
 * What the last scan derived from every file it saw, keyed by fullPath (the
 * `md/...` form, the same string lastFileSnapshot uses): `{ mtime, permissions,
 * text, blocks }`. A scan rebuilds the index from scratch, and deriving all of
 * that again meant opening the entire corpus each time - with NEXT_AUTOSCAN on,
 * once per keystroke-triggered save anywhere under md/. An entry whose mtime
 * still matches is carried forward whole instead of read again.
 *
 * `text` and `blocks` are here so that a search can decide which files are worth
 * opening without touching the disk; they are never what a reader is answered
 * from. `corpus-search` states that rule and `searchCorpus` below obeys it: a
 * candidate proposed here is read from disk again before a single word of it
 * reaches anyone.
 *
 * What this assumes: that mtime moves when the content does. Where it does not
 * - a filesystem with coarse timestamps, a restore that preserves mtimes - the
 * carried-forward directive goes stale and the navigation tree disagrees with
 * the page for that file until the next real change. The page handler reads the
 * file itself and refuses correctly regardless, so this costs visibility, never
 * access. The assumption is not new: the watcher's own `modified` list already
 * rests on exactly this comparison. This extends its reach, it does not
 * introduce it.
 *
 * Rebuilt from the files each scan saw, so a deleted file's entry does not
 * survive it.
 */
let lastIndexEntries = new Map();

/**
 * Whether a path names an upload Nextcloud has not finished yet
 * (`<name>.ocTransferId<digits>.part`). Such a file is not part of the corpus:
 * no scan indexes it, and the watcher does not react to it. Only that pattern,
 * since an ordinary attachment may end in `.part` too.
 */
export function isUnfinishedUpload(filePath) {
  return /\.ocTransferId\d+\.part$/.test(filePath);
}

/**
 * Scans all markdown files recursively and detects added/removed/modified files.
 * Returns { added, removed, modified } with full paths like "md/subdir/file.md".
 *
 * The corpus may change while this runs. What disappears or cannot be read is
 * left out and logged, and the scan completes for the rest. Only a root that
 * cannot be listed rejects, before anything of the last index is touched.
 */
export async function scanFiles(prefix, dir, resetFonts = false, root = dir) {
  const previousSnapshot = new Map(lastFileSnapshot);
  const newSnapshot = new Map();

  // Listed once for both walks, so that no listing of the root can fail after
  // the index was reset.
  const rootFiles = fs.readdirSync(dir);

  // Each path this scan leaves out is logged once, whichever step noticed it.
  const leftOut = new Set();
  function leaveOut(filePath, error) {
    if (leftOut.has(filePath)) return;
    leftOut.add(filePath);
    if (!error || error.code === "ENOENT") {
      console.log(`[Scan] left out, it disappeared: ${filePath}`);
    } else {
      console.error(`[Scan] left out, it cannot be read: ${filePath}`, error);
    }
  }

  // Recursively collect file mtimes
  function snapshotDir(d, files = fs.readdirSync(d)) {
    for (const f of files) {
      if (isUnfinishedUpload(f)) continue;
      const filePath = path.join(d, f);
      try {
        const stat = fs.statSync(filePath);
        if (stat.isDirectory()) {
          // Skip excluded folders
          const nmods = process.env.NEXT_PUBLIC_IS_APP_FOLDER ? "/app/node_modules" : "node_modules";
          const slides = process.env.NEXT_PUBLIC_IS_APP_FOLDER ? "/app/slides" : "slides";
          if (
            filePath.startsWith(".") ||
            filePath.startsWith(nmods) ||
            filePath.startsWith(slides)
          )
            continue;
          snapshotDir(filePath);
        } else if (path.extname(f) === ".md") {
          const rel = prefix + path.relative(root, filePath).replace(/\\/g, "/");
          newSnapshot.set(rel, stat.mtimeMs);
        }
      } catch (error) {
        leaveOut(filePath, error);
      }
    }
  }

  snapshotDir(dir, rootFiles);

  // Diff detection
  const added = [];
  const removed = [];
  const modified = [];

  for (const [file, mtime] of newSnapshot) {
    if (!previousSnapshot.has(file)) {
      added.push(file);
    } else if (previousSnapshot.get(file) !== mtime) {
      modified.push(file);
    }
  }

  for (const [file] of previousSnapshot) {
    if (!newSnapshot.has(file)) {
      removed.push(file);
    }
  }

  // Save new snapshot
  lastFileSnapshot = newSnapshot;

  // Reset old global data (compatibility)
  dirPrefix = prefix;
  Object.keys(mdFilesMap).forEach(key => delete mdFilesMap[key]);
  Object.keys(filesMap).forEach(key => delete filesMap[key]);
  Object.keys(mdFilesDir).forEach(key => delete mdFilesDir[key]);
  if (resetFonts) {
    Object.keys(mainFonts).forEach(key => delete mainFonts[key]);
    mainFontsArray.length = 0;
    Object.keys(navFonts).forEach(key => delete navFonts[key]);
    navFontsArray.length = 0;
  }
  mdFilesDirStructure = {};

  // Rebuild maps
  scanFilesInternal(dir, root, leaveOut, rootFiles);

  // Build file metadata
  const carriedEntries = lastIndexEntries;
  const currentEntries = new Map();
  const scannedFiles = Object.keys(mdFilesDir);
  let mdFiles = await Promise.all(
    scannedFiles.map(async (file) => {
      const pwe = mdFilesDir[file];
      const folders = pwe.split("/").slice(0, -1).join("/");
      const folderArray = folders.split("/");
      if (folderArray.length === 1 && folderArray[0] === "") {
        folderArray.pop();
      }
      const absPath = path.join(dir, file);
      const relFullPath = prefix + file;
      // Carry the entry forward when the file has not moved since the last scan
      // saw it, and open the file only otherwise. The first scan of a process
      // finds an empty map and therefore reads everything, which needs no branch
      // of its own. The condition is the one it always was: same path and same
      // mtime reuses everything the entry holds, anything else derives all of it
      // from one read.
      const carried = carriedEntries.get(relFullPath);
      let mtime, derived;
      try {
        mtime = fs.statSync(absPath).mtimeMs;
        derived = carried && carried.mtime === mtime ? carried : await readCorpusFile(absPath);
      } catch (error) {
        leaveOut(absPath, error);
        return {};
      }
      const { permissions, directiveLine, text, propertyText, blocks, references, noteLinks, title } = derived;
      currentEntries.set(relFullPath, { mtime, permissions, directiveLine, text, propertyText, blocks, references, noteLinks, title });
      return {
        [file]: {
          path: file,
          fullPath: relFullPath, // <-- new: full md/... path
          absolutePath: absPath,
          pathWithoutExt: pwe,
          folders,
          folderArray,
          depth: folders === "" ? 0 : folders.split("/").length,
          fileName: file.split("/").pop(),
          fileNameWithoutExtension: pwe.split("/").pop().split(".")[0],
          lastFolder: pwe.split("/").slice(-2, -1)[0] || "",
          cssName: makeSafeForCSS(folders),
          permissions,
          mtime,
        },
      };
    })
  );

  // Built from the files this scan saw, so a removed file's entry is gone.
  lastIndexEntries = currentEntries;

  // What was found but not indexed is gone from everything this scan produces,
  // and from its snapshot, so the next scan that can read it reports it as added.
  const foundPaths = new Set([...newSnapshot.keys(), ...scannedFiles.map((file) => prefix + file)]);
  for (const fullPath of foundPaths) {
    if (currentEntries.has(fullPath)) continue;
    const file = fullPath.slice(prefix.length);
    leaveOut(path.join(dir, file));
    if (newSnapshot.delete(fullPath) && previousSnapshot.has(fullPath)) removed.push(fullPath);
    for (const list of [added, modified]) {
      const at = list.indexOf(fullPath);
      if (at !== -1) list.splice(at, 1);
    }
    // A scan started in the meantime has rebuilt the maps from its own walk.
    if (lastFileSnapshot === newSnapshot) dropFromMaps(file);
  }

  // Flatten
  mdFiles = Object.assign({}, ...mdFiles);

  // In the order the navigation tree lists them (`material-names`).
  mdFiles = Object.entries(mdFiles)
    .sort(([, a], [, b]) => compareCorpusFiles(a, b))
    .reduce((acc, [key, value]) => {
      acc[key] = value;
      return acc;
    }, {});

  mdFilesDirStructure = mdFiles;

  await rebuildTimedPermissionSchedule(currentEntries);

  // Against the `filesMap` this scan rebuilt, so an attachment added since the
  // last one is found without opening the page that embeds it.
  rebuildAttachmentIndex(currentEntries);
  logUnclosedBlocks(currentEntries);
  logUnreadableWindows(currentEntries);
  grantEpoch += 1;

  return { added, removed, modified };
}

/** Takes one Markdown file, named relative to the root, out of the link maps. */
function dropFromMaps(file) {
  delete mdFilesDir[file];
  const name = path.basename(file, ".md");
  const rest = (mdFilesMap[name] ?? []).filter((other) => other !== file);
  if (rest.length > 0) mdFilesMap[name] = rest;
  else delete mdFilesMap[name];
}

/** Fills the maps from one folder; `leaveOut` is told each entry that fails. */
function scanFilesInternal(dir, root, leaveOut, files = fs.readdirSync(dir)) {
  for (const file of files) {
    if (isUnfinishedUpload(file)) continue;
    try {
      if (dir && file) {
        // Check if dir and file are not null
        const filePath = path.join(dir, file);
        const isDirectory = fs.statSync(filePath).isDirectory();

        if (isDirectory) {
          const nmods = process.env.NEXT_PUBLIC_IS_APP_FOLDER
            ? "/app/node_modules"
            : "node_modules";
          const slides = process.env.NEXT_PUBLIC_IS_APP_FOLDER
            ? "/app/slides"
            : "slides";
          if (
            filePath.startsWith(".") ||
            filePath.startsWith(nmods) ||
            filePath.startsWith(slides)
          )
            continue;
          scanFilesInternal(filePath, root, leaveOut);
        } else if (path.extname(file) === ".md") {
          // MD files.
          const fileNameWithoutExt = path.basename(file, ".md");
          const relativePath = path.relative(root, filePath);
          const p = relativePath.replace(/\\/g, "/");
          // MD files.
          const dirPathWithoutFileName = path.dirname(relativePath);
          let p2 = dirPathWithoutFileName.replace(/\\/g, "/");
          p2 = p2 + "/" + fileNameWithoutExt;
          if (p2.startsWith("./")) {
            p2 = p2.slice(2);
          }
          mdFilesDir[p] = p2;
          if (mdFilesMap[fileNameWithoutExt]) {
            mdFilesMap[fileNameWithoutExt].push(p);
          } else {
            mdFilesMap[fileNameWithoutExt] = [p];
          }
        } else {
          // All other files.
          const fileName = path.basename(file);
          const relativePath = path.relative(root, filePath);
          const p = relativePath.replace(/\\/g, "/");
          if (filesMap[fileName]) {
            filesMap[fileName].push(p);
          } else {
            filesMap[fileName] = [p];
          }
          const cut = parseFontFile(file);
          if (cut && p.startsWith("assets/main-fonts/")) {
            recordFont(mainFonts, cut.typeface, cut.weight, cut.style, cut.container, p);
          }
          if (cut && p.startsWith("assets/nav-fonts/")) {
            recordFont(navFonts, cut.typeface, cut.weight, cut.style, cut.container, p);
          }
        }
      }
    } catch (err) {
      leaveOut(path.join(dir, file), err);
    }
  }

  // As in `scanFonts`, and for the same reason: the offered order belongs to the
  // whole directory, so it is settled once the walk is over. The two scans reach
  // the same files by different paths and must leave the same structures behind.
  if (dir === root) {
    fillFontArray(mainFonts, mainFontsArray);
    fillFontArray(navFonts, navFontsArray);
  }
}

export function lucideIcon(name, color, size = 18) {
  let svg = lucideIcons[name];
  svg = svg.replace('width="24"', `width="${size}"`);
  svg = svg.replace('height="24"', `height="${size}"`);
  return `<span style="color: ${color};">${svg}</span>`;
}

/**
 * The six colours Obsidian 1.14 gives a highlight, keyed by the emoji that
 * selects them. The emoji stands directly after the opening `==` and is not
 * part of the text: `==🔴Important==`.
 */
export const highlightColors = {
  "🔴": "red",
  "🟠": "orange",
  "🟡": "yellow",
  "🟢": "green",
  "🔵": "blue",
  "🟣": "purple",
};

// `==` not followed by a third `=`, an optional colour emoji (with the variation
// selector some keyboards append), then text that holds no `==` of its own and
// no line break. Requiring a non-blank character keeps `== ==` and `a === b`
// from turning into an empty mark.
const highlightRegex = new RegExp(
  `^==(?!=)(${Object.keys(highlightColors).join("|")})?\\uFE0F?((?:[^=\\n]|=(?!=))*?[^\\s=])==`,
  "u"
);

/**
 * A `marked` extension for Obsidian's `==highlight==`. Being an inline token is
 * what keeps it out of code spans and fenced blocks without parking them first:
 * the lexer never hands those to an inline tokenizer.
 */
export const highlightExtension = {
  extensions: [
    {
      name: "highlight",
      level: "inline",
      start(src) {
        const index = src.indexOf("==");
        return index < 0 ? undefined : index;
      },
      tokenizer(src) {
        const match = highlightRegex.exec(src);
        if (!match || !match[2].trim()) return undefined;
        return {
          type: "highlight",
          raw: match[0],
          color: match[1] ? highlightColors[match[1]] : null,
          tokens: this.lexer.inlineTokens(match[2]),
        };
      },
      renderer(token) {
        const color = token.color ? ` sl-mark-${token.color}` : "";
        return `<mark class="sl-mark${color}">${this.parser.parseInline(token.tokens)}</mark>`;
      },
    },
  ],
};

/**
 * `options.embedDefaults` makes every embedded module element render as it does
 * with the module off - the presentation and document views pass it, because
 * interactive elements belong to the page view (`exam-embedding`).
 */
export async function preParse(md, req, options = {}) {
  let r = md;
  r = await removeForbiddenContent(r, req);
  // Note embeds first (`note-embedding`, design D6): the host's hidden blocks
  // are gone, so an embed inside one is never resolved, and everything after
  // this treats the inserted text as the host's own.
  r = await preReplaceNoteEmbeds(r, req, { chain: hostChain(req, options), depth: 0, embedded: { count: 0 } });
  // After the permission filter, so a block inside a hidden section is already
  // gone, and before preMarkCode, so the block is not protected as code.
  r = await preReplaceEmbeds(r, req, { defaultsOnly: options.embedDefaults === true });
  r = await preReplacePlantUml(r, req);
  r = await preReplaceMermaid(r, req);
  r = preMarkCode(r);
  r = preReplaceInlineFootnotes(r);
  // Before the wiki links, so a trailing `^id` is gone before anything else
  // reads the line.
  r = preReplaceBlockMarkers(r);
  r = preReplaceObsidianFileLinks(r, req);
  r = preMarkCallouts(r);
  r = preprocessFragments(r)
  r = preprocessSideBySide(r);
  r = unmarkCode(r);
  return r;
}

/**
 * The passages of `md` this session may see, in document order, each carrying
 * the offset in `md` it was taken from.
 *
 * This is the one implementation of inline block filtering, and it hands back a
 * list rather than a string on purpose. Removing a block makes the text before
 * it and the text after it adjacent, and a search reading the joined form can
 * find a term across that seam - a term nobody wrote, assembled out of two
 * passages a hidden block used to separate. A caller that never sees the two
 * sides in one string cannot report such a match, so the seam is closed by
 * construction rather than by a boundary check every future caller would have
 * to remember.
 *
 * `removeForbiddenContent` below joins the list and is what the render pipeline
 * uses; `corpus-search` matches within each segment separately. Neither of them
 * restates the rule this function applies - `hasSomeRoles` decides, as it does
 * for the rendered page.
 */
export async function filterForbiddenSegments(md, req) {
  const { blocks, strayClosers } = resolveInlineBlocks(md);
  if (blocks.length === 0 && strayClosers.length === 0) {
    // Nothing to decide, so nothing to resolve a context for: a document that
    // carries no inline directive must not cost a lookup.
    return [{ text: md, offset: 0 }];
  }
  const shown = [];
  if (blocks.length > 0) {
    // Awaited once, ahead of the fan-out below. Every block of the document is
    // then decided against the same reference time, so a window cannot close
    // between the first paragraph of a page and the last.
    const { referenceDate } = await getPermissionContext(req);
    // Each level by its own directive first, as a block on its own is decided.
    const own = await Promise.all(
      blocks.map(async ({ entries }) => {
        if (entries.length === 0) {
          return false;
        }
        return directiveAdmits(req, entries, referenceDate);
      })
    );
    // Then down the nest: a nested block is shown only where every block
    // enclosing it is (`role-resolution`). Roles combine with OR within one
    // directive and with AND across levels, which no single entry list could
    // say. Blocks come by `start`, so a parent is settled before its children.
    blocks.forEach((block, i) => {
      shown[i] = own[i] && (block.parent === null || shown[block.parent]);
    });
  }

  // What is taken out, as ranges of `md`: a hidden block whole, the blocks
  // nested in it with it; of a shown one its opening line and its closing `@@@`;
  // and every closing line that closed nothing. Ranges overlap where blocks
  // nest, and the walk below merges them. What lies between them survives.
  const cuts = strayClosers.map(({ start, end }) => [start, end]);
  blocks.forEach((block, i) => {
    if (!shown[i]) {
      cuts.push([block.start, block.end]);
      return;
    }
    cuts.push([block.start, block.contentStart]);
    cuts.push([block.contentEnd, block.end]);
  });
  cuts.sort((a, b) => a[0] - b[0]);

  const segments = [];
  // An empty passage is not a passage. Two adjacent blocks leave one between
  // them, and carrying it would put a zero-length segment into every offset the
  // search reports against.
  const keep = (from, to) => {
    if (to > from) {
      segments.push({ text: md.slice(from, to), offset: from });
    }
  };
  let carried = 0;
  for (const [from, to] of cuts) {
    keep(carried, from);
    carried = Math.max(carried, to);
  }
  keep(carried, md.length);
  return segments;
}

/**
 * The document as the session may read it: the surviving passages, joined. The
 * render pipeline's caller of the function above, and the reason that function
 * exists in two forms at all.
 */
async function removeForbiddenContent(md, req) {
  const segments = await filterForbiddenSegments(md, req);
  return segments.map((segment) => segment.text).join("");
}

// ################### Embedded module elements ###################

/**
 * The kinds of element a module can place in a page, as fenced blocks with the
 * info string `safelearn-<kind>` and `key: value` lines as their body
 * (`exam-embedding`). A kind listed here renders a teacher notice while no
 * handler is registered for it; any other kind renders nothing for anyone.
 */
export const knownEmbedKinds = Object.freeze(["test", "results", "gradebook", "live"]);

const embedHandlers = new Map();
let embedClientScript = null;

/**
 * Registers what a block of `kind` renders to while the module is active.
 * `handler(params, req)` returns the HTML placeholder the module's client
 * mounts into, or "" for nothing. It renders no data on the server - the
 * element fetches its own - so the page stays decided by permission alone.
 */
export function registerEmbedHandler(kind, handler) {
  embedHandlers.set(kind, handler);
}

/**
 * The module script a page view loads when, and only when, it carries at least
 * one placeholder. Set by the module at start-up; without it no page names the
 * script.
 */
export function registerEmbedClientScript(src) {
  embedClientScript = src;
}

let openTestsCheck = null;

/**
 * Whether a request's session has a test open for it right now, which turns a
 * student's Exams button violet. Set by the module at start-up.
 */
export function registerOpenTestsCheck(check) {
  openTestsCheck = check;
}

let lessonGuide = null;

/**
 * What leads a reader along their courses' lesson logs (`reader-lesson-guide`,
 * design D1), set by the module at start-up: `courses(req)` answers the
 * reader's courses (`[{ id, subject, className, curriculum, family }]`) at once, the one
 * whose next lesson comes first at the front; `studentCourses(req)` those of them the
 * session is a student of (`reader-lesson-log-entry`); `script` is the module script that fills
 * the tabs and the material view (`reader-topic-tabs`). Null takes it away again.
 */
export function registerLessonGuide(guide) {
  lessonGuide = guide;
}

/**
 * What leads the reader of this request: `{ courses, course, open, view }` with
 * the course chosen, whether the reader keeps the material view open, and what
 * the sidebar shows first, `material` or `tree` - always the tree for a course
 * without a curriculum (`reader-topic-tabs`, design D5, D6). Null for a reader
 * without a course, without the module, and when the module fails: they have
 * the tree alone.
 */
async function guideOf(req) {
  if (lessonGuide === null) return null;
  if (req.lessonGuide === undefined) {
    let courses = [];
    try {
      courses = lessonGuide.courses(req);
    } catch (error) {
      console.error("The reader's courses could not be read; the sidebar shows the tree:", error);
    }
    if (courses.length === 0) {
      req.lessonGuide = null;
    } else {
      const { sv, gc } = (await getPermissionContext(req)).preferences;
      const course = rememberedCourse(courses, gc);
      const open = sv !== "t";
      req.lessonGuide = { courses, course, open, view: open && course.curriculum ? "material" : "tree" };
    }
  }
  return req.lessonGuide;
}

/**
 * The courses with a lesson log this request reaches as a student, for the top
 * bar's button, the choice "Start with" and the root (`reader-lesson-log-entry`):
 * none for a session acting as a teacher, without the module, and when the
 * module fails. Read once per request.
 */
export function studentCoursesOf(req) {
  req.studentLogCourses ??= (async () => {
    if (lessonGuide === null || (await hasSomeRoles(req, ["teacher"], true))) return [];
    try {
      return lessonGuide.studentCourses(req);
    } catch (error) {
      console.error("The student's courses could not be read; the page offers no lesson log:", error);
      return [];
    }
  })();
  return req.studentLogCourses;
}

/** A course as its students know it: subject and class. */
const logCourseName = ({ subject, className }) => `${subject} · ${className.toUpperCase()}`;

/**
 * The top bar's way to the lesson log (`reader-lesson-log-entry`, design D2):
 * a link with one course, a button with the list of them with several, the
 * remembered one marked. The page script opens and closes the list.
 */
async function lessonLogButton(req, t) {
  const courses = await studentCoursesOf(req);
  if (courses.length === 0) return "";
  const name = escapeHtmlAttribute(t("app.topbar.lessonLog"));
  const look = `id="slLogButton" class="sl-button sl-exam-button" title="${name}" aria-label="${name}"`;
  const content = `${lucideIcon("CalendarDays")}<span class="sl-exam-button-label">${name}</span>`;
  if (courses.length === 1) return `<a ${look} href="${lessonLogPage(courses[0])}">${content}</a>`;
  const current = rememberedCourse(courses, (await getPermissionContext(req)).preferences.gc);
  const items = courses.map(
    (course) =>
      `<a role="menuitem" tabindex="-1" href="${lessonLogPage(course)}" data-course="${course.id}"${course === current ? ' aria-current="true"' : ""}>${escapeHtmlAttribute(logCourseName(course))}</a>`
  );
  return `<div class="sl-log-choice">
        <button type="button" ${look} aria-haspopup="menu" aria-expanded="false" aria-controls="slLogCourses">${content}</button>
        <div id="slLogCourses" class="sl-log-courses" role="menu" aria-label="${name}" hidden>${items.join("")}</div>
      </div>`;
}

function escapeHtmlAttribute(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * The placeholder an element mounts into. Kind and parameters travel as
 * `data-*` attributes, which `DOMPurify.sanitize` keeps; the values are
 * escaped, and a key that is not a plain word is dropped rather than escaped,
 * since it becomes part of an attribute name.
 */
export function embedPlaceholder(kind, params, loadingText = "Loading…") {
  const attributes = [`class="sl-embed"`, `data-sl-embed="${escapeHtmlAttribute(kind)}"`];
  for (const [key, value] of Object.entries(params)) {
    attributes.push(`data-sl-${key}="${escapeHtmlAttribute(value)}"`);
  }
  return `<div ${attributes.join(" ")}><span class="sl-embed-status">${escapeHtmlAttribute(loadingText)}</span></div>`;
}

/**
 * What a block renders to while no handler is registered for its kind: for a
 * known kind, a short notice for a session acting as a teacher - the same rule
 * as `@@@ teacher`, so a teacher in student view sees what a student sees - and
 * nothing for anyone else. The notice carries no data and makes no request.
 */
async function defaultEmbed(kind, req) {
  if (!knownEmbedKinds.includes(kind)) return "";
  if (!(await hasSomeRoles(req, ["teacher"], true))) return "";
  const { t } = await i18nOf(req);
  return `<div class="sl-embed-notice">${t("app.embed.unavailable", { kind: `<code>${escapeHtmlAttribute(kind)}</code>` })}</div>`;
}

function parseEmbedParams(body) {
  const params = {};
  for (const line of body) {
    const match = /^\s*([A-Za-z][A-Za-z0-9-]*)\s*:\s*(.*?)\s*$/.exec(line);
    if (match) params[match[1].toLowerCase()] = match[2];
  }
  return params;
}

/**
 * Replaces every top-level `safelearn-<kind>` fenced block with what its kind
 * renders to. A block written inside a longer fence - an example of the syntax
 * in documentation - is part of that fence's text and stays as it is, and so
 * does a block that is never closed.
 *
 * A document without such a block costs nothing: no permission question is
 * asked unless a block is found.
 */
export async function preReplaceEmbeds(md, req, { defaultsOnly = false } = {}) {
  if (!md.includes("safelearn-")) return md;
  const lines = md.split("\n");
  const fence = /^[ \t]{0,3}(`{3,}|~{3,})(.*)$/;
  const blocks = [];
  let open = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, "");
    if (open === null) {
      const match = fence.exec(line);
      if (match) {
        const embed = /^safelearn-([a-z0-9-]+)$/i.exec(match[2].trim());
        open = { start: i, marker: match[1], kind: embed ? embed[1].toLowerCase() : null };
      }
    } else {
      const trimmed = line.trim();
      if (trimmed.length >= open.marker.length && trimmed === open.marker[0].repeat(trimmed.length)) {
        if (open.kind !== null) blocks.push({ ...open, end: i });
        open = null;
      }
    }
  }
  if (blocks.length === 0) return md;

  const rendered = await Promise.all(
    blocks.map(async ({ start, end, kind }) => {
      const handler = defaultsOnly ? undefined : embedHandlers.get(kind);
      if (handler === undefined) return defaultEmbed(kind, req);
      return handler(parseEmbedParams(lines.slice(start + 1, end)), req);
    })
  );
  // From the last block back, so the line numbers of the earlier ones hold. The
  // blank lines around the HTML make it an HTML block of its own for marked.
  for (let b = blocks.length - 1; b >= 0; b--) {
    const { start, end } = blocks[b];
    lines.splice(start, end - start + 1, ...(rendered[b] ? ["", rendered[b], ""] : [""]));
  }
  return lines.join("\n");
}

/** Whether a rendered body holds a placeholder the module's client mounts into. */
function carriesEmbedPlaceholder(html) {
  return html.includes('class="sl-embed"');
}

// ################### Searching the corpus ###################

/**
 * The shortest query the search will answer, and how long the field waits after
 * a keystroke before issuing one.
 *
 * Both are security parameters rather than comfort ones: together they bound how
 * fast a reader can probe the corpus, and the minimum length bounds how much of
 * it one probe can be about. Measured against the production corpus - 279 files,
 * 1.41 MB - by counting the files a query of each length proposes as candidates:
 *
 *   1 character  -> 273 of 279 files, for the median query
 *   2 characters -> 173
 *   3 characters -> 101
 *   4 characters -> 42
 *
 * One and two characters return most of the corpus whatever they are, so they
 * measure the corpus rather than search it; three is where a query starts being
 * about something. A shorter one is refused rather than truncated or answered
 * empty, because a refusal is the only answer that says nothing about what is
 * there.
 *
 * 250 ms is longer than an answer takes - the slowest three-character query
 * measured against that corpus, the one that opens 200 of its files, is answered
 * in about 90 ms and most are answered in tens - so the reader never waits on a
 * queue, and it is short enough not to feel like a delay. It also means that
 * typing issues no query at all until the reader pauses, so a probe costs a
 * pause each.
 */
export const minimumQueryLength = 3;
export const searchDebounceMs = 250;

/**
 * How much of the surrounding passage a snippet quotes on either side. Read
 * against the real sidebar: the column is about 230 px wide, and this is what
 * fills three or four lines of it rather than a paragraph.
 */
const snippetContext = 60;

/** `text`, safe to put inside a regular expression as a literal. */
function escapeForRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Where `query` occurs in `text`, case-insensitively, as offsets into `text`.
 *
 * A regular expression rather than `indexOf` over a lowercased copy: lowercasing
 * changes the length of a few characters, and an offset taken against a copy of
 * a different length would quote the wrong part of the passage.
 */
function occurrencesIn(text, query) {
  const regex = new RegExp(escapeForRegExp(query), "gi");
  const at = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    at.push(match.index);
    // A query of at least three characters cannot be empty, so lastIndex always
    // advances; this is the guard against a future caller passing one that is.
    if (match.index === regex.lastIndex) regex.lastIndex++;
  }
  return at;
}

/**
 * The files that could answer `query`, as fullPaths, from the index alone.
 *
 * This is the whole of what the index is allowed to decide. It touches no disk
 * and asks no permission question, and it is deliberately generous: a file it
 * proposes may turn out to be one the session may not see, or one whose text has
 * changed since the scan. Both of those are settled by reading the file, which
 * is what makes an index that has gone stale cost a wasted read rather than a
 * disclosure.
 */
function candidatePaths(query) {
  const needle = query.toLowerCase();
  const paths = [];
  for (const [fullPath, entry] of lastIndexEntries) {
    if (
      fullPath.toLowerCase().includes(needle) ||
      entry.text.toLowerCase().includes(needle) ||
      entry.propertyText.toLowerCase().includes(needle)
    ) {
      paths.push(fullPath);
    }
  }
  return paths;
}

/**
 * A heading's text as the rendered page will show it.
 *
 * The client finds the heading to scroll to by comparing this against the
 * `textContent` of a `.docanchor`, so what is stripped here is what the renderer
 * turns into markup rather than into text: an embedded image becomes an `<img>`
 * and contributes nothing, a wiki link becomes its alias or its target, code
 * spans and emphasis keep their content and lose their delimiters, and the
 * fragment marker is consumed before a deck is built.
 *
 * A heading whose wiki link names no file of the corpus is left as written by
 * the renderer and stripped here, so the two disagree and the jump finds
 * nothing. That is a jump that does not happen, never a jump to the wrong place:
 * a target that is not found is a no-op by construction.
 */
function headingText(raw) {
  return raw
    .replace(/##fragment(?=\s|$)/g, "")
    .replace(/!\[\[[^\]\n]*\]\]/g, "")
    .replace(/\[\[[^\]\n|]*\|([^\]\n]*)\]\]/g, "$1")
    .replace(/\[\[([^\]\n]*)\]\]/g, "$1")
    .replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, "")
    .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, "$1")
    .replace(/`+/g, "")
    .replace(/\*\*|__|\*|~~/g, "")
    .replace(/\s+#+\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The ATX headings of the filtered content, in the order the session will see
 * them, each numbered by how many headings of the same text came before it.
 *
 * The occurrence number is counted over the filtered content and nowhere else -
 * a corpus of exam questions repeats `## Answer` dozens of times, and the reader
 * has to land on the one the search found. The client repeats this count over
 * the rendered page, which is the same document filtered the same way, so the
 * two agree.
 *
 * Fenced code is skipped so a `#` inside a fence is not read as a heading. The
 * fence state is per passage: a fence that opened in one passage and closed in
 * another would be a fence spanning the place a hidden block was cut out, which
 * is not something the document as written says.
 */
function headingsOf(segments) {
  const headings = [];
  const seen = new Map();
  segments.forEach((segment, index) => {
    let fenced = false;
    let at = 0;
    for (const line of segment.text.split("\n")) {
      if (/^ {0,3}(?:```|~~~)/.test(line)) {
        fenced = !fenced;
      } else if (!fenced) {
        const heading = line.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/);
        if (heading) {
          const text = headingText(heading[2] ?? "");
          const occurrence = (seen.get(text) ?? 0) + 1;
          seen.set(text, occurrence);
          headings.push({ text, occurrence, segment: index, offset: at });
        }
      }
      at += line.length + 1;
    }
  });
  return headings;
}

/** The heading a match at `offset` of segment `index` stands under, or null. */
function headingAt(headings, index, offset) {
  let found = null;
  for (const heading of headings) {
    if (heading.segment > index) break;
    if (heading.segment === index && heading.offset > offset) break;
    found = heading;
  }
  return found;
}

/**
 * The passage around a match, quoted from the one segment it was found in.
 *
 * Clipped to that segment's own bounds, so a snippet cannot be assembled out of
 * two passages a hidden block used to separate. That is the same rule the
 * matching itself obeys, restated where the text is quoted rather than assumed.
 * Its marks are taken off after the cut, so they are never looked for in what
 * the session may not see.
 */
function snippetAround(segment, offset, length) {
  const from = Math.max(0, offset - snippetContext);
  const to = Math.min(segment.text.length, offset + length + snippetContext);
  const quoted = readableText(segment.text.slice(from, to), insideFence(segment.text, from));
  return `${from > 0 ? "…" : ""}${quoted}${to < segment.text.length ? "…" : ""}`;
}

/**
 * What one candidate file contributes to an answer, or null when it contributes
 * nothing - which is what a file the session may not see contributes, and what a
 * file whose text no longer holds the query contributes. The two are the same
 * answer on purpose.
 *
 * Everything below is derived from the file as it stands on disk right now and
 * from the permission rules as they apply to this request. The index proposed
 * this file; it decides nothing about it.
 */
async function answerFromFile(req, file, query) {
  let raw;
  try {
    raw = await fs.promises.readFile(file.absolutePath, "utf8");
  } catch {
    // A file the index still names and the disk no longer has is a file that
    // matches nothing. It is not an error a reader is told about.
    return null;
  }

  // The same steps the page handler performs before anything else, in the same
  // order: the frontmatter it splits off, the whole-file directive, the comments.
  const split = splitFrontmatter(raw, file.absolutePath);
  let content = split.body;
  const permissions = parseFirstLineForPermissions(content.split("\n")[0]);
  if (permissions !== null) {
    const { visible } = await resolveFileVisibility(req, permissions);
    if (!visible) {
      return null;
    }
    content = content.split("\n").slice(1).join("\n");
  }
  // Comments next, before anything is decided or matched (`obsidian-comments`),
  // so a comment is never matched and never quoted.
  content = stripComments(content);

  const segments = await filterForbiddenSegments(content, req);
  const headings = headingsOf(segments);
  // The property values come after the body, decided by the same directive,
  // each a passage of its own so a list is matched item by item and a snippet
  // quotes the one value that matched. No heading stands over them, so a match
  // there is ranked like a match in body text; names are not part of them.
  for (const value of propertyValuesText(split.properties).split("\n")) {
    if (value !== "") {
      segments.push({ text: value, offset: null, properties: true });
    }
  }

  // Matched inside each passage separately. Nothing here ever holds the joined
  // document, so a match across the place a hidden block was removed cannot be
  // found in the first place.
  const found = [];
  segments.forEach((segment, index) => {
    for (const offset of occurrencesIn(segment.text, query)) {
      found.push({
        segment,
        index,
        offset,
        heading: segment.properties ? null : headingAt(headings, index, offset),
      });
    }
  });

  const inName = occurrencesIn(file.fileNameWithoutExtension, query).length > 0;
  if (found.length === 0 && !inName) {
    return null;
  }

  // One entry per heading the session may see, in the order the filtered content
  // puts them in. The heading and its occurrence and nothing else: one snippet
  // per document is what the sidebar has room to show, and what is not shown is
  // not sent.
  const underHeadings = [];
  const already = new Set();
  for (const match of found) {
    if (!match.heading) continue;
    const key = `${match.heading.occurrence}:${match.heading.text}`;
    if (already.has(key)) continue;
    already.add(key);
    underHeadings.push({
      text: match.heading.text,
      occurrence: match.heading.occurrence,
    });
  }

  const first = found[0];
  // The unit the file name spells out (`material-names`): the page's number, or
  // its position alone in a folder without one, its name and its kind.
  const unit = parsePageName(file.fileName);
  return {
    name: file.fileNameWithoutExtension,
    title: unit.name,
    number: pagePlace(file.path).number ?? unit.positionText,
    kind: unit.kind,
    path: `/${encodePathPreservingSlashes(file.fullPath)}`,
    snippet: first ? snippetAround(first.segment, first.offset, query.length) : null,
    headings: underHeadings,
    // Not part of the answer - stripped before it is sent - but what the order of
    // the answer is built from.
    prominent:
      inName || headings.some((heading) => occurrencesIn(heading.text, query).length > 0),
  };
}

/**
 * What this session may be told about `query`.
 *
 * Two passes, and the split between them is the whole safety argument. The first
 * reads the index and decides only which files are worth opening. The second
 * opens each of them, resolves its whole-file directive, removes the blocks this
 * session may not see, and derives every word of the answer - the headings, the
 * order, the snippets - from what survives. Nothing an index entry holds reaches
 * a reader.
 *
 * The candidates are answered concurrently on purpose: each of them asks for the
 * request's permission context, and they all join the one build rather than
 * starting one each, so a whole query costs the identity provider a single
 * lookup however many files it opens.
 */
export async function searchCorpus(req, rawQuery) {
  const query = typeof rawQuery === "string" ? rawQuery.trim() : "";
  if (query.length < minimumQueryLength) {
    return { results: [] };
  }

  const byFullPath = new Map(
    Object.values(mdFilesDirStructure).map((file) => [file.fullPath, file])
  );
  const answers = await Promise.all(
    candidatePaths(query)
      .map((fullPath) => byFullPath.get(fullPath))
      .filter((file) => file !== undefined)
      .map((file) => answerFromFile(req, file, query))
  );

  return {
    results: answers
      .filter((answer) => answer !== null)
      .sort((a, b) => {
        // A match in the document's name or in one of its headings is what the
        // reader was probably looking for; a match in a paragraph is what they
        // get when it was not.
        if (a.prominent !== b.prominent) return a.prominent ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      })
      .map(({ prominent, ...answer }) => answer),
  };
}

function preMarkCode(md) {
  let regex = /^[ \t]*```(.*?)\n([\s\S]*?)```/gms;
  let match;
  let r = md;
  codeList = [];
  while ((match = regex.exec(r)) !== null) {
    const string = `\`\`\`${match[1].toLowerCase()}\n${match[2]}\`\`\``;
    codeList.push(string);
    r = r.replace(match[0], internalSubstitutions.code.string);
    regex = /^[ \t]*```(.*?)\n([\s\S]*?)```/gms;
  }
  return r;
}

function unmarkCode(md) {
  let c = 0;
  return md.replace(internalSubstitutions.code.regexp, () => {
    return codeList[c++];
  });
}

function preMarkCallouts(md) {
  const regex = />[\s]*\[!(.*?)\].*?\n/gs;
  let match;
  let markedMd = md;
  let offset = 0;
  while ((match = regex.exec(md)) !== null) {
    const { trimmedLines, originalLength } = getFollowingQuotedLines(
      md,
      match.index + match[0].length
    );
    const markedLines = `${internalTags.callout.string.start}\n\n${match[0]
      .trim()
      .substring(1)
      .trim()}\n${trimmedLines}\n\n${internalTags.callout.string.end}\n\n`;
    const originalSectionLength = match[0].length + originalLength; // originalLength already includes the newline
    markedMd =
      markedMd.slice(0, match.index + offset) +
      markedLines +
      markedMd.slice(match.index + originalSectionLength + offset);
    offset += markedLines.length - originalSectionLength;
  }
  return markedMd;
}

function getFollowingQuotedLines(md, index) {
  const lines = md.slice(index).split("\n");
  let i = 0;
  let originalLength = 0;
  while (i < lines.length && lines[i].trim().startsWith(">")) {
    originalLength += lines[i].length + 1; // +1 for the newline
    lines[i] = lines[i].substring(lines[i].indexOf(">") + 1); // remove leading ">"
    i++;
  }
  return { trimmedLines: lines.slice(0, i).join("\n"), originalLength };
}

function preprocessSideBySide(md) {
  const START = "##side-by-side-start";
  const END = "##side-by-side-end";
  const SEP = "##separator";

  // The three markers are matched as one block, from start to end, so that a
  // `##separator` standing on its own outside a block is left where it is.
  const blockRegex = new RegExp(`${START}[\\s\\S]*?${END}`, "g");

  return md.replace(blockRegex, (block) => {
    const content = block
      .replace(START, "")
      .replace(END, "")
      .trim();

    const columns = content.split(SEP).map(col => col.trim());
    
    // The blank lines around each column are what keeps it working: the content
    // is still Markdown at this point, and Markdown inside an HTML block is only
    // parsed when an empty line separates it from the surrounding tags.
    const htmlColumns = columns.map(col => `<div class="side-by-side-col">\n\n${col}\n\n</div>`);

    return `<div class="side-by-side">\n${htmlColumns.join("\n")}\n</div>\n\n`;
  });
}

function preprocessFragments(md) {
  const marker = internalSubstitutions.fragment_single.string;
  const r = md.replace(/##fragment(?=\s|$)/g, marker)
  return r;
}

function postprocessFragments(html) {
  const { fragment_single } = internalSubstitutions;
  const markerValue = fragment_single.string.replace(/<!--|-->/g, "").trim();

  const dom = new JSDOM(html);
  const document = dom.window.document;

  let fragmentIndex = -1;
  let started = false;

  function resetFragmentIndex() {
    fragmentIndex = -1;
    started = false;
  }

  function walk(node) {
    if (!node) return;

    const childNodes = Array.from(node.childNodes);
    for (let child of childNodes) {
      // A fragment index runs within a heading section, not across the page, so
      // an H2 or H3 starts the numbering again and closes the section that was
      // open.
      if (child.nodeType === 1 && (child.tagName === "H2" || child.tagName === "H3")) {
        resetFragmentIndex();
      }

      // The comment node preprocessFragments left behind in place of
      // `##fragment`. Meeting it advances the index and opens the section whose
      // nodes are wrapped from here on, and it is removed so that it never
      // reaches the browser.
      if (child.nodeType === 8 && child.nodeValue.trim() === markerValue) {
        fragmentIndex++;
        started = true;
        child.remove();
        continue;
      }

      if (!started) {
        if (child.nodeType === 1) walk(child);
        continue;
      }

      // The two branches below differ because a text node has no element of its
      // own to carry the class, so it is replaced by a span that does. An
      // element keeps its identity, takes the class and the index itself, and is
      // walked into so that the markers below it are still found.
      if (child.nodeType === 3 && child.textContent.trim() !== "") {
        const span = document.createElement("span");
        span.classList.add("fragment");
        span.setAttribute("data-fragment-index", fragmentIndex);
        span.textContent = child.textContent;
        child.replaceWith(span);
        continue;
      }

      if (child.nodeType === 1) {
        child.classList.add("fragment");
        child.setAttribute("data-fragment-index", fragmentIndex);
        walk(child);
      }
    }
  }

  walk(document.body);
  return document.body.innerHTML;
}

function encodePathPreservingSlashes(rawPath) {
  if (typeof rawPath !== "string" || rawPath.length === 0) {
    return rawPath ?? "";
  }
  return rawPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/** A wiki link `[[name]]`, not an embed; `name` is group 1. */
const wikiLinkPattern = /(?<!\!)\[\[([^\]\n]+)\]\]/g;

/**
 * A wiki link's target and text, from what stands between `[[` and `]]`.
 *
 * The one reading of that text, shared by the renderer, the note embeds and the
 * attachment gate, so they cannot disagree about which name a link gives.
 * `|text` is split off, together with the `\` a table escapes the `|` with, and
 * the target loses a leading `/md/` or `md/`.
 *
 * Whatever follows the first `#` is the place inside the target
 * (`note-anchors`): `segments` are its `#`-separated parts as written,
 * `fragment` the last of them, which is the one that decides, and `block` says
 * whether it names a block (`^id`, `fragment` then without the caret). `name`
 * is what stands before the `#` and resolves as it always did; it is empty for
 * a place within the same page.
 */
function parseWikiLink(inner) {
  let name = inner;
  let text = null;
  if (name.includes("|")) {
    const parts = name.split("|");
    name = parts[0].trim();
    if (name.endsWith("\\")) {
      name = name.slice(0, -1);
    }
    text = parts[1].trim();
    if (text === "") {
      text = null;
    }
  }
  let segments = [];
  const hash = name.indexOf("#");
  if (hash !== -1) {
    segments = name
      .slice(hash + 1)
      .split("#")
      .map((segment) => segment.trim())
      .filter((segment) => segment !== "");
    name = name.slice(0, hash).trim();
  }
  const last = segments.length > 0 ? segments[segments.length - 1] : null;
  const block = last !== null && last.startsWith("^");
  return {
    name: stripCorpusPrefix(name),
    text,
    segments,
    fragment: last === null ? null : block ? last.slice(1) : last,
    block,
  };
}

/**
 * A heading's anchor, from its text alone (`note-anchors`): lowercased, every
 * run of whitespace a `-`, and everything but letters of any script, digits,
 * `-` and `_` removed. The one rule behind the Content list's entries, a wiki
 * link to a heading and the cut of a section embed, so the three agree.
 */
export function slugify(text) {
  return String(text ?? "")
    .normalize("NFC")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{M}\p{Nd}_-]/gu, "");
}

/** The anchor a wiki link's place resolves to: a heading's slug, or `block-<id>`. */
function anchorOf(link) {
  return link.block ? `block-${link.fragment}` : slugify(link.fragment);
}

/**
 * The corpus path (relative to `md/`) of the note a wiki link or an embed
 * names, or null. A basename that exists in more than one folder is only
 * addressable by the path that tells the copies apart.
 */
function resolveNote(name) {
  const candidates = mdFilesMap[name.split("/").pop()];
  if (!candidates) {
    return null;
  }
  if (candidates.length === 1) {
    return candidates[0];
  }
  return candidates.find((candidate) => candidate === name + ".md") ?? null;
}

/**
 * The attachment a wiki link names, or null. A name that is a Markdown page is
 * a link to that page, never to an attachment, as the renderer reads it.
 */
function resolveWikiLinkAttachment(name) {
  if (mdFilesMap[name.split("/").pop()]) {
    return null;
  }
  return resolveAttachment(name);
}

/**
 * Replaces the wiki links of `html` with Markdown links. Matched on the text
 * with its code masked, so a link written as inline code stays as written, as
 * `extractAttachmentReferences` reads it.
 */
function preReplaceObsidianFileLinks(html, req) {
  const masked = maskCode(html);
  return html.replace(new RegExp(wikiLinkPattern), (match, inner, offset) => {
    if (masked.slice(offset, offset + match.length) !== match) {
      return match;
    }
    const link = parseWikiLink(inner);
    const { name: fileName, text: alt, segments } = link;
    // A place within this page (`note-anchors`): only the anchor, no page URL.
    if (fileName === "") {
      if (link.fragment === null) {
        return match;
      }
      return `[${alt ?? segments.join(" > ")}](#${anchorOf(link)})`;
    }
    // A basename that exists in more than one folder is only addressable by the
    // path that tells the copies apart. That path is emitted whole, the
    // extension included: the page handler in `app.js` answers a request
    // because it ends in `.md`, so a link that dropped the extension would fall
    // through to the catch-all.
    if (mdFilesMap[fileName.split("/").pop()]) {
      const f = resolveNote(fileName);
      if (f === null) {
        return match;
      }
      const serverUrl = `${req.protocol}://${req.get("host")}`;
      const encodedPath = encodePathPreservingSlashes(dirPrefix + f);
      // A heading or block that does not exist needs no lookup: the browser
      // ignores an unknown fragment, so the link lands on the note's top, as
      // it does in Obsidian.
      const anchor = link.fragment === null ? "" : `#${anchorOf(link)}`;
      const url = `${serverUrl}/${encodedPath}${anchor}`;
      // Obsidian's own default text names every segment as written.
      return `[${alt ?? [fileName, ...segments].join(" > ")}](${url})`;
    }
    // Not a page: a wiki link to an attachment resolves as its embed does. What
    // follows its `#` (a PDF's `page=3`) is handed to the browser unchanged.
    const attachment = resolveWikiLinkAttachment(fileName);
    if (attachment === null) {
      return match;
    }
    const written = segments.length > 0 ? `${fileName}#${segments.join("#")}` : fileName;
    const suffix = segments.length > 0 ? `#${encodeURI(segments.join("#"))}` : "";
    const serverUrl = `${req.protocol}://${req.get("host")}`;
    const url = `${serverUrl}/${encodePathPreservingSlashes(dirPrefix + attachment)}${suffix}`;
    return `[${alt ?? written}](${url})`;
  });
}

// ################### Obsidian syntax: footnotes, blocks, math, note embeds ###################

/** The label an inline footnote `^[…]` is given, so `marked-footnote` numbers it among the others. */
const inlineFootnoteLabel = "sl-inline-";

/**
 * Rewrites every inline footnote `^[text]` into a reference and appends its
 * definition at the end (`footnote-rendering`, design D1), where
 * `marked-footnote` numbers it by first use among the referenced ones. The
 * brackets are matched by counting, so `^[see [[Note]]]` keeps its wiki link.
 * Code stays as written, and so does an escaped `\^[`.
 */
function preReplaceInlineFootnotes(md) {
  if (!md.includes("^[")) {
    return md;
  }
  const masked = maskCode(md);
  const definitions = [];
  let result = "";
  let carried = 0;
  for (let at = masked.indexOf("^["); at !== -1; at = masked.indexOf("^[", at + 1)) {
    if (at < carried || (at > 0 && masked[at - 1] === "\\")) {
      continue;
    }
    let depth = 0;
    let end = -1;
    for (let i = at + 1; i < masked.length; i++) {
      const c = masked[i];
      if (c === "\n" && masked[i + 1] === "\n") break;
      if (c === "[") depth++;
      else if (c === "]" && --depth === 0) {
        end = i;
        break;
      }
    }
    if (end === -1) {
      continue;
    }
    const text = md.slice(at + 2, end).replace(/\s*\n\s*/g, " ").trim();
    if (text === "") {
      continue;
    }
    const label = `${inlineFootnoteLabel}${definitions.length + 1}`;
    definitions.push(`[^${label}]: ${text}`);
    result += md.slice(carried, at) + `[^${label}]`;
    carried = end + 1;
  }
  if (definitions.length === 0) {
    return md;
  }
  return `${result}${md.slice(carried)}\n\n${definitions.join("\n")}\n`;
}

/** A block marker `^id` (`note-anchors`): letters, digits and `-`. */
const blockIdPattern = "[A-Za-z0-9-]+";
const trailingBlockMarker = new RegExp(`(\\s)\\^(${blockIdPattern})[ \\t]*$`);
const standaloneBlockMarker = new RegExp(`^[ \\t]*\\^(${blockIdPattern})[ \\t]*$`);

/**
 * Replaces each block marker with a placeholder `applyBlockAnchors` turns into
 * the block's id once the HTML exists (design D5). A marker ending a line stays
 * inside its paragraph or list item; one on a line of its own becomes a
 * paragraph of its own, set apart by blank lines so a table above it cannot
 * take it for a row. Code stays as written, and so does any other `^`.
 */
function preReplaceBlockMarkers(md) {
  if (!md.includes("^")) {
    return md;
  }
  const masked = maskCode(md).split("\n");
  return md
    .split("\n")
    .map((line, index) => {
      const shown = masked[index];
      const alone = standaloneBlockMarker.exec(shown);
      if (alone) {
        return `\n<span data-block-anchor="${alone[1]}" data-block-standalone="1"></span>\n`;
      }
      const trailing = trailingBlockMarker.exec(shown);
      if (trailing) {
        return `${line.slice(0, trailing.index)}${trailing[1]}<span data-block-anchor="${trailing[2]}"></span>`;
      }
      return line;
    })
    .join("\n");
}

/** How deep embeds nest inside embedded content (`note-embedding`). */
export const maximumEmbedDepth = 5;

/**
 * The corpus path of the page being rendered, as the first link of the embed
 * chain, so a note that embeds the page back stops right there. Null where the
 * request does not name a corpus page.
 */
function hostChain(req, options) {
  if (typeof options.corpusPath === "string") {
    return [options.corpusPath];
  }
  let requested;
  try {
    requested = decodeURIComponent(req?.path ?? "");
  } catch {
    return [];
  }
  const prefix = `/${dirPrefix}`;
  return requested.startsWith(prefix) && requested.endsWith(".md") ? [requested.slice(prefix.length)] : [];
}

/**
 * A note's text as this session may read it on its own, or null: the
 * frontmatter split off, its whole-file directive decided and removed, its
 * comments and the inline blocks this session may not see gone - the steps a
 * page takes, in the order it takes them.
 */
async function readNoteForSession(req, corpusPath) {
  const file = mdFilesDirStructure[corpusPath];
  if (!file) {
    return null;
  }
  let raw;
  try {
    raw = await fs.promises.readFile(file.absolutePath, "utf8");
  } catch {
    return null;
  }
  let content = splitFrontmatter(raw, file.absolutePath).body;
  const permissions = parseFirstLineForPermissions(content.split("\n")[0].replace(/\r$/, ""));
  if (permissions !== null) {
    const { visible } = await resolveFileVisibility(req, permissions);
    if (!visible) {
      return null;
    }
    content = content.split("\n").slice(1).join("\n");
  }
  content = stripComments(content);
  return removeForbiddenContent(content, req);
}

/**
 * The corpus files this session may see, in the navigation tree's order, as
 * `{ path, folder, name }` with `path` relative to `md/`. The same visibility
 * rule as the tree (`resolveFileVisibility`), for the MCP corpus tools
 * (`mcp-tools`).
 */
export async function listVisibleFiles(req) {
  const files = Object.values(mdFilesDirStructure);
  const visible = await Promise.all(files.map(async (file) => ((await resolveFileVisibility(req, file.permissions)).visible ? file : null)));
  return visible
    .filter((file) => file !== null)
    .map((file) => ({ path: file.path, folder: file.folders, name: file.fileNameWithoutExtension }));
}

/**
 * A corpus file's source as this session may read it, for the MCP corpus
 * tools: `{ path, properties, text }` - the frontmatter properties, and the
 * body with its whole-file directive decided and removed, its comments and the
 * inline blocks the session may not see gone, exactly as a page or an embed
 * reads it (`readNoteForSession`). Null for a file there is none of and for
 * one the session may not see, so the two cannot be told apart.
 */
export async function readCorpusFileForSession(req, corpusPath) {
  const file = mdFilesDirStructure[corpusPath];
  if (!file) {
    return null;
  }
  const text = await readNoteForSession(req, corpusPath);
  if (text === null) {
    return null;
  }
  let properties = null;
  try {
    properties = splitFrontmatter(await fs.promises.readFile(file.absolutePath, "utf8"), file.absolutePath).properties;
  } catch {
    properties = null;
  }
  return { path: file.path, properties: properties === null ? null : Object.fromEntries(properties), text };
}

const atxHeading = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;

/**
 * The section of `text` under the first heading whose anchor is the anchor of
 * `heading`, the heading included, up to the next heading of the same or a
 * higher level; null when there is none. Headings inside code are no headings.
 */
function sectionOf(text, heading) {
  const wanted = slugify(heading);
  const lines = text.split("\n");
  const masked = maskCode(text).split("\n");
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const match = atxHeading.exec(masked[i]);
    if (!match) continue;
    if (start === -1) {
      if (slugify(headingText(match[2] ?? "")) === wanted) {
        start = i;
        level = match[1].length;
      }
    } else if (match[1].length <= level) {
      return lines.slice(start, i).join("\n");
    }
  }
  return start === -1 ? null : lines.slice(start).join("\n");
}

const listItemStart = /^([ \t]*)(?:[-*+]|\d{1,9}[.)])(?:[ \t]|$)/;

/**
 * The block of `text` marked `^id`, without its marker; null when there is
 * none. A marker ending a list item names that item (with what is indented
 * below it), one ending any other line names its paragraph, and one on a line
 * of its own names the block directly above it.
 */
function blockOf(text, id) {
  const lines = text.split("\n");
  const masked = maskCode(text).split("\n");
  // Blank as written: a masked fence is blank in `masked`, and is a block.
  const blank = (i) => lines[i] === undefined || lines[i].trim() === "";
  for (let i = 0; i < lines.length; i++) {
    const alone = standaloneBlockMarker.exec(masked[i]);
    if (alone && alone[1] === id) {
      let from = i - 1;
      while (from >= 0 && blank(from)) from--;
      if (from < 0) return null;
      const to = from;
      // A fenced block is one block however many blank lines it holds.
      if (/^[ \t]{0,3}(`{3,}|~{3,})/.test(lines[to])) {
        const fence = lines[to].trim().charAt(0);
        let open = to - 1;
        while (open >= 0 && !new RegExp(`^[ \\t]{0,3}\\${fence}{3,}`).test(lines[open])) open--;
        if (open >= 0) return lines.slice(open, to + 1).join("\n");
      }
      while (from > 0 && !blank(from - 1)) from--;
      return lines.slice(from, to + 1).join("\n");
    }
    const trailing = trailingBlockMarker.exec(masked[i]);
    if (!trailing || trailing[2] !== id) continue;
    const cut = (index) => (index === i ? lines[i].slice(0, trailing.index) : lines[index]);
    const item = listItemStart.exec(masked[i]);
    if (item) {
      const indent = item[1].length;
      let to = i;
      while (to + 1 < lines.length && !blank(to + 1) && !listItemStart.test(masked[to + 1]) &&
        /^[ \t]*/.exec(masked[to + 1])[0].length > indent) to++;
      const block = [];
      for (let k = i; k <= to; k++) block.push(cut(k).slice(indent));
      return block.join("\n");
    }
    let from = i;
    while (from > 0 && !blank(from - 1) && !listItemStart.test(masked[from])) from--;
    let to = i;
    while (to + 1 < lines.length && !blank(to + 1) && !listItemStart.test(masked[to + 1])) to++;
    const block = [];
    for (let k = from; k <= to; k++) block.push(cut(k));
    return block.join("\n");
  }
  return null;
}

/**
 * Gives the footnote labels of inserted content a prefix of their own, so the
 * host's `[^1]` and the embedded note's `[^1]` stay two notes (design D1).
 */
function prefixFootnoteLabels(text, prefix) {
  const masked = maskCode(text);
  return text.replace(/\[\^([^\]\n]+)\]/g, (match, label, offset) =>
    masked.slice(offset, offset + match.length) === match ? `[^${prefix}${label}]` : match
  );
}

/**
 * Replaces each note embed `![[Note]]`, `![[Note#Heading]]` and `![[Note#^id]]`
 * with what it names, as this session may see it on its own
 * (`note-embedding`, design D5). An embed of an attachment, one in code, and
 * one that cannot be resolved - no such note, no such heading or block, not
 * visible to this session, too deep, or already on the chain of notes being
 * inserted - stays as written, so a refused embed reads exactly like a missing
 * one.
 */
async function preReplaceNoteEmbeds(md, req, context) {
  if (!md.includes("![[")) {
    return md;
  }
  const masked = maskCode(md);
  const embed = /!\[\[([^\]\n]+)\]\]/g;
  let result = "";
  let carried = 0;
  let match;
  while ((match = embed.exec(masked)) !== null) {
    if (md.slice(match.index, match.index + match[0].length) !== match[0]) {
      continue;
    }
    const inserted = await insertedNote(match[1], req, context);
    if (inserted === null) {
      continue;
    }
    result += `${md.slice(carried, match.index)}\n\n${inserted}\n\n`;
    carried = match.index + match[0].length;
  }
  return carried === 0 ? md : result + md.slice(carried);
}

async function insertedNote(inner, req, context) {
  // An attachment embed, with or without its size, renders as it always did.
  // The `|` part of a note embed is ignored (design, non-goals).
  if (resolveAttachment(inner.split("|")[0].trim()) !== null) {
    return null;
  }
  const link = parseWikiLink(inner);
  if (link.name === "") {
    return null;
  }
  const note = resolveNote(link.name);
  if (note === null || context.depth >= maximumEmbedDepth || context.chain.includes(note)) {
    return null;
  }
  let text = await readNoteForSession(req, note);
  if (text === null) {
    return null;
  }
  if (link.fragment !== null) {
    text = link.block ? blockOf(text, link.fragment) : sectionOf(text, link.fragment);
    if (text === null) {
      return null;
    }
  }
  context.embedded.count += 1;
  text = prefixFootnoteLabels(text, `e${context.embedded.count}-`);
  return preReplaceNoteEmbeds(text, req, {
    chain: [...context.chain, note],
    depth: context.depth + 1,
    embedded: context.embedded,
  });
}

/**
 * Typesets `$…$` and `$$…$$` with KaTeX on the server (`math-rendering`, design
 * D2). Inline math follows Obsidian's rule: the opening `$` is not followed by
 * whitespace, the closing `$` is not preceded by whitespace and not followed by
 * a digit, on one line. `$$…$$` is display math, inline or as a block of its
 * own, across lines. A `$` behind a backslash is not a candidate, so `\$`
 * reaches `marked`'s own escape. A formula that does not parse shows its
 * source, marked as an error, and costs nothing else.
 */
const displayMath = /^\$\$(?!\$)([\s\S]+?)\$\$/;
const inlineMath = /^\$(?=[^\s$])((?:\\.|[^\\\n$])*?[^\s\\$])\$(?!\d)/;
const blockMath = /^ {0,3}\$\$[ \t]*(?:\n|(?=[^\n]))([\s\S]+?)\$\$[ \t]*(?:\n+|$)/;

/**
 * KaTeX's markup without what DOMPurify's MathML profile refuses: the
 * `<semantics>` wrapper and its `<annotation>` holding the TeX source (refused
 * against namespace confusion; left to DOMPurify, the annotation's text would
 * stay behind as loose text for a screen reader), and the two layout
 * attributes of `<mtable>`. Removed here, so the sanitizer passes the formula
 * through unchanged and keeps its own profile.
 */
function typeset(tex, displayMode) {
  return katex
    .renderToString(tex, { displayMode, throwOnError: false, strict: "ignore", output: "htmlAndMathml" })
    .replace(/<annotation\b[^>]*>[\s\S]*?<\/annotation>/g, "")
    .replace(/<\/?semantics>/g, "")
    .replace(/<mtable\b[^>]*>/g, (tag) => tag.replace(/\s+column(?:align|spacing)="[^"]*"/g, ""));
}

/**
 * The formula `src` starts with, or null. A candidate that would reach into
 * inline code is none: the code span wins, so a `$` in code stays as written
 * however the dollars around it pair up.
 */
function mathAt(src) {
  const display = displayMath.exec(src);
  if (display && display[1].trim() !== "" && !display[1].includes("`")) {
    return { raw: display[0], text: display[1].trim(), displayMode: true };
  }
  const inline = inlineMath.exec(src);
  if (inline && !inline[1].includes("`")) {
    return { raw: inline[0], text: inline[1], displayMode: false };
  }
  return null;
}

export const mathExtension = {
  extensions: [
    {
      name: "blockMath",
      level: "block",
      start(src) {
        const index = src.search(/^ {0,3}\$\$/m);
        return index < 0 ? undefined : index;
      },
      tokenizer(src) {
        const match = blockMath.exec(src);
        if (!match || match[1].trim() === "") return undefined;
        return { type: "blockMath", raw: match[0], text: match[1].trim() };
      },
      renderer(token) {
        return `${typeset(token.text, true)}\n`;
      },
    },
    {
      name: "inlineMath",
      level: "inline",
      start(src) {
        for (let index = src.indexOf("$"); index !== -1; index = src.indexOf("$", index + 1)) {
          let backslashes = 0;
          for (let i = index - 1; i >= 0 && src[i] === "\\"; i--) backslashes++;
          if (backslashes % 2 === 0 && mathAt(src.slice(index))) {
            return index;
          }
          // `$$` that is no display formula is no pair of inline openers either.
          if (src[index + 1] === "$") index++;
        }
        return undefined;
      },
      tokenizer(src) {
        const formula = mathAt(src);
        return formula === null ? undefined : { type: "inlineMath", ...formula };
      },
      renderer(token) {
        return typeset(token.text, token.displayMode);
      },
    },
  ],
};

/**
 * Everything the renderer adds to `marked` for Obsidian's syntax, for one
 * render: highlights, footnotes and math. Called per render, because
 * `marked-footnote` keeps its counter in the instance it returns and two
 * renders sharing one would number each other's notes (design D1).
 * `labels` are the footnote list's heading for screen readers and the
 * back-link's label, in the reader's language.
 */
export function obsidianMarkedExtensions(labels = {}) {
  return [
    highlightExtension,
    markedFootnote({
      description: labels.footnotes ?? "Footnotes",
      backRefLabel: labels.backToReference ?? "Back to reference {0}",
    }),
    mathExtension,
  ];
}

export async function preReplaceMermaid(md, req) {
  let regex = /^\s*```+\s*(mermaid)$/gim;
  let match;
  while ((match = regex.exec(md)) !== null) {
    // PlantUML
    const start = match.index + match[0].length;
    const end = md.indexOf("```", start);
    const mermaid = md.substring(start, end);
    md = md.substring(0, match.index) + '<pre class="mermaid">' + mermaid + '</pre>' + md.substring(end + 3);
    regex = /^\s*```+\s*(mermaid)$/gim;
  }
  return md;
}

export async function preReplacePlantUml(md, req) {
  let regex = /^\s*```+\s*(plantuml)$/gim;
  let match;
  while ((match = regex.exec(md)) !== null) {
    // PlantUML
    const start = match.index + match[0].length;
    const end = md.indexOf("```", start);
    const plantuml = md.substring(start, end);
    let serverUrl = process.env.NEXT_PUBLIC_PLANTUML_URL;
    if (serverUrl === undefined || serverUrl === null || serverUrl === "") {
      serverUrl = `https://plantuml.unterrainer.info/plantuml`;
    }

    // Encode in UTF-8, compress using Deflate, and reencode in ASCII
    const compressed = pako.deflate(plantuml, { to: "string" });
    const encoded = toPlantUmlEncoding(compressed);

    const url = `${serverUrl}/svg/${encoded}`;
    const img = `![PlantUML](${url})`;
    md = md.substring(0, match.index) + img + md.substring(end + 3);
    regex = /^\s*```+\s*(plantuml)$/gim;
  }
  return md;
}

function toPlantUmlEncoding(buffer) {
  const dictionary =
    "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
  let result = "";
  let current = 0;
  let remaining = 0;
  for (const byte of buffer) {
    current = (current << 8) | byte;
    remaining += 8;
    while (remaining >= 6) {
      remaining -= 6;
      const index = (current >> remaining) & 0x3f;
      result += dictionary[index];
    }
  }
  if (remaining > 0) {
    result += dictionary[(current << (6 - remaining)) & 0x3f];
  }
  return result;
}

export function manipulateHtml(html, req) {
  let r = html;
  r = replacePreMarkCallouts(r);
  r = replaceObsidianImageLinks(r, req);
  r = replaceObsidianImageAltResizeValues(r);
  r = postprocessFragments(r)
  r = applyBlockAnchors(r);
  return r;
}

/**
 * Gives every heading its stable anchor and leaves the Content list on `req`
 * (`note-anchors`, `page-navigation`). The last step, after `sanitizeHtml`:
 * DOMPurify drops an id that names a property of `document` - its guard
 * against DOM clobbering - so a heading called "Images" or "Links" would lose
 * its anchor if it were given one before. An anchor holds letters, digits, `-`
 * and `_` only, and a heading's id never becomes a property of `document`.
 */
export function anchorHeadings(html, req) {
  return makeContentMap(html, req);
}

/**
 * Turns the placeholders `preReplaceBlockMarkers` left into ids (`note-anchors`).
 * A marker that ended a paragraph or a list item names that paragraph or list
 * item; one that stood on its own line names the block before it. Every
 * placeholder is removed, whether it found a block or not, so none reaches the
 * browser.
 */
function applyBlockAnchors(html) {
  if (!html.includes("data-block-anchor")) {
    return html;
  }
  const dom = new JSDOM(html);
  const document = dom.window.document;
  for (const placeholder of Array.from(document.querySelectorAll("span[data-block-anchor]"))) {
    const id = `block-${placeholder.getAttribute("data-block-anchor")}`;
    let target = null;
    if (placeholder.hasAttribute("data-block-standalone")) {
      // Rendered as a paragraph of its own or as bare HTML; either way the block
      // it names is the element before that.
      const wrapper =
        placeholder.parentElement?.tagName === "P" && placeholder.parentElement.textContent.trim() === ""
          ? placeholder.parentElement
          : placeholder;
      target = wrapper.previousElementSibling;
      placeholder.remove();
      if (wrapper !== placeholder && wrapper.childNodes.length === 0) {
        wrapper.remove();
      } else if (wrapper !== placeholder && wrapper.textContent.trim() === "" && wrapper.children.length === 0) {
        wrapper.remove();
      }
    } else {
      target = placeholder.closest("p, li");
      if (target?.tagName === "P" && target.parentElement?.tagName === "LI") {
        target = target.parentElement;
      }
      placeholder.remove();
    }
    if (target && !target.hasAttribute("id") && !document.getElementById(id)) {
      target.setAttribute("id", id);
    }
  }
  return dom.serialize();
}

export function splitForReveal(html) {
  const dom = new JSDOM(html);
  const document = dom.window.document;
  const sections = [];
  let currentSection = [];

  for (const node of Array.from(document.body.childNodes)) {
    if (node.tagName === "H2") {
      if (currentSection.length > 0) {
        sections.push(splitSubSections(currentSection.join("")));
        currentSection = [];
      }
    }
    currentSection.push(node.outerHTML || node.textContent);
  }

  if (currentSection.length > 0) {
    sections.push(splitSubSections(currentSection.join("")));
  }

  return finishForReveal(sections.join(""));
}

/**
 * What the presentation view needs beyond the slides themselves.
 *
 * A link to a place in the same deck becomes `#/<id>`: Reveal resolves that to
 * the slide holding the element (`note-anchors`), where a plain `#<id>` would
 * only scroll a deck that does not scroll. And each footnote moves to the slide
 * of its first reference, numbered as on the page, so the list at the end of
 * the file - which would be one more slide - is gone (`footnote-rendering`).
 */
function finishForReveal(html) {
  if (!html.includes('href="#') && !html.includes("footnotes")) {
    return html;
  }
  const dom = new JSDOM(html);
  const document = dom.window.document;

  for (const list of Array.from(document.querySelectorAll("section.footnotes"))) {
    for (const note of Array.from(list.querySelectorAll(":scope > ol > li"))) {
      const reference = document.querySelector(`a[data-footnote-ref][href="#${note.id}"]`);
      const slide = reference?.closest("section:not(.footnotes)");
      if (!reference || !slide) {
        continue;
      }
      note.setAttribute("value", reference.textContent.trim());
      let notes = slide.querySelector(":scope > div.footnotes > ol");
      if (!notes) {
        const box = document.createElement("div");
        box.className = "footnotes";
        notes = document.createElement("ol");
        box.appendChild(notes);
        slide.appendChild(box);
      }
      notes.appendChild(note);
    }
    // The list stood after the last slide's content. A slide that held nothing
    // else is gone with it, and so is its column if that was its only row.
    const slide = list.closest("section:not(.footnotes)");
    list.remove();
    for (let empty = slide; empty && empty.tagName === "SECTION"; ) {
      if (empty.textContent.trim() !== "" || empty.querySelector("img, svg, iframe, video, table, pre")) {
        break;
      }
      const parent = empty.parentElement;
      empty.remove();
      empty = parent;
    }
  }

  for (const link of Array.from(document.querySelectorAll('a[href^="#"]'))) {
    const href = link.getAttribute("href");
    if (href.length > 1 && !href.startsWith("#/")) {
      link.setAttribute("href", `#/${href.slice(1)}`);
    }
  }
  return document.body.innerHTML;
}

function splitSubSections(html) {
  const dom = new JSDOM(html);
  const document = dom.window.document;
  const subSections = [];
  let currentSubSection = [];

  for (const node of Array.from(document.body.childNodes)) {
    if (node.tagName === "H3") {
      if (currentSubSection.length > 0) {
        subSections.push(currentSubSection.join(""));
        currentSubSection = [];
      }
    }
    currentSubSection.push(node.outerHTML || node.textContent);
  }

  if (currentSubSection.length > 0) {
    subSections.push(currentSubSection.join(""));
  }

  return `<section>${subSections
    .map((subSection) => `<section>${subSection}</section>`)
    .join("")}</section>`;
}

/**
 * Gives every heading an anchor and leaves the list of them on the request,
 * where the sidebar of this same page reads it. Not module state: renders of
 * other readers' pages interleave with this one at every await, and a page
 * without a rendering of its own (the module and admin pages) has to show no
 * list rather than whichever one was built last.
 */
function makeContentMap(html, req) {
  const dom = new JSDOM(html);
  const document = dom.window.document;
  const headers = document.querySelectorAll("h1, h2, h3, h4, h5, h6");
  const contentMap = {};
  // Ids already taken in this rendering: the slugs given so far, and whatever
  // the page carries of its own (block anchors, footnotes).
  const taken = new Set(Array.from(document.querySelectorAll("[id]"), (element) => element.id));
  taken.add("ROOT");

  contentMap["ROOT"] = { text: "TOP", indent: 1 };
  headers.forEach((header) => {
    // The footnotes' own heading is for screen readers and is no part of the
    // page's outline.
    if (header.closest("section.footnotes")) {
      return;
    }
    // A stable anchor (`note-anchors`, design D3): the first heading of a text
    // keeps the bare slug, every further one counts up from -2.
    const base = slugify(header.textContent) || "heading";
    let anchor = base;
    for (let n = 2; taken.has(anchor); n++) {
      anchor = `${base}-${n}`;
    }
    taken.add(anchor);
    const indent = parseInt(header.tagName.slice(1));
    contentMap[anchor] = { text: header.textContent, indent: indent };
    header.setAttribute("id", anchor);
    header.setAttribute("class", "docanchor");
  });
  if (req) {
    req.contentListing = contentMap;
  }
  // The body alone: this runs after the sanitizer, which used to strip the
  // document around it.
  return `<span id="ROOT" class="docanchor"></span>` + document.body.innerHTML;
}

function replaceObsidianImageAltResizeValues(html) {
  // One regex for alt first, then src, one for the other way around.
  const regex1 = /<img[^>]+alt="(.*?)"[^>]+src="(.*?)"[^>]*>/gi;
  const regex2 = /<img[^>]+src="(.*?)"[^>]+alt="(.*?)"[^>]*>/gi;
  let r = html.replace(regex1, (match, alt, src) => {
    return insertObsidianImageAltResizeValues(match, alt, src);
  });
  r = r.replace(regex2, (match, src, alt) => {
    return insertObsidianImageAltResizeValues(match, alt, src);
  });
  return r;
}

function insertObsidianImageAltResizeValues(match, alt, src) {
  if (alt && alt.includes("|")) {
    const r = parseWidthHeight(alt);
    return `<img alt="${r ? r.name : alt}" src="${src}" style="${
      r ? `width: ${r.width}; height: ${r.height}` : ""
    }" />`;
  }
  return match;
}

function parseWidthHeight(input) {
  const parts = input.split("|");
  const name = parts[0];
  let width = "100%";
  let height = "auto";
  if (parts.length > 1) {
    // something|100x200 or something|100
    const s = parts[1].split("x");
    if (s.length === 2) {
      // something|100x200
      width = isNaN(s[0]) ? s[0] : s[0] + "px";
      height = isNaN(s[1]) ? s[1] : s[1] + "px";
    } else {
      // something|100
      width = isNaN(s[0]) ? s[0] : s[0] + "px";
    }

    return { name, width, height };
  }
  return null;
}

/**
 * Replaces the embeds of `html`, except inside `<pre>` and `<code>`: an embed
 * written in code is an example of the syntax, as Obsidian shows it, and
 * `extractAttachmentReferences` does not count it as a reference either.
 */
function replaceObsidianImageLinks(html, req) {
  const code = /<pre\b[\s\S]*?<\/pre>|<code\b[\s\S]*?<\/code>/gi;
  let result = "";
  let carried = 0;
  let match;
  while ((match = code.exec(html)) !== null) {
    result += replaceEmbedsIn(html.slice(carried, match.index), req) + match[0];
    carried = match.index + match[0].length;
  }
  return result + replaceEmbedsIn(html.slice(carried), req);
}

function replaceEmbedsIn(html, req) {
  const regex = /!\[\[(.*?)\]\]/g;

  return html.replace(regex, (match) => {
    let fileName = match.slice(3, -2);
    const r = parseWidthHeight(fileName);
    if (r) {
      fileName = r.name;
    }
    const f = resolveAttachment(fileName);
    if (f === null) {
      return match;
    }
    const serverUrl = `${req.protocol}://${req.get("host")}`;
    return getHtmlFor(getFileExtension(f), stripCorpusPrefix(fileName), serverUrl, dirPrefix, f, r);
  });
}

// ################### Attachments ###################

/** An embed's name as the renderer reads it: without a leading `/md/` or `md/`. */
function stripCorpusPrefix(name) {
  let fileName = name;
  if (fileName.startsWith("/md/")) {
    fileName = fileName.slice(4);
  }
  if (fileName.startsWith("md/")) {
    fileName = fileName.slice(3);
  }
  return fileName;
}

/**
 * The attachment an embed names, as a path relative to `md/`, or null.
 *
 * The one implementation of how `![[name]]` finds its file. The renderer calls it
 * to decide what to emit, and the attachment index calls it to decide what a page
 * makes servable, so "an attachment is served the way the page renders it" holds
 * because there is nothing else to agree with. The basename is looked up in
 * `filesMap`. Where it exists in several folders, only the full path picks one,
 * and a name that does not give it resolves to nothing - as it renders to
 * nothing.
 */
export function resolveAttachment(name) {
  if (typeof name !== "string") {
    return null;
  }
  const fileName = stripCorpusPrefix(name);
  const candidates = filesMap[fileName.split("/").pop()];
  if (!candidates) {
    return null;
  }
  if (candidates.length === 1) {
    return candidates[0];
  }
  return candidates.find((candidate) => candidate === fileName) ?? null;
}

/** Whether `corpusPath`, relative to `md/`, is an attachment the last scan saw. */
function isAttachment(corpusPath) {
  const candidates = filesMap[corpusPath.split("/").pop()];
  return Boolean(candidates && candidates.includes(corpusPath));
}

/**
 * A path relative to `md/` in the one form grants, the index and requests are
 * compared in: `/`-separated, normalized, without a leading slash. Null when it
 * leaves `md/` or names the directory itself.
 */
export function normalizeCorpusPath(candidate) {
  if (typeof candidate !== "string" || candidate.includes("\0") || candidate.includes("\\")) {
    return null;
  }
  const normalized = path.posix.normalize(candidate).replace(/^\/+/, "");
  if (normalized === "" || normalized === "." || normalized === ".." || normalized.startsWith("../")) {
    return null;
  }
  return normalized;
}

/**
 * The text with every fenced code block and every inline code span replaced by
 * spaces of the same length, so that a reference written as an example of the
 * syntax is no reference, and every offset found in the result is an offset in
 * the original.
 */
function maskCode(markdown) {
  const chars = markdown.split("");
  const blank = (from, to) => {
    for (let i = from; i < to; i++) {
      if (chars[i] !== "\n") chars[i] = " ";
    }
  };

  // Fenced blocks, line by line: a fence closes on a line of the same character,
  // at least as long, and nothing else. An unclosed fence runs to the end.
  const fence = /^[ \t]{0,3}(`{3,}|~{3,})/;
  let offset = 0;
  let open = null;
  for (const line of markdown.split("\n")) {
    const end = offset + line.length;
    if (open === null) {
      const match = fence.exec(line);
      if (match) {
        open = { start: offset, marker: match[1] };
      }
    } else {
      const trimmed = line.trim().replace(/\r$/, "");
      if (
        trimmed.length >= open.marker.length &&
        trimmed === open.marker[0].repeat(trimmed.length)
      ) {
        blank(open.start, end);
        open = null;
      }
    }
    offset = end + 1;
  }
  if (open !== null) {
    blank(open.start, markdown.length);
  }

  // Inline spans, on what the fences left: a run of backticks closed by a run of
  // the same length, never across a blank line.
  const fenced = chars.join("");
  const span = /(?<!`)(`+)(?!`)((?:(?!\n[ \t]*\n)[\s\S])*?[^`])\1(?!`)/g;
  let match;
  while ((match = span.exec(fenced)) !== null) {
    blank(match.index, match.index + match[0].length);
  }
  return chars.join("");
}

/**
 * What may stand in front of a `%%` on its line for it to open a block comment:
 * whitespace, blockquote markers and list markers followed by whitespace.
 */
const commentBlockPrefix = /^(?:[ \t]*(?:>|(?:[-*+]|\d{1,9}[.)])(?=[ \t])))*[ \t]*$/;

/**
 * The text with its Obsidian comments removed (`obsidian-comments`).
 *
 * There are two kinds, as in Obsidian. A `%%` that begins a line opens a block
 * comment, which closes at the next `%%` wherever it stands and otherwise runs
 * to the end of the text. Any other `%%` opens an inline comment, which closes
 * at the next `%%` on the same line; without one it is no comment and stays as
 * written. A `%%` inside fenced or inline code is neither, so the marks are
 * looked for in `maskCode`'s masking and the ranges are cut from the original -
 * code that lies inside a comment goes with it. Whether a mark begins its line
 * is read from the original, because a code span in front of it is text there.
 *
 * Every read of a corpus file calls this right after the whole-file directive
 * has been decided, so the directive is always read as written.
 */
export function stripComments(markdown) {
  if (typeof markdown !== "string" || !markdown.includes("%%")) {
    return markdown;
  }
  return cutRanges(markdown, commentRanges(markdown), () => "");
}

/**
 * The comment ranges of `markdown`, in order, as `stripComments` cuts them:
 * `[start, end, inner]` with `inner` the text between the marks, or null for a
 * block comment that runs to the end without a closing mark. A text that is no
 * string or holds no `%%` has none.
 */
export function commentRanges(markdown) {
  if (typeof markdown !== "string" || !markdown.includes("%%")) {
    return [];
  }
  const masked = maskCode(markdown);
  const ranges = [];
  let mark = masked.indexOf("%%");
  while (mark !== -1) {
    const lineStart = masked.lastIndexOf("\n", mark - 1) + 1;
    const block = commentBlockPrefix.test(markdown.slice(lineStart, mark));
    let close = masked.indexOf("%%", mark + 2);
    if (!block && close !== -1 && masked.slice(mark, close).includes("\n")) {
      close = -1;
    }
    if (close === -1) {
      if (block) {
        ranges.push([mark, markdown.length, null]);
        break;
      }
      mark = masked.indexOf("%%", mark + 2);
      continue;
    }
    ranges.push([mark, close + 2, markdown.slice(mark + 2, close)]);
    mark = masked.indexOf("%%", close + 2);
  }
  return ranges;
}

/** `markdown` with each range replaced by what `replace(range)` returns. */
function cutRanges(markdown, ranges, replace) {
  if (ranges.length === 0) {
    return markdown;
  }
  let result = "";
  let from = 0;
  for (const range of ranges) {
    result += markdown.slice(from, range[0]) + replace(range);
    from = range[1];
  }
  return result + markdown.slice(from);
}

/**
 * The content of a comment that makes it a handout variable (`exam-handout`):
 * `var` and a name of an upper-case letter followed by upper-case letters,
 * digits or `_`, on one line, with whitespace allowed around it.
 */
const handoutVariablePattern = /^[ \t]*var[ \t]+([A-Z][A-Z0-9_]*)[ \t]*$/;

/** A name a handout variable may have. */
export const handoutVariableName = /^[A-Z][A-Z0-9_]*$/;

function variableOf(range) {
  if (range[2] === null) return null;
  const match = handoutVariablePattern.exec(range[2]);
  return match ? match[1] : null;
}

/**
 * The names of the handout variables `%%var NAME%%` in `markdown`, in the order
 * they first appear, each once. They are comment ranges found by the comment
 * scanner, so a mark in code or inside a larger comment is none.
 */
export function handoutVariables(markdown) {
  const names = [];
  for (const range of commentRanges(markdown)) {
    const name = variableOf(range);
    if (name !== null && !names.includes(name)) names.push(name);
  }
  return names;
}

/**
 * `markdown` with every handout variable replaced by `values[name]`, or by
 * `‹NAME›` when it has no value, and every other comment cut as
 * `stripComments` cuts it.
 */
export function fillVariables(markdown, values = {}) {
  if (typeof markdown !== "string" || !markdown.includes("%%")) {
    return markdown;
  }
  return cutRanges(markdown, commentRanges(markdown), (range) => {
    const name = variableOf(range);
    if (name === null) return "";
    const value = Object.hasOwn(values, name) ? values[name] : undefined;
    return typeof value === "string" && value !== "" ? value : `‹${name}›`;
  });
}

const htmlEntities = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&lt;": "<", "&gt;": ">" };

function decodeHtmlEntities(value) {
  return value.replace(/&(?:amp|quot|#39|lt|gt);/g, (entity) => htmlEntities[entity]);
}

/**
 * A link or image target as a reference, or null when it addresses no
 * attachment: an external URL, a fragment, or Markdown.
 */
function targetReference(target, kind, offset) {
  const raw = target.trim().replace(/^<(.*)>$/, "$1");
  if (raw === "" || raw.startsWith("#") || raw.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    return null;
  }
  const withoutQuery = raw.split(/[?#]/, 1)[0];
  if (withoutQuery === "" || withoutQuery.toLowerCase().endsWith(".md")) {
    return null;
  }
  if (withoutQuery.startsWith("/") && !withoutQuery.startsWith("/md/")) {
    return null;
  }
  return { raw: withoutQuery, kind, offset };
}

/**
 * Every place `markdown` addresses an attachment, in document order, as written:
 * `{ raw, kind, offset }`.
 *
 * - `embed`: `![[name]]` and `![[name|size]]`, `raw` the name without its size.
 * - `wikilink`: `[[name]]` and `[[name|text]]`, `raw` the name as
 *   `parseWikiLink` reads it. One that names a Markdown page resolves to nothing.
 * - `image` and `link`: Markdown images, links and link definitions whose target
 *   is relative or under `/md/`.
 * - `html`: `src`, `href` and `poster` of raw `img`, `video`, `audio`, `source`
 *   and `a` tags, under the same condition.
 *
 * External URLs and `.md` targets are not attachments and are left out. So is
 * anything inside fenced or inline code. Nothing here is resolved:
 * `resolveAttachmentReference` does that against the corpus as it stands, so a
 * reference recorded before its file exists finds it after the next scan.
 */
export function extractAttachmentReferences(markdown) {
  if (typeof markdown !== "string" || markdown.length === 0) {
    return [];
  }
  const text = maskCode(markdown);
  const references = [];
  let match;

  const embed = /!\[\[(.*?)\]\]/g;
  while ((match = embed.exec(text)) !== null) {
    const name = match[1];
    const sized = parseWidthHeight(name);
    references.push({ raw: sized ? sized.name : name, kind: "embed", offset: match.index });
  }

  const wikiLink = new RegExp(wikiLinkPattern);
  while ((match = wikiLink.exec(text)) !== null) {
    references.push({ raw: parseWikiLink(match[1]).name, kind: "wikilink", offset: match.index });
  }

  const inline =
    /(!?)\[(?:[^\[\]\n]|\[[^\[\]\n]*\])*\]\(\s*(<[^>\n]*>|[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?\s*\)/g;
  while ((match = inline.exec(text)) !== null) {
    const reference = targetReference(match[2], match[1] ? "image" : "link", match.index);
    if (reference) references.push(reference);
  }

  const definition = /^[ \t]{0,3}\[(?!\^)[^\]\n]+\]:[ \t]*(<[^>\n]*>|\S+)/gm;
  while ((match = definition.exec(text)) !== null) {
    const reference = targetReference(match[1], "link", match.index);
    if (reference) references.push(reference);
  }

  const tag = /<(img|video|audio|source|a)\b([^>]*)>/gi;
  while ((match = tag.exec(text)) !== null) {
    const attributes = /\b(?:src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
    const attributesStart = match.index + match[0].indexOf(match[2]);
    let attribute;
    while ((attribute = attributes.exec(match[2])) !== null) {
      const value = decodeHtmlEntities(attribute[1] ?? attribute[2] ?? attribute[3]);
      const reference = targetReference(value, "html", attributesStart + attribute.index);
      if (reference) references.push(reference);
    }
  }

  return references.sort((a, b) => a.offset - b.offset);
}

/**
 * The attachment a reference addresses, relative to `md/`, or null.
 *
 * `folder` is the referencing file's folder relative to `md/`. A relative target
 * is resolved against it, which is what the browser does against the page's URL
 * `/md/<folder>/<page>.md`. A target that leaves `md/` addresses nothing.
 */
export function resolveAttachmentReference(reference, folder = "") {
  if (reference.kind === "embed") {
    return resolveAttachment(reference.raw);
  }
  if (reference.kind === "wikilink") {
    return resolveWikiLinkAttachment(reference.raw);
  }
  let target;
  try {
    target = decodeURIComponent(reference.raw);
  } catch {
    return null;
  }
  const candidate = target.startsWith("/md/")
    ? target.slice(4)
    : path.posix.join(folder, target);
  const normalized = normalizeCorpusPath(candidate);
  return normalized !== null && isAttachment(normalized) ? normalized : null;
}

/** The folder of a corpus file `md/<folder>/<page>.md`, relative to `md/`. */
function corpusFolderOf(fullPath) {
  const relative = fullPath.startsWith(dirPrefix) ? fullPath.slice(dirPrefix.length) : fullPath;
  const folder = path.posix.dirname(relative);
  return folder === "." ? "" : folder;
}

/**
 * Attachment path -> the corpus files that reference it. Paths only: who may see
 * any of those places is decided per request, by reading the file.
 */
let attachmentReferrers = new Map();

/** The last scan's unreferenced attachments, replaced as a whole. */
let unreferencedReport = Object.freeze({ scannedAt: null, paths: Object.freeze([]) });

/**
 * Bumped whenever what a session may see can have changed for everyone: at the
 * end of a scan and when a time window opens or closes. A grant recorded under an
 * older epoch is no grant.
 */
let grantEpoch = 0;

/** How long a render-time grant lives at most. */
export const attachmentGrantLifetimeMs = 10 * 60 * 1000;

/**
 * Rebuilds the reverse map and the unreferenced report from the index, against
 * the `filesMap` the same scan just rebuilt. One pass for both, so the list the
 * log names and the set the gate refuses as unreferenced are one computation.
 */
function rebuildAttachmentIndex(indexEntries) {
  const referrers = new Map();
  for (const [fullPath, entry] of indexEntries) {
    const folder = corpusFolderOf(fullPath);
    for (const reference of entry.references) {
      const attachment = resolveAttachmentReference(reference, folder);
      if (attachment === null) continue;
      if (!referrers.has(attachment)) referrers.set(attachment, new Set());
      referrers.get(attachment).add(fullPath);
    }
  }
  attachmentReferrers = referrers;

  const paths = Object.values(filesMap)
    .flat()
    .filter((attachment) => !referrers.has(attachment))
    .sort();
  unreferencedReport = Object.freeze({ scannedAt: new Date(), paths: Object.freeze(paths) });

  // Line by line, each ending in a newline: `docker logs` holds back output
  // without one. Corpus paths only - they are in the repository anyway.
  for (const attachment of paths) {
    console.log(`[Attachments] unreferenced: ${attachment}`);
  }
  console.log(`[Attachments] ${paths.length} unreferenced attachment(s)`);
}

/**
 * Names every inline block that is never closed (`permission-block-grammar`,
 * design D6). Such a block runs to the end of its document and hides all of it
 * from those it does not address - fail closed, but an author should learn that
 * a forgotten `@@@` took the rest of the page. Once per block and scan, a line
 * each, as the unreferenced attachments are named.
 */
function logUnclosedBlocks(indexEntries) {
  for (const [fullPath, entry] of indexEntries) {
    for (const block of entry.blocks) {
      if (block.closed === false) {
        console.log(`[Blocks] unclosed: ${fullPath.slice(dirPrefix.length)}:${block.line}`);
      }
    }
  }
}

/**
 * Names every directive entry whose window the server cannot read
 * (fail-closed-fence-entries D4). Such an entry is closed for good, so what its
 * author meant to show for a while is never shown - visible on an instance
 * outside the suite only through this line. Once per entry and scan, beside
 * `[Blocks] unclosed`.
 */
function logUnreadableWindows(indexEntries) {
  for (const [fullPath, entry] of indexEntries) {
    const file = fullPath.slice(dirPrefix.length);
    const sources = [[entry.directiveLine ?? 1, entry.permissions ?? []], ...entry.blocks.map((block) => [block.line, block.entries])];
    for (const [line, entries] of sources) {
      for (const permission of entries) {
        if (permission.window?.invalid) {
          console.log(`[Permissions] unreadable window: ${file}:${line} ${permission.text}`);
        }
      }
    }
  }
}

/**
 * The attachments no page referenced at the last scan, sorted, relative to `md/`,
 * with the time of that scan. Read by the teachers' page
 * `/admin/attachments` (`teacher-admin-pages`).
 */
export function unreferencedAttachments() {
  return unreferencedReport;
}

/**
 * The wiki links and embeds of `markdown` that name something, in document
 * order: `{ link, name }`, `link` as written and `name` as
 * `parseWikiLink` reads it. Code is masked as the renderer masks it, so a link
 * written as an example is none, and a place within the same page names nothing.
 */
function extractNoteLinks(markdown) {
  const links = [];
  const masked = maskCode(markdown);
  const pattern = /!?\[\[([^\]\n]+)\]\]/g;
  let match;
  while ((match = pattern.exec(masked)) !== null) {
    const link = markdown.slice(match.index, match.index + match[0].length);
    const { name } = parseWikiLink(match[1]);
    if (link === match[0] && name !== "") links.push({ link, name });
  }
  return links;
}

/**
 * The wiki links and embeds a rendered page leaves unresolved, as of the last
 * scan (`corpus-references`): `{ scannedAt, ambiguous, dead }`. An entry is
 * `{ page, link }`, `page` relative to `md/`; an ambiguous one also names in
 * `candidates` every page of that file name. Dead is a name that is neither a
 * page nor an attachment; an attachment's name is never listed. A dead entry
 * names in `suggestions` the pages that read most like it, best first, a guess
 * from names and titles (`createPageSuggester`). Worked out
 * from the index when asked, and read by the teachers' page only: a link
 * inside a block counts like any other.
 */
export function unresolvedWikiLinks() {
  const suggest = createPageSuggester(Object.keys(mdFilesDirStructure).map((page) => ({ page, title: lastIndexEntries.get(dirPrefix + page)?.title ?? null })));
  const ambiguous = [];
  const dead = [];
  for (const page of Object.keys(mdFilesDirStructure)) {
    for (const { link, name } of lastIndexEntries.get(dirPrefix + page)?.noteLinks ?? []) {
      const fileName = name.split("/").pop();
      if (Object.hasOwn(mdFilesMap, fileName)) {
        if (resolveNote(name) === null) ambiguous.push({ page, link, candidates: [...mdFilesMap[fileName]].sort() });
      } else if (!Object.hasOwn(filesMap, fileName)) {
        dead.push({ page, link, suggestions: suggest(fileName) });
      }
    }
  }
  return { scannedAt: unreferencedReport.scannedAt, ambiguous, dead };
}

/** Resolves true at the first promise that resolves true, false when none does. */
function firstTrue(promises) {
  if (promises.length === 0) {
    return Promise.resolve(false);
  }
  return new Promise((resolve, reject) => {
    let pending = promises.length;
    for (const promise of promises) {
      promise.then((yes) => {
        if (yes) resolve(true);
        else if (--pending === 0) resolve(false);
      }, reject);
    }
  });
}

/**
 * Whether `fullPath` references `attachment` in a place this session may see.
 * With `asHandout`, the file's whole-file directive is set aside, as the exam
 * module's handout rendering sets it aside; its blocks are still decided for
 * this session, under whatever views the caller fixed on `req`.
 */
async function referencesVisibly(req, fullPath, attachment, { asHandout = false } = {}) {
  const file = mdFilesDirStructure[fullPath.slice(dirPrefix.length)];
  if (!file) {
    return false;
  }
  let raw;
  try {
    raw = await fs.promises.readFile(file.absolutePath, "utf8");
  } catch {
    return false;
  }
  // The same steps the page handler takes, in the same order, as `answerFromFile`
  // does for search: the frontmatter, the whole-file directive, the comments,
  // the blocks.
  let content = splitFrontmatter(raw, file.absolutePath).body;
  const permissions = parseFirstLineForPermissions(content.split("\n")[0]);
  if (permissions !== null) {
    if (!asHandout) {
      const { visible } = await resolveFileVisibility(req, permissions);
      if (!visible) {
        return false;
      }
    }
    content = content.split("\n").slice(1).join("\n");
  }
  // A reference inside a comment is no reference (`obsidian-comments`).
  content = stripComments(content);
  const folder = corpusFolderOf(fullPath);
  const segments = await filterForbiddenSegments(content, req);
  return segments.some((segment) =>
    extractAttachmentReferences(segment.text).some(
      (reference) => resolveAttachmentReference(reference, folder) === attachment
    )
  );
}

/**
 * Whether this session may be served `attachment` (relative to `md/`), decided
 * from the files themselves.
 *
 * The index proposes the files that reference it; each is read and filtered for
 * this session exactly as its page would be, and only a reference that survives
 * counts. Concurrent, so every candidate joins the request's one permission
 * context, and answered at the first yes. An attachment the index knows no
 * referrer for is refused without reading anything.
 */
export async function mayServeAttachment(req, attachment) {
  const candidates = attachmentReferrers.get(attachment);
  if (!candidates || candidates.size === 0) {
    return false;
  }
  if (withoutIdentity()) {
    return sharedAttachmentDecision(req, attachment, candidates);
  }
  return decideAttachment(req, attachment, candidates);
}

/**
 * Whether the handout at `corpusPath` (relative to `md/`) references
 * `attachment` in a place this session may see, its whole-file directive set
 * aside. The exam module asks this for the handouts it serves the session
 * right now, with the handout's views fixed on `req` (`attachment-access`).
 */
export function handoutReferencesVisibly(req, corpusPath, attachment) {
  return referencesVisibly(req, dirPrefix + corpusPath, attachment, { asHandout: true });
}

let handoutAttachmentCheck = null;

/**
 * The exam module's check whether a handout it serves the session right now
 * references an attachment (exam-offline-sittings design D7). Set by the
 * module at start-up, like the open-tests check.
 */
export function registerHandoutAttachmentCheck(check) {
  handoutAttachmentCheck = check;
}

/**
 * The attachment gate's last question, after the grant and the full decision:
 * whether a handout open to this session references `attachment`. Nothing is
 * kept, so the answer follows the attendance and the window from one request
 * to the next. False without the module.
 */
export async function mayServeHandoutAttachment(req, attachment) {
  return handoutAttachmentCheck === null ? false : handoutAttachmentCheck(req, attachment);
}

function decideAttachment(req, attachment, candidates) {
  return firstTrue(
    Array.from(candidates, (fullPath) => referencesVisibly(req, fullPath, attachment))
  );
}

/**
 * Decisions of an instance without an identity provider, keyed by attachment
 * and view, valid for `sharedDecisionsEpoch`.
 *
 * There every reader holds the same roles, so a decision depends on the
 * attachment and on the three view preferences alone, and one reader's answer
 * is every reader's with the same view. Kept for the whole process instead of
 * in a session, which such an instance does not have: bounded by attachments
 * times eight views however many readers come, and dropped as a whole when the
 * epoch moves on, as a grant is.
 */
const sharedDecisions = new Map();
let sharedDecisionsEpoch = grantEpoch;

async function sharedAttachmentDecision(req, attachment, candidates) {
  if (sharedDecisionsEpoch !== grantEpoch) {
    sharedDecisions.clear();
    sharedDecisionsEpoch = grantEpoch;
  }
  // The three values as the gates in utils.js read them, so a cookie cannot
  // spread one view over many keys.
  const { vt, ve, va } = (await getPermissionContext(req)).preferences;
  const key = `${vt == 0 ? 0 : 1}${ve == 1 ? 1 : 0}${va == 1 ? 1 : 0}:${attachment}`;
  if (sharedDecisions.has(key)) {
    return sharedDecisions.get(key);
  }
  const epoch = grantEpoch;
  const decision = await decideAttachment(req, attachment, candidates);
  if (epoch === grantEpoch && sharedDecisionsEpoch === epoch) {
    sharedDecisions.set(key, decision);
  }
  return decision;
}

/**
 * Records a grant for every attachment the sanitized body `html` addresses on
 * this origin. Called by the page handler for corpus files only: what a session
 * was just shown is exactly what it may load, and Markdown from anywhere else
 * must not name what it is shown.
 */
export function recordAttachmentGrants(req, html) {
  if (!req.session || typeof html !== "string") {
    return;
  }
  let base;
  try {
    base = new URL(req.originalUrl, `${req.protocol}://${req.get("host")}`);
  } catch {
    return;
  }
  const now = Date.now();
  const grants = {};
  for (const [granted, grant] of Object.entries(req.session.attachmentGrants ?? {})) {
    if (grant.expiresAt > now) grants[granted] = grant;
  }
  const attribute = /\b(?:src|href|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  let match;
  while ((match = attribute.exec(html)) !== null) {
    let url;
    try {
      url = new URL(decodeHtmlEntities(match[1] ?? match[2]), base);
    } catch {
      continue;
    }
    if (url.origin !== base.origin || !url.pathname.startsWith("/md/")) continue;
    let decoded;
    try {
      decoded = decodeURIComponent(url.pathname.slice(4));
    } catch {
      continue;
    }
    const attachment = normalizeCorpusPath(decoded);
    if (attachment === null || attachment.toLowerCase().endsWith(".md") || !isAttachment(attachment)) {
      continue;
    }
    grants[attachment] = { expiresAt: now + attachmentGrantLifetimeMs, epoch: grantEpoch };
  }
  req.session.attachmentGrants = grants;
}

/** Whether this session holds a live grant for `attachment`. */
export function hasAttachmentGrant(req, attachment) {
  const grant = req.session?.attachmentGrants?.[attachment];
  return Boolean(grant && grant.expiresAt > Date.now() && grant.epoch === grantEpoch);
}

/** Drops every grant of this session, after it changed what it sees. */
export function dropAttachmentGrants(req) {
  if (req.session) {
    delete req.session.attachmentGrants;
  }
}

function getFileExtension(filePath) {
  const parts = filePath.split(".");
  if (parts.length > 1) {
    return parts[parts.length - 1].toLowerCase();
  }
  return null;
}

const imageFileTypes = [
  "png",
  "jpg",
  "jpeg",
  "apng",
  "avif",
  "gif",
  "jfif",
  "pjpeg",
  "pjp",
  "svg",
  "webp",
  "bmp",
  "ico",
  "tiff",
  "tif",
  "heif",
  "heic",
];

function getHtmlFor(fileType, fileName, serverUrl, dirPrefix, file, r) {
  const url = `${serverUrl}/${encodePathPreservingSlashes(dirPrefix + file)}`;
  if (fileType !== null) {
    const type = fileType.toLowerCase();
    if (imageFileTypes.includes(type)) {
      return `<img src="${url}" alt="${fileName}" style="${
        r ? `width: ${r.width}; height: ${r.height};` : ""
      }"/>`;
    } else if (type === "svg") {
      return `<img src="${url}" alt="${fileName}" />`;
    } else if (type === "mp4") {
      return `<video controls><source src="${url}" type="video/mp4"></video>`;
    } else if (type === "webm") {
      return `<video controls><source src="${url}" type="video/webm"></video>`;
    } else if (type === "ogg") {
      return `<audio controls><source src="${url}" type="audio/ogg"></audio>`;
    } else if (type === "pdf") {
      // A placeholder the sanitizer keeps, which `upgradePdfEmbeds` turns into
      // an inline viewer on the page and on a slide. The link stays beneath it,
      // for a browser that shows no PDF inline and for the printable document.
      const size = r ? ` data-width="${r.width}" data-height="${r.height}"` : "";
      return `<div class="sl-pdf" data-src="${url}"${size}><a href="${url}">${fileName}</a></div>`;
    }
  }
  return `<a href="${url}">${fileName}</a>`;
}

function replacePreMarkCallouts(html) {
  const regex = new RegExp(
    `${internalTags.callout.regexp.start}([\\s\\S]*?)${internalTags.callout.regexp.end}`,
    "gi"
  );
  return html.replace(regex, (match, s) => {
    const lines = s.split(/\s*(\n|<br\s*\/?>)\s*/);
    const ls = lines.filter((l) => l.trim().length > 0);
    // First line hold the info about the callout type, collapsable, and caption.
    let n = ls[0];
    if (n.startsWith("<p>")) {
      n = n.slice(3);
    }
    if (n.endsWith("</p>")) {
      n = n.slice(0, -4);
    }
    if (ls[ls.length - 1].endsWith("</p>")) {
      ls[ls.length - 1] = ls[ls.length - 1].slice(0, -4);
    }
    const calloutRegex = /\[!(.*?)\](.*)/;
    const calloutMatch = n.match(calloutRegex);
    if (!calloutMatch || !calloutMatch[1]) {
      return match;
    }
    const type = calloutMatch[1].trim();
    const caption = (calloutMatch[2] || "").trim();
    let content = ls.slice(1).join("\n");
    // The split keeps <br> tokens as elements, which can leave a leading
    // visual line break in callout content. Remove those artifacts.
    content = content.replace(/^(?:\s|<br\s*\/?>|<p>\s*<\/p>)+/gi, "");
    let callout = callouts[type.toLowerCase()];
    if (!callout) return match;
    let t = type;
    while (callout.link) {
      t = callout.link;
      callout = callouts[t];
    }
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (caption.length > 0) {
      t = caption;
    }
    let collapsable = false;
    if (t.startsWith("-")) {
      t = t.slice(1).trim();
      collapsable = true;
    }
    // The kind's colour is handed to the stylesheets, which decide what of the
    // callout has it (css/callouts.css, css/reveal.css).
    return `<div class="obsidian-callout${
      collapsable ? " obsidian-collapsable" : ""
    }" style="--sl-callout: ${callout.color}">
        <div class="row obsidian-collapsable-trigger"
        style="cursor: ${collapsable ? "pointer" : "default"}"
        >
          <div class="col obsidian-callout-icon">${lucideIcon(callout.icon, "inherit")}</div>
          <div class="col obsidian-callout-title">${t}</div>
          ${collapsable ? `<div class="col obsidian-callout-chevron">${lucideIcon("ChevronRight", "inherit")}</div>` : ""}
        </div>
        <div class="${
          collapsable ? "collapsable " : ""
        }obsidian-callout-content" style="${
      content ? "" : "display: none; overflow: hidden;"
    }">${content || ""}</div>
      </div>`;
  });
}

/**
 * The navigation tree for this session: the folders and pages it may see, in
 * the index's order. Leaves the script opening the folders around the page
 * shown on the request, for `wrapInPage` to place behind the page's own.
 */
async function getDirectoryListing(req) {
  const root = await visibleTree(req);
  const selected = selectedPath(req);
  const opened = ["sidebar-dirlist"];
  // The full path of every folder leading to the page, from the corpus root,
  // so a namesake elsewhere in the tree is never opened.
  const segments = selected.split("/").slice(0, -1);
  let around = root;
  for (const name of segments) {
    around = around.folders.get(name);
    if (!around) break;
    opened.push(getCssHashKey(around.path));
  }
  req.openNavTreeScript = `<script lang="javascript">\nopenNavTree(${JSON.stringify(opened)});
</script>`;
  const topic = topicFolder(root, segments);
  return { tree: folderContents(root, selected, topic?.folder.path ?? null), index: topic === null ? "" : await thumbIndex(req, topic) };
}

/** The folders and pages this session may see, nested, in the index's order; read once per request. */
function visibleTree(req) {
  req.visibleTree ??= readVisibleTree(req);
  return req.visibleTree;
}

async function readVisibleTree(req) {
  const files = await Promise.all(
    Object.values(mdFilesDirStructure).map(async (file) => {
      const { visible } = await resolveFileVisibility(req, file.permissions);
      return visible ? file : null;
    })
  );
  const root = { path: "", depth: 0, count: 0, folders: new Map(), pages: [] };
  for (const file of files) {
    if (file === null) continue;
    let folder = root;
    for (const name of file.folderArray) {
      if (!folder.folders.has(name)) {
        const path = folder.path === "" ? name : `${folder.path}/${name}`;
        folder.folders.set(name, { path, depth: folder.depth + 1, count: 0, folders: new Map(), pages: [] });
      }
      folder = folder.folders.get(name);
      folder.count += 1;
    }
    folder.pages.push(file);
  }
  return root;
}

/**
 * The numbered folder the open page lies in - the nearest one above it with a
 * position (`reader-themes`) - and the folder holding it, or null.
 */
function topicFolder(root, segments) {
  let topic = null;
  let parent = root;
  for (const name of segments) {
    const folder = parent.folders.get(name);
    if (!folder) break;
    if (parseFolderName(name).position !== null) topic = { folder, parent };
    parent = folder;
  }
  return topic;
}

/**
 * The thumb index (`page-navigation`): the numbered folders beside the open
 * one, each by its position and the first letters of its name on its colour.
 * From the filtered tree, so a folder without a page for this reader has none.
 */
async function thumbIndex(req, { folder: open, parent }) {
  const { t } = await i18nOf(req);
  // Kept beside the tabs of the material, which stand in its place (`reader-topic-tabs`).
  const hidden = (await guideOf(req))?.course.curriculum ? " hidden" : "";
  const entries = [...parent.folders].flatMap(([folderName, folder]) => {
    const { position, positionText, name } = parseFolderName(folderName);
    if (position === null) return [];
    const whole = escapeHtmlAttribute(`${positionText} ${name}`);
    const short = [...name].slice(0, 5).join("").trim().toLocaleUpperCase();
    return `<button type="button" class="sl-thumb-entry" data-sl-topic="${topicOf(position)}" data-path="${escapeHtmlAttribute(folder.path)}"${
      folder === open ? ' aria-current="true"' : ""
    } aria-label="${whole}" title="${whole}" onclick="showFolderInTree(this.dataset.path)"><b>${positionText}</b><span>${escapeHtmlAttribute(short)}</span></button>`;
  });
  return `<nav class="sl-thumb" aria-label="${escapeHtmlAttribute(t("app.sidebar.topics"))}"${hidden}>${entries.join("")}</nav>`;
}

/**
 * What the corpus path `fullPath` (relative to `md/`) says about its page's
 * place: `topic`, the colour of the nearest numbered folder above it, and
 * `number`, the page's folder and unit positions as one number - each null
 * where the names give none - and the page's `kind`.
 */
export function pagePlace(fullPath) {
  const segments = fullPath.split("/");
  const page = parsePageName(segments.pop());
  const positions = segments.map((name) => parseFolderName(name).position);
  const topic = positions.findLast((position) => position !== null);
  const folder = positions.at(-1) ?? null;
  return {
    topic: topic === undefined ? null : topicOf(topic),
    number: folder === null || page.position === null ? null : `${folder}.${String(page.position).padStart(2, "0")}`,
    name: page.name,
    kind: page.kind,
  };
}

/**
 * The page before and the page after the one shown, at its end
 * (`page-navigation`): its neighbours in the folder, in the order of the
 * tree's rows and of the kinds within one. The page script puts the lesson
 * log's in their place on a page the chosen course's plan names
 * (`reader-lesson-guide`), so a reader with a course gets the place for them
 * also where the folder has none.
 */
async function getPager(req) {
  const { t } = await i18nOf(req);
  const selected = selectedPath(req);
  const names = selected.split("/").slice(0, -1);
  let folder = await visibleTree(req);
  for (const name of names) folder = folder?.folders.get(name);
  const pages = folder ? groupUnits(folder.pages).flatMap((unit) => unit.pages.map(({ page }) => page.path)) : [];
  const at = pages.indexOf(selected);
  const before = at > 0 ? pages[at - 1] : null;
  const after = at >= 0 && at < pages.length - 1 ? pages[at + 1] : null;
  if (before === null && after === null && (await guideOf(req)) === null) return "";
  const inFolder = names.length === 0 ? t("app.sidebar.site") : parseFolderName(names.at(-1)).name;
  const link = (path, side, caption) => {
    if (path === null) return "";
    const { number, name, kind } = pagePlace(path);
    return `<a class="sl-pager-${side}" rel="${side === "before" ? "prev" : "next"}" href="/${encodePathPreservingSlashes(dirPrefix + path)}"><small>${escapeHtmlAttribute(caption)}</small><span class="sl-pager-page">${
      number === null ? "" : `<span class="sl-pager-number">${number}</span>`
    }<span class="sl-pager-name">${escapeHtmlAttribute(name)}</span>${kind === null ? "" : kindChip(kind)}</span></a>`;
  };
  return `<nav class="sl-pager nav-font" aria-label="${escapeHtmlAttribute(t("app.pager.label"))}"${before === null && after === null ? " hidden" : ""}>${link(before, "before", t("app.pager.beforeInFolder", { folder: inFolder }))}${link(
    after,
    "after",
    t("app.pager.afterInFolder", { folder: inFolder })
  )}</nav>`;
}

/** The line below the top bar that says where the page stands in the lesson log: its place, which the page script fills or gives back. */
const guideLine = `<div id="slGuideLine" class="sl-guide-line nav-font"></div>`;

/** A kind as the chip that has its colour (css/sidebar.css). */
const kindChip = (kind) => `<span class="sl-kind" data-kind="${kind}">${kind}</span>`;

/** The line over a numbered page: its number and its kind. */
function pageHead({ number, kind }) {
  if (number === null) return "";
  return `<div class="sl-page-head"><span class="sl-page-number">${number}</span>${kind === null ? "" : kindChip(kind)}</div>`;
}

/**
 * The attributes of `<html>` a page's look hangs on: the theme, the scheme, and
 * the colour of the topic. For a reader led by a course also the family of its
 * subject (`reader-course-colours`, design D3, D5): with a curriculum it stands
 * in the topic's place from the first paint, and the page script gives the page
 * its tab's tone, or the topic back where the course has no material.
 */
async function lookAttributes(req, topic) {
  const { th, dm } = (await getPermissionContext(req)).preferences;
  const course = (await guideOf(req))?.course ?? null;
  const material = course?.curriculum === true;
  const attributes = [
    ["theme", th],
    ["scheme", schemes[dm]],
    ["topic", material ? null : topic],
    ["folder-topic", course === null ? null : topic],
    ["course", course?.family ?? null],
    ["material", material ? "" : null],
  ];
  return attributes.flatMap(([name, value]) => (value === null ? [] : [`data-sl-${name}="${value}"`])).join(" ");
}

/** The page shown, relative to `md/` as the index names it. */
function selectedPath(req) {
  return decodeURIComponent(req.path).replace(/^\/md\//, "").replace(/^\/+/, "");
}

/** What a folder of the tree holds: its subfolders, then its pages as unit rows. */
function folderContents(folder, selected, topic) {
  const subfolders = [...folder.folders].map(([name, child]) => folderRow(name, child, selected, topic));
  const units = groupUnits(folder.pages);
  // Names line up where the folder numbers any of its pages.
  const numbered = units.some((unit) => unit.positionText !== null);
  return subfolders.join("") + units.map((unit) => unitRow(unit, folder.depth, numbered, selected)).join("");
}

function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

// A folder is keyed by its full path from the corpus root, not by its name:
// `exercises/WMC` and `homework/WMC` are different folders, and toggleDirList()
// addresses the first element carrying the key.
function getCssHashKey(folderPath) {
  return `ff-${hash32(folderPath)}`;
}

/**
 * A folder of the tree: its row - the name without its position, and the
 * number of pages inside it, at any depth, that this reader may see - and what
 * it holds. `data-path` is the folder's path from the corpus root. `topic` is
 * the path of the open page's numbered folder, whose row is a block in its
 * colour and shows the position the colour stands for.
 */
function folderRow(name, folder, selected, topic) {
  const key = getCssHashKey(folder.path);
  const { position, positionText, name: shown } = parseFolderName(name);
  const isTopic = folder.path === topic;
  return `<div class="folder" data-path="${escapeHtmlAttribute(folder.path)}"${isTopic ? ` data-sl-topic="${topicOf(position)}"` : ""}>
      <button type="button" class="folder-name" aria-expanded="false" aria-controls="${key}-contents" onclick="toggleDirList('${key}')" style="--sl-depth: ${folder.depth - 1}">${isTopic ? `<span class="sl-nav-topic">${positionText}</span>` : ""}<span class="sl-nav-name">${escapeHtmlAttribute(
        shown
      )}</span><span class="sl-nav-chevron ${key}-chevron">${lucideIcon("ChevronRight", null, "12px")}</span><span class="sl-nav-count">${folder.count}</span></button>
      <div id="${key}-contents" class="folder-files ${key}" inert>${folderContents(folder, selected, topic)}</div>
    </div>`;
}

/**
 * One unit of a folder as one row (`page-navigation`): its position as
 * written, its name leading to the main page, and each kind as a link to that
 * kind's page. The page shown is marked on its kind, and on the name when it
 * is the main page. The main page's kind carries `sl-nav-main`: it and the name
 * are one link in two places, and light up together.
 */
function unitRow(unit, depth, numbered, selected) {
  const link = (page, className, text, label = null, kind = null) => {
    const marked = page.path === selected ? " highlight" : "";
    return `<a href="/${encodePathPreservingSlashes(dirPrefix + page.path)}" class="${className}${marked}"${
      marked ? ' aria-current="page"' : ""
    }${label === null ? "" : ` aria-label="${escapeHtmlAttribute(label)}"`}${kind === null ? "" : ` data-kind="${kind}"`}>${escapeHtmlAttribute(text)}</a>`;
  };
  const kinds = unit.pages.filter(({ kind }) => kind !== null);
  return `<div class="sl-nav-row" style="--sl-depth: ${depth}">${
    numbered ? `<span class="sl-nav-position">${unit.positionText ?? ""}</span>` : ""
  }${link(unit.pages[0].page, "sl-nav-name", unit.name)}${
    kinds.length === 0
      ? ""
      : `<span class="sl-nav-kinds">${kinds.map(({ page, kind }) => link(page, page === unit.pages[0].page ? "sl-kind sl-nav-kind sl-nav-main" : "sl-kind sl-nav-kind", kind, `${unit.name} (${kind})`, kind)).join("")}</span>`
  }</div>`;
}

// textContent has decoded the heading's entities, so a heading written as
// `&lt;b&gt;` would turn back into markup here without the escape.
function getContentListing(req) {
  const contentMap = req.contentListing;
  const list = Object.keys(contentMap).map((guid) => {
    const o = contentMap[guid];
    return `<a href="#${guid}" style="--sl-indent: ${o.indent - 1}">${escapeHtmlAttribute(o.text)}</a>`;
  });
  return list.join("");
}

/**
 * Every face this deployment ships, as one `@font-face` per cut.
 *
 * All cuts of a typeface share one family name and differ only in their
 * descriptors, which is what lets the browser select between them: four faces
 * under `"main Inter"` rather than four families under four names. A page
 * setting a heading then gets the 700 Inter somebody drew instead of the 400
 * smeared outward, and an emphasised word gets the italic instead of the upright
 * sheared.
 *
 * The regular carries `font-weight: 400; font-style: normal` explicitly although
 * those are the defaults. Stating them changes nothing on its own — it is what
 * stops the browser from treating the regular as a candidate for a 700 request
 * once a 700 face stands beside it.
 *
 * A declared face is not fetched until something on the page selects it, so the
 * size of this block is not a page's download: a page that sets no italic never
 * requests one.
 */
function getFontImports() {
  const faces = (prefix, registry) => {
    let result = "";
    for (const typeface of Object.keys(registry).sort()) {
      const cuts = registry[typeface];
      for (const key of Object.keys(cuts).sort()) {
        const [, weight, style] = /^(\d+)(normal|italic)$/.exec(key);
        // Every container this cut arrived in, smallest first. The browser takes
        // the first it understands and fetches nothing else.
        const src = cuts[key]
          .map((source) => `url(/${source.path.replaceAll(" ", "\\ ")}) format("${source.format}")`)
          .join(", ");
        result += `
        @font-face {
          font-family: "${prefix} ${typeface}";
          font-weight: ${weight};
          font-style: ${style};
          src: ${src};
        }
      `;
      }
    }
    return result;
  };
  return faces("nav", navFonts) + faces("main", mainFonts);
}

/**
 * The picker's options, valued by typeface name rather than by position.
 *
 * A position is what the preference used to store, and it is only as stable as
 * the order the array was filled in: adding a file could move the entries
 * already in it and silently change the font every reader had chosen. The name
 * denotes the same typeface however the list is sorted or how many files arrive.
 */
function getFontsSelection(fontsArray) {
  return fontsArray
    .map((font) => `<option value="${font}">${font}</option>`)
    .join("\n    ");
}

function getNavFontsSelection() {
  return getFontsSelection(navFontsArray);
}

function getMainFontsSelection() {
  return getFontsSelection(mainFontsArray);
}

/** A row of buttons, one of them pressed: `[value, label]` each, a click calling `setter` with the value. */
function segments(setter, choices, chosen) {
  return choices
    .map(
      ([value, text]) =>
        `<button type="button" aria-pressed="${value === chosen}" data-value="${escapeHtmlAttribute(String(value))}" onclick="${setter}(this.dataset.value)">${escapeHtmlAttribute(text)}</button>`
    )
    .join("");
}

/**
 * One choice of the settings menu that the server renders: a click on one of
 * its buttons writes the value and reloads (`ui-language`, design D6).
 */
function choiceGroup(label, setter, choices, chosen, id = "") {
  return `<div class="sl-menu-choice" role="group" aria-label="${escapeHtmlAttribute(label)}"${id === "" ? "" : ` id="${id}"`}>
      <span class="sl-menu-choice-label">${escapeHtmlAttribute(label)}</span>
      <span class="sl-menu-choice-buttons sl-segments">${segments(setter, choices, chosen)}</span>
    </div>`;
}

/**
 * The settings menu's Administration section (`teacher-admin-pages`), one
 * button per page, for a session the pages themselves would let in - the same
 * gate, so no button leads to a page that is not shown. Never drawn without an
 * identity provider, where the pages are not registered.
 */
async function getAdminMenuSection(req, t) {
  if (withoutIdentity() || !(await actsAsTeacherWithIdentity(req))) return "";
  const button = (href, icon, text) =>
    `<button type="button" class="sl-button" data-admin-page="${escapeHtmlAttribute(href)}" onclick="window.location.href='${escapeHtmlAttribute(href)}'">${lucideIcon(
      icon
    )}<span>${escapeHtmlAttribute(text)}</span></button>`;
  return `<div class="sl-menu-group sl-menu-admin" role="group" aria-label="${escapeHtmlAttribute(t("app.admin.section"))}">
      <span class="sl-menu-heading sl-menu-admin-label">${escapeHtmlAttribute(t("app.admin.section"))}</span>
      <div class="sl-menu-actions">
      ${button("/admin/attachments", "Paperclip", t("app.admin.attachments.title"))}
      ${button("/admin/directory", "Users", t("app.admin.directory.title"))}
      ${button("/admin/references", "Unlink", t("app.admin.references.title"))}
      </div>
    </div>`;
}

/**
 * The settings menu (`reader-settings-menu`): every setting with its label, in
 * groups, and who is signed in with the way out as the last line. The page
 * script marks the reader's values; the server marks those it renders by.
 */
async function getTopdownMenu(req) {
  const { t, lang, loc } = await i18nOf(req);
  const { dm, th, st, sl } = (await getPermissionContext(req)).preferences;
  const studentCourses = await studentCoursesOf(req);
  const text = (key) => escapeHtmlAttribute(key);
  const group = (heading, content) => `<div class="sl-menu-group" role="group" aria-label="${text(heading)}">
      <span class="sl-menu-heading">${text(heading)}</span>
      ${content}
    </div>`;
  const row = (label, id, control) => `<div class="sl-menu-row"><label for="${id}">${text(label)}</label>${control}</div>`;
  const buttons = (label, content, id = "") => `<div class="sl-menu-row" role="group" aria-label="${text(label)}">
        <span>${text(label)}</span>
        <span class="sl-segments"${id === "" ? "" : ` id="${id}"`}>${content}</span>
      </div>`;
  const step = (handler, label) => `<button type="button" onclick="${handler}()">${text(label)}</button>`;
  const select = (id, handler, options) => `<select class="sl-select" id="${id}" onchange="${handler}(this.value)">${options}</select>`;
  const toggle = (id, handler, label) =>
    `<label class="sl-switch" for="${id}"><span>${text(label)}</span><input type="checkbox" role="switch" id="${id}" onchange="${handler}()"></label>`;
  const print = (handler, icon, label) =>
    `<button type="button" class="sl-button" onclick="${handler}">${lucideIcon(icon)}<span>${text(label)}</span></button>`;

  const ofTeachers = await hasSomeRoles(req, ["teacher"]);
  const asTeacher = await hasSomeRoles(req, ["teacher"], true);
  // Without an identity provider nobody is signed in, so there is nothing to
  // sign out of, and /logout is not served.
  const account = withoutIdentity()
    ? ""
    : `<div class="sl-menu-account">
      <span class="sl-menu-account-name">${text(req.user?.name ?? req.user?.preferred_username ?? "")}</span>
      <button type="button" class="sl-button" onclick="window.location.href='/logout'">${text(t("app.menu.logout"))}</button>
    </div>`;

  return `
    <div class="sl-menu-head">
      <span class="sl-menu-title" id="sl-menu-title">${text(t("app.menu.title"))}</span>
      <button type="button" class="sl-button sl-menu-close" onclick="toggleTopdownMenu(false)">${text(t("app.menu.close"))}</button>
    </div>
    ${group(
      t("app.menu.appearance"),
      row(
        t("app.menu.theme"),
        "themeSelect",
        select(
          "themeSelect",
          "setTheme",
          themes.map(([name, label]) => `<option value="${name}"${name === th ? " selected" : ""}>${text(label)}</option>`).join("")
        )
      ) +
        buttons(
          t("app.menu.scheme"),
          segments(
            "setScheme",
            [
              [0, t("app.menu.schemeLight")],
              [1, t("app.menu.schemeDark")],
              [2, t("app.menu.schemeDevice")],
            ],
            dm
          ),
          "schemeChoice"
        )
    )}
    ${group(
      t("app.menu.font"),
      row(t("app.menu.fontNavigation"), "navFontSelect", select("navFontSelect", "navFontChange", getNavFontsSelection())) +
        row(t("app.menu.fontText"), "mainFontSelect", select("mainFontSelect", "mainFontChange", getMainFontsSelection())) +
        buttons(
          t("app.menu.size"),
          step("fontSmaller", t("app.menu.sizeSmaller")) + step("fontStandard", t("app.menu.standard")) + step("fontBigger", t("app.menu.sizeLarger"))
        ) +
        buttons(
          t("app.menu.spacing"),
          step("spacingSmaller", t("app.menu.spacingTighter")) +
            step("spacingStandard", t("app.menu.standard")) +
            step("spacingBigger", t("app.menu.spacingWider"))
        )
    )}
    ${group(
      t("app.menu.content"),
      (ofTeachers
        ? `<div class="sl-menu-row sl-teacher-switch-menu"><span>${text(t("app.menu.view"))}</span>${teacherSwitch(t, "studentTeacherMenuFs", "")}</div>`
        : "") +
        toggle("optionalFs", "toggleViewOptional", t("app.menu.optional")) +
        (asTeacher ? toggle("variantFs", "toggleViewVariant", t("app.menu.variantPrivate")) : "") +
        choiceGroup(
          t("app.menu.start"),
          "setStart",
          [
            ["h", t("app.menu.startHome")],
            ...(studentCourses.length > 0 ? [["l", t("app.menu.startLessonLog")]] : []),
            ["v", t("app.menu.startLastPage")],
          ],
          startChoice({ st, sl, studentCourses }),
          "startChoice"
        )
    )}
    ${group(
      t("app.menu.languageAndFormat"),
      choiceGroup(
        t("app.menu.language"),
        "setLanguage",
        languages.map((value) => [value, languageNames[value]]),
        lang
      ) +
        choiceGroup(
          t("app.menu.format"),
          "setLocale",
          locales.map((value) => [value, createFormat(value).date("2026-10-20")]),
          loc
        )
    )}
    ${await getAdminMenuSection(req, t)}
    ${group(
      t("app.menu.print"),
      `<div class="sl-menu-actions">${print("openAsPresentation(true, false)", "Presentation", t("app.menu.printPresentation"))}${print(
        "openAsDocument(false)",
        "ReceiptText",
        t("app.menu.printDocument")
      )}</div>`
    )}
    ${account}
  `;
}

/**
 * A property's value as header or footer text: a string or a number that is
 * not empty, or null. A list, a mapping, a boolean or a missing property shows
 * nothing in its place (`frontmatter-properties`).
 */
function scalarProperty(properties, name) {
  const found = (properties ?? []).find(([key]) => key === name);
  if (!found) return null;
  const [, value] = found;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  return text === "" ? null : text;
}

/**
 * The file's `header` and `footer` properties as the markup the page and
 * document views put around the content, escaped; each empty when absent.
 */
function fileHeaderAndFooter(properties) {
  const header = scalarProperty(properties, "header");
  const footer = scalarProperty(properties, "footer");
  return {
    header: header === null ? "" : `<header class="sl-file-header">${escapeHtmlAttribute(header)}</header>`,
    footer: footer === null ? "" : `<footer class="sl-file-footer">${escapeHtmlAttribute(footer)}</footer>`,
  };
}

/** One property value as text markup: a list as its items, everything escaped. */
function propertyValueMarkup(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) {
    return `<ul>${value.map((item) => `<li>${propertyValueMarkup(item)}</li>`).join("")}</ul>`;
  }
  if (typeof value === "object") {
    return `<dl>${Object.entries(value)
      .map(([name, inner]) => `<dt>${escapeHtmlAttribute(name)}</dt><dd>${propertyValueMarkup(inner)}</dd>`)
      .join("")}</dl>`;
  }
  return escapeHtmlAttribute(String(value));
}

/**
 * The page view's properties message (`frontmatter-properties`, design D5): a
 * closed `<dialog>` listing every property of the file in its order, built
 * from escaped text only. Empty for a file without properties, and then the top
 * bar offers no button for it either.
 */
function propertiesDialog(properties, t) {
  if (!properties || properties.length === 0) return "";
  const rows = properties
    .map(([name, value]) => `<dt>${escapeHtmlAttribute(name)}</dt><dd>${propertyValueMarkup(value)}</dd>`)
    .join("");
  return `
        <dialog id="slProperties" class="sl-properties" aria-labelledby="slPropertiesTitle">
          <h2 id="slPropertiesTitle">${escapeHtmlAttribute(t("app.page.properties.title"))}</h2>
          <dl class="sl-properties-list">${rows}</dl>
          <form method="dialog">
            <button class="sl-button sl-properties-close">${escapeHtmlAttribute(t("app.page.properties.close"))}</button>
          </form>
        </dialog>
        <script>
          // A click on the backdrop closes the message like its button does.
          document.getElementById("slProperties").addEventListener("click", function (event) {
            if (event.target === this) this.close();
          });
        </script>`;
}

/**
 * The way to the page shown, in the top bar (`page-navigation`): Home, what
 * lies between, and the page itself. A corpus page stands behind its folders,
 * each a button that shows the folder in the navigation tree; a page that is no
 * corpus file, named by `title`, behind the `crumbs` its route gives, each
 * `{ label, href }`. Where the bar is too narrow the parts between give way
 * before the page's name; a phone keeps the last link as a way back. The whole
 * path, as written, is the element's tooltip.
 */
function topBarTitle(t, startPage, req, title, crumbs) {
  let whole = title;
  let name = title;
  let folders = [];
  if (title === null) {
    const path = decodeURIComponent(req.path);
    whole = path.startsWith(`/${dirPrefix}`) ? path.slice(dirPrefix.length + 1) : path;
    folders = whole.split("/").filter(Boolean);
    const page = parsePageName(folders.pop() ?? "");
    name = page.kind === null ? page.name : `${page.name} (${page.kind})`;
  }
  const home = t("app.sidebar.home");
  const parts = [
    `<li class="topbar-crumb topbar-crumb-home"><a href="${escapeHtmlAttribute(startPage)}" title="${escapeHtmlAttribute(home)}" aria-label="${escapeHtmlAttribute(home)}">${lucideIcon("Home")}</a></li>`,
    ...folders.map((folder, index) => {
      const path = folders.slice(0, index + 1).join("/");
      return `<li class="topbar-crumb"><button type="button" data-path="${escapeHtmlAttribute(path)}" title="${escapeHtmlAttribute(t("app.topbar.showFolder"))}" onclick="showFolderInTree(this.dataset.path)">${escapeHtmlAttribute(parseFolderName(folder).name)}</button></li>`;
    }),
    ...crumbs.map(
      ({ label, href }, index) =>
        `<li class="topbar-crumb${index === crumbs.length - 1 ? " topbar-crumb-back" : ""}"><a href="${escapeHtmlAttribute(href)}"><span>${escapeHtmlAttribute(label)}</span></a></li>`
    ),
    `<li class="topbar-crumb topbar-title-name" aria-current="page">${escapeHtmlAttribute(name)}</li>`,
  ];
  return `<nav class="topbar-title nav-font" aria-label="${escapeHtmlAttribute(t("app.topbar.path"))}" title="${escapeHtmlAttribute(whole)}"><ol class="topbar-crumbs">${parts.join("")}</ol></nav>`;
}

/**
 * The student/teacher switch. It stands in the top bar and, where that has no
 * room for it, in the settings menu; css/topbar.css shows one of the two.
 */
function teacherSwitch(t, id, place) {
  const label = escapeHtmlAttribute(t("app.menu.view"));
  return `<div class="flipswitch ${place}" title="${label}">
        <input checked="" onchange="toggleViewTeacher()" id="${id}" class="flipswitch-cb" name="flipswitch" type="checkbox">
        <label for="${id}" class="flipswitch-label"><span>${escapeHtmlAttribute(t("app.switch.student"))}</span><span>${escapeHtmlAttribute(t("app.switch.teacher"))}</span></label>
      </div>`;
}

/**
 * The button that shows and hides the sidebar. It stands beside the top bar's
 * element and not in it: over the open drawer it has to stay in reach, while
 * the bar behind the drawer is not.
 */
async function getBurger(req) {
  const { t } = await i18nOf(req);
  const name = escapeHtmlAttribute(t("app.sidebar.navigation"));
  return `<button type="button" class="sl-button topbar-burger" aria-controls="sidebar" aria-expanded="true" aria-label="${name}" title="${name}" onclick="toggleSidebar()">${lucideIcon(
    "Menu"
  )}</button>`;
}

async function getTopBar(startPage, req, title = null, properties = null, crumbs = [], number = null) {
  const { t } = await i18nOf(req);
  // What every button of the bar carries: a name and a tooltip.
  const named = (name, tooltip = name) => `title="${escapeHtmlAttribute(tooltip)}" aria-label="${escapeHtmlAttribute(name)}"`;
  return `
    ${number === null ? "" : `<span class="topbar-number">${number}</span>`}
    ${topBarTitle(t, startPage, req, title, crumbs)}
    <div class="topbar-menu">
      ${
        // The exam module's home, for a session acting as a teacher, on an
        // instance where the module is active - the same rule its page applies,
        // so a teacher in student view gets no button to a page they would not
        // be shown.
        embedClientScript !== null && (await hasSomeRoles(req, ["teacher"], true))
          ? `<a class="sl-button sl-exam-button" href="/exam/" ${named(t("app.topbar.examModule"), t("app.topbar.examModuleTitle"))}>${lucideIcon(
              "GraduationCap"
            )}</a>`
          : ""
      }
      ${
        // A student's page of the module, on every page, so a class finds its
        // open tests and its results without a link in the content. Shown to
        // every session not acting as a teacher - a teacher in student view
        // included, who finds it empty, as a student off every roster would.
        // Violet while a test is open for the session; the page script keeps
        // the colour current while the page stays open.
        embedClientScript !== null && !(await hasSomeRoles(req, ["teacher"], true))
          ? `<a id="slExamsButton" class="sl-button sl-exam-button sl-exam-student-button${
              openTestsCheck?.(req) ? " sl-exam-open" : ""
            }" href="/exam/my" ${named(t("app.topbar.exams"), t("app.topbar.examsTitle"))}>${lucideIcon(
              "Award"
            )}<span class="sl-exam-button-label">${t("app.topbar.exams")}</span></a>`
          : ""
      }
      ${await lessonLogButton(req, t)}
      ${
        (await hasSomeRoles(req, ["teacher"])) ? teacherSwitch(t, "studentTeacherFs", "sl-teacher-switch-bar") : ""
      }
      ${
        // The file's properties, shown on request; only a file that has any.
        properties && properties.length > 0
          ? `<button type="button" id="slPropertiesButton" class="sl-button sl-properties-button" ${named(t("app.page.properties.button"))} aria-haspopup="dialog" onclick="document.getElementById('slProperties').showModal()">${lucideIcon(
              "Info"
            )}</button>`
          : ""
      }
      ${
        // Where the Content list has no column of its own, the way to it.
        req.contentListing
          ? `<button type="button" class="sl-button sl-content-button" ${named(t("app.sidebar.content"))} aria-expanded="false" aria-controls="sl-content-pane" onclick="toggleContentPane()">${lucideIcon(
              "List"
            )}</button>`
          : ""
      }
      <button type="button" class="sl-button" ${named(t("app.topbar.presentation"))} onclick="openAsPresentation(false)">${lucideIcon(
        "Presentation"
      )}</button>
      <button type="button" class="sl-button topdown-menu-chevron" ${named(t("app.menu.title"))} aria-expanded="false" aria-haspopup="dialog" aria-controls="topdown-menu" onclick="toggleTopdownMenu()">${lucideIcon(
        "Settings"
      )}</button>
    </div>
  `;
}

/**
 * The sidebar's frame around a course (`reader-topic-tabs`, design D5, D9), for
 * a reader with one: the tabs' place at the edge, the row that names the course,
 * the place of the one line above the tree, and the material view over it. The
 * page script fills them after the page is shown; what has nothing to show
 * first is hidden from the start. `ofCorpus` tells a page of the corpus, the
 * only one such a line can speak of.
 */
async function getGuideFrame(req, ofCorpus) {
  const guide = await guideOf(req);
  if (guide === null) return "";
  const { t } = await i18nOf(req);
  const { courses, course } = guide;
  const hidden = course.curriculum ? "" : " hidden";
  const material = escapeHtmlAttribute(t("app.guide.material"));
  const parts = ({ subject, className }) => `<b class="sl-guide-subject">${escapeHtmlAttribute(subject)}</b> <span class="sl-guide-class">${escapeHtmlAttribute(className.toUpperCase())}</span>`;
  const about = `class="sl-guide-head" data-course="${course.id}" data-script="${escapeHtmlAttribute(lessonGuide.script)}"`;
  // One course is a label. With several the row is the button of a listbox (`reader-course-switch`), which the page script works.
  const option = (each) =>
    `<li role="option" tabindex="-1" aria-selected="${each === course}" data-course="${each.id}"${each.family ? ` data-sl-course="${each.family}"` : ""}>${lucideIcon("Check", "inherit")}${parts(each)}</li>`;
  const row =
    courses.length < 2
      ? `<div ${about}>${parts(course)}</div>`
      : `<button type="button" ${about} aria-haspopup="listbox" aria-expanded="false" aria-controls="slGuideCourses" aria-label="${escapeHtmlAttribute(t("app.guide.course", { course: `${course.subject} ${course.className.toUpperCase()}` }))}">${parts(course)}${lucideIcon("ChevronDown", "inherit")}</button>
    <ul id="slGuideCourses" class="sl-guide-courses" role="listbox" tabindex="-1" aria-label="${escapeHtmlAttribute(t("app.guide.courses"))}" hidden>${courses.map(option).join("")}</ul>`;
  return `
    <nav class="sl-thumb sl-tabs" aria-label="${material}"${hidden}></nav>
    ${row}
    <div class="sl-guide-place"${ofCorpus ? "" : " hidden"}></div>
    <section id="slMaterial" class="sl-material" aria-label="${material}" aria-busy="true"></section>`;
}

async function getSideBar(req, ofCorpus) {
  const { t } = await i18nOf(req);
  const { tree, index } = await getDirectoryListing(req);
  return `
    ${index}
    <div class="sl-sidebar-resize" role="separator" tabindex="0" aria-label="${escapeHtmlAttribute(t("app.sidebar.resize"))}" aria-orientation="vertical" aria-valuemin="250" aria-valuemax="360" aria-valuenow="360"></div>
    <!-- The search field, beside the tree rather than above the content,
         because it answers the same question the tree does: where is this.
         The two numbers are read by the field's script instead of being
         written down a second time in obsidian-page.js - the minimum length
         the route enforces and the interval the field waits are one decision
         each, taken in obsidian.js and carried here.

         The field is a combobox over the list below it: the arrow keys move a
         selection through the results and an expanded result's headings while
         the focus stays here, so aria-activedescendant is what names the node
         the reader is on - obsidian-page.js writes it from the same place it
         writes the mark.

         autocomplete="off" is load-bearing, not tidiness. Arrow-down in a text
         input is also the key that opens the browser's own list of values this
         field has held before, and on a machine several readers share that list
         is other readers' queries. Arrow-down has to enter the result list and
         nothing else. -->
    <label for="searchField" class="sidebar-title sidebar-title-search"><b>${t("app.sidebar.search")}</b></label>
    <div class="sidebar-search">
      <input
        id="searchField"
        class="sl-search-input nav-font"
        type="search"
        placeholder="${escapeHtmlAttribute(t("app.sidebar.searchPlaceholder"))}"
        title="${escapeHtmlAttribute(t("app.sidebar.searchHint", { count: minimumQueryLength }))}"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        role="combobox"
        aria-controls="searchResults"
        aria-expanded="false"
        aria-autocomplete="list"
        data-minimum-length="${minimumQueryLength}"
        data-debounce-ms="${searchDebounceMs}"
        oninput="onSearchInput()">
    </div>
    <!-- In the tree's place while a query stands in the field; the tree keeps
         its box, and with it what is open and how far it is scrolled. -->
    <div id="searchResults" class="sidebar-menu sl-search-results" role="listbox" aria-label="${escapeHtmlAttribute(t("app.sidebar.searchResults"))}"
        data-text-show-headings="${escapeHtmlAttribute(t("app.sidebar.showHeadings"))}"
        data-text-untitled="${escapeHtmlAttribute(t("app.sidebar.untitled"))}"></div>
    ${await getGuideFrame(req, ofCorpus)}
    <button type="button" class="sidebar-title sidebar-title-dirlist" aria-expanded="false" aria-controls="sidebar-dirlist" onclick="toggleDirList('sidebar-dirlist')"><b>${t("app.sidebar.site")}</b><span class="sidebar-dirlist-chevron">${lucideIcon(
      "ChevronRight",
      null,
      "18px"
    )}</span></button>
    <!-- The tree scrolls on its own (page-navigation). The button over the tree names the folder being read while its row is
         scrolled out; obsidian-page.js fills it. -->
    <div class="sl-tree-pane">
      <button type="button" class="sl-folder-line" hidden></button>
      <div class="sl-tree-scroll">
        <div id="sidebar-dirlist" class="sidebar-menu sidebar-dirlist" inert>
          ${tree}
        </div>
      </div>
    </div>
  `;
}

/**
 * The Content list of the page shown (`page-navigation`): its headings, in a
 * column of its own at the right of the text, or, where there is no room for
 * one, in a panel the top bar's Content button opens. Nothing for a page
 * without rendered headings.
 */
async function getContentPane(req) {
  if (!req.contentListing) return "";
  const { t } = await i18nOf(req);
  return `<nav id="sl-content-pane" class="sl-content-pane nav-font" aria-labelledby="sl-content-title">
            <div id="sl-content-title" class="sidebar-title sidebar-title-content"><b>${t("app.sidebar.content")}</b></div>
            <div class="sidebar-anchors">${getContentListing(req)}</div>
          </nav>`;
}

function getMermaidScriptEntry() {
  return `<script type="module">
  import mermaid from "/node_modules/mermaid/dist/mermaid.esm.min.mjs";
  import elkLayouts from "/node_modules/@mermaid-js/layout-elk/dist/mermaid-layout-elk.esm.min.mjs";

  mermaid.registerLayoutLoaders(elkLayouts);
  mermaid.initialize({
    startOnLoad: false,
    logLevel: 'debug'
  });

  function decodeEntities(str) {
    const txt = document.createElement('textarea');
    txt.innerHTML = str;
    return txt.value;
  }

  // If reveal is ready, or simply on DOMContentLoaded
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("pre.mermaid").forEach(async (el, i) => {
      const raw = el.textContent;
      const code = decodeEntities(raw);
      try {
        const { svg } = await mermaid.render("m" + i, code);
        el.innerHTML = svg;
      } catch (e) {
        console.error("Mermaid render failed", e);
      }
    });
  });
</script>`;
}

/**
 * Turns every PDF placeholder `getHtmlFor` emitted into an inline viewer above
 * its link. Included by the page view and the presentation, not by the printable
 * document, which keeps the link only. On load is enough: a hot reload is a full
 * reload. A placeholder is upgraded once, and only to a PDF under this origin's
 * `/md/`: the sanitizer keeps `data-*` of author-written HTML too, so `data-src`
 * is not trusted to be what the renderer wrote.
 */
function getPdfEmbedScript() {
  return `<script>
(function () {
  function upgradePdfEmbeds() {
    document.querySelectorAll(".sl-pdf").forEach(function (embed) {
      if (embed.querySelector("iframe")) return;
      let url;
      try {
        url = new URL(embed.dataset.src, location.href);
      } catch {
        return;
      }
      if (url.origin !== location.origin || !url.pathname.startsWith("/md/")) return;
      const link = embed.querySelector("a");
      const frame = document.createElement("iframe");
      frame.src = url.href;
      frame.title = link ? link.textContent : url.pathname.split("/").pop();
      frame.loading = "lazy";
      // Scrolling the PDF on a touch screen must not change the slide.
      frame.setAttribute("data-prevent-swipe", "");
      if (embed.dataset.width) frame.style.width = embed.dataset.width;
      if (embed.dataset.height && embed.dataset.height !== "auto") frame.style.height = embed.dataset.height;
      embed.insertBefore(frame, link);
      if (link) {
        link.target = "_blank";
        link.rel = "noopener";
      }
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", upgradePdfEmbeds);
  } else {
    upgradePdfEmbeds();
  }
})();
</script>`;
}

function getAutoReloadScript() {
  return `<script>
(function () {
  function normalizeToMdPath(raw) {
    try {
      // strip domain if present
      raw = raw.replace(/^https?:\\/\\/[^/]+/, "");
      // strip query + hash
      raw = raw.split("?")[0].split("#")[0];
      // strip leading slashes
      raw = raw.replace(/^\\/+/, "");
      // If already md/... keep it
      if (raw.startsWith("md/")) return raw;
      // If it's /md/... after stripping, also ok
      if (raw.startsWith("/md/")) return raw.slice(1);
      // If it's a .md at root or elsewhere, coerce to md/<filename>.md
      if (raw.endsWith(".md")) {
        const parts = raw.split("/");
        const fname = parts[parts.length - 1];
        return "md/" + fname;
      }
      return raw; // fallback (non-md pages)
    } catch {
      return "md/unknown.md";
    }
  }

  // Prefer Reveal's configured URL (if present), otherwise use pathname
  const revealUrl = (window.Reveal && typeof Reveal.getConfig === "function" && Reveal.getConfig()?.url) || null;
  const currentFile = normalizeToMdPath(revealUrl || location.pathname);

  const context = {
    type: window.Reveal ? 'reveal' : 'page',
    currentFile: decodeURIComponent(location.pathname.replace(/^\\/+/, ""))
  };

  const address = '/hot-reload?context=' + encodeURIComponent(JSON.stringify(context));

  // A page holds one stream at a time and gives it up when it is put aside. What
  // that is worth was measured: walking one tab through pages without this, the
  // server's client map grew by one per page and never shrank, because a page
  // navigated away from goes into the back/forward cache alive, connection and
  // all. The fifth page in a row then did not load at all — the browser allows
  // six connections per host, and the navigation queued behind the five streams
  // the earlier pages were still holding.
  //
  // pagehide and pageshow are the pair that covers that: a document entering the
  // cache is hidden rather than unloaded, and comes back through pageshow.
  //
  // The retry is a doubling backoff rather than a fixed three seconds, so an
  // application that is down does not collect one request per open page every
  // three seconds for as long as it stays down. It is reset by a connection that
  // opens, so a stream that drops once retries promptly.
  const firstRetryMs = 1000;
  const longestRetryMs = 60000;
  let retryMs = firstRetryMs;
  let retry = null;
  let es = null;

  function disconnect() {
    if (retry !== null) {
      clearTimeout(retry);
      retry = null;
    }
    if (es) {
      es.close();
      es = null;
    }
  }

  function connect() {
    disconnect();
    es = new EventSource(address);

    es.addEventListener('open', function() {
      retryMs = firstRetryMs;
    });

    es.addEventListener('reload', function(event) {
      try {
        const payload = JSON.parse(event.data || '{}');
        console.log('[SSE] Reload event:', payload);

        // A page on which a test is being written (wrapInPage's writing) is
        // not reloaded: a reload would put the writer behind "Continue in
        // full screen". Nothing is queued either - after the test it would
        // replace the result just shown; the next page opened is current.
        if (document.documentElement.classList.contains('sl-writing')) {
          console.log('[SSE] Skipping reload: a test is being written');
          return;
        }

        // Save position before reload
        if (window.Reveal && Reveal.getIndices) {
          const slideIndices = Reveal.getIndices();
          sessionStorage.setItem("revealSlide", JSON.stringify(slideIndices));
        } else {
          sessionStorage.setItem("scrollY", window.scrollY);
        }

        // A page event names no file: the server sends it only to the client
        // whose declared file was modified, so receiving it is the decision.
        if (payload.type === 'nav' && !window.Reveal) {
          location.reload();
        } else if (payload.type === 'page') {
          location.reload();
        } else {
          console.log('[SSE] Skipping reload: not affected', { type: payload.type });
        }
      } catch (err) {
        console.error('[SSE] Error parsing reload payload:', err);
      }
    });

    es.onerror = function(err) {
      console.warn('[SSE] Connection lost. Reconnecting in ' + retryMs + ' ms.', err);
      disconnect();
      retry = setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 2, longestRetryMs);
    };
  }

  // Leaving this page — for another one, or into the back/forward cache — gives
  // the stream up; coming back out of that cache opens a new one. Without the
  // second half a restored page would be listening to nothing.
  //
  // Only a restore reconnects. pageshow also fires on the first load, and a
  // stream refused before that moment has no es but a retry pending: a
  // reconnect there threw the backoff's first step away and tried again at
  // once, which is the extra attempt the backoff check saw on some runs.
  window.addEventListener("pagehide", disconnect);
  window.addEventListener("pageshow", function(event) {
    if (event.persisted) connect();
  });

  // Puts back what the page was looking at before a hot reload. Whether a page
  // is visible is not this script's business in any of the three views — that
  // belongs to init() in obsidian-page.js and to the deck's own script — but the
  // two have to happen together, so this is offered as a function the view's
  // owner calls rather than triggered from an event of its own.
  //
  // It is not on DOMContentLoaded because that event is not early: it waits for
  // the deferred Mermaid module and the graph it imports, and lands after the
  // preference request has answered and after Reveal reports ready. A restore
  // hung off it would be applied to a page that is already on screen, which is
  // the jump the hidden period exists to prevent.
  //
  // The caller reveals first and calls this immediately after, in the same task:
  // a hidden body has no scroll height and no slide geometry, so there would be
  // nothing to scroll or lay out, and nothing is painted between the two.
  //
  // It reports whether it put a position back. A page opened from a search wants
  // to scroll to the heading the result named, and a page that was hot-reloaded
  // wants the offset the reader had scrolled to; when both apply - a reload of a
  // page that was opened from a search - the reader has scrolled since, so the
  // saved position wins and the jump below stands down.
  window.safeLearnRestorePosition = function() {
    try {
      if (window.Reveal && Reveal.slide) {
        const savedSlide = sessionStorage.getItem("revealSlide");
        if (!savedSlide) return false;
        const idx = JSON.parse(savedSlide);
        Reveal.slide(idx.h || 0, idx.v || 0, (typeof idx.f === "number") ? idx.f : 0);
        Reveal.layout();
        sessionStorage.removeItem("revealSlide");
        return true;
      }
      const savedScroll = sessionStorage.getItem("scrollY");
      if (!savedScroll) return false;
      window.scrollTo(0, parseInt(savedScroll, 10));
      sessionStorage.removeItem("scrollY");
      return true;
    } catch (err) {
      // A saved position that cannot be read is not a reason to leave the page
      // hidden: the caller reveals whether this succeeds or not.
      console.warn('[SSE] Could not restore the saved position:', err);
      return false;
    }
  };

  /**
   * Scrolls to the heading a search result named, if this page was opened from
   * one.
   *
   * Offered beside safeLearnRestorePosition and for the same reason: a page view
   * is served with its body hidden, and a hidden body has no scroll height, so
   * anything that scrolls has to run after the reveal and in the same task as
   * it. Nothing is painted between the two, so the first frame the reader sees
   * is already at the heading. The view's owner calls this immediately after the
   * restore - see revealPage() in obsidian-page.js.
   *
   * A native #fragment cannot do this: the browser resolves a fragment during
   * load, while the body is still hidden, and would land at the top. Nor is a
   * heading's anchor the address a result needs: the anchor of a repeated
   * heading counts the equal headings before it that this session sees, and
   * the search counts the same way only by doing it itself. What a result
   * carries instead is the heading's text and
   * which occurrence of that text it is, counted over the content this session
   * is served. This counts the same way over the page in front of it.
   *
   * The fixed header's offset is applied here rather than repaired afterwards,
   * which is what the hashchange listener at the top of obsidian-page.js does
   * for hand-written hash links. That listener stays; this does not use it.
   *
   * A target that is not found is a silent no-op and the page stays at its top.
   * That is what makes a hand-written target useless for probing: a heading that
   * is absent and a heading that was filtered out of this session's copy look
   * exactly alike from here.
   */
  window.safeLearnJumpToHeading = function() {
    try {
      const asked = new URLSearchParams(window.location.search);
      const wanted = (asked.get("heading") || "").replace(/\\s+/g, " ").trim();
      if (!wanted) {
        // A link to a heading or block of another note ([[Note#Heading]],
        // [[Note#^id]], \`note-anchors\`) opens this page with a #fragment. The
        // browser resolved it while the body was still hidden and so stayed at
        // the top; it is resolved again here, now that there is a layout.
        // The id is decoded because an anchor keeps umlauts and the address
        // carries them percent-encoded.
        const fragment = window.location.hash.slice(1);
        if (!fragment) return;
        let id = fragment;
        try { id = decodeURIComponent(fragment); } catch { /* keep it as written */ }
        const target = document.getElementById(id);
        if (!target) return;
        window.scrollTo(0, target.getBoundingClientRect().top + window.scrollY - 50);
        return;
      }
      const occurrence = parseInt(asked.get("occurrence") || "1", 10);
      if (!Number.isFinite(occurrence) || occurrence < 1) return;

      let seen = 0;
      for (const anchor of document.querySelectorAll(".docanchor")) {
        if ((anchor.textContent || "").replace(/\\s+/g, " ").trim() !== wanted) continue;
        seen++;
        if (seen !== occurrence) continue;
        // 50 is the height of the fixed header, the same number the hashchange
        // listener subtracts after the browser has already scrolled.
        window.scrollTo(0, anchor.getBoundingClientRect().top + window.scrollY - 50);
        return;
      }
    } catch (err) {
      // A page that cannot be scrolled to a heading is still a page. Nothing
      // about which target was asked for is reported anywhere a reader can see.
      console.warn('[search] Could not scroll to the heading that was asked for:', err);
    }
  };

  connect();
})();
</script>`;
}

/**
 * `options.title` names a page that is not a corpus file - a module page under
 * /exam/ - in the top bar and the tab, where a corpus page shows its path.
 * `options.crumbs` are the pages that lead to it, each `{ label, href }`, the
 * outermost first; the top bar shows them between Home and the title.
 * `options.wide` lets the content use the whole width beside the sidebar
 * instead of the reading column, for the module's tables.
 * `options.sidebarFolded` opens the page with the sidebar folded away above
 * 1024px, as the burger folds it (`toggleSidebar`), so it is folded on first
 * paint; the burger brings it back. Nothing is stored: the next page opens as
 * it would.
 * `options.writing` marks a page on which a test is being written: `<html>`
 * carries `sl-writing` from the first byte, which hides the sidebar, the
 * burger, the top bar's buttons and the settings menu (css/exam.css) and makes
 * the hot-reload client skip its reloads. The core does not know why; the exam
 * module's client keeps the class in step afterwards.
 * `options.previewing` marks a page that opens into a teacher's preview of a
 * test: `<html>` carries `sl-previewing`, which hides the same chrome but does
 * not hold back hot reload, so a reload for a corpus change shows no flash of
 * the sidebar.
 */
export async function wrapInPage(html, startPage, req, options = {}) {
  const title = options.title ?? null;
  const properties = options.properties ?? null;
  const { lang, loc, t } = await i18nOf(req);
  const { header, footer } = fileHeaderAndFooter(properties);
  // A page with a title of its own is no corpus file: it has no place in the
  // corpus, and its content is not the reader's to dress (css/module-base.css).
  const place = title === null ? pagePlace(selectedPath(req)) : { topic: null, number: null };
  const look = await lookAttributes(req, place.topic);
  const guide = await guideOf(req);
  // The properties message sits inside #markdown-content, as the module's
  // dialogs do, so it follows the dark mode as that is switched. It is on the
  // footer's line, so the page view's text has the document view's lines.
  // The document language is the interface's (design.md, D7); the format
  // rides along for the exam module's client, which reads both before it
  // draws anything.
  const pre = `
      <!DOCTYPE html>
      <html lang="${lang}" data-sl-locale="${loc}" ${look}${options.writing ? ' class="sl-writing"' : options.previewing ? ' class="sl-previewing"' : ""}>
      <head>
        <meta charset="UTF-8">
        <!-- Lay the page out at the device's own width rather than at an assumed
             desktop one and scaling the result down, which costs sharpness twice.
             No maximum-scale and no user-scalable=no: a reader keeps their zoom.
             wrapInReveal declares its own, scale pinning included, because Reveal
             computes a deck's scale against the viewport itself. -->
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          ${await getFontImports()}
        </style>
        <link rel="stylesheet" href="/css/main.css">
        <link rel="stylesheet" href="/node_modules/katex/dist/katex.min.css">
        <link rel="shortcut icon" href="/assets/favicon.ico" type="image/x-icon" />
        <title>${title !== null ? escapeHtmlAttribute(title) : req.file.name}</title>
      </head>
      <!-- Hidden from the first byte the browser renders, and inline for that
           reason: a hide expressed in a stylesheet would only hold once the
           stylesheet had loaded. What the period is for is the session's own
           font size, theme and dark mode — init() in obsidian-page.js applies
           them to the already-parsed document, and until /userattributes answers
           the page would be showing the defaults. init() ends the period, and it
           is the only thing that does; wrapAsDocument below serves the body the
           same way for the same reason. -->
      <body style="display: none;"${title === null ? "" : ' class="sl-module-page"'}>
        ${await getBurger(req)}
        <div id="topbar" class="nav-font">${await getTopBar(startPage, req, title, properties, options.crumbs, place.number)}</div>
        <div id="wrapper"${options.sidebarFolded ? ' class="sl-sidebar-folded"' : ""}>
          <div id="sidebar" class="nav-font"${guide === null ? "" : ` data-view="${guide.view}" data-material="${guide.open ? "open" : "closed"}"`} role="complementary" aria-label="${escapeHtmlAttribute(t("app.sidebar.navigation"))}">${await getSideBar(req, title === null)}</div>
          <div class="sl-scrim"></div>
          <div id="markdown-content"${options.wide ? ` class="sl-wide${options.margins ? " sl-margins" : ""}"` : ""}>
          ${title === null && guide !== null ? guideLine : ""}${header}${pageHead(place)}
    `;
  const post = `
          ${footer}${title === null ? await getPager(req) : ""}${propertiesDialog(properties, t)}
          </div>
          ${await getContentPane(req)}
          <div id="topdown-menu" class="nav-font" role="dialog" aria-labelledby="sl-menu-title">
            ${await getTopdownMenu(req)}
          </div>
        </div>
        <script src="/obsidian-page.js"></script>
        ${getMermaidScriptEntry()}
        ${getAutoReloadScript()}
        ${getPdfEmbedScript()}
        <script lang="javascript">
        initFonts('${JSON.stringify(mainFontsArray)}', '${JSON.stringify(
    navFontsArray
  )}', '${JSON.stringify(typefaces)}', '${JSON.stringify(defaultTypefaces)}');
        init();
        </script>
        ${req.openNavTreeScript ?? ""}
        ${
          embedClientScript !== null && carriesEmbedPlaceholder(html)
            ? `<script type="module" src="${embedClientScript}"></script>`
            : ""
        }
      </body>
      </html>
    `;
  return pre + html + post;
}

/**
 * `options.properties` are the file's frontmatter properties; only `header`
 * and `footer` are shown, around the content, and no properties message.
 * `options.title` names a document that is no corpus file - the exam module's
 * printed handout - and is used instead of `req.file.name`.
 */
export async function wrapAsDocument(html, req, options = {}) {
  const { lang, loc } = await i18nOf(req);
  const title = options.title !== undefined ? escapeHtmlAttribute(options.title) : req.file.name;
  const { header, footer } = fileHeaderAndFooter(options.properties ?? null);
  const ofModule = options.title !== undefined;
  const look = await lookAttributes(req, ofModule ? null : pagePlace(selectedPath(req)).topic);
  const pre = `
      <!DOCTYPE html>
      <html lang="${lang}" data-sl-locale="${loc}" ${look}>
      <head>
        <meta charset="UTF-8">
        <!-- The same declaration, for the reason wrapInPage states. -->
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>
          ${await getFontImports()}
        </style>
        <link rel="stylesheet" href="/css/main.css">
        <link rel="stylesheet" href="/node_modules/katex/dist/katex.min.css">
        <link rel="shortcut icon" href="/assets/favicon.ico" type="image/x-icon" />
        <title>${title}</title>
      </head>
      <body style="display: none;"${ofModule ? ' class="sl-module-page"' : ""}>
        <div id="wrapper">
          <div id="markdown-content">
          ${header}
    `;
  const post = `
          ${footer}
          </div>
        </div>
        <script src="/obsidian-page.js"></script>
        ${getMermaidScriptEntry()}
        ${getAutoReloadScript()}
        <script lang="javascript">
        initFonts('${JSON.stringify(mainFontsArray)}', '${JSON.stringify(
    navFontsArray
  )}', '${JSON.stringify(typefaces)}', '${JSON.stringify(defaultTypefaces)}');
        init();
        </script>
      </body>
      </html>
    `;
  return pre + html + post;
}

/**
 * Every slide of a deck fits the screen (presentation-view, "Every slide fits
 * the screen"). Reveal sizes a deck to the window and never scales a slide by
 * its content, so a slide taller or wider than the deck runs off the screen.
 * This script measures the current slide - its natural size, every fragment
 * counted, since a fragment only changes its opacity and takes up its room
 * from the start - and only when that is larger than the deck's slide size by
 * more than a rounding error does it shrink the slide, its proportions kept,
 * until it fits. A slide that fits gets nothing: no style and no class, so it
 * looks exactly as it did before this rule.
 *
 * It shrinks with the CSS `scale` property and not `transform` or `zoom`:
 * `scale` composes with the transforms Reveal's transitions set on a slide, and
 * unlike `zoom` it scales a percentage size (an image at `max-width: 50%`)
 * along with everything else. Reveal centers a slide by its layout height and
 * puts one taller than the deck at the top, so the slide is scaled from its top
 * centre. A slide wider than the deck is scaled until its right edge is back
 * inside, which keeps it centred.
 *
 * It reruns when Reveal is ready, on every slide change and every resize, when
 * an image or a font of the deck loads, and when the current slide changes its
 * size for any other reason (a diagram drawn late). The print view lays every
 * slide on a page of its own, so there it fits all of them once the pages are
 * laid out.
 */
const deckFitScript = `
    <script>
      (function () {
        // A slide is shrunk only when it is larger than the deck by more than
        // this, so a rounding difference never touches a slide that fits.
        var tolerance = 2;

        function clearFit(slide) {
          if (!slide.hasAttribute("data-sl-fit")) return;
          slide.style.removeProperty("scale");
          slide.style.removeProperty("transform-origin");
          slide.removeAttribute("data-sl-fit");
        }

        function fit(slide, width, height) {
          if (!slide || !width || !height) return;
          // Its natural size, which a scale leaves alone: scrollWidth and
          // scrollHeight are layout sizes, before any transform.
          var naturalWidth = slide.scrollWidth;
          var naturalHeight = slide.scrollHeight;
          if (naturalWidth === 0 && naturalHeight === 0) return;
          var factor = 1;
          if (naturalHeight > height + tolerance) factor = Math.min(factor, height / naturalHeight);
          // Scaled from its horizontal centre, a slide whose content reaches
          // naturalWidth ends at width / 2 + factor * (naturalWidth - width / 2).
          if (naturalWidth > width + tolerance) factor = Math.min(factor, width / 2 / (naturalWidth - width / 2));
          if (factor >= 1) {
            clearFit(slide);
            return;
          }
          slide.setAttribute("data-sl-fit", "");
          slide.style.setProperty("transform-origin", "50% 0");
          slide.style.setProperty("scale", String(factor));
        }

        function fitCurrent() {
          var slide = Reveal.getCurrentSlide();
          var size = Reveal.getComputedSlideSize();
          fit(slide, size.width, size.height);
          watch(slide);
        }

        // In the print view every slide is on a page of its own, as wide as
        // the slide and a margin taller, and the page is what it has to fit.
        // Until the pages are laid out there is nothing to measure against.
        function fitPrinted() {
          document.querySelectorAll(".reveal .pdf-page > section:not(.stack)").forEach(function (slide) {
            fit(slide, slide.offsetWidth, slide.parentElement.clientHeight);
          });
        }

        // The current slide's own size, which changes when an image or a
        // diagram arrives after the slide was first measured.
        var observed = null;
        var observer = window.ResizeObserver ? new ResizeObserver(function () { fitCurrent(); }) : null;
        function watch(slide) {
          if (!observer || observed === slide) return;
          if (observed) observer.unobserve(observed);
          observed = slide;
          if (slide) observer.observe(slide);
        }

        function refit() {
          if (Reveal.isPrintView && Reveal.isPrintView()) fitPrinted();
          else fitCurrent();
        }

        Reveal.on("ready", refit);
        Reveal.on("slidechanged", refit);
        Reveal.on("resize", refit);
        Reveal.on("pdf-ready", fitPrinted);
        window.addEventListener("resize", function () { if (Reveal.isReady()) refit(); });
        document.addEventListener("load", function (event) {
          if (event.target && event.target.tagName === "IMG" && Reveal.isReady()) refit();
        }, true);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (Reveal.isReady()) refit(); });
      })();
    </script>`;

/**
 * The deck's `header` and `footer` properties (`frontmatter-properties`, design
 * D6). Reveal has no header or footer of its own, so each is one overlay inside
 * `.reveal` and outside `.slides`, which Reveal's scaling leaves at the edges
 * of the viewport - and so on every slide. The print view lays each slide on a
 * page of its own, where one overlay would be on one page only, so there they
 * are cloned onto every page once the pages are laid out.
 */
function deckHeaderAndFooter(properties) {
  const header = scalarProperty(properties, "header");
  const footer = scalarProperty(properties, "footer");
  if (header === null && footer === null) return { overlays: "", script: "" };
  const overlays =
    (header === null ? "" : `<div class="sl-deck-header">${escapeHtmlAttribute(header)}</div>`) +
    (footer === null ? "" : `<div class="sl-deck-footer">${escapeHtmlAttribute(footer)}</div>`);
  const script = `
    <script>
      Reveal.on("pdf-ready", function () {
        var overlays = document.querySelectorAll(".reveal > .sl-deck-header, .reveal > .sl-deck-footer");
        document.querySelectorAll(".reveal .pdf-page").forEach(function (page) {
          overlays.forEach(function (overlay) { page.appendChild(overlay.cloneNode(true)); });
        });
      });
    </script>`;
  return { overlays, script };
}

/**
 * `options.title` names a deck that is no corpus file - the exam module's board
 * solution (`board-solution`) - in place of `req.file.name`.
 * `options.properties` are the file's frontmatter properties; only `header`
 * and `footer` are shown, on every slide, and no properties message.
 */
export async function wrapInReveal(reveal, req, options = {}) {
  const deck = deckHeaderAndFooter(options.properties ?? null);
  const pre = `
  <!DOCTYPE html>
  <html>
  
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  
    <title>${options.title !== undefined ? escapeHtmlAttribute(options.title) : req.file.name}</title>
  
    <!-- Reveal, from the version package.json declares and app.js serves out of
         node_modules. The theme is this project's derivation of the package's
         moon.css: the package's own imports Lato from Google, which a deck must
         not do. Printing needs no stylesheet of its own — reveal.css carries it. -->
    <link rel="stylesheet" href="/node_modules/reveal.js/dist/reset.css">
    <link rel="stylesheet" href="/node_modules/reveal.js/dist/reveal.css">
    <link rel="stylesheet" href="/css/reveal-theme-moon.css">
    <link rel="stylesheet" href="/css/highlights.css">
    <link rel="stylesheet" href="/node_modules/katex/dist/katex.min.css">

    <style>
      ${getFontImports()}
    </style>
    <!-- Last, and last on purpose: these are this deck's rules over the theme's. -->
    <link rel="stylesheet" href="/css/reveal.css">
    <link rel="shortcut icon" href="/assets/favicon.ico" type="image/x-icon" />

    ${getMermaidScriptEntry()}
    ${getAutoReloadScript()}
    ${getPdfEmbedScript()}
  </head>

  <!-- Hidden from the first byte, as in the two page views, and for the second
       of the two reasons that period exists: a deck restored to the slide it was
       on before a hot reload would otherwise be seen at slide one first. A deck
       loads no obsidian-page.js and has no preferences to wait for, so its owner
       is the script at the end of this body rather than init(). -->
  <body style="display: none;">
    <div class="reveal" width="100%" height="100%">
      <div class="slides" width="100%" height="100%" id="revealContent">
  `;
  const post = `
      </div>
      ${deck.overlays}
    </div>
    <!-- The engine and the one plugin this deck uses, both from the installed
         package. A plugin is a script loaded here and named in \`plugins\` below;
         there is no loader to bootstrap, which is what headjs used to do. -->
    <!-- Reveal's own "resize" event, which it dispatches on .reveal and lets
         bubble, ends at .reveal (test-page-and-live-view D12). Bubbling on, it
         reaches window, where Reveal's window-resize handler lays the deck out
         again and dispatches it again whenever the scale changed. While the body
         is still hidden the scale comes out NaN, which never equals itself, so
         the two called each other until the stack overflowed - on every deck.
         Listeners added with Reveal.on sit on .reveal itself and still hear it. -->
    <script>
      document.querySelector(".reveal").addEventListener("resize", function (event) {
        event.stopPropagation();
      });
    </script>
    <script src="/node_modules/reveal.js/dist/reveal.js"></script>
    <script src="/node_modules/reveal.js/plugin/notes/notes.js"></script>

    <script>
      /**
       * The deck's reveal owner — the counterpart to init() in the two page
       * views, which a deck does not load. What it waits for is Reveal reporting
       * ready: the point at which the deck has its slides and can be told which
       * one to show.
       *
       * The slide the deck was on before a hot reload is put back here, in the
       * same task and after the body is shown, for the reason the reload script
       * states: a hidden body measures zero in both directions, so neither the
       * slide geometry nor the scale would come out right. Nothing is painted
       * between the two, so the deck is first seen on the slide it was left on.
       *
       * The value written is the empty string, the same as in a page view and
       * for the same reason: the stylesheets decide, not this script.
       *
       * Called twice or more it does nothing the second time, and clearing the
       * bound below is part of showing the deck, so the two callers cannot both
       * reveal it and the bound cannot log after a deck that came up normally.
       */
      function showDeck() {
        if (deckShown) return;
        deckShown = true;
        clearTimeout(deckBound);
        deckBound = null;

        document.body.style.display = "";
        window.safeLearnRestorePosition?.();
        // Reveal scales a deck to its viewport, and it computed that scale while
        // the body still measured zero, so it has to be taken again.
        if (window.Reveal && Reveal.layout) Reveal.layout();
      }

      /**
       * The same bound the page views put on their wait, for the same reason and
       * in the same order of magnitude. A deck whose engine never reports ready
       * is broken either way — Reveal.initialize is called inline right below —
       * but a broken deck that shows its slides unscaled is still worth more
       * than a black screen.
       */
      const deckBoundMs = 5000;
      let deckShown = false;
      let deckBound = setTimeout(function () {
        console.warn(
          "[bootstrap] Showing this deck without waiting for Reveal: it did not " +
            "report ready within " + deckBoundMs + " ms."
        );
        showDeck();
      }, deckBoundMs);

      // More info about config & plugins:
      // - https://revealjs.com/config/
      // - https://revealjs.com/plugins/
      Reveal.initialize({
        // The speaker view, opened with "s": a second window showing the
        // current slide and the <aside class="notes"> of that slide, which the
        // audience's window does not display.
        plugins: [ RevealNotes ],

        // Display controls in the bottom right corner
        controls: true,
  
        // The "normal" size of the presentation, aspect ratio will
        // be preserved when the presentation is scaled to fit different
        // resolutions. Can be specified using percentage units.
        width: "90%",
        height: "90%",

        // Factor of the display size that should remain empty around
        // the content
        margin: 0.04,

        // Bounds for smallest/largest possible scale to apply to content
        minScale: 0.2,
        maxScale: 2.0,
  
        // Display a presentation progress bar
        progress: true,
  
        // Set default timing of 2 minutes per slide
        defaultTiming: 120,
  
        // Display the page number of the current slide
        slideNumber: true,
  
        // Push each slide change to the browser history
        history: false,
  
        // Enable keyboard shortcuts for navigation
        keyboard: true,
  
        // Enable the slide overview mode
        overview: true,
  
        // Vertical centering of slides
        center: true,
  
        // Enables touch navigation on devices with touch input
        touch: true,
  
        // Loop the presentation
        loop: false,
  
        // Change the presentation direction to be RTL
        rtl: false,
  
        // Randomizes the order of slides each time the presentation loads
        shuffle: false,
  
        // Turns fragments on and off globally
        fragments: true,
  
        // Flags if the presentation is running in an embedded mode,
        // i.e. contained within a limited portion of the screen
        embedded: false,
  
        // Flags if we should show a help overlay when the questionmark
        // key is pressed
        help: true,
  
        // Flags if speaker notes should be visible to all viewers
        showNotes: false,
  
        // Global override for autolaying embedded media (video/audio/iframe)
        // - null: Media will only autoplay if data-autoplay is present
        // - true: All media will autoplay, regardless of individual setting
        // - false: No media will autoplay, regardless of individual setting
        autoPlayMedia: null,
  
        // Number of milliseconds between automatically proceeding to the
        // next slide, disabled when set to 0, this value can be overwritten
        // by using a data-autoslide attribute on your slides
        autoSlide: 0,
  
        // Stop auto-sliding after user input
        autoSlideStoppable: true,

        // Enable slide navigation via mouse wheel
        mouseWheel: true,

        // Opens links in an iframe preview overlay
        previewLinks: true,
  
        // Transition style
        transition: 'convex', // none/fade/slide/convex/concave/zoom
  
        // Transition speed
        transitionSpeed: 'default', // default/fast/slow
  
        // Transition style for full page slide backgrounds
        backgroundTransition: 'fade', // none/fade/slide/convex/concave/zoom
  
        // Number of slides away from the current that are visible
        viewDistance: 3,

        // The display mode that will be used to show slides
        display: 'block'
      }).then(showDeck);
      Reveal.configure({
        // PDF Configurations
        pdfMaxPagesPerSlide: 1
      });
    </script>
    ${deckFitScript}
    ${deck.script}
  </body>
  
  </html>
    `;
  return pre + reveal + post;
}
