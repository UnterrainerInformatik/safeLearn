/**
 * Study programmes and the class curriculum over MCP (`mcp-planning-tools`,
 * "Study programmes over MCP", "The class curriculum over MCP"), over the
 * services the board's routes call (`routes-board.js`) and with their gates:
 * the programmes and the needs are an admin's, a line is its owners' and an
 * admin's, a class's planning of a subject is an admin's and that of the
 * teacher the timetable names in the subject.
 *
 * Every answer writes a semester as the two numbers `grade` and `semester`
 * or as a grade and `WS` or `SS` (`4 SS`), never as `4.1`: that is how legal
 * competences are numbered.
 */

import { z } from "zod";

import { boardClass, boardOf } from "../class-board.js";
import { needsOf, needStates, placesOf, semesterLabel, setBlockNeeds, setLineBlock, setLineBlockUse } from "../class-curriculum.js";
import { missingOf } from "../competences.js";
import { ForbiddenError, InvalidInputError, NotFoundError } from "../classes.js";
import { curriculumOfBlock } from "../curriculum.js";
import { classScope, identityOf } from "../gate.js";
import { followLine, lineRow, mayChangeClass, namedOwners } from "../lines.js";
import { recorded } from "../planning-marks.js";
import { deleteProgramme, getProgramme, listProgrammes, setProgramme } from "../programmes.js";
import { layersText, lineAddressing } from "./lines.js";
import { competenceViews, destroys, id, reads, writes } from "./shared.js";

const lessonsArg = z.array(z.number().int()).describe("The weekly lessons of the grades 1 to 5 as the table of lessons names them, five whole numbers from 0 to 20, e.g. [0, 0, 0, 3, 3]; 0 is a grade the subject is not taught in, and at least one is above 0.");

/** A block of the board as the tools answer it: both places as numbers and as words, and for a class what is held and assessed. */
function blockView(block, shown) {
  const { school, grade, semester, moved, held, assessed, competences, by, at, ...rest } = block;
  // A block of the school's standard the layer teaches elsewhere, and an offered block the layer takes, wherever.
  const place = moved || (rest.offered && rest.used) ? { grade, semester, label: semesterLabel({ grade, semester }), ...(by === undefined ? {} : { by, at }) } : null;
  return {
    ...rest,
    school: { ...school, label: semesterLabel(school) },
    // Where the layer shown teaches it when that departs from the school: a class's own copy or the line it follows, or the line shown.
    ...(shown.kind === "class" ? { class: place } : shown.kind === "line" ? { line: place } : {}),
    competences,
    ...(held ? { held } : {}),
    ...(assessed !== undefined ? { assessed } : {}),
  };
}

/** Needs with the titles of both blocks and where each stands in the layer shown. */
function needViews(board, list) {
  const blocks = new Map(board.subjects.flatMap((subject) => [...subject.blocks, ...subject.left, ...subject.offers].map((block) => [block.id, { ...block, subject: subject.name }])));
  for (const block of board.outside) blocks.set(block.id, { id: block.id, title: block.title, subject: block.name });
  const side = (blockId) => {
    const block = blocks.get(blockId);
    return { blockId, title: block?.title ?? null, subject: block?.subject ?? null, ...(block?.grade ? { grade: block.grade, semester: block.semester, label: semesterLabel(block) } : {}) };
  };
  return list.map((need) => ({ block: side(need.blockId), needs: side(need.needsId), ...(need.reason ? { reason: need.reason } : {}) }));
}

/** The competences missing in a layer as the tools answer them: `label`, `name` and the blocks that cover each and are not used, with `reason`. */
export const missingViews = (missing) => missing.map(({ id: competenceId, label, name, blocks }) => ({ id: competenceId, label, name, blocks }));

const placeArgs = {
  grade: z.number().int().optional().describe("The grade (Schulstufe, 1 to 5) the block is taught in there. With `use: true` for an offered block: where it is taken; left out, where it is meant for."),
  semester: z.number().int().optional().describe("1 for the winter semester (WS), 2 for the summer semester (SS)."),
  school: z.boolean().optional().describe("true: back to the school's place; `grade` and `semester` are not needed. For an offered block it gives the block back, as `use: false` does."),
  use: z
    .boolean()
    .optional()
    .describe("Whether the layer teaches the block at all. true: takes an offered block - in `grade` and `semester` when sent, else where it is meant for - and teaches a block it left out again. false: gives an offered block back, and leaves a block of the school's standard out. Nothing of the block, of what it covers or of its ticks is removed either way."),
};

const useText =
  "A curriculum also holds offered blocks (German Angebot), which the school's standard does not teach: with `use: true` the layer takes one, in `grade` and `semester` when you send them, else where it is meant for. " +
  "With `use: false` it gives an offered block back, and leaves a block of the school's standard out (German weglassen): the block is then not taught there - no course is shown it, its pages do not count as not planned, and the competences only it covers are not owed but told as `missing`. " +
  "`use: true` teaches a block left out again, where the layer had it. Neither removes anything: the block's items, what it covers in the layer, the ticks, held lessons and assessments stay. " +
  "The answer says `used`, whether the layer then teaches the block, `missing`, the competences no used block covers because of this block (`label`, `name`, and `blocks` with `reason` `left` or `notTaken`), and `openNeeds`, the needs it leaves open: a block the layer uses that needs one it does not use. Being missing refuses nothing.";

/** What a class follows in a subject: the line, or for a class planned for itself its own copy with since when and copied from which line. */
function followsView({ line, chosen, own }) {
  if (own) return { line: { id: line.id, name: null, owners: [] }, chosen, own, since: line.cutAt ?? null, copiedFrom: line.copiedFrom ?? null };
  return { line: line ? { id: line.id, name: line.name, owners: line.owners } : null, chosen, own };
}

/** A line as a board names it for a subject. */
const lineName = (line) => (line ? { id: line.id, name: line.name, owners: line.owners, default: line.default ?? false } : null);

export function programmeTools(db, { tool, seen, directory }) {
  const address = lineAddressing(db, { seen, directory });
  const { whoOf } = address;
  /** The class of a board, as far as the caller sees it. */
  const classOf = async (req, classId) => boardClass(db, await seen(req, "class", classId));
  /** The class of a write to its planning of a curriculum, refused unless the caller changes it. */
  const layerOf = async (req, classId, curriculumId) => {
    const klass = await classOf(req, classId);
    if (!getProgramme(db, klass.programme.id).subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    if (!mayChangeClass(db, await whoOf(req), klass.cohort, curriculumId)) throw new ForbiddenError("exam.errors.classCurriculum.notYours");
    return klass;
  };
  /** Where a block stands after a write, as the tools answer it. */
  const programmeOf = (classId) => boardClass(db, classId).programme.id;
  const placed = (place) => {
    const { id: placedId, title, grade, semester, school, moved, offered, used } = place;
    return { id: placedId, title, grade, semester, label: semesterLabel(place), school: { ...school, label: semesterLabel(school) }, moved, offered, used };
  };
  /** Writes a block's place, its use, or both, in line `lineId`: `use` first, so that an offered block is taken where `grade` and `semester` say. */
  const writeBlock = (lineId, blockId, { grade, semester, school, use }, options) => {
    const place = grade === undefined && semester === undefined ? null : { grade, semester };
    if (use !== undefined) return setLineBlockUse(db, lineId, blockId, use, { ...options, place: use ? place : null });
    // Neither a place nor the way back: nothing is meant.
    if (school !== true && place === null) throw new InvalidInputError("exam.errors.classCurriculum.place");
    return setLineBlock(db, lineId, blockId, school === true ? null : place, options);
  };
  /** What a write to a block tells of the layer `lineId` afterwards: `used`, the competences missing by the block, and the needs it leaves open. */
  const useTold = (curriculumId, lineId, blockId) => {
    const places = placesOf(db, curriculumId, lineId);
    const block = places.get(blockId);
    const side = (each) => ({ blockId: each, title: places.get(each).title });
    const open = needStates(places, needsOf(db, [curriculumId])).unused.filter((need) => need.blockId === blockId || need.needsId === blockId);
    return {
      used: block.used,
      missing: block.used ? [] : missingViews(missingOf(db, curriculumId, lineId).filter((each) => each.blocks.some((unused) => unused.id === blockId))),
      openNeeds: open.map((need) => ({ block: side(need.blockId), needs: side(need.needsId), reason: need.reason })),
    };
  };
  return [
    tool({
      name: "list_programmes",
      title: "List study programmes",
      description:
        "Lists the study programmes (Schularten) of the school by name: `id`, `name` (e.g. Informatik), `code` (the letters its classes' names end in, e.g. `hif` for 5chif), `source` (the regulation it is taken from) and `subjects`, " +
        "the number of subjects of its table of lessons. A programme belongs to no school year; a class belongs to the programme whose code is its name without the leading digit and the one letter after it.",
      inputSchema: {},
      annotations: reads,
      handler: async () => ({ programmes: listProgrammes(db) }),
    }),
    tool({
      name: "get_programme",
      title: "Get a study programme",
      description:
        "Returns one study programme: `name`, `code`, `source`, its `subjects` in the order of the regulation's table of lessons - each a curriculum with `curriculumId`, `name`, `fullName` and `lessons`, the weekly lessons of the grades 1 to 5 " +
        "(0: not taught in that grade) - and `classes`, the classes of the current school year that belong to it, as far as you see them (`id`, `name`, `grade`). Read a subject's blocks with get_class_curriculum or get_curriculum, and its lines with list_lines.",
      inputSchema: { programmeId: id("programme") },
      annotations: reads,
      handler: async ({ programmeId }, req) => {
        const programme = getProgramme(db, programmeId, await classScope(db, req));
        return { ...programme, classes: programme.classes.map(({ id: classId, name, grade }) => ({ id: classId, name, grade })) };
      },
    }),
    tool({
      name: "set_programme",
      title: "Write a study programme",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Writes a study programme as a whole: without `programmeId` it creates one and answers its id, with it it replaces that programme's name, code, source and subjects by what you send. " +
        "`subjects` are the curricula of its table of lessons in the regulation's order, each with the weekly lessons of the grades 1 to 5; create a subject's curriculum first (set_curriculum) and name it by its id. " +
        "A curriculum may stand in several programmes, in one at most once. All or nothing: a name or code that is empty, malformed or taken, a curriculum that does not exist or is named twice, lessons that are no five whole numbers from 0 to 20 " +
        "or a subject taught in no grade stores nothing, and the refusal names every refused part. Changing the code changes which classes belong to the programme. A subject you leave out leaves the programme; its curriculum stays. " +
        "Show the admin what you will write before you call it.",
      inputSchema: {
        programmeId: id("programme").optional().describe("The programme to replace; leave it out to create one."),
        name: z.string().describe("The programme's name, unique, 1 to 80 characters, e.g. Informatik."),
        code: z.string().describe("The letters its classes' names end in, 2 to 16 lowercase letters and digits, unique, e.g. hif."),
        source: z.string().optional().describe("The regulation it is taken from, at most 300 characters, e.g. BGBl. II Nr. 262/2015 idF 383/2021, Anlage 1.10. Left out: stays as it is."),
        subjects: z.array(z.object({ curriculumId: id("curriculum"), lessons: lessonsArg })).describe("Every subject of the table of lessons, in its order."),
      },
      annotations: { ...writes, idempotentHint: true },
      handler: async (args, req) => getProgramme(db, setProgramme(db, args, { username: identityOf(req) }), await classScope(db, req)),
    }),
    tool({
      name: "delete_programme",
      title: "Delete a study programme",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Deletes a study programme with its table of lessons. No curriculum goes with it: its subjects' curricula, their blocks and lines and what classes planned for themselves stay; " +
        "its classes have no board until a programme carries their code again. Name the programme to the admin and call it only after they agreed.",
      inputSchema: { programmeId: id("programme") },
      annotations: destroys,
      handler: async ({ programmeId }) => deleteProgramme(db, programmeId),
    }),
    tool({
      name: "get_class_curriculum",
      title: "Get the curriculum of a class or a line over all subjects",
      description:
        `Returns the board of a study programme: for the school's standard (\`programmeId\`), with \`lineId\` for one line (German Vorlage) of one of its subjects, or with \`classId\` for one class over all its school years. ${layersText} ` +
        "The board of a line shows the line's subject as the line has it and every other subject as the school has it. On the board of a class each subject is read in the line the class follows there, or in the class's own copy. " +
        "`subjects` are the programme's in order, each with `curriculumId`, `name`, `fullName`, `lessons` (weekly lessons of the grades 1 to 5, 0: not taught), `lines` (the subject's lines: `id`, `name`, `owners`, `default`), `defaultLineId` and its `blocks`: `id`, `title`, `school` (`grade`, `semester`, `label` such as `4 SS`), " +
        "for a class `class` and for a line `line` - the `grade`, `semester` and `label` it is taught in there when that departs from the school, with `by` and `at`, else null -, `outside` when the block stands in a grade without lessons, `items`, and `competences`, the ids the block covers in the layer shown. " +
        "`blocks` are those the layer shown teaches; each says `offered` (true: a block outside the school's standard that the layer takes; its `school` is the place it is meant for, and `line` or `class` where it is taken) and `used: true`. " +
        "`left` are the blocks of the school's standard the layer leaves out, and `offers` the offered blocks it does not take - on the school's standard every offered block -, both told as blocks with `used: false`. " +
        "`unusedNeeds` lists the blocks the layer uses that need a block it does not use, with `reason` (`left`: left out, `notTaken`: offered and not taken). " +
        "For a class each subject also says `follows`: `line` (`id`, `name`, `owners`; null when the curriculum has no default line and the class chose none), `chosen` (false: it follows the default line because it chose none), `own` - true when the class is planned for itself: `line` is then its own copy (`name` null), with `since`, when it was cut loose, and `copiedFrom`, the line its copy was made from (`id`, `name`; `gone` once that line is deleted) -, " +
        "and `proposed`, the lines of the teachers the timetable names in the subject there. " +
        "`needs` lists what blocks need (`block` and `needs`, each with `blockId`, `title`, `subject` and where it stands in the layer shown); `beforeNeeds`, the blocks that stand in an earlier semester than a block they need, and `sameSemester`, those in the same one. " +
        "For a class, each block carries `held` (`done` of `total` pages and online tests the class's lesson logs hold as held by `date`, in any of its school years, and `state`: `all`, `some`, `none`, `open` once the block's semester is over for the class, `empty`) " +
        "and `assessed` (the same for the competences it covers, by gradebook columns dated up to `date`; null for a block that covers none); `years` names the class's school year of each grade (`25/26`). " +
        "With `curriculumId` the answer also holds that subject's `legalCompetences` and `competences` as the layer shown has them: each competence with `label`, `name` and `blocks`, the ids of the blocks that cover it; for a class planned for itself `changed` with `lineName`, the wording of the line its copy was made from, when the copy words it differently, and `own` for one only the class holds. " +
        "With `curriculumId` the answer also holds `missing`: the competences of the layer shown that no block it uses covers, each with `label`, `name` and `blocks`, the blocks that cover it there and are not used, each with `reason`. " +
        "The school's standard holds no competences: there `competences` is empty, and `defaultLineId` names the line to read instead. " +
        "`may` says what you can change: `school` (the school's standard and the needs, an admin's) and `subjects`, the curricula you change in the layer shown. " +
        "A semester is always a grade and WS or SS, or the numbers `grade` and `semester` (1: WS, 2: SS) - never `4.1`, which is a legal competence's number.",
      inputSchema: {
        programmeId: id("programme").optional().describe("The programme whose board to read. Not needed with `classId`; needed with `lineId` when the line's curriculum is a subject of several programmes."),
        lineId: id("line").optional().describe("A line (list_lines): the board of its subject's programme as the line has it, instead of the school's standard."),
        classId: id("class").optional().describe("A class you see: its board instead of the school's standard."),
        curriculumId: id("curriculum").optional().describe("A subject of the programme: also return its legal competences and competences."),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").optional().describe("For a class: the key date held and assessed are told by. Left out: today."),
      },
      annotations: reads,
      handler: async ({ programmeId, lineId, classId, curriculumId, date }, req) => {
        if (programmeId === undefined && classId === undefined && lineId === undefined) throw new NotFoundError("exam.errors.programmes.none");
        const klass = classId === undefined ? null : await classOf(req, classId);
        // A line without a programme named: the first programme that holds its curriculum.
        const ofLine = klass || lineId === undefined || programmeId !== undefined ? null : (db.prepare("SELECT s.programme_id AS id FROM programme_subject s JOIN programme p ON p.id = s.programme_id WHERE s.curriculum_id = ? ORDER BY p.name COLLATE NOCASE LIMIT 1").get(lineRow(db, lineId).curriculum_id)?.id ?? null);
        if (!klass && lineId !== undefined && programmeId === undefined && ofLine === null) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
        const board = boardOf(db, { programmeId: programmeId ?? ofLine, classId: klass?.id ?? null, lineId: klass ? null : (lineId ?? null), date: date ?? null }, await whoOf(req), { people: address.people() });
        if (curriculumId !== undefined && !board.subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
        const { subjects, states, outside: _outside, shown, line: _line, programmes: _programmes, lines: _lines, ...rest } = board;
        return {
          ...rest,
          shown: shown.kind === "class" ? { kind: "class", classId: shown.classId, name: shown.name, grade: shown.grade, years: shown.years.map(({ grade, name, yearId, closed }) => ({ grade, name, held: yearId !== null, closed })) } : shown,
          subjects: subjects.map(({ blocks, left, offers, missing, legalCompetences, competences, family: _family, lines, follows, proposed, lineId: _layer, mine: _mine, ...subject }) => ({
            ...subject,
            lines: lines.map(lineName),
            ...(follows ? { follows: followsView(follows), proposed: proposed.map(lineName) } : {}),
            blocks: blocks.map((block) => blockView(block, shown)),
            left: left.map((block) => blockView(block, shown)),
            offers: offers.map((block) => blockView(block, shown)),
            ...(subject.curriculumId === curriculumId ? { legalCompetences: competenceViews(legalCompetences), competences: competenceViews(competences), missing: missingViews(missing) } : {}),
          })),
          needs: needViews(board, board.needs),
          beforeNeeds: needViews(board, states.before),
          sameSemester: needViews(board, states.same),
          unusedNeeds: needViews(board, states.unused),
        };
      },
    }),
    tool({
      name: "set_class_block",
      title: "Place a block for a class",
      description:
        "Changes the planning of one class - not the school's standard, no line and no other class: places a block of a subject of the class's programme in a `grade` and `semester` for that class over all its school years, as dragging its brick on the class's board does, " +
        "or with `school: true` returns it to the school's place. A class that still follows a line (German Vorlage) is cut loose by the call: it gets its own copy of what it followed and follows that line no more; the answer says so in `cutLoose`, with the line it followed. " +
        "Only the departure is stored: a place that is the school's takes it back. The block itself - its items, lesson plans and needs - is unchanged; " +
        "the class's course of that grade then works on the block (its lesson log's panel lists it, the competences it covers are owed there), and the course of the grade it left does not. " +
        "Yours to call as an admin, or as a teacher who sees the class and whom the timetable of the class's current school year names in a lesson of that subject; refused otherwise, and for a grade the programme names no lessons of the subject for. " +
        `${useText} \`use\` for a class that still follows a line cuts the class loose, as a place does. ` +
        "A semester is told as `5 WS` or `4 SS` (`label`), never as `4.1`, which is a legal competence's number. Answers `block` with where it stands for the class (`grade`, `semester`, `label`, `school`, `moved`, `offered`, `used`), `used`, `missing`, `openNeeds`, `cutLoose` and `beforeNeeds`, the blocks that then stand before what they need. Ask the teacher before you call it.",
      inputSchema: { classId: id("class"), blockId: id("block"), ...placeArgs },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ classId, blockId, ...place }, req) => {
        const curriculumId = curriculumOfBlock(db, blockId);
        const written = await address.write(req, { classId, curriculumId }, (lineId) => writeBlock(lineId, blockId, place, { programmeId: programmeOf(classId), username: identityOf(req) }));
        const board = boardOf(db, { classId: written.klass.id }, await whoOf(req));
        return { block: placed(written.answer), ...useTold(curriculumId, written.lineId, blockId), cutLoose: written.cutLoose, beforeNeeds: needViews(board, board.states.before) };
      },
    }),
    tool({
      name: "set_line_block",
      title: "Place a block in a line",
      description:
        "Changes one line (German Vorlage) - not the school's standard and no other line: places a block of the line's curriculum in a `grade` and `semester` for that line, or with `school: true` returns it to the school's place. Every class that follows the line is taught the block there at once; a class planned for itself is untouched. " +
        "Only the departure is stored. Yours to call as an owner of the line or as an admin; refused otherwise, naming the owners, and for a grade no study programme names lessons of the subject for. " +
        `${useText} ` +
        "Answers `block` with where it stands in the line (`grade`, `semester`, `label`, `school`, `moved`, `offered`, `used`), `used`, `missing`, `openNeeds` and `line`. Ask the teacher before you call it, naming the classes that follow the line (list_lines).",
      inputSchema: { lineId: id("line"), blockId: id("block"), ...placeArgs },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ lineId, blockId, ...place }, req) => {
        const curriculumId = curriculumOfBlock(db, blockId);
        const written = await address.write(req, { lineId, curriculumId }, (line) => writeBlock(line, blockId, place, { username: identityOf(req) }));
        return { line: written.line, block: placed(written.answer), ...useTold(curriculumId, written.lineId, blockId) };
      },
    }),
    tool({
      name: "set_class_line",
      title: "Let a class follow a line",
      description:
        "Lets one class over all its school years follow a line (German Vorlage) of one curriculum: its courses of that subject then read the line's competences, what its blocks cover, its ticks and its places. For a class that follows a line this takes effect at once. " +
        "A class planned for itself holds its own copy: without `confirm` the call changes nothing and answers `followed: false` with `loses` - `competences`, those only the class holds, each with `ticks`, the number of its ticks on gradebook columns and results that would go, `places`, the blocks the class places elsewhere than the line does, and `blocks`, those the class takes or leaves out otherwise than the line (`own` and `line`: whether the class's copy and the line use the block; `offered`). " +
        "Show that to the teacher, and call it again with `confirm: true` only after they agreed: the class's copy is dropped and cannot be brought back. " +
        "Yours to call as an admin, or as a teacher who sees the class and whom the timetable names in that subject there. Answers `followed` and `line`.",
      inputSchema: { classId: id("class"), curriculumId: id("curriculum"), lineId: id("line"), confirm: z.boolean().optional().describe("true: drop the class's own copy and follow the line. Needed only for a class planned for itself.") },
      annotations: destroys,
      handler: async ({ classId, curriculumId, lineId, confirm }, req) => {
        const klass = await layerOf(req, classId, curriculumId);
        const by = { username: identityOf(req), via: "mcp" };
        const answer = recorded(db, { kind: "curriculum", id: curriculumId }, by, () => followLine(db, klass.cohort, curriculumId, lineId, { confirm: confirm === true }, by));
        return { ...answer, line: { id: answer.line.id, name: answer.line.name, owners: namedOwners(answer.line.owners, address.people()) } };
      },
    }),
    tool({
      name: "set_block_needs",
      title: "Set what a block needs",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Changes the school's standard, for every class: replaces the blocks a block needs before it can start by `needs`, block ids of its own or of any other curriculum (get_class_curriculum, get_curriculum); an empty list removes them all. " +
        "A block cannot need itself, and a need that would close a circle is refused with the blocks of the circle. Needs move no block: the boards tell where a block stands before what it needs or in the same semester. " +
        "Answers the block's `needs` and, for the school's standard, `beforeNeeds`, the needs that stand the wrong way round.",
      inputSchema: { blockId: id("block"), needs: z.array(z.number().int().positive()).max(50).describe("The ids of every block it needs.") },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ blockId, needs }, req) => {
        const curriculumId = curriculumOfBlock(db, blockId);
        const kept = setBlockNeeds(db, blockId, needs, { username: identityOf(req) });
        // Where they stand on the school's standard, over every curriculum a need of this block touches.
        const all = needsOf(db).filter((need) => need.blockId === blockId || need.needsId === blockId);
        const curricula = new Set([curriculumId, ...all.flatMap((need) => [curriculumOfBlock(db, need.blockId), curriculumOfBlock(db, need.needsId)])]);
        const places = new Map([...curricula].flatMap((each) => [...placesOf(db, each)]));
        const name = db.prepare("SELECT name FROM curriculum WHERE id = ?");
        const side = (each) => ({ blockId: each, title: places.get(each).title, subject: name.get(curriculumOfBlock(db, each)).name, grade: places.get(each).grade, semester: places.get(each).semester, label: semesterLabel(places.get(each)) });
        const view = (list) => list.map((need) => ({ block: side(need.blockId), needs: side(need.needsId) }));
        return { blockId, needs: kept.map(side), beforeNeeds: view(needStates(places, all).before) };
      },
    }),
  ];
}
