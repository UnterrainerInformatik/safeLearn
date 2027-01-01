/**
 * The tools of results and the gradebook (`mcp-tools`, `mcp-gradebook-tools`):
 * a test's results, a course's sheet, and entering what a teacher graded -
 * the course's scale, a column's settings, a batch of results and notes, and
 * the release of a column or an offline test.
 */

import { z } from "zod";

import { getTest, setRelease } from "../tests.js";
import { correctShares } from "../attempts.js";
import {
  applyResults,
  deleteColumn,
  entryKinds,
  evaluateColumn,
  examModes,
  getColumn,
  releaseKinds,
  resultBatchLimit,
  setColumnRelease,
  setOnlineCompetences,
  setOnlineWeight,
  updateColumn,
  updateScale,
} from "../gradebook.js";
import { gradebookView, markedSnapshot, setResultsAnnounced } from "../actions.js";
import { getForecast, hasForecasts, plannedHomeworkPaths } from "../forecast.js";
import { homeworkHandoutTitle, titleMatches } from "../handout-title.js";
import { ConflictError, inTransaction, weightCategories } from "../classes.js";
import { assignmentArgs, destroys, groupArgs, id, reads, teamsSchema, withCompetenceViews, writes } from "./shared.js";
import { platform } from "../submission-platform/index.js";
import { createColumnWithAssignment, slugLeftBehind } from "../submissions.js";
import { getHomeworkHandout, homeworkWarnings, requireHomeworkFor, splitHandoutArgs, updateHomeworkHandout } from "../homework.js";

/** A column's weight within its category (column-weight D7); the server's check stays authoritative. */
const weight = z
  .number()
  .int()
  .min(0)
  .max(200)
  .optional()
  .describe("How much the column counts within its category, in whole percent from 0 to 200; 100 if omitted. A project's `projectmark` column takes none.");

/**
 * An exam's mode and covered categories (grade-mean-categories D10), for its
 * column and for a single result. Plain strings: the server's check refuses
 * an unknown one with 400 naming the field, like every other argument.
 */
const examArgs = (whose) => ({
  mode: z
    .string()
    .optional()
    .describe(`An exam only (\`determinationexam\`, \`requestexam\`, \`teacherexam\`): how ${whose} counts in the categories it covers - one of ${examModes.join(", ")}.`),
  categories: z
    .array(z.string())
    .optional()
    .describe(`An exam only: the categories ${whose} covers, at least one of ${weightCategories.join(", ")}.`),
});

/** A homework's handout arguments (`mcp-gradebook-tools`, homework-handout design D8); refused for any other kind. */
/** A homework column's answer with its `warnings` when there are any (homework-from-lesson-plan D7). */
function withWarningsOf(db, column) {
  if (column?.kind !== "homework") return column;
  const warnings = homeworkWarnings(db, column.id);
  return warnings.length > 0 ? { ...column, warnings } : column;
}

const handoutArgs = {
  handout: z
    .string()
    .nullable()
    .optional()
    .describe("A homework only: the corpus path of its handout (a Markdown file, as list_files names it), or null to remove it. The file stays in the corpus."),
  visibleFrom: z
    .string()
    .optional()
    .describe("A homework only: YYYY-MM-DD in the course's school year, from which its students are served the handout; the day the handout was first chosen if never set."),
  variables: z
    .record(z.string(), z.string().nullable())
    .optional()
    .describe("A homework only: values of the handout's `%%var NAME%%` variables by name; an empty value or null removes one. CLASS, DATE and DUE_DATE are the module's, and REPO_LINK while the homework has an assignment."),
};

/** What a homework's `handout` in a result says (homework-handout design D2). */
const handoutNote =
  " A homework carries its `handout`: `path` (null without one) and whether it `resolves`, `visibleFrom`, whether it is " +
  "`served` to its students now, `variables` in the handout's order (each with `value`, `auto` when the module fills it, " +
  "`missing` when it has no value) and `missing`, the names without a value; `classReadable` warns that the class can " +
  "already read the file. A handout is served only while it resolves, its date has come and every variable has a value.";

/**
 * A gradebook's homework columns without a handout, each given the page of
 * the course's lesson plan whose planned homework matches its name, when
 * exactly one does (homework-due-element-and-matching D7).
 */
function withHandoutSuggestions(db, view) {
  const forecast = view.course?.forecast && hasForecasts(db) ? getForecast(db, view.course.forecast.id) : null;
  if (!forecast) return view;
  const pages = plannedHomeworkPaths(forecast).map((path) => ({ path, title: homeworkHandoutTitle(path) }));
  const suggestion = (column) => {
    if (column.kind !== "homework" || column.handout?.path) return null;
    const matching = pages.filter((page) => titleMatches(column.name, page.title));
    return matching.length === 1 ? matching[0].path : null;
  };
  return { ...view, columns: view.columns.map((column) => (suggestion(column) ? { ...column, handoutSuggestion: suggestion(column) } : column)) };
}

/** The ids of competences a column or an exam's result is given (curriculum-competences D8); the server's check refuses a wrong one. */
const competenceIds = (what) => z.array(z.number().int()).optional().describe(what);


const threshold = (grade) => z.number().describe(`Grade ${grade} from this percentage on.`);

/** One entry of a batch: the student, exactly one result field, optionally the note. */
const resultEntry = z
  .object({
    username: z.string().describe("The student's username, as the roster lists it."),
    points: z.number().nullable().optional().describe("For a column with a maximum: 0 to the maximum. `null` deletes the result."),
    percent: z.number().nullable().optional().describe("For a column without a maximum: 0 to 100. `null` deletes the result."),
    grade: z.number().int().nullable().optional().describe("For participation, a presentation, a project or an exam: 1 to 5. `null` deletes the result."),
    mark: z.string().nullable().optional().describe("A project's `+` or `-`, or participation's `+`, `o`, `-`. `null` deletes the result."),
    note: z.string().optional().describe("The note in this column; empty text deletes it. Leave it out to keep the note as it is."),
    ...examArgs("this student's result"),
    competences: competenceIds("An exam only: the ids of the competences this student was examined in, in place of the column's; an empty list: none."),
    followColumn: z.boolean().optional().describe("An exam only: `true` takes this student's own mode, categories and competences away, so the result follows its column again."),
  })
  .describe("Exactly one of points, percent, grade or mark.");

const batchInput = {
  columnId: id("gradebook column"),
  results: z.array(resultEntry).describe(`Up to ${resultBatchLimit} entries, one per student.`),
};

export function gradebookTools(db, { tool, seen }) {
  const adapter = platform();
  const withWarnings = (column) => withWarningsOf(db, column);
  const assignmentNote = adapter
    ? ` For a homework or a project in a course bound to ${adapter.label}, its assignment is created there too (\`assignment\`, on by default; ` +
      "`template` optional); the result's `assignment` carries its state (`created`, `stale` = out of date, `failed`), slug, " +
      "`acceptLink` and the reason of a failure - a failure never refuses the column; retry it with create_assignment." +
      (adapter.capabilities?.has("teams")
        ? " A project's `assignmentKind` makes it one for groups: `team` (one link, one team per project group) or `team_per_group` " +
          "(one assignment per handout, each made when its handout is added); the server then keeps the teams equal to the groups."
        : "")
    : "";
  return [
    tool({
      name: "get_results",
      title: "Results of a test",
      description:
        "Returns a test's results: per sitting every participant's state, points and grade; per question how many submitted " +
        "attempts hold its current version (`attempts`) and how many of them answered it correctly, wrong or blank; and the grade distribution of its gradebook column.",
      inputSchema: { testId: id("test") },
      annotations: reads,
      handler: async ({ testId }, req) => {
        const test = getTest(db, await seen(req, "test", testId));
        const shares = correctShares(db, test.id);
        let evaluation = null;
        if (test.column !== null) {
          try {
            evaluation = evaluateColumn(db, test.course.id, test.column);
          } catch {
            // A column of a category without an evaluation: the sheet offers none either.
            evaluation = null;
          }
        }
        return {
          test: { id: test.id, name: test.name, kind: test.kind, course: test.course, attempts: test.attempts },
          sittings: test.sittings.map((sitting) => {
            const snapshot = markedSnapshot(db, sitting.id);
            return { id: sitting.id, opensAt: sitting.opensAt, closesAt: sitting.closesAt, makeup: sitting.makeup, state: snapshot.sitting.state, participants: snapshot.participants };
          }),
          submitted: shares.submitted,
          questions: test.questions.map((question) => ({
            id: question.id,
            position: question.position,
            group: question.group,
            name: question.nameDe ?? question.nameEn,
            // Over the submitted attempts that hold this version of the question.
            attempts: shares.held.get(question.id) ?? 0,
            correct: shares.correct.get(question.id) ?? 0,
            wrong: shares.wrong.get(question.id) ?? 0,
            blank: shares.blank.get(question.id) ?? 0,
          })),
          evaluation,
        };
      },
    }),
    tool({
      name: "get_gradebook",
      title: "Gradebook of a course",
      description:
        "Returns a course's gradebook for a semester (`ws` winter or `ss` summer; the running one if omitted), as its sheet shows it. " +
        "A hand-entered column that is missing (a homework, participation, a presentation, ...) is added with create_column; " +
        "online and offline tests come from create_test, which brings their column. A test, short test or homework column, " +
        "an offline test's included, carries `released` (whether its students see its results and notes) and `releasedAt` " +
        "(since when, or null); release an open one with release_column. Other columns have no release. " +
        "An exam column (`determinationexam`, `requestexam`, `teacherexam`) has no category (`category`: null) and stands after the last one; it " +
        "carries `mode` (`counts`: its grade is one more entry of each covered category; `replaces`: each covered category is " +
        "the exam's grade for a student graded in it) and `categories`, the ones it covers. Each result in it carries the `mode` " +
        "and `categories` that apply to its student and `own`: whether they are that result's own or its column's. A category " +
        "an exam replaces for a student names the exam columns in `replacedBy`. " +
        "Where the course's curriculum holds competences, `competences` lists them (`id`, `number`, `label`, `legalId`, `name`, `description`, `semester`), each column " +
        "that can assess any carries `competences`: `inherited` from the curriculum's ticks and `own`, ticked on the column, and an exam's result " +
        "its `competences` where it has its own in place of the column's. `missing`, only in an open school year and the same in either semester: " +
        "`students`, by username the ids of the competences in which this student has no result though the course assessed them in a column that is " +
        "no exam, `notAssessed`, the ids the course has not assessed yet, and `coveredEarlier`, the ids only pages and online tests carry that the course did before this school year " +
        "(set_done_earlier): told as covered earlier, missed by nobody, and counted as assessed in `legalCoverage`, which names them as `earlier`. " +
        "Results of earlier school years count: `assessedEarlier` lists the competences the course owes that no column of it assesses and that a column of this class assessed in an earlier school year, each with `id`, `year` (`2026/27`) and `class` - told instead of not assessed, and missed only by the students without a result of their own. " +
        "`studentsEarlier`, by username, names the competences a student is assessed in by a result of an earlier school year and not in the course - in any class, so a student who repeats brings theirs along and one who joined later has none -, each with `id`, `year` and `class`, and never a value, points or note of that result. " +
        "`students` and `legalCoverage` count both; the coverage names the competences that count by an earlier school year as `earlierYear`. Where the curriculum holds legal competences, `legalCompetences` " +
        "lists them (`id`, `number`, `name`, `description`, `subjectMatter`, `source`, `semester`) and `legalCoverage`, only in an open school " +
        "year, says how far each is covered: `course`, per legal competence its `state` - `all`, `some` or `none` of its competences assessed " +
        "in the course, or `empty` when it has none - with the ids `assessed` and `open`, and `students`, by username the same counting the " +
        "competences that student is assessed in. It is no grade and no percentage; what a student is missing stays `missing`, per competence. " +
        "That is for teachers only. " +
        "Each student's semester carries two texts: `privateNote` is for teachers only - never quote it to a student or put it " +
        "into anything a student reads; `feedback` is addressed to the student, who sees it under the semester's grade." +
        (adapter
          ? ` A homework, project or offline test column carries its ${adapter.label} \`assignment\` (null without one).` +
            (adapter.capabilities?.has("close")
              ? " A homework's or project's assignment carries `dates`, its window: `from` (the hand-out day, null without one), `last` " +
                "(the day before its due date) and `empty` (the due date is not after the hand-out day; it stays closed until a teacher opens it)."
              : "")
          : "") +
        handoutNote +
        " To read only a course's columns - their kind, name, date, handout, `dueFollows` - send `students: false`: the answer " +
        "then has no `missing.students`, no `missing.studentsEarlier`, no `legalCoverage.students`, no rows, no student, result, grade, note or feedback, and is far smaller. A homework column without a " +
        "handout carries `handoutSuggestion` when exactly one homework page of the course's lesson plan matches its name: " +
        "after asking the teacher, set it with update_column's `handout`; the lesson plan's planned homework of that page is " +
        "then no longer shown.",
      inputSchema: {
        courseId: id("course"),
        semester: z.enum(["ws", "ss"]).optional().describe("`ws` (winter) or `ss` (summer)."),
        students: z.boolean().optional().describe("`false`: only the course, the semester and its columns, without students. Default true."),
      },
      annotations: reads,
      handler: async ({ courseId, semester, students }, req) =>
        withCompetenceViews(withHandoutSuggestions(db, gradebookView(db, await seen(req, "course", courseId), semester ?? null, { students: students !== false }))),
    }),

    // ------------------------------------------------------------ entering grades
    tool({
      name: "set_grade_scale",
      title: "Set a course's grading scale",
      description:
        "Sets the thresholds in percent of grades 1 to 4 of one course (below grade 4's is a 5), strictly descending, each above 0 " +
        "and at most 100 with at most one decimal. Every grade of that course follows at once; no other course changes. " +
        "Returns the course's scale.",
      inputSchema: {
        courseId: id("course"),
        thresholds: z.object({ 1: threshold(1), 2: threshold(2), 3: threshold(3), 4: threshold(4) }),
      },
      annotations: writes,
      handler: async ({ courseId, thresholds }, req) => updateScale(db, await seen(req, "course", courseId), thresholds),
    }),
    tool({
      name: "create_column",
      title: "Add a gradebook column",
      description:
        "Adds a hand-entered column to a course's gradebook, as the sheet's \"new column\" does. `kind`: `test` (a test graded " +
        "by hand), `shorttest`, `presentation`, `project`, `projectmark` (a project's `+`/`-` column; needs `projectId`, a " +
        "project of the same course), `plusminus` (participation: grades and the marks `+`, `o`, `-`) or `homework`. `date` " +
        "lies in the course's school year - for a homework it is its due date; without `name` the column is named by its date. A homework or project without `name` " +
        "(or with an empty one) follows its handout instead: a homework is named by its handout page (`CDI 1` from " +
        "`(01) CDI 1 (EXE).md`), a project by what its group handouts' names have in common, else group 1's; the name changes " +
        "whenever the handout does and is the date until there is one. `nameFromHandout` in the answer says so. `maxPoints` only for a test, a short " +
        "test or a homework; without it their results are in percent. A category weighing 0 % in the course is refused. " +
        "`determinationexam` (Feststellungsprüfung), `requestexam` (Wunschprüfung, asked for by the student) and `teacherexam` (an oral " +
        "exam the teacher requires, such as for a student who missed a test) are exams: they " +
        "belong to no category, so a course of any weights takes one, each student's result is a grade from 1 to 5, and they " +
        "take no maximum. An exam takes `mode` and `categories`; without them it counts with every category (`counts`, all " +
        "seven), so the year's results stay part of the grade - `replaces` is the teacher's choice, ask before setting it. " +
        "An empty list, an unknown category or an unknown mode is refused with 400, and so are `mode` and `categories` for any " +
        "other kind. An exam only touches the students graded in it and needs no release. " +
        "`competences` ticks competences of the course's curriculum on the column itself, beside those its planned page or handout brings; an " +
        "exam brings none, so name what it examines. A `projectmark` column refuses it. " +
        "Returns the column; its id goes straight into check_results and set_results. A test, short test or homework column " +
        "starts not released: its students see nothing of it until release_column. Check get_gradebook first: the sheet " +
        "allows two columns of the same name, so a retry creates a second one. Online and offline tests come from create_test. " +
        "A homework takes its handout with it: `handout`, `visibleFrom` (its hand-out day) and `variables`, set in the same step, " +
        "so a refused one creates nothing; other kinds refuse them with 400. A homework with `handout` and `visibleFrom` but " +
        "without `date` is due 7 days after its hand-out day and follows it: moving the hand-out day moves the due date " +
        "(`dueFollows` in the answer); a `date` given makes it not follow. Every other column needs `date`. When the course is " +
        "bound to a classroom and the handout does not use the variable REPO_LINK, the answer carries `warnings`." +
        handoutNote +
        assignmentNote,
      inputSchema: teamsSchema(adapter, {
        courseId: id("course"),
        kind: z.enum(entryKinds).describe("The kind of column; see the description."),
        date: z.string().optional().describe("YYYY-MM-DD, within the course's school year; a homework's due date. Only a homework with `handout` and `visibleFrom` may leave it out."),
        name: z.string().optional().describe("The column's name; its date if omitted - for a homework or project its handout's title, following it."),
        maxPoints: z.number().optional().describe("For a test, a short test or a homework: the maximum in points. Percent if omitted."),
        projectId: z.number().int().positive().optional().describe("For `projectmark` only: the project column's id."),
        weight,
        ...examArgs("the column"),
        competences: competenceIds("The ids of the competences ticked on the column itself, from the curriculum of the course (get_curriculum)."),
        ...handoutArgs,
        ...assignmentArgs(adapter),
        ...groupArgs(adapter, { templates: false }),
      }),
      annotations: writes,
      handler: async ({ courseId, ...input }, req, context) => {
        const { rest, given, fields } = splitHandoutArgs(input);
        requireHomeworkFor(rest.kind, given);
        const column = await createColumnWithAssignment(db, await seen(req, "course", courseId), { ...rest, handoutFields: fields, by: context?.claims?.preferred_username ?? null });
        return withWarnings(column);
      },
    }),
    tool({
      name: "delete_column",
      title: "Delete a gradebook column",
      description:
        "Deletes a hand-entered gradebook column with every result and note in it; a project goes with its `+`/`-` columns and " +
        "their results and notes. `results` and `notes` state how many go, as get_gradebook counts them per column - for a " +
        "project add those of its `+`/`-` columns. A different number refuses the call and names the actual counts; name them " +
        "to the teacher before trying again. An offline test's column is refused: it goes with its test. This cannot be undone." +
        (adapter ? ` Its ${adapter.label} assignment and the students' repositories stay; the result names the slug that stays (\`assignmentSlug\`).` : ""),
      inputSchema: {
        columnId: id("gradebook column"),
        results: z.number().int().min(0).describe("How many results go."),
        notes: z.number().int().min(0).describe("How many notes go."),
      },
      annotations: destroys,
      handler: async ({ columnId, results, notes }, req) => {
        const column = await seen(req, "assessment", columnId);
        const slug = slugLeftBehind(db, column);
        return { ...deleteColumn(db, column, { results, notes }), ...(slug ? { assignmentSlug: slug } : {}) };
      },
    }),
    tool({
      name: "update_column",
      title: "Change a gradebook column",
      description:
        "Changes a gradebook column's `name`, `date` (YYYY-MM-DD), `maxPoints` (null: results in percent), `weight` (percent " +
        "within its category, 0 to 200) or, for an offline test with two handouts, `groupFactor` ({ a, b }); what is left out " +
        "stays. A new maximum rescales the results in one step and is refused below an existing result; a column with results " +
        "keeps counting in points or in percent; a column computed from a test on paper takes no maximum but a weight. An " +
        "online test's column, `test-<id>` as get_gradebook lists it, takes only `weight` and `competences`; anything else is refused with 409. " +
        "A project's `projectmark` column takes no weight. A homework's or project's `name` given stops it following its handout; an " +
        "empty `name` makes it follow again (`nameFromHandout`). A homework also takes `handout`, `visibleFrom` (its hand-out day) " +
        "and `variables`, applied with the rest in one step; other kinds refuse them with 400. A homework's `date` is its due date: " +
        "a date given stops it from following its hand-out day, an empty `date` makes it 7 days after the hand-out day and follow " +
        "it again (`dueFollows`); a homework without a handout needs a date. When the course is bound to a classroom and the " +
        "handout does not use the variable REPO_LINK, the answer carries `warnings`. An exam column also takes `mode` and " +
        "`categories`, with create_column's rules; its results without their own follow at once, and every proposal with " +
        "them. Any other kind refuses both with 400. `competences` replaces the column's own ticks as a whole, an empty list clears them; " +
        "what the column takes from the curriculum (`inherited`) is changed with set_competence_ticks. A `projectmark` column refuses it." +
        handoutNote,
      inputSchema: {
        columnId: z
          .union([z.number().int().positive(), z.string().regex(/^test-[1-9]\d*$/)])
          .describe("The gradebook column's id: a number, or `test-<id>` for an online test's column."),
        name: z.string().optional().describe("The new name; empty: a homework or project follows its handout again."),
        date: z.string().nullable().optional().describe("YYYY-MM-DD, within the course's school year; a homework's due date. Empty or null: a homework's due date follows its hand-out day again."),
        maxPoints: z.number().nullable().optional(),
        groupFactor: z.object({ a: z.number(), b: z.number() }).optional().describe("Each 1.00 to 2.00; only one above 1."),
        weight,
        ...examArgs("the column"),
        competences: competenceIds("The ids of the competences ticked on the column itself; they replace its own ticks, an empty list clears them."),
        ...handoutArgs,
      },
      annotations: writes,
      handler: async ({ columnId, ...args }, req) => {
        const { rest: input, given, fields } = splitHandoutArgs(args);
        if (typeof columnId === "number") {
          const column = await seen(req, "assessment", columnId);
          if (!fields) return withWarnings(updateColumn(db, column, input));
          requireHomeworkFor(getColumn(db, column).kind, given);
          return inTransaction(db, () => {
            // The handout first: an empty date then follows the hand-out day the call sets (homework-from-lesson-plan D5).
            updateHomeworkHandout(db, column, fields);
            updateColumn(db, column, input);
            return withWarnings({ ...getColumn(db, column), handout: getHomeworkHandout(db, column) });
          });
        }
        // An online test's column takes no handout.
        requireHomeworkFor("test", given);
        // An online test's column: its name, date and results follow the test, only its weight and its own competences are the gradebook's (column-weight D7, curriculum-competences D4).
        const testId = await seen(req, "test", Number(columnId.slice("test-".length)));
        const others = Object.keys(input).filter((key) => key !== "weight" && key !== "competences" && input[key] !== undefined);
        if (others.length > 0) throw new ConflictError("exam.errors.gradebook.onlineColumnWeightOnly");
        if (input.competences === undefined) return setOnlineWeight(db, testId, input.weight);
        return inTransaction(db, () => {
          if (input.weight !== undefined) setOnlineWeight(db, testId, input.weight);
          return setOnlineCompetences(db, testId, input.competences);
        });
      },
    }),
    tool({
      name: "check_results",
      title: "Check a batch of results",
      description:
        "Checks a batch for set_results without entering anything. Refused, like set_results, with one `results[i].field` line " +
        "per problem; otherwise returns the plan - per entry the student, the result before and after with its grade on the " +
        "course's scale, and whether the note is new, changed, deleted or unchanged - and `notInBatch`, the students of the " +
        "roster the batch leaves out. A result in an exam column with a mode, categories or competences of its own shows them before and " +
        "after. Show the plan to the teacher before set_results.",
      inputSchema: batchInput,
      annotations: reads,
      handler: async ({ columnId, results }, req) => applyResults(db, await seen(req, "assessment", columnId), results, { dryRun: true }),
    }),
    tool({
      name: "set_results",
      title: "Enter a batch of results",
      description:
        "Enters results and notes into one gradebook column, all or nothing: each entry names a student and exactly one of " +
        "`points`, `percent`, `grade` or `mark` (null deletes the result), optionally a `note` (empty text deletes it). Any " +
        "invalid entry refuses the whole batch and nothing is written. Students not in the batch stay untouched; the same batch " +
        "twice gives the same state. Open live views of the test see each new result. Run check_results first. In a test, " +
        "short test or homework column that is not released, students see the results only after release_column. An entry of " +
        "an exam column can carry that student's own `mode` and `categories` beside its grade - one exam can replace manual " +
        "tests for one student and homework for another - and own `competences`, the ones this student was examined in; a field left out keeps what applies to the student, and " +
        "`followColumn: true` takes the student's own away again. Without them a result follows its column. Any other " +
        "column refuses the four. An exam's result reaches its student as soon as it is entered.",
      inputSchema: batchInput,
      annotations: { ...writes, idempotentHint: true },
      handler: async ({ columnId, results }, req) => {
        const column = await seen(req, "assessment", columnId);
        const usernames = results.map((entry) => entry.username);
        return setResultsAnnounced(db, column, usernames, () => applyResults(db, column, results));
      },
    }),
    tool({
      name: "release_test",
      title: "Release an offline test's results",
      description:
        "Releases an offline test's results and notes to its students (`released`: true), or takes the release back (false). " +
        "Until then no student sees the test's column. An online test is refused.",
      inputSchema: { testId: id("test"), released: z.boolean().optional().describe("true if omitted.") },
      annotations: writes,
      handler: async ({ testId, released }, req) => setRelease(db, await seen(req, "test", testId), released ?? true),
    }),
    tool({
      name: "release_column",
      title: "Release a gradebook column's results",
      description:
        `Releases a gradebook column's results and notes to its students (\`released\`: true), or takes the release back (false). ` +
        `Only a column of kind ${releaseKinds.join(", ")} has a release, an offline test's column included; any other kind is ` +
        "refused with 409, and so is a closed school year. Always the whole column: every student, and every result entered " +
        "later. Until then no student sees the column. Returns the column with `released` and `releasedAt`.",
      inputSchema: { columnId: id("gradebook column"), released: z.boolean().optional().describe("true if omitted.") },
      annotations: writes,
      handler: async ({ columnId, released }, req) => setColumnRelease(db, await seen(req, "assessment", columnId), released ?? true),
    }),
  ];
}
