/**
 * Study programmes and the class curriculum over MCP (`mcp-planning-tools`,
 * "Study programmes over MCP", "The class curriculum over MCP"), over the
 * services the board's routes call (`routes-board.js`) and with their gates:
 * the programmes and the needs are an admin's, a class's layer of a subject
 * is an admin's and that of the teacher the timetable names in the subject.
 *
 * Every answer writes a semester as the two numbers `grade` and `semester`
 * or as a grade and `WS` or `SS` (`4 SS`), never as `4.1`: that is how legal
 * competences are numbered.
 */

import { z } from "zod";

import { boardClass, boardOf, layerRights } from "../class-board.js";
import { needsOf, needStates, placesOf, semesterLabel, setBlockNeeds, setClassBlock } from "../class-curriculum.js";
import { ForbiddenError, NotFoundError } from "../classes.js";
import { competencesOf, legalCompetencesOf, setClassCompetences } from "../competences.js";
import { curriculumOfBlock } from "../curriculum.js";
import { actsAsAdmin, classScope, identityOf } from "../gate.js";
import { deleteProgramme, getProgramme, listProgrammes, setProgramme } from "../programmes.js";
import { competenceSemesters, competenceViews, destroys, id, reads, writes } from "./shared.js";

const lessonsArg = z.array(z.number().int()).describe("The weekly lessons of the grades 1 to 5 as the table of lessons names them, five whole numbers from 0 to 20, e.g. [0, 0, 0, 3, 3]; 0 is a grade the subject is not taught in, and at least one is above 0.");

const ownCompetence = z.object({
  id: z.number().int().positive().optional().describe("The id of a competence of the class's own, from get_class_curriculum: it is changed and keeps its ticks. Leave it out to add one."),
  name: z.string().describe("A short name, 1 to 80 characters, that no competence the class sees in this curriculum carries."),
  description: z.string().optional().describe("What students are to be able to do, at most 1000 characters. Left out: stays as it is."),
  semester: z.string().optional().describe("When it is due: `first`, `second` or `year`. Left out: stays as it is, `first` for a new one."),
  legalId: z.number().int().nullable().optional().describe("The legal competence it belongs to, from get_class_curriculum's `legalCompetences`; it is labelled after the school's competences of that legal competence. `null` or, for a new one, left out: none."),
  grade: z.number().int().nullable().optional().describe("The grade (Schulstufe) it is taught in, when that is another than its legal competence's. Required for one without a legal competence."),
});

/** A block of the board as the tools answer it: both places as numbers and as words, and for a class what is held and assessed. */
function blockView(block, shown) {
  const { school, grade, semester, moved, held, assessed, competences, by, at, ...rest } = block;
  return {
    ...rest,
    school: { ...school, label: semesterLabel(school) },
    ...(shown.kind === "class" ? { class: moved ? { grade, semester, label: semesterLabel({ grade, semester }), by, at } : null } : {}),
    competences,
    ...(held ? { held } : {}),
    ...(assessed !== undefined ? { assessed } : {}),
  };
}

/** Needs with the titles of both blocks and where each stands in the layer shown. */
function needViews(board, list) {
  const blocks = new Map(board.subjects.flatMap((subject) => subject.blocks.map((block) => [block.id, { ...block, subject: subject.name }])));
  for (const block of board.outside) blocks.set(block.id, { id: block.id, title: block.title, subject: block.name });
  const side = (blockId) => {
    const block = blocks.get(blockId);
    return { blockId, title: block?.title ?? null, subject: block?.subject ?? null, ...(block?.grade ? { grade: block.grade, semester: block.semester, label: semesterLabel(block) } : {}) };
  };
  return list.map((need) => ({ block: side(need.blockId), needs: side(need.needsId) }));
}

export function programmeTools(db, { tool, seen }) {
  const whoOf = async (req) => ({ admin: await actsAsAdmin(req), username: identityOf(req), scope: await classScope(db, req) });
  /** The class of a board, as far as the caller sees it. */
  const classOf = async (req, classId) => boardClass(db, await seen(req, "class", classId));
  /** The class of a write to its layer of a curriculum, refused unless the caller changes that layer. */
  const layerOf = async (req, classId, curriculumId) => {
    const klass = await classOf(req, classId);
    if (!getProgramme(db, klass.programme.id).subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
    if (!layerRights(db, await whoOf(req), klass, [curriculumId]).subjects.includes(curriculumId)) throw new ForbiddenError("exam.errors.classCurriculum.notYours");
    return klass;
  };
  const layerView = (cohort, curriculumId) => {
    const competences = competenceViews(competencesOf(db, curriculumId, cohort));
    return { changed: competences.filter((each) => each.changed), struck: competences.filter((each) => each.struck), own: competences.filter((each) => each.own) };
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
        "(0: not taught in that grade) - and `classes`, the classes of the current school year that belong to it, as far as you see them (`id`, `name`, `grade`). Read a subject's blocks and competences with get_class_curriculum or get_curriculum.",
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
        "An admin's: a teacher's call is refused. Deletes a study programme with its table of lessons. No curriculum goes with it: its subjects' curricula, their blocks and competences and what classes hold for them stay; " +
        "its classes have no board until a programme carries their code again. Name the programme to the admin and call it only after they agreed.",
      inputSchema: { programmeId: id("programme") },
      annotations: destroys,
      handler: async ({ programmeId }) => deleteProgramme(db, programmeId),
    }),
    tool({
      name: "get_class_curriculum",
      title: "Get the curriculum of a class over all its subjects",
      description:
        "Returns the board of a study programme: for the school's standard (`programmeId`), or with `classId` for one class over all its school years. Three layers: what the regulation names (the legal competences), the school's standard (the curricula as they are), and the class, which stores only where it departs. " +
        "`subjects` are the programme's in order, each with `curriculumId`, `name`, `fullName`, `lessons` (weekly lessons of the grades 1 to 5, 0: not taught) and its `blocks`: `id`, `title`, `school` (`grade`, `semester`, `label` such as `4 SS`), " +
        "for a class `class` - its own `grade`, `semester` and `label` when it departs, with `by` and `at`, else null -, `outside` when the block stands in a grade without lessons, `items`, and `competences`, the ids the block carries. " +
        "`needs` lists what blocks need (`block` and `needs`, each with `blockId`, `title`, `subject` and where it stands in the layer shown); `beforeNeeds`, the blocks that stand in an earlier semester than a block they need, and `sameSemester`, those in the same one. " +
        "For a class, each block carries `held` (`done` of `total` pages and online tests the class's lesson logs hold as held by `date`, in any of its school years, and `state`: `all`, `some`, `none`, `open` once the block's semester is over for the class, `empty`) " +
        "and `assessed` (the same for the competences it carries, by gradebook columns dated up to `date`; null for a block that carries none); `years` names the class's school year of each grade (`25/26`). " +
        "With `curriculumId` the answer also holds that subject's `legalCompetences` and `competences` as the layer sees them: each competence with `label`, `name`, for a class `changed` with `schoolName` when the class words it differently, `struck` when the class does not teach it and `own` for one only the class has. " +
        "`may` says what you can change: `school` (the school's standard and the needs, an admin's) and `subjects`, the curricula whose layer of this class you change. " +
        "A semester is always a grade and WS or SS, or the numbers `grade` and `semester` (1: WS, 2: SS) - never `4.1`, which is a legal competence's number.",
      inputSchema: {
        programmeId: id("programme").optional().describe("The programme whose school standard to read. Not needed with `classId`."),
        classId: id("class").optional().describe("A class you see: its board instead of the school's standard."),
        curriculumId: id("curriculum").optional().describe("A subject of the programme: also return its legal competences and competences."),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD").optional().describe("For a class: the key date held and assessed are told by. Left out: today."),
      },
      annotations: reads,
      handler: async ({ programmeId, classId, curriculumId, date }, req) => {
        if (programmeId === undefined && classId === undefined) throw new NotFoundError("exam.errors.programmes.none");
        const klass = classId === undefined ? null : await classOf(req, classId);
        const board = boardOf(db, { programmeId: programmeId ?? null, classId: klass?.id ?? null, date: date ?? null }, await whoOf(req));
        if (curriculumId !== undefined && !board.subjects.some((subject) => subject.curriculumId === curriculumId)) throw new NotFoundError("exam.errors.classCurriculum.noSubject");
        const { subjects, states, outside: _outside, shown, line: _line, programmes: _programmes, ...rest } = board;
        return {
          ...rest,
          shown: shown.kind === "class" ? { kind: "class", classId: shown.classId, name: shown.name, grade: shown.grade, years: shown.years.map(({ grade, name, yearId, closed }) => ({ grade, name, held: yearId !== null, closed })) } : shown,
          subjects: subjects.map(({ blocks, legalCompetences, competences, family: _family, ...subject }) => ({
            ...subject,
            blocks: blocks.map((block) => blockView(block, shown)),
            ...(subject.curriculumId === curriculumId ? { legalCompetences: competenceViews(legalCompetences), competences: competenceViews(competences) } : {}),
          })),
          needs: needViews(board, board.needs),
          beforeNeeds: needViews(board, states.before),
          sameSemester: needViews(board, states.same),
        };
      },
    }),
    tool({
      name: "set_class_block",
      title: "Place a block for a class",
      description:
        "Changes the layer of one class - not the school's standard and no other class: places a block of a subject of the class's programme in a `grade` and `semester` for that class over all its school years, as dragging its brick on the class's board does, " +
        "or with `school: true` returns it to the school's standard. Only the departure is stored: a place that is the school's takes it back. The block itself - its items, ticks, lesson plans and needs - is unchanged; " +
        "the class's course of that grade then works on the block (its lesson log's panel lists it, its competences are owed there), and the course of the grade it left does not. " +
        "Yours to call as an admin, or as a teacher who sees the class and whom the timetable of the class's current school year names in a lesson of that subject; refused otherwise, and for a grade the programme names no lessons of the subject for. " +
        "A semester is told as `5 WS` or `4 SS` (`label`), never as `4.1`, which is a legal competence's number. Answers `block` with where it stands for the class (`grade`, `semester`, `label`, `school`, `moved`) and `beforeNeeds`, the blocks that then stand before what they need. Ask the teacher before you call it.",
      inputSchema: {
        classId: id("class"),
        blockId: id("block"),
        grade: z.number().int().optional().describe("The grade (Schulstufe, 1 to 5) the class teaches it in."),
        semester: z.number().int().optional().describe("1 for the winter semester (WS), 2 for the summer semester (SS)."),
        school: z.boolean().optional().describe("true: back to the school's standard; `grade` and `semester` are not needed."),
      },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ classId, blockId, grade, semester, school }, req) => {
        const curriculumId = curriculumOfBlock(db, blockId);
        const klass = await layerOf(req, classId, curriculumId);
        const place = setClassBlock(db, { cohort: klass.cohort, programmeId: klass.programme.id }, blockId, school === true ? null : { grade, semester }, { username: identityOf(req) });
        const board = boardOf(db, { classId: klass.id }, await whoOf(req));
        const { id: placedId, title, grade: at, semester: half, school: standard, moved } = place;
        return { block: { id: placedId, title, grade: at, semester: half, label: semesterLabel(place), school: { ...standard, label: semesterLabel(standard) }, moved }, beforeNeeds: needViews(board, board.states.before) };
      },
    }),
    tool({
      name: "set_class_competences",
      title: "Write a class's layer of a curriculum's competences",
      description:
        "Changes the layer of one class - not the school's competences and no other class: writes what the class over all its school years holds over the competences of one curriculum, as a whole. " +
        "`changed` are competences of the school the class words differently (`id`, `name`, `description`; a field left out follows the school); `struck` the ids of competences of the school the class does not teach - " +
        "a struck one keeps its label and every tick, and the class's courses owe it no more; `own` the competences only this class has, in order: one with an `id` is changed and keeps its ticks, one without is added, " +
        "and an own competence you leave out is removed with its ticks on gradebook columns and results. What you name in neither `changed` nor `struck` follows the school again. Read get_class_curriculum with `curriculumId` first and send everything that is to stay. " +
        "No label of a class differs from the school's: an own competence is numbered after the school's of its legal competence. All or nothing: a name the class would see twice, more than 24 competences taught in a grade (the school's it has not struck and its own), " +
        "an id that is none of the curriculum's or of another class stores nothing, and the refusal names every refused part. " +
        "Yours to call as an admin, or as a teacher who sees the class and whom the timetable names in that subject there. Answers the layer (`changed`, `struck`, `own`) and, in `removed`, each own competence that went with its `name` and the number of its `ticks`. " +
        "Ask the teacher before you call it, naming what goes.",
      inputSchema: {
        classId: id("class"),
        curriculumId: id("curriculum"),
        changed: z.array(z.object({ id: id("competence"), name: z.string().optional(), description: z.string().optional() })).optional().describe("The school's competences the class words differently."),
        struck: z.array(z.number().int().positive()).optional().describe("The ids of the school's competences the class does not teach."),
        own: z.array(ownCompetence).optional().describe("Every competence of the class's own, in order."),
      },
      annotations: destroys,
      handler: async ({ classId, curriculumId, changed, struck, own }, req) => {
        const klass = await layerOf(req, classId, curriculumId);
        const named = (own ?? []).map((entry) => (typeof entry.semester === "string" && Object.hasOwn(competenceSemesters, entry.semester) ? { ...entry, semester: competenceSemesters[entry.semester] } : entry));
        const { removed } = setClassCompetences(db, klass.cohort, curriculumId, { changed: changed ?? [], struck: struck ?? [], own: named }, { username: identityOf(req), via: "mcp" });
        return { ...layerView(klass.cohort, curriculumId), legalCompetences: competenceViews(legalCompetencesOf(db, curriculumId)), removed: removed.map(({ removed: gone, name, ticks }) => ({ id: gone, name, ticks })) };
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
