/**
 * The exam module's MCP tools (`mcp-tools`): the question pool, tests and
 * sittings, results and the gradebook, a project's handouts, school years,
 * classes and courses, the photo import, the correction of a stored
 * handout path, and curricula, their lesson plans and courses' lesson logs,
 * for a teacher's LLM.
 *
 * Each tool is an adapter over what the matching browser route calls (design
 * D4): the same gate (`requireTeacher`, `requireAdmin`, `requirePhotoImport`),
 * the same class scope (`classScope`, a record of a class the teacher is not
 * entered in is one there is none of), the same service function, and the
 * same effects through `actions.js` (live views, the students' streams). No
 * tool does anything a browser route does not offer.
 *
 * The tools live in one file per area (mcp-write-tools D1); this file holds
 * what they share and concatenates them. A refusal of the module's own
 * becomes a `ToolRefusal` with the status the route answers with, in the
 * teacher's language, every problem with its field or line.
 */

import { asRefusal, ForbiddenError, readableMessage, visibleRecord } from "../classes.js";
import { actsAsAdmin, actsAsTeacher, classScope, holdsStudentImages, identityOf } from "../gate.js";
import { refusalStatus } from "../actions.js";
import { heldDirectory } from "../routes-classes.js";
import { createPhotoImports } from "../photo-imports.js";
import { i18nOf } from "../../i18n/server.js";
import { ToolRefusal } from "../../middlewares/mcp/errors.js";
import { gradebookTools } from "./gradebook.js";
import { photoTools } from "./photos.js";
import { poolTools } from "./pool.js";
import { projectTools } from "./projects.js";
import { lineTools } from "./lines.js";
import { planningTools } from "./planning.js";
import { programmeTools } from "./programmes.js";
import { referenceTools } from "./references.js";
import { schoolYearTools } from "./school-year.js";
import { submissionTools } from "./submission.js";
import { flushAssignments } from "../submissions.js";

export { destroys, id, reads, writes } from "./shared.js";

/** A refusal of the module's own as a tool refusal, in the request's language; anything else as it is. */
async function asToolRefusal(req, thrown) {
  const error = asRefusal(thrown);
  const status = refusalStatus(error);
  if (status === null) return thrown;
  const i18n = await i18nOf(req);
  const problems = (error.problems ?? []).map((problem) => ({ ...problem, message: readableMessage(problem, i18n) }));
  return new ToolRefusal(status, readableMessage(error, i18n), problems);
}

/** The checks of each gate (mcp-write-tools D2): `requireTeacher`, `requireAdmin`, `requirePhotoImport`. */
const gates = Object.freeze({
  teacher: async (req) => Boolean(identityOf(req)) && (await actsAsTeacher(req)),
  admin: async (req) => Boolean(identityOf(req)) && (await actsAsTeacher(req)) && (await actsAsAdmin(req)),
  photoImport: async (req) => Boolean(identityOf(req)) && (await actsAsTeacher(req)) && (await holdsStudentImages(req)),
});

/** Runs `fn` behind `gate`: refused with 403 like its route refuses, refusals turned into tool refusals. */
async function asGate(gate, req, fn) {
  const passes = gates[gate];
  if (!passes) throw new Error(`There is no gate "${gate}".`);
  try {
    if (!(await passes(req))) throw new ForbiddenError("Forbidden");
    return await fn();
  } catch (thrown) {
    throw await asToolRefusal(req, thrown);
  }
}

/** Runs `fn` as the teacher of `req`: refused like `requireTeacher` refuses. */
export const asTeacher = (req, fn) => asGate("teacher", req, fn);
/** Runs `fn` as an admin of `req`: refused like `requireAdmin` refuses. */
export const asAdmin = (req, fn) => asGate("admin", req, fn);
/** Runs `fn` as a teacher holding `student-images`: refused like `requirePhotoImport` refuses. */
export const asPhotoImport = (req, fn) => asGate("photoImport", req, fn);

/**
 * The tools over the database `db`. Each handler gets `{ req }`, a function
 * building the call's request. `directory` answers what the directory holds
 * now (`{ people, state }`), as for the class routes; `photoImports` the
 * store of photo imports the upload route shares, `periods` the school's
 * (`school-periods`). The checks pass their own.
 */
export function examTools(db, { directory = heldDirectory, photoImports = createPhotoImports(), periods = [] } = {}) {
  // The id of a record of `kind`, refused as missing outside the request's scope - as every route asks it.
  const seen = async (req, kind, value) => visibleRecord(db, await classScope(db, req), kind, value);
  /**
   * A tool whose handler runs behind its `gate` (`teacher` unless it names
   * `admin` or `photoImport`) with a fresh request of the call.
   */
  const tool = ({ gate = "teacher", ...definition }) => ({
    ...definition,
    handler: async (args, context) => {
      const req = context.req();
      try {
        return await asGate(gate, req, () => definition.handler(args, req, context));
      } finally {
        // A column the call renamed or redated updates its assignment (`submission-platform`, design D6).
        await flushAssignments(db).catch((error) => console.error(`[exam] Updating assignments failed: ${error.message}`));
      }
    },
  });

  const helpers = { tool, seen, directory, photoImports, periods };
  return [...poolTools(db, helpers), ...schoolYearTools(db, helpers), ...gradebookTools(db, helpers), ...projectTools(db, helpers), ...photoTools(db, helpers), ...submissionTools(db, helpers), ...referenceTools(db, helpers), ...planningTools(db, helpers), ...lineTools(db, helpers), ...programmeTools(db, helpers)];
}
