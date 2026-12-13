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
