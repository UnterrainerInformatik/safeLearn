/** What every area's tools share (mcp-write-tools D1): the annotations and the id argument. */

import { z } from "zod";

export const reads = Object.freeze({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
export const writes = Object.freeze({ readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false });
export const destroys = Object.freeze({ readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false });

/** A record's id as a tool argument. */
export const id = (what) => z.number().int().positive().describe(`The ${what}'s id.`);
