/**
 * A scan of a corpus that changes while it runs (`corpus-index`).
 *
 * Unit-level: a fixture corpus in a temporary directory, scanned with
 * `scanFiles`. The races are not timed but staged: the call of `fs` the scan is
 * about to make is mocked, and the file or folder is removed from inside it.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, mock, test } from "node:test";

import {
  filesMap,
  isUnfinishedUpload,
  mdFilesDir,
  mdFilesDirStructure,
  mdFilesMap,
  scanFiles,
  unreferencedAttachments,
  unresolvedWikiLinks,
} from "../obsidian.js";

let corpus;
let logged;

/** Writes `content` to `relative`; `mtime` (seconds) makes a change one the scan sees. */
function write(relative, content = "text", mtime = null) {
  const target = path.join(corpus, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
  if (mtime !== null) fs.utimesSync(target, mtime, mtime);
}

function remove(relative) {
  fs.rmSync(path.join(corpus, relative), { recursive: true });
}

const scan = () => scanFiles("md/", corpus);
const listed = () => Object.keys(mdFilesDirStructure).sort();
const diff = ({ added = [], removed = [], modified = [] }) => ({ added, removed, modified });

/** Runs `before(path)` ahead of each call of `target[method]` on a path in the corpus. */
function intercept(target, method, before) {
  const original = target[method];
  return mock.method(target, method, function (file, ...rest) {
    before(path.relative(corpus, String(file)).replace(/\\/g, "/"));
    return original.call(this, file, ...rest);
  });
}

/** Deletes `relative` at the moment the scan opens it. */
function vanishOnRead(relative) {
  return intercept(fs.promises, "readFile", (file) => {
    if (file === relative) remove(relative);
  });
}

function assertAbsent(relative) {
  assert.ok(!listed().includes(relative), `${relative} is not listed`);
  assert.ok(!(relative in mdFilesDir), `${relative} is not in the file map`);
  assert.ok(!Object.values(mdFilesMap).flat().includes(relative), `${relative} is no link target`);
}

beforeEach(async () => {
  logged = [];
  for (const method of ["log", "error", "warn"]) {
    mock.method(console, method, (...args) => logged.push(args.map(String).join(" ")));
  }
  corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-scan-"));
  write("keep.md", "![[kept.png]]", 1000);
  write("known.md", "known", 1000);
  write("folder/inside.md", "inside", 1000);
  write("kept.png");
  await scan();
  assert.deepEqual(listed(), ["folder/inside.md", "keep.md", "known.md"]);
  logged.length = 0;
});

afterEach(() => {
  mock.restoreAll();
  fs.rmSync(corpus, { recursive: true, force: true });
});

test("a new file that disappears before it is read is left out, and the rest is indexed", async () => {
  write("new.md", "new");
  write("other.md", "other");
  vanishOnRead("new.md");

  assert.deepEqual(await scan(), diff({ added: ["md/other.md"] }));
  assertAbsent("new.md");
  assert.deepEqual(listed(), ["folder/inside.md", "keep.md", "known.md", "other.md"]);
  const lines = logged.filter((line) => line.includes("new.md"));
  assert.equal(lines.length, 1, "the log names it once");
  assert.ok(!lines[0].includes("ENOENT"), "as one plain line");
});

test("a known file that changed and disappears is removed, not modified", async () => {
  write("known.md", "changed", 2000);
  vanishOnRead("known.md");

  assert.deepEqual(await scan(), diff({ removed: ["md/known.md"] }));
  assertAbsent("known.md");
  assert.deepEqual(await scan(), diff({}), "the next scan does not report it again");
});

test("a file sharing its name with one that disappears stays a link target", async () => {
  write("folder/known.md", "the other one");
  write("known.md", "changed", 2000);
  vanishOnRead("known.md");

  await scan();
  assert.deepEqual(mdFilesMap.known, ["folder/known.md"]);
});

test("a file left out is added by the next scan that can read it", async () => {
  write("known.md", "changed", 2000);
  const reading = vanishOnRead("known.md");
  await scan();
  reading.mock.restore();

  write("known.md", "changed", 2000);
  assert.deepEqual(await scan(), diff({ added: ["md/known.md"] }));
  assert.ok(listed().includes("known.md"));
  assert.deepEqual(mdFilesMap.known, ["known.md"]);
});

test("a file that exists but cannot be read is left out and logged with the reason", async () => {
  write("locked.md", "locked");
  intercept(fs.promises, "readFile", (file) => {
    if (file === "locked.md") throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
  });

  assert.deepEqual(await scan(), diff({}));
  assertAbsent("locked.md");
  assert.deepEqual(listed(), ["folder/inside.md", "keep.md", "known.md"]);
  assert.ok(logged.some((line) => line.includes("locked.md") && line.includes("EACCES")));
});

test("a folder that disappears before its entry is looked at is left out", async () => {
  let gone = false;
  intercept(fs, "statSync", (file) => {
    if (file !== "folder" || gone) return;
    gone = true;
    remove("folder");
  });

  assert.deepEqual(await scan(), diff({ removed: ["md/folder/inside.md"] }));
  assert.deepEqual(listed(), ["keep.md", "known.md"]);
  assertAbsent("folder/inside.md");
  assert.ok(logged.some((line) => line.includes("[Scan]") && line.includes("folder")));
});

test("a folder that disappears before it is listed is left out", async () => {
  let gone = false;
  intercept(fs, "readdirSync", (file) => {
    if (file !== "folder" || gone) return;
    gone = true;
    remove("folder");
  });

  assert.deepEqual(await scan(), diff({ removed: ["md/folder/inside.md"] }));
  assert.deepEqual(listed(), ["keep.md", "known.md"]);
});

test("a folder that disappears between the two walks is left out", async () => {
  let listings = 0;
  intercept(fs, "readdirSync", (file) => {
    if (file === "folder" && ++listings === 2) remove("folder");
  });

  assert.deepEqual(await scan(), diff({ removed: ["md/folder/inside.md"] }));
  assert.deepEqual(listed(), ["keep.md", "known.md"]);
  assertAbsent("folder/inside.md");
});

test("a file left out by an overtaken scan stays in the maps of the newer one", async () => {
  write("new.md", "new");
  let overtaken = false;
  const original = fs.promises.readFile;
  mock.method(fs.promises, "readFile", async function (file, ...rest) {
    if (!overtaken && String(file).endsWith("new.md")) {
      overtaken = true;
      await scan();
      throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    }
    return original.call(this, file, ...rest);
  });

  await scan();
  assert.deepEqual(mdFilesMap.new, ["new.md"]);
});

test("a root that cannot be listed rejects and leaves the last index in place", async () => {
  const before = listed();
  const away = `${corpus}-away`;
  fs.renameSync(corpus, away);
  try {
    await assert.rejects(scan(), { code: "ENOENT" });
    assert.deepEqual(listed(), before);
    assert.deepEqual(mdFilesMap.keep, ["keep.md"]);
  } finally {
    fs.renameSync(away, corpus);
  }
  assert.deepEqual(await scan(), diff({}), "nor does it count as a scan that saw nothing");
});

test("an unfinished upload is neither indexed nor reported, an ordinary .part file is", async () => {
  write("notes.md.ocTransferId123456.part");
  write("folder/image.png.ocTransferId7.part");
  write("archive.part");

  assert.deepEqual(await scan(), diff({}));
  assert.deepEqual(filesMap["archive.part"], ["archive.part"]);
  assert.deepEqual(Object.keys(filesMap).sort(), ["archive.part", "kept.png"]);
  assert.deepEqual(unreferencedAttachments().paths, ["archive.part"]);
});

test("only Nextcloud's pattern at the end of the name is an unfinished upload", () => {
  assert.equal(isUnfinishedUpload("md/a/notes.md.ocTransferId123456.part"), true);
  for (const name of ["archive.part", "notes.md", "a.ocTransferId.part", "a.ocTransferId12.part.md"]) {
    assert.equal(isUnfinishedUpload(name), false, name);
  }
});

// ---- wiki links that resolve to nothing (`corpus-references`) ----

test("a short link to a name in two folders is ambiguous, one with the path is not, and code is no link", async () => {
  write("JPA/(01) Basics (PRES).md");
  write("plan.md", "[[(01) Basics (PRES)]]");
  await scan();
  assert.deepEqual(unresolvedWikiLinks().ambiguous, [], "one page of that name is meant by the link");

  write("Docker/(01) Basics (PRES).md");
  write(
    "links.md",
    [
      "[[(01) Basics (PRES)|basics]]",
      "[[JPA/(01) Basics (PRES)]]",
      "[[JPA/(01) Basics (PRES)#Part|part]]",
      "![[(01) Basics (PRES)]]",
      "`[[(01) Basics (PRES)]]`",
      "```\n[[(01) Basics (PRES)]]\n```",
      "%% [[(01) Basics (PRES)]] %%",
      "[[#Here]]",
      "@@@ teacher\n[[Deleted Deck#Part]]\n@@@",
      "[[kept.png]] ![[kept.png|100]] ![[missing.png]]",
    ].join("\n\n")
  );
  await scan();
  const candidates = ["Docker/(01) Basics (PRES).md", "JPA/(01) Basics (PRES).md"];
  const { scannedAt, ambiguous, dead } = unresolvedWikiLinks();
  assert.ok(scannedAt instanceof Date);
  assert.deepEqual(ambiguous, [
    { page: "links.md", link: "[[(01) Basics (PRES)|basics]]", candidates },
    { page: "links.md", link: "![[(01) Basics (PRES)]]", candidates },
    { page: "plan.md", link: "[[(01) Basics (PRES)]]", candidates },
  ]);
  assert.deepEqual(dead, [
    { page: "links.md", link: "[[Deleted Deck#Part]]", suggestions: [] },
    { page: "links.md", link: "![[missing.png]]", suggestions: [] },
  ]);
});

test("a dead link names the page whose title still reads like it, also after a rescan", async () => {
  write("Java (01) Foundations (PRES).md", "```\n# not a title\n```\n# The Java Beginnings\n");
  write("links.md", "[[Java Beginnings]]");
  await scan();
  await scan();
  assert.deepEqual(unresolvedWikiLinks().dead, [{ page: "links.md", link: "[[Java Beginnings]]", suggestions: ["Java (01) Foundations (PRES).md"] }]);
});

test("a rescan of an unchanged corpus reads no file again and keeps its links", async () => {
  write("links.md", "[[Nowhere]]");
  await scan();
  const reading = intercept(fs.promises, "readFile", () => {});
  await scan();
  assert.equal(reading.mock.callCount(), 0);
  assert.deepEqual(unresolvedWikiLinks().dead, [{ page: "links.md", link: "[[Nowhere]]", suggestions: [] }]);
});
