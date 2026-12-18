/**
 * The corpus tools (`mcp-tools`): list, read and search the Markdown files the
 * caller may see. They only read. The server never writes the `md/` corpus -
 * there is no tool that creates, changes, moves or deletes a file - and the
 * client writes corrections into the teacher's local copy (design D5).
 *
 * Every answer is decided by the code the pages use: the navigation tree's
 * visibility rule for the list, the embed's reading of a note for a file, the
 * search route's `searchCorpus` for a query.
 */

import { z } from "zod";

import { listVisibleFiles, minimumQueryLength, normalizeCorpusPath, readCorpusFileForSession, searchCorpus, unresolvedWikiLinks } from "../../obsidian.js";
import { ToolRefusal } from "./errors.js";

const readOnly = Object.freeze({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });

/** A path relative to `md/`, as the caller wrote it, or null if it leaves the corpus. */
function corpusPathOf(raw) {
  let candidate = String(raw ?? "").trim().replaceAll("\\", "/");
  while (candidate.startsWith("/")) candidate = candidate.slice(1);
  if (candidate.startsWith("md/")) candidate = candidate.slice(3);
  try {
    return normalizeCorpusPath(candidate);
  } catch {
    return null;
  }
}

/**
 * `unresolvedHandouts` is the exam module's list for a request of the stored
 * handout paths that name no page, null while the module is off.
 */
export function corpusTools({ unresolvedHandouts = null } = {}) {
  return [
    {
      name: "list_files",
      title: "List corpus files",
      description:
        "Lists the Markdown files of the instance's corpus that you, as the signed-in teacher, may see, as paths relative to md/. " +
        "Optionally only those under `folder` (a path prefix relative to md/).",
      inputSchema: { folder: z.string().optional().describe("Only files under this folder, relative to md/ (e.g. `POS/3. Klasse`).") },
      annotations: readOnly,
      async handler({ folder }, { req }) {
        const files = await listVisibleFiles(req());
        const prefix = folder ? String(folder).trim().replace(/^\/+|\/+$/g, "") : "";
        const selected = prefix ? files.filter((file) => file.path === prefix || file.path.startsWith(`${prefix}/`)) : files;
        return { files: selected.map((file) => file.path) };
      },
    },
    {
      name: "read_file",
      title: "Read a corpus file",
      description:
        "Returns a corpus file's Markdown source as you may see it: frontmatter properties, then the text with the blocks you may not " +
        "see and all %% comments removed. `variant` chooses which variant of a question block is shown, as the exam-variant switch " +
        "in the browser does: `practice` (default) or `exam`. The server never writes the corpus: write any correction into the " +
        "teacher's local copy of the file (ask the teacher once where that folder is).",
      inputSchema: {
        path: z.string().describe("The file's path relative to md/, as list_files names it."),
        variant: z.enum(["practice", "exam"]).optional().describe("Which variant of a question to show; `practice` if omitted."),
      },
      annotations: readOnly,
      async handler({ path, variant }, { req }) {
        const corpusPath = corpusPathOf(path);
        const file = corpusPath === null ? null : await readCorpusFileForSession(req({ ve: variant === "exam" ? 1 : 0 }), corpusPath);
        if (!file) throw new ToolRefusal(404, `There is no file "${path}" you may read.`);
        return file;
      },
    },
    {
      name: "search_corpus",
      title: "Search the corpus",
      description: `Searches the corpus with the instance's search, over the files and the passages you may see. The query needs at least ${minimumQueryLength} characters.`,
      inputSchema: { query: z.string().describe("The words to search for.") },
      annotations: readOnly,
      async handler({ query }, { req }) {
        const text = String(query ?? "").trim();
        if (text.length < minimumQueryLength) {
          throw new ToolRefusal(400, `A search needs at least ${minimumQueryLength} characters.`, [{ field: "query", message: "too short" }]);
        }
        return searchCorpus(req(), text);
      },
    },
    {
      name: "check_references",
      title: "Check references",
      description:
        "Lists what points at nothing as of the last scan, as the page /admin/references shows it. Call it after you added, renamed " +
        "or moved files, once the instance has picked them up. `ambiguous`: wiki links and embeds whose file name exists in several " +
        "folders without saying which, with the `page` they stand on and the `candidates` - write the full path in the teacher's " +
        "local copy. `dead`: links to a name no page or attachment has, with `suggestions`: the pages whose name or title reads most like it, " +
        "likeliest first. They are guesses from words only and may all be wrong - read the sentence around the link and, if in doubt, " +
        "the pages, and show the teacher old -> new before you write. `handouts` (with the exam module): stored handout paths of " +
        "tests, projects and homework, and the pages of curricula, lesson plans (`count` entries per course) and courses' info pages " +
        "that name no page, with `candidates` of the same file name; after the teacher agreed, correct one with correct_handout_path. The skill " +
        "maintain-material says how to repair links, rename files and take over finished material.",
      inputSchema: {},
      annotations: readOnly,
      async handler(args, { req }) {
        const links = unresolvedWikiLinks();
        return unresolvedHandouts ? { ...links, handouts: await unresolvedHandouts(req()) } : links;
      },
    },
  ];
}
