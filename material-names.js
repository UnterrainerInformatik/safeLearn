/**
 * How safeLearn reads the name of a page and of a folder (`material-names`):
 * a page's file name is `(position) name (KIND).md`, a folder's name
 * `(position) name`. Position and kind are optional. Written for authors in
 * `docs-material-names.md`.
 *
 * The scan's sort and the navigation tree both read names through this module,
 * so they cannot disagree. Nothing here knows about the corpus or a request.
 */

/** One to three digits in parentheses and a space, at the very start. */
const positionPattern = /^\((\d{1,3})\) /;

/** A space and two to six capital letters in parentheses, at the very end. */
const kindPattern = / \(([A-Z]{2,6})\)$/;

/** The kinds with a rank of their own; every other kind follows by alphabet. */
const rankedKinds = Object.freeze(["PRES", "TECH", "EXE"]);

/** The kind a page without one counts as, beside siblings that have one. */
const defaultKind = rankedKinds[0];

/**
 * `{ position, positionText, name, kind }` of `text`. `position` is a number,
 * `positionText` its digits as written; both are null without a position, and
 * `kind` is null without a kind. A text that would leave no name is read as a
 * name only.
 */
function readName(text, withKind) {
  const position = positionPattern.exec(text);
  const afterPosition = position ? text.slice(position[0].length) : text;
  const kind = withKind ? kindPattern.exec(afterPosition) : null;
  const name = kind ? afterPosition.slice(0, kind.index) : afterPosition;
  // "(01)" and "(PRES)" lack the space their pattern asks for, so they stay
  // whole. What is left to catch is "(01) (PRES)", a position and a kind only.
  if (name.trim() === "" || (withKind && position && /^\([A-Z]{2,6}\)$/.test(name))) {
    return { position: null, positionText: null, name: text, kind: null };
  }
  return {
    position: position ? Number(position[1]) : null,
    positionText: position ? position[1] : null,
    name,
    kind: kind ? kind[1] : null,
  };
}

/** A page's file name, with or without its `.md`, as position, name and kind. */
export function parsePageName(fileName) {
  return readName(fileName.replace(/\.md$/, ""), true);
}

/** A folder's name as position and name; a folder has no kind. */
export function parseFolderName(folderName) {
  return readName(folderName, false);
}

/** Orders kinds: PRES, TECH, EXE, then the others by alphabet. */
export function compareKinds(a, b) {
  const rank = (kind) => (rankedKinds.includes(kind) ? rankedKinds.indexOf(kind) : rankedKinds.length);
  return rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0);
}

/**
 * Orders two entries of one folder: those with a position first, by its
 * number, then by what is written behind it. That text is compared as the tree
 * always compared whole names, so without positions nothing moves.
 */
function compareEntries(a, b, parse) {
  const [left, right] = [parse(a).position, parse(b).position];
  if ((left === null) !== (right === null)) return left === null ? 1 : -1;
  if (left !== right) return left - right;
  const rest = (text, position) => (position === null ? text : text.replace(positionPattern, ""));
  return rest(a, left).localeCompare(rest(b, right), undefined, { sensitivity: "base" });
}

export function compareFolderNames(a, b) {
  return compareEntries(a, b, parseFolderName);
}

export function comparePageNames(a, b) {
  return compareEntries(a, b, parsePageName);
}

/**
 * Orders two files of the corpus, each `{ folderArray, fileName }`, as the
 * navigation tree lists them: folder by folder, a folder's subfolders before
 * its own pages.
 */
export function compareCorpusFiles(a, b) {
  for (let i = 0; i < Math.min(a.folderArray.length, b.folderArray.length); i++) {
    const order = compareFolderNames(a.folderArray[i], b.folderArray[i]);
    if (order !== 0) return order;
  }
  return b.folderArray.length - a.folderArray.length || comparePageNames(a.fileName, b.fileName);
}

/**
 * The pages of one folder as units, in the order the pages first name them.
 * Pages of equal position and equal name are one unit:
 * `{ positionText, name, pages: [{ page, kind }] }`, its pages in the order of
 * kinds, the first being its main page. `pages` holds objects with a
 * `fileName`, which come back as `page`.
 *
 * A page without a kind stands in for the PRES page where the others have
 * kinds and none is PRES. Otherwise it is a unit of its own, with `kind` null,
 * directly after the unit it shares its name with.
 */
export function groupUnits(pages) {
  const groups = new Map();
  for (const page of pages) {
    const parsed = parsePageName(page.fileName);
    const key = JSON.stringify([parsed.position, parsed.name]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ page, ...parsed });
  }
  const units = [];
  for (const members of groups.values()) {
    const withKind = members.filter((member) => member.kind !== null);
    const alone = members.filter((member) => member.kind === null);
    if (withKind.length > 0) {
      if (alone.length > 0 && !withKind.some((member) => member.kind === defaultKind)) {
        withKind.push({ ...alone.shift(), kind: defaultKind });
      }
      withKind.sort((a, b) => compareKinds(a.kind, b.kind));
      units.push(unitOf(withKind));
    }
    for (const member of alone) units.push(unitOf([member]));
  }
  return units;
}

function unitOf(members) {
  const [{ positionText, name }] = members;
  return { positionText, name, pages: members.map(({ page, kind }) => ({ page, kind })) };
}
