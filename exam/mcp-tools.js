/**
 * The exam module's MCP tools (`mcp-tools`): the question import, courses and
 * tests, sittings, results and the gradebook, for a teacher's LLM.
 *
 * Each tool is an adapter over what the matching browser route calls (design
 * D4): the same teacher gate (`requireTeacher`), the same class scope
 * (`classScope`, a record of a class the teacher is not entered in is one
 * there is none of), the same service function, and the same effects through
 * `actions.js` (live views, the students' streams). No tool does anything a
 * browser route does not offer; none takes back what students have written.
 *
 * A refusal of the module's own becomes a `ToolRefusal` with the status the
 * route answers with, in the teacher's language, every problem with its
 * field or line.
 */

import { z } from "zod";

import { asRefusal, ForbiddenError, listYears, readableMessage, visibleRecord } from "./classes.js";
import { actsAsTeacher, classScope, identityOf } from "./gate.js";
import { categoryTree } from "./pool.js";
import { checkQuestionFile, fileLimitBytes, formatDescription, importQuestionFile } from "./question-import.js";
import { createOfflineTest, createTest, getTest, listTests } from "./tests.js";
import { correctShares } from "./attempts.js";
import { evaluateColumn } from "./gradebook.js";
import {
  createSittingAnnounced,
  endSittingAnnounced,
  extendSittingAnnounced,
  gradebookView,
  markedSnapshot,
  refusalStatus,
  startSittingAnnounced,
} from "./actions.js";
import { i18nOf } from "../i18n/server.js";
import { ToolRefusal } from "../middlewares/mcp/errors.js";

const reads = Object.freeze({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
const writes = Object.freeze({ readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false });
const destroys = Object.freeze({ readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false });

const id = (what) => z.number().int().positive().describe(`The ${what}'s id.`);

/** Runs `fn` as the teacher of `req`: refused like `requireTeacher` refuses, refusals turned into tool refusals. */
async function asTeacher(req, fn) {
  try {
    if (!identityOf(req) || !(await actsAsTeacher(req))) throw new ForbiddenError("Forbidden");
    return await fn();
  } catch (thrown) {
    const error = asRefusal(thrown);
    const status = refusalStatus(error);
    if (status === null) throw thrown;
    const i18n = await i18nOf(req);
    const problems = (error.problems ?? []).map((problem) => ({ ...problem, message: readableMessage(problem, i18n) }));
    throw new ToolRefusal(status, readableMessage(error, i18n), problems);
  }
}

/** The tools over the database `db`. Each handler gets `{ req }`, a function building the call's request. */
export function examTools(db) {
  // The id of a record of `kind`, refused as missing outside the request's scope - as every route asks it.
  const seen = async (req, kind, value) => visibleRecord(db, await classScope(db, req), kind, value);
  /** A tool whose handler runs as the teacher of a fresh request of the call. */
  const tool = (definition) => ({
    ...definition,
    handler: async (args, context) => {
      const req = context.req();
      return asTeacher(req, () => definition.handler(args, req));
    },
  });

  /** A question file as the import route takes it: its text, refused above the route's limit. */
  const fileText = async (req, text) => {
    const raw = String(text ?? "");
    if (Buffer.byteLength(raw, "utf8") > fileLimitBytes) {
      const { t } = await i18nOf(req);
      const tooLarge = t("exam.errors.import.fileTooLarge");
      throw new ToolRefusal(413, tooLarge, [{ line: 1, message: tooLarge }]);
    }
    return raw;
  };

  return [
    // ------------------------------------------------------------ question pool
    tool({
      name: "get_question_format",
      title: "Question import format",
      description:
        "Returns the format description of a question file (safelearn-questions/1) with the pool's current categories filled in. " +
        "Read it before writing questions for import.",
      inputSchema: {},
      annotations: reads,
      handler: () => ({ format: formatDescription(db) }),
    }),
    tool({
      name: "list_categories",
      title: "List question categories",
      description: "Returns the question pool's category tree (German and English names).",
      inputSchema: {},
      annotations: reads,
      handler: () => categoryTree(db),
    }),
    tool({
      name: "check_questions",
      title: "Check a question file",
      description:
        "Checks a question file in the import format without importing it. Returns every problem with its line, and the plan " +
        "(questions, categories, near-duplicates) a clean file would be imported with. Changes nothing.",
      inputSchema: {
        text: z.string().describe("The whole question file."),
        fileName: z.string().optional().describe("The file's name, as the teacher's computer calls it."),
      },
      annotations: reads,
      handler: async ({ text, fileName }, req) => {
        const { problems, plan } = checkQuestionFile(db, await fileText(req, text), fileName ?? "");
        const i18n = await i18nOf(req);
        return { problems: problems.map((problem) => ({ ...problem, message: readableMessage(problem, i18n) })), plan };
      },
    }),
    tool({
      name: "import_questions",
      title: "Import a question file",
      description:
        "Imports a clean question file into the pool, all or nothing: a file with any problem is refused with all of them and " +
        "nothing changes. The questions are marked as not reviewed; the import can be taken back in the browser " +
        "(Exams → Question pool → Import) as long as none of its questions is in a test.",
      inputSchema: {
        text: z.string().describe("The whole question file."),
        fileName: z.string().optional().describe("The file's name, as the teacher's computer calls it."),
      },
      annotations: writes,
      handler: async ({ text, fileName }, req) => ({
        ...importQuestionFile(db, await fileText(req, text), { fileName: fileName ?? "", username: identityOf(req) }),
        reviewed: false,
      }),
    }),

    // ------------------------------------------------------------ courses and tests
    tool({
      name: "list_courses",
      title: "List courses",
      description:
        "Lists the courses (class and subject) of a school year whose classes you see - the current year unless `yearId` names " +
        "another - and every school year.",
      inputSchema: { yearId: id("school year").optional() },
      annotations: reads,
      handler: async ({ yearId }, req) => {
        const listed = listTests(db, { yearId: yearId ?? null }, await classScope(db, req));
        return {
          years: listYears(db),
          year: listed.year,
          courses: listed.groups.map(({ tests, offlineKinds, ...course }) => course),
        };
      },
    }),
    tool({
      name: "list_tests",
      title: "List tests",
      description:
        "Lists the tests of one course (`courseId`), of a class's courses (`classId`), or of a school year's (`yearId`, the " +
        "current one if nothing is given), each with its sittings and attempt counts.",
      inputSchema: { courseId: id("course").optional(), classId: id("class").optional(), yearId: id("school year").optional() },
      annotations: reads,
      handler: async ({ courseId, classId, yearId }, req) =>
        listTests(db, { courseId: courseId ?? null, classId: classId ?? null, yearId: yearId ?? null }, await classScope(db, req)),
    }),
    tool({
      name: "get_test",
      title: "Get a test",
      description: "Returns a test as its page shows it: course, questions with correct answers, sittings and attempt counts.",
      inputSchema: { testId: id("test") },
      annotations: reads,
      handler: async ({ testId }, req) => getTest(db, await seen(req, "test", testId)),
    }),
    tool({
      name: "create_test",
      title: "Create a test",
      description:
        "Creates a test in a course, as the browser does. `online` (default): an online test from pool questions (`questionIds`). " +
        "`offline`: a test on paper or with handouts - `durationMinutes`, `gradebookKind` (`test` or `shorttest`), and either " +
        "handout files (`handoutA`, optionally `handoutB`, paths relative to md/) or pool questions (`questionIds`).",
      inputSchema: {
        courseId: id("course"),
        name: z.string().describe("The test's name."),
        kind: z.enum(["online", "offline"]).optional().describe("`online` if omitted."),
        questionIds: z.array(z.number().int().positive()).optional().describe("Pool question ids, in the test's order."),
        durationMinutes: z.number().int().positive().optional().describe("Offline only: the duration."),
        gradebookKind: z.enum(["test", "shorttest"]).optional().describe("Offline only: the gradebook column kind."),
        handoutA: z.string().optional().describe("Offline only: the handout of group A, a corpus path."),
        handoutB: z.string().optional().describe("Offline only: the handout of group B, a corpus path."),
      },
      annotations: writes,
      handler: async ({ courseId, kind, ...input }, req) => {
        const course = await seen(req, "course", courseId);
        // Both answer the test as `getTest` reads it, as the routes do.
        return kind === "offline" ? createOfflineTest(db, course, input) : createTest(db, course, input);
      },
    }),

    // ------------------------------------------------------------ sittings
    tool({
      name: "create_sitting",
      title: "Schedule a sitting",
      description:
        "Schedules a sitting of a test. The first sitting is written by the class's roster (or the `participants` chosen); " +
        "every later one is a make-up for everybody who has not written yet, plus the `retakes` marked. Online tests: " +
        "`opensAt`, `closesAt` (ISO date-times, the start window) and `durationMinutes`. Offline tests: `opensAt` (the planned " +
        "start) and optionally `durationMinutes`.",
      inputSchema: {
        testId: id("test"),
        opensAt: z.string().describe("ISO date-time."),
        closesAt: z.string().optional().describe("Online only: ISO date-time the start window closes."),
        durationMinutes: z.number().int().positive().optional(),
        participants: z.array(z.string()).optional().describe("First sitting only: usernames; the whole roster if omitted."),
        retakes: z.array(z.string()).optional().describe("Make-ups only: usernames who write again although they have written."),
      },
      annotations: writes,
      handler: async ({ testId, ...input }, req) => createSittingAnnounced(db, await seen(req, "test", testId), input),
    }),
    tool({
      name: "start_sitting",
      title: "Start an offline sitting",
      description: "Starts an offline sitting now: its window opens for everyone on it, as the start button of its live view does.",
      inputSchema: { sittingId: id("sitting") },
      annotations: writes,
      handler: async ({ sittingId }, req) => startSittingAnnounced(db, await seen(req, "sitting", sittingId)),
    }),
    tool({
      name: "extend_sitting",
      title: "Extend a sitting",
      description:
        "Extends a running sitting by `minutes`. `kind`: `sitting` for an offline sitting's window (5-120), `start` for an " +
        "online sitting's start window (5-120), `writing` for the writing time of an online sitting's running attempts (1-120).",
      inputSchema: {
        sittingId: id("sitting"),
        kind: z.enum(["sitting", "start", "writing"]),
        minutes: z.number().int().positive(),
      },
      annotations: writes,
      handler: async ({ sittingId, kind, minutes }, req) => extendSittingAnnounced(db, await seen(req, "sitting", sittingId), kind, { minutes }),
    }),
    tool({
      name: "end_sitting",
      title: "End a sitting",
      description:
        "Ends an open sitting now: its window closes and every running attempt is submitted with its saved answers. " +
        "This cannot be undone - ask the teacher first.",
      inputSchema: { sittingId: id("sitting") },
      annotations: destroys,
      handler: async ({ sittingId }, req) => endSittingAnnounced(db, await seen(req, "sitting", sittingId)),
    }),
    tool({
      name: "get_sitting_state",
      title: "Live state of a sitting",
      description: "Returns a sitting as its live view shows it: window, state, time left, and every participant with their state.",
      inputSchema: { sittingId: id("sitting") },
      annotations: reads,
      handler: async ({ sittingId }, req) => markedSnapshot(db, await seen(req, "sitting", sittingId)),
    }),

    // ------------------------------------------------------------ results
    tool({
      name: "get_results",
      title: "Results of a test",
      description:
        "Returns a test's results: per sitting every participant's state, points and grade; per question how many submitted " +
        "attempts answered it correctly, wrong or blank; and the grade distribution of its gradebook column.",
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
      description: "Returns a course's gradebook for a semester (`ws` winter or `ss` summer; the running one if omitted), as its sheet shows it.",
      inputSchema: { courseId: id("course"), semester: z.enum(["ws", "ss"]).optional().describe("`ws` (winter) or `ss` (summer).") },
      annotations: reads,
      handler: async ({ courseId, semester }, req) => gradebookView(db, await seen(req, "course", courseId), semester ?? null),
    }),
  ];
}
