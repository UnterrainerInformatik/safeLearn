/**
 * How a refused tool call is answered (`mcp-tools`): as a tool result marked
 * `isError`, never as a protocol error, so the session stays usable and the
 * LLM can correct its arguments. The text is the refusal's message, then one
 * `field: message` line per invalid field (or `line N: message` for a problem
 * of a question file).
 */

/** A refusal a tool reports: the status its browser route answers with, the message, the problems by field or line. */
export class ToolRefusal extends Error {
  constructor(status, message, problems = []) {
    super(message);
    this.name = "ToolRefusal";
    this.status = status;
    this.problems = problems;
  }
}

/** The statuses a tool reports as a refusal rather than a failure. */
const refusalStatuses = new Set([400, 403, 404, 409, 413, 422]);

/** One problem as a line: `field: message`, `line N: message`, or the message alone. */
function problemLine(problem) {
  const where =
    typeof problem.field === "string" && problem.field
      ? problem.field
      : Number.isInteger(problem.line)
        ? `line ${problem.line}`
        : null;
  const message = String(problem.message ?? "");
  return where ? `${where}: ${message}` : message;
}

/** A tool result for `text`, marked as an error. */
export function errorResult(text) {
  return { isError: true, content: [{ type: "text", text }] };
}

/**
 * The tool result for an error a tool threw: a `ToolRefusal` of a known status
 * reads as the browser route's answer would, anything else as a failure that
 * names nothing internal and is logged.
 */
export function toolErrorResult(error, toolName = "tool") {
  if (error instanceof ToolRefusal && refusalStatuses.has(error.status)) {
    const lines = [error.message, ...error.problems.map(problemLine)].filter((line) => line.length > 0);
    return errorResult(lines.join("\n"));
  }
  console.error(`[mcp] ${toolName} failed:`, error);
  return errorResult(`${toolName} could not be completed because of a server error.`);
}

/** A tool result carrying `value` as JSON text. */
export function jsonResult(value) {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] };
}
