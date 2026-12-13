/**
 * The submission platform's own tool (`submission-platform`, design D10):
 * creating the missing assignment of an existing column, or retrying a
 * failed or out-of-date one. Offered only while the instance has a platform.
 */

import { z } from "zod";

import { platform } from "../submission-platform/index.js";
import { createAssignment } from "../submissions.js";
import { id, writes } from "./shared.js";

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
  ];
}
