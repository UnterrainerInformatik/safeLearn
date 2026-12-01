/**
 * The MCP tools (`mcp-tools`), against the code they adapt: the error shape a
 * refused call comes back in, the corpus tools over a scanned corpus of the
 * check's own, and the exam tools over a fresh database - the question import
 * all or nothing, a test made through MCP equal to one made through the
 * route's service, a sitting's start and end reaching its live view, results
 * and the gradebook of a finished sitting - and the annotations every tool
 * carries.
 *
 * No browser, no Keycloak, no server: each tool's handler is called with the
 * request an MCP call of a verified token builds (`mcpRequestFor`). The
 * protocol around them is `test/mcp-endpoint.test.js`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { ToolRefusal, toolErrorResult } from "../middlewares/mcp/errors.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { corpusTools } from "../middlewares/mcp/corpus-tools.js";
import { skillTools } from "../middlewares/mcp/index.js";
import { scanFiles } from "../obsidian.js";
import { openDatabase } from "../exam/db.js";
import { createClass, createCourse, createYear } from "../exam/classes.js";
import { listImports } from "../exam/question-import.js";
import { listQuestions } from "../exam/pool.js";
import { createTest, getTest } from "../exam/tests.js";
import { saveAnswer, startAttempt, submitAttempt, writingView } from "../exam/attempts.js";
import { listen } from "../exam/live.js";
import { examTools } from "../exam/mcp-tools.js";
import { formatVersion } from "../exam/question-import.js";
import { enterTeacher } from "./exam-fixtures.js";

/** Claims of an active token of the MCP client, as introspection answers them. */
function claims(username, name, ldap) {
  return { active: true, aud: ["safelearn-mcp"], exp: Math.floor(Date.now() / 1000) + 300, preferred_username: username, name, ldap };
}
const teacher = claims("tdent", "Teacher Dent", "CN=Teacher Dent,OU=Teachers,DC=example");
const otherTeacher = claims("tother", "Teacher Other", "CN=Teacher Other,OU=Teachers,DC=example");
const student = claims("anna", "Anna Student", "CN=Anna,OU=Students,DC=example");

/** Calls the tool `name` of `tools` as the holder of `who`, the way the endpoint does. */
function caller(tools) {
  return (name, args = {}, who = teacher) => {
    const tool = tools.find((candidate) => candidate.name === name);
    assert.ok(tool, `there is a tool ${name}`);
    return tool.handler(args, { req: (views) => mcpRequestFor(who, views), claims: who });
  };
}

/** The refusal `promise` rejects with: a `ToolRefusal`, checked. */
async function refusal(promise) {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ToolRefusal, `a ToolRefusal, not ${error}`);
    return error;
  }
  assert.fail("the call was not refused");
}

describe("a refused call", () => {
  test("is a tool error with the message, for a conflict", () => {
    const result = toolErrorResult(new ToolRefusal(409, "The sitting is over."));
    assert.deepEqual(result, { isError: true, content: [{ type: "text", text: "The sitting is over." }] });
  });

  test("names every invalid field on a line of its own, and a file's problems by line", () => {
    const result = toolErrorResult(
      new ToolRefusal(400, "The input is not valid.", [
        { field: "name", message: "is empty" },
        { field: "durationMinutes", message: "must be 1 to 600" },
        { line: 12, message: "the English text is missing" },
      ])
    );
    assert.equal(result.isError, true);
    assert.equal(result.content[0].text, "The input is not valid.\nname: is empty\ndurationMinutes: must be 1 to 600\nline 12: the English text is missing");
  });

  test("hides a failure behind a plain message", () => {
    const original = console.error;
    console.error = () => {};
    try {
      const result = toolErrorResult(new Error("SQLITE_BUSY at /app/data/exam.sqlite"), "get_test");
      assert.equal(result.isError, true);
      assert.doesNotMatch(result.content[0].text, /SQLITE|\/app/);
    } finally {
      console.error = original;
    }
  });
});

describe("the corpus tools", () => {
  let corpus;
  const call = caller(corpusTools());

  before(async () => {
    corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-corpus-"));
    const write = (relative, text) => {
      fs.mkdirSync(path.dirname(path.join(corpus, relative)), { recursive: true });
      fs.writeFileSync(path.join(corpus, relative), text);
    };
    write("open.md", "# Open\n\nOPEN-TEXT for everybody.\n");
    write("teachers.md", "@@@ teacher\n# Teachers\n\nTEACHER-FILE-TEXT\n");
    write("nobody.md", "@@@ nobody-holds-this-role\n# Nobody\n\nNOBODY-FILE-TEXT\n");
    write("deck/blocks.md", "---\ntitle: Blocks\n---\n# Blocks\n\nVISIBLE-PARAGRAPH\n\n@@@ ad min\nADMIN-ONLY-PARAGRAPH\n@@@\n\n%% a comment nobody sees %%\n");
    await scanFiles("md/", corpus);
  });

  after(() => fs.rmSync(corpus, { recursive: true, force: true }));

  test("list only the files the teacher may see", async () => {
    const { files } = await call("list_files");
    assert.deepEqual([...files].sort(), ["deck/blocks.md", "open.md", "teachers.md"]);
    assert.deepEqual((await call("list_files", { folder: "deck" })).files, ["deck/blocks.md"]);
  });

  test("read a file as the teacher may see it: properties, no directive, no hidden block, no comment", async () => {
    const file = await call("read_file", { path: "deck/blocks.md" });
    assert.equal(file.path, "deck/blocks.md");
    assert.deepEqual(file.properties, { title: "Blocks" });
    assert.match(file.text, /VISIBLE-PARAGRAPH/);
    assert.doesNotMatch(file.text, /ADMIN-ONLY-PARAGRAPH/);
    assert.doesNotMatch(file.text, /a comment nobody sees/);
    const teachers = await call("read_file", { path: "md/teachers.md" });
    assert.match(teachers.text, /TEACHER-FILE-TEXT/);
    assert.doesNotMatch(teachers.text, /@@@/);
  });

  test("refuse a hidden file exactly as one there is none of", async () => {
    const hidden = await refusal(call("read_file", { path: "nobody.md" }));
    const missing = await refusal(call("read_file", { path: "nothing.md" }));
    assert.equal(hidden.status, 404);
    assert.equal(hidden.message.replace("nobody.md", "X"), missing.message.replace("nothing.md", "X"));
    assert.equal((await refusal(call("read_file", { path: "../app.js" }))).status, 404);
  });

  test("search what the teacher may see and nothing else", async () => {
    const found = await call("search_corpus", { query: "VISIBLE-PARAGRAPH" });
    assert.ok(found.results.some((result) => JSON.stringify(result).includes("blocks")));
    assert.deepEqual((await call("search_corpus", { query: "ADMIN-ONLY-PARAGRAPH" })).results, []);
    assert.deepEqual((await call("search_corpus", { query: "NOBODY-FILE-TEXT" })).results, []);
    assert.equal((await refusal(call("search_corpus", { query: "ab" }))).status, 400);
  });

  test("offer no way to write the corpus", async () => {
    const before = fs.readFileSync(path.join(corpus, "deck/blocks.md"), "utf8");
    for (const tool of corpusTools()) {
      assert.equal(tool.annotations.readOnlyHint, true, tool.name);
      assert.doesNotMatch(tool.name, /write|create|update|delete|move|rename|save/);
    }
    await call("read_file", { path: "deck/blocks.md" });
    assert.equal(fs.readFileSync(path.join(corpus, "deck/blocks.md"), "utf8"), before);
  });
});

/** A multichoiceset question in the import format. */
function question(title, { en = true } = {}) {
  const answers = "- [x] `GET`\n- [x] `PUT`\n- [ ] `POST`\n- [ ] `PATCH`";
  return `## ${title}
en: ${title} (en)
type: multichoiceset

### de

Welche HTTP-Methoden sind idempotent? (2 richtige Antworten)

${answers}
${en ? `\n### en\n\nWhich HTTP methods are idempotent? (2 correct answers)\n\n${answers}\n` : ""}`;
}
const questionFile = (...questions) => `---\nformat: ${formatVersion}\n---\n\n# HTTP und REST\nen: HTTP and REST\n\n${questions.join("\n")}`;

const inMinutes = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();

describe("the exam tools", () => {
  let dir;
  let db;
  let call;
  let course;
  let klass;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-exam-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db));
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("refuse a session that is no teacher, as the routes do", async () => {
    assert.equal((await refusal(call("list_categories", {}, student))).status, 403);
  });

  test("hand out the format description with the pool's categories", async () => {
    const { format } = await call("get_question_format");
    assert.match(format, /safelearn-questions\/1/);
    assert.match(format, /Existing categories/);
  });

  test("check a file and name the line of a question without its English text, changing nothing", async () => {
    const text = questionFile(question("Gut"), question("Ohne Englisch", { en: false }));
    const { problems } = await call("check_questions", { text, fileName: "q.md" });
    assert.ok(problems.length > 0);
    assert.ok(problems.every((problem) => Number.isInteger(problem.line)));
    assert.equal(listQuestions(db).length, 0);
  });

  test("import all or nothing, the questions marked not reviewed and the import recorded under the teacher", async () => {
    const broken = await refusal(call("import_questions", { text: questionFile(question("Gut"), question("Ohne Englisch", { en: false })), fileName: "q.md" }));
    assert.equal(broken.status, 422);
    assert.ok(broken.problems.length > 0 && broken.problems.every((problem) => Number.isInteger(problem.line)));
    assert.match(toolErrorResult(broken).content[0].text, /^line \d+: /m);
    assert.equal(listQuestions(db).length, 0, "nothing of a refused file is in the pool");

    const imported = await call("import_questions", { text: questionFile(question("Eins"), question("Zwei"), question("Drei")), fileName: "fragen.md" });
    assert.equal(imported.questions, 3);
    assert.equal(imported.reviewed, false);
    assert.equal(listQuestions(db, { onlyUnreviewed: true }).length, 3);
    const [record] = listImports(db);
    assert.equal(record.id, imported.id);
    assert.equal(record.importedBy, "tdent");
    assert.equal(record.fileName, "fragen.md");
  });

  test("list the teacher's courses, and none of a class they are not entered in", async () => {
    const { courses } = await call("list_courses");
    assert.deepEqual(courses.map((entry) => [entry.courseId, entry.subject, entry.className]), [[course.id, "WMC", "4bhif"]]);
    assert.deepEqual((await call("list_courses", {}, otherTeacher)).courses, []);
  });

  test("create a test that is the one the route creates", async () => {
    const ids = listQuestions(db).map((entry) => entry.id);
    const viaMcp = await call("create_test", { courseId: course.id, name: "HTTP", questionIds: ids });
    const viaRoute = createTest(db, course.id, { name: "HTTP", questionIds: ids });
    const comparable = ({ id, createdAt, questions, sittings, ...rest }) => ({ ...rest, questions: questions.map(({ id: _, answers, ...q }) => ({ ...q, answers: answers.map(({ id: __, ...a }) => a) })) });
    assert.deepEqual(comparable(viaMcp), comparable(viaRoute));
    assert.deepEqual((await call("get_test", { testId: viaMcp.id })).name, "HTTP");
    assert.equal((await refusal(call("get_test", { testId: viaMcp.id }, otherTeacher))).status, 404, "a class the teacher is not entered in is one there is none of");
    const listed = await call("list_tests", { courseId: course.id });
    assert.equal(listed.groups[0].tests.length, 2);
  });

  test("start and end a sitting, both reaching its live view; read its state, the results and the gradebook", async () => {
    const ids = listQuestions(db).map((entry) => entry.id);
    // An offline sitting: scheduled, started, its live view told.
    const offline = await call("create_test", { courseId: course.id, name: "Paper", kind: "offline", durationMinutes: 50, gradebookKind: "test", questionIds: ids.slice(0, 2) });
    const planned = await call("create_sitting", { testId: offline.id, opensAt: inMinutes(60) });
    const heard = [];
    const stop = listen(planned.id, (event) => heard.push(event.type));
    try {
      const started = await call("start_sitting", { sittingId: planned.id });
      assert.ok(started.startedAt, "the sitting is started");
      assert.ok(heard.includes("window"), "the live view heard the start");
    } finally {
      stop();
    }
    const startTwice = await refusal(call("start_sitting", { sittingId: planned.id }));
    assert.equal(startTwice.status, 409);
    assert.equal(toolErrorResult(startTwice).isError, true);

    // An online sitting: one student writes and submits, the teacher ends it.
    const online = await call("create_test", { courseId: course.id, name: "Online", questionIds: ids });
    const sitting = await call("create_sitting", { testId: online.id, opensAt: inMinutes(-1), closesAt: inMinutes(30), durationMinutes: 10 });
    const { attemptId } = startAttempt(db, "anna", online.id);
    const row = () => db.prepare("SELECT * FROM attempt WHERE id = ?").get(attemptId);
    const view = writingView(db, row());
    saveAnswer(db, row(), 1, [view.questions[0].answers[0].token]);
    submitAttempt(db, row());

    const state = await call("get_sitting_state", { sittingId: sitting.id });
    assert.deepEqual(state.participants.map((participant) => participant.username).sort(), ["anna", "ben"]);

    const ended = [];
    const stopEnded = listen(sitting.id, (event) => ended.push(event.type));
    try {
      await call("end_sitting", { sittingId: sitting.id });
    } finally {
      stopEnded();
    }
    assert.ok(ended.includes("window"), "the live view heard the end");
    assert.equal((await refusal(call("end_sitting", { sittingId: sitting.id }))).status, 409, "an ended sitting cannot be ended again");

    const results = await call("get_results", { testId: online.id });
    assert.equal(results.submitted, 1);
    assert.equal(results.questions.length, ids.length);
    assert.equal(results.questions.reduce((sum, entry) => sum + entry.correct + entry.wrong + entry.blank, 0), ids.length);
    const anna = results.sittings[0].participants.find((participant) => participant.username === "anna");
    assert.equal(typeof anna.score, "number");

    const gradebook = await call("get_gradebook", { courseId: course.id });
    assert.deepEqual(gradebook.students.map((entry) => entry.username).sort(), ["anna", "ben"]);
    assert.equal(getTest(db, online.id).attempts.submitted, 1, "reading results changed nothing");
  });
});

describe("every tool", () => {
  test("says whether it only reads, and whether a change is destructive", () => {
    const tools = [...corpusTools(), ...examTools(null), ...skillTools({ skillsOf: () => [], instanceUrl: "https://example.test" })];
    const names = new Set();
    for (const tool of tools) {
      assert.ok(!names.has(tool.name), `${tool.name} is named once`);
      names.add(tool.name);
      assert.equal(typeof tool.annotations?.readOnlyHint, "boolean", `${tool.name} carries readOnlyHint`);
      assert.equal(typeof tool.annotations?.destructiveHint, "boolean", `${tool.name} carries destructiveHint`);
      if (tool.annotations.readOnlyHint) assert.equal(tool.annotations.destructiveHint, false, tool.name);
    }
    assert.deepEqual(tools.filter((tool) => tool.annotations.destructiveHint).map((tool) => tool.name), ["end_sitting"]);
    for (const name of ["import_questions", "create_test", "create_sitting", "start_sitting", "extend_sitting", "end_sitting"]) {
      assert.equal(tools.find((tool) => tool.name === name).annotations.readOnlyHint, false, name);
    }
  });
});
