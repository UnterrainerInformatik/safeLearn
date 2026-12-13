/**
 * The submission platform's own tools (`submission-platform`, design D10):
 * creating the missing assignment of an existing column, or retrying a
 * failed or out-of-date one. Offered only while the instance has a platform.
 * `sync_roster` (`submission-roster`, design D8) shows and applies a bound
 * course's roster sync, offered only while the platform has the roster
 * capability.
 */

import { z } from "zod";

import { ConflictError, NotFoundError } from "../classes.js";
import { applyPreview, previewPlan, rosterPlatform } from "../roster-sync.js";
import { asPlatformError, platform, PlatformError } from "../submission-platform/index.js";
import { courseBinding, createAssignment } from "../submissions.js";
import { id, writes } from "./shared.js";

/** A platform failure as a refusal with the platform's reason. */
async function platformRefusal(fn) {
  try {
    return await fn();
  } catch (error) {
    if (!(error instanceof PlatformError)) throw error;
    const failure = asPlatformError(error);
    throw new ConflictError(failure.key, failure.params);
  }
}

export function submissionTools(db, { tool, seen }) {
  const adapter = platform();
  if (!adapter) return [];
  return [
    tool({
      name: "create_assignment",
      title: `Create or retry a column's ${adapter.label} assignment`,
      description:
        `Creates the ${adapter.label} assignment of an existing homework, project or offline test column (\`columnId\`, as ` +
        "get_gradebook lists it) in the classroom its course is bound to - for a column created without one, or before the " +
        "course was bound - with an optional `template` (`<owner>/<repo>`, marked as a template). For a column whose " +
        "assignment failed or is out of date (`stale`) it sends the missing creation or update again; it never creates a " +
        "second assignment. Refused for a created one, a column of another kind, an unbound course and a closed school year. " +
        "Returns the assignment: state, slug, acceptLink, and the reason of a failure.",
      inputSchema: {
        columnId: id("gradebook column"),
        template: z.string().optional().describe("Only when the assignment is created now: the template repository `<owner>/<repo>`."),
      },
      annotations: writes,
      handler: async ({ columnId, template }, req) => ({ assignment: await createAssignment(db, await seen(req, "assessment", columnId), { template }) }),
    }),
    ...(rosterPlatform()
      ? [
          tool({
            name: "sync_roster",
            title: `Sync a course's roster with ${adapter.label}`,
            description:
              `Compares a bound course's roster (\`courseId\`) with its ${adapter.label} classroom's roster. Without \`apply\` it ` +
              "returns the plan and writes nothing: `planId` and the lines grouped as link (an unlinked row matched by e-mail or " +
              "name), invite (a student with no row: invited by school e-mail), fillIn (names or e-mail to write into a linked " +
              "row), accepted (an accepted invitation to record), resend (an expired invitation), needsYou (a row matching more " +
              "than one student or none, or conflicting with a link - with `candidates`; `pickable` rows take a pick) and left " +
              "(a linked row whose student left; nothing is done about it). Each line of the first five groups is applied " +
              "unless its id is in `untick`. With `apply: true` and the `planId` of a plan returned before (15 minutes) it applies " +
              "it: `untick` (line ids to skip) and `picks` (`{ lineId: username }` for needsYou rows, a username of the course's " +
              "roster). The sync never removes a row, member or invitation. Show the teacher the plan and apply only after they " +
              "agree. Returns what was applied, the lines that changed since the plan, failed invitations and the course's sync state.",
            inputSchema: {
              courseId: id("course"),
              apply: z.boolean().optional().describe("Apply the plan `planId` instead of returning a new one."),
              planId: z.string().optional().describe("With `apply`: the plan returned by the call without `apply`."),
              untick: z.array(z.string()).optional().describe("With `apply`: ids of lines not to apply."),
              picks: z.record(z.string(), z.string()).optional().describe("With `apply`: `{ lineId: username }` for needsYou rows."),
            },
            annotations: writes,
            handler: async ({ courseId, apply, planId, untick, picks }, req, context) => {
              const course = await seen(req, "course", courseId);
              if (!courseBinding(db, course)) throw new NotFoundError("exam.errors.submission.notBound");
              const owner = `mcp:${context?.claims?.preferred_username ?? ""}`;
              return platformRefusal(() =>
                apply
                  ? applyPreview(db, course, owner, { planId, untick: untick ?? [], picks: picks ?? {}, by: context?.claims?.preferred_username ?? null })
                  : previewPlan(db, course, owner)
              );
            },
          }),
        ]
      : []),
  ];
}
