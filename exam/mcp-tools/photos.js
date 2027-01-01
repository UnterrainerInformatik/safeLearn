/**
 * The tools of the photo import over MCP (`mcp-photo-import`), for a teacher
 * holding `student-images` (gate `photoImport`): within the own classes, and
 * for every student when the teacher is an admin. Image data
 * never passes through them: `begin_photo_import` hands out a one-time upload
 * URL the export file goes to straight from disk, and every answer gives
 * counts and usernames only (mcp-write-tools D9).
 */

import { z } from "zod";

import { classScope, identityOf, photoStudents } from "../gate.js";
import { confirmImport, importReport, photoImportTtlMs, photoUploadLimit, uploadPath } from "../photo-imports.js";
import { id, reads, writes } from "./shared.js";

export function photoTools(db, { tool, photoImports }) {
  return [
    tool({
      name: "begin_photo_import",
      title: "Start a photo import",
      gate: "photoImport",
      description:
        "Teachers holding student-images only, for the students of their own classes; admins for all. Starts an import of a WebUntis photo export (tools/webuntis-photos.js) and returns " +
        "a one-time `uploadUrl`, valid 15 minutes: POST the export file there as JSON, straight from disk " +
        "(curl -X POST -H 'Content-Type: application/json' --data-binary @file <uploadUrl>). Never pass the file or an image " +
        "through a tool. The upload answers with counts only; a photo of a student outside the caller's classes counts as unmatched.",
      inputSchema: {},
      annotations: writes,
      handler: async (args, req, context) => {
        const entry = photoImports.begin(identityOf(req), { everyClass: (await classScope(db, req)).all });
        const path = uploadPath(entry.token);
        return {
          importId: entry.id,
          uploadUrl: context?.instanceUrl ? `${context.instanceUrl}${path}` : path,
          expiresAt: new Date(entry.expiresAt).toISOString(),
          validMinutes: photoImportTtlMs / 60000,
          maxSize: photoUploadLimit,
        };
      },
    }),
    tool({
      name: "get_photo_import",
      title: "Read a photo import",
      gate: "photoImport",
      description:
        "Returns an import's state - `waiting` for its upload, or `uploaded` - and once uploaded the counts per class (matched, " +
        "ambiguous, unmatched, failed, replacing a stored photo) and, for each ambiguous photo, its key with the candidates' " +
        "usernames. Never names or images.",
      inputSchema: { importId: id("photo import") },
      annotations: reads,
      handler: ({ importId }, req) => importReport(db, photoImports.of(importId, identityOf(req))),
    }),
    tool({
      name: "confirm_photo_import",
      title: "Store an import's photos",
      gate: "photoImport",
      description:
        "Stores the matched photos and each ambiguous one with the username chosen from its candidates (`choices`), in one " +
        "step, replacing photos the students had; unmatched and failed ones are never stored. Then the import is gone. Refused " +
        "with 403, storing nothing, when a photo is no longer within the caller's classes. Ask the teacher first.",
      inputSchema: {
        importId: id("photo import"),
        choices: z.array(z.object({ key: z.string(), username: z.string() })).optional().describe("For ambiguous photos: the key and the chosen candidate."),
      },
      annotations: writes,
      handler: async ({ importId, choices }, req) =>
        confirmImport(db, photoImports, photoImports.of(importId, identityOf(req)), choices ?? [], identityOf(req), await photoStudents(db, req)),
    }),
    tool({
      name: "discard_photo_import",
      title: "Discard a photo import",
      gate: "photoImport",
      description: "Drops an import without storing anything.",
      inputSchema: { importId: id("photo import") },
      annotations: writes,
      handler: ({ importId }, req) => {
        photoImports.drop(photoImports.of(importId, identityOf(req)).id);
        return { importId, discarded: true };
      },
    }),
  ];
}
