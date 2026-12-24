/**
 * The tools of the question pool, of tests and of sittings (`mcp-tools`,
 * `mcp-pool-tools`): reading and importing questions, composing and changing
 * tests, and running sittings. Each one over the service its browser route
 * calls, with that route's rights.
 */

import { z } from "zod";

import { categoryTree, getQuestion, listQuestions, plainText, scopedQuestion } from "../pool.js";
import { checkQuestionFile, fileLimitBytes, formatDescription, importQuestionFile, listImports, takeBackImport } from "../question-import.js";
import { createCategory, deleteCategory, deleteQuestion, markReviewed, moveQuestion, retireQuestion, reviveQuestion, saveQuestion, updateCategory } from "../pool-edit.js";
import { createTest, getTest, listTests, setTestVariables, setVersion, takeOverCorrection, updateTest } from "../tests.js";
import { scoreAttempt } from "../attempts.js";
import {
  announced,
  createSittingAnnounced,
  deleteSittingAnnounced,
  deleteTestAnnounced,
  discardTestAnnounced,
  endSittingAnnounced,
  extendSittingAnnounced,
  markedSnapshot,
  rescheduleSittingAnnounced,
  startSittingAnnounced,
  updateSittingAnnounced,
} from "../actions.js";
import { actsAsAdmin, classScope, identityOf } from "../gate.js";
import { inTransaction, InvalidInputError, readableMessage } from "../classes.js";
import { questionTypes } from "../pool-import.js";
import { i18nOf } from "../../i18n/server.js";
import { ToolRefusal } from "../../middlewares/mcp/errors.js";
import { assignmentArgs, destroys, id, platformSchema, reads, writes } from "./shared.js";
import { platform } from "../submission-platform/index.js";
import { copyTestWithAssignment, createOfflineTestWithAssignment, slugLeftBehind } from "../submissions.js";

/** A question file as the import route takes it: its text, refused above the route's limit. */
export async function fileText(req, text) {
  const raw = String(text ?? "");
  if (Buffer.byteLength(raw, "utf8") > fileLimitBytes) {
    const { t } = await i18nOf(req);
    const tooLarge = t("exam.errors.import.fileTooLarge");
    throw new ToolRefusal(413, tooLarge, [{ line: 1, message: tooLarge }]);
  }
  return raw;
}

/** A test as text for reading it through (`preview_test`): each question with its answers, the correct ones marked. */
export function testText(test, language) {
  const field = (item, base) => item[`${base}${language === "en" ? "En" : "De"}`] ?? item[`${base}${language === "en" ? "De" : "En"}`] ?? "";
  const lines = [`# ${test.name}`, ""];
  for (const [index, question] of test.questions.entries()) {
    const group = question.group && question.group !== "A" ? ` (group ${question.group})` : "";
    lines.push(`## ${index + 1}. ${field(question, "name")}${group} - ${question.type}, weight ${question.weight ?? 1}`, "", plainText(field(question, "text")), "");
    for (const answer of question.answers ?? []) lines.push(`- [${answer.correct ? "x" : " "}] ${plainText(field(answer, "text"))}`);
    if ((question.answers ?? []).length > 0) lines.push("");
  }
  return lines.join("\n").trimEnd();
}

/**
 * A pool question as `get_question` answers it and `update_question` takes it
 * back (mcp-write-tools D12): the editor's fields - texts as the stored,
 * cleaned HTML, images as their `/exam/api/images/<id>` links -, the version a
 * save must name, and what the editor shows beside them, the tests in the
 * caller's classes only.
 */
export function questionView(question) {
  return {
    id: question.id,
    version: question.version,
    type: question.type,
    categoryId: question.categoryId,
    nameDe: question.nameDe,
    nameEn: question.nameEn,
    textDe: question.textDe,
    textEn: question.textEn,
    ...(question.type === "freetext" ? { solutionDe: question.solutionDe, solutionEn: question.solutionEn } : {}),
    answers: (question.answers ?? []).map(({ textDe, textEn, correct }) => ({ textDe, textEn, correct: correct === true || correct === 1 })),
    reviewed: !question.unreviewed,
    retired: Boolean(question.retired),
    pendingTests: (question.pendingTests ?? []).map(({ id: testId, name }) => ({ id: testId, name })),
    usage: question.usage ?? [],
  };
}

const questionFields = ["type", "categoryId", "nameDe", "nameEn", "textDe", "textEn", "solutionDe", "solutionEn", "answers"];

export function poolTools(db, { tool, seen }) {
  const adapter = platform();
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
        "nothing changes. The questions are marked as not reviewed; the import can be taken back (undo_import) as long as " +
        "none of its questions is in a test.",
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

    tool({
      name: "list_questions",
      title: "List pool questions",
      description:
        "Lists the pool's questions in the order of the category tree, as the question browser does: id, German and English title, type, category path, number of answers, whether it is " +
        "reviewed and whether it is retired. Filters: `categoryId` (with its subcategories), `query` (title, text or answers), " +
        "`type`, `retired` (true: retired ones too), `unreviewed` (true: only those not reviewed yet).",
      inputSchema: {
        categoryId: id("category").optional(),
        query: z.string().optional(),
        type: z.enum(questionTypes).optional(),
        retired: z.boolean().optional(),
        unreviewed: z.boolean().optional(),
      },
      annotations: reads,
      handler: ({ categoryId, query, type, retired, unreviewed }) =>
        listQuestions(db, { categoryId: categoryId ?? null, query: query ?? "", includeRetired: retired === true, onlyUnreviewed: unreviewed === true })
          .filter((question) => !type || question.type === type)
          .map((question) => ({
            id: question.id,
            title: question.nameDe,
            titleEn: question.nameEn,
            type: question.type,
            category: question.category,
            answers: question.answers,
            reviewed: !question.unreviewed,
            retired: question.retired,
            uses: question.uses,
          })),
    }),
    tool({
      name: "get_question",
      title: "Read a pool question",
      description:
        "Returns a pool question as the editor holds it: type, category, German and English title and text (HTML), the model " +
        "solution of a free-text question, the answers with `correct`, its `version`, whether it is reviewed or retired, and " +
        "the tests not yet begun that hold it. Pass it back changed to update_question.",
      inputSchema: { questionId: id("question") },
      annotations: reads,
      handler: async ({ questionId }, req) => questionView(scopedQuestion(db, getQuestion(db, questionId), await classScope(db, req))),
    }),
    tool({
      name: "update_question",
      title: "Change a pool question",
      description:
        "Saves a pool question as the editor does: give its `version` from get_question and the fields to change - `type`, " +
        "`categoryId`, `nameDe`, `nameEn`, `textDe`, `textEn` (HTML; keep image links as they are), `solutionDe`/`solutionEn` " +
        "for a free-text question, `answers` (the whole list, each `{ textDe, textEn, correct }`). Fields left out keep their " +
        "value. A save marks the question reviewed and brings every test not yet begun up to it; a test that has begun keeps " +
        "its copy. Refused when someone saved it in between (read it again).",
      inputSchema: {
        questionId: id("question"),
        version: z.number().int().positive(),
        type: z.enum(questionTypes).optional(),
        categoryId: id("category").optional(),
        nameDe: z.string().optional(),
        nameEn: z.string().optional(),
        textDe: z.string().optional(),
        textEn: z.string().optional(),
        solutionDe: z.string().optional(),
        solutionEn: z.string().optional(),
        answers: z.array(z.object({ textDe: z.string(), textEn: z.string(), correct: z.boolean() })).optional(),
      },
      annotations: writes,
      handler: async ({ questionId, version, ...changes }, req) => {
        const current = questionView(getQuestion(db, questionId));
        const input = { version };
        for (const field of questionFields) input[field] = changes[field] ?? current[field] ?? "";
        const { question } = saveQuestion(db, questionId, input);
        return questionView(scopedQuestion(db, question, await classScope(db, req)));
      },
    }),
    tool({
      name: "list_imports",
      title: "List question imports",
      description: "Lists the question imports: when, by whom, the file, how many questions, how many not reviewed, and whether any is in a test.",
      inputSchema: {},
      annotations: reads,
      handler: () => listImports(db),
    }),
    tool({
      name: "set_question_state",
      title: "Retire, review or move questions",
      description:
        "Sets, for every question of `questionIds`, `retired` (true retires, false offers it for new tests again), `reviewed` " +
        "(true only: marks it reviewed) and/or `categoryId` (moves it there) - all or nothing.",
      inputSchema: {
        questionIds: z.array(z.number().int().positive()).min(1),
        retired: z.boolean().optional(),
        reviewed: z.literal(true).optional(),
        categoryId: id("category").optional(),
      },
      annotations: writes,
      handler: ({ questionIds, retired, reviewed, categoryId }) => {
        if (retired === undefined && reviewed === undefined && categoryId === undefined) throw new InvalidInputError("exam.errors.pool.nothingToSet");
        const changed = inTransaction(db, () =>
          questionIds.map((questionId) => {
            if (retired === true) retireQuestion(db, questionId);
            if (retired === false) reviveQuestion(db, questionId);
            if (reviewed === true) markReviewed(db, questionId);
            if (categoryId !== undefined) moveQuestion(db, questionId, { categoryId });
            return questionId;
          })
        );
        return { questions: changed.length };
      },
    }),
    tool({
      name: "manage_category",
      title: "Create, change or delete a category",
      description:
        "`create` a category (`nameDe`, `nameEn`, optionally under `parentId`), `rename`/move one (`categoryId` with new names " +
        "and/or `parentId`), or `delete` an empty one (`categoryId`). Returns the category tree.",
      inputSchema: {
        action: z.enum(["create", "rename", "delete"]),
        categoryId: id("category").optional(),
        parentId: id("parent category").nullable().optional(),
        nameDe: z.string().optional(),
        nameEn: z.string().optional(),
      },
      annotations: writes,
      handler: ({ action, categoryId, parentId, nameDe, nameEn }) => {
        if (action === "create") createCategory(db, { parentId: parentId ?? null, nameDe, nameEn });
        else if (categoryId === undefined) throw new InvalidInputError("exam.errors.pool.noCategory");
        else if (action === "rename") updateCategory(db, categoryId, { nameDe, nameEn, ...(parentId !== undefined ? { parentId } : {}) });
        else deleteCategory(db, categoryId);
        return categoryTree(db);
      },
    }),
    tool({
      name: "delete_question",
      title: "Delete a question",
      description:
        "Deletes a pool question with its answers. It is taken out of every test not yet begun: `tests` states how many such tests " +
        "hold it (see the question's pending tests), and a different number refuses the call. This cannot be undone.",
      inputSchema: { questionId: id("question"), tests: z.number().int().min(0).optional().describe("0 if omitted.") },
      annotations: destroys,
      handler: ({ questionId, tests }) => deleteQuestion(db, questionId, { tests: tests ?? 0 }),
    }),
    tool({
      name: "undo_import",
      title: "Take back a question import",
      description: "Deletes every question of an import, as long as none of them is in a test. This cannot be undone.",
      inputSchema: { importId: id("import") },
      annotations: destroys,
      handler: ({ importId }) => takeBackImport(db, importId),
    }),

    // ------------------------------------------------------------ tests
    tool({
      name: "list_tests",
      title: "List tests",
      description:
        "Lists the tests of one course (`courseId`), of a class's courses (`classId`), or of a school year's (`yearId`, the " +
        "current one if nothing is given), each with its sittings and attempt counts (an offline test with `nameFromHandout`: " +
        "whether its name follows its handouts), and per course its gradebook projects " +
        "(`projects`: id, name, date, state, number of handouts; read one with get_project).",
      inputSchema: { courseId: id("course").optional(), classId: id("class").optional(), yearId: id("school year").optional() },
      annotations: reads,
      handler: async ({ courseId, classId, yearId }, req) =>
        listTests(db, { courseId: courseId ?? null, classId: classId ?? null, yearId: yearId ?? null }, await classScope(db, req)),
    }),
    tool({
      name: "get_test",
      title: "Get a test",
      description:
        "Returns a test as its page shows it: course, questions with correct answers, sittings and attempt counts. " +
        "Per question of a written online test: `attempts` (how many attempts hold its current version), `changedInPool` " +
        "(its pool question has a correction not yet taken over; `poolMatches` says whether `corrected` is possible) and " +
        "`versions` (earlier versions, newest first: id, texts, answers, `treatment`, `effectiveTreatment`, `weight`, `attempts`). " +
        "An offline test says in `nameFromHandout` whether its name follows its handouts." +
        (adapter ? ` An offline test carries its column's ${adapter.label} \`assignment\` (state, slug, acceptLink), null without one.` + (adapter.capabilities?.has("close") ? " Its `window` says whether it is `closed` to new acceptances, `since` when, `by` whom (`byServer` for the server's own close or reopen) and whether it is still being written (`dirty`)." : "") : ""),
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
        "handout files (`handoutA`, optionally `handoutB`, paths relative to md/) or pool questions (`questionIds`). " +
        "An offline test with `handoutA` and no `name` is named by its handouts and follows them (`nameFromHandout` in the " +
        "answer): the handout page's name without position and kind, with two handouts the leading words both share. " +
        "Every other test needs a `name`; a name given stays." +
        (adapter
          ? ` An offline test in a course bound to ${adapter.label} gets its column's assignment there (\`assignment\`, on by default; ` +
            "`template` optional); the result's `assignment` carries its state, slug and `acceptLink`, which fills `REPO_LINK` in its handouts."
          : ""),
      inputSchema: platformSchema(adapter, {
        courseId: id("course"),
        name: z.string().optional().describe("The test's name. Leave it out only for an offline test with `handoutA`: it then follows its handouts."),
        kind: z.enum(["online", "offline"]).optional().describe("`online` if omitted."),
        questionIds: z.array(z.number().int().positive()).optional().describe("Pool question ids, in the test's order."),
        durationMinutes: z.number().int().positive().optional().describe("Offline only: the duration."),
        gradebookKind: z.enum(["test", "shorttest"]).optional().describe("Offline only: the gradebook column kind."),
        handoutA: z.string().optional().describe("Offline only: the handout of group A, a corpus path."),
        handoutB: z.string().optional().describe("Offline only: the handout of group B, a corpus path."),
        ...assignmentArgs(adapter),
      }),
      annotations: writes,
      handler: async ({ courseId, kind, ...input }, req, context) => {
        const course = await seen(req, "course", courseId);
        if (kind !== "offline" && (input.assignment !== undefined || input.template !== undefined)) {
          throw new InvalidInputError("exam.errors.submission.kindTakesNone");
        }
        // Both answer the test as `getTest` reads it, as the routes do.
        return kind === "offline" ? createOfflineTestWithAssignment(db, course, { ...input, by: context?.claims?.preferred_username ?? null }) : createTest(db, course, input);
      },
    }),

    tool({
      name: "preview_test",
      title: "Read a test through",
      description: "Returns a test as text in its course's language: every question in order with its answers, the correct ones marked.",
      inputSchema: { testId: id("test") },
      annotations: reads,
      handler: async ({ testId }, req) => {
        const test = getTest(db, await seen(req, "test", testId));
        return { testId: test.id, text: testText(test, test.course?.language ?? "de") };
      },
    }),
    tool({
      name: "update_test",
      title: "Change a test",
      description:
        "Changes a test's `name` and its questions (`questionIds`, in the test's order; for a test on paper the questions of " +
        "`group` A or B), an offline test's `durationMinutes` and handouts. Questions of a test students have written cannot " +
        "be changed. An offline test whose name follows its handouts (`nameFromHandout`) is renamed when they change. A `name` " +
        "given stops that; an empty `name` makes an offline test with a handout follow them again.",
      inputSchema: {
        testId: id("test"),
        name: z.string().optional(),
        questionIds: z.array(z.number().int().positive()).optional(),
        group: z.enum(["A", "B"]).optional(),
        durationMinutes: z.number().int().positive().optional(),
        handoutA: z.string().optional(),
        handoutB: z.string().optional(),
      },
      annotations: writes,
      handler: async ({ testId, ...input }, req) => updateTest(db, await seen(req, "test", testId), input),
    }),
    tool({
      name: "correct_test_question",
      title: "Take over a pool correction into a written test",
      description:
        "Takes over the correction of a question of a written online test from the pool, for a question get_test marks " +
        "`changedInPool` (`testQuestionId` = the question's current `id`). Every attempt that starts afterwards, e.g. in the " +
        "make-up, gets the corrected version; attempts already started keep theirs. `treatment` says how the earlier version " +
        "counts for them: `graded` (default, by its own correct answers), `corrected` (by the new correct answers, answer for " +
        "answer; only when `poolMatches`) or `credited` (correct for everybody). `earlierWeight` 0-10 (0 = no longer counts) " +
        "and `weight` 1-10 for the new version; both default to the question's weight. Every attempt is graded again and the " +
        "gradebook follows. When no attempt holds the question, it is replaced instead. Can be changed back with set_question_version.",
      inputSchema: {
        testId: id("test"),
        testQuestionId: id("test question"),
        treatment: z.enum(["graded", "corrected", "credited"]).optional(),
        earlierWeight: z.number().int().min(0).max(10).optional(),
        weight: z.number().int().min(1).max(10).optional(),
      },
      annotations: writes,
      handler: async ({ testId, testQuestionId, treatment, earlierWeight, weight }, req) =>
        announced(takeOverCorrection(db, await seen(req, "test", testId), testQuestionId, { treatment, earlierWeight, weight }, scoreAttempt)),
    }),
    tool({
      name: "set_question_version",
      title: "Set an earlier version's treatment and weight",
      description:
        "Sets how an earlier version of a corrected question of a written test counts (`treatment`: `graded`, `corrected` - " +
        "only while it matches the current version - or `credited`) and its `weight` (0-10), either one alone. " +
        "`testQuestionId` is the version's id from get_test's `versions`. Every attempt holding it is graded again.",
      inputSchema: {
        testId: id("test"),
        testQuestionId: id("earlier version"),
        treatment: z.enum(["graded", "corrected", "credited"]).optional(),
        weight: z.number().int().min(0).max(10).optional(),
      },
      annotations: writes,
      handler: async ({ testId, testQuestionId, treatment, weight }, req) =>
        announced(setVersion(db, await seen(req, "test", testId), testQuestionId, { treatment, weight }, scoreAttempt)),
    }),
    tool({
      name: "copy_test",
      title: "Copy a test into a course",
      description:
        "Copies a test into a course you see (of an open school year), under `name`; an offline test's copy takes a `gradebookKind`." +
        (adapter ? ` An offline copy into a course bound to ${adapter.label} gets its own assignment with the source's template (\`assignment\`, on by default).` : ""),
      inputSchema: platformSchema(adapter, {
        testId: id("test"),
        courseId: id("target course"),
        name: z.string(),
        gradebookKind: z.enum(["test", "shorttest"]).optional(),
        ...assignmentArgs(adapter, { template: false }),
      }),
      annotations: writes,
      handler: async ({ testId, courseId, name, gradebookKind, assignment }, req, context) =>
        copyTestWithAssignment(db, await seen(req, "test", testId), await seen(req, "course", courseId), { name, gradebookKind, assignment, by: context?.claims?.preferred_username ?? null }),
    }),
    tool({
      name: "set_test_variables",
      title: "Set an offline test's handout variables",
      description: "Sets the values of an offline test's handout variables (`%%var NAME%%`), such as a PIN or a submission link.",
      inputSchema: { testId: id("test"), values: z.record(z.string(), z.string()) },
      annotations: writes,
      handler: async ({ testId, values }, req) => setTestVariables(db, await seen(req, "test", testId), values),
    }),
    tool({
      name: "delete_test",
      title: "Delete a test",
      description:
        "Deletes a test with its sittings. A test students have written is deleted only by an admin; an offline test with a " +
        "result is refused. This cannot be undone." +
        (adapter ? ` An offline test's ${adapter.label} assignment and the students' repositories stay; the result names the slug (\`assignmentSlug\`).` : ""),
      inputSchema: { testId: id("test") },
      annotations: destroys,
      handler: async ({ testId }, req) => {
        const test = await seen(req, "test", testId);
        const slug = slugLeftBehind(db, db.prepare("SELECT assessment_id FROM test WHERE id = ?").get(test)?.assessment_id ?? null);
        return { ...deleteTestAnnounced(db, test, { admin: await actsAsAdmin(req) }), ...(slug ? { assignmentSlug: slug } : {}) };
      },
    }),
    tool({
      name: "discard_test",
      title: "Discard a test",
      description:
        "Discards a test with every attempt, entered result and sitting, so it can be written anew. `attempts` states how many " +
        "results go (get_test's attempt count); a different number refuses the call. This cannot be undone.",
      inputSchema: { testId: id("test"), attempts: z.number().int().min(0) },
      annotations: destroys,
      handler: async ({ testId, attempts }, req) => discardTestAnnounced(db, await seen(req, "test", testId), { attempts }),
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
      name: "update_sitting",
      title: "Change a sitting",
      description:
        "Changes a sitting that has not opened: `opensAt`, `closesAt` (online), `durationMinutes`, and the first sitting's " +
        "`participants` (usernames).",
      inputSchema: {
        sittingId: id("sitting"),
        opensAt: z.string().optional(),
        closesAt: z.string().optional(),
        durationMinutes: z.number().int().positive().optional(),
        participants: z.array(z.string()).optional(),
      },
      annotations: writes,
      handler: async ({ sittingId, ...input }, req) => updateSittingAnnounced(db, await seen(req, "sitting", sittingId), input),
    }),
    tool({
      name: "delete_sitting",
      title: "Delete a sitting",
      description: "Deletes a sitting that has not opened (an offline one also once it is over, never while it runs). This cannot be undone.",
      inputSchema: { sittingId: id("sitting") },
      annotations: destroys,
      handler: async ({ sittingId }, req) => deleteSittingAnnounced(db, await seen(req, "sitting", sittingId)),
    }),
    tool({
      name: "reschedule_sitting",
      title: "Set an online sitting again",
      description:
        "Sets an online sitting that is over again with a new window (`opensAt`, `closesAt`), deleting its attempts - an admin's " +
        "alone once there are any, `attempts` stating how many. This cannot be undone.",
      inputSchema: {
        sittingId: id("sitting"),
        opensAt: z.string(),
        closesAt: z.string(),
        attempts: z.number().int().min(0).optional(),
      },
      annotations: destroys,
      handler: async ({ sittingId, ...input }, req) =>
        rescheduleSittingAnnounced(db, await seen(req, "sitting", sittingId), input, { admin: await actsAsAdmin(req) }),
    }),
    tool({
      name: "get_sitting_state",
      title: "Live state of a sitting",
      description: "Returns a sitting as its live view shows it: window, state, time left, and every participant with their state - while writing also how many questions they have closed and put off for later.",
      inputSchema: { sittingId: id("sitting") },
      annotations: reads,
      handler: async ({ sittingId }, req) => markedSnapshot(db, await seen(req, "sitting", sittingId)),
    }),
  ];
}
