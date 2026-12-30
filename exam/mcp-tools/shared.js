/** What every area's tools share (mcp-write-tools D1): the annotations and the id argument. */

import { z } from "zod";

export const reads = Object.freeze({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
export const writes = Object.freeze({ readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false });
export const destroys = Object.freeze({ readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false });

/** A record's id as a tool argument. */
export const id = (what) => z.number().int().positive().describe(`The ${what}'s id.`);

/**
 * The submission platform's arguments of a creating tool (`submission-platform`):
 * `assignment` and, unless `template` is false, `template` - while the
 * instance has a platform, else none.
 */
export function assignmentArgs(adapter, { template = true } = {}) {
  if (!adapter) return {};
  return {
    assignment: z
      .boolean()
      .optional()
      .describe(`Create its assignment in ${adapter.label}, in the classroom the course is bound to. On by default in a bound course; refused in an unbound one.`),
    ...(template
      ? { template: z.string().optional().describe(`A template repository \`<owner>/<repo>\` for the ${adapter.label} assignment; it must be marked as a template.`) }
      : {}),
  };
}

/**
 * The input schema of a tool whose arguments grow with the submission
 * platform: the plain shape with them, a strict object without a platform,
 * so an assignment argument is refused as unknown rather than ignored.
 */
export function platformSchema(adapter, shape) {
  return adapter ? shape : z.object(shape).strict();
}

/** Whether `adapter` keeps group teams (`submission-groups`). */
export const keepsGroupTeams = (adapter) => adapter?.capabilities?.has("teams") === true;

/**
 * The group arguments of a project's assignment (`submission-groups`, design
 * D1): `assignmentKind` and, for one assignment per group, `templates` -
 * while the platform keeps teams, else none.
 */
export function groupArgs(adapter, { kindName = "assignmentKind", templates = true } = {}) {
  if (!keepsGroupTeams(adapter)) return {};
  return {
    [kindName]: z
      .enum(["individual", "team", "team_per_group"])
      .optional()
      .describe(
        "Projects only: `individual` (default; one repository per student), `team` (groups, one template: one team assignment, " +
          "one link, each project group a team with one repository) or `team_per_group` (groups, one template per group: one team " +
          "assignment, link and optional template per handout). Fixed once the assignment exists."
      ),
    ...(templates
      ? {
          templates: z
            .record(z.string(), z.string())
            .optional()
            .describe("For `team_per_group`: a template `<owner>/<repo>` per handout number, e.g. { \"1\": \"org/shop-1\" }."),
        }
      : {}),
  };
}

/**
 * The input schema of a tool whose arguments grow with the teams capability:
 * the plain shape with it, a strict object without it, so a group argument
 * is refused as unknown rather than ignored.
 */
export function teamsSchema(adapter, shape) {
  return keepsGroupTeams(adapter) ? shape : z.object(shape).strict();
}

/**
 * An answer with the planning records' names a reader sees
 * (planning-names-and-tabs D5): every key that names the forecast names the
 * lesson plan instead - `forecast` → `lessonPlan`, `forecastEntryId` →
 * `lessonPlanEntryId`, `usesForecast` → `usesLessonPlan`, `forecasts` →
 * `lessonPlans`. The services and the pages keep the code's names.
 */
export function withLessonPlanNames(value) {
  if (Array.isArray(value)) return value.map(withLessonPlanNames);
  if (value === null || typeof value !== "object" || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key.replace(/^forecast/, "lessonPlan").replace(/Forecast/g, "LessonPlan"), withLessonPlanNames(inner)]));
}

/** The semesters of a competence as the tools name them (curriculum-competences D8); null is the whole year. */
export const competenceSemesters = Object.freeze({ first: 1, second: 2, year: null });

const semesterName = (semester) => Object.keys(competenceSemesters).find((key) => competenceSemesters[key] === semester);

/**
 * Competences, and legal competences alike, as the tools answer them: with
 * `semester` as `first`, `second` or `year`, and so a legal competence's
 * `taughtSemester` while it is assigned to another grade or semester
 * (`curriculum-grades`), null while it is not.
 */
export const competenceViews = (competences) =>
  competences.map((competence) => ({
    ...competence,
    semester: semesterName(competence.semester),
    ...(competence.taughtSemester === undefined ? {} : { taughtSemester: competence.taughtGrade === null ? null : semesterName(competence.taughtSemester) }),
  }));

/** A view with both levels of competences named so (legal-competences L8); a level the view does not carry stays absent. */
export const withCompetenceViews = (view) => ({
  ...view,
  ...(view.legalCompetences ? { legalCompetences: competenceViews(view.legalCompetences) } : {}),
  ...(view.competences ? { competences: competenceViews(view.competences) } : {}),
});
