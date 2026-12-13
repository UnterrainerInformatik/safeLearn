/**
 * The tools of a project's handouts (`mcp-project-tools`, project-handouts
 * design D8): reading a project, copying it into another course, setting its
 * handouts, its groups and its variables, its planned start, and starting and
 * ending it. Each one over the service its browser route calls, with that
 * route's rights. Creating and deleting the project itself stay the column
 * tools' (`create_column` with `kind: "project"`, `delete_column`).
 */

import { z } from "zod";

import {
  distributeProjectGroups,
  endProject,
  getProject,
  setProjectGroups,
  setProjectHandouts,
  setProjectPlannedStart,
  setProjectVariables,
  startProject,
} from "../projects.js";
import { InvalidInputError } from "../classes.js";
import { assignmentArgs, id, platformSchema, reads, writes } from "./shared.js";
import { platform } from "../submission-platform/index.js";
import { copyProjectWithAssignment } from "../submissions.js";

/** The variables of a project's handouts that still have no value, by name. */
function withoutValue(project) {
  return project.variables.filter((variable) => variable.missing).map((variable) => variable.name);
}

export function projectTools(db, { tool, seen }) {
  const adapter = platform();
  return [
    tool({
      name: "get_project",
      title: "Get a project's handouts",
      description:
        "Returns a gradebook project (`projectId`, its column id as get_gradebook and list_tests list it) with its handouts: " +
        "name, date (the due date), planned start, state (`notStarted`, `running` since `startedAt`, `ended` at `endedAt`), " +
        "its handouts in order - each one's group number, corpus path, whether it resolves and whether the class can read it " +
        "already -, its variables (`CLASS`, `DATE` and `DUE_DATE` are filled by the module, `missing` marks one without a " +
        "value), and its groups as usernames per group with counts. A column that is no project is refused with 409." +
        (adapter
          ? ` Its ${adapter.label} \`assignment\` (state, slug, acceptLink; null without one); while it has a link, \`REPO_LINK\` is filled by the module too.` +
            (adapter.capabilities?.has("close") ? " Its `window` says whether it is `closed` to new acceptances, `since` when, `by` whom (`byServer` for the server's own close or reopen) and whether it is still being written (`dirty`)." : "")
          : ""),
      inputSchema: { projectId: id("project column") },
      annotations: reads,
      handler: async ({ projectId }, req) => getProject(db, await seen(req, "assessment", projectId)),
    }),
    tool({
      name: "copy_project",
      title: "Copy a project into a course",
      description:
        "Copies a project into a course you see, of an open school year, as the project page does: a new project that has not " +
        "started, with the same handouts in the same order and the variable values a teacher set, under `name` (the source's " +
        "if omitted) and `date` (YYYY-MM-DD, the due date, within the target's school year). No groups (everyone in group 1), " +
        "no planned start, no `+`/`-` columns, no results. A target whose projects weigh 0 % is refused. The source does not " +
        "change. Returns the new project as get_project reads it; its id goes straight into the other project tools." +
        (adapter ? ` A copy into a course bound to ${adapter.label} gets its own assignment with the source's template (\`assignment\`, on by default).` : ""),
      inputSchema: platformSchema(adapter, {
        projectId: id("source project column"),
        courseId: id("target course"),
        date: z.string().describe("YYYY-MM-DD, within the target course's school year."),
        name: z.string().optional().describe("The new project's name; the source's if omitted."),
        ...assignmentArgs(adapter, { template: false }),
      }),
      annotations: writes,
      handler: async ({ projectId, courseId, date, name, assignment }, req) =>
        copyProjectWithAssignment(db, await seen(req, "assessment", projectId), await seen(req, "course", courseId), { date, name, assignment }),
    }),
    tool({
      name: "set_project_handouts",
      title: "Set a project's handouts",
      description:
        "Sets a project's handouts as an ordered list of 0 to 10 corpus Markdown paths (relative to md/), replacing the list. " +
        "Each handout is one group, numbered by its place: the path at place k replaces handout k, so a student's group keeps " +
        "its number; students of a handout beyond the new list go to group 1. A path without a file refuses the whole call " +
        "with 400 and nothing changes. Emptying the list of a running project is refused with 409. The answer is the project " +
        "with `classReadable` (paths the class can already read under their own directive - set anyway, but tell the teacher) " +
        "and `moved` (how many students went to group 1).",
      inputSchema: {
        projectId: id("project column"),
        paths: z.array(z.string()).describe("The handouts' corpus paths, group 1 first."),
      },
      annotations: writes,
      handler: async ({ projectId, paths }, req) => setProjectHandouts(db, await seen(req, "assessment", projectId), paths),
    }),
    tool({
      name: "set_project_groups",
      title: "Put students into a project's groups",
      description:
        "Puts students of the course's roster into a project's groups. Either `groups`, a map from a group number to usernames " +
        '(e.g. { "2": ["max.muster"] }) - students not named keep their group -, or `distribute: "even"`, which deals every ' +
        "student at random so no two groups differ by more than one. A list is all or nothing: a username not on the roster, " +
        "a group above the number of handouts or a username named twice refuses the call with 400, naming each entry. Takes " +
        "effect at once, also while the project runs. Returns the project with each group's count (`counts`).",
      inputSchema: {
        projectId: id("project column"),
        groups: z.record(z.string(), z.array(z.string())).optional().describe("Group number to usernames."),
        distribute: z.enum(["even"]).optional().describe("`even`: every student evenly at random instead of a list."),
      },
      annotations: writes,
      handler: async ({ projectId, groups, distribute }, req) => {
        const project = await seen(req, "assessment", projectId);
        if ((groups === undefined) === (distribute === undefined)) throw new InvalidInputError("exam.errors.projects.groupsOrDistribute");
        return distribute === "even" ? distributeProjectGroups(db, project) : setProjectGroups(db, project, groups);
      },
    }),
    tool({
      name: "set_project_variables",
      title: "Set a project's handout variables",
      description:
        "Sets the values of a project's handout variables (`%%var NAME%%`), shared by all its handouts, such as a repository " +
        "link. A value is one line of at most 500 characters without `%%` or `@@@`; an empty value clears it. `CLASS`, `DATE` " +
        "and `DUE_DATE` are the module's and refused with 400. A call with an invalid entry changes nothing. Returns the " +
        "project and `withoutValue`, the variables of its handouts that still have no value.",
      inputSchema: { projectId: id("project column"), values: z.record(z.string(), z.string()) },
      annotations: writes,
      handler: async ({ projectId, values }, req) => {
        const project = setProjectVariables(db, await seen(req, "assessment", projectId), values);
        return { ...project, withoutValue: withoutValue(project) };
      },
    }),
    tool({
      name: "set_project_planned_start",
      title: "Set a project's planned start",
      description:
        "Sets (YYYY-MM-DD) or clears (null) a project's planned start date. It only fills `DATE` in the handouts until the " +
        "project is started; nothing starts by a date.",
      inputSchema: { projectId: id("project column"), date: z.string().nullable() },
      annotations: writes,
      handler: async ({ projectId, date }, req) => setProjectPlannedStart(db, await seen(req, "assessment", projectId), date),
    }),
    tool({
      name: "start_project",
      title: "Start a project",
      description:
        "Starts a project, or an ended one again: every student on the roster is then shown their group's handout on their " +
        "Exams page until end_project. Refused with 409 while it has no handout, a handout does not resolve or a variable has " +
        "no value, naming them, and in a closed school year. `DATE` stays the day of the first start.",
      inputSchema: { projectId: id("project column") },
      annotations: writes,
      handler: async ({ projectId }, req) => startProject(db, await seen(req, "assessment", projectId)),
    }),
    tool({
      name: "end_project",
      title: "End a project",
      description:
        "Ends a running project: from the next request on no student is shown any of its handouts. Refused with 409 when it " +
        "does not run. Not destructive: start_project starts it again.",
      inputSchema: { projectId: id("project column") },
      annotations: writes,
      handler: async ({ projectId }, req) => endProject(db, await seen(req, "assessment", projectId)),
    }),
  ];
}
