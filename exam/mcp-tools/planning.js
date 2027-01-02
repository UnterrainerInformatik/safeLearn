/**
 * Curricula, lesson plans and lesson logs over MCP (`mcp-planning-tools`,
 * curriculum-and-lesson-plan design D9), over the services the pages call:
 * the curricula for every teacher, a course's plan within the classes the
 * teacher sees. No tool for single drags: an assistant reads the plan and
 * writes the lessons it changes, or shifts.
 *
 * The tools carry the names a reader sees (planning-names-and-tabs D5): a
 * curriculum's forecasts (`lesson-forecast`) are its "lesson plans"
 * (list_lesson_plans, get_lesson_plan, set_lesson_plan), each read and
 * written as a whole by its id (several-lesson-plans D6) - deriving one is
 * the LLM's work (skill `generate-lesson-plan`); a course's plan
 * (`lesson-plan`) is its "lesson log" (get_lesson_log, set_lesson_log,
 * shift_lesson_log). Answers name the forecast's fields `lessonPlan…`.
 */

import { z } from "zod";

import { pageTitle } from "../class-curriculum.js";
import { ForbiddenError, getCourse, inTransaction } from "../classes.js";
import { competencesOf, legalCompetencesOf, setBlockCompetences, setCompetences, setLegalCompetences, setTicks } from "../competences.js";
import { addBlock, blockOf, curriculumOfBlock, deleteCurriculum, getCurriculum, listCurricula, moveBlock, removeBlock, renameBlock, requireBlockChange, setBlockOffered, setCurriculum, setPlanned } from "../curriculum.js";
import { actsAsAdmin, classScope, identityOf } from "../gate.js";
import { followDueOfForecast, homeworkWithoutHandout, planOf, setLessonPlan, shiftPlan } from "../plan.js";
import { editForecast, getForecast, listForecasts, setForecast } from "../forecast.js";
import { recorded } from "../planning-marks.js";
import { doneEarlierView, setDoneEarlier, setNotDone, setupView } from "../planned-setup.js";
import { startPlannedAssignments } from "../submissions.js";
import { notifySittings } from "../live.js";
import { titleMatches } from "../handout-title.js";
import { regulationMeant } from "../regulations.js";
import { layerArgs, layersText, lineAddressing, regulationArg, regulationsText } from "./lines.js";
import { competenceSemesters, competenceViews, destroys, id, reads, withCompetenceViews, withLessonPlanNames, writes } from "./shared.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

/** The settings of a planned item, as set_curriculum and set_planned_setup take them (assessments-from-planning D11). */
const plannedSettings = {
  template: z.string().nullable().optional().describe("A graded page's template repository, owner and name such as organisation/template; null for none. Not for an online test."),
  durationMinutes: z.number().int().nullable().optional().describe("A test's, short test's or online test's working time in minutes, 1 to 600; null for the default."),
  lengthDays: z.number().int().nullable().optional().describe("A project's length in days from its start to its due date, 1 to 366; null for the default, 28."),
};
const unitsArg = z.array(z.number().int().positive()).optional().describe("For an online test: the ids of the question categories of its units, from list_categories. It takes all usable questions of them and of the categories below.");

const curriculumItem = z
  .object({
    kind: z.enum(["page", "text", "divider", "onlinetest"]),
    path: z.string().optional().describe("For a page: its corpus path, e.g. WMC 4/JPA/(04) Queries (PRES).md."),
    note: z.string().nullable().optional().describe("For a page: a note of at most 200 characters, e.g. 'bis Contexts'."),
    text: z.string().optional().describe("For a text: the text, 1 to 200 characters."),
    title: z.string().optional().describe("For an online test: its title, unique within the curriculum."),
    categoryIds: unitsArg,
    setup: z.object(plannedSettings).optional().describe("For a page of graded work (kind HW, STST, MTST or PROJ) or an online test: its settings. What is not sent stays as it is."),
    testRequired: z.boolean().optional().describe("For a presentation (kind PRES): whether it requires a test, for every place the page stands in the curriculum. Left out: stays as it is. true on a page of another kind is refused."),
    offered: z
      .boolean()
      .optional()
      .describe("For a page or an online test: true for an offer (German Angebot) in its block, which counts for a course only once its class's line takes it; false for a part of the standard. Left out: a page or online test the block holds already stays what it is, a new one is part of the standard. Every teacher may send it; true on a text or a divider is refused."),
  })
  .describe("A page of the corpus with an optional note, a line of text, a divider, or an online test ({ kind: onlinetest, title, categoryIds }).");

/** One entry of set_competences (curriculum-competences D8). `semester` is a plain string: the server's check names a wrong one with its place. */
const competenceEntry = z.object({
  id: z.number().int().positive().optional().describe("The competence's id, from get_curriculum: it is changed and keeps its ticks. Leave it out to add a new one."),
  name: z.string().describe("A short name, unique within the line, 1 to 80 characters."),
  description: z.string().optional().describe("What students are to be able to do, at most 1000 characters - an official curriculum's sentence word for word. Left out: stays as it is."),
  semester: z.string().optional().describe("When it is due: `first`, `second` or `year` for the whole year. Left out: stays as it is, `first` for a new one."),
  legalId: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The id of the legal competence it belongs to, from get_curriculum's `legalCompetences`. Left out: stays as it is, none for a new one. `null`: none."),
  grade: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe(
      "The grade (Schulstufe, 1 to 9) the school teaches it in, when that is another than its legal competence's. Left out: stays as it is. `null`: it follows its legal competence again. " +
        "Required for a competence without a legal competence. It changes no label."
    ),
});

/** One entry of set_legal_competences (legal-competences L8). */
const legalCompetenceEntry = z.object({
  id: z.number().int().positive().optional().describe("The legal competence's id, from get_curriculum: it is changed and keeps its competences. Leave it out to add a new one."),
  name: z.string().describe("A short name, unique among the curriculum's legal competences, 1 to 80 characters."),
  description: z.string().optional().describe("The regulation's sentence, word for word, at most 1000 characters. Left out: stays as it is."),
  subjectMatter: z.string().optional().describe("The regulation's subject matter (Lehrstoff) for it, word for word, at most 1000 characters. Left out: stays as it is."),
  source: z.string().optional().describe("Where it stands, at most 300 characters, e.g. `Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021, 7. Semester`. Left out: stays as it is."),
  grade: z.number().int().optional().describe("The grade (Schulstufe, 1 to 9) the regulation names for it. Required for a new one; left out: stays as it is. Its `number` is the grade and its place within it, e.g. `4.1`."),
  semester: z.string().optional().describe("The semester the regulation names: `first`, `second` or `year` for the whole year. Left out: stays as it is, `first` for a new one."),
  taughtGrade: z
    .number()
    .int()
    .nullable()
    .optional()
    .describe("The grade the school teaches it in, when that is another than the regulation's. Left out: stays as it is. `null`: taught where the regulation names it. Its competences follow it unless they have a grade of their own."),
  taughtSemester: z.string().nullable().optional().describe("With `taughtGrade`: the semester the school teaches it in, `first`, `second` or `year`. Left out with a `taughtGrade`: the regulation's semester."),
});

/** `entries` with their semesters as the module keeps them; an unknown one stays what it is and is refused there. */
const competenceInput = (entries) =>
  entries.map((entry) => {
    const named = { ...entry };
    for (const key of ["semester", "taughtSemester"]) {
      if (typeof named[key] === "string" && Object.hasOwn(competenceSemesters, named[key])) named[key] = competenceSemesters[named[key]];
    }
    return named;
  });

/** Who writes through a tool, as `recorded` keeps it (planning-page-insights D2). */
const byTool = (req) => ({ username: identityOf(req), via: "mcp" });

const dueOfArg = z
  .string()
  .optional()
  .describe(
    "Instead of a page or a text: the due element of a planned homework, by its homework page's path. It stands in a later lesson of the " +
      "same semester than the page's first entry, at most one per page; the homework taken over is due on that lesson's date."
  );

const onlineItemArg = z
  .number()
  .int()
  .positive()
  .optional()
  .describe("Instead of a page or a text: an item of the lesson plan's curriculum by its id, from get_curriculum - this is how an online test (kind onlinetest) becomes an entry.");
const onlineSetupArg = z.number().int().positive().optional().describe("Instead of `itemId`: an online test by the `setupId` its entry or item was read with.");

const planEntry = z
  .object({
    path: z.string().optional().describe("A page of the corpus by its path."),
    note: z.string().nullable().optional().describe("The page's note, at most 200 characters."),
    text: z.string().optional().describe("A text entry instead of a page, 1 to 200 characters."),
    dueOf: dueOfArg,
    itemId: onlineItemArg,
    setupId: onlineSetupArg,
  })
  .describe("A page with an optional note, a text, an online test ({ itemId }), or a planned homework's due element ({ dueOf }).");

/** An entry of a course's lesson log: as a lesson plan's, or a homework's or project's brick named as read (lesson-log-tasks D4). */
const logEntry = z
  .object({
    path: z.string().optional().describe("A page of the corpus by its path."),
    note: z.string().nullable().optional().describe("The page's note, at most 200 characters."),
    text: z.string().optional().describe("A text entry instead of a page, 1 to 200 characters."),
    held: z.boolean().optional().describe("A page or text: whether it was held (taught), only in a lesson on or before today that takes place. Left out: not held. Never on a task brick."),
    continued: z.boolean().optional().describe("A page or text: whether it continues an entry of an earlier lesson."),
    reachedTo: z.string().nullable().optional().describe("A page or text: how far the class got in it ('up to'), at most 100 characters, e.g. 'Chapter 4'."),
    continuedFrom: z.string().nullable().optional().describe("A page or text: where it goes on ('from'), at most 100 characters, e.g. 'Chapter 4'."),
    lessonPlanEntryId: z
      .number()
      .int()
      .positive()
      .optional()
      .describe(
        "A page or text taken over from the course's lesson plan: the `lessonPlanEntryId` get_lesson_log shows on the lesson's lesson plan entries. " +
          "It then counts as that entry, also when other entries of its lesson are left out; without `path` or `text` the entry's own is taken. " +
          "Naming planned graded work - a homework, short test, test, project or online test - creates it."
      ),
    waitingEntryId: z
      .number()
      .int()
      .positive()
      .optional()
      .describe("Graded work that waits (kind planned): the entry's `id` as get_lesson_log reads it. It stays, in this or another named lesson; left out of its lesson it goes."),
    task: z.number().int().positive().optional().describe("A homework's or project's brick: its `taskId` as get_lesson_log reads it, with `role`."),
    role: z.enum(["handout", "due"]).optional().describe("With `task`: the hand-out or the due brick."),
  })
  .describe("A page with an optional note, a text, a lesson plan entry taken over ({ lessonPlanEntryId }), waiting graded work kept ({ waitingEntryId }), or a task brick ({ task, role }) that stands in this or another lesson.");

/** One operation of edit_lesson_plan (homework-from-lesson-plan D7). */
const semesterArg = z.number().int().describe("1 for the first semester, 2 for the second.");
const lessonArg = z.number().int().describe("The lesson's number within its semester, from 1, as get_lesson_plan numbers it.");
const lessonPlanOperation = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("add"),
    semester: semesterArg,
    lesson: lessonArg,
    position: z.number().int().optional().describe("Where in the lesson, from 1; at its end if omitted."),
    path: z.string().optional().describe("A page of the corpus by its path."),
    note: z.string().nullable().optional().describe("The page's note, at most 200 characters."),
    text: z.string().optional().describe("A text entry instead of a page, 1 to 200 characters."),
    dueOf: dueOfArg,
    itemId: onlineItemArg,
    setupId: onlineSetupArg,
  }),
  z.object({ op: z.literal("remove"), entryId: z.number().int().positive().describe("The entry's id, from get_lesson_plan.") }),
  z.object({
    op: z.literal("move"),
    entryId: z.number().int().positive(),
    semester: semesterArg,
    lesson: lessonArg,
    position: z.number().int().optional().describe("Where in the target lesson, from 1; at its end if omitted."),
  }),
  z.object({ op: z.literal("note"), entryId: z.number().int().positive(), note: z.string().nullable().describe("A page's new note (null or empty: none) or a text's new text.") }),
  z.object({ op: z.literal("addLesson"), semester: semesterArg, position: z.number().int().optional().describe("The number the new, empty lesson gets, from 1; at the semester's end if omitted.") }),
  z.object({ op: z.literal("removeLesson"), semester: semesterArg, lesson: lessonArg }),
]);

const lessonPlanLessons = (semester) =>
  z
    .array(z.object({ entries: z.array(planEntry).describe("The lesson's entries in order; an empty list keeps the lesson free (a buffer).") }))
    .describe(`The lessons of the ${semester} semester in order; an empty list leaves it without a lesson plan.`);

/**
 * The plan with each planned homework's `candidates` (homework-due-element-and-matching D7):
 * the course's homework columns without a handout whose name matches its title, `[{ columnId, name, dueDate }]`.
 */
function withCandidates(plan, columns) {
  const candidates = (title) => columns.filter((column) => titleMatches(column.name, title)).map(({ columnId, name, dueDate }) => ({ columnId, name, dueDate }));
  const entryOf = (entry) => (entry.plannedHomework ? { ...entry, plannedHomework: { ...entry.plannedHomework, candidates: candidates(entry.plannedHomework.title) } } : entry);
  const lessonOf = (lesson) => (lesson?.forecast ? { ...lesson, forecast: lesson.forecast.map(entryOf) } : lesson);
  return { ...plan, weeks: plan.weeks.map((week) => ({ ...week, lessons: week.lessons.map(lessonOf) })) };
}

/** The plan with each lesson's running projects as `runningProjects: [{ name, dueDate }]` (project-runs-in-lesson-log D5). */
function withRunningProjects(plan) {
  const lessonOf = (lesson) => {
    if (!lesson) return lesson;
    const { running = [], ...rest } = lesson;
    return { ...rest, runningProjects: running.map((item) => ({ name: item.name, dueDate: item.dueDate })) };
  };
  return { ...plan, weeks: plan.weeks.map((week) => ({ ...week, lessons: week.lessons.map(lessonOf) })) };
}

/** The units of an online test as the tools answer them: `[{ categoryId, name, questions }]`, `name` the category's path. */
const unitViews = (units) => units.map(({ categoryId, path, questions }) => ({ categoryId, name: path.en.join(" / "), questions }));

/**
 * The plan with its graded work as D11 of assessments-from-planning says: a
 * planned or waiting entry's `planned` as `{ kind, title, readiness }`, for an
 * online test with its `units`, which a created one's sitting carries as well.
 */
function withPlannedUnits(db, plan) {
  const plannedView = ({ kind, title, readiness, setup }) => ({ kind, title, readiness, ...(kind === "onlinetest" ? { units: unitViews(setup?.units ?? []) } : {}) });
  const entryOf = (entry) => (entry?.planned ? { ...entry, planned: plannedView(entry.planned) } : entry);
  const sittingOf = (sitting) => (sitting?.graded === "onlinetest" && sitting.setupId ? { ...sitting, units: unitViews(setupView(db, { setupId: sitting.setupId }).units) } : sitting);
  const fields = (holder) => ({
    ...holder,
    ...(holder.entries ? { entries: holder.entries.map(entryOf) } : {}),
    ...(holder.forecast ? { forecast: holder.forecast.map(entryOf) } : {}),
    ...(holder.sittings ? { sittings: holder.sittings.map(sittingOf) } : {}),
  });
  return { ...plan, weeks: plan.weeks.map((week) => ({ ...fields(week), lessons: week.lessons.map((lesson) => lesson && fields(lesson)) })) };
}

export function planningTools(db, { tool, seen, directory, periods = [] }) {
  const courseOf = async (req, courseId) => getCourse(db, await seen(req, "course", courseId));
  const address = lineAddressing(db, { seen, directory });
  return [
    tool({
      name: "list_curricula",
      title: "List curricula",
      description:
        "Lists the curricula of the instance by name, each with `grades`, the grades (Schulstufen) it holds blocks or legal competences in, the number of its items (dividers not counted), `lines`, the number of its lines (German Vorlage; list_lines), `defaultLine` (`id`, `name`; null for none), " +
        "the number of `competences` of that default line, the number of its `legalCompetences` - these three of the regulation that holds for the classes that start in the current school year -, `regulations`, each with `id`, `from`, `until`, `legalCompetences` and `lines` (their numbers) and `defaultLine`, and the courses of " +
        "the current school year that use it, as far as you see their classes. A curriculum is one subject over all its grades and belongs to no school year; " +
        `the classes of every grade share it, and a course works on the grade of its class. ${regulationsText}`,
      inputSchema: {},
      annotations: reads,
      handler: async (args, req) => ({ curricula: listCurricula(db, await classScope(db, req)) }),
    }),
    tool({
      name: "get_curriculum",
      title: "Get a curriculum",
      description:
        "Returns a curriculum, one subject over all its grades (Schulstufen): its name, its `fullName` (e.g. `Web- und Mobile Computing`, may be empty), `grades`, the grades it holds something in, and its `blocks` in order, each with its `grade` (1 to 9), its `semester` (1 or 2), its `title` and its `items` in " +
        "order - a page (`path`, `name`, `materialKind` such as PRES, TECH or EXE, `note`, `dead` when the path names no page any " +
        "more), a text, a divider, or an online test (`kind` onlinetest, `title`, `setupId`) - `usedBy`, the number of courses of open years that use it, and `lessonPlans`, its lesson plans " +
        "(`id`, `name`, `grade`) with the `courses` of the current school year that chose each. An item that is graded work - a page of kind HW, " +
        "STST, MTST or PROJ, or an online test - carries `graded`, its type, `setup`, its settings for every class (`template`, " +
        "`durationMinutes`, `lengthDays`, null when the default holds; an online test's `units`, each a question category with its number of " +
        "usable `questions`), and `readiness`: `ready`, and in `open` what is still missing (`key`). Change the settings with set_planned_setup. " +
        "`legalCompetences` lists the regulation's sentences the curriculum answers to, by grade and in order: `id`, `number` (the regulation's grade and its place within it, e.g. `4.1`), `name`, `description` (the " +
        "sentence), `subjectMatter`, `source`, `grade` and `semester` as the regulation names them, and `taughtGrade` and `taughtSemester`, where the school teaches it, both null while that is where the regulation names it; nothing is ticked on them. " +
        `Competences belong to a line (German Vorlage), not to the curriculum. ${layersText} The answer shows one line and names it in \`line\` (\`id\`, \`name\`, \`owners\`, \`default\`, \`may\`: whether you may change it; for a class's own copy \`cohort\` and \`copiedFrom\`): the one of \`lineId\`, else the line or the own copy of the class \`classId\`, else the curriculum's default line; \`lines\` lists the curriculum's lines. ` +
        `${regulationsText} The answer shows one and names it in \`regulation\`: that of the line shown, else the one of \`regulationId\`, else the one of the class or of the classes that start in the current school year; \`legalCompetences\`, \`lines\` and \`defaultLineId\` are its, \`regulations\` lists all of them, and \`otherLines\` the lines of the others. ` +
        "`competences` lists what the students are to be able to do in that line, in order: `id`, `number`, `label`, `legalId`, `name`, `description`, `semester` (`first`, " +
        "`second` or `year`), `grade`, a grade of its own or null, `taughtGrade`, the grade it is taught in, `requiredGrade`, the regulation's, and `shift`: `forward` when it is taught in an earlier grade than the regulation names, `back` when in a later one, else null. " +
        "`legalId` is the legal competence a competence belongs to, or null; they are ordered by it, those without one last, " +
        "and `label` is what the teacher sees, e.g. `5.1.3` for the third competence of legal competence `5.1`, or `4.–.1` without a legal competence - name a competence by its label; no assignment to another grade changes it. " +
        "Each block carries `covers`, the ids of the competences it covers in the line: that is what the block carries, and only a competence a block covers can be ticked on its pages. " +
        "A block stands in the school's standard or is offered (German Angebot): `offered: true` is a block of the subject that the school does not teach and that a line or a class takes; its `grade` and `semester` are then what it is meant for. " +
        "`used` says whether the line shown teaches the block - a block of the standard it does not leave out, an offered block it takes -, `left` that it leaves a block of the standard out, `taken` that it takes an offered one, and `place` (`grade`, `semester`) where the line teaches a block it places elsewhere. " +
        "`missing` lists the competences of the line shown that no block it uses covers: `id`, `label`, `name` and `blocks`, the blocks that cover it there and are not used, each with `id`, `title` and `reason` (`left`: left out, `notTaken`: offered and not taken). It is a statement and refuses nothing. " +
        "An offered block is every teacher's (create_block, update_block, delete_block); the school's standard is the admin's. A line or a class takes and leaves blocks with set_line_block and set_class_block (`use`). " +
        "Within a block, a page and an online test are part of the standard or an offer (`block-page-offers`): each carries `offered` (true: an offer, which every teacher may add and which counts for a course only once its class's line takes it) and `used`, whether the line shown counts it - a page of the standard it does not leave out, an offer it takes -, and when it is not used `reason` (`left`: left out, `notTaken`: an offer not taken). " +
        "Without a line `used` says what the school's standard uses: what is part of the standard, and no offer. A page that is not used counts for nothing in the courses of that layer: not as not planned yet, not in what a block is held by, for no graded work and no test of a test slide; what the block covers is unchanged. Add an offer with set_curriculum (`offered: true` on the item); a line or a class takes and leaves pages with set_line_pages and set_class_pages. " +
        "With `grade` the answer holds what the page of that grade shows: the blocks and lesson plans of that grade alone, the competences taught in it and every other one a block of that grade covers. Where there are any, a page and an online test carry `competences`, the ids ticked on it in the line, and an online test also " +
        "`derivedCompetences`, those of the presentations and technology sheets (`TECH`) of its units. Write them with set_legal_competences, set_competences, set_block_competences and set_competence_ticks. " +
        "A presentation (kind PRES) also carries `testRequired`, whether the teacher marked it as a test slide, `questions`, the number of usable questions " +
        "of its question set - those of `category`, the question category that matches its year, topic folder and unit number, null when the pool has none; " +
        "`expectedCategory` names where it would be - and, while it requires no test and carries competences, `testHint`: the ids of its competences that no graded work, " +
        "online test or test slide of the curriculum carries, which a test of this slide would assess. `testSlidesWithoutQuestions` counts the test slides without a question set. " +
        "Mark a slide with set_curriculum's `testRequired`. No tool creates the test of a slide: use create_test and create_sitting.",
      inputSchema: { curriculumId: id("curriculum"), grade: z.number().int().optional().describe("Only this grade (1 to 9), as its page shows it. Left out: the whole curriculum."), ...layerArgs, regulationId: id("regulation").optional().describe("A regulation of the curriculum, from `regulations`: show it with its default line, else its first line by name, else without a line. Not needed with `lineId` or `classId`, which decide it.") },
      annotations: reads,
      handler: async ({ curriculumId, grade, lineId, classId, regulationId }, req) => {
        if (regulationId !== undefined) regulationMeant(db, curriculumId, regulationId);
        const { forecasts, ...curriculum } = getCurriculum(db, curriculumId, await classScope(db, req), { grade: grade ?? null, ...(await address.shownOf(req, { lineId, classId })), regulationId: lineId === undefined && classId === undefined ? (regulationId ?? null) : null });
        return { ...withCompetenceViews(curriculum), lessonPlans: forecasts.map(({ id: lessonPlanId, name, grade: ofGrade, courses }) => ({ id: lessonPlanId, name, grade: ofGrade, courses })) };
      },
    }),
    tool({
      name: "set_curriculum",
      title: "Write a curriculum",
      description:
        "Writes a curriculum as a whole: without `curriculumId` it creates one and answers its id, with it it replaces that " +
        "curriculum's name, full name, blocks and items by what you send. The frame of a curriculum is an admin's: creating one, its name and full name, the blocks of the school's standard - their titles, grades, semesters and order -, and whether a block stands in the school's standard or is offered. " +
        "Each block takes `offered`: true for an offered block (German Angebot), which the school does not teach and a line or a class takes; left out, a block the curriculum holds under that title stays what it is and a new block stands in the school's standard. " +
        "A teacher who is not an admin may call it for an existing curriculum to change what the blocks hold, their items, and the offered blocks: send the name, the full name and every block as they are, add a new block with `offered: true`, change the title, grade or semester of an offered block, or leave an offered block out to remove it; " +
        "a call that would change the frame is refused and names each part of the frame it would change. An offered block that a line or a class takes cannot be left out: the refusal names them. " +
        "An admin who sends `offered: true` for a block of the school's standard takes it out of the standard at once, without the preview update_block gives: every line without a place of its own for it stops teaching it. To transfer a Markdown curriculum, read it with read_file, map each " +
        "linked page to its corpus path (search_corpus or list_files) and send every block with its items in order. All or " +
        "nothing: a taken or empty name, an online test's title used twice, a block without title, grade or semester, a text or note over 200 characters or a path that names " +
        "no page stores nothing, and the refusal names every refused part. A curriculum is one subject over all its grades: send the blocks of every grade, each with its `grade`. " +
        "Lesson logs keep their entries made from items that go, and a block sent under the title it has keeps its id, and with it where classes teach it and what it needs. " +
        "Graded work (a page of kind HW, STST, MTST or PROJ) and online tests keep the settings you do not send, an online test by its title. " +
        "The curriculum's lines, their competences, what blocks cover and their ticks stay as they are; a block that goes takes what it covered with it. To change the name or the full name alone, call rename_curriculum. " +
        "A presentation (kind PRES) takes `testRequired`, whether it requires a test; one that does not say keeps what is stored, so test slides stay test slides, and true on a page of another kind is refused. " +
        "A page and an online test take `offered`: true adds it to its block as an offer (German Angebot), beside what the school expects - an offer counts for a course only once its class's line takes it (set_line_pages, set_class_pages), so nobody is told it as not planned yet. Every teacher may add one and may send `offered`, also one who is not an admin. " +
        "Send `offered` on every page and online test as get_curriculum reads it: left out, a page or online test its block holds already stays what it is, and a new one - also one you move into another block - is part of the standard. `offered: false` makes an offer part of the standard for every line, `offered: true` on a page of the standard stops every line counting it. " +
        "What a line takes and leaves out stays for a page its block still holds; for a page the block holds no more it stays stored and counts for nothing. " +
        "Show the teacher what you will write before you call it.",
      inputSchema: {
        curriculumId: id("curriculum").optional().describe("The curriculum to replace; leave it out to create one."),
        name: z.string().describe("The curriculum's name, unique, at most 80 characters: the subject, e.g. WMC."),
        fullName: z.string().optional().describe("The subject's full name, at most 120 characters, e.g. Web- und Mobile Computing; may be empty. Left out: stays as it is."),
        blocks: z
          .array(
            z.object({
              grade: z.number().int().optional().describe("The grade (Schulstufe) the block is taught in, 1 to 9. A block without one is refused."),
              semester: z.number().int().describe("1 for the first semester, 2 for the second."),
              title: z.string().describe("The block's title, at most 80 characters, e.g. JPA."),
              offered: z.boolean().optional().describe("true: an offered block, outside the school's standard; `grade` and `semester` are then what it is meant for. false: a block of the school's standard. Left out: an existing block stays what it is, a new one stands in the standard."),
              items: z.array(curriculumItem).describe("The block's items in order."),
            })
          )
          .describe("The blocks of every grade, in the order they are to have within their grade and semester."),
      },
      annotations: writes,
      handler: async (args, req) => {
        // The frame is an admin's (`curriculum`): from anybody else the write may change items alone.
        const frame = await actsAsAdmin(req);
        return recorded(db, { kind: "curriculum", id: args.curriculumId ?? null }, byTool(req), () => setCurriculum(db, { ...args, frame }), { rewritten: true, idOf: (written) => written.id });
      },
    }),
    tool({
      name: "create_block",
      title: "Add an offered block",
      description:
        "Adds an offered block (German Angebot) to a curriculum: a block of the subject that the school's standard does not teach and that a line or a class takes (set_line_block, set_class_block with `use: true`). Every teacher may call it, and the block is there for everybody. " +
        "`grade` and `semester` are the place it is meant for: the page of that grade is where it is filled, and taking it places it there unless another place is sent. It holds items, is needed and needs like any block; fill it with set_curriculum or on the page of its grade. " +
        "A block of the school's standard is added by an admin with set_curriculum. Answers `block` (`id`, `title`, `grade`, `semester`, `offered`) and the curriculum's id. Ask the teacher before you call it.",
      inputSchema: {
        curriculumId: id("curriculum"),
        title: z.string().describe("The block's title, at most 80 characters, e.g. Podman."),
        grade: z.number().int().describe("The grade (Schulstufe, 1 to 9) it is meant for."),
        semester: z.number().int().describe("1 for the winter semester (WS), 2 for the summer semester (SS)."),
      },
      annotations: writes,
      handler: async ({ curriculumId, title, grade, semester }, req) => {
        const before = new Set(getCurriculum(db, curriculumId).blocks.map((block) => block.id));
        const written = recorded(db, { kind: "curriculum", id: curriculumId }, byTool(req), () => addBlock(db, curriculumId, { title, grade, semester, offered: true }));
        const block = written.blocks.find((each) => !before.has(each.id));
        return { curriculumId, block: { id: block.id, title: block.title, grade: block.grade, semester: block.semester, offered: true } };
      },
    }),
    tool({
      name: "update_block",
      title: "Change a block, or move it into or out of the school's standard",
      description:
        "Changes one block of a curriculum. For an offered block (German Angebot) every teacher may change `title`, and `grade` and `semester`, the place it is meant for; a line that took it goes on teaching it where the line placed it. " +
        "For a block of the school's standard these are an admin's, and a teacher's call is refused. " +
        "`offered` moves a block into or out of the school's standard and is an admin's alone. `offered: false` makes an offered block one of the standard: it stands in the grade and semester it was meant for, a line that took it goes on teaching it where it placed it, and every other line teaches it from then on. " +
        "`offered: true` takes a block out of the standard: a line or a class that holds a place of its own for it goes on teaching it there, as a block it takes; every other line and class stops teaching it, and what was stored as left out for it is dropped. " +
        "Without `confirm` that changes nothing and answers `changed: false` with `stops`: the `lines` (`id`, `name`, and the `classes` that follow each) and the `classes` planned for themselves that would stop teaching the block. " +
        "Show that to the admin, and call it again with `confirm: true` only after they agreed: this cannot be undone by a tool, each line has to take the block again. Nothing of the block's items, of what it covers in a line, of its ticks or of its needs changes. " +
        "Answers `block` (`id`, `title`, `grade`, `semester`, `offered`), `changed` and `stops`.",
      inputSchema: {
        blockId: id("block"),
        title: z.string().optional().describe("The new title, at most 80 characters."),
        grade: z.number().int().optional().describe("The grade (Schulstufe, 1 to 9): for an offered block the one it is meant for."),
        semester: z.number().int().optional().describe("1 for the winter semester (WS), 2 for the summer semester (SS)."),
        offered: z.boolean().optional().describe("An admin's: false makes the block one of the school's standard, true an offered block."),
        confirm: z.boolean().optional().describe("true: take the block out of the school's standard after the admin saw who stops teaching it. Needed only with `offered: true`."),
      },
      annotations: destroys,
      handler: async ({ blockId, title, grade, semester, offered, confirm }, req) => {
        const admin = await actsAsAdmin(req);
        const curriculumId = curriculumOfBlock(db, blockId);
        if (offered !== undefined && !admin) throw new ForbiddenError("exam.errors.subjectBlocks.offeredAdmin");
        requireBlockChange(db, { admin }, blockOf(db, blockId));
        const told = recorded(db, { kind: "curriculum", id: curriculumId }, byTool(req), () =>
          inTransaction(db, () => {
            if (title !== undefined) renameBlock(db, blockId, { title });
            if (grade !== undefined || semester !== undefined) moveBlock(db, blockId, { grade, semester });
            return offered === undefined ? null : setBlockOffered(db, blockId, offered, { confirm: confirm === true });
          })
        );
        const block = blockOf(db, blockId);
        return { curriculumId, block: { id: block.id, title: block.title, grade: block.grade, semester: block.semester, offered: block.offered === 1 }, ...(told ? { changed: told.changed, stops: told.stops } : {}) };
      },
    }),
    tool({
      name: "delete_block",
      title: "Remove an offered block",
      description:
        "Removes an offered block (German Angebot) of a curriculum with its items, for everybody. This cannot be undone. Every teacher may call it. Refused while a line or a class planned for itself takes the block: the refusal names them, and each gives the block back first (set_line_block, set_class_block with `use: false`). " +
        "A block of the school's standard is refused: an admin removes it with set_curriculum. What the block covered in the lines and what it needed go with it; lesson logs keep their entries made from its items. Name the block to the teacher and call it only after they agreed.",
      inputSchema: { blockId: id("block") },
      annotations: destroys,
      handler: async ({ blockId }, req) => {
        const block = blockOf(db, blockId);
        if (block.offered !== 1) throw new ForbiddenError("exam.errors.subjectBlocks.deleteStandard", { title: block.title });
        recorded(db, { kind: "curriculum", id: block.curriculum_id }, byTool(req), () => removeBlock(db, blockId));
        return { deleted: blockId, title: block.title, curriculumId: block.curriculum_id };
      },
    }),
    tool({
      name: "set_planned_setup",
      title: "Set up planned graded work",
      description:
        "Changes the settings of one planned piece of graded work of a curriculum - a page of kind HW, STST, MTST or PROJ by its `path`, or " +
        "an online test by its `setupId` (get_curriculum shows both) - for every class that uses the curriculum. Only what you send changes; " +
        "null brings a default back. `newPath` names another page of graded work instead: the item, the lesson plans' entries and what " +
        "waits in lesson logs name the new page. Homework, tests and projects already created keep what they have. Answers `graded`, `setup` and " +
        "`readiness`, what is still missing. Tell the teacher first what changes.",
      inputSchema: {
        curriculumId: id("curriculum"),
        path: z.string().optional().describe("The graded page by its corpus path, as get_curriculum shows it."),
        setupId: z.number().int().positive().optional().describe("The online test instead of a page, from get_curriculum."),
        newPath: z.string().optional().describe("Another page of graded work to put in place of `path`."),
        title: z.string().optional().describe("An online test's new title, unique within the curriculum."),
        ...plannedSettings,
        categoryIds: unitsArg,
      },
      annotations: writes,
      handler: async ({ curriculumId, ...input }, req) => recorded(db, { kind: "curriculum", id: curriculumId }, byTool(req), () => setPlanned(db, curriculumId, input)),
    }),
    tool({
      name: "set_competences",
      title: "Write the competences of a line",
      description:
        `Writes the competences of one line (German Vorlage) as a whole, in the order you send them, at most 24 taught in each grade. ${layersText} ` +
        "Name the line by `lineId` (list_lines, get_curriculum), or the planning of one class by `classId` and `curriculumId`: a class that still follows a line is cut loose by the call - it gets its own copy and follows that line no more, and the line and every other class are unchanged; the answer says so in `cutLoose`. " +
        "Yours to call for a line as one of its owners or an admin - refused otherwise, naming the owners -, and for a class as an admin or as a teacher who sees the class and whom the timetable names in that subject there. " +
        "An entry with the `id` of a competence of that line " +
        "changes it and keeps its ticks, one without adds a competence, and a competence you leave out is removed from the line with what blocks cover of it and its ticks on pages and online tests there; " +
        "when no other line and no class holds it, its ticks on gradebook columns and results go as well: read get_curriculum for that line first, send every competence that is to stay, and ask the teacher before " +
        "you call it, naming the ones that go. All or nothing: a taken, empty or long name, a description over 1000 characters, an unknown " +
        "semester, a grade outside 1 to 9, a competence without a legal competence and without a grade, or an id that is no competence of the line stores nothing, and the refusal names every refused part. " +
        "`grade` assigns a competence to the grade it is taught in, when that is another than its legal competence's; `null` takes the assignment back. `legalId` puts a competence under a " +
        "legal competence of the regulation the line belongs to: left out, a competence keeps the one it has and a new one has none; `null` takes it away. The " +
        "competences are kept in the order you send within each legal competence, so the answer's order differs from yours when you mix them. " +
        "To split a legal competence into finer competences, propose them to the teacher first and write them only after they agreed; keep the id " +
        "of the competence that exists, so it keeps its ticks. A new competence is covered by no block: say which blocks cover it with set_block_competences. Answers `line`, the `competences` with their ids, `legalId` and `label`, in their order, " +
        "and, in `removed`, each one that went with its `name`, `pageTicks`, the ticks on pages and online tests that went, and `columnTicks`, those on gradebook columns and results.",
      inputSchema: { ...layerArgs, curriculumId: id("curriculum").optional().describe("The curriculum; needed with `classId`."), competences: z.array(competenceEntry).describe("Every competence of the line, in order.") },
      annotations: destroys,
      handler: async ({ competences, ...where }, req) => {
        const written = await address.write(req, where, (lineId) => setCompetences(db, lineId, competenceInput(competences), byTool(req)));
        return {
          line: written.line,
          ...(written.cutLoose === undefined ? {} : { cutLoose: written.cutLoose }),
          competences: competenceViews(competencesOf(db, written.curriculumId, written.lineId)),
          removed: written.answer.removed.map(({ removed: gone, name, ticks, pageTicks, columnTicks }) => ({ id: gone, name, ticks, pageTicks, columnTicks })),
        };
      },
    }),
    tool({
      name: "set_block_competences",
      title: "Say which competences a block covers",
      description:
        "Replaces the competences one block of a curriculum covers in a line (German Vorlage) by `competences`, ids of competences of that line; an empty list removes them all. What a block covers is what it carries: a class owes the competences of the blocks it is taught, " +
        "and only a competence a block covers can be ticked on the block's pages and online tests. Name the line by `lineId`, or the planning of one class by `classId` - a class that still follows a line is cut loose by the call (`cutLoose`), the line stays as it is. " +
        "The same right as set_competences. A block of another curriculum and a competence the line does not hold are refused; so is, for a class that changed its line from a day on, a block that stands in a semester of an earlier line - the answer names the day that stretch ended. A competence the block covers no more loses its ticks on the block's pages and online tests in the line, but for a page another block holds that still covers it. " +
        "Answers `line`, `blockId`, `competences`, what the block covers then, and `ticks`, the number of ticks that went. Show the teacher what you will write before you call it.",
      inputSchema: { ...layerArgs, blockId: id("block"), competences: z.array(z.number().int().positive()).describe("The ids of every competence the block covers; empty for none.") },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ blockId, competences, lineId, classId }, req) => {
        const written = await address.write(req, { lineId, classId, curriculumId: classId === undefined ? undefined : curriculumOfBlock(db, blockId) }, (line) => setBlockCompetences(db, line, blockId, competences), { blockId });
        return { line: written.line, ...(written.cutLoose === undefined ? {} : { cutLoose: written.cutLoose }), ...written.answer };
      },
    }),
    tool({
      name: "set_legal_competences",
      title: "Write a curriculum's legal competences",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Writes the legal competences of one regulation (German Verordnung) of a curriculum as a whole, in the order you send them within each grade, at most 24 in each grade: the sentences of the official " +
        "curriculum (Lehrplan) that its competences answer to. `description` is the regulation's sentence word for word - do not shorten or " +
        "rephrase it -, `subjectMatter` its Lehrstoff, `source` where it stands, and `grade` and `semester` where the regulation names it. " +
        "`taughtGrade` with `taughtSemester` assigns it to where the school teaches it instead; `taughtGrade: null` takes that back. Nothing is ticked on a legal competence; the competences " +
        "below it (set_competences, `legalId`) are what pages and columns carry. An entry with the `id` of a legal competence changes it and " +
        "keeps its competences, one without adds one, and one you leave out is removed. Keep an id only while it is still the same legal competence, however it is reworded: two regulations are compared by it, and a copy counts as the same one; for another legal competence leave the id out. " +
        "Of a curriculum with several regulations name one by `regulationId`: the others stay as they are, and a change that is to hold for every class at once is made in each. Removing a legal competence removes no competence and " +
        "no tick: its competences stay, without a legal competence. All or nothing: a taken, empty or long name, a text that is too long, an " +
        "unknown semester, a missing grade or one outside 1 to 9, an id of another curriculum or regulation or more than 24 entries in a grade stores nothing, and the refusal names every refused part. " +
        "Answers the `legalCompetences` with their ids and, in `removed`, each one that went with its `name` and the `competences` that lost it.",
      inputSchema: { curriculumId: id("curriculum"), legalCompetences: z.array(legalCompetenceEntry).describe("Every legal competence of the regulation, in order."), regulationId: regulationArg("The regulation whose legal competences you write.") },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ curriculumId, legalCompetences, regulationId }, req) => {
        const { removed } = setLegalCompetences(db, curriculumId, competenceInput(legalCompetences), byTool(req), { regulationId: regulationId ?? null });
        return {
          legalCompetences: competenceViews(legalCompetencesOf(db, regulationMeant(db, curriculumId, regulationId ?? null).id)),
          removed: removed.map(({ removed: gone, name, competences }) => ({ id: gone, name, competences })),
        };
      },
    }),
    tool({
      name: "set_competence_ticks",
      title: "Tick the competences of pages",
      description:
        "Says which competences of a line (German Vorlage) the pages and online tests of its curriculum teach or assess. Name the line by `lineId`, or the planning of one class by `classId` and `curriculumId` - a class that still follows a line is cut loose by the call (`cutLoose`), the line stays as it is. The same right as set_competences. " +
        "Each entry names a page by its `path` or an online " +
        "test by its `title` and the list of `competences` by id (get_curriculum) that replaces what is ticked on it in that line; an empty list clears it. " +
        "Pages and online tests you do not name stay as they are. A page that is several items carries the same ticks in each. A competence can be ticked only where a block that holds the page or the test covers it in the line (get_curriculum `covers`; set_block_competences). An online test " +
        "takes the competences of its units' presentations and technology sheets by itself (`derivedCompetences`), which cannot be written; tick only what goes beyond " +
        "them. All or nothing: a path or title that is no item of the curriculum, an id that is no competence of the line, or a competence none of the page's or the test's blocks covers stores nothing, and the " +
        "refusal names every refused part, for the last with the blocks. The gradebook columns made from these items assess what is ticked, now and later. Show the teacher " +
        "the ticks you propose before you call it. Answers `line` and the entries as they stand.",
      inputSchema: {
        ...layerArgs,
        curriculumId: id("curriculum").optional().describe("The curriculum; needed with `classId`."),
        ticks: z
          .array(
            z.object({
              path: z.string().optional().describe("A page item by its corpus path."),
              title: z.string().optional().describe("An online test by its title, instead of `path`."),
              competences: z.array(z.number().int()).describe("The ids of the competences ticked on it; empty for none."),
            })
          )
          .describe("The pages and online tests to change."),
      },
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ ticks, ...where }, req) => {
        const written = await address.write(req, where, (lineId) => setTicks(db, lineId, ticks));
        return { line: written.line, ...(written.cutLoose === undefined ? {} : { cutLoose: written.cutLoose }), curriculumId: written.curriculumId, ticks };
      },
    }),
    tool({
      name: "delete_curriculum",
      title: "Delete a curriculum",
      gate: "admin",
      description:
        "An admin's: a teacher's call is refused. Deletes a curriculum. This cannot be undone. It leaves every study programme it was a subject of, and its lines, their competences and what classes planned for themselves in it go with it. The courses that used it have none afterwards - the answer names them - and " +
        "their lesson logs stay as they are. Name the curriculum and its courses to the teacher and call it only after they agreed.",
      inputSchema: { curriculumId: id("curriculum") },
      annotations: destroys,
      handler: async ({ curriculumId }, req) => deleteCurriculum(db, curriculumId, await classScope(db, req)),
    }),
    tool({
      name: "list_lesson_plans",
      title: "List lesson plans",
      description:
        "Lists the lesson plans (German Stoffplanung) by curriculum and name, of one curriculum when `curriculumId` is given: each with " +
        "its `id`, `name`, `grade` (the grade it belongs to), `curriculum` (`id`, `name`), `perWeek`, the number of its `lessons` per semester (`first`, `second`) and the " +
        "`courses` of the current school year that chose it, as far as you see their classes. A curriculum holds any number of lesson " +
        "plans, each of one grade and with a name unique within the curriculum; a course chooses one of its curriculum's and its grade (update_course with `lessonPlanId`).",
      inputSchema: { curriculumId: z.number().int().positive().optional().describe("Only the lesson plans of this curriculum, from list_curricula.") },
      annotations: reads,
      handler: async ({ curriculumId }, req) => withLessonPlanNames(listForecasts(db, curriculumId ?? null, await classScope(db, req))),
    }),
    tool({
      name: "get_lesson_plan",
      title: "Get a lesson plan",
      description:
        "Returns one lesson plan (German Stoffplanung) by its id, from list_lesson_plans: the expected course of a school year in " +
        "lessons, without dates. `name`, `grade`, `curriculum` (`id`, `name`), `perWeek`, the number of lessons a teaching week of it is laid " +
        "out in; `semesters` holds both semesters, each with its `lessons` in order (`number` from 1), each with its `entries` in " +
        "order - a page (`path`, `name`, `materialKind`, `note`, `dead` when the path names no page any more), a `text`, or a planned " +
        "homework's due element (`kind` due, `dueOf` its homework page's path, `title`; no page itself), or an online test (`kind` " +
        "onlinetest, `title`, `setupId`, `itemId` its item in the curriculum) - and " +
        "`originId`, the entry of another lesson plan it was copied from, or null. A lesson without entries is kept free. A due " +
        "element sets the due date of the homework taken over from its planned homework: the date of the lesson it falls on, " +
        "following that lesson until the date is set by hand or the lesson is taken over. The first entry of a graded page and an online " +
        "test carry `graded`, `setup` and `readiness`, as in get_curriculum. A presentation carries `testRequired`, `questions`, `category`, `expectedCategory` and `testHint`, as in get_curriculum. A course's " +
        "dated lessons are its lesson log: read them with get_lesson_log.",
      inputSchema: { lessonPlanId: id("lesson plan") },
      annotations: reads,
      handler: async ({ lessonPlanId }) => withLessonPlanNames(getForecast(db, lessonPlanId, { planned: true })),
    }),
    tool({
      name: "set_lesson_plan",
      title: "Write a lesson plan",
      description:
        "Writes a lesson plan (German Stoffplanung) as a whole. With `lessonPlanId` it overwrites that lesson plan: both semesters' " +
        "lessons and, when sent, the lessons a week and the `name` replace what it held. With `curriculumId`, `name` and `grade` instead it " +
        "creates a new lesson plan of that curriculum for that grade and answers it with its `id`. Never both ids; `curriculumId` without `name` or without `grade` is " +
        "refused. `grade` with `lessonPlanId` gives the lesson plan another grade, which is refused while a course uses it. An entry may name an item of any grade; a course creates graded work only from blocks of its grade and blocks it takes in (set_course_blocks). Ask the teacher first whether to create a new lesson plan (under which name) or to overwrite one of the " +
        "curriculum's (list_lesson_plans), and which. A lesson is one lesson of the class, in order; a page that takes three lessons is " +
        "in three lessons, a buffer is a lesson without entries. A test is its page (kind STST or MTST) or an online test of the curriculum " +
        "(`{ itemId }`), a project its page (kind PROJ); only a test without either is a text. Every course that chose the lesson plan shows it " +
        "at once in the lessons of its lesson log not yet planned. Overwriting gives every entry a new id: entries a lesson log took " +
        "over from the old lesson plan stay, but texts and pages taken over by id no longer count as taken over, so the lesson plan " +
        "lesson a course reached (`deviation.reached`) can drop until its lesson log takes the lessons over anew. For small " +
        "corrections use edit_lesson_plan, which keeps every other entry's id. The first entry of a homework page (kind HW) is a " +
        "planned homework: a course shows it as a planned hand-out brick, and taking its lesson over creates the homework; the first entry of a short test's, test's or project's page " +
        "and an online test create theirs the same way. An " +
        "entry `{ dueOf: <that page's path> }` in a later lesson of the same semester is its due element: the homework taken over " +
        "is due on the date that lesson falls on and follows that lesson until its date is set by hand or the lesson is taken " +
        "over; without one it is due 7 days after its hand-out lesson. A due element before its planned homework, in another " +
        "semester, without one, or a second one of a page is refused at its entry. All " +
        "or nothing: a path that names no page, a text or note over 200 characters, lessons a week outside 1 to 10 or a name that is " +
        "refused (1 to 80 characters, unique within the curriculum) stores nothing, and the refusal names every refused part. Show " +
        "the teacher the whole lesson plan as a table and call this only after they agreed. It never takes a course: a course's " +
        "lessons are written with set_lesson_log, and its choice of lesson plan with update_course.",
      inputSchema: {
        lessonPlanId: z.number().int().positive().optional().describe("The lesson plan to overwrite, from list_lesson_plans."),
        curriculumId: z.number().int().positive().optional().describe("The curriculum to create a new lesson plan of, with `name`."),
        name: z.string().optional().describe("The new lesson plan's name, or a new name for the one overwritten; 1 to 80 characters."),
        grade: z.number().int().optional().describe("The grade (Schulstufe, 1 to 9) the lesson plan belongs to: required for a new one."),
        lessonsPerWeek: z.number().int().optional().describe("How many lessons a teaching week of the lesson plan has, 1 to 10; left out it stays (3 for a new one)."),
        firstSemester: lessonPlanLessons("first"),
        secondSemester: lessonPlanLessons("second"),
      },
      annotations: writes,
      handler: async ({ lessonPlanId, curriculumId, name, grade, ...input }, req) => {
        const written = recorded(db, { kind: "forecast", id: lessonPlanId ?? null }, byTool(req), () => setForecast(db, { forecastId: lessonPlanId, curriculumId, name, grade }, input), { rewritten: true, idOf: (made) => made.id });
        // The due dates that follow a due element of it follow at once (homework-due-element-and-matching D4).
        followDueOfForecast(db, written.id);
        return withLessonPlanNames(written);
      },
    }),
    tool({
      name: "edit_lesson_plan",
      title: "Edit single entries of a lesson plan",
      description:
        "Changes a lesson plan (German Stoffplanung) by `operations`, applied in order, all or nothing: `add` a page (`path`, " +
        "optional `note`), a `text`, an online test of the curriculum (`itemId`) or a planned homework's due element (`dueOf`, its homework page's path) to lesson `lesson` of " +
        "`semester` at `position` (from 1; its end if omitted) - a due element only in a later lesson of the same semester than " +
        "its planned homework, one per page, and it sets the due date of the homework taken over, which follows that lesson " +
        "until set by hand; `remove` an entry by `entryId` (removing a planned homework removes its due element too); `move` an entry to a lesson and position; `note` changes a page's note or a text's text; `addLesson` adds an " +
        "empty lesson at `position` of a semester (its end if omitted); `removeLesson` removes a lesson with its entries. Lessons and " +
        "positions count as the lesson plan stands when the operation runs, so later operations see the earlier ones. Every entry " +
        "not removed keeps its id, so entries taken over into lesson logs keep counting as taken over - prefer this to " +
        "set_lesson_plan for corrections. With an entry or lesson that does not exist, a path that names no page or a text or note " +
        "over 200 characters nothing is stored, and the refusal names every refused operation (`operations[i]`). Answers the lesson " +
        "plan as get_lesson_plan does. Tell the teacher first what changes.",
      inputSchema: {
        lessonPlanId: id("lesson plan"),
        operations: z.array(lessonPlanOperation).min(1).describe("The operations, in order."),
      },
      annotations: writes,
      handler: async ({ lessonPlanId, operations }, req) => {
        const edited = recorded(db, { kind: "forecast", id: lessonPlanId }, byTool(req), () => editForecast(db, lessonPlanId, operations));
        followDueOfForecast(db, lessonPlanId);
        return withLessonPlanNames(edited);
      },
    }),
    tool({
      name: "get_lesson_log",
      title: "Get a course's lesson log",
      description:
        "Returns the lesson log (German Lehrstoff) of a course for its school year, or for the weeks from `from` to `to`: `columns`, " +
        "its weekly lessons (weekday 1 Monday to 5 Friday, period, title, teachers); per week (`weeks`) its Monday, `notes`, the " +
        "`tasks` (homework and projects) whose hand-out or due brick found no lesson, with `role` and `date`, and the `sittings` of " +
        "tests that overlap no lesson (each with `movable`); per dated lesson (`lessons`, one per " +
        "column, null where the date lies outside the range) its date, period, `cancelled` with `cancelledBy.label` (the time off's " +
        "name), the sittings in it, and its `entries` in order - a page (`path`, `materialKind`, `note`, `dead`) or a `text`, each " +
        "with `held` when it was held (taught), `continued` for a continuation, `reachedTo` (how far the class got, 'up to') and " +
        "`continuedFrom` (where a continuation goes on, 'from'), each null when not set - or a task brick (`kind` task): a homework's or project's (`taskKind`) hand-out or due brick " +
        "(`role` handout or due) with `taskId`, `name`, its current `dueDate` and `handoutPath`, its handout's page (a project's: group " +
        "1's), null without one. A page entry that is the handout of a homework or project of the course carries `coveredByTask` " +
        "(`taskId`, `kind`, `name`): do not plan it again as a page. Task bricks are placed by themselves - the hand-out " +
        "brick in the first lesson on or after the hand-out day, the due brick in the last lesson on or before the due date - and are " +
        "not planned content: a lesson holding only task bricks still shows the lesson plan, and only a homework's bricks leave it unplanned. " +
        "Per dated lesson also `runningProjects`, the projects that run in it (`name`, `dueDate`): every lesson after a project's " +
        "hand-out brick and before its due brick, up to the day an ended project was ended. They are not entries - never send " +
        "them back with set_lesson_log - and content can still be planned in such a lesson. Also `orphans`, entries on a date and period that is no lesson any more, the course's " +
        "`curriculum` and `infoPage`, and `next`, the next lesson that takes place. For a course that chose a lesson plan " +
        "(`usesLessonPlan`, `lessonPlan` its `id` and `name`), each open lesson - from today, taking place, without entries " +
        "and without a test - carries apart from its entries the `lessonPlan` entries it shows (`lessonPlanEntryId`, a page or a " +
        "text) and `lessonPlanLesson` " +
        "(`semester`, `number`). A lesson plan entry that is a planned homework - the first entry of a homework page (kind HW) in " +
        "the lesson plan - carries `plannedHomework` (`path`, `title`, `dueDate`, `candidates`). With a due element in the lesson " +
        "plan, `dueDate` is the date of the lesson that due element falls on, and that lesson shows it among its `lessonPlan` " +
        "entries as `{ kind: due, dueOf, title, dueDate, lessonPlanEntryId }` (with `taskId` once its homework exists and follows " +
        "it; taking that lesson over fixes the homework's due date there). Without one it is due 7 days after the lesson; the last " +
        "lesson on or before that due date names it in `plannedDue` (`lessonPlanEntryId`, `path`, `title`, `dueDate`), a week " +
        "without such a lesson in its own `plannedDue`. Neither is an entry. A planned homework whose page is already a " +
        "homework's handout is not shown. `candidates` are the course's homework columns without a handout whose name matches " +
        "the page's title (`columnId`, `name`, `dueDate`): such an old column is probably that homework - after asking the " +
        "teacher, give it the page with update_column's `handout`, and the planned homework is no longer shown. " +
        "Every planned piece of graded work - a homework, short test, test, project or online test - carries `planned`: `kind`, `title`, " +
        "`readiness` (`ready`, and in `open` the `key` of what is missing) and for an online test its `units`, each with `categoryId`, `name` " +
        "and the number of usable `questions`. Taken over but not possible to create yet, it stands among the entries as `kind` planned with " +
        "`waiting`, the reason, and never appears by itself: the page's \"Create now\" creates it once that is settled. Created, its task brick or " +
        "sitting carries `graded` and `readiness`, a sitting of an online test its `units` too. When an online test has `questions-missing`, " +
        "ask the teacher for the scope first, then write the questions into its units (skill generate-online-test-questions), then have the teacher press \"Create now\". " +
        "`deviation` tells for the current semester how many lessons took place (`tookPlace`), the lesson " +
        "of the lesson plan reached (`reached`), `behind` (negative when ahead), `unfit` (lessons of the lesson plan that no longer " +
        "fit) and `semesters` with `reached` per semester. An entry of the lesson log taken over from a lesson plan carries " +
        "`lessonPlanEntryId`: the lesson plan entry it came from or, when that was a copy, the original the copy was made from - so it " +
        "counts in every copy of that lesson plan. Lesson plan entries are not entries of the lesson log: write them with " +
        "set_lesson_log, each naming its `lessonPlanEntryId`, to take them over - a lesson written so counts as taken over even " +
        "when you leave entries out. A presentation of the course's curriculum carries `slide`: `testRequired`, `questions`, `category` and `expectedCategory` as in get_curriculum, " +
        "`test` - the test the course created from that slide (`id`, `kind`, `name`), or null -, `error` for a test slide without questions in a course that weighs online tests, " +
        "`offer`, the kind of test the teacher's page offers on the held entry (`onlinetest`, `shorttest`, `test`) or null, and `unweighed` for a test slide in a course that weighs no test. " +
        "No tool creates that test: use create_test and create_sitting. " +
        "`grade` is the grade (Schulstufe) the course works on, from its class's name, or null: then it works on the whole curriculum. A course works on the blocks its class teaches in that grade. " +
        "`movedIn` lists the blocks of another grade the class moved into this one: `blockId`, `title`, `grade` and `semester` (the class's place), `school` (`grade`, `semester`, where the school has it), `by`, `at`. " +
        "`moved` lists the blocks of this grade the class teaches somewhere else, with the same fields; one moved to another grade is not this course's any more. " +
        "A class is taught a block where the line it follows places it, or where the class itself does (get_class_curriculum, set_class_block), for all its school years; `classBoard` names that board (`classId`, `href`), or is null for a class without a study programme. " +
        "A lesson plan's entry whose page or online test stands only in a block the class teaches in another grade carries `otherBlock` (`id`, `grade`, `title`): it is shown as any entry and creates no graded work. " +
        "`unusedItems` lists the pages and online tests of the course's blocks that the line its class follows does not use (`block-page-offers`): `blockId`, `block` (its title), `path` or `setupId`, `name`, `offered`, `used: false` and `reason` - `notTaken` for an offer the line does not take, `left` for a page of the standard it leaves out. " +
        "Such an item is not planned matter of the course: it is not among what is not planned yet, creates no graded work and asks for no test, so do not tell it as missing and do not plan it unless the teacher asks - it can still be written into a lesson as any page. Every other page and online test of the course's blocks (get_curriculum with `classId`) is used. A line or a class takes and leaves pages with set_line_pages and set_class_pages. " +
        "`doneEarlier` lists what the course did before this school year (set_done_earlier): `pages`, their paths, and `onlineTests` (`setupId`, `title`). " +
        "The lesson plan that shows through leaves these out and passes over a lesson that holds nothing else but texts; do not plan them again unless the teacher asks. " +
        "`notDone` lists, shaped the same, what the course does not do on purpose (set_not_done): the class did NOT have these - nothing of them counts as held or covered -, and they are planned as what is done earlier: left out of the lesson plan that shows through, not among what is not planned yet, no graded work and no test from them. Do not tell them as missing and do not plan them unless the teacher asks. " +
        "`takenOffers` lists the offers (German Angebot) of the course's blocks that the line its class follows takes: `blockId`, `block`, `path` or `setupId`, `name`, `offered: true` and `used: true`. They count as any page of the standard does; they are the optional part of their block, so they are what a class short of time would leave out first (set_not_done). Every page and online test of the course's blocks that is in neither `takenOffers` nor `unusedItems` is part of the standard.",
      inputSchema: {
        courseId: id("course"),
        from: isoDate.optional().describe("The first date of the range, YYYY-MM-DD."),
        to: isoDate.optional().describe("The last date of the range, YYYY-MM-DD."),
      },
      annotations: reads,
      handler: async ({ courseId, from = null, to = null }, req) => {
        const course = await courseOf(req, courseId);
        const read = planOf(db, course, periods, { from, to, people: directory().people });
        const told = withLessonPlanNames(withRunningProjects(withCandidates(withPlannedUnits(db, read), homeworkWithoutHandout(db, course))));
        // What the course's line does not use of its blocks (`block-page-offers`), named and said in the words of get_curriculum: `used: false` with the reason.
        const titleOf = db.prepare("SELECT title FROM curriculum_block WHERE id = ?");
        const plan = {
          ...told,
          unusedItems: (told.unusedItems ?? []).map(({ blockId, path, setupId, offered, reason }) => ({ blockId, block: titleOf.get(blockId)?.title ?? null, path, setupId, name: pageTitle(db, { path, setupId }), offered, used: false, reason })),
          // The offers the line takes, said the same way: `offered: true`, `used: true` (`block-page-offers`, "An offer the line takes is named where it is planned").
          takenOffers: (told.takenOffers ?? []).map(({ blockId, path, setupId }) => ({ blockId, block: titleOf.get(blockId)?.title ?? null, path, setupId, name: pageTitle(db, { path, setupId }), offered: true, used: true })),
        };
        return plan.hasPeriods ? plan : { ...plan, note: "This instance has no periods configured, so there are no lesson logs." };
      },
    }),
    tool({
      name: "set_lesson_log",
      title: "Write a course's lesson log",
      description:
        "Writes dated lessons of a course's lesson log (German Lehrstoff): each lesson you name by `date` and `period` gets exactly " +
        "the `entries` you send, in that order, replacing what it held. Each page or text entry says whether it was `held` (taught; " +
        "only in a lesson on or before today), whether it is `continued`, and its `reachedTo` ('up to') and `continuedFrom` ('from'); " +
        "left out, it is not held, not continued and has neither text. Held is a mark of an entry, never of a lesson: held entries stay " +
        "in their lesson when the lesson log is shifted. Each week you name by its Monday gets the `notes` you send. Lessons and weeks you do not name stay as they are. Read the " +
        "lesson log with get_lesson_log first and show the teacher what will change. All or nothing: a date and period that is no " +
        "lesson of the course, a path that names no page, a text or note over 200 characters, an 'up to' or 'from' over 100, an " +
        "entry marked as held in a future or cancelled lesson, a task brick marked as held or given either text, or a " +
        "closed school year stores nothing, and the refusal names every refused part. A cancelled lesson is written and named in " +
        "the answer's `cancelled`. Task bricks of homework and projects are never made or removed here: a lesson you name that holds one " +
        "has to list it again as `{ task, role }` - in its own list or in another named lesson's, which moves it there. Moving a " +
        "task brick onto a lesson of another date, today or later, sets the task's date to that lesson's: a due brick the due date " +
        "(not of an ended project), a hand-out brick the hand-out day of a homework not yet handed out, or the planned start of a project not yet " +
        "started. The hand-out day of a task not handed out yet is the date of the lesson its hand-out brick stands in, checked whenever one of its two bricks moves. " +
        "When hand-out day and due date would cross, the other one moves along by about 7 days: the due date to 7 days after the hand-out day, " +
        "the hand-out onto a lesson that takes place, the last one at least 7 days before the due date or else the first after that and before the due date; " +
        "without such a lesson, today or later, the call is refused, naming the task, and stores nothing. The deadline on the submission " +
        "platform follows. The answer's `moved` names each homework and project whose dates changed (`id`, `kind`, `name`, `visibleFrom` - " +
        "a project's planned start, null without one -, `dueDate`): tell the teacher. A call that leaves a task " +
        "brick in no lesson, or names one that does not exist, stores nothing. To take a lesson over from the course's lesson plan, " +
        "send its entries with their `lessonPlanEntryId` (shortened if you like): it counts as that lesson plan lesson. Naming a " +
        "planned homework that way creates the homework - handout the page, visible from the lesson's date, due 7 days later and " +
        "following that day, named by its handout - with its hand-out brick in that place; a short test, test or online test named that way is created with its sitting in that " +
        "lesson, a project with its planned start on that day. With a due element in the lesson plan " +
        "a homework is due on the date of the lesson that element falls on instead and follows that lesson. Naming a due element's " +
        "`lessonPlanEntryId` takes its homework's due brick into that lesson and fixes the due date there; it needs the homework " +
        "to exist or its planned homework named in the same call. The answer's `homework` names each with " +
        "`id` and `dueDate`, `created` the other graded work made (`kind`, `id`, `name`, `date`), and `waiting` what could not be created yet and why: it stays in the " +
        "lesson as a waiting entry, which you keep with `{ waitingEntryId }` when you write that lesson again. A lesson plan entry not of the course's lesson plan, one named twice, or graded work already " +
        "created or handed out in the course (named in the refusal) stores nothing.",
      inputSchema: {
        courseId: id("course"),
        lessons: z
          .array(
            z.object({
              date: isoDate,
              period: z.number().int(),
              entries: z.array(logEntry).describe("The lesson's entries in order; an empty list empties it of pages and texts."),
              held: z.unknown().optional().describe("Not accepted: a lesson is never held, its entries are - send `held` on each entry."),
            })
          )
          .optional()
          .describe("The lessons to write."),
        weeks: z
          .array(z.object({ monday: isoDate.describe("The week's Monday."), notes: z.array(z.string()).describe("The week's notes, each 1 to 200 characters.") }))
          .optional()
          .describe("The weeks whose notes to replace."),
      },
      annotations: writes,
      handler: async ({ courseId, lessons = [], weeks = [] }, req) => {
        const made = [];
        const course = await courseOf(req, courseId);
        const answer = withLessonPlanNames(recorded(db, { kind: "course", id: course.id }, byTool(req), () => setLessonPlan(db, course, periods, { lessons, weeks }, { username: identityOf(req), made }), { rewritten: true }));
        // The students' streams hear of new sittings; assignments come after the commit, as for a new column (homework-from-lesson-plan D4, assessments-from-planning D11).
        if (made.some((item) => item.testId !== null)) notifySittings();
        await startPlannedAssignments(db, made, { by: identityOf(req) });
        return answer;
      },
    }),
    tool({
      name: "set_done_earlier",
      title: "Mark parts of a curriculum as done earlier in a course",
      description:
        "Marks pages and online tests of a course's curriculum as done earlier - taught before this school year, e.g. last year -, or takes the mark away, " +
        "as \"Done earlier\" on the lesson log's panel does. For this course only: the curriculum, its lesson plans and every other course stay as they are. " +
        "Give either `blockId` (get_curriculum), which takes every page and online test the block holds now, or `items`, each a page by `path` or an online test by `setupId`; " +
        "`done` true marks, false unmarks. All or nothing. What is done earlier is left out of the lesson plan that shows through in the lesson log, " +
        "creates no graded work, asks for no test of a test slide, and no longer counts as not planned; a competence only such items would assess is " +
        "told as covered earlier in the gradebook (`missing.coveredEarlier`) instead of not assessed. Entries the lesson log already holds stay, and a page done earlier can still be planned. " +
        "Refused in a closed school year, for a course without a curriculum, for what is no page or online test of it, and for graded work the course has created already. " +
        "A page carries one mark: marking it as done earlier takes \"not done, on purpose\" (set_not_done) away from it. Use set_not_done instead when the class did not have the matter and will not have it. " +
        "Answers `doneEarlier`, what is marked afterwards: `pages` and `onlineTests` (`setupId`, `title`). Ask the teacher before you call it.",
      inputSchema: {
        courseId: id("course"),
        blockId: z.number().int().optional().describe("A block of the course's curriculum: every page and online test it holds."),
        items: z
          .array(z.object({ path: z.string().optional().describe("A page's corpus path."), setupId: z.number().int().optional().describe("An online test's setupId.") }))
          .max(500)
          .optional()
          .describe("Pages and online tests of the course's curriculum, instead of blockId."),
        done: z.boolean().describe("true: done earlier; false: not done earlier any more."),
      },
      annotations: writes,
      handler: async ({ courseId, blockId, items, done }, req) => ({ doneEarlier: setDoneEarlier(db, await courseOf(req, courseId), { blockId, items, done }, { username: identityOf(req) }) }),
    }),
    tool({
      name: "set_not_done",
      title: "Mark pages of a curriculum as not done, on purpose, in a course",
      description:
        "Marks pages and online tests of a course's curriculum as not done, on purpose, in that course - a deepening a class short of time leaves out -, or takes the mark away, " +
        "as \"Not done, on purpose\" on the lesson log's panel does. For this course only: the curriculum, its lesson plans, the line and every other course stay as they are, " +
        "and the class goes on following its line - unlike set_class_pages, which leaves a page out for the class by cutting the class loose from its line, so that later changes of the line reach it no more. " +
        "It differs from set_done_earlier in what it says: the class did NOT have the matter. Nothing counts as held (get_class_curriculum and compare_class_line count such a page on neither side and name it in `notDone`) " +
        "and nothing as covered: a competence only such a page would assess stays not assessed in the gradebook, and what the course owes does not change. Tell the teacher that before the call. " +
        "In planning it acts as done earlier does: the page is left out of the lesson plan that shows through in the lesson log (the lessons behind it move up), creates no graded work, " +
        "asks for no test of a test slide, and no longer counts as not planned. Entries the lesson log already holds stay, and the page can still be written into a lesson. " +
        "`items` are pages by `path` and online tests by `setupId`; it takes no block - a whole block left out is the line's or the class's choice (set_line_block, set_class_block). `done` true marks, false unmarks. All or nothing. " +
        "A page carries one mark: marking it takes \"done earlier\" away from it. " +
        "Refused, with the reason and nothing stored: in a closed school year, for a course without a curriculum, for what is no page or online test of the blocks the course is shown, " +
        "for graded work the course has created already, and for a page or an online test the course's line does not use (get_lesson_log `unusedItems`), which counts for the course in no way already. " +
        "Answers `notDone` and `doneEarlier`, what is marked afterwards: each `pages` and `onlineTests` (`setupId`, `title`). Undo it by calling it with `done: false`. Ask the teacher before you call it.",
      inputSchema: {
        courseId: id("course"),
        items: z
          .array(z.object({ path: z.string().optional().describe("A page's corpus path."), setupId: z.number().int().optional().describe("An online test's setupId.") }))
          .min(1)
          .max(500)
          .describe("Pages and online tests of the course's curriculum."),
        done: z.boolean().describe("true: not done, on purpose; false: the mark is taken away."),
      },
      annotations: writes,
      handler: async ({ courseId, items, done }, req) => {
        const course = await courseOf(req, courseId);
        return { notDone: setNotDone(db, course, { items, done }, { username: identityOf(req) }), doneEarlier: doneEarlierView(db, course) };
      },
    }),
    tool({
      name: "shift_lesson_log",
      title: "Shift a course's lesson log",
      description:
        "Shifts everything of a course's lesson log from a lesson on by one lesson, as the lesson's menu on the lesson log's page " +
        "does. Only entries that are not held move: held entries stay in their lesson, and what arrives stands after them. `push` " +
        "moves the lesson's entries to the next lesson that takes place, and so on to the end of the " +
        "year, where the last lesson keeps both - for a lesson that fell out. `pull` moves the following entries back into this " +
        "lesson, which must hold no entry that is not held - to close a gap. `scope` `column` keeps to the lesson's weekday and " +
        "period, `all` runs across all columns in order of date and period. Cancelled lessons are passed over. Answers the lessons whose content " +
        "changed, and in `moved` each homework and project whose dates changed (`id`, `kind`, `name`, `visibleFrom` - a project's planned " +
        "start, null without one -, `dueDate`): a task brick carried onto a lesson of another date, today or later, sets the task's date to that " +
        "lesson's - a due brick the due date, a hand-out brick the hand-out day while the task is not handed out yet, which is always the date of its brick's lesson; dates that would " +
        "cross move along by about 7 days, the hand-out onto a lesson that takes place, a shift without such a lesson before the due date is " +
        "refused and stores nothing, and the deadline on the submission platform follows. Tell the teacher first what moves.",
      inputSchema: {
        courseId: id("course"),
        date: isoDate,
        period: z.number().int(),
        direction: z.enum(["push", "pull"]),
        scope: z.enum(["column", "all"]).optional().describe("column (the default) or all."),
      },
      annotations: writes,
      handler: async ({ courseId, date, period, direction, scope = "column" }, req) => {
        const moved = [];
        const changed = withLessonPlanNames(shiftPlan(db, await courseOf(req, courseId), periods, { from: { date, period }, direction, scope }, { moved }));
        return { changed, moved };
      },
    }),
  ];
}
