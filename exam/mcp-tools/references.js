/**
 * The tool that repairs a stored handout path (`corpus-references`,
 * `mcp-tools`), over the service the References page's button calls. Finding
 * the paths is `check_references`, which the corpus tools offer.
 */

import { z } from "zod";

import { classScope } from "../gate.js";
import { correctHandout } from "../references.js";
import { writes } from "./shared.js";

export function referenceTools(db, { tool }) {
  return [
    tool({
      name: "correct_handout_path",
      title: "Correct a stored handout path",
      description:
        "Stores the page `to` in place of a stored path that names no page any more, after its file was moved: the button " +
        "\"Use this page\" of /admin/references. Take `kind`, `id`, `part` and `from` (its `path`) from an entry of check_references' " +
        "`handouts`, and `to` from that entry's `candidates`; show the teacher both paths first. Works in every state of a test, " +
        "also after its sitting, and changes nothing else. Refused when the path resolves again, the page is gone, its file name " +
        "differs, or the school year is closed. A renamed file has no candidates: choose its handout anew with update_test, " +
        "set_project_handouts or update_column; for a curriculum, its lesson plan, a course's lesson log or its info page " +
        "set_curriculum, set_lesson_plan, set_lesson_log or update_course.",
      inputSchema: {
        kind: z
          .enum(["test", "project", "homework", "curriculum", "plan", "course-info"])
          .describe("What the path belongs to. For curriculum and plan (a course's lesson log) every item or entry of that curriculum or lesson log holding `from` is corrected at once."),
        id: z.number().int().positive().describe("The entry's `id`."),
        part: z
          .union([z.string(), z.number().int()])
          .nullable()
          .optional()
          .describe("The entry's `part` as given: the group of a test, the handout's id of a project, null otherwise."),
        from: z.string().describe("The stored path that names no page, the entry's `path`."),
        to: z.string().describe("The page to store, one of the entry's `candidates`."),
      },
      annotations: writes,
      handler: async (args, req) => correctHandout(db, await classScope(db, req), args),
    }),
  ];
}
