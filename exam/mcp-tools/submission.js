/**
 * The submission platform's own tools (`submission-platform`, design D10):
 * creating the missing assignment of an existing column, or retrying a
 * failed or out-of-date one. Offered only while the instance has a platform.
 * `sync_roster` (`submission-roster`, design D8) shows and applies a bound
 * course's roster sync, offered only while the platform has the roster
 * capability. `set_assignment_closed` (`submission-close`) is the teacher's
 * window switch, offered only while the platform has the close capability.
 */

import { z } from "zod";

import { ConflictError, NotFoundError } from "../classes.js";
import { applyPreview, previewPlan, rosterPlatform } from "../roster-sync.js";
import { asPlatformError, platform, PlatformError } from "../submission-platform/index.js";
import { closesWindows, keepsTeams } from "../submission-link.js";
import { courseBinding, createAssignment, setAssignmentClosed } from "../submissions.js";
import { groupArgs, id, teamsSchema, writes } from "./shared.js";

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
        "Returns the assignment: state, slug, acceptLink, and the reason of a failure." +
        (closesWindows()
          ? " A homework's or project's assignment carries `dates`: `from` (its hand-out day, null without one), `last` (the day " +
            "before its due date, its last open day) and `empty` (the due date is not after the hand-out day; it stays closed until a teacher opens it)."
          : "") +
        (keepsTeams()
          ? " For a project, `kind` chooses individual or one for groups, and `team_per_group` takes `templates` per handout number; " +
            "the kind is fixed once chosen. A group assignment's teams follow the project's groups by themselves (see get_project)."
          : ""),
      inputSchema: teamsSchema(adapter, {
        columnId: id("gradebook column"),
        template: z.string().optional().describe("Only when the assignment is created now: the template repository `<owner>/<repo>`."),
        ...groupArgs(adapter, { kindName: "kind" }),
      }),
      annotations: writes,
      handler: async ({ columnId, template, kind, templates }, req, context) => ({
        assignment: await createAssignment(db, await seen(req, "assessment", columnId), { template, ...(keepsTeams() ? { kind, templates } : {}), by: context?.claims?.preferred_username ?? null }),
      }),
    }),
    ...(closesWindows()
      ? [
          tool({
            name: "set_assignment_closed",
            title: `Close or reopen a column's ${adapter.label} assignment`,
            description:
              `Closes (\`closed: true\`) or reopens (\`closed: false\`) the ${adapter.label} assignment of a homework, project or ` +
              "offline test column (`columnId`, as get_gradebook lists it) for new acceptances, as the teacher's switch on its dialog " +
              "does. Closed only stops new acceptances: students who accepted keep it and can still push, pushes after the due date " +
              "are marked late, and no repository's rights change. The server also opens and closes by itself: a homework's or " +
              "project's assignment opens on its hand-out day (a homework's handout's visible-from day, a project's first start or " +
              "before it its planned start) and closes at the end of the day before its due date, and follows when either date " +
              "moves; a project's also closes when it ends and opens when it starts again; an offline test's closes after its date " +
              "has passed and opens when the date moves to today or later. This choice holds until the next such event: a " +
              "teacher's close is reopened only by a project's start, never by a date, an opening before the hand-out day stays " +
              "open until the window ends, and a reopening after the window is not closed again for that due date. A platform failure never refuses it: the assignment " +
              "then shows as out of date (`stale`) with the reason; retry with create_assignment. Refused for a column without an " +
              "assignment and a closed school year. Returns the assignment with its `window` (closed, since, by).",
            inputSchema: {
              columnId: id("gradebook column"),
              closed: z.boolean().describe("true closes the assignment for new acceptances, false opens it again."),
            },
            annotations: writes,
            handler: async ({ columnId, closed }, req, context) => ({
              assignment: await setAssignmentClosed(db, await seen(req, "assessment", columnId), closed, context?.claims?.preferred_username ?? null),
            }),
          }),
        ]
      : []),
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
