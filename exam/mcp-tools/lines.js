/**
 * Lines over MCP (`mcp-planning-tools`, "Lines over MCP", "A curriculum's
 * names are changed over MCP"), over the services the pages call and with
 * their gates (`curriculum-lines`, "Who may change a line"): a line is
 * changed by an admin and by its owners, a curriculum's default line and its
 * names by an admin alone.
 *
 * `lineAddressing` is how every tool that reads or writes what a line holds
 * names its layer: by `lineId`, or by `classId` with `curriculumId` for the
 * planning of one class, which is cut loose by a write while it follows a
 * line. The tools of `planning.js` and `programmes.js` use it.
 */

import { z } from "zod";

import { boardClass, refusePastSemester } from "../class-board.js";
import { placesOf } from "../class-curriculum.js";
import { cohortOf, ForbiddenError, getYear, InvalidInputError, NotFoundError } from "../classes.js";
import { competencesOf } from "../competences.js";
import { renameCurriculum } from "../curriculum.js";
import { actsAsAdmin, classScope, identityOf } from "../gate.js";
import { createLine, defaultLineId, deleteLine, effectiveLineId, followersOf, getLine, lineRow, linesOf, mayChangeClass, namedOwners, requireLineChange, setDefaultLine, unlinkedByCopy, updateLine, withLineChange } from "../lines.js";
import { recorded } from "../planning-marks.js";
import { getProgramme } from "../programmes.js";
import { entryOfClass, regulationOf } from "../regulations.js";
import { destroys, id, reads, writes } from "./shared.js";

/** The arguments that name the layer a tool reads or writes. */
export const layerArgs = {
  lineId: id("line").optional().describe("The line (German Vorlage) to read or write, from list_lines. Instead of `classId`."),
  classId: id("class").optional().describe("A class you see, with `curriculumId`: the planning of that class over all its school years, instead of `lineId`."),
};

/** How the layers read, said in one place by every description that needs it. */
export const layersText =
  "The layers: the regulation (legal competences), the school (a curriculum's blocks and where they stand - it holds no competences), a line (German Vorlage: the competences of one or several teachers, which blocks cover them, which pages tick them, and where it places blocks elsewhere than the school), and a class, which follows a line or, once something is changed for it alone, is planned for itself in its own copy.";

/** How a curriculum's regulations read, for every description that needs it (`regulations`). */
export const regulationsText =
  "A curriculum holds one or more regulations (German Verordnung) side by side, each with its own legal competences, its own lines and its own default line; `from` is the starting year from which it holds (null for the first one) and `until` the last one it holds for (null: open): " +
  "a class has the one of the calendar year it started grade 1 in, in every school year. The blocks are the same for all of them.";

/** The regulation a write means, by its id. */
export const regulationArg = (what) =>
  id("regulation")
    .optional()
    .describe(`${what} From get_curriculum's or list_curricula's \`regulations\`. Needed only where the curriculum holds several; left out there, the call is refused and names them.`);

export function lineAddressing(db, { seen, directory }) {
  const people = () => directory().people;
  const whoOf = async (req) => ({ admin: await actsAsAdmin(req), username: identityOf(req), scope: await classScope(db, req) });
  const named = (line) => ({ ...line, owners: namedOwners(line.owners, people()) });
  /** The class over the years of a class the caller sees; a class without a grade holds nothing over them. */
  const cohortOfClass = async (req, classId) => {
    const row = db.prepare("SELECT name, school_year_id FROM class WHERE id = ?").get(await seen(req, "class", classId));
    return cohortOf(row.name, getYear(db, row.school_year_id));
  };
  /** The year a class the caller sees started in, also for one without a grade (`entryOfClass`). */
  const entryOf = async (req, classId) => {
    const row = db.prepare("SELECT name, school_year_id FROM class WHERE id = ?").get(await seen(req, "class", classId));
    const year = getYear(db, row.school_year_id);
    return entryOfClass(cohortOf(row.name, year), year);
  };
  /**
   * The line a reading tool shows of curriculum `curriculumId`, as the
   * options of `getCurriculum`: `lineId`, else the line or the own copy of
   * the class `classId`, else the default line.
   */
  const shownOf = async (req, { lineId, classId }) => ({ lineId: lineId ?? null, ...(classId === undefined ? {} : { cohort: await cohortOfClass(req, classId), entry: await entryOf(req, classId) }), who: await whoOf(req), people: people() });
  /**
   * What a writing tool changes: `{ target, curriculumId, klass }`, `target`
   * for `withLineChange`. A line the caller may not change is refused with
   * its owners; a class's planning unless the caller is an admin or teaches
   * the subject there; a call that names neither, or both, as unclear.
   */
  const targetOf = async (req, { lineId, classId, curriculumId }) => {
    if ((lineId === undefined) === (classId === undefined)) throw new InvalidInputError("exam.errors.lines.address");
    if (lineId !== undefined) {
      const row = lineRow(db, lineId);
      // A class's copy is written through its class.
      if (row.name === null || (curriculumId !== undefined && curriculumId !== row.curriculum_id)) throw new NotFoundError("exam.errors.lines.none");
      requireLineChange(db, await whoOf(req), row, people());
      return { target: { lineId: row.id }, curriculumId: row.curriculum_id, klass: null };
    }
    if (curriculumId === undefined) throw new InvalidInputError("exam.errors.lines.address");
    const klass = boardClass(db, await seen(req, "class", classId));
    if (!getProgramme(db, klass.programme.id, null, { entry: klass.cohort.entry }).subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    if (!mayChangeClass(db, await whoOf(req), klass.cohort, curriculumId)) throw new ForbiddenError("exam.errors.classCurriculum.notYours");
    return { target: { cohort: klass.cohort, curriculumId }, curriculumId, klass };
  };
  /**
   * Runs `change(lineId)` in the layer a writing tool names, recorded with
   * its author. Answers `{ answer, line, cutLoose, curriculumId, klass }`:
   * `line` the line written, `cutLoose` for a class whether this call cut it
   * loose, with `from`, the line it followed. `touched`, `{ blockId, place }`,
   * names the block a class's write touches.
   */
  const write = async (req, address, change, touched = null) => {
    const layer = await targetOf(req, address);
    const by = { username: identityOf(req), via: "mcp" };
    // A class's write that touches a semester an earlier line of the class draws is refused (`class-curriculum`):
    // `touched` names the block and, when the write places it, where.
    if (layer.klass && touched) {
      const at = touched.place ?? placesOf(db, layer.curriculumId, effectiveLineId(db, layer.klass.cohort, layer.curriculumId)).get(touched.blockId) ?? null;
      refusePastSemester(db, layer.klass.cohort, layer.curriculumId, at);
    }
    const result = recorded(db, { kind: "curriculum", id: layer.curriculumId }, by, () => withLineChange(db, layer.target, change, by));
    const line = getLine(db, result.lineId);
    return {
      answer: result.answer,
      lineId: result.lineId,
      line: { id: line.id, name: line.name, ...(layer.klass ? { classId: layer.klass.id, class: layer.klass.name, copiedFrom: line.copiedFrom } : {}) },
      ...(layer.klass ? { cutLoose: result.cut ? { from: result.cut } : false } : {}),
      curriculumId: layer.curriculumId,
      klass: layer.klass,
    };
  };
  return { whoOf, people, named, shownOf, targetOf, write, cohortOfClass };
}

export function lineTools(db, { tool, seen, directory }) {
  const address = lineAddressing(db, { seen, directory });
  const byTool = (req) => ({ username: identityOf(req), via: "mcp" });
  // Prepared on first use: the tools are also listed without a database (their descriptions and annotations).
  const curriculumName = { get: (curriculumId) => db.prepare("SELECT name FROM curriculum WHERE id = ?").get(curriculumId) };
  /** The regulation a line belongs to, by its starting years. */
  const regulationView = (regulationId) => {
    const { id: ofId, from, until } = regulationOf(db, regulationId);
    return { id: ofId, from, until };
  };
  /** A line as the tools list it. */
  const view = async (req, line) => {
    const scope = await classScope(db, req);
    const places = db.prepare("SELECT COUNT(*) AS n FROM line_block WHERE line_id = ?").get(line.id).n;
    return {
      id: line.id,
      name: line.name,
      curriculum: { id: line.curriculumId, name: curriculumName.get(line.curriculumId).name },
      regulation: regulationView(line.regulationId),
      owners: namedOwners(line.owners, address.people()),
      copiedFrom: line.copiedFrom,
      default: line.default,
      competences: competencesOf(db, line.curriculumId, line.id).length,
      movedBlocks: places,
      classes: followersOf(db, line.id)
        .filter((each) => each.classId !== null && (scope.all || scope.classIds.has(each.classId)))
        .map(({ classId, name }) => ({ classId, name })),
    };
  };
  /** A teachers' line the caller may change; refused with its owners otherwise. */
  const owned = async (req, lineId) => {
    const row = lineRow(db, lineId);
    if (row.name === null) throw new NotFoundError("exam.errors.lines.none");
    requireLineChange(db, await address.whoOf(req), row, address.people());
    return row;
  };
  return [
    tool({
      name: "list_lines",
      title: "List the lines of curricula",
      description:
        `Lists the lines (German Vorlage) of one curriculum, or of all. ${layersText} ` +
        "Each line with its `id`, `name`, `curriculum` (`id`, `name`), `regulation` (`id`, `from`, `until`), the regulation it belongs to, `owners` (`username`, `name`) - they and an admin change it -, `copiedFrom`, the line it was copied from, `default`, whether it is the default line of that regulation, which every class the regulation holds for follows that chose none, " +
        "the number of its `competences`, `movedBlocks`, the number of blocks it places elsewhere than the school, and `classes`, the classes that follow it, as far as you see them. A class's own copy is not listed: read it through the class (get_class_curriculum, get_curriculum with `classId`). " +
        `${regulationsText} With \`curriculumId\` the answer also says \`defaultLineId\`, the default line for the classes that start in the current school year.`,
      inputSchema: { curriculumId: id("curriculum").optional().describe("Only the lines of this curriculum. Left out: of all.") },
      annotations: reads,
      handler: async ({ curriculumId }, req) => {
        const ids = curriculumId === undefined ? db.prepare("SELECT id FROM curriculum ORDER BY name COLLATE NOCASE").all().map((row) => row.id) : [curriculumId];
        const lines = [];
        for (const each of ids) for (const line of linesOf(db, each)) lines.push(await view(req, line));
        return { lines, ...(curriculumId === undefined ? {} : { defaultLineId: defaultLineId(db, curriculumId) }) };
      },
    }),
    tool({
      name: "create_line",
      title: "Create a line in a curriculum",
      description:
        "Creates a line (German Vorlage) in a curriculum with a `name`, unique within the curriculum: empty, or with `copyOf` as a copy of a line of the same curriculum - its competences under the same ids, what its blocks cover, its ticks and its places. You become its owner; name further owners with update_line. " +
        "No class follows a new line: a class's teacher chooses it (set_class_line), or an admin makes it the default line (set_default_line). Answers the line with its `id`. Ask the teacher before you call it. " +
        "A line belongs to one regulation of the curriculum (`regulationId`) and never changes it; a copy belongs to that of the line it is copied from unless you name another. Copied into another regulation, each competence stands under the counterpart of its legal competence there; " +
        "`unlinked` names the competences (`id`, `name`) whose legal competence has none: they have no legal competence and keep the grade they were taught in. Show them to the teacher.",
      inputSchema: {
        curriculumId: id("curriculum"),
        name: z.string().describe("The line's name, 1 to 80 characters, e.g. Standard or the teachers' names."),
        copyOf: id("line").optional().describe("A line of the same curriculum to copy, also one of another regulation. Left out: an empty line."),
        regulationId: regulationArg("The regulation the line is to belong to; with `copyOf` left out, it is that of the line copied."),
      },
      annotations: writes,
      handler: async ({ curriculumId, name, copyOf, regulationId }, req) => {
        const lineId = recorded(db, { kind: "curriculum", id: curriculumId }, byTool(req), () => createLine(db, curriculumId, { name, copyOf: copyOf ?? null, regulationId: regulationId ?? null }, byTool(req)));
        return { ...(await view(req, getLine(db, lineId))), ...(copyOf === undefined ? {} : { unlinked: unlinkedByCopy(db, lineId) }) };
      },
    }),
    tool({
      name: "update_line",
      title: "Rename a line or replace its owners",
      description:
        "Changes the `name` of a line (German Vorlage), replaces its `owners` by the usernames you send (search_directory), or both; what you leave out stays. Yours to call as an owner of the line or as an admin; refused otherwise, naming the owners. " +
        "An owner cannot leave a line without an owner: only an admin can. Answers the line. Ask the teacher before you call it.",
      inputSchema: { lineId: id("line"), name: z.string().optional().describe("The new name, unique within the curriculum."), owners: z.array(z.string()).optional().describe("Every owner's username, at most 30.") },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ lineId, name, owners }, req) => {
        const row = await owned(req, lineId);
        const admin = await actsAsAdmin(req);
        return view(req, recorded(db, { kind: "curriculum", id: row.curriculum_id }, byTool(req), () => updateLine(db, row.id, { name, owners }, { admin })));
      },
    }),
    tool({
      name: "delete_line",
      title: "Delete a line",
      description:
        "Deletes a line (German Vorlage) with its competences, what its blocks cover, its ticks and its places. This cannot be undone. Refused for the curriculum's default line, and for a line a class follows, naming the classes: let them follow another line first (set_class_line). " +
        "A competence no other line and no class's copy holds goes with it, and with it its ticks on gradebook columns and results. A class that was planned for itself from a copy of it keeps its copy. " +
        "Yours to call as an owner of the line or as an admin. Name the line to the teacher and call it only after they agreed.",
      inputSchema: { lineId: id("line") },
      annotations: destroys,
      handler: async ({ lineId }, req) => {
        const row = await owned(req, lineId);
        return recorded(db, { kind: "curriculum", id: row.curriculum_id }, byTool(req), () => deleteLine(db, row.id));
      },
    }),
    tool({
      name: "set_default_line",
      title: "Set a curriculum's default line",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Sets the default line (German Vorlage) of the regulation the line belongs to: the line every class follows that the regulation holds for, that chose none and is not planned for itself. Where a curriculum holds several regulations, each has a default line of its own. `lineId: null` leaves a regulation without one - such classes then stand where the school places the blocks and owe no competence. " +
        "It changes what those classes' courses owe at once. Answers `defaultLineId`. Tell the admin which classes follow it then (list_lines) before you call it.",
      inputSchema: { curriculumId: id("curriculum"), lineId: id("line").nullable().describe("A line of the curriculum, or null for none."), regulationId: regulationArg("With `lineId: null`: the regulation that is to have no default line.") },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ curriculumId, lineId, regulationId }, req) => recorded(db, { kind: "curriculum", id: curriculumId }, byTool(req), () => setDefaultLine(db, curriculumId, lineId, { regulationId: regulationId ?? null })),
    }),
    tool({
      name: "rename_curriculum",
      title: "Change a curriculum's names",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Changes the `name`, the `fullName`, or both of one curriculum and nothing else of it: its blocks, items, lines, competences and ticks are untouched. A name that is empty, over 80 characters or taken, and a full name over 120 characters, are refused. Answers `id`, `name` and `fullName`.",
      inputSchema: { curriculumId: id("curriculum"), name: z.string().optional().describe("The new name, unique, at most 80 characters: the subject, e.g. WMC."), fullName: z.string().optional().describe("The subject's full name, at most 120 characters; may be empty.") },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ curriculumId, name, fullName }, req) => {
        const renamed = recorded(db, { kind: "curriculum", id: curriculumId }, byTool(req), () => renameCurriculum(db, curriculumId, { name, fullName }));
        return { id: renamed.id, name: renamed.name, fullName: renamed.fullName };
      },
    }),
  ];
}

