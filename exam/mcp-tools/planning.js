/**
 * Curricula and lesson plans over MCP (`mcp-planning-tools`,
 * curriculum-and-lesson-plan design D9), over the services the pages call:
 * the curricula for every teacher, a course's plan within the classes the
 * teacher sees. No tool for single drags: an assistant reads the plan and
 * writes the lessons it changes, or shifts.
 *
 * A curriculum's forecast (`lesson-forecast`, design D7) is read and written
 * as a whole; deriving one is the LLM's work (skill `generate-forecast`).
 */

import { z } from "zod";

import { getCourse } from "../classes.js";
import { deleteCurriculum, getCurriculum, listCurricula, setCurriculum } from "../curriculum.js";
import { classScope, identityOf } from "../gate.js";
import { planOf, setLessonPlan, shiftPlan } from "../plan.js";
import { getForecast, setForecast } from "../forecast.js";
import { destroys, id, reads, writes } from "./shared.js";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");

const curriculumItem = z
  .object({
    kind: z.enum(["page", "text", "divider"]),
    path: z.string().optional().describe("For a page: its corpus path, e.g. WMC 4/JPA/(04) Queries (PRES).md."),
    note: z.string().nullable().optional().describe("For a page: a note of at most 200 characters, e.g. 'bis Contexts'."),
    text: z.string().optional().describe("For a text: the text, 1 to 200 characters."),
  })
  .describe("A page of the corpus with an optional note, a line of text, or a divider.");

const planEntry = z
  .object({
    path: z.string().optional().describe("A page of the corpus by its path."),
    note: z.string().nullable().optional().describe("The page's note, at most 200 characters."),
    text: z.string().optional().describe("A text entry instead of a page, 1 to 200 characters."),
  })
  .describe("A page with an optional note, or a text.");

const forecastLessons = (semester) =>
  z
    .array(z.object({ entries: z.array(planEntry).describe("The lesson's entries in order; an empty list keeps the lesson free (a buffer).") }))
    .describe(`The lessons of the ${semester} semester in order; an empty list leaves it without a forecast.`);

export function planningTools(db, { tool, seen, directory, periods = [] }) {
  const courseOf = async (req, courseId) => getCourse(db, await seen(req, "course", courseId));
  return [
    tool({
      name: "list_curricula",
      title: "List curricula",
      description:
        "Lists the curricula of the instance by name, each with the number of its items (dividers not counted) and the courses of " +
        "the current school year that use it, as far as you see their classes. A curriculum belongs to no school year; parallel " +
        "classes share one.",
      inputSchema: {},
      annotations: reads,
      handler: async (args, req) => ({ curricula: listCurricula(db, await classScope(db, req)) }),
    }),
    tool({
      name: "get_curriculum",
      title: "Get a curriculum",
      description:
        "Returns a curriculum: its name and its `blocks` in order, each with its `semester` (1 or 2), its `title` and its `items` in " +
        "order - a page (`path`, `name`, `materialKind` such as PRES, TECH or EXE, `note`, `dead` when the path names no page any " +
        "more), a text, or a divider - and `usedBy`, the number of courses of open years that use it.",
      inputSchema: { curriculumId: id("curriculum") },
      annotations: reads,
      handler: async ({ curriculumId }, req) => getCurriculum(db, curriculumId, await classScope(db, req)),
    }),
    tool({
      name: "set_curriculum",
      title: "Write a curriculum",
      description:
        "Writes a curriculum as a whole: without `curriculumId` it creates one and answers its id, with it it replaces that " +
        "curriculum's name, blocks and items by what you send. To transfer a Markdown curriculum, read it with read_file, map each " +
        "linked page to its corpus path (search_corpus or list_files) and send every block with its items in order. All or " +
        "nothing: a taken or empty name, a block without title or semester, a text or note over 200 characters or a path that names " +
        "no page stores nothing, and the refusal names every refused part. Lesson plans keep their entries made from items that go. " +
        "Show the teacher what you will write before you call it.",
      inputSchema: {
        curriculumId: id("curriculum").optional().describe("The curriculum to replace; leave it out to create one."),
        name: z.string().describe("The curriculum's name, unique, at most 80 characters, e.g. WMC 4."),
        blocks: z
          .array(
            z.object({
              semester: z.number().int().describe("1 for the first semester, 2 for the second."),
              title: z.string().describe("The block's title, at most 80 characters, e.g. JPA."),
              items: z.array(curriculumItem).describe("The block's items in order."),
            })
          )
          .describe("The blocks in order: those of the first semester, then those of the second."),
      },
      annotations: writes,
      handler: async (args) => setCurriculum(db, args),
    }),
    tool({
      name: "delete_curriculum",
      title: "Delete a curriculum",
      description:
        "Deletes a curriculum. This cannot be undone. The courses that used it have none afterwards - the answer names them - and " +
        "their lesson plans stay as they are. Name the curriculum and its courses to the teacher and call it only after they agreed.",
      inputSchema: { curriculumId: id("curriculum") },
      annotations: destroys,
      handler: async ({ curriculumId }, req) => deleteCurriculum(db, curriculumId, await classScope(db, req)),
    }),
    tool({
      name: "get_forecast",
      title: "Get a curriculum's forecast",
      description:
        "Returns the forecast of a curriculum: the expected course of its school year in lessons, without dates. `perWeek` is the " +
        "number of lessons a teaching week of it is laid out in; `semesters` holds both semesters, each with its `lessons` in order " +
        "(`number` from 1), each with its `entries` in order - a page (`path`, `name`, `materialKind`, `note`, `dead` when the path " +
        "names no page any more) or a `text`. A lesson without entries is kept free. A curriculum without lessons has no forecast.",
      inputSchema: { curriculumId: id("curriculum") },
      annotations: reads,
      handler: async ({ curriculumId }) => getForecast(db, curriculumId),
    }),
    tool({
      name: "set_forecast",
      title: "Write a curriculum's forecast",
      description:
        "Writes the forecast of a curriculum as a whole: both semesters' lessons and, when sent, the lessons a week replace what it " +
        "held. A lesson is one lesson of the class, in order; a page that takes three lessons is in three lessons, a test or a buffer " +
        "is a text or a lesson without entries. Every course that uses the curriculum and has the forecast switched on shows it at " +
        "once in its lessons not yet planned; entries a plan took over from the old forecast stay. All or nothing: a path that names " +
        "no page, a text or note over 200 characters or lessons a week outside 1 to 10 stores nothing, and the refusal names every " +
        "refused part. Show the teacher the whole forecast as a table and call this only after they agreed.",
      inputSchema: {
        curriculumId: id("curriculum"),
        lessonsPerWeek: z.number().int().optional().describe("How many lessons a teaching week of the forecast has, 1 to 10; left out it stays."),
        firstSemester: forecastLessons("first"),
        secondSemester: forecastLessons("second"),
      },
      annotations: writes,
      handler: async ({ curriculumId, ...input }) => setForecast(db, curriculumId, input),
    }),
    tool({
      name: "get_lesson_plan",
      title: "Get a course's lesson plan",
      description:
        "Returns the lesson plan of a course for its school year, or for the weeks from `from` to `to`: `columns`, its weekly " +
        "lessons (weekday 1 Monday to 5 Friday, period, title, teachers); per week (`weeks`) its Monday, `notes`, the `homework` " +
        "handed out and due in it and the `sittings` of tests that overlap no lesson; per dated lesson (`lessons`, one per column, " +
        "null where the date lies outside the range) its date, period, `cancelled` with `cancelledBy.label` (the time off's name), " +
        "`held`, the sittings in it, and its `entries` in order - a page (`path`, `materialKind`, `note`, `dead`) or a `text`, " +
        "`continued` for a continuation. Also `orphans`, entries on a date and period that is no lesson any more, the course's " +
        "`curriculum` and `infoPage`, and `next`, the next lesson that takes place. For a course that uses the forecast " +
        "(`usesForecast`), each open lesson - from today, taking place, not held, without entries and without a test - carries " +
        "apart from its entries the `forecast` entries it shows (`forecastEntryId`, a page or a text) and `forecastLesson` (`semester`, " +
        "`number`), and `deviation` tells for the current semester how many lessons took place (`tookPlace`), the forecast lesson " +
        "reached (`reached`), `behind` (negative when ahead), `unfit` (forecast lessons that no longer fit) and `semesters` with " +
        "`reached` per semester. Forecast entries are not entries of the plan: write them with set_lesson_plan to plan them.",
      inputSchema: {
        courseId: id("course"),
        from: isoDate.optional().describe("The first date of the range, YYYY-MM-DD."),
        to: isoDate.optional().describe("The last date of the range, YYYY-MM-DD."),
      },
      annotations: reads,
      handler: async ({ courseId, from = null, to = null }, req) => {
        const course = await courseOf(req, courseId);
        const plan = planOf(db, course, periods, { from, to, people: directory().people });
        return plan.hasPeriods ? plan : { ...plan, note: "This instance has no periods configured, so there are no lesson plans." };
      },
    }),
    tool({
      name: "set_lesson_plan",
      title: "Write a course's lesson plan",
      description:
        "Writes dated lessons of a course: each lesson you name by `date` and `period` gets exactly the `entries` you send, in that " +
        "order, replacing what it held; `held` marks it as held (only on or before today) or not. Each week you name by its Monday " +
        "gets the `notes` you send. Lessons and weeks you do not name stay as they are. Read the plan with get_lesson_plan first and " +
        "show the teacher what will change. All or nothing: a date and period that is no lesson of the course, a path that names no " +
        "page, a text or note over 200 characters, a future lesson marked as held or a closed school year stores nothing, and the " +
        "refusal names every refused part. A cancelled lesson is written and named in the answer's `cancelled`.",
      inputSchema: {
        courseId: id("course"),
        lessons: z
          .array(
            z.object({
              date: isoDate,
              period: z.number().int(),
              entries: z.array(planEntry).describe("The lesson's entries in order; an empty list empties it."),
              held: z.boolean().optional(),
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
      handler: async ({ courseId, lessons = [], weeks = [] }, req) => setLessonPlan(db, await courseOf(req, courseId), periods, { lessons, weeks }, { username: identityOf(req) }),
    }),
    tool({
      name: "shift_lesson_plan",
      title: "Shift a course's lesson plan",
      description:
        "Shifts everything from a lesson on by one lesson, as the lesson's menu on the plan's page does. `push` moves the lesson's " +
        "entries to the next lesson that takes place and was not held, and so on to the end of the year, where the last lesson keeps " +
        "both - for a lesson that fell out. `pull` moves the following entries back into this lesson, which must be empty - to close " +
        "a gap. `scope` `column` keeps to the lesson's weekday and period, `all` runs across all columns in order of date and period. " +
        "Cancelled and held lessons are passed over. Answers the lessons whose content changed. Tell the teacher first what moves.",
      inputSchema: {
        courseId: id("course"),
        date: isoDate,
        period: z.number().int(),
        direction: z.enum(["push", "pull"]),
        scope: z.enum(["column", "all"]).optional().describe("column (the default) or all."),
      },
      annotations: writes,
      handler: async ({ courseId, date, period, direction, scope = "column" }, req) => ({
        changed: shiftPlan(db, await courseOf(req, courseId), periods, { from: { date, period }, direction, scope }),
      }),
    }),
  ];
}
