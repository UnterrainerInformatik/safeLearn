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
import { z } from "zod";
import { after, before, describe, test } from "node:test";

import { ToolRefusal, toolErrorResult } from "../middlewares/mcp/errors.js";
import { mcpRequestFor } from "../middlewares/mcp/auth.js";
import { corpusTools } from "../middlewares/mcp/corpus-tools.js";
import { skillTools } from "../middlewares/mcp/index.js";
import { scanFiles } from "../obsidian.js";
import { openDatabase } from "../exam/db.js";
import { createClass, createCourse, createYear, getClass, getCourse, listClasses, listYears, setCurrentYear } from "../exam/classes.js";
import { takeOver } from "../exam/plan.js";
import { listImports } from "../exam/question-import.js";
import { listQuestions } from "../exam/pool.js";
import { createTest, getTest, listTests } from "../exam/tests.js";
import { courseOverview, deleteColumn, getColumn, readScale, resultsOf } from "../exam/gradebook.js";
import { startAttempt, submitAttempt } from "../exam/attempts.js";
import { listen } from "../exam/live.js";
import { examTools } from "../exam/mcp-tools/index.js";
import { viennaToday } from "../exam/classes.js";
import { formatVersion } from "../exam/question-import.js";
import { defaultLine, enterLessons, enterTeacher, saveAt, wholeView } from "./exam-fixtures.js";
import { addQuestions, mondays, openPlanned, pages as gradedPages, periods as gradedPeriods, plannedSchool, pool } from "./planned-fixtures.js";
import { setPlatform } from "../exam/submission-platform/index.js";
import { setProjectPlannedStart } from "../exam/projects.js";

/** Claims of an active token of the MCP client, as introspection answers them. */
function claims(username, name, ldap) {
  return { active: true, aud: ["safelearn-mcp"], exp: Math.floor(Date.now() / 1000) + 300, preferred_username: username, name, ldap };
}
const teacher = claims("tdent", "Teacher Dent", "CN=Teacher Dent,OU=Teachers,DC=example");
const otherTeacher = claims("tother", "Teacher Other", "CN=Teacher Other,OU=Teachers,DC=example");
const student = claims("anna", "Anna Student", "CN=Anna,OU=Students,DC=example");
// An admin, by a directory group of that name (no client config is read in these checks).
const admin = claims("tadmin", "Teacher Admin", "CN=Teacher Admin,OU=Teachers,OU=Admin,DC=example");

/** Calls the tool `name` of `tools` as the holder of `who`, the way the endpoint does. */
function caller(tools) {
  return (name, args = {}, who = teacher) => {
    const tool = tools.find((candidate) => candidate.name === name);
    assert.ok(tool, `there is a tool ${name}`);
    return tool.handler(args, { req: (views) => mcpRequestFor(who, views), claims: who });
  };
}

/**
 * The default line of curriculum `curriculumId`, created on first use and
 * owned by the teacher `tdent`: competences, what blocks cover and ticks are
 * those of a line (`curriculum-lines`), and a curriculum without one holds none.
 */
function lineFor(db, curriculumId) {
  return db.prepare("SELECT default_line_id AS id FROM curriculum_regulation WHERE curriculum_id = ? AND from_year IS NULL").get(curriculumId).id ?? defaultLine(db, curriculumId, { by: { username: "tdent" } });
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
    const view = wholeView(db, row());
    saveAt(db, row(), 1, [view.questions[0].answers[0].token]);
    const writingState = (await call("get_sitting_state", { sittingId: sitting.id })).participants.find((participant) => participant.username === "anna");
    assert.deepEqual([writingState.count, writingState.closed, writingState.later], [view.count, 0, 0], "how far a writing participant is");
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

describe("the gradebook tools", () => {
  let dir;
  let db;
  let call;
  let course;
  let other;
  let offline;
  let column;
  let sitting;
  let handouts;

  before(async () => {
    handouts = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-handouts-"));
    fs.mkdirSync(path.join(handouts, "WMC"));
    fs.writeFileSync(path.join(handouts, "WMC", "Quarkus-A.md"), "@@@ teacher\n# Quarkus REST Basics\n");
    const log = console.log;
    console.log = () => {};
    try {
      await scanFiles("md/", handouts);
    } finally {
      console.log = log;
    }
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-gradebook-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    other = createCourse(db, klass.id, { subject: "POS", language: "en" });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db));
    offline = await call("create_test", { courseId: course.id, name: "Quarkus REST Basics", kind: "offline", durationMinutes: 50, gradebookKind: "test", handoutA: "WMC/Quarkus-A.md" });
    column = getTest(db, offline.id).column;
    sitting = await call("create_sitting", { testId: offline.id, opensAt: inMinutes(60) });
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(handouts, { recursive: true, force: true });
  });

  const thresholds = (scale) => scale.map((row) => [row.grade, row.minPercent]);
  const stored = (username) => db.prepare("SELECT points, value FROM manual_entry WHERE assessment_id = ? AND username = ?").get(column, username) ?? null;
  const note = (username) => db.prepare("SELECT text FROM result_note WHERE assessment_id = ? AND username = ?").get(column, username)?.text ?? null;

  test("set a course's scale, which the gradebook carries, and refuse thresholds out of order", async () => {
    const scale = await call("set_grade_scale", { courseId: course.id, thresholds: { 1: 87, 2: 74, 3: 62, 4: 50 } });
    assert.deepEqual(thresholds(scale), [[1, 87], [2, 74], [3, 62], [4, 50], [5, 0]]);
    assert.deepEqual(thresholds((await call("get_gradebook", { courseId: course.id })).scale), thresholds(scale), "the gradebook carries the course's scale");
    assert.deepEqual(thresholds(readScale(db, other.id)), [[1, 88], [2, 75], [3, 63], [4, 50], [5, 0]], "the other course keeps its own");
    const wrong = await refusal(call("set_grade_scale", { courseId: course.id, thresholds: { 1: 74, 2: 87, 3: 62, 4: 50 } }));
    assert.equal(wrong.status, 400);
    assert.match(wrong.message, /2/, "names the threshold");
    assert.deepEqual(thresholds(readScale(db, course.id)), thresholds(scale), "unchanged");
  });

  test("change a column's maximum: results keep their fractions, none may lie above it", async () => {
    assert.equal((await call("update_column", { columnId: column, maxPoints: 80 })).maxPoints, 80);
    await call("set_results", { columnId: column, results: [{ username: "anna", points: 60 }] });
    const raised = await call("update_column", { columnId: column, maxPoints: 100 });
    assert.equal(raised.maxPoints, 100);
    assert.equal(stored("anna").value, 0.6, "the fraction is the points over the new maximum");
    assert.equal((await refusal(call("update_column", { columnId: column, maxPoints: 50 }))).status, 400);
    assert.equal((await call("get_gradebook", { courseId: course.id })).columns.find((entry) => entry.id === column).maxPoints, 100, "nothing changed");
    await call("set_results", { columnId: column, results: [{ username: "anna", points: null }] });
  });

  test("check a batch: the plan, the student left out, nothing written", async () => {
    const checked = await call("check_results", { columnId: column, results: [{ username: "anna", points: 80, note: "Gut gemacht" }] });
    assert.equal(checked.written, false);
    assert.deepEqual(checked.plan, [{ username: "anna", before: null, after: { points: 80, percent: 80, grade: 2 }, note: "new" }]);
    assert.deepEqual(checked.notInBatch, ["ben"]);
    assert.equal(stored("anna"), null, "no result written");
    assert.equal(note("anna"), null, "no note written");
  });

  test("refuse a batch with an unknown student whole, naming the entry", async () => {
    const refused = await refusal(call("set_results", { columnId: column, results: [{ username: "anna", points: 80, note: "x" }, { username: "nobody", points: 10 }, { username: "ben", points: 101 }] }));
    assert.equal(refused.status, 400);
    assert.deepEqual(refused.problems.map((problem) => problem.field), ["results[1].username", "results[2].points"]);
    assert.match(toolErrorResult(refused).content[0].text, /^results\[1\]\.username: /m);
    assert.equal(stored("anna"), null, "anna has no result");
    assert.equal(note("anna"), null, "anna has no note");
    assert.equal((await refusal(call("check_results", { columnId: column, results: [{ username: "anna", points: 5, percent: 5 }] }))).problems[0].field, "results[0].percent");
  });

  test("enter a batch all at once, the same twice, the live view told; another teacher's column is not found", async () => {
    const heard = [];
    const stop = listen(sitting.id, (event) => heard.push([event.type, event.username]));
    let first;
    try {
      first = await call("set_results", { columnId: column, results: [{ username: "anna", points: 80, note: "Gut gemacht" }] });
    } finally {
      stop();
    }
    assert.equal(first.written, true);
    assert.deepEqual([stored("anna").points, note("anna")], [80, "Gut gemacht"]);
    assert.equal(stored("ben"), null, "ben has no entry");
    assert.equal(note("ben"), null);
    assert.ok(heard.some(([type, username]) => type === "result" && username === "anna"), "the live view heard anna's result");

    const sheet = () => courseOverview(db, course.id, "ws").students.map((row) => [row.username, row.results[column] ?? null]);
    const before = sheet();
    const again = await call("set_results", { columnId: column, results: [{ username: "anna", points: 80, note: "Gut gemacht" }] });
    assert.deepEqual(sheet(), before, "the same batch twice gives the same state");
    assert.equal(again.plan[0].note, "unchanged");

    await call("set_results", { columnId: column, results: [{ username: "anna", points: 80, note: "" }] });
    assert.equal(note("anna"), null, "empty text deletes the note");
    await call("set_results", { columnId: column, results: [{ username: "anna", points: 80, note: "Gut gemacht" }] });
    assert.equal((await refusal(call("set_results", { columnId: column, results: [{ username: "anna", points: 1 }] }, otherTeacher))).status, 404);
    assert.equal(stored("anna").points, 80, "unchanged");
  });

  test("release an offline test's results and take the release back; an online test is refused", async () => {
    const shown = () => resultsOf(db, "anna").courses.find((entry) => entry.id === course.id).entries.filter((entry) => entry.columnId === column);
    assert.deepEqual(shown(), [], "nothing before the release");
    assert.equal((await call("release_test", { testId: offline.id })).released, true);
    assert.deepEqual(shown().map((entry) => [entry.points, entry.note]), [[80, "Gut gemacht"]]);
    assert.equal((await call("release_test", { testId: offline.id, released: false })).released, false);
    assert.deepEqual(shown(), [], "hidden again");
    await call("import_questions", { text: questionFile(question("Release")), fileName: "release.md" });
    const online = await call("create_test", { courseId: course.id, name: "Online", questionIds: listQuestions(db).map((entry) => entry.id) });
    assert.equal((await refusal(call("release_test", { testId: online.id }))).status, 409);
  });
});

describe("the column tools", () => {
  let dir;
  let db;
  let call;
  // The frame of a curriculum - the curriculum, its blocks, the school's and the legal competences - is an admin's (class-curriculum).
  let frame;
  let course;
  let unweighted;
  let foreign;

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-columns-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
    course = createCourse(db, klass.id, { subject: "WMC", language: "en", weights });
    unweighted = createCourse(db, klass.id, { subject: "POS", language: "en" });
    const elsewhere = createClass(db, year.id, { name: "4ahif", students: [{ username: "cara" }] });
    foreign = createCourse(db, elsewhere.id, { subject: "WMC", language: "en", weights });
    enterTeacher(db, klass.id, "tdent");
    enterTeacher(db, elsewhere.id, "tother");
    call = caller(examTools(db));
    frame = (name, args) => call(name, args, admin);
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const exists = (columnId) => db.prepare("SELECT 1 FROM assessment WHERE id = ?").get(columnId) !== undefined;
  const entries = (columnId) => db.prepare("SELECT COUNT(*) AS n FROM manual_entry WHERE assessment_id = ?").get(columnId).n;

  test("create a column of every kind, as the sheet reads it", async () => {
    const project = await call("create_column", { courseId: course.id, kind: "project", name: "Webshop", date: "2026-10-01" });
    const made = [project];
    for (const kind of ["test", "shorttest", "presentation", "plusminus", "homework"]) {
      made.push(await call("create_column", { courseId: course.id, kind, name: `A ${kind}`, date: "2026-10-05" }));
    }
    made.push(await call("create_column", { courseId: course.id, kind: "projectmark", name: "Sprint 1", date: "2026-10-02", projectId: project.id }));
    assert.deepEqual(made.map((column) => column.kind), ["project", "test", "shorttest", "presentation", "plusminus", "homework", "projectmark"]);
    assert.equal(made.at(-1).projectId, project.id, "the mark column stands within its project");
    const sheet = (await call("get_gradebook", { courseId: course.id })).columns.map((column) => column.id);
    for (const column of made) assert.ok(sheet.includes(column.id), `${column.kind} is on the sheet`);
    const participation = await call("create_column", { courseId: course.id, kind: "plusminus", date: "2026-10-06" });
    assert.equal(participation.name, "2026-10-06", "without a name the column is named by its date");
  });

  test("a homework out of 10 takes points, one without a maximum takes percent", async () => {
    const pointed = await call("create_column", { courseId: course.id, kind: "homework", name: "Greeting service", date: "2026-10-10", maxPoints: 10 });
    assert.deepEqual([pointed.category, pointed.name, pointed.maxPoints], ["homework", "Greeting service", 10]);
    assert.equal((await call("set_results", { columnId: pointed.id, results: [{ username: "anna", points: 7 }] })).written, true);
    const percent = await call("create_column", { courseId: course.id, kind: "homework", name: "Reading", date: "2026-10-11" });
    assert.equal(percent.maxPoints, null);
    assert.equal((await call("set_results", { columnId: percent.id, results: [{ username: "anna", percent: 80 }] })).written, true);
    assert.equal(getColumn(db, percent.id).results, 1);
  });

  test("create_column, set_results, release_column: a homework reaches its students only once released", async () => {
    const homework = await call("create_column", { courseId: course.id, kind: "homework", name: "Release me", date: "2026-10-13", maxPoints: 10 });
    assert.deepEqual([homework.released, homework.releasedAt], [false, null], "a new homework starts unreleased");
    await call("set_results", { columnId: homework.id, results: [{ username: "anna", points: 9, note: "Well done" }] });
    const shown = () => resultsOf(db, "anna").courses.find((entry) => entry.id === course.id).entries.filter((entry) => entry.columnId === homework.id);
    assert.deepEqual(shown(), [], "nothing before the release");
    const reported = async () => (await call("get_gradebook", { courseId: course.id, semester: "ws" })).columns.find((column) => column.id === homework.id);
    assert.equal((await reported()).released, false, "get_gradebook reports it open");

    const released = await call("release_column", { columnId: homework.id });
    assert.equal(released.released, true);
    assert.match(released.releasedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.deepEqual(shown().map((entry) => [entry.points, entry.note]), [[9, "Well done"]]);
    assert.deepEqual([(await reported()).released, (await reported()).releasedAt], [true, released.releasedAt], "and released, with its time");
    assert.equal((await call("release_column", { columnId: homework.id, released: false })).released, false);
    assert.deepEqual(shown(), [], "hidden again");

    const round = await call("create_column", { courseId: course.id, kind: "plusminus", date: "2026-10-13" });
    assert.equal(round.released, undefined, "participation has no release");
    assert.equal((await refusal(call("release_column", { columnId: round.id }))).status, 409, "and refuses one");
    const elsewhere = await call("create_column", { courseId: foreign.id, kind: "homework", date: "2026-10-13" }, otherTeacher);
    assert.equal((await refusal(call("release_column", { columnId: elsewhere.id }))).status, 404, "a class the teacher is not entered in");
  });

  test("refuse a maximum for participation, a category at 0 %, a date outside the year, a wrong project, a foreign class", async () => {
    const count = () => db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n;
    const before = count();
    const max = await refusal(call("create_column", { courseId: course.id, kind: "plusminus", date: "2026-10-05", maxPoints: 10 }));
    assert.equal(max.status, 400);
    assert.match(max.message, /maximum/);
    const unused = await refusal(call("create_column", { courseId: unweighted.id, kind: "presentation", date: "2026-10-05" }));
    assert.equal(unused.status, 400);
    assert.match(unused.message, /not in use/);
    const early = await refusal(call("create_column", { courseId: course.id, kind: "homework", date: "2026-09-01" }));
    assert.equal(early.status, 400);
    assert.match(early.message, /date/);
    assert.equal((await refusal(call("create_column", { courseId: course.id, kind: "projectmark", date: "2026-10-05" }))).status, 400, "a mark column needs its project");
    const elsewhere = await call("create_column", { courseId: foreign.id, kind: "project", date: "2026-10-05" }, otherTeacher);
    const otherProject = await refusal(call("create_column", { courseId: course.id, kind: "projectmark", date: "2026-10-05", projectId: elsewhere.id }));
    assert.equal(otherProject.status, 400, "a project of another course");
    assert.equal((await refusal(call("create_column", { courseId: foreign.id, kind: "homework", date: "2026-10-05" }))).status, 404, "a class the teacher is not entered in");
    assert.equal(count(), before + 1, "nothing was created but the other teacher's project");
  });

  test("an exam column: created by default, narrowed, changed and read; no category, an unknown one and a mode elsewhere are refused", async () => {
    const all = ["onlineTests", "manualTests", "shortTests", "presentations", "projects", "participation", "homework"];
    const count = () => db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n;
    // A determination exam by default, in a course whose presentations weigh 0 %.
    const determination = await call("create_column", { courseId: unweighted.id, kind: "determinationexam", date: "2026-10-20", name: "Feststellungsprüfung Huber" });
    assert.deepEqual([determination.kind, determination.category, determination.mode, determination.categories], ["determinationexam", null, "counts", all]);
    // An oral exam that counts with the tests.
    const oral = await call("create_column", { courseId: unweighted.id, kind: "requestexam", date: "2026-10-21", name: "Mündliche Prüfung", categories: ["manualTests"] });
    const sheet = async () => (await call("get_gradebook", { courseId: unweighted.id, semester: "ws" })).columns;
    assert.deepEqual((await sheet()).map((column) => [column.kind, column.mode, column.categories]), [
      ["determinationexam", "counts", all],
      ["requestexam", "counts", ["manualTests"]],
    ], "the gradebook answers kind, mode and covered categories, the exams after the last category");
    assert.deepEqual((await call("get_gradebook", { courseId: unweighted.id, semester: "ws", students: false })).columns.map((column) => column.categories.length), [7, 1]);

    const before = count();
    const empty = await refusal(call("create_column", { courseId: unweighted.id, kind: "requestexam", date: "2026-10-22", categories: [] }));
    assert.equal(empty.status, 400);
    assert.match(empty.message, /categories/, "No category: the refusal names the field");
    const unknown = await refusal(call("create_column", { courseId: unweighted.id, kind: "requestexam", date: "2026-10-22", categories: ["oral"] }));
    assert.deepEqual([unknown.status, /categories/.test(unknown.message)], [400, true]);
    const mode = await refusal(call("create_column", { courseId: unweighted.id, kind: "requestexam", date: "2026-10-22", mode: "instead" }));
    assert.deepEqual([mode.status, /mode/.test(mode.message)], [400, true]);
    assert.equal((await refusal(call("create_column", { courseId: unweighted.id, kind: "determinationexam", date: "2026-10-22", maxPoints: 10 }))).status, 400, "an exam refuses a maximum");
    assert.equal(count(), before, "nothing was created");

    const changed = await call("update_column", { columnId: oral.id, mode: "replaces", categories: ["manualTests", "homework"] });
    assert.deepEqual([changed.mode, changed.categories], ["replaces", ["manualTests", "homework"]]);
    assert.equal((await refusal(call("update_column", { columnId: oral.id, categories: [] }))).status, 400);
    // A mode for a homework.
    const homework = await call("create_column", { courseId: unweighted.id, kind: "homework", name: "No exam", date: "2026-10-23" });
    const elsewhere = await refusal(call("update_column", { columnId: homework.id, name: "renamed", mode: "replaces" }));
    assert.deepEqual([elsewhere.status, /mode/.test(elsewhere.message)], [400, true]);
    assert.equal(getColumn(db, homework.id).name, "No exam", "and the column stays as it was");
    assert.equal((await refusal(call("create_column", { courseId: unweighted.id, kind: "homework", date: "2026-10-23", categories: ["homework"] }))).status, 400);
    assert.equal((await refusal(call("release_column", { columnId: oral.id }))).status, 409, "an exam has no release");
    await call("delete_column", { columnId: homework.id, results: 0, notes: 0 });
    await call("delete_column", { columnId: oral.id, results: 0, notes: 0 });
    await call("delete_column", { columnId: determination.id, results: 0, notes: 0 });
  });

  test("competences: who is missing what, an oral exam the teacher requires that closes the gap, and what is refused", async () => {
    const curriculumOf = (name) => Number(db.prepare("INSERT INTO curriculum (name) VALUES (?)").run(name).lastInsertRowid);
    const wmc = curriculumOf("WMC 4");
    const [one, two, three] = (await frame("set_competences", { lineId: lineFor(db, wmc), competences: [{ name: "Explain", grade: 4 }, { name: "Design", grade: 4 }, { name: "Secure", semester: "year", grade: 4 }] })).competences.map((each) => each.id);
    const foreignId = (await frame("set_competences", { lineId: lineFor(db, curriculumOf("WMC 5")), competences: [{ name: "Explain", grade: 4 }] })).competences[0].id;
    const klass = createClass(db, course.year.id, { name: "4chif", students: [{ username: "anna" }, { username: "ben" }] });
    enterTeacher(db, klass.id, "tdent");
    const own = createCourse(db, klass.id, { subject: "WMC", language: "en", weights: { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 } });
    await call("update_course", { courseId: own.id, curriculumId: wmc });
    const read = (args = {}) => call("get_gradebook", { courseId: own.id, semester: "ws", ...args });

    const exam = await call("create_column", { courseId: own.id, kind: "test", date: "2026-10-20", name: "1st test", competences: [one, two] });
    assert.deepEqual(exam.competences, { inherited: [], own: [one, two] });
    await call("set_results", { columnId: exam.id, results: [{ username: "anna", percent: 20 }] });
    const before = await read();
    assert.deepEqual(before.missing, { notAssessed: [three], coveredEarlier: [], assessedEarlier: [], students: { ben: [one, two] }, studentsEarlier: {} }, "Who is missing what");
    assert.deepEqual(before.competences.map(({ number, name, semester }) => [number, name, semester]), [[1, "Explain", "first"], [2, "Design", "first"], [3, "Secure", "year"]]);
    assert.deepEqual(before.columns.find((column) => column.id === exam.id).competences, { inherited: [], own: [one, two] });
    const without = await read({ students: false });
    assert.deepEqual([without.missing, without.competences.length, without.students], [{ notAssessed: [three], coveredEarlier: [], assessedEarlier: [] }, 3, undefined]);

    // An oral exam with competences.
    const oral = await call("create_column", { courseId: own.id, kind: "teacherexam", date: "2026-11-20", competences: [one, two] });
    assert.deepEqual([oral.kind, oral.category, oral.mode, oral.categories.length, oral.competences.own], ["teacherexam", null, "counts", 7, [one, two]]);
    const checked = await call("check_results", { columnId: oral.id, results: [{ username: "ben", grade: 3, competences: [three] }] });
    assert.deepEqual([checked.plan[0].before, checked.plan[0].after.competences], [null, [three]]);
    await call("set_results", { columnId: oral.id, results: [{ username: "ben", grade: 3, competences: [three] }] });
    const cell = async () => (await read()).students.find((row) => row.username === "ben").results[oral.id];
    assert.deepEqual([(await read()).missing.students, (await cell()).competences], [{ ben: [one, two] }, [three]]);
    await call("set_results", { columnId: oral.id, results: [{ username: "ben", grade: 3, followColumn: true }] });
    assert.deepEqual([(await read()).missing.students, (await cell()).competences], [{}, undefined], "C is missing nothing");

    // A competence of another curriculum, a mark column, a result that is no exam's.
    const foreignTick = await refusal(call("update_column", { columnId: exam.id, name: "renamed", competences: [foreignId] }));
    assert.deepEqual([foreignTick.status, /ompetence/.test(foreignTick.message), getColumn(db, exam.id).name], [400, true, "1st test"]);
    const project = await call("create_column", { courseId: own.id, kind: "project", date: "2026-12-01" });
    assert.equal((await refusal(call("create_column", { courseId: own.id, kind: "projectmark", date: "2026-11-01", projectId: project.id, competences: [one] }))).status, 400);
    const noExam = await refusal(call("check_results", { columnId: exam.id, results: [{ username: "anna", percent: 20, competences: [one] }] }));
    assert.deepEqual([noExam.status, noExam.problems[0].field], [400, "results[0].competences"]);
    // An online test's column takes its own competences beside its weight.
    const testId = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'Quiz', 'x', 'x')").run(own.id).lastInsertRowid);
    assert.deepEqual((await call("update_column", { columnId: `test-${testId}`, weight: 50, competences: [three] })).competences, { inherited: [], own: [three] });
    assert.equal(db.prepare("SELECT weight FROM test WHERE id = ?").get(testId).weight, 50);
    assert.deepEqual((await call("update_column", { columnId: exam.id, competences: [] })).competences, { inherited: [], own: [] });
  });

  test("an exam's grades are checked and entered like a presentation's, each student with categories of their own, and the proposal follows", async () => {
    const exam = await call("create_column", { courseId: unweighted.id, kind: "determinationexam", date: "2026-10-20", mode: "replaces" });
    const row = async (username) => (await call("get_gradebook", { courseId: unweighted.id, semester: "ws" })).students.find((student) => student.username === username);
    // Entering an exam's grade.
    const single = [{ username: "anna", grade: 3 }];
    const checked = await call("check_results", { columnId: exam.id, results: single });
    assert.deepEqual([checked.written, checked.plan[0].before, checked.plan[0].after], [false, null, { percent: 69, grade: 3 }], "the plan shows the result before and after");
    assert.equal((await row("anna")).proposal, null, "a check enters nothing");
    await call("set_results", { columnId: exam.id, results: single });
    assert.deepEqual([(await row("anna")).proposal.grade, (await row("ben")).proposal], [3, null], "the student's proposal follows the exam, the classmate's does not");
    assert.deepEqual(resultsOf(db, "anna").courses.find((entry) => entry.id === unweighted.id).entries.map((entry) => [entry.kind, entry.grade]), [["determinationexam", 3]], "the result reaches its student at once");

    // Different categories per student.
    const batch = [
      { username: "anna", grade: 3, categories: ["manualTests", "shortTests"] },
      { username: "ben", grade: 4, categories: ["shortTests", "participation", "homework"] },
    ];
    const plan = (await call("check_results", { columnId: exam.id, results: batch })).plan;
    assert.deepEqual(plan.map((entry) => [entry.username, entry.before?.categories, entry.after.mode, entry.after.categories]), [
      ["anna", undefined, "replaces", ["manualTests", "shortTests"]],
      ["ben", undefined, "replaces", ["shortTests", "participation", "homework"]],
    ], "the plan shows both with their categories");
    await call("set_results", { columnId: exam.id, results: batch });
    const anna = await row("anna");
    const ben = await row("ben");
    assert.deepEqual([Object.keys(anna.categories), Object.keys(ben.categories).sort()], [["manualTests", "shortTests"], ["homework", "participation", "shortTests"]], "each proposal follows the exam in its own used categories alone");
    assert.deepEqual([anna.results[exam.id].own, anna.results[exam.id].categories, anna.categories.manualTests.replacedBy], [true, ["manualTests", "shortTests"], [exam.id]]);

    const back = await call("set_results", { columnId: exam.id, results: [{ username: "anna", grade: 3, followColumn: true }] });
    assert.deepEqual(back.plan[0].after, { percent: 69, grade: 3 }, "the way back to the column's");
    assert.equal((await row("anna")).results[exam.id].own, false);
    const refused = await refusal(call("check_results", { columnId: exam.id, results: [{ username: "anna", grade: 3, categories: [] }, { username: "ben", grade: 9 }] }));
    assert.deepEqual(refused.problems.map((problem) => problem.field), ["results[0].categories", "results[1].grade"]);
    const homework = await call("create_column", { courseId: unweighted.id, kind: "homework", date: "2026-10-23" });
    const elsewhere = await refusal(call("set_results", { columnId: homework.id, results: [{ username: "anna", percent: 80, categories: ["homework"] }] }));
    assert.deepEqual(elsewhere.problems.map((problem) => problem.field), ["results[0].categories"]);

    // A grade result answers the curve: a 1 is 100 %.
    const participation = await call("create_column", { courseId: course.id, kind: "plusminus", date: "2026-10-24" });
    const one = await call("set_results", { columnId: participation.id, results: [{ username: "anna", grade: 1 }] });
    assert.deepEqual(one.plan[0].after, { percent: 100, grade: 1 });
    const typed = (await call("get_gradebook", { courseId: course.id, semester: "ws" })).students.find((student) => student.username === "anna").results[participation.id];
    assert.deepEqual(typed, { value: 1, points: null, grade: 1 }, "the shape of a grade result is unchanged");
    await call("delete_column", { columnId: participation.id, results: 1, notes: 0 });
    await call("delete_column", { columnId: homework.id, results: 0, notes: 0 });
    await call("delete_column", { columnId: exam.id, results: 2, notes: 0 });
  });

  test("delete an empty column; wrong counts are refused and nothing goes", async () => {
    const empty = await call("create_column", { courseId: course.id, kind: "homework", name: "Empty", date: "2026-10-12" });
    const gone = await call("delete_column", { columnId: empty.id, results: 0, notes: 0 });
    assert.deepEqual([gone.deleted, gone.results, gone.notes], [empty.id, 0, 0]);
    assert.ok(!exists(empty.id));

    const held = await call("create_column", { courseId: course.id, kind: "homework", name: "Held", date: "2026-10-12", maxPoints: 10 });
    await call("set_results", { columnId: held.id, results: [{ username: "anna", points: 5, note: "Late" }, { username: "ben", points: 9 }] });
    const wrong = await refusal(call("delete_column", { columnId: held.id, results: 1, notes: 1 }));
    assert.equal(wrong.status, 409);
    assert.match(wrong.message, /2 result/, "names the actual counts");
    assert.ok(exists(held.id));
    assert.equal(entries(held.id), 2, "the results remain");
    assert.equal((await refusal(call("delete_column", { columnId: held.id, results: 2, notes: 1 }, otherTeacher))).status, 404);
    assert.equal((await call("delete_column", { columnId: held.id, results: 2, notes: 1 })).results, 2);
    assert.ok(!exists(held.id));
  });

  test("delete a project with its two mark columns, their results and notes counted", async () => {
    const project = await call("create_column", { courseId: course.id, kind: "project", name: "Webshop II", date: "2026-11-01" });
    const marks = [];
    for (const name of ["Sprint 1", "Sprint 2"]) {
      marks.push(await call("create_column", { courseId: course.id, kind: "projectmark", name, date: "2026-11-02", projectId: project.id }));
    }
    await call("set_results", { columnId: project.id, results: [{ username: "anna", grade: 2 }] });
    await call("set_results", { columnId: marks[0].id, results: [{ username: "anna", mark: "+", note: "Good" }, { username: "ben", mark: "-" }] });
    await call("set_results", { columnId: marks[1].id, results: [{ username: "anna", mark: "+" }] });
    assert.equal((await refusal(call("delete_column", { columnId: project.id, results: 1, notes: 0 }))).status, 409, "the project's own counts are not enough");
    assert.ok(exists(project.id) && exists(marks[0].id));
    const gone = await call("delete_column", { columnId: project.id, results: 4, notes: 1 });
    assert.deepEqual([gone.results, gone.notes, gone.columns], [4, 1, 2]);
    for (const column of [project, ...marks]) assert.ok(!exists(column.id), `${column.name} is gone`);
  });

  test("refuse an offline test's column; the browser's delete still needs no counts", async () => {
    const offline = await call("create_test", { courseId: course.id, name: "Paper", kind: "offline", durationMinutes: 50, gradebookKind: "test" });
    const column = getTest(db, offline.id).column;
    assert.equal((await refusal(call("delete_column", { columnId: column, results: 0, notes: 0 }))).status, 409);
    assert.ok(exists(column));
    const plain = await call("create_column", { courseId: course.id, kind: "shorttest", date: "2026-10-20" });
    await call("set_results", { columnId: plain.id, results: [{ username: "anna", percent: 50 }] });
    assert.equal(deleteColumn(db, plain.id).results, 1, "the route's call deletes without counts");
    assert.ok(!exists(plain.id));
  });

  test("a column's weight: set, given on creation, refused out of range and on a project's marks", async () => {
    const homework = await call("create_column", { courseId: course.id, kind: "homework", name: "HÜ 3", date: "2026-10-14" });
    assert.equal(homework.weight, 100, "100 % if omitted");
    assert.equal((await call("update_column", { columnId: homework.id, weight: 90 })).weight, 90);
    const listed = (await call("get_gradebook", { courseId: course.id, semester: "ws" })).columns.find((column) => column.id === homework.id);
    assert.equal(listed.weight, 90, "the gradebook lists the weight the sheet shows");
    assert.equal((await call("create_column", { courseId: course.id, kind: "shorttest", date: "2026-10-14", weight: 50 })).weight, 50);

    const tooMuch = await refusal(call("update_column", { columnId: homework.id, weight: 300 }));
    assert.equal(tooMuch.status, 400);
    assert.match(tooMuch.message, /weight/i, "names the weight");
    assert.equal((await refusal(call("update_column", { columnId: homework.id, weight: 92.5 }))).status, 400);
    assert.equal(db.prepare("SELECT weight FROM assessment WHERE id = ?").get(homework.id).weight, 90, "the column keeps its weight");

    const project = await call("create_column", { courseId: course.id, kind: "project", name: "Weighted", date: "2026-10-15" });
    const marks = await call("create_column", { courseId: course.id, kind: "projectmark", date: "2026-10-15", projectId: project.id });
    assert.equal((await refusal(call("update_column", { columnId: marks.id, weight: 50 }))).status, 400, "a project's marks count nowhere");
  });

  test("a paper test's column takes a weight but no maximum; an online test's column only a weight", async () => {
    const offline = await call("create_test", { courseId: course.id, name: "On paper", kind: "offline", durationMinutes: 50, gradebookKind: "test" });
    // On paper as with questions from the pool: its column is computed from the correction table.
    db.prepare("UPDATE test SET paper = 1 WHERE id = ?").run(offline.id);
    const paper = getTest(db, offline.id).column;
    assert.equal((await call("update_column", { columnId: paper, weight: 80 })).weight, 80);
    assert.equal((await refusal(call("update_column", { columnId: paper, maxPoints: 20 }))).status, 409, "its maximum is still the correction table's");

    const at = "2026-10-20T08:00:00.000Z";
    const testId = Number(db.prepare("INSERT INTO test (course_id, name, created_at, updated_at) VALUES (?, 'HTTP caching', ?, ?)").run(course.id, at, at).lastInsertRowid);
    db.prepare("INSERT INTO sitting (test_id, opens_at, closes_at, duration_s, makeup, created_at) VALUES (?, ?, ?, 3000, 0, ?)").run(testId, at, "2026-10-20T09:00:00.000Z", at);
    const set = await call("update_column", { columnId: `test-${testId}`, weight: 50 });
    assert.deepEqual([set.id, set.weight], [`test-${testId}`, 50]);
    assert.equal((await call("get_gradebook", { courseId: course.id, semester: "ws" })).columns.find((column) => column.id === `test-${testId}`).weight, 50);
    assert.equal((await refusal(call("update_column", { columnId: `test-${testId}`, name: "Renamed" }))).status, 409, "renaming follows the test");
    assert.equal((await refusal(call("update_column", { columnId: `test-${testId}`, name: "Renamed", weight: 60 }))).status, 409, "and refuses the weight with it");
    assert.equal(db.prepare("SELECT weight, name FROM test WHERE id = ?").get(testId).weight, 50);
    assert.equal((await refusal(call("update_column", { columnId: `test-${offline.id}`, weight: 50 }))).status, 409, "an offline test's weight is its column's");
    assert.equal((await refusal(call("update_column", { columnId: `test-${testId}`, weight: 50 }, otherTeacher))).status, 404, "a class the teacher is not entered in");
  });
});

describe("the school year tools", () => {
  let dir;
  let db;
  let call;
  let year;
  let klass;
  let course;
  const people = [
    { username: "anna", firstName: "Anna", lastName: "Berger", roles: { "4ahif": true, "5ahif": true } },
    { username: "ben", firstName: "Ben", lastName: "Huber", roles: { "4ahif": true, "5ahif": true } },
    { username: "cara", firstName: "Cara", lastName: "Moser", roles: { "4ahif": true } },
    { username: "tdent", firstName: "Teacher", lastName: "Dent", roles: { teacher: true } },
    { username: "tother", firstName: "Teacher", lastName: "Other", roles: { teacher: true } },
  ];

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-years-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    year = createYear(db, { name: "2025/26", startsOn: "2025-09-08", summerStartsOn: "2026-02-09", endsOn: "2026-07-03" });
    klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }, { username: "ben" }] });
    course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db, { directory: () => ({ people, state: "ready" }) }));
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test("read years, classes, a class and a course; a class the teacher is not entered in is not found", async () => {
    const { years } = await call("list_years");
    assert.deepEqual(years.map((entry) => entry.name), ["2025/26"]);
    assert.deepEqual((await call("list_classes", { yearId: year.id })).classes.map((entry) => entry.name), ["4ahif"]);
    const read = await call("get_class", { classId: klass.id });
    assert.deepEqual(read.roster.map((entry) => entry.username).sort(), ["anna", "ben"]);
    assert.deepEqual(read.teachers.map((entry) => entry.username), ["tdent"]);
    const got = await call("get_course", { courseId: course.id });
    assert.deepEqual([got.subject, got.scale.length, typeof got.winterShare], ["WMC", 5, "number"]);
    assert.equal((await refusal(call("get_class", { classId: klass.id }, otherTeacher))).status, 404);
    const listed = JSON.stringify(await call("search_directory", { className: "4AHIF" }));
    assert.ok(["anna", "ben", "cara"].every((username) => listed.includes(username)) && !listed.includes("tdent"), "the class's students, no teacher");
  });

  test("a course's lessons are read once each with their teachers and clock times, and replaced as a whole, all or nothing", async () => {
    const periods = [
      { n: 1, start: "08:00", end: "08:50" },
      { n: 2, start: "08:55", end: "09:45" },
      { n: 5, start: "11:50", end: "12:40" },
    ];
    const timed = caller(examTools(db, { periods, directory: () => ({ people, state: "ready" }) }));
    enterTeacher(db, klass.id, "tother");
    const tdent = { username: "tdent", name: "Dent Teacher" };
    const tother = { username: "tother", name: "Other Teacher" };
    try {
      await timed("update_course", { courseId: course.id, lessons: [{ weekday: 2, period: 5 }, { weekday: 1, period: 2 }] }, otherTeacher);
      // Without teachers Monday 2 keeps its teacher, Tuesday 1 is new and the caller's; Tuesday 5 is left out and goes.
      const changed = await timed("update_course", { courseId: course.id, lessons: [{ weekday: 1, period: 2 }, { weekday: 2, period: 1, label: "POSE" }, { weekday: 1, period: 1, teachers: ["tother", "TDent"] }] });
      assert.deepEqual(changed.lessons, [
        { weekday: 1, period: 1, start: "08:00", end: "08:50", label: null, title: "WMC", teachers: [tdent, tother], mine: true },
        { weekday: 1, period: 2, start: "08:55", end: "09:45", label: null, title: "WMC", teachers: [tother], mine: false },
        { weekday: 2, period: 1, start: "08:00", end: "08:50", label: "POSE", title: "POSE", teachers: [tdent], mine: true },
      ]);
      assert.deepEqual(changed.classTeachers.map((teacher) => teacher.username).sort(), ["tdent", "tother"]);
      const read = async () => (await timed("get_course", { courseId: course.id })).lessons;
      assert.deepEqual(await read(), changed.lessons);

      // An admin not entered in the class: lessons for its teachers, a new one without teachers refused.
      const forColleagues = await timed("update_course", { courseId: course.id, lessons: [...changed.lessons.map(({ weekday, period, label }) => ({ weekday, period, label })), { weekday: 5, period: 5, teachers: ["tother"] }] }, admin);
      assert.deepEqual(forColleagues.lessons.map((lesson) => [lesson.weekday, lesson.period, lesson.teachers.map((teacher) => teacher.username).join("+"), lesson.mine]), [
        [1, 1, "tdent+tother", false],
        [1, 2, "tother", false],
        [2, 1, "tdent", false],
        [5, 5, "tother", false],
      ]);
      const before = await read();
      const outside = await refusal(timed("update_course", { courseId: course.id, lessons: [{ weekday: 3, period: 5 }] }, admin));
      assert.equal(outside.status, 400);
      assert.match(outside.message, /3.*5/);
      assert.equal((await refusal(timed("update_course", { courseId: course.id, lessons: [{ weekday: 3, period: 5, teachers: ["tadmin"] }] }, admin))).status, 400, "not for themselves");
      assert.equal((await refusal(timed("update_course", { courseId: course.id, lessons: [{ weekday: 3, period: 5, teachers: ["nobody"] }] }))).status, 400, "a teacher outside the class");
      const refused = await refusal(timed("update_course", { courseId: course.id, winterShare: 10, lessons: [{ weekday: 1, period: 40 }] }));
      assert.equal(refused.status, 400);
      assert.match(refused.message, /40/);
      await timed("update_course", { courseId: course.id, language: "en" });
      assert.deepEqual(await read(), before, "a refused list and a call without one change nothing");
      assert.notEqual((await timed("get_course", { courseId: course.id })).winterShare, 10);

      assert.deepEqual((await call("get_course", { courseId: course.id })).lessons, [], "without periods there are none");
      assert.equal((await refusal(call("update_course", { courseId: course.id, lessons: [{ weekday: 1, period: 2 }] }))).status, 400);
      await timed("update_course", { courseId: course.id, lessons: [] });
      assert.deepEqual(await read(), [], "an empty list removes every lesson, whoever taught it");
    } finally {
      db.prepare("DELETE FROM course_lesson_teacher").run();
      db.prepare("DELETE FROM course_lesson").run();
      db.prepare("DELETE FROM class_teacher WHERE username = 'tother'").run();
    }
  });

  test("a teacher who is no admin is refused a class tool with 403, and no class exists", async () => {
    const refused = await refusal(call("create_class", { yearId: year.id, name: "4BHIF" }));
    assert.equal(refused.status, 403);
    assert.deepEqual(listClasses(db, year.id).map((entry) => entry.name), ["4ahif"]);
  });

  test("change a roster all or nothing, naming the unknown username", async () => {
    const refused = await refusal(call("update_roster", { classId: klass.id, add: ["cara", "nobody"] }));
    assert.equal(refused.status, 400);
    assert.deepEqual(refused.problems.map((problem) => problem.field), ["add[1]"]);
    assert.match(refused.message, /nobody/);
    assert.deepEqual(getClass(db, klass.id).roster.map((entry) => entry.username).sort(), ["anna", "ben"], "cara is not added");
    const notOn = await refusal(call("update_roster", { classId: klass.id, add: ["cara"], remove: ["nobody"] }));
    assert.equal(notOn.status, 404);
    assert.ok(!getClass(db, klass.id).roster.some((entry) => entry.username === "cara"), "nothing of a refused change is kept");
    const changed = await call("update_roster", { classId: klass.id, add: ["cara"] });
    assert.deepEqual(changed.roster.map((entry) => entry.username).sort(), ["anna", "ben", "cara"]);
  });

  test("create, change and delete a course; a course with a test is not deleted", async () => {
    const created = await call("create_course", { classId: klass.id, subject: "NVS", language: "de" });
    assert.deepEqual(created.subject, "NVS");
    assert.equal((await call("update_course", { courseId: created.id, winterShare: 50 })).winterShare, 50);
    assert.deepEqual((await call("delete_course", { courseId: created.id })).deleted, created.id);
    const imported = await call("import_questions", { text: questionFile(question("Kurs")), fileName: "k.md" });
    assert.equal(imported.questions, 1);
    await call("create_test", { courseId: course.id, name: "Held", questionIds: listQuestions(db).map((entry) => entry.id) });
    const refused = await refusal(call("delete_course", { courseId: course.id }));
    assert.equal(refused.status, 409);
    assert.ok(getClass(db, klass.id).courses.some((entry) => entry.id === course.id), "the course stays");
  });

  test("the year change: an admin creates the next class with its courses and their scales, then closes the old year", async () => {
    await call("set_grade_scale", { courseId: course.id, thresholds: { 1: 87, 2: 74, 3: 62, 4: 50 } });
    const next = await call("create_year", { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    assert.ok(listYears(db).some((entry) => entry.name === "2026/27"), "the new year is there");
    await call("set_current_year", { yearId: next.id });
    const proposal = await call("propose_next_classes", { yearId: next.id }, admin);
    assert.ok(JSON.stringify(proposal).includes("5ahif"), "4AHIF moves up to 5AHIF");
    const created = await call("create_next_class", { yearId: next.id, from: klass.id, students: ["anna", "ben"], teachers: ["tdent"], courses: [course.id] }, admin);
    const made = getClass(db, created.id);
    assert.deepEqual(made.roster.map((entry) => entry.username).sort(), ["anna", "ben"]);
    const [copy] = made.courses;
    assert.deepEqual((await call("get_course", { courseId: copy.id })).scale.map((row) => row.minPercent), [87, 74, 62, 50, 0], "the copy keeps the scale");

    assert.equal((await refusal(call("close_year", { yearId: year.id }))).status, 403, "a teacher may not close a year");
    assert.equal(listYears(db).find((entry) => entry.id === year.id).closed, false);
    assert.equal((await call("close_year", { yearId: year.id }, admin)).closed, true);
    const late = await refusal(call("create_course", { classId: klass.id, subject: "DBI" }, admin));
    assert.equal(late.status, 409);
    assert.match(late.message, /school year is closed/);
  });
});

describe("the calendar tools (school-calendar)", () => {
  let dir;
  let db;
  let call;
  let year;
  let klass;
  let course;
  const periods = Array.from({ length: 8 }, (_, index) => ({ n: index + 1, start: `${String(8 + index).padStart(2, "0")}:00`, end: `${String(8 + index).padStart(2, "0")}:50` }));
  const people = [{ username: "tdent", firstName: "Teacher", lastName: "Dent", roles: { teacher: true } }];

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-calendar-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    setCurrentYear(db, year.id);
    klass = createClass(db, year.id, { name: "4bhif", students: [] });
    course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db, { periods, directory: () => ({ people, state: "ready" }) }));
    await call("fill_holidays", { yearId: year.id, region: "upper-austria" }, admin);
    await call("update_course", { courseId: course.id, lessons: [{ weekday: 1, period: 2 }] });
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const classEntries = async () => (await call("get_calendar", { classId: klass.id })).entries.filter((entry) => entry.level === "class");

  test("the next lesson after the holidays: the lessons between, cancelled by the Christmas break, and the break as the school's", async () => {
    const answer = await call("get_calendar", { courseId: course.id, from: "2026-12-21", to: "2027-01-15" });
    assert.deepEqual(
      answer.lessons.map((lesson) => [lesson.date, lesson.period, lesson.start, lesson.cancelled, lesson.cancelledBy?.code ?? null]),
      [
        ["2026-12-21", 2, "09:00", false, null],
        ["2026-12-28", 2, "09:00", true, "christmas-break"],
        ["2027-01-04", 2, "09:00", true, "christmas-break"],
        ["2027-01-11", 2, "09:00", false, null],
      ]
    );
    assert.equal(answer.lessons[1].cancelledBy.name, "Christmas holidays", "named in the caller's language");
    const christmas = answer.entries.find((entry) => entry.code === "christmas-break");
    assert.deepEqual([christmas.level, christmas.fromDate, christmas.toDate, christmas.kind], ["school", "2026-12-24", "2027-01-06", "vacation"]);
    assert.deepEqual(answer.region, { code: "upper-austria", name: "Upper Austria" });
  });

  test("marking a class's week, and marking it twice, holds the entry once", async () => {
    const input = { classId: klass.id, from: "2027-03-01", to: "2027-03-05", off: true, label: "Ski course" };
    const first = await call("set_time_off", input);
    const ski = (entries) => entries.filter((entry) => entry.label === "Ski course");
    assert.deepEqual(
      ski(first.entries).map((entry) => [entry.level, entry.fromDate, entry.toDate, entry.kind, entry.name]),
      [["class", "2027-03-01", "2027-03-05", "free", "Ski course"]],
      "the answer lists the class's entries with it"
    );
    const again = await call("set_time_off", input);
    assert.deepEqual(again.entries, first.entries, "the same call again changes nothing");
    assert.equal(ski(await classEntries()).length, 1);
  });

  test("a teacher who is no admin is refused the school's level, and the calendar is unchanged", async () => {
    const before = (await call("get_calendar", { yearId: year.id })).entries;
    const refused = await refusal(call("set_time_off", { yearId: year.id, from: "2027-03-10", off: true }));
    assert.equal(refused.status, 403);
    assert.deepEqual((await call("get_calendar", { yearId: year.id })).entries, before);
    assert.equal((await refusal(call("fill_holidays", { yearId: year.id, region: "vienna" }))).status, 403, "filling in is an admin's");
  });

  test("an admin marks a school day as school holidays; school holidays on a class are refused", async () => {
    const answer = await call("set_time_off", { yearId: year.id, from: "2027-05-07", off: true, kind: "vacation", label: "Schulautonomer Tag" }, admin);
    const day = answer.entries.find((entry) => entry.fromDate === "2027-05-07");
    assert.deepEqual([answer.level, day.kind, day.name], ["school", "vacation", "Schulautonomer Tag"]);
    const before = await classEntries();
    const refused = await refusal(call("set_time_off", { classId: klass.id, from: "2027-03-08", off: true, kind: "vacation" }));
    assert.equal(refused.status, 400);
    assert.match(refused.message, /school's level only/);
    assert.deepEqual(await classEntries(), before);
  });

  test("periods across two days are refused, saying that periods need a single date", async () => {
    const before = await classEntries();
    const refused = await refusal(call("set_time_off", { classId: klass.id, from: "2027-01-12", to: "2027-01-13", fromPeriod: 5, toPeriod: 8, off: true }));
    assert.equal(refused.status, 400);
    assert.match(refused.message, /single date/);
    assert.deepEqual(await classEntries(), before);
  });

  test("an admin fills in the holidays of 2027/28 with Upper Austria: the federal state and the holidays are read back", async () => {
    const next = createYear(db, { name: "2027/28", startsOn: "2027-09-06", summerStartsOn: "2028-02-14", endsOn: "2028-07-07" });
    await call("fill_holidays", { yearId: next.id, region: "upper-austria" }, admin);
    const answer = await call("get_calendar", { yearId: next.id });
    assert.equal(answer.year.region, "upper-austria");
    const byCode = Object.fromEntries(answer.entries.map((entry) => [entry.code, [entry.fromDate, entry.toDate, entry.kind]]));
    assert.deepEqual(byCode["semester-break"], ["2028-02-21", "2028-02-26", "vacation"]);
    assert.deepEqual(byCode["national-day"], ["2027-10-26", "2027-10-26", "holiday"]);
    assert.deepEqual(byCode["patron-saint"], ["2028-05-04", "2028-05-04", "vacation"]);
    assert.equal(answer.lessons, undefined, "the school's level lists no lessons");
  });

  test("events (calendar-events): marked on a class, read from a course with the school's grade deadline, the same call twice changes nothing", async () => {
    const input = { classId: klass.id, from: "2027-05-03", to: "2027-05-07", kind: "matura-written", on: true };
    const first = await call("set_event", input);
    assert.deepEqual(first, { level: "class", events: [{ level: "class", fromDate: "2027-05-03", toDate: "2027-05-07", kind: "matura-written", name: "Matura written" }] });
    assert.deepEqual(await call("set_event", input), first, "the same call again changes nothing");
    await call("set_event", { yearId: year.id, from: "2027-06-25", kind: "grade-deadline", on: true, label: "Notenschluss" }, admin);
    const read = await call("get_calendar", { courseId: course.id, from: "2027-05-03", to: "2027-05-03" });
    assert.deepEqual(
      read.events.map((event) => [event.level, event.fromDate, event.toDate, event.kind, event.name]),
      [
        ["class", "2027-05-03", "2027-05-07", "matura-written", "Matura written"],
        ["school", "2027-06-25", "2027-06-25", "grade-deadline", "Notenschluss"],
      ]
    );
    assert.deepEqual(read.lessons.map((lesson) => lesson.cancelled), [false], "an event cancels no lesson");
    const cleared = await call("set_event", { classId: klass.id, from: "2027-05-05", kind: "matura-written", on: false });
    assert.deepEqual(cleared.events.map((event) => [event.fromDate, event.toDate]), [["2027-05-03", "2027-05-04"], ["2027-05-06", "2027-05-07"]]);
  });

  test("events: the school's level is an admin's, a grade deadline over two days and an outside class are refused, nothing changes", async () => {
    const school = async () => (await call("get_calendar", { yearId: year.id })).events;
    const before = await school();
    const teacherRefused = await refusal(call("set_event", { yearId: year.id, from: "2027-06-18", kind: "grade-deadline", on: true }));
    assert.equal(teacherRefused.status, 403);
    assert.deepEqual(await school(), before);
    const range = await refusal(call("set_event", { yearId: year.id, from: "2027-06-24", to: "2027-06-25", kind: "grade-deadline", on: true }, admin));
    assert.equal(range.status, 400);
    assert.match(range.message, /single day/);
    assert.deepEqual(await school(), before);
    assert.equal((await refusal(call("set_event", { classId: klass.id, from: "2027-04-20", kind: "other", on: true }, otherTeacher))).status, 404, "a class the teacher does not see");
    assert.equal((await refusal(call("set_time_off", { classId: klass.id, from: "2027-04-20", off: true }, otherTeacher))).status, 404, "time off alike");
    assert.equal((await refusal(call("set_time_off", { yearId: year.id, from: "2027-04-20", off: true }, otherTeacher))).status, 403, "time off on the school's level alike");
  });
});

describe("the pool tools", () => {
  let dir;
  let db;
  let call;
  let course;
  let foreign;

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-pool-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }, { username: "ben" }] });
    course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    foreign = createCourse(db, createClass(db, year.id, { name: "4chif", students: [{ username: "cara" }] }).id, { subject: "WMC", language: "en" });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db));
    await call("import_questions", { text: questionFile(question("Eins"), question("Zwei"), question("Drei")), fileName: "pool.md" });
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const ids = () => listQuestions(db, { includeRetired: true }).map((entry) => entry.id);

  test("list questions with their state and filters, and the imports", async () => {
    const listed = await call("list_questions");
    assert.deepEqual(listed.map((entry) => [entry.title, entry.type, entry.reviewed, entry.retired]), [
      ["Eins", "multichoiceset", false, false],
      ["Zwei", "multichoiceset", false, false],
      ["Drei", "multichoiceset", false, false],
    ]);
    assert.deepEqual((await call("list_questions", { query: "Zwei" })).map((entry) => entry.title), ["Zwei"]);
    assert.deepEqual((await call("list_questions", { type: "truefalse" })), []);
    assert.equal((await call("list_imports"))[0].questions, 3);
  });

  test("set the state of questions all or nothing", async () => {
    const [one, two] = ids();
    assert.equal((await refusal(call("set_question_state", { questionIds: [one, 99999], reviewed: true }))).status, 404);
    assert.equal((await call("list_questions", { unreviewed: true })).length, 3, "nothing of a refused batch is kept");
    assert.deepEqual(await call("set_question_state", { questionIds: [one, two], reviewed: true }), { questions: 2 });
    assert.deepEqual((await call("list_questions", { unreviewed: true })).map((entry) => entry.title), ["Drei"]);
    await call("set_question_state", { questionIds: [two], retired: true });
    assert.deepEqual((await call("list_questions")).map((entry) => entry.title), ["Eins", "Drei"]);
    assert.ok((await call("list_questions", { retired: true })).some((entry) => entry.title === "Zwei" && entry.retired));
    await call("set_question_state", { questionIds: [two], retired: false });
  });

  test("read a question and save it back: unchanged it is the same question, a change reaches a test not yet begun, a stale version is refused", async () => {
    const [questionId] = ids();
    const read = await call("get_question", { questionId });
    assert.equal(read.type, "multichoiceset");
    assert.deepEqual(read.answers.map((answer) => answer.correct), [true, true, false, false]);
    assert.match(read.textDe, /idempotent/);

    const pending = await call("create_test", { courseId: course.id, name: "Pending", questionIds: [questionId] });
    const { id: _id, version, reviewed, pendingTests, usage, ...fields } = read;
    const same = await call("update_question", { questionId, version, ...fields });
    const strip = ({ version: _v, reviewed: _r, pendingTests: _p, usage: _u, ...rest }) => rest;
    assert.deepEqual(strip(same), strip(read), "a round trip changes nothing but the version");
    assert.equal(same.version, version + 1);
    assert.equal(same.reviewed, true, "a save is a review");
    assert.deepEqual(same.pendingTests.map((test) => test.name), ["Pending"]);

    const changed = await call("update_question", { questionId, version: same.version, nameDe: "Eins (neu)", answers: [...same.answers.slice(0, 3), { textDe: "<p>DELETE</p>", textEn: "<p>DELETE</p>", correct: true }] });
    assert.equal(changed.nameDe, "Eins (neu)");
    assert.equal(changed.textDe, read.textDe, "a field left out keeps its value");
    assert.equal(getTest(db, pending.id).questions[0].answers[3].textDe, "<p>DELETE</p>", "the test not yet begun follows");

    const stale = await refusal(call("update_question", { questionId, version, nameDe: "Zu spät" }));
    assert.equal(stale.status, 409);
    assert.equal((await call("get_question", { questionId })).nameDe, "Eins (neu)");
    const invalid = await refusal(call("update_question", { questionId, version: changed.version, textEn: "" }));
    assert.ok([400, 422].includes(invalid.status), `an invalid question is refused (${invalid.status})`);
    assert.match(invalid.message + JSON.stringify(invalid.problems ?? []), /textEn/, "naming the field");
    assert.equal((await call("get_question", { questionId })).version, changed.version, "and unchanged");
    await call("delete_test", { testId: pending.id });
  });

  test("read a test through as text; copy it into a course the teacher sees, not into another's", async () => {
    const made = await call("create_test", { courseId: course.id, name: "HTTP", questionIds: ids() });
    const { text } = await call("preview_test", { testId: made.id });
    assert.match(text, /^# HTTP/);
    assert.match(text, /- \[x\] GET/);
    assert.match(text, /- \[ \] POST/);
    const copy = await call("copy_test", { testId: made.id, courseId: course.id, name: "HTTP (B)" });
    assert.equal(copy.name, "HTTP (B)");
    assert.equal((await refusal(call("copy_test", { testId: made.id, courseId: foreign.id, name: "HTTP" }))).status, 404);
    assert.equal(listTests(db, { courseId: foreign.id }).groups[0]?.tests.length ?? 0, 0, "nothing in the other course");
  });

  test("a written test keeps its questions, is discarded only with the right count, and its sitting is set again only by an admin", async () => {
    const online = await call("create_test", { courseId: course.id, name: "Written", questionIds: ids() });
    const sitting = await call("create_sitting", { testId: online.id, opensAt: inMinutes(-1), closesAt: inMinutes(30), durationMinutes: 10 });
    const { attemptId } = startAttempt(db, "anna", online.id);
    submitAttempt(db, db.prepare("SELECT * FROM attempt WHERE id = ?").get(attemptId));
    assert.equal((await refusal(call("update_test", { testId: online.id, questionIds: ids().slice(0, 1) }))).status, 409);
    assert.equal((await call("update_test", { testId: online.id, name: "Written (renamed)" })).name, "Written (renamed)", "its name still changes");

    await call("end_sitting", { sittingId: sitting.id });
    const reschedule = { sittingId: sitting.id, opensAt: inMinutes(60), closesAt: inMinutes(90), attempts: 1 };
    assert.equal((await refusal(call("reschedule_sitting", reschedule))).status, 403);
    assert.equal(getTest(db, online.id).attempts.submitted, 1, "the attempt stays");

    const wrong = await refusal(call("discard_test", { testId: online.id, attempts: 3 }));
    assert.equal(wrong.status, 409);
    assert.equal(getTest(db, online.id).attempts.submitted, 1, "nothing is discarded");
    const heard = [];
    const stop = listen(sitting.id, (event) => heard.push(event.type));
    try {
      await call("discard_test", { testId: online.id, attempts: 1 });
    } finally {
      stop();
    }
    assert.ok(heard.includes("discarded"), "the live view heard the discard");
    assert.equal(getTest(db, online.id).attempts.submitted, 0);
  });

  test("take over a pool correction into a written test, counting the earlier version as correct, and change it back", async () => {
    const online = await call("create_test", { courseId: course.id, name: "Corrected", questionIds: ids() });
    await call("create_sitting", { testId: online.id, opensAt: inMinutes(-1), closesAt: inMinutes(30), durationMinutes: 10 });
    const { attemptId } = startAttempt(db, "anna", online.id);
    submitAttempt(db, db.prepare("SELECT * FROM attempt WHERE id = ?").get(attemptId));
    const attempt = () => ({ ...db.prepare("SELECT score, question_count FROM attempt WHERE id = ?").get(attemptId) });
    assert.equal(attempt().score, 0, "Anna left everything blank");
    const before = await call("get_test", { testId: online.id });
    assert.deepEqual(before.questions.map((q) => [q.changedInPool, q.versions.length, q.attempts]), before.questions.map(() => [false, 0, 1]));

    const [questionId] = ids();
    const read = await call("get_question", { questionId });
    await call("update_question", { questionId, version: read.version, answers: read.answers.map((answer) => ({ ...answer, correct: true })) });
    const marked = (await call("get_test", { testId: online.id })).questions.find((q) => q.questionId === questionId);
    assert.deepEqual([marked.changedInPool, marked.poolMatches], [true, true]);

    const args = { testId: online.id, testQuestionId: marked.id, treatment: "credited", earlierWeight: 2 };
    assert.equal((await refusal(call("correct_test_question", args, otherTeacher))).status, 404, "a teacher of another class");
    const after = await call("correct_test_question", args);
    const place = after.questions.find((q) => q.questionId === questionId);
    assert.deepEqual(place.versions.map((v) => [v.id, v.treatment, v.weight, v.attempts]), [[marked.id, "credited", 2, 1]]);
    assert.deepEqual(attempt(), { score: 2, question_count: 2 + before.questions.length - 1 }, "the first sitting is graded again");
    assert.equal((await refusal(call("correct_test_question", { ...args, testQuestionId: place.id }))).status, 409, "nothing left to take over");

    await call("set_question_version", { testId: online.id, testQuestionId: marked.id, treatment: "graded" });
    assert.equal(attempt().score, 0, "graded by its own answers again");
    assert.equal((await refusal(call("set_question_version", { testId: online.id, testQuestionId: place.id, weight: 3 }))).status, 409, "the current version is no earlier one");
  });

  test("delete a sitting and a test; undo an import is refused while a question is in a test", async () => {
    const made = await call("create_test", { courseId: course.id, name: "Gone", questionIds: ids() });
    const sitting = await call("create_sitting", { testId: made.id, opensAt: inMinutes(60), closesAt: inMinutes(90), durationMinutes: 10 });
    assert.equal((await call("update_sitting", { sittingId: sitting.id, durationMinutes: 20 })).durationS, 1200);
    await call("delete_sitting", { sittingId: sitting.id });
    assert.equal(getTest(db, made.id).sittings.length, 0);
    await call("delete_test", { testId: made.id });
    assert.equal((await refusal(call("get_test", { testId: made.id }))).status, 404);
    const [record] = listImports(db);
    assert.equal((await refusal(call("undo_import", { importId: record.id }))).status, 409);
  });

  test("create, rename and delete a category", async () => {
    const created = await call("manage_category", { action: "create", nameDe: "Sicherheit", nameEn: "Security" });
    const found = JSON.stringify(created);
    assert.match(found, /Sicherheit/);
    const category = listCategoriesNamed(db, "Sicherheit");
    await call("manage_category", { action: "rename", categoryId: category, nameDe: "Security DE", nameEn: "Security" });
    assert.match(JSON.stringify(await call("list_categories")), /Security DE/);
    await call("manage_category", { action: "delete", categoryId: category });
    assert.doesNotMatch(JSON.stringify(await call("list_categories")), /Security DE/);
  });
});

/** The id of the category whose German name is `name`. */
function listCategoriesNamed(db, name) {
  return db.prepare("SELECT id FROM question_category WHERE name_de = ?").get(name).id;
}

describe("the project tools", () => {
  let dir;
  let corpus;
  let db;
  let call;
  let course;
  let parallel;
  let unweighted;
  let foreign;
  let project;

  before(async () => {
    corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-projects-corpus-"));
    const write = (relative, text) => {
      fs.mkdirSync(path.dirname(path.join(corpus, relative)), { recursive: true });
      fs.writeFileSync(path.join(corpus, relative), text);
    };
    write("POS/Projekt-01.md", "@@@ teacher\n# Projekt 1 - %%var CLASS%% - %%var DATE%%\n%%var REPO_LINK%%\n");
    write("POS/Projekt-02.md", "@@@ teacher\n# Projekt 2\nKey: %%var API_KEY%%\n");
    write("POS/Projekt-03.md", "@@@ teacher\n# Projekt 3\n");
    write("POS/Open.md", "# Open to everyone\n");
    const log = console.log;
    console.log = () => {};
    try {
      await scanFiles("md/", corpus);
    } finally {
      console.log = log;
    }
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-projects-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
    const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "max.muster" }, { username: "eva.beispiel" }, { username: "jan.probe" }] });
    course = createCourse(db, klass.id, { subject: "POS", language: "de", weights });
    unweighted = createCourse(db, klass.id, { subject: "WMC", language: "de" });
    const other = createClass(db, year.id, { name: "4bhif", students: [{ username: "anna" }] });
    parallel = createCourse(db, other.id, { subject: "POS", language: "de", weights });
    const elsewhere = createClass(db, year.id, { name: "4chif", students: [{ username: "cara" }] });
    foreign = createCourse(db, elsewhere.id, { subject: "POS", language: "de", weights });
    enterTeacher(db, klass.id, "tdent");
    enterTeacher(db, other.id, "tdent");
    enterTeacher(db, elsewhere.id, "tother");
    call = caller(examTools(db));
    project = (await call("create_column", { courseId: course.id, kind: "project", name: "Webshop", date: "2027-01-20" })).id;
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(corpus, { recursive: true, force: true });
  });

  const handouts = () => db.prepare("SELECT position, path FROM project_handout WHERE assessment_id = ? ORDER BY position").all(project).map((row) => ({ ...row }));

  test("set the handouts all or nothing, warning of a file the class can read", async () => {
    const set = await call("set_project_handouts", { projectId: project, paths: ["POS/Projekt-01.md", "POS/Projekt-02.md", "POS/Open.md"] });
    assert.deepEqual(set.handouts.map((handout) => handout.group), [1, 2, 3]);
    assert.deepEqual(set.classReadable, ["POS/Open.md"]);
    assert.equal(set.moved, 0);
    const before = handouts();
    const missing = await refusal(call("set_project_handouts", { projectId: project, paths: ["POS/Projekt-01.md", "POS/Nothing.md"] }));
    assert.equal(missing.status, 400);
    assert.match(missing.message, /POS\/Nothing\.md/);
    assert.deepEqual(handouts(), before, "the handouts stay as they were");
  });

  test("read a project: handouts, variables with the module's three, groups by username; a column of another kind is 409, another teacher's class 404", async () => {
    const read = await call("get_project", { projectId: project });
    assert.equal(read.state, "notStarted");
    assert.deepEqual(read.variables.map((variable) => [variable.name, variable.auto, variable.missing]), [
      ["CLASS", true, false],
      ["DATE", true, false],
      ["REPO_LINK", false, true],
      ["API_KEY", false, true],
    ]);
    assert.deepEqual(read.groups.map((group) => group.count), [3, 0, 0]);
    assert.deepEqual([...read.groups[0].usernames].sort(), ["eva.beispiel", "jan.probe", "max.muster"]);
    const homework = await call("create_column", { courseId: course.id, kind: "homework", name: "Essay", date: "2026-10-01" });
    assert.equal((await refusal(call("get_project", { projectId: homework.id }))).status, 409);
    assert.equal((await refusal(call("get_project", { projectId: project }, otherTeacher))).status, 404);
    assert.equal((await refusal(call("start_project", { projectId: project }, otherTeacher))).status, 404);
    assert.equal((await refusal(call("get_project", { projectId: project }, student))).status, 403);
    const listed = await call("list_tests", { courseId: course.id });
    assert.deepEqual(listed.groups[0].projects, [{ id: project, name: "Webshop", date: "2027-01-20", state: "notStarted", handouts: 3 }]);
  });

  test("put students into groups by a list all or nothing, or evenly", async () => {
    const set = await call("set_project_groups", { projectId: project, groups: { 2: ["max.muster", "eva.beispiel"], 3: ["jan.probe"] } });
    assert.deepEqual(set.counts, [{ group: 1, count: 0 }, { group: 2, count: 2 }, { group: 3, count: 1 }]);
    const bad = await refusal(call("set_project_groups", { projectId: project, groups: { 1: ["jan.probe"], 4: ["max.muster"], 2: ["nobody"] } }));
    assert.equal(bad.status, 400);
    assert.equal(bad.problems.length, 2, "each offending entry");
    assert.deepEqual((await call("get_project", { projectId: project })).groups.map((group) => group.count), [0, 2, 1], "no group changed");
    assert.equal((await refusal(call("set_project_groups", { projectId: project }))).status, 400, "neither a list nor distribute");
    const even = await call("set_project_groups", { projectId: project, distribute: "even" });
    assert.deepEqual(even.counts.map((group) => group.count), [1, 1, 1]);
  });

  test("set the values, refusing the module's own; start with a gap is 409 naming it; end only a running project", async () => {
    assert.equal((await refusal(call("set_project_variables", { projectId: project, values: { DATE: "2026-12-14" } }))).status, 400);
    const partial = await call("set_project_variables", { projectId: project, values: { REPO_LINK: "https://classroom.github.com/a/xyz" } });
    assert.deepEqual(partial.withoutValue, ["API_KEY"]);
    const gap = await refusal(call("start_project", { projectId: project }));
    assert.equal(gap.status, 409);
    assert.match(gap.message, /API_KEY/);
    assert.equal((await refusal(call("end_project", { projectId: project }))).status, 409, "not running");
    assert.deepEqual((await call("set_project_variables", { projectId: project, values: { API_KEY: "k-1" } })).withoutValue, []);
    assert.equal((await call("set_project_planned_start", { projectId: project, date: "2026-12-14" })).plannedStart, "2026-12-14");
    assert.equal((await call("start_project", { projectId: project })).state, "running");
    assert.equal((await refusal(call("set_project_handouts", { projectId: project, paths: [] }))).status, 409, "a running project keeps a handout");
    assert.equal((await call("end_project", { projectId: project })).state, "ended");
  });

  test("copy a project into the parallel class; a date outside its year is 400, a course without projects and another teacher's class are refused", async () => {
    const copy = await call("copy_project", { projectId: project, courseId: parallel.id, date: "2027-01-27" });
    assert.notEqual(copy.id, project);
    assert.equal(copy.state, "notStarted");
    assert.equal(copy.course.className, "4bhif");
    assert.deepEqual(copy.handouts.map((handout) => handout.path), handouts().map((handout) => handout.path));
    assert.equal((await call("get_project", { projectId: copy.id })).variables.find((variable) => variable.name === "REPO_LINK").value, "https://classroom.github.com/a/xyz");
    const count = () => db.prepare("SELECT COUNT(*) AS n FROM assessment WHERE kind = 'project'").get().n;
    const before = count();
    const early = await refusal(call("copy_project", { projectId: project, courseId: parallel.id, date: "2026-08-01" }));
    assert.equal(early.status, 400);
    assert.match(early.message, /2026-08-01/);
    assert.equal((await refusal(call("copy_project", { projectId: project, courseId: unweighted.id, date: "2027-01-27" }))).status, 400);
    assert.equal((await refusal(call("copy_project", { projectId: project, courseId: foreign.id, date: "2027-01-27" }))).status, 404);
    assert.equal(count(), before, "nothing was created");
  });
});

describe("the homework handout through the column tools", () => {
  let dir;
  let corpus;
  let db;
  let call;
  let course;

  before(async () => {
    corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-homework-corpus-"));
    const write = (relative, text) => {
      fs.mkdirSync(path.dirname(path.join(corpus, relative)), { recursive: true });
      fs.writeFileSync(path.join(corpus, relative), text);
    };
    write("WMC/HÜ 4.md", "@@@ teacher\n# HÜ 4 - %%var CLASS%%\nAusgabe %%var DATE%% - Abgabe %%var DUE_DATE%% %%var DEADLINE_TIME%%\n");
    write("WMC/Open.md", "# Open to everyone\n");
    write("WMC/(01) CDI 1 (EXE).md", "@@@ teacher\n# CDI 1\n");
    write("WMC/(03) Langtest 1 (TEST).md", "@@@ teacher\n# Langtest 1\n");
    const log = console.log;
    console.log = () => {};
    try {
      await scanFiles("md/", corpus);
    } finally {
      console.log = log;
    }
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-homework-"));
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-07", summerStartsOn: "2027-02-15", endsOn: "2027-07-02" });
    const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
    const klass = createClass(db, year.id, { name: "4ahif", students: [{ username: "anna" }] });
    course = createCourse(db, klass.id, { subject: "WMC", language: "de", weights });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db));
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(corpus, { recursive: true, force: true });
  });

  test("create_column with a handout and a visible-from date; update_column fills a value; get_gradebook reports it", async () => {
    const created = await call("create_column", { courseId: course.id, kind: "homework", name: "HÜ 4", date: "2027-01-25", handout: "WMC/HÜ 4.md", visibleFrom: "2027-07-01" });
    assert.equal(created.handout.path, "WMC/HÜ 4.md");
    assert.equal(created.handout.visibleFrom, "2027-07-01");
    assert.equal(created.handout.served, false, "not served yet");
    assert.deepEqual(
      created.handout.variables.map(({ name, auto, missing }) => [name, auto, missing]),
      [
        ["CLASS", true, false],
        ["DATE", true, false],
        ["DUE_DATE", true, false],
        ["DEADLINE_TIME", false, true],
      ]
    );
    const filled = await call("update_column", { columnId: created.id, variables: { DEADLINE_TIME: "23:59" } });
    assert.deepEqual(filled.handout.missing, []);
    const reported = (await call("get_gradebook", { courseId: course.id, semester: "ws" })).columns.find((column) => column.id === created.id);
    assert.equal(reported.handout.path, "WMC/HÜ 4.md");
    assert.equal(reported.handout.resolves, true);
    const readable = await call("update_column", { columnId: created.id, handout: "WMC/Open.md" });
    assert.equal(readable.handout.classReadable, true, "set, with the warning");
    const removed = await call("update_column", { columnId: created.id, handout: null });
    assert.equal(removed.handout.path, null);
    assert.equal(removed.handout.visibleFrom, "2027-07-01", "the date stays");
  });

  test("Creating a homework without a name, then naming it: the name follows the handout until one is given", async () => {
    const created = await call("create_column", { courseId: course.id, kind: "homework", date: "2027-01-18" });
    assert.deepEqual([created.name, created.nameFromHandout], ["2027-01-18", true]);
    await call("update_column", { columnId: created.id, handout: "WMC/(01) CDI 1 (EXE).md" });
    const listed = (await call("get_gradebook", { courseId: course.id, semester: "ws" })).columns.find((column) => column.id === created.id);
    assert.deepEqual([listed.name, listed.nameFromHandout], ["CDI 1", true]);
    const named = await call("update_column", { columnId: created.id, name: "HÜ 1" });
    assert.deepEqual([named.name, named.nameFromHandout], ["HÜ 1", false]);
    const again = await call("update_column", { columnId: created.id, name: "", handout: "WMC/HÜ 4.md" });
    assert.deepEqual([again.name, again.nameFromHandout], ["HÜ 4", true]);
  });

  test("Creating an offline test from its handout, naming it, and no name and no handout (offline-test-named-by-handout)", async () => {
    const created = await call("create_test", { courseId: course.id, kind: "offline", durationMinutes: 100, gradebookKind: "test", handoutA: "WMC/(03) Langtest 1 (TEST).md" });
    assert.deepEqual([created.name, created.nameFromHandout], ["Langtest 1", true]);
    const listed = (await call("list_tests", { courseId: course.id })).groups[0].tests.find((each) => each.id === created.id);
    assert.deepEqual([listed.name, listed.nameFromHandout], ["Langtest 1", true]);
    const moved = await call("update_test", { testId: created.id, handoutA: "WMC/(01) CDI 1 (EXE).md" });
    assert.deepEqual([moved.name, moved.nameFromHandout], ["CDI 1", true], "another handout renames it");
    const named = await call("update_test", { testId: created.id, name: "LT 1" });
    assert.deepEqual([named.name, named.nameFromHandout], ["LT 1", false]);
    assert.equal((await call("update_test", { testId: created.id, handoutA: "WMC/(03) Langtest 1 (TEST).md" })).name, "LT 1", "a name given stays");
    const again = await call("update_test", { testId: created.id, name: "" });
    assert.deepEqual([again.name, (await call("get_test", { testId: created.id })).nameFromHandout], ["Langtest 1", true]);

    const count = () => db.prepare("SELECT COUNT(*) AS n FROM test").get().n;
    const before = count();
    const refused = await refusal(call("create_test", { courseId: course.id, kind: "offline", durationMinutes: 100, gradebookKind: "test" }));
    assert.equal(refused.status, 400);
    assert.match(refused.message, /a name or a handout/);
    assert.match((await refusal(call("create_test", { courseId: course.id, questionIds: [1] }))).message, /needs a name/, "an online test needs its name");
    assert.equal(count(), before, "no test was created");
  });

  test("refusals change nothing: a handout on another kind, a missing file, an auto variable, a date outside the year", async () => {
    const before = db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n;
    const other = await refusal(call("create_column", { courseId: course.id, kind: "plusminus", date: "2026-10-05", handout: "WMC/HÜ 4.md" }));
    assert.equal(other.status, 400);
    assert.match(other.message, /handout/);
    const missing = await refusal(call("create_column", { courseId: course.id, kind: "homework", name: "HÜ 5", date: "2027-01-25", handout: "WMC/Nothing.md" }));
    assert.equal(missing.status, 400);
    assert.match(missing.message, /WMC\/Nothing\.md/);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM assessment").get().n, before, "a refused handout creates nothing");
    const homework = await call("create_column", { courseId: course.id, kind: "homework", name: "HÜ 6", date: "2027-01-25", handout: "WMC/HÜ 4.md" });
    const auto = await refusal(call("update_column", { columnId: homework.id, name: "HÜ 6b", variables: { CLASS: "x" } }));
    assert.equal(auto.status, 400);
    assert.equal(getColumn(db, homework.id).name, "HÜ 6", "the rename went back with it");
    assert.equal((await refusal(call("update_column", { columnId: homework.id, visibleFrom: "2027-08-01" }))).status, 400);
    const plus = await call("create_column", { courseId: course.id, kind: "plusminus", date: "2026-10-06" });
    const onOther = await refusal(call("update_column", { columnId: plus.id, handout: "WMC/HÜ 4.md" }));
    assert.equal(onOther.status, 400);
    assert.match(onOther.message, /handout/);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM homework_handout WHERE assessment_id = ?").get(plus.id).n, 0);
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
    assert.deepEqual(
      tools.filter((tool) => tool.annotations.destructiveHint).map((tool) => tool.name).sort(),
      [
        "close_year",
        "delete_block",
        "delete_class",
        "delete_column",
        "delete_course",
        "delete_curriculum",
        "delete_line",
        "delete_programme",
        "delete_question",
        "delete_regulation",
        "delete_sitting",
        "delete_test",
        "delete_year",
        "discard_test",
        "end_sitting",
        "reschedule_sitting",
        "set_class_line",
        "set_competences",
        "take_back_class_line_change",
        "undo_import",
        "update_block",
      ]
    );
    // Study programmes and the class's layer (class-curriculum): three read, the writes that replace a whole say so, and taking a block in for one course is gone.
    const hints = (name) => (({ readOnlyHint, destructiveHint, idempotentHint }) => [readOnlyHint, destructiveHint, idempotentHint ?? false])(tools.find((tool) => tool.name === name)?.annotations ?? {});
    for (const name of ["list_programmes", "get_programme", "get_class_curriculum", "list_lines", "compare_class_line", "check_competence_floor", "check_coverage_forecast"]) assert.deepEqual(hints(name).slice(0, 2), [true, false], name);
    // A change of line with a day (line-takeover): moving the day changes data, taking the change back cannot be undone.
    assert.deepEqual(hints("move_class_line_change"), [false, false, true]);
    assert.deepEqual(hints("take_back_class_line_change").slice(0, 2), [false, true]);
    for (const name of ["set_programme", "set_class_block", "set_line_block", "set_class_pages", "set_line_pages", "set_block_needs", "set_block_competences", "update_line", "set_default_line", "rename_curriculum"]) assert.deepEqual(hints(name), [false, false, true], name);
    assert.deepEqual(hints("create_line"), [false, false, false]);
    // Lines (curriculum-lines): deleting one and dropping a class's own copy cannot be undone; a class's competences are written by set_competences with `classId`.
    for (const name of ["delete_programme", "delete_line", "set_class_line", "delete_regulation"]) assert.deepEqual(hints(name).slice(0, 2), [false, true], name);
    for (const name of ["start_regulation", "update_regulation"]) assert.equal(hints(name)[0], false, name);
    assert.ok(!names.has("set_class_competences"), "set_class_competences is gone");
    assert.ok(!names.has("set_course_blocks"), "set_course_blocks is gone");
    assert.equal(tools.find((tool) => tool.name === "set_results").annotations.idempotentHint, true, "set_results is idempotent");
    for (const name of ["check_results", "get_question", "list_questions", "preview_test", "list_years", "get_photo_import"]) {
      assert.equal(tools.find((tool) => tool.name === name)?.annotations.readOnlyHint, true, `${name} only reads`);
    }
    for (const name of ["import_questions", "create_test", "create_sitting", "start_sitting", "extend_sitting", "end_sitting"]) {
      assert.equal(tools.find((tool) => tool.name === name).annotations.readOnlyHint, false, name);
    }
  });
});

describe("the planning tools (mcp-planning-tools)", () => {
  let dir;
  let corpus;
  let db;
  let call;
  // The frame of a curriculum - the curriculum, its blocks, the school's and the legal competences - is an admin's (class-curriculum).
  let frame;
  let course;
  let other;
  const periods = Array.from({ length: 8 }, (_, index) => ({ n: index + 1, start: `${String(8 + index).padStart(2, "0")}:00`, end: `${String(8 + index).padStart(2, "0")}:50` }));
  const people = [{ username: "tdent", firstName: "Teacher", lastName: "Dent", roles: { teacher: true } }];
  const pages = { queries: "WMC 4/JPA/(04) Queries (PRES).md", graphql: "WMC 4/API/(06) GraphQL (PRES).md", compose: "WMC 4/Docker/(02) Docker Compose (TECH).md" };

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-planning-"));
    corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-planning-corpus-"));
    for (const file of Object.values(pages)) {
      fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
      fs.writeFileSync(path.join(corpus, file), "# Page\n");
    }
    await scanFiles("md/", corpus);
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2026/27", startsOn: "2026-09-14", summerStartsOn: "2027-02-22", endsOn: "2027-07-09" });
    setCurrentYear(db, year.id);
    const klass = createClass(db, year.id, { name: "4bhif", students: [] });
    course = createCourse(db, klass.id, { subject: "WMC", language: "en" });
    other = createCourse(db, createClass(db, year.id, { name: "4ahif", students: [] }).id, { subject: "WMC", language: "en" });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db, { periods, directory: () => ({ people, state: "ready" }) }));
    frame = (name, args) => call(name, args, admin);
    await call("fill_holidays", { yearId: year.id, region: "upper-austria" }, admin);
    await call("update_course", { courseId: course.id, lessons: [{ weekday: 1, period: 1 }, { weekday: 1, period: 4 }, { weekday: 1, period: 5 }] });
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(corpus, { recursive: true, force: true });
  });

  const wmc4 = {
    name: "WMC 4",
    blocks: [
      { grade: 4, semester: 1, title: "JPA", items: [{ kind: "page", path: pages.queries, note: "bis Contexts" }, { kind: "divider" }, { kind: "page", path: pages.graphql }] },
      { grade: 4, semester: 2, title: "Docker", items: [{ kind: "page", path: pages.compose }, { kind: "text", text: "Outlook" }] },
    ],
  };

  test("transferring a curriculum, a path that names no page, listing and reading it", async () => {
    const bad = structuredClone(wmc4);
    bad.blocks[0].items[2].path = "WMC 4/API/(07) Gone (PRES).md";
    const refused = await refusal(frame("set_curriculum", bad));
    assert.equal(refused.status, 400);
    assert.ok(refused.problems.some((problem) => problem.field === "blocks[0].items[2]" && problem.message.includes("(07) Gone")));
    assert.deepEqual((await call("list_curricula")).curricula, []);
    const written = await frame("set_curriculum", wmc4);
    assert.ok(Number.isInteger(written.id));
    const read = await call("get_curriculum", { curriculumId: written.id });
    assert.deepEqual(read.blocks.map((block) => `${block.semester} ${block.title}: ${block.items.map((item) => item.kind === "page" ? item.materialKind : item.kind).join(",")}`), ["1 JPA: PRES,divider,PRES", "2 Docker: TECH,text"]);
    assert.equal((await call("list_curricula", {}, student).catch((error) => error)).status, 403);
  });

  test("test slides (slide-tests): set_curriculum writes the mark of a presentation and refuses it on another kind; get_curriculum and get_lesson_plan carry it with the question set and what a test would assess", async () => {
    const marked = { name: "WMC 4 slides", blocks: [{ grade: 4, semester: 1, title: "JPA", items: [{ kind: "page", path: pages.queries, testRequired: true }, { kind: "page", path: pages.graphql }, { kind: "page", path: pages.compose }] }] };
    const bad = structuredClone(marked);
    bad.blocks[0].items[2].testRequired = true;
    const refused = await refusal(frame("set_curriculum", bad));
    assert.equal(refused.status, 400);
    assert.ok(refused.problems.some((problem) => problem.field === "blocks[0].items[2]" && /presentation/.test(problem.message)), JSON.stringify(refused.problems));
    const written = await frame("set_curriculum", marked);
    try {
      const read = await call("get_curriculum", { curriculumId: written.id });
      const [queries, graphql, compose] = read.blocks[0].items;
      assert.deepEqual([queries.kind, queries.testRequired, queries.questions, queries.category, queries.expectedCategory], ["page", true, 0, null, "WMC 4 / JPA / (04) Queries"]);
      assert.deepEqual([graphql.testRequired, graphql.questions, "testRequired" in compose], [false, 0, false]);
      assert.equal(read.testSlidesWithoutQuestions, 1);
      // Written anew without saying, the mark stays; said false, it goes.
      await frame("set_curriculum", { curriculumId: written.id, ...marked, blocks: [{ ...marked.blocks[0], items: marked.blocks[0].items.map(({ testRequired, ...item }) => item) }] });
      assert.equal((await call("get_curriculum", { curriculumId: written.id })).blocks[0].items[0].testRequired, true);
      const plan = await call("set_lesson_plan", { curriculumId: written.id, name: "Slides", grade: 4, lessonsPerWeek: 3, firstSemester: [{ entries: [{ path: pages.queries }] }], secondSemester: [] });
      const entry = (await call("get_lesson_plan", { lessonPlanId: plan.id })).semesters[0].lessons[0].entries[0];
      assert.deepEqual([entry.testRequired, entry.questions, entry.expectedCategory], [true, 0, "WMC 4 / JPA / (04) Queries"]);
      await frame("set_curriculum", { curriculumId: written.id, ...marked, blocks: [{ ...marked.blocks[0], items: marked.blocks[0].items.map((item) => ({ ...item, testRequired: false })).slice(0, 2) }] });
      assert.equal((await call("get_curriculum", { curriculumId: written.id })).testSlidesWithoutQuestions, 0);
    } finally {
      await frame("delete_curriculum", { curriculumId: written.id });
    }
  });

  test("done earlier (course-done-earlier): set_done_earlier marks a block and single pages for one course, answers what is marked, and get_lesson_log lists it; refused for what the curriculum does not hold and for a student", async () => {
    const written = await frame("set_curriculum", { name: "WMC 4 earlier", blocks: [{ grade: 4, semester: 1, title: "JPA", items: [{ kind: "page", path: pages.queries }, { kind: "page", path: pages.graphql }, { kind: "text", text: "Recap" }] }, { grade: 4, semester: 2, title: "Docker", items: [{ kind: "page", path: pages.compose }] }] });
    const before = (await call("get_course", { courseId: course.id })).curriculumId ?? null;
    await call("update_course", { courseId: course.id, curriculumId: written.id });
    try {
      const [jpa] = (await call("get_curriculum", { curriculumId: written.id })).blocks;
      assert.deepEqual((await call("get_lesson_log", { courseId: course.id, from: "2026-09-14", to: "2026-09-20" })).doneEarlier, { pages: [], onlineTests: [] });
      assert.deepEqual((await call("set_done_earlier", { courseId: course.id, blockId: jpa.id, done: true })).doneEarlier, { pages: [pages.queries, pages.graphql], onlineTests: [] });
      assert.deepEqual((await call("set_done_earlier", { courseId: course.id, items: [{ path: pages.queries }], done: false })).doneEarlier.pages, [pages.graphql]);
      assert.deepEqual((await call("get_lesson_log", { courseId: course.id, from: "2026-09-14", to: "2026-09-20" })).doneEarlier.pages, [pages.graphql]);
      for (const args of [{ items: [{ path: "WMC 4/API/(07) Gone (PRES).md" }], done: true }, { done: true }, { blockId: jpa.id, items: [{ path: pages.compose }], done: true }, { blockId: 999999, done: true }]) {
        assert.ok([400, 404].includes((await refusal(call("set_done_earlier", { courseId: course.id, ...args }))).status), JSON.stringify(args));
      }
      assert.equal((await refusal(call("set_done_earlier", { courseId: course.id, blockId: jpa.id, done: true }, student))).status, 403);
      assert.deepEqual((await call("get_lesson_log", { courseId: course.id, from: "2026-09-14", to: "2026-09-20" })).doneEarlier.pages, [pages.graphql], "nothing of a refused call is stored");
    } finally {
      await call("update_course", { courseId: course.id, curriculumId: before });
      await frame("delete_curriculum", { curriculumId: written.id });
    }
  });

  test("not done on purpose (course-not-done): set_not_done marks and unmarks pages for one course by its author, takes done earlier away and answers both; get_lesson_log lists it apart and names the offers; refused for a block, a page the line does not use and a student (a closed year: `exam-not-done.test.js`)", async () => {
    const written = await frame("set_curriculum", { name: "WMC 4 not done", blocks: [{ grade: 4, semester: 1, title: "JPA", items: [{ kind: "page", path: pages.queries }, { kind: "page", path: pages.graphql }, { kind: "page", path: pages.compose, offered: true }] }] });
    const before = (await call("get_course", { courseId: course.id })).curriculumId ?? null;
    await call("update_course", { courseId: course.id, curriculumId: written.id });
    const log = () => call("get_lesson_log", { courseId: course.id, from: "2026-09-14", to: "2026-09-20" });
    try {
      const [jpa] = (await call("get_curriculum", { curriculumId: written.id })).blocks;
      const read = await log();
      assert.deepEqual([read.notDone, read.takenOffers, read.unusedItems.map((item) => [item.path, item.offered, item.used])], [{ pages: [], onlineTests: [] }, [], [[pages.compose, true, false]]]);
      await call("set_done_earlier", { courseId: course.id, items: [{ path: pages.graphql }], done: true });
      // Marking: the page is not done, no longer done earlier, and the answer lists both.
      assert.deepEqual(await call("set_not_done", { courseId: course.id, items: [{ path: pages.graphql }], done: true }), { notDone: { pages: [pages.graphql], onlineTests: [] }, doneEarlier: { pages: [], onlineTests: [] } });
      assert.equal(db.prepare("SELECT by FROM course_not_done WHERE course_id = ?").get(course.id).by, "tdent", "recorded with its author");
      const after = await log();
      assert.deepEqual([after.notDone.pages, after.doneEarlier.pages], [[pages.graphql], []]);
      // The other way round, and unmarking.
      assert.deepEqual((await call("set_done_earlier", { courseId: course.id, items: [{ path: pages.graphql }], done: true })).doneEarlier.pages, [pages.graphql]);
      assert.deepEqual((await log()).notDone.pages, []);
      await call("set_not_done", { courseId: course.id, items: [{ path: pages.queries }], done: true });
      assert.deepEqual((await call("set_not_done", { courseId: course.id, items: [{ path: pages.queries }], done: false })).notDone.pages, []);
      // Refused, and nothing stored: a block, what the curriculum does not hold, a page the line does not use - named with the reason.
      for (const args of [{ blockId: jpa.id, done: true }, { items: [], done: true }, { items: [{ path: "WMC 4/API/(07) Gone (PRES).md" }], done: true }, { items: [{ path: pages.queries }] }]) {
        assert.ok([400, 404].includes((await refusal(call("set_not_done", { courseId: course.id, ...args }))).status), JSON.stringify(args));
      }
      const unused = await refusal(call("set_not_done", { courseId: course.id, items: [{ path: pages.queries }, { path: pages.compose }], done: true }));
      assert.equal(unused.status, 409);
      assert.match(unused.message, /Compose.*offer.*does not take/i);
      assert.equal((await refusal(call("set_not_done", { courseId: course.id, items: [{ path: pages.queries }], done: true }, student))).status, 403);
      assert.deepEqual((await log()).notDone.pages, [], "nothing of a refused call is stored");
      // Listed among the tools that change data, and not among those that cannot be undone.
      const found = examTools(db, { periods }).find((tool) => tool.name === "set_not_done");
      assert.deepEqual([found.annotations.readOnlyHint, found.annotations.destructiveHint], [false, false]);
      assert.match(found.description, /set_done_earlier/);
      assert.match(found.description, /set_class_pages/);
      assert.match(found.description, /takes "done earlier" away/);
      assert.match(examTools(db, { periods }).find((tool) => tool.name === "set_done_earlier").description, /takes "not done, on purpose" \(set_not_done\) away/);
    } finally {
      await call("update_course", { courseId: course.id, curriculumId: before });
      await frame("delete_curriculum", { curriculumId: written.id });
    }
  });

  test("choosing the curriculum; get_course carries it, the info page and the next lesson", async () => {
    const [curriculum] = (await call("list_curricula")).curricula;
    await call("update_course", { courseId: course.id, curriculumId: curriculum.id, infoPage: pages.queries });
    const read = await call("get_course", { courseId: course.id });
    assert.deepEqual(read.curriculum, { id: curriculum.id, name: "WMC 4", lessonPlans: [] });
    assert.equal(read.lessonPlan, null);
    for (const gone of ["showLessonPlan", "hasLessonPlan", "lessonPlanId", "forecast", "forecastId"]) assert.equal(gone in read, false, gone);
    assert.equal(read.infoPage.path, pages.queries);
    assert.ok("nextLesson" in read);
  });

  test("writing a class's table: named lessons replaced, others unchanged; one wrong date refuses all", async () => {
    await call("set_lesson_log", {
      courseId: course.id,
      lessons: [
        { date: "2026-09-14", period: 1, entries: [{ path: pages.queries, note: "bis Contexts", held: true, reachedTo: "Contexts" }] },
        { date: "2026-09-14", period: 5, entries: [{ path: pages.queries, continued: true, continuedFrom: "Contexts" }] },
        { date: "2026-12-14", period: 4, entries: [{ path: pages.graphql }] },
        { date: "2026-12-21", period: 1, entries: [{ text: "A" }] },
        { date: "2026-12-21", period: 4, entries: [{ text: "B" }] },
      ],
      weeks: [{ monday: "2026-09-14", notes: ["Start"] }],
    });
    const refused = await refusal(call("set_lesson_log", { courseId: course.id, lessons: [{ date: "2026-09-21", period: 1, entries: [{ text: "x" }] }, { date: "2026-09-22", period: 1, entries: [] }] }));
    assert.deepEqual(refused.problems.map((problem) => problem.field), ["lessons[1]"]);
    const week = await call("get_lesson_log", { courseId: course.id, from: "2026-09-21", to: "2026-09-27" });
    assert.deepEqual(week.weeks[0].lessons.map((lesson) => lesson.entries.length), [0, 0, 0], "nothing of the refused call stored");
    // Held, "up to" and "from" per entry; the lesson carries none (held-entries D8).
    const first = await call("get_lesson_log", { courseId: course.id, from: "2026-09-14", to: "2026-09-20" });
    const [held, , continued] = first.weeks[0].lessons;
    assert.equal("held" in held, false);
    assert.deepEqual([held.entries[0].held, held.entries[0].continued, held.entries[0].reachedTo, held.entries[0].continuedFrom], [true, false, "Contexts", null]);
    assert.deepEqual([continued.entries[0].held, continued.entries[0].continued, continued.entries[0].reachedTo, continued.entries[0].continuedFrom], [false, true, null, "Contexts"]);
  });

  test("a held entry in a lesson to come and a lesson's held are refused, all or nothing, each named", async () => {
    const refused = await refusal(
      call("set_lesson_log", {
        courseId: course.id,
        lessons: [
          { date: "2026-09-21", period: 1, entries: [{ text: "fine", held: true }] },
          { date: "2027-06-14", period: 1, entries: [{ text: "later", held: true }] },
          { date: "2027-06-14", period: 4, entries: [{ text: "x", reachedTo: "y".repeat(101) }] },
          { date: "2026-09-21", period: 4, entries: [], held: true },
        ],
      })
    );
    assert.equal(refused.status, 400);
    assert.deepEqual(refused.problems.map((problem) => problem.field), ["lessons[1].entries[0].held", "lessons[2].entries[0].reachedTo", "lessons[3].held"]);
    assert.match(refused.problems[2].message, /entries/);
    const week = await call("get_lesson_log", { courseId: course.id, from: "2026-09-21", to: "2026-09-27" });
    assert.deepEqual(week.weeks[0].lessons.map((lesson) => lesson.entries.length), [0, 0, 0], "nothing stored");
  });

  test("what is planned next week, and the holidays in the answer", async () => {
    const next = await call("get_lesson_log", { courseId: course.id, from: "2026-12-21", to: "2026-12-27" });
    assert.deepEqual(next.weeks.map((week) => week.monday), ["2026-12-21"]);
    assert.deepEqual(next.weeks[0].lessons.map((lesson) => `${lesson.period} ${lesson.entries.map((entry) => entry.text).join()}`), ["1 A", "4 B", "5 "]);
    const holidays = await call("get_lesson_log", { courseId: course.id, from: "2026-12-28", to: "2027-01-03" });
    assert.ok(holidays.weeks[0].lessons.every((lesson) => lesson.cancelled && lesson.cancelledBy.code === "christmas-break"));
  });

  test("a course the teacher does not see is answered as one that does not exist", async () => {
    const refused = await refusal(call("get_lesson_log", { courseId: other.id }));
    assert.equal(refused.status, 404);
    assert.equal((await refusal(call("set_lesson_log", { courseId: other.id, lessons: [] }))).status, 404);
  });

  test("pushing over MCP answers the lessons whose content changed", async () => {
    const answer = await call("shift_lesson_log", { courseId: course.id, date: "2026-12-21", period: 1, direction: "push" });
    assert.deepEqual(answer.changed.slice(0, 2), [{ date: "2026-12-21", period: 1 }, { date: "2027-01-11", period: 1 }]);
    const after = await call("get_lesson_log", { courseId: course.id, from: "2027-01-11", to: "2027-01-17" });
    assert.equal(after.weeks[0].lessons[0].entries[0].text, "A");
  });

  test("the forecast: a path that names no page stores nothing; a derived one of 54 and 48 lessons; a student is refused", async () => {
    const [curriculum] = (await call("list_curricula")).curricula;
    const lessons = (count, prefix) => Array.from({ length: count }, (_, index) => ({ entries: index % 10 === 9 ? [] : [{ text: `${prefix}${index + 1}` }] }));
    const gone = "WMC 4/API/(08) Gone (PRES).md";
    const refused = await refusal(call("set_lesson_plan", { curriculumId: curriculum.id, name: "WMC 4", grade: 4, lessonsPerWeek: 3, firstSemester: [{ entries: [{ path: gone }] }], secondSemester: [] }));
    assert.equal(refused.status, 400);
    assert.ok(refused.problems.some((problem) => problem.field === "firstSemester[0].entries[0]" && problem.message.includes("(08) Gone")));
    assert.deepEqual(await call("list_lesson_plans", { curriculumId: curriculum.id }), []);
    // A curriculum without a name, both ids, or a course's arguments as an older client sends them: refused, nothing changes.
    for (const args of [{ curriculumId: curriculum.id }, { curriculumId: curriculum.id, lessonPlanId: 1, name: "x" }, { courseId: course.id }]) {
      assert.equal((await refusal(call("set_lesson_plan", { ...args, firstSemester: lessons(2, "X"), secondSemester: [] }))).status, 400, JSON.stringify(args));
    }
    assert.deepEqual([await call("list_lesson_plans"), db.prepare("SELECT COUNT(*) AS n FROM forecast_lesson").get().n], [[], 0]);
    const written = await call("set_lesson_plan", { curriculumId: curriculum.id, name: "WMC 4", grade: 4, lessonsPerWeek: 3, firstSemester: lessons(54, "W"), secondSemester: [{ entries: [{ path: pages.compose, note: "Teil 1" }] }, ...lessons(47, "S")] });
    assert.ok(Number.isInteger(written.id));
    assert.deepEqual([written.name, written.curriculum, written.perWeek, written.semesters[0].lessons.length, written.semesters[1].lessons.length], ["WMC 4", { id: curriculum.id, name: "WMC 4", family: "blue" }, 3, 54, 48]);
    const read = await call("get_lesson_plan", { lessonPlanId: written.id });
    assert.deepEqual(read.semesters[1].lessons[0].entries[0], { ...read.semesters[1].lessons[0].entries[0], kind: "page", name: "Docker Compose", materialKind: "TECH", note: "Teil 1", dead: false, originId: null });
    assert.ok([400, 404].includes((await refusal(call("get_lesson_plan", { curriculumId: curriculum.id }))).status), "the old arguments are refused");
    assert.equal((await refusal(call("get_lesson_plan", { lessonPlanId: written.id }, student))).status, 403);
    assert.equal((await refusal(call("set_lesson_plan", { lessonPlanId: written.id, firstSemester: [], secondSemester: [] }, student))).status, 403);
    assert.equal((await refusal(call("list_lesson_plans", {}, student))).status, 403);
    // A second one beside it, then overwritten by its id; the first stays.
    const maier = await call("set_lesson_plan", { curriculumId: curriculum.id, name: "WMC 4 – Maier", grade: 4, firstSemester: lessons(2, "M"), secondSemester: [] });
    const overwritten = await call("set_lesson_plan", { lessonPlanId: maier.id, lessonsPerWeek: 2, firstSemester: lessons(3, "N"), secondSemester: [] });
    assert.deepEqual([overwritten.id, overwritten.name, overwritten.perWeek, overwritten.semesters[0].lessons.length], [maier.id, "WMC 4 – Maier", 2, 3]);
    assert.deepEqual((await call("list_lesson_plans", { curriculumId: curriculum.id })).map((plan) => [plan.name, plan.lessons.first, plan.lessons.second, plan.courses.length]), [["WMC 4", 54, 48, 0], ["WMC 4 – Maier", 3, 0, 0]]);
    assert.deepEqual((await call("get_curriculum", { curriculumId: curriculum.id })).lessonPlans.map((plan) => plan.name), ["WMC 4", "WMC 4 – Maier"]);
  });

  test("choosing a lesson plan keeps the stored entries; the plan of a week carries the forecast apart and the deviation", async () => {
    const plans = await call("list_lesson_plans");
    const [wmc, maier] = plans;
    const entries = () => JSON.stringify(db.prepare("SELECT * FROM plan_entry WHERE course_id = ? ORDER BY id").all(course.id));
    const was = entries();
    const switched = await call("update_course", { courseId: course.id, lessonPlanId: wmc.id });
    assert.deepEqual([switched.lessonPlan, switched.curriculum.lessonPlans, entries()], [{ id: wmc.id, name: "WMC 4", grade: 4 }, [{ id: wmc.id, name: "WMC 4", grade: 4 }, { id: maier.id, name: "WMC 4 – Maier", grade: 4 }], was]);
    // A lesson plan of another curriculum is refused, and the course keeps its choice.
    const pose = db.prepare("INSERT INTO curriculum (name) VALUES ('POSE 3') RETURNING id").get().id;
    const foreign = db.prepare("INSERT INTO forecast (curriculum_id, grade, name) VALUES (?, 4, 'POSE 3') RETURNING id").get(pose).id;
    assert.equal((await refusal(call("update_course", { courseId: course.id, lessonPlanId: foreign }))).status, 400);
    assert.equal((await call("get_course", { courseId: course.id })).lessonPlan.id, wmc.id);
    assert.deepEqual((await call("list_lesson_plans", { curriculumId: wmc.curriculum.id }))[0].courses.map((each) => each.id), [course.id]);
    const week = await call("get_lesson_log", { courseId: course.id, from: "2027-06-07", to: "2027-06-13" });
    assert.deepEqual([week.usesLessonPlan, week.lessonPlan], [true, { id: wmc.id, name: "WMC 4", grade: 4 }]);
    const lessons = week.weeks[0].lessons.filter(Boolean);
    assert.ok(lessons.length > 0 && lessons.every((lesson) => lesson.entries.length === 0 && lesson.lessonPlan.length > 0 && lesson.lessonPlanLesson.semester === 2), JSON.stringify(lessons));
    assert.match(lessons[0].lessonPlan[0].text ?? lessons[0].lessonPlan[0].name, /^S\d+$/);
    assert.deepEqual(Object.keys(week.deviation).sort(), ["behind", "reached", "semester", "semesters", "tookPlace", "unfit"]);
  });

  test("replacing the forecast leaves the entries a plan took over from it", async () => {
    const [wmc] = await call("list_lesson_plans");
    const today = new Date().toISOString();
    const shown = (await call("get_lesson_log", { courseId: course.id })).weeks.flatMap((week) => week.lessons).filter((lesson) => lesson?.lessonPlan?.length);
    const twelfth = shown[11];
    takeOver(db, getCourse(db, course.id), periods, { date: twelfth.date, period: twelfth.period, upTo: true }, { at: today });
    const taken = () => db.prepare("SELECT COUNT(*) AS n FROM plan_entry WHERE course_id = ? AND forecast_entry_id IS NOT NULL").get(course.id).n;
    assert.equal(taken(), 12);
    await call("set_lesson_plan", { lessonPlanId: wmc.id, firstSemester: [{ entries: [{ text: "new" }] }], secondSemester: [] });
    assert.equal(taken(), 12);
    assert.equal((await call("update_course", { courseId: course.id, lessonPlanId: null })).lessonPlan, null);
  });

  test("a running project in the answer: named per lesson apart from the entries (project-runs-in-lesson-log)", async () => {
    await call("update_course", { courseId: course.id, weights: { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 } });
    const project = await call("create_column", { courseId: course.id, kind: "project", name: "Web Shop", date: "2027-01-18" });
    await call("set_project_planned_start", { projectId: project.id, date: "2026-12-14" });
    const week = await call("get_lesson_log", { courseId: course.id, from: "2026-12-21", to: "2026-12-27" });
    const fifth = week.weeks[0].lessons[2];
    assert.deepEqual([fifth.period, fifth.runningProjects], [5, [{ name: "Web Shop", dueDate: "2027-01-18" }]]);
    assert.ok(fifth.entries.every((entry) => entry.kind !== "task"), "the running project is no entry");
    assert.equal("running" in fifth, false);
    const start = await call("get_lesson_log", { courseId: course.id, from: "2026-12-14", to: "2026-12-20" });
    assert.deepEqual(start.weeks[0].lessons.map((lesson) => lesson.runningProjects.length), [0, 1, 1], "the lesson of the hand-out brick shows the brick");
    deleteColumn(db, project.id);
  });

  test("replacing keeps the plans; deleting names the courses that used it", async () => {
    const curriculum = (await call("list_curricula")).curricula.find((each) => each.name === "WMC 4");
    const without = structuredClone(wmc4);
    without.blocks[0].items.pop();
    await frame("set_curriculum", { curriculumId: curriculum.id, ...without });
    const plan = await call("get_lesson_log", { courseId: course.id, from: "2026-12-14", to: "2026-12-20" });
    assert.equal(plan.weeks[0].lessons[1].entries[0].path, pages.graphql);
    const deleted = await frame("delete_curriculum", { curriculumId: curriculum.id });
    assert.deepEqual(deleted.courses.map((each) => each.className), ["4bhif"]);
    assert.equal((await call("get_course", { courseId: course.id })).curriculum, null);
  });
});

describe("due elements, old homework columns and the gradebook without students over MCP (homework-due-element-and-matching)", () => {
  let dir;
  let corpus;
  let db;
  let call;
  // The frame of a curriculum - the curriculum, its blocks, the school's and the legal competences - is an admin's (class-curriculum).
  let frame;
  let course;
  let klass;
  let lessonPlan;
  const periods = Array.from({ length: 8 }, (_, index) => ({ n: index + 1, start: `${String(8 + index).padStart(2, "0")}:00`, end: `${String(8 + index).padStart(2, "0")}:50` }));
  const people = [{ username: "tdent", firstName: "Teacher", lastName: "Dent", roles: { teacher: true } }];
  const pages = {
    sse: "WMC 4/Backend/(02) SSE Chat (EXE).md",
    homework: "WMC 4/Backend/(03) First Backend 3 - Queries (HW).md",
    cdi: "WMC 4/CDI/(01) CDI 1 (HW).md",
    other: "WMC 4/CDI/(02) CDI 2 (HW).md",
  };
  const title = "First Backend 3 - Queries";
  const lessonOf = (plan, key) => plan.weeks.flatMap((week) => week.lessons).find((lesson) => lesson && `${lesson.date}|${lesson.period}` === key);
  const entries = async () => (await call("get_lesson_plan", { lessonPlanId: lessonPlan })).semesters[0].lessons.map((lesson) => lesson.entries);

  // Monday lessons 1, 4 and 5 of 2030/31: lesson plan lesson 3 is 2030-09-16|5, lesson 6 is 2030-09-23|5, lesson 9 is 2030-09-30|5.
  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-due-"));
    corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-due-corpus-"));
    for (const file of Object.values(pages)) {
      fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
      fs.writeFileSync(path.join(corpus, file), "@@@ teacher\n# Page\n");
    }
    const log = console.log;
    console.log = () => {};
    try {
      await scanFiles("md/", corpus);
    } finally {
      console.log = log;
    }
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2030/31", startsOn: "2030-09-16", summerStartsOn: "2031-02-17", endsOn: "2031-07-04" });
    setCurrentYear(db, year.id);
    klass = createClass(db, year.id, { name: "4bhif", students: [{ username: "zaphod" }] });
    const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
    course = createCourse(db, klass.id, { subject: "WMC", language: "en", weights });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db, { periods, directory: () => ({ people, state: "ready" }) }));
    frame = (name, args) => call(name, args, admin);
    await call("update_course", { courseId: course.id, lessons: [{ weekday: 1, period: 1 }, { weekday: 1, period: 4 }, { weekday: 1, period: 5 }] });
    const curriculum = await frame("set_curriculum", { name: "WMC 4", blocks: [{ grade: 4, semester: 1, title: "Backend", items: Object.values(pages).map((file) => ({ kind: "page", path: file })) }] });
    const written = await call("set_lesson_plan", {
      curriculumId: curriculum.id,
      name: "WMC 4", grade: 4,
      firstSemester: [
        { entries: [{ text: "A" }] },
        { entries: [{ text: "B" }] },
        { entries: [{ path: pages.sse }, { path: pages.homework }] },
        { entries: [{ text: "C" }] },
        { entries: [{ path: pages.cdi }] },
        { entries: [{ text: "D" }] },
        { entries: [{ text: "E" }] },
        { entries: [{ text: "F" }] },
        { entries: [{ text: "G" }, { dueOf: pages.homework }] },
        ...Array.from({ length: 6 }, (_, index) => ({ entries: [{ text: `L${index + 10}` }] })),
      ],
      secondSemester: [],
    });
    lessonPlan = written.id;
    await call("update_course", { courseId: course.id, curriculumId: curriculum.id, lessonPlanId: lessonPlan });
  });

  after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(corpus, { recursive: true, force: true });
  });

  test("written with the whole lesson plan: read back as the due element, and the planned homework due on its lesson's date", async () => {
    const lessons = await entries();
    assert.deepEqual(lessons[8].map((entry) => [entry.kind, entry.dueOf ?? null, entry.title ?? entry.text, "path" in entry]), [["text", null, "G", false], ["due", pages.homework, title, false]]);
    const read = await call("get_lesson_log", { courseId: course.id, from: "2030-09-16", to: "2030-10-06" });
    assert.equal(lessonOf(read, "2030-09-16|5").lessonPlan[1].plannedHomework.dueDate, "2030-09-30");
    const due = lessonOf(read, "2030-09-30|5").lessonPlan[1];
    assert.deepEqual([due.kind, due.dueOf, due.title, due.dueDate, due.lessonPlanEntryId], ["due", pages.homework, title, "2030-09-30", lessons[8][1].id]);
    const plannedDue = read.weeks.flatMap((week) => [...week.plannedDue, ...week.lessons.flatMap((lesson) => lesson?.plannedDue ?? [])]);
    assert.equal(plannedDue.some((item) => item.path === pages.homework), false, "no planned due brick a week later");
  });

  test("a due element without its homework, before it or twice is refused at its operation, and nothing changes", async () => {
    const before = await entries();
    const refused = await refusal(
      call("edit_lesson_plan", {
        lessonPlanId: lessonPlan,
        operations: [{ op: "add", semester: 1, lesson: 10, dueOf: pages.other }, { op: "add", semester: 1, lesson: 2, dueOf: pages.cdi }, { op: "add", semester: 1, lesson: 10, dueOf: pages.homework }],
      })
    );
    assert.deepEqual(refused.problems.map((problem) => problem.field), ["operations[0]", "operations[1]", "operations[2]"]);
    assert.match(refused.problems[0].message, /no planned homework CDI 2/);
    assert.match(refused.problems[1].message, /later lesson of the same semester/);
    assert.match(refused.problems[2].message, /First Backend 3 - Queries has a due element/);
    assert.deepEqual(await entries(), before);
  });

  test("an old homework column without a handout: a candidate in the lesson log, a suggestion in the gradebook read without students", async () => {
    const old = await call("create_column", { courseId: course.id, kind: "homework", name: "CDI 1", date: "2030-11-11" });
    await call("create_column", { courseId: course.id, kind: "homework", name: "SSE", date: "2030-11-12", handout: pages.sse, visibleFrom: "2030-11-04" });
    db.prepare("INSERT INTO manual_entry (assessment_id, username, value, points, grade, created_at, updated_at) VALUES (?, 'zaphod', 0.8, NULL, NULL, 'x', 'x')").run(old.id);
    const read = await call("get_lesson_log", { courseId: course.id, from: "2030-09-16", to: "2030-10-06" });
    const cdi = lessonOf(read, "2030-09-23|4").lessonPlan[0];
    assert.deepEqual(cdi.plannedHomework.candidates, [{ columnId: old.id, name: "CDI 1", dueDate: "2030-11-11" }]);
    assert.deepEqual(lessonOf(read, "2030-09-16|5").lessonPlan[1].plannedHomework.candidates, []);
    const columns = await call("get_gradebook", { courseId: course.id, semester: "ws", students: false });
    assert.equal(JSON.stringify(columns).includes("zaphod"), false, "no student in the answer");
    assert.equal("students" in columns, false);
    assert.deepEqual(columns.columns.filter((column) => column.kind === "homework").map((column) => [column.name, column.handout.path, column.dueFollows, column.handoutSuggestion ?? null]), [
      ["CDI 1", null, false, pages.cdi],
      ["SSE", pages.sse, false, null],
    ]);
    const full = await call("get_gradebook", { courseId: course.id, semester: "ws" });
    assert.equal(JSON.stringify(full).includes("zaphod"), true, "with students as before");
    // Matched as the descriptions say: the planned homework is gone.
    await call("update_column", { columnId: old.id, handout: pages.cdi });
    const after = await call("get_lesson_log", { courseId: course.id, from: "2030-09-16", to: "2030-10-06" });
    assert.equal(lessonOf(after, "2030-09-23|4").lessonPlan.some((entry) => entry.plannedHomework), false);
  });

  test("a homework taken over follows its due lesson, the due lesson taken over fixes it", async () => {
    const lessons = await entries();
    const taken = await call("set_lesson_log", { courseId: course.id, lessons: [{ date: "2030-09-16", period: 5, entries: [{ lessonPlanEntryId: lessons[2][0].id }, { lessonPlanEntryId: lessons[2][1].id }] }] });
    const [{ id, dueDate }] = taken.homework;
    assert.equal(dueDate, "2030-09-30");
    await call("set_time_off", { classId: klass.id, from: "2030-09-23", off: true, label: "Ski course" });
    const read = await call("get_lesson_log", { courseId: course.id, from: "2030-09-16", to: "2030-10-13" });
    const column = (await call("get_gradebook", { courseId: course.id, semester: "ws", students: false })).columns.find((each) => each.id === id);
    assert.deepEqual([column.date, column.dueFollows], ["2030-10-07", true]);
    // Lesson plan lesson 9 falls on 2030-10-07, period 1, now; the due brick stands in that day's last lesson.
    const due = lessonOf(read, "2030-10-07|1").lessonPlan.find((entry) => entry.kind === "due");
    assert.equal(due.taskId, id);
    await call("set_lesson_log", { courseId: course.id, lessons: [{ date: "2030-10-07", period: 1, entries: [{ lessonPlanEntryId: lessons[8][0].id }, { lessonPlanEntryId: due.lessonPlanEntryId }] }] });
    const fixed = getColumn(db, id);
    assert.deepEqual([fixed.date, fixed.dueFollows], ["2030-10-07", false]);
  });
});

describe("planned homework and the lesson plan over MCP (homework-from-lesson-plan)", () => {
  let dir;
  let corpus;
  let db;
  let call;
  // The frame of a curriculum - the curriculum, its blocks, the school's and the legal competences - is an admin's (class-curriculum).
  let frame;
  let course;
  let lessonPlan;
  // A year after every day these checks run on, so every lesson is open and no handout is visible yet.
  const periods = Array.from({ length: 8 }, (_, index) => ({ n: index + 1, start: `${String(8 + index).padStart(2, "0")}:00`, end: `${String(8 + index).padStart(2, "0")}:50` }));
  const people = [{ username: "tdent", firstName: "Teacher", lastName: "Dent", roles: { teacher: true } }];
  const pages = {
    queries: "WMC 4/JPA/(04) Queries (PRES).md",
    sse: "WMC 4/Backend/(02) SSE Chat (EXE).md",
    homework: "WMC 4/Backend/(03) First Backend 3 - Queries (HW).md",
  };
  const lessonOf = (plan, key) => plan.weeks.flatMap((week) => week.lessons).find((lesson) => lesson && `${lesson.date}|${lesson.period}` === key);
  const entryIds = async () => {
    const read = await call("get_lesson_plan", { lessonPlanId: lessonPlan });
    return read.semesters[0].lessons.map((lesson) => lesson.entries.map((entry) => entry.id));
  };

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-planned-"));
    corpus = fs.mkdtempSync(path.join(os.tmpdir(), "safelearn-mcp-planned-corpus-"));
    for (const file of Object.values(pages)) {
      fs.mkdirSync(path.dirname(path.join(corpus, file)), { recursive: true });
      fs.writeFileSync(path.join(corpus, file), "@@@ teacher\n# Page\n");
    }
    const log = console.log;
    console.log = () => {};
    try {
      await scanFiles("md/", corpus);
    } finally {
      console.log = log;
    }
    ({ db } = openDatabase(path.join(dir, "exam.sqlite")));
    const year = createYear(db, { name: "2030/31", startsOn: "2030-09-16", summerStartsOn: "2031-02-17", endsOn: "2031-07-04" });
    setCurrentYear(db, year.id);
    const klass = createClass(db, year.id, { name: "4bhif", students: [] });
    const weights = { onlineTests: 10, manualTests: 15, shortTests: 15, presentations: 15, projects: 15, participation: 15, homework: 15 };
    course = createCourse(db, klass.id, { subject: "WMC", language: "en", weights });
    enterTeacher(db, klass.id, "tdent");
    call = caller(examTools(db, { periods, directory: () => ({ people, state: "ready" }) }));
    frame = (name, args) => call(name, args, admin);
    await call("update_course", { courseId: course.id, lessons: [{ weekday: 1, period: 1 }, { weekday: 1, period: 4 }, { weekday: 1, period: 5 }] });
    const curriculum = await frame("set_curriculum", { name: "WMC 4", blocks: [{ grade: 4, semester: 1, title: "Backend", items: Object.values(pages).map((file) => ({ kind: "page", path: file })) }] });
    const written = await call("set_lesson_plan", {
      curriculumId: curriculum.id,
      name: "WMC 4", grade: 4,
      firstSemester: [
        { entries: [{ path: pages.queries }] },
        { entries: [{ text: "D" }] },
        { entries: [{ path: pages.sse }, { path: pages.homework }] },
        { entries: [{ text: "E" }] },
        { entries: [{ path: pages.homework, note: "Korrektur" }] },
        ...Array.from({ length: 6 }, (_, index) => ({ entries: [{ text: `L${index + 6}` }] })),
      ],
      secondSemester: [],
    });
    lessonPlan = written.id;
    await call("update_course", { courseId: course.id, curriculumId: curriculum.id, lessonPlanId: lessonPlan });
  });

  after(() => {
    setPlatform(null);
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(corpus, { recursive: true, force: true });
  });

  test("get_lesson_log names the planned homework, its due date and its planned due brick; the correction is a page", async () => {
    const read = await call("get_lesson_log", { courseId: course.id, from: "2030-09-16", to: "2030-09-29" });
    const third = lessonOf(read, "2030-09-16|5");
    assert.deepEqual(third.lessonPlan.map((entry) => [entry.name, entry.plannedHomework ?? null]), [
      ["SSE Chat", null],
      ["First Backend 3 - Queries", { path: pages.homework, title: "First Backend 3 - Queries", dueDate: "2030-09-23", candidates: [] }],
    ]);
    assert.deepEqual(lessonOf(read, "2030-09-23|5").plannedDue, [{ lessonPlanEntryId: third.lessonPlan[1].lessonPlanEntryId, path: pages.homework, title: "First Backend 3 - Queries", dueDate: "2030-09-23" }]);
    assert.deepEqual(lessonOf(read, "2030-09-23|4").lessonPlan.map((entry) => [entry.note, entry.plannedHomework ?? null]), [["Korrektur", null]]);
  });

  test("a shortened take-over counts as its lesson and creates no homework; with the planned homework it creates it", async () => {
    const [, , [sse, homework]] = await entryIds();
    const shortened = await call("set_lesson_log", { courseId: course.id, lessons: [{ date: "2030-09-16", period: 5, entries: [{ lessonPlanEntryId: sse }] }] });
    assert.deepEqual(shortened.homework, []);
    let read = await call("get_lesson_log", { courseId: course.id, from: "2030-09-16", to: "2030-09-29" });
    assert.equal(read.deviation.semesters[0].reached, 3);
    assert.deepEqual(lessonOf(read, "2030-09-16|1").lessonPlanLesson, { semester: 1, number: 4 });
    assert.equal(read.weeks.flatMap((week) => week.lessons).some((lesson) => lesson?.lessonPlan?.some((entry) => entry.plannedHomework)), false);
    assert.equal(lessonOf(read, "2030-09-16|5").entries[0].lessonPlanEntryId, sse);
    // Written anew with the planned homework.
    const taken = await call("set_lesson_log", { courseId: course.id, lessons: [{ date: "2030-09-16", period: 5, entries: [{ lessonPlanEntryId: sse }, { lessonPlanEntryId: homework }] }] });
    const [made] = db.prepare("SELECT id FROM assessment WHERE course_id = ? AND kind = 'homework'").all(course.id).map((row) => row.id);
    assert.deepEqual(taken.homework, [{ id: made, name: "First Backend 3 - Queries", dueDate: "2030-09-23" }]);
    await call("set_lesson_log", { courseId: course.id, lessons: [{ date: "2030-09-23", period: 4, entries: [{ path: pages.homework, note: "Korrektur" }] }] });
    read = await call("get_lesson_log", { courseId: course.id, from: "2030-09-16", to: "2030-09-29" });
    assert.deepEqual(lessonOf(read, "2030-09-16|5").entries.map((entry) => [entry.kind, entry.name, entry.role ?? null, entry.handoutPath ?? null]), [
      ["page", "SSE Chat", null, null],
      ["task", "First Backend 3 - Queries", "handout", pages.homework],
    ]);
    assert.deepEqual(lessonOf(read, "2030-09-23|4").entries[0].coveredByTask, { taskId: made, kind: "homework", name: "First Backend 3 - Queries" });
    assert.ok(lessonOf(read, "2030-09-23|5").entries.some((entry) => entry.kind === "task" && entry.role === "due" && entry.taskId === made));
  });

  test("refused: a homework handed out already, an entry sent twice, one of another lesson plan; nothing is stored", async () => {
    const [, , [sse, homework]] = await entryIds();
    const before = db.prepare("SELECT COUNT(*) AS n FROM plan_entry").get().n;
    const handedOut = await refusal(call("set_lesson_log", { courseId: course.id, lessons: [{ date: "2030-09-30", period: 1, entries: [{ lessonPlanEntryId: homework }] }] }));
    assert.equal(handedOut.status, 400);
    assert.match(handedOut.message, /First Backend 3 - Queries/);
    const twice = await refusal(call("set_lesson_log", { courseId: course.id, lessons: [{ date: "2030-09-30", period: 1, entries: [{ lessonPlanEntryId: sse }, { lessonPlanEntryId: sse }] }, { date: "2030-09-30", period: 4, entries: [{ lessonPlanEntryId: 999999 }] }] }));
    assert.deepEqual(twice.problems.map((problem) => problem.field), ["lessons[0].entries[1].lessonPlanEntryId", "lessons[1].entries[0].lessonPlanEntryId"]);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM plan_entry").get().n, before);
  });

  test("edit_lesson_plan keeps every other entry's id, and refuses all or nothing", async () => {
    const ids = await entryIds();
    const reached = async () => (await call("get_lesson_log", { courseId: course.id })).deviation.semesters[0].reached;
    const was = await reached();
    const refused = await refusal(call("edit_lesson_plan", { lessonPlanId: lessonPlan, operations: [{ op: "note", entryId: ids[2][0], note: "Teil 1" }, { op: "remove", entryId: 999999 }, { op: "addLesson", semester: 1 }] }));
    assert.deepEqual(refused.problems.map((problem) => problem.field), ["operations[1]"]);
    assert.deepEqual(await entryIds(), ids, "nothing changed");
    const edited = await call("edit_lesson_plan", { lessonPlanId: lessonPlan, operations: [{ op: "remove", entryId: ids[6][0] }, { op: "add", semester: 1, lesson: 7, text: "Review" }, { op: "note", entryId: ids[2][0], note: "Teil 1" }] });
    assert.deepEqual(edited.semesters[0].lessons[2].entries.map((entry) => [entry.id, entry.note]), [[ids[2][0], "Teil 1"], [ids[2][1], null]]);
    assert.deepEqual(edited.semesters[0].lessons[6].entries.map((entry) => entry.text), ["Review"]);
    assert.deepEqual(edited.semesters[0].lessons.map((lesson) => lesson.entries.length), [1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1]);
    assert.equal(await reached(), was, "the course is reached as far as before");
  });

  test("a homework by its hand-out day: due 7 days later and following; a date given stops it, an empty one follows again; the REPO_LINK warning", async () => {
    const following = await call("create_column", { courseId: course.id, kind: "homework", handout: pages.sse, visibleFrom: "2030-10-07" });
    assert.deepEqual([following.date, following.dueFollows], ["2030-10-14", true]);
    const typed = await call("create_column", { courseId: course.id, kind: "homework", date: "2030-10-16", handout: pages.sse, visibleFrom: "2030-10-07" });
    assert.deepEqual([typed.date, typed.dueFollows], ["2030-10-16", false]);
    const again = await call("update_column", { columnId: typed.id, date: "" });
    assert.deepEqual([again.date, again.dueFollows], ["2030-10-14", true]);
    assert.equal((await refusal(call("create_column", { courseId: course.id, kind: "homework", visibleFrom: "2030-10-07" }))).status, 400, "without a handout a homework needs its date");
    assert.equal("warnings" in again, false, "no warning for a course not bound");
    setPlatform({ id: "classroom50", label: "Classroom 50", capabilities: new Set() });
    db.prepare("INSERT INTO course_platform (course_id, platform, binding, updated_at) VALUES (?, 'classroom50', '{}', 'x')").run(course.id);
    const warned = await call("update_column", { columnId: typed.id, handout: pages.homework });
    assert.deepEqual(warned.warnings, ["handout does not use REPO_LINK"]);
    setPlatform(null);
  });

  test("a due brick moved over MCP sets the date, and `moved` names the project (brick-sets-date)", async () => {
    const project = { id: Number(db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (?, 'project', 'AlpinNetz', '2030-11-04', 'x')").run(course.id).lastInsertRowid) };
    await call("get_lesson_log", { courseId: course.id });
    const lessonOf = async (date, period) => (await call("get_lesson_log", { courseId: course.id, from: date, to: date })).weeks[0].lessons.find((lesson) => lesson?.period === period);
    assert.deepEqual((await lessonOf("2030-11-04", 5)).entries.map((entry) => [entry.taskId, entry.role]), [[project.id, "due"]]);
    const answer = await call("set_lesson_log", {
      courseId: course.id,
      lessons: [{ date: "2030-11-04", period: 5, entries: [] }, { date: "2030-11-11", period: 4, entries: [{ task: project.id, role: "due" }] }],
    });
    assert.deepEqual(answer.moved, [{ id: project.id, kind: "project", name: "AlpinNetz", visibleFrom: null, dueDate: "2030-11-11" }]);
    const shifted = await call("shift_lesson_log", { courseId: course.id, date: "2030-11-11", period: 4, direction: "push" });
    const { date: dueDate } = getColumn(db, project.id);
    assert.ok(dueDate > "2030-11-11", dueDate);
    assert.deepEqual(shifted.moved.map((item) => [item.id, item.dueDate]), [[project.id, dueDate]]);
    deleteColumn(db, project.id);
  });

  test("a due brick moved before the hand-out over MCP hands out in a lesson, and is refused without one (planning-anchors-checked)", async () => {
    const project = { id: Number(db.prepare("INSERT INTO assessment (course_id, kind, name, held_on, created_at) VALUES (?, 'project', 'DonauNetz', '2030-11-18', 'x')").run(course.id).lastInsertRowid) };
    setProjectPlannedStart(db, project.id, "2030-11-11");
    const log = async () => (await call("get_lesson_log", { courseId: course.id })).weeks.flatMap((week) => week.lessons.filter(Boolean));
    const standing = async (role) => (await log()).find((lesson) => lesson.entries.some((entry) => entry.taskId === project.id && entry.role === role));
    const lessons = (await log()).filter((lesson) => !lesson.cancelled);
    const moveDue = async (target) => {
      const from = await standing("due");
      return { courseId: course.id, lessons: [{ date: from.date, period: from.period, entries: [] }, { date: target.date, period: target.period, entries: [{ task: project.id, role: "due" }] }] };
    };
    const target = lessons.find((lesson) => lesson.date === "2030-11-11" && lesson.entries.length === 0);
    const answer = await call("set_lesson_log", await moveDue(target));
    const wanted = lessons.findLast((lesson) => lesson.date <= "2030-11-04").date;
    assert.deepEqual(answer.moved, [{ id: project.id, kind: "project", name: "DonauNetz", visibleFrom: wanted, dueDate: "2030-11-11" }]);
    assert.equal((await standing("handout")).date, wanted);
    // Onto the school year's first lesson: none is left before it to hand the project out.
    await assert.rejects(async () => call("set_lesson_log", await moveDue(lessons[0])), (error) => /DonauNetz/.test(error.message) && /No lesson before/.test(error.message));
    assert.deepEqual([(await standing("handout")).date, (await standing("due")).date, getColumn(db, project.id).date], [wanted, "2030-11-11", "2030-11-11"], "nothing stored");
    deleteColumn(db, project.id);
  });
});

describe("planned graded work over MCP (assessments-from-planning)", () => {
  let school;
  let units;
  let world;
  let call;
  // The frame of a curriculum - the curriculum, its blocks, the school's and the legal competences - is an admin's (class-curriculum).
  let frame;
  const blocksOf = (items) => [{ grade: 5, semester: 1, title: "Architecture", items }];

  before(async () => {
    world = await openPlanned();
    units = pool(world.db, 6);
    school = plannedSchool(world.db);
    enterTeacher(world.db, school.klass.id, "tdent");
    const tools = examTools(world.db, { periods: gradedPeriods, directory: () => ({ people: [], state: "ready" }) });
    const handled = caller(tools);
    // Through the schema as the endpoint reads it: a field it does not know is dropped before the handler.
    call = (name, args = {}) => handled(name, z.object(tools.find((tool) => tool.name === name).inputSchema).parse(args));
    frame = (name, args = {}) => handled(name, z.object(tools.find((tool) => tool.name === name).inputSchema).parse(args), admin);
  });

  after(() => world.close());

  const curriculum = () => call("get_curriculum", { curriculumId: school.curriculum.id });
  const itemsNow = async () => (await curriculum()).blocks[0].items;
  const lessonAt = async (date, period) => (await call("get_lesson_log", { courseId: school.course().id, from: date, to: date })).weeks.flatMap((week) => week.lessons).find((lesson) => lesson?.date === date && lesson.period === period);

  test("a curriculum is written with an online test and settings; what a rewrite does not send stays", async () => {
    const written = await frame("set_curriculum", {
      curriculumId: school.curriculum.id,
      name: "WMC 5",
      blocks: blocksOf([
        { kind: "page", path: gradedPages.homework, setup: { template: "htl/cdi" } },
        { kind: "page", path: gradedPages.shorttest },
        { kind: "onlinetest", title: "Architecture", categoryIds: [units.cqrs] },
      ]),
    });
    const [homework, , online] = written.blocks[0].items;
    assert.deepEqual([homework.graded, homework.setup.template], ["homework", "htl/cdi"]);
    assert.deepEqual([online.kind, online.title, online.setup.units.map((unit) => [unit.categoryId, unit.questions]), online.readiness.open.map((point) => point.key)], ["onlinetest", "Architecture", [[units.cqrs, 0]], ["questions-missing"]]);
    // As read, without settings.
    await frame("set_curriculum", { curriculumId: school.curriculum.id, name: "WMC 5", blocks: blocksOf([{ kind: "page", path: gradedPages.homework }, { kind: "page", path: gradedPages.shorttest }, { kind: "onlinetest", title: "Architecture" }]) });
    const [again, , onlineAgain] = await itemsNow();
    assert.equal(again.setup.template, "htl/cdi");
    assert.deepEqual([onlineAgain.setupId, onlineAgain.setup.units.map((unit) => unit.categoryId)], [online.setupId, [units.cqrs]]);
    const twice = await refusal(frame("set_curriculum", { curriculumId: school.curriculum.id, name: "WMC 5", blocks: blocksOf([{ kind: "onlinetest", title: "A" }, { kind: "onlinetest", title: "a" }]) }));
    assert.equal(twice.problems[0].field, "blocks[0].items[1]");
  });

  test("set_planned_setup changes one item's settings, a page's file among them", async () => {
    const online = (await itemsNow())[2];
    const changed = await call("set_planned_setup", { curriculumId: school.curriculum.id, setupId: online.setupId, durationMinutes: 15 });
    assert.deepEqual([changed.graded, changed.setup.durationMinutes, changed.setup.units.length], ["onlinetest", 15, 1]);
    const moved = await call("set_planned_setup", { curriculumId: school.curriculum.id, path: gradedPages.shorttest, newPath: gradedPages.test, durationMinutes: 50 });
    assert.deepEqual([moved.graded, moved.setup.durationMinutes], ["test", 50]);
    assert.equal((await itemsNow())[1].path, gradedPages.test);
    await call("set_planned_setup", { curriculumId: school.curriculum.id, path: gradedPages.test, newPath: gradedPages.shorttest, durationMinutes: null });
    const refused = await refusal(call("set_planned_setup", { curriculumId: school.curriculum.id, path: gradedPages.homework, durationMinutes: 10 }));
    assert.equal(refused.status, 400);
    assert.equal((await itemsNow())[0].setup.template, "htl/cdi");
  });

  test("competences are written as a whole and ticked for several items at once; a student's token is refused", async () => {
    const curriculumId = school.curriculum.id;
    const names = ["Explain", "Design", "Secure", "Synchronize"];
    const wanted = names.map((name, index) => ({ name, description: `Students can ${name.toLowerCase()}.`, semester: index < 2 ? "first" : "second", grade: 5 }));
    // Entering the official competences.
    const { competences, removed } = await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: wanted });
    assert.deepEqual([competences.map(({ number, name, description, semester, grade }) => ({ number, name, description, semester, grade })), removed], [wanted.map((entry, index) => ({ number: index + 1, ...entry })), []]);
    const ids = competences.map((each) => each.id);
    assert.equal((await call("list_curricula")).curricula.find((each) => each.id === curriculumId).competences, 4);

    // A tick the block does not cover: nothing is stored, and the refusal names the page, the competence and the block.
    const lineId = lineFor(world.db, curriculumId);
    const uncovered = await refusal(call("set_competence_ticks", { lineId, ticks: [{ path: gradedPages.homework, competences: [ids[1]] }] }));
    assert.deepEqual([uncovered.status, uncovered.problems.map((problem) => problem.field)], [400, ["ticks[0].competences"]]);
    assert.match(uncovered.problems[0].message, /Design.*CDI \(HW\)\.md.*Architecture/);
    assert.deepEqual((await itemsNow())[0].competences, [], "nothing is stored");
    // What a block covers: replaced as a whole; a competence the line does not hold and a block of another curriculum are refused.
    const blockId = (await curriculum()).blocks[0].id;
    const covered = await call("set_block_competences", { lineId, blockId, competences: ids });
    assert.deepEqual([covered.line, covered.blockId, covered.competences, covered.ticks, "cutLoose" in covered], [{ id: lineId, name: "Standard" }, blockId, ids, 0, false]);
    assert.deepEqual((await curriculum()).blocks[0].covers, ids);
    assert.equal((await refusal(call("set_block_competences", { lineId, blockId, competences: [9999] }))).status, 400);
    const strangeCurriculum = Number(world.db.prepare("INSERT INTO curriculum (name) VALUES ('POSE 5')").run().lastInsertRowid);
    const strangeBlock = Number(world.db.prepare("INSERT INTO curriculum_block (curriculum_id, grade, semester, position, title) VALUES (?, 5, 1, 0, 'Other')").run(strangeCurriculum).lastInsertRowid);
    assert.ok((await refusal(call("set_block_competences", { lineId, blockId: strangeBlock, competences: [] }))).status >= 400, "a block of another curriculum");
    assert.deepEqual((await curriculum()).blocks[0].covers, ids, "a refused write changes nothing");

    // Ticks: a page, an online test by its title, all or nothing.
    await call("set_competence_ticks", { lineId: lineFor(world.db, curriculumId), ticks: [{ path: gradedPages.homework, competences: [ids[1], ids[2]] }, { title: "Architecture", competences: [ids[3]] }] });
    assert.deepEqual((await itemsNow()).map((item) => item.competences), [[ids[1], ids[2]], [], [ids[3]]]);
    const forty = [{ path: gradedPages.shorttest, competences: [ids[0]] }, { path: "WMC 5/none (PRES).md", competences: [] }];
    const refused = await refusal(call("set_competence_ticks", { lineId: lineFor(world.db, curriculumId), ticks: forty }));
    assert.deepEqual([refused.status, refused.problems.map((problem) => problem.field)], [400, ["ticks[1].path"]]);
    assert.match(refused.problems[0].message, /WMC 5\/none/);
    assert.deepEqual((await itemsNow())[1].competences, [], "nothing is stored");
    const visited = world.db.prepare("SELECT ticks_from.written_via AS via FROM curriculum_item AS ticks_from WHERE path = ?").get(gradedPages.homework);
    assert.equal(visited.via, "mcp", "the write is recorded with its author");

    // Correcting a name keeps the ticks; the curriculum's content replaced leaves both.
    const entries = competences.map(({ id, name }) => ({ id, name }));
    const renamed = await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: entries.map((entry, index) => (index === 1 ? { ...entry, name: "Design anew" } : entry)) });
    assert.deepEqual(renamed.competences.map(({ id, name, semester }) => [id, name, semester])[1], [ids[1], "Design anew", "first"]);
    await frame("set_curriculum", { curriculumId, name: "WMC 5", blocks: blocksOf([{ kind: "page", path: gradedPages.homework }, { kind: "page", path: gradedPages.shorttest }, { kind: "onlinetest", title: "Architecture" }]) });
    assert.equal((await curriculum()).competences.length, 4);
    assert.deepEqual((await itemsNow()).map((item) => item.competences), [[ids[1], ids[2]], [], [ids[3]]]);

    // Refused as a whole, with every part named; one left out goes with its ticks.
    const bad = await refusal(frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: [{ name: "", semester: "third", grade: 5 }, { id: 9999, name: "x" }] }));
    assert.deepEqual([bad.status, bad.problems.map((problem) => problem.field)], [400, ["competences[0].name", "competences[0].semester", "competences[1].id"]]);
    const shorter = await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: [entries[0], entries[1], entries[3]] });
    assert.deepEqual(shorter.removed, [{ id: ids[2], name: "Secure", ticks: 1, pageTicks: 1, columnTicks: 0 }]);
    assert.deepEqual([shorter.line, (await curriculum()).blocks[0].covers], [{ id: lineId, name: "Standard" }, [ids[0], ids[1], ids[3]]], "its links went with it");
    assert.deepEqual((await itemsNow())[0].competences, [ids[1]]);
    // A link removed takes the ticks of the block's pages along and says how many.
    assert.deepEqual((({ competences: now, ticks }) => [now, ticks])(await call("set_block_competences", { lineId, blockId, competences: [ids[0], ids[3]] })), [[ids[0], ids[3]], 1]);
    assert.deepEqual((await itemsNow()).map((item) => item.competences), [[], [], [ids[3]]]);

    // Every tool that names competences, called with a student's token.
    const tools = examTools(world.db, { periods: gradedPeriods, directory: () => ({ people: [], state: "ready" }) });
    const asStudent = caller(tools);
    for (const [name, args] of [["get_curriculum", { curriculumId }], ["set_competences", { lineId, competences: [] }], ["set_block_competences", { lineId, blockId, competences: [] }], ["set_competence_ticks", { lineId, ticks: [] }]]) {
      assert.equal((await refusal(asStudent(name, args, student))).status, 403, name);
    }
    // Neither a line nor a class named, or both: refused as unclear.
    assert.equal((await refusal(frame("set_competences", { competences: [] }))).status, 400);
    assert.equal((await refusal(frame("set_competences", { lineId, classId: school.klass.id, curriculumId, competences: [] }))).status, 400);
    await call("set_competence_ticks", { lineId: lineFor(world.db, curriculumId), ticks: [{ path: gradedPages.homework, competences: [] }, { title: "Architecture", competences: [] }] });
    await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: [] });
  });

  test("legal competences: both levels read, written as a whole, competences split under one, the coverage in the gradebook", async () => {
    const curriculumId = school.curriculum.id;
    const courseId = school.course().id;
    const sentence = "Die Schülerinnen und Schüler können verteilte Systeme entwickeln und testen.";
    const source = "Anlage 1.10, BGBl. II Nr. 262/2015 idF 383/2021, 7. Semester";
    const names = ["Verteilte Systeme entwickeln und testen", "Sichere mobile Applikationen", "Ohne Kompetenz"];
    // The regulation's sentences, then completed with Lehrstoff and source: every id stays.
    const first = await frame("set_legal_competences", { curriculumId, legalCompetences: [{ name: names[0], description: sentence, grade: 5 }, { name: names[1], semester: "second", grade: 5 }, { name: names[2], semester: "year", grade: 5 }] });
    assert.deepEqual([first.legalCompetences.map(({ number, name, description, semester }) => [number, name, description, semester]), first.removed], [[["5.1", names[0], sentence, "first"], ["5.2", names[1], "", "second"], ["5.3", names[2], "", "year"]], []]);
    const [l1, l2, l3] = first.legalCompetences.map((each) => each.id);
    assert.equal(world.db.prepare("SELECT written_via FROM legal_competence WHERE id = ?").get(l1).written_via, "mcp", "the write is recorded with its author");
    const { competences: one } = await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: [{ name: names[0], legalId: l1 }] });
    const architecture = (await curriculum()).blocks[0].id;
    await call("set_block_competences", { lineId: lineFor(world.db, curriculumId), blockId: architecture, competences: [one[0].id] });
    await call("set_competence_ticks", { lineId: lineFor(world.db, curriculumId), ticks: [{ path: gradedPages.homework, competences: [one[0].id] }] });
    const completed = await frame("set_legal_competences", { curriculumId, legalCompetences: first.legalCompetences.map(({ id, name }) => ({ id, name, subjectMatter: `Lehrstoff ${name}`, source })) });
    assert.deepEqual(completed.legalCompetences.map(({ id, description, subjectMatter, source: from }) => [id, description, subjectMatter, from])[0], [l1, sentence, `Lehrstoff ${names[0]}`, source]);
    assert.deepEqual((await call("list_curricula")).curricula.find((each) => each.id === curriculumId).legalCompetences, 3);

    // Splitting legal competence 1, after the teacher agreed: the existing competence keeps its tick, three are new.
    const split = await frame("set_competences", {
      lineId: lineFor(world.db, curriculumId),
      competences: [{ id: one[0].id, name: "Backend und REST entwickeln", legalId: l1 }, { name: "Datenanbindung mit JPA", legalId: l1 }, { name: "Deployment", legalId: l1 }, { name: "Testen und Analysieren", legalId: l1 }, { name: "Teamarbeit", grade: 5 }, { name: "OIDC", legalId: l2 }],
    });
    assert.deepEqual(split.competences.map(({ label, legalId, name, number }) => [label, legalId, name, number]), [
      ["5.1.1", l1, "Backend und REST entwickeln", 1],
      ["5.1.2", l1, "Datenanbindung mit JPA", 2],
      ["5.1.3", l1, "Deployment", 3],
      ["5.1.4", l1, "Testen und Analysieren", 4],
      ["5.2.1", l2, "OIDC", 5],
      ["5.–.1", null, "Teamarbeit", 6],
    ]);
    const ids = split.competences.map((each) => each.id);
    assert.deepEqual((await itemsNow())[0].competences, [ids[0]], "the one that existed keeps its tick");
    const read = await curriculum();
    assert.deepEqual(read.legalCompetences.map(({ id, number, name, semester }) => [id, number, name, semester]), [[l1, "5.1", names[0], "first"], [l2, "5.2", names[1], "second"], [l3, "5.3", names[2], "year"]]);
    assert.deepEqual(read.competences.map(({ id, label, legalId }) => [id, label, legalId]), split.competences.map(({ id, label, legalId }) => [id, label, legalId]));

    // An old call, without any legalId: names and the order within the groups follow it, every link stays.
    const entries = split.competences.map(({ id, name }) => ({ id, name }));
    const old = await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: [entries[1], entries[0], ...entries.slice(2)] });
    assert.deepEqual(old.competences.map(({ id, label }) => [id, label]).slice(0, 2), [[ids[1], "5.1.1"], [ids[0], "5.1.2"]]);
    await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: entries });
    // Unlinking with null; a legal competence of another curriculum refuses the whole call and names the entry.
    const unlinked = await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: entries.map((entry, index) => (index === 3 ? { ...entry, legalId: null } : entry)) });
    assert.deepEqual(unlinked.competences.map(({ id, label }) => [id, label]).slice(-2), [[ids[3], "5.–.1"], [ids[5], "5.–.2"]], "in the order sent within the group");
    await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: entries.map((entry, index) => (index === 3 ? { ...entry, legalId: l1 } : entry)) });
    const otherId = Number(world.db.prepare("INSERT INTO curriculum (name) VALUES ('WMC 4 other')").run().lastInsertRowid);
    const foreign = (await frame("set_legal_competences", { curriculumId: otherId, legalCompetences: [{ name: "x", grade: 4 }] })).legalCompetences[0].id;
    const refused = await refusal(frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: entries.map((entry, index) => (index === 0 ? { ...entry, legalId: foreign } : entry)) }));
    assert.deepEqual([refused.status, refused.problems.map((problem) => problem.field)], [400, ["competences[0].legalId"]]);
    const bad = await refusal(frame("set_legal_competences", { curriculumId, legalCompetences: [{ id: l1, name: "" }, { id: foreign, name: "y", semester: "third" }, { name: "z", grade: 5, source: "x".repeat(301) }] }));
    assert.deepEqual([bad.status, bad.problems.map((problem) => problem.field)], [400, ["legalCompetences[0].name", "legalCompetences[1].id", "legalCompetences[1].semester", "legalCompetences[2].source"]]);
    assert.equal((await curriculum()).legalCompetences.length, 3, "nothing is stored");

    // The gradebook: coverage for the course and per student, no grade and no percentage; the id of a legal competence is no competence.
    // create_column's schema is no plain shape, so it is called past the parse of `call`.
    const direct = caller(examTools(world.db, { periods: gradedPeriods, directory: () => ({ people: [], state: "ready" }) }));
    const column = await direct("create_column", { courseId, kind: "homework", date: "2036-10-06", name: "CDI", competences: [ids[0], ids[1]] });
    await call("set_results", { columnId: column.id, results: [{ username: "if150001", percent: 80 }] });
    const sheet = await call("get_gradebook", { courseId, semester: "ws" });
    assert.deepEqual(sheet.legalCompetences.map(({ id, number, name, description, subjectMatter, source: from, semester }) => [id, number, name, description, subjectMatter, from, semester])[0], [l1, "5.1", names[0], sentence, `Lehrstoff ${names[0]}`, source, "first"]);
    assert.deepEqual(sheet.competences.map(({ label, legalId }) => [label, legalId]), [["5.1.1", l1], ["5.1.2", l1], ["5.1.3", l1], ["5.1.4", l1], ["5.2.1", l2], ["5.–.1", null]]);
    const some = { id: l1, state: "some", assessed: [ids[0], ids[1]], open: [ids[2], ids[3]] };
    assert.deepEqual(sheet.legalCoverage, { course: [some, { id: l2, state: "none", assessed: [], open: [ids[4]] }, { id: l3, state: "empty", assessed: [], open: [] }], students: { if150001: [some, { id: l2, state: "none", assessed: [], open: [ids[4]] }, { id: l3, state: "empty", assessed: [], open: [] }] } });
    assert.doesNotMatch(JSON.stringify(sheet.legalCoverage), /percent|grade|fraction/);
    const without = await call("get_gradebook", { courseId, semester: "ws", students: false });
    assert.deepEqual([without.legalCoverage, without.students], [{ course: sheet.legalCoverage.course }, undefined], "without students the course's coverage alone");
    const legalTick = await refusal(call("update_column", { columnId: column.id, competences: [l1] }));
    assert.deepEqual([legalTick.status, /ompetence/.test(legalTick.message)], [400, true]);
    assert.equal((await refusal(call("set_competence_ticks", { lineId: lineFor(world.db, curriculumId), ticks: [{ path: gradedPages.homework, competences: [l1] }] }))).status, 400);

    // One left out: removed, named with its four competences, which keep every tick.
    const shorter = await frame("set_legal_competences", { curriculumId, legalCompetences: completed.legalCompetences.filter((each) => each.id !== l1).map(({ id, name }) => ({ id, name })) });
    assert.deepEqual(shorter.removed.map(({ id, name, competences }) => [id, name, competences.map((each) => each.id)]), [[l1, names[0], ids.slice(0, 4)]]);
    assert.deepEqual((await curriculum()).competences.map(({ label }) => label), ["5.1.1", "5.–.1", "5.–.2", "5.–.3", "5.–.4", "5.–.5"]);
    assert.deepEqual((await itemsNow())[0].competences, [ids[0]]);
    assert.deepEqual((await call("get_gradebook", { courseId, semester: "ws", students: false })).columns.find((each) => each.id === column.id).competences.own, [ids[0], ids[1]]);

    // A student's token.
    assert.equal((await refusal(direct("set_legal_competences", { curriculumId, legalCompetences: [] }, student))).status, 403);
    await call("delete_column", { columnId: column.id, results: 1, notes: 0 });
    await call("set_competence_ticks", { lineId: lineFor(world.db, curriculumId), ticks: [{ path: gradedPages.homework, competences: [] }] });
    await frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: [] });
    await frame("set_legal_competences", { curriculumId, legalCompetences: [] });
  });

  test("a lesson plan holds an online test by the curriculum's item, written whole or by one operation", async () => {
    const online = (await itemsNow())[2];
    await call("set_lesson_plan", { lessonPlanId: school.lp, firstSemester: [{ entries: [{ path: gradedPages.shorttest }] }, { entries: [{ itemId: online.id }] }], secondSemester: [] });
    const entry = (await call("get_lesson_plan", { lessonPlanId: school.lp })).semesters[0].lessons[1].entries[0];
    assert.deepEqual([entry.kind, entry.title, entry.setupId, entry.itemId, entry.graded, entry.readiness.ready], ["onlinetest", "Architecture", online.setupId, online.id, "onlinetest", false]);
    const edited = await call("edit_lesson_plan", { lessonPlanId: school.lp, operations: [{ op: "remove", entryId: entry.id }, { op: "add", semester: 1, lesson: 2, setupId: online.setupId }] });
    assert.deepEqual(edited.semesters[0].lessons[1].entries.map((each) => [each.kind, each.setupId]), [["onlinetest", online.setupId]]);
  });

  test("the lesson log names the units of an online test without questions; taken over it waits, and is kept as read", async () => {
    const shown = await lessonAt(mondays[0], 4);
    const [ghost] = shown.lessonPlan;
    const unitsRead = [{ categoryId: units.cqrs, name: "WMC 5 / Architecture / (02) CQRS", questions: 0 }];
    assert.deepEqual([ghost.planned.kind, ghost.planned.readiness.open.map((point) => point.key), ghost.planned.units], ["onlinetest", ["questions-missing"], unitsRead]);
    const [shorttest] = (await lessonAt(mondays[0], 1)).lessonPlan;
    assert.deepEqual([shorttest.planned.kind, shorttest.planned.readiness.ready, "units" in shorttest.planned], ["shorttest", true, false]);
    const taken = await call("set_lesson_log", {
      courseId: school.course().id,
      lessons: [
        { date: mondays[0], period: 1, entries: [{ lessonPlanEntryId: shorttest.lessonPlanEntryId }] },
        { date: mondays[0], period: 4, entries: [{ lessonPlanEntryId: ghost.lessonPlanEntryId }] },
      ],
    });
    assert.deepEqual(taken.created.map((item) => [item.kind, item.date]), [["shorttest", mondays[0]]]);
    assert.equal(taken.waiting.length, 1);
    assert.match(JSON.stringify(taken.waiting), /questions-missing/);
    const waiting = (await lessonAt(mondays[0], 4)).entries[0];
    assert.deepEqual([waiting.kind, waiting.waiting.key, waiting.planned.units], ["planned", "questions-missing", unitsRead]);
    await call("set_lesson_log", { courseId: school.course().id, lessons: [{ date: mondays[0], period: 4, entries: [{ text: "Revision" }, { waitingEntryId: waiting.id }] }] });
    assert.deepEqual((await lessonAt(mondays[0], 4)).entries.map((entry) => entry.kind), ["text", "planned"]);
  });

  test("a created online test's sitting carries its type, what is missing and its units", async () => {
    addQuestions(world.db, units.cqrs, 12);
    const entry = (await lessonAt(mondays[0], 4)).entries[1];
    // Dropped and taken over anew, now with questions.
    await call("set_lesson_log", { courseId: school.course().id, lessons: [{ date: mondays[0], period: 4, entries: [] }] });
    const weeks = (await call("get_lesson_log", { courseId: school.course().id })).weeks.flatMap((week) => week.lessons).filter(Boolean);
    const lesson = weeks.find((each) => each.lessonPlan?.some((item) => item.planned?.kind === "onlinetest"));
    assert.ok(lesson, "the lesson plan shows it again");
    const taken = await call("set_lesson_log", { courseId: school.course().id, lessons: [{ date: lesson.date, period: lesson.period, entries: [{ lessonPlanEntryId: lesson.lessonPlan[0].lessonPlanEntryId }] }] });
    assert.deepEqual([taken.created.map((item) => item.kind), taken.waiting], [["onlinetest"], []]);
    const [sitting] = (await lessonAt(lesson.date, lesson.period)).sittings;
    assert.deepEqual([sitting.graded, sitting.units.map((unit) => [unit.categoryId, unit.questions])], ["onlinetest", [[units.cqrs, 12]]]);
    assert.equal(entry.planned.kind, "onlinetest");
  });
});

describe("grades over MCP (subject-curriculum)", () => {
  let school;
  let world;
  let call;
  // The frame of a curriculum - the curriculum, its blocks, the school's and the legal competences - is an admin's (class-curriculum).
  let frame;
  let asOther;
  const k8s = { pods: "TOPICS/WMC 4/(02) Kubernetes/(01) Pods (PRES).md", homework: "TOPICS/WMC 4/(02) Kubernetes/(02) Deployments (HW).md" };

  before(async () => {
    world = await openPlanned();
    for (const file of Object.values(k8s)) world.write(file, "# Page\n\nSome work to do.\n");
    await world.rescan();
    school = plannedSchool(world.db);
    enterTeacher(world.db, school.klass.id, "tdent");
    const tools = examTools(world.db, { periods: gradedPeriods, directory: () => ({ people: [], state: "ready" }) });
    const handled = caller(tools);
    // Through the schema as the endpoint reads it; one that is no plain shape parses itself.
    const parsed = (name, args) => {
      const schema = tools.find((tool) => tool.name === name).inputSchema;
      return typeof schema.parse === "function" ? schema.parse(args) : z.object(schema).parse(args);
    };
    call = (name, args = {}) => handled(name, parsed(name, args));
    frame = (name, args = {}) => handled(name, parsed(name, args), admin);
    asOther = (name, args = {}) => handled(name, parsed(name, args), otherTeacher);
  });

  after(() => world.close());

  test("set_curriculum takes a grade for each block and refuses a block without one; get_curriculum and list_curricula name the grades", async () => {
    const curriculumId = school.curriculum.id;
    const blocks = [
      { grade: 5, semester: 1, title: "Architecture", items: [{ kind: "page", path: gradedPages.homework }] },
      { grade: 4, semester: 2, title: "Kubernetes", items: [{ kind: "page", path: k8s.pods }, { kind: "page", path: k8s.homework }] },
    ];
    const refused = await refusal(frame("set_curriculum", { curriculumId, name: "WMC", blocks: [blocks[0], { semester: 1, title: "No grade", items: [] }] }));
    assert.deepEqual([refused.status, refused.problems.map((problem) => problem.field)], [400, ["blocks[1].grade"]]);
    assert.equal((await call("get_curriculum", { curriculumId })).name, "WMC 5", "nothing is written");
    const written = await frame("set_curriculum", { curriculumId, name: "WMC", blocks });
    assert.deepEqual(written.blocks.map((block) => [block.grade, block.semester, block.title]), [[4, 2, "Kubernetes"], [5, 1, "Architecture"]]);
    assert.deepEqual((await call("list_curricula")).curricula.find((each) => each.id === curriculumId).grades, [4, 5]);

    // The frame is an admin's (class-curriculum): a teacher's write passes while it changes items alone, and is refused with each part of the frame it would change.
    const filled = await call("set_curriculum", { curriculumId, name: "WMC", blocks: [{ ...blocks[0], items: [...blocks[0].items, { kind: "text", text: "Recap" }] }, blocks[1]] });
    assert.deepEqual(filled.blocks.map((block) => [block.id, block.title, block.items.length]), [[written.blocks[0].id, "Kubernetes", 2], [written.blocks[1].id, "Architecture", 2]]);
    const frameOf = async (args) => (({ status, problems }) => [status, problems.map((problem) => problem.field)])(await refusal(call("set_curriculum", args)));
    assert.deepEqual(await frameOf({ curriculumId, name: "WMC 5", fullName: "Web- und Mobile Computing", blocks: [{ ...blocks[0], title: "Architektur" }, blocks[1]] }), [403, ["name", "fullName", "blocks[0]"]]);
    assert.deepEqual(await frameOf({ curriculumId, name: "WMC", blocks: [blocks[0]] }), [403, ["blocks"]]);
    assert.deepEqual(await frameOf({ curriculumId, name: "WMC", blocks: [blocks[0], { ...blocks[1], semester: 1 }] }), [403, ["blocks[1]"]]);
    assert.equal((await refusal(call("set_curriculum", { name: "POSE", blocks: [] }))).status, 403, "creating one");
    for (const [name, args] of [["set_legal_competences", { curriculumId, legalCompetences: [] }], ["delete_curriculum", { curriculumId }], ["rename_curriculum", { curriculumId, name: "WMC 5" }], ["set_default_line", { curriculumId, lineId: null }]]) assert.equal((await refusal(call(name, args))).status, 403, name);
    // The competences are the line's: who does not own it is refused, and the refusal names its owners.
    const notOwner = await refusal(asOther("set_competences", { lineId: lineFor(world.db, curriculumId), competences: [] }));
    assert.deepEqual([notOwner.status, /tdent/.test(notOwner.message)], [403, true]);
    const after = await call("get_curriculum", { curriculumId });
    assert.deepEqual([after.name, after.fullName, after.blocks.map((block) => [block.grade, block.semester, block.title, block.items.length])], ["WMC", "", [[4, 2, "Kubernetes", 2], [5, 1, "Architecture", 2]]], "a refused write changes nothing");
    const named = await frame("set_curriculum", { curriculumId, name: "WMC", fullName: "Web- und Mobile Computing", blocks });
    assert.deepEqual([named.fullName, named.blocks.map((block) => block.items.length)], ["Web- und Mobile Computing", [2, 1]]);
  });

  test("the regulation entered in one call over the grades 1 to 5; competences with their grade, taughtGrade and shift; one grade read alone", async () => {
    const curriculumId = school.curriculum.id;
    const twelve = [1, 1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5].map((grade, index) => ({ name: `Legal ${index + 1}`, grade, semester: index % 2 === 0 ? "first" : "second" }));
    const { legalCompetences } = await frame("set_legal_competences", { curriculumId, legalCompetences: twelve });
    assert.deepEqual(legalCompetences.map((each) => each.number), ["1.1", "1.2", "2.1", "2.2", "3.1", "3.2", "4.1", "4.2", "4.3", "5.1", "5.2", "5.3"]);
    assert.deepEqual(legalCompetences.map((each) => [each.grade, each.semester, each.taughtGrade, each.taughtSemester]).slice(-1), [[5, "second", null, null]]);
    const five = legalCompetences.find((each) => each.number === "5.1");
    const { competences } = await frame("set_competences", {
      lineId: lineFor(world.db, curriculumId),
      competences: [{ name: "Explain", legalId: five.id }, { name: "Design", legalId: five.id }, { name: "Run on Kubernetes", legalId: five.id, grade: 4 }, { name: "Teamwork", grade: 4 }],
    });
    assert.deepEqual(competences.map(({ label, grade, taughtGrade, shift }) => [label, grade, taughtGrade, shift]), [["5.1.1", null, 5, null], ["5.1.2", null, 5, null], ["5.1.3", 4, 4, "forward"], ["4.–.1", 4, 4, null]]);
    const refused = await refusal(frame("set_competences", { lineId: lineFor(world.db, curriculumId), competences: [...competences.map(({ id, name }) => ({ id, name })), { name: "No grade" }] }));
    assert.deepEqual(refused.problems.map((problem) => problem.field), ["competences[4].grade"]);
    // One grade, as its page shows it.
    await call("set_lesson_plan", { curriculumId, name: "WMC 4", grade: 4, firstSemester: [], secondSemester: [] });
    const four = await call("get_curriculum", { curriculumId, grade: 4 });
    assert.deepEqual([four.grade, four.blocks.map((block) => block.title), four.lessonPlans.map((each) => [each.name, each.grade])], [4, ["Kubernetes"], [["WMC 4", 4]]]);
    assert.deepEqual(four.competences.map(({ label, taughtGrade, shift }) => [label, taughtGrade, shift]), [["5.1.3", 4, "forward"], ["4.–.1", 4, null]]);
    assert.deepEqual((await call("get_curriculum", { curriculumId })).lessonPlans.map((each) => [each.name, each.grade]), [["WMC 4", 4], ["WMC 5", 5]]);
    assert.deepEqual((await call("list_lesson_plans", { curriculumId })).map((each) => [each.name, each.grade]), [["WMC 4", 4], ["WMC 5", 5]]);
    assert.equal((await refusal(call("set_lesson_plan", { curriculumId, name: "No grade", firstSemester: [], secondSemester: [] }))).status, 400);
    // A legal competence assigned to another grade and semester, and taken back.
    const assign = (taught) => frame("set_legal_competences", { curriculumId, legalCompetences: legalCompetences.map(({ id, name }) => (id === five.id ? { id, name, ...taught } : { id, name })) });
    const assigned = (await assign({ taughtGrade: 4, taughtSemester: "year" })).legalCompetences.find((each) => each.id === five.id);
    assert.deepEqual([assigned.number, assigned.grade, assigned.taughtGrade, assigned.taughtSemester], ["5.1", 5, 4, "year"]);
    assert.deepEqual((await assign({ taughtGrade: null })).legalCompetences.find((each) => each.id === five.id).taughtGrade, null);
    assert.equal((await refusal(frame("set_legal_competences", { curriculumId, legalCompetences: [{ name: "No grade" }] }))).status, 400);
  });

  test("get_course names the course's grade; set_course_blocks is gone: set_class_block places a block for the class, and get_lesson_log names it; a course or class the teacher does not see is not found", async () => {
    const courseId = school.course().id;
    const classId = school.klass.id;
    const curriculumId = school.curriculum.id;
    const kubernetes = (await call("get_curriculum", { curriculumId })).blocks.find((block) => block.title === "Kubernetes");
    const course = await call("get_course", { courseId });
    assert.deepEqual([course.grade, course.curriculum.lessonPlans.map((each) => each.name)], [5, ["WMC 5"]]);
    const before = await call("get_lesson_log", { courseId, from: mondays[0], to: mondays[0] });
    assert.deepEqual([before.takenIn, before.movedIn, before.moved, before.classBoard], [undefined, [], [], null], "a class without a study programme has no board");
    // Taking a block in for one course is no tool any more.
    assert.equal(examTools(world.db, { periods: gradedPeriods }).find((tool) => tool.name === "set_course_blocks"), undefined);
    // 5AHIF belongs to the programme its name ends in, which an admin writes; WMC is taught there in the grades 4 and 5.
    assert.equal((await refusal(call("set_programme", { name: "Informatik", code: "hif", subjects: [{ curriculumId, lessons: [0, 0, 0, 2, 2] }] }))).status, 403);
    const programme = await frame("set_programme", { name: "Informatik", code: "hif", subjects: [{ curriculumId, lessons: [0, 0, 0, 2, 2] }] });
    assert.deepEqual([programme.code, programme.subjects.map((subject) => [subject.curriculumId, subject.lessons])], ["hif", [[curriculumId, [0, 0, 0, 2, 2]]]]);
    // A teacher who sees the class places a block of a subject the timetable names them in.
    assert.equal((await refusal(call("set_class_block", { classId, blockId: kubernetes.id, grade: 5, semester: 1 }))).status, 403, "not in the timetable of the subject");
    enterLessons(world.db, courseId, "tdent", [{ weekday: 1, period: 1 }], gradedPeriods);
    const placed = await call("set_class_block", { classId, blockId: kubernetes.id, grade: 5, semester: 1 });
    assert.deepEqual(placed.block, { id: kubernetes.id, title: "Kubernetes", grade: 5, semester: 1, label: "5 WS", school: { grade: 4, semester: 2, label: "4 SS" }, moved: true, offered: false, used: true });
    const log = await call("get_lesson_log", { courseId, from: mondays[0], to: mondays[0] });
    assert.deepEqual([log.grade, log.movedIn.map((each) => [each.blockId, each.title, each.grade, each.semester, each.school, each.by]), log.moved], [5, [[kubernetes.id, "Kubernetes", 5, 1, { grade: 4, semester: 2 }, "tdent"]], []]);
    assert.deepEqual(log.classBoard, { classId, href: `/exam/classes/${classId}/curriculum` });
    assert.equal((await call("get_curriculum", { curriculumId })).blocks.find((block) => block.id === kubernetes.id).grade, 4, "the school's standard is as it was");
    const own = (await call("get_curriculum", { curriculumId })).blocks.find((block) => block.title === "Architecture");
    assert.equal((await call("set_class_block", { classId, blockId: own.id, grade: 5, semester: 1 })).block.moved, false, "the school's place is no departure");
    assert.equal((await refusal(call("set_class_block", { classId, blockId: kubernetes.id, grade: 3, semester: 1 }))).status, 400, "a grade the programme names no lessons for");
    assert.equal((await refusal(call("set_class_block", { classId, blockId: kubernetes.id }))).status, 400);
    assert.equal((await refusal(asOther("set_class_block", { classId, blockId: kubernetes.id, grade: 5, semester: 2 }))).status, 404);
    assert.equal((await refusal(asOther("get_lesson_log", { courseId, from: mondays[0], to: mondays[0] }))).status, 404);
    assert.equal((await refusal(caller(examTools(world.db, { periods: gradedPeriods, directory: () => ({ people: [], state: "ready" }) }))("set_class_block", { classId, blockId: kubernetes.id, grade: 5, semester: 2 }, student))).status, 403);
    assert.deepEqual((await call("set_class_block", { classId, blockId: kubernetes.id, school: true })).block.moved, false);
    assert.deepEqual((await call("get_lesson_log", { courseId, from: mondays[0], to: mondays[0] })).movedIn, []);
    // A lesson plan of another grade is refused for the course.
    const four = (await call("list_lesson_plans", { curriculumId: school.curriculum.id })).find((each) => each.grade === 4);
    assert.equal((await refusal(call("update_course", { courseId, lessonPlanId: four.id }))).status, 400);
  });
});

describe("lines over MCP (curriculum-lines)", () => {
  let school;
  let world;
  let tools;
  let call;
  let frame;
  let asOther;
  let asStudent;
  let curriculumId;
  let classId;
  let standard;
  const blockOf = async (title) => (await call("get_curriculum", { curriculumId })).blocks.find((block) => block.title === title);
  const status = async (promise) => (await refusal(promise)).status;

  before(async () => {
    world = await openPlanned();
    school = plannedSchool(world.db, { items: [{ kind: "page", path: gradedPages.homework }] });
    enterTeacher(world.db, school.klass.id, "tdent");
    curriculumId = school.curriculum.id;
    classId = school.klass.id;
    tools = examTools(world.db, { periods: gradedPeriods, directory: () => ({ people: [{ username: "tdent", firstName: "Teacher", lastName: "Dent" }], state: "ready" }) });
    const handled = caller(tools);
    const parsed = (name, args) => {
      const schema = tools.find((tool) => tool.name === name).inputSchema;
      return typeof schema.parse === "function" ? schema.parse(args) : z.object(schema).parse(args);
    };
    call = (name, args = {}) => handled(name, parsed(name, args));
    frame = (name, args = {}) => handled(name, parsed(name, args), admin);
    asOther = (name, args = {}) => handled(name, parsed(name, args), otherTeacher);
    asStudent = (name, args = {}) => handled(name, parsed(name, args), student);
    await frame("set_curriculum", {
      curriculumId,
      name: "WMC",
      blocks: [
        { grade: 5, semester: 1, title: "Architecture", items: [{ kind: "page", path: gradedPages.homework }] },
        { grade: 4, semester: 2, title: "Kubernetes", items: [] },
      ],
    });
    await frame("set_programme", { name: "Informatik", code: "hif", subjects: [{ curriculumId, lessons: [0, 0, 0, 2, 2] }] });
    enterLessons(world.db, school.course().id, "tdent", [{ weekday: 1, period: 1 }], gradedPeriods);
  });

  after(() => world.close());

  test("lines are listed, created, copied, renamed, given owners and deleted; a line in use and the default line stay; an admin alone sets the default", async () => {
    assert.deepEqual(await call("list_lines", { curriculumId }), { lines: [], defaultLineId: null });
    // Without a line a curriculum holds no competences, and a write that names none is refused as unclear.
    assert.deepEqual((({ line, lines, competences }) => [line, lines, competences])(await call("get_curriculum", { curriculumId })), [null, [], []]);
    assert.equal(await status(frame("set_competences", { curriculumId, competences: [{ name: "Explain", grade: 5 }] })), 400);

    // A first line: the caller becomes its owner.
    const created = await call("create_line", { curriculumId, name: "Standard" });
    standard = created.id;
    assert.deepEqual(
      [created.name, created.curriculum, created.owners, created.copiedFrom, created.default, created.competences, created.movedBlocks, created.classes],
      ["Standard", { id: curriculumId, name: "WMC" }, [{ username: "tdent", name: "Dent Teacher" }], null, false, 0, 0, []]
    );
    assert.equal(await status(call("create_line", { curriculumId, name: "standard" })), 409, "a name taken within the curriculum");
    assert.equal(await status(call("create_line", { curriculumId, name: "" })), 400);

    // The default line is an admin's to set; every class that chose none follows it.
    assert.equal(await status(call("set_default_line", { curriculumId, lineId: standard })), 403);
    assert.deepEqual(await frame("set_default_line", { curriculumId, lineId: standard }), { curriculumId, defaultLineId: standard });
    const { competences } = await call("set_competences", { lineId: standard, competences: [{ name: "Explain", grade: 5 }, { name: "Design", grade: 5 }] });
    const ids = competences.map((each) => each.id);
    const architecture = await blockOf("Architecture");
    await call("set_block_competences", { lineId: standard, blockId: architecture.id, competences: ids });
    await call("set_competence_ticks", { lineId: standard, ticks: [{ path: gradedPages.homework, competences: [ids[0]] }] });
    assert.deepEqual((({ lines, defaultLine, competences: count }) => [lines, defaultLine, count])((await call("list_curricula")).curricula.find((each) => each.id === curriculumId)), [1, { id: standard, name: "Standard" }, 2]);

    // A line for a colleague: a copy holds what the line holds, under the same ids, and is the caller's.
    const copy = await asOther("create_line", { curriculumId, name: "Maier", copyOf: standard });
    assert.deepEqual([copy.owners.map((owner) => owner.username), copy.copiedFrom, copy.competences, copy.default], [["tother"], { id: standard, name: "Standard" }, 2, false]);
    const copied = await call("get_curriculum", { curriculumId, lineId: copy.id });
    assert.deepEqual([copied.line.id, copied.line.may, copied.competences.map((each) => each.id), copied.blocks.find((block) => block.id === architecture.id).covers, copied.blocks.find((block) => block.id === architecture.id).items[0].competences], [copy.id, false, ids, ids, [ids[0]]]);
    // Changing the copy changes nothing in the line it was copied from.
    await asOther("set_competences", { lineId: copy.id, competences: [{ id: ids[0], name: "Explain anew" }, { id: ids[1], name: "Design" }] });
    assert.deepEqual((await call("get_curriculum", { curriculumId })).competences.map((each) => each.name), ["Explain", "Design"], "read without a line or class: the default line");

    // Name and owners: the line's owners and an admin; anybody else is refused, and the refusal names the owners.
    const notMine = await refusal(asOther("update_line", { lineId: standard, name: "Mine" }));
    assert.deepEqual([notMine.status, /Dent Teacher/.test(notMine.message)], [403, true]);
    for (const [name, args] of [["set_competences", { lineId: standard, competences: [] }], ["set_block_competences", { lineId: standard, blockId: architecture.id, competences: [] }], ["set_competence_ticks", { lineId: standard, ticks: [] }], ["set_line_block", { lineId: standard, blockId: architecture.id, school: true }], ["delete_line", { lineId: standard }]]) {
      const refused = await refusal(asOther(name, args));
      assert.deepEqual([refused.status, /Dent Teacher/.test(refused.message)], [403, true], name);
    }
    const shared = await asOther("update_line", { lineId: copy.id, name: "Maier und Dent", owners: ["tother", "tdent"] });
    assert.deepEqual([shared.name, shared.owners.map((owner) => owner.username).sort()], ["Maier und Dent", ["tdent", "tother"]]);
    assert.equal(await status(asOther("update_line", { lineId: copy.id, name: "Standard" })), 409);
    assert.equal(await status(asOther("update_line", { lineId: copy.id, owners: [] })), 409, "an owner leaves no line without an owner");
    assert.equal((await call("update_line", { lineId: copy.id, name: "Maier" })).name, "Maier", "every owner changes it");

    // Listing: the default line with the classes that follow it, as far as the caller sees them.
    const listed = await call("list_lines", { curriculumId });
    assert.deepEqual([listed.defaultLineId, listed.lines.map((line) => [line.name, line.default, line.competences, line.classes.map((each) => each.name)])], [standard, [["Maier", false, 2, []], ["Standard", true, 2, ["5ahif"]]]]);
    assert.deepEqual((await asOther("list_lines", { curriculumId })).lines.map((line) => line.classes), [[], []], "a class the caller does not see is not named");
    assert.ok((await call("list_lines")).lines.length >= 2, "of all curricula");

    // A class follows another line at once; a line a class follows and the default line are not deleted.
    const followed = await call("set_class_line", { classId, curriculumId, lineId: copy.id });
    assert.deepEqual([followed.followed, followed.line.id, followed.line.name], [true, copy.id, "Maier"]);
    assert.deepEqual((await call("get_curriculum", { curriculumId, classId })).line.id, copy.id);
    const inUse = await refusal(call("delete_line", { lineId: copy.id }));
    assert.deepEqual([inUse.status, /5ahif/i.test(inUse.message)], [409, true], "names the class");
    assert.equal(await status(call("delete_line", { lineId: standard })), 409, "the default line");
    assert.equal(await status(asOther("set_class_line", { classId, curriculumId, lineId: standard })), 404, "a class the caller does not see");
    await call("set_class_line", { classId, curriculumId, lineId: standard });
    await asOther("delete_line", { lineId: copy.id });
    assert.deepEqual((await call("list_lines", { curriculumId })).lines.map((line) => line.name), ["Standard"]);
    assert.deepEqual((await call("get_curriculum", { curriculumId })).competences.map((each) => each.id), ids, "a competence another line holds stays");

    // A student's token.
    for (const [name, args] of [["list_lines", {}], ["create_line", { curriculumId, name: "S" }], ["update_line", { lineId: standard, name: "S" }], ["delete_line", { lineId: standard }], ["set_default_line", { curriculumId, lineId: null }], ["set_line_block", { lineId: standard, blockId: architecture.id, school: true }], ["set_class_line", { classId, curriculumId, lineId: standard }], ["rename_curriculum", { curriculumId, name: "S" }]]) {
      assert.equal(await status(asStudent(name, args)), 403, name);
    }
  });

  test("a line places a block for every class that follows it; its board is read with `lineId`", async () => {
    const kubernetes = await blockOf("Kubernetes");
    const placed = await call("set_line_block", { lineId: standard, blockId: kubernetes.id, grade: 5, semester: 1 });
    assert.deepEqual([placed.line, placed.block], [{ id: standard, name: "Standard" }, { id: kubernetes.id, title: "Kubernetes", grade: 5, semester: 1, label: "5 WS", school: { grade: 4, semester: 2, label: "4 SS" }, moved: true, offered: false, used: true }]);
    const ofLine = await call("get_class_curriculum", { lineId: standard });
    const inLine = ofLine.subjects.find((subject) => subject.curriculumId === curriculumId).blocks.find((block) => block.id === kubernetes.id);
    assert.deepEqual([ofLine.shown.kind, inLine.school.label, inLine.line.label], ["line", "4 SS", "5 WS"]);
    // The class follows the line: it is taught there, and nothing of its own is stored.
    const ofClass = await call("get_class_curriculum", { classId });
    const subject = ofClass.subjects.find((each) => each.curriculumId === curriculumId);
    assert.deepEqual([subject.follows.own, subject.follows.line.id, subject.blocks.find((block) => block.id === kubernetes.id).class.label], [false, standard, "5 WS"]);
    const ofSchool = await call("get_class_curriculum", { programmeId: ofClass.programme?.id ?? ofLine.programme.id, curriculumId });
    assert.deepEqual([ofSchool.subjects[0].competences, ofSchool.subjects[0].defaultLineId, ofSchool.subjects[0].blocks.find((block) => block.id === kubernetes.id).school.label], [[], standard, "4 SS"], "the school's standard holds no competences and is unchanged");
    assert.equal(await status(call("set_line_block", { lineId: standard, blockId: kubernetes.id, grade: 3, semester: 1 })), 400, "a grade no programme names lessons for");
    assert.equal((await call("set_line_block", { lineId: standard, blockId: kubernetes.id, school: true })).block.moved, false);
    assert.equal((await call("list_lines", { curriculumId })).lines[0].movedBlocks, 0);
    assert.doesNotMatch(JSON.stringify(ofClass), /"(label|semester)":"?\d\.\d/, "no semester is written as 4.1");
  });

  test("a write for a class that follows a line cuts it loose; back to a line is asked first and then drops the copy", async () => {
    const before = await call("get_curriculum", { curriculumId });
    const entries = before.competences.map(({ id, name }) => ({ id, name }));
    assert.deepEqual((await call("get_curriculum", { curriculumId, classId })).line.id, standard, "the class follows the default line");

    // Striking one and adding one for the class alone: the class gets its own copy, the line stays.
    const written = await call("set_competences", { classId, curriculumId, competences: [entries[0], { name: "Kafka Streams einsetzen", grade: 5 }] });
    assert.deepEqual([written.cutLoose, written.line.classId, written.line.class, written.line.copiedFrom.name, written.removed.map((each) => each.name)], [{ from: { id: standard, name: "Standard" } }, classId, "5ahif", "Standard", ["Design"]]);
    assert.notEqual(written.line.id, standard);
    assert.deepEqual((await call("get_curriculum", { curriculumId, lineId: standard })).competences.map((each) => each.name), ["Explain", "Design"], "the line is unchanged");
    const own = await call("get_curriculum", { curriculumId, classId });
    assert.deepEqual([own.line.id, own.competences.map((each) => each.name)], [written.line.id, ["Explain", "Kafka Streams einsetzen"]]);
    const kafka = written.competences.find((each) => each.name === "Kafka Streams einsetzen").id;
    // The next write changes the copy and cuts nothing loose.
    const architecture = await blockOf("Architecture");
    const linked = await call("set_block_competences", { classId, blockId: architecture.id, competences: [entries[0].id, kafka] });
    assert.deepEqual([linked.cutLoose, linked.line.id, linked.competences], [false, written.line.id, [entries[0].id, kafka]]);
    const ticked = await call("set_competence_ticks", { classId, curriculumId, ticks: [{ path: gradedPages.homework, competences: [kafka] }] });
    assert.deepEqual([ticked.cutLoose, ticked.line.id], [false, written.line.id]);
    const kubernetes = await blockOf("Kubernetes");
    const moved = await call("set_class_block", { classId, blockId: kubernetes.id, grade: 5, semester: 2 });
    assert.deepEqual([moved.cutLoose, moved.block.label, moved.block.moved], [false, "5 SS", true]);

    // The class's copy is read through the class and is no line of the list.
    const board = (await call("get_class_curriculum", { classId, curriculumId })).subjects.find((subject) => subject.curriculumId === curriculumId);
    assert.deepEqual([board.follows.own, board.follows.copiedFrom.name, board.competences.map((each) => [each.name, each.own ?? false])], [true, "Standard", [["Explain", false], ["Kafka Streams einsetzen", true]]]);
    assert.deepEqual((await call("list_lines", { curriculumId })).lines.map((line) => [line.name, line.classes]), [["Standard", []]]);
    assert.equal(await status(call("set_competences", { lineId: written.line.id, competences: [] })), 404, "a class's copy is written through its class");
    // Not the caller's subject there, and a class the caller does not see.
    assert.equal(await status(asOther("set_competences", { classId, curriculumId, competences: [] })), 404);
    const strange = Number(world.db.prepare("INSERT INTO curriculum (name) VALUES ('DBI')").run().lastInsertRowid);
    assert.equal(await status(call("set_competences", { classId, curriculumId: strange, competences: [] })), 404, "a subject outside the programme");

    // Back to a line: without `confirm` nothing changes and the answer names what the class would lose.
    const asked = await call("set_class_line", { classId, curriculumId, lineId: standard });
    assert.deepEqual([asked.followed, asked.line.id, asked.loses.competences.map((each) => [each.name, each.ticks]), asked.loses.places.map((each) => [each.title, each.own, each.line])], [false, standard, [["Kafka Streams einsetzen", 0]], [["Kubernetes", { grade: 5, semester: 2 }, { grade: 4, semester: 2 }]]]);
    assert.equal((await call("get_curriculum", { curriculumId, classId })).line.id, written.line.id, "nothing changed");
    const back = await call("set_class_line", { classId, curriculumId, lineId: standard, confirm: true });
    assert.deepEqual([back.followed, back.line.id], [true, standard]);
    const after = await call("get_curriculum", { curriculumId, classId });
    assert.deepEqual([after.line.id, after.competences.map((each) => each.name)], [standard, ["Explain", "Design"]]);
    assert.equal(world.db.prepare("SELECT COUNT(*) AS n FROM line WHERE name IS NULL").get().n, 0, "the class holds no copy");
    // Placing a block for a class that follows cuts it loose as well, and says which line it followed.
    const cut = await call("set_class_block", { classId, blockId: kubernetes.id, grade: 5, semester: 1 });
    assert.deepEqual(cut.cutLoose, { from: { id: standard, name: "Standard" } });
    await call("set_class_line", { classId, curriculumId, lineId: standard, confirm: true });
  });

  test("rename_curriculum changes the names alone and is an admin's; the descriptions say whose a write is", async () => {
    const before = await call("get_curriculum", { curriculumId });
    assert.equal(await status(call("rename_curriculum", { curriculumId, fullName: "Web" })), 403);
    assert.deepEqual(await frame("rename_curriculum", { curriculumId, fullName: "Webprogrammierung und Mobile Computing" }), { id: curriculumId, name: "WMC", fullName: "Webprogrammierung und Mobile Computing" });
    const after = await call("get_curriculum", { curriculumId });
    assert.deepEqual([after.fullName, after.blocks, after.competences, after.line], ["Webprogrammierung und Mobile Computing", before.blocks, before.competences, before.line]);
    assert.equal(await status(frame("rename_curriculum", { curriculumId, name: "" })), 400);

    const described = (name) => tools.find((tool) => tool.name === name).description;
    for (const name of ["list_lines", "create_line", "update_line", "delete_line", "set_default_line", "set_competences", "set_block_competences", "set_competence_ticks", "set_class_block", "set_line_block", "set_class_line", "get_curriculum", "get_class_curriculum"]) {
      assert.match(described(name), /line[s]? \(German Vorlage\)/, `${name} calls it a line (German Vorlage)`);
    }
    // How the layers read, in one sentence: regulation, school, line, class.
    for (const name of ["list_lines", "get_curriculum", "set_competences", "get_class_curriculum"]) assert.match(described(name), /regulation.*the school.*a line.*a class/s, name);
    for (const name of ["set_competences", "set_block_competences", "set_competence_ticks", "set_class_block"]) assert.match(described(name), /cut loose/, `${name} says that a write for a class that follows cuts it loose`);
    for (const name of ["set_competences", "update_line", "delete_line", "set_line_block"]) assert.match(described(name), /owner/, `${name} says whose the line is`);
    assert.match(described("set_default_line"), /An admin's/);
    assert.match(described("rename_curriculum"), /An admin's/);
    assert.match(described("set_curriculum"), /rename_curriculum/);
    assert.match(described("delete_line"), /cannot be undone/);
    assert.match(described("set_class_line"), /cannot be brought back/);
    for (const tool of tools) assert.doesNotMatch(tool.description, /set_class_competences/, tool.name);
  });

  test("a change of line with a day (line-takeover): compared first, changed from a day on, read with its history, its day moved, and taken back", async () => {
    const day = (offset) => new Date(Date.parse(`${viennaToday()}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
    const [yesterday, today, tomorrow] = [day(-1), day(0), day(1)];
    const history = async () => (await call("get_class_curriculum", { classId })).subjects.find((subject) => subject.curriculumId === curriculumId).follows.history;
    const maier = await call("create_line", { curriculumId, name: "Maier", copyOf: standard });
    const kubernetes = await blockOf("Kubernetes");
    await call("set_line_block", { lineId: maier.id, blockId: kubernetes.id, grade: 5, semester: 2 });

    // Compared first: for a line and a day, before any change; a class with one stretch had no change.
    assert.deepEqual(await call("compare_class_line", { classId, curriculumId }), { change: null });
    const compared = await call("compare_class_line", { classId, curriculumId, lineId: maier.id, from: today });
    assert.deepEqual([compared.change, Object.keys(compared.blocks), Object.keys(compared.counts)], [{ lineId: maier.id, name: "Maier", date: today, candidate: true }, ["open", "held", "dropped", "notDone"], ["open", "held", "dropped", "notDone", "legalOpen"]]);
    assert.ok(compared.legal.every((each) => Array.isArray(each.had) && Array.isArray(each.expects) && typeof each.covered === "boolean"));
    assert.deepEqual((await history()).map((each) => [each.from, each.until, each.name, each.ended]), [[null, null, "Standard", false]], "nothing has changed");
    assert.equal(await status(call("compare_class_line", { classId, curriculumId, lineId: maier.id, from: tomorrow })), 400, "a day a change would not accept");
    assert.equal(await status(asOther("compare_class_line", { classId, curriculumId })), 404, "a class the caller does not see");

    // A day that is refused stores nothing.
    assert.equal(await status(call("set_class_line", { classId, curriculumId, lineId: maier.id, from: tomorrow })), 400);
    assert.equal((await history()).length, 1);

    // Changed from a day on: no `confirm`, two stretches, and the counts of the comparison.
    const changed = await call("set_class_line", { classId, curriculumId, lineId: maier.id, from: today });
    const two = [[null, yesterday, "Standard", true], [today, null, "Maier", false]];
    assert.deepEqual([changed.followed, changed.from, changed.line.name, changed.stretches.map((each) => [each.from, each.until, each.name, each.ended]), Object.keys(changed.counts)], [true, today, "Maier", two, ["open", "held", "dropped", "notDone", "legalOpen"]]);
    assert.deepEqual((await history()).map((each) => [each.from, each.until, each.name, each.ended]), two);
    assert.equal((await history())[0].copiedAt, today, "the earlier stretch says when its copy was made");
    assert.equal((await call("compare_class_line", { classId, curriculumId })).change.candidate, false, "the last change is compared without a line");
    assert.equal(await status(call("set_class_line", { classId, curriculumId, lineId: maier.id, from: today })), 409, "the line that already holds");
    assert.deepEqual((await call("get_curriculum", { curriculumId, classId })).line.id, maier.id);

    // The last change is corrected: its day moved, and taken back.
    const moved = await call("move_class_line_change", { classId, curriculumId, from: yesterday });
    assert.deepEqual([moved.moved, moved.from, moved.stretches.map((each) => each.from)], [true, yesterday, [null, yesterday]]);
    assert.equal(await status(call("move_class_line_change", { classId, curriculumId, from: tomorrow })), 400);
    assert.equal(await status(asOther("take_back_class_line_change", { classId, curriculumId })), 404);
    const back = await call("take_back_class_line_change", { classId, curriculumId });
    assert.deepEqual([back.takenBack, back.follows.line.name, back.stretches.map((each) => [each.from, each.name, each.ended])], [true, "Standard", [[null, "Standard", false]]]);
    assert.equal(world.db.prepare("SELECT COUNT(*) AS n FROM line WHERE name IS NULL").get().n, 0, "the copy of the earlier stretch is gone");
    assert.equal(await status(call("take_back_class_line_change", { classId, curriculumId })), 409, "a class that never changed its line");

    const described = (name) => tools.find((tool) => tool.name === name).description;
    assert.match(described("set_class_line"), /`from` keeps the line followed so far for the time before/);
    assert.match(described("set_class_line"), /Without `from` the line of the whole stretch that holds today is replaced/);
    assert.match(described("take_back_class_line_change"), /cannot be undone/);
    await call("delete_line", { lineId: maier.id });
  });
});

describe("offers among the pages of a block over MCP (block-page-offers)", () => {
  const folder = "TOPICS/WMC 5/(02) Docker";
  const docker = { intro: `${folder}/(01) Docker Intro (PRES).md`, images: `${folder}/(03) Images (PRES).md` };
  const lernstrecke = `${folder}/(08) Docker Lernstrecke (TECH).md`;
  const complex = "TOPICS/WMC 5/(03) Kubernetes/(06) Complex Deployment (PRES).md";
  let school;
  let world;
  let tools;
  let call;
  let frame;
  let asOther;
  let asStudent;
  let curriculumId;
  let classId;
  let standard;
  let maier;
  let blocks;
  const page = (corpusPath, more = {}) => ({ kind: "page", path: corpusPath, ...more });
  /** The items of block `title` as get_curriculum reads them for a layer: `[name-less path, offered, used, reason]`. */
  const pagesOf = async (title, layer = {}) => (await call("get_curriculum", { curriculumId, ...layer })).blocks.find((block) => block.title === title).items.map((item) => [item.path, item.offered, item.used, item.reason]);
  const stored = () => world.db.prepare("SELECT COUNT(*) AS n FROM line_item_use").get().n;
  /** The curriculum as it stands, as the whole write takes it. */
  const asItIs = async () => (await call("get_curriculum", { curriculumId })).blocks.map(({ grade, semester, title, items }) => ({ grade, semester, title, items: items.map((item) => page(item.path, { offered: item.offered })) }));

  before(async () => {
    world = await openPlanned();
    for (const file of [...Object.values(docker), lernstrecke, complex]) world.write(file, "# Page\n\nSome work to do.\n");
    await world.rescan();
    school = plannedSchool(world.db);
    enterTeacher(world.db, school.klass.id, "tdent");
    curriculumId = school.curriculum.id;
    classId = school.klass.id;
    tools = examTools(world.db, { periods: gradedPeriods, directory: () => ({ people: [{ username: "tdent", firstName: "Teacher", lastName: "Dent" }], state: "ready" }) });
    const handled = caller(tools);
    const parsed = (name, args) => {
      const schema = tools.find((tool) => tool.name === name).inputSchema;
      return typeof schema.parse === "function" ? schema.parse(args) : z.object(schema).parse(args);
    };
    call = (name, args = {}) => handled(name, parsed(name, args));
    frame = (name, args = {}) => handled(name, parsed(name, args), admin);
    asOther = (name, args = {}) => handled(name, parsed(name, args), otherTeacher);
    asStudent = (name, args = {}) => handled(name, parsed(name, args), student);
    await frame("set_curriculum", {
      curriculumId,
      name: "WMC",
      blocks: [
        { grade: 5, semester: 1, title: "Docker", items: Object.values(docker).map((file) => page(file)) },
        { grade: 5, semester: 2, title: "Kubernetes", items: [page(complex)] },
      ],
    });
    await frame("set_programme", { name: "Informatik", code: "hif", subjects: [{ curriculumId, lessons: [0, 0, 0, 2, 2] }] });
    enterLessons(world.db, school.course().id, "tdent", [{ weekday: 1, period: 1 }], gradedPeriods);
    standard = (await call("create_line", { curriculumId, name: "Standard" })).id;
    await frame("set_default_line", { curriculumId, lineId: standard });
    maier = (await call("create_line", { curriculumId, name: "Maier", copyOf: standard })).id;
    blocks = Object.fromEntries((await call("get_curriculum", { curriculumId })).blocks.map((block) => [block.title, block.id]));
  });

  after(() => world.close());

  test("every page of a block is part of the standard until somebody adds an offer; a teacher adds one with the whole write, and no line uses it", async () => {
    assert.deepEqual(await pagesOf("Docker"), [[docker.intro, false, true, undefined], [docker.images, false, true, undefined]]);

    // A teacher who is not an admin: the blocks as they are, and one more page in `Docker` with `offered: true`.
    const sent = await asItIs();
    sent.find((block) => block.title === "Docker").items.push(page(lernstrecke, { offered: true }));
    await asOther("set_curriculum", { curriculumId, name: "WMC", blocks: sent });
    const offer = [lernstrecke, true, false, "notTaken"];
    for (const layer of [{}, { lineId: standard }, { lineId: maier }, { classId }]) assert.deepEqual((await pagesOf("Docker", layer))[2], offer, JSON.stringify(layer));
    assert.equal(stored(), 0, "adding an offer takes it for nobody");

    // Left out, an item of a page the block holds already stays what it is; a text cannot be an offer.
    const again = (await asItIs()).map((block) => ({ ...block, items: block.items.map(({ offered: _said, ...item }) => item) }));
    await call("set_curriculum", { curriculumId, name: "WMC", blocks: again });
    assert.deepEqual((await pagesOf("Docker")).map((item) => item[1]), [false, false, true]);
    again[0].items.push({ kind: "text", text: "Break", offered: true });
    assert.equal((await refusal(call("set_curriculum", { curriculumId, name: "WMC", blocks: again }))).status, 400);
    assert.equal((await asStudent("set_curriculum", { curriculumId, name: "WMC", blocks: await asItIs() }).catch((error) => error)).status, 403);
  });

  test("set_line_pages takes an offer and leaves a page out for a line, and the reads say so per item", async () => {
    const taken = await call("set_line_pages", { lineId: maier, blockId: blocks.Docker, items: [{ path: lernstrecke }], use: true });
    assert.deepEqual(taken, { line: { id: maier, name: "Maier" }, block: { id: blocks.Docker, title: "Docker" }, items: [{ path: lernstrecke, setupId: null, name: "Docker Lernstrecke", offered: true, used: true, reason: null }] });
    const left = await call("set_line_pages", { lineId: maier, blockId: blocks.Docker, items: [{ path: docker.images }], use: false });
    assert.deepEqual(left.items, [{ path: docker.images, setupId: null, name: "Images", offered: false, used: false, reason: "left" }]);

    // Reading a line: the Lernstrecke is an offer the line uses, `Images` a page of the standard it does not.
    assert.deepEqual(await pagesOf("Docker", { lineId: maier }), [[docker.intro, false, true, undefined], [docker.images, false, false, "left"], [lernstrecke, true, true, undefined]]);
    // Every other line, and the read without one, is unchanged.
    assert.deepEqual(await pagesOf("Docker"), [[docker.intro, false, true, undefined], [docker.images, false, true, undefined], [lernstrecke, true, false, "notTaken"]]);

    // The board of the line says the same on the pages of each block of the subject asked for, and not without `curriculumId`.
    const subjectOf = async (args) => (await call("get_class_curriculum", args)).subjects.find((subject) => subject.curriculumId === curriculumId);
    const ofMaier = (await subjectOf({ lineId: maier, curriculumId })).blocks.find((block) => block.id === blocks.Docker);
    assert.deepEqual(ofMaier.pages.map((each) => [each.name, each.offered, each.used, each.reason]), [["Docker Intro", false, true, null], ["Images", false, false, "left"], ["Docker Lernstrecke", true, true, null]]);
    assert.deepEqual((await subjectOf({ programmeId: (await call("list_programmes")).programmes[0].id, curriculumId })).blocks.find((block) => block.id === blocks.Docker).pages.map((each) => each.used), [true, true, false], "the school's standard uses what is part of the standard");
    assert.equal((await subjectOf({ lineId: maier })).blocks.find((block) => block.id === blocks.Docker).pages, undefined);

    // The whole write keeps a line's choice for a page the block still holds; a page that goes keeps it stored, and it holds again when the page is back.
    await call("set_curriculum", { curriculumId, name: "WMC", blocks: await asItIs() });
    assert.deepEqual((await pagesOf("Docker", { lineId: maier })).map((item) => item[2]), [true, false, true]);
    const without = await asItIs();
    const gone = without[0].items.splice(1, 1);
    await call("set_curriculum", { curriculumId, name: "WMC", blocks: without });
    assert.equal(stored(), 2, "the choice for a page the block holds no more stays stored");
    without[0].items.splice(1, 0, ...gone);
    await call("set_curriculum", { curriculumId, name: "WMC", blocks: without });
    assert.deepEqual(await pagesOf("Docker", { lineId: maier }), [[docker.intro, false, true, undefined], [docker.images, false, false, "left"], [lernstrecke, true, true, undefined]]);

    // Taken back: the line uses `Images` again.
    assert.deepEqual((await call("set_line_pages", { lineId: maier, blockId: blocks.Docker, items: [{ path: docker.images }], use: true })).items.map((each) => [each.used, each.reason]), [[true, null]]);
    await call("set_line_pages", { lineId: maier, blockId: blocks.Docker, items: [{ path: docker.images }], use: false });
  });

  test("set_line_pages is all or nothing and names a page of another block; it is the owners' and an admin's", async () => {
    const before = stored();
    const stranger = await refusal(call("set_line_pages", { lineId: maier, blockId: blocks.Docker, items: [{ path: docker.intro }, { path: complex }], use: false }));
    assert.deepEqual([stranger.status, /Complex Deployment/.test(stranger.message), /Docker/.test(stranger.message)], [404, true, true]);
    assert.equal(stored(), before, "nothing is stored");
    assert.deepEqual((await pagesOf("Docker", { lineId: maier }))[0], [docker.intro, false, true, undefined]);
    assert.equal((await refusal(call("set_line_pages", { lineId: maier, blockId: blocks.Docker, items: [{}], use: true }))).status, 400, "neither a page nor an online test");

    // Not the owner: refused, naming the owners.
    const notMine = await refusal(asOther("set_line_pages", { lineId: maier, blockId: blocks.Docker, items: [{ path: lernstrecke }], use: false }));
    assert.deepEqual([notMine.status, /Dent Teacher/.test(notMine.message)], [403, true]);
    assert.equal((await refusal(asStudent("set_line_pages", { lineId: maier, blockId: blocks.Docker, items: [{ path: lernstrecke }], use: false }))).status, 403);
    assert.equal(stored(), before);
    // An admin changes every line.
    assert.equal((await frame("set_line_pages", { lineId: standard, blockId: blocks.Docker, items: [{ path: docker.intro }], use: true })).items[0].used, true);
  });

  test("get_lesson_log names what the course's line does not use, and the class's board counts only what it uses", async () => {
    // 5AHIF follows `Standard`, which does not take the Lernstrecke.
    const log = await call("get_lesson_log", { courseId: school.course().id, from: mondays[0], to: mondays[0] });
    assert.deepEqual(log.unusedItems, [{ blockId: blocks.Docker, block: "Docker", path: lernstrecke, setupId: null, name: "Docker Lernstrecke", offered: true, used: false, reason: "notTaken" }]);
    // What a class held of a block counts the pages its line uses: two of `Docker`, not three.
    const heldOf = async () => (await call("get_class_curriculum", { classId, curriculumId })).subjects.find((subject) => subject.curriculumId === curriculumId).blocks.find((block) => block.id === blocks.Docker);
    assert.deepEqual([(await heldOf()).held.total, (await heldOf()).pages.map((each) => each.used)], [2, [true, true, false]]);

    // On `Maier` the Lernstrecke counts and `Images` is named as left out.
    await call("set_class_line", { classId, curriculumId, lineId: maier });
    const onMaier = await call("get_lesson_log", { courseId: school.course().id, from: mondays[0], to: mondays[0] });
    assert.deepEqual(onMaier.unusedItems.map((each) => [each.name, each.offered, each.used, each.reason]), [["Images", false, false, "left"]]);
    assert.deepEqual([(await heldOf()).held.total, (await heldOf()).pages.map((each) => each.used)], [2, [true, false, true]]);
    await call("set_class_line", { classId, curriculumId, lineId: standard });
  });

  test("set_class_pages leaves a page out for one class, cuts a class loose that follows a line, and says so", async () => {
    assert.equal((await refusal(asOther("set_class_pages", { classId, blockId: blocks.Kubernetes, items: [{ path: complex }], use: false }))).status, 404, "a class the caller does not see");
    const before = stored();
    const cut = await call("set_class_pages", { classId, blockId: blocks.Kubernetes, items: [{ path: complex }], use: false });
    assert.deepEqual(cut, { block: { id: blocks.Kubernetes, title: "Kubernetes" }, items: [{ path: complex, setupId: null, name: "Complex Deployment", offered: false, used: false, reason: "left" }], cutLoose: { from: { id: standard, name: "Standard" } } });
    assert.equal(stored(), before + 1);

    // The class is planned for itself and does not count the page; the line it followed is unchanged.
    const subject = (await call("get_class_curriculum", { classId, curriculumId })).subjects.find((each) => each.curriculumId === curriculumId);
    const kubernetes = subject.blocks.find((block) => block.id === blocks.Kubernetes);
    assert.deepEqual([subject.follows.own, kubernetes.pages.map((each) => [each.name, each.used, each.reason]), kubernetes.held], [true, [["Complex Deployment", false, "left"]], { done: 0, total: 0, state: "empty" }]);
    assert.deepEqual(await pagesOf("Kubernetes", { classId }), [[complex, false, false, "left"]]);
    assert.deepEqual(await pagesOf("Kubernetes", { lineId: standard }), [[complex, false, true, undefined]]);
    assert.deepEqual((await call("get_lesson_log", { courseId: school.course().id, from: mondays[0], to: mondays[0] })).unusedItems.map((each) => [each.name, each.reason]), [["Docker Lernstrecke", "notTaken"], ["Complex Deployment", "left"]]);

    // A second write changes the class's own copy: nothing is cut loose again; a page of another block stores nothing.
    const taken = await call("set_class_pages", { classId, blockId: blocks.Docker, items: [{ path: lernstrecke }], use: true });
    assert.deepEqual([taken.cutLoose, taken.items[0].used], [false, true]);
    const stranger = await refusal(call("set_class_pages", { classId, blockId: blocks.Kubernetes, items: [{ path: lernstrecke }], use: true }));
    assert.deepEqual([stranger.status, /Docker Lernstrecke/.test(stranger.message)], [404, true]);

    // The way back names the pages the class takes and leaves otherwise than the line.
    const back = await call("set_class_line", { classId, curriculumId, lineId: standard });
    assert.deepEqual([back.followed, back.loses.pages.map((each) => [each.name, each.own, each.line]).sort()], [false, [["Complex Deployment", false, true], ["Docker Lernstrecke", true, false]]]);
  });

  test("the tools say what an offer is, who adds one and who is cut loose, and both writes change data", async () => {
    const described = (name) => tools.find((tool) => tool.name === name).description;
    const hints = (name) => (({ readOnlyHint, destructiveHint, idempotentHint }) => [readOnlyHint, destructiveHint, idempotentHint ?? false])(tools.find((tool) => tool.name === name).annotations);
    for (const name of ["set_line_pages", "set_class_pages"]) {
      assert.deepEqual(hints(name), [false, false, true], name);
      assert.match(described(name), /line[s]? \(German Vorlage\)/, name);
      assert.match(described(name), /All or nothing/, name);
    }
    for (const name of ["get_curriculum", "set_curriculum", "set_line_pages", "set_class_pages"]) {
      assert.match(described(name), /counts for a course only once [^.]*line[^.]* takes it/, `${name} says when an offer counts`);
      assert.match(described(name), /[Ee]very teacher may add/, `${name} says who adds an offer`);
    }
    assert.match(described("set_class_pages"), /cut loose/);
    assert.match(described("set_line_pages"), /owner/);
    assert.match(described("set_curriculum"), /stays what it is[^.]*part of the standard/);
    for (const name of ["get_curriculum", "get_class_curriculum", "get_lesson_log"]) assert.match(described(name), /`used`[^.]*`reason`|`used: false` and `reason`/, name);
    assert.match(described("get_lesson_log"), /not among what is not planned yet/);
    assert.match(described("compare_class_line"), /the compared line uses/);
  });
});
