/**
 * Study programmes and the class curriculum over MCP (`mcp-planning-tools`,
 * "Study programmes over MCP", "The class curriculum over MCP"), over the
 * services the board's routes call (`routes-board.js`) and with their gates:
 * the programmes, their regulations and the needs are an admin's, a line is its owners' and an
 * admin's, a class's planning of a subject is an admin's and that of the
 * teacher the timetable names in the subject.
 *
 * Every answer writes a semester as the two numbers `grade` and `semester`
 * or as a grade and `WS` or `SS` (`4 SS`), never as `4.1`: that is how legal
 * competences are numbered.
 */

import { z } from "zod";

import { boardClass, boardOf, boardRanges } from "../class-board.js";
import { blockOf } from "../curriculum.js";
import { itemUseOf, needsOf, needStates, pageTitle, placesOf, semesterLabel, setBlockNeeds, setLineBlock, setLineBlockUse, setLineItemUse } from "../class-curriculum.js";
import { missingOf } from "../competences.js";
import { ForbiddenError, InvalidInputError, NotFoundError, viennaToday } from "../classes.js";
import { forecastOfClass, forecastOfProgramme } from "../coverage-forecast.js";
import { curriculumOfBlock } from "../curriculum.js";
import { floorOfCurriculum, floorOfProgramme } from "../floor.js";
import { classScope, identityOf } from "../gate.js";
import { changeLineFrom, checkChangeDay, followLine, lineRow, mayChangeClass, moveLineChange, namedOwners, takeBackLineChange } from "../lines.js";
import { compareLine } from "../takeover.js";
import { recorded } from "../planning-marks.js";
import { deleteProgramme, getProgramme, listProgrammes, setProgramme } from "../programmes.js";
import { deleteRegulation, planStart, setStartingYear, startRegulations } from "../regulations.js";
import { layersText, lineAddressing, regulationsText } from "./lines.js";
import { competenceViews, destroys, id, reads, writes } from "./shared.js";

/** A day as a tool argument. */
const dayArg = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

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

/** A brick of an earlier line of a class (`line-takeover`): the block as that line had it, with `ofLine`, the line's name (null for the class's own planning then) and the day its stretch ended. */
function pastView({ ofLine, inChange, ...block }, shown) {
  return { ...blockView(block, shown), grade: block.grade, semester: block.semester, label: semesterLabel(block), ofLine: { name: ofLine.name, own: ofLine.own, until: ofLine.until }, ...(inChange ? { inChange: true } : {}) };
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

const pageItemsArg = z
  .array(
    z.object({
      path: z.string().optional().describe("A page of the block by its corpus path, as get_curriculum reads it."),
      setupId: z.number().int().positive().optional().describe("Instead of `path`: an online test of the block by its `setupId`, from get_curriculum."),
    })
  )
  .min(1)
  .max(200)
  .describe("The pages ({ path }) and online tests ({ setupId }) of the block the call is about, 1 to 200. One the block does not hold refuses the whole call.");
const pageUseArg = z
  .boolean()
  .describe("true: the layer takes each offer named and uses each page of the standard it left out again. false: it gives each offer back and leaves each page of the standard out. Nothing is removed either way.");

const pagesText =
  "Within a block, a page and an online test are part of the standard or an offer (German Angebot; `offered` in get_curriculum). Every teacher may add an offer to a block (set_curriculum, `offered: true` on the item), and an offer counts for a course only once the line its class follows takes it. " +
  "With `use: true` the layer takes the offers among `items` and uses the pages of the standard it had left out again; with `use: false` it gives offers back and leaves pages of the standard out (German weglassen). " +
  "A page the layer does not use counts for nothing in its courses: it is not told as not planned yet, is no part of what a block is held by (get_class_curriculum `held`, compare_class_line), creates no graded work and asks for no test of a test slide; the lesson log still shows it, named, and it can be written into a lesson. " +
  "Nothing is removed by it: the item, its note, its ticks, its setup, held lessons, gradebook columns and results stay, and the block covers what it covered. " +
  "All or nothing: a page or an online test the block does not hold stores nothing, and the refusal names it. " +
  "Answers `block` (`id`, `title`) and `items`, each item sent with `path` or `setupId`, `name`, `offered`, `used` - whether the layer then uses it - and `reason` (null when used, `left` or `notTaken`).";

/** A class's stretches in a subject as the tools answer them: `from` and `until` as days or null, the line's id and name or `own` for the class's own planning, the line a copy was made from, and for a stretch that ended `ended` with `copiedAt`, the day its copy was made. */
const historyView = (history) =>
  history.map(({ from, until, lineId, name, own, copiedFrom, closed, closedAt }) => ({ from, until, lineId, name, own, copiedFrom: copiedFrom ?? null, ended: closed, ...(closed ? { copiedAt: closedAt } : {}) }));

/** What a class follows in a subject: the line, or for a class planned for itself its own copy with since when and copied from which line; and its stretches. */
function followsView({ line, chosen, own, history, otherRegulation }) {
  const stretches = { ...(history ? { history: historyView(history) } : {}), ...(otherRegulation ? { otherRegulation } : {}) };
  if (own) return { line: { id: line.id, name: null, owners: [] }, chosen, own, since: line.cutAt ?? null, copiedFrom: line.copiedFrom ?? null, ...stretches };
  return { line: line ? { id: line.id, name: line.name, owners: line.owners } : null, chosen, own, ...stretches };
}

/** A line as a board names it for a subject. */
const lineName = (line) => (line ? { id: line.id, name: line.name, owners: line.owners, default: line.default ?? false } : null);

export function programmeTools(db, { tool, seen, directory, periods }) {
  const address = lineAddressing(db, { seen, directory });
  const { whoOf } = address;
  /** The class of a board, as far as the caller sees it. */
  const classOf = async (req, classId) => boardClass(db, await seen(req, "class", classId));
  /** The class of a write to its planning of a curriculum, refused unless the caller changes it. */
  const layerOf = async (req, classId, curriculumId) => {
    const klass = await classOf(req, classId);
    if (!getProgramme(db, klass.programme.id, null, { entry: klass.cohort.entry }).subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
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
  /** The pages and online tests of a block as the tools answer them: `path` or `setupId`, `name`, whether it is an offer there, whether the layer uses it, and why not. */
  const pageViews = (list) => list.map(({ path, setupId, offered, used, reason }) => ({ path, setupId, name: pageTitle(db, { path, setupId }), offered, used, reason }));
  /** A subject's blocks with `pages`, what layer `lineId` uses of each (`block-page-offers`, `itemUseOf`); a block an earlier line of the class draws is read in that line. */
  const withPages = (curriculumId, lineId) => {
    const read = new Map();
    const useOf = (layer) => {
      if (!read.has(layer)) read.set(layer, itemUseOf(db, curriculumId, layer));
      return read.get(layer);
    };
    return (block, ofLine = null) => ({ ...block, pages: pageViews(useOf(ofLine?.lineId ?? lineId ?? null).get(block.id) ?? []) });
  };
  /** Takes or leaves pages of a block in the layer a tool names, and what the layer then uses of them. */
  const writePages = async (req, layer, blockId, items, use) => {
    const curriculumId = curriculumOfBlock(db, blockId);
    const written = await address.write(req, { ...layer, curriculumId }, (lineId) => setLineItemUse(db, lineId, blockId, items, use, { username: identityOf(req) }), { blockId });
    return { written, told: { block: { id: blockId, title: blockOf(db, blockId).title }, items: pageViews(written.answer) } };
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
        "(0: not taught in that grade) - and `classes`, the classes of the current school year that belong to it, as far as you see them (`id`, `name`, `grade`). " +
        "A programme holds one table of lessons (German Stundentafel) per starting year: where it holds more than one, `tables` lists them, the first one first, each with `id`, `from` (the calendar year its first classes start grade 1 in; null for the first), `until` (null: open), `source` and `subjects`, and each class says in `tableId` which one holds for it; " +
        "`subjects` are then those of any table with the lessons of the newest that holds them, and `source` the newest's. Read a subject's blocks with get_class_curriculum or get_curriculum, and its lines with list_lines.",
      inputSchema: { programmeId: id("programme") },
      annotations: reads,
      handler: async ({ programmeId }, req) => {
        const programme = getProgramme(db, programmeId, await classScope(db, req));
        return { ...programme, classes: programme.classes.map(({ id: classId, name, grade, tableId }) => ({ id: classId, name, grade, ...(tableId === undefined ? {} : { tableId }) })) };
      },
    }),
    tool({
      name: "check_competence_floor",
      title: "Check the floor: at least one competence per legal competence",
      description:
        "Tells what is below the floor in the lines (German Vorlage) of a curriculum and in the classes planned for themselves. The floor: in every line, each legal competence (Gesetzes-Kompetenz) of the curriculum needs at least one competence (Kernkompetenz), and a block the line uses has to cover at least one of them. " +
        "Name ONE of `programmeId` - every subject of that study programme, in the order of its table of lessons - or `curriculumId` - that curriculum alone; a call with neither or both is refused. " +
        "Each curriculum answers `id`, `name`, `fullName`, `legalCompetences` (their number), `hasLine`, `regulations`, `lines` and `classes`. A line is held to the legal competences of the regulation (German Verordnung) it belongs to and to no others: `regulations` lists the curriculum's, the newest first, each with `id`, `from` and `until` (the years its classes start grade 1 in), `legalCompetences` (their number) and `hasLine`; " +
        "every line and class names its own in `regulationId`, and the curriculum's own number is that of the regulation for the classes that start now. `lines` are its teachers' lines, the default line of each regulation first: `id`, `name`, `owners`, `default`, `classes` (the classes that follow it, as far as you see them) and `followed` (whether any class follows it at all; a line nobody follows is a draft). " +
        "`classes` are the classes planned for themselves in it today that have a class in the current school year, as far as you see them: `classId`, `name`, `lineId` (their own copy) and `copiedFrom`, the line the copy was made from. " +
        "Each line and class carries the two findings, named apart: `withoutCompetence`, the legal competences under which it holds no competence (`id`, `number` such as 5.3, `name`, `grade`), and `notCarried`, the legal competences that have competences none of which a block in use covers, each with its `competences` (`id`, `label`, `name`) and per competence `blocks`: " +
        "the blocks that cover it and are not used, with `reason` `left` (a block of the school's standard the line leaves out) or `notTaken` (an offered block it does not take); an empty `blocks` means no block covers that competence yet. One covered competence is enough: a legal competence with one carried and three missing competences is met. " +
        "Called for a programme, each legal competence listed also says `outside`: no table of lessons for classes of that regulation names lessons of the subject in the grade the regulation names for it; and `summary` counts what is below the floor: `subjects`, `lines` (lines a class follows), `classes` (classes planned for themselves) and, apart, `unfollowedLines`. " +
        "Use it to know when the work is done after entering a regulation (set_legal_competences) or building a line (set_competences, set_block_competences): both lists of the line are empty then. " +
        "Being below the floor refuses nothing: such a line is still created, copied, followed and made the default line. The tool changes nothing, is computed now, and says nothing of what a class has held or assessed - that is check_coverage_forecast, get_class_curriculum, compare_class_line and the gradebook. For every teacher.",
      inputSchema: {
        programmeId: id("programme").optional().describe("A study programme (list_programmes): the floor over all its subjects. Not together with `curriculumId`."),
        curriculumId: id("curriculum").optional().describe("One curriculum (list_curricula): its lines and the classes planned for themselves in it. Not together with `programmeId`."),
      },
      annotations: reads,
      handler: async ({ programmeId, curriculumId }, req) => {
        if ((programmeId === undefined) === (curriculumId === undefined)) throw new InvalidInputError("exam.errors.floor.which");
        const who = await whoOf(req);
        return programmeId !== undefined ? floorOfProgramme(db, programmeId, who, { people: address.people() }) : floorOfCurriculum(db, curriculumId, who, { people: address.people() });
      },
    }),
    tool({
      name: "check_coverage_forecast",
      title: "Check what a class will not be taught any more this year",
      description:
        "Tells, for the classes of the current school year, which legal competences (Gesetzes-Kompetenzen) each class covers by the end of that school year, as seen from today: from the line it follows, its lesson log and its lesson plan (Stoffplanung). " +
        "Name ONE of `programmeId` - every class of that study programme you see, with `summary` - or `classId` - that class alone, with `curriculumId` for one subject of it; a call with neither or both is refused, and so is a class of another school year. " +
        "Each class answers `classId`, `name`, `grade` and `subjects`, the curricula its courses use for which there is something to forecast (none for a class that follows no line there): `curriculumId`, `name`, `fullName`, `counts`, and " +
        "`courses`, each with `id`, `subject`, `lessonPlan` (`id`, `name`; null: none chosen) and `lessonsLeft`, the lessons that still take place until the end of the school year (null: the instance has no lesson periods). Several courses of one curriculum are told as one class. " +
        "`legal` are the legal competences a block of this year covers, each with `id`, `number` such as 4.3, `name`, `state` and `notAssessed`, the competences under it the class owes that are not assessed yet (`id`, `label`, `name`; not a warning). The states, the first that holds: " +
        "`covered` - one of its competences is assessed with a result, or was covered earlier; one is enough. `toAssess` - something of a block that covers it is held, or planned in a coming lesson, and nothing is assessed. " +
        "`noForecast` - open, and nothing can be said because a course chose no lesson plan: without one nothing is forecast, and it is NOT a warning. `notTaught` - neither held nor planned: the class is not taught it any more this year unless somebody acts. " +
        "One that is `notTaught` names `blocks`, each with `reason`: `noRoom` (its lessons of the lesson plan find no open lesson in their semester, or stand on a cancelled one; `semesters` 1 or 2), `over` (its lesson is past and not marked as held - often only the mark is missing), `notDone` (marked as not done, on purpose) or `notPlanned` (in no lesson and not in the lesson plan); " +
        "and `later`, blocks of later grades of the class that cover it too. `earlier` lists apart what is open from earlier school years (`year`, `taught`), and `unknownGrades` the grades the instance knows nothing of. " +
        "For a programme `summary` counts `classes` with a legal competence that is not taught any more and `courses` without a forecast. " +
        "How it differs from check_competence_floor: that checks the PLAN of a line, whether each legal competence has a competence and a block at all; this one checks the CLASS, what it has held, been assessed in and still has planned. What is below the floor is not repeated here. " +
        "To mend a warning: mark lessons as held or enter the pages in a coming lesson (set_lesson_log), or change the lesson plan. The tool changes nothing and is computed now. For every teacher, for the classes they see.",
      inputSchema: {
        programmeId: id("programme").optional().describe("A study programme (list_programmes): every class of it in the current school year. Not together with `classId`."),
        classId: id("class").optional().describe("One class of the current school year (list_classes). Not together with `programmeId`."),
        curriculumId: id("curriculum").optional().describe("Only with `classId`: that subject of the class alone."),
      },
      annotations: reads,
      handler: async ({ programmeId, classId, curriculumId }, req) => {
        if ((programmeId === undefined) === (classId === undefined)) throw new InvalidInputError("exam.errors.outlook.which");
        if (programmeId !== undefined && curriculumId !== undefined) throw new InvalidInputError("exam.errors.outlook.onlyClass");
        if (programmeId !== undefined) return forecastOfProgramme(db, programmeId, await whoOf(req), { periods });
        const answer = forecastOfClass(db, await seen(req, "class", classId), { periods, curriculumId: curriculumId ?? null });
        if (!answer.current) throw new InvalidInputError("exam.errors.outlook.otherYear", { name: answer.name.toUpperCase() });
        return answer;
      },
    }),
    tool({
      name: "set_programme",
      title: "Write a study programme",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Writes a study programme as a whole: without `programmeId` it creates one and answers its id, with it it replaces that programme's name and code and the source and subjects of one of its tables of lessons by what you send. " +
        "A programme with several tables (get_programme, `tables`; start_regulation makes one) is refused without `tableId`, and the refusal names them; the other tables stay as they are. " +
        "`subjects` are the curricula of its table of lessons in the regulation's order, each with the weekly lessons of the grades 1 to 5; create a subject's curriculum first (set_curriculum) and name it by its id. " +
        "A curriculum may stand in several programmes, in one at most once. All or nothing: a name or code that is empty, malformed or taken, a curriculum that does not exist or is named twice, lessons that are no five whole numbers from 0 to 20 " +
        "or a subject taught in no grade stores nothing, and the refusal names every refused part. Changing the code changes which classes belong to the programme. A subject you leave out leaves the programme; its curriculum stays. " +
        "Show the admin what you will write before you call it.",
      inputSchema: {
        programmeId: id("programme").optional().describe("The programme to replace; leave it out to create one."),
        tableId: id("table of lessons").optional().describe("The table whose source and subjects you write, from get_programme's `tables`. Needed only where the programme holds several."),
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
        "An admin's: a teacher's call is refused. Deletes a study programme with all its tables of lessons. No curriculum goes with it: its subjects' curricula, their blocks and lines and what classes planned for themselves stay; " +
        "its classes have no board until a programme carries their code again. Name the programme to the admin and call it only after they agreed.",
      inputSchema: { programmeId: id("programme") },
      annotations: destroys,
      handler: async ({ programmeId }) => deleteProgramme(db, programmeId),
    }),
    tool({
      name: "start_regulation",
      title: "Start a new regulation from a starting year on",
      gate: "admin",
      description:
        `An admin's: a teacher's call is refused. Starts a new regulation (German Verordnung) for the classes that start grade 1 in \`year\` or later, as one package: with \`programmeId\` a new table of lessons (Stundentafel) of that study programme, with \`curriculumIds\` a new regulation of each of those curricula, or both. ${regulationsText} ` +
        "Everything starts as a copy of the newest there is: the table with its subjects, lessons and source, each regulation with its legal competences, which count as the same ones as those they are copied from. Then write what is new with set_programme (`tableId`) and set_legal_competences (`regulationId`). " +
        "No line, block, competence, tick or choice of a class is made or changed: a new regulation has no line, so a class it holds for that chose none follows none there until a line is created in it (create_line with `copyOf` and `regulationId`) and made its default line (set_default_line). " +
        "A curriculum is shared by every programme that holds it, and its new regulation holds for the classes of all of them. An amendment that holds for every class at once is no new regulation: change the texts with set_legal_competences. " +
        "Without `confirm` nothing is stored and the answer says what would be: `table` and per curriculum `curricula` with `there` (it holds a regulation from that very year already and is left as it is), `copies`, `legalCompetences` (their number), `programmes` (the other programmes that hold it), " +
        "`withoutLine` (classes that started then or later and will follow no line) and `keepLine` (classes that chose a line of an older regulation and keep it); `classes` names every class something changes for. Show that to the admin and call again with `confirm: true` only after they agreed: the answer then has `started: true` and in `created` the ids, `tableId` and `regulations` (`curriculumId`, `id`). " +
        "All or nothing: refused for a year that is not after the newest starting year of the table or of a curriculum named, naming them, and with neither a programme nor a curriculum.",
      inputSchema: {
        year: z.number().int().describe("The starting year: the calendar year in which the school year begins that its first classes are in grade 1, e.g. 2028 for 2028/29."),
        programmeId: id("programme").optional().describe("The programme whose table of lessons is copied. Left out: no table."),
        curriculumIds: z.array(id("curriculum")).max(100).optional().describe("The curricula that get a new regulation (list_curricula)."),
        confirm: z.boolean().optional().describe("true: store it. Left out: only tell what it would do."),
      },
      annotations: writes,
      handler: async ({ year, programmeId, curriculumIds, confirm }, req) => {
        const input = { year, programmeId: programmeId ?? null, table: programmeId !== undefined, curriculumIds: curriculumIds ?? [] };
        return confirm === true ? { started: true, ...startRegulations(db, input, { username: identityOf(req), via: "mcp" }) } : { started: false, ...planStart(db, input) };
      },
    }),
    tool({
      name: "update_regulation",
      title: "Correct a regulation's starting year",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Changes the starting year of one regulation of a curriculum (`regulationId`) or of one table of lessons of a programme (`tableId`) - name ONE of them - to a year between those of its neighbours. The first one has none and is refused. Nothing else changes: each keeps what it holds, and a class keeps the line it chose. " +
        "Without `confirm` nothing is stored; the answer names `from`, the year it has, `year`, the one it would get, and `classes`, those that would have another regulation or table. Show that to the admin and call again with `confirm: true` after they agreed (`changed: true`). To change what a regulation holds use set_legal_competences or set_programme.",
      inputSchema: {
        regulationId: id("regulation").optional().describe("A regulation of a curriculum, from get_curriculum's `regulations`. Not together with `tableId`."),
        tableId: id("table of lessons").optional().describe("A table of lessons of a programme, from get_programme's `tables`. Not together with `regulationId`."),
        year: z.number().int().describe("The new starting year, e.g. 2029."),
        confirm: z.boolean().optional().describe("true: store it. Left out: only tell what it would change."),
      },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ regulationId, tableId, year, confirm }, req) => setStartingYear(db, { regulationId: regulationId ?? null, tableId: tableId ?? null }, year, { confirm }, { username: identityOf(req), via: "mcp" }),
    }),
    tool({
      name: "delete_regulation",
      title: "Delete a regulation or a table of lessons",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Deletes one regulation of a curriculum (`regulationId`) with its legal competences, or one table of lessons of a programme (`tableId`) with its subjects' lessons - name ONE of them. This cannot be undone. The classes it held for have the one before it again. " +
        "The first one is refused, and so is a regulation a line belongs to, a class's own copy included: the refusal names the lines and the classes. No curriculum, block or line goes with it. " +
        "Without `confirm` nothing is deleted; the answer names `count`, the number of legal competences or subjects that would go, and `classes`, those that would have another regulation or table. Show that to the admin and call again with `confirm: true` only after they agreed (`deleted: true`).",
      inputSchema: {
        regulationId: id("regulation").optional().describe("A regulation of a curriculum, from get_curriculum's `regulations`. Not together with `tableId`."),
        tableId: id("table of lessons").optional().describe("A table of lessons of a programme, from get_programme's `tables`. Not together with `regulationId`."),
        confirm: z.boolean().optional().describe("true: delete it. Left out: only tell what would go."),
      },
      annotations: destroys,
      handler: async ({ regulationId, tableId, confirm }) => deleteRegulation(db, { regulationId: regulationId ?? null, tableId: tableId ?? null }, { confirm }),
    }),
    tool({
      name: "get_class_curriculum",
      title: "Get the curriculum of a class or a line over all subjects",
      description:
        `Returns the board of a study programme: for the school's standard (\`programmeId\`), with \`lineId\` for one line (German Vorlage) of one of its subjects, or with \`classId\` for one class over all its school years. ${layersText} ` +
        "The board of a line shows the line's subject as the line has it and every other subject as the school has it. On the board of a class each subject is read in the line the class follows there, or in the class's own copy. " +
        "The table of lessons and the legal competences are those of one starting year: a class's own, and for the school's standard and a line that of the classes that start in the current school year, or of `startYear`. Where something differs between starting years `ranges` lists them (`from`, `until`) and `range` is the one shown; else they are empty and null. " +
        "`subjects` are the programme's in order, each with `curriculumId`, `name`, `fullName`, `regulation` (`id`, `from`, `until`: the regulation of the curriculum shown, that of the line where the subject is read in one), `lessons` (weekly lessons of the grades 1 to 5, 0: not taught), `lines` (the lines of the regulation that holds for the classes shown: `id`, `name`, `owners`, `default`), `defaultLineId` and its `blocks`: `id`, `title`, `school` (`grade`, `semester`, `label` such as `4 SS`), " +
        "for a class `class` and for a line `line` - the `grade`, `semester` and `label` it is taught in there when that departs from the school, with `by` and `at`, else null -, `outside` when the block stands in a grade without lessons, `items`, and `competences`, the ids the block covers in the layer shown. " +
        "`blocks` are those the layer shown teaches; each says `offered` (true: a block outside the school's standard that the layer takes; its `school` is the place it is meant for, and `line` or `class` where it is taken) and `used: true`. " +
        "`left` are the blocks of the school's standard the layer leaves out, and `offers` the offered blocks it does not take - on the school's standard every offered block -, both told as blocks with `used: false`. " +
        "`unusedNeeds` lists the blocks the layer uses that need a block it does not use, with `reason` (`left`: left out, `notTaken`: offered and not taken). " +
        "For a class each subject also says `follows`: `line` (`id`, `name`, `owners`; null when the class's regulation has no default line and the class chose none), `chosen` (false: it follows the default line because it chose none), `own` - true when the class is planned for itself: `line` is then its own copy (`name` null), with `since`, when it was cut loose, and `copiedFrom`, the line its copy was made from (`id`, `name`; `gone` once that line is deleted) -, " +
        "`otherRegulation` (`line` and `class`, each `id`, `from`, `until`) when its line belongs to another regulation than the class does: it chose the line before the class's regulation was started, keeps it, and can choose one of `lines`; " +
        "and `proposed`, the lines of the teachers the timetable names in the subject there. " +
        "`follows.history` lists the class's stretches in the subject, oldest first: a class's line holds from a day (set_class_line with `from`). Each with `from` and `until` (`YYYY-MM-DD`; null for from the start and for the open one), `lineId`, `name` or `own: true` for the class's own planning, `copiedFrom`, and `ended` with `copiedAt` for a stretch that ended: it stays as the line stood that day, and nothing changes it. " +
        "A class with more than one stretch shows each semester by the line that held on its last day, and the semester that runs today and the later ones by today's line: `earlierSemesters` names those semesters with `line` and `until`; a block such a line had there is among `blocks` (or `left`) with `ofLine` (`name`, `until`) and cannot be changed; " +
        "a block today's line teaches in such a semester is not among `blocks`, and is listed in `open` with `held` when the class has not held all of it (open from the takeover): place it for the class with set_class_block. `inChange` marks a block of the earlier line begun before the day in the semester of the change; a block can so stand twice. `changes` are the days of the changes with the two lines' names. " +
        "`needs` lists what blocks need (`block` and `needs`, each with `blockId`, `title`, `subject` and where it stands in the layer shown); `beforeNeeds`, the blocks that stand in an earlier semester than a block they need, and `sameSemester`, those in the same one. " +
        "For a class, each block carries `held` (`done` of `total` pages and online tests the class's lesson logs hold as held by `date`, in any of its school years, and `state`: `all`, `some`, `none`, `open` once the block's semester is over for the class, `empty`) " +
        "and `assessed` (the same for the competences it covers, by gradebook columns dated up to `date`; null for a block that covers none); `years` names the class's school year of each grade (`25/26`). " +
        "With `curriculumId` the answer also holds that subject's `legalCompetences` and `competences` as the layer shown has them: each competence with `label`, `name` and `blocks`, the ids of the blocks that cover it; for a class planned for itself `changed` with `lineName`, the wording of the line its copy was made from, when the copy words it differently, and `own` for one only the class holds. " +
        "With `curriculumId` each block of that subject also carries `pages`, its pages and online tests in order as the layer shown has them (`block-page-offers`): `path` or `setupId`, `name`, `offered` (true: an offer in that block, German Angebot), `used`, whether the layer counts it - a page of the standard it does not leave out, an offer it takes -, and `reason` (null when used, `left`: left out, `notTaken`: an offer not taken); on the school's standard `used` is what is part of the standard. " +
        "`held` counts the pages and online tests the layer uses and no other: an offer nobody took and a page left out stand on neither side of `done` of `total`. A line or a class takes and leaves pages with set_line_pages and set_class_pages. " +
        "Neither does a page or an online test a course of the class marked as not done, on purpose (set_not_done), unless a lesson holds it as held all the same: the block's `notDone` names those, each with `path` or `setupId`, `title` and `year`, the school year of the course that marked it. Such a block can be `all` held although the class did not have that page: say so when you tell what a class held. " +
        "With `curriculumId` the answer also holds `missing`: the competences of the layer shown that no block it uses covers, each with `label`, `name` and `blocks`, the blocks that cover it there and are not used, each with `reason`. " +
        "The school's standard holds no competences: there `competences` is empty, and `defaultLineId` names the line to read instead. " +
        "`may` says what you can change: `school` (the school's standard and the needs, an admin's) and `subjects`, the curricula you change in the layer shown. " +
        "A semester is always a grade and WS or SS, or the numbers `grade` and `semester` (1: WS, 2: SS) - never `4.1`, which is a legal competence's number.",
      inputSchema: {
        programmeId: id("programme").optional().describe("The programme whose board to read. Not needed with `classId`; needed with `lineId` when the line's curriculum is a subject of several programmes."),
        lineId: id("line").optional().describe("A line (list_lines): the board of its subject's programme as the line has it, instead of the school's standard."),
        classId: id("class").optional().describe("A class you see: its board instead of the school's standard."),
        curriculumId: id("curriculum").optional().describe("A subject of the programme: also return its legal competences and competences."),
        startYear: z.number().int().optional().describe("For the school's standard and a line: the calendar year the classes start grade 1 in whose table of lessons and regulations are shown. Left out: the classes that start in the current school year. Not with `classId`."),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").optional().describe("For a class: the key date held and assessed are told by. Left out: today."),
      },
      annotations: reads,
      handler: async ({ programmeId, lineId, classId, curriculumId, date, startYear }, req) => {
        if (programmeId === undefined && classId === undefined && lineId === undefined) throw new NotFoundError("exam.errors.programmes.none");
        const klass = classId === undefined ? null : await classOf(req, classId);
        // A line without a programme named: the first programme whose board can show it.
        const ofLine = klass || lineId === undefined || programmeId !== undefined ? null : (listProgrammes(db).find((programme) => boardRanges(db, programme.id, lineRow(db, lineId)).length > 0)?.id ?? null);
        if (!klass && lineId !== undefined && programmeId === undefined && ofLine === null) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
        const board = boardOf(db, { programmeId: programmeId ?? ofLine, classId: klass?.id ?? null, lineId: klass ? null : (lineId ?? null), date: date ?? null, from: startYear ?? null }, await whoOf(req), { people: address.people() });
        if (curriculumId !== undefined && !board.subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
        const { subjects, states, outside: _outside, shown, line: _line, programmes: _programmes, lines: _lines, ...rest } = board;
        return {
          ...rest,
          shown: shown.kind === "class" ? { kind: "class", classId: shown.classId, name: shown.name, grade: shown.grade, years: shown.years.map(({ grade, name, yearId, closed }) => ({ grade, name, held: yearId !== null, closed })) } : shown,
          subjects: subjects.map(({ blocks: usedBlocks, left: leftBlocks, offers: offeredBlocks, missing, legalCompetences, competences, family: _family, lines, follows, proposed, lineId: layer, mine: _mine, past: pastBlocks = [], pastCompetences: _pastCompetences, pastColumns, changes, open, ...subject }) => {
            // The subject asked for says of each block what the layer uses of its pages (`block-page-offers`).
            const paged = subject.curriculumId === curriculumId ? withPages(curriculumId, layer) : (block) => block;
            const [blocks, left, offers] = [usedBlocks, leftBlocks, offeredBlocks].map((list) => list.map((block) => paged(block)));
            const past = pastBlocks.map((block) => paged(block, block.ofLine));
            return {
              ...subject,
              lines: lines.map(lineName),
              ...(follows ? { follows: followsView(follows), proposed: proposed.map(lineName) } : {}),
              // A class that changed its line from a day on (`line-takeover`): the semesters earlier lines draw, the marks of the changes and what is open from the takeover.
              ...(pastColumns ? { earlierSemesters: pastColumns.map(({ grade, semester, name, own, until }) => ({ grade, semester, label: semesterLabel({ grade, semester }), line: name, own, until })), changes, open: open.map((block) => ({ ...block, label: semesterLabel(block) })) } : {}),
              blocks: [...past.filter((block) => block.used).map((block) => pastView(block, shown)), ...blocks.map((block) => blockView(block, shown))],
              left: [...past.filter((block) => !block.used).map((block) => pastView(block, shown)), ...left.map((block) => blockView(block, shown))],
              offers: offers.map((block) => blockView(block, shown)),
              ...(subject.curriculumId === curriculumId ? { legalCompetences: competenceViews(legalCompetences), competences: competenceViews(competences), missing: missingViews(missing) } : {}),
            };
          }),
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
        "Yours to call as an admin, or as a teacher who sees the class and whom the timetable of the class's current school year names in a lesson of that subject; refused otherwise, for a grade the programme names no lessons of the subject for, and - for a class that changed its line from a day on - for a semester an earlier line of the class draws (get_class_curriculum, `earlierSemesters`): the answer names the day that stretch ended. " +
        `${useText} \`use\` for a class that still follows a line cuts the class loose, as a place does. ` +
        "A semester is told as `5 WS` or `4 SS` (`label`), never as `4.1`, which is a legal competence's number. Answers `block` with where it stands for the class (`grade`, `semester`, `label`, `school`, `moved`, `offered`, `used`), `used`, `missing`, `openNeeds`, `cutLoose` and `beforeNeeds`, the blocks that then stand before what they need. Ask the teacher before you call it.",
      inputSchema: { classId: id("class"), blockId: id("block"), ...placeArgs },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ classId, blockId, ...place }, req) => {
        const curriculumId = curriculumOfBlock(db, blockId);
        // Where the write would put the block: the place sent, the school's for the way back, else where it stands for the class.
        const into = place.grade !== undefined || place.semester !== undefined ? { grade: place.grade, semester: place.semester } : place.school === true ? blockOf(db, blockId) : null;
        const written = await address.write(req, { classId, curriculumId }, (lineId) => writeBlock(lineId, blockId, place, { programmeId: programmeOf(classId), username: identityOf(req) }), { blockId, place: into });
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
      name: "set_class_pages",
      title: "Take and leave pages of a block for a class",
      description:
        "Changes the planning of one class - not the school's standard, no line and no other class: says which pages and online tests of one block of a subject of the class's programme that class uses, over all its school years. " +
        "A class that still follows a line (German Vorlage) is cut loose by the call: it gets its own copy of what it followed and follows that line no more, also for a single page; the answer says so in `cutLoose`, with the line it followed. Tell the teacher that before the call; to change what every class that follows sees, call set_line_pages instead. " +
        `${pagesText} ` +
        "Yours to call as an admin, or as a teacher who sees the class and whom the timetable of the class's current school year names in a lesson of that subject; refused otherwise. Also answers `cutLoose`. Ask the teacher before you call it.",
      inputSchema: { classId: id("class"), blockId: id("block"), items: pageItemsArg, use: pageUseArg },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ classId, blockId, items, use }, req) => {
        const { written, told } = await writePages(req, { classId }, blockId, items, use);
        return { ...told, cutLoose: written.cutLoose };
      },
    }),
    tool({
      name: "set_line_pages",
      title: "Take and leave pages of a block for a line",
      description:
        "Changes one line (German Vorlage) - not the school's standard and no other line: says which pages and online tests of one block of the line's curriculum the line uses. It holds at once for every class that follows the line; a class planned for itself is untouched. " +
        `${pagesText} ` +
        "Yours to call as an owner of the line or as an admin; refused otherwise, naming the owners, and for the line of a stretch that has ended. Also answers `line`. Ask the teacher before you call it, naming the classes that follow the line (list_lines).",
      inputSchema: { lineId: id("line"), blockId: id("block"), items: pageItemsArg, use: pageUseArg },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ lineId, blockId, items, use }, req) => {
        const { written, told } = await writePages(req, { lineId }, blockId, items, use);
        return { line: written.line, ...told };
      },
    }),
    tool({
      name: "set_class_line",
      title: "Let a class follow a line",
      description:
        "Lets one class follow a line (German Vorlage) of one curriculum: its courses of that subject then read the line's competences, what its blocks cover, its ticks and its places. A class's line holds from a day, and the class keeps a history of its lines (get_class_curriculum, `follows.history`). " +
        "With `from`, a day `YYYY-MM-DD`, the class follows the line from that day on and `from` keeps the line followed so far for the time before: that stretch ends the day before and stays as the line stood - nothing is lost, no lesson, column, tick or copy of the class, so no `confirm` is needed, also for a class planned for itself. " +
        "The day must not lie in the future, must lie after the day the stretch that holds today began, and in no closed school year; a refusal says which. A course of a school year that has ended keeps reading the line of that year; the course of the year the day lies in reads the new line as a whole. " +
        "The answer then holds `stretches` and `counts`, the numbers of the comparison: blocks `open` (the line teaches them before the day, the class has not held them), `held` already, `dropped` (held by the class, not taught by the line) and `legalOpen`, the legal competences with something open. Call compare_class_line first and show the teacher what it says. " +
        "Without `from` the line of the whole stretch that holds today is replaced, and earlier stretches stay. For a class that follows a line this takes effect at once. " +
        "A class planned for itself holds its own copy: without `confirm` (and without `from`) the call changes nothing and answers `followed: false` with `loses` - `competences`, those only the class holds, each with `ticks`, the number of its ticks on gradebook columns and results that would go, `places`, the blocks the class places elsewhere than the line does, and `blocks`, those the class takes or leaves out otherwise than the line (`own` and `line`: whether the class's copy and the line use the block; `offered`). " +
        "Show that to the teacher, and call it again with `confirm: true` only after they agreed: the class's copy is dropped and cannot be brought back. Use `from` with today's day once the class has held or assessed anything in the subject, so that nothing of it reads differently. " +
        "Yours to call as an admin, or as a teacher who sees the class and whom the timetable names in that subject there. Answers `followed` and `line`.",
      inputSchema: {
        classId: id("class"),
        curriculumId: id("curriculum"),
        lineId: id("line"),
        from: dayArg.optional().describe("The day the class follows the line from, `YYYY-MM-DD`: the line followed so far stays for the time before. Left out: the line of the whole stretch that holds today is replaced."),
        confirm: z.boolean().optional().describe("true: drop the class's own copy and follow the line. Needed only without `from`, for a class planned for itself."),
      },
      annotations: destroys,
      handler: async ({ classId, curriculumId, lineId, from, confirm }, req) => {
        const klass = await layerOf(req, classId, curriculumId);
        const by = { username: identityOf(req), via: "mcp" };
        const lineTold = (line) => ({ id: line.id, name: line.name, owners: namedOwners(line.owners, address.people()) });
        if (from !== undefined) {
          const answer = recorded(db, { kind: "curriculum", id: curriculumId }, by, () => changeLineFrom(db, klass.cohort, curriculumId, lineId, from, by));
          return { followed: true, from: answer.from, line: lineTold(answer.line), stretches: historyView(answer.stretches), counts: compareLine(db, klass.cohort, curriculumId).counts };
        }
        const answer = recorded(db, { kind: "curriculum", id: curriculumId }, by, () => followLine(db, klass.cohort, curriculumId, lineId, { confirm: confirm === true }, by));
        return { ...answer, line: lineTold(answer.line) };
      },
    }),
    tool({
      name: "compare_class_line",
      title: "Compare what a class had with what a line expects",
      description:
        "The comparison of a takeover, for one class and one curriculum of its programme: what the class had under the lines (German Vorlage) it followed against what a line expects. With `lineId` and `from` (a day `YYYY-MM-DD`, today when left out) it answers what a change to that line from that day on would give, before any change: call it before set_class_line with `from`. " +
        "Without `lineId` it reads the class's last change, its line and its day; a class that never changed its line then answers `change: null`. It is computed now, stored nowhere and changes nothing. " +
        "`change` names the line and the day (`lineId`, `name`, `date`, `candidate`). `legal` lists every legal competence of the curriculum with `had` - the competences the class's lines before the day held under it, each with `id`, `label`, `name`, `assessed` (a gradebook column of the class dated before the day assessed it, read by the line of that time) and `line`, the line it was held in - " +
        "and `expects`, the line's competences under it, each with `id`, `label`, `name` and `state`: `assessed` (that same competence was assessed before the day), `ahead` (the line teaches it in a semester that is not over for the class on the day) or `open`; `covered` says whether anything under the legal competence was assessed before the day. Two lines that are no copies of each other hold different competences and meet only here. " +
        "`other` holds `had` and `expects` for the competences without a legal competence. `blocks` lists `open` (the line teaches the block in a semester that is over on the day, and the class has not held every page and online test of it), `held` (taught in a semester that is not over, and held wholly already: mark it as done earlier in the course with set_done_earlier) " +
        "and `dropped` (the class held something of it, and the line does not teach it), each with `id`, `title`, `grade`, `semester`, `label` (`4 WS`) - where the line teaches it - and `held` (`done` of `total`). A block is held by the pages and online tests the compared line uses (`block-page-offers`): an offer that line does not take and a page it leaves out count on neither side, so a block whose used pages are all held is not open. Neither does a page or an online test a course of the class marked as not done, on purpose (set_not_done) and the class did not hold: it makes no block open and is never told as held. `blocks.notDone` lists those per block the line uses (`id`, `title`, `grade`, `semester`, `label`, and `items`, each with `path` or `setupId`, `title` and `year`, the school year of the course that marked it): tell the teacher who takes the class over that the class did not have them. `counts` are the numbers, `notDone` that of those pages. For every teacher who sees the class; a day a change would not accept is refused with the reason.",
      inputSchema: {
        classId: id("class"),
        curriculumId: id("curriculum"),
        lineId: id("line").optional().describe("A line of the curriculum (list_lines) to compare before a change. Left out: the class's last change."),
        from: dayArg.optional().describe("With `lineId`: the day the change would hold from. Left out: today."),
      },
      annotations: reads,
      handler: async ({ classId, curriculumId, lineId, from }, req) => {
        const klass = await classOf(req, classId);
        if (!getProgramme(db, klass.programme.id, null, { entry: klass.cohort.entry }).subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
        if (lineId === undefined) return compareLine(db, klass.cohort, curriculumId);
        const line = lineRow(db, lineId);
        if (line.name === null || line.curriculum_id !== curriculumId) throw new NotFoundError("exam.errors.lines.none");
        return compareLine(db, klass.cohort, curriculumId, { lineId, date: checkChangeDay(db, klass.cohort, curriculumId, from ?? viennaToday()) });
      },
    }),
    tool({
      name: "move_class_line_change",
      title: "Move the day of a class's last change of line",
      description:
        "Moves the day of the last change of a class's line (German Vorlage) in one subject to `from`, a day `YYYY-MM-DD`: the line followed since then holds from that day instead. Nothing else changes: the stretch before it stays as it stood when the change was made. " +
        "The day has the limits a change has - not in the future, after the day the stretch before it began, in no closed school year -, and a refusal says which. Only the last change can be corrected; a class that never changed its line is refused. " +
        "The same right as set_class_line. Answers `moved`, `from` and `stretches`. Ask the teacher before you call it.",
      inputSchema: { classId: id("class"), curriculumId: id("curriculum"), from: dayArg.describe("The day the last change holds from instead, `YYYY-MM-DD`.") },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ classId, curriculumId, from }, req) => {
        const klass = await layerOf(req, classId, curriculumId);
        const by = { username: identityOf(req), via: "mcp" };
        const answer = recorded(db, { kind: "curriculum", id: curriculumId }, by, () => moveLineChange(db, klass.cohort, curriculumId, from, by));
        return { ...answer, stretches: historyView(answer.stretches) };
      },
    }),
    tool({
      name: "take_back_class_line_change",
      title: "Take a class's last change of line back",
      description:
        "Takes the last change of a class's line (German Vorlage) in one subject back: the last stretch goes, and the stretch before it holds until today again. The class then follows the line that stretch was copied from, when that line still exists and the stretch was not the class's own planning; else it is planned for itself on the copy as it stood. This cannot be undone. " +
        "When the class has been planned for itself since the change, or a competence would go that only a copy that goes still holds, the call changes nothing without `confirm` and answers `takenBack: false` with `loses` - `competences` (each with `ticks`, its ticks on gradebook columns and results that would go), `places` and `blocks`, as set_class_line tells them. " +
        "Show that to the teacher and call it again with `confirm: true` only after they agreed. Only the last change can be taken back; a class that never changed its line is refused. The same right as set_class_line. " +
        "Answers `takenBack`, `follows` (`line`, `chosen`, `own`) and `stretches`. Name the change to the teacher - the two lines and the day - and call it only after they agreed.",
      inputSchema: { classId: id("class"), curriculumId: id("curriculum"), confirm: z.boolean().optional().describe("true: take the change back although something goes with it. Needed only when the answer without it says `takenBack: false`.") },
      annotations: destroys,
      handler: async ({ classId, curriculumId, confirm }, req) => {
        const klass = await layerOf(req, classId, curriculumId);
        const by = { username: identityOf(req), via: "mcp" };
        const answer = recorded(db, { kind: "curriculum", id: curriculumId }, by, () => takeBackLineChange(db, klass.cohort, curriculumId, { confirm: confirm === true }));
        if (!answer.takenBack) return answer;
        const { follows, stretches, ...told } = answer;
        return { ...told, follows: followsView({ ...follows, line: follows.line ? { ...follows.line, owners: namedOwners(follows.line.owners, address.people()) } : null, history: undefined }), stretches: historyView(stretches) };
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
